# THE LAST LIGHT — Production Report

## Status: completed

- **Final MP4:** `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_light/deliverables/the_last_light.mp4`
- **SHA-256:** `b9a4a5686c85c1818fefeb840c2cb5b09ee42c1918d99d69638e22ddbd826204`
- **Size:** 7005331 bytes (6.68 MiB)
- **Duration / format:** 60.000 s · 1080×1920 · 30 FPS · 1800 frames · H.264 + AAC stereo 48 kHz
- **Production ID:** `the-last-light` · **Review policy:** `required_for_selected`
- **Story structure:** 6 scenes · 24 shots · no dialogue/narration · original music/SFX
- **Render path:** Stage 6 → existing Stage 2 `StudioFilm` video-only render (`--muted`) → copy-only AAC remux
- **Final gates:** G1–G6 and G8 passed; G7 `not_applicable` (fresh render)
- **Stage 3/4 review:** 12 selected stills approved in Stage 4 contact-sheet ledger
- **Audio:** Stage 5 validated master; AAC integrated loudness -16.0 LUFS; true peak -1.9 dBTP; clipping samples 0; WAV and AAC post-encode validation passed

## Deliverables

| Deliverable | Path |
|---|---|
| Final MP4 | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_light/deliverables/the_last_light.mp4` |
| ProductionSpec | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_light/production_spec.json` |
| Shot manifest | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_light/shot_manifest.json` |
| StudioProduction | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_light/studio_production.json` |
| Audio handoff | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_light/audio_master/audio-handoff.json` |
| Audio master/AAC validation report | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_light/artifacts/audio_master_report.json` / `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_light/artifacts/aac_validation_report.json` |
| Stage 3/4 visual review evidence | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_light/artifacts/stage4_contact_sheet_summary.json`, `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_light/artifacts/stage4_review_summary.json`, `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_light/work/review/sheet-cache/entries/28/28932eb668fe91b4197106e6adb1ef48bfe41b09ffbf2fb89bea2c10ea50dfaf/page-0001.jpg` |
| Stage 6 production report | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_light/work/stage6-workspace/run/reports/production-report.json` |
| Final QA report | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_light/artifacts/final_qa_report.json` |
| Timing breakdown | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_light/artifacts/production_timing_breakdown.json` |
| Deliverables manifest | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_light/artifacts/deliverables_manifest.json` |

## Actual timing breakdown

| Phase | Measured seconds |
|---|---:|
| ProductionSpec/capability preflight | 9.151 |
| Stage 3 stills (12 selected frames) | 73.634 |
| Stage 4 contact sheet | 1.596 |
| Stage 4 review action (automated processing) | 0.020 |
| Stage 5 audio master + AAC validation | 35.170 |
| Stage 6 orchestration wall | 419.497 |
| **Automated measured total** | **539.068** |
| Human authoring/review wall time | **not captured** |

Stage 6 internal: plan 10.906s, gate 0.256s, video-only render 304.901s, video-only QA 23.756s, audio remux/frame-integrity stage 53.760s (mux 0.270 s, post-AAC validation 3.297 s), final QA 0.396s, publish 0.054s.

**Target caveat:** Human authoring/review wall time was not explicitly recorded, so total production time and the 60–75 minute end-to-end target are not claimed.

## Limitations

- Existing Stage 2 built-in backdrops/templates/props were used without modifying the renderer. The child's candle uses the existing lantern prop scaled small; atmospheric fog/rain visual effects are not built-in visual primitives (rain/wind are original audio textures).
- Original music/SFX were synthesized locally as production source assets and mixed/validated through Stage 5.
- No additional stages or infrastructure were added; no Git commit was created.
