import React from "react";
import {
  C,
  FONT_STACK,
  PLATFORM_H,
  PLATFORM_W,
  RIG,
  RigState,
  SYRINGE_H,
  SYRINGE_NOZZLE,
  SYRINGE_W,
  clamp,
  lerp,
} from "./theme";

const RT = FONT_STACK;

/* ------------------------------------------------------------------ */
/* Shared SVG defs                                                     */
/* ------------------------------------------------------------------ */
export const Defs: React.FC = () => (
  <defs>
    <linearGradient id="hlSky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={C.skyTop} />
      <stop offset="55%" stopColor={C.skyMid} />
      <stop offset="100%" stopColor={C.skyLow} />
    </linearGradient>
    <radialGradient id="hlWallGlow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0%" stopColor="#FFF7DF" stopOpacity="0.9" />
      <stop offset="50%" stopColor="#FFF1CF" stopOpacity="0.35" />
      <stop offset="100%" stopColor="#FFF1CF" stopOpacity="0" />
    </radialGradient>
    <linearGradient id="hlTable" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#DDb483" />
      <stop offset="35%" stopColor={C.tableTop} />
      <stop offset="100%" stopColor={C.tableDark} />
    </linearGradient>
    <linearGradient id="hlTableShade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#102331" stopOpacity="0" />
      <stop offset="48%" stopColor="#102331" stopOpacity="0.08" />
      <stop offset="100%" stopColor="#0A1620" stopOpacity="0.42" />
    </linearGradient>
    <linearGradient id="hlCardTop" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0%" stopColor={C.cardLight} />
      <stop offset="50%" stopColor={C.cardMid} />
      <stop offset="100%" stopColor={C.card} />
    </linearGradient>
    <linearGradient id="hlCardSide" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#D39B61" />
      <stop offset="100%" stopColor="#A9703C" />
    </linearGradient>
    <linearGradient id="hlCardSideDark" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={C.cardDark} />
      <stop offset="100%" stopColor={C.cardDeep} />
    </linearGradient>
    <linearGradient id="hlWoodBar" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#F8D8A2" />
      <stop offset="45%" stopColor={C.wood} />
      <stop offset="100%" stopColor="#B47B42" />
    </linearGradient>
    <linearGradient id="hlWoodBarDark" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#E2B272" />
      <stop offset="55%" stopColor="#BC8449" />
      <stop offset="100%" stopColor="#93602F" />
    </linearGradient>
    <linearGradient id="hlMetal" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#F6FAFC" />
      <stop offset="45%" stopColor={C.steel} />
      <stop offset="100%" stopColor={C.steelDark} />
    </linearGradient>
    <linearGradient id="hlSteelRed" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stopColor={C.orangeLight} />
      <stop offset="100%" stopColor={C.orangeDark} />
    </linearGradient>
    <linearGradient id="hlOrange" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={C.orangeLight} />
      <stop offset="100%" stopColor={C.orange} />
    </linearGradient>
    <linearGradient id="hlTeal" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={C.tealLight} />
      <stop offset="100%" stopColor={C.teal} />
    </linearGradient>
    <linearGradient id="hlGreen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={C.greenLight} />
      <stop offset="100%" stopColor={C.green} />
    </linearGradient>
    <linearGradient id="hlPlastic" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
      <stop offset="48%" stopColor="#E7F8FD" stopOpacity="0.82" />
      <stop offset="100%" stopColor="#BCE4F0" stopOpacity="0.86" />
    </linearGradient>
    <linearGradient id="hlWater" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#B5ECFB" />
      <stop offset="45%" stopColor="#4CBCE8" />
      <stop offset="100%" stopColor="#1E83B4" />
    </linearGradient>
    <linearGradient id="hlWaterH" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="#8ADBF6" />
      <stop offset="55%" stopColor="#35ACDD" />
      <stop offset="100%" stopColor="#1E83B4" />
    </linearGradient>
    <linearGradient id="hlPlatform" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#F8D6A2" />
      <stop offset="55%" stopColor={C.card} />
      <stop offset="100%" stopColor={C.cardDark} />
    </linearGradient>
    <linearGradient id="hlCar" x1="0" y1="0" x2="0.2" y2="1">
      <stop offset="0%" stopColor={C.carLight} />
      <stop offset="42%" stopColor={C.car} />
      <stop offset="100%" stopColor={C.carDark} />
    </linearGradient>
    <linearGradient id="hlGlass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stopColor="#E9FAFF" />
      <stop offset="55%" stopColor={C.carGlass} />
      <stop offset="100%" stopColor="#59B6D5" />
    </linearGradient>
    <linearGradient id="hlFlatWater" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#B6EEFC" />
      <stop offset="55%" stopColor="#4FBBE6" />
      <stop offset="100%" stopColor="#2389B9" />
    </linearGradient>
    <linearGradient id="hlSkin" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#F8C7A4" />
      <stop offset="100%" stopColor="#E3A37B" />
    </linearGradient>

    <radialGradient id="hlBlueprintBg" cx="0.5" cy="0.42" r="0.75">
      <stop offset="0%" stopColor="#214A7A" />
      <stop offset="52%" stopColor={C.blueprint} />
      <stop offset="100%" stopColor="#081525" />
    </radialGradient>
    <radialGradient id="hlGlowCyan" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0%" stopColor={C.cyanSoft} stopOpacity="0.75" />
      <stop offset="42%" stopColor={C.cyan} stopOpacity="0.28" />
      <stop offset="100%" stopColor={C.cyan} stopOpacity="0" />
    </radialGradient>
    <radialGradient id="hlGlowWarm" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0%" stopColor="#FFE8AE" stopOpacity="0.8" />
      <stop offset="48%" stopColor={C.orangeLight} stopOpacity="0.25" />
      <stop offset="100%" stopColor={C.orangeLight} stopOpacity="0" />
    </radialGradient>
    <radialGradient id="hlHeroBg" cx="0.5" cy="0.43" r="0.8">
      <stop offset="0%" stopColor="#1D5768" />
      <stop offset="38%" stopColor="#10374E" />
      <stop offset="78%" stopColor="#0B2035" />
      <stop offset="100%" stopColor="#07131F" />
    </radialGradient>
    <linearGradient id="hlHeroFloor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#1B4A5B" />
      <stop offset="100%" stopColor="#07141F" />
    </linearGradient>
    <linearGradient id="hlBeam" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#B6F4FF" stopOpacity="0.34" />
      <stop offset="100%" stopColor="#B6F4FF" stopOpacity="0.02" />
    </linearGradient>
    <radialGradient id="hlCylinderShade" cx="0.35" cy="0.25" r="0.9">
      <stop offset="0%" stopColor="#3479A8" />
      <stop offset="50%" stopColor="#1C5B85" />
      <stop offset="100%" stopColor="#103D5E" />
    </radialGradient>
    <radialGradient id="hlPistonFace" cx="0.35" cy="0.3" r="0.8">
      <stop offset="0%" stopColor="#F7FCFF" />
      <stop offset="60%" stopColor="#A7D8F2" />
      <stop offset="100%" stopColor="#5DA3C9" />
    </radialGradient>

    <filter id="hlSoftShadow" x="-30%" y="-30%" width="160%" height="180%">
      <feDropShadow dx="0" dy="12" stdDeviation="14" floodColor="#132936" floodOpacity="0.26" />
    </filter>
    <filter id="hlSmallShadow" x="-30%" y="-30%" width="160%" height="180%">
      <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#132936" floodOpacity="0.24" />
    </filter>
    <filter id="hlGlowFilter" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="10" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>
);

/* ------------------------------------------------------------------ */
/* Backgrounds                                                         */
/* ------------------------------------------------------------------ */
export const WorkshopBg: React.FC = () => (
  <g>
    <rect x={0} y={0} width={1080} height={1920} fill="url(#hlSky)" />
    <circle cx={840} cy={210} r={470} fill="url(#hlWallGlow)" />
    {/* pegboard dots, subtle */}
    {Array.from({ length: 6 }, (_, r) =>
      Array.from({ length: 12 }, (_, c) => (
        <circle
          key={`dot-${r}-${c}`}
          cx={70 + c * 86 + (r % 2) * 20}
          cy={60 + r * 86}
          r={4.2}
          fill={C.wallDot}
          opacity={0.32}
        />
      )),
    )}
    {/* soft workshop shelf lines */}
    <path d="M 0 520 L 1080 520" stroke="#B0D4D6" strokeWidth={4} opacity={0.35} />
    <path d="M 0 536 L 1080 536" stroke="#FFFFFF" strokeWidth={4} opacity={0.35} />
    {/* workbench top */}
    <rect x={0} y={1060} width={1080} height={860} fill="url(#hlTable)" />
    <rect x={0} y={1060} width={1080} height={14} fill="#F2D3A6" opacity={0.75} />
    <rect x={0} y={1074} width={1080} height={9} fill="#845A34" opacity={0.35} />
    <path d="M 0 1210 Q 260 1196 540 1212 T 1080 1202" stroke="#B98B5D" strokeWidth={4} fill="none" opacity={0.45} />
    <path d="M 0 1380 Q 300 1362 620 1382 T 1080 1372" stroke="#A97A4C" strokeWidth={4} fill="none" opacity={0.4} />
    <path d="M 0 1580 Q 280 1560 580 1584 T 1080 1572" stroke="#A97A4C" strokeWidth={4} fill="none" opacity={0.35} />
    <path d="M 640 1120 q 70 -10 140 0 M 760 1260 q 52 -8 104 0 M 120 1320 q 60 -8 120 0" stroke="#9F7348" strokeWidth={3.5} fill="none" opacity={0.35} />
    <circle cx={210} cy={1430} r={24} fill="none" stroke="#9F7348" strokeWidth={3.5} opacity={0.3} />
    <path d="M 190 1430 q 20 -14 40 0 q -20 14 -40 0" fill="none" stroke="#9F7348" strokeWidth={3} opacity={0.3} />
    {/* darken lower zone for readable captions */}
    <rect x={0} y={1120} width={1080} height={800} fill="url(#hlTableShade)" />
  </g>
);

export const BlueprintBg: React.FC<{ frame: number }> = ({ frame }) => (
  <g>
    <rect x={0} y={0} width={1080} height={1920} fill="url(#hlBlueprintBg)" />
    {/* blueprint grid */}
    <g opacity={0.42}>
      {Array.from({ length: 15 }, (_, i) => (
        <line key={`gv${i}`} x1={i * 80} y1={0} x2={i * 80} y2={1920} stroke={C.blueGrid} strokeWidth={i % 4 === 0 ? 2.6 : 1.3} />
      ))}
      {Array.from({ length: 25 }, (_, i) => (
        <line key={`gh${i}`} x1={0} y1={i * 80} x2={1080} y2={i * 80} stroke={C.blueGrid} strokeWidth={i % 4 === 0 ? 2.6 : 1.3} />
      ))}
    </g>
    <circle cx={540} cy={760} r={500} fill="url(#hlGlowCyan)" opacity={0.5} />
    {/* circuit-like drafting corner marks */}
    <g stroke={C.cyan} strokeWidth={3} fill="none" opacity={0.4}>
      <path d="M 44 60 L 44 44 L 102 44 M 978 44 L 1036 44 L 1036 60" />
      <path d="M 44 1780 L 44 1860 L 120 1860 M 960 1860 L 1036 1860 L 1036 1780" />
    </g>
    <g fill={C.cyanSoft} opacity={0.16 + 0.08 * Math.sin(frame / 22)}>
      <circle cx={120} cy={420} r={4} />
      <circle cx={950} cy={520} r={5} />
      <circle cx={180} cy={910} r={4} />
      <circle cx={900} cy={980} r={4} />
      <circle cx={310} cy={250} r={3} />
    </g>
  </g>
);

export const HeroBg: React.FC<{ frame: number }> = ({ frame }) => (
  <g>
    <rect x={0} y={0} width={1080} height={1920} fill="url(#hlHeroBg)" />
    {/* spotlight cone */}
    <path d="M 250 0 L 830 0 L 1040 1180 L 40 1180 Z" fill="url(#hlBeam)" opacity={0.6} />
    <circle cx={540} cy={760} r={430} fill="url(#hlGlowCyan)" opacity={0.33} />
    <circle cx={820} cy={330} r={330} fill="url(#hlGlowWarm)" opacity={0.32} />
    {/* stage floor */}
    <rect x={0} y={1050} width={1080} height={870} fill="url(#hlHeroFloor)" />
    <ellipse cx={540} cy={1080} rx={620} ry={90} fill={C.cyan} opacity={0.12} />
    <path d="M 0 1050 L 1080 1050" stroke={C.cyan} strokeWidth={4} opacity={0.35} />
    <path d="M 0 1080 L 1080 1080" stroke={C.cyan} strokeWidth={2} opacity={0.16} />
    {/* vertical rays */}
    {Array.from({ length: 10 }, (_, i) => (
      <line
        key={i}
        x1={90 + i * 100}
        y1={0}
        x2={-40 + i * 126}
        y2={1050}
        stroke={C.cyanSoft}
        strokeWidth={1.5}
        opacity={0.07 + 0.03 * Math.sin(frame / 24 + i)}
      />
    ))}
    <rect x={0} y={1320} width={1080} height={600} fill="#05101A" opacity={0.42} />
  </g>
);

/* ------------------------------------------------------------------ */
/* Small reusable UI / decoration                                      */
/* ------------------------------------------------------------------ */
export const Sparkle: React.FC<{
  x: number;
  y: number;
  size?: number;
  opacity: number;
  rot?: number;
  color?: string;
}> = ({ x, y, size = 30, opacity, rot = 0, color = "#FFFFFF" }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`} opacity={opacity}>
    <path
      d={`M 0 ${-size} Q ${size * 0.16} ${-size * 0.16} ${size} 0 Q ${size * 0.16} ${size * 0.16} 0 ${size} Q ${-size * 0.16} ${size * 0.16} ${-size} 0 Q ${-size * 0.16} ${-size * 0.16} 0 ${-size} Z`}
      fill={color}
    />
  </g>
);

export const StarBadge: React.FC<{ x: number; y: number; r: number; color?: string; opacity?: number }> = ({
  x,
  y,
  r,
  color = C.yellow,
  opacity = 1,
}) => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? r : r * 0.45;
    const a = (-90 + i * 36) * (Math.PI / 180);
    pts.push(`${x + rr * Math.cos(a)},${y + rr * Math.sin(a)}`);
  }
  return <polygon points={pts.join(" ")} fill={color} opacity={opacity} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />;
};

export const Tag: React.FC<{
  x: number;
  y: number;
  text: string;
  tone?: "dark" | "light" | "orange" | "teal" | "blue" | "yellow" | "green" | "ghost" | "night";
  fontSize?: number;
  opacity?: number;
  rotate?: number;
  scale?: number;
}> = ({ x, y, text, tone = "dark", fontSize = 28, opacity = 1, rotate = 0, scale = 1 }) => {
  const palette: Record<string, { fill: string; color: string; stroke: string }> = {
    dark: { fill: C.ink, color: "#FFFFFF", stroke: C.ink },
    light: { fill: C.cream, color: C.ink, stroke: C.cardEdge },
    orange: { fill: C.orange, color: "#FFFFFF", stroke: C.orangeDark },
    teal: { fill: C.teal, color: "#FFFFFF", stroke: C.tealDark },
    blue: { fill: C.water, color: "#FFFFFF", stroke: C.waterDeep },
    yellow: { fill: C.yellow, color: C.ink, stroke: "#C18B22" },
    green: { fill: C.green, color: "#FFFFFF", stroke: "#1E7045" },
    ghost: { fill: "none", color: C.cyanSoft, stroke: C.cyan },
    night: { fill: "#17385C", color: C.navyText, stroke: C.cyan },
  };
  const p = palette[tone] ?? palette.dark;
  const w = text.length * fontSize * 0.59 + fontSize * 1.25;
  const h = fontSize * 1.72;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} opacity={opacity}>
      <rect x={-w / 2} y={-h / 2 + 5} width={w} height={h} rx={h * 0.48} fill="#0B1B26" opacity={0.18} />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h * 0.48} fill={p.fill} stroke={p.stroke} strokeWidth={3.5} />
      <text
        x={0}
        y={fontSize * 0.35}
        textAnchor="middle"
        fontFamily={RT}
        fontWeight={700}
        fontSize={fontSize}
        fill={p.color}
        letterSpacing={0.5}
      >
        {text}
      </text>
    </g>
  );
};

export const SceneHeader: React.FC<{ n: string; title: string; dark?: boolean; opacity?: number }> = ({
  n,
  title,
  dark = false,
  opacity = 1,
}) => (
  <g transform="translate(64 96)" opacity={opacity}>
    <rect x={3} y={7} width={86} height={86} rx={24} fill="#07121A" opacity={0.22} />
    <rect x={0} y={0} width={86} height={86} rx={24} fill="url(#hlOrange)" stroke={C.orangeDark} strokeWidth={4} />
    <text x={43} y={58} textAnchor="middle" fontFamily={RT} fontWeight={700} fontSize={42} fill="#FFFFFF">
      {n}
    </text>
    <text
      x={108}
      y={28}
      fontFamily={RT}
      fontWeight={600}
      fontSize={24}
      fill={dark ? C.cyanSoft : C.teal}
      letterSpacing={3.2}
    >
      DIY HYDRAULIC LIFT
    </text>
    <text
      x={106}
      y={92}
      fontFamily={RT}
      fontWeight={700}
      fontSize={58}
      fill={dark ? C.navyText : C.ink}
      letterSpacing={0.5}
    >
      {title}
    </text>
    <path d="M 108 110 L 214 110" stroke={dark ? C.cyan : C.orange} strokeWidth={7} strokeLinecap="round" />
  </g>
);

export const Arrow: React.FC<{
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color?: string;
  width?: number;
  opacity?: number;
  head?: number;
}> = ({ x1, y1, x2, y2, color = C.orange, width = 9, opacity = 1, head = 20 }) => {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const bx = x2 - Math.cos(ang) * head;
  const by = y2 - Math.sin(ang) * head;
  const left = { x: bx + Math.cos(ang + Math.PI / 2) * head * 0.62, y: by + Math.sin(ang + Math.PI / 2) * head * 0.62 };
  const right = { x: bx + Math.cos(ang - Math.PI / 2) * head * 0.62, y: by + Math.sin(ang - Math.PI / 2) * head * 0.62 };
  return (
    <g opacity={opacity}>
      <line x1={x1} y1={y1} x2={bx} y2={by} stroke={color} strokeWidth={width} strokeLinecap="round" />
      <polygon points={`${x2},${y2} ${left.x},${left.y} ${right.x},${right.y}`} fill={color} strokeLinejoin="round" stroke={color} strokeWidth={3} />
    </g>
  );
};

export const CheckMark: React.FC<{ x: number; y: number; r?: number; color?: string; opacity?: number }> = ({
  x,
  y,
  r = 28,
  color = C.green,
  opacity = 1,
}) => (
  <g transform={`translate(${x} ${y})`} opacity={opacity}>
    <circle r={r} fill={color} stroke="#FFFFFF" strokeWidth={Math.max(4, r * 0.16)} />
    <path
      d={`M ${-r * 0.42} 0 L ${-r * 0.1} ${r * 0.34} L ${r * 0.48} ${-r * 0.34}`}
      fill="none"
      stroke="#FFFFFF"
      strokeWidth={Math.max(5, r * 0.2)}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </g>
);

export const ForceArrow: React.FC<{
  x: number;
  y: number;
  length: number;
  direction?: "up" | "down" | "left" | "right";
  color?: string;
  label?: string;
  opacity?: number;
}> = ({ x, y, length, direction = "down", color = C.orange, label, opacity = 1 }) => {
  const dx = direction === "right" ? length : direction === "left" ? -length : 0;
  const dy = direction === "down" ? length : direction === "up" ? -length : 0;
  return (
    <g opacity={opacity}>
      <Arrow x1={x} y1={y} x2={x + dx} y2={y + dy} color={color} width={14} head={30} />
      {label ? (
        <text
          x={x + (direction === "left" ? -42 : direction === "right" ? 42 : 30)}
          y={y + (direction === "up" ? -length * 0.5 : direction === "down" ? length * 0.6 : 10)}
          fontFamily={RT}
          fontWeight={700}
          fontSize={36}
          fill={color}
          textAnchor={direction === "left" ? "end" : "start"}
        >
          {label}
        </text>
      ) : null}
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* S1 material mini-illustrations                                      */
/* ------------------------------------------------------------------ */
export const CardboardStackIcon: React.FC<{ x: number; y: number; scale?: number; frame?: number }> = ({
  x,
  y,
  scale = 1,
  frame = 0,
}) => (
  <g transform={`translate(${x} ${y}) scale(${scale}) rotate(-4 0 0)`}>
    {[2, 1, 0].map((i) => (
      <g key={i} transform={`translate(${i * 7} ${-i * 15})`}>
        <rect x={-105} y={-20} width={210} height={128} rx={9} fill={i === 0 ? "url(#hlCardTop)" : "url(#hlCardSide)"} stroke={C.cardEdge} strokeWidth={5} />
        <path d={`M -92 -8 L 92 -8`} stroke="#FBE2BC" strokeWidth={4} opacity={0.55} />
        <path d={`M -100 72 q 16 8 32 0 t 32 0 t 32 0 t 32 0 t 32 0 t 32 0`} fill="none" stroke={C.cardDeep} strokeWidth={3.5} opacity={0.35} />
      </g>
    ))}
    <g opacity={0.55 + 0.25 * Math.sin(frame / 8)} transform="translate(135 -45)">
      <path d="M 0 -18 L 20 0 L 0 18" fill="none" stroke={C.orange} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M -18 -18 L 2 0 L -18 18" fill="none" stroke={C.orange} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" opacity={0.55} />
    </g>
  </g>
);

export const WoodStripsIcon: React.FC<{ x: number; y: number; scale?: number }> = ({ x, y, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <g transform="rotate(-17)">
      <rect x={-125} y={-15} width={250} height={30} rx={15} fill="url(#hlWoodBar)" stroke={C.woodEdge} strokeWidth={5} />
      <circle cx={-98} cy={0} r={7} fill={C.cream} stroke={C.woodEdge} strokeWidth={3} />
      <circle cx={98} cy={0} r={7} fill={C.cream} stroke={C.woodEdge} strokeWidth={3} />
      <path d="M -60 -5 q 36 -6 70 0 M 12 6 q 32 -5 62 0" fill="none" stroke="#A26B33" strokeWidth={3} opacity={0.5} />
    </g>
    <g transform="rotate(17)">
      <rect x={-125} y={-15} width={250} height={30} rx={15} fill="url(#hlWoodBarDark)" stroke={C.woodEdge} strokeWidth={5} />
      <circle cx={-98} cy={0} r={7} fill={C.cream} stroke={C.woodEdge} strokeWidth={3} />
      <circle cx={98} cy={0} r={7} fill={C.cream} stroke={C.woodEdge} strokeWidth={3} />
      <path d="M -60 5 q 36 6 70 0 M 12 -6 q 32 5 62 0" fill="none" stroke="#8E602F" strokeWidth={3} opacity={0.5} />
    </g>
    <circle cx={0} cy={0} r={14} fill="url(#hlMetal)" stroke={C.ink} strokeWidth={4} />
    <circle cx={0} cy={0} r={4.5} fill={C.ink} />
  </g>
);

export const SyringeArt: React.FC<{
  x: number;
  y: number;
  w?: number;
  h?: number;
  fill?: number;
  flipped?: boolean;
  rodLen?: number;
  opacity?: number;
  uid: string;
  bubbles?: number;
  frame?: number;
  showTicks?: boolean;
}> = ({
  x,
  y,
  w = SYRINGE_W,
  h = SYRINGE_H,
  fill = 0.5,
  flipped = false,
  rodLen = SYRINGE_W * 0.55,
  opacity = 1,
  uid,
  bubbles = 0,
  frame = 0,
  showTicks = true,
}) => {
  const f = clamp(fill);
  const inner = w - 16;
  const fillW = Math.max(0, (w - 16) * f);
  const pistonX = 8 + f * inner;
  const tailX = pistonX + rodLen;
  const r = h * 0.3;
  return (
    <g
      transform={flipped ? `translate(${x + w} ${y}) scale(-1 1)` : `translate(${x} ${y})`}
      opacity={opacity}
      filter="url(#hlSmallShadow)"
    >
      <defs>
        <clipPath id={`hlBarrel-${uid}`}>
          <rect x={0} y={-h / 2} width={w} height={h} rx={r} />
        </clipPath>
        <clipPath id={`hlWater-${uid}`}>
          <rect x={8} y={-h / 2 + 5} width={fillW} height={h - 10} rx={Math.max(2, r - 5)} />
        </clipPath>
      </defs>
      {/* nozzle */}
      <path
        d={`M -${SYRINGE_NOZZLE} ${-h * 0.1} L -18 ${-h * 0.22} L 0 ${-h * 0.27} L 0 ${h * 0.27} L -18 ${h * 0.22} L -${SYRINGE_NOZZLE} ${h * 0.1} Q -${SYRINGE_NOZZLE + 6} 0 -${SYRINGE_NOZZLE} ${-h * 0.1} Z`}
        fill="url(#hlPlastic)"
        stroke={C.glassEdge}
        strokeWidth={5}
        strokeLinejoin="round"
      />
      {f > 0.02 ? (
        <path
          d={`M -${SYRINGE_NOZZLE - 2} ${-h * 0.045} L -12 ${-h * 0.13} L 0 ${-h * 0.17} L 0 ${h * 0.17} L -12 ${h * 0.13} L -${SYRINGE_NOZZLE - 2} ${h * 0.045} Z`}
          fill={C.water}
          opacity={0.82}
        />
      ) : null}
      <rect x={-8} y={-h * 0.28} width={12} height={h * 0.56} rx={5} fill={C.steel} stroke={C.glassEdge} strokeWidth={3.5} />
      {/* finger flange */}
      <rect x={w - 6} y={-h * 0.6} width={15} height={h * 1.2} rx={7} fill={C.steelLight} stroke={C.glassEdge} strokeWidth={4} />
      {/* plunger rod + thumb rest (behind barrel glass) */}
      <rect x={pistonX} y={-6} width={Math.max(1, rodLen)} height={12} rx={4} fill={C.steelLight} stroke={C.glassEdge} strokeWidth={3.5} />
      <rect x={tailX} y={-h * 0.46} width={16} height={h * 0.92} rx={8} fill="url(#hlMetal)" stroke={C.glassEdge} strokeWidth={4} />
      <path d={`M ${tailX + 5} ${-h * 0.3} L ${tailX + 5} ${h * 0.3}`} stroke="#FFFFFF" strokeWidth={3} opacity={0.6} />
      {/* empty barrel */}
      <rect x={0} y={-h / 2} width={w} height={h} rx={r} fill="url(#hlPlastic)" stroke={C.glassEdge} strokeWidth={5.5} />
      {/* water */}
      <g clipPath={`url(#hlBarrel-${uid})`}>
        {fillW > 1 ? (
          <>
            <rect x={6} y={-h / 2 + 4} width={fillW + 2} height={h - 8} fill="url(#hlWaterH)" />
            <ellipse cx={8 + fillW} cy={0} rx={8} ry={h / 2 - 8} fill="#A7E8FA" opacity={0.85} stroke={C.water} strokeWidth={3} />
            <path
              d={`M ${12} ${-h / 2 + 12} L ${Math.max(14, 8 + fillW - 10)} ${-h / 2 + 12}`}
              stroke="#FFFFFF"
              strokeWidth={4}
              opacity={0.55}
              strokeLinecap="round"
            />
            <path
              d={`M ${14} ${h / 2 - 15} q ${Math.max(12, fillW * 0.35)} -7 ${Math.max(20, fillW * 0.7)} 0`}
              stroke="#D5F4FD"
              strokeWidth={3}
              fill="none"
              opacity={0.5}
            />
          </>
        ) : null}
        {bubbles > 0 && fillW > 14 ? (
          <g clipPath={`url(#hlWater-${uid})`}>
            {Array.from({ length: bubbles }, (_, i) => {
              const seed = i * 1.37 + 0.4;
              const speed = 0.016 + i * 0.003;
              const yy = ((frame * speed + seed) % 1) * (h - 20) - (h - 20) / 2;
              const xx = 14 + ((i * 37 + frame * 0.18) % Math.max(18, fillW - 20));
              const rr = 4.5 + (i % 3) * 1.8;
              return (
                <g key={i}>
                  <circle cx={xx} cy={yy} r={rr} fill="#DFF7FE" fillOpacity={0.45} stroke="#E9FBFF" strokeWidth={2} />
                  <circle cx={xx - rr * 0.3} cy={yy - rr * 0.3} r={rr * 0.28} fill="#FFFFFF" opacity={0.8} />
                </g>
              );
            })}
          </g>
        ) : null}
        {/* measurement ticks */}
        {showTicks
          ? Array.from({ length: 9 }, (_, i) => {
              const tx = 8 + ((i + 1) * (w - 16)) / 10;
              return (
                <g key={i}>
                  <line x1={tx} y1={-h / 2 + 6} x2={tx} y2={-h / 2 + (i % 2 === 0 ? 22 : 17)} stroke={C.glassEdge} strokeWidth={2.6} opacity={0.6} />
                  <line x1={tx} y1={h / 2 - 6} x2={tx} y2={h / 2 - (i % 2 === 0 ? 20 : 15)} stroke={C.glassEdge} strokeWidth={2.6} opacity={0.5} />
                </g>
              );
            })
          : null}
        {/* top glass highlight */}
        <rect x={20} y={-h / 2 + 8} width={Math.min(w * 0.34, 70)} height={7} rx={3.5} fill="#FFFFFF" opacity={0.7} />
        <rect x={22} y={-h / 2 + 20} width={20} height={5} rx={2.5} fill="#FFFFFF" opacity={0.5} />
        {/* piston */}
        <rect
          x={pistonX - 5}
          y={-h / 2 + 6}
          width={13}
          height={h - 12}
          rx={6}
          fill="#344D5F"
          stroke="#21323F"
          strokeWidth={3.5}
        />
        <line x1={pistonX + 1} y1={-h / 2 + 14} x2={pistonX + 1} y2={h / 2 - 14} stroke="#9FBACB" strokeWidth={3} opacity={0.7} />
      </g>
      {/* barrel outline + base rim */}
      <rect x={0} y={-h / 2} width={w} height={h} rx={r} fill="none" stroke={C.glassEdge} strokeWidth={5.5} />
      <path d={`M -${SYRINGE_NOZZLE} 0 L 0 0`} stroke={C.water} strokeWidth={7} opacity={f > 0.02 ? 0.8 : 0} />
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* Scissor lift rig parts                                              */
/* ------------------------------------------------------------------ */
export const CardboardBaseIso: React.FC<{
  cx: number;
  cy: number;
  scale?: number;
  opacity?: number;
  label?: boolean;
}> = ({ cx, cy, scale = 1, opacity = 1, label = false }) => {
  const L = [-300, -25];
  const B = [0, -125];
  const R = [300, -25];
  const F = [0, 80];
  const T = 54;
  const pts = (arr: number[][]) => arr.map((p) => p.join(",")).join(" ");
  const top = [L, B, R, F];
  const leftFace = [L, F, [F[0], F[1] + T], [L[0], L[1] + T]];
  const rightFace = [F, R, [R[0], R[1] + T], [F[0], F[1] + T]];
  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale})`} opacity={opacity} filter="url(#hlSoftShadow)">
      <ellipse cx={0} cy={140} rx={310} ry={44} fill="#102028" opacity={0.24} />
      <polygon points={pts(leftFace)} fill="url(#hlCardSide)" stroke={C.cardEdge} strokeWidth={5} strokeLinejoin="round" />
      <polygon points={pts(rightFace)} fill="url(#hlCardSideDark)" stroke={C.cardEdge} strokeWidth={5} strokeLinejoin="round" />
      <polygon points={pts(top)} fill="url(#hlCardTop)" stroke={C.cardEdge} strokeWidth={5} strokeLinejoin="round" />
      {/* corrugated edge on both front faces */}
      {Array.from({ length: 12 }, (_, i) => {
        const t = (i + 0.5) / 12;
        const x = lerp(L[0], F[0], t);
        const y = lerp(L[1], F[1], t);
        return <line key={`cl${i}`} x1={x} y1={y + 10} x2={x - 5} y2={y + T - 7} stroke={C.cardDeep} strokeWidth={3.4} opacity={0.38} />;
      })}
      {Array.from({ length: 12 }, (_, i) => {
        const t = (i + 0.5) / 12;
        const x = lerp(F[0], R[0], t);
        const y = lerp(F[1], R[1], t);
        return <line key={`cr${i}`} x1={x} y1={y + 10} x2={x + 5} y2={y + T - 7} stroke={C.cardDeep} strokeWidth={3.4} opacity={0.38} />;
      })}
      {/* top face texture: corrugation lines + reinforcing tape corners */}
      <polygon
        points={pts([
          [L[0] * 0.84, L[1] * 0.84 - 6],
          [0, B[1] * 0.84 - 4],
          [R[0] * 0.84, R[1] * 0.84 - 6],
          [0, F[1] * 0.84 - 2],
        ])}
        fill="none"
        stroke="#C48E55"
        strokeWidth={4}
        strokeDasharray="2 16"
        strokeLinecap="round"
        opacity={0.6}
      />
      <path d="M -272 -32 L -172 -64 M 272 -32 L 172 -64" stroke="#FBE5C2" strokeWidth={4} opacity={0.5} />
      <path d="M -262 22 L 0 95 L 262 22" fill="none" stroke="#B67C46" strokeWidth={3.5} opacity={0.55} />
      <path d="M -244 -32 L 0 -128 L 244 -32" fill="none" stroke="#FFE3BA" strokeWidth={3.5} opacity={0.45} />
      {label ? (
        <text x={0} y={56} textAnchor="middle" fontFamily={RT} fontWeight={700} fontSize={30} fill="#754921" opacity={0.82}>
          CARDBOARD
        </text>
      ) : null}
    </g>
  );
};

export const LiftPlatform: React.FC<{
  cx: number;
  topY: number;
  width?: number;
  height?: number;
  opacity?: number;
  glow?: number;
}> = ({ cx, topY, width = PLATFORM_W, height = PLATFORM_H, opacity = 1, glow = 0 }) => (
  <g opacity={opacity}>
    {glow > 0 ? (
      <ellipse cx={cx} cy={topY + 8} rx={width * 0.62} ry={30} fill={C.orangeLight} opacity={0.2 * glow} filter="url(#hlGlowFilter)" />
    ) : null}
    <ellipse cx={cx} cy={1046} rx={width * 0.55} ry={22} fill="#13232B" opacity={0.16} />
    <rect x={cx - width / 2} y={topY - height} width={width} height={height} rx={10} fill="url(#hlPlatform)" stroke={C.cardEdge} strokeWidth={5} />
    <rect x={cx - width / 2 + 10} y={topY - height + 7} width={width - 20} height={8} rx={4} fill="#FFE8BF" opacity={0.6} />
    <rect x={cx - width / 2 + 16} y={topY - 16} width={width - 32} height={12} rx={6} fill="url(#hlOrange)" stroke={C.orangeDark} strokeWidth={3} />
    {Array.from({ length: 7 }, (_, i) => (
      <path
        key={i}
        d={`M ${cx - width / 2 + 34 + i * 54} ${topY - 15} l 14 10`}
        stroke="#FFE0AE"
        strokeWidth={3.5}
        opacity={0.62}
      />
    ))}
    {[cx - width / 2 + 28, cx + width / 2 - 28].map((bx, i) => (
      <g key={i}>
        <circle cx={bx} cy={topY - height / 2} r={9} fill="url(#hlMetal)" stroke={C.ink} strokeWidth={3.5} />
        <circle cx={bx} cy={topY - height / 2} r={3.5} fill={C.ink} />
      </g>
    ))}
    {Array.from({ length: 18 }, (_, i) => (
      <line
        key={`p${i}`}
        x1={cx - width / 2 + 16 + i * 22}
        y1={topY - 3}
        x2={cx - width / 2 + 22 + i * 22}
        y2={topY - 14}
        stroke={C.cardDeep}
        strokeWidth={2}
        opacity={0.22}
      />
    ))}
  </g>
);

export const ToyCar: React.FC<{
  cx: number;
  bottomY: number;
  scale?: number;
  opacity?: number;
  wheelSpin?: number;
}> = ({ cx, bottomY, scale = 1, opacity = 1, wheelSpin = 0 }) => (
  <g transform={`translate(${cx} ${bottomY}) scale(${scale})`} opacity={opacity}>
    <ellipse cx={0} cy={-2} rx={118} ry={15} fill="#0E1D25" opacity={0.25} />
    <g>
      {/* body */}
      <path
        d="M -122 -44 C -128 -72 -112 -90 -88 -94 L -64 -134 Q -58 -144 -44 -144 L 32 -144 Q 48 -144 56 -134 L 80 -94 L 106 -86 Q 126 -79 126 -52 L 122 -40 Q 116 -32 102 -32 L -104 -32 Q -118 -32 -122 -44 Z"
        fill="url(#hlCar)"
        stroke="#7A3D1B"
        strokeWidth={5.5}
        strokeLinejoin="round"
      />
      {/* roof highlight */}
      <path d="M -48 -138 L 26 -138" stroke="#FFE3C9" strokeWidth={6} strokeLinecap="round" opacity={0.6} />
      {/* windows */}
      <path d="M -56 -98 L -34 -128 L -8 -128 L -8 -98 Z" fill="url(#hlGlass)" stroke="#43332B" strokeWidth={5} strokeLinejoin="round" />
      <path d="M 6 -98 L 6 -128 L 30 -128 L 50 -98 Z" fill="url(#hlGlass)" stroke="#43332B" strokeWidth={5} strokeLinejoin="round" />
      <path d="M -46 -108 L -33 -124 M -33 -124 L -15 -124" stroke="#FFFFFF" strokeWidth={4} opacity={0.55} strokeLinecap="round" />
      {/* door & handle */}
      <path d="M -2 -92 L -2 -46 Q 0 -38 10 -38 L 48 -38" fill="none" stroke="#9B4C20" strokeWidth={4} opacity={0.75} />
      <rect x={10} y={-78} width={24} height={8} rx={4} fill="#FFE0BD" stroke="#9B4C20" strokeWidth={2.5} />
      {/* bumpers, lights */}
      <rect x={-132} y={-56} width={18} height={14} rx={6} fill="url(#hlMetal)" stroke={C.ink} strokeWidth={4} />
      <rect x={116} y={-56} width={18} height={14} rx={6} fill="url(#hlMetal)" stroke={C.ink} strokeWidth={4} />
      <circle cx={107} cy={-72} r={10} fill={C.yellow} stroke="#9B6F1B" strokeWidth={3.5} />
      <circle cx={-112} cy={-70} r={8} fill={C.red} stroke="#8C3028" strokeWidth={3} />
      {/* wheels */}
      {[-70, 70].map((wx) => (
        <g key={wx} transform={`translate(${wx} -26)`}>
          <circle r={28} fill={C.rubber} stroke="#142029" strokeWidth={4} />
          <g transform={`rotate(${wheelSpin})`}>
            <circle r={15} fill="url(#hlMetal)" stroke="#142029" strokeWidth={3.5} />
            {[0, 60, 120, 180, 240, 300].map((a) => (
              <line
                key={a}
                x1={Math.cos((a * Math.PI) / 180) * 6}
                y1={Math.sin((a * Math.PI) / 180) * 6}
                x2={Math.cos((a * Math.PI) / 180) * 13}
                y2={Math.sin((a * Math.PI) / 180) * 13}
                stroke={C.ink}
                strokeWidth={2.8}
              />
            ))}
            <circle r={4.5} fill={C.ink} />
          </g>
        </g>
      ))}
    </g>
  </g>
);

export const ScissorFrame: React.FC<{
  cx: number;
  baseY: number;
  L: number;
  theta: number;
  opacity?: number;
  highlightSlider?: number;
  highlightPivot?: number;
}> = ({ cx, baseY, L, theta, opacity = 1, highlightSlider = 0, highlightPivot = 0 }) => {
  const half = (L / 2) * Math.cos(theta);
  const rise = L * Math.sin(theta);
  const topY = baseY - rise;
  const midY = baseY - rise / 2;
  const deg = (theta * 180) / Math.PI;
  const corners: [number, number][] = [
    [cx - half, baseY],
    [cx + half, baseY],
    [cx - half, topY],
    [cx + half, topY],
  ];
  const hL = L / 2;
  const grain = (
    <>
      <path d={`M ${-hL + 30} -7 Q ${-hL / 2} -11 0 -7 T ${hL - 30} -7`} fill="none" stroke="#9B6734" strokeWidth={3} opacity={0.45} />
      <path d={`M ${-hL + 42} 4 Q 0 -1 ${hL - 36} 4`} fill="none" stroke="#9B6734" strokeWidth={2.6} opacity={0.36} />
      <path d={`M ${-hL + 28} 10 Q ${-hL / 2.5} 13 30 8`} fill="none" stroke="#FFE8C5" strokeWidth={2.4} opacity={0.45} />
    </>
  );
  return (
    <g opacity={opacity}>
      {/* slider carriage at the bottom-right track */}
      <g transform={`translate(${cx + half} ${baseY})`}>
        {highlightSlider > 0 ? (
          <circle r={48 + 6 * Math.sin(highlightSlider * 12)} fill="none" stroke={C.orangeLight} strokeWidth={5} opacity={0.75 * highlightSlider} strokeDasharray="12 9" />
        ) : null}
        <rect x={-46} y={-18} width={92} height={34} rx={11} fill="url(#hlMetal)" stroke={C.inkLine} strokeWidth={5} />
        <rect x={-32} y={-11} width={64} height={7} rx={3.5} fill="#F8FCFE" opacity={0.7} />
        {[-26, 26].map((rx) => (
          <g key={rx}>
            <circle cx={rx} cy={12} r={8} fill="#3A4D59" stroke={C.ink} strokeWidth={3} />
            <circle cx={rx} cy={12} r={2.8} fill={C.steelLight} />
          </g>
        ))}
        <path d="M -36 2 L -16 2 M 16 2 L 36 2" stroke={C.ink} strokeWidth={3.5} opacity={0.55} strokeLinecap="round" />
      </g>
      {/* fixed bottom-left bracket */}
      <g transform={`translate(${cx - half} ${baseY + 7})`}>
        <rect x={-38} y={-9} width={76} height={20} rx={7} fill={C.steelDark} stroke={C.inkLine} strokeWidth={4.5} />
        <circle cx={-26} cy={1} r={3.5} fill={C.steelLight} />
        <circle cx={26} cy={1} r={3.5} fill={C.steelLight} />
      </g>
      {/* arm B (behind) */}
      <g transform={`translate(${cx} ${midY}) rotate(${180 + deg})`}>
        <rect x={-L / 2} y={-15} width={L} height={30} rx={15} fill="url(#hlWoodBarDark)" stroke={C.woodEdge} strokeWidth={5} />
        {grain}
      </g>
      {/* arm A (front) */}
      <g transform={`translate(${cx} ${midY}) rotate(${-deg})`}>
        <rect x={-L / 2} y={-15} width={L} height={30} rx={15} fill="url(#hlWoodBar)" stroke={C.woodEdge} strokeWidth={5} />
        {grain}
        <line x1={-L / 2 + 28} y1={-12} x2={L / 2 - 28} y2={-12} stroke="#FFF1D3" strokeWidth={3.5} opacity={0.65} strokeLinecap="round" />
      </g>
      {/* corner bolts */}
      {corners.map(([bx, by], i) => (
        <g key={i} transform={`translate(${bx} ${by})`}>
          <circle r={15} fill="url(#hlMetal)" stroke={C.inkLine} strokeWidth={4.5} />
          <circle r={5.5} fill={C.inkLine} />
          <circle cx={-4} cy={-5} r={3} fill="#FFFFFF" opacity={0.7} />
        </g>
      ))}
      {/* top guide rollers */}
      {corners.slice(2).map(([bx, by], i) => (
        <g key={`tr${i}`} transform={`translate(${bx} ${by - 9})`}>
          <rect x={-22} y={-8} width={44} height={16} rx={7} fill="url(#hlMetal)" stroke={C.inkLine} strokeWidth={4} />
          <circle cx={0} cy={0} r={4} fill={C.inkLine} />
        </g>
      ))}
      {/* centre pivot */}
      <g transform={`translate(${cx} ${midY})`}>
        {highlightPivot > 0 ? (
          <circle r={40 + 6 * Math.sin(highlightPivot * 14)} fill="none" stroke={C.orange} strokeWidth={5} opacity={0.7 * highlightPivot} strokeDasharray="10 8" />
        ) : null}
        <circle r={27} fill="url(#hlOrange)" stroke={C.orangeDark} strokeWidth={5} />
        <circle r={17} fill="url(#hlMetal)" stroke={C.inkLine} strokeWidth={4.5} />
        <circle r={6} fill={C.inkLine} />
        <path d="M -9 -9 Q -3 -15 5 -14" fill="none" stroke="#FFFFFF" strokeWidth={3.5} opacity={0.6} strokeLinecap="round" />
      </g>
    </g>
  );
};

/* Centerline route used by the water tube + travelling droplets. */
const TUBE_PTS: [number, number][] = [
  [RIG.input.nozzleTipX, RIG.baseY],
  [RIG.cx - 88, RIG.baseY],
  [RIG.cx - 88, RIG.tubeBottomY],
  [RIG.cx + 435, RIG.tubeBottomY],
  [RIG.cx + 435, RIG.baseY],
  [RIG.output.nozzleTipX, RIG.baseY],
];
const TUBE_SEGS = TUBE_PTS.slice(1).map((p, i) => {
  const a = TUBE_PTS[i];
  return { a, b: p, len: Math.hypot(p[0] - a[0], p[1] - a[1]) };
});
const TUBE_TOTAL = TUBE_SEGS.reduce((s, v) => s + v.len, 0);
const tubePoint = (u: number): [number, number] => {
  let d = clamp(u) * TUBE_TOTAL;
  for (const s of TUBE_SEGS) {
    if (d <= s.len) {
      const t = d / s.len;
      return [lerp(s.a[0], s.b[0], t), lerp(s.a[1], s.b[1], t)];
    }
    d -= s.len;
  }
  return TUBE_PTS[TUBE_PTS.length - 1];
};
const TUBE_PATH = `M ${RIG.input.nozzleTipX} ${RIG.baseY} L ${RIG.cx - 88} ${RIG.baseY} Q ${RIG.cx - 88} ${RIG.baseY} ${RIG.cx - 88} ${RIG.baseY + 22} L ${RIG.cx - 88} ${RIG.tubeBottomY - 22} Q ${RIG.cx - 88} ${RIG.tubeBottomY} ${RIG.cx - 66} ${RIG.tubeBottomY} L ${RIG.cx + 413} ${RIG.tubeBottomY} Q ${RIG.cx + 435} ${RIG.tubeBottomY} ${RIG.cx + 435} ${RIG.tubeBottomY - 22} L ${RIG.cx + 435} ${RIG.baseY + 22} Q ${RIG.cx + 435} ${RIG.baseY} ${RIG.cx + 457} ${RIG.baseY} L ${RIG.output.nozzleTipX} ${RIG.baseY}`;

const Tube: React.FC<{
  opacity: number;
  draw: number;
  frame: number;
  flow: number;
  revealAll?: boolean;
}> = ({ opacity, draw, frame, flow }) => (
  <g opacity={opacity} fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={TUBE_PATH} stroke="#537F91" strokeWidth={36} opacity={0.34} pathLength={1} strokeDasharray={`${draw} 1`} />
    <path d={TUBE_PATH} stroke="#E9F9FD" strokeWidth={30} opacity={0.75} pathLength={1} strokeDasharray={`${draw} 1`} />
    <path d={TUBE_PATH} stroke="url(#hlWaterH)" strokeWidth={15} opacity={0.92} pathLength={1} strokeDasharray={`${draw} 1`} />
    <path d={TUBE_PATH} stroke="#E1F8FF" strokeWidth={4} opacity={0.55} pathLength={1} strokeDasharray={`${draw} 1`} transform="translate(0 -7)" />
    <path d={TUBE_PATH} stroke="#146B96" strokeWidth={3} opacity={0.3} pathLength={1} strokeDasharray={`${draw} 1`} transform="translate(0 10)" />
    {draw > 0.99 ? (
      <>
        <g transform={`translate(${RIG.input.nozzleTipX - 4} ${RIG.baseY})`}>
          <rect x={-11} y={-17} width={20} height={34} rx={6} fill="url(#hlMetal)" stroke={C.ink} strokeWidth={4} />
        </g>
        <g transform={`translate(${RIG.output.nozzleTipX - 7} ${RIG.baseY})`}>
          <rect x={-9} y={-17} width={20} height={34} rx={6} fill="url(#hlMetal)" stroke={C.ink} strokeWidth={4} />
        </g>
      </>
    ) : null}
    {flow > 0.01
      ? Array.from({ length: 7 }, (_, i) => {
          const u = (i / 7 + frame * 0.012) % 1;
          const [px, py] = tubePoint(u);
          return (
            <g key={i} opacity={flow}>
              <circle cx={px} cy={py} r={8.5} fill="#F4FDFF" opacity={0.85} />
              <circle cx={px + 9} cy={py + 2} r={5} fill="#D6F4FE" opacity={0.6} />
              <path d={`M ${px - 18} ${py} L ${px - 7} ${py}`} stroke="#FFFFFF" strokeWidth={4} opacity={0.65} />
            </g>
          );
        })
      : null}
  </g>
);

export const LiftRig: React.FC<{
  state: RigState;
  frame?: number;
  opacity?: number;
  showBase?: boolean;
  baseOpacity?: number;
  showPlatform?: boolean;
  platformOffsetY?: number;
  platformOpacity?: number;
  platformGlow?: number;
  showCar?: boolean;
  carOpacity?: number;
  carOffsetX?: number;
  carScale?: number;
  wheelSpin?: number;
  inputOpacity?: number;
  outputOpacity?: number;
  outputOffsetX?: number;
  tubeOpacity?: number;
  tubeDraw?: number;
  flow?: number;
  highlightSlider?: number;
  highlightPivot?: number;
  highlightConnection?: number;
  baseLabel?: boolean;
  labelColor?: string;
}> = ({
  state,
  frame = 0,
  opacity = 1,
  showBase = true,
  baseOpacity = 1,
  showPlatform = false,
  platformOffsetY = 0,
  platformOpacity = 1,
  platformGlow = 0,
  showCar = false,
  carOpacity = 1,
  carOffsetX = 0,
  carScale = 1,
  wheelSpin = 0,
  inputOpacity = 1,
  outputOpacity = 1,
  outputOffsetX = 0,
  tubeOpacity = 1,
  tubeDraw = 1,
  flow = 0,
  highlightSlider = 0,
  highlightPivot = 0,
  highlightConnection = 0,
  baseLabel = false,
  labelColor = C.ink,
}) => {
  const { theta, topY, halfSpan, sliderX, pIn, pOut, platformTopY } = state;
  const bx = RIG.cx - RIG.baseW / 2;
  return (
    <g opacity={opacity}>
      {/* floor shadow */}
      <ellipse cx={RIG.cx} cy={1062} rx={430} ry={38} fill="#101F26" opacity={0.2} />
      <ellipse cx={RIG.cx} cy={1062} rx={300} ry={22} fill="#101F26" opacity={0.18} />

      {/* cardboard base slab + steel track */}
      {showBase ? (
        <g opacity={baseOpacity} filter="url(#hlSoftShadow)">
          <rect x={bx} y={RIG.baseY - 10} width={RIG.baseW} height={66} rx={13} fill="url(#hlCardSide)" stroke={C.cardEdge} strokeWidth={5.5} />
          <rect x={bx} y={RIG.baseY - 10} width={RIG.baseW} height={15} rx={7.5} fill="url(#hlCardTop)" stroke={C.cardEdge} strokeWidth={4.5} />
          {Array.from({ length: 25 }, (_, i) => (
            <line
              key={i}
              x1={bx + 18 + i * 18}
              y1={RIG.baseY + 18}
              x2={bx + 13 + i * 18}
              y2={RIG.baseY + 48}
              stroke={C.cardDeep}
              strokeWidth={3}
              opacity={0.3}
            />
          ))}
          <path d={`M ${bx + 18} ${RIG.baseY + 2} L ${bx + RIG.baseW - 18} ${RIG.baseY + 2}`} stroke="#FFE6BF" strokeWidth={3.5} opacity={0.55} />
          {/* steel guide rail */}
          <rect x={RIG.cx - RIG.trackHalf} y={RIG.baseY - 15} width={RIG.trackHalf * 2} height={16} rx={8} fill="url(#hlMetal)" stroke={C.inkLine} strokeWidth={4.5} />
          <line x1={RIG.cx - RIG.trackHalf + 22} y1={RIG.baseY - 7} x2={RIG.cx + RIG.trackHalf - 22} y2={RIG.baseY - 7} stroke={C.ink} strokeWidth={3} opacity={0.45} strokeDasharray="22 8" />
          {baseLabel ? (
            <text x={bx + 24} y={RIG.baseY + 40} fontFamily={RT} fontWeight={700} fontSize={18} fill="#6E4522" opacity={0.78} letterSpacing={1.2}>
              CARDBOARD BASE
            </text>
          ) : null}
        </g>
      ) : null}

      {/* fluid tube */}
      {tubeOpacity > 0 ? <Tube opacity={tubeOpacity} draw={tubeDraw} frame={frame} flow={flow} /> : null}

      {/* syringe cradles */}
      {inputOpacity > 0 ? (
        <g opacity={inputOpacity}>
          <rect x={RIG.input.barrelX + 55} y={RIG.baseY + 30} width={90} height={30} rx={10} fill={C.steelDark} stroke={C.inkLine} strokeWidth={4.5} />
          <rect x={RIG.input.barrelX + 68} y={RIG.baseY + 34} width={64} height={7} rx={3.5} fill={C.steelLight} opacity={0.6} />
        </g>
      ) : null}
      {outputOpacity > 0 ? (
        <g opacity={outputOpacity} transform={`translate(${outputOffsetX} 0)`}>
          <rect x={RIG.output.barrelX + 55} y={RIG.baseY + 30} width={90} height={30} rx={10} fill={C.steelDark} stroke={C.inkLine} strokeWidth={4.5} />
          <rect x={RIG.output.barrelX + 68} y={RIG.baseY + 34} width={64} height={7} rx={3.5} fill={C.steelLight} opacity={0.6} />
        </g>
      ) : null}

      {/* scissor arms */}
      <ScissorFrame
        cx={RIG.cx}
        baseY={RIG.baseY}
        L={RIG.L}
        theta={theta}
        highlightSlider={highlightSlider}
        highlightPivot={highlightPivot}
      />

      {/* platform + payload */}
      {showPlatform ? (
        <g transform={`translate(0 ${platformOffsetY})`} opacity={platformOpacity}>
          {showCar ? (
            <>
              <ellipse cx={RIG.cx + carOffsetX} cy={platformTopY - 2} rx={110 * carScale} ry={13} fill="#1B2A30" opacity={0.22 * carOpacity} />
              <ToyCar cx={RIG.cx + carOffsetX} bottomY={platformTopY} scale={carScale} opacity={carOpacity} wheelSpin={wheelSpin} />
            </>
          ) : null}
          <LiftPlatform cx={RIG.cx} topY={topY} glow={platformGlow} />
        </g>
      ) : null}

      {/* attach rail between scissor top and platform */}
      {showPlatform ? (
        <rect
          x={RIG.cx - halfSpan - 24}
          y={topY + platformOffsetY - 5}
          width={halfSpan * 2 + 48}
          height={9}
          rx={4.5}
          fill={C.steelDark}
          opacity={0.75 * platformOpacity}
        />
      ) : null}

      {/* input syringe (nozzle on the right, finger pushes the plunger in) */}
      {inputOpacity > 0 ? (
        <SyringeArt
          x={RIG.input.barrelX}
          y={RIG.baseY}
          w={SYRINGE_W}
          h={SYRINGE_H}
          fill={pIn}
          flipped
          rodLen={RIG.input.rodLen}
          opacity={inputOpacity}
          uid="rig-in"
          frame={frame}
        />
      ) : null}

      {/* output syringe (nozzle on the right, plunger pushes the bottom-right slider) */}
      {outputOpacity > 0 ? (
        <g transform={`translate(${outputOffsetX} 0)`} opacity={outputOpacity}>
          <SyringeArt
            x={RIG.output.barrelX}
            y={RIG.baseY}
            w={SYRINGE_W}
            h={SYRINGE_H}
            fill={pOut}
            flipped
            rodLen={RIG.output.rodLen}
            opacity={1}
            uid="rig-out"
            frame={frame}
          />
          {/* rod-end joint sitting on the slider */}
          <circle cx={sliderX - outputOffsetX} cy={RIG.baseY} r={13} fill="url(#hlMetal)" stroke={C.inkLine} strokeWidth={4.5} />
          <circle cx={sliderX - outputOffsetX} cy={RIG.baseY} r={4.5} fill={C.inkLine} />
        </g>
      ) : null}

      {/* labels */}
      <text x={RIG.input.barrelX + 100} y={RIG.baseY + 98} textAnchor="middle" fontFamily={RT} fontWeight={700} fontSize={21} fill={labelColor} opacity={0.78 * inputOpacity} letterSpacing={1}>
        INPUT
      </text>
      <text x={RIG.output.barrelX + 100} y={RIG.baseY + 98} textAnchor="middle" fontFamily={RT} fontWeight={700} fontSize={21} fill={labelColor} opacity={0.78 * outputOpacity} letterSpacing={1}>
        OUTPUT
      </text>

      {/* connection highlight */}
      {highlightConnection > 0 ? (
        <g opacity={highlightConnection}>
          <circle cx={sliderX} cy={RIG.baseY} r={36 + 7 * Math.sin(frame / 4)} fill="none" stroke={C.orange} strokeWidth={5.5} strokeDasharray="10 8" />
          <circle cx={sliderX} cy={RIG.baseY} r={26} fill={C.orangeLight} opacity={0.25} />
        </g>
      ) : null}

      {/* highlight step edges near platform top (helpers for annotations) */}
      <g pointerEvents="none">
        <circle cx={RIG.cx} cy={topY} r={1} fill="none" />
      </g>
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* Pressing hand                                                       */
/* ------------------------------------------------------------------ */
export const PressHand: React.FC<{
  tipX: number;
  tipY: number;
  opacity?: number;
  pressing?: number;
}> = ({ tipX, tipY, opacity = 1, pressing = 0 }) => (
  <g transform={`translate(${tipX} ${tipY}) rotate(${-4 + pressing * 3})`} opacity={opacity}>
    {/* cuff / sleeve */}
    <rect x={-238} y={-42} width={82} height={92} rx={20} fill="url(#hlTeal)" stroke={C.tealDark} strokeWidth={5} />
    <rect x={-166} y={-38} width={22} height={84} rx={9} fill="#FFF3DA" stroke="#C8A77B" strokeWidth={4} />
    {/* palm */}
    <rect x={-150} y={-36} width={86} height={78} rx={28} fill="url(#hlSkin)" stroke="#9C6040" strokeWidth={5} />
    {/* knuckle of unused fingers */}
    <path d="M -104 -34 Q -92 -62 -66 -58" fill="none" stroke="#9C6040" strokeWidth={5} strokeLinecap="round" />
    <path d="M -82 -14 Q -68 -30 -46 -24" fill="none" stroke="#B97A57" strokeWidth={4} strokeLinecap="round" opacity={0.65} />
    {/* extended index finger */}
    <path
      d="M -74 -16 L -16 -16 Q 2 -16 2 0 Q 2 16 -16 16 L -74 16 Z"
      fill="url(#hlSkin)"
      stroke="#9C6040"
      strokeWidth={5}
      strokeLinejoin="round"
    />
    {/* nail + knuckle */}
    <path d="M -24 -8 Q -10 -8 -8 0 Q -10 8 -24 8" fill="none" stroke="#FDE1CE" strokeWidth={4} strokeLinecap="round" />
    <path d="M -52 -14 Q -46 -4 -52 14" fill="none" stroke="#B97A57" strokeWidth={3.5} opacity={0.7} />
  </g>
);

/* ------------------------------------------------------------------ */
/* Scissors tool for the cutting scene                                 */
/* ------------------------------------------------------------------ */
export const Scissors: React.FC<{
  x: number;
  y: number;
  rot?: number;
  scale?: number;
  open?: number;
  opacity?: number;
}> = ({ x, y, rot = 0, scale = 1, open = 0.5, opacity = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`} opacity={opacity}>
    {[-1, 1].map((side) => (
      <g key={side} transform={`rotate(${side * (5 + open * 14)})`}>
        {/* handle loop */}
        <ellipse cx={-48} cy={side * 23} rx={31} ry={19} fill="none" stroke={side === -1 ? C.orangeDark : C.orange} strokeWidth={13} />
        <path d={`M -20 ${side * 12} L 132 ${side * 2}`} stroke="#DDE7ED" strokeWidth={18} strokeLinecap="round" />
        <path d={`M 8 ${side * 9} L 130 ${side * 1.6}`} stroke="#637887" strokeWidth={16} strokeLinecap="round" />
        <path d={`M 12 ${side * 8} L 126 ${side * 1.5}`} stroke="#F6FBFD" strokeWidth={11} strokeLinecap="round" />
        <path d={`M 34 ${side * 6} L 120 ${side * 1.3}`} stroke="#AFC2CD" strokeWidth={4} strokeLinecap="round" />
      </g>
    ))}
    <circle cx={0} cy={0} r={12} fill="url(#hlMetal)" stroke={C.ink} strokeWidth={4.5} />
    <circle cx={0} cy={0} r={4} fill={C.ink} />
  </g>
);
