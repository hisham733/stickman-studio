import { path, type Point } from "./contact";
import { DEG, lockedRotation } from "./gears";
import type { Camera } from "./state";

// Watch movement in watch-local XY coordinates (x right, y down, z toward the
// viewer). Module 5 is shared by every wheel/pinion in the going train, so each
// centre distance below is exactly module x (teeth1 + teeth2) / 2.
export const TOTAL_FRAMES = 900;
export const WATCH_MODULE = 5;
export const BARREL_TEETH = 36;
export const CENTER_PINION_TEETH = 12;
export const CENTER_WHEEL_TEETH = 30;
export const THIRD_PINION_TEETH = 12;
export const THIRD_WHEEL_TEETH = 30;
export const FOURTH_PINION_TEETH = 12;
export const FOURTH_WHEEL_TEETH = 30;
export const ESCAPE_PINION_TEETH = 10;
export const ESCAPE_TEETH = 15;

const polar = (deg: number, r: number): Point => ({
  x: r * Math.cos(deg * DEG), y: r * Math.sin(deg * DEG),
});
// lockedRotation expects the line-of-centres angle in radians (it subtracts a
// radian parent angle); only its return value is converted to degrees.
const lineAngle = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x);

export const C = { x: 0, y: 0 } as const;
export const B = polar(-37, (WATCH_MODULE * (BARREL_TEETH + CENTER_PINION_TEETH)) / 2);
// C, T and F form a 105/105/150 triangle, placing the fourth wheel at 6 o'clock.
export const T = { x: Math.sqrt(105 ** 2 - 75 ** 2), y: 75 } as const;
export const F = { x: 0, y: 150 } as const;
export const E = { x: F.x + polar(155, 100).x, y: F.y + polar(155, 100).y } as const;
export const BALANCE = { x: E.x - 18, y: E.y - 84 } as const;
export const PALLET = { x: E.x - 9, y: E.y - 42 } as const;

export const CROWN_MODULE = 4;
export const CROWN_TEETH = 16;
export const RATCHET_TEETH = 20;
export const CROWN_Z = 300;
export const CROWN = { x: 300, y: 0 } as const;
export const CROWN_WHEEL = {
  x: B.x + polar(-5, (CROWN_MODULE * (CROWN_TEETH + RATCHET_TEETH)) / 2).x,
  y: B.y + polar(-5, (CROWN_MODULE * (CROWN_TEETH + RATCHET_TEETH)) / 2).y,
} as const;

export const A_B_C = lineAngle(B, C);
export const A_C_T = lineAngle(C, T);
export const A_T_F = lineAngle(T, F);
export const A_F_E = lineAngle(F, E);
export const A_CW_B = lineAngle(CROWN_WHEEL, B);

export const TRAIN_RATIO = (BARREL_TEETH / CENTER_PINION_TEETH)
  * (CENTER_WHEEL_TEETH / THIRD_PINION_TEETH)
  * (FOURTH_WHEEL_TEETH / ESCAPE_PINION_TEETH)
  * (THIRD_WHEEL_TEETH / FOURTH_PINION_TEETH);
export const ESCAPE_STEP_DEG = 360 / ESCAPE_TEETH;
export const BARREL_STEP_DEG = ESCAPE_STEP_DEG / TRAIN_RATIO;

export const LAYER_BASE = [0, 2, 8, 14, 20, 26, 32, 38] as const;
export const LAYER_SPACING = 105;
export const layerZ = (layer: number, explode: number) => {
  const lo = Math.min(6, Math.floor(layer)), hi = Math.min(7, Math.ceil(layer));
  const base = LAYER_BASE[lo] + (LAYER_BASE[hi] - LAYER_BASE[lo]) * (layer - lo);
  return base + layer * explode * LAYER_SPACING;
};

export type Phase = "inside" | "store" | "release" | "transfer" | "control" | "hands" | "precision";

type Shot = Readonly<{
  phase: Phase; frames: number; start: number; barrelStart: number; barrelEnd: number;
  explodeStart: number; explodeEnd: number; tensionStart: number; tensionEnd: number;
  yawStart: number; yawEnd: number; pitchStart: number; pitchEnd: number;
  zoomStart: number; zoomEnd: number; focusX: number; focusY: number; focusLayer: number;
  weights: readonly number[]; tag: string; captionY: number;
}>;

const W_ALL = [1, 1, 1, 1, 1, 1, 1, 1] as const;
export const SHOTS: readonly Shot[] = [
  { phase: "inside", frames: 90, start: 0, barrelStart: 0, barrelEnd: 10,
    explodeStart: 0, explodeEnd: 0.55, tensionStart: 0.30, tensionEnd: 0.30,
    yawStart: 0.38, yawEnd: 0.22, pitchStart: 0.30, pitchEnd: 0.32,
    zoomStart: 0.93, zoomEnd: 1.03, focusX: 0, focusY: 6, focusLayer: 3,
    weights: W_ALL, tag: "TIME ×120", captionY: 1560 },
  { phase: "store", frames: 120, start: 90, barrelStart: 10, barrelEnd: 10,
    explodeStart: 0.55, explodeEnd: 0.76, tensionStart: 0.30, tensionEnd: 1.0,
    yawStart: 0.24, yawEnd: 0.20, pitchStart: 0.34, pitchEnd: 0.38,
    zoomStart: 1.30, zoomEnd: 1.42, focusX: 88, focusY: -34, focusLayer: 1,
    weights: [1, 1, 0.24, 0.16, 0.13, 0.12, 0.10, 0], tag: "WINDING", captionY: 1560 },
  { phase: "release", frames: 150, start: 210, barrelStart: 10, barrelEnd: 55,
    explodeStart: 0.76, explodeEnd: 0.84, tensionStart: 1.0, tensionEnd: 0.74,
    yawStart: 0.28, yawEnd: 0.36, pitchStart: 0.38, pitchEnd: 0.42,
    zoomStart: 1.00, zoomEnd: 1.08, focusX: 0, focusY: 18, focusLayer: 2,
    weights: [1, 1, 0.95, 0.92, 0.76, 0.5, 0.38, 0], tag: "POWER RELEASE", captionY: 1560 },
  { phase: "transfer", frames: 150, start: 360, barrelStart: 55, barrelEnd: 83,
    explodeStart: 0.84, explodeEnd: 0.90, tensionStart: 0.74, tensionEnd: 0.69,
    yawStart: 0.34, yawEnd: 0.40, pitchStart: 0.33, pitchEnd: 0.37,
    zoomStart: 1.60, zoomEnd: 1.70, focusX: 38, focusY: 42, focusLayer: 3,
    weights: [0.25, 0.3, 1, 1, 0.85, 0.28, 0.18, 0], tag: "30T → 12T · 2.5 : 1", captionY: 1560 },
  { phase: "control", frames: 150, start: 510, barrelStart: 83, barrelEnd: 83 + 8 * BARREL_STEP_DEG,
    explodeStart: 0.90, explodeEnd: 0.96, tensionStart: 0.69, tensionEnd: 0.64,
    yawStart: 0.28, yawEnd: 0.34, pitchStart: 0.36, pitchEnd: 0.40,
    zoomStart: 1.80, zoomEnd: 1.92, focusX: -86, focusY: 146, focusLayer: 5.4,
    weights: [0.2, 0.24, 0.3, 0.36, 1, 1, 1, 0], tag: "SLOW MOTION · LOCK / RELEASE", captionY: 1560 },
  { phase: "hands", frames: 120, start: 660, barrelStart: 83 + 8 * BARREL_STEP_DEG,
    barrelEnd: 83 + 8 * BARREL_STEP_DEG + 18,
    explodeStart: 0.96, explodeEnd: 0.84, tensionStart: 0.64, tensionEnd: 0.61,
    yawStart: 0.16, yawEnd: 0.12, pitchStart: 0.25, pitchEnd: 0.23,
    zoomStart: 1.18, zoomEnd: 1.28, focusX: 0, focusY: 68, focusLayer: 7,
    weights: [0.18, 0.55, 0.5, 0.86, 0.32, 0.28, 1, 1], tag: "TIME ×120 · 60 : 1 · 12 : 1", captionY: 1560 },
  { phase: "precision", frames: 120, start: 780, barrelStart: 83 + 8 * BARREL_STEP_DEG + 18,
    barrelEnd: 83 + 8 * BARREL_STEP_DEG + 32,
    explodeStart: 0.84, explodeEnd: 0.07, tensionStart: 0.61, tensionEnd: 0.57,
    yawStart: 0.34, yawEnd: 0.40, pitchStart: 0.34, pitchEnd: 0.29,
    zoomStart: 1.0, zoomEnd: 1.04, focusX: 0, focusY: 5, focusLayer: 4,
    weights: W_ALL, tag: "TIME ×120", captionY: 1560 },
];

export const PHASE_INDEX: Record<Phase, number> = {
  inside: 0, store: 1, release: 2, transfer: 3, control: 4, hands: 5, precision: 6,
};
export const ALL_PHASES: readonly Phase[] = ["inside", "store", "release", "transfer", "control", "hands", "precision"];

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const smooth = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function trainAngles(barrelDeg: number) {
  const centerDeg = lockedRotation(barrelDeg, BARREL_TEETH, CENTER_PINION_TEETH, A_B_C);
  const thirdDeg = lockedRotation(centerDeg, CENTER_WHEEL_TEETH, THIRD_PINION_TEETH, A_C_T);
  const fourthDeg = lockedRotation(thirdDeg, THIRD_WHEEL_TEETH, FOURTH_PINION_TEETH, A_T_F);
  const escapeDeg = lockedRotation(fourthDeg, FOURTH_WHEEL_TEETH, ESCAPE_PINION_TEETH, A_F_E);
  return { barrelDeg, centerDeg, thirdDeg, fourthDeg, escapeDeg };
}

const BALANCE_AMP = 122;
const FORK_AMP = 15;

export function watchState(phase: Phase, frame: number, duration: number) {
  const index = PHASE_INDEX[phase];
  const shot = SHOTS[index];
  if (duration !== shot.frames) throw new Error(`${phase} expects ${shot.frames} frames, got ${duration}`);
  const f = Math.min(Math.max(frame, 0), duration - 1);
  const t = f / Math.max(1, duration - 1);
  const absoluteFrame = shot.start + f;
  // Shot 4 features one 30T -> 12T pair, then the next, so the small driven
  // pinions are never hidden under the following coaxial wheel.
  const transferPair = phase === "transfer" ? smooth((f - 62) / 24) : 0;
  const explode = mix(shot.explodeStart, shot.explodeEnd, phase === "precision" ? smooth(f / 72) : smooth(t));
  const tension = mix(shot.tensionStart, shot.tensionEnd, phase === "store" ? smooth(t) : t);

  // Crown/winding. Crown and ratchet stay where winding left them afterwards.
  const crownDeg = phase === "inside" ? 0 : phase === "store" ? 720 * smooth(t) : 720;
  const ratchetDeg = lockedRotation(crownDeg, CROWN_TEETH, RATCHET_TEETH, A_CW_B);

  // Barrel angle carries forward; in the escapement shot it advances in eight
  // discrete releases (one escape tooth per half-oscillation).
  let barrelDeg: number;
  let escapement: "locked" | "release" | "running" = "running";
  let balanceDeg = BALANCE_AMP * Math.cos((2 * Math.PI * f) / 36);
  let forkDeg = FORK_AMP;
  let beatProgress = 0;
  let beatIndex = 0;
  if (phase === "control") {
    const idx = Math.floor(f / 18);
    const local = f - idx * 18;
    const u = idx < 8 ? smooth((local - 5) / 7) : 0;
    beatIndex = Math.min(idx, 8);
    beatProgress = u;
    barrelDeg = shot.barrelStart + (Math.min(idx, 8) + u) * BARREL_STEP_DEG;
    const releasing = idx < 8 && local >= 5 && local < 12;
    escapement = releasing ? "release" : "locked";
    const dir = idx % 2 === 0 ? -1 : 1;
    forkDeg = idx < 8 ? FORK_AMP * (-dir + 2 * dir * u) : FORK_AMP;
  } else if (phase === "precision") {
    barrelDeg = mix(shot.barrelStart, shot.barrelEnd, t);
    escapement = "running";
  } else {
    barrelDeg = mix(shot.barrelStart, shot.barrelEnd, t);
  }
  if (phase === "store") barrelDeg = shot.barrelStart;

  const train = trainAngles(barrelDeg);

  // Top assembly: crystal + dial lift away in shot 1, stay off in 2-6, and
  // return during the shot 7 reassembly. Hands/indices are shown in shot 6.
  let lidLift: number;
  let handsOpacity: number;
  if (phase === "inside") {
    lidLift = smooth((f - 36) / 34);
    handsOpacity = 1 - smooth((f - 34) / 16);
  } else if (phase === "precision") {
    // Let the exploded layers collapse first, then seat the dial/crystal and
    // bring the hands forward; the last 24 frames (0.8 s) hold the closed watch.
    lidLift = 1 - smooth((f - 58) / 30);
    handsOpacity = smooth((f - 54) / 34);
  } else if (phase === "hands") {
    lidLift = 1;
    handsOpacity = smooth(f / 16);
  } else {
    lidLift = 1;
    handsOpacity = 0;
  }
  const topOpacity = 1 - smooth(lidLift / 0.7);

  // Camera: target the focus layer so exploded layers stay centred.
  let yaw = mix(shot.yawStart, shot.yawEnd, smooth(t));
  let pitch = mix(shot.pitchStart, shot.pitchEnd, smooth(t));
  let zoom = mix(shot.zoomStart, shot.zoomEnd, smooth(t));
  let focusX = shot.focusX;
  let focusY = shot.focusY;
  let focusZ = layerZ(shot.focusLayer, explode);

  if (phase === "inside") {
    // Follow the mechanism as it emerges from the lifted dial.
    const open = smooth((f - 30) / 48);
    focusZ = layerZ(3, explode) * open;
    focusY = mix(6, 10, open);
    zoom = mix(shot.zoomStart, shot.zoomEnd, smooth(t));
  } else if (phase === "precision") {
    const close = smooth((f - 18) / 70);
    focusZ = mix(layerZ(4.2, explode), layerZ(7, explode), close);
    focusY = mix(14, 5, close);
    zoom = mix(shot.zoomStart, shot.zoomEnd, smooth(t));
  } else if (phase === "hands") {
    focusZ = layerZ(7, explode);
  } else if (phase === "control") {
    focusZ = mix(layerZ(4.5, explode), layerZ(6, explode), 0.62);
  } else if (phase === "transfer") {
    focusX = 36;
    focusY = mix(45, 112, transferPair);
    focusZ = layerZ(mix(2, 3, transferPair), explode);
  }

  // Center the focus point (focusX, focusY, focusZ) in the projector by
  // removing the yaw-induced horizontal shift and the exact pitch/yaw depth
  // offset (see projector in state.ts).
  const targetX = focusX - (focusZ + 90) * Math.tan(yaw);
  const targetY = focusY + ((focusZ + 90) * Math.tan(pitch)) / Math.cos(yaw);
  const camera: Camera = { yaw, pitch, targetX, targetY, zoom };

  // Hands: 30 s at 120x = exactly 3600 simulated seconds (10:07:56 -> 11:08:00).
  const simulatedSeconds = (absoluteFrame + 1) * 4;
  const totalSeconds = 10 * 3600 + 7 * 60 + 56 + simulatedSeconds;
  const secondDeg = ((totalSeconds % 60) * 6) % 360;
  const minuteDeg = ((totalSeconds % 3600) / 10) % 360;
  const hourDeg = ((totalSeconds / 3600) % 12) * 30;
  const hh = Math.floor(totalSeconds / 3600) % 12 || 12;
  const mm = Math.floor((totalSeconds % 3600) / 60);
  const ss = totalSeconds % 60;
  const digitalTime = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;

  const weights = shot.weights.map((w, layer) => {
    let o = w;
    if (phase === "inside") {
      // Keep the whole movement visible as the dial comes off.
      o = layer === 0 ? 1 : Math.max(w * (0.35 + 0.65 * smooth((f - 30) / 40)), 0);
    } else if (phase === "precision") {
      const close = smooth((f - 24) / 66);
      o = mix(w, 1, close);
    }
    return o;
  });
  if (phase === "precision") {
    weights[7] = 1; // top assembly opacity is driven by lidLift
  } else if (phase === "transfer") {
    weights[1] = 0.16;
    weights[2] = 1 - 0.85 * transferPair;
    weights[3] = transferPair;
    weights[4] = 0;
    weights[5] = 0.08;
    weights[6] = 0.05;
    weights[7] = 0;
  }

  const flow = phase === "release" ? 1 : phase === "precision" ? 0.55 * smooth((f - 20) / 40) : 0;
  const tagOpacity = phase === "precision" ? smooth((f - 88) / 8) : smooth(f / 8);

  return {
    phase, phaseIndex: index, frame: f, duration, t, absoluteFrame, explode, tension, lidLift,
    topOpacity, handsOpacity, weights, flow, tagOpacity,
    crownDeg, ratchetDeg, barrelStartDeg: shot.barrelStart, barrelEndDeg: shot.barrelEnd,
    transferPair, ...train, camera, focusX, focusY, focusZ,
    balanceDeg, forkDeg, escapement, beatIndex, beatProgress,
    secondDeg, minuteDeg, hourDeg, digitalTime, simulatedSeconds,
    captionY: shot.captionY, tag: shot.tag,
  };
}

export type WatchState = ReturnType<typeof watchState>;

// Screen-space hand polygon anchored at the projected staff.
export function handPolygon(project: (x: number, y: number, z: number) => Point,
  cx: number, cy: number, z: number, angleDeg: number, length: number, halfWidth: number): string {
  const a = angleDeg * DEG;
  const dx = Math.sin(a), dy = -Math.cos(a);
  const tip = project(cx + dx * length, cy + dy * length, z);
  const base = project(cx - dx * length * 0.16, cy - dy * length * 0.16, z);
  const shoulder = project(cx + dx * length * 0.72, cy + dy * length * 0.72, z);
  const nx = -(tip.y - base.y), ny = tip.x - base.x;
  const nl = Math.hypot(nx, ny) || 1;
  const ux = nx / nl, uy = ny / nl;
  const b1 = { x: base.x + ux * halfWidth, y: base.y + uy * halfWidth };
  const b2 = { x: base.x - ux * halfWidth, y: base.y - uy * halfWidth };
  const s1 = { x: shoulder.x + ux * halfWidth * 0.72, y: shoulder.y + uy * halfWidth * 0.72 };
  const s2 = { x: shoulder.x - ux * halfWidth * 0.72, y: shoulder.y - uy * halfWidth * 0.72 };
  return path([b1, s1, tip, s2, b2]) + "Z";
}
