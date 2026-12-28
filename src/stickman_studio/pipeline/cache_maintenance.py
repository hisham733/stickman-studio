"""Centralized read-only inventory, verification, planning and safe cleanup.

Default commands are read-only. ``clean --apply`` requires an explicit cleanup
policy and only removes entries in ownership-verified namespaces that have
reliable shared access-lock coordination.
"""

from __future__ import annotations

import argparse
import fcntl
import json
import os
import stat
import subprocess
import sys
import time
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from ..utils.files import atomic_write_json, ensure_dir
from .cache_locks import cache_access_lock, probe_access_lock
from .manifest import ManifestError, canonical_sha256, load_manifest, validate_manifest

MAINTENANCE_SCHEMA_VERSION = "1.0"
DEFAULT_CACHE_ROOT_RELATIVE = (".cache", "stickman-studio")
CANONICAL_NAMESPACES: tuple[str, ...] = (
    "bundles",
    "stills-v1",
    "stills-v2",
    "stills-v3",
    "review-pages",
    "review-sheets-legacy",
    "audio-validation",
    "audio-master",
    "video-only",
    "final-mux",
    "capabilities",
)
NAMESPACE_ALIASES: dict[str, tuple[str, ...]] = {
    "stills": ("stills-v1", "stills-v2", "stills-v3"),
    "review": ("review-pages", "review-sheets-legacy"),
    "audio": ("audio-validation", "audio-master"),
    "video": ("video-only", "final-mux"),
}
CLEANUP_MODE_APPLY = "apply"
CLEANUP_MODE_REPORT_ONLY = "report_only"
CLEANUP_REPORT_ONLY_REASONS = {
    "bundles": "no_active_reader_lease_for_serve_url_consumers",
}
ENTRY_TIMESTAMP_SOURCES = ("manifest_created_at", "filesystem_mtime")

_READONLY_OPEN_FLAGS = os.O_RDONLY


class MaintenanceError(RuntimeError):
    code = "cache_maintenance_error"


def _utc_iso(timestamp: float | None) -> str | None:
    if timestamp is None:
        return None
    try:
        return datetime.fromtimestamp(timestamp, UTC).isoformat(timespec="milliseconds")
    except (OSError, OverflowError, ValueError):
        return None


def _parse_iso(value: Any) -> float | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return parsed.timestamp()


def _safe_json_read(path: Path) -> Any:
    try:
        fd = os.open(path, _READONLY_OPEN_FLAGS)
        with os.fdopen(fd, "r", encoding="utf-8") as handle:
            return json.load(handle)
    except (OSError, json.JSONDecodeError, UnicodeDecodeError):
        return None


def _is_within(path: Path, root: Path) -> bool:
    try:
        resolved = path.resolve(strict=False)
        resolved_root = root.resolve(strict=False)
    except OSError:
        return False
    return resolved == resolved_root or resolved.is_relative_to(resolved_root)


def _resolve_within(path: Path, root: Path) -> Path | None:
    try:
        if path.is_symlink():
            return None
        resolved = path.resolve(strict=False)
        root_resolved = root.resolve(strict=False)
    except OSError:
        return None
    if resolved != root_resolved and not resolved.is_relative_to(root_resolved):
        return None
    return resolved


def _safe_child_path(base: Path, relative: str) -> Path | None:
    if not relative or "\x00" in relative:
        return None
    candidate = Path(relative)
    if candidate.is_absolute() or ".." in candidate.parts:
        return None
    resolved_base = base.resolve(strict=False)
    child = (base / candidate).resolve(strict=False)
    if child != resolved_base and not child.is_relative_to(resolved_base):
        return None
    return child


def _path_metadata(path: Path) -> tuple[int, int, int, int]:
    try:
        info = path.lstat()
    except OSError:
        return (0, 0, 0, 0)
    physical = getattr(info, "st_blocks", 0) * 512
    return (info.st_size, physical, info.st_mtime_ns, info.st_ctime_ns)


def _entry_tree_signature(
    path: Path,
) -> tuple[dict[str, Any], int, int, int, bool, str | None]:
    records: list[dict[str, Any]] = []
    logical = 0
    physical = 0
    file_count = 0
    has_symlink = False
    error: str | None = None
    try:
        info = path.lstat()
    except OSError as exc:
        return (
            {"path": str(path), "error": "unreadable"},
            0,
            0,
            0,
            False,
            f"unreadable:{type(exc).__name__}",
        )
    if stat.S_ISLNK(info.st_mode):
        has_symlink = True
        records.append({"path": ".", "kind": "symlink", "target_sha256": "symlink"})
    elif stat.S_ISREG(info.st_mode):
        logical = info.st_size
        physical = getattr(info, "st_blocks", 0) * 512
        file_count = 1
        records.append(
            {
                "path": ".",
                "kind": "file",
                "size": info.st_size,
                "mtime_ns": info.st_mtime_ns,
                "ctime_ns": info.st_ctime_ns,
                "ino": info.st_ino,
            }
        )
    elif stat.S_ISDIR(info.st_mode):
        stack: list[tuple[Path, str]] = [(path, "")]
        while stack:
            current, relative = stack.pop()
            try:
                with os.scandir(current) as iterator:
                    children = sorted(
                        list(iterator), key=lambda item: item.name
                    )
            except OSError as exc:
                error = f"unreadable_dir:{type(exc).__name__}"
                break
            for child in children:
                rel = f"{relative}/{child.name}" if relative else child.name
                child_path = Path(child.path)
                try:
                    child_info = child_path.lstat()
                except OSError:
                    error = "unreadable_file"
                    break
                if stat.S_ISLNK(child_info.st_mode):
                    has_symlink = True
                    records.append({"path": rel, "kind": "symlink"})
                elif stat.S_ISDIR(child_info.st_mode):
                    records.append({"path": rel, "kind": "dir"})
                    stack.append((child_path, rel))
                elif stat.S_ISREG(child_info.st_mode):
                    file_count += 1
                    logical += child_info.st_size
                    physical += getattr(child_info, "st_blocks", 0) * 512
                    records.append(
                        {
                            "path": rel,
                            "kind": "file",
                            "size": child_info.st_size,
                            "mtime_ns": child_info.st_mtime_ns,
                            "ctime_ns": child_info.st_ctime_ns,
                            "ino": child_info.st_ino,
                        }
                    )
                else:
                    records.append({"path": rel, "kind": "special"})
    else:
        records.append({"path": ".", "kind": "special"})
    records.sort(key=lambda item: str(item.get("path")))
    stable_records = [
        {key: value for key, value in record.items() if key != "ctime_ns"}
        for record in records
    ]
    return (
        {
            "path": str(path),
            "record_count": len(records),
            "records_sha256": canonical_sha256(records),
            "stable_records_sha256": canonical_sha256(stable_records),
        },
        logical,
        physical,
        file_count,
        has_symlink,
        error or ("symlink_present" if has_symlink else None),
    )


def _validate_marker(
    marker_path: Path,
    *,
    owner: str,
    schema_version: str = "1.0",
    namespace: str | None = None,
    namespace_prefix: str | None = None,
) -> tuple[bool, str]:
    try:
        info = marker_path.lstat()
    except OSError:
        return False, "marker_missing"
    if stat.S_ISLNK(info.st_mode) or not marker_path.is_file():
        return False, "marker_not_regular_file"
    raw = _safe_json_read(marker_path)
    if not isinstance(raw, dict):
        return False, "marker_unreadable"
    if raw.get("owner") != owner:
        return False, "marker_owner_mismatch"
    if str(raw.get("schema_version", "")) != schema_version:
        return False, "marker_schema_mismatch"
    if namespace is not None and raw.get("namespace") != namespace:
        return False, "marker_namespace_mismatch"
    if namespace_prefix is not None:
        marker_ns = raw.get("namespace")
        if not isinstance(marker_ns, str) or not marker_ns.startswith(namespace_prefix):
            return False, "marker_namespace_mismatch"
    return True, "ok"


@dataclass
class CachePolicy:
    max_total_bytes: int | None = None
    max_namespace_bytes: dict[str, int] = field(default_factory=dict)
    max_entry_age_days: float | None = None
    min_retention_days: float | None = None
    max_namespace_entries: dict[str, int] = field(default_factory=dict)
    stale_staging_age_hours: float | None = None
    eviction_order: str = "oldest-first"
    pins: list[dict[str, Any]] = field(default_factory=list)
    pin_files: list[Path] = field(default_factory=list)
    reference_files: list[Path] = field(default_factory=list)

    def __post_init__(self) -> None:
        if self.eviction_order not in ("oldest-first", "lru"):
            raise MaintenanceError(f"invalid eviction order: {self.eviction_order}")
        for label, value in (
            ("max_total_bytes", self.max_total_bytes),
            ("max_entry_age_days", self.max_entry_age_days),
            ("min_retention_days", self.min_retention_days),
            ("stale_staging_age_hours", self.stale_staging_age_hours),
        ):
            if value is not None and value < 0:
                raise MaintenanceError(f"{label} must be non-negative")
        for selector, value in list(self.max_namespace_bytes.items()):
            if value < 0:
                raise MaintenanceError(f"max_namespace_bytes[{selector!r}] must be non-negative")
        for selector, value in list(self.max_namespace_entries.items()):
            if value < 0:
                raise MaintenanceError(
                    f"max_namespace_entries[{selector!r}] must be non-negative"
                )

    def has_constraints(self) -> bool:
        return any(
            (
                self.max_total_bytes is not None,
                bool(self.max_namespace_bytes),
                self.max_entry_age_days is not None,
                bool(self.max_namespace_entries),
                self.stale_staging_age_hours is not None,
            )
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "max_total_bytes": self.max_total_bytes,
            "max_namespace_bytes": dict(self.max_namespace_bytes),
            "max_entry_age_days": self.max_entry_age_days,
            "min_retention_days": self.min_retention_days,
            "max_namespace_entries": dict(self.max_namespace_entries),
            "stale_staging_age_hours": self.stale_staging_age_hours,
            "eviction_order": self.eviction_order,
            "pins": [dict(item) for item in self.pins],
            "pin_files": [str(Path(item).expanduser().resolve()) for item in self.pin_files],
            "reference_files": [
                str(Path(item).expanduser().resolve()) for item in self.reference_files
            ],
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> CachePolicy:
        if not isinstance(data, dict):
            raise MaintenanceError("policy must be a JSON object")
        return cls(
            max_total_bytes=(
                int(data["max_total_bytes"])
                if data.get("max_total_bytes") is not None
                else None
            ),
            max_namespace_bytes={
                str(key): int(value)
                for key, value in (data.get("max_namespace_bytes") or {}).items()
            },
            max_entry_age_days=(
                float(data["max_entry_age_days"])
                if data.get("max_entry_age_days") is not None
                else None
            ),
            min_retention_days=(
                float(data["min_retention_days"])
                if data.get("min_retention_days") is not None
                else None
            ),
            max_namespace_entries={
                str(key): int(value)
                for key, value in (data.get("max_namespace_entries") or {}).items()
            },
            stale_staging_age_hours=(
                float(data["stale_staging_age_hours"])
                if data.get("stale_staging_age_hours") is not None
                else None
            ),
            eviction_order=str(data.get("eviction_order") or "oldest-first"),
            pins=[
                dict(item)
                for item in (data.get("pins") or [])
                if isinstance(item, dict)
            ],
            pin_files=[Path(str(item)) for item in (data.get("pin_files") or [])],
            reference_files=[
                Path(str(item)) for item in (data.get("reference_files") or [])
            ],
        )


@dataclass
class SourceSpec:
    source_id: str
    namespace_base: str
    root: Path
    layout: str
    marker_path: Path
    marker_ok: bool
    marker_reason: str
    present: bool
    entries_dir: Path
    temp_dirs: tuple[Path, ...]
    trash_dir: Path
    locks_dir: Path | None
    access_lock_root: Path
    cleanup_mode: str
    cleanup_reason: str | None
    staging_namespace: str | None = None
    lock_style: str = "none"
    extra_temp_dirs: bool = False


@dataclass
class EntryRecord:
    namespace: str
    source_id: str
    path: Path
    key: str
    kind: str
    layout: str
    logical_bytes: int
    physical_bytes: int
    file_count: int
    created_at: float | None
    created_at_source: str
    mtime_ns: int
    last_use: float | None = None
    last_use_source: str | None = None
    version: str | None = None
    legacy: bool = False
    valid_light: bool = True
    invalid_reason: str | None = None
    valid_deep: bool | None = None
    deep_reason: str | None = None
    symlink: bool = False
    orphaned: bool = False
    signature_hash: str = ""
    signature_summary: dict[str, Any] = field(default_factory=dict)
    manifest_meta: dict[str, Any] = field(default_factory=dict)
    protected_reasons: tuple[str, ...] = ()
    active_lock: bool = False
    active_lock_reason: str | None = None
    cleanup_mode: str = CLEANUP_MODE_APPLY
    cleanup_reason: str | None = None

    @property
    def is_staging(self) -> bool:
        return self.kind in {"staging", "trash"}

    def age_seconds(self, now: float) -> float | None:
        if self.created_at is None:
            return None
        return max(0.0, now - self.created_at)

    def to_dict(self) -> dict[str, Any]:
        return {
            "namespace": self.namespace,
            "source_id": self.source_id,
            "path": str(self.path),
            "key": self.key,
            "kind": self.kind,
            "layout": self.layout,
            "logical_bytes": self.logical_bytes,
            "physical_bytes": self.physical_bytes,
            "file_count": self.file_count,
            "created_at": _utc_iso(self.created_at),
            "created_at_unix": self.created_at,
            "created_at_source": self.created_at_source,
            "last_use": _utc_iso(self.last_use),
            "last_use_source": self.last_use_source,
            "version": self.version,
            "legacy": self.legacy,
            "valid_light": self.valid_light,
            "invalid_reason": self.invalid_reason,
            "valid_deep": self.valid_deep,
            "deep_reason": self.deep_reason,
            "symlink": self.symlink,
            "orphaned": self.orphaned,
            "signature_hash": self.signature_hash,
            "protected_reasons": list(self.protected_reasons),
            "active_lock": self.active_lock,
            "active_lock_reason": self.active_lock_reason,
            "cleanup_mode": self.cleanup_mode,
            "cleanup_reason": self.cleanup_reason,
        }


@dataclass
class ScanResult:
    sources: list[SourceSpec]
    entries: list[EntryRecord]
    unmanaged: list[dict[str, Any]]
    scan_ms: float
    access_locks: dict[str, str] = field(default_factory=dict)
    scan_errors: list[str] = field(default_factory=list)


@dataclass
class PlanAction:
    namespace: str
    path: Path
    key: str
    kind: str
    reason: str
    logical_bytes: int
    physical_bytes: int
    signature_hash: str
    created_at: float | None
    created_at_source: str
    last_use: float | None
    last_use_source: str | None
    source_id: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "namespace": self.namespace,
            "path": str(self.path),
            "key": self.key,
            "kind": self.kind,
            "reason": self.reason,
            "logical_bytes": self.logical_bytes,
            "physical_bytes": self.physical_bytes,
            "signature_hash": self.signature_hash,
            "created_at": _utc_iso(self.created_at),
            "created_at_unix": self.created_at,
            "created_at_source": self.created_at_source,
            "last_use": _utc_iso(self.last_use),
            "last_use_source": self.last_use_source,
            "source_id": self.source_id,
        }


def _expand_namespace_selector(selector: str) -> tuple[str, ...]:
    if selector in NAMESPACE_ALIASES:
        return NAMESPACE_ALIASES[selector]
    if selector in CANONICAL_NAMESPACES:
        return (selector,)
    return (selector,)


def _namespace_matches(namespace: str, selector: str) -> bool:
    return namespace in _expand_namespace_selector(selector)


class CacheMaintenance:
    def __init__(
        self,
        *,
        project_root: Path | None = None,
        cache_root: Path | None = None,
        review_roots: tuple[Path, ...] = (),
    ) -> None:
        self.project_root = (
            Path(project_root).expanduser().resolve()
            if project_root is not None
            else Path.cwd().resolve()
        )
        requested_cache_root = (
            Path(cache_root).expanduser()
            if cache_root is not None
            else (
                self.project_root
                / DEFAULT_CACHE_ROOT_RELATIVE[0]
                / DEFAULT_CACHE_ROOT_RELATIVE[1]
            )
        )
        self.cache_root_symlink = requested_cache_root.is_symlink()
        self.cache_root_original = requested_cache_root
        self.cache_root = requested_cache_root.resolve()
        self.protected_root_reason = self._protected_root_violation()
        self._explicit_review_roots: list[Path] = []
        for root in review_roots:
            resolved = Path(root).expanduser()
            if resolved.is_symlink():
                continue
            resolved = resolved.resolve()
            if resolved not in self._explicit_review_roots:
                self._explicit_review_roots.append(resolved)
        self.review_roots: tuple[Path, ...] = ()
        self._refresh_review_roots()
        self._scan_cache: ScanResult | None = None
        self._protection_cache: ProtectionIndex | None = None

    def _protected_root_violation(self) -> str | None:
        protected_paths = [
            self.project_root / relative
            for relative in (
                ".git",
                "node_modules",
                "remotion-entry/node_modules",
                "remotion-entry/src",
                "out",
                "productions",
                "projects",
                "reports",
                "remotion_public",
            )
        ]
        for protected in protected_paths:
            protected_resolved = protected.resolve(strict=False)
            if self.cache_root == protected_resolved or self.cache_root.is_relative_to(
                protected_resolved
            ):
                return f"cache_root_inside_protected_path:{protected.name}"
        return None

    def _refresh_review_roots(self) -> None:
        roots = list(self._explicit_review_roots)
        default_reviews = self.cache_root / "reviews"
        if (
            default_reviews.is_dir()
            and not default_reviews.is_symlink()
            and self.protected_root_reason is None
            and not self.cache_root_symlink
        ):
            try:
                with os.scandir(default_reviews) as iterator:
                    children = sorted(
                        (
                            Path(item.path).resolve()
                            for item in iterator
                            if item.is_dir(follow_symlinks=False)
                            and not item.is_symlink()
                        ),
                        key=str,
                    )
            except OSError:
                children = []
            for child in children:
                if child not in roots:
                    roots.append(child)
        self.review_roots = tuple(roots)

    def _source_specs(self) -> list[SourceSpec]:
        sources: list[SourceSpec] = []
        cache_root = self.cache_root
        unsafe_root_reason: str | None = None
        if self.cache_root_symlink:
            unsafe_root_reason = "cache_root_symlink_rejected"
        elif self.protected_root_reason is not None:
            unsafe_root_reason = self.protected_root_reason

        def add_source(
            *,
            source_id: str,
            namespace_base: str,
            root: Path,
            layout: str,
            marker_path: Path,
            marker_ok: bool,
            marker_reason: str,
            entries_rel: str,
            temp_rels: tuple[str, ...],
            trash_rel: str,
            locks_rel: str | None,
            access_lock_root: Path,
            cleanup_mode: str,
            cleanup_reason: str | None,
            staging_namespace: str | None = None,
            lock_style: str = "none",
            extra_temp_rels: tuple[str, ...] = (),
        ) -> None:
            present = root.is_dir() and not root.is_symlink()
            if unsafe_root_reason is not None:
                present = False
                marker_ok = False
                marker_reason = unsafe_root_reason
            sources.append(
                SourceSpec(
                    source_id=source_id,
                    namespace_base=namespace_base,
                    root=root,
                    layout=layout,
                    marker_path=marker_path,
                    marker_ok=marker_ok,
                    marker_reason=marker_reason,
                    present=present,
                    entries_dir=root / entries_rel,
                    temp_dirs=tuple(root / rel for rel in temp_rels)
                    + tuple(root / rel for rel in extra_temp_rels),
                    trash_dir=root / trash_rel,
                    locks_dir=root / locks_rel if locks_rel is not None else None,
                    access_lock_root=access_lock_root,
                    cleanup_mode=cleanup_mode,
                    cleanup_reason=cleanup_reason,
                    staging_namespace=staging_namespace,
                    lock_style=lock_style,
                )
            )

        # Prepared Remotion bundles — writer per-key lock, no active reader lease.
        bundles_root = cache_root / "bundles"
        ok, reason = _validate_marker(
            bundles_root / ".stickman-bundles-cache.json",
            owner="stickman-studio:bundles-cache",
            namespace="stickman-bundles-v1",
        )
        add_source(
            source_id="bundles",
            namespace_base="bundles",
            root=bundles_root,
            layout="bundle",
            marker_path=bundles_root / ".stickman-bundles-cache.json",
            marker_ok=ok,
            marker_reason=reason,
            entries_rel="entries",
            temp_rels=("tmp",),
            trash_rel="trash",
            locks_rel="locks",
            access_lock_root=bundles_root,
            cleanup_mode=CLEANUP_MODE_REPORT_ONLY,
            cleanup_reason=CLEANUP_REPORT_ONLY_REASONS["bundles"],
            lock_style="bundle_file_lock",
        )

        # Stage 3 stills cache (v1/v2/v3 share one physical owned root).
        stills_root = cache_root / "stills-cache"
        marker_path = stills_root / ".stickman-stills-cache.json"
        ok, reason = _validate_marker(
            marker_path,
            owner="stickman-studio:stills-cache",
            namespace_prefix="stickman-stills-",
        )
        marker_ns = None
        if marker_path.is_file():
            raw_marker = _safe_json_read(marker_path)
            if isinstance(raw_marker, dict) and isinstance(raw_marker.get("namespace"), str):
                marker_ns = raw_marker["namespace"]
        staging_ns = {
            "stickman-stills-v1": "stills-v1",
            "stickman-stills-v2": "stills-v2",
            "stickman-stills-v3": "stills-v3",
        }.get(marker_ns if isinstance(marker_ns, str) else "", "stills-v3")
        add_source(
            source_id="stills",
            namespace_base="stills",
            root=stills_root,
            layout="stills",
            marker_path=marker_path,
            marker_ok=ok,
            marker_reason=reason,
            entries_rel="entries",
            temp_rels=("tmp",),
            trash_rel="trash",
            locks_rel="locks",
            access_lock_root=stills_root,
            cleanup_mode=CLEANUP_MODE_APPLY,
            cleanup_reason=None,
            staging_namespace=staging_ns,
            lock_style="access_lock",
        )

        # Review workspaces: page cache and legacy whole-sheet cache.
        for index, review_root in enumerate(self.review_roots):
            review_marker = review_root / ".stickman-stills-review.json"
            review_ok, review_reason = _validate_marker(
                review_marker,
                owner="stickman-studio:review",
            )
            page_root = review_root / "page-cache"
            page_marker = page_root / ".stickman-review-page-cache.json"
            if page_marker.is_file():
                page_ok, page_reason = _validate_marker(
                    page_marker,
                    owner="stickman-studio:review-page-cache",
                    namespace="stickman-review-pages-v1",
                )
                page_marker_ok = page_ok and review_ok
                effective_page_marker = page_marker
                effective_page_reason = page_reason if review_ok else review_reason
            elif page_root.is_dir() and not page_root.is_symlink():
                page_entries = page_root / "entries"
                has_page_entries = False
                if page_entries.is_dir() and not page_entries.is_symlink():
                    try:
                        with os.scandir(page_entries) as iterator:
                            has_page_entries = next(iterator, None) is not None
                    except OSError:
                        has_page_entries = True
                if has_page_entries:
                    page_marker_ok = False
                    effective_page_marker = page_marker
                    effective_page_reason = "page_cache_marker_missing"
                else:
                    page_marker_ok = review_ok
                    effective_page_marker = review_marker
                    effective_page_reason = review_reason
            else:
                page_marker_ok = False
                effective_page_marker = page_marker
                effective_page_reason = "page_cache_root_missing"
            add_source(
                source_id=f"review-pages:{index}:{review_root.name}",
                namespace_base="review-pages",
                root=page_root,
                layout="page",
                marker_path=effective_page_marker,
                marker_ok=page_marker_ok,
                marker_reason=effective_page_reason,
                entries_rel="entries",
                temp_rels=("tmp",),
                trash_rel="trash",
                locks_rel="locks",
                access_lock_root=review_root,
                cleanup_mode=CLEANUP_MODE_APPLY,
                cleanup_reason=None,
                lock_style="fcntl_per_key",
                extra_temp_rels=("fallback",),
            )
            add_source(
                source_id=f"review-legacy:{index}:{review_root.name}",
                namespace_base="review-sheets-legacy",
                root=review_root / "sheet-cache",
                layout="review_legacy",
                marker_path=review_marker,
                marker_ok=review_ok,
                marker_reason=review_reason,
                entries_rel="entries",
                temp_rels=(),
                trash_rel="trash",
                locks_rel=None,
                access_lock_root=review_root,
                cleanup_mode=CLEANUP_MODE_APPLY,
                cleanup_reason=None,
                lock_style="access_lock",
                extra_temp_rels=("fallback",),
            )

        # Stage 5 audio validation/master caches (report-only until reader leases).
        audio_root = cache_root / "audio"
        audio_marker = audio_root / ".stickman-stills-audio.json"
        ok, reason = _validate_marker(
            audio_marker, owner="stickman-studio:audio", schema_version="1.0"
        )
        add_source(
            source_id="audio-validation",
            namespace_base="audio-validation",
            root=audio_root,
            layout="audio_validation",
            marker_path=audio_marker,
            marker_ok=ok,
            marker_reason=reason,
            entries_rel="validations/entries",
            temp_rels=(),
            trash_rel="trash",
            locks_rel=None,
            access_lock_root=audio_root,
            cleanup_mode=CLEANUP_MODE_APPLY,
            cleanup_reason=None,
            lock_style="access_lock",
        )
        add_source(
            source_id="audio-master",
            namespace_base="audio-master",
            root=audio_root,
            layout="audio_master",
            marker_path=audio_marker,
            marker_ok=ok,
            marker_reason=reason,
            entries_rel="masters/entries",
            temp_rels=("tmp",),
            trash_rel="trash",
            locks_rel=None,
            access_lock_root=audio_root,
            cleanup_mode=CLEANUP_MODE_APPLY,
            cleanup_reason=None,
            lock_style="access_lock",
        )

        # Stage 6 video-only cache; exclude nested final-mux from its scan.
        video_root = cache_root / "video"
        video_marker = video_root / ".stickman-video-cache.json"
        ok, reason = _validate_marker(
            video_marker,
            owner="stickman-studio:video-cache",
            namespace="stickman-video-v1",
        )
        add_source(
            source_id="video-only",
            namespace_base="video-only",
            root=video_root,
            layout="video",
            marker_path=video_marker,
            marker_ok=ok,
            marker_reason=reason,
            entries_rel="entries",
            temp_rels=("tmp",),
            trash_rel="trash",
            locks_rel="locks",
            access_lock_root=video_root,
            cleanup_mode=CLEANUP_MODE_APPLY,
            cleanup_reason=None,
            lock_style="fcntl_per_key",
        )

        # Stage 6 final-mux cache.
        mux_root = video_root / "final-mux"
        mux_marker = mux_root / ".stickman-final-mux-cache.json"
        ok, reason = _validate_marker(
            mux_marker,
            owner="stickman-studio:final-mux-cache",
            namespace="stickman-final-mux-v1",
        )
        add_source(
            source_id="final-mux",
            namespace_base="final-mux",
            root=mux_root,
            layout="final_mux",
            marker_path=mux_marker,
            marker_ok=ok,
            marker_reason=reason,
            entries_rel="entries",
            temp_rels=("tmp",),
            trash_rel="trash",
            locks_rel="locks",
            access_lock_root=mux_root,
            cleanup_mode=CLEANUP_MODE_APPLY,
            cleanup_reason=None,
            lock_style="fcntl_per_key",
        )

        # Persistent capability caches (envelope JSON files).
        cap_root = cache_root / "capabilities"
        cap_marker = cap_root / ".stickman-capabilities-cache.json"
        ok, reason = _validate_marker(
            cap_marker,
            owner="stickman-studio:capabilities-cache",
            namespace="stickman-capabilities-v1",
        )
        add_source(
            source_id="capabilities",
            namespace_base="capabilities",
            root=cap_root,
            layout="capability",
            marker_path=cap_marker,
            marker_ok=ok,
            marker_reason=reason,
            entries_rel="entries",
            temp_rels=("tmp",),
            trash_rel="trash",
            locks_rel=None,
            access_lock_root=cap_root,
            cleanup_mode=CLEANUP_MODE_APPLY,
            cleanup_reason=None,
            lock_style="access_lock",
        )
        return sources

    def _scan_unmanaged(self) -> list[dict[str, Any]]:
        candidates: list[tuple[str, Path, str]] = [
            ("tool_cache", self.project_root / ".cache" / "webpack", "external_compiler_cache"),
            ("tool_cache", self.project_root / ".cache" / "rspack", "external_compiler_cache"),
            (
                "tool_cache",
                self.project_root / "remotion-entry" / ".cache",
                "external_stage2_tool_cache",
            ),
            (
                "tool_install",
                self.project_root / ".remotion",
                "remotion_browser_installation",
            ),
            (
                "tool_install",
                self.project_root / "remotion-entry" / ".remotion",
                "remotion_browser_installation",
            ),
            ("dependencies", self.project_root / "node_modules", "node_modules"),
            (
                "dependencies",
                self.project_root / "remotion-entry" / "node_modules",
                "node_modules",
            ),
            ("environment", self.project_root / ".venv", "python_environment"),
            (
                "production_workspace",
                self.cache_root / "production",
                "production_workspaces",
            ),
            (
                "production_workspace",
                self.cache_root / "stills-runs",
                "stage3_run_workspaces",
            ),
        ]
        for review_root in self.review_roots:
            candidates.append(
                ("user_workspace", review_root, "review_workspace_with_ledger_and_reports")
            )
        for relative in (
            "projects",
            "out",
            "reports",
            "productions",
            "remotion_public",
        ):
            candidates.append(
                ("user_content", self.project_root / relative, "user_or_approved_files")
            )
        known_cache_children = {
            "bundles",
            "stills-cache",
            "audio",
            "video",
            "capabilities",
            "reviews",
            "production",
            "stills-runs",
            "maintenance",
        }
        if (
            self.cache_root.is_dir()
            and not self.cache_root.is_symlink()
            and not self.cache_root_symlink
            and self.protected_root_reason is None
        ):
            try:
                with os.scandir(self.cache_root) as iterator:
                    for item in sorted(iterator, key=lambda entry: entry.name):
                        if item.name in known_cache_children or item.name == "pins.json":
                            continue
                        child = Path(item.path)
                        if child.is_symlink():
                            continue
                        candidates.append(
                            (
                                "unknown_cache_content",
                                child,
                                "unrecognized_namespace_never_modified",
                            )
                        )
            except OSError:
                pass
        result: list[dict[str, Any]] = []
        seen: set[Path] = set()
        for category, path, reason in candidates:
            resolved = path.expanduser()
            if not resolved.exists() or resolved.is_symlink():
                continue
            canonical = resolved.resolve()
            if canonical in seen:
                continue
            seen.add(canonical)
            logical = 0
            physical = 0
            try:
                for current, dirnames, filenames in os.walk(
                    canonical, followlinks=False
                ):
                    dirnames[:] = sorted(
                        item
                        for item in dirnames
                        if not (Path(current) / item).is_symlink()
                    )
                    for filename in filenames:
                        candidate = Path(current) / filename
                        try:
                            info = candidate.lstat()
                        except OSError:
                            continue
                        if stat.S_ISREG(info.st_mode):
                            logical += info.st_size
                            physical += getattr(info, "st_blocks", 0) * 512
            except OSError:
                pass
            result.append(
                {
                    "category": category,
                    "path": str(canonical),
                    "reason": reason,
                    "managed": False,
                    "logical_bytes": logical,
                    "physical_bytes": physical,
                }
            )
        return result

    def _entry_active_lock(
        self, source: SourceSpec, entry_path: Path, key: str
    ) -> tuple[bool, str | None]:
        if source.locks_dir is None:
            return False, None
        lock_path = source.locks_dir / f"{key}.lock"
        try:
            info = lock_path.lstat()
        except OSError:
            return False, None
        if stat.S_ISLNK(info.st_mode) or not lock_path.is_file():
            return True, "lock_entry_unverifiable"
        if source.lock_style == "bundle_file_lock":
            raw = _safe_json_read(lock_path)
            if not isinstance(raw, dict):
                return True, "lock_file_unverifiable"
            pid = raw.get("pid")
            created = _parse_iso(raw.get("created_at"))
            age = time.time() - created if created is not None else None
            if isinstance(pid, int) and not isinstance(pid, bool):
                try:
                    os.kill(pid, 0)
                    alive = True
                except ProcessLookupError:
                    alive = False
                except PermissionError:
                    alive = True
                if alive:
                    return True, "bundle_writer_lock_active"
                return False, None
            if age is None:
                return True, "lock_file_unverifiable"
            if age < 3600:
                return True, "bundle_lock_recent_unverified"
            return False, None
        try:
            handle = lock_path.open("r", encoding="utf-8")
        except OSError:
            return True, "lock_file_unverifiable"
        try:
            try:
                fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                return True, "per_key_lock_active"
            except OSError:
                return True, "lock_file_unverifiable"
            else:
                try:
                    fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
                except OSError:
                    pass
                return False, None
        finally:
            handle.close()

    def _entry_timestamps(
        self, manifest: dict[str, Any] | None, path: Path
    ) -> tuple[float | None, str, float | None, str | None]:
        created_at: float | None = None
        source = "filesystem_mtime"
        last_use: float | None = None
        last_use_source: str | None = None
        if isinstance(manifest, dict):
            created_raw = manifest.get("created_at")
            if created_raw is None and isinstance(manifest.get("metadata"), dict):
                created_raw = manifest["metadata"].get("created_at")
            parsed = _parse_iso(created_raw)
            if parsed is not None:
                created_at = parsed
                source = "manifest_created_at"
            metadata = manifest.get("metadata")
            for container in (
                manifest,
                metadata if isinstance(metadata, dict) else None,
                metadata.get("provenance")
                if isinstance(metadata, dict)
                and isinstance(metadata.get("provenance"), dict)
                else None,
            ):
                if not isinstance(container, dict):
                    continue
                for key in ("last_used_at", "last_used", "last_access_at"):
                    parsed_use = _parse_iso(container.get(key))
                    if parsed_use is not None:
                        last_use = parsed_use
                        last_use_source = "entry_metadata"
                        break
                if last_use is not None:
                    break
        if created_at is None:
            try:
                created_at = path.lstat().st_mtime
            except OSError:
                created_at = None
            source = "filesystem_mtime"
        return created_at, source, last_use, last_use_source

    def _base_entry(
        self,
        *,
        source: SourceSpec,
        namespace: str,
        path: Path,
        key: str,
        kind: str,
        layout: str,
    ) -> EntryRecord:
        summary, logical, physical, file_count, has_symlink, sig_error = (
            _entry_tree_signature(path)
        )
        try:
            mtime_ns = path.lstat().st_mtime_ns
        except OSError:
            mtime_ns = 0
        record = EntryRecord(
            namespace=namespace,
            source_id=source.source_id,
            path=path,
            key=key,
            kind=kind,
            layout=layout,
            logical_bytes=logical,
            physical_bytes=physical,
            file_count=file_count,
            created_at=None,
            created_at_source="filesystem_mtime",
            mtime_ns=mtime_ns,
            signature_hash=canonical_sha256(
                {
                    "path": str(path),
                    "logical": logical,
                    "physical": physical,
                    "file_count": file_count,
                    "summary": summary,
                }
            ),
            signature_summary=summary,
            symlink=has_symlink,
            cleanup_mode=source.cleanup_mode,
            cleanup_reason=source.cleanup_reason,
        )
        if sig_error is not None:
            record.valid_light = False
            record.invalid_reason = sig_error
        if not source.marker_ok:
            record.valid_light = False
            record.invalid_reason = f"namespace_owner_unverified:{source.marker_reason}"
        return record

    def _validate_light_entry(
        self, source: SourceSpec, record: EntryRecord
    ) -> None:
        path = record.path
        if record.kind != "entry":
            return
        if record.symlink:
            record.valid_light = False
            record.invalid_reason = "symlink_entry"
            return
        if source.layout == "capability":
            raw = _safe_json_read(path)
            if not isinstance(raw, dict):
                record.valid_light = False
                record.invalid_reason = "invalid_capability_json"
                return
            record.manifest_meta = {
                "cache_key": str(raw.get("key") or ""),
                "namespace": str(raw.get("namespace") or ""),
                "kind": str(raw.get("kind") or ""),
                "last_used_at": raw.get("last_used_at"),
            }
            expected_kind = (
                record.path.parent.parent.name
                if record.path.parent.parent.name != "entries"
                else None
            )
            expected_prefix = record.path.parent.name
            if (
                raw.get("schema_version") != "1.0"
                or raw.get("namespace") != "stickman-capabilities-v1"
                or raw.get("key") != record.key
                or (expected_kind is not None and raw.get("kind") != expected_kind)
                or expected_prefix != record.key[:2]
                or not isinstance(raw.get("identity"), dict)
                or not isinstance(raw.get("payload"), dict)
                or not isinstance(raw.get("identity_sha256"), str)
            ):
                record.valid_light = False
                record.invalid_reason = "invalid_capability_envelope"
            created, csource, last_use, lsource = self._entry_timestamps(raw, path)
            record.created_at = created
            record.created_at_source = csource
            record.last_use = last_use
            record.last_use_source = lsource
            return
        manifest_path = path / "manifest.json"
        if not manifest_path.is_file() or manifest_path.is_symlink():
            record.valid_light = False
            record.invalid_reason = "manifest_missing"
            created, csource, last_use, lsource = self._entry_timestamps(None, path)
            record.created_at = created
            record.created_at_source = csource
            record.last_use = last_use
            record.last_use_source = lsource
            return
        manifest = _safe_json_read(manifest_path)
        if not isinstance(manifest, dict):
            record.valid_light = False
            record.invalid_reason = "manifest_unreadable"
            created, csource, last_use, lsource = self._entry_timestamps(None, path)
            record.created_at = created
            record.created_at_source = csource
            record.last_use = last_use
            record.last_use_source = lsource
            return
        created, csource, last_use, lsource = self._entry_timestamps(manifest, path)
        record.created_at = created
        record.created_at_source = csource
        record.last_use = last_use
        record.last_use_source = lsource
        record.version = None
        record.legacy = False
        if source.layout == "stills":
            metadata_raw = manifest.get("metadata")
            metadata: dict[str, Any] = metadata_raw if isinstance(metadata_raw, dict) else {}
            namespace_value = metadata.get("cache_namespace")
            version_map = {
                "stickman-stills-v1": ("stills-v1", "1.0", True),
                "stickman-stills-v2": ("stills-v2", "2.0", True),
                "stickman-stills-v3": ("stills-v3", "3.0", False),
            }
            if namespace_value in version_map:
                ns, version, legacy = version_map[namespace_value]
                record.namespace = ns
                record.version = version
                record.legacy = legacy
            else:
                record.valid_light = False
                record.invalid_reason = "unknown_stills_cache_namespace"
            if metadata.get("cache_key") != record.key:
                record.valid_light = False
                record.invalid_reason = record.invalid_reason or "manifest_key_mismatch"
            if not (path / "request.json").is_file():
                record.valid_light = False
                record.invalid_reason = record.invalid_reason or "request_json_missing"
            outputs = manifest.get("outputs")
            if not isinstance(outputs, list) or not outputs:
                record.valid_light = False
                record.invalid_reason = record.invalid_reason or "manifest_outputs_missing"
            else:
                for item in outputs:
                    if not isinstance(item, dict) or not isinstance(item.get("path"), str):
                        record.valid_light = False
                        record.invalid_reason = record.invalid_reason or "manifest_output_invalid"
                        break
                    output = _safe_child_path(path, item["path"])
                    if output is None:
                        record.valid_light = False
                        record.invalid_reason = record.invalid_reason or "artifact_path_unsafe"
                        break
                    if not output.is_file() or output.is_symlink():
                        record.valid_light = False
                        record.invalid_reason = record.invalid_reason or "artifact_missing"
                        break
            if (
                not record.valid_light
                and isinstance(namespace_value, str)
                and namespace_value.startswith("stickman-stills-")
            ):
                record.namespace = (
                    {
                        "stickman-stills-v1": "stills-v1",
                        "stickman-stills-v2": "stills-v2",
                        "stickman-stills-v3": "stills-v3",
                    }.get(namespace_value, "stills-v3")
                )
            if not record.valid_light and not record.namespace.startswith("stills-"):
                record.namespace = source.staging_namespace or "stills-v3"
            request = _safe_json_read(path / "request.json")
            request_job = request.get("job") if isinstance(request, dict) else None
            record.manifest_meta = {
                "cache_namespace": namespace_value,
                "cache_key": metadata.get("cache_key"),
                "job_id": metadata.get("job_id"),
                "still_identity_sha256": metadata.get("still_identity_sha256"),
                "shot_identity_sha256": metadata.get("shot_identity_sha256"),
                "input_digest": (
                    request_job.get("input_digest")
                    if isinstance(request_job, dict)
                    else None
                ),
                "output_shas": [
                    str(item.get("sha256"))
                    for item in outputs or []
                    if isinstance(item, dict) and isinstance(item.get("sha256"), str)
                ]
                if isinstance(outputs, list)
                else [],
            }
            return
        if source.layout in ("audio_validation", "audio_master"):
            metadata_raw = manifest.get("metadata")
            metadata = metadata_raw if isinstance(metadata_raw, dict) else {}
            expected_namespace = "stickman-audio-v1"
            expected_kind = (
                "validation" if source.layout == "audio_validation" else "master"
            )
            if (
                metadata.get("cache_namespace") != expected_namespace
                or metadata.get("cache_key") != record.key
                or metadata.get("kind") != expected_kind
            ):
                record.valid_light = False
                record.invalid_reason = "audio_manifest_metadata_mismatch"
            inputs = manifest.get("inputs")
            outputs = manifest.get("outputs")
            if not isinstance(inputs, list) or not inputs:
                record.valid_light = False
                record.invalid_reason = record.invalid_reason or "audio_inputs_missing"
            if not isinstance(outputs, list) or not outputs:
                record.valid_light = False
                record.invalid_reason = record.invalid_reason or "audio_outputs_missing"
            else:
                for item in outputs:
                    if not isinstance(item, dict) or not isinstance(item.get("path"), str):
                        record.valid_light = False
                        record.invalid_reason = record.invalid_reason or "audio_output_invalid"
                        break
                    output = _safe_child_path(path, item["path"])
                    if output is None:
                        record.valid_light = False
                        record.invalid_reason = (
                            record.invalid_reason or "audio_artifact_path_unsafe"
                        )
                        break
                    if not output.is_file() or output.is_symlink():
                        record.valid_light = False
                        record.invalid_reason = record.invalid_reason or "audio_artifact_missing"
                        break
            record.manifest_meta = {
                "cache_key": metadata.get("cache_key"),
                "kind": metadata.get("kind"),
                "output_shas": [
                    str(item.get("sha256"))
                    for item in outputs or []
                    if isinstance(item, dict) and isinstance(item.get("sha256"), str)
                ]
                if isinstance(outputs, list)
                else [],
            }
            return
        if source.layout == "page":
            metadata_raw = manifest.get("metadata")
            metadata = metadata_raw if isinstance(metadata_raw, dict) else {}
            if (
                metadata.get("cache_namespace") != "stickman-review-pages-v1"
                or metadata.get("page_key") != record.key
                or not (path / "identity.json").is_file()
            ):
                record.valid_light = False
                record.invalid_reason = "page_manifest_metadata_mismatch"
            outputs = manifest.get("outputs")
            if not isinstance(outputs, list) or not outputs:
                record.valid_light = False
                record.invalid_reason = record.invalid_reason or "page_outputs_missing"
            else:
                for item in outputs:
                    if not isinstance(item, dict) or not isinstance(item.get("path"), str):
                        record.valid_light = False
                        record.invalid_reason = record.invalid_reason or "page_output_invalid"
                        break
                    output = _safe_child_path(path, item["path"])
                    if output is None:
                        record.valid_light = False
                        record.invalid_reason = record.invalid_reason or "page_artifact_path_unsafe"
                        break
                    if not output.is_file() or output.is_symlink():
                        record.valid_light = False
                        record.invalid_reason = record.invalid_reason or "page_artifact_missing"
                        break
            record.manifest_meta = {"cache_key": record.key, "page_key": record.key}
            return
        if source.layout == "review_legacy":
            metadata_raw = manifest.get("metadata")
            metadata = metadata_raw if isinstance(metadata_raw, dict) else {}
            record.legacy = True
            if metadata.get("sheet_digest") != record.key or not (path / "index.json").is_file():
                record.valid_light = False
                record.invalid_reason = "legacy_sheet_manifest_mismatch"
            outputs = manifest.get("outputs")
            if not isinstance(outputs, list) or not outputs:
                record.valid_light = False
                record.invalid_reason = record.invalid_reason or "legacy_sheet_outputs_missing"
            else:
                for item in outputs:
                    if not isinstance(item, dict) or not isinstance(item.get("path"), str):
                        record.valid_light = False
                        record.invalid_reason = (
                            record.invalid_reason or "legacy_sheet_output_invalid"
                        )
                        break
                    output = path / item["path"]
                    if not output.is_file() or output.is_symlink():
                        record.valid_light = False
                        record.invalid_reason = (
                            record.invalid_reason or "legacy_sheet_artifact_missing"
                        )
                        break
            record.manifest_meta = {"cache_key": record.key}
            return
        if source.layout in ("video", "final_mux"):
            expected_namespace = (
                "stickman-video-v1" if source.layout == "video" else "stickman-final-mux-v1"
            )
            metadata_raw = manifest.get("metadata")
            metadata = metadata_raw if isinstance(metadata_raw, dict) else {}
            if (
                metadata.get("cache_namespace") != expected_namespace
                or metadata.get("cache_key") != record.key
                or not (path / "identity.json").is_file()
            ):
                record.valid_light = False
                record.invalid_reason = "video_manifest_metadata_mismatch"
            outputs = manifest.get("outputs")
            if not isinstance(outputs, list) or not outputs:
                record.valid_light = False
                record.invalid_reason = record.invalid_reason or "video_outputs_missing"
            else:
                for item in outputs:
                    if not isinstance(item, dict) or not isinstance(item.get("path"), str):
                        record.valid_light = False
                        record.invalid_reason = record.invalid_reason or "video_output_invalid"
                        break
                    output = _safe_child_path(path, item["path"])
                    if output is None:
                        record.valid_light = False
                        record.invalid_reason = (
                            record.invalid_reason or "video_artifact_path_unsafe"
                        )
                        break
                    if not output.is_file() or output.is_symlink():
                        record.valid_light = False
                        record.invalid_reason = record.invalid_reason or "video_artifact_missing"
                        break
            record.manifest_meta = {
                "cache_key": metadata.get("cache_key"),
                "page_key": metadata.get("video_contract_key") or metadata.get("cache_key"),
                "output_shas": [
                    str(item.get("sha256"))
                    for item in outputs or []
                    if isinstance(item, dict) and isinstance(item.get("sha256"), str)
                ]
                if isinstance(outputs, list)
                else [],
            }
            return
        if source.layout == "bundle":
            if (
                manifest.get("schema_version") != "1.0"
                or manifest.get("cache_namespace") != "stickman-bundles-v1"
                or manifest.get("cache_key") != record.key
                or manifest.get("bundle_dir") != "bundle"
            ):
                record.valid_light = False
                record.invalid_reason = "bundle_manifest_metadata_mismatch"
            bundle_dir = path / "bundle"
            if (
                not bundle_dir.is_dir()
                or bundle_dir.is_symlink()
                or not (bundle_dir / "index.html").is_file()
            ):
                record.valid_light = False
                record.invalid_reason = record.invalid_reason or "bundle_artifact_missing"
            outputs = manifest.get("outputs")
            if not isinstance(outputs, list) or not outputs:
                record.valid_light = False
                record.invalid_reason = record.invalid_reason or "bundle_outputs_missing"
            record.manifest_meta = {
                "cache_key": manifest.get("cache_key"),
                "output_shas": [
                    str(item.get("sha256"))
                    for item in outputs or []
                    if isinstance(item, dict) and isinstance(item.get("sha256"), str)
                ]
                if isinstance(outputs, list)
                else [],
            }
            return
        record.valid_light = False
        record.invalid_reason = "unsupported_layout"

    def _scan_source_entries(self, source: SourceSpec) -> list[EntryRecord]:
        records: list[EntryRecord] = []
        if not source.present:
            return records
        entries_dir = source.entries_dir
        if entries_dir.exists() and not entries_dir.is_symlink() and entries_dir.is_dir():
            try:
                with os.scandir(entries_dir) as iterator:
                    top_children = sorted(list(iterator), key=lambda item: item.name)
            except OSError:
                top_children = []
            if source.layout == "capability":
                for kind_entry in top_children:
                    kind_path = Path(kind_entry.path)
                    if kind_entry.is_symlink() or not kind_path.is_dir():
                        record = self._base_entry(
                            source=source,
                            namespace=source.namespace_base,
                            path=kind_path,
                            key=kind_entry.name,
                            kind="orphan",
                            layout=source.layout,
                        )
                        record.valid_light = False
                        record.orphaned = True
                        record.invalid_reason = (
                            "symlink_entry"
                            if kind_entry.is_symlink()
                            else "invalid_capability_layout"
                        )
                        records.append(record)
                        continue
                    try:
                        with os.scandir(kind_path) as prefix_iter:
                            prefixes = sorted(list(prefix_iter), key=lambda item: item.name)
                    except OSError:
                        continue
                    for prefix_entry in prefixes:
                        prefix_path = Path(prefix_entry.path)
                        if prefix_entry.is_symlink() or not prefix_path.is_dir():
                            record = self._base_entry(
                                source=source,
                                namespace=source.namespace_base,
                                path=prefix_path,
                                key=prefix_entry.name,
                                kind="orphan",
                                layout=source.layout,
                            )
                            record.valid_light = False
                            record.orphaned = True
                            record.invalid_reason = "invalid_capability_layout"
                            records.append(record)
                            continue
                        try:
                            with os.scandir(prefix_path) as files_iter:
                                files = sorted(list(files_iter), key=lambda item: item.name)
                        except OSError:
                            continue
                        for item in files:
                            entry_path = Path(item.path)
                            if item.is_symlink() or not item.is_file():
                                record = self._base_entry(
                                    source=source,
                                    namespace=source.namespace_base,
                                    path=entry_path,
                                    key=entry_path.name,
                                    kind="orphan",
                                    layout=source.layout,
                                )
                                record.valid_light = False
                                record.orphaned = True
                                record.invalid_reason = "invalid_capability_entry"
                                records.append(record)
                                continue
                            if entry_path.suffix != ".json":
                                record = self._base_entry(
                                    source=source,
                                    namespace=source.namespace_base,
                                    path=entry_path,
                                    key=entry_path.name,
                                    kind="staging",
                                    layout=source.layout,
                                )
                                record.created_at = entry_path.lstat().st_mtime
                                records.append(record)
                                continue
                            key = entry_path.stem
                            record = self._base_entry(
                                source=source,
                                namespace=source.namespace_base,
                                path=entry_path,
                                key=key,
                                kind="entry",
                                layout=source.layout,
                            )
                            self._validate_light_entry(source, record)
                            records.append(record)
            else:
                for prefix_entry in top_children:
                    prefix_path = Path(prefix_entry.path)
                    if prefix_entry.is_symlink():
                        record = self._base_entry(
                            source=source,
                            namespace=(
                                source.namespace_base
                                if source.namespace_base != "stills"
                                else source.staging_namespace or "stills-v3"
                            ),
                            path=prefix_path,
                            key=prefix_entry.name,
                            kind="orphan",
                            layout=source.layout,
                        )
                        record.valid_light = False
                        record.orphaned = True
                        record.invalid_reason = "symlink_entry"
                        records.append(record)
                        continue
                    if not prefix_path.is_dir():
                        record = self._base_entry(
                            source=source,
                            namespace=(
                                source.namespace_base
                                if source.namespace_base != "stills"
                                else source.staging_namespace or "stills-v3"
                            ),
                            path=prefix_path,
                            key=prefix_entry.name,
                            kind="orphan",
                            layout=source.layout,
                        )
                        record.valid_light = False
                        record.orphaned = True
                        record.invalid_reason = "orphan_entries_root_file"
                        records.append(record)
                        continue
                    try:
                        with os.scandir(prefix_path) as entry_iter:
                            entry_items = sorted(
                                list(entry_iter), key=lambda item: item.name
                            )
                    except OSError:
                        continue
                    for item in entry_items:
                        entry_path = Path(item.path)
                        is_symlink = item.is_symlink()
                        if is_symlink or not entry_path.is_dir():
                            record = self._base_entry(
                                source=source,
                                namespace=(
                                    source.namespace_base
                                    if source.namespace_base != "stills"
                                    else source.staging_namespace or "stills-v3"
                                ),
                                path=entry_path,
                                key=entry_path.name,
                                kind="orphan",
                                layout=source.layout,
                            )
                            record.valid_light = False
                            record.orphaned = True
                            record.invalid_reason = (
                                "symlink_entry" if is_symlink else "orphan_entry_file"
                            )
                            records.append(record)
                            continue
                        initial_namespace = (
                            source.namespace_base
                            if source.namespace_base != "stills"
                            else "stills-v3"
                        )
                        record = self._base_entry(
                            source=source,
                            namespace=initial_namespace,
                            path=entry_path,
                            key=entry_path.name,
                            kind="entry",
                            layout=source.layout,
                        )
                        self._validate_light_entry(source, record)
                        records.append(record)
        # Staging/trash/fallback temporary directories.
        staging_namespace = source.staging_namespace or source.namespace_base
        for temp_dir in (source.trash_dir, *source.temp_dirs):
            if not temp_dir.exists() or temp_dir.is_symlink() or not temp_dir.is_dir():
                continue
            kind = "trash" if temp_dir == source.trash_dir else "staging"
            try:
                with os.scandir(temp_dir) as iterator:
                    children = sorted(list(iterator), key=lambda item: item.name)
            except OSError:
                continue
            for child in children:
                child_path = Path(child.path)
                record = self._base_entry(
                    source=source,
                    namespace=staging_namespace,
                    path=child_path,
                    key=child.name,
                    kind=kind,
                    layout=source.layout,
                )
                record.created_at = (
                    child_path.lstat().st_mtime
                    if child_path.exists() or child_path.is_symlink()
                    else None
                )
                record.created_at_source = "filesystem_mtime"
                record.valid_light = False
                record.invalid_reason = "temporary_staging"
                records.append(record)
        return records

    def scan(self) -> ScanResult:
        if self._scan_cache is not None:
            return self._scan_cache
        self._refresh_review_roots()
        started = time.monotonic()
        sources = self._source_specs()
        entries: list[EntryRecord] = []
        scan_errors: list[str] = []
        access_probe_by_root: dict[Path, str] = {}
        for source in sources:
            source_entries = self._scan_source_entries(source)
            probes = [probe_access_lock(source.access_lock_root)]
            if source.root != source.access_lock_root:
                probes.append(probe_access_lock(source.root))
            if "active" in probes:
                lock_probe = "active"
            elif "unverifiable" in probes:
                lock_probe = "unverifiable"
            elif "free" in probes:
                lock_probe = "free"
            else:
                lock_probe = "absent"
            access_probe_by_root[source.access_lock_root] = lock_probe
            for record in source_entries:
                active, lock_reason = self._entry_active_lock(
                    source, record.path, record.key
                )
                if active:
                    record.active_lock = True
                    record.active_lock_reason = lock_reason
                if lock_probe == "active":
                    record.active_lock = True
                    record.active_lock_reason = "namespace_access_lock_active"
                elif lock_probe == "unverifiable":
                    record.active_lock = True
                    record.active_lock_reason = "namespace_access_lock_unverifiable"
                if not record.is_staging and not record.symlink and record.kind == "entry":
                    record.mtime_ns = record.mtime_ns
            entries.extend(source_entries)
        self._scan_cache = ScanResult(
            sources=sources,
            entries=entries,
            unmanaged=self._scan_unmanaged(),
            scan_ms=round((time.monotonic() - started) * 1000.0, 3),
            access_locks={
                source.source_id: access_probe_by_root.get(
                    source.access_lock_root, "absent"
                )
                for source in sources
            },
            scan_errors=scan_errors,
        )
        return self._scan_cache

    # -------------------------- reference protection -------------------------
    def _build_protection_index(self, policy: CachePolicy) -> ProtectionIndex:
        index = ProtectionIndex()
        git_marker = self.project_root / ".git"
        if git_marker.exists() and not git_marker.is_symlink():
            try:
                completed = subprocess.run(
                    ["git", "-C", str(self.project_root), "ls-files", "-z"],
                    capture_output=True,
                    check=False,
                    timeout=10,
                )
                if completed.returncode == 0:
                    for raw in completed.stdout.split(b"\x00"):
                        if not raw:
                            continue
                        relative = raw.decode("utf-8", errors="surrogateescape")
                        candidate = (self.project_root / relative).resolve(
                            strict=False
                        )
                        if _is_within(candidate, self.cache_root):
                            index.tracked_paths.add(candidate)
            except (OSError, subprocess.SubprocessError):
                pass
        pin_payloads: list[tuple[Path, Any]] = []
        default_pin = self.cache_root / "pins.json"
        if default_pin.is_file():
            pin_payloads.append((default_pin, _safe_json_read(default_pin)))
        for pin_file in [*policy.pin_files, *policy.reference_files]:
            path = Path(pin_file).expanduser()
            if path.is_file():
                pin_payloads.append((path, _safe_json_read(path)))
        for _, raw in pin_payloads:
            pins = raw.get("pins") if isinstance(raw, dict) else raw
            if isinstance(raw, dict) and pins is None:
                pins = raw.get("pinned_entries") or raw.get("entries")
            if not isinstance(pins, list):
                continue
            for item in pins:
                if isinstance(item, str):
                    index.pin_keys_any.add(item)
                    candidate = Path(item).expanduser()
                    if "/" in item or candidate.exists():
                        index.pin_paths.append(candidate)
                elif isinstance(item, dict):
                    namespace = item.get("namespace")
                    key = item.get("key") or item.get("cache_key")
                    path_text = item.get("path")
                    entry_path = (
                        Path(str(path_text)).expanduser() if path_text else None
                    )
                    if isinstance(namespace, str) and isinstance(key, str):
                        index.pin_keys.add((namespace, key))
                    elif isinstance(key, str):
                        index.pin_keys_any.add(key)
                    if entry_path is not None:
                        index.pin_paths.append(entry_path)
        index.pins.extend(
            dict(item) for item in policy.pins if isinstance(item, dict)
        )
        for raw_item in policy.pins:
            if isinstance(raw_item, str):
                index.pin_keys_any.add(raw_item)
                candidate = Path(raw_item).expanduser()
                if "/" in raw_item or candidate.exists():
                    index.pin_paths.append(candidate)
                continue
            if not isinstance(raw_item, dict):
                continue
            item = raw_item
            namespace = item.get("namespace")
            key = item.get("key") or item.get("cache_key")
            path_text = item.get("path")
            if isinstance(namespace, str) and isinstance(key, str):
                index.pin_keys.add((namespace, key))
            elif isinstance(key, str):
                index.pin_keys_any.add(key)
            if path_text:
                index.pin_paths.append(Path(str(path_text)).expanduser())
        # Review ledgers/reports and known workspaces.
        for review_root in self.review_roots:
            review_marker = review_root / ".stickman-stills-review.json"
            ok, _ = _validate_marker(
                review_marker, owner="stickman-studio:review"
            )
            if not ok:
                continue
            ledger_path = review_root / "review-ledger.json"
            if ledger_path.is_file():
                raw = _safe_json_read(ledger_path)
                entries = raw.get("entries") if isinstance(raw, dict) else None
                if isinstance(entries, dict):
                    ledger_records = list(entries.values())
                    history_raw = raw.get("history") if isinstance(raw, dict) else None
                    if isinstance(history_raw, list):
                        ledger_records.extend(history_raw)
                    for value in ledger_records:
                        if not isinstance(value, dict):
                            continue
                        for field_name, target_set in (
                            ("job_id", index.referenced_job_ids),
                            ("input_digest", index.referenced_input_digests),
                            ("output_sha256", index.referenced_output_shas),
                            ("cache_key", index.referenced_still_keys),
                            (
                                "still_identity_sha256",
                                index.referenced_still_identities,
                            ),
                        ):
                            value_str = value.get(field_name)
                            if isinstance(value_str, str) and value_str:
                                target_set.add(value_str)
                    index.evidence_files.add(str(ledger_path))
            reports_dir = review_root / "reports"
            if reports_dir.is_dir() and not reports_dir.is_symlink():
                try:
                    report_paths = sorted(
                        path
                        for path in reports_dir.glob("*/contact-sheet.json")
                        if path.is_file() and not path.is_symlink()
                    )
                except OSError:
                    report_paths = []
                for report_path in report_paths:
                    raw = _safe_json_read(report_path)
                    if not isinstance(raw, dict):
                        continue
                    pages = raw.get("pages")
                    if isinstance(pages, list):
                        for page in pages:
                            if isinstance(page, dict) and isinstance(
                                page.get("path"), str
                            ):
                                index.referenced_page_paths.append(
                                    Path(page["path"]).expanduser()
                                )
                    tiles = raw.get("tiles")
                    if isinstance(tiles, list):
                        for tile in tiles:
                            if not isinstance(tile, dict):
                                continue
                            for field_name, target_set in (
                                ("job_id", index.referenced_job_ids),
                                ("output_sha256", index.referenced_output_shas),
                            ):
                                value_str = tile.get(field_name)
                                if isinstance(value_str, str) and value_str:
                                    target_set.add(value_str)
                    index.evidence_files.add(str(report_path))
        # Stage 3 run receipts and production workspaces.
        for root in (
            self.project_root / ".cache" / "stickman-studio" / "stills-runs",
            self.cache_root / "stills-runs",
        ):
            if not root.is_dir() or root.is_symlink():
                continue
            try:
                run_dirs = sorted(
                    path for path in root.iterdir() if path.is_dir() and not path.is_symlink()
                )
            except OSError:
                continue
            for run_dir in run_dirs:
                receipts_dir = run_dir / "receipts"
                if not receipts_dir.is_dir() or receipts_dir.is_symlink():
                    continue
                try:
                    receipts = sorted(
                        path
                        for path in receipts_dir.glob("*.json")
                        if path.is_file() and not path.is_symlink()
                    )
                except OSError:
                    continue
                for receipt_path in receipts:
                    raw = _safe_json_read(receipt_path)
                    if not isinstance(raw, dict):
                        continue
                    cache_key = raw.get("cache_key")
                    if isinstance(cache_key, str) and cache_key:
                        index.referenced_still_keys.add(cache_key)
                    job_id = raw.get("job_id")
                    if isinstance(job_id, str) and job_id:
                        index.referenced_job_ids.add(job_id)
                    index.evidence_files.add(str(receipt_path))
        production_root = self.cache_root / "production"
        if production_root.is_dir() and not production_root.is_symlink():
            try:
                workspaces = sorted(
                    path
                    for path in production_root.iterdir()
                    if path.is_dir() and not path.is_symlink()
                )
            except OSError:
                workspaces = []
            for workspace in workspaces:
                for candidate in (
                    workspace / "state" / "video-output-identity.json",
                    workspace / "state" / "production-state.json",
                    workspace / "reports" / "production-report.json",
                ):
                    if not candidate.is_file() or candidate.is_symlink():
                        continue
                    raw = _safe_json_read(candidate)
                    if not isinstance(raw, dict):
                        continue
                    self._collect_references_from_json(raw, index)
                    index.evidence_files.add(str(candidate))
        return index

    def _collect_references_from_json(
        self, payload: Any, index: ProtectionIndex, *, depth: int = 0
    ) -> None:
        if depth > 8:
            return
        if isinstance(payload, dict):
            for key, value in payload.items():
                if key in ("cache_key", "video_contract_key") and isinstance(value, str):
                    if key == "cache_key" or "video" in str(payload.get("namespace", "")):
                        if "final-mux" in str(payload.get("namespace", "")) or "final_mux" in str(
                            payload.get("namespace", "")
                        ):
                            index.referenced_final_mux_keys.add(value)
                        else:
                            index.referenced_video_keys.add(value)
                if key in (
                    "video_path",
                    "final_mux_path",
                    "path",
                ) and isinstance(value, str):
                    candidate = Path(value).expanduser()
                    if self.cache_root in candidate.resolve(strict=False).parents:
                        index.referenced_paths.append(candidate)
                self._collect_references_from_json(value, index, depth=depth + 1)
        elif isinstance(payload, list):
            for item in payload:
                self._collect_references_from_json(item, index, depth=depth + 1)
        elif isinstance(payload, str):
            candidate = Path(payload).expanduser()
            try:
                resolved = candidate.resolve(strict=False)
            except OSError:
                return
            if self.cache_root in resolved.parents:
                index.referenced_paths.append(candidate)

    def _apply_protection(
        self, entries: list[EntryRecord], policy: CachePolicy
    ) -> ProtectionIndex:
        index = self._build_protection_index(policy)
        self._protection_cache = index
        for record in entries:
            reasons: list[str] = []
            if (record.namespace, record.key) in index.pin_keys or any(
                _namespace_matches(record.namespace, selector)
                for selector, key in index.pin_keys
                if key == record.key
            ):
                reasons.append("pinned_entry")
            if record.key in index.pin_keys_any:
                reasons.append("pinned_key")
            if any(
                _is_within(record.path, pin_path) or _is_within(pin_path, record.path)
                for pin_path in index.pin_paths
            ):
                reasons.append("pinned_path")
            if record.namespace.startswith("stills-"):
                meta = record.manifest_meta
                if (
                    meta.get("job_id") in index.referenced_job_ids
                    or meta.get("cache_key") in index.referenced_still_keys
                    or meta.get("still_identity_sha256")
                    in index.referenced_still_identities
                    or meta.get("input_digest") in index.referenced_input_digests
                    or any(
                        sha in index.referenced_output_shas
                        for sha in meta.get("output_shas", [])
                    )
                ):
                    reasons.append("approved_or_ledger_reference")
            for protected_path in index.referenced_page_paths + index.referenced_paths:
                if _is_within(record.path, protected_path) or _is_within(
                    protected_path, record.path
                ):
                    if record.namespace in ("review-pages", "review-sheets-legacy"):
                        reasons.append("review_report_reference")
                    else:
                        reasons.append("workspace_or_report_reference")
                    break
            if index.tracked_paths and any(
                _is_within(tracked, record.path)
                or _is_within(record.path, tracked)
                for tracked in index.tracked_paths
            ):
                reasons.append("git_tracked_file")
            if record.namespace == "video-only" and record.key in index.referenced_video_keys:
                reasons.append("production_workspace_reference")
            if record.namespace == "final-mux" and record.key in index.referenced_final_mux_keys:
                reasons.append("production_workspace_reference")
            if reasons:
                record.protected_reasons = tuple(sorted(set(reasons)))
        return index

    # ------------------------------ deep verify ------------------------------
    def _verify_deep_entry(
        self, source: SourceSpec, record: EntryRecord, *, media: bool
    ) -> None:
        if record.kind != "entry":
            record.valid_deep = False
            record.deep_reason = "not_a_cache_entry"
            return
        if record.symlink:
            record.valid_deep = False
            record.deep_reason = "symlink_entry"
            return
        if source.layout == "capability":
            raw = _safe_json_read(record.path)
            if not isinstance(raw, dict):
                record.valid_deep = False
                record.deep_reason = "invalid_capability_json"
                return
            if raw.get("identity_sha256") != canonical_sha256(raw.get("identity")):
                record.valid_deep = False
                record.deep_reason = "capability_identity_digest_mismatch"
                return
            record.valid_deep = True
            return
        if source.layout == "bundle":
            raw = _safe_json_read(record.path / "manifest.json")
            if not isinstance(raw, dict):
                record.valid_deep = False
                record.deep_reason = "bundle_manifest_unreadable"
                return
            outputs = raw.get("outputs")
            if not isinstance(outputs, list) or not outputs:
                record.valid_deep = False
                record.deep_reason = "bundle_outputs_missing"
                return
            bundle_dir = record.path / "bundle"
            if bundle_dir.is_symlink() or not bundle_dir.is_dir():
                record.valid_deep = False
                record.deep_reason = "bundle_directory_missing"
                return
            expected: dict[str, tuple[str, int]] = {}
            for item in outputs:
                if not isinstance(item, dict):
                    record.valid_deep = False
                    record.deep_reason = "bundle_output_invalid"
                    return
                rel = item.get("path")
                sha = item.get("sha256")
                size = item.get("size_bytes")
                if (
                    not isinstance(rel, str)
                    or not rel
                    or rel.startswith("/")
                    or ".." in Path(rel).parts
                    or not isinstance(sha, str)
                    or not isinstance(size, int)
                    or isinstance(size, bool)
                ):
                    record.valid_deep = False
                    record.deep_reason = "bundle_output_invalid"
                    return
                expected[rel] = (sha, size)
            observed: dict[str, Path] = {}
            stack = [bundle_dir]
            while stack:
                current = stack.pop()
                try:
                    with os.scandir(current) as iterator:
                        children = sorted(list(iterator), key=lambda item: item.name)
                except OSError as exc:
                    record.valid_deep = False
                    record.deep_reason = f"bundle_unreadable:{type(exc).__name__}"
                    return
                for child in children:
                    child_path = Path(child.path)
                    rel = child_path.relative_to(bundle_dir).as_posix()
                    try:
                        info = child_path.lstat()
                    except OSError:
                        record.valid_deep = False
                        record.deep_reason = "bundle_file_unreadable"
                        return
                    if stat.S_ISLNK(info.st_mode):
                        record.valid_deep = False
                        record.deep_reason = "bundle_symlink_rejected"
                        return
                    if stat.S_ISDIR(info.st_mode):
                        stack.append(child_path)
                    elif stat.S_ISREG(info.st_mode):
                        observed[rel] = child_path
                    else:
                        record.valid_deep = False
                        record.deep_reason = "bundle_special_file"
                        return
            if set(observed) != set(expected):
                record.valid_deep = False
                record.deep_reason = "bundle_file_list_mismatch"
                return
            from ..utils.files import sha256_file

            for rel, (expected_sha, expected_size) in expected.items():
                file_path = observed[rel]
                try:
                    info = file_path.lstat()
                    if info.st_size != expected_size:
                        record.valid_deep = False
                        record.deep_reason = f"bundle_size_mismatch:{rel}"
                        return
                    if sha256_file(file_path) != expected_sha:
                        record.valid_deep = False
                        record.deep_reason = f"bundle_hash_mismatch:{rel}"
                        return
                except OSError as exc:
                    record.valid_deep = False
                    record.deep_reason = f"bundle_hash_unreadable:{type(exc).__name__}"
                    return
            record.valid_deep = True
            return
        manifest_path = record.path / "manifest.json"
        try:
            manifest = load_manifest(manifest_path)
        except (ManifestError, OSError) as exc:
            record.valid_deep = False
            record.deep_reason = f"manifest_invalid:{exc}"
            return
        validation = validate_manifest(manifest, artifact_root=record.path)
        if not validation.ok:
            summary = "; ".join(f"{issue.code}:{issue.path}" for issue in validation.issues)
            record.valid_deep = False
            record.deep_reason = f"manifest_validation_failed:{summary}"
            return
        if media:
            media_error = self._verify_media(source, record)
            if media_error is not None:
                record.valid_deep = False
                record.deep_reason = media_error
                return
        record.valid_deep = True

    def _verify_media(self, source: SourceSpec, record: EntryRecord) -> str | None:
        from PIL import Image, UnidentifiedImageError

        def validate_image(
            path: Path,
            *,
            expected_format: str,
            width: int,
            height: int,
        ) -> str | None:
            expected_pil = {"png": "PNG", "jpeg": "JPEG", "webp": "WEBP"}.get(
                expected_format
            )
            if expected_pil is None:
                return "media_unsupported_image_format"
            if not path.is_file() or path.is_symlink():
                return "media_artifact_missing"
            try:
                with Image.open(path) as image:
                    if image.format != expected_pil:
                        return "media_image_format_mismatch"
                    if width > 0 and height > 0 and image.size != (width, height):
                        return "media_image_dimensions_mismatch"
            except (OSError, UnidentifiedImageError, ValueError) as exc:
                return f"media_validation_failed:{type(exc).__name__}"
            return None

        try:
            if source.layout == "stills":
                raw_manifest = _safe_json_read(record.path / "manifest.json")
                if not isinstance(raw_manifest, dict):
                    return "media_manifest_unreadable"
                meta_raw = raw_manifest.get("metadata")
                meta: dict[str, Any] = (
                    meta_raw if isinstance(meta_raw, dict) else {}
                )
                artifact_filename = meta.get("artifact_filename")
                if not isinstance(artifact_filename, str):
                    outputs = raw_manifest.get("outputs")
                    if (
                        isinstance(outputs, list)
                        and outputs
                        and isinstance(outputs[0], dict)
                    ):
                        artifact_filename = outputs[0].get("path")
                if not isinstance(artifact_filename, str):
                    return "media_artifact_unknown"
                artifact_path = _safe_child_path(record.path, artifact_filename)
                if artifact_path is None:
                    return "media_artifact_path_unsafe"
                return validate_image(
                    artifact_path,
                    expected_format=str(meta.get("image_format") or "png"),
                    width=int(meta.get("expected_width") or 0),
                    height=int(meta.get("expected_height") or 0),
                )
            if source.layout == "page":
                raw_identity = _safe_json_read(record.path / "identity.json")
                raw_manifest = _safe_json_read(record.path / "manifest.json")
                if not isinstance(raw_identity, dict) or not isinstance(
                    raw_manifest, dict
                ):
                    return "media_page_metadata_unreadable"
                outputs = raw_manifest.get("outputs")
                if (
                    not isinstance(outputs, list)
                    or not outputs
                    or not isinstance(outputs[0], dict)
                    or not isinstance(outputs[0].get("path"), str)
                ):
                    return "media_page_output_unknown"
                options = raw_identity.get("options")
                if not isinstance(options, dict):
                    return "media_page_options_missing"
                page_path = _safe_child_path(record.path, outputs[0]["path"])
                if page_path is None:
                    return "media_page_path_unsafe"
                columns = int(options.get("columns") or 0)
                rows = int(options.get("rows") or 0)
                tile_width = int(options.get("tile_width") or 0)
                tile_height = int(options.get("tile_height") or 0)
                margin = int(options.get("margin") or 0)
                gap = int(options.get("gap") or 0)
                caption_height = int(options.get("caption_height") or 0)
                width = margin * 2 + columns * tile_width + (columns - 1) * gap
                height = (
                    margin * 2
                    + rows * (tile_height + caption_height)
                    + (rows - 1) * gap
                )
                return validate_image(
                    page_path,
                    expected_format=str(options.get("image_format") or "jpeg"),
                    width=width,
                    height=height,
                )
            if source.layout in ("video", "final_mux"):
                from .audio.probe import decoded_video_frame_fingerprint

                identity = _safe_json_read(record.path / "identity.json")
                if not isinstance(identity, dict):
                    return "media_identity_unreadable"
                expected_fp = identity.get("decoded_frame_fingerprint")
                expected_count = identity.get("frame_count")
                media_path = (
                    record.path / "video-only.mp4"
                    if source.layout == "video"
                    else record.path / "final.mp4"
                )
                if not media_path.is_file() or media_path.is_symlink():
                    return "media_artifact_missing"
                fp = decoded_video_frame_fingerprint(media_path)
                if fp.fingerprint != expected_fp or fp.frame_count != expected_count:
                    return "media_decoded_fingerprint_mismatch"
                return None
        except (ValueError, KeyError, TypeError, OSError) as exc:
            return f"media_validation_failed:{type(exc).__name__}"
        except Exception as exc:
            return f"media_validation_failed:{type(exc).__name__}"
        return None

    def verify(self, *, deep: bool = False, media: bool = False) -> dict[str, Any]:
        started = time.monotonic()
        if media and not deep:
            raise MaintenanceError("media verification requires deep verification")
        scan = self.scan()
        policy = CachePolicy()
        self._apply_protection(scan.entries, policy)
        verification_started = time.monotonic()
        sources_by_id = {source.source_id: source for source in scan.sources}
        for record in scan.entries:
            if deep:
                source = sources_by_id.get(record.source_id)
                if source is not None:
                    self._verify_deep_entry(source, record, media=media)
            else:
                record.valid_deep = None
        verification_ms = round((time.monotonic() - verification_started) * 1000.0, 3)
        per_namespace: dict[str, dict[str, Any]] = {}
        for namespace in CANONICAL_NAMESPACES:
            records = [entry for entry in scan.entries if entry.namespace == namespace]
            entries_only = [entry for entry in records if entry.kind == "entry"]
            invalid = [
                entry
                for entry in entries_only
                if not entry.valid_light or (deep and entry.valid_deep is False)
            ]
            per_namespace[namespace] = {
                "entry_count": len(entries_only),
                "valid_entries": len(entries_only) - len(invalid),
                "invalid_entries": len(invalid),
                "issues": [
                    {
                        "key": entry.key,
                        "path": str(entry.path),
                        "reason": (
                            entry.deep_reason
                            if deep and entry.deep_reason
                            else entry.invalid_reason
                        ),
                        "mode": "deep" if deep else "lightweight",
                    }
                    for entry in invalid
                ],
            }
        total_invalid = sum(item["invalid_entries"] for item in per_namespace.values())
        return {
            "ok": total_invalid == 0,
            "schema_version": MAINTENANCE_SCHEMA_VERSION,
            "mode": "deep" if deep else "lightweight",
            "media_verification": bool(media),
            "project_root": str(self.project_root),
            "cache_root": str(self.cache_root),
            "namespaces": per_namespace,
            "invalid_entry_count": total_invalid,
            "scan_ms": scan.scan_ms,
            "verification_ms": verification_ms,
            "elapsed_ms": round((time.monotonic() - started) * 1000.0, 3),
            "measured": True,
        }

    # -------------------------------- stats ----------------------------------
    def _usage_evidence(self) -> dict[str, dict[str, Any]]:
        evidence: dict[str, dict[str, Any]] = {
            namespace: {
                "cache_hits": None,
                "cache_misses": None,
                "sources": [],
                "note": "no historical usage evidence found",
            }
            for namespace in CANONICAL_NAMESPACES
        }

        def add(namespace: str, field_name: str, value: int, source: Path) -> None:
            item = evidence.setdefault(
                namespace,
                {
                    "cache_hits": None,
                    "cache_misses": None,
                    "sources": [],
                    "note": None,
                },
            )
            current = item.get(field_name)
            item[field_name] = (int(current) if isinstance(current, int) else 0) + value
            path_text = str(source)
            if path_text not in item["sources"]:
                item["sources"].append(path_text)
            item["note"] = "derived from existing run reports"

        stills_runs_root = self.project_root / ".cache" / "stickman-studio" / "stills-runs"
        report_paths = (
            sorted(stills_runs_root.glob("*/reports/stills-report.json"))
            if stills_runs_root.is_dir()
            else []
        )
        for report_path in report_paths:
            raw = _safe_json_read(report_path)
            if not isinstance(raw, dict):
                continue
            cache_raw = raw.get("cache")
            cache: dict[str, Any] = cache_raw if isinstance(cache_raw, dict) else {}
            hits = cache.get("still_cache_hits")
            if isinstance(hits, int) and not isinstance(hits, bool):
                add("stills-v3", "cache_hits", hits, report_path)
            reasons = cache.get("still_cache_reasons")
            if isinstance(reasons, dict):
                misses = sum(
                    int(value)
                    for key, value in reasons.items()
                    if key != "hit" and isinstance(value, int) and not isinstance(value, bool)
                )
                add("stills-v3", "cache_misses", misses, report_path)
            elif isinstance(hits, int) and not isinstance(hits, bool):
                lookups = cache.get("still_cache_lookup_count")
                if isinstance(lookups, int) and not isinstance(lookups, bool):
                    add(
                        "stills-v3",
                        "cache_misses",
                        max(0, lookups - hits),
                        report_path,
                    )
            bundle_hit = cache.get("bundle_cache_hit")
            if isinstance(bundle_hit, bool):
                add(
                    "bundles",
                    "cache_hits" if bundle_hit else "cache_misses",
                    1,
                    report_path,
                )
        production_root = self.cache_root / "production"
        if production_root.is_dir() and not production_root.is_symlink():
            for report_path in sorted(production_root.glob("*/reports/production-report.json")):
                raw = _safe_json_read(report_path)
                if not isinstance(raw, dict):
                    continue
                video_cache = raw.get("video_cache")
                if isinstance(video_cache, dict) and isinstance(
                    video_cache.get("cache_hit"), bool
                ):
                    add(
                        "video-only",
                        "cache_hits" if video_cache["cache_hit"] else "cache_misses",
                        1,
                        report_path,
                    )
                remux_cache = raw.get("remux_cache")
                if isinstance(remux_cache, dict) and isinstance(
                    remux_cache.get("cache_hit"), bool
                ):
                    add(
                        "final-mux",
                        "cache_hits" if remux_cache["cache_hit"] else "cache_misses",
                        1,
                        report_path,
                    )
                capability = raw.get("capability_cache")
                if isinstance(capability, dict) and isinstance(
                    capability.get("cache_hit"), bool
                ):
                    add(
                        "capabilities",
                        "cache_hits" if capability["cache_hit"] else "cache_misses",
                        1,
                        report_path,
                    )
        for review_root in self.review_roots:
            reports_dir = review_root / "reports"
            if not reports_dir.is_dir() or reports_dir.is_symlink():
                continue
            for report_path in sorted(reports_dir.glob("*/contact-sheet.json")):
                raw = _safe_json_read(report_path)
                if not isinstance(raw, dict):
                    continue
                page_cache = raw.get("page_cache")
                if isinstance(page_cache, dict):
                    reused = page_cache.get("pages_reused")
                    rebuilt = page_cache.get("pages_rebuilt")
                    if isinstance(reused, int) and not isinstance(reused, bool):
                        add("review-pages", "cache_hits", reused, report_path)
                    if isinstance(rebuilt, int) and not isinstance(rebuilt, bool):
                        add("review-pages", "cache_misses", rebuilt, report_path)
                elif isinstance(raw.get("pages_reused"), int):
                    add(
                        "review-pages",
                        "cache_hits",
                        int(raw["pages_reused"]),
                        report_path,
                    )
                    if isinstance(raw.get("pages_rebuilt"), int):
                        add(
                            "review-pages",
                            "cache_misses",
                            int(raw["pages_rebuilt"]),
                            report_path,
                        )
                legacy_reused = raw.get("reused")
                if isinstance(legacy_reused, bool):
                    add(
                        "review-sheets-legacy",
                        "cache_hits" if legacy_reused else "cache_misses",
                        1,
                        report_path,
                    )
        return evidence

    def _last_reclaimed_by_namespace(self) -> tuple[dict[str, int], str | None]:
        report_path = self.cache_root / "maintenance" / "last-report.json"
        if not report_path.is_file() or report_path.is_symlink():
            return {}, None
        raw = _safe_json_read(report_path)
        if not isinstance(raw, dict) or raw.get("schema_version") != MAINTENANCE_SCHEMA_VERSION:
            return {}, None
        per_ns = raw.get("reclaimed_bytes_by_namespace")
        if not isinstance(per_ns, dict):
            return {}, str(report_path)
        return (
            {
                str(key): int(value)
                for key, value in per_ns.items()
                if isinstance(value, int) and not isinstance(value, bool)
            },
            str(report_path),
        )

    def stats(self, policy: CachePolicy | None = None) -> dict[str, Any]:
        started = time.monotonic()
        scan = self.scan()
        active_policy = policy or CachePolicy()
        protection = self._apply_protection(scan.entries, active_policy)
        reclaimed_history, history_source = self._last_reclaimed_by_namespace()
        usage = self._usage_evidence()
        namespaces: dict[str, dict[str, Any]] = {}
        namespace_sources: dict[str, list[SourceSpec]] = {}
        for source in scan.sources:
            if source.namespace_base in CANONICAL_NAMESPACES:
                namespace_sources.setdefault(source.namespace_base, []).append(source)
            elif source.namespace_base == "stills":
                for key in ("stills-v1", "stills-v2", "stills-v3"):
                    namespace_sources.setdefault(key, []).append(source)
        for namespace in CANONICAL_NAMESPACES:
            records = [entry for entry in scan.entries if entry.namespace == namespace]
            entries = [entry for entry in records if entry.kind == "entry"]
            temp_records = [entry for entry in records if entry.is_staging]
            orphaned = [entry for entry in records if entry.orphaned]
            valid = [entry for entry in entries if entry.valid_light]
            invalid = [entry for entry in entries if not entry.valid_light]
            legacy = [entry for entry in entries if entry.legacy]
            protected = [
                entry
                for entry in entries
                if entry.protected_reasons or entry.active_lock
            ]
            active = [entry for entry in entries if entry.active_lock]
            ns_sources = namespace_sources.get(namespace, [])
            marker_ok = all(source.marker_ok for source in ns_sources) if ns_sources else False
            marker_reasons = sorted({source.marker_reason for source in ns_sources}) or ["missing"]
            cleanup_mode = (
                CLEANUP_MODE_REPORT_ONLY
                if any(source.cleanup_mode == CLEANUP_MODE_REPORT_ONLY for source in ns_sources)
                else CLEANUP_MODE_APPLY
            )
            cleanup_reason: str | None = next(
                (source.cleanup_reason for source in ns_sources if source.cleanup_reason),
                CLEANUP_REPORT_ONLY_REASONS.get(namespace),
            )
            cleanup_effective_reason: str | None
            if cleanup_mode == CLEANUP_MODE_APPLY and not marker_ok:
                cleanup_effective_reason = "ownership_unverified"
            else:
                cleanup_effective_reason = cleanup_reason
            all_records = entries
            oldest_entry: dict[str, Any] | None = None
            newest_entry: dict[str, Any] | None = None
            if all_records:
                oldest = min(
                    all_records,
                    key=lambda item: (item.created_at or 0.0, str(item.path)),
                )
                newest = max(
                    all_records,
                    key=lambda item: (item.created_at or 0.0, str(item.path)),
                )
                oldest_entry = {
                    "path": str(oldest.path),
                    "created_at": _utc_iso(oldest.created_at),
                    "created_at_source": oldest.created_at_source,
                }
                newest_entry = {
                    "path": str(newest.path),
                    "created_at": _utc_iso(newest.created_at),
                    "created_at_source": newest.created_at_source,
                }
            last_use_entries = [entry for entry in entries if entry.last_use is not None]
            oldest_last_use = None
            newest_last_use = None
            if last_use_entries:
                oldest_last_use = _utc_iso(
                    min(
                        entry.last_use
                        for entry in last_use_entries
                        if entry.last_use is not None
                    )
                )
                newest_last_use = _utc_iso(
                    max(
                        entry.last_use
                        for entry in last_use_entries
                        if entry.last_use is not None
                    )
                )
            potential_reclaimable = 0
            if cleanup_mode == CLEANUP_MODE_APPLY and marker_ok:
                for entry in entries:
                    if (
                        entry.valid_light
                        and not entry.protected_reasons
                        and not entry.active_lock
                    ):
                        potential_reclaimable += entry.logical_bytes
            namespaces[namespace] = {
                "root_paths": sorted({str(source.root) for source in ns_sources}),
                "managed": bool(ns_sources) and marker_ok,
                "marker_status": "ok" if marker_ok else ",".join(marker_reasons),
                "cleanup_mode": cleanup_mode,
                "cleanup_report_only_reason": cleanup_effective_reason,
                "entry_count": len(entries),
                "valid_entries": len(valid),
                "invalid_entries": len(invalid),
                "legacy_entries": len(legacy),
                "temporary_entries": len(temp_records),
                "orphaned_entries": len(orphaned),
                "protected_entries": len(protected),
                "active_locked_entries": len(active),
                "logical_bytes": sum(entry.logical_bytes for entry in entries)
                + sum(entry.logical_bytes for entry in temp_records)
                + sum(entry.logical_bytes for entry in orphaned),
                "physical_bytes": sum(entry.physical_bytes for entry in entries)
                + sum(entry.physical_bytes for entry in temp_records)
                + sum(entry.physical_bytes for entry in orphaned),
                "entry_logical_bytes": sum(entry.logical_bytes for entry in entries),
                "entry_physical_bytes": sum(entry.physical_bytes for entry in entries),
                "temporary_logical_bytes": sum(
                    entry.logical_bytes for entry in temp_records
                ),
                "oldest_entry": oldest_entry,
                "newest_entry": newest_entry,
                "last_use_available": bool(last_use_entries),
                "last_use_source": "entry_metadata" if last_use_entries else None,
                "last_use_entries": len(last_use_entries),
                "oldest_last_use": oldest_last_use,
                "newest_last_use": newest_last_use,
                "potentially_reclaimable_bytes": potential_reclaimable,
                "actual_reclaimed_bytes": reclaimed_history.get(namespace, 0),
                "actual_reclaimed_source": history_source,
                "usage_evidence": usage.get(namespace),
            }
        logical_total = sum(int(item["logical_bytes"]) for item in namespaces.values())
        physical_total = sum(int(item["physical_bytes"]) for item in namespaces.values())
        protected_total = sum(int(item["protected_entries"]) for item in namespaces.values())
        invalid_total = sum(int(item["invalid_entries"]) for item in namespaces.values())
        potential_total = sum(
            int(item["potentially_reclaimable_bytes"]) for item in namespaces.values()
        )
        return {
            "schema_version": MAINTENANCE_SCHEMA_VERSION,
            "project_root": str(self.project_root),
            "cache_root": str(self.cache_root),
            "review_roots": [str(root) for root in self.review_roots],
            "namespaces": namespaces,
            "totals": {
                "namespace_count": len(CANONICAL_NAMESPACES),
                "entry_count": sum(int(item["entry_count"]) for item in namespaces.values()),
                "valid_entries": sum(
                    int(item["valid_entries"]) for item in namespaces.values()
                ),
                "invalid_entries": invalid_total,
                "legacy_entries": sum(
                    int(item["legacy_entries"]) for item in namespaces.values()
                ),
                "temporary_entries": sum(
                    int(item["temporary_entries"]) for item in namespaces.values()
                ),
                "orphaned_entries": sum(
                    int(item["orphaned_entries"]) for item in namespaces.values()
                ),
                "protected_entries": protected_total,
                "active_locked_entries": sum(
                    int(item["active_locked_entries"]) for item in namespaces.values()
                ),
                "logical_bytes": logical_total,
                "physical_bytes": physical_total,
                "entries_logical_bytes": sum(
                    int(item["entry_logical_bytes"]) for item in namespaces.values()
                ),
                "entries_physical_bytes": sum(
                    int(item["entry_physical_bytes"]) for item in namespaces.values()
                ),
                "temporary_logical_bytes": sum(
                    int(item["temporary_logical_bytes"]) for item in namespaces.values()
                ),
                "potentially_reclaimable_bytes": potential_total,
                "actual_reclaimed_bytes": sum(
                    int(item["actual_reclaimed_bytes"]) for item in namespaces.values()
                ),
            },
            "unmanaged": scan.unmanaged,
            "protection_evidence_files": sorted(protection.evidence_files),
            "elapsed_ms": round((time.monotonic() - started) * 1000.0, 3),
            "scan_ms": scan.scan_ms,
            "measured": True,
        }

    def inspect(self) -> dict[str, Any]:
        started = time.monotonic()
        scan = self.scan()
        namespaces: dict[str, dict[str, Any]] = {}
        for namespace in CANONICAL_NAMESPACES:
            records = [entry for entry in scan.entries if entry.namespace == namespace]
            entries = [entry for entry in records if entry.kind == "entry"]
            matching_sources = [
                source
                for source in scan.sources
                if source.namespace_base == namespace
                or (source.namespace_base == "stills" and namespace.startswith("stills-"))
            ]
            namespaces[namespace] = {
                "root_paths": sorted({str(source.root) for source in matching_sources}),
                "present": any(source.present for source in matching_sources),
                "marker_ok": all(source.marker_ok for source in matching_sources)
                if matching_sources
                else False,
                "marker_reason": (
                    sorted({source.marker_reason for source in matching_sources})
                    if matching_sources
                    else ["not_discovered"]
                ),
                "layout": sorted({source.layout for source in matching_sources}),
                "cleanup_mode": (
                    CLEANUP_MODE_REPORT_ONLY
                    if any(
                        source.cleanup_mode == CLEANUP_MODE_REPORT_ONLY
                        for source in matching_sources
                    )
                    else CLEANUP_MODE_APPLY
                ),
                "cleanup_report_only_reason": next(
                    (
                        source.cleanup_reason
                        for source in matching_sources
                        if source.cleanup_reason
                    ),
                    CLEANUP_REPORT_ONLY_REASONS.get(namespace),
                ),
                "lock_style": sorted({source.lock_style for source in matching_sources}),
                "entry_count": len(entries),
            }
        return {
            "schema_version": MAINTENANCE_SCHEMA_VERSION,
            "project_root": str(self.project_root),
            "cache_root": str(self.cache_root),
            "review_roots": [str(root) for root in self.review_roots],
            "namespaces": namespaces,
            "unmanaged": scan.unmanaged,
            "elapsed_ms": round((time.monotonic() - started) * 1000.0, 3),
            "scan_ms": scan.scan_ms,
            "measured": True,
        }

    # --------------------------------- plan ---------------------------------
    def _entry_age_order_key(
        self, record: EntryRecord, order: str
    ) -> tuple[float, str] | None:
        if order == "lru":
            if record.last_use is None:
                return None
            return (record.last_use, str(record.path))
        if record.created_at is None:
            return (float(record.mtime_ns) / 1_000_000_000.0, str(record.path))
        return (record.created_at, str(record.path))

    def plan(self, policy: CachePolicy | None = None) -> dict[str, Any]:
        started = time.monotonic()
        active_policy = policy or CachePolicy()
        scan = self.scan()
        self._apply_protection(scan.entries, active_policy)
        now = time.time()
        sources_by_id = {source.source_id: source for source in scan.sources}
        actions: list[PlanAction] = []
        skipped: list[dict[str, Any]] = []
        warnings: list[str] = []
        selected_paths: set[str] = set()
        min_retention_seconds = (
            active_policy.min_retention_days * 86400.0
            if active_policy.min_retention_days is not None
            else None
        )

        def skip(record: EntryRecord, reason: str) -> None:
            skipped.append(
                {
                    "namespace": record.namespace,
                    "path": str(record.path),
                    "key": record.key,
                    "kind": record.kind,
                    "reason": reason,
                    "logical_bytes": record.logical_bytes,
                    "source_id": record.source_id,
                }
            )

        def is_eligible(record: EntryRecord) -> tuple[bool, str | None]:
            source = sources_by_id.get(record.source_id)
            if source is None:
                return False, "source_unknown"
            if source.cleanup_mode != CLEANUP_MODE_APPLY:
                return False, f"report_only_namespace:{source.cleanup_reason}"
            if not source.marker_ok:
                return False, f"ownership_unverified:{source.marker_reason}"
            if source.root.is_symlink() or not source.root.is_dir():
                return False, "cache_root_unverified"
            if record.symlink:
                return False, "symlink_rejected"
            if record.orphaned:
                return False, "orphaned_entry_not_auto_deleted"
            if not record.is_staging:
                if record.kind != "entry":
                    return False, "not_a_cache_entry"
                if not record.valid_light:
                    return False, f"invalid_entry_not_auto_deleted:{record.invalid_reason}"
                if not _is_within(record.path, source.entries_dir):
                    return False, "path_outside_entry_root"
                entry_resolved = _resolve_within(record.path, source.entries_dir)
                if entry_resolved is None:
                    return False, "path_containment_failed"
            else:
                allowed = [source.trash_dir, *source.temp_dirs]
                if not any(
                    _is_within(record.path, allowed_dir)
                    and _resolve_within(record.path, allowed_dir) is not None
                    for allowed_dir in allowed
                ):
                    return False, "staging_path_containment_failed"
            if record.protected_reasons:
                return False, "protected:" + ",".join(record.protected_reasons)
            if record.active_lock:
                return False, f"active_lock:{record.active_lock_reason}"
            if active_policy.eviction_order == "lru" and record.kind == "entry":
                if record.last_use is None or record.last_use_source != "entry_metadata":
                    return False, "lru_metadata_unavailable"
            if (
                not record.is_staging
                and min_retention_seconds is not None
                and record.created_at is not None
                and now - record.created_at < min_retention_seconds
            ):
                return False, "min_retention_period"
            return True, None

        # Precompute statuses and skip ineligible entries with explicit reasons.
        eligible_entries: list[EntryRecord] = []
        eligible_staging: list[EntryRecord] = []
        for record in scan.entries:
            if record.namespace not in CANONICAL_NAMESPACES:
                skip(record, "unknown_namespace")
                continue
            if record.is_staging and active_policy.stale_staging_age_hours is None:
                skip(record, "staging_retention_not_configured")
                continue
            source_for_lock = sources_by_id.get(record.source_id)
            if source_for_lock is not None:
                probe = scan.access_locks.get(source_for_lock.source_id, "absent")
                if probe in ("active", "unverifiable"):
                    skip(record, f"namespace_access_lock_{probe}")
                    continue
            if active_policy.eviction_order == "lru" and record.kind == "entry":
                source = sources_by_id.get(record.source_id)
                if (
                    source is not None
                    and source.cleanup_mode == CLEANUP_MODE_APPLY
                    and (
                        record.last_use is None
                        or record.last_use_source != "entry_metadata"
                    )
                ):
                    skip(record, "lru_metadata_unavailable")
                    continue
            ok, reason = is_eligible(record)
            if not ok:
                if (
                    record.is_staging
                    and active_policy.stale_staging_age_hours is None
                    and record.kind in {"staging", "trash"}
                    and reason != "report_only_namespace"
                ):
                    skip(record, "staging_retention_not_configured")
                elif reason is not None:
                    skip(record, reason)
                continue
            if record.is_staging:
                eligible_staging.append(record)
            else:
                eligible_entries.append(record)

        def add_action(record: EntryRecord, reason: str) -> bool:
            path_key = str(record.path)
            if path_key in selected_paths:
                return False
            order_key = self._entry_age_order_key(record, active_policy.eviction_order)
            if order_key is None:
                skip(record, f"{active_policy.eviction_order}_order_unavailable")
                return False
            action = PlanAction(
                namespace=record.namespace,
                path=record.path,
                key=record.key,
                kind=record.kind,
                reason=reason,
                logical_bytes=record.logical_bytes,
                physical_bytes=record.physical_bytes,
                signature_hash=record.signature_hash,
                created_at=record.created_at,
                created_at_source=record.created_at_source,
                last_use=record.last_use,
                last_use_source=record.last_use_source,
                source_id=record.source_id,
            )
            actions.append(action)
            selected_paths.add(path_key)
            return True

        def sort_records(records: list[EntryRecord]) -> list[EntryRecord]:
            if active_policy.eviction_order == "lru":
                return sorted(
                    records,
                    key=lambda item: (
                        item.last_use if item.last_use is not None else float("inf"),
                        str(item.path),
                    ),
                )
            return sorted(
                records,
                key=lambda item: (
                    item.created_at
                    if item.created_at is not None
                    else float(item.mtime_ns) / 1_000_000_000.0,
                    str(item.path),
                ),
            )

        ordered_entries = sort_records(eligible_entries)
        # Age-based cleanup.
        if active_policy.max_entry_age_days is not None:
            threshold = now - active_policy.max_entry_age_days * 86400.0
            for record in ordered_entries:
                if record.created_at is None:
                    skip(record, "entry_timestamp_unavailable")
                    continue
                if record.created_at <= threshold and add_action(record, "max_entry_age"):
                    pass
        # Stale staging/trash cleanup.
        if active_policy.stale_staging_age_hours is not None:
            threshold = now - active_policy.stale_staging_age_hours * 3600.0
            for record in sort_records(eligible_staging):
                if record.created_at is None:
                    skip(record, "staging_timestamp_unavailable")
                    continue
                if record.created_at <= threshold:
                    add_action(
                        record,
                        "stale_trash_recovery" if record.kind == "trash" else "stale_staging",
                    )
        # Per-namespace max bytes / count.
        for selector, limit_bytes in active_policy.max_namespace_bytes.items():
            matching = [
                entry
                for entry in ordered_entries
                if _namespace_matches(entry.namespace, selector)
            ]
            current_bytes = sum(
                entry.logical_bytes
                for entry in scan.entries
                if entry.kind == "entry"
                and entry.namespace in _expand_namespace_selector(selector)
            ) - sum(
                action.logical_bytes
                for action in actions
                if action.kind == "entry"
                and action.namespace in _expand_namespace_selector(selector)
            )
            for entry in matching:
                if current_bytes <= limit_bytes:
                    break
                if add_action(entry, f"max_namespace_bytes:{selector}"):
                    current_bytes -= entry.logical_bytes
            if current_bytes > limit_bytes:
                warnings.append(
                    f"namespace {selector} remains above max bytes: {current_bytes} > {limit_bytes}"
                )
        for selector, max_entries in active_policy.max_namespace_entries.items():
            matching = [
                entry
                for entry in ordered_entries
                if _namespace_matches(entry.namespace, selector)
            ]
            selected_for_ns = sum(
                1
                for action in actions
                if action.kind == "entry"
                and action.namespace in _expand_namespace_selector(selector)
            )
            current_count = (
                sum(
                    1
                    for entry in scan.entries
                    if entry.kind == "entry"
                    and entry.namespace in _expand_namespace_selector(selector)
                )
                - selected_for_ns
            )
            for entry in matching:
                if current_count <= max_entries:
                    break
                if add_action(entry, f"max_namespace_entries:{selector}"):
                    current_count -= 1
            if current_count > max_entries:
                warnings.append(
                    f"namespace {selector} remains above max entries: "
                    f"{current_count} > {max_entries}"
                )
        # Global max total bytes.
        if active_policy.max_total_bytes is not None:
            current_total = (
                sum(
                    entry.logical_bytes
                    for entry in scan.entries
                    if entry.kind == "entry" and not entry.legacy
                )
                - sum(action.logical_bytes for action in actions if action.kind == "entry")
            )
            # Include all eligible entry records regardless legacy for remaining-adjustment.
            current_total = (
                sum(entry.logical_bytes for entry in scan.entries if entry.kind == "entry")
                - sum(action.logical_bytes for action in actions if action.kind == "entry")
            )
            for entry in ordered_entries:
                if current_total <= active_policy.max_total_bytes:
                    break
                if add_action(entry, "max_total_bytes"):
                    current_total -= entry.logical_bytes
            if current_total > active_policy.max_total_bytes:
                warnings.append(
                    "cache remains above max_total_bytes: "
                    f"{current_total} > {active_policy.max_total_bytes}"
                )
        # Unselected entries skipped with policy reason.
        selected_keys = {
            (action.namespace, action.path) for action in actions
        }
        for record in eligible_entries + eligible_staging:
            if (record.namespace, record.path) not in selected_keys:
                skip(
                    record,
                    "within_retention_policy"
                    if active_policy.has_constraints()
                    else "no_cleanup_policy",
                )
        actions.sort(
            key=lambda action: (action.namespace, action.created_at or 0.0, str(action.path))
        )
        logical_reclaimable = sum(action.logical_bytes for action in actions)
        physical_reclaimable = sum(action.physical_bytes for action in actions)
        if not active_policy.has_constraints():
            warnings.append("no cleanup policy constraints configured; no deletion actions planned")
        plan_payload: dict[str, Any] = {
            "schema_version": MAINTENANCE_SCHEMA_VERSION,
            "kind": "cache-maintenance-plan",
            "created_at": _utc_iso(time.time()),
            "project_root": str(self.project_root),
            "cache_root": str(self.cache_root),
            "policy": active_policy.to_dict(),
            "policy_constraints_present": active_policy.has_constraints(),
            "eviction_order": active_policy.eviction_order,
            "actions": [action.to_dict() for action in actions],
            "skipped": skipped,
            "reclaimable_bytes": logical_reclaimable,
            "reclaimable_physical_bytes": physical_reclaimable,
            "skipped_logical_bytes": sum(item["logical_bytes"] for item in skipped),
            "warnings": warnings,
            "totals": {
                "action_count": len(actions),
                "skipped_count": len(skipped),
            },
            "elapsed_ms": round((time.monotonic() - started) * 1000.0, 3),
            "measured": True,
        }
        return plan_payload

    # -------------------------------- cleanup --------------------------------
    def _safe_remove_tree(self, path: Path, *, root: Path) -> int:
        if path.is_symlink():
            raise MaintenanceError(f"refusing symlink deletion target: {path}")
        resolved = _resolve_within(path, root)
        if resolved is None:
            raise MaintenanceError(f"path containment failed for deletion: {path}")
        removed_bytes = 0
        try:
            info = resolved.lstat()
        except OSError as exc:
            raise MaintenanceError(f"deletion target unreadable: {exc}") from exc
        if stat.S_ISREG(info.st_mode):
            resolved.unlink()
            return info.st_size
        if not stat.S_ISDIR(info.st_mode):
            raise MaintenanceError(f"unsupported deletion target type: {resolved}")
        stack: list[Path] = [resolved]
        order: list[Path] = []
        while stack:
            current = stack.pop()
            order.append(current)
            with os.scandir(current) as iterator:
                for item in iterator:
                    child = Path(item.path)
                    child_info = child.lstat()
                    if stat.S_ISLNK(child_info.st_mode):
                        raise MaintenanceError(f"refusing symlink inside deletion target: {child}")
                    if stat.S_ISDIR(child_info.st_mode):
                        stack.append(child)
                    elif stat.S_ISREG(child_info.st_mode):
                        removed_bytes += child_info.st_size
                        child.unlink()
                    else:
                        raise MaintenanceError(f"unsupported filesystem entry: {child}")
        for directory in reversed(order):
            directory.rmdir()
        return removed_bytes

    def clean(
        self,
        policy: CachePolicy | None = None,
        *,
        apply: bool = False,
        plan_data: dict[str, Any] | None = None,
        report_file: Path | None = None,
    ) -> dict[str, Any]:
        started = time.monotonic()
        active_policy = policy or CachePolicy()
        if plan_data is not None:
            if plan_data.get("schema_version") != MAINTENANCE_SCHEMA_VERSION:
                raise MaintenanceError("unsupported plan schema version")
            if plain_text(plan_data.get("project_root")) != str(self.project_root):
                raise MaintenanceError("plan project_root does not match current project root")
            if plain_text(plan_data.get("cache_root")) != str(self.cache_root):
                raise MaintenanceError("plan cache_root does not match current cache root")
            raw_policy = plan_data.get("policy")
            active_policy = CachePolicy.from_dict(
                raw_policy if isinstance(raw_policy, dict) else active_policy.to_dict()
            )
            plan_payload = plan_data
        else:
            plan_payload = self.plan(active_policy)
        report: dict[str, Any] = {
            "schema_version": MAINTENANCE_SCHEMA_VERSION,
            "kind": "cache-maintenance-clean",
            "mode": "apply" if apply else "dry-run",
            "applied": False,
            "project_root": str(self.project_root),
            "cache_root": str(self.cache_root),
            "policy": active_policy.to_dict(),
            "policy_constraints_present": active_policy.has_constraints(),
            "planned_actions": len(plan_payload.get("actions", [])),
            "planned_reclaimable_bytes": int(plan_payload.get("reclaimable_bytes", 0)),
            "deleted": [],
            "skipped": list(plan_payload.get("skipped", [])),
            "failed": [],
            "reclaimed_bytes": 0,
            "reclaimed_bytes_by_namespace": {},
            "warnings": list(plan_payload.get("warnings", [])),
            "elapsed_ms": 0.0,
            "measured": True,
        }
        if not apply:
            report["plan"] = plan_payload
            report["elapsed_ms"] = round((time.monotonic() - started) * 1000.0, 3)
            return report
        if not active_policy.has_constraints():
            report["skipped"].append(
                {
                    "reason": "no_cleanup_policy",
                    "detail": "explicit cleanup policy constraints are required for --apply",
                }
            )
            report["elapsed_ms"] = round((time.monotonic() - started) * 1000.0, 3)
            return report
        # Re-scan newest state and recompute protection/locks.
        self._scan_cache = None
        self._protection_cache = None
        fresh_scan = self.scan()
        fresh_protection = self._apply_protection(fresh_scan.entries, active_policy)
        del fresh_protection
        sources_by_id = {source.source_id: source for source in fresh_scan.sources}
        fresh_by_path = {str(record.path): record for record in fresh_scan.entries}
        actions = plan_payload.get("actions", [])
        if not isinstance(actions, list):
            raise MaintenanceError("plan actions must be a list")
        actions_by_source: dict[str, list[dict[str, Any]]] = {}
        for action in actions:
            if not isinstance(action, dict):
                continue
            namespace = str(action.get("namespace") or "")
            if namespace not in CANONICAL_NAMESPACES:
                report["failed"].append(
                    {
                        "path": action.get("path"),
                        "namespace": namespace,
                        "reason": "unknown_namespace",
                    }
                )
                continue
            source_id = str(action.get("source_id") or "")
            actions_by_source.setdefault(source_id, []).append(action)
        for source_id, source_actions in sorted(actions_by_source.items()):
            source = sources_by_id.get(source_id)
            if source is None:
                for action in source_actions:
                    report["failed"].append(
                        {
                            "path": action.get("path"),
                            "namespace": action.get("namespace"),
                            "reason": "source_unknown",
                        }
                    )
                continue
            if source.cleanup_mode != CLEANUP_MODE_APPLY:
                for action in source_actions:
                    report["skipped"].append(
                        {
                            "path": action.get("path"),
                            "namespace": action.get("namespace"),
                            "reason": f"report_only_namespace:{source.cleanup_reason}",
                        }
                    )
                continue
            if not source.marker_ok:
                for action in source_actions:
                    report["skipped"].append(
                        {
                            "path": action.get("path"),
                            "namespace": action.get("namespace"),
                            "reason": f"ownership_unverified:{source.marker_reason}",
                        }
                    )
                continue
            if source.root.is_symlink() or not source.root.is_dir():
                for action in source_actions:
                    report["skipped"].append(
                        {
                            "path": action.get("path"),
                            "namespace": action.get("namespace"),
                            "reason": "cache_root_unverified",
                        }
                    )
                continue
            probe = probe_access_lock(source.access_lock_root)
            if probe in ("active", "unverifiable"):
                for action in source_actions:
                    report["skipped"].append(
                        {
                            "path": action.get("path"),
                            "namespace": action.get("namespace"),
                            "reason": f"namespace_access_lock_{probe}",
                        }
                    )
                continue
            try:
                with cache_access_lock(source.access_lock_root, shared=False):
                    marker_ok_now = self._marker_still_valid(source)
                    if not marker_ok_now:
                        for action in source_actions:
                            report["skipped"].append(
                                {
                                    "path": action.get("path"),
                                    "namespace": action.get("namespace"),
                                    "reason": "ownership_changed_after_plan",
                                }
                            )
                        continue
                    for action in source_actions:
                        action_path = Path(str(action.get("path") or ""))
                        fresh_record = fresh_by_path.get(str(action_path))
                        self._apply_one_action(
                            source=source,
                            namespace=str(action.get("namespace") or ""),
                            action=action,
                            fresh_record=fresh_record,
                            policy=active_policy,
                            report=report,
                        )
            except (OSError, MaintenanceError) as exc:
                for action in source_actions:
                    path_text = str(action.get("path") or "")
                    if not any(
                        item.get("path") == path_text
                        for item in report["deleted"] + report["skipped"] + report["failed"]
                    ):
                        report["failed"].append(
                            {
                                "path": path_text,
                                "namespace": action.get("namespace"),
                                "reason": f"namespace_lock_or_cleanup_error:{type(exc).__name__}",
                            }
                        )
        report["applied"] = True
        report["reclaimed_bytes"] = sum(
            int(item.get("bytes", 0)) for item in report["deleted"]
        )
        by_ns: dict[str, int] = {}
        for item in report["deleted"]:
            ns = str(item.get("namespace") or "unknown")
            by_ns[ns] = by_ns.get(ns, 0) + int(item.get("bytes", 0))
        report["reclaimed_bytes_by_namespace"] = by_ns
        report["elapsed_ms"] = round((time.monotonic() - started) * 1000.0, 3)
        # Persist last report only for explicit apply; never during dry-run.
        try:
            target = report_file or (
                self.cache_root / "maintenance" / "last-report.json"
            )
            target = Path(target).expanduser()
            if not self.cache_root.is_symlink() and self.cache_root.is_dir():
                atomic_write_json(target, report)
        except OSError:
            report["warnings"].append("could not write maintenance report file")
        return report

    def _marker_still_valid(self, source: SourceSpec) -> bool:
        marker_path = source.marker_path
        if source.layout == "bundle":
            ok, _ = _validate_marker(
                marker_path,
                owner="stickman-studio:bundles-cache",
                namespace="stickman-bundles-v1",
            )
            return ok
        if source.layout == "stills":
            ok, _ = _validate_marker(
                marker_path,
                owner="stickman-studio:stills-cache",
                namespace_prefix="stickman-stills-",
            )
            return ok
        if source.layout == "page":
            review_root = source.root.parent
            review_ok, _ = _validate_marker(
                review_root / ".stickman-stills-review.json",
                owner="stickman-studio:review",
            )
            if not review_ok:
                return False
            if source.marker_path.name == ".stickman-review-page-cache.json":
                if not source.marker_path.is_file():
                    return False
                ok, _ = _validate_marker(
                    source.marker_path,
                    owner="stickman-studio:review-page-cache",
                    namespace="stickman-review-pages-v1",
                )
                return ok
            return True
        if source.layout == "review_legacy":
            ok, _ = _validate_marker(
                marker_path,
                owner="stickman-studio:review",
            )
            return ok
        if source.layout in ("audio_validation", "audio_master"):
            ok, _ = _validate_marker(
                marker_path, owner="stickman-studio:audio", schema_version="1.0"
            )
            return ok
        if source.layout == "video":
            ok, _ = _validate_marker(
                marker_path,
                owner="stickman-studio:video-cache",
                namespace="stickman-video-v1",
            )
            return ok
        if source.layout == "final_mux":
            ok, _ = _validate_marker(
                marker_path,
                owner="stickman-studio:final-mux-cache",
                namespace="stickman-final-mux-v1",
            )
            return ok
        if source.layout == "capability":
            ok, _ = _validate_marker(
                marker_path,
                owner="stickman-studio:capabilities-cache",
                namespace="stickman-capabilities-v1",
            )
            return ok
        return source.marker_ok

    def _apply_one_action(
        self,
        *,
        source: SourceSpec,
        namespace: str,
        action: dict[str, Any],
        fresh_record: EntryRecord | None,
        policy: CachePolicy,
        report: dict[str, Any],
    ) -> None:
        path_text = str(action.get("path") or "")
        action_path = Path(path_text)
        expected_signature = str(action.get("signature_hash") or "")
        planned_kind = str(action.get("kind") or "entry")

        def skip(reason: str) -> None:
            report["skipped"].append(
                {
                    "path": path_text,
                    "namespace": namespace,
                    "reason": reason,
                }
            )

        if fresh_record is None:
            skip("entry_missing_after_plan")
            return
        if fresh_record.active_lock:
            skip(f"active_lock:{fresh_record.active_lock_reason}")
            return
        if fresh_record.protected_reasons:
            skip("protected_after_plan:" + ",".join(fresh_record.protected_reasons))
            return
        if fresh_record.invalid_reason is not None and planned_kind == "entry":
            skip(f"invalid_after_plan:{fresh_record.invalid_reason}")
            return
        if fresh_record.symlink:
            skip("symlink_rejected")
            return
        if fresh_record.kind != planned_kind:
            skip("entry_kind_changed_after_plan")
            return
        if fresh_record.signature_hash != expected_signature:
            skip("entry_changed_after_plan")
            return
        if planned_kind == "entry":
            if not fresh_record.valid_light:
                skip(f"invalid_entry_not_auto_deleted:{fresh_record.invalid_reason}")
                return
            if not _is_within(action_path, source.entries_dir):
                skip("path_containment_failed")
                return
        else:
            allowed = [source.trash_dir, *source.temp_dirs]
            if not any(
                _is_within(action_path, allowed_dir)
                and _resolve_within(action_path, allowed_dir) is not None
                for allowed_dir in allowed
            ):
                skip("staging_path_containment_failed")
                return
        # Staging age recheck.
        if planned_kind == "staging":
            if policy.stale_staging_age_hours is None:
                skip("staging_retention_not_configured")
                return
            try:
                mtime = action_path.lstat().st_mtime
            except OSError:
                skip("entry_missing_after_plan")
                return
            if time.time() - mtime < policy.stale_staging_age_hours * 3600.0:
                skip("staging_not_old_enough_after_replan")
                return
        # Recompute signature immediately before deletion.
        summary_now, logical_now, physical_now, file_count_now, has_symlink, sig_error = (
            _entry_tree_signature(action_path)
        )
        if has_symlink or sig_error is not None:
            skip("symlink_or_unreadable_after_plan")
            return
        signature_now = canonical_sha256(
            {
                "path": str(action_path),
                "logical": logical_now,
                "physical": physical_now,
                "file_count": file_count_now,
                "summary": summary_now,
            }
        )
        if signature_now != expected_signature:
            skip("entry_changed_after_plan")
            return
        # Atomic-ish move to namespace trash, then safe non-following removal.
        trash_root = source.trash_dir
        try:
            if trash_root.is_symlink():
                skip("trash_root_symlink")
                return
            ensure_dir(trash_root)
            if not _is_within(trash_root, source.root):
                skip("trash_path_containment_failed")
                return
            trash_target = trash_root / (
                f"{action_path.name}-{uuid.uuid4().hex[:12]}-{int(time.time())}"
            )
            os.rename(action_path, trash_target)
        except PermissionError as exc:
            report["failed"].append(
                {
                    "path": path_text,
                    "namespace": namespace,
                    "reason": "insufficient_permissions",
                    "error": str(exc),
                }
            )
            return
        except OSError as exc:
            skip(f"rename_failed:{type(exc).__name__}")
            return
        try:
            # Verify moved entry is still the planned content before removal.
            (
                summary_moved,
                moved_logical,
                moved_physical,
                moved_count,
                moved_symlink,
                moved_error,
            ) = _entry_tree_signature(trash_target)
            if moved_symlink or moved_error is not None:
                try:
                    os.rename(trash_target, action_path)
                except OSError:
                    pass
                skip("changed_during_deletion_restored")
                return
            if (
                logical_now != moved_logical
                or physical_now != moved_physical
                or fresh_record.file_count != moved_count
                or file_count_now != moved_count
                or summary_now.get("stable_records_sha256")
                != summary_moved.get("stable_records_sha256")
            ):
                try:
                    os.rename(trash_target, action_path)
                except OSError:
                    pass
                skip("changed_during_deletion_restored")
                return
            removed_bytes = self._safe_remove_tree(trash_target, root=source.root)
        except PermissionError as exc:
            report["failed"].append(
                {
                    "path": path_text,
                    "namespace": namespace,
                    "reason": "insufficient_permissions",
                    "error": str(exc),
                }
            )
            return
        except (OSError, MaintenanceError) as exc:
            report["failed"].append(
                {
                    "path": path_text,
                    "namespace": namespace,
                    "reason": f"deletion_failed_after_move:{type(exc).__name__}",
                    "error": str(exc),
                }
            )
            return
        report["deleted"].append(
            {
                "path": path_text,
                "namespace": namespace,
                "key": str(action.get("key") or ""),
                "kind": planned_kind,
                "reason": str(action.get("reason") or ""),
                "bytes": removed_bytes if removed_bytes else logical_now,
                "physical_bytes": physical_now,
            }
        )

    def report(
        self, *, policy: CachePolicy | None = None, deep: bool = False, media: bool = False
    ) -> dict[str, Any]:
        started = time.monotonic()
        active_policy = policy or CachePolicy()
        inventory = self.inspect()
        stats_payload = self.stats(active_policy)
        verification = self.verify(deep=deep, media=media)
        plan_payload = self.plan(active_policy)
        return {
            "schema_version": MAINTENANCE_SCHEMA_VERSION,
            "kind": "cache-maintenance-report",
            "generated_at": _utc_iso(time.time()),
            "project_root": str(self.project_root),
            "cache_root": str(self.cache_root),
            "inspect": inventory,
            "stats": stats_payload,
            "verification": verification,
            "plan": plan_payload,
            "policy": active_policy.to_dict(),
            "elapsed_ms": round((time.monotonic() - started) * 1000.0, 3),
            "measured": True,
        }


@dataclass
class ProtectionIndex:
    pin_keys: set[tuple[str, str]] = field(default_factory=set)
    pin_keys_any: set[str] = field(default_factory=set)
    pin_paths: list[Path] = field(default_factory=list)
    pins: list[dict[str, Any]] = field(default_factory=list)
    referenced_job_ids: set[str] = field(default_factory=set)
    referenced_input_digests: set[str] = field(default_factory=set)
    referenced_output_shas: set[str] = field(default_factory=set)
    referenced_still_keys: set[str] = field(default_factory=set)
    referenced_still_identities: set[str] = field(default_factory=set)
    referenced_video_keys: set[str] = field(default_factory=set)
    referenced_final_mux_keys: set[str] = field(default_factory=set)
    referenced_page_paths: list[Path] = field(default_factory=list)
    referenced_paths: list[Path] = field(default_factory=list)
    tracked_paths: set[Path] = field(default_factory=set)
    evidence_files: set[str] = field(default_factory=set)

    def summary(self) -> dict[str, Any]:
        return {
            "pin_keys": sorted(f"{ns}:{key}" for ns, key in self.pin_keys),
            "pin_paths": [str(path) for path in self.pin_paths],
            "referenced_job_ids": len(self.referenced_job_ids),
            "referenced_output_shas": len(self.referenced_output_shas),
            "referenced_video_keys": len(self.referenced_video_keys),
            "referenced_final_mux_keys": len(self.referenced_final_mux_keys),
            "referenced_page_paths": len(self.referenced_page_paths),
            "evidence_files": sorted(self.evidence_files),
        }


def plain_text(value: Any) -> str:
    return "" if value is None else str(value)


# ----------------------------------- CLI ------------------------------------
def _parse_size(value: str) -> int:
    text = value.strip().lower()
    multipliers = {
        "b": 1,
        "kb": 1024,
        "mb": 1024**2,
        "gb": 1024**3,
        "tb": 1024**4,
    }
    for suffix in ("tb", "gb", "mb", "kb", "b"):
        if text.endswith(suffix):
            number = text[: -len(suffix)].strip()
            try:
                return int(float(number) * multipliers[suffix])
            except ValueError as exc:
                raise argparse.ArgumentTypeError(f"invalid size: {value}") from exc
    try:
        return int(text)
    except ValueError as exc:
        raise argparse.ArgumentTypeError(f"invalid size: {value}") from exc


def _parse_mapping(values: list[str], *, kind: str) -> dict[str, int]:
    result: dict[str, int] = {}
    for raw in values:
        if "=" not in raw:
            raise argparse.ArgumentTypeError(f"{kind} must be NAME=VALUE")
        name, value = raw.split("=", 1)
        if not name.strip():
            raise argparse.ArgumentTypeError(f"{kind} namespace name must not be empty")
        result[name.strip()] = _parse_size(value) if "bytes" in kind else int(value)
    return result


def _policy_from_args(args: argparse.Namespace, base: CachePolicy | None = None) -> CachePolicy:
    policy = base or CachePolicy()
    if getattr(args, "policy_file", None):
        raw = _safe_json_read(Path(args.policy_file).expanduser())
        if not isinstance(raw, dict):
            raise MaintenanceError("policy file is missing or invalid JSON")
        policy = CachePolicy.from_dict(raw)
    if getattr(args, "max_total_bytes", None) is not None:
        policy.max_total_bytes = _parse_size(args.max_total_bytes)
    if getattr(args, "max_entry_age_days", None) is not None:
        policy.max_entry_age_days = float(args.max_entry_age_days)
    if getattr(args, "min_retention_days", None) is not None:
        policy.min_retention_days = float(args.min_retention_days)
    if getattr(args, "stale_staging_age_hours", None) is not None:
        policy.stale_staging_age_hours = float(args.stale_staging_age_hours)
    if getattr(args, "eviction_order", None) is not None:
        policy.eviction_order = args.eviction_order
    if getattr(args, "max_namespace_bytes", None):
        policy.max_namespace_bytes.update(
            _parse_mapping(args.max_namespace_bytes, kind="namespace_bytes")
        )
    if getattr(args, "max_namespace_entries", None):
        policy.max_namespace_entries.update(
            _parse_mapping(args.max_namespace_entries, kind="namespace_entries")
        )
    if getattr(args, "pin_file", None):
        policy.pin_files.extend(Path(item) for item in args.pin_file)
    if getattr(args, "reference_file", None):
        policy.reference_files.extend(Path(item) for item in args.reference_file)
    return policy


def _add_policy_args(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--policy-file", type=Path, default=None)
    parser.add_argument("--max-total-bytes", default=None)
    parser.add_argument("--max-namespace-bytes", action="append", default=[])
    parser.add_argument("--max-entry-age-days", type=float, default=None)
    parser.add_argument("--min-retention-days", type=float, default=None)
    parser.add_argument("--max-namespace-entries", action="append", default=[])
    parser.add_argument("--stale-staging-age-hours", type=float, default=None)
    parser.add_argument(
        "--eviction-order", choices=("oldest-first", "lru"), default=None
    )
    parser.add_argument("--pin-file", action="append", type=Path, default=[])
    parser.add_argument("--reference-file", action="append", type=Path, default=[])


def _add_common_args(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--project-root", type=Path, default=None)
    parser.add_argument("--cache-root", type=Path, default=None)
    parser.add_argument("--review-root", action="append", type=Path, default=[])
    parser.add_argument("--json", action="store_true")


def _human_inspect(payload: dict[str, Any]) -> str:
    lines = [
        "Cache Inventory",
        f"Project root: {payload['project_root']}",
        f"Cache root: {payload['cache_root']}",
        "",
        "Managed namespaces:",
    ]
    for namespace, item in payload["namespaces"].items():
        marker = "ok" if item["marker_ok"] else ",".join(item["marker_reason"])
        cleanup = item["cleanup_mode"]
        if item["cleanup_report_only_reason"]:
            cleanup += f" ({item['cleanup_report_only_reason']})"
        lines.append(
            f"- {namespace}: present={item['present']} entries={item['entry_count']} "
            f"marker={marker} cleanup={cleanup} locks={','.join(item['lock_style']) or '-'}"
        )
    if payload["unmanaged"]:
        lines.extend(["", "Unmanaged (never cleanup targets):"])
        for item in payload["unmanaged"]:
            lines.append(
                f"- {item['category']} {item['path']} ({item['reason']}) "
                f"logical={item['logical_bytes']} "
                f"physical={item['physical_bytes']}"
            )
    lines.append(f"Elapsed: {payload['elapsed_ms']} ms")
    return "\n".join(lines)


def _human_stats(payload: dict[str, Any]) -> str:
    lines = [
        "Cache Storage & Usage Statistics",
        f"Project root: {payload['project_root']}",
        f"Cache root: {payload['cache_root']}",
        "",
        "| Namespace | Entries | Valid | Invalid | Legacy | Temp | Orphan | "
        "Protected | Active | Logical bytes | Physical bytes | Reclaimable | Reclaimed |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for namespace, item in payload["namespaces"].items():
        lines.append(
            "| "
            + " | ".join(
                [
                    namespace,
                    str(item["entry_count"]),
                    str(item["valid_entries"]),
                    str(item["invalid_entries"]),
                    str(item["legacy_entries"]),
                    str(item["temporary_entries"]),
                    str(item["orphaned_entries"]),
                    str(item["protected_entries"]),
                    str(item["active_locked_entries"]),
                    str(item["logical_bytes"]),
                    str(item["physical_bytes"]),
                    str(item["potentially_reclaimable_bytes"]),
                    str(item["actual_reclaimed_bytes"]),
                ]
            )
            + " |"
        )
    totals = payload["totals"]
    lines.extend(
        [
            "",
            f"Totals: namespaces={totals['namespace_count']} entries={totals['entry_count']} "
            f"valid={totals['valid_entries']} invalid={totals['invalid_entries']} "
            f"legacy={totals['legacy_entries']} temp={totals['temporary_entries']} "
            f"orphan={totals['orphaned_entries']} protected={totals['protected_entries']} "
            f"active={totals['active_locked_entries']}",
            f"Logical bytes={totals['logical_bytes']} physical bytes={totals['physical_bytes']} "
            f"reclaimable={totals['potentially_reclaimable_bytes']} "
            f"actual reclaimed={totals['actual_reclaimed_bytes']}",
        ]
    )
    for namespace, item in payload["namespaces"].items():
        oldest = item.get("oldest_entry")
        newest = item.get("newest_entry")
        lines.append(
            f"- {namespace}: oldest={oldest['created_at'] if oldest else '-'} "
            f"newest={newest['created_at'] if newest else '-'} "
            f"last_use={'available' if item['last_use_available'] else 'unavailable'} "
            f"cleanup={item['cleanup_mode']}"
            + (
                f" ({item['cleanup_report_only_reason']})"
                if item["cleanup_report_only_reason"]
                else ""
            )
        )
        evidence = item.get("usage_evidence") or {}
        if evidence.get("cache_hits") is not None or evidence.get("cache_misses") is not None:
            lines.append(
                f"  usage({evidence.get('note')}): hits={evidence.get('cache_hits')} "
                f"misses={evidence.get('cache_misses')} "
                f"sources={len(evidence.get('sources') or [])}"
            )
    if payload["unmanaged"]:
        lines.extend(["", "Unmanaged paths (not counted in managed totals):"])
        for item in payload["unmanaged"]:
            lines.append(
                f"- {item['category']} {item['path']} "
                f"logical={item['logical_bytes']} physical={item['physical_bytes']} "
                f"reason={item['reason']}"
            )
    lines.append(
        f"Timing: scan={payload['scan_ms']} ms total={payload['elapsed_ms']} ms"
    )
    return "\n".join(lines)


def _human_verify(payload: dict[str, Any]) -> str:
    lines = [
        f"Cache Verification ({payload['mode']}, media={payload['media_verification']})",
        f"OK: {payload['ok']} invalid_entries={payload['invalid_entry_count']}",
    ]
    for namespace, item in payload["namespaces"].items():
        lines.append(
            f"- {namespace}: entries={item['entry_count']} valid={item['valid_entries']} "
            f"invalid={item['invalid_entries']}"
        )
        for issue in item["issues"][:10]:
            lines.append(f"  ! {issue['key']}: {issue['reason']}")
    lines.append(
        f"Timing: scan={payload['scan_ms']} ms verification={payload['verification_ms']} ms "
        f"total={payload['elapsed_ms']} ms"
    )
    return "\n".join(lines)


def _human_plan_or_clean(payload: dict[str, Any]) -> str:
    mode = payload.get("mode", "plan")
    lines = [
        f"Cache Maintenance ({mode})",
        f"Project root: {payload.get('project_root')}",
        f"Cache root: {payload.get('cache_root')}",
    ]
    actions = payload.get("actions") if "actions" in payload else payload.get("deleted", [])
    lines.append(
        f"Planned actions: {payload.get('planned_actions', len(actions or []))} "
        f"reclaimable bytes: {payload.get('reclaimable_bytes', payload.get('reclaimed_bytes', 0))}"
    )
    if payload.get("reclaimed_bytes") is not None and mode == "apply":
        lines.append(f"Reclaimed bytes: {payload.get('reclaimed_bytes')}")
    if payload.get("policy_constraints_present") is False:
        lines.append("Policy: no constraints configured (no deletion actions)")
    if payload.get("eviction_order"):
        lines.append(f"Eviction order: {payload['eviction_order']}")
    lines.append("")
    lines.append("Actions:")
    if not actions:
        lines.append("- none")
    for action in actions or []:
        lines.append(
            f"- [{action.get('namespace')}] {action.get('path')} "
            f"reason={action.get('reason')} "
            f"bytes={action.get('logical_bytes', action.get('bytes'))}"
        )
    skipped = payload.get("skipped") or []
    if skipped:
        lines.extend(["", f"Skipped entries: {len(skipped)}"])
        for item in skipped[:30]:
            lines.append(
                f"- [{item.get('namespace')}] {item.get('path')} reason={item.get('reason')}"
            )
        if len(skipped) > 30:
            lines.append(f"... {len(skipped) - 30} more")
    if payload.get("failed"):
        lines.extend(["", "Failed entries:"])
        for item in payload["failed"]:
            lines.append(
                f"- [{item.get('namespace')}] {item.get('path')} reason={item.get('reason')}"
            )
    warnings = payload.get("warnings") or []
    if warnings:
        lines.extend(["", "Warnings:"])
        for warning in warnings:
            lines.append(f"- {warning}")
    lines.append(f"Elapsed: {payload.get('elapsed_ms')} ms")
    return "\n".join(lines)


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m stickman_studio.pipeline.cache_maintenance",
        description="Read-only-by-default centralized Stickman Studio cache maintenance.",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)
    inspect_p = subparsers.add_parser("inspect", help="List managed and unmanaged cache namespaces")
    _add_common_args(inspect_p)
    stats_p = subparsers.add_parser("stats", help="Report storage and usage statistics")
    _add_common_args(stats_p)
    verify_p = subparsers.add_parser("verify", help="Lightweight or deep cache verification")
    _add_common_args(verify_p)
    verify_p.add_argument("--deep", action="store_true")
    verify_p.add_argument("--media", action="store_true")
    plan_p = subparsers.add_parser("plan", help="Compute a read-only cleanup plan")
    _add_common_args(plan_p)
    _add_policy_args(plan_p)
    plan_p.add_argument("--output", type=Path, default=None)
    clean_p = subparsers.add_parser("clean", help="Dry-run cleanup planning or explicit apply")
    _add_common_args(clean_p)
    _add_policy_args(clean_p)
    clean_p.add_argument("--apply", action="store_true")
    clean_p.add_argument("--plan-file", type=Path, default=None)
    clean_p.add_argument("--report-file", type=Path, default=None)
    report_p = subparsers.add_parser("report", help="Aggregate inventory, stats, verify and plan")
    _add_common_args(report_p)
    _add_policy_args(report_p)
    report_p.add_argument("--deep", action="store_true")
    report_p.add_argument("--media", action="store_true")
    report_p.add_argument("--output", type=Path, default=None)
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)
    try:
        maintenance = CacheMaintenance(
            project_root=args.project_root,
            cache_root=args.cache_root,
            review_roots=tuple(args.review_root),
        )
        if args.command == "inspect":
            payload = maintenance.inspect()
            text = _human_inspect(payload)
            exit_code = 0
        elif args.command == "stats":
            payload = maintenance.stats()
            text = _human_stats(payload)
            exit_code = 0
        elif args.command == "verify":
            payload = maintenance.verify(deep=args.deep, media=args.media)
            text = _human_verify(payload)
            exit_code = 0 if payload["ok"] else 1
        elif args.command == "plan":
            policy = _policy_from_args(args)
            payload = maintenance.plan(policy)
            if args.output is not None:
                output = Path(args.output).expanduser()
                output.parent.mkdir(parents=True, exist_ok=True)
                output.write_text(
                    json.dumps(payload, indent=2, ensure_ascii=False) + "\n",
                    encoding="utf-8",
                )
            text = _human_plan_or_clean({**payload, "mode": "plan"})
            exit_code = 0
        elif args.command == "clean":
            policy = _policy_from_args(args)
            plan_data = None
            if args.plan_file is not None:
                raw = _safe_json_read(Path(args.plan_file).expanduser())
                if not isinstance(raw, dict):
                    raise MaintenanceError("plan file is missing or invalid JSON")
                plan_data = raw
            payload = maintenance.clean(
                policy,
                apply=bool(args.apply),
                plan_data=plan_data,
                report_file=args.report_file,
            )
            text = _human_plan_or_clean(payload)
            exit_code = 0
        else:
            policy = _policy_from_args(args)
            payload = maintenance.report(
                policy=policy, deep=args.deep, media=args.media
            )
            if args.output is not None:
                output = Path(args.output).expanduser()
                output.parent.mkdir(parents=True, exist_ok=True)
                output.write_text(
                    json.dumps(payload, indent=2, ensure_ascii=False) + "\n",
                    encoding="utf-8",
                )
            if args.json:
                text = json.dumps(payload, indent=2, ensure_ascii=False)
            else:
                text = "\n\n".join(
                    [
                        _human_inspect(payload["inspect"]),
                        _human_stats(payload["stats"]),
                        _human_verify(payload["verification"]),
                        _human_plan_or_clean({**payload["plan"], "mode": "plan"}),
                    ]
                )
            exit_code = 0
    except (MaintenanceError, OSError, ValueError) as exc:
        if getattr(args, "json", False):
            print(
                json.dumps(
                    {
                        "ok": False,
                        "error_type": type(exc).__name__,
                        "code": getattr(exc, "code", type(exc).__name__),
                        "error": str(exc),
                    },
                    indent=2,
                ),
                file=sys.stderr,
            )
        else:
            print(f"error: {exc}", file=sys.stderr)
        return 1
    if getattr(args, "json", False):
        print(json.dumps(payload, indent=2, ensure_ascii=False))
    else:
        print(text)
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
