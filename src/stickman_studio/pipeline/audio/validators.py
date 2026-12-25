"""Pure validation rules for Stage 5 audio metrics, cues, and A/V sync."""

from __future__ import annotations

from .models import (
    AudioCue,
    AudioIssue,
    AudioMetrics,
    AudioPlan,
    AudioProfile,
    AVSyncMetrics,
    CueValidationResult,
    SilenceInterval,
    ValidationStatus,
    VoiceOverlapPolicy,
)
from .plans import cue_anchor_seconds, policy_to_label, resolve_overlap_policy
from .probe import ProbedMedia


def validation_status(issues: tuple[AudioIssue, ...] | list[AudioIssue]) -> ValidationStatus:
    return "failed" if any(issue.severity == "error" for issue in issues) else "passed"


def _subtract_windows(
    interval: SilenceInterval,
    allowed: tuple[tuple[float, float], ...],
) -> list[SilenceInterval]:
    remaining = [(interval.start_seconds, interval.end_seconds)]
    for window_start, window_end in allowed:
        next_remaining: list[tuple[float, float]] = []
        for start, end in remaining:
            if window_end <= start or window_start >= end:
                next_remaining.append((start, end))
                continue
            if window_start > start:
                next_remaining.append((start, window_start))
            if window_end < end:
                next_remaining.append((window_end, end))
        remaining = next_remaining
    return [
        SilenceInterval(start_seconds=start, end_seconds=end)
        for start, end in remaining
        if end > start
    ]


def _pair_policy(
    plan: AudioPlan | None,
    profile: AudioProfile,
    first: AudioCue,
    second: AudioCue,
) -> VoiceOverlapPolicy:
    policies = [
        resolve_overlap_policy(plan, profile, first),
        resolve_overlap_policy(plan, profile, second),
    ]
    rank = {"allow": 0, "warn": 1, "reject": 2}
    selected = max(policies, key=lambda policy: rank[policy.mode])
    allowed_pairs = tuple(
        sorted({*selected.allowed_pairs, *(p for pol in policies for p in pol.allowed_pairs)})
    )
    return VoiceOverlapPolicy(
        mode=selected.mode,
        max_overlap_seconds=max(policy.max_overlap_seconds for policy in policies),
        allowed_pairs=allowed_pairs,
    )


def validate_audio_metrics(
    *,
    metrics: AudioMetrics,
    profile: AudioProfile,
    plan: AudioPlan | None,
    probed: ProbedMedia | None = None,
    video_media: ProbedMedia | None = None,
    require_video_audio: bool = False,
    cue_source_durations: dict[str, float | None] | None = None,
    expected_codec: str | None = None,
) -> tuple[list[AudioIssue], list[CueValidationResult], AVSyncMetrics]:
    issues: list[AudioIssue] = []
    cue_results: list[CueValidationResult] = []
    durations = cue_source_durations or {}

    if metrics.codec is None:
        issues.append(
            AudioIssue(
                severity="error",
                code="audio_stream_missing",
                field="stream",
                message="no audio stream was found",
            )
        )
        return issues, cue_results, AVSyncMetrics()

    if expected_codec is not None and metrics.codec != expected_codec:
        issues.append(
            AudioIssue(
                severity="error",
                code="codec_mismatch",
                field="codec",
                message=f"expected {expected_codec}, got {metrics.codec}",
                actual=metrics.codec,
                expected=expected_codec,
            )
        )
    if metrics.sample_rate != profile.sample_rate:
        issues.append(
            AudioIssue(
                severity="error",
                code="sample_rate_mismatch",
                field="sample_rate",
                message=f"expected {profile.sample_rate} Hz, got {metrics.sample_rate}",
                actual=metrics.sample_rate,
                expected=profile.sample_rate,
            )
        )
    if metrics.channels != profile.channels:
        issues.append(
            AudioIssue(
                severity="error",
                code="channels_mismatch",
                field="channels",
                message=f"expected {profile.channels} channels, got {metrics.channels}",
                actual=metrics.channels,
                expected=profile.channels,
            )
        )

    expected_duration = plan.timeline.duration_seconds if plan is not None else None
    if plan is not None and plan.timeline.frame_count is not None:
        frame_duration = plan.timeline.frame_count / plan.timeline.fps
        if abs(frame_duration - plan.timeline.duration_seconds) > profile.cue_timing_tolerance:
            issues.append(
                AudioIssue(
                    severity="error",
                    code="timeline_inconsistent",
                    field="plan.timeline",
                    message=(
                        "frame_count/fps differs from timeline duration "
                        f"({frame_duration:.6f} vs {plan.timeline.duration_seconds:.6f})"
                    ),
                    actual=frame_duration,
                    expected=plan.timeline.duration_seconds,
                )
            )
    if expected_duration is not None and metrics.duration_seconds is not None:
        delta = abs(metrics.duration_seconds - expected_duration)
        if delta > profile.duration_tolerance:
            issues.append(
                AudioIssue(
                    severity="error",
                    code="duration_mismatch",
                    field="duration_seconds",
                    message=(
                        f"audio duration {metrics.duration_seconds:.6f}s differs from "
                        f"timeline {expected_duration:.6f}s by {delta:.6f}s "
                        f"(tolerance {profile.duration_tolerance:.6f}s)"
                    ),
                    actual=metrics.duration_seconds,
                    expected=expected_duration,
                )
            )
    elif metrics.duration_seconds is None:
        issues.append(
            AudioIssue(
                severity="error",
                code="duration_unavailable",
                field="duration_seconds",
                message="audio duration could not be determined",
            )
        )

    if metrics.clipping_sample_count is None:
        issues.append(
            AudioIssue(
                severity="error",
                code="clipping_analysis_unavailable",
                field="clipping",
                message="clipping sample count was not measured",
            )
        )
    elif metrics.clipping_sample_count > 0:
        issues.append(
            AudioIssue(
                severity="error",
                code="clipping_detected",
                field="clipping",
                message=(
                    f"{metrics.clipping_sample_count} samples at/above "
                    f"{profile.clipping_threshold_dbfs:g} dBFS"
                ),
                actual=metrics.clipping_sample_count,
                expected=0,
            )
        )

    if metrics.peak_dbfs is not None and metrics.peak_dbfs >= 0.0:
        issues.append(
            AudioIssue(
                severity="error",
                code="sample_peak_full_scale",
                field="peak_dbfs",
                message=f"decoded sample peak reached {metrics.peak_dbfs:.3f} dBFS",
                actual=metrics.peak_dbfs,
                expected="< 0 dBFS",
            )
        )

    duration = metrics.duration_seconds
    if metrics.integrated_lufs is None:
        code = (
            "loudness_measurement_unavailable"
            if duration is not None and duration < profile.min_loudness_measurement_seconds
            else "loudness_unavailable"
        )
        issues.append(
            AudioIssue(
                severity="error",
                code=code,
                field="integrated_lufs",
                message="EBU R128 integrated loudness could not be measured",
                actual=metrics.integrated_lufs,
                expected=profile.loudness_target_lufs,
            )
        )
    else:
        delta_lu = abs(metrics.integrated_lufs - profile.loudness_target_lufs)
        if delta_lu > profile.loudness_tolerance_lu:
            issues.append(
                AudioIssue(
                    severity="error",
                    code="loudness_out_of_range",
                    field="integrated_lufs",
                    message=(
                        f"integrated loudness {metrics.integrated_lufs:.2f} LUFS outside "
                        f"{profile.loudness_target_lufs:.2f} ± "
                        f"{profile.loudness_tolerance_lu:.2f} LU"
                    ),
                    actual=metrics.integrated_lufs,
                    expected=profile.loudness_target_lufs,
                )
            )
    if metrics.loudness_range_lu is not None and metrics.loudness_range_lu > profile.lra_max_lu:
        issues.append(
            AudioIssue(
                severity=profile.lra_severity,
                code="loudness_range_exceeded",
                field="loudness_range_lu",
                message=(
                    f"loudness range {metrics.loudness_range_lu:.2f} LU exceeds "
                    f"{profile.lra_max_lu:.2f} LU"
                ),
                actual=metrics.loudness_range_lu,
                expected=profile.lra_max_lu,
            )
        )
    if metrics.true_peak_dbtp is None:
        issues.append(
            AudioIssue(
                severity="error",
                code="true_peak_unavailable",
                field="true_peak_dbtp",
                message="true peak could not be measured",
            )
        )
    elif metrics.true_peak_dbtp > profile.true_peak_max_dbtp:
        issues.append(
            AudioIssue(
                severity="error",
                code="true_peak_exceeded",
                field="true_peak_dbtp",
                message=(
                    f"true peak {metrics.true_peak_dbtp:.3f} dBTP exceeds "
                    f"{profile.true_peak_max_dbtp:.3f} dBTP"
                ),
                actual=metrics.true_peak_dbtp,
                expected=profile.true_peak_max_dbtp,
            )
        )

    allowed_windows = tuple(
        (window.start_seconds, window.end_seconds)
        for window in (plan.allowed_silence_windows if plan is not None else ())
    )
    unexpected: list[SilenceInterval] = []
    for interval in metrics.silence_intervals:
        for residual in _subtract_windows(interval, allowed_windows):
            if residual.duration_seconds >= profile.silence_min_duration_seconds - 1e-6:
                unexpected.append(residual)
    if unexpected:
        issues.append(
            AudioIssue(
                severity="error",
                code="unexpected_silence",
                field="silence",
                message=(
                    f"{len(unexpected)} unexpected silence interval(s) at/above "
                    f"{profile.silence_min_duration_seconds:g}s"
                ),
                actual=[interval.to_dict() for interval in unexpected],
                expected="no unexpected silent intervals",
            )
        )

    if plan is not None:
        cue_issues, cue_results = _validate_cues(
            plan=plan,
            profile=profile,
            cue_source_durations=durations,
        )
        issues.extend(cue_issues)

    av_sync = _validate_av_sync(
        metrics=metrics,
        profile=profile,
        plan=plan,
        probed=probed,
        video_media=video_media,
        require_video_audio=require_video_audio,
        issues=issues,
    )
    return issues, cue_results, av_sync


def _validate_cues(
    *,
    plan: AudioPlan,
    profile: AudioProfile,
    cue_source_durations: dict[str, float | None],
) -> tuple[list[AudioIssue], list[CueValidationResult]]:
    issues: list[AudioIssue] = []
    timeline_duration = plan.timeline.duration_seconds
    tolerance = profile.cue_timing_tolerance
    results: dict[str, CueValidationResult] = {}
    for cue in plan.cues:
        status = "ok"
        if cue.end_seconds > timeline_duration + tolerance:
            issues.append(
                AudioIssue(
                    severity="error",
                    code="cue_out_of_timeline",
                    field="cue.end_seconds",
                    message=(
                        f"cue {cue.cue_id} ends at {cue.end_seconds:.6f}s beyond "
                        f"timeline {timeline_duration:.6f}s"
                    ),
                    actual=cue.end_seconds,
                    expected=timeline_duration,
                    cue_id=cue.cue_id,
                    scene_id=cue.scene_id,
                )
            )
            status = "error"
        if cue.anchor_frame is not None:
            expected_start = cue_anchor_seconds(cue, plan.timeline.fps)
            if abs(expected_start - cue.start_seconds) > tolerance:
                issues.append(
                    AudioIssue(
                        severity="error",
                        code="cue_anchor_mismatch",
                        field="cue.anchor_frame",
                        message=(
                            f"cue {cue.cue_id} anchor frame maps to "
                            f"{expected_start:.6f}s but start_seconds is "
                            f"{cue.start_seconds:.6f}s"
                        ),
                        actual=expected_start,
                        expected=cue.start_seconds,
                        cue_id=cue.cue_id,
                        scene_id=cue.scene_id,
                    )
                )
                status = "error"
        source_duration = cue_source_durations.get(cue.cue_id)
        if cue.path is not None and source_duration is not None:
            if source_duration + tolerance < cue.duration_seconds:
                issues.append(
                    AudioIssue(
                        severity="error",
                        code="cue_source_too_short",
                        field="cue.duration_seconds",
                        message=(
                            f"cue {cue.cue_id} source is {source_duration:.6f}s but cue "
                            f"duration is {cue.duration_seconds:.6f}s"
                        ),
                        actual=source_duration,
                        expected=cue.duration_seconds,
                        cue_id=cue.cue_id,
                        scene_id=cue.scene_id,
                    )
                )
                status = "error"
        results[cue.cue_id] = CueValidationResult(
            cue_id=cue.cue_id,
            kind=cue.kind,
            scene_id=cue.scene_id,
            start_seconds=cue.start_seconds,
            duration_seconds=cue.duration_seconds,
            end_seconds=cue.end_seconds,
            source_duration_seconds=source_duration,
            status=status,
        )

    voice_cues = [cue for cue in plan.cues if cue.kind == "voice"]
    for index, first in enumerate(voice_cues):
        for second in voice_cues[index + 1 :]:
            overlap = min(first.end_seconds, second.end_seconds) - max(
                first.start_seconds, second.start_seconds
            )
            if overlap <= 1e-9:
                continue
            policy = _pair_policy(plan, profile, first, second)
            allowed_pair = policy.allows_pair(first.cue_id, second.cue_id)
            within_threshold = overlap <= policy.max_overlap_seconds + 1e-9
            action = policy.mode
            if allowed_pair or within_threshold:
                action = "allow"
            elif policy.mode == "allow":
                action = "allow"
            if action == "warn":
                issues.append(
                    AudioIssue(
                        severity="warning",
                        code="voice_overlap_warning",
                        field="cues",
                        message=(
                            f"voice cues {first.cue_id} and {second.cue_id} overlap by "
                            f"{overlap:.6f}s under policy {policy_to_label(policy)}"
                        ),
                        actual=overlap,
                        expected=policy.max_overlap_seconds,
                        cue_id=first.cue_id,
                        scene_id=first.scene_id,
                    )
                )
            elif action == "reject":
                issues.append(
                    AudioIssue(
                        severity="error",
                        code="voice_overlap_rejected",
                        field="cues",
                        message=(
                            f"voice cues {first.cue_id} and {second.cue_id} overlap by "
                            f"{overlap:.6f}s under policy {policy_to_label(policy)}"
                        ),
                        actual=overlap,
                        expected=policy.max_overlap_seconds,
                        cue_id=first.cue_id,
                        scene_id=first.scene_id,
                    )
                )
            for cue, other in ((first, second), (second, first)):
                current = results[cue.cue_id]
                overlap_with = tuple(sorted({*current.overlap_with, other.cue_id}))
                new_status = current.status
                if action == "warn" and new_status == "ok":
                    new_status = "warning"
                if action == "reject":
                    new_status = "error"
                results[cue.cue_id] = CueValidationResult(
                    cue_id=current.cue_id,
                    kind=current.kind,
                    scene_id=current.scene_id,
                    start_seconds=current.start_seconds,
                    duration_seconds=current.duration_seconds,
                    end_seconds=current.end_seconds,
                    overlap_policy=policy_to_label(policy),
                    overlap_seconds=max(current.overlap_seconds, overlap),
                    overlap_with=overlap_with,
                    source_duration_seconds=current.source_duration_seconds,
                    status=new_status,
                )
    return issues, [results[cue.cue_id] for cue in plan.cues]


def _validate_av_sync(
    *,
    metrics: AudioMetrics,
    profile: AudioProfile,
    plan: AudioPlan | None,
    probed: ProbedMedia | None,
    video_media: ProbedMedia | None,
    require_video_audio: bool,
    issues: list[AudioIssue],
) -> AVSyncMetrics:
    audio_duration = metrics.duration_seconds
    video_duration = video_media.duration_seconds if video_media is not None else None
    duration_delta: float | None = None
    if video_duration is not None and audio_duration is not None:
        duration_delta = abs(audio_duration - video_duration)
        if duration_delta > profile.duration_tolerance:
            issues.append(
                AudioIssue(
                    severity="error",
                    code="av_duration_mismatch",
                    field="video.duration_seconds",
                    message=(
                        f"audio duration {audio_duration:.6f}s differs from video "
                        f"{video_duration:.6f}s by {duration_delta:.6f}s"
                    ),
                    actual=duration_delta,
                    expected=profile.duration_tolerance,
                )
            )
    if video_media is not None and video_media.audio is None and require_video_audio:
        issues.append(
            AudioIssue(
                severity="error",
                code="video_audio_stream_missing",
                field="video.audio",
                message="final video has no audio stream to validate",
            )
        )
    audio_start = metrics.start_time_seconds
    video_start = (
        video_media.video.start_time_seconds
        if video_media is not None and video_media.video is not None
        else (video_media.start_time_seconds if video_media is not None else None)
    )
    if audio_start is None:
        audio_start = 0.0
    if video_start is None:
        video_start = 0.0
    start_offset = abs(audio_start - video_start)
    if video_media is not None and start_offset > profile.av_start_tolerance:
        issues.append(
            AudioIssue(
                severity="error",
                code="av_start_offset",
                field="start_time",
                message=(
                    f"audio starts at {audio_start:.6f}s vs video {video_start:.6f}s "
                    f"(offset {start_offset:.6f}s)"
                ),
                actual=start_offset,
                expected=profile.av_start_tolerance,
            )
        )
    if video_media is not None and video_media.audio is not None:
        audio_stream_start = video_media.audio.start_time_seconds
        if audio_stream_start is not None:
            offset = abs(audio_stream_start - video_start)
            if offset > profile.av_start_tolerance:
                issues.append(
                    AudioIssue(
                        severity="error",
                        code="av_stream_start_offset",
                        field="video.audio.start_time",
                        message=(
                            f"video audio stream starts at {audio_stream_start:.6f}s "
                            f"vs video start {video_start:.6f}s"
                        ),
                        actual=offset,
                        expected=profile.av_start_tolerance,
                    )
                )
    return AVSyncMetrics(
        audio_duration_seconds=audio_duration,
        video_duration_seconds=video_duration,
        duration_delta_seconds=duration_delta,
        audio_start_time_seconds=audio_start,
        video_start_time_seconds=video_start,
        start_offset_seconds=start_offset if video_media is not None else None,
        video_has_audio=(video_media.audio is not None if video_media is not None else None),
    )
