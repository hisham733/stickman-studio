# FLEXORA — Queue Management System: Production Report

## Status: completed

- **Final MP4:** `/home/hisham/Desktop/new_div/stickman-studio/productions/flexora_queue_management/deliverables/flexora_queue_management.mp4`
- **SHA-256:** `0e77527b173141c4cb6f46585acb32471f52c4956eac7135ec25ec7a7be1d083`
- **Size:** 20336292 bytes (19.39 MiB)
- **Duration / format:** 142.000 s · 1920×1080 · 30 FPS · 4260 frames · H.264 + AAC stereo 48000 Hz
- **Production ID:** `flexora-queue-management` · **Review policy:** `required_for_selected`
- **Story structure:** 10 scenes · 10 shots · English narration · original music/SFX · synchronized captions
- **Render path:** Stage 6 → existing Stage 2 `StudioFilm` video-only render (`--muted`) → copy-only AAC remux
- **Final gates:** all applicable gates passed; G7 `not_applicable` (fresh render)
- **Stage 3/4 review:** 16 selected stills approved in Stage 4 contact-sheet ledger
- **Audio:** Stage 5 validated master; AAC integrated loudness -16.0 LUFS; true peak -1.5 dBTP; LRA 1.6 LU; clipping samples 0; no silence ≥0.5 s below -50 dB

## Deliverables

| Deliverable | Path |
|---|---|
| Final MP4 | `/home/hisham/Desktop/new_div/stickman-studio/productions/flexora_queue_management/deliverables/flexora_queue_management.mp4` |
| Captions SRT | `/home/hisham/Desktop/new_div/stickman-studio/productions/flexora_queue_management/deliverables/flexora_queue_management.srt` |
| ProductionSpec | `/home/hisham/Desktop/new_div/stickman-studio/productions/flexora_queue_management/production_spec.json` |
| Shot manifest | `/home/hisham/Desktop/new_div/stickman-studio/productions/flexora_queue_management/shot_manifest.json` |
| StudioProduction | `/home/hisham/Desktop/new_div/stickman-studio/productions/flexora_queue_management/studio_production.json` |
| Audio handoff | `/home/hisham/Desktop/new_div/stickman-studio/productions/flexora_queue_management/audio_master/audio-handoff.json` |
| Audio master/AAC validation report | `/home/hisham/Desktop/new_div/stickman-studio/productions/flexora_queue_management/artifacts/audio_master_report.json` / `/home/hisham/Desktop/new_div/stickman-studio/productions/flexora_queue_management/artifacts/aac_validation_report.json` |
| Stage 3/4 visual review evidence | `/home/hisham/Desktop/new_div/stickman-studio/productions/flexora_queue_management/artifacts/stage4_contact_sheet_summary.json`, `/home/hisham/Desktop/new_div/stickman-studio/productions/flexora_queue_management/artifacts/stage4_review_summary.json`, `/home/hisham/Desktop/new_div/stickman-studio/productions/flexora_queue_management/artifacts/deliverables_manifest.json` |
| Stage 6 production report | `/home/hisham/Desktop/new_div/stickman-studio/productions/flexora_queue_management/work/stage6-run/reports/production-report.json` |
| Final QA report | `/home/hisham/Desktop/new_div/stickman-studio/productions/flexora_queue_management/artifacts/final_qa_report.json` |
| Timing breakdown | `/home/hisham/Desktop/new_div/stickman-studio/productions/flexora_queue_management/artifacts/production_timing_breakdown.json` |
| Deliverables manifest | `/home/hisham/Desktop/new_div/stickman-studio/productions/flexora_queue_management/artifacts/deliverables_manifest.json` |

## Actual timing breakdown

| Phase | Measured seconds |
|---|---:|
| ProductionSpec/capability preflight (plan) | 16.372 |
| Stage 3 stills (16 selected frames) | 214.651 |
| Stage 4 contact sheet | 8.082 |
| Stage 4 review action (automated processing) | 0.036 |
| Stage 5 audio master + AAC validation | 107.711 |
| Stage 6 orchestration wall | 1162.836 |
| **Automated measured total** | **1509.688** |
| Human authoring/review wall time | **not captured** |

Stage 6 internal: plan 16.372s, gate 0.578s, policy_resolution 0.000s, video_reuse_check 0.000s, video_render 839.951s, video_only_qa 65.344s, audio_remux 174.609s, audio_post_validation 0.000s, final_qa 0.538s, publish 0.407s, report 0.000s.

## Limitations

- The built-in Stage 2 studio templates are portrait-only; Flexora uses a production-specific 1920×1080 scene template registered through the public studio template registry without modifying Stage 1–6 pipeline source or existing films.
- Brand mark and product UI are original illustrative mockups, not official Flexora screenshots; the wordmark is text-based.
- Narration is synthesized locally with Piper (`en_US-ryan-high`); caption timings follow the fitted narration part timings rather than word-level ASR.
- Original music and SFX were synthesized procedurally as production source assets and mixed/validated through Stage 5.
- Human authoring/review wall time was not recorded; no human end-to-end target is claimed.
- No Git commit was created.
