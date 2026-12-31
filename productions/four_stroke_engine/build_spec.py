"""Run from the repository root with PYTHONPATH=."""

from pathlib import Path
from typing import Any

from templates.educational.build_spec import Shot, build_spec, write_spec

SHOTS = (
    Shot("cutaway", 180,
         "Reveal the cutaway engine already running through one complete cycle",
         "Crank, connecting rod, piston, valves, camshaft, timing chain and spark plug move together",
         "Every internal component is named and synchronized; the cycle strip tracks intake, compression, power and exhaust",
         "three-quarter front, slow push in on the complete cutaway",
         "Inside the engine", (0, 84, 150), "Slow push in; stage labels appear in sequence"),
    Shot("intake", 210,
         "Intake valve opens as the piston descends and draws in air and fuel",
         "Intake valve head drops into the chamber; blue mixture particles flow through the port",
         "Cylinder fills with cool blue mixture; exhaust valve stays seated",
         "close three-quarter on intake port, valves, chamber and piston",
         "Intake fills cylinder", (60, 120), "Hold close; follow particles into the cylinder"),
    Shot("compression", 210,
         "Both valves close while the piston rises and squeezes the mixture",
         "Piston crown rises toward the closed valves; chamber volume shrinks",
         "Mixture becomes dense and bright; both valves remain sealed",
         "close three-quarter on chamber, valves and rising piston",
         "Compression squeezes", (60, 150), "Slow push in on shrinking chamber"),
    Shot("spark", 150,
         "Spark plug fires at top dead center as the flame kernel grows",
         "Spark jumps at the electrode; flame expands across the chamber",
         "Combustion starts with both valves closed and piston at the top",
         "tight three-quarter on spark plug, chamber roof and piston crown",
         "Spark ignites", (18, 36, 90), "Slow orbit around spark plug"),
    Shot("power", 210,
         "Expanding gases drive the piston down and turn the crankshaft",
         "High-pressure flame pushes the piston crown; connecting rod swings the crank pin",
         "Crankshaft accelerates through the power stroke with both valves closed",
         "close three-quarter that follows piston, connecting rod and crank",
         "Power drives down", (50, 150), "Follow piston downward to crank"),
    Shot("exhaust", 210,
         "Exhaust valve opens and the rising piston pushes hot gases out",
         "Exhaust valve head drops; orange exhaust particles flow through the port",
         "Chamber empties; intake valve remains closed until the next cycle",
         "close three-quarter on exhaust valve, port and rising piston",
         "Exhaust gases leave", (65, 150), "Hold close; follow gases out of the port"),
    Shot("cycle", 300,
         "Run two complete four-stroke cycles continuously",
         "All four strokes repeat while the crank turns twice and the cam turns once per cycle",
         "Phase strip advances through intake, compression, power and exhaust twice; crank and cam sprockets stay phase-locked 2:1",
         "full engine cutaway, slow orbit with the complete cycle visible",
         "Four strokes repeat", (20, 57, 94, 131, 280), "Slow orbit over two complete cycles"),
    Shot("transfer", 240,
         "Pull back to reveal flywheel, gearbox, driveshaft, differential and driven wheels",
         "Crank torque passes through the 20T-40T gearbox, driveshaft, 3:1 differential and wheels",
         "Both wheels turn at one sixth of crank speed while the engine keeps running",
         "pull back from cutaway to full powertrain",
         "Power reaches wheels", (55, 120, 230), "Pull back to reveal the powertrain"),
    Shot("finale", 90,
         "Hold the complete powertrain running with combustion and wheels in sync",
         "Engine cycles, gearbox, driveshaft, differential and wheels all turn together",
         "A complete working result: four strokes become smooth wheel rotation at 6:1 reduction",
         "full powertrain, slow push in and final hold",
         "Engine to wheels", (45, 88), "Slow push in; settle on working powertrain"),
)


def spec() -> tuple[dict[str, Any], dict[str, Any]]:
    production, manifest = build_spec(
        "four_stroke_engine",
        "How a Four-Stroke Engine Works",
        "four-stroke-engine",
        SHOTS,
        seconds=60,
        caption_words=4,
        renderer="hybrid",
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
