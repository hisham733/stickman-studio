"""Mandatory real Remotion video-only + AAC remux Stage 6 integration."""

from __future__ import annotations

import shutil
from pathlib import Path

import pytest

from stickman_studio.pipeline.production.capabilities import inspect_capabilities
from stickman_studio.pipeline.production.models import ProductionRequest, RenderSettings
from stickman_studio.pipeline.production.service import run_production
from stickman_studio.pipeline.production.thermal import ThermalSettings
from stickman_studio.pipeline.production.workspace import ProductionWorkspace
from tests.fixtures.production.production_factory import (
    make_small_production,
    make_stage5_handoff,
)

REPO_ROOT = Path(__file__).resolve().parents[2]


def _require_ffmpeg_node() -> None:
    if (
        shutil.which("ffmpeg") is None
        or shutil.which("ffprobe") is None
        or shutil.which("node") is None
    ):
        pytest.fail("ffmpeg/ffprobe/node required for Stage 6 Remotion integration")


def test_real_video_only_studio_film_render_aac_remux_qa_publish(tmp_path: Path) -> None:
    _require_ffmpeg_node()
    production = make_small_production(tmp_path / "prod.json")
    handoff, _ = make_stage5_handoff(tmp_path / "audio", duration=1.0)
    cpu_sensor = tmp_path / "cpu-temp"
    cpu_sensor.write_text("40.0\n", encoding="utf-8")
    request = ProductionRequest(
        production_path=production,
        review_policy="not_required",
        audio_handoff_path=handoff,
        output_path=tmp_path / "final.mp4",
        run_dir=tmp_path / "run",
        workspace_root=tmp_path / "ws",
        project_root=tmp_path,
        render=RenderSettings(
            thermal=ThermalSettings(cpu_sensor_path=cpu_sensor, thermald_enabled=False)
        ),
    )
    caps = inspect_capabilities(
        request,
        ProductionWorkspace.open(request),
        production_path=production,
    )
    assert caps.ok, caps.missing_capabilities
    report = run_production(request, capabilities=caps)
    assert report.status == "completed", report.issues
    assert report.gate_ok is True
    assert report.output_path is not None and Path(report.output_path).is_file()
    assert report.video is not None
    command = report.video["command"]
    assert "StudioFilm" in command
    assert "--muted" in command
    assert report.video_reused is False
    assert report.remux is not None
    assert report.remux["status"] == "passed"
    assert report.remux["command_validated_copy_only"] is True
    remux_command = report.remux["command"]
    assert remux_command[remux_command.index("-c:v") + 1] == "copy"
    assert remux_command[remux_command.index("-c:a") + 1] == "copy"
    assert "aac" not in remux_command
    assert report.final_qa is not None and report.final_qa["ok"] is True
    assert report.manifest_path is not None and Path(report.manifest_path).is_file()
    assert report.report_json_path is not None and Path(report.report_json_path).is_file()
    gates = {g.gate: g.status for g in report.gate_results}
    assert gates["G1-capabilities"] == "passed"
    assert gates["G3-stage3"] == "not_applicable"
    assert gates["G4-review"] == "not_applicable"
    assert gates["G5-audio"] == "passed"
    assert gates["G8-publish"] == "passed"
    assert report.timing.to_dict()["video_render_measured"] is True
