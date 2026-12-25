import { Easing, interpolate } from "remotion";

type Pair = [number, number];

const ease = Easing.inOut(Easing.cubic);

const value = (frame: number, [from, to]: Pair, start: number, end: number) =>
  interpolate(frame, [start, end], [from, to], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: ease,
  });

export const camera = (
  frame: number,
  {
    x = [0, 0],
    y = [0, 0],
    scale = [1, 1],
    rotate = [0, 0],
    start = 0,
    end = 120,
  }: {
    x?: Pair;
    y?: Pair;
    scale?: Pair;
    rotate?: Pair;
    start?: number;
    end?: number;
  } = {},
) => {
  const px = value(frame, x, start, end);
  const py = value(frame, y, start, end);
  const ps = value(frame, scale, start, end);
  const pr = value(frame, rotate, start, end);
  return `translate(540 960) rotate(${pr}) scale(${ps}) translate(-540 -960) translate(${px} ${py})`;
};
