"""Narrowly scoped final-mux cache keyed by exact validated media identity."""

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
from ..audio.models import AudioProfile, AudioToolConfig
from ..audio.probe import decoded_video_frame_fingerprint, probe_media_file
from ..audio.remux import build_remux_command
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

FINAL_MUX_CACHE_NAMESPACE = "stickman-final-mux-v1"
FINAL_MUX_CACHE_SCHEMA_VERSION = "1.0"
FINAL_MUX_IDENTITY_VERSION = "1.0"
FINAL_MUX_MARKER_FILENAME = ".stickman-final-mux-cache.json"
FINAL_MUX_MARKER_OWNER = "stickman-studio:final-mux-cache"
FINAL_MUX_VALIDATION_POLICY: dict[str, Any] = {
    "schema_version": "1.0",
    "copy_only_command_required": True,
    "post_remux_decoded_video_integrity_required": True,
    "audio_validation": "stage6_copy_only_audio_metrics",
    "final_qa": "final_mp4_qa+stage1_qa",
    "approved_output_scope": "stage6_staged_final_only",
}
_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
_ALLOWED_FILES = frozenset({"manifest.json", "identity.json", "final.mp4"})


@dataclass(frozen=True)
class FinalMuxIdentity:
    video_sha256: str
    video_size_bytes: int
    decoded_frame_fingerprint: str
    frame_count: int
    audio_sha256: str
    audio_size_bytes: int
    audio_profile: dict[str, Any]
    remux_command_configuration: dict[str, Any]
    audio_toolchain: dict[str, Any]
    validation_policy: dict[str, Any]
    schema_version: str = FINAL_MUX_IDENTITY_VERSION
    namespace: str = FINAL_MUX_CACHE_NAMESPACE

    @property
    def key(self) -> str:
        return canonical_sha256(
            {
                "namespace": self.namespace,
                "schema_version": self.schema_version,
                "identity": self.to_dict(),
            }
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema_version": self.schema_version,
            "namespace": self.namespace,
            "video_sha256": self.video_sha256,
            "video_size_bytes": self.video_size_bytes,
            "decoded_frame_fingerprint": self.decoded_frame_fingerprint,
            "frame_count": self.frame_count,
            "audio_sha256": self.audio_sha256,
            "audio_size_bytes": self.audio_size_bytes,
            "audio_profile": dict(self.audio_profile),
            "remux_command_configuration": dict(self.remux_command_configuration),
            "audio_toolchain": dict(self.audio_toolchain),
            "validation_policy": dict(self.validation_policy),
        }


@dataclass(frozen=True)
class FinalMuxCacheEntry:
    key: str
    final_path: Path
    identity: dict[str, Any]
    final_sha256: str
    final_size_bytes: int
    validation: dict[str, Any]
    provenance: dict[str, Any]
    manifest_path: Path


@dataclass(frozen=True)
class FinalMuxCacheLookup:
    hit: bool
    key: str
    reason: str
    entry: FinalMuxCacheEntry | None = None
    metrics: dict[str, Any] | None = None


@dataclass(frozen=True)
class FinalMuxCacheStoreResult:
    stored: bool
    key: str
    reason: str
    metrics: dict[str, Any] | None = None
    error: str | None = None


def default_final_mux_cache_dir(project_root: Path | None = None) -> Path:
    root = Path(project_root).expanduser().resolve() if project_root else Path.cwd().resolve()
    return (root / ".cache" / "stickman-studio" / "video" / "final-mux").resolve()


def remux_command_configuration(
    *,
    video_path: Path,
    audio_master_path: Path,
    output_path: Path,
    profile: AudioProfile,
    tools: AudioToolConfig,
) -> dict[str, Any]:
    """Normalized exact copy-only command configuration without path identity."""
    command = build_remux_command(
        video_path=video_path,
        audio_master_path=audio_master_path,
        output_path=output_path,
        profile=profile,
        tools=tools,
    )
    replacements = {
        str(video_path): "<video>",
        str(audio_master_path): "<audio>",
        str(output_path): "<output>",
    }
    normalized = [replacements.get(token, token) for token in command]
    if normalized:
        normalized[0] = "<ffmpeg>"
    return {
        "executable_identity": "ffmpeg",
        "arguments": normalized,
        "audio_source_is_aac": audio_master_path.suffix.lower() in {".m4a", ".aac", ".mp4"},
        "delivery_codec": profile.delivery_codec,
        "container": "mp4",
    }


def build_final_mux_identity(
    *,
    video_sha256: str,
    video_size_bytes: int,
    decoded_frame_fingerprint: str,
    frame_count: int,
    audio_sha256: str,
    audio_size_bytes: int,
    profile: AudioProfile,
    command_configuration: dict[str, Any],
    audio_toolchain: dict[str, Any],
) -> FinalMuxIdentity:
    return FinalMuxIdentity(
        video_sha256=video_sha256,
        video_size_bytes=video_size_bytes,
        decoded_frame_fingerprint=decoded_frame_fingerprint,
        frame_count=frame_count,
        audio_sha256=audio_sha256,
        audio_size_bytes=audio_size_bytes,
        audio_profile=profile.to_dict(),
        remux_command_configuration=command_configuration,
        audio_toolchain=audio_toolchain,
        validation_policy=FINAL_MUX_VALIDATION_POLICY,
    )


def _is_sha256(value: Any) -> bool:
    return isinstance(value, str) and bool(_SHA256_RE.fullmatch(value))


def _validate_validation_evidence(validation: dict[str, Any]) -> str | None:
    if not validation.get("ok"):
        return "validation_not_passed"
    if validation.get("remux_status") != "passed":
        return "remux_not_passed"
    if validation.get("final_qa_ok") is not True:
        return "final_qa_not_passed"
    if validation.get("cancelled") is True:
        return "cancelled_remux_not_cached"
    if validation.get("thermal_aborted") is True:
        return "thermal_aborted_remux_not_cached"
    if validation.get("copy_only_command") is not True:
        return "copy_only_not_validated"
    return None


class FinalMuxCache:
    def __init__(
        self,
        cache_dir: Path | None,
        *,
        project_root: Path | None = None,
        enabled: bool = True,
        verify_decoded_video: bool = True,
    ) -> None:
        self.cache_dir = (
            Path(cache_dir).expanduser().resolve()
            if cache_dir is not None
            else default_final_mux_cache_dir(project_root)
        )
        self.enabled = enabled
        self.verify_decoded_video = verify_decoded_video

    def _marker_path(self) -> Path:
        return self.cache_dir / FINAL_MUX_MARKER_FILENAME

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
            or raw.get("owner") != FINAL_MUX_MARKER_OWNER
            or raw.get("namespace") != FINAL_MUX_CACHE_NAMESPACE
            or raw.get("schema_version") != FINAL_MUX_CACHE_SCHEMA_VERSION
        ):
            return False, "marker_invalid"
        return True, "ok"

    @contextmanager
    def _root_lock(self) -> Iterator[None]:
        ensure_dir(self.cache_dir)
        handle = (self.cache_dir / ".cache.lock").open("a+", encoding="utf-8")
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
        handle = (locks_dir / f"{key}.lock").open("a+", encoding="utf-8")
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
                raise ValueError("refusing unmarked non-empty final-mux cache directory")
            atomic_write_json(
                marker,
                {
                    "schema_version": FINAL_MUX_CACHE_SCHEMA_VERSION,
                    "owner": FINAL_MUX_MARKER_OWNER,
                    "namespace": FINAL_MUX_CACHE_NAMESPACE,
                    "identity_version": FINAL_MUX_IDENTITY_VERSION,
                },
            )

    def lookup(
        self,
        identity: FinalMuxIdentity,
        *,
        tools: AudioToolConfig | None = None,
        runner: Any = None,
    ) -> FinalMuxCacheLookup:
        key = identity.key
        started = time.monotonic()
        metrics: dict[str, Any] = {
            "cache_hit": False,
            "reason": "miss",
            "schema_version": FINAL_MUX_IDENTITY_VERSION,
            "namespace": FINAL_MUX_CACHE_NAMESPACE,
            "key": key,
            "lookup_ms": 0.0,
            "verification_ms": 0.0,
            "bytes_read": 0,
            "bytes_reused": 0,
            "measured": True,
        }
        if not self.enabled:
            metrics["reason"] = "disabled"
            metrics["lookup_ms"] = round((time.monotonic() - started) * 1000.0, 3)
            return FinalMuxCacheLookup(
                hit=False, key=key, reason="cache disabled", metrics=metrics
            )
        marker_ok, marker_reason = self._read_marker()
        if not marker_ok:
            metrics["reason"] = marker_reason
            metrics["lookup_ms"] = round((time.monotonic() - started) * 1000.0, 3)
            return FinalMuxCacheLookup(
                hit=False, key=key, reason=marker_reason, metrics=metrics
            )
        with cache_access_lock(self.cache_dir, shared=True):
            entry_dir = self._entry_dir(key)
            lookup_ms = round((time.monotonic() - started) * 1000.0, 3)
            metrics["lookup_ms"] = lookup_ms
            if not entry_dir.is_dir():
                metrics["reason"] = "entry_missing"
                return FinalMuxCacheLookup(
                    hit=False, key=key, reason="cache entry is missing", metrics=metrics
                )
            verification_started = time.monotonic()
            bytes_read = 0
            try:
                entry, bytes_read = self._validate_entry(
                    entry_dir, key, identity, tools=tools, runner=runner
                )
            except _FinalMuxValidationError as exc:
                metrics["reason"] = exc.reason
                metrics["verification_ms"] = round(
                    (time.monotonic() - verification_started) * 1000.0, 3
                )
                metrics["bytes_read"] = bytes_read
                return FinalMuxCacheLookup(
                    hit=False,
                    key=key,
                    reason=f"cache entry invalid and was left untouched: {exc}",
                    metrics=metrics,
                )
            except Exception as exc:
                metrics["reason"] = "invalid_entry"
                metrics["verification_ms"] = round(
                    (time.monotonic() - verification_started) * 1000.0, 3
                )
                metrics["bytes_read"] = bytes_read
                return FinalMuxCacheLookup(
                    hit=False,
                    key=key,
                    reason=f"cache entry invalid and was left untouched: {exc}",
                    metrics=metrics,
                )
            metrics["verification_ms"] = round(
                (time.monotonic() - verification_started) * 1000.0, 3
            )
            metrics["bytes_read"] = bytes_read
            metrics["bytes_reused"] = entry.final_path.stat().st_size
            metrics["cache_hit"] = True
            metrics["reason"] = "hit"
            metrics["verified"] = True
            return FinalMuxCacheLookup(
                hit=True, key=key, reason="cache hit", entry=entry, metrics=metrics
            )

    def _validate_entry(
        self,
        entry_dir: Path,
        key: str,
        identity: FinalMuxIdentity,
        *,
        tools: AudioToolConfig | None,
        runner: Any,
    ) -> tuple[FinalMuxCacheEntry, int]:
        bytes_read = 0
        items = list(entry_dir.iterdir())
        if any(item.is_symlink() for item in items):
            raise _FinalMuxValidationError("corrupt_artifact", ["symlink_in_entry"])
        if {item.name for item in items} != _ALLOWED_FILES:
            raise _FinalMuxValidationError("invalid_entry", ["unexpected_entry_files"])
        manifest_path = entry_dir / "manifest.json"
        manifest_raw = manifest_path.read_bytes()
        bytes_read += len(manifest_raw)
        try:
            manifest = load_manifest(manifest_path)
        except (OSError, ManifestError) as exc:
            raise _FinalMuxValidationError("corrupt_manifest", [str(exc)]) from exc
        validation = validate_manifest(manifest, artifact_root=entry_dir)
        if not validation.ok:
            artifact_tampered = any(
                issue.path == "final.mp4" for issue in validation.issues
            )
            raise _FinalMuxValidationError(
                "corrupt_artifact" if artifact_tampered else "corrupt_manifest",
                ["manifest_validation_failed"],
            )
        if [item.path for item in manifest.inputs] != ["identity.json"]:
            raise _FinalMuxValidationError("corrupt_manifest", ["unexpected_manifest_inputs"])
        if [item.path for item in manifest.outputs] != ["final.mp4"]:
            raise _FinalMuxValidationError("corrupt_manifest", ["unexpected_manifest_outputs"])

        identity_path = entry_dir / "identity.json"
        identity_raw = identity_path.read_bytes()
        bytes_read += len(identity_raw)
        try:
            stored = json.loads(identity_raw.decode("utf-8"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise _FinalMuxValidationError("corrupt_manifest", [str(exc)]) from exc
        if not isinstance(stored, dict):
            raise _FinalMuxValidationError("corrupt_manifest", ["identity_not_object"])
        expected_identity = identity.to_dict()
        if (
            stored.get("schema_version") != FINAL_MUX_IDENTITY_VERSION
            or stored.get("namespace") != FINAL_MUX_CACHE_NAMESPACE
            or stored.get("identity") != expected_identity
            or stored.get("identity_sha256") != canonical_sha256(expected_identity)
            or stored.get("key") != key
            or stored.get("validation_policy") != FINAL_MUX_VALIDATION_POLICY
        ):
            raise _FinalMuxValidationError("identity_mismatch", ["identity_mismatch"])
        metadata = manifest.metadata
        if (
            metadata.get("cache_namespace") != FINAL_MUX_CACHE_NAMESPACE
            or metadata.get("cache_identity_version") != FINAL_MUX_IDENTITY_VERSION
            or metadata.get("cache_key") != key
            or metadata.get("identity_sha256") != canonical_sha256(expected_identity)
            or metadata.get("identity") != stored
        ):
            raise _FinalMuxValidationError("identity_mismatch", ["manifest_metadata_mismatch"])
        stored_validation = stored.get("validation")
        if not isinstance(stored_validation, dict):
            raise _FinalMuxValidationError("invalid_entry", ["missing_validation_evidence"])
        validation_error = _validate_validation_evidence(stored_validation)
        if validation_error is not None:
            raise _FinalMuxValidationError("invalid_entry", [validation_error])
        final_path = entry_dir / "final.mp4"
        if not final_path.is_file() or final_path.is_symlink():
            raise _FinalMuxValidationError("corrupt_artifact", ["final_video_missing"])
        actual_sha = fingerprint_file(final_path, root=entry_dir).sha256
        actual_size = final_path.stat().st_size
        if (
            actual_sha != stored.get("final_sha256")
            or actual_size != stored.get("final_size_bytes")
        ):
            raise _FinalMuxValidationError("corrupt_artifact", ["final_fingerprint_mismatch"])
        if self.verify_decoded_video:
            probed = probe_media_file(final_path, tools=tools, runner=runner)
            if probed.video is None:
                raise _FinalMuxValidationError("corrupt_artifact", ["video_stream_missing"])
            profile = AudioProfile.from_dict(identity.audio_profile)
            if (
                probed.audio is None
                or probed.audio.codec != "aac"
                or probed.audio.sample_rate != profile.sample_rate
                or probed.audio.channels != profile.channels
            ):
                raise _FinalMuxValidationError("corrupt_artifact", ["audio_stream_mismatch"])
            fp = decoded_video_frame_fingerprint(final_path, tools=tools, runner=runner)
            if (
                fp.fingerprint != identity.decoded_frame_fingerprint
                or fp.frame_count != identity.frame_count
            ):
                raise _FinalMuxValidationError("corrupt_artifact", ["video_integrity_mismatch"])
        stored_identity = stored.get("identity")
        if not isinstance(stored_identity, dict):
            raise _FinalMuxValidationError("corrupt_manifest", ["identity_not_object"])
        provenance = stored.get("provenance")
        if not isinstance(provenance, dict):
            provenance = {}
        return (
            FinalMuxCacheEntry(
                key=key,
                final_path=final_path,
                identity=stored_identity,
                final_sha256=str(stored["final_sha256"]),
                final_size_bytes=int(stored["final_size_bytes"]),
                validation=stored_validation,
                provenance=provenance,
                manifest_path=manifest_path,
            ),
            bytes_read,
        )

    def store(
        self,
        identity: FinalMuxIdentity,
        source_final: Path,
        *,
        validation: dict[str, Any],
        provenance: dict[str, Any] | None = None,
    ) -> FinalMuxCacheStoreResult:
        key = identity.key
        started = time.monotonic()
        metrics: dict[str, Any] = {
            "stored": False,
            "reason": "miss",
            "key": key,
            "schema_version": FINAL_MUX_IDENTITY_VERSION,
            "namespace": FINAL_MUX_CACHE_NAMESPACE,
            "store_ms": 0.0,
            "bytes_written": 0,
            "measured": True,
        }
        if not self.enabled:
            metrics["reason"] = "disabled"
            return FinalMuxCacheStoreResult(
                stored=False, key=key, reason="cache disabled", metrics=metrics
            )
        validation_error = _validate_validation_evidence(validation)
        if validation_error is not None:
            metrics["reason"] = validation_error
            return FinalMuxCacheStoreResult(
                stored=False, key=key, reason=validation_error, metrics=metrics
            )
        if not (
            _is_sha256(identity.video_sha256)
            and _is_sha256(identity.decoded_frame_fingerprint)
            and _is_sha256(identity.audio_sha256)
        ):
            metrics["reason"] = "invalid_identity"
            return FinalMuxCacheStoreResult(
                stored=False, key=key, reason="invalid identity", metrics=metrics
            )
        source = Path(source_final).expanduser().resolve()
        if not source.is_file() or source.is_symlink() or source.stat().st_size <= 0:
            metrics["reason"] = "source_artifact_missing"
            return FinalMuxCacheStoreResult(
                stored=False,
                key=key,
                reason="source final artifact is missing or invalid",
                metrics=metrics,
            )
        try:
            self._ensure_marker()
        except (OSError, ValueError) as exc:
            metrics["reason"] = "cache_unavailable"
            return FinalMuxCacheStoreResult(
                stored=False,
                key=key,
                reason=f"cache unavailable: {exc}",
                metrics=metrics,
            )
        with cache_access_lock(self.cache_dir, shared=True):
            entry_dir = self._entry_dir(key)
            if entry_dir.exists():
                metrics["reason"] = "cache_entry_already_exists"
                return FinalMuxCacheStoreResult(
                    stored=False,
                    key=key,
                    reason="cache entry already exists and was left untouched",
                    metrics=metrics,
                )
            ensure_dir(self.cache_dir / "tmp")
            with self._key_lock(key):
                if entry_dir.exists():
                    metrics["reason"] = "concurrent_publish"
                    return FinalMuxCacheStoreResult(
                        stored=False,
                        key=key,
                        reason="cache entry was published concurrently and left untouched",
                        metrics=metrics,
                    )
                stage_dir = Path(
                    tempfile.mkdtemp(prefix=f"{key[:16]}-", dir=self.cache_dir / "tmp")
                )
                try:
                    final_path = stage_dir / "final.mp4"
                    shutil.copyfile(source, final_path)
                    final_sha = fingerprint_file(final_path, root=stage_dir).sha256
                    final_size = final_path.stat().st_size
                    identity_payload = {
                        "schema_version": FINAL_MUX_IDENTITY_VERSION,
                        "namespace": FINAL_MUX_CACHE_NAMESPACE,
                        "key": key,
                        "identity_sha256": canonical_sha256(identity.to_dict()),
                        "identity": identity.to_dict(),
                        "validation_policy": dict(FINAL_MUX_VALIDATION_POLICY),
                        "validation": dict(validation),
                        "provenance": dict(provenance or {}),
                        "final_sha256": final_sha,
                        "final_size_bytes": final_size,
                    }
                    identity_path = stage_dir / "identity.json"
                    atomic_write_json(identity_path, identity_payload)
                    manifest = ExecutionManifest(
                        run_id=f"final-mux-{key[:24]}",
                        project_id="stickman-studio-production",
                        project_sha256=key,
                        inputs=(fingerprint_file(identity_path, root=stage_dir),),
                        outputs=(fingerprint_file(final_path, root=stage_dir),),
                        metadata={
                            "schema_version": FINAL_MUX_CACHE_SCHEMA_VERSION,
                            "cache_namespace": FINAL_MUX_CACHE_NAMESPACE,
                            "cache_identity_version": FINAL_MUX_IDENTITY_VERSION,
                            "cache_key": key,
                            "identity_sha256": canonical_sha256(identity.to_dict()),
                            "identity": identity_payload,
                        },
                    )
                    validation_result = validate_manifest(manifest, artifact_root=stage_dir)
                    if not validation_result.ok:
                        raise ValueError("staged final-mux manifest failed validation")
                    write_manifest(manifest, stage_dir / "manifest.json")
                    ensure_dir(entry_dir.parent)
                    try:
                        os.rename(stage_dir, entry_dir)
                    except OSError:
                        if entry_dir.exists():
                            metrics["reason"] = "concurrent_publish"
                            return FinalMuxCacheStoreResult(
                                stored=False,
                                key=key,
                                reason="cache entry was published concurrently and left untouched",
                                metrics=metrics,
                            )
                        raise
                    bytes_written = sum(
                        item.stat().st_size for item in entry_dir.iterdir() if item.is_file()
                    )
                    metrics.update(
                        {
                            "stored": True,
                            "reason": "stored",
                            "store_ms": round((time.monotonic() - started) * 1000.0, 3),
                            "bytes_written": bytes_written,
                        }
                    )
                    return FinalMuxCacheStoreResult(
                        stored=True, key=key, reason="stored", metrics=metrics
                    )
                except (OSError, ValueError, ManifestError) as exc:
                    metrics["store_ms"] = round((time.monotonic() - started) * 1000.0, 3)
                    metrics["reason"] = "store_failed"
                    return FinalMuxCacheStoreResult(
                        stored=False,
                        key=key,
                        reason="cache store failed",
                        error=str(exc),
                        metrics=metrics,
                    )
                finally:
                    if stage_dir.exists():
                        shutil.rmtree(stage_dir, ignore_errors=True)


class _FinalMuxValidationError(ValueError):
    def __init__(self, reason: str, details: list[str] | None = None) -> None:
        super().__init__(reason)
        self.reason = reason
        self.details = tuple(details or [])
