// Deterministic 450-frame timeline for the Cartoon 3D elevator cutaway demo.
import {
  cameraTrack,
  clamp,
  easeBetween,
  hash01,
  lerp,
  smooth,
  TAU,
  type CameraKey,
  type Transform,
} from "../../studio/cartoon/math";
import type {ClipPlane, ContactShadow, Particle, Pose} from "../../studio/cartoon/scene";
import {RIG, TOTAL_FRAMES, FPS} from "./elevatorRig";
import {riderIds, walkerIds} from "./elevatorModel";

export type ElevatorKinematics = {
  frame: number;
  time: number;
  travel: number;
  cabinDisplacement: number;
  counterweightDisplacement: number;
  cabinY: number;
  counterweightY: number;
  ropeTravel: number;
  sheaveAngle: number;
  ropeCabinLength: number;
  ropeCounterweightLength: number;
};

export const TRAVEL_START = 10.15;
export const TRAVEL_END = 12.85;
export const SWEEP_START = 3.15;
export const SWEEP_END = 5.25;
export const CLIP_ON = 3.1;
export const CLIP_OFF_DISTANCE = -3.0;

export function kinematics(frame: number): ElevatorKinematics {
  if (!Number.isInteger(frame) || frame < 0 || frame >= TOTAL_FRAMES) {
    throw new Error(`Elevator frame outside 0..${TOTAL_FRAMES - 1}: ${frame}`);
  }
  const time = frame / FPS;
  const travel = easeBetween(time, TRAVEL_START, TRAVEL_END);
  const displacement = RIG.cabin.travel * travel;
  const cabinY = RIG.cabin.startY + displacement;
  const counterweightY = RIG.counterweight.startY - displacement;
  const sheaveAngle = -displacement / RIG.sheave.radius;
  const ropeCabinLength = RIG.sheave.y - (cabinY + RIG.cabin.attachmentY);
  const ropeCounterweightLength = RIG.sheave.y - (counterweightY + RIG.counterweight.attachmentY);
  return {
    frame,
    time,
    travel,
    cabinDisplacement: displacement,
    counterweightDisplacement: -displacement,
    cabinY,
    counterweightY,
    ropeTravel: displacement,
    sheaveAngle,
    ropeCabinLength,
    ropeCounterweightLength,
  };
}

export const CAMERA_KEYS: readonly CameraKey[] = [
  {frame: 0, eye: [0.05, 1.95, 11.4], target: [-0.35, 1.65, 1.6], fov: 0.76},
  {frame: 70, eye: [-0.05, 1.9, 10.8], target: [-0.45, 1.6, 1.6], fov: 0.76},
  {frame: 96, eye: [0.15, 2.5, 11.8], target: [-0.3, 2.1, 1.0], fov: 0.76},
  {frame: 132, eye: [1.3, 4.8, 17.6], target: [0.0, 4.7, 0.0], fov: 0.78},
  {frame: 160, eye: [1.25, 4.8, 17.6], target: [0.0, 4.7, 0.0], fov: 0.78},
  {frame: 180, eye: [2.1, 11.6, 11.0], target: [0.45, 12.9, -0.2], fov: 0.78},
  {frame: 212, eye: [2.6, 13.15, 6.8], target: [0.55, 13.35, -0.25], fov: 0.78},
  {frame: 246, eye: [2.2, 10.2, 10.6], target: [0.2, 10.4, 0.0], fov: 0.78},
  {frame: 274, eye: [1.8, 6.6, 15.6], target: [0.1, 5.8, 0.0], fov: 0.78},
  {frame: 300, eye: [1.5, 5.8, 19.4], target: [0.0, 5.55, 0.0], fov: 0.78},
  {frame: 360, eye: [1.2, 5.9, 19.8], target: [0.0, 5.6, 0.0], fov: 0.78},
  {frame: 389, eye: [1.15, 5.95, 20.0], target: [0.0, 5.62, 0.0], fov: 0.78},
  {frame: 390, eye: [1.15, 7.35, 26.4], target: [0.0, 7.2, 0.0], fov: 0.78},
  {frame: 449, eye: [0.8, 7.55, 27.0], target: [0.0, 7.4, 0.0], fov: 0.78},
];

const WALK_START = 0.15;
const WALK_END = 2.15;
const TURN_END = 2.5;
const PRESS_START = 2.4;
const PRESS_END = 2.8;
const PRESS_FACING = -2.45;

function clipAt(time: number): ClipPlane {
  if (time < CLIP_ON) {
    return {enabled: false, normal: [1, 0, 0], distance: 2.9};
  }
  const p = easeBetween(time, SWEEP_START, SWEEP_END);
  return {enabled: true, normal: [1, 0, 0], distance: lerp(2.9, CLIP_OFF_DISTANCE, p)};
}

function particlesAt(time: number, kin: ElevatorKinematics, sweepP: number): Particle[] {
  const particles: Particle[] = [];
  // Cutaway wipe sparks along the moving section plane.
  if (time >= SWEEP_START && time <= SWEEP_END + 0.15) {
    const d = clipAt(time).distance;
    const strength = Math.sin(Math.PI * clamp(sweepP, 0, 1));
    if (strength > 0.02) {
      for (let i = 0; i < 52; i++) {
        const h1 = hash01(i * 1.73 + 2.1);
        const h2 = hash01(i * 3.17 + 5.4);
        const h3 = hash01(i * 5.31 + 8.7);
        particles.push({
          position: [d + (h2 - 0.5) * 0.16, -0.1 + h1 * 15.0, 1.66 + h3 * 0.28],
          size: (0.06 + h3 * 0.09) * (0.55 + 0.45 * strength),
          color: i % 2 === 0 ? [0.55, 0.9, 1.0] : [1.0, 0.8, 0.4],
        });
      }
    }
  }
  // Moving energy particles around the sheave and along the rising cabin.
  if (time > TRAVEL_START - 0.1 && time < TRAVEL_END + 0.15) {
    const env = Math.sin(Math.PI * kin.travel);
    if (env > 0.03) {
      for (let i = 0; i < 18; i++) {
        const a = kin.sheaveAngle + (i / 18) * TAU + i * 0.31;
        const r = 0.98 + 0.06 * hash01(i * 2.2);
        particles.push({
          position: [Math.cos(a) * r, RIG.sheave.y + Math.sin(a) * r, 0.26],
          size: (0.05 + 0.035 * hash01(i * 4.1)) * (0.4 + 0.6 * env),
          color: i % 3 === 0 ? [0.6, 0.92, 1.0] : [1.0, 0.78, 0.36],
        });
      }
      for (let i = 0; i < 12; i++) {
        const phase = (time * 0.55 + hash01(i * 2.7 + 1.2)) % 1;
        particles.push({
          position: [
            -0.95 + (hash01(i * 4.3 + 3.3) - 0.5) * 1.5,
            kin.cabinY - 0.9 + phase * 3.2,
            0.9,
          ],
          size: (0.045 + 0.03 * hash01(i * 6.1)) * env * (1 - phase * 0.55),
          color: [0.5, 0.88, 1.0],
        });
      }
    }
  }
  // Warm conclusion sparkles rising along the whole completed system.
  if (time > 12.75) {
    const env = smooth(clamp((time - 12.75) / 0.9, 0, 1)) * (1 - smooth(clamp((time - 14.85) / 0.15, 0, 1)));
    for (let i = 0; i < 30; i++) {
      const twinkle = 0.5 + 0.5 * Math.sin(time * 4.2 + i * 1.7);
      const rise = (time * 0.55 + hash01(i * 3.7 + 1.9)) % 1;
      particles.push({
        position: [
          (hash01(i * 5.1 + 0.4) - 0.5) * 4.0,
          0.9 + rise * 12.6,
          0.65 + hash01(i * 8.3) * 0.55,
        ],
        size: (0.05 + 0.075 * twinkle) * env * (1 - 0.35 * rise),
        color: i % 3 === 0 ? [0.62, 0.92, 1.0] : [1.0, 0.8, 0.42],
      });
    }
  }
  return particles.filter((p) => p.size > 0.012);
}

export function elevatorPose(frame: number): Pose {
  const kin = kinematics(frame);
  const t = kin.time;
  const camera = cameraTrack(frame, CAMERA_KEYS);
  const transforms: Record<string, Transform> = {};
  const visible: Record<string, boolean> = {};

  // Traction sheave: rotation tied to rope travel (theta = -s / R).
  transforms.sheave = {rotation: [0, 0, kin.sheaveAngle]};

  // Cabin rises while the counterweight descends the exact same distance.
  transforms.cabin = {position: [RIG.cabin.x, kin.cabinY, 0]};
  transforms.counterweight = {position: [RIG.counterweight.x, kin.counterweightY, 0]};

  // Rope segments stretch from the sheave tangent points to the car/counterweight.
  const ropeTop = RIG.sheave.y;
  for (const [node, x, len, z] of [
    ["ropeCabinA", -RIG.sheave.radius, kin.ropeCabinLength, -RIG.ropeZ],
    ["ropeCabinB", -RIG.sheave.radius, kin.ropeCabinLength, RIG.ropeZ],
    ["ropeCwA", RIG.sheave.radius, kin.ropeCounterweightLength, -RIG.ropeZ],
    ["ropeCwB", RIG.sheave.radius, kin.ropeCounterweightLength, RIG.ropeZ],
  ] as const) {
    transforms[node] = {
      position: [x, ropeTop - len / 2, z],
      scale: [1, len, 1],
    };
  }

  // Lobby character: walks to the door, turns and presses the call button.
  const walkP = clamp((t - WALK_START) / (WALK_END - WALK_START), 0, 1);
  const walkEase = smooth(walkP);
  const walkerX = lerp(RIG.person.startX, RIG.person.endX, walkEase);
  const walkAmp = Math.sin(Math.PI * walkP);
  const phase = (t - WALK_START) * TAU * 1.5;
  const swing = Math.sin(phase) * walkAmp;
  const bob = Math.abs(Math.sin(phase)) * 0.035 * walkAmp;
  const turnP = smooth(clamp((t - WALK_END) / (TURN_END - WALK_END), 0, 1));
  const facing = lerp(-Math.PI / 2, PRESS_FACING, turnP);
  const pressP = smooth(clamp((t - PRESS_START) / (PRESS_END - PRESS_START), 0, 1));
  const walkerVisible = t < 3.0;

  transforms.walker = {position: [walkerX, bob, RIG.person.lobbyZ], rotation: [0, facing, 0]};
  transforms.walkerLegL = {rotation: [swing * 0.55, 0, 0]};
  transforms.walkerLegR = {rotation: [-swing * 0.55, 0, 0]};
  transforms.walkerArmL = {rotation: [-swing * 0.45, 0, -0.14]};
  transforms.walkerArmR = {
    rotation: [
      lerp(swing * 0.45, -1.45, pressP),
      0,
      lerp(0.14, 0.06, pressP),
    ],
  };
  transforms.walkerHead = {rotation: [0, Math.sin(t * 1.1) * 0.08 * (1 - walkAmp), 0]};

  // Passenger inside the cabin after the doors close behind the cutaway.
  const riderVisible = t >= 3.0;
  const idleSway = Math.sin(t * 1.4) * 0.02;
  const lookUp = kin.travel * -0.12;
  transforms.riderTorso = {rotation: [0, 0, idleSway]};
  transforms.riderHead = {
    rotation: [lookUp, Math.sin(t * 0.78) * 0.24 * (1 - 0.55 * kin.travel), 0],
  };
  transforms.riderArmL = {rotation: [Math.sin(t * 1.2) * 0.06, 0, -0.14]};
  transforms.riderArmR = {rotation: [-Math.sin(t * 1.2) * 0.06, 0, 0.14]};

  for (const id of walkerIds) visible[id] = walkerVisible;
  for (const id of riderIds) visible[id] = riderVisible;
  visible.indicatorAmber = t < 2.68;
  visible.indicatorGreen = t >= 2.68;
  visible.lobbyMat = t < CLIP_ON;

  const contactShadows: ContactShadow[] =
    walkerVisible && walkP > 0.02
      ? [{position: [walkerX, 0, RIG.person.lobbyZ], radius: 0.55, strength: 0.55}]
      : [];

  const sweepP = easeBetween(t, SWEEP_START, SWEEP_END);
  return {
    camera,
    transforms,
    visible,
    clip: clipAt(t),
    contactShadows,
    particles: particlesAt(t, kin, sweepP),
  };
}
