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

## Graphics backend

Rendering uses a configurable hybrid graphics backend (default preserves the historical
SwiftShader path and emits no `--gl` flag):

- `--graphics-profile deterministic|fast|auto` (default `deterministic`)
- `--graphics-output-policy draft|pixel_locked` (default `pixel_locked`)

`deterministic` is the exact SwiftShader path for pixel-locked masters. `fast`
selects validated hardware ANGLE (NVIDIA preferred; Intel ICD fallback) and is allowed
only with `draft`; `fast` + `pixel_locked` fails closed with
`graphics_policy_conflict`. `auto` probes hardware for drafts and falls back to
SwiftShader for `pixel_locked`. The resolved report is recorded in
`reports/graphics.json` and the manifest; hardware encoding remains disabled.

```text
python -m stickman_studio.pipeline.production run ... --graphics-profile fast --graphics-output-policy draft
python -m stickman_studio.pipeline.production run ... --graphics-profile auto --graphics-output-policy pixel_locked
```

## Thermal protection

Every production render runs through the centralized Node thermal guard
(`remotion-entry/scripts/thermal-guard.cjs`) before and during rendering. The Python
orchestrator is a bridge to that implementation, so Stage 6 and the standalone
`remotion-entry/scripts/graphics-backend.cjs` wrapper share sensor discovery, thresholds, and
thermald handling.

Defaults are conservative for the validated Dell Precision 5520 host:

- preflight maximum: **75 °C**; continuous stop threshold: **90 °C** (before the
  hardware's ~90 °C active trip point)
- sample interval: **0.5 s**; failure limit: **2** consecutive failed samples
- missing/invalid CPU sensor: **fail closed** (`--thermal-missing-sensor-policy fail`)
- GPU monitoring: **off** by default (`--thermal-monitor-gpu` opts in; a missing GPU
  sensor is only a warning)
- thermald history: existing critical events are recorded as baseline; only **new**
  critical events abort a render (`--thermal-no-thermald` disables the poller)

```text
python -m stickman_studio.pipeline.production run ... \
  --thermal-preflight-max-c 72 --thermal-stop-c 88 --thermal-poll-seconds 0.25 \
  --thermal-cpu-sensor /sys/class/hwmon/hwmon1/temp1_input \
  --thermal-monitor-gpu --thermal-thermald-poll-seconds 2
```

`--thermal-disabled` (and the standalone `--thermal=off`/`--thermal-disabled`) records
why protection was bypassed but is intended for diagnostics only; normal production
must keep protection enabled. Thermal settings never enter `RenderSettings.to_dict()`
or render/cache identity, so changing thresholds cannot invalidate approved video
reuse. A preflight rejection (`thermal_preflight_rejected`), missing/invalid sensor
(`thermal_sensor_unavailable` / `thermal_sensor_invalid`), or mid-render abort
(`thermal_abort`) stops the job, cancels the renderer process tree, removes the partial
video artifact, and fails closed. No thermal settings modify system fan/frequency
policy, run sudo, or change drivers.

Reports are written to `reports/thermal.json` and embedded in
`production-report.json` (`thermal`) and manifest outputs, with start/max/end
temperatures, threshold checks, sensor/thermald state, abort reason, failed samples,
and monitoring overhead. The standalone wrapper reports the same `thermal` block and
accepts `--thermal-report PATH`.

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
