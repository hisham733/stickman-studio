"""Unit tests for Stage 6 timing accounting and overlap prevention."""

from __future__ import annotations

import json
from pathlib import Path

from stickman_studio.pipeline.production.models import ProductionRequest
from stickman_studio.pipeline.production.timing import build_timing_report


def test_timing_separates_stages_and_excludes_overlapping_prerequisite(tmp_path: Path) -> None:
    stage6 = {
        "started_at": "2026-01-01T00:00:10.000+00:00",
        "ended_at": "2026-01-01T00:00:20.000+00:00",
        "elapsed_seconds": 10.0,
        "stages": [
            {"stage": "video_render", "status": "ok", "elapsed_seconds": 6.0, "metadata": {}}
        ],
    }
    seq = tmp_path / "stage3-timing.json"
    seq.write_text(
        json.dumps(
            {
                "scope": "stage3",
                "started_at": "2026-01-01T00:00:00.000+00:00",
                "ended_at": "2026-01-01T00:00:05.000+00:00",
                "elapsed_seconds": 5.0,
            }
        ),
        encoding="utf-8",
    )
    overlap = tmp_path / "overlap-timing.json"
    overlap.write_text(
        json.dumps(
            {
                "scope": "stage5",
                "started_at": "2026-01-01T00:00:15.000+00:00",
                "ended_at": "2026-01-01T00:00:25.000+00:00",
                "elapsed_seconds": 10.0,
            }
        ),
        encoding="utf-8",
    )
    request = ProductionRequest(
        authoring_seconds=120.0,
        review_seconds=300.0,
    )
    report = build_timing_report(stage6, request, prerequisite_timing_paths=(seq, overlap))
    assert report.stage6_seconds == 10.0
    refs = {Path(ref["source_path"]).name: ref for ref in report.prerequisite_references}
    assert refs["stage3-timing.json"]["measured"] is True
    assert refs["stage3-timing.json"]["included_in_total"] is True
    assert refs["overlap-timing.json"]["overlap_with_stage6"] is True
    assert refs["overlap-timing.json"]["included_in_total"] is False
    assert report.automated_processing_seconds == 15.0
    assert report.human_measured is True
    assert report.total_production_seconds == 435.0
    assert report.to_dict()["video_render_measured"] is True


def test_timing_does_not_claim_missing_or_fabricated_human_times(tmp_path: Path) -> None:
    stage6 = {
        "started_at": "2026-01-01T00:00:00.000+00:00",
        "ended_at": "2026-01-01T00:00:02.000+00:00",
        "elapsed_seconds": 2.0,
        "stages": [],
    }
    report = build_timing_report(
        stage6, ProductionRequest(), prerequisite_timing_paths=(tmp_path / "missing.json",)
    )
    assert report.human_measured is False
    assert report.total_production_seconds is None
    assert report.automated_processing_seconds == 2.0
    assert report.prerequisite_references[0]["measured"] is False
    assert report.to_dict()["video_render_measured"] is False
