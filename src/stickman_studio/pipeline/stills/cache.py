"""Content-addressed, toolchain-aware still cache with Stage 1 manifests."""

from __future__ import annotations

import json
import os
import shutil
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, ensure_dir
from ..cache_locks import cache_access_lock
from ..manifest import (
    ExecutionManifest,
    ManifestError,
    canonical_sha256,
    fingerprint_file,
    load_manifest,
    validate_manifest,
    write_manifest,
)
from .identity import (
    MODE_SHOT_LOCAL,
    STILL_CACHE_IDENTITY_VERSION,
    STILL_IDENTITY_NAMESPACE,
    build_still_identity,
    still_cache_key_for_identity,
)
from .models import (
    STILLS_SCHEMA_VERSION,
    StillJob,
    StillsConfig,
    StillsPlan,
    ToolchainFingerprint,
    job_to_dict,
)
from .planner import output_extension
from .renderer import ImageInspection, ImageValidationError, validate_still_image
from .workspace import (
    CACHE_MARKER_FILENAME,
    CACHE_MARKER_OWNER,
    resolve_cache_dir,
    write_owned_cache_marker,
)

CACHE_NAMESPACE = STILL_IDENTITY_NAMESPACE
CACHE_IDENTITY_VERSION = STILL_CACHE_IDENTITY_VERSION


@dataclass(frozen=True)
class CacheLookupResult:
    hit: bool
    key: str
    reason: str
    artifact_path: Path | None = None
    sha256: str | None = None
    size_bytes: int | None = None
    inspection: ImageInspection | None = None
    lookup_ms: float = 0.0
    verification_ms: float = 0.0
    bytes_read: int = 0
    bytes_reused: int = 0
    invalidation_reasons: tuple[str, ...] = ()


@dataclass(frozen=True)
class CacheStoreResult:
    stored: bool
    key: str
    reason: str | None = None
    error: str | None = None
    store_ms: float = 0.0
    bytes_written: int = 0


def _dependency_identity(toolchain: ToolchainFingerprint) -> dict[str, Any] | None:
    if toolchain.dependencies is None:
        return None
    return toolchain.dependencies.to_dict()


def compute_cache_key(
    job: StillJob, plan: StillsPlan, toolchain: ToolchainFingerprint
) -> str:
    identity = build_still_identity(plan, job, toolchain)
    return still_cache_key_for_identity(identity)


def _cache_request_payload(
    cache_key: str,
    job: StillJob,
    plan: StillsPlan,
    toolchain: ToolchainFingerprint,
) -> dict[str, Any]:
    identity = build_still_identity(plan, job, toolchain)
    job_payload = job_to_dict(job)
    if identity.mode == MODE_SHOT_LOCAL:
        job_payload.pop("frame", None)
        job_payload.pop("shot_index", None)
        job_payload.pop("relative_output", None)
    return {
        "schema_version": STILLS_SCHEMA_VERSION,
        "cache_identity_version": CACHE_IDENTITY_VERSION,
        "namespace": CACHE_NAMESPACE,
        "cache_key": cache_key,
        "job": job_payload,
        "production_id": plan.production_id,
        "composition": plan.composition,
        "identity": identity.payload,
        "still_identity_sha256": identity.still_identity_sha256,
        "shot_identity_sha256": identity.shot_identity_sha256,
        "dependency_identity_sha256": identity.dependency_identity_sha256,
        "identity_mode": identity.mode,
        "dependencies": _dependency_identity(toolchain),
        "toolchain": toolchain.to_dict(),
    }


class StillsCache:
    """Cache entries are built in private staging dirs and published with manifests last."""

    def __init__(
        self,
        config: StillsConfig,
        toolchain: ToolchainFingerprint,
        *,
        project_root: Path | None = None,
    ) -> None:
        self.config = config
        self.toolchain = toolchain
        dependencies = toolchain.dependencies
        dependency_error: str | None = None
        if dependencies is None:
            dependency_error = "still dependency fingerprint is missing"
        elif not dependencies.dependency_complete:
            details = ", ".join(dependencies.missing_dependencies)
            dependency_error = (
                "still dependency fingerprint is incomplete"
                + (f": {details}" if details else "")
            )
        self.enabled = toolchain.cache_eligible and dependency_error is None
        if self.enabled:
            self.disabled_reason = None
        elif not toolchain.cache_eligible:
            self.disabled_reason = (
                toolchain.cache_disabled_reason or "toolchain fingerprint is incomplete"
            )
        else:
            self.disabled_reason = dependency_error or "still dependency fingerprint is incomplete"
        self.cache_dir: Path | None = None
        if self.enabled:
            self.cache_dir = resolve_cache_dir(config, project_root=project_root)
            write_owned_cache_marker(self.cache_dir)

    def _entry_dir(self, key: str) -> Path:
        if self.cache_dir is None:
            raise RuntimeError("cache directory is unavailable")
        return self.cache_dir / "entries" / key[:2] / key

    def _marker_ok(self) -> bool:
        if self.cache_dir is None:
            return False
        try:
            raw = json.loads(
                (self.cache_dir / CACHE_MARKER_FILENAME).read_text(encoding="utf-8")
            )
        except (OSError, json.JSONDecodeError):
            return False
        return isinstance(raw, dict) and raw.get("owner") == CACHE_MARKER_OWNER

    def lookup(
        self, job: StillJob, plan: StillsPlan
    ) -> CacheLookupResult:
        started = time.monotonic()
        key = compute_cache_key(job, plan, self.toolchain)
        if not self.enabled:
            return CacheLookupResult(
                hit=False,
                key=key,
                reason=f"cache disabled: {self.disabled_reason}",
                lookup_ms=round((time.monotonic() - started) * 1000.0, 3),
            )
        if self.cache_dir is None or not self._marker_ok():
            return CacheLookupResult(
                hit=False,
                key=key,
                reason="cache marker is missing",
                lookup_ms=round((time.monotonic() - started) * 1000.0, 3),
            )
        with cache_access_lock(self.cache_dir, shared=True):
            entry_dir = self._entry_dir(key)
            lookup_ms = round((time.monotonic() - started) * 1000.0, 3)
            if not entry_dir.is_dir():
                return CacheLookupResult(
                    hit=False,
                    key=key,
                    reason="cache entry is missing",
                    lookup_ms=lookup_ms,
                )
            try:
                return self._validate_entry(
                    entry_dir, key, job, plan, lookup_ms=lookup_ms
                )
            except (
                OSError,
                ValueError,
                KeyError,
                ManifestError,
                ImageValidationError,
                json.JSONDecodeError,
            ) as exc:
                return CacheLookupResult(
                    hit=False,
                    key=key,
                    reason=f"cache entry is invalid and was left untouched: {exc}",
                    lookup_ms=lookup_ms,
                )

    def _validate_entry(
        self,
        entry_dir: Path,
        key: str,
        job: StillJob,
        plan: StillsPlan,
        *,
        lookup_ms: float = 0.0,
    ) -> CacheLookupResult:
        verification_started = time.monotonic()
        bytes_read = 0
        manifest_path = entry_dir / "manifest.json"
        if not manifest_path.is_file():
            raise ValueError("entry manifest.json is missing")
        bytes_read += manifest_path.stat().st_size
        manifest = load_manifest(manifest_path)
        validation = validate_manifest(manifest, artifact_root=entry_dir)
        if not validation.ok:
            summary = "; ".join(
                f"{issue.code}:{issue.path}" for issue in validation.issues
            )
            raise ValueError(f"manifest validation failed: {summary}")
        identity = build_still_identity(plan, job, self.toolchain)
        metadata = manifest.metadata
        dependency_sha = (
            canonical_sha256(self.toolchain.dependencies.to_dict())
            if self.toolchain.dependencies is not None
            else None
        )
        if (
            metadata.get("cache_namespace") != CACHE_NAMESPACE
            or metadata.get("cache_identity_version") != CACHE_IDENTITY_VERSION
            or metadata.get("cache_key") != key
            or metadata.get("job_id") != job.job_id
            or metadata.get("dependency_fingerprint_sha256") != dependency_sha
            or metadata.get("still_identity_sha256") != identity.still_identity_sha256
            or metadata.get("shot_identity_sha256") != identity.shot_identity_sha256
            or metadata.get("dependency_identity_sha256")
            != identity.dependency_identity_sha256
            or metadata.get("identity_mode") != identity.mode
            or manifest.project_id != plan.production_id
            or manifest.project_sha256 != identity.still_identity_sha256
        ):
            raise ValueError("entry metadata does not match the requested cache key")

        artifact_name = f"artifact.{output_extension(job.image_format)}"
        artifact_path = entry_dir / artifact_name
        request_payload = _cache_request_payload(key, job, plan, self.toolchain)
        request_sha = canonical_sha256(request_payload)
        if metadata.get("cache_request_sha256") != request_sha:
            raise ValueError("entry request digest does not match current inputs")
        if len(manifest.inputs) != 1 or manifest.inputs[0].path != "request.json":
            raise ValueError("entry manifest inputs are not the expected request.json")
        if (
            len(manifest.outputs) != 1
            or manifest.outputs[0].path != artifact_name
        ):
            raise ValueError("entry manifest outputs are not the expected artifact")
        recorded_output = manifest.outputs[0]
        current_output = fingerprint_file(artifact_path, root=entry_dir)
        if not recorded_output.matches(current_output):
            raise ValueError("entry artifact does not match manifest output fingerprint")
        request_path = entry_dir / "request.json"
        if not request_path.is_file():
            raise ValueError("entry request.json is missing")
        bytes_read += request_path.stat().st_size
        try:
            raw_request = json.loads(request_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise ValueError(f"entry request.json is unreadable: {exc}") from exc
        if raw_request != request_payload:
            raise ValueError("entry request.json does not match current inputs")
        inspection = validate_still_image(
            artifact_path,
            expected_format=job.image_format,
            expected_width=job.expected_width,
            expected_height=job.expected_height,
        )
        return CacheLookupResult(
            hit=True,
            key=key,
            reason="cache hit",
            artifact_path=artifact_path,
            sha256=current_output.sha256,
            size_bytes=current_output.size_bytes,
            inspection=inspection,
            lookup_ms=lookup_ms,
            verification_ms=round((time.monotonic() - verification_started) * 1000.0, 3),
            bytes_read=bytes_read,
            bytes_reused=current_output.size_bytes,
        )

    def store(
        self,
        job: StillJob,
        plan: StillsPlan,
        source_artifact: Path,
    ) -> CacheStoreResult:
        started = time.monotonic()
        key = compute_cache_key(job, plan, self.toolchain)
        if not self.enabled:
            return CacheStoreResult(
                stored=False,
                key=key,
                reason=f"cache disabled: {self.disabled_reason}",
                store_ms=round((time.monotonic() - started) * 1000.0, 3),
            )
        if self.cache_dir is None:
            return CacheStoreResult(
                stored=False,
                key=key,
                reason="cache directory is unavailable",
                store_ms=round((time.monotonic() - started) * 1000.0, 3),
            )
        with cache_access_lock(self.cache_dir, shared=True):
            entry_dir = self._entry_dir(key)
            if entry_dir.exists():
                return CacheStoreResult(
                    stored=False,
                    key=key,
                    reason="cache entry already exists and was left untouched",
                    store_ms=round((time.monotonic() - started) * 1000.0, 3),
                )
            try:
                validate_still_image(
                    source_artifact,
                    expected_format=job.image_format,
                    expected_width=job.expected_width,
                    expected_height=job.expected_height,
                )
            except ImageValidationError as exc:
                return CacheStoreResult(
                    stored=False,
                    key=key,
                    reason="refusing to cache invalid artifact",
                    error=str(exc),
                    store_ms=round((time.monotonic() - started) * 1000.0, 3),
                )

            ensure_dir(self.cache_dir)
            tmp_root = self.cache_dir / "tmp"
            ensure_dir(tmp_root)
            stage_dir = Path(tempfile.mkdtemp(prefix=f"{key[:16]}-", dir=tmp_root))
            try:
                artifact_name = f"artifact.{output_extension(job.image_format)}"
                artifact_path = stage_dir / artifact_name
                shutil.copyfile(source_artifact, artifact_path)
                validate_still_image(
                    artifact_path,
                    expected_format=job.image_format,
                    expected_width=job.expected_width,
                    expected_height=job.expected_height,
                )
                identity = build_still_identity(plan, job, self.toolchain)
                request_payload = _cache_request_payload(key, job, plan, self.toolchain)
                request_path = stage_dir / "request.json"
                atomic_write_json(request_path, request_payload)
                manifest = ExecutionManifest(
                    run_id=f"cache-{key[:24]}",
                    project_id=plan.production_id,
                    project_sha256=identity.still_identity_sha256,
                    inputs=(fingerprint_file(request_path, root=stage_dir),),
                    outputs=(fingerprint_file(artifact_path, root=stage_dir),),
                    metadata={
                        "cache_namespace": CACHE_NAMESPACE,
                        "cache_identity_version": CACHE_IDENTITY_VERSION,
                        "cache_key": key,
                        "cache_request_sha256": canonical_sha256(request_payload),
                        "dependency_fingerprint_sha256": (
                            canonical_sha256(self.toolchain.dependencies.to_dict())
                            if self.toolchain.dependencies is not None
                            else None
                        ),
                        "still_identity_sha256": identity.still_identity_sha256,
                        "shot_identity_sha256": identity.shot_identity_sha256,
                        "dependency_identity_sha256": identity.dependency_identity_sha256,
                        "identity_mode": identity.mode,
                        "job_id": job.job_id,
                        "image_format": job.image_format,
                        "expected_width": job.expected_width,
                        "expected_height": job.expected_height,
                        "artifact_filename": artifact_name,
                        "toolchain_schema_version": self.toolchain.schema_version,
                    },
                )
                validation = validate_manifest(manifest, artifact_root=stage_dir)
                if not validation.ok:
                    raise ManifestError("staged cache manifest failed validation")
                write_manifest(manifest, stage_dir / "manifest.json")

                ensure_dir(entry_dir.parent)
                try:
                    os.rename(stage_dir, entry_dir)
                except OSError:
                    if entry_dir.exists():
                        return CacheStoreResult(
                            stored=False,
                            key=key,
                            reason="cache entry was published concurrently and left untouched",
                            store_ms=round((time.monotonic() - started) * 1000.0, 3),
                        )
                    raise
                bytes_written = sum(
                    item.stat().st_size for item in entry_dir.iterdir() if item.is_file()
                )
                return CacheStoreResult(
                    stored=True,
                    key=key,
                    reason="stored",
                    store_ms=round((time.monotonic() - started) * 1000.0, 3),
                    bytes_written=bytes_written,
                )
            except (OSError, ManifestError, ImageValidationError) as exc:
                return CacheStoreResult(
                    stored=False,
                    key=key,
                    error=str(exc),
                    store_ms=round((time.monotonic() - started) * 1000.0, 3),
                )
            finally:
                if stage_dir.exists():
                    shutil.rmtree(stage_dir, ignore_errors=True)
