# Stickman Studio Production Report

- Production: `the_last_coin` — THE LAST COIN
- Current stage: **production**
- Completed stages: spec, stills, review, audio
- Evidence verification: **failed**
- Format: 10.0 s · 1080x1920 · 30 FPS
- Counts: 1 scenes, 8 shots, 300 frames
- Next action: Wait for host cooldown, inspect thermal reports, and explicitly start a new final production run; thermal-aborted runs are not retried.
- Next command: `python -m stickman_studio.pipeline.workflow status /home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin --json`

## Delivery Artifacts

- `production_report` (present): `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/stage6-run/reports/production-report.json`
- `audio_handoff` (verified): `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/audio_master/audio-handoff.json`
- `review_ledger` (verified): `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/review/review-ledger.json`
- `contact_sheet_report` (verified): `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/review/reports/stage3-run-2-20261228T152304-a8b9d70f/contact-sheet.json`
- `stage3_run_dir` (verified): `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/stage3-run-2`
- `stage3_report` (verified): `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/stage3-run-2/reports/stills-report.json`

## Review

- Status: **completed** · approved 8 / rejected 0 / pending 0 / stale 0
- Stills: requested 8, newly rendered 8, reused 0
- Review pages: rebuilt 1, reused 0
- Motion/preview ranges: 0 (motion quality not verified from stills)
- Planned representative frames: 9
- Contact sheet needed: True · affected pages: 0
- Motion ranges: 0 · full preview recommended: False · preview command supported: False

## Performance

- production_wall_seconds: 18.737208 s (measured)
- authoring_seconds: unavailable
- review_seconds: unavailable
- bundling_seconds: 0.0 s (measured)
- browser_startup_seconds: 0.0 s (measured)
- frame_rendering_seconds: 18.617651 s (measured)
- audio_processing_seconds: 2.593144 s (derived)
- remux_seconds: unavailable
- validation_qa_seconds: 0.066079 s (derived)
- cache_lookup_verification_seconds: 0.0035 s (derived)
- cache_hits: 0 (measured)
- cache_misses: 9 (measured)
- effective_concurrency: unavailable
- thermal: start/max/end 53.0 C (measured) / 90.0 C (measured) / 90.0 C (measured); interruptions 1 (measured)
- graphics backend: unavailable

## Agent / Model Usage

- unavailable (no authorized agent/model usage evidence)
- Recorded token counts are cumulative usage evidence only; they are not subscription quota usage or provider billing.

## Blockers

- **thermal_aborted** (production): Production render was aborted by thermal protection; it is never retried automatically

## Failed Validations

- **thermal_aborted** (production): Production render aborted: cpu_temperature

## Artifacts

- production_report: `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/stage6-run/reports/production-report.json`
- review_ledger: `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/review/review-ledger.json`
- contact_sheet_report: `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/review/reports/stage3-run-2-20261228T152304-a8b9d70f/contact-sheet.json`
- stage3_run_dir: `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/stage3-run-2`
- stage3_report: `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/stage3-run-2/reports/stills-report.json`
- audio_handoff: `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/audio_master/audio-handoff.json`
- production_run_dir: `/home/hisham/Desktop/new_div/stickman-studio/productions/the_last_coin/work/stage6-run`
