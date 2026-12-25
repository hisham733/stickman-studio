"""Deterministic Stage 6 production planning."""

from __future__ import annotations

from dataclasses import asdict
from pathlib import Path

from .capabilities import resolved_render_settings
from .errors import ProductionValidationError
from .generator import load_or_generate_production
from .interfaces import fingerprint_abs
from .models import (
    PRODUCTION_SCHEMA_VERSION,
    CapabilityReport,
    ProductionPlan,
    ProductionRequest,
    StudioProductionSnapshot,
)
from .workspace import ProductionWorkspace

VALID_REVIEW_POLICIES = ("required_for_selected", "not_required")


def build_plan(
    request: ProductionRequest,
    workspace: ProductionWorkspace,
    caps: CapabilityReport,
) -> tuple[ProductionPlan, StudioProductionSnapshot]:
    policy = request.review_policy
    if policy is None or policy not in VALID_REVIEW_POLICIES:
        code = "review_policy_missing" if policy is None else "invalid_review_policy"
        raise ProductionValidationError(
            f"review_policy must be explicitly one of {VALID_REVIEW_POLICIES}; got {policy!r}",
            code=code,
        )
    timeline = dict(caps.timeline)
    if not timeline:
        raise ProductionValidationError(
            "Stage 2 capability probe returned no timeline", code="capability_error"
        )
    snapshot = load_or_generate_production(request, caps, workspace)
    render = resolved_render_settings(request)
    handoff_fp: str | None = None
    if request.audio_handoff_path is not None and Path(request.audio_handoff_path).is_file():
        handoff_fp = fingerprint_abs(Path(request.audio_handoff_path))[0]
    plan = ProductionPlan(
        schema_version=PRODUCTION_SCHEMA_VERSION,
        invocation_id=workspace.invocation_id,
        run_id=workspace.run_id,
        project_id=str(snapshot.payload["id"]),
        production_snapshot_path=snapshot.path,
        production_sha256=snapshot.sha256,
        production_canonical_sha256=snapshot.canonical_sha256,
        production_generated=snapshot.generated,
        timeline=timeline,
        review_policy=policy,
        selected_review_frames=(
            tuple(request.review_selected_frames) if policy == "required_for_selected" else ()
        ),
        stage3_run_dir=(
            str(Path(request.stage3_run_dir).expanduser().resolve())
            if request.stage3_run_dir is not None and policy == "required_for_selected"
            else None
        ),
        review_root=(
            str(Path(request.review_root).expanduser().resolve())
            if request.review_root is not None and policy == "required_for_selected"
            else None
        ),
        audio_handoff_path=(
            str(Path(request.audio_handoff_path).expanduser().resolve())
            if request.audio_handoff_path is not None
            else None
        ),
        output_path=(
            str(Path(request.output_path).expanduser().resolve())
            if request.output_path is not None
            else None
        ),
        reuse_video_path=(
            str(Path(request.reuse_video_path).expanduser().resolve())
            if request.reuse_video_path is not None
            else None
        ),
        workspace_root=str(workspace.workspace_root),
        run_dir=str(workspace.root),
        render_settings=render.to_dict(),
        audio_tools=asdict(request.audio_tools),
        stage2_source_tree_sha256=caps.stage2_source_tree_sha256,
        toolchain_fingerprint=caps.toolchain_fingerprint,
        capability_report=caps.to_dict(),
        audio_handoff_fingerprint=handoff_fp,
        gate_expectations={
            "review_policy": policy,
            "stage3_4_active": policy == "required_for_selected",
            "g5_mandatory_aac": True,
            "selected_review_frames": list(
                request.review_selected_frames if policy == "required_for_selected" else ()
            ),
            "stage3_run_dir": str(Path(request.stage3_run_dir).expanduser().resolve())
            if request.stage3_run_dir is not None and policy == "required_for_selected"
            else None,
            "review_root": str(Path(request.review_root).expanduser().resolve())
            if request.review_root is not None and policy == "required_for_selected"
            else None,
        },
    )
    return plan, snapshot
