"""Owned Stage 6 production workspace and protected/no-clobber helpers."""

from __future__ import annotations

import json
import os
import shutil
import tempfile
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, ensure_dir
from .errors import ProductionWorkspaceError

PRODUCTION_MARKER_FILENAME = ".stickman-stills-production.json"
PRODUCTION_MARKER_OWNER = "stickman-studio:production"
DEFAULT_PROTECTED_RELATIVE = (
    "projects",
    "out",
    "reports",
    "remotion_public",
    "remotion-entry/src",
)


def _project_root(request: Any) -> Path:
    value = getattr(request, "project_root", None)
    return Path(value).expanduser().resolve() if value else Path.cwd().resolve()


def protected_roots(request: Any) -> tuple[Path, ...]:
    project = _project_root(request)
    roots = [project / rel for rel in DEFAULT_PROTECTED_RELATIVE]
    roots.extend(
        Path(item).expanduser().resolve() for item in getattr(request, "protected_roots", ())
    )
    return tuple(root.resolve() for root in roots)


def ensure_not_protected(path: Path, request: Any, *, label: str) -> Path:
    resolved = Path(path).expanduser().resolve()
    for protected in protected_roots(request):
        if resolved == protected or resolved.is_relative_to(protected):
            raise ProductionWorkspaceError(
                f"{label} {resolved} is inside protected root {protected}",
                code="protected_path",
            )
    return resolved


class ProductionWorkspace:
    def __init__(
        self,
        *,
        root: Path,
        workspace_root: Path,
        run_id: str,
        invocation_id: str,
    ) -> None:
        self.root = root
        self.workspace_root = workspace_root
        self.run_id = run_id
        self.invocation_id = invocation_id
        self.marker_path = root / PRODUCTION_MARKER_FILENAME
        self.inputs_dir = root / "inputs"
        self.state_dir = root / "state"
        self.state_path = self.state_dir / "production-state.json"
        self.stages_dir = root / "stages"
        self.media_dir = root / "media"
        self.reports_dir = root / "reports"
        self.tmp_dir = root / "tmp"
        self.plan_path = root / "plan.json"
        self.request_path = root / "request.json"
        self.manifest_path = root / "manifest.json"
        self.capabilities_path = root / "capabilities.json"

    @classmethod
    def open(cls, request: Any) -> ProductionWorkspace:
        project = _project_root(request)
        workspace_root = (
            Path(
                request.workspace_root
                if getattr(request, "workspace_root", None) is not None
                else project / ".cache" / "stickman-studio" / "production"
            )
            .expanduser()
            .resolve()
        )
        ensure_not_protected(workspace_root, request, label="workspace_root")
        requested_run_dir = getattr(request, "run_dir", None)
        if requested_run_dir is not None:
            run_dir = ensure_not_protected(Path(requested_run_dir), request, label="run_dir")
            run_id = run_dir.name
        else:
            run_id = f"production-{uuid.uuid4().hex[:12]}"
            run_dir = (workspace_root / run_id).resolve()
            ensure_not_protected(run_dir, request, label="run_dir")
        ensure_dir(workspace_root)
        ensure_dir(run_dir)
        marker = run_dir / PRODUCTION_MARKER_FILENAME
        if marker.is_file():
            raw = _read_marker(marker)
            if raw.get("owner") != PRODUCTION_MARKER_OWNER or raw.get("schema_version") != "1.0":
                raise ProductionWorkspaceError(
                    f"run marker has unexpected owner/schema: {marker}",
                    code="workspace_conflict",
                )
            if raw.get("run_id") != run_id:
                raise ProductionWorkspaceError(
                    f"run marker run_id mismatch: {marker}",
                    code="workspace_conflict",
                )
        else:
            entries = list(run_dir.iterdir())
            if entries:
                raise ProductionWorkspaceError(
                    f"refusing unmarked non-empty run directory: {run_dir}",
                    code="workspace_conflict",
                )
            atomic_write_json(
                marker,
                {
                    "schema_version": "1.0",
                    "owner": PRODUCTION_MARKER_OWNER,
                    "run_id": run_id,
                    "created_at": datetime.now(UTC).isoformat(timespec="milliseconds"),
                },
            )
        ws = cls(
            root=run_dir,
            workspace_root=workspace_root,
            run_id=run_id,
            invocation_id=f"{datetime.now(UTC).strftime('%Y%m%dT%H%M%S')}-{uuid.uuid4().hex[:8]}",
        )
        for directory in (
            ws.inputs_dir,
            ws.state_dir,
            ws.stages_dir,
            ws.media_dir,
            ws.reports_dir,
            ws.tmp_dir,
        ):
            ensure_dir(directory)
        return ws

    def make_temp_dir(self, prefix: str) -> Path:
        ensure_dir(self.tmp_dir)
        return Path(tempfile.mkdtemp(prefix=prefix + "-", dir=self.tmp_dir))

    def discard_temp(self, path: Path) -> None:
        candidate = Path(path).resolve()
        if candidate.is_relative_to(self.tmp_dir.resolve()):
            shutil.rmtree(candidate, ignore_errors=True)

    def write_state(self, payload: dict[str, Any]) -> None:
        atomic_write_json(self.state_path, payload)


def _read_marker(path: Path) -> dict[str, Any]:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ProductionWorkspaceError(
            f"run marker is unreadable: {path}: {exc}", code="workspace_conflict"
        ) from exc
    return raw if isinstance(raw, dict) else {}


def ensure_destination(path: Path, request: Any) -> Path:
    destination = ensure_not_protected(path, request, label="output_path")
    if destination.exists() or destination.is_symlink():
        raise ProductionWorkspaceError(
            f"output already exists and is left untouched: {destination}",
            code="output_conflict",
        )
    if not destination.parent.is_dir():
        raise ProductionWorkspaceError(
            f"output parent directory does not exist: {destination.parent}",
            code="output_parent_missing",
        )
    return destination


def publish_exclusive(source: Path, destination: Path) -> None:
    ensure_dir(destination.parent)
    if destination.exists() or destination.is_symlink():
        raise ProductionWorkspaceError(
            f"output already exists and is left untouched: {destination}",
            code="output_conflict",
        )
    try:
        os.link(source, destination)
        return
    except FileExistsError as exc:
        raise ProductionWorkspaceError(
            f"output already exists and is left untouched: {destination}",
            code="output_conflict",
        ) from exc
    except OSError:
        pass
    fd: int | None = None
    try:
        fd = os.open(destination, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
        with os.fdopen(fd, "wb") as out_handle:
            fd = None
            with source.open("rb") as in_handle:
                shutil.copyfileobj(in_handle, out_handle)
    except FileExistsError as exc:
        raise ProductionWorkspaceError(
            f"output already exists and is left untouched: {destination}",
            code="output_conflict",
        ) from exc
    except OSError as exc:
        if fd is not None:
            os.close(fd)
        try:
            destination.unlink()
        except OSError:
            pass
        raise ProductionWorkspaceError(
            f"unable to publish output: {exc}", code="output_publish_failed"
        ) from exc
