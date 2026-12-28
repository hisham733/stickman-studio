import React from "react";
import { useCurrentFrame } from "remotion";
import { Arrow, LiftRig, PressHand, SceneHeader, Sparkle, Tag, WorkshopBg } from "./art";
import { C, FONT_STACK, RIG, clamp, easeOut, pop, ramp, rigState } from "./theme";

const RT = FONT_STACK;

const Gauge: React.FC<{ t: number; frame: number }> = ({ t, frame }) => {
  const x = 884;
  const top = 616;
  const bottom = 892;
  const h = bottom - top;
  const fillH = Math.max(10, h * clamp(t));
  const pct = Math.round(clamp(t) * 100);
  return (
    <g opacity={ramp(frame, 14, 30)}>
      <rect x={x - 68} y={top - 68} width={156} height={352} rx={30} fill="#FFF7E7" stroke={C.cardEdge} strokeWidth={5} />
      <text x={x + 10} y={top - 32} textAnchor="middle" fontFamily={RT} fontWeight={700} fontSize={24} fill={C.ink} letterSpacing={1.6}>
        LIFT
      </text>
      <rect x={x - 17} y={top} width={54} height={h} rx={22} fill="#D8E9EE" stroke={C.glassEdge} strokeWidth={4.5} />
      <clipPath id="s7-gauge-clip">
        <rect x={x - 11} y={top + 6} width={42} height={h - 12} rx={17} />
      </clipPath>
      <g clipPath="url(#s7-gauge-clip)">
        <rect x={x - 12} y={bottom - fillH} width={44} height={fillH} fill="url(#hlTeal)" />
        <rect x={x - 8} y={bottom - fillH + 6} width={9} height={Math.max(0, fillH - 14)} rx={4.5} fill="#FFFFFF" opacity={0.42} />
      </g>
      {Array.from({ length: 6 }, (_, i) => (
        <line
          key={i}
          x1={x + 24}
          y1={bottom - (h * i) / 5}
          x2={x + 42}
          y2={bottom - (h * i) / 5}
          stroke={C.ink}
          strokeWidth={4}
          strokeLinecap="round"
          opacity={0.5}
        />
      ))}
      <rect x={x - 42} y={bottom + 18} width={104} height={48} rx={16} fill={C.ink} />
      <text x={x + 10} y={bottom + 51} textAnchor="middle" fontFamily={RT} fontWeight={700} fontSize={28} fill="#FFFFFF">
        {pct}%
      </text>
    </g>
  );
};

export const S7Test: React.FC = () => {
  const f = useCurrentFrame();
  const rigIn = ramp(f, 0, 10);
  const t = ramp(f, 30, 132);
  const state = rigState(t);
  const pushing = t > 0.005 && t < 0.995;
  const flow = ramp(f, 32, 48) * (0.55 + 0.45 * (1 - ramp(f, 132, 152)));
  const highlightSlider = pop(f, 46, 14) * (0.45 + 0.35 * Math.sin(f / 5));
  const highlightPivot = pop(f, 52, 14) * 0.55;

  const handIn = easeOut(f, 6, 26);
  const handOpacity = ramp(f, 6, 18);
  const handX = state.inputTailX - (1 - handIn) * 96;
  const press = pushing ? 0.45 + 0.45 * Math.sin(f / 3.2) : 0.35;

  const pushTag = pop(f, 24, 14) * (1 - ramp(f, 86, 104));
  const lifted = pop(f, 120, 18);
  const successOp = ramp(f, 120, 134);

  return (
    <g>
      <WorkshopBg />
      <SceneHeader n="07" title="TEST THE LIFT" />

      <g opacity={pushTag}>
        <Tag x={304} y={844} text="PRESS THE INPUT" tone="blue" fontSize={31} scale={0.86 + 0.14 * pushTag} />
        <Arrow x1={310} y1={880} x2={214} y2={930} color={C.waterDeep} width={6} opacity={0.85} />
      </g>

      <g opacity={rigIn} transform={`translate(0 ${(1 - rigIn) * 22})`}>
        <LiftRig
          state={state}
          frame={f}
          showBase
          showPlatform
          showCar
          carScale={0.94}
          wheelSpin={lerpNum(-160, 0, t)}
          inputOpacity={1}
          outputOpacity={1}
          tubeOpacity={1}
          tubeDraw={1}
          flow={flow}
          highlightSlider={highlightSlider}
          highlightPivot={highlightPivot}
          platformGlow={0.35 + 0.3 * Math.sin(f / 5) * (pushing ? 1 : 0)}
        />
      </g>

      <g transform={`translate(${handX} ${RIG.baseY}) scale(0.86) translate(${-handX} ${-RIG.baseY})`}>
        <PressHand tipX={handX} tipY={RIG.baseY} opacity={handOpacity} pressing={press} />
      </g>

      <Gauge t={t} frame={f} />

      <g opacity={successOp} transform={`translate(540 ${380 - (1 - lifted) * 24}) scale(${0.86 + 0.14 * lifted})`}>
        <rect x={-388} y={-57} width={776} height={112} rx={32} fill="#EAFBF1" stroke={C.green} strokeWidth={6} />
        <circle cx={-336} cy={-2} r={33} fill={C.green} />
        <path d="M -353 -2 L -340 12 L -316 -15" fill="none" stroke="#FFFFFF" strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
        <text x={-284} y={-5} fontFamily={RT} fontWeight={700} fontSize={38} fill={C.ink} letterSpacing={0.6}>
          IT'S LIFTING!
        </text>
        <text x={-284} y={31} fontFamily={RT} fontWeight={600} fontSize={24} fill="#1E7045">
          One syringe pushes, the other one lifts the load.
        </text>
      </g>

      <Sparkle x={162} y={590} size={24} opacity={0.3 + 0.35 * Math.sin(f / 6)} rot={f * 2} />
      <Sparkle x={980} y={500} size={26} opacity={0.3 + 0.35 * Math.sin(f / 7 + 1)} rot={-f * 2} />
      <Sparkle x={760} y={560} size={18} opacity={0.25 + 0.35 * Math.sin(f / 5)} rot={f * 3} />
      <Sparkle x={202} y={760} size={16} opacity={0.3 + 0.3 * Math.sin(f / 5 + 2)} rot={-f * 3} />
    </g>
  );
};

function lerpNum(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}
