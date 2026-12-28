# Reusable Rendering Optimization Library — Stage 7.4.2

**Status:** Phase 0 + Phase 1 implemented as reusable code and **isolated candidate integrations**. Existing approved composition source and production rendering behavior are unchanged. Visual/performance validation is planned separately in `docs/STAGE7_4_3_VALIDATION_PLAN.md`.

**Evidence rule:** static indicators are not measurements. Do not claim a speedup or pixel equivalence without running the Stage 7.4.3 checks.

## What is available

| Module | Location | Purpose |
|---|---|---|
| `CachedGeometry` / `cachedGeometry` | `remotion-entry/src/optimization/CachedGeometry.ts` | Bounded deterministic geometry cache with seed + canonical parameter keys |
| `StaticLayer` | `remotion-entry/src/optimization/StaticLayer.tsx` | Narrow `React.memo` SVG layer; preserves order/transformations; adds no wrapper when no group attributes are used |
| `SharedDefinitions` | `remotion-entry/src/optimization/SharedDefinitions.tsx` | Deterministic namespaced IDs for document-global gradients/filters/patterns; keeps viewBox/clip definitions local |
| Isolated candidates | `remotion-entry/src/optimization/candidates/` | Studio static backdrops, seeded stars/streaks, SubQ tree/star geometry |
| `SceneComplexityAnalyzer` | `remotion-entry/scripts/scene-complexity-analyzer.cjs` | Offline CLI + reusable Node module reporting static complexity indicators |

## How future AI agents should use these components

1. Identify a repeated deterministic computation (seeded particles, path strings, static layout) or an invariant SVG subtree.
2. Check that the data is truly independent of `frame`, `progress`, `fps`, time and camera animation.
3. Use the narrow helper, not a broad rewrite:
   - deterministic static data → `CachedGeometry`;
   - invariant JSX subtree with stable props → `StaticLayer` (and memoize content at the call site);
   - repeated document-global SVG definitions → `SharedDefinitions`.
4. Add deterministic unit tests and run `SceneComplexityAnalyzer` before/after.
5. Do not edit an approved production until Stage 7.4.3 pixel/performance validation passes; validate candidate integrations in an isolated workspace/copy first.

## `CachedGeometry`

```tsx
import { cachedGeometry } from "../optimization";

const stars = cachedGeometry(
  13, // stable seed
  { count: 14, kind: "studio-stars", version: 1 }, // static parameters only
  () =>
    Array.from({ length: 14 }, (_, index) => ({
      x: seededValue(13, index * 3) * 1080,
      y: 80 + seededValue(13, index * 3 + 1) * 760,
    })),
);
```

- Use a stable seed plus all shape-affecting static parameters (`count`, palette variant, version). Changing any parameter produces a different key.
- Object key order does not affect the key; arrays, booleans, numbers and strings are canonicalized.
- Frame-dependent parameter names (`frame`, `progress`, `fps`, `time`, `seconds`, etc.) are rejected with an error, even nested inside params. Keep animated inputs out of the cached value and compute them at render time.
- Each `CachedGeometry` instance is bounded (`maxEntries`, LRU-style eviction). Use the shared `defaultGeometryCache` for small deterministic datasets or create a bounded cache with an explicit limit.
- Treat cached arrays/objects as immutable. Candidate helpers freeze their returned arrays/items.
- **Cache only when geometry is safely static:** seed-based layouts, static star fields, tree paths with a fixed horizon, repeated shape attribute lists. **Do not cache:** anything containing `frame`/`progress`, changing camera transforms, per-frame twinkle opacity, or values that depend on runtime props not included in the key.

## `StaticLayer`

```tsx
import { StaticLayer } from "../optimization";

const staticContent = useMemo(() => <StreetBackdrop seed={seed} accent={accent} />, [seed, accent]);

<StaticLayer transform={cameraTransform}>{staticContent}</StaticLayer>
```

- `StaticLayer` is a `React.memo` component with a narrow comparator on `children`, `transform`, `opacity`, `clipPath`, `mask`, `filter`, `pointerEvents`.
- When no group attributes are passed it renders a fragment, so existing SVG markup order is preserved; otherwise it emits a single `<g>` preserving attributes.
- Memoization only helps if the caller supplies **stable** children/props. Create content with `useMemo`/module constants keyed by static inputs; do not create a new array/object/element inline every frame.
- **When memoization is inappropriate:** animated characters, camera transform groups, moving props/particles, filtered groups whose content or filter region changes, any subtree whose children change per frame. Do not put a `frame` prop on `StaticLayer`. Do not ignore transform/animation updates by over-smoothing a comparator. Preserve animated elements and camera movement outside the layer.
- Keep SVG ordering: background/backdrop layers remain behind characters/props; filters/defs order relative to content stays as authored.

## `SharedDefinitions`

```tsx
import {
  SharedDefinitions,
  sharedDefinitionRef,
  sharedNamespace,
} from "../optimization";

const NS = sharedNamespace("studio");

<SharedDefinitions
  namespace={NS}
  definitions={[
    {
      id: "stage-vignette",
      kind: "radialGradient",
      props: { cx: "50%", cy: "48%", r: "72%" },
      children: <stop offset="100%" stopColor="#000000" stopOpacity={0.58} />,
    },
    {
      id: "soft-shadow",
      kind: "filter",
      props: { x: "-30%", y: "-30%", width: "160%", height: "170%" },
      children: <feDropShadow dx="0" dy="6" stdDeviation="7" />,
    },
  ]}
/>

<rect fill={sharedDefinitionRef(NS, "stage-vignette")} />
```

- IDs are deterministic: sanitized namespace/local id plus an FNV-1a hash of the raw pair, so sanitized slug collisions do not collide.
- Allowed document-global kinds: `linearGradient`, `radialGradient`, `filter`, `pattern`. Coordinate-affecting props are passed through unchanged; `id`, `key` and `ref` props are rejected.
- Duplicate local ids within one `SharedDefinitions` set throw. Use `sharedNamespace(...)` per composition/document to avoid collisions; render the shared `<defs>` once per SVG document.
- **Keep nested viewBox-sensitive definitions local:** `clipPath`, `mask`, nested-SVG clip paths and coordinates tied to a nested `viewBox`/transform must stay in their local `<defs>`, not be hoisted into a root shared block. Preserve `gradientUnits`, `patternUnits`, `filterUnits` and filter regions exactly; changing them changes pixels.

## Avoiding expensive SVG patterns

- Avoid full-frame `feTurbulence` / grain filters and very large filter regions (e.g. 200–260% width/height) on large groups without measurement. They are candidates, not automatically bugs.
- Avoid chaining `feDropShadow`/blur on large moving subtrees; tighten regions or split only after pixel comparison.
- Avoid full-frame pattern fills and repeated regeneration of unchanged `<defs>`/patterns every frame.
- Avoid re-running seeded geometry math, `.map`/`Array.from` allocations and large path string construction every frame when the values are static.
- Do not remove artistic grain, fog, glow or shadows solely because the analyzer flags them; Stage 7.4.2 does not authorize visual changes. Phase 2 filter/texture experiments require baseline measurements and visual approval.

## Running the complexity analyzer

```bash
# List discovered composition/production targets
node remotion-entry/scripts/scene-complexity-analyzer.cjs --list

# Human-readable report for one target
node remotion-entry/scripts/scene-complexity-analyzer.cjs --target last-signal-subq

# JSON report for all targets
node remotion-entry/scripts/scene-complexity-analyzer.cjs --format json > /tmp/complexity.json

# Write both reports (use any paths; files are created)
node remotion-entry/scripts/scene-complexity-analyzer.cjs \
  --format both --out-json /tmp/complexity.json --out-human /tmp/complexity.md
```

The analyzer reports per-composition and per-scene (where statically identifiable): SVG filter definitions/references and regions, full-frame filter/pattern detects, `feTurbulence` primitives, shadow/glow/blur categories, mapped elements (`.map`, `Array.from`, repeat helpers), static vs animated component indicators, potential repeated computations, duplicate definition IDs, unresolved references, and exact `file:line:column`. JSON and human output both state `static-source-indicator`; there are no thresholds or pass/fail gates. Use it as a diagnostic to choose what to measure.

## Preservation checklist

- 1080×1920, 30 fps, story pacing, character appearance, camera motion and lighting stay unchanged.
- Validate candidate changes on representative frames with exact pixel hashes (see Stage 7.4.3 plan) and compare performance on the same host/regime.
- Never edit approved deliverables or start Phase 2 texture/filter experiments from this work without a new decision.
