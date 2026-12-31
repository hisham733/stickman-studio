# Cartoon 3D Renderer (`studio/cartoon`)

Opt-in stylized 3D renderer for Stickman Studio educational productions. It is a
separate engine module, not a replacement for SVG, WebGL2, Hybrid GPU scenes or
the cinematic 3D renderer (`studio/cinema`). Existing subjects, templates,
productions and the 16 × 225-frame `turbofan_3d` cinematic contract are unchanged.

## What it does

- Toon material bands, directional key light, rim light and ambient fill.
- One directional shadow map (depth-only, up to 2048 px, 3 × 3 PCF taps).
- MSAA 4× MRT scene pass: RGBA color plus RGBA auxiliary buffer
  (`normal.xy`, `object id`, `linear depth`).
- Screen-space ink outlines from normal, id and depth discontinuity; bloom
  (threshold + separable Gaussian blur on a quarter-resolution target); vignette.
- Perspective camera, deterministic transform hierarchy, clip-plane cutaways.
- Camera-facing billboard particles (no `GL_POINTS`), depth-tested, excluded from
  ink outlines through alpha tagging in the resolved color buffer.
- Purely procedural parametric primitives: box, rounded box, cylinder, sphere,
  capsule, torus, arc torus, plane. No external assets or proprietary code.

## Requirements

- WebGL2 with hardware ANGLE (`NVIDIA`/`AMD`/`Intel` via ANGLE). `createCartoonStage`
  explicitly rejects SwiftShader, llvmpipe, softpipe, software and WARP contexts;
  there is no software fallback.
- React/Remotion via `Cartoon.tsx`; the canvas redraws synchronously in
  `useLayoutEffect` before Remotion captures the frame.
- Use the Hybrid renderer (`"renderer": "hybrid"`) and
  `graphics_profile="fast"` / `graphics_output_policy="gpu_native"` in the
  production workflow.

## Public API

```ts
import {
  Cartoon, createCartoonStage, validateScene, resolveNodeTransforms,
  type SceneModel, type Pose,
} from "../studio/cartoon";

<Cartoon width={1080} height={1920} model={sceneModel} pose={pose} />
```

- `SceneModel`: nodes, objects (mesh + material + node), meshes, materials,
  lights, background, bands, bloom, outline. `validateScene` checks duplicate
  ids, parent cycles, missing references and the 253-object id budget.
- `Pose`: camera, per-node transform/visibility overrides, clip plane, contact
  shadows, particles, optional per-pose bloom/outline/bands.
- `createCartoonStage(canvas, model)` returns `{draw, dispose, device}` for
  non-React callers. Resources (programs, VAOs, buffers, textures, FBOs,
  renderbuffers) are created once and disposed deterministically.

## Pipeline integration

- `src/studio/cartoon/*.ts*` is added to the Hybrid renderer identity
  (`renderer_source_identity`) in `src/stickman_studio/pipeline/production/renderer_policy.py`.
- `cartoon-3d` is a native variant alongside `cinematic-3d` in
  `src/stickman_studio/pipeline/review/source.py`; changing cartoon sources
  invalidates Stage 3/6 fingerprints and raises `StaleCartoonSource` (a subclass
  of `StaleCinemaSource`) for stale review evidence.
- `resolve_renderer` validates `cartoon-3d`: Hybrid only, GPU-native subject,
  1 or 5 contiguous shots totalling 450 frames at 1080 × 1920 / 30 fps, with
  non-empty `heading`, `first`, `second` and `label` captions. `elevator` is
  registered as a GPU-native subject; `recommendRenderer` returns `hybrid` for it.
- Stage 4/5/6 workflow gates, contact sheets, review ledger, audio handoff,
  thermal protection and final QA apply without modification.

## Reference production: `productions/elevator`

`How an Elevator Works` (`كيف يعمل المصعد`) — 15 s, 450 frames, 1080 × 1920,
30 fps, Arabic captions and narration, 5 shots:

| Shot | Frames | Time | Content |
|---|---:|---:|---|
| `s01-lobby` | 90 | 0–3 s | Lobby, person walks to call panel, presses button |
| `s02-cutaway` | 90 | 3–6 s | Facade clip-plane sweep reveals shaft, cabin, counterweight, ropes |
| `s03-machine` | 120 | 6–10 s | Close-up of traction sheave, motor/gearbox, ropes |
| `s04-travel` | 90 | 10–13 s | Cabin rises while counterweight descends; sheave rotates |
| `s05-summary` | 60 | 13–15 s | Full system, balance conclusion |

Mechanical model (`elevatorState.ts`): cabin +7 m (1.35 → 8.35), counterweight
−7 m (8.35 → 1.35) over 10.15–12.85 s, rope travel equals ±7 m, sheave rotation
`θ = -s / R` with `R = 0.9 m` (−7.778 rad at the end), rope lengths recomputed
from the same displacement. Characters are rigged nodes (walker with walk/turn/
press poses; rider inside the cabin after the cutaway). Scene: 24 nodes,
99 objects, 57 procedural meshes, 32 materials.

## Production commands

```bash
FRAMES=(0 20 56 80 89 90 102 110 126 150 174 179 180 195 220 250 285 299 300 310 335 360 380 389 390 405 430 449)
args=()
for f in "${FRAMES[@]}"; do args+=(--frame "$f"); done
PYTHONPATH=src .venv/bin/python -m stickman_studio.pipeline.workflow stills productions/elevator \
  "${args[@]}" --new-run --batch-stills --thermal-protection --max-workers 1 --max-retries 0 --execute
PYTHONPATH=src .venv/bin/python -m stickman_studio.pipeline.workflow review productions/elevator --action plan --json
PYTHONPATH=src .venv/bin/python -m stickman_studio.pipeline.workflow review productions/elevator --action sheet --execute --json
PYTHONPATH=src .venv/bin/python -m stickman_studio.pipeline.workflow audio productions/elevator \
  --action master --plan productions/elevator/audio_sources/audio_plan.json \
  --handoff productions/elevator/audio_master/audio-handoff.json --execute
PYTHONPATH=src .venv/bin/python -m stickman_studio.pipeline.workflow finalize productions/elevator \
  --output productions/elevator/deliverables/elevator.mp4 --execute --json
```

Audio is generated from source: local Piper voice `ar_JO-kareem-medium`
(`productions/elevator/models`) for five Arabic narration lines and five
original NumPy-synthesized SFX stems (`productions/elevator/audio_sources/generate_audio.py`).

## Validation

- `remotion-entry`: `tsc -p tsconfig.educational-tests.json` compiles clean with
  the new `tests/educational-elevator.test.tsx` included; all compiled
  educational Node tests run and pass.
- `tests/unit/test_cartoon_3d.py`: renderer policy and 450-frame contract,
  cartoon source invalidation (`StaleCartoonSource`) for stills/video/review,
  audio plan windows and handoff clock, plus regression of the cinematic
  turbofan policy; existing `test_cinematic_3d.py` and
  `test_stills_dependencies.py` pass.

## Limitations

- Outlines/bloom are a single screen-space pass; no per-material line weights
  beyond the global outline config and no temporal anti-aliasing.
- Aux is 8-bit: depth is encoded over 0–40 world units; cameras beyond that
  range lose depth-edge precision. Object ids are capped at 253.
- Shadows use one directional map; no omni/point shadows or soft shadow penumbra.
- Particle billboards are flat discs with additive-style color but no blending;
  no texture atlas/sprites beyond procedural discs.
- No skinning/IK solver: characters are hierarchical rigid-part rigs (poses are
  authored transforms in `elevatorState.ts`).
- `cartoon-3d` policy currently accepts 1 or 5 contiguous shots totalling 450
  frames (the demo contract); extending to other durations needs a policy edit.
- The 270 × 480 preview uses a direct Remotion render + ffmpeg mux; it is a
  review aid, not a substitute for the Stage 6 deliverable.
