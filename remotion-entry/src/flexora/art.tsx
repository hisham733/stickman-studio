import React from "react";
import { CharacterActor } from "../studio/CharacterActor";
import type { CharacterPlacement } from "../studio/types";
import { useScene } from "./context";
import { C, FONT, H, MONO, W, clamp, ramp } from "./theme";

/* ------------------------------------------------------------------ */
/* Base gradients, grid and vignette                                   */
/* ------------------------------------------------------------------ */

export const BaseDefs: React.FC<{ readonly p: string; readonly accent?: string }> = ({
  p,
  accent = C.teal,
}) => (
  <defs>
    <linearGradient id={`${p}-bg`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#040C19" />
      <stop offset="0.48" stopColor="#081931" />
      <stop offset="1" stopColor="#0C2545" />
    </linearGradient>
    <radialGradient id={`${p}-glow`} cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stopColor={accent} stopOpacity="0.34" />
      <stop offset="0.55" stopColor={accent} stopOpacity="0.1" />
      <stop offset="1" stopColor={accent} stopOpacity="0" />
    </radialGradient>
    <radialGradient id={`${p}-glow-warm`} cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stopColor="#5AA9FF" stopOpacity="0.22" />
      <stop offset="1" stopColor="#5AA9FF" stopOpacity="0" />
    </radialGradient>
    <radialGradient id={`${p}-vig`} cx="0.5" cy="0.48" r="0.72">
      <stop offset="0.55" stopColor="#020812" stopOpacity="0" />
      <stop offset="1" stopColor="#020812" stopOpacity="0.62" />
    </radialGradient>
    <pattern id={`${p}-grid`} width="48" height="48" patternUnits="userSpaceOnUse">
      <path d="M48 0H0V48" fill="none" stroke="#1E4B73" strokeWidth="1" opacity="0.42" />
      <circle cx="0" cy="0" r="1.6" fill="#3B7FB5" opacity="0.5" />
    </pattern>
    <linearGradient id={`${p}-panel`} x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stopColor="#153A66" />
      <stop offset="0.55" stopColor="#0E2948" />
      <stop offset="1" stopColor="#0A1E38" />
    </linearGradient>
    <linearGradient id={`${p}-teal`} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#2EE6D8" />
      <stop offset="1" stopColor="#0E9F97" />
    </linearGradient>
    <linearGradient id={`${p}-teal-h`} x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stopColor="#19D3C5" stopOpacity="0" />
      <stop offset="0.5" stopColor="#19D3C5" stopOpacity="0.95" />
      <stop offset="1" stopColor="#19D3C5" stopOpacity="0" />
    </linearGradient>
    <linearGradient id={`${p}-beam`} x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stopColor="#19D3C5" stopOpacity="0" />
      <stop offset="0.82" stopColor="#19D3C5" stopOpacity="0.55" />
      <stop offset="1" stopColor="#EFFFFD" stopOpacity="1" />
    </linearGradient>
    <linearGradient id={`${p}-fade-b`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#061426" stopOpacity="0" />
      <stop offset="1" stopColor="#061426" stopOpacity="0.92" />
    </linearGradient>
  </defs>
);

export const Backdrop: React.FC<{
  readonly p: string;
  readonly glowX?: number;
  readonly glowY?: number;
  readonly glowR?: number;
  readonly glow2X?: number;
  readonly glow2Y?: number;
  readonly glow2R?: number;
  readonly accent?: string;
}> = ({ p, glowX = 1480, glowY = 80, glowR = 720, glow2X = 240, glow2Y = 940, glow2R = 620, accent }) => (
  <g>
    <rect width={W} height={H} fill={`url(#${p}-bg)`} />
    <rect width={W} height={H} fill={`url(#${p}-grid)`} opacity={0.36} />
    <circle cx={glowX} cy={glowY} r={glowR} fill={`url(#${p}-glow)`} />
    <circle cx={glow2X} cy={glow2Y} r={glow2R} fill={`url(#${p}-glow-warm)`} />
    {accent ? <rect width={W} height={6} fill={accent} opacity={0.5} /> : null}
    <rect width={W} height={H} fill={`url(#${p}-vig)`} />
  </g>
);

/* ------------------------------------------------------------------ */
/* Panels, pills, headlines                                            */
/* ------------------------------------------------------------------ */

export const Panel: React.FC<{
  readonly p: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly r?: number;
  readonly fill?: string;
  readonly stroke?: string;
  readonly strokeWidth?: number;
  readonly opacity?: number;
  readonly shadow?: boolean;
  readonly topLine?: boolean;
  readonly children?: React.ReactNode;
}> = ({
  p,
  x,
  y,
  w,
  h,
  r = 28,
  fill,
  stroke = "rgba(120,190,255,0.24)",
  strokeWidth = 2,
  opacity = 1,
  shadow = true,
  topLine = true,
  children,
}) => (
  <g opacity={opacity}>
    {shadow ? <rect x={x} y={y + 12} width={w} height={h} rx={r} fill="#020812" opacity={0.45} /> : null}
    <rect x={x} y={y} width={w} height={h} rx={r} fill={fill ?? `url(#${p}-panel)`} stroke={stroke} strokeWidth={strokeWidth} />
    {topLine ? (
      <rect x={x + r} y={y + 1.5} width={w - 2 * r} height={2} fill="#9BD8FF" opacity={0.22} />
    ) : null}
    {children}
  </g>
);

export const Pill: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly label: string;
  readonly size?: number;
  readonly weight?: number;
  readonly fill?: string;
  readonly stroke?: string;
  readonly color?: string;
  readonly opacity?: number;
  readonly dot?: string;
  readonly letterSpacing?: number;
}> = ({
  x,
  y,
  w,
  h,
  label,
  size = 22,
  weight = 700,
  fill = "rgba(25,211,197,0.12)",
  stroke = "rgba(25,211,197,0.5)",
  color = C.tealSoft,
  opacity = 1,
  dot,
  letterSpacing = 0.4,
}) => (
  <g opacity={opacity}>
    <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={fill} stroke={stroke} strokeWidth={1.6} />
    {dot ? <circle cx={x + h * 0.52} cy={y + h / 2} r={h * 0.15} fill={dot} /> : null}
    <text
      x={dot ? x + h * 0.82 + (w - h * 0.82) / 2 : x + w / 2}
      y={y + h / 2 + size * 0.35}
      textAnchor="middle"
      fontFamily={FONT}
      fontSize={size}
      fontWeight={weight}
      fill={color}
      letterSpacing={letterSpacing}
    >
      {label}
    </text>
  </g>
);

export const Headline: React.FC<{
  readonly kicker: string;
  readonly title: string;
  readonly frame: number;
  readonly size?: number;
  readonly accent?: string;
  readonly titleFill?: string;
}> = ({ kicker, title, frame, size = 58, accent = C.teal, titleFill = C.white }) => {
  const k = ramp(frame, 4, 20);
  const t = ramp(frame, 10, 30);
  const l = ramp(frame, 16, 44);
  return (
    <g>
      <g opacity={k} transform={`translate(0 ${(1 - k) * 14})`}>
        <line x1={960 - 250 - kicker.length * 7} y1={64} x2={960 - 230 - kicker.length * 7} y2={64} stroke={accent} strokeWidth={2} opacity={0.55} />
        <text x={960} y={72} textAnchor="middle" fontFamily={FONT} fontSize={22} fontWeight={700} fill={accent} letterSpacing={4.2}>
          {kicker}
        </text>
        <line x1={960 + 230 + kicker.length * 7} y1={64} x2={960 + 250 + kicker.length * 7} y2={64} stroke={accent} strokeWidth={2} opacity={0.55} />
      </g>
      <g opacity={t} transform={`translate(0 ${(1 - t) * 18})`}>
        <text x={960} y={138} textAnchor="middle" fontFamily={FONT} fontSize={size} fontWeight={800} fill={titleFill} letterSpacing={-0.6}>
          {title}
        </text>
      </g>
      <rect x={960 - 90 * l} y={158} width={180 * l} height={4} rx={2} fill={accent} opacity={0.9} />
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* Brand mark                                                          */
/* ------------------------------------------------------------------ */

export const BrandMark: React.FC<{
  readonly p: string;
  readonly x: number;
  readonly y: number;
  readonly s?: number;
  readonly glow?: number;
}> = ({ p, x, y, s = 1, glow = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {glow > 0 ? <circle cx={36} cy={36} r={72} fill={`url(#${p}-glow)`} opacity={glow} /> : null}
    <rect x={0} y={0} width={72} height={72} rx={20} fill={`url(#${p}-teal)`} />
    <rect x={0} y={0} width={72} height={72} rx={20} fill="none" stroke="#B9FFF8" strokeWidth={2} opacity={0.45} />
    <rect x={15} y={17} width={11} height={38} rx={5.5} fill="#F7FBFF" />
    <rect x={15} y={17} width={34} height={11} rx={5.5} fill="#F7FBFF" />
    <rect x={15} y={33} width={25} height={11} rx={5.5} fill="#F7FBFF" />
    <circle cx={55} cy={48} r={6.5} fill="#06202B" opacity={0.88} />
    <circle cx={55} cy={27} r={4.5} fill="#F7FBFF" opacity={0.85} />
  </g>
);

/* ------------------------------------------------------------------ */
/* QR code                                                             */
/* ------------------------------------------------------------------ */

export const qrMatrix = (seed: string): boolean[][] => {
  const n = 21;
  const grid: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  let state = (seed.split("").reduce((acc, ch) => (Math.imul(acc, 31) + ch.charCodeAt(0)) >>> 0, 2166136261) | 1) >>> 0;
  const rand = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const reserved = (r: number, c: number): boolean =>
    (r < 8 && c < 8) || (r < 8 && c >= 13) || (r >= 13 && c < 8) || r === 6 || c === 6;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!reserved(r, c) && rand() < 0.48) grid[r][c] = true;
    }
  }
  const finder = (r0: number, c0: number): void => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const edge = r === 0 || r === 6 || c === 0 || c === 6;
        const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = edge || core;
      }
    }
  };
  finder(0, 0);
  finder(0, 14);
  finder(14, 0);
  for (let i = 8; i < 13; i++) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }
  grid[13][8] = true;
  return grid;
};

export const QR: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly seed: string;
  readonly dark?: string;
  readonly light?: string;
  readonly opacity?: number;
}> = ({ x, y, size, seed, dark = "#071426", light = "#F7FBFF", opacity = 1 }) => {
  const grid = qrMatrix(seed);
  const margin = size * 0.07;
  const cell = (size - 2 * margin) / 23;
  const ox = x + margin + cell;
  const oy = y + margin + cell;
  let d = "";
  for (let r = 0; r < 21; r++) {
    for (let c = 0; c < 21; c++) {
      if (grid[r][c]) {
        d += `M${(ox + c * cell).toFixed(2)} ${(oy + r * cell).toFixed(2)}h${cell.toFixed(2)}v${cell.toFixed(2)}h-${cell.toFixed(2)}z`;
      }
    }
  }
  return (
    <g opacity={opacity}>
      <rect x={x} y={y} width={size} height={size} rx={size * 0.09} fill={light} />
      <path d={d} fill={dark} shapeRendering="crispEdges" />
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* Icons                                                               */
/* ------------------------------------------------------------------ */

export type GlyphName =
  | "store"
  | "car"
  | "bag"
  | "scissors"
  | "sparkle"
  | "plus"
  | "bank"
  | "wrench"
  | "gov"
  | "pill"
  | "school"
  | "phone"
  | "user"
  | "check"
  | "clock"
  | "layers"
  | "copy"
  | "building"
  | "qr"
  | "arrow"
  | "queue";

export const Glyph: React.FC<{
  readonly name: GlyphName;
  readonly x: number;
  readonly y: number;
  readonly size?: number;
  readonly color?: string;
  readonly strokeWidth?: number;
}> = ({ name, x, y, size = 48, color = C.white, strokeWidth = 3.4 }) => {
  const s = size / 48;
  const common = {
    fill: "none",
    stroke: color,
    strokeWidth,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  let body: React.ReactNode = null;
  switch (name) {
    case "store":
      body = (
        <g {...common}>
          <path d="M7 18h34l-4-7H11z" />
          <path d="M11 18v21h26V18" />
          <path d="M18 39V28h12v11" />
          <path d="M7 18c0 3 4 4 8.5 1.5C19 22 23 22 24 19c1 3 5 3 8.5 0.5C36 22 41 21 41 18" />
        </g>
      );
      break;
    case "car":
      body = (
        <g {...common}>
          <path d="M6 31l4-10c1-3 3-4 6-4h16c3 0 5 1 6 4l4 10v8h-6" />
          <path d="M12 39H6v-8h36" />
          <circle cx={15} cy={39} r={4} />
          <circle cx={33} cy={39} r={4} />
          <path d="M16 21h16" />
        </g>
      );
      break;
    case "bag":
      body = (
        <g {...common}>
          <path d="M11 17h26l2 23H9z" />
          <path d="M18 17v-3a6 6 0 0 1 12 0v3" />
        </g>
      );
      break;
    case "scissors":
      body = (
        <g {...common}>
          <circle cx={13} cy={34} r={6} />
          <circle cx={13} cy={14} r={6} />
          <path d="M17.5 18.5L38 38M17.5 29.5L38 10" />
        </g>
      );
      break;
    case "sparkle":
      body = (
        <g {...common}>
          <path d="M24 8c1.5 9 5.5 13 16 16-10.5 3-14.5 7-16 16-1.5-9-5.5-13-16-16 10.5-3 14.5-7 16-16z" />
        </g>
      );
      break;
    case "plus":
      body = (
        <g {...common}>
          <rect x={9} y={9} width={30} height={30} rx={9} />
          <path d="M24 16v16M16 24h16" />
        </g>
      );
      break;
    case "bank":
      body = (
        <g {...common}>
          <path d="M7 17L24 8l17 9z" />
          <path d="M12 21v16M20 21v16M28 21v16M36 21v16" />
          <path d="M7 41h34M10 17h28" />
        </g>
      );
      break;
    case "wrench":
      body = (
        <g {...common}>
          <path d="M29 8a10 10 0 0 0-9 14L9 33a5 5 0 0 0 7 7l11-11a10 10 0 0 0 12-13l-6 6-6-2-2-6 6-6a10 10 0 0 0-2-8z" />
        </g>
      );
      break;
    case "gov":
      body = (
        <g {...common}>
          <path d="M8 41V20l16-10 16 10v21" />
          <path d="M16 41V27h16v14M24 27v14M24 10V5h8l-2 3 2 3h-8" />
          <path d="M6 41h36" />
        </g>
      );
      break;
    case "pill":
      body = (
        <g {...common}>
          <rect x={8} y={18} width={32} height={16} rx={8} transform="rotate(-35 24 26)" />
          <path d="M13 31l15-15" />
        </g>
      );
      break;
    case "school":
      body = (
        <g {...common}>
          <path d="M5 17L24 8l19 9-19 9z" />
          <path d="M12 22v10c0 4 24 4 24 0V22M38 20v13" />
        </g>
      );
      break;
    case "phone":
      body = (
        <g {...common}>
          <rect x={15} y={7} width={18} height={34} rx={4} />
          <path d="M22 35h4M9 14c-2 5-2 9 0 14M38 12c2 5 2 11 0 16" />
        </g>
      );
      break;
    case "user":
      body = (
        <g {...common}>
          <circle cx={24} cy={16} r={7} />
          <path d="M10 40c1-9 6-13 14-13s13 4 14 13" />
        </g>
      );
      break;
    case "check":
      body = <path d="M10 25l9 9 19-21" {...common} strokeWidth={strokeWidth + 0.8} />;
      break;
    case "clock":
      body = (
        <g {...common}>
          <circle cx={24} cy={24} r={16} />
          <path d="M24 15v10l7 4" />
        </g>
      );
      break;
    case "layers":
      body = (
        <g {...common}>
          <path d="M24 8L6 18l18 10 18-10z" />
          <path d="M6 26l18 10 18-10M6 33l18 10 18-10" />
        </g>
      );
      break;
    case "copy":
      body = (
        <g {...common}>
          <rect x={9} y={9} width={24} height={24} rx={6} />
          <path d="M17 39h16a6 6 0 0 0 6-6V17" />
        </g>
      );
      break;
    case "building":
      body = (
        <g {...common}>
          <rect x={10} y={8} width={28} height={34} rx={4} />
          <path d="M18 16h4M26 16h4M18 24h4M26 24h4M18 32h4M26 32h4M24 42V34" />
        </g>
      );
      break;
    case "qr":
      body = (
        <g {...common}>
          <rect x={8} y={8} width={12} height={12} rx={2} />
          <rect x={28} y={8} width={12} height={12} rx={2} />
          <rect x={8} y={28} width={12} height={12} rx={2} />
          <path d="M28 28h5v5h-5zM35 35h5v5h-5zM28 36v4M36 28h4" />
        </g>
      );
      break;
    case "arrow":
      body = (
        <g {...common}>
          <path d="M8 24h32M29 13l11 11-11 11" />
        </g>
      );
      break;
    case "queue":
      body = (
        <g {...common}>
          <circle cx={10} cy={13} r={4} />
          <circle cx={10} cy={24} r={4} />
          <circle cx={10} cy={35} r={4} />
          <path d="M20 13h20M20 24h15M20 35h10" />
        </g>
      );
      break;
  }
  return <g transform={`translate(${x} ${y}) scale(${s})`}>{body}</g>;
};

export const IconBadge: React.FC<{
  readonly name: GlyphName;
  readonly x: number;
  readonly y: number;
  readonly size?: number;
  readonly color?: string;
  readonly fill?: string;
  readonly stroke?: string;
  readonly shape?: "circle" | "square";
}> = ({ name, x, y, size = 64, color = C.teal, fill = "rgba(25,211,197,0.12)", stroke = "rgba(25,211,197,0.4)", shape = "circle" }) => (
  <g>
    {shape === "circle" ? (
      <circle cx={x + size / 2} cy={y + size / 2} r={size / 2} fill={fill} stroke={stroke} strokeWidth={2} />
    ) : (
      <rect x={x} y={y} width={size} height={size} rx={size * 0.26} fill={fill} stroke={stroke} strokeWidth={2} />
    )}
    <Glyph name={name} x={x + size * 0.22} y={y + size * 0.22} size={size * 0.56} color={color} />
  </g>
);

/* ------------------------------------------------------------------ */
/* Cursor                                                              */
/* ------------------------------------------------------------------ */

export const Cursor: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly scale?: number;
  readonly opacity?: number;
  readonly pressed?: number;
  readonly ripple?: number;
}> = ({ x, y, scale = 1.5, opacity = 1, pressed = 0, ripple = 0 }) => (
  <g transform={`translate(${x} ${y}) scale(${scale * (pressed > 0 ? 1 - 0.12 * pressed : 1)})`} opacity={opacity}>
    {ripple > 0 && ripple < 1 ? (
      <circle cx={4} cy={4} r={10 + ripple * 46} fill="none" stroke={C.teal} strokeWidth={4 * (1 - ripple)} opacity={1 - ripple} />
    ) : null}
    <path d="M0 0L0 34L9 26L15 40L22 37L16 23L28 22Z" fill={C.white} stroke="#04101E" strokeWidth={3.2} strokeLinejoin="round" />
  </g>
);

/* ------------------------------------------------------------------ */
/* Phone frame                                                         */
/* ------------------------------------------------------------------ */

export const Phone: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly children?: React.ReactNode;
}> = ({ x, y, w, h, children }) => {
  const bezel = w * 0.045;
  const screenX = x + bezel;
  const screenY = y + bezel;
  const screenW = w - 2 * bezel;
  const screenH = h - 2 * bezel;
  return (
    <g>
      <rect x={x} y={y + 18} width={w} height={h} rx={w * 0.14} fill="#020812" opacity={0.55} />
      <rect x={x} y={y} width={w} height={h} rx={w * 0.14} fill="#0B1626" stroke="#2C5B86" strokeWidth={5} />
      <rect x={x + 7} y={y + 7} width={w - 14} height={h - 14} rx={w * 0.12} fill="#040C17" />
      <clipPath id={`phone-clip-${Math.round(x)}-${Math.round(y)}`}>
        <rect x={screenX} y={screenY} width={screenW} height={screenH} rx={w * 0.1} />
      </clipPath>
      <g clipPath={`url(#phone-clip-${Math.round(x)}-${Math.round(y)})`}>
        <rect x={screenX} y={screenY} width={screenW} height={screenH} fill="#081A30" />
        {children}
      </g>
      <rect x={x + w * 0.36} y={y + 16} width={w * 0.28} height={h * 0.024} rx={h * 0.012} fill="#020812" />
      <rect x={x + w * 0.3} y={y + h - 26} width={w * 0.4} height={7} rx={3.5} fill="#F7FBFF" opacity={0.35} />
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* Actor wrapper around shared CharacterActor                          */
/* ------------------------------------------------------------------ */

export const Actor: React.FC<{
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly scale?: number;
  readonly pose?: string;
  readonly expression?: string;
  readonly motion?: string;
  readonly facing?: "left" | "right";
  readonly motionStartFrame?: number;
  readonly motionDurationInFrames?: number;
  readonly opacity?: number;
  readonly dx?: number;
  readonly dy?: number;
  readonly highlight?: boolean;
}> = ({
  id,
  x,
  y,
  scale = 2,
  pose,
  expression,
  motion,
  facing = "right",
  motionStartFrame,
  motionDurationInFrames,
  opacity = 1,
  dx = 0,
  dy = 0,
  highlight = false,
}) => {
  const { runtime, production, frame, fps, durationInFrames, shotId } = useScene();
  if (production.characters[id] === undefined) {
    return null;
  }
  const placement: CharacterPlacement = {
    characterId: id,
    x: x + dx,
    y: y + dy,
    scale,
    pose,
    expression,
    motion,
    facing,
    motionStartFrame,
    motionDurationInFrames,
    opacity,
  };
  return (
    <CharacterActor
      runtime={runtime}
      production={production}
      placement={placement}
      frame={frame}
      fps={fps}
      shotDurationInFrames={durationInFrames}
      highlight={highlight}
      seed={(shotId.length + id.length) * 0.137}
    />
  );
};

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

export const Tag: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly label: string;
  readonly size?: number;
  readonly color?: string;
  readonly fill?: string;
  readonly stroke?: string;
  readonly padX?: number;
  readonly h?: number;
  readonly weight?: number;
  readonly right?: boolean;
}> = ({ x, y, label, size = 20, color = C.white, fill = "rgba(7,20,38,0.78)", stroke = "rgba(157,180,204,0.3)", padX = 16, h = 40, weight = 700, right = false }) => {
  const w = label.length * size * 0.58 + padX * 2;
  const px = right ? x - w : x;
  return (
    <g>
      <rect x={px} y={y} width={w} height={h} rx={h / 2} fill={fill} stroke={stroke} strokeWidth={1.5} />
      <text x={px + w / 2} y={y + h / 2 + size * 0.35} textAnchor="middle" fontFamily={FONT} fontSize={size} fontWeight={weight} fill={color}>
        {label}
      </text>
    </g>
  );
};

export const Divider: React.FC<{ readonly x1: number; readonly x2: number; readonly y: number; readonly opacity?: number }> = ({ x1, x2, y, opacity = 0.16 }) => (
  <line x1={x1} x2={x2} y1={y} y2={y} stroke="#9BD8FF" strokeWidth={1.5} opacity={opacity} />
);

export const Label: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly size?: number;
  readonly color?: string;
  readonly weight?: number;
  readonly anchor?: "start" | "middle" | "end";
  readonly spacing?: number;
  readonly opacity?: number;
  readonly family?: string;
}> = ({ x, y, text, size = 22, color = C.white, weight = 600, anchor = "start", spacing = 0, opacity = 1, family = FONT }) => (
  <text x={x} y={y} textAnchor={anchor} fontFamily={family} fontSize={size} fontWeight={weight} fill={color} letterSpacing={spacing} opacity={opacity}>
    {text}
  </text>
);

export { MONO, ramp, clamp, W, H };
