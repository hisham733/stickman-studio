# Cinematic turbofan • Hybrid, 1080×1920, 30 fps

New educational-tabletop variant `cinematic-3d` under the existing
`turbofan-engine` subject. Its 16 shots use the Studio shot-local frame and an
explicit start offset (`start = shotIndex * 225`). Timeline changes require
updating the camera and audio schedule as well. The earlier SVG, GPU scenes and
optional plate import keep their existing dispatch. No movie or frame dump is
used as input: geometry is generated procedurally in
`remotion-entry/src/studio/cinema/`.

The WebGL2 stage requests depth, checks for a hardware ANGLE renderer (refusing
SwiftShader/software), keeps one indexed model on the GPU and rebuilds buffers
only on a view change. The reusable code lives in
`remotion-entry/src/studio/cinema/` (`geometry.ts`, `lighting.ts`, `stage.ts`,
`Cinema.tsx`); `turbofan.ts` and `TurbofanStage.tsx` are the scene-specific
example. Geometry provides surfaces, shells, rotors, tracers, flames and
cameras. Lighting and motion are vertex/fragment programs. The demonstration
models, materials, camera paths and effects are illustrative; this is not CFD.
Tracers show flow direction, not bypass fraction. Arabic labels are editable in
`build_spec.py`. The supplied WAV contains the previously prepared narration
and effects, synchronized to this 120-second timeline. It is not automatically
generated for new topics.

## Verification on the host

Use the repository root, its installed dependencies and the system Node that
provides `stripTypeScriptTypes` (`/usr/bin/node`, Node 25.9 on this host; the
default Node 20 does not). Hardware ANGLE WebGL2 is required; `gpu_native`
stills/finalize pass `--gl=angle` explicitly. The rendered host backend was
`ANGLE (NVIDIA, Vulkan 1.4.312 (NVIDIA Quadro M1200 (0x000013B6)),
NVIDIA-580.196.7.0)`. Check Arabic font availability on the actual renderer
(`Noto Sans Arabic` is installed here).

```bash
export PYTHONPATH=src
PY=.venv/bin/python
WF=stickman_studio.pipeline.workflow
P=productions/turbofan_3d
"$PY" "$P/build_spec.py"
/usr/bin/node "$P/test.mjs"
"$PY" -m "$WF" preflight "$P" --json
```

Inspect readiness before starting. Check TypeScript against the existing
baseline (`node_modules/.bin/tsc --noEmit` has two pre-existing unused-variable
errors in `the-last-coin`; `tsc -p tsconfig.educational-tests.json` passes).
Run a guarded single still first, then all selected review frames:

```bash
"$PY" -m "$WF" stills "$P" --frame 695 --batch-stills \
  --thermal-protection --max-workers 1 --max-retries 0 --execute
"$PY" -m "$WF" stills "$P" --new-run --batch-stills \
  --thermal-protection --max-workers 1 --max-retries 0 --execute
"$PY" -m "$WF" review "$P" --action plan --json
"$PY" -m "$WF" review "$P" --action sheet --execute
```

Stop on any thermal abort or missing required sensor. Do not force a fallback.
Inspect all selected stills, including the cut at global frame 3375, with the
project's explicit review process. No approval from another production applies.
After explicit visual approval and only with the supplied soundtrack present:

```bash
mkdir -p "$P/audio_master" "$P/deliverables"
"$PY" -m "$WF" audio "$P" --action master --input "$P/mix.wav" \
  --handoff "$P/audio_master/audio-handoff.json" --execute
"$PY" -m "$WF" finalize "$P" \
  --output "$P/deliverables/turbofan_3d.mp4" --execute
```

The `mix.wav` file is 120.00 s, 48 kHz stereo PCM (5,760,000 samples per
channel) and is preserved unchanged. The isolated 3,600-frame test checks
deterministic seeks and all 8 procedural mesh sets; hardware ANGLE, Remotion
layout and production gates were verified on this host. Do not treat the
review stills as a Stage 6 master.
