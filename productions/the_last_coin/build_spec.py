"""Build THE LAST COIN ProductionSpec, StudioProduction and shot manifest.

Production-local builder only. The film is rendered through the registered
production-local studio template in remotion-entry/src/the-last-coin.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
PROJECT_ID = "the_last_coin"
TITLE = "THE LAST COIN"
W, H, FPS, FRAMES = 1080, 1920, 30, 300

characters: dict[str, Any] = {
    "man": {
        "libraryId": "hero",
        "name": "The Man",
        "accessory": "hood",
        "palette": {
            "body": "#2e4260",
            "skin": "#e0b48a",
            "accent": "#3d5f8f",
            "outline": "#0a0d14",
        },
        "headShape": "round",
        "scale": 1.0,
        "defaultPose": "stand",
        "defaultExpression": "sad",
        "defaultMotion": "idle",
    },
}

SHOTS: list[dict[str, Any]] = [
    {
        "id": "s1-quiet-street",
        "title": "A Quiet Street",
        "template": "insert",
        "durationInFrames": 45,
        "scene": 1,
        "accent": "#5b7cff",
    },
    {
        "id": "s2-last-coin",
        "title": "One Last Coin",
        "template": "insert",
        "durationInFrames": 45,
        "scene": 2,
        "accent": "#ffc857",
    },
    {
        "id": "s3-insert-coin",
        "title": "Insert Coin",
        "template": "insert",
        "durationInFrames": 30,
        "scene": 3,
        "accent": "#ffb347",
    },
    {
        "id": "s4-stuck-can",
        "title": "Stuck",
        "template": "insert",
        "durationInFrames": 45,
        "scene": 4,
        "accent": "#ff9d5c",
    },
    {
        "id": "s5-shake-machine",
        "title": "Shake",
        "template": "insert",
        "durationInFrames": 45,
        "scene": 5,
        "accent": "#ff7a59",
    },
    {
        "id": "s6-give-up",
        "title": "Give Up",
        "template": "insert",
        "durationInFrames": 30,
        "scene": 6,
        "accent": "#61728f",
    },
    {
        "id": "s7-can-drops",
        "title": "Finally",
        "template": "insert",
        "durationInFrames": 30,
        "scene": 7,
        "accent": "#ffd27a",
    },
    {
        "id": "s8-storm-drain",
        "title": "The Storm Drain",
        "template": "insert",
        "durationInFrames": 30,
        "scene": 8,
        "accent": "#8fb3ff",
    },
]

shots: list[dict[str, Any]] = []
for shot in SHOTS:
    shots.append(
        {
            "id": shot["id"],
            "template": "insert",
            "title": shot["title"],
            "durationInFrames": int(shot["durationInFrames"]),
            "backdrop": "street",
            "accent": shot["accent"],
            "characters": [],
            "props": [],
            "params": {
                "scene": int(shot["scene"]),
                "theLastCoin": True,
            },
        }
    )

assert len(shots) == 8
assert sum(int(shot["durationInFrames"]) for shot in shots) == FRAMES == 300
assert all("dialogue" not in shot for shot in shots)

production: dict[str, Any] = {
    "schema_version": "1.0",
    "id": PROJECT_ID,
    "title": TITLE,
    "subtitle": "A Stickman Studio production",
    "fps": FPS,
    "width": W,
    "height": H,
    "backgroundColor": "#070a16",
    "characters": characters,
    "shots": shots,
}

for name in ("production_spec.json", "studio_production.json"):
    (ROOT / name).write_text(
        json.dumps(production, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

cursor = 0
manifest_shots: list[dict[str, Any]] = []
for index, shot in enumerate(shots, start=1):
    start = cursor
    duration = int(shot["durationInFrames"])
    end = cursor + duration - 1
    manifest_shots.append(
        {
            "shot_number": index,
            "scene": index,
            "id": shot["id"],
            "name": shot["title"],
            "template": shot["template"],
            "title": shot["title"],
            "backdrop": shot["backdrop"],
            "accent": shot["accent"],
            "start_frame": start,
            "end_frame": end,
            "duration_frames": duration,
            "start_seconds": round(start / FPS, 3),
            "end_seconds": round((end + 1) / FPS, 3),
            "duration_seconds": round(duration / FPS, 3),
        }
    )
    cursor += duration
assert cursor == FRAMES

selected_review_frames = [22, 68, 112, 138, 186, 226, 256, 299]

shot_manifest = {
    "schema_version": "1.0",
    "production_id": PROJECT_ID,
    "title": TITLE,
    "subtitle": "A Stickman Studio production",
    "duration_seconds": 10.0,
    "resolution": f"{W}x{H}",
    "aspect_ratio": "9:16",
    "fps": FPS,
    "total_frames": FRAMES,
    "scenes": [
        {
            "scene": 1,
            "name": "THE LAST COIN",
            "start_seconds": 0.0,
            "end_seconds": 10.0,
            "shots": [s["shot_number"] for s in manifest_shots],
        }
    ],
    "shots": manifest_shots,
    "selected_review_frames": selected_review_frames,
    "reviewPolicy": {"frames": selected_review_frames},
    "characters": characters,
}
(ROOT / "shot_manifest.json").write_text(
    json.dumps(shot_manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
)
print(f"Wrote ProductionSpec and shot manifest: {len(shots)} shots, {cursor} frames")
