"""Build THE LAST LIGHT ProductionSpec and 24-shot manifest (production-local only)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
W, H, FPS, FRAMES = 1080, 1920, 30, 1800
COLD = "#39657f"
COLD_DARK = "#2d526b"
WARM = "#f2b85c"
GOLD = "#ffd27a"
FLAME = "#ffb347"

characters: dict[str, Any] = {
    "man": {
        "libraryId": "hero",
        "name": "The Man",
        "accessory": "scarf",
        "palette": {
            "body": "#243548",
            "skin": "#d4aa80",
            "accent": "#a61e2a",
            "outline": "#060a10",
        },
        "headShape": "round",
        "scale": 1.08,
        "defaultPose": "stand",
        "defaultExpression": "sad",
        "defaultMotion": "idle",
    },
    "child": {
        "libraryId": "worker",
        "name": "The Child",
        "accessory": "scarf",
        "palette": {
            "body": "#3c4c5c",
            "skin": "#e4be94",
            "accent": "#f2c94c",
            "outline": "#070b11",
        },
        "headShape": "round",
        "scale": 0.62,
        "defaultPose": "crouch",
        "defaultExpression": "afraid",
        "defaultMotion": "reaction-cower",
    },
    "neighbor": {
        "libraryId": "partner",
        "name": "Neighbor",
        "accessory": "scarf",
        "palette": {
            "body": "#344556",
            "skin": "#d5ad86",
            "accent": "#dfa659",
            "outline": "#070a10",
        },
        "headShape": "round",
        "scale": 0.98,
        "defaultPose": "stand",
        "defaultExpression": "neutral",
        "defaultMotion": "idle",
    },
    "neighbor2": {
        "libraryId": "wanderer",
        "name": "Second Neighbor",
        "accessory": "scarf",
        "palette": {
            "body": "#314357",
            "skin": "#dfb68e",
            "accent": "#f0c36a",
            "outline": "#070a10",
        },
        "headShape": "round",
        "scale": 0.96,
        "defaultPose": "stand",
        "defaultExpression": "neutral",
        "defaultMotion": "idle",
    },
    "neighbor3": {
        "libraryId": "rival",
        "name": "Third Neighbor",
        "accessory": "scarf",
        "palette": {
            "body": "#2f3f51",
            "skin": "#d3a77f",
            "accent": "#d98552",
            "outline": "#070a10",
        },
        "headShape": "square",
        "scale": 0.98,
        "defaultPose": "stand",
        "defaultExpression": "neutral",
        "defaultMotion": "idle",
    },
}


def person(
    cid: str,
    x: int,
    *,
    y: int | None = 1500,
    scale: float = 1.0,
    pose: str = "stand",
    expression: str = "neutral",
    motion: str = "idle",
    facing: str = "right",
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
    value.update(extra)
    return value


def lantern(x: int, y: int = 1500, *, scale: float = 0.8, layer: str = "front", opacity: float = 1.0) -> dict[str, Any]:
    return {"propId": "lantern", "x": x, "y": y, "scale": scale, "layer": layer, "opacity": opacity}


def candle(x: int, y: int = 1485, *, scale: float = 0.27, opacity: float = 1.0, layer: str = "front") -> dict[str, Any]:
    return {"propId": "lantern", "x": x, "y": y, "scale": scale, "layer": layer, "opacity": opacity}


shots: list[dict[str, Any]] = [
    # Scene 1 — THE DARKNESS (300f / 10s)
    {
        "id": "s1-city-darkness",
        "template": "establishing",
        "title": "THE DARKNESS",
        "subtitle": "THE LAST LIGHT · SCENE I",
        "caption": "A city without light. One man carries the last lantern.",
        "durationInFrames": 120,
        "backdrop": "street",
        "accent": COLD,
        "characters": [
            person("man", 430, scale=1.0, pose="stand", expression="sad", motion="walk", facing="right"),
        ],
        "props": [
            {"propId": "door", "x": 170, "y": 1498, "scale": 0.9, "layer": "back", "opacity": 0.65},
            {"propId": "rock", "x": 850, "y": 1508, "scale": 0.7, "layer": "back", "opacity": 0.7},
            lantern(505, 1500, scale=0.82),
        ],
    },
    {
        "id": "s1-slow-walk",
        "template": "action",
        "title": "One Step at a Time",
        "subtitle": "THE DARKNESS",
        "caption": "The lantern is small. The night is vast.",
        "durationInFrames": 75,
        "backdrop": "street",
        "accent": COLD_DARK,
        "characters": [
            person("man", 330, scale=1.02, pose="stand", expression="sad", motion="walk", facing="right", motionDurationInFrames=75),
        ],
        "props": [
            {"propId": "crate", "x": 830, "y": 1508, "scale": 0.8, "layer": "back"},
            {"propId": "rock", "x": 190, "y": 1510, "scale": 0.62, "layer": "back"},
            lantern(402, 1500, scale=0.8),
        ],
    },
    {
        "id": "s1-alone",
        "template": "reaction",
        "title": "So Tired",
        "subtitle": "The Darkness",
        "caption": "He has carried it longer than he remembers.",
        "durationInFrames": 55,
        "backdrop": "street",
        "accent": COLD,
        "focusCharacterId": "man",
        "characters": [
            person("man", 520, scale=1.0, pose="look", expression="sad", motion="idle", facing="right"),
        ],
        "props": [
            lantern(600, 1500, scale=0.86),
            {"propId": "door", "x": 230, "y": 1498, "scale": 0.78, "layer": "back", "opacity": 0.55},
        ],
    },
    {
        "id": "s1-lantern-detail",
        "template": "insert",
        "title": "The Last Lantern",
        "subtitle": "Detail",
        "caption": "Still burning. Barely.",
        "durationInFrames": 50,
        "backdrop": "warehouse",
        "accent": FLAME,
        "props": [
            lantern(540, 1420, scale=2.0, opacity=1.0),
            {"propId": "rock", "x": 770, "y": 1510, "scale": 0.9, "layer": "back", "opacity": 0.7},
        ],
    },
    # Scene 2 — THE SIGNAL (300f / 10s)
    {
        "id": "s2-distant-light",
        "template": "establishing",
        "title": "THE SIGNAL",
        "subtitle": "THE LAST LIGHT · SCENE II",
        "caption": "Then — across the ruins — a flicker.",
        "durationInFrames": 90,
        "backdrop": "street",
        "accent": COLD,
        "characters": [
            person("man", 260, scale=1.0, pose="look", expression="thinking", motion="idle", facing="right"),
        ],
        "props": [
            lantern(190, 1500, scale=0.76),
            {"propId": "door", "x": 800, "y": 1498, "scale": 0.88, "layer": "back", "opacity": 0.55},
            lantern(875, 1410, scale=0.34, opacity=0.92),
        ],
    },
    {
        "id": "s2-approach",
        "template": "action",
        "title": "A Flicker in the Ruins",
        "subtitle": "THE SIGNAL",
        "caption": "He follows the light into the silence.",
        "durationInFrames": 90,
        "backdrop": "street",
        "accent": COLD_DARK,
        "characters": [
            person("man", 400, scale=1.02, pose="stand", expression="determined", motion="walk", facing="right"),
        ],
        "props": [
            lantern(472, 1500, scale=0.8),
            {"propId": "crate", "x": 170, "y": 1508, "scale": 0.7, "layer": "back"},
            lantern(865, 1400, scale=0.3, opacity=0.7),
        ],
    },
    {
        "id": "s2-vanished",
        "template": "reaction",
        "title": "Gone",
        "subtitle": "The Signal",
        "caption": "It disappears.",
        "durationInFrames": 60,
        "backdrop": "street",
        "accent": COLD,
        "focusCharacterId": "man",
        "characters": [
            person("man", 540, scale=1.05, pose="look", expression="shock", motion="reaction-shock", facing="right"),
        ],
        "props": [
            lantern(475, 1500, scale=0.72),
            {"propId": "rock", "x": 800, "y": 1508, "scale": 0.68, "layer": "back"},
        ],
    },
    {
        "id": "s2-into-shadow",
        "template": "transition",
        "title": "The Signal Fades",
        "subtitle": "SCENE II",
        "caption": "Only the dark answers.",
        "durationInFrames": 60,
        "backdrop": "void",
        "accent": COLD_DARK,
        "params": {"toColor": "#08121d"},
        "characters": [
            person("man", 540, scale=0.85, pose="look", expression="sad", motion="idle", facing="right", opacity=0.7),
        ],
        "props": [lantern(610, 1500, scale=0.62, opacity=0.7)],
    },
    # Scene 3 — THE CHILD (300f / 10s)
    {
        "id": "s3-child-found",
        "template": "establishing",
        "title": "THE CHILD",
        "subtitle": "THE LAST LIGHT · SCENE III",
        "caption": "A child. A candle. Almost gone.",
        "durationInFrames": 90,
        "backdrop": "warehouse",
        "accent": "#b48b5e",
        "characters": [
            person("man", 260, scale=1.0, pose="look", expression="thinking", motion="idle", facing="right"),
            person("child", 630, scale=1.0, pose="crouch", expression="afraid", motion="reaction-cower", facing="left"),
        ],
        "props": [
            lantern(190, 1500, scale=0.72),
            {"propId": "door", "x": 860, "y": 1498, "scale": 0.9, "layer": "back", "opacity": 0.6},
            candle(675, 1485, scale=0.31, opacity=0.8),
        ],
    },
    {
        "id": "s3-protect-candle",
        "template": "reaction",
        "title": "Hold On",
        "subtitle": "The Child",
        "caption": "She shields the tiny flame with her hands.",
        "durationInFrames": 75,
        "backdrop": "warehouse",
        "accent": "#c49a61",
        "focusCharacterId": "child",
        "characters": [
            person("child", 560, scale=0.95, pose="crouch", expression="afraid", motion="reaction-cower", facing="right"),
            person("man", 830, scale=0.95, pose="look", expression="sad", motion="idle", facing="left"),
        ],
        "props": [
            candle(612, 1480, scale=0.35),
            lantern(895, 1500, scale=0.68),
            {"propId": "crate", "x": 180, "y": 1508, "scale": 0.75, "layer": "back", "opacity": 0.65},
        ],
    },
    {
        "id": "s3-understanding",
        "template": "action",
        "title": "A Small Light",
        "subtitle": "THE CHILD",
        "caption": "He understands what she is protecting.",
        "durationInFrames": 75,
        "backdrop": "warehouse",
        "accent": "#ba8d5c",
        "characters": [
            person("man", 320, scale=1.0, pose="crouch", expression="sad", motion="idle", facing="right"),
            person("child", 720, scale=1.0, pose="crouch", expression="afraid", motion="reaction-cower", facing="left"),
        ],
        "props": [
            lantern(390, 1500, scale=0.76),
            candle(766, 1482, scale=0.31),
            {"propId": "rock", "x": 520, "y": 1510, "scale": 0.55, "layer": "back", "opacity": 0.6},
        ],
    },
    {
        "id": "s3-candle-insert",
        "template": "insert",
        "title": "The Last Candle",
        "subtitle": "Detail",
        "caption": "A flame no bigger than a breath.",
        "durationInFrames": 60,
        "backdrop": "warehouse",
        "accent": FLAME,
        "characters": [
            person("child", 390, scale=0.94, pose="crouch", expression="afraid", motion="reaction-cower", facing="right", opacity=0.8),
        ],
        "props": [
            candle(560, 1430, scale=1.45, opacity=1.0),
            {"propId": "crate", "x": 850, "y": 1510, "scale": 0.8, "layer": "back", "opacity": 0.55},
        ],
    },
    # Scene 4 — THE CHOICE (300f / 10s)
    {
        "id": "s4-man-lantern",
        "template": "reaction",
        "title": "THE CHOICE",
        "subtitle": "THE LAST LIGHT · SCENE IV",
        "caption": "He looks at the last light he owns.",
        "durationInFrames": 80,
        "backdrop": "warehouse",
        "accent": "#b07a4a",
        "focusCharacterId": "man",
        "characters": [
            person("man", 470, scale=1.05, pose="look", expression="thinking", motion="idle", facing="right"),
            person("child", 810, scale=0.9, pose="crouch", expression="afraid", motion="reaction-cower", facing="left"),
        ],
        "props": [
            lantern(555, 1500, scale=0.95),
            candle(850, 1485, scale=0.27, opacity=0.65),
        ],
    },
    {
        "id": "s4-hesitation",
        "template": "action",
        "title": "A Moment",
        "subtitle": "The Choice",
        "caption": "He hesitates.",
        "durationInFrames": 70,
        "backdrop": "warehouse",
        "accent": "#a36b4a",
        "characters": [
            person("man", 410, scale=1.05, pose="reach", expression="sad", motion="idle", facing="right"),
            person("child", 740, scale=0.95, pose="crouch", expression="afraid", motion="reaction-cower", facing="left"),
        ],
        "props": [
            lantern(492, 1500, scale=0.9),
            candle(786, 1485, scale=0.28, opacity=0.7),
            {"propId": "door", "x": 170, "y": 1498, "scale": 0.85, "layer": "back", "opacity": 0.55},
        ],
    },
    {
        "id": "s4-give-lantern",
        "template": "reveal",
        "title": "The Gift",
        "subtitle": "THE CHOICE",
        "caption": "He gives the child his lantern.",
        "durationInFrames": 75,
        "backdrop": "warehouse",
        "accent": WARM,
        "characters": [
            person("man", 350, scale=1.05, pose="reach", expression="determined", motion="idle", facing="right"),
            person("child", 680, scale=0.95, pose="reach", expression="shock", motion="reaction-shock", facing="left"),
        ],
        "props": [
            lantern(520, 1500, scale=1.0),
            candle(720, 1485, scale=0.26, opacity=0.5),
        ],
    },
    {
        "id": "s4-receiving",
        "template": "reaction",
        "title": "For Her",
        "subtitle": "The Choice",
        "caption": "The dark takes his light. He lets it go.",
        "durationInFrames": 75,
        "backdrop": "warehouse",
        "accent": "#d09a56",
        "focusCharacterId": "child",
        "characters": [
            person("child", 560, scale=1.0, pose="reach", expression="shock", motion="reaction-shock", facing="left"),
            person("man", 250, scale=1.0, pose="stand", expression="sad", motion="idle", facing="right"),
        ],
        "props": [
            lantern(635, 1500, scale=0.95),
            candle(505, 1485, scale=0.26, opacity=0.5),
        ],
    },
    # Scene 5 — THE AWAKENING (300f / 10s)
    {
        "id": "s5-ignite-candle",
        "template": "action",
        "title": "THE AWAKENING",
        "subtitle": "THE LAST LIGHT · SCENE V",
        "caption": "The child touches her candle to the lantern.",
        "durationInFrames": 80,
        "backdrop": "warehouse",
        "accent": WARM,
        "characters": [
            person("child", 500, scale=1.0, pose="reach", expression="determined", motion="idle", facing="right"),
            person("man", 830, scale=1.0, pose="look", expression="sad", motion="idle", facing="left"),
        ],
        "props": [
            lantern(610, 1500, scale=1.0),
            candle(540, 1465, scale=0.4, opacity=1.0),
            {"propId": "crate", "x": 200, "y": 1508, "scale": 0.7, "layer": "back", "opacity": 0.65},
        ],
    },
    {
        "id": "s5-share-flame",
        "template": "establishing",
        "title": "The Flame Spreads",
        "subtitle": "The Awakening",
        "caption": "One flame becomes two. Then more.",
        "durationInFrames": 75,
        "backdrop": "street",
        "accent": WARM,
        "characters": [
            person("neighbor", 280, scale=1.0, pose="reach", expression="happy", motion="walk", facing="right"),
            person("child", 500, scale=0.86, pose="reach", expression="happy", motion="idle", facing="left"),
            person("neighbor2", 720, scale=1.0, pose="stand", expression="happy", motion="idle", facing="left"),
            person("man", 900, scale=0.95, pose="look", expression="thinking", motion="idle", facing="right"),
        ],
        "props": [
            {"propId": "door", "x": 130, "y": 1498, "scale": 0.85, "layer": "back", "opacity": 0.55},
            lantern(350, 1495, scale=0.46, opacity=0.9),
            lantern(560, 1485, scale=0.35, opacity=0.95),
            lantern(790, 1495, scale=0.45, opacity=0.9),
        ],
    },
    {
        "id": "s5-city-lights",
        "template": "action",
        "title": "City of Small Lights",
        "subtitle": "The Awakening",
        "caption": "Windows wake. The street remembers color.",
        "durationInFrames": 75,
        "backdrop": "street",
        "accent": GOLD,
        "characters": [
            person("neighbor3", 230, scale=1.0, pose="point", expression="happy", motion="idle", facing="right"),
            person("neighbor2", 470, scale=0.98, pose="stand", expression="happy", motion="idle", facing="right"),
            person("neighbor", 760, scale=0.98, pose="reach", expression="happy", motion="walk", facing="left"),
            person("child", 570, scale=0.82, pose="stand", expression="happy", motion="idle", facing="left"),
            person("man", 920, scale=0.92, pose="stand", expression="sad", motion="idle", facing="right"),
        ],
        "props": [
            lantern(310, 1495, scale=0.43, opacity=0.88),
            lantern(660, 1490, scale=0.4, opacity=0.9),
            lantern(850, 1498, scale=0.5, opacity=0.95),
            {"propId": "sign", "x": 140, "y": 1500, "scale": 0.72, "label": "LIGHT", "layer": "back"},
        ],
    },
    {
        "id": "s5-awakening-wide",
        "template": "reveal",
        "title": "The Awakening",
        "subtitle": "THE AWAKENING",
        "caption": "Cold blue gives way to gold.",
        "durationInFrames": 70,
        "backdrop": "street",
        "accent": GOLD,
        "characters": [
            person("neighbor", 240, scale=0.92, pose="reach", expression="happy", motion="idle", facing="right"),
            person("neighbor2", 430, scale=0.9, pose="stand", expression="happy", motion="idle", facing="right"),
            person("neighbor3", 760, scale=0.92, pose="reach", expression="happy", motion="idle", facing="left"),
            person("child", 600, scale=0.8, pose="stand", expression="happy", motion="idle", facing="left"),
            person("man", 900, scale=0.88, pose="stand", expression="thinking", motion="idle", facing="right"),
        ],
        "props": [
            lantern(310, 1495, scale=0.44, opacity=0.92),
            lantern(540, 1490, scale=0.38, opacity=0.9),
            lantern(685, 1495, scale=0.44, opacity=0.92),
            lantern(840, 1498, scale=0.4, opacity=0.88),
        ],
    },
    # Scene 6 — THE LAST LIGHT (300f / 10s)
    {
        "id": "s6-man-watches",
        "template": "establishing",
        "title": "THE LAST LIGHT",
        "subtitle": "THE LAST LIGHT · SCENE VI",
        "caption": "He stands alone in the light he gave away.",
        "durationInFrames": 75,
        "backdrop": "street",
        "accent": "#e8b563",
        "characters": [
            person("man", 560, scale=1.04, pose="look", expression="thinking", motion="idle", facing="right"),
            person("neighbor", 220, scale=0.68, pose="stand", expression="happy", motion="idle", facing="right", opacity=0.7),
            person("neighbor2", 820, scale=0.68, pose="stand", expression="happy", motion="idle", facing="left", opacity=0.7),
        ],
        "props": [
            lantern(260, 1495, scale=0.34, opacity=0.75),
            lantern(860, 1495, scale=0.34, opacity=0.75),
            {"propId": "sign", "x": 120, "y": 1500, "scale": 0.62, "label": "HOPE", "layer": "back"},
        ],
    },
    {
        "id": "s6-child-returns",
        "template": "reaction",
        "title": "A Light for Him",
        "subtitle": "The Last Light",
        "caption": "The child returns — carrying a small light.",
        "durationInFrames": 65,
        "backdrop": "street",
        "accent": GOLD,
        "focusCharacterId": "child",
        "characters": [
            person("child", 570, scale=1.0, pose="reach", expression="happy", motion="idle", facing="left"),
            person("man", 250, scale=1.0, pose="look", expression="shock", motion="reaction-shock", facing="right"),
        ],
        "props": [
            candle(640, 1490, scale=0.26, opacity=0.95),
            {"propId": "door", "x": 850, "y": 1498, "scale": 0.8, "layer": "back", "opacity": 0.55},
        ],
    },
    {
        "id": "s6-shared-light",
        "template": "establishing",
        "title": "Neither Alone",
        "subtitle": "The Last Light",
        "caption": "She shares it with him.",
        "durationInFrames": 70,
        "backdrop": "street",
        "accent": GOLD,
        "characters": [
            person("man", 370, scale=1.02, pose="reach", expression="happy", motion="idle", facing="right"),
            person("child", 650, scale=0.9, pose="reach", expression="happy", motion="idle", facing="left"),
            person("neighbor", 150, scale=0.75, pose="stand", expression="happy", motion="idle", facing="right", opacity=0.8),
            person("neighbor2", 890, scale=0.75, pose="stand", expression="happy", motion="idle", facing="left", opacity=0.8),
        ],
        "props": [
            lantern(520, 1490, scale=0.5, opacity=1.0),
            lantern(230, 1498, scale=0.35, opacity=0.85),
            lantern(810, 1498, scale=0.35, opacity=0.85),
        ],
    },
    {
        "id": "s6-final-message",
        "template": "reveal",
        "title": "THE LAST LIGHT",
        "subtitle": "THE LAST LIGHT",
        "caption": "SOMETIMES, GIVING YOUR LIGHT IS HOW YOU LIGHT THE WORLD.",
        "durationInFrames": 90,
        "backdrop": "street",
        "accent": "#ffe0a0",
        "characters": [
            person("man", 400, scale=0.95, pose="stand", expression="happy", motion="idle", facing="right"),
            person("child", 600, scale=0.86, pose="stand", expression="happy", motion="idle", facing="left"),
            person("neighbor", 170, scale=0.72, pose="stand", expression="happy", motion="idle", facing="right", opacity=0.85),
            person("neighbor2", 870, scale=0.72, pose="stand", expression="happy", motion="idle", facing="left", opacity=0.85),
            person("neighbor3", 760, scale=0.66, pose="stand", expression="happy", motion="idle", facing="left", opacity=0.72),
        ],
        "props": [
            lantern(520, 1490, scale=0.52, opacity=1.0),
            lantern(110, 1498, scale=0.32, opacity=0.8),
            lantern(280, 1498, scale=0.34, opacity=0.85),
            lantern(710, 1498, scale=0.34, opacity=0.85),
            lantern(940, 1498, scale=0.32, opacity=0.8),
        ],
    },
]

# Validate exact intended structure/timing.
assert len(shots) == 24, len(shots)
for scene_index in range(6):
    scene_shots = shots[scene_index * 4 : scene_index * 4 + 4]
    assert sum(int(shot["durationInFrames"]) for shot in scene_shots) == 300, scene_index
assert sum(int(shot["durationInFrames"]) for shot in shots) == FRAMES == 1800
assert all("dialogue" not in shot for shot in shots)

production_spec: dict[str, Any] = {
    "schema_version": "1.0",
    "id": "the-last-light",
    "title": "THE LAST LIGHT",
    "subtitle": "A Stickman Studio production",
    "fps": FPS,
    "width": W,
    "height": H,
    "backgroundColor": "#050a12",
    "characters": characters,
    "shots": shots,
}
(ROOT / "production_spec.json").write_text(json.dumps(production_spec, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

cursor = 0
manifest_shots: list[dict[str, Any]] = []
for index, shot in enumerate(shots, start=1):
    start = cursor
    duration = int(shot["durationInFrames"])
    end = cursor + duration - 1
    manifest_shots.append(
        {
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
        }
    )
    cursor += duration
assert cursor == 1800
shot_manifest = {
    "schema_version": "1.0",
    "production_id": "the-last-light",
    "title": "THE LAST LIGHT",
    "duration_seconds": 60,
    "resolution": "1080x1920",
    "fps": 30,
    "total_frames": 1800,
    "scenes": [
        {"scene": 1, "name": "THE DARKNESS", "start_seconds": 0, "end_seconds": 10, "shots": [s["shot_number"] for s in manifest_shots if s["scene"] == 1]},
        {"scene": 2, "name": "THE SIGNAL", "start_seconds": 10, "end_seconds": 20, "shots": [s["shot_number"] for s in manifest_shots if s["scene"] == 2]},
        {"scene": 3, "name": "THE CHILD", "start_seconds": 20, "end_seconds": 30, "shots": [s["shot_number"] for s in manifest_shots if s["scene"] == 3]},
        {"scene": 4, "name": "THE CHOICE", "start_seconds": 30, "end_seconds": 40, "shots": [s["shot_number"] for s in manifest_shots if s["scene"] == 4]},
        {"scene": 5, "name": "THE AWAKENING", "start_seconds": 40, "end_seconds": 50, "shots": [s["shot_number"] for s in manifest_shots if s["scene"] == 5]},
        {"scene": 6, "name": "THE LAST LIGHT", "start_seconds": 50, "end_seconds": 60, "shots": [s["shot_number"] for s in manifest_shots if s["scene"] == 6]},
    ],
    "shots": manifest_shots,
    "selected_review_frames": [60, 220, 340, 500, 630, 860, 950, 1110, 1240, 1450, 1540, 1760],
    "characters": characters,
}
(ROOT / "shot_manifest.json").write_text(json.dumps(shot_manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"Wrote ProductionSpec and shot manifest: {len(shots)} shots, {cursor} frames")
