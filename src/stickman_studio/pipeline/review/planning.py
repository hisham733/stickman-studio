"""Deterministic, read-only visual and motion review planning helpers.

The helpers are pure metadata consumers: they reuse the existing Stage 3
shot-timeline semantics and never render, write caches, or approve frames.
"""

from __future__ import annotations

import json
import math
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any

REVIEW_PLANNING_SCHEMA_VERSION = "1.0"
REVIEW_CATEGORIES: tuple[str, ...] = (
    "establishing_shots",
    "character_introductions",
    "important_actions",
    "key_poses",
    "camera_movement",
    "scene_transitions",
    "caption_readability",
    "reveal_moments",
    "high_complexity_scenes",
    "first_and_final_states",
)

MOTION_CATEGORIES: tuple[str, ...] = (
    "fast_movement",
    "camera_changes",
    "character_interaction",
    "transitions",
    "object_manipulation",
    "timing_sensitive_actions",
    "audio_synchronization",
)

_FAST_MOTION_TOKENS = frozenset(
    {
        "walk",
        "run",
        "sprint",
        "dash",
        "jump",
        "fall",
        "fly",
        "swing",
        "strike",
        "hit",
        "throw",
        "dodge",
        "slide",
        "chase",
        "fight",
        "punch",
        "kick",
        "climb",
        "leap",
        "grab",
        "pull",
        "push",
        "spin",
        "shake",
    }
)
_STATIC_MOTION_TOKENS = frozenset({"", "none", "static", "idle", "stand", "still"})
_CAMERA_KEYS = (
    "camera",
    "cameraMotion",
    "cameraMove",
    "cameraMovement",
    "cameraPath",
    "cameraKeyframes",
    "cameraPan",
    "cameraZoom",
    "cameraTrack",
)
_MANIPULATION_KEYS = (
    "manipulation",
    "objectManipulation",
    "handInteraction",
    "propAction",
    "manipulated",
)
_TIMING_KEYS = (
    "timingSensitive",
    "timing_sensitive",
    "important",
    "keyAction",
    "actionBeat",
    "storyBeat",
    "beat",
    "criticalTiming",
)
_AUDIO_SYNC_KEYS = (
    "audioSync",
    "audio_sync",
    "syncToAudio",
    "audioCue",
    "cueId",
)


def _load_production(production: Mapping[str, Any] | Path | str) -> dict[str, Any]:
    if isinstance(production, Mapping):
        return dict(production)
    path = Path(production).expanduser()
    if not path.is_file():
        raise ValueError(f"production file not found: {path}")
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"cannot read production JSON {path}: {exc}") from exc
    if not isinstance(raw, dict):
        raise ValueError(f"production JSON must be an object: {path}")
    return raw


def _timeline(payload: dict[str, Any]) -> Any:
    # Lazy import keeps the review package free of import cycles.
    from ..stills.planner import (
        PlannedShot,
        ProductionTimeline,
        build_production_timeline,
        positive_integer,
    )

    try:
        return build_production_timeline(payload)
    except ValueError:
        # Synthetic/incomplete metadata may omit a template on a shot. Keep
        # planning deterministic over the available timeline fields instead of
        # rejecting a fresh fixture whose template is not yet authored.
        raw_shots = payload.get("shots")
        if not isinstance(raw_shots, list) or not raw_shots:
            raise
        fps = positive_integer(payload.get("fps"), 30)
        width = positive_integer(payload.get("width"), 1080)
        height = positive_integer(payload.get("height"), 1920)
        cursor = 0
        shots: list[PlannedShot] = []
        for index, raw_shot in enumerate(raw_shots):
            shot = _mapping(raw_shot)
            duration = positive_integer(shot.get("durationInFrames"), fps)
            shots.append(
                PlannedShot(
                    shot_id=str(shot.get("id") or f"shot-{index:02d}"),
                    shot_index=index,
                    template_id=str(shot.get("template") or "unspecified"),
                    start_frame=cursor,
                    end_frame=cursor + duration - 1,
                    duration_in_frames=duration,
                )
            )
            cursor += duration
        return ProductionTimeline(
            fps=fps,
            width=width,
            height=height,
            duration_in_frames=cursor,
            shots=tuple(shots),
        )


def _text(value: Any) -> str:
    return value.strip() if isinstance(value, str) else ""


def _lower(value: Any) -> str:
    return _text(value).lower()


def _mapping(value: Any) -> dict[str, Any]:
    return dict(value) if isinstance(value, Mapping) else {}


def _shot_raw_shots(payload: dict[str, Any]) -> list[dict[str, Any]]:
    raw = payload.get("shots")
    if not isinstance(raw, list):
        return []
    return [dict(item) for item in raw if isinstance(item, Mapping)]


def _character_ids(shot: Mapping[str, Any]) -> list[str]:
    ids: list[str] = []
    characters = shot.get("characters")
    if isinstance(characters, list):
        for placement in characters:
            if isinstance(placement, Mapping):
                cid = placement.get("characterId")
                if isinstance(cid, str) and cid and cid not in ids:
                    ids.append(cid)
    focus = shot.get("focusCharacterId")
    if isinstance(focus, str) and focus and focus not in ids:
        ids.append(focus)
    return ids


def _character_placements(shot: Mapping[str, Any]) -> list[dict[str, Any]]:
    characters = shot.get("characters")
    if not isinstance(characters, list):
        return []
    return [dict(item) for item in characters if isinstance(item, Mapping)]


def _props(shot: Mapping[str, Any]) -> list[dict[str, Any]]:
    props = shot.get("props")
    if not isinstance(props, list):
        return []
    return [dict(item) for item in props if isinstance(item, Mapping)]


def _value_present(value: Any) -> bool:
    if value is None or value is False:
        return False
    if isinstance(value, str):
        return bool(value.strip()) and value.strip().lower() not in {
            "none",
            "false",
            "off",
            "static",
            "idle",
        }
    if isinstance(value, (list, dict, tuple)):
        return bool(value)
    return True


def _has_any_truthy(shot: Mapping[str, Any], keys: Sequence[str]) -> bool:
    return any(_value_present(shot.get(key)) for key in keys)


def _camera_motion(shot: Mapping[str, Any]) -> bool:
    return _has_any_truthy(shot, _CAMERA_KEYS)


def _fast_motion(shot: Mapping[str, Any]) -> bool:
    for key in ("motion", "movement", "action", "speed"):
        raw = shot.get(key)
        if isinstance(raw, str):
            token = raw.strip().lower()
            if token in _FAST_MOTION_TOKENS:
                return True
            if (
                token
                and token not in _STATIC_MOTION_TOKENS
                and any(part in _FAST_MOTION_TOKENS for part in token.replace("_", "-").split("-"))
            ):
                return True
        elif isinstance(raw, Mapping):
            nested = _text(raw.get("type") or raw.get("name") or raw.get("kind")).lower()
            if nested in _FAST_MOTION_TOKENS:
                return True
    for placement in _character_placements(shot):
        motion = _lower(placement.get("motion"))
        if motion in _FAST_MOTION_TOKENS:
            return True
        if (
            motion
            and motion not in _STATIC_MOTION_TOKENS
            and any(part in _FAST_MOTION_TOKENS for part in motion.replace("_", "-").split("-"))
        ):
            return True
    return False


def _camera_explicit_keys(shot: Mapping[str, Any]) -> bool:
    return _camera_motion(shot)


def _object_manipulation(shot: Mapping[str, Any]) -> bool:
    if _has_any_truthy(shot, _MANIPULATION_KEYS):
        return True
    for prop in _props(shot):
        if any(
            _value_present(prop.get(key))
            for key in ("manipulated", "held", "action", "motion", "animated", "interaction")
        ):
            return True
    return _lower(shot.get("template")) == "insert" and bool(_props(shot))


def _character_interaction(shot: Mapping[str, Any]) -> bool:
    if len(_character_ids(shot)) >= 2:
        return True
    return _has_any_truthy(shot, ("interaction", "interactions", "characterInteraction"))


def _dialogue_present(shot: Mapping[str, Any]) -> bool:
    dialogue = shot.get("dialogue")
    if isinstance(dialogue, list):
        return any(isinstance(item, Mapping) for item in dialogue)
    return isinstance(dialogue, Mapping) and bool(dialogue)


def _audio_sync_relevant(shot: Mapping[str, Any]) -> bool:
    if _has_any_truthy(shot, _AUDIO_SYNC_KEYS):
        return True
    return _dialogue_present(shot)


def _complexity(shot: Mapping[str, Any]) -> float:
    raw = shot.get("complexity")
    if isinstance(raw, (int, float)) and not isinstance(raw, bool):
        return float(raw)
    score = 0.0
    score += len(_character_ids(shot))
    score += len(_props(shot)) * 0.5
    template = _lower(shot.get("template"))
    template_weights = {
        "establishing": 1.0,
        "action": 2.0,
        "transition": 3.0,
        "reveal": 2.0,
    }
    score += template_weights.get(template, 0.0)
    if _camera_motion(shot):
        score += 1.0
    if _character_interaction(shot):
        score += 2.0
    if _dialogue_present(shot):
        score += 1.0
    if _fast_motion(shot):
        score += 1.0
    return score


def _policy(payload: dict[str, Any], policy: Mapping[str, Any] | None) -> dict[str, Any]:
    if policy is not None:
        return dict(policy)
    for key in ("reviewPolicy", "review_policy", "reviewPlan", "review_plan"):
        raw = payload.get(key)
        if isinstance(raw, Mapping):
            return dict(raw)
    raw_review = payload.get("review")
    if isinstance(raw_review, Mapping):
        return dict(raw_review)
    return {}


def _category_filter(policy: Mapping[str, Any]) -> set[str]:
    selected = set(REVIEW_CATEGORIES)
    include = policy.get("categories")
    if isinstance(include, list):
        requested = {str(item) for item in include}
        selected &= requested | {"first_and_final_states"}
    exclude = policy.get("exclude_categories")
    if isinstance(exclude, list):
        selected -= {str(item) for item in exclude}
    return selected


def _local_midpoint(duration: int) -> int:
    return max(0, min(duration - 1, math.floor(0.5 * (duration - 1) + 0.5)))


def _local_fraction(duration: int, fraction: float) -> int:
    return max(0, min(duration - 1, math.floor(fraction * (duration - 1) + 0.5)))


def plan_visual_review(
    production: Mapping[str, Any] | Path | str,
    *,
    explicit_frames: Sequence[int] = (),
    existing_selected_frames: Sequence[int] = (),
    policy: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Recommend representative review frames without an arbitrary frame cap.

    Frame selections are deterministic for identical production metadata.
    Explicitly requested frames and production-specific review frames are
    preserved, duplicate frames are collapsed into one recommendation carrying
    every applicable category, and no frame limit is applied.
    """
    payload = _load_production(production)
    timeline = _timeline(payload)
    raw_shots = _shot_raw_shots(payload)
    raw_by_id = {str(shot.get("id")): shot for shot in raw_shots if shot.get("id")}
    active_policy = _policy(payload, policy)
    allowed_categories = _category_filter(active_policy)
    complexity_threshold = active_policy.get("complexity_threshold", 4.0)
    if (
        isinstance(complexity_threshold, bool)
        or not isinstance(complexity_threshold, (int, float))
        or not math.isfinite(float(complexity_threshold))
    ):
        complexity_threshold = 4.0
    include_first_final = active_policy.get("include_first_final", True) is not False

    production_characters = _mapping(payload.get("characters"))
    raw_candidate_count = 0
    entries: dict[int, dict[str, Any]] = {}

    def add_frame(
        frame: int,
        shot_id: str,
        shot_index: int,
        template_id: str,
        local_frame: int,
        category: str,
        reason: str,
        *,
        explicit: bool = False,
    ) -> None:
        nonlocal raw_candidate_count
        if frame < 0 or frame >= timeline.duration_in_frames:
            raise ValueError(f"frame {frame} is outside [0, {timeline.duration_in_frames - 1}]")
        raw_candidate_count += 1
        entry = entries.get(frame)
        if entry is None:
            entry = {
                "frame": frame,
                "shot_id": shot_id,
                "shot_index": shot_index,
                "template_id": template_id,
                "local_frame": local_frame,
                "categories": set(),
                "reasons": [],
                "explicit": bool(explicit),
            }
            entries[frame] = entry
        else:
            if explicit:
                entry["explicit"] = True
        if category not in entry["categories"]:
            entry["categories"].add(category)
        if reason not in entry["reasons"]:
            entry["reasons"].append(reason)

    def add_local(
        shot: Any,
        local_frame: int,
        category: str,
        reason: str,
        *,
        explicit: bool = False,
    ) -> int:
        local = max(0, min(int(shot.duration_in_frames) - 1, int(local_frame)))
        frame = int(shot.start_frame) + local
        add_frame(
            frame,
            str(shot.shot_id),
            int(shot.shot_index),
            str(shot.template_id),
            local,
            category,
            reason,
            explicit=explicit,
        )
        return frame

    def add_absolute(frame: int, category: str, reason: str, *, explicit: bool) -> None:
        located, local = timeline.locate(int(frame))
        add_frame(
            int(frame),
            str(located.shot_id),
            int(located.shot_index),
            str(located.template_id),
            int(local),
            category,
            reason,
            explicit=explicit,
        )

    # Preserve explicitly requested frames first so category selections cannot
    # displace or duplicate them.
    explicit_values: list[int] = []
    for value in list(explicit_frames) + list(existing_selected_frames):
        if isinstance(value, bool) or not isinstance(value, int):
            raise ValueError(f"explicit frame must be an integer; got {value!r}")
        explicit_values.append(value)
    policy_frames = active_policy.get("frames")
    if isinstance(policy_frames, list):
        for value in policy_frames:
            if isinstance(value, bool) or not isinstance(value, int):
                raise ValueError(f"policy frame must be an integer; got {value!r}")
            explicit_values.append(value)
    policy_shots = _mapping(active_policy.get("shots"))
    for frame in explicit_values:
        add_absolute(frame, "explicit_requested", "explicitly requested frame", explicit=True)

    seen_characters: set[str] = set()
    for index, shot in enumerate(timeline.shots):
        raw = raw_by_id.get(str(shot.shot_id), raw_shots[index] if index < len(raw_shots) else {})
        duration = int(shot.duration_in_frames)
        template = _lower(raw.get("template") or shot.template_id)
        midpoint = _local_midpoint(duration)

        # Production-specific per-shot frames/positions.
        shot_policy = _mapping(policy_shots.get(str(shot.shot_id)))
        raw_policy = raw.get("reviewPolicy")
        if isinstance(raw_policy, Mapping):
            shot_policy = {**shot_policy, **dict(raw_policy)}
        shot_frames = raw.get("reviewFrames")
        if isinstance(shot_frames, list):
            for local in shot_frames:
                if isinstance(local, int) and not isinstance(local, bool):
                    add_local(
                        shot,
                        local,
                        "explicit_requested",
                        "production shot reviewFrames policy",
                        explicit=True,
                    )
        shot_positions = raw.get("reviewPositions")
        if isinstance(shot_positions, list):
            for position in shot_positions:
                if (
                    isinstance(position, (int, float))
                    and not isinstance(position, bool)
                    and 0.0 <= float(position) <= 1.0
                ):
                    add_local(
                        shot,
                        _local_fraction(duration, float(position)),
                        "explicit_requested",
                        "production shot reviewPositions policy",
                        explicit=True,
                    )
        policy_local = shot_policy.get("local_frames")
        if isinstance(policy_local, list):
            for local in policy_local:
                if isinstance(local, int) and not isinstance(local, bool):
                    add_local(
                        shot,
                        local,
                        "explicit_requested",
                        "production review policy shot local_frames",
                        explicit=True,
                    )
        policy_frames_shot = shot_policy.get("frames")
        if isinstance(policy_frames_shot, list):
            for local in policy_frames_shot:
                if isinstance(local, int) and not isinstance(local, bool):
                    add_local(
                        shot,
                        local,
                        "explicit_requested",
                        "production review policy shot frames",
                        explicit=True,
                    )
        policy_positions = shot_policy.get("positions")
        if isinstance(policy_positions, list):
            for position in policy_positions:
                if (
                    isinstance(position, (int, float))
                    and not isinstance(position, bool)
                    and 0.0 <= float(position) <= 1.0
                ):
                    add_local(
                        shot,
                        _local_fraction(duration, float(position)),
                        "explicit_requested",
                        "production review policy shot positions",
                        explicit=True,
                    )

        if "first_and_final_states" in allowed_categories and include_first_final:
            if index == 0:
                add_local(shot, 0, "first_and_final_states", "first visual state")
            if index == len(timeline.shots) - 1:
                add_local(
                    shot,
                    duration - 1,
                    "first_and_final_states",
                    "final visual state",
                )

        if "establishing_shots" in allowed_categories and (
            template == "establishing" or _value_present(raw.get("establishing"))
        ):
            add_local(shot, midpoint, "establishing_shots", "establishing shot")

        if "character_introductions" in allowed_categories:
            for character_id in _character_ids(raw):
                if character_id not in seen_characters:
                    seen_characters.add(character_id)
                    add_local(
                        shot,
                        midpoint,
                        "character_introductions",
                        f"first appearance of character {character_id}",
                    )

        if "important_actions" in allowed_categories and (
            template == "action"
            or _has_any_truthy(raw, ("important", "importance", "keyAction", "action", "storyBeat"))
        ):
            add_local(shot, midpoint, "important_actions", "important action")

        if "key_poses" in allowed_categories:
            explicit_pose_frames = raw.get("keyPoseFrames")
            if isinstance(explicit_pose_frames, list):
                for local in explicit_pose_frames:
                    if isinstance(local, int) and not isinstance(local, bool):
                        add_local(shot, local, "key_poses", "explicit key pose frame")
            pose_changed = False
            for placement in _character_placements(raw):
                character_id = _text(placement.get("characterId"))
                pose = _text(placement.get("pose"))
                if not pose:
                    continue
                definition = _mapping(production_characters.get(character_id))
                default_pose = _text(definition.get("defaultPose"))
                if default_pose and pose != default_pose:
                    pose_changed = True
                    break
            if (
                pose_changed
                or _has_any_truthy(raw, ("keyPose", "keyPoses"))
                or (template in {"reaction", "dialogue"} and bool(_character_placements(raw)))
            ):
                add_local(shot, midpoint, "key_poses", "key pose")

        if "camera_movement" in allowed_categories and _camera_motion(raw):
            add_local(shot, 0, "camera_movement", "camera movement start")
            add_local(shot, duration - 1, "camera_movement", "camera movement end")

        if "scene_transitions" in allowed_categories:
            if template == "transition" or _has_any_truthy(
                raw, ("transitionIn", "transitionOut", "transition")
            ):
                add_local(shot, midpoint, "scene_transitions", "transition shot")
                add_local(shot, 0, "scene_transitions", "transition shot start")
                add_local(shot, duration - 1, "scene_transitions", "transition shot end")
            if index > 0:
                previous = timeline.shots[index - 1]
                previous_raw = raw_by_id.get(
                    str(previous.shot_id),
                    raw_shots[index - 1] if index - 1 < len(raw_shots) else {},
                )
                backdrop_changed = _text(previous_raw.get("backdrop")) != _text(
                    raw.get("backdrop")
                ) and (
                    bool(_text(previous_raw.get("backdrop"))) or bool(_text(raw.get("backdrop")))
                )
                scene_changed = (
                    previous_raw.get("scene") is not None
                    and raw.get("scene") is not None
                    and previous_raw.get("scene") != raw.get("scene")
                )
                if backdrop_changed or scene_changed:
                    add_local(
                        timeline.shots[index - 1],
                        previous.duration_in_frames - 1,
                        "scene_transitions",
                        "frame before scene/backdrop change",
                    )
                    add_local(
                        shot,
                        0,
                        "scene_transitions",
                        "frame after scene/backdrop change",
                    )

        if "caption_readability" in allowed_categories and (
            bool(_text(raw.get("caption"))) or _dialogue_present(raw)
        ):
            explicit_frame = raw.get("captionFrameLocal", raw.get("captionFrame"))
            if isinstance(explicit_frame, int) and not isinstance(explicit_frame, bool):
                add_local(shot, explicit_frame, "caption_readability", "explicit caption frame")
            else:
                add_local(shot, midpoint, "caption_readability", "caption readability")

        if "reveal_moments" in allowed_categories and (
            template == "reveal"
            or _value_present(raw.get("reveal"))
            or _value_present(raw.get("revealMoment"))
            or "reveal" in str(shot.shot_id).lower()
            or "reveal" in _lower(raw.get("title"))
        ):
            add_local(
                shot,
                _local_fraction(duration, 0.75),
                "reveal_moments",
                "reveal moment",
            )

        if "high_complexity_scenes" in allowed_categories:
            explicit_complexity = raw.get("complexity")
            high = (
                _value_present(raw.get("highComplexity")) or _lower(explicit_complexity) == "high"
            )
            if not high:
                high = _complexity(raw) >= float(complexity_threshold)
            if high:
                add_local(
                    shot,
                    midpoint,
                    "high_complexity_scenes",
                    f"high-complexity scene (score {round(_complexity(raw), 2)})",
                )

    recommendations: list[dict[str, Any]] = []
    for frame in sorted(entries):
        entry = entries[frame]
        recommendations.append(
            {
                "frame": frame,
                "shot_id": entry["shot_id"],
                "shot_index": entry["shot_index"],
                "template_id": entry["template_id"],
                "local_frame": entry["local_frame"],
                "categories": sorted(entry["categories"]),
                "reasons": list(entry["reasons"]),
                "explicit": bool(entry["explicit"]),
            }
        )
    category_frames: dict[str, list[int]] = {name: [] for name in REVIEW_CATEGORIES}
    for item in recommendations:
        for category in item["categories"]:
            if category in category_frames:
                category_frames[category].append(item["frame"])
    explicit_preserved = sorted(
        {
            int(value)
            for value in list(explicit_frames)
            + list(existing_selected_frames)
            + ([int(v) for v in policy_frames] if isinstance(policy_frames, list) else [])
        }
    )
    return {
        "schema_version": REVIEW_PLANNING_SCHEMA_VERSION,
        "planning_kind": "visual_review",
        "production_id": payload.get("id"),
        "production_title": payload.get("title"),
        "timeline": {
            "fps": timeline.fps,
            "width": timeline.width,
            "height": timeline.height,
            "duration_frames": timeline.duration_in_frames,
            "shot_count": len(timeline.shots),
        },
        "policy": {
            "source": "explicit_or_production_policy" if active_policy else "default",
            "policy_present": bool(active_policy),
            "categories": sorted(allowed_categories),
            "complexity_threshold": float(complexity_threshold),
            "include_first_final": bool(include_first_final),
            "arbitrary_frame_limit": None,
        },
        "categories_supported": list(REVIEW_CATEGORIES),
        "category_frames": category_frames,
        "selected_frames": [item["frame"] for item in recommendations],
        "selected_count": len(recommendations),
        "recommendations": recommendations,
        "explicit_frames_preserved": explicit_preserved,
        "duplicates_eliminated": max(0, raw_candidate_count - len(recommendations)),
        "automatic_approval": False,
        "read_only": True,
    }


def plan_motion_review(
    production: Mapping[str, Any] | Path | str,
    *,
    explicit_ranges: Sequence[tuple[int, int]] = (),
    policy: Mapping[str, Any] | None = None,
    fps: int | None = None,
) -> dict[str, Any]:
    """Identify and merge frame ranges requiring motion verification.

    The existing pipeline exposes single-frame stills and a full Stage 6
    production render, not a partial-range video preview command. The plan is
    therefore explicit about unsupported preview execution and never claims
    motion quality from stills.
    """
    payload = _load_production(production)
    timeline = _timeline(payload)
    raw_shots = _shot_raw_shots(payload)
    raw_by_id = {str(shot.get("id")): shot for shot in raw_shots if shot.get("id")}
    active_policy = _policy(payload, policy)
    transition_half = max(1, int(fps or timeline.fps) // 2)
    raw_ranges: list[dict[str, Any]] = []

    def add_range(
        start: int,
        end: int,
        category: str,
        reason: str,
        shot_ids: Sequence[str] = (),
    ) -> None:
        if end < start:
            return
        start = max(0, min(int(start), timeline.duration_in_frames - 1))
        end = max(0, min(int(end), timeline.duration_in_frames - 1))
        if end < start:
            return
        raw_ranges.append(
            {
                "start_frame": start,
                "end_frame": end,
                "categories": {category},
                "reasons": [reason],
                "shot_ids": set(str(item) for item in shot_ids if item),
            }
        )

    for index, shot in enumerate(timeline.shots):
        raw = raw_by_id.get(str(shot.shot_id), raw_shots[index] if index < len(raw_shots) else {})
        start = int(shot.start_frame)
        end = int(shot.end_frame)
        template = _lower(raw.get("template") or shot.template_id)

        if _fast_motion(raw):
            motion_start = raw.get("motionStartFrame")
            motion_duration = raw.get("motionDurationInFrames")
            if (
                isinstance(motion_start, int)
                and not isinstance(motion_start, bool)
                and isinstance(motion_duration, int)
                and not isinstance(motion_duration, bool)
                and motion_duration > 0
            ):
                range_start = start + max(0, motion_start)
                range_end = min(end, range_start + motion_duration - 1)
            else:
                range_start, range_end = start, end
            add_range(
                range_start,
                range_end,
                "fast_movement",
                "fast character or shot movement",
                (shot.shot_id,),
            )

        if _camera_motion(raw):
            add_range(
                start,
                end,
                "camera_changes",
                "camera movement metadata present",
                (shot.shot_id,),
            )

        if _character_interaction(raw):
            add_range(
                start,
                end,
                "character_interaction",
                "multiple characters or interaction metadata",
                (shot.shot_id,),
            )

        if template == "transition" or _has_any_truthy(
            raw, ("transitionIn", "transitionOut", "transition")
        ):
            add_range(start, end, "transitions", "transition shot", (shot.shot_id,))

        if _object_manipulation(raw):
            add_range(
                start,
                end,
                "object_manipulation",
                "object manipulation metadata or animated props",
                (shot.shot_id,),
            )

        if _has_any_truthy(raw, _TIMING_KEYS):
            add_range(
                start,
                end,
                "timing_sensitive_actions",
                "timing-sensitive action metadata",
                (shot.shot_id,),
            )

        if _audio_sync_relevant(raw):
            add_range(
                start,
                end,
                "audio_synchronization",
                "audio sync, dialogue, or cue metadata",
                (shot.shot_id,),
            )

        if index > 0:
            previous = timeline.shots[index - 1]
            previous_raw = raw_by_id.get(
                str(previous.shot_id),
                raw_shots[index - 1] if index - 1 < len(raw_shots) else {},
            )
            backdrop_changed = _text(previous_raw.get("backdrop")) != _text(
                raw.get("backdrop")
            ) and (bool(_text(previous_raw.get("backdrop"))) or bool(_text(raw.get("backdrop"))))
            scene_changed = (
                previous_raw.get("scene") is not None
                and raw.get("scene") is not None
                and previous_raw.get("scene") != raw.get("scene")
            )
            explicit_transition = _has_any_truthy(
                raw, ("transitionIn", "transitionOut", "transition")
            ) or _has_any_truthy(previous_raw, ("transitionOut", "transition"))
            if backdrop_changed or scene_changed or explicit_transition:
                transition_len = raw.get("transitionDurationInFrames")
                if not (
                    isinstance(transition_len, int)
                    and not isinstance(transition_len, bool)
                    and transition_len > 0
                ):
                    transition_len = transition_half * 2
                cut = int(shot.start_frame)
                before = max(int(previous.start_frame), cut - transition_len // 2)
                after = min(int(shot.end_frame), cut + transition_len - transition_len // 2 - 1)
                add_range(
                    before,
                    after,
                    "transitions",
                    "shot/scene transition boundary",
                    (previous.shot_id, shot.shot_id),
                )

    for supplied in explicit_ranges:
        if len(supplied) != 2:
            raise ValueError("explicit motion range must be (start_frame, end_frame)")
        start, end = int(supplied[0]), int(supplied[1])
        if start < 0 or end < start or end >= timeline.duration_in_frames:
            raise ValueError(
                f"motion range {start}-{end} is outside [0, {timeline.duration_in_frames - 1}]"
            )
        located_start, _ = timeline.locate(start)
        located_end, _ = timeline.locate(end)
        add_range(
            start,
            end,
            "explicit_requested",
            "explicitly requested motion range",
            (located_start.shot_id, located_end.shot_id),
        )

    merged: list[dict[str, Any]] = []
    for item in sorted(
        raw_ranges, key=lambda entry: (int(entry["start_frame"]), int(entry["end_frame"]))
    ):
        if merged and int(item["start_frame"]) <= int(merged[-1]["end_frame"]) + 1:
            target = merged[-1]
            target["end_frame"] = max(int(target["end_frame"]), int(item["end_frame"]))
            target["categories"].update(item["categories"])
            for reason in item["reasons"]:
                if reason not in target["reasons"]:
                    target["reasons"].append(reason)
            target["shot_ids"].update(item["shot_ids"])
            continue
        merged.append(dict(item))

    ranges: list[dict[str, Any]] = []
    for item in merged:
        start = int(item["start_frame"])
        end = int(item["end_frame"])
        ranges.append(
            {
                "start_frame": start,
                "end_frame": end,
                "frame_count": end - start + 1,
                "categories": sorted(item["categories"]),
                "reasons": list(item["reasons"]),
                "shot_ids": sorted(item["shot_ids"]),
                "preview_supported": False,
                "preview_command": None,
                "note": "Existing renderer has no partial-range video preview command; "
                "verify motion only with a real preview/final render, not stills.",
            }
        )
    coverage_frames = sum(int(item["frame_count"]) for item in ranges)
    coverage_fraction = (
        round(coverage_frames / timeline.duration_in_frames, 6)
        if timeline.duration_in_frames > 0
        else 0.0
    )
    require_full = bool(
        active_policy.get("require_full_preview")
        or active_policy.get("fullPreview")
        or active_policy.get("full_preview")
    )
    full_reasons: list[str] = []
    if require_full:
        full_reasons.append("production review policy requires full preview")
    if coverage_fraction >= 0.5:
        full_reasons.append(f"targeted ranges cover {coverage_fraction:.1%} of the production")
    if len({shot for item in ranges for shot in item["shot_ids"]}) >= max(
        3, len(timeline.shots) // 2
    ) and any("transitions" in item["categories"] for item in ranges):
        full_reasons.append(
            "continuity across multiple transitions/actions requires a full preview"
        )
    static_frames = sorted(
        {frame for item in ranges for frame in (int(item["start_frame"]), int(item["end_frame"]))}
    )
    return {
        "schema_version": REVIEW_PLANNING_SCHEMA_VERSION,
        "planning_kind": "motion_review",
        "production_id": payload.get("id"),
        "timeline": {
            "fps": timeline.fps,
            "width": timeline.width,
            "height": timeline.height,
            "duration_frames": timeline.duration_in_frames,
            "shot_count": len(timeline.shots),
        },
        "categories_supported": list(MOTION_CATEGORIES),
        "raw_range_count": len(raw_ranges),
        "merged_range_count": len(ranges),
        "ranges": ranges,
        "merged_ranges": ranges,
        "coverage_frames": coverage_frames,
        "coverage_fraction": coverage_fraction,
        "targeted_preview_before_full": True,
        "targeted_previews": {
            "supported": False,
            "commands": [],
            "reason": "No partial-range preview command is wired in the existing renderer.",
        },
        "full_preview": {
            "recommended": bool(full_reasons),
            "reasons": full_reasons,
            "supported": False,
            "command": None,
            "note": "Full final rendering remains Stage 6 workflow finalize after still "
            "approval and validated audio handoff; no separate full preview CLI is wired.",
        },
        "suggested_static_check_frames": static_frames,
        "stills_do_not_verify_motion": True,
        "motion_quality_claimed": False,
        "automatic_approval": False,
        "read_only": True,
    }


def plan_contact_sheet_workflow(
    production: Mapping[str, Any] | Path | str,
    *,
    explicit_frames: Sequence[int] = (),
    existing_selected_frames: Sequence[int] = (),
    policy: Mapping[str, Any] | None = None,
    stage3_frames: Sequence[int] = (),
    stage3_status: str | None = None,
    review_status: str | None = None,
    approval_counts: Mapping[str, Any] | None = None,
    approved_frames: Sequence[int] = (),
    pending_frames: Sequence[int] = (),
    stale_frames: Sequence[int] = (),
    rejected_frames: Sequence[int] = (),
    review_root: str | None = None,
    ledger_path: str | None = None,
    contact_sheet_report_path: str | None = None,
    contact_sheet_report: Mapping[str, Any] | None = None,
    page_map: Mapping[int, int] | None = None,
    page_count: int | None = None,
    tiles_per_page: int = 12,
) -> dict[str, Any]:
    """Compact contact-sheet-first workflow plan reusing existing cache/ledger."""
    visual_plan = plan_visual_review(
        production,
        explicit_frames=explicit_frames,
        existing_selected_frames=existing_selected_frames,
        policy=policy,
    )
    existing_stage3 = sorted({int(frame) for frame in stage3_frames})
    existing_set = set(existing_stage3)
    planned_frames = [int(frame) for frame in visual_plan["selected_frames"]]
    missing_frames = [frame for frame in planned_frames if frame not in existing_set]
    pending_set = {int(frame) for frame in pending_frames}
    stale_set = {int(frame) for frame in stale_frames}
    rejected_set = {int(frame) for frame in rejected_frames}
    approved_set = {int(frame) for frame in approved_frames}
    changed_review_frames = sorted(pending_set | stale_set | rejected_set)
    counts = _mapping(approval_counts)
    sheet = _mapping(contact_sheet_report)
    pages_reused = sheet.get("pages_reused")
    pages_rebuilt = sheet.get("pages_rebuilt")
    page_cache = _mapping(sheet.get("page_cache"))
    if pages_reused is None and isinstance(page_cache.get("pages_reused"), int):
        pages_reused = page_cache["pages_reused"]
    if pages_rebuilt is None and isinstance(page_cache.get("pages_rebuilt"), int):
        pages_rebuilt = page_cache["pages_rebuilt"]
    sheet_present = bool(contact_sheet_report_path)
    sheet_reused = bool(sheet.get("reused")) if sheet else False
    pages: dict[int, int] = {}
    if page_map:
        pages.update({int(frame): int(page) for frame, page in page_map.items()})
    if not pages and existing_stage3:
        per_page = max(1, int(tiles_per_page))
        pages = {frame: (index // per_page) + 1 for index, frame in enumerate(existing_stage3)}
    resolution_pages: dict[int, list[int]] = {}
    for frame in changed_review_frames:
        page_index = pages.get(frame)
        if page_index is not None:
            resolution_pages.setdefault(int(page_index), []).append(frame)
    affected_pages = [
        {
            "page_index": page_index,
            "frames": sorted(frames),
            "reason": "pending_or_stale_review_frames",
            "targeted_rebuild_only_if_page_content_changes": True,
        }
        for page_index, frames in sorted(resolution_pages.items())
    ]
    sheet_needed = (not sheet_present) or bool(missing_frames)
    return {
        "schema_version": REVIEW_PLANNING_SCHEMA_VERSION,
        "planning_kind": "contact_sheet_first_workflow",
        "production_id": visual_plan.get("production_id"),
        "visual_plan": visual_plan,
        "existing_verified_artifacts": {
            "stage3_status": stage3_status,
            "review_status": review_status,
            "review_root": review_root,
            "ledger_path": ledger_path,
            "ledger_present": bool(ledger_path and Path(ledger_path).is_file()),
            "contact_sheet_report_path": contact_sheet_report_path,
            "contact_sheet_present": sheet_present,
            "contact_sheet_reused": sheet_reused,
            "review_pages_reused": pages_reused,
            "review_pages_rebuilt": pages_rebuilt,
            "page_cache_lookup_ms": page_cache.get("lookup_ms"),
            "page_cache_verification_ms": page_cache.get("verification_ms"),
        },
        "initial_contact_sheets": {
            "needed": sheet_needed,
            "present": sheet_present,
            "reused": sheet_reused,
            "page_count": page_count
            if page_count is not None
            else (len(sheet.get("pages") or []) if isinstance(sheet.get("pages"), list) else None),
            "priority": "existing_verified_artifacts_then_contact_sheet_before_motion_preview",
        },
        "missing_or_stale_reviews": {
            "review_status": review_status,
            "pending_frames": sorted(pending_set),
            "stale_frames": sorted(stale_set),
            "rejected_frames": sorted(rejected_set),
            "missing_selected_frames": missing_frames,
            "stale_review": bool(stale_set),
            "counts": counts,
        },
        "incremental_changed_frame_regeneration": {
            "frames_requiring_stills": missing_frames,
            "existing_stage3_frames": existing_stage3,
            "changed_or_pending_review_frames": changed_review_frames,
            "preserve_existing_stills": bool(existing_stage3),
            "reuse_incremental_still_cache": True,
            "reuse_review_page_cache": True,
        },
        "targeted_affected_pages": {
            "affected_pages": affected_pages,
            "rebuild_scope": "only pages whose tile inputs changed",
        },
        "preserved_approvals": {
            "approved_frames": sorted(approved_set),
            "approved_count": len(approved_set),
            "preserve_valid_approvals": True,
            "approval_identity_version": "2.0",
        },
        "automatic_approval": False,
        "requires_human_decision": True,
        "read_only": True,
    }
