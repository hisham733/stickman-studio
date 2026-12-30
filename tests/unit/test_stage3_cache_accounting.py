"""Stage 3 cache-hit accounting regression tests for workflow status."""

from __future__ import annotations

import json
from pathlib import Path

from stickman_studio.pipeline.workflow import build_workflow_status
from tests.fixtures.workflow.workflow_factory import (
    add_stage3_run,
    make_fresh_production,
    write_json,
)


def _set_stage3_statuses(root: Path, statuses: list[str]) -> Path:
    run_dir = root / "work" / "stage3-run"
    report_path = run_dir / "reports" / "stills-report.json"
    report = json.loads(report_path.read_text(encoding="utf-8"))
    jobs = report["jobs"]
    assert len(jobs) == len(statuses)
    for entry, status in zip(jobs, statuses, strict=True):
        entry["status"] = status
        receipt_path = run_dir / "receipts" / f"{entry['job']['job_id']}.json"
        if receipt_path.is_file():
            receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
            receipt["status"] = status
            write_json(receipt_path, receipt)
    counts = {"total": len(statuses)}
    for key in (
        "succeeded",
        "cache_hit",
        "adopted_existing",
        "failed",
        "cancelled",
    ):
        counts[key] = statuses.count(key)
    report["counts"] = counts
    report["status"] = (
        "completed_with_failures"
        if counts["failed"] or counts["cancelled"]
        else "completed"
    )
    write_json(report_path, report)
    return run_dir


def test_twenty_fresh_successes_are_completed(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod", still_count=20)
    add_stage3_run(root, still_count=20)
    _set_stage3_statuses(root, ["succeeded"] * 20)
    stills = build_workflow_status(root)["stages"]["stills"]
    assert stills["status"] == "completed"
    assert stills["verified"] is True
    assert stills["counts"]["succeeded"] == 20
    assert stills["issues"] == []


def test_cache_hits_plus_fresh_successes_are_completed(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod", still_count=20)
    add_stage3_run(root, still_count=20)
    statuses = ["cache_hit"] * 18 + ["succeeded"] * 2
    _set_stage3_statuses(root, statuses)
    stills = build_workflow_status(root)["stages"]["stills"]
    assert stills["status"] == "completed"
    assert stills["verified"] is True
    assert stills["counts"]["succeeded"] == 2
    assert stills["counts"]["cache_hit"] == 18
    assert stills["issues"] == []


def test_twenty_cache_hits_are_completed(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod", still_count=20)
    add_stage3_run(root, still_count=20)
    _set_stage3_statuses(root, ["cache_hit"] * 20)
    stills = build_workflow_status(root)["stages"]["stills"]
    assert stills["status"] == "completed"
    assert stills["verified"] is True
    assert stills["counts"]["cache_hit"] == 20
    assert stills["counts"]["succeeded"] == 0


def test_mixed_cache_hits_and_failed_job_is_partial_not_inconsistent(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod", still_count=20)
    add_stage3_run(root, still_count=20)
    statuses = ["cache_hit"] * 18 + ["succeeded", "failed"]
    _set_stage3_statuses(root, statuses)
    stills = build_workflow_status(root)["stages"]["stills"]
    assert stills["status"] == "partial"
    assert stills["verified"] is False
    assert stills["resumable"] is True
    assert stills["counts"]["cache_hit"] == 18
    assert stills["counts"]["succeeded"] == 1
    assert stills["counts"]["failed"] == 1
    assert not any(issue["code"] == "stage3_inconsistent" for issue in stills["issues"])


def test_completed_status_still_rejects_cache_hits_plus_failure(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod", still_count=20)
    add_stage3_run(root, still_count=20)
    _set_stage3_statuses(root, ["cache_hit"] * 18 + ["succeeded", "failed"])
    report_path = root / "work" / "stage3-run" / "reports" / "stills-report.json"
    report = json.loads(report_path.read_text(encoding="utf-8"))
    report["status"] = "completed"
    write_json(report_path, report)
    stills = build_workflow_status(root)["stages"]["stills"]
    assert stills["status"] == "invalid"
    assert any(issue["code"] == "stage3_inconsistent" for issue in stills["issues"])


def test_cached_run_with_changed_production_inputs_is_stale(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod", still_count=20)
    add_stage3_run(root, still_count=20)
    _set_stage3_statuses(root, ["cache_hit"] * 18 + ["succeeded"] * 2)
    studio = json.loads((root / "studio_production.json").read_text(encoding="utf-8"))
    studio["title"] = "Changed Title"
    write_json(root / "studio_production.json", studio)
    stills = build_workflow_status(root)["stages"]["stills"]
    assert stills["status"] == "stale"
    assert stills["stale"] is True
    assert "production_input_changed" in stills["reasons"]


def test_cached_run_with_missing_or_corrupted_artifact_is_invalid(tmp_path: Path) -> None:
    for damage in ("missing", "corrupted"):
        root = make_fresh_production(tmp_path / damage / "prod", still_count=20)
        add_stage3_run(root, still_count=20)
        run_dir = _set_stage3_statuses(root, ["cache_hit"] * 20)
        report = json.loads(
            (run_dir / "reports" / "stills-report.json").read_text(encoding="utf-8")
        )
        output = Path(report["jobs"][0]["output_path"])
        if damage == "missing":
            output.unlink()
        else:
            data = bytearray(output.read_bytes())
            data[-1] ^= 0xFF
            output.write_bytes(bytes(data))
        stills = build_workflow_status(root)["stages"]["stills"]
        assert stills["status"] == "invalid"
        assert stills["verified"] is False
        assert any(
            issue["code"].startswith("stage3_") for issue in stills["issues"]
        )
