"""Deterministic contact-sheet pagination, geometry, and cache digest."""

from __future__ import annotations

from dataclasses import dataclass

from ..manifest import canonical_sha256
from .models import (
    REVIEW_SCHEMA_VERSION,
    SHEET_RENDERER_VERSION,
    ContactSheetOptions,
    Stage3StillRecord,
)


@dataclass(frozen=True)
class PagePlan:
    page_index: int
    records: tuple[Stage3StillRecord, ...]


def ordered_records(records: tuple[Stage3StillRecord, ...]) -> tuple[Stage3StillRecord, ...]:
    return tuple(sorted(records, key=lambda item: (item.frame, item.shot_index, item.job_id)))


def paginate(
    records: tuple[Stage3StillRecord, ...],
    options: ContactSheetOptions,
) -> tuple[PagePlan, ...]:
    ordered = ordered_records(records)
    per_page = options.tiles_per_page
    pages: list[PagePlan] = []
    for page_offset in range(0, len(ordered), per_page):
        pages.append(
            PagePlan(
                page_index=len(pages) + 1,
                records=ordered[page_offset : page_offset + per_page],
            )
        )
    return tuple(pages)


def tile_position(index_in_page: int, options: ContactSheetOptions) -> tuple[int, int]:
    if index_in_page < 0 or index_in_page >= options.tiles_per_page:
        raise ValueError("tile index is outside the page")
    return divmod(index_in_page, options.columns)


def tile_boxes(
    row: int, column: int, options: ContactSheetOptions
) -> tuple[tuple[int, int, int, int], tuple[int, int, int, int]]:
    if row < 0 or row >= options.rows or column < 0 or column >= options.columns:
        raise ValueError("tile grid position is outside the page")
    x0 = options.margin + column * (options.tile_width + options.gap)
    y0 = options.margin + row * (options.tile_height + options.caption_height + options.gap)
    image_box = (x0, y0, x0 + options.tile_width, y0 + options.tile_height)
    caption_box = (
        x0,
        y0 + options.tile_height,
        x0 + options.tile_width,
        y0 + options.tile_height + options.caption_height,
    )
    return image_box, caption_box


def caption_lines(record: Stage3StillRecord) -> tuple[str, str]:
    first = f"Shot {record.shot_index:02d} · {record.shot_id}"
    second = (
        f"frame {record.frame} · local {record.local_frame} · {record.template_id}"
    )
    return first, second


def sheet_content_digest(
    records: tuple[Stage3StillRecord, ...],
    options: ContactSheetOptions,
) -> str:
    ordered = ordered_records(records)
    return canonical_sha256(
        {
            "schema_version": REVIEW_SCHEMA_VERSION,
            "renderer_version": SHEET_RENDERER_VERSION,
            "options": options.to_dict(),
            "records": [
                {
                    "job_id": record.job_id,
                    "output_sha256": record.output_sha256,
                    "frame": record.frame,
                    "shot_id": record.shot_id,
                    "shot_index": record.shot_index,
                    "template_id": record.template_id,
                    "local_frame": record.local_frame,
                    "expected_width": record.expected_width,
                    "expected_height": record.expected_height,
                    "source_status": record.source_status,
                    "source_valid": record.source_valid,
                }
                for record in ordered
            ],
        }
    )
