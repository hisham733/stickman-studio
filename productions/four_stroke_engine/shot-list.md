# How a Four-Stroke Engine Works — 60 seconds at 30 fps

Production `four_stroke_engine`, 1080 × 1920, 1800 frames, English captions, Remotion + WebGL2/Hybrid. Stage 5 audio mastering and Stage 6 final video are intentionally not run until human visual approval.

Starting object: a machined cutaway four-stroke gasoline engine already running on a dark navy studio stage. Across the film the camera reveals its internal components, isolates intake, compression, spark ignition, power and exhaust, runs two complete cycles, then pulls back to show crank torque driving the gearbox, driveshaft, differential and wheels.

| Frames / time | Operation | Contact point | Visible result carried forward | View and reason | Caption | Review frames |
|---|---|---|---|---|---|---|
| 0–179 / 0–6 s | Cutaway engine runs one complete cycle | Crank pin, rod, piston, valves, cam lobes, timing chain and spark plug all move together | Every component is named; cycle strip tracks the active stroke from frame 0 | Three-quarter front, slow push in on complete cutaway | Inside the engine | 0, 84, 150 |
| 180–389 / 6–13 s | Intake valve opens as piston descends | Intake valve head drops; blue air-fuel particles enter through port | Cylinder fills with blue mixture; exhaust valve stays closed | Close three-quarter on intake port, valves, chamber and piston | Intake fills cylinder | 60, 120 |
| 390–599 / 13–20 s | Both valves close; piston rises | Piston crown compresses the mixture toward closed valves | Chamber shrinks and mixture becomes dense and bright; valves stay sealed | Close three-quarter on chamber, valves and piston | Compression squeezes | 60, 150 |
| 600–749 / 20–25 s | Spark plug fires at TDC | Spark jumps at electrode; flame kernel expands | Combustion starts at the top with both valves closed | Tight three-quarter on spark plug and chamber roof | Spark ignites | 18, 36, 90 |
| 750–959 / 25–32 s | Expanding gases push piston down | Flame pressure meets piston crown; rod swings crank pin | Crank turns through power stroke with both valves closed | Close three-quarter following piston, rod and crank | Power drives down | 50, 150 |
| 960–1169 / 32–39 s | Exhaust valve opens; piston rises | Exhaust valve head drops; hot gas flows through port | Chamber empties; intake valve stays closed | Close three-quarter on exhaust valve, port and piston | Exhaust gases leave | 65, 150 |
| 1170–1469 / 39–49 s | Run two complete four-stroke cycles | All four strokes repeat; crank sprocket and cam sprocket stay 2:1 | Phase strip advances through all four strokes twice; crank turns twice per cam turn | Full cutaway, slow orbit | Four strokes repeat | 20, 57, 94, 131, 280 |
| 1470–1709 / 49–57 s | Pull back to reveal full powertrain | Crank torque passes through 20T→40T gearbox, driveshaft, 45T/15T differential to wheels | Engine keeps cycling; both wheels turn at one sixth of crank speed | Pull back from cutaway to full powertrain | Power reaches wheels | 55, 120, 230 |
| 1710–1799 / 57–60 s | Hold complete powertrain running | Combustion, gearbox, driveshaft, differential and wheels turn together | Working result: four strokes become smooth wheel rotation at 6:1 reduction | Full powertrain, slow push in and final hold | Engine to wheels | 45, 88 |

## Mechanical invariants

- Crank angle θ is measured from TDC: 0–180° intake, 180–360° compression, 360–540° power, 540–720° exhaust.
- Slider-crank geometry is exact at every frame: crank radius 110, connecting rod 300, bore axis x=0; piston crown sits 58 above the wrist pin.
- Both valves are closed whenever the piston is near TDC; intake lift is positive only for 0<θ<180, exhaust lift only for 540<θ<720, with peak lift 18 at mid-stroke.
- Camshaft speed is exactly half crankshaft speed. The 18T crank sprocket and 36T cam sprocket use the shared phase-locked tooth relation; intake and exhaust cam lobes are 270° apart and point straight down at their stroke midpoints.
- Spark fires at θ=366° (top of the power stroke, after TDC), when both valves are closed. The flame kernel decays before BDC.
- Transmission 20T→40T gives 2:1 reduction; final drive 45T/15T gives 3:1 reduction; wheel speed is exactly 1/6 of crank speed. All meshing gears use the same phase-lock relation and are tested for tooth clearance over all 1800 frames.

## Overrides and unverified items

- Sound is specified as original synchronized effects only, with no narration or music. Audio source stems/plan are prepared; Stage 5 mastering and Stage 6 final video are intentionally not run until visual approval.
- Stills cannot verify motion smoothness, caption reveal timing in motion, or sound sync; those remain for review after approval.
