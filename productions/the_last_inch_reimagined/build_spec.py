"""Build THE LAST INCH — THE GOLD WAS RIGHT THERE (independent production)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
FPS, W, H, FRAMES = 30, 1080, 1920, 1800
RED = "#d32f2f"
BLUE = "#2f80ed"
EARTH = "#a9784a"
COLD = "#4d6b7d"
GOLD = "#ffd166"

characters: dict[str, Any] = {
    "persistent": {
        "libraryId": "partner",
        "name": "The Persistent Miner",
        "accessory": "scarf",
        "palette": {
            "body": "#4b3a2b",
            "skin": "#d1a47b",
            "accent": RED,
            "outline": "#0a0b0e",
        },
        "headShape": "square",
        "scale": 1.08,
        "defaultPose": "stand",
        "defaultExpression": "determined",
        "defaultMotion": "idle",
    },
    "impatient": {
        "libraryId": "hero",
        "name": "The Impatient Miner",
        "accessory": "scarf",
        "palette": {
            "body": "#2e4254",
            "skin": "#d9b18a",
            "accent": BLUE,
            "outline": "#080d13",
        },
        "headShape": "round",
        "scale": 0.96,
        "defaultPose": "stand",
        "defaultExpression": "thinking",
        "defaultMotion": "idle",
    },
}


def miner(
    cid: str,
    x: int,
    *,
    y: int = 1500,
    scale: float = 1.0,
    pose: str = "stand",
    expression: str = "neutral",
    motion: str = "idle",
    facing: str = "right",
    tool: str | None = None,
    **extra: Any,
) -> dict[str, Any]:
    value: dict[str, Any] = {
        "characterId": cid,
        "x": x,
        "y": y,
        "scale": scale,
        "pose": pose,
        "expression": expression,
        "motion": motion,
        "facing": facing,
    }
    if tool is not None:
        value["tool"] = tool
    value.update(extra)
    return value


def prop(prop_id: str, x: int, y: int = 1500, *, scale: float = 1.0, layer: str = "back", opacity: float = 1.0, label: str | None = None, rotation: float | None = None) -> dict[str, Any]:
    value: dict[str, Any] = {"propId": prop_id, "x": x, "y": y, "scale": scale, "layer": layer, "opacity": opacity}
    if label is not None:
        value["label"] = label
    if rotation is not None:
        value["rotation"] = rotation
    return value


def gold_glints(xs: list[int], y: int = 1495, *, scale: float = 0.25, layer: str = "back", opacity: float = 0.85) -> list[dict[str, Any]]:
    return [prop("lantern", x, y, scale=scale, layer=layer, opacity=opacity) for x in xs]


shots: list[dict[str, Any]] = [
    # Scene 1 — THE SEARCH (300f)
    {
        "id": "search-arrival",
        "template": "establishing",
        "title": "THE LAST INCH",
        "subtitle": "THE GOLD WAS RIGHT THERE",
        "caption": "Two miners. One remote mountain. A promise buried in stone.",
        "durationInFrames": 90,
        "backdrop": "desert",
        "accent": EARTH,
        "characters": [
            miner("persistent", 360, pose="stand", expression="determined", motion="walk", facing="right"),
            miner("impatient", 690, pose="stand", expression="thinking", motion="walk", facing="left"),
        ],
        "props": [
            prop("rock", 130, 1508, scale=0.95, layer="back"),
            prop("rock", 930, 1510, scale=0.8, layer="back"),
            prop("sign", 220, 1500, scale=0.55, layer="back", label="SHAFT 7"),
            prop("crate", 800, 1504, scale=0.7, layer="back"),
            prop("dirt-pile", 540, 1510, scale=0.8, layer="back"),
        ],
    },
    {
        "id": "search-side-by-side",
        "template": "action",
        "title": "The Same Promise",
        "subtitle": "THE SEARCH",
        "caption": "They begin side by side.",
        "durationInFrames": 75,
        "backdrop": "warehouse",
        "accent": "#7e8f99",
        "characters": [
            miner("persistent", 320, pose="dig", expression="determined", motion="dig", facing="right", tool="shovel"),
            miner("impatient", 730, pose="dig", expression="determined", motion="dig", facing="left", tool="shovel"),
        ],
        "props": [
            prop("dirt-pile", 420, 1512, scale=0.55, layer="back"),
            prop("dirt-pile", 650, 1512, scale=0.5, layer="back"),
            prop("rock", 910, 1510, scale=0.65, layer="back"),
            prop("door", 150, 1498, scale=0.85, layer="back", opacity=0.75),
        ],
    },
    {
        "id": "search-contrast",
        "template": "reaction",
        "title": "Two Tempers",
        "subtitle": "The Difference Appears",
        "caption": "One measures progress in patience. The other in luck.",
        "durationInFrames": 65,
        "backdrop": "warehouse",
        "accent": "#728690",
        "focusCharacterId": "persistent",
        "characters": [
            miner("persistent", 360, pose="look", expression="determined", motion="idle", facing="right"),
            miner("impatient", 780, pose="stand", expression="angry", motion="reaction-recoil", facing="left", opacity=0.8),
        ],
        "props": [
            prop("dirt-pile", 460, 1510, scale=0.65, layer="back"),
            prop("rock", 930, 1510, scale=0.55, layer="back"),
        ],
    },
    {
        "id": "search-insert-ground",
        "template": "insert",
        "title": "The Ground",
        "subtitle": "Detail",
        "caption": "Dark earth. Sharp stone. No answer yet.",
        "durationInFrames": 70,
        "backdrop": "warehouse",
        "accent": "#8c8977",
        "props": [
            prop("dirt-pile", 480, 1435, scale=1.65, layer="back"),
            prop("rock", 690, 1510, scale=0.9, layer="back"),
            prop("crate", 820, 1508, scale=0.7, layer="back"),
        ],
    },
    # Scene 2 — THE DIFFERENCE (300f)
    {
        "id": "difference-two-holes",
        "template": "establishing",
        "title": "THE DIFFERENCE",
        "subtitle": "SCENE II · ONE DIGS DEEPER",
        "caption": "One shaft grows deeper. The other stays wide and shallow.",
        "durationInFrames": 80,
        "backdrop": "warehouse",
        "accent": COLD,
        "characters": [
            miner("persistent", 300, pose="dig", expression="determined", motion="dig", facing="right", tool="shovel"),
            miner("impatient", 770, pose="stand", expression="thinking", motion="idle", facing="left", tool="shovel"),
        ],
        "props": [
            prop("dirt-pile", 430, 1513, scale=0.85, layer="back"),
            prop("dirt-pile", 650, 1513, scale=0.38, layer="back"),
            prop("rock", 920, 1512, scale=0.75, layer="back"),
        ],
    },
    {
        "id": "difference-strike",
        "template": "action",
        "title": "Strike. Breathe. Strike.",
        "subtitle": "The Persistent Miner",
        "caption": "The same spot. Again and again.",
        "durationInFrames": 75,
        "backdrop": "warehouse",
        "accent": "#5b7482",
        "characters": [
            miner("persistent", 430, pose="dig", expression="determined", motion="dig", facing="right", tool="shovel"),
        ],
        "props": [
            prop("dirt-pile", 560, 1514, scale=1.0, layer="back"),
            prop("rock", 750, 1512, scale=0.65, layer="back"),
            prop("crate", 180, 1508, scale=0.7, layer="back"),
        ],
    },
    {
        "id": "difference-impatient",
        "template": "reaction",
        "title": "Not Here",
        "subtitle": "The Impatient Miner",
        "caption": "He moves before the dust settles.",
        "durationInFrames": 70,
        "backdrop": "warehouse",
        "accent": "#607d8b",
        "focusCharacterId": "impatient",
        "characters": [
            miner("impatient", 560, pose="point", expression="angry", motion="reaction-recoil", facing="left", tool="shovel"),
        ],
        "props": [
            prop("dirt-pile", 710, 1512, scale=0.36, layer="back"),
            prop("rock", 350, 1512, scale=0.55, layer="back"),
        ],
    },
    {
        "id": "difference-move",
        "template": "action",
        "title": "Somewhere Easier",
        "subtitle": "THE DIFFERENCE",
        "caption": "Another hole. Another maybe.",
        "durationInFrames": 75,
        "backdrop": "warehouse",
        "accent": BLUE,
        "characters": [
            miner("impatient", 290, pose="stand", expression="angry", motion="run", facing="right", tool="shovel"),
            miner("persistent", 850, pose="dig", expression="determined", motion="dig", facing="left", tool="shovel", opacity=0.75),
        ],
        "props": [
            prop("dirt-pile", 160, 1512, scale=0.35, layer="back"),
            prop("rock", 610, 1512, scale=0.6, layer="back"),
            prop("crate", 760, 1508, scale=0.55, layer="back"),
        ],
    },
    # Scene 3 — GIVING UP (300f)
    {
        "id": "giving-up-leaves",
        "template": "establishing",
        "title": "GIVING UP",
        "subtitle": "SCENE III · THE BLUE SCARF LEAVES",
        "caption": "He abandons his hole and walks into the dark.",
        "durationInFrames": 75,
        "backdrop": "warehouse",
        "accent": "#405767",
        "characters": [
            miner("persistent", 260, pose="dig", expression="determined", motion="dig", facing="left", tool="shovel"),
            miner("impatient", 760, pose="stand", expression="angry", motion="walk", facing="right", tool="shovel"),
        ],
        "props": [
            prop("door", 950, 1498, scale=0.95, layer="back", opacity=0.7),
            prop("dirt-pile", 360, 1514, scale=0.9, layer="back"),
            prop("dirt-pile", 700, 1514, scale=0.32, layer="back"),
        ],
    },
    {
        "id": "giving-up-alone",
        "template": "action",
        "title": "Still Here",
        "subtitle": "The Persistent Miner",
        "caption": "The mountain does not answer at once.",
        "durationInFrames": 80,
        "backdrop": "warehouse",
        "accent": "#3c5362",
        "characters": [
            miner("persistent", 470, pose="dig", expression="determined", motion="dig", facing="right", tool="shovel"),
        ],
        "props": [
            prop("dirt-pile", 610, 1514, scale=1.15, layer="back"),
            prop("rock", 760, 1513, scale=0.7, layer="back"),
            prop("dirt-pile", 240, 1513, scale=0.25, layer="back", opacity=0.55),
            prop("lantern", 200, 1500, scale=0.55, layer="back", opacity=0.55),
        ],
    },
    {
        "id": "giving-up-tired",
        "template": "reaction",
        "title": "One More Strike",
        "subtitle": "Exhaustion",
        "caption": "His hands ache. He lifts the tool again.",
        "durationInFrames": 70,
        "backdrop": "warehouse",
        "accent": "#4b6575",
        "focusCharacterId": "persistent",
        "characters": [
            miner("persistent", 520, pose="crouch", expression="sad", motion="idle", facing="right", tool="shovel", motionStartFrame=10),
        ],
        "props": [
            prop("dirt-pile", 680, 1512, scale=0.95, layer="back"),
            prop("rock", 300, 1512, scale=0.6, layer="back"),
            prop("lantern", 390, 1500, scale=0.55, layer="back", opacity=0.6),
        ],
    },
    {
        "id": "giving-up-time",
        "template": "insert",
        "title": "Time Passes",
        "subtitle": "Detail",
        "caption": "Shifts of light. Layers of stone.",
        "durationInFrames": 75,
        "backdrop": "warehouse",
        "accent": "#566c79",
        "characters": [
            miner("persistent", 410, pose="dig", expression="determined", motion="dig", facing="right", tool="shovel", opacity=0.9),
        ],
        "props": [
            prop("dirt-pile", 590, 1435, scale=1.4, layer="back"),
            prop("rock", 770, 1510, scale=0.75, layer="back"),
            prop("lantern", 215, 1495, scale=0.52, layer="back", opacity=0.62),
        ],
    },
    # Scene 4 — BREAKTHROUGH (360f / 12s)
    {
        "id": "breakthrough-last-swing",
        "template": "action",
        "title": "BREAKTHROUGH",
        "subtitle": "SCENE IV · THE LAST SWING",
        "caption": "Then — his tool catches something.",
        "durationInFrames": 85,
        "backdrop": "warehouse",
        "accent": "#c59648",
        "characters": [
            miner("persistent", 470, pose="dig", expression="determined", motion="dig", facing="right", tool="shovel"),
        ],
        "props": [
            prop("dirt-pile", 650, 1514, scale=1.2, layer="back"),
            prop("rock", 780, 1512, scale=0.8, layer="back"),
            prop("lantern", 330, 1498, scale=0.6, layer="back", opacity=0.7),
        ],
    },
    {
        "id": "breakthrough-glint",
        "template": "insert",
        "title": "A Glint",
        "subtitle": "Detail",
        "caption": "A seam of gold catches the light.",
        "durationInFrames": 85,
        "backdrop": "void",
        "accent": GOLD,
        "props": [
            prop("rock", 450, 1510, scale=0.9, layer="back"),
            prop("dirt-pile", 570, 1435, scale=1.5, layer="back"),
            prop("lantern", 480, 1430, scale=0.7, layer="back", opacity=0.8),
            prop("lantern", 625, 1425, scale=0.85, layer="back", opacity=0.9),
            prop("lantern", 555, 1460, scale=0.55, layer="back", opacity=0.9),
        ],
    },
    {
        "id": "breakthrough-vein",
        "template": "reveal",
        "title": "GOLD",
        "subtitle": "THE BREAKTHROUGH",
        "caption": "A vein beyond imagining.",
        "durationInFrames": 100,
        "backdrop": "void",
        "accent": GOLD,
        "characters": [
            miner("persistent", 350, pose="reach", expression="shock", motion="reaction-shock", facing="right", tool=None),
        ],
        "props": [
            prop("dirt-pile", 610, 1512, scale=1.45, layer="back"),
            *gold_glints([500, 570, 650, 720, 790, 850], 1495, scale=0.72, layer="back", opacity=0.95),
            prop("lantern", 450, 1490, scale=0.8, layer="back", opacity=0.9),
            prop("rock", 900, 1515, scale=0.65, layer="back"),
        ],
    },
    {
        "id": "breakthrough-relief",
        "template": "reaction",
        "title": "Worth Every Strike",
        "subtitle": "Discovery",
        "caption": "He had only needed to keep going.",
        "durationInFrames": 90,
        "backdrop": "void",
        "accent": GOLD,
        "focusCharacterId": "persistent",
        "characters": [
            miner("persistent", 520, pose="reach", expression="happy", motion="reaction-laugh", facing="right", tool=None),
        ],
        "props": [
            prop("dirt-pile", 720, 1512, scale=0.95, layer="back"),
            *gold_glints([650, 790, 850, 900], 1495, scale=0.45, layer="back", opacity=0.9),
            prop("lantern", 400, 1492, scale=0.6, layer="back", opacity=0.85),
        ],
    },
    # Scene 5 — THE RETURN / THE LAST INCH (300f)
    {
        "id": "return-arrives",
        "template": "establishing",
        "title": "THE LAST INCH",
        "subtitle": "SCENE V · THE BLUE SCARF RETURNS",
        "caption": "The impatient miner comes back.",
        "durationInFrames": 75,
        "backdrop": "void",
        "accent": BLUE,
        "characters": [
            miner("impatient", 260, pose="stand", expression="thinking", motion="walk", facing="right", tool="shovel", scale=0.98),
            miner("persistent", 800, pose="stand", expression="happy", motion="idle", facing="left", tool=None, opacity=0.75),
        ],
        "props": [
            *gold_glints([690, 760, 840, 900], 1495, scale=0.42, layer="back", opacity=0.85),
            prop("dirt-pile", 830, 1512, scale=0.75, layer="back"),
            prop("crate", 150, 1508, scale=0.6, layer="back"),
        ],
    },
    {
        "id": "return-sees-old-hole",
        "template": "reaction",
        "title": "His Old Hole",
        "subtitle": "The Return",
        "caption": "Something glints beneath the dust.",
        "durationInFrames": 75,
        "backdrop": "void",
        "accent": "#56708a",
        "focusCharacterId": "impatient",
        "characters": [
            miner("impatient", 530, pose="look", expression="thinking", motion="idle", facing="right", tool=None),
        ],
        "props": [
            prop("dirt-pile", 680, 1512, scale=0.4, layer="back"),
            prop("lantern", 650, 1492, scale=0.26, layer="back", opacity=0.72),
            prop("rock", 300, 1512, scale=0.55, layer="back"),
            prop("dirt-pile", 860, 1512, scale=0.35, layer="back", opacity=0.6),
        ],
    },
    {
        "id": "return-vein-below",
        "template": "insert",
        "title": "One Strike Short",
        "subtitle": "Detail",
        "caption": "The gold vein runs directly beneath his abandoned hole.",
        "durationInFrames": 80,
        "backdrop": "void",
        "accent": GOLD,
        "props": [
            prop("dirt-pile", 500, 1435, scale=1.35, layer="back"),
            prop("dirt-pile", 610, 1435, scale=0.55, layer="back"),
            *gold_glints([430, 520, 610, 710, 790], 1492, scale=0.42, layer="back", opacity=0.9),
            prop("rock", 850, 1512, scale=0.7, layer="back"),
        ],
    },
    {
        "id": "return-regret",
        "template": "reaction",
        "title": "The Last Inch",
        "subtitle": "Regret",
        "caption": "One final strike would have reached it.",
        "durationInFrames": 70,
        "backdrop": "void",
        "accent": "#42627a",
        "focusCharacterId": "impatient",
        "characters": [
            miner("impatient", 540, pose="crouch", expression="sad", motion="reaction-cower", facing="left", tool=None),
        ],
        "props": [
            prop("dirt-pile", 690, 1512, scale=0.42, layer="back"),
            prop("lantern", 655, 1492, scale=0.35, layer="back", opacity=0.85),
            prop("rock", 300, 1512, scale=0.5, layer="back"),
        ],
    },
    # Scene 6 — THE GOLD WAS RIGHT THERE / MESSAGE (240f / 8s)
    {
        "id": "ending-contrast",
        "template": "establishing",
        "title": "THE GOLD WAS RIGHT THERE",
        "subtitle": "SCENE VI · TWO MINERS",
        "caption": "One kept digging. One walked away.",
        "durationInFrames": 55,
        "backdrop": "void",
        "accent": "#b59052",
        "characters": [
            miner("persistent", 300, pose="stand", expression="happy", motion="idle", facing="right", tool=None),
            miner("impatient", 780, pose="stand", expression="sad", motion="idle", facing="left", tool=None),
        ],
        "props": [
            *gold_glints([190, 250, 370], 1492, scale=0.5, layer="back", opacity=0.85),
            prop("dirt-pile", 430, 1512, scale=0.8, layer="back"),
            prop("dirt-pile", 700, 1512, scale=0.3, layer="back", opacity=0.85),
            prop("lantern", 830, 1492, scale=0.2, layer="back", opacity=0.5),
        ],
    },
    {
        "id": "ending-regret",
        "template": "reaction",
        "title": "What Might Have Been",
        "subtitle": "The Impatient Miner",
        "caption": "He was closer than he believed.",
        "durationInFrames": 50,
        "backdrop": "void",
        "accent": "#4a6882",
        "focusCharacterId": "impatient",
        "characters": [
            miner("impatient", 540, pose="look", expression="sad", motion="idle", facing="left", tool=None),
        ],
        "props": [
            prop("dirt-pile", 690, 1512, scale=0.32, layer="back"),
            prop("lantern", 665, 1492, scale=0.25, layer="back", opacity=0.65),
            prop("rock", 300, 1512, scale=0.5, layer="back"),
        ],
    },
    {
        "id": "ending-vein-reveal",
        "template": "reveal",
        "title": "The Last Inch",
        "subtitle": "THE GOLD WAS RIGHT THERE",
        "caption": "The gold waited beneath the hole he abandoned.",
        "durationInFrames": 55,
        "backdrop": "void",
        "accent": GOLD,
        "props": [
            prop("dirt-pile", 500, 1435, scale=1.25, layer="back"),
            prop("dirt-pile", 620, 1435, scale=0.5, layer="back"),
            *gold_glints([410, 520, 620, 720, 820, 900], 1490, scale=0.48, layer="back", opacity=0.95),
        ],
    },
    {
        "id": "ending-message",
        "template": "reveal",
        "title": "THE LAST INCH",
        "subtitle": "THE GOLD WAS RIGHT THERE",
        "caption": "YOU MAY BE CLOSER THAN YOU THINK.",
        "durationInFrames": 80,
        "backdrop": "void",
        "accent": "#ffe09a",
        "characters": [
            miner("persistent", 300, pose="stand", expression="happy", motion="idle", facing="right", tool=None),
            miner("impatient", 760, pose="stand", expression="sad", motion="idle", facing="left", tool=None),
        ],
        "props": [
            prop("dirt-pile", 440, 1512, scale=0.7, layer="back"),
            prop("dirt-pile", 690, 1512, scale=0.32, layer="back"),
            *gold_glints([160, 250, 360, 480, 850], 1490, scale=0.46, layer="back", opacity=0.9),
            prop("lantern", 730, 1490, scale=0.25, layer="back", opacity=0.55),
        ],
    },
]

assert len(shots) == 24, len(shots)
expected = [300, 300, 300, 360, 300, 240]
for scene in range(6):
    got = sum(int(s["durationInFrames"]) for s in shots[scene * 4 : scene * 4 + 4])
    assert got == expected[scene], (scene, got)
assert sum(int(s["durationInFrames"]) for s in shots) == 1800
assert all("dialogue" not in s for s in shots)

spec = {
    "schema_version": "1.0",
    "id": "the-last-inch-reimagined",
    "title": "THE LAST INCH — THE GOLD WAS RIGHT THERE",
    "subtitle": "An independent Stickman Studio film",
    "fps": FPS,
    "width": W,
    "height": H,
    "backgroundColor": "#070a10",
    "characters": characters,
    "shots": shots,
}
(ROOT / "production_spec.json").write_text(json.dumps(spec, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

cursor = 0
manifest_shots = []
for index, shot in enumerate(shots, 1):
    duration = int(shot["durationInFrames"])
    start = cursor
    end = cursor + duration - 1
    manifest_shots.append({
        "shot_number": index,
        "scene": (index - 1) // 4 + 1,
        "id": shot["id"],
        "template": shot["template"],
        "title": shot.get("title"),
        "caption": shot.get("caption"),
        "backdrop": shot.get("backdrop"),
        "accent": shot.get("accent"),
        "start_frame": start,
        "end_frame": end,
        "duration_frames": duration,
        "start_seconds": round(start / FPS, 3),
        "end_seconds": round((end + 1) / FPS, 3),
        "duration_seconds": round(duration / FPS, 3),
    })
    cursor += duration
selected = [45, 220, 340, 520, 650, 830, 960, 1140, 1320, 1480, 1610, 1780]
manifest = {
    "schema_version": "1.0",
    "production_id": spec["id"],
    "title": spec["title"],
    "duration_seconds": 60,
    "resolution": "1080x1920",
    "fps": 30,
    "total_frames": 1800,
    "scenes": [
        {"scene": 1, "name": "THE SEARCH", "start_seconds": 0, "end_seconds": 10, "shots": [1, 2, 3, 4]},
        {"scene": 2, "name": "THE DIFFERENCE", "start_seconds": 10, "end_seconds": 20, "shots": [5, 6, 7, 8]},
        {"scene": 3, "name": "GIVING UP", "start_seconds": 20, "end_seconds": 30, "shots": [9, 10, 11, 12]},
        {"scene": 4, "name": "BREAKTHROUGH", "start_seconds": 30, "end_seconds": 42, "shots": [13, 14, 15, 16]},
        {"scene": 5, "name": "THE LAST INCH", "start_seconds": 42, "end_seconds": 52, "shots": [17, 18, 19, 20]},
        {"scene": 6, "name": "THE GOLD WAS RIGHT THERE", "start_seconds": 52, "end_seconds": 60, "shots": [21, 22, 23, 24]},
    ],
    "shots": manifest_shots,
    "selected_review_frames": selected,
    "final_message": "YOU MAY BE CLOSER THAN YOU THINK.",
    "characters": characters,
}
(ROOT / "shot_manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"Wrote {len(shots)} shots / {cursor} frames / selected {selected}")
