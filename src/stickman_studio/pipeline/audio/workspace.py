"""Owned workspace and cache layout for Stage 5 audio validation."""

from __future__ import annotations

import fcntl
import json
import shutil
import tempfile
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path

from ...utils.files import atomic_write_json, ensure_dir
from .errors import AudioWorkspaceError
from .models import AUDIO_SCHEMA_VERSION

AUDIO_MARKER_FILENAME = ".stickman-stills-audio.json"
AUDIO_MARKER_OWNER = "stickman-studio:audio"
DEFAULT_PROTECTED_RELATIVE = (
    "projects",
    "out",
    "reports",
    "remotion_public",
    "remotion-entry/src",
)


def resolve_audio_root(
    cache_dir: Path | None,
    *,
    project_root: Path | None,
    protected_roots: tuple[Path, ...],
) -> Path:
    root = (
        Path(cache_dir).expanduser().resolve()
        if cache_dir is not None
        else (
            (Path(project_root).expanduser().resolve() if project_root else Path.cwd().resolve())
            / ".cache"
            / "stickman-studio"
            / "audio"
        ).resolve()
    )
    project = (
        Path(project_root).expanduser().resolve()
        if project_root is not None
        else Path.cwd().resolve()
    )
    roots = [project / relative for relative in DEFAULT_PROTECTED_RELATIVE]
    roots.extend(Path(item).expanduser().resolve() for item in protected_roots)
    for protected in roots:
        protected = protected.resolve()
        if root == protected or root.is_relative_to(protected):
            raise AudioWorkspaceError(
                f"audio workspace {root} is inside protected root {protected}",
                code="protected_path",
            )
    return root


def ensure_report_dir_not_protected(
    report_dir: Path,
    *,
    project_root: Path | None,
    protected_roots: tuple[Path, ...],
) -> Path:
    resolved = Path(report_dir).expanduser().resolve()
    project = (
        Path(project_root).expanduser().resolve()
        if project_root is not None
        else Path.cwd().resolve()
    )
    roots = [project / relative for relative in DEFAULT_PROTECTED_RELATIVE]
    roots.extend(Path(item).expanduser().resolve() for item in protected_roots)
    for protected in roots:
        protected = protected.resolve()
        if resolved == protected or resolved.is_relative_to(protected):
            raise AudioWorkspaceError(
                f"report_dir {resolved} is inside protected root {protected}",
                code="protected_path",
            )
    return resolved


class AudioWorkspace:
    def __init__(self, root: Path, *, create: bool) -> None:
        self.root = root
        self.create = create
        self.marker_path = root / AUDIO_MARKER_FILENAME
        self.toolchain_path = root / "toolchain.json"
        self.validations_dir = root / "validations" / "entries"
        self.masters_dir = root / "masters" / "entries"
        self.reports_dir = root / "reports"
        self.tmp_dir = root / "tmp"

    @classmethod
    def open(
        cls,
        cache_dir: Path | None,
        *,
        project_root: Path | None,
        protected_roots: tuple[Path, ...],
        create: bool,
    ) -> AudioWorkspace:
        root = resolve_audio_root(
            cache_dir, project_root=project_root, protected_roots=protected_roots
        )
        if create:
            ensure_dir(root.parent)
            with _init_lock(root):
                cls._validate_existing(root)
                ensure_dir(root)
                marker = root / AUDIO_MARKER_FILENAME
                if not marker.is_file():
                    atomic_write_json(
                        marker,
                        {
                            "schema_version": AUDIO_SCHEMA_VERSION,
                            "owner": AUDIO_MARKER_OWNER,
                            "created_at": datetime.now(UTC).isoformat(timespec="milliseconds"),
                        },
                    )
                workspace = cls(root, create=True)
                for directory in (
                    workspace.validations_dir,
                    workspace.masters_dir,
                    workspace.reports_dir,
                    workspace.tmp_dir,
                ):
                    ensure_dir(directory)
                return workspace
        cls._validate_existing(root)
        return cls(root, create=False)

    @staticmethod
    def _validate_existing(root: Path) -> None:
        if root.exists() and not root.is_dir():
            raise AudioWorkspaceError(
                f"audio workspace is not a directory: {root}", code="workspace_conflict"
            )
        if not root.is_dir():
            return
        entries = list(root.iterdir())
        marker_path = root / AUDIO_MARKER_FILENAME
        if entries and not marker_path.is_file():
            raise AudioWorkspaceError(
                f"refusing unmarked non-empty audio workspace: {root}",
                code="workspace_conflict",
            )
        if marker_path.is_file():
            try:
                raw = json.loads(marker_path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError) as exc:
                raise AudioWorkspaceError(
                    f"audio workspace marker is unreadable: {exc}",
                    code="workspace_conflict",
                ) from exc
            if not isinstance(raw, dict) or (
                raw.get("owner") != AUDIO_MARKER_OWNER
                or raw.get("schema_version") != AUDIO_SCHEMA_VERSION
            ):
                raise AudioWorkspaceError(
                    f"audio workspace marker has unexpected owner/schema: {marker_path}",
                    code="workspace_conflict",
                )

    def validation_entry_dir(self, key: str) -> Path:
        return self.validations_dir / key[:2] / key

    def master_entry_dir(self, key: str) -> Path:
        return self.masters_dir / key[:2] / key

    def make_temp_dir(self, prefix: str) -> Path:
        if not self.create:
            raise AudioWorkspaceError("audio workspace is read-only", code="workspace_read_only")
        ensure_dir(self.tmp_dir)
        return Path(tempfile.mkdtemp(prefix=prefix + "-", dir=self.tmp_dir))

    def discard_temp_dir(self, path: Path) -> None:
        candidate = Path(path).resolve()
        if not candidate.is_relative_to(self.tmp_dir.resolve()):
            return
        shutil.rmtree(candidate, ignore_errors=True)

    def new_invocation_id(self) -> str:
        timestamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%S")
        return f"{timestamp}-{uuid.uuid4().hex[:8]}"


@contextmanager
def _init_lock(root: Path) -> Iterator[None]:
    lock_path = root.parent / f".{root.name}.audio-init.lock"
    with lock_path.open("a+", encoding="utf-8") as handle:
        fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
