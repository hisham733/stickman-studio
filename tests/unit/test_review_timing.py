"""Unit tests for separate generation, processing, and human-review timing metrics."""

from __future__ import annotations

import json
from pathlib import Path

from stickman_studio.pipeline.review.models import ContactSheetRequest
from stickman_studio.pipeline.review.sheets import (
    apply_review_decision,
    build_contact_sheets,
)
from tests.fixtures.review.stage3_run_factory import make_stage3_run


def test_contact_sheet_timing_and_review_action_timing_are_separate(tmp_path: Path) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=2)
    review_root = tmp_path / "review"
    report = build_contact_sheets(
        ContactSheetRequest(
            run_dir=fixture.run_dir, review_root=review_root, project_root=tmp_path
        )
    )
    timing = json.loads(Path(report.timing_json_path).read_text(encoding="utf-8"))
    stages = [stage["stage"] for stage in timing["stages"]]
    assert "load_stage3_run" in stages
    assert "resolve_review_ledger" in stages
    assert "plan_sheet_pages" in stages
    assert "sheet_cache_lookup" in stages
    assert "compose_contact_sheet_page" in stages
    assert "write_review_report" in stages
    assert timing["summary"]["attempt_count"] >= 6
    assert report.elapsed_seconds >= 0

    decision = apply_review_decision(
        fixture.run_dir,
        [fixture.job_ids[0]],
        "approve",
        reviewer="tester",
        review_root=review_root,
        project_root=tmp_path,
        human_review_seconds=None,
    )
    timing_path = review_root / "review-timing.json"
    assert timing_path.is_file()
    events = json.loads(timing_path.read_text(encoding="utf-8"))["events"]
    assert len(events) == 1
    action = events[0]
    assert action["action"] == "approve"
    assert action["job_ids"] == [fixture.job_ids[0]]
    assert action["action_elapsed_seconds"] >= 0
    assert action["human_review_recorded"] is False
    assert action["human_review_seconds"] is None
    assert decision.timing_event is not None
    assert decision.action_elapsed_seconds == action["action_elapsed_seconds"]


def test_second_sheet_timing_records_cache_reuse_without_compose_stage(tmp_path: Path) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=2)
    review_root = tmp_path / "review"
    request = ContactSheetRequest(
        run_dir=fixture.run_dir, review_root=review_root, project_root=tmp_path
    )
    build_contact_sheets(request)
    report = build_contact_sheets(request)
    timing = json.loads(Path(report.timing_json_path).read_text(encoding="utf-8"))
    stages = timing["stages"]
    assert all(stage["stage"] != "compose_contact_sheet_page" for stage in stages)
    lookup = next(stage for stage in stages if stage["stage"] == "sheet_cache_lookup")
    assert lookup["metadata"]["reused"] is True
    assert report.stats.to_dict() == {
        "source_images_decoded": 0,
        "source_images_composed": 0,
        "placeholder_tiles": 0,
        "pages_created": 0,
    }
