import { Easing, interpolate } from "remotion";

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 30;
export const DURATION_SECONDS = 51.5;
export const TOTAL_FRAMES = 1545;

export const C = {
  sky: "#bfe1ec",
  skyLight: "#d6eef5",
  skyShade: "#a8d2e0",
  wood: "#e8b47d",
  woodLight: "#f3c794",
  woodShade: "#d79f66",
  woodLine: "#c98f56",
  mat: "#2e8b91",
  matDark: "#23767c",
  matLine: "#58a9ad",
  ink: "#22313f",
  cap: "#2a63d4",
  capDark: "#1c48ab",
  capLight: "#5a8df0",
  plastic: "#cfedf5",
  plasticEdge: "#26384a",
  water: "#57b6df",
  waterDeep: "#3595c8",
  lens: "#8fd3ee",
  lensBlue: "#4fb4e2",
  lensDeep: "#2d94cb",
  lensRim: "#dff7ff",
  marker: "#f6b43a",
  markerDark: "#26313f",
  markerLight: "#ffd26a",
  card: "#cf9159",
  cardLight: "#e0a973",
  cardDark: "#a76b3d",
  cardInner: "#8d5c33",
  cardDeep: "#262a3d",
  cardDeep2: "#1c2033",
  glueBlue: "#2f6ad6",
  glueWhite: "#f2f5f8",
  glueGrey: "#c6ced7",
  glueNozzle: "#f5a43a",
  syringe: "#d9eff6",
  syringeLine: "#4f7284",
  phone: "#1c2333",
  phoneEdge: "#0d1220",
  darkBg: "#3d3973",
  darkWall: "#5d5e97",
  darkWall2: "#4f5089",
  darkTable: "#2b5c68",
  darkMat: "#25525c",
  darkMatLine: "#3a6f79",
  darkBox: "#9a6540",
  darkBoxLight: "#bb8355",
  darkBoxDark: "#74492d",
  tape: "#e4bd79",
  white: "#ffffff",
  black: "#0d1017",
} as const;

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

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

export const backOut = (frame: number, a: number, b: number) =>
  interpolate(frame, [a, b], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.back(1.6)),
  });

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const bob = (frame: number, amp = 6, period = 60, phase = 0) =>
  Math.sin((frame / period) * Math.PI * 2 + phase) * amp;

export const pulse = (frame: number, amp = 0.03, period = 45) =>
  1 + Math.sin((frame / period) * Math.PI * 2) * amp;

export const SCENES = {
  s1Bottle: { from: 0, duration: 168 },
  s2Lens: { from: 168, duration: 182 },
  s3Syringe: { from: 350, duration: 132 },
  s4Convex: { from: 482, duration: 108 },
  s5Hole: { from: 590, duration: 124 },
  s6Paint: { from: 714, duration: 156 },
  s7Phone: { from: 870, duration: 255 },
  s8Project: { from: 1125, duration: 220 },
  s9Final: { from: 1345, duration: 200 },
} as const;
