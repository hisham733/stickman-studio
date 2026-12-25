"""Unit tests for Stage 5 validation rules and configurable voice overlaps."""

from __future__ import annotations

from dataclasses import replace

from stickman_studio.pipeline.audio.models import (
    AudioCue,
    AudioMetrics,
    AudioPlan,
    AudioProfile,
    AudioSilenceWindow,
    AudioTimeline,
    SilenceInterval,
    VoiceOverlapPolicy,
)
from stickman_studio.pipeline.audio.probe import (
    ProbedAudioStream,
    ProbedMedia,
    ProbedVideoStream,
)
from stickman_studio.pipeline.audio.validators import (
    validate_audio_metrics,
    validation_status,
)


def _metrics(**overrides: object) -> AudioMetrics:
    values: dict[str, object] = {
        "codec": "pcm_s16le",
        "container": "wav",
        "sample_rate": 48000,
        "channels": 2,
        "duration_seconds": 3.0,
        "start_time_seconds": 0.0,
        "integrated_lufs": -16.0,
        "loudness_range_lu": 4.0,
        "true_peak_dbtp": -2.0,
        "peak_dbfs": -2.2,
        "clipping_sample_count": 0,
        "silence_intervals": (),
        "silence_total_seconds": 0.0,
        "silence_ratio": 0.0,
        "analysis_passes": 2,
    }
    values.update(overrides)
    return AudioMetrics(**values)  # type: ignore[arg-type]


def _profile(**overrides: object) -> AudioProfile:
    values: dict[str, object] = {}
    values.update(overrides)
    return AudioProfile(**values)  # type: ignore[arg-type]


def _plan(cues: tuple[AudioCue, ...] = (), **kwargs: object) -> AudioPlan:
    return AudioPlan(
        timeline=AudioTimeline(duration_seconds=3.0, fps=30.0),
        cues=cues,
        **kwargs,  # type: ignore[arg-type]
    )


def _media(*, duration: float = 3.0, start: float = 0.0) -> ProbedMedia:
    audio = ProbedAudioStream(
        codec="aac",
        sample_rate=48000,
        channels=2,
        channel_layout="stereo",
        duration_seconds=duration,
        start_time_seconds=start,
        bit_rate=160000,
    )
    video = ProbedVideoStream(
        codec="h264",
        width=160,
        height=240,
        duration_seconds=duration,
        start_time_seconds=start,
        frame_rate=30.0,
    )
    return ProbedMedia(
        path="out.mp4",
        container="mp4",
        duration_seconds=duration,
        start_time_seconds=start,
        audio=audio,
        video=video,
    )


def test_valid_metrics_pass_profile() -> None:
    issues, cues, av = validate_audio_metrics(metrics=_metrics(), profile=_profile(), plan=_plan())
    assert validation_status(issues) == "passed"
    assert not cues
    assert av.audio_duration_seconds == 3.0


def test_measurement_failures_cover_core_delivery_rules() -> None:
    profile = _profile()
    issues, _, _ = validate_audio_metrics(
        metrics=_metrics(
            sample_rate=44100,
            channels=1,
            duration_seconds=3.2,
            integrated_lufs=-12.0,
            loudness_range_lu=15.0,
            true_peak_dbtp=-0.5,
            peak_dbfs=0.0,
            clipping_sample_count=3,
            silence_intervals=(SilenceInterval(0.5, 2.0),),
        ),
        profile=profile,
        plan=_plan(),
    )
    codes = {issue.code for issue in issues}
    assert "sample_rate_mismatch" in codes
    assert "channels_mismatch" in codes
    assert "duration_mismatch" in codes
    assert "loudness_out_of_range" in codes
    assert "loudness_range_exceeded" in codes
    assert "true_peak_exceeded" in codes
    assert "sample_peak_full_scale" in codes
    assert "clipping_detected" in codes
    assert "unexpected_silence" in codes
    assert validation_status(issues) == "failed"
    lra = next(issue for issue in issues if issue.code == "loudness_range_exceeded")
    assert lra.severity == "warning"
    strict_lra = _profile(lra_severity="error")
    issues_lra, _, _ = validate_audio_metrics(
        metrics=_metrics(loudness_range_lu=20.0), profile=strict_lra, plan=_plan()
    )
    assert validation_status(issues_lra) == "failed"


def test_allowed_silence_windows_are_exempt() -> None:
    plan = _plan(
        allowed_silence_windows=(
            AudioSilenceWindow(start_seconds=0.5, end_seconds=2.0, reason="beat"),
        )
    )
    issues, _, _ = validate_audio_metrics(
        metrics=_metrics(
            silence_intervals=(SilenceInterval(0.5, 2.0),),
            silence_total_seconds=1.5,
            silence_ratio=0.5,
        ),
        profile=_profile(),
        plan=plan,
    )
    assert "unexpected_silence" not in {issue.code for issue in issues}
    issues_partial, _, _ = validate_audio_metrics(
        metrics=_metrics(
            silence_intervals=(SilenceInterval(0.5, 2.6),),
            silence_total_seconds=2.1,
            silence_ratio=0.7,
        ),
        profile=_profile(),
        plan=plan,
    )
    assert "unexpected_silence" in {issue.code for issue in issues_partial}


def test_voice_overlap_default_is_allow_and_configurable() -> None:
    first = AudioCue(
        cue_id="voice-a",
        kind="voice",
        start_seconds=0.0,
        duration_seconds=1.0,
        scene_id="scene-a",
    )
    second = AudioCue(
        cue_id="voice-b",
        kind="voice",
        start_seconds=0.5,
        duration_seconds=1.0,
        scene_id="scene-a",
    )
    issues, cues, _ = validate_audio_metrics(
        metrics=_metrics(), profile=_profile(), plan=_plan((first, second))
    )
    assert validation_status(issues) == "passed"
    assert all("overlap" not in issue.code for issue in issues)
    assert cues[0].overlap_seconds == 0.5
    assert cues[0].overlap_with == ("voice-b",)

    warn_profile = _profile(voice_overlap_policy=VoiceOverlapPolicy(mode="warn"))
    issues_warn, _, _ = validate_audio_metrics(
        metrics=_metrics(), profile=warn_profile, plan=_plan((first, second))
    )
    assert [issue.code for issue in issues_warn] == ["voice_overlap_warning"]
    assert validation_status(issues_warn) == "passed"

    reject_plan = _plan(
        (first, second),
        scene_voice_overlap_policies={
            "scene-a": VoiceOverlapPolicy(mode="reject", max_overlap_seconds=0.25)
        },
    )
    issues_reject, _, _ = validate_audio_metrics(
        metrics=_metrics(), profile=_profile(), plan=reject_plan
    )
    assert [issue.code for issue in issues_reject] == ["voice_overlap_rejected"]
    assert validation_status(issues_reject) == "failed"

    allowed_plan = _plan(
        (first, second),
        scene_voice_overlap_policies={
            "scene-a": VoiceOverlapPolicy(
                mode="reject",
                max_overlap_seconds=0.25,
                allowed_pairs=(("voice-a", "voice-b"),),
            )
        },
    )
    issues_allowed, _, _ = validate_audio_metrics(
        metrics=_metrics(), profile=_profile(), plan=allowed_plan
    )
    assert validation_status(issues_allowed) == "passed"

    threshold_plan = _plan(
        (first, second),
        scene_voice_overlap_policies={
            "scene-a": VoiceOverlapPolicy(mode="reject", max_overlap_seconds=0.6)
        },
    )
    issues_threshold, _, _ = validate_audio_metrics(
        metrics=_metrics(), profile=_profile(), plan=threshold_plan
    )
    assert validation_status(issues_threshold) == "passed"


def test_cue_timing_anchor_and_source_duration() -> None:
    cue = AudioCue(
        cue_id="cue-1",
        kind="voice",
        path="/tmp/cue.wav",
        start_seconds=1.0,
        duration_seconds=1.0,
        anchor_frame=15,
        scene_id="scene-a",
    )
    plan = AudioPlan(
        timeline=AudioTimeline(duration_seconds=1.5, fps=30.0),
        cues=(cue,),
    )
    issues, cues, _ = validate_audio_metrics(
        metrics=_metrics(),
        profile=_profile(),
        plan=plan,
        cue_source_durations={"cue-1": 0.7},
    )
    codes = {issue.code for issue in issues}
    assert "cue_out_of_timeline" in codes
    assert "cue_anchor_mismatch" in codes
    assert "cue_source_too_short" in codes
    assert cues[0].status == "error"


def test_av_sync_detects_duration_and_start_offsets() -> None:
    issues, _, av = validate_audio_metrics(
        metrics=_metrics(duration_seconds=3.0, start_time_seconds=0.2),
        profile=_profile(),
        plan=_plan(),
        video_media=replace(
            _media(duration=3.2, start=0.0),
            audio=replace(_media(duration=3.2, start=0.0).audio, start_time_seconds=0.2),  # type: ignore[arg-type]
        ),
    )
    codes = {issue.code for issue in issues}
    assert "av_duration_mismatch" in codes
    assert "av_start_offset" in codes
    assert av.duration_delta_seconds is not None
    assert av.start_offset_seconds is not None and av.start_offset_seconds > 0.1
    assert "av_stream_start_offset" in codes


def test_codec_expectation_is_checked_for_encoded_outputs() -> None:
    issues, _, _ = validate_audio_metrics(
        metrics=_metrics(codec="pcm_s16le"),
        profile=_profile(),
        plan=_plan(),
        expected_codec="aac",
    )
    assert "codec_mismatch" in {issue.code for issue in issues}
