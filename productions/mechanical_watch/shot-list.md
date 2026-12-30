# How a Mechanical Watch Works — 30 seconds at 30 fps

Production `mechanical_watch`, 1080 × 1920, 900 frames, English captions, Remotion + SVG. Stage 5 audio mastering and Stage 6 final video are intentionally not run until human visual approval.

Starting object: a polished steel mechanical watch with a deep-blue dial on a navy studio backdrop. Across the film the crystal and dial lift away, the movement is exposed in exploded layers, energy is stored, released and transferred through the going train, the escapement locks and releases, the hands are shown, and the watch closes again.

| Frames / time | Operation | Contact point | Visible result carried forward | View and reason | Caption | Review frames |
|---|---|---|---|---|---|---|
| 0–89 / 0–3 s | Open the watch: lift crystal and dial to expose movement | Dial/crystal rise clear of case | Hands sweep from frame 0; movement revealed under lifted dial | Three-quarter front, push in then follow movement | What's inside? | 0, 45, 68, 89 |
| 90–209 / 3–7 s | Rotate crown to wind winding gears | Crown flutes turn; crown wheel drives ratchet; mainspring coils tighten | Crown and winding works stay wound; mainspring stored at full tension | Close three-quarter on crown, stem, winding gears and barrel | Store energy | 6, 40, 80, 119 |
| 210–359 / 7–12 s | Let mainspring unwind through barrel and going train | Barrel rotates; energy pulses travel barrel → centre → third → fourth | All four wheels turn in alternating directions | Three-quarter on whole going train, slow push in | Release energy | 6, 60, 110, 149 |
| 360–509 / 12–17 s | Show 30T wheels driving 12T pinions in mesh | Teeth engage continuously on lines of centres | Each 30T wheel turns 2.5× per driven 12T pinion turn, opposite directions | Close three-quarter on centre, third and fourth wheels | Transfer motion | 6, 52, 100, 149 |
| 510–659 / 17–22 s | Demonstrate escapement locking and release | Pallet stones stop and free one escape tooth as balance swings | Eight balance beats advance escape wheel one tooth per release | Close three-quarter on balance, pallet fork and escape wheel | Control the speed | 0, 8, 27, 84, 149 |
| 660–779 / 22–26 s | Follow fourth wheel and motion works to hands | Fourth-wheel arbor carries small seconds; centre carries minute/hour | Seconds, minute, hour sweep at 60:1 and 12:1; 30 s at ×120 spans one hour | Front three-quarter through exploded hand layer | Move the hands | 4, 36, 84, 119 |
| 780–899 / 26–30 s | Reassemble exploded movement and close watch | Layers collapse axially; hands, dial, crystal seat in order | Elegant closed watch runs in three-quarter view | Three-quarter reassembly, settle into final hold | Precision in motion | 2, 35, 65, 90, 105, 119 |

## Mechanical invariants

- Module 5 for the going train; pitch radii equal `5 × teeth / 2`; all centre distances are exact: B–C 120, C–T 105, T–F 105, F–E 100; crown pair module 4, crown wheel–ratchet centre distance 72.
- Gear ratio: 36/12 × 30/12 × 30/12 × 30/10 = 56.25:1 barrel-to-escape. 15-tooth escape wheel steps exactly 24° per release; barrel steps 24/56.25 = 0.426666…° per beat.
- All meshing pairs use `lockedRotation` from `gears.ts`; teeth stay phase-locked and clear at every frame (asserted for all 900 frames in `remotion-entry/tests/educational-mechanical-watch.test.tsx`).
- Mainspring tension tightens from 0.30 to 1.00 only while the crown is turned in shot 2; it unwinds monotonically through shots 3–7. Crown and ratchet hold their final wound angles after shot 2.
- Shot 5 has eight discrete beats of 18 frames: lock, then release during balance zero-crossing; escape wheel advances one tooth per release and holds while locked.
- Hands use absolute frame: at ×120 speed one frame = 4 simulated seconds; 900 frames span exactly one hour (10:08:00 → 11:07:56 displayed; 10:07:56 → 11:08:00 by completed intervals). Second hand steps 24°/frame, minute 0.4°/frame, hour 1/30°/frame → exact 60:1 and 12:1 ratios.
- Exploded layers translate along z with coaxial arbors connecting wheel/pinion layers; no floating parts.
