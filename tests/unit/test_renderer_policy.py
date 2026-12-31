"""Explicit renderer selection, GPU policy and readiness regression tests."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.production.graphics import (
    GraphicsSettings,
    probe_graphics,
)
from stickman_studio.pipeline.production.errors import GraphicsBackendError
from stickman_studio.pipeline.production.renderer_policy import (
    recommend_renderer,
    renderer_source_identity,
    resolve_renderer,
)
from stickman_studio.pipeline.workflow import command_preflight
from stickman_studio.pipeline.workflow.__main__ import _build_parser
from stickman_studio.utils.subprocess import CommandResult
from tests.fixtures.workflow.workflow_factory import make_fresh_production


def _parse(command: str, *extra: str) -> Any:
    return _build_parser().parse_args([command, *extra])


def _selection(payload: dict[str, Any]) -> Any:
    return resolve_renderer(payload)


def test_legacy_production_without_renderer_stays_svg() -> None:
    selection = _selection(
        {"shots": [{"id": "s1", "params": {"subject": "mechanical-watch"}}]}
    )
    assert selection.mode == "svg"
    assert selection.source == "default_svg"
    assert selection.explicit is False
    assert selection.supported is True
    assert selection.graphics_output_policy == "pixel_locked"


def test_explicit_hybrid_mechanical_watch_requires_gpu_native_policy() -> None:
    selection = _selection(
        {
            "renderer": "hybrid",
            "shots": [
                {"id": "s1", "params": {"subject": "mechanical-watch"}},
            ],
        }
    )
    assert selection.mode == "hybrid"
    assert selection.explicit is True
    assert selection.supported is True
    assert selection.graphics_profile == "fast"
    assert selection.graphics_output_policy == "gpu_native"
    assert selection.monitor_gpu is True
    assert selection.gpu_stop_c == 88.0


def test_explicit_hybrid_four_stroke_engine_is_supported() -> None:
    selection = _selection(
        {
            "renderer": "hybrid",
            "shots": [
                {"id": "s1", "params": {"subject": "four-stroke-engine"}},
            ],
        }
    )
    assert selection.mode == "hybrid"
    assert selection.supported is True
    assert selection.graphics_output_policy == "gpu_native"
    assert recommend_renderer("four-stroke-engine", captions=True) == "hybrid"
    assert recommend_renderer("four-stroke-engine", captions=False) == "webgl2"


def test_explicit_hybrid_turbofan_engine_is_supported() -> None:
    selection = _selection(
        {
            "renderer": "hybrid",
            "shots": [
                {"id": "s1", "params": {"subject": "turbofan-engine"}},
            ],
        }
    )
    assert selection.mode == "hybrid"
    assert selection.supported is True
    assert selection.graphics_output_policy == "gpu_native"
    assert recommend_renderer("turbofan-engine", captions=True) == "hybrid"
    assert recommend_renderer("turbofan-engine", captions=False) == "webgl2"
    svg_selection = _selection(
        {
            "renderer": "svg",
            "shots": [{"id": "s1", "params": {"subject": "turbofan-engine"}}],
        }
    )
    assert svg_selection.mode == "svg"


def test_gpu_renderer_on_unsupported_subject_is_rejected_not_fallback() -> None:
    selection = _selection(
        {
            "renderer": "webgl2",
            "shots": [{"id": "s1", "params": {"subject": "gears"}}],
        }
    )
    assert selection.supported is False
    assert any("refusing silent software/SVG fallback" in err for err in selection.errors)


def test_new_production_renderer_defaults_are_advisory() -> None:
    assert recommend_renderer("mechanical-watch", captions=True) == "hybrid"
    assert recommend_renderer("mechanical-watch", captions=False) == "webgl2"
    assert recommend_renderer("stickman", stickman=True) == "svg"
    assert recommend_renderer("gauge") == "svg"


def test_renderer_identity_includes_shader_materials_geometry_and_settings(
    tmp_path: Path,
) -> None:
    entry = tmp_path / "entry"
    for relative in (
        "src/studio/webgl/engine.ts",
        "src/studio/webgl/materials.ts",
        "src/studio/webgl/geometry.ts",
        "src/studio/webgl/camera.ts",
        "src/studio/webgl/rendererMode.ts",
        "src/studio/webgl/resources.ts",
        "src/studio/webgl/GpuScene.tsx",
        "src/studio/webgl/overlays.tsx",
        "src/educational/webgl/watchScene.ts",
        "src/educational/WatchGPU.tsx",
        "src/educational/webgl/engineScene.ts",
        "src/educational/EngineGPU.tsx",
        "src/educational/engineMechanics.ts",
        "src/educational/webgl/turbofanScene.ts",
        "src/educational/TurbofanGPU.tsx",
        "src/educational/turbofanMechanics.ts",
    ):
        path = entry / relative
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(f"// {relative}\n", encoding="utf-8")
    identity = renderer_source_identity(
        entry,
        mode="hybrid",
        graphics_profile="fast",
        graphics_output_policy="gpu_native",
    )
    assert identity["complete"] is True
    assert identity["renderer_mode"] == "hybrid"
    assert identity["graphics_output_policy"] == "gpu_native"
    assert identity["shaders_sha256"]
    assert identity["materials_sha256"]
    assert identity["geometry_sha256"]
    assert "engine" in identity["files"]


def test_gpu_native_policy_validation_and_settings() -> None:
    settings = GraphicsSettings(profile="fast", output_policy="gpu_native")
    assert settings.to_dict() == {"profile": "fast", "output_policy": "gpu_native"}
    with pytest.raises(ValueError):
        GraphicsSettings(profile="fast", output_policy="pixel_locked")

    class Runner:
        def __init__(self, report: dict[str, Any]) -> None:
            self.report = report

        def run(self, command: list[str], **kwargs: Any) -> CommandResult:
            return CommandResult(
                command=command, returncode=0, stdout=json.dumps(self.report)
            )

    base = {
        "schemaVersion": "1.0",
        "requested": {"profile": "fast", "outputPolicy": "gpu_native"},
        "resolvedProfile": "fast",
        "selected": {
            "backend": "hardware-angle",
            "kind": "hardware",
            "hardwareEncoding": False,
            "gl": "angle",
            "env": {},
            "webgl": {"webgl": True, "isWebGL2": True},
        },
    }
    ok = probe_graphics(
        settings, entry_root=Path("."), runner=Runner(base)  # type: ignore[arg-type]
    )
    assert ok["selected"]["webgl"]["isWebGL2"] is True
    software = json.loads(json.dumps(base))
    software["selected"]["kind"] = "software"
    software["selected"]["webgl"]["isWebGL2"] = False
    with pytest.raises(GraphicsBackendError) as excinfo:
        probe_graphics(
            settings, entry_root=Path("."), runner=Runner(software)  # type: ignore[arg-type]
        )
    assert excinfo.value.code == "gpu_native_unavailable"


def test_preflight_readiness_reflects_blocking_findings(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod", still_count=4)
    payload = json.loads((root / "studio_production.json").read_text())
    payload["renderer"] = "webgl2"
    for shot in payload["shots"]:
        shot.setdefault("params", {})["subject"] = "window-gauge"
    (root / "studio_production.json").write_text(json.dumps(payload, indent=2))
    result = command_preflight(root, _parse("preflight"))
    assert result["ok"] is True  # status blockers unchanged for consumers
    assert result["ready"] is False
    assert result["readiness"]["ready"] is False
    assert any(
        issue["code"] == "renderer_unsupported"
        for issue in result["preflight_blockers"]
    )
    assert any(
        issue["code"] == "output_parent_missing"
        for issue in result["preflight_blockers"]
    )
    check = next(item for item in result["checks"] if item["name"] == "renderer_policy")
    assert check["ok"] is False
