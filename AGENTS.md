# Stickman Studio — Agent Guide

Short, model-independent entrypoint. Read this, the relevant section of
`docs/PRODUCTION_QUICKSTART.md`, and one `workflow status` result before opening
historical reports.

## New educational productions

Read `docs/MASTER_STYLE_GUIDE.md` (the visual authority) and
`prompts/OPENCODE_STYLE_PROMPT.txt` before planning. The current brief wins.
Use `templates/educational/shot-list.md` and `templates/educational/build_spec.py`.
Start on contact, preserve changes across views and show the working result.
Keep existing films and other genres unchanged. Reuse Python-controlled
Remotion (`remotion-entry/`) or legacy Pillow comedy. Stages 1–2 validate,
3–4 render and review stills, 5 masters audio, 6 gates and delivers video.
Stage 7 caches, concurrency and thermal safeguards apply to Stage 8. No new engine.
Before drawing new artwork or building animation components, search the audited
catalog: `python3 remotion-entry/src/educational/external/search_assets.py <query>`
(add `--type components`). Reuse suitable assets/components with required attribution
(`remotion-entry/src/educational/external/ATTRIBUTION.md` and `LICENSES/`); reuse
only when it serves the subject and never sacrifice visual quality. After editing
the vendored tree, run `python3 remotion-entry/src/educational/external/validate_assets.py`
and the educational tests in `remotion-entry/`.

## Native cinematic 3D (opt-in)

`educational-tabletop` supports an opt-in `cinematic-3d` variant for the
`turbofan-engine` subject (hybrid renderer only). Reusable cinematic code lives
in `remotion-entry/src/studio/cinema/`: `geometry.ts` (indexed parametric
surfaces, shells, rotors, tracers, flames, perspective cameras and
`cameraPath`), `lighting.ts` (metallic/flame/airflow GLSL), `stage.ts` (one
depth-tested WebGL2 context, hardware ANGLE check, GPU buffer reuse and
disposal), and `Cinema.tsx` (`Cinema` canvas and RTL/Arabic `CinemaCard`).
`turbofan.ts` and `TurbofanStage.tsx` are the scene-specific example. The
canonical production is `productions/turbofan_3d/` (16 × 225-frame shots,
1080×1920, 30 fps, Arabic captions, supplied `mix.wav`).

Search the audited catalog before writing new cinematic code:
`python3 remotion-entry/src/educational/external/search_assets.py <query> --type reusable`
(`studio-cinema:*` entries). Reuse `geometry.ts`, `lighting.ts`, `stage.ts`,
`Cinema` and `CinemaCard`; keep new scene models and timelines separate from
these reusable primitives. Do not add a fourth renderer mode: cinematic is a
hybrid variant selected by `shot.params.variant = "cinematic-3d"` with
`start = shotIndex * 225`, `heading`, `first`, `second` and `label` params.
The template validates 16 shots, 225 frames per shot, 1080×1920, 30 fps and
hybrid mode; `renderer_policy.py` validates the same contract and still
requires hardware ANGLE WebGL2 (`fast` / `gpu_native`). `createStage` refuses
SwiftShader/software contexts, and `gpu_native` stills/finalize pass
`--gl=angle` explicitly. Never add a software fallback.

Use the normal Stage 3–6 workflow. For multi-frame cinematic stills pass
`--batch-stills --thermal-protection --max-workers 1 --max-retries 0` (the
batch path reuses one browser); review every selected frame through Stage 4
and never auto-approve. The supplied `mix.wav` is 120 s, 48 kHz stereo and must
be preserved; master it through Stage 5 before finalize. Cinematic source
changes invalidate Stage 3/6 fingerprints (the full source tree plus
`src/studio/cinema/*` are in renderer identity) and stale review approvals
(`StaleCinemaSource`); rebuild stills and re-review after changing geometry,
shaders, cameras, materials or scene code. The isolated 3,600-frame test is
`/usr/bin/node productions/turbofan_3d/test.mjs` on this host (the default
Node 20 lacks `stripTypeScriptTypes`).

## Canonical production workflow

Run from the repo root with `PYTHONPATH=src .venv/bin/python` (or export
`PYTHONPATH=src`). Status, next, report and dry-run commands are read-only.

1. Author `productions/<id>/production_spec.json`, `studio_production.json`,
   `shot_manifest.json` (production-local generator script, e.g. `build_spec.py`).
2. `python -m stickman_studio.pipeline.workflow preflight productions/<id>`.
3. `... workflow status productions/<id> --json` (derive state; `--write`
   atomically persists `workflow-status.json`).
4. Stills: `... workflow stills productions/<id> --frame 60 --execute`.
5. Contact sheet + human review: `... workflow review productions/<id>
   --action plan --json` (read-only representative frame/motion plan), then
   `... workflow review productions/<id> --action sheet --execute`, then
   explicit approve/reject with `--job-id`. Contact sheets come before motion
   previews; stills never verify motion.
6. Targeted corrections: edit only affected sources/shots, rerun stills with
   `--new-run` and changed selection, rebuild sheet (unchanged pages reuse the
   page cache), re-approve changed subjects only.
7. Audio: `... workflow audio productions/<id> --action master --plan <plan>
   --handoff productions/<id>/audio_master/audio-handoff.json --execute`.
8. Final production: `... workflow finalize productions/<id> --output
   productions/<id>/deliverables/<id>.mp4 --execute` (gates, thermal guard,
   AAC remux, QA, publish).
9. Resume/inspect: `... workflow resume productions/<id>` (dry-run plan);
   add `--execute` only to perform the next pending operation. `status`, `next`,
   `review --action plan` and `report` never render, bundle, launch browsers or
   generate media. `report` is compact by default; add `--detail` for evidence,
   or `--write` to write `workflow-report.json`/`.md`.

Expensive commands (`stills`, `review` sheet/decisions, `audio` validate/master/
remux, `finalize`, `resume --execute`) require explicit `--execute`; dry-run is
the default. Preserve the standalone stage CLIs (`python -m
stickman_studio.pipeline.<stills|review|audio|production|cache_maintenance>`).

## Stage responsibilities and evidence

Evidence lives per production, normally under `productions/<id>/work/` and
`productions/<id>/deliverables/`:

- **Spec (Stage 1–2):** `production_spec.json`, `studio_production.json`,
  `shot_manifest.json`; canonical hash proves production identity.
- **Stage 3 stills:** `work/stage3-run/` with `.stickman-stills-run.json`,
  `request.json`, `plan.json`, `inputs/`, `receipts/`, `state/`, `manifest.json`,
  `reports/stills-report.json`. Validate marker, manifest, receipts, outputs.
- **Stage 4 review:** `work/review/` with `.stickman-stills-review.json`,
  `review-ledger.json`, `review-timing.json`, `reports/*/contact-sheet.json`,
  sheet/page caches. Ledger approvals are explicit human decisions.
- **Stage 5 audio:** handoff usually `audio_master/audio-handoff.json`; requires
  `status=passed`, validated WAV and validated AAC delivery. WAV-only is refused.
- **Stage 6 production:** `work/stage6-run/` (or `work/stage6-workspace/run/`)
  marker, `request.json`, `plan.json`, `state/production-state.json`,
  `reports/production-report.json`, `reports/thermal.json`, `manifest.json`,
  `media/video-only.mp4`; published MP4 in `deliverables/`.
- **Derived status:** `productions/<id>/workflow-status.json` (integrity
  wrapped) is only a derived summary. Never treat it as proof of completion;
  `workflow status` re-derives from authoritative artifacts every time.

## Resume rules

- Always run `workflow resume <production> --json` first; it validates evidence
  and reports the exact next command.
- Fresh process, model switch, OpenCode restart or interruption is safe: status
  is derived from files, not chat history. Reuse verified completed stages.
- Never automatically retry a thermal-aborted render; wait for cooldown and
  explicitly start a new run. Workflow stills/finalize require
  `--authorize-thermal-retry` after a thermal abort; never resume the aborted run
  itself. CPU quota/affinity (e.g. `CPUQuota=45%`, `taskset -c 3`) is optional
  external host tuning, never required or applied by the workflow.
- If production inputs changed, old runs are stale but preserved. Use `--new-run`
  so existing incremental caches/final-mux reuse mechanisms apply; do not
  overwrite immutable runs or approved deliverables.
- Never bypass missing/corrupt manifests, failed gates, stale approvals or
  invalid audio. Never approve/reject frames automatically.
- Tampered `workflow-status.json` fails integrity checks; regenerate with
  `workflow status <production> --write`.

## Discovery and custom artwork

- Template/registry discovery: `remotion-entry/src/studio/runtime.ts` and
  `templateRegistry.ts`; built-in templates `establishing`, `dialogue`, `action`,
  `reaction`, `insert`, `reveal`, `transition`; characters (`hero`, `partner`,
  `rival`, `worker`, `wanderer`), poses, expressions, motions, props, backdrops.
  `workflow preflight --json` lists activation status; capability report records
  discovered ids without dumping source.
- Custom scenes: prefer registering a production-local studio template/registry
  extension (see `remotion-entry/src/flexora/register.tsx`) and pass dependency
  roots with `--external-composition-source` so fingerprints cover them. Keep
  artistic flexibility — do not force every film into identical templates.
- Standalone Remotion compositions are an explicit escape hatch when custom art
  cannot fit studio templates; document the reason and keep compatible validation
  (manifest/hash QA and `deliverables_manifest.json`/`production.json`).

## Caches, graphics, thermal and delivery

- Caches are content-addressed and ownership-marked: Stage 3 still cache
  (`stickman-stills-v3`, legacy markers readable), Stage 4 page cache, Stage 5
  audio cache, Stage 6 bundle/video/final-mux caches, capability cache. Reuse
  defaults; never delete or edit caches during routine workflow; maintenance
  cleanup requires explicit `cache_maintenance --apply`.
- Graphics default is deterministic SwiftShader + `pixel_locked`. Hardware
  `fast` ANGLE is opt-in draft-only; never use it for pixel-locked masters.
- Thermal protection defaults on for Stage 6 (75 °C preflight, 90 °C stop, 0.5 s
  polling, missing CPU sensor fail-closed); keep it enabled. Stage 3 thermal
  protection is opt-in (`--thermal-protection`) as documented by its CLI.
- Visual review: contact-sheet-first; plan representative frames first, approve
  selected frames only via explicit review command with reviewer/note; preserve
  ledger compatibility and approval identity; never auto-approve. Full-res
  inspection only where detail is needed. Motion quality requires a real video
  preview/final render (no partial-range preview CLI is wired).
- Audio/final delivery: Stage 5 AAC handoff only; Stage 6 gates immutable run,
  reuses verified video/cache when safe, copy-only AAC remux, final QA, exclusive
  publish and manifest. Never edit published deliverables after approval.

## Active, opt-in and unverified features

- **Active defaults:** deterministic SwiftShader rendering; thermal protection
  in Stage 6; incremental still identity/cache v3; review page cache and v2
  approval ledger; video/final-mux caches when contract dependencies complete;
  compatible prepared bundle cache; cache maintenance read-only mode.
- **Opt-in:** `--batch-stills` for non-educational/unverified runs; hardware fast
  graphics for drafts only; `auto` concurrency (falls back to 1 without measured
  benchmark history — currently unavailable); cache cleanup `--apply`. The batch
  path is auto-preferred only for verified multi-frame educational StudioPreview
  reviews (`docs/STAGE3_BATCH_STILLS_EQUIVALENCE.json`); `--no-batch-stills`
  restores the per-job path.
- **Awaiting real validation / not wired:** SVG optimization candidates in
  `remotion-entry/src/optimization/` (isolated, not in approved compositions);
  real pixel/page/video-cache equivalence tests; sustained thermal validation.
  Do not activate these silently.

## Efficient tool and context use

- Read this file + quick-start section + one compact `workflow status --json`.
- Avoid broad recursive searches, full-source dumps and historical report sweeps;
  use `workflow next`, `workflow report`, existing capability/report JSON.
- Keep output short; request `--detail` only when diagnosis requires it.
- Check `--help` rather than guessing flags; keep production edits minimal.
- Report real measured results only; never invent token/time savings.

## Renderer selection and production efficiency

Select the renderer explicitly in `studio_production.json` (`renderer`: `svg`,
`webgl2` or `hybrid`; optional per-shot override). Legacy productions without a
renderer stay SVG. New productions: prefer `webgl2` for complex mechanical
objects, repeated geometry or GPU-suitable animation; prefer `hybrid` for
educational scenes combining GPU geometry with captions/diagrams; prefer `svg`
for simple illustrations, stickman characters and lightweight diagrams.
`webgl2`/`hybrid` require hardware ANGLE WebGL2 (`fast`/`gpu_native`) and never
fall back silently to software. Verified baseline: NVIDIA ANGLE, power-saver,
Remotion concurrency 1, no external CPUQuota or CPU affinity restriction,
native CPU resources, H.264 libx264 CRF 20, bundle cache enabled, no forced GPU
rasterization, no NVENC for masters. Keep pixel_locked semantics for SVG.

Default new educational settings: 60 s unless overridden, 1080x1920, 30 fps,
short English captions, approved visual identity, physical interaction and
geometry consistency, original synchronized sound effects, existing human
review gates. Before drawing artwork or components search the existing catalog
(`search_assets.py`, `--type components`, `--type reusable`) and reuse existing
functions/components (GPU, SVG and Hybrid). Do not create parallel pipelines or
repeat completed investigations.

Efficient working rules: avoid repeated source inspections; group independent
operations; batch related code corrections; avoid excessive TypeScript/test
repetitions; use focused tests during development and keep mandatory final
quality checks. Avoid redundant cache/SQLite investigations, unnecessary
documentation and long production reports. Do not start development projects
during ordinary video production unless required; stop work once acceptance
criteria pass. The single production path is documented in
`docs/PRODUCTION_QUICKSTART.md` (search components -> choose renderer -> shot
list -> missing artwork -> validate -> preflight -> stills/contact sheet ->
explicit human approval -> audio -> final MP4 -> concise timing report).
