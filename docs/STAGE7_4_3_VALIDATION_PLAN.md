# Stage 7.4.3 — Visual & Performance Validation Plan (separate from Stage 7.4.2)

**Purpose:** validate the Stage 7.4.2 reusable library and isolated candidate integrations before any approved production rendering changes. **This plan is not executed in Stage 7.4.2**; Stage 7.4.2 used non-render tests only.

**Safety rules:** no real render is part of 7.4.2. When 7.4.3 runs, keep the Stage 7.3 graphics backend and thermal protection defaults unchanged (missing sensor fails closed, 75 °C preflight, 90 °C stop, 0.5 s polling). Stop on a thermal abort and record it; do not disable protection. Do not change approved deliverables; hash them before/after. No package install, no graphics backend switch, no Phase 2 filter/texture experiments in this validation pass.

## 1. Entry criteria

- Stage 7.4.2 unit tests, TypeScript check and lint are green.
- Approved production output hashes recorded (read-only reference).
- Candidate integrations live in an isolated copy/workspace or behind an explicit temporary flag; approved production source is untouched until gates pass.
- Thermal guard available and host cool; record CPU governor/regime, package temperature, cold/warm status, Remotion/Node versions.
- Use the production render configuration for the target (e.g. Mini Periscope: 1080×1920, 30 fps, PNG frames, CRF 15, concurrency 4) and the same FFmpeg/encoder flags for A and B.

## 2. Representative frame selections

All frames below are 0-based frame indices at 30 fps.

### Studio / Last Light (`productions/the_last_light/studio_production.json`, 24 shots, 1,800 frames)

Pick one mid-shot frame per template/backdrop class (templates: establishing, action, reaction, insert, reveal, transition; backdrops: street, warehouse, void):

`60` (establishing/street), `165` (action/street), `275` (insert/warehouse), `550` (transition/void), `800` (action/warehouse), `1000` (reaction/warehouse), `1080` (reveal/warehouse), `1240` (action/warehouse), `1460` (reveal/street), `1745` (final reveal/street).

### Mini Periscope (`productions/mini_periscope`, 300 frames, existing 36-frame harness)

Reuse the existing six 6-frame ranges exactly: `[18-23]`, `[88-93]`, `[132-137]`, `[232-237]`, `[262-267]`, `[285-290]` (36 frames). One midpoint per range for quick still checks: `20`, `90`, `134`, `234`, `264`, `288`. This harness already localizes Workshop (including optics) vs Park; do not add concurrency.

### Projector (`remotion-entry/src/projector/theme.ts`, 1,545 frames, 9 scenes)

One midpoint per scene: `84` (s1 bottle), `259` (s2 glue lens), `416` (s3 water), `536` (s4 convex), `652` (s5 hole), `792` (s6 paint), `997` (s7 phone), `1235` (s8 focus), `1445` (s9 final). Include the `softShadow`/`smallShadow` heavy scenes (s2/s7/s8) in every A/B set.

### Last Signal original (`remotion-entry/src/last-signal`, 5,400 frames, 6 scenes)

One midpoint per scene: `420` (s1), `1215` (s2), `2070` (s3), `2955` (s4), `3780` (s5), `4800` (s6). These cover `ls-glow` refs and the full-frame `ls-grain` pattern vignette.

### Last Signal SubQ (`remotion-entry/src/last-signal-subq/timeline-data.ts`, 48 shots / 5,400 frames)

Tier 1 (22 frames, one per distinct look/hotspot; all are shot midpoints):

- s1: `55` (forestRoadTitle), `367` (adamCallClose), `580` (callEndedFigureAhead), `787` (carApproachFigure)
- s2: `887` (brakeSkid), `1162` (figureFaceOff), `1257` (headlightsFlickerGone), `1542` (phoneThreat)
- s3: `1650` (gasStationWide), `2000` (lightsFlickerAisle), `2120` (tvWakes — SetPieces TV grain/filmGrain), `2240` (tvNewsTomorrow), `2487` (entityBehindWhisper — Backdrop)
- s4: `2600` (securityDoorOpen), `2800` (cctvAdamEntering — CCTV grain), `2902` (cctvDoubleBehind), `3007` (monitorPushDouble), `3210` (cctvAdamSmiles), `3310` (monitorsBlackout)
- s5: `3412` (phoneRingsBelow), `3622` (phoneRoomWide), `3832` (adamAnswersOldPhone), `4147` (doorSlamsLocks)
- s6: `4270` (photoWall), `4700` (adamAnswersFinal), `4855` (sonRevealVoice), `5165` (threeKnocksDoor), `5320` (adamReachesHandleFinal)

Tier 2 (pixel-equivalence gate for any global `Grain`/defs change): all 48 shot midpoints from `timeline-data.ts`, plus frames near shot transitions (`shot.start + 2` and `shot.end - 3`) for each variant to catch overlay/grain mismatch. Do not drop the per-shot opacity variants.

## 3. Baseline comparison method

For each target, compare **A (current unchanged source)** vs **B (candidate integration)** on the same host and render settings, in temporary output directories under `/tmp/opencode/stage7_4_3/` (or an approved workspace), never writing to `productions/.../deliverables`.

1. Record host metadata: CPU governor/frequency regime, package temperature before/after, cold/warm cache state, Remotion/Node/Chromium versions, graphics profile unchanged.
2. Render the exact selected frame set to PNG/raw frames for A and B. Keep all settings identical except the single candidate change.
3. For deterministic pixel checks, decode both frame sets to raw RGBA (or PNG) with the same FFmpeg command and compare per-frame SHA-256. Also compute per-frame pixel difference count; expected result for pixel-identical Phase 1 refactors is **0 differing pixels and equal SHA-256 on every selected frame**.
4. Compare against the existing approved deliverable only as a reference check (decode the same frame indices via the same command). Any decoded-frame mismatch from a previously approved deliverable needs investigation of source/toolchain/settings, not silent acceptance.
5. Record exact commands, inputs, frame indices, hashes and outputs in the Stage 7.4.3 report.

### Deterministic pixel check values

- For each selected frame: `sha256(raw_rgba_frame_A) == sha256(raw_rgba_frame_B)` and `diff_pixels(A,B) == 0` for Phase 1 pixel-identical changes.
- If a base approved video is compared: use decoded frames from the same encoder settings; an intentional visual change is not allowed in 7.4.3 without a new explicit decision. If any pixel difference appears, stop, record the frame/hash, and do not promote the candidate.
- Preserve all output properties: 1080×1920, 30 fps, duration/frame count, and same audio path/behavior.

## 4. Performance measurement

- Measure only after pixel checks pass. Use repeated warm runs and, where small enough, cold cache runs; report median and tail (not a single run) and never average different CPU frequency regimes.
- Run one factor at a time: e.g. Studio static backdrop memoization; Studio star geometry cache; SubQ tree/star geometry cache + shared defs; SubQ global grain/defs hoist (Phase 2-style candidate only if separately approved); Mini Workshop static geometry/filters; Projector defs hoist.
- Record: frame-only time, renderMedia time, bundle time, total wall time, frames/sec, CPU temperature/regime, process exit/thermal abort. Keep concurrency at production defaults.
- Keep a candidate only if it is pixel-identical and measurably improves the same-host/same-regime median (or has a justified, documented neutral result for correctness/maintainability); revert neutral/regressing candidates.
- Do not claim per-filter attribution from scene-level timing; isolate one factor at a time.

## 5. Gate and rollback

- **Pass:** all selected frames pixel-identical (0 differing pixels), existing compatible unit tests/lint/typecheck pass, no thermal abort, approved deliverables unchanged, performance result recorded. Only then consider integrating into production source (still requires commitment of the candidate change; no commit from this plan).
- **Fail:** any pixel difference, missing frame, thermal abort, or unexplained regression → revert candidate, keep baseline, record evidence, do not touch approved productions.
- **Out of scope:** Phase 2 filter/texture changes (global grain texture, filter region reduction, shadow replacement), CPU/GPU backend changes, thermal default changes, new full-film renders unless explicitly approved later.
