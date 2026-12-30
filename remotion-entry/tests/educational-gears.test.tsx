import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactNode } from "react";
import {
  buildStudioTimeline, createStudioRuntime, locateTimelineFrame, StudioShotRenderer,
  type StudioProduction,
} from "../src/studio";
import { registerEducationalTemplate } from "../src/educational/register";
import {
  ADDENDUM, BLUE, BLUE_PITCH_RADIUS, BLUE_TEETH, CENTER_DISTANCE, DEG, DRUM_RADIUS,
  GEAR_DEPTH, GEAR_PHASES, GEAR_Z, MODULE, ORANGE, ORANGE_PITCH_RADIUS, ORANGE_TEETH, TOTAL_FRAMES,
  WEIGHT_HEIGHT, WEIGHT_TOP0, gearProfile, gearState, lockedRotation, rotateProfile, type GearState,
} from "../src/educational/gears";
import { projector } from "../src/educational/state";
import type { Point } from "../src/educational/contact";

const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

const file = resolve(__dirname, "../../../../productions/how_gears_work/studio_production.json");
const production: StudioProduction = JSON.parse(readFileSync(file, "utf8"));
const timeline = buildStudioTimeline(production);
assert.equal(timeline.durationInFrames, 450);
assert.deepEqual(timeline.entries.map((entry) => [entry.startFrame, entry.endFrame]),
  [[0, 89], [90, 179], [180, 299], [300, 389], [390, 449]]);
assert.deepEqual(timeline.entries.map((entry) => entry.shot.params?.phase),
  ["spin", "mesh", "ratio", "lift", "overview"]);

const runtime = createStudioRuntime();
registerEducationalTemplate(runtime);
registerEducationalTemplate(runtime);

function sample(frame: number) {
  const { entry, localFrame } = locateTimelineFrame(timeline, frame);
  const { shot, durationInFrames, shotIndex } = entry;
  const state = gearState(String(shot.params?.phase), localFrame, durationInFrames);
  const svg = renderToStaticMarkup(<StudioShotRenderer {...{
    runtime, production, shot, frame: localFrame, durationInFrames, shotIndex,
    shotCount: timeline.entries.length, fps: timeline.fps,
  }}/>);
  return { state, svg };
}

const recorded = Array.from({ length: 450 }, (_, frame) => sample(frame));
const stateAt = (frame: number) => recorded[frame].state;

function partIndex(svg: string, name: string) {
  const index = svg.indexOf(`data-part="${name}"`);
  assert(index >= 0, `missing part ${name}`);
  return index;
}

// --- Fixed mechanical constants -------------------------------------------------
assert.equal(TOTAL_FRAMES, 450);
assert.equal(GEAR_PHASES.reduce((sum, phase) => sum + phase.frames, 0), 450);
assert.equal(MODULE, 13);
assert.equal(BLUE_PITCH_RADIUS, 78);
assert.equal(ORANGE_PITCH_RADIUS, 234);
assert.equal(BLUE_PITCH_RADIUS + ORANGE_PITCH_RADIUS, CENTER_DISTANCE);
assert.equal(CENTER_DISTANCE, 312);
assert.ok(Math.abs((2 * Math.PI * BLUE_PITCH_RADIUS) / BLUE_TEETH - Math.PI * MODULE) < 1e-12);
assert.ok(Math.abs((2 * Math.PI * ORANGE_PITCH_RADIUS) / ORANGE_TEETH - Math.PI * MODULE) < 1e-12);
assert.equal(ORANGE.x - BLUE.x, CENTER_DISTANCE);
assert.equal(ORANGE.y, BLUE.y);
assert.equal(BLUE_TEETH * 3, ORANGE_TEETH);

// --- Per-frame invariants -------------------------------------------------------
let maxCaptionY = 0, minCaptionY = 2000, maxGeometryY = 0, minClearance = Infinity;
const metById = new Map<string, { first: GearState; last: GearState }>();

for (let frame = 0; frame < 450; frame++) {
  const { state: s, svg } = recorded[frame];
  assert(!/NaN|Infinity|undefined/.test(svg), `invalid SVG value at ${frame}`);
  assert(svg.includes('<rect width="1080" height="1920" fill="#AFD2DF"'), `missing workbench at ${frame}`);
  assert(!svg.includes("<script") && !svg.includes("foreignObject"));
  assert(svg.includes(`data-angle="${s.driverDeg.toFixed(4)}"`), `driver angle missing at ${frame}`);
  const mid = s.phase;
  const current = metById.get(mid);
  if (current) current.last = s; else metById.set(mid, { first: s, last: s });

  // Driver and driven remain phase-locked at the tooth level.
  const lockPhase = (-s.driverDeg * DEG * BLUE_TEETH + (Math.PI - s.drivenDeg * DEG) * ORANGE_TEETH
    - Math.PI) / (2 * Math.PI);
  assert(Math.abs(Math.sin(2 * Math.PI * lockPhase)) < 1e-9, `phase lock broken at ${frame}`);
  assert(Math.abs(s.drivenDeg - lockedRotation(s.driverDeg, 12, 36, 0)) < 1e-9);

  if (s.phase === "spin") {
    assert.equal(s.drivenVisible, false);
    assert.equal(partIndex(svg, "gear-blue") >= 0, true);
    assert(!svg.includes('data-part="gear-orange"'));
  }
  if (s.phase === "mesh") {
    assert.equal(s.drivenVisible, true);
    if (s.frame < 34) assert(s.orangeDx > 0, `orange should approach at mesh frame ${s.frame}`);
    else assert.equal(s.orangeDx, 0, `orange should seat at mesh frame ${s.frame}`);
    assert(partIndex(svg, "gear-orange") < partIndex(svg, "gear-blue"));
  }
  if (s.phaseIndex >= 2) assert.equal(s.orangeDx, 0);
  if (s.phase === "ratio") {
    assert(partIndex(svg, "ratio-meter") > 0);
    assert(Math.abs(s.driverTurns - 3 * s.drivenTurns) < 1e-12);
    assert(Math.abs(s.drivenTurns - s.t) < 1e-12);
  } else assert(!svg.includes('data-part="ratio-meter"'));
  if (!s.liftVisible) {
    assert.equal(s.lift, 0);
    assert(!svg.includes('data-part="weight"'));
    assert(!svg.includes('data-part="rope"'));
    assert(!svg.includes('data-part="drum"'));
  } else {
    assert(partIndex(svg, "gear-orange") < partIndex(svg, "rope"));
    assert(partIndex(svg, "rope") < partIndex(svg, "drum"));
    assert(partIndex(svg, "drum") < partIndex(svg, "weight"));
    assert(partIndex(svg, "gear-blue") < partIndex(svg, "weight"));
  }
  if (!s.liftVisible) assert.equal(s.wrapping, 2.5);

  // Caption: exact text is present, width budget respected and clear of geometry.
  const captionText = svg.match(/<text[^>]*fill="white"[^>]*>([^<]+)<\/text>/)![1];
  const expectedCaption = String(timeline.entries[locateTimelineFrame(timeline, frame).entry.shotIndex].shot.caption);
  assert(expectedCaption.startsWith(captionText), `caption mismatch at ${frame}: ${captionText}`);
  assert(captionText.split(" ").length <= 4 && captionText.length * 34 < 940);
  assert(svg.includes(`translate(540 ${s.captionY + Math.max(0, 4 - s.frame) * 2})`));
  maxCaptionY = Math.max(maxCaptionY, s.captionY);
  minCaptionY = Math.min(minCaptionY, s.captionY);

  const project = projector(s.camera);
  const frontZ = GEAR_Z + GEAR_DEPTH / 2;
  const underCaption = (pt: Point) => (pt.x > 150 && pt.x < 930 ? pt.y : 0);
  const blueBottom = underCaption(project(BLUE.x, BLUE.y + BLUE_PITCH_RADIUS + ADDENDUM, frontZ));
  const orangeBottom = s.drivenVisible
    ? underCaption(project(s.orangeX, ORANGE.y + ORANGE_PITCH_RADIUS + ADDENDUM, frontZ)) : 0;
  const weightBottom = s.liftVisible
    ? underCaption(project(ORANGE.x + DRUM_RADIUS, s.weightBottom, 60)) : 0;
  const geometryBottom = Math.max(blueBottom, orangeBottom, weightBottom);
  maxGeometryY = Math.max(maxGeometryY, geometryBottom);
  assert(geometryBottom < s.captionY - 70, `caption overlaps mechanism at ${frame}: ${geometryBottom} vs ${s.captionY}`);
}

assert.deepEqual([...metById.keys()], ["spin", "mesh", "ratio", "lift", "overview"]);

// --- Phase arithmetic and continuity across cuts ---------------------------------
const phases = ["spin", "mesh", "ratio", "lift", "overview"] as const;
for (const phase of phases) {
  const met = metById.get(phase)!;
  assert.equal(met.last.driverDeg - met.first.driverDeg,
    phase === "spin" ? 540 : phase === "mesh" ? 540 : phase === "ratio" ? 1080
      : phase === "lift" ? 540 : 360);
  const expectedDriven = -(
    phase === "spin" ? 540 : phase === "mesh" ? 540 : phase === "ratio" ? 1080
      : phase === "lift" ? 540 : 360
  ) / 3;
  assert(Math.abs((met.last.drivenDeg - met.first.drivenDeg) - expectedDriven) < 1e-9);
}
const ratio = metById.get("ratio")!;
assert(Math.abs((ratio.last.driverDeg - ratio.first.driverDeg) - 3 * 360) < 1e-9);
assert(Math.abs((ratio.last.drivenDeg - ratio.first.drivenDeg) + 360) < 1e-9, "driven must turn once");
assert(Math.abs(ratio.last.drivenTurns - 1) < 1e-12);

for (const [endFrame, nextFrame] of [[89, 90], [179, 180], [299, 300], [389, 390]] as const) {
  const a = stateAt(endFrame), b = stateAt(nextFrame);
  assert(Math.abs(a.driverDeg - b.driverDeg) < 1e-9, `driver jump at ${endFrame}->${nextFrame}`);
  assert(Math.abs(a.drivenDeg - b.drivenDeg) < 1e-9, `driven jump at ${endFrame}->${nextFrame}`);
  if (endFrame >= 299) {
    assert(Math.abs(a.lift - b.lift) < 1e-9, `lift jump at ${endFrame}->${nextFrame}`);
    assert(Math.abs(a.weightTop - b.weightTop) < 1e-9);
  }
}
assert.deepEqual(stateAt(89).camera, stateAt(90).camera);
assert.deepEqual(stateAt(179).camera, stateAt(180).camera);

// --- Lift physics -----------------------------------------------------------------
const liftStart = lockedRotation(2160, 12, 36, 0);
for (let frame = 300; frame < 450; frame++) {
  const s = stateAt(frame);
  assert(s.lift >= 0 && s.lift <= DRUM_RADIUS * 300 * DEG + 1e-9);
  assert(Math.abs(s.lift - (liftStart - s.drivenDeg) * DEG * DRUM_RADIUS) < 1e-9, `rope length mismatch at ${frame}`);
  assert(Math.abs(s.weightTop - (WEIGHT_TOP0 - s.lift)) < 1e-12);
  if (frame === 390) {
    assert.equal(s.lift, stateAt(frame - 1).lift, "view cut must carry lift state");
  } else if (frame > 300) {
    assert(s.lift > stateAt(frame - 1).lift, `weight must rise at ${frame}`);
  }
  if (frame > 300) assert(s.weightBottom > s.weightTop + WEIGHT_HEIGHT - 1e-9);
  assert(s.weightTop > ORANGE.y + DRUM_RADIUS + 100, `weight must stay clear of drum at ${frame}`);
}
assert(Math.abs((stateAt(449).lift) - DRUM_RADIUS * 300 * DEG) < 1e-9);
assert.equal(stateAt(449).weightTop, stateAt(449).weightBottom - WEIGHT_HEIGHT);
assert.equal(stateAt(449).wrapping > 3.3 && stateAt(449).wrapping < 3.4, true);

// --- Tooth clearance at every meshed frame (no interpenetration) ------------------
const blueProfile = gearProfile(BLUE_TEETH);
const orangeProfile = gearProfile(ORANGE_TEETH);
type Edge = { a: Point; b: Point; minX: number; maxX: number; minY: number; maxY: number };
function edgesOf(points: readonly Point[]): Edge[] {
  return points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    return { a, b, minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x),
      minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y) };
  });
}
const cross = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
function segmentDistance(a: Point, b: Point, c: Point, d: Point) {
  const pointSeg = (p: Point, q: Point, r: Point) => {
    const dx = r.x - q.x, dy = r.y - q.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - q.x) * dx + (p.y - q.y) * dy) / len2)) : 0;
    return Math.hypot(p.x - (q.x + t * dx), p.y - (q.y + t * dy));
  };
  const o1 = cross(a, b, c), o2 = cross(a, b, d), o3 = cross(c, d, a), o4 = cross(c, d, b);
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return 0;
  return Math.min(pointSeg(a, c, d), pointSeg(b, c, d), pointSeg(c, a, b), pointSeg(d, a, b));
}
let collisionFrames = 0;
for (let frame = 124; frame < 450; frame++) {
  const s = stateAt(frame);
  const blueWorld = rotateProfile(blueProfile, s.driverDeg, BLUE.x, BLUE.y);
  const orangeWorld = rotateProfile(orangeProfile, s.drivenDeg, s.orangeX, ORANGE.y);
  const blueEdges = edgesOf(blueWorld);
  const orangeEdges = edgesOf(orangeWorld);
  let frameMin = Infinity;
  for (const e1 of blueEdges) {
    for (const e2 of orangeEdges) {
      if (e1.maxX + 14 < e2.minX || e2.maxX + 14 < e1.minX) continue;
      if (e1.maxY + 14 < e2.minY || e2.maxY + 14 < e1.minY) continue;
      const distance = segmentDistance(e1.a, e1.b, e2.a, e2.b);
      if (distance < frameMin) frameMin = distance;
      assert(distance > 1e-6, `gear interpenetration at frame ${frame} (clearance ${distance})`);
    }
  }
  assert(frameMin < Infinity, `expected nearby tooth edges at frame ${frame}`);
  minClearance = Math.min(minClearance, frameMin);
  collisionFrames++;
}
// Neither gear centre can ever lie inside the other gear.
for (let frame = 124; frame < 450; frame++) {
  const s = stateAt(frame);
  const blueWorld = rotateProfile(blueProfile, s.driverDeg, BLUE.x, BLUE.y);
  const orangeWorld = rotateProfile(orangeProfile, s.drivenDeg, s.orangeX, ORANGE.y);
  const inside = (q: Point, poly: readonly Point[]) => {
    let hits = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if ((a.y > q.y) !== (b.y > q.y) && q.x < a.x + ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y)) hits++;
    }
    return hits % 2 === 1;
  };
  assert(!inside({ x: BLUE.x, y: BLUE.y }, orangeWorld));
  assert(!inside({ x: s.orangeX, y: ORANGE.y }, blueWorld));
}
assert.equal(collisionFrames, 326);
assert(minClearance > 0.05, `tooth clearance unexpectedly small: ${minClearance}`);

// --- Direct-seek determinism ------------------------------------------------------
const order = recorded.map((_, i) => i);
let seed = 20261229;
for (let i = order.length - 1; i > 0; i--) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  const j = seed % (i + 1);
  [order[i], order[j]] = [order[j], order[i]];
}
for (const frame of order) {
  assert.deepEqual(sample(frame), recorded[frame], `seek mismatch at ${frame}`);
  assert.deepEqual(sample(frame), recorded[frame], `repeat mismatch at ${frame}`);
}

console.log(JSON.stringify({
  frames: recorded.length,
  meshedFramesChecked: collisionFrames,
  minToothClearanceWorldUnits: Number(minClearance.toFixed(4)),
  ratioAdvanceDriverDeg: ratio.last.driverDeg - ratio.first.driverDeg,
  ratioAdvanceDrivenDeg: ratio.last.drivenDeg - ratio.first.drivenDeg,
  finalLiftWorldUnits: Number(stateAt(449).lift.toFixed(4)),
  captionYRange: [minCaptionY, maxCaptionY],
  lowestMechanismY: Number(maxGeometryY.toFixed(1)),
  seekAndRepeatChecks: 2 * order.length,
  phases: [...metById.keys()],
}, null, 2));
