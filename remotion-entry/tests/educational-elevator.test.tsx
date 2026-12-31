import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactNode } from "react";
import {
  buildStudioTimeline, createStudioRuntime, locateTimelineFrame, StudioShotRenderer,
  type StudioProduction,
} from "../src/studio";
import { registerEducationalTemplate } from "../src/educational/register";
import { validateScene, resolveNodeTransforms } from "../src/studio/cartoon/scene";
import { compositeFragment, particleFragment, particleVertex } from "../src/studio/cartoon/shaders";
import {
  elevatorModel, riderIds, walkerIds,
} from "../src/educational/elevator/elevatorModel";
import {
  CLIP_OFF_DISTANCE, SWEEP_END, SWEEP_START, TRAVEL_END, TRAVEL_START,
  elevatorPose, kinematics,
} from "../src/educational/elevator/elevatorState";
import { RIG, SHOT_DURATIONS, SHOT_STARTS, TOTAL_FRAMES } from "../src/educational/elevator/elevatorRig";

const { renderToStaticMarkup } = require("react-dom/server") as {
  renderToStaticMarkup: (node: ReactNode) => string;
};

const close = (actual: number, expected: number, eps: number, message?: string) => {
  assert(Math.abs(actual - expected) <= eps, message ?? `${actual} not within ${eps} of ${expected}`);
};

const file = resolve(__dirname, "../../../../productions/elevator/studio_production.json");
const production: StudioProduction = JSON.parse(readFileSync(file, "utf8"));
const timeline = buildStudioTimeline(production);
assert.equal(timeline.durationInFrames, 450);
assert.equal(production.renderer, "hybrid");
assert.equal(production.width, 1080);
assert.equal(production.height, 1920);
assert.equal(production.fps, 30);
assert.equal(production.shots.length, 5);
assert.deepEqual(timeline.entries.map((e) => e.shot.params?.subject), Array(5).fill("elevator"));
assert.deepEqual(timeline.entries.map((e) => e.shot.params?.variant), Array(5).fill("cartoon-3d"));
assert.deepEqual(timeline.entries.map((e) => e.durationInFrames), [...SHOT_DURATIONS]);
assert.deepEqual(timeline.entries.map((e) => e.startFrame), [...SHOT_STARTS]);
for (const [i, entry] of timeline.entries.entries()) {
  assert.equal(entry.shot.params?.start, SHOT_STARTS[i]);
  for (const key of ["heading", "first", "second", "label"]) {
    assert.equal(typeof entry.shot.params?.[key], "string");
    assert(String(entry.shot.params?.[key]).trim().length > 0);
  }
}

const runtime = createStudioRuntime();
registerEducationalTemplate(runtime);
registerEducationalTemplate(runtime);

// --- Scene graph and geometry contract ----------------------------------------------
validateScene(elevatorModel);
assert(elevatorModel.objects.length > 0 && elevatorModel.objects.length <= 253);
assert(elevatorModel.objects.some((o) => o.id === "callPanel" && o.clip === true));
assert(elevatorModel.objects.some((o) => o.id === "callButton" && o.clip === true));
assert.equal(elevatorModel.lights.shadow.enabled, true);
assert.equal(elevatorModel.lights.shadow.resolution, 2048);
assert(elevatorModel.outline && elevatorModel.bloom);
assert(riderIds.length > 0 && walkerIds.length > 0);
for (const id of [...riderIds, ...walkerIds]) {
  assert(elevatorModel.objects.some((o) => o.id === id), `missing character object ${id}`);
}
assert(!riderIds.some((id) => walkerIds.includes(id)), "rider and walker object sets must be disjoint");

// Particle pipeline uses camera-facing billboards (no GL_POINTS / point-size path).
assert(particleVertex.includes("layout(location=2) in vec2 uv"));
assert(!particleVertex.includes("gl_PointSize"));
assert(particleFragment.includes("outColor=vec4(vColor*shade,0.0)"));
assert(compositeFragment.includes("texture(uColorTex,uv).a<0.999"));
const stageSource = readFileSync(resolve(__dirname, "../../../../remotion-entry/src/studio/cartoon/stage.ts"), "utf8");
assert(!stageSource.includes("gl.POINTS"));
assert(stageSource.includes("gl.drawArrays(gl.TRIANGLES"));
assert(stageSource.includes("Verified hardware ANGLE WebGL2 required"));
assert(stageSource.includes("swiftshader|llvmpipe|softpipe|software"));

// --- 450-frame deterministic timeline and elevator mechanics ------------------------
assert.equal(TOTAL_FRAMES, 450);
let previousDisplacement = -1;
let previousAngle = Infinity;
const poses = new Map<number, ReturnType<typeof elevatorPose>>();
for (let frame = 0; frame < TOTAL_FRAMES; frame++) {
  const kin = kinematics(frame);
  assert(Number.isFinite(kin.time) && Number.isFinite(kin.travel));
  assert(kin.travel >= 0 && kin.travel <= 1 + 1e-12);
  assert(Math.abs(kin.cabinDisplacement + kin.counterweightDisplacement) < 1e-12);
  assert(Math.abs(kin.cabinY - (RIG.cabin.startY + kin.cabinDisplacement)) < 1e-12);
  assert(Math.abs(kin.counterweightY - (RIG.counterweight.startY - kin.cabinDisplacement)) < 1e-12);
  assert(Math.abs(kin.ropeTravel - kin.cabinDisplacement) < 1e-12);
  assert(Math.abs(kin.sheaveAngle + kin.ropeTravel / RIG.sheave.radius) < 1e-12);
  assert(kin.ropeCabinLength > 0 && kin.ropeCounterweightLength > 0);
  assert(kin.cabinDisplacement >= previousDisplacement - 1e-12, `cabin moved down at ${frame}`);
  assert(kin.sheaveAngle <= previousAngle + 1e-12, `sheave reversed at ${frame}`);
  previousDisplacement = kin.cabinDisplacement;
  previousAngle = kin.sheaveAngle;

  const a = elevatorPose(frame);
  const b = elevatorPose(frame);
  assert.equal(JSON.stringify(a), JSON.stringify(b), `non-deterministic pose at ${frame}`);
  assert(a.camera.fov > 0.5 && a.camera.fov < 1.0);
  assert([...a.camera.eye, ...a.camera.target].every(Number.isFinite));
  if (frame === 0 || frame === 86 || frame === 110 || frame === 150 || frame === 220 ||
      frame === 300 || frame === 345 || frame === 380 || frame === 390 || frame === 449) {
    poses.set(frame, a);
  }
}
const startKin = kinematics(0);
const endKin = kinematics(TOTAL_FRAMES - 1);
const midKin = kinematics(345);
assert.equal(startKin.travel, 0);
assert.equal(startKin.cabinY, RIG.cabin.startY);
assert.equal(startKin.counterweightY, RIG.counterweight.startY);
assert.equal(endKin.travel, 1);
assert.equal(endKin.cabinY, RIG.cabin.startY + RIG.cabin.travel);
assert.equal(endKin.counterweightY, RIG.counterweight.startY - RIG.cabin.travel);
assert.equal(midKin.travel > 0 && midKin.travel < 1, true);
assert(Math.abs(endKin.sheaveAngle + RIG.cabin.travel / RIG.sheave.radius) < 1e-12);
assert.equal(kinematics(Math.round(TRAVEL_START * 30) - 2).travel, 0);
assert.equal(kinematics(Math.round(TRAVEL_END * 30) + 2).travel, 1);

// Pose transforms tie cabin, counterweight, sheave and ropes to the same kinematics.
const p0 = poses.get(0)!;
const p86 = poses.get(86)!;
const p110 = poses.get(110)!;
const p150 = poses.get(150)!;
const p300 = poses.get(300)!;
const p345 = poses.get(345)!;
const p390 = poses.get(390)!;
const p449 = poses.get(449)!;
close(p0.transforms?.sheave?.rotation?.[2] ?? 0, 0, 1e-12);
close(p300.transforms?.sheave?.rotation?.[2] ?? 0, 0, 1e-12);
assert.equal(p390.transforms?.cabin?.position?.[1], RIG.cabin.startY + RIG.cabin.travel);
assert.equal(p449.transforms?.counterweight?.position?.[1], RIG.counterweight.startY - RIG.cabin.travel);
for (const frame of [345, 390, 449]) {
  const kin = kinematics(frame);
  const pose = elevatorPose(frame);
  close(pose.transforms!.sheave!.rotation![2], kin.sheaveAngle, 1e-12);
  close(pose.transforms!.cabin!.position![1], kin.cabinY, 1e-12);
  close(pose.transforms!.counterweight!.position![1], kin.counterweightY, 1e-12);
  for (const [node, len] of [
    ["ropeCabinA", kin.ropeCabinLength],
    ["ropeCabinB", kin.ropeCabinLength],
    ["ropeCwA", kin.ropeCounterweightLength],
    ["ropeCwB", kin.ropeCounterweightLength],
  ] as const) {
    const tr = pose.transforms![node]!;
    close((tr.scale as [number, number, number])[1], len, 1e-12);
    close((tr.position as [number, number, number])[1], RIG.sheave.y - len / 2, 1e-12);
  }
}
close(
  (p345.transforms!.cabin!.position![1] as number) - RIG.cabin.startY,
  RIG.counterweight.startY - (p345.transforms!.counterweight!.position![1] as number),
  1e-12,
);

// --- Cutaway clip plane and visibility transitions -----------------------------------
assert.equal(p0.clip?.enabled, false);
assert.equal(p110.clip?.enabled, true);
assert(p110.clip!.distance > CLIP_OFF_DISTANCE && p110.clip!.distance < 2.9);
assert.equal(elevatorPose(Math.ceil(SWEEP_START * 30)).clip?.enabled, true);
close(elevatorPose(Math.round(SWEEP_END * 30) + 2).clip!.distance, CLIP_OFF_DISTANCE, 1e-9);
assert.equal(p110.visible?.lobbyMat, false);
assert.equal(p0.visible?.lobbyMat, true);
assert.equal(p86.visible?.indicatorAmber, false);
assert.equal(p86.visible?.indicatorGreen, true);
assert.equal(p0.visible?.indicatorAmber, true);
assert.equal(p0.visible?.indicatorGreen, false);
for (const id of walkerIds) {
  assert.equal(p0.visible?.[id], true, `walker visible at frame 0: ${id}`);
  assert.equal(p150.visible?.[id], false, `walker hidden at frame 150: ${id}`);
}
for (const id of riderIds) {
  assert.equal(p0.visible?.[id], false, `rider hidden at frame 0: ${id}`);
  assert.equal(p150.visible?.[id], true, `rider visible at frame 150: ${id}`);
}

// --- Lobby character walk, press and contact shadow ----------------------------------
assert.equal(p0.transforms?.walker?.position?.[0], RIG.person.startX);
close(p86.transforms!.walker!.position![0] as number, RIG.person.endX, 1e-12);
assert.equal(p0.contactShadows?.length, 0);
assert((p86.contactShadows?.length ?? 0) > 0);
assert(Math.abs((p0.transforms?.walkerArmR?.rotation?.[0] as number) ?? 0) < 1e-9);
assert((p86.transforms!.walkerArmR!.rotation![0] as number) < -1.3, "press arm must be raised");
assert.equal(p86.transforms?.walker?.position?.[2], RIG.person.lobbyZ);
const handWorld = resolveNodeTransforms(elevatorModel, p86);
assert.equal(Object.keys(handWorld).length, elevatorModel.nodes.length);

// --- Deterministic particle cues ----------------------------------------------------
assert.equal((p0.particles ?? []).length, 0);
assert((p110.particles ?? []).length > 0, "cutaway sweep particles missing");
assert((p345.particles ?? []).length > 0, "travel particles missing");
assert((p449.particles ?? []).length > 0, "summary sparkles missing");
assert((elevatorPose(420).particles ?? []).length > 0);
assert((elevatorPose(300).particles ?? []).length === 0, "travel particles must not start before travel");

// --- SSR dispatch, captions and review boundary frames ------------------------------
const criticalFrames = [0, 20, 56, 80, 89, 90, 110, 150, 180, 220, 285, 300, 360, 390, 430, 449];
for (const global of criticalFrames) {
  const { entry, localFrame } = locateTimelineFrame(timeline, global);
  const html = renderToStaticMarkup(<StudioShotRenderer {...{
    runtime, production, shot: entry.shot, frame: localFrame,
    durationInFrames: entry.durationInFrames, shotIndex: entry.shotIndex,
    shotCount: timeline.entries.length, fps: timeline.fps,
  }} />);
  assert(!/NaN|Infinity|undefined/.test(html), `invalid markup at ${global}`);
  assert(html.includes("<canvas"), `missing cartoon canvas at ${global}`);
  assert(html.includes('width="1080"') && html.includes('height="1920"'));
  assert(html.includes(entry.shot.params!.heading as string), `missing heading at ${global}`);
  assert(html.includes(entry.shot.params!.first as string), `missing caption at ${global}`);
  assert(html.includes(entry.shot.params!.second as string), `missing second caption at ${global}`);
  if (localFrame > 0 && localFrame < 8) {
    assert(html.includes("opacity:0."), `caption should fade in at shot start ${global}`);
  }
  if (global === 449) {
    assert(html.includes("opacity:1"), "final frame caption must remain fully visible");
    assert(html.includes(entry.shot.params!.heading as string));
  }
}

console.log("educational-elevator.test.tsx: all checks passed");
