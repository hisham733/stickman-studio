"""Real Stage 6 graphics-profile integration tests."""

from __future__ import annotations

import json
import shutil
from pathlib import Path

import pytest

from stickman_studio.pipeline.production.capabilities import inspect_capabilities
from stickman_studio.pipeline.production.graphics import GraphicsSettings
from stickman_studio.pipeline.production.models import ProductionRequest, RenderSettings
from stickman_studio.pipeline.production.service import run_production
from stickman_studio.pipeline.production.thermal import ThermalSettings
from stickman_studio.pipeline.production.workspace import ProductionWorkspace
from tests.fixtures.production.production_factory import (
    make_small_production,
    make_stage5_handoff,
)


def _require_ffmpeg_node() -> None:
    if (
        shutil.which("ffmpeg") is None
        or shutil.which("ffprobe") is None
        or shutil.which("node") is None
    ):
        pytest.fail("ffmpeg/ffprobe/node required for Stage 6 graphics integration")


@pytest.mark.parametrize(
    ("profile", "policy", "allowed_kinds"),
    [
        ("deterministic", "pixel_locked", ("software",)),
        ("auto", "draft", ("hardware", "software")),
    ],
)
def test_stage6_pipeline_records_graphics_backend(
    tmp_path: Path,
    profile: str,
    policy: str,
    allowed_kinds: tuple[str, ...],
) -> None:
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
            concurrency=2,
            graphics=GraphicsSettings(profile=profile, output_policy=policy),
            thermal=ThermalSettings(cpu_sensor_path=cpu_sensor, thermald_enabled=False),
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
    assert report.video is not None
    graphics = report.video["graphics"]
    assert graphics["selected"]["kind"] in allowed_kinds
    assert graphics["selected"]["hardwareEncoding"] is False
    assert graphics["selected"]["hardwareAcceleration"] == "disable"
    assert graphics["requested"] == {"profile": profile, "outputPolicy": policy}
    assert graphics["timings"]["probe_seconds"] >= 0
    assert graphics["timings"]["render_seconds"] >= 0
    command = report.video["command"]
    if graphics["selected"]["hardwareAccelerated"]:
        assert "--gl=angle" in command
    else:
        assert not any(item.startswith("--gl=") for item in command)
    assert "hardwareAcceleration" not in " ".join(command)
    assert "hardware-acceleration" not in " ".join(command)
    graphics_path = Path(report.workspace_dir) / "reports" / "graphics.json"
    assert graphics_path.is_file()
    stored = json.loads(graphics_path.read_text(encoding="utf-8"))
    assert stored["selected"]["backend"] == graphics["selected"]["backend"]
