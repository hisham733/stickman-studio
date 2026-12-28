"""Persistent content-addressed Stage 6 video-only output cache.

Entries live under ``.cache/stickman-studio/video/entries/<prefix>/<key>`` and
are published atomically from a private staging directory under the same
filesystem. Each entry holds the validated video-only MP4, the versioned video
output contract, an explicit artifact identity JSON, and a Stage 1 manifest.
"""

from __future__ import annotations

import fcntl
import json
import os
import re
import shutil
import tempfile
import time
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, ensure_dir
from ..audio.models import AudioToolConfig
from ..audio.probe import decoded_video_frame_fingerprint, probe_media_file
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
from .video_contract import (
    VIDEO_CACHE_IDENTITY_VERSION,
    VIDEO_CACHE_NAMESPACE,
    VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION,
    VideoOutputContract,
    validate_video_contract_compatibility,
    video_output_contract_key,
)

VIDEO_CACHE_MARKER_FILENAME = ".stickman-video-cache.json"
VIDEO_CACHE_MARKER_OWNER = "stickman-studio:video-cache"
VIDEO_CACHE_SCHEMA_VERSION = "1.0"
VIDEO_ARTIFACT_IDENTITY_NAMESPACE = "stickman-video-output-identity"
VIDEO_ARTIFACT_IDENTITY_SCHEMA_VERSION = "1.0"
_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
_ALLOWED_ENTRY_FILES = frozenset(
    {"manifest.json", "contract.json", "identity.json", "video-only.mp4"}
)


@dataclass(frozen=True)
class VideoArtifactEvidence:
    video_sha256: str
    video_size_bytes: int
    decoded_frame_fingerprint: str
    frame_count: int
    duration_seconds: float
    width: int
    height: int
    fps: float
    graphics_backend: dict[str, Any]
    toolchain: dict[str, Any]
    validation: dict[str, Any]
    provenance: dict[str, Any]

    def to_dict(self) -> dict[str, Any]:
        return {
            "video_sha256": self.video_sha256,
            "video_size_bytes": self.video_size_bytes,
            "decoded_frame_fingerprint": self.decoded_frame_fingerprint,
            "frame_count": self.frame_count,
            "duration_seconds": self.duration_seconds,
            "width": self.width,
            "height": self.height,
            "fps": self.fps,
            "graphics_backend": dict(self.graphics_backend),
            "toolchain": dict(self.toolchain),
            "validation": dict(self.validation),
            "provenance": dict(self.provenance),
        }


@dataclass(frozen=True)
class VideoCacheLookup:
    hit: bool
    key: str
    reason: str
    schema_version: str = VIDEO_CACHE_IDENTITY_VERSION
    entry: VideoCacheEntry | None = None
    metrics: dict[str, Any] | None = None
    invalidation_reasons: tuple[str, ...] = ()


@dataclass(frozen=True)
class VideoCacheEntry:
    key: str
    video_path: Path
    contract: dict[str, Any]
    artifact: VideoArtifactEvidence
    identity: dict[str, Any]
    manifest_path: Path


@dataclass(frozen=True)
class VideoCacheStoreResult:
    stored: bool
    key: str
    reason: str
    metrics: dict[str, Any] | None = None
    error: str | None = None


def default_video_cache_dir(project_root: Path | None = None) -> Path:
    root = Path(project_root).expanduser().resolve() if project_root else Path.cwd().resolve()
    return (root / ".cache" / "stickman-studio" / "video").resolve()


def build_artifact_identity_payload(
    contract: VideoOutputContract, evidence: VideoArtifactEvidence
) -> dict[str, Any]:
    return {
        "schema_version": VIDEO_ARTIFACT_IDENTITY_SCHEMA_VERSION,
        "namespace": VIDEO_ARTIFACT_IDENTITY_NAMESPACE,
        "video_output_contract_schema_version": VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION,
        "video_output_contract": contract.to_dict(),
        "video_contract_key": contract.key,
        **evidence.to_dict(),
    }


def _is_sha256(value: Any) -> bool:
    return isinstance(value, str) and bool(_SHA256_RE.fullmatch(value))


def _validate_evidence_shape(evidence: dict[str, Any]) -> str | None:
    required_strings = (
        "video_sha256",
        "decoded_frame_fingerprint",
    )
    for key in required_strings:
        if not _is_sha256(evidence.get(key)):
            return f"missing_or_invalid_{key}"
    size = evidence.get("video_size_bytes")
    if isinstance(size, bool) or not isinstance(size, int) or size <= 0:
        return "missing_or_invalid_video_size_bytes"
    frame_count = evidence.get("frame_count")
    if isinstance(frame_count, bool) or not isinstance(frame_count, int) or frame_count <= 0:
        return "missing_or_invalid_frame_count"
    for key in ("duration_seconds", "fps"):
        value = evidence.get(key)
        if isinstance(value, bool) or not isinstance(value, (int, float)) or float(value) <= 0:
            return f"missing_or_invalid_{key}"
    for key in ("width", "height"):
        value = evidence.get(key)
        if isinstance(value, bool) or not isinstance(value, int) or value <= 0:
            return f"missing_or_invalid_{key}"
    for key in ("graphics_backend", "toolchain", "validation", "provenance"):
        if not isinstance(evidence.get(key), dict) or not evidence.get(key):
            return f"missing_or_invalid_{key}"
    return None


def _validate_validation_gate(validation: dict[str, Any]) -> str | None:
    if not validation:
        return "missing_validation_evidence"
    if validation.get("ok") is not True:
        return "validation_not_passed"
    if validation.get("video_only_qa_ok") is not True:
        return "video_only_qa_not_passed"
    if validation.get("render_status", "completed") != "completed":
        return "render_not_completed"
    if validation.get("cancelled") is True:
        return "cancelled_render_not_cached"
    if validation.get("failed") is True:
        return "failed_render_not_cached"
    if validation.get("thermal_aborted") is True:
        return "thermal_aborted_render_not_cached"
    thermal_status = validation.get("thermal_status")
    if thermal_status in {"aborted", "failed", "cancelled"}:
        return "thermal_aborted_render_not_cached"
    return None


class VideoCache:
    """Ownership-marked persistent video-only store with per-key locking."""

    def __init__(
        self,
        cache_dir: Path | None,
        *,
        project_root: Path | None = None,
        enabled: bool = True,
        verify_decoded_frames: bool = True,
    ) -> None:
        self.cache_dir = (
            Path(cache_dir).expanduser().resolve()
            if cache_dir is not None
            else default_video_cache_dir(project_root)
        )
        self.enabled = enabled
        self.verify_decoded_frames = verify_decoded_frames

    def marker_status(self) -> tuple[bool, str]:
        """Return whether an owned, initialized cache marker is present."""
        return self._read_marker()

    def _marker_path(self) -> Path:
        return self.cache_dir / VIDEO_CACHE_MARKER_FILENAME

    def _entry_dir(self, key: str) -> Path:
        return self.cache_dir / "entries" / key[:2] / key

    def _read_marker(self) -> tuple[bool, str]:
        if not self.cache_dir.is_dir():
            return False, "marker_missing"
        marker = self._marker_path()
        if not marker.is_file():
            return False, "marker_missing"
        try:
            raw = json.loads(marker.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return False, "marker_invalid"
        if (
            not isinstance(raw, dict)
            or raw.get("owner") != VIDEO_CACHE_MARKER_OWNER
            or raw.get("namespace") != VIDEO_CACHE_NAMESPACE
            or raw.get("schema_version") != VIDEO_CACHE_SCHEMA_VERSION
        ):
            return False, "marker_invalid"
        return True, "ok"

    @contextmanager
    def _root_lock(self) -> Iterator[None]:
        ensure_dir(self.cache_dir)
        lock_path = self.cache_dir / ".cache.lock"
        handle = lock_path.open("a+", encoding="utf-8")
        try:
            fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
            yield
        finally:
            try:
                fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
            finally:
                handle.close()

    @contextmanager
    def _key_lock(self, key: str) -> Iterator[None]:
        locks_dir = self.cache_dir / "locks"
        ensure_dir(locks_dir)
        lock_path = locks_dir / f"{key}.lock"
        handle = lock_path.open("a+", encoding="utf-8")
        try:
            fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
            yield
        finally:
            try:
                fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
            finally:
                handle.close()

    def _ensure_marker(self) -> None:
        with self._root_lock():
            marker = self._marker_path()
            if marker.is_file():
                ok, reason = self._read_marker()
                if not ok:
                    raise ValueError(f"cache marker conflict: {reason}")
                return
            existing = [
                item.name
                for item in self.cache_dir.iterdir()
                if item.name != ".cache.lock"
            ]
            if existing:
                raise ValueError("refusing unmarked non-empty video cache directory")
            atomic_write_json(
                marker,
                {
                    "schema_version": VIDEO_CACHE_SCHEMA_VERSION,
                    "owner": VIDEO_CACHE_MARKER_OWNER,
                    "namespace": VIDEO_CACHE_NAMESPACE,
                    "identity_version": VIDEO_CACHE_IDENTITY_VERSION,
                },
            )

    def lookup(
        self,
        contract: VideoOutputContract,
        *,
        tools: AudioToolConfig | None = None,
        runner: Any = None,
    ) -> VideoCacheLookup:
        key = contract.key
        started = time.monotonic()
        metrics: dict[str, Any] = {
            "cache_hit": False,
            "reason": "miss",
            "schema_version": VIDEO_CACHE_IDENTITY_VERSION,
            "namespace": VIDEO_CACHE_NAMESPACE,
            "key": key,
            "lookup_ms": 0.0,
            "verification_ms": 0.0,
            "bytes_read": 0,
            "bytes_reused": 0,
            "decoded_fingerprint_verified": False,
            "measured": True,
        }
        if not self.enabled:
            metrics["reason"] = "disabled"
            metrics["lookup_ms"] = round((time.monotonic() - started) * 1000.0, 3)
            return VideoCacheLookup(
                hit=False, key=key, reason="cache disabled", metrics=metrics
            )
        if not contract.dependency_complete:
            metrics["reason"] = "dependency_incomplete"
            metrics["lookup_ms"] = round((time.monotonic() - started) * 1000.0, 3)
            return VideoCacheLookup(
                hit=False,
                key=key,
                reason="dependencies incomplete",
                metrics=metrics,
                invalidation_reasons=tuple(
                    f"missing_dependency:{item}" for item in contract.missing_dependencies
                ),
            )
        marker_ok, marker_reason = self._read_marker()
        if not marker_ok:
            metrics["reason"] = marker_reason
            metrics["lookup_ms"] = round((time.monotonic() - started) * 1000.0, 3)
            return VideoCacheLookup(
                hit=False, key=key, reason=marker_reason, metrics=metrics
            )
        with cache_access_lock(self.cache_dir, shared=True):
            entry_dir = self._entry_dir(key)
            lookup_ms = round((time.monotonic() - started) * 1000.0, 3)
            metrics["lookup_ms"] = lookup_ms
            if not entry_dir.is_dir():
                metrics["reason"] = "entry_missing"
                return VideoCacheLookup(
                    hit=False, key=key, reason="cache entry is missing", metrics=metrics
                )

            verification_started = time.monotonic()
            bytes_read = 0
            try:
                entry, bytes_read = self._validate_entry(
                    entry_dir, key, contract, tools=tools, runner=runner
                )
            except _CacheValidationError as exc:
                metrics["reason"] = exc.reason
                metrics["verification_ms"] = round(
                    (time.monotonic() - verification_started) * 1000.0, 3
                )
                metrics["bytes_read"] = bytes_read
                return VideoCacheLookup(
                    hit=False,
                    key=key,
                    reason=f"cache entry invalid and was left untouched: {exc}",
                    metrics=metrics,
                    invalidation_reasons=tuple(exc.details),
                )
            except Exception as exc:  # fail closed on any unexpected validation error
                metrics["reason"] = "invalid_entry"
                metrics["verification_ms"] = round(
                    (time.monotonic() - verification_started) * 1000.0, 3
                )
                metrics["bytes_read"] = bytes_read
                return VideoCacheLookup(
                    hit=False,
                    key=key,
                    reason=f"cache entry invalid and was left untouched: {exc}",
                    metrics=metrics,
                )
            metrics["verification_ms"] = round(
                (time.monotonic() - verification_started) * 1000.0, 3
            )
            metrics["bytes_read"] = bytes_read
            metrics["bytes_reused"] = entry.artifact.video_size_bytes
            metrics["decoded_fingerprint_verified"] = bool(self.verify_decoded_frames)
            metrics["cache_hit"] = True
            metrics["reason"] = "hit"
            metrics["verified"] = True
            return VideoCacheLookup(
                hit=True,
                key=key,
                reason="cache hit",
                entry=entry,
                metrics=metrics,
                invalidation_reasons=(),
            )

    def _validate_entry(
        self,
        entry_dir: Path,
        key: str,
        contract: VideoOutputContract,
        *,
        tools: AudioToolConfig | None,
        runner: Any,
    ) -> tuple[VideoCacheEntry, int]:
        bytes_read = 0
        names = {item.name for item in entry_dir.iterdir()}
        if any(item.is_symlink() for item in entry_dir.iterdir()):
            raise _CacheValidationError("corrupt_artifact", ["symlink_in_entry"])
        if names != _ALLOWED_ENTRY_FILES:
            raise _CacheValidationError(
                "invalid_entry", [f"unexpected_entry_files:{sorted(names)}"]
            )
        manifest_path = entry_dir / "manifest.json"
        manifest_raw = manifest_path.read_bytes()
        bytes_read += len(manifest_raw)
        try:
            manifest = load_manifest(manifest_path)
        except (OSError, ManifestError) as exc:
            raise _CacheValidationError("corrupt_manifest", [str(exc)]) from exc
        validation = validate_manifest(manifest, artifact_root=entry_dir)
        if not validation.ok:
            summary = "; ".join(
                f"{issue.code}:{issue.path}" for issue in validation.issues
            )
            artifact_tampered = any(
                issue.path == "video-only.mp4" for issue in validation.issues
            )
            raise _CacheValidationError(
                "corrupt_artifact" if artifact_tampered else "corrupt_manifest",
                [summary],
            )
        if [item.path for item in manifest.inputs] != ["contract.json"]:
            raise _CacheValidationError("corrupt_manifest", ["unexpected_manifest_inputs"])
        if sorted(item.path for item in manifest.outputs) != [
            "identity.json",
            "video-only.mp4",
        ]:
            raise _CacheValidationError("corrupt_manifest", ["unexpected_manifest_outputs"])

        contract_path = entry_dir / "contract.json"
        contract_raw = contract_path.read_bytes()
        bytes_read += len(contract_raw)
        try:
            stored_contract = json.loads(contract_raw.decode("utf-8"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise _CacheValidationError("corrupt_manifest", [str(exc)]) from exc
        if not isinstance(stored_contract, dict):
            raise _CacheValidationError("corrupt_manifest", ["contract_not_object"])
        reasons = validate_video_contract_compatibility(stored_contract, contract)
        if reasons:
            raise _CacheValidationError("contract_mismatch", reasons)
        if stored_contract != contract.to_dict():
            raise _CacheValidationError("contract_mismatch", ["contract_changed"])
        contract_sha = canonical_sha256(contract.to_dict())

        metadata = manifest.metadata
        if (
            metadata.get("cache_namespace") != VIDEO_CACHE_NAMESPACE
            or metadata.get("cache_identity_version") != VIDEO_CACHE_IDENTITY_VERSION
            or metadata.get("cache_schema_version") != VIDEO_CACHE_SCHEMA_VERSION
            or metadata.get("cache_key") != key
            or metadata.get("video_contract_key") != video_output_contract_key(contract)
            or metadata.get("video_contract_sha256") != contract_sha
            or metadata.get(
                "video_output_contract_schema_version"
            )
            != VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION
        ):
            raise _CacheValidationError("identity_mismatch", ["manifest_metadata_mismatch"])

        identity_path = entry_dir / "identity.json"
        identity_raw = identity_path.read_bytes()
        bytes_read += len(identity_raw)
        try:
            identity = json.loads(identity_raw.decode("utf-8"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise _CacheValidationError("corrupt_manifest", [str(exc)]) from exc
        if not isinstance(identity, dict):
            raise _CacheValidationError("corrupt_manifest", ["identity_not_object"])
        if metadata.get("identity") != identity:
            raise _CacheValidationError("identity_mismatch", ["identity_manifest_mismatch"])
        if (
            identity.get("schema_version") != VIDEO_ARTIFACT_IDENTITY_SCHEMA_VERSION
            or identity.get("namespace") != VIDEO_ARTIFACT_IDENTITY_NAMESPACE
            or identity.get("video_output_contract_schema_version")
            != VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION
            or identity.get("video_output_contract") != stored_contract
            or identity.get("video_contract_key") != key
        ):
            raise _CacheValidationError("identity_mismatch", ["identity_contract_mismatch"])

        artifact_raw: dict[str, Any] = {
            str(field): identity.get(field)
            for field in (
                "video_sha256",
                "video_size_bytes",
                "decoded_frame_fingerprint",
                "frame_count",
                "duration_seconds",
                "width",
                "height",
                "fps",
                "graphics_backend",
                "toolchain",
                "validation",
                "provenance",
            )
        }
        shape_error = _validate_evidence_shape(artifact_raw)
        if shape_error is not None:
            reason = (
                "missing_decoded_fingerprint"
                if "decoded_frame_fingerprint" in shape_error
                else "invalid_entry"
            )
            raise _CacheValidationError(reason, [shape_error])
        raw_validation = identity.get("validation")
        validation_error = _validate_validation_gate(
            raw_validation if isinstance(raw_validation, dict) else {}
        )
        if validation_error is not None:
            raise _CacheValidationError("invalid_entry", [validation_error])

        video_path = entry_dir / "video-only.mp4"
        if not video_path.is_file() or video_path.is_symlink():
            raise _CacheValidationError("corrupt_artifact", ["video_missing_or_symlink"])
        actual_sha = fingerprint_file(video_path, root=entry_dir).sha256
        actual_size = video_path.stat().st_size
        if (
            actual_sha != artifact_raw["video_sha256"]
            or actual_size != artifact_raw["video_size_bytes"]
        ):
            raise _CacheValidationError("corrupt_artifact", ["video_fingerprint_mismatch"])

        if self.verify_decoded_frames:
            probed = probe_media_file(video_path, tools=tools, runner=runner)
            if probed.video is None:
                raise _CacheValidationError("corrupt_artifact", ["video_stream_missing"])
            if (
                probed.video.width != contract.width
                or probed.video.height != contract.height
                or probed.video.frame_rate is None
                or abs(probed.video.frame_rate - float(contract.fps)) > 0.05
                or probed.duration_seconds is None
                or abs(probed.duration_seconds - contract.duration_seconds)
                > (1.0 / float(contract.fps) if contract.fps else 1.0)
            ):
                raise _CacheValidationError("corrupt_artifact", ["media_metadata_mismatch"])
            fp = decoded_video_frame_fingerprint(video_path, tools=tools, runner=runner)
            if (
                fp.fingerprint != artifact_raw["decoded_frame_fingerprint"]
                or fp.frame_count != artifact_raw["frame_count"]
                or fp.frame_count != contract.frame_count
            ):
                raise _CacheValidationError(
                    "corrupt_artifact", ["decoded_frame_fingerprint_mismatch"]
                )
            if (
                artifact_raw["width"] != contract.width
                or artifact_raw["height"] != contract.height
                or abs(float(artifact_raw["fps"]) - float(contract.fps)) > 0.05
                or artifact_raw["frame_count"] != contract.frame_count
            ):
                raise _CacheValidationError("identity_mismatch", ["artifact_metadata_mismatch"])
        evidence = VideoArtifactEvidence(
            video_sha256=str(artifact_raw["video_sha256"]),
            video_size_bytes=int(artifact_raw["video_size_bytes"]),
            decoded_frame_fingerprint=str(artifact_raw["decoded_frame_fingerprint"]),
            frame_count=int(artifact_raw["frame_count"]),
            duration_seconds=float(artifact_raw["duration_seconds"]),
            width=int(artifact_raw["width"]),
            height=int(artifact_raw["height"]),
            fps=float(artifact_raw["fps"]),
            graphics_backend=dict(artifact_raw["graphics_backend"]),
            toolchain=dict(artifact_raw["toolchain"]),
            validation=dict(artifact_raw["validation"]),
            provenance=dict(artifact_raw["provenance"]),
        )
        return (
            VideoCacheEntry(
                key=key,
                video_path=video_path,
                contract=stored_contract,
                artifact=evidence,
                identity=identity,
                manifest_path=manifest_path,
            ),
            bytes_read,
        )

    def store(
        self,
        contract: VideoOutputContract,
        source_video: Path,
        evidence: VideoArtifactEvidence,
        *,
        tools: AudioToolConfig | None = None,
        runner: Any = None,
    ) -> VideoCacheStoreResult:
        del tools, runner  # Store validates the caller's verified evidence + artifact.
        key = contract.key
        started = time.monotonic()
        base_metrics: dict[str, Any] = {
            "stored": False,
            "reason": "miss",
            "key": key,
            "schema_version": VIDEO_CACHE_IDENTITY_VERSION,
            "namespace": VIDEO_CACHE_NAMESPACE,
            "store_ms": 0.0,
            "bytes_written": 0,
            "measured": True,
        }
        if not self.enabled:
            base_metrics["reason"] = "disabled"
            return VideoCacheStoreResult(
                stored=False, key=key, reason="cache disabled", metrics=base_metrics
            )
        if not contract.dependency_complete:
            base_metrics["reason"] = "dependency_incomplete"
            return VideoCacheStoreResult(
                stored=False,
                key=key,
                reason="dependencies incomplete",
                metrics=base_metrics,
            )
        validation_error = _validate_validation_gate(evidence.validation)
        if validation_error is not None:
            base_metrics["reason"] = validation_error
            return VideoCacheStoreResult(
                stored=False,
                key=key,
                reason=validation_error,
                metrics=base_metrics,
            )
        shape_error = _validate_evidence_shape(evidence.to_dict())
        if shape_error is not None:
            base_metrics["reason"] = shape_error
            return VideoCacheStoreResult(
                stored=False, key=key, reason=shape_error, metrics=base_metrics
            )
        source = Path(source_video).expanduser().resolve()
        if not source.is_file() or source.is_symlink() or source.stat().st_size <= 0:
            base_metrics["reason"] = "source_artifact_missing"
            return VideoCacheStoreResult(
                stored=False,
                key=key,
                reason="source artifact is missing or invalid",
                metrics=base_metrics,
            )
        try:
            actual_sha = fingerprint_file(source).sha256
            actual_size = source.stat().st_size
        except (OSError, ValueError) as exc:
            base_metrics["reason"] = "source_artifact_unreadable"
            return VideoCacheStoreResult(
                stored=False,
                key=key,
                reason="source artifact unreadable",
                error=str(exc),
                metrics=base_metrics,
            )
        if (
            actual_sha != evidence.video_sha256
            or actual_size != evidence.video_size_bytes
        ):
            base_metrics["reason"] = "source_artifact_changed"
            return VideoCacheStoreResult(
                stored=False,
                key=key,
                reason="source artifact fingerprint does not match validated evidence",
                metrics=base_metrics,
            )
        try:
            self._ensure_marker()
        except (OSError, ValueError) as exc:
            base_metrics["reason"] = "cache_unavailable"
            return VideoCacheStoreResult(
                stored=False,
                key=key,
                reason=f"cache unavailable: {exc}",
                metrics=base_metrics,
            )
        with cache_access_lock(self.cache_dir, shared=True):
            entry_dir = self._entry_dir(key)
            if entry_dir.exists():
                base_metrics["reason"] = "cache_entry_already_exists"
                return VideoCacheStoreResult(
                    stored=False,
                    key=key,
                    reason="cache entry already exists and was left untouched",
                    metrics=base_metrics,
                )
            tmp_root = self.cache_dir / "tmp"
            ensure_dir(tmp_root)
            with self._key_lock(key):
                if entry_dir.exists():
                    base_metrics["reason"] = "concurrent_publish"
                    return VideoCacheStoreResult(
                        stored=False,
                        key=key,
                        reason="cache entry was published concurrently and left untouched",
                        metrics=base_metrics,
                    )
                stage_dir = Path(tempfile.mkdtemp(prefix=f"{key[:16]}-", dir=tmp_root))
                try:
                    video_path = stage_dir / "video-only.mp4"
                    shutil.copyfile(source, video_path)
                    copied_sha = fingerprint_file(video_path, root=stage_dir).sha256
                    if copied_sha != evidence.video_sha256:
                        raise ValueError("copied video fingerprint mismatch")
                    contract_payload = contract.to_dict()
                    contract_path = stage_dir / "contract.json"
                    atomic_write_json(contract_path, contract_payload)
                    identity_payload = build_artifact_identity_payload(contract, evidence)
                    identity_path = stage_dir / "identity.json"
                    atomic_write_json(identity_path, identity_payload)
                    manifest = ExecutionManifest(
                        run_id=f"video-cache-{key[:24]}",
                        project_id=contract.production_id,
                        project_sha256=key,
                        inputs=(fingerprint_file(contract_path, root=stage_dir),),
                        outputs=(
                            fingerprint_file(video_path, root=stage_dir),
                            fingerprint_file(identity_path, root=stage_dir),
                        ),
                        metadata={
                            "schema_version": VIDEO_CACHE_SCHEMA_VERSION,
                            "cache_namespace": VIDEO_CACHE_NAMESPACE,
                            "cache_identity_version": VIDEO_CACHE_IDENTITY_VERSION,
                            "cache_schema_version": VIDEO_CACHE_SCHEMA_VERSION,
                            "cache_key": key,
                            "video_contract_key": video_output_contract_key(contract),
                            "video_contract_sha256": canonical_sha256(contract_payload),
                            "video_output_contract_schema_version": (
                                VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION
                            ),
                            "identity": identity_payload,
                        },
                    )
                    validation = validate_manifest(manifest, artifact_root=stage_dir)
                    if not validation.ok:
                        raise ValueError("staged video cache manifest failed validation")
                    write_manifest(manifest, stage_dir / "manifest.json")
                    ensure_dir(entry_dir.parent)
                    try:
                        os.rename(stage_dir, entry_dir)
                    except OSError:
                        if entry_dir.exists():
                            base_metrics["reason"] = "concurrent_publish"
                            return VideoCacheStoreResult(
                                stored=False,
                                key=key,
                                reason=(
                                    "cache entry was published concurrently and left untouched"
                                ),
                                metrics=base_metrics,
                            )
                        raise
                    bytes_written = sum(
                        item.stat().st_size for item in entry_dir.iterdir() if item.is_file()
                    )
                    base_metrics.update(
                        {
                            "stored": True,
                            "reason": "stored",
                            "store_ms": round((time.monotonic() - started) * 1000.0, 3),
                            "bytes_written": bytes_written,
                        }
                    )
                    return VideoCacheStoreResult(
                        stored=True,
                        key=key,
                        reason="stored",
                        metrics=base_metrics,
                    )
                except (OSError, ValueError, ManifestError) as exc:
                    base_metrics["store_ms"] = round((time.monotonic() - started) * 1000.0, 3)
                    base_metrics["reason"] = "store_failed"
                    return VideoCacheStoreResult(
                        stored=False,
                        key=key,
                        reason="cache store failed",
                        error=str(exc),
                        metrics=base_metrics,
                    )
                finally:
                    if stage_dir.exists():
                        shutil.rmtree(stage_dir, ignore_errors=True)


class _CacheValidationError(ValueError):
    def __init__(self, reason: str, details: list[str] | None = None) -> None:
        super().__init__(reason)
        self.reason = reason
        self.details = tuple(details or [])
