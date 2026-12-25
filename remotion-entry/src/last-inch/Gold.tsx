import React from "react";
import { clamp, rand, V2 } from "./lib";

/** Smooth Catmull-Rom path through points. */
export const smoothPath = (pts: V2[], tension = 0.9): string => {
  if (pts.length < 2) return "";
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1[0] + ((p2[0] - p0[0]) / 6) * tension;
    const c1y = p1[1] + ((p2[1] - p0[1]) / 6) * tension;
    const c2x = p2[0] - ((p3[0] - p1[0]) / 6) * tension;
    const c2y = p2[1] - ((p3[1] - p1[1]) / 6) * tension;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
};

export const samplePath = (pts: V2[], t: number): V2 => {
  const f = clamp(t) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(f));
  const u = f - i;
  return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u];
};

const NUGGET_V: V2[] = [
  [-1, 0.16],
  [-0.72, -0.62],
  [-0.1, -0.94],
  [0.56, -0.7],
  [0.98, -0.06],
  [0.72, 0.62],
  [0.08, 0.88],
  [-0.58, 0.64],
];

export const GoldNugget: React.FC<{
  x: number;
  y: number;
  size: number;
  rot?: number;
  seed?: number;
  variant?: 0 | 1;
  opacity?: number;
  squash?: number;
}> = ({ x, y, size, rot = 0, seed = 1, variant = 0, opacity = 1, squash = 0.88 }) => {
  const v = NUGGET_V.map(([px, py], i) => {
    const j = 0.88 + rand(seed * 5.7 + i * 2.3) * 0.24;
    return [px * j, py * j] as V2;
  });
  const d = `M ${v.map(([px, py]) => `${px.toFixed(2)} ${py.toFixed(2)}`).join(" L ")} Z`;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${size} ${size * squash})`} opacity={opacity}>
      <ellipse cx={2} cy={18} rx={18} ry={5} fill="#000" opacity={0.28} />
      <path d={d} fill={variant === 0 ? "url(#liGoldMetal)" : "url(#liGoldMetalSoft)"} stroke="#4b2407" strokeWidth={0.055} strokeLinejoin="round" />
      {/* facets */}
      <path d="M -0.72 -0.62 L -0.1 -0.94 L 0.16 -0.42 L -0.46 -0.12 Z" fill="#fff4c5" opacity={0.72} />
      <path d="M 0.16 -0.42 L 0.56 -0.7 L 0.92 -0.08 L 0.4 0.1 Z" fill="#ffd15c" opacity={0.58} />
      <path d="M -0.58 0.64 L -0.46 -0.12 L 0.4 0.1 L 0.08 0.88 Z" fill="#a5570d" opacity={0.42} />
      <path d="M -0.72 -0.62 L -0.1 -0.94 L 0.56 -0.7" fill="none" stroke="#fffbe6" strokeWidth={0.06} strokeLinecap="round" opacity={0.9} />
      <path d="M -0.46 -0.12 L 0.16 -0.42 L 0.4 0.1" fill="none" stroke="#fff3be" strokeWidth={0.045} strokeLinecap="round" opacity={0.6} />
      <ellipse cx={-0.36} cy={-0.56} rx={0.1} ry={0.05} fill="#ffffff" opacity={0.8} transform="rotate(-28 -0.36 -0.56)" />
    </g>
  );
};

/** Big mound of nuggets and coins. Coordinates reference the bottom center of the pile. */
export const GoldPile: React.FC<{
  x: number;
  y: number;
  width: number;
  height: number;
  count?: number;
  seed?: number;
  frame?: number;
  opacity?: number;
  glow?: boolean;
}> = ({ x, y, width, height, count = 34, seed = 3, frame = 0, opacity = 1, glow = true }) => {
  const pulse = 0.86 + 0.14 * Math.sin(frame * 0.07 + seed);
  const mound = `M ${-width / 2} 0 C ${-width * 0.36} ${-height * 0.42}, ${-width * 0.18} ${-height * 0.94}, 0 ${-height} C ${width * 0.2} ${-height * 0.92}, ${width * 0.38} ${-height * 0.4}, ${width / 2} 0 Z`;
  const nuggets = Array.from({ length: count }, (_, i) => {
    const key = seed * 11.3 + i * 4.77;
    const u = (rand(key) - 0.5) * 0.92;
    const prof = Math.sqrt(Math.max(0, 1 - Math.pow((u * 2) / 0.96, 2)));
    const v = rand(key + 1);
    const ny = -height * prof * (0.14 + 0.8 * v);
    const nx = u * width;
    const size = 9 + rand(key + 2) * 22 + Math.pow(rand(key + 3), 2) * 18 * (0.5 + 0.5 * prof);
    return { nx: nx + (rand(key + 5) - 0.5) * 14, ny: ny + 6, size, rot: (rand(key + 6) - 0.5) * 90, seed: key, v: rand(key + 7), variant: (i % 3 === 0 ? 1 : 0) as 0 | 1 };
  }).sort((a, b) => a.ny - b.ny);
  return (
    <g transform={`translate(${x} ${y})`} opacity={opacity}>
      {glow && (
        <g>
          <ellipse cx={0} cy={-height * 0.42} rx={width * 0.95} ry={height * 1.15} fill="url(#liGoldGlow)" opacity={0.62 * pulse} />
          <ellipse cx={0} cy={-height * 0.32} rx={width * 0.55} ry={height * 0.72} fill="url(#liGoldCore)" opacity={0.28 * pulse} filter="url(#liBlur24)" />
        </g>
      )}
      <path d={mound} fill="#6f3a09" opacity={0.96} />
      <path d={mound} fill="url(#liGoldMetal)" opacity={0.36} />
      {/* coins */}
      {Array.from({ length: Math.ceil(count * 0.45) }, (_, i) => {
        const key = seed * 5.1 + i * 8.07 + 2;
        const u = (rand(key) - 0.5) * 0.9;
        const prof = Math.sqrt(Math.max(0, 1 - Math.pow((u * 2) / 0.96, 2)));
        const cx = u * width;
        const cy = -height * prof * (0.08 + 0.74 * rand(key + 1));
        const rr = 8 + rand(key + 2) * 9;
        return (
          <g key={i} transform={`translate(${cx} ${cy}) rotate(${(rand(key + 3) - 0.5) * 34})`}>
            <ellipse rx={rr} ry={rr * 0.38} fill="url(#liGoldMetalSoft)" stroke="#5c3009" strokeWidth={1.6} />
            <ellipse cx={-rr * 0.2} cy={-rr * 0.1} rx={rr * 0.5} ry={rr * 0.16} fill="#fff0b4" opacity={0.5} />
          </g>
        );
      })}
      {nuggets.map((n, i) => (
        <GoldNugget key={i} x={n.nx} y={n.ny} size={n.size} rot={n.rot} seed={n.seed} variant={n.variant} opacity={0.96} />
      ))}
      {/* top glints */}
      <path d={`M ${-width * 0.3} ${-height * 0.64} Q 0 ${-height * 1.02} ${width * 0.28} ${-height * 0.66}`} fill="none" stroke="#fff6cf" strokeWidth={Math.max(3, width * 0.012)} strokeLinecap="round" opacity={0.45} />
    </g>
  );
};

export const GoldVein: React.FC<{
  points: V2[];
  width?: number;
  glow?: number;
  frame?: number;
  shimmer?: boolean;
  chunks?: number;
  seed?: number;
  opacity?: number;
}> = ({ points, width = 22, glow = 1, frame = 0, shimmer = true, chunks = 0, seed = 4, opacity = 1 }) => {
  const d = smoothPath(points);
  const chunkList = Array.from({ length: chunks }, (_, i) => {
    const key = seed * 7.3 + i * 5.9;
    const t = clamp((i + 0.5 + (rand(key) - 0.5) * 0.5) / Math.max(1, chunks));
    const p = samplePath(points, t);
    const size = 10 + rand(key + 2) * 16;
    return { x: p[0] + (rand(key + 3) - 0.5) * width * 3, y: p[1] + (rand(key + 4) - 0.5) * width * 3, size, rot: (rand(key + 5) - 0.5) * 100, seed: key };
  });
  return (
    <g opacity={opacity}>
      {glow > 0 && (
        <g>
          <path d={d} fill="none" stroke="#ffb02e" strokeWidth={width * 4.6} strokeLinecap="round" strokeLinejoin="round" opacity={0.26 * glow} filter="url(#liBlur24)" />
          <path d={d} fill="none" stroke="#ffd265" strokeWidth={width * 2.5} strokeLinecap="round" strokeLinejoin="round" opacity={0.42 * glow} filter="url(#liBlur8)" />
        </g>
      )}
      <path d={d} fill="none" stroke="#4a2608" strokeWidth={width + 8} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke="#d48116" strokeWidth={width + 2} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke="#ffbf3d" strokeWidth={width * 0.74} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke="#ffe89a" strokeWidth={width * 0.34} strokeLinecap="round" strokeLinejoin="round" opacity={0.92} />
      <path d={d} fill="none" stroke="#fffbe4" strokeWidth={Math.max(2.2, width * 0.13)} strokeLinecap="round" strokeLinejoin="round" opacity={0.72} transform={`translate(${-width * 0.15} ${-width * 0.18})`} />
      {shimmer && (
        <path
          d={d}
          fill="none"
          stroke="#fffbe8"
          strokeWidth={Math.max(3, width * 0.2)}
          strokeLinecap="round"
          strokeDasharray={`${Math.max(28, width * 2.2)} 260`}
          strokeDashoffset={-frame * 5.2}
          opacity={0.86}
        />
      )}
      {chunkList.map((c, i) => (
        <GoldNugget key={i} x={c.x} y={c.y} size={c.size} rot={c.rot} seed={c.seed} variant={i % 2 === 0 ? 0 : 1} />
      ))}
    </g>
  );
};

/** Soft pulsing golden bloom, e.g. around a discovery. */
export const GoldBloom: React.FC<{ x: number; y: number; r: number; frame: number; opacity?: number; speed?: number; seed?: number }> = ({
  x,
  y,
  r,
  frame,
  opacity = 0.8,
  speed = 0.06,
  seed = 0,
}) => {
  const pulse = 0.82 + 0.18 * Math.sin(frame * speed + seed);
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="url(#liGoldGlow)" opacity={clamp(opacity * pulse)} />
      <circle cx={x} cy={y} r={r * 0.45} fill="url(#liGoldCore)" opacity={clamp(opacity * 0.55 * pulse)} filter="url(#liBlur24)" />
    </g>
  );
};

/** Rough rock chunk for rubble piles / fragments. */
export const RockChunk: React.FC<{ x: number; y: number; size: number; seed?: number; rot?: number; fill?: string; opacity?: number }> = ({
  x,
  y,
  size,
  seed = 1,
  rot = 0,
  fill = "#3a241b",
  opacity = 1,
}) => {
  const pts = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2;
    const r = size * (0.7 + rand(seed * 4.1 + i * 2.2) * 0.42);
    return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r * 0.8).toFixed(1)}`;
  });
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`} opacity={opacity}>
      <polygon points={pts.join(" ")} fill={fill} stroke="#090607" strokeWidth={Math.max(2, size * 0.09)} strokeLinejoin="round" />
      <path d={`M ${-size * 0.5} ${-size * 0.24} Q 0 ${-size * 0.76} ${size * 0.42} ${-size * 0.3}`} fill="none" stroke="#c58b5e" strokeWidth={Math.max(1.5, size * 0.07)} strokeLinecap="round" opacity={0.32} />
      <path d={`M ${-size * 0.36} ${size * 0.22} L 0 ${size * 0.48} L ${size * 0.36} ${size * 0.12}`} fill="none" stroke="#080607" strokeWidth={Math.max(1.5, size * 0.06)} opacity={0.42} />
    </g>
  );
};

/** Elliptical warm glow pool, e.g. inside a pit. */
export const GoldGlowPool: React.FC<{ x: number; y: number; rx: number; ry: number; frame?: number; opacity?: number; seed?: number }> = ({
  x,
  y,
  rx,
  ry,
  frame = 0,
  opacity = 0.7,
  seed = 0,
}) => {
  const pulse = 0.85 + 0.15 * Math.sin(frame * 0.07 + seed);
  return (
    <g>
      <ellipse cx={x} cy={y} rx={rx} ry={ry} fill="url(#liGoldGlow)" opacity={clamp(opacity * pulse)} />
      <ellipse cx={x} cy={y + ry * 0.08} rx={rx * 0.44} ry={ry * 0.5} fill="url(#liGoldCore)" opacity={clamp(opacity * 0.55 * pulse)} filter="url(#liBlur24)" />
    </g>
  );
};
