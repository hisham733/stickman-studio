import React from "react";
import { useCurrentFrame } from "remotion";
import { HeroBg, LiftRig, Sparkle, StarBadge, Tag } from "./art";
import { C, FONT_STACK, backOut, pop, ramp, rigState } from "./theme";

const RT = FONT_STACK;

const CONFETTI_COLORS = [C.orange, C.yellow, C.cyan, C.red, C.greenLight, C.violet, C.orangeLight];

const Confetti: React.FC<{ frame: number }> = ({ frame }) => (
  <g>
    {Array.from({ length: 34 }, (_, i) => {
      const speed = 2.1 + (i % 5) * 0.7;
      const x = ((i * 173 + frame * (1.2 + (i % 3) * 0.55)) % 1160) - 40;
      const y = ((i * 227 + frame * speed) % 1330) - 60;
      const rot = frame * (1.8 + (i % 4) * 0.8) + i * 37;
      const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      const kind = i % 3;
      const op = 0.5 + 0.35 * Math.sin(frame / 9 + i);
      return (
        <g key={i} transform={`translate(${x} ${y}) rotate(${rot})`} opacity={op}>
          {kind === 0 ? (
            <rect x={-9} y={-5} width={18} height={10} rx={3} fill={color} />
          ) : kind === 1 ? (
            <circle r={6} fill={color} />
          ) : (
            <path d="M 0 -9 L 9 7 L -9 7 Z" fill={color} />
          )}
        </g>
      );
    })}
  </g>
);

export const S9Hero: React.FC = () => {
  const f = useCurrentFrame();
  const badgeP = pop(f, 0, 16);
  const line1P = backOut(f, 6, 20);
  const line2P = backOut(f, 14, 24);
  const rigIn = ramp(f, 10, 26);
  const liftT = ramp(f, 22, 108);
  const state = rigState(liftT);
  const ribbonP = pop(f, 96, 16);
  const glow = 0.45 + 0.25 * Math.sin(f / 8);
  const shine = Math.sin(f / 12);

  return (
    <g>
      <HeroBg frame={f} />

      <Confetti frame={f} />

      <g opacity={rigIn} transform={`translate(0 ${(1 - rigIn) * 44})`}>
        <LiftRig
          state={state}
          frame={f}
          showBase
          showPlatform
          showCar
          carScale={0.88}
          wheelSpin={0}
          inputOpacity={1}
          outputOpacity={1}
          tubeOpacity={1}
          tubeDraw={1}
          flow={0.58 + 0.25 * Math.sin(f / 8)}
          platformGlow={glow}
          labelColor={C.navyText}
          baseLabel={false}
        />
      </g>

      <g transform={`translate(540 ${104 + (1 - badgeP) * -30}) scale(${0.86 + 0.14 * badgeP})`} opacity={badgeP}>
        <Tag x={0} y={0} text="POWERED BY WATER!" tone="orange" fontSize={36} />
      </g>

      <g transform={`translate(540 ${240 - (1 - line1P) * 30}) scale(${0.88 + 0.12 * line1P})`} opacity={line1P}>
        <text x={0} y={8} textAnchor="middle" fontFamily={RT} fontWeight={700} fontSize={98} fill="#04101B" opacity={0.45} letterSpacing={1}>
          DIY HYDRAULIC
        </text>
        <text
          x={0}
          y={0}
          textAnchor="middle"
          fontFamily={RT}
          fontWeight={700}
          fontSize={98}
          fill="#FFFFFF"
          stroke="#071725"
          strokeWidth={10}
          paintOrder="stroke"
          strokeLinejoin="round"
          letterSpacing={1}
        >
          DIY HYDRAULIC
        </text>
      </g>

      <g transform={`translate(540 ${400 - (1 - line2P) * 26}) scale(${0.86 + 0.14 * line2P})`} opacity={line2P}>
        <text x={0} y={12} textAnchor="middle" fontFamily={RT} fontWeight={700} fontSize={184} fill="#04101B" opacity={0.5} letterSpacing={5}>
          LIFT
        </text>
        <text
          x={0}
          y={0}
          textAnchor="middle"
          fontFamily={RT}
          fontWeight={700}
          fontSize={184}
          fill={C.yellow}
          stroke="#5A340B"
          strokeWidth={13}
          paintOrder="stroke"
          strokeLinejoin="round"
          letterSpacing={5}
        >
          LIFT
        </text>
        <path d="M -190 26 Q 0 44 190 26" fill="none" stroke={C.orange} strokeWidth={9} strokeLinecap="round" opacity={0.9} />
      </g>

      <StarBadge x={104} y={252 + Math.sin(f / 10) * 7} r={36} color={C.yellow} opacity={0.95} />
      <StarBadge x={980} y={282 + Math.cos(f / 11) * 7} r={29} color={C.cyan} opacity={0.9} />
      <StarBadge x={828} y={352 + Math.sin(f / 9 + 1) * 6} r={22} color={C.orange} opacity={0.85} />
      <StarBadge x={242} y={320 + Math.cos(f / 8) * 6} r={20} color={C.violet} opacity={0.8} />

      <Sparkle x={344} y={190 + Math.sin(f / 7) * 8} size={24} opacity={0.6 + 0.3 * Math.sin(f / 5)} rot={f * 2} color={C.cyanSoft} />
      <Sparkle x={744} y={188 + Math.cos(f / 8) * 8} size={28} opacity={0.6 + 0.3 * Math.sin(f / 6 + 1)} rot={-f * 2} color={C.cyanSoft} />
      <Sparkle x={154} y={542 + Math.sin(f / 9) * 10} size={21} opacity={0.4 + 0.3 * Math.sin(f / 5 + 2)} rot={f * 3} color={C.yellow} />
      <Sparkle x={946} y={598 + Math.cos(f / 9) * 10} size={24} opacity={0.4 + 0.3 * Math.sin(f / 6)} rot={-f * 3} color={C.cyanSoft} />
      <Sparkle x={908} y={786 + Math.sin(f / 7) * 9} size={17} opacity={0.45 + 0.3 * Math.sin(f / 4)} rot={f * 4} color={C.orangeLight} />
      <Sparkle x={148} y={812 + Math.cos(f / 7) * 9} size={18} opacity={0.45 + 0.3 * Math.sin(f / 4 + 1)} rot={-f * 4} color={C.cyanSoft} />

      <g opacity={ribbonP} transform={`translate(540 ${1158 + (1 - ribbonP) * 24}) scale(${0.88 + 0.12 * ribbonP})`}>
        <path d="M -398 0 L -458 -42 L -458 42 Z" fill={C.orangeDark} />
        <path d="M 398 0 L 458 -42 L 458 42 Z" fill={C.orangeDark} />
        <rect x={-412} y={-44} width={824} height={88} rx={26} fill={C.orange} stroke={C.orangeDark} strokeWidth={6} />
        <rect x={-394} y={-33} width={788} height={12} rx={6} fill="#FFD6A0" opacity={0.55} />
        <text x={0} y={14} textAnchor="middle" fontFamily={RT} fontWeight={700} fontSize={40} fill="#FFFFFF" letterSpacing={1.6}>
          BUILD IT. TEST IT. LIFT IT!
        </text>
        <circle cx={-368} cy={0} r={12} fill="#FFE3B8" opacity={0.8 + 0.15 * shine} />
        <circle cx={368} cy={0} r={12} fill="#FFE3B8" opacity={0.8 + 0.15 * shine} />
      </g>

      <text x={540} y={1256} textAnchor="middle" fontFamily={RT} fontWeight={600} fontSize={25} fill={C.cyanSoft} opacity={ramp(f, 100, 122) * 0.9} letterSpacing={2.4}>
        CARDBOARD · WOODEN STRIPS · SYRINGES · WATER
      </text>
    </g>
  );
};
