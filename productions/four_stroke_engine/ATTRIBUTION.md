# Attribution — How a Four-Stroke Engine Works

This production is original Stickman Studio artwork built on the existing educational and WebGL2/Hybrid components. No external asset was copied or adapted.

Reused Stickman Studio components:

- `remotion-entry/src/studio/webgl/engine.ts` — `GLRenderer`, `MeshBuilder`, `DynamicMesh`, matrices, gradient/solid textures and disposal.
- `remotion-entry/src/studio/webgl/geometry.ts` — `roundedRectPoints` for machined housings, pistons and valve hardware.
- `remotion-entry/src/studio/webgl/GpuScene.tsx` — shared React/WebGL2 bridge.
- `remotion-entry/src/educational/gears.ts` — `gearProfile` tooth outlines and `lockedRotation` phase-lock geometry for the 18T→36T timing drive, 20T→40T gearbox and 45T→15T final drive. The phase-lock relation is adapted from the approved Opus Gears lineage (MIT, Copyright (c) 2026 Govindu Sasanka; license text in `remotion-entry/src/educational/external/LICENSES/opus-motion-library-MIT.txt`).
- `remotion-entry/src/educational/Captions.tsx` — shared caption renderer.
- `remotion-entry/src/educational/contact.ts` — SVG path helpers.
- `templates/educational/build_spec.py` — production spec builder.

New production-local artwork: four-stroke cutaway engine block, cylinder head and ports, piston/crank/connecting rod, valve springs, poppet valves and buckets, single overhead camshaft with two lobes, timing sprockets and chain, spark plug and spark/flame effects, intake/exhaust gas particles, gearbox, driveshaft, differential and wheels, plus the hybrid cycle strip and callouts. No new engine, no new dependencies and no Three.js.
