# Stage 6 — Final Render Gate and Production Orchestration

Stage 6 is opt-in (`python -m stickman_studio.pipeline.production`). It orchestrates
existing Stage 1–5 artifacts without modifying previous-stage code or renderer code.

## Boundaries

- **Stage 3/4 are read-only:** Stage 6 never generates stills/contact sheets, approves
  or rejects reviews, or writes review state. `required_for_selected` reads Stage 3
  run artifacts through Stage 4's read-only adapter and requires approved selected
  frames; `not_required` marks G3/G4 `not_applicable` and reads neither.
- **Stage 5 audio handoff is mandatory AAC-only:** G5 requires
  `handoff.profile.delivery_codec == "aac"` (actual Stage 5 `AudioProfile` field),
  `handoff.aac_path` with matching hash/size and actual `aac` audio stream, and passed
  Stage 5 post-encode AAC validation. WAV-only handoffs fail; there is no WAV fallback.
- **Stage 6 never encodes/mixes/normalizes audio.** Remux uses Stage 5
  `run_remux(..., runner=ValidatedCopyOnlyRunner)`; the wrapper inspects the exact
  command received before process launch, requires `-c:v copy` and `-c:a copy`, and
  rejects any encoder/conversion option with `aac_encoder_forbidden` without starting
  a process. Inherited Stage 1 `ProcessRunner.cancel()` kills the active process group.
- **Video reuse identity:** production snapshot/canonical hash, Stage 2 source tree,
  toolchain, render settings, timeline, recorded video SHA-256/size, and decoded
  video-frame fingerprint must all match. Audio-only reuse verifies current
  decoded-frame fingerprint before remux; filename/path alone never qualifies.
- **Workspace:** default `.cache/stickman-studio/production/<run_id>/`; protected roots
  (`projects/`, `out/`, `reports/`, `remotion_public/`, `remotion-entry/src/`) and
  user paths are refused; final MP4 destination is explicit and no-clobber.

## CLI

```text
python -m stickman_studio.pipeline.production plan \
  --production production.json --review-policy required_for_selected \
  --selected-frame 5 --stage3-run STAGE3_RUN --review-root REVIEW_ROOT \
  --handoff audio-handoff.json --output final.mp4 --run-dir RUN_DIR --json

python -m stickman_studio.pipeline.production gate ... (same request flags)
python -m stickman_studio.pipeline.production run ... (same request flags)
python -m stickman_studio.pipeline.production resume ... --run-dir RUN_DIR
python -m stickman_studio.pipeline.production status RUN_DIR
```

`--review-policy` is required (`required_for_selected` or `not_required`). `--spec`
accepts a deterministic schema-driven ProductionSpec; existing StudioProduction JSON
is copied byte-identically into the run inputs and never modified. No LLM or creative
generation is performed.

## Final workflow

1. Capability probe (tools, `StudioPreview === StudioFilm`/shared `StudioShotRenderer`,
   registered runtime IDs, timeline, Remotion compositions/`--muted`, Stage 5 tools).
2. Deterministic production snapshot/generation.
3. Fail-closed gates G1–G8; any failed gate stops before render/remux/publish.
   G3/G4 are `passed`/`failed` under `required_for_selected` and `not_applicable`
   under `not_required`.
4. Video-only render of existing `StudioFilm` with `--muted` when no valid reuse
   identity exists; otherwise reuse valid video after full identity verification.
5. Video-only QA, copy-only AAC remux with decoded-frame proof and post-remux AAC
   validation, final MP4 QA, exclusive publish, Stage 1 `ExecutionManifest` and
   Stage 6 reports/timing.

## Timing and benchmark

Stage 6 timing separates Stage 6 stages from external prerequisite timing references.
Overlapping intervals are excluded; human authoring/review time is reported only when
explicitly supplied. The 60–75 minute target is evaluated only from a complete real
workflow measurement (see `tests/fixtures/production/benchmark_e2e.py`), never from
component benchmarks.
