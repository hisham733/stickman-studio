import React from "react";
import { POSE, clamp01, ease, easeOut, lerp, type Shot } from "../../../../ai_project/animation/remotion-ai-video/src/viral/engine";
import * as Art from "./art";
import { SHOT_SPECS } from "./timeline";

const at = (n: number): number => SHOT_SPECS[n - 1].start;

const RoadDrive: React.FC<{ readonly f: number; readonly bright?: number; readonly treeSpeed?: number }> = ({ f, bright = 1, treeSpeed = 1 }) => (
  <g>
    <rect x={-120} y={-120} width={1320} height={2140} fill="url(#ls-horizon)" />
    <Art.Stars f={f} count={18} opacity={0.22} />
    <Art.OwlMoon x={822} y={268} s={0.85} />
    <Art.CloudPuff x={260 + Math.sin(f * 0.007) * 4} y={430} s={1.35} opacity={0.7} />
    <Art.CloudPuff x={760} y={550} s={1.05} opacity={0.55} />
    {/* moving distant treeline */}
    <g>
      {Array.from({ length: 10 }, (_, i) => {
        const x = ((i * 152 + f * 1.05 * treeSpeed) % 1420) - 170;
        return <Art.Pine key={i} x={x} y={965 + (i % 2) * 20} s={0.86 + (i % 3) * 0.12} color="#0a1b1a" />;
      })}
    </g>
    <Art.FogBand y={790} h={320} opacity={0.72} drift={Math.sin(f * 0.012) * 20} />
    {/* road perspective */}
    <path d="M-140 1068 H1220 V1980 H-140 Z" fill="url(#ls-road)" />
    <path d="M-140 1068 H1220" stroke="#50646c" strokeWidth={5} opacity={0.55} />
    <path d="M540 1068 L-180 1980 M582 1068 L1270 1980" stroke="#a5b5b4" strokeWidth={6} opacity={0.28} />
    {/* moving edge lines and seams */}
    {Array.from({ length: 12 }, (_, i) => {
      const p = ((i * 0.115 + f * 0.0085 * treeSpeed) % 1);
      const y = lerp(1072, 1910, p * p);
      const spread = lerp(26, 230, p * p);
      return (
        <g key={i} opacity={0.32 + p * 0.3}>
          <rect x={540 - spread - 16 - p * 10} y={y} width={32 + p * 26} height={5 + p * 9} fill="#c7d0ca" />
          <rect x={540 + spread - 16 - p * 10} y={y} width={32 + p * 26} height={5 + p * 9} fill="#c7d0ca" />
        </g>
      );
    })}
    {/* shoulder reflectors */}
    {Array.from({ length: 8 }, (_, i) => {
      const p = ((i * 0.18 + f * 0.01) % 1);
      const y = lerp(1100, 1900, p * p);
      const x = lerp(300, -120, p);
      return (
        <g key={i} opacity={0.3 + 0.4 * Math.abs(Math.sin(f * 0.05 + i))}>
          <circle cx={x} cy={y} r={3 + p * 5} fill={Art.C.amber} />
          <circle cx={1080 - x} cy={y - 12} r={3 + p * 5} fill={Art.C.amber} />
        </g>
      );
    })}
    <Art.FogBand y={980} h={310} opacity={0.46} drift={Math.cos(f * 0.009) * 28} />
    <rect x={-120} y={-120} width={1320} height={2140} fill={Art.C.amber} opacity={0.04 * bright} />
  </g>
);

const CabinBackdrop: React.FC<{ readonly f: number; readonly speed?: number; readonly dark?: number }> = ({ f, speed = 1, dark = 0 }) => (
  <g>
    <rect x={-80} y={-80} width={1240} height={2080} fill="#040b10" />
    <clipPath id="ls-cabin-wind">
      <path d="M70 110 Q540 30 1010 110 L1052 760 Q540 700 28 760 Z" />
    </clipPath>
    <g clipPath="url(#ls-cabin-wind)">
      <rect x={0} y={0} width={1080} height={860} fill="url(#ls-horizon)" />
      <Art.OwlMoon x={810} y={236} s={0.65} />
      <g>
        {Array.from({ length: 10 }, (_, i) => {
          const x = ((i * 146 + f * 4.2 * speed) % 1440) - 180;
          return <Art.Pine key={i} x={x} y={738 + (i % 3) * 28} s={0.54 + (i % 2) * 0.14} color="#0a1b1a" />;
        })}
      </g>
      <path d="M-40 680 H1120 V900 H-40 Z" fill="#071217" />
      <path d="M540 676 L-160 840 M560 676 L1240 840" stroke="#75888c" strokeWidth={5} opacity={0.28} />
      {Array.from({ length: 6 }, (_, i) => {
        const p = ((i * 0.2 + f * 0.016 * speed) % 1);
        return <rect key={i} x={520 - p * 90} y={682 + p * 170} width={24 + p * 90} height={4 + p * 7} fill="#b8c4bf" opacity={0.32} />;
      })}
      <Art.FogBand y={520} h={240} opacity={0.44} drift={Math.sin(f * 0.02) * 20} />
    </g>
    {/* windshield frame and rearview mirror */}
    <path d="M70 110 Q540 30 1010 110 L1052 760 Q540 700 28 760 Z" fill="none" stroke="#1f323a" strokeWidth={26} />
    <path d="M70 110 Q540 30 1010 110" fill="none" stroke="#526b71" strokeWidth={5} opacity={0.55} />
    <rect x={430} y={74} width={220} height={64} rx={18} fill="#070e12" stroke="#2c4148" strokeWidth={7} />
    <rect x={442} y={84} width={196} height={40} rx={12} fill="#102127" opacity={0.7} />
    <text x={540} y={112} textAnchor="middle" fontFamily={Art.MONO} fontSize={18} fill="#83a1a5" letterSpacing={3}>2:17 AM</text>
    {/* dashboard */}
    <path d="M-80 760 Q540 688 1160 760 L1160 1980 L-80 1980 Z" fill="#081116" />
    <path d="M-80 760 Q540 688 1160 760" fill="none" stroke="#2d444b" strokeWidth={10} />
    <path d="M-80 892 Q520 822 1160 892" fill="none" stroke="#1c3037" strokeWidth={6} opacity={0.8} />
    <ellipse cx={668} cy={1306} rx={176} ry={70} fill="none" stroke="#050a0d" strokeWidth={28} />
    <ellipse cx={668} cy={1306} rx={176} ry={70} fill="none" stroke="#334a52" strokeWidth={8} opacity={0.65} />
    <path d="M590 1340 L560 1520" stroke="#263b42" strokeWidth={26} strokeLinecap="round" />
    <circle cx={330} cy={1018} r={64} fill="#071015" stroke="#3b5158" strokeWidth={8} />
    <circle cx={330} cy={1018} r={47} fill="#0c1c22" stroke="#567077" strokeWidth={3} />
    <path d="M330 1018 L366 986" stroke={Art.C.red} strokeWidth={7} strokeLinecap="round" />
    {[282, 310, 338, 366].map((x, i) => <rect key={i} x={x} y={1096} width={12} height={26} rx={3} fill="#31464d" />)}
    <rect x={778} y={1040} width={282} height={188} rx={26} fill="#071015" stroke="#2d434a" strokeWidth={7} />
    {[812, 860, 908, 956, 1004].map((x) => <circle key={x} cx={x} cy={1142} r={12} fill="#1a2b31" stroke="#50696f" strokeWidth={3} />)}
    <rect x={798} y={1180} width={236} height={24} rx={10} fill="#0f1d22" />
    <rect x={-80} y={-80} width={1240} height={2080} fill="#02060a" opacity={dark} />
  </g>
);

const PhoneAtEar: React.FC<{ readonly x: number; readonly y: number; readonly rot?: number; readonly glow?: number }> = ({ x, y, rot = 12, glow = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`}>
    <ellipse cx={0} cy={0} rx={82} ry={150} fill={Art.C.gold} opacity={0.14 * glow} filter="url(#ls-glow)" />
    <rect x={-46} y={-112} width={92} height={214} rx={22} fill="#050b0f" stroke="#6b7f85" strokeWidth={7} />
    <rect x={-32} y={-92} width={64} height={162} rx={12} fill="#12313b" opacity={0.8} />
    <circle cx={0} cy={88} r={5} fill="#8d9da0" />
  </g>
);

export const scene1Shots = (): Shot[] => [
  // 1 — 2:17 AM forest road
  {
    at: at(1), bg: "#03090e", pat: "none",
    cam: { z0: 1.08, z1: 1.015, px0: 30, px1: -10, py0: 14, py1: -8, shake: 1.2 },
    view: (t, f) => {
      const p = easeOut(clamp01(t / 104));
      const cx = lerp(300, 590, p);
      const cy = lerp(1376, 1316, p);
      return (
        <g>
          <RoadDrive f={f} bright={0.8} />
          {/* foreground pines for depth */}
          <Art.Pine x={-34} y={1920} s={1.85} color="#04100e" />
          <Art.Pine x={1120} y={1910} s={1.7} color="#04100e" />
          <Art.Car x={cx} y={cy} s={0.92} rot={-1} lights={1} brake={0} f={f} />
          <Art.FogBand y={1280} h={300} opacity={0.32} drift={-Math.sin(f * 0.015) * 26} />
          <rect x={0} y={0} width={1080} height={520} fill="#02060a" opacity={0.2} />
        </g>
      );
    },
  },
  // 2 — Inside the car, phone wakes
  {
    at: at(2), bg: "#03090e", pat: "none",
    cam: { z0: 1.0, z1: 1.075, px0: 0, px1: -18, py0: 0, py1: 10, shake: 1.4 },
    view: (t, f) => {
      const wake = easeOut(clamp01((t - 18) / 22));
      const vib = wake > 0 ? Math.sin(f * 2.1) * (Math.sin(f * 0.32) > 0.1 ? 3.5 : 0) : 0;
      const p = clamp01(t / 120);
      return (
        <g>
          <CabinBackdrop f={f} speed={1.1} />
          <Art.Adam x={418} y={1606} s={1.72} f={f} pose={{ ...POSE.sit, face: "calm", lean: 4, la: [66, 14], ra: [58, 22], talk: 0 }} />
          {/* jacket shoulder highlight */}
          <path d="M488 1244 Q550 1272 562 1360" stroke="#798b8a" strokeWidth={5} fill="none" opacity={0.3} />
          <g transform={`translate(${826 + vib} ${1290}) rotate(8)`}>
            <Art.PhoneDevice x={0} y={0} s={0.46} state="incoming" f={f} glow={wake} />
          </g>
          <ellipse cx={826} cy={1300} rx={108} ry={170} fill={Art.C.amber} opacity={0.11 * wake} filter="url(#ls-glow)" />
          <text x={826} y={1528} textAnchor="middle" fontFamily={Art.MONO} fontSize={19} fill={Art.C.gold} opacity={wake} letterSpacing={3}>INCOMING CALL</text>
          <rect x={0} y={0} width={1080} height={1920} fill="#02070b" opacity={0.1 + 0.1 * p} />
        </g>
      );
    },
  },
  // 3 — Unknown caller close-up
  {
    at: at(3), bg: "#040a0e", pat: "none",
    cam: { z0: 1.03, z1: 1.14, px0: 8, px1: -8, py0: 0, py1: -6, shake: 1.0 },
    view: (t, f) => {
      const tap = clamp01((t - 46) / 12);
      const pulse = 0.55 + 0.45 * Math.abs(Math.sin(f * 0.24));
      return (
        <g>
          <rect x={-100} y={-80} width={1280} height={2080} fill="#050d12" />
          {Array.from({ length: 20 }, (_, i) => (
            <line key={i} x1={-80 + i * 68} y1={-80} x2={-140 + i * 72} y2={2000} stroke="#1a3038" strokeWidth={4} opacity={0.28} />
          ))}
          <ellipse cx={540} cy={900} rx={560} ry={700} fill={Art.C.amber} opacity={0.07 * pulse} filter="url(#ls-glow)" />
          <Art.PhoneDevice x={540} y={930} s={1.58} state="incoming" f={f} glow={1} />
          {/* thumb */}
          <g transform={`translate(${lerp(662, 592, ease(tap))} ${lerp(1460, 1136, ease(tap))}) rotate(${lerp(-26, -12, tap)})`} opacity={0.94}>
            <path d="M0 0 Q28 -66 76 -48 Q108 -30 82 36 L32 164 Q-12 214 -62 184 L-42 90 Z" fill="#2a3538" stroke="#03080a" strokeWidth={8} />
            <path d="M54 -24 Q92 -18 102 24" stroke="#020608" strokeWidth={7} fill="none" opacity={0.45} />
          </g>
          {tap > 0.7 ? (
            <g opacity={(tap - 0.7) / 0.3}>
              <circle cx={560} cy={1110} r={96} fill="none" stroke={Art.C.gold} strokeWidth={5} opacity={0.6} />
              <circle cx={560} cy={1110} r={130} fill="none" stroke={Art.C.gold} strokeWidth={3} opacity={0.3} />
            </g>
          ) : null}
          <rect x={0} y={0} width={1080} height={1920} fill="url(#ls-vignette)" />
        </g>
      );
    },
  },
  // 4 — "Do not stop the car" close-up
  {
    at: at(4), bg: "#040a0e", pat: "none",
    cam: { z0: 1.05, z1: 1.16, px0: -12, px1: 8, py0: 4, py1: -10, shake: 1.8 },
    view: (t, f) => {
      const talkP = t > 4 && t < 86 ? Art.talk(f, true) : 0;
      const wave = clamp01((t - 8) / 22) * clamp01((96 - t) / 14);
      const jitter = Math.sin(f * 0.37) * 2;
      return (
        <g>
          <CabinBackdrop f={f} speed={1.15} dark={0.36} />
          <g transform={`translate(${jitter} 0)`}>
            <Art.Adam x={430} y={1740} s={2.25} f={f} pose={{
              face: t > 78 ? "shock" : "calm", lean: 4, tilt: 2 + Math.sin(f * 0.06) * 1.5,
              la: [20, 34], ra: [128, 146], ll: [42, 12], rl: [30, 24], talk: talkP,
            }} />
            <PhoneAtEar x={594} y={1050} rot={13} glow={1} />
            <path d="M520 1300 Q548 1392 620 1454" stroke="#2d3e42" strokeWidth={28} fill="none" strokeLinecap="round" />
            <path d="M586 1030 Q620 1032 634 1082" stroke="#d0ad8b" strokeWidth={22} fill="none" strokeLinecap="round" />
          </g>
          {/* voice waveform seeping from earpiece */}
          <g transform="translate(702 1018)" opacity={0.6 * wave}>
            {Array.from({ length: 6 }, (_, i) => {
              const h = 18 + 46 * Math.abs(Math.sin(f * 0.35 + i * 1.1));
              return <rect key={i} x={i * 18} y={-h / 2} width={8} height={h} rx={4} fill={Art.C.gold} opacity={0.7 - i * 0.08} />;
            })}
          </g>
          <rect x={0} y={0} width={1080} height={1920} fill={Art.C.amber} opacity={0.04} />
        </g>
      );
    },
  },
  // 5 — "Who is this?"
  {
    at: at(5), bg: "#03090e", pat: "none",
    cam: { z0: 1.02, z1: 1.09, px0: 10, px1: -14, py0: -4, py1: 6, shake: 2.0 },
    view: (t, f) => {
      const talkP = t > 2 && t < 20 ? Art.talk(f, true) : 0;
      const listen = clamp01((t - 28) / 24);
      return (
        <g>
          <CabinBackdrop f={f} speed={1.05} dark={0.22} />
          <Art.Adam x={420} y={1660} s={1.92} f={f} pose={{
            face: listen > 0.4 ? "shock" : "calm", lean: 5, tilt: 1 + listen * 5,
            la: [36, 28], ra: [96 + listen * 14, 126 + listen * 12], ll: [40, 10], rl: [32, 22], talk: talkP,
          }} />
          <PhoneAtEar x={588} y={1070} rot={11} glow={0.8 + 0.2 * listen} />
          <ellipse cx={588} cy={1070} rx={130} ry={220} fill={Art.C.gold} opacity={0.08 + 0.08 * listen} filter="url(#ls-glow)" />
          {/* knuckles tightening on wheel */}
          <g transform="translate(670 1208)">
            <ellipse cx={0} cy={0} rx={54} ry={28} fill="#d0ad8b" stroke="#050b0e" strokeWidth={7} />
            <path d="M-24 -8 Q0 10 24 -6 M-26 8 Q0 24 26 8" stroke="#7d624d" strokeWidth={4} fill="none" />
          </g>
          <rect x={0} y={0} width={1080} height={1920} fill="#02060a" opacity={0.14} />
        </g>
      );
    },
  },
  // 6 — Call ended, silhouette ahead
  {
    at: at(6), bg: "#040b10", pat: "none",
    cam: { z0: 1.02, z1: 1.12, px0: -10, px1: 20, py0: 8, py1: -4, shake: 1.4 },
    view: (t, f) => {
      const lower = easeOut(clamp01((t - 22) / 60));
      const figure = easeOut(clamp01((t - 54) / 44));
      return (
        <g>
          <CabinBackdrop f={f} speed={0.7} dark={0.38} />
          {/* silhouette beyond windshield */}
          <g opacity={0.86 * figure} transform={`translate(${lerp(560, 566, figure)} ${lerp(650, 640, figure)})`}>
            <Art.Adam x={0} y={0} s={1.1} f={f} look={Art.LOOK_STRANGER} pose={{ face: "calm", lean: 0, la: [4, 14], ra: [-4, 14] }} />
            <ellipse cx={0} cy={-210} rx={120} ry={170} fill={Art.C.fog} opacity={0.08} filter="url(#ls-glow)" />
          </g>
          <g transform={`translate(${lerp(720, 860, lower)} ${lerp(1220, 1490, lower)}) rotate(${lerp(-8, 24, lower)})`}>
            <Art.PhoneDevice x={0} y={0} s={0.72} state="ended" f={f} />
          </g>
          <Art.Adam x={356} y={1660} s={1.76} f={f} pose={{
            face: "shock", lean: 3, tilt: 3, la: [34, 40], ra: [lerp(126, 56, lower), lerp(142, 74, lower)], ll: [40, 10], rl: [32, 22],
          }} />
          <rect x={0} y={0} width={1080} height={1920} fill="#03090d" opacity={0.12} />
        </g>
      );
    },
  },
  // 7 — The man in the road
  {
    at: at(7), bg: "#03090e", pat: "none",
    cam: { z0: 1.02, z1: 1.17, px0: 8, px1: -2, py0: 0, py1: -18, shake: 1.1 },
    view: (t, f) => {
      const reveal = easeOut(clamp01((t - 4) / 62));
      const sway = Math.sin(f * 0.025) * 3;
      return (
        <g>
          <RoadDrive f={f} bright={1.2} treeSpeed={0.35} />
          {/* car hood */}
          <path d="M-80 1510 Q540 1440 1160 1510 V1980 H-80 Z" fill="#060d11" />
          <path d="M-80 1510 Q540 1440 1160 1510" stroke="#3c5157" strokeWidth={8} fill="none" opacity={0.7} />
          {/* twin headlight cones */}
          <Art.HeadlightBeam x={300} y={1530} len={1180} spread={360} rot={-89} opacity={0.5 * reveal} />
          <Art.HeadlightBeam x={772} y={1530} len={1180} spread={360} rot={-91} opacity={0.5 * reveal} />
          <ellipse cx={540} cy={1090} rx={340} ry={420} fill={Art.C.gold} opacity={0.09 * reveal} filter="url(#ls-glow)" />
          {/* figure */}
          <g transform={`translate(${540 + sway} ${lerp(1150, 1108, reveal)})`} opacity={reveal}>
            <ellipse cx={0} cy={30} rx={96} ry={22} fill="#000000" opacity={0.35} />
            <Art.Adam x={0} y={0} s={1.68} f={f} look={Art.LOOK_STRANGER} pose={{ face: "calm", lean: 0, tilt: -2, la: [3, 12], ra: [-3, 12], ll: [2, 0], rl: [-2, 0] }} />
            <ellipse cx={0} cy={-280} rx={70} ry={90} fill="#d9e2d8" opacity={0.06} filter="url(#ls-glow)" />
          </g>
          <Art.FogBand y={1230} h={320} opacity={0.46} drift={Math.sin(f * 0.02) * 26} />
          <Art.Rain f={f} opacity={0.2} count={22} />
          <rect x={0} y={0} width={1080} height={1920} fill="#02070b" opacity={0.08} />
        </g>
      );
    },
  },
  // 8 — Too late to stop
  {
    at: at(8), bg: "#04090c", pat: "none",
    cam: { z0: 1.08, z1: 1.28, px0: 10, px1: -26, py0: 0, py1: 24, shake: 5.2 },
    view: (t, f) => {
      const brake = easeOut(clamp01((t - 34) / 34));
      const flash = 0.55 + 0.45 * Math.abs(Math.sin(f * 0.5));
      return (
        <g>
          <rect x={-140} y={-120} width={1360} height={2160} fill="url(#ls-horizon)" />
          <Art.Stars f={f} count={14} opacity={0.2} />
          <Art.ForestLayer f={f} y={920} scale={1.2} color="#081916" count={9} opacity={0.9} />
          <path d="M-140 1150 H1220 V1980 H-140 Z" fill="#050c10" />
          <ellipse cx={540} cy={1160} rx={520} ry={360} fill={Art.C.red} opacity={0.12 * brake} filter="url(#ls-glow)" />
          <g transform={`translate(${540 + Math.sin(f * 0.13) * 2} ${lerp(1160, 1140, brake)})`}>
            <Art.Adam x={0} y={0} s={1.78} f={f} look={Art.LOOK_STRANGER} pose={{ face: "calm", lean: 0, la: [2, 10], ra: [-2, 10] }} />
          </g>
          {/* close foreground Adam */}
          <g transform={`translate(${lerp(460, 380, brake)} ${lerp(1780, 1740, brake)})`}>
            <Art.Adam x={0} y={0} s={2.72} f={f} pose={{
              face: "panic", lean: 2, tilt: 3 + Math.sin(f * 0.7) * 1.2, la: [36, 40], ra: [52, 48], talk: 0.25 * flash,
            }} />
          </g>
          {/* brake light bars and speed streaks */}
          <g opacity={brake}>
            <rect x={0} y={1680} width={1080} height={240} fill="url(#ls-scan)" opacity={0.5} />
            {Array.from({ length: 12 }, (_, i) => (
              <line key={i} x1={i * 96} y1={1920} x2={i * 96 + 44} y2={1340} stroke={Art.C.red} strokeWidth={3} opacity={0.2 + 0.16 * Math.sin(f * 0.5 + i)} />
            ))}
          </g>
          <rect x={0} y={0} width={1080} height={1920} fill={Art.C.red} opacity={0.035 * flash} />
        </g>
      );
    },
  },
];
