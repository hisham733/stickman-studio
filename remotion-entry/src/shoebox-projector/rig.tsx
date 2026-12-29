import React from "react";
import { C, clamp, lerp } from "./theme";

export type HeroExpression =
  | "neutral"
  | "bored"
  | "curious"
  | "excited"
  | "focused"
  | "confused"
  | "surprised"
  | "proud"
  | "happy"
  | "squint";

export type HandTarget = {
  readonly x: number;
  readonly y: number;
  /** +1 bends the elbow clockwise / down in screen coords, -1 counter-clockwise. */
  readonly bend?: 1 | -1;
  readonly grip?: number;
  readonly angle?: number;
  readonly point?: number;
  readonly hidden?: boolean;
};

export type FootTarget = {
  readonly x: number;
  readonly y: number;
  readonly bend?: 1 | -1;
};

export type HeroFace = {
  readonly expression?: HeroExpression;
  readonly lookX?: number;
  readonly lookY?: number;
  readonly mouthOpen?: number;
  readonly sweat?: number;
  readonly blush?: number;
  readonly sparkle?: number;
};

export type StickHeroProps = {
  readonly x: number;
  readonly y: number;
  readonly scale?: number;
  /** Degrees from vertical; positive leans toward screen-right. */
  readonly torsoAngle?: number;
  readonly headTilt?: number;
  readonly headTurn?: number;
  readonly leftHand?: HandTarget;
  readonly rightHand?: HandTarget;
  readonly leftFoot?: FootTarget;
  readonly rightFoot?: FootTarget;
  readonly face?: HeroFace;
  readonly accent?: string;
  readonly frame?: number;
  readonly blinkSeed?: number;
  readonly seated?: boolean;
  readonly showLegs?: boolean;
  readonly shadow?: boolean;
  readonly opacity?: number;
  readonly breatheAmp?: number;
};

type Pt = { readonly x: number; readonly y: number };

const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const mul = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });
const len = (a: Pt): number => Math.hypot(a.x, a.y);
const norm = (a: Pt): Pt => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l };
};
const deg = (rad: number): number => (rad * 180) / Math.PI;

const clampTarget = (root: Pt, target: Pt, min: number, max: number) => {
  const v = sub(target, root);
  const d = clamp(len(v), min, max);
  const u = norm(v);
  return { point: { x: root.x + u.x * d, y: root.y + u.y * d }, angle: Math.atan2(u.y, u.x) };
};

export const solveTwoBone = (
  root: Pt,
  target: Pt,
  l1: number,
  l2: number,
  bend: 1 | -1 = 1,
): { elbow: Pt; wrist: Pt; angle: number } => {
  const min = Math.abs(l1 - l2) + 0.01;
  const max = l1 + l2 - 0.01;
  const { point, angle } = clampTarget(root, target, min, max);
  const d = len(sub(point, root));
  const base = Math.atan2(point.y - root.y, point.x - root.x);
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const a = Math.acos(cosA);
  const eAngle = base + bend * a;
  const elbow = { x: root.x + Math.cos(eAngle) * l1, y: root.y + Math.sin(eAngle) * l1 };
  return { elbow, wrist: point, angle: deg(angle) };
};

export const blinkAt = (frame: number | undefined, seed = 0): number => {
  if (frame === undefined) return 0;
  const period = 74 + (seed % 5) * 6;
  const t = (frame + seed * 13 + 21) % period;
  if (t > 5) return 0;
  return Math.sin((t / 6) * Math.PI);
};

const Face: React.FC<{
  readonly expression: HeroExpression;
  readonly lookX: number;
  readonly lookY: number;
  readonly blink: number;
  readonly mouthOpen: number;
  readonly sweat: number;
  readonly blush: number;
  readonly sparkle: number;
  readonly turn: number;
}> = ({ expression, lookX, lookY, blink, mouthOpen, sweat, blush, sparkle, turn }) => {
  const ink = C.ink;
  let eyeOpen = 1;
  let browTilt = 0;
  let browRaise = 0;
  let mouth = "smile";
  let uneven = 0;

  if (expression === "bored") {
    eyeOpen = 0.55;
    browTilt = 0;
    mouth = "flat";
  } else if (expression === "curious") {
    eyeOpen = 1.05;
    browTilt = 0.35;
    browRaise = -6;
    mouth = "small";
  } else if (expression === "focused") {
    eyeOpen = 0.52;
    browTilt = 1;
    browRaise = 4;
    mouth = "tight";
  } else if (expression === "excited" || expression === "proud" || expression === "happy") {
    eyeOpen = expression === "excited" ? 1.15 : 0.94;
    browTilt = -0.25;
    browRaise = -7;
    mouth = "bigSmile";
  } else if (expression === "confused") {
    eyeOpen = 0.9;
    browTilt = 0.7;
    uneven = 1;
    mouth = "wavy";
  } else if (expression === "surprised") {
    eyeOpen = 1.25;
    browRaise = -12;
    mouth = "o";
  } else if (expression === "squint") {
    eyeOpen = 0.32;
    browTilt = 0.8;
    mouth = "tight";
  }

  const closed = blink > 0.55 || expression === "happy" || expression === "proud";
  const ry = 21 * eyeOpen * (1 - blink * 0.82);
  const lx = lookX * 5.5 + turn * 4;
  const ly = lookY * 4.5;
  const eyeY = -7;

  return (
    <g>
      {/* cheeks */}
      <ellipse cx={-35} cy={16} rx={14} ry={8} fill={C.coral} opacity={0.16 + blush * 0.24} />
      <ellipse cx={35} cy={16} rx={14} ry={8} fill={C.coral} opacity={0.16 + blush * 0.24} />

      {/* brows */}
      <path
        d={`M -42 ${-35 + browRaise + (uneven ? 4 : 0)} L -18 ${-35 + browRaise - browTilt * 8}`}
        stroke={ink}
        strokeWidth={7}
        strokeLinecap="round"
        fill="none"
      />
      <path
        d={`M 18 ${-35 + browRaise - (uneven ? 8 : 0)} L 42 ${-35 + browRaise + browTilt * 8}`}
        stroke={ink}
        strokeWidth={7}
        strokeLinecap="round"
        fill="none"
      />

      {/* eyes */}
      {closed ? (
        <>
          <path d="M -39 -7 Q -27 -17 -15 -7" stroke={ink} strokeWidth={7} fill="none" strokeLinecap="round" />
          <path d="M 15 -7 Q 27 -17 39 -7" stroke={ink} strokeWidth={7} fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <ellipse cx={-27} cy={eyeY} rx={16} ry={Math.max(2.6, ry)} fill="#FFFDF7" stroke={ink} strokeWidth={4.5} />
          <ellipse cx={27} cy={eyeY} rx={16} ry={Math.max(2.6, ry)} fill="#FFFDF7" stroke={ink} strokeWidth={4.5} />
          <circle cx={-27 + lx} cy={eyeY + ly} r={expression === "surprised" || expression === "excited" ? 7.6 : 8.4} fill={ink} />
          <circle cx={27 + lx} cy={eyeY + ly} r={expression === "surprised" || expression === "excited" ? 7.6 : 8.4} fill={ink} />
          <circle cx={-29 + lx} cy={eyeY + ly - 3} r={2.6} fill="#FFFFFF" />
          <circle cx={25 + lx} cy={eyeY + ly - 3} r={2.6} fill="#FFFFFF" />
          {sparkle > 0.05 ? (
            <>
              <path
                d={`M ${-38 + lx} ${eyeY - 12 + ly} l 3 6 l 6 2 l -6 2 l -3 6 l -2 -6 l -6 -2 l 6 -2 Z`}
                fill={C.gold}
                opacity={sparkle}
              />
              <path
                d={`M ${16 + lx} ${eyeY - 12 + ly} l 3 6 l 6 2 l -6 2 l -3 6 l -2 -6 l -6 -2 l 6 -2 Z`}
                fill={C.gold}
                opacity={sparkle}
              />
            </>
          ) : null}
        </>
      )}

      {/* nose */}
      <path d={`M ${turn * 6 + 2} 2 q 8 7 0 12`} stroke={ink} strokeWidth={4.5} fill="none" strokeLinecap="round" />

      {/* mouth */}
      {mouth === "flat" ? (
        <path d="M -14 31 L 14 31" stroke={ink} strokeWidth={6} strokeLinecap="round" />
      ) : null}
      {mouth === "tight" ? (
        <path d="M -15 32 Q 0 27 15 32" stroke={ink} strokeWidth={6} fill="none" strokeLinecap="round" />
      ) : null}
      {mouth === "small" ? (
        <ellipse cx={turn * 5} cy={32} rx={7} ry={6 + mouthOpen * 4} fill="#7A2F2F" stroke={ink} strokeWidth={4.5} />
      ) : null}
      {mouth === "smile" ? (
        <path
          d={`M -16 27 Q ${turn * 5} ${41 + mouthOpen * 14} 17 27`}
          stroke={ink}
          strokeWidth={6}
          fill={mouthOpen > 0.25 ? "#7A2F2F" : "none"}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : null}
      {mouth === "bigSmile" ? (
        <>
          <path
            d={`M -22 26 Q 0 ${34 + mouthOpen * 12} 22 26 Q 0 ${54 + mouthOpen * 14} -22 26 Z`}
            fill="#6A2529"
            stroke={ink}
            strokeWidth={5.5}
            strokeLinejoin="round"
          />
          <path d="M -14 36 Q 0 41 14 36" stroke="#FFE8DD" strokeWidth={4} fill="none" strokeLinecap="round" />
        </>
      ) : null}
      {mouth === "o" ? (
        <ellipse cx={turn * 4} cy={35} rx={11} ry={14 + mouthOpen * 6} fill="#6A2529" stroke={ink} strokeWidth={5.5} />
      ) : null}
      {mouth === "wavy" ? (
        <path
          d="M -18 34 Q -9 26 0 33 T 18 32"
          stroke={ink}
          strokeWidth={6}
          fill="none"
          strokeLinecap="round"
        />
      ) : null}

      {sweat > 0.05 ? (
        <path
          d="M 48 -22 q 10 14 0 20 q -10 -6 0 -20 Z"
          fill={C.sky}
          opacity={sweat}
          stroke={ink}
          strokeWidth={3}
        />
      ) : null}
    </g>
  );
};

const Hand: React.FC<{
  readonly p: Pt;
  readonly angle: number;
  readonly grip: number;
  readonly point: number;
  readonly scale: number;
  readonly skin: string;
  readonly accent: string;
}> = ({ p, angle, grip, point, scale, skin, accent }) => {
  const g = clamp(grip);
  const extended = clamp(1 - g * 0.72 - point * 0.35, 0.24, 1);
  return (
    <g transform={`translate(${p.x} ${p.y}) rotate(${angle})`}>
      {/* palm */}
      <ellipse cx={2 * scale} cy={0} rx={13 * scale} ry={12 * scale} fill={skin} stroke={C.ink} strokeWidth={4.5} />
      {/* curled fingers */}
      <path
        d={`M ${10 * scale} ${-8 * scale} q ${13 * scale * extended} ${-5 * scale} ${19 * scale * extended} ${2 * scale}`}
        stroke={C.ink}
        strokeWidth={9 * scale}
        strokeLinecap="round"
        fill="none"
      />
      <path
        d={`M ${10 * scale} ${-8 * scale} q ${13 * scale * extended} ${-5 * scale} ${19 * scale * extended} ${2 * scale}`}
        stroke={skin}
        strokeWidth={4.5 * scale}
        strokeLinecap="round"
        fill="none"
      />
      <path
        d={`M ${12 * scale} ${1 * scale} q ${13 * scale * extended} ${1 * scale} ${20 * scale * extended} ${3 * scale}`}
        stroke={C.ink}
        strokeWidth={9 * scale}
        strokeLinecap="round"
        fill="none"
      />
      <path
        d={`M ${12 * scale} ${1 * scale} q ${13 * scale * extended} ${1 * scale} ${20 * scale * extended} ${3 * scale}`}
        stroke={skin}
        strokeWidth={4.5 * scale}
        strokeLinecap="round"
        fill="none"
      />
      <path
        d={`M ${9 * scale} ${8 * scale} q ${10 * scale * extended} ${8 * scale} ${15 * scale * extended} ${8 * scale}`}
        stroke={C.ink}
        strokeWidth={8 * scale}
        strokeLinecap="round"
        fill="none"
      />
      <path
        d={`M ${9 * scale} ${8 * scale} q ${10 * scale * extended} ${8 * scale} ${15 * scale * extended} ${8 * scale}`}
        stroke={skin}
        strokeWidth={4 * scale}
        strokeLinecap="round"
        fill="none"
      />
      {/* pointing index finger */}
      {point > 0.02 ? (
        <>
          <path
            d={`M ${10 * scale} ${-7 * scale} L ${(13 + point * 22) * scale} ${-9 * scale}`}
            stroke={C.ink}
            strokeWidth={9.5 * scale}
            strokeLinecap="round"
          />
          <path
            d={`M ${10 * scale} ${-7 * scale} L ${(13 + point * 22) * scale} ${-9 * scale}`}
            stroke={skin}
            strokeWidth={5 * scale}
            strokeLinecap="round"
          />
        </>
      ) : null}
      {/* thumb */}
      <path
        d={`M ${-5 * scale} ${-6 * scale} q ${-9 * scale} ${-12 * scale} ${-15 * scale} ${-8 * scale}`}
        stroke={C.ink}
        strokeWidth={10 * scale}
        strokeLinecap="round"
        fill="none"
      />
      <path
        d={`M ${-5 * scale} ${-6 * scale} q ${-9 * scale} ${-12 * scale} ${-15 * scale} ${-8 * scale}`}
        stroke={skin}
        strokeWidth={5.5 * scale}
        strokeLinecap="round"
        fill="none"
      />
      {/* cuff accent */}
      <path
        d={`M ${-12 * scale} ${-10 * scale} L ${-15 * scale} ${10 * scale}`}
        stroke={accent}
        strokeWidth={7 * scale}
        strokeLinecap="round"
      />
    </g>
  );
};

const Limb: React.FC<{
  readonly a: Pt;
  readonly b: Pt;
  readonly c?: Pt;
  readonly width: number;
  readonly color?: string;
  readonly accent?: string;
  readonly foot?: boolean;
}> = ({ a, b, c, width, color = C.ink, accent, foot }) => {
  const highlight = "#24364D";
  return (
    <g>
      <path
        d={c ? `M ${a.x} ${a.y} L ${b.x} ${b.y} L ${c.x} ${c.y}` : `M ${a.x} ${a.y} L ${b.x} ${b.y}`}
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d={c ? `M ${a.x} ${a.y} L ${b.x} ${b.y} L ${c.x} ${c.y}` : `M ${a.x} ${a.y} L ${b.x} ${b.y}`}
        stroke={highlight}
        strokeWidth={width * 0.3}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        opacity={0.7}
      />
      {accent ? (
        <path
          d={c ? `M ${a.x} ${a.y} L ${b.x} ${b.y} L ${c.x} ${c.y}` : `M ${a.x} ${a.y} L ${b.x} ${b.y}`}
          stroke={accent}
          strokeWidth={width * 0.18}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          opacity={0.35}
          strokeDasharray="3 28"
        />
      ) : null}
      {foot && c ? (
        <path
          d={`M ${c.x - 4} ${c.y + 2} q 22 4 34 0`}
          stroke={C.ink}
          strokeWidth={width * 0.9}
          strokeLinecap="round"
          fill="none"
        />
      ) : null}
    </g>
  );
};

export const StickHero: React.FC<StickHeroProps> = ({
  x,
  y,
  scale = 1,
  torsoAngle = 0,
  headTilt = 0,
  headTurn = 0,
  leftHand,
  rightHand,
  leftFoot,
  rightFoot,
  face = {},
  accent = C.teal,
  frame,
  blinkSeed = 0,
  showLegs = true,
  shadow = true,
  opacity = 1,
  breatheAmp = 1,
}) => {
  const s = scale;
  const torsoLen = 156 * s;
  const shoulderHalf = 34 * s;
  const headOffset = 78 * s;
  const headR = 58 * s;
  const upperArm = 96 * s;
  const lowerArm = 92 * s;
  const thigh = 116 * s;
  const shin = 112 * s;

  const breathe = Math.sin((frame ?? 0) * 0.085 + blinkSeed) * 2.2 * s * breatheAmp;
  const a = (torsoAngle * Math.PI) / 180;
  const along = { x: Math.sin(a), y: -Math.cos(a) };
  const across = { x: Math.cos(a), y: Math.sin(a) };
  const hip = { x, y };
  const neck = { x: x + along.x * (torsoLen + breathe), y: y + along.y * (torsoLen + breathe) };
  const shoulderL = add(neck, mul(across, -shoulderHalf));
  const shoulderR = add(neck, mul(across, shoulderHalf));
  const headC = {
    x: neck.x + along.x * headOffset + across.x * headTurn * 4 * s,
    y: neck.y + along.y * headOffset + across.y * headTurn * 4 * s,
  };

  const lhTarget: Pt = leftHand ?? add(shoulderL, { x: -26 * s, y: 150 * s });
  const rhTarget: Pt = rightHand ?? add(shoulderR, { x: 26 * s, y: 150 * s });
  const lArm = solveTwoBone(shoulderL, lhTarget, upperArm, lowerArm, leftHand?.bend ?? 1);
  const rArm = solveTwoBone(shoulderR, rhTarget, upperArm, lowerArm, rightHand?.bend ?? -1);

  const lfTarget: Pt = leftFoot ?? { x: hip.x - 36 * s, y: hip.y + thigh + shin - 2 * s };
  const rfTarget: Pt = rightFoot ?? { x: hip.x + 36 * s, y: hip.y + thigh + shin - 2 * s };
  const lLeg = solveTwoBone(hip, lfTarget, thigh, shin, leftFoot?.bend ?? -1);
  const rLeg = solveTwoBone(hip, rfTarget, thigh, shin, rightFoot?.bend ?? -1);

  const blink = blinkAt(frame, blinkSeed);
  const expression = face.expression ?? "neutral";
  const lookX = clamp(face.lookX ?? 0, -1, 1);
  const lookY = clamp(face.lookY ?? 0, -1, 1);
  const mouthOpen = clamp(face.mouthOpen ?? (expression === "excited" || expression === "surprised" ? 0.7 : 0.25));
  const armW = 20 * s;
  const legW = 22 * s;

  const lHidden = leftHand?.hidden ?? false;
  const rHidden = rightHand?.hidden ?? false;

  return (
    <g opacity={opacity}>
      {shadow ? (
        <ellipse
          cx={hip.x}
          cy={(leftFoot?.y ?? hip.y + thigh + shin) + 14 * s}
          rx={92 * s}
          ry={18 * s}
          fill="#050912"
          opacity={0.36}
        />
      ) : null}

      {/* legs behind torso */}
      {showLegs ? (
        <>
          <Limb a={hip} b={lLeg.elbow} c={lLeg.wrist} width={legW} accent={accent} foot />
          <Limb a={hip} b={rLeg.elbow} c={rLeg.wrist} width={legW} accent={accent} foot />
        </>
      ) : null}

      {/* torso */}
      <path
        d={`M ${hip.x} ${hip.y} L ${neck.x} ${neck.y}`}
        stroke={C.ink}
        strokeWidth={25 * s}
        strokeLinecap="round"
      />
      <path
        d={`M ${hip.x} ${hip.y} L ${neck.x} ${neck.y}`}
        stroke="#22344D"
        strokeWidth={8 * s}
        strokeLinecap="round"
        opacity={0.85}
      />
      {/* hoodie hem / neck accent */}
      <path
        d={`M ${lerp(hip.x, neck.x, 0.07)} ${lerp(hip.y, neck.y, 0.07)} L ${lerp(hip.x, neck.x, 0.2)} ${lerp(hip.y, neck.y, 0.2)}`}
        stroke={accent}
        strokeWidth={27 * s}
        strokeLinecap="round"
      />
      <path
        d={`M ${shoulderL.x} ${shoulderL.y} Q ${neck.x + along.x * 12 * s} ${neck.y + along.y * 12 * s} ${shoulderR.x} ${shoulderR.y}`}
        stroke={accent}
        strokeWidth={13 * s}
        strokeLinecap="round"
        fill="none"
      />

      {/* back arm first, then head, then front arms */}
      <Limb a={shoulderL} b={lArm.elbow} c={lArm.wrist} width={armW} accent={accent} />
      {!lHidden ? (
        <Hand
          p={lArm.wrist}
          angle={leftHand?.angle ?? lArm.angle}
          grip={leftHand?.grip ?? 0.25}
          point={leftHand?.point ?? 0}
          scale={s}
          skin={C.paper}
          accent={accent}
        />
      ) : null}

      {/* neck + head */}
      <g transform={`rotate(${headTilt} ${headC.x} ${headC.y})`}>
        <path
          d={`M ${neck.x} ${neck.y} L ${headC.x} ${headC.y + 18 * s}`}
          stroke={C.ink}
          strokeWidth={11 * s}
          strokeLinecap="round"
        />
        <circle cx={headC.x} cy={headC.y} r={headR} fill="#F4C79E" stroke={C.ink} strokeWidth={7 * s} />
        {/* hair swoosh */}
        <path
          d={`M ${headC.x - 54 * s} ${headC.y - 20 * s} Q ${headC.x - 44 * s} ${headC.y - 74 * s} ${headC.x + 4 * s} ${headC.y - 62 * s} Q ${headC.x + 44 * s} ${headC.y - 66 * s} ${headC.x + 56 * s} ${headC.y - 26 * s} Q ${headC.x + 28 * s} ${headC.y - 44 * s} ${headC.x + 8 * s} ${headC.y - 38 * s} Q ${headC.x - 24 * s} ${headC.y - 50 * s} ${headC.x - 40 * s} ${headC.y - 14 * s} Z`}
          fill={C.ink}
        />
        <path
          d={`M ${headC.x + 2 * s} ${headC.y - 61 * s} q ${16 * s} ${-18 * s} ${28 * s} ${-8 * s}`}
          stroke={C.ink}
          strokeWidth={9 * s}
          strokeLinecap="round"
          fill="none"
        />
        <g transform={`translate(${headC.x} ${headC.y}) scale(${s})`}>
          <Face
            expression={expression}
            lookX={lookX}
            lookY={lookY}
            blink={blink}
            mouthOpen={mouthOpen}
            sweat={face.sweat ?? 0}
            blush={face.blush ?? 0}
            sparkle={face.sparkle ?? 0}
            turn={headTurn}
          />
        </g>
      </g>

      {/* right arm on top */}
      <Limb a={shoulderR} b={rArm.elbow} c={rArm.wrist} width={armW} accent={accent} />
      {!rHidden ? (
        <Hand
          p={rArm.wrist}
          angle={rightHand?.angle ?? rArm.angle}
          grip={rightHand?.grip ?? 0.25}
          point={rightHand?.point ?? 0}
          scale={s}
          skin={C.paper}
          accent={accent}
        />
      ) : null}
    </g>
  );
};

/** A standalone large hand for overhead shots (forearm enters from an edge). */
export const OverheadHand: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly angle?: number;
  readonly scale?: number;
  readonly grip?: number;
  readonly skin?: string;
  readonly accent?: string;
  readonly forearmFrom?: "top" | "bottom" | "left" | "right";
  readonly sleeve?: boolean;
}> = ({
  x,
  y,
  angle = 0,
  scale = 1,
  grip = 0.4,
  skin = C.paper,
  accent = C.teal,
  forearmFrom,
  sleeve = true,
}) => {
  const fromAngle =
    forearmFrom === "top" ? -90 : forearmFrom === "left" ? 180 : forearmFrom === "right" ? 0 : 90;
  const a = (fromAngle * Math.PI) / 180;
  const armLen = 260 * scale;
  const elbow = { x: x - Math.cos(a) * armLen * 0.55 + Math.sin(a) * 40 * scale, y: y - Math.sin(a) * armLen * 0.55 - Math.cos(a) * 40 * scale };
  const start = { x: x - Math.cos(a) * armLen, y: y - Math.sin(a) * armLen };
  return (
    <g>
      {sleeve ? (
        <>
          <path
            d={`M ${start.x} ${start.y} L ${elbow.x} ${elbow.y} L ${x} ${y}`}
            stroke={C.ink}
            strokeWidth={32 * scale}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d={`M ${start.x} ${start.y} L ${elbow.x} ${elbow.y}`}
            stroke={accent}
            strokeWidth={15 * scale}
            strokeLinecap="round"
            opacity={0.55}
          />
        </>
      ) : null}
      <Hand p={{ x, y }} angle={angle} grip={grip} point={0} scale={scale * 1.35} skin={skin} accent={accent} />
    </g>
  );
};
