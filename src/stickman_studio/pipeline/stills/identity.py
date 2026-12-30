"""Versioned shot-level still identity for Stage 7.6.3 incremental reuse."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, ensure_dir
from ..manifest import canonical_sha256
from .models import (
    STILLS_IDENTITY_VERSION,
    STILLS_SCHEMA_VERSION,
    StillsPlan,
    ToolchainFingerprint,
)

STILL_IDENTITY_NAMESPACE = "stickman-stills-v3"
STILL_CACHE_IDENTITY_VERSION = STILLS_IDENTITY_VERSION
MODE_SHOT_LOCAL = "shot-local"
MODE_WHOLE_PRODUCTION = "whole-production-conservative"
MODE_LEGACY = "legacy-whole-production"
SAFE_COMPOSITIONS = frozenset({"StudioPreview", "StudioFilm"})

_DEPENDENCY_REASON_LABELS = (
    ("remotion_source_tree_sha256", "remotion_source_changed"),
    ("remotion_config_sha256", "remotion_config_changed"),
    ("public_asset_tree_sha256", "public_asset_changed"),
    ("external_composition_sources_sha256", "external_composition_changed"),
    ("fonts_sha256", "font_changed"),
    ("system_fonts_sha256", "system_font_changed"),
    ("package_json_sha256", "package_changed"),
    ("package_lock_sha256", "package_changed"),
    ("graphics_profile", "graphics_settings_changed"),
    ("graphics_output_policy", "graphics_settings_changed"),
    ("dependency_complete", "dependency_incomplete"),
)


@dataclass(frozen=True)
class StillFrameIdentity:
    payload: dict[str, Any]
    still_identity_sha256: str
    shot_identity_sha256: str
    dependency_identity_sha256: str
    mode: str
    dependency_complete: bool
    missing_dependencies: tuple[str, ...]


def _references(shot: dict[str, Any]) -> tuple[dict[str, Any], list[str], dict[str, Any]]:
    character_ids: set[str] = set()
    placements = shot.get("characters")
    if isinstance(placements, list):
        for placement in placements:
            if isinstance(placement, dict) and isinstance(
                placement.get("characterId"), str
            ):
                character_ids.add(str(placement["characterId"]))
    dialogue = shot.get("dialogue")
    if isinstance(dialogue, list):
        for cue in dialogue:
            if isinstance(cue, dict) and isinstance(cue.get("speakerId"), str):
                character_ids.add(str(cue["speakerId"]))
    focus = shot.get("focusCharacterId")
    if isinstance(focus, str) and focus:
        character_ids.add(focus)
    props_raw = shot.get("props")
    prop_ids: list[str] = []
    if isinstance(props_raw, list):
        for placement in props_raw:
            if isinstance(placement, dict) and isinstance(placement.get("propId"), str):
                prop_ids.append(str(placement["propId"]))
    return (
        {"referenced_ids": sorted(character_ids)},
        sorted(set(prop_ids)),
        {
            "placements": placements if isinstance(placements, list) else [],
            "dialogue": dialogue if isinstance(dialogue, list) else [],
            "focus_character_id": focus if isinstance(focus, str) else None,
        },
    )


def _timeline_signature(payload: dict[str, Any]) -> dict[str, Any]:
    shots = payload.get("shots")
    entries: list[dict[str, Any]] = []
    if isinstance(shots, list):
        for shot in shots:
            if isinstance(shot, dict):
                entries.append(
                    {
                        "id": shot.get("id"),
                        "durationInFrames": shot.get("durationInFrames"),
                    }
                )
    return {
        "fps": payload.get("fps"),
        "width": payload.get("width"),
        "height": payload.get("height"),
        "shots": entries,
        "sha256": canonical_sha256(entries),
    }


def _shot_for(plan: StillsPlan, shot_id: str) -> dict[str, Any] | None:
    shots = plan.production_payload.get("shots")
    if not isinstance(shots, list):
        return None
    for shot in shots:
        if isinstance(shot, dict) and shot.get("id") == shot_id:
            return shot
    return None


def _identity_mode(
    plan: StillsPlan, toolchain: ToolchainFingerprint
) -> tuple[str, list[str]]:
    reasons: list[str] = []
    if not plan.production_payload:
        return MODE_LEGACY, ["production_payload_missing"]
    if plan.composition not in SAFE_COMPOSITIONS:
        reasons.append("unsupported_composition")
    safety = toolchain.timeline_safety
    if isinstance(safety, dict):
        if safety.get("safe") is False:
            reasons.extend(str(item) for item in safety.get("reasons", []))
            if not any(item for item in safety.get("reasons", [])):
                reasons.append("timeline_safety_unverified")
    if reasons:
        return MODE_WHOLE_PRODUCTION, sorted(set(reasons))
    return MODE_SHOT_LOCAL, []


def build_still_identity(
    plan: StillsPlan,
    target: Any,
    toolchain: ToolchainFingerprint,
) -> StillFrameIdentity:
    """Build a versioned identity using shot-local scope only when proven safe."""
    shot = _shot_for(plan, str(target.shot_id))
    mode, mode_reasons = _identity_mode(plan, toolchain)
    if shot is None and mode != MODE_LEGACY:
        mode = MODE_WHOLE_PRODUCTION
        mode_reasons = sorted(set(mode_reasons + ["shot_payload_missing"]))
    shot_payload = dict(shot) if isinstance(shot, dict) else {}
    production = plan.production_payload if isinstance(plan.production_payload, dict) else {}
    characters_raw = production.get("characters")
    characters = characters_raw if isinstance(characters_raw, dict) else {}
    refs_meta, prop_ids, raw_refs = _references(shot_payload)
    referenced_ids = list(refs_meta["referenced_ids"])
    character_definitions = {
        character_id: characters.get(character_id) for character_id in referenced_ids
    }
    missing_characters = [
        character_id
        for character_id in referenced_ids
        if character_id not in characters
    ]
    deps = toolchain.dependencies
    deps_dict = deps.to_dict() if deps is not None else None
    dependency_complete = bool(deps is not None and deps.dependency_complete)
    missing_dependencies = (
        tuple(deps.missing_dependencies)
        if deps is not None
        else ("dependency_fingerprint_missing",)
    )
    toolchain_dict = toolchain.to_dict()
    dependency_payload = {
        "dependencies": deps_dict,
        "toolchain": toolchain_dict,
    }
    dependency_identity_sha256 = canonical_sha256(dependency_payload)
    geometry = {
        "width": int(target.expected_width),
        "height": int(target.expected_height),
        "fps": int(plan.fps),
        "scale": 1.0,
    }
    global_visual = {
        "production_id": str(production.get("id", plan.production_id)),
        "title": production.get("title"),
        "subtitle": production.get("subtitle"),
        "background_color": production.get("backgroundColor"),
    }
    if production.get("renderer") is not None:
        global_visual["renderer"] = production.get("renderer")
    shot_fields = {
        "shot_payload": shot_payload,
        "referenced_characters": character_definitions,
        "missing_character_ids": missing_characters,
        "referenced_props": prop_ids,
        "captions_titles": {
            "title": shot_payload.get("title"),
            "subtitle": shot_payload.get("subtitle"),
            "caption": shot_payload.get("caption"),
            "dialogue": raw_refs.get("dialogue"),
        },
        "camera_backdrop": {
            "backdrop": shot_payload.get("backdrop"),
            "params": shot_payload.get("params"),
            "accent": shot_payload.get("accent"),
            "focus_character_id": shot_payload.get("focusCharacterId"),
        },
        "template_id": str(target.template_id),
        "shot_id": str(target.shot_id),
    }
    local_timing: dict[str, Any] = {
        "shot_id": str(target.shot_id),
        "local_frame": int(target.local_frame),
        "fps": int(plan.fps),
        "duration_in_frames": shot_payload.get("durationInFrames"),
    }
    timeline_signature = _timeline_signature(production)
    if mode != MODE_SHOT_LOCAL:
        timeline_scope: dict[str, Any] = {
            "absolute_frame": int(target.frame),
            "shot_index": int(target.shot_index),
            "whole_production_sha256": plan.production_sha256,
            "timeline": timeline_signature,
        }
    else:
        timeline_scope = {
            "absolute_frame": None,
            "shot_index": None,
            "whole_production_sha256": None,
            "timeline": None,
        }
    shot_semantic_payload = {
        "identity_version": STILLS_IDENTITY_VERSION,
        "schema_version": STILLS_SCHEMA_VERSION,
        "mode": mode,
        "mode_reasons": mode_reasons,
        "composition": plan.composition,
        "production_id": plan.production_id,
        "image_format": plan.image_format,
        "geometry": geometry,
        "seeds": {
            "production_id": str(production.get("id", plan.production_id)),
            "shot_id": str(target.shot_id),
            "seed_namespace": "production.id:shot.id",
        },
        "global_visual": global_visual,
        "shot_fields": shot_fields,
        "local_timing": local_timing,
        "timeline_scope": timeline_scope,
    }
    shot_identity_sha256 = canonical_sha256(shot_semantic_payload)
    payload: dict[str, Any] = {
        "namespace": STILL_IDENTITY_NAMESPACE,
        "identity_version": STILLS_IDENTITY_VERSION,
        "still_identity_mode": mode,
        "mode_reasons": mode_reasons,
        "composition": plan.composition,
        "production_id": plan.production_id,
        "image_format": plan.image_format,
        "geometry": geometry,
        "global_visual": global_visual,
        "shot_fields": shot_fields,
        "local_timing": local_timing,
        "timeline_scope": timeline_scope,
        "shot_identity_sha256": shot_identity_sha256,
        "dependency_identity_sha256": dependency_identity_sha256,
        "dependency_complete": dependency_complete,
        "missing_dependencies": list(missing_dependencies),
        "dependency_payload": dependency_payload,
    }
    still_sha = canonical_sha256(
        {
            "namespace": STILL_IDENTITY_NAMESPACE,
            "identity_version": STILLS_IDENTITY_VERSION,
            "payload": payload,
        }
    )
    return StillFrameIdentity(
        payload=payload,
        still_identity_sha256=still_sha,
        shot_identity_sha256=shot_identity_sha256,
        dependency_identity_sha256=dependency_identity_sha256,
        mode=mode,
        dependency_complete=dependency_complete,
        missing_dependencies=missing_dependencies,
    )


def still_cache_key_for_identity(identity: StillFrameIdentity) -> str:
    return canonical_sha256(
        {
            "namespace": STILL_IDENTITY_NAMESPACE,
            "cache_identity_version": STILL_CACHE_IDENTITY_VERSION,
            "still_identity_sha256": identity.still_identity_sha256,
            "shot_identity_sha256": identity.shot_identity_sha256,
            "dependency_identity_sha256": identity.dependency_identity_sha256,
        }
    )


def _as_dict(value: Any) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


def compare_still_identities(
    previous: dict[str, Any] | None, current: dict[str, Any]
) -> list[str]:
    """Explain why a still identity changed for per-shot invalidation reporting."""
    if not isinstance(previous, dict):
        return ["new_or_unseen_still"]
    reasons: set[str] = set()
    if previous.get("still_identity_mode") != current.get("still_identity_mode"):
        reasons.add("identity_mode_changed")
    if previous.get("composition") != current.get("composition"):
        reasons.add("composition_changed")
    if previous.get("image_format") != current.get("image_format"):
        reasons.add("image_format_changed")
    if previous.get("geometry") != current.get("geometry"):
        prev_geo = _as_dict(previous.get("geometry"))
        cur_geo = _as_dict(current.get("geometry"))
        if prev_geo.get("width") != cur_geo.get("width") or prev_geo.get(
            "height"
        ) != cur_geo.get("height"):
            reasons.add("resolution_changed")
        if prev_geo.get("fps") != cur_geo.get("fps"):
            reasons.add("fps_changed")
        if prev_geo.get("scale") != cur_geo.get("scale"):
            reasons.add("scale_changed")
    if previous.get("global_visual") != current.get("global_visual"):
        reasons.add("global_visual_changed")
    prev_dep = _as_dict(previous.get("dependency_payload"))
    cur_dep = _as_dict(current.get("dependency_payload"))
    if prev_dep or cur_dep:
        prev_deps = _as_dict(prev_dep.get("dependencies"))
        cur_deps = _as_dict(cur_dep.get("dependencies"))
        if prev_deps or cur_deps:
            for key, label in _DEPENDENCY_REASON_LABELS:
                if prev_deps.get(key) != cur_deps.get(key):
                    reasons.add(label)
        prev_tc = _as_dict(prev_dep.get("toolchain"))
        cur_tc = _as_dict(cur_dep.get("toolchain"))
        if prev_tc or cur_tc:
            for key, label in (
                ("node_version", "toolchain_changed"),
                ("remotion_version", "toolchain_changed"),
                ("remotion_cli_version", "toolchain_changed"),
                ("renderer_source_tree_sha256", "renderer_source_changed"),
                ("browser", "browser_changed"),
                ("platform_name", "platform_changed"),
                ("machine", "platform_changed"),
                ("timeline_safety", "timeline_safety_changed"),
            ):
                if prev_tc.get(key) != cur_tc.get(key):
                    reasons.add(label)
    prev_shot = _as_dict(previous.get("shot_fields"))
    cur_shot = _as_dict(current.get("shot_fields"))
    if prev_shot or cur_shot:
        prev_payload = prev_shot.get("shot_payload")
        cur_payload = cur_shot.get("shot_payload")
        if prev_payload != cur_payload:
            reasons.add("shot_content_changed")
            prev_shot_payload = _as_dict(prev_payload)
            cur_shot_payload = _as_dict(cur_payload)
            if prev_shot_payload.get("characters") != cur_shot_payload.get("characters"):
                reasons.add("character_placement_changed")
            if prev_shot_payload.get("dialogue") != cur_shot_payload.get("dialogue") or any(
                prev_shot_payload.get(key) != cur_shot_payload.get(key)
                for key in ("title", "subtitle", "caption")
            ):
                reasons.add("caption_or_dialogue_changed")
            if prev_shot_payload.get("template") != cur_shot_payload.get("template"):
                reasons.add("template_changed")
            if prev_shot_payload.get("durationInFrames") != cur_shot_payload.get(
                "durationInFrames"
            ):
                reasons.add("shot_duration_changed")
            if prev_shot_payload.get("backdrop") != cur_shot_payload.get(
                "backdrop"
            ) or prev_shot_payload.get("params") != cur_shot_payload.get("params"):
                reasons.add("camera_or_backdrop_changed")
            if prev_shot_payload.get("props") != cur_shot_payload.get("props"):
                reasons.add("prop_placement_changed")
        if prev_shot.get("referenced_characters") != cur_shot.get(
            "referenced_characters"
        ) or prev_shot.get("missing_character_ids") != cur_shot.get(
            "missing_character_ids"
        ):
            reasons.add("shared_character_changed")
        if prev_shot.get("referenced_props") != cur_shot.get("referenced_props"):
            reasons.add("prop_changed")
        if prev_shot.get("template_id") != cur_shot.get("template_id"):
            reasons.add("template_changed")
        if prev_shot.get("shot_id") != cur_shot.get("shot_id"):
            reasons.add("shot_identity_changed")
    if previous.get("local_timing") != current.get("local_timing"):
        prev_timing = _as_dict(previous.get("local_timing"))
        cur_timing = _as_dict(current.get("local_timing"))
        if prev_timing.get("shot_id") != cur_timing.get("shot_id"):
            reasons.add("shot_identity_changed")
        if prev_timing.get("local_frame") != cur_timing.get("local_frame"):
            reasons.add("frame_timing_changed")
        if prev_timing.get("duration_in_frames") != cur_timing.get("duration_in_frames"):
            reasons.add("shot_duration_changed")
    if previous.get("timeline_scope") != current.get("timeline_scope"):
        prev_scope = _as_dict(previous.get("timeline_scope"))
        cur_scope = _as_dict(current.get("timeline_scope"))
        if prev_scope.get("whole_production_sha256") != cur_scope.get(
            "whole_production_sha256"
        ) or prev_scope.get("timeline") != cur_scope.get("timeline"):
            reasons.add("whole_production_or_timeline_changed")
        if prev_scope.get("absolute_frame") != cur_scope.get("absolute_frame"):
            reasons.add("absolute_frame_changed")
        if prev_scope.get("shot_index") != cur_scope.get("shot_index"):
            reasons.add("shot_index_changed")
    if not reasons and previous.get("shot_identity_sha256") != current.get(
        "shot_identity_sha256"
    ):
        reasons.add("shot_identity_changed")
    if not reasons and previous.get("dependency_identity_sha256") != current.get(
        "dependency_identity_sha256"
    ):
        reasons.add("dependency_changed")
    return sorted(reasons)


def build_identity_coverage(
    plan: StillsPlan, toolchain: ToolchainFingerprint
) -> dict[str, Any]:
    mode, mode_reasons = _identity_mode(plan, toolchain)
    deps = toolchain.dependencies
    deps_dict = deps.to_dict() if deps is not None else {}
    return {
        "schema_version": STILLS_IDENTITY_VERSION,
        "namespace": STILL_IDENTITY_NAMESPACE,
        "identity_mode": mode,
        "mode_reasons": mode_reasons,
        "dependency_complete": bool(deps is not None and deps.dependency_complete),
        "missing_dependencies": list(deps.missing_dependencies) if deps is not None else [
            "dependency_fingerprint_missing"
        ],
        "remotion_source_tree_sha256": deps_dict.get("remotion_source_tree_sha256"),
        "public_asset_tree_sha256": deps_dict.get("public_asset_tree_sha256"),
        "external_composition_sources_sha256": deps_dict.get(
            "external_composition_sources_sha256"
        ),
        "fonts_sha256": deps_dict.get("fonts_sha256"),
        "system_fonts_sha256": deps_dict.get("system_fonts_sha256"),
        "system_font_file_count": deps_dict.get("system_font_file_count", 0),
        "package_json_sha256": deps_dict.get("package_json_sha256"),
        "package_lock_sha256": deps_dict.get("package_lock_sha256"),
        "graphics_profile": deps_dict.get("graphics_profile"),
        "graphics_output_policy": deps_dict.get("graphics_output_policy"),
        "timeline_safety": toolchain.timeline_safety,
    }


def _identity_index_path(cache_dir: Path, production_id: str) -> Path:
    slug = canonical_sha256({"production_id": production_id})[:24]
    return cache_dir / "identity-index" / f"{slug}.json"


def load_identity_index(cache_dir: Path, production_id: str) -> dict[str, Any] | None:
    path = _identity_index_path(cache_dir, production_id)
    if not path.is_file():
        return None
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if (
        not isinstance(raw, dict)
        or raw.get("schema_version") != STILLS_IDENTITY_VERSION
        or raw.get("namespace") != STILL_IDENTITY_NAMESPACE
        or raw.get("production_id") != production_id
        or not isinstance(raw.get("stills"), dict)
    ):
        return None
    return raw


def save_identity_index(
    cache_dir: Path,
    production_id: str,
    stills: dict[str, dict[str, Any]],
) -> None:
    path = _identity_index_path(cache_dir, production_id)
    ensure_dir(path.parent)
    atomic_write_json(
        path,
        {
            "schema_version": STILLS_IDENTITY_VERSION,
            "namespace": STILL_IDENTITY_NAMESPACE,
            "production_id": production_id,
            "stills": stills,
        },
    )
