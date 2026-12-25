"""Real AAC-only Stage 6 adapter integration tests."""

from __future__ import annotations

import shutil
from pathlib import Path

import pytest

from stickman_studio.pipeline.audio.handoff import load_handoff
from stickman_studio.pipeline.audio.models import AudioProfile, AudioToolConfig
from stickman_studio.pipeline.audio.probe import probe_media_file
from stickman_studio.pipeline.production.audio_adapter import (
    check_handoff_for_gate,
    perform_audio_remux,
)
from tests.fixtures.production.production_factory import (
    make_stage5_handoff,
    make_synthetic_video,
)


def _require_ffmpeg() -> None:
    if shutil.which("ffmpeg") is None or shutil.which("ffprobe") is None:
        pytest.fail("ffmpeg/ffprobe required for Stage 6 AAC-only integration")


def test_real_stage6_remux_uses_copy_only_aac_and_rejects_wav_only(tmp_path: Path) -> None:
    _require_ffmpeg()
    handoff_path, _tone = make_stage5_handoff(tmp_path / "audio", duration=1.0)
    handoff = load_handoff(handoff_path)
    assert handoff.profile.delivery_codec == "aac"
    assert handoff.aac_path is not None
    video = make_synthetic_video(tmp_path / "video.mp4", duration=1.0)
    gate_handoff, gate_issues, _ = check_handoff_for_gate(
        handoff_path, timeline={"duration_seconds": 1.0}, tools=AudioToolConfig()
    )
    assert gate_issues == []
    assert gate_handoff is not None
    staged = tmp_path / "staged.mp4"
    result = perform_audio_remux(
        video_path=video,
        handoff=gate_handoff,
        staged_output=staged,
        timeline={"duration_seconds": 1.0},
        tools=AudioToolConfig(),
    )
    assert result.status == "passed", result.issues
    assert result.command_validated_copy_only is True
    command = result.command
    assert command[command.index("-c:v") + 1] == "copy"
    assert command[command.index("-c:a") + 1] == "copy"
    assert "aac" not in command
    assert "-b:a" not in command and "-ar" not in command and "-ac" not in command
    assert result.video_fingerprint_before == result.video_fingerprint_after
    assert result.frame_count_before == result.frame_count_after
    assert result.metrics.get("codec") == "aac"
    probed = probe_media_file(staged, tools=AudioToolConfig())
    assert probed.audio is not None and probed.audio.codec == "aac"

    # WAV-only/no-AAC handoff is rejected by G5, never falling back to WAV.
    wav_only_handoff_path, _ = make_stage5_handoff(
        tmp_path / "wav-only-audio",
        duration=1.0,
        profile=AudioProfile(name="none", delivery_codec="none"),
    )
    loaded, issues, _ = check_handoff_for_gate(
        wav_only_handoff_path, timeline={"duration_seconds": 1.0}, tools=AudioToolConfig()
    )
    assert loaded is not None
    codes = {issue.code for issue in issues}
    assert "audio_profile_not_aac" in codes
    assert "audio_aac_missing" in codes
    assert "audio_aac_validation_not_passed" in codes
