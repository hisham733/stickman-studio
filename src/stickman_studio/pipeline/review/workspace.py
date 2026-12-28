"""Owned, separate review workspace layout for Stage 4."""

from __future__ import annotations

import fcntl
import hashlib
import re
import shutil
import tempfile
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, ensure_dir
from .errors import ReviewWorkspaceError
from .models import REVIEW_SCHEMA_VERSION, ContactSheetRequest, Stage3RunSnapshot

REVIEW_MARKER_FILENAME = ".stickman-stills-review.json"
REVIEW_MARKER_OWNER = "stickman-studio:review"
DEFAULT_PROTECTED_RELATIVE = (
    "projects",
    "out",
    "reports",
    "remotion_public",
    "remotion-entry/src",
)


def _utc_now() -> str:
    return datetime.now(UTC).isoformat(timespec="milliseconds")


def safe_slug(value: str, fallback: str = "production") -> str:
    slug = re.sub(r"[^A-Za-z0-9._-]+", "-", value.strip()).strip("-._").lower()
    return slug[:64] or fallback


def default_protected_roots(project_root: Path) -> tuple[Path, ...]:
    return tuple((project_root / relative).resolve() for relative in DEFAULT_PROTECTED_RELATIVE)


def ensure_not_protected(
    path: Path,
    *,
    protected_roots: tuple[Path, ...],
    project_root: Path,
    label: str,
) -> Path:
    resolved = Path(path).expanduser().resolve()
    roots = list(default_protected_roots(project_root))
    roots.extend(Path(root).expanduser().resolve() for root in protected_roots)
    for root in roots:
        if resolved == root or resolved.is_relative_to(root):
            raise ReviewWorkspaceError(
                f"{label} {resolved} is inside protected root {root}",
                code="protected_path",
            )
    return resolved


def resolve_review_root(
    request: ContactSheetRequest, snapshot: Stage3RunSnapshot
) -> Path:
    project_root = (
        Path(request.project_root).expanduser().resolve()
        if request.project_root is not None
        else Path.cwd().resolve()
    )
    if request.review_root is not None:
        root = ensure_not_protected(
            request.review_root,
            protected_roots=request.protected_roots,
            project_root=project_root,
            label="review_root",
        )
    else:
        root = (
            project_root
            / ".cache"
            / "stickman-studio"
            / "reviews"
            / (
                safe_slug(snapshot.project_id)
                + "-"
                + hashlib.sha256(snapshot.project_id.encode("utf-8")).hexdigest()[:8]
            )
        ).resolve()
    run_dir = Path(snapshot.run_dir).resolve()
    if root == run_dir or root.is_relative_to(run_dir):
        raise ReviewWorkspaceError(
            f"review_root must be outside the Stage 3 run directory: {run_dir}",
            code="review_inside_run",
        )
    return root


class ReviewWorkspace:
    """Review root with its own marker, ledger, sheet cache, reports, and temp."""

    def __init__(
        self,
        root: Path,
        *,
        production_id: str,
        create: bool,
    ) -> None:
        self.root = root
        self.production_id = production_id
        self.create = create
        self.marker_path = root / REVIEW_MARKER_FILENAME
        self.ledger_path = root / "review-ledger.json"
        self.ledger_lock_path = root / "review-ledger.lock"
        self.timing_path = root / "review-timing.json"
        self.sheet_cache_dir = root / "sheet-cache" / "entries"
        self.page_cache_dir = root / "page-cache" / "entries"
        self.reports_dir = root / "reports"
        self.tmp_dir = root / "tmp"

    @classmethod
    def open(
        cls,
        request: ContactSheetRequest,
        snapshot: Stage3RunSnapshot,
        *,
        create: bool,
    ) -> ReviewWorkspace:
        root = resolve_review_root(request, snapshot)
        if create:
            ensure_dir(root.parent)
            with _workspace_init_lock(root):
                cls._validate_existing(root, snapshot)
                workspace = cls(root, production_id=snapshot.project_id, create=True)
                workspace._ensure_created(snapshot)
                return workspace
        cls._validate_existing(root, snapshot)
        return cls(root, production_id=snapshot.project_id, create=False)

    @staticmethod
    def _validate_existing(root: Path, snapshot: Stage3RunSnapshot) -> None:
        if root.exists() and not root.is_dir():
            raise ReviewWorkspaceError(
                f"review_root exists and is not a directory: {root}",
                code="workspace_conflict",
            )
        if root.is_dir():
            entries = list(root.iterdir())
            marker_path = root / REVIEW_MARKER_FILENAME
            if entries and not marker_path.is_file():
                raise ReviewWorkspaceError(
                    f"refusing unmarked non-empty review workspace: {root}",
                    code="workspace_conflict",
                )
            if marker_path.is_file():
                marker = _read_marker(marker_path)
                if (
                    marker.get("owner") != REVIEW_MARKER_OWNER
                    or marker.get("schema_version") != REVIEW_SCHEMA_VERSION
                ):
                    raise ReviewWorkspaceError(
                        f"review marker has unexpected owner/schema: {marker_path}",
                        code="workspace_conflict",
                    )
                if marker.get("production_id") != snapshot.project_id:
                    raise ReviewWorkspaceError(
                        "review workspace belongs to a different production: "
                        f"{marker.get('production_id')!r} != {snapshot.project_id!r}",
                        code="workspace_conflict",
                    )

    def _ensure_created(self, snapshot: Stage3RunSnapshot) -> None:
        ensure_dir(self.root)
        if not self.marker_path.is_file():
            marker: dict[str, Any] = {
                "schema_version": REVIEW_SCHEMA_VERSION,
                "owner": REVIEW_MARKER_OWNER,
                "production_id": snapshot.project_id,
                "created_at": _utc_now(),
            }
            atomic_write_json(self.marker_path, marker)
        for directory in (
            self.root / "sheet-cache" / "entries",
            self.root / "page-cache" / "entries",
            self.root / "page-cache" / "locks",
            self.root / "page-cache" / "tmp",
            self.reports_dir,
            self.tmp_dir,
        ):
            ensure_dir(directory)

    def report_dir(self, run_id: str, invocation_id: str) -> Path:
        if not run_id or Path(run_id).name != run_id:
            raise ReviewWorkspaceError(f"invalid run id for report path: {run_id!r}")
        return self.reports_dir / f"{run_id}-{invocation_id}"

    def make_temp_dir(self, prefix: str) -> Path:
        if not self.create:
            raise ReviewWorkspaceError("review workspace is read-only", code="workspace_read_only")
        ensure_dir(self.tmp_dir)
        return Path(tempfile.mkdtemp(prefix=prefix + "-", dir=self.tmp_dir))

    def discard_temp_dir(self, path: Path) -> None:
        candidate = Path(path).resolve()
        if not candidate.is_relative_to(self.tmp_dir.resolve()):
            return
        shutil.rmtree(candidate, ignore_errors=True)

    def fallback_sheet_dir(self, invocation_id: str) -> Path:
        ensure_dir(self.root / "sheet-cache" / "fallback")
        return self.root / "sheet-cache" / "fallback" / invocation_id

    def fallback_page_dir(self, invocation_id: str) -> Path:
        ensure_dir(self.root / "page-cache" / "fallback")
        return self.root / "page-cache" / "fallback" / invocation_id

    def new_invocation_id(self) -> str:
        timestamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%S")
        return f"{timestamp}-{uuid.uuid4().hex[:8]}"


@contextmanager
def _workspace_init_lock(root: Path) -> Iterator[None]:
    lock_path = root.parent / f".{root.name}.review-init.lock"
    with lock_path.open("a+", encoding="utf-8") as handle:
        fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(handle.fileno(), fcntl.LOCK_UN)


def _read_marker(path: Path) -> dict[str, Any]:
    import json

    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ReviewWorkspaceError(
            f"review marker is unreadable: {path}: {exc}",
            code="workspace_conflict",
        ) from exc
    if not isinstance(raw, dict):
        raise ReviewWorkspaceError(
            f"review marker must be a JSON object: {path}",
            code="workspace_conflict",
        )
    return raw
