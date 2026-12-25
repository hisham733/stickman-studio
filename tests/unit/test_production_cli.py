"""Unit tests for the opt-in Stage 6 CLI."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from stickman_studio.pipeline.production.__main__ import main


def test_cli_status_missing_run_reports_json_error(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    code = main(["status", str(tmp_path / "missing")])
    captured = capsys.readouterr()
    assert code == 1
    payload = json.loads(captured.err)
    assert payload["ok"] is False
    assert payload["code"] == "run_missing"
