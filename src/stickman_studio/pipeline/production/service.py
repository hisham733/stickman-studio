"""Stage 6 final production gate and orchestration service."""

from __future__ import annotations

import threading
from dataclasses import replace
from pathlib import Path
from typing import Any, Literal

from ...utils.files import atomic_write_json, sha256_file
from ..audio.models import AudioHandoff
from ..audio.probe import decoded_video_frame_fingerprint
from ..journal import RunJournal
from ..manifest import (
    ExecutionManifest,
    FileFingerprint,
    fingerprint_file,
    validate_manifest,
    write_manifest,
)
from .audio_adapter import perform_audio_remux
from .capabilities import inspect_capabilities, resolved_render_settings
from .errors import (
    CapabilityError,
    GateError,
    ProductionError,
    ProductionQAError,
    ProductionWorkspaceError,
    VideoRenderError,
)
from .gates import GateEvaluation, evaluate_gates
from .interfaces import fingerprint_abs, read_json_object
from .models import (
    PRODUCTION_SCHEMA_VERSION,
    CapabilityReport,
    GateIssue,
    GateReport,
    GateResult,
    ProductionPlan,
    ProductionReport,
    ProductionRequest,
    StudioProductionSnapshot,
    VideoRenderResult,
    VideoReuseIdentity,
)
from .planner import build_plan
from .qa import final_mp4_qa, video_only_qa
from .reports import write_gate_report, write_production_report
from .timing import build_timing_report
from .video_renderer import render_video_only
from .workspace import ProductionWorkspace, ensure_destination, publish_exclusive


def _write_plan_files(
    workspace: ProductionWorkspace,
    request: ProductionRequest,
    caps: CapabilityReport,
    plan: ProductionPlan,
) -> None:
    atomic_write_json(
        workspace.request_path,
        {
            "review_policy": request.review_policy,
            "review_selected_frames": list(request.review_selected_frames),
            "production_path": str(request.production_path) if request.production_path else None,
            "spec_path": str(request.spec_path) if request.spec_path else None,
            "stage3_run_dir": str(request.stage3_run_dir) if request.stage3_run_dir else None,
            "review_root": str(request.review_root) if request.review_root else None,
            "audio_handoff_path": str(request.audio_handoff_path)
            if request.audio_handoff_path
            else None,
            "output_path": str(request.output_path) if request.output_path else None,
            "reuse_video_path": str(request.reuse_video_path) if request.reuse_video_path else None,
        },
    )
    atomic_write_json(workspace.capabilities_path, caps.to_dict())
    atomic_write_json(workspace.plan_path, plan.to_dict())


def _prepare(
    request: ProductionRequest,
    *,
    capabilities: CapabilityReport | None = None,
) -> tuple[ProductionWorkspace, CapabilityReport, ProductionPlan, StudioProductionSnapshot]:
    workspace = ProductionWorkspace.open(request)
    source_path = request.production_path or request.spec_path
    caps = capabilities or inspect_capabilities(request, workspace, production_path=source_path)
    if caps.missing_capabilities:
        raise CapabilityError(
            "Stage 2/5 capabilities incomplete: " + "; ".join(caps.missing_capabilities),
            code="capability_error",
        )
    plan, snapshot = build_plan(request, workspace, caps)
    _write_plan_files(workspace, request, caps, plan)
    return workspace, caps, plan, snapshot


def plan_production(request: ProductionRequest) -> ProductionPlan:
    _, _, plan, _ = _prepare(request)
    return plan


def _gate_report_from_evaluation(
    plan: ProductionPlan | None,
    workspace: ProductionWorkspace | None,
    evaluation: GateEvaluation,
    invocation_id: str,
) -> GateReport:
    issues = tuple(evaluation.issues)
    status: Literal["passed", "failed"] = "passed" if evaluation.ok else "failed"
    report = GateReport(
        invocation_id=invocation_id,
        project_id=plan.project_id if plan else "unknown",
        status=status,
        plan_path=str(workspace.plan_path) if workspace and workspace.plan_path.is_file() else None,
        gate_results=evaluation.gate_results,
        issues=issues,
    )
    if workspace is not None:
        return write_gate_report(report, workspace.reports_dir)
    return report


def gate_production(request: ProductionRequest) -> GateReport:
    invocation_id = ProductionWorkspace.__module__ + "-gate"
    try:
        workspace, caps, plan, _ = _prepare(request)
        evaluation = evaluate_gates(plan, request, caps, workspace)
        return _gate_report_from_evaluation(plan, workspace, evaluation, workspace.invocation_id)
    except ProductionError as exc:
        issue = GateIssue("error", getattr(exc, "code", "gate_error"), "request", str(exc))
        gate = (
            GateResult("G1-capabilities", "failed", (issue,))
            if isinstance(exc, CapabilityError)
            else GateResult("G2-production", "failed", (issue,))
        )
        evaluation = GateEvaluation((gate,), (issue,))
        return _gate_report_from_evaluation(None, None, evaluation, invocation_id)


def _identity_for(
    plan: ProductionPlan,
    request: ProductionRequest,
    video_path: Path,
    decoded_fingerprint: str,
    frame_count: int,
) -> VideoReuseIdentity:
    render = resolved_render_settings(request)
    from ..manifest import canonical_sha256

    sha, size = fingerprint_abs(video_path)
    return VideoReuseIdentity(
        production_sha256=plan.production_sha256,
        production_canonical_sha256=plan.production_canonical_sha256,
        stage2_source_tree_sha256=plan.stage2_source_tree_sha256,
        toolchain_fingerprint=plan.toolchain_fingerprint,
        render_settings_sha256=canonical_sha256(render.to_dict()),
        timeline_sha256=canonical_sha256(plan.timeline),
        video_sha256=sha,
        video_size_bytes=size,
        decoded_frame_fingerprint=decoded_fingerprint,
        frame_count=frame_count,
    )


def _reuse_candidate(
    request: ProductionRequest, workspace: ProductionWorkspace
) -> tuple[Path | None, Path | None]:
    if request.reuse_video_path is not None:
        path = Path(request.reuse_video_path).expanduser().resolve()
        identity = (
            Path(request.reuse_video_identity_path).expanduser().resolve()
            if request.reuse_video_identity_path is not None
            else path.with_name(path.name + ".stickman-production-identity.json")
        )
        return path, identity
    workspace_video = workspace.media_dir / "video-only.mp4"
    workspace_identity = workspace.state_dir / "video-identity.json"
    if workspace_video.is_file() and workspace_identity.is_file():
        return workspace_video, workspace_identity
    return None, None


def _manifest_fingerprint(path: Path, root: Path) -> FileFingerprint:
    try:
        return fingerprint_file(path, root=root)
    except Exception:
        resolved = path.expanduser().resolve()
        return FileFingerprint(
            path=str(resolved),
            sha256=sha256_file(resolved),
            size_bytes=resolved.stat().st_size,
        )


def _write_final_manifest(
    *,
    workspace: ProductionWorkspace,
    plan: ProductionPlan,
    request: ProductionRequest,
    report: ProductionReport,
    caps: CapabilityReport,
    handoff: AudioHandoff | None,
    video_path: Path | None,
    output_path: Path | None,
) -> Path:
    # Stage 1 manifest validation requires paths within artifact_root; keep media
    # inputs/outputs inside the owned workspace and record external references in
    # metadata with their verified hashes.
    inputs: list[Path] = [
        workspace.inputs_dir / "production.json",
        workspace.plan_path,
        workspace.capabilities_path,
        workspace.request_path,
    ]
    if (workspace.inputs_dir / "render-props.json").is_file():
        inputs.append(workspace.inputs_dir / "render-props.json")
    outputs: list[Path] = []
    if video_path is not None and video_path.is_file():
        outputs.append(video_path)
    for report_path in (
        report.report_json_path,
        report.report_markdown_path,
        workspace.reports_dir / "timing.json",
        workspace.reports_dir / "timing.md",
        workspace.reports_dir / "gate-report.json",
    ):
        if report_path and Path(report_path).is_file():
            outputs.append(Path(report_path))
    external_inputs: dict[str, Any] = {}
    if plan.review_policy == "required_for_selected":
        for label, optional in (
            ("stage3_manifest", Path(plan.stage3_run_dir or "") / "manifest.json"),
            ("stage3_report", Path(plan.stage3_run_dir or "") / "reports" / "stills-report.json"),
            ("review_ledger", Path(plan.review_root or "") / "review-ledger.json"),
        ):
            if optional.is_file():
                external_inputs[label] = {
                    "path": str(optional.resolve()),
                    "sha256": sha256_file(optional),
                    "size_bytes": optional.stat().st_size,
                }
    if request.audio_handoff_path is not None and Path(request.audio_handoff_path).is_file():
        handoff_path = Path(request.audio_handoff_path).resolve()
        external_inputs["audio_handoff"] = {
            "path": str(handoff_path),
            "sha256": sha256_file(handoff_path),
            "size_bytes": handoff_path.stat().st_size,
        }
    if handoff is not None:
        for label, path_text in (
            ("audio_aac", handoff.aac_path),
            ("audio_aac_validation", handoff.aac_validation_path),
        ):
            if path_text and Path(path_text).is_file():
                p = Path(path_text).resolve()
                external_inputs[label] = {
                    "path": str(p),
                    "sha256": sha256_file(p),
                    "size_bytes": p.stat().st_size,
                }
    manifest = ExecutionManifest(
        run_id=workspace.run_id,
        project_id=plan.project_id,
        project_sha256=plan.production_canonical_sha256,
        inputs=tuple(_manifest_fingerprint(path, workspace.root) for path in inputs),
        outputs=tuple(_manifest_fingerprint(path, workspace.root) for path in outputs),
        metadata={
            "schema_version": PRODUCTION_SCHEMA_VERSION,
            "review_policy": plan.review_policy,
            "production_sha256": plan.production_sha256,
            "production_snapshot_path": plan.production_snapshot_path,
            "capability_fingerprint": caps.toolchain_fingerprint,
            "gate_results": [result.to_dict() for result in report.gate_results],
            "audio_handoff_path": str(request.audio_handoff_path)
            if request.audio_handoff_path
            else None,
            "audio_handoff_sha256": plan.audio_handoff_fingerprint,
            "audio_aac_path": handoff.aac_path if handoff else None,
            "audio_aac_sha256": handoff.aac_sha256 if handoff else None,
            "external_inputs": external_inputs,
            "final_output": {
                "path": report.output_path,
                "sha256": report.output_sha256,
                "size_bytes": report.output_size_bytes,
            },
            "video_reused": report.video_reused,
            "remux": report.remux,
            "final_qa": report.final_qa,
            "report_json_path": report.report_json_path,
            "report_markdown_path": report.report_markdown_path,
        },
    )
    validation = validate_manifest(manifest, artifact_root=workspace.root)
    if not validation.ok:
        details = "; ".join(f"{issue.code}:{issue.path}" for issue in validation.issues)
        raise ProductionError(
            f"final manifest validation failed: {details}", code="manifest_invalid"
        )
    write_manifest(manifest, workspace.manifest_path)
    return workspace.manifest_path


def run_production(
    request: ProductionRequest,
    *,
    cancel_event: threading.Event | None = None,
    capabilities: CapabilityReport | None = None,
) -> ProductionReport:
    workspace = ProductionWorkspace.open(request)
    journal = RunJournal(workspace.run_id, project_id=None)
    invocation_id = workspace.invocation_id
    plan: ProductionPlan | None = None
    caps: CapabilityReport | None = None
    handoff: AudioHandoff | None = None
    gate_eval = GateEvaluation((), ())
    gate_results: tuple[GateResult, ...] = ()
    gate_ok = False
    status: str = "failed"
    issues: list[GateIssue] = []
    video_result: VideoRenderResult | None = None
    video_path: Path | None = None
    remux_result = None
    final_qa: dict[str, Any] | None = None
    output_path: Path | None = None
    output_sha: str | None = None
    output_size: int | None = None
    warnings: list[str] = []
    state: dict[str, Any] = {"run_id": workspace.run_id, "status": "planned"}
    try:
        with journal:
            with journal.stage("plan") as span:
                caps = capabilities or inspect_capabilities(
                    request, workspace, production_path=request.production_path or request.spec_path
                )
                if caps.missing_capabilities:
                    raise CapabilityError(
                        "Stage 2/5 capabilities incomplete: "
                        + "; ".join(caps.missing_capabilities),
                        code="capability_error",
                    )
                plan, snapshot = build_plan(request, workspace, caps)
                journal.project_id = plan.project_id
                _write_plan_files(workspace, request, caps, plan)
                span.metadata["review_policy"] = plan.review_policy
                span.metadata["project_id"] = plan.project_id
            with journal.stage("policy_resolution") as span:
                span.metadata["review_policy"] = plan.review_policy
                span.metadata["g3_g4_status"] = (
                    "active" if plan.review_policy == "required_for_selected" else "not_applicable"
                )
            with journal.stage("gate"):
                gate_eval = evaluate_gates(plan, request, caps, workspace)
                gate_results = gate_eval.gate_results
                gate_ok = gate_eval.ok
                _gate_report_from_evaluation(plan, workspace, gate_eval, invocation_id)
            state.update(
                {
                    "status": "gated" if gate_ok else "gate_failed",
                    "production_sha256": plan.production_sha256,
                    "production_canonical_sha256": plan.production_canonical_sha256,
                    "review_policy": plan.review_policy,
                }
            )
            workspace.write_state(state)
            if not gate_ok:
                issues.extend(gate_eval.issues)
                status = "failed"
            else:
                handoff = gate_eval.handoff
                reuse_path, _ = _reuse_candidate(request, workspace)
                with journal.stage("video_reuse_check") as span:
                    reuse_ok = gate_eval.reuse_identity is not None and reuse_path is not None
                    span.metadata["reused"] = reuse_ok
                if reuse_ok and reuse_path is not None and gate_eval.reuse_identity is not None:
                    identity = gate_eval.reuse_identity
                    video_result = VideoRenderResult(
                        path=str(reuse_path),
                        sha256=identity.video_sha256,
                        size_bytes=identity.video_size_bytes,
                        command=[],
                        elapsed_seconds=0.0,
                        reused=True,
                        decoded_frame_fingerprint=identity.decoded_frame_fingerprint,
                        frame_count=identity.frame_count,
                    )
                    video_path = reuse_path
                else:
                    props_path = workspace.inputs_dir / "render-props.json"
                    atomic_write_json(props_path, {"production": snapshot.payload})
                    render_settings = resolved_render_settings(request)
                    video_target = workspace.media_dir / "video-only.mp4"
                    if video_target.exists():
                        raise ProductionWorkspaceError(
                            (
                                "refusing to overwrite existing video-only artifact without "
                                f"valid reuse identity: {video_target}"
                            ),
                            code="workspace_conflict",
                        )
                    with journal.stage("video_render"):
                        video_result = render_video_only(
                            render_settings,
                            props_path=props_path,
                            output_path=video_target,
                            cancel_event=cancel_event,
                        )
                    video_path = video_target
                    fp = decoded_video_frame_fingerprint(video_path, tools=request.audio_tools)
                    video_result = VideoRenderResult(
                        path=video_result.path,
                        sha256=video_result.sha256,
                        size_bytes=video_result.size_bytes,
                        command=video_result.command,
                        elapsed_seconds=video_result.elapsed_seconds,
                        reused=False,
                        decoded_frame_fingerprint=fp.fingerprint,
                        frame_count=fp.frame_count,
                    )
                    identity = _identity_for(
                        plan, request, video_path, fp.fingerprint, fp.frame_count
                    )
                    atomic_write_json(
                        workspace.state_dir / "video-identity.json", identity.to_dict()
                    )
                with journal.stage("video_only_qa"):
                    vqa = video_only_qa(
                        Path(video_result.path),
                        timeline=plan.timeline,
                        tools=request.audio_tools,
                    )
                    if not vqa["ok"]:
                        issues.extend(
                            GateIssue(
                                "error",
                                str(i.get("code", "video_qa_failed")),
                                str(i.get("field", "video")),
                                str(i.get("message", "")),
                            )
                            for i in vqa.get("issues", [])
                            if isinstance(i, dict)
                        )
                        raise ProductionQAError("video-only QA failed", code="video_qa_failed")
                state.update({"status": "video_ready", "video_path": video_result.path})
                workspace.write_state(state)
                if handoff is None:
                    raise GateError(
                        "gate passed without required AAC handoff", code="audio_aac_missing"
                    )
                staged_output = workspace.media_dir / f"final-staged-{invocation_id}.mp4"
                if staged_output.exists():
                    staged_output.unlink()
                with journal.stage("audio_remux") as span:
                    remux_result = perform_audio_remux(
                        video_path=Path(video_result.path),
                        handoff=handoff,
                        staged_output=staged_output,
                        timeline=plan.timeline,
                        tools=request.audio_tools,
                        cancel_event=cancel_event,
                    )
                    span.metadata.update(
                        {
                            "status": remux_result.status,
                            "command_validated_copy_only": remux_result.command_validated_copy_only,
                            "remux_seconds": remux_result.remux_elapsed_seconds,
                            "post_validation_seconds": remux_result.post_validation_seconds,
                        }
                    )
                if remux_result.status != "passed":
                    issues.extend(remux_result.issues)
                    status = "cancelled" if remux_result.status == "cancelled" else "failed"
                    if staged_output.exists():
                        staged_output.unlink()
                else:
                    with journal.stage("audio_post_validation") as span:
                        span.metadata["post_validation_seconds"] = (
                            remux_result.post_validation_seconds
                        )
                    with journal.stage("final_qa"):
                        final_qa = final_mp4_qa(
                            staged_output,
                            timeline=plan.timeline,
                            profile=handoff.profile,
                            tools=request.audio_tools,
                            remux=remux_result,
                        )
                        if not final_qa["ok"]:
                            issues.extend(
                                GateIssue(
                                    "error",
                                    str(i.get("code", "final_qa_failed")),
                                    str(i.get("field", "final")),
                                    str(i.get("message", "")),
                                )
                                for i in final_qa.get("issues", [])
                                if isinstance(i, dict)
                            )
                            raise ProductionQAError("final MP4 QA failed", code="final_qa_failed")
                    output_path = ensure_destination(Path(str(request.output_path)), request)
                    with journal.stage("publish"):
                        publish_exclusive(staged_output, output_path)
                        output_sha, output_size = fingerprint_abs(output_path)
                    state.update(
                        {
                            "status": "published",
                            "output_path": str(output_path),
                            "output_sha256": output_sha,
                            "audio_aac_path": handoff.aac_path,
                            "audio_aac_sha256": handoff.aac_sha256,
                        }
                    )
                    workspace.write_state(state)
                    status = "completed"
            with journal.stage("report"):
                pass
    except VideoRenderError as exc:
        issue = GateIssue(
            "error", getattr(exc, "code", "video_render_error"), "video_render", str(exc)
        )
        issues.append(issue)
        status = "cancelled" if getattr(exc, "code", "") == "video_render_cancelled" else "failed"
    except ProductionQAError as exc:
        issues.append(GateIssue("error", getattr(exc, "code", "qa_failed"), "qa", str(exc)))
        status = "failed"
    except (ProductionError, ProductionWorkspaceError) as exc:
        issue = GateIssue("error", getattr(exc, "code", "production_error"), "production", str(exc))
        issues.append(issue)
        if isinstance(exc, CapabilityError) and not gate_results:
            gate_results = (GateResult("G1-capabilities", "failed", (issue,)),)
        status = "failed"

    if status != "completed":
        state["status"] = status
        state["issues"] = [issue.to_dict() for issue in issues]
        try:
            workspace.write_state(state)
        except OSError:
            pass
    timing = build_timing_report(
        journal.report(),
        request,
        prerequisite_timing_paths=getattr(request, "prerequisite_timing_paths", ()),
    )
    report = ProductionReport(
        invocation_id=invocation_id,
        run_id=workspace.run_id,
        project_id=plan.project_id if plan else "unknown",
        status=status,  # type: ignore[arg-type]
        review_policy=plan.review_policy if plan else (request.review_policy or "unknown"),
        production_sha256=plan.production_sha256 if plan else "",
        production_canonical_sha256=plan.production_canonical_sha256 if plan else "",
        timeline=plan.timeline if plan else {},
        gate_results=tuple(gate_results),
        gate_ok=gate_ok,
        output_path=str(output_path) if output_path else (plan.output_path if plan else None),
        output_sha256=output_sha,
        output_size_bytes=output_size,
        video=video_result.to_dict() if video_result else None,
        video_reused=bool(video_result and video_result.reused),
        audio_handoff_path=plan.audio_handoff_path if plan else None,
        audio_aac_path=handoff.aac_path if handoff else None,
        remux=remux_result.to_dict() if remux_result else None,
        final_qa=final_qa,
        issues=tuple(issues),
        timing=timing,
        manifest_path=str(workspace.manifest_path) if status == "completed" else None,
        report_json_path=None,
        report_markdown_path=None,
        workspace_dir=str(workspace.root),
        warnings=tuple(warnings),
    )
    report = write_production_report(report, workspace.reports_dir)
    if status == "completed" and plan is not None:
        try:
            manifest_path = _write_final_manifest(
                workspace=workspace,
                plan=plan,
                request=request,
                report=report,
                caps=caps,  # type: ignore[arg-type]
                handoff=handoff,
                video_path=video_path,
                output_path=output_path,
            )
            state["manifest_path"] = str(manifest_path)
        except Exception as exc:
            warnings.append(f"manifest write failed: {exc}")
            report = replace(report, warnings=tuple(warnings))
    elif status == "completed":
        pass
    if status != "completed":
        staged = workspace.media_dir / f"final-staged-{invocation_id}.mp4"
        if staged.exists():
            try:
                staged.unlink()
            except OSError:
                pass
    return report


def resume_production(
    request: ProductionRequest,
    *,
    cancel_event: threading.Event | None = None,
) -> ProductionReport:
    if request.run_dir is None:
        raise ProductionError("resume requires explicit run_dir", code="run_dir_missing")
    workspace = ProductionWorkspace.open(request)
    state_path = workspace.state_path
    if state_path.is_file():
        try:
            state = read_json_object(state_path)
        except ProductionError:
            state = {}
        recorded = state.get("production_sha256")
        if (
            recorded
            and request.production_path is not None
            and Path(request.production_path).is_file()
        ):
            current = sha256_file(Path(request.production_path))
            if current != recorded:
                raise ProductionError(
                    "recorded production snapshot changed; stale production input",
                    code="stale_production",
                )
    return run_production(request, cancel_event=cancel_event)


def production_status(run_dir: Path) -> dict[str, Any]:
    root = Path(run_dir).expanduser().resolve()
    if not root.is_dir():
        raise ProductionError(f"production run not found: {root}", code="run_missing")
    state_path = root / "state" / "production-state.json"
    report_path = root / "reports" / "production-report.json"
    gate_path = root / "reports" / "gate-report.json"
    result: dict[str, Any] = {
        "run_dir": str(root),
        "state": read_json_object(state_path) if state_path.is_file() else None,
        "gate_report": read_json_object(gate_path) if gate_path.is_file() else None,
        "production_report": read_json_object(report_path) if report_path.is_file() else None,
    }
    return result
