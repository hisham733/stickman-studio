"""FFmpeg assembly: normalize clips and concatenate them into the final output."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from ..backends.errors import AssemblyError
from ..utils.ffmpeg import probe_media
from ..utils.files import ensure_dir
from ..utils.subprocess import ProcessRunner


@dataclass
class AssemblyConfig:
    ffmpeg_binary: str = "ffmpeg"
    ffprobe_binary: str = "ffprobe"
    crf: int = 20
    preset: str = "medium"
    audio_bitrate: str = "160k"


def build_normalize_command(
    input_path: Path,
    output_path: Path,
    *,
    width: int,
    height: int,
    fps: int,
    has_audio: bool,
    config: AssemblyConfig,
) -> list[str]:
    video_filter = (
        f"[0:v]scale={width}:{height}:force_original_aspect_ratio=decrease,"
        f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={fps},format=yuv420p[v]"
    )
    audio_args = [
        "-c:a",
        "aac",
        "-b:a",
        config.audio_bitrate,
        "-ar",
        "48000",
        "-ac",
        "2",
    ]
    base = [config.ffmpeg_binary, "-y", "-hide_banner", "-loglevel", "error", "-i", str(input_path)]
    if has_audio:
        return base + [
            "-filter_complex",
            video_filter + ";[0:a]aresample=48000,aformat=channel_layouts=stereo[a]",
            "-map",
            "[v]",
            "-map",
            "[a]",
            "-c:v",
            "libx264",
            "-preset",
            config.preset,
            "-crf",
            str(config.crf),
            "-pix_fmt",
            "yuv420p",
            *audio_args,
            "-movflags",
            "+faststart",
            str(output_path),
        ]
    return base + [
        "-f",
        "lavfi",
        "-i",
        "anullsrc=channel_layout=stereo:sample_rate=48000",
        "-filter_complex",
        video_filter,
        "-map",
        "[v]",
        "-map",
        "1:a",
        "-shortest",
        "-c:v",
        "libx264",
        "-preset",
        config.preset,
        "-crf",
        str(config.crf),
        "-pix_fmt",
        "yuv420p",
        *audio_args,
        "-movflags",
        "+faststart",
        str(output_path),
    ]


def build_concat_command(
    list_path: Path, output_path: Path, config: AssemblyConfig
) -> list[str]:
    return [
        config.ffmpeg_binary,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        str(list_path),
        "-c",
        "copy",
        "-movflags",
        "+faststart",
        str(output_path),
    ]


class FFmpegAssembler:
    def __init__(
        self, config: AssemblyConfig | None = None, runner: ProcessRunner | None = None
    ) -> None:
        self.config = config or AssemblyConfig()
        self._runner = runner or ProcessRunner()

    def normalize_clip(
        self,
        input_path: Path,
        output_path: Path,
        *,
        width: int,
        height: int,
        fps: int,
    ) -> list[str]:
        media = probe_media(
            input_path,
            ffprobe_binary=self.config.ffprobe_binary,
            runner=self._runner,
        )
        command = build_normalize_command(
            input_path,
            output_path,
            width=width,
            height=height,
            fps=fps,
            has_audio=media.has_audio,
            config=self.config,
        )
        result = self._runner.run(command, timeout=600)
        if result.returncode != 0:
            raise AssemblyError(f"normalize failed for {input_path}: {result.stderr[-1500:]}")
        return command

    def assemble(
        self,
        clips: list[Path],
        output_path: Path,
        *,
        width: int,
        height: int,
        fps: int,
        work_dir: Path,
        dry_run: bool = False,
    ) -> Path:
        if not clips:
            raise AssemblyError("no clips to assemble")
        ensure_dir(work_dir)
        ensure_dir(output_path.parent)
        commands: list[list[str]] = []
        normalized: list[Path] = []
        for index, clip in enumerate(clips):
            normalized_path = work_dir / "normalized" / f"{index:04d}.mp4"
            ensure_dir(normalized_path.parent)
            if dry_run:
                commands.append(
                    build_normalize_command(
                        clip,
                        normalized_path,
                        width=width,
                        height=height,
                        fps=fps,
                        has_audio=True,
                        config=self.config,
                    )
                )
            else:
                self.normalize_clip(
                    clip, normalized_path, width=width, height=height, fps=fps
                )
            normalized.append(normalized_path)
        list_path = work_dir / "concat.txt"
        list_path.write_text(
            "".join(f"file '{path.resolve().as_posix()}'\n" for path in normalized),
            encoding="utf-8",
        )
        command = build_concat_command(list_path, output_path, self.config)
        commands.append(command)
        if dry_run:
            return output_path
        result = self._runner.run(command, timeout=600)
        if result.returncode != 0:
            raise AssemblyError(f"concat failed: {result.stderr[-1500:]}")
        if not output_path.is_file() or output_path.stat().st_size == 0:
            raise AssemblyError(f"assembly did not produce output: {output_path}")
        return output_path
