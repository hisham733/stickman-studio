"""Unit tests for FFmpeg command construction and assembly orchestration."""

from __future__ import annotations

from pathlib import Path

from stickman_studio.pipeline.assembler import (
    AssemblyConfig,
    FFmpegAssembler,
    build_concat_command,
    build_normalize_command,
)
from stickman_studio.utils.subprocess import CommandResult


class FakeRunner:
    def __init__(self) -> None:
        self.commands: list[list[str]] = []

    def reset_cancel(self) -> None:
        pass

    def run(
        self,
        command: list[str],
        *,
        cwd: Path | None = None,
        env: dict[str, str] | None = None,
        timeout: float | None = None,
    ) -> CommandResult:
        self.commands.append(command)
        if command[0] == "ffprobe":
            return CommandResult(
                command=command,
                returncode=0,
                stdout='{"format":{"duration":"1.0"},"streams":'
                '[{"codec_type":"video","width":1080,"height":1920,'
                '"avg_frame_rate":"30/1","codec_name":"h264"},'
                '{"codec_type":"audio","codec_name":"aac"}]}',
            )
        Path(command[-1]).parent.mkdir(parents=True, exist_ok=True)
        Path(command[-1]).write_bytes(b"fake-mp4")
        return CommandResult(command=command, returncode=0)


def test_normalize_command_with_audio() -> None:
    command = build_normalize_command(
        Path("in.mp4"),
        Path("out.mp4"),
        width=1080,
        height=1920,
        fps=30,
        has_audio=True,
        config=AssemblyConfig(),
    )
    joined = " ".join(command)
    assert "libx264" in joined
    assert "[0:a]" in joined
    assert "-shortest" not in command
    assert command[-4:] == ["-movflags", "+faststart", "out.mp4"] or command[-1] == "out.mp4"


def test_normalize_command_without_audio_adds_silence() -> None:
    command = build_normalize_command(
        Path("in.mp4"),
        Path("out.mp4"),
        width=1080,
        height=1920,
        fps=30,
        has_audio=False,
        config=AssemblyConfig(),
    )
    joined = " ".join(command)
    assert "anullsrc=channel_layout=stereo:sample_rate=48000" in joined
    assert "-shortest" in command
    assert "1:a" in command


def test_concat_command_uses_concat_demuxer() -> None:
    command = build_concat_command(Path("list.txt"), Path("final.mp4"), AssemblyConfig())
    assert command[:4] == ["ffmpeg", "-y", "-hide_banner", "-loglevel"]
    assert "-f" in command and "concat" in command
    assert "-c" in command and "copy" in command


def test_assemble_normalizes_and_concatenates(tmp_path: Path) -> None:
    runner = FakeRunner()
    assembler = FFmpegAssembler(AssemblyConfig(), runner=runner)  # type: ignore[arg-type]
    clips = [tmp_path / "clip1.mp4", tmp_path / "clip2.mp4"]
    for clip in clips:
        clip.write_bytes(b"in")
    output = tmp_path / "final.mp4"
    result = assembler.assemble(
        clips,
        output,
        width=1080,
        height=1920,
        fps=30,
        work_dir=tmp_path / "work",
    )
    assert result == output
    assert output.is_file()
    assert (tmp_path / "work" / "concat.txt").read_text().count("file ") == 2
    probe_calls = [cmd for cmd in runner.commands if cmd[0] == "ffprobe"]
    ffmpeg_calls = [cmd for cmd in runner.commands if cmd[0] == "ffmpeg"]
    assert len(probe_calls) == 2
    assert len(ffmpeg_calls) == 3
