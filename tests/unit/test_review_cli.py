"""Unit tests for the opt-in Stage 4 CLI."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from stickman_studio.pipeline.review.__main__ import main
from tests.fixtures.review.stage3_run_factory import make_stage3_run


def _parse(capsys: pytest.CaptureFixture[str]) -> dict[str, object]:
    captured = capsys.readouterr()
    return json.loads(captured.out)


def test_cli_sheet_and_review_workflow(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=2)
    review_root = tmp_path / "review"
    code = main(
        [
            "sheet",
            str(fixture.run_dir),
            "--review-root",
            str(review_root),
            "--json",
        ]
    )
    assert code == 0
    sheet = _parse(capsys)
    assert sheet["status"] == "completed"
    assert len(sheet["pages"]) == 1  # type: ignore[arg-type]
    assert Path(str(sheet["report_json_path"])).is_file()

    code = main(
        [
            "review",
            "approve",
            str(fixture.run_dir),
            "--job-id",
            fixture.job_ids[0],
            "--review-root",
            str(review_root),
            "--reviewer",
            "tester",
            "--note",
            "ok",
            "--human-review-seconds",
            "8.5",
            "--json",
        ]
    )
    assert code == 0
    decision = _parse(capsys)
    assert decision["action"] == "approve"
    assert decision["counts"]["approved"] == 1  # type: ignore[index]
    timing_event = decision["timing_event"]
    assert isinstance(timing_event, dict)
    assert timing_event["human_review_recorded"] is True
    assert timing_event["human_review_seconds"] == 8.5

    code = main(
        [
            "review",
            "status",
            str(fixture.run_dir),
            "--review-root",
            str(review_root),
            "--json",
        ]
    )
    assert code == 0
    status = _parse(capsys)
    assert status["counts"]["approved"] == 1  # type: ignore[index]
    items = status["items"]
    assert isinstance(items, list)
    assert items[0]["approval_state"] == "approved"
    assert items[0]["note"] == "ok"

    code = main(
        [
            "review",
            "reject",
            str(fixture.run_dir),
            "--job-id",
            fixture.job_ids[0],
            "--job-id",
            fixture.job_ids[1],
            "--review-root",
            str(review_root),
            "--json",
        ]
    )
    assert code == 0
    rejected = _parse(capsys)
    assert rejected["counts"]["rejected"] == 2  # type: ignore[index]
    assert rejected["timing_event"]["human_review_recorded"] is False  # type: ignore[index]

    code = main(
        [
            "review",
            "clear",
            str(fixture.run_dir),
            "--job-id",
            fixture.job_ids[0],
            "--review-root",
            str(review_root),
            "--json",
        ]
    )
    assert code == 0
    cleared = _parse(capsys)
    assert cleared["counts"]["needs_review"] == 1  # type: ignore[index]
    assert cleared["counts"]["rejected"] == 1  # type: ignore[index]


def test_cli_reports_errors_as_json(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=1)
    code = main(
        [
            "review",
            "approve",
            str(fixture.run_dir),
            "--job-id",
            "unknown-job",
            "--review-root",
            str(tmp_path / "review"),
            "--json",
        ]
    )
    captured = capsys.readouterr()
    assert code == 1
    payload = json.loads(captured.err)
    assert payload["ok"] is False
    assert payload["code"] == "unknown_job"
    assert captured.out == ""


def test_cli_no_incomplete_option(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=1, failed_count=1)
    code = main(
        [
            "sheet",
            str(fixture.run_dir),
            "--review-root",
            str(tmp_path / "review"),
            "--no-incomplete",
            "--json",
        ]
    )
    assert code == 0
    payload = _parse(capsys)
    assert payload["counts"]["total"] == 1  # type: ignore[index]
    assert payload["stats"]["placeholder_tiles"] == 0  # type: ignore[index]
