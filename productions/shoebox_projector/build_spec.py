"""Build production metadata for shoebox_projector (production-local only)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
PROJECT_ID = "shoebox_projector"
TITLE = "Turn Your Phone Into a Projector"
SUBTITLE = "The Shoebox Projector"
W, H, FPS = 1080, 1920, 30
TOTAL_FRAMES = 1800

# (id, scene, name, duration_frames, review_fraction, headline)
SHOT_SPECS: list[tuple[str, int, str, int, float, str]] = [
    ("cozy_launch", 1, "A tiny screen", 50, 0.62, "A rocket launch, on a phone too small."),
    ("squint_close", 1, "Too small", 50, 0.66, "Closer. Still tiny."),
    ("idea_wall", 1, "The idea", 50, 0.72, "Can a phone become a projector?"),
    ("workshop_box", 2, "The workshop", 50, 0.58, "A cardboard shoebox lands on the bench."),
    ("materials_drop", 2, "The materials", 50, 0.80, "Lens, phone, tape, pencil and scissors arrive."),
    ("overhead_setup", 2, "Flat lay", 50, 0.66, "Folded cardboard joins the build."),
    ("place_lens", 3, "Step 1: position lens", 60, 0.78, "Hold the magnifier against the box."),
    ("trace_circle", 3, "Step 2: trace", 64, 0.75, "The pencil follows the circular rim."),
    ("cut_circle", 3, "Step 3: cut", 68, 0.70, "The opening grows as the scissors travel."),
    ("fit_lens", 3, "Step 4: fit lens", 64, 0.72, "The convex lens seats into the opening."),
    ("tape_lens", 3, "Step 5: tape", 66, 0.78, "Black tape wraps the lens edge."),
    ("fold_stand", 3, "Step 6: fold stand", 64, 0.76, "Scored cardboard folds into a phone cradle."),
    ("phone_inside", 3, "Step 7: phone inside", 64, 0.78, "Phone in, screen facing the lens."),
    ("living_setup", 4, "Curtains closed", 65, 0.70, "The room is prepared for a test."),
    ("lights_off", 4, "Lights off", 70, 0.72, "Lamp off, projector on: dim and blurry."),
    ("focus_first", 4, "First focus", 70, 0.78, "Sliding the phone holder sharpens the image."),
    ("upside_down", 4, "Upside down", 65, 0.72, "The rocket is inverted!"),
    ("science_lens", 5, "Inside the box", 70, 0.66, "A convex lens sits between phone and wall."),
    ("ray_top", 5, "Top rays", 70, 0.78, "Two rays from the top meet below the axis."),
    ("ray_bottom_full", 5, "Real inverted image", 70, 0.80, "The bottom rays complete the inverted image."),
    ("focus_slide", 5, "Thin lens focus", 70, 0.64, "Move the phone; keep the wall fixed."),
    ("lens_closeup", 5, "Convex lens", 70, 0.62, "A convex lens converges parallel rays."),
    ("science_recap", 5, "Optics recap", 70, 0.72, "1/f = 1/u + 1/v; m = v/u = 3x."),
    ("lock_rotation", 6, "Lock rotation", 70, 0.76, "Lock the phone's screen orientation."),
    ("rotate_phone", 6, "Rotate 180", 70, 0.72, "Turn the phone; the projection flips upright."),
    ("focus_sharp_done", 6, "Sharp and upright", 70, 0.78, "Adjust the holder until crisp."),
    ("popcorn_celebration", 7, "Launch night", 75, 0.66, "Popcorn flies as the rocket lifts off."),
    ("final_hero", 7, "DIY Projector", 75, 0.72, "One lens. One box. One phone."),
]

assert len(SHOT_SPECS) == 28
assert sum(item[3] for item in SHOT_SPECS) == TOTAL_FRAMES

characters: dict[str, Any] = {
    "maker": {
        "libraryId": "hero",
        "name": "Maker",
        "accessory": "none",
        "palette": {
            "body": "#1B2433",
            "skin": "#F2C39A",
            "accent": "#23C9B7",
            "outline": "#0A101B",
        },
        "headShape": "round",
        "scale": 1.0,
        "defaultPose": "stand",
        "defaultExpression": "curious",
        "defaultMotion": "idle",
    }
}

shots: list[dict[str, Any]] = []
manifest_shots: list[dict[str, Any]] = []
scenes: dict[int, dict[str, Any]] = {}
cursor = 0
review_frames: list[int] = []
for number, (shot_id, scene_no, name, duration, fraction, headline) in enumerate(SHOT_SPECS, start=1):
    start = cursor
    end = cursor + duration - 1
    local_review = min(duration - 1, max(0, round(fraction * (duration - 1))))
    global_review = start + local_review
    review_frames.append(global_review)
    shots.append(
        {
            "id": f"s{number:02d}-{shot_id}",
            "template": "insert",
            "title": name,
            "subtitle": SUBTITLE,
            "caption": headline,
            "durationInFrames": duration,
            "backdrop": "studio",
            "accent": "#FFB45C",
            "characters": [],
            "props": [],
            "params": {
                "shot": number,
                "localReview": local_review,
                "duration": duration,
                "scene": scene_no,
            },
        }
    )
    manifest_shots.append(
        {
            "shot_number": number,
            "scene": scene_no,
            "id": f"s{number:02d}-{shot_id}",
            "slug": shot_id,
            "name": name,
            "template": "insert",
            "headline": headline,
            "start_frame": start,
            "end_frame": end,
            "duration_frames": duration,
            "start_seconds": round(start / FPS, 3),
            "end_seconds": round((end + 1) / FPS, 3),
            "duration_seconds": round(duration / FPS, 3),
            "review_frame": global_review,
            "review_frame_local": local_review,
        }
    )
    scene = scenes.setdefault(
        scene_no,
        {
            "scene": scene_no,
            "id": f"scene-{scene_no}",
            "name": "",
            "headline": "",
            "start_seconds": round(start / FPS, 3),
            "end_seconds": 0.0,
            "shots": [],
        },
    )
    scene["shots"].append(number)
    scene["end_seconds"] = round((end + 1) / FPS, 3)
    cursor = end + 1

SCENE_NAMES = {
    1: ("The Problem", "A phone screen feels too small."),
    2: ("The Materials", "Everything needed for the build."),
    3: ("Building the Projector", "Seven careful steps, one box."),
    4: ("The First Test", "Dim, blurry, and upside down."),
    5: ("How the Lens Works", "Rays, focal points, and a real inverted image."),
    6: ("Solving the Problem", "Lock. Rotate. Focus."),
    7: ("The Final Result", "DIY PROJECTOR"),
}
for scene_no, (name, headline) in SCENE_NAMES.items():
    scenes[scene_no]["name"] = name
    scenes[scene_no]["headline"] = headline

production: dict[str, Any] = {
    "schema_version": "1.0",
    "id": PROJECT_ID,
    "title": TITLE,
    "subtitle": SUBTITLE,
    "fps": FPS,
    "width": W,
    "height": H,
    "backgroundColor": "#0B1320",
    "characters": characters,
    "shots": shots,
    "reviewPolicy": {
        "include_first_final": True,
        "preferred_fraction": 0.7,
    },
}

for name in ("production_spec.json", "studio_production.json"):
    (ROOT / name).write_text(
        json.dumps(production, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

manifest = {
    "schema_version": "1.0",
    "production_id": PROJECT_ID,
    "title": TITLE,
    "subtitle": SUBTITLE,
    "duration_seconds": TOTAL_FRAMES / FPS,
    "resolution": f"{W}x{H}",
    "aspect_ratio": "9:16",
    "fps": FPS,
    "total_frames": TOTAL_FRAMES,
    "total_shots": len(shots),
    "scenes": [scenes[key] for key in sorted(scenes)],
    "shots": manifest_shots,
    "selected_review_frames": review_frames,
    "characters": characters,
}
(ROOT / "shot_manifest.json").write_text(
    json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
)
print(f"Wrote {len(shots)} shots, {cursor} frames, {len(review_frames)} review frames")
print("review_frames =", review_frames)
