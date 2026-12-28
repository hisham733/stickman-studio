import React from "react";
import { useCurrentFrame } from "remotion";
import { SceneHeader, Sparkle, SyringeArt, Tag, WorkshopBg } from "./art";
import { C, FONT_STACK, clamp, lerp, pop, ramp } from "./theme";

const RT = FONT_STACK;

const BODY_X = 440;
const BODY_W = 520;
const BODY_H = 128;
const TOP_Y = 478;
const BOT_Y = 770;
const TUBE =
  "M 390 478 C 228 478 228 770 390 770";

const Bubble: React.FC<{ f: number; x: number; y: number; r: number; seed: number }> = ({
  f,
  x,
  y,
  r,
  seed,
}) => {
  const op = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(f / 6 + seed * 1.7));
  const dx = Math.sin(f / 9 + seed) * 5;
  const dy = Math.cos(f / 11 + seed * 0.7) * 8;
  return (
    <g opacity={op} transform={`translate(${x + dx} ${y + dy})`}>
      <circle r={r} fill="#D9F8FF" opacity={0.38} />
      <circle r={r} fill="none" stroke="#FFFFFF" strokeWidth={2.6} opacity={0.9} />
      <circle cx={-r * 0.3} cy={-r * 0.3} r={Math.max(1.4, r * 0.22)} fill="#FFFFFF" />
    </g>
  );
};

export const S4Hydraulic: React.FC = () => {
  const f = useCurrentFrame();
  const topFill = lerp(0.14, 0.8, ramp(f, 10, 76));
  const botFill = lerp(0.16, 0.82, ramp(f, 20, 82));
  const tubeIn = ramp(f, 42, 68);
  const flowIn = ramp(f, 58, 82);
  const glow = Math.sin(clamp((f - 72) / 40) * Math.PI);
  const noAir = pop(f, 106, 16);
  const airTag = pop(f, 60, 14) * (1 - ramp(f, 92, 108));
  const bubbleOp = flowIn * (1 - ramp(f, 84, 96));
  const barrelBubbles = f < 88 ? 2 : 0;

  return (
    <g>
      <WorkshopBg />
      <SceneHeader n="04" title="FILL THE SYRINGES" />

      <text x={90} y={252} fontFamily={RT} fontWeight={700} fontSize={31} fill={C.ink} letterSpacing={1.4} opacity={0.9}>
        FILL BOTH WITH WATER
      </text>
      <text x={90} y={302} fontFamily={RT} fontWeight={600} fontSize={25} fill={C.inkSoft}>
        Push the extra air out first, then close the nozzles.
      </text>

      {/* joining tube between the two nozzle tips */}
      {f > 42 ? (
        <g opacity={tubeIn}>
          <path d={TUBE} fill="none" stroke={C.glassEdge} strokeWidth={32} strokeLinecap="round" opacity={0.85} />
          <path d={TUBE} fill="none" stroke="#E9FAFF" strokeWidth={23} strokeLinecap="round" opacity={0.95} />
          <path
            d={TUBE}
            fill="none"
            stroke="url(#hlWaterH)"
            strokeWidth={14}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={`${clamp((f - 42) / 30)} 1`}
          />
          <g opacity={bubbleOp}>
            <Bubble f={f} x={310} y={492} r={4.2} seed={0.4} />
            <Bubble f={f} x={246} y={540} r={5} seed={1.3} />
            <Bubble f={f} x={236} y={620} r={4} seed={2.2} />
            <Bubble f={f} x={252} y={700} r={5.4} seed={3.1} />
            <Bubble f={f} x={314} y={748} r={4.4} seed={4.0} />
          </g>
        </g>
      ) : null}

      <SyringeArt
        x={BODY_X}
        y={TOP_Y}
        w={BODY_W}
        h={BODY_H}
        fill={topFill}
        rodLen={106}
        uid="s4-top"
        frame={f}
        bubbles={barrelBubbles}
        opacity={ramp(f, 0, 10)}
      />
      <SyringeArt
        x={BODY_X}
        y={BOT_Y}
        w={BODY_W}
        h={BODY_H}
        fill={botFill}
        rodLen={106}
        uid="s4-bottom"
        frame={f}
        bubbles={barrelBubbles}
        opacity={ramp(f, 4, 14)}
      />

      <g opacity={ramp(f, 6, 14)}>
        <Tag x={692} y={380} text="SYRINGE 1" tone="blue" fontSize={28} />
        <Tag x={692} y={668} text="SYRINGE 2" tone="teal" fontSize={28} />
      </g>

      <g opacity={glow}>
        <rect x={162} y={402} width={838} height={446} rx={46} fill="none" stroke={C.tealLight} strokeWidth={9} />
      </g>

      <g opacity={airTag}>
        <Tag x={540} y={864} text="AIR OUT — WATER IN" tone="teal" fontSize={31} scale={0.86 + 0.14 * airTag} />
      </g>

      <g opacity={noAir} transform={`translate(540 ${lerp(1100, 990, noAir)}) scale(${0.88 + 0.12 * noAir})`}>
        <rect x={-430} y={-60} width={860} height={120} rx={30} fill="#FFF7E7" stroke={C.teal} strokeWidth={5} />
        <circle cx={-378} cy={0} r={30} fill={C.teal} />
        <path d="M -393 0 L -382 12 L -362 -12" fill="none" stroke="#FFFFFF" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
        <text x={-326} y={-4} fontFamily={RT} fontWeight={700} fontSize={35} fill={C.ink}>
          NO AIR BUBBLES!
        </text>
        <text x={-326} y={30} fontFamily={RT} fontWeight={600} fontSize={24} fill={C.inkSoft}>
          Water can't be squeezed — that's the whole trick.
        </text>
      </g>

      <Sparkle x={166} y={344} size={22} opacity={0.36 + 0.34 * Math.sin(f / 6)} rot={f * 2} />
      <Sparkle x={986} y={810} size={24} opacity={0.36 + 0.34 * Math.sin(f / 7 + 1)} rot={-f * 2} />
      <Sparkle x={950} y={356} size={16} opacity={0.3 + 0.3 * Math.sin(f / 5)} rot={f * 4} />
    </g>
  );
};
