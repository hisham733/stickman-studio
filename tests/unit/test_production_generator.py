"""Unit tests for deterministic capability-aware production generation."""

from __future__ import annotations

from pathlib import Path

import pytest

from stickman_studio.pipeline.production.errors import ProductionValidationError
from stickman_studio.pipeline.production.generator import load_or_generate_production
from stickman_studio.pipeline.production.models import CapabilityReport, ProductionRequest
from stickman_studio.pipeline.production.workspace import ProductionWorkspace
from tests.fixtures.production.production_factory import make_production_spec, make_small_production


def _caps(**overrides: object) -> CapabilityReport:
    values: dict[str, object] = {
        "node_version": "v20",
        "remotion_version": "4",
        "remotion_cli_version": "4",
        "compositions": ("StudioPreview", "StudioFilm"),
        "templates": ("establishing", "dialogue"),
        "characters": ("hero",),
        "props": (),
        "backdrops": ("desert", "warehouse"),
        "studio_preview_is_studio_film": True,
        "shared_shot_renderer_path": True,
        "muted_supported": True,
        "stage2_source_tree_sha256": "a" * 64,
        "toolchain_fingerprint": "b" * 64,
        "audio_toolchain": {"fingerprint": "c" * 64},
        "timeline": {
            "durationInFrames": 30,
            "fps": 30,
            "width": 160,
            "height": 240,
            "duration_seconds": 1.0,
        },
    }
    values.update(overrides)
    return CapabilityReport(**values)  # type: ignore[arg-type]


def _workspace(tmp_path: Path) -> ProductionWorkspace:
    request = ProductionRequest(
        production_path=tmp_path / "source.json",
        review_policy="not_required",
        output_path=tmp_path / "out.mp4",
        project_root=tmp_path,
        workspace_root=tmp_path / "ws",
        run_dir=tmp_path / "ws" / "run",
    )
    return ProductionWorkspace.open(request)


def test_existing_production_is_snapshotted_byte_identically_and_never_modified(
    tmp_path: Path,
) -> None:
    production = make_small_production(tmp_path / "source.json")
    original = production.read_bytes()
    snapshot = load_or_generate_production(
        ProductionRequest(production_path=production, review_policy="not_required"),
        _caps(),
        _workspace(tmp_path),
    )
    assert production.read_bytes() == original
    assert Path(snapshot.path).read_bytes() == original
    assert snapshot.generated is False
    assert snapshot.sha256 == snapshot.canonical_sha256 or len(snapshot.canonical_sha256) == 64


def test_production_spec_generation_is_deterministic_and_capability_checked(tmp_path: Path) -> None:
    spec = make_production_spec(tmp_path / "spec.json")
    snapshot = load_or_generate_production(
        ProductionRequest(spec_path=spec, review_policy="not_required"),
        _caps(),
        _workspace(tmp_path),
    )
    assert snapshot.generated is True
    assert snapshot.payload["schemaVersion"] == "1.0"
    assert snapshot.payload["id"] == "stage6-generated"
    assert [s["template"] for s in snapshot.payload["shots"]] == ["establishing", "dialogue"]
    second_ws = _workspace(tmp_path / "second")
    second = load_or_generate_production(
        ProductionRequest(spec_path=spec, review_policy="not_required"),
        _caps(),
        second_ws,
    )
    assert first_bytes_equal(snapshot.path, second.path)
    assert snapshot.canonical_sha256 == second.canonical_sha256

    bad_spec = make_production_spec(tmp_path / "bad-spec.json")
    import json

    raw = json.loads(bad_spec.read_text(encoding="utf-8"))
    raw["shots"][0]["template"] = "not-a-template"
    bad_spec.write_text(json.dumps(raw), encoding="utf-8")
    with pytest.raises(ProductionValidationError, match="template"):
        load_or_generate_production(
            ProductionRequest(spec_path=bad_spec, review_policy="not_required"),
            _caps(),
            _workspace(tmp_path / "bad"),
        )


def first_bytes_equal(first: str, second: str) -> bool:
    return Path(first).read_bytes() == Path(second).read_bytes()
