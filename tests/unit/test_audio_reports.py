"""Unit tests for Stage 5 report shape and timing separation."""

from __future__ import annotations

import json
from pathlib import Path

from stickman_studio.pipeline.audio.models import AudioProfile, AudioValidationRequest
from stickman_studio.pipeline.audio.service import validate_audio
from tests.fixtures.audio.audio_factory import make_tone_wav, write_plan


def test_validation_report_json_markdown_and_timing_are_separate(tmp_path: Path) -> None:
    wav = make_tone_wav(tmp_path / "tone.wav", duration=3.0)
    plan = write_plan(tmp_path / "plan.json", duration=3.0)
    report = validate_audio(
        AudioValidationRequest(
            audio_path=wav,
            plan_path=plan,
            profile=AudioProfile.streaming(),
            cache_dir=tmp_path / "cache",
            project_root=tmp_path,
            report_dir=tmp_path / "report",
        )
    )
    payload = json.loads(Path(str(report.report_json_path)).read_text(encoding="utf-8"))
    timing = payload["timing"]
    assert timing["validation"]["measured"] is True
    assert timing["master_generation"]["measured"] is False
    assert timing["mixing"]["measured"] is False
    assert timing["post_encode_validation"]["measured"] is False
    assert timing["remux"]["measured"] is False
    assert timing["video_integrity"]["measured"] is False
    assert timing["video_render"]["measured"] is False
    assert timing["video_render"]["seconds"] is None
    assert "toolchain" in [stage["stage"] for stage in timing["validation"]["stages"]]
    markdown = Path(str(report.report_markdown_path)).read_text(encoding="utf-8")
    assert "Timing Separation" in markdown
    assert "Stage 5 Audio Validation Report" in markdown
    assert Path(str(report.timing_json_path)).is_file()
    assert Path(str(report.timing_markdown_path)).is_file()
    timing_payload = json.loads(Path(str(report.timing_json_path)).read_text(encoding="utf-8"))
    assert timing_payload["video_render"]["measured"] is False
