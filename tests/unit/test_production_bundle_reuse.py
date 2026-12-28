"""Mock-only tests for Stage 6 persistent bundle integration."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.production import bundle_cache as bundle_cache_module
from stickman_studio.pipeline.production import video_renderer
from stickman_studio.pipeline.production.bundle_cache import prepare_stage6_bundle
from stickman_studio.pipeline.production.models import RenderSettings
from stickman_studio.pipeline.production.thermal import ThermalSettings
from stickman_studio.utils.subprocess import CommandResult


class FakeRunner:
    def __init__(self, handler: Any) -> None:
        self.handler = handler
        self.calls: list[list[str]] = []
        self.cancelled = False

    def cancel(self) -> None:
        self.cancelled = True

    def run(
        self,
        command: list[str],
        *,
        cwd: Path | None = None,
        env: dict[str, str] | None = None,
        timeout: float | None = None,
    ) -> CommandResult:
        self.calls.append(list(command))
        return self.handler(command)


def _settings(tmp_path: Path, **overrides: Any) -> RenderSettings:
    cli = tmp_path / "cli.js"
    entry = tmp_path / "entry.ts"
    cli.write_text("// cli\n", encoding="utf-8")
    entry.write_text("// entry\n", encoding="utf-8")
    props = tmp_path / "props.json"
    props.write_text('{"production":{}}\n', encoding="utf-8")
    values: dict[str, Any] = {
        "node_binary": "node",
        "remotion_cli": cli,
        "remotion_entry": entry,
        "remotion_entry_root": tmp_path,
        "thermal": ThermalSettings(enabled=False),
    }
    values.update(overrides)
    return RenderSettings(**values)


def _graphics_report() -> dict[str, Any]:
    return {
        "schemaVersion": "1.0",
        "requested": {"profile": "deterministic", "outputPolicy": "pixel_locked"},
        "resolvedProfile": "deterministic",
        "selected": {
            "backend": "swiftshader",
            "kind": "software",
            "hardwareAccelerated": False,
            "hardwareEncoding": False,
            "hardwareAcceleration": "disable",
            "gl": None,
            "env": {},
            "vendor": "SwiftShader",
            "glRenderer": "ANGLE SwiftShader",
            "displayType": "ANGLE_SWIFTSHADER",
            "glImplementationParts": "(gl=egl-angle,angle=swiftshader)",
            "gpuDevices": [],
            "glFlagTokens": [],
            "webgl": {"webgl": True},
        },
        "fallbackReason": None,
        "attempts": [],
        "timing": {"probeMs": 1},
    }


def _decision() -> dict[str, Any]:
    return {
        "schema_version": "1.0",
        "ok": True,
        "action": "render",
        "requested_profile": "manual",
        "requested_concurrency": 1,
        "selected_concurrency": 1,
        "fallback_used": False,
        "fallback_reasons": [],
        "reasons": ["fixture"],
        "selection_overhead_ms": 0.1,
        "thermal": {"decision": "headroom_ok"},
    }


def _compatible_tree(tmp_path: Path) -> tuple[Path, Path, Path]:
    entry_root = tmp_path / "entry"
    (entry_root / "node_modules" / "@remotion" / "bundler").mkdir(parents=True)
    entry = entry_root / "src" / "index.ts"
    entry.parent.mkdir(parents=True)
    entry.write_text("// entry\n", encoding="utf-8")
    cli = entry_root / "node_modules" / "@remotion" / "cli" / "remotion-cli.js"
    cli.parent.mkdir(parents=True)
    cli.write_text("// cli\n", encoding="utf-8")
    return entry_root, entry, cli


def test_prepare_stage6_bundle_respects_explicit_serve_url_and_disable(
    tmp_path: Path,
) -> None:
    settings = _settings(tmp_path, serve_url="http://explicit.bundle")
    runner = FakeRunner(lambda command: (_ for _ in ()).throw(AssertionError("must not run")))
    result = prepare_stage6_bundle(settings, runner=runner)  # type: ignore[arg-type]
    assert result.used is True
    assert result.source == "explicit_serve_url"
    assert result.serve_url == "http://explicit.bundle"
    assert runner.calls == []

    disabled = _settings(tmp_path, bundle_cache_enabled=False)
    result_disabled = prepare_stage6_bundle(disabled, runner=runner)  # type: ignore[arg-type]
    assert result_disabled.used is False
    assert result_disabled.source == "disabled"
    assert runner.calls == []
    assert "bundle_cache_enabled" not in disabled.to_dict()


def test_prepare_stage6_bundle_incompatible_falls_back_without_running(
    tmp_path: Path,
) -> None:
    settings = _settings(tmp_path)
    runner = FakeRunner(lambda command: (_ for _ in ()).throw(AssertionError("must not run")))
    result = prepare_stage6_bundle(settings, runner=runner)  # type: ignore[arg-type]
    assert result.used is False
    assert result.source == "fallback_incompatible"
    assert runner.calls == []


def test_prepare_stage6_bundle_uses_persistent_cache_result(tmp_path: Path) -> None:
    entry_root, entry, _ = _compatible_tree(tmp_path)
    cache_dir = tmp_path / "bundle-cache"
    settings = _settings(
        tmp_path,
        remotion_entry_root=entry_root,
        remotion_entry=entry,
        bundle_cache_dir=cache_dir,
    )
    payload = {
        "ok": True,
        "available": True,
        "cache_hit": True,
        "reason": "hit",
        "key": "a" * 64,
        "serve_url": str(tmp_path / "prepared-bundle"),
        "metrics": {
            "cache_hit": True,
            "reason": "hit",
            "lookup_ms": 0.5,
            "verification_ms": 1.5,
            "build_ms": 0,
            "bytes_read": 123,
            "bytes_written": 0,
        },
    }
    runner = FakeRunner(
        lambda command: CommandResult(
            command=command,
            returncode=0,
            stdout=f"{bundle_cache_module.BUNDLE_RESULT_PREFIX}{json.dumps(payload)}\n",
        )
    )
    result = prepare_stage6_bundle(settings, runner=runner)  # type: ignore[arg-type]
    assert result.used is True
    assert result.source == "bundle_cache"
    assert result.serve_url == str(tmp_path / "prepared-bundle")
    assert result.metrics["cache_hit"] is True
    assert result.metrics["bytes_read"] == 123
    assert len(runner.calls) == 1
    command = runner.calls[0]
    assert command[0] == "node"
    assert command[1].endswith("bundle-cache.cjs")
    assert command[2] == "prepare"
    assert "--entry" in command and str(entry) in command
    assert "--root-dir" in command and str(entry_root) in command
    assert "--cache-dir" in command and str(cache_dir) in command

    failed_runner = FakeRunner(
        lambda command: CommandResult(
            command=command,
            returncode=1,
            stdout=f"{bundle_cache_module.BUNDLE_RESULT_PREFIX}"
            + json.dumps(
                {
                    "ok": False,
                    "available": False,
                    "cache_hit": False,
                    "reason": "corrupt_artifact",
                    "metrics": {"bytes_read": 5},
                }
            )
            + "\n",
        )
    )
    failed = prepare_stage6_bundle(settings, runner=failed_runner)  # type: ignore[arg-type]
    assert failed.used is False
    assert failed.source == "fallback_direct"
    assert failed.metrics["reason"] == "corrupt_artifact"
    assert failed.error == "corrupt_artifact"


def test_render_video_only_respects_explicit_serve_url(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    settings = _settings(tmp_path, serve_url="http://explicit.bundle")
    output = tmp_path / "out.mp4"

    def handler(command: list[str]) -> CommandResult:
        if command[1].endswith("bundle-cache.cjs"):
            raise AssertionError("explicit serve URL must not invoke bundle cache")
        Path(command[5]).write_bytes(b"fake-video")
        return CommandResult(command=command, returncode=0)

    runner = FakeRunner(handler)
    monkeypatch.setattr(video_renderer, "ProcessRunner", lambda *a, **k: runner)
    monkeypatch.setattr(video_renderer, "probe_graphics", lambda *a, **k: _graphics_report())
    monkeypatch.setattr(video_renderer, "select_concurrency", lambda **k: _decision())
    result = video_renderer.render_video_only(
        settings, props_path=tmp_path / "props.json", output_path=output
    )
    assert len(runner.calls) == 1
    assert result.command[3] == "http://explicit.bundle"
    assert result.bundle_cache is not None
    assert result.bundle_cache["source"] == "explicit_serve_url"
    assert result.graphics is not None
    assert result.graphics["bundle_cache"]["source"] == "explicit_serve_url"
    assert output.is_file()


def test_render_video_only_uses_prepared_bundle_and_records_metrics(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    entry_root, entry, cli = _compatible_tree(tmp_path)
    settings = _settings(
        tmp_path,
        remotion_cli=cli,
        remotion_entry=entry,
        remotion_entry_root=entry_root,
    )
    output = tmp_path / "out.mp4"
    serve_url = str(tmp_path / "prepared-bundle")
    bundle_payload = {
        "ok": True,
        "available": True,
        "cache_hit": True,
        "reason": "hit",
        "serve_url": serve_url,
        "metrics": {
            "cache_hit": True,
            "reason": "hit",
            "lookup_ms": 0.7,
            "verification_ms": 1.2,
            "build_ms": 0,
            "bytes_read": 4096,
            "bytes_written": 0,
        },
    }

    def handler(command: list[str]) -> CommandResult:
        if command[1].endswith("bundle-cache.cjs"):
            return CommandResult(
                command=command,
                returncode=0,
                stdout=f"{bundle_cache_module.BUNDLE_RESULT_PREFIX}"
                + json.dumps(bundle_payload)
                + "\n",
            )
        Path(command[5]).write_bytes(b"fake-video")
        return CommandResult(command=command, returncode=0)

    runner = FakeRunner(handler)
    monkeypatch.setattr(video_renderer, "ProcessRunner", lambda *a, **k: runner)
    monkeypatch.setattr(video_renderer, "probe_graphics", lambda *a, **k: _graphics_report())
    monkeypatch.setattr(video_renderer, "select_concurrency", lambda **k: _decision())
    result = video_renderer.render_video_only(
        settings, props_path=tmp_path / "props.json", output_path=output
    )
    assert len(runner.calls) == 2
    assert result.command[3] == serve_url
    assert result.bundle_cache is not None
    assert result.bundle_cache["cache_hit"] is True
    assert result.bundle_cache["bytes_read"] == 4096
    assert result.bundle_cache["lookup_ms"] == 0.7


def test_render_video_only_falls_back_to_entry_on_bundle_failure(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    entry_root, entry, cli = _compatible_tree(tmp_path)
    settings = _settings(
        tmp_path,
        remotion_cli=cli,
        remotion_entry=entry,
        remotion_entry_root=entry_root,
    )
    output = tmp_path / "out.mp4"

    def handler(command: list[str]) -> CommandResult:
        if command[1].endswith("bundle-cache.cjs"):
            return CommandResult(
                command=command,
                returncode=1,
                stdout=f"{bundle_cache_module.BUNDLE_RESULT_PREFIX}"
                + json.dumps(
                    {
                        "ok": False,
                        "available": False,
                        "cache_hit": False,
                        "reason": "corrupt_artifact",
                        "metrics": {"bytes_read": 10},
                    }
                )
                + "\n",
            )
        Path(command[5]).write_bytes(b"fake-video")
        return CommandResult(command=command, returncode=0)

    runner = FakeRunner(handler)
    monkeypatch.setattr(video_renderer, "ProcessRunner", lambda *a, **k: runner)
    monkeypatch.setattr(video_renderer, "probe_graphics", lambda *a, **k: _graphics_report())
    monkeypatch.setattr(video_renderer, "select_concurrency", lambda **k: _decision())
    result = video_renderer.render_video_only(
        settings, props_path=tmp_path / "props.json", output_path=output
    )
    assert len(runner.calls) == 2
    assert result.command[3] == str(entry)
    assert result.bundle_cache is not None
    assert result.bundle_cache["source"] == "fallback_direct"
    assert result.bundle_cache["reason"] == "corrupt_artifact"


def test_render_video_only_cache_disabled_uses_existing_entry_command(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    entry_root, entry, cli = _compatible_tree(tmp_path)
    settings = _settings(
        tmp_path,
        remotion_cli=cli,
        remotion_entry=entry,
        remotion_entry_root=entry_root,
        bundle_cache_enabled=False,
    )
    output = tmp_path / "out.mp4"

    def handler(command: list[str]) -> CommandResult:
        if command[1].endswith("bundle-cache.cjs"):
            raise AssertionError("cache disabled must not call bundle helper")
        Path(command[5]).write_bytes(b"fake-video")
        return CommandResult(command=command, returncode=0)

    runner = FakeRunner(handler)
    monkeypatch.setattr(video_renderer, "ProcessRunner", lambda *a, **k: runner)
    monkeypatch.setattr(video_renderer, "probe_graphics", lambda *a, **k: _graphics_report())
    monkeypatch.setattr(video_renderer, "select_concurrency", lambda **k: _decision())
    result = video_renderer.render_video_only(
        settings, props_path=tmp_path / "props.json", output_path=output
    )
    assert len(runner.calls) == 1
    assert result.command[3] == str(entry)
    assert result.bundle_cache is not None
    assert result.bundle_cache["source"] == "disabled"
