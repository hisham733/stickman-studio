"""Owned run workspace layout, snapshots, receipts, and no-clobber publishing."""

from __future__ import annotations

import errno
import hashlib
import json
import os
import shutil
import tempfile
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, ensure_dir, sha256_file
from .models import (
    STILLS_SCHEMA_VERSION,
    BatchStillsRequest,
    StillJob,
    StillsConfig,
    StillsPlan,
    ToolchainFingerprint,
    plan_from_dict,
    plan_to_dict,
    selection_to_dict,
)
from .planner import PreparedProduction, safe_slug

RUN_MARKER_FILENAME = ".stickman-stills-run.json"
RUN_MARKER_OWNER = "stickman-studio:stills"
CACHE_MARKER_FILENAME = ".stickman-stills-cache.json"
CACHE_MARKER_OWNER = "stickman-studio:stills-cache"

_RUN_SUBDIRS = ("inputs", "stills", "receipts", "state", "reports", "tmp")


class WorkspaceError(RuntimeError):
    """Base error for workspace ownership, resume, and output conflicts."""

    code = "workspace_error"

    def __init__(self, message: str, *, code: str | None = None) -> None:
        super().__init__(message)
        if code is not None:
            self.code = code


class ProtectedPathError(WorkspaceError):
    code = "protected_path"


class WorkspaceConflictError(WorkspaceError):
    code = "workspace_conflict"


class StaleInputError(WorkspaceError):
    code = "stale_input"


class StaleToolchainError(WorkspaceError):
    code = "stale_toolchain"


class OutputConflictError(WorkspaceError):
    code = "output_conflict"


@dataclass(frozen=True)
class Publication:
    path: Path
    adopted_existing: bool
    sha256: str
    size_bytes: int


def default_protected_roots(project_root: Path | None = None) -> tuple[Path, ...]:
    root = (project_root or Path.cwd()).resolve()
    return tuple(
        (root / relative).resolve()
        for relative in (
            "projects",
            "out",
            "reports",
            "remotion_public",
            "remotion-entry/src",
        )
    )


def all_protected_roots(
    config: StillsConfig, *, project_root: Path | None = None
) -> tuple[Path, ...]:
    roots = list(default_protected_roots(project_root))
    roots.extend(Path(item).expanduser().resolve() for item in config.protected_roots)
    unique: list[Path] = []
    for root in roots:
        if root not in unique:
            unique.append(root)
    return tuple(unique)


def ensure_not_protected(
    path: Path,
    config: StillsConfig,
    *,
    label: str = "path",
    project_root: Path | None = None,
) -> Path:
    resolved = Path(path).expanduser().resolve()
    for protected in all_protected_roots(config, project_root=project_root):
        if resolved == protected or resolved.is_relative_to(protected):
            raise ProtectedPathError(
                f"{label} {resolved} is inside protected root {protected}"
            )
    return resolved


def default_stills_state_root() -> Path:
    return (Path.cwd() / ".cache" / "stickman-studio").resolve()


def resolve_run_dir(
    config: StillsConfig,
    request: BatchStillsRequest,
    plan: StillsPlan,
    *,
    project_root: Path | None = None,
) -> Path:
    if request.run_dir is not None:
        candidate = ensure_not_protected(
            Path(request.run_dir), config, label="run_dir", project_root=project_root
        )
        return candidate
    runs_root = (
        Path(config.runs_root).expanduser().resolve()
        if config.runs_root is not None
        else (Path(project_root).resolve() if project_root is not None else Path.cwd().resolve())
        / ".cache"
        / "stickman-studio"
        / "stills-runs"
    )
    runs_root = ensure_not_protected(
        runs_root, config, label="runs_root", project_root=project_root
    )
    timestamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%S")
    slug = safe_slug(plan.production_id, "production")
    return runs_root / f"{slug}-{timestamp}-{uuid.uuid4().hex[:8]}"


def resolve_cache_dir(
    config: StillsConfig, *, project_root: Path | None = None
) -> Path:
    candidate = (
        Path(config.cache_dir).expanduser()
        if config.cache_dir is not None
        else default_stills_state_root() / "stills-cache"
    )
    return ensure_not_protected(
        candidate, config, label="cache_dir", project_root=project_root
    )


def atomic_write_bytes(path: Path, data: bytes) -> None:
    ensure_dir(path.parent)
    fd, tmp_name = tempfile.mkstemp(
        prefix=path.name + ".", suffix=".tmp", dir=path.parent
    )
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
        os.replace(tmp_name, path)
    except BaseException:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def _read_json_object(path: Path, *, label: str) -> dict[str, Any]:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise WorkspaceConflictError(
            f"{label} is missing or unreadable: {path}: {exc}"
        ) from exc
    if not isinstance(raw, dict):
        raise WorkspaceConflictError(f"{label} must be a JSON object: {path}")
    return raw


def _publish_exclusive(source: Path, destination: Path) -> tuple[bool, str, int]:
    ensure_dir(destination.parent)
    if destination.exists() or destination.is_symlink():
        if not destination.is_file() or destination.is_symlink():
            raise OutputConflictError(
                f"existing output path is not a regular file: {destination}",
                code="output_conflict",
            )
        existing_sha = sha256_file(destination)
        source_sha = sha256_file(source)
        if existing_sha != source_sha:
            raise OutputConflictError(
                f"output already exists with different content; left untouched: {destination}",
                code="output_conflict",
            )
        return True, existing_sha, destination.stat().st_size

    source_sha = sha256_file(source)
    source_size = source.stat().st_size
    try:
        os.link(source, destination)
        return False, source_sha, source_size
    except FileExistsError as exc:
        if not destination.is_file():
            raise OutputConflictError(
                f"output path appeared as a non-file; left untouched: {destination}",
                code="output_conflict",
            ) from exc
        existing_sha = sha256_file(destination)
        if existing_sha != source_sha:
            raise OutputConflictError(
                f"output already exists with different content; left untouched: {destination}",
                code="output_conflict",
            ) from exc
        return True, existing_sha, destination.stat().st_size
    except OSError as exc:
        if exc.errno not in {errno.EXDEV, errno.EPERM, errno.EACCES, errno.ENOTSUP}:
            raise

    fd: int | None = None
    try:
        fd = os.open(destination, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
        with os.fdopen(fd, "wb") as destination_handle:
            fd = None
            with source.open("rb") as source_handle:
                shutil.copyfileobj(source_handle, destination_handle)
    except FileExistsError:
        if fd is not None:
            os.close(fd)
        existing_sha = sha256_file(destination)
        if existing_sha != source_sha:
            raise OutputConflictError(
                f"output already exists with different content; left untouched: {destination}",
                code="output_conflict",
            ) from None
        return True, existing_sha, destination.stat().st_size
    except BaseException:
        if fd is not None:
            os.close(fd)
        try:
            destination.unlink()
        except OSError:
            pass
        raise
    return False, source_sha, source_size


class RunWorkspace:
    """A single owned run directory, safe to resume after partial failures."""

    def __init__(
        self,
        run_dir: Path,
        *,
        run_id: str,
        plan: StillsPlan,
        resumed: bool,
    ) -> None:
        self.run_dir = run_dir
        self.run_id = run_id
        self.plan = plan
        self.resumed = resumed
        self.marker_path = run_dir / RUN_MARKER_FILENAME
        self.request_path = run_dir / "request.json"
        self.plan_path = run_dir / "plan.json"
        self.toolchain_path = run_dir / "inputs" / "toolchain.json"
        self.snapshot_path = run_dir / "inputs" / "production.json"
        self.props_path = run_dir / "inputs" / "props.json"
        self.inputs_dir = run_dir / "inputs"
        self.stills_dir = run_dir / "stills"
        self.receipts_dir = run_dir / "receipts"
        self.state_dir = run_dir / "state"
        self.state_path = self.state_dir / "stills-state.json"
        self.reports_dir = run_dir / "reports"
        self.tmp_dir = run_dir / "tmp"
        self.manifest_path = run_dir / "manifest.json"
        self.report_json_path = self.reports_dir / "stills-report.json"
        self.report_markdown_path = self.reports_dir / "stills-report.md"

    @classmethod
    def open(
        cls,
        config: StillsConfig,
        request: BatchStillsRequest,
        prepared: PreparedProduction,
        toolchain: ToolchainFingerprint,
        *,
        production_source: Path,
        project_root: Path | None = None,
    ) -> RunWorkspace:
        plan = prepared.plan
        run_dir = resolve_run_dir(config, request, plan, project_root=project_root)
        ensure_not_protected(run_dir, config, label="run_dir", project_root=project_root)
        marker_path = run_dir / RUN_MARKER_FILENAME
        run_id = run_dir.name
        resumed = False

        if run_dir.exists() and not run_dir.is_dir():
            raise WorkspaceConflictError(f"run_dir exists and is not a directory: {run_dir}")
        if run_dir.is_dir():
            entries = list(run_dir.iterdir())
            if entries and not marker_path.is_file():
                raise WorkspaceConflictError(
                    f"refusing unmarked non-empty workspace: {run_dir}"
                )
            if marker_path.is_file():
                marker = _read_json_object(marker_path, label="run marker")
                if (
                    marker.get("owner") != RUN_MARKER_OWNER
                    or marker.get("schema_version") != STILLS_SCHEMA_VERSION
                    or marker.get("run_id") != run_id
                ):
                    raise WorkspaceConflictError(
                        f"run marker does not identify this run: {marker_path}"
                    )
                if (
                    marker.get("production_id") != plan.production_id
                    or marker.get("production_sha256") != plan.production_sha256
                ):
                    raise StaleInputError(
                        "run directory belongs to a different production or production "
                        f"content: {run_dir}",
                        code="stale_input",
                    )
                if (
                    marker.get("composition") != plan.composition
                    or marker.get("image_format") != plan.image_format
                ):
                    raise StaleInputError(
                        "run directory was created for a different composition or image "
                        f"format: {run_dir}",
                        code="stale_input",
                    )
                resumed = True
            elif entries:
                raise WorkspaceConflictError(
                    f"refusing unmarked non-empty workspace: {run_dir}"
                )

        workspace = cls(run_dir, run_id=run_id, plan=plan, resumed=resumed)
        if not resumed:
            workspace._initialize_new(
                request=request,
                prepared=prepared,
                toolchain=toolchain,
                production_source=Path(production_source).resolve(),
            )
        else:
            workspace._validate_resume(
                request=request,
                prepared=prepared,
                toolchain=toolchain,
                production_source=Path(production_source).resolve(),
            )
        workspace._ensure_layout_dirs()
        workspace._write_props(prepared.payload)
        return workspace

    def _snapshot_payload(self, request: BatchStillsRequest) -> dict[str, Any]:
        return {
            "schema_version": STILLS_SCHEMA_VERSION,
            "production_path": str(Path(request.production_path).resolve()),
            "selection": selection_to_dict(request.selection),
            "composition": request.composition,
            "image_format": request.image_format,
            "run_dir": str(self.run_dir),
        }

    def _initialize_new(
        self,
        *,
        request: BatchStillsRequest,
        prepared: PreparedProduction,
        toolchain: ToolchainFingerprint,
        production_source: Path,
    ) -> None:
        ensure_dir(self.run_dir)
        marker = {
            "schema_version": STILLS_SCHEMA_VERSION,
            "owner": RUN_MARKER_OWNER,
            "run_id": self.run_id,
            "production_id": self.plan.production_id,
            "production_sha256": self.plan.production_sha256,
            "composition": self.plan.composition,
            "image_format": self.plan.image_format,
            "created_at": datetime.now(UTC).isoformat(timespec="milliseconds"),
        }
        atomic_write_json(self.marker_path, marker)
        self._ensure_layout_dirs()

        try:
            source_bytes = production_source.read_bytes()
        except OSError as exc:
            raise StaleInputError(
                f"unable to read production source for snapshot: {exc}",
                code="stale_input",
            ) from exc
        source_sha = hashlib.sha256(source_bytes).hexdigest()
        if (
            source_sha != self.plan.source_file_sha256
            or len(source_bytes) != self.plan.source_file_size
        ):
            raise StaleInputError(
                "production source changed while preparing the run workspace",
                code="stale_input",
            )
        atomic_write_bytes(self.snapshot_path, source_bytes)
        atomic_write_json(self.toolchain_path, toolchain.to_dict())
        atomic_write_json(self.request_path, self._snapshot_payload(request))
        atomic_write_json(self.plan_path, plan_to_dict(self.plan))

    def _validate_resume(
        self,
        *,
        request: BatchStillsRequest,
        prepared: PreparedProduction,
        toolchain: ToolchainFingerprint,
        production_source: Path,
    ) -> None:
        existing_request = _read_json_object(self.request_path, label="request snapshot")
        if existing_request != self._snapshot_payload(request):
            raise StaleInputError(
                "resume request does not match the run's recorded request",
                code="stale_input",
            )
        existing_plan_raw = _read_json_object(self.plan_path, label="plan snapshot")
        try:
            existing_plan = plan_from_dict(existing_plan_raw)
        except (KeyError, TypeError, ValueError) as exc:
            raise StaleInputError(
                f"recorded plan snapshot is invalid: {exc}", code="stale_input"
            ) from exc
        if plan_to_dict(existing_plan) != plan_to_dict(prepared.plan):
            raise StaleInputError(
                "resume plan differs from the run's recorded plan",
                code="stale_input",
            )
        existing_toolchain = _read_json_object(
            self.toolchain_path, label="toolchain snapshot"
        )
        if existing_toolchain != toolchain.to_dict():
            raise StaleToolchainError(
                "current toolchain fingerprint differs from the run's recorded toolchain",
                code="stale_toolchain",
            )
        if not self.snapshot_path.is_file():
            raise StaleInputError(
                "production snapshot is missing from the run workspace",
                code="stale_input",
            )
        snapshot_sha = sha256_file(self.snapshot_path)
        if (
            snapshot_sha != self.plan.source_file_sha256
            or self.snapshot_path.stat().st_size != self.plan.source_file_size
        ):
            raise StaleInputError(
                "production snapshot was modified since it was recorded",
                code="stale_input",
            )
        if not production_source.is_file():
            raise StaleInputError(
                f"production source is missing: {production_source}",
                code="stale_input",
            )
        try:
            current_source = production_source.read_bytes()
        except OSError as exc:
            raise StaleInputError(
                f"unable to re-read production source: {exc}", code="stale_input"
            ) from exc
        if (
            hashlib.sha256(current_source).hexdigest() != self.plan.source_file_sha256
            or len(current_source) != self.plan.source_file_size
        ):
            raise StaleInputError(
                "production source changed since this run was created; start a new run",
                code="stale_input",
            )
        if self.manifest_path.is_file():
            from ..manifest import ManifestError, load_manifest, validate_manifest

            try:
                manifest = load_manifest(self.manifest_path)
                validation = validate_manifest(manifest, artifact_root=self.run_dir)
            except (ManifestError, OSError) as exc:
                raise StaleInputError(
                    f"existing manifest is unreadable: {exc}", code="stale_input"
                ) from exc
            if not validation.ok:
                summary = "; ".join(
                    f"{issue.code}:{issue.path}" for issue in validation.issues
                )
                raise StaleInputError(
                    f"existing manifest validation failed: {summary}",
                    code="stale_input",
                )
            if manifest.project_sha256 != self.plan.production_sha256:
                raise StaleInputError(
                    "existing manifest belongs to different production content",
                    code="stale_input",
                )

    def _ensure_layout_dirs(self) -> None:
        for subdir in _RUN_SUBDIRS:
            ensure_dir(self.run_dir / subdir)

    def _write_props(self, payload: dict[str, Any]) -> None:
        atomic_write_json(self.props_path, {"production": payload})

    def output_path(self, job: StillJob) -> Path:
        candidate = (self.run_dir / job.relative_output).resolve()
        stills_root = self.stills_dir.resolve()
        if not candidate.is_relative_to(stills_root) or candidate == stills_root:
            raise WorkspaceError(
                f"job output path escapes the run stills directory: {job.relative_output}",
                code="invalid_output_path",
            )
        return candidate

    def output_relative(self, job: StillJob) -> str:
        destination = self.output_path(job)
        return destination.relative_to(self.run_dir.resolve()).as_posix()

    def receipt_path(self, job_id: str) -> Path:
        if not job_id or Path(job_id).name != job_id or job_id in {".", ".."}:
            raise WorkspaceError(f"invalid job id for receipt: {job_id!r}")
        return self.receipts_dir / f"{job_id}.json"

    def write_receipt(self, job_id: str, payload: dict[str, Any]) -> None:
        atomic_write_json(self.receipt_path(job_id), payload)

    def read_receipt(self, job_id: str) -> dict[str, Any] | None:
        path = self.receipt_path(job_id)
        if not path.is_file():
            return None
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return None
        return raw if isinstance(raw, dict) else None

    def write_state(self, payload: dict[str, Any]) -> None:
        atomic_write_json(self.state_path, payload)

    def cleanup_tmp(self) -> None:
        if not self.tmp_dir.is_dir():
            return
        for entry in list(self.tmp_dir.iterdir()):
            try:
                if entry.is_dir() and not entry.is_symlink():
                    shutil.rmtree(entry)
                else:
                    entry.unlink()
            except OSError:
                continue

    def make_temp_path(self, job: StillJob) -> Path:
        extension = Path(job.relative_output).suffix or ".png"
        return self.tmp_dir / f"{job.job_id}-{uuid.uuid4().hex}{extension}"

    def discard_temp(self, path: Path) -> None:
        candidate = path.resolve()
        if not candidate.is_relative_to(self.tmp_dir.resolve()):
            return
        try:
            candidate.unlink()
        except OSError:
            pass

    def publish(
        self,
        job: StillJob,
        source: Path,
        *,
        expected_sha256: str | None = None,
    ) -> Publication:
        destination = self.output_path(job)
        adopted, digest, size = _publish_exclusive(source, destination)
        if expected_sha256 is not None and digest != expected_sha256:
            raise OutputConflictError(
                f"published output hash mismatch for job {job.job_id}",
                code="output_conflict",
            )
        return Publication(
            path=destination,
            adopted_existing=adopted,
            sha256=digest,
            size_bytes=size,
        )

    def ensure_output_parent(self, job: StillJob) -> Path:
        destination = self.output_path(job)
        ensure_dir(destination.parent)
        return destination


def write_owned_cache_marker(cache_dir: Path) -> None:
    ensure_dir(cache_dir)
    marker_path = cache_dir / CACHE_MARKER_FILENAME
    if marker_path.is_file():
        marker = _read_json_object(marker_path, label="cache marker")
        if marker.get("owner") != CACHE_MARKER_OWNER:
            raise WorkspaceConflictError(
                f"cache directory marker has unexpected owner: {marker_path}"
            )
        return
    entries = list(cache_dir.iterdir())
    if entries:
        raise WorkspaceConflictError(
            f"refusing unmarked non-empty cache directory: {cache_dir}"
        )
    atomic_write_json(
        marker_path,
        {
            "schema_version": STILLS_SCHEMA_VERSION,
            "owner": CACHE_MARKER_OWNER,
            "namespace": "stickman-stills-v3",
        },
    )


