import React from "react";
import type { FC } from "react";
import { C, clamp, lerp } from "./theme";

export type Pt = { readonly x: number; readonly y: number };

export type Pose = {
  readonly hip: Pt;
  readonly shoulder: Pt;
  readonly head: Pt;
  readonly elbowL: Pt;
  readonly handL: Pt;
  readonly elbowR: Pt;
  readonly handR: Pt;
  readonly kneeL: Pt;
  readonly footL: Pt;
  readonly kneeR: Pt;
  readonly footR: Pt;
};

export const STAND_POSE: Pose = {
  hip: { x: 0, y: -250 },
  shoulder: { x: 2, y: -400 },
  head: { x: 8, y: -472 },
  elbowL: { x: -38, y: -332 },
  handL: { x: -30, y: -218 },
  elbowR: { x: 44, y: -332 },
  handR: { x: 50, y: -216 },
  kneeL: { x: -28, y: -134 },
  footL: { x: -40, y: -4 },
  kneeR: { x: 28, y: -134 },
  footR: { x: 38, y: -4 },
};

export const clonePose = (pose: Pose): Pose => ({
  hip: { ...pose.hip },
  shoulder: { ...pose.shoulder },
  head: { ...pose.head },
  elbowL: { ...pose.elbowL },
  handL: { ...pose.handL },
  elbowR: { ...pose.elbowR },
  handR: { ...pose.handR },
  kneeL: { ...pose.kneeL },
  footL: { ...pose.footL },
  kneeR: { ...pose.kneeR },
  footR: { ...pose.footR },
});

const mixPt = (a: Pt, b: Pt, t: number): Pt => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });

export const mixPose = (a: Pose, b: Pose, t: number): Pose => ({
  hip: mixPt(a.hip, b.hip, t),
  shoulder: mixPt(a.shoulder, b.shoulder, t),
  head: mixPt(a.head, b.head, t),
  elbowL: mixPt(a.elbowL, b.elbowL, t),
  handL: mixPt(a.handL, b.handL, t),
  elbowR: mixPt(a.elbowR, b.elbowR, t),
  handR: mixPt(a.handR, b.handR, t),
  kneeL: mixPt(a.kneeL, b.kneeL, t),
  footL: mixPt(a.footL, b.footL, t),
  kneeR: mixPt(a.kneeR, b.kneeR, t),
  footR: mixPt(a.footR, b.footR, t),
});

export const offsetPose = (pose: Pose, dx: number, dy: number): Pose => ({
  hip: { x: pose.hip.x + dx, y: pose.hip.y + dy },
  shoulder: { x: pose.shoulder.x + dx, y: pose.shoulder.y + dy },
  head: { x: pose.head.x + dx, y: pose.head.y + dy },
  elbowL: { x: pose.elbowL.x + dx, y: pose.elbowL.y + dy },
  handL: { x: pose.handL.x + dx, y: pose.handL.y + dy },
  elbowR: { x: pose.elbowR.x + dx, y: pose.elbowR.y + dy },
  handR: { x: pose.handR.x + dx, y: pose.handR.y + dy },
  kneeL: { x: pose.kneeL.x + dx, y: pose.kneeL.y + dy },
  footL: { x: pose.footL.x + dx, y: pose.footL.y + dy },
  kneeR: { x: pose.kneeR.x + dx, y: pose.kneeR.y + dy },
  footR: { x: pose.footR.x + dx, y: pose.footR.y + dy },
});

export type Expression =
  | "tired"
  | "sad"
  | "hesitant"
  | "resolved"
  | "hopeful"
  | "focused"
  | "disbelief"
  | "frustrated"
  | "strain"
  | "gaveup"
  | "surprised"
  | "delighted"
  | "frozen";

type FaceProps = {
  readonly expression: Expression;
  readonly lookX: number;
  readonly lookY: number;
  readonly blink: number;
};

const Eye: FC<{
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
  readonly lookX: number;
  readonly lookY: number;
  readonly pupil: number;
  readonly closed: boolean;
  readonly sparkle?: boolean;
}> = ({ cx, cy, rx, ry, lookX, lookY, pupil, closed, sparkle = false }) => {
  if (closed) {
    return (
      <path
        d={`M${cx - rx} ${cy} Q${cx} ${cy + ry * 0.7} ${cx + rx} ${cy}`}
        fill="none"
        stroke={C.outline}
        strokeWidth={5}
        strokeLinecap="round"
      />
    );
  }
  return (
    <g>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#fff8ec" stroke={C.outline} strokeWidth={4} />
      <circle
        cx={cx + lookX * rx * 0.32}
        cy={cy + lookY * ry * 0.34}
        r={pupil}
        fill="#151018"
      />
      <circle
        cx={cx + lookX * rx * 0.32 - pupil * 0.32}
        cy={cy + lookY * ry * 0.34 - pupil * 0.36}
        r={pupil * 0.34}
        fill="#ffffff"
      />
      {sparkle ? (
        <path
          d={`M${cx + rx * 0.35} ${cy - ry * 0.45} l4 -10 l4 10 l10 4 l-10 4 l-4 10 l-4 -10 l-10 -4 Z`}
          fill="#fff6c8"
        />
      ) : null}
    </g>
  );
};

const Face: FC<FaceProps> = ({ expression, lookX, lookY, blink }) => {
  const eyeY = -4;
  const eyeLX = 8;
  const eyeRX = 36;
  const brow = (
    lx1: number,
    ly1: number,
    lx2: number,
    ly2: number,
    rx1: number,
    ry1: number,
    rx2: number,
    ry2: number,
    width = 6,
    color: string = C.outline,
  ) => (
    <>
      <path
        d={`M${eyeLX + lx1} ${eyeY + ly1} L${eyeLX + lx2} ${eyeY + ly2}`}
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
      />
      <path
        d={`M${eyeRX + rx1} ${eyeY + ry1} L${eyeRX + rx2} ${eyeY + ry2}`}
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
      />
    </>
  );

  if (expression === "tired") {
    return (
      <g>
        <Eye cx={eyeLX} cy={eyeY} rx={10} ry={7} lookX={lookX} lookY={0.7} pupil={4.6} closed={false} />
        <Eye cx={eyeRX} cy={eyeY} rx={10} ry={7} lookX={lookX} lookY={0.7} pupil={4.6} closed={false} />
        <path d={`M${eyeLX - 11} ${eyeY - 5} L${eyeLX + 11} ${eyeY - 7}`} stroke={C.outline} strokeWidth={6} strokeLinecap="round" />
        <path d={`M${eyeRX - 11} ${eyeY - 7} L${eyeRX + 11} ${eyeY - 5}`} stroke={C.outline} strokeWidth={6} strokeLinecap="round" />
        {brow(-12, -17, 10, -12, -10, -12, 12, -17, 6)}
        <path d={`M${eyeLX - 8} ${eyeY + 11} Q${eyeLX} ${eyeY + 14} ${eyeLX + 8} ${eyeY + 10}`} fill="none" stroke="#9b6b58" strokeWidth={2.5} opacity={0.65} />
        <path d={`M${eyeRX - 8} ${eyeY + 10} Q${eyeRX} ${eyeY + 14} ${eyeRX + 8} ${eyeY + 11}`} fill="none" stroke="#9b6b58" strokeWidth={2.5} opacity={0.65} />
        <path d={`M16 34 Q24 28 32 33`} fill="none" stroke={C.outline} strokeWidth={5} strokeLinecap="round" />
      </g>
    );
  }
  if (expression === "sad") {
    return (
      <g>
        <Eye cx={eyeLX} cy={eyeY} rx={11} ry={13} lookX={lookX} lookY={lookY} pupil={5} closed={false} />
        <Eye cx={eyeRX} cy={eyeY} rx={11} ry={13} lookX={lookX} lookY={lookY} pupil={5} closed={false} />
        {brow(-12, -18, 10, -26, -10, -26, 12, -18, 6)}
        <path d={`M17 37 Q24 29 31 37`} fill="none" stroke={C.outline} strokeWidth={5} strokeLinecap="round" />
      </g>
    );
  }
  if (expression === "hesitant") {
    return (
      <g>
        <Eye cx={eyeLX} cy={eyeY} rx={11} ry={12} lookX={lookX} lookY={lookY} pupil={5} closed={false} />
        <Eye cx={eyeRX} cy={eyeY} rx={11} ry={12} lookX={lookX} lookY={lookY} pupil={5} closed={false} />
        <path d={`M${eyeLX - 12} ${eyeY - 17} L${eyeLX + 10} ${eyeY - 23}`} stroke={C.outline} strokeWidth={6} strokeLinecap="round" />
        <path d={`M${eyeRX - 10} ${eyeY - 24} L${eyeRX + 12} ${eyeY - 20}`} stroke={C.outline} strokeWidth={6} strokeLinecap="round" />
        <path d={`M16 35 Q24 41 32 34`} fill="none" stroke={C.outline} strokeWidth={5} strokeLinecap="round" />
      </g>
    );
  }
  if (expression === "resolved" || expression === "focused") {
    return (
      <g>
        <Eye cx={eyeLX} cy={eyeY} rx={10} ry={10} lookX={lookX} lookY={lookY} pupil={5} closed={false} />
        <Eye cx={eyeRX} cy={eyeY} rx={10} ry={10} lookX={lookX} lookY={lookY} pupil={5} closed={false} />
        {brow(-12, -16, 10, -10, -10, -10, 12, -16, 6)}
        <path d={`M16 34 Q24 ${expression === "focused" ? 40 : 36} 33 34`} fill="none" stroke={C.outline} strokeWidth={5} strokeLinecap="round" />
      </g>
    );
  }
  if (expression === "hopeful") {
    return (
      <g>
        <Eye cx={eyeLX} cy={eyeY} rx={12} ry={14} lookX={lookX} lookY={lookY} pupil={5.5} closed={false} />
        <Eye cx={eyeRX} cy={eyeY} rx={12} ry={14} lookX={lookX} lookY={lookY} pupil={5.5} closed={false} />
        {brow(-13, -20, 10, -26, -10, -26, 13, -20, 6)}
        <path d={`M13 31 Q24 47 35 31`} fill="none" stroke={C.outline} strokeWidth={5.5} strokeLinecap="round" />
      </g>
    );
  }
  if (expression === "disbelief") {
    return (
      <g>
        <Eye cx={eyeLX} cy={eyeY} rx={13} ry={16} lookX={lookX} lookY={lookY} pupil={4.4} closed={false} />
        <Eye cx={eyeRX} cy={eyeY} rx={13} ry={16} lookX={lookX} lookY={lookY} pupil={4.4} closed={false} />
        {brow(-13, -22, 10, -29, -10, -29, 13, -22, 6)}
        <ellipse cx={24} cy={36} rx={8} ry={10} fill="#2a1616" stroke={C.outline} strokeWidth={4} />
      </g>
    );
  }
  if (expression === "frustrated") {
    return (
      <g>
        <Eye cx={eyeLX} cy={eyeY} rx={10} ry={9} lookX={lookX} lookY={lookY} pupil={4.5} closed={false} />
        <Eye cx={eyeRX} cy={eyeY} rx={10} ry={9} lookX={lookX} lookY={lookY} pupil={4.5} closed={false} />
        {brow(-14, -18, 12, -6, -12, -6, 14, -18, 7)}
        <rect x={7} y={28} width={35} height={16} rx={5} fill="#fff8ec" stroke={C.outline} strokeWidth={4.5} />
        <path d="M17 29 L17 43 M25 29 L25 43 M33 29 L33 43" stroke={C.outline} strokeWidth={2.6} />
      </g>
    );
  }
  if (expression === "strain") {
    return (
      <g>
        <path d={`M${eyeLX - 10} ${eyeY - 10} L${eyeLX + 9} ${eyeY} L${eyeLX - 10} ${eyeY + 10}`} fill="none" stroke={C.outline} strokeWidth={5.5} strokeLinecap="round" />
        <path d={`M${eyeRX + 12} ${eyeY - 10} L${eyeRX - 7} ${eyeY} L${eyeRX + 12} ${eyeY + 10}`} fill="none" stroke={C.outline} strokeWidth={5.5} strokeLinecap="round" />
        {brow(-14, -19, 11, -8, -12, -8, 14, -19, 7)}
        <rect x={7} y={28} width={35} height={16} rx={5} fill="#fff8ec" stroke={C.outline} strokeWidth={4.5} />
        <path d="M17 29 L17 43 M25 29 L25 43 M33 29 L33 43" stroke={C.outline} strokeWidth={2.6} />
      </g>
    );
  }
  if (expression === "gaveup") {
    return (
      <g>
        <Eye cx={eyeLX} cy={eyeY + 2} rx={10} ry={5} lookX={0} lookY={0} pupil={4.4} closed={false} />
        <Eye cx={eyeRX} cy={eyeY + 2} rx={10} ry={5} lookX={0} lookY={0} pupil={4.4} closed={false} />
        <path d={`M${eyeLX - 11} ${eyeY - 4} L${eyeLX + 11} ${eyeY} `} stroke={C.outline} strokeWidth={5.5} strokeLinecap="round" />
        <path d={`M${eyeRX - 11} ${eyeY} L${eyeRX + 11} ${eyeY - 4}`} stroke={C.outline} strokeWidth={5.5} strokeLinecap="round" />
        {brow(-12, -16, 10, -14, -10, -14, 12, -16, 4.5, "#5b5a66")}
        <path d={`M17 36 Q24 32 31 36`} fill="none" stroke={C.outline} strokeWidth={5} strokeLinecap="round" />
      </g>
    );
  }
  if (expression === "surprised") {
    return (
      <g>
        <Eye cx={eyeLX} cy={eyeY} rx={14} ry={17} lookX={lookX} lookY={lookY} pupil={4.2} closed={false} />
        <Eye cx={eyeRX} cy={eyeY} rx={14} ry={17} lookX={lookX} lookY={lookY} pupil={4.2} closed={false} />
        {brow(-14, -23, 10, -31, -10, -31, 14, -23, 6)}
        <ellipse cx={24} cy={37} rx={10} ry={13} fill="#2a1616" stroke={C.outline} strokeWidth={4.5} />
      </g>
    );
  }
  if (expression === "delighted") {
    return (
      <g>
        <Eye cx={eyeLX} cy={eyeY} rx={13} ry={14} lookX={lookX} lookY={lookY} pupil={5} closed={false} sparkle />
        <Eye cx={eyeRX} cy={eyeY} rx={13} ry={14} lookX={lookX} lookY={lookY} pupil={5} closed={false} sparkle />
        {brow(-13, -21, 10, -28, -10, -28, 13, -21, 6)}
        <path d={`M8 27 Q24 58 40 27 Z`} fill="#2a1616" stroke={C.outline} strokeWidth={4.5} strokeLinejoin="round" />
        <path d={`M13 29 Q24 36 35 29 Z`} fill="#fff8ec" />
        <path d={`M16 43 Q24 50 32 43`} fill="none" stroke="#d96a6a" strokeWidth={3.5} strokeLinecap="round" />
      </g>
    );
  }
  if (expression === "frozen") {
    return (
      <g>
        <Eye cx={eyeLX} cy={eyeY} rx={15} ry={18} lookX={lookX} lookY={lookY} pupil={3.2} closed={false} />
        <Eye cx={eyeRX} cy={eyeY} rx={15} ry={18} lookX={lookX} lookY={lookY} pupil={3.2} closed={false} />
        {brow(-14, -22, 10, -32, -10, -32, 14, -22, 6)}
        <path
          d="M9 27 L39 27 L36 44 Q24 48 12 44 Z"
          fill="#2a1616"
          stroke={C.outline}
          strokeWidth={4.5}
          strokeLinejoin="round"
        />
      </g>
    );
  }
  // fallback neutral-ish
  return (
    <g>
      <Eye cx={eyeLX} cy={eyeY} rx={11} ry={12} lookX={lookX} lookY={lookY} pupil={5} closed={false} />
      <Eye cx={eyeRX} cy={eyeY} rx={11} ry={12} lookX={lookX} lookY={lookY} pupil={5} closed={false} />
      {brow(-12, -18, 10, -18, -10, -18, 12, -18, 6)}
      <path d={`M17 34 L31 34`} stroke={C.outline} strokeWidth={5} strokeLinecap="round" />
    </g>
  );
};

export type StickFigureProps = {
  readonly x: number;
  readonly y: number;
  readonly scale?: number;
  readonly pose: Pose;
  readonly expression: Expression;
  readonly lookX?: number;
  readonly lookY?: number;
  readonly blink?: number;
  readonly showShadow?: boolean;
  readonly rotate?: number;
  readonly opacity?: number;
  readonly children?: React.ReactNode;
};

export const StickFigure: FC<StickFigureProps> = ({
  x,
  y,
  scale = 1,
  pose,
  expression,
  lookX = 0.6,
  lookY = 0,
  blink = 0,
  showShadow = true,
  rotate = 0,
  opacity = 1,
  children,
}) => {
  const closed = blink > 0.55;
  const { hip, shoulder, head, elbowL, handL, elbowR, handR, kneeL, footL, kneeR, footR } = pose;
  const headR = 50;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} opacity={opacity}>
      {showShadow ? (
        <ellipse cx={0} cy={8} rx={84} ry={17} fill="#000000" opacity={0.38} />
      ) : null}
      {/* back leg */}
      <polyline
        points={`${hip.x},${hip.y} ${kneeL.x},${kneeL.y} ${footL.x},${footL.y}`}
        fill="none"
        stroke={C.outline}
        strokeWidth={30}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points={`${hip.x},${hip.y} ${kneeL.x},${kneeL.y} ${footL.x},${footL.y}`}
        fill="none"
        stroke="#1d2c47"
        strokeWidth={21}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* front leg */}
      <polyline
        points={`${hip.x},${hip.y} ${kneeR.x},${kneeR.y} ${footR.x},${footR.y}`}
        fill="none"
        stroke={C.outline}
        strokeWidth={30}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points={`${hip.x},${hip.y} ${kneeR.x},${kneeR.y} ${footR.x},${footR.y}`}
        fill="none"
        stroke="#26395a"
        strokeWidth={21}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* shoes */}
      <g>
        <ellipse cx={footL.x + 10} cy={footL.y + 2} rx={27} ry={12} fill={C.outline} />
        <ellipse cx={footL.x + 10} cy={footL.y} rx={22} ry={8} fill="#e8e2d2" />
        <ellipse cx={footR.x + 8} cy={footR.y + 2} rx={27} ry={12} fill={C.outline} />
        <ellipse cx={footR.x + 8} cy={footR.y} rx={22} ry={8} fill="#f2ecdd" />
      </g>
      {/* torso hoodie */}
      <line
        x1={shoulder.x}
        y1={shoulder.y}
        x2={hip.x}
        y2={hip.y}
        stroke={C.outline}
        strokeWidth={66}
        strokeLinecap="round"
      />
      <line
        x1={shoulder.x}
        y1={shoulder.y}
        x2={hip.x}
        y2={hip.y}
        stroke={C.hoodie}
        strokeWidth={54}
        strokeLinecap="round"
      />
      <line
        x1={shoulder.x - 8}
        y1={shoulder.y + 34}
        x2={hip.x - 8}
        y2={hip.y - 12}
        stroke={C.hoodieLight}
        strokeWidth={7}
        strokeLinecap="round"
        opacity={0.65}
      />
      <path
        d={`M${hip.x - 26} ${hip.y - 12} L${hip.x + 26} ${hip.y - 12}`}
        stroke={C.outline}
        strokeWidth={5}
        strokeLinecap="round"
        opacity={0.45}
      />
      {/* back arm */}
      <polyline
        points={`${shoulder.x},${shoulder.y} ${elbowL.x},${elbowL.y} ${handL.x},${handL.y}`}
        fill="none"
        stroke={C.outline}
        strokeWidth={28}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points={`${shoulder.x},${shoulder.y} ${elbowL.x},${elbowL.y} ${handL.x},${handL.y}`}
        fill="none"
        stroke="#243a5a"
        strokeWidth={19}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={handL.x} cy={handL.y} r={16} fill={C.skin} stroke={C.outline} strokeWidth={5} />
      {/* head group */}
      <g>
        <circle cx={head.x - 6} cy={head.y + 6} r={headR + 8} fill={C.hoodieLight} stroke={C.outline} strokeWidth={7} />
        <circle cx={head.x} cy={head.y} r={headR} fill={C.skin} stroke={C.outline} strokeWidth={7} />
        <path
          d={`M${head.x - 48} ${head.y - 8} Q${head.x - 44} ${head.y - 52} ${head.x + 4} ${head.y - 54} Q${head.x - 18} ${head.y - 36} ${head.x - 30} ${head.y - 6} Z`}
          fill="#20283d"
          opacity={0.95}
        />
        <path
          d={`M${head.x - 47} ${head.y + 2} q-10 6 -2 16 q8 8 15 2`}
          fill={C.skin}
          stroke={C.outline}
          strokeWidth={5}
        />
        <g transform={`translate(${head.x - 4} ${head.y - 4})`}>
          <Face expression={expression} lookX={lookX} lookY={lookY} blink={closed ? 1 : blink} />
        </g>
        {/* cheek warmth */}
        <ellipse cx={head.x + 44} cy={head.y + 22} rx={9} ry={5} fill="#d97a6c" opacity={0.24} />
      </g>
      {/* front arm */}
      <polyline
        points={`${shoulder.x},${shoulder.y} ${elbowR.x},${elbowR.y} ${handR.x},${handR.y}`}
        fill="none"
        stroke={C.outline}
        strokeWidth={29}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points={`${shoulder.x},${shoulder.y} ${elbowR.x},${elbowR.y} ${handR.x},${handR.y}`}
        fill="none"
        stroke={C.hoodieLight}
        strokeWidth={20}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={handR.x} cy={handR.y} r={17} fill={C.skin} stroke={C.outline} strokeWidth={5} />
      {children}
    </g>
  );
};

export const figureHandWorld = (
  x: number,
  y: number,
  scale: number,
  pose: Pose,
  hand: "L" | "R",
): Pt => {
  const p = hand === "L" ? pose.handL : pose.handR;
  return { x: x + p.x * scale, y: y + p.y * scale };
};

export const figureHeadWorld = (x: number, y: number, scale: number, pose: Pose): Pt => ({
  x: x + pose.head.x * scale,
  y: y + pose.head.y * scale,
});

export const clampLook = (v: number): number => clamp(v, -1, 1);
