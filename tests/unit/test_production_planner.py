"""Unit tests for Stage 6 planning and policy validation."""

from __future__ import annotations

from pathlib import Path

import pytest

from stickman_studio.pipeline.production.errors import ProductionValidationError
from stickman_studio.pipeline.production.models import CapabilityReport, ProductionRequest
from stickman_studio.pipeline.production.planner import build_plan
from stickman_studio.pipeline.production.workspace import ProductionWorkspace
from tests.fixtures.production.production_factory import make_small_production


def _caps() -> CapabilityReport:
    return CapabilityReport(
        node_version="v20",
        remotion_version="4",
        remotion_cli_version="4",
        compositions=("StudioPreview", "StudioFilm"),
        templates=("establishing", "dialogue"),
        characters=("hero",),
        props=(),
        backdrops=("desert", "warehouse"),
        studio_preview_is_studio_film=True,
        shared_shot_renderer_path=True,
        muted_supported=True,
        stage2_source_tree_sha256="a" * 64,
        toolchain_fingerprint="b" * 64,
        audio_toolchain={},
        timeline={
            "durationInFrames": 30,
            "fps": 30,
            "width": 160,
            "height": 240,
            "duration_seconds": 1.0,
        },
    )


def _request(tmp_path: Path, policy: str | None) -> ProductionRequest:
    return ProductionRequest(
        production_path=make_small_production(tmp_path / "prod.json"),
        review_policy=policy,
        output_path=tmp_path / "out.mp4",
        run_dir=tmp_path / "ws" / "run",
        workspace_root=tmp_path / "ws",
        project_root=tmp_path,
    )


def test_plan_is_deterministic_and_policy_aware(tmp_path: Path) -> None:
    request = _request(tmp_path, "not_required")
    workspace = ProductionWorkspace.open(request)
    plan, snapshot = build_plan(request, workspace, _caps())
    assert plan.review_policy == "not_required"
    assert plan.selected_review_frames == ()
    assert plan.timeline["durationInFrames"] == 30
    assert plan.project_id == "stage6-small"
    assert Path(plan.production_snapshot_path).is_file()
    assert snapshot.generated is False
    plan_dict = plan.to_dict()
    assert "gate_expectations" in plan_dict


def test_plan_requires_explicit_valid_review_policy(tmp_path: Path) -> None:
    missing = _request(tmp_path, None)
    workspace = ProductionWorkspace.open(missing)
    with pytest.raises(ProductionValidationError, match="review_policy"):
        build_plan(missing, workspace, _caps())
    invalid = _request(tmp_path / "invalid", "other")
    workspace2 = ProductionWorkspace.open(invalid)
    with pytest.raises(ProductionValidationError, match="review_policy"):
        build_plan(invalid, workspace2, _caps())
