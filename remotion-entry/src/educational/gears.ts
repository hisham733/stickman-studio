import type { Point } from "./contact";
import type { Camera } from "./state";

// Mechanical constants. The tooth profile is a compact machined approximation of
// the Opus cog outline: same pitch radius (module x teeth / 2) and parent/child
// phase lock, with controlled tooth depth and backlash so every sampled frame
// clears its mating gear.
export const MODULE = 13;
export const BLUE_TEETH = 12;
export const ORANGE_TEETH = 36;
export const ADDENDUM = MODULE * 0.42;
export const DEDENDUM = MODULE * 0.50;
export const TIP_HALF = 0.14;
export const FLANK_END = 0.29;

export const DEG = Math.PI / 180;
export const BLUE = { x: -180, y: -20, teeth: BLUE_TEETH } as const;
export const ORANGE = { x: 132, y: -20, teeth: ORANGE_TEETH } as const;
export const CENTER_DISTANCE = (MODULE * (BLUE_TEETH + ORANGE_TEETH)) / 2;
export const BLUE_PITCH_RADIUS = (MODULE * BLUE_TEETH) / 2;
export const ORANGE_PITCH_RADIUS = (MODULE * ORANGE_TEETH) / 2;
export const GEAR_DEPTH = 28;
export const GEAR_Z = 0;
export const DRUM_RADIUS = 38;
export const DRUM_DEPTH = 26;
export const DRUM_Z = GEAR_Z + GEAR_DEPTH / 2 + DRUM_DEPTH / 2 + 2;
export const BENCH_Y = 432;
export const ORANGE_TRAVEL = 430;
export const WEIGHT_WIDTH = 84;
export const WEIGHT_HEIGHT = 76;
export const WEIGHT_TOP0 = 352;

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export type GearPhaseSpec = Readonly<{
  phase: "spin" | "mesh" | "ratio" | "lift" | "overview";
  frames: number;
  driverStart: number;
  driverEnd: number;
}>;

export const GEAR_PHASES: readonly GearPhaseSpec[] = [
  { phase: "spin", frames: 90, driverStart: 0, driverEnd: 540 },
  { phase: "mesh", frames: 90, driverStart: 540, driverEnd: 1080 },
  { phase: "ratio", frames: 120, driverStart: 1080, driverEnd: 2160 },
  { phase: "lift", frames: 90, driverStart: 2160, driverEnd: 2700 },
  { phase: "overview", frames: 60, driverStart: 2700, driverEnd: 3060 },
];

export const TOTAL_FRAMES = GEAR_PHASES.reduce((sum, shot) => sum + shot.frames, 0);

export const HERO_CAMERA: Camera = {
  yaw: 0.18, pitch: 0.12, targetX: BLUE.x - 19, targetY: 12, zoom: 2.85,
};
export const DUO_CAMERA: Camera = {
  yaw: 0.19, pitch: 0.16, targetX: 54, targetY: -10, zoom: 1.42,
};
export const LIFT_CAMERA: Camera = {
  yaw: 0.24, pitch: 0.17, targetX: 80, targetY: 70, zoom: 1.15,
};
export const OVERVIEW_CAMERA: Camera = {
  yaw: 0.58, pitch: 0.30, targetX: 54, targetY: 45, zoom: 1.26,
};

function mixCamera(a: Camera, b: Camera, t: number): Camera {
  return {
    yaw: mix(a.yaw, b.yaw, t),
    pitch: mix(a.pitch, b.pitch, t),
    targetX: mix(a.targetX ?? 0, b.targetX ?? 0, t),
    targetY: mix(a.targetY, b.targetY, t),
    zoom: mix(a.zoom, b.zoom, t),
  };
}

// Adapted from the imported Opus Gears phase-lock: for a child whose centre lies
// along `lineAngle` from its parent, a parent tooth centred on the line of
// centres meets a child tooth gap centred on the same line.
export function lockedRotation(
  parentDeg: number, parentTeeth: number, childTeeth: number, lineAngle = 0,
): number {
  const parent = parentDeg * DEG;
  const q = ((lineAngle - parent) * parentTeeth) / (Math.PI * 2);
  const child = lineAngle + Math.PI - ((0.5 - q) * Math.PI * 2) / childTeeth;
  return child / DEG;
}

export function toothOffset(t: number, module = MODULE): number {
  const a = Math.abs(t);
  if (a <= TIP_HALF) return module * 0.42;
  if (a >= FLANK_END) return -module * 0.50;
  const u = (a - TIP_HALF) / (FLANK_END - TIP_HALF);
  const s = u * u * (3 - 2 * u);
  return module * 0.42 * (1 - s) - module * 0.50 * s;
}

// Tooth-phase samples per tooth (in tooth periods). Flat tip, two flank steps
// per side and a flat root gap keep the SVG compact while preserving clearance.
export const TOOTH_SAMPLES = [-0.5, -0.36, -0.29, -0.215, -0.14, 0, 0.14, 0.215, 0.29, 0.36] as const;

const profiles = new Map<number, readonly Point[]>();

export function gearProfile(teeth: number, module = MODULE): readonly Point[] {
  const key = teeth * 1000 + module;
  const cached = profiles.get(key);
  if (cached) return cached;
  const pitchRadius = (module * teeth) / 2;
  const step = (Math.PI * 2) / teeth;
  const points: Point[] = [];
  for (let k = 0; k < teeth; k++) {
    for (const t of TOOTH_SAMPLES) {
      const theta = (k + t) * step;
      const radius = pitchRadius + toothOffset(t, module);
      points.push({ x: radius * Math.cos(theta), y: radius * Math.sin(theta) });
    }
  }
  profiles.set(key, points);
  return points;
}

export function rotateProfile(points: readonly Point[], rotationDeg: number, cx = 0, cy = 0): Point[] {
  const a = rotationDeg * DEG;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return points.map(({ x, y }) => ({ x: cx + x * c - y * s, y: cy + x * s + y * c }));
}

const LIFT_START_ORANGE = lockedRotation(2160, BLUE_TEETH, ORANGE_TEETH, 0);

export function gearState(phase: string, frame: number, duration: number) {
  const index = GEAR_PHASES.findIndex((entry) => entry.phase === phase);
  if (index < 0) throw new Error(`Unknown gear phase: ${phase}`);
  const spec = GEAR_PHASES[index];
  if (duration !== spec.frames) {
    throw new Error(`Gear phase ${phase} expects ${spec.frames} frames, got ${duration}`);
  }
  const localFrame = Math.min(Math.max(frame, 0), duration - 1);
  const t = localFrame / Math.max(1, duration - 1);
  const driverDeg = mix(spec.driverStart, spec.driverEnd, t);
  const drivenDeg = lockedRotation(driverDeg, BLUE_TEETH, ORANGE_TEETH, 0);

  const meshSlide = index === 1 ? smooth(clamp(localFrame / 34)) : index >= 2 ? 1 : 0;
  const orangeX = ORANGE.x + ORANGE_TRAVEL * (1 - meshSlide);

  let camera: Camera;
  if (index === 0) camera = HERO_CAMERA;
  else if (index === 1) camera = mixCamera(HERO_CAMERA, DUO_CAMERA, smooth(clamp(localFrame / 38)));
  else if (index === 2) camera = DUO_CAMERA;
  else if (index === 3) camera = LIFT_CAMERA;
  else camera = OVERVIEW_CAMERA;

  const liftAngleDeg = index >= 3 ? LIFT_START_ORANGE - drivenDeg : 0;
  const lift = liftAngleDeg * DEG * DRUM_RADIUS;
  const weightTop = WEIGHT_TOP0 - lift;
  const wrapping = 2.5 + liftAngleDeg / 360;

  return {
    phase: spec.phase,
    phaseIndex: index,
    frame: localFrame,
    duration,
    t,
    driverDeg,
    drivenDeg,
    orangeX,
    orangeDx: orangeX - ORANGE.x,
    meshSlide,
    camera,
    drivenVisible: index >= 1,
    liftVisible: index >= 3,
    liftAngleDeg,
    lift,
    wrapping,
    weightTop,
    weightBottom: weightTop + WEIGHT_HEIGHT,
    driverTurns: index === 2 ? 3 * t : index > 2 ? 3 : 0,
    drivenTurns: index === 2 ? t : index > 2 ? 1 : 0,
    captionY: index <= 1 ? 1450 : index === 2 ? 1470 : 1490,
  };
}

export type GearState = ReturnType<typeof gearState>;
