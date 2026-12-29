import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactNode } from "react";
import { gears } from "../src/educational/external/opus/src/motions/shape/gears";
import { textbookEnergyLab } from "../src/educational/external/opus/src/motions/document/textbook-energy-lab";
import {
  DURATION_FRAMES as POUR_DURATION_FRAMES,
  PouroverDripFillGauge,
  defaultPouroverDripFillGaugeProps,
} from "../src/educational/external/free-remotion/src/components/pourover-drip-fill-gauge/PouroverDripFillGauge";
import {
  DURATION_FRAMES as PENCIL_DURATION_FRAMES,
  PencilDraw,
  defaultPencilDrawProps,
} from "../src/educational/external/free-remotion/src/components/pencil-draw/PencilDraw";
import {
  DURATION_FRAMES as CHART_DURATION_FRAMES,
  LineChartAnim,
  defaultLineChartAnimProps,
} from "../src/educational/external/free-remotion/src/components/line-chart-anim/LineChartAnim";

// Plain Node deterministic render check: no DOM, browser, bundler, rasterization or media.
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};
const Internals = (require("remotion") as { Internals: any }).Internals;

const COMPOSITION_ID = "external-test";
const composition = {
  id: COMPOSITION_ID,
  width: 1920,
  height: 1080,
  fps: 30,
  durationInFrames: 180,
  defaultProps: {},
  props: {},
  component: () => null,
};
const managerValue = {
  compositions: [composition],
  folders: [],
  currentCompositionMetadata: null,
  currentAssetMetadata: null,
  canvasContent: { type: "composition", compositionId: COMPOSITION_ID },
};

function renderAt(frame: number, node: ReactNode): string {
  const timelineValue = {
    frame: { [COMPOSITION_ID]: frame },
    isPlaying: () => false,
    isInsideFreeze: false,
    audioAndVideoTags: { current: [] },
  };
  return renderToStaticMarkup(
    <Internals.CanUseRemotionHooks.Provider value={true}>
      <Internals.CompositionManager.Provider value={managerValue}>
        <Internals.TimelineContext.Provider value={timelineValue}>
          <Internals.SequenceContext.Provider value={null}>{node}</Internals.SequenceContext.Provider>
        </Internals.TimelineContext.Provider>
      </Internals.CompositionManager.Provider>
    </Internals.CanUseRemotionHooks.Provider>,
  );
}

function assertClean(name: string, svg: string) {
  assert(svg.length > 100, `${name}: empty render`);
  assert(!/NaN|Infinity|undefined/.test(svg), `${name}: invalid numeric/text value`);
  assert(!/<script|foreignObject/i.test(svg), `${name}: active/embedded content`);
  assert(
    !/(?:href|src)\s*=\s*["']https?:|url\(\s*["']?https?:/i.test(svg),
    `${name}: external resource reference`,
  );
}

function checkDeterministic(name: string, node: ReactNode, frame: number) {
  const first = renderAt(frame, node);
  const second = renderAt(frame, node);
  assertClean(name, first);
  assert.equal(second, first, `${name}: frame ${frame} is not deterministic`);
  return first;
}

const Gears = gears.component;
const TextbookEnergyLab = textbookEnergyLab.component;

const gearsFrame60 = checkDeterministic(
  "gears",
  <Gears {...gears.defaultProps} style="filled" speed={14} />,
  60,
);
const gearsFrame61 = checkDeterministic(
  "gears",
  <Gears {...gears.defaultProps} style="filled" speed={14} />,
  61,
);
assert.notEqual(gearsFrame61, gearsFrame60, "gears: animation should advance between frames");
assert(gearsFrame60.includes("<svg"), "gears: expected SVG output");

const textbookFrame90 = checkDeterministic(
  "textbook-energy-lab",
  <TextbookEnergyLab {...textbookEnergyLab.defaultProps} />,
  90,
);
const textbookFrame91 = checkDeterministic(
  "textbook-energy-lab",
  <TextbookEnergyLab {...textbookEnergyLab.defaultProps} />,
  91,
);
assert.notEqual(
  textbookFrame91,
  textbookFrame90,
  "textbook-energy-lab: animation should advance between frames",
);
assert(textbookFrame90.includes("<svg"), "textbook-energy-lab: expected SVG output");

const pourFrame = Math.round(POUR_DURATION_FRAMES / 2);
const pourFrame90 = checkDeterministic(
  "pourover-drip-fill-gauge",
  <PouroverDripFillGauge {...defaultPouroverDripFillGaugeProps} />,
  pourFrame,
);
const pourFrame91 = checkDeterministic(
  "pourover-drip-fill-gauge",
  <PouroverDripFillGauge {...defaultPouroverDripFillGaugeProps} />,
  pourFrame + 1,
);
assert.notEqual(pourFrame91, pourFrame90, "pourover-drip-fill-gauge: animation should advance");
assert(pourFrame90.includes("<svg"), "pourover-drip-fill-gauge: expected SVG output");

const pencilFrame = Math.round(PENCIL_DURATION_FRAMES / 2);
const pencilFrame50 = checkDeterministic(
  "pencil-draw",
  <PencilDraw {...defaultPencilDrawProps} />,
  pencilFrame,
);
const pencilFrame51 = checkDeterministic(
  "pencil-draw",
  <PencilDraw {...defaultPencilDrawProps} />,
  pencilFrame + 1,
);
assert.notEqual(pencilFrame51, pencilFrame50, "pencil-draw: animation should advance");
assert(pencilFrame50.includes("<svg"), "pencil-draw: expected SVG output");

const chartFrame = Math.round(CHART_DURATION_FRAMES / 2);
const chartFrame75 = checkDeterministic(
  "line-chart-anim",
  <LineChartAnim {...defaultLineChartAnimProps} />,
  chartFrame,
);
const chartFrame76 = checkDeterministic(
  "line-chart-anim",
  <LineChartAnim {...defaultLineChartAnimProps} />,
  chartFrame + 1,
);
assert.notEqual(chartFrame76, chartFrame75, "line-chart-anim: animation should advance");
assert(chartFrame75.includes("<svg"), "line-chart-anim: expected SVG output");

// Catalog integrity for the imported tree (deep checks live in validate_assets.py).
const catalog = JSON.parse(
  readFileSync(
    resolve(__dirname, "../../../src/educational/external/catalog.json"),
    "utf8",
  ),
) as {
  counts: { assets: number; components: number; total: number };
  assets: { id: string; path: string }[];
  components: { id: string; path: string; props: unknown; usage: string }[];
};
assert.equal(catalog.assets.length, 139);
assert.equal(catalog.components.length, 5);
assert.deepEqual(catalog.counts, { assets: 139, components: 5, total: 144 });
const ids = new Set([...catalog.assets, ...catalog.components].map((entry) => entry.id));
assert.equal(ids.size, 144);
for (const component of catalog.components) {
  assert(component.path.endsWith(".tsx"), `${component.id}: unexpected component path`);
  assert(component.usage.length > 0 && Boolean(component.props), `${component.id}: missing docs`);
}

console.log(
  JSON.stringify(
    {
      componentsRendered: 5,
      deterministicChecks: 10,
      catalogAssets: catalog.assets.length,
      catalogComponents: catalog.components.length,
    },
    null,
    2,
  ),
);
