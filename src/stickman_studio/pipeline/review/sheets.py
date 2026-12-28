"""Stage 4 orchestration: contact sheets, review status, and review decisions."""

from __future__ import annotations

import json
import os
import shutil
import time
import uuid
from collections.abc import Sequence
from dataclasses import replace
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, ensure_dir
from ..cache_locks import cache_access_lock
from ..journal import RunJournal
from ..manifest import (
    ExecutionManifest,
    ManifestError,
    fingerprint_file,
    load_manifest,
    validate_manifest,
    write_manifest,
)
from .composer import compose_contact_sheet_page, compose_contact_sheets  # noqa: F401
from .errors import ReviewActionError, ReviewCacheError
from .layout import (
    PagePlan,
    ordered_records,
    paginate,
    sheet_content_digest,
    tile_position,
)
from .ledger import (
    ReviewLedger,
    approval_subject_sha256,
    ledger_lock,
)
from .models import (
    APPROVAL_STATES,
    REVIEW_SCHEMA_VERSION,
    SHEET_RENDERER_VERSION,
    CompositionStats,
    ContactSheetOptions,
    ContactSheetReport,
    ContactSheetRequest,
    PageArtifact,
    ReviewDecision,
    ReviewStatusItem,
    ReviewStatusReport,
    ReviewTimingEvent,
    RunStatus,
    SheetTile,
    Stage3RunSnapshot,
    Stage3StillRecord,
)
from .page_cache import (
    PageCache,
    PageCacheStoreResult,
    page_filename,
)
from .reporting import write_contact_sheet_report
from .source import load_stage3_run
from .timing import append_timing_event, utc_now
from .workspace import ReviewWorkspace


def _new_invocation_id() -> str:
    timestamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%S")
    return f"{timestamp}-{uuid.uuid4().hex[:8]}"


def _cache_request_payload(
    snapshot: Stage3RunSnapshot,
    records: tuple[Stage3StillRecord, ...],
    options: ContactSheetOptions,
    digest: str,
) -> dict[str, Any]:
    return {
        "schema_version": REVIEW_SCHEMA_VERSION,
        "renderer_version": SHEET_RENDERER_VERSION,
        "sheet_digest": digest,
        "production_id": snapshot.project_id,
        "production_sha256": snapshot.production_sha256,
        "options": options.to_dict(),
        "records": [
            {
                "job_id": record.job_id,
                "input_digest": record.input_digest,
                "output_sha256": record.output_sha256,
                "frame": record.frame,
                "shot_id": record.shot_id,
                "shot_index": record.shot_index,
                "template_id": record.template_id,
                "local_frame": record.local_frame,
                "expected_width": record.expected_width,
                "expected_height": record.expected_height,
                "image_format": record.image_format,
                "source_status": record.source_status,
                "source_valid": record.source_valid,
            }
            for record in ordered_records(records)
        ],
    }


def _index_payload(
    digest: str, pages: tuple[PageArtifact, ...]
) -> dict[str, Any]:
    return {
        "schema_version": REVIEW_SCHEMA_VERSION,
        "renderer_version": SHEET_RENDERER_VERSION,
        "sheet_digest": digest,
        "pages": [
            {
                "page_index": page.page_index,
                "filename": page.filename,
                "width": page.width,
                "height": page.height,
                "tile_count": page.tile_count,
                "sha256": page.sha256,
                "size_bytes": page.size_bytes,
            }
            for page in pages
        ],
    }


def _write_cache_entry(
    stage_dir: Path,
    snapshot: Stage3RunSnapshot,
    records: tuple[Stage3StillRecord, ...],
    options: ContactSheetOptions,
    digest: str,
    pages: tuple[PageArtifact, ...],
) -> None:
    request_payload = _cache_request_payload(snapshot, records, options, digest)
    request_path = stage_dir / "request.json"
    atomic_write_json(request_path, request_payload)
    index_path = stage_dir / "index.json"
    atomic_write_json(index_path, _index_payload(digest, pages))
    output_paths = [index_path]
    for page in pages:
        page_path = stage_dir / page.filename
        if not page_path.is_file():
            raise ReviewCacheError(f"composed page is missing: {page_path}")
        output_paths.append(page_path)
    manifest = ExecutionManifest(
        run_id=f"review-sheet-{digest[:24]}",
        project_id=snapshot.project_id,
        project_sha256=snapshot.production_sha256,
        inputs=(fingerprint_file(request_path, root=stage_dir),),
        outputs=tuple(fingerprint_file(path, root=stage_dir) for path in output_paths),
        metadata={
            "schema_version": REVIEW_SCHEMA_VERSION,
            "renderer_version": SHEET_RENDERER_VERSION,
            "sheet_digest": digest,
            "options": options.to_dict(),
            "page_count": len(pages),
            "tile_count": sum(page.tile_count for page in pages),
        },
    )
    validation = validate_manifest(manifest, artifact_root=stage_dir)
    if not validation.ok:
        summary = "; ".join(f"{issue.code}:{issue.path}" for issue in validation.issues)
        raise ReviewCacheError(f"staged contact-sheet manifest failed validation: {summary}")
    write_manifest(manifest, stage_dir / "manifest.json")


def _lookup_cache(
    workspace: ReviewWorkspace,
    digest: str,
    expected_page_count: int,
) -> tuple[tuple[PageArtifact, ...] | None, str | None]:
    with cache_access_lock(workspace.root, shared=True):
        entry_dir = workspace.sheet_cache_dir / digest[:2] / digest
        if not entry_dir.is_dir():
            return None, None
        manifest_path = entry_dir / "manifest.json"
        index_path = entry_dir / "index.json"
        try:
            if not manifest_path.is_file() or not index_path.is_file():
                raise ValueError("cache entry manifest.json or index.json is missing")
            manifest = load_manifest(manifest_path)
            validation = validate_manifest(manifest, artifact_root=entry_dir)
            if not validation.ok:
                summary = "; ".join(
                    f"{issue.code}:{issue.path}" for issue in validation.issues
                )
                raise ValueError(f"manifest validation failed: {summary}")
            if (
                manifest.metadata.get("schema_version") != REVIEW_SCHEMA_VERSION
                or manifest.metadata.get("renderer_version") != SHEET_RENDERER_VERSION
                or manifest.metadata.get("sheet_digest") != digest
                or manifest.metadata.get("page_count") != expected_page_count
            ):
                raise ValueError("cache entry metadata does not match the requested sheet")
            raw = json.loads(index_path.read_text(encoding="utf-8"))
            if not isinstance(raw, dict):
                raise ValueError("index.json is not an object")
            if (
                raw.get("schema_version") != REVIEW_SCHEMA_VERSION
                or raw.get("renderer_version") != SHEET_RENDERER_VERSION
                or raw.get("sheet_digest") != digest
            ):
                raise ValueError("index.json digest/schema is invalid")
            raw_pages = raw.get("pages")
            if not isinstance(raw_pages, list) or len(raw_pages) != expected_page_count:
                raise ValueError("index.json page count is invalid")
            manifest_outputs = {output.path: output for output in manifest.outputs}
            pages: list[PageArtifact] = []
            for raw_page in raw_pages:
                if not isinstance(raw_page, dict):
                    raise ValueError("index page entry is invalid")
                filename = str(raw_page["filename"])
                if Path(filename).name != filename:
                    raise ValueError(f"cache page filename is unsafe: {filename!r}")
                path = entry_dir / filename
                if filename not in manifest_outputs or not path.is_file():
                    raise ValueError(f"cache page is not bound by manifest: {filename}")
                fingerprint = manifest_outputs[filename]
                sha = str(raw_page["sha256"])
                size = int(raw_page["size_bytes"])
                if fingerprint.sha256 != sha or fingerprint.size_bytes != size:
                    raise ValueError(f"cache page fingerprint mismatch: {filename}")
                pages.append(
                    PageArtifact(
                        page_index=int(raw_page["page_index"]),
                        filename=filename,
                        path=str(path.resolve()),
                        width=int(raw_page["width"]),
                        height=int(raw_page["height"]),
                        tile_count=int(raw_page["tile_count"]),
                        sha256=sha,
                        size_bytes=size,
                    )
                )
            return tuple(pages), None
        except (OSError, ValueError, KeyError, TypeError, ManifestError) as exc:
            return None, f"sheet cache entry invalid and left untouched: {exc}"


def _rebase_pages(
    pages: tuple[PageArtifact, ...], directory: Path
) -> tuple[PageArtifact, ...]:
    return tuple(
        replace(page, path=str((directory / page.filename).resolve())) for page in pages
    )


def _compose_and_publish(
    workspace: ReviewWorkspace,
    snapshot: Stage3RunSnapshot,
    records: tuple[Stage3StillRecord, ...],
    options: ContactSheetOptions,
    digest: str,
    page_plans: tuple[PagePlan, ...],
    invocation_id: str,
    journal: RunJournal,
    *,
    cache_entry_invalid: bool,
) -> tuple[tuple[PageArtifact, ...], CompositionStats, list[str]]:
    warnings: list[str] = []
    stage_dir = workspace.make_temp_dir(f"sheet-{digest[:12]}")
    try:
        staged_pages, stats = compose_contact_sheets(
            page_plans, options, stage_dir, journal=journal
        )
        _write_cache_entry(stage_dir, snapshot, records, options, digest, staged_pages)
        with cache_access_lock(workspace.root, shared=True):
            fallback_used = False
            target_dir = workspace.sheet_cache_dir / digest[:2] / digest
            if not cache_entry_invalid:
                ensure_dir(target_dir.parent)
                try:
                    os.rename(stage_dir, target_dir)
                    return _rebase_pages(staged_pages, target_dir), stats, warnings
                except OSError as exc:
                    if target_dir.exists():
                        existing, existing_error = _lookup_cache(
                            workspace, digest, len(page_plans)
                        )
                        if existing is not None:
                            shutil.rmtree(stage_dir, ignore_errors=True)
                            return existing, CompositionStats(), warnings
                        warnings.append(
                            existing_error
                            or "sheet cache entry became invalid; using fallback directory"
                        )
                    else:
                        raise ReviewCacheError(
                            f"unable to publish contact-sheet cache entry: {exc}"
                        ) from exc
            fallback_used = True
            if fallback_used:
                fallback_dir = workspace.fallback_sheet_dir(invocation_id)
                fallback_dir.parent.mkdir(parents=True, exist_ok=True)
                try:
                    os.rename(stage_dir, fallback_dir)
                except OSError as exc:
                    raise ReviewCacheError(
                        f"unable to publish fallback contact-sheet pages: {exc}"
                    ) from exc
                return _rebase_pages(staged_pages, fallback_dir), stats, warnings
            raise ReviewCacheError("contact-sheet publish path was not resolved")
    finally:
        if stage_dir.exists():
            shutil.rmtree(stage_dir, ignore_errors=True)


def _compose_or_reuse_pages(
    workspace: ReviewWorkspace,
    snapshot: Stage3RunSnapshot,
    options: ContactSheetOptions,
    page_plans: tuple[PagePlan, ...],
    invocation_id: str,
    journal: RunJournal,
) -> tuple[
    tuple[PageArtifact, ...],
    CompositionStats,
    list[str],
    dict[str, Any],
    int,
    int,
]:
    page_cache = PageCache(workspace.root)
    pages: dict[int, PageArtifact] = {}
    warnings: list[str] = []
    page_lookup_ms = 0.0
    page_verification_ms = 0.0
    page_store_ms = 0.0
    page_bytes_read = 0
    page_bytes_reused = 0
    page_bytes_written = 0
    pages_reused = 0
    pages_rebuilt = 0
    total_decoded = 0
    total_composed = 0
    total_placeholders = 0
    page_keys: list[str] = []

    for plan in page_plans:
        lookup = page_cache.lookup(plan, options)
        page_lookup_ms += lookup.lookup_ms
        page_verification_ms += lookup.verification_ms
        page_bytes_read += lookup.bytes_read
        page_bytes_reused += lookup.bytes_reused
        page_keys.append(lookup.key)
        if lookup.hit and lookup.page is not None:
            pages[plan.page_index] = lookup.page
            pages_reused += 1
            continue
        pages_rebuilt += 1
        if "invalid" in lookup.reason.lower():
            warnings.append(lookup.reason)
        filename = page_filename(plan.page_index, options)
        compose_dir = workspace.make_temp_dir(f"page-{plan.page_index:04d}")
        publish_warning: str | None = None
        try:
            composed_path = compose_dir / filename
            artifact, stats = compose_contact_sheet_page(
                plan, options, composed_path, journal=journal
            )
            total_decoded += stats.source_images_decoded
            total_composed += stats.source_images_composed
            total_placeholders += stats.placeholder_tiles
            target_path: Path | None = None
            if "invalid" not in lookup.reason.lower():
                store_result: PageCacheStoreResult = page_cache.store(
                    plan, options, composed_path
                )
                page_store_ms += store_result.store_ms
                page_bytes_written += store_result.bytes_written
                if store_result.error:
                    publish_warning = (
                        f"page {plan.page_index}: page cache store failed: "
                        f"{store_result.error}"
                    )
                if store_result.stored and store_result.page_path is not None:
                    target_path = store_result.page_path
            if target_path is None:
                fallback_dir = workspace.fallback_page_dir(invocation_id)
                ensure_dir(fallback_dir)
                target_path = fallback_dir / filename
                shutil.copyfile(composed_path, target_path)
            pages[plan.page_index] = PageArtifact(
                page_index=artifact.page_index,
                filename=artifact.filename,
                path=str(target_path.resolve()),
                width=artifact.width,
                height=artifact.height,
                tile_count=artifact.tile_count,
                sha256=artifact.sha256,
                size_bytes=artifact.size_bytes,
            )
        finally:
            workspace.discard_temp_dir(compose_dir)
        if publish_warning is not None:
            warnings.append(publish_warning)
    ordered_pages = tuple(pages[plan.page_index] for plan in page_plans)
    stats = CompositionStats(
        source_images_decoded=total_decoded,
        source_images_composed=total_composed,
        placeholder_tiles=total_placeholders,
        pages_created=pages_rebuilt,
    )
    page_metrics: dict[str, Any] = {
        "namespace": "stickman-review-pages-v1",
        "identity_version": "1.0",
        "page_count": len(page_plans),
        "pages_reused": pages_reused,
        "pages_rebuilt": pages_rebuilt,
        "page_keys": page_keys,
        "lookup_ms": round(page_lookup_ms, 3),
        "verification_ms": round(page_verification_ms, 3),
        "store_ms": round(page_store_ms, 3),
        "bytes_read": page_bytes_read,
        "bytes_reused": page_bytes_reused,
        "bytes_written": page_bytes_written,
        "measured": True,
        "estimated_savings_ms": None,
    }
    return (
        ordered_pages,
        stats,
        warnings,
        page_metrics,
        pages_reused,
        pages_rebuilt,
    )


def _build_tiles(
    snapshot: Stage3RunSnapshot,
    records: tuple[Stage3StillRecord, ...],
    options: ContactSheetOptions,
    ledger: ReviewLedger,
) -> tuple[SheetTile, ...]:
    tiles: list[SheetTile] = []
    for plan in paginate(records, options):
        for index_in_page, record in enumerate(plan.records):
            row, column = tile_position(index_in_page, options)
            resolved = ledger.resolve(snapshot, record)
            entry = resolved.entry
            tiles.append(
                SheetTile(
                    page_index=plan.page_index,
                    row=row,
                    column=column,
                    job_id=record.job_id,
                    frame=record.frame,
                    shot_id=record.shot_id,
                    shot_index=record.shot_index,
                    template_id=record.template_id,
                    local_frame=record.local_frame,
                    source_status=record.source_status,
                    source_valid=record.source_valid,
                    approval_state=resolved.state,
                    approval_key=resolved.approval_key,
                    logical_key=resolved.logical_key,
                    output_path=record.output_path,
                    output_sha256=record.output_sha256,
                    note=entry.note if entry is not None else None,
                    reviewer=entry.reviewer if entry is not None else None,
                )
            )
    return tuple(tiles)


def _state_counts(tiles: tuple[SheetTile, ...]) -> dict[str, int]:
    counts: dict[str, int] = {state: 0 for state in APPROVAL_STATES}
    counts["total"] = len(tiles)
    for tile in tiles:
        counts[tile.approval_state] = counts.get(tile.approval_state, 0) + 1
    return counts


def build_contact_sheets(
    request: ContactSheetRequest,
    *,
    workspace: ReviewWorkspace | None = None,
    ledger: ReviewLedger | None = None,
) -> ContactSheetReport:
    invocation_id = _new_invocation_id()
    journal = RunJournal(invocation_id, project_id=None)
    generation_started = time.monotonic()
    report_dir: Path | None = None
    report: ContactSheetReport | None = None
    try:
        with journal:
            with journal.stage("load_stage3_run"):
                snapshot = load_stage3_run(
                    request.run_dir, include_incomplete=request.include_incomplete
                )
                journal.project_id = snapshot.project_id
            if workspace is None:
                workspace = ReviewWorkspace.open(request, snapshot, create=True)
            report_dir = workspace.report_dir(snapshot.run_id, invocation_id)
            with journal.stage(
                "resolve_review_ledger",
                metadata={"review_root": str(workspace.root)},
            ):
                active_ledger = ledger or ReviewLedger.load(workspace)
            with journal.stage("plan_sheet_pages"):
                page_plans = paginate(snapshot.records, request.options)
                digest = sheet_content_digest(snapshot.records, request.options)
            warnings = list(snapshot.warnings)
            with journal.stage(
                "sheet_cache_lookup",
                metadata={"sheet_digest": digest},
            ) as span:
                (
                    pages,
                    stats,
                    page_warnings,
                    page_cache_metrics,
                    pages_reused,
                    pages_rebuilt,
                ) = _compose_or_reuse_pages(
                    workspace,
                    snapshot,
                    request.options,
                    page_plans,
                    invocation_id,
                    journal,
                )
                span.metadata["reused"] = pages_rebuilt == 0
                span.metadata["pages_reused"] = pages_reused
                span.metadata["pages_rebuilt"] = pages_rebuilt
                span.metadata["page_count"] = len(pages)
                span.metadata["lookup_ms"] = page_cache_metrics.get("lookup_ms")
                span.metadata["verification_ms"] = page_cache_metrics.get(
                    "verification_ms"
                )
            warnings.extend(page_warnings)
            reused = pages_rebuilt == 0
            tiles = _build_tiles(snapshot, snapshot.records, request.options, active_ledger)
            counts = _state_counts(tiles)
            approvals_summary = {
                "preserved_approvals": counts.get("approved", 0),
                "preserved_rejections": counts.get("rejected", 0),
                "stale_approvals": counts.get("approval_stale", 0),
                "needs_review": counts.get("needs_review", 0),
                "unavailable": counts.get("unavailable", 0),
                "total": counts.get("total", 0),
            }
            dependency_coverage = snapshot.dependency_coverage or {
                "status": "legacy_or_unknown",
                "dependency_complete": False,
                "identity_version": snapshot.identity_version,
                "identity_mode": snapshot.identity_mode,
            }
            report_json_path = report_dir / "contact-sheet.json"
            report_markdown_path = report_dir / "contact-sheet.md"
            timing_json_path = report_dir / "timing.json"
            timing_markdown_path = report_dir / "timing.md"
            status: RunStatus = (
                "completed_with_warnings" if warnings else "completed"
            )
            report = ContactSheetReport(
                invocation_id=invocation_id,
                run_id=snapshot.run_id,
                run_dir=snapshot.run_dir,
                project_id=snapshot.project_id,
                production_id=snapshot.project_id,
                production_sha256=snapshot.production_sha256,
                source_file_sha256=snapshot.source_file_sha256,
                composition=snapshot.composition,
                image_format=snapshot.image_format,
                source_manifest_path=snapshot.manifest_path,
                source_report_path=snapshot.report_path,
                sheet_digest=digest,
                reused=reused,
                options=request.options,
                pages=pages,
                tiles=tiles,
                counts=counts,
                review_root=str(workspace.root),
                report_json_path=str(report_json_path),
                report_markdown_path=str(report_markdown_path),
                timing_json_path=str(timing_json_path),
                timing_markdown_path=str(timing_markdown_path),
                status=status,
                stats=stats,
                elapsed_seconds=round(time.monotonic() - generation_started, 6),
                warnings=tuple(warnings),
                pages_reused=pages_reused,
                pages_rebuilt=pages_rebuilt,
                page_cache=page_cache_metrics,
                approvals=approvals_summary,
                dependency_coverage=dependency_coverage,
            )
            with journal.stage(
                "write_review_report",
                metadata={"pages": len(pages), "tiles": len(tiles)},
            ):
                write_contact_sheet_report(report)
        if report_dir is not None:
            journal.write_report(report_dir)
        assert report is not None
        return report
    except Exception:
        if report_dir is not None:
            try:
                journal.write_report(report_dir)
            except Exception:
                pass
        raise


def _build_status_report(
    snapshot: Stage3RunSnapshot,
    workspace: ReviewWorkspace,
    ledger: ReviewLedger,
    *,
    invocation_id: str,
    action: str | None = None,
    action_elapsed_seconds: float | None = None,
    timing_event: ReviewTimingEvent | None = None,
) -> ReviewStatusReport:
    items: list[ReviewStatusItem] = []
    counts: dict[str, int] = {state: 0 for state in APPROVAL_STATES}
    for record in snapshot.records:
        resolved = ledger.resolve(snapshot, record)
        entry = resolved.entry
        counts[resolved.state] = counts.get(resolved.state, 0) + 1
        items.append(
            ReviewStatusItem(
                job_id=record.job_id,
                frame=record.frame,
                shot_id=record.shot_id,
                shot_index=record.shot_index,
                template_id=record.template_id,
                local_frame=record.local_frame,
                source_status=record.source_status,
                source_valid=record.source_valid,
                approval_state=resolved.state,
                approval_key=resolved.approval_key,
                logical_key=resolved.logical_key,
                output_sha256=record.output_sha256,
                note=entry.note if entry is not None else None,
                reviewer=entry.reviewer if entry is not None else None,
                reviewed_at=entry.reviewed_at if entry is not None else None,
            )
        )
    counts["total"] = len(items)
    approval_summary = {
        "preserved_approvals": counts.get("approved", 0),
        "preserved_rejections": counts.get("rejected", 0),
        "stale_approvals": counts.get("approval_stale", 0),
        "needs_review": counts.get("needs_review", 0),
        "unavailable": counts.get("unavailable", 0),
        "total": counts.get("total", 0),
    }
    return ReviewStatusReport(
        invocation_id=invocation_id,
        run_id=snapshot.run_id,
        run_dir=snapshot.run_dir,
        project_id=snapshot.project_id,
        production_sha256=snapshot.production_sha256,
        source_file_sha256=snapshot.source_file_sha256,
        composition=snapshot.composition,
        image_format=snapshot.image_format,
        review_root=str(workspace.root),
        items=tuple(items),
        counts=counts,
        action=action,
        action_elapsed_seconds=action_elapsed_seconds,
        timing_event=timing_event,
        approval_summary=approval_summary,
    )


def review_status(
    run_dir: Path,
    review_root: Path | None = None,
    *,
    protected_roots: tuple[Path, ...] = (),
    project_root: Path | None = None,
    include_incomplete: bool = True,
) -> ReviewStatusReport:
    started = time.monotonic()
    snapshot = load_stage3_run(run_dir, include_incomplete=include_incomplete)
    request = ContactSheetRequest(
        run_dir=Path(run_dir),
        review_root=review_root,
        protected_roots=protected_roots,
        project_root=project_root,
    )
    workspace = ReviewWorkspace.open(request, snapshot, create=False)
    ledger = ReviewLedger.load(workspace)
    return _build_status_report(
        snapshot,
        workspace,
        ledger,
        invocation_id=_new_invocation_id(),
        action="status",
        action_elapsed_seconds=round(time.monotonic() - started, 6),
    )


def apply_review_decision(
    run_dir: Path,
    job_ids: Sequence[str],
    decision: str,
    *,
    note: str | None = None,
    reviewer: str | None = None,
    review_root: Path | None = None,
    protected_roots: tuple[Path, ...] = (),
    project_root: Path | None = None,
    human_review_seconds: float | None = None,
) -> ReviewStatusReport:
    normalized = decision.strip().lower()
    ledger_decision: ReviewDecision | None
    if normalized in {"approve", "approved"}:
        action = "approve"
        ledger_decision = "approved"
    elif normalized in {"reject", "rejected"}:
        action = "reject"
        ledger_decision = "rejected"
    elif normalized in {"clear", "cleared"}:
        action = "clear"
        ledger_decision = None
    else:
        raise ReviewActionError(f"unsupported review decision: {decision!r}")
    if human_review_seconds is not None:
        if (
            isinstance(human_review_seconds, bool)
            or not isinstance(human_review_seconds, (int, float))
            or human_review_seconds < 0
        ):
            raise ReviewActionError("human_review_seconds must be a non-negative number")
    unique_job_ids = tuple(dict.fromkeys(str(job_id) for job_id in job_ids))
    if not unique_job_ids:
        raise ReviewActionError("at least one job id is required", code="missing_job_id")

    invocation_id = _new_invocation_id()
    started_monotonic = time.monotonic()
    started_at = utc_now()
    snapshot = load_stage3_run(run_dir, include_incomplete=True)
    by_id = {record.job_id: record for record in snapshot.records}
    missing = [job_id for job_id in unique_job_ids if job_id not in by_id]
    if missing:
        raise ReviewActionError(
            f"unknown job id(s): {', '.join(missing)}", code="unknown_job"
        )
    for job_id in unique_job_ids:
        record = by_id[job_id]
        if not record.source_valid:
            raise ReviewActionError(
                f"cannot review unavailable still {job_id} ({record.source_status})",
                code="unavailable_still",
            )
    request = ContactSheetRequest(
        run_dir=Path(run_dir),
        review_root=review_root,
        protected_roots=protected_roots,
        project_root=project_root,
    )
    workspace = ReviewWorkspace.open(request, snapshot, create=True)
    approval_keys: list[str] = []
    timing_event: ReviewTimingEvent | None = None
    elapsed = 0.0
    try:
        with ledger_lock(workspace):
            ledger = ReviewLedger.load(workspace)
            elapsed = round(max(0.0, time.monotonic() - started_monotonic), 6)
            for job_id in unique_job_ids:
                record = by_id[job_id]
                approval_keys.append(approval_subject_sha256(snapshot, record))
                if ledger_decision is None:
                    ledger.clear_decision(
                        snapshot,
                        record,
                        note=note,
                        reviewer=reviewer,
                        elapsed_seconds=elapsed,
                    )
                else:
                    ledger.add_decision(
                        snapshot,
                        record,
                        ledger_decision,
                        note=note,
                        reviewer=reviewer,
                        elapsed_seconds=elapsed,
                    )
            ledger.save(workspace)
        ended_at = utc_now()
        total_elapsed = round(max(0.0, time.monotonic() - started_monotonic), 6)
        timing_event = ReviewTimingEvent(
            action=action,
            job_ids=unique_job_ids,
            decision=ledger_decision,
            approval_keys=tuple(approval_keys),
            reviewer=reviewer,
            action_started_at=started_at,
            action_ended_at=ended_at,
            action_elapsed_seconds=total_elapsed,
            status="ok",
            error=None,
            human_review_recorded=human_review_seconds is not None,
            human_review_seconds=(
                round(float(human_review_seconds), 6)
                if human_review_seconds is not None
                else None
            ),
        )
        append_timing_event(workspace, timing_event)
        return _build_status_report(
            snapshot,
            workspace,
            ledger,
            invocation_id=invocation_id,
            action=action,
            action_elapsed_seconds=total_elapsed,
            timing_event=timing_event,
        )
    except Exception as exc:
        ended_at = utc_now()
        total_elapsed = round(max(0.0, time.monotonic() - started_monotonic), 6)
        error_event = ReviewTimingEvent(
            action=action,
            job_ids=unique_job_ids,
            decision=ledger_decision,
            approval_keys=tuple(approval_keys),
            reviewer=reviewer,
            action_started_at=started_at,
            action_ended_at=ended_at,
            action_elapsed_seconds=total_elapsed,
            status="error",
            error=str(exc),
            human_review_recorded=human_review_seconds is not None,
            human_review_seconds=(
                round(float(human_review_seconds), 6)
                if human_review_seconds is not None
                else None
            ),
        )
        try:
            append_timing_event(workspace, error_event)
        except Exception:
            pass
        raise
