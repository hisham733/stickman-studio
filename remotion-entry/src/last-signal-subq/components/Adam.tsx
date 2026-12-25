import React from "react";
import { blink } from "../lib/anim";

export type AdamPose = "walk" | "stand" | "look" | "turn" | "fear" | "double" | "back";
export type AdamExpression = "calm" | "uneasy" | "fear" | "blank" | "grin";

type AdamProps = {
  frame: number;
  x: number;
  y: number;
  scale?: number;
  pose?: AdamPose;
  facing?: number;
  phone?: boolean;
  expression?: AdamExpression;
  opacity?: number;
  rotation?: number;
  glitch?: boolean;
};

const JACKET = "#151922";
const JACKET_LIGHT = "#252b36";
const TROUSERS = "#0b0d13";
const SKIN = "#f1efe4";
const INK = "#101116";

export const Adam: React.FC<AdamProps> = ({
  frame,
  x,
  y,
  scale = 1,
  pose = "stand",
  facing = 1,
  phone = false,
  expression = "calm",
  opacity = 1,
  rotation = 0,
  glitch = false,
}) => {
  let legLeft = 4;
  let legRight = -4;
  let armLeft = 8;
  let armRight = -8;
  let bob = 0;
  let headTilt = 0;
  let headTurn = 0;
  let bodyTilt = 0;

  if (pose === "walk") {
    const stride = Math.sin(frame * 0.44);
    legLeft = stride * 30;
    legRight = -stride * 30;
    armLeft = -stride * 23;
    armRight = stride * 23;
    bob = -Math.abs(Math.sin(frame * 0.44)) * 8;
    headTilt = Math.sin(frame * 0.22) * 1.4;
  } else if (pose === "look") {
    headTurn = Math.sin(frame * 0.09) * 8;
    headTilt = -3 + Math.sin(frame * 0.05) * 1.2;
    armLeft = 5;
    armRight = -12;
  } else if (pose === "turn") {
    headTurn = Math.sin(frame * 0.3) * 16;
    bodyTilt = Math.sin(frame * 0.15) * 3;
    armLeft = 14;
    armRight = -18;
  } else if (pose === "fear") {
    const tremor = Math.sin(frame * 1.9);
    armLeft = -118 + tremor * 5;
    armRight = 116 - tremor * 6;
    legLeft = 8;
    legRight = -10;
    headTilt = tremor * 2.8;
    bob = Math.abs(tremor) * 2;
  } else if (pose === "double") {
    const snap = Math.sin(frame * 0.43) > 0.55 ? -31 : 17;
    headTilt = snap + Math.sin(frame * 1.7) * 3;
    armLeft = -16 + Math.sin(frame * 0.71) * 7;
    armRight = 19 + Math.cos(frame * 0.53) * 6;
    legLeft = 2;
    legRight = -2;
  } else if (pose === "back") {
    armLeft = 3;
    armRight = -3;
  } else {
    const breath = Math.sin(frame * 0.08);
    bob = breath * 1.2;
    armLeft = 7 + breath;
    armRight = -9 - breath;
    headTilt = Math.sin(frame * 0.04) * 1.1;
  }

  const eyeOpen = blink(frame, pose === "fear" ? 48 : 72, pose === "double" ? 17 : 0);
  const fear = expression === "fear";
  const grin = expression === "grin";
  const blank = expression === "blank";
  const eyeRy = (fear ? 13 : grin ? 4.5 : 8) * eyeOpen;
  const pupil = fear ? 2.2 : blank ? 6 : 4.2;
  const pupilX = blank ? 5 : headTurn * 0.25;

  const leg = (angle: number, side: -1 | 1, dark: boolean) => (
    <g transform={`rotate(${angle} ${side * 12} -150)`}>
      <path
        d={`M ${side * 12} -150 L ${side * 20} -74 L ${side * 26} -4`}
        stroke={dark ? "#07090d" : TROUSERS}
        strokeWidth={27}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <rect x={side * 26 - 15} y={-12} width={34} height={16} rx={8} fill="#050609" />
    </g>
  );

  const arm = (angle: number, side: -1 | 1, withPhone: boolean) => {
    const shoulderX = side * 38;
    const handX = side * 54;
    const handY = -140;
    return (
      <g transform={`rotate(${angle} ${shoulderX} -282)`}>
        <path
          d={`M ${shoulderX} -282 L ${side * 55} -214 L ${handX} ${handY}`}
          stroke={JACKET}
          strokeWidth={23}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <circle cx={handX} cy={handY} r={11} fill={SKIN} stroke="#c8c6bb" strokeWidth={1} />
        {withPhone && (
          <g transform={`translate(${handX + side * 2} ${handY - 4}) rotate(${side * 8})`}>
            <circle cx={0} cy={-18} r={54} fill="url(#phoneGlow)" opacity={0.7} />
            <rect x={-14} y={-34} width={28} height={52} rx={5} fill="#05080a" stroke="#49545a" strokeWidth={2} />
            <rect x={-10} y={-29} width={20} height={40} rx={2} fill="#9fd8e4" opacity={0.88} />
            <rect x={-7} y={-20} width={14} height={2} fill="#ffffff" opacity={0.7} />
            <rect x={-7} y={-14} width={10} height={2} fill="#ffffff" opacity={0.5} />
          </g>
        )}
      </g>
    );
  };

  return (
    <g transform={`translate(${x} ${y}) rotate(${rotation}) scale(${scale * facing} ${scale})`} opacity={opacity}>
      <ellipse cx={0} cy={8} rx={82} ry={16} fill="#000000" opacity={0.55} filter="url(#blur4)" />
      <g transform={`translate(0 ${bob}) rotate(${bodyTilt} 0 -150)`}>
        {leg(legRight, 1, true)}
        {leg(legLeft, -1, false)}
        {arm(armRight, 1, phone)}
        {arm(armLeft, -1, false)}
        <g>
          <path
            d="M -40 -292 Q -53 -272 -43 -212 L -34 -146 L 34 -146 L 43 -212 Q 53 -272 40 -292 Z"
            fill={JACKET}
            stroke="#05070a"
            strokeWidth={3}
          />
          <path d="M -38 -286 Q -24 -302 0 -300 Q 24 -302 38 -286 L 30 -260 Q 0 -278 -30 -260 Z" fill={JACKET_LIGHT} />
          <path d="M 0 -276 L 0 -148" stroke="#3a414b" strokeWidth={2.5} opacity={0.8} />
          <path d="M -28 -166 L -12 -166 L -12 -153 L -28 -153 Z" fill="#20252e" />
          <path d="M 28 -166 L 12 -166 L 12 -153 L 28 -153 Z" fill="#20252e" />
          {pose !== "back" ? (
            <g transform={`rotate(${headTilt} 0 -300)`}>
              <circle cx={0} cy={-346} r={45} fill={SKIN} stroke="#1b1d22" strokeWidth={3} />
              <g transform={`translate(${headTurn} 0)`}>
                <path
                  d={fear ? "M -27 -366 Q -17 -376 -7 -366" : "M -27 -366 Q -17 -371 -8 -365"}
                  stroke={INK}
                  strokeWidth={4}
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d={fear ? "M 27 -366 Q 17 -376 7 -366" : "M 27 -366 Q 17 -371 8 -365"}
                  stroke={INK}
                  strokeWidth={4}
                  strokeLinecap="round"
                  fill="none"
                />
                <ellipse cx={-15} cy={-350} rx={9} ry={eyeRy} fill="#fbfaf5" stroke={INK} strokeWidth={2.5} />
                <ellipse cx={15} cy={-350} rx={9} ry={eyeRy} fill="#fbfaf5" stroke={INK} strokeWidth={2.5} />
                <circle cx={-15 + pupilX} cy={-349} r={pupil} fill={INK} />
                <circle cx={15 + pupilX} cy={-349} r={pupil} fill={INK} />
                {blank && <circle cx={-15} cy={-354} r={2} fill="#fbfaf5" opacity={0.8} />}
                <path d="M 0 -346 L -3 -336 L 3 -336" stroke="#a5a195" strokeWidth={2} fill="none" strokeLinecap="round" />
                {fear ? (
                  <ellipse cx={0} cy={-322} rx={8} ry={12} fill="#1a1113" stroke={INK} strokeWidth={2} />
                ) : grin ? (
                  <path d="M -16 -324 Q 0 -306 16 -324 Q 0 -316 -16 -324" fill={INK} />
                ) : (
                  <path d={blank ? "M -10 -323 L 10 -323" : "M -9 -323 Q 0 -318 9 -323"} stroke={INK} strokeWidth={3} fill="none" strokeLinecap="round" />
                )}
              </g>
              <path d="M -45 -344 Q -57 -352 -52 -366" stroke={SKIN} strokeWidth={6} fill="none" strokeLinecap="round" />
              <path d="M 45 -344 Q 57 -352 52 -366" stroke={SKIN} strokeWidth={6} fill="none" strokeLinecap="round" />
            </g>
          ) : (
            <g>
              <circle cx={0} cy={-346} r={45} fill={SKIN} stroke="#1b1d22" strokeWidth={3} />
              <path d="M -32 -292 Q 0 -278 32 -292" stroke="#303744" strokeWidth={3} fill="none" />
              <path d="M 0 -288 L 0 -154" stroke="#303744" strokeWidth={2} opacity={0.8} />
            </g>
          )}
        </g>
      </g>
      {glitch && (
        <g opacity={0.55}>
          <circle cx={-8} cy={-350} r={45} fill="none" stroke="#ff3b30" strokeWidth={2} />
          <circle cx={7} cy={-343} r={45} fill="none" stroke="#42e8ff" strokeWidth={2} />
          <rect x={-72} y={-330} width={55} height={9} fill="#42e8ff" opacity={0.35} />
        </g>
      )}
    </g>
  );
};
