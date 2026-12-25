export const W = 1080;
export const H = 1920;
export const FPS = 30;

export type V2 = [number, number];

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invLerp = (a: number, b: number, value: number) => clamp((value - a) / (b - a));
export const smooth = (t: number) => {
  const c = clamp(t);
  return c * c * (3 - 2 * c);
};
export const easeInQuad = (t: number) => {
  const c = clamp(t);
  return c * c;
};
export const easeOutQuad = (t: number) => {
  const c = clamp(t);
  return 1 - (1 - c) * (1 - c);
};
export const easeInOutCubic = (t: number) => {
  const c = clamp(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
export const easeInCubic = (t: number) => Math.pow(clamp(t), 3);
export const easeOutQuint = (t: number) => 1 - Math.pow(1 - clamp(t), 5);
export const easeOutExpo = (t: number) => {
  const c = clamp(t);
  return c >= 1 ? 1 : 1 - Math.pow(2, -10 * c);
};
export const easeInExpo = (t: number) => {
  const c = clamp(t);
  return c <= 0 ? 0 : Math.pow(2, 10 * c - 10);
};
export const easeOutBack = (t: number) => {
  const c = clamp(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
};

/** Frame-driven 0..1 ramp with easing. */
export const ramp = (frame: number, start: number, end: number, easing: (t: number) => number = easeInOutCubic) =>
  easing(invLerp(start, end, frame));

/** Keyframe interpolation over frame numbers. Stops are [frame, value] sorted ascending. */
export const kf = (
  frame: number,
  stops: Array<[number, number]>,
  easing: (t: number) => number = easeInOutCubic,
): number => {
  if (frame <= stops[0][0]) return stops[0][1];
  for (let i = 0; i < stops.length - 1; i++) {
    const [f0, v0] = stops[i];
    const [f1, v1] = stops[i + 1];
    if (frame <= f1) {
      const span = f1 - f0;
      if (span <= 0.0001) return v1;
      return lerp(v0, v1, easing((frame - f0) / span));
    }
  }
  return stops[stops.length - 1][1];
};

/** Keyframe interpolation with per-segment linear timing and one global easing. */
export const kfLinear = (frame: number, stops: Array<[number, number]>): number => kf(frame, stops, (t) => clamp(t));

/** Deterministic pseudo-random in [0, 1). */
export const rand = (seed: number): number => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
};
export const randRange = (seed: number, min: number, max: number) => min + (max - min) * rand(seed);

/** Sine-ish deterministic noise, range -1..1. */
export const wobble = (x: number, seed = 0) =>
  Math.sin(x * 1.7 + seed * 4.13) * 0.55 +
  Math.sin(x * 3.1 + seed * 9.7) * 0.28 +
  Math.sin(x * 5.7 + seed * 2.3) * 0.17;

export const blinkAt = (frame: number, seed = 0, period = 92) => {
  const offset = (seed * 37 + 13) % period;
  const local = (frame + offset) % period;
  if (local < 3) return 0.08;
  if (local === 3) return 0.5;
  return 1;
};

/** Parabolic hop: 0 at start/end, 1 at t=0.5. */
export const hop = (t: number) => {
  const c = clamp(t);
  return 4 * c * (1 - c);
};

/** Damped oscillation envelope for impacts / camera shake. */
export const impactShake = (frame: number, at: number, strength = 12, decay = 0.18, seed = 0) => {
  const d = frame - at;
  if (d < 0) return { x: 0, y: 0, rot: 0 };
  const env = Math.exp(-d * decay);
  return {
    x: Math.sin(d * 2.9 + seed) * strength * env,
    y: Math.cos(d * 3.7 + seed * 1.7) * strength * env,
    rot: Math.sin(d * 2.3 + seed * 2) * strength * 0.05 * env,
  };
};

export const range = (count: number) => Array.from({ length: count }, (_, index) => index);
