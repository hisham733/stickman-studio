"""Mock-only tests for persistent stable capability/toolchain probe reuse."""

from __future__ import annotations

import json
from collections.abc import Callable
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.audio.models import AudioToolConfig
from stickman_studio.pipeline.audio.toolchain import AudioToolchain
from stickman_studio.pipeline.capability_cache import CapabilityCache
from stickman_studio.pipeline.production import capabilities as capabilities_module
from stickman_studio.pipeline.production.capabilities import inspect_capabilities
from stickman_studio.pipeline.production.models import ProductionRequest, RenderSettings
from stickman_studio.pipeline.production.workspace import ProductionWorkspace
from stickman_studio.pipeline.stills.models import StillsConfig
from stickman_studio.pipeline.stills.toolchain import probe_still_image_formats
from stickman_studio.utils.subprocess import CommandResult, ProcessRunner


class StubRunner(ProcessRunner):
    def __init__(self, handler: Callable[[list[str]], CommandResult]) -> None:
        super().__init__()
        self.handler = handler
        self.calls: list[list[str]] = []

    def run(
        self,
        command: list[str],
        *,
        cwd: Path | None = None,
        env: dict[str, str] | None = None,
        timeout: float | None = None,
    ) -> CommandResult:
        self.calls.append(list(command))
        return self.handler(list(command))


def _write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def _format_tree(tmp_path: Path) -> Path:
    entry = tmp_path / "entry"
    modules = entry / "node_modules"
    _write(entry / "package.json", json.dumps({"name": "entry", "version": "0.1.0"}))
    _write(entry / "package-lock.json", json.dumps({"lockfileVersion": 3}))
    _write(
        modules / "remotion" / "package.json",
        json.dumps({"name": "remotion", "version": "4.0.534"}),
    )
    _write(
        modules / "@remotion" / "cli" / "package.json",
        json.dumps({"name": "@remotion/cli", "version": "4.0.534"}),
    )
    _write(
        modules / "@remotion" / "renderer" / "package.json",
        json.dumps({"name": "@remotion/renderer", "version": "4.0.534"}),
    )
    _write(
        modules / "@remotion" / "renderer" / "dist" / "image-format.js",
        "exports.validStillImageFormats = ['png','jpeg','webp'];\n",
    )
    return entry


def _format_config(tmp_path: Path, entry: Path, **overrides: Any) -> StillsConfig:
    values: dict[str, Any] = {
        "remotion_cli": entry / "node_modules" / "@remotion" / "cli" / "remotion-cli.js",
        "remotion_entry": entry / "src" / "index.ts",
        "remotion_entry_root": entry,
        "capability_cache_dir": tmp_path / "capability-cache",
    }
    values.update(overrides)
    return StillsConfig(**values)


def _format_runner() -> StubRunner:
    return StubRunner(
        lambda command: CommandResult(
            command=command,
            returncode=0,
            stdout='STILL_FORMATS=["png","jpeg","webp"]\n',
        )
    )


def test_persistent_format_probe_reuse_and_invalidation(tmp_path: Path) -> None:
    entry = _format_tree(tmp_path)
    config = _format_config(tmp_path, entry)
    first_runner = _format_runner()
    first_metrics: dict[str, Any] = {}
    formats = probe_still_image_formats(config, runner=first_runner, cache_metrics=first_metrics)
    assert formats == ("png", "jpeg", "webp")
    assert len(first_runner.calls) == 1
    assert first_metrics["cache_hit"] is False

    second_runner = _format_runner()
    second_metrics: dict[str, Any] = {}
    formats_again = probe_still_image_formats(
        config, runner=second_runner, cache_metrics=second_metrics
    )
    assert formats_again == formats
    assert second_runner.calls == [], "persistent capability hit must skip probe subprocess"
    assert second_metrics["cache_hit"] is True
    assert second_metrics["bytes_read"] > 0

    _write(
        entry / "node_modules" / "@remotion" / "renderer" / "dist" / "image-format.js",
        "exports.validStillImageFormats = ['png'];\n",
    )
    third_runner = _format_runner()
    third_metrics: dict[str, Any] = {}
    probe_still_image_formats(config, runner=third_runner, cache_metrics=third_metrics)
    assert len(third_runner.calls) == 1, "renderer change must invalidate capability cache"
    assert third_metrics["cache_hit"] is False


def test_corrupt_capability_entry_is_rejected_and_left_untouched(tmp_path: Path) -> None:
    entry = _format_tree(tmp_path)
    config = _format_config(tmp_path, entry)
    probe_still_image_formats(config, runner=_format_runner())
    entries = list((tmp_path / "capability-cache" / "entries").rglob("*.json"))
    assert len(entries) == 1
    entries[0].write_text("{corrupt", encoding="utf-8")
    before = entries[0].read_bytes()
    runner = _format_runner()
    metrics: dict[str, Any] = {}
    formats = probe_still_image_formats(config, runner=runner, cache_metrics=metrics)
    assert formats == ("png", "jpeg", "webp")
    assert len(runner.calls) == 1
    assert metrics["cache_hit"] is False
    assert entries[0].read_bytes() == before, "invalid entries must be left untouched"


def test_capability_cache_disabled_and_missing_identity_fail_closed(tmp_path: Path) -> None:
    entry = _format_tree(tmp_path)
    disabled_config = _format_config(
        tmp_path,
        entry,
        capability_cache_dir=tmp_path / "disabled-cache",
        use_capability_cache=False,
    )
    runner_a = _format_runner()
    probe_still_image_formats(disabled_config, runner=runner_a)
    runner_b = _format_runner()
    probe_still_image_formats(disabled_config, runner=runner_b)
    assert len(runner_a.calls) == 1 and len(runner_b.calls) == 1
    assert not (tmp_path / "disabled-cache").exists()

    missing_config = _format_config(
        tmp_path, entry, capability_cache_dir=tmp_path / "missing-cache"
    )
    (entry / "package-lock.json").unlink()
    runner_c = _format_runner()
    metrics_c: dict[str, Any] = {}
    probe_still_image_formats(missing_config, runner=runner_c, cache_metrics=metrics_c)
    runner_d = _format_runner()
    probe_still_image_formats(missing_config, runner=runner_d)
    assert len(runner_c.calls) == 1 and len(runner_d.calls) == 1
    assert metrics_c["reason"] == "identity_incomplete"
    assert not (tmp_path / "missing-cache").exists()


def test_capability_cache_store_and_lookup_roundtrip(tmp_path: Path) -> None:
    cache = CapabilityCache(tmp_path / "capabilities")
    identity = {"schema_version": "2.0", "value": "stable"}
    stored = cache.store("kind-a", identity, {"answer": 42})
    assert stored.stored is True
    lookup = CapabilityCache(tmp_path / "capabilities").lookup("kind-a", identity)
    assert lookup.hit is True
    assert lookup.payload == {"answer": 42}
    changed = cache.lookup("kind-a", {"schema_version": "2.0", "value": "changed"})
    assert changed.hit is False
    assert changed.reason == "cache entry is missing"
    assert cache.store("kind-a", identity, {"answer": 7}).stored is False


def _stage6_tree(tmp_path: Path) -> tuple[Path, Path, Path]:
    entry = tmp_path / "entry"
    _write(entry / "package.json", json.dumps({"name": "entry", "version": "0.1.0"}))
    _write(entry / "package-lock.json", json.dumps({"lockfileVersion": 3}))
    _write(entry / "src" / "index.ts", "// entry\n")
    _write(
        entry / "src" / "studio" / "index.ts",
        "export * from './StudioPreview';\n",
    )
    _write(
        entry / "src" / "studio" / "StudioProgram.tsx",
        "export const StudioProgram = () => <><StudioShotRenderer /></>;\n",
    )
    _write(
        entry / "src" / "studio" / "StudioPreview.tsx",
        "export const StudioPreview = () => <><StudioProgram /></>;\n"
        "export const StudioFilm = StudioPreview;\n",
    )
    _write(
        entry / "node_modules" / "remotion" / "package.json",
        json.dumps({"name": "remotion", "version": "4.0.534"}),
    )
    _write(
        entry / "node_modules" / "@remotion" / "cli" / "package.json",
        json.dumps({"name": "@remotion/cli", "version": "4.0.534"}),
    )
    _write(
        entry / "node_modules" / "@remotion" / "cli" / "dist" / "parsed-cli.js",
        "const mutedOption = true;\n",
    )
    _write(
        entry / "node_modules" / "@remotion" / "cli" / "remotion-cli.js",
        "// cli\n",
    )
    _write(entry / "node_modules" / ".bin" / "esbuild", "#!/bin/sh\n")
    production = tmp_path / "production.json"
    _write(
        production,
        json.dumps(
            {
                "id": "demo",
                "title": "Demo",
                "fps": 30,
                "width": 160,
                "height": 240,
                "characters": {"hero": {"libraryId": "hero", "name": "Hero"}},
                "shots": [
                    {
                        "id": "s1",
                        "template": "dialogue",
                        "durationInFrames": 30,
                        "characters": [],
                    }
                ],
            }
        ),
    )
    _write(tmp_path / "ffmpeg", "fake-ffmpeg")
    _write(tmp_path / "ffprobe", "fake-ffprobe")
    return entry, production, tmp_path


def _request_for(
    tmp_path: Path,
    entry: Path,
    production: Path,
    *,
    run_name: str = "run",
    cache_enabled: bool = True,
    cache_dir: Path | None = None,
) -> ProductionRequest:
    return ProductionRequest(
        production_path=production,
        review_policy="not_required",
        workspace_root=tmp_path / "workspaces",
        run_dir=tmp_path / "workspaces" / run_name,
        project_root=tmp_path,
        render=RenderSettings(
            remotion_entry_root=entry,
            remotion_entry=entry / "src" / "index.ts",
            remotion_cli=entry / "node_modules" / "@remotion" / "cli" / "remotion-cli.js",
        ),
        audio_tools=AudioToolConfig(
            ffmpeg_binary=str(tmp_path / "ffmpeg"),
            ffprobe_binary=str(tmp_path / "ffprobe"),
        ),
        capability_cache_enabled=cache_enabled,
        capability_cache_dir=cache_dir or (tmp_path / "capability-cache"),
    )


def test_stage6_capability_probe_reuses_persistent_result(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    entry, production, _ = _stage6_tree(tmp_path)
    counts = {"esbuild": 0, "bundle_run": 0, "compositions": 0, "node_version": 0}

    def fake_run(
        runner: ProcessRunner,
        command: list[str],
        **kwargs: Any,
    ) -> tuple[int, str, str]:
        if command[-1] == "--version" or command[1:] == ["--version"]:
            counts["node_version"] += 1
            return 0, "v20.19.6\n", ""
        if "--bundle" in command:
            counts["esbuild"] += 1
            for item in command:
                if item.startswith("--outfile="):
                    outfile = Path(item[len("--outfile=") :])
                    outfile.parent.mkdir(parents=True, exist_ok=True)
                    outfile.write_text("// bundle\n", encoding="utf-8")
            return 0, "", ""
        if command[-1].endswith("probe.cjs"):
            counts["bundle_run"] += 1
            payload = {
                "studioPreviewIsStudioFilm": True,
                "hasStudioProgram": True,
                "hasStudioShotRenderer": True,
                "templates": ["dialogue"],
                "characters": ["hero"],
                "props": [],
                "backdrops": ["desert"],
                "timeline": {
                    "durationInFrames": 30,
                    "fps": 30,
                    "width": 160,
                    "height": 240,
                    "shotCount": 1,
                },
            }
            return 0, json.dumps(payload) + "\n", ""
        if "compositions" in command:
            counts["compositions"] += 1
            return 0, "StudioPreview\nStudioFilm\n", ""
        raise AssertionError(f"unexpected command: {command}")

    monkeypatch.setattr(capabilities_module, "_run", fake_run)
    monkeypatch.setattr(
        capabilities_module,
        "inspect_audio_toolchain",
        lambda tools, cache_path=None: AudioToolchain(
            ffmpeg_version="ffmpeg test",
            ffprobe_version="ffprobe test",
            filters=("ebur128", "loudnorm", "astats", "silencedetect"),
            encoders=("aac", "pcm_s16le"),
            muxers=("framemd5", "mp4", "ipod"),
            fingerprint="f" * 64,
        ),
    )

    request = _request_for(tmp_path, entry, production, run_name="run1")
    caps = inspect_capabilities(request, ProductionWorkspace.open(request))
    assert caps.ok, caps.missing_capabilities
    assert caps.cache is not None and caps.cache["cache_hit"] is False
    assert counts["esbuild"] == 1
    assert counts["compositions"] == 1
    first_fp = caps.toolchain_fingerprint

    request2 = _request_for(tmp_path, entry, production, run_name="run2")
    caps2 = inspect_capabilities(request2, ProductionWorkspace.open(request2))
    assert caps2.ok, caps2.missing_capabilities
    assert caps2.cache is not None and caps2.cache["cache_hit"] is True
    assert caps2.toolchain_fingerprint == first_fp
    assert counts["esbuild"] == 1, "persistent cache hit must skip esbuild probe"
    assert counts["compositions"] == 1, "persistent cache hit must skip compositions probe"

    # Production content change invalidates the stable capability identity.
    payload = json.loads(production.read_text(encoding="utf-8"))
    payload["title"] = "Changed"
    production.write_text(json.dumps(payload), encoding="utf-8")
    request3 = _request_for(tmp_path, entry, production, run_name="run3")
    caps3 = inspect_capabilities(request3, ProductionWorkspace.open(request3))
    assert caps3.ok
    assert caps3.cache is not None and caps3.cache["cache_hit"] is False
    assert counts["esbuild"] == 2
    assert counts["compositions"] == 2

    # Corrupted capability entry is rejected, left untouched, and recomputed.
    entries = list((tmp_path / "capability-cache" / "entries").rglob("*.json"))
    assert entries
    entries[0].write_text("{broken", encoding="utf-8")
    before = entries[0].read_bytes()
    request4 = _request_for(tmp_path, entry, production, run_name="run4")
    caps4 = inspect_capabilities(request4, ProductionWorkspace.open(request4))
    assert caps4.ok
    assert caps4.cache is not None and caps4.cache["cache_hit"] is False
    assert counts["esbuild"] == 3
    assert entries[0].read_bytes() == before
    assert first_fp


def test_stage6_capability_cache_disabled_and_missing_dependency_fail_closed(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    entry, production, _ = _stage6_tree(tmp_path)
    counts = {"esbuild": 0, "compositions": 0}

    def fake_run(runner: ProcessRunner, command: list[str], **kwargs: Any) -> tuple[int, str, str]:
        if command[-1] == "--version" or command[1:] == ["--version"]:
            return 0, "v20.19.6\n", ""
        if "--bundle" in command:
            counts["esbuild"] += 1
            for item in command:
                if item.startswith("--outfile="):
                    outfile = Path(item[len("--outfile=") :])
                    outfile.parent.mkdir(parents=True, exist_ok=True)
                    outfile.write_text("// bundle\n", encoding="utf-8")
            return 0, "", ""
        if command[-1].endswith("probe.cjs"):
            return 0, json.dumps(
                {
                    "studioPreviewIsStudioFilm": True,
                    "hasStudioProgram": True,
                    "hasStudioShotRenderer": True,
                    "templates": ["dialogue"],
                    "characters": ["hero"],
                    "props": [],
                    "backdrops": ["desert"],
                    "timeline": {"durationInFrames": 30},
                }
            ) + "\n", ""
        if "compositions" in command:
            counts["compositions"] += 1
            return 0, "StudioPreview\nStudioFilm\n", ""
        raise AssertionError(command)

    monkeypatch.setattr(capabilities_module, "_run", fake_run)
    monkeypatch.setattr(
        capabilities_module,
        "inspect_audio_toolchain",
        lambda tools, cache_path=None: AudioToolchain(
            ffmpeg_version="ffmpeg",
            ffprobe_version="ffprobe",
            filters=("ebur128", "loudnorm", "astats", "silencedetect"),
            encoders=("aac", "pcm_s16le"),
            muxers=("framemd5", "mp4", "ipod"),
            fingerprint="f" * 64,
        ),
    )

    disabled_dir = tmp_path / "disabled-cap-cache"
    request_disabled = _request_for(
        tmp_path,
        entry,
        production,
        run_name="disabled1",
        cache_enabled=False,
        cache_dir=disabled_dir,
    )
    inspect_capabilities(request_disabled, ProductionWorkspace.open(request_disabled))
    request_disabled2 = replace(request_disabled, run_dir=tmp_path / "workspaces" / "disabled2")
    inspect_capabilities(request_disabled2, ProductionWorkspace.open(request_disabled2))
    assert counts["esbuild"] == 2
    assert counts["compositions"] == 2
    assert not disabled_dir.exists()

    (entry / "package-lock.json").unlink()
    counts["esbuild"] = 0
    counts["compositions"] = 0
    missing_dir = tmp_path / "missing-cap-cache"
    for name in ("missing1", "missing2"):
        request_missing = _request_for(
            tmp_path,
            entry,
            production,
            run_name=name,
            cache_dir=missing_dir,
        )
        inspect_capabilities(request_missing, ProductionWorkspace.open(request_missing))
    assert counts["esbuild"] == 2, "missing identity must fail closed and not cache"
    assert counts["compositions"] == 2
    assert not missing_dir.exists()
