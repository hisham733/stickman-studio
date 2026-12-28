export const W = 1920;
export const H = 1080;
export const FPS = 30;
export const TOTAL_FRAMES = 4260;
export const PROJECT_ID = "flexora-queue-management";

export const C = {
  navy0: "#040C19",
  navy1: "#071426",
  navy2: "#0B1F38",
  navy3: "#0E2946",
  navy4: "#123458",
  navy5: "#17456F",
  line: "#1E4B73",
  teal: "#19D3C5",
  tealDark: "#0E9F97",
  tealSoft: "#7FF0E6",
  white: "#F7FBFF",
  dim: "#9DB4CC",
  faint: "#5E7B99",
  amber: "#FFB454",
  gold: "#FFC857",
  blue: "#5AA9FF",
  purple: "#B794F6",
  green: "#4ADE80",
  red: "#FF7A7A",
  coral: "#FF8F6B",
  pink: "#F472B6",
} as const;

export const FONT = "Lato, 'DejaVu Sans', sans-serif";
export const MONO = "'DejaVu Sans Mono', 'Liberation Mono', monospace";

export const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));

export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - clamp(t), 3);
export const easeInCubic = (t: number): number => Math.pow(clamp(t), 3);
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

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const lerpColor = (a: string, b: string, t: number): string => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const mix = pa.map((v, i) => Math.round(lerp(v, pb[i], clamp(t))));
  return `#${mix.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};

/** 0→1 ramp between frames a and b. */
export const ramp = (frame: number, a: number, b: number): number =>
  b <= a ? (frame >= b ? 1 : 0) : clamp((frame - a) / (b - a));

/** Smooth 0→1→0 pulse between a and b with fade length f. */
export const fadeInOut = (frame: number, a: number, b: number, f = 10): number => {
  if (frame < a || frame > b) return 0;
  return Math.min(ramp(frame, a, a + f), 1 - ramp(frame, b - f, b));
};

/** Piecewise keyframe track: keys [[frame, value], ...] with eased segments. */
export const track = (frame: number, keys: ReadonlyArray<readonly [number, number]>): number => {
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

export type Pt = { readonly x: number; readonly y: number };

/** 2D path track for cursor movement. */
export const pathTrack = (
  frame: number,
  keys: ReadonlyArray<{ readonly f: number; readonly x: number; readonly y: number }>,
): Pt => {
  if (keys.length === 0) return { x: 0, y: 0 };
  if (frame <= keys[0].f) return { x: keys[0].x, y: keys[0].y };
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i];
    const a = keys[i - 1];
    if (frame <= b.f) {
      const t = b.f === a.f ? 1 : easeInOutCubic((frame - a.f) / (b.f - a.f));
      return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
    }
  }
  const last = keys[keys.length - 1];
  return { x: last.x, y: last.y };
};

export const formatClock = (totalSeconds: number): string => {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
};
