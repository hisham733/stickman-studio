import React from "react";
import type { FC } from "react";
import { C, clamp, lerp } from "./theme";

// ------------------------------------------------------------------ street

export type StreetBackdropProps = {
  readonly frame: number;
  readonly warmPulse?: number;
  readonly dim?: number;
  readonly showDrain?: boolean;
  readonly drainGlow?: number;
};

const Windows: FC<{ readonly x: number; readonly y: number; readonly cols: number; readonly rows: number; readonly seed: number }> = ({
  x,
  y,
  cols,
  rows,
  seed,
}) => (
  <g>
    {Array.from({ length: cols * rows }, (_, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const lit = (Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453) % 1;
      const on = Math.abs(lit) > 0.45;
      const warm = Math.abs(lit) > 0.75;
      return (
        <rect
          key={i}
          x={x + col * 36}
          y={y + row * 54}
          width={20}
          height={30}
          rx={3}
          fill={on ? (warm ? "#ffcf87" : "#6ea7ff") : "#0b1122"}
          opacity={on ? 0.36 + Math.abs(lit) * 0.4 : 0.45}
        />
      );
    })}
  </g>
);

export const StreetBackdrop: FC<StreetBackdropProps> = ({
  frame,
  warmPulse = 1,
  dim = 1,
  showDrain = true,
  drainGlow = 0,
}) => {
  const flicker = 0.92 + 0.08 * Math.sin(frame * 0.31) + 0.03 * Math.sin(frame * 1.7);
  return (
    <g>
      <defs>
        <linearGradient id="lc-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#050816" />
          <stop offset="45%" stopColor="#0c1230" />
          <stop offset="72%" stopColor="#1a1c47" />
          <stop offset="100%" stopColor="#2b1e4d" />
        </linearGradient>
        <linearGradient id="lc-pavement" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1b223c" />
          <stop offset="45%" stopColor="#12182c" />
          <stop offset="100%" stopColor="#080b16" />
        </linearGradient>
        <radialGradient id="lc-warm-spill" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffb347" stopOpacity={0.42 * warmPulse} />
          <stop offset="45%" stopColor="#ff8a3d" stopOpacity={0.16 * warmPulse} />
          <stop offset="100%" stopColor="#ff8a3d" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="lc-lamp-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#7fa8ff" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#7fa8ff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="lc-drain-hole" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#01030a" />
          <stop offset="70%" stopColor="#020611" />
          <stop offset="100%" stopColor="#07182a" />
        </linearGradient>
        <linearGradient id="lc-reflect" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffb347" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#ffb347" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect width={1080} height={1920} fill="url(#lc-sky)" />

      {/* distant skyline */}
      <g opacity={0.9}>
        <rect x={-20} y={470} width={210} height={980} fill="#0a1024" />
        <rect x={180} y={360} width={250} height={1090} fill="#0d1530" />
        <rect x={410} y={520} width={220} height={930} fill="#0b122a" />
        <rect x={600} y={300} width={280} height={1150} fill="#0e1734" />
        <rect x={850} y={430} width={260} height={1020} fill="#0a1126" />
        <Windows x={198} y={392} cols={5} rows={6} seed={3} />
        <Windows x={622} y={332} cols={5} rows={5} seed={7} />
        <Windows x={430} y={556} cols={4} rows={4} seed={11} />
        <Windows x={866} y={466} cols={4} rows={5} seed={13} />
      </g>

      {/* neon signs */}
      <g opacity={0.9 * dim}>
        <rect x={76} y={620} width={70} height={190} rx={12} fill="#0a0f22" stroke="#6c5cff" strokeWidth={5} />
        <rect x={90} y={644} width={42} height={18} rx={6} fill="#8b7bff" opacity={0.9 * flicker} />
        <rect x={90} y={682} width={42} height={18} rx={6} fill="#59d7ff" opacity={0.65} />
        <rect x={90} y={720} width={42} height={18} rx={6} fill="#ff6bb5" opacity={0.7 * flicker} />
        <rect x={90} y={758} width={42} height={26} rx={6} fill="#8b7bff" opacity={0.45} />
        <circle cx={47} cy={760} r={150} fill="url(#lc-lamp-glow)" opacity={0.65} />
      </g>

      {/* street lamp left */}
      <g>
        <rect x={54} y={760} width={12} height={690} fill="#0a0e1a" />
        <path d="M60 770 Q60 720 110 720 L160 720" fill="none" stroke="#0a0e1a" strokeWidth={12} strokeLinecap="round" />
        <rect x={140} y={708} width={72} height={22} rx={10} fill="#111827" />
        <ellipse cx={176} cy={734} rx={26} ry={10} fill="#cfe0ff" opacity={0.85} />
        <path d="M176 740 L60 1480 L400 1480 Z" fill="#8db2ff" opacity={0.055} />
        <ellipse cx={240} cy={1500} rx={280} ry={80} fill="url(#lc-lamp-glow)" opacity={0.5} />
      </g>

      {/* pavement */}
      <rect x={0} y={1420} width={1080} height={500} fill="url(#lc-pavement)" />
      <rect x={0} y={1414} width={1080} height={12} fill="#2a3454" opacity={0.8} />
      <path d="M0 1600 L1080 1600" stroke="#2b385a" strokeWidth={4} opacity={0.35} />
      <path d="M0 1760 L1080 1760" stroke="#2b385a" strokeWidth={4} opacity={0.28} />
      {[140, 380, 650, 900].map((x) => (
        <path key={x} d={`M${x} 1426 L${x - 80} 1920`} stroke="#2b385a" strokeWidth={3} opacity={0.22} />
      ))}

      {/* wet reflections */}
      <ellipse cx={260} cy={1760} rx={330} ry={130} fill="#5b5bff" opacity={0.1} />
      <ellipse cx={820} cy={1720} rx={260} ry={170} fill="url(#lc-warm-spill)" />
      <rect x={690} y={1500} width={210} height={370} fill="url(#lc-reflect)" opacity={0.75 * warmPulse} />
      <rect x={640} y={1500} width={60} height={250} fill="#ffd27a" opacity={0.05 * warmPulse} />
      <rect x={120} y={1500} width={90} height={300} fill="#7c6bff" opacity={0.07} />
      <ellipse cx={390} cy={1680} rx={150} ry={36} fill="#9fb8ff" opacity={0.07} />
      <ellipse cx={200} cy={1850} rx={180} ry={42} fill="#6a7dff" opacity={0.08} />

      {/* subtle pavement glints */}
      {Array.from({ length: 16 }, (_, i) => {
        const x = 60 + ((i * 137) % 960);
        const y = 1510 + ((i * 83) % 360);
        const op = 0.08 + 0.06 * Math.sin(frame * 0.15 + i);
        return <ellipse key={i} cx={x} cy={y} rx={12 + (i % 3) * 5} ry={2} fill="#cfe0ff" opacity={op} />;
      })}

      {/* storm drain — established early, reused in final shot */}
      {showDrain ? (
        <g>
          <ellipse cx={340} cy={1790} rx={190} ry={66} fill="#04070f" opacity={0.55} />
          <polygon points="245,1748 430,1744 470,1836 268,1842" fill="url(#lc-drain-hole)" stroke="#7185ad" strokeWidth={8} strokeLinejoin="round" />
          <polygon points="263,1758 414,1754 442,1818 284,1822" fill="#01030a" />
          <path d="M312 1752 L318 1820 M356 1751 L366 1821 M400 1750 L412 1818" stroke="#5b6d91" strokeWidth={9} strokeLinecap="round" opacity={0.85} />
          <polygon points="246,1748 300,1746 306,1772 262,1775" fill="#10182c" stroke="#7185ad" strokeWidth={5} />
          <path d="M284 1804 Q330 1792 382 1806" stroke="#3ba7c9" strokeWidth={5} fill="none" opacity={0.55 + drainGlow * 0.4} />
          <path d="M296 1812 Q334 1802 372 1814" stroke="#59d7ff" strokeWidth={3} fill="none" opacity={0.36 + drainGlow * 0.4} />
          <ellipse cx={340} cy={1790} rx={160} ry={52} fill="#8fb3ff" opacity={drainGlow * 0.18} />
        </g>
      ) : null}

      {/* vignette */}
      <defs>
        <radialGradient id="lc-vignette" cx="50%" cy="46%" r="72%">
          <stop offset="55%" stopColor="#000000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity={0.62} />
        </radialGradient>
      </defs>
      <rect width={1080} height={1920} fill="url(#lc-vignette)" pointerEvents="none" />
    </g>
  );
};

// ------------------------------------------------------------------ coin

export const Coin: FC<{
  readonly x: number;
  readonly y: number;
  readonly r?: number;
  readonly rotation?: number;
  readonly opacity?: number;
  readonly shine?: number;
}> = ({ x, y, r = 24, rotation = 0, opacity = 1, shine = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotation})`} opacity={opacity}>
    <defs>
      <radialGradient id="lc-coin-grad" cx="34%" cy="28%" r="75%">
        <stop offset="0%" stopColor="#fff3b0" />
        <stop offset="45%" stopColor="#ffd24a" />
        <stop offset="100%" stopColor="#a97718" />
      </radialGradient>
    </defs>
    <circle r={r} fill="url(#lc-coin-grad)" stroke="#7a5410" strokeWidth={r * 0.12} />
    <circle r={r * 0.74} fill="none" stroke="#fff0a8" strokeWidth={r * 0.08} opacity={0.85} />
    <path
      d={`M0 ${-r * 0.46} L${r * 0.14} ${-r * 0.14} L${r * 0.48} ${-r * 0.14} L${r * 0.2} ${r * 0.08} L${r * 0.3} ${r * 0.42} L0 ${r * 0.22} L${-r * 0.3} ${r * 0.42} L${-r * 0.2} ${r * 0.08} L${-r * 0.48} ${-r * 0.14} L${-r * 0.14} ${-r * 0.14} Z`}
      fill="#b57f18"
      opacity={0.85}
    />
    <path
      d={`M${-r * 0.55} ${-r * 0.36} Q${-r * 0.25} ${-r * 0.62} ${r * 0.1} ${-r * 0.58}`}
      fill="none"
      stroke="#fffbe0"
      strokeWidth={r * 0.1}
      strokeLinecap="round"
      opacity={0.8 * shine}
    />
  </g>
);

// ------------------------------------------------------------------ can

export type CanColor = "cyan" | "orange" | "purple" | "lime" | "red" | "blue";

const CAN_COLORS: Record<CanColor, { top: string; bottom: string; band: string }> = {
  cyan: { top: "#38d6ff", bottom: "#126d9e", band: "#9bf0ff" },
  orange: { top: "#ffb04a", bottom: "#b64d16", band: "#ffe0a0" },
  purple: { top: "#b48cff", bottom: "#5b32a8", band: "#e3d2ff" },
  lime: { top: "#9be36b", bottom: "#3c8a2f", band: "#d7f8b8" },
  red: { top: "#ff7a7a", bottom: "#a12632", band: "#ffd0d0" },
  blue: { top: "#5aa9ff", bottom: "#1e4d9c", band: "#c5e1ff" },
};

export const Can: FC<{
  readonly x: number;
  readonly y: number;
  readonly w?: number;
  readonly h?: number;
  readonly color?: CanColor;
  readonly rotation?: number;
  readonly opacity?: number;
  readonly squash?: number;
  readonly label?: string;
}> = ({ x, y, w = 42, h = 68, color = "orange", rotation = 0, opacity = 1, squash = 0, label = "" }) => {
  const palette = CAN_COLORS[color];
  const sx = 1 + squash * 0.16;
  const sy = 1 - squash * 0.14;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotation}) scale(${sx} ${sy})`} opacity={opacity}>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={w * 0.22} fill={palette.bottom} />
      <rect x={-w / 2 + w * 0.06} y={-h / 2} width={w * 0.66} height={h} rx={w * 0.2} fill={palette.top} opacity={0.5} />
      <rect x={-w / 2} y={-h * 0.16} width={w} height={h * 0.34} fill={palette.band} opacity={0.85} />
      <path
        d={`M${-w * 0.28} ${-h * 0.02} q${w * 0.14} ${-h * 0.13} ${w * 0.28} 0 q${w * 0.14} ${h * 0.13} ${w * 0.28} 0`}
        fill="none"
        stroke={palette.bottom}
        strokeWidth={Math.max(2, w * 0.08)}
        strokeLinecap="round"
      />
      <ellipse cx={0} cy={-h / 2 + 2} rx={w / 2} ry={w * 0.14} fill="#d7e3f2" stroke="#5a6a84" strokeWidth={Math.max(1.5, w * 0.04)} />
      <ellipse cx={0} cy={h / 2 - 2} rx={w / 2} ry={w * 0.12} fill="#95a4bc" />
      <rect x={-w * 0.38} y={-h * 0.42} width={w * 0.1} height={h * 0.8} rx={w * 0.05} fill="#ffffff" opacity={0.35} />
      {label ? (
        <text
          x={0}
          y={h * 0.1}
          textAnchor="middle"
          fontSize={w * 0.34}
          fontWeight={800}
          fill={palette.bottom}
          fontFamily='"DejaVu Sans", Arial, sans-serif'
        >
          {label}
        </text>
      ) : null}
    </g>
  );
};

// ------------------------------------------------------------------ vending machine

export type VendingMachineProps = {
  readonly x: number;
  readonly y: number;
  readonly tilt?: number;
  readonly shakeX?: number;
  readonly jiggle?: number;
  readonly glow?: number;
  readonly selected?: boolean;
  readonly power?: boolean;
  readonly trayPulse?: number;
};

export const VendingMachine: FC<VendingMachineProps> = ({
  x,
  y,
  tilt = 0,
  shakeX = 0,
  jiggle = 0,
  glow = 1,
  selected = false,
  power = true,
  trayPulse = 0,
}) => {
  const WIDTH = 400;
  const HEIGHT = 880;
  const shelves = [150, 262, 374, 486];
  const colors: CanColor[] = ["cyan", "orange", "purple", "lime", "blue", "red"];
  return (
    <g transform={`translate(${x + shakeX} ${y + HEIGHT}) rotate(${tilt}) translate(0 ${-HEIGHT})`}>
      <defs>
        <linearGradient id="lc-machine-body" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#232a4d" />
          <stop offset="45%" stopColor="#141a33" />
          <stop offset="100%" stopColor="#090d1d" />
        </linearGradient>
        <linearGradient id="lc-machine-window" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff0c9" stopOpacity="0.2" />
          <stop offset="30%" stopColor="#2a2440" />
          <stop offset="100%" stopColor="#120f20" />
        </linearGradient>
        <radialGradient id="lc-machine-glow" cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#ffd27a" stopOpacity={0.4 * glow} />
          <stop offset="100%" stopColor="#ffb347" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* ground glow under machine */}
      <ellipse cx={WIDTH / 2} cy={HEIGHT + 18} rx={260} ry={42} fill="#ffb347" opacity={0.2 * glow} />
      <ellipse cx={WIDTH / 2} cy={HEIGHT - 120} rx={300} ry={520} fill="url(#lc-machine-glow)" opacity={0.75 * glow} />

      {/* cabinet */}
      <rect x={0} y={0} width={WIDTH} height={HEIGHT} rx={30} fill="#050711" opacity={0.7} transform="translate(10 14)" />
      <rect x={0} y={0} width={WIDTH} height={HEIGHT} rx={30} fill="url(#lc-machine-body)" stroke={C.machineEdge} strokeWidth={7} />
      <rect x={10} y={10} width={WIDTH - 20} height={HEIGHT - 20} rx={24} fill="none" stroke="#4b5a8b" strokeWidth={2.5} opacity={0.55} />

      {/* marquee */}
      <rect x={26} y={22} width={WIDTH - 52} height={82} rx={16} fill={power ? "#2b1e19" : "#121524"} stroke={power ? "#ffb347" : "#3b4568"} strokeWidth={4} />
      <rect x={34} y={30} width={WIDTH - 68} height={66} rx={11} fill={power ? "#ffb347" : "#242c44"} opacity={power ? 0.16 * glow : 0.4} />
      <text
        x={WIDTH / 2}
        y={78}
        textAnchor="middle"
        fontFamily='"DejaVu Sans", Arial, sans-serif'
        fontSize={38}
        fontWeight={900}
        letterSpacing={7}
        fill={power ? "#ffe3a8" : "#697494"}
        opacity={power ? 0.92 * glow + 0.08 : 0.7}
      >
        DRINKS
      </text>
      <circle cx={54} cy={63} r={9} fill={power ? "#ffd27a" : "#4a5678"} opacity={power ? glow : 0.6} />
      <circle cx={WIDTH - 54} cy={63} r={9} fill={power ? "#ffd27a" : "#4a5678"} opacity={power ? glow : 0.6} />

      {/* glass window */}
      <rect x={22} y={120} width={246} height={410} rx={14} fill="url(#lc-machine-window)" stroke="#3d4a73" strokeWidth={5} />
      <clipPath id="lc-window-clip">
        <rect x={26} y={124} width={238} height={402} rx={11} />
      </clipPath>
      <g clipPath="url(#lc-window-clip)">
        <rect x={26} y={124} width={238} height={402} fill="#ffb347" opacity={0.09 * glow} />
        {/* shelves, coils and cans */}
        {shelves.map((shelfY, rowIndex) => (
          <g key={shelfY}>
            <rect x={30} y={shelfY + 38} width={230} height={6} fill="#7d8fb5" opacity={0.65} />
            <rect x={30} y={shelfY + 44} width={230} height={4} fill="#0c1020" opacity={0.6} />
            {[0, 1, 2, 3].map((col) => {
              const cx = 58 + col * 54;
              const canColor = colors[(rowIndex * 2 + col) % colors.length];
              const selectedCan = rowIndex === 1 && col === 2;
              const jiggleY = jiggle * Math.sin((rowIndex + col) * 1.9 + shelfY) * 8;
              const jiggleR = jiggle * Math.sin((rowIndex * 2 + col) * 2.7) * 6;
              return (
                <g key={col} transform={`translate(0 ${jiggleY + (selectedCan ? jiggle * 2 : 0)})`}>
                  {/* spiral coil hint */}
                  <path
                    d={`M${cx - 22} ${shelfY + 2} q10 -10 20 0 q10 10 20 0 M${cx - 22} ${shelfY + 14} q10 -10 20 0 q10 10 20 0`}
                    fill="none"
                    stroke="#9aa9c7"
                    strokeWidth={2.5}
                    opacity={0.4}
                  />
                  <Can
                    x={cx}
                    y={shelfY + 4}
                    w={34}
                    h={54}
                    color={canColor}
                    rotation={jiggleR + (selectedCan && selected ? 3 : 0)}
                    opacity={selectedCan && selected ? 1 : 0.86}
                  />
                </g>
              );
            })}
          </g>
        ))}
        {/* glass reflections */}
        <polygon points="36,124 96,124 52,526 26,526" fill="#ffffff" opacity={0.07} />
        <polygon points="126,124 150,124 108,526 86,526" fill="#ffffff" opacity={0.04} />
        <rect x={26} y={124} width={238} height={402} fill="none" stroke="#ffd27a" strokeWidth={2} opacity={0.12 * glow} />
      </g>

      {/* control panel */}
      <rect x={278} y={120} width={100} height={410} rx={14} fill="#0b1022" stroke="#3a4670" strokeWidth={4} />
      {/* LED display */}
      <rect x={288} y={136} width={80} height={46} rx={8} fill="#061118" stroke="#283652" strokeWidth={3} />
      <text
        x={328}
        y={168}
        textAnchor="middle"
        fontFamily='"DejaVu Sans Mono", monospace'
        fontSize={24}
        fontWeight={700}
        fill={power ? "#6fe9ff" : "#2b3a4d"}
        opacity={power ? 0.95 : 0.7}
      >
        {selected ? "A1" : "---"}
      </text>
      {/* coin slot */}
      <rect x={296} y={204} width={64} height={62} rx={10} fill="#1a2138" stroke="#4a5a85" strokeWidth={3} />
      <rect x={318} y={214} width={20} height={44} rx={4} fill="#04060e" stroke="#ffb347" strokeWidth={2.5} opacity={0.95} />
      <text x={328} y={282} textAnchor="middle" fontSize={12} fill="#93a4c7" fontFamily='"DejaVu Sans", Arial, sans-serif' letterSpacing={1}>
        COIN
      </text>
      {/* buttons */}
      {[0, 1, 2].map((row) =>
        [0, 1].map((col) => {
          const bx = 296 + col * 38;
          const by = 314 + row * 48;
          const isSelected = selected && row === 0 && col === 0;
          return (
            <g key={`${row}-${col}`}>
              <rect
                x={bx}
                y={by}
                width={32}
                height={36}
                rx={7}
                fill={isSelected ? "#ffd27a" : "#1d2742"}
                stroke={isSelected ? "#fff0b8" : "#4f5f8c"}
                strokeWidth={isSelected ? 3 : 2}
                opacity={isSelected ? 1 : 0.9}
              />
              <circle cx={bx + 16} cy={by + 18} r={7} fill={isSelected ? "#ff9a3d" : "#6f82ad"} opacity={isSelected ? 1 : 0.65} />
            </g>
          );
        }),
      )}
      {/* coin return */}
      <rect x={300} y={468} width={56} height={38} rx={8} fill="#10162a" stroke="#3e4b72" strokeWidth={3} />
      <rect x={310} y={480} width={36} height={8} rx={3} fill="#050812" />

      {/* dispensing tray */}
      <rect x={44} y={720} width={310} height={112} rx={16} fill="#080b16" stroke="#4a5a85" strokeWidth={5} />
      <rect x={60} y={736} width={278} height={76} rx={10} fill="#02040a" />
      <rect x={60} y={736} width={278} height={76} rx={10} fill="#ffb347" opacity={0.1 + trayPulse * 0.35} />
      <rect x={44} y={720} width={310} height={14} rx={7} fill="#2a3558" />
      <path d="M174 744 L250 744 L240 770 L184 770 Z" fill="#1a223b" stroke="#6577a2" strokeWidth={3} opacity={0.9} />
      <rect x={150} y={785} width={124} height={22} rx={8} fill="#ffb347" opacity={0.35 + trayPulse * 0.5} />

      {/* bottom vent */}
      <rect x={48} y={846} width={304} height={16} rx={8} fill="#060913" stroke="#2c3759" strokeWidth={2} />
    </g>
  );
};

// ------------------------------------------------------------------ vending interior close-up

export const VendingInterior: FC<{
  readonly frame: number;
  readonly duration: number;
}> = ({ frame, duration }) => {
  const spinProgress = clamp((frame - 2) / Math.max(1, duration * 0.42));
  const coilRotation = spinProgress * 300;
  const slide = clamp((frame - 8) / Math.max(1, duration * 0.45));
  const canX = lerp(500, 690, slide);
  const canTilt = slide > 0.75 ? lerp(0, -17, (slide - 0.75) / 0.25) : 0;
  const stuck = slide >= 1;
  const wobble = stuck ? Math.sin(frame * 1.9) * 1.6 * Math.exp(-Math.max(0, frame - 16) * 0.15) : 0;
  const colors: CanColor[] = ["cyan", "purple", "lime", "blue", "orange", "red"];
  return (
    <g>
      <defs>
        <linearGradient id="lc-int-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#171a2f" />
          <stop offset="55%" stopColor="#0c1022" />
          <stop offset="100%" stopColor="#060812" />
        </linearGradient>
        <linearGradient id="lc-int-shelf" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#b9c6e2" />
          <stop offset="100%" stopColor="#4c5a7d" />
        </linearGradient>
        <radialGradient id="lc-int-light" cx="42%" cy="28%" r="64%">
          <stop offset="0%" stopColor="#ffe0a8" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#ffb347" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={1080} height={1920} fill="url(#lc-int-bg)" />
      <rect width={1080} height={1920} fill="url(#lc-int-light)" />

      {/* interior frame */}
      <rect x={36} y={120} width={1008} height={1680} rx={28} fill="none" stroke="#3b4a72" strokeWidth={14} />
      <rect x={64} y={152} width={952} height={1616} rx={20} fill="none" stroke="#1a2542" strokeWidth={4} />

      {/* upper shelves */}
      {[300, 540, 780].map((shelfY, row) => (
        <g key={shelfY}>
          <rect x={70} y={shelfY + 150} width={940} height={22} rx={8} fill="url(#lc-int-shelf)" />
          <rect x={70} y={shelfY + 172} width={940} height={12} fill="#070a15" opacity={0.7} />
          {[0, 1, 2, 3].map((col) => {
            const cx = 150 + col * 180;
            const jiggle = row === 1 ? Math.sin(frame * 1.4 + col) * 2 : 0;
            return (
              <g key={col} transform={`translate(0 ${jiggle})`}>
                <path
                  d={`M${cx - 62} ${shelfY + 20} q22 -30 44 0 q22 30 44 0 M${cx - 62} ${shelfY + 62} q22 -30 44 0 q22 30 44 0 M${cx - 62} ${shelfY + 104} q22 -30 44 0 q22 30 44 0`}
                  fill="none"
                  stroke="#9dadcc"
                  strokeWidth={8}
                  strokeLinecap="round"
                  opacity={0.5}
                />
                <Can x={cx} y={shelfY + 82} w={72} h={124} color={colors[(row * 2 + col) % colors.length]} />
              </g>
            );
          })}
        </g>
      ))}

      {/* active shelf (middle-lower) with dispensing coil */}
      <rect x={60} y={1410} width={960} height={26} rx={9} fill="url(#lc-int-shelf)" />
      <rect x={60} y={1436} width={960} height={14} fill="#070a15" opacity={0.8} />
      {/* spiral dispensing coil — scrolls horizontally while the motor turns */}
      <clipPath id="lc-coil-clip">
        <rect x={350} y={1210} width={560} height={190} rx={20} />
      </clipPath>
      <g clipPath="url(#lc-coil-clip)">
        {[1296, 1326, 1356].map((coilY, index) => {
          const scroll = ((spinProgress * 160 + index * 26) % 52);
          return (
            <g key={coilY} transform={`translate(${-scroll} 0)`}>
              {Array.from({ length: 14 }, (_, i) => {
                const x = 330 + i * 52;
                return (
                  <path
                    key={i}
                    d={`M${x} ${coilY} q13 -26 26 0 q13 26 26 0`}
                    fill="none"
                    stroke={index === 1 ? "#d9e3f7" : "#a9b8d8"}
                    strokeWidth={index === 1 ? 15 : 12}
                    strokeLinecap="round"
                    opacity={index === 1 ? 0.95 : 0.8}
                  />
                );
              })}
            </g>
          );
        })}
        {/* rotating motor gear at the coil end */}
        <g transform={`translate(408 1330) rotate(${coilRotation})`}>
          <circle r={46} fill="#1b2338" stroke="#8fa0c4" strokeWidth={7} />
          {Array.from({ length: 8 }, (_, i) => (
            <rect
              key={i}
              x={-8}
              y={-64}
              width={16}
              height={26}
              rx={5}
              fill="#b9c7e4"
              transform={`rotate(${i * 45})`}
            />
          ))}
          <circle r={15} fill="#ffb347" />
        </g>
      </g>

      {/* adjacent cans */}
      <Can x={190} y={1300} w={82} h={150} color="cyan" />
      <Can x={330} y={1302} w={78} h={142} color="purple" />
      <Can x={880} y={1300} w={82} h={150} color="lime" />
      <Can x={980} y={1302} w={72} h={138} color="blue" opacity={0.8} />

      {/* selected can moving forward / stuck at edge */}
      <g transform={`translate(${canX + wobble} 1270) rotate(${canTilt + wobble * 0.7})`}>
        <ellipse cx={0} cy={120} rx={70} ry={14} fill="#000000" opacity={0.35} />
        <Can x={0} y={0} w={112} h={198} color="orange" rotation={0} />
        {slide > 0.2 && slide < 1 ? (
          <g stroke="#ffe6b0" strokeWidth={6} strokeLinecap="round" opacity={0.7}>
            <path d={`M-120 ${-40} L-176 ${-40}`} />
            <path d={`M-116 ${0} L-184 ${0}`} />
            <path d={`M-120 ${40} L-170 ${40}`} />
          </g>
        ) : null}
        {stuck ? (
          <g>
            <path d="M86 70 L136 82" stroke="#ffd27a" strokeWidth={8} strokeLinecap="round" />
            <path d="M80 96 L126 112" stroke="#ffd27a" strokeWidth={6} strokeLinecap="round" opacity={0.75} />
          </g>
        ) : null}
      </g>

      {/* ledge lip where can gets stuck */}
      <rect x={730} y={1382} width={210} height={30} rx={8} fill="#d9e3f5" stroke="#59698f" strokeWidth={4} />
      <path d="M748 1398 L900 1398" stroke="#ff8a3d" strokeWidth={4} opacity={0.6} />

      {/* glass front reflection */}
      <polygon points="130,120 330,120 120,1800 40,1800" fill="#ffffff" opacity={0.045} />
      <polygon points="700,120 770,120 470,1800 410,1800" fill="#ffffff" opacity={0.035} />
      <rect x={36} y={120} width={1008} height={1680} rx={28} fill="none" stroke="#54d5ff" strokeWidth={4} opacity={0.18} />

      {/* status light */}
      <circle cx={960} cy={220} r={14} fill={stuck ? "#ff5d5d" : "#7cffb2"} opacity={0.9} />
      <circle cx={960} cy={220} r={28} fill={stuck ? "#ff5d5d" : "#7cffb2"} opacity={0.18} />
    </g>
  );
};

// ------------------------------------------------------------------ misc effects

export const Sparkle: FC<{
  readonly x: number;
  readonly y: number;
  readonly size?: number;
  readonly opacity?: number;
  readonly color?: string;
}> = ({ x, y, size = 18, opacity = 1, color = "#fff3b0" }) => (
  <g transform={`translate(${x} ${y})`} opacity={opacity}>
    <path
      d={`M0 ${-size} L${size * 0.22} ${-size * 0.22} L${size} 0 L${size * 0.22} ${size * 0.22} L0 ${size} L${-size * 0.22} ${size * 0.22} L${-size} 0 L${-size * 0.22} ${-size * 0.22} Z`}
      fill={color}
    />
  </g>
);

export const ImpactLines: FC<{
  readonly x: number;
  readonly y: number;
  readonly amount: number;
  readonly color?: string;
}> = ({ x, y, amount, color = "#ffd27a" }) => {
  if (amount <= 0.01) return null;
  return (
    <g transform={`translate(${x} ${y})`} opacity={clamp(amount)}>
      {Array.from({ length: 10 }, (_, i) => {
        const angle = (i / 10) * Math.PI * 2;
        const inner = 80 + (i % 2) * 16;
        const outer = inner + 46 * clamp(amount);
        return (
          <line
            key={i}
            x1={Math.cos(angle) * inner}
            y1={Math.sin(angle) * inner}
            x2={Math.cos(angle) * outer}
            y2={Math.sin(angle) * outer}
            stroke={color}
            strokeWidth={6}
            strokeLinecap="round"
          />
        );
      })}
    </g>
  );
};
