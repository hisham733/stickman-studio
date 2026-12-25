"""Unit tests for FFmpeg toolchain detection and cache reuse."""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path

import pytest

from stickman_studio.pipeline.audio.errors import AudioToolchainError
from stickman_studio.pipeline.audio.models import AudioToolConfig
from stickman_studio.pipeline.audio.toolchain import (
    inspect_audio_toolchain,
    require_toolchain_capabilities,
)
from stickman_studio.utils.subprocess import CommandResult, ProcessRunner


class StubRunner(ProcessRunner):
    def __init__(self, handler: Callable[[list[str]], CommandResult]) -> None:
        super().__init__()
        self.handler = handler
        self.calls: list[list[str]] = []

    def run(
        self,
        command: list[str],
        *,
        cwd: Path | None = None,
        env: dict[str, str] | None = None,
        timeout: float | None = None,
    ) -> CommandResult:
        self.calls.append(list(command))
        return self.handler(list(command))


def _ok(command: list[str], stdout: str = "") -> CommandResult:
    return CommandResult(command=command, returncode=0, stdout=stdout, stderr="")


def _runner(missing: str | None = None) -> StubRunner:
    def handler(command: list[str]) -> CommandResult:
        if "-version" in command:
            return _ok(command, "ffmpeg version 8.0.1-test\n")
        if "-filters" in command:
            lines = [
                " .. ebur128 A->N EBU R128 scanner.",
                " .. loudnorm A->A EBU R128 loudness normalization",
                " .. astats A->A Show time domain statistics",
                " .. silencedetect A->A Detect silence.",
            ]
            if missing == "silencedetect":
                lines.pop()
            return _ok(command, "\n".join(lines) + "\n")
        if "-encoders" in command:
            lines = [
                " A....D aac AAC",
                " A....D pcm_s16le PCM",
            ]
            if missing == "pcm_s16le":
                lines.pop()
            return _ok(command, "\n".join(lines) + "\n")
        if "-muxers" in command:
            lines = [
                "  E  framemd5 Per-frame MD5",
                "  E  mp4 MP4",
                "  E  ipod iPod",
            ]
            if missing == "ipod":
                lines.pop()
            return _ok(command, "\n".join(lines) + "\n")
        return CommandResult(command=command, returncode=1, stderr="unexpected")

    return StubRunner(handler)


def test_toolchain_detects_required_capabilities() -> None:
    runner = _runner()
    toolchain = inspect_audio_toolchain(AudioToolConfig(), runner=runner)
    assert toolchain.ffmpeg_version == "ffmpeg version 8.0.1-test"
    assert toolchain.cache_eligible is True
    assert "ebur128" in toolchain.filters
    assert "aac" in toolchain.encoders
    assert "framemd5" in toolchain.muxers
    assert toolchain.fingerprint
    require_toolchain_capabilities(toolchain)


def test_missing_capability_is_explicit() -> None:
    toolchain = inspect_audio_toolchain(AudioToolConfig(), runner=_runner(missing="ipod"))
    assert toolchain.cache_eligible is False
    assert "muxer:ipod" in toolchain.missing
    with pytest.raises(AudioToolchainError, match="ipod"):
        require_toolchain_capabilities(toolchain)


def test_toolchain_cache_reuses_result_without_commands(tmp_path: Path) -> None:
    cache_path = tmp_path / "toolchain.json"
    first_runner = _runner()
    first = inspect_audio_toolchain(AudioToolConfig(), runner=first_runner, cache_path=cache_path)
    assert len(first_runner.calls) == 5

    def fail_run(*args: object, **kwargs: object) -> CommandResult:
        raise AssertionError("cached toolchain must not run FFmpeg processes")

    second_runner = StubRunner(fail_run)  # type: ignore[arg-type]
    second = inspect_audio_toolchain(AudioToolConfig(), runner=second_runner, cache_path=cache_path)
    assert second == first
    assert second_runner.calls == []


def test_binary_signature_change_refreshes_cache(tmp_path: Path) -> None:
    cache_path = tmp_path / "toolchain.json"
    first_runner = _runner()
    inspect_audio_toolchain(
        AudioToolConfig(ffmpeg_binary="ffmpeg"),
        runner=first_runner,
        cache_path=cache_path,
    )
    raw = cache_path.read_text(encoding="utf-8")
    assert '"signature"' in raw
