"""Mandatory real FFmpeg integration tests for Stage 5 audio validation."""

from __future__ import annotations

import shutil
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.audio.models import (
    AudioCue,
    AudioMasterRequest,
    AudioProfile,
    AudioValidationRequest,
    VoiceOverlapPolicy,
)
from stickman_studio.pipeline.audio.service import (
    build_validated_master,
    validate_audio,
)
from tests.fixtures.audio.audio_factory import (
    make_silence_wav,
    make_tone_wav,
    write_plan,
)


def _require_ffmpeg() -> None:
    if shutil.which("ffmpeg") is None or shutil.which("ffprobe") is None:
        pytest.fail("ffmpeg/ffprobe are required for Stage 5 integration tests")


def _validate_request(tmp_path: Path, **overrides: Any) -> AudioValidationRequest:
    wav = make_tone_wav(tmp_path / "tone.wav", duration=2.0)
    plan = write_plan(tmp_path / "plan.json", duration=2.0)
    values: dict[str, Any] = {
        "audio_path": wav,
        "plan_path": plan,
        "profile": AudioProfile.streaming(),
        "cache_dir": tmp_path / "cache",
        "project_root": tmp_path,
        "report_dir": tmp_path / "report",
    }
    values.update(overrides)
    return AudioValidationRequest(**values)


def test_real_ffmpeg_validation_pass_and_warm_cache_hit(tmp_path: Path, monkeypatch: Any) -> None:
    _require_ffmpeg()
    request = _validate_request(tmp_path)
    first = validate_audio(request)
    assert first.status == "passed", first.issues
    assert first.metrics.codec == "pcm_s16le"
    assert first.metrics.sample_rate == 48000
    assert first.metrics.channels == 2
    assert first.metrics.integrated_lufs is not None
    assert first.metrics.analysis_passes == 2
    assert first.cache_hit is False
    from stickman_studio.pipeline.audio import service as service_module

    def fail_analysis(*args: Any, **kwargs: Any) -> Any:
        raise AssertionError("warm cache hit must not run FFmpeg analysis")

    monkeypatch.setattr(service_module, "probe_media_file", fail_analysis)
    monkeypatch.setattr(service_module, "analyze_audio", fail_analysis)
    second = validate_audio(request)
    assert second.status == "passed"
    assert second.cache_hit is True
    assert "analysis" not in [stage.stage for stage in second.timing.validation.stages]


def test_real_ffmpeg_rejects_clipping_wrong_rate_channels_and_silence(
    tmp_path: Path,
) -> None:
    _require_ffmpeg()
    clipped = make_tone_wav(tmp_path / "clipped.wav", duration=1.0, clipped=True)
    clipped_report = validate_audio(_validate_request(tmp_path, audio_path=clipped, plan_path=None))
    assert clipped_report.status == "failed"
    extra = make_tone_wav(tmp_path / "mono44.wav", duration=1.0, sample_rate=44100, channels=1)
    mismatch = validate_audio(_validate_request(tmp_path, audio_path=extra, plan_path=None))
    codes = {issue.code for issue in mismatch.issues}
    assert "sample_rate_mismatch" in codes
    assert "channels_mismatch" in codes
    silence = make_silence_wav(tmp_path / "silence.wav", duration=1.0)
    silent_report = validate_audio(_validate_request(tmp_path, audio_path=silence, plan_path=None))
    assert silent_report.status == "failed"
    assert "loudness_out_of_range" in {issue.code for issue in silent_report.issues}


def test_real_ffmpeg_voice_overlap_policy_allow_warn_reject_and_allowed_pair(
    tmp_path: Path,
) -> None:
    _require_ffmpeg()
    tone = make_tone_wav(tmp_path / "tone.wav", duration=2.0)
    cue_a = AudioCue(
        cue_id="voice-a",
        kind="voice",
        path=str(tone),
        start_seconds=0.0,
        duration_seconds=1.0,
        scene_id="scene-a",
    )
    cue_b = AudioCue(
        cue_id="voice-b",
        kind="voice",
        path=str(tone),
        start_seconds=0.5,
        duration_seconds=1.0,
        scene_id="scene-a",
    )
    allow_plan = write_plan(tmp_path / "allow.json", duration=2.0, cues=(cue_a, cue_b))
    allow_report = validate_audio(_validate_request(tmp_path, plan_path=allow_plan))
    assert allow_report.status == "passed", allow_report.issues
    assert allow_report.cue_results[0].overlap_seconds == 0.5
    assert all("overlap" not in issue.code for issue in allow_report.issues)

    reject_plan = write_plan(
        tmp_path / "reject.json",
        duration=2.0,
        cues=(cue_a, cue_b),
        scene_policies={"scene-a": VoiceOverlapPolicy(mode="reject")},
    )
    reject_report = validate_audio(_validate_request(tmp_path, plan_path=reject_plan))
    assert reject_report.status == "failed"
    assert "voice_overlap_rejected" in {issue.code for issue in reject_report.issues}

    allowed_plan = write_plan(
        tmp_path / "allowed.json",
        duration=2.0,
        cues=(cue_a, cue_b),
        scene_policies={
            "scene-a": VoiceOverlapPolicy(mode="reject", allowed_pairs=(("voice-a", "voice-b"),))
        },
    )
    allowed_report = validate_audio(_validate_request(tmp_path, plan_path=allowed_plan))
    assert allowed_report.status == "passed", allowed_report.issues

    warn_plan = write_plan(
        tmp_path / "warn.json",
        duration=2.0,
        cues=(cue_a, cue_b),
        scene_policies={"scene-a": VoiceOverlapPolicy(mode="warn")},
    )
    warn_report = validate_audio(_validate_request(tmp_path, plan_path=warn_plan))
    assert "voice_overlap_warning" in {issue.code for issue in warn_report.issues}
    assert warn_report.status == "passed"


def test_real_ffmpeg_master_encodes_and_validates_aac_then_reuses(
    tmp_path: Path, monkeypatch: Any
) -> None:
    _require_ffmpeg()
    tone = make_tone_wav(tmp_path / "tone.wav", duration=2.0)
    request = AudioMasterRequest(
        input_path=tone,
        profile=AudioProfile.streaming(),
        cache_dir=tmp_path / "cache",
        project_root=tmp_path,
        report_dir=tmp_path / "report",
    )
    first = build_validated_master(request)
    assert first.status == "passed", first.wav_validation.issues
    assert first.wav_validation.ok
    assert first.aac_validation is not None
    assert first.aac_validation.status == "passed"
    assert first.aac_validation.metrics.codec == "aac"
    assert first.aac_validation.metrics.sample_rate == 48000
    assert first.aac_validation.metrics.channels == 2
    assert first.timing.post_encode_validation.measured is True
    assert first.timing.master_generation.measured is True
    from stickman_studio.pipeline.audio import service as service_module

    def fail_processing(*args: Any, **kwargs: Any) -> Any:
        raise AssertionError("warm master cache hit must not process audio")

    monkeypatch.setattr(service_module, "normalize_to_wav", fail_processing)
    monkeypatch.setattr(service_module, "encode_aac", fail_processing)
    second = build_validated_master(request)
    assert second.status == "passed"
    assert second.cache_hit is True
    assert second.aac_validation is not None
    assert second.aac_validation.metrics.codec == "aac"
    assert second.wav_sha256 == first.wav_sha256
    assert second.aac_sha256 == first.aac_sha256
