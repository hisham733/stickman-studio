"""Unit tests for Stage 7.3 graphics backend integration."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.production.capabilities import resolved_render_settings
from stickman_studio.pipeline.production.errors import GraphicsBackendError
from stickman_studio.pipeline.production.graphics import (
    GraphicsSettings,
    clear_probe_cache,
    graphics_cli_flags,
    graphics_env,
    probe_graphics,
    probe_graphics_command,
)
from stickman_studio.pipeline.production.models import (
    ProductionRequest,
    RenderSettings,
    VideoRenderResult,
)
from stickman_studio.pipeline.production.video_renderer import build_video_only_command
from stickman_studio.utils.subprocess import CommandResult


def _report(
    profile: str,
    policy: str,
    *,
    kind: str,
    gl: str | None,
    env: dict[str, str] | None = None,
) -> dict[str, Any]:
    renderer = (
        "ANGLE (NVIDIA, Vulkan test)"
        if kind == "hardware"
        else "ANGLE (Google, SwiftShader)"
    )
    return {
        "schemaVersion": "1.0",
        "requested": {"profile": profile, "outputPolicy": policy},
        "resolvedProfile": "deterministic" if kind == "software" else "fast",
        "selected": {
            "backend": "swiftshader" if kind == "software" else "hardware-angle",
            "kind": kind,
            "hardwareAccelerated": kind == "hardware",
            "gl": gl,
            "env": env or {},
            "candidate": "test",
            "glRenderer": renderer,
            "displayType": "ANGLE_VULKAN" if kind == "hardware" else "ANGLE_SWIFTSHADER",
            "glImplementationParts": "(gl=egl-angle,angle=vulkan)"
            if kind == "hardware"
            else "(gl=egl-angle,angle=swiftshader)",
            "vendor": "NVIDIA" if kind == "hardware" else "SwiftShader",
            "gpuDevices": [],
            "glFlagTokens": [],
            "webgl": {"webgl": True},
            "hardwareEncoding": False,
            "hardwareAcceleration": "disable",
        },
        "fallbackReason": None,
        "attempts": [],
        "timing": {"probeMs": 12},
    }


class _FakeRunner:
    def __init__(self, result: CommandResult) -> None:
        self.result = result
        self.calls: list[tuple[list[str], Path | None, dict[str, str] | None, float | None]] = []

    def run(
        self,
        command: list[str],
        *,
        cwd: Path | None = None,
        env: dict[str, str] | None = None,
        timeout: float | None = None,
    ) -> CommandResult:
        self.calls.append((command, cwd, env, timeout))
        return self.result


def test_default_render_settings_preserve_legacy_hash_and_command(tmp_path: Path) -> None:
    settings = RenderSettings(
        node_binary="node",
        remotion_cli=tmp_path / "cli.js",
        remotion_entry=tmp_path / "src" / "index.ts",
        remotion_entry_root=tmp_path,
        crf=18,
        concurrency=2,
    )
    payload = settings.to_dict()
    assert "graphics" not in payload
    assert payload["crf"] == 18
    command = build_video_only_command(
        settings,
        props_path=tmp_path / "props.json",
        output_path=tmp_path / "out.mp4",
    )
    assert "--gl=angle" not in command
    assert not any("hardware-acceleration" in item for item in command)
    assert "--overwrite" in command
    assert "--log=error" in command
    assert command[-1] == "--log=error"


def test_graphics_settings_validation_and_defaults() -> None:
    default = GraphicsSettings()
    assert default.is_default is True
    assert default.to_dict() == {
        "profile": "deterministic",
        "output_policy": "pixel_locked",
    }
    with pytest.raises(ValueError, match="graphics profile"):
        GraphicsSettings(profile="turbo")
    with pytest.raises(ValueError, match="output policy"):
        GraphicsSettings(output_policy="approved")
    with pytest.raises(ValueError, match="conflicts"):
        GraphicsSettings(profile="fast", output_policy="pixel_locked")
    fast_draft = GraphicsSettings(profile="fast", output_policy="draft")
    assert fast_draft.is_default is False


def test_non_default_graphics_changes_render_settings_hash() -> None:
    base = RenderSettings()
    fast = RenderSettings(graphics=GraphicsSettings(profile="fast", output_policy="draft"))
    assert "graphics" not in base.to_dict()
    assert fast.to_dict()["graphics"] == {"profile": "fast", "output_policy": "draft"}
    auto_locked = RenderSettings(graphics=GraphicsSettings(profile="auto"))
    assert auto_locked.to_dict()["graphics"] == {
        "profile": "auto",
        "output_policy": "pixel_locked",
    }


def test_resolved_render_settings_preserves_graphics(tmp_path: Path) -> None:
    request = ProductionRequest(
        render=RenderSettings(
            remotion_entry_root=tmp_path,
            graphics=GraphicsSettings(profile="auto", output_policy="draft"),
        )
    )
    resolved = resolved_render_settings(request)
    assert resolved.graphics == GraphicsSettings(profile="auto", output_policy="draft")
    assert resolved.to_dict()["graphics"] == {"profile": "auto", "output_policy": "draft"}


def test_probe_graphics_parses_report_and_builds_command(tmp_path: Path) -> None:
    clear_probe_cache()
    settings = GraphicsSettings(profile="fast", output_policy="draft")
    report = _report("fast", "draft", kind="hardware", gl="angle")
    runner = _FakeRunner(
        CommandResult(command=[], returncode=0, stdout=json.dumps(report) + "\n")
    )
    result = probe_graphics(
        settings, entry_root=tmp_path, node_binary="node", runner=runner  # type: ignore[arg-type]
    )
    assert result["selected"]["backend"] == "hardware-angle"
    command, cwd, _env, _timeout = runner.calls[0]
    expected_script = str(probe_graphics_command(settings, entry_root=tmp_path)[1])
    assert command[:3] == ["node", expected_script, "probe"]
    assert "--profile=fast" in command
    assert "--output-policy=draft" in command
    assert f"--entry-root={tmp_path.resolve()}" in command
    assert cwd == tmp_path.resolve()


def test_probe_graphics_rejects_hardware_encoding_enabled(tmp_path: Path) -> None:
    clear_probe_cache()
    report = _report("fast", "draft", kind="hardware", gl="angle")
    report["selected"]["hardwareEncoding"] = True
    runner = _FakeRunner(CommandResult(command=[], returncode=0, stdout=json.dumps(report)))
    with pytest.raises(GraphicsBackendError, match="hardware encoding"):
        probe_graphics(
            GraphicsSettings(profile="fast", output_policy="draft"),
            entry_root=tmp_path,
            runner=runner,  # type: ignore[arg-type]
            use_cache=False,
        )


def test_probe_graphics_surfaces_node_error_code(tmp_path: Path) -> None:
    runner = _FakeRunner(
        CommandResult(
            command=[],
            returncode=1,
            stderr=json.dumps(
                {"ok": False, "code": "graphics_policy_conflict", "error": "conflict"}
            ),
        )
    )
    with pytest.raises(GraphicsBackendError) as excinfo:
        probe_graphics(
            GraphicsSettings(profile="deterministic"),
            entry_root=tmp_path,
            runner=runner,  # type: ignore[arg-type]
            use_cache=False,
        )
    assert excinfo.value.code == "graphics_policy_conflict"


def test_graphics_flags_and_env() -> None:
    deterministic = _report("deterministic", "pixel_locked", kind="software", gl=None)
    assert graphics_cli_flags(deterministic) == []
    assert graphics_env(deterministic) == {}
    intel = _report(
        "fast",
        "draft",
        kind="hardware",
        gl="angle",
        env={"VK_ICD_FILENAMES": "/usr/share/vulkan/icd.d/intel_icd.json"},
    )
    assert graphics_cli_flags(intel) == ["--gl=angle"]
    assert graphics_env(intel) == {"VK_ICD_FILENAMES": "/usr/share/vulkan/icd.d/intel_icd.json"}


def test_video_command_adds_gl_only_for_resolved_hardware(tmp_path: Path) -> None:
    settings = RenderSettings(
        node_binary="node",
        remotion_cli=tmp_path / "cli.js",
        remotion_entry=tmp_path / "src" / "index.ts",
        remotion_entry_root=tmp_path,
    )
    hardware = _report("fast", "draft", kind="hardware", gl="angle")
    command = build_video_only_command(
        settings,
        props_path=tmp_path / "props.json",
        output_path=tmp_path / "video-only.mp4",
        graphics=hardware,
    )
    assert command[-1] == "--gl=angle"
    assert not any("hardware-acceleration" in item for item in command)
    deterministic = _report("deterministic", "pixel_locked", kind="software", gl=None)
    command = build_video_only_command(
        settings,
        props_path=tmp_path / "props.json",
        output_path=tmp_path / "video-only.mp4",
        graphics=deterministic,
    )
    assert "--gl=angle" not in command


def test_video_render_result_graphics_is_optional_in_payload() -> None:
    base = VideoRenderResult(
        path="/tmp/out.mp4",
        sha256="a" * 64,
        size_bytes=1,
        command=["node"],
        elapsed_seconds=1.0,
        reused=False,
    )
    assert "graphics" not in base.to_dict()
    report = _report("deterministic", "pixel_locked", kind="software", gl=None)
    with_graphics = VideoRenderResult(
        path="/tmp/out.mp4",
        sha256="a" * 64,
        size_bytes=1,
        command=["node"],
        elapsed_seconds=1.0,
        reused=False,
        graphics=report,
    )
    assert with_graphics.to_dict()["graphics"]["selected"]["backend"] == "swiftshader"
