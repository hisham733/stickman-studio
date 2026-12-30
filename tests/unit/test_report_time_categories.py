"""Timing categories are derived only from existing evidence, never invented."""

from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path

from stickman_studio.pipeline.manifest import fingerprint_file, load_manifest, write_manifest
from stickman_studio.pipeline.workflow import command_report
from stickman_studio.pipeline.workflow.__main__ import _build_parser
from tests.fixtures.workflow.workflow_factory import (
    add_audio_handoff,
    add_completed_stage6,
    add_review,
    add_stage3_run,
    make_fresh_production,
    write_json,
)


def _parse(*extra: str):
    return _build_parser().parse_args(["report", *extra])


def _refresh_report(info: dict, payload: dict) -> None:
    path = Path(info["report_path"])
    write_json(path, payload)
    run_dir = Path(info["run_dir"])
    manifest = load_manifest(info["manifest_path"])
    outputs = tuple(
        fingerprint_file(run_dir / item.path, root=run_dir) for item in manifest.outputs
    )
    write_manifest(replace(manifest, outputs=outputs), info["manifest_path"])


def _fixture(root: Path) -> dict:
    make_fresh_production(root)
    add_stage3_run(root)
    add_review(root)
    add_audio_handoff(root)
    info = add_completed_stage6(root)
    payload = json.loads(Path(info["report_path"]).read_text(encoding="utf-8"))
    payload["timing"]["human_authoring_seconds"] = 20.0
    payload["timing"]["human_review_seconds"] = 30.0
    payload["timing"].pop("total_production_seconds", None)
    payload["timing"]["provider_wait_seconds"] = 12.5
    payload["timing"]["thermal_waiting_seconds"] = 7.5
    payload["video"]["elapsed_seconds"] = 50.0
    payload["thermal"] = {
        "enabled": True,
        "status": "ok",
        "start_temp_c": 40.0,
        "max_temp_c": 55.0,
        "end_temp_c": 42.0,
        "monitoring_seconds": 99.0,
    }
    _refresh_report(info, payload)
    return info


def test_time_categories_split_explicit_existing_evidence(tmp_path: Path) -> None:
    root = tmp_path / "prod"
    _fixture(root)
    report = command_report(root, _parse())
    categories = report["performance"]["time_categories"]
    assert categories["active_implementation_seconds"]["value"] == 20.0
    assert categories["active_implementation_seconds"]["kind"] == "measured"
    assert categories["rendering_seconds"]["value"] is not None
    assert categories["rendering_seconds"]["kind"] in {"measured", "derived"}
    assert categories["thermal_waiting_seconds"]["value"] == 7.5
    assert categories["human_approval_waiting_seconds"]["value"] == 30.0
    assert categories["provider_api_waiting_seconds"]["value"] == 12.5
    # Unknown is not fabricated just because a Stage 6 wall exists.
    assert categories["unknown_seconds"]["value"] is None
    assert categories["unknown_seconds"]["kind"] == "unavailable"


def test_thermal_monitoring_time_is_not_reported_as_thermal_waiting(tmp_path: Path) -> None:
    root = tmp_path / "prod"
    info = _fixture(root)
    payload = json.loads(Path(info["report_path"]).read_text(encoding="utf-8"))
    payload["timing"].pop("thermal_waiting_seconds", None)
    _refresh_report(info, payload)
    report = command_report(root, _parse())
    thermal_wait = report["performance"]["time_categories"]["thermal_waiting_seconds"]
    assert thermal_wait["value"] is None
    assert thermal_wait["kind"] == "unavailable"
    # The thermal section still reports temperatures and interruptions.
    assert report["performance"]["thermal"]["available"] is True


def test_unknown_remainder_requires_total_and_all_five_categories(tmp_path: Path) -> None:
    root = tmp_path / "prod"
    info = _fixture(root)
    payload = json.loads(Path(info["report_path"]).read_text(encoding="utf-8"))
    payload["timing"]["total_production_seconds"] = 200.0
    _refresh_report(info, payload)
    report = command_report(root, _parse())
    categories = report["performance"]["time_categories"]
    rendering = categories["rendering_seconds"]["value"]
    expected = round(200.0 - (20.0 + rendering + 7.5 + 30.0 + 12.5), 6)
    assert categories["unknown_seconds"]["value"] == expected
    assert categories["unknown_seconds"]["kind"] == "derived"


def test_missing_evidence_leaves_all_categories_unavailable(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "fresh")
    report = command_report(root, _parse())
    categories = report["performance"]["time_categories"]
    assert set(categories) == {
        "active_implementation_seconds",
        "rendering_seconds",
        "thermal_waiting_seconds",
        "human_approval_waiting_seconds",
        "provider_api_waiting_seconds",
        "unknown_seconds",
    }
    for item in categories.values():
        assert item["value"] is None
        assert item["kind"] == "unavailable"
