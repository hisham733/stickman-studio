"""Unit tests for the opt-in Stage 5 CLI and operation separation."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.audio.__main__ import main
from tests.fixtures.audio.audio_factory import make_tone_wav, write_plan


def test_cli_validate_master_status_and_errors(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], monkeypatch: Any
) -> None:
    wav = make_tone_wav(tmp_path / "tone.wav", duration=2.0)
    plan = write_plan(tmp_path / "plan.json", duration=2.0)
    cache = tmp_path / "cache"
    report_dir = tmp_path / "report"
    import stickman_studio.pipeline.audio.__main__ as cli_module
    from stickman_studio.pipeline.audio.service import build_validated_master as real_master

    def fail_other(*args: Any, **kwargs: Any) -> Any:
        raise AssertionError("CLI operation must not implicitly call another operation")

    monkeypatch.setattr(cli_module, "build_validated_master", fail_other)
    monkeypatch.setattr(cli_module, "remux_validated_audio", fail_other)
    code = main(
        [
            "validate",
            str(wav),
            "--plan",
            str(plan),
            "--profile",
            "streaming",
            "--cache-dir",
            str(cache),
            "--report-dir",
            str(report_dir),
            "--project-root",
            str(tmp_path),
            "--json",
        ]
    )
    assert code == 0
    validation = json.loads(capsys.readouterr().out)
    assert validation["status"] == "passed"

    handoff_path = tmp_path / "handoff.json"
    monkeypatch.setattr(cli_module, "build_validated_master", real_master)
    monkeypatch.setattr(cli_module, "validate_audio", fail_other)
    monkeypatch.setattr(cli_module, "remux_validated_audio", fail_other)
    code = main(
        [
            "master",
            "--input",
            str(wav),
            "--profile",
            "streaming",
            "--cache-dir",
            str(cache),
            "--report-dir",
            str(tmp_path / "master-report"),
            "--handoff",
            str(handoff_path),
            "--project-root",
            str(tmp_path),
            "--json",
        ]
    )
    assert code == 0
    master = json.loads(capsys.readouterr().out)
    assert master["status"] == "passed"
    assert handoff_path.is_file()

    code = main(["status", "--handoff", str(handoff_path), "--json"])
    assert code == 0
    status = json.loads(capsys.readouterr().out)
    assert status["status"] == "passed"


def test_cli_validation_failure_returns_nonzero_json(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    clipped = make_tone_wav(tmp_path / "clipped.wav", duration=1.0, clipped=True)
    code = main(
        [
            "validate",
            str(clipped),
            "--cache-dir",
            str(tmp_path / "cache"),
            "--report-dir",
            str(tmp_path / "report"),
            "--project-root",
            str(tmp_path),
            "--json",
        ]
    )
    captured = capsys.readouterr()
    assert code == 1
    payload = json.loads(captured.out)
    assert payload["status"] == "failed"
    assert any(issue["code"] == "clipping_detected" for issue in payload["issues"])


def test_cli_error_payload_for_missing_file(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    code = main(
        [
            "validate",
            str(tmp_path / "missing.wav"),
            "--cache-dir",
            str(tmp_path / "cache"),
            "--report-dir",
            str(tmp_path / "report"),
            "--project-root",
            str(tmp_path),
        ]
    )
    captured = capsys.readouterr()
    assert code == 1
    error = json.loads(captured.err)
    assert error["ok"] is False
    assert captured.out == ""
