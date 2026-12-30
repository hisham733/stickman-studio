# How gears work — 15 seconds at 30 fps

Production `how_gears_work`, 1080 × 1920, 450 frames, English captions, Remotion + SVG, original synchronised sound effects (Stage 5 not run yet).

Starting object: a blue 12-tooth driver on a workbench. It stays visible or implied in every view. The viewer should be able to verify at the end that three turns of the small driver become one turn of the large gear, and that the large gear's coaxial drum lifts a load slowly with more torque.

| Frames / time | Operation | Contact point | Visible result carried forward | View and reason | Caption | Review frames |
|---|---|---|---|---|---|---|
| 0–89 / 0–3 s | Rotate the blue 12-tooth driver | Teeth sweep past the rim light | Driver already turning at frame 0; thickness, pockets and marker visible | Close three-quarter on the driver to show tooth form and thickness | How gears work | 0, 45, 89 |
| 90–179 / 3–6 s | Slide the orange 36-tooth gear in and mesh it | Tooth gap meets driver tooth on the line of centres | Orange gear stays meshed and counter-rotates at 1/3 the driver's speed | Camera pulls back from the driver to the meshed pair | Opposite directions | 0, 16, 34, 89 |
| 180–299 / 6–10 s | Drive three complete turns of the blue gear | Meshing teeth stay in phase | Driven gear completes exactly one turn; ratio meter fills 3 blue pips and 1 orange ring | Locked on both gears and the ratio meter | 3 turns become 1 | 0, 40, 80, 119 |
| 300–389 / 10–13 s | Wind the rope on the small coaxial lifting drum | Rope winds at the drum rim; load hangs from the rope | Drum turns with the 36-tooth gear and the suspended weight rises continuously | Front three-quarter framing gear, drum, rope and load | More torque | 0, 25, 50, 75, 89 |
| 390–449 / 13–15 s | Run the complete working mechanism | All teeth and the rope remain engaged | Weight keeps rising; driver is fast, driven gear and drum are slow | Three-quarter angle showing the whole gear train and winch | Less speed. More torque. | 0, 20, 40, 59 |

## Mechanical invariants

- Module 13 world units for both gears; tooth pitch = 13π; blue pitch radius 78, orange pitch radius 234.
- Centre distance = 312 = 13 × (12 + 36) / 2; tooth depth and backlash are fixed in `remotion-entry/src/educational/gears.ts`.
- Orange rotation is phase-locked to blue with the adapted Opus Gears relation; `3` blue turns produce `1` orange turn, opposite direction.
- The drum is coaxial with the orange gear, so drum rotation equals orange rotation. Rope paid out or wound is `drum radius × drum angle`.
- Shots 1–2 carry 540° of blue rotation each, shot 3 carries exactly 1080° (three turns), shot 4 carries 540° and shot 5 carries 360°. State is computed from phase plus cumulative phase starts, never from the previous frame.

## Overrides and unverified items

- Sound is specified as original synchronised effects only, with no narration or music. Stage 5 audio mastering and Stage 6 final video are intentionally not run until visual approval.
- Stills cannot verify motion smoothness, caption reveal timing in motion, or sound sync; those remain for review after approval.
