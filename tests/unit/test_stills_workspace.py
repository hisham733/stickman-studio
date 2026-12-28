"""Unit tests for owned run workspaces, resume validation, and no-clobber output."""

from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path

import pytest
from PIL import Image

from stickman_studio.pipeline.stills.models import (
    BatchStillsRequest,
    BrowserIdentity,
    StillDependencyFingerprint,
    StillsConfig,
    StillSelection,
    ToolchainFingerprint,
)
from stickman_studio.pipeline.stills.planner import (
    materialize_jobs,
    prepare_production,
)
from stickman_studio.pipeline.stills.workspace import (
    OutputConflictError,
    ProtectedPathError,
    RunWorkspace,
    StaleInputError,
    StaleToolchainError,
    WorkspaceConflictError,
    WorkspaceError,
    resolve_cache_dir,
    resolve_run_dir,
)

ROOT = Path(__file__).resolve().parents[2]
SMALL = ROOT / "tests" / "fixtures" / "stills" / "small-production.json"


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
        "dependencies": StillDependencyFingerprint(
            remotion_source_tree_sha256="d" * 64,
            remotion_config_sha256="e" * 64,
            public_asset_tree_sha256="f" * 64,
            public_asset_file_count=0,
            external_composition_sources_sha256="1" * 64,
            external_composition_source_count=0,
            fonts_sha256="2" * 64,
            font_file_count=0,
            package_json_sha256="a" * 64,
            package_lock_sha256="b" * 64,
            graphics_profile="deterministic",
            graphics_output_policy="pixel_locked",
            dependency_complete=True,
        ),
    }
    values.update(overrides)
    return ToolchainFingerprint(**values)  # type: ignore[arg-type]


def _config(tmp_path: Path, **overrides: object) -> StillsConfig:
    values: dict[str, object] = {
        "remotion_cli": tmp_path / "cli.js",
        "remotion_entry": tmp_path / "entry" / "src" / "index.ts",
        "remotion_entry_root": tmp_path / "entry",
        "max_workers": 1,
        "timeout_seconds": 5.0,
        "protected_roots": (),
    }
    values.update(overrides)
    return StillsConfig(**values)  # type: ignore[arg-type]


def _request(run_dir: Path, source: Path = SMALL, frames: tuple[int, ...] = (1, 5)):
    return BatchStillsRequest(
        production_path=source,
        selection=StillSelection(frames=frames),
        run_dir=run_dir,
    )


def _open(
    tmp_path: Path,
    *,
    run_name: str = "run",
    source: Path = SMALL,
    frames: tuple[int, ...] = (1, 5),
    toolchain: ToolchainFingerprint | None = None,
    config: StillsConfig | None = None,
) -> RunWorkspace:
    cfg = config or _config(tmp_path)
    request = _request(tmp_path / run_name, source, frames)
    prepared = prepare_production(
        source, selection=request.selection, composition=request.composition
    )
    return RunWorkspace.open(
        cfg,
        request,
        prepared,
        toolchain or _toolchain(),
        production_source=source,
        project_root=tmp_path,
    )


def test_new_workspace_writes_owned_layout_snapshots_and_metadata(tmp_path: Path) -> None:
    workspace = _open(tmp_path)
    assert workspace.resumed is False
    assert (workspace.run_dir / ".stickman-stills-run.json").is_file()
    for subdir in ("inputs", "stills", "receipts", "state", "reports", "tmp"):
        assert (workspace.run_dir / subdir).is_dir()
    assert json.loads(workspace.request_path.read_text(encoding="utf-8"))[
        "composition"
    ] == "StudioPreview"
    plan_payload = json.loads(workspace.plan_path.read_text(encoding="utf-8"))
    assert plan_payload["production_id"] == "small-fixture"
    assert len(plan_payload["targets"]) == 2
    assert workspace.snapshot_path.read_bytes() == SMALL.read_bytes()
    assert json.loads(workspace.props_path.read_text(encoding="utf-8"))[
        "production"
    ]["id"] == "small-fixture"
    assert json.loads(workspace.toolchain_path.read_text(encoding="utf-8"))[
        "node_version"
    ] == "v20.19.6"
    assert json.loads((workspace.run_dir / ".stickman-stills-run.json").read_text())[
        "owner"
    ] == "stickman-studio:stills"


def test_resume_with_identical_request_is_allowed(tmp_path: Path) -> None:
    first = _open(tmp_path)
    first.snapshot_path.chmod(0o444)
    second = _open(tmp_path)
    assert second.resumed is True
    assert second.run_id == first.run_id
    assert second.snapshot_path.read_bytes() == SMALL.read_bytes()
    marker = json.loads((second.run_dir / ".stickman-stills-run.json").read_text())
    assert marker["production_sha256"] == second.plan.production_sha256


def test_resume_rejects_changed_selection_or_plan(tmp_path: Path) -> None:
    workspace = _open(tmp_path)
    with pytest.raises(StaleInputError, match="request"):
        _open(tmp_path, frames=(1,))
    plan_payload = json.loads(workspace.plan_path.read_text(encoding="utf-8"))
    plan_payload["width"] = 128
    workspace.plan_path.write_text(json.dumps(plan_payload), encoding="utf-8")
    with pytest.raises(StaleInputError, match="plan"):
        _open(tmp_path)


def test_resume_rejects_changed_production_content(tmp_path: Path) -> None:
    _open(tmp_path)
    changed_source = tmp_path / "changed-production.json"
    payload = json.loads(SMALL.read_text(encoding="utf-8"))
    payload["title"] = "Changed Title"
    changed_source.write_text(json.dumps(payload), encoding="utf-8")
    with pytest.raises(StaleInputError, match="different production"):
        _open(tmp_path, source=changed_source)


def test_resume_rejects_changed_toolchain(tmp_path: Path) -> None:
    _open(tmp_path)
    with pytest.raises(StaleToolchainError, match="toolchain"):
        _open(tmp_path, toolchain=_toolchain(remotion_version="4.0.535"))


def test_resume_rejects_modified_snapshot_without_overwriting_it(tmp_path: Path) -> None:
    workspace = _open(tmp_path)
    tampered = b'{"tampered": true}\n'
    workspace.snapshot_path.write_bytes(tampered)
    with pytest.raises(StaleInputError, match="snapshot"):
        _open(tmp_path)
    assert workspace.snapshot_path.read_bytes() == tampered


def test_protected_roots_are_refused_for_runs_and_cache(tmp_path: Path) -> None:
    protected = tmp_path / "protected"
    protected.mkdir()
    keep = protected / "keep.txt"
    keep.write_text("user file", encoding="utf-8")
    config = _config(tmp_path, protected_roots=(protected,))
    prepared = prepare_production(SMALL, selection=StillSelection(frames=(1,)))
    request = BatchStillsRequest(
        production_path=SMALL,
        selection=StillSelection(frames=(1,)),
        run_dir=protected / "run",
    )
    with pytest.raises(ProtectedPathError):
        RunWorkspace.open(
            config,
            request,
            prepared,
            _toolchain(),
            production_source=SMALL,
            project_root=tmp_path,
        )
    generated_request = BatchStillsRequest(
        production_path=SMALL, selection=StillSelection(frames=(1,))
    )
    config_bad_root = _config(
        tmp_path, protected_roots=(protected,), runs_root=protected / "runs"
    )
    with pytest.raises(ProtectedPathError):
        resolve_run_dir(
            config_bad_root,
            generated_request,
            prepared.plan,
            project_root=tmp_path,
        )
    with pytest.raises(ProtectedPathError):
        resolve_cache_dir(
            _config(tmp_path, protected_roots=(protected,), cache_dir=protected / "cache"),
            project_root=tmp_path,
        )
    assert keep.read_text(encoding="utf-8") == "user file"


def test_unmarked_nonempty_workspace_is_refused_and_left_untouched(tmp_path: Path) -> None:
    run_dir = tmp_path / "run"
    run_dir.mkdir()
    existing = run_dir / "user.txt"
    existing.write_text("do not touch", encoding="utf-8")
    with pytest.raises(WorkspaceConflictError, match="unmarked non-empty"):
        _open(tmp_path)
    assert existing.read_text(encoding="utf-8") == "do not touch"
    assert not (run_dir / ".stickman-stills-run.json").exists()


def test_empty_existing_run_directory_can_be_adopted(tmp_path: Path) -> None:
    (tmp_path / "run").mkdir()
    workspace = _open(tmp_path)
    assert workspace.resumed is False
    assert workspace.run_dir.is_dir()


def test_publish_is_exclusive_adopts_identical_and_preserves_conflicts(
    tmp_path: Path,
) -> None:
    workspace = _open(tmp_path, frames=(1,))
    job = materialize_jobs(workspace.plan, _toolchain())[0]
    source_one = tmp_path / "one.png"
    source_two = tmp_path / "two.png"
    Image.new("RGB", (64, 96), (1, 2, 3)).save(source_one, format="PNG")
    Image.new("RGB", (64, 96), (9, 8, 7)).save(source_two, format="PNG")
    first = workspace.publish(job, source_one)
    assert first.adopted_existing is False
    assert first.path == workspace.output_path(job)
    second = workspace.publish(job, source_one)
    assert second.adopted_existing is True
    assert second.sha256 == first.sha256
    original_bytes = first.path.read_bytes()
    with pytest.raises(OutputConflictError):
        workspace.publish(job, source_two)
    assert first.path.read_bytes() == original_bytes
    escaped = replace(job, relative_output="../escape.png")
    with pytest.raises(WorkspaceError):
        workspace.output_path(escaped)


def test_cleanup_tmp_only_removes_owned_temporary_files(tmp_path: Path) -> None:
    workspace = _open(tmp_path, frames=(1,))
    job = materialize_jobs(workspace.plan, _toolchain())[0]
    source = tmp_path / "source.png"
    Image.new("RGB", (64, 96)).save(source, format="PNG")
    published = workspace.publish(job, source)
    temp_file = workspace.make_temp_path(job)
    temp_file.write_bytes(b"temporary")
    workspace.cleanup_tmp()
    assert not temp_file.exists()
    assert published.path.read_bytes() == source.read_bytes()


def test_receipt_roundtrip_and_invalid_job_ids(tmp_path: Path) -> None:
    workspace = _open(tmp_path, frames=(1,))
    workspace.write_receipt("abc", {"status": "succeeded"})
    assert workspace.read_receipt("abc") == {"status": "succeeded"}
    assert workspace.read_receipt("missing") is None
    with pytest.raises(WorkspaceError):
        workspace.receipt_path("../bad")
