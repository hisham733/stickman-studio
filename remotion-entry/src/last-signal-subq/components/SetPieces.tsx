import React from "react";
import { Adam } from "./Adam";
import { Backdrop } from "./Backdrop";
import { flicker, hash } from "../lib/anim";

const mono = "DejaVu Sans Mono, monospace";
const serif = "DejaVu Serif, serif";

export const Rain: React.FC<{ frame: number; count?: number; opacity?: number }> = ({ frame, count = 70, opacity = 0.3 }) => (
  <g opacity={opacity} stroke="#b8cbc7" strokeWidth={1.2}>
    {Array.from({ length: count }, (_, index) => {
      const x = (hash(index * 3.1) * 1200 - 60 + frame * (2 + hash(index) * 3)) % 1200;
      const y = (hash(index * 7.7) * 1920 + frame * (18 + hash(index * 2) * 14)) % 1920;
      return <path key={index} d={`M ${x} ${y} l -7 28`} opacity={0.25 + hash(index * 5) * 0.55} />;
    })}
  </g>
);

export const ForestRoad: React.FC<{ frame: number; headlights?: boolean; brake?: boolean; carX?: number }> = ({
  frame,
  headlights = true,
  brake = false,
  carX = 430,
}) => (
  <g>
    <Backdrop frame={frame} horizon={948} mist={1.3} parallax={1.15} />
    <rect y={930} width={1080} height={990} fill="#070b0a" />
    <path d="M 496 926 L 590 926 L 1490 1920 L -390 1920 Z" fill="#0c1010" />
    <path d="M 520 930 L 566 930 L 710 1920 L 300 1920 Z" fill="#141918" opacity={0.55} />
    <path d="M 543 930 L 543 1920" stroke="#a39b70" strokeWidth={5} strokeDasharray="35 48" opacity={0.35} />
    <path d="M 430 1100 L 660 1100 M 340 1320 L 760 1320 M 200 1620 L 920 1620" stroke="#6c746b" strokeWidth={3} opacity={0.18} />
    <path d="M 0 980 Q 250 960 410 1000 T 1080 990" stroke="#68756c" strokeWidth={3} fill="none" opacity={0.2} />
    <g opacity={0.8}>
      <path d="M 0 780 Q 180 880 230 1110 L 0 1180 Z" fill="#010403" />
      <path d="M 1080 740 Q 900 870 860 1100 L 1080 1180 Z" fill="#010403" />
    </g>
    {headlights && (
      <g>
        <path d={`M ${carX - 75} 1565 L ${carX - 430} 1010 L ${carX - 110} 1010 Z`} fill="#e8ffd5" opacity={0.055} filter="url(#blur24)" />
        <path d={`M ${carX + 75} 1565 L ${carX + 430} 1010 L ${carX + 110} 1010 Z`} fill="#e8ffd5" opacity={0.045} filter="url(#blur24)" />
        <ellipse cx={carX} cy={1450} rx={300} ry={170} fill="#dfffc9" opacity={0.035} filter="url(#blur24)" />
      </g>
    )}
    <Rain frame={frame} />
    <g fill="#0b0f0e" opacity={0.75}>
      <path d="M 0 1520 L 140 1490 L 92 1600 L 0 1640 Z" />
      <path d="M 1080 1480 L 930 1460 L 980 1590 L 1080 1620 Z" />
    </g>
    {brake && <ellipse cx={carX} cy={1600} rx={210} ry={70} fill="#ff2a1c" opacity={0.18} filter="url(#blur24)" />}
  </g>
);

export const CarExterior: React.FC<{ frame: number; x: number; y: number; scale?: number; brake?: boolean }> = ({
  frame,
  x,
  y,
  scale = 1,
  brake = false,
}) => {
  const wheel = frame * 0.12;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx={0} cy={40} rx={250} ry={36} fill="#000" opacity={0.6} filter="url(#blur12)" />
      <path d="M -230 0 Q -190 -86 -50 -94 L 120 -86 Q 210 -58 246 0 L 226 42 L -212 42 Z" fill="#050708" stroke="#222a28" strokeWidth={4} />
      <path d="M -88 -82 L 30 -80 L 112 -48 L -150 -46 Z" fill="#15201e" opacity={0.85} />
      <path d="M -70 -72 L 18 -70 L 84 -46 L -128 -44 Z" fill="#0b1110" />
      <path d="M -190 -20 L 210 -20" stroke="#2b3532" strokeWidth={3} opacity={0.8} />
      <g transform={`translate(-142 34) rotate(${wheel})`}>
        <circle r={37} fill="#020303" stroke="#2e3532" strokeWidth={8} />
        <path d="M -24 0 L 24 0 M 0 -24 L 0 24" stroke="#4a524e" strokeWidth={4} />
      </g>
      <g transform={`translate(150 34) rotate(${wheel})`}>
        <circle r={37} fill="#020303" stroke="#2e3532" strokeWidth={8} />
        <path d="M -24 0 L 24 0 M 0 -24 L 0 24" stroke="#4a524e" strokeWidth={4} />
      </g>
      <ellipse cx={232} cy={8} rx={24} ry={13} fill="#ebffd6" filter="url(#glowTight)" />
      <ellipse cx={-228} cy={8} rx={18} ry={11} fill={brake ? "#ff3224" : "#68120d"} filter={brake ? "url(#glowTight)" : undefined} />
    </g>
  );
};

export const CarInterior: React.FC<{ frame: number; phoneGlow?: boolean; rearMirrorFigure?: boolean }> = ({
  frame,
  phoneGlow = true,
  rearMirrorFigure = false,
}) => (
  <g>
    <rect width={1080} height={1920} fill="#040807" />
    <g>
      <rect x={40} y={80} width={1000} height={1010} rx={40} fill="#07100f" stroke="#1b2421" strokeWidth={5} />
      <path d="M 80 1010 L 430 980 L 540 430 L 760 430 L 870 980 L 1000 1010 L 1000 1080 L 80 1080 Z" fill="#0b1312" />
      <g>
        <rect x={65} y={100} width={950} height={890} fill="#06100e" />
        <Backdrop frame={frame} horizon={720} mist={0.65} parallax={1.8} moon={false} />
        <path d="M 450 700 L 610 700 L 920 990 L 130 990 Z" fill="#0a0f0e" />
        <path d="M 510 720 L 550 720 L 610 990 L 430 990 Z" fill="#151a18" opacity={0.6} />
        <path d="M 535 720 L 535 990" stroke="#9a9369" strokeWidth={4} strokeDasharray="22 34" opacity={0.3} />
        <Rain frame={frame} count={35} opacity={0.2} />
        <FogBand frame={frame} y={760} />
      </g>
      <path d="M 0 1080 Q 230 990 540 1000 Q 850 990 1080 1080 L 1080 1320 L 0 1320 Z" fill="#090d0c" />
      <path d="M 0 1110 Q 260 1040 540 1048 Q 830 1040 1080 1110" stroke="#1d2421" strokeWidth={8} fill="none" />
      <ellipse cx={540} cy={1320} rx={245} ry={150} fill="none" stroke="#1b211f" strokeWidth={34} />
      <ellipse cx={540} cy={1320} rx={205} ry={116} fill="#050807" />
      <path d="M 540 1204 L 540 1436 M 424 1320 L 656 1320" stroke="#2a312e" strokeWidth={12} opacity={0.8} />
      <rect x={745} y={1130} width={180} height={100} rx={9} fill="#080c0b" stroke="#222b27" strokeWidth={3} />
      <rect x={760} y={1144} width={150} height={64} rx={4} fill="#18372e" opacity={0.55} />
      <text x={835} y={1185} textAnchor="middle" fill="#9fe0c0" fontSize={24} fontFamily={mono} opacity={0.8}>FM 88.1</text>
      <rect x={170} y={1120} width={190} height={120} rx={8} fill="#080c0b" stroke="#222b27" strokeWidth={3} />
      <circle cx={222} cy={1162} r={24} fill="#0c1714" stroke="#31413a" strokeWidth={3} />
      <circle cx={300} cy={1162} r={24} fill="#0c1714" stroke="#31413a" strokeWidth={3} />
      <path d="M 222 1162 L 232 1150 M 300 1162 L 290 1154" stroke="#9ecab4" strokeWidth={3} />
      <g transform="translate(540 220)">
        <rect x={-92} y={-48} width={184} height={84} rx={10} fill="#050807" stroke="#29322e" strokeWidth={4} />
        <rect x={-80} y={-36} width={160} height={60} rx={5} fill="#14221d" opacity={0.7} />
        {rearMirrorFigure && <g opacity={0.9} transform="translate(0 18) scale(0.22)"><Adam frame={frame} x={0} y={0} pose="double" expression="blank" /></g>}
      </g>
    </g>
    {phoneGlow && <ellipse cx={760} cy={1080} rx={230} ry={270} fill="url(#phoneGlow)" opacity={0.32} filter="url(#blur24)" />}
  </g>
);

export const CarInteriorForeground: React.FC = () => (
  <g>
    <path d="M 0 1190 Q 260 1128 540 1136 Q 820 1128 1080 1190 L 1080 1920 L 0 1920 Z" fill="#090d0c" />
    <path d="M 0 1224 Q 260 1164 540 1172 Q 820 1164 1080 1224" stroke="#1d2421" strokeWidth={8} fill="none" />
    <path d="M 300 1390 A 242 148 0 0 1 780 1390" stroke="#1b211f" strokeWidth={30} fill="none" />
    <path d="M 540 1246 L 540 1538" stroke="#262d2a" strokeWidth={15} opacity={0.8} />
    <path d="M 424 1390 L 656 1390" stroke="#262d2a" strokeWidth={12} opacity={0.8} />
    <path d="M 390 1180 L 650 1530" stroke="#151b18" strokeWidth={18} opacity={0.75} />
    <rect x={745} y={1250} width={180} height={100} rx={9} fill="#080c0b" stroke="#222b27" strokeWidth={3} />
    <rect x={760} y={1264} width={150} height={64} rx={4} fill="#18372e" opacity={0.5} />
    <text x={835} y={1305} textAnchor="middle" fill="#9fe0c0" fontSize={22} fontFamily={mono} opacity={0.72}>FM 88.1</text>
  </g>
);

const FogBand: React.FC<{ frame: number; y: number }> = ({ frame, y }) => (
  <g opacity={0.35} filter="url(#blur12)">
    <ellipse cx={540 + Math.sin(frame * 0.02) * 120} cy={y} rx={620} ry={65} fill="url(#fogGrad)" />
    <ellipse cx={400 - frame * 0.6} cy={y + 90} rx={520} ry={45} fill="url(#fogGrad)" opacity={0.7} />
  </g>
);

export const PhoneProp: React.FC<{
  frame: number;
  x: number;
  y: number;
  scale?: number;
  mode?: "unknown" | "ended" | "incoming" | "dead" | "call" | "son";
  rotate?: number;
}> = ({ frame, x, y, scale = 1, mode = "unknown", rotate = -8 }) => {
  const pulse = 0.55 + Math.abs(Math.sin(frame * 0.22)) * 0.35;
  const buzz = Math.sin(frame * 2.5) * 4;
  const caller = mode === "son" ? "UNKNOWN" : mode === "incoming" ? "INCOMING" : "UNKNOWN CALLER";
  return (
    <g transform={`translate(${x + buzz} ${y}) rotate(${rotate}) scale(${scale})`}>
      <ellipse cx={0} cy={0} rx={250} ry={320} fill="url(#phoneGlow)" opacity={0.4 * pulse} filter="url(#blur24)" />
      <rect x={-130} y={-245} width={260} height={490} rx={34} fill="#030506" stroke="#59666a" strokeWidth={5} />
      <rect x={-116} y={-229} width={232} height={458} rx={20} fill="#0a1417" />
      <rect x={-116} y={-229} width={232} height={458} rx={20} fill="#93d8e5" opacity={0.13 + pulse * 0.08} />
      {mode === "unknown" && (
        <g>
          <text x={0} y={-168} textAnchor="middle" fill="#e2f8fa" fontSize={20} letterSpacing={3} fontFamily={mono}>UNKNOWN</text>
          <text x={0} y={-134} textAnchor="middle" fill="#80aeb7" fontSize={13} letterSpacing={2} fontFamily={mono}>{caller}</text>
          <circle cx={0} cy={-40} r={46 + Math.sin(frame * 0.25) * 12} fill="none" stroke="#b9eaf0" strokeWidth={2} opacity={0.3 + pulse * 0.3} />
          <circle cx={0} cy={-40} r={34} fill="#173139" stroke="#7cb8c2" strokeWidth={2} />
          <path d="M -10 -50 Q -17 -40 -5 -28 L 2 -33 L 1 -39 L -4 -38 Q -7 -42 -4 -46 L 1 -45 L 2 -51 Q -6 -55 -10 -50" fill="#d5f2f5" />
          <g transform="translate(0 132)">
            <circle cx={-48} cy={0} r={23} fill="#72251f" />
            <circle cx={48} cy={0} r={23} fill="#214b2b" />
            <path d="M -56 0 L -40 0" stroke="#f1d8d4" strokeWidth={4} />
            <path d="M 40 -8 L 56 8 M 56 -8 L 40 8" stroke="#d9f4dd" strokeWidth={4} />
          </g>
        </g>
      )}
      {mode === "ended" && (
        <g>
          <text x={0} y={-120} textAnchor="middle" fill="#d7e5e3" fontSize={21} letterSpacing={3} fontFamily={mono}>CALL ENDED</text>
          <path d="M -58 -40 Q 0 -10 58 -40" stroke="#7e9490" strokeWidth={3} fill="none" opacity={0.5} />
          <text x={0} y={20} textAnchor="middle" fill="#647875" fontSize={14} fontFamily={mono}>00:17</text>
          <g transform="translate(0 120)">
            <circle cx={0} cy={0} r={25} fill="#1d3d2b" />
            <path d="M -8 -10 L 8 10 M 8 -10 L -8 10" stroke="#bfe7cd" strokeWidth={4} />
          </g>
        </g>
      )}
      {mode === "incoming" && (
        <g>
          <text x={0} y={-140} textAnchor="middle" fill="#e2f8fa" fontSize={18} letterSpacing={2} fontFamily={mono}>INCOMING</text>
          <text x={0} y={-105} textAnchor="middle" fill="#80aeb7" fontSize={13} fontFamily={mono}>FOREST ROAD</text>
          <circle cx={0} cy={-15} r={38 + Math.sin(frame * 0.3) * 10} fill="none" stroke="#b9eaf0" strokeWidth={2} opacity={0.3} />
          <circle cx={0} cy={-15} r={28} fill="#173139" stroke="#7cb8c2" strokeWidth={2} />
          <g transform="translate(0 105)">
            <circle cx={-45} cy={0} r={22} fill="#72251f" />
            <circle cx={45} cy={0} r={22} fill="#214b2b" />
          </g>
        </g>
      )}
      {mode === "dead" && (
        <g>
          <text x={0} y={-100} textAnchor="middle" fill="#dce9e7" fontSize={22} letterSpacing={3} fontFamily={mono}>NO SIGNAL</text>
          <text x={0} y={-66} textAnchor="middle" fill="#77908d" fontSize={13} letterSpacing={1.5} fontFamily={mono}>LAST NETWORK LOST</text>
          {Array.from({ length: 14 }, (_, index) => (
            <rect key={index} x={-98 + ((index * 47 + frame * 13) % 180)} y={-40 + ((index * 67 + frame * 9) % 250)} width={12 + (index * 9) % 44} height={2 + index % 3} fill="#d6eef0" opacity={0.12 + (index % 4) * 0.06} />
          ))}
          <path d="M -55 20 L -28 -5 L 0 20 L 28 -5 L 55 20" stroke="#d6eef0" strokeWidth={3} fill="none" opacity={0.4} />
        </g>
      )}
      {mode === "call" && (
        <g>
          <text x={0} y={-140} textAnchor="middle" fill="#d9f3f5" fontSize={17} letterSpacing={2} fontFamily={mono}>CONNECTED</text>
          <text x={0} y={-110} textAnchor="middle" fill="#6d999d" fontSize={12} fontFamily={mono}>00:{String(Math.floor(frame / 30) + 17).padStart(2, "0")}</text>
          {Array.from({ length: 18 }, (_, index) => {
            const h = 20 + Math.abs(Math.sin(frame * 0.3 + index * 1.7)) * 105;
            return <rect key={index} x={-88 + index * 10} y={-10 - h / 2} width={5} height={h} rx={2} fill="#8ed4d9" opacity={0.45 + (index % 3) * 0.15} />;
          })}
          <g transform="translate(0 140)">
            <circle r={26} fill="#31181a" stroke="#8b4e4d" strokeWidth={2} />
            <path d="M -10 -10 Q -18 0 -5 12 L 3 7 L 1 0 L -5 1 Q -8 -4 -5 -8 L 1 -7 L 3 -14 Q -7 -19 -10 -10" fill="#e5cfcb" />
          </g>
        </g>
      )}
      {mode === "son" && (
        <g>
          <text x={0} y={-100} textAnchor="middle" fill="#e2f8fa" fontSize={20} letterSpacing={3} fontFamily={mono}>UNKNOWN</text>
          <text x={0} y={-64} textAnchor="middle" fill="#80aeb7" fontSize={13} fontFamily={mono}>CONNECTED</text>
          <text x={0} y={12} textAnchor="middle" fill="#d9e8e3" fontSize={30} fontFamily={serif}>1998</text>
          <text x={0} y={48} textAnchor="middle" fill="#78938a" fontSize={13} fontFamily={mono}>VOICE ORIGIN: UNKNOWN</text>
          {Array.from({ length: 12 }, (_, index) => (
            <rect key={index} x={-75 + index * 13} y={95} width={7} height={8 + Math.abs(Math.sin(frame * 0.4 + index)) * 34} fill="#89b8aa" opacity={0.5} />
          ))}
        </g>
      )}
      <rect x={-48} y={-226} width={96} height={13} rx={6} fill="#030506" />
    </g>
  );
};

export const StoreInterior: React.FC<{ frame: number; tv?: boolean }> = ({ frame, tv = false }) => {
  const lamp = flicker(frame, 8);
  return (
    <g>
      <rect width={1080} height={1920} fill="#080d0b" />
      <path d="M 0 260 L 1080 190 L 1080 1380 L 0 1380 Z" fill="#111813" />
      <path d="M 0 1380 L 1080 1380 L 1080 1920 L 0 1920 Z" fill="#050807" />
      <path d="M 70 260 L 70 1380 M 1000 220 L 1000 1380" stroke="#1d2822" strokeWidth={8} opacity={0.6} />
      <g>
        <rect x={80} y={520} width={330} height={470} fill="#151e19" stroke="#070b09" strokeWidth={6} />
        <rect x={96} y={536} width={298} height={438} fill="#0a0f0c" />
        {[0, 1, 2, 3, 4].map((row) => (
          <g key={row}>
            <rect x={104} y={560 + row * 78} width={282} height={13} fill="#26342b" />
            {[0, 1, 2, 3, 4, 5].map((col) => (
              <rect key={col} x={112 + col * 45} y={530 + row * 78} width={24} height={30} fill={["#66513f", "#435b4d", "#6b6740", "#4d3e3c"][(row + col) % 4]} opacity={0.75} />
            ))}
          </g>
        ))}
      </g>
      <g>
        <rect x={760} y={600} width={230} height={390} fill="#111914" stroke="#060a08" strokeWidth={5} />
        <rect x={778} y={618} width={194} height={350} fill="#08100c" />
        <rect x={790} y={640} width={170} height={8} fill="#26362c" />
        <rect x={790} y={686} width={170} height={8} fill="#26362c" />
        <rect x={790} y={732} width={170} height={8} fill="#26362c" />
        <rect x={800} y={620} width={24} height={20} fill="#5b4d3a" />
        <rect x={842} y={622} width={18} height={17} fill="#3f5648" />
        <rect x={878} y={620} width={28} height={21} fill="#6a6440" />
      </g>
      <g>
        <rect x={460} y={1020} width={430} height={45} fill="#1b241f" />
        <rect x={480} y={1065} width={30} height={250} fill="#141b17" />
        <rect x={840} y={1065} width={30} height={250} fill="#141b17" />
        <rect x={470} y={1315} width={410} height={28} fill="#080b09" />
        <rect x={630} y={920} width={88} height={100} rx={4} fill="#0a0d0b" stroke="#28332c" strokeWidth={3} />
        <rect x={642} y={932} width={64} height={76} fill="#9db5a1" opacity={0.16} />
        <circle cx={650} cy={1260} r={18} fill="#1c2621" stroke="#354238" strokeWidth={2} />
        <ellipse cx={650} cy={1244} rx={18} ry={5} fill="#080b09" />
      </g>
      <g opacity={lamp}>
        <rect x={430} y={118} width={220} height={12} rx={6} fill="#e7f7d8" filter="url(#glowTight)" />
        <circle cx={540} cy={124} r={180} fill="url(#lampGlow)" opacity={0.2} />
        <path d="M 540 130 L 300 1380 L 840 1380 Z" fill="#e7ffd5" opacity={0.026} />
      </g>
      {tv && (
        <g transform="translate(770 870)">
          <rect x={-130} y={-95} width={260} height={190} rx={14} fill="#0a0c0b" stroke="#2a322d" strokeWidth={5} />
          <rect x={-112} y={-77} width={224} height={150} rx={9} fill="#16241c" />
          <rect x={-112} y={-77} width={224} height={150} rx={9} fill="url(#scanlines)" opacity={0.8} />
          <rect x={-88} y={140} width={176} height={15} fill="#080a09" />
        </g>
      )}
      <rect x={0} y={1370} width={1080} height={14} fill="#020403" opacity={0.7} />
    </g>
  );
};

export const TVSet: React.FC<{ frame: number; mode?: "static" | "news" | "off"; x?: number; y?: number; scale?: number }> = ({
  frame,
  mode = "static",
  x = 540,
  y = 760,
  scale = 1,
}) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <rect x={-250} y={-190} width={500} height={380} rx={26} fill="#080b0a" stroke="#2b342f" strokeWidth={7} />
    <rect x={-226} y={-166} width={452} height={310} rx={18} fill="#07120d" />
    <g>
      {mode === "static" && (
        <g>
          <rect x={-216} y={-156} width={432} height={290} fill="#637a6b" opacity={0.4} />
          {Array.from({ length: 36 }, (_, index) => (
            <rect key={index} x={-216 + ((index * 79 + frame * 17) % 420)} y={-156 + ((index * 47 + frame * 11) % 280)} width={16 + (index * 13) % 70} height={2 + index % 4} fill="#d6eadb" opacity={0.25 + (index % 5) * 0.09} />
          ))}
        </g>
      )}
      {mode === "news" && (
        <g>
          <rect x={-216} y={-156} width={432} height={290} fill="#24332b" />
          <rect x={-216} y={-156} width={432} height={160} fill="#34463b" />
          <rect x={-180} y={-116} width={140} height={96} fill="#17211b" />
          <circle cx={-110} cy={-78} r={32} fill="#6f8173" />
          <path d="M -151 -38 Q -110 -84 -69 -38 Z" fill="#4b5a4f" />
          <text x={-18} y={-103} fill="#d6e3d4" fontSize={24} fontFamily={serif}>BREAKING NEWS</text>
          <text x={-18} y={-64} fill="#a9bdad" fontSize={14} fontFamily={mono}>FOREST ROAD</text>
          <rect x={-216} y={8} width={432} height={40} fill="#691a16" />
          <text x={0} y={35} textAnchor="middle" fill="#f0ddd5" fontSize={17} fontFamily={mono}>BODY FOUND - DRIVER: ADAM</text>
          <text x={0} y={86} textAnchor="middle" fill="#c9d9c9" fontSize={22} fontFamily={mono}>DEC 20 2026</text>
          <text x={0} y={116} textAnchor="middle" fill="#921f19" fontSize={16} fontFamily={mono}>TOMORROW</text>
        </g>
      )}
      {mode === "off" && <rect x={-216} y={-156} width={432} height={290} fill="#020504" />}
      <rect x={-216} y={-156} width={432} height={290} fill="url(#scanlines)" opacity={0.55} />
      <rect x={-216} y={-156} width={432} height={290} filter="url(#filmGrain)" opacity={0.3} />
    </g>
    <circle cx={228} cy={180} r={8} fill="#555" />
  </g>
);

export const CctvFeed: React.FC<{ frame: number; reveal?: number; turn?: number; smile?: number; mini?: boolean }> = ({
  frame,
  reveal = 0,
  turn = 0,
  smile = 0,
  mini = true,
}) => (
  <g>
    <rect width={800} height={500} fill="#4d6657" />
    <path d="M 0 130 L 800 118 L 800 0 L 0 0 Z" fill="#1c2b24" />
    <path d="M 0 500 L 220 220 L 650 220 L 800 500 Z" fill="#597161" />
    <path d="M 220 220 L 0 500 M 650 220 L 800 500" stroke="#2a3d31" strokeWidth={5} />
    <path d="M 0 290 L 800 290 M 0 370 L 800 370 M 0 445 L 800 445" stroke="#93a997" strokeWidth={2} opacity={0.2} />
    <g>
      <rect x={66} y={155} width={260} height={92} fill="#263a30" />
      <rect x={74} y={163} width={244} height={76} fill="#718c79" opacity={0.3} />
      <path d="M 90 170 L 90 232 M 124 170 L 124 232 M 158 170 L 158 232 M 192 170 L 192 232 M 226 170 L 226 232 M 260 170 L 260 232 M 294 170 L 294 232" stroke="#31473a" strokeWidth={4} />
      <rect x={508} y={145} width={230} height={112} fill="#263a30" />
      <rect x={516} y={153} width={214} height={96} fill="#6e8775" opacity={0.24} />
      <path d="M 540 162 L 540 242 M 580 162 L 580 242 M 620 162 L 620 242 M 660 162 L 660 242 M 700 162 L 700 242" stroke="#31473a" strokeWidth={4} />
    </g>
    <rect x={320} y={250} width={160} height={105} fill="#2b352f" stroke="#142019" strokeWidth={4} />
    <g transform={`translate(355 430)`}>
      <Adam frame={frame} x={0} y={0} scale={0.39} pose="back" expression="calm" />
    </g>
    <g opacity={reveal} transform={`translate(520 430)`}>
      <Adam frame={frame + 8} x={0} y={0} scale={0.45 + reveal * 0.04} pose="double" expression={smile > 0.45 ? "grin" : "blank"} glitch={smile > 0.25} />
    </g>
    <g opacity={turn} transform="translate(360 430)">
      <Adam frame={frame + 3} x={0} y={0} scale={0.4} pose="look" expression="grin" />
    </g>
    <rect width={800} height={500} fill="url(#scanlines)" opacity={0.7} />
    <rect width={800} height={500} filter="url(#filmGrain)" opacity={0.55} />
    {mini && (
      <g>
        <circle cx={30} cy={30} r={7} fill="#e54836" />
        <text x={46} y={37} fill="#e6efe5" fontSize={18} fontFamily={mono}>REC</text>
        <text x={770} y={37} textAnchor="end" fill="#e6efe5" fontSize={18} fontFamily={mono}>CAM 03 02:17:{String(frame % 60).padStart(2, "0")}</text>
      </g>
    )}
  </g>
);

export const MonitorWall: React.FC<{ frame: number; reveal?: number; turn?: number; smile?: number; blackout?: number }> = ({
  frame,
  reveal = 0,
  turn = 0,
  smile = 0,
  blackout = 0,
}) => (
  <g>
    <rect width={1080} height={1920} fill="#050807" />
    <path d="M 0 300 L 1080 240 L 1080 1380 L 0 1380 Z" fill="#0f1511" />
    <g opacity={1 - blackout}>
      <g transform="translate(130 390) scale(0.44)">
        <rect width={800} height={500} fill="#030504" stroke="#27332c" strokeWidth={16} />
        <CctvFeed frame={frame + 20} reveal={0} />
      </g>
      <g transform="translate(525 300) scale(0.68)">
        <rect width={800} height={500} fill="#030504" stroke="#27332c" strokeWidth={12} />
        <CctvFeed frame={frame} reveal={reveal} turn={turn} smile={smile} />
      </g>
      <g transform="translate(120 810) scale(0.4)">
        <rect width={800} height={500} fill="#030504" stroke="#27332c" strokeWidth={16} />
        <CctvFeed frame={frame + 40} reveal={0} />
      </g>
    </g>
    <g opacity={blackout}>
      {[0, 1, 2, 3].map((index) => (
        <g key={index} transform={`translate(${110 + (index % 2) * 470} ${330 + Math.floor(index / 2) * 430})`}>
          <rect width={430} height={300} rx={10} fill="#010202" stroke="#151a17" strokeWidth={8} />
          <path d="M 30 270 Q 210 170 400 270" stroke="#07110c" strokeWidth={3} fill="none" opacity={0.5} />
        </g>
      ))}
      <g transform="translate(540 1180) scale(1.8)" opacity={0.24}>
        <Adam frame={frame} x={0} y={0} pose="double" expression="grin" glitch />
      </g>
    </g>
    <rect y={1370} width={1080} height={550} fill="#070b09" />
    <rect y={1340} width={1080} height={32} fill="#1b231e" />
    <rect x={140} y={1440} width={800} height={38} fill="#151c18" />
  </g>
);

export const Staircase: React.FC<{ frame: number }> = ({ frame }) => {
  const swing = Math.sin(frame * 0.05) * 8;
  return (
    <g>
      <rect width={1080} height={1920} fill="#040706" />
      <path d="M 0 0 L 300 0 L 300 1920 L 0 1920 Z" fill="#0a0e0c" />
      <path d="M 1080 0 L 760 0 L 760 1920 L 1080 1920 Z" fill="#090c0a" />
      <path d="M 300 0 L 760 0 L 760 1920 L 300 1920 Z" fill="#070a08" />
      {Array.from({ length: 9 }, (_, index) => {
        const y = 260 + index * 175;
        const inset = index * 16;
        return (
          <g key={index}>
            <rect x={300 + inset} y={y} width={460 - inset * 2} height={38} fill="#1a201c" />
            <rect x={300 + inset} y={y + 38} width={460 - inset * 2} height={137} fill="#070b09" />
            <path d={`M ${300 + inset} ${y} L ${300 + inset} ${y + 38}`} stroke="#303a33" strokeWidth={4} />
            <path d={`M ${760 - inset} ${y} L ${760 - inset} ${y + 38}`} stroke="#303a33" strokeWidth={4} />
          </g>
        );
      })}
      <g transform={`translate(${540 + swing} 120)`}>
        <path d="M 0 0 L 0 260" stroke="#1c221f" strokeWidth={5} />
        <circle cx={0} cy={288} r={38} fill="url(#lampGlow)" opacity={0.8} />
        <circle cx={0} cy={288} r={13} fill="#f1ffcf" filter="url(#glowTight)" />
      </g>
      <g opacity={0.12}>
        <path d="M 540 130 L 320 1920 L 760 1920 Z" fill="#e7ffd5" />
      </g>
      <g transform="translate(540 1660)">
        <rect x={-170} y={-250} width={340} height={420} fill="#0a0d0b" stroke="#2a302c" strokeWidth={8} />
        <rect x={-150} y={-230} width={300} height={380} fill="#111713" />
        <path d="M -150 -230 L 150 -230" stroke="#3c463f" strokeWidth={9} />
        <circle cx={112} cy={-40} r={8} fill="#7a6b49" />
        <rect x={-70} y={-190} width={140} height={16} fill="#5f1713" opacity={0.65} />
        <text x={0} y={-178} textAnchor="middle" fill="#d9b6aa" fontSize={12} fontFamily={mono}>NO EXIT</text>
      </g>
      <FogBand frame={frame} y={1500} />
    </g>
  );
};

const DATES = ["1974", "1989", "1998", "2007", "2016", "2026", "1981", "1993", "2001", "2012", "2021", "TOMORROW"];

export const PhoneRoom: React.FC<{ frame: number; close?: boolean }> = ({ frame, close = false }) => (
  <g>
    <rect width={1080} height={1920} fill="#060908" />
    <path d="M 0 180 L 1080 120 L 1080 1400 L 0 1400 Z" fill="#101612" />
    {!close &&
      Array.from({ length: 24 }, (_, index) => {
        const col = index % 4;
        const row = Math.floor(index / 4);
        const x = 100 + col * 235;
        const y = 240 + row * 185;
        const live = index === 9;
        return (
          <g key={index} transform={`translate(${x} ${y})`}>
            <rect x={-62} y={-78} width={124} height={118} rx={8} fill="#141b17" stroke="#2a332d" strokeWidth={3} />
            <rect x={-52} y={-67} width={104} height={36} rx={3} fill="#07100b" />
            <text x={0} y={-41} textAnchor="middle" fill={live ? "#c8f2c6" : "#6b8b74"} fontSize={17} fontFamily={mono} opacity={live ? 0.7 + Math.abs(Math.sin(frame * 0.3)) * 0.3 : 0.8}>
              {live ? "RING" : DATES[index]}
            </text>
            <path d="M -40 14 Q -20 2 0 14 L 5 25 L -6 30 Q -32 24 -54 4 L -48 -6 L -37 -1 Z" fill="#1b2420" stroke="#46544b" strokeWidth={2} />
            <path d="M 8 14 Q 28 2 48 14" stroke="#1b2420" strokeWidth={15} fill="none" />
            <path d="M 46 4 Q 58 -18 66 -12" stroke="#1b2420" strokeWidth={6} fill="none" />
            {live && <circle cx={0} cy={-58} r={78 + Math.sin(frame * 0.3) * 10} fill="none" stroke="#b7e8b5" strokeWidth={2} opacity={0.22} />}
          </g>
        );
      })}
    {close &&
      Array.from({ length: 6 }, (_, index) => {
        const x = 130 + (index % 3) * 390;
        const y = 350 + Math.floor(index / 3) * 450;
        return (
          <g key={index} transform={`translate(${x} ${y}) scale(1.6)`}>
            <rect x={-62} y={-78} width={124} height={118} rx={8} fill="#141b17" stroke="#2a332d" strokeWidth={3} />
            <rect x={-52} y={-67} width={104} height={36} rx={3} fill="#07100b" />
            <text x={0} y={-41} textAnchor="middle" fill="#89a995" fontSize={16} fontFamily={mono}>{DATES[index * 2]}</text>
            <path d="M -40 14 Q -20 2 0 14 L 5 25 L -6 30 Q -32 24 -54 4 L -48 -6 L -37 -1 Z" fill="#1b2420" stroke="#46544b" strokeWidth={2} />
          </g>
        );
      })}
    <g opacity={0.8}>
      {Array.from({ length: 9 }, (_, index) => (
        <path key={index} d={`M ${80 + index * 120} 1400 Q ${200 + index * 90} 900 ${300 + index * 70} 1400`} stroke="#1b2620" strokeWidth={5} fill="none" />
      ))}
    </g>
    <rect y={1400} width={1080} height={520} fill="#050706" />
    <FogBand frame={frame} y={1480} />
  </g>
);

export const PhotoWall: React.FC<{ frame: number; close?: boolean }> = ({ frame, close = false }) => (
  <g>
    <rect width={1080} height={1920} fill="#080a08" />
    <path d="M 0 180 L 1080 130 L 1080 1420 L 0 1420 Z" fill="#171a14" />
    {!close &&
      Array.from({ length: 10 }, (_, index) => {
        const x = 100 + (index % 5) * 190;
        const y = 260 + Math.floor(index / 5) * 260;
        const big = index === 7;
        return (
          <g key={index} transform={`translate(${x} ${y})`}>
            <rect x={-70} y={-90} width={140} height={170} fill="#0c0d0a" stroke={big ? "#7d6c4b" : "#33352c"} strokeWidth={big ? 6 : 4} />
            <rect x={-58} y={-78} width={116} height={134} fill={big ? "#5f553b" : "#26291f"} />
            {big ? (
              <g>
                <rect x={-50} y={-68} width={100} height={94} fill="#716447" />
                <path d="M -50 14 L -14 -20 L 50 14 Z" fill="#3a3c2b" />
                <path d="M -2 10 L -2 -18" stroke="#161710" strokeWidth={5} />
                <circle cx={-2} cy={-26} r={7} fill="#e7ddc3" />
                <text x={0} y={44} textAnchor="middle" fill="#c9b98e" fontSize={14} fontFamily={mono}>1998</text>
              </g>
            ) : (
              <g opacity={0.6}>
                <circle cx={0} cy={-20} r={13} fill="#8c8a73" />
                <path d="M -30 50 L 0 -4 L 30 50 Z" fill="#474a3a" />
              </g>
            )}
          </g>
        );
      })}
    {close && (
      <g transform="translate(540 780)">
        <rect x={-360} y={-500} width={720} height={860} fill="#0c0d0a" stroke="#826f4d" strokeWidth={14} />
        <rect x={-330} y={-470} width={660} height={760} fill="#6f6245" />
        <rect x={-305} y={-445} width={610} height={650} fill="#8a7956" opacity={0.65} />
        <g transform="translate(0 80) scale(1.25)">
          <path d="M -270 180 L -160 40 L -80 180 Z M -90 180 L 20 10 L 130 180 Z M 110 180 L 210 50 L 300 180 Z" fill="#34382a" />
          <rect x={-150} y={100} width={300} height={100} fill="#3d3e2d" />
          <path d="M -180 100 L 0 30 L 180 100 Z" fill="#292b1e" />
          <rect x={-100} y={120} width={200} height={65} fill="#4b4a33" />
          <rect x={-120} y={80} width={240} height={18} fill="#2b2c1e" />
          <circle cx={0} cy={168} r={17} fill="#e9dfc5" />
          <path d="M -13 206 L 0 184 L 13 206 L 0 250 Z" fill="#181a13" />
        </g>
        <text x={0} y={330} textAnchor="middle" fill="#d7c79c" fontSize={40} fontFamily={serif}>1998</text>
        <text x={0} y={372} textAnchor="middle" fill="#a4926c" fontSize={16} letterSpacing={5} fontFamily={mono}>LAST STOP - FOREST ROAD</text>
        <rect x={-330} y={-470} width={660} height={760} filter="url(#filmGrain)" opacity={0.4} />
      </g>
    )}
    <rect y={1400} width={1080} height={520} fill="#070907" />
    <ellipse cx={540} cy={1500} rx={460} ry={80} fill="#000" opacity={0.5} filter="url(#blur24)" />
    <FogBand frame={frame} y={1500} />
  </g>
);

export const DoorProp: React.FC<{ frame: number; knock?: number; open?: number }> = ({ frame, knock = 0, open = 0 }) => {
  const impact = knock > 0 ? Math.abs(Math.sin(frame * 1.7)) * knock : 0;
  return (
    <g transform={`translate(${impact * 8} 0)`}>
      <rect width={1080} height={1920} fill="#050706" />
      <path d="M 0 240 L 1080 180 L 1080 1920 L 0 1920 Z" fill="#101511" />
      <g transform="translate(540 1050)">
        <rect x={-285} y={-520} width={570} height={1040} fill="#0a0d0b" stroke="#252d27" strokeWidth={12} />
        <g transform={`translate(${open * 190} 0)`}>
          <rect x={-260} y={-495} width={520} height={990} fill="#161c17" stroke="#080a09" strokeWidth={6} />
          <rect x={-220} y={-455} width={440} height={910} fill="#101611" stroke="#2c352e" strokeWidth={4} />
          <path d="M -220 -330 L 220 -330 M -220 -160 L 220 -160 M -220 10 L 220 10 M -220 180 L 220 180 M -220 350 L 220 350" stroke="#1d251f" strokeWidth={6} />
          <circle cx={175} cy={20} r={16} fill="#6a5f45" stroke="#2a261c" strokeWidth={4} />
          <rect x={-80} y={-390} width={160} height={22} fill="#5d1612" opacity={0.7} />
          <text x={0} y={-373} textAnchor="middle" fill="#d6a99e" fontSize={13} fontFamily={mono}>NO EXIT</text>
        </g>
        <g opacity={0.8}>
          <rect x={-300} y={-545} width={600} height={22} fill="#252d27" />
          <rect x={-300} y={467} width={600} height={22} fill="#252d27" />
        </g>
      </g>
      {knock > 0 && (
        <g opacity={knock * 0.8} stroke="#d7e3d9" strokeWidth={3}>
          <path d="M 300 930 Q 240 980 300 1030 M 260 900 Q 180 980 260 1060" fill="none" />
          <path d="M 780 930 Q 840 980 780 1030 M 820 900 Q 900 980 820 1060" fill="none" />
        </g>
      )}
      <FogBand frame={frame} y={1560} />
    </g>
  );
};

export const Dust: React.FC<{ frame: number; count?: number }> = ({ frame, count = 40 }) => (
  <g fill="#dce7da">
    {Array.from({ length: count }, (_, index) => (
      <circle
        key={index}
        cx={(hash(index * 3.7) * 1080 + Math.sin(frame * 0.02 + index) * 24) % 1080}
        cy={(hash(index * 8.1) * 1500 + Math.cos(frame * 0.015 + index) * 18) % 1500}
        r={0.7 + hash(index * 2.3) * 2}
        opacity={0.08 + hash(index * 4.1) * 0.22}
      />
    ))}
  </g>
);
