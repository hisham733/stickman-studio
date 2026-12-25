import React from "react";
import { POSE, clamp01, easeOut, lerp, type Shot } from "../../../../ai_project/animation/remotion-ai-video/src/viral/engine";
import * as Art from "./art";
import { SHOT_SPECS } from "./timeline";

const at = (n: number): number => SHOT_SPECS[n - 1].start;

const DATES = ["1998", "2004", "2016", "TODAY", "2025", "?", "1971", "1980", "2011", "2031", "1972", "2009", "TODAY", "1998", "2026", "?"];

const MiniPhone: React.FC<{ readonly x: number; readonly y: number; readonly s?: number; readonly date: string; readonly lit?: number; readonly ring?: number; readonly red?: boolean }> = ({
  x, y, s = 1, date, lit = 1, ring = 0, red = false,
}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {ring > 0.05 ? <circle cx={0} cy={-18} r={84 + ((ring * 90) % 30)} fill="none" stroke={Art.C.amber} strokeWidth={5} opacity={0.48 * ring} /> : null}
    <path d="M-96 18 Q-104 -64 0 -78 Q104 -64 96 18 Z" fill="#54402f" stroke="#060b0d" strokeWidth={7} />
    <rect x={-84} y={-6} width={168} height={46} rx={10} fill="#10181b" stroke="#050a0c" strokeWidth={5} />
    <rect x={-70} y={2} width={78} height={26} rx={4} fill="#071012" />
    <text x={-31} y={21} textAnchor="middle" fontFamily={Art.MONO} fontSize={date.length > 3 ? 14 : 19} fill={red ? Art.C.red : Art.C.gold} opacity={lit}>{date}</text>
    <g transform={`translate(0 ${-78 - ring * 6}) rotate(${ring * -8})`}>
      <rect x={-104} y={-22} width={208} height={46} rx={23} fill="#5d4733" stroke="#060b0d" strokeWidth={7} />
      <rect x={-114} y={-25} width={44} height={52} rx={16} fill="#463527" stroke="#060b0d" strokeWidth={6} />
      <rect x={70} y={-25} width={44} height={52} rx={16} fill="#463527" stroke="#060b0d" strokeWidth={6} />
    </g>
    <circle cx={0} cy={-14} r={128} fill={red ? Art.C.red : Art.C.amber} opacity={0.05 * lit} />
  </g>
);

export const PhoneRoom: React.FC<{
  readonly f: number; readonly dim?: number; readonly allRed?: boolean; readonly pulse?: number; readonly focus?: number; readonly shift?: number;
}> = ({ f, dim = 0, allRed = false, pulse = 0.8, focus = 0, shift = 0 }) => {
  return (
    <g>
      <rect x={-100} y={-80} width={1280} height={2080} fill="#071216" />
      {/* ceiling concrete and pipes */}
      <rect x={-100} y={-80} width={1280} height={430} fill="#09171b" />
      <path d="M-100 340 H1180 V480 H-100 Z" fill="#0e2227" />
      {Array.from({ length: 8 }, (_, i) => (
        <rect key={i} x={-80 + i * 160} y={304} width={64} height={30} fill="#1c3238" />
      ))}
      <path d="M-100 200 H1180" stroke="#30464b" strokeWidth={18} />
      <path d="M-100 250 H1180" stroke="#243a40" strokeWidth={10} />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x={140 + i * 238} y={342} width={112} height={18} rx={8} fill={Math.sin(f * 0.11 + i) > -0.2 ? "#ffdc9c" : "#415656"} opacity={0.45 + 0.35 * Math.abs(Math.sin(f * 0.09 + i * 1.7))} />
          <ellipse cx={196 + i * 238} cy={370} rx={160} ry={110} fill={Art.C.amber} opacity={0.055 * pulse} filter="url(#ls-glow)" />
        </g>
      ))}
      {/* back wall racks */}
      <rect x={-100} y={480} width={1280} height={600} fill="#0b1c21" />
      {[0, 1, 2].map((r) => (
        <g key={r}>
          <rect x={-80} y={560 + r * 164} width={1240} height={18} fill="#253c40" />
          {Array.from({ length: 11 }, (_, i) => {
            const idx = r * 11 + i;
            return (
              <MiniPhone key={i} x={-20 + i * 110 + shift * (0.4 + r * 0.2)} y={560 + r * 164 - 8} s={0.34} date={allRed ? "TODAY" : DATES[idx % DATES.length]} lit={0.4 + 0.6 * Math.abs(Math.sin(f * 0.05 + idx))} red={allRed || DATES[idx % DATES.length] === "?"} />
            );
          })}
        </g>
      ))}
      {/* side racks perspective */}
      <g>
        {[0, 1, 2, 3, 4].map((i) => (
          <MiniPhone key={`L${i}`} x={64} y={760 + i * 184} s={0.66 + i * 0.08} date={allRed ? "TODAY" : DATES[(i + 2) % DATES.length]} lit={0.5 + 0.4 * Math.abs(Math.sin(f * 0.06 + i * 1.2))} red={allRed} />
        ))}
        {[0, 1, 2, 3, 4].map((i) => (
          <MiniPhone key={`R${i}`} x={1018} y={750 + i * 186} s={0.65 + i * 0.08} date={allRed ? "TODAY" : DATES[(i + 7) % DATES.length]} lit={0.5 + 0.4 * Math.abs(Math.sin(f * 0.055 + i * 1.4))} red={allRed} />
        ))}
      </g>
      {/* floor */}
      <path d="M-100 1080 H1180 V1980 H-100 Z" fill="#0c171a" />
      <path d="M-100 1080 H1180" stroke="#354b50" strokeWidth={7} />
      {Array.from({ length: 7 }, (_, i) => (
        <path key={i} d={`M-100 ${1150 + i * 110} H1180`} stroke="#16272c" strokeWidth={4} opacity={0.6} />
      ))}
      {/* long tables left/right with phones */}
      {[{ y: 1120, side: -1 }, { y: 1420, side: 1 }].map(({ y, side }, ti) => (
        <g key={ti} transform={`translate(${side < 0 ? 448 : 1080} ${y})`}>
          <path d={`M${side < 0 ? 18 : -1330} 0 H${side < 0 ? 760 : 1012} L${side < 0 ? 860 : 940} 130 L${side < 0 ? -80 : 80} 130 Z`} fill="#19282a" stroke="#04090b" strokeWidth={8} />
          <path d={`M${side < 0 ? 18 : -1330} 0 H${side < 0 ? 760 : 1012}`} stroke="#6d8182" strokeWidth={4} opacity={0.45} />
          {Array.from({ length: 5 }, (_, i) => (
            <MiniPhone key={i} x={side < 0 ? 86 + i * 145 : -1190 + i * 145} y={28} s={0.56 + i * 0.03} date={allRed ? "TODAY" : DATES[(ti * 5 + i + 3) % DATES.length]} lit={0.55 + 0.45 * Math.abs(Math.sin(f * 0.07 + i + ti))} red={allRed} ring={ti === 1 && i === 2 ? 0.7 + 0.3 * Math.sin(f * 0.3) : 0} />
          ))}
        </g>
      ))}
      {/* tangled cables on floor */}
      {Array.from({ length: 9 }, (_, i) => (
        <path key={i} d={`M${-60 + i * 144} 1900 Q${40 + i * 138} ${1660 + (i % 3) * 50} ${120 + i * 120} 1870`} fill="none" stroke="#04090b" strokeWidth={7} opacity={0.8} />
      ))}
      <ellipse cx={540} cy={1180} rx={520} ry={620} fill={Art.C.amber} opacity={(0.065 + 0.05 * focus) * pulse} filter="url(#ls-glow)" />
      {dim > 0 ? <rect x={0} y={0} width={1080} height={1920} fill="#020608" opacity={dim} /> : null}
      <Art.FogBand y={980} h={260} opacity={0.26} drift={Math.sin(f * 0.018) * 18} />
    </g>
  );
};

const PhoneBaseOnly: React.FC<{ readonly x: number; readonly y: number; readonly s?: number; readonly date: string; readonly f: number; readonly glow?: number }> = ({ x, y, s = 1, date, f, glow = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <ellipse cx={0} cy={6} rx={120} ry={86} fill={Art.C.amber} opacity={0.15 * glow} filter="url(#ls-glow)" />
    <rect x={-120} y={-42} width={240} height={84} rx={18} fill="#081014" opacity={0.5} transform="translate(8 12)" />
    <path d="M-122 24 Q-132 -86 0 -104 Q132 -86 122 24 Z" fill="#5c4532" stroke="#070c0e" strokeWidth={8} />
    <rect x={-102} y={8} width={204} height={48} rx={12} fill="#121a1c" stroke="#04090b" strokeWidth={6} />
    <rect x={-88} y={16} width={94} height={30} rx={4} fill="#081013" />
    <text x={-41} y={37} textAnchor="middle" fontFamily={Art.MONO} fontSize={date.length > 3 ? 16 : 21} fill={Art.C.gold}>{date}</text>
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <circle key={i} cx={20 + (i % 3) * 23} cy={23 + Math.floor(i / 3) * 17} r={6} fill="#9e917c" opacity={0.7 + 0.15 * Math.sin(f * 0.13 + i)} />
    ))}
    <rect x={-66} y={-22} width={132} height={14} rx={7} fill="#221710" opacity={0.7} />
    {[0, 1, 2].map((i) => (
      <circle key={`r${i}`} cx={0} cy={-48} r={110 + i * 32 + ((f * 1.1) % 24)} fill="none" stroke={Art.C.gold} strokeWidth={4} opacity={(0.34 - i * 0.08) * glow} />
    ))}
  </g>
);

const Receiver: React.FC<{ readonly x: number; readonly y: number; readonly rot?: number; readonly s?: number }> = ({ x, y, rot = 0, s = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <rect x={-110} y={-24} width={220} height={48} rx={24} fill="#5c4532" stroke="#060b0d" strokeWidth={7} />
    <rect x={-122} y={-28} width={46} height={56} rx={16} fill="#463527" stroke="#060b0d" strokeWidth={6} />
    <rect x={76} y={-28} width={46} height={56} rx={16} fill="#463527" stroke="#060b0d" strokeWidth={6} />
  </g>
);

export const scene5Shots = (): Shot[] => [
  // 33 — Somewhere below
  {
    at: at(33), bg: "#03090c", pat: "none",
    cam: { z0: 1.03, z1: 1.16, px0: 16, px1: -10, py0: 6, py1: -8, shake: 1.4 },
    view: (t, f) => {
      const p = easeOut(clamp01(t / 80));
      const pulse = 0.55 + 0.45 * Math.abs(Math.sin(f * 0.18));
      return (
        <g>
          <rect x={-100} y={-80} width={1280} height={2080} fill="#061115" />
          <path d="M-100 1700 H1180 V1980 H-100 Z" fill="#0b181b" />
          <path d="M-100 1700 H1180" stroke="#2a4045" strokeWidth={7} />
          {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={-60 + i * 220} y={160} width={70} height={1320} fill="#0c1e22" opacity={0.6} />)}
          <path d="M-100 540 H1180 V720 H-100 Z" fill="#102429" />
          <path d="M-100 640 H1180" stroke="#31484d" strokeWidth={8} />
          {/* stair door */}
          <g transform={`translate(548 ${520 + p * 12}) scale(${1 + p * 0.05})`}>
            <rect x={-224} y={-20} width={448} height={870} fill="#15292d" stroke="#03090b" strokeWidth={12} />
            <rect x={-192} y={16} width={384} height={810} fill="#263a3e" stroke="#050c0e" strokeWidth={9} />
            <rect x={-152} y={80} width={304} height={174} fill="#0d1d21" stroke="#4a6164" strokeWidth={5} />
            <rect x={-152} y={320} width={304} height={210} fill="#0d1d21" stroke="#4a6164" strokeWidth={5} />
            <circle cx={138} cy={450} r={18} fill="#b0966e" stroke="#050c0e" strokeWidth={6} />
            <rect x={-6} y={848} width={12} height={0} fill="none" />
            {/* light leak under door */}
            <rect x={-188} y={822} width={376} height={16} rx={8} fill={Art.C.amber} opacity={0.35 + 0.55 * pulse} />
            <path d="M-196 834 L-330 1040 L330 1040 L196 834 Z" fill="url(#ls-fogband)" opacity={0.5 * pulse} />
            <ellipse cx={0} cy={860} rx={350} ry={120} fill={Art.C.amber} opacity={0.16 * pulse} filter="url(#ls-glow)" />
            {[0, 1, 2].map((i) => (
              <circle key={i} cx={0} cy={850} r={120 + i * 85 + ((f * 1.4) % 30)} fill="none" stroke={Art.C.gold} strokeWidth={4} opacity={(0.24 - i * 0.06) * pulse} />
            ))}
          </g>
          <g transform={`translate(${lerp(240, 410, p)} ${lerp(1630, 1570, p)})`}>
            <ellipse cx={0} cy={14} rx={86} ry={18} fill="#000000" opacity={0.35} />
            <Art.Adam x={0} y={0} s={1.66} f={f} pose={{ ...POSE.walk(t + 8, 18, 0.23), face: "calm", tilt: 3, talk: 0 }} />
          </g>
          <Art.FogBand y={1380} h={260} opacity={0.28} drift={Math.sin(f * 0.02) * 20} />
          <Art.Ash f={f} opacity={0.24} count={26} />
        </g>
      );
    },
  },
  // 34 — Underground stairs
  {
    at: at(34), bg: "#02080a", pat: "none",
    cam: { z0: 1.06, z1: 1.02, px0: -20, px1: 18, py0: -34, py1: 28, shake: 2.4 },
    view: (t, f) => {
      const walk = t / 118;
      const bob = Math.abs(Math.sin(f * 0.35)) * 8;
      const flick = Math.sin(f * 0.4) > 0.6 ? 0.16 : 0;
      return (
        <g>
          <rect x={-120} y={-100} width={1320} height={2120} fill="#061014" />
          {/* stairwell walls and receding steps */}
          <path d="M-120 -100 H1200 V900 H-120 Z" fill="#0b1c21" />
          <path d="M-120 980 L680 600 L1200 690 V1980 H-120 Z" fill="#0a161a" />
          {Array.from({ length: 11 }, (_, i) => {
            const y = 1060 + i * 76;
            const l = lerp(-60, 170, i / 11);
            return (
              <g key={i}>
                <path d={`M${l} ${y} L${800 + i * 26} ${y - 118} L${840 + i * 26} ${y - 78} L${l + 30} ${y + 40} Z`} fill={i % 2 ? "#1d3136" : "#172a2f"} stroke="#04090b" strokeWidth={7} />
                <path d={`M${l} ${y} L${l + 30} ${y + 40}`} stroke="#52686b" strokeWidth={5} opacity={0.4} />
              </g>
            );
          })}
          {/* cold pipes and conduit */}
          <path d="M-120 300 L620 430 L1200 360" stroke="#2d464c" strokeWidth={24} fill="none" />
          <path d="M-120 352 L620 482 L1200 412" stroke="#1b3136" strokeWidth={12} fill="none" />
          <path d="M640 620 V1420 M700 590 V1480" stroke="#365055" strokeWidth={16} opacity={0.6} />
          <ellipse cx={330} cy={240} rx={310} ry={80} fill="#c7dedb" opacity={0.09 + 0.05 * Math.abs(Math.sin(f * 0.1))} filter="url(#ls-glow)" />
          <rect x={190} y={122} width={240} height={22} rx={8} fill="#cfe0dc" opacity={0.42} />
          {flick > 0 ? <rect x={0} y={0} width={1080} height={1920} fill="#000305" opacity={0.45} /> : null}
          {/* descending Adam */}
          <g transform={`translate(${lerp(690, 430, walk)} ${lerp(880, 1510, walk) - bob})`}>
            <Art.Adam x={0} y={0} s={lerp(0.92, 1.55, walk)} f={f} pose={{ ...POSE.walk(t + 4, 18, 0.26), face: "calm", tilt: 4, ra: [74, 14], la: [16, 26], talk: 0 }} />
          </g>
          {/* flashlight beam */}
          <g transform={`translate(${lerp(762, 550, walk)} ${lerp(720, 1220, walk) - bob}) rotate(${lerp(32, 58, walk)})`} opacity={0.44}>
            <path d="M0 -14 L600 -190 L620 170 L0 14 Z" fill="url(#ls-headbeam)" />
          </g>
          {/* depth darkness */}
          <path d="M-120 1580 Q220 1480 520 1620 T1200 1540 V1980 H-120 Z" fill="#020608" opacity={0.68} />
          <Art.FogBand y={1340} h={300} opacity={0.28} drift={Math.sin(f * 0.02) * 22} />
          <Art.Ash f={f} opacity={0.32} count={28} />
        </g>
      );
    },
  },
  // 35 — The phone room reveal
  {
    at: at(35), bg: "#071216", pat: "none",
    cam: { z0: 1.03, z1: 1.13, px0: 42, px1: -28, py0: 6, py1: -4, shake: 1.5 },
    view: (t, f) => {
      const walk = easeOut(clamp01(t / 100));
      return (
        <g>
          <PhoneRoom f={f} pulse={0.9} />
          <g transform={`translate(${lerp(500, 540, walk)} ${lerp(1570, 1540, walk)})`}>
            <ellipse cx={0} cy={12} rx={84} ry={18} fill="#000000" opacity={0.35} />
            <Art.Adam x={0} y={0} s={1.34} f={f} pose={{ ...POSE.walk(t + 12, 15, 0.2), face: "shock", tilt: 5, la: [14, 26], ra: [20, 30], talk: 0 }} />
          </g>
          <ellipse cx={540} cy={1240} rx={560} ry={620} fill={Art.C.amber} opacity={0.07} filter="url(#ls-glow)" />
          <Art.Ash f={f} opacity={0.3} count={28} />
        </g>
      );
    },
  },
  // 36 — A different date
  {
    at: at(36), bg: "#061115", pat: "none",
    cam: { z0: 1.08, z1: 1.12, px0: 42, px1: -32, py0: 4, py1: -4, shake: 1.3 },
    view: (t, f) => {
      const reach = easeOut(clamp01((t - 66) / 44));
      const ring = 0.5 + 0.5 * Math.abs(Math.sin(f * 0.3));
      const dates = ["1998", "2004", "2016", "TODAY", "?"];
      return (
        <g>
          <rect x={-120} y={-100} width={1320} height={2120} fill="#071216" />
          <path d="M-120 480 H1200 V1150 H-120 Z" fill="#0c1f24" />
          {Array.from({ length: 12 }, (_, i) => <rect key={i} x={-120 + i * 116} y={520} width={48} height={620} fill="#122b30" opacity={0.55} />)}
          {/* shelf */}
          <rect x={-80} y={1120} width={1240} height={64} fill="#263c40" stroke="#04090b" strokeWidth={8} />
          <rect x={-80} y={1184} width={1240} height={90} fill="#15262a" />
          {[0, 1, 2, 3, 4].map((i) => {
            const x = 130 + i * 206;
            const isRing = i === 4;
            return (
              <g key={i}>
                <Art.OldPhone x={x} y={1010 + (isRing ? Math.sin(f * 0.55) * 3 : 0)} s={0.88} f={f} date={dates[i]} ring={isRing ? 0.65 + 0.35 * ring : 0} color={i % 2 ? "#504331" : "#5e4632"} rot={i === 2 ? -3 : i === 3 ? 2 : 0} />
                {isRing ? <ellipse cx={x} cy={990} rx={215} ry={185} fill={Art.C.amber} opacity={0.15 * ring} filter="url(#ls-glow)" /> : null}
              </g>
            );
          })}
          {/* foreground blurred phones for depth */}
          <g opacity={0.86}>
            <Art.OldPhone x={-50} y={1620} s={1.35} f={f} date="1998" rot={12} dim={0.75} ring={0} />
            <Art.OldPhone x={1110} y={1660} s={1.42} f={f} date="?" rot={-12} dim={0.72} ring={0} color="#4b3a2c" />
          </g>
          <rect x={0} y={1170} width={1080} height={750} fill="#071216" opacity={0.78} />
          <path d="M-40 1160 H1120 V1300 H-40 Z" fill="#13272b" />
          <path d="M-40 1160 H1120" stroke="#62787a" strokeWidth={4} opacity={0.45} />
          {/* Adam's hand reaching for the ringing phone */}
          <g transform={`translate(${lerp(1160, 900, reach)} ${lerp(1430, 1036, reach)}) rotate(${lerp(-26, -14, reach)})`}>
            <path d="M0 0 Q-116 16 -238 76 L-264 146 Q-112 148 42 76 Z" fill="#435254" stroke="#03080a" strokeWidth={9} />
            <path d="M-238 76 Q-296 96 -308 142 Q-256 168 -214 136 Z" fill="#d0ad8b" stroke="#03080a" strokeWidth={7} />
            <path d="M-266 104 Q-244 118 -226 116" stroke="#6c5a48" strokeWidth={4} fill="none" />
          </g>
          {/* date ticker along bottom */}
          <g transform="translate(540 1744)">
            <rect x={-430} y={-58} width={860} height={116} rx={14} fill="#061014" stroke="#3d555a" strokeWidth={4} />
            <text x={0} y={-8} textAnchor="middle" fontFamily={Art.MONO} fontSize={24} fill="#8fa6a8" letterSpacing={5}>EVERY PHONE · A DIFFERENT DATE</text>
            <text x={0} y={40} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={52} fill={Art.C.gold} letterSpacing={7}>1998 · 2004 · 2016 · TODAY · ?</text>
          </g>
          <Art.FogBand y={1400} h={240} opacity={0.2} drift={Math.sin(f * 0.02) * 18} />
        </g>
      );
    },
  },
  // 37 — One ringing phone / Adam answers
  {
    at: at(37), bg: "#061115", pat: "none",
    cam: { z0: 1.04, z1: 1.16, px0: 14, px1: -10, py0: 0, py1: -8, shake: 1.8 },
    view: (t, f) => {
      const lift = easeOut(clamp01((t - 12) / 38));
      const pulse = 0.75 + 0.25 * Math.sin(f * 0.25);
      return (
        <g>
          <PhoneRoom f={f} dim={0.5} pulse={0.7} shift={12} allRed={false} />
          {/* table foreground */}
          <path d="M-120 1150 L1200 1080 V1390 L-120 1480 Z" fill="#1d2d30" stroke="#04090b" strokeWidth={10} />
          <path d="M-120 1150 L1200 1080" stroke="#7e9292" strokeWidth={5} opacity={0.42} />
          {/* phone base on table */}
          <PhoneBaseOnly x={780} y={1128} s={1.14} date="TODAY" f={f} glow={0.5 + 0.5 * pulse} />
          {/* curly cord to receiver */}
          <path d={`M700 1138 Q640 1224 574 1136 Q534 1070 ${lerp(620, 472, lift)} ${lerp(1018, 960, lift)}`} fill="none" stroke="#080d0f" strokeWidth={9} strokeLinecap="round" />
          {/* Adam holding receiver to ear */}
          <g transform={`translate(${lerp(380, 352, lift)} 1660)`}>
            <Art.Adam x={0} y={0} s={1.95} f={f} pose={{
              face: "calm", lean: 3, tilt: 2, la: [22, 34], ra: [lerp(26, 128, lift), lerp(32, 148, lift)], ll: [4, 0], rl: [-4, 2], talk: 0,
            }} />
            <Receiver x={lerp(246, 186, lift)} y={lerp(128, -756, lift)} rot={lerp(18, 74, lift)} s={0.72} />
          </g>
          {/* other phones flicker in unison */}
          {Array.from({ length: 12 }, (_, i) => (
            <circle key={i} cx={120 + (i % 4) * 272} cy={1020 + Math.floor(i / 4) * 66} r={5} fill={Art.C.gold} opacity={0.22 + 0.5 * Math.abs(Math.sin(f * 0.32 + i * 0.6))} />
          ))}
          <rect x={0} y={0} width={1080} height={1920} fill="#02070a" opacity={0.18} />
          <Art.Ash f={f} opacity={0.22} count={24} />
        </g>
      );
    },
  },
  // 38 — You never left this place
  {
    at: at(38), bg: "#050f12", pat: "none",
    cam: { z0: 1.04, z1: 1.16, px0: -8, px1: 8, py0: 4, py1: -8, shake: 2.4 },
    view: (t, f) => {
      const ask = t > 8 && t < 28 ? Art.talk(f, true) : 0;
      const jitter = Math.sin(f * 0.27) * 2.2;
      const cord = Array.from({ length: 9 }, (_, i) => {
        const p = i / 8;
        const x = lerp(886, 330, p) + Math.sin(f * 0.12 + p * 7) * (24 + p * 14);
        const y = lerp(1030, 1730, p) + Math.cos(p * 10 + f * 0.03) * 28;
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
      }).join(" ");
      return (
        <g>
          <rect x={-100} y={-80} width={1280} height={2080} fill="#071519" />
          {Array.from({ length: 14 }, (_, i) => (
            <g key={i}>
              <text x={60 + (i % 5) * 230} y={300 + Math.floor(i / 5) * 260} fontFamily={Art.MONO} fontSize={34} fill={Art.C.amber} opacity={0.12 + 0.08 * Math.sin(f * 0.06 + i)}>{DATES[i % DATES.length]}</text>
            </g>
          ))}
          <ellipse cx={520} cy={980} rx={500} ry={600} fill={Art.C.amber} opacity={0.1} filter="url(#ls-glow)" />
          <g transform={`translate(${jitter} 0)`}>
            <Art.Adam x={460} y={1850} s={2.72} f={f} pose={{
              face: ask > 0.02 ? "shock" : t > 52 ? "sad" : "shock", lean: 2, tilt: 2 + Math.sin(f * 0.07) * 2,
              la: [22, 36], ra: [128, 148], ll: [38, 10], rl: [28, 20], talk: ask,
            }} />
            <Receiver x={592} y={1076} rot={11} s={0.82} />
            <path d="M586 1056 Q620 1062 638 1126" stroke="#d0ad8b" strokeWidth={24} fill="none" strokeLinecap="round" />
          </g>
          {/* snaking cord rises toward receiver */}
          <path d={cord} fill="none" stroke="#070c0e" strokeWidth={11} strokeLinecap="round" />
          {/* phone base edge bottom right */}
          <g transform="translate(916 1318) rotate(16)">
            <rect x={-150} y={-90} width={300} height={190} rx={28} fill="#4f3c2c" stroke="#060b0d" strokeWidth={9} />
            <rect x={-112} y={-34} width={150} height={46} rx={6} fill="#0a1214" />
            <text x={-37} y={1} textAnchor="middle" fontFamily={Art.MONO} fontSize={26} fill={Art.C.red}>TODAY</text>
            <circle cx={80} cy={6} r={36} fill="#1e1813" stroke="#070c0e" strokeWidth={5} />
          </g>
          {Array.from({ length: 6 }, (_, i) => (
            <circle key={i} cx={260 + i * 54} cy={470 + Math.sin(i * 2) * 40} r={4} fill={Art.C.gold} opacity={0.2 + 0.4 * Math.abs(Math.sin(f * 0.2 + i))} />
          ))}
          <rect x={0} y={0} width={1080} height={1920} fill="url(#ls-vignette)" />
          <Art.Ash f={f} opacity={0.2} count={22} />
        </g>
      );
    },
  },
  // 39 — The door behind him slams
  {
    at: at(39), bg: "#040c0f", pat: "none",
    cam: { z0: 1.02, z1: 1.14, px0: -10, px1: 14, py0: 0, py1: 8, shake: 5.4 },
    view: (t, f) => {
      const slam = easeOut(clamp01(t / 14));
      const locks = clamp01((t - 26) / 24);
      const spin = easeOut(clamp01((t - 22) / 30));
      const jolt = t < 36 ? Math.sin(f * 2.4) * (1 - t / 36) * 12 : 0;
      return (
        <g>
          <PhoneRoom f={f} dim={0.47} pulse={0.8} shift={-20} />
          <g transform={`translate(${jolt} 0)`}>
            <Art.DoorHeavy x={540} y={600} w={520} h={960} f={f} slam={slam * (1 - clamp01((t - 22) / 26))} handle={0} locks={locks} glow={0.4} />
            {/* lock bolts flip indicator */}
            <g transform="translate(806 1000)" opacity={locks}>
              <rect x={-58} y={-34} width={116} height={68} rx={10} fill="#0a1518" stroke={Art.C.red} strokeWidth={4} />
              <text x={0} y={9} textAnchor="middle" fontFamily={Art.MONO} fontSize={26} fill={Art.C.red} letterSpacing={2}>LOCKED</text>
            </g>
          </g>
          {/* Adam spins toward the door */}
          <g transform={`translate(${lerp(330, 316, spin)} 1810)`}>
            <Art.Adam x={0} y={0} s={2.12} flip={spin > 0.35 ? -1 : 1} f={f} pose={{
              face: "panic", lean: lerp(6, -8, spin), tilt: lerp(8, -4, spin), la: [lerp(24, 66, spin), 40], ra: [lerp(34, 78, spin), 44], ll: [14, 4], rl: [-10, 8], talk: 0,
            }} />
          </g>
          {/* dust and shock lines from slamming door */}
          <g opacity={clamp01(1 - t / 60)}>
            {Array.from({ length: 7 }, (_, i) => (
              <line key={i} x1={286 + i * 84} y1={590} x2={256 + i * 90} y2={440} stroke="#bdcdca" strokeWidth={4} opacity={0.35} />
            ))}
          </g>
          <rect x={0} y={0} width={1080} height={1920} fill="#020608" opacity={0.15 + 0.08 * slam} />
          <Art.Ash f={f} opacity={0.34} count={30} />
        </g>
      );
    },
  },
  // 40 — Trapped / every phone turns red
  {
    at: at(40), bg: "#050c0f", pat: "none",
    cam: { z0: 1.14, z1: 1.02, px0: -14, px1: 14, py0: 12, py1: -8, shake: 2.4 },
    view: (t, f) => {
      const flip = easeOut(clamp01(t / 44));
      const pull = easeOut(clamp01(t / 90));
      const handle = 0.25 + 0.3 * Math.abs(Math.sin(f * 0.55)) * (1 - pull * 0.4);
      const pulse = 0.6 + 0.4 * Math.abs(Math.sin(f * 0.16));
      return (
        <g>
          <PhoneRoom f={f} dim={0.35} allRed pulse={pulse} shift={-40} focus={1} />
          {/* steel door on left/back */}
          <g transform="translate(-30 0)">
            <Art.DoorHeavy x={326} y={520} w={470} h={1040} f={f} slam={0.25 * Math.sin(f * 0.3)} handle={handle} locks={1} glow={0.25 + 0.15 * pulse} />
          </g>
          {/* Adam pulling at handle then turning back to the room */}
          <g transform={`translate(${lerp(474, 548, pull)} ${lerp(1824, 1760, pull)})`}>
            <Art.Adam x={0} y={0} s={2.02} flip={1} f={f} pose={{
              face: pull > 0.55 ? "panic" : "angry", lean: lerp(10, -6, pull), tilt: lerp(4, 8, pull),
              la: [lerp(80, 28, pull), 28], ra: [lerp(104, 42, pull), 22], ll: [16, 6], rl: [-12, 8], talk: 0.2 + 0.2 * Math.abs(Math.sin(f * 0.45)),
            }} />
          </g>
          <ellipse cx={880} cy={880} rx={330} ry={560} fill={Art.C.red} opacity={0.1 * flip} filter="url(#ls-glow)" />
          {Array.from({ length: 6 }, (_, i) => (
            <text key={i} x={780 + (i % 2) * 212} y={640 + Math.floor(i / 2) * 290} textAnchor="middle" fontFamily={Art.MONO} fontSize={30} fill={Art.C.red} opacity={0.55 * flip + 0.2 * Math.sin(f * 0.1 + i)}>TODAY</text>
          ))}
          <rect x={0} y={0} width={1080} height={1920} fill={Art.C.red} opacity={0.025 * pulse} />
          <Art.Ash f={f} opacity={0.26} count={26} />
        </g>
      );
    },
  },
];
