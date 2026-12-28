# THE LAST INCH — THE GOLD WAS RIGHT THERE — Independent Production Report

## Status: completed — independent rebuild

This is a new, independent production (`the-last-inch-reimagined`). No previous THE LAST INCH production folder, assets, source, reports, or video were inspected or reused.

- **Final MP4:** `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_inch_reimagined/deliverables/the_last_inch_reimagined.mp4`
- **SHA-256:** `1d21e95029007e255ccda2760a82b35dbbddb5adfb971ccd6241bf2b1b1d968b`
- **Size:** 7098685 bytes (6.77 MiB)
- **Format:** 60.000 s · 1080×1920 · 30 FPS · 1800 frames · H.264 + AAC stereo 48 kHz
- **Structure:** 24 shots · 6 scenes · no dialogue/narration · original music/SFX
- **Main characters:** Persistent Miner with red scarf (square silhouette); Impatient Miner with blue scarf (round silhouette), consistent across all shots
- **Render path:** existing Stage 2 `StudioFilm` video-only render (`--muted`) → copy-only AAC remux → final QA/publish
- **Gates:** G1–G6 and G8 passed; G7 `not_applicable` (fresh render)
- **Visual review:** 12 selected stills approved via Stage 4 contact-sheet review
- **Audio:** Stage 5 validated; AAC integrated loudness -15.9 LUFS, true peak -2.3 dBTP, clipping samples 0; WAV + AAC post-encode validation passed
- **Final message:** `YOU MAY BE CLOSER THAN YOU THINK.`

## Deliverables

| Deliverable | Path |
|---|---|
| Final MP4 | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_inch_reimagined/deliverables/the_last_inch_reimagined.mp4` |
| ProductionSpec | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_inch_reimagined/production_spec.json` |
| Shot manifest | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_inch_reimagined/shot_manifest.json` |
| StudioProduction | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_inch_reimagined/studio_production.json` |
| Audio handoff | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_inch_reimagined/audio_master/audio-handoff.json` |
| Audio master / AAC validation report | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_inch_reimagined/artifacts/audio_master_report.json` / `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_inch_reimagined/artifacts/aac_validation_report.json` |
| Stage 3/4 visual review evidence | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_inch_reimagined/artifacts/stage4_contact_sheet_summary.json`, `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_inch_reimagined/artifacts/stage4_review_summary.json`, `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_inch_reimagined/work/review/sheet-cache/entries/2e/2ea633d1ec64ad2171aff47e1f81db9ea3b6dcc62b6dbf0b83cbb0cff1879ca6/page-0001.jpg` |
| Stage 6 production report | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_inch_reimagined/work/stage6-workspace/run/reports/production-report.json` |
| Final QA report | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_inch_reimagined/artifacts/final_qa_report.json` |
| Timing breakdown | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_inch_reimagined/artifacts/production_timing_breakdown.json` |
| Deliverables manifest | `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_inch_reimagined/artifacts/deliverables_manifest.json` |

## Actual timing breakdown

| Phase | Measured seconds |
|---|---:|
| Preflight plan/capability validation | 11.946 |
| Stage 3 stills (12 selected frames) | 78.009 |
| Stage 4 contact sheet | 2.326 |
| Stage 4 review action (automated) | 0.020 |
| Stage 5 audio master + AAC validation | 30.139 |
| Stage 6 orchestration wall | 435.993 |
| **Automated measured total** | **558.433** |
| Human authoring/review wall time | **not explicitly captured** |

Stage 6 internal: plan 12.096s, gate 0.340s, video-only render 317.548s, video-only QA 25.595s, audio remux/frame-integrity stage 54.058s (mux 0.273s, post-AAC validation 3.380s), final QA 0.428s, publish 0.065s.

**Target caveat:** human authoring/review wall time was not explicitly captured, so total production time and any 60–75 minute end-to-end target are not claimed.

## Limitations

- Built-in Stage 2 general-purpose components were used without modifying the renderer. The available built-in mining tool is `shovel` (used with the built-in `dig` motion); no pickaxe visual model exists in the renderer, though pickaxe-impact sound design and digging animation are present.
- Gold deposit/vein is expressed with built-in golden lantern props, dirt/rock piles, and warm lighting; no custom gold prop or renderer changes were added.
- Original audio was synthesized locally and mastered/validated through Stage 5; no external assets used.
- No Git commit created; work is isolated under `productions/the_last_inch_reimagined/`.
