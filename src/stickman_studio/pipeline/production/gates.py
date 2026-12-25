"""Fail-closed Stage 6 final production gates."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ...utils.files import sha256_file
from ..audio.models import AudioHandoff
from ..audio.probe import decoded_video_frame_fingerprint
from ..manifest import canonical_sha256
from .audio_adapter import check_handoff_for_gate
from .capabilities import resolved_render_settings
from .errors import ProductionWorkspaceError
from .interfaces import fingerprint_abs, read_review_status, read_stage3_snapshot
from .models import (
    CapabilityReport,
    GateIssue,
    GateResult,
    ProductionPlan,
    ProductionRequest,
    VideoReuseIdentity,
)
from .workspace import ProductionWorkspace, ensure_destination


@dataclass(frozen=True)
class GateEvaluation:
    gate_results: tuple[GateResult, ...]
    issues: tuple[GateIssue, ...]
    handoff: AudioHandoff | None = None
    reuse_identity: VideoReuseIdentity | None = None

    @property
    def ok(self) -> bool:
        return not any(result.status == "failed" for result in self.gate_results)


def _failed_result(
    gate: str, issues: list[GateIssue], metadata: dict[str, Any] | None = None
) -> GateResult:
    return GateResult(gate=gate, status="failed", issues=tuple(issues), metadata=metadata or {})


def _passed_result(
    gate: str, metadata: dict[str, Any] | None = None, issues: list[GateIssue] | None = None
) -> GateResult:
    return GateResult(
        gate=gate, status="passed", issues=tuple(issues or []), metadata=metadata or {}
    )


def _na_result(gate: str, reason: str) -> GateResult:
    return GateResult(gate=gate, status="not_applicable", metadata={"reason": reason})


def evaluate_gates(
    plan: ProductionPlan,
    request: ProductionRequest,
    caps: CapabilityReport,
    workspace: ProductionWorkspace,
) -> GateEvaluation:
    results: list[GateResult] = []
    all_issues: list[GateIssue] = []

    def add_result(result: GateResult) -> None:
        results.append(result)
        all_issues.extend(result.issues)

    # G1 capabilities
    g1_issues: list[GateIssue] = []
    if caps.missing_capabilities:
        for item in caps.missing_capabilities:
            g1_issues.append(GateIssue("error", "capability_error", "capabilities", item))
    if not caps.ok and not g1_issues:
        g1_issues.append(
            GateIssue("error", "capability_error", "capabilities", "capability proof did not pass")
        )
    add_result(
        _failed_result("G1-capabilities", g1_issues)
        if g1_issues
        else _passed_result("G1-capabilities", caps.to_dict())
    )

    # G2 production snapshot
    g2_issues: list[GateIssue] = []
    snapshot_path = Path(plan.production_snapshot_path)
    if not snapshot_path.is_file():
        g2_issues.append(
            GateIssue(
                "error", "production_invalid", "production_snapshot", "production snapshot missing"
            )
        )
    else:
        if sha256_file(snapshot_path) != plan.production_sha256:
            g2_issues.append(
                GateIssue(
                    "error",
                    "stale_production",
                    "production_snapshot",
                    "production snapshot hash changed",
                )
            )
    if not plan.project_id.strip() or not plan.timeline:
        g2_issues.append(
            GateIssue("error", "production_invalid", "production", "missing project id or timeline")
        )
    add_result(
        _failed_result("G2-production", g2_issues) if g2_issues else _passed_result("G2-production")
    )

    handoff: AudioHandoff | None = None
    if plan.review_policy == "not_required":
        add_result(_na_result("G3-stage3", "review_policy=not_required"))
        add_result(_na_result("G4-review", "review_policy=not_required"))
    else:
        g3_issues: list[GateIssue] = []
        g4_issues: list[GateIssue] = []
        snapshot = None
        if request.stage3_run_dir is None:
            g3_issues.append(
                GateIssue(
                    "error",
                    "stage3_required_missing",
                    "stage3_run_dir",
                    "required_for_selected requires Stage 3 run",
                )
            )
        else:
            snapshot, issue = read_stage3_snapshot(request.stage3_run_dir)
            if issue is not None:
                g3_issues.append(issue)
        selected = plan.selected_review_frames
        if not selected:
            g3_issues.append(
                GateIssue(
                    "error",
                    "required_review_selection_empty",
                    "review_selected_frames",
                    "required_for_selected needs at least one selected frame",
                )
            )
        if snapshot is not None:
            if (
                snapshot.production_sha256 != plan.production_canonical_sha256
                or snapshot.source_file_sha256 != plan.production_sha256
            ):
                g3_issues.append(
                    GateIssue(
                        "error",
                        "stage3_invalid_or_stale",
                        "stage3_run_dir",
                        "Stage 3 production/source hashes do not match current production snapshot",
                        {
                            "stage3_production": snapshot.production_sha256,
                            "stage3_source": snapshot.source_file_sha256,
                        },
                        {
                            "current_production": plan.production_canonical_sha256,
                            "current_source": plan.production_sha256,
                        },
                    )
                )
            records_by_frame: dict[int, list[Any]] = {}
            for still_record in snapshot.records:
                records_by_frame.setdefault(still_record.frame, []).append(still_record)
            selected_records = []
            for frame in selected:
                candidates = [r for r in records_by_frame.get(frame, []) if r.source_valid]
                if not candidates:
                    g3_issues.append(
                        GateIssue(
                            "error",
                            "required_review_still_missing",
                            "review_selected_frames",
                            (
                                f"selected review frame {frame} is missing or not a valid "
                                "Stage 3 still"
                            ),
                            actual=frame,
                        )
                    )
                else:
                    selected_records.append(candidates[0])
        else:
            selected_records = []
        add_result(
            _failed_result("G3-stage3", g3_issues)
            if g3_issues
            else _passed_result(
                "G3-stage3",
                {"stage3_run_dir": plan.stage3_run_dir, "selected_frames": list(selected)},
            )
        )
        if request.review_root is None:
            g4_issues.append(
                GateIssue(
                    "error",
                    "review_required_missing",
                    "review_root",
                    "required_for_selected requires Stage 4 review_root",
                )
            )
        elif not selected_records:
            g4_issues.append(
                GateIssue(
                    "error",
                    "review_required_missing",
                    "review_selected_frames",
                    "no selected Stage 3 records available for review",
                )
            )
        else:
            status, issue = read_review_status(
                Path(str(request.stage3_run_dir)), request.review_root, request
            )
            if issue is not None:
                g4_issues.append(issue)
            elif status is not None:
                items = {status_item.job_id: status_item for status_item in status.items}
                for selected_record in selected_records:
                    review_item = items.get(selected_record.job_id)
                    if review_item is None:
                        g4_issues.append(
                            GateIssue(
                                "error",
                                "review_required_missing",
                                "review_root",
                                f"no Stage 4 review record for job {selected_record.job_id}",
                            )
                        )
                    elif review_item.approval_state != "approved":
                        g4_issues.append(
                            GateIssue(
                                "error",
                                "review_not_approved",
                                "approval_state",
                                (
                                    f"selected still {selected_record.job_id} state is "
                                    f"{review_item.approval_state}"
                                ),
                                review_item.approval_state,
                                "approved",
                            )
                        )
        add_result(
            _failed_result("G4-review", g4_issues)
            if g4_issues
            else _passed_result(
                "G4-review", {"selected_approved": [r.job_id for r in selected_records]}
            )
        )

    # G5 audio always mandatory AAC-only
    handoff, g5_issues, g5_meta = check_handoff_for_gate(
        Path(plan.audio_handoff_path) if plan.audio_handoff_path else None,
        timeline=plan.timeline,
        tools=request.audio_tools,
    )
    add_result(
        _failed_result("G5-audio", g5_issues, g5_meta)
        if g5_issues
        else _passed_result("G5-audio", g5_meta)
    )

    # G6 stale inputs
    g6_issues: list[GateIssue] = []
    try:
        if sha256_file(snapshot_path) != plan.production_sha256:
            g6_issues.append(
                GateIssue("error", "stale_production", "production_snapshot", "snapshot changed")
            )
    except OSError as exc:
        g6_issues.append(GateIssue("error", "stale_production", "production_snapshot", str(exc)))
    if caps.stage2_source_tree_sha256 != plan.stage2_source_tree_sha256:
        g6_issues.append(
            GateIssue(
                "error", "stale_source_tree", "stage2_source_tree", "Stage 2 source tree changed"
            )
        )
    if caps.toolchain_fingerprint != plan.toolchain_fingerprint:
        g6_issues.append(
            GateIssue("error", "stale_toolchain", "toolchain", "toolchain fingerprint changed")
        )
    if plan.audio_handoff_path and plan.audio_handoff_fingerprint:
        try:
            current_handoff_fp = fingerprint_abs(Path(plan.audio_handoff_path))[0]
            if current_handoff_fp != plan.audio_handoff_fingerprint:
                g6_issues.append(
                    GateIssue("error", "stale_audio", "audio_handoff", "handoff file changed")
                )
        except Exception as exc:
            g6_issues.append(GateIssue("error", "stale_audio", "audio_handoff", str(exc)))
    add_result(
        _failed_result("G6-stale-input", g6_issues)
        if g6_issues
        else _passed_result("G6-stale-input")
    )

    # G7 video reuse identity (if candidate exists)
    reuse_identity: VideoReuseIdentity | None = None
    reuse_path: Path | None = None
    identity_path: Path | None = None
    if request.reuse_video_path is not None:
        reuse_path = Path(request.reuse_video_path).expanduser().resolve()
        identity_path = (
            Path(request.reuse_video_identity_path).expanduser().resolve()
            if request.reuse_video_identity_path is not None
            else reuse_path.with_name(reuse_path.name + ".stickman-production-identity.json")
        )
    elif (workspace.media_dir / "video-only.mp4").is_file() and (
        workspace.state_dir / "video-identity.json"
    ).is_file():
        reuse_path = workspace.media_dir / "video-only.mp4"
        identity_path = workspace.state_dir / "video-identity.json"
    g7_issues: list[GateIssue] = []
    if reuse_path is None:
        add_result(_na_result("G7-video-reuse", "no reuse video candidate"))
    else:
        if not reuse_path.is_file():
            g7_issues.append(
                GateIssue(
                    "error",
                    "video_identity_mismatch",
                    "reuse_video_path",
                    f"reuse video missing: {reuse_path}",
                )
            )
        if identity_path is None or not identity_path.is_file():
            g7_issues.append(
                GateIssue(
                    "error",
                    "video_identity_mismatch",
                    "reuse_video_identity",
                    "recorded video identity file missing",
                )
            )
        else:
            try:
                raw = json.loads(identity_path.read_text(encoding="utf-8"))
                stored = raw if isinstance(raw, dict) else {}
                render_settings = resolved_render_settings(request)
                expected = {
                    "production_sha256": plan.production_sha256,
                    "production_canonical_sha256": plan.production_canonical_sha256,
                    "stage2_source_tree_sha256": plan.stage2_source_tree_sha256,
                    "toolchain_fingerprint": plan.toolchain_fingerprint,
                    "render_settings_sha256": canonical_sha256(render_settings.to_dict()),
                    "timeline_sha256": canonical_sha256(plan.timeline),
                }
                for key, value in expected.items():
                    if stored.get(key) != value:
                        g7_issues.append(
                            GateIssue(
                                "error",
                                "video_identity_mismatch",
                                key,
                                f"recorded video identity mismatch: {key}",
                                stored.get(key),
                                value,
                            )
                        )
                actual_sha, actual_size = fingerprint_abs(reuse_path)
                if (
                    stored.get("video_sha256") != actual_sha
                    or stored.get("video_size_bytes") != actual_size
                ):
                    g7_issues.append(
                        GateIssue(
                            "error",
                            "video_identity_mismatch",
                            "video_artifact",
                            "recorded video artifact fingerprint mismatch",
                        )
                    )
                elif reuse_path.is_file():
                    fp = decoded_video_frame_fingerprint(reuse_path, tools=request.audio_tools)
                    if (
                        stored.get("decoded_frame_fingerprint") != fp.fingerprint
                        or stored.get("frame_count") != fp.frame_count
                    ):
                        g7_issues.append(
                            GateIssue(
                                "error",
                                "video_fingerprint_mismatch",
                                "decoded_frame_fingerprint",
                                "decoded video-frame fingerprint does not match recorded identity",
                                {"fingerprint": fp.fingerprint, "frame_count": fp.frame_count},
                                {
                                    "fingerprint": stored.get("decoded_frame_fingerprint"),
                                    "frame_count": stored.get("frame_count"),
                                },
                            )
                        )
                    else:
                        reuse_identity = VideoReuseIdentity(
                            production_sha256=expected["production_sha256"],
                            production_canonical_sha256=expected["production_canonical_sha256"],
                            stage2_source_tree_sha256=expected["stage2_source_tree_sha256"],
                            toolchain_fingerprint=expected["toolchain_fingerprint"],
                            render_settings_sha256=expected["render_settings_sha256"],
                            timeline_sha256=expected["timeline_sha256"],
                            video_sha256=actual_sha,
                            video_size_bytes=actual_size,
                            decoded_frame_fingerprint=fp.fingerprint,
                            frame_count=fp.frame_count,
                        )
            except Exception as exc:
                g7_issues.append(
                    GateIssue("error", "video_identity_mismatch", "reuse_video_identity", str(exc))
                )
        add_result(
            _failed_result("G7-video-reuse", g7_issues)
            if g7_issues
            else _passed_result(
                "G7-video-reuse", reuse_identity.to_dict() if reuse_identity else {}
            )
        )

    # G8 publish path
    g8_issues: list[GateIssue] = []
    if request.output_path is None:
        g8_issues.append(
            GateIssue("error", "output_missing", "output_path", "explicit output path is required")
        )
    else:
        try:
            ensure_destination(Path(request.output_path), request)
        except ProductionWorkspaceError as exc:
            g8_issues.append(
                GateIssue("error", getattr(exc, "code", "output_conflict"), "output_path", str(exc))
            )
    add_result(
        _failed_result("G8-publish", g8_issues)
        if g8_issues
        else _passed_result("G8-publish", {"output_path": plan.output_path})
    )

    return GateEvaluation(
        gate_results=tuple(results),
        issues=tuple(all_issues),
        handoff=handoff,
        reuse_identity=reuse_identity,
    )
