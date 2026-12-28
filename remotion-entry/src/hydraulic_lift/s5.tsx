import React from "react";
import { useCurrentFrame } from "remotion";
import { LiftRig, SceneHeader, Sparkle, Tag, WorkshopBg } from "./art";
import { C, FONT_STACK, RIG, backOut, clamp, easeOut, pop, ramp, rigState } from "./theme";

const RT = FONT_STACK;

const StepCard: React.FC<{
  x: number;
  y: number;
  at: number;
  frame: number;
  n: string;
  title: string;
  sub: string;
  accent: string;
  icon: "push" | "water" | "rise";
}> = ({ x, y, at, frame, n, title, sub, accent, icon }) => {
  const p = backOut(frame, at, at + 14);
  const op = ramp(frame, at, at + 4);
  return (
    <g transform={`translate(${x} ${y + (1 - p) * 28}) scale(${0.9 + 0.1 * p})`} opacity={op}>
      <rect x={-158} y={-70} width={316} height={144} rx={26} fill="#FFF7E7" stroke={accent} strokeWidth={5} />
      <rect x={-158} y={-70} width={316} height={12} rx={6} fill={accent} opacity={0.9} />
      <circle cx={-118} cy={-16} r={22} fill={accent} />
      <text x={-118} y={-7} textAnchor="middle" fontFamily={RT} fontWeight={700} fontSize={26} fill="#FFFFFF">
        {n}
      </text>
      <text x={-82} y={-6} fontFamily={RT} fontWeight={700} fontSize={title.length > 9 ? 25 : 30} fill={C.ink} letterSpacing={0.4}>
        {title}
      </text>
      <text x={-130} y={34} fontFamily={RT} fontWeight={600} fontSize={21} fill={C.inkSoft}>
        {sub}
      </text>
      <g transform={title.length > 9 ? "translate(126 0) scale(0.82)" : "translate(118 0)"}>
        {icon === "push" ? (
          <g>
            <rect x={-24} y={-12} width={40} height={24} rx={8} fill="none" stroke={accent} strokeWidth={5} />
            <path d="M -12 0 L 30 0 M 20 -9 L 31 0 L 20 9" fill="none" stroke={accent} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ) : icon === "water" ? (
          <g>
            <path d="M 0 -24 C 16 -2 20 8 20 16 C 20 28 10 34 0 34 C -10 34 -20 28 -20 16 C -20 8 -16 -2 0 -24 Z" fill={accent} opacity={0.85} />
            <circle cx={-6} cy={14} r={4} fill="#FFFFFF" opacity={0.7} />
          </g>
        ) : (
          <g>
            <path d="M 0 22 L 0 -22 M -13 -8 L 0 -23 L 13 -8" fill="none" stroke={accent} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
            <path d="M -24 26 L 24 26" stroke={accent} strokeWidth={5} strokeLinecap="round" opacity={0.65} />
          </g>
        )}
      </g>
    </g>
  );
};

export const S5Connect: React.FC = () => {
  const f = useCurrentFrame();
  const rigIn = easeOut(f, 34, 56);
  const tubeDraw = ramp(f, 62, 98, false);
  const outOp = ramp(f, 74, 86);
  const outSlide = easeOut(f, 78, 122);
  const outputOffsetX = (1 - outSlide) * 190;
  const connect = pop(f, 104, 14) * (0.55 + 0.45 * Math.sin(clamp((f - 112) / 56) * Math.PI));
  const demoT = ramp(f, 132, 170);
  const state = rigState(demoT);
  const flow = ramp(f, 130, 146);
  const popTag = pop(f, 108, 14);
  const sliderTag = pop(f, 96, 14) * (1 - ramp(f, 122, 134));
  const demoTag = pop(f, 134, 14);

  return (
    <g>
      <WorkshopBg />
      <SceneHeader n="05" title="CONNECT EVERYTHING" />

      <StepCard x={198} y={318} at={6} frame={f} n="1" title="PUSH" sub="input syringe" accent={C.water} icon="push" />
      <StepCard x={540} y={318} at={20} frame={f} n="2" title="WATER MOVES" sub="through the tube" accent={C.teal} icon="water" />
      <StepCard x={882} y={318} at={34} frame={f} n="3" title="LIFT RISES" sub="output pushes slider" accent={C.orange} icon="rise" />

      <path d="M 365 318 L 372 318 M 713 318 L 720 318" stroke={C.inkSoft} strokeWidth={5} strokeLinecap="round" opacity={ramp(f, 30, 42)} />

      <g opacity={rigIn} transform={`translate(0 ${(1 - rigIn) * 46})`}>
        <LiftRig
          state={state}
          frame={f}
          showBase
          showPlatform={false}
          showCar={false}
          inputOpacity={1}
          outputOpacity={outOp}
          outputOffsetX={outputOffsetX}
          tubeOpacity={1}
          tubeDraw={tubeDraw}
          flow={flow * 0.9}
          highlightConnection={connect}
        />
      </g>

      <g opacity={sliderTag}>
        <Tag x={806} y={872} text="ATTACH TO SLIDER" tone="orange" fontSize={29} scale={0.86 + 0.14 * pop(f, 96, 14)} />
        <path d={`M 806 908 Q 780 944 ${state.sliderX + 26} ${RIG.baseY - 12}`} stroke={C.orange} strokeWidth={5} strokeLinecap="round" strokeDasharray="3 10" opacity={0.9} />
        <circle cx={state.sliderX + 20} cy={RIG.baseY - 2} r={8} fill={C.orange} stroke="#FFFFFF" strokeWidth={3.5} />
      </g>

      <g opacity={popTag * (1 - ramp(f, 122, 132))}>
        <Tag x={530} y={548} text="ONE TUBE CONNECTS BOTH SYRINGES" tone="light" fontSize={31} />
      </g>

      <g opacity={demoTag}>
        <rect x={250} y={440} width={552} height={92} rx={28} fill="#FFF7E7" stroke={C.teal} strokeWidth={5} />
        <text x={526} y={478} textAnchor="middle" fontFamily={RT} fontWeight={700} fontSize={28} fill={C.ink}>
          PUSH THE WATER — WATCH IT TRANSFER
        </text>
        <text x={526} y={512} textAnchor="middle" fontFamily={RT} fontWeight={600} fontSize={23} fill={C.teal}>
          fluid going in = fluid coming out
        </text>
      </g>

      <Sparkle x={132} y={456} size={20} opacity={0.35 + 0.3 * Math.sin(f / 6)} rot={f * 2} />
      <Sparkle x={956} y={476} size={24} opacity={0.35 + 0.3 * Math.sin(f / 7 + 1)} rot={-f * 2} />
      <Sparkle x={920} y={1138} size={16} opacity={0.3 + 0.3 * Math.sin(f / 5)} rot={f * 3} />
    </g>
  );
};
