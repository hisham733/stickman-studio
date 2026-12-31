"""Stage 6 final production gate and orchestration service."""

from __future__ import annotations

import shutil
import threading
import time
from dataclasses import replace
from pathlib import Path
from typing import Any, Literal

from ...utils.files import atomic_write_json, sha256_file
from ..audio.models import AudioHandoff
from ..audio.remux import build_remux_command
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
from .final_mux_cache import (
    FINAL_MUX_IDENTITY_VERSION,
    FinalMuxCache,
    FinalMuxCacheEntry,
    FinalMuxIdentity,
    build_final_mux_identity,
    remux_command_configuration,
)
from .gates import GateEvaluation, evaluate_gates
from .graphics import probe_graphics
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
    RemuxStageResult,
    RenderSettings,
    StudioProductionSnapshot,
    VideoRenderResult,
    VideoReuseIdentity,
)
from .planner import build_plan
from .qa import final_mp4_qa, video_only_qa
from .reports import write_gate_report, write_production_report
from .thermal import summarize_thermal_report
from .timing import build_timing_report
from .video_cache import (
    VideoArtifactEvidence,
    VideoCache,
    VideoCacheEntry,
    build_artifact_identity_payload,
)
from .video_contract import (
    VIDEO_CACHE_NAMESPACE,
    VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION,
    VideoOutputContract,
    build_video_output_contract,
)
from .video_integrity import VideoVerificationError, VideoVerificationLedger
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
    *,
    render_settings: RenderSettings | None = None,
) -> VideoReuseIdentity:
    render = render_settings or resolved_render_settings(request)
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


def _project_root_for(request: ProductionRequest) -> Path:
    return (
        Path(request.project_root).expanduser().resolve()
        if request.project_root is not None
        else Path.cwd().resolve()
    )


def _video_cache_for(request: ProductionRequest) -> VideoCache:
    render = resolved_render_settings(request)
    return VideoCache(
        render.video_cache_dir,
        project_root=_project_root_for(request),
        enabled=render.video_cache_enabled,
    )


def _final_mux_cache_for(request: ProductionRequest) -> FinalMuxCache:
    render = resolved_render_settings(request)
    return FinalMuxCache(
        render.final_mux_cache_dir,
        project_root=_project_root_for(request),
        enabled=render.final_mux_cache_enabled,
    )


def _build_contract_with_graphics(
    plan: ProductionPlan,
    request: ProductionRequest,
    caps: CapabilityReport,
    graphics_report: dict[str, Any],
) -> VideoOutputContract:
    render = resolved_render_settings(request)
    return build_video_output_contract(
        plan=plan,
        caps=caps,
        request=request,
        render_settings=render,
        graphics_report=graphics_report,
    )


def _resolve_current_contract(
    plan: ProductionPlan,
    request: ProductionRequest,
    caps: CapabilityReport,
) -> tuple[VideoOutputContract | None, dict[str, Any] | None, dict[str, Any]]:
    render = resolved_render_settings(request)
    metrics: dict[str, Any] = {
        "graphics_probe_ok": False,
        "graphics_probe_ms": 0.0,
        "contract_build_ms": 0.0,
    }
    if render.remotion_entry_root is None:
        metrics["reason"] = "remotion_entry_root_missing"
        return None, None, metrics
    started = time.monotonic()
    try:
        graphics_report = probe_graphics(
            render.graphics,
            entry_root=render.remotion_entry_root,
            node_binary=render.node_binary,
        )
    except Exception as exc:
        metrics["graphics_probe_ms"] = round((time.monotonic() - started) * 1000.0, 3)
        metrics["reason"] = f"graphics_probe_failed:{getattr(exc, 'code', type(exc).__name__)}"
        return None, None, metrics
    metrics["graphics_probe_ms"] = round((time.monotonic() - started) * 1000.0, 3)
    metrics["graphics_probe_ok"] = True
    build_started = time.monotonic()
    try:
        contract = _build_contract_with_graphics(plan, request, caps, graphics_report)
    except Exception as exc:
        metrics["contract_build_ms"] = round((time.monotonic() - build_started) * 1000.0, 3)
        metrics["reason"] = f"contract_build_failed:{type(exc).__name__}"
        return None, graphics_report, metrics
    metrics["contract_build_ms"] = round((time.monotonic() - build_started) * 1000.0, 3)
    metrics["dependency_complete"] = contract.dependency_complete
    metrics["missing_dependencies"] = list(contract.missing_dependencies)
    return contract, graphics_report, metrics


def _artifact_evidence(
    *,
    contract: VideoOutputContract,
    video_sha256: str,
    video_size_bytes: int,
    decoded_frame_fingerprint: str,
    frame_count: int,
    validation: dict[str, Any],
    provenance: dict[str, Any],
) -> VideoArtifactEvidence:
    toolchain = {
        **dict(contract.renderer),
        "stage2_source_tree_sha256": contract.stage2_source_tree_sha256,
        "toolchain_fingerprint": contract.toolchain_fingerprint,
        "dependencies": contract.dependencies,
    }
    return VideoArtifactEvidence(
        video_sha256=video_sha256,
        video_size_bytes=video_size_bytes,
        decoded_frame_fingerprint=decoded_frame_fingerprint,
        frame_count=frame_count,
        duration_seconds=contract.duration_seconds,
        width=contract.width,
        height=contract.height,
        fps=float(contract.fps),
        graphics_backend=dict(contract.graphics),
        toolchain=toolchain,
        validation=dict(validation),
        provenance=dict(provenance),
    )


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
    external_video: dict[str, Any] | None = None
    if video_path is not None and video_path.is_file():
        resolved_video = video_path.expanduser().resolve()
        try:
            resolved_video.relative_to(workspace.root.resolve())
        except ValueError:
            external_video = {
                "path": str(resolved_video),
                "sha256": sha256_file(resolved_video),
                "size_bytes": resolved_video.stat().st_size,
            }
        else:
            outputs.append(video_path)
    for report_path in (
        report.report_json_path,
        report.report_markdown_path,
        workspace.reports_dir / "timing.json",
        workspace.reports_dir / "timing.md",
        workspace.reports_dir / "gate-report.json",
        workspace.reports_dir / "graphics.json",
        workspace.reports_dir / "thermal.json",
        workspace.reports_dir / "concurrency.json",
    ):
        if report_path and Path(report_path).is_file():
            outputs.append(Path(report_path))
    external_inputs: dict[str, Any] = {}
    if external_video is not None:
        external_inputs["video_only"] = external_video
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
    thermal_result: dict[str, Any] | None = None
    video_path: Path | None = None
    remux_result = None
    final_qa: dict[str, Any] | None = None
    output_path: Path | None = None
    output_sha: str | None = None
    output_size: int | None = None
    warnings: list[str] = []
    ledger = VideoVerificationLedger()
    video_cache_report: dict[str, Any] = {
        "cache_hit": False,
        "reason": "not_evaluated",
        "schema_version": VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION,
        "namespace": VIDEO_CACHE_NAMESPACE,
        "key": None,
        "invalidation_reasons": [],
        "video_reuse_source": "none",
        "render_skipped": False,
        "render_executed": False,
        "lookup_ms": 0.0,
        "verification_ms": 0.0,
        "bytes_read": 0,
        "bytes_reused": 0,
        "bytes_stored": 0,
        "measured": True,
    }
    remux_cache_report: dict[str, Any] = {
        "cache_hit": False,
        "reason": "not_evaluated",
        "schema_version": FINAL_MUX_IDENTITY_VERSION,
        "key": None,
        "remux_reused": False,
        "remux_executed": False,
        "lookup_ms": 0.0,
        "verification_ms": 0.0,
        "bytes_read": 0,
        "bytes_reused": 0,
        "bytes_stored": 0,
        "measured": True,
    }
    video_reuse_source = "none"
    video_rendered = False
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
                gate_eval = evaluate_gates(
                    plan,
                    request,
                    caps,
                    workspace,
                    verification_ledger=ledger,
                )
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
                if request.reuse_video_path is not None:
                    video_cache_report["reason"] = "explicit_reuse_failed"
                elif any(issue.code == "video_identity_mismatch" for issue in gate_eval.issues):
                    video_cache_report["reason"] = "workspace_reuse_invalid"
            else:
                handoff = gate_eval.handoff
                render_settings = resolved_render_settings(request)
                contract: VideoOutputContract | None = None
                graphics_report_for_render: dict[str, Any] | None = None
                contract_metrics: dict[str, Any] = {}
                reuse_path = gate_eval.reuse_video_path
                reuse_sha = gate_eval.reuse_video_sha256
                reuse_size = gate_eval.reuse_video_size_bytes
                reuse_fp = gate_eval.reuse_decoded_frame_fingerprint
                reuse_frames = gate_eval.reuse_frame_count
                reuse_source = gate_eval.reuse_source
                if reuse_path is None and gate_eval.reuse_identity is not None:
                    candidate_path, _ = _reuse_candidate(request, workspace)
                    if candidate_path is not None:
                        reuse_path = candidate_path
                        reuse_sha = gate_eval.reuse_identity.video_sha256
                        reuse_size = gate_eval.reuse_identity.video_size_bytes
                        reuse_fp = gate_eval.reuse_identity.decoded_frame_fingerprint
                        reuse_frames = gate_eval.reuse_identity.frame_count
                        reuse_source = "legacy_gate_reuse"
                if reuse_path is None and request.reuse_video_path is None:
                    cache = _video_cache_for(request)
                    if not render_settings.video_cache_enabled:
                        video_cache_report.update({"reason": "disabled", "cache_hit": False})
                    elif render_settings.serve_url:
                        video_cache_report.update(
                            {
                                "reason": "explicit_serve_url_unverified",
                                "cache_hit": False,
                                "invalidation_reasons": ["explicit_serve_url_unverified"],
                            }
                        )
                    else:
                        marker_ok, marker_reason = cache.marker_status()
                        if not marker_ok:
                            video_cache_report.update(
                                {"reason": marker_reason, "cache_hit": False}
                            )
                        else:
                            contract, graphics_report_for_render, contract_metrics = (
                                _resolve_current_contract(plan, request, caps)
                            )
                            if contract is None:
                                video_cache_report.update(
                                    {
                                        "reason": contract_metrics.get(
                                            "reason", "contract_unavailable"
                                        ),
                                        "cache_hit": False,
                                        "contract_metrics": contract_metrics,
                                    }
                                )
                            else:
                                lookup = cache.lookup(contract, tools=request.audio_tools)
                                lookup_metrics = dict(lookup.metrics or {})
                                video_cache_report.update(
                                    {
                                        "cache_hit": bool(lookup.hit),
                                        "reason": lookup_metrics.get("reason", lookup.reason),
                                        "key": contract.key,
                                        "schema_version": VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION,
                                        "namespace": VIDEO_CACHE_NAMESPACE,
                                        "lookup_ms": lookup_metrics.get("lookup_ms", 0.0),
                                        "verification_ms": lookup_metrics.get(
                                            "verification_ms", 0.0
                                        ),
                                        "bytes_read": lookup_metrics.get("bytes_read", 0),
                                        "bytes_reused": lookup_metrics.get("bytes_reused", 0),
                                        "decoded_fingerprint_verified": bool(
                                            lookup_metrics.get("decoded_fingerprint_verified")
                                        ),
                                        "dependency_complete": contract.dependency_complete,
                                        "missing_dependencies": list(
                                            contract.missing_dependencies
                                        ),
                                        "invalidation_reasons": list(
                                            lookup.invalidation_reasons
                                        ),
                                        "contract_metrics": contract_metrics,
                                    }
                                )
                                if lookup.hit and lookup.entry is not None:
                                    entry: VideoCacheEntry = lookup.entry
                                    reuse_path = entry.video_path
                                    reuse_sha = entry.artifact.video_sha256
                                    reuse_size = entry.artifact.video_size_bytes
                                    reuse_fp = entry.artifact.decoded_frame_fingerprint
                                    reuse_frames = entry.artifact.frame_count
                                    reuse_source = "persistent_video_cache"
                                    ledger.record(
                                        entry.video_path,
                                        sha256=entry.artifact.video_sha256,
                                        size_bytes=entry.artifact.video_size_bytes,
                                        fingerprint=entry.artifact.decoded_frame_fingerprint,
                                        frame_count=entry.artifact.frame_count,
                                        source="persistent_video_cache",
                                    )
                reuse_ok = (
                    reuse_path is not None
                    and reuse_sha is not None
                    and reuse_fp is not None
                    and reuse_frames is not None
                )
                with journal.stage("video_reuse_check") as span:
                    span.metadata.update(
                        {
                            "reused": reuse_ok,
                            "reuse_source": reuse_source if reuse_ok else "none",
                            "render_skipped": reuse_ok,
                            "cache_key": video_cache_report.get("key"),
                        }
                    )
                if reuse_ok and reuse_path is not None:
                    assert (
                        reuse_sha is not None
                        and reuse_fp is not None
                        and reuse_frames is not None
                    )
                    video_reuse_source = reuse_source or "reuse"
                    ledger.record(
                        reuse_path,
                        sha256=reuse_sha,
                        size_bytes=int(reuse_size or 0),
                        fingerprint=reuse_fp,
                        frame_count=reuse_frames,
                        source=video_reuse_source,
                    )
                    video_result = VideoRenderResult(
                        path=str(reuse_path),
                        sha256=reuse_sha,
                        size_bytes=int(reuse_size or 0),
                        command=[],
                        elapsed_seconds=0.0,
                        reused=True,
                        decoded_frame_fingerprint=reuse_fp,
                        frame_count=reuse_frames,
                    )
                    video_path = reuse_path
                    if video_reuse_source in (
                        "explicit_legacy_manual",
                        "explicit_contract",
                    ):
                        video_cache_report["reason"] = "explicit_reuse_validated"
                    elif video_reuse_source in (
                        "workspace_legacy_manual",
                        "workspace_contract",
                    ):
                        if video_cache_report.get("reason") in ("not_evaluated", None):
                            video_cache_report["reason"] = "workspace_reuse"
                    if gate_eval.reuse_metrics:
                        video_cache_report["reuse_metrics"] = dict(gate_eval.reuse_metrics)
                else:
                    video_reuse_source = "fresh_render"
                    video_rendered = True
                    props_path = workspace.inputs_dir / "render-props.json"
                    atomic_write_json(props_path, {"production": snapshot.payload})
                    video_target = workspace.media_dir / "video-only.mp4"
                    if video_target.exists():
                        raise ProductionWorkspaceError(
                            (
                                "refusing to overwrite existing video-only artifact without "
                                f"valid reuse identity: {video_target}"
                            ),
                            code="workspace_conflict",
                        )
                    with journal.stage("video_render") as span:
                        fresh_result = render_video_only(
                            render_settings,
                            props_path=props_path,
                            output_path=video_target,
                            cancel_event=cancel_event,
                            graphics_report=graphics_report_for_render,
                        )
                        if fresh_result.graphics is not None:
                            selected = fresh_result.graphics.get("selected") or {}
                            span.metadata["graphics"] = {
                                "requested_profile": render_settings.graphics.profile,
                                "requested_output_policy": render_settings.graphics.output_policy,
                                "resolved_profile": fresh_result.graphics.get(
                                    "resolvedProfile"
                                ),
                                "backend": selected.get("backend"),
                                "hardware_accelerated": selected.get("hardwareAccelerated"),
                                "gl": selected.get("gl"),
                                "vendor": selected.get("vendor"),
                                "gl_renderer": selected.get("glRenderer"),
                                "fallback_reason": fresh_result.graphics.get("fallbackReason"),
                                "hardware_encoding": selected.get("hardwareEncoding"),
                                "timings": fresh_result.graphics.get("timings"),
                            }
                            atomic_write_json(
                                workspace.reports_dir / "graphics.json",
                                fresh_result.graphics,
                            )
                        if fresh_result.thermal is not None:
                            thermal_result = fresh_result.thermal
                            span.metadata["thermal"] = summarize_thermal_report(thermal_result)
                            atomic_write_json(
                                workspace.reports_dir / "thermal.json",
                                thermal_result,
                            )
                        if fresh_result.concurrency is not None:
                            decision = fresh_result.concurrency
                            span.metadata["concurrency"] = {
                                "requested_profile": decision.get("requested_profile"),
                                "requested_concurrency": decision.get("requested_concurrency"),
                                "selected_concurrency": decision.get(
                                    "selected_concurrency"
                                ),
                                "fallback_used": decision.get("fallback_used"),
                                "fallback_reasons": decision.get("fallback_reasons"),
                                "reasons": decision.get("reasons"),
                                "thermal_decision": (
                                    decision.get("thermal") or {}
                                ).get("decision"),
                                "selection_overhead_ms": decision.get(
                                    "selection_overhead_ms"
                                ),
                            }
                            atomic_write_json(
                                workspace.reports_dir / "concurrency.json",
                                decision,
                            )
                    video_path = video_target
                    video_result = replace(fresh_result, reused=False)
                with journal.stage("video_only_qa") as span:
                    before_reused = ledger.decode_reused
                    before_executed = ledger.decode_executed
                    vqa = video_only_qa(
                        Path(video_result.path),
                        timeline=plan.timeline,
                        tools=request.audio_tools,
                        verification_ledger=ledger,
                        verification_source="video_only_qa",
                    )
                    span.metadata.update(
                        {
                            "decoded_fingerprint_reused": ledger.decode_reused > before_reused,
                            "decoded_fingerprint_executed": (
                                ledger.decode_executed > before_executed
                            ),
                        }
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
                    vqa_fp = vqa.get("decoded_frame_fingerprint") or (
                        video_result.decoded_frame_fingerprint
                    )
                    vqa_frames = vqa.get("frame_count") or video_result.frame_count
                    if vqa_fp is not None and vqa_frames is not None:
                        video_result = replace(
                            video_result,
                            decoded_frame_fingerprint=str(vqa_fp),
                            frame_count=int(vqa_frames),
                        )
                if video_rendered:
                    assert video_path is not None
                    fp_value = video_result.decoded_frame_fingerprint
                    fp_frames = video_result.frame_count
                    if fp_value is None or fp_frames is None:
                        raise ProductionQAError(
                            "video-only QA did not return a decoded frame fingerprint",
                            code="video_qa_failed",
                        )
                    effective_render = resolved_render_settings(request)
                    if video_result.concurrency is not None:
                        selected = video_result.concurrency.get("selected_concurrency")
                        if isinstance(selected, int) and not isinstance(selected, bool):
                            effective_render = replace(
                                effective_render,
                                concurrency=selected,
                                concurrency_explicit=False,
                            )
                    identity = _identity_for(
                        plan,
                        request,
                        video_path,
                        fp_value,
                        fp_frames,
                        render_settings=effective_render,
                    )
                    atomic_write_json(
                        workspace.state_dir / "video-identity.json", identity.to_dict()
                    )
                    if (
                        contract is None
                        and render_settings.video_cache_enabled
                        and not render_settings.serve_url
                        and isinstance(video_result.graphics, dict)
                    ):
                        try:
                            contract = _build_contract_with_graphics(
                                plan, request, caps, video_result.graphics
                            )
                        except Exception as exc:
                            contract_metrics = {
                                "reason": f"contract_build_failed:{type(exc).__name__}",
                                "dependency_complete": False,
                            }
                    if contract is not None:
                        video_cache_report.update(
                            {
                                "key": contract.key,
                                "schema_version": VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION,
                                "namespace": VIDEO_CACHE_NAMESPACE,
                                "dependency_complete": contract.dependency_complete,
                                "missing_dependencies": list(contract.missing_dependencies),
                            }
                        )
                    validation = {
                        "ok": True,
                        "video_only_qa_ok": bool(vqa.get("ok")),
                        "render_status": "completed",
                        "thermal_status": str(
                            (video_result.thermal or {}).get("status") or "unknown"
                        ),
                        "thermal_aborted": bool(
                            isinstance(video_result.thermal, dict)
                            and video_result.thermal.get("status") == "aborted"
                        ),
                        "cancelled": bool(cancel_event is not None and cancel_event.is_set()),
                        "frame_count": fp_frames,
                        "checks": [
                            str(item.get("name"))
                            for item in vqa.get("checks", [])
                            if isinstance(item, dict)
                        ],
                    }
                    if contract is not None and contract.dependency_complete:
                        evidence = _artifact_evidence(
                            contract=contract,
                            video_sha256=video_result.sha256,
                            video_size_bytes=video_result.size_bytes,
                            decoded_frame_fingerprint=fp_value,
                            frame_count=fp_frames,
                            validation=validation,
                            provenance={
                                "source": "stage6_video_render",
                                "run_id": workspace.run_id,
                                "invocation_id": invocation_id,
                                "production_canonical_sha256": (
                                    plan.production_canonical_sha256
                                ),
                            },
                        )
                        atomic_write_json(
                            workspace.state_dir / "video-output-identity.json",
                            build_artifact_identity_payload(contract, evidence),
                        )
                        if render_settings.video_cache_enabled:
                            cache = _video_cache_for(request)
                            store_result = cache.store(
                                contract,
                                video_path,
                                evidence,
                                tools=request.audio_tools,
                            )
                            store_metrics = dict(store_result.metrics or {})
                            video_cache_report.update(
                                {
                                    "cache_hit": False,
                                    "store": {
                                        "stored": store_result.stored,
                                        "reason": store_result.reason,
                                        "store_ms": store_metrics.get("store_ms", 0.0),
                                        "bytes_written": store_metrics.get(
                                            "bytes_written", 0
                                        ),
                                    },
                                    "stored": store_result.stored,
                                    "store_reason": store_result.reason,
                                    "bytes_stored": store_metrics.get("bytes_written", 0),
                                }
                            )
                            if video_cache_report.get("reason") in (
                                "not_evaluated",
                                None,
                            ):
                                video_cache_report["reason"] = store_metrics.get(
                                    "reason", "miss"
                                )
                    elif render_settings.video_cache_enabled and not render_settings.serve_url:
                        if contract is not None:
                            video_cache_report["reason"] = "dependency_incomplete"
                            video_cache_report["invalidation_reasons"] = [
                                f"missing_dependency:{item}"
                                for item in contract.missing_dependencies
                            ]
                        elif video_cache_report.get("reason") in (
                            "not_evaluated",
                            None,
                            "marker_missing",
                        ):
                            video_cache_report["reason"] = contract_metrics.get(
                                "reason", "contract_unavailable"
                            )
                video_cache_report.update(
                    {
                        "video_reuse_source": video_reuse_source,
                        "render_skipped": not video_rendered,
                        "render_executed": video_rendered,
                    }
                )
                state.update({"status": "video_ready", "video_path": video_result.path})
                workspace.write_state(state)
                if handoff is None:
                    raise GateError(
                        "gate passed without required AAC handoff", code="audio_aac_missing"
                    )
                staged_output = workspace.media_dir / f"final-staged-{invocation_id}.mp4"
                if staged_output.exists():
                    staged_output.unlink()
                final_mux_cache = _final_mux_cache_for(request)
                final_mux_identity: FinalMuxIdentity | None = None
                final_mux_entry: FinalMuxCacheEntry | None = None
                final_mux_hit = False
                if not render_settings.final_mux_cache_enabled:
                    remux_cache_report.update({"reason": "disabled", "cache_hit": False})
                elif handoff.aac_path is None:
                    remux_cache_report.update(
                        {"reason": "audio_aac_missing", "cache_hit": False}
                    )
                elif not (
                    isinstance(caps.audio_toolchain, dict)
                    and caps.audio_toolchain.get("fingerprint")
                ):
                    remux_cache_report.update(
                        {"reason": "audio_toolchain_evidence_missing", "cache_hit": False}
                    )
                elif (
                    video_result.decoded_frame_fingerprint is None
                    or video_result.frame_count is None
                ):
                    remux_cache_report.update(
                        {"reason": "video_fingerprint_missing", "cache_hit": False}
                    )
                else:
                    aac_path = Path(str(handoff.aac_path)).expanduser().resolve()
                    try:
                        audio_sha, audio_size = fingerprint_abs(aac_path)
                    except Exception:
                        audio_sha, audio_size = "", -1
                    if audio_size < 0:
                        remux_cache_report.update(
                            {"reason": "audio_fingerprint_failed", "cache_hit": False}
                        )
                    else:
                        command_config = remux_command_configuration(
                            video_path=Path(video_result.path),
                            audio_master_path=aac_path,
                            output_path=staged_output,
                            profile=handoff.profile,
                            tools=request.audio_tools,
                        )
                        final_mux_identity = build_final_mux_identity(
                            video_sha256=video_result.sha256,
                            video_size_bytes=video_result.size_bytes,
                            decoded_frame_fingerprint=video_result.decoded_frame_fingerprint,
                            frame_count=video_result.frame_count,
                            audio_sha256=audio_sha,
                            audio_size_bytes=audio_size,
                            profile=handoff.profile,
                            command_configuration=command_config,
                            audio_toolchain=dict(caps.audio_toolchain),
                        )
                        mux_lookup = final_mux_cache.lookup(
                            final_mux_identity, tools=request.audio_tools
                        )
                        mux_lookup_metrics = dict(mux_lookup.metrics or {})
                        remux_cache_report.update(
                            {
                                "cache_hit": bool(mux_lookup.hit),
                                "reason": mux_lookup_metrics.get(
                                    "reason", mux_lookup.reason
                                ),
                                "key": final_mux_identity.key,
                                "schema_version": FINAL_MUX_IDENTITY_VERSION,
                                "lookup_ms": mux_lookup_metrics.get("lookup_ms", 0.0),
                                "verification_ms": mux_lookup_metrics.get(
                                    "verification_ms", 0.0
                                ),
                                "bytes_read": mux_lookup_metrics.get("bytes_read", 0),
                                "bytes_reused": mux_lookup_metrics.get("bytes_reused", 0),
                            }
                        )
                        if mux_lookup.hit and mux_lookup.entry is not None:
                            mux_entry = mux_lookup.entry
                            try:
                                shutil.copyfile(mux_entry.final_path, staged_output)
                                copied_sha, copied_size = fingerprint_abs(staged_output)
                                if (
                                    copied_sha != mux_entry.final_sha256
                                    or copied_size != mux_entry.final_size_bytes
                                ):
                                    raise ValueError("copied final artifact fingerprint mismatch")
                            except Exception as exc:
                                if staged_output.exists():
                                    staged_output.unlink()
                                remux_cache_report.update(
                                    {
                                        "cache_hit": False,
                                        "reason": "cache_artifact_copy_failed",
                                        "error": str(exc),
                                    }
                                )
                            else:
                                final_mux_hit = True
                                final_mux_entry = mux_entry
                                cached_metrics = mux_entry.validation.get("metrics")
                                intended_command = build_remux_command(
                                    video_path=Path(video_result.path),
                                    audio_master_path=aac_path,
                                    output_path=staged_output,
                                    profile=handoff.profile,
                                    tools=request.audio_tools,
                                )
                                remux_result = RemuxStageResult(
                                    status="passed",
                                    output_path=str(staged_output.resolve()),
                                    command=intended_command,
                                    command_validated_copy_only=True,
                                    video_fingerprint_before=(
                                        video_result.decoded_frame_fingerprint
                                    ),
                                    video_fingerprint_after=str(
                                        mux_entry.identity.get("decoded_frame_fingerprint")
                                    ),
                                    frame_count_before=video_result.frame_count,
                                    frame_count_after=int(
                                        mux_entry.identity.get("frame_count") or 0
                                    ),
                                    metrics=(
                                        dict(cached_metrics)
                                        if isinstance(cached_metrics, dict)
                                        else {}
                                    ),
                                    issues=(),
                                    remux_elapsed_seconds=0.0,
                                    post_validation_seconds=0.0,
                                    integrity_seconds=0.0,
                                    reused=True,
                                    cache_metrics=mux_lookup_metrics,
                                )
                with journal.stage("audio_remux") as span:
                    if final_mux_hit and remux_result is not None:
                        span.metadata.update(
                            {
                                "status": remux_result.status,
                                "reused": True,
                                "cache_key": remux_cache_report.get("key"),
                                "reason": remux_cache_report.get("reason"),
                                "remux_seconds": 0.0,
                            }
                        )
                        remux_cache_report.update(
                            {
                                "remux_reused": True,
                                "remux_executed": False,
                                "reuse_source": "final_mux_cache",
                            }
                        )
                    else:
                        remux_result = perform_audio_remux(
                            video_path=Path(video_result.path),
                            handoff=handoff,
                            staged_output=staged_output,
                            timeline=plan.timeline,
                            tools=request.audio_tools,
                            cancel_event=cancel_event,
                            verification_ledger=ledger,
                        )
                        span.metadata.update(
                            {
                                "status": remux_result.status,
                                "reused": False,
                                "command_validated_copy_only": (
                                    remux_result.command_validated_copy_only
                                ),
                                "remux_seconds": remux_result.remux_elapsed_seconds,
                                "post_validation_seconds": (
                                    remux_result.post_validation_seconds
                                ),
                                "cache_key": remux_cache_report.get("key"),
                                "cache_reason": remux_cache_report.get("reason"),
                            }
                        )
                        remux_cache_report.update(
                            {"remux_reused": False, "remux_executed": True}
                        )
                if remux_result is None or remux_result.status != "passed":
                    if remux_result is not None:
                        issues.extend(remux_result.issues)
                        status = (
                            "cancelled"
                            if str(remux_result.status) == "cancelled"
                            else "failed"
                        )
                    else:
                        status = "failed"
                    if staged_output.exists():
                        staged_output.unlink()
                else:
                    with journal.stage("audio_post_validation") as span:
                        span.metadata["post_validation_seconds"] = (
                            remux_result.post_validation_seconds
                        )
                        span.metadata["reused"] = remux_result.reused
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
                    if (
                        not final_mux_hit
                        and final_mux_identity is not None
                        and final_mux_entry is None
                        and render_settings.final_mux_cache_enabled
                    ):
                        final_validation = {
                            "ok": True,
                            "remux_status": remux_result.status,
                            "final_qa_ok": bool(final_qa.get("ok")),
                            "copy_only_command": bool(
                                remux_result.command_validated_copy_only
                            ),
                            "cancelled": str(remux_result.status) == "cancelled",
                            "thermal_aborted": False,
                            "metrics": dict(remux_result.metrics),
                            "video_fingerprint_before": (
                                remux_result.video_fingerprint_before
                            ),
                            "video_fingerprint_after": (
                                remux_result.video_fingerprint_after
                            ),
                            "frame_count_before": remux_result.frame_count_before,
                            "frame_count_after": remux_result.frame_count_after,
                        }
                        mux_store_result = final_mux_cache.store(
                            final_mux_identity,
                            staged_output,
                            validation=final_validation,
                            provenance={
                                "source": "stage6_audio_remux",
                                "run_id": workspace.run_id,
                                "invocation_id": invocation_id,
                                "production_canonical_sha256": (
                                    plan.production_canonical_sha256
                                ),
                            },
                        )
                        mux_store_metrics = dict(mux_store_result.metrics or {})
                        remux_cache_report.update(
                            {
                                "stored": mux_store_result.stored,
                                "store_reason": mux_store_result.reason,
                                "store": {
                                    "stored": mux_store_result.stored,
                                    "reason": mux_store_result.reason,
                                    "store_ms": mux_store_metrics.get("store_ms", 0.0),
                                    "bytes_written": mux_store_metrics.get(
                                        "bytes_written", 0
                                    ),
                                },
                                "bytes_stored": mux_store_metrics.get("bytes_written", 0),
                            }
                        )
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
        thermal_report = getattr(exc, "thermal_report", None)
        artifact: str | None = None
        if isinstance(thermal_report, dict):
            thermal_result = thermal_report
            thermal_path = workspace.reports_dir / "thermal.json"
            try:
                atomic_write_json(thermal_path, thermal_report)
                artifact = str(thermal_path.resolve())
            except OSError:
                artifact = None
        issue = GateIssue(
            "error",
            getattr(exc, "code", "video_render_error"),
            "video_render",
            str(exc),
            artifact=artifact,
        )
        issues.append(issue)
        status = "cancelled" if getattr(exc, "code", "") == "video_render_cancelled" else "failed"
    except ProductionQAError as exc:
        issues.append(GateIssue("error", getattr(exc, "code", "qa_failed"), "qa", str(exc)))
        status = "failed"
    except VideoVerificationError as exc:
        issues.append(
            GateIssue(
                "error",
                getattr(exc, "code", "video_integrity_failed"),
                "video_integrity",
                str(exc),
            )
        )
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
        thermal=thermal_result,
        capability_cache=caps.cache if caps is not None else None,
        video_cache=video_cache_report,
        remux_cache=remux_cache_report,
        verification=ledger.snapshot(),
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
            workspace.write_state(state)
        except Exception as exc:
            warnings.append(f"manifest write failed: {exc}")
            report = replace(report, warnings=tuple(warnings))
            write_production_report(report, workspace.reports_dir)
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
