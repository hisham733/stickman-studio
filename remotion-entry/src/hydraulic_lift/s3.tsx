import React from "react";
import { useCurrentFrame } from "remotion";
import { ScissorFrame, SceneHeader, Sparkle, WorkshopBg } from "./art";
import { C, FONT_STACK, RAD, backOut, clamp, easeOut, lerp, pop, ramp } from "./theme";

const RT = FONT_STACK;

const TRACK = [27, 62, 27, 56, 27] as const;
const SEG = 30;

const thetaAt = (f: number): number => {
  const i = Math.min(3, Math.floor(f / SEG));
  const u = clamp((f - i * SEG) / SEG);
  const e = u * u * (3 - 2 * u);
  return lerp(TRACK[i], TRACK[i + 1], e);
};

const Callout: React.FC<{
  x: number;
  y: number;
  at: number;
  frame: number;
  text: string;
  sub?: string;
  side?: "left" | "right";
  accent: string;
}> = ({ x, y, at, frame, text, sub, side = "right", accent }) => {
  const p = backOut(frame, at, at + 14);
  const op = ramp(frame, at, at + 4);
  const dir = side === "right" ? 1 : -1;
  const w = 210;
  return (
    <g transform={`translate(${x} ${y}) scale(${0.86 + 0.14 * p})`} opacity={op}>
      <path
        d={`M ${dir * -8} 0 L ${dir * -46} 0`}
        stroke={accent}
        strokeWidth={5}
        strokeLinecap="round"
        strokeDasharray="2 10"
      />
      <circle cx={dir * -8} cy={0} r={9} fill={accent} stroke="#FFFFFF" strokeWidth={4} />
      <rect x={dir === 1 ? 0 : -w} y={-38} width={w} height={sub ? 86 : 64} rx={20} fill="#FFF7E7" stroke={accent} strokeWidth={4.5} />
      <text
        x={dir === 1 ? 20 : -w + 20}
        y={sub ? -4 : 6}
        fontFamily={RT}
        fontWeight={700}
        fontSize={29}
        fill={C.ink}
        letterSpacing={0.6}
      >
        {text}
      </text>
      {sub ? (
        <text x={dir === 1 ? 20 : -w + 20} y={29} fontFamily={RT} fontWeight={600} fontSize={21} fill={accent}>
          {sub}
        </text>
      ) : null}
    </g>
  );
};

export const S3Scissor: React.FC = () => {
  const f = useCurrentFrame();
  const thetaDeg = thetaAt(clamp(f - 8, 0, 118));
  const theta = thetaDeg * RAD;
  const rigIn = easeOut(f, 0, 18);
  const topY = 930 - 560 * Math.sin(theta);
  const pivotY = 930 - 280 * Math.sin(theta);

  const cardIn = pop(f, 132, 16);
  const fadeWin = (a: number, b: number) => ramp(f, a, a + 6) * (1 - ramp(f, b - 6, b));
  const openTag = Math.max(fadeWin(20, 54), fadeWin(84, 112));
  const closeTag = Math.max(fadeWin(54, 80), fadeWin(116, 148));
  const liftPct = Math.round(clamp((thetaDeg - 27) / 35) * 100);
  const ruleP = ramp(f, 128, 150, false);

  return (
    <g>
      <WorkshopBg />
      <SceneHeader n="03" title="MAKE THE SCISSOR" />

      <text
        x={84}
        y={236}
        fontFamily={RT}
        fontWeight={700}
        fontSize={32}
        fill={C.ink}
        letterSpacing={1.6}
        opacity={0.9}
      >
        HIGH
      </text>
      <text
        x={84}
        y={490}
        fontFamily={RT}
        fontWeight={700}
        fontSize={32}
        fill={C.ink}
        letterSpacing={1.6}
        opacity={0.9}
      >
        LOW
      </text>
      <line x1={62} y1={252} x2={62} y2={478} stroke={C.ink} strokeWidth={5} strokeLinecap="round" opacity={0.65} />
      <path d="M 50 264 L 62 244 L 74 264" fill="none" stroke={C.ink} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" opacity={0.65} />

      <g opacity={rigIn} transform={`translate(0 ${(1 - rigIn) * 30})`}>
        <ScissorFrame cx={552} baseY={930} L={560} theta={theta} />
        <g>
          <path d={`M 552 930 L 552 ${topY}`} stroke={C.orange} strokeWidth={6} strokeDasharray="3 12" strokeLinecap="round" opacity={0.75 * openTag} />
          <g opacity={openTag} transform={`translate(622 ${lerp(930, topY, 0.5)})`}>
            <rect x={0} y={-34} width={210} height={62} rx={18} fill="#FFF7E7" stroke={C.orange} strokeWidth={4} />
            <path d="M 10 0 L 22 0" stroke={C.orange} strokeWidth={4} strokeDasharray="2 7" />
            <text x={32} y={10} fontFamily={RT} fontWeight={700} fontSize={28} fill={C.ink}>
              LIFT {liftPct}%
            </text>
          </g>
          <circle cx={552} cy={pivotY} r={10} fill={C.orange} stroke="#FFF7E7" strokeWidth={4} />
          <circle cx={552} cy={930} r={10} fill={C.orange} stroke="#FFF7E7" strokeWidth={4} opacity={openTag} />
        </g>
      </g>

      <g opacity={openTag}>
        <Callout x={300} y={404} at={20} frame={f} text="OPEN WIDE" sub={`${Math.round(thetaDeg)}° angle`} side="left" accent={C.orange} />
      </g>
      <g opacity={closeTag}>
        <Callout x={800} y={740} at={54} frame={f} text="CLOSED = LOW" sub="pivot stays free" accent={C.teal} />
      </g>

      <g opacity={cardIn} transform={`translate(540 ${lerp(1080, 1012, cardIn)}) scale(${0.86 + 0.14 * cardIn})`}>
        <rect x={-420} y={-60} width={840} height={124} rx={30} fill="#FFF7E7" stroke={C.cardEdge} strokeWidth={5} />
        <rect x={-420} y={-60} width={16} height={124} rx={8} fill={C.orange} />
        <text x={-376} y={-10} fontFamily={RT} fontWeight={700} fontSize={37} fill={C.ink} letterSpacing={0.8}>
          OPEN WIDE = HIGH LIFT
        </text>
        <text x={-376} y={36} fontFamily={RT} fontWeight={600} fontSize={27} fill={C.inkSoft}>
          One pivot, two crossing arms — the X does the lifting.
        </text>
        <g transform="translate(280 0)">
          <path d="M 0 18 L 104 -16" stroke={C.orange} strokeWidth={7} strokeLinecap="round" opacity={0.25} />
          <path d="M 0 18 L 104 -16" stroke={C.orange} strokeWidth={7} strokeLinecap="round" strokeDasharray={`${104 * ruleP} 120`} />
          <circle cx={104} cy={-16} r={10} fill={C.orange} opacity={ruleP > 0.95 ? 1 : 0.25} />
        </g>
      </g>

      <Sparkle x={170} y={560} size={22} opacity={0.4 + 0.35 * Math.sin(f / 7)} rot={f * 2} />
      <Sparkle x={1002} y={338} size={26} opacity={0.4 + 0.35 * Math.sin(f / 8 + 1)} rot={-f * 2} />
      <Sparkle x={942} y={336} size={14} opacity={0.4 + 0.3 * Math.sin(f / 5)} rot={f * 4} />
    </g>
  );
};
