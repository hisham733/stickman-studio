export const W = 1080;
export const H = 1920;
export const FPS = 30;
export const TOTAL_FRAMES = 300;
export const PROJECT_ID = "the_last_coin";

export const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const ramp = (frame: number, a: number, b: number): number =>
  b <= a ? (frame >= b ? 1 : 0) : clamp((frame - a) / (b - a));

export const easeInCubic = (t: number): number => Math.pow(clamp(t), 3);
export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - clamp(t), 3);
export const easeInOutCubic = (t: number): number => {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
export const easeOutBack = (t: number): number => {
  const x = clamp(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

export const track = (
  frame: number,
  keys: ReadonlyArray<readonly [number, number]>,
): number => {
  if (keys.length === 0) return 0;
  if (frame <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [f1, v1] = keys[i];
    const [f0, v0] = keys[i - 1];
    if (frame <= f1) {
      const t = f1 === f0 ? 1 : (frame - f0) / (f1 - f0);
      return lerp(v0, v1, easeInOutCubic(t));
    }
  }
  return keys[keys.length - 1][1];
};

export const pulse = (frame: number, center: number, width: number): number => {
  const d = Math.abs(frame - center) / Math.max(0.001, width);
  return d >= 1 ? 0 : Math.cos((d * Math.PI) / 2) ** 2;
};

export const C = {
  night0: "#050816",
  night1: "#0a1028",
  night2: "#141d46",
  night3: "#251c4d",
  violet: "#6f5bff",
  blue: "#4f8dff",
  cyan: "#59d7ff",
  warm: "#ffb347",
  warmBright: "#ffd27a",
  warmDeep: "#ff8a3d",
  amber: "#ffc857",
  machineBody: "#161b33",
  machinePanel: "#0d1226",
  machineEdge: "#3a4670",
  steel: "#8ea2c9",
  pavement0: "#101528",
  pavement1: "#1a2138",
  skin: "#e0b48a",
  skinShade: "#c8956c",
  hoodie: "#2e4260",
  hoodieLight: "#3d5f8f",
  outline: "#0a0d14",
  white: "#f7f1e3",
  gold: "#ffd24a",
  goldDeep: "#b8861e",
} as const;
