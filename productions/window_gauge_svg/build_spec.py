"""Run from the repository root with PYTHONPATH=."""

from pathlib import Path
from typing import Any

from templates.educational.build_spec import Shot, build_spec, write_spec

SHOTS = (
    Shot("cut", 45, "Cut a rounded slot", "Blade on seam", "Closed cut with plug",
         "front", "Cut a slot", (0, 22, 43, 44)),
    Shot("insert", 30, "Drop plug and seat card", "Card edges in guides", "Open seated window",
         "front", "Slide it in", (0, 1, 7, 15, 29), "Track card to stop"),
    Shot("turn", 30, "Reveal the reservoir", "Card against stops", "Tank behind window",
         "front-to-three-quarter", "Look inside", (0, 15, 29), "Turn to reveal depth",
         manipulates_object=False),
    Shot("fill", 75, "Add water", "Stream meets surface", "Float at mark",
         "three-quarter", "Water rises", (0, 1, 35, 63, 74)),
)


def spec() -> tuple[dict[str, Any], dict[str, Any]]:
    production, manifest = build_spec(
        "window_gauge_svg", "A cardboard water-level gauge",
        "window-gauge", SHOTS, seconds=6,
    )
    # Stage 6 requires a non-empty character registry. No shot references this
    # placeholder, so it never appears in the artwork or affects shot identities.
    production["characters"] = {
        "guide": {
            "libraryId": "hero",
            "name": "Guide",
            "headShape": "round",
            "scale": 1,
            "defaultPose": "stand",
            "defaultExpression": "curious",
            "defaultMotion": "idle",
        }
    }
    return production, manifest


if __name__ == "__main__":
    write_spec(Path(__file__).resolve().parent, *spec())
