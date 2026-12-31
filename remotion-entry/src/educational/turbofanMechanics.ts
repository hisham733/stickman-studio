// Simplified two-spool high-bypass turbofan kinematics and shot timeline.
// Engine-local coordinates: +x is downstream (rearward), +y is down, +z is
// toward the camera. N1 is the low-pressure spool (fan + LPC + LPT), N2 is the
// high-pressure spool (HPC + HPT). Both spools turn in the same direction; N2
// turns SPOOL_RATIO times faster than N1. All motion is derived deterministically
// from the absolute frame so every one of the 3,600 frames has one state.

import type { Point } from "./contact";
import type { Camera } from "./state";

export const TOTAL_FRAMES = 3600;
export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const SPOOL_RATIO = 2.5;
export const N1_DEG_PER_SEC = 108;
export const N2_DEG_PER_SEC = N1_DEG_PER_SEC * SPOOL_RATIO;
export const BYPASS_RATIO = 10;
export const BYPASS_FRACTION = BYPASS_RATIO / (1 + BYPASS_RATIO);
export const FLOW_DIRECTION = 1; // core/bypass air moves toward +x (rearward)
export const THRUST_DIRECTION = -1; // forward thrust opposes the exhaust (toward -x)
export const COMBUSTOR_TEMP_C = 1700;
export const FAN = { x: -352, hub: 54, tip: 190, blades: 18, chord: 58, twistDeg: 34 } as const;

export const DEG = Math.PI / 180;
export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const mod = (v: number, m: number) => ((v % m) + m) % m;

// ---------------------------------------------------------------------------
// Geometry profiles along the engine axis (x). Radii are in engine-local units.
// ---------------------------------------------------------------------------
export type ProfilePoint = { x: number; r: number };

const NACELLE_OUTER: readonly ProfilePoint[] = [
  { x: -470, r: 204 },
  { x: -445, r: 226 },
  { x: -360, r: 236 },
  { x: -200, r: 234 },
  { x: 0, r: 226 },
  { x: 160, r: 212 },
  { x: 300, r: 198 },
  { x: 430, r: 186 },
];
const NACELLE_INNER: readonly ProfilePoint[] = [
  { x: -470, r: 194 },
  { x: -445, r: 196 },
  { x: -360, r: 196 },
  { x: -200, r: 188 },
  { x: 0, r: 176 },
  { x: 160, r: 168 },
  { x: 300, r: 162 },
  { x: 430, r: 160 },
];
const CORE_COWL: readonly ProfilePoint[] = [
  { x: -300, r: 124 },
  { x: -180, r: 121 },
  { x: -40, r: 118 },
  { x: 40, r: 117 },
  { x: 160, r: 124 },
  { x: 280, r: 134 },
  { x: 360, r: 136 },
  { x: 430, r: 132 },
  { x: 450, r: 124 },
];
const CORE_HUB: readonly ProfilePoint[] = [
  { x: -300, r: 52 },
  { x: -184, r: 68 },
  { x: -170, r: 68 },
  { x: -4, r: 78 },
  { x: 20, r: 60 },
  { x: 160, r: 64 },
  { x: 170, r: 66 },
  { x: 232, r: 74 },
  { x: 252, r: 74 },
  { x: 430, r: 78 },
  { x: 520, r: 26 },
  { x: 560, r: 6 },
];
const CORE_TIP: readonly ProfilePoint[] = [
  { x: -300, r: 114 },
  { x: -184, r: 100 },
  { x: -170, r: 98 },
  { x: -4, r: 84 },
  { x: 20, r: 98 },
  { x: 160, r: 98 },
  { x: 170, r: 98 },
  { x: 232, r: 108 },
  { x: 252, r: 114 },
  { x: 430, r: 122 },
  { x: 520, r: 86 },
  { x: 560, r: 24 },
];

function interpProfile(profile: readonly ProfilePoint[], x: number): number {
  if (x <= profile[0].x) return profile[0].r;
  const last = profile[profile.length - 1];
  if (x >= last.x) return last.r;
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1];
    const b = profile[i];
    if (x <= b.x) {
      const u = (x - a.x) / Math.max(1e-9, b.x - a.x);
      return a.r + (b.r - a.r) * u;
    }
  }
  return last.r;
}

export const nacelleOuterAt = (x: number) => interpProfile(NACELLE_OUTER, x);
export const nacelleInnerAt = (x: number) => interpProfile(NACELLE_INNER, x);
export const coreCowlOuterAt = (x: number) => interpProfile(CORE_COWL, x);
export const coreHubAt = (x: number) => interpProfile(CORE_HUB, x);
export const coreTipAt = (x: number) => interpProfile(CORE_TIP, x);
export function coreAnnulusAt(x: number): { hub: number; tip: number } {
  return { hub: coreHubAt(x), tip: coreTipAt(x) };
}
export function bypassAnnulusAt(x: number): { inner: number; outer: number } {
  return { inner: coreCowlOuterAt(x), outer: nacelleInnerAt(x) };
}
export function annulusArea(hub: number, tip: number): number {
  return Math.PI * (tip * tip - hub * hub);
}

// ---------------------------------------------------------------------------
// Blade rows. Rotors follow their spool; stators are fixed to the casing.
// ---------------------------------------------------------------------------
export type BladeSection = "LPC" | "HPC" | "HPT" | "LPT";
export type SpoolId = "N1" | "N2" | "fixed";
export type BladeRow = {
  id: string;
  section: BladeSection;
  kind: "rotor" | "stator";
  x: number;
  hub: number;
  tip: number;
  blades: number;
  chord: number;
  twistDeg: number;
  spool: SpoolId;
};

function makeRow(
  id: string, section: BladeSection, kind: "rotor" | "stator", x: number,
  blades: number, chord: number, twistDeg: number, spool: SpoolId,
): BladeRow {
  const a = coreAnnulusAt(x);
  return { id, section, kind, x, hub: a.hub, tip: a.tip, blades, chord, twistDeg, spool };
}

function buildBladeRows(): BladeRow[] {
  const rows: BladeRow[] = [];
  const lpcR = [0, 2, 2];
  [-272, -238, -204].forEach((x, i) => rows.push(makeRow(`lpc-r${i + 1}`, "LPC", "rotor", x, 24 + lpcR[i], 13, 32, "N1")));
  [-254, -220, -186].forEach((x, i) => rows.push(makeRow(`lpc-s${i + 1}`, "LPC", "stator", x, 26 + lpcR[i], 11, 26, "fixed")));
  const hpcRBlades = [28, 26, 24, 24, 22];
  const hpcSBlades = [30, 28, 26, 24];
  [-160, -124, -88, -52, -16].forEach((x, i) => rows.push(makeRow(`hpc-r${i + 1}`, "HPC", "rotor", x, hpcRBlades[i], 10, 30, "N2")));
  [-142, -106, -70, -34].forEach((x, i) => rows.push(makeRow(`hpc-s${i + 1}`, "HPC", "stator", x, hpcSBlades[i], 9, 24, "fixed")));
  [171, 209].forEach((x, i) => rows.push(makeRow(`hpt-n${i + 1}`, "HPT", "stator", x, 38 - i * 2, 14, 26, "fixed")));
  [188, 226].forEach((x, i) => rows.push(makeRow(`hpt-r${i + 1}`, "HPT", "rotor", x, 42 - i * 2, 14, 34, "N2")));
  [258, 304, 350, 396].forEach((x, i) => rows.push(makeRow(`lpt-n${i + 1}`, "LPT", "stator", x, 32 - i * 2, 13, 26, "fixed")));
  [278, 324, 370, 416].forEach((x, i) => rows.push(makeRow(`lpt-r${i + 1}`, "LPT", "rotor", x, 34 - i * 2, 13, 32, "N1")));
  return rows.sort((a, b) => a.x - b.x || a.id.localeCompare(b.id));
}
export const BLADE_ROWS: readonly BladeRow[] = buildBladeRows();

export function spoolForSection(section: BladeSection): SpoolId {
  if (section === "LPC" || section === "LPT") return "N1";
  return "N2";
}

export function spoolAngleAt(spool: SpoolId, absFrame: number): number {
  if (spool === "N1") return absFrame * (N1_DEG_PER_SEC / FPS);
  if (spool === "N2") return absFrame * (N2_DEG_PER_SEC / FPS);
  return 0;
}

// ---------------------------------------------------------------------------
// Flow colouring / acceleration and continuous combustion flicker.
// ---------------------------------------------------------------------------
export const CORE_FLOW_STOPS: readonly { x: number; color: string }[] = [
  { x: -340, color: "#57C4FF" },
  { x: -200, color: "#4FC8FF" },
  { x: -120, color: "#42D6E8" },
  { x: -40, color: "#6BE0B4" },
  { x: 10, color: "#C6E56A" },
  { x: 60, color: "#FFD24A" },
  { x: 110, color: "#FF9A3C" },
  { x: 200, color: "#FFC069" },
  { x: 340, color: "#FFD58A" },
  { x: 470, color: "#FFE9A8" },
  { x: 620, color: "#FFF6D8" },
];

function hexRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255,
  ];
}

export function coreFlowRgbAt(x: number): [number, number, number] {
  const stops = CORE_FLOW_STOPS;
  if (x <= stops[0].x) return hexRgb(stops[0].color);
  for (let i = 1; i < stops.length; i++) {
    if (x <= stops[i].x) {
      const u = (x - stops[i - 1].x) / (stops[i].x - stops[i - 1].x);
      const a = hexRgb(stops[i - 1].color);
      const b = hexRgb(stops[i].color);
      return [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)];
    }
  }
  return hexRgb(stops[stops.length - 1].color);
}

export const BYPASS_RGB: [number, number, number] = [0.27, 0.72, 1.0];
export const BYPASS_EXIT_RGB: [number, number, number] = [0.68, 0.90, 1.0];

// Normalised core-flow warmth, 0 (cold intake) -> 1 (bright exhaust).
export function coreFlowWarmthAt(x: number): number {
  if (x <= CORE_FLOW_STOPS[0].x) return 0;
  for (let i = 1; i < CORE_FLOW_STOPS.length; i++) {
    if (x <= CORE_FLOW_STOPS[i].x) {
      const u = (x - CORE_FLOW_STOPS[i - 1].x) / (CORE_FLOW_STOPS[i].x - CORE_FLOW_STOPS[i - 1].x);
      return (i - 1 + u) / (CORE_FLOW_STOPS.length - 1);
    }
  }
  return 1;
}

// Particles move along normalised path coordinate s in [0,1]. The mapping to
// path fraction x accelerates rearward: derivative grows from 0.6 to 1.4.
export function flowPathU(s: number): number {
  const c = clamp(s);
  return 0.6 * c + 0.4 * c * c;
}
export function flowSpeedAt(s: number): number {
  return 0.6 + 0.8 * clamp(s);
}

// Continuous combustion: smooth deterministic flicker that never drops to zero.
export function flameFlickerAt(absFrame: number): number {
  return 0.86 + 0.08 * Math.sin(absFrame * 0.85) + 0.06 * Math.sin(absFrame * 0.31 + 1.3);
}

// ---------------------------------------------------------------------------
// Modules, exploded-view offsets and aircraft transforms.
// ---------------------------------------------------------------------------
export type ModuleId = "fan" | "compressor" | "combustor" | "turbine" | "nozzle";
export const MODULES: readonly { id: ModuleId; label: string; color: string }[] = [
  { id: "fan", label: "FAN", color: "#63C8FF" },
  { id: "compressor", label: "COMPRESSOR", color: "#8CE3C8" },
  { id: "combustor", label: "COMBUSTOR", color: "#FFAD4D" },
  { id: "turbine", label: "TURBINE", color: "#FFD37A" },
  { id: "nozzle", label: "NOZZLE", color: "#FFE9B0" },
];
export const MODULE_ANCHORS: Record<ModuleId, V3> = {
  fan: { x: -352, y: -70, z: 70 },
  compressor: { x: -92, y: -45, z: 78 },
  combustor: { x: 92, y: 24, z: 86 },
  turbine: { x: 330, y: -8, z: 88 },
  nozzle: { x: 486, y: 6, z: 40 },
};
export function moduleOffset(module: ModuleId, explode: number): number {
  const base: Record<ModuleId, number> = {
    fan: -190, compressor: -55, combustor: 55, turbine: 155, nozzle: 245,
  };
  return base[module] * clamp(explode);
}

export type V3 = { x: number; y: number; z: number };
export type AircraftState = {
  visible: boolean;
  x: number;
  y: number;
  z: number;
  scale: number;
  pitchDeg: number;
  gear: number;
  runwayOffset: number;
  climb: number;
  cloudShift: number;
  sky: number;
  cloudSea: number;
};
export type MountPoint = { x: number; y: number; z: number; scale: number };
export const AIRCRAFT_ENGINE_MOUNT: MountPoint = { x: 38, y: 46, z: 150, scale: 0.17 };
export const AIRCRAFT_ENGINE_MOUNT_FAR: MountPoint = { x: 30, y: 46, z: -150, scale: 0.17 };

export function rotateZ(p: V3, deg: number): V3 {
  const a = deg * DEG;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c, z: p.z };
}
export function rotateX(p: V3, deg: number): V3 {
  const a = deg * DEG;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: p.x, y: p.y * c - p.z * s, z: p.y * s + p.z * c };
}

export function aircraftWorldPoint(ac: AircraftState, p: V3): V3 {
  const scaled = { x: p.x * ac.scale, y: p.y * ac.scale, z: p.z * ac.scale };
  const r = rotateZ(scaled, -ac.pitchDeg);
  return { x: r.x + ac.x, y: r.y + ac.y, z: r.z + ac.z };
}
export function mountedEngineWorldPoint(ac: AircraftState, mount: MountPoint, p: V3): V3 {
  return aircraftWorldPoint(ac, {
    x: p.x * mount.scale + mount.x,
    y: p.y * mount.scale + mount.y,
    z: p.z * mount.scale + mount.z,
  });
}

export function focusCamera(
  fx: number, fy: number, fz: number, yaw: number, pitch: number, zoom: number,
): Camera {
  const targetX = fx - (fz + 90) * Math.tan(yaw);
  const targetY = fy + ((fz + 90) * Math.tan(pitch)) / Math.cos(yaw);
  return { yaw, pitch, targetX, targetY, zoom };
}

export function projectLocal(camera: Camera, x: number, y: number, z: number): Point {
  const s = Math.sin(camera.yaw), c = Math.cos(camera.yaw);
  const up = Math.sin(camera.pitch), flat = Math.cos(camera.pitch);
  const targetX = camera.targetX ?? 0;
  const dx = x - targetX;
  const depth = dx * s + (z + 90) * c;
  const dy = y - camera.targetY;
  const scale = camera.zoom / (1 - (depth * flat - dy * up) / 3600);
  return {
    x: 540 + (dx * c - (z + 90) * s) * scale,
    y: 878 + (dy * flat + depth * up) * scale,
  };
}
export function projectWorld(camera: Camera, p: V3): Point {
  return projectLocal(camera, p.x, p.y, p.z);
}

// ---------------------------------------------------------------------------
// Shot table (11 shots covering exactly 120 s / 3,600 frames).
// ---------------------------------------------------------------------------
export type TurbofanPhase =
  | "runway" | "exploded" | "fan" | "bypass" | "compressor" | "combustor"
  | "turbine" | "exhaust" | "full" | "reassemble" | "climb";

export type ShotSpec = {
  phase: TurbofanPhase;
  frames: number;
  startFrame: number;
  tag: string;
  caption: string;
  subtitle: string;
  captionY: number;
  active: readonly number[];
  review: readonly number[];
};

const SHOT_SEED: readonly Omit<ShotSpec, "startFrame">[] = [
  {
    phase: "runway", frames: 240, tag: "RUNWAY · TAKEOFF RUN",
    caption: "What makes a jet fly?", subtitle: "HIGH-BYPASS TURBOFAN",
    captionY: 1650, active: [0.45, 0.45, 0.45, 0.45, 0.45], review: [25, 110, 190, 228],
  },
  {
    phase: "exploded", frames: 300, tag: "EXPLODED VIEW",
    caption: "Inside the turbofan", subtitle: "FAN · COMPRESSOR · COMBUSTOR · TURBINE · NOZZLE",
    captionY: 1660, active: [0, 0, 0, 0, 0], review: [70, 180, 288],
  },
  {
    phase: "fan", frames: 420, tag: "SECTION 1 · FAN",
    caption: "It starts with air", subtitle: "N1 SPOOL TURNS THE FAN",
    captionY: 1600, active: [1, 0.25, 0.15, 0.15, 0.15], review: [70, 250, 405],
  },
  {
    phase: "bypass", frames: 360, tag: "BYPASS & CORE",
    caption: "Most air bypasses", subtitle: "HIGH-BYPASS RATIO ≈ 10 : 1",
    captionY: 1600, active: [1, 0.45, 0.2, 0.2, 0.45], review: [70, 200, 335],
  },
  {
    phase: "compressor", frames: 420, tag: "SECTION 2 · COMPRESSOR",
    caption: "Compress the air", subtitle: "PRESSURE ↑ · FLOW AREA ↓ · N2 SPOOL",
    captionY: 1600, active: [0.25, 1, 0.25, 0.15, 0.1], review: [80, 250, 405],
  },
  {
    phase: "combustor", frames: 420, tag: "SECTION 3 · COMBUSTOR",
    caption: "Continuous combustion", subtitle: "FUEL + HOT AIR → HIGH-ENERGY GAS",
    captionY: 1600, active: [0.15, 0.35, 1, 0.3, 0.1], review: [65, 225, 405],
  },
  {
    phase: "turbine", frames: 420, tag: "SECTION 4 · TURBINE",
    caption: "Turbines drive both", subtitle: "N1: FAN + LPT · N2: HPC + HPT",
    captionY: 1600, active: [0.5, 0.45, 0.2, 1, 0.35], review: [65, 220, 405],
  },
  {
    phase: "exhaust", frames: 360, tag: "SECTION 5 · NOZZLE",
    caption: "Exhaust makes thrust", subtitle: "AIR PUSHED BACK → THRUST FORWARD",
    captionY: 1600, active: [0.35, 0.2, 0.35, 0.55, 1], review: [70, 190, 335],
  },
  {
    phase: "full", frames: 360, tag: "COMPLETE ENGINE",
    caption: "Every part in sync", subtitle: "ONE CONTINUOUS FLOW",
    captionY: 1600, active: [1, 1, 1, 1, 1], review: [60, 175, 290, 350],
  },
  {
    phase: "reassemble", frames: 150, tag: "REASSEMBLY",
    caption: "One complete engine", subtitle: "TWO SPOOLS · ONE FLOW",
    captionY: 1600, active: [1, 1, 1, 1, 1], review: [25, 85, 140],
  },
  {
    phase: "climb", frames: 150, tag: "TAKEOFF · CLIMB",
    caption: "Air in. Thrust out.", subtitle: "HIGH-BYPASS TURBOFAN",
    captionY: 1630, active: [1, 1, 1, 1, 1], review: [15, 75, 145],
  },
];

export const SHOTS: readonly ShotSpec[] = (() => {
  let cursor = 0;
  return SHOT_SEED.map((seed) => {
    const shot = { ...seed, startFrame: cursor };
    cursor += seed.frames;
    return shot;
  });
})();

export const PHASE_INDEX: Record<TurbofanPhase, number> = SHOTS.reduce(
  (acc, shot, index) => {
    acc[shot.phase] = index;
    return acc;
  },
  {} as Record<TurbofanPhase, number>,
);
export const ALL_PHASES: readonly TurbofanPhase[] = SHOTS.map((s) => s.phase);

export const SHELL_CUT_START_DEG = 25;
export const SHELL_CUT_END_DEG = 250; // kept sector wraps bottom + far side

export function turbofanState(phase: TurbofanPhase, frame: number, duration: number) {
  const index = PHASE_INDEX[phase];
  const shot = SHOTS[index];
  if (!shot) throw new Error(`Unknown turbofan phase: ${phase}`);
  if (duration !== shot.frames) throw new Error(`${phase} expects ${shot.frames} frames, got ${duration}`);
  const f = Math.min(Math.max(frame, 0), duration - 1);
  const t = f / Math.max(1, duration - 1);
  const e = smooth(t);
  const absoluteFrame = shot.startFrame + f;
  const timeSec = absoluteFrame / FPS;
  const n1Raw = spoolAngleAt("N1", absoluteFrame);
  const n2Raw = spoolAngleAt("N2", absoluteFrame);

  let rollDeg = -4;
  let explode = 0;
  let shellMode: "cutaway" | "transparent" | "exploded" = "cutaway";
  let shellAlpha = 1;
  let flow = 1;
  let flame = 1;
  let shaftGlow = 0;
  let thrustFlow = 0;
  let bypassBoost = 1;
  let coreBoost = 1;
  let plume = 1;
  let sky = 0;
  let cloudSea = 0;
  let cloudShift = 0;
  let tag: string = shot.tag;
  let active: number[] = shot.active.slice();
  let camera: Camera;
  const aircraft: AircraftState = {
    visible: false, x: 0, y: 0, z: 0, scale: 1, pitchDeg: 0, gear: 0,
    runwayOffset: 0, climb: 0, cloudShift: 0, sky: 0, cloudSea: 0,
  };

  switch (phase) {
    case "runway": {
      const push = smooth(clamp((f - 122) / 86));
      aircraft.visible = true;
      aircraft.gear = 1;
      aircraft.runwayOffset = 12 * f + 0.14 * f * f;
      aircraft.pitchDeg = 0;
      sky = 1;
      aircraft.sky = 1;
      cloudSea = 0;
      const fx = mix(0, AIRCRAFT_ENGINE_MOUNT.x, push);
      const fy = mix(16, AIRCRAFT_ENGINE_MOUNT.y + 2, push);
      const fz = mix(0, AIRCRAFT_ENGINE_MOUNT.z, push);
      const yaw = mix(-0.58, -0.95, push);
      const pitch = mix(0.13, 0.10, push);
      const zoom = mix(1.45, 9.0, push);
      camera = focusCamera(fx, fy, fz, yaw, pitch, zoom);
      tag = push < 0.5 ? "RUNWAY · TAKEOFF RUN" : "TURBOFAN · CLOSE-UP";
      rollDeg = 0;
      break;
    }
    case "exploded": {
      explode = smooth(clamp((f - 8) / 150));
      rollDeg = 90;
      const camE = smooth(t);
      camera = focusCamera(
        0, 95, 0,
        mix(-0.55, -0.40, camE), mix(0.18, 0.28, camE), mix(0.70, 0.80, camE),
      );
      flow = 1 - smooth(clamp(explode * 2.2));
      flame = 0.35 * (1 - explode * 0.8);
      plume = flow;
      shellAlpha = 1 - smooth(clamp((explode - 0.05) / 0.35));
      shellMode = explode > 0.08 ? "exploded" : "cutaway";
      const thresholds = [0.05, 0.25, 0.45, 0.63, 0.80];
      active = thresholds.map((th) => smooth(clamp((explode - th) / 0.10)));
      break;
    }
    case "fan": {
      rollDeg = -6;
      const turn = smooth(clamp(t / 0.72));
      const zoomE = smooth(clamp((t - 0.05) / 0.65));
      camera = focusCamera(
        mix(-120, -345, turn), mix(-8, -6, turn), 0,
        mix(0.38, -0.94, turn), mix(0.20, 0.10, turn), mix(1.02, 1.42, zoomE),
      );
      flow = smooth(clamp(f / 36));
      break;
    }
    case "bypass": {
      rollDeg = -4;
      camera = focusCamera(
        mix(-40, 10, e), 4, 0,
        mix(0.46, 0.22, e), mix(0.20, 0.17, e), mix(0.98, 1.06, e),
      );
      flow = smooth(clamp(f / 30));
      bypassBoost = 1.35;
      coreBoost = 0.95;
      break;
    }
    case "compressor": {
      rollDeg = -5;
      const travel = smooth(t);
      camera = focusCamera(
        mix(-235, -50, travel), -4, 0,
        mix(0.36, 0.12, e), mix(0.18, 0.13, e), mix(2.35, 2.80, travel),
      );
      flow = smooth(clamp(f / 30));
      break;
    }
    case "combustor": {
      rollDeg = -4;
      camera = focusCamera(
        mix(78, 98, e), 2, 0,
        mix(0.36, -0.12, e), mix(0.15, 0.12, e), mix(3.15, 3.35, e),
      );
      flow = 1;
      flame = 1;
      break;
    }
    case "turbine": {
      rollDeg = -4;
      camera = focusCamera(
        mix(250, 290, e), 2, 0,
        mix(0.36, 0.52, e), mix(0.18, 0.22, e), mix(2.10, 1.70, e),
      );
      shaftGlow = smooth(clamp((f - 24) / 55));
      break;
    }
    case "exhaust": {
      rollDeg = -3;
      camera = focusCamera(
        mix(340, 420, e), 8, 0,
        mix(-0.05, -0.44, e), mix(0.20, 0.24, e), mix(1.05, 1.28, e),
      );
      thrustFlow = smooth(clamp(f / 40));
      plume = 1.6;
      break;
    }
    case "full": {
      rollDeg = -3;
      camera = focusCamera(
        0, 4, 0,
        mix(-0.62, 0.74, e), mix(0.18, 0.26, Math.sin(t * Math.PI)), mix(0.86, 0.95, e),
      );
      shellMode = "transparent";
      shellAlpha = 0.22;
      flow = 1;
      flame = 1;
      break;
    }
    case "reassemble": {
      rollDeg = -3;
      const asm = smooth(clamp((f - 6) / 92));
      explode = 1 - asm;
      camera = focusCamera(
        mix(95, 0, asm), mix(18, 4, asm), 0,
        mix(0.42, 0.16, asm), 0.19, mix(0.74, 0.98, asm),
      );
      flow = smooth(clamp((f - 78) / 28));
      flame = 0.25 + 0.75 * smooth(clamp((f - 74) / 30));
      plume = flow;
      shellAlpha = smooth(clamp((f - 82) / 26));
      shellMode = explode > 0.04 ? "exploded" : "cutaway";
      break;
    }
    case "climb": {
      rollDeg = 0;
      aircraft.visible = true;
      aircraft.pitchDeg = mix(4, 24, smooth(clamp(t * 1.15)));
      aircraft.gear = 1 - smooth(clamp((t - 0.12) / 0.20));
      aircraft.runwayOffset = 3000 + 26 * f + 0.2 * f * f;
      aircraft.climb = t;
      aircraft.cloudShift = smooth(t);
      aircraft.y = mix(0, -80, smooth(t));
      sky = 1;
      cloudSea = 1;
      cloudShift = aircraft.cloudShift;
      aircraft.sky = 1;
      aircraft.cloudSea = 1;
      const focus = aircraftWorldPoint(aircraft, { x: 20, y: 2, z: 0 });
      camera = focusCamera(
        focus.x, focus.y, focus.z,
        mix(-0.66, -0.40, e), mix(0.13, 0.08, e), mix(1.05, 1.38, e),
      );
      active = [1, 1, 1, 1, 1];
      break;
    }
  }

  const model = { x: 0, y: 0, z: 0, scale: 1, rollDeg };
  const tagOpacity = smooth(clamp(f / 8));
  const bandOpacity = smooth(clamp(f / 10));
  const calloutOpacity = smooth(clamp((f - 8) / 16));
  return {
    phase,
    phaseIndex: index,
    frame: f,
    duration,
    t,
    absoluteFrame,
    timeSec,
    n1Deg: mod(n1Raw, 360),
    n2Deg: mod(n2Raw, 360),
    n1Turns: n1Raw / 360,
    n2Turns: n2Raw / 360,
    camera,
    explode,
    shellMode,
    shellAlpha,
    flow,
    flame,
    flameFlicker: flameFlickerAt(absoluteFrame),
    shaftGlow,
    thrustFlow,
    bypassBoost,
    coreBoost,
    plume,
    model,
    aircraft,
    sky,
    cloudSea,
    cloudShift,
    tag,
    caption: shot.caption,
    subtitle: shot.subtitle,
    captionY: shot.captionY,
    tagOpacity,
    bandOpacity,
    calloutOpacity,
    activeModules: active,
  };
}

export type TurbofanState = ReturnType<typeof turbofanState>;

// ---------------------------------------------------------------------------
// Screen projection helpers for hybrid overlays.
// ---------------------------------------------------------------------------
export function engineWorldPoint(state: TurbofanState, p: V3, moduleId?: ModuleId): V3 {
  let px = p.x;
  if (moduleId !== undefined && state.explode > 0) px += moduleOffset(moduleId, state.explode);
  const r = rotateZ({ x: px, y: p.y, z: p.z }, state.model.rollDeg);
  return {
    x: r.x * state.model.scale + state.model.x,
    y: r.y * state.model.scale + state.model.y,
    z: r.z * state.model.scale + state.model.z,
  };
}

export function projectEnginePoint(state: TurbofanState, p: V3, moduleId?: ModuleId): Point {
  return projectWorld(state.camera, engineWorldPoint(state, p, moduleId));
}
export function projectAircraftPoint(state: TurbofanState, p: V3): Point {
  return projectWorld(state.camera, aircraftWorldPoint(state.aircraft, p));
}
export function projectMountedEnginePoint(
  state: TurbofanState, p: V3, mount: MountPoint = AIRCRAFT_ENGINE_MOUNT,
): Point {
  return projectWorld(state.camera, mountedEngineWorldPoint(state.aircraft, mount, p));
}
