import React from "react";
import { loadFont as loadAnton } from "@remotion/google-fonts/Anton";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadType } from "@remotion/google-fonts/SpecialElite";
import { loadFont as loadMono } from "@remotion/google-fonts/ShareTechMono";
import { POSE, Stick, type Look, type Pose } from "../../../../ai_project/animation/remotion-ai-video/src/viral/engine";

const anton = loadAnton();
const inter = loadInter("normal", { weights: ["400", "500", "600", "700", "800"], subsets: ["latin"] });
const type = loadType("normal", { weights: ["400"], subsets: ["latin"] });
const mono = loadMono("normal", { weights: ["400"], subsets: ["latin"] });

export const DISPLAY = `${anton.fontFamily}, Impact, "Arial Narrow", sans-serif`;
export const SANS = `${inter.fontFamily}, "Segoe UI", system-ui, sans-serif`;
export const TYPE = `${type.fontFamily}, "Courier New", monospace`;
export const MONO = `${mono.fontFamily}, "Courier New", monospace`;

export const C = {
  ink: "#020508",
  night: "#050c12",
  night2: "#08141c",
  slate: "#0d1d26",
  steel: "#18303a",
  teal: "#23525a",
  mist: "#a7bac0",
  fog: "#cfdadb",
  bone: "#eee9dc",
  paper: "#ddd2bd",
  amber: "#e9aa45",
  gold: "#ffc766",
  ember: "#c96a2b",
  red: "#cc413b",
  blood: "#7e1d1b",
  crimson: "#a12620",
  cold: "#7fa9b7",
  sick: "#9db7a1",
  pine: "#0c2421",
  pine2: "#10312d",
  pineDark: "#061513",
  coat: "#435254",
  coatDark: "#2b3739",
  wood: "#3c2c20",
  woodLight: "#6c5139",
  metal: "#70818a",
  tvBlue: "#7fb3c4",
} as const;

export const LOOK_ADAM: Look = { color: C.coat, head: 1.04 };
export const LOOK_STRANGER: Look = { color: C.coat, head: 1.04 };
export const LOOK_ANCHOR: Look = { suit: true, color: C.slate };

export const Adam: React.FC<{
  readonly x: number; readonly y: number; readonly s?: number; readonly flip?: 1 | -1;
  readonly pose?: Pose; readonly f: number; readonly look?: Look; readonly opacity?: number;
}> = ({ x, y, s = 1.3, flip = 1, pose, f, look = LOOK_ADAM, opacity = 1 }) => (
  <g opacity={opacity}>
    <Stick x={x} y={y} s={s} flip={flip} look={look} pose={pose} f={f} />
  </g>
);

export const talk = (f: number, on = true) => (on ? 0.25 + 0.75 * Math.abs(Math.sin(f * 0.62)) : 0);

export const DocDefs: React.FC = () => (
  <defs>
    <linearGradient id="ls-night" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#02070c" />
      <stop offset="52%" stopColor="#07151f" />
      <stop offset="100%" stopColor="#102631" />
    </linearGradient>
    <linearGradient id="ls-horizon" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#03090f" />
      <stop offset="58%" stopColor="#0a1c26" />
      <stop offset="88%" stopColor="#213d46" />
      <stop offset="100%" stopColor="#4d6569" />
    </linearGradient>
    <radialGradient id="ls-fog" cx="50%" cy="50%" r="62%">
      <stop offset="0%" stopColor="#b8cacc" stopOpacity="0.5" />
      <stop offset="55%" stopColor="#8fa7ab" stopOpacity="0.16" />
      <stop offset="100%" stopColor="#8fa7ab" stopOpacity="0" />
    </radialGradient>
    <linearGradient id="ls-fogband" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#b8cacc" stopOpacity="0" />
      <stop offset="50%" stopColor="#b8cacc" stopOpacity="0.24" />
      <stop offset="100%" stopColor="#b8cacc" stopOpacity="0" />
    </linearGradient>
    <linearGradient id="ls-wall" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#12242b" />
      <stop offset="55%" stopColor="#0b171d" />
      <stop offset="100%" stopColor="#060e12" />
    </linearGradient>
    <linearGradient id="ls-metal" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#63767f" />
      <stop offset="55%" stopColor="#273a43" />
      <stop offset="100%" stopColor="#0b161c" />
    </linearGradient>
    <linearGradient id="ls-road" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#12212a" />
      <stop offset="100%" stopColor="#04090d" />
    </linearGradient>
    <radialGradient id="ls-spot" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#ffe0a3" stopOpacity="0.82" />
      <stop offset="45%" stopColor="#e9aa45" stopOpacity="0.26" />
      <stop offset="100%" stopColor="#000000" stopOpacity="0" />
    </radialGradient>
    <radialGradient id="ls-coldspot" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stopColor="#d8e7e7" stopOpacity="0.65" />
      <stop offset="55%" stopColor="#7fa9b7" stopOpacity="0.18" />
      <stop offset="100%" stopColor="#000000" stopOpacity="0" />
    </radialGradient>
    <radialGradient id="ls-vignette" cx="50%" cy="48%" r="72%">
      <stop offset="48%" stopColor="#000000" stopOpacity="0" />
      <stop offset="100%" stopColor="#000000" stopOpacity="0.82" />
    </radialGradient>
    <linearGradient id="ls-headbeam" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="#fff0c6" stopOpacity="0.78" />
      <stop offset="35%" stopColor="#ffe0a0" stopOpacity="0.32" />
      <stop offset="100%" stopColor="#ffe0a0" stopOpacity="0" />
    </linearGradient>
    <linearGradient id="ls-beamv" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#ffe0a0" stopOpacity="0.36" />
      <stop offset="100%" stopColor="#ffe0a0" stopOpacity="0" />
    </linearGradient>
    <pattern id="ls-grain" width="26" height="26" patternUnits="userSpaceOnUse">
      <circle cx="4" cy="6" r="1" fill="#ffffff" opacity="0.13" />
      <circle cx="19" cy="15" r="1.1" fill="#000000" opacity="0.26" />
      <circle cx="11" cy="22" r="0.8" fill="#ffffff" opacity="0.08" />
      <circle cx="24" cy="3" r="0.7" fill="#000000" opacity="0.2" />
    </pattern>
    <pattern id="ls-scan" width="6" height="6" patternUnits="userSpaceOnUse">
      <rect width="6" height="2" fill="#000000" opacity="0.22" />
    </pattern>
    <pattern id="ls-stripes" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
      <rect width="13" height="26" fill="#ffffff" opacity="0.04" />
    </pattern>
    <pattern id="ls-checker" width="32" height="32" patternUnits="userSpaceOnUse">
      <rect width="16" height="16" fill="#ffffff" opacity="0.12" />
      <rect x="16" y="16" width="16" height="16" fill="#ffffff" opacity="0.12" />
    </pattern>
    <filter id="ls-glow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="18" />
    </filter>
    <filter id="ls-soft" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="4" />
    </filter>
    <filter id="ls-slight" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="1.6" />
    </filter>
  </defs>
);

export const Vignette: React.FC<{ readonly tint?: number }> = ({ tint = 0 }) => (
  <g pointerEvents="none">
    <rect x={0} y={0} width={1080} height={1920} fill="url(#ls-vignette)" />
    <rect x={0} y={0} width={1080} height={1920} fill="url(#ls-grain)" opacity={0.45} />
    <rect x={0} y={0} width={1080} height={1920} fill="#03080c" opacity={0.08 + tint} />
  </g>
);

export const FogBand: React.FC<{ readonly y: number; readonly h?: number; readonly opacity?: number; readonly drift?: number }> = ({ y, h = 220, opacity = 0.7, drift = 0 }) => (
  <g opacity={opacity}>
    <rect x={-100 + drift} y={y} width={1280} height={h} fill="url(#ls-fogband)" />
  </g>
);

export const CloudPuff: React.FC<{ readonly x: number; readonly y: number; readonly s?: number; readonly color?: string; readonly opacity?: number }> = ({
  x, y, s = 1, color = "#132832", opacity = 0.9,
}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} opacity={opacity}>
    <path d="M-170 44 Q-160 2 -102 0 Q-78 -52 -18 -38 Q24 -78 82 -40 Q146 -52 162 -4 Q194 8 190 44 Z" fill={color} />
    <path d="M-170 44 Q-160 2 -102 0 Q-78 -52 -18 -38 Q24 -78 82 -40 Q146 -52 162 -4 Q194 8 190 44" fill="none" stroke="#040a0e" strokeWidth={5} opacity={0.7} />
  </g>
);

export const Stars: React.FC<{ readonly f: number; readonly count?: number; readonly opacity?: number }> = ({ f, count = 26, opacity = 0.42 }) => (
  <g fill="#d9e4e0" opacity={opacity}>
    {Array.from({ length: count }, (_, i) => (
      <circle key={i} cx={(i * 281 + 61) % 1060 + 10} cy={(i * 137 + 53) % 720 + 24} r={1 + (i % 3) * 0.6}
        opacity={0.35 + 0.45 * Math.abs(Math.sin(f * 0.02 + i * 1.7))} />
    ))}
  </g>
);

export const Pine: React.FC<{ readonly x: number; readonly y: number; readonly s?: number; readonly color?: string; readonly opacity?: number }> = ({
  x, y, s = 1, color = C.pine, opacity = 1,
}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} opacity={opacity}>
    <rect x={-7} y={-28} width={14} height={44} fill="#140f0c" />
    <path d="M0 -300 L58 -132 L24 -140 L76 0 L34 -8 L88 96 L-88 96 L-34 -8 L-76 0 L-24 -140 L-58 -132 Z" fill={color} stroke="#030b0a" strokeWidth={5} strokeLinejoin="round" />
    <path d="M0 -276 L10 -118 M0 -126 L18 48" stroke="#cfe3db" strokeOpacity="0.07" strokeWidth={4} fill="none" />
  </g>
);

export const ForestLayer: React.FC<{ readonly f: number; readonly y: number; readonly scale?: number; readonly color?: string; readonly count?: number; readonly opacity?: number; readonly drift?: number }> = ({
  f, y, scale = 1, color = C.pine, count = 9, opacity = 1, drift = 0,
}) => (
  <g opacity={opacity}>
    {Array.from({ length: count }, (_, i) => {
      const base = -130 + i * (1340 / Math.max(1, count - 1));
      const x = base + Math.sin(f * 0.012 + i * 1.4) * drift + ((i * 53) % 29) - 14;
      const yy = y + ((i * 37) % 42);
      const ss = scale * (0.82 + ((i * 19) % 30) / 80);
      return <Pine key={i} x={x} y={yy} s={ss} color={color} />;
    })}
  </g>
);

export const OwlMoon: React.FC<{ readonly x?: number; readonly y?: number; readonly s?: number; readonly color?: string }> = ({ x = 820, y = 290, s = 1, color = "#cfdbd7" }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <circle r={120} fill={color} opacity={0.10} />
    <path d="M34 -88 A94 94 0 1 0 92 18 A76 76 0 1 1 34 -88 Z" fill={color} opacity={0.7} />
  </g>
);

export const ForestBackdrop: React.FC<{
  readonly f: number; readonly horizon?: number; readonly moon?: boolean; readonly fog?: number;
  readonly road?: boolean; readonly rain?: number; readonly drift?: number;
}> = ({ f, horizon = 1080, moon = true, fog = 1, road = false, rain = 0.22, drift = 8 }) => (
  <g>
    <rect x={-140} y={-120} width={1360} height={2160} fill="url(#ls-horizon)" />
    <Stars f={f} count={30} opacity={0.34} />
    {moon ? <OwlMoon x={806} y={306} s={0.85} /> : null}
    <CloudPuff x={230} y={430} s={1.3} opacity={0.7} />
    <CloudPuff x={760} y={540} s={1.05} opacity={0.55} />
    <ForestLayer f={f} y={horizon + 20} scale={1.24} color="#0a1d1b" count={10} opacity={0.9} drift={drift * 0.3} />
    <FogBand y={horizon - 90} h={300} opacity={0.55 * fog} drift={Math.sin(f * 0.01) * 20} />
    <ForestLayer f={f} y={horizon + 120} scale={1.5} color={C.pine2} count={9} opacity={0.92} drift={drift * 0.5} />
    <FogBand y={horizon + 60} h={260} opacity={0.42 * fog} drift={Math.cos(f * 0.008) * 28} />
    <ForestLayer f={f} y={horizon + 250} scale={1.82} color="#0a201d" count={8} opacity={0.97} drift={drift * 0.2} />
    {road ? (
      <g>
        <path d={`M-140 ${horizon + 130} H1220 V1980 H-140 Z`} fill="url(#ls-road)" />
        <path d={`M-140 ${horizon + 128} H1220`} stroke="#49616b" strokeWidth={5} opacity={0.45} />
        <path d={`M520 ${horizon + 128} L430 1980 M560 ${horizon + 128} L640 1980`} stroke="#b7a06d" strokeWidth={4} opacity={0.25} strokeDasharray="26 36" />
        <path d={`M-140 ${horizon + 270} Q320 ${horizon + 210} 700 ${horizon + 300} T1220 ${horizon + 250}`} stroke="#39515b" strokeWidth={3} opacity={0.35} fill="none" />
      </g>
    ) : null}
    {rain > 0 ? <Rain f={f} opacity={rain} count={28} /> : null}
  </g>
);

export const Rain: React.FC<{ readonly f: number; readonly opacity?: number; readonly count?: number }> = ({ f, opacity = 0.3, count = 30 }) => (
  <g opacity={opacity} stroke="#bfd5df" strokeWidth={2} strokeLinecap="round">
    {Array.from({ length: count }, (_, i) => {
      const x = ((i * 173 + 37) % 1180) - 40;
      const speed = 22 + (i % 5) * 5;
      const y = ((i * 241 + f * speed) % 2120) - 70;
      const len = 26 + (i % 4) * 15;
      return <line key={i} x1={x} y1={y} x2={x - len * 0.3} y2={y + len} />;
    })}
  </g>
);

export const Ash: React.FC<{ readonly f: number; readonly opacity?: number; readonly count?: number; readonly color?: string }> = ({ f, opacity = 0.35, count = 32, color = "#d9d2bd" }) => (
  <g fill={color} opacity={opacity}>
    {Array.from({ length: count }, (_, i) => {
      const y = ((i * 197 + f * (2 + (i % 4))) % 1980) - 30;
      const x = ((i * 263 + 90) % 1120) + Math.sin(f * 0.03 + i) * 22;
      return <circle key={i} cx={x} cy={y} r={1.3 + (i % 3) * 0.8} />;
    })}
  </g>
);

export const HeadlightBeam: React.FC<{
  readonly x: number; readonly y: number; readonly len?: number; readonly spread?: number; readonly rot?: number; readonly opacity?: number; readonly color?: string;
}> = ({ x, y, len = 760, spread = 310, rot = 0, opacity = 0.55 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`} opacity={opacity}>
    <path d={`M0 -22 L${len} ${-spread} L${len} ${spread} L0 22 Z`} fill="url(#ls-headbeam)" />
    <path d={`M0 -8 L${len * 0.9} ${-spread * 0.55} L${len * 0.9} ${spread * 0.55} L0 8 Z`} fill="#fff1c9" opacity={0.1} />
  </g>
);

export const Car: React.FC<{
  readonly x: number; readonly y: number; readonly s?: number; readonly rot?: number; readonly flip?: 1 | -1;
  readonly lights?: number; readonly brake?: number; readonly door?: number; readonly f: number; readonly color?: string;
}> = ({ x, y, s = 1, rot = 0, flip = 1, lights = 1, brake = 0, door = 0, f, color = "#0b1418" }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s * flip} ${s})`}>
    <ellipse cx={20} cy={54} rx={318} ry={30} fill="#000000" opacity={0.44} />
    {lights > 0 ? <HeadlightBeam x={330} y={8} len={520} spread={250} opacity={0.62 * lights} /> : null}
    {lights > 0 ? (
      <g opacity={lights}>
        <ellipse cx={334} cy={12} rx={32} ry={22} fill="#ffe8b0" filter="url(#ls-glow)" opacity={0.8} />
        <rect x={314} y={2} width={30} height={22} rx={7} fill="#ffe6a8" stroke="#1a1a16" strokeWidth={4} />
      </g>
    ) : null}
    <path d="M-300 26 L-270 -38 Q-252 -72 -194 -78 L-86 -102 Q30 -152 134 -126 Q212 -102 253 -38 L306 12 L312 60 L-300 60 Z" fill={color} stroke="#020506" strokeWidth={8} strokeLinejoin="round" />
    <path d="M-84 -96 Q16 -132 122 -112 L180 -76 L-108 -66 Z" fill="#142a34" opacity={0.8} stroke="#44606c" strokeWidth={4} />
    <path d="M-52 -80 L-44 -112 M66 -94 L64 -120" stroke="#040a0d" strokeWidth={4} opacity={0.8} />
    <rect x={-294} y={8} width={110} height={26} rx={8} fill="#182c34" stroke="#060c0f" strokeWidth={4} />
    <path d="M-300 54 H312" stroke="#41535b" strokeWidth={5} opacity={0.6} />
    {[door > 0 ? -156 : -160, 176].map((wx) => (
      <g key={wx} transform={`rotate(${door > 0 && wx < 0 ? -door * 42 : 0} ${wx} 62)`}>
        <circle cx={wx} cy={62} r={46} fill="#05090b" stroke="#1a272c" strokeWidth={6} />
        <circle cx={wx} cy={62} r={22} fill="#2c3940" stroke="#070d10" strokeWidth={5} />
        <circle cx={wx} cy={62} r={7} fill="#87959a" />
      </g>
    ))}
    <rect x={-304} y={22} width={36} height={14} rx={5} fill={brake > 0.05 ? "#ff3b2e" : "#5a1412"} opacity={0.65 + brake * 0.35} />
    <rect x={-314} y={28} width={22} height={10} rx={4} fill={brake > 0.05 ? "#ff5a45" : "#3a0d0c"} />
    {brake > 0.05 ? <ellipse cx={-306} cy={28} rx={62} ry={46} fill="#ff3a2a" opacity={0.35 * brake} filter="url(#ls-glow)" /> : null}
    <path d="M-188 -78 Q-160 -94 -136 -102" stroke="#5e7a84" strokeWidth={3} fill="none" opacity={0.45} />
    <g transform={`translate(${-142} ${-96}) rotate(${-door * 52})`} opacity={door > 0 ? 1 : 0.25}>
      <path d="M0 0 L128 2 L116 58 L8 54 Z" fill={door > 0 ? "#162a32" : color} stroke="#020506" strokeWidth={5} />
      <path d="M18 8 L104 10 L96 46 L24 44 Z" fill="#203844" opacity={0.7} />
    </g>
    {[0, 1, 2, 3, 4].map((i) => (
      <circle key={i} cx={-128 + i * 80} cy={-260 - (i % 2) * 14 + Math.sin(f * 0.3 + i) * 6} r={2 + (i % 2)} fill="#d7e0dd" opacity={0.22} />
    ))}
  </g>
);

export const PhoneDevice: React.FC<{
  readonly x: number; readonly y: number; readonly s?: number; readonly rot?: number; readonly state?: "incoming" | "active" | "ended" | "off";
  readonly caller?: string; readonly label?: string; readonly f: number; readonly glow?: number;
}> = ({ x, y, s = 1, rot = 0, state = "incoming", caller = "UNKNOWN CALLER", label = "INCOMING CALL", f, glow = 1 }) => {
  const ringPulse = 0.72 + 0.28 * Math.sin(f * 0.55);
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <rect x={-142} y={-268} width={284} height={536} rx={42} fill="#04090d" stroke="#71858d" strokeWidth={9} />
      <rect x={-122} y={-240} width={244} height={464} rx={28} fill={state === "off" ? "#0a1217" : state === "ended" ? "#131b1e" : "#0f2a35"} stroke="#1b2a31" strokeWidth={4} />
      {state !== "off" ? (
        <g>
          <circle cx={0} cy={-198} r={10} fill="#263a42" />
          {state === "ended" ? (
            <text x={0} y={-112} textAnchor="middle" fontFamily={MONO} fontSize={25} fill="#a7b7b6" letterSpacing={3}>{caller}</text>
          ) : (
            <>
              <text x={0} y={-118} textAnchor="middle" fontFamily={MONO} fontSize={24} fill={C.gold} letterSpacing={4}>{label}</text>
              <text x={0} y={-56} textAnchor="middle" fontFamily={SANS} fontWeight={800} fontSize={caller.length > 11 ? 28 : 34} fill={C.bone} letterSpacing={1}>{caller}</text>
            </>
          )}
          {state === "incoming" ? (
            <g>
              {[0, 1, 2].map((i) => (
                <circle key={i} cx={0} cy={38} r={36 + i * 26 + ((f * 1.2) % 24)} fill="none" stroke={C.amber} strokeWidth={5} opacity={(0.45 - i * 0.12) * ringPulse} />
              ))}
              <circle cx={0} cy={38} r={42} fill={C.amber} opacity={0.86} />
              <path d="M-16 24 Q-18 52 10 62 L20 48 L8 38 L0 46 Q-8 40 -4 30 Z" fill={C.ink} />
              <text x={0} y={148} textAnchor="middle" fontFamily={MONO} fontSize={21} fill="#9bb0b8" letterSpacing={3}>RINGING</text>
            </g>
          ) : state === "active" ? (
            <g>
              <circle cx={0} cy={34} r={48} fill="none" stroke={C.cold} strokeWidth={5} opacity={0.55 + 0.2 * Math.sin(f * 0.3)} />
              <path d="M-22 12 Q-8 -2 8 10 L16 22 L6 32 Q26 58 44 44 L54 52 Q48 82 12 76 Q-48 62 -42 18 Z" fill={C.gold} />
              <text x={0} y={154} textAnchor="middle" fontFamily={MONO} fontSize={23} fill="#9bb0b8" letterSpacing={3}>CONNECTED</text>
            </g>
          ) : (
            <g>
              <text x={0} y={38} textAnchor="middle" fontFamily={SANS} fontWeight={800} fontSize={33} fill={C.red} letterSpacing={2}>CALL ENDED</text>
              <rect x={-70} y={118} width={140} height={8} rx={4} fill="#3a484d" />
            </g>
          )}
          <rect x={-74} y={202} width={148} height={8} rx={4} fill="#3e5158" />
        </g>
      ) : <text x={0} y={18} textAnchor="middle" fontFamily={MONO} fontSize={22} fill="#3e5158" letterSpacing={3}>OFFLINE</text>}
      {state === "incoming" && glow > 0 ? <ellipse cx={0} cy={30} rx={260} ry={380} fill={C.amber} opacity={0.12 * glow * ringPulse} filter="url(#ls-glow)" /> : null}
    </g>
  );
};

export const VideoScreen: React.FC<{
  readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly vw?: number; readonly vh?: number;
  readonly label?: string; readonly rec?: number; readonly f: number; readonly glitch?: number; readonly tint?: string; readonly bezel?: string;
  readonly children: React.ReactNode; readonly rot?: number;
}> = ({ x, y, w, h, vw = 540, vh = 900, label = "CAM 03", rec = 1, f, glitch = 0, tint = "#9bc5c8", bezel = "#27363d", children, rot = 0 }) => (
  <g transform={`rotate(${rot} ${x + w / 2} ${y + h / 2})`}>
    <rect x={x - 24} y={y - 24} width={w + 48} height={h + 58} rx={20} fill={bezel} stroke="#060b0e" strokeWidth={10} />
    <rect x={x - 6} y={y - 6} width={w + 12} height={h + 12} rx={12} fill="#04080a" />
    <svg x={x} y={y} width={w} height={h} viewBox={`0 0 ${vw} ${vh}`} preserveAspectRatio="xMidYMid slice">
      <g>{children}</g>
      <rect x={0} y={0} width={vw} height={vh} fill={tint} opacity={0.10} />
      <rect x={0} y={0} width={vw} height={vh} fill="url(#ls-scan)" opacity={0.7} />
      {glitch > 0.05 ? (
        <g opacity={Math.min(1, glitch)}>
          {Array.from({ length: 7 }, (_, i) => (
            <rect key={i} x={((i * 77 + f * 31) % vw) - 80} y={(i * 123 + f * 17) % vh} width={120 + (i % 3) * 90} height={7 + (i % 4) * 5} fill={i % 2 ? C.cold : C.ink} opacity={0.45} />
          ))}
        </g>
      ) : null}
      <rect x={0} y={0} width={vw} height={vh} fill="url(#ls-vignette)" opacity={0.5} />
    </svg>
    <rect x={x + 10} y={y + h + 10} width={w - 20} height={12} rx={4} fill="#0d171c" />
    <text x={x + 14} y={y + h + 46} fontFamily={MONO} fontSize={20} fill="#9db4ba" letterSpacing={3}>{label}</text>
    {rec > 0 ? (
      <g transform={`translate(${x + w - 88} ${y + h + 34})`}>
        <circle cx={0} cy={0} r={8} fill={C.red} opacity={0.55 + 0.45 * Math.abs(Math.sin(f * 0.16))} />
        <text x={18} y={7} fontFamily={MONO} fontSize={20} fill="#d5dfde" letterSpacing={2}>REC</text>
      </g>
    ) : null}
  </g>
);

export const OldPhone: React.FC<{
  readonly x: number; readonly y: number; readonly s?: number; readonly date?: string; readonly ring?: number; readonly handsetUp?: number;
  readonly color?: string; readonly f: number; readonly rot?: number; readonly dim?: number;
}> = ({ x, y, s = 1, date = "1998", ring = 0, handsetUp = 0, color = "#5e4632", f, rot = 0, dim = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} opacity={dim}>
    {ring > 0.05 ? (
      <g opacity={ring}>
        {[0, 1, 2].map((i) => (
          <circle key={i} cx={0} cy={-10} r={88 + i * 38 + ((f * 1.4) % 22)} fill="none" stroke={C.amber} strokeWidth={5} opacity={(0.45 - i * 0.12) * ring} />
        ))}
      </g>
    ) : null}
    <rect x={-112} y={-52} width={224} height={104} rx={16} fill="#000000" opacity={0.32} transform="translate(8 12)" />
    <path d="M-118 20 Q-128 -92 0 -112 Q128 -92 118 20 Z" fill={color} stroke="#080d0f" strokeWidth={8} />
    <rect x={-98} y={10} width={196} height={42} rx={12} fill="#171b1d" stroke="#070b0d" strokeWidth={6} />
    <rect x={-84} y={18} width={94} height={28} rx={4} fill="#0e171a" stroke="#34474c" strokeWidth={2} />
    <text x={-37} y={39} textAnchor="middle" fontFamily={MONO} fontSize={20} fill={date.includes("?") ? C.red : C.gold} letterSpacing={1}>{date}</text>
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <circle key={i} cx={24 + (i % 3) * 21} cy={24 + Math.floor(i / 3) * 17} r={5.5} fill="#a19380" opacity={0.75} />
    ))}
    <g transform={`translate(0 ${-92 - handsetUp * 82}) rotate(${-handsetUp * 18})`}>
      <rect x={-130} y={-26} width={260} height={56} rx={28} fill={color} stroke="#070c0e" strokeWidth={8} />
      <rect x={-142} y={-30} width={54} height={66} rx={20} fill="#4a3626" stroke="#070c0e" strokeWidth={7} />
      <rect x={88} y={-30} width={54} height={66} rx={20} fill="#4a3626" stroke="#070c0e" strokeWidth={7} />
    </g>
    <path d={`M118 46 Q152 122 82 168 Q20 204 78 252`} fill="none" stroke="#0a0e10" strokeWidth={8} strokeLinecap="round" />
    {ring > 0.05 ? <circle cx={0} cy={-10} r={150} fill={C.amber} opacity={0.11 * ring} filter="url(#ls-glow)" /> : null}
  </g>
);

export const PhotoFrame: React.FC<{ readonly x: number; readonly y: number; readonly s?: number; readonly rot?: number; readonly f: number; readonly glow?: number }> = ({
  x, y, s = 1, rot = 0, f, glow = 1,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <ellipse cx={0} cy={10} rx={310} ry={390} fill={C.amber} opacity={0.10 * glow} filter="url(#ls-glow)" />
    <rect x={-248} y={-310} width={496} height={620} rx={8} fill="#000000" opacity={0.4} transform="translate(12 16)" />
    <rect x={-248} y={-310} width={496} height={620} rx={8} fill="#4d3a2a" stroke="#0a0d0f" strokeWidth={10} />
    <rect x={-222} y={-284} width={444} height={470} fill="#b9aa8d" stroke="#14191a" strokeWidth={5} />
    {/* sepia photograph: gas station + young Adam */}
    <rect x={-222} y={-284} width={444} height={120} fill="#9c9480" opacity={0.85} />
    <path d="M-222 -160 H222 V70 H-222 Z" fill="#8e8069" />
    <path d="M-180 -180 H40 V-146 H-180 Z" fill="#5d5548" />
    <path d="M-175 -146 V-8 M28 -146 V-8" stroke="#3d372e" strokeWidth={8} />
    <rect x={-150} y={-20} width={270} height={92} fill="#5f5343" stroke="#2c2922" strokeWidth={5} />
    <text x={0} y={-34} textAnchor="middle" fontFamily={SANS} fontWeight={800} fontSize={28} fill="#3a3329" letterSpacing={4}>GAS · SERVICE</text>
    <rect x={-70} y={-128} width={140} height={94} fill="#302c25" />
    <rect x={-52} y={-114} width={104} height={74} fill="#756b59" opacity={0.7} />
    <ForestLayerMini f={f} />
    {/* young Adam silhouette in front, same coat */}
    <g transform="translate(58 60)">
      <ellipse cx={0} cy={78} rx={80} ry={18} fill="#1b1a16" opacity={0.45} />
      <Stick x={0} y={86} s={0.68} look={LOOK_ADAM} f={f} pose={{ ...POSE.stand, face: "calm", la: [10, 22], ra: [-8, 18] }} />
    </g>
    <rect x={-222} y={-284} width={444} height={470} fill="#c49a55" opacity={0.24} />
    <rect x={-222} y={-284} width={444} height={470} fill="url(#ls-scan)" opacity={0.25} />
    <rect x={-222} y={-284} width={444} height={470} fill="none" stroke="#5b4c37" strokeWidth={6} />
    <text x={0} y={248} textAnchor="middle" fontFamily={TYPE} fontSize={54} fill="#d8c9ac" letterSpacing={2}>1998</text>
    <text x={0} y={292} textAnchor="middle" fontFamily={MONO} fontSize={17} fill="#8e9d9d" letterSpacing={3}>GAS STATION · FOREST ROAD</text>
  </g>
);

const ForestLayerMini: React.FC<{ readonly f: number }> = ({ f }) => (
  <g opacity={0.8}>
    {[-200, -150, 170, 208].map((x, i) => <Pine key={x} x={x} y={-28 + i * 3} s={0.34} color="#4e5748" />)}
  </g>
);

export const DoorHeavy: React.FC<{
  readonly x: number; readonly y: number; readonly w?: number; readonly h?: number; readonly f: number;
  readonly slam?: number; readonly handle?: number; readonly locks?: number; readonly glow?: number; readonly knocks?: number;
}> = ({ x, y, w = 380, h = 610, f, slam = 0, handle = 0, locks = 0, glow = 0, knocks = 0 }) => {
  const jolt = knocks * Math.sin(f * 2.7) * 3.2;
  return (
    <g transform={`translate(${x + jolt} ${y})`}>
      <rect x={-w / 2 - 34} y={-24} width={w + 68} height={h + 50} fill="#17252b" stroke="#04090b" strokeWidth={10} />
      <rect x={-w / 2} y={0} width={w} height={h} fill={slam > 0 ? "#304147" : "#25363c"} stroke="#050b0e" strokeWidth={12} />
      <rect x={-w / 2 + 32} y={30} width={w - 64} height={h - 70} rx={8} fill="none" stroke="#4b6168" strokeWidth={7} opacity={0.55} />
      <rect x={-w / 2 + 62} y={72} width={w - 124} height={180} fill="#1a2a30" stroke="#050b0e" strokeWidth={7} />
      <rect x={-w / 2 + 62} y={308} width={w - 124} height={190} fill="#1a2a30" stroke="#050b0e" strokeWidth={7} />
      {Array.from({ length: 6 }, (_, i) => (
        <circle key={i} cx={-w / 2 + 94 + (i % 3) * 84} cy={112 + Math.floor(i / 3) * 40} r={5} fill="#6d8389" opacity={0.55} />
      ))}
      <g transform={`translate(${w / 2 - 74} ${h * 0.53}) rotate(${handle * 44})`}>
        <rect x={-16} y={-48} width={32} height={96} rx={10} fill="#9b7d58" stroke="#0b1012" strokeWidth={6} />
        <rect x={-54} y={-16} width={116} height={30} rx={15} fill="#bfa077" stroke="#0b1012" strokeWidth={7} />
        <circle cx={0} cy={0} r={9} fill="#2a1d12" />
      </g>
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${-w / 2 + 34} ${h * 0.32 + i * 74})`} opacity={0.5 + 0.5 * Math.min(1, locks * 3 - i * 0.7)}>
          <rect x={-10} y={-22} width={20} height={44} rx={5} fill={locks > i * 0.5 ? "#d2b78b" : "#51646a"} stroke="#070c0e" strokeWidth={4} />
          <circle cx={0} cy={0} r={4} fill="#0a1012" />
        </g>
      ))}
      {glow > 0 ? <rect x={-w / 2 + 6} y={18} width={w - 12} height={h - 24} fill={C.amber} opacity={0.10 * glow} filter="url(#ls-glow)" /> : null}
      {slam > 0.05 ? (
        <g opacity={slam}>
          {Array.from({ length: 6 }, (_, i) => (
            <line key={i} x1={-w / 2 + 20 + i * (w - 40) / 5} y1={-28} x2={-w / 2 - 30 + i * (w + 60) / 5} y2={-92} stroke="#c7d7d6" strokeWidth={4} opacity={0.4} />
          ))}
        </g>
      ) : null}
    </g>
  );
};

export const GasStationExterior: React.FC<{ readonly f: number; readonly neon?: number; readonly fog?: number; readonly close?: number }> = ({
  f, neon = 1, fog = 1, close = 0,
}) => {
  const flick = 0.45 + 0.55 * Math.abs(Math.sin(f * 0.11) * Math.sin(f * 0.037 + 1.4));
  const glow = neon * flick;
  return (
    <g>
      <rect x={-140} y={-120} width={1360} height={2160} fill="url(#ls-horizon)" />
      <Stars f={f} count={22} opacity={0.3} />
      <OwlMoon x={842} y={280} s={0.8} />
      <CloudPuff x={260} y={430} s={1.4} opacity={0.72} />
      <ForestLayer f={f} y={1010} scale={1.1} color="#0a1c19" count={11} opacity={0.95} drift={4} />
      {/* distant tree wall */}
      <path d="M-140 1120 Q180 1030 430 1088 T920 1064 T1220 1100 V1980 H-140 Z" fill="#071615" />
      {/* gas station building */}
      <g transform={`translate(${180 + close * 30} ${830 - close * 30}) scale(${1 + close * 0.12})`}>
        <rect x={0} y={70} width={600} height={400} fill="#14252a" stroke="#040a0c" strokeWidth={10} />
        <path d="M-32 70 L300 -46 L632 70 Z" fill="#0c191d" stroke="#030809" strokeWidth={10} />
        <rect x={52} y={156} width={168} height={128} fill="#0a1518" stroke="#3c5055" strokeWidth={6} />
        <rect x={64} y={168} width={144} height={104} fill="#213a3d" opacity={0.45} />
        <path d="M64 168 L208 272 M208 168 L64 272" stroke="#9ca79e" strokeWidth={3} opacity={0.16} />
        <rect x={388} y={168} width={128} height={262} fill="#081114" stroke="#384c51" strokeWidth={7} />
        <rect x={402} y={184} width={100} height={230} fill="#162a2f" opacity={0.7} />
        <text x={328} y={244} textAnchor="middle" fontFamily={SANS} fontWeight={800} fontSize={27} fill={C.bone} letterSpacing={4} opacity={0.68}>SERVICE</text>
        {/* dead sign on roof */}
        <g transform="translate(300 -116)">
          <rect x={-188} y={-52} width={376} height={96} rx={8} fill="#0c181c" stroke="#2e4449" strokeWidth={7} />
          <rect x={-176} y={-40} width={352} height={72} rx={4} fill={C.ink} />
          <text x={0} y={12} textAnchor="middle" fontFamily={DISPLAY} fontSize={58} fill={C.bone} letterSpacing={8} opacity={0.35 + glow * 0.55}>GAS · AUTO</text>
          <text x={0} y={40} textAnchor="middle" fontFamily={MONO} fontSize={16} fill={C.gold} letterSpacing={5} opacity={0.35 + glow * 0.5}>OPEN ALL NIGHT</text>
        </g>
      </g>
      {/* canopy and pumps */}
      <g transform={`translate(604 ${760 + close * 18})`}>
        <rect x={-360} y={0} width={720} height={38} fill="#26393f" stroke="#050b0e" strokeWidth={8} />
        <rect x={-330} y={38} width={660} height={18} fill="#0f1d21" />
        <rect x={-292} y={56} width={26} height={470} fill="#33494e" stroke="#050b0e" strokeWidth={7} />
        <rect x={266} y={56} width={26} height={470} fill="#33494e" stroke="#050b0e" strokeWidth={7} />
        <rect x={-312} y={524} width={66} height={22} rx={5} fill="#0a1215" />
        <rect x={246} y={524} width={66} height={22} rx={5} fill="#0a1215" />
        {/* pumps */}
        {[-130, 106].map((px, i) => (
          <g key={px} transform={`translate(${px} 372)`}>
            <rect x={-42} y={-172} width={84} height={198} rx={8} fill="#32474b" stroke="#04090b" strokeWidth={8} />
            <rect x={-28} y={-150} width={56} height={48} rx={4} fill="#0e1b1f" stroke="#6f8487" strokeWidth={3} />
            <text x={0} y={-118} textAnchor="middle" fontFamily={MONO} fontSize={17} fill={C.red} opacity={0.6}>ERR</text>
            <path d="M42 -62 Q94 -24 62 48" fill="none" stroke="#070c0e" strokeWidth={9} />
            <rect x={52} y={40} width={22} height={42} rx={6} fill="#0c1417" />
            {i === 0 ? <path d="M-22 -190 Q28 -256 78 -196" fill="none" stroke="#738589" strokeWidth={3} opacity={0.3} /> : null}
          </g>
        ))}
        {/* broken flicker light under canopy */}
        <ellipse cx={0} cy={62} rx={250} ry={70} fill={C.amber} opacity={0.09 * glow + 0.04} filter="url(#ls-glow)" />
        <rect x={-84} y={48} width={168} height={14} rx={6} fill={glow > 0.45 ? "#ffdf9e" : "#3e514f"} opacity={0.35 + glow * 0.55} />
      </g>
      {/* ground forecourt */}
      <path d="M-140 1280 H1220 V1980 H-140 Z" fill="#071014" />
      <path d="M-140 1280 Q280 1240 620 1288 T1220 1260" stroke="#2e4349" strokeWidth={5} fill="none" opacity={0.65} />
      <path d="M170 1360 Q340 1310 500 1370 T810 1380" stroke="#24363b" strokeWidth={7} fill="none" opacity={0.6} />
      <ellipse cx={540} cy={1730} rx={470} ry={88} fill="#000000" opacity={0.35} />
      <FogBand y={1130} h={360} opacity={0.66 * fog} drift={Math.sin(f * 0.008) * 24} />
      <FogBand y={1480} h={260} opacity={0.32 * fog} drift={Math.cos(f * 0.011) * 30} />
    </g>
  );
};

export const Strap: React.FC<{ readonly place: string; readonly time: string; readonly f: number; readonly accent?: string }> = ({ place, time, f, accent = C.amber }) => (
  <div style={{ position: "absolute", left: 54, top: 122, color: C.bone, fontFamily: SANS, opacity: 0.95 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <div style={{ width: 7, height: 44, background: accent, boxShadow: `0 0 ${16 + Math.sin(f * 0.05) * 5}px rgba(233,170,69,.55)` }} />
      <div>
        <div style={{ fontSize: 25, fontWeight: 800, letterSpacing: 4, textTransform: "uppercase", textShadow: "0 2px 12px #000" }}>{place}</div>
        <div style={{ marginTop: 4, fontSize: 15, fontWeight: 600, letterSpacing: 4, color: C.gold, textTransform: "uppercase", textShadow: "0 2px 10px #000" }}>{time}</div>
      </div>
    </div>
  </div>
);

export const Handle: React.FC<{ readonly f: number; readonly opacity?: number }> = ({ f, opacity = 0.94 }) => (
  <div style={{ position: "absolute", left: 54, top: 46, display: "flex", alignItems: "center", gap: 12, opacity, fontFamily: SANS }}>
    <div style={{ width: 11, height: 11, background: C.red, borderRadius: 55, boxShadow: `0 0 ${10 + Math.sin(f * 0.12) * 5}px rgba(204,65,59,.7)` }} />
    <div style={{ color: C.bone, fontSize: 19, fontWeight: 700, letterSpacing: 2.2, textShadow: "0 2px 10px #000" }}>
      THE LAST SIGNAL <span style={{ color: C.amber, fontWeight: 800 }}>· PART 1</span>
    </div>
  </div>
);

export const DocSvgFrame: React.FC<{ readonly children: React.ReactNode }> = ({ children }) => (
  <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0 }}>
    <DocDefs />
    {children}
  </svg>
);

export { POSE };
