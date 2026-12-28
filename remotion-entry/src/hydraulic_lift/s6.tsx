import React from "react";
import { useCurrentFrame } from "remotion";
import { LiftRig, SceneHeader, Sparkle, Tag, WorkshopBg } from "./art";
import { C, FONT_STACK, clamp, easeOut, lerp, pop, ramp, rigState } from "./theme";

const RT = FONT_STACK;

export const S6Assembly: React.FC = () => {
  const f = useCurrentFrame();
  const rigIn = ramp(f, 0, 10);
  const drop = easeOut(f, 14, 58);
  const platformOffsetY = lerp(-292, 0, drop);
  const platformOpacity = ramp(f, 8, 18);
  const platformGlow = Math.sin(clamp((f - 94) / 62) * Math.PI) * 0.9;

  const roll = easeOut(f, 76, 120);
  const carOpacity = ramp(f, 72, 84);
  const carOffsetX = lerp(-430, 0, roll);
  const wheelSpin = -carOffsetX * 1.25;
  const carScale = 0.94;

  const state = rigState(0);
  const capDrop = pop(f, 8, 14) * (1 - ramp(f, 86, 100));
  const capCar = pop(f, 70, 14) * (1 - ramp(f, 140, 150));
  const ready = pop(f, 112, 16);
  const flow = ramp(f, 114, 138) * 0.6;

  return (
    <g>
      <WorkshopBg />
      <SceneHeader n="06" title="ADD THE PLATFORM" />

      <g opacity={capDrop}>
        <Tag x={540} y={282} text="LOWER THE TOP PLATFORM" tone="light" fontSize={31} scale={0.88 + 0.12 * capDrop} />
      </g>
      <g opacity={capCar}>
        <Tag x={540} y={360} text="ROLL ON A TOY CAR" tone="yellow" fontSize={31} scale={0.88 + 0.12 * capCar} />
        <path d="M 540 398 L 540 454 M 528 442 L 540 456 L 552 442" fill="none" stroke={C.ink} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" opacity={0.7} />
      </g>

      <g opacity={rigIn} transform={`translate(0 ${(1 - rigIn) * 24})`}>
        <LiftRig
          state={state}
          frame={f}
          showBase
          showPlatform
          platformOpacity={platformOpacity}
          platformOffsetY={platformOffsetY}
          platformGlow={platformGlow}
          showCar={f > 70}
          carOpacity={carOpacity}
          carOffsetX={carOffsetX}
          carScale={carScale}
          wheelSpin={wheelSpin}
          inputOpacity={1}
          outputOpacity={1}
          tubeOpacity={1}
          tubeDraw={1}
          flow={flow}
          highlightSlider={pop(f, 108, 16) * (0.6 + 0.4 * Math.sin(f / 6))}
        />
      </g>

      <g opacity={ready} transform={`translate(540 ${lerp(1310, 1230, ready)}) scale(${0.86 + 0.14 * ready})`}>
        <rect x={-356} y={-56} width={712} height={112} rx={30} fill="#EAFBF1" stroke={C.green} strokeWidth={5.5} />
        <circle cx={-302} cy={0} r={31} fill={C.green} />
        <path d="M -318 0 L -306 13 L -284 -13" fill="none" stroke="#FFFFFF" strokeWidth={7.5} strokeLinecap="round" strokeLinejoin="round" />
        <text x={-250} y={-4} fontFamily={RT} fontWeight={700} fontSize={38} fill={C.ink} letterSpacing={0.5}>
          READY TO TEST!
        </text>
        <text x={-250} y={32} fontFamily={RT} fontWeight={600} fontSize={24} fill="#1E7045">
          Everything is connected and loaded.
        </text>
      </g>

      <Sparkle x={156} y={594} size={24} opacity={0.35 + 0.35 * Math.sin(f / 6)} rot={f * 2} />
      <Sparkle x={928} y={470} size={22} opacity={0.35 + 0.35 * Math.sin(f / 7 + 1)} rot={-f * 2} />
      <Sparkle x={930} y={894} size={18} opacity={0.3 + 0.3 * Math.sin(f / 5)} rot={f * 3} />
    </g>
  );
};
