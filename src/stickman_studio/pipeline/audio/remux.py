"""Safe audio-only remux command construction for Stage 5."""

from __future__ import annotations

from pathlib import Path

from ...utils.subprocess import ProcessRunner
from .errors import AudioRemuxError
from .models import AudioProfile, AudioToolConfig


def build_remux_command(
    *,
    video_path: Path,
    audio_master_path: Path,
    output_path: Path,
    profile: AudioProfile,
    tools: AudioToolConfig,
) -> list[str]:
    is_aac_source = audio_master_path.suffix.lower() in {".m4a", ".aac", ".mp4"}
    command = [
        tools.ffmpeg_binary,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(video_path),
        "-i",
        str(audio_master_path),
        "-map",
        "0:v:0",
        "-map",
        "1:a:0",
        "-c:v",
        "copy",
    ]
    if is_aac_source:
        command.extend(["-c:a", "copy"])
    else:
        command.extend(
            [
                "-c:a",
                "aac",
                "-b:a",
                profile.delivery_aac_bitrate,
                "-ar",
                str(profile.sample_rate),
                "-ac",
                str(profile.channels),
            ]
        )
    command.extend(["-movflags", "+faststart", "-f", "mp4", str(output_path)])
    return command


def run_remux(
    *,
    video_path: Path,
    audio_master_path: Path,
    output_path: Path,
    profile: AudioProfile,
    tools: AudioToolConfig,
    runner: ProcessRunner | None = None,
) -> list[str]:
    active = runner or ProcessRunner()
    command = build_remux_command(
        video_path=video_path,
        audio_master_path=audio_master_path,
        output_path=output_path,
        profile=profile,
        tools=tools,
    )
    try:
        result = active.run(command, timeout=tools.timeout_seconds)
    except OSError as exc:
        raise AudioRemuxError(f"remux could not start: {exc}", code="remux_exec_failed") from exc
    if result.timed_out:
        raise AudioRemuxError("remux timed out", code="remux_timeout")
    if result.cancelled:
        raise AudioRemuxError("remux was cancelled", code="remux_cancelled")
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "").strip()[-800:]
        raise AudioRemuxError(
            f"remux failed with code {result.returncode}: {detail}",
            code="remux_failed",
        )
    if not output_path.is_file() or output_path.stat().st_size == 0:
        raise AudioRemuxError("remux did not produce output", code="remux_failed")
    return command
