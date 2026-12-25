"""Unit tests for approval binding, persistence, stale invalidation, and actions."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from pathlib import Path

import pytest

from stickman_studio.pipeline.review.errors import ReviewActionError
from stickman_studio.pipeline.review.ledger import (
    ReviewLedger,
    approval_subject_sha256,
)
from stickman_studio.pipeline.review.models import ContactSheetRequest
from stickman_studio.pipeline.review.sheets import apply_review_decision, review_status
from stickman_studio.pipeline.review.workspace import ReviewWorkspace
from tests.fixtures.review.stage3_run_factory import make_stage3_run


def test_approval_key_binds_source_inputs_job_and_artifact(tmp_path: Path) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=1)
    from stickman_studio.pipeline.review.source import load_stage3_run

    snapshot = load_stage3_run(fixture.run_dir)
    record = snapshot.records[0]
    base = approval_subject_sha256(snapshot, record)
    assert base == approval_subject_sha256(snapshot, record)
    variants = [
        replace(snapshot, production_sha256="0" * 64),
        replace(snapshot, source_file_sha256="1" * 64),
        replace(snapshot, composition="StudioFilm"),
        replace(snapshot, image_format="jpeg"),
        replace(record, input_digest="2" * 64),
        replace(record, output_sha256="3" * 64),
        replace(record, frame=record.frame + 1),
        replace(record, shot_id="other"),
        replace(record, shot_index=record.shot_index + 1),
        replace(record, template_id="action"),
        replace(record, local_frame=record.local_frame + 1),
        replace(record, expected_width=record.expected_width + 1),
        replace(record, expected_height=record.expected_height + 1),
    ]
    for changed_snapshot, changed_record in [
        (variant, record) for variant in variants[:4]
    ]:
        assert approval_subject_sha256(changed_snapshot, changed_record) != base
    for variant in variants[4:]:
        assert approval_subject_sha256(snapshot, variant) != base


def test_approved_still_persists_across_identical_runs_and_changes_become_stale(
    tmp_path: Path,
) -> None:
    fixture = make_stage3_run(tmp_path / "first", still_count=1)
    review_root = tmp_path / "review"
    outcome = apply_review_decision(
        fixture.run_dir,
        [fixture.job_ids[0]],
        "approve",
        note="looks good",
        reviewer="tester",
        review_root=review_root,
        project_root=tmp_path,
    )
    assert outcome.counts["approved"] == 1
    second = make_stage3_run(tmp_path / "second", still_count=1)
    status = review_status(
        second.run_dir, review_root=review_root, project_root=tmp_path
    )
    assert status.counts["approved"] == 1
    assert status.items[0].note == "looks good"

    from stickman_studio.pipeline.review.source import load_stage3_run

    snapshot = load_stage3_run(second.run_dir)
    workspace = ReviewWorkspace.open(
        ContactSheetRequest(
            run_dir=second.run_dir, review_root=review_root, project_root=tmp_path
        ),
        snapshot,
        create=False,
    )
    ledger = ReviewLedger.load(workspace)
    changed_snapshot = replace(snapshot, source_file_sha256="f" * 64)
    resolved = ledger.resolve(changed_snapshot, changed_snapshot.records[0])
    assert resolved.state == "approval_stale"
    assert resolved.entry is None


def test_reject_clear_and_human_review_timing_are_explicit(tmp_path: Path) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=1)
    review_root = tmp_path / "review"
    rejected = apply_review_decision(
        fixture.run_dir,
        [fixture.job_ids[0]],
        "reject",
        note="fix face",
        reviewer="tester",
        review_root=review_root,
        project_root=tmp_path,
        human_review_seconds=12.5,
    )
    assert rejected.items[0].approval_state == "rejected"
    event = rejected.timing_event
    assert event is not None
    assert event.human_review_recorded is True
    assert event.human_review_seconds == 12.5
    assert event.action_elapsed_seconds is not None and event.action_elapsed_seconds >= 0

    cleared = apply_review_decision(
        fixture.run_dir,
        [fixture.job_ids[0]],
        "clear",
        review_root=review_root,
        project_root=tmp_path,
    )
    assert cleared.items[0].approval_state == "needs_review"
    assert cleared.timing_event is not None
    assert cleared.timing_event.human_review_recorded is False
    assert cleared.timing_event.human_review_seconds is None

    approved = apply_review_decision(
        fixture.run_dir,
        [fixture.job_ids[0]],
        "approve",
        review_root=review_root,
        project_root=tmp_path,
    )
    assert approved.items[0].approval_state == "approved"
    assert approved.timing_event is not None
    assert approved.timing_event.human_review_recorded is False
    assert approved.timing_event.human_review_seconds is None


def test_unavailable_still_and_unknown_job_cannot_be_reviewed(tmp_path: Path) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=1, failed_count=1)
    review_root = tmp_path / "review"
    with pytest.raises(ReviewActionError, match="unavailable"):
        apply_review_decision(
            fixture.run_dir,
            [fixture.failed_job_ids[0]],
            "approve",
            review_root=review_root,
            project_root=tmp_path,
        )
    with pytest.raises(ReviewActionError, match="unknown"):
        apply_review_decision(
            fixture.run_dir,
            ["missing-job"],
            "approve",
            review_root=review_root,
            project_root=tmp_path,
        )


def test_concurrent_decisions_preserve_both_ledger_entries(tmp_path: Path) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=2)
    review_root = tmp_path / "review"

    def decide(job_id: str) -> str:
        result = apply_review_decision(
            fixture.run_dir,
            [job_id],
            "approve",
            review_root=review_root,
            project_root=tmp_path,
        )
        return next(
            item.approval_state for item in result.items if item.job_id == job_id
        )

    with ThreadPoolExecutor(max_workers=2) as executor:
        outcomes = list(executor.map(decide, fixture.job_ids))
    assert outcomes == ["approved", "approved"]
    status = review_status(
        fixture.run_dir, review_root=review_root, project_root=tmp_path
    )
    assert status.counts["approved"] == 2
