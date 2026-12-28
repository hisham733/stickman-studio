# Stickman Studio Production Report

- Production: `the_last_coin` — THE LAST COIN
- Current stage: **review**
- Completed stages: spec, stills, audio
- Evidence verification: **partial**
- Format: 10.0 s · 1080x1920 · 30 FPS
- Counts: 1 scenes, 8 shots, 300 frames
- Next action: Inspect contact sheets and approve or reject selected frames; approval is a human decision and is never automatic. Pending review frames: 22, 68, 112, 138, 186, 226, 256, 299
- Next command: `python -m stickman_studio.pipeline.workflow review /home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin --action status --json`

## Delivery Artifacts

- `audio_handoff` (verified): `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/audio_master/audio-handoff.json`
- `review_ledger` (missing): `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/review/review-ledger.json`
- `contact_sheet_report` (present): `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/review/reports/stage3-run-2-20261228T152304-a8b9d70f/contact-sheet.json`
- `stage3_run_dir` (verified): `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/stage3-run-2`
- `stage3_report` (verified): `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/stage3-run-2/reports/stills-report.json`

## Review

- Status: **needs_review** · approved 0 / rejected 0 / pending 8 / stale 0
- Stills: requested 8, newly rendered 8, reused 0
- Review pages: rebuilt 1, reused 0
- Motion/preview ranges: 0 (motion quality not verified from stills)
- Planned representative frames: 9
- Contact sheet needed: True · affected pages: 1
- Motion ranges: 0 · full preview recommended: False · preview command supported: False

## Performance

- production_wall_seconds: unavailable
- authoring_seconds: unavailable
- review_seconds: unavailable
- bundling_seconds: 0.0 s (measured)
- browser_startup_seconds: 0.0 s (measured)
- frame_rendering_seconds: unavailable
- audio_processing_seconds: 2.593144 s (derived)
- remux_seconds: unavailable
- validation_qa_seconds: unavailable
- cache_lookup_verification_seconds: 0.0035 s (derived)
- cache_hits: 0 (measured)
- cache_misses: 9 (measured)
- effective_concurrency: unavailable
- thermal: start/max/end unavailable / unavailable / unavailable; interruptions unavailable
- graphics backend: unavailable

## Agent / Model Usage

- unavailable (no authorized agent/model usage evidence)
- Recorded token counts are cumulative usage evidence only; they are not subscription quota usage or provider billing.

## Blockers

- **review_pending** (review): 8 frame(s) still require visual review and approval

## Artifacts

- review_ledger: `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/review/review-ledger.json`
- contact_sheet_report: `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/review/reports/stage3-run-2-20261228T152304-a8b9d70f/contact-sheet.json`
- stage3_run_dir: `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/stage3-run-2`
- stage3_report: `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/stage3-run-2/reports/stills-report.json`
- audio_handoff: `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/audio_master/audio-handoff.json`
