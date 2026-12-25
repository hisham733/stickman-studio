import React from "react";
import { loadFont as loadAnton } from "@remotion/google-fonts/Anton";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { Cloud, Money, Tree, type Look } from "../../../../ai_project/animation/remotion-ai-video/src/viral/engine";

const anton = loadAnton();
const inter = loadInter("normal", { weights: ["400", "500", "600", "700", "800"], subsets: ["latin"] });

export const DISPLAY = `${anton.fontFamily}, Impact, "Arial Narrow", sans-serif`;
export const SANS = `${inter.fontFamily}, "Segoe UI", system-ui, sans-serif`;

export const C = {
  midnight: "#060d18",
  navy: "#0a1728",
  night: "#0d1c31",
  slate: "#162b43",
  steel: "#2d4259",
  blue: "#3f6f9f",
  paleblue: "#89a7bd",
  mist: "#a9bdc8",
  fog: "#cbd7da",
  white: "#f5f3ec",
  paper: "#efe5cf",
  cream: "#d8ccb3",
  amber: "#e6a94a",
  gold: "#f4c66d",
  red: "#d4574e",
  crimson: "#96362f",
  teal: "#2f7472",
  green: "#1d4d3e",
  pine: "#153c33",
  pineDark: "#0b2625",
  forestNight: "#071c1c",
  wood: "#3d2a1f",
  leather: "#6d442c",
  metal: "#6d7d8b",
  grey: "#7e8e9e",
} as const;

export const LOOK_COOPER: Look = { suit: true, shades: true };
export const LOOK_ATTENDANT: Look = { skirt: true, bun: true, color: C.blue };
export const LOOK_AGENT_A: Look = { suit: true, hat: "fedora" };
export const LOOK_AGENT_B: Look = { suit: true };
export const LOOK_PILOT: Look = { suit: true, hat: "cap", color: C.slate };
export const LOOK_CLERK: Look = { skirt: true, bun: true, color: C.teal };
export const LOOK_BOY: Look = { color: C.red, head: 1.03 };
export const LOOK_PASSENGER: Look = { color: C.steel };
export const LOOK_PASSENGER_B: Look = { color: C.teal };
export const LOOK_PASSENGER_C: Look = { color: C.leather };

export const talk = (f: number, on = true) => (on ? 0.3 + 0.7 * Math.abs(Math.sin(f * 0.72)) : 0);

export const DocDefs: React.FC = () => (
  <defs>
    <linearGradient id="cd-dusk" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#071426" />
      <stop offset="48%" stopColor="#173253" />
      <stop offset="76%" stopColor="#8a5f52" />
      <stop offset="100%" stopColor="#d79a5f" />
    </linearGradient>
    <linearGradient id="cd-night" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#030812" />
      <stop offset="55%" stopColor="#0b1c33" />
      <stop offset="100%" stopColor="#18314d" />
    </linearGradient>
    <linearGradient id="cd-night-horizon" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#07101d" />
      <stop offset="68%" stopColor="#122844" />
      <stop offset="100%" stopColor="#30455c" />
    </linearGradient>
    <linearGradient id="cd-overcast" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#526477" />
      <stop offset="55%" stopColor="#95a8b5" />
      <stop offset="100%" stopColor="#d3d9d7" />
    </linearGradient>
    <linearGradient id="cd-water" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#537489" />
      <stop offset="45%" stopColor="#284b63" />
      <stop offset="100%" stopColor="#122c40" />
    </linearGradient>
    <linearGradient id="cd-water-night" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#172d43" />
      <stop offset="100%" stopColor="#050d18" />
    </linearGradient>
    <linearGradient id="cd-wood" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#66452d" />
      <stop offset="100%" stopColor="#2a1a12" />
    </linearGradient>
    <linearGradient id="cd-metal" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#9eabb5" />
      <stop offset="100%" stopColor="#435464" />
    </linearGradient>
    <linearGradient id="cd-paper" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#f8f0db" />
      <stop offset="100%" stopColor="#c9b995" />
    </linearGradient>
    <linearGradient id="cd-cabin-wall" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#20374d" />
      <stop offset="55%" stopColor="#13263a" />
      <stop offset="100%" stopColor="#0b1725" />
    </linearGradient>
    <radialGradient id="cd-vignette" cx="50%" cy="46%" r="74%">
      <stop offset="55%" stopColor="#000000" stopOpacity="0" />
      <stop offset="100%" stopColor="#000000" stopOpacity="0.7" />
    </radialGradient>
    <radialGradient id="cd-spot" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#ffe2ad" stopOpacity="0.7" />
      <stop offset="55%" stopColor="#ffd68a" stopOpacity="0.18" />
      <stop offset="100%" stopColor="#000000" stopOpacity="0" />
    </radialGradient>
    <radialGradient id="cd-window-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#ffce7b" stopOpacity="0.88" />
      <stop offset="100%" stopColor="#f09d42" stopOpacity="0.12" />
    </radialGradient>
    <linearGradient id="cd-fog" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#b6c8cb" stopOpacity="0" />
      <stop offset="50%" stopColor="#b6c8cb" stopOpacity="0.22" />
      <stop offset="100%" stopColor="#b6c8cb" stopOpacity="0" />
    </linearGradient>
    <linearGradient id="cd-shade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#000000" stopOpacity="0" />
      <stop offset="100%" stopColor="#000000" stopOpacity="0.62" />
    </linearGradient>
    <pattern id="cd-rain" width="120" height="180" patternUnits="userSpaceOnUse">
      <path d="M18 0 L4 62 M76 38 L62 100 M104 96 L90 158" stroke="#c4d6e4" strokeWidth="2" opacity="0.36" fill="none" />
    </pattern>
    <pattern id="cd-grain" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="5" cy="7" r="1.1" fill="#ffffff" opacity="0.14" />
      <circle cx="18" cy="16" r="1.2" fill="#000000" opacity="0.22" />
      <circle cx="11" cy="21" r="0.8" fill="#ffffff" opacity="0.08" />
    </pattern>
    <pattern id="cd-grid" width="64" height="64" patternUnits="userSpaceOnUse">
      <path d="M64 0 H0 V64" stroke="#ffffff" strokeOpacity="0.08" strokeWidth="1" fill="none" />
    </pattern>
    <pattern id="cd-stripes-dark" width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
      <rect width="15" height="30" fill="#000000" opacity="0.14" />
    </pattern>
    <filter id="cd-glow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="18" />
    </filter>
    <filter id="cd-soft" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="3" />
    </filter>
  </defs>
);

export const Vignette: React.FC = () => (
  <g pointerEvents="none">
    <rect x={0} y={0} width={1080} height={1920} fill="url(#cd-vignette)" />
    <rect x={0} y={0} width={1080} height={1920} fill="url(#cd-grain)" opacity={0.34} />
  </g>
);

export const Rain: React.FC<{ readonly f: number; readonly opacity?: number; readonly count?: number }> = ({ f, opacity = 0.35, count = 34 }) => (
  <g opacity={opacity} stroke="#c4d8e8" strokeWidth={2} strokeLinecap="round">
    {Array.from({ length: count }, (_, i) => {
      const x = ((i * 173 + 37) % 1180) - 40;
      const speed = 23 + (i % 5) * 5;
      const y = ((i * 241 + f * speed) % 2120) - 70;
      const len = 28 + (i % 4) * 16;
      return <line key={i} x1={x} y1={y} x2={x - len * 0.3} y2={y + len} />;
    })}
  </g>
);

export const Stars: React.FC<{ readonly f: number; readonly count?: number; readonly opacity?: number }> = ({ f, count = 34, opacity = 0.55 }) => (
  <g fill="#e9e4d2" opacity={opacity}>
    {Array.from({ length: count }, (_, i) => {
      const x = (i * 277 + 43) % 1060 + 10;
      const y = (i * 149 + 61) % 900 + 30;
      const r = 1.2 + (i % 3) * 0.8;
      return <circle key={i} cx={x} cy={y} r={r} opacity={0.45 + 0.45 * Math.abs(Math.sin(f * 0.025 + i * 1.7))} />;
    })}
  </g>
);

export const Pine: React.FC<{ readonly x: number; readonly y: number; readonly s?: number; readonly color?: string; readonly opacity?: number }> = ({
  x,
  y,
  s = 1,
  color = C.pine,
  opacity = 1,
}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} opacity={opacity}>
    <rect x={-8} y={-26} width={16} height={46} fill="#2a221c" />
    <path d="M0 -285 L64 -118 L28 -124 L84 8 L40 0 L98 98 L-98 98 L-40 0 L-84 8 L-28 -124 L-64 -118 Z" fill={color} stroke="#061412" strokeWidth={5} strokeLinejoin="round" />
    <path d="M0 -260 L10 -110 M0 -120 L22 60" stroke="#ffffff" strokeOpacity="0.08" strokeWidth={4} fill="none" />
  </g>
);

export const ForestLayer: React.FC<{
  readonly f: number;
  readonly y: number;
  readonly scale?: number;
  readonly color?: string;
  readonly count?: number;
  readonly opacity?: number;
  readonly drift?: number;
}> = ({ f, y, scale = 1, color = C.pine, count = 9, opacity = 1, drift = 0 }) => (
  <g opacity={opacity}>
    {Array.from({ length: count }, (_, i) => {
      const base = -120 + i * (1320 / Math.max(1, count - 1));
      const x = base + Math.sin(f * 0.012 + i * 1.4) * drift + ((i * 53) % 31) - 15;
      const yy = y + ((i * 37) % 44);
      const ss = scale * (0.84 + ((i * 19) % 32) / 90);
      return <Pine key={i} x={x} y={yy} s={ss} color={color} />;
    })}
  </g>
);

export const FogBand: React.FC<{ readonly y: number; readonly h?: number; readonly opacity?: number }> = ({ y, h = 180, opacity = 0.7 }) => (
  <rect x={-80} y={y} width={1240} height={h} fill="url(#cd-fog)" opacity={opacity} />
);

export const CabinWindow: React.FC<{ readonly x: number; readonly y: number; readonly w?: number; readonly h?: number; readonly f?: number }> = ({
  x,
  y,
  w = 118,
  h = 138,
  f = 0,
}) => (
  <g>
    <rect x={x - 8} y={y - 8} width={w + 16} height={h + 16} rx={28} fill="#0b1724" />
    <rect x={x} y={y} width={w} height={h} rx={20} fill="#16283d" stroke="#7d93a5" strokeWidth={5} />
    <circle cx={x + w * 0.66} cy={y + h * 0.3} r={22} fill="#b5c7d6" opacity={0.3 + 0.12 * Math.sin(f * 0.05)} />
    <path d={`M${x + 8} ${y + h * 0.62} Q${x + w * 0.5} ${y + h * 0.52} ${x + w - 6} ${y + h * 0.68}`} stroke="#6a8298" strokeWidth={6} fill="none" opacity={0.5} />
  </g>
);

export const AirplaneCabinBackdrop: React.FC<{ readonly f: number; readonly doorOpen?: boolean; readonly cockpitGlow?: number }> = ({
  f,
  doorOpen = false,
  cockpitGlow = 0,
}) => (
  <g>
    <rect x={-100} y={-80} width={1280} height={2080} fill="url(#cd-cabin-wall)" />
    <path d="M-80 300 Q540 170 1160 300 L1160 510 Q540 400 -80 510 Z" fill="#0a1624" stroke="#334e67" strokeWidth={6} />
    <path d="M-80 420 Q540 320 1160 420" stroke="#4c6580" strokeWidth={4} fill="none" opacity={0.65} />
    {[160, 380, 600, 820, 1040].map((x) => (
      <rect key={x} x={x - 88} y={314 - Math.abs(540 - x) * 0.11} width={176} height={52} rx={16} fill="#182b3e" stroke="#3d5369" strokeWidth={3} />
    ))}
    <rect x={-80} y={520} width={1240} height={160} fill="#0d1c2c" />
    {[130, 350, 730, 950].map((x) => (
      <CabinWindow key={x} x={x} y={586} f={f} />
    ))}
    {doorOpen ? (
      <g>
        <rect x={470} y={560} width={170} height={430} rx={24} fill="#030b14" stroke="#6d8294" strokeWidth={9} />
        <rect x={486} y={576} width={138} height={398} rx={16} fill="url(#cd-night)" />
        <Rain f={f} opacity={0.9} count={10} />
      </g>
    ) : null}
    <g>
      <rect x={822} y={566} width={170} height={404} rx={18} fill="#091420" stroke="#718596" strokeWidth={7} />
      <rect x={838} y={590} width={138} height={118} rx={10} fill={cockpitGlow > 0 ? "#c3934b" : "#0d2535"} opacity={0.6 + cockpitGlow * 0.3} />
      <rect x={840} y={732} width={136} height={26} rx={8} fill="#30485e" />
      <text x={907} y={636} textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize={20} fill={C.paper} letterSpacing={2}>COCKPIT</text>
    </g>
    <rect x={-80} y={994} width={1240} height={220} fill="#0a1827" />
    <path d="M-80 1216 H1160 V1960 H-80 Z" fill="#0d2031" />
    <path d="M220 1216 L120 1960 M860 1216 L960 1960" stroke="#263f55" strokeWidth={5} opacity={0.55} />
    <rect x={-80} y={1210} width={1240} height={10} fill="#61788b" opacity={0.45} />
  </g>
);

export const SeatRow: React.FC<{ readonly ys: readonly number[]; readonly x: number; readonly flip?: 1 | -1 }> = ({ ys, x, flip = 1 }) => (
  <g transform={`translate(${x} 0) scale(${flip} 1)`}>
    {ys.map((y) => (
      <g key={y} transform={`translate(0 ${y})`}>
        <rect x={-74} y={-242} width={148} height={242} rx={32} fill="#1f3b57" stroke="#08121e" strokeWidth={9} />
        <rect x={-52} y={-328} width={104} height={100} rx={28} fill="#294966" stroke="#08121e" strokeWidth={8} />
        <rect x={-48} y={-214} width={96} height={18} rx={8} fill="#456684" opacity={0.55} />
      </g>
    ))}
  </g>
);

export const SignBoard: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly text: string;
  readonly sub?: string;
  readonly fill?: string;
  readonly border?: string;
  readonly textFill?: string;
  readonly size?: number;
  readonly rot?: number;
}> = ({ x, y, w, h, text, sub, fill = C.navy, border = C.amber, textFill = C.white, size = 48, rot = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`}>
    <rect x={-w / 2 + 8} y={-h / 2 + 10} width={w} height={h} rx={8} fill="#000000" opacity={0.35} />
    <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={8} fill={fill} stroke={border} strokeWidth={6} />
    <text x={0} y={sub ? -6 : size * 0.32} textAnchor="middle" fontFamily={SANS} fontWeight={800} fontSize={size} fill={textFill} letterSpacing={3}>
      {text}
    </text>
    {sub ? (
      <text x={0} y={h * 0.27} textAnchor="middle" fontFamily={SANS} fontWeight={600} fontSize={size * 0.46} fill={C.amber} letterSpacing={4}>
        {sub}
      </text>
    ) : null}
  </g>
);

export const Ticket: React.FC<{ readonly x: number; readonly y: number; readonly s?: number; readonly rot?: number; readonly reveal?: number }> = ({
  x,
  y,
  s = 1,
  rot = -7,
  reveal = 1,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <rect x={-330} y={-210} width={660} height={420} rx={22} fill="#000000" opacity={0.3} transform="translate(12 16)" />
    <rect x={-330} y={-210} width={660} height={420} rx={22} fill="url(#cd-paper)" stroke={C.midnight} strokeWidth={8} />
    <line x1={190} y1={-210} x2={190} y2={210} stroke={C.midnight} strokeWidth={5} strokeDasharray="12 12" opacity={0.55} />
    <text x={-270} y={-118} fontFamily={SANS} fontWeight={800} fontSize={30} fill={C.crimson} letterSpacing={5}>ONE WAY</text>
    <text x={-270} y={-32} fontFamily={SANS} fontWeight={800} fontSize={62} fill={C.midnight}>PORTLAND</text>
    <path d="M-40 -58 H60 M30 -82 L62 -56 L30 -30" stroke={C.crimson} strokeWidth={9} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <text x={-270} y={82} fontFamily={SANS} fontWeight={800} fontSize={62} fill={C.midnight}>SEATTLE</text>
    <text x={-270} y={154} fontFamily={SANS} fontWeight={700} fontSize={28} fill={C.slate} letterSpacing={2}>PASSENGER</text>
    {reveal > 0 ? (
      <text x={-270} y={188} fontFamily={DISPLAY} fontSize={54} fill={C.midnight} opacity={reveal}>DAN COOPER</text>
    ) : null}
    <text x={256} y={-120} textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize={20} fill={C.slate} letterSpacing={2}>FLIGHT</text>
    <text x={256} y={-46} textAnchor="middle" fontFamily={DISPLAY} fontSize={86} fill={C.crimson}>305</text>
    <text x={256} y={72} textAnchor="middle" fontFamily={SANS} fontWeight={700} fontSize={22} fill={C.slate} letterSpacing={3}>NOV 24</text>
    <text x={256} y={110} textAnchor="middle" fontFamily={DISPLAY} fontSize={62} fill={C.midnight}>1971</text>
  </g>
);

export const CashBundle: React.FC<{ readonly x: number; readonly y: number; readonly s?: number; readonly rot?: number; readonly loose?: number }> = ({
  x,
  y,
  s = 1,
  rot = 0,
  loose = 0,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <rect x={-96} y={-66} width={192} height={132} rx={8} fill="#4d9c68" stroke={C.midnight} strokeWidth={7} />
    <rect x={-84} y={-56} width={168} height={112} rx={4} fill="#d9d0b5" stroke={C.midnight} strokeWidth={4} opacity={0.85} />
    <rect x={-18} y={-62} width={36} height={124} fill="#e7dfc8" stroke={C.midnight} strokeWidth={3} />
    <circle cx={0} cy={0} r={17} fill="none" stroke={C.crimson} strokeWidth={5} />
    {loose > 0
      ? Array.from({ length: Math.min(3, Math.ceil(loose)) }, (_, i) => (
          <g key={i} opacity={loose}>
            <Money x={-124 + i * 118} y={-78 - (i % 2) * 26} s={0.64} rot={-18 + i * 16} />
          </g>
        ))
      : null}
  </g>
);

export const ParachutePack: React.FC<{ readonly x: number; readonly y: number; readonly s?: number; readonly rot?: number }> = ({ x, y, s = 1, rot = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <rect x={-84} y={-102} width={168} height={204} rx={38} fill="#52665a" stroke={C.midnight} strokeWidth={8} />
    <path d="M-54 -102 Q-78 -150 -28 -155 Q0 -188 32 -152 Q78 -144 54 -102" fill="none" stroke={C.midnight} strokeWidth={12} strokeLinecap="round" />
    <path d="M-54 -54 H54 M-64 2 H64 M-54 58 H54" stroke="#b6c4b1" strokeWidth={8} opacity={0.7} />
    <rect x={-12} y={-76} width={24} height={150} rx={4} fill={C.amber} opacity={0.9} />
  </g>
);

export const RottedPackage: React.FC<{ readonly x: number; readonly y: number; readonly s?: number; readonly rot?: number; readonly open?: number }> = ({
  x,
  y,
  s = 1,
  rot = 0,
  open = 0,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <rect x={-118} y={-70} width={236} height={140} rx={18} fill="#5e4a35" stroke={C.midnight} strokeWidth={8} />
    <path d="M-92 -52 Q-20 -20 18 -54 T90 -40 M-72 34 Q8 6 82 34" stroke="#2f251c" strokeWidth={7} fill="none" opacity={0.8} />
    <rect x={-118} y={-70} width={236} height={34} rx={14} fill="#776046" opacity={0.6} />
    {open > 0
      ? Array.from({ length: 3 }, (_, i) => (
          <g key={i} transform={`translate(${-68 + i * 68} ${-82 - open * 22 * (1 - i * 0.12)}) rotate(${-18 + i * 14})`}>
            <rect x={-46} y={-25} width={92} height={50} rx={4} fill="#c9d2ac" stroke={C.midnight} strokeWidth={5} opacity={0.25 + open * 0.75} />
            <circle cx={0} cy={0} r={11} fill="none" stroke="#496a4a" strokeWidth={3} opacity={open} />
          </g>
        ))
      : null}
  </g>
);

export const Briefcase: React.FC<{ readonly x: number; readonly y: number; readonly s?: number; readonly rot?: number; readonly open?: number }> = ({
  x,
  y,
  s = 1,
  rot = 0,
  open = 0,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <path d="M-66 -78 Q-66 -116 0 -116 Q66 -116 66 -78" fill="none" stroke={C.midnight} strokeWidth={11} strokeLinecap="round" />
    <rect x={-150} y={-76} width={300} height={184} rx={18} fill={C.leather} stroke={C.midnight} strokeWidth={9} />
    <rect x={-132} y={-58} width={264} height={148} rx={10} fill="#7d5034" stroke="#4c2f1e" strokeWidth={4} />
    <rect x={-24} y={-42} width={48} height={34} rx={6} fill={C.gold} stroke={C.midnight} strokeWidth={5} />
    <path d="M-132 32 H132" stroke="#4c2f1e" strokeWidth={5} />
    <rect x={-16} y={18} width={32} height={28} rx={4} fill={C.midnight} />
    {open > 0 ? (
      <g transform={`rotate(${-26 * open} -150 -76)`}>
        <rect x={-150} y={-206} width={300} height={136} rx={16} fill={C.leather} stroke={C.midnight} strokeWidth={9} />
        <rect x={-126} y={-190} width={252} height={104} rx={8} fill="#3a2418" />
      </g>
    ) : null}
  </g>
);

export const EvidenceMarker: React.FC<{ readonly x: number; readonly y: number; readonly n: number; readonly s?: number }> = ({ x, y, n, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0 -70 L68 44 L-68 44 Z" fill={C.gold} stroke={C.midnight} strokeWidth={7} strokeLinejoin="round" />
    <text x={0} y={25} textAnchor="middle" fontFamily={DISPLAY} fontSize={64} fill={C.midnight}>{n}</text>
  </g>
);

export const FileFolder: React.FC<{ readonly x: number; readonly y: number; readonly rot?: number; readonly label?: string; readonly tab?: string }> = ({
  x,
  y,
  rot = -3,
  label = "D.B. COOPER",
  tab = "CASE FILE",
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`}>
    <rect x={-250} y={-168} width={500} height={336} rx={12} fill="#b38855" stroke={C.midnight} strokeWidth={9} />
    <path d="M-250 -168 H-30 L0 -116 H-250 Z" fill="#c59a62" stroke={C.midnight} strokeWidth={8} strokeLinejoin="round" />
    <rect x={-200} y={-148} width={176} height={50} rx={4} fill={C.paper} stroke={C.midnight} strokeWidth={4} />
    <text x={-112} y={-112} textAnchor="middle" fontFamily={SANS} fontWeight={800} fontSize={28} fill={C.crimson} letterSpacing={2}>{tab}</text>
    <rect x={-224} y={-64} width={448} height={206} rx={6} fill={C.paper} stroke={C.midnight} strokeWidth={5} />
    <text x={-190} y={-6} fontFamily={SANS} fontWeight={800} fontSize={40} fill={C.midnight} letterSpacing={3}>{label}</text>
    <path d="M-190 30 H170 M-190 66 H120 M-190 102 H194" stroke="#7d7768" strokeWidth={7} opacity={0.65} />
    <rect x={122} y={90} width={86} height={60} rx={3} fill="none" stroke={C.crimson} strokeWidth={4} opacity={0.6} transform="rotate(-9 165 120)" />
  </g>
);

export const ArchiveBox: React.FC<{ readonly x: number; readonly y: number; readonly s?: number; readonly label?: string; readonly rot?: number }> = ({
  x,
  y,
  s = 1,
  label = "ARCHIVE",
  rot = 0,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <rect x={-150} y={-100} width={300} height={200} fill="#b08b5c" stroke={C.midnight} strokeWidth={8} />
    <rect x={-150} y={-122} width={300} height={52} fill="#c8a26f" stroke={C.midnight} strokeWidth={7} />
    <rect x={-78} y={-44} width={156} height={62} fill={C.paper} stroke={C.midnight} strokeWidth={4} />
    <text x={0} y={-4} textAnchor="middle" fontFamily={SANS} fontWeight={800} fontSize={25} fill={C.midnight} letterSpacing={2}>{label}</text>
  </g>
);

export const LaptopOrRadio: React.FC<{ readonly x: number; readonly y: number; readonly s?: number; readonly glow?: number }> = ({ x, y, s = 1, glow = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x={-90} y={-64} width={180} height={110} rx={10} fill="#172b3a" stroke={C.midnight} strokeWidth={8} />
    <rect x={-70} y={-46} width={140} height={50} rx={4} fill={glow > 0 ? "#c8a04e" : "#253c4d"} opacity={0.6 + glow * 0.3} />
    {[-54, -30, -6, 18, 42].map((xx) => <circle key={xx} cx={xx} cy={25} r={5} fill="#7f95a5" />)}
    <line x1={18} y1={-64} x2={32} y2={-118} stroke={C.midnight} strokeWidth={6} />
    <circle cx={32} cy={-122} r={6} fill={C.amber} />
  </g>
);

export const LampCone: React.FC<{ readonly x: number; readonly y: number; readonly w?: number; readonly h?: number; readonly opacity?: number }> = ({
  x,
  y,
  w = 540,
  h = 720,
  opacity = 0.55,
}) => (
  <g opacity={opacity}>
    <path d={`M${x - 60} ${y} L${x + 60} ${y} L${x + w} ${y + h} L${x - w} ${y + h} Z`} fill="url(#cd-fog)" />
    <ellipse cx={x} cy={y + 12} rx={86} ry={24} fill="#ffdf9f" opacity={0.55} />
    <rect x={x - 36} y={y - 120} width={72} height={120} rx={10} fill="#93623a" stroke={C.midnight} strokeWidth={7} />
  </g>
);

export const Strap: React.FC<{ readonly place: string; readonly time: string; readonly f: number }> = ({ place, time, f }) => (
  <div style={{ position: "absolute", left: 54, top: 124, color: C.white, fontFamily: SANS, opacity: 0.95 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <div style={{ width: 8, height: 44, background: C.amber, boxShadow: `0 0 ${18 + Math.sin(f * 0.04) * 5}px rgba(230,169,74,.5)` }} />
      <div>
        <div style={{ fontSize: 25, fontWeight: 800, letterSpacing: 4, textTransform: "uppercase", textShadow: "0 2px 12px #000" }}>{place}</div>
        <div style={{ marginTop: 4, fontSize: 15, fontWeight: 600, letterSpacing: 4, color: C.gold, textTransform: "uppercase", textShadow: "0 2px 10px #000" }}>{time}</div>
      </div>
    </div>
  </div>
);

export const Handle: React.FC<{ readonly f: number; readonly opacity?: number }> = ({ f, opacity = 0.9 }) => (
  <div style={{ position: "absolute", left: 54, top: 48, display: "flex", alignItems: "center", gap: 12, opacity, fontFamily: SANS }}>
    <div style={{ width: 12, height: 12, background: C.amber, transform: "rotate(45deg)", boxShadow: `0 0 ${10 + Math.sin(f * 0.06) * 4}px rgba(230,169,74,.55)` }} />
    <div style={{ color: C.white, fontSize: 19, fontWeight: 700, letterSpacing: 1.4, textShadow: "0 2px 10px #000" }}>
      THE MAN WHO VANISHED WITH <span style={{ color: C.gold }}>$200,000</span>
    </div>
  </div>
);

export const DocSvgFrame: React.FC<{ readonly children: React.ReactNode }> = ({ children }) => (
  <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
    <DocDefs />
    {children}
  </svg>
);

export { Cloud, Tree };
