"""FFprobe/FFmpeg media inspection helpers."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

from .subprocess import ProcessRunner


@dataclass
class MediaInfo:
    path: str
    duration_seconds: float | None = None
    width: int | None = None
    height: int | None = None
    fps: float | None = None
    has_audio: bool = False
    video_codec: str | None = None
    audio_codec: str | None = None
    format_name: str | None = None
    streams: list[dict[str, object]] = field(default_factory=list)
    raw: dict[str, object] = field(default_factory=dict)


def _fraction(value: str | None) -> float | None:
    if not value:
        return None
    try:
        if "/" in value:
            num, den = value.split("/", 1)
            denominator = float(den)
            return float(num) / denominator if denominator else None
        return float(value)
    except (ValueError, ZeroDivisionError):
        return None


def probe_media(
    path: Path,
    *,
    ffprobe_binary: str = "ffprobe",
    timeout_seconds: float = 30,
    runner: ProcessRunner | None = None,
) -> MediaInfo:
    active = runner or ProcessRunner()
    result = active.run(
        [
            ffprobe_binary,
            "-v",
            "error",
            "-print_format",
            "json",
            "-show_format",
            "-show_streams",
            str(path),
        ],
        timeout=timeout_seconds,
    )
    if result.returncode != 0:
        raise RuntimeError(
            f"ffprobe failed for {path}: {result.stderr.strip() or result.stdout.strip()}"
        )
    data = json.loads(result.stdout or "{}")
    streams = list(data.get("streams") or [])
    video = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio = next((s for s in streams if s.get("codec_type") == "audio"), None)
    fmt = data.get("format") or {}
    duration: float | None = None
    raw_duration = fmt.get("duration")
    if raw_duration is not None:
        try:
            duration = float(raw_duration)
        except (TypeError, ValueError):
            duration = None
    if duration is None and video is not None and video.get("duration") is not None:
        try:
            duration = float(video["duration"])
        except (TypeError, ValueError):
            duration = None
    return MediaInfo(
        path=str(path),
        duration_seconds=duration,
        width=int(video["width"]) if video and video.get("width") is not None else None,
        height=int(video["height"]) if video and video.get("height") is not None else None,
        fps=_fraction(video.get("avg_frame_rate") or video.get("r_frame_rate"))
        if video
        else None,
        has_audio=audio is not None,
        video_codec=str(video.get("codec_name")) if video and video.get("codec_name") else None,
        audio_codec=str(audio.get("codec_name")) if audio and audio.get("codec_name") else None,
        format_name=str(fmt.get("format_name")) if fmt.get("format_name") else None,
        streams=streams,
        raw=data,
    )
