"""Unit tests for remux command construction and safety checks."""

from __future__ import annotations

from pathlib import Path

import pytest

from stickman_studio.pipeline.audio.errors import AudioRemuxError
from stickman_studio.pipeline.audio.models import (
    AudioProfile,
    AudioRemuxRequest,
    AudioToolConfig,
)
from stickman_studio.pipeline.audio.remux import build_remux_command
from stickman_studio.pipeline.audio.service import remux_validated_audio


def test_remux_command_always_copies_video_and_preserves_container() -> None:
    command = build_remux_command(
        video_path=Path("/tmp/in.mp4"),
        audio_master_path=Path("/tmp/delivery.m4a"),
        output_path=Path("/tmp/out.mp4"),
        profile=AudioProfile.streaming(),
        tools=AudioToolConfig(),
    )
    assert command[command.index("-c:v") + 1] == "copy"
    assert command[command.index("-map") + 1] == "0:v:0"
    assert "1:a:0" in command
    assert command[command.index("-c:a") + 1] == "copy"
    assert "-f" in command and command[command.index("-f") + 1] == "mp4"

    wav_command = build_remux_command(
        video_path=Path("/tmp/in.mp4"),
        audio_master_path=Path("/tmp/master.wav"),
        output_path=Path("/tmp/out.mp4"),
        profile=AudioProfile.streaming(),
        tools=AudioToolConfig(),
    )
    assert wav_command[wav_command.index("-c:v") + 1] == "copy"
    assert wav_command[wav_command.index("-c:a") + 1] == "aac"


def test_remux_rejects_preexisting_output_before_any_processing(tmp_path: Path) -> None:
    video = tmp_path / "video.mp4"
    video.write_bytes(b"video")
    output = tmp_path / "out.mp4"
    output.write_bytes(b"existing user file")
    with pytest.raises(AudioRemuxError, match="already exists"):
        remux_validated_audio(
            AudioRemuxRequest(
                video_path=video,
                handoff_path=tmp_path / "missing-handoff.json",
                output_path=output,
                project_root=tmp_path,
            )
        )
    assert output.read_bytes() == b"existing user file"


def test_remux_rejects_output_inside_protected_root(tmp_path: Path) -> None:
    protected = tmp_path / "projects"
    protected.mkdir()
    video = tmp_path / "video.mp4"
    video.write_bytes(b"video")
    with pytest.raises(Exception, match="protected"):
        remux_validated_audio(
            AudioRemuxRequest(
                video_path=video,
                handoff_path=tmp_path / "missing.json",
                output_path=protected / "out.mp4",
                project_root=tmp_path,
            )
        )
    assert list(protected.iterdir()) == []
