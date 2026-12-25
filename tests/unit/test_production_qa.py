"""Unit tests for Stage 6 QA helpers."""

from __future__ import annotations

from stickman_studio.pipeline.production.qa import timeline_seconds


def test_timeline_seconds_uses_frames_fps_and_explicit_duration() -> None:
    assert timeline_seconds({"durationInFrames": 30, "fps": 30}) == 1.0
    assert timeline_seconds({"durationInFrames": 30, "fps": 30, "duration_seconds": 1.2}) == 1.2
