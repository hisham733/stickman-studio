# Attribution — How a Mechanical Watch Works

This production reuses existing Stickman Studio educational code and the approved external **Opus Gears** component lineage.

- Upstream external component: **Opus Gears** from the vendored Opus Motion Library, https://github.com/GovinduSasanka/opus-motion-library (pinned in `remotion-entry/src/educational/external/ATTRIBUTION.md`).
- License: MIT — Copyright (c) 2026 Govindu Sasanka.
- License text: `remotion-entry/src/educational/external/LICENSES/opus-motion-library-MIT.txt`.
- The vendored external tree is unchanged.

Direct reuse in `remotion-entry/src/educational/MechanicalWatch.tsx` and `watchMechanics.ts`:

- `projector` and `Camera` from `state.ts` — 3D camera projection for the watch stage.
- `path` and `Point` from `contact.ts` — SVG path construction.
- `lockedRotation`, `gearProfile`, `rotateProfile`, `DEG` from `gears.ts` — parent/child tooth phase lock and gear outline generation. `gears.ts` itself adapts the Opus Gears placement and phase-lock relation; the watch going train and winding pair call this shared implementation directly.
- `Captions` from `Captions.tsx` — caption rendering.
- `ink` from `Workbench.tsx` — shared ink colour token.

New production-local artwork: polished case/crown/strap, navy studio backdrop, layered movement, bridge-free baseplate with jewels, barrel cutaway and mainspring, pallet fork and balance assembly, dial/crystal and hands. No new engine, no new dependencies, no Phase 2 assets and no Three.js.
