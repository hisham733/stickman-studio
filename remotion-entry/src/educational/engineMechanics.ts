import type { Point } from "./contact";
import { DEG, lockedRotation } from "./gears";
import type { Camera } from "./state";

// Four-stroke engine geometry in engine-local XY coordinates (x right, y down,
// z toward the viewer). Crank angle theta is measured clockwise from TDC:
// 0-180 intake, 180-360 compression, 360-540 power, 540-720 exhaust.
export const TOTAL_FRAMES = 1800;
export const FPS = 30;
export const CYCLE_DEG = 720;
export const CRANK_R = 110;
export const ROD_L = 300;
export const CRANK = { x: 0, y: 300 } as const;
export const CAMSHAFT = { x: 0, y: -390 } as const;
export const BORE_HALF = 85;
export const PISTON_HALF = 70;
export const PISTON_CROWN_OFFSET = 58;
export const PISTON_SKIRT_OFFSET = 48;
export const HEAD_ROOF_Y = -186;
export const VALVE_SEAT_Y = -184;
export const VALVE_HEAD_BOTTOM = -179;
export const INTAKE_VALVE_X = -52;
export const EXHAUST_VALVE_X = 52;
export const INTAKE_VALVE_RX = 35;
export const EXHAUST_VALVE_RX = 32;
export const CAM_BASE_R = 26;
export const CAM_MAX_R = 44;
export const VALVE_MAX_LIFT = CAM_MAX_R - CAM_BASE_R;
export const SPARK_X = 0;
export const SPARK_TIP_Y = -184;
export const SPARK_EVENT_DEG = 366;
export const TIMING_X = 205;
export const TIMING_MODULE = 2.8;
export const CRANK_SPROCKET_TEETH = 18;
export const CAM_SPROCKET_TEETH = 36;
export const TRANS_MODULE = 4;
export const TRANS_DRIVE_TEETH = 20;
export const TRANS_DRIVEN_TEETH = 40;
export const TRANS_DRIVE = { x: 0, y: 300 } as const;
export const TRANS_DRIVEN = { x: 120, y: 300 } as const;
export const FINAL_MODULE = 2.4;
export const FINAL_RING_TEETH = 45;
export const FINAL_PINION_TEETH = 15;
export const DIFF = { x: 0, y: 800 } as const;
export const DIFF_PINION = { x: 0, y: 728 } as const;
export const WHEEL_L = { x: -184, y: 800 } as const;
export const WHEEL_R = { x: 184, y: 800 } as const;
export const WHEEL_RADIUS = 92;
export const TOTAL_REDUCTION = (TRANS_DRIVEN_TEETH / TRANS_DRIVE_TEETH)
  * (FINAL_RING_TEETH / FINAL_PINION_TEETH);
export const FLYWHEEL = CRANK;

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const mod = (v: number, m: number) => ((v % m) + m) % m;

export type EngineStroke = "intake" | "compression" | "power" | "exhaust";
export type EnginePhase = "cutaway" | "intake" | "compression" | "spark" | "power" | "exhaust"
  | "cycle" | "transfer" | "finale";

type Shot = Readonly<{
  phase: EnginePhase;
  frames: number;
  startFrame: number;
  startAngle: number;
  endAngle: number;
  yawStart: number; yawEnd: number;
  pitchStart: number; pitchEnd: number;
  zoomStart: number; zoomEnd: number;
  focusX: number;
  focusYStart: number; focusYEnd: number;
  tag: string;
  captionY: number;
}>;

export const SHOTS: readonly Shot[] = [
  { phase: "cutaway", frames: 180, startFrame: 0, startAngle: 0, endAngle: 720,
    yawStart: 0.34, yawEnd: 0.24, pitchStart: 0.20, pitchEnd: 0.24,
    zoomStart: 0.90, zoomEnd: 1.02, focusX: 0, focusYStart: 10, focusYEnd: 0,
    tag: "CUTAWAY · RUNNING", captionY: 1560 },
  { phase: "intake", frames: 210, startFrame: 180, startAngle: 720, endAngle: 900,
    yawStart: 0.24, yawEnd: 0.20, pitchStart: 0.16, pitchEnd: 0.18,
    zoomStart: 1.30, zoomEnd: 1.36, focusX: -10, focusYStart: -50, focusYEnd: -60,
    tag: "STROKE 1 OF 4 · INTAKE", captionY: 1650 },
  { phase: "compression", frames: 210, startFrame: 390, startAngle: 900, endAngle: 1080,
    yawStart: 0.20, yawEnd: 0.17, pitchStart: 0.17, pitchEnd: 0.16,
    zoomStart: 1.30, zoomEnd: 1.38, focusX: 0, focusYStart: -70, focusYEnd: -85,
    tag: "STROKE 2 OF 4 · COMPRESSION", captionY: 1650 },
  { phase: "spark", frames: 150, startFrame: 600, startAngle: 1080, endAngle: 1140,
    yawStart: 0.17, yawEnd: 0.23, pitchStart: 0.14, pitchEnd: 0.16,
    zoomStart: 1.42, zoomEnd: 1.50, focusX: 0, focusYStart: -95, focusYEnd: -105,
    tag: "STROKE 3 OF 4 · IGNITION", captionY: 1650 },
  { phase: "power", frames: 210, startFrame: 750, startAngle: 1140, endAngle: 1260,
    yawStart: 0.22, yawEnd: 0.28, pitchStart: 0.16, pitchEnd: 0.20,
    zoomStart: 1.26, zoomEnd: 1.18, focusX: 0, focusYStart: -85, focusYEnd: -20,
    tag: "STROKE 3 OF 4 · POWER", captionY: 1650 },
  { phase: "exhaust", frames: 210, startFrame: 960, startAngle: 1260, endAngle: 1440,
    yawStart: 0.24, yawEnd: 0.20, pitchStart: 0.18, pitchEnd: 0.20,
    zoomStart: 1.28, zoomEnd: 1.34, focusX: 10, focusYStart: -55, focusYEnd: -65,
    tag: "STROKE 4 OF 4 · EXHAUST", captionY: 1650 },
  { phase: "cycle", frames: 300, startFrame: 1170, startAngle: 1440, endAngle: 2880,
    yawStart: 0.20, yawEnd: 0.28, pitchStart: 0.18, pitchEnd: 0.23,
    zoomStart: 1.02, zoomEnd: 1.08, focusX: 0, focusYStart: -10, focusYEnd: -15,
    tag: "ONE CYCLE · 720° CRANK", captionY: 1560 },
  { phase: "transfer", frames: 240, startFrame: 1470, startAngle: 2880, endAngle: 3600,
    yawStart: 0.24, yawEnd: 0.16, pitchStart: 0.18, pitchEnd: 0.24,
    zoomStart: 1.00, zoomEnd: 0.775, focusX: 0, focusYStart: 10, focusYEnd: 220,
    tag: "POWERTRAIN · 6 : 1", captionY: 1720 },
  { phase: "finale", frames: 90, startFrame: 1710, startAngle: 3600, endAngle: 3960,
    yawStart: 0.16, yawEnd: 0.22, pitchStart: 0.22, pitchEnd: 0.20,
    zoomStart: 0.775, zoomEnd: 0.80, focusX: 0, focusYStart: 215, focusYEnd: 210,
    tag: "FOUR STROKES · SMOOTH DRIVE", captionY: 1720 },
];

export const PHASE_INDEX: Record<EnginePhase, number> = {
  cutaway: 0, intake: 1, compression: 2, spark: 3, power: 4, exhaust: 5, cycle: 6, transfer: 7, finale: 8,
};
export const ALL_PHASES: readonly EnginePhase[] = SHOTS.map((s) => s.phase);

export function strokeAt(theta: number): EngineStroke {
  const a = mod(theta, CYCLE_DEG);
  if (a < 180) return "intake";
  if (a < 360) return "compression";
  if (a < 540) return "power";
  return "exhaust";
}

export function strokeIndexAt(theta: number): number {
  const s = strokeAt(theta);
  return s === "intake" ? 0 : s === "compression" ? 1 : s === "power" ? 2 : 3;
}

export function strokeProgressAt(theta: number): number {
  return mod(theta, 180) / 180;
}

export function intakeLiftAt(theta: number): number {
  const a = mod(theta, CYCLE_DEG);
  if (a <= 0 || a >= 180) return 0;
  return VALVE_MAX_LIFT * Math.pow(Math.sin((Math.PI * a) / 180), 1.35);
}

export function exhaustLiftAt(theta: number): number {
  const a = mod(theta, CYCLE_DEG);
  if (a <= 540 || a >= 720) return 0;
  return VALVE_MAX_LIFT * Math.pow(Math.sin((Math.PI * (a - 540)) / 180), 1.35);
}

export type Kinematics = {
  theta: number;
  cycleAngle: number;
  stroke: EngineStroke;
  strokeIndex: number;
  strokeProgress: number;
  crankPin: Point;
  pistonPin: Point;
  pistonCrownY: number;
  pistonSkirtY: number;
  intakeLift: number;
  exhaustLift: number;
  intakeBucketTopY: number;
  exhaustBucketTopY: number;
  intakeNoseDeg: number;
  exhaustNoseDeg: number;
  camDeg: number;
  crankSprocketDeg: number;
  camSprocketDeg: number;
  sparkDelta: number;
  sparkStrength: number;
  flameRadius: number;
  flameOpacity: number;
  burnProgress: number;
  chamberHeight: number;
};

// A chain-driven cam sprocket turns in the same direction as the crank at half
// speed (meshing gears turn opposite; a chain does not). Lobe offsets place each
// nose straight down (90 deg in y-down coordinates) at its stroke midpoint.
export const CAM_PHASE_ZERO_DEG = 0;
const CAM_AT_INTAKE_MID = CAM_PHASE_ZERO_DEG + 90 / 2;
const CAM_AT_EXHAUST_MID = CAM_PHASE_ZERO_DEG + 630 / 2;
const INTAKE_LOBE_OFFSET = 90 - CAM_AT_INTAKE_MID;
const EXHAUST_LOBE_OFFSET = 90 - CAM_AT_EXHAUST_MID;

export function kinematicsAt(theta: number): Kinematics {
  const cycleAngle = mod(theta, CYCLE_DEG);
  const stroke = strokeAt(theta);
  const strokeIndex = strokeIndexAt(theta);
  const strokeProgress = strokeProgressAt(theta);
  const crankPin = {
    x: CRANK.x + CRANK_R * Math.sin(theta * DEG),
    y: CRANK.y - CRANK_R * Math.cos(theta * DEG),
  };
  const pinDrop = Math.sqrt(Math.max(0, ROD_L * ROD_L - (crankPin.x - CRANK.x) ** 2));
  const pistonPin = { x: CRANK.x, y: crankPin.y - pinDrop };
  const pistonCrownY = pistonPin.y - PISTON_CROWN_OFFSET;
  const pistonSkirtY = pistonPin.y + PISTON_SKIRT_OFFSET;
  const intakeLift = intakeLiftAt(theta);
  const exhaustLift = exhaustLiftAt(theta);
  const camSprocketDeg = CAM_PHASE_ZERO_DEG + theta / 2;
  const intakeNoseDeg = camSprocketDeg + INTAKE_LOBE_OFFSET;
  const exhaustNoseDeg = camSprocketDeg + EXHAUST_LOBE_OFFSET;
  const sparkDelta = mod(theta - SPARK_EVENT_DEG, CYCLE_DEG);
  const sparkStrength = sparkDelta >= 0 && sparkDelta < 48
    ? Math.exp(-sparkDelta / 9.5) * (1 - sparkDelta / 48)
    : 0;
  const burnProgress = clamp(sparkDelta / 78);
  const flameRadius = 8 + 64 * smooth(clamp(sparkDelta / 60));
  const flameOpacity = sparkDelta < 174
    ? smooth(clamp(sparkDelta / 4)) * (1 - smooth(clamp((sparkDelta - 78) / 96)))
    : 0;
  return {
    theta,
    cycleAngle,
    stroke,
    strokeIndex,
    strokeProgress,
    crankPin,
    pistonPin,
    pistonCrownY,
    pistonSkirtY,
    intakeLift,
    exhaustLift,
    intakeBucketTopY: CAMSHAFT.y + CAM_BASE_R + intakeLift,
    exhaustBucketTopY: CAMSHAFT.y + CAM_BASE_R + exhaustLift,
    intakeNoseDeg,
    exhaustNoseDeg,
    camDeg: mod(camSprocketDeg, 360),
    crankSprocketDeg: mod(theta, 360),
    camSprocketDeg,
    sparkDelta,
    sparkStrength,
    flameRadius,
    flameOpacity,
    burnProgress,
    chamberHeight: Math.max(0, pistonCrownY - HEAD_ROOF_Y),
  };
}

export function valveBottomAt(theta: number): number {
  const k = kinematicsAt(theta);
  return VALVE_HEAD_BOTTOM + Math.max(k.intakeLift, k.exhaustLift);
}

function projectedCamera(
  fx: number, fy: number, yaw: number, pitch: number, zoom: number, zFocus = 0,
): Camera {
  const targetX = fx - (zFocus + 90) * Math.tan(yaw);
  const targetY = fy + ((zFocus + 90) * Math.tan(pitch)) / Math.cos(yaw);
  return { yaw, pitch, targetX, targetY, zoom };
}

export function engineState(phase: EnginePhase, frame: number, duration: number) {
  const index = PHASE_INDEX[phase];
  const shot = SHOTS[index];
  if (!shot) throw new Error(`Unknown engine phase: ${phase}`);
  if (duration !== shot.frames) throw new Error(`${phase} expects ${shot.frames} frames, got ${duration}`);
  const f = Math.min(Math.max(frame, 0), duration - 1);
  const t = f / Math.max(1, duration - 1);
  const e = smooth(t);
  const absoluteFrame = shot.startFrame + f;
  const theta = shot.startAngle + (shot.endAngle - shot.startAngle) * t;
  const k = kinematicsAt(theta);
  // The transfer pull-back leads the shot and settles early, so the full
  // powertrain holds clear of the caption band for most of the shot.
  const eCam = phase === "transfer" ? smooth(clamp((f - 6) / 78)) : e;
  const yaw = mix(shot.yawStart, shot.yawEnd, eCam);
  const pitch = mix(shot.pitchStart, shot.pitchEnd, eCam);
  const zoom = mix(shot.zoomStart, shot.zoomEnd, eCam);
  const focusY = mix(shot.focusYStart, shot.focusYEnd, eCam);
  const camera = projectedCamera(shot.focusX, focusY, yaw, pitch, zoom, 0);

  const driveAlpha = phase === "transfer" ? smooth(f / 28) : phase === "finale" ? 1 : 0;
  const wheelDeg = theta / TOTAL_REDUCTION;
  const transDrivenDeg = lockedRotation(theta, TRANS_DRIVE_TEETH, TRANS_DRIVEN_TEETH, 0);
  const pinionDeg = lockedRotation(wheelDeg, FINAL_RING_TEETH, FINAL_PINION_TEETH, -Math.PI / 2);
  const tagOpacity = smooth(f / 8);
  const bandOpacity = smooth(f / 10);
  const calloutOpacity = smooth((f - 8) / 18) * smooth((duration - f) / 12);
  const transferCallout = phase === "transfer"
    ? smooth((f - 28) / 20) * smooth((duration - f) / 12)
    : phase === "finale" ? smooth(f / 10) : 0;

  return {
    ...k,
    phase,
    phaseIndex: index,
    frame: f,
    duration,
    t,
    absoluteFrame,
    camera,
    focusX: shot.focusX,
    focusY,
    captionY: shot.captionY,
    tag: shot.tag,
    tagOpacity,
    bandOpacity,
    calloutOpacity,
    driveAlpha,
    transferCallout,
    wheelDeg,
    transDrivenDeg,
    pinionDeg,
    camTurns: theta / CYCLE_DEG,
    crankTurns: theta / 360,
  };
}

export type EngineState = ReturnType<typeof engineState>;

// Screen-space point helper shared with overlay labels.
export function projectPointLocal(camera: Camera, x: number, y: number, z = 0): Point {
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
