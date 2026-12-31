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
  ALL_PHASES, BLADE_ROWS, BYPASS_FRACTION, BYPASS_RATIO, CORE_FLOW_STOPS, FAN, FLOW_DIRECTION,
  MODULES, MODULE_ANCHORS, SHOTS, SPOOL_RATIO, THRUST_DIRECTION, TOTAL_FRAMES,
  annulusArea, bypassAnnulusAt, coreFlowRgbAt, coreFlowWarmthAt,
  coreHubAt, coreTipAt, flowPathU, flowSpeedAt, flameFlickerAt, moduleOffset,
  projectEnginePoint, spoolAngleAt, spoolForSection, turbofanState,
} from "../src/educational/turbofanMechanics";

const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

const file = resolve(__dirname, "../../../../productions/how_jet_engines_work/studio_production.json");
const production: StudioProduction = JSON.parse(readFileSync(file, "utf8"));
const timeline = buildStudioTimeline(production);
assert.equal(timeline.durationInFrames, 3600);
assert.equal(production.width, 1080);
assert.equal(production.height, 1920);
assert.equal(timeline.fps, 30);
assert.equal(production.renderer, "hybrid");
assert.equal(SHOTS.length, 11);
assert.deepEqual(timeline.entries.map((e) => e.shot.params?.phase), ALL_PHASES);
assert.deepEqual(timeline.entries.map((e) => e.durationInFrames), SHOTS.map((s) => s.frames));
assert.deepEqual(timeline.entries.map((e) => e.startFrame), SHOTS.map((s) => s.startFrame));
assert.deepEqual(timeline.entries.map((e) => e.shot.caption), [
  "What makes a jet fly?", "Inside the turbofan", "It starts with air", "Most air bypasses",
  "Compress the air", "Continuous combustion", "Turbines drive both", "Exhaust makes thrust",
  "Every part in sync", "One complete engine", "Air in. Thrust out.",
]);
assert.equal(timeline.entries[0].endFrame - timeline.entries[0].startFrame + 1, 240);
assert.equal(timeline.entries[1].startFrame, 240);
assert.equal(timeline.entries[2].startFrame, 540);
assert.equal(timeline.entries[3].startFrame, 960);
assert.equal(timeline.entries[4].startFrame, 1320);
assert.equal(timeline.entries[5].startFrame, 1740);
assert.equal(timeline.entries[6].startFrame, 2160);
assert.equal(timeline.entries[7].startFrame, 2580);
assert.equal(timeline.entries[8].startFrame, 2940);
assert.equal(timeline.entries[9].startFrame, 3300);
assert.equal(timeline.entries[10].startFrame, 3450);
assert.equal(timeline.entries[10].endFrame, 3599);

const runtime = createStudioRuntime();
registerEducationalTemplate(runtime);
registerEducationalTemplate(runtime);

type State = ReturnType<typeof turbofanState>;
const states: State[] = [];
let globalFrame = 0;
for (const shot of SHOTS) {
  for (let f = 0; f < shot.frames; f++, globalFrame++) {
    const a = turbofanState(shot.phase, f, shot.frames);
    const b = turbofanState(shot.phase, f, shot.frames);
    assert.deepEqual(a, b, `non-deterministic state ${shot.phase} ${f}`);
    for (const [name, value] of Object.entries(a)) {
      if (typeof value === "number") assert(Number.isFinite(value), `${name} not finite at ${shot.phase} ${f}`);
      if (value && typeof value === "object" && "x" in value && "y" in value) {
        assert(Number.isFinite((value as { x: number }).x), `${name}.x not finite at ${shot.phase} ${f}`);
        assert(Number.isFinite((value as { y: number }).y), `${name}.y not finite at ${shot.phase} ${f}`);
      }
    }
    for (const m of MODULES) {
      const point = projectEnginePoint(a, MODULE_ANCHORS[m.id], m.id);
      assert(Number.isFinite(point.x) && Number.isFinite(point.y), `anchor not finite at ${globalFrame}`);
    }
    states.push(a);
  }
}
assert.equal(states.length, 3600);
assert.equal(globalFrame, 3600);
assert.equal(TOTAL_FRAMES, 3600);

// --- Two-spool kinematics: N2/N1 ratio, continuous angles across cuts ---------------
assert.equal(SPOOL_RATIO, 2.5);
let prevN1 = spoolAngleAt("N1", 0);
let prevN2 = spoolAngleAt("N2", 0);
for (let i = 1; i < 3600; i++) {
  const n1 = spoolAngleAt("N1", i);
  const n2 = spoolAngleAt("N2", i);
  assert(Math.abs((n1 - prevN1) - 3.6) < 1e-9, `N1 step at ${i}`);
  assert(Math.abs((n2 - prevN2) - 9.0) < 1e-9, `N2 step at ${i}`);
  assert(Math.abs(n2 / Math.max(1e-9, n1) - SPOOL_RATIO) < 1e-9 || i === 0, `spool ratio at ${i}`);
  prevN1 = n1;
  prevN2 = n2;
}
for (let i = 1; i < 3600; i++) {
  const p = states[i - 1], s = states[i];
  const dN1 = s.n1Turns - p.n1Turns;
  const dN2 = s.n2Turns - p.n2Turns;
  assert(Math.abs(dN1 - 3.6 / 360) < 1e-9, `N1 continuity at ${i}: ${dN1}`);
  assert(Math.abs(dN2 - 9.0 / 360) < 1e-9, `N2 continuity at ${i}: ${dN2}`);
}
// Identical frame at the boundary inside one shot only; across shots turns keep advancing.

// --- Spool assignments ---------------------------------------------------------------
const bySection = (section: string) => BLADE_ROWS.filter((r) => r.section === section);
assert.equal(bySection("LPC").filter((r) => r.kind === "rotor").length, 3);
assert.equal(bySection("HPC").filter((r) => r.kind === "rotor").length, 5);
assert.equal(bySection("HPT").filter((r) => r.kind === "rotor").length, 2);
assert.equal(bySection("LPT").filter((r) => r.kind === "rotor").length, 4);
assert(spoolForSection("LPC") === "N1" && spoolForSection("LPT") === "N1");
assert(spoolForSection("HPC") === "N2" && spoolForSection("HPT") === "N2");
for (const row of BLADE_ROWS) {
  if (row.kind === "stator") {
    assert.equal(row.spool, "fixed", `${row.id} stator`);
    assert.equal(spoolAngleAt(row.spool, 1234), 0);
  } else {
    assert.equal(row.spool, spoolForSection(row.section), `${row.id} spool`);
    assert(row.hub < row.tip, `${row.id} radii`);
    assert(row.blades >= 20 && row.blades <= 42, `${row.id} blade count`);
  }
  assert(row.x >= -280 && row.x <= 420, `${row.id} x range`);
}
assert.equal(FAN.blades, 18);
assert(FAN.tip > FAN.hub && FAN.x === -352);

// --- Geometry: compressor area decreases, turbine expands, nozzle contracts ----------
const areaHPC = [-160, -124, -88, -52, -16].map((x) => annulusArea(coreHubAt(x), coreTipAt(x)));
for (let i = 1; i < areaHPC.length; i++) assert(areaHPC[i] < areaHPC[i - 1], `HPC area not shrinking at ${i}`);
assert(areaHPC[0] > 14000 && areaHPC[areaHPC.length - 1] < 4200);
const areaTurbine = [170, 232, 252, 330, 430].map((x) => annulusArea(coreHubAt(x), coreTipAt(x)));
for (let i = 1; i < areaTurbine.length; i++) assert(areaTurbine[i] > areaTurbine[i - 1], `turbine area not growing at ${i}`);
const areaNozzleExit = annulusArea(coreHubAt(520), coreTipAt(520));
assert(areaNozzleExit < areaTurbine[areaTurbine.length - 1], "nozzle must contract");
assert(areaNozzleExit > 0);
const areaInlet = annulusArea(coreHubAt(-300), coreTipAt(-300));
assert(areaInlet > areaHPC[0], "core inlet larger than HPC exit");
// Bypass annulus surrounds a smaller core everywhere or nearly; clearly high-bypass.
let minBypassGap = Infinity;
let minBypassAreaRatio = Infinity;
for (let x = -300; x <= 430; x += 5) {
  const { inner, outer } = bypassAnnulusAt(x);
  const gap = outer - inner;
  minBypassGap = Math.min(minBypassGap, gap);
  assert(outer > coreTipAt(x) + 12, `bypass inner overlaps core at ${x}`);
  if (x <= 220) {
    const bArea = annulusArea(inner, outer);
    const cArea = annulusArea(coreHubAt(x), coreTipAt(x));
    minBypassAreaRatio = Math.min(minBypassAreaRatio, bArea / cArea);
  }
}
assert(minBypassGap > 20, `bypass duct too thin: ${minBypassGap}`);
assert(minBypassAreaRatio > 1.5, `bypass not visually dominant: ${minBypassAreaRatio}`);
const bypassExitArea = annulusArea(bypassAnnulusAt(430).inner, bypassAnnulusAt(430).outer);
assert(bypassExitArea > areaNozzleExit * 1.05, "bypass exit area should exceed core exit");
assert(BYPASS_RATIO === 10);
assert(Math.abs(BYPASS_FRACTION - 10 / 11) < 1e-12 && BYPASS_FRACTION > 0.9);
assert(FAN.tip > coreTipAt(-300) * 1.5, "fan dominates core");

// --- Flow direction, acceleration and thermocolor progression -----------------------
assert.equal(FLOW_DIRECTION, 1);
assert.equal(THRUST_DIRECTION, -1);
assert.equal(flowPathU(0), 0);
assert.equal(flowPathU(1), 1);
for (let i = 1; i <= 20; i++) {
  const s0 = (i - 1) / 20, s1 = i / 20;
  assert(flowPathU(s1) > flowPathU(s0), "flow path must move rearward");
  assert(flowSpeedAt(s1) > flowSpeedAt(s0), "flow must accelerate rearward");
}
assert(flowSpeedAt(1) > flowSpeedAt(0) * 2);
let prevWarmth = -1;
let prevR = -1;
for (let x = -340; x <= 620; x += 20) {
  const w = coreFlowWarmthAt(x);
  assert(w >= prevWarmth, `core warmth not monotonic at ${x}`);
  prevWarmth = w;
  const rgb = coreFlowRgbAt(x);
  assert(rgb[0] >= prevR - 1e-9 || x > 90, `core red should warm up at ${x}`);
  if (x >= 60) prevR = rgb[0];
}
const cool = coreFlowRgbAt(-340);
assert(cool[2] > cool[0], "intake flow must be blue");
const hot = coreFlowRgbAt(470);
assert(hot[0] > 0.9 && hot[0] > hot[2], "exhaust flow must be bright warm");
assert(coreFlowWarmthAt(110) > coreFlowWarmthAt(0));
assert(CORE_FLOW_STOPS.length >= 8);
assert(coreFlowWarmthAt(620) === 1);

// --- Continuous combustion (no repeated explosions) ---------------------------------
let minFlick = Infinity, maxFlick = 0, sumFlick = 0;
for (let i = 0; i < 3600; i++) {
  const fl = flameFlickerAt(i);
  assert(fl > 0.6 && fl <= 1.05, `flame flicker at ${i}: ${fl}`);
  minFlick = Math.min(minFlick, fl);
  maxFlick = Math.max(maxFlick, fl);
  sumFlick += fl;
}
assert(maxFlick - minFlick < 0.35, "flicker must be gentle, not explosive pulses");
assert(Math.abs(sumFlick / 3600 - 0.86) < 0.02);
for (const s of states) {
  if (s.phase === "combustor") {
    assert.equal(s.flame, 1);
    assert(s.flameFlicker > 0.6);
  }
  if (s.phase === "combustor" || s.phase === "full" || s.phase === "turbine") {
    assert(s.flow > 0.99, `flow should be active in ${s.phase}`);
  }
}

// --- Exploded assembly offsets are ordered and scalar-driven ------------------------
const offs = MODULES.map((m) => moduleOffset(m.id, 1));
for (let i = 1; i < offs.length; i++) assert(offs[i] > offs[i - 1], "module order along axis");
assert(Math.abs(moduleOffset("fan", 0)) < 1e-12);
assert(Math.abs(moduleOffset("fan", 0.5) * 2 - offs[0]) < 1e-9);
const explodedStates = states.filter((s) => s.phase === "exploded");
assert(explodedStates[0].explode < 0.01);
assert(explodedStates[explodedStates.length - 1].explode === 1);
for (let i = 1; i < explodedStates.length; i++) {
  assert(explodedStates[i].explode >= explodedStates[i - 1].explode - 1e-12, "explode monotonic");
}
const reassStates = states.filter((s) => s.phase === "reassemble");
assert(reassStates[0].explode > 0.98);
assert(reassStates[reassStates.length - 1].explode === 0);
for (let i = 1; i < reassStates.length; i++) {
  assert(reassStates[i].explode <= reassStates[i - 1].explode + 1e-12, "reassemble monotonic");
  assert(reassStates[i].shellAlpha >= reassStates[i - 1].shellAlpha - 1e-12, "nacelle returns");
}
assert(states[states.length - 1].phase === "climb");
assert.equal(states[states.length - 1].aircraft.visible, true);
assert(states[states.length - 1].aircraft.gear < 0.01, "gear retracts on climb");
assert(states.filter((s) => s.phase === "full")[0].sky === 0);
assert(states.filter((s) => s.phase === "full")[0].shellMode === "transparent");

// --- Hybrid overlay SSR checks at representative + boundary frames ------------------
const critical = new Set<number>();
for (const shot of SHOTS) {
  critical.add(shot.startFrame);
  critical.add(shot.startFrame + shot.frames - 1);
  for (const r of shot.review) critical.add(shot.startFrame + r);
}
const svgAt = new Map<number, string>();
for (const global of Array.from(critical).sort((a, b) => a - b)) {
  const { entry, localFrame } = locateTimelineFrame(timeline, global);
  const svg = renderToStaticMarkup(<StudioShotRenderer {...{
    runtime, production, shot: entry.shot, frame: localFrame,
    durationInFrames: entry.durationInFrames, shotIndex: entry.shotIndex,
    shotCount: timeline.entries.length, fps: timeline.fps,
  }} />);
  svgAt.set(global, svg);
  assert(!/NaN|Infinity|undefined/.test(svg), `invalid SVG value at ${global}`);
  assert(!svg.includes("<script") && !svg.includes("foreignObject"));
  assert(svg.includes('data-part="module-strip"'), `missing module strip at ${global}`);
  const phase = String(entry.shot.params?.phase ?? "");
  const needCallout = localFrame >= 30 && phase !== "reassemble" && phase !== "climb"
    && !(phase === "exploded" && localFrame < 110);
  if (needCallout) {
    assert(svg.includes('data-part="callout"'), `missing callout at ${global}`);
  }
  const rawCaption = svg.match(/<text[^>]*fill="white"[^>]*>([^<]+)<\/text>/)?.[1];
  if (localFrame >= 20) {
    const captionText = rawCaption?.replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
    assert(captionText, `missing caption at ${global}`);
    assert(String(entry.shot.caption).startsWith(captionText), `caption mismatch at ${global}`);
    assert(captionText.split(" ").length <= 5);
  }
}
// Specific labels per section.
const explodedMid = svgAt.get(240 + 180)!;
for (const id of ["fan", "compressor", "combustor", "turbine", "nozzle"]) {
  assert(explodedMid.includes(`data-label="exploded-${id}"`), `missing exploded label ${id}`);
}
assert(svgAt.get(540 + 70)!.includes("FAN · 18 BLADES"));
assert(svgAt.get(540 + 250)!.includes("AIR IN →"));
assert(svgAt.get(960 + 200)!.includes("BYPASS AIR · ~90%"));
assert(svgAt.get(960 + 200)!.includes("CORE AIR · ~10%"));
assert(svgAt.get(1320 + 250)!.includes("ROTOR · SPINS"));
assert(svgAt.get(1320 + 250)!.includes("STATOR · FIXED"));
const combSvg = svgAt.get(1740 + 225)!;
assert(combSvg.includes("CONTINUOUS FLAME"));
assert(combSvg.includes("FUEL INJECTORS"));
assert(combSvg.includes("1,700 °C"));
assert(combSvg.includes("combustor-glow"));
const turbSvg = svgAt.get(2160 + 220)!;
assert(turbSvg.includes("HPT → N2 SHAFT"));
assert(turbSvg.includes("LPT → N1 SHAFT"));
assert(turbSvg.includes("N1 SHAFT · FAN + LPT"));
assert(turbSvg.includes("N2 SHAFT · HPC + HPT"));
assert(turbSvg.includes('data-part="shaft-panel"'));
assert(turbSvg.includes("HPT DRIVES HPC"));
assert(turbSvg.includes("LPT DRIVES FAN + LPC"));
const exhSvg = svgAt.get(2580 + 190)!;
assert(exhSvg.includes("BYPASS STREAM →"));
assert(exhSvg.includes("CORE JET →"));
assert(exhSvg.includes("FORWARD THRUST ←"));
assert(exhSvg.includes("nozzle-glow"));
const fullSvg = svgAt.get(2940 + 350)!;
assert(fullSvg.includes("FAN · LPT · N1"));
assert(fullSvg.includes("HPC · HPT · N2"));
assert(svgAt.get(3300 + 140)!.includes("ALL MODULES CONNECTED"));
const finalSvg = svgAt.get(3599)!;
assert(finalSvg.includes(">Air in. Thrust out.</text>"), "final caption must be complete");
assert(finalSvg.includes("FINAL") === false);
// Module strip active state (compressor shot highlights compressor only).
const compSvg = svgAt.get(1320 + 250)!;
assert(compSvg.includes('data-module="compressor" data-active="true"'));
assert(compSvg.includes('data-module="fan" data-active="false"'));
// Captions stay above caption band; callouts never hit NaN.
for (const [, svg] of svgAt) {
  assert(svg.split('data-part="callout"').length <= 6, "too many callouts in a frame");
}

console.log("educational-turbofan-engine.test.tsx: all checks passed");
