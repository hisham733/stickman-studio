"""Unit tests for Stage 6 audio adapter preconditions and copy-only wrapper."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.audio.models import (
    AudioHandoff,
    AudioMetrics,
    AudioProfile,
    AudioSilenceWindow,
    AudioToolConfig,
    VideoFrameFingerprint,
)
from stickman_studio.pipeline.audio.probe import ProbedMedia, ProbedVideoStream
from stickman_studio.pipeline.production import audio_adapter
from stickman_studio.pipeline.production.audio_adapter import (
    ValidatedCopyOnlyRunner,
    check_handoff_for_gate,
)
from stickman_studio.pipeline.production.errors import AudioEncoderForbiddenError
from stickman_studio.utils.files import sha256_file


def test_missing_aac_handoff_fails_g5_before_adapter() -> None:
    handoff, issues, metadata = check_handoff_for_gate(
        None, timeline={"duration_seconds": 1.0}, tools=AudioToolConfig()
    )
    assert handoff is None
    assert metadata == {}
    assert any(issue.code == "audio_aac_missing" for issue in issues)


def test_remux_validation_plan_inherits_handoff_allowed_silence_windows(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    video = tmp_path / "video-only.mp4"
    video.write_bytes(b"video")
    staged = tmp_path / "staged.mp4"
    aac = tmp_path / "delivery.m4a"
    aac.write_bytes(b"aac")
    windows = (AudioSilenceWindow(start_seconds=1.0, end_seconds=1.75, reason="Pause"),)
    handoff = AudioHandoff(
        handoff_id="handoff-test",
        status="passed",
        plan_digest="p" * 64,
        profile=AudioProfile.streaming(),
        toolchain_fingerprint="f" * 64,
        master_key="m" * 64,
        wav_path=str(tmp_path / "master.wav"),
        wav_sha256="w" * 64,
        wav_size_bytes=1,
        aac_path=str(aac),
        aac_sha256=sha256_file(aac),
        aac_size_bytes=aac.stat().st_size,
        wav_validation_path=str(tmp_path / "wav-validation.json"),
        aac_validation_path=str(tmp_path / "aac-validation.json"),
        wav_validation_status="passed",
        aac_validation_status="passed",
        duration_seconds=1.0,
        sample_rate=48000,
        channels=2,
        integrated_lufs=-16.0,
        true_peak_dbtp=-2.0,
        allowed_silence_windows=windows,
    )
    captured: dict[str, Any] = {}

    def fake_remux(
        *, video_path: Path, audio_master_path: Path, output_path: Path, **kwargs: Any
    ) -> list[str]:
        output_path.write_bytes(b"staged")
        return [
            "ffmpeg",
            "-i",
            str(video_path),
            "-i",
            str(audio_master_path),
            "-c:v",
            "copy",
            "-c:a",
            "copy",
            str(output_path),
        ]

    def fake_validate(**kwargs: Any) -> tuple[list[Any], None, None]:
        captured["plan"] = kwargs["plan"]
        return [], None, None

    monkeypatch.setattr(audio_adapter, "run_remux", fake_remux)
    monkeypatch.setattr(
        audio_adapter,
        "probe_media_file",
        lambda path, **kwargs: ProbedMedia(
            path=str(path),
            container="mp4",
            duration_seconds=1.0,
            start_time_seconds=0.0,
            audio=None,
            video=ProbedVideoStream(
                codec="h264",
                width=160,
                height=240,
                duration_seconds=1.0,
                start_time_seconds=0.0,
                frame_rate=30.0,
            ),
        ),
    )
    monkeypatch.setattr(audio_adapter, "analyze_audio", lambda *args, **kwargs: AudioMetrics())
    monkeypatch.setattr(audio_adapter, "validate_audio_metrics", fake_validate)
    monkeypatch.setattr(
        audio_adapter,
        "decoded_video_frame_fingerprint",
        lambda *args, **kwargs: VideoFrameFingerprint(
            fingerprint="d" * 64,
            frame_count=30,
            method="test",
        ),
    )
    result = audio_adapter.perform_audio_remux(
        video_path=video,
        handoff=handoff,
        staged_output=staged,
        timeline={"duration_seconds": 1.0},
        tools=AudioToolConfig(),
    )
    assert result.status == "passed", result.issues
    plan = captured["plan"]
    assert plan.allowed_silence_windows == windows


def test_wrapper_blocks_non_copy_command() -> None:
    runner = ValidatedCopyOnlyRunner(tools=AudioToolConfig())
    try:
        runner.run(["ffmpeg", "-c:v", "copy", "-c:a", "aac", "out.mp4"])
    except AudioEncoderForbiddenError as exc:
        assert exc.code == "aac_encoder_forbidden"
    else:
        raise AssertionError("encoder command was not blocked")
    assert runner.forwarded_commands == []
