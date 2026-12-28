"""Unit tests for toolchain-aware content-addressed still caching."""

from __future__ import annotations

from dataclasses import replace
from pathlib import Path

import pytest
from PIL import Image

from stickman_studio.pipeline.manifest import (
    fingerprint_file,
    load_manifest,
    validate_manifest,
    write_manifest,
)
from stickman_studio.pipeline.stills.cache import (
    CACHE_NAMESPACE,
    StillsCache,
    compute_cache_key,
)
from stickman_studio.pipeline.stills.models import (
    BrowserIdentity,
    StillDependencyFingerprint,
    StillsConfig,
    ToolchainFingerprint,
)
from stickman_studio.pipeline.stills.planner import (
    materialize_jobs,
    prepare_production,
)
from stickman_studio.pipeline.stills.workspace import WorkspaceConflictError

ROOT = Path(__file__).resolve().parents[2]
SMALL = ROOT / "tests" / "fixtures" / "stills" / "small-production.json"


def _dependencies(**overrides: object) -> StillDependencyFingerprint:
    values: dict[str, object] = {
        "remotion_source_tree_sha256": "d" * 64,
        "remotion_config_sha256": "e" * 64,
        "public_asset_tree_sha256": "f" * 64,
        "public_asset_file_count": 0,
        "external_composition_sources_sha256": "1" * 64,
        "external_composition_source_count": 0,
        "fonts_sha256": "2" * 64,
        "font_file_count": 0,
        "package_json_sha256": "a" * 64,
        "package_lock_sha256": "b" * 64,
        "graphics_profile": "deterministic",
        "graphics_output_policy": "pixel_locked",
        "dependency_complete": True,
        "missing_dependencies": (),
    }
    values.update(overrides)
    return StillDependencyFingerprint(**values)  # type: ignore[arg-type]


def _toolchain(**overrides: object) -> ToolchainFingerprint:
    values: dict[str, object] = {
        "node_version": "v20.19.6",
        "remotion_version": "4.0.534",
        "remotion_cli_version": "4.0.534",
        "package_json_sha256": "a" * 64,
        "package_lock_path": "/tmp/package-lock.json",
        "package_lock_sha256": "b" * 64,
        "renderer_source_tree_sha256": "c" * 64,
        "browser": BrowserIdentity(status="version", version="157.0", source="managed"),
        "platform_name": "linux",
        "machine": "x86_64",
        "cache_eligible": True,
        "cache_disabled_reason": None,
        "dependencies": _dependencies(),
    }
    values.update(overrides)
    return ToolchainFingerprint(**values)  # type: ignore[arg-type]


def _config(tmp_path: Path) -> StillsConfig:
    return StillsConfig(
        remotion_cli=tmp_path / "cli.js",
        remotion_entry=tmp_path / "entry" / "src" / "index.ts",
        remotion_entry_root=tmp_path / "entry",
        cache_dir=tmp_path / "cache",
        max_workers=1,
    )


def _plan_and_jobs(frames: tuple[int, ...] = (1,)):
    plan = prepare_production(SMALL, selection=None).plan
    # production helper above uses default targets; build explicit plan instead
    from stickman_studio.pipeline.stills.models import StillSelection

    plan = prepare_production(
        SMALL, selection=StillSelection(frames=frames)
    ).plan
    toolchain = _toolchain()
    return plan, materialize_jobs(plan, toolchain), toolchain


def _image(
    path: Path,
    size: tuple[int, int],
    color: tuple[int, int, int],
    fmt: str = "PNG",
) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.new("RGB", size, color).save(path, format=fmt)
    return path


def test_store_writes_manifest_last_and_lookup_validates_artifact(tmp_path: Path) -> None:
    plan, jobs, toolchain = _plan_and_jobs()
    job = jobs[0]
    cache = StillsCache(_config(tmp_path), toolchain, project_root=tmp_path)
    source = _image(tmp_path / "source.png", (64, 96), (10, 20, 30))
    stored = cache.store(job, plan, source)
    assert stored.stored is True
    assert stored.key == compute_cache_key(job, plan, toolchain)
    entry_dir = tmp_path / "cache" / "entries" / stored.key[:2] / stored.key
    manifest_path = entry_dir / "manifest.json"
    artifact_path = entry_dir / "artifact.png"
    assert manifest_path.is_file()
    assert artifact_path.is_file()
    assert artifact_path.read_bytes() == source.read_bytes()
    manifest = load_manifest(manifest_path)
    assert manifest.metadata["cache_namespace"] == CACHE_NAMESPACE
    assert manifest.metadata["job_id"] == job.job_id
    validation = validate_manifest(manifest, artifact_root=entry_dir)
    assert validation.ok
    assert manifest.inputs[0].path == "request.json"
    assert manifest.outputs[0].path == "artifact.png"

    lookup = cache.lookup(job, plan)
    assert lookup.hit is True
    assert lookup.artifact_path == artifact_path
    assert lookup.sha256 == manifest.outputs[0].sha256
    assert lookup.inspection is not None
    assert (lookup.inspection.width, lookup.inspection.height) == (64, 96)
    assert lookup.inspection.image_format == "png"


def test_cache_key_changes_with_toolchain_and_job_inputs(tmp_path: Path) -> None:
    plan, jobs, toolchain = _plan_and_jobs(frames=(1, 5))
    base = compute_cache_key(jobs[0], plan, toolchain)
    assert base != compute_cache_key(jobs[1], plan, toolchain)
    changed_tool = _toolchain(node_version="v21.0.0")
    assert base != compute_cache_key(jobs[0], plan, changed_tool)
    changed_plan = replace(plan, composition="StudioFilm")
    assert base != compute_cache_key(jobs[0], changed_plan, toolchain)


def test_tampered_artifact_is_miss_and_left_untouched(tmp_path: Path) -> None:
    plan, jobs, toolchain = _plan_and_jobs()
    job = jobs[0]
    cache = StillsCache(_config(tmp_path), toolchain, project_root=tmp_path)
    source = _image(tmp_path / "source.png", (64, 96), (10, 20, 30))
    stored = cache.store(job, plan, source)
    assert stored.stored is True
    entry_dir = tmp_path / "cache" / "entries" / stored.key[:2] / stored.key
    artifact = entry_dir / "artifact.png"
    tampered = _image(tmp_path / "other.png", (64, 96), (99, 88, 77)).read_bytes()
    artifact.write_bytes(tampered)
    lookup = cache.lookup(job, plan)
    assert lookup.hit is False
    assert "invalid" in lookup.reason
    assert artifact.read_bytes() == tampered


def test_correctly_manifested_wrong_dimensions_is_miss(tmp_path: Path) -> None:
    plan, jobs, toolchain = _plan_and_jobs()
    job = jobs[0]
    cache = StillsCache(_config(tmp_path), toolchain, project_root=tmp_path)
    source = _image(tmp_path / "source.png", (64, 96), (10, 20, 30))
    stored = cache.store(job, plan, source)
    entry_dir = tmp_path / "cache" / "entries" / stored.key[:2] / stored.key
    artifact = entry_dir / "artifact.png"
    _image(artifact, (70, 96), (10, 20, 30))
    manifest = load_manifest(entry_dir / "manifest.json")
    updated = replace(
        manifest,
        outputs=(fingerprint_file(artifact, root=entry_dir),),
    )
    write_manifest(updated, entry_dir / "manifest.json")
    lookup = cache.lookup(job, plan)
    assert lookup.hit is False
    assert "64x96" in lookup.reason


def test_repeat_store_never_overwrites_existing_entry(tmp_path: Path) -> None:
    plan, jobs, toolchain = _plan_and_jobs()
    job = jobs[0]
    cache = StillsCache(_config(tmp_path), toolchain, project_root=tmp_path)
    source = _image(tmp_path / "source.png", (64, 96), (10, 20, 30))
    first = cache.store(job, plan, source)
    assert first.stored is True
    entry_dir = tmp_path / "cache" / "entries" / first.key[:2] / first.key
    artifact = entry_dir / "artifact.png"
    original = artifact.read_bytes()
    different = _image(tmp_path / "different.png", (64, 96), (1, 1, 1))
    second = cache.store(job, plan, different)
    assert second.stored is False
    assert second.error is None
    assert "already exists" in (second.reason or "")
    assert artifact.read_bytes() == original


def test_invalid_source_dimensions_are_not_cached(tmp_path: Path) -> None:
    plan, jobs, toolchain = _plan_and_jobs()
    cache = StillsCache(_config(tmp_path), toolchain, project_root=tmp_path)
    wrong = _image(tmp_path / "wrong.png", (10, 10), (1, 2, 3))
    result = cache.store(jobs[0], plan, wrong)
    assert result.stored is False
    assert result.error is not None
    assert "64x96" in result.error
    assert not (tmp_path / "cache" / "entries" / result.key[:2] / result.key).exists()


def test_disabled_cache_does_not_initialize_or_serve_entries(tmp_path: Path) -> None:
    plan, jobs, _ = _plan_and_jobs()
    disabled_tc = _toolchain(
        cache_eligible=False, cache_disabled_reason="package-lock.json missing"
    )
    cache = StillsCache(_config(tmp_path), disabled_tc, project_root=tmp_path)
    assert cache.enabled is False
    assert not (tmp_path / "cache").exists()
    lookup = cache.lookup(jobs[0], plan)
    assert lookup.hit is False
    assert "disabled" in lookup.reason
    source = _image(tmp_path / "source.png", (64, 96), (1, 2, 3))
    stored = cache.store(jobs[0], plan, source)
    assert stored.stored is False
    assert stored.reason is not None and "disabled" in stored.reason
    assert not (tmp_path / "cache").exists()


def test_unmarked_nonempty_cache_root_is_refused(tmp_path: Path) -> None:
    cache_dir = tmp_path / "cache"
    cache_dir.mkdir()
    keep = cache_dir / "user.txt"
    keep.write_text("keep me", encoding="utf-8")
    with pytest.raises(WorkspaceConflictError, match="unmarked non-empty"):
        StillsCache(_config(tmp_path), _toolchain(), project_root=tmp_path)
    assert keep.read_text(encoding="utf-8") == "keep me"


def test_changed_toolchain_misses_without_touching_old_entry(tmp_path: Path) -> None:
    plan, jobs, toolchain = _plan_and_jobs()
    job = jobs[0]
    first_cache = StillsCache(_config(tmp_path), toolchain, project_root=tmp_path)
    source = _image(tmp_path / "source.png", (64, 96), (10, 20, 30))
    stored = first_cache.store(job, plan, source)
    assert stored.stored is True
    old_entry = tmp_path / "cache" / "entries" / stored.key[:2] / stored.key
    old_bytes = (old_entry / "artifact.png").read_bytes()

    changed = _toolchain(remotion_version="4.0.535")
    second_cache = StillsCache(_config(tmp_path), changed, project_root=tmp_path)
    lookup = second_cache.lookup(job, plan)
    assert lookup.hit is False
    assert lookup.key != stored.key
    assert "missing" in lookup.reason
    assert (old_entry / "artifact.png").read_bytes() == old_bytes
