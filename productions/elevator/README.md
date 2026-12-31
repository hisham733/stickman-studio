# Elevator — Cartoon 3D educational demo

Arabic 15-second educational short, **كيف يعمل المصعد** ("How an Elevator
Works"), built with the opt-in Cartoon 3D renderer (`remotion-entry/src/studio/cartoon`).

## Deliverables

| Artifact | Path | Notes |
|---|---|---|
| Final MP4 | `deliverables/elevator.mp4` | 1080 × 1920, 30 fps, 450 frames, 15.000 s, H.264 `yuv420p` + AAC 48 kHz stereo, 4,243,831 bytes, SHA-256 `cea528303d65f2eb41f1b33e2400265db23efe151ee6f334e1dea55311d5c2bd` |
| Review preview | `deliverables/elevator-preview-270x480.mp4` | 270 × 480, 30 fps, 450 frames, H.264 + AAC, 770,241 bytes (direct low-res render + ffmpeg remux) |
| Arabic audio | `audio_master/audio-handoff.json` | Stage 5 passed; −16.0 LUFS, −3.1 dBTP, 48 kHz stereo AAC + WAV |
| Review evidence | `work/review/review-ledger.json` | 28/28 approved frames, 3 contact-sheet pages |
| Stage 6 report | `work/stage6-run/reports/production-report.json` | all gates passed G1–G6/G8 (G7 not applicable), final QA `ok: true` |

## Storyboard and timing

| Shot | Frames | Time | Content |
|---|---:|---:|---|
| `s01-lobby` | 0–89 | 0.0–3.0 s | Person walks to call panel, turns, presses button; indicator amber → green |
| `s02-cutaway` | 90–179 | 3.0–6.0 s | Facade clip-plane sweep reveals shaft, cabin, counterweight, ropes, sheave |
| `s03-machine` | 180–299 | 6.0–10.0 s | Motor, gearbox, traction sheave, sheave spokes/red mark, ropes |
| `s04-travel` | 300–389 | 10.0–13.0 s | Cabin rises 7 m while counterweight falls 7 m; sheave rotates with rope travel |
| `s05-summary` | 390–449 | 13.0–15.0 s | Complete cutaway system and balance conclusion |

Mechanics (`remotion-entry/src/educational/elevator/elevatorState.ts`):
`cabinY = 1.35 + 7·e(t)` and `counterweightY = 8.35 − 7·e(t)` over
10.15–12.85 s; rope travel `s = 7·e(t)`; sheave angle `θ = −s / 0.9` (−7.778 rad
at the end); rope segment lengths recomputed from the same `s`. The model has
24 nodes, 99 objects, 57 procedural meshes and 32 materials.

## Audio

- Narration: local Piper voice `ar_JO-kareem-medium` (`models/ar_JO-kareem-medium.onnx`),
  five Arabic lines fitted inside the five shot windows (no overlap).
- SFX: five original stems synthesized with NumPy in `audio_sources/generate_audio.py`
  (lobby footsteps/click/chime, cutaway sweep/sparkles, motor hum, travel swell/
  arrival, warm summary pad/chimes). No samples, no external music.
- Stage 5 master: streaming profile, −16.0 LUFS integrated, −3.1 dBTP true peak.

## Measured processing

| Stage | Measured |
|---|---|
| 28 review stills (`stage3-run-16`, batch, thermal on) | 38.0 s wall; 28/28 succeeded, 0 failed |
| Contact sheets (3 pages, 28 tiles) | 1.21 s |
| Motion preview (450 frames, 270×480, Remotion + ffmpeg) | 36.7 s wall |
| Stage 6 finalize (`stage6-run`) | 58.7 s total: render 41.18 s (video stage 43.03 s), video QA 2.93 s, audio remux 3.30 s, final QA 0.37 s |
| GPU | NVIDIA Quadro M1200 via hardware ANGLE Vulkan 1.4.312, driver 580.196.7.0; no software fallback; concurrency 1 |
| Thermal (`stage6-run/reports/thermal.json`) | CPU 64 → max 79 → end 67 °C; GPU max 51 °C; 86 samples, 0 failed samples, 0 new thermald critical events; limits preflight 75 °C / stop 90 °C / GPU 88 °C |

## Verification

- `remotion-entry`: `tsc -p tsconfig.educational-tests.json` clean; all
  educational Node test scripts in `.cache/educational-tests/tests/` pass,
  including the new `tests/educational-elevator.test.tsx` (all 450 frames
  deterministic, kinematics invariants, cutaway/visibility, particles, SSR
  captions, scene validation, no `GL_POINTS` path).
- Python: `tests/unit/test_cartoon_3d.py` (policy, timeline, source invalidation,
  audio plan/handoff), `test_cinematic_3d.py` (turbofan 3D unchanged) and
  `test_stills_dependencies.py` pass.
- Final MP4 decoded and inspected at frames 0, 86, 110, 150, 220, 300, 360, 390,
  430 and 449; ffprobe confirms 1080×1920 / 30 fps / 450 frames / 15.000 s /
  H.264 + AAC 48 kHz stereo.

## Known limitations

- Character rig is hierarchical rigid parts (no skinning/IK); poses are authored
  in `elevatorState.ts`.
- Captions fade in over 8 frames at each shot start and are hard-cut at shot
  boundaries; frame 0 and shot-first frames therefore show partial caption opacity.
- The low-res preview was produced by a direct Remotion render at `--scale=0.25`
  and ffmpeg mux; the workflow's Stage 6 path has no partial-range preview flag.
- Engine-wide limitations are listed in `docs/CARTOON_3D_ENGINE.md` (8-bit aux
  depth/id budget, single shadow map, screen-space outline pass, 450-frame demo
  policy contract).
