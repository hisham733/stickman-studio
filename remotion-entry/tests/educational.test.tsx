import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactNode } from "react";
import {
  buildStudioTimeline, createStudioRuntime, defaultStudioRuntime, locateTimelineFrame,
  StudioShotRenderer, type StudioProduction,
} from "../src/studio";
import { registerEducationalTemplate } from "../src/educational/register";
import { contactPath, path, type Point } from "../src/educational/contact";
import {
  card, cavity, floatCenter, gaugeState, mark, overhead, projector, slot, threeQuarter,
} from "../src/educational/state";

// Plain Node: serialize React attributes to inspect the actual SVG instructions.
// No DOM, browser, bundler, rasterization or media output.
const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};
const file = resolve(__dirname, "../../../../productions/window_gauge_svg/studio_production.json");
const production: StudioProduction = JSON.parse(readFileSync(file, "utf8"));
const timeline = buildStudioTimeline(production);
assert.equal(timeline.durationInFrames, 180);
assert.deepEqual(timeline.entries.map(e => [e.startFrame, e.endFrame]),
  [[0, 44], [45, 74], [75, 104], [105, 179]]);
const runtime = createStudioRuntime();
const originals = runtime.templates.list();
assert.equal(originals.length, 7);
registerEducationalTemplate(runtime);
registerEducationalTemplate(runtime);
assert.equal(runtime.templates.list().length, 8);
for (const entry of originals) assert.equal(runtime.templates.require(entry.id), entry);
assert.equal(runtime.templates.require("educational-tabletop").component,
  defaultStudioRuntime.templates.require("educational-tabletop").component);
assert(!createStudioRuntime().templates.has("educational-tabletop"));

function sample(frame: number) {
  const { entry, localFrame } = locateTimelineFrame(timeline, frame);
  const { shot, durationInFrames, shotIndex } = entry;
  const state = gaugeState(String(shot.params?.phase), localFrame, durationInFrames);
  const svg = renderToStaticMarkup(<StudioShotRenderer {...{
    runtime, production, shot, frame: localFrame, durationInFrames, shotIndex,
    shotCount: timeline.entries.length, fps: timeline.fps,
  }}/>);
  return { state, svg };
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
function coords(data: string): Point[] {
  const nums = data.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)!.map(Number);
  return Array.from({ length: nums.length / 2 }, (_, i) => ({ x: nums[i * 2], y: nums[i * 2 + 1] }));
}
function part(svg: string, name: string) {
  const m = svg.match(new RegExp(`data-part="${name}" (?:d|transform)="([^"]+)"`));
  assert(m, `missing ${name}`);
  return m[1];
}
const length = (points: Point[]) => points.slice(1).reduce((n, pt, i) => n + distance(points[i], pt), 0);
// A ray to the right must cross a closed contour an odd number of times.
function inside(q: Point, contour: Point[]) {
  let crossings = 0;
  for (let i = 1; i < contour.length; i++) {
    const a = contour[i - 1], b = contour[i];
    if ((a.y > q.y) !== (b.y > q.y) && q.x < a.x + (b.x - a.x) * (q.y - a.y) / (b.y - a.y)) {
      crossings++;
    }
  }
  return crossings % 2 === 1;
}
const recorded = Array.from({ length: 180 }, (_, frame) => sample(frame));
let maxError = 0, maxAnchorError = 0, maxStep = 0, maxContourError = 0;
let lastLength = 0;
const at = (frame: number) => recorded[frame].state;
for (let f = 0; f < recorded.length; f++) {
  const { state: s, svg } = recorded[f];
  const p = projector(s.camera);
  assert(!/NaN|Infinity|undefined/.test(svg));
  assert(svg.includes('<rect width="1080" height="1920" fill="#AFD2DF"'));
  assert(!svg.includes("<svg opacity="));
  const seam = coords(part(svg, "cut"));
  const board = part(svg, "card");
  assert.equal(board.split("M").length, f <= 44 ? 2 : 3);
  assert.equal(s.detached, f >= 45);
  if (f <= 44) {
    const blade = part(svg, "blade");
    assert(blade.startsWith("translate(") && svg.includes('d="M0 0 L48 -26 H118 V26 H50Z"'));
    const tip = coords(blade)[0]; // rotation around the nib leaves local (0,0) fixed
    maxError = Math.max(maxError, distance(tip, seam[seam.length - 1]));
    assert(length(seam) > lastLength, `cut stalled at ${f}`);
    lastLength = length(seam);
    assert.equal(s.cut, (f + 1) / 45);
    assert.equal(s.release, 0);
    assert(!svg.includes('data-part="plug"'));
  }
  if (f >= 44) {
    assert.deepEqual(seam, s.opening);
    assert.deepEqual(seam[0], seam[seam.length - 1]);
    assert.equal(s.cut, 1);
    if (f === 44) assert.deepEqual(s.plug, s.opening);
    else assert(board.endsWith(path(seam) + "Z"));
    if (f < 57 && f > 44) {
      assert.equal(part(svg, "plug"), path(s.plug) + "Z");
      if (f >= 47) assert(s.plug[0].y > at(f - 1).plug[0].y);
    } else if (f >= 57) assert(!svg.includes('data-part="plug"'));
    for (const [i, pt] of slot.entries()) {
      const expected = p(pt.x, pt.y + s.cardY, card.face);
      maxContourError = Math.max(maxContourError, distance(expected, seam[i]));
      assert(Math.abs(Math.hypot(pt.x, Math.max(0, Math.abs(pt.y) - 225)) - 119) < 1e-9);
      if (f < 57) {
        const drop = Math.max(0, f - 46) / 11;
        const advance = Math.min(2, f - 44) * 10.5 + 69 * drop;
        if (drop > 0) assert(advance > card.face - card.back);
        assert(distance(s.plug[i], p(pt.x - 272 * drop - 408 * drop ** 2, pt.y - 810 + 730 * drop ** 2,
          36 + advance)) < 1e-9);
        if (f === 52) assert(s.plug[i].x > 0 && s.plug[i].x < 1080);
      }
    }
  }
  assert(s.cardY <= 0 && s.insertion >= 0 && s.insertion <= 1);
  const corners = coords(board).slice(0, 4);
  const guides = Array.from(svg.matchAll(/data-part="guide" d="([^"]+)"/g), m => coords(m[1]));
  assert.equal(guides.length, 2);
  for (const [side, lower, rail] of [[-1, corners[3], guides[0][1]], [1, corners[2], guides[1][0]]] as const) {
    assert.deepEqual(rail, p(side * 298, -399, 36));
    const anchor = p(side * 298, 396, 36);
    maxAnchorError = Math.max(maxAnchorError, distance(lower, p(side * 298, 396 + s.cardY, 36)));
    if (f >= 74) assert.deepEqual(lower, anchor);
  }
  assert.equal(s.insertion === 1, f >= 74);
  assert.equal(s.camera.yaw === threeQuarter.yaw, f >= 104);
  if (f <= 75) assert.equal(s.camera.yaw, 0);
  if (f > 0) {
    const prior = at(f - 1);
    assert(s.cardY >= prior.cardY && s.release >= prior.release);
    assert(s.camera.yaw >= prior.camera.yaw && s.camera.yaw - prior.camera.yaw < 0.032);
    assert(Math.abs(s.camera.pitch - prior.camera.pitch) < 0.01);
    const prev = projector(prior.camera);
    maxStep = Math.max(maxStep, distance(p(322, 410, 52), prev(322, 410, 52)));
    assert(s.surfaceY <= prior.surfaceY && s.fill >= prior.fill);
    if ([45, 75, 105].includes(f)) assert.deepEqual(s.camera, prior.camera);
  }
  const layers = ["water", "float", "glass", "guide", "card", "lip", "stop"];
  const order = layers.map(name => svg.indexOf(`data-part="${name}"`));
  assert(order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])));
  assert(svg.includes('clip-path="url(#gauge-cavity)"'));
  assert.equal(Number(svg.match(/data-part="glass"[^>]+fill-opacity="([^"]+)"/)![1]), 0.14);
  const water = coords(part(svg, "water"));
  const { top, bottom, left, right, front } = cavity;
  assert(s.surfaceY > top && s.surfaceY < bottom);
  assert.deepEqual(water, [p(left, s.surfaceY, front), p(right, s.surfaceY, front),
    p(right, bottom, front), p(left, bottom, front)]);
  assert(Math.abs((297 - s.surfaceY) / 500 - s.fill) < 1e-12);
  assert.equal(s.floatY, s.surfaceY - 9);
  assert(s.floatY - 24 > top && s.floatY + 19 < bottom);
  const float = coords(part(svg, "float"))[0];
  assert.deepEqual(float, p(floatCenter.x, s.surfaceY - 9, floatCenter.z));
  if (f >= 74) {
    const inner = slot.map(q => p(q.x, q.y, card.back));
    for (const pt of [float, p(20, mark, floatCenter.z), p(20, s.surfaceY, floatCenter.z)]) {
      assert(inside(pt, seam) && inside(pt, inner), `gauge obscured at ${f}`);
    }
  }
  if (f < 105) assert(!s.stream && !s.fill);
  if (s.stream) assert(s.jetY <= s.surfaceY + 1e-9);
  if (f > 111 && f < 168) assert(s.stream && s.fill > at(f - 1).fill);
  if (f >= 168) {
    assert(!s.stream && s.surfaceY === mark);
    const goal = p(20, mark, floatCenter.z);
    assert(svg.includes(path([goal, p(59, mark, floatCenter.z)])));
    assert(svg.includes(path([p(-12, mark - 21, floatCenter.z), goal])));
  }
  const text = svg.match(/<text[^>]*fill="white"[^>]*>([^<]+)<\/text>/)![1];
  const caption = coords(svg.match(/transform="(translate\(540 [\d.]+\))" text-anchor="middle"/)![1])[0];
  assert(text.split(" ").length <= 3 && text.length * 56 < 940);
  assert(caption.y >= 175 && caption.y <= 1630);
  // Conservative vertical band includes stroke, entrance motion and shadow.
  const protectedPoints = [...s.opening, ...corners];
  if (f < 45) protectedPoints.push(s.tip, p(20, mark, floatCenter.z), p(20, -247, floatCenter.z));
  if (s.stream) assert.equal(s.spout, 1);
  if (f >= 105) protectedPoints.push(float, p(-190, s.jetY, -148));
  assert(protectedPoints.every(q => q.y < caption.y - 70 || q.y > caption.y + 30),
    `caption obstructs action at ${f}`);
}
assert(maxError <= 2 && maxAnchorError <= 2 && maxContourError < 1e-9);
assert(maxStep < 70);
const topDown = projector(overhead);
assert.equal(topDown(0, 432, -90).x, 540);
assert(topDown(0, 432, 60).y > topDown(0, 432, -60).y);
assert.throws(() => contactPath([]));
assert.throws(() => gaugeState("unknown", 0, 30));

// A reproducible shuffled permutation exercises every direct seek, including regressions.
const order = recorded.map((_, i) => i);
let seed = 391;
for (let i = order.length - 1; i > 0; i--) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  const j = seed % (i + 1);
  [order[i], order[j]] = [order[j], order[i]];
}
for (const f of order) {
  assert.deepEqual(sample(f), recorded[f]);
  assert.deepEqual(sample(f), recorded[f]);
}
console.log({ frames: recorded.length, contactFrames: 45, maxError, maxContourError,
  maxAnchorError, maxStep, seekAndRepeatChecks: 2 * order.length, originalTemplates: originals.length });
