"""Run from the repository root with PYTHONPATH=."""

from pathlib import Path
from typing import Any

from templates.educational.build_spec import Shot, build_spec, write_spec

SHOTS = (
    Shot("spin", 90, "Rotate the blue 12-tooth driver", "Teeth sweep past the rim light",
         "Driver turning from frame 0", "close three-quarter", "How gears work",
         (0, 45, 89), "Locked close on the driver", manipulates_object=False),
    Shot("mesh", 90, "Bring the orange 36-tooth gear into mesh",
         "Tooth gap meets driver tooth on line of centres",
         "Orange gear meshed and counter-rotating", "pull back to meshed pair",
         "Opposite directions", (0, 16, 34, 89), "Pull back while orange slides in"),
    Shot("ratio", 120, "Drive three complete turns of the blue gear", "Meshing teeth stay in phase",
         "Driven gear completes one turn", "locked on meshed pair", "3 turns become 1",
         (0, 40, 80, 119), "Hold pair; ratio meter fills"),
    Shot("lift", 90, "Wind rope on the coaxial lifting drum", "Rope winds at the drum rim",
         "Suspended weight rises with the drum", "front three-quarter on gear and load",
         "More torque", (0, 25, 50, 75, 89), "Hold drum, rope and load"),
    Shot("overview", 60, "Run the complete working mechanism", "All teeth and rope stay engaged",
         "Weight keeps rising slowly", "three-quarter on complete mechanism",
         "Less speed. More torque.", (0, 20, 40, 59), "Hold three-quarter view",
         manipulates_object=False),
)


def spec() -> tuple[dict[str, Any], dict[str, Any]]:
    production, manifest = build_spec(
        "how_gears_work", "How gears work", "gears", SHOTS, seconds=15, caption_words=4, renderer="svg",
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
