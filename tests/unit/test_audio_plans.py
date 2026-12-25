"""Unit tests for AudioPlan loading and overlap policy resolution."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from stickman_studio.pipeline.audio.errors import AudioPlanError
from stickman_studio.pipeline.audio.models import (
    AudioCue,
    AudioPlan,
    AudioProfile,
    AudioTimeline,
    VoiceOverlapPolicy,
)
from stickman_studio.pipeline.audio.plans import (
    audio_plan_digest,
    cue_anchor_seconds,
    load_audio_plan,
    resolve_overlap_policy,
)
from tests.fixtures.audio.audio_factory import write_plan


def test_load_audio_plan_and_canonical_digest(tmp_path: Path) -> None:
    cue = AudioCue(
        cue_id="voice-1",
        kind="voice",
        start_seconds=0.5,
        duration_seconds=1.0,
        anchor_frame=15,
        scene_id="scene-a",
    )
    plan_path = write_plan(
        tmp_path / "plan.json",
        duration=3.0,
        cues=(cue,),
        voice_overlap_policy=VoiceOverlapPolicy(mode="warn", max_overlap_seconds=0.1),
        scene_policies={"scene-a": VoiceOverlapPolicy(mode="reject")},
    )
    plan = load_audio_plan(plan_path)
    assert plan.timeline.duration_seconds == 3.0
    assert plan.cues[0].cue_id == "voice-1"
    assert plan.voice_overlap_policy is not None
    assert plan.voice_overlap_policy.mode == "warn"
    assert plan.scene_voice_overlap_policies["scene-a"].mode == "reject"
    assert audio_plan_digest(plan) == audio_plan_digest(load_audio_plan(plan_path))
    assert cue_anchor_seconds(plan.cues[0], 30.0) == 0.5


def test_plan_errors_are_explicit(tmp_path: Path) -> None:
    bad_schema = tmp_path / "bad.json"
    bad_schema.write_text(json.dumps({"schema_version": "9.9", "timeline": {}}), encoding="utf-8")
    with pytest.raises(AudioPlanError, match="schema_version"):
        load_audio_plan(bad_schema)
    dup = tmp_path / "dup.json"
    dup.write_text(
        json.dumps(
            {
                "schema_version": "1.0",
                "timeline": {"duration_seconds": 3.0},
                "cues": [
                    {"cue_id": "dup", "kind": "voice", "duration_seconds": 1.0},
                    {
                        "cue_id": "dup",
                        "kind": "voice",
                        "start_seconds": 1.0,
                        "duration_seconds": 1.0,
                    },
                ],
            }
        ),
        encoding="utf-8",
    )
    with pytest.raises(AudioPlanError, match="duplicate"):
        load_audio_plan(dup)
    with pytest.raises(ValueError):
        AudioCue(cue_id="x", kind="voice", start_seconds=-1, duration_seconds=1)
    with pytest.raises(ValueError):
        VoiceOverlapPolicy(mode="reject", max_overlap_seconds=-1)


def test_overlap_policy_precedence() -> None:
    profile = AudioProfile(voice_overlap_policy=VoiceOverlapPolicy(mode="allow"))
    plan = AudioPlan(
        timeline=AudioTimeline(duration_seconds=5.0),
        voice_overlap_policy=VoiceOverlapPolicy(mode="warn"),
        scene_voice_overlap_policies={
            "scene-a": VoiceOverlapPolicy(mode="reject", max_overlap_seconds=0.05)
        },
    )
    cue_scene = AudioCue(
        cue_id="a",
        kind="voice",
        start_seconds=0.0,
        duration_seconds=1.0,
        scene_id="scene-a",
    )
    assert resolve_overlap_policy(plan, profile, cue_scene).mode == "reject"
    cue = AudioCue(cue_id="b", kind="voice", start_seconds=0.0, duration_seconds=1.0)
    assert resolve_overlap_policy(plan, profile, cue).mode == "warn"
    cue_override = AudioCue(
        cue_id="c",
        kind="voice",
        start_seconds=0.0,
        duration_seconds=1.0,
        overlap_policy=VoiceOverlapPolicy(mode="allow", allowed_pairs=(("c", "d"),)),
    )
    resolved = resolve_overlap_policy(plan, profile, cue_override)
    assert resolved.mode == "allow"
    assert resolved.allows_pair("d", "c")
    assert AudioPlan(timeline=AudioTimeline(duration_seconds=1.0)).voice_overlap_policy is None
