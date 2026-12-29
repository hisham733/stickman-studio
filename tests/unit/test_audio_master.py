"""Unit tests for explicit master generation, post-encode AAC validation, and reuse."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from stickman_studio.pipeline.audio.handoff import load_handoff, validate_handoff
from stickman_studio.pipeline.audio.models import (
    AudioCue,
    AudioMasterRequest,
    AudioProfile,
    AudioSilenceWindow,
)
from stickman_studio.pipeline.audio.service import (
    build_validated_master,
)
from tests.fixtures.audio.audio_factory import make_tone_wav, write_plan


def test_master_builds_wav_and_encodes_validates_aac_with_separate_timing(
    tmp_path: Path,
) -> None:
    wav = make_tone_wav(tmp_path / "tone.wav", duration=3.0)
    request = AudioMasterRequest(
        input_path=wav,
        profile=AudioProfile.streaming(),
        cache_dir=tmp_path / "cache",
        project_root=tmp_path,
        report_dir=tmp_path / "report",
    )
    report = build_validated_master(request)
    assert report.status == "passed", report.wav_validation.issues
    assert report.wav_validation.status == "passed"
    assert report.wav_validation.component == "wav_master"
    assert report.wav_validation.metrics.codec == "pcm_s16le"
    assert report.aac_validation is not None
    assert report.aac_validation.status == "passed"
    assert report.aac_validation.component == "aac_delivery"
    assert report.aac_validation.metrics.codec == "aac"
    assert report.aac_validation.metrics.duration_seconds is not None
    assert Path(report.wav_path).is_file()
    assert report.aac_path is not None and Path(report.aac_path).is_file()
    assert report.timing.master_generation.measured is True
    assert report.timing.master_generation.seconds is not None
    assert report.timing.mixing.measured is False
    assert report.timing.post_encode_validation.measured is True
    assert report.timing.post_encode_validation.seconds is not None
    assert report.timing.video_render.measured is False
    assert report.timing.video_render.seconds is None
    generation_stages = [stage.stage for stage in report.timing.master_generation.stages]
    assert "normalize_wav" in generation_stages
    assert "encode_aac" in generation_stages
    assert report.handoff_path is not None
    handoff = load_handoff(Path(report.handoff_path))
    assert handoff.status == "passed"
    assert handoff.wav_validation_status == "passed"
    assert handoff.aac_validation_status == "passed"
    validation = validate_handoff(handoff)
    assert validation.status == "passed", validation.issues
    result_payload = report.to_dict()
    assert result_payload["timing"]["video_render"]["measured"] is False


def test_warm_master_cache_hit_skips_normalize_and_encode(tmp_path: Path, monkeypatch: Any) -> None:
    wav = make_tone_wav(tmp_path / "tone.wav", duration=3.0)
    request = AudioMasterRequest(
        input_path=wav,
        profile=AudioProfile.streaming(),
        cache_dir=tmp_path / "cache",
        project_root=tmp_path,
        report_dir=tmp_path / "report",
    )
    first = build_validated_master(request)
    assert first.status == "passed"
    assert first.cache_hit is False
    from stickman_studio.pipeline.audio import service as service_module

    def fail(*args: Any, **kwargs: Any) -> Any:
        raise AssertionError("warm master cache hit must not normalize or encode")

    monkeypatch.setattr(service_module, "normalize_to_wav", fail)
    monkeypatch.setattr(service_module, "encode_aac", fail)
    second = build_validated_master(request)
    assert second.status == "passed"
    assert second.cache_hit is True
    assert second.wav_path == first.wav_path
    assert second.aac_path == first.aac_path
    assert second.wav_sha256 == first.wav_sha256
    assert second.aac_sha256 == first.aac_sha256
    assert second.timing.master_generation.measured is False
    assert second.timing.master_generation.seconds is None
    assert second.timing.video_render.measured is False


def test_plan_cue_mix_generates_explicit_mix_timing(tmp_path: Path) -> None:
    cue_a = make_tone_wav(tmp_path / "cue-a.wav", duration=1.0, frequency=440.0)
    cue_b = make_tone_wav(tmp_path / "cue-b.wav", duration=1.0, frequency=880.0)
    plan = write_plan(
        tmp_path / "plan.json",
        duration=3.0,
        cues=(
            AudioCue(
                cue_id="voice-a",
                kind="voice",
                path=str(cue_a),
                start_seconds=0.0,
                duration_seconds=1.0,
            ),
            AudioCue(
                cue_id="voice-b",
                kind="voice",
                path=str(cue_b),
                start_seconds=1.5,
                duration_seconds=1.0,
            ),
        ),
        allowed_silence=(
            AudioSilenceWindow(start_seconds=1.0, end_seconds=1.5),
            AudioSilenceWindow(start_seconds=2.5, end_seconds=3.0),
        ),
    )
    request = AudioMasterRequest(
        plan_path=plan,
        profile=AudioProfile.streaming(),
        cache_dir=tmp_path / "cache",
        project_root=tmp_path,
        report_dir=tmp_path / "report",
    )
    report = build_validated_master(request)
    assert report.status == "passed", report.wav_validation.issues
    assert report.timing.mixing.measured is True
    assert report.timing.mixing.seconds is not None
    assert [stage.stage for stage in report.timing.mixing.stages] == ["mix_cues"]
    assert report.wav_validation.metrics.duration_seconds is not None
    assert abs((report.wav_validation.metrics.duration_seconds or 0.0) - 3.0) < 0.05
    assert report.handoff_path is not None
    handoff = load_handoff(Path(report.handoff_path))
    assert [window.to_dict() for window in handoff.allowed_silence_windows] == [
        {"start_seconds": 1.0, "end_seconds": 1.5, "reason": None},
        {"start_seconds": 2.5, "end_seconds": 3.0, "reason": None},
    ]


def test_master_cache_key_changes_when_audio_content_changes(tmp_path: Path) -> None:
    first_wav = make_tone_wav(tmp_path / "tone.wav", duration=3.0)
    request = AudioMasterRequest(
        input_path=first_wav,
        profile=AudioProfile.streaming(),
        cache_dir=tmp_path / "cache",
        project_root=tmp_path,
        report_dir=tmp_path / "report",
    )
    first = build_validated_master(request)
    assert first.status == "passed"
    make_tone_wav(first_wav, duration=3.0, frequency=600.0)
    second = build_validated_master(request)
    assert second.status == "passed"
    assert second.cache_hit is False
    assert second.master_key != first.master_key
