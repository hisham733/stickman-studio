import React from "react";
import { POSE, clamp01, ease, easeOut, lerp, type Shot } from "../../../../ai_project/animation/remotion-ai-video/src/viral/engine";
import * as Art from "./art";
import { SHOT_SPECS } from "./timeline";

const at = (n: number): number => SHOT_SPECS[n - 1].start;

const StoreInterior: React.FC<{ readonly f: number; readonly tvGlow?: number; readonly dark?: number; readonly flick?: number }> = ({ f, tvGlow = 0.35, dark = 0, flick = 0 }) => {
  const lamp = 0.3 + 0.7 * Math.abs(Math.sin(f * 0.13) * Math.sin(f * 0.037 + 1.2));
  return (
    <g>
      <rect x={-100} y={-80} width={1280} height={2080} fill="url(#ls-wall)" />
      {/* ceiling and hanging light fixtures */}
      <path d="M-100 -80 H1180 V300 Q540 230 -100 330 Z" fill="#071115" />
      <path d="M150 120 L170 290 M890 110 L866 286 M548 10 L548 160" stroke="#243940" strokeWidth={7} />
      <ellipse cx={550} cy={176} rx={186} ry={46} fill="#1a2b2f" stroke="#03090b" strokeWidth={8} />
      <ellipse cx={550} cy={196} rx={118} ry={26} fill={lamp > 0.4 ? "#ffdd9f" : "#344446"} opacity={(0.22 + 0.66 * lamp) * (1 - flick * 0.4)} />
      <ellipse cx={548} cy={330} rx={210} ry={100} fill={Art.C.amber} opacity={0.08 * lamp * (1 - flick)} filter="url(#ls-glow)" />
      {/* floor */}
      <path d="M-100 1350 H1180 V1980 H-100 Z" fill="#0d181b" />
      <path d="M-100 1350 H1180" stroke="#2a3d42" strokeWidth={7} />
      {Array.from({ length: 6 }, (_, i) => (
        <path key={i} d={`M-100 ${1420 + i * 88} H1180`} stroke="#1b2c30" strokeWidth={3} opacity={0.5} />
      ))}
      {Array.from({ length: 9 }, (_, i) => (
        <line key={i} x1={-80 + i * 155} y1={1350} x2={-40 + i * 140} y2={1920} stroke="#1a2b2f" strokeWidth={3} opacity={0.4} />
      ))}
      {/* left shelves */}
      <g>
        <rect x={-40} y={386} width={336} height={862} fill="#14262b" stroke="#030a0c" strokeWidth={10} />
        {[0, 1, 2, 3, 4].map((r) => (
          <g key={r}>
            <rect x={-28} y={430 + r * 158} width={312} height={16} fill="#3d5357" />
            {Array.from({ length: 6 }, (_, i) => {
              const w = 32 + ((i * 17 + r * 7) % 16);
              const h = 52 + ((i * 29 + r * 11) % 46);
              const col = ["#685d46", "#4f6152", "#71473e", "#4a5965", "#8a704b"][(i + r) % 5];
              return <rect key={i} x={-8 + i * 48} y={430 + r * 158 - h} width={w} height={h} rx={5} fill={col} stroke="#050c0e" strokeWidth={4} opacity={0.82 - r * 0.06} />;
            })}
          </g>
        ))}
      </g>
      {/* right shelves */}
      <g opacity={0.92}>
        <rect x={724} y={386} width={368} height={862} fill="#132328" stroke="#030a0c" strokeWidth={10} />
        {[0, 1, 2, 3, 4].map((r) => (
          <g key={r}>
            <rect x={736} y={430 + r * 158} width={344} height={16} fill="#3a4f54" />
            {Array.from({ length: 6 }, (_, i) => {
              const h = 46 + ((i * 23 + r * 13) % 52);
              const col = ["#3f5a59", "#6d5a3f", "#47536e", "#70715f", "#7e4a3c"][(i * 2 + r) % 5];
              return <rect key={i} x={754 + i * 52} y={430 + r * 158 - h} width={40} height={h} rx={4} fill={col} stroke="#050c0e" strokeWidth={4} opacity={0.76} />;
            })}
          </g>
        ))}
      </g>
      {/* back wall and dark doorway */}
      <rect x={352} y={420} width={330} height={700} fill="#0a1a1e" stroke="#2a3e43" strokeWidth={5} />
      <rect x={404} y={452} width={228} height={560} rx={4} fill="#0a1418" stroke="#543c2c" strokeWidth={6} />
      <rect x={458} y={520} width={120} height={60} fill="#172c30" stroke="#4f666a" strokeWidth={3} opacity={0.7} />
      <rect x={430} y={760} width={172} height={130} fill="#123038" stroke="#0a161a" strokeWidth={5} opacity={0.55} />
      {/* counter */}
      <path d="M630 1160 L1150 1120 L1150 1370 L630 1370 Z" fill="#1c2d30" stroke="#040a0c" strokeWidth={8} />
      <path d="M630 1160 L1150 1120" stroke="#6f8587" strokeWidth={5} opacity={0.5} />
      <rect x={660} y={1300} width={372} height={90} fill="#0f2025" opacity={0.7} />
      {/* cold fridge near left/back for reflection */}
      <g transform="translate(528 760)">
        <rect x={-78} y={-196} width={156} height={470} rx={10} fill="#0d2026" stroke="#2e474d" strokeWidth={8} />
        <rect x={-62} y={-178} width={124} height={424} rx={6} fill="#102b34" opacity={0.62} />
        <path d="M-42 -150 L36 -40 L-30 88 L18 224" stroke="#779097" strokeWidth={3} fill="none" opacity={0.35} />
        <rect x={48} y={-10} width={9} height={92} rx={4} fill="#8e9d9c" opacity={0.6} />
      </g>
      {/* TV glow ahead and dust */}
      <ellipse cx={810} cy={1010} rx={360} ry={300} fill={Art.C.cold} opacity={0.12 * tvGlow} filter="url(#ls-glow)" />
      <Art.Ash f={f} opacity={0.22} count={26} />
      {flick > 0 ? <rect x={0} y={0} width={1080} height={1920} fill="#02070a" opacity={0.42 * flick} /> : null}
      <rect x={0} y={0} width={1080} height={1920} fill="#02070a" opacity={dark} />
    </g>
  );
};

const CrtTvBox: React.FC<{ readonly x: number; readonly y: number; readonly s?: number; readonly f: number; readonly on?: number; readonly staticAmt?: number; readonly children?: React.ReactNode }> = ({
  x, y, s = 1, f, on = 1, staticAmt = 0, children,
}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <ellipse cx={0} cy={8} rx={260} ry={210} fill={Art.C.cold} opacity={0.16 * on} filter="url(#ls-glow)" />
    <rect x={-232} y={-188} width={464} height={376} rx={30} fill="#18272b" stroke="#04090b" strokeWidth={4} />
    <rect x={-210} y={-166} width={420} height={332} rx={20} fill="#0c1619" stroke="#3d5256" strokeWidth={8} />
    <svg x={-186} y={-144} width={316} height={288} viewBox="0 0 420 360" preserveAspectRatio="xMidYMid slice">
      <rect x={0} y={0} width={420} height={360} fill={on > 0.1 ? "#17323b" : "#050d10"} />
      {on > 0.1 ? <g opacity={on}>{children}</g> : null}
      {staticAmt > 0.02 ? (
        <g opacity={staticAmt}>
          {Array.from({ length: 34 }, (_, i) => (
            <rect key={i} x={0} y={(i * 13 + f * (3 + (i % 5))) % 360} width={420} height={2 + (i % 3)} fill={i % 2 ? "#dfe9e8" : "#7d9ba1"} opacity={0.2 + 0.32 * ((i * 7) % 5) / 5} />
          ))}
          {Array.from({ length: 10 }, (_, i) => (
            <rect key={`b${i}`} x={(i * 97 + f * 37) % 420} y={(i * 67 + f * 19) % 360} width={40 + (i % 4) * 28} height={3} fill="#f3f5ee" opacity={0.34} />
          ))}
        </g>
      ) : null}
      <rect x={0} y={0} width={420} height={360} fill="url(#ls-scan)" opacity={0.65} />
      <rect x={0} y={0} width={420} height={360} fill="url(#ls-vignette)" opacity={0.45} />
    </svg>
    <rect x={150} y={-198} width={14} height={44} fill="#7d8d8e" stroke="#04090b" strokeWidth={4} transform="rotate(18 157 -176)" />
    <rect x={188} y={-206} width={14} height={54} fill="#7d8d8e" stroke="#04090b" strokeWidth={4} transform="rotate(-24 195 -180)" />
    <circle cx={162} cy={96} r={17} fill="#2b3b3e" stroke="#070e10" strokeWidth={5} />
    <circle cx={162} cy={142} r={17} fill="#2b3b3e" stroke="#070e10" strokeWidth={5} />
    {[0, 1, 2].map((i) => <rect key={i} x={148 + i * 26} y={-14} width={18} height={8} rx={3} fill="#0a1214" />)}
  </g>
);

const NewsScreen: React.FC<{ readonly f: number }> = ({ f }) => {
  const tickerX = -(f * 2.4 % 520);
  return (
    <g>
      <rect x={90} y={210} width={900} height={1330} fill="#0b222b" />
      <clipPath id="ls-news-clip"><rect x={90} y={210} width={900} height={1330} rx={38} /></clipPath>
      <g clipPath="url(#ls-news-clip)">
        <rect x={90} y={210} width={900} height={1330} fill="#11323d" />
        <radialGradient id="ls-news-bg" cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#264f5a" />
          <stop offset="100%" stopColor="#07161c" />
        </radialGradient>
        <rect x={90} y={210} width={900} height={1330} fill="url(#ls-news-bg)" />
        {/* studio backdrop lines */}
        {Array.from({ length: 12 }, (_, i) => (
          <line key={i} x1={90 + i * 84} y1={290} x2={40 + i * 94} y2={1170} stroke="#4d7178" strokeWidth={3} opacity={0.24} />
        ))}
        <ellipse cx={560} cy={700} rx={380} ry={260} fill="#4e7b83" opacity={0.2} filter="url(#ls-glow)" />
        {/* anchor at desk */}
        <g transform="translate(520 1030)">
          <Art.Adam x={0} y={0} s={1.72} f={f} look={Art.LOOK_ANCHOR} pose={{ ...POSE.sit, face: "calm", lean: 3, talk: Art.talk(f, f % 70 < 48), la: [26, 54], ra: [34, 58] }} />
          <path d="M-190 22 Q0 -34 250 18 L268 150 L-220 150 Z" fill="#132a32" stroke="#061116" strokeWidth={8} />
          <text x={12} y={134} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={22} fill="#a8c3c5" letterSpacing={5}>CHANNEL 7 · LIVE</text>
        </g>
        {/* top breaking news banner */}
        <g transform="translate(560 296)">
          <rect x={-424} y={-44} width={848} height={88} rx={10} fill="#7c1a19" stroke="#f1ddd0" strokeWidth={4} />
          <rect x={-408} y={-30} width={288} height={60} rx={6} fill={Art.C.bone} />
          <text x={-264} y={9} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={30} fill="#7c1a19" letterSpacing={3}>BREAKING NEWS</text>
          <text x={196} y={9} textAnchor="middle" fontFamily={Art.MONO} fontSize={26} fill={Art.C.bone} letterSpacing={3}>CH 07 · SPECIAL REPORT</text>
        </g>
        {/* lower third headline */}
        <g transform="translate(96 1186)">
          <rect x={0} y={0} width={888} height={156} fill="#061116" opacity={0.94} />
          <rect x={0} y={0} width={16} height={156} fill={Art.C.red} />
          <text x={42} y={56} fontFamily={Art.SANS} fontWeight={800} fontSize={38} fill={Art.C.bone} letterSpacing={3}>BODY FOUND NEAR</text>
          <text x={42} y={104} fontFamily={Art.SANS} fontWeight={800} fontSize={38} fill={Art.C.bone} letterSpacing={3}>FOREST ROAD</text>
          <text x={42} y={144} fontFamily={Art.SANS} fontWeight={800} fontSize={30} fill={Art.C.gold} letterSpacing={4}>DRIVER IDENTIFIED AS ADAM</text>
        </g>
        {/* date stamp */}
        <g transform="translate(322 1010) rotate(-6)">
          <rect x={-282} y={-106} width={564} height={196} rx={12} fill="#071014" stroke={Art.C.red} strokeWidth={7} opacity={0.96} />
          <text x={0} y={-58} textAnchor="middle" fontFamily={Art.MONO} fontSize={25} fill="#d6dedb" letterSpacing={5}>OCT 26 · 2:17 AM</text>
          <text x={0} y={54} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={84} fill={Art.C.red} letterSpacing={4}>TOMORROW</text>
        </g>
        {/* bottom ticker */}
        <rect x={90} y={1384} width={900} height={92} fill="#061116" />
        <text x={tickerX} y={1444} fontFamily={Art.MONO} fontSize={28} fill={Art.C.amber} letterSpacing={3}>LOCAL ALERT · BODY FOUND NEAR FOREST ROAD · DRIVER IDENTIFIED AS ADAM · OCT 26 · TOMORROW ·</text>
        {/* glitch bars */}
        {Array.from({ length: 12 }, (_, i) => {
          const y = (i * 117 + f * (4 + (i % 4) * 2)) % 1360 + 190;
          return <rect key={i} x={90 + ((i * 53 + f * 17) % 140) - 70} y={y} width={260 + (i % 4) * 130} height={4 + (i % 3) * 7} fill={i % 3 === 0 ? "#f0f1e7" : "#7bb7c4"} opacity={0.14} />;
        })}
        <rect x={90} y={210} width={900} height={1330} fill="url(#ls-scan)" opacity={0.55} />
        <rect x={90} y={210} width={900} height={1330} fill="url(#ls-vignette)" opacity={0.42} />
      </g>
      <rect x={46} y={168} width={988} height={1414} rx={62} fill="none" stroke="#18292d" strokeWidth={54} />
      <rect x={52} y={174} width={976} height={1402} rx={56} fill="none" stroke="#5b7072" strokeWidth={5} opacity={0.45} />
      <circle cx={988} cy={1744} r={27} fill="#26383b" stroke="#060c0e" strokeWidth={6} />
      <circle cx={904} cy={1744} r={27} fill="#26383b" stroke="#060c0e" strokeWidth={6} />
      <rect x={146} y={1702} width={520} height={90} rx={16} fill="#142529" />
      <text x={216} y={1758} textAnchor="middle" fontFamily={Art.MONO} fontSize={28} fill="#a5b8b5" letterSpacing={4}>TECHWOOD · 1988</text>
    </g>
  );
};

export const scene3Shots = (): Shot[] => [
  // 17 — The dead station
  {
    at: at(17), bg: "#03090d", pat: "none",
    cam: { z0: 1.02, z1: 1.14, px0: 10, px1: -8, py0: 0, py1: -10, shake: 1.2 },
    view: (t, f) => {
      const p = easeOut(clamp01(t / 120));
      const neon = clamp01((t - 18) / 30) * (0.45 + 0.55 * Math.abs(Math.sin(f * 0.11) * Math.sin(f * 0.037 + 1.4)));
      const cx = lerp(-160, 380, p);
      return (
        <g>
          <Art.GasStationExterior f={f} neon={neon} fog={1} close={0.1} />
          <Art.HeadlightBeam x={cx + 300} y={1470} len={780} spread={300} rot={-3} opacity={0.34 * p} />
          <Art.Car x={cx} y={1532} s={1.02} lights={1} brake={0.15} f={f} />
          <Art.Pine x={-16} y={1900} s={1.55} color="#030c0b" />
          <Art.Pine x={1092} y={1890} s={1.45} color="#030c0b" />
          <Art.FogBand y={1260} h={330} opacity={0.42} drift={Math.sin(f * 0.018) * 24} />
          <Art.Rain f={f} opacity={0.22} count={22} />
        </g>
      );
    },
  },
  // 18 — Arrival
  {
    at: at(18), bg: "#03090d", pat: "none",
    cam: { z0: 1.03, z1: 1.11, px0: -20, px1: 16, py0: 0, py1: 6, shake: 1.6 },
    view: (t, f) => {
      const drive = ease(clamp01(t / 72));
      const stop = clamp01((t - 72) / 22);
      const cx = lerp(120, 512, drive);
      const door = easeOut(clamp01((t - 92) / 26));
      return (
        <g>
          <Art.GasStationExterior f={f} neon={0.72} fog={1.15} close={0.55} />
          <Art.Car x={cx} y={1490} s={1.22} lights={1 - stop * 0.75} brake={stop} door={door} f={f} />
          <Art.HeadlightBeam x={cx + 390} y={1432} len={420} spread={220} rot={-2} opacity={0.36 * (1 - stop * 0.8)} />
          {door > 0.2 ? (
            <g opacity={door}>
              <ellipse cx={cx - 132} cy={1530} rx={140} ry={160} fill={Art.C.amber} opacity={0.12} filter="url(#ls-glow)" />
            </g>
          ) : null}
          <Art.FogBand y={1320} h={320} opacity={0.42} drift={Math.sin(f * 0.02) * 25} />
          <Art.Rain f={f} opacity={0.26} count={26} />
          <rect x={0} y={0} width={1080} height={1920} fill="#02070a" opacity={0.1 * stop} />
        </g>
      );
    },
  },
  // 19 — Into the dark
  {
    at: at(19), bg: "#040b0e", pat: "none",
    cam: { z0: 1.02, z1: 1.12, px0: 22, px1: -12, py0: 4, py1: -4, shake: 1.8 },
    view: (t, f) => {
      const p = easeOut(clamp01(t / 90));
      const ax = lerp(290, 510, p);
      const ay = lerp(1570, 1500, p);
      const flick = t > 46 && t < 76 ? (Math.sin(f * 0.75) > 0.2 ? 0.22 : 0) : 0;
      const beam = clamp01((t - 20) / 22);
      return (
        <g>
          <StoreInterior f={f} tvGlow={0.22} flick={flick} />
          {/* doorway light spill from outside */}
          <path d="M-100 520 L170 620 L210 1520 L-100 1700 Z" fill="#3a5356" opacity={0.22} />
          <g transform={`translate(${ax} ${ay})`}>
            <ellipse cx={0} cy={14} rx={84} ry={18} fill="#000000" opacity={0.35} />
            <Art.Adam x={0} y={0} s={1.48} f={f} pose={{ ...POSE.walk(t + 6, 20, 0.25), face: "calm", tilt: Math.sin(f * 0.09) * 3, ra: [72, 8], la: [12, 24], talk: 0 }} />
            {/* phone flashlight in hand */}
            <rect x={70} y={-332} width={22} height={56} rx={6} fill="#d9d2b9" stroke="#050b0d" strokeWidth={5} transform="rotate(-14 80 -304)" />
          </g>
          <g transform={`translate(${ax + 98} ${ay - 350}) rotate(-11)`} opacity={0.42 * beam}>
            <path d="M0 -14 L720 -270 L720 210 L0 14 Z" fill="url(#ls-headbeam)" />
            <ellipse cx={620} cy={-26} rx={160} ry={200} fill={Art.C.gold} opacity={0.08} filter="url(#ls-glow)" />
          </g>
          {flick > 0 ? <rect x={0} y={0} width={1080} height={1920} fill="#010406" opacity={0.42} /> : null}
          <Art.Ash f={f} opacity={0.28} count={32} />
        </g>
      );
    },
  },
  // 20 — The television wakes
  {
    at: at(20), bg: "#040a0e", pat: "none",
    cam: { z0: 1.03, z1: 1.14, px0: -10, px1: 20, py0: 0, py1: -10, shake: 2.2 },
    view: (t, f) => {
      const on = easeOut(clamp01((t - 12) / 18));
      const turn = easeOut(clamp01((t - 38) / 30));
      const stat = on * (t < 96 ? 0.9 : 0.5);
      const flick = t > 100 && Math.sin(f * 0.6) > 0.52 ? 0.18 : 0;
      return (
        <g>
          <StoreInterior f={f} tvGlow={on} flick={flick} />
          <CrtTvBox x={796} y={920} s={0.86} f={f} on={on} staticAmt={stat * 0.9} />
          {/* TV white flash onto room */}
          <ellipse cx={796} cy={960} rx={260 + Math.sin(f * 0.7) * 25} ry={240} fill={Art.C.cold} opacity={0.16 * on} filter="url(#ls-glow)" />
          <g transform={`translate(${lerp(360, 342, turn)} ${lerp(1520, 1480, turn)})`}>
            <Art.Adam x={0} y={0} s={1.56} f={f} pose={{
              face: turn > 0.4 ? "shock" : "calm", lean: 3, tilt: lerp(-6, 9, turn) + Math.sin(f * 0.06) * 2,
              la: [16, 28], ra: [12, 20], ll: [4, 0], rl: [-4, 2], talk: 0,
            }} />
          </g>
          {/* static streaks escaping screen */}
          {on > 0.5 ? (
            <g opacity={0.35}>
              {Array.from({ length: 8 }, (_, i) => (
                <rect key={i} x={798 - on * (120 + i * 38)} y={820 + i * 31 + Math.sin(f * 0.7 + i) * 8} width={160 + i * 26} height={3} fill="#dbe8e6" opacity={0.2 + 0.12 * Math.sin(f * 0.4 + i)} />
              ))}
            </g>
          ) : null}
          <Art.Ash f={f} opacity={0.24} count={26} />
        </g>
      );
    },
  },
  // 21 — Tomorrow's news
  {
    at: at(21), bg: "#020709", pat: "none",
    cam: { z0: 1.0, z1: 1.12, px0: 0, px1: 0, py0: 0, py1: 0, shake: 2.8 },
    view: (t, f) => {
      const jitter = Math.sin(f * 1.3) * 2.2;
      const glitch = Math.sin(f * 1.1) > 0.55 ? 1 : 0.15;
      return (
        <g>
          <rect x={-80} y={-80} width={1240} height={2080} fill="#020709" />
          <g transform={`translate(${jitter} 0)`}>
            <NewsScreen f={f} />
          </g>
          {glitch > 0.5 ? (
            <g opacity={0.34}>
              {Array.from({ length: 10 }, (_, i) => (
                <rect key={i} x={(i * 131 + f * 43) % 1080 - 80} y={300 + i * 138} width={300 + (i % 4) * 100} height={5 + (i % 3) * 8} fill={i % 2 ? "#eaf2ec" : "#7dbbc4"} />
              ))}
              <rect x={0} y={560 + (f * 13) % 700} width={1080} height={20} fill="#e8eee8" opacity={0.14} />
            </g>
          ) : null}
          <rect x={0} y={0} width={1080} height={1920} fill="url(#ls-vignette)" opacity={0.8} />
          <Art.Ash f={f} opacity={0.12} count={20} />
        </g>
      );
    },
  },
  // 22 — Behind you
  {
    at: at(22), bg: "#030a0d", pat: "none",
    cam: { z0: 1.04, z1: 1.16, px0: -8, px1: 8, py0: 8, py1: -6, shake: 1.5 },
    view: (t, f) => {
      const p = easeOut(clamp01(t / 96));
      const flick = t > 34 && t < 66 && Math.sin(f * 0.8) > 0.25 ? 0.55 : 0;
      const reflect = easeOut(clamp01((t - 18) / 44));
      return (
        <g>
          <StoreInterior f={f} tvGlow={0.9} flick={flick} />
          {/* ghostly reflection in fridge glass */}
          <g transform={`translate(522 ${lerp(760, 730, reflect)})`} opacity={0.5 * reflect}>
            <Art.Adam x={0} y={0} s={1.36} flip={-1} f={0} look={Art.LOOK_STRANGER} pose={{ face: "calm", lean: 0, tilt: 0, la: [4, 12], ra: [-4, 12] }} />
            <rect x={-78} y={-196} width={156} height={470} rx={10} fill="none" stroke="#cae0df" strokeWidth={5} opacity={0.5} />
            <path d="M-62 -178 L62 -42 L-54 74 L38 234" stroke="#d5e8e6" strokeWidth={4} fill="none" opacity={0.35} />
          </g>
          <g transform={`translate(${lerp(672, 696, p)} ${lerp(1510, 1480, p)})`}>
            <Art.Adam x={0} y={0} s={1.62} flip={1} f={f} pose={{ face: "calm", lean: 4, tilt: -4 + Math.sin(f * 0.07) * 2, la: [18, 32], ra: [24, 36], talk: 0 }} />
          </g>
          <CrtTvBox x={836} y={960} s={0.58} f={f} on={1} staticAmt={0.45} />
          {/* TV light silhouette on Adam's back */}
          <path d={`M${640} 1320 Q720 1230 790 1320 L820 1630 L610 1630 Z`} fill={Art.C.cold} opacity={0.07 * p} />
          {flick > 0 ? <rect x={0} y={0} width={1080} height={1920} fill="#010406" opacity={flick * 0.8} /> : null}
          <Art.Ash f={f} opacity={0.26} count={28} />
        </g>
      );
    },
  },
  // 23 — Empty room
  {
    at: at(23), bg: "#030a0d", pat: "none",
    cam: { z0: 1.03, z1: 1.13, px0: 22, px1: -22, py0: 0, py1: 6, shake: 2.3 },
    view: (t, f) => {
      const sweep = lerp(-66, 64, ease(clamp01(t / 108)));
      const flick = t > 24 && Math.sin(f * 0.55) > 0.45 ? 0.2 : 0;
      return (
        <g>
          <StoreInterior f={f} tvGlow={0.3} flick={flick} />
          <g transform="translate(498 1490)">
            <ellipse cx={0} cy={16} rx={92} ry={20} fill="#000000" opacity={0.35} />
            <Art.Adam x={0} y={0} s={1.72} f={f} pose={{
              face: "panic", lean: 0, tilt: sweep * 0.18, la: [30, 40], ra: [82, 24], ll: [10, 4], rl: [-8, 6], talk: 0.15 + 0.2 * Math.abs(Math.sin(f * 0.45)),
            }} />
            <rect x={78} y={-346} width={22} height={58} rx={6} fill="#d9d2b9" stroke="#050b0d" strokeWidth={5} />
          </g>
          {/* sweeping flashlight beam */}
          <g transform={`translate(578 1140) rotate(${sweep})`} opacity={0.45}>
            <path d="M0 -14 L-30 -270 L840 40 L830 260 L-30 280 Z" fill="url(#ls-headbeam)" opacity={0.8} />
          </g>
          <ellipse cx={540} cy={1140} rx={520} ry={480} fill="none" stroke={Art.C.cold} strokeWidth={2} opacity={0.08} />
          <Art.Ash f={f} opacity={0.36} count={38} />
          <rect x={0} y={0} width={1080} height={1920} fill="#02070a" opacity={0.12} />
        </g>
      );
    },
  },
  // 24 — Static / hallway
  {
    at: at(24), bg: "#030a0d", pat: "none",
    cam: { z0: 1.02, z1: 1.2, px0: 0, px1: 18, py0: 0, py1: -10, shake: 2.4 },
    view: (t, f) => {
      const p = easeOut(clamp01(t / 115));
      const walk = clamp01((t - 16) / 100);
      const ax = lerp(330, 710, ease(walk));
      const flick = Math.sin(f * 0.7) > 0.5 ? 0.2 : 0;
      return (
        <g>
          <StoreInterior f={f} tvGlow={1} flick={flick} />
          {/* TV static fills its screen and spills light */}
          <g transform="translate(788 900)">
            <CrtTvBox x={0} y={0} s={0.94} f={f} on={1} staticAmt={0.9} />
            {Array.from({ length: 14 }, (_, i) => (
              <rect key={i} x={-188} y={-132 + i * 20} width={316} height={3 + (i % 3) * 2} fill="#e6efea" opacity={0.18 + 0.18 * Math.sin(f * 0.7 + i)} />
            ))}
          </g>
          {/* ghostly image in static: Adam walking toward corridor */}
          <g transform={`translate(${lerp(710, 760, p)} ${lerp(890, 860, p)})`} opacity={0.26 + 0.1 * Math.sin(f * 0.55)}>
            <Art.Adam x={0} y={0} s={0.78} f={f} pose={{ ...POSE.walk(f, 18, 0.22), face: "calm", la: [8, 16], ra: [10, 18] }} />
          </g>
          <g transform={`translate(${ax} ${lerp(1520, 1500, walk)})`}>
            <ellipse cx={0} cy={14} rx={84} ry={18} fill="#000000" opacity={0.32} />
            <Art.Adam x={0} y={0} s={1.52} f={f} pose={{ ...POSE.walk(f, 18, 0.24), face: "calm", tilt: Math.sin(f * 0.08) * 3, talk: 0 }} />
          </g>
          <Art.FogBand y={1410} h={260} opacity={0.22} drift={Math.sin(f * 0.03) * 22} />
          <rect x={0} y={0} width={1080} height={1920} fill={Art.C.cold} opacity={0.03 * (0.5 + 0.5 * Math.sin(f * 0.7))} />
        </g>
      );
    },
  },
];
