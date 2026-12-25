"""Stage 6 AAC-only gate and exact-command validation tests."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.audio.models import (
    AUDIO_SCHEMA_VERSION,
    AudioHandoff,
    AudioProfile,
    AudioToolConfig,
)
from stickman_studio.pipeline.audio.remux import run_remux
from stickman_studio.pipeline.production.audio_adapter import (
    ValidatedCopyOnlyRunner,
    check_handoff_for_gate,
)
from stickman_studio.pipeline.production.errors import AudioEncoderForbiddenError
from stickman_studio.utils.files import sha256_file
from stickman_studio.utils.subprocess import CommandResult, ProcessRunner


def test_validated_runner_blocks_encoder_commands_before_underlying_run(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[list[str]] = []

    def fake_run(self: ProcessRunner, command: list[str], **kwargs: Any) -> CommandResult:
        calls.append(list(command))
        return CommandResult(command=list(command), returncode=0, stdout="ok")

    monkeypatch.setattr(ProcessRunner, "run", fake_run)
    runner = ValidatedCopyOnlyRunner(tools=AudioToolConfig())
    malicious_commands = [
        ["ffmpeg", "-i", "v", "-i", "a", "-c:v", "copy", "-c:a", "aac", "out.mp4"],
        ["ffmpeg", "-i", "v", "-i", "a", "-c:v", "copy", "-acodec", "aac", "out.mp4"],
        ["ffmpeg", "-i", "v", "-i", "a", "-c:v", "copy", "-c:a", "copy", "-ar", "48000", "out.mp4"],
        [
            "ffmpeg",
            "-i",
            "v",
            "-i",
            "a",
            "-c:v",
            "copy",
            "-c:a",
            "copy",
            "-filter:a",
            "volume=1",
            "out.mp4",
        ],
        ["ffmpeg", "-i", "v", "-i", "a", "-c:v", "copy", "out.mp4"],
    ]
    for command in malicious_commands:
        with pytest.raises(AudioEncoderForbiddenError) as excinfo:
            runner.run(command, timeout=5)
        assert excinfo.value.code == "aac_encoder_forbidden"
    assert calls == []
    assert len(runner.blocked_commands) == len(malicious_commands)

    valid = [
        "ffmpeg",
        "-y",
        "-i",
        "v",
        "-i",
        "a",
        "-map",
        "0:v:0",
        "-map",
        "1:a:0",
        "-c:v",
        "copy",
        "-c:a",
        "copy",
        "-movflags",
        "+faststart",
        "-f",
        "mp4",
        "out.mp4",
    ]
    result = runner.run(valid, timeout=5)
    assert result.returncode == 0
    assert calls == [valid]
    assert runner.validated_commands == [valid]


def test_stage5_run_remux_exact_command_is_inspected_before_launch(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    calls: list[list[str]] = []

    def fake_run(self: ProcessRunner, command: list[str], **kwargs: Any) -> CommandResult:
        calls.append(list(command))
        Path(command[-1]).write_bytes(b"fake-mp4")
        return CommandResult(command=list(command), returncode=0)

    monkeypatch.setattr(ProcessRunner, "run", fake_run)
    video = tmp_path / "video.mp4"
    video.write_bytes(b"video")
    aac = tmp_path / "delivery.m4a"
    aac.write_bytes(b"aac")
    wav = tmp_path / "master.wav"
    wav.write_bytes(b"wav")
    output = tmp_path / "out.mp4"
    profile = AudioProfile.streaming()
    runner = ValidatedCopyOnlyRunner(tools=AudioToolConfig())
    command = run_remux(
        video_path=video,
        audio_master_path=aac,
        output_path=output,
        profile=profile,
        tools=AudioToolConfig(),
        runner=runner,
    )
    assert runner.validated_commands == [command]
    assert runner.forwarded_commands == [command]
    assert command[command.index("-c:v") + 1] == "copy"
    assert command[command.index("-c:a") + 1] == "copy"
    assert "aac" not in command

    calls.clear()
    runner2 = ValidatedCopyOnlyRunner(tools=AudioToolConfig())
    output2 = tmp_path / "out2.mp4"
    with pytest.raises(AudioEncoderForbiddenError):
        run_remux(
            video_path=video,
            audio_master_path=wav,
            output_path=output2,
            profile=profile,
            tools=AudioToolConfig(),
            runner=runner2,
        )
    assert calls == []
    assert not output2.exists()
    assert len(runner2.blocked_commands) == 1


def _write_validation(path: Path) -> Path:
    path.write_text(
        json.dumps({"schema_version": AUDIO_SCHEMA_VERSION, "status": "passed"}),
        encoding="utf-8",
    )
    return path


def _handoff(tmp_path: Path, *, profile: AudioProfile) -> AudioHandoff:
    wav = tmp_path / "master.wav"
    wav.write_bytes(b"wav")
    wav_validation = _write_validation(tmp_path / "wav-validation.json")
    return AudioHandoff(
        handoff_id="h",
        status="passed",
        plan_digest="a" * 64,
        profile=profile,
        toolchain_fingerprint="b" * 64,
        master_key="c" * 64,
        wav_path=str(wav),
        wav_sha256=sha256_file(wav),
        wav_size_bytes=wav.stat().st_size,
        aac_path=None,
        aac_sha256=None,
        aac_size_bytes=None,
        wav_validation_path=str(wav_validation),
        aac_validation_path=None,
        wav_validation_status="passed",
        aac_validation_status=None,
        duration_seconds=1.0,
        sample_rate=48000,
        channels=2,
        integrated_lufs=-16.0,
        true_peak_dbtp=-2.0,
    )


def test_g5_mandatory_aac_and_delivery_codec_actual_field(tmp_path: Path) -> None:
    assert AudioProfile.streaming().delivery_codec == "aac"
    assert AudioProfile(name="none", delivery_codec="none").delivery_codec == "none"
    # None handoff path and WAV-only handoff both fail mandatory AAC.
    handoff, issues, _ = check_handoff_for_gate(
        None, timeline={"duration_seconds": 1.0}, tools=AudioToolConfig()
    )
    assert handoff is None
    assert any(issue.code == "audio_aac_missing" for issue in issues)

    wav_only = _handoff(tmp_path, profile=AudioProfile(name="none", delivery_codec="none"))
    assert wav_only.aac_path is None
    assert wav_only.profile.delivery_codec == "none"
    assert wav_only.aac_validation_status is None
    # Store a handoff file to exercise the real load/validate path.
    handoff_file = tmp_path / "handoff.json"
    handoff_file.write_text(json.dumps(wav_only.to_dict()), encoding="utf-8")
    loaded, gate_issues, _ = check_handoff_for_gate(
        handoff_file, timeline={"duration_seconds": 1.0}, tools=AudioToolConfig()
    )
    codes = {issue.code for issue in gate_issues}
    assert loaded is not None
    assert "audio_profile_not_aac" in codes
    assert "audio_aac_missing" in codes
    assert "audio_aac_validation_not_passed" in codes


def test_missing_aac_file_and_validation_fail_g5(tmp_path: Path) -> None:
    profile = AudioProfile.streaming()
    handoff = _handoff(tmp_path, profile=profile)
    handoff_file = tmp_path / "handoff.json"
    handoff_file.write_text(json.dumps(handoff.to_dict()), encoding="utf-8")
    _, issues, _ = check_handoff_for_gate(
        handoff_file, timeline={"duration_seconds": 1.0}, tools=AudioToolConfig()
    )
    assert "audio_aac_missing" in {issue.code for issue in issues}
