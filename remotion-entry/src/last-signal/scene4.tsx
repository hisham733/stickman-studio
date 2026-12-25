import React from "react";
import { POSE, clamp01, ease, easeOut, lerp, type Shot } from "../../../../ai_project/animation/remotion-ai-video/src/viral/engine";
import * as Art from "./art";
import { SHOT_SPECS } from "./timeline";

const at = (n: number): number => SHOT_SPECS[n - 1].start;

const Corridor: React.FC<{ readonly f: number; readonly doorOpen?: number; readonly glow?: number }> = ({ f, doorOpen = 0, glow = 0 }) => (
  <g>
    <rect x={-100} y={-80} width={1280} height={2080} fill="#061116" />
    <path d="M-100 1460 H1180 V1980 H-100 Z" fill="#0b181c" />
    <path d="M-100 1460 H1180" stroke="#2c4247" strokeWidth={7} />
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <path key={i} d={`M-100 ${1510 + i * 82} H1180`} stroke="#172a2f" strokeWidth={3} opacity={0.6} />
    ))}
    <path d="M-40 200 H1120 V1200 H-40 Z" fill="#0d2025" />
    {Array.from({ length: 14 }, (_, i) => (
      <rect key={i} x={-40 + i * 90} y={230} width={48} height={1120} fill="#10262c" opacity={0.5} />
    ))}
    {/* left corridor door */}
    <g transform="translate(250 500)">
      <rect x={-132} y={-20} width={264} height={740} fill="#172c31" stroke="#03090b" strokeWidth={10} />
      <rect x={-108} y={12} width={216} height={676} fill="#263b3e" stroke="#071012" strokeWidth={7} />
      <rect x={-78} y={60} width={156} height={148} fill="#0f2226" stroke="#53696b" strokeWidth={4} />
      <circle cx={82} cy={370} r={16} fill="#a58a63" stroke="#050c0e" strokeWidth={5} />
    </g>
    {/* SECURITY door, ajar and glowing */}
    <g transform="translate(720 430)">
      <rect x={-172} y={-42} width={344} height={840} fill="#182d31" stroke="#03090b" strokeWidth={12} />
      <g transform={`translate(${150 - doorOpen * 64} 0) rotate(${-doorOpen * 12} 150 0)`}>
        <rect x={-156} y={-14} width={310} height={784} fill="#273c3e" stroke="#050c0e" strokeWidth={9} />
        <rect x={-112} y={60} width={222} height={174} fill="#c9d9d5" opacity={0.08 + 0.16 * glow} />
        <text x={0} y={74} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={36} fill="#b9c7c5" letterSpacing={4}>SECURITY</text>
        <circle cx={104} cy={390} r={17} fill="#b19872" stroke="#050c0e" strokeWidth={6} />
      </g>
      <rect x={-172} y={-42} width={40} height={840} fill="#0b171b" />
      {doorOpen > 0.08 ? (
        <g opacity={doorOpen}>
          <path d={`M-74 0 L${-74 - glow * 330} 140 L${-74 - glow * 330} 1080 L-74 798 Z`} fill={Art.C.cold} opacity={0.16} />
          <rect x={-120} y={0} width={244} height={798} fill="#7ba4ad" opacity={0.08 + 0.1 * glow} />
          <ellipse cx={0} cy={420} rx={190} ry={360} fill={Art.C.cold} opacity={0.16 * glow} filter="url(#ls-glow)" />
        </g>
      ) : null}
    </g>
    {/* dying fluorescent tube */}
    <g opacity={0.35 + 0.35 * Math.abs(Math.sin(f * 0.09) * Math.sin(f * 0.031))}>
      <rect x={300} y={162} width={470} height={22} rx={8} fill="#cee0db" />
      <ellipse cx={535} cy={174} rx={310} ry={72} fill={Art.C.cold} opacity={0.11} filter="url(#ls-glow)" />
    </g>
    <Art.FogBand y={1300} h={280} opacity={0.22} drift={Math.sin(f * 0.02) * 20} />
    <Art.Ash f={f} opacity={0.25} count={26} />
  </g>
);

const MiniFeed: React.FC<{ readonly kind: number; readonly f: number }> = ({ kind, f }) => {
  if (kind === 0) {
    return (
      <g>
        <rect x={0} y={0} width={540} height={900} fill="#0b2429" />
        {Array.from({ length: 26 }, (_, i) => (
          <rect key={i} x={0} y={(i * 37 + f * (4 + (i % 4))) % 900} width={540} height={3} fill="#c8dad8" opacity={0.15} />
        ))}
        <text x={270} y={470} textAnchor="middle" fontFamily={Art.MONO} fontSize={44} fill="#84a4a7" letterSpacing={6}>NO SIGNAL</text>
      </g>
    );
  }
  if (kind === 1) {
    return (
      <g>
        <rect x={0} y={0} width={540} height={900} fill="#0d2529" />
        <rect x={0} y={0} width={540} height={560} fill="#16393c" />
        <rect x={65} y={120} width={180} height={420} fill="#0a181c" stroke="#496467" strokeWidth={6} />
        <rect x={312} y={90} width={172} height={460} fill="#0a181c" stroke="#496467" strokeWidth={6} />
        <rect x={224} y={352} width={106} height={300} fill="#08181c" stroke="#5f7d7e" strokeWidth={6} />
        <path d="M0 560 H540 V900 H0 Z" fill="#071418" />
        <Art.Adam x={274} y={740} s={0.95} f={f} pose={{ ...POSE.walk(f, 18, 0.25), face: "calm", talk: 0 }} />
        <text x={18} y={36} fontFamily={Art.MONO} fontSize={24} fill="#b9cfcc" letterSpacing={3}>CAM 02 · HALL</text>
        <circle cx={476} cy={28} r={9} fill={Art.C.red} />
      </g>
    );
  }
  if (kind === 2) {
    return (
      <g>
        <rect x={0} y={0} width={540} height={900} fill="#0a1d23" />
        {[0, 1, 2].map((i) => <rect key={i} x={90 + i * 130} y={80} width={90} height={560} fill="#173b40" opacity={0.45} />)}
        <rect x={0} y={640} width={540} height={260} fill="#071418" />
        <Art.Adam x={280} y={820} s={1.18} f={f} pose={{ ...POSE.walk(f + 20, 18, 0.22), face: "calm", talk: 0 }} />
        <Art.Adam x={168} y={806} s={1.10} f={f} look={Art.LOOK_STRANGER} pose={{ face: "calm", lean: 0, la: [3, 10], ra: [-3, 10] }} />
        <text x={18} y={36} fontFamily={Art.MONO} fontSize={23} fill="#b9cfcc" letterSpacing={3}>CAM 03 · INTERIOR</text>
      </g>
    );
  }
  return (
    <g>
      <rect x={0} y={0} width={540} height={900} fill="#102a2e" />
      <rect x={60} y={0} width={420} height={650} fill="#1b3f42" opacity={0.5} />
      <Art.Adam x={270} y={866} s={2.38} f={f} pose={{ face: "happy", lean: 0, tilt: 4, la: [12, 22], ra: [14, 20], talk: 0 }} />
      <rect x={0} y={0} width={540} height={900} fill={Art.C.fog} opacity={0.08} />
      <text x={18} y={36} fontFamily={Art.MONO} fontSize={22} fill="#c7d8d4" letterSpacing={3}>CAM 03 · 02:17</text>
    </g>
  );
};

const MonitorWall: React.FC<{ readonly f: number; readonly power?: (i: number) => number; readonly full?: boolean }> = ({ f, power = () => 1 }) => {
  const positions = [
    [28, 310], [278, 286], [528, 302], [778, 282],
    [40, 760], [290, 744], [540, 756], [790, 738],
  ];
  return (
    <g>
      <rect x={-100} y={-80} width={1280} height={2080} fill="#061014" />
      {/* wall panels and cables */}
      {Array.from({ length: 9 }, (_, i) => (
        <rect key={i} x={-100 + i * 150} y={-40} width={70} height={1120} fill="#0a1a1f" opacity={0.7} />
      ))}
      <path d="M-80 190 H1180" stroke="#2b4045" strokeWidth={14} />
      <rect x={-100} y={1180} width={1280} height={74} fill="#14252a" stroke="#050c0e" strokeWidth={7} />
      <path d="M-100 1254 H1180 V1980 H-100 Z" fill="#081216" />
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} d={`M${80 + i * 124} 1110 Q${100 + i * 122} 1160 ${84 + i * 122} 1210`} stroke="#24393d" strokeWidth={4} fill="none" opacity={0.65} />
      ))}
      {positions.map(([x, y], i) => {
        const p = power(i);
        return (
          <g key={i} opacity={0.25 + 0.75 * p}>
            <Art.VideoScreen x={x} y={y} w={242} h={390} label={["CAM 01", "CAM 02", "CAM 03", "REC", "CAM 04", "CAM 05", "CAM 03", "LOG"][i]} rec={i === 2 ? p : 0} f={f} glitch={p > 0.3 && i === 2 ? (Math.sin(f * 0.8) > 0.72 ? 0.8 : 0.12) : 0} bezel="#203136" tint={i === 2 ? "#8fc0c8" : "#7a9ca4"}>
              <MiniFeed kind={i} f={f + i * 13} />
            </Art.VideoScreen>
          </g>
        );
      })}
      {/* dead reflections and red standby dots */}
      {positions.map(([x, y], i) => (
        <circle key={`d${i}`} cx={x + 12} cy={y + 446} r={5} fill={power(i) > 0.2 ? Art.C.red : "#3a2020"} opacity={0.8} />
      ))}
      <ellipse cx={540} cy={820} rx={560} ry={430} fill={Art.C.cold} opacity={0.07} filter="url(#ls-glow)" />
    </g>
  );
};

const CctvFull: React.FC<{ readonly f: number; readonly t: number; readonly mode: "walk" | "behind" | "smile" }> = ({ f, t, mode }) => {
  const glitch = mode === "smile" ? 0.25 + 0.35 * clamp01(t / 80) : mode === "behind" ? 0.18 + 0.3 * clamp01(t / 60) : 0.1;
  const rewind = mode === "behind" ? clamp01((t - 12) / 44) : 1;
  return (
    <g>
      <rect x={0} y={0} width={1080} height={1920} fill="#03090b" />
      <rect x={58} y={170} width={964} height={1430} rx={34} fill="#23363a" stroke="#04090b" strokeWidth={16} />
      <clipPath id="ls-cctv-clip"><rect x={86} y={198} width={908} height={1374} rx={20} /></clipPath>
      <g clipPath="url(#ls-cctv-clip)">
        <rect x={86} y={198} width={908} height={1374} fill="#0a2127" />
        {mode === "smile" ? (
          <g>
            <rect x={86} y={198} width={908} height={1374} fill="#0d2b2e" />
            {Array.from({ length: 6 }, (_, i) => <rect key={i} x={120 + i * 154} y={240} width={64} height={800} fill="#173d3f" opacity={0.4} />)}
            <rect x={86} y={1080} width={908} height={492} fill="#071418" />
            <ellipse cx={540} cy={1020} rx={400} ry={630} fill="#33575d" opacity={0.28} filter="url(#ls-glow)" />
            <g transform={`translate(${540} ${1840}) rotate(${lerp(-8, 0, clamp01(t / 76))})`}>
              <Art.Adam x={0} y={0} s={3.72} f={f} pose={{
                face: t > 46 ? "happy" : t > 20 ? "smirk" : "calm", lean: lerp(-8, 0, clamp01(t / 76)), tilt: lerp(-12, 2, clamp01(t / 76)),
                la: [12, 26], ra: [16, 22], talk: 0,
              }} />
            </g>
            <rect x={86} y={198} width={908} height={1374} fill="#8fa3a3" opacity={0.08 + 0.12 * clamp01(t / 80)} />
          </g>
        ) : (
          <g>
            <rect x={86} y={198} width={908} height={1374} fill="#0b2428" />
            {/* gas station interior from ceiling camera */}
            <rect x={86} y={198} width={908} height={250} fill="#102f34" />
            {[0, 1, 2].map((i) => (
              <g key={i}>
                <rect x={190 + i * 258} y={256} width={188} height={18} rx={6} fill="#b9d3ce" opacity={0.45 + 0.25 * Math.abs(Math.sin(f * 0.12 + i))} />
                <ellipse cx={284 + i * 258} cy={270} rx={150} ry={80} fill="#c2dbd5" opacity={0.08} filter="url(#ls-glow)" />
              </g>
            ))}
            <rect x={86} y={1110} width={908} height={462} fill="#071418" />
            <path d="M86 1110 H994" stroke="#3d5e62" strokeWidth={8} />
            <path d="M86 1300 H994 M86 1510 H994" stroke="#1a3034" strokeWidth={4} opacity={0.65} />
            {/* shelves */}
            <rect x={102} y={540} width={218} height={590} fill="#0e2226" stroke="#3d5b5e" strokeWidth={7} />
            {[0, 1, 2, 3].map((r) => <rect key={r} x={112} y={640 + r * 112} width={198} height={88} fill="#17373a" opacity={0.5} />)}
            <rect x={762} y={520} width={232} height={610} fill="#0e2226" stroke="#3d5b5e" strokeWidth={7} />
            {[0, 1, 2, 3].map((r) => <rect key={r} x={774} y={620 + r * 116} width={208} height={92} fill="#17373a" opacity={0.5} />)}
            {/* doorway in back */}
            <rect x={432} y={470} width={236} height={646} fill="#071519" stroke="#486a6c" strokeWidth={7} />
            <rect x={462} y={520} width={176} height={520} fill="#081c20" />
            {/* recorded Adam */}
            <g transform={`translate(${mode === "behind" ? 572 : lerp(800, 480, ease(clamp01(t / 100)))} ${1470})`}>
              <ellipse cx={0} cy={14} rx={96} ry={20} fill="#000000" opacity={0.35} />
              <Art.Adam x={0} y={0} s={1.72} f={f} pose={mode === "behind" ? { face: "calm", lean: 2, la: [6, 18], ra: [-4, 18], talk: 0 } : { ...POSE.walk(f, 18, 0.24), face: "calm", talk: 0 }} />
            </g>
            {mode === "behind" ? (
              <g transform={`translate(${lerp(438, 392, rewind)} ${1460})`} opacity={rewind}>
                <ellipse cx={0} cy={14} rx={98} ry={20} fill="#000000" opacity={0.4} />
                <Art.Adam x={0} y={0} s={1.76} f={0} look={Art.LOOK_STRANGER} pose={{ face: "calm", lean: 0, tilt: 1, la: [2, 10], ra: [-2, 10], ll: [1, 0], rl: [-1, 0] }} />
                <path d="M-110 -360 Q0 -430 110 -360" stroke="#bfd5d3" strokeWidth={4} fill="none" opacity={0.25} />
              </g>
            ) : null}
            <rect x={86} y={198} width={908} height={1374} fill="#5b888f" opacity={0.11} />
          </g>
        )}
        {/* CCTV overlays */}
        <text x={124} y={254} fontFamily={Art.MONO} fontSize={30} fill={Art.C.bone} letterSpacing={4}>CAM 03 · INTERIOR</text>
        <text x={124} y={300} fontFamily={Art.MONO} fontSize={24} fill="#a7c0bf" letterSpacing={3}>OCT 25 1998 · 02:17 AM</text>
        <g transform="translate(912 244)">
          <circle cx={0} cy={0} r={11} fill={Art.C.red} opacity={0.55 + 0.45 * Math.abs(Math.sin(f * 0.18))} />
          <text x={-26} y={9} textAnchor="end" fontFamily={Art.MONO} fontSize={28} fill={Art.C.bone} letterSpacing={3}>REC</text>
        </g>
        {/* glitch bars */}
        {Array.from({ length: 12 }, (_, i) => (
          <rect key={i} x={86 + ((i * 97 + f * 31) % 300) - 80} y={260 + ((i * 127 + f * 13) % 1240)} width={320 + (i % 4) * 120} height={4 + (i % 3) * 8} fill={i % 3 ? "#d7e6e2" : "#75b0b9"} opacity={glitch * (0.16 + 0.16 * Math.sin(f * 0.8 + i))} />
        ))}
        <rect x={86} y={198} width={908} height={1374} fill="url(#ls-scan)" opacity={0.62} />
        <rect x={86} y={198} width={908} height={1374} fill="url(#ls-vignette)" opacity={0.5} />
      </g>
      <rect x={62} y={174} width={956} height={1422} rx={30} fill="none" stroke="#617a7c" strokeWidth={5} opacity={0.5} />
      <rect x={80} y={1640} width={920} height={110} rx={18} fill="#15272b" stroke="#040a0c" strokeWidth={8} />
      <text x={122} y={1708} fontFamily={Art.MONO} fontSize={26} fill="#a8bcba" letterSpacing={4}>TECHWOOD DVR-4</text>
      {[0, 1, 2, 3].map((i) => <circle key={i} cx={788 + i * 42} cy={1696} r={10} fill={i === 1 ? "#b0c4bf" : "#33484a"} />)}
      <rect x={0} y={0} width={1080} height={1920} fill="#02070a" opacity={0.1} />
    </g>
  );
};

export const scene4Shots = (): Shot[] => [
  // 25 — Security room door
  {
    at: at(25), bg: "#03090d", pat: "none",
    cam: { z0: 1.02, z1: 1.14, px0: 14, px1: -10, py0: 4, py1: -6, shake: 1.4 },
    view: (t, f) => {
      const open = easeOut(clamp01((t - 8) / 48));
      const walk = easeOut(clamp01(t / 86));
      return (
        <g>
          <Corridor f={f} doorOpen={open} glow={0.6 + 0.4 * Math.abs(Math.sin(f * 0.15))} />
          <g transform={`translate(${lerp(330, 540, walk)} ${lerp(1540, 1496, walk)})`}>
            <ellipse cx={0} cy={14} rx={84} ry={18} fill="#000000" opacity={0.34} />
            <Art.Adam x={0} y={0} s={1.58} f={f} pose={{ ...POSE.walk(t + 8, 18, 0.24), face: "calm", tilt: 2, ra: [90 + open * 24, 18], la: [18, 30], talk: 0 }} />
          </g>
          {/* CRT spill on corridor floor */}
          <path d={`M840 1420 L1120 1520 L1080 1920 L700 1920 Z`} fill={Art.C.cold} opacity={0.1 * open} />
          {open > 0.4 ? (
            <g transform="translate(716 728)" opacity={open}>
              <rect x={-110} y={-56} width={220} height={112} rx={8} fill="#061116" stroke={Art.C.cold} strokeWidth={5} />
              <text x={0} y={12} textAnchor="middle" fontFamily={Art.MONO} fontSize={27} fill="#b8cdca" letterSpacing={3}>MONITOR ROOM</text>
            </g>
          ) : null}
          <Art.Ash f={f} opacity={0.26} count={28} />
        </g>
      );
    },
  },
  // 26 — Wall of monitors
  {
    at: at(26), bg: "#050c10", pat: "none",
    cam: { z0: 1.05, z1: 1.02, px0: 74, px1: -52, py0: 22, py1: -14, shake: 1.3 },
    view: (t, f) => {
      const alive = (i: number) => 0.75 + 0.25 * Math.abs(Math.sin(f * 0.09 + i * 1.3));
      return (
        <g>
          <MonitorWall f={f} power={alive} />
          {/* operator silhouette bottom-left */}
          <g transform="translate(266 1820)">
            <Art.Adam x={0} y={0} s={2.3} f={f} pose={{ face: "calm", lean: 4, tilt: 2, la: [12, 22], ra: [18, 26], talk: 0 }} />
          </g>
          <ellipse cx={540} cy={760} rx={580} ry={520} fill={Art.C.cold} opacity={0.09} filter="url(#ls-glow)" />
          <Art.Ash f={f} opacity={0.28} count={24} />
        </g>
      );
    },
  },
  // 27 — Camera three: Adam enters
  {
    at: at(27), bg: "#020708", pat: "none",
    cam: { z0: 1.06, z1: 1.14, px0: 18, px1: -12, py0: 0, py1: -8, shake: 1.2 },
    view: (t, f) => <CctvFull f={f} t={t} mode="walk" />,
  },
  // 28 — Someone behind him
  {
    at: at(28), bg: "#020708", pat: "none",
    cam: { z0: 1.08, z1: 1.2, px0: -16, px1: 10, py0: 0, py1: -8, shake: 2.6 },
    view: (t, f) => <CctvFull f={f} t={t} mode="behind" />,
  },
  // 29 — The smile
  {
    at: at(29), bg: "#020708", pat: "none",
    cam: { z0: 1.02, z1: 1.19, px0: 0, px1: 2, py0: 0, py1: -16, shake: 2.1 },
    view: (t, f) => <CctvFull f={f} t={t} mode="smile" />,
  },
  // 30 — Blackout
  {
    at: at(30), bg: "#020608", pat: "none",
    cam: { z0: 1.18, z1: 1.03, px0: -20, px1: 8, py0: -12, py1: 12, shake: 2.4 },
    view: (t, f) => {
      const power = (i: number) => {
        const row = Math.floor(i / 4);
        const offAt = 8 + row * 22 + (i % 4) * 5;
        const alive = 1 - clamp01((t - offAt) / 8);
        const flick = alive > 0.05 ? (Math.sin(f * 1.15 + i * 2) > -0.5 ? 1 : 0.2) : 0;
        return alive * flick;
      };
      const dark = clamp01((t - 44) / 40);
      return (
        <g>
          <MonitorWall f={f} power={power} />
          <g transform="translate(496 1800)">
            <Art.Adam x={0} y={0} s={2.15} f={f} pose={{ face: "shock", lean: 2, tilt: 4, la: [18, 30], ra: [24, 38], talk: 0 }} />
          </g>
          {/* outage noise and darkening */}
          <rect x={0} y={0} width={1080} height={1920} fill="#010406" opacity={0.25 + 0.62 * dark} />
          {t > 8 && t < 66 ? (
            <g opacity={0.25 + 0.2 * Math.abs(Math.sin(f * 0.8))}>
              {Array.from({ length: 7 }, (_, i) => (
                <rect key={i} x={(i * 187 + f * 39) % 1080} y={220 + i * 180} width={360} height={5} fill="#c9dbd8" />
              ))}
            </g>
          ) : null}
          <Art.Ash f={f} opacity={0.22} count={24} />
        </g>
      );
    },
  },
  // 31 — Dead air / reflection
  {
    at: at(31), bg: "#020608", pat: "none",
    cam: { z0: 1.06, z1: 1.14, px0: -12, px1: 8, py0: 2, py1: -4, shake: 1.1 },
    view: (t, f) => {
      const ghost = 0.12 + 0.11 * Math.abs(Math.sin(f * 0.07)) * clamp01((t - 8) / 20);
      return (
        <g>
          <rect x={-80} y={-80} width={1240} height={2080} fill="#020608" />
          <rect x={54} y={180} width={972} height={1440} rx={34} fill="#101c20" stroke="#04090b" strokeWidth={18} />
          <rect x={88} y={214} width={904} height={1372} rx={22} fill="#041014" stroke="#2b4044" strokeWidth={7} />
          <clipPath id="ls-glass-clip"><rect x={98} y={224} width={884} height={1352} rx={18} /></clipPath>
          <g clipPath="url(#ls-glass-clip)">
            {/* dark glass reflection */}
            <rect x={98} y={224} width={884} height={1352} fill="#07171b" />
            <ellipse cx={540} cy={1030} rx={430} ry={600} fill="#4e7880" opacity={0.12} filter="url(#ls-glow)" />
            {/* Adam's reflection, facing screen */}
            <g transform="translate(508 1790)" opacity={0.58}>
              <Art.Adam x={0} y={0} s={3.05} f={f} pose={{ face: "shock", lean: 2, tilt: 2 + Math.sin(f * 0.06) * 1.5, la: [20, 32], ra: [24, 40], talk: 0 }} />
            </g>
            {/* the lingering smile behind his reflection */}
            <g transform="translate(630 1500)" opacity={ghost}>
              <Art.Adam x={0} y={0} s={3.4} f={f} look={Art.LOOK_STRANGER} pose={{ face: "smirk", lean: 0, tilt: 9, la: [10, 20], ra: [12, 20], talk: 0 }} />
              <ellipse cx={0} cy={-270} rx={160} ry={190} fill={Art.C.gold} opacity={0.12} filter="url(#ls-glow)" />
            </g>
            <path d="M98 224 L372 224 L160 1576 L98 1576 Z" fill="#bfe0df" opacity={0.05} />
            <rect x={98} y={224} width={884} height={1352} fill="url(#ls-scan)" opacity={0.55} />
            <rect x={98} y={224} width={884} height={1352} fill="url(#ls-vignette)" opacity={0.5} />
          </g>
          {Math.sin(f * 1.7) > 0.83 ? (
            <g opacity={0.24}>
              {Array.from({ length: 6 }, (_, i) => (
                <rect key={i} x={98 + (i * 127 + f * 37) % 600} y={260 + i * 210} width={360} height={5} fill="#d1e2de" />
              ))}
            </g>
          ) : null}
          <text x={116} y={1716} fontFamily={Art.MONO} fontSize={26} fill="#7e999c" letterSpacing={4}>NO INPUT · TECHWOOD DVR-4</text>
          <Art.Ash f={f} opacity={0.18} count={20} />
        </g>
      );
    },
  },
  // 32 — Below
  {
    at: at(32), bg: "#020608", pat: "none",
    cam: { z0: 1.1, z1: 1.22, px0: 6, px1: -18, py0: 18, py1: -10, shake: 1.8 },
    view: (t, f) => {
      const pulse = 0.55 + 0.45 * Math.abs(Math.sin(f * 0.18));
      const move = easeOut(clamp01((t - 12) / 44));
      return (
        <g>
          <rect x={-100} y={-80} width={1280} height={2080} fill="#081316" />
          {/* floorboards in steep perspective */}
          <path d="M-100 760 H1180 V1980 H-100 Z" fill="#0a171a" />
          {Array.from({ length: 14 }, (_, i) => (
            <path key={i} d={`M-100 ${830 + i * 86} H1180`} stroke="#172b2f" strokeWidth={4} opacity={0.65} />
          ))}
          {/* wall base and far door */}
          <rect x={-100} y={120} width={1280} height={640} fill="#061116" />
          <rect x={-100} y={708} width={1280} height={56} fill="#1b2f33" stroke="#04090b" strokeWidth={7} />
          <g transform="translate(878 690)">
            <rect x={-112} y={-20} width={224} height={700} fill="#13262a" stroke="#03090b" strokeWidth={9} />
            <rect x={-88} y={10} width={176} height={640} fill="#0a181c" stroke="#3e5558" strokeWidth={5} />
            <circle cx={58} cy={330} r={13} fill="#a18864" />
          </g>
          {/* floor vent with amber glow from below */}
          <g transform="translate(420 1460)">
            <rect x={-230} y={-88} width={460} height={176} rx={10} fill="#03090b" stroke="#4c5f60" strokeWidth={8} />
            {Array.from({ length: 9 }, (_, i) => (
              <rect key={i} x={-204 + i * 48} y={-62} width={24} height={124} rx={4} fill="#1a2b2d" />
            ))}
            <ellipse cx={0} cy={0} rx={290} ry={150} fill={Art.C.amber} opacity={0.22 * pulse} filter="url(#ls-glow)" />
            <path d="M-170 -50 L-250 -350 M-80 -58 L-130 -390 M30 -58 L40 -410 M140 -52 L230 -350" stroke={Art.C.amber} strokeWidth={5} opacity={0.18 * pulse} strokeLinecap="round" />
            <g opacity={pulse}>
              {[0, 1, 2].map((i) => (
                <ellipse key={i} cx={0} cy={-20} rx={240 + i * 90} ry={96 + i * 34} fill="none" stroke={Art.C.gold} strokeWidth={4} opacity={0.24 - i * 0.06} />
              ))}
            </g>
          </g>
          {/* Adam turning toward stair door */}
          <g transform={`translate(${lerp(670, 742, move)} ${lerp(1600, 1530, move)})`}>
            <ellipse cx={0} cy={14} rx={90} ry={20} fill="#000000" opacity={0.34} />
            <Art.Adam x={0} y={0} s={1.72} f={f} pose={{
              face: "shock", lean: 6, tilt: 5, la: [16, 30], ra: [26, 38], ll: [20, 8], rl: [-10, 12], talk: 0,
            }} />
          </g>
          <Art.FogBand y={1120} h={260} opacity={0.22} drift={Math.sin(f * 0.025) * 20} />
          <Art.Ash f={f} opacity={0.32} count={30} />
          <rect x={0} y={0} width={1080} height={1920} fill={Art.C.amber} opacity={0.035 * pulse} />
        </g>
      );
    },
  },
];
