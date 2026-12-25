"""FFprobe/FFmpeg audio analysis and decoded video-frame fingerprinting."""

from __future__ import annotations

import array
import hashlib
import json
import math
import re
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ...utils.subprocess import ProcessRunner
from .errors import AudioProbeError
from .models import (
    AudioMetrics,
    AudioProfile,
    AudioToolConfig,
    SilenceInterval,
    VideoFrameFingerprint,
)


@dataclass(frozen=True)
class ProbedAudioStream:
    codec: str | None
    sample_rate: int | None
    channels: int | None
    channel_layout: str | None
    duration_seconds: float | None
    start_time_seconds: float | None
    bit_rate: int | None


@dataclass(frozen=True)
class ProbedVideoStream:
    codec: str | None
    width: int | None
    height: int | None
    duration_seconds: float | None
    start_time_seconds: float | None
    frame_rate: float | None


@dataclass(frozen=True)
class ProbedMedia:
    path: str
    container: str | None
    duration_seconds: float | None
    start_time_seconds: float | None
    audio: ProbedAudioStream | None
    video: ProbedVideoStream | None


def _run(
    runner: ProcessRunner,
    command: list[str],
    *,
    timeout: float,
    label: str,
) -> tuple[int, str, str]:
    try:
        result = runner.run(command, timeout=timeout)
    except OSError as exc:
        raise AudioProbeError(f"{label} could not run: {exc}", code="probe_exec_failed") from exc
    if result.timed_out:
        raise AudioProbeError(f"{label} timed out", code="probe_timeout")
    if result.cancelled:
        raise AudioProbeError(f"{label} was cancelled", code="probe_cancelled")
    return result.returncode, result.stdout or "", result.stderr or ""


def _float_or_none(value: Any) -> float | None:
    if value is None:
        return None
    try:
        result = float(value)
    except (TypeError, ValueError):
        return None
    return result if math.isfinite(result) else None


def _int_or_none(value: Any) -> int | None:
    if value is None:
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def probe_media_file(
    path: Path,
    *,
    tools: AudioToolConfig | None = None,
    runner: ProcessRunner | None = None,
) -> ProbedMedia:
    cfg = tools or AudioToolConfig()
    target = Path(path).expanduser().resolve()
    if not target.is_file():
        raise AudioProbeError(f"media file not found: {target}", code="file_missing")
    active = runner or ProcessRunner()
    command = [
        cfg.ffprobe_binary,
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(target),
    ]
    returncode, stdout, stderr = _run(
        active, command, timeout=min(cfg.timeout_seconds, 60.0), label="ffprobe"
    )
    if returncode != 0:
        raise AudioProbeError(
            f"ffprobe failed for {target}: {(stderr or stdout).strip()[:500]}",
            code="probe_failed",
        )
    try:
        raw = json.loads(stdout or "{}")
    except json.JSONDecodeError as exc:
        raise AudioProbeError(f"ffprobe returned invalid JSON: {exc}", code="probe_failed") from exc
    if not isinstance(raw, dict):
        raise AudioProbeError("ffprobe output is not an object", code="probe_failed")
    streams = raw.get("streams")
    if not isinstance(streams, list):
        streams = []
    fmt = raw.get("format")
    if not isinstance(fmt, dict):
        fmt = {}
    audio_raw = next(
        (item for item in streams if isinstance(item, dict) and item.get("codec_type") == "audio"),
        None,
    )
    video_raw = next(
        (item for item in streams if isinstance(item, dict) and item.get("codec_type") == "video"),
        None,
    )
    format_duration = _float_or_none(fmt.get("duration"))
    format_start = _float_or_none(fmt.get("start_time"))
    format_bitrate = _int_or_none(fmt.get("bit_rate"))
    audio: ProbedAudioStream | None = None
    if audio_raw is not None:
        audio = ProbedAudioStream(
            codec=str(audio_raw.get("codec_name"))
            if audio_raw.get("codec_name") is not None
            else None,
            sample_rate=_int_or_none(audio_raw.get("sample_rate")),
            channels=_int_or_none(audio_raw.get("channels")),
            channel_layout=(
                str(audio_raw.get("channel_layout"))
                if audio_raw.get("channel_layout") is not None
                else None
            ),
            duration_seconds=(_float_or_none(audio_raw.get("duration")) or format_duration),
            start_time_seconds=(
                _float_or_none(audio_raw.get("start_time"))
                if audio_raw.get("start_time") is not None
                else format_start
            ),
            bit_rate=_int_or_none(audio_raw.get("bit_rate")) or format_bitrate,
        )
    video: ProbedVideoStream | None = None
    if video_raw is not None:
        video = ProbedVideoStream(
            codec=str(video_raw.get("codec_name"))
            if video_raw.get("codec_name") is not None
            else None,
            width=_int_or_none(video_raw.get("width")),
            height=_int_or_none(video_raw.get("height")),
            duration_seconds=(_float_or_none(video_raw.get("duration")) or format_duration),
            start_time_seconds=(
                _float_or_none(video_raw.get("start_time"))
                if video_raw.get("start_time") is not None
                else format_start
            ),
            frame_rate=_parse_fraction(
                video_raw.get("avg_frame_rate") or video_raw.get("r_frame_rate")
            ),
        )
    duration = format_duration or (
        audio.duration_seconds
        if audio is not None and audio.duration_seconds is not None
        else (video.duration_seconds if video is not None else None)
    )
    return ProbedMedia(
        path=str(target),
        container=str(fmt.get("format_name")) if fmt.get("format_name") is not None else None,
        duration_seconds=duration,
        start_time_seconds=format_start,
        audio=audio,
        video=video,
    )


def _parse_fraction(value: Any) -> float | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        if "/" in value:
            num, den = value.split("/", 1)
            denominator = float(den)
            return float(num) / denominator if denominator else None
        return float(value)
    except (ValueError, ZeroDivisionError):
        return None


def _parse_ebur128(stderr: str) -> tuple[float | None, float | None, float | None]:
    summary = stderr[stderr.rfind("Summary:") :] if "Summary:" in stderr else stderr
    integrated_match = re.search(
        r"Integrated loudness:\s*\n\s*I:\s*([-+]?[\d.]+|[-+]?inf)\s+LUFS",
        summary,
        re.IGNORECASE,
    )
    lra_match = re.search(
        r"Loudness range:\s*\n\s*LRA:\s*([-+]?[\d.]+|[-+]?inf)\s+LU",
        summary,
        re.IGNORECASE,
    )
    peak_match = re.search(
        r"True peak:\s*\n\s*Peak:\s*([-+]?[\d.]+|[-+]?inf)\s+dBFS",
        summary,
        re.IGNORECASE,
    )

    def parse(match: re.Match[str] | None) -> float | None:
        if match is None:
            return None
        raw = match.group(1).lower()
        if "inf" in raw:
            return None
        try:
            value = float(raw)
        except ValueError:
            return None
        return value if math.isfinite(value) else None

    return parse(integrated_match), parse(lra_match), parse(peak_match)


def _parse_silence(stderr: str, duration_seconds: float | None) -> tuple[SilenceInterval, ...]:
    starts = [float(m) for m in re.findall(r"silence_start:\s*(-?[\d.]+)", stderr)]
    ends = [float(m) for m in re.findall(r"silence_end:\s*(-?[\d.]+)", stderr)]
    intervals: list[SilenceInterval] = []
    end_limit = duration_seconds if duration_seconds is not None else None
    for index, start in enumerate(starts):
        end = ends[index] if index < len(ends) else end_limit
        if end is None:
            end = start
        start = max(0.0, start)
        end = max(start, end)
        if end > start:
            intervals.append(SilenceInterval(start_seconds=start, end_seconds=end))
    return tuple(intervals)


def _scan_peak_and_clipping(
    path: Path,
    tools: AudioToolConfig,
    threshold_dbfs: float,
) -> tuple[float | None, int]:
    """Stream decoded float samples through Python without loading full audio memory."""
    command = [
        tools.ffmpeg_binary,
        "-v",
        "error",
        "-i",
        str(path),
        "-map",
        "0:a:0",
        "-f",
        "f32le",
        "-acodec",
        "pcm_f32le",
        "-",
    ]
    threshold_linear = 10.0 ** (threshold_dbfs / 20.0)
    peak = 0.0
    clipped = 0
    try:
        process = subprocess.Popen(
            command,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
    except OSError as exc:
        raise AudioProbeError(
            f"clipping analysis could not start: {exc}", code="probe_exec_failed"
        ) from exc
    assert process.stdout is not None
    assert process.stderr is not None
    deadline = time.monotonic() + tools.timeout_seconds
    try:
        while True:
            chunk = process.stdout.read(1024 * 1024)
            if not chunk:
                break
            if len(chunk) % 4:
                chunk = chunk[: len(chunk) - (len(chunk) % 4)]
            samples = array.array("f")
            samples.frombytes(chunk)
            if sys.byteorder != "little":
                samples.byteswap()
            for sample in samples:
                magnitude = abs(sample)
                if magnitude > peak:
                    peak = magnitude
                if magnitude >= threshold_linear:
                    clipped += 1
            if time.monotonic() > deadline:
                process.kill()
                raise AudioProbeError("clipping analysis timed out", code="probe_timeout")
        stderr_bytes = process.stderr.read()
        remaining = max(0.0, deadline - time.monotonic())
        try:
            returncode = process.wait(timeout=remaining if remaining > 0 else 1.0)
        except subprocess.TimeoutExpired as exc:
            process.kill()
            process.wait()
            raise AudioProbeError("clipping analysis timed out", code="probe_timeout") from exc
    finally:
        if process.poll() is None:
            process.kill()
            process.wait()
    if returncode != 0:
        detail = stderr_bytes.decode("utf-8", errors="replace").strip()[:500]
        raise AudioProbeError(
            f"clipping analysis failed with code {returncode}: {detail}",
            code="decode_failed",
        )
    peak_dbfs = 20.0 * math.log10(peak) if peak > 0 else None
    return peak_dbfs, clipped


def analyze_audio(
    path: Path,
    *,
    profile: AudioProfile,
    tools: AudioToolConfig | None = None,
    runner: ProcessRunner | None = None,
    probed: ProbedMedia | None = None,
) -> AudioMetrics:
    cfg = tools or AudioToolConfig()
    active = runner or ProcessRunner()
    target = Path(path).expanduser().resolve()
    media = probed or probe_media_file(target, tools=cfg, runner=active)
    if media.audio is None:
        return AudioMetrics(
            container=media.container,
            duration_seconds=media.duration_seconds,
            start_time_seconds=media.start_time_seconds,
            analysis_passes=0,
        )
    if not target.is_file():
        raise AudioProbeError(f"audio file not found: {target}", code="file_missing")
    analysis_command = [
        cfg.ffmpeg_binary,
        "-hide_banner",
        "-nostats",
        "-i",
        str(target),
        "-filter_complex",
        (
            "[0:a:0]asplit=2[a1][a2];"
            "[a1]ebur128=peak=true[out1];"
            f"[a2]silencedetect=noise={profile.silence_threshold_db:g}dB:"
            f"d={profile.silence_min_duration_seconds:g}[out2]"
        ),
        "-map",
        "[out1]",
        "-f",
        "null",
        "-",
        "-map",
        "[out2]",
        "-f",
        "null",
        "-",
    ]
    returncode, _stdout, stderr = _run(
        active,
        analysis_command,
        timeout=cfg.timeout_seconds,
        label="ffmpeg audio analysis",
    )
    if returncode != 0:
        raise AudioProbeError(
            f"ffmpeg audio analysis failed with code {returncode}: {stderr.strip()[-800:]}",
            code="decode_failed",
        )
    integrated, lra, true_peak = _parse_ebur128(stderr)
    silence_intervals = _parse_silence(
        stderr, media.audio.duration_seconds or media.duration_seconds
    )
    silence_total = sum(interval.duration_seconds for interval in silence_intervals)
    duration = media.audio.duration_seconds or media.duration_seconds
    silence_ratio = (
        min(1.0, silence_total / duration) if duration is not None and duration > 0 else None
    )
    peak_dbfs, clipped = _scan_peak_and_clipping(target, cfg, profile.clipping_threshold_dbfs)
    return AudioMetrics(
        codec=media.audio.codec,
        container=media.container,
        sample_rate=media.audio.sample_rate,
        channels=media.audio.channels,
        channel_layout=media.audio.channel_layout,
        duration_seconds=duration,
        start_time_seconds=media.audio.start_time_seconds,
        bit_rate=media.audio.bit_rate,
        integrated_lufs=integrated,
        loudness_range_lu=lra,
        true_peak_dbtp=true_peak,
        peak_dbfs=peak_dbfs,
        clipping_sample_count=clipped,
        silence_intervals=silence_intervals,
        silence_total_seconds=silence_total,
        silence_ratio=silence_ratio,
        analysis_passes=2,
    )


def decoded_video_frame_fingerprint(
    path: Path,
    *,
    tools: AudioToolConfig | None = None,
    runner: ProcessRunner | None = None,
) -> VideoFrameFingerprint:
    """Hash ordered decoded video frame MD5s (ignores container timestamps)."""
    cfg = tools or AudioToolConfig()
    active = runner or ProcessRunner()
    target = Path(path).expanduser().resolve()
    if not target.is_file():
        raise AudioProbeError(f"video file not found: {target}", code="file_missing")
    command = [
        cfg.ffmpeg_binary,
        "-v",
        "error",
        "-i",
        str(target),
        "-map",
        "0:v:0",
        "-f",
        "framemd5",
        "-",
    ]
    returncode, stdout, stderr = _run(
        active,
        command,
        timeout=cfg.timeout_seconds,
        label="ffmpeg framemd5",
    )
    if returncode != 0:
        raise AudioProbeError(
            f"decoded video-frame hash failed: {stderr.strip()[-500:]}",
            code="video_integrity_failed",
        )
    hashes: list[str] = []
    for line in stdout.splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        columns = [column.strip() for column in line.split(",")]
        if len(columns) < 1:
            continue
        digest = columns[-1]
        if re.fullmatch(r"[0-9a-fA-F]{32}", digest):
            hashes.append(digest.lower())
    if not hashes:
        raise AudioProbeError(
            "decoded video-frame hash produced no frames",
            code="video_integrity_failed",
        )
    chain = hashlib.sha256("\n".join(hashes).encode("ascii")).hexdigest()
    return VideoFrameFingerprint(
        fingerprint=chain,
        frame_count=len(hashes),
        method="framemd5-decoded-frame-chain",
    )
