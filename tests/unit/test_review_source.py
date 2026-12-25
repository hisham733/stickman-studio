"""Unit tests for the read-only Stage 3 source adapter."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.review.errors import ReviewSourceError
from stickman_studio.pipeline.review.source import load_stage3_run
from tests.fixtures.review.stage3_run_factory import make_stage3_run


def test_load_stage3_run_reuses_manifest_and_receipts_without_rendering_or_decoding(
    tmp_path: Path, monkeypatch: Any
) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=3)
    import stickman_studio.pipeline.review.source as source_module
    from stickman_studio.pipeline.stills.renderer import RemotionStillRenderer

    hash_calls: list[Path] = []
    original_hash = source_module.sha256_file

    def counting_hash(path: Path) -> str:
        hash_calls.append(path)
        return original_hash(path)

    def fail_render(*args: Any, **kwargs: Any) -> Any:
        raise AssertionError("Stage 4 must never execute a renderer")

    monkeypatch.setattr(source_module, "sha256_file", counting_hash)
    monkeypatch.setattr(RemotionStillRenderer, "execute", fail_render)
    snapshot = load_stage3_run(fixture.run_dir)
    assert snapshot.run_id == "run"
    assert snapshot.project_id == fixture.production_id
    assert snapshot.production_sha256 == fixture.production_sha256
    assert snapshot.source_file_sha256 == fixture.source_file_sha256
    assert len(snapshot.records) == 3
    assert all(record.source_valid for record in snapshot.records)
    assert [record.job_id for record in snapshot.records] == sorted(
        fixture.job_ids, key=lambda job_id: next(
            record.frame for record in snapshot.records if record.job_id == job_id
        )
    )
    assert [record.frame for record in snapshot.records] == [1, 2, 3]
    assert {record.output_sha256 for record in snapshot.records} == {
        next(
            output.sha256
            for output in load_snapshot_manifest_outputs(fixture.run_dir)
            if output.path == record.relative_output
        )
        for record in snapshot.records
    }
    assert hash_calls == []


def load_snapshot_manifest_outputs(run_dir: Path):
    from stickman_studio.pipeline.manifest import load_manifest

    return load_manifest(run_dir / "manifest.json").outputs


def test_failed_jobs_become_unavailable_placeholders_when_requested(tmp_path: Path) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=2, failed_count=1)
    snapshot = load_stage3_run(fixture.run_dir)
    assert len(snapshot.records) == 3
    failed = snapshot.records[-1]
    assert failed.source_valid is False
    assert failed.source_status == "failed"
    assert failed.output_path is None
    assert snapshot.warnings
    filtered = load_stage3_run(fixture.run_dir, include_incomplete=False)
    assert len(filtered.records) == 2
    assert all(record.source_valid for record in filtered.records)


def test_tampered_still_fails_manifest_file_verification(tmp_path: Path) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=1)
    fixture.still_paths[0].write_bytes(b"not the recorded png")
    with pytest.raises(ReviewSourceError, match="Stage 3 manifest file"):
        load_stage3_run(fixture.run_dir)
    same_size = b"x" * fixture.still_paths[0].stat().st_size
    fixture.still_paths[0].write_bytes(same_size)
    with pytest.raises(ReviewSourceError, match="Stage 3 manifest file"):
        load_stage3_run(fixture.run_dir)


def test_tampered_success_receipt_is_rejected(tmp_path: Path) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=1)
    receipt_path = fixture.run_dir / "receipts" / f"{fixture.job_ids[0]}.json"
    receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
    receipt["output_sha256"] = "0" * 64
    receipt_path.write_text(json.dumps(receipt), encoding="utf-8")
    with pytest.raises(ReviewSourceError, match="receipt"):
        load_stage3_run(fixture.run_dir)


def test_missing_report_or_foreign_run_marker_is_rejected(tmp_path: Path) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=1)
    (fixture.run_dir / "reports" / "stills-report.json").unlink()
    with pytest.raises(ReviewSourceError, match="report"):
        load_stage3_run(fixture.run_dir)
    other = make_stage3_run(tmp_path / "other", still_count=1)
    marker_path = other.run_dir / ".stickman-stills-run.json"
    marker = json.loads(marker_path.read_text(encoding="utf-8"))
    marker["run_id"] = "different"
    marker_path.write_text(json.dumps(marker), encoding="utf-8")
    with pytest.raises(ReviewSourceError, match="marker"):
        load_stage3_run(other.run_dir)
