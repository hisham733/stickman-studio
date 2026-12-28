"""Data models for the opt-in Stage 4 contact sheets and visual review."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

REVIEW_SCHEMA_VERSION = "1.0"
SHEET_RENDERER_VERSION = "1"
APPROVAL_STATES: tuple[str, ...] = (
    "approved",
    "rejected",
    "needs_review",
    "approval_stale",
    "unavailable",
)
SHEET_FORMATS: tuple[str, ...] = ("jpeg", "png")
STAGE3_SUCCESS_STATUSES = frozenset(
    {"succeeded", "cache_hit", "adopted_existing"}
)

ApprovalState = Literal[
    "approved", "rejected", "needs_review", "approval_stale", "unavailable"
]
ReviewDecision = Literal["approved", "rejected"]
ReviewAction = Literal["approve", "reject", "clear", "status"]
SheetFormat = Literal["jpeg", "png"]
RunStatus = Literal["completed", "completed_with_warnings"]


@dataclass(frozen=True)
class ContactSheetOptions:
    columns: int = 4
    rows: int = 3
    tile_width: int = 270
    tile_height: int = 480
    margin: int = 24
    gap: int = 16
    caption_height: int = 44
    image_format: SheetFormat = "jpeg"
    jpeg_quality: int = 88
    background: str = "#111827"
    caption_background: str = "#0b1220"
    caption_foreground: str = "#f3f4f6"
    placeholder_foreground: str = "#fca5a5"

    def __post_init__(self) -> None:
        if self.columns < 1 or self.columns > 12:
            raise ValueError("columns must be between 1 and 12")
        if self.rows < 1 or self.rows > 12:
            raise ValueError("rows must be between 1 and 12")
        if self.tile_width < 16 or self.tile_height < 16:
            raise ValueError("tile dimensions must be at least 16 pixels")
        if self.margin < 0 or self.gap < 0 or self.caption_height < 0:
            raise ValueError("margin, gap, and caption_height must be non-negative")
        if self.image_format not in SHEET_FORMATS:
            raise ValueError(f"unsupported contact sheet format: {self.image_format}")
        if not 1 <= self.jpeg_quality <= 100:
            raise ValueError("jpeg_quality must be between 1 and 100")
        color_fields = (
            "background",
            "caption_background",
            "caption_foreground",
            "placeholder_foreground",
        )
        for name in color_fields:
            value = getattr(self, name)
            if not isinstance(value, str) or not value.startswith("#") or len(value) != 7:
                raise ValueError(f"{name} must be a #rrggbb color")

    @property
    def page_width(self) -> int:
        return (
            self.margin * 2
            + self.columns * self.tile_width
            + (self.columns - 1) * self.gap
        )

    @property
    def page_height(self) -> int:
        cell_height = self.tile_height + self.caption_height
        return (
            self.margin * 2
            + self.rows * cell_height
            + (self.rows - 1) * self.gap
        )

    @property
    def tiles_per_page(self) -> int:
        return self.columns * self.rows

    def to_dict(self) -> dict[str, Any]:
        return {
            "columns": self.columns,
            "rows": self.rows,
            "tile_width": self.tile_width,
            "tile_height": self.tile_height,
            "margin": self.margin,
            "gap": self.gap,
            "caption_height": self.caption_height,
            "image_format": self.image_format,
            "jpeg_quality": self.jpeg_quality,
            "background": self.background,
            "caption_background": self.caption_background,
            "caption_foreground": self.caption_foreground,
            "placeholder_foreground": self.placeholder_foreground,
        }


@dataclass(frozen=True)
class ContactSheetRequest:
    run_dir: Path
    review_root: Path | None = None
    options: ContactSheetOptions = field(default_factory=ContactSheetOptions)
    include_incomplete: bool = True
    protected_roots: tuple[Path, ...] = ()
    project_root: Path | None = None


@dataclass(frozen=True)
class Stage3StillRecord:
    job_id: str
    input_digest: str
    frame: int
    shot_id: str
    shot_index: int
    template_id: str
    local_frame: int
    expected_width: int
    expected_height: int
    image_format: str
    source_status: str
    source_valid: bool
    output_path: str | None = None
    output_sha256: str | None = None
    output_size_bytes: int | None = None
    relative_output: str | None = None
    cache_key: str | None = None
    receipt_status: str | None = None
    identity_version: str | None = None
    identity_mode: str | None = None
    still_identity_sha256: str | None = None
    shot_identity_sha256: str | None = None
    dependency_identity_sha256: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "job_id": self.job_id,
            "input_digest": self.input_digest,
            "frame": self.frame,
            "shot_id": self.shot_id,
            "shot_index": self.shot_index,
            "template_id": self.template_id,
            "local_frame": self.local_frame,
            "expected_width": self.expected_width,
            "expected_height": self.expected_height,
            "image_format": self.image_format,
            "source_status": self.source_status,
            "source_valid": self.source_valid,
            "output_path": self.output_path,
            "output_sha256": self.output_sha256,
            "output_size_bytes": self.output_size_bytes,
            "relative_output": self.relative_output,
            "cache_key": self.cache_key,
            "receipt_status": self.receipt_status,
            "identity_version": self.identity_version,
            "identity_mode": self.identity_mode,
            "still_identity_sha256": self.still_identity_sha256,
            "shot_identity_sha256": self.shot_identity_sha256,
            "dependency_identity_sha256": self.dependency_identity_sha256,
        }


@dataclass(frozen=True)
class Stage3RunSnapshot:
    run_id: str
    run_dir: str
    project_id: str
    production_sha256: str
    production_title: str
    source_file_sha256: str
    source_file_size: int
    composition: str
    image_format: str
    manifest_path: str
    report_path: str
    plan_path: str
    records: tuple[Stage3StillRecord, ...]
    warnings: tuple[str, ...] = ()
    identity_version: str | None = None
    identity_mode: str | None = None
    dependency_coverage: dict[str, Any] | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema_version": REVIEW_SCHEMA_VERSION,
            "run_id": self.run_id,
            "run_dir": self.run_dir,
            "project_id": self.project_id,
            "production_sha256": self.production_sha256,
            "production_title": self.production_title,
            "source_file_sha256": self.source_file_sha256,
            "source_file_size": self.source_file_size,
            "composition": self.composition,
            "image_format": self.image_format,
            "manifest_path": self.manifest_path,
            "report_path": self.report_path,
            "plan_path": self.plan_path,
            "records": [record.to_dict() for record in self.records],
            "warnings": list(self.warnings),
            "identity_version": self.identity_version,
            "identity_mode": self.identity_mode,
            "dependency_coverage": self.dependency_coverage,
        }


@dataclass(frozen=True)
class ReviewLedgerEntry:
    approval_key: str
    logical_key: str
    decision: ReviewDecision
    job_id: str
    production_id: str
    production_sha256: str
    source_file_sha256: str
    composition: str
    image_format: str
    frame: int
    shot_id: str
    shot_index: int
    template_id: str
    local_frame: int
    expected_width: int
    expected_height: int
    input_digest: str
    output_sha256: str
    note: str | None = None
    reviewer: str | None = None
    run_id: str | None = None
    reviewed_at: str | None = None
    review_elapsed_seconds: float | None = None
    subject_version: str | None = None
    approval_policy_version: str | None = None
    subject_identity: dict[str, Any] | None = None
    shot_identity_sha256: str | None = None
    dependency_identity_sha256: str | None = None
    still_identity_sha256: str | None = None

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "approval_key": self.approval_key,
            "logical_key": self.logical_key,
            "decision": self.decision,
            "job_id": self.job_id,
            "production_id": self.production_id,
            "production_sha256": self.production_sha256,
            "source_file_sha256": self.source_file_sha256,
            "composition": self.composition,
            "image_format": self.image_format,
            "frame": self.frame,
            "shot_id": self.shot_id,
            "shot_index": self.shot_index,
            "template_id": self.template_id,
            "local_frame": self.local_frame,
            "expected_width": self.expected_width,
            "expected_height": self.expected_height,
            "input_digest": self.input_digest,
            "output_sha256": self.output_sha256,
            "note": self.note,
            "reviewer": self.reviewer,
            "run_id": self.run_id,
            "reviewed_at": self.reviewed_at,
            "review_elapsed_seconds": self.review_elapsed_seconds,
        }
        if self.subject_version is not None:
            payload["subject_version"] = self.subject_version
        if self.approval_policy_version is not None:
            payload["approval_policy_version"] = self.approval_policy_version
        if self.subject_identity is not None:
            payload["subject_identity"] = self.subject_identity
        if self.shot_identity_sha256 is not None:
            payload["shot_identity_sha256"] = self.shot_identity_sha256
        if self.dependency_identity_sha256 is not None:
            payload["dependency_identity_sha256"] = self.dependency_identity_sha256
        if self.still_identity_sha256 is not None:
            payload["still_identity_sha256"] = self.still_identity_sha256
        return payload

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ReviewLedgerEntry:
        decision = data["decision"]
        if decision not in ("approved", "rejected"):
            raise ValueError(f"invalid ledger decision: {decision!r}")
        return cls(
            approval_key=str(data["approval_key"]),
            logical_key=str(data["logical_key"]),
            decision=decision,
            job_id=str(data["job_id"]),
            production_id=str(data["production_id"]),
            production_sha256=str(data["production_sha256"]),
            source_file_sha256=str(data["source_file_sha256"]),
            composition=str(data["composition"]),
            image_format=str(data["image_format"]),
            frame=int(data["frame"]),
            shot_id=str(data["shot_id"]),
            shot_index=int(data["shot_index"]),
            template_id=str(data["template_id"]),
            local_frame=int(data["local_frame"]),
            expected_width=int(data["expected_width"]),
            expected_height=int(data["expected_height"]),
            input_digest=str(data["input_digest"]),
            output_sha256=str(data["output_sha256"]),
            note=str(data["note"]) if data.get("note") is not None else None,
            reviewer=str(data["reviewer"]) if data.get("reviewer") is not None else None,
            run_id=str(data["run_id"]) if data.get("run_id") is not None else None,
            reviewed_at=(
                str(data["reviewed_at"]) if data.get("reviewed_at") is not None else None
            ),
            review_elapsed_seconds=(
                float(data["review_elapsed_seconds"])
                if data.get("review_elapsed_seconds") is not None
                else None
            ),
            subject_version=(
                str(data["subject_version"])
                if data.get("subject_version") is not None
                else None
            ),
            approval_policy_version=(
                str(data["approval_policy_version"])
                if data.get("approval_policy_version") is not None
                else None
            ),
            subject_identity=(
                dict(data["subject_identity"])
                if isinstance(data.get("subject_identity"), dict)
                else None
            ),
            shot_identity_sha256=(
                str(data["shot_identity_sha256"])
                if data.get("shot_identity_sha256") is not None
                else None
            ),
            dependency_identity_sha256=(
                str(data["dependency_identity_sha256"])
                if data.get("dependency_identity_sha256") is not None
                else None
            ),
            still_identity_sha256=(
                str(data["still_identity_sha256"])
                if data.get("still_identity_sha256") is not None
                else None
            ),
        )


@dataclass(frozen=True)
class PageArtifact:
    page_index: int
    filename: str
    path: str
    width: int
    height: int
    tile_count: int
    sha256: str
    size_bytes: int

    def to_dict(self) -> dict[str, Any]:
        return {
            "page_index": self.page_index,
            "filename": self.filename,
            "path": self.path,
            "width": self.width,
            "height": self.height,
            "tile_count": self.tile_count,
            "sha256": self.sha256,
            "size_bytes": self.size_bytes,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> PageArtifact:
        return cls(
            page_index=int(data["page_index"]),
            filename=str(data["filename"]),
            path=str(data["path"]),
            width=int(data["width"]),
            height=int(data["height"]),
            tile_count=int(data["tile_count"]),
            sha256=str(data["sha256"]),
            size_bytes=int(data["size_bytes"]),
        )


@dataclass(frozen=True)
class SheetTile:
    page_index: int
    row: int
    column: int
    job_id: str
    frame: int
    shot_id: str
    shot_index: int
    template_id: str
    local_frame: int
    source_status: str
    source_valid: bool
    approval_state: ApprovalState
    approval_key: str
    logical_key: str
    output_path: str | None
    output_sha256: str | None
    note: str | None = None
    reviewer: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "page_index": self.page_index,
            "row": self.row,
            "column": self.column,
            "job_id": self.job_id,
            "frame": self.frame,
            "shot_id": self.shot_id,
            "shot_index": self.shot_index,
            "template_id": self.template_id,
            "local_frame": self.local_frame,
            "source_status": self.source_status,
            "source_valid": self.source_valid,
            "approval_state": self.approval_state,
            "approval_key": self.approval_key,
            "logical_key": self.logical_key,
            "output_path": self.output_path,
            "output_sha256": self.output_sha256,
            "note": self.note,
            "reviewer": self.reviewer,
        }


@dataclass(frozen=True)
class CompositionStats:
    source_images_decoded: int = 0
    source_images_composed: int = 0
    placeholder_tiles: int = 0
    pages_created: int = 0

    def to_dict(self) -> dict[str, int]:
        return {
            "source_images_decoded": self.source_images_decoded,
            "source_images_composed": self.source_images_composed,
            "placeholder_tiles": self.placeholder_tiles,
            "pages_created": self.pages_created,
        }


@dataclass(frozen=True)
class ContactSheetReport:
    invocation_id: str
    run_id: str
    run_dir: str
    project_id: str
    production_id: str
    production_sha256: str
    source_file_sha256: str
    composition: str
    image_format: str
    source_manifest_path: str
    source_report_path: str
    sheet_digest: str
    reused: bool
    options: ContactSheetOptions
    pages: tuple[PageArtifact, ...]
    tiles: tuple[SheetTile, ...]
    counts: dict[str, int]
    review_root: str
    report_json_path: str
    report_markdown_path: str
    timing_json_path: str
    timing_markdown_path: str
    status: RunStatus
    stats: CompositionStats
    elapsed_seconds: float = 0.0
    warnings: tuple[str, ...] = ()
    pages_reused: int = 0
    pages_rebuilt: int = 0
    page_cache: dict[str, Any] | None = None
    approvals: dict[str, Any] | None = None
    dependency_coverage: dict[str, Any] | None = None

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "schema_version": REVIEW_SCHEMA_VERSION,
            "invocation_id": self.invocation_id,
            "run_id": self.run_id,
            "run_dir": self.run_dir,
            "project_id": self.project_id,
            "production_id": self.production_id,
            "production_sha256": self.production_sha256,
            "source_file_sha256": self.source_file_sha256,
            "composition": self.composition,
            "image_format": self.image_format,
            "status": self.status,
            "source_manifest_path": self.source_manifest_path,
            "source_report_path": self.source_report_path,
            "sheet_digest": self.sheet_digest,
            "reused": self.reused,
            "options": self.options.to_dict(),
            "pages": [page.to_dict() for page in self.pages],
            "tiles": [tile.to_dict() for tile in self.tiles],
            "counts": dict(self.counts),
            "stats": self.stats.to_dict(),
            "review_root": self.review_root,
            "report_json_path": self.report_json_path,
            "report_markdown_path": self.report_markdown_path,
            "timing_json_path": self.timing_json_path,
            "timing_markdown_path": self.timing_markdown_path,
            "elapsed_seconds": self.elapsed_seconds,
            "warnings": list(self.warnings),
            "pages_reused": self.pages_reused,
            "pages_rebuilt": self.pages_rebuilt,
        }
        if self.page_cache is not None:
            payload["page_cache"] = self.page_cache
        if self.approvals is not None:
            payload["approvals"] = self.approvals
        if self.dependency_coverage is not None:
            payload["dependency_coverage"] = self.dependency_coverage
        return payload


@dataclass(frozen=True)
class ReviewTimingEvent:
    action: str
    job_ids: tuple[str, ...]
    decision: str | None
    approval_keys: tuple[str, ...]
    reviewer: str | None
    action_started_at: str
    action_ended_at: str
    action_elapsed_seconds: float
    status: str
    error: str | None = None
    human_review_recorded: bool = False
    human_review_seconds: float | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "action": self.action,
            "job_ids": list(self.job_ids),
            "decision": self.decision,
            "approval_keys": list(self.approval_keys),
            "reviewer": self.reviewer,
            "action_started_at": self.action_started_at,
            "action_ended_at": self.action_ended_at,
            "action_elapsed_seconds": self.action_elapsed_seconds,
            "status": self.status,
            "error": self.error,
            "human_review_recorded": self.human_review_recorded,
            "human_review_seconds": self.human_review_seconds,
        }


@dataclass(frozen=True)
class ReviewStatusItem:
    job_id: str
    frame: int
    shot_id: str
    shot_index: int
    template_id: str
    local_frame: int
    source_status: str
    source_valid: bool
    approval_state: ApprovalState
    approval_key: str
    logical_key: str
    output_sha256: str | None
    note: str | None = None
    reviewer: str | None = None
    reviewed_at: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "job_id": self.job_id,
            "frame": self.frame,
            "shot_id": self.shot_id,
            "shot_index": self.shot_index,
            "template_id": self.template_id,
            "local_frame": self.local_frame,
            "source_status": self.source_status,
            "source_valid": self.source_valid,
            "approval_state": self.approval_state,
            "approval_key": self.approval_key,
            "logical_key": self.logical_key,
            "output_sha256": self.output_sha256,
            "note": self.note,
            "reviewer": self.reviewer,
            "reviewed_at": self.reviewed_at,
        }


@dataclass(frozen=True)
class ReviewStatusReport:
    invocation_id: str
    run_id: str
    run_dir: str
    project_id: str
    production_sha256: str
    source_file_sha256: str
    composition: str
    image_format: str
    review_root: str
    items: tuple[ReviewStatusItem, ...]
    counts: dict[str, int]
    action: str | None = None
    action_elapsed_seconds: float | None = None
    timing_event: ReviewTimingEvent | None = None
    approval_summary: dict[str, Any] | None = None

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "schema_version": REVIEW_SCHEMA_VERSION,
            "invocation_id": self.invocation_id,
            "run_id": self.run_id,
            "run_dir": self.run_dir,
            "project_id": self.project_id,
            "production_sha256": self.production_sha256,
            "source_file_sha256": self.source_file_sha256,
            "composition": self.composition,
            "image_format": self.image_format,
            "review_root": self.review_root,
            "items": [item.to_dict() for item in self.items],
            "counts": dict(self.counts),
            "action": self.action,
            "action_elapsed_seconds": self.action_elapsed_seconds,
            "timing_event": (
                self.timing_event.to_dict() if self.timing_event is not None else None
            ),
        }
        if self.approval_summary is not None:
            payload["approvals"] = self.approval_summary
        return payload
