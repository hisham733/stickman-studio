"""Real audio-only Stage 6 reuse integration (no video render/audio encode)."""

from __future__ import annotations

import json
import shutil
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.audio.models import AudioToolConfig
from stickman_studio.pipeline.audio.probe import decoded_video_frame_fingerprint
from stickman_studio.pipeline.production import service as service_module
from stickman_studio.pipeline.production.capabilities import inspect_capabilities
from stickman_studio.pipeline.production.models import ProductionRequest
from stickman_studio.pipeline.production.planner import build_plan
from stickman_studio.pipeline.production.service import run_production
from stickman_studio.pipeline.production.workspace import ProductionWorkspace
from tests.fixtures.production.production_factory import (
    make_small_production,
    make_stage5_handoff,
    make_synthetic_video,
)


def test_audio_only_iteration_reuses_video_without_rendering_or_encoding(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    if shutil.which("ffmpeg") is None or shutil.which("ffprobe") is None:
        pytest.fail("ffmpeg/ffprobe required for Stage 6 reuse integration")
    production = make_small_production(tmp_path / "prod.json")
    handoff, _ = make_stage5_handoff(tmp_path / "audio-old", duration=1.0, frequency=1000.0)
    video = make_synthetic_video(tmp_path / "video.mp4", duration=1.0)
    seed = ProductionRequest(
        production_path=production,
        review_policy="not_required",
        audio_handoff_path=handoff,
        output_path=tmp_path / "seed-out.mp4",
        run_dir=tmp_path / "seed-run",
        workspace_root=tmp_path / "seed-ws",
        project_root=tmp_path,
    )
    caps = inspect_capabilities(seed, ProductionWorkspace.open(seed), production_path=production)
    assert caps.ok
    seed_plan, _ = build_plan(seed, ProductionWorkspace.open(seed), caps)
    fp = decoded_video_frame_fingerprint(video, tools=AudioToolConfig())
    identity = service_module._identity_for(seed_plan, seed, video, fp.fingerprint, fp.frame_count)
    identity_path = tmp_path / "video-identity.json"
    identity_path.write_text(json.dumps(identity.to_dict()), encoding="utf-8")

    changed_handoff, _ = make_stage5_handoff(tmp_path / "audio-new", duration=1.0, frequency=700.0)

    def fail_render(*args: Any, **kwargs: Any) -> Any:
        raise AssertionError("audio-only iteration must not render video")

    monkeypatch.setattr(service_module, "render_video_only", fail_render)
    request = ProductionRequest(
        production_path=production,
        review_policy="not_required",
        audio_handoff_path=changed_handoff,
        output_path=tmp_path / "final.mp4",
        run_dir=tmp_path / "run",
        workspace_root=tmp_path / "ws",
        project_root=tmp_path,
        reuse_video_path=video,
        reuse_video_identity_path=identity_path,
    )
    report = run_production(request, capabilities=caps)
    assert report.status == "completed", report.issues
    assert report.video_reused is True
    assert report.output_path is not None and Path(report.output_path).is_file()
    assert report.remux is not None
    assert report.remux["status"] == "passed"
    assert report.remux["command_validated_copy_only"] is True
    assert (
        report.remux["video_fingerprint_before"]
        == report.remux["video_fingerprint_after"]
        == fp.fingerprint
    )
    command = report.remux["command"]
    assert command[command.index("-c:a") + 1] == "copy"
    assert "aac" not in command
    assert report.final_qa is not None and report.final_qa["ok"] is True
