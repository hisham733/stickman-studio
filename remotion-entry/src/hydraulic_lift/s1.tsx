import React from "react";
import { useCurrentFrame } from "remotion";
import {
  CardboardStackIcon,
  SceneHeader,
  Sparkle,
  SyringeArt,
  Tag,
  ToyCar,
  WoodStripsIcon,
  WorkshopBg,
} from "./art";
import { C, FONT_STACK, backOut, bob, pop, ramp } from "./theme";

const RT = FONT_STACK;

const MaterialCard: React.FC<{
  cx: number;
  cy: number;
  at: number;
  frame: number;
  label: string;
  accent: string;
  rot?: number;
  children: React.ReactNode;
}> = ({ cx, cy, at, frame, label, accent, rot = 0, children }) => {
  const p = backOut(frame, at, at + 16);
  const op = ramp(frame, at, at + 4);
  const lift = (1 - p) * 40 + bob(frame, 3.2, 75, cx * 0.01);
  const tilt = rot + Math.sin((frame - at) / 85 + cx) * 0.8;
  return (
    <g transform={`translate(${cx} ${cy + lift}) rotate(${tilt}) scale(${0.92 + 0.08 * p})`} opacity={op}>
      <rect x={-217} y={-108} width={434} height={224} rx={33} fill="#0A1B24" opacity={0.16} />
      <rect x={-220} y={-115} width={440} height={230} rx={34} fill="#FFF7E7" stroke={C.cardEdge} strokeWidth={5} />
      <rect x={-209} y={-104} width={418} height={208} rx={26} fill="none" stroke="#F1D9B6" strokeWidth={3} />
      <circle cx={-174} cy={-71} r={16} fill={accent} stroke="#FFFFFF" strokeWidth={4} opacity={0.95} />
      <circle cx={-174} cy={-71} r={6} fill="#FFFFFF" opacity={0.75} />
      <g transform="translate(0 -6)">{children}</g>
      <text x={0} y={84} textAnchor="middle" fontFamily={RT} fontWeight={700} fontSize={32} fill={C.ink} letterSpacing={1.4}>
        {label}
      </text>
    </g>
  );
};

const TUBING_COIL =
  "M -128 24 C -128 -54 12 -66 30 -18 C 47 28 124 20 116 -20 C 109 -52 26 -51 19 -15 C 12 24 -52 43 -82 14 C -102 -8 -40 -37 -6 -14";

export const S1Materials: React.FC = () => {
  const f = useCurrentFrame();
  const counter = pop(f, 96, 14);
  return (
    <g>
      <WorkshopBg />
      <SceneHeader n="01" title="GATHER MATERIALS" />
      {counter > 0 ? (
        <g opacity={counter}>
          <Tag x={882} y={136} text="6 SIMPLE ITEMS" tone="teal" fontSize={26} />
        </g>
      ) : null}

      <MaterialCard cx={285} cy={360} at={8} frame={f} label="CARDBOARD" accent={C.card} rot={-1.4}>
        <CardboardStackIcon x={0} y={4} scale={0.58} frame={f} />
      </MaterialCard>
      <MaterialCard cx={795} cy={360} at={22} frame={f} label="WOODEN STRIPS" accent={C.wood} rot={1.3}>
        <WoodStripsIcon x={0} y={0} scale={0.62} />
      </MaterialCard>
      <MaterialCard cx={285} cy={640} at={36} frame={f} label="2 SYRINGES" accent={C.water} rot={1.1}>
        <g transform="translate(6 0) scale(0.66)">
          <SyringeArt x={-122} y={-27} w={172} h={52} fill={0.68} rodLen={58} uid="s1-sy-a" showTicks={false} />
          <SyringeArt x={-76} y={32} w={172} h={52} fill={0.82} rodLen={58} uid="s1-sy-b" showTicks={false} />
        </g>
      </MaterialCard>
      <MaterialCard cx={795} cy={640} at={50} frame={f} label="CLEAR TUBING" accent={C.tealLight} rot={-1.2}>
        <g>
          <path d={TUBING_COIL} fill="none" stroke={C.glassEdge} strokeWidth={30} strokeLinecap="round" />
          <path d={TUBING_COIL} fill="none" stroke="#EAF9FD" strokeWidth={22} strokeLinecap="round" />
          <path d={TUBING_COIL} fill="none" stroke="url(#hlWaterH)" strokeWidth={11} strokeLinecap="round" />
          <circle cx={-128} cy={24} r={10} fill="url(#hlMetal)" stroke={C.ink} strokeWidth={3.5} />
          <circle cx={-6} cy={-14} r={10} fill="url(#hlMetal)" stroke={C.ink} strokeWidth={3.5} />
        </g>
      </MaterialCard>
      <MaterialCard cx={285} cy={920} at={64} frame={f} label="WATER" accent={C.water} rot={-1.0}>
        <g>
          <path d="M -63 -62 L -48 -82 L 48 -82 L 63 -62 Z" fill="#F0FBFE" opacity={0.55} stroke={C.glassEdge} strokeWidth={5} strokeLinejoin="round" />
          <rect x={-63} y={-62} width={126} height={124} rx={18} fill="url(#hlPlastic)" stroke={C.glassEdge} strokeWidth={5.5} />
          <clipPath id="s1-cup-clip">
            <rect x={-58} y={-57} width={116} height={114} rx={14} />
          </clipPath>
          <g clipPath="url(#s1-cup-clip)">
            <rect x={-60} y={2} width={120} height={60} fill="url(#hlFlatWater)" />
            <path
              d={`M -62 ${4 + Math.sin(f / 5) * 2} Q -30 ${-3 + Math.sin(f / 6) * 3} 0 4 T 62 4 L 62 16 L -62 16 Z`}
              fill="#8FE0F8"
              opacity={0.85}
            />
            <circle cx={-22} cy={26 + Math.sin(f / 7) * 2} r={5} fill="#E6FAFF" opacity={0.75} />
            <circle cx={22} cy={38 + Math.cos(f / 6) * 2} r={4} fill="#E6FAFF" opacity={0.65} />
            <circle cx={6} cy={18} r={3} fill="#FFFFFF" opacity={0.6} />
          </g>
          <path d="M -44 -46 L -44 28" stroke="#FFFFFF" strokeWidth={7} opacity={0.55} strokeLinecap="round" />
          <path d="M 78 -98 q 14 12 0 24 q -14 -12 0 -24 M -82 -108 q 11 10 0 20 q -11 -10 0 -20" fill="#7FD9F5" stroke={C.waterDeep} strokeWidth={3.5} />
        </g>
      </MaterialCard>
      <MaterialCard cx={795} cy={920} at={78} frame={f} label="TOY CAR" accent={C.orange} rot={1.2}>
        <ToyCar cx={0} bottomY={62} scale={0.72} />
      </MaterialCard>

      <Sparkle x={80} y={268} size={22} opacity={0.5 + 0.4 * Math.sin(f / 8)} rot={f * 2} />
      <Sparkle x={1010} y={792} size={24} opacity={0.5 + 0.4 * Math.sin(f / 9 + 1)} rot={-f * 2} />
      <Sparkle x={540} y={1040} size={16} opacity={0.45 + 0.35 * Math.sin(f / 7)} rot={f} />
    </g>
  );
};
