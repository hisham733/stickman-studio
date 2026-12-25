import React from "react";
import {
  POSE,
  Stick,
  clamp01,
  ease,
  easeOut,
  lerp,
  type Shot,
} from "../../../../ai_project/animation/remotion-ai-video/src/viral/engine";
import * as Art from "./art";
import { SHOT_SPECS } from "./timeline";

const at = (n: number): number => SHOT_SPECS[n - 1].start;

const Bill: React.FC<{ readonly x: number; readonly y: number; readonly rot?: number; readonly s?: number; readonly opacity?: number }> = ({
  x,
  y,
  rot = 0,
  s = 1,
  opacity = 1,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} opacity={opacity}>
    <rect x={-58} y={-28} width={116} height={56} rx={5} fill="#b9c7a0" stroke="#17281e" strokeWidth={4} />
    <rect x={-50} y={-21} width={100} height={42} rx={2} fill="none" stroke="#4c6450" strokeWidth={2} />
    <circle cx={0} cy={0} r={15} fill="none" stroke="#3f5945" strokeWidth={3} />
    <text x={0} y={7} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={18} fill="#233b2c">100</text>
    <text x={-40} y={-12} fontFamily={Art.SANS} fontWeight={700} fontSize={7} fill="#3f5945">FEDERAL RESERVE</text>
  </g>
);

const WaveLines: React.FC<{ readonly f: number; readonly y0: number; readonly y1: number; readonly count?: number; readonly opacity?: number }> = ({
  f,
  y0,
  y1,
  count = 24,
  opacity = 0.32,
}) => (
  <g stroke="#d8e6ec" strokeLinecap="round" fill="none" opacity={opacity}>
    {Array.from({ length: count }, (_, i) => {
      const p = i / (count - 1);
      const y = lerp(y0, y1, p * p);
      const speed = 1.2 + (i % 5) * 0.55;
      const x = ((i * 149 + f * speed) % 1320) - 140;
      const len = 50 + p * 150 + (i % 4) * 16;
      return <line key={i} x1={x} y1={y} x2={x + len} y2={y + Math.sin(f * 0.04 + i) * 2} strokeWidth={2 + p * 3} opacity={0.35 + 0.45 * Math.abs(Math.sin(i * 1.7 + f * 0.025))} />;
    })}
  </g>
);

const SandTufts: React.FC<{ readonly f: number; readonly y0: number; readonly y1: number; readonly seed?: number }> = ({ f, y0, y1, seed = 0 }) => (
  <g opacity={0.82}>
    {Array.from({ length: 26 }, (_, i) => {
      const x = ((i * 197 + seed * 73) % 1240) - 80;
      const y = lerp(y0, y1, ((i * 89 + seed * 41) % 100) / 100);
      const h = 26 + (i % 5) * 10;
      const sway = Math.sin(f * 0.035 + i * 1.3) * 8;
      return (
        <g key={i}>
          <path d={`M${x} ${y} q${sway - 10} ${-h * 0.6} ${sway - 24} ${-h} M${x} ${y} q${sway} ${-h * 0.7} ${sway + 4} ${-h - 8} M${x} ${y} q${sway + 12} ${-h * 0.5} ${sway + 28} ${-h * 0.8}`} stroke="#72845e" strokeWidth={5} fill="none" strokeLinecap="round" />
        </g>
      );
    })}
  </g>
);

const RiverBackdrop: React.FC<{ readonly f: number; readonly horizon?: number }> = ({ f, horizon = 640 }) => (
  <g>
    <rect x={-140} y={-120} width={1360} height={1000} fill="url(#cd-overcast)" />
    {[0, 1, 2, 3].map((i) => (
      <Art.Cloud key={i} x={80 + i * 330 + Math.sin(f * 0.01 + i) * 20} y={180 + (i % 2) * 130} s={2.1 - i * 0.15} color="#d0d7d8" />
    ))}
    {/* far hills and forest bank */}
    <path d={`M-140 ${horizon} L-20 ${horizon - 100} L140 ${horizon - 48} L300 ${horizon - 122} L480 ${horizon - 56} L660 ${horizon - 110} L850 ${horizon - 44} L1040 ${horizon - 88} L1220 ${horizon - 20} V${horizon + 180} H-140 Z`} fill="#526b63" />
    <Art.ForestLayer f={f} y={horizon + 100} scale={0.86} color="#1d423b" count={18} drift={5} opacity={0.95} />
    <path d={`M-140 ${horizon + 66} H1220 V${horizon + 200} H-140 Z`} fill="#273f36" />
    <Art.FogBand y={horizon - 20} h={260} opacity={0.35} />
  </g>
);

const ColumbiaSign: React.FC<{ readonly x: number; readonly y: number; readonly s?: number; readonly rot?: number }> = ({ x, y, s = 1, rot = -3 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <rect x={-30} y={30} width={26} height={430} fill="#3b2d21" stroke="#101820" strokeWidth={6} />
    <rect x={160} y={22} width={26} height={450} fill="#3b2d21" stroke="#101820" strokeWidth={6} />
    <rect x={-96} y={-84} width={384} height={220} rx={10} fill="#000000" opacity={0.28} transform="translate(12 14)" />
    <rect x={-96} y={-104} width={384} height={220} rx={10} fill="#5c4631" stroke="#16212a" strokeWidth={9} />
    <path d="M-70 -76 H262 M-70 -56 H242 M-70 72 H250 M-70 92 H220" stroke="#3b2c1e" strokeWidth={5} opacity={0.8} />
    <text x={96} y={-22} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={40} fill="#eadfc6" letterSpacing={3}>COLUMBIA RIVER</text>
    <text x={96} y={46} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={78} fill="#efd48a" letterSpacing={6}>1980</text>
    {[0, 1, 2, 3, 4].map((i) => (
      <circle key={i} cx={-60 + i * 78} cy={i % 2 === 0 ? -96 : 108} r={5} fill="#baa37e" opacity={0.8} />
    ))}
  </g>
);

const SerialCallout: React.FC<{ readonly x: number; readonly y: number; readonly p: number }> = ({ x, y, p }) => (
  <g transform={`translate(${x} ${y}) rotate(1.5)`} opacity={p}>
    <rect x={-170} y={-76} width={340} height={152} rx={10} fill="#07131d" opacity={0.88} stroke={Art.C.amber} strokeWidth={4} />
    <rect x={-170} y={-76} width={8} height={152} rx={4} fill={Art.C.amber} />
    <Bill x={-106} y={2} rot={-8} s={0.76} />
    <text x={-38} y={-16} fontFamily={Art.SANS} fontWeight={800} fontSize={20} fill={Art.C.cream} letterSpacing={2}>SERIAL NUMBERS</text>
    <text x={-38} y={20} fontFamily={Art.SANS} fontWeight={800} fontSize={27} fill={Art.C.gold} letterSpacing={2}>MATCHED</text>
    <text x={-38} y={48} fontFamily={Art.SANS} fontWeight={600} fontSize={13} fill={Art.C.mist} letterSpacing={1.4}>RANSOM LIST · FBI</text>
    <g transform="translate(124 -12)">
      <circle r={28} fill="none" stroke={Art.C.gold} strokeWidth={5} />
      <path d="M-13 0 L-3 11 L15 -12" stroke={Art.C.gold} strokeWidth={7} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  </g>
);

const Polaroid: React.FC<{ readonly x: number; readonly y: number; readonly rot?: number; readonly label: string; readonly kind: "river" | "forest" }> = ({ x, y, rot = 0, label, kind }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`}>
    <rect x={-112} y={-126} width={224} height={268} rx={4} fill="#000000" opacity={0.28} transform="translate(8 10)" />
    <rect x={-112} y={-126} width={224} height={268} rx={4} fill="#ebe3d1" stroke="#142431" strokeWidth={6} />
    <rect x={-92} y={-106} width={184} height={164} fill={kind === "river" ? "#63838f" : "#2b4b43"} stroke="#243640" strokeWidth={4} />
    {kind === "river" ? (
      <g>
        <path d="M-92 4 Q-30 -22 10 2 T92 -6 V58 H-92 Z" fill="#a9bdba" />
        <path d="M-92 -106 H92 V-32 Q20 -14 -30 -36 T-92 -22 Z" fill="#8f9f9f" />
        <path d="M-10 2 Q34 12 62 58" stroke="#e2ebea" strokeWidth={5} fill="none" />
        <path d="M-72 58 Q-40 2 -60 -34" stroke="#2c4a42" strokeWidth={10} fill="none" />
      </g>
    ) : (
      <g>
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M${-80 + i * 36} 58 L${-58 + i * 36} -70 L${-36 + i * 36} 58 Z`} fill="#122e2b" stroke="#0b1c1b" strokeWidth={3} />
        ))}
        <path d="M-60 58 Q0 14 56 58 Z" fill="#6b5a42" />
      </g>
    )}
    <text x={0} y={92} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={20} fill="#22313e" letterSpacing={2}>{label}</text>
    <text x={0} y={120} textAnchor="middle" fontFamily={Art.SANS} fontWeight={600} fontSize={14} fill="#5e6972" letterSpacing={1.5}>COLUMBIA RIVER</text>
  </g>
);

export const scene5Shots = (): Shot[] => [
  // 28 — Columbia River, 1980: establishing wide
  {
    at: at(28),
    bg: "#5e747c",
    pat: "none",
    cam: { z0: 1.02, z1: 1.1, px0: 24, px1: -18, py0: 12, py1: -22 },
    view: (t, f) => {
      const glint = clamp01((t - 42) / 20) * (0.55 + 0.45 * Math.abs(Math.sin(t * 0.11)));
      return (
        <g>
          <RiverBackdrop f={f} horizon={640} />
          {/* river water */}
          <rect x={-140} y={840} width={1360} height={760} fill="url(#cd-water)" />
          <path d="M-140 840 H1220" stroke="#b9cdd0" strokeWidth={6} opacity={0.5} />
          <path d="M-140 876 Q180 836 430 866 T900 852 T1220 880 V962 H-140 Z" fill="#7e9ba2" opacity={0.35} />
          <WaveLines f={f} y0={872} y1={1500} count={28} opacity={0.35} />
          {/* mid-river sandbars */}
          <g>
            <path d="M120 1000 Q240 950 382 982 Q430 1012 330 1036 Q204 1048 120 1000 Z" fill="#9c9378" />
            <path d="M700 940 Q830 904 952 934 Q990 960 892 976 Q786 978 700 940 Z" fill="#8f886f" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <path key={i} d={`M${760 + i * 34} 936 q-8 -24 2 -44 M${770 + i * 34} 936 q10 -22 4 -48`} stroke="#4f6650" strokeWidth={4} fill="none" />
            ))}
          </g>
          <Art.FogBand y={820} h={220} opacity={0.28} />
          {/* near bank */}
          <path d="M-140 1490 Q160 1440 430 1492 T880 1470 T1220 1514 V1960 H-140 Z" fill="#9c9072" />
          <path d="M-140 1524 Q220 1480 480 1522 T960 1508 T1220 1540 V1960 H-140 Z" fill="#7d745c" opacity={0.75} />
          <path d="M-140 1490 Q160 1440 430 1492 T880 1470 T1220 1514" stroke="#d0d9d7" strokeWidth={7} fill="none" opacity={0.55} />
          <SandTufts f={f} y0={1520} y1={1800} />
          {/* piece of driftwood */}
          <g transform="translate(250 1650) rotate(-8)">
            <rect x={-150} y={-16} width={300} height={30} rx={14} fill="#665645" stroke="#18201c" strokeWidth={5} />
            <path d="M100 -8 L182 -42 L168 -6 Z" fill="#5a4b3b" stroke="#18201c" strokeWidth={4} />
            <path d="M-110 -10 H90 M-60 2 H130" stroke="#463a2d" strokeWidth={4} opacity={0.7} />
          </g>
          <ColumbiaSign x={706} y={1086} s={0.96} rot={-4} />
          {/* small glint by the near bank */}
          <g transform="translate(484 1502)" opacity={glint}>
            <path d="M0 -26 L6 -6 L26 0 L6 6 L0 26 L-6 6 L-26 0 L-6 -6 Z" fill="#fff2c0" />
            <circle r={34} fill="#ffe7a3" opacity={0.17} />
          </g>
          {/* birds */}
          {[0, 1, 2].map((i) => (
            <path key={i} d={`M${lerp(120, 820, (i / 2 + t * 0.012) % 1)} ${300 + i * 58} q18 -18 36 0 q16 -18 34 0`} stroke="#394a55" strokeWidth={5} fill="none" opacity={0.65} />
          ))}
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.2} />
        </g>
      );
    },
  },

  // 29 — A boy walks the sandbank and notices something half-buried
  {
    at: at(29),
    bg: "#667b80",
    pat: "none",
    cam: { z0: 1.04, z1: 1.1, px0: -26, px1: 18, py0: 8, py1: -10 },
    view: (t, f) => {
      const walkP = easeOut(clamp01(t / 76));
      const bx = lerp(70, 468, walkP);
      const by = lerp(1436, 1524, walkP);
      const bob = t < 78 ? Math.abs(Math.sin(t * 0.31)) * 7 : 0;
      const notice = clamp01((t - 74) / 14);
      const bend = easeOut(clamp01((t - 94) / 24));
      const walking = t < 78;
      const pose = bend > 0.2
        ? ({ ...POSE.sit, face: "shock" as const, lean: 20, ra: [72 - bend * 10, 22] as [number, number], la: [62 - bend * 8, 28] as [number, number] })
        : walking
          ? ({ ...POSE.walk(t, 22, 0.3), face: "calm" as const, ra: [-4, 16] as [number, number] })
          : ({ face: (notice > 0.5 ? "shock" : "calm") as "shock" | "calm", lean: 8 + notice * 8, ra: [30 + notice * 24, 26] as [number, number], la: [14, 24] as [number, number] });
      return (
        <g>
          <RiverBackdrop f={f} horizon={470} />
          <rect x={-140} y={560} width={1360} height={620} fill="url(#cd-water)" />
          <path d="M-140 560 H1220" stroke="#c1d2d4" strokeWidth={5} opacity={0.45} />
          <WaveLines f={f} y0={590} y1={1100} count={20} opacity={0.32} />
          <Art.FogBand y={530} h={240} opacity={0.28} />
          {/* sandbank */}
          <path d="M-140 1076 Q150 1014 440 1072 T840 1044 T1220 1084 V1960 H-140 Z" fill="#a19576" />
          <path d="M-140 1110 Q220 1054 510 1106 T930 1082 T1220 1120 V1960 H-140 Z" fill="#817861" opacity={0.8} />
          <path d="M-140 1076 Q150 1014 440 1072 T840 1044 T1220 1084" stroke="#d5ddda" strokeWidth={8} fill="none" opacity={0.58} />
          <WaveLines f={f} y0={1114} y1={1088} count={9} opacity={0.2} />
          <SandTufts f={f} y0={1150} y1={1760} seed={2} />
          {/* buried corner with a glint */}
          <g transform="translate(608 1562)">
            <ellipse cx={0} cy={14} rx={94} ry={26} fill="#6d644f" opacity={0.6} />
            <g transform="rotate(-16)">
              <rect x={-46} y={-28} width={88} height={54} rx={8} fill="#59432f" stroke="#18211f" strokeWidth={5} />
              <path d="M-32 -16 Q0 4 34 -12" stroke="#2f241b" strokeWidth={4} fill="none" />
            </g>
            <path d="M-22 -28 L-12 -44 L2 -30 Z" fill="#e9b95f" opacity={0.65 + 0.35 * Math.abs(Math.sin(f * 0.1))} />
          </g>
          {/* footprints behind the boy */}
          {Array.from({ length: 5 }, (_, i) => {
            const p = clamp01((walkP - i * 0.13) / 0.12);
            if (p <= 0) return null;
            const fx = bx - 84 - i * 66;
            return <ellipse key={i} cx={fx} cy={by - 2} rx={18} ry={8} fill="#6a614d" opacity={0.42 * p} transform={`rotate(-8 ${fx} ${by})`} />;
          })}
          <ellipse cx={bx + 16} cy={by + 10} rx={140} ry={22} fill="#000000" opacity={0.2} />
          <Stick x={bx} y={by - bob} s={1.17} look={Art.LOOK_BOY} f={f} pose={pose} />
          {!walking && bend < 0.5 ? (
            <g transform={`translate(${bx + 18} ${by - 458}) rotate(${-8 + notice * 10})`} opacity={notice}>
              <text textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={74} fill={Art.C.gold}>!</text>
            </g>
          ) : null}
          {bend > 0.35 ? (
            <g transform={`translate(${bx + 128} ${by - 128}) rotate(${lerp(-12, 6, bend)})`}>
              <rect x={-78} y={-52} width={156} height={104} rx={8} fill="#f3ead4" stroke={Art.C.midnight} strokeWidth={5} opacity={0.94} />
              <text x={0} y={-12} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={19} fill={Art.C.crimson} letterSpacing={2}>WAIT — WHAT&apos;S</text>
              <text x={0} y={20} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={19} fill={Art.C.crimson} letterSpacing={2}>THAT?</text>
            </g>
          ) : null}
          <Art.Rain f={f} opacity={0.07} count={12} />
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.2} />
        </g>
      );
    },
  },

  // 30 — Unearthing the rotted package; banknotes spill out
  {
    at: at(30),
    bg: "#8a8068",
    pat: "none",
    cam: { z0: 1.02, z1: 1.15, px0: 14, px1: -16, py0: 18, py1: -12 },
    view: (t, f) => {
      const dig = easeOut(clamp01(t / 44));
      const open = easeOut(clamp01((t - 38) / 46));
      const px = 610;
      const py = lerp(1212, 1136, dig) + Math.sin(f * 0.06) * 2;
      const recoil = clamp01((t - 44) / 22);
      const bills = [0, 1, 2, 3, 4];
      return (
        <g>
          {/* upper river strip + far bank */}
          <rect x={-120} y={-120} width={1320} height={360} fill="url(#cd-overcast)" />
          <Art.Cloud x={420} y={120} s={2.3} color="#cbd4d4" />
          <Art.ForestLayer f={f} y={356} scale={1.15} color="#1a3d37" count={14} drift={4} />
          <rect x={-120} y={282} width={1320} height={260} fill="url(#cd-water)" />
          <WaveLines f={f} y0={302} y1={500} count={11} opacity={0.3} />
          <path d="M-120 500 Q200 446 520 502 T1220 486 V1960 H-120 Z" fill="#a89a7b" />
          <Art.FogBand y={470} h={220} opacity={0.25} />
          {/* sand texture + pebbles */}
          {Array.from({ length: 46 }, (_, i) => {
            const x = ((i * 173) % 1240) - 80;
            const y = 560 + ((i * 127) % 1180);
            return <ellipse key={i} cx={x} cy={y} rx={4 + (i % 4) * 3} ry={2 + (i % 3) * 2} fill={i % 3 === 0 ? "#756c56" : i % 3 === 1 ? "#c3b596" : "#5e5748"} opacity={0.55} />;
          })}
          <SandTufts f={f} y0={620} y1={900} seed={4} />
          {/* hole in sand */}
          <ellipse cx={px} cy={py + 96} rx={212} ry={58} fill="#574f3d" opacity={0.72} />
          <ellipse cx={px + 6} cy={py + 106} rx={168} ry={38} fill="#322d22" opacity={0.66} />
          <path d={`M${px - 190} ${py + 92} Q${px - 80} ${py + 30} ${px + 20} ${py + 62} T${px + 210} ${py + 80}`} stroke="#c6b998" strokeWidth={16} fill="none" opacity={0.64} strokeLinecap="round" />
          {/* package pulled from the sand */}
          <g transform={`translate(${px} ${py}) rotate(${lerp(-14, -4, dig)})`}>
            <Art.RottedPackage x={0} y={0} s={1.42} open={open} />
            <path d="M-150 44 Q-20 86 138 34" stroke="#d5c8a8" strokeWidth={9} fill="none" opacity={0.45} />
          </g>
          {/* loose banknotes lifting from the opened package */}
          {open > 0.18
            ? bills.map((i) => {
                const p = ((t - 42) / 58 + i * 0.12) % 1;
                const vis = open * clamp01(p * 8) * (1 - clamp01((p - 0.8) / 0.2));
                const bx = px + Math.sin(p * 4.2 + i * 1.4) * (60 + i * 26) + (i - 2) * 40;
                const by = py - 26 - max0(p) * (140 + i * 22);
                return <Bill key={i} x={bx} y={by} rot={Math.sin(p * 5 + i) * 34 - 12 + i * 6} s={0.72 + (i % 2) * 0.14} opacity={vis} />;
              })
            : null}
          {/* boy kneeling and pulling the package out */}
          <ellipse cx={256} cy={1590} rx={180} ry={24} fill="#000000" opacity={0.24} />
          <Stick
            x={286}
            y={1588}
            s={1.69}
            look={Art.LOOK_BOY}
            f={f}
            pose={{
              ...POSE.sit,
              face: open > 0.16 ? "shock" : dig > 0.6 ? "happy" : "calm",
              lean: lerp(18, 24, dig) - recoil * 6,
              ra: [lerp(58, 76, dig) - recoil * 30, lerp(24, 12, dig)],
              la: [lerp(48, 70, dig) - recoil * 26, lerp(28, 16, dig)],
              talk: 0,
            }}
          />
          {/* dirt on the boy's sleeves */}
          <path d="M372 1452 Q420 1410 448 1368" stroke="#bfb08e" strokeWidth={12} fill="none" opacity={0.5} strokeLinecap="round" />
          <g transform={`translate(786 688) rotate(4)`} opacity={open}>
            <rect x={-108} y={-54} width={216} height={108} rx={8} fill="#f3ead4" stroke={Art.C.midnight} strokeWidth={5} />
            <text x={0} y={-12} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={21} fill={Art.C.crimson} letterSpacing={2}>IT&apos;S CASH!</text>
            <text x={0} y={22} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={17} fill="#3e4a56" letterSpacing={1}>$5,800 · 1980</text>
          </g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.22} />
        </g>
      );
    },
  },

  // 31 — The boy holds the bundle and looks around the isolated bank; serial match callout
  {
    at: at(31),
    bg: "#7c8477",
    pat: "none",
    cam: { z0: 1.12, z1: 1.025, px0: 12, px1: -12, py0: -10, py1: 8 },
    view: (t, f) => {
      const call = clamp01((t - 22) / 18) * (1 - clamp01((t - 112) / 14));
      const glance = Math.sin(t * 0.085);
      const bx = 456 + glance * 12;
      const by = 1512 + Math.sin(t * 0.05) * 2;
      const breathe = Math.sin(t * 0.08) * 4;
      return (
        <g>
          <RiverBackdrop f={f} horizon={360} />
          <rect x={-140} y={448} width={1360} height={790} fill="url(#cd-water)" />
          <path d="M-140 448 H1220" stroke="#c4d5d6" strokeWidth={5} opacity={0.48} />
          <path d="M-140 486 Q180 446 420 474 T860 460 T1220 488 V610 H-140 Z" fill="#7e9aa0" opacity={0.32} />
          <WaveLines f={f} y0={474} y1={1140} count={24} opacity={0.35} />
          <Art.FogBand y={420} h={240} opacity={0.26} />
          {/* isolated bank with sloping sand */}
          <path d="M-120 1128 Q180 1072 430 1126 T860 1098 T1220 1138 V1960 H-120 Z" fill="#a19476" />
          <path d="M-120 1170 Q230 1118 500 1168 T950 1146 T1220 1184 V1960 H-120 Z" fill="#7f765f" opacity={0.82} />
          <path d="M-120 1128 Q180 1072 430 1126 T860 1098 T1220 1138" stroke="#d6ddda" strokeWidth={8} fill="none" opacity={0.58} />
          <WaveLines f={f} y0={1116} y1={1160} count={8} opacity={0.17} />
          <SandTufts f={f} y0={1200} y1={1760} seed={7} />
          {/* distant tree stump + driftwood on the lonely bank */}
          <g transform="translate(852 1264)">
            <path d="M-64 44 L-42 0 L-8 -10 L18 0 L54 46 Z" fill="#453b2e" stroke="#17201e" strokeWidth={6} />
            <ellipse cx={-4} cy={-8} rx={32} ry={12} fill="#786953" stroke="#17201e" strokeWidth={4} />
            <path d="M-40 8 Q-4 20 34 6" stroke="#2b231a" strokeWidth={4} fill="none" />
          </g>
          <path d="M146 1648 Q276 1606 398 1644 T626 1628" stroke="#5b5140" strokeWidth={13} fill="none" opacity={0.6} strokeLinecap="round" />
          {/* wind-blown grass in foreground */}
          <g opacity={0.7}>
            {Array.from({ length: 12 }, (_, i) => {
              const x = -10 + i * 98;
              const h = 70 + (i % 4) * 22;
              const sway = Math.sin(f * 0.035 + i * 0.7) * 16;
              return <path key={i} d={`M${x} 1900 q${sway - 14} ${-h * 0.6} ${sway - 26} ${-h} M${x + 8} 1900 q${sway} ${-h * 0.7} ${sway + 8} ${-h - 14} M${x + 16} 1900 q${sway + 16} ${-h * 0.5} ${sway + 38} ${-h * 0.7}`} stroke="#6f7c57" strokeWidth={7} fill="none" strokeLinecap="round" />;
            })}
          </g>
          {/* footprints in sand around him */}
          {Array.from({ length: 4 }, (_, i) => (
            <ellipse key={i} cx={574 + i * 66} cy={1552 + (i % 2) * 26} rx={20} ry={9} fill="#6a604c" opacity={0.38} transform={`rotate(${i % 2 ? -14 : 12} ${574 + i * 66} ${1552 + (i % 2) * 26})`} />
          ))}
          <ellipse cx={bx + 8} cy={by + 10} rx={158} ry={24} fill="#000000" opacity={0.24} />
          {/* boy cradling the bundle */}
          <Stick
            x={bx}
            y={by + breathe * 0.2}
            s={1.38}
            look={Art.LOOK_BOY}
            f={f}
            pose={{
              face: "shock",
              lean: glance * 6,
              tilt: glance * 7,
              la: [54 + glance * 4, 44],
              ra: [58 + glance * 4, 42],
              ll: [8, 4],
              rl: [-8, 4],
              talk: 0,
            }}
          />
          <g transform={`translate(${bx} ${by - 188 + breathe}) rotate(${glance * 4})`}>
            <Art.CashBundle x={0} y={0} s={0.72} loose={0.6} />
            <ellipse cx={0} cy={-42} rx={44} ry={17} fill="#e3c3a4" stroke={Art.C.midnight} strokeWidth={5} />
            <path d="M-22 -44 Q0 -62 22 -44" stroke="#2a1d1a" strokeWidth={8} fill="none" strokeLinecap="round" />
          </g>
          {/* serial-number match callout */}
          <SerialCallout x={788} y={972} p={easeOut(call)} />
          {/* sweeping glance lines */}
          {[0, 1].map((i) => (
            <path key={i} d={`M${bx - 74 - i * 26} ${by - 500 - i * 16} q${-16 - i * 8} -30 ${-2 - i * 4} -56`} stroke={Art.C.cream} strokeWidth={5} fill="none" opacity={0.36 * (1 - call)} strokeLinecap="round" />
          ))}
          <Art.FogBand y={1580} h={240} opacity={0.2} />
          <Art.Rain f={f} opacity={0.06} count={10} />
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.2} />
        </g>
      );
    },
  },

  // 32 — FBI lab: banknotes, magnifier and serial list under the lamp
  {
    at: at(32),
    bg: "#0e202b",
    pat: "none",
    cam: { z0: 1.03, z1: 1.1, px0: 18, px1: -20, py0: 6, py1: -8 },
    view: (t, f) => {
      const scan = ease(clamp01((t - 68) / 44));
      const lx = lerp(520, 378, scan);
      const ly = 1448 + Math.sin(f * 0.09) * 5;
      const handX = lx + 126;
      const handY = ly + 72;
      const q1 = clamp01((t - 92) / 18);
      const q2 = clamp01((t - 118) / 18);
      return (
        <g>
          {/* lab wall */}
          <rect x={-120} y={-120} width={1320} height={1400} fill="#102532" />
          <rect x={-120} y={-120} width={1320} height={430} fill="#0b1b27" />
          <path d="M-120 310 H1200" stroke="#2b485b" strokeWidth={8} opacity={0.7} />
          {/* cabinets and shelves */}
          <g opacity={0.9}>
            <rect x={-60} y={410} width={310} height={820} fill="#122c3b" stroke="#29475a" strokeWidth={7} />
            {[0, 1, 2, 3].map((i) => (
              <g key={i}>
                <rect x={-30} y={448 + i * 184} width={250} height={146} rx={6} fill="#0c1f2c" stroke="#355368" strokeWidth={5} />
                <rect x={92} y={500 + i * 184} width={10} height={36} rx={4} fill="#8296a4" />
                {[0, 1, 2].map((k) => (
                  <rect key={k} x={-8 + k * 66} y={518 + i * 184} width={48} height={26} rx={3} fill={k === 1 ? Art.C.paper : "#c0b69e"} opacity={0.7} />
                ))}
              </g>
            ))}
          </g>
          {/* right shelf with evidence boxes */}
          <g>
            <rect x={792} y={430} width={380} height={810} fill="#0e2634" stroke="#29475a" strokeWidth={7} />
            {[0, 1, 2].map((i) => (
              <g key={i}>
                <rect x={812} y={466 + i * 252} width={340} height={18} fill="#3e5a6c" />
                <Art.ArchiveBox x={908} y={552 + i * 252} s={0.56} label={["EVIDENCE", "LAB LOG", "BANK NOTES"][i]} />
                <Art.ArchiveBox x={1054} y={566 + i * 252} s={0.6} label={["1980", "NORJAK", "SERIALS"][i]} />
              </g>
            ))}
          </g>
          <Art.LampCone x={540} y={302} w={600} h={1120} opacity={0.5} />
          {/* agent behind the table */}
          <g>
            <clipPath id="cd-lab-clip">
              <rect x={-120} y={-120} width={1320} height={1376} />
            </clipPath>
            <g clipPath="url(#cd-lab-clip)">
              <Stick x={352} y={1536} s={1.58} look={Art.LOOK_AGENT_B} f={f} pose={{ face: t > 100 ? "sad" : "calm", lean: 11, tilt: 6, la: [54, 66], ra: [64, 60] }} />
              <rect x={190} y={1148} width={26} height={190} rx={9} fill="#f3eee0" opacity={0.8} transform="rotate(-12 203 1243)" />
            </g>
          </g>
          {/* steel work table */}
          <rect x={-120} y={1252} width={1320} height={700} fill="url(#cd-metal)" />
          <rect x={-120} y={1252} width={1320} height={40} fill="#bcc8d0" opacity={0.5} />
          <rect x={-120} y={1292} width={1320} height={16} fill="#182b39" opacity={0.7} />
          <path d="M-120 1500 H1200 M-120 1710 H1200" stroke="#526878" strokeWidth={5} opacity={0.4} />
          <rect x={-120} y={1252} width={1320} height={700} fill="#0b1c28" opacity={0.2} />
          {/* serial ledger */}
          <g transform="translate(226 1516) rotate(-4)">
            <rect x={-126} y={-162} width={252} height={324} rx={8} fill="#000000" opacity={0.3} transform="translate(10 12)" />
            <rect x={-126} y={-162} width={252} height={324} rx={8} fill="#eee4ce" stroke="#172733" strokeWidth={6} />
            <rect x={-126} y={-162} width={252} height={56} rx={8} fill="#233b4c" />
            <text x={0} y={-122} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={20} fill={Art.C.paper} letterSpacing={2}>RANSOM SERIAL LIST</text>
            {Array.from({ length: 8 }, (_, i) => (
              <g key={i}>
                <text x={-102} y={-68 + i * 28} fontFamily={Art.SANS} fontWeight={600} fontSize={13} fill="#5e5a4e">{String(i + 1).padStart(2, "0")}</text>
                <line x1={-78} y1={-74 + i * 28} x2={62} y2={-74 + i * 28} stroke="#6f6a59" strokeWidth={4} />
                <path d={`M72 ${-82 + i * 28} l8 9 l14 -18`} stroke={i < 5 ? "#2f6845" : "#b24338"} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            ))}
            <rect x={78} y={122} width={28} height={28} rx={4} fill="none" stroke={Art.C.crimson} strokeWidth={4} transform="rotate(-7 92 136)" />
          </g>
          {/* banknotes on the table */}
          <g transform="translate(486 1502) rotate(4)">
            <rect x={-122} y={-74} width={244} height={148} rx={5} fill="#e5dcc4" stroke="#1c2d39" strokeWidth={5} />
            <Bill x={-58} y={-26} rot={-7} s={0.92} />
            <Bill x={30} y={16} rot={8} s={0.92} />
            <Bill x={-4} y={-4} rot={-2} s={0.95} />
            <rect x={-122} y={58} width={244} height={14} fill="#cfc5ae" stroke="#1c2d39" strokeWidth={3} />
          </g>
          {/* evidence label */}
          <g transform="translate(660 1734) rotate(-2)">
            <rect x={-156} y={-42} width={312} height={84} rx={7} fill="#e6dcc5" stroke="#172733" strokeWidth={5} />
            <text x={0} y={-8} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={18} fill={Art.C.crimson} letterSpacing={2}>EVIDENCE · RANSOM NOTES</text>
            <text x={0} y={22} textAnchor="middle" fontFamily={Art.SANS} fontWeight={600} fontSize={15} fill="#495865" letterSpacing={1.5}>EXAMINER: FBI LAB · 1980</text>
          </g>
          {/* river map photo at right */}
          <g transform="translate(862 1482) rotate(5)">
            <rect x={-156} y={-174} width={312} height={348} rx={6} fill="#000000" opacity={0.3} transform="translate(9 11)" />
            <rect x={-156} y={-174} width={312} height={348} rx={6} fill="#ece3cd" stroke="#172733" strokeWidth={6} />
            <rect x={-132} y={-148} width={264} height={214} fill="#7f9aa0" stroke="#243a48" strokeWidth={4} />
            <path d="M-132 40 Q-60 0 -10 24 T132 -8 V66 H-132 Z" fill="#5f7a63" />
            <path d="M-110 -132 Q-42 -70 -68 -16 T-12 62" stroke="#3a6f8e" strokeWidth={16} fill="none" opacity={0.9} />
            <path d="M-110 -132 Q-42 -70 -68 -16 T-12 62" stroke="#a9cad6" strokeWidth={4} fill="none" strokeDasharray="10 10" />
            <circle cx={-42} cy={-18} r={12} fill={Art.C.red} stroke="#f3ead4" strokeWidth={4} />
            <text x={20} y={-66} fontFamily={Art.SANS} fontWeight={800} fontSize={20} fill="#203340" letterSpacing={1.5}>COLUMBIA R.</text>
            <text x={0} y={102} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={16} fill="#3a4650" letterSpacing={2}>RECOVERY SITE</text>
            <text x={0} y={134} textAnchor="middle" fontFamily={Art.SANS} fontWeight={600} fontSize={13} fill="#6c6658" letterSpacing={1.5}>WASHINGTON · 1980</text>
            <path d="M96 -156 L132 -120" stroke={Art.C.crimson} strokeWidth={5} />
          </g>
          {/* magnifier with enlarged note under lens */}
          <g>
            <line x1={lx + 62} y1={ly + 42} x2={handX} y2={handY - 12} stroke="#1a2a35" strokeWidth={22} strokeLinecap="round" />
            <line x1={lx + 62} y1={ly + 42} x2={handX} y2={handY - 12} stroke={Art.C.gold} strokeWidth={10} strokeLinecap="round" />
            <circle cx={lx} cy={ly} r={84} fill="#d9e9ee" opacity={0.25} stroke="#8b9aa5" strokeWidth={16} />
            <circle cx={lx} cy={ly} r={74} fill="#e9dfc7" opacity={0.86} stroke="#243b4b" strokeWidth={5} />
            <text x={lx} y={ly - 14} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={44} fill="#36503f">100</text>
            <text x={lx} y={ly + 24} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={14} fill="#4d5e50" letterSpacing={1.4}>FEDERAL RESERVE NOTE</text>
            <text x={lx} y={ly + 50} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={13} fill="#6a6454" letterSpacing={2}>SERIAL NO. ████</text>
            <circle cx={lx - 34} cy={ly - 42} r={26} fill="#ffffff" opacity={0.16} />
          </g>
          {/* sleeves + hands on the table (drawn over the table edge) */}
          <path d={`M262 1268 Q250 1402 286 1476`} stroke="#213b4e" strokeWidth={38} fill="none" strokeLinecap="round" />
          <path d={`M424 1268 Q${lerp(520, 388, scan)} 1296 ${handX - 44} ${handY - 30}`} stroke="#213b4e" strokeWidth={38} fill="none" strokeLinecap="round" />
          <ellipse cx={286} cy={1482} rx={36} ry={26} fill="#e3c3a4" stroke="#142430" strokeWidth={6} transform="rotate(-14 286 1482)" />
          <ellipse cx={handX - 42} cy={handY - 32} rx={38} ry={28} fill="#e3c3a4" stroke="#142430" strokeWidth={6} transform={`rotate(24 ${handX - 42} ${handY - 32})`} />
          {/* thinking question marks */}
          <g opacity={q1} transform={`translate(${102 + Math.sin(t * 0.08) * 6} 1210) rotate(-8)`}>
            <text fontFamily={Art.DISPLAY} fontSize={92} fill={Art.C.gold}>?</text>
          </g>
          <g opacity={q2} transform={`translate(${742 + Math.sin(t * 0.07 + 1) * 6} 1138) rotate(10)`}>
            <text fontFamily={Art.DISPLAY} fontSize={66} fill={Art.C.amber}>?</text>
          </g>
          {/* lamp highlight */}
          <ellipse cx={520} cy={1410} rx={360} ry={180} fill="url(#cd-spot)" opacity={0.4} />
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.22} />
        </g>
      );
    },
  },

  // 33 — Wide evidence table: the found money, serial list, river map and questions
  {
    at: at(33),
    bg: "#14212b",
    pat: "none",
    cam: { z0: 1.04, z1: 1.09, px0: -26, px1: 18, py0: 10, py1: -8 },
    view: (t, f) => {
      const pointA = clamp01((t - 14) / 28);
      const pointB = clamp01((t - 34) / 26);
      const card = easeOut(clamp01((t - 42) / 30));
      const shake = Math.sin(t * 0.16) * 4 * clamp01((t - 66) / 18);
      const pulse = 0.5 + 0.5 * Math.abs(Math.sin(f * 0.07));
      return (
        <g>
          {/* wall behind the table */}
          <rect x={-120} y={-120} width={1320} height={700} fill="#0d1a24" />
          <g opacity={0.55} transform="translate(0 74)">
            <rect x={250} y={150} width={580} height={330} rx={8} fill="#d6c9ad" stroke="#0c1720" strokeWidth={8} />
            <path d="M280 380 Q350 300 440 342 T598 300 T798 356" stroke="#3f718e" strokeWidth={12} fill="none" />
            <path d="M400 210 L420 232 L470 180 M640 270 L660 290 L710 238" stroke={Art.C.crimson} strokeWidth={9} fill="none" />
            <text x={540} y={206} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={38} fill="#223340" letterSpacing={4}>WHERE DID IT GO?</text>
            <rect x={340} y={420} width={170} height={40} rx={5} fill="#e8d28a" />
            <rect x={540} y={420} width={170} height={40} rx={5} fill="#e8d28a" />
          </g>
          <Art.LampCone x={540} y={64} w={640} h={1030} opacity={0.4} />
          {/* agents behind the sides of the table */}
          <Stick
            x={82}
            y={1484}
            s={1.45}
            look={Art.LOOK_AGENT_A}
            f={f}
            pose={{ face: t > 62 ? "sad" : "calm", lean: 6, tilt: shake, ra: [lerp(38, 78, pointA), 18], la: [22, 32], talk: Art.talk(f, t > 10 && t < 34) }}
          />
          <Stick
            x={996}
            y={1476}
            s={1.42}
            flip={-1}
            look={Art.LOOK_AGENT_B}
            f={f}
            pose={{ face: t > 58 ? "sad" : "calm", lean: 8, tilt: -shake, la: [lerp(34, 82, pointB), 16], ra: [lerp(28, 52, pointB), 34], talk: Art.talk(f, t > 30 && t < 62) }}
          />
          {/* wooden table top */}
          <path d="M-120 774 L1200 774 L1200 1960 L-120 1960 Z" fill="#3a2a1e" />
          <path d="M-120 774 L1200 774 L1200 850 L-120 850 Z" fill="#5c422c" />
          <path d="M-120 838 H1200" stroke="#1d130d" strokeWidth={9} opacity={0.7} />
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M${-100 + i * 152} 850 L${-240 + i * 152} 1960`} stroke="#291c13" strokeWidth={4} opacity={0.48} />
          ))}
          <ellipse cx={540} cy={1220} rx={440} ry={380} fill="url(#cd-spot)" opacity={0.22} />
          {/* recovered cash bundle and loose notes */}
          <g transform="translate(294 1014) rotate(-7)">
            <Art.CashBundle x={0} y={0} s={1.18} loose={1.6} />
            <Bill x={-226} y={-86} rot={-16} s={0.95} />
            <Bill x={184} y={90} rot={13} s={1.02} />
            <Bill x={208} y={-74} rot={22} s={0.8} />
          </g>
          <g transform="translate(272 1104) rotate(3)">
            <rect x={-112} y={-34} width={224} height={68} rx={6} fill="#dfd5bd" stroke="#17242e" strokeWidth={5} />
            <text x={0} y={-4} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={16} fill={Art.C.crimson} letterSpacing={2}>RECOVERED · $5,800</text>
            <text x={0} y={19} textAnchor="middle" fontFamily={Art.SANS} fontWeight={600} fontSize={12} fill="#52606b" letterSpacing={1.5}>COLUMBIA RIVER · 1980</text>
          </g>
          {/* serial list sheet */}
          <g transform="translate(552 904) rotate(3)">
            <rect x={-152} y={-166} width={304} height={332} rx={6} fill="#000000" opacity={0.28} transform="translate(9 11)" />
            <rect x={-152} y={-166} width={304} height={332} rx={6} fill="#eee4ce" stroke="#17242e" strokeWidth={6} />
            <text x={0} y={-116} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={25} fill="#21333f" letterSpacing={2}>SERIAL NUMBERS</text>
            {Array.from({ length: 8 }, (_, i) => (
              <g key={i}>
                <text x={-122} y={-72 + i * 28} fontFamily={Art.SANS} fontWeight={600} fontSize={13} fill="#615c50">{String(i + 1).padStart(2, "0")}</text>
                <line x1={-96} y1={-78 + i * 28} x2={56} y2={-78 + i * 28} stroke="#6b6657" strokeWidth={4} />
                <path d={`M82 ${-86 + i * 28} l9 10 l15 -19`} stroke={i % 5 === 0 ? Art.C.crimson : "#2e6543"} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            ))}
            <text x={0} y={144} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={14} fill={Art.C.crimson} letterSpacing={2}>MATCHES RANSOM LIST</text>
          </g>
          {/* river map with pins */}
          <g transform="translate(818 998) rotate(-4)">
            <rect x={-158} y={-184} width={316} height={368} rx={6} fill="#000000" opacity={0.28} transform="translate(9 11)" />
            <rect x={-158} y={-184} width={316} height={368} rx={6} fill="#e6dcc6" stroke="#17242e" strokeWidth={6} />
            <rect x={-134} y={-158} width={268} height={248} fill="#7f9aa0" stroke="#243a48" strokeWidth={4} />
            <path d="M-134 62 Q-60 22 0 46 T134 20 V90 H-134 Z" fill="#566f5a" />
            <path d="M-100 -150 Q-30 -90 -62 -22 T-4 74" stroke="#3a6f8e" strokeWidth={18} fill="none" />
            <path d="M-100 -150 Q-30 -90 -62 -22 T-4 74" stroke="#b4d0db" strokeWidth={5} fill="none" strokeDasharray="10 10" />
            <g transform="translate(-52 -42)">
              <circle r={17} fill={Art.C.red} stroke="#1a2732" strokeWidth={5} />
              <path d="M0 17 V78" stroke="#1a2732" strokeWidth={4} />
              <rect x={-38} y={58} width={76} height={28} rx={4} fill="#f0e4c8" stroke="#1a2732" strokeWidth={3} />
              <text x={0} y={78} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={15} fill="#263845">?</text>
            </g>
            <text x={0} y={112} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={19} fill="#263845" letterSpacing={2}>COLUMBIA RIVER</text>
            <text x={0} y={142} textAnchor="middle" fontFamily={Art.SANS} fontWeight={600} fontSize={14} fill="#696254" letterSpacing={1.5}>FIVE THOUSAND EIGHT HUNDRED</text>
            <g transform="translate(84 -112) rotate(8)">
              <rect x={-30} y={-22} width={60} height={44} rx={3} fill="#eed88e" stroke="#3f3826" strokeWidth={3} />
              <text textAnchor="middle" y={12} fontFamily={Art.DISPLAY} fontSize={40} fill="#3a3223">?</text>
            </g>
          </g>
          {/* photographs */}
          <Polaroid x={270} y={1294} rot={-6} label="RECOVERY SITE" kind="river" />
          <Polaroid x={572} y={1346} rot={4} label="RIVERBANK" kind="forest" />
          {/* loose photos / notes pile left bottom */}
          <g transform="translate(104 1432) rotate(8)">
            <rect x={-82} y={-58} width={164} height={116} rx={4} fill="#d9cfb8" stroke="#17242e" strokeWidth={5} />
            <path d="M-58 -28 H54 M-58 -2 H36 M-58 24 H48" stroke="#6e6858" strokeWidth={5} opacity={0.7} />
            <circle cx={48} cy={22} r={17} fill="none" stroke={Art.C.crimson} strokeWidth={4} />
          </g>
          {/* parachute pack as case exhibit (supplied equipment) */}
          <g transform="translate(774 1368) rotate(10)">
            <Art.ParachutePack x={0} y={0} s={0.7} />
            <rect x={-96} y={92} width={192} height={58} rx={5} fill="#e9dfc8" stroke="#17242e" strokeWidth={4} />
            <text x={0} y={116} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={14} fill={Art.C.crimson} letterSpacing={1.5}>PARACHUTE · SUPPLIED</text>
            <text x={0} y={138} textAnchor="middle" fontFamily={Art.SANS} fontWeight={600} fontSize={12} fill="#53606b" letterSpacing={1.3}>NOT RECOVERED</text>
          </g>
          {/* pin the question-mark card at the center-bottom of the table */}
          <g transform={`translate(${lerp(610, 600, card)} ${lerp(1190, 1226, card)}) rotate(${lerp(-16, 4, card)}) scale(${lerp(0.5, 0.86, card)})`} opacity={clamp01((t - 40) / 10)}>
            <rect x={-122} y={-122} width={244} height={244} rx={12} fill="#000000" opacity={0.3} transform="translate(11 13)" />
            <rect x={-122} y={-122} width={244} height={244} rx={12} fill="#efd06e" stroke="#15242f" strokeWidth={8} />
            <text x={0} y={66} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={218} fill="#15242f">?</text>
            <text x={0} y={-78} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={20} fill={Art.C.crimson} letterSpacing={2}>STILL UNSOLVED</text>
            <circle cx={0} cy={-128} r={13} fill={Art.C.red} stroke="#15242f" strokeWidth={4} />
          </g>
          {/* pointing hands from the two agents on either side */}
          <path d={`M${232} ${1260} Q${300 + pointA * 20} ${1230 - Math.sin(t * 0.08) * 6} ${352 + pointA * 18} ${1236}`} stroke="#e3c3a4" strokeWidth={24} fill="none" strokeLinecap="round" />
          <path d={`M${850} ${1248} Q${794 - pointB * 18} ${1210 + Math.sin(t * 0.08 + 1) * 6} ${742 - pointB * 20} ${1222}`} stroke="#e3c3a4" strokeWidth={24} fill="none" strokeLinecap="round" />
          <circle cx={362 + pointA * 18} cy={1240} r={22 + pulse * 3} fill="#e3c3a4" stroke="#17242e" strokeWidth={5} />
          <circle cx={732 - pointB * 20} cy={1226} r={21 + pulse * 3} fill="#e3c3a4" stroke="#17242e" strokeWidth={5} />
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.24} />
        </g>
      );
    },
  },
];

const max0 = (v: number) => Math.max(0, v);
