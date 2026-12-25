import React from "react";
import { clamp, rand, range } from "./lib";
import { GoldGlowPool } from "./Gold";

export const Hole: React.FC<{
  x: number;
  y: number;
  rx: number;
  ry?: number;
  depth?: number;
  seed?: number;
  mound?: boolean;
  rim?: string;
  glow?: number;
  frame?: number;
  opacity?: number;
  dark?: number;
}> = ({ x, y, rx, ry, depth = 26, seed = 1, mound = true, rim = "#d99765", glow = 0, frame = 0, opacity = 1, dark = 1 }) => {
  const ryV = ry ?? Math.max(16, rx * 0.3);
  const moundPathL = `M ${-rx - 76} ${ryV * 0.42} C ${-rx - 54} ${-20}, ${-rx - 22} ${-32}, ${-rx + 8} ${-ryV * 0.08} L ${-rx + 6} ${ryV * 0.56} Z`;
  const moundPathR = `M ${rx + 12} ${-ryV * 0.2} C ${rx + 32} ${-28}, ${rx + 60} ${-22}, ${rx + 96} ${ryV * 0.38} L ${rx + 18} ${ryV * 0.6} Z`;
  return (
    <g transform={`translate(${x} ${y})`} opacity={opacity}>
      {mound && (
        <g>
          <path d={moundPathL} fill="url(#liDirtL)" stroke="#1a0e0d" strokeWidth={4} strokeLinejoin="round" />
          <path d={moundPathR} fill="url(#liDirtL)" stroke="#1a0e0d" strokeWidth={4} strokeLinejoin="round" />
          {range(10).map((i) => {
            const s = seed * 3.7 + i * 5.1;
            const side = i % 2 === 0 ? -1 : 1;
            const px = side * (rx + 14 + rand(s) * 56);
            const py = -6 + rand(s + 1) * 24;
            return <ellipse key={i} cx={px} cy={py} rx={3 + rand(s + 2) * 5} ry={2 + rand(s + 3) * 3} fill="#2a1611" opacity={0.78} />;
          })}
        </g>
      )}
      {/* soft glow rising from inside */}
      {glow > 0.01 && <GoldGlowPool x={0} y={ryV * 0.3} rx={rx * 1.7} ry={Math.max(100, ryV * 3.2)} frame={frame} opacity={glow * 0.8} />}
      {/* outer lip shadow */}
      <ellipse cx={2} cy={ryV * 0.14} rx={rx * 1.06} ry={ryV * 1.12} fill="#0a0605" opacity={0.92 * dark} />
      {/* opening */}
      <ellipse cx={0} cy={0} rx={rx} ry={ryV} fill="url(#liHoleWall)" />
      {/* inner wall shading: deeper, darker toward the back */}
      <ellipse cx={0} cy={-ryV * 0.12} rx={rx * 0.86} ry={ryV * 0.68} fill="#080505" opacity={0.72 * dark} />
      <ellipse cx={0} cy={ryV * 0.18} rx={rx * 0.62} ry={ryV * 0.44} fill="#020203" opacity={0.78 * dark} />
      {depth > 55 && (
        <g opacity={0.5}>
          <path d={`M ${-rx * 0.78} ${ryV * 0.26} C ${-rx * 0.3} ${ryV * 0.46}, ${rx * 0.24} ${ryV * 0.44}, ${rx * 0.8} ${ryV * 0.2}`} fill="none" stroke="#4a2b1b" strokeWidth={Math.max(4, rx * 0.04)} strokeLinecap="round" opacity={0.55} />
          <path d={`M ${-rx * 0.62} ${ryV * 0.44} C ${-rx * 0.22} ${ryV * 0.62}, ${rx * 0.2} ${ryV * 0.6}, ${rx * 0.62} ${ryV * 0.4}`} fill="none" stroke="#3b2115" strokeWidth={Math.max(3, rx * 0.03)} strokeLinecap="round" opacity={0.42} />
        </g>
      )}
      {/* inner rim highlights */}
      <ellipse cx={0} cy={0} rx={rx} ry={ryV} fill="none" stroke="#060404" strokeWidth={Math.max(4, rx * 0.04)} />
      <path d={`M ${-rx * 0.94} ${ryV * 0.16} C ${-rx * 0.68} ${ryV * 0.72}, ${-rx * 0.16} ${ryV * 0.96}, ${rx * 0.06} ${ryV * 0.98}`} fill="none" stroke={rim} strokeWidth={Math.max(3, rx * 0.026)} strokeLinecap="round" opacity={0.42} />
      <path d={`M ${rx * 0.52} ${ryV * 0.82} C ${rx * 0.72} ${ryV * 0.66}, ${rx * 0.88} ${ryV * 0.44}, ${rx * 0.95} ${ryV * 0.16}`} fill="none" stroke={rim} strokeWidth={Math.max(2.2, rx * 0.02)} strokeLinecap="round" opacity={0.26} />
      {/* pebbles / clods inside */}
      {range(5).map((i) => {
        const s = seed * 7.9 + i * 3.3;
        const px = (rand(s) - 0.5) * rx * 1.2;
        const py = (rand(s + 1) - 0.3) * ryV * 0.5;
        return <ellipse key={i} cx={px} cy={py} rx={rx * 0.05 + rand(s + 2) * rx * 0.05} ry={ryV * 0.05 + rand(s + 3) * ryV * 0.035} fill="#2f1a12" opacity={0.55} />;
      })}
      {glow > 0.01 && <ellipse cx={0} cy={ryV * 0.1} rx={rx * 0.5} ry={ryV * 0.36} fill="#ffca58" opacity={clamp(glow) * 0.66} filter="url(#liBlur8)" />}
    </g>
  );
};

/** Old treasure map for the two-shot. */
export const TreasureMap: React.FC<{ x: number; y: number; scale?: number; rot?: number; frame: number; reveal?: number }> = ({
  x,
  y,
  scale = 1,
  rot = 0,
  frame,
  reveal = 1,
}) => {
  const pulse = 0.65 + 0.35 * Math.sin(frame * 0.18);
  const jag = (i: number) => (rand(i * 7.3 + 2) - 0.5) * 9;
  const edge = `M -232 -142 L -180 ${-150 + jag(1)} L -96 -143 L -28 ${-148 + jag(2)} L 46 -142 L 116 ${-150 + jag(3)} L 208 -144 L 232 -132 L 226 -58 L ${238 + jag(4)} 20 L 228 76 L 236 126 L 220 146 L 148 ${152 + jag(5)} L 70 146 L -4 154 L -82 ${148 + jag(6)} L -160 153 L -222 142 L -236 112 L -226 44 L ${-240 + jag(7)} -22 L -228 -84 Z`;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`}>
      <ellipse cx={10} cy={18} rx={258} ry={168} fill="#000" opacity={0.38} filter="url(#liBlur24)" />
      <g opacity={reveal}>
        <path d={edge} fill="url(#liParchment)" stroke="#3a2314" strokeWidth={6} strokeLinejoin="round" />
        <path d={edge} fill="none" stroke="#ffe9be" strokeWidth={4} opacity={0.36} transform="translate(-2 -3)" />
        {/* folded crease */}
        <path d="M 6 -146 L -12 0 L 2 148" fill="none" stroke="#6b4424" strokeWidth={3} opacity={0.36} />
        <path d="M -226 0 L 230 8" fill="none" stroke="#6b4424" strokeWidth={2.2} opacity={0.22} />
        {/* burnt corners */}
        <path d="M 232 -132 L 190 -140 L 220 -100 Z" fill="#5b341c" opacity={0.45} />
        <path d="M -236 112 L -202 148 L -226 70 Z" fill="#5b341c" opacity={0.42} />
        {/* contour hills */}
        <g fill="none" stroke="#5c3a20" strokeWidth={4} strokeLinecap="round" opacity={0.6}>
          <path d="M -176 -96 L -142 -132 L -114 -102 L -88 -126 L -58 -88" />
          <path d="M -164 -64 L -138 -84 L -112 -64 L -88 -82" opacity={0.68} />
          <path d="M 78 -118 L 104 -142 L 128 -114 L 150 -136 L 176 -104" />
          <path d="M 92 -92 L 114 -106 L 138 -88 L 158 -100" opacity={0.6} />
          <path d="M -18 -108 q 14 -10 28 0 M 28 -112 q 12 -9 25 0" opacity={0.55} />
        </g>
        <g fill="none" stroke="#5c3a20" strokeWidth={3} strokeLinecap="round" opacity={0.45}>
          <path d="M -196 -26 q 15 -9 30 0 M -166 -22 q 12 -8 24 0 M 112 96 q 14 -8 28 0 M 144 98 q 12 -7 23 0" />
          <path d="M -70 114 q 12 -7 25 0 M 26 118 q 12 -7 24 0" />
        </g>
        {/* dotted route A to main X */}
        <path d="M -122 86 C -150 62, -136 28, -104 16 S -72 2, -66 -10" fill="none" stroke="#4c2b17" strokeWidth={5} strokeLinecap="round" strokeDasharray="2 16" />
        {/* looping alternate route */}
        <path d="M -122 86 C -136 36, -80 -14, -22 -38 S 22 -44, 34 -36" fill="none" stroke="#4c2b17" strokeWidth={4} strokeLinecap="round" strokeDasharray="2 13" opacity={0.62} />
        {/* main X */}
        <g transform="translate(-64 -22)">
          <circle r={42 + pulse * 8} fill="url(#liGoldGlow)" opacity={0.62} />
          <path d="M -27 -27 L 27 27 M 27 -27 L -27 27" stroke="#9f2618" strokeWidth={12} strokeLinecap="round" />
          <path d="M -27 -27 L 27 27 M 27 -27 L -27 27" stroke="#e05836" strokeWidth={4} strokeLinecap="round" opacity={0.7} />
        </g>
        {/* small rival mark */}
        <g transform="translate(30 -34)" opacity={0.86}>
          <circle r={20} fill="none" stroke="#9f2618" strokeWidth={5} strokeDasharray="5 7" />
          <circle r={5} fill="#9f2618" />
        </g>
        {/* compass rose */}
        <g transform="translate(168 -80)" opacity={0.82}>
          <circle r={30} fill="none" stroke="#4c2b17" strokeWidth={3.5} />
          <path d="M 0 -38 L 8 -8 L 38 0 L 8 8 L 0 38 L -8 8 L -38 0 L -8 -8 Z" fill="#4c2b17" opacity={0.86} />
          <circle r={8} fill="#e4c188" />
          <path d="M 0 -38 L 0 -12 M 0 38 L 0 12" stroke="#f0d4a2" strokeWidth={2} opacity={0.5} />
        </g>
        {/* cursive scrawl placeholders */}
        <g fill="none" stroke="#5c3a20" strokeWidth={3} strokeLinecap="round" opacity={0.5}>
          <path d="M 40 -128 q 8 -9 15 0 q 7 8 14 -1 q 8 -7 14 1 M 88 -124 q 7 -7 13 0 q 6 6 12 -1" />
          <path d="M -86 122 q 9 -8 16 0 q 7 7 14 -1 M -48 120 q 8 -7 13 1" />
        </g>
        {/* nibbles at edges */}
        <circle cx={-204} cy={-138} r={15} fill="#d9b77f" opacity={0.42} />
        <circle cx={196} cy={-140} r={12} fill="#c39c65" opacity={0.36} />
      </g>
      {/* tiny dust/highlight */}
      <ellipse cx={-60} cy={-112} rx={70} ry={14} fill="#fff4d0" opacity={0.16} filter="url(#liBlur8)" />
    </g>
  );
};

/** Paper-wing / dust puff trailing footsteps. */
export const DustPuff: React.FC<{ x: number; y: number; t: number; seed?: number; scale?: number; color?: string }> = ({ x, y, t, seed = 1, scale = 1, color = "#c99872" }) => {
  const c = clamp(t);
  if (c <= 0 || c >= 1) return null;
  const r = (16 + c * 68) * scale;
  return (
    <g opacity={(1 - c) * 0.48} transform={`translate(${x} ${y})`}>
      {range(5).map((i) => {
        const a = rand(seed * 3.1 + i * 1.9) * Math.PI * 2;
        return <circle key={i} cx={Math.cos(a) * r * 0.4 + (i - 2) * 12 * c * scale} cy={Math.sin(a) * r * 0.28 - c * 34 * scale} r={(r * (0.5 + rand(seed + i) * 0.38)) / 1.7} fill={color} filter="url(#liBlur8)" />;
      })}
    </g>
  );
};
