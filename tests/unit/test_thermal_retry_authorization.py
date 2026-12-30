"""Thermal abort never retries automatically; new render needs explicit authorization."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from stickman_studio.pipeline.production.thermal import ThermalSettings
from stickman_studio.pipeline.workflow import command_finalize, command_preflight, command_resume
from stickman_studio.pipeline.workflow.__main__ import _build_parser
from tests.fixtures.workflow.workflow_factory import (
    add_audio_handoff,
    add_completed_stage6,
    add_review,
    add_stage3_run,
    make_fresh_production,
)


def _parse(command: str, *extra: str) -> Any:
    return _build_parser().parse_args([command, *extra])


def _thermal_aborted_production(tmp_path: Path) -> Path:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root)
    add_audio_handoff(root)
    add_completed_stage6(root, thermal_status="aborted")
    return root


def test_thermal_defaults_stay_at_75_preflight_and_90_stop(tmp_path: Path) -> None:
    settings = ThermalSettings()
    assert settings.enabled is True
    assert settings.preflight_max_c == 75
    assert settings.stop_c == 90
    root = make_fresh_production(tmp_path / "prod")
    preflight = command_preflight(root, _parse("preflight"))
    assert preflight["thermal"]["preflight_max_c"] == 75
    assert preflight["thermal"]["stop_c"] == 90


def test_new_finalize_run_after_thermal_abort_requires_explicit_authorization(
    tmp_path: Path, monkeypatch: Any
) -> None:
    root = _thermal_aborted_production(tmp_path)
    output = root / "deliverables" / "retry.mp4"
    called = {"production": 0}

    def fake_execute(request: Any, *, resume: bool) -> dict[str, Any]:
        called["production"] += 1
        return {"ok": True, "status": "completed"}

    monkeypatch.setattr("stickman_studio.pipeline.workflow.commands.execute_production", fake_execute)

    refused = command_finalize(
        root,
        _parse("finalize", "--new-run", "--output", str(output)),
    )
    assert refused["ok"] is False
    assert refused["code"] == "thermal_retry_not_authorized"
    assert called["production"] == 0

    authorized = command_finalize(
        root,
        _parse(
            "finalize",
            "--new-run",
            "--authorize-thermal-retry",
            "--output",
            str(output),
            "--execute",
        ),
    )
    assert authorized["ok"] is True
    assert authorized["executed"] is True
    assert called["production"] == 1


def test_finalize_after_thermal_aborted_stage3_requires_explicit_authorization(
    tmp_path: Path, monkeypatch: Any
) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_audio_handoff(root)
    (root / "work" / "stage3-run" / "reports" / "thermal.json").write_text(
        json.dumps({"status": "aborted"}), encoding="utf-8"
    )
    (root / "deliverables").mkdir()
    output = root / "deliverables" / "retry.mp4"
    called = {"production": 0}

    def fake_execute(request: Any, *, resume: bool) -> dict[str, Any]:
        called["production"] += 1
        return {"ok": True, "status": "completed"}

    monkeypatch.setattr(
        "stickman_studio.pipeline.workflow.commands.execute_production", fake_execute
    )
    refused = command_finalize(
        root,
        _parse(
            "finalize",
            "--review-policy",
            "not_required",
            "--output",
            str(output),
            "--execute",
        ),
    )
    assert refused["ok"] is False
    assert refused["code"] == "thermal_retry_not_authorized"
    assert called["production"] == 0

    authorized = command_finalize(
        root,
        _parse(
            "finalize",
            "--review-policy",
            "not_required",
            "--authorize-thermal-retry",
            "--output",
            str(output),
            "--execute",
        ),
    )
    assert authorized["ok"] is True
    assert authorized["executed"] is True
    assert called["production"] == 1


def test_thermal_aborted_run_itself_is_never_resumed_even_with_authorization(
    tmp_path: Path, monkeypatch: Any
) -> None:
    root = _thermal_aborted_production(tmp_path)
    called = {"production": 0}

    def forbidden(*args: Any, **kwargs: Any) -> Any:
        called["production"] += 1
        raise AssertionError("thermal-aborted run must not execute")

    monkeypatch.setattr("stickman_studio.pipeline.workflow.commands.execute_production", forbidden)
    same_run = command_finalize(
        root,
        _parse(
            "finalize",
            "--run-dir",
            str(root / "work" / "stage6-run"),
            "--authorize-thermal-retry",
            "--execute",
        ),
    )
    assert same_run["ok"] is False
    assert same_run["code"] == "thermal_aborted"
    resume = command_resume(
        root,
        _parse("resume", "--authorize-thermal-retry", "--execute"),
    )
    assert resume["ok"] is False
    assert resume["code"] == "thermal_aborted"
    assert called["production"] == 0
