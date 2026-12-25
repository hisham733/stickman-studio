"""Unit tests for deterministic contact-sheet layout and digesting."""

from __future__ import annotations

from dataclasses import replace
from pathlib import Path

import pytest

from stickman_studio.pipeline.review.layout import (
    caption_lines,
    ordered_records,
    paginate,
    sheet_content_digest,
    tile_boxes,
    tile_position,
)
from stickman_studio.pipeline.review.models import ContactSheetOptions
from stickman_studio.pipeline.review.source import load_stage3_run
from tests.fixtures.review.stage3_run_factory import make_stage3_run


def _records(tmp_path: Path, count: int):
    fixture = make_stage3_run(tmp_path / "runs", still_count=count)
    return load_stage3_run(fixture.run_dir).records


def test_pagination_and_ordering_are_deterministic(tmp_path: Path) -> None:
    records = _records(tmp_path, 25)
    options = ContactSheetOptions(columns=4, rows=3)
    pages = paginate(records, options)
    assert [page.page_index for page in pages] == [1, 2, 3]
    assert [len(page.records) for page in pages] == [12, 12, 1]
    assert [record.frame for page in pages for record in page.records] == list(
        range(1, 26)
    )
    shuffled = tuple(reversed(records))
    assert [r.job_id for r in ordered_records(shuffled)] == [
        r.job_id for r in records
    ]
    assert [r.job_id for p in paginate(shuffled, options) for r in p.records] == [
        r.job_id for p in pages for r in p.records
    ]


def test_tile_geometry_and_labels(tmp_path: Path) -> None:
    records = _records(tmp_path, 1)
    options = ContactSheetOptions(columns=4, rows=3)
    assert tile_position(0, options) == (0, 0)
    assert tile_position(4, options) == (1, 0)
    image_box, caption_box = tile_boxes(0, 0, options)
    assert image_box == (24, 24, 294, 504)
    assert caption_box == (24, 504, 294, 548)
    first, second = caption_lines(records[0])
    assert "shot-00" in first
    assert "frame 1" in first or "frame 1" in second
    assert options.page_width == 24 * 2 + 4 * 270 + 3 * 16
    assert options.page_height == 24 * 2 + 3 * (480 + 44) + 2 * 16
    with pytest.raises(ValueError):
        tile_position(12, options)
    with pytest.raises(ValueError):
        tile_boxes(3, 0, options)


def test_sheet_digest_changes_with_records_options_and_artifact_hash(tmp_path: Path) -> None:
    records = _records(tmp_path, 2)
    options = ContactSheetOptions()
    base = sheet_content_digest(records, options)
    assert base == sheet_content_digest(tuple(reversed(records)), options)
    assert base != sheet_content_digest(
        records, replace(options, tile_width=300)
    )
    assert base != sheet_content_digest(
        (replace(records[0], output_sha256="0" * 64), records[1]), options
    )
    assert base != sheet_content_digest(
        (replace(records[0], source_status="failed", source_valid=False), records[1]),
        options,
    )


def test_option_validation_rejects_invalid_settings() -> None:
    for kwargs in (
        {"columns": 0},
        {"rows": 13},
        {"tile_width": 8},
        {"margin": -1},
        {"jpeg_quality": 0},
        {"image_format": "gif"},
        {"background": "black"},
    ):
        with pytest.raises(ValueError):
            ContactSheetOptions(**kwargs)  # type: ignore[arg-type]
