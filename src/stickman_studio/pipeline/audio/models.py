"""Models for Stage 5 audio validation, validated masters, and remuxing."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

AUDIO_SCHEMA_VERSION = "1.0"
AUDIO_MASTER_VERSION = "1"
AUDIO_CACHE_NAMESPACE = "stickman-audio-v1"

AudioKind = Literal["voice", "music", "sfx"]
OverlapMode = Literal["allow", "warn", "reject"]
ValidationStatus = Literal["passed", "failed"]
Severity = Literal["error", "warning"]
ComponentKind = Literal["validate_input", "wav_master", "aac_delivery", "remux_output"]


def _utc_now() -> str:
    from datetime import UTC, datetime

    return datetime.now(UTC).isoformat(timespec="milliseconds")


@dataclass(frozen=True)
class AudioToolConfig:
    ffmpeg_binary: str = "ffmpeg"
    ffprobe_binary: str = "ffprobe"
    timeout_seconds: float = 180.0

    def __post_init__(self) -> None:
        if not self.ffmpeg_binary.strip() or not self.ffprobe_binary.strip():
            raise ValueError("ffmpeg and ffprobe binary names must not be empty")
        if self.timeout_seconds <= 0:
            raise ValueError("timeout_seconds must be > 0")


@dataclass(frozen=True)
class VoiceOverlapPolicy:
    mode: OverlapMode = "allow"
    max_overlap_seconds: float = 0.0
    allowed_pairs: tuple[tuple[str, str], ...] = ()

    def __post_init__(self) -> None:
        if self.mode not in ("allow", "warn", "reject"):
            raise ValueError(f"invalid overlap mode: {self.mode!r}")
        if self.max_overlap_seconds < 0:
            raise ValueError("max_overlap_seconds must be >= 0")
        normalized = tuple(
            sorted(
                (str(a), str(b)) if str(a) <= str(b) else (str(b), str(a))
                for a, b in self.allowed_pairs
            )
        )
        object.__setattr__(self, "allowed_pairs", normalized)

    def allows_pair(self, first: str, second: str) -> bool:
        pair = (first, second) if first <= second else (second, first)
        return pair in self.allowed_pairs

    def to_dict(self) -> dict[str, Any]:
        return {
            "mode": self.mode,
            "max_overlap_seconds": self.max_overlap_seconds,
            "allowed_pairs": [list(pair) for pair in self.allowed_pairs],
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> VoiceOverlapPolicy:
        raw_pairs = data.get("allowed_pairs", [])
        pairs: list[tuple[str, str]] = []
        if not isinstance(raw_pairs, list):
            raise ValueError("allowed_pairs must be a list")
        for item in raw_pairs:
            if not isinstance(item, (list, tuple)) or len(item) != 2:
                raise ValueError("each allowed_pairs entry must contain two cue ids")
            pairs.append((str(item[0]), str(item[1])))
        return cls(
            mode=data.get("mode", "allow"),
            max_overlap_seconds=float(data.get("max_overlap_seconds", 0.0)),
            allowed_pairs=tuple(pairs),
        )


@dataclass(frozen=True)
class AudioProfile:
    name: str = "streaming"
    sample_rate: int = 48000
    channels: int = 2
    fps: float = 30.0
    duration_tolerance_seconds: float | None = None
    av_start_tolerance_seconds: float | None = None
    cue_timing_tolerance_seconds: float | None = None
    loudness_target_lufs: float = -16.0
    loudness_tolerance_lu: float = 1.0
    lra_max_lu: float = 12.0
    lra_severity: Severity = "warning"
    true_peak_max_dbtp: float = -1.0
    clipping_threshold_dbfs: float = -0.1
    silence_threshold_db: float = -50.0
    silence_min_duration_seconds: float = 0.5
    min_loudness_measurement_seconds: float = 0.4
    voice_overlap_policy: VoiceOverlapPolicy = field(default_factory=VoiceOverlapPolicy)
    delivery_codec: str = "aac"
    delivery_aac_bitrate: str = "160k"
    delivery_container: str = "m4a"
    encode_headroom_db: float = 0.5
    master_wav_codec: str = "pcm_s16le"

    def __post_init__(self) -> None:
        if not self.name.strip():
            raise ValueError("profile name must not be empty")
        if self.sample_rate < 8000 or self.sample_rate > 192000:
            raise ValueError("sample_rate must be between 8000 and 192000")
        if self.channels < 1 or self.channels > 8:
            raise ValueError("channels must be between 1 and 8")
        if self.fps <= 0:
            raise ValueError("fps must be > 0")
        for name in (
            "duration_tolerance_seconds",
            "av_start_tolerance_seconds",
            "cue_timing_tolerance_seconds",
        ):
            value = getattr(self, name)
            if value is not None and value < 0:
                raise ValueError(f"{name} must be >= 0")
        if self.loudness_tolerance_lu < 0 or self.lra_max_lu < 0:
            raise ValueError("loudness tolerances must be >= 0")
        if self.silence_min_duration_seconds <= 0:
            raise ValueError("silence_min_duration_seconds must be > 0")
        if self.min_loudness_measurement_seconds <= 0:
            raise ValueError("min_loudness_measurement_seconds must be > 0")
        if self.encode_headroom_db < 0:
            raise ValueError("encode_headroom_db must be >= 0")
        if self.delivery_codec not in ("aac", "none"):
            raise ValueError("delivery_codec must be 'aac' or 'none'")

    @property
    def duration_tolerance(self) -> float:
        if self.duration_tolerance_seconds is not None:
            return self.duration_tolerance_seconds
        return 1.0 / self.fps

    @property
    def av_start_tolerance(self) -> float:
        if self.av_start_tolerance_seconds is not None:
            return self.av_start_tolerance_seconds
        return 1.0 / self.fps

    @property
    def cue_timing_tolerance(self) -> float:
        if self.cue_timing_tolerance_seconds is not None:
            return self.cue_timing_tolerance_seconds
        return 1.0 / self.fps

    @classmethod
    def streaming(cls) -> AudioProfile:
        return cls(
            name="streaming",
            loudness_target_lufs=-16.0,
            loudness_tolerance_lu=1.0,
            true_peak_max_dbtp=-1.0,
        )

    @classmethod
    def broadcast(cls) -> AudioProfile:
        return cls(
            name="broadcast",
            loudness_target_lufs=-23.0,
            loudness_tolerance_lu=0.5,
            true_peak_max_dbtp=-1.0,
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "sample_rate": self.sample_rate,
            "channels": self.channels,
            "fps": self.fps,
            "duration_tolerance_seconds": self.duration_tolerance_seconds,
            "av_start_tolerance_seconds": self.av_start_tolerance_seconds,
            "cue_timing_tolerance_seconds": self.cue_timing_tolerance_seconds,
            "loudness_target_lufs": self.loudness_target_lufs,
            "loudness_tolerance_lu": self.loudness_tolerance_lu,
            "lra_max_lu": self.lra_max_lu,
            "lra_severity": self.lra_severity,
            "true_peak_max_dbtp": self.true_peak_max_dbtp,
            "clipping_threshold_dbfs": self.clipping_threshold_dbfs,
            "silence_threshold_db": self.silence_threshold_db,
            "silence_min_duration_seconds": self.silence_min_duration_seconds,
            "min_loudness_measurement_seconds": self.min_loudness_measurement_seconds,
            "voice_overlap_policy": self.voice_overlap_policy.to_dict(),
            "delivery_codec": self.delivery_codec,
            "delivery_aac_bitrate": self.delivery_aac_bitrate,
            "delivery_container": self.delivery_container,
            "encode_headroom_db": self.encode_headroom_db,
            "master_wav_codec": self.master_wav_codec,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> AudioProfile:
        overlap = data.get("voice_overlap_policy", {})
        return cls(
            name=str(data.get("name", "streaming")),
            sample_rate=int(data.get("sample_rate", 48000)),
            channels=int(data.get("channels", 2)),
            fps=float(data.get("fps", 30.0)),
            duration_tolerance_seconds=(
                float(data["duration_tolerance_seconds"])
                if data.get("duration_tolerance_seconds") is not None
                else None
            ),
            av_start_tolerance_seconds=(
                float(data["av_start_tolerance_seconds"])
                if data.get("av_start_tolerance_seconds") is not None
                else None
            ),
            cue_timing_tolerance_seconds=(
                float(data["cue_timing_tolerance_seconds"])
                if data.get("cue_timing_tolerance_seconds") is not None
                else None
            ),
            loudness_target_lufs=float(data.get("loudness_target_lufs", -16.0)),
            loudness_tolerance_lu=float(data.get("loudness_tolerance_lu", 1.0)),
            lra_max_lu=float(data.get("lra_max_lu", 12.0)),
            lra_severity=data.get("lra_severity", "warning"),
            true_peak_max_dbtp=float(data.get("true_peak_max_dbtp", -1.0)),
            clipping_threshold_dbfs=float(data.get("clipping_threshold_dbfs", -0.1)),
            silence_threshold_db=float(data.get("silence_threshold_db", -50.0)),
            silence_min_duration_seconds=float(data.get("silence_min_duration_seconds", 0.5)),
            min_loudness_measurement_seconds=float(
                data.get("min_loudness_measurement_seconds", 0.4)
            ),
            voice_overlap_policy=VoiceOverlapPolicy.from_dict(overlap)
            if isinstance(overlap, dict)
            else VoiceOverlapPolicy(),
            delivery_codec=str(data.get("delivery_codec", "aac")),
            delivery_aac_bitrate=str(data.get("delivery_aac_bitrate", "160k")),
            delivery_container=str(data.get("delivery_container", "m4a")),
            encode_headroom_db=float(data.get("encode_headroom_db", 0.5)),
            master_wav_codec=str(data.get("master_wav_codec", "pcm_s16le")),
        )


@dataclass(frozen=True)
class AudioSilenceWindow:
    start_seconds: float
    end_seconds: float
    reason: str | None = None

    def __post_init__(self) -> None:
        if self.start_seconds < 0 or self.end_seconds <= self.start_seconds:
            raise ValueError("allowed silence window requires 0 <= start < end")

    def to_dict(self) -> dict[str, Any]:
        return {
            "start_seconds": self.start_seconds,
            "end_seconds": self.end_seconds,
            "reason": self.reason,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> AudioSilenceWindow:
        return cls(
            start_seconds=float(data["start_seconds"]),
            end_seconds=float(data["end_seconds"]),
            reason=str(data["reason"]) if data.get("reason") is not None else None,
        )


@dataclass(frozen=True)
class AudioCue:
    cue_id: str
    kind: AudioKind
    start_seconds: float
    duration_seconds: float
    path: str | None = None
    gain_db: float = 0.0
    loop: bool = False
    anchor_frame: float | None = None
    scene_id: str | None = None
    required: bool = True
    overlap_policy: VoiceOverlapPolicy | None = None

    def __post_init__(self) -> None:
        if not self.cue_id.strip():
            raise ValueError("cue_id must not be empty")
        if self.kind not in ("voice", "music", "sfx"):
            raise ValueError(f"invalid cue kind: {self.kind!r}")
        if self.start_seconds < 0:
            raise ValueError("cue start_seconds must be >= 0")
        if self.duration_seconds <= 0:
            raise ValueError("cue duration_seconds must be > 0")
        if self.anchor_frame is not None and self.anchor_frame < 0:
            raise ValueError("cue anchor_frame must be >= 0")

    @property
    def end_seconds(self) -> float:
        return self.start_seconds + self.duration_seconds

    def to_dict(self) -> dict[str, Any]:
        return {
            "cue_id": self.cue_id,
            "kind": self.kind,
            "path": self.path,
            "start_seconds": self.start_seconds,
            "duration_seconds": self.duration_seconds,
            "gain_db": self.gain_db,
            "loop": self.loop,
            "anchor_frame": self.anchor_frame,
            "scene_id": self.scene_id,
            "required": self.required,
            "overlap_policy": (
                self.overlap_policy.to_dict() if self.overlap_policy is not None else None
            ),
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> AudioCue:
        overlap = data.get("overlap_policy")
        return cls(
            cue_id=str(data["cue_id"]),
            kind=data.get("kind", "voice"),
            start_seconds=float(data.get("start_seconds", 0.0)),
            duration_seconds=float(data["duration_seconds"]),
            path=str(data["path"]) if data.get("path") is not None else None,
            gain_db=float(data.get("gain_db", 0.0)),
            loop=bool(data.get("loop", False)),
            anchor_frame=(
                float(data["anchor_frame"]) if data.get("anchor_frame") is not None else None
            ),
            scene_id=str(data["scene_id"]) if data.get("scene_id") is not None else None,
            required=bool(data.get("required", True)),
            overlap_policy=VoiceOverlapPolicy.from_dict(overlap)
            if isinstance(overlap, dict)
            else None,
        )


@dataclass(frozen=True)
class AudioTimeline:
    duration_seconds: float
    fps: float = 30.0
    frame_count: int | None = None

    def __post_init__(self) -> None:
        if self.duration_seconds <= 0:
            raise ValueError("timeline duration_seconds must be > 0")
        if self.fps <= 0:
            raise ValueError("timeline fps must be > 0")
        if self.frame_count is not None and self.frame_count <= 0:
            raise ValueError("timeline frame_count must be > 0")

    def to_dict(self) -> dict[str, Any]:
        return {
            "duration_seconds": self.duration_seconds,
            "fps": self.fps,
            "frame_count": self.frame_count,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> AudioTimeline:
        return cls(
            duration_seconds=float(data["duration_seconds"]),
            fps=float(data.get("fps", 30.0)),
            frame_count=(int(data["frame_count"]) if data.get("frame_count") is not None else None),
        )


@dataclass(frozen=True)
class AudioPlan:
    timeline: AudioTimeline
    cues: tuple[AudioCue, ...] = ()
    allowed_silence_windows: tuple[AudioSilenceWindow, ...] = ()
    voice_overlap_policy: VoiceOverlapPolicy | None = None
    scene_voice_overlap_policies: dict[str, VoiceOverlapPolicy] = field(default_factory=dict)
    schema_version: str = AUDIO_SCHEMA_VERSION

    def __post_init__(self) -> None:
        seen: set[str] = set()
        for cue in self.cues:
            if cue.cue_id in seen:
                raise ValueError(f"duplicate cue_id: {cue.cue_id}")
            seen.add(cue.cue_id)

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema_version": self.schema_version,
            "timeline": self.timeline.to_dict(),
            "cues": [cue.to_dict() for cue in self.cues],
            "allowed_silence_windows": [
                window.to_dict() for window in self.allowed_silence_windows
            ],
            "voice_overlap_policy": (
                self.voice_overlap_policy.to_dict()
                if self.voice_overlap_policy is not None
                else None
            ),
            "scene_voice_overlap_policies": {
                scene: policy.to_dict()
                for scene, policy in sorted(self.scene_voice_overlap_policies.items())
            },
        }


@dataclass(frozen=True)
class SilenceInterval:
    start_seconds: float
    end_seconds: float

    @property
    def duration_seconds(self) -> float:
        return max(0.0, self.end_seconds - self.start_seconds)

    def to_dict(self) -> dict[str, float]:
        return {
            "start_seconds": self.start_seconds,
            "end_seconds": self.end_seconds,
            "duration_seconds": self.duration_seconds,
        }


@dataclass(frozen=True)
class AudioMetrics:
    codec: str | None = None
    container: str | None = None
    sample_rate: int | None = None
    channels: int | None = None
    channel_layout: str | None = None
    duration_seconds: float | None = None
    start_time_seconds: float | None = None
    bit_rate: int | None = None
    integrated_lufs: float | None = None
    loudness_range_lu: float | None = None
    true_peak_dbtp: float | None = None
    peak_dbfs: float | None = None
    clipping_sample_count: int | None = None
    silence_intervals: tuple[SilenceInterval, ...] = ()
    silence_total_seconds: float | None = None
    silence_ratio: float | None = None
    analysis_passes: int = 0

    def to_dict(self) -> dict[str, Any]:
        return {
            "codec": self.codec,
            "container": self.container,
            "sample_rate": self.sample_rate,
            "channels": self.channels,
            "channel_layout": self.channel_layout,
            "duration_seconds": self.duration_seconds,
            "start_time_seconds": self.start_time_seconds,
            "bit_rate": self.bit_rate,
            "integrated_lufs": self.integrated_lufs,
            "loudness_range_lu": self.loudness_range_lu,
            "true_peak_dbtp": self.true_peak_dbtp,
            "peak_dbfs": self.peak_dbfs,
            "clipping_sample_count": self.clipping_sample_count,
            "silence_intervals": [interval.to_dict() for interval in self.silence_intervals],
            "silence_total_seconds": self.silence_total_seconds,
            "silence_ratio": self.silence_ratio,
            "analysis_passes": self.analysis_passes,
        }


@dataclass(frozen=True)
class AudioIssue:
    severity: Severity
    code: str
    field: str
    message: str
    actual: Any = None
    expected: Any = None
    cue_id: str | None = None
    scene_id: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "severity": self.severity,
            "code": self.code,
            "field": self.field,
            "message": self.message,
            "actual": self.actual,
            "expected": self.expected,
            "cue_id": self.cue_id,
            "scene_id": self.scene_id,
        }


@dataclass(frozen=True)
class CueValidationResult:
    cue_id: str
    kind: str
    scene_id: str | None
    start_seconds: float
    duration_seconds: float
    end_seconds: float
    overlap_policy: str | None = None
    overlap_seconds: float = 0.0
    overlap_with: tuple[str, ...] = ()
    source_duration_seconds: float | None = None
    status: str = "ok"

    def to_dict(self) -> dict[str, Any]:
        return {
            "cue_id": self.cue_id,
            "kind": self.kind,
            "scene_id": self.scene_id,
            "start_seconds": self.start_seconds,
            "duration_seconds": self.duration_seconds,
            "end_seconds": self.end_seconds,
            "overlap_policy": self.overlap_policy,
            "overlap_seconds": self.overlap_seconds,
            "overlap_with": list(self.overlap_with),
            "source_duration_seconds": self.source_duration_seconds,
            "status": self.status,
        }


@dataclass(frozen=True)
class AVSyncMetrics:
    audio_duration_seconds: float | None = None
    video_duration_seconds: float | None = None
    duration_delta_seconds: float | None = None
    audio_start_time_seconds: float | None = None
    video_start_time_seconds: float | None = None
    start_offset_seconds: float | None = None
    video_has_audio: bool | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "audio_duration_seconds": self.audio_duration_seconds,
            "video_duration_seconds": self.video_duration_seconds,
            "duration_delta_seconds": self.duration_delta_seconds,
            "audio_start_time_seconds": self.audio_start_time_seconds,
            "video_start_time_seconds": self.video_start_time_seconds,
            "start_offset_seconds": self.start_offset_seconds,
            "video_has_audio": self.video_has_audio,
        }


@dataclass(frozen=True)
class TimingStage:
    stage: str
    status: str
    elapsed_seconds: float
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "stage": self.stage,
            "status": self.status,
            "elapsed_seconds": self.elapsed_seconds,
            "metadata": self.metadata,
        }


@dataclass(frozen=True)
class TimingBlock:
    measured: bool
    seconds: float | None = None
    stages: tuple[TimingStage, ...] = ()
    source: str | None = None
    note: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "measured": self.measured,
            "seconds": self.seconds,
            "stages": [stage.to_dict() for stage in self.stages],
            "source": self.source,
            "note": self.note,
        }


def _unmeasured_block(note: str, *, source: str | None = None) -> TimingBlock:
    return TimingBlock(measured=False, seconds=None, source=source, note=note)


@dataclass(frozen=True)
class AudioTimingBreakdown:
    validation: TimingBlock = field(
        default_factory=lambda: _unmeasured_block("validation not recorded")
    )
    master_generation: TimingBlock = field(
        default_factory=lambda: _unmeasured_block("not performed", source="not_measured")
    )
    mixing: TimingBlock = field(
        default_factory=lambda: _unmeasured_block("not performed", source="not_measured")
    )
    post_encode_validation: TimingBlock = field(
        default_factory=lambda: _unmeasured_block("not performed", source="not_measured")
    )
    remux: TimingBlock = field(
        default_factory=lambda: _unmeasured_block("not performed", source="not_measured")
    )
    video_integrity: TimingBlock = field(
        default_factory=lambda: _unmeasured_block("not performed", source="not_measured")
    )
    video_render: TimingBlock = field(
        default_factory=lambda: TimingBlock(
            measured=False,
            seconds=None,
            note="owned by previous-stage renderer; never invoked/measured by Stage 5",
        )
    )

    def to_dict(self) -> dict[str, Any]:
        return {
            "validation": self.validation.to_dict(),
            "master_generation": self.master_generation.to_dict(),
            "mixing": self.mixing.to_dict(),
            "post_encode_validation": self.post_encode_validation.to_dict(),
            "remux": self.remux.to_dict(),
            "video_integrity": self.video_integrity.to_dict(),
            "video_render": self.video_render.to_dict(),
        }


@dataclass(frozen=True)
class VideoFrameFingerprint:
    fingerprint: str
    frame_count: int
    method: str = "framemd5-decoded-frame-chain"
    pixel_format: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "fingerprint": self.fingerprint,
            "frame_count": self.frame_count,
            "method": self.method,
            "pixel_format": self.pixel_format,
        }


@dataclass(frozen=True)
class AudioValidationReport:
    invocation_id: str
    operation: str
    component: ComponentKind
    status: ValidationStatus
    profile: AudioProfile
    plan_digest: str | None
    artifact_path: str
    artifact_sha256: str
    artifact_size_bytes: int
    cache_hit: bool
    metrics: AudioMetrics
    issues: tuple[AudioIssue, ...]
    cue_results: tuple[CueValidationResult, ...]
    av_sync: AVSyncMetrics
    timing: AudioTimingBreakdown
    report_json_path: str | None = None
    report_markdown_path: str | None = None
    timing_json_path: str | None = None
    timing_markdown_path: str | None = None

    @property
    def ok(self) -> bool:
        return self.status == "passed"

    def error_count(self) -> int:
        return sum(1 for issue in self.issues if issue.severity == "error")

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema_version": AUDIO_SCHEMA_VERSION,
            "invocation_id": self.invocation_id,
            "operation": self.operation,
            "component": self.component,
            "status": self.status,
            "profile": self.profile.to_dict(),
            "plan_digest": self.plan_digest,
            "artifact_path": self.artifact_path,
            "artifact_sha256": self.artifact_sha256,
            "artifact_size_bytes": self.artifact_size_bytes,
            "cache_hit": self.cache_hit,
            "metrics": self.metrics.to_dict(),
            "issues": [issue.to_dict() for issue in self.issues],
            "cue_results": [result.to_dict() for result in self.cue_results],
            "av_sync": self.av_sync.to_dict(),
            "timing": self.timing.to_dict(),
            "report_json_path": self.report_json_path,
            "report_markdown_path": self.report_markdown_path,
            "timing_json_path": self.timing_json_path,
            "timing_markdown_path": self.timing_markdown_path,
        }


@dataclass(frozen=True)
class AudioMasterReport:
    invocation_id: str
    operation: str
    status: ValidationStatus
    profile: AudioProfile
    plan_digest: str | None
    master_key: str
    cache_hit: bool
    wav_path: str
    wav_sha256: str
    wav_size_bytes: int
    aac_path: str | None
    aac_sha256: str | None
    aac_size_bytes: int | None
    wav_validation: AudioValidationReport
    aac_validation: AudioValidationReport | None
    timing: AudioTimingBreakdown
    handoff_path: str | None = None
    report_json_path: str | None = None
    report_markdown_path: str | None = None

    @property
    def ok(self) -> bool:
        return self.status == "passed"

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema_version": AUDIO_SCHEMA_VERSION,
            "invocation_id": self.invocation_id,
            "operation": self.operation,
            "status": self.status,
            "profile": self.profile.to_dict(),
            "plan_digest": self.plan_digest,
            "master_key": self.master_key,
            "cache_hit": self.cache_hit,
            "wav_path": self.wav_path,
            "wav_sha256": self.wav_sha256,
            "wav_size_bytes": self.wav_size_bytes,
            "aac_path": self.aac_path,
            "aac_sha256": self.aac_sha256,
            "aac_size_bytes": self.aac_size_bytes,
            "wav_validation": self.wav_validation.to_dict(),
            "aac_validation": (
                self.aac_validation.to_dict() if self.aac_validation is not None else None
            ),
            "timing": self.timing.to_dict(),
            "handoff_path": self.handoff_path,
            "report_json_path": self.report_json_path,
            "report_markdown_path": self.report_markdown_path,
        }


@dataclass(frozen=True)
class AudioRemuxReport:
    invocation_id: str
    operation: str
    status: ValidationStatus
    video_path: str
    output_path: str
    handoff_path: str
    output_sha256: str | None
    output_size_bytes: int | None
    video_fingerprint_before: VideoFrameFingerprint
    video_fingerprint_after: VideoFrameFingerprint | None
    audio_validation: AudioValidationReport | None
    timing: AudioTimingBreakdown
    issues: tuple[AudioIssue, ...] = ()
    report_json_path: str | None = None
    report_markdown_path: str | None = None

    @property
    def ok(self) -> bool:
        return self.status == "passed"

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema_version": AUDIO_SCHEMA_VERSION,
            "invocation_id": self.invocation_id,
            "operation": self.operation,
            "status": self.status,
            "video_path": self.video_path,
            "output_path": self.output_path,
            "handoff_path": self.handoff_path,
            "output_sha256": self.output_sha256,
            "output_size_bytes": self.output_size_bytes,
            "video_fingerprint_before": self.video_fingerprint_before.to_dict(),
            "video_fingerprint_after": (
                self.video_fingerprint_after.to_dict()
                if self.video_fingerprint_after is not None
                else None
            ),
            "audio_validation": (
                self.audio_validation.to_dict() if self.audio_validation is not None else None
            ),
            "timing": self.timing.to_dict(),
            "issues": [issue.to_dict() for issue in self.issues],
            "report_json_path": self.report_json_path,
            "report_markdown_path": self.report_markdown_path,
        }


@dataclass(frozen=True)
class AudioHandoff:
    handoff_id: str
    status: ValidationStatus
    plan_digest: str | None
    profile: AudioProfile
    toolchain_fingerprint: str
    master_key: str
    wav_path: str
    wav_sha256: str
    wav_size_bytes: int
    aac_path: str | None
    aac_sha256: str | None
    aac_size_bytes: int | None
    wav_validation_path: str
    aac_validation_path: str | None
    wav_validation_status: ValidationStatus
    aac_validation_status: ValidationStatus | None
    duration_seconds: float | None
    sample_rate: int | None
    channels: int | None
    integrated_lufs: float | None
    true_peak_dbtp: float | None
    created_at: str = field(default_factory=_utc_now)
    schema_version: str = AUDIO_SCHEMA_VERSION
    allowed_silence_windows: tuple[AudioSilenceWindow, ...] = ()

    @property
    def ok(self) -> bool:
        return self.status == "passed"

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema_version": self.schema_version,
            "handoff_id": self.handoff_id,
            "created_at": self.created_at,
            "status": self.status,
            "plan_digest": self.plan_digest,
            "allowed_silence_windows": [
                window.to_dict() for window in self.allowed_silence_windows
            ],
            "profile": self.profile.to_dict(),
            "toolchain_fingerprint": self.toolchain_fingerprint,
            "master_key": self.master_key,
            "wav_path": self.wav_path,
            "wav_sha256": self.wav_sha256,
            "wav_size_bytes": self.wav_size_bytes,
            "aac_path": self.aac_path,
            "aac_sha256": self.aac_sha256,
            "aac_size_bytes": self.aac_size_bytes,
            "wav_validation_path": self.wav_validation_path,
            "aac_validation_path": self.aac_validation_path,
            "wav_validation_status": self.wav_validation_status,
            "aac_validation_status": self.aac_validation_status,
            "duration_seconds": self.duration_seconds,
            "sample_rate": self.sample_rate,
            "channels": self.channels,
            "integrated_lufs": self.integrated_lufs,
            "true_peak_dbtp": self.true_peak_dbtp,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> AudioHandoff:
        if data.get("schema_version") != AUDIO_SCHEMA_VERSION:
            raise ValueError("unsupported audio handoff schema version")
        profile_data = data.get("profile")
        if not isinstance(profile_data, dict):
            raise ValueError("audio handoff profile must be an object")
        status = data.get("status")
        if status not in ("passed", "failed"):
            raise ValueError("invalid audio handoff status")
        windows_raw = data.get("allowed_silence_windows", [])
        if not isinstance(windows_raw, list):
            raise ValueError("audio handoff allowed_silence_windows must be a list")
        windows = tuple(
            AudioSilenceWindow.from_dict(item) for item in windows_raw if isinstance(item, dict)
        )
        if len(windows) != len(windows_raw):
            raise ValueError("every allowed silence window must be an object")
        return cls(
            handoff_id=str(data["handoff_id"]),
            status=status,
            plan_digest=str(data["plan_digest"]) if data.get("plan_digest") else None,
            profile=AudioProfile.from_dict(profile_data),
            toolchain_fingerprint=str(data["toolchain_fingerprint"]),
            master_key=str(data["master_key"]),
            wav_path=str(data["wav_path"]),
            wav_sha256=str(data["wav_sha256"]),
            wav_size_bytes=int(data["wav_size_bytes"]),
            aac_path=str(data["aac_path"]) if data.get("aac_path") else None,
            aac_sha256=str(data["aac_sha256"]) if data.get("aac_sha256") else None,
            aac_size_bytes=(
                int(data["aac_size_bytes"]) if data.get("aac_size_bytes") is not None else None
            ),
            wav_validation_path=str(data["wav_validation_path"]),
            aac_validation_path=(
                str(data["aac_validation_path"]) if data.get("aac_validation_path") else None
            ),
            wav_validation_status=data["wav_validation_status"],
            aac_validation_status=data.get("aac_validation_status"),
            duration_seconds=(
                float(data["duration_seconds"])
                if data.get("duration_seconds") is not None
                else None
            ),
            sample_rate=(int(data["sample_rate"]) if data.get("sample_rate") is not None else None),
            channels=int(data["channels"]) if data.get("channels") is not None else None,
            integrated_lufs=(
                float(data["integrated_lufs"]) if data.get("integrated_lufs") is not None else None
            ),
            true_peak_dbtp=(
                float(data["true_peak_dbtp"]) if data.get("true_peak_dbtp") is not None else None
            ),
            created_at=str(data.get("created_at", _utc_now())),
            schema_version=str(data["schema_version"]),
            allowed_silence_windows=windows,
        )


@dataclass(frozen=True)
class AudioValidationRequest:
    audio_path: Path
    plan_path: Path | None = None
    video_path: Path | None = None
    profile: AudioProfile = field(default_factory=AudioProfile.streaming)
    tools: AudioToolConfig = field(default_factory=AudioToolConfig)
    cache_dir: Path | None = None
    report_dir: Path | None = None
    protected_roots: tuple[Path, ...] = ()
    project_root: Path | None = None
    use_cache: bool = True


@dataclass(frozen=True)
class AudioMasterRequest:
    profile: AudioProfile = field(default_factory=AudioProfile.streaming)
    plan_path: Path | None = None
    input_path: Path | None = None
    tools: AudioToolConfig = field(default_factory=AudioToolConfig)
    cache_dir: Path | None = None
    report_dir: Path | None = None
    handoff_path: Path | None = None
    protected_roots: tuple[Path, ...] = ()
    project_root: Path | None = None
    use_cache: bool = True


@dataclass(frozen=True)
class AudioRemuxRequest:
    video_path: Path
    handoff_path: Path
    output_path: Path
    tools: AudioToolConfig = field(default_factory=AudioToolConfig)
    report_dir: Path | None = None
    protected_roots: tuple[Path, ...] = ()
    project_root: Path | None = None


@dataclass(frozen=True)
class AudioHandoffValidation:
    status: ValidationStatus
    handoff: AudioHandoff
    issues: tuple[AudioIssue, ...] = ()

    def to_dict(self) -> dict[str, Any]:
        return {
            "status": self.status,
            "handoff": self.handoff.to_dict(),
            "issues": [issue.to_dict() for issue in self.issues],
        }


@dataclass(frozen=True)
class AudioAnalysis:
    metrics: AudioMetrics
    passes: int
    raw_stderr_excerpt: str | None = None


__all__ = [
    "AUDIO_CACHE_NAMESPACE",
    "AUDIO_MASTER_VERSION",
    "AUDIO_SCHEMA_VERSION",
    "AVSyncMetrics",
    "AudioAnalysis",
    "AudioCue",
    "AudioHandoff",
    "AudioHandoffValidation",
    "AudioIssue",
    "AudioMasterReport",
    "AudioMasterRequest",
    "AudioMetrics",
    "AudioPlan",
    "AudioProfile",
    "AudioRemuxReport",
    "AudioRemuxRequest",
    "AudioSilenceWindow",
    "AudioTimeline",
    "AudioTimingBreakdown",
    "AudioToolConfig",
    "AudioValidationReport",
    "AudioValidationRequest",
    "ComponentKind",
    "CueValidationResult",
    "OverlapMode",
    "SilenceInterval",
    "TimingBlock",
    "TimingStage",
    "ValidationStatus",
    "VideoFrameFingerprint",
    "VoiceOverlapPolicy",
]
