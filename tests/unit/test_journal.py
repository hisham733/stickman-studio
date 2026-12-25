"""Unit tests for run journals, secret redaction, and timing reports."""

from __future__ import annotations

import json
from collections.abc import Callable
from pathlib import Path

import pytest

from stickman_studio.pipeline.journal import RunJournal, redact_text


def _clock() -> tuple[Callable[[], float], list[float]]:
    now = [10.0]

    def tick() -> float:
        value = now[0]
        now[0] += 1.0
        return value

    return tick, now


def _timestamps() -> Callable[[], str]:
    count = [0]

    def stamp() -> str:
        count[0] += 1
        return f"2026-12-25T10:00:{count[0]:02d}.000Z"

    return stamp


def test_run_journal_records_stages_summary_and_reports(tmp_path: Path) -> None:
    clock, _ = _clock()
    report_dir = tmp_path / "reports"
    journal = RunJournal(
        "run-001",
        project_id="demo",
        report_dir=report_dir,
        clock=clock,
        timestamp=_timestamps(),
    )
    with journal:
        with journal.stage(
            "render",
            attempt=1,
            metadata={"scene": "s1", "api_key": "sk-secret-value-12345"},
        ):
            with journal.stage("encode", attempt=2):
                pass
            with journal.stage(
                "encode",
                attempt=3,
                metadata={"note": "failed with token=abcdef123456"},
            ):
                pass
    report = journal.report()
    assert report["status"] == "ok"
    assert report["elapsed_seconds"] == 7.0
    assert report["summary"] == {
        "attempt_count": 3,
        "retry_count": 2,
        "failed_attempt_count": 0,
        "cancelled_attempt_count": 0,
        "timed_out_attempt_count": 0,
        "total_stage_elapsed_seconds": 7.0,
    }
    records = {record["stage"]: record for record in report["stages"]}
    assert records["render"]["elapsed_seconds"] == 5.0
    assert records["render"]["metadata"]["api_key"] == "[REDACTED]"
    encode_attempts = [
        record for record in report["stages"] if record["stage"] == "encode"
    ]
    assert [record["attempt"] for record in encode_attempts] == [2, 3]
    assert encode_attempts[1]["metadata"]["note"] == "failed with token=[REDACTED]"

    json_path = report_dir / "timing.json"
    md_path = report_dir / "timing.md"
    assert json.loads(json_path.read_text(encoding="utf-8")) == report
    markdown = md_path.read_text(encoding="utf-8")
    assert "# Run Timing Report" in markdown
    assert "Attempts: 3" in markdown
    assert "Retries: 2" in markdown
    assert "[REDACTED]" in markdown
    assert "sk-secret-value-12345" not in markdown
    assert "abcdef123456" not in markdown


def test_failed_stage_and_run_are_recorded_and_report_written(tmp_path: Path) -> None:
    clock, _ = _clock()
    report_dir = tmp_path / "reports"
    journal = RunJournal(
        "run-fail",
        report_dir=report_dir,
        clock=clock,
        timestamp=_timestamps(),
    )
    with pytest.raises(RuntimeError, match="boom"):
        with journal:
            with journal.stage("render", attempt=1) as span:
                span.timed_out = True
                raise RuntimeError("boom Bearer abcdefghijklmnop")
    report = journal.report()
    assert report["status"] == "failed"
    assert report["error_type"] == "RuntimeError"
    assert report["error"] == "boom Bearer [REDACTED]"
    assert report["summary"]["attempt_count"] == 1
    assert report["summary"]["failed_attempt_count"] == 1
    assert report["summary"]["timed_out_attempt_count"] == 1
    stage = report["stages"][0]
    assert stage["status"] == "failed"
    assert stage["error_type"] == "RuntimeError"
    assert stage["error"] == "boom Bearer [REDACTED]"
    assert stage["timed_out"] is True
    written = json.loads((report_dir / "timing.json").read_text(encoding="utf-8"))
    assert written["status"] == "failed"
    markdown = (report_dir / "timing.md").read_text(encoding="utf-8")
    assert "RuntimeError" in markdown
    assert "abcdefghijklmnop" not in markdown


def test_cancelled_stage_is_counted_separately() -> None:
    clock, _ = _clock()
    journal = RunJournal("run-cancel", clock=clock, timestamp=_timestamps())
    with journal:
        with journal.stage("render") as span:
            span.cancelled = True
    report = journal.report()
    assert report["status"] == "ok"
    assert report["stages"][0]["status"] == "cancelled"
    assert report["summary"]["cancelled_attempt_count"] == 1
    assert report["summary"]["failed_attempt_count"] == 0


def test_redact_text_covers_common_secret_patterns() -> None:
    assert "sk-1234567890abcdef" not in redact_text("key sk-1234567890abcdef")
    assert "ghp_1234567890abcd" not in redact_text("token=ghp_1234567890abcd")
    assert "AKIA1234567890ABCD" not in redact_text("id AKIA1234567890ABCD")
    assert "supersecret" not in redact_text('password="supersecret"')
    assert "Bearer [REDACTED]" in redact_text("Bearer abcdef123456")


def test_stage_outside_started_journal_is_rejected() -> None:
    journal = RunJournal("run-invalid")
    with pytest.raises(RuntimeError, match="not been started"):
        with journal.stage("render"):
            pass
    with pytest.raises(RuntimeError, match="not finished"):
        journal.report()
