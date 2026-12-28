"""Build the Flexora StudioProduction, ProductionSpec and shot manifest (production-local only)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from flexora_script import (
    DURATION,
    FPS,
    H,
    PROJECT_ID,
    SCENES,
    SELECTED_REVIEW_FRAMES,
    SUBTITLE,
    TITLE,
    TOTAL_FRAMES,
    W,
    scene_start_frame,
)

ROOT = Path(__file__).resolve().parent

NAVY_OUTLINE = "#06101C"

characters: dict[str, Any] = {
    "customerA": {
        "libraryId": "hero",
        "name": "Aisha (Customer)",
        "accessory": "scarf",
        "palette": {
            "body": "#D9A77E",
            "skin": "#F2C9A2",
            "accent": "#19D3C5",
            "outline": NAVY_OUTLINE,
        },
        "headShape": "round",
        "scale": 1.0,
        "defaultPose": "stand",
        "defaultExpression": "happy",
        "defaultMotion": "idle",
    },
    "customerB": {
        "libraryId": "partner",
        "name": "Daniel (Customer)",
        "accessory": "cap",
        "palette": {
            "body": "#C99872",
            "skin": "#E3B48C",
            "accent": "#5AA9FF",
            "outline": NAVY_OUTLINE,
        },
        "headShape": "round",
        "scale": 1.0,
        "defaultPose": "stand",
        "defaultExpression": "neutral",
        "defaultMotion": "idle",
    },
    "customerC": {
        "libraryId": "wanderer",
        "name": "Mira (Customer)",
        "accessory": "none",
        "palette": {
            "body": "#D2A27B",
            "skin": "#EDC09A",
            "accent": "#C084FC",
            "outline": NAVY_OUTLINE,
        },
        "headShape": "square",
        "scale": 1.0,
        "defaultPose": "stand",
        "defaultExpression": "neutral",
        "defaultMotion": "idle",
    },
    "staffA": {
        "libraryId": "worker",
        "name": "Sam (Team)",
        "accessory": "cap",
        "palette": {
            "body": "#D3A37C",
            "skin": "#EEC29C",
            "accent": "#12B8AD",
            "outline": NAVY_OUTLINE,
        },
        "headShape": "round",
        "scale": 1.0,
        "defaultPose": "stand",
        "defaultExpression": "happy",
        "defaultMotion": "idle",
    },
    "staffB": {
        "libraryId": "partner",
        "name": "Nadia (Team)",
        "accessory": "scarf",
        "palette": {
            "body": "#D6A67F",
            "skin": "#F0C6A0",
            "accent": "#19D3C5",
            "outline": NAVY_OUTLINE,
        },
        "headShape": "round",
        "scale": 1.0,
        "defaultPose": "stand",
        "defaultExpression": "happy",
        "defaultMotion": "idle",
    },
    "staffC": {
        "libraryId": "rival",
        "name": "Ravi (Team)",
        "accessory": "none",
        "palette": {
            "body": "#CFA079",
            "skin": "#E9BC96",
            "accent": "#0E9F97",
            "outline": NAVY_OUTLINE,
        },
        "headShape": "round",
        "scale": 1.0,
        "defaultPose": "stand",
        "defaultExpression": "happy",
        "defaultMotion": "idle",
    },
}

shots: list[dict[str, Any]] = []
for scene in SCENES:
    n = int(scene["scene"])
    shots.append(
        {
            "id": str(scene["id"]),
            "template": "insert",
            "title": str(scene["name"]),
            "subtitle": f"{TITLE} · {SUBTITLE}",
            "caption": str(scene["headline"]),
            "durationInFrames": int(scene["frames"]),
            "backdrop": "studio",
            "accent": "#19D3C5",
            "characters": [],
            "props": [],
            "params": {
                "scene": n,
                "width": W,
                "height": H,
                "flexora": True,
            },
        }
    )

assert len(shots) == 10
assert sum(int(shot["durationInFrames"]) for shot in shots) == TOTAL_FRAMES == 4260

production: dict[str, Any] = {
    "schema_version": "1.0",
    "id": PROJECT_ID,
    "title": TITLE,
    "subtitle": SUBTITLE,
    "fps": FPS,
    "width": W,
    "height": H,
    "backgroundColor": "#071426",
    "characters": characters,
    "shots": shots,
}

for name in ("production_spec.json", "studio_production.json"):
    (ROOT / name).write_text(
        json.dumps(production, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

cursor = 0
manifest_shots: list[dict[str, Any]] = []
for index, scene in enumerate(SCENES, start=1):
    n = int(scene["scene"])
    start = cursor
    duration = int(scene["frames"])
    end = cursor + duration - 1
    manifest_shots.append(
        {
            "shot_number": index,
            "scene": n,
            "id": str(scene["id"]),
            "name": str(scene["name"]),
            "template": "insert",
            "headline": str(scene["headline"]),
            "start_frame": start,
            "end_frame": end,
            "duration_frames": duration,
            "start_seconds": round(start / FPS, 3),
            "end_seconds": round((end + 1) / FPS, 3),
            "duration_seconds": round(duration / FPS, 3),
        }
    )
    cursor += duration
assert cursor == TOTAL_FRAMES
assert scene_start_frame(1) == 0

shot_manifest = {
    "schema_version": "1.0",
    "production_id": PROJECT_ID,
    "title": TITLE,
    "subtitle": SUBTITLE,
    "duration_seconds": DURATION,
    "resolution": f"{W}x{H}",
    "aspect_ratio": "16:9",
    "fps": FPS,
    "total_frames": TOTAL_FRAMES,
    "scenes": [
        {
            "scene": int(scene["scene"]),
            "id": str(scene["id"]),
            "name": str(scene["name"]),
            "headline": str(scene["headline"]),
            "start_seconds": round(scene_start_frame(int(scene["scene"])) / FPS, 3),
            "end_seconds": round(
                (scene_start_frame(int(scene["scene"])) + int(scene["frames"])) / FPS, 3
            ),
            "shots": [int(scene["scene"])],
        }
        for scene in SCENES
    ],
    "shots": manifest_shots,
    "selected_review_frames": list(SELECTED_REVIEW_FRAMES),
    "characters": characters,
}
(ROOT / "shot_manifest.json").write_text(
    json.dumps(shot_manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
)
print(f"Wrote ProductionSpec and shot manifest: {len(shots)} scenes, {cursor} frames, {DURATION}s")
