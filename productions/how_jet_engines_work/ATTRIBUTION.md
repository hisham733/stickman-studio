# Attribution — How a Jet Engine Works

This production is original Stickman Studio artwork built on the existing educational and WebGL2/Hybrid components. No external asset was copied or adapted.

Reused Stickman Studio components:

- `remotion-entry/src/studio/webgl/engine.ts` — `GLRenderer`, `MeshBuilder`, `DynamicMesh`, matrices, gradient/solid textures, projector matrix and disposal.
- `remotion-entry/src/studio/webgl/materials.ts` — metallic material and gradient palette conventions.
- `remotion-entry/src/studio/webgl/camera.ts` — camera projection helpers (`projectPoint`, camera presets).
- `remotion-entry/src/studio/webgl/GpuScene.tsx` — shared React/WebGL2 bridge.
- `remotion-entry/src/studio/webgl/rendererMode.ts` — renderer resolution and advisory hybrid default.
- `remotion-entry/src/educational/Captions.tsx` — shared word-reveal caption renderer.
- `remotion-entry/src/educational/contact.ts` — SVG path/point helpers for callout leaders.
- `remotion-entry/src/educational/turbofanMechanics.ts` — production-local deterministic two-spool state shared by scene, overlay and tests.
- `remotion-entry/src/educational/webgl/turbofanScene.ts` — production-local WebGL2 scene: 3D triangle passes with metallic shading, cutaway/transparent/exploded turbofan, thermocolor airflow particles, continuous combustor flame, aircraft, runway, sky and clouds.
- `remotion-entry/src/educational/TurbofanGPU.tsx` — production-local Hybrid overlay: top chip, five-module strip, subtitle pill, callouts, bloom glows and captions.
- `templates/educational/build_spec.py` — production spec builder.

New production-local artwork: nacelle with metallic livery and cut rims; 18-blade swept fan and spinner; 3-stage LPC, 5-stage HPC, annular combustor with 6 fuel injectors and continuous flame, 2-stage HPT, 4-stage LPT; coaxial N1/N2 shafts; core nozzle and centerbody plug; bypass and core flow particles; exploded assembly; airliner fuselage, swept wings, winglets, tail, landing gear and under-wing turbofans; runway, sky and cloud deck; hybrid callouts and module strip.

No new engine, no new dependencies and no external libraries were added. No Git commit or push was made.
