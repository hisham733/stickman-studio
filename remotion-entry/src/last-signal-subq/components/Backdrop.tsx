import React from "react";
import { hash } from "../lib/anim";

type Tree = { x: number; height: number; width: number; lean: number };

const makeTrees = (count: number, seed: number, minHeight: number, maxHeight: number): Tree[] =>
  Array.from({ length: count }, (_, index) => {
    const x = hash(index * 3.1 + seed) * 1300 - 110;
    const height = minHeight + hash(index * 7.7 + seed * 2) * (maxHeight - minHeight);
    return {
      x,
      height,
      width: height * (0.26 + hash(index * 4.3 + seed) * 0.11),
      lean: (hash(index * 9.2 + seed) - 0.5) * 18,
    };
  });

const FAR_TREES = makeTrees(34, 2, 180, 390);
const MID_TREES = makeTrees(24, 9, 260, 520);
const NEAR_TREES = makeTrees(12, 21, 330, 620);

const TreeLayer: React.FC<{ trees: Tree[]; color: string; horizon: number; offset: number; opacity: number }> = ({
  trees,
  color,
  horizon,
  offset,
  opacity,
}) => (
  <g opacity={opacity}>
    {trees.map((tree, index) => {
      const top = horizon - tree.height;
      const base = horizon + 12;
      return (
        <path
          key={`${index}-${tree.x.toFixed(1)}`}
          d={`M ${tree.x + tree.lean} ${top}
              L ${tree.x - tree.width * 0.5} ${base}
              L ${tree.x - tree.width * 0.16} ${base - tree.height * 0.2}
              L ${tree.x - tree.width * 0.36} ${base}
              L ${tree.x + tree.width * 0.12} ${base - tree.height * 0.08}
              L ${tree.x + tree.width * 0.1} ${base}
              L ${tree.x + tree.width * 0.5} ${base} Z`}
          fill={color}
          transform={`translate(${offset} 0)`}
        />
      );
    })}
  </g>
);

export const Backdrop: React.FC<{
  frame: number;
  horizon?: number;
  mist?: number;
  parallax?: number;
  moon?: boolean;
}> = ({ frame, horizon = 1240, mist = 1, parallax = 1, moon = true }) => {
  const stars = Array.from({ length: 70 }, (_, index) => {
    const x = hash(index * 2.7 + 1) * 1080;
    const y = 60 + hash(index * 5.3 + 4) * 760;
    const twinkle = 0.25 + 0.7 * Math.abs(Math.sin(frame * 0.03 + index * 1.7));
    return { x, y, r: 0.7 + hash(index * 8.1) * 1.7, opacity: twinkle * (0.3 + hash(index) * 0.7) };
  });

  const drift = frame * 0.22 * parallax;

  return (
    <g>
      <rect width={1080} height={1920} fill="url(#skyGrad)" />
      {moon && (
        <g>
          <circle cx={172} cy={250} r={170} fill="url(#moonGlow)" opacity={0.55} />
          <circle cx={172} cy={250} r={62} fill="#c9d5c3" opacity={0.72} />
          <circle cx={152} cy={236} r={13} fill="#a5b4a2" opacity={0.4} />
          <circle cx={190} cy={272} r={18} fill="#a5b4a2" opacity={0.3} />
          <circle cx={178} cy={222} r={8} fill="#a5b4a2" opacity={0.35} />
          <ellipse cx={250} cy={220} rx={180} ry={34} fill="#101a1b" opacity={0.55} />
          <ellipse cx={120} cy={300} rx={220} ry={28} fill="#0b1213" opacity={0.45} />
        </g>
      )}
      {stars.map((star, index) => (
        <circle
          key={index}
          cx={star.x}
          cy={star.y}
          r={star.r}
          fill="#d7e4d5"
          opacity={star.opacity}
        />
      ))}
      <TreeLayer trees={FAR_TREES} color="#07100f" horizon={horizon - 25} offset={-drift * 0.18} opacity={0.9} />
      <TreeLayer trees={MID_TREES} color="#040a09" horizon={horizon - 5} offset={-drift * 0.34} opacity={0.95} />
      <ellipse cx={540 + drift * 0.1} cy={horizon - 5} rx={760} ry={95} fill="url(#fogGrad)" opacity={0.55 * mist} filter="url(#blur24)" />
      <TreeLayer trees={NEAR_TREES} color="#020505" horizon={horizon + 18} offset={-drift * 0.55} opacity={1} />
    </g>
  );
};
