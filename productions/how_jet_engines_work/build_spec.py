"""Run from the repository root with PYTHONPATH=."""

from pathlib import Path
from typing import Any

from templates.educational.build_spec import Shot, build_spec, write_spec

# 11 shots cover exactly 120 s (3,600 frames) in the timeline brief order.
SHOTS = (
    Shot("runway", 240,
         "Aircraft accelerates along the runway; camera pushes into the spinning turbofan under the wing",
         "Landing gear rolls on the runway; fan blades and spinner rotate inside the intake",
         "Speed builds and the view settles on the spinning fan close-up",
         "low side tracking shot pushing to a front three-quarter engine close-up",
         "What makes a jet fly?", (25, 110, 190, 228),
         "Track the takeoff run, then push in to the spinning fan"),
    Shot("exploded", 300,
         "Isolate the engine and pull it apart into an exploded assembly along its axis",
         "Module seams separate: fan, compressor, combustor, turbine and nozzle slide apart",
         "Five labelled modules hang in order around the coaxial shaft axis",
         "vertical exploded three-quarter view with slow zoom",
         "Inside the turbofan", (70, 180, 288),
         "Slow zoom on the exploded assembly"),
    Shot("fan", 420,
         "Orbit toward the intake as the 18-blade fan spins and draws air in",
         "Air particles converge into the intake and accelerate through the fan",
         "The camera looks into the spinning fan with air streaming through",
         "side cutaway swinging to front three-quarter on the fan",
         "It starts with air", (70, 250, 405),
         "Swing the camera toward the rotating fan"),
    Shot("bypass", 360,
         "Show the intake air splitting into the bypass duct and the core",
         "Airflow splits at the splitter; the dense blue bypass stream passes around the core",
         "Most air visibly goes around the core through the bypass duct",
         "side cutaway, slow push on bypass and core streams",
         "Most air bypasses", (70, 200, 335),
         "Slow push in on the split between bypass and core"),
    Shot("compressor", 420,
         "Travel into the compressor through alternating rotor and stator rows",
         "N2 rotor blades spin past fixed stators while the annulus narrows",
         "Flow colors warm from blue to amber as pressure rises and flow area shrinks",
         "close travelling cutaway along the compressor stages",
         "Compress the air", (80, 250, 405),
         "Travel along the compressor stages"),
    Shot("combustor", 420,
         "Reveal the combustor with fuel injectors spraying into a continuous flame",
         "Fuel droplets mix with hot compressed air and burn continuously",
         "A steady orange-white flame raises temperature and energy without explosions",
         "close three-quarter on glowing combustor with slow orbit",
         "Continuous combustion", (65, 225, 405),
         "Slow orbit around the combustor"),
    Shot("turbine", 420,
         "Show hot gas expanding through HPT and LPT while the two shafts light up",
         "Turbine rotors spin in the hot stream; N1 and N2 shafts connect to their spools",
         "LPT turns the fan and LPC via N1; HPT turns HPC via N2",
         "close on turbine with shaft highlight and slight pull-back",
         "Turbines drive both", (65, 220, 405),
         "Pull back slightly to reveal both coaxial shafts"),
    Shot("exhaust", 360,
         "Accelerate bypass and core streams rearward out of the nozzles",
         "Bright core jet and blue bypass stream leave the nozzles with long streaks",
         "Rearward momentum produces forward thrust",
         "rear-side cutaway on nozzles with camera drift",
         "Exhaust makes thrust", (70, 190, 335),
         "Drift around the nozzles as the exhaust streams accelerate"),
    Shot("full", 360,
         "Orbit the complete transparent cutaway with every component synchronized",
         "Fan, compressor, combustor flame, turbines, shafts and both streams run together",
         "One continuous flow from intake to exhaust in a single running engine",
         "smooth three-quarter orbit around the whole engine",
         "Every part in sync", (60, 175, 290, 350),
         "Smooth camera orbit around the complete transparent cutaway"),
    Shot("reassemble", 150,
         "Slide the exploded modules back together into a complete engine",
         "Fan, compressor, combustor, turbine and nozzle close along the shaft axis",
         "Modules lock together, airflow and flame return and the nacelle closes",
         "three-quarter on the reassembling engine",
         "One complete engine", (25, 85, 140),
         "Watch the modules slide back together"),
    Shot("climb", 150,
         "Return to the aircraft lifting off and climbing above the clouds",
         "Nose rotates up, landing gear retracts, turbofans spool as clouds drop below",
         "Aircraft climbs into clear sky above the cloud deck",
         "low chase shot following the climbing aircraft",
         "Air in. Thrust out.", (15, 75, 145),
         "Follow the aircraft climbing above the clouds"),
)


def spec() -> tuple[dict[str, Any], dict[str, Any]]:
    production, manifest = build_spec(
        "how_jet_engines_work",
        "How a Jet Engine Works",
        "turbofan-engine",
        SHOTS,
        seconds=120,
        caption_words=5,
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
