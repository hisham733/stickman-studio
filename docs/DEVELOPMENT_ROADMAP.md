# Development roadmap

## Completed foundation

- Canonical Pydantic project/scene/comedy/remotion models.
- Project-local virtualenv and configuration loading.
- Vendored comedy skill extraction with checksum manifest.
- Real Pillow comedy adapter with validation, staging, logs and FFprobe checks.
- Remotion adapter for whole-project cinematic and per-scene hybrid clips.
- Scene-only Remotion entry (`StickmanStudioScene`) verified by composition
  listing, TypeScript check, and one still frame.
- Per-scene backend routing and project validator.
- FFmpeg normalization/concatenation assembler.
- FFprobe QA report writer.
- Typer CLI (`validate`, `inspect`, `render`, `qa`, `init`).
- Unit tests and real offline comedy smoke test.

## Completed since initial foundation (Stage 3–7.7.3)

- **Stage 3 stills:** selected/representative batch still supervisor, owned run
  workspaces, receipts/manifests, v3 incremental still identity/cache, opt-in
  batch path, shared concurrency/thermal integration.
- **Stage 4 review:** contact sheets with page cache, additive v2 approval
  ledger, review timing/reports, stale approval detection.
- **Stage 5 audio:** validate/master/remux split, validated AAC handoff,
  audio cache, timing/loudness/remux reports.
- **Stage 6 production:** plan/gate/run/resume/status, gates G1–G8, immutable
  run workspace, capability probe, deterministic/opt-in graphics, thermal
  protection, concurrency selection, bundle/video/final-mux caches, QA/remux/
  publish, manifest/timing reports.
- **Stage 7:** cache maintenance CLI, optimization library (isolated candidates
  not wired), real-validation plans, and workflow audit.
- **Stage 7.7.2 + 7.7.3:** root `AGENTS.md`, production quick start, direct
  review CLI circular-import fix, unified read-only-by-default `workflow` CLI
  (`status`, `next`, `preflight`, `stills`, `review`, `audio`, `finalize`,
  `resume`, `report`), derived `workflow-status.json`, and safe resume with
  cross-workspace/moved-run validation. Still/contact-sheet CLI and Stage 3–6
  integration are complete (the earlier “Still/contact-sheet CLI” priority is
  superseded by the unified workflow).

## Next priorities

1. **Stage 7.7.4 (not started)** — deterministic concise reporting/review
   helper follow-up planned after 7.7.2 + 7.7.3 acceptance.
2. **Real visual/pixel validation** of existing opt-in/cache paths — Stage 7.4.3
   SVG candidates, still batch equivalence, review page reuse, video/final-mux
   decoded-frame equivalence on isolated copies; keep defaults unchanged until
   validated.
3. **Real concurrency benchmark history** — populate controlled benchmark
   measurements before enabling `auto` concurrency speedups; keep fallback 1.
4. **Sustained thermal validation** on target host — retain fail-closed defaults
   and record real results.
5. **Legacy control plane follow-ups (preserved):** remaining real Remotion
   adapter/cinematic smoke verification, voice-file workflow validation and
   opt-in network voice providers, additional audio mapping polish, strict
   cancellation/timeout coverage, and schema evolution for future backends.
6. **Schema evolution** — decide how future skill versions and additional
   backends fit the `BackendId` enum and registry without breaking version 1.0
   projects.
