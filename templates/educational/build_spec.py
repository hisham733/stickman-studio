"""Generate Studio inputs for a new educational film from its ordered shot list."""

import json
from collections.abc import Sequence
from dataclasses import dataclass
from math import gcd
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class Shot:
    phase: str
    frames: int
    operation: str
    contact: str
    result: str
    view: str
    caption: str
    review_local: tuple[int, ...] = ()
    camera_move: str = ""
    manipulates_object: bool = True


def build_spec(
    production_id: str,
    title: str,
    subject: str,
    shots: Sequence[Shot],
    *,
    seconds: float = 60,
    width: int = 1080,
    height: int = 1920,
    fps: int = 30,
    language: str = "en",
    caption_words: int = 3,
    template: str = "educational-tabletop",
    renderer: str | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Frame ranges are inclusive. Local review indices are relative to each shot."""
    if not all(s.strip() for s in (production_id, title, subject, language, template)):
        raise ValueError("Production, title, subject, language and template are required")
    if any(type(n) is not int or n <= 0 for n in (width, height, fps)):
        raise ValueError("Resolution and fps must be positive integers")
    if type(caption_words) is not int or caption_words < 0:
        raise ValueError("Use a positive caption word limit or zero to omit captions")
    if not shots or seconds <= 0 or sum(s.frames for s in shots) != seconds * fps:
        raise ValueError("Shot lengths must cover the specified duration exactly")
    if renderer is None:
        # New educational productions: GPU hybrid for mechanical/gears subjects
        # when captions are present; SVG for simple illustrations and stickman.
        renderer = "hybrid" if subject in ("mechanical-watch", "four-stroke-engine", "turbofan-engine", "gears") else "svg"
    if renderer not in ("svg", "webgl2", "hybrid"):
        raise ValueError("renderer must be svg, webgl2 or hybrid")

    timeline = []
    manifest_shots = []
    cursor = 0
    selected = {0, sum(s.frames for s in shots) - 1}
    for n, shot in enumerate(shots, start=1):
        if type(shot.frames) is not int or shot.frames < 1:
            raise ValueError(f"Shot {n}: invalid frame count")
        if not all(field.strip() for field in (
            shot.phase, shot.operation, shot.contact, shot.result, shot.view,
        )):
            raise ValueError(f"Shot {n}: missing physical action or view")
        if not min(1, caption_words) <= len(shot.caption.split()) <= caption_words:
            raise ValueError(f"Shot {n}: invalid caption length")
        local = shot.review_local or (shot.frames // 2,)
        if any(type(i) is not int or not 0 <= i < shot.frames for i in local):
            raise ValueError(f"Shot {n}: review frame outside shot")
        selected.update(cursor + i for i in local)
        shot_id = f"s{n:02d}-{shot.phase}"
        timeline.append({
            "id": shot_id, "template": template, "title": shot.operation,
            "durationInFrames": shot.frames, "caption": shot.caption,
            "characters": [], "props": [],
            "objectManipulation": shot.operation if shot.manipulates_object else "",
            "cameraMove": shot.camera_move,
            "timingSensitive": True,
            "params": {"subject": subject, "phase": shot.phase, "view": shot.view,
                       "language": language},
        })
        end = cursor + shot.frames
        manifest_shots.append({
            "id": shot_id, "shot_number": n, "template": template,
            "name": shot.operation, "contact": shot.contact, "result": shot.result,
            "view": shot.view, "caption": shot.caption,
            "start_frame": cursor, "end_frame": end - 1, "duration_frames": shot.frames,
            "start_seconds": cursor / fps, "end_seconds": end / fps,
            "review_frame": cursor + local[0], "review_frame_local": local[0],
        })
        cursor = end
    common = {"schema_version": "1.0", "title": title, "fps": fps}
    production = {
        **common, "id": production_id, "width": width, "height": height,
        "backgroundColor": "#AFD2DF",
        "characters": {}, "shots": timeline,
        "reviewPolicy": {"frames": sorted(selected), "include_first_final": True},
    }
    if renderer != "svg":
        production["renderer"] = renderer
    divisor = gcd(width, height)
    manifest = {
        **common, "production_id": production_id, "total_frames": cursor,
        "duration_seconds": cursor / fps, "resolution": f"{width}x{height}",
        "aspect_ratio": f"{width // divisor}:{height // divisor}",
        "total_shots": len(shots), "shots": manifest_shots,
        "selected_review_frames": sorted(selected),
    }
    return production, manifest


def write_spec(root: Path, production: dict[str, Any], manifest: dict[str, Any]) -> None:
    if root.name != production["id"] or manifest["production_id"] != production["id"]:
        raise ValueError("Production folder and IDs must agree")
    for name, data in (
        ("production_spec.json", production),
        ("studio_production.json", production),
        ("shot_manifest.json", manifest),
    ):
        (root / name).write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", "utf-8")
