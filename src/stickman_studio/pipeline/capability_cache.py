"""Narrow persistent cache for stable build capability/toolchain inspection results.

Only deterministic build-time inspection results belong here. Dynamic runtime
conditions (thermal preflight, resource availability, graphics hardware/driver
state, runtime graphics fallback and output integrity checks) must never be
stored or bypassed through this cache.
"""

from __future__ import annotations

import json
import os
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ..utils.files import ensure_dir
from .cache_locks import cache_access_lock, cache_access_lock_if_present
from .manifest import canonical_sha256

CAPABILITY_CACHE_NAMESPACE = "stickman-capabilities-v1"
CAPABILITY_CACHE_SCHEMA_VERSION = "1.0"
CAPABILITY_CACHE_MARKER_FILENAME = ".stickman-capabilities-cache.json"
CAPABILITY_CACHE_MARKER_OWNER = "stickman-studio:capabilities-cache"


@dataclass(frozen=True)
class CapabilityCacheLookup:
    hit: bool
    key: str
    reason: str
    payload: dict[str, Any] | None = None
    metrics: dict[str, Any] | None = None


@dataclass(frozen=True)
class CapabilityCacheStoreResult:
    stored: bool
    key: str
    reason: str | None = None
    error: str | None = None
    metrics: dict[str, Any] | None = None


def capability_cache_key(kind: str, identity: dict[str, Any]) -> str:
    return canonical_sha256(
        {
            "namespace": CAPABILITY_CACHE_NAMESPACE,
            "schema_version": CAPABILITY_CACHE_SCHEMA_VERSION,
            "kind": kind,
            "identity": identity,
        }
    )


def default_capability_cache_dir() -> Path:
    return (Path.cwd() / ".cache" / "stickman-studio" / "capabilities").resolve()


class CapabilityCache:
    def __init__(self, cache_dir: Path | None, *, enabled: bool = True) -> None:
        self.cache_dir = (
            Path(cache_dir).expanduser().resolve()
            if cache_dir is not None
            else default_capability_cache_dir()
        )
        self.enabled = enabled

    def _marker_path(self) -> Path:
        return self.cache_dir / CAPABILITY_CACHE_MARKER_FILENAME

    def _read_marker(self) -> tuple[bool, str | None]:
        if not self.cache_dir.is_dir():
            return True, None
        marker = self._marker_path()
        if not marker.is_file():
            try:
                entries = list(self.cache_dir.iterdir())
            except OSError as exc:
                return False, f"cache_marker_unreadable: {exc}"
            if entries:
                return False, "cache marker is missing in non-empty cache directory"
            return True, None
        try:
            raw = json.loads(marker.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            return False, f"cache marker unreadable: {exc}"
        if (
            not isinstance(raw, dict)
            or raw.get("owner") != CAPABILITY_CACHE_MARKER_OWNER
            or raw.get("namespace") != CAPABILITY_CACHE_NAMESPACE
            or raw.get("schema_version") != CAPABILITY_CACHE_SCHEMA_VERSION
        ):
            return False, "cache marker has unexpected owner or schema"
        return True, None

    def _ensure_marker(self) -> None:
        ensure_dir(self.cache_dir)
        marker = self._marker_path()
        if marker.is_file():
            ok, reason = self._read_marker()
            if not ok:
                raise ValueError(reason or "cache marker conflict")
            return
        entries = list(self.cache_dir.iterdir())
        if entries:
            raise ValueError("refusing unmarked non-empty capability cache directory")
        _atomic_write_json(
            marker,
            {
                "schema_version": CAPABILITY_CACHE_SCHEMA_VERSION,
                "owner": CAPABILITY_CACHE_MARKER_OWNER,
                "namespace": CAPABILITY_CACHE_NAMESPACE,
            },
        )

    def _entry_path(self, kind: str, key: str) -> Path:
        if not kind or "/" in kind or "\\" in kind or kind in {".", ".."}:
            raise ValueError(f"invalid capability cache kind: {kind!r}")
        return self.cache_dir / "entries" / kind / key[:2] / f"{key}.json"

    def lookup(self, kind: str, identity: dict[str, Any]) -> CapabilityCacheLookup:
        key = capability_cache_key(kind, identity)
        started = time.monotonic()
        if not self.enabled:
            return CapabilityCacheLookup(
                hit=False,
                key=key,
                reason="cache disabled",
                metrics={
                    "cache_hit": False,
                    "reason": "disabled",
                    "lookup_ms": round((time.monotonic() - started) * 1000, 3),
                    "verification_ms": 0.0,
                    "bytes_read": 0,
                },
            )
        marker_ok, marker_reason = self._read_marker()
        if not marker_ok:
            return CapabilityCacheLookup(
                hit=False,
                key=key,
                reason=marker_reason or "cache marker is missing",
                metrics={
                    "cache_hit": False,
                    "reason": "marker_invalid",
                    "lookup_ms": round((time.monotonic() - started) * 1000, 3),
                    "verification_ms": 0.0,
                    "bytes_read": 0,
                },
            )
        with cache_access_lock_if_present(self.cache_dir, shared=True):
            path = self._entry_path(kind, key)
            lookup_ms = round((time.monotonic() - started) * 1000, 3)
            if not path.is_file():
                return CapabilityCacheLookup(
                    hit=False,
                    key=key,
                    reason="cache entry is missing",
                    metrics={
                        "cache_hit": False,
                        "reason": "miss",
                        "lookup_ms": lookup_ms,
                        "verification_ms": 0.0,
                        "bytes_read": 0,
                    },
                )
            verification_started = time.monotonic()
            bytes_read = 0
            try:
                raw_bytes = path.read_bytes()
                bytes_read += len(raw_bytes)
                envelope = json.loads(raw_bytes.decode("utf-8"))
            except (OSError, json.JSONDecodeError, UnicodeDecodeError) as exc:
                return CapabilityCacheLookup(
                    hit=False,
                    key=key,
                    reason=f"cache entry is unreadable and was left untouched: {exc}",
                    metrics={
                        "cache_hit": False,
                        "reason": "invalid_manifest",
                        "lookup_ms": lookup_ms,
                        "verification_ms": round(
                            (time.monotonic() - verification_started) * 1000, 3
                        ),
                        "bytes_read": bytes_read,
                    },
                )
            verification_ms = round((time.monotonic() - verification_started) * 1000, 3)
            metrics = {
                "cache_hit": False,
                "reason": "miss",
                "lookup_ms": lookup_ms,
                "verification_ms": verification_ms,
                "bytes_read": bytes_read,
            }
            if not isinstance(envelope, dict):
                return CapabilityCacheLookup(
                    hit=False,
                    key=key,
                    reason="cache entry is invalid and was left untouched",
                    metrics={**metrics, "reason": "invalid_manifest"},
                )
            if (
                envelope.get("schema_version") != CAPABILITY_CACHE_SCHEMA_VERSION
                or envelope.get("namespace") != CAPABILITY_CACHE_NAMESPACE
                or envelope.get("kind") != kind
                or envelope.get("key") != key
                or envelope.get("identity_sha256") != canonical_sha256(identity)
                or envelope.get("identity") != identity
                or not isinstance(envelope.get("payload"), dict)
            ):
                return CapabilityCacheLookup(
                    hit=False,
                    key=key,
                    reason=(
                        "cache entry metadata does not match current inputs "
                        "and was left untouched"
                    ),
                    metrics={**metrics, "reason": "identity_mismatch"},
                )
            return CapabilityCacheLookup(
                hit=True,
                key=key,
                reason="cache hit",
                payload=envelope["payload"],
                metrics={**metrics, "cache_hit": True, "reason": "hit"},
            )

    def store(
        self, kind: str, identity: dict[str, Any], payload: dict[str, Any]
    ) -> CapabilityCacheStoreResult:
        key = capability_cache_key(kind, identity)
        started = time.monotonic()
        if not self.enabled:
            return CapabilityCacheStoreResult(
                stored=False,
                key=key,
                reason="cache disabled",
                metrics={
                    "stored": False,
                    "store_ms": round((time.monotonic() - started) * 1000, 3),
                    "bytes_written": 0,
                },
            )
        try:
            self._ensure_marker()
        except (OSError, ValueError) as exc:
            return CapabilityCacheStoreResult(
                stored=False,
                key=key,
                reason=f"cache unavailable: {exc}",
                metrics={
                    "stored": False,
                    "store_ms": round((time.monotonic() - started) * 1000, 3),
                    "bytes_written": 0,
                },
            )
        with cache_access_lock(self.cache_dir, shared=True):
            path = self._entry_path(kind, key)
            if path.exists():
                return CapabilityCacheStoreResult(
                    stored=False,
                    key=key,
                    reason="cache entry already exists and was left untouched",
                    metrics={
                        "stored": False,
                        "store_ms": round((time.monotonic() - started) * 1000, 3),
                        "bytes_written": 0,
                    },
                )
            envelope = {
                "schema_version": CAPABILITY_CACHE_SCHEMA_VERSION,
                "namespace": CAPABILITY_CACHE_NAMESPACE,
                "kind": kind,
                "key": key,
                "identity_sha256": canonical_sha256(identity),
                "identity": identity,
                "payload": payload,
            }
            try:
                ensure_dir(path.parent)
                _atomic_write_json(path, envelope)
            except OSError as exc:
                return CapabilityCacheStoreResult(
                    stored=False,
                    key=key,
                    reason="cache store failed",
                    error=str(exc),
                    metrics={
                        "stored": False,
                        "store_ms": round((time.monotonic() - started) * 1000, 3),
                        "bytes_written": 0,
                    },
                )
            bytes_written = path.stat().st_size if path.is_file() else 0
            return CapabilityCacheStoreResult(
                stored=True,
                key=key,
                reason="stored",
                metrics={
                    "stored": True,
                    "store_ms": round((time.monotonic() - started) * 1000, 3),
                    "bytes_written": bytes_written,
                },
            )


def _atomic_write_json(path: Path, payload: dict[str, Any]) -> None:
    data = (json.dumps(payload, indent=2, sort_keys=True, ensure_ascii=False) + "\n").encode(
        "utf-8"
    )
    ensure_dir(path.parent)
    fd, temp_name = tempfile.mkstemp(
        prefix=path.name + ".", suffix=".tmp", dir=path.parent
    )
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_name, path)
    except BaseException:
        try:
            os.unlink(temp_name)
        except OSError:
            pass
        raise
