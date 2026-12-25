"""Technical media QA using ffprobe. No visual-quality claims are made."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, cast

from ..backends.errors import QAError
from ..utils.ffmpeg import MediaInfo, probe_media
from ..utils.files import atomic_write_json


def build_qa_report(
    path: Path,
    *,
    expected_width: int | None = None,
    expected_height: int | None = None,
    expected_fps: float | None = None,
    ffprobe_binary: str = "ffprobe",
) -> dict[str, Any]:
    if not Path(path).is_file():
        raise QAError(f"output does not exist: {path}")
    try:
        media: MediaInfo = probe_media(Path(path), ffprobe_binary=ffprobe_binary)
    except Exception as exc:
        raise QAError(f"ffprobe failed for {path}: {exc}") from exc
    checks: list[dict[str, Any]] = []

    def add(name: str, passed: bool, detail: str) -> None:
        checks.append({"name": name, "passed": bool(passed), "detail": detail})

    add("video_stream", media.width is not None and media.height is not None,
        f"width={media.width} height={media.height}")
    if expected_width is not None:
        add("width", media.width == expected_width, f"expected {expected_width}, got {media.width}")
    if expected_height is not None:
        add("height", media.height == expected_height,
            f"expected {expected_height}, got {media.height}")
    if expected_fps is not None:
        fps_ok = media.fps is not None and abs(media.fps - expected_fps) < 0.1
        add("fps", fps_ok, f"expected {expected_fps}, got {media.fps}")
    add("duration", media.duration_seconds is not None and media.duration_seconds > 0,
        f"duration={media.duration_seconds}")
    add("audio_stream", media.has_audio, f"audio_codec={media.audio_codec}")
    return {
        "path": str(path),
        "ok": all(check["passed"] for check in checks),
        "checks": checks,
        "media": {
            "duration_seconds": media.duration_seconds,
            "width": media.width,
            "height": media.height,
            "fps": media.fps,
            "has_audio": media.has_audio,
            "video_codec": media.video_codec,
            "audio_codec": media.audio_codec,
            "format_name": media.format_name,
        },
    }


def write_qa_report(report: dict[str, Any], path: Path) -> None:
    atomic_write_json(path, report)
    if not report.get("ok"):
        failed = [check["name"] for check in report.get("checks", []) if not check["passed"]]
        raise QAError(f"QA failed for {report.get('path')}: {failed}")


def load_qa_report(path: Path) -> dict[str, Any]:
    return cast(dict[str, Any], json.loads(Path(path).read_text(encoding="utf-8")))
