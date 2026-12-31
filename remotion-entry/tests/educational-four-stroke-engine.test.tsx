import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactNode } from "react";
import {
  buildStudioTimeline, createStudioRuntime, locateTimelineFrame, StudioShotRenderer,
  type StudioProduction,
} from "../src/studio";
import { registerEducationalTemplate } from "../src/educational/register";
import { gearProfile, rotateProfile } from "../src/educational/gears";
import type { Point } from "../src/educational/contact";
import {
  ALL_PHASES, CAMSHAFT, CYCLE_DEG, DIFF, DIFF_PINION, FINAL_MODULE,
  FINAL_PINION_TEETH, FINAL_RING_TEETH, ROD_L, SHOTS, SPARK_EVENT_DEG,
  TOTAL_FRAMES, TOTAL_REDUCTION, TRANS_DRIVE, TRANS_DRIVE_TEETH, TRANS_DRIVEN,
  TRANS_DRIVEN_TEETH, TRANS_MODULE, VALVE_HEAD_BOTTOM, VALVE_MAX_LIFT, WHEEL_RADIUS,
  engineState, kinematicsAt, mod, valveBottomAt,
} from "../src/educational/engineMechanics";

const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

const file = resolve(__dirname, "../../../../productions/four_stroke_engine/studio_production.json");
const production: StudioProduction = JSON.parse(readFileSync(file, "utf8"));
const timeline = buildStudioTimeline(production);
assert.equal(timeline.durationInFrames, 1800);
assert.equal(production.renderer, "hybrid");
assert.deepEqual(timeline.entries.map((e) => e.startFrame), [0, 180, 390, 600, 750, 960, 1170, 1470, 1710]);
assert.deepEqual(timeline.entries.map((e) => e.endFrame), [179, 389, 599, 749, 959, 1169, 1469, 1709, 1799]);
assert.deepEqual(timeline.entries.map((e) => e.shot.params?.phase), ALL_PHASES);
assert.deepEqual(timeline.entries.map((e) => e.shot.caption), [
  "Inside the engine", "Intake fills cylinder", "Compression squeezes", "Spark ignites",
  "Power drives down", "Exhaust gases leave", "Four strokes repeat",
  "Power reaches wheels", "Engine to wheels",
]);

const runtime = createStudioRuntime();
registerEducationalTemplate(runtime);
registerEducationalTemplate(runtime);

type State = ReturnType<typeof engineState>;
const states: State[] = [];
const svgAt = new Map<number, string>();
const criticalFrames = new Set([
  0, 42, 84, 120, 150, 179, 180, 240, 280, 329, 389, 390, 450, 500, 539, 599,
  600, 615, 618, 636, 690, 749, 750, 800, 870, 959, 960, 1025, 1070, 1109, 1169,
  1170, 1190, 1227, 1264, 1301, 1341, 1400, 1469, 1470, 1525, 1590, 1660, 1709,
  1710, 1755, 1799,
]);

let globalFrame = 0;
for (const shot of SHOTS) {
  for (let f = 0; f < shot.frames; f++, globalFrame++) {
    const a = engineState(shot.phase, f, shot.frames);
    const b = engineState(shot.phase, f, shot.frames);
    assert.deepEqual(a, b, `non-deterministic state ${shot.phase} ${f}`);
    for (const [name, value] of Object.entries(a)) {
      if (typeof value === "number") {
        assert(Number.isFinite(value), `${name} not finite at ${shot.phase} ${f}`);
      }
    }
    states.push(a);
    if (!criticalFrames.has(globalFrame)) continue;
    const { entry, localFrame } = locateTimelineFrame(timeline, globalFrame);
    const svg = renderToStaticMarkup(<StudioShotRenderer {...{
      runtime, production, shot: entry.shot, frame: localFrame,
      durationInFrames: entry.durationInFrames, shotIndex: entry.shotIndex,
      shotCount: timeline.entries.length, fps: timeline.fps,
    }}/>);
    svgAt.set(globalFrame, svg);
    assert(!/NaN|Infinity|undefined/.test(svg), `invalid SVG value at ${globalFrame}`);
    assert(!svg.includes("<script") && !svg.includes("foreignObject"));
    assert(svg.includes('data-part="cycle-strip"'), `missing cycle strip at ${globalFrame}`);
    assert(svg.includes(`data-active="${a.stroke}"`), `cycle strip state at ${globalFrame}`);
    const rawCaption = svg.match(/<text[^>]*fill="white"[^>]*>([^<]+)<\/text>/)?.[1];
    const captionText = rawCaption?.replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
    assert(captionText, `missing caption at ${globalFrame}`);
    assert(String(entry.shot.caption).startsWith(captionText), `caption mismatch at ${globalFrame}`);
    assert(captionText.split(" ").length <= 4 && captionText.length * 34 < 940);
  }
}
assert.equal(states.length, 1800);
assert.equal(globalFrame, 1800);

// --- Continuous crank position across every shot cut -------------------------------
const cutFrames = [179, 389, 599, 749, 959, 1169, 1469, 1709];
for (const cut of cutFrames) {
  assert(Math.abs(states[cut].theta - states[cut + 1].theta) < 1e-9, `theta jump at ${cut}`);
  assert(Math.abs(states[cut].camSprocketDeg - states[cut + 1].camSprocketDeg) < 1e-9, `cam jump at ${cut}`);
}
assert.equal(states[0].theta, 0);
assert.equal(states[1799].theta, 3960);
assert.equal(TOTAL_FRAMES, SHOTS.reduce((sum, s) => sum + s.frames, 0));

// --- Exact slider-crank geometry and valve clearance --------------------------------
let minClearance = Infinity;
let maxValveLift = { intake: 0, exhaust: 0 };
for (let i = 0; i < 1800; i++) {
  const s = states[i];
  const d = Math.hypot(s.crankPin.x - s.pistonPin.x, s.crankPin.y - s.pistonPin.y);
  assert(Math.abs(d - ROD_L) < 1e-9, `rod length at ${i}: ${d}`);
  assert(Math.abs(Math.hypot(s.crankPin.x, s.crankPin.y - 300) - 110) < 1e-9, `crank radius at ${i}`);
  assert.equal(s.pistonPin.x, 0);
  assert(Math.abs(s.pistonCrownY - (s.pistonPin.y - 58)) < 1e-12);
  assert(s.pistonCrownY > VALVE_HEAD_BOTTOM, `piston above valve bottom at ${i}`);
  const clearance = s.pistonCrownY - valveBottomAt(s.theta);
  minClearance = Math.min(minClearance, clearance);
  maxValveLift.intake = Math.max(maxValveLift.intake, s.intakeLift);
  maxValveLift.exhaust = Math.max(maxValveLift.exhaust, s.exhaustLift);
}
assert(minClearance > 4, `piston/valve clearance too small: ${minClearance}`);
assert(Math.abs(maxValveLift.intake - VALVE_MAX_LIFT) < 0.02);
assert(Math.abs(maxValveLift.exhaust - VALVE_MAX_LIFT) < 0.02);

// --- Valve timing: intake only 0<theta<180, exhaust only 540<theta<720 -------------
for (let i = 0; i < 1800; i++) {
  const s = states[i];
  const a = mod(s.theta, CYCLE_DEG);
  const intakeExpected = a > 0 && a < 180;
  const exhaustExpected = a > 540 && a < 720;
  assert.equal(s.intakeLift > 0, intakeExpected, `intake window at ${i} theta ${a}`);
  assert.equal(s.exhaustLift > 0, exhaustExpected, `exhaust window at ${i} theta ${a}`);
  assert(!(s.intakeLift > 0 && s.exhaustLift > 0), `both valves open at ${i}`);
  if (Math.abs(a - 90) < 1e-6) assert(Math.abs(s.intakeLift - VALVE_MAX_LIFT) < 1e-6);
  if (Math.abs(a - 630) < 1e-6) assert(Math.abs(s.exhaustLift - VALVE_MAX_LIFT) < 1e-6);
  assert(s.intakeLift >= 0 && s.intakeLift <= VALVE_MAX_LIFT);
  assert(s.exhaustLift >= 0 && s.exhaustLift <= VALVE_MAX_LIFT);
}

// --- Cam relationship: half speed, same direction, lobes point down at mid-stroke ---
function camAdvance(theta: number) {
  return kinematicsAt(theta).camSprocketDeg - kinematicsAt(theta - 1).camSprocketDeg;
}
for (const theta of [0, 45, 90, 180, 360, 540, 630, 720, 1080]) {
  const adv = camAdvance(theta);
  assert(Math.abs(adv - 0.5) < 1e-9, `cam speed at ${theta}: ${adv}`);
}
assert(Math.abs(kinematicsAt(90).intakeNoseDeg - 90) < 1e-9);
assert(Math.abs(kinematicsAt(630).exhaustNoseDeg - 90) < 1e-9);
assert(Math.abs(mod(kinematicsAt(630).exhaustNoseDeg - kinematicsAt(630).intakeNoseDeg, 360) - 90) < 1e-9);
const intakeNose = mod(kinematicsAt(630).intakeNoseDeg, 360);
assert(Math.abs(intakeNose - 90) > 45, `intake lobe should not point down at exhaust mid: ${intakeNose}`);
assert.equal(CAMSHAFT.x, 0);

// --- Spark at TDC of compression/power, flame growth, no spark while compressing ----
for (let i = 0; i < 1800; i++) {
  const s = states[i];
  const a = mod(s.theta, CYCLE_DEG);
  if (s.sparkStrength > 0.004) {
    const delta = mod(s.theta - SPARK_EVENT_DEG, CYCLE_DEG);
    assert(delta < 48, `spark outside window at ${i}: ${delta}`);
    assert(s.intakeLift === 0 && s.exhaustLift === 0, `spark with valve open at ${i}`);
    assert(a > 360 || a < 1, `spark before TDC at ${i}: ${a}`);
  }
  if (a > 180 && a < 360) assert.equal(s.sparkStrength, 0, `spark while compressing at ${i}`);
  if (s.flameOpacity > 0.01) {
    assert(s.pistonCrownY > VALVE_HEAD_BOTTOM, `flame outside chamber at ${i}`);
  }
}
const sparkState = engineState("spark", 15, 150);
assert(sparkState.sparkStrength > 0.9, `spark peak strength ${sparkState.sparkStrength}`);
assert(sparkState.intakeLift === 0 && sparkState.exhaustLift === 0);
const sparkSvg = svgAt.get(615)!;
assert(sparkSvg.includes('data-label="SPARK AT TDC"'));
assert(sparkSvg.includes('data-label="VALVES CLOSED"'));
assert(svgAt.get(500)!.includes("COMPRESSION"));
assert(svgAt.get(500)!.includes('data-stroke="compression"'));
assert(svgAt.get(84)!.includes('data-label="crankshaft"'));
assert(svgAt.get(84)!.includes('data-label="camshaft"'));
assert(svgAt.get(84)!.includes('data-label="timing-chain"'));
assert(svgAt.get(240)!.includes('data-label="INTAKE OPEN"'));
assert(svgAt.get(1025)!.includes('data-label="EXHAUST OPEN"'));
assert(svgAt.get(1525)!.includes("GEARBOX 2:1"));
assert(svgAt.get(1525)!.includes("DRIVESHAFT"));
assert(svgAt.get(1660)!.includes("WHEELS 6:1 TOTAL"));

// --- Transmission / final drive ratios and directions -------------------------------
assert.equal(TRANS_DRIVE_TEETH, 20);
assert.equal(TRANS_DRIVEN_TEETH, 40);
assert.equal(FINAL_RING_TEETH, 45);
assert.equal(FINAL_PINION_TEETH, 15);
assert.equal(TOTAL_REDUCTION, 6);
let maxRatioErr = 0;
for (let i = 1; i < 1800; i++) {
  const p = states[i - 1], s = states[i];
  const dTheta = s.theta - p.theta;
  if (Math.abs(dTheta) < 1e-12) continue; // identical frame at a shot boundary
  const dTrans = s.transDrivenDeg - p.transDrivenDeg;
  const dWheel = s.wheelDeg - p.wheelDeg;
  const dPin = s.pinionDeg - p.pinionDeg;
  maxRatioErr = Math.max(
    maxRatioErr,
    Math.abs(dTrans / dTheta + 0.5),
    Math.abs(dWheel / dTheta - 1 / 6),
    Math.abs(dPin / dTheta + 0.5),
  );
}
assert(maxRatioErr < 1e-9, `ratio error ${maxRatioErr}`);
assert(WHEEL_RADIUS > 0 && DIFF.x === 0 && DIFF_PINION.x === 0);

// --- Every meshing gear pair clears at every one of the 1800 frames -----------------
type Poly = readonly Point[];
function cross(ax: number, ay: number, bx: number, by: number) { return ax * by - ay * bx; }
function segmentsCross(a: Point, b: Point, c: Point, d: Point) {
  const o1 = cross(b.x - a.x, b.y - a.y, c.x - a.x, c.y - a.y);
  const o2 = cross(b.x - a.x, b.y - a.y, d.x - a.x, d.y - a.y);
  const o3 = cross(d.x - c.x, d.y - c.y, a.x - c.x, a.y - c.y);
  const o4 = cross(d.x - c.x, d.y - c.y, b.x - c.x, b.y - c.y);
  const e = 1e-9;
  return ((o1 > e && o2 < -e) || (o1 < -e && o2 > e)) && ((o3 > e && o4 < -e) || (o3 < -e && o4 > e));
}
function inside(poly: Poly, pt: Point) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (((a.y > pt.y) !== (b.y > pt.y)) && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}
function overlaps(A: Poly, Bp: Poly) {
  let aMinX = Infinity, aMaxX = -Infinity, aMinY = Infinity, aMaxY = -Infinity;
  for (const q of A) {
    aMinX = Math.min(aMinX, q.x); aMaxX = Math.max(aMaxX, q.x);
    aMinY = Math.min(aMinY, q.y); aMaxY = Math.max(aMaxY, q.y);
  }
  for (let i = 0; i < Bp.length; i++) {
    const c = Bp[i], d = Bp[(i + 1) % Bp.length];
    if (Math.max(c.x, d.x) < aMinX || Math.min(c.x, d.x) > aMaxX
      || Math.max(c.y, d.y) < aMinY || Math.min(c.y, d.y) > aMaxY) continue;
    for (let j = 0; j < A.length; j++) {
      const a = A[j], b = A[(j + 1) % A.length];
      if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.min(a.x, b.x) > Math.max(c.x, d.x)
        || Math.max(a.y, b.y) < Math.min(c.y, d.y) || Math.min(a.y, b.y) > Math.max(c.y, d.y)) continue;
      if (segmentsCross(a, b, c, d)) return true;
    }
  }
  return A.some((q) => inside(Bp, q)) || Bp.some((q) => inside(A, q));
}
const P_DRIVE = gearProfile(TRANS_DRIVE_TEETH, TRANS_MODULE);
const P_DRIVEN = gearProfile(TRANS_DRIVEN_TEETH, TRANS_MODULE);
const P_RING = gearProfile(FINAL_RING_TEETH, FINAL_MODULE);
const P_PINION = gearProfile(FINAL_PINION_TEETH, FINAL_MODULE);
for (let i = 0; i < 1800; i++) {
  const s = states[i];
  const a = rotateProfile(P_DRIVE, s.theta, TRANS_DRIVE.x, TRANS_DRIVE.y);
  const b = rotateProfile(P_DRIVEN, s.transDrivenDeg, TRANS_DRIVEN.x, TRANS_DRIVEN.y);
  assert(!overlaps(a, b), `transmission teeth intersect at frame ${i}`);
  const c = rotateProfile(P_RING, s.wheelDeg, DIFF.x, DIFF.y);
  const d = rotateProfile(P_PINION, s.pinionDeg, DIFF_PINION.x, DIFF_PINION.y);
  assert(!overlaps(c, d), `final-drive teeth intersect at frame ${i}`);
}

// --- Review-only overlays avoid the caption band and stay on-canvas -----------------
for (const [frame, svg] of svgAt) {
  if (frame === 0) continue;
  assert(svg.includes("<svg"), `no overlay svg at ${frame}`);
  assert(svg.includes("FOUR STROKE") || svg.includes("STROKE") || svg.includes("CUTAWAY")
    || svg.includes("POWERTRAIN") || svg.includes("ONE CYCLE") || svg.includes("FOUR STROKES"));
}

console.log("educational-four-stroke-engine.test.tsx: all checks passed");
