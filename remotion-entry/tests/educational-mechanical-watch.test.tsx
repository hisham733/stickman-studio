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
  ALL_PHASES, B, BARREL_STEP_DEG, BARREL_TEETH, C, CENTER_PINION_TEETH, CENTER_WHEEL_TEETH,
  CROWN_TEETH, CROWN_WHEEL, E, ESCAPE_PINION_TEETH, ESCAPE_STEP_DEG, ESCAPE_TEETH, F,
  FOURTH_PINION_TEETH, FOURTH_WHEEL_TEETH, RATCHET_TEETH, SHOTS, T, THIRD_PINION_TEETH,
  THIRD_WHEEL_TEETH, TOTAL_FRAMES, TRAIN_RATIO, WATCH_MODULE, watchState,
} from "../src/educational/watchMechanics";

const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

const file = resolve(__dirname, "../../../../productions/mechanical_watch/studio_production.json");
const production: StudioProduction = JSON.parse(readFileSync(file, "utf8"));
const timeline = buildStudioTimeline(production);
assert.equal(timeline.durationInFrames, 900);
assert.deepEqual(timeline.entries.map((e) => e.startFrame), [0, 90, 210, 360, 510, 660, 780]);
assert.deepEqual(timeline.entries.map((e) => e.endFrame), [89, 209, 359, 509, 659, 779, 899]);
assert.deepEqual(timeline.entries.map((e) => e.shot.params?.phase), ALL_PHASES);
assert.deepEqual(timeline.entries.map((e) => e.shot.caption), [
  "What's inside?", "Store energy", "Release energy", "Transfer motion",
  "Control the speed", "Move the hands", "Precision in motion",
]);

const runtime = createStudioRuntime();
registerEducationalTemplate(runtime);
registerEducationalTemplate(runtime);

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const near = (a: number, b: number) => assert(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
near(dist(B, C), (WATCH_MODULE * (BARREL_TEETH + CENTER_PINION_TEETH)) / 2);
near(dist(C, T), (WATCH_MODULE * (CENTER_WHEEL_TEETH + THIRD_PINION_TEETH)) / 2);
near(dist(T, F), (WATCH_MODULE * (THIRD_WHEEL_TEETH + FOURTH_PINION_TEETH)) / 2);
near(dist(F, E), (WATCH_MODULE * (FOURTH_WHEEL_TEETH + ESCAPE_PINION_TEETH)) / 2);
near(dist(CROWN_WHEEL, B), (4 * (CROWN_TEETH + RATCHET_TEETH)) / 2);
assert(Math.abs(TRAIN_RATIO - 56.25) < 1e-12);
assert(Math.abs(ESCAPE_STEP_DEG - 24) < 1e-12);
assert(Math.abs(BARREL_STEP_DEG - 24 / 56.25) < 1e-12);
assert.equal(TOTAL_FRAMES, SHOTS.reduce((sum, s) => sum + s.frames, 0));
assert.equal(ESCAPE_TEETH, 15);

// --- Every one of the 900 frames: deterministic state + SVG checks -----------------
type State = ReturnType<typeof watchState>;
const states: State[] = [];
const svgAt = new Map<number, string>();
const criticalFrames = new Set([
  0, 45, 68, 89, 96, 130, 170, 209, 216, 270, 300, 320, 359, 366, 412, 460, 509,
  510, 518, 537, 570, 620, 659, 664, 696, 700, 744, 779, 782, 815, 845, 870, 885, 899,
]);
let globalFrame = 0;
for (const shot of SHOTS) {
  for (let f = 0; f < shot.frames; f++, globalFrame++) {
    const a = watchState(shot.phase, f, shot.frames);
    const b = watchState(shot.phase, f, shot.frames);
    assert.deepEqual(a, b, `non-deterministic state ${shot.phase} ${f}`);
    assert(a.explode >= 0 && a.explode <= 1);
    assert(a.tension >= 0 && a.tension <= 1);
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
    const rawCaption = svg.match(/<text[^>]*fill="white"[^>]*>([^<]+)<\/text>/)?.[1];
    const captionText = rawCaption?.replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
    assert(captionText, `missing caption at ${globalFrame}`);
    assert(String(entry.shot.caption).startsWith(captionText), `caption mismatch at ${globalFrame}`);
    assert(captionText.split(" ").length <= 4 && captionText.length * 34 < 940);
    assert(svg.includes(`translate(540 ${a.captionY + Math.max(0, 4 - f) * 2})`), `caption y at ${globalFrame}`);
    for (const part of ["case", "case-ring", "baseplate", "barrel-gear", "mainspring", "center-wheel",
      "third-wheel", "fourth-wheel", "escape-wheel", "pallet-fork", "balance-wheel", "hairspring"]) {
      assert(svg.includes(`data-part="${part}"`), `missing ${part} at ${globalFrame}`);
    }
  }
}
assert.equal(states.length, 900);
assert.equal(globalFrame, 900);

// --- Continuity across shot cuts ----------------------------------------------------
const cutFrames = [89, 209, 359, 509, 659, 779];
for (const cut of cutFrames) {
  const a = states[cut], b = states[cut + 1];
  assert(Math.abs(a.barrelDeg - b.barrelDeg) < 1e-9, `barrel jump at ${cut}`);
  assert(Math.abs(a.tension - b.tension) < 1e-12, `tension jump at ${cut}`);
  assert(Math.abs(a.crownDeg - b.crownDeg) < 1e-9, `crown jump at ${cut}`);
  assert(Math.abs(a.ratchetDeg - b.ratchetDeg) < 1e-9, `ratchet jump at ${cut}`);
}
assert.equal(states[0].simulatedSeconds, 4);
assert.equal(states[899].simulatedSeconds, 3600);
assert.equal(states[0].digitalTime, "10:08:00");
assert.equal(states[899].digitalTime, "11:07:56");

// --- Driven gear directions and phase lock ------------------------------------------
for (let i = 0; i < 900; i++) {
  const s = states[i];
  if (i > 0) {
    const p = states[i - 1];
    const dBarrel = s.barrelDeg - p.barrelDeg;
    if (Math.abs(dBarrel) > 1e-12 && SHOTS.find((sh) => sh.phase === s.phase)!.phase !== "store") {
      const dCenter = s.centerDeg - p.centerDeg;
      const dThird = s.thirdDeg - p.thirdDeg;
      const dFourth = s.fourthDeg - p.fourthDeg;
      const dEscape = s.escapeDeg - p.escapeDeg;
      assert(dBarrel * dCenter < 0 && dCenter * dThird < 0 && dThird * dFourth < 0 && dFourth * dEscape < 0,
        `rotation direction mismatch at ${i}`);
      const step = Math.abs(dBarrel);
      const tol = (delta: number, expected: number) => Math.abs(Math.abs(delta) / step - expected) < 1e-7;
      assert(tol(dCenter, 3), `center ratio at ${i}`);
      assert(tol(dThird, 7.5), `third ratio at ${i}`);
      assert(tol(dFourth, 18.75), `fourth ratio at ${i}`);
      if (s.phase !== "control") assert(tol(dEscape, 56.25), `escape ratio at ${i}`);
    }
  }
}

// --- Winding -----------------------------------------------------------------------
const storeFrames = states.slice(90, 210);
assert(storeFrames.every((s) => Math.abs(s.barrelDeg - 10) < 1e-12), "barrel must be held while winding");
assert(storeFrames[0].tension === 0.3 && storeFrames[119].tension === 1);
assert(storeFrames[0].crownDeg === 0 && Math.abs(storeFrames[119].crownDeg - 720) < 1e-12);
for (let i = 1; i < 120; i++) {
  assert(storeFrames[i].crownDeg >= storeFrames[i - 1].crownDeg);
  assert(storeFrames[i].ratchetDeg <= storeFrames[i - 1].ratchetDeg + 1e-9);
}
const ratchetDelta = storeFrames[119].ratchetDeg - storeFrames[0].ratchetDeg;
assert(Math.abs(ratchetDelta + 720 * CROWN_TEETH / RATCHET_TEETH) < 1e-9);
assert(svgAt.get(170)!.includes('data-part="winding-arcs"'));
assert(svgAt.get(170)!.includes(`data-tension="${states[170].tension.toFixed(4)}"`));
assert(svgAt.get(209)!.includes('data-tension="1.0000"'));

// --- Release (continuous) -----------------------------------------------------------
const releaseFrames = states.slice(210, 360);
assert(releaseFrames.every((s, i) => i === 0 || s.barrelDeg > releaseFrames[i - 1].barrelDeg));
assert(releaseFrames.every((s, i) => i === 0 || s.tension < releaseFrames[i - 1].tension));
assert.equal(releaseFrames[0].barrelDeg, 10);
assert.equal(releaseFrames[149].barrelDeg, 55);
assert(Math.abs(releaseFrames[0].tension - 1) < 1e-12);
assert(Math.abs(releaseFrames[149].tension - 0.74) < 1e-12);
assert(Math.abs(releaseFrames[0].escapeDeg - states[209].escapeDeg) < 1e-9);
assert(svgAt.get(300)!.includes('data-part="energy-flow"'));
assert(svgAt.get(300)!.includes('data-part="mainspring"'));

// --- Escapement: eight releases, one tooth per half-oscillation --------------------
const ctrl = states.slice(510, 660);
const startBarrel = ctrl[0].barrelDeg, startEscape = ctrl[0].escapeDeg;
let releaseFramesCount = 0;
for (let b = 0; b < 8; b++) {
  const base = b * 18;
  for (let k = 0; k < 18; k++) {
    const s = ctrl[base + k];
    const local = k;
    if (local >= 5 && local < 12) {
      assert.equal(s.escapement, "release", `beat ${b} local ${local} should release`);
      releaseFramesCount++;
    } else {
      assert.equal(s.escapement, "locked", `beat ${b} local ${local} should lock`);
    }
  }
  const a = ctrl[base], z = ctrl[base + 17];
  assert(Math.abs((z.escapeDeg - a.escapeDeg) - ESCAPE_STEP_DEG) < 1e-8, `beat ${b} escape step`);
  assert(Math.abs((z.barrelDeg - a.barrelDeg) - BARREL_STEP_DEG) < 1e-10, `beat ${b} barrel step`);
  // locked frames do not move
  assert(Math.abs(ctrl[base + 3].escapeDeg - ctrl[base].escapeDeg) < 1e-12);
  assert(Math.abs(ctrl[base + 15].escapeDeg - ctrl[base + 12].escapeDeg) < 1e-12);
}
assert.equal(releaseFramesCount, 56);
assert(Math.abs(ctrl[149].barrelDeg - (startBarrel + 8 * BARREL_STEP_DEG)) < 1e-10);
assert(Math.abs((ctrl[149].escapeDeg - startEscape) - 8 * ESCAPE_STEP_DEG) < 1e-8);
assert(Math.abs(ctrl[149].barrelDeg - states[660].barrelDeg) < 1e-11);
const balanceAngles = ctrl.map((s) => s.balanceDeg);
assert(Math.abs(Math.max(...balanceAngles) - 122) < 1e-9);
assert(Math.abs(Math.min(...balanceAngles) + 122) < 1e-9);
const forkBanks = new Set(ctrl.map((s) => Math.sign(s.forkDeg)));
assert.deepEqual([...forkBanks].sort(), [-1, 1]);
assert(svgAt.get(510)!.includes('data-state="locked"'));
assert(svgAt.get(518)!.includes('data-state="release"'));
assert(svgAt.get(518)!.includes('data-part="pallet-fork"'));
assert(svgAt.get(518)!.includes('data-part="impulse-jewel"'));

// --- Hands: exact 60:1 seconds:minute and 12:1 minute:hour -------------------------
for (let i = 1; i < 900; i++) {
  const ds = ((states[i].secondDeg - states[i - 1].secondDeg + 540) % 360) - 180;
  const dm = ((states[i].minuteDeg - states[i - 1].minuteDeg + 540) % 360) - 180;
  const dh = ((states[i].hourDeg - states[i - 1].hourDeg + 540) % 360) - 180;
  assert(Math.abs(ds - 24) < 1e-8, `second step ${i}: ${ds}`);
  assert(Math.abs(dm - 0.4) < 1e-8, `minute step ${i}: ${dm}`);
  assert(Math.abs(dh - 1 / 30) < 1e-8, `hour step ${i}: ${dh}`);
  assert(Math.abs(ds / dm - 60) < 1e-10, `60:1 at ${i}`);
  assert(Math.abs(dm / dh - 12) < 1e-10, `12:1 at ${i}`);
}
assert(svgAt.get(700)!.includes('data-part="hands"'));
assert(svgAt.get(700)!.includes('data-part="second-hand"'));
assert(svgAt.get(700)!.includes('data-part="minute-hand"'));
assert(svgAt.get(700)!.includes('data-part="hour-hand"'));
assert(svgAt.get(700)!.includes('data-part="chapter-ring"'));

// --- Open / close and hand visibility ----------------------------------------------
assert.equal(states[0].lidLift, 0);
assert.equal(states[0].handsOpacity, 1);
assert.equal(states[0].topOpacity, 1);
assert(states[89].lidLift > 0.99 && states[89].topOpacity < 0.001);
assert(svgAt.get(0)!.includes('data-part="dial-crystal"'));
assert(svgAt.get(0)!.includes('data-part="crystal"') === false);
assert(!svgAt.get(130)!.includes('data-part="dial-crystal"'));
assert(!svgAt.get(130)!.includes('data-part="hands"'));
assert.equal(states[700].topOpacity, 0);
assert(states[700].handsOpacity > 0.99);
assert(svgAt.get(899)!.includes('data-part="dial-crystal"'));
assert(Math.abs(states[899].lidLift) < 1e-12);
assert.equal(states[899].topOpacity, 1);
assert.equal(states[899].handsOpacity, 1);
near(states[899].explode, 0.07);

// --- Clearance of every meshing tooth pair at every frame ---------------------------
const prof = (teeth: number, module: number) => gearProfile(teeth, module);
const P_BARREL = prof(BARREL_TEETH, 5), P_CENTER_PINION = prof(CENTER_PINION_TEETH, 5);
const P_CENTER_WHEEL = prof(CENTER_WHEEL_TEETH, 5), P_THIRD_PINION = prof(THIRD_PINION_TEETH, 5);
const P_THIRD_WHEEL = prof(THIRD_WHEEL_TEETH, 5), P_FOURTH_PINION = prof(FOURTH_PINION_TEETH, 5);
const P_FOURTH_WHEEL = prof(FOURTH_WHEEL_TEETH, 5), P_ESCAPE_PINION = prof(ESCAPE_PINION_TEETH, 5);
const P_CROWN = prof(CROWN_TEETH, 4), P_RATCHET = prof(RATCHET_TEETH, 4);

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
  for (const q of A) { aMinX = Math.min(aMinX, q.x); aMaxX = Math.max(aMaxX, q.x); aMinY = Math.min(aMinY, q.y); aMaxY = Math.max(aMaxY, q.y); }
  for (let i = 0; i < Bp.length; i++) {
    const c = Bp[i], d = Bp[(i + 1) % Bp.length];
    if (Math.max(c.x, d.x) < aMinX || Math.min(c.x, d.x) > aMaxX || Math.max(c.y, d.y) < aMinY || Math.min(c.y, d.y) > aMaxY) continue;
    for (let j = 0; j < A.length; j++) {
      const a = A[j], b = A[(j + 1) % A.length];
      if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.min(a.x, b.x) > Math.max(c.x, d.x)
        || Math.max(a.y, b.y) < Math.min(c.y, d.y) || Math.min(a.y, b.y) > Math.max(c.y, d.y)) continue;
      if (segmentsCross(a, b, c, d)) return true;
    }
  }
  return A.some((q) => inside(Bp, q)) || Bp.some((q) => inside(A, q));
}
const pairs = [
  { a: P_BARREL, b: P_CENTER_PINION, ca: B, cb: C, ta: BARREL_TEETH, tb: CENTER_PINION_TEETH, name: "barrel-center pinion" },
  { a: P_CENTER_WHEEL, b: P_THIRD_PINION, ca: C, cb: T, ta: CENTER_WHEEL_TEETH, tb: THIRD_PINION_TEETH, name: "center wheel-third pinion" },
  { a: P_THIRD_WHEEL, b: P_FOURTH_PINION, ca: T, cb: F, ta: THIRD_WHEEL_TEETH, tb: FOURTH_PINION_TEETH, name: "third wheel-fourth pinion" },
  { a: P_FOURTH_WHEEL, b: P_ESCAPE_PINION, ca: F, cb: E, ta: FOURTH_WHEEL_TEETH, tb: ESCAPE_PINION_TEETH, name: "fourth wheel-escape pinion" },
  { a: P_CROWN, b: P_RATCHET, ca: CROWN_WHEEL, cb: B, ta: CROWN_TEETH, tb: RATCHET_TEETH, name: "crown-ratchet" },
] as const;
const angleOf = (s: State, name: string, side: "a" | "b") => {
  switch (name) {
    case "barrel-center pinion": return side === "a" ? s.barrelDeg : s.centerDeg;
    case "center wheel-third pinion": return side === "a" ? s.centerDeg : s.thirdDeg;
    case "third wheel-fourth pinion": return side === "a" ? s.thirdDeg : s.fourthDeg;
    case "fourth wheel-escape pinion": return side === "a" ? s.fourthDeg : s.escapeDeg;
    default: return side === "a" ? s.crownDeg : s.ratchetDeg;
  }
};
for (const pair of pairs) {
  for (let i = 0; i < 900; i++) {
    const s = states[i];
    const A = rotateProfile(pair.a, angleOf(s, pair.name, "a"), pair.ca.x, pair.ca.y);
    const Bp = rotateProfile(pair.b, angleOf(s, pair.name, "b"), pair.cb.x, pair.cb.y);
    assert(!overlaps(A, Bp), `${pair.name} teeth intersect at frame ${i}`);
  }
}
