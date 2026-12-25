"""AudioPlan loading, validation helpers, overlap policy, and canonical digest."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ..manifest import canonical_sha256
from .errors import AudioPlanError
from .models import (
    AUDIO_SCHEMA_VERSION,
    AudioCue,
    AudioPlan,
    AudioProfile,
    AudioSilenceWindow,
    AudioTimeline,
    VoiceOverlapPolicy,
)


def load_audio_plan(path: Path) -> AudioPlan:
    plan_path = Path(path).expanduser().resolve()
    try:
        raw = json.loads(plan_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise AudioPlanError(f"unable to read audio plan {plan_path}: {exc}") from exc
    if not isinstance(raw, dict):
        raise AudioPlanError("audio plan must be a JSON object")
    if raw.get("schema_version") != AUDIO_SCHEMA_VERSION:
        raise AudioPlanError("audio plan schema_version is not supported")
    timeline_raw = raw.get("timeline")
    if not isinstance(timeline_raw, dict):
        raise AudioPlanError("audio plan timeline must be an object")
    cues_raw = raw.get("cues", [])
    if not isinstance(cues_raw, list):
        raise AudioPlanError("audio plan cues must be a list")
    windows_raw = raw.get("allowed_silence_windows", [])
    if not isinstance(windows_raw, list):
        raise AudioPlanError("audio plan allowed_silence_windows must be a list")
    scene_policies_raw = raw.get("scene_voice_overlap_policies", {})
    if not isinstance(scene_policies_raw, dict):
        raise AudioPlanError("scene_voice_overlap_policies must be an object")
    try:
        timeline = AudioTimeline.from_dict(timeline_raw)
        cues = tuple(AudioCue.from_dict(item) for item in cues_raw if isinstance(item, dict))
        if len(cues) != len(cues_raw):
            raise AudioPlanError("every cue must be an object")
        windows = tuple(
            AudioSilenceWindow.from_dict(item) for item in windows_raw if isinstance(item, dict)
        )
        if len(windows) != len(windows_raw):
            raise AudioPlanError("every allowed silence window must be an object")
        scene_policies: dict[str, VoiceOverlapPolicy] = {}
        for scene_id, value in scene_policies_raw.items():
            if not isinstance(value, dict):
                raise AudioPlanError("scene overlap policy must be an object")
            scene_policies[str(scene_id)] = VoiceOverlapPolicy.from_dict(value)
        plan_policy_raw = raw.get("voice_overlap_policy")
        plan_policy = (
            VoiceOverlapPolicy.from_dict(plan_policy_raw)
            if isinstance(plan_policy_raw, dict)
            else None
        )
        return AudioPlan(
            timeline=timeline,
            cues=cues,
            allowed_silence_windows=windows,
            voice_overlap_policy=plan_policy,
            scene_voice_overlap_policies=scene_policies,
            schema_version=str(raw["schema_version"]),
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise AudioPlanError(f"invalid audio plan {plan_path}: {exc}") from exc


def audio_plan_digest(plan: AudioPlan | None) -> str | None:
    if plan is None:
        return None
    return canonical_sha256(plan.to_dict())


def resolve_cue_path(plan_path: Path | None, cue: AudioCue) -> Path | None:
    if cue.path is None:
        return None
    candidate = Path(cue.path).expanduser()
    if candidate.is_absolute():
        return candidate.resolve()
    base = plan_path.expanduser().resolve().parent if plan_path is not None else Path.cwd()
    return (base / candidate).resolve()


def resolve_overlap_policy(
    plan: AudioPlan | None,
    profile: AudioProfile,
    cue: AudioCue,
) -> VoiceOverlapPolicy:
    if cue.overlap_policy is not None:
        return cue.overlap_policy
    if plan is not None:
        if cue.scene_id is not None and cue.scene_id in plan.scene_voice_overlap_policies:
            return plan.scene_voice_overlap_policies[cue.scene_id]
        if plan.voice_overlap_policy is not None:
            return plan.voice_overlap_policy
    return profile.voice_overlap_policy


def cue_anchor_seconds(cue: AudioCue, fps: float) -> float:
    if cue.anchor_frame is not None:
        return cue.anchor_frame / fps
    return cue.start_seconds


def policy_to_label(policy: VoiceOverlapPolicy) -> str:
    if policy.mode == "allow":
        return "allow"
    if policy.max_overlap_seconds > 0:
        return f"{policy.mode}>={policy.max_overlap_seconds:g}s"
    return policy.mode


def plan_to_summary(plan: AudioPlan | None) -> dict[str, Any] | None:
    if plan is None:
        return None
    return {
        "plan_digest": audio_plan_digest(plan),
        "timeline": plan.timeline.to_dict(),
        "cue_count": len(plan.cues),
        "allowed_silence_windows": len(plan.allowed_silence_windows),
    }
