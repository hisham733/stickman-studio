import React from "react";
import { C, clamp, DISPLAY_FONT, easeInOut, lerp, polar, seeded, STAGE_FONT } from "./theme";

export const FilmDefs: React.FC = () => (
  <defs>
    <linearGradient id="sb-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#06112A" />
      <stop offset="0.42" stopColor="#122B60" />
      <stop offset="0.72" stopColor="#6A3C7D" />
      <stop offset="1" stopColor="#FF8C63" />
    </linearGradient>
    <linearGradient id="sb-wall" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#352831" />
      <stop offset="0.55" stopColor="#271E28" />
      <stop offset="1" stopColor="#18141E" />
    </linearGradient>
    <linearGradient id="sb-whitewall" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#FBF0DF" />
      <stop offset="0.55" stopColor="#EFE0CA" />
      <stop offset="1" stopColor="#D8C6AE" />
    </linearGradient>
    <linearGradient id="sb-floor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#6A3E28" />
      <stop offset="1" stopColor="#2D1A18" />
    </linearGradient>
    <linearGradient id="sb-rug" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#274B58" />
      <stop offset="1" stopColor="#132936" />
    </linearGradient>
    <linearGradient id="sb-window" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#07132E" />
      <stop offset="0.65" stopColor="#18346B" />
      <stop offset="1" stopColor="#4B4A84" />
    </linearGradient>
    <linearGradient id="sb-curtain" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stopColor="#7C3B43" />
      <stop offset="0.5" stopColor="#B75C5D" />
      <stop offset="1" stopColor="#6B303A" />
    </linearGradient>
    <linearGradient id="sb-sofa" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#2F7C80" />
      <stop offset="1" stopColor="#1A4C55" />
    </linearGradient>
    <linearGradient id="sb-sofa-seat" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#3E9292" />
      <stop offset="1" stopColor="#236069" />
    </linearGradient>
    <linearGradient id="sb-wood" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#B87843" />
      <stop offset="0.5" stopColor="#8D5733" />
      <stop offset="1" stopColor="#694023" />
    </linearGradient>
    <linearGradient id="sb-bench" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#C08452" />
      <stop offset="0.4" stopColor="#986039" />
      <stop offset="1" stopColor="#5D3923" />
    </linearGradient>
    <linearGradient id="sb-card" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#EDBE83" />
      <stop offset="0.45" stopColor="#D49B60" />
      <stop offset="1" stopColor="#AE7444" />
    </linearGradient>
    <linearGradient id="sb-card-side" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#B27B4B" />
      <stop offset="1" stopColor="#7B4F2E" />
    </linearGradient>
    <linearGradient id="sb-card-dark" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#9E6B40" />
      <stop offset="1" stopColor="#5F3D25" />
    </linearGradient>
    <radialGradient id="sb-lens" cx="38%" cy="32%" r="72%">
      <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.95" />
      <stop offset="0.26" stopColor="#B8F2FF" stopOpacity="0.82" />
      <stop offset="0.68" stopColor="#59C6E6" stopOpacity="0.55" />
      <stop offset="1" stopColor="#1C6C95" stopOpacity="0.78" />
    </radialGradient>
    <linearGradient id="sb-metal" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#F0F4F8" />
      <stop offset="0.45" stopColor="#A9B6C7" />
      <stop offset="1" stopColor="#5D6C80" />
    </linearGradient>
    <linearGradient id="sb-tape" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#333642" />
      <stop offset="0.55" stopColor="#171820" />
      <stop offset="1" stopColor="#0D0E14" />
    </linearGradient>
    <radialGradient id="sb-lamp-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0" stopColor="#FFE0A3" stopOpacity="0.4" />
      <stop offset="0.55" stopColor="#FFB45C" stopOpacity="0.15" />
      <stop offset="1" stopColor="#FFB45C" stopOpacity="0" />
    </radialGradient>
    <radialGradient id="sb-bulb-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0" stopColor="#FFFBE0" stopOpacity="0.95" />
      <stop offset="0.3" stopColor="#FFD36E" stopOpacity="0.55" />
      <stop offset="1" stopColor="#FFB45C" stopOpacity="0" />
    </radialGradient>
    <radialGradient id="sb-proj-halo" cx="50%" cy="48%" r="55%">
      <stop offset="0" stopColor="#FFF0CC" stopOpacity="0.36" />
      <stop offset="0.6" stopColor="#FFDCA8" stopOpacity="0.13" />
      <stop offset="1" stopColor="#FFDCA8" stopOpacity="0" />
    </radialGradient>
    <linearGradient id="sb-beam" x1="1" y1="0.5" x2="0" y2="0.5">
      <stop offset="0" stopColor="#FFF2CC" stopOpacity="0.04" />
      <stop offset="0.55" stopColor="#FFE8B0" stopOpacity="0.2" />
      <stop offset="1" stopColor="#FFF2CC" stopOpacity="0.29" />
    </linearGradient>
    <linearGradient id="sb-science" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#071528" />
      <stop offset="0.5" stopColor="#0D2138" />
      <stop offset="1" stopColor="#081322" />
    </linearGradient>
    <radialGradient id="sb-science-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0" stopColor="#5BD8FF" stopOpacity="0.2" />
      <stop offset="1" stopColor="#5BD8FF" stopOpacity="0" />
    </radialGradient>
    <linearGradient id="sb-bottom-scrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#050A12" stopOpacity="0" />
      <stop offset="0.55" stopColor="#050A12" stopOpacity="0.72" />
      <stop offset="1" stopColor="#050A12" stopOpacity="0.96" />
    </linearGradient>
    <linearGradient id="sb-top-scrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#050A12" stopOpacity="0.72" />
      <stop offset="1" stopColor="#050A12" stopOpacity="0" />
    </linearGradient>
    <linearGradient id="sb-screen" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#273B5C" />
      <stop offset="1" stopColor="#0C1322" />
    </linearGradient>
    <radialGradient id="sb-cushion" cx="50%" cy="35%" r="70%">
      <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.14" />
      <stop offset="1" stopColor="#000000" stopOpacity="0.08" />
    </radialGradient>
    <radialGradient id="sb-floor-shadow" cx="50%" cy="50%" r="50%">
      <stop offset="0" stopColor="#050810" stopOpacity="0.56" />
      <stop offset="1" stopColor="#050810" stopOpacity="0" />
    </radialGradient>
    <linearGradient id="sb-lens-profile" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stopColor="#54BFDF" stopOpacity="0.55" />
      <stop offset="0.5" stopColor="#E7FBFF" stopOpacity="0.95" />
      <stop offset="1" stopColor="#58C9E8" stopOpacity="0.6" />
    </linearGradient>
    <pattern id="sb-grain" width="18" height="18" patternUnits="userSpaceOnUse">
      <path d="M0 4 H18 M0 12 H18" stroke="#5A341E" strokeWidth="1" opacity="0.22" />
      <path d="M6 0 V18 M15 0 V18" stroke="#F1C995" strokeWidth="0.8" opacity="0.08" />
    </pattern>
    <pattern id="sb-card-grain" width="24" height="14" patternUnits="userSpaceOnUse">
      <path d="M0 3 q6 -2 12 0 t12 0 M0 10 q6 2 12 0 t12 0" stroke="#6E4528" strokeWidth="1" opacity="0.18" fill="none" />
    </pattern>
    <pattern id="sb-grid" width="46" height="46" patternUnits="userSpaceOnUse">
      <path d="M46 0 H0 V46" stroke="#5BD8FF" strokeWidth="1" opacity="0.12" fill="none" />
    </pattern>
  </defs>
);

export const RocketContent: React.FC<{
  readonly t: number;
  readonly frame?: number;
}> = ({ t, frame = 0 }) => {
  const launch = easeInOut(clamp(t, 0, 1));
  const rocketY = 452 - launch * 690;
  const rocketRot = Math.sin(launch * 8.2) * 4.5 * launch;
  const flameBase = 0.55 + 0.45 * Math.abs(Math.sin((frame + 3) * 0.42));
  const flameLen = lerp(34, 118, launch) * flameBase;
  const smoke = Array.from({ length: 9 }, (_, i) => {
    const phase = clamp(launch * 1.8 - i * 0.075);
    const r = (26 + i * 5) * (0.4 + phase * 0.85);
    const sx = 150 + (seeded(i + 4) - 0.5) * (180 * phase);
    const sy = 492 + seeded(i + 11) * 26 - phase * (18 + i * 3);
    return { r, sx, sy, op: (1 - phase * 0.65) * (launch > 0 ? 0.72 : 0.26) };
  });
  const stars = Array.from({ length: 24 }, (_, i) => ({
    x: seeded(i * 3 + 1) * 300,
    y: 20 + seeded(i * 3 + 2) * 335,
    r: 1.2 + seeded(i * 3 + 3) * 2.4,
    o: 0.45 + 0.5 * Math.abs(Math.sin(i + frame * 0.04)),
  }));
  return (
    <g>
      <rect x="0" y="0" width="300" height="560" fill="url(#sb-sky)" />
      {stars.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y - launch * 28 * (0.3 + seeded(i + 30))} r={s.r} fill="#FFF4D8" opacity={s.o} />
      ))}
      <circle cx="224" cy="118" r="58" fill="#FFE8B0" opacity="0.12" />
      <circle cx="224" cy="118" r="40" fill="#FFEAC0" />
      <circle cx="239" cy="106" r="34" fill="#122B60" opacity="0.92" />
      <g transform="translate(64 178) rotate(-18)" opacity="0.9">
        <circle r="22" fill="#20C9B7" />
        <path d="M -42 0 Q 0 -15 42 0 Q 0 15 -42 0" stroke="#FFD27D" strokeWidth="5" fill="none" />
        <circle cx="-7" cy="-7" r="5" fill="#0B6B72" opacity="0.5" />
      </g>
      <path d="M 0 425 Q 70 392 140 424 T 300 412 V 560 H 0 Z" fill="#0B2335" />
      <path d="M 0 470 Q 86 446 168 472 T 300 460 V 560 H 0 Z" fill="#071A29" />
      {/* launch pad */}
      <rect x="58" y="486" width="184" height="18" rx="6" fill="#132B3D" />
      <rect x="64" y="452" width="10" height="46" fill="#284B63" />
      <rect x="222" y="458" width="8" height="40" fill="#284B63" />
      <path d="M 64 462 H 230 M 76 452 V 474 M 214 458 V 474" stroke="#4C7894" strokeWidth="4" opacity="0.8" />
      {/* exhaust glow */}
      <ellipse cx="150" cy={rocketY + 88} rx={34 + flameLen * 0.28} ry={flameLen * 0.52} fill="#FF7A3D" opacity={0.25 + launch * 0.25} />
      {smoke.map((p, i) => (
        <circle key={i} cx={p.sx} cy={p.sy} r={p.r} fill="#D7E7F2" opacity={p.op} />
      ))}
      <g transform={`translate(150 ${rocketY}) rotate(${rocketRot})`}>
        {/* flame */}
        <path
          d={`M -18 48 Q -14 ${48 + flameLen * 0.55} 0 ${48 + flameLen} Q 14 ${48 + flameLen * 0.55} 18 48 Z`}
          fill="#FF8A3D"
        />
        <path d={`M -10 48 Q 0 ${48 + flameLen * 0.72} 10 48 Z`} fill="#FFE07A" />
        <path d={`M -5 48 Q 0 ${48 + flameLen * 0.42} 5 48 Z`} fill="#FFFFFF" opacity="0.9" />
        {/* fins */}
        <path d="M -26 20 L -52 54 L -26 46 Z" fill="#FF6257" stroke="#7B1E2B" strokeWidth="3" strokeLinejoin="round" />
        <path d="M 26 20 L 52 54 L 26 46 Z" fill="#FF6257" stroke="#7B1E2B" strokeWidth="3" strokeLinejoin="round" />
        {/* body */}
        <path
          d="M -28 36 L -28 -22 Q -26 -48 0 -78 Q 26 -48 28 -22 L 28 36 Q 0 48 -28 36 Z"
          fill="#FFF6E6"
          stroke="#172436"
          strokeWidth="4"
        />
        <path d="M -28 -4 H 28" stroke="#20C9B7" strokeWidth="9" />
        <path d="M 0 -78 Q 12 -52 16 -34 H -16 Q -12 -52 0 -78 Z" fill="#FF6257" />
        <circle cx="0" cy="14" r="14" fill="#5BD8FF" stroke="#172436" strokeWidth="4" />
        <circle cx="-4" cy="10" r="4" fill="#FFFFFF" opacity="0.85" />
        <rect x="-12" y="38" width="24" height="9" rx="4" fill="#172436" />
        <path d="M 0 -22 V 32" stroke="#E7D3B5" strokeWidth="2.5" opacity="0.7" />
      </g>
      {/* launch trail */}
      {launch > 0.1 ? (
        <path
          d={`M 150 492 Q 146 ${lerp(490, rocketY + 80, 0.4)} 150 ${Math.min(490, rocketY + 90)}`}
          stroke="#FFD27D"
          strokeWidth={16 + launch * 14}
          strokeLinecap="round"
          opacity={0.22 * (1 - launch * 0.4)}
          fill="none"
        />
      ) : null}
      {/* lens vignette */}
      <rect x="0" y="0" width="300" height="560" fill="none" stroke="#050B18" strokeWidth="18" opacity="0.35" />
    </g>
  );
};

export const PhoneProp: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rotation?: number;
  readonly rocketT?: number;
  readonly frame?: number;
  readonly screenOn?: boolean;
  readonly clipId: string;
  readonly glow?: number;
  readonly showRocket?: boolean;
}> = ({
  x,
  y,
  width,
  height,
  rotation = 0,
  rocketT = 0.2,
  frame = 0,
  screenOn = true,
  clipId,
  glow = 0.35,
  showRocket = true,
}) => {
  const r = width * 0.13;
  const cx = x + width / 2;
  const cy = y + height / 2;
  const bezel = Math.max(5, width * 0.045);
  const sx = x + bezel;
  const sy = y + bezel;
  const sw = width - bezel * 2;
  const sh = height - bezel * 2;
  return (
    <g transform={`rotate(${rotation} ${cx} ${cy})`}>
      {glow > 0 && screenOn ? (
        <ellipse cx={cx} cy={cy} rx={width * 0.95} ry={height * 0.7} fill="#74D9FF" opacity={glow * 0.24} />
      ) : null}
      <rect x={x - 4} y={y - 4} width={width + 8} height={height + 8} rx={r + 4} fill="#050A14" opacity="0.5" />
      <rect x={x} y={y} width={width} height={height} rx={r} fill="url(#sb-screen)" stroke="#060B14" strokeWidth={Math.max(4, width * 0.035)} />
      <rect x={x + width * 0.06} y={y + height * 0.018} width={width * 0.88} height={height * 0.032} rx={height * 0.016} fill="#050A13" />
      <rect x={x + width * 0.28} y={y + height * 0.05} width={width * 0.15} height={height * 0.014} rx={5} fill="#1D2B40" />
      <clipPath id={clipId}>
        <rect x={sx} y={sy} width={sw} height={sh} rx={r * 0.72} />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        {screenOn ? (
          showRocket ? (
            <svg x={sx} y={sy} width={sw} height={sh} viewBox="0 0 300 560" preserveAspectRatio="xMidYMid slice">
              <RocketContent t={rocketT} frame={frame} />
            </svg>
          ) : (
            <rect x={sx} y={sy} width={sw} height={sh} fill="#0C2033" />
          )
        ) : (
          <rect x={sx} y={sy} width={sw} height={sh} fill="#0A1019" />
        )}
        {/* glass sheen */}
        <path
          d={`M ${sx} ${sy + sh * 0.08} L ${sx + sw * 0.75} ${sy} L ${sx + sw} ${sy} L ${sx} ${sy + sh * 0.38} Z`}
          fill="#FFFFFF"
          opacity="0.11"
        />
      </g>
      <rect x={x + width * 0.3} y={y + height - height * 0.042} width={width * 0.4} height={height * 0.014} rx={5} fill="#33465F" opacity="0.8" />
    </g>
  );
};

export const WallProjection: React.FC<{
  readonly cx: number;
  readonly cy: number;
  readonly width: number;
  readonly height: number;
  readonly rocketT: number;
  readonly frame: number;
  readonly inverted: boolean;
  readonly blur?: number;
  readonly opacity?: number;
  readonly filterId: string;
  readonly halo?: number;
  readonly brightness?: number;
  readonly rotationDeg?: number;
}> = ({
  cx,
  cy,
  width,
  height,
  rocketT,
  frame,
  inverted,
  blur = 0,
  opacity = 0.92,
  filterId,
  halo = 1,
  brightness = 0.9,
  rotationDeg,
}) => {
  const x = cx - width / 2;
  const y = cy - height / 2;
  const r = width * 0.035;
  const std = Math.max(0, blur);
  return (
    <g>
      {halo > 0 ? (
        <ellipse cx={cx} cy={cy} rx={width * 0.95} ry={height * 0.68} fill="url(#sb-proj-halo)" opacity={0.85 * halo} />
      ) : null}
      <filter id={filterId} x="-25%" y="-15%" width="150%" height="130%">
        <feGaussianBlur stdDeviation={std} />
      </filter>
      <g filter={std > 0.05 ? `url(#${filterId})` : undefined} opacity={opacity}>
        <clipPath id={`${filterId}-clip`}>
          <rect x={x} y={y} width={width} height={height} rx={r} />
        </clipPath>
        <g clipPath={`url(#${filterId}-clip)`}>
          <g transform={`rotate(${rotationDeg ?? (inverted ? 180 : 0)} ${cx} ${cy})`}>
            <svg x={x} y={y} width={width} height={height} viewBox="0 0 300 560" preserveAspectRatio="xMidYMid slice">
              <RocketContent t={rocketT} frame={frame} />
            </svg>
          </g>
          <rect x={x} y={y} width={width} height={height} fill="#FFE9BF" opacity={0.07 * brightness} />
          <rect x={x} y={y} width={width} height={height} fill="#000000" opacity={1 - brightness} />
        </g>
        <rect x={x} y={y} width={width} height={height} rx={r} fill="none" stroke="#FFEAC2" strokeWidth={2} opacity={0.12} />
      </g>
    </g>
  );
};

export const LivingRoom: React.FC<{
  readonly curtain?: number;
  readonly lampOn?: number;
  readonly dim?: number;
  readonly frame?: number;
  readonly showWhiteWall?: boolean;
  readonly warmPulse?: number;
}> = ({ curtain = 0, lampOn = 1, dim = 0, frame = 0, showWhiteWall = true, warmPulse = 0 }) => {
  const t = clamp(curtain);
  const windowX = 786;
  const windowY = 250;
  const windowW = 244;
  const windowH = 486;
  const panelW = lerp(36, 142, t);
  const leftPanelX = windowX - 20;
  const rightPanelX = 1062 - panelW;
  const flicker = 0.94 + 0.06 * Math.sin(frame * 0.23);
  return (
    <g>
      <rect x="0" y="0" width="1080" height="1920" fill="url(#sb-wall)" />
      {/* subtle wall panels */}
      <g opacity="0.35">
        <rect x="44" y="70" width="992" height="112" rx="8" fill="none" stroke="#5A4350" strokeWidth="3" />
        <path d="M 44 1210 H 1036" stroke="#5A4350" strokeWidth="4" />
        <path d="M 44 1242 H 1036" stroke="#17121B" strokeWidth="12" opacity="0.7" />
      </g>
      {/* empty white projection wall */}
      {showWhiteWall ? (
        <g>
          <rect x="120" y="64" width="620" height="744" rx="14" fill="#0A0B12" opacity="0.25" transform="translate(10 14)" />
          <rect x="120" y="64" width="620" height="744" rx="14" fill="url(#sb-whitewall)" />
          <rect x="120" y="64" width="620" height="744" rx="14" fill="none" stroke="#D3BFA5" strokeWidth="4" opacity="0.7" />
          <path d="M 148 92 Q 420 72 712 96" stroke="#FFFFFF" strokeWidth="5" opacity="0.35" fill="none" />
          <rect x="142" y="86" width="576" height="700" rx="8" fill="none" stroke="#C8B195" strokeWidth="2" strokeDasharray="5 11" opacity="0.3" />
        </g>
      ) : null}

      {/* left wall art: tiny rocket blueprint framed */}
      <g transform="translate(58 250) rotate(-2)">
        <rect x="0" y="0" width="92" height="132" rx="6" fill="#1A1620" opacity="0.5" transform="translate(6 8)" />
        <rect x="0" y="0" width="92" height="132" rx="6" fill="#F1E2C8" />
        <rect x="8" y="8" width="76" height="116" rx="3" fill="#12364A" />
        <path d="M 46 30 Q 58 48 46 76 Q 34 48 46 30 Z" fill="#FFF3DE" />
        <path d="M 46 76 L 34 90 H 58 Z" fill="#FF8A3D" />
        <circle cx="46" cy="54" r="6" fill="#5BD8FF" />
        <path d="M 22 30 H 30 M 62 30 H 70 M 22 98 H 30 M 62 98 H 70" stroke="#FFD27D" strokeWidth="3" opacity="0.7" />
      </g>

      {/* window with night skyline */}
      <g>
        <rect x={windowX - 18} y={windowY - 18} width={windowW + 36} height={windowH + 36} rx="12" fill="#1A131B" />
        <rect x={windowX - 8} y={windowY - 8} width={windowW + 16} height={windowH + 16} rx="8" fill="#5F3B30" />
        <rect x={windowX} y={windowY} width={windowW} height={windowH} fill="url(#sb-window)" />
        <clipPath id="sb-window-clip">
          <rect x={windowX} y={windowY} width={windowW} height={windowH} />
        </clipPath>
        <g clipPath="url(#sb-window-clip)">
          {Array.from({ length: 18 }, (_, i) => (
            <circle
              key={i}
              cx={windowX + 14 + seeded(i + 80) * (windowW - 28)}
              cy={windowY + 16 + seeded(i + 120) * 230}
              r={1.2 + seeded(i + 150) * 2.2}
              fill="#FFF5DC"
              opacity={0.5 + 0.4 * Math.abs(Math.sin(frame * 0.03 + i))}
            />
          ))}
          <circle cx={windowX + 172} cy={windowY + 92} r="35" fill="#FFE8B0" />
          <circle cx={windowX + 188} cy={windowY + 80} r="30" fill="#0A1834" />
          <g fill="#0A1428">
            <rect x={windowX + 6} y={windowY + 338} width="44" height="150" />
            <rect x={windowX + 52} y={windowY + 292} width="48" height="196" />
            <rect x={windowX + 102} y={windowY + 352} width="38" height="136" />
            <rect x={windowX + 142} y={windowY + 318} width="52" height="170" />
            <rect x={windowX + 196} y={windowY + 362} width="54" height="126" />
          </g>
          {Array.from({ length: 22 }, (_, i) => {
            const bx = windowX + 12 + seeded(i + 41) * 218;
            const by = windowY + 314 + seeded(i + 71) * 132;
            return <rect key={i} x={bx} y={by} width="7" height="9" fill="#FFD27D" opacity={0.65} />;
          })}
        </g>
        <path d={`M ${windowX + windowW / 2} ${windowY} V ${windowY + windowH} M ${windowX} ${windowY + windowH * 0.56} H ${windowX + windowW}`} stroke="#5F3B30" strokeWidth="10" />
        <rect x={windowX - 30} y={windowY - 34} width={windowW + 60} height="16" rx="8" fill="#3B2A26" />
        <circle cx={windowX - 30} cy={windowY - 26} r="14" fill="#5A3C30" />
        <circle cx={windowX + windowW + 30} cy={windowY - 26} r="14" fill="#5A3C30" />
        {/* curtains */}
        <g>
          <path
            d={`M ${leftPanelX} ${windowY - 24} H ${leftPanelX + panelW} Q ${leftPanelX + panelW - 8 * t} ${windowY + windowH * 0.5} ${leftPanelX + panelW + 4} ${windowY + windowH + 24} H ${leftPanelX} Z`}
            fill="url(#sb-curtain)"
          />
          <path
            d={`M ${rightPanelX} ${windowY - 24} H ${rightPanelX + panelW} V ${windowY + windowH + 24} H ${rightPanelX + 4} Q ${rightPanelX - 8 * t} ${windowY + windowH * 0.5} ${rightPanelX} ${windowY - 24} Z`}
            fill="url(#sb-curtain)"
          />
          {[0.18, 0.36, 0.54, 0.72, 0.88].map((u, i) => (
            <g key={i} opacity="0.36">
              <path
                d={`M ${leftPanelX + panelW * u} ${windowY - 16} Q ${leftPanelX + panelW * u - 8 * t} ${windowY + windowH * 0.45} ${leftPanelX + panelW * u + 3} ${windowY + windowH + 16}`}
                stroke={i % 2 === 0 ? "#E28A80" : "#4B1E2A"}
                strokeWidth="5"
                fill="none"
              />
              <path
                d={`M ${rightPanelX + panelW * u} ${windowY - 16} Q ${rightPanelX + panelW * u + 8 * t} ${windowY + windowH * 0.45} ${rightPanelX + panelW * u - 3} ${windowY + windowH + 16}`}
                stroke={i % 2 === 0 ? "#4B1E2A" : "#E28A80"}
                strokeWidth="5"
                fill="none"
              />
            </g>
          ))}
          <rect x={leftPanelX} y={windowY + windowH * 0.46} width={panelW * 0.86} height="12" rx="6" fill="#D8A15F" opacity="0.8" />
          <rect x={rightPanelX + panelW * 0.14} y={windowY + windowH * 0.46} width={panelW * 0.86} height="12" rx="6" fill="#D8A15F" opacity="0.8" />
        </g>
      </g>

      {/* sideboard with lamp */}
      <g>
        <rect x="852" y="1004" width="190" height="16" rx="6" fill="#5C3827" />
        <rect x="872" y="1020" width="150" height="220" rx="10" fill="#3C261F" />
        <rect x="884" y="1038" width="58" height="70" rx="6" fill="#2A1B19" />
        <rect x="952" y="1038" width="58" height="70" rx="6" fill="#2A1B19" />
        <circle cx="913" cy="1073" r="5" fill="#D7A35F" />
        <circle cx="981" cy="1073" r="5" fill="#D7A35F" />
        <rect x="884" y="1122" width="126" height="100" rx="6" fill="#2A1B19" />
        <rect x="858" y="1240" width="12" height="34" rx="4" fill="#2A1B1A" />
        <rect x="1024" y="1240" width="12" height="34" rx="4" fill="#2A1B1A" />
        {/* lamp */}
        {lampOn > 0.01 ? (
          <circle cx="946" cy="902" r="260" fill="url(#sb-lamp-glow)" opacity={lampOn * flicker} />
        ) : null}
        <ellipse cx="946" cy="1002" rx="46" ry="11" fill="#1E1718" />
        <rect x="938" y="944" width="16" height="56" rx="6" fill="#C89A54" />
        <path d="M 892 944 Q 946 862 1000 944 Z" fill={lampOn > 0.4 ? "#FFD58C" : "#5B4A45"} stroke="#382921" strokeWidth="6" />
        <path d="M 912 930 Q 946 886 980 930" stroke="#FFF4D2" strokeWidth="4" opacity={0.55 * lampOn} fill="none" />
        {/* small plant pot */}
        <path d="M 884 984 h 34 l -5 20 h -24 Z" fill="#C36C4B" />
        <path d="M 900 984 q -24 -24 -30 -8 q 18 8 30 8 Z M 902 984 q 22 -30 32 -12 q -18 10 -32 12 Z M 901 984 q 2 -34 12 -38 q 4 24 -12 38 Z" fill={C.leaf} />
      </g>

      {/* wooden floor */}
      <rect x="0" y="1398" width="1080" height="522" fill="url(#sb-floor)" />
      <rect x="0" y="1398" width="1080" height="522" fill="url(#sb-grain)" opacity="0.7" />
      <path d="M 0 1398 H 1080" stroke="#1A1114" strokeWidth="10" />
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} d={`M ${-80 + i * 170} 1408 L ${-180 + i * 205} 1920`} stroke="#22151A" strokeWidth="2" opacity="0.6" />
      ))}
      {/* rug */}
      <ellipse cx="540" cy="1710" rx="488" ry="172" fill="#081018" opacity="0.35" />
      <ellipse cx="540" cy="1688" rx="478" ry="162" fill="url(#sb-rug)" />
      <ellipse cx="540" cy="1688" rx="420" ry="128" fill="none" stroke="#D8A15F" strokeWidth="5" opacity="0.32" strokeDasharray="18 16" />
      <ellipse cx="540" cy="1688" rx="320" ry="86" fill="none" stroke="#5BD8FF" strokeWidth="3" opacity="0.18" />
      {/* warm ambient wash */}
      <ellipse cx="540" cy="1500" rx="520" ry="420" fill="#FFB45C" opacity={0.04 + warmPulse * 0.05} />
      {dim > 0.001 ? <rect x="0" y="0" width="1080" height="1920" fill="#040A15" opacity={clamp(dim) * 0.7} /> : null}
    </g>
  );
};

export const Sofa: React.FC<{
  readonly x?: number;
  readonly y?: number;
  readonly scale?: number;
  readonly accentPillow?: string;
}> = ({ x = 96, y = 1088, scale = 1, accentPillow = C.coral }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    {/* contact shadow */}
    <ellipse cx="444" cy="570" rx="440" ry="42" fill="url(#sb-floor-shadow)" />
    {/* legs */}
    <path d="M 82 500 L 68 556 M 792 500 L 810 556" stroke="#2A1B19" strokeWidth="18" strokeLinecap="round" />
    {/* back */}
    <rect x="36" y="0" width="816" height="320" rx="72" fill="url(#sb-sofa)" stroke="#12333B" strokeWidth="8" />
    <path d="M 408 24 V 300" stroke="#12333B" strokeWidth="6" opacity="0.55" />
    <rect x="74" y="28" width="332" height="256" rx="56" fill="url(#sb-cushion)" />
    <rect x="482" y="28" width="332" height="256" rx="56" fill="url(#sb-cushion)" />
    {/* arms */}
    <rect x="6" y="244" width="136" height="286" rx="62" fill="#236069" stroke="#12333B" strokeWidth="8" />
    <rect x="746" y="244" width="136" height="286" rx="62" fill="#236069" stroke="#12333B" strokeWidth="8" />
    <rect x="22" y="270" width="82" height="200" rx="40" fill="#3B8D90" opacity="0.55" />
    <rect x="784" y="270" width="82" height="200" rx="40" fill="#3B8D90" opacity="0.55" />
    {/* seat */}
    <rect x="98" y="332" width="654" height="210" rx="48" fill="url(#sb-sofa-seat)" stroke="#12333B" strokeWidth="8" />
    <path d="M 425 352 V 522" stroke="#12333B" strokeWidth="6" opacity="0.5" />
    <rect x="126" y="350" width="280" height="166" rx="36" fill="url(#sb-cushion)" />
    <rect x="446" y="350" width="280" height="166" rx="36" fill="url(#sb-cushion)" />
    {/* throw pillows */}
    <g transform="translate(648 256) rotate(13)">
      <rect x="-48" y="-46" width="96" height="92" rx="22" fill={accentPillow} stroke="#5F2228" strokeWidth="6" />
      <path d="M -24 -12 Q 0 14 24 -12" stroke="#FFE8CF" strokeWidth="6" fill="none" strokeLinecap="round" />
    </g>
    <g transform="translate(160 272) rotate(-10)">
      <rect x="-42" y="-42" width="84" height="84" rx="20" fill="#E8B867" stroke="#7A5627" strokeWidth="6" />
      <circle cx="0" cy="0" r="16" fill="none" stroke="#FFF3DE" strokeWidth="5" />
    </g>
  </g>
);

export const PopcornBowl: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly scale?: number;
  readonly tilt?: number;
  readonly frame?: number;
}> = ({ x, y, scale = 1, tilt = 0, frame = 0 }) => {
  const bumps = Array.from({ length: 11 }, (_, i) => {
    const a = (i / 11) * Math.PI * 2;
    return {
      cx: Math.cos(a) * 56 + (seeded(i + 10) - 0.5) * 16,
      cy: -20 + Math.sin(a) * 13 + (seeded(i + 20) - 0.5) * 10,
      r: 14 + seeded(i + 30) * 8,
      rot: seeded(i + 40) * 90 + (frame % 1) * 2,
    };
  });
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${scale})`}>
      <ellipse cx="0" cy="18" rx="84" ry="18" fill="#050810" opacity="0.35" />
      {/* popcorn mound */}
      {bumps.map((b, i) => (
        <g key={i} transform={`translate(${b.cx} ${b.cy}) rotate(${b.rot})`}>
          <circle cx="-5" cy="-3" r={b.r * 0.72} fill="#FFF3D2" stroke="#D8B57A" strokeWidth="2.5" />
          <circle cx="8" cy="-4" r={b.r * 0.64} fill="#FFE9B8" stroke="#D8B57A" strokeWidth="2.5" />
          <circle cx="1" cy="6" r={b.r * 0.62} fill="#FFF7E4" stroke="#D8B57A" strokeWidth="2.5" />
          <circle cx="2" cy="-2" r={b.r * 0.2} fill="#F2B84B" />
        </g>
      ))}
      {/* bowl */}
      <path d="M -84 -4 Q -76 68 0 70 Q 76 68 84 -4 Q 38 16 0 16 Q -38 16 -84 -4 Z" fill="#E35B4B" stroke="#6C1D24" strokeWidth="6" />
      <path d="M -62 10 Q 0 34 62 10" stroke="#FFE2CA" strokeWidth="7" fill="none" strokeLinecap="round" opacity="0.8" />
      <ellipse cx="0" cy="-4" rx="84" ry="15" fill="#B93A37" stroke="#6C1D24" strokeWidth="6" />
      <ellipse cx="0" cy="-4" rx="72" ry="10" fill="#7E2027" />
    </g>
  );
};

export const PopcornBurst: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly frame: number;
  readonly startFrame: number;
  readonly count?: number;
  readonly power?: number;
  readonly seed?: number;
}> = ({ x, y, frame, startFrame, count = 38, power = 1, seed = 7 }) => {
  const t = (frame - startFrame) / 30;
  if (t < 0) return null;
  const kernels = Array.from({ length: count }, (_, i) => {
    const u = seeded(seed * 17 + i * 4 + 1);
    const v = seeded(seed * 17 + i * 4 + 2);
    const w = seeded(seed * 17 + i * 4 + 3);
    const delay = u * 0.16;
    const tt = t - delay;
    if (tt < 0) return null;
    const angle = -Math.PI / 2 + (w - 0.5) * 2.15;
    const speed = (430 + v * 520) * power;
    const g = 1350;
    const px = x + Math.cos(angle) * speed * tt;
    const py = y + Math.sin(angle) * speed * tt + 0.5 * g * tt * tt;
    const rot = (w * 720 - 360) * tt;
    const sz = 0.62 + v * 0.58;
    return { px, py, rot, sz, i };
  }).filter((k): k is { px: number; py: number; rot: number; sz: number; i: number } => k !== null);
  return (
    <g>
      {kernels.map((k) => (
        <g key={k.i} transform={`translate(${k.px} ${k.py}) rotate(${k.rot}) scale(${k.sz})`}>
          <circle cx="-7" cy="-4" r="10" fill="#FFF4D9" stroke="#C79B57" strokeWidth="2.5" />
          <circle cx="7" cy="-5" r="9" fill="#FFE7B1" stroke="#C79B57" strokeWidth="2.5" />
          <circle cx="0" cy="6" r="9" fill="#FFF9EA" stroke="#C79B57" strokeWidth="2.5" />
          <circle cx="0" cy="-2" r="3" fill="#F2B84B" />
        </g>
      ))}
    </g>
  );
};

export const TextLabel: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly size?: number;
  readonly color?: string;
  readonly weight?: number;
  readonly anchor?: "start" | "middle" | "end";
  readonly opacity?: number;
  readonly font?: string;
  readonly letterSpacing?: number;
  readonly stroke?: string;
  readonly strokeWidth?: number;
  readonly rotate?: number;
}> = ({
  x,
  y,
  text,
  size = 46,
  color = C.cream,
  weight = 800,
  anchor = "middle",
  opacity = 1,
  font = STAGE_FONT,
  letterSpacing = 0,
  stroke,
  strokeWidth = 0,
  rotate = 0,
}) => (
  <text
    x={x}
    y={y}
    fontFamily={font}
    fontSize={size}
    fontWeight={weight}
    fill={color}
    textAnchor={anchor}
    opacity={opacity}
    letterSpacing={letterSpacing}
    stroke={stroke}
    strokeWidth={strokeWidth}
    paintOrder="stroke"
    transform={rotate ? `rotate(${rotate} ${x} ${y})` : undefined}
    style={{ fontFamily: font }}
  >
    {text}
  </text>
);

export const PillLabel: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly sub?: string;
  readonly opacity?: number;
  readonly accent?: string;
  readonly width?: number;
  readonly size?: number;
  readonly align?: "left" | "center" | "right";
}> = ({ x, y, text, sub, opacity = 1, accent = C.amber, width = 0, size = 40, align = "center" }) => {
  const estimated = width || Math.max(250, text.length * size * 0.62 + 88);
  const h = sub ? 112 : 78;
  const left = align === "center" ? x - estimated / 2 : align === "right" ? x - estimated : x;
  return (
    <g opacity={opacity}>
      <rect x={left} y={y - h / 2 + 7} width={estimated} height={h} rx={h / 2} fill="#040912" opacity="0.45" />
      <rect x={left} y={y - h / 2} width={estimated} height={h} rx={h / 2} fill="#0B1627" opacity="0.9" stroke={accent} strokeWidth="3" />
      <circle cx={left + 38} cy={sub ? y - 14 : y} r="9" fill={accent} />
      <TextLabel
        x={left + 62}
        y={sub ? y - 4 : y + size * 0.33}
        text={text}
        size={size}
        anchor="start"
        color={C.cream}
        weight={800}
      />
      {sub ? (
        <TextLabel
          x={left + 62}
          y={y + 34}
          text={sub}
          size={size * 0.64}
          anchor="start"
          color={C.muted}
          weight={600}
        />
      ) : null}
    </g>
  );
};

export const TitleOverlay: React.FC<{
  readonly kicker?: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly y?: number;
  readonly opacity?: number;
  readonly accent?: string;
  readonly titleSize?: number;
}> = ({ kicker, title, subtitle, y = 1570, opacity = 1, accent = C.amber, titleSize = 88 }) => (
  <g opacity={opacity}>
    <rect x="0" y={y - 190} width="1080" height="380" fill="url(#sb-bottom-scrim)" />
    {kicker ? (
      <TextLabel x={540} y={y - 84} text={kicker} size={30} color={accent} weight={800} letterSpacing={6} />
    ) : null}
    <TextLabel
      x={540}
      y={y}
      text={title}
      size={titleSize}
      color={C.cream}
      weight={900}
      font={DISPLAY_FONT}
      letterSpacing={2}
      stroke="#050A12"
      strokeWidth={8}
    />
    {subtitle ? (
      <>
        <path d={`M 340 ${y + 34} H 740`} stroke={accent} strokeWidth="4" opacity="0.65" />
        <TextLabel x={540} y={y + 86} text={subtitle} size={42} color="#F2E6D2" weight={600} />
      </>
    ) : null}
  </g>
);

export const LightSwitch: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly on: boolean;
  readonly scale?: number;
}> = ({ x, y, on, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <rect x="-30" y="-44" width="60" height="88" rx="10" fill="#E9DCC8" stroke="#1A1420" strokeWidth="5" />
    <rect x="-14" y="-26" width="28" height="52" rx="8" fill="#2B2C38" />
    <rect x="-9" y={on ? -20 : 4} width="18" height="22" rx="6" fill={on ? C.amber : "#6E7891"} />
  </g>
);

export const IdeaBulb: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly scale?: number;
  readonly glow?: number;
  readonly rays?: number;
}> = ({ x, y, scale = 1, glow = 1, rays = 1 }) => {
  const rayAngles = [-150, -120, -90, -60, -30, 0, 30, 150, 180, 210];
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <circle cx="0" cy="-10" r="150" fill="url(#sb-bulb-glow)" opacity={glow} />
      {rayAngles.map((a, i) => {
        const p0 = polar(0, -8, 76 + rays * 6, a);
        const p1 = polar(0, -8, 100 + rays * 14, a);
        return (
          <path
            key={i}
            d={`M ${p0.x} ${p0.y} L ${p1.x} ${p1.y}`}
            stroke={C.gold}
            strokeWidth="7"
            strokeLinecap="round"
            opacity={0.8 * rays}
          />
        );
      })}
      <path
        d="M -42 20 Q -52 -18 -34 -46 Q -16 -74 8 -70 Q 42 -66 48 -32 Q 54 0 32 24 Q 22 36 22 50 H -28 Q -28 36 -42 20 Z"
        fill="#FFF5C8"
        stroke="#7A4A1D"
        strokeWidth="6"
        opacity={0.96}
      />
      <path d="M -20 46 Q -16 24 -2 8 Q 12 -8 8 -34" stroke="#F2B84B" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M 14 46 Q 12 24 24 6" stroke="#F2B84B" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.7" />
      <rect x="-30" y="50" width="60" height="16" rx="7" fill="#C8904C" stroke="#7A4A1D" strokeWidth="5" />
      <rect x="-26" y="66" width="52" height="14" rx="6" fill="#8F6235" stroke="#7A4A1D" strokeWidth="5" />
      <path d="M -12 80 Q 0 92 12 80" stroke="#7A4A1D" strokeWidth="5" fill="none" />
    </g>
  );
};

export const QuestionMark: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly scale?: number;
  readonly opacity?: number;
  readonly rotate?: number;
  readonly color?: string;
}> = ({ x, y, scale = 1, opacity = 1, rotate = 0, color = C.amber }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} opacity={opacity}>
    <circle r="50" fill="#0B1627" opacity="0.78" />
    <path
      d="M -18 -14 Q -18 -36 4 -36 Q 26 -36 26 -14 Q 26 2 9 12 Q 0 18 0 30"
      stroke={color}
      strokeWidth="12"
      fill="none"
      strokeLinecap="round"
    />
    <circle cx="0" cy="48" r="7" fill={color} />
  </g>
);

export const CaptionBar: React.FC<{
  readonly text: string;
  readonly y?: number;
  readonly opacity?: number;
  readonly accent?: string;
  readonly size?: number;
}> = ({ text, y = 1770, opacity = 1, accent = C.teal, size = 42 }) => {
  const w = Math.min(960, Math.max(360, text.length * size * 0.57 + 96));
  return (
    <g opacity={opacity}>
      <rect x={540 - w / 2} y={y - 48} width={w} height={86} rx={43} fill="#050B15" opacity="0.84" stroke={accent} strokeWidth="3" />
      <circle cx={540 - w / 2 + 38} cy={y - 5} r="8" fill={accent} />
      <TextLabel x={540 + 12} y={y + 9} text={text} size={size} color={C.cream} weight={750} />
    </g>
  );
};
