"""Independent content-addressed contact-sheet page cache for Stage 7.6.3."""

from __future__ import annotations

import fcntl
import json
import os
import shutil
import tempfile
import time
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from PIL import Image, ImageFont, UnidentifiedImageError

from ...utils.files import atomic_write_json, ensure_dir, sha256_file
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
from .layout import PagePlan, caption_lines
from .models import (
    REVIEW_SCHEMA_VERSION,
    SHEET_RENDERER_VERSION,
    ContactSheetOptions,
    PageArtifact,
    Stage3StillRecord,
)

PAGE_CACHE_NAMESPACE = "stickman-review-pages-v1"
PAGE_IDENTITY_VERSION = "1.0"
SHEET_COMPOSER_VERSION = "2.0"
PAGE_CACHE_MARKER_FILENAME = ".stickman-review-page-cache.json"
PAGE_CACHE_MARKER_OWNER = "stickman-studio:review-page-cache"
_FONT_IDENTITY: dict[str, Any] | None = None


@dataclass(frozen=True)
class PageCacheLookup:
    hit: bool
    key: str
    reason: str
    page: PageArtifact | None = None
    lookup_ms: float = 0.0
    verification_ms: float = 0.0
    bytes_read: int = 0
    bytes_reused: int = 0


@dataclass(frozen=True)
class PageCacheStoreResult:
    stored: bool
    key: str
    reason: str
    page_path: Path | None = None
    store_ms: float = 0.0
    bytes_written: int = 0
    error: str | None = None


def _font_identity() -> dict[str, Any]:
    global _FONT_IDENTITY
    if _FONT_IDENTITY is not None:
        return dict(_FONT_IDENTITY)
    module_path = Path(getattr(ImageFont, "__file__", "") or "")
    module_sha: str | None = None
    if module_path.is_file():
        try:
            module_sha = sha256_file(module_path)
        except OSError:
            module_sha = None
    _FONT_IDENTITY = {
        "pillow_version": getattr(Image, "__version__", "unknown"),
        "image_font_module_sha256": module_sha,
        "font_resolver": "pillow-load-default",
    }
    return dict(_FONT_IDENTITY)


def _record_payload(record: Stage3StillRecord) -> dict[str, Any]:
    first, second = caption_lines(record)
    return {
        "job_id": record.job_id,
        "input_digest": record.input_digest,
        "output_sha256": record.output_sha256,
        "output_size_bytes": record.output_size_bytes,
        "placeholder_status": (
            record.source_status if not record.source_valid else None
        ),
        "source_valid": record.source_valid,
        "frame": record.frame,
        "shot_id": record.shot_id,
        "shot_index": record.shot_index,
        "template_id": record.template_id,
        "local_frame": record.local_frame,
        "expected_width": record.expected_width,
        "expected_height": record.expected_height,
        "image_format": record.image_format,
        "visible_labels": [first, second],
    }


def page_identity_payload(
    plan: PagePlan, options: ContactSheetOptions
) -> dict[str, Any]:
    return {
        "schema_version": REVIEW_SCHEMA_VERSION,
        "namespace": PAGE_CACHE_NAMESPACE,
        "page_identity_version": PAGE_IDENTITY_VERSION,
        "renderer_version": SHEET_RENDERER_VERSION,
        "composer_version": SHEET_COMPOSER_VERSION,
        "page_index": int(plan.page_index),
        "options": options.to_dict(),
        "dimensions": {
            "page_width": options.page_width,
            "page_height": options.page_height,
            "tiles_per_page": options.tiles_per_page,
        },
        "fonts": _font_identity(),
        "records": [_record_payload(record) for record in plan.records],
    }


def page_identity_key(plan: PagePlan, options: ContactSheetOptions) -> str:
    return canonical_sha256(page_identity_payload(plan, options))


def page_filename(page_index: int, options: ContactSheetOptions) -> str:
    extension = "jpg" if options.image_format == "jpeg" else "png"
    return f"page-{page_index:04d}.{extension}"


def _validate_page_image(
    path: Path, options: ContactSheetOptions
) -> tuple[int, int]:
    expected_format = "JPEG" if options.image_format == "jpeg" else "PNG"
    try:
        with Image.open(path) as image:
            image_format = image.format
            size = image.size
            if image_format != expected_format:
                raise ValueError(
                    f"page format {image_format!r} does not match {expected_format!r}"
                )
            if size != (options.page_width, options.page_height):
                raise ValueError(
                    f"page dimensions {size[0]}x{size[1]} do not match "
                    f"{options.page_width}x{options.page_height}"
                )
    except (OSError, UnidentifiedImageError, ValueError) as exc:
        raise ValueError(f"cached contact-sheet page is invalid: {exc}") from exc
    return size[0], size[1]


class PageCache:
    """Per-page content-addressed cache under the owned review workspace."""

    def __init__(self, root: Path) -> None:
        self.root = Path(root).resolve()
        self.cache_dir = self.root / "page-cache" / "entries"
        self.locks_dir = self.root / "page-cache" / "locks"
        self.tmp_dir = self.root / "page-cache" / "tmp"
        self.marker_path = self.root / "page-cache" / PAGE_CACHE_MARKER_FILENAME

    def _entry_dir(self, key: str) -> Path:
        return self.cache_dir / key[:2] / key

    def _ensure_marker(self) -> None:
        ensure_dir(self.root / "page-cache")
        ensure_dir(self.cache_dir)
        ensure_dir(self.locks_dir)
        ensure_dir(self.tmp_dir)
        if not self.marker_path.is_file():
            existing = [
                item.name
                for item in (self.root / "page-cache").iterdir()
                if item.name
                not in {
                    "entries",
                    "locks",
                    "tmp",
                    "fallback",
                    PAGE_CACHE_MARKER_FILENAME,
                }
            ]
            if existing:
                raise ValueError("refusing unmarked non-empty page cache directory")
            atomic_write_json(
                self.marker_path,
                {
                    "schema_version": REVIEW_SCHEMA_VERSION,
                    "owner": PAGE_CACHE_MARKER_OWNER,
                    "namespace": PAGE_CACHE_NAMESPACE,
                    "page_identity_version": PAGE_IDENTITY_VERSION,
                },
            )

    @contextmanager
    def _key_lock(self, key: str) -> Iterator[None]:
        ensure_dir(self.locks_dir)
        handle = (self.locks_dir / f"{key}.lock").open("a+", encoding="utf-8")
        try:
            fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
            yield
        finally:
            try:
                fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
            finally:
                handle.close()

    def lookup(
        self, plan: PagePlan, options: ContactSheetOptions
    ) -> PageCacheLookup:
        started = time.monotonic()
        key = page_identity_key(plan, options)
        with cache_access_lock(self.root, shared=True):
            entry_dir = self._entry_dir(key)
            lookup_ms = round((time.monotonic() - started) * 1000.0, 3)
            if not entry_dir.is_dir():
                return PageCacheLookup(
                    hit=False, key=key, reason="page cache entry is missing", lookup_ms=lookup_ms
                )
            verification_started = time.monotonic()
            bytes_read = 0
            try:
                page, bytes_read = self._validate_entry(entry_dir, key, plan, options)
            except (OSError, ValueError, KeyError, TypeError, ManifestError) as exc:
                return PageCacheLookup(
                    hit=False,
                    key=key,
                    reason=f"page cache entry invalid and left untouched: {exc}",
                    lookup_ms=lookup_ms,
                    verification_ms=round(
                        (time.monotonic() - verification_started) * 1000.0, 3
                    ),
                    bytes_read=bytes_read,
                )
            return PageCacheLookup(
                hit=True,
                key=key,
                reason="cache hit",
                page=page,
                lookup_ms=lookup_ms,
                verification_ms=round((time.monotonic() - verification_started) * 1000.0, 3),
                bytes_read=bytes_read,
                bytes_reused=page.size_bytes,
            )

    def _validate_entry(
        self,
        entry_dir: Path,
        key: str,
        plan: PagePlan,
        options: ContactSheetOptions,
    ) -> tuple[PageArtifact, int]:
        bytes_read = 0
        items = list(entry_dir.iterdir())
        if any(item.is_symlink() for item in items):
            raise ValueError("symlink in page cache entry")
        manifest_path = entry_dir / "manifest.json"
        if not manifest_path.is_file():
            raise ValueError("manifest.json is missing")
        bytes_read += manifest_path.stat().st_size
        manifest = load_manifest(manifest_path)
        validation = validate_manifest(manifest, artifact_root=entry_dir)
        if not validation.ok:
            summary = "; ".join(f"{issue.code}:{issue.path}" for issue in validation.issues)
            raise ValueError(f"manifest validation failed: {summary}")
        metadata = manifest.metadata
        payload = page_identity_payload(plan, options)
        identity_sha = canonical_sha256(payload)
        filename = page_filename(plan.page_index, options)
        if (
            metadata.get("schema_version") != REVIEW_SCHEMA_VERSION
            or metadata.get("cache_namespace") != PAGE_CACHE_NAMESPACE
            or metadata.get("page_identity_version") != PAGE_IDENTITY_VERSION
            or metadata.get("page_key") != key
            or metadata.get("identity_sha256") != identity_sha
            or metadata.get("page_index") != plan.page_index
            or metadata.get("filename") != filename
        ):
            raise ValueError("page cache metadata does not match current page identity")
        identity_path = entry_dir / "identity.json"
        if not identity_path.is_file():
            raise ValueError("identity.json is missing")
        bytes_read += identity_path.stat().st_size
        try:
            raw_identity = json.loads(identity_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise ValueError(f"identity.json is unreadable: {exc}") from exc
        if raw_identity != payload:
            raise ValueError("identity.json does not match current page inputs")
        if len(manifest.outputs) != 1 or manifest.outputs[0].path != filename:
            raise ValueError("manifest outputs are not the expected page artifact")
        page_path = entry_dir / filename
        if not page_path.is_file():
            raise ValueError("page artifact is missing")
        current_fp = fingerprint_file(page_path, root=entry_dir)
        if not manifest.outputs[0].matches(current_fp):
            raise ValueError("page artifact does not match manifest fingerprint")
        width, height = _validate_page_image(page_path, options)
        return (
            PageArtifact(
                page_index=plan.page_index,
                filename=filename,
                path=str(page_path.resolve()),
                width=width,
                height=height,
                tile_count=len(plan.records),
                sha256=current_fp.sha256,
                size_bytes=current_fp.size_bytes,
            ),
            bytes_read,
        )

    def store(
        self,
        plan: PagePlan,
        options: ContactSheetOptions,
        source_page: Path,
    ) -> PageCacheStoreResult:
        started = time.monotonic()
        key = page_identity_key(plan, options)
        try:
            self._ensure_marker()
        except (OSError, ValueError) as exc:
            return PageCacheStoreResult(
                stored=False,
                key=key,
                reason=f"page cache unavailable: {exc}",
                store_ms=round((time.monotonic() - started) * 1000.0, 3),
            )
        with cache_access_lock(self.root, shared=True):
            entry_dir = self._entry_dir(key)
            if entry_dir.exists():
                return PageCacheStoreResult(
                    stored=False,
                    key=key,
                    reason="page cache entry already exists and was left untouched",
                    store_ms=round((time.monotonic() - started) * 1000.0, 3),
                )
            filename = page_filename(plan.page_index, options)
            stage_dir: Path | None = None
            try:
                _validate_page_image(source_page, options)
                with self._key_lock(key):
                    if entry_dir.exists():
                        return PageCacheStoreResult(
                            stored=False,
                            key=key,
                            reason="page cache entry was published concurrently and left untouched",
                            store_ms=round((time.monotonic() - started) * 1000.0, 3),
                        )
                    stage_dir = Path(tempfile.mkdtemp(prefix=f"{key[:16]}-", dir=self.tmp_dir))
                    page_path = stage_dir / filename
                    shutil.copyfile(source_page, page_path)
                    _validate_page_image(page_path, options)
                    payload = page_identity_payload(plan, options)
                    identity_path = stage_dir / "identity.json"
                    atomic_write_json(identity_path, payload)
                    manifest = ExecutionManifest(
                        run_id=f"page-cache-{key[:24]}",
                        project_id="stickman-studio-review",
                        project_sha256=key,
                        inputs=(fingerprint_file(identity_path, root=stage_dir),),
                        outputs=(fingerprint_file(page_path, root=stage_dir),),
                        metadata={
                            "schema_version": REVIEW_SCHEMA_VERSION,
                            "cache_namespace": PAGE_CACHE_NAMESPACE,
                            "page_identity_version": PAGE_IDENTITY_VERSION,
                            "page_key": key,
                            "identity_sha256": canonical_sha256(payload),
                            "page_index": plan.page_index,
                            "filename": filename,
                        },
                    )
                    validation = validate_manifest(manifest, artifact_root=stage_dir)
                    if not validation.ok:
                        raise ValueError("staged page cache manifest failed validation")
                    write_manifest(manifest, stage_dir / "manifest.json")
                    ensure_dir(entry_dir.parent)
                    try:
                        os.rename(stage_dir, entry_dir)
                    except OSError:
                        if entry_dir.exists():
                            return PageCacheStoreResult(
                                stored=False,
                                key=key,
                                reason=(
                                    "page cache entry was published concurrently and left untouched"
                                ),
                                store_ms=round((time.monotonic() - started) * 1000.0, 3),
                            )
                        raise
                    final_page = entry_dir / filename
                    bytes_written = sum(
                        item.stat().st_size for item in entry_dir.iterdir() if item.is_file()
                    )
                    return PageCacheStoreResult(
                        stored=True,
                        key=key,
                        reason="stored",
                        page_path=final_page,
                        store_ms=round((time.monotonic() - started) * 1000.0, 3),
                        bytes_written=bytes_written,
                    )
            except (OSError, ValueError, ManifestError) as exc:
                return PageCacheStoreResult(
                    stored=False,
                    key=key,
                    reason="page cache store failed",
                    error=str(exc),
                    store_ms=round((time.monotonic() - started) * 1000.0, 3),
                )
            finally:
                if stage_dir is not None and stage_dir.exists():
                    shutil.rmtree(stage_dir, ignore_errors=True)
