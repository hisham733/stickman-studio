# Production Quick Start

Canonical path from a Studio production to a verified delivery. Run from the
repository root. The package is not installed editable in every shell, so use
`PYTHONPATH=src .venv/bin/python` (or `export PYTHONPATH=src` and `PY=.venv/bin/python`).

Status, `next`, `preflight`, `report` and dry-run commands never render, bundle,
launch a browser or generate media. Expensive operations require `--execute`.

## 0. Single production workflow (all renderers)

Use the existing commands in order; do not create a parallel pipeline.

1. Read `AGENTS.md`, this file, `docs/MASTER_STYLE_GUIDE.md` and
   `prompts/OPENCODE_STYLE_PROMPT.txt`.
2. Search reusable components:
   `python3 remotion-entry/src/educational/external/search_assets.py <query> --type reusable`.
3. Select the renderer in `studio_production.json`:
   `"renderer": "svg" | "webgl2" | "hybrid"` (omit for legacy SVG).
   `webgl2`/`hybrid` requires hardware ANGLE WebGL2 (`fast`/`gpu_native`).
4. Complete the shot list and `build_spec.py` (new mechanical/gears productions
   default to Hybrid unless overridden).
5. Implement only missing scene-specific artwork reusing existing components.
6. Validate geometry/timing, then run preflight and status.
7. Render review stills (`workflow stills ... --execute --thermal-protection`)
   and build the contact sheet (`workflow review --action plan|sheet`).
8. Wait for explicit human approval (`workflow review --action approve` with
   reviewer/note; never auto-approve).
9. Generate and master validated AAC audio (`workflow audio ...`).
10. Render and verify the final MP4 (`workflow finalize ... --execute`).
11. Deliver the result and a concise measured timing report.

GPU/production defaults: NVIDIA ANGLE, power-saver, concurrency 1, no external
CPUQuota/CPU affinity, native CPUs, H.264 libx264 CRF 20, bundle cache enabled,
no forced GPU rasterization, no NVENC for masters. Thermal: 75 °C preflight,
90 °C CPU stop, 88 °C GPU stop, fail-closed required sensors; no automatic
retry after a thermal abort. New educational defaults: 60 s unless overridden,
1080x1920, 30 fps, short English captions, original synchronized sound.

Renderer-specific commands (`<id>` is the production folder):

```bash
# SVG (legacy-compatible)
PYTHONPATH=src .venv/bin/python productions/<id>/build_spec.py
PYTHONPATH=src .venv/bin/python -m stickman_studio.pipeline.workflow preflight productions/<id> --json
PYTHONPATH=src .venv/bin/python -m stickman_studio.pipeline.workflow stills productions/<id> --execute --new-run --thermal-protection
PYTHONPATH=src .venv/bin/python -m stickman_studio.pipeline.workflow review productions/<id> --action plan --json
PYTHONPATH=src .venv/bin/python -m stickman_studio.pipeline.workflow review productions/<id> --action sheet --execute
PYTHONPATH=src .venv/bin/python -m stickman_studio.pipeline.workflow finalize productions/<id> --execute --output productions/<id>/deliverables/<id>.mp4

# WebGL2: same commands after setting "renderer": "webgl2" in studio_production.json
# Hybrid:  same commands after setting "renderer": "hybrid" in studio_production.json
# The workflow resolves --graphics-profile fast --graphics-output-policy gpu_native
# and GPU thermal monitoring automatically; explicit CLI overrides are respected.
```

## 1. Start a new production

### Educational productions (Stages 8.1 and 8.2)

For new educational work, start with [AGENTS.md](../AGENTS.md), the
[shared prompt](../prompts/OPENCODE_STYLE_PROMPT.txt) and the
[master style guide](MASTER_STYLE_GUIDE.md). The guide owns the visual defaults;
the explicit brief wins. For GPT, Claude or DeepSeek clients without automatic
repository instructions, provide those files as project context. Verify the
resulting plan in each client. Existing films and other genres keep their own direction.

1. Complete the [shot list](../templates/educational/shot-list.md).
2. Use a production-local `build_spec.py` calling the [educational builder](../templates/educational/build_spec.py).
   See [window_gauge_svg](../productions/window_gauge_svg/build_spec.py) for the
   six-second exception. Run `PYTHONPATH=. .venv/bin/python productions/<id>/build_spec.py`
   from the repository root. It writes only the three JSON inputs below.
3. `educational-tabletop` implements the `window-gauge`, `gears`,
   `mechanical-watch` and `four-stroke-engine` subjects (`mechanical-watch`
   supports `svg`, `webgl2` and `hybrid`; `four-stroke-engine` supports `webgl2`
   and `hybrid`). For a different subject, supply its own registered component and
   operation mapping, or pass its own Studio template ID. Keep parameter values scalar. Derive each
   pose from the shot's operation, local frame and duration. Carry completed
   changes forward even when seeking directly into a later shot.
4. Run preflight, status and the read-only review plan. When authorized, include
   `--thermal-protection` for Stage 3 and follow §§4–5 before any motion review.

### Production files

Create `productions/<folder>/` with:

- `production_spec.json` — ProductionSpec (`schema_version: "1.0"`; see
  `productions/the_last_light/build_spec.py` and
  `productions/flexora_queue_management/build_spec.py` for production-local builders).
- `studio_production.json` — StudioProduction (`id`, `title`, `characters`, `shots`;
  timelines/backdrops/props/templates resolved by Stage 2 registry).
- `shot_manifest.json` — shot/scene timing summary.

```bash
export PYTHONPATH=src
PY=.venv/bin/python
$PY -m stickman_studio.pipeline.workflow preflight productions/<id> --json
$PY -m stickman_studio.pipeline.workflow status productions/<id> --json
$PY -m stickman_studio.pipeline.workflow status productions/<id> --write
```

`--write` atomically generates `productions/<id>/workflow-status.json` (a derived
summary with an integrity checksum; never proof of completion).

## Native cinematic 3D (opt-in hybrid variant)

The cinematic 3D capability is an opt-in `cinematic-3d` variant of the
`turbofan-engine` hybrid subject, not a new renderer mode. Existing `svg`,
`webgl2` and `hybrid` productions are unchanged. Reusable code is in
`remotion-entry/src/studio/cinema/` (`geometry.ts`, `lighting.ts`, `stage.ts`,
`Cinema.tsx`); `turbofan.ts` and `TurbofanStage.tsx` are the scene-specific
example. Search the catalog with
`python3 remotion-entry/src/educational/external/search_assets.py <query> --type reusable`
and reuse `studio-cinema:*` entries.

A cinematic production must be 16 shots × 225 frames = 3,600 frames,
1080×1920, 30 fps, renderer `hybrid`, with shot params
`variant="cinematic-3d"`, `start=shotIndex*225`, `heading`, `first`, `second`
and `label`. The production template and Python renderer policy reject
mismatches. `createStage` requires a hardware ANGLE WebGL2 context and refuses
SwiftShader/software rendering; `gpu_native` stills/finalize pass `--gl=angle`
explicitly. Keep power-saver, concurrency 1, native CPUs, thermal protection
(75 °C preflight / 90 °C CPU / 88 °C GPU, fail closed) and no automatic retry.

The canonical example is `productions/turbofan_3d/` (Arabic captions and
supplied 120 s 48 kHz stereo `mix.wav`):

```bash
export PYTHONPATH=src
PY=.venv/bin/python
P=productions/turbofan_3d
$PY "$P/build_spec.py"
/usr/bin/node "$P/test.mjs"        # Node 25 on this host; default Node 20 lacks stripTypeScriptTypes
$PY -m stickman_studio.pipeline.workflow preflight "$P" --json
# Guarded first still, then all selected review frames:
$PY -m stickman_studio.pipeline.workflow stills "$P" --frame 695 --batch-stills \
  --thermal-protection --max-workers 1 --max-retries 0 --execute
$PY -m stickman_studio.pipeline.workflow stills "$P" --new-run --batch-stills \
  --thermal-protection --max-workers 1 --max-retries 0 --execute
$PY -m stickman_studio.pipeline.workflow review "$P" --action plan --json
$PY -m stickman_studio.pipeline.workflow review "$P" --action sheet --execute
# After explicit human approval and audio master:
$PY -m stickman_studio.pipeline.workflow audio "$P" --action master --input "$P/mix.wav" \
  --handoff "$P/audio_master/audio-handoff.json" --execute
$PY -m stickman_studio.pipeline.workflow finalize "$P" \
  --output "$P/deliverables/turbofan_3d.mp4" --execute
```

Reusable example:

```tsx
import { Geometry, cameraPath, material } from "../studio/cinema/geometry";
import { Cinema, CinemaCard } from "../studio/cinema/Cinema";
import { createStage } from "../studio/cinema/stage";

const g = new Geometry();
g.shell(0, 120, 400, 90, material.steel, true);
g.rotor(24, 120, 50, 150, 30, 1, material.steel);
const pose = cameraPath(t, 0, 10, [300, -150, 0], [250, 80, 300],
  [0, 0, 200], [0, 0, 260], 990);
// In a Remotion component:
// <Cinema width={1080} height={1920} model={myModel} pose={pose} />
// <CinemaCard frame={frame} duration={225} label="01 / FAN" heading="..."
//   first="..." second="..." language="ar" direction="rtl" />
```

`geometry.ts` provides indexed `Geometry.surface/shell/rotor/tracer/flame`,
`camera`, `cameraPath`, `easeBetween` and material IDs; `lighting.ts` owns the
metallic/flame/airflow shader; `stage.ts` owns context, buffers and disposal;
`Cinema.tsx` owns the React canvas and RTL card. Cinematic geometry, shader,
camera, material and scene edits change the full source-tree fingerprint,
the `src/studio/cinema/*` renderer identity and stale review validation
(`StaleCinemaSource`); rebuild stills and re-review after edits.

## 2. Inspect an existing production

```bash
$PY -m stickman_studio.pipeline.workflow status productions/the_last_light --json
$PY -m stickman_studio.pipeline.workflow next productions/the_last_light --json
$PY -m stickman_studio.pipeline.workflow report productions/the_last_light --json
$PY -m stickman_studio.pipeline.workflow report productions/the_last_light --detail   # evidence on demand
$PY -m stickman_studio.pipeline.workflow report productions/the_last_light --write    # explicit json + md files
```

Paths override discovery when needed: `--stage3-run`, `--review-root`,
`--handoff`, `--run-dir`, `--output`, `--plan`.

## 3. Resume interrupted work

```bash
$PY -m stickman_studio.pipeline.workflow resume productions/<id> --json           # validate + plan only
$PY -m stickman_studio.pipeline.workflow resume productions/<id> --execute --json # next pending stage
```

Resume works after restart, model switch, partial stills/review, completed audio,
completed video or interruption because state is derived from artifacts. It never
auto-approves frames and never retries a thermal-aborted render. When production
inputs changed, old runs are stale and preserved; continue with an explicit new
run so caches reuse unchanged work:

```bash
$PY -m stickman_studio.pipeline.workflow resume productions/<id> --new-run --execute --json
# or start the needed stage directly:
$PY -m stickman_studio.pipeline.workflow stills productions/<id> --new-run --frame 60 --execute
$PY -m stickman_studio.pipeline.workflow finalize productions/<id> --new-run --execute
```

## 4. Select representative stills (Stage 3)

Default is one midpoint per shot if no selection is given. Prefer one initial
representative set covering distinct templates/backdrops/looks and boundary frames:

```bash
$PY -m stickman_studio.pipeline.workflow stills productions/<id> \
  --frame 60 --frame 340 --frame 860 --execute --json

# other selections: --shot-id s1-city-darkness --position 0.5
# Batch path is auto-preferred for verified multi-frame educational StudioPreview
# reviews (see docs/STAGE3_BATCH_STILLS_EQUIVALENCE.json); use --no-batch-stills
# to force per-job, or --batch-stills to opt in explicitly for other runs.
# opt-in thermal guard for still workers: --thermal-protection
```

Stills land in `productions/<id>/work/stage3-run/` (new runs get `-2`, ...).
Incremental still cache (`stickman-stills-v3`) is active; legacy cache markers
remain readable. For targeted corrections edit only affected sources/shots, then:

```bash
$PY -m stickman_studio.pipeline.workflow stills productions/<id> --new-run --frame <changed-frame> --execute
```

## 5. Review contact sheets (Stage 4)

```bash
$PY -m stickman_studio.pipeline.workflow review productions/<id> --action plan --json
$PY -m stickman_studio.pipeline.workflow review productions/<id> --action sheet --execute --json
$PY -m stickman_studio.pipeline.workflow review productions/<id> --action status --json
$PY -m stickman_studio.pipeline.workflow review productions/<id> \
  --action approve --job-id <job-id> --reviewer "Visual review" \
  --note "Contact sheet checked" --human-review-seconds 12 --execute --json
```

`--action plan` is read-only: it recommends representative frames (establishing,
character introductions, actions, poses, camera, transitions, caption readability,
reveals, complexity, first/final states), preserves explicit `--frame` requests and
production `reviewPolicy`/`shot_manifest.json` review frames, reports missing/stale
reviews and affected contact-sheet pages, and plans merged motion-check ranges.
Motion ranges never claim quality from stills; the current renderer has no
partial-range video preview CLI, so no preview command is emitted. Approve only
after inspecting contact sheets; stills review is never automatic.

Contact sheets are written under `productions/<id>/work/review/reports/`; the
ledger is `work/review/review-ledger.json`. Review sheet/reject/clear/approve
never run without `--execute`; approval is always a human decision. Rebuild sheets
after corrections: unchanged pages reuse the page cache; approval identities only
invalidate changed subjects.

## 6. Prepare audio (Stage 5)

```bash
$PY -m stickman_studio.pipeline.workflow audio productions/<id> --action status --json
$PY -m stickman_studio.pipeline.workflow audio productions/<id> \
  --action validate --audio productions/<id>/audio_sources/mix_premaster.wav --execute --json
$PY -m stickman_studio.pipeline.workflow audio productions/<id> \
  --action master --plan productions/<id>/audio_sources/audio_plan.json \
  --handoff productions/<id>/audio_master/audio-handoff.json --execute --json
```

Stage 6 requires a validated AAC handoff (`status=passed`, WAV and AAC validated).
WAV-only handoffs are refused. Existing audio cache and measured timing reports
are reused; unchanged audio does not repeat mixing/encoding.

## 7. Finalize a video (Stage 6)

```bash
# Dry-run plan (safe; no gate subprocess/browser/render)
$PY -m stickman_studio.pipeline.workflow finalize productions/<id> \
  --review-policy required_for_selected --output productions/<id>/deliverables/<id>.mp4 --json

# Explicit execute: capabilities -> gates -> video reuse/cache -> remux -> QA -> publish
$PY -m stickman_studio.pipeline.workflow finalize productions/<id> \
  --review-policy required_for_selected --output productions/<id>/deliverables/<id>.mp4 --execute --json
```

Defaults preserved: deterministic SwiftShader + `pixel_locked`, thermal protection
on (75 °C preflight / 90 °C stop, fail-closed), incremental video cache and final
mux cache enabled, bundle cache enabled. Dry-run/preflight checks refuse an
invalid output path, a missing output parent directory, and same-directory
case-insensitive TypeScript/JavaScript module stem collisions without creating
files or launching subprocesses. Optional flags match the Stage 6 CLI:
`--reuse-video`, `--graphics-profile fast --graphics-output-policy draft`,
`--concurrency-profile auto` (unavailable without benchmark history), cache
opt-outs, `--authoring-seconds`, `--review-seconds`.

### Thermal abort and explicit retry authorization

An aborted render stops immediately and is never retried automatically. Wait for
cooldown, inspect the thermal report, then explicitly start a new run. Workflow
`stills`/`finalize` refuse a new render after a thermal abort unless
`--authorize-thermal-retry` is passed with a new run; the aborted run directory
itself is never resumed. Optional host tuning such as
`systemd-run --property=CPUQuota=45%` or `taskset -c 3` is external, optional
operator choice only — the workflow never applies or requires it, and CPU quota
or affinity is not a substitute for the 75 °C/90 °C thermal guard.

## 8. Find delivery artifacts

- Final MP4: `productions/<id>/deliverables/<name>.mp4` (verified in status).
- Stage 6 report/timing/manifest:
  `productions/<id>/work/stage6-run/reports/production-report.json`,
  `.../reports/timing.json`, `.../manifest.json`.
- Stage 4/5: `work/review/review-ledger.json`, `audio_master/audio-handoff.json`.
- Compact machine summary: `workflow status <id> --json` and
  `workflow report <id> --json`; persisted optional summary
  `productions/<id>/workflow-status.json`.
- Structured Report: `workflow report <id> --json` includes production/review
  counts, evidence-backed performance metrics (measured/derived/unavailable),
  cache/graphics/concurrency/thermal data and compact agent summary; `--detail`
  adds full planning/evidence. Optional authorized agent usage evidence is read
  only from the production report, `agent-usage.json`, `work/agent-usage.json`,
  or `artifacts/agent-usage.json`; missing values stay unavailable, and token
  counts are never treated as subscription quota or provider billing.

## Template registry and custom scene integration

Discovery: `remotion-entry/src/studio/runtime.ts` creates
`defaultStudioRuntime` with registries for characters, poses, expressions,
motions, props, backdrops and shot templates. Built-in templates:
`establishing`, `dialogue`, `action`, `reaction`, `insert`, `reveal`,
`transition`. `remotion-entry/src/studio/shotTemplates.tsx` registers them.

Prefer reusing built-in templates/components. For custom art, register a
production-local extension against `defaultStudioRuntime.templates` (or other
registry) using `register`/`replace`, and import it from
`remotion-entry/src/Root.tsx`. The Flexora example is
`remotion-entry/src/flexora/register.tsx`: it replaces the `insert` template
conditionally for its `production.id` while preserving the built-in template for
other productions. Pass production-local source/public/font roots through
`--external-composition-source` / `--public-dir` / `--font-path` so still and
video fingerprints cover them. Keep artistic flexibility — do not force every
video into identical reusable templates.

A standalone Remotion composition (`remotion-entry/src/<project>/...`) is an
explicit escape hatch when artwork cannot be expressed through studio templates
(examples: `projector`, `last-signal`, `mini_periscope`). Document why it is
standalone and keep compatible validation: deterministic build/QA evidence,
deliverables manifest or `production.json` with final hash/size, and preserved
approved outputs. Do not modify existing standalone productions merely to avoid
using this documented fallback.

## Activation and compatibility

- **Active defaults:** deterministic SwiftShader graphics, Stage 6 thermal
  protection, incremental still/review page caches, task caches when dependency
  contracts are complete, read-only cache maintenance.
- **Opt-in:** `--batch-stills` for non-educational/unverified runs, fast hardware
  graphics for drafts only, `auto` concurrency (falls back to 1 without
  measurements), cache cleanup `--apply`. Batch path is auto-preferred only for
  verified multi-frame educational StudioPreview reviews; `--no-batch-stills`
  restores the per-job path.
- **Not wired / awaiting validation:** SVG optimization candidates; real
  pixel/page/video-cache equivalence and sustained thermal validation.

Standalone stage CLIs remain available and unchanged:
`python -m stickman_studio.pipeline.{stills,review,audio,production,cache_maintenance}`.
See `docs/STAGE6_ORCHESTRATION.md`, `docs/AUDIO_HANDOFF.md` and
`docs/OPTIMIZATION_LIBRARY.md` for stage detail.
