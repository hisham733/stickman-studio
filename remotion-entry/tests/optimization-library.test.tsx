import type { ReactNode } from "react";
import {
  CachedGeometry,
  DEFAULT_GEOMETRY_CACHE_MAX_ENTRIES,
  StaticLayer,
  SharedDefinitions,
  areStaticLayerPropsEqual,
  defaultGeometryCache,
  geometryKey,
  sharedDefinitionId,
  sharedDefinitionRef,
  sharedNamespace,
} from "../src/optimization";
import {
  ActionStreaksCandidate,
  StudioStaticBackdropCandidate,
  StudioStarsCandidate,
  SubqStarsCandidate,
  SubqTreeLayerCandidate,
  areStudioStaticBackdropPropsEqual,
  getActionStreakGeometry,
  getStudioStars,
  getSubqStars,
  getSubqTreePaths,
  getSubqTrees,
  isStaticStudioBackdrop,
} from "../src/optimization/candidates";
import {
  createStudioRuntime,
  StageBackdrop,
  type StudioShot,
} from "../src/studio";
import { seededValue } from "../src/studio/math";
import { hash } from "../src/last-signal-subq/lib/anim";

declare const require: (name: string) => unknown;
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

declare const process: { stdout: { write: (text: string) => void } };

let passed = 0;

const assert = (condition: unknown, message: string): void => {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
};

const test = (name: string, body: () => void): void => {
  body();
  passed += 1;
  process.stdout.write(`ok ${passed} - ${name}\n`);
};

const expectThrows = (body: () => void, pattern: RegExp, message: string): void => {
  let thrown: unknown = null;
  try {
    body();
  } catch (error) {
    thrown = error;
  }
  assert(thrown instanceof Error, `${message} (did not throw)`);
  assert(pattern.test((thrown as Error).message), `${message} (got ${(thrown as Error).message})`);
};

test("CachedGeometry returns deterministic equal values with stable keys", () => {
  const cache = new CachedGeometry(8);
  let computes = 0;
  const create = () => {
    computes += 1;
    return [1, 2, 3].map((value) => value * 2);
  };
  const first = cache.getOrCreate(42, { count: 3, kind: "demo" }, create);
  const second = cache.getOrCreate(42, { kind: "demo", count: 3 }, create);
  assert(first === second, "same seed/params returns cached reference");
  assert(computes === 1, "compute runs once");
  assert(first[1] === 4, "computed geometry value");
  assert(
    geometryKey(42, { count: 3, kind: "demo" }) === geometryKey(42, { kind: "demo", count: 3 }),
    "object key order does not change key",
  );
  assert(
    geometryKey(42, { count: 3, kind: "demo" }) !== geometryKey(43, { count: 3, kind: "demo" }),
    "seed changes key",
  );
  assert(
    geometryKey(42, { count: 3, kind: "demo" }) !== geometryKey(42, { count: 4, kind: "demo" }),
    "param changes key",
  );
  const fresh = new CachedGeometry(8);
  assert(
    JSON.stringify(fresh.getOrCreate(42, { count: 3, kind: "demo" }, create)) === JSON.stringify(first),
    "fresh cache produces identical deterministic data",
  );
  assert(cache.stats().hits === 1 && cache.stats().misses === 1, "cache stats recorded");
});

test("CachedGeometry key rejects frame-dependent parameters", () => {
  expectThrows(() => geometryKey(1, { frame: 2 }), /frame-dependent/, "top-level frame rejected");
  expectThrows(
    () => geometryKey(1, { nested: { progress: 0.5 } as never }),
    /frame-dependent/,
    "nested progress rejected",
  );
  expectThrows(
    () => geometryKey(1, { items: [{ fps: 30 }] as never }),
    /frame-dependent/,
    "array item fps rejected",
  );
  expectThrows(() => geometryKey(Number.NaN, {}), /seed/, "non-finite seed rejected");
  let computed = false;
  expectThrows(
    () =>
      new CachedGeometry(2).getOrCreate(1, { frame: 7 }, () => {
        computed = true;
        return 1;
      }),
    /frame-dependent/,
    "getOrCreate rejects frame params",
  );
  assert(!computed, "compute did not run for invalid key");
});

test("CachedGeometry has bounded LRU eviction and no growth", () => {
  const cache = new CachedGeometry(2);
  cache.get("a", () => 1);
  cache.get("b", () => 2);
  assert(cache.get("a", () => 99) === 1, "hit returns cached value");
  cache.get("c", () => 3);
  assert(cache.has("a") && !cache.has("b") && cache.has("c"), "least recently used entry evicted");
  assert(cache.size === 2 && cache.stats().evictions === 1, "cache stays bounded");
  const bounded = new CachedGeometry(3);
  for (let index = 0; index < 100; index += 1) {
    bounded.get(`k-${index}`, () => index);
  }
  assert(bounded.size === 3, "bounded cache size");
  assert(bounded.stats().evictions === 97, "evictions counted");
  expectThrows(() => new CachedGeometry(0), /positive integer/, "zero maxEntries rejected");
  expectThrows(() => new CachedGeometry(1.5), /positive integer/, "fractional maxEntries rejected");
  assert(DEFAULT_GEOMETRY_CACHE_MAX_ENTRIES > 0 && defaultGeometryCache.maxEntries > 0, "default bounded cache");
});

test("seeded geometry helpers preserve exact Studio and SubQ formulas", () => {
  const stars = getStudioStars(13, 5);
  assert(getStudioStars(13, 5) === stars, "star geometry cached by seed/count");
  assert(stars.length === 5, "requested star count");
  for (let index = 0; index < stars.length; index += 1) {
    assert(stars[index].x === seededValue(13, index * 3) * 1080, `star ${index} x`);
    assert(
      stars[index].y === 80 + seededValue(13, index * 3 + 1) * 760,
      `star ${index} y`,
    );
    assert(
      stars[index].radius === 1.4 + seededValue(13, index * 3 + 2) * 2.4,
      `star ${index} radius`,
    );
    assert(
      stars[index].opacity === 0.28 + seededValue(13, index + 99) * 0.58,
      `star ${index} opacity`,
    );
  }
  assert(getStudioStars(14, 5) !== stars && getStudioStars(13, 6).length === 6, "keys include seed/count");

  const streaks = getActionStreakGeometry(9, 10);
  assert(getActionStreakGeometry(9, 10) === streaks, "streak base cached");
  assert(streaks.length === 10, "streak count");
  for (let index = 0; index < streaks.length; index += 1) {
    assert(streaks[index].y === 620 + seededValue(9, index) * 760, `streak ${index} y`);
    assert(streaks[index].length === 120 + seededValue(9, index + 10) * 210, `streak ${index} length`);
    assert(streaks[index].opacity === 0.22 + seededValue(9, index + 21) * 0.36, `streak ${index} opacity`);
  }

  const farTrees = getSubqTrees("far");
  assert(farTrees === getSubqTrees("far"), "tree geometry cached");
  assert(farTrees.length === 34 && getSubqTrees("mid").length === 24 && getSubqTrees("near").length === 12, "layer counts");
  const firstTree = farTrees[0];
  assert(firstTree.x === hash(0 * 3.1 + 2) * 1300 - 110, "tree x formula");
  assert(firstTree.height === 180 + hash(0 * 7.7 + 2 * 2) * (390 - 180), "tree height formula");
  assert(firstTree.width === firstTree.height * (0.26 + hash(0 * 4.3 + 2) * 0.11), "tree width formula");
  assert(firstTree.lean === (hash(0 * 9.2 + 2) - 0.5) * 18, "tree lean formula");
  const paths = getSubqTreePaths("far", 1240);
  assert(paths === getSubqTreePaths("far", 1240), "tree path geometry cached");
  assert(paths.length === 34, "one path per tree");
  assert(paths[0] !== getSubqTreePaths("mid", 1240)[0], "layer changes key");
  const top = 1240 - firstTree.height;
  const base = 1240 + 12;
  const expectedPath = `M ${firstTree.x + firstTree.lean} ${top} L ${firstTree.x - firstTree.width * 0.5} ${base} L ${firstTree.x - firstTree.width * 0.16} ${base - firstTree.height * 0.2} L ${firstTree.x - firstTree.width * 0.36} ${base} L ${firstTree.x + firstTree.width * 0.12} ${base - firstTree.height * 0.08} L ${firstTree.x + firstTree.width * 0.1} ${base} L ${firstTree.x + firstTree.width * 0.5} ${base} Z`;
  assert(paths[0] === expectedPath, "tree path preserves original geometry");

  const subqStars = getSubqStars(70);
  assert(subqStars === getSubqStars(70) && subqStars.length === 70, "SubQ star positions cached");
  assert(subqStars[0].x === hash(1) * 1080, "SubQ star x formula");
  assert(subqStars[0].y === 60 + hash(4) * 760, "SubQ star y formula");
  assert(subqStars[0].r === 0.7 + hash(0) * 1.7, "SubQ star r formula");
  assert(subqStars[0].baseOpacity === 0.3 + hash(0) * 0.7, "SubQ star opacity base formula");
});

test("StaticLayer memo comparator and markup behavior preserve SVG order", () => {
  const child = <g><rect width={10} height={10} /></g>;
  const otherChild = <g><rect width={20} height={10} /></g>;
  assert(
    areStaticLayerPropsEqual(
      { children: child, transform: "translate(1 2)", opacity: 0.5 },
      { children: child, transform: "translate(1 2)", opacity: 0.5 },
    ),
    "equal stable props compare equal",
  );
  assert(
    !areStaticLayerPropsEqual({ children: child }, { children: child, transform: "translate(1 2)" }),
    "transform change invalidates memo",
  );
  assert(
    !areStaticLayerPropsEqual({ children: child, opacity: 0.5 }, { children: child, opacity: 0.6 }),
    "opacity change invalidates memo",
  );
  assert(
    !areStaticLayerPropsEqual({ children: child }, { children: otherChild }),
    "new child element invalidates memo",
  );
  assert(
    (StaticLayer as unknown as { $$typeof: symbol }).$$typeof === Symbol.for("react.memo"),
    "StaticLayer is a React.memo component",
  );
  assert(
    (StaticLayer as unknown as { compare: unknown }).compare === areStaticLayerPropsEqual,
    "StaticLayer uses the narrow comparator",
  );
  const bare = renderToStaticMarkup(<StaticLayer>{child}</StaticLayer>);
  const direct = renderToStaticMarkup(child);
  assert(bare === direct, "no extra wrapper element when no group props are used");
  const transformed = renderToStaticMarkup(
    <StaticLayer transform="translate(4 5)" opacity={0.7} clipPath="url(#clip)">
      {child}
    </StaticLayer>,
  );
  assert(transformed.startsWith("<g "), "group props render a g element");
  assert(transformed.includes('transform="translate(4 5)"'), "transform preserved");
  assert(transformed.includes('opacity="0.7"'), "opacity preserved");
  assert(transformed.includes('clip-path="url(#clip)"'), "clipPath preserved");
});

test("Studio candidate preserves static backdrop output and rejects animated backdrops", () => {
  const runtime = createStudioRuntime();
  const shot: StudioShot = {
    id: "street-shot",
    template: "establishing",
    durationInFrames: 30,
    backdrop: "street",
  };
  const accent = "#f0ae4a";
  const originalFrame = renderToStaticMarkup(
    <StageBackdrop
      runtime={runtime}
      shot={shot}
      frame={42}
      fps={30}
      durationInFrames={30}
      progress={0.5}
      accent={accent}
      seed={7}
    />,
  );
  const candidate = renderToStaticMarkup(
    <StudioStaticBackdropCandidate runtime={runtime} shot={shot} accent={accent} seed={7} />,
  );
  assert(candidate === originalFrame, "static backdrop markup matches original at any frame");
  assert(
    areStudioStaticBackdropPropsEqual(
      { runtime, shot, accent, seed: 7 },
      { runtime, shot: { ...shot }, accent, seed: 7 },
    ),
    "static candidate comparator ignores frame-equivalent props and accepts stable fields",
  );
  assert(
    !areStudioStaticBackdropPropsEqual(
      { runtime, shot, accent, seed: 7 },
      { runtime, shot, accent, seed: 8 },
    ),
    "seed change invalidates static candidate",
  );
  assert(isStaticStudioBackdrop("warehouse") && !isStaticStudioBackdrop("void"), "static list narrow");
  const starsMarkup = renderToStaticMarkup(<StudioStarsCandidate seed={13} count={4} />);
  assert(starsMarkup.split("<circle").length - 1 === 4, "star candidate renders requested count");
  expectThrows(
    () =>
      renderToStaticMarkup(
        <StudioStaticBackdropCandidate
          runtime={runtime}
          shot={{ ...shot, id: "void-shot", backdrop: "void" }}
          accent={accent}
          seed={7}
        />,
      ),
    /only supports static backdrops/,
    "dynamic backdrop rejected by candidate",
  );
});

test("Studio and SubQ particle candidates keep dynamic inputs out of cached geometry", () => {
  const seed = 9;
  const early = renderToStaticMarkup(
    <ActionStreaksCandidate seed={seed} progress={0.2} color="#f0ae4a" />,
  );
  const late = renderToStaticMarkup(
    <ActionStreaksCandidate seed={seed} progress={0.7} color="#f0ae4a" />,
  );
  assert(early !== late, "progress changes animated streak markup without changing cache key");
  assert(getActionStreakGeometry(seed, 10) === getActionStreakGeometry(seed, 10), "cached base reused");
  const spot = getSubqStars(70)[0];
  const starsFrameA = renderToStaticMarkup(<SubqStarsCandidate frame={10} />);
  const starsFrameB = renderToStaticMarkup(<SubqStarsCandidate frame={11} />);
  assert(starsFrameA !== starsFrameB, "frame changes twinkle opacity dynamically");
  assert(
    spot.x === hash(1) * 1080 && starsFrameA.includes(`cx="${spot.x}"`),
    "cached static coordinate reused while opacity is recomputed",
  );
  const treeMarkup = renderToStaticMarkup(
    <SubqTreeLayerCandidate layer="near" color="#020505" horizon={1258} offset={-12} opacity={1} />,
  );
  assert(treeMarkup.split("<path").length - 1 === 12, "SubQ tree layer candidate renders cached geometry");
});

test("SharedDefinitions creates deterministic collision-free IDs and preserves coordinates", () => {
  const namespace = sharedNamespace("studio", 1);
  assert(namespace === sharedNamespace("studio", 1), "namespace deterministic");
  assert(namespace !== sharedNamespace("studio", 2), "namespace changes with parts");
  const id = sharedDefinitionId("studio", "vignette");
  assert(id === sharedDefinitionId("studio", "vignette"), "definition id deterministic");
  assert(id !== sharedDefinitionId("studio", "other"), "definition id differs by local id");
  assert(
    sharedDefinitionId("a b", "x") !== sharedDefinitionId("a-b", "x"),
    "sanitized slug collision disambiguated by hash",
  );
  assert(/^[A-Za-z][A-Za-z0-9_-]*$/.test(id), "definition id uses safe SVG id characters");
  assert(sharedDefinitionRef("studio", "vignette") === `url(#${id})`, "ref matches definition id");
  const sampleIds = new Set<string>();
  for (let index = 0; index < 100; index += 1) sampleIds.add(sharedDefinitionId("studio", `id-${index}`));
  assert(sampleIds.size === 100, "sample definition IDs unique");

  const markup = renderToStaticMarkup(
    <SharedDefinitions
      namespace="studio"
      definitions={[
        {
          id: "stage-vignette",
          kind: "radialGradient",
          props: { cx: "50%", cy: "48%", r: "72%" },
          children: <stop offset="100%" stopColor="#000000" stopOpacity={0.58} />,
        },
        {
          id: "shadow",
          kind: "filter",
          props: { x: "-30%", y: "-30%", width: "160%", height: "170%" },
          children: <feDropShadow dx="0" dy="14" stdDeviation="16" />,
        },
        {
          id: "dots",
          kind: "pattern",
          props: { width: 26, height: 18, patternUnits: "userSpaceOnUse" },
          children: <circle cx={4} cy={4} r={1} />,
        },
      ]}
    />,
  );
  assert(markup.includes(`id="${sharedDefinitionId("studio", "stage-vignette")}"`), "gradient id rendered");
  assert(markup.includes(`id="${sharedDefinitionId("studio", "shadow")}"`), "filter id rendered");
  assert(markup.includes(`id="${sharedDefinitionId("studio", "dots")}"`), "pattern id rendered");
  assert(markup.includes('cx="50%"') && markup.includes('r="72%"'), "gradient coordinates preserved");
  assert(markup.includes('width="160%"') && markup.includes('height="170%"'), "filter region preserved");
  assert(markup.includes('patternUnits="userSpaceOnUse"'), "pattern units preserved");
  assert(
    markup.indexOf(sharedDefinitionId("studio", "stage-vignette")) <
      markup.indexOf(sharedDefinitionId("studio", "shadow")),
    "definition order preserved",
  );
  expectThrows(
    () =>
      renderToStaticMarkup(
        <SharedDefinitions
          namespace="studio"
          definitions={[
            { id: "dup", kind: "linearGradient" },
            { id: "dup", kind: "linearGradient" },
          ]}
        />,
      ),
    /duplicate local definition/,
    "duplicate local IDs rejected",
  );
  expectThrows(
    () =>
      renderToStaticMarkup(
        <SharedDefinitions
          namespace="studio"
          definitions={[{ id: "local-clip", kind: "clipPath" as never }]}
        />,
      ),
    /viewBox|document-global/,
    "viewBox-sensitive clipPath rejected from shared definitions",
  );
  expectThrows(
    () =>
      renderToStaticMarkup(
        <SharedDefinitions
          namespace="studio"
          definitions={[{ id: "bad", kind: "filter", props: { id: "override" } }]}
        />,
      ),
    /may not set "id"/,
    "reserved id prop rejected",
  );
});

process.stdout.write(`1..${passed}\n`);
