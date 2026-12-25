import { Easing, interpolate } from "remotion";

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const ramp = (
  frame: number,
  start: number,
  end: number,
  from: number,
  to: number,
  easing = Easing.inOut(Easing.cubic),
) =>
  interpolate(frame, [start, end], [from, to], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing,
  });

export const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export const flicker = (frame: number, seed = 0) => {
  const fast = Math.sin(frame * 2.71 + seed * 4.7);
  const slow = Math.sin(frame * 0.37 + seed);
  const dropout = hash(Math.floor(frame / 2) + seed * 19) > 0.86 ? 0.22 : 1;
  return clamp((0.72 + fast * 0.16 + slow * 0.12) * dropout, 0.08, 1);
};

export const shake = (frame: number, amount: number, seed = 0) => ({
  x: Math.sin(frame * 2.13 + seed) * amount + Math.sin(frame * 5.1 + seed * 2) * amount * 0.35,
  y: Math.cos(frame * 1.77 + seed) * amount + Math.sin(frame * 4.3 + seed) * amount * 0.3,
});

export const blink = (frame: number, period = 74, offset = 0) => {
  const local = (frame + offset) % period;
  return local > period - 5 ? 0.08 : 1;
};
