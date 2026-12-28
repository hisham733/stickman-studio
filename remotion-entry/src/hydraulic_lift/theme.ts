import { Easing, interpolate } from "remotion";

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 30;
export const DURATION_SECONDS = 51.5;
export const TOTAL_FRAMES = 1545;

export const C = {
  // workshop world
  skyTop: "#F4FAF6",
  skyMid: "#DCEFF0",
  skyLow: "#C4E2E4",
  wallDot: "#9CCDD1",
  tableTop: "#D6AC7A",
  table: "#C2915F",
  tableDark: "#A67649",
  tableLine: "#8C6039",
  // paper / cardboard
  card: "#D9A066",
  cardLight: "#F0C38C",
  cardMid: "#E2AC72",
  cardDark: "#B77B45",
  cardDeep: "#8D5B30",
  cardEdge: "#7B4C27",
  cream: "#FFF7E8",
  paper: "#FFFDF7",
  // wood
  wood: "#D49A5A",
  woodLight: "#F2CA8B",
  woodDark: "#A96F39",
  woodEdge: "#7E4F27",
  // metal / plastic
  steel: "#B8C7D0",
  steelLight: "#EBF2F5",
  steelDark: "#6F8390",
  ink: "#20303C",
  inkSoft: "#405868",
  glass: "#DDF3FA",
  glassEdge: "#5E8FA3",
  inkLine: "#1B2A35",
  // water + accents
  water: "#35ACDD",
  waterLight: "#9EE3F7",
  waterDeep: "#1D7DAE",
  waterPale: "#D5F2FB",
  orange: "#F39A3D",
  orangeDark: "#C86F1D",
  orangeLight: "#FFC46B",
  yellow: "#FFD166",
  red: "#E4604E",
  teal: "#138C92",
  tealDark: "#0B6268",
  tealLight: "#62C9C4",
  green: "#2FA36B",
  greenLight: "#7ED9A4",
  // car
  car: "#F28C4B",
  carDark: "#C65E2A",
  carLight: "#FFC087",
  carGlass: "#8FDDEC",
  rubber: "#263845",
  // night / blueprint / hero
  night: "#0B1424",
  night2: "#12233D",
  blueprint: "#132B4C",
  blueprint2: "#1B3A63",
  blueGrid: "#2B5486",
  cyan: "#57D7F2",
  cyanSoft: "#A4EEFF",
  navyText: "#DDF4FF",
  purple: "#7A70C7",
  violet: "#A79BFF",
  gold: "#FFCE73",
  white: "#FFFFFF",
  black: "#0E1722",
} as const;

export const FONT_STACK = '"Fredoka", "DejaVu Sans", sans-serif';
export const RAD = Math.PI / 180;

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const ramp = (frame: number, a: number, b: number, ease = true) => {
  if (b <= a) return frame >= b ? 1 : 0;
  return interpolate(frame, [a, b], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: ease ? Easing.inOut(Easing.cubic) : undefined,
  });
};

export const easeOut = (frame: number, a: number, b: number) =>
  interpolate(frame, [a, b], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

export const easeIn = (frame: number, a: number, b: number) =>
  interpolate(frame, [a, b], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.in(Easing.cubic),
  });

export const backOut = (frame: number, a: number, b: number) =>
  interpolate(frame, [a, b], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.back(1.7)),
  });

export const pop = (frame: number, at: number, duration = 14) =>
  clamp(backOut(frame, at, at + duration));

export const bob = (frame: number, amp = 6, period = 60, phase = 0) =>
  Math.sin((frame / period) * Math.PI * 2 + phase) * amp;

export const pulse = (frame: number, amp = 0.03, period = 45) =>
  1 + Math.sin((frame / period) * Math.PI * 2) * amp;

export const blink = (frame: number, period = 46) =>
  0.5 + 0.5 * Math.sin((frame / period) * Math.PI * 2);

export const SCENES = {
  s1Materials: { from: 0, duration: 165, label: "S1 materials" },
  s2Base: { from: 165, duration: 165, label: "S2 base" },
  s3Scissor: { from: 330, duration: 180, label: "S3 scissor" },
  s4Hydraulic: { from: 510, duration: 180, label: "S4 hydraulic" },
  s5Connect: { from: 690, duration: 180, label: "S5 connect" },
  s6Assembly: { from: 870, duration: 150, label: "S6 assembly" },
  s7Test: { from: 1020, duration: 180, label: "S7 test" },
  s8Pascal: { from: 1200, duration: 180, label: "S8 Pascal" },
  s9Hero: { from: 1380, duration: 165, label: "S9 hero" },
} as const;

/* ------------------------------------------------------------------ */
/* Scissor-lift rig geometry (single source of truth for all scenes)    */
/* ------------------------------------------------------------------ */
export const SYRINGE_W = 200;
export const SYRINGE_H = 86;
export const SYRINGE_PAD = 8;
export const SYRINGE_INNER = SYRINGE_W - 2 * SYRINGE_PAD;
export const SYRINGE_NOZZLE = 50;
export const PLATFORM_W = 420;
export const PLATFORM_H = 42;

const RIG_CX = 525;
const RIG_BASE_Y = 1000;
const RIG_L = 430;
const RIG_HALF = RIG_L / 2;
const RIG_THETA_REST = 27 * RAD;

const INPUT_BARREL_X = 100;
const INPUT_ROD_LEN = 70;
const INPUT_FILL_REST = 0.8795;
const INPUT_FILL_UP = 0.45;

const OUTPUT_BARREL_X = 815;
const OUTPUT_FILL_REST = 0.45;
const OUTPUT_FILL_UP = 0.8795;

const sliderRest = RIG_CX + RIG_HALF * Math.cos(RIG_THETA_REST);
const outputPistonRest = SYRINGE_PAD + OUTPUT_FILL_REST * SYRINGE_INNER;
// Mirrored syringe: tail world x = barrelX + W - (pistonLocal + rodLen).
const OUTPUT_ROD_LEN = OUTPUT_BARREL_X + SYRINGE_W - outputPistonRest - sliderRest;
const outputPistonUp = SYRINGE_PAD + OUTPUT_FILL_UP * SYRINGE_INNER;
const sliderUp = OUTPUT_BARREL_X + SYRINGE_W - OUTPUT_ROD_LEN - outputPistonUp;
const RIG_THETA_UP = Math.acos((sliderUp - RIG_CX) / RIG_HALF);
const inputTailRest = INPUT_BARREL_X + SYRINGE_W - (SYRINGE_PAD + INPUT_FILL_REST * SYRINGE_INNER + INPUT_ROD_LEN);
const inputFingerTravel = (OUTPUT_FILL_UP - OUTPUT_FILL_REST) * SYRINGE_INNER;

export const RIG = {
  cx: RIG_CX,
  baseY: RIG_BASE_Y,
  L: RIG_L,
  half: RIG_HALF,
  thetaRest: RIG_THETA_REST,
  thetaUp: RIG_THETA_UP,
  baseW: 460,
  baseH: 64,
  trackHalf: 226,
  input: {
    barrelX: INPUT_BARREL_X,
    rodLen: INPUT_ROD_LEN,
    nozzleX: INPUT_BARREL_X + SYRINGE_W,
    nozzleTipX: INPUT_BARREL_X + SYRINGE_W + SYRINGE_NOZZLE,
    pRest: INPUT_FILL_REST,
    pUp: INPUT_FILL_UP,
    tailRestX: inputTailRest,
    fingerTravel: inputFingerTravel,
  },
  output: {
    barrelX: OUTPUT_BARREL_X,
    rodLen: OUTPUT_ROD_LEN,
    nozzleX: OUTPUT_BARREL_X + SYRINGE_W,
    nozzleTipX: OUTPUT_BARREL_X + SYRINGE_W + SYRINGE_NOZZLE,
    pRest: OUTPUT_FILL_REST,
    pUp: OUTPUT_FILL_UP,
    tailRestX: sliderRest,
  },
  tubeBottomY: 1145,
  platformW: PLATFORM_W,
  platformH: PLATFORM_H,
  carW: 250,
  carH: 158,
} as const;

export type RigState = {
  t: number;
  theta: number;
  topY: number;
  pivotY: number;
  halfSpan: number;
  sliderX: number;
  pIn: number;
  pOut: number;
  inputTailX: number;
  outputTailX: number;
  platformTopY: number;
  carBottomY: number;
};

export const rigState = (tRaw: number): RigState => {
  const t = clamp(tRaw);
  const theta = lerp(RIG.thetaRest, RIG.thetaUp, t);
  const halfSpan = RIG.half * Math.cos(theta);
  const topY = RIG.baseY - RIG.L * Math.sin(theta);
  const sliderX = RIG.cx + halfSpan;
  const pOut =
    (RIG.output.barrelX + SYRINGE_W - RIG.output.rodLen - SYRINGE_PAD - sliderX) /
    SYRINGE_INNER;
  // Equal barrel cross-section and equal stroke: volume leaving input equals volume entering output.
  const pIn = clamp(RIG.input.pRest - (pOut - RIG.output.pRest), 0, 1);
  const inputTailX =
    RIG.input.barrelX + SYRINGE_W - (SYRINGE_PAD + pIn * SYRINGE_INNER + RIG.input.rodLen);
  const outputTailX = sliderX;
  return {
    t,
    theta,
    topY,
    pivotY: RIG.baseY - (RIG.L / 2) * Math.sin(theta),
    halfSpan,
    sliderX,
    pIn,
    pOut,
    inputTailX,
    outputTailX,
    platformTopY: topY - PLATFORM_H,
    carBottomY: topY - PLATFORM_H,
  };
};

export const RIG_REST = rigState(0);
export const RIG_UP = rigState(1);
