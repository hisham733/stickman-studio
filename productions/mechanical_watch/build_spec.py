"""Run from the repository root with PYTHONPATH=."""

from pathlib import Path
from typing import Any

from templates.educational.build_spec import Shot, build_spec, write_spec

SHOTS = (
    Shot("inside", 90, "Open the watch: lift the crystal and dial to expose the movement",
         "Crystal and dial rise clear of the case",
         "Watch hands already turning at frame 0; movement revealed under the lifted dial",
         "three-quarter front, push in then follow the movement",
         "What's inside?", (0, 45, 68, 89), "Push in; dial and crystal lift away", manipulates_object=False),
    Shot("store", 120, "Rotate the crown to wind the winding gears",
         "Crown flutes turn; crown wheel drives the ratchet; mainspring coils tighten",
         "Crown and winding works stay wound; mainspring stored at full tension",
         "close three-quarter on crown, stem, winding gears and barrel",
         "Store energy", (6, 40, 80, 119), "Hold close; follow crown toward barrel"),
    Shot("release", 150, "Let the mainspring unwind through the barrel and going train",
         "Barrel rotates; energy pulses travel from barrel to centre, third and fourth wheels",
         "Barrel, centre wheel, third wheel and fourth wheel turn in alternating directions",
         "three-quarter on the whole going train, slow push in",
         "Release energy", (6, 60, 110, 149), "Slow push in on the turning train"),
    Shot("transfer", 150, "Show 30-tooth wheels driving 12-tooth pinions in mesh",
         "Teeth engage continuously on the lines of centres",
         "Each 30T wheel turns 2.5 times for one turn of the driven 12T pinion, in opposite directions",
         "close three-quarter on centre wheel, third pinion, third wheel and fourth pinion",
         "Transfer motion", (6, 52, 100, 149), "Orbit slightly; teeth stay meshed"),
    Shot("control", 150, "Demonstrate escapement locking and release",
         "Pallet stones alternately stop and free one escape-wheel tooth as the balance swings",
         "Eight balance beats advance the escape wheel exactly one tooth per release",
         "close three-quarter on balance wheel, pallet fork and escape wheel",
         "Control the speed", (0, 8, 27, 84, 149), "Hold on escapement; beat dots count releases"),
    Shot("hands", 120, "Follow the fourth wheel and motion works to the hands",
         "Fourth-wheel arbor carries the small-seconds hand; centre arbor carries minute and hour hands",
         "Seconds, minute and hour hands sweep at 60:1 and 12:1; 30 s at 120x spans one hour",
         "front three-quarter through the exploded hand layer",
         "Move the hands", (4, 36, 84, 119), "Slow push in; hands visible above the train"),
    Shot("precision", 120, "Reassemble the exploded movement and close the watch",
         "Layers collapse axially; hands, dial, crystal and bezel seat in order",
         "Elegant closed watch runs in three-quarter view with all hands moving",
         "three-quarter reassembly, settle into final hold",
         "Precision in motion", (2, 35, 65, 90, 105, 119), "Pull back and settle; clean final hold"),
)


def spec() -> tuple[dict[str, Any], dict[str, Any]]:
    production, manifest = build_spec(
        "mechanical_watch", "How a Mechanical Watch Works", "mechanical-watch", SHOTS,
        seconds=30, caption_words=4, renderer="svg",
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
    production["backgroundColor"] = "#06101D"
    return production, manifest


if __name__ == "__main__":
    write_spec(Path(__file__).resolve().parent, *spec())
