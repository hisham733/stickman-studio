"""Unit tests for the real read-only Stage 2/5 capability probe."""

from __future__ import annotations

from pathlib import Path

from stickman_studio.pipeline.production.capabilities import inspect_capabilities
from stickman_studio.pipeline.production.models import CapabilityReport, ProductionRequest
from stickman_studio.pipeline.production.workspace import ProductionWorkspace
from tests.fixtures.production.production_factory import make_small_production


def _caps_ok(caps: CapabilityReport) -> bool:
    return caps.ok


def test_real_capability_probe_proves_shared_renderer_registries_and_timeline(
    tmp_path: Path,
) -> None:
    production = make_small_production(tmp_path / "prod.json")
    request = ProductionRequest(
        production_path=production,
        review_policy="not_required",
        output_path=tmp_path / "out.mp4",
        run_dir=tmp_path / "run",
        workspace_root=tmp_path / "ws",
        project_root=tmp_path,
    )
    workspace = ProductionWorkspace.open(request)
    caps = inspect_capabilities(request, workspace, production_path=production)
    assert _caps_ok(caps), caps.missing_capabilities
    assert caps.studio_preview_is_studio_film is True
    assert caps.shared_shot_renderer_path is True
    assert caps.muted_supported is True
    assert "StudioPreview" in caps.compositions and "StudioFilm" in caps.compositions
    assert "dialogue" in caps.templates and "hero" in caps.characters
    assert caps.timeline["durationInFrames"] == 30
    assert caps.timeline["fps"] == 30
    assert caps.timeline["width"] == 160
    assert caps.timeline["height"] == 240


def test_capability_report_requires_all_proofs() -> None:
    base = CapabilityReport(
        node_version="v20",
        remotion_version="4",
        remotion_cli_version="4",
        compositions=("StudioPreview", "StudioFilm"),
        templates=("dialogue",),
        characters=("hero",),
        props=(),
        backdrops=(),
        studio_preview_is_studio_film=False,
        shared_shot_renderer_path=True,
        muted_supported=True,
        stage2_source_tree_sha256="a" * 64,
        toolchain_fingerprint="b" * 64,
        audio_toolchain={},
    )
    assert base.ok is False
