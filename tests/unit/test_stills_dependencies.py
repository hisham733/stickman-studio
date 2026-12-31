"""Mock-only tests for the versioned Stage 3 still dependency identity."""

from __future__ import annotations

import json
import os
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest
from PIL import Image

from stickman_studio.pipeline.manifest import load_manifest, write_manifest
from stickman_studio.pipeline.stills.cache import (
    CACHE_IDENTITY_VERSION,
    CACHE_NAMESPACE,
    StillsCache,
    compute_cache_key,
)
from stickman_studio.pipeline.stills.models import (
    StillsConfig,
    StillSelection,
)
from stickman_studio.pipeline.stills.planner import materialize_jobs, prepare_production
from stickman_studio.pipeline.stills.toolchain import inspect_toolchain
from stickman_studio.utils.subprocess import CommandResult, ProcessRunner

ROOT = Path(__file__).resolve().parents[2]
SMALL = ROOT / "tests" / "fixtures" / "stills" / "small-production.json"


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


def _node_runner() -> StubRunner:
    def handler(command: list[str]) -> CommandResult:
        if command[:2] == ["node", "--version"]:
            return CommandResult(command=command, returncode=0, stdout="v20.19.6\n")
        return CommandResult(command=command, returncode=1, stderr="unexpected")

    return StubRunner(handler)


def _tree(tmp_path: Path) -> tuple[Path, Path]:
    entry = tmp_path / "entry"
    external = tmp_path / "external"
    modules = external / "node_modules"
    _write(entry / "package.json", json.dumps({"name": "entry", "version": "0.1.0"}))
    _write(entry / "remotion.config.ts", "Config.setRspack(true);\n")
    _write(entry / "src" / "index.ts", "export const value = 1;\n")
    _write(entry / "src" / "studio" / "StudioPreview.tsx", "export const A = 1;\n")
    _write(entry / "public" / "fonts" / "demo.woff2", "font-v1")
    _write(entry / "public" / "images" / "texture.png", "texture-v1")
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
    _write(external / "package-lock.json", json.dumps({"lockfileVersion": 3}))
    os.symlink(modules, entry / "node_modules")
    _write(
        entry / ".remotion" / "chrome-headless-shell" / "VERSION",
        "157.0.8080.0-remotion-v3\n",
    )
    return entry, external


def _config(entry: Path, **overrides: Any) -> StillsConfig:
    values: dict[str, Any] = {
        "remotion_cli": entry / "cli.js",
        "remotion_entry": entry / "src" / "index.ts",
        "remotion_entry_root": entry,
        "cache_dir": entry.parent / "cache",
    }
    values.update(overrides)
    return StillsConfig(**values)


def _plan_and_key(entry: Path, tmp_path: Path, **config_overrides: Any):
    config = _config(entry, **config_overrides)
    fingerprint = inspect_toolchain(config, runner=_node_runner())
    plan = prepare_production(SMALL, selection=StillSelection(frames=(1,))).plan
    jobs = materialize_jobs(plan, fingerprint)
    return fingerprint, plan, jobs[0], compute_cache_key(jobs[0], plan, fingerprint), config


def test_dependency_fingerprint_covers_source_config_assets_fonts_and_settings(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    entry, _ = _tree(tmp_path)
    external_source = tmp_path / "external-composition.tsx"
    _write(external_source, "export const External = 1;\n")
    fingerprint, plan, job, base_key, _ = _plan_and_key(
        entry,
        tmp_path,
        external_composition_sources=(external_source,),
    )
    assert fingerprint.cache_eligible is True
    assert fingerprint.dependencies is not None
    deps = fingerprint.dependencies
    assert deps.dependency_complete is True
    assert deps.remotion_source_tree_sha256 != "unknown"
    assert deps.remotion_config_sha256 is not None
    assert deps.public_asset_file_count >= 2
    assert deps.font_file_count == 1
    assert deps.external_composition_source_count == 1
    assert CACHE_NAMESPACE == "stickman-stills-v3"
    assert CACHE_IDENTITY_VERSION == "3.0"

    def changed_key() -> str:
        new_fp = inspect_toolchain(
            _config(entry, external_composition_sources=(external_source,)),
            runner=_node_runner(),
        )
        assert new_fp.cache_eligible, new_fp.cache_disabled_reason
        return compute_cache_key(job, plan, new_fp)

    _write(entry / "src" / "index.ts", "export const value = 2;\n")
    assert changed_key() != base_key

    _write(entry / "remotion.config.ts", "Config.setRspack(false);\n")
    assert changed_key() != base_key

    _write(entry / "public" / "fonts" / "demo.woff2", "font-v2")
    assert changed_key() != base_key

    _write(external_source, "export const External = 2;\n")
    assert changed_key() != base_key


def test_graphics_settings_and_package_lock_change_still_identity(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    entry, _ = _tree(tmp_path)
    base_fp, plan, job, base_key, _ = _plan_and_key(entry, tmp_path)
    assert base_fp.cache_eligible

    auto_fp = inspect_toolchain(
        _config(entry, graphics_profile="auto"), runner=_node_runner()
    )
    assert auto_fp.cache_eligible
    assert compute_cache_key(job, plan, auto_fp) != base_key

    draft_fp = inspect_toolchain(
        _config(entry, graphics_profile="auto", graphics_output_policy="draft"),
        runner=_node_runner(),
    )
    assert draft_fp.cache_eligible
    assert compute_cache_key(job, plan, draft_fp) != base_key

    _write(entry.parent / "external" / "package-lock.json", json.dumps({"lockfileVersion": 4}))
    lock_fp = inspect_toolchain(_config(entry), runner=_node_runner())
    assert lock_fp.cache_eligible
    assert compute_cache_key(job, plan, lock_fp) != base_key


def test_missing_required_dependency_disables_reuse_fail_closed(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    entry, _ = _tree(tmp_path)
    missing_external = tmp_path / "missing-external.tsx"
    config = _config(entry, external_composition_sources=(missing_external,))
    fingerprint = inspect_toolchain(config, runner=_node_runner())
    assert fingerprint.cache_eligible is False
    assert fingerprint.dependencies is not None
    assert fingerprint.dependencies.dependency_complete is False
    assert any("external_0" in item for item in fingerprint.dependencies.missing_dependencies)
    cache = StillsCache(config, fingerprint, project_root=tmp_path)
    assert cache.enabled is False
    plan = prepare_production(SMALL, selection=StillSelection(frames=(1,))).plan
    jobs = materialize_jobs(plan, fingerprint)
    lookup = cache.lookup(jobs[0], plan)
    assert lookup.hit is False
    assert "disabled" in lookup.reason


def test_legacy_cache_entries_are_never_reused_and_old_files_are_preserved(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    entry, _ = _tree(tmp_path)
    fingerprint, plan, job, key, config = _plan_and_key(entry, tmp_path)
    cache = StillsCache(config, fingerprint, project_root=tmp_path)
    source = tmp_path / "source.png"
    source.parent.mkdir(parents=True, exist_ok=True)
    Image.new("RGB", (64, 96), (10, 20, 30)).save(source, format="PNG")
    stored = cache.store(job, plan, source)
    assert stored.stored is True
    entry_dir = tmp_path / "cache" / "entries" / key[:2] / key
    manifest_path = entry_dir / "manifest.json"
    manifest = load_manifest(manifest_path)
    metadata = dict(manifest.metadata)
    metadata["cache_namespace"] = "stickman-stills-v1"
    metadata.pop("cache_identity_version")
    metadata.pop("dependency_fingerprint_sha256")
    legacy_manifest = type(manifest)(
        run_id=manifest.run_id,
        project_id=manifest.project_id,
        project_sha256=manifest.project_sha256,
        inputs=manifest.inputs,
        outputs=manifest.outputs,
        metadata=metadata,
    )
    write_manifest(legacy_manifest, manifest_path)
    before = manifest_path.read_bytes()
    lookup = cache.lookup(job, plan)
    assert lookup.hit is False
    assert "invalid" in lookup.reason
    assert manifest_path.read_bytes() == before
    assert job.job_id == manifest.metadata["job_id"]

    # Historical cache namespace directory is never deleted or rewritten.
    legacy_dir = tmp_path / "cache" / "entries" / "00" / ("0" * 64)
    legacy_dir.mkdir(parents=True, exist_ok=True)
    legacy_file = legacy_dir / "artifact.png"
    legacy_file.write_bytes(b"historical")
    cache.store(job, plan, source)
    assert legacy_file.read_bytes() == b"historical"

    # A toolchain without dependency coverage must never read the new entry.
    incomplete = type(fingerprint)(
        **{**fingerprint.__dict__, "dependencies": None}
    )
    disabled_cache = StillsCache(config, incomplete, project_root=tmp_path)
    assert disabled_cache.enabled is False
    disabled_lookup = disabled_cache.lookup(job, plan)
    assert disabled_lookup.hit is False
    assert "disabled" in disabled_lookup.reason


def test_renderer_identity_changes_still_cache_key_separately(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    entry, _ = _tree(tmp_path)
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
        _write(entry / relative, "export const value = 1;\n")
    _write(entry / "src" / "studio" / "webgl" / "engine.ts", "const shader = 1;\n")
    svg_fp, plan, job, svg_key, _ = _plan_and_key(entry, tmp_path)
    hybrid_fp = inspect_toolchain(
        _config(
            entry,
            renderer_mode="hybrid",
            graphics_profile="fast",
            graphics_output_policy="gpu_native",
        ),
        runner=_node_runner(),
    )
    assert hybrid_fp.cache_eligible
    assert hybrid_fp.dependencies is not None
    assert hybrid_fp.dependencies.renderer_identity is not None
    assert hybrid_fp.dependencies.renderer_identity_sha256
    hybrid_key = compute_cache_key(job, plan, hybrid_fp)
    assert hybrid_key != svg_key

    # Shader-only edit changes the renderer identity/key.
    _write(entry / "src" / "studio" / "webgl" / "engine.ts", "const shader = 2;\n")
    edited_fp = inspect_toolchain(
        _config(
            entry,
            renderer_mode="hybrid",
            graphics_profile="fast",
            graphics_output_policy="gpu_native",
        ),
        runner=_node_runner(),
    )
    assert compute_cache_key(job, plan, edited_fp) != hybrid_key

    assert edited_fp.dependencies is not None
    assert (
        edited_fp.dependencies.renderer_identity_sha256
        != hybrid_fp.dependencies.renderer_identity_sha256
    )
    assert svg_fp.dependencies is not None
    assert hybrid_fp.dependencies.renderer_identity_sha256 != svg_fp.dependencies.renderer_identity_sha256
