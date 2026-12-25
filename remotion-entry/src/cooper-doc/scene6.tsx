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
import { ParaFigure } from "./scene3";
import { SHOT_SPECS } from "./timeline";

const at = (n: number): number => SHOT_SPECS[n - 1].start;

const TreeLine: React.FC<{
  readonly items: readonly { readonly x: number; readonly y: number; readonly s: number; readonly color?: string; readonly op?: number }[];
}> = ({ items }) => (
  <g>
    {items.map((it, i) => (
      <Art.Pine key={i} x={it.x} y={it.y} s={it.s} color={it.color ?? "#04100f"} opacity={it.op ?? 1} />
    ))}
  </g>
);

const RainSlant: React.FC<{ readonly f: number; readonly opacity?: number; readonly count?: number }> = ({ f, opacity = 0.24, count = 30 }) => (
  <g opacity={opacity} stroke="#c4d8e8" strokeWidth={2} strokeLinecap="round">
    {Array.from({ length: count }, (_, i) => {
      const x = ((i * 173 + 37) % 1240) - 60;
      const speed = 26 + (i % 5) * 6;
      const y = ((i * 241 + f * speed) % 2160) - 90;
      const len = 32 + (i % 4) * 18;
      return <line key={i} x1={x} y1={y} x2={x - len * 0.75} y2={y + len} />;
    })}
  </g>
);

/* ---------- shot 36: archive ---------- */

const shelfRows = [440, 672, 904, 1136];
const shelfCols = [104, 292, 480, 668, 856, 1010];
const boxLabels = [
  ["NORJAK", "1961–71", "COOPER", "LEADS", "WITNESS", "LAB"],
  ["1972", "1973", "1974", "1975", "1976", "1977"],
  ["1978", "1979", "1980", "1981", "1982", "1983"],
  ["1984", "1985", "1986", "1987", "1988", "2016"],
];

const ArchiveShelves: React.FC<{ readonly f: number }> = ({ f }) => (
  <g>
    <rect x={-120} y={-120} width={1320} height={1420} fill="#0c1c24" />
    <rect x={-120} y={-120} width={1320} height={310} fill="#08151d" />
    {/* archive shelving frame */}
    <rect x={-36} y={314} width={1152} height={966} fill="#112630" stroke="#3b4e58" strokeWidth={12} />
    {[556, 788, 1020, 1240].map((y) => (
      <g key={y}>
        <rect x={-40} y={y} width={1160} height={22} fill="#485b64" />
        <rect x={-40} y={y + 22} width={1160} height={12} fill="#0a161d" opacity={0.8} />
      </g>
    ))}
    {shelfRows.map((rowY, r) => (
      <g key={r}>
        {shelfCols.map((colX, c) => {
          if (r === 1 && c === 1) {
            return (
              <g key={c} transform={`translate(${colX - 40} ${rowY})`}>
                {[0, 1, 2, 3].map((k) => (
                  <g key={k}>
                    <rect x={k * 28} y={-112} width={22} height={172} rx={3} fill={k % 2 === 0 ? "#263f4e" : "#314d5b"} stroke="#08131a" strokeWidth={4} />
                    <rect x={k * 28 + 5} y={-64} width={12} height={46} fill={Art.C.paper} opacity={0.7} />
                  </g>
                ))}
              </g>
            );
          }
          const odd = (r * 7 + c * 3) % 5 === 0;
          return (
            <g key={c} transform={`translate(${colX + (c % 2 ? 8 : -6)} ${rowY + (c % 2 ? -4 : 4)}) rotate(${odd ? (c % 2 ? 2 : -2) : 0})`}>
              <Art.ArchiveBox x={0} y={0} s={0.54 + ((r + c) % 3) * 0.025} label={boxLabels[r][c]} />
            </g>
          );
        })}
      </g>
    ))}
    {/* top header */}
    <text x={684} y={196} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={54} fill={Art.C.cream} letterSpacing={7}>FBI ARCHIVE</text>
    <text x={684} y={244} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={20} fill={Art.C.gold} letterSpacing={4}>SEATTLE FIELD OFFICE · CASE RECORDS</text>
    <rect x={414} y={264} width={540} height={5} fill={Art.C.amber} opacity={0.7} />
    <ellipse cx={650} cy={1120 + Math.sin(f * 0.04) * 8} rx={600} ry={160} fill="url(#cd-spot)" opacity={0.24} />
  </g>
);

const Stamp: React.FC<{ readonly x: number; readonly y: number; readonly s?: number }> = ({ x, y, s = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(-5) scale(${s})`}>
    <line x1={0} y1={-200} x2={0} y2={-40} stroke="#4c3828" strokeWidth={30} strokeLinecap="round" />
    <line x1={0} y1={-200} x2={0} y2={-40} stroke="#8f6a4a" strokeWidth={15} strokeLinecap="round" />
    <ellipse cx={0} cy={-212} rx={44} ry={30} fill="#5e422d" stroke={Art.C.midnight} strokeWidth={7} />
    <rect x={-76} y={-52} width={152} height={46} rx={12} fill="#4b3424" stroke={Art.C.midnight} strokeWidth={7} />
    <rect x={-68} y={-72} width={136} height={28} rx={8} fill="#8e6847" stroke={Art.C.midnight} strokeWidth={6} />
  </g>
);

/* ---------- shot 37: overhead evidence table ---------- */

const FlatChute: React.FC<{ readonly x: number; readonly y: number; readonly s?: number }> = ({ x, y, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-170 0 A170 150 0 0 1 170 0 Z" fill="#cec4ac" stroke="#111c23" strokeWidth={7} />
    <path d="M-170 0 Q-138 -118 -86 -138 M-88 0 Q-66 -124 0 -150 M0 0 Q0 -128 0 -150 M88 0 Q66 -124 0 -150 M170 0 Q138 -118 86 -138" fill="none" stroke="#6f725f" strokeWidth={5} />
    <path d="M-170 0 Q-62 26 0 12 Q62 26 170 0" fill="none" stroke="#111c23" strokeWidth={6} />
    {[-152, -110, -70, -30, 30, 70, 110, 152].map((xx) => (
      <line key={xx} x1={xx} y1={2 - Math.abs(xx) * 0.12} x2={lerp(xx * 0.16, 0, 1)} y2={144} stroke="#2d3e43" strokeWidth={3} opacity={0.8} />
    ))}
    <path d="M-28 144 Q-50 182 -22 208 Q0 196 16 214 Q46 186 24 146 Z" fill="#b4ab95" stroke="#111c23" strokeWidth={6} />
    <ellipse cx={0} cy={158} rx={36} ry={16} fill="none" stroke={Art.C.amber} strokeWidth={7} />
  </g>
);

const QuestionSlip: React.FC<{ readonly x: number; readonly y: number; readonly rot?: number; readonly s?: number; readonly opacity?: number }> = ({ x, y, rot = 0, s = 1, opacity = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} opacity={opacity}>
    <rect x={-52} y={-58} width={104} height={116} rx={5} fill="#000000" opacity={0.26} transform="translate(6 8)" />
    <rect x={-52} y={-58} width={104} height={116} rx={5} fill="#efd06e" stroke="#17242e" strokeWidth={6} />
    <text x={0} y={36} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={102} fill="#17242e">?</text>
  </g>
);

/* ---------- shot 42: rapid evidence flashes ---------- */

const FlashLedger: React.FC = () => (
  <g>
    <rect x={-268} y={-312} width={536} height={624} rx={12} fill="#000000" opacity={0.35} transform="translate(16 18)" />
    <rect x={-268} y={-312} width={536} height={624} rx={12} fill="#efe5cf" stroke="#101c25" strokeWidth={12} />
    <rect x={-268} y={-312} width={536} height={96} rx={12} fill="#1c3547" />
    <text x={0} y={-248} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={56} fill={Art.C.gold} letterSpacing={4}>RANSOM SERIAL LIST</text>
    {Array.from({ length: 9 }, (_, i) => (
      <g key={i}>
        <text x={-222} y={-166 + i * 48} fontFamily={Art.SANS} fontWeight={700} fontSize={21} fill="#5c584c">{String(i + 1).padStart(2, "0")}</text>
        <line x1={-176} y1={-176 + i * 48} x2={112} y2={-176 + i * 48} stroke="#6e6959" strokeWidth={7} />
        <path d={`M152 ${-186 + i * 48} l14 16 l26 -34`} stroke={i % 4 === 3 ? Art.C.crimson : "#2e6a47"} strokeWidth={9} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ))}
    <g transform="translate(110 206) rotate(-12)" opacity={0.8}>
      <rect x={-150} y={-48} width={300} height={96} rx={8} fill="none" stroke={Art.C.crimson} strokeWidth={9} />
      <text x={0} y={17} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={58} fill={Art.C.crimson} letterSpacing={4}>MATCH</text>
    </g>
  </g>
);

const FlashMap: React.FC = () => (
  <g>
    <rect x={-258} y={-302} width={516} height={604} rx={10} fill="#000000" opacity={0.35} transform="translate(16 18)" />
    <rect x={-258} y={-302} width={516} height={604} rx={10} fill="#ece2cb" stroke="#101c25" strokeWidth={12} />
    <rect x={-228} y={-232} width={456} height={416} fill="#87a1a6" stroke="#263b47" strokeWidth={8} />
    <path d="M-228 -50 Q-120 -112 -24 -66 T228 -96 V184 H-228 Z" fill="#5d7962" />
    <path d="M-196 -214 Q-72 -130 -128 -16 T-34 178" stroke="#3b7393" strokeWidth={34} fill="none" />
    <path d="M-196 -214 Q-72 -130 -128 -16 T-34 178" stroke="#bad2dc" strokeWidth={9} fill="none" strokeDasharray="16 16" />
    <g transform="translate(-106 -38)">
      <circle r={38} fill={Art.C.red} stroke="#16242e" strokeWidth={9} />
      <circle r={12} fill="#f3ead4" />
      <path d="M0 38 V140" stroke="#16242e" strokeWidth={8} />
      <rect x={-86} y={108} width={172} height={62} rx={8} fill="#f1e4c8" stroke="#16242e" strokeWidth={6} />
      <text x={0} y={150} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={30} fill="#253948">?</text>
    </g>
    <text x={0} y={-150} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={36} fill="#1d3140" letterSpacing={4}>COLUMBIA</text>
    <text x={0} y={-104} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={36} fill="#1d3140" letterSpacing={4}>RIVER</text>
    <text x={0} y={254} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={27} fill="#33414c" letterSpacing={3}>WHERE DID THE REST GO?</text>
    <rect x={-228} y={-288} width={104} height={30} fill="#e2b34e" opacity={0.7} transform="rotate(-20 -176 -273)" />
    <rect x={140} y={-296} width={104} height={30} fill="#e2b34e" opacity={0.7} transform="rotate(18 192 -281)" />
  </g>
);

const FlashFile: React.FC = () => (
  <g transform="scale(1.16)">
    <Art.FileFolder x={0} y={18} rot={-3} label="D.B. COOPER" tab="CASE FILE" />
    <g transform="translate(158 136) rotate(-11)" opacity={0.82}>
      <rect x={-84} y={-42} width={168} height={84} rx={8} fill="none" stroke={Art.C.crimson} strokeWidth={9} />
      <text x={0} y={16} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={54} fill={Art.C.crimson} letterSpacing={3}>OPEN</text>
    </g>
  </g>
);

const FlashBag: React.FC = () => (
  <g transform="rotate(-3)">
    <rect x={-218} y={-290} width={436} height={580} rx={26} fill="#cfe0e8" opacity={0.2} stroke="#dce9ee" strokeWidth={10} />
    <rect x={-218} y={-290} width={436} height={50} rx={14} fill="#c0d0d7" opacity={0.42} stroke="#e7f0f3" strokeWidth={5} />
    <line x1={-198} y1={-236} x2={198} y2={-236} stroke="#e6f0f2" strokeWidth={7} strokeDasharray="14 9" opacity={0.7} />
    <rect x={-170} y={-198} width={340} height={142} rx={8} fill="#efe4cd" stroke="#14222c" strokeWidth={7} />
    <text x={0} y={-148} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={48} fill={Art.C.crimson} letterSpacing={4}>EVIDENCE</text>
    <text x={0} y={-108} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={21} fill="#263845" letterSpacing={2}>RANSOM NOTES</text>
    <text x={0} y={-80} textAnchor="middle" fontFamily={Art.SANS} fontWeight={600} fontSize={17} fill="#5b655f" letterSpacing={1.5}>D.B. COOPER · $5,800</text>
    {[
      { x: -42, y: 18, r: -11 },
      { x: 62, y: 108, r: 9 },
      { x: -8, y: 82, r: -2 },
      { x: 24, y: 192, r: 5 },
    ].map((b, i) => (
      <g key={i} transform={`translate(${b.x} ${b.y}) rotate(${b.r})`}>
        <BillLarge />
      </g>
    ))}
    <path d="M-190 -278 L-84 -278 L-172 262 L-206 196 Z" fill="#ffffff" opacity={0.12} />
    <text x={0} y={276} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={21} fill="#e6f0f3" letterSpacing={5} opacity={0.7}>FBI · SEATTLE</text>
  </g>
);

const BillLarge: React.FC = () => (
  <g>
    <rect x={-112} y={-54} width={224} height={108} rx={8} fill="#b7c6a0" stroke="#17281e" strokeWidth={7} />
    <rect x={-98} y={-41} width={196} height={82} rx={4} fill="none" stroke="#48614f" strokeWidth={4} />
    <circle cx={0} cy={0} r={30} fill="none" stroke="#375342" strokeWidth={5} />
    <text x={0} y={13} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={36} fill="#1f392b">100</text>
    <text x={0} y={-30} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={11} fill="#3d5a47">FEDERAL RESERVE NOTE</text>
    <text x={0} y={40} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={11} fill="#3d5a47">SERIAL ████</text>
  </g>
);

const StageSparks: React.FC<{ readonly f: number; readonly opacity?: number }> = ({ f, opacity = 0.5 }) => (
  <g opacity={opacity}>
    {Array.from({ length: 22 }, (_, i) => {
      const p = ((i * 0.137 + f * 0.012) % 1);
      const x = 70 + ((i * 241) % 950);
      const y = 1840 - p * 1650;
      return <circle key={i} cx={x + Math.sin(f * 0.05 + i) * 12} cy={y} r={1.5 + (i % 3) * 1.4} fill={i % 4 === 0 ? Art.C.gold : "#cddce6"} opacity={0.2 + 0.55 * Math.sin(p * Math.PI)} />;
    })}
  </g>
);

const StageFrames: React.FC<{ readonly f: number }> = ({ f }) => (
  <g opacity={0.22} stroke="#7ba0b6" strokeWidth={3} fill="none">
    <path d="M36 330 V86 H280 M800 86 H1044 V330 M36 1560 V1844 H280 M800 1844 H1044 V1560" />
    <line x1={36} y1={244} x2={96} y2={244} />
    <line x1={984} y1={244} x2={1044} y2={244} />
  </g>
);

const Fragment: React.FC<{ readonly i: number; readonly x: number; readonly y: number; readonly rot: number; readonly s: number; readonly op: number }> = ({ i, x, y, rot, s, op }) => {
  const kind = i % 6;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} opacity={op}>
      {kind === 0 ? (
        <g>
          <rect x={-58} y={-28} width={116} height={56} rx={5} fill="#b7c69f" stroke="#0c1820" strokeWidth={5} />
          <text x={0} y={8} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={24} fill="#2d4738">100</text>
        </g>
      ) : kind === 1 ? (
        <g>
          <rect x={-58} y={-74} width={116} height={148} rx={4} fill="#e9dfc8" stroke="#0c1820" strokeWidth={5} />
          <path d="M-38 -48 H38 M-38 -20 H26 M-38 8 H34 M-38 36 H10" stroke="#776f5d" strokeWidth={6} />
        </g>
      ) : kind === 2 ? (
        <g>
          <rect x={-66} y={-80} width={132} height={160} rx={4} fill="#ece3cf" stroke="#0c1820" strokeWidth={5} />
          <rect x={-54} y={-66} width={108} height={94} fill="#4f6a75" />
          <path d="M-54 -16 Q-10 -34 16 -12 T54 -22 V28 H-54 Z" fill="#2b4640" />
        </g>
      ) : kind === 3 ? (
        <g>
          <rect x={-70} y={-50} width={140} height={100} rx={7} fill="#ecd07b" stroke="#0c1820" strokeWidth={5} />
          <text x={0} y={38} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={106} fill="#15242e">?</text>
        </g>
      ) : kind === 4 ? (
        <g>
          <rect x={-64} y={-52} width={128} height={104} rx={5} fill="#173043" stroke="#0c1820" strokeWidth={5} />
          <text x={0} y={8} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={22} fill={Art.C.gold} letterSpacing={2}>2016</text>
        </g>
      ) : (
        <g>
          <path d="M-60 -44 L-30 -58 L-54 -30 L-36 42 L-58 10 Z" fill="#d9cfb8" stroke="#0c1820" strokeWidth={5} />
          <path d="M30 -48 L58 -34 L48 38 L30 20 Z" fill="#d9cfb8" stroke="#0c1820" strokeWidth={5} />
        </g>
      )}
    </g>
  );
};

export const scene6Shots = (): Shot[] => [
  // 34 — Dark forest at night: rain, wind and empty canopy
  {
    at: at(34),
    bg: "#071211",
    pat: "none",
    cam: { z0: 1.02, z1: 1.08, px0: -22, px1: 22, py0: 10, py1: -12 },
    view: (t, f) => {
      const sway = Math.sin(f * 0.03) * 10;
      return (
        <g>
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-night)" />
          <Art.Stars f={f} count={22} opacity={0.28} />
          <g opacity={0.45}>
            <circle cx={810} cy={330} r={74} fill="#b7c8ce" opacity={0.55} />
            <circle cx={838} cy={304} r={68} fill="#0a1c26" />
          </g>
          {[0, 1, 2, 3].map((i) => (
            <Art.Cloud key={i} x={((i * 360 + f * 0.5) % 1500) - 180} y={330 + (i % 2) * 150} s={2.2 - i * 0.16} color="#132c3c" />
          ))}
          <Art.ForestLayer f={f} y={1210} scale={1.3} color="#0d2b29" count={14} drift={5} opacity={0.86} />
          <g transform={`translate(${Math.sin(f * 0.02) * 20} 0)`}>
            <Art.FogBand y={1060} h={360} opacity={0.38} />
          </g>
          <Art.ForestLayer f={f} y={1460} scale={1.9} color="#082020" count={11} drift={7} opacity={0.95} />
          <g transform={`translate(${Math.sin(f * 0.018 + 1) * 28} 0)`}>
            <Art.FogBand y={1350} h={320} opacity={0.32} />
          </g>
          {/* wet clearing ground */}
          <path d="M-140 1610 Q240 1548 560 1590 T1220 1570 V1960 H-140 Z" fill="#0b1c19" />
          <ellipse cx={540} cy={1650} rx={330} ry={52} fill="#1e342f" opacity={0.45} />
          {Array.from({ length: 11 }, (_, i) => (
            <ellipse key={i} cx={300 + ((i * 137) % 520)} cy={1600 + ((i * 39) % 90)} rx={36 + (i % 3) * 16} ry={4 + (i % 2) * 2} fill="#6d8e8a" opacity={0.16 + 0.1 * Math.sin(f * 0.05 + i)} />
          ))}
          <Art.ForestLayer f={f} y={1960} scale={2.75} color="#020c0b" count={7} drift={2} />
          {/* wild foreground branches swaying in frame */}
          <g transform={`translate(${sway} 0)`}>
            <path d="M-100 420 Q160 520 260 690 Q300 760 370 780" stroke="#020a09" strokeWidth={34} fill="none" strokeLinecap="round" />
            <path d="M260 680 Q320 650 380 680 M304 760 Q350 790 396 852" stroke="#020a09" strokeWidth={15} fill="none" />
            <path d="M1180 360 Q940 470 842 640 Q800 710 744 744" stroke="#020a09" strokeWidth={30} fill="none" strokeLinecap="round" />
            <path d="M842 640 Q784 616 736 648 M804 710 Q760 744 722 800" stroke="#020a09" strokeWidth={14} fill="none" />
          </g>
          <RainSlant f={f} opacity={0.26} count={34} />
          <Art.FogBand y={1700} h={250} opacity={0.3} />
        </g>
      );
    },
  },

  // 35 — The silhouette walks away among wet trees and vanishes
  {
    at: at(35),
    bg: "#061110",
    pat: "none",
    cam: { z0: 1.03, z1: 1.09, px0: 8, px1: -10, py0: -12, py1: 12 },
    view: (t, f) => {
      const p = ease(clamp01(t / 92));
      const sx = 548 + Math.sin(t * 0.035) * 16 - p * 24;
      const sy = lerp(1536, 1156, p);
      const ss = lerp(1.38, 0.8, p);
      const vanish = 1 - clamp01((t - 64) / 30);
      const bob = Math.abs(Math.sin(t * 0.27)) * (6 - p * 3);
      const pose = { ...POSE.walk(t, 22 - p * 6, 0.27), face: "calm" as const, lean: 4 };
      return (
        <g>
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-night)" />
          <Art.Stars f={f} count={14} opacity={0.22} />
          <circle cx={790} cy={316} r={76} fill="#b9cbd1" opacity={0.4} />
          <circle cx={820} cy={292} r={70} fill="#0a1b25" />
          <g opacity={0.34}>
            <ellipse cx={540} cy={1030} rx={340} ry={440} fill="#7e9aa6" opacity={0.18} />
          </g>
          <Art.ForestLayer f={f} y={1230} scale={1.26} color="#0d2a28" count={15} drift={4} opacity={0.9} />
          <g transform={`translate(${Math.sin(f * 0.022) * 18} 0)`}>
            <Art.FogBand y={1120} h={380} opacity={0.4} />
          </g>
          {/* trail opening */}
          <path d="M430 1200 Q540 1260 650 1200 L870 1960 H210 Z" fill="#16302c" opacity={0.7} />
          <path d="M470 1240 Q544 1304 614 1240 L740 1960 H330 Z" fill="#27433d" opacity={0.55} />
          <Art.ForestLayer f={f} y={1550} scale={2.05} color="#07201f" count={9} drift={5} />
          <ellipse cx={540} cy={1660} rx={350} ry={48} fill="#4f6f6b" opacity={0.15} />
          {/* silhouette, fading into the dark */}
          <g opacity={vanish}>
            <ellipse cx={sx + 6} cy={sy - 4} rx={104 * ss} ry={16 * ss} fill="#000000" opacity={0.4} />
            <g style={{ filter: "brightness(0.22) saturate(0.4)" }}>
              <Stick x={sx} y={sy - bob} s={ss} look={Art.LOOK_COOPER} f={f} pose={pose} />
            </g>
            <g style={{ filter: "brightness(0.1) saturate(0)", opacity: 0.45 }}>
              <Stick x={sx + 10} y={sy - bob + 6} s={ss * 1.04} look={Art.LOOK_COOPER} f={f} pose={pose} />
            </g>
          </g>
          {/* after he vanishes, only ripples in the wet clearing */}
          <g opacity={1 - vanish}>
            {[0, 1, 2].map((i) => (
              <ellipse key={i} cx={530} cy={1622 + i * 22} rx={60 + i * 34} ry={7 + i * 3} fill="none" stroke="#a8c1be" strokeWidth={3} opacity={0.25 - i * 0.05} />
            ))}
          </g>
          <Art.ForestLayer f={f} y={1980} scale={2.75} color="#020b0a" count={6} drift={2} />
          <g transform={`translate(${Math.sin(f * 0.026 + 1) * 24} 0)`}>
            <Art.FogBand y={1400} h={330} opacity={0.44} />
          </g>
          <path d="M-80 520 Q150 640 210 880" stroke="#020a09" strokeWidth={32} fill="none" strokeLinecap="round" />
          <path d="M1160 500 Q920 640 880 900" stroke="#020a09" strokeWidth={30} fill="none" strokeLinecap="round" />
          <RainSlant f={f} opacity={0.26} count={32} />
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-grain)" opacity={0.22} />
        </g>
      );
    },
  },

  // 36 — Archive 2016: the file is stamped and closed
  {
    at: at(36),
    bg: "#0c1c24",
    pat: "none",
    cam: { z0: 1.03, z1: 1.1, px0: -20, px1: 16, py0: 6, py1: -8 },
    view: (t, f) => {
      const press = easeOut(clamp01((t - 52) / 22));
      const down = Math.sin(Math.min(1, press * 1.08) * Math.PI) * 30;
      const hit = clamp01((t - 66) / 8);
      const stX = 648;
      const stBase = 1356 + down;
      const handX = stX + 4;
      const handY = stBase - 142;
      return (
        <g>
          <ArchiveShelves f={f} />
          <Art.LampCone x={600} y={118} w={700} h={1180} opacity={0.42} />
          {/* foreground desk */}
          <rect x={-120} y={1286} width={1320} height={680} fill="#2c2118" />
          <rect x={-120} y={1286} width={1320} height={42} fill="#694b33" />
          <rect x={-120} y={1328} width={1320} height={14} fill="#150e0a" opacity={0.7} />
          <path d="M-120 1500 H1200 M-120 1710 H1200" stroke="#1b130d" strokeWidth={5} opacity={0.7} />
          <rect x={760} y={1470} width={310} height={310} rx={12} fill="#3c2c20" stroke="#1a120d" strokeWidth={7} />
          <rect x={1020} y={1560} width={20} height={60} rx={7} fill={Art.C.gold} />
          {/* agent behind the desk, only upper body visible */}
          <Stick x={356} y={1738} s={1.68} look={Art.LOOK_AGENT_A} f={f} pose={{ face: t > 74 ? "sad" : "calm", lean: 10, tilt: 5, la: [40, 56], ra: [52, 58], talk: 0 }} />
          {/* desk objects */}
          <g transform="translate(586 1436) rotate(-4)">
            <Art.FileFolder x={0} y={0} rot={0} label="D.B. COOPER" tab="CASE FILE" />
          </g>
          <g transform="translate(946 1424) rotate(4)">
            <Art.ArchiveBox x={0} y={0} s={0.7} label="2016" />
          </g>
          <g transform="translate(134 1462) rotate(-6)">
            <rect x={-100} y={-126} width={200} height={252} rx={6} fill="#e9dfc9" stroke="#12202a" strokeWidth={6} />
            <text x={0} y={-82} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={20} fill={Art.C.crimson} letterSpacing={2}>RESOURCE</text>
            <text x={0} y={-54} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={20} fill={Art.C.crimson} letterSpacing={2}>REDIRECTED</text>
            <text x={0} y={2} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={76} fill="#1a2c3a">2016</text>
            <path d="M-62 44 H62 M-62 72 H38" stroke="#6e6858" strokeWidth={6} />
          </g>
          {/* red closed stamp on the case file */}
          <g transform="translate(730 1468) rotate(-10)" opacity={hit * 0.86}>
            <rect x={-134} y={-56} width={268} height={112} rx={9} fill="none" stroke={Art.C.crimson} strokeWidth={10} />
            <text x={0} y={-4} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={46} fill={Art.C.crimson} letterSpacing={4}>CLOSED</text>
            <text x={0} y={40} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={28} fill={Art.C.crimson} letterSpacing={3}>2016</text>
          </g>
          {/* stamping arm and stamp */}
          <path d={`M416 1276 Q526 ${1200} ${handX - 24} ${handY + 6}`} stroke="#1d3649" strokeWidth={42} fill="none" strokeLinecap="round" />
          <path d={`M404 1274 Q512 ${1188} ${handX - 26} ${handY + 2}`} stroke="#2d526d" strokeWidth={26} fill="none" strokeLinecap="round" opacity={0.7} />
          <Stamp x={stX} y={stBase} s={0.9} />
          <ellipse cx={handX} cy={handY} rx={33} ry={25} fill="#e3c3a4" stroke="#142430" strokeWidth={6} transform={`rotate(20 ${handX} ${handY})`} />
          <ellipse cx={handX - 24} cy={handY + 22} rx={14} ry={17} fill="#e3c3a4" stroke="#142430" strokeWidth={5} />
          <ellipse cx={handX + 26} cy={handY + 24} rx={14} ry={17} fill="#e3c3a4" stroke="#142430" strokeWidth={5} />
          {hit < 1 && t > 64 ? (
            <g opacity={1 - hit}>
              {[0, 1, 2].map((i) => (
                <line key={i} x1={stX - 130 - i * 18} y1={stBase - 20 - i * 22} x2={stX - 190 - i * 28} y2={stBase - 40 - i * 32} stroke="#ebd59b" strokeWidth={5} strokeLinecap="round" />
              ))}
            </g>
          ) : null}
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.26} />
        </g>
      );
    },
  },

  // 37 — Overhead evidence table with parachute, money, sketch, map and question marks
  {
    at: at(37),
    bg: "#2f2a24",
    pat: "none",
    cam: { z0: 1.04, z1: 1.1, px0: 38, px1: -36, py0: 14, py1: -10 },
    view: (t, f) => {
      const q1 = easeOut(clamp01((t - 66) / 22));
      const q2 = easeOut(clamp01((t - 86) / 22));
      const q3 = easeOut(clamp01((t - 108) / 22));
      const pulse = 0.5 + 0.5 * Math.abs(Math.sin(f * 0.055));
      const qWob = Math.sin(f * 0.045) * 2;
      return (
        <g>
          <rect x={-140} y={-120} width={1360} height={2140} fill="#332a20" />
          {/* wood planks running vertically */}
          {Array.from({ length: 8 }, (_, i) => (
            <g key={i}>
              <rect x={-140 + i * 168} y={-120} width={168} height={2140} fill={i % 2 === 0 ? "#382e23" : "#30271e"} />
              <line x1={-140 + i * 168} y1={-120} x2={-140 + i * 168} y2={2020} stroke="#1b140e" strokeWidth={5} opacity={0.7} />
              <path d={`M${-96 + i * 168} 160 q${i % 2 ? 20 : -16} 200 4 380 q${i % 2 ? -16 : 18} 240 2 470`} stroke="#45382a" strokeWidth={4} fill="none" opacity={0.5} />
            </g>
          ))}
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-grid)" opacity={0.2} />
          <ellipse cx={540} cy={990} rx={640} ry={590} fill="url(#cd-spot)" opacity={0.7} />
          {/* yellow evidence ruler on the left edge */}
          <g transform="translate(40 760) rotate(90)">
            <rect x={0} y={-20} width={460} height={40} fill="#e0b84d" stroke="#17212a" strokeWidth={5} />
            {Array.from({ length: 23 }, (_, i) => (
              <line key={i} x1={i * 20} y1={-20} x2={i * 20} y2={i % 5 === 0 ? 10 : 0} stroke="#17212a" strokeWidth={3} />
            ))}
          </g>
          {/* parachute exhibit */}
          <g transform="rotate(-3 260 750)">
            <FlatChute x={262} y={738} s={0.9} />
            <g transform="translate(262 1000)">
              <rect x={-146} y={-34} width={292} height={68} rx={6} fill="#e9dfc9" stroke="#15232d" strokeWidth={5} />
              <text x={0} y={-5} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={17} fill={Art.C.crimson} letterSpacing={2}>PARACHUTE · SUPPLIED</text>
              <text x={0} y={21} textAnchor="middle" fontFamily={Art.SANS} fontWeight={600} fontSize={13} fill="#56616b" letterSpacing={1.5}>FOUR DELIVERED · NOT RECOVERED</text>
            </g>
          </g>
          {/* composite sketch / identity sheet */}
          <g transform="translate(608 784) rotate(3)">
            <rect x={-164} y={-222} width={328} height={444} rx={6} fill="#000000" opacity={0.3} transform="translate(10 13)" />
            <rect x={-164} y={-222} width={328} height={444} rx={6} fill="#ece2cc" stroke="#14222c" strokeWidth={7} />
            <text x={0} y={-178} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={21} fill={Art.C.crimson} letterSpacing={3}>COMPOSITE SKETCH</text>
            <rect x={-126} y={-152} width={252} height={244} fill="#d8ceb9" stroke="#37444c" strokeWidth={4} />
            {Array.from({ length: 6 }, (_, i) => (
              <line key={i} x1={-126} y1={-126 + i * 42} x2={126} y2={-126 + i * 42} stroke="#afa690" strokeWidth={3} />
            ))}
            <g fill="#30404b">
              <path d="M-82 64 Q-76 -34 -34 -64 Q0 -92 36 -64 Q78 -34 82 64 Z" />
              <path d="M-108 92 Q-88 28 -34 10 L0 32 L38 10 Q92 28 108 92 Z" />
              <path d="M-82 -56 Q0 -120 82 -56 L68 -38 Q0 -84 -68 -38 Z" />
            </g>
            <rect x={-62} y={-46} width={54} height={30} rx={6} fill="#e7dcc7" />
            <rect x={8} y={-46} width={54} height={30} rx={6} fill="#e7dcc7" />
            <line x1={-8} y1={-32} x2={8} y2={-32} stroke="#30404b" strokeWidth={5} />
            <path d="M-24 50 Q0 34 24 50" stroke="#e7dcc7" strokeWidth={5} fill="none" />
            <text x={0} y={140} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={25} fill="#1c2c39" letterSpacing={3}>DAN COOPER?</text>
            <text x={0} y={176} textAnchor="middle" fontFamily={Art.SANS} fontWeight={600} fontSize={15} fill="#5d665f" letterSpacing={1.5}>TRUE IDENTITY UNKNOWN</text>
          </g>
          {/* river map with pins and sticky question notes */}
          <g transform="translate(916 826) rotate(-4)">
            <rect x={-156} y={-206} width={312} height={412} rx={6} fill="#000000" opacity={0.3} transform="translate(10 13)" />
            <rect x={-156} y={-206} width={312} height={412} rx={6} fill="#e9dfc9" stroke="#14222c" strokeWidth={7} />
            <rect x={-132} y={-176} width={264} height={282} fill="#809ba1" stroke="#2b3e49" strokeWidth={4} />
            <path d="M-132 -52 Q-46 -108 18 -62 T132 -92 V106 H-132 Z" fill="#5b765f" />
            <path d="M-108 -162 Q-28 -84 -62 -18 T-8 96" stroke="#3a7392" strokeWidth={22} fill="none" />
            <path d="M-108 -162 Q-28 -84 -62 -18 T-8 96" stroke="#bdd4dd" strokeWidth={6} fill="none" strokeDasharray="13 12" />
            <circle cx={-58} cy={-30} r={17} fill={Art.C.red} stroke="#16242e" strokeWidth={6} />
            <path d="M-58 -12 V74" stroke="#16242e" strokeWidth={5} />
            <text x={36} y={-96} fontFamily={Art.SANS} fontWeight={800} fontSize={22} fill="#203340" letterSpacing={2}>COLUMBIA R.</text>
            <text x={0} y={140} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={18} fill="#33424d" letterSpacing={2}>COLUMBIA RIVER · 1980</text>
            <QuestionSlip x={80} y={-128} rot={9} s={0.55} />
            <QuestionSlip x={-92} y={140} rot={-12} s={0.46} opacity={0.9} />
          </g>
          {/* recovered money */}
          <g transform="translate(298 1226) rotate(-7)">
            <Art.CashBundle x={0} y={0} s={1.16} loose={1.4} />
            <g transform="translate(10 156)">
              <rect x={-140} y={-32} width={280} height={64} rx={6} fill="#e8deca" stroke="#14222c" strokeWidth={5} />
              <text x={0} y={-4} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={16} fill={Art.C.crimson} letterSpacing={2}>RECOVERED · $5,800</text>
              <text x={0} y={19} textAnchor="middle" fontFamily={Art.SANS} fontWeight={600} fontSize={12} fill="#54606a" letterSpacing={1.4}>SERIALS MATCHED RANSOM LIST</text>
            </g>
          </g>
          {/* serial sheet under the question marks */}
          <g transform="translate(592 1260) rotate(-3)">
            <rect x={-136} y={-156} width={272} height={312} rx={6} fill="#eee4ce" stroke="#14222c" strokeWidth={6} opacity={0.94} />
            <text x={0} y={-114} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={20} fill="#21333f" letterSpacing={2}>SERIAL LIST</text>
            {Array.from({ length: 7 }, (_, i) => (
              <g key={i}>
                <line x1={-102} y1={-78 + i * 30} x2={68} y2={-78 + i * 30} stroke="#6f6958" strokeWidth={5} />
                <path d={`M88 ${-86 + i * 30} l8 9 l15 -19`} stroke={i % 3 === 0 ? Art.C.crimson : "#2d6644"} strokeWidth={5} fill="none" />
              </g>
            ))}
          </g>
          {/* photographs bottom right */}
          <g transform="translate(902 1308) rotate(6)">
            <rect x={-120} y={-132} width={240} height={276} rx={5} fill="#ede4d0" stroke="#14222c" strokeWidth={6} />
            <rect x={-100} y={-112} width={200} height={174} fill="#58727a" />
            <path d="M-100 -48 Q-40 -72 8 -44 T100 -58 V62 H-100 Z" fill="#3d5742" />
            <path d="M-100 -112 H100 V-74 Q24 -58 -28 -78 T-100 -66 Z" fill="#8a9fa2" />
            <circle cx={40} cy={0} r={11} fill={Art.C.red} stroke="#efe4cc" strokeWidth={4} />
            <text x={0} y={102} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={18} fill="#22333f" letterSpacing={2}>RECOVERY SITE</text>
          </g>
          {/* evidence markers */}
          <g transform="translate(126 1092) rotate(-6)"><Art.EvidenceMarker x={0} y={0} n={1} s={0.8} /></g>
          <g transform="translate(744 1066) rotate(5)"><Art.EvidenceMarker x={0} y={0} n={2} s={0.74} /></g>
          <g transform="translate(752 1424) rotate(-4)"><Art.EvidenceMarker x={0} y={0} n={3} s={0.74} /></g>
          {/* question cards placed as the narration turns to identity and the missing money */}
          <g transform={`translate(${lerp(500, 520, q1)} ${lerp(1440, 1370, q1) + qWob}) rotate(${lerp(-18, 8, q1)}) scale(${lerp(0.45, 1.08, q1)})`} opacity={q1}>
            <rect x={-90} y={-96} width={180} height={192} rx={10} fill="#000000" opacity={0.3} transform="translate(8 10)" />
            <rect x={-90} y={-96} width={180} height={192} rx={10} fill="#efd06e" stroke="#17242e" strokeWidth={8} />
            <text x={0} y={52} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={176} fill="#17242e">?</text>
          </g>
          <g transform={`translate(${lerp(790, 804, q2)} ${lerp(1178, 1124, q2) - qWob}) rotate(${lerp(16, -9, q2)}) scale(${lerp(0.4, 0.92, q2)})`} opacity={q2}>
            <rect x={-84} y={-88} width={168} height={176} rx={10} fill="#000000" opacity={0.3} transform="translate(8 10)" />
            <rect x={-84} y={-88} width={168} height={176} rx={10} fill="#e8c056" stroke="#17242e" strokeWidth={8} />
            <text x={0} y={46} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={160} fill="#17242e">?</text>
          </g>
          <g transform={`translate(404 1520) rotate(${lerp(12, -5, q3)}) scale(${lerp(0.4, 0.78, q3)})`} opacity={q3}>
            <rect x={-82} y={-86} width={164} height={172} rx={10} fill="#f0d77e" stroke="#17242e" strokeWidth={8} />
            <text x={0} y={44} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={150} fill="#17242e">?</text>
          </g>
          <ellipse cx={540} cy={1640} rx={240} ry={60} fill="url(#cd-spot)" opacity={0.3 * pulse} />
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-grain)" opacity={0.26} />
        </g>
      );
    },
  },

  // 38 — Cooper in shadow: he turns slightly and glances back
  {
    at: at(38),
    bg: "#0b1c24",
    pat: "none",
    cam: { z0: 1.02, z1: 1.085, px0: -6, px1: 6, py0: 6, py1: -8 },
    view: (t, f) => {
      const turn = ease(clamp01(t / 86));
      const sx = 0.78 + 0.24 * Math.sin(turn * Math.PI * 0.76);
      const glance = ease(clamp01((t - 74) / 26));
      const bodyX = lerp(494, 566, turn);
      const tilt = lerp(-5, 1, turn) + glance * 4.5;
      const lean = lerp(-2, 2, turn) - glance * 1.5;
      const pose = { face: "calm" as const, lean, tilt, la: [10, 22] as const, ra: [-8, 18] as const, ll: [8, 2] as const, rl: [-8, 2] as const, talk: 0 };
      return (
        <g>
          <rect x={-140} y={-120} width={1360} height={2140} fill="#0e2029" />
          {/* wall panels */}
          <rect x={-140} y={-120} width={1360} height={200} fill="#091820" />
          <path d="M-140 690 H1220 M-140 1470 H1220" stroke="#1f3a44" strokeWidth={6} opacity={0.7} />
          <rect x={-140} y={1450} width={1360} height={18} fill="#08151c" opacity={0.7} />
          {/* tall window with rain on the right */}
          <g>
            <rect x={766} y={214} width={338} height={820} rx={6} fill="#07141d" stroke="#527080" strokeWidth={12} />
            <rect x={784} y={232} width={302} height={784} fill="url(#cd-night)" />
            <Art.Stars f={f} count={8} opacity={0.35} />
            <line x1={934} y1={232} x2={934} y2={1016} stroke="#3c5565" strokeWidth={9} />
            <line x1={784} y1={634} x2={1086} y2={634} stroke="#3c5565" strokeWidth={9} />
            <g opacity={0.6}>
              <RainSlant f={f} opacity={0.5} count={12} />
            </g>
            <path d="M770 236 Q940 210 1104 238" stroke="#78909d" strokeWidth={8} fill="none" opacity={0.65} />
          </g>
          {/* warm light bars from blinds on the wall */}
          {[0, 1, 2, 3, 4].map((i) => (
            <path key={i} d={`M-140 ${820 + i * 96} L430 ${700 + i * 96} L430 ${736 + i * 96} L-140 ${856 + i * 96} Z`} fill="#d6a05a" opacity={0.1 + 0.03 * Math.sin(f * 0.04 + i)} />
          ))}
          <Art.LampCone x={180} y={20} w={620} h={1280} opacity={0.34} />
          {/* huge cast shadow on the wall */}
          <g opacity={0.46 * (0.85 + 0.15 * Math.sin(f * 0.05))} style={{ filter: "brightness(0) blur(3px)" }} transform={`translate(${212 + turn * 34} ${-112 - turn * 24})`}>
            <g transform={`translate(${bodyX} 1000) scale(${1.16 + turn * 0.05} ${1.03 + glance * 0.04}) translate(${-bodyX} -1000)`}>
              <Stick x={bodyX} y={2056} s={3.12} look={Art.LOOK_COOPER} f={f} pose={pose} />
            </g>
          </g>
          {/* soft key light pool behind him */}
          <ellipse cx={430} cy={1180} rx={420} ry={620} fill="url(#cd-spot)" opacity={0.2} />
          {/* Cooper close-up, body compressed on x to suggest a slow turn */}
          <g transform={`translate(${bodyX} 0) scale(${sx} 1) translate(${-bodyX} 0)`}>
            <Stick x={bodyX} y={2044 + Math.sin(f * 0.04) * 2} s={3.0} look={Art.LOOK_COOPER} f={f} pose={pose} />
          </g>
          {/* dust motes in the light */}
          {Array.from({ length: 12 }, (_, i) => {
            const p = ((i * 0.173 + f * 0.006) % 1);
            return <circle key={i} cx={120 + ((i * 179) % 680) + Math.sin(f * 0.03 + i) * 18} cy={1560 - p * 880} r={1.5 + (i % 3)} fill="#f0d59e" opacity={0.15 + 0.3 * Math.sin(p * Math.PI)} />;
          })}
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-grain)" opacity={0.28} />
        </g>
      );
    },
  },

  // 39 — Evidence bag under the lamp: glove turns the recovered ransom notes
  {
    at: at(39),
    bg: "#0d1b20",
    pat: "none",
    cam: { z0: 1.03, z1: 1.115, px0: -10, px1: 8, py0: 6, py1: -8 },
    view: (t, f) => {
      const turn = ease(clamp01(t / 112));
      const rot = lerp(-7, 5, turn) + Math.sin(f * 0.04) * 1.1;
      const y = 1000 + Math.sin(f * 0.046) * 5 - turn * 10;
      const pulse = 0.5 + 0.5 * Math.abs(Math.sin(f * 0.055));
      return (
        <g>
          <rect x={-140} y={-120} width={1360} height={2140} fill="#0b1a20" />
          {/* dim lab / evidence room backdrop */}
          <g opacity={0.55}>
            <rect x={-140} y={-120} width={1360} height={330} fill="#07141a" />
            <rect x={-140} y={300} width={1360} height={110} fill="#122931" />
            {[0, 1, 2, 3, 4].map((i) => (
              <rect key={i} x={-60 + i * 240} y={470} width={188} height={520} rx={8} fill="#0c2028" stroke="#25424c" strokeWidth={6} opacity={0.7} />
            ))}
            <text x={540} y={236} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={26} fill="#5e7b86" letterSpacing={6}>EVIDENCE STORAGE</text>
          </g>
          <Art.LampCone x={460} y={36} w={640} h={1320} opacity={0.55} />
          {/* table surface */}
          <path d="M-140 1410 Q260 1364 560 1400 T1220 1386 V1960 H-140 Z" fill="#2e2d28" />
          <path d="M-140 1410 Q260 1364 560 1400 T1220 1386" stroke="#78766a" strokeWidth={6} fill="none" opacity={0.45} />
          {Array.from({ length: 8 }, (_, i) => (
            <line key={i} x1={-100 + i * 180} y1={1434} x2={-200 + i * 180} y2={1920} stroke="#1a1915" strokeWidth={4} opacity={0.6} />
          ))}
          <ellipse cx={560} cy={1310} rx={330} ry={72} fill="#000000" opacity={0.42} />
          <Art.EvidenceMarker x={186} y={1492} n={1} s={1.28} />
          <g transform="translate(760 1562) rotate(-3)">
            <rect x={-188} y={-40} width={376} height={80} rx={6} fill="#e8dcc3" stroke="#17242c" strokeWidth={6} />
            <text x={0} y={-7} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={19} fill={Art.C.crimson} letterSpacing={2}>EVIDENCE · DO NOT REMOVE</text>
            <text x={0} y={20} textAnchor="middle" fontFamily={Art.SANS} fontWeight={600} fontSize={14} fill="#56616a" letterSpacing={1.5}>FBI SEATTLE · NORJAK</text>
          </g>
          {/* the bag with recovered notes, rotated under the lamp by a gloved hand */}
          <g transform={`translate(540 ${y}) rotate(${rot})`}>
            {/* plastic bag */}
            <rect x={-282} y={-340} width={564} height={664} rx={28} fill="#c9dce4" opacity={0.17} stroke="#dbe9ee" strokeWidth={7} />
            <rect x={-292} y={-352} width={584} height={54} rx={14} fill="#b8cbd3" opacity={0.34} stroke="#e3eff2" strokeWidth={5} />
            <line x1={-268} y1={-300} x2={268} y2={-300} stroke="#d9e8ee" strokeWidth={8} strokeDasharray="16 10" opacity={0.7} />
            <circle cx={0} cy={-328} r={13} fill="#0d1b20" stroke="#d4e2e7" strokeWidth={5} opacity={0.8} />
            {/* evidence label */}
            <g transform="translate(-14 -206)">
              <rect x={-172} y={-74} width={344} height={148} rx={8} fill="#efe5ce" stroke="#14222c" strokeWidth={7} />
              <text x={0} y={-26} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={50} fill={Art.C.crimson} letterSpacing={5}>EVIDENCE</text>
              <text x={0} y={12} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={20} fill="#243744" letterSpacing={2}>RANSOM NOTES · $5,800</text>
              <text x={0} y={40} textAnchor="middle" fontFamily={Art.SANS} fontWeight={600} fontSize={15} fill="#5c655e" letterSpacing={1.5}>RECOVERED 1980 · COLUMBIA RIVER</text>
              <text x={0} y={62} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={12} fill="#7b7665" letterSpacing={1.5}>CASE: D.B. COOPER / NORJAK</text>
            </g>
            {/* notes inside the bag */}
            <g transform="translate(-70 64) rotate(-11)">
              <BillLarge />
            </g>
            <g transform="translate(74 122) rotate(9)">
              <BillLarge />
            </g>
            <g transform="translate(-12 168) rotate(-2)">
              <BillLarge />
            </g>
            <g transform="translate(20 232) rotate(5)">
              <BillLarge />
            </g>
            <g transform="translate(38 -18) rotate(-6)">
              <BillLarge />
            </g>
            <rect x={-112} y={70} width={226} height={26} rx={4} fill="#d8c9a8" opacity={0.85} transform="rotate(3 0 84)" />
            <text x={2} y={90} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={17} fill="#37493c" letterSpacing={2} transform="rotate(3 0 84)">$5,800 · EVIDENCE</text>
            {/* plastic sheen */}
            <path d="M-246 -282 L-116 -282 L-206 268 L-260 198 Z" fill="#ffffff" opacity={0.11} />
            <path d="M-82 -282 L-52 -282 L-148 284 L-178 284 Z" fill="#ffffff" opacity={0.07} />
            <path d="M-236 290 Q0 336 244 288" stroke="#dce9ed" strokeWidth={7} fill="none" opacity={0.36} />
            <ellipse cx={-70} cy={-242} rx={150} ry={20} fill="#ffffff" opacity={0.07} />
            <path d="M-244 48 Q-180 78 -110 48 Q-40 18 30 50" stroke="#ffffff" strokeWidth={4} fill="none" opacity={0.16} />
            {/* gloved hand gripping the zip edge */}
            <g transform="translate(258 -318) rotate(-18)">
              <path d="M20 -52 L430 -380 L490 -330 L96 70 Z" fill="#1b3548" stroke="#09151d" strokeWidth={8} />
              <path d="M112 -111 L446 -338 L462 -310 L128 -84 Z" fill="#315a72" opacity={0.8} />
              <rect x={118} y={-141} width={78} height={148} rx={12} fill="#dfe9eb" opacity={0.55} transform="rotate(-35 157 -67)" />
              <g fill="#3f7a9e" stroke="#0a1b27" strokeWidth={6}>
                <ellipse cx={30} cy={4} rx={48} ry={62} transform="rotate(30 30 4)" />
                <rect x={-32} y={-56} width={78} height={30} rx={15} transform="rotate(14 -20 -40)" />
                <rect x={-26} y={-24} width={82} height={30} rx={15} transform="rotate(20 -10 -8)" />
                <rect x={-14} y={6} width={82} height={30} rx={15} transform="rotate(24 10 22)" />
                <rect x={6} y={32} width={72} height={28} rx={14} transform="rotate(30 32 46)" />
                <rect x={-32} y={-14} width={62} height={28} rx={14} transform="rotate(-32 -20 -2)" />
              </g>
              <path d="M10 -20 Q30 4 24 28" stroke="#2c607e" strokeWidth={5} fill="none" opacity={0.8} />
            </g>
            {/* creases & moving glint */}
            <circle cx={-196} cy={98 + Math.sin(f * 0.05) * 12} r={10} fill="#ffffff" opacity={0.3 * pulse} />
            <circle cx={192} cy={-60} r={7} fill="#ffffff" opacity={0.22} />
          </g>
          <Art.LampCone x={600} y={110} w={380} h={760} opacity={0.2} />
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-grain)" opacity={0.26} />
        </g>
      );
    },
  },

  // 40 — Wide dark river and forest: pushing toward the empty bend
  {
    at: at(40),
    bg: "#061012",
    pat: "none",
    cam: { z0: 1.02, z1: 1.16, px0: -10, px1: 10, py0: 20, py1: -30 },
    view: (t, f) => {
      const endFade = clamp01((t - 124) / 14);
      return (
        <g>
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-night)" />
          <Art.Stars f={f} count={28} opacity={0.34} />
          {/* moon and clouds */}
          <g>
            <circle cx={772} cy={338} r={160} fill="#c2d5dc" opacity={0.09} />
            <circle cx={772} cy={338} r={88} fill="#c7d6da" opacity={0.62} />
            <circle cx={806} cy={312} r={80} fill="#0a1a26" />
            <g opacity={0.82}>
              <Art.Cloud x={640 + Math.sin(f * 0.014) * 24} y={374} s={2.0} color="#142b3c" />
              <Art.Cloud x={960} y={270} s={1.6} color="#10263a" />
            </g>
          </g>
          {/* distant ridge and tree line */}
          <path d="M-140 900 L-20 846 L140 886 L310 822 L470 878 L650 836 L820 886 L1010 824 L1220 894 V1040 H-140 Z" fill="#0c2225" />
          <Art.ForestLayer f={f} y={978} scale={1.04} color="#0a2423" count={20} drift={4} opacity={0.95} />
          <Art.FogBand y={880} h={260} opacity={0.32} />
          {/* river: starts at the far bend and winds toward the viewer */}
          <path d="M508 926 C542 996 562 1040 540 1102 C508 1182 398 1214 300 1304 C180 1392 24 1482 -140 1564 V1960 H1220 V1522 C1050 1460 900 1380 780 1292 C680 1218 610 1152 592 1080 C580 1030 584 972 570 926 Z" fill="url(#cd-water-night)" />
          <path d="M508 926 C542 996 562 1040 540 1102 C508 1182 398 1214 300 1304 C180 1392 24 1482 -140 1564" stroke="#42636b" strokeWidth={7} fill="none" opacity={0.7} />
          <path d="M570 926 C584 972 580 1030 592 1080 C610 1152 680 1218 780 1292 C900 1380 1050 1460 1220 1522" stroke="#42636b" strokeWidth={7} fill="none" opacity={0.7} />
          {/* silver moon reflection path */}
          <path d="M540 960 Q560 1080 594 1200 Q630 1330 560 1480 Q500 1660 520 1900" stroke="#bad0db" strokeWidth={96} fill="none" opacity={0.1} filter="url(#cd-glow)" />
          <path d="M540 960 Q560 1080 594 1200 Q630 1330 560 1480 Q500 1660 520 1900" stroke="#d4e3e9" strokeWidth={18} fill="none" opacity={0.14} />
          {Array.from({ length: 34 }, (_, i) => {
            const q = i / 33;
            const yy = 946 + q * 940;
            const cx = 540 + Math.sin(q * 2.5 + 0.6) * 46 - q * 18;
            const width = 24 + q * 250;
            const xx = cx + Math.sin(i * 1.8 + f * 0.025) * width;
            const wl = (18 + q * 90) * (0.55 + 0.45 * Math.sin(i * 2.3 + f * 0.04));
            return <line key={i} x1={xx - wl} y1={yy + Math.sin(f * 0.03 + i) * 2} x2={xx + wl} y2={yy} stroke={i % 3 === 0 ? "#e2edf0" : "#acc7d4"} strokeWidth={2 + q * 4} opacity={(0.11 + 0.22 * Math.abs(Math.sin(i * 1.7 + f * 0.02))) * (1 - q * 0.25)} strokeLinecap="round" />;
          })}
          {/* banks and pine silhouettes */}
          <path d="M-140 1740 Q120 1490 300 1312 Q170 1440 40 1570 L-140 1620 Z" fill="#030d0d" />
          <path d="M1220 1700 Q1000 1470 786 1300 Q920 1430 1030 1560 L1220 1580 Z" fill="#030d0d" />
          <TreeLine
            items={[
              { x: -30, y: 1570, s: 2.35 },
              { x: 140, y: 1336, s: 1.5 },
              { x: 226, y: 1272, s: 1.08 },
              { x: 64, y: 1860, s: 3.05, color: "#020b0a" },
              { x: 326, y: 1190, s: 0.86 },
              { x: 1100, y: 1540, s: 2.4 },
              { x: 932, y: 1318, s: 1.52 },
              { x: 810, y: 1230, s: 1.1 },
              { x: 1036, y: 1840, s: 3.0, color: "#020b0a" },
              { x: 722, y: 1156, s: 0.8 },
            ]}
          />
          <g transform={`translate(${Math.sin(f * 0.02 + 1) * 30} 0)`}>
            <Art.FogBand y={1060} h={330} opacity={0.38} />
          </g>
          <g transform={`translate(${Math.sin(f * 0.016) * 42} 0)`}>
            <Art.FogBand y={1350} h={320} opacity={0.26} />
          </g>
          {/* reeds and dark foreground bank */}
          <path d="M-140 1800 Q140 1710 330 1780 T700 1782 T1220 1760 V1960 H-140 Z" fill="#020a0a" />
          {Array.from({ length: 22 }, (_, i) => {
            const x = -70 + i * 58 + ((i * 31) % 20);
            const h = 94 + (i % 5) * 26;
            const sway = Math.sin(f * 0.035 + i * 0.8) * 12;
            return <path key={i} d={`M${x} 1890 q${sway} ${-h * 0.6} ${sway + (i % 2 ? 16 : -12)} ${-h}`} stroke="#071a16" strokeWidth={6} fill="none" strokeLinecap="round" />;
          })}
          <RectFade opacity={endFade} color="#000000" amount={0.72} />
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-grain)" opacity={0.24} />
        </g>
      );
    },
  },

  // 41 — Last descent: a faint canopy and silhouette vanish into the black canopy
  {
    at: at(41),
    bg: "#051012",
    pat: "none",
    cam: { z0: 1.13, z1: 1.03, px0: 8, px1: -6, py0: -28, py1: 16 },
    view: (t, f) => {
      const p = ease(clamp01(t / 88));
      const fx = lerp(574, 462, p) + Math.sin(f * 0.03) * 11;
      const fy = lerp(534, 1014, p);
      const fs = lerp(0.64, 0.33, p);
      const fade = 1 - clamp01((t - 12) / 54);
      const lastLight = clamp01((t - 70) / 14) * 0.08;
      return (
        <g>
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-night)" />
          <Art.Stars f={f} count={24} opacity={0.38} />
          <g opacity={0.7}>
            <circle cx={838} cy={344} r={84} fill="#c2d2d8" opacity={0.55} />
            <circle cx={868} cy={318} r={76} fill="#091a27" />
          </g>
          {[0, 1, 2, 3].map((i) => (
            <Art.Cloud key={i} x={((i * 380 + f * 0.5) % 1540) - 220} y={560 + i * 120} s={2.35 - i * 0.18} color="#142c43" />
          ))}
          <Art.ForestLayer f={f} y={1440} scale={1.45} color="#0b2827" count={13} drift={4} opacity={0.95} />
          <g transform={`translate(${Math.sin(f * 0.02) * 20} 0)`}>
            <Art.FogBand y={1300} h={350} opacity={0.42} />
          </g>
          <g opacity={fade * 0.68}>
            <ParaFigure x={fx} cy={fy} s={fs} rot={lerp(-7, 4, p)} f={f} open={1} />
          </g>
          <Art.ForestLayer f={f} y={1710} scale={2.05} color="#061b1a" count={9} drift={5} />
          <g transform={`translate(${Math.sin(f * 0.022 + 0.7) * 26} 0)`}>
            <Art.FogBand y={1520} h={330} opacity={0.46} />
          </g>
          <Art.ForestLayer f={f} y={2020} scale={2.85} color="#020b0a" count={7} drift={2} />
          <ellipse cx={470} cy={1060} rx={220} ry={260} fill="#c4d8e0" opacity={lastLight} filter="url(#cd-glow)" />
          <RainSlant f={f} opacity={0.18} count={22} />
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-grain)" opacity={0.24} />
        </g>
      );
    },
  },

  // 42 — Rapid evidence flashes under the question
  {
    at: at(42),
    bg: "#050c13",
    pat: "none",
    cam: { z0: 1.025, z1: 1.09, px0: -10, px1: 10, shake: 3.2 },
    view: (t, f) => {
      const idx = Math.floor(Math.max(0, t - 4) / 8) % 4;
      const local = t < 4 ? t : (t - 4) % 8;
      const enter = clamp01(local / 7);
      const scale = 0.84 + 0.2 * easeOut(enter) + idx * 0.01;
      const flash = t < 4 ? 0.5 : 1 - clamp01(local / 3);
      const rot = [-4, 3, -3, 4][idx] + (1 - enter) * (idx % 2 ? 2.5 : -2.5);
      const ax = [0, -6, 8, -4][idx];
      const ay = 28 + [0, -12, 6, 4][idx];
      const strobe = Math.floor(t / 8) % 2 === 0;
      return (
        <g>
          <rect x={-140} y={-120} width={1360} height={2140} fill="#050d15" />
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-night)" opacity={0.55} />
          {/* stage light bars */}
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <rect key={i} x={70 + i * 160} y={-120} width={i % 2 === 0 ? 54 : 26} height={2160} fill={i % 2 === 0 ? (strobe ? "#e7b75c" : "#d4574e") : "#b8d4e1"} opacity={0.05 + 0.06 * Math.abs(Math.sin(f * 0.24 + i))} />
          ))}
          <StageFrames f={f} />
          {/* rotating light cone behind evidence */}
          <path d={`M${540 + Math.sin(f * 0.2) * 180} -120 L${800 + Math.sin(f * 0.2) * 120} -120 L1180 1960 L420 1960 Z`} fill="#bfd8e2" opacity={0.07} />
          <ellipse cx={540} cy={1240} rx={480} ry={520} fill="url(#cd-spot)" opacity={0.24} />
          {/* exhibit label */}
          <text x={70} y={1014} fontFamily={Art.SANS} fontWeight={800} fontSize={19} fill={Art.C.amber} letterSpacing={5} opacity={0.8}>
            EXHIBIT {String(idx + 1).padStart(2, "0")} / 04
          </text>
          <rect x={70} y={1030} width={164} height={4} fill={Art.C.amber} opacity={0.6} />
          {/* the flashing evidence */}
          <g transform={`translate(${540 + ax} ${1236 + ay}) rotate(${rot}) scale(${scale})`}>
            <rect x={-332} y={-360} width={664} height={720} rx={18} fill="#000000" opacity={0.35} transform="translate(18 20)" />
            <rect x={-332} y={-360} width={664} height={720} rx={18} fill="#0b1c28" opacity={0.6} />
            {idx === 0 ? <FlashLedger /> : idx === 1 ? <FlashMap /> : idx === 2 ? <FlashFile /> : <FlashBag />}
          </g>
          {/* flash bars/ streaks at cut points */}
          <g opacity={flash * 0.75}>
            {[0, 1, 2].map((i) => (
              <rect key={i} x={-140} y={620 + i * 430} width={1360} height={2 + i * 2} fill="#ffffff" opacity={0.45} />
            ))}
          </g>
          <StageSparks f={f} opacity={0.32 + 0.4 * flash} />
          {/* exposures / slams */}
          <rect x={-140} y={-120} width={1360} height={2140} fill="#fff5dd" opacity={flash * 0.5} />
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-grain)" opacity={0.24} />
        </g>
      );
    },
  },

  // 43 — Title build: light bars rise and evidence fragments drift through the dark stage
  {
    at: at(43),
    bg: "#030a11",
    pat: "none",
    cam: { z0: 1.025, z1: 1.115, px0: 0, px1: 0, py0: 18, py1: -16 },
    view: (t, f) => {
      const bars = 13;
      const finalPulse = 0.5 + 0.5 * Math.abs(Math.sin(f * 0.1));
      return (
        <g>
          <rect x={-140} y={-120} width={1360} height={2140} fill="#040c14" />
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-night)" opacity={0.5} />
          {/* stage glow */}
          <ellipse cx={540} cy={1020} rx={440} ry={620} fill="url(#cd-window-glow)" opacity={0.17} />
          <ellipse cx={540} cy={1070} rx={720} ry={780} fill="url(#cd-vignette)" opacity={0.8} />
          {/* rising light bars */}
          {Array.from({ length: bars }, (_, i) => {
            const center = 540;
            const gap = 34;
            const x = center + (i - (bars - 1) / 2) * gap * 2.15;
            const dist = Math.abs(i - (bars - 1) / 2);
            const target = 1140 - dist * 62 + (i % 3) * 60;
            const grow = easeOut(clamp01((t - i * 5) / 62));
            const h = target * grow;
            const w = i % 2 === 0 ? 14 : 8;
            const col = i === 6 ? "#f4c66d" : i % 3 === 0 ? "#d9e7ec" : i % 3 === 1 ? "#d89d4a" : "#7fa9c1";
            return (
              <g key={i} opacity={0.28 + 0.26 * grow}>
                <rect x={x - w - 8} y={1880 - h} width={w * 2 + 16} height={h} fill={col} opacity={0.26} filter="url(#cd-glow)" />
                <rect x={x - w / 2} y={1880 - h} width={w} height={h} fill={col} />
                <rect x={x - w / 2} y={1880 - h} width={w} height={Math.min(h, 160)} fill="#ffffff" opacity={0.42} />
                {h > 80 ? <circle cx={x} cy={1880 - h} r={4.5} fill="#fff6db" opacity={0.8} /> : null}
              </g>
            );
          })}
          {/* stage floor line and reflection */}
          <rect x={-140} y={1872} width={1360} height={12} fill="#b99255" opacity={0.2} />
          <rect x={-140} y={1884} width={1360} height={120} fill="url(#cd-fog)" opacity={0.24} />
          {/* drifting evidence fragments */}
          {Array.from({ length: 18 }, (_, i) => {
            const speed = 0.0085 + (i % 4) * 0.0018;
            const p = (i * 0.119 + t * speed) % 1;
            const spread = (230 + (i % 5) * 54) * (0.4 + p * 0.7);
            const x = 540 + Math.sin(i * 2.13 + p * 4.8 + t * 0.012) * spread;
            const y = lerp(1690, 344, p) + Math.sin(i * 1.7 + p * 7) * 34;
            const rot = i * 31 + t * (0.7 + (i % 5) * 0.24) + p * 160;
            const s = 0.32 + (i % 4) * 0.13 + p * 0.08;
            const op = Math.sin(p * Math.PI) * (0.26 + (i % 3) * 0.14);
            return <Fragment key={i} i={i} x={x} y={y} rot={rot} s={s} op={op} />;
          })}
          {/* sweeping beam */}
          <path d={`M${-160 + (t * 8) % 900} 1920 L${-40 + (t * 8) % 900} 1920 L${300 + (t * 8) % 900} 0 L${140 + (t * 8) % 900} 0 Z`} fill="#dfeaf0" opacity={0.045} />
          <ellipse cx={540} cy={1100} rx={360} ry={110} fill="#e2b463" opacity={0.1 + finalPulse * 0.09} filter="url(#cd-glow)" />
          {/* impact ring near the end */}
          {t > 96 ? (
            <g opacity={clamp01((t - 96) / 12)}>
              <ellipse cx={540} cy={1380} rx={lerp(120, 560, clamp01((t - 96) / 30))} ry={lerp(30, 130, clamp01((t - 96) / 30))} fill="none" stroke={Art.C.gold} strokeWidth={4} opacity={0.34 * (1 - clamp01((t - 112) / 20))} />
            </g>
          ) : null}
          <StageSparks f={f} opacity={0.46} />
          <StageFrames f={f} />
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-grain)" opacity={0.24} />
        </g>
      );
    },
  },

  // 44 — Final title card backdrop: quiet hold, slow drift, forest horizon
  {
    at: at(44),
    bg: "#040c10",
    pat: "none",
    cam: { z0: 1.01, z1: 1.07, px0: -8, px1: 8, py0: 8, py1: -8 },
    view: (t, f) => {
      const fadeIn = clamp01(t / 22);
      const fadeOut = clamp01((t - 196) / 20);
      const veil = Math.max(1 - fadeIn, fadeOut) * 0.96;
      return (
        <g>
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-night)" />
          <Art.Stars f={f} count={34} opacity={0.4} />
          {/* low moon glow behind thin cloud */}
          <circle cx={790} cy={362} r={188} fill="#b9ccd5" opacity={0.08} />
          <circle cx={790} cy={362} r={86} fill="#c1d0d5" opacity={0.5} />
          <circle cx={818} cy={338} r={78} fill="#0a1b28" />
          {[0, 1, 2].map((i) => (
            <Art.Cloud key={i} x={((i * 420 + f * 0.35) % 1620) - 240} y={440 + i * 120} s={2.1 - i * 0.2} color="#132a3e" />
          ))}
          {/* warm horizon glow */}
          <ellipse cx={540} cy={1370} rx={700} ry={230} fill="#d89d55" opacity={0.11} filter="url(#cd-glow)" />
          <ellipse cx={540} cy={1390} rx={460} ry={100} fill="#f0c57b" opacity={0.11} filter="url(#cd-glow)" />
          <Art.ForestLayer f={f} y={1390} scale={1.26} color="#0e2928" count={14} drift={3} opacity={0.84} />
          <g transform={`translate(${Math.sin(f * 0.014) * 30} 0)`}>
            <Art.FogBand y={1280} h={340} opacity={0.4} />
          </g>
          <Art.ForestLayer f={f} y={1620} scale={1.95} color="#071b1a" count={10} drift={4} opacity={0.95} />
          <Art.ForestLayer f={f} y={1950} scale={2.8} color="#020b0a" count={7} drift={2} />
          <g transform={`translate(${Math.sin(f * 0.018 + 0.8) * 36} 0)`}>
            <Art.FogBand y={1530} h={360} opacity={0.34} />
          </g>
          {/* rising embers in the light */}
          {Array.from({ length: 18 }, (_, i) => {
            const p = ((i * 0.141 + f * 0.004) % 1);
            return <circle key={i} cx={180 + ((i * 211) % 720) + Math.sin(f * 0.025 + i) * 22} cy={1660 - p * 740} r={1.5 + (i % 3) * 1.1} fill={i % 3 === 0 ? Art.C.gold : "#dfe8eb"} opacity={0.14 + 0.4 * Math.sin(p * Math.PI)} />;
          })}
          {/* lone distant parachute silhouette, barely visible */}
          <g opacity={0.14}>
            <ParaFigure x={710} cy={1010} s={0.28} rot={2} f={f} open={1} />
          </g>
          <Art.Rain f={f} opacity={0.1} count={16} />
          <rect x={-140} y={-120} width={1360} height={2140} fill="#000000" opacity={veil} />
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-grain)" opacity={0.24} />
        </g>
      );
    },
  },
];

const RectFade: React.FC<{ readonly opacity: number; readonly color: string; readonly amount: number }> = ({ opacity, color, amount }) => (
  <rect x={-140} y={-120} width={1360} height={2140} fill={color} opacity={opacity * amount} />
);
