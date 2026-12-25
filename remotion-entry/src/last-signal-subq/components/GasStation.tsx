import React from "react";
import { flicker } from "../lib/anim";

const GROUND = 1290;

const Pump: React.FC<{ x: number; frame: number; seed: number }> = ({ x, frame, seed }) => {
  const screen = 0.55 + 0.35 * Math.abs(Math.sin(frame * 0.11 + seed));
  return (
    <g transform={`translate(${x} 0)`}>
      <rect x={-13} y={GROUND - 20} width={26} height={20} fill="#080b0b" />
      <rect x={-29} y={GROUND - 176} width={58} height={160} rx={10} fill="#1e2724" stroke="#050707" strokeWidth={3} />
      <rect x={-21} y={GROUND - 162} width={42} height={56} rx={5} fill="#0c1211" />
      <rect x={-16} y={GROUND - 156} width={32} height={35} rx={3} fill="#8fb99a" opacity={screen} />
      <text x={0} y={GROUND - 130} textAnchor="middle" fill="#132019" fontSize={9} fontFamily="DejaVu Sans Mono, monospace">
        {`0${Math.round(screen * 9)}.${Math.round(screen * 90)}`}
      </text>
      <circle cx={0} cy={GROUND - 88} r={13} fill="#101615" stroke="#3b4842" strokeWidth={2} />
      <path d={`M 29 ${GROUND - 130} Q 58 ${GROUND - 116} 54 ${GROUND - 58} L 38 ${GROUND - 52}`} stroke="#070909" strokeWidth={7} fill="none" strokeLinecap="round" />
      <rect x={32} y={GROUND - 60} width={18} height={26} rx={4} fill="#070909" />
      <ellipse cx={0} cy={GROUND + 8} rx={64} ry={12} fill="#000000" opacity={0.5} />
    </g>
  );
};

export const GasStation: React.FC<{ frame: number; lit?: boolean; red?: boolean }> = ({
  frame,
  lit = true,
  red = false,
}) => {
  const lampA = lit ? flicker(frame, 1) : 0.08;
  const lampB = lit ? flicker(frame, 7) : 0.08;
  const lampC = lit ? flicker(frame, 13) : 0.08;
  const signFlicker = lit ? flicker(frame, 21) : 0.15;
  const windowGlow = lit ? 0.62 + flicker(frame, 5) * 0.3 : 0.12;

  return (
    <g>
      <defs>
        <linearGradient id="reflectFade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <mask id="reflectionMask">
          <rect x={-300} y={GROUND} width={1680} height={630} fill="url(#reflectFade)" />
        </mask>
      </defs>

      <g id="stationCore">
        <g>
          <rect x={630} y={920} width={360} height={372} fill="url(#storeGrad)" stroke="#050807" strokeWidth={5} />
          <path d="M 612 930 L 810 842 L 1008 930 Z" fill="#151b18" stroke="#050807" strokeWidth={4} />
          <rect x={652} y={952} width={314} height={28} fill="#222b27" />
          <text x={809} y={972} textAnchor="middle" fill="#9fa99b" fontSize={16} letterSpacing={4} fontFamily="DejaVu Sans Mono, monospace">
            LAST CHANCE
          </text>
          <g>
            <rect x={666} y={1010} width={126} height={128} fill="#111b17" stroke="#3c4c40" strokeWidth={4} />
            <rect x={674} y={1018} width={110} height={112} fill="url(#windowGrad)" opacity={windowGlow} />
            <rect x={704} y={1018} width={5} height={112} fill="#101713" opacity={0.8} />
            <rect x={674} y={1068} width={110} height={5} fill="#101713" opacity={0.8} />
            <path d="M 680 1118 L 680 1060 L 700 1060 L 700 1118 Z M 716 1118 L 716 1042 L 736 1042 L 736 1118 Z M 752 1118 L 752 1075 L 772 1075 L 772 1118 Z" fill="#0c1210" opacity={0.8} />
            <rect x={808} y={1010} width={102} height={220} fill="#0a0d0c" stroke="#303b35" strokeWidth={3} />
            <rect x={818} y={1020} width={82} height={142} fill="#93aa8a" opacity={windowGlow * 0.45} />
            <rect x={818} y={1172} width={82} height={8} fill="#303b35" />
            <circle cx={902} cy={1180} r={4} fill="#c5b06d" />
            <path d="M 818 1040 L 900 1040 M 818 1070 L 900 1070 M 818 1100 L 900 1100" stroke="#18221c" strokeWidth={4} opacity={0.6} />
          </g>
          <rect x={630} y={1262} width={360} height={28} fill="#0b0f0d" />
          <rect x={932} y={1078} width={22} height={54} rx={3} fill="#361b17" stroke="#0c0807" strokeWidth={3} />
          <text x={943} y={1112} textAnchor="middle" fill="#ff6b52" fontSize={17} fontWeight="bold" fontFamily="DejaVu Sans Mono, monospace" opacity={lit ? 0.9 : 0.2}>
            OPEN
          </text>
        </g>

        <g>
          <rect x={268} y={808} width={584} height={31} fill="url(#canopyGrad)" stroke="#050706" strokeWidth={4} />
          <path d="M 248 808 L 872 808 L 838 778 L 282 778 Z" fill="#252b28" stroke="#050706" strokeWidth={3} />
          <rect x={300} y={839} width={524} height={16} fill="#080b0a" />
          <rect x={310} y={855} width={22} height={435} fill="#2c3430" />
          <rect x={758} y={855} width={22} height={435} fill="#2c3430" />
          <rect x={306} y={855} width={30} height={16} fill="#0a0d0b" />
          <rect x={754} y={855} width={30} height={16} fill="#0a0d0b" />
          {[
            { x: 396, y: 822, opacity: lampA },
            { x: 554, y: 822, opacity: lampB },
            { x: 712, y: 822, opacity: lampC },
          ].map((lamp, index) => (
            <g key={index}>
              <circle cx={lamp.x} cy={lamp.y} r={112} fill="url(#lampGlow)" opacity={lamp.opacity * 0.5} />
              <rect x={lamp.x - 35} y={lamp.y - 9} width={70} height={13} rx={5} fill="#e9f6d1" opacity={lamp.opacity} filter="url(#glowTight)" />
            </g>
          ))}
        </g>

        <Pump x={398} frame={frame} seed={2} />
        <Pump x={570} frame={frame} seed={11} />

        <g>
          <rect x={116} y={548} width={18} height={742} fill="#252b28" />
          <rect x={88} y={500} width={78} height={126} fill="#151b18" stroke="#3d4842" strokeWidth={4} />
          <rect x={96} y={510} width={62} height={106} fill="#0b0f0d" stroke="#5b6b60" strokeWidth={2} />
          <text x={127} y={543} textAnchor="middle" fill="#d8e4cd" fontSize={18} letterSpacing={2} fontFamily="DejaVu Sans Mono, monospace" opacity={signFlicker}>
            LAST
          </text>
          <text x={127} y={570} textAnchor="middle" fill="#d8e4cd" fontSize={18} letterSpacing={2} fontFamily="DejaVu Sans Mono, monospace" opacity={signFlicker}>
            STOP
          </text>
          <text x={127} y={601} textAnchor="middle" fill="#e05a46" fontSize={24} fontWeight="bold" letterSpacing={3} fontFamily="DejaVu Sans Mono, monospace" opacity={signFlicker}>
            GAS
          </text>
          <circle cx={127} cy={486} r={54} fill="url(#redGlow)" opacity={signFlicker * 0.5} />
        </g>

        <g stroke="#060808" strokeWidth={4} fill="none" opacity={0.9}>
          <path d="M 0 620 Q 280 660 470 610 Q 680 556 1080 642" />
          <path d="M 0 660 Q 300 700 520 650 Q 760 600 1080 690" />
          <path d="M 127 548 L 127 500" />
        </g>
      </g>

      <rect x={0} y={GROUND} width={1080} height={630} fill="url(#groundGrad)" />
      <rect x={0} y={GROUND} width={1080} height={630} fill="url(#asphaltDots)" />
      <g mask="url(#reflectionMask)" opacity={0.3} filter="url(#blur12)">
        <use href="#stationCore" transform={`translate(0 ${GROUND * 2}) scale(1 -1)`} />
      </g>
      <rect x={0} y={GROUND} width={1080} height={270} fill="url(#wetGrad)" opacity={0.45} />
      <g opacity={0.5}>
        <path d="M 0 1490 Q 220 1475 430 1502 T 1080 1482" stroke="#4b5b56" strokeWidth={8} fill="none" opacity={0.25} />
        <path d="M 500 1290 L 505 1550" stroke="#7f8a80" strokeWidth={4} strokeDasharray="34 42" opacity={0.25} />
        <path d="M 724 1620 Q 780 1600 840 1622 Q 790 1640 724 1620" fill="#15201e" opacity={0.65} />
        <path d="M 184 1710 Q 260 1688 330 1715 Q 260 1740 184 1710" fill="#101716" opacity={0.65} />
        <path d="M 860 1780 Q 930 1760 990 1784 Q 930 1810 860 1780" fill="#0d1312" opacity={0.6} />
      </g>
      <g opacity={red ? 0.72 : 0.18}>
        <ellipse cx={127} cy={GROUND + 20} rx={130} ry={44} fill="#b52c1f" filter="url(#blur24)" />
      </g>
      <ellipse cx={540} cy={GROUND + 30} rx={540} ry={48} fill="#000000" opacity={0.6} filter="url(#blur24)" />
    </g>
  );
};
