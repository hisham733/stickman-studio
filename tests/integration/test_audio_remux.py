"""Mandatory real FFmpeg remux integration with decoded video-frame integrity."""

from __future__ import annotations

import shutil
from pathlib import Path

import pytest

from stickman_studio.pipeline.audio.errors import AudioRemuxError
from stickman_studio.pipeline.audio.models import (
    AudioMasterRequest,
    AudioProfile,
    AudioRemuxRequest,
)
from stickman_studio.pipeline.audio.probe import probe_media_file
from stickman_studio.pipeline.audio.service import (
    build_validated_master,
    remux_validated_audio,
)
from tests.fixtures.audio.audio_factory import make_synthetic_video, make_tone_wav


def _require_ffmpeg() -> None:
    if shutil.which("ffmpeg") is None or shutil.which("ffprobe") is None:
        pytest.fail("ffmpeg/ffprobe are required for Stage 5 remux integration")


def test_real_remux_preserves_decoded_video_frames_and_validates_output_aac(
    tmp_path: Path,
) -> None:
    _require_ffmpeg()
    tone = make_tone_wav(tmp_path / "tone.wav", duration=2.0)
    master = build_validated_master(
        AudioMasterRequest(
            input_path=tone,
            profile=AudioProfile.streaming(),
            cache_dir=tmp_path / "audio-cache",
            project_root=tmp_path,
            report_dir=tmp_path / "master-report",
        )
    )
    assert master.status == "passed", master.wav_validation.issues
    assert master.handoff_path is not None
    video = make_synthetic_video(tmp_path / "video.mp4", duration=2.0, fps=30, with_audio=True)
    out_one = tmp_path / "out-one.mp4"
    first = remux_validated_audio(
        AudioRemuxRequest(
            video_path=video,
            handoff_path=Path(master.handoff_path),
            output_path=out_one,
            project_root=tmp_path,
            report_dir=tmp_path / "remux-report-one",
        )
    )
    assert first.status == "passed", first.issues
    assert out_one.is_file()
    assert first.video_fingerprint_after is not None
    assert first.video_fingerprint_after.fingerprint == first.video_fingerprint_before.fingerprint
    assert first.video_fingerprint_after.frame_count == first.video_fingerprint_before.frame_count
    assert first.video_fingerprint_before.frame_count > 0
    assert first.audio_validation is not None
    assert first.audio_validation.status == "passed"
    assert first.audio_validation.metrics.codec == "aac"
    probe_out = probe_media_file(out_one)
    assert probe_out.audio is not None and probe_out.audio.codec == "aac"
    assert probe_out.video is not None and probe_out.video.codec == "h264"
    assert first.timing.video_render.measured is False
    assert first.timing.video_render.seconds is None
    assert first.timing.remux.measured is True
    assert first.timing.post_encode_validation.measured is True
    assert first.timing.video_integrity.measured is True

    # Audio change: build a different validated master and remux the same video.
    # The original video content and the first output remain untouched.
    original_one = out_one.read_bytes()
    changed_tone = make_tone_wav(tmp_path / "changed-tone.wav", duration=2.0, frequency=700.0)
    changed_master = build_validated_master(
        AudioMasterRequest(
            input_path=changed_tone,
            profile=AudioProfile.streaming(),
            cache_dir=tmp_path / "changed-audio-cache",
            project_root=tmp_path,
            report_dir=tmp_path / "changed-master-report",
        )
    )
    assert changed_master.status == "passed"
    assert changed_master.handoff_path is not None
    out_two = tmp_path / "out-two.mp4"
    second = remux_validated_audio(
        AudioRemuxRequest(
            video_path=video,
            handoff_path=Path(changed_master.handoff_path),
            output_path=out_two,
            project_root=tmp_path,
            report_dir=tmp_path / "remux-report-two",
        )
    )
    assert second.status == "passed", second.issues
    assert second.video_fingerprint_after is not None
    assert second.video_fingerprint_after.fingerprint == first.video_fingerprint_before.fingerprint
    assert out_one.read_bytes() == original_one


def test_real_remux_rejects_video_duration_mismatch_without_output(
    tmp_path: Path,
) -> None:
    _require_ffmpeg()
    tone = make_tone_wav(tmp_path / "tone.wav", duration=2.0)
    master = build_validated_master(
        AudioMasterRequest(
            input_path=tone,
            profile=AudioProfile.streaming(),
            cache_dir=tmp_path / "audio-cache",
            project_root=tmp_path,
            report_dir=tmp_path / "master-report",
        )
    )
    assert master.handoff_path is not None
    short_video = make_synthetic_video(tmp_path / "short.mp4", duration=1.0)
    output = tmp_path / "should-not-exist.mp4"
    with pytest.raises(AudioRemuxError, match="duration"):
        remux_validated_audio(
            AudioRemuxRequest(
                video_path=short_video,
                handoff_path=Path(master.handoff_path),
                output_path=output,
                project_root=tmp_path,
                report_dir=tmp_path / "remux-report",
            )
        )
    assert not output.exists()
