"""Unit tests for the opt-in Stage 6 CLI."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from stickman_studio.pipeline.production.__main__ import _build_parser, _request, main


def test_cli_exposes_video_cache_and_dependency_flags() -> None:
    parser = _build_parser()
    args = parser.parse_args(
        [
            "run",
            "--review-policy",
            "not_required",
            "--no-video-cache",
            "--video-cache-dir",
            "/tmp/video-cache",
            "--no-final-mux-cache",
            "--final-mux-cache-dir",
            "/tmp/final-mux-cache",
            "--external-composition-source",
            "external.tsx",
            "--public-dir",
            "extra-public",
            "--font-path",
            "fonts/demo.ttf",
            "--system-font-dir",
            "/tmp/system-fonts",
        ]
    )
    request = _request(args)
    assert request.render.video_cache_enabled is False
    assert request.render.video_cache_dir == Path("/tmp/video-cache")
    assert request.render.final_mux_cache_enabled is False
    assert request.render.final_mux_cache_dir == Path("/tmp/final-mux-cache")
    assert request.render.external_composition_sources == (Path("external.tsx"),)
    assert request.render.public_dirs == (Path("extra-public"),)
    assert request.render.font_paths == (Path("fonts/demo.ttf"),)
    assert request.render.system_font_dirs == (Path("/tmp/system-fonts"),)

    alias = parser.parse_args(
        ["run", "--review-policy", "not_required", "--disable-video-cache"]
    )
    assert _request(alias).render.video_cache_enabled is False
    default_request = _request(
        parser.parse_args(["run", "--review-policy", "not_required"])
    )
    assert default_request.render.video_cache_enabled is True
    assert default_request.render.final_mux_cache_enabled is True
    assert default_request.render.system_font_dirs is None


def test_cli_status_missing_run_reports_json_error(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    code = main(["status", str(tmp_path / "missing")])
    captured = capsys.readouterr()
    assert code == 1
    payload = json.loads(captured.err)
    assert payload["ok"] is False
    assert payload["code"] == "run_missing"
