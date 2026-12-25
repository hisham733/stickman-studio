"""Unit tests for Stage 6 audio adapter preconditions and copy-only wrapper."""

from __future__ import annotations

from stickman_studio.pipeline.audio.models import AudioToolConfig
from stickman_studio.pipeline.production.audio_adapter import (
    ValidatedCopyOnlyRunner,
    check_handoff_for_gate,
)
from stickman_studio.pipeline.production.errors import AudioEncoderForbiddenError


def test_missing_aac_handoff_fails_g5_before_adapter() -> None:
    handoff, issues, metadata = check_handoff_for_gate(
        None, timeline={"duration_seconds": 1.0}, tools=AudioToolConfig()
    )
    assert handoff is None
    assert metadata == {}
    assert any(issue.code == "audio_aac_missing" for issue in issues)


def test_wrapper_blocks_non_copy_command() -> None:
    runner = ValidatedCopyOnlyRunner(tools=AudioToolConfig())
    try:
        runner.run(["ffmpeg", "-c:v", "copy", "-c:a", "aac", "out.mp4"])
    except AudioEncoderForbiddenError as exc:
        assert exc.code == "aac_encoder_forbidden"
    else:
        raise AssertionError("encoder command was not blocked")
    assert runner.forwarded_commands == []
