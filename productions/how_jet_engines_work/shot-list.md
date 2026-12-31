# How a Jet Engine Works — 120 seconds at 30 fps

Production `how_jet_engines_work`, 1080 × 1920, 3600 frames, English captions, Remotion + WebGL2/Hybrid. Stage 5 audio mastering and Stage 6 final video are intentionally not run until human visual approval.

Starting object: a high-bypass two-spool turbofan on a dark navy studio stage, introduced by an airliner accelerating on a runway. The camera isolates the engine in an exploded assembly, then explains intake, bypass split, compression, continuous combustion, turbines and shafts, exhaust thrust, and the synchronized complete engine before reassembling it and ending on the aircraft climbing above the clouds.

| Frames / time | Operation | Contact point | Visible result carried forward | View and reason | Caption | Review frames |
|---|---|---|---|---|---|---|
| 0–239 / 0–8 s | Aircraft accelerates; camera pushes into the spinning turbofan | Gear rolls on runway; fan and spinner rotate | Speed builds and the view settles on the fan close-up | Low tracking shot pushing to front three-quarter engine close-up | What makes a jet fly? | 25, 110, 190, 228 |
| 240–539 / 8–18 s | Isolate engine and explode its modules along the axis | Fan, compressor, combustor, turbine and nozzle slide apart | Five labelled modules hang in order around the shaft axis | Vertical exploded three-quarter view | Inside the turbofan | 70, 180, 288 |
| 540–959 / 18–32 s | Orbit toward intake as the 18-blade fan draws air in | Air particles converge into intake and accelerate through fan | Camera looks into spinning fan with air streaming | Side cutaway swinging to front three-quarter on fan | It starts with air | 70, 250, 405 |
| 960–1319 / 32–44 s | Show air splitting into bypass and core streams | Dense blue bypass stream passes around the core from the splitter | Most air visibly goes around the core; ratio ≈ 10:1 | Side cutaway pushing on bypass/core | Most air bypasses | 70, 200, 335 |
| 1320–1739 / 44–58 s | Travel into compressor through rotor/stator rows | N2 rotors spin past fixed stators as annulus narrows | Flow warms blue→amber; pressure rises, flow area shrinks | Close travelling cutaway along stages | Compress the air | 80, 250, 405 |
| 1740–2159 / 58–72 s | Reveal combustor with fuel injectors and continuous flame | Fuel droplets mix with hot compressed air and burn steadily | Steady orange-white flame raises temperature and energy; no explosions | Close three-quarter orbit | Continuous combustion | 65, 225, 405 |
| 2160–2579 / 72–86 s | Hot gas expands through HPT and LPT; shafts highlighted | Turbine rotors spin in hot stream; N1 and N2 shafts connect spools | LPT drives fan+LPC on N1; HPT drives HPC on N2 | Close on turbine, slight pull-back | Turbines drive both | 65, 220, 405 |
| 2580–2939 / 86–98 s | Bypass and core streams accelerate rearward out of nozzles | Bright core jet and blue bypass stream leave nozzles | Rearward momentum produces forward thrust | Rear-side cutaway on nozzles | Exhaust makes thrust | 70, 190, 335 |
| 2940–3299 / 98–110 s | Orbit the complete transparent cutaway | All components and both streams run synchronized | One continuous flow from intake to exhaust | Smooth three-quarter orbit | Every part in sync | 60, 175, 290, 350 |
| 3300–3449 / 110–115 s | Slide exploded modules back together | Fan, compressor, combustor, turbine and nozzle close along axis | Modules lock, airflow and flame return, nacelle closes | Three-quarter reassembly | One complete engine | 25, 85, 140 |
| 3450–3599 / 115–120 s | Aircraft lifts off and climbs above the clouds | Nose rotates up, gear retracts, turbofans spool; clouds drop below | Aircraft climbs into clear sky above the cloud deck | Low chase shot | Air in. Thrust out. | 15, 75, 145 |

## Mechanical invariants

- Two-spool model: **N1** low-pressure spool = fan + 3-stage LPC + 4-stage LPT; **N2** high-pressure spool = 5-stage HPC + 2-stage HPT. Coaxial shafts: N1 is the inner gold shaft, N2 the outer half-shell shaft around it.
- Both spools rotate in the same direction; N2 speed is exactly 2.5 × N1 speed at every frame (`spoolAngleAt`). Blade rows on N1 share one angle, rows on N2 share another, stators are fixed at 0°.
- High-bypass geometry: bypass annulus sits between the nacelle inner wall and core cowl outer wall; bypass ratio is 10:1 (~91% of air bypasses). The bypass particle stream carries 80 particles vs 18 core particles.
- Compressor flow area decreases stage to stage (hub radius rises, tip radius falls): HPC annulus area falls from 5,904 to 972 square units. Combustor diffuser expands, HPT/LPT annulus expands with heat addition, and the core nozzle contracts to accelerate the exhaust.
- Combustion is continuous: a deterministic smooth flicker (0.72–1.0) never reaches zero; there are no repeated explosion pulses. Fuel is injected at six points.
- Airflow colors: cool blue intake → cyan → teal → yellow → amber through compression → orange in the combustor → bright gold exhaust. Bypass stays blue throughout.
- Flow direction is +x (rearward) for both streams; thrust direction is −x (forward), opposite the exhaust. Particle path mapping accelerates rearward (speed factor 0.6 → 1.4 along the path).
- Exploded-view module offsets are scalar functions of one explode value shared by geometry and callout anchors; reassembly reverses the same function.

## Overrides and unverified items

- Sound is specified as original synchronized effects only, with no narration or music. 11 WAV stems and `audio_plan.json` are prepared; Stage 5 mastering and Stage 6 final video are not run until visual approval.
- Stills cannot verify motion smoothness, caption reveal timing in motion or sound sync; those remain for review after approval.
