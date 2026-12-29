export const PROJECT_ID = "shoebox_projector";
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 30;
export const TOTAL_FRAMES = 1800;
export const TOTAL_SHOTS = 28;

export const SHOT_DURATIONS = [
  50, 50, 50, 50, 50, 50, 60, 64, 68, 64, 66, 64, 64, 65, 70,
  70, 65, 70, 70, 70, 70, 70, 70, 70, 70, 70, 75, 75,
] as const;

export const SHOT_STARTS = SHOT_DURATIONS.reduce<number[]>(
  (acc, duration, index) => {
    acc.push(index === 0 ? 0 : acc[index - 1] + SHOT_DURATIONS[index - 1]);
    return acc;
  },
  [],
);

export const STAGE_FONT =
  '"Inter", "Avenir Next", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
export const DISPLAY_FONT =
  '"Avenir Next", "Futura", "Trebuchet MS", "Inter", Arial, sans-serif';

export const C = {
  ink: "#0A101B",
  inkSoft: "#152033",
  night: "#08111F",
  midnight: "#0D1B2F",
  slate: "#1D2B42",
  cream: "#FFF3DE",
  paper: "#F8E8CE",
  muted: "#B8C4D6",
  amber: "#FFB45C",
  gold: "#FFD27D",
  orange: "#FF7A3D",
  coral: "#FF6257",
  teal: "#20C9B7",
  cyan: "#5BD8FF",
  sky: "#7FC8FF",
  blue: "#3E7BFA",
  violet: "#8B6CFF",
  woodDark: "#4A2C1E",
  wood: "#8A5431",
  woodLight: "#C0844F",
  cardDark: "#8A5A34",
  card: "#C9955D",
  cardLight: "#E5B97E",
  cardEdge: "#6F4427",
  tape: "#171820",
  glass: "#A8ECFF",
  wall: "#2B2027",
  wallDark: "#1A141D",
  brass: "#E8B867",
  leaf: "#3F8F6B",
} as const;

export const clamp = (value: number, lo = 0, hi = 1): number =>
  Math.max(lo, Math.min(hi, value));

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const invLerp = (a: number, b: number, value: number): number =>
  clamp((value - a) / (b - a || 1));

export const smoothstep = (t: number): number => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};

export const easeInOut = (t: number): number => {
  const x = clamp(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
};

export const easeOut = (t: number): number => 1 - Math.pow(1 - clamp(t), 3);

export const easeIn = (t: number): number => Math.pow(clamp(t), 3);

export const easeOutBack = (t: number): number => {
  const x = clamp(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

export const range = (frame: number, start: number, end: number): number =>
  clamp((frame - start) / Math.max(0.0001, end - start));

/** Deterministic, bounded settle bounce for landing objects. Returns 0 at rest. */
export const settleBounce = (t: number, height = 1, bounces = 2): number => {
  if (t <= 0) return height;
  if (t >= 1) return 0;
  const decay = Math.pow(1 - t, 2);
  return Math.abs(Math.sin(t * Math.PI * bounces)) * height * decay;
};

/** Deterministic pseudo-random in [0,1). */
export const seeded = (seed: number): number => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
};

export const polar = (cx: number, cy: number, r: number, deg: number) => {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + Math.cos(rad) * r, y: cy + Math.sin(rad) * r };
};

/** Pie wedge path starting at 12 o'clock, clockwise, for reveal masks. */
export const piePath = (cx: number, cy: number, r: number, fraction: number): string => {
  const f = clamp(fraction);
  if (f <= 0.0001) return "";
  if (f >= 0.9999) {
    return `M ${cx - r} ${cy} A ${r} ${r} 0 1 1 ${cx + r} ${cy} A ${r} ${r} 0 1 1 ${cx - r} ${cy} Z`;
  }
  const start = -90;
  const end = start + f * 360;
  const p0 = polar(cx, cy, r, start);
  const p1 = polar(cx, cy, r, end);
  const large = f > 0.5 ? 1 : 0;
  return `M ${cx} ${cy} L ${p0.x} ${p0.y} A ${r} ${r} 0 ${large} 1 ${p1.x} ${p1.y} Z`;
};

export const roundedRect = (
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): string => {
  const r = Math.min(radius, width / 2, height / 2);
  return [
    `M ${x + r} ${y}`,
    `H ${x + width - r}`,
    `Q ${x + width} ${y} ${x + width} ${y + r}`,
    `V ${y + height - r}`,
    `Q ${x + width} ${y + height} ${x + width - r} ${y + height}`,
    `H ${x + r}`,
    `Q ${x} ${y + height} ${x} ${y + height - r}`,
    `V ${y + r}`,
    `Q ${x} ${y} ${x + r} ${y}`,
    "Z",
  ].join(" ");
};
