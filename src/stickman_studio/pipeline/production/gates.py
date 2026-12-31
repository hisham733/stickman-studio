"""Fail-closed Stage 6 final production gates."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from ...utils.files import sha256_file
from ..audio.models import AudioHandoff
from ..audio.probe import decoded_video_frame_fingerprint
from ..manifest import canonical_sha256
from .audio_adapter import check_handoff_for_gate
from .capabilities import resolved_render_settings
from .errors import GraphicsBackendError, ProductionWorkspaceError
from .graphics import probe_graphics
from .interfaces import fingerprint_abs, read_review_status, read_stage3_snapshot
from .models import (
    CapabilityReport,
    GateIssue,
    GateResult,
    ProductionPlan,
    ProductionRequest,
    VideoReuseIdentity,
)
from .video_contract import (
    VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION,
    build_video_output_contract,
    validate_video_contract_compatibility,
    video_output_contract_key,
)
from .video_integrity import VideoVerificationLedger
from .workspace import ProductionWorkspace, ensure_destination


@dataclass(frozen=True)
class GateEvaluation:
    gate_results: tuple[GateResult, ...]
    issues: tuple[GateIssue, ...]
    handoff: AudioHandoff | None = None
    reuse_identity: VideoReuseIdentity | None = None
    reuse_video_path: Path | None = None
    reuse_video_sha256: str | None = None
    reuse_video_size_bytes: int | None = None
    reuse_decoded_frame_fingerprint: str | None = None
    reuse_frame_count: int | None = None
    reuse_contract: dict[str, Any] | None = None
    reuse_source: str | None = None
    reuse_metrics: dict[str, Any] = field(default_factory=dict)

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


def _verify_video_fingerprint(
    ledger: VideoVerificationLedger | None,
    path: Path,
    *,
    tools: Any,
    expected_sha256: str | None = None,
    expected_size_bytes: int | None = None,
    source: str = "g7_video_reuse",
) -> Any:
    if ledger is not None:
        return ledger.verify(
            path,
            tools=tools,
            expected_sha256=expected_sha256,
            expected_size_bytes=expected_size_bytes,
            source=source,
        )
    return decoded_video_frame_fingerprint(path, tools=tools)


def _contract_identity_from_payload(payload: dict[str, Any]) -> dict[str, Any] | None:
    raw = payload.get("video_output_contract")
    if isinstance(raw, dict):
        return raw
    return None


def evaluate_gates(
    plan: ProductionPlan,
    request: ProductionRequest,
    caps: CapabilityReport,
    workspace: ProductionWorkspace,
    *,
    verification_ledger: VideoVerificationLedger | None = None,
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
            snapshot, issue = read_stage3_snapshot(
                request.stage3_run_dir, entry_root=resolved_render_settings(request).remotion_entry_root
            )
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

    # G7 video reuse identity (legacy manual or versioned output contract)
    reuse_identity: VideoReuseIdentity | None = None
    reuse_video_path: Path | None = None
    reuse_video_sha256: str | None = None
    reuse_video_size_bytes: int | None = None
    reuse_decoded_fp: str | None = None
    reuse_frame_count: int | None = None
    reuse_contract: dict[str, Any] | None = None
    reuse_source: str | None = None
    reuse_metrics: dict[str, Any] = {}
    reuse_path: Path | None = None
    identity_path: Path | None = None
    requested_render = resolved_render_settings(request)
    explicit_reuse = request.reuse_video_path is not None
    workspace_legacy_identity = workspace.state_dir / "video-identity.json"
    workspace_contract_identity = workspace.state_dir / "video-output-identity.json"
    if explicit_reuse:
        assert request.reuse_video_path is not None
        reuse_path = Path(request.reuse_video_path).expanduser().resolve()
        identity_path = (
            Path(request.reuse_video_identity_path).expanduser().resolve()
            if request.reuse_video_identity_path is not None
            else reuse_path.with_name(reuse_path.name + ".stickman-production-identity.json")
        )
    elif (workspace.media_dir / "video-only.mp4").is_file() and (
        workspace_legacy_identity.is_file() or workspace_contract_identity.is_file()
    ):
        reuse_path = workspace.media_dir / "video-only.mp4"
        if requested_render.concurrency_profile == "manual" and workspace_legacy_identity.is_file():
            identity_path = workspace_legacy_identity
        elif workspace_contract_identity.is_file():
            identity_path = workspace_contract_identity
        else:
            identity_path = workspace_legacy_identity
    g7_issues: list[GateIssue] = []
    g7_metadata: dict[str, Any] = {}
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
        payload: dict[str, Any] = {}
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
                if isinstance(raw, dict):
                    payload = raw
                else:
                    raise ValueError("reuse identity JSON must be an object")
            except Exception as exc:
                g7_issues.append(
                    GateIssue("error", "video_identity_mismatch", "reuse_video_identity", str(exc))
                )
        stored_contract = _contract_identity_from_payload(payload) if payload else None
        if (
            not payload
            and not g7_issues
            and identity_path is not None
            and identity_path.is_file()
        ):
            g7_issues.append(
                GateIssue(
                    "error",
                    "video_identity_mismatch",
                    "reuse_video_identity",
                    "recorded video identity is empty or invalid",
                )
            )
        if stored_contract is not None:
            # Versioned Stage 7.6.4A contract reuse is allowed for any concurrency
            # profile when every contract and artifact integrity requirement matches.
            source_label = "explicit_contract" if explicit_reuse else "workspace_contract"
            if not reuse_path.is_file():
                pass
            else:
                if payload.get("namespace") not in (
                    None,
                    "stickman-video-output-identity",
                ) or payload.get("schema_version") not in (None, "1.0"):
                    g7_issues.append(
                        GateIssue(
                            "error",
                            "video_identity_mismatch",
                            "reuse_video_identity",
                            "unsupported video output identity schema/namespace",
                        )
                    )
                stored_sha = payload.get("video_sha256")
                stored_size = payload.get("video_size_bytes")
                stored_fp = payload.get("decoded_frame_fingerprint")
                stored_frames = payload.get("frame_count")
                try:
                    actual_sha, actual_size = fingerprint_abs(reuse_path)
                except Exception as exc:
                    actual_sha, actual_size = "", -1
                    g7_issues.append(
                        GateIssue(
                            "error", "video_identity_mismatch", "video_artifact", str(exc)
                        )
                    )
                if actual_size >= 0 and (
                    stored_sha != actual_sha or stored_size != actual_size
                ):
                    g7_issues.append(
                        GateIssue(
                            "error",
                            "video_identity_mismatch",
                            "video_artifact",
                            "recorded video artifact fingerprint mismatch",
                        )
                    )
                if not isinstance(stored_fp, str) or len(stored_fp) != 64:
                    g7_issues.append(
                        GateIssue(
                            "error",
                            "video_identity_mismatch",
                            "decoded_frame_fingerprint",
                            "decoded video-frame fingerprint is missing or invalid",
                        )
                    )
                else:
                    try:
                        fp = _verify_video_fingerprint(
                            verification_ledger,
                            reuse_path,
                            tools=request.audio_tools,
                            expected_sha256=actual_sha if actual_size >= 0 else None,
                            expected_size_bytes=actual_size if actual_size >= 0 else None,
                            source=f"g7_{source_label}",
                        )
                    except Exception as exc:
                        g7_issues.append(
                            GateIssue(
                                "error",
                                "video_fingerprint_mismatch",
                                "decoded_frame_fingerprint",
                                f"decoded video-frame verification failed: {exc}",
                            )
                        )
                    else:
                        if stored_fp != fp.fingerprint or stored_frames != fp.frame_count:
                            g7_issues.append(
                                GateIssue(
                                    "error",
                                    "video_fingerprint_mismatch",
                                    "decoded_frame_fingerprint",
                                    (
                                        "decoded video-frame fingerprint does not match "
                                        "recorded identity"
                                    ),
                                    {"fingerprint": fp.fingerprint, "frame_count": fp.frame_count},
                                    {"fingerprint": stored_fp, "frame_count": stored_frames},
                                )
                            )
                        else:
                            reuse_decoded_fp = fp.fingerprint
                            reuse_frame_count = fp.frame_count
                for required_field in (
                    "video_contract_key",
                    "video_sha256",
                    "video_size_bytes",
                    "decoded_frame_fingerprint",
                    "frame_count",
                    "duration_seconds",
                    "width",
                    "height",
                    "fps",
                    "graphics_backend",
                    "toolchain",
                    "validation",
                    "provenance",
                ):
                    if required_field not in payload or payload.get(required_field) in (
                        None,
                        {},
                        "",
                    ):
                        g7_issues.append(
                            GateIssue(
                                "error",
                                "video_identity_mismatch",
                                required_field,
                                f"video output identity is missing {required_field}",
                            )
                        )
                if not g7_issues:
                    try:
                        entry_root = requested_render.remotion_entry_root
                        if entry_root is None:
                            raise GraphicsBackendError(
                                "Remotion entry root is not configured",
                                code="capability_error",
                            )
                        graphics_report = probe_graphics(
                            requested_render.graphics,
                            entry_root=entry_root,
                            node_binary=requested_render.node_binary,
                        )
                        current_contract = build_video_output_contract(
                            plan=plan,
                            caps=caps,
                            request=request,
                            render_settings=requested_render,
                            graphics_report=graphics_report,
                        )
                    except Exception as exc:
                        g7_issues.append(
                            GateIssue(
                                "error",
                                "video_identity_mismatch",
                                "video_output_contract",
                                f"unable to build current video output contract: {exc}",
                            )
                        )
                    else:
                        reasons = validate_video_contract_compatibility(
                            stored_contract, current_contract
                        )
                        if stored_contract != current_contract.to_dict() and not reasons:
                            reasons = ["contract_changed"]
                        if reasons:
                            g7_issues.append(
                                GateIssue(
                                    "error",
                                    "video_identity_mismatch",
                                    "video_output_contract",
                                    "video output contract mismatch: " + ", ".join(reasons),
                                    video_output_contract_key(stored_contract),
                                    current_contract.key,
                                )
                            )
                            reuse_metrics["invalidation_reasons"] = list(reasons)
                        else:
                            contract_frame_count = current_contract.frame_count
                            if (
                                payload.get("frame_count") != contract_frame_count
                                or payload.get("width") != current_contract.width
                                or payload.get("height") != current_contract.height
                                or payload.get("duration_seconds")
                                != current_contract.duration_seconds
                            ):
                                g7_issues.append(
                                    GateIssue(
                                        "error",
                                        "video_identity_mismatch",
                                        "video_artifact_metadata",
                                        "recorded video artifact metadata does not match contract",
                                    )
                                )
                            else:
                                assert actual_sha and actual_size >= 0
                                reuse_video_path = reuse_path
                                reuse_video_sha256 = actual_sha
                                reuse_video_size_bytes = actual_size
                                reuse_contract = current_contract.to_dict()
                                reuse_source = source_label
                                reuse_metrics.update(
                                    {
                                        "reuse_source": source_label,
                                        "key": current_contract.key,
                                        "schema_version": VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION,
                                        "video_contract_key": current_contract.key,
                                        "decoded_fingerprint_verified": True,
                                    }
                                )
                                g7_metadata = {
                                    **reuse_metrics,
                                    "video_sha256": actual_sha,
                                    "video_size_bytes": actual_size,
                                    "decoded_frame_fingerprint": reuse_decoded_fp,
                                    "frame_count": reuse_frame_count,
                                    "video_output_contract_key": current_contract.key,
                                }
        elif payload:
            # Historical manual identity preservation: only manual profile keeps
            # the legacy render-settings identity contract.
            if requested_render.concurrency_profile != "manual":
                g7_issues.append(
                    GateIssue(
                        "error",
                        "video_identity_mismatch",
                        "concurrency_profile",
                        (
                            "legacy manual video identity cannot satisfy non-manual "
                            "concurrency profile; a versioned video output contract is required"
                        ),
                        requested_render.concurrency_profile,
                        "manual",
                    )
                )
            try:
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
                    if payload.get(key) != value:
                        g7_issues.append(
                            GateIssue(
                                "error",
                                "video_identity_mismatch",
                                key,
                                f"recorded video identity mismatch: {key}",
                                payload.get(key),
                                value,
                            )
                        )
                if reuse_path.is_file():
                    actual_sha, actual_size = fingerprint_abs(reuse_path)
                    if (
                        payload.get("video_sha256") != actual_sha
                        or payload.get("video_size_bytes") != actual_size
                    ):
                        g7_issues.append(
                            GateIssue(
                                "error",
                                "video_identity_mismatch",
                                "video_artifact",
                                "recorded video artifact fingerprint mismatch",
                            )
                        )
                    elif not g7_issues or all(
                        issue.code == "video_identity_mismatch"
                        and issue.field
                        not in ("video_artifact", "decoded_frame_fingerprint")
                        for issue in g7_issues
                    ):
                        fp = _verify_video_fingerprint(
                            verification_ledger,
                            reuse_path,
                            tools=request.audio_tools,
                            expected_sha256=actual_sha,
                            expected_size_bytes=actual_size,
                            source=(
                                "g7_explicit_legacy_manual"
                                if explicit_reuse
                                else "g7_workspace_legacy_manual"
                            ),
                        )
                        if (
                            payload.get("decoded_frame_fingerprint") != fp.fingerprint
                            or payload.get("frame_count") != fp.frame_count
                        ):
                            g7_issues.append(
                                GateIssue(
                                    "error",
                                    "video_fingerprint_mismatch",
                                    "decoded_frame_fingerprint",
                                    (
                                        "decoded video-frame fingerprint does not match "
                                        "recorded identity"
                                    ),
                                    {"fingerprint": fp.fingerprint, "frame_count": fp.frame_count},
                                    {
                                        "fingerprint": payload.get(
                                            "decoded_frame_fingerprint"
                                        ),
                                        "frame_count": payload.get("frame_count"),
                                    },
                                )
                            )
                        elif not g7_issues:
                            reuse_identity = VideoReuseIdentity(
                                production_sha256=expected["production_sha256"],
                                production_canonical_sha256=expected[
                                    "production_canonical_sha256"
                                ],
                                stage2_source_tree_sha256=expected[
                                    "stage2_source_tree_sha256"
                                ],
                                toolchain_fingerprint=expected["toolchain_fingerprint"],
                                render_settings_sha256=expected["render_settings_sha256"],
                                timeline_sha256=expected["timeline_sha256"],
                                video_sha256=actual_sha,
                                video_size_bytes=actual_size,
                                decoded_frame_fingerprint=fp.fingerprint,
                                frame_count=fp.frame_count,
                            )
                            reuse_video_path = reuse_path
                            reuse_video_sha256 = actual_sha
                            reuse_video_size_bytes = actual_size
                            reuse_decoded_fp = fp.fingerprint
                            reuse_frame_count = fp.frame_count
                            reuse_source = (
                                "explicit_legacy_manual"
                                if explicit_reuse
                                else "workspace_legacy_manual"
                            )
                            reuse_metrics = {
                                "reuse_source": reuse_source,
                                "key": expected["render_settings_sha256"],
                                "schema_version": "legacy-manual-1.0",
                                "decoded_fingerprint_verified": True,
                            }
                            g7_metadata = {
                                **reuse_identity.to_dict(),
                                "reuse_source": reuse_source,
                            }
            except Exception as exc:
                g7_issues.append(
                    GateIssue("error", "video_identity_mismatch", "reuse_video_identity", str(exc))
                )
        add_result(
            _failed_result("G7-video-reuse", g7_issues, g7_metadata)
            if g7_issues
            else _passed_result("G7-video-reuse", g7_metadata)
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
        reuse_video_path=reuse_video_path,
        reuse_video_sha256=reuse_video_sha256,
        reuse_video_size_bytes=reuse_video_size_bytes,
        reuse_decoded_frame_fingerprint=reuse_decoded_fp,
        reuse_frame_count=reuse_frame_count,
        reuse_contract=reuse_contract,
        reuse_source=reuse_source,
        reuse_metrics=reuse_metrics,
    )
