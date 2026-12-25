"""Unit tests for fail-closed gates, workspace protection, and no-clobber."""

from __future__ import annotations

from pathlib import Path

import pytest

from stickman_studio.pipeline.production.errors import ProductionWorkspaceError
from stickman_studio.pipeline.production.models import ProductionRequest
from stickman_studio.pipeline.production.workspace import (
    ProductionWorkspace,
    ensure_destination,
    ensure_not_protected,
    publish_exclusive,
)


def _request(tmp_path: Path, **overrides: object) -> ProductionRequest:
    values: dict[str, object] = {
        "production_path": tmp_path / "prod.json",
        "review_policy": "not_required",
        "output_path": tmp_path / "out.mp4",
        "run_dir": tmp_path / "ws" / "run",
        "workspace_root": tmp_path / "ws",
        "project_root": tmp_path,
    }
    values.update(overrides)
    return ProductionRequest(**values)  # type: ignore[arg-type]


def test_protected_paths_are_refused_for_workspace_and_destination(tmp_path: Path) -> None:
    (tmp_path / "projects").mkdir()
    (tmp_path / "out").mkdir()
    request = _request(tmp_path)
    with pytest.raises(ProductionWorkspaceError, match="protected"):
        ensure_not_protected(tmp_path / "projects" / "x", request, label="run_dir")
    with pytest.raises(ProductionWorkspaceError, match="protected"):
        ensure_destination(tmp_path / "out" / "final.mp4", request)
    protected_req = _request(tmp_path, output_path=tmp_path / "projects" / "final.mp4")
    with pytest.raises(ProductionWorkspaceError, match="protected"):
        ensure_destination(tmp_path / "projects" / "final.mp4", protected_req)


def test_output_conflict_leaves_existing_user_file_untouched(tmp_path: Path) -> None:
    destination = tmp_path / "out.mp4"
    destination.write_bytes(b"user-owned")
    with pytest.raises(ProductionWorkspaceError, match="already exists"):
        ensure_destination(destination, _request(tmp_path))
    source = tmp_path / "staged.mp4"
    source.write_bytes(b"new")
    with pytest.raises(ProductionWorkspaceError, match="already exists"):
        publish_exclusive(source, destination)
    assert destination.read_bytes() == b"user-owned"


def test_publish_exclusive_writes_new_file_and_refuses_second_publish(tmp_path: Path) -> None:
    source = tmp_path / "staged.mp4"
    source.write_bytes(b"new-video")
    destination = tmp_path / "out.mp4"
    publish_exclusive(source, destination)
    assert destination.read_bytes() == b"new-video"
    with pytest.raises(ProductionWorkspaceError, match="already exists"):
        publish_exclusive(source, destination)


def test_workspace_marker_is_created_under_owned_root(tmp_path: Path) -> None:
    workspace = ProductionWorkspace.open(_request(tmp_path))
    assert workspace.marker_path.is_file()
    assert workspace.root.is_relative_to(tmp_path / "ws")
    assert workspace.media_dir.is_dir() and workspace.reports_dir.is_dir()
