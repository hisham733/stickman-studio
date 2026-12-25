import React from "react";
import { blinkAt, clamp, FPS, lerp, V2 } from "./lib";
import { BLUE, BLUE_DARK, BLUE_LIGHT, INK, RED, RED_DARK, RED_LIGHT } from "./theme";

/* ------------------------------------------------------------------ */
/*  Pose + IK                                                          */
/* ------------------------------------------------------------------ */

export type Pose = {
  hipDrop?: number;
  hipX?: number;
  lean?: number;
  headTilt?: number;
  footNear?: V2;
  footFar?: V2;
  handNear?: V2;
  handFar?: V2;
  armBendNear?: 1 | -1;
  armBendFar?: 1 | -1;
  scarfLift?: number;
};

export type Expression = {
  brow?: number; // + determined / angry, - worried
  eyeOpen?: number;
  mouth?: number; // -1 frown .. +1 smile
  open?: number; // mouth opening 0..1
  look?: V2;
  sweat?: number;
  tear?: number;
  sparkle?: number;
  goldEyes?: number;
};

export const EXPR: Record<string, Expression> = {
  neutral: { brow: 0, eyeOpen: 1, mouth: 0, open: 0, look: [0, 0] },
  determined: { brow: 0.65, eyeOpen: 0.92, mouth: 0.12, open: 0, look: [0.15, 0] },
  curious: { brow: 0.15, eyeOpen: 1.08, mouth: 0.18, open: 0.1, look: [0.3, 0] },
  excited: { brow: 0.3, eyeOpen: 1.14, mouth: 1, open: 0.38, look: [0.2, 0] },
  strained: { brow: 0.85, eyeOpen: 0.72, mouth: -0.2, open: 0.42, look: [0.1, 0.2] },
  exhausted: { brow: -0.15, eyeOpen: 0.62, mouth: -0.1, open: 0.25, look: [0.05, 0.35] },
  surprised: { brow: 0.25, eyeOpen: 1.35, mouth: 0, open: 0.35, look: [0.1, 0.05] },
  awe: { brow: -0.25, eyeOpen: 1.32, mouth: 0.45, open: 0.42, look: [0.05, 0.08] },
  celebrate: { brow: 0.35, eyeOpen: 0.95, mouth: 1, open: 0.7, look: [0.1, -0.05] },
  mock: { brow: 0.4, eyeOpen: 0.8, mouth: 0.85, open: 0.62, look: [0.2, 0] },
  greedy: { brow: 0.5, eyeOpen: 1.15, mouth: 0.7, open: 0.3, look: [0.25, 0.05] },
  panic: { brow: -0.65, eyeOpen: 1.36, mouth: -0.4, open: 0.45, look: [0, 0] },
  devastated: { brow: -0.95, eyeOpen: 0.92, mouth: -0.85, open: 0.18, look: [0.05, 0.25], tear: 1, goldEyes: 0.7 },
  sad: { brow: -0.8, eyeOpen: 0.7, mouth: -0.65, open: 0, look: [0, 0.55], tear: 0.8 },
  content: { brow: -0.15, eyeOpen: 0.82, mouth: 0.55, open: 0, look: [0.1, 0.2] },
};

export const DEFAULT_POSE: Required<Pose> = {
  hipDrop: 7,
  hipX: 0,
  lean: 0,
  headTilt: 0,
  footNear: [22, 0],
  footFar: [-24, 0],
  handNear: [28, 102],
  handFar: [-22, 100],
  armBendNear: 1,
  armBendFar: 1,
  scarfLift: 0.12,
};

export const LEG = 142;
export const TORSO = 112;
export const SHOULDER_AT = 98;
export const NECK_AT = 124;
export const HEAD_R = 44;
export const HEAD_AT = 164;
export const UPPER = 63;
export const FORE = 63;

export const fullPose = (pose?: Pose): Required<Pose> => ({ ...DEFAULT_POSE, ...(pose ?? {}) });

const lerpV = (a: V2, b: V2, t: number): V2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export const mixPose = (a: Pose, b: Pose, t: number): Pose => {
  const pa = fullPose(a);
  const pb = fullPose(b);
  const c = clamp(t);
  return {
    hipDrop: pa.hipDrop + (pb.hipDrop - pa.hipDrop) * c,
    hipX: pa.hipX + (pb.hipX - pa.hipX) * c,
    lean: pa.lean + (pb.lean - pa.lean) * c,
    headTilt: pa.headTilt + (pb.headTilt - pa.headTilt) * c,
    footNear: lerpV(pa.footNear, pb.footNear, c),
    footFar: lerpV(pa.footFar, pb.footFar, c),
    handNear: lerpV(pa.handNear, pb.handNear, c),
    handFar: lerpV(pa.handFar, pb.handFar, c),
    armBendNear: pa.armBendNear,
    armBendFar: pa.armBendFar,
    scarfLift: (pa.scarfLift ?? 0.12) + ((pb.scarfLift ?? 0.12) - (pa.scarfLift ?? 0.12)) * c,
  };
};

type LimbSolution = { joint: V2; end: V2 };

const solveLimb = (root: V2, target: V2, l1: number, l2: number, bend: 1 | -1): LimbSolution => {
  let dx = target[0] - root[0];
  let dy = target[1] - root[1];
  let d = Math.hypot(dx, dy);
  const maxD = l1 + l2 - 0.01;
  const minD = Math.abs(l1 - l2) + 0.01;
  if (d < 0.0001) {
    dx = 0;
    dy = 1;
    d = 1;
  }
  const targetD = clamp(d, minD, maxD);
  const ux = dx / d;
  const uy = dy / d;
  const endX = root[0] + ux * targetD;
  const endY = root[1] + uy * targetD;
  const along = (l1 * l1 - l2 * l2 + targetD * targetD) / (2 * targetD);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const px = -uy;
  const py = ux;
  return {
    joint: [root[0] + ux * along + px * h * bend, root[1] + uy * along + py * h * bend],
    end: [endX, endY],
  };
};

export type Solved = {
  p: Required<Pose>;
  hip: V2;
  shoulder: V2;
  neckBase: V2;
  head: V2;
  headRot: number;
  elbowNear: V2;
  elbowFar: V2;
  handNear: V2;
  handFar: V2;
  kneeNear: V2;
  kneeFar: V2;
  footNear: V2;
  footFar: V2;
};

export const solvePose = (pose?: Pose): Solved => {
  const p = fullPose(pose);
  const hip: V2 = [p.hipX, -(LEG - p.hipDrop)];
  const lr = (p.lean * Math.PI) / 180;
  const up: V2 = [Math.sin(lr), -Math.cos(lr)];
  const shoulder: V2 = [hip[0] + up[0] * SHOULDER_AT, hip[1] + up[1] * SHOULDER_AT];
  const neckBase: V2 = [hip[0] + up[0] * TORSO, hip[1] + up[1] * TORSO];
  const headRot = p.lean * 0.35 + p.headTilt;
  const head: V2 = [hip[0] + up[0] * HEAD_AT, hip[1] + up[1] * HEAD_AT];

  const legNear = solveLimb(hip, p.footNear, LEG / 2, LEG / 2, -1);
  const legFar = solveLimb(hip, p.footFar, LEG / 2, LEG / 2, -1);
  const armNear = solveLimb(shoulder, [shoulder[0] + p.handNear[0], shoulder[1] + p.handNear[1]], UPPER, FORE, p.armBendNear);
  const armFar = solveLimb(shoulder, [shoulder[0] + p.handFar[0], shoulder[1] + p.handFar[1]], UPPER, FORE, p.armBendFar);

  return {
    p,
    hip,
    shoulder,
    neckBase,
    head,
    headRot,
    elbowNear: armNear.joint,
    elbowFar: armFar.joint,
    handNear: armNear.end,
    handFar: armFar.end,
    kneeNear: legNear.joint,
    kneeFar: legFar.joint,
    footNear: legNear.end,
    footFar: legFar.end,
  };
};

/** Pickaxe angle (deg, 0 = up, + toward facing direction) that puts the pick tip at a ground target. */
export const pickAngleForTip = (hand: V2, tip: V2, handle = 196): number => {
  const dx = tip[0] - hand[0];
  const dy = tip[1] - hand[1];
  return (Math.atan2(dx, -dy) * 180) / Math.PI;
};

/* ------------------------------------------------------------------ */
/*  Shared pose generators                                             */
/* ------------------------------------------------------------------ */

/** Natural walk / run cycle. phase is in cycles (1 = two steps). */
export const locomotionPose = (
  phase: number,
  opts: {
    run?: boolean;
    lean?: number;
    stride?: number;
    lift?: number;
    armAmp?: number;
    baseDrop?: number;
    bob?: number;
    headTilt?: number;
    carryPick?: boolean;
  } = {},
): Pose => {
  const run = opts.run ?? false;
  const stride = opts.stride ?? (run ? 62 : 42);
  const lift = opts.lift ?? (run ? 58 : 26);
  const armAmp = opts.armAmp ?? (run ? 50 : 34);
  const baseDrop = opts.baseDrop ?? (run ? 18 : 12);
  const bob = opts.bob ?? (run ? 11 : 6);
  const w = phase * Math.PI * 2;
  const sn = Math.sin(w);
  const cs = Math.cos(w);
  const footNear: V2 = [stride * cs + 4, -lift * Math.max(0, -sn)];
  const footFar: V2 = [-stride * cs - 4, -lift * Math.max(0, sn)];
  const drop = baseDrop + bob * (0.5 + 0.5 * Math.cos(w * 2));
  const pose: Pose = {
    hipDrop: drop,
    lean: opts.lean ?? (run ? 23 : 8),
    headTilt: opts.headTilt ?? (run ? -5 : -2),
    footNear,
    footFar,
    handNear: [10 - armAmp * cs, 34 + (armAmp * 0.55) * cs],
    handFar: [10 + armAmp * cs, 34 - (armAmp * 0.55) * cs],
    scarfLift: run ? 0.82 : 0.34 + 0.05 * sn,
  };
  if (opts.carryPick) {
    pose.handNear = [44 + 6 * cs, 28 + 5 * Math.cos(w * 2)];
    pose.handFar = [10 + armAmp * 0.8 * cs, 50 - 26 * cs];
    pose.scarfLift = run ? 0.9 : 0.42;
  }
  return pose;
};

/** One dig cycle. Contact occurs around phase 0.54. phase in cycles. */
export const digPose = (phase: number, opts: { power?: number; drop?: number } = {}): Pose => {
  const power = opts.power ?? 1;
  const baseDrop = opts.drop ?? 0;
  const ph = ((phase % 1) + 1) % 1;
  // key points across the swing
  const stops: Array<[number, number]> = [
    [0.0, 0],
    [0.3, 1],
    [0.42, 1.35],
    [0.5, 2],
    [0.58, 2.75],
    [0.68, 2.5],
    [0.86, 1.2],
    [1.0, 0],
  ];
  // manually shaped envelope keyed by phase
  let val = 0;
  for (let i = 0; i < stops.length - 1; i++) {
    const [p0, v0] = stops[i];
    const [p1, v1] = stops[i + 1];
    if (ph >= p0 && ph <= p1) {
      const t = (ph - p0) / (p1 - p0);
      const e = t * t * (3 - 2 * t);
      val = v0 + (v1 - v0) * e;
      break;
    }
  }
  // val: 0 = neutral ready, 1 = top of wind-up, 2 = impact, 2.75 = deepest follow-through
  const wind = clamp(Math.min(val, 2));
  const hit = clamp(val - 1);
  const lean = -10 * wind + 13 * hit + 26 * hit * hit;
  const drop = 8 + (opts.drop ?? 0) + 9 * wind + 34 * hit * hit;
  const handNear: V2 = [
    lerp(20, -8, clamp(wind)) + 104 * hit * (0.86 + 0.14 * power),
    lerp(86, -102, clamp(wind)) + 188 * hit,
  ];
  const handFar: V2 = [
    -18 - 6 * hit + 4 * Math.sin(phase * Math.PI * 2),
    70 + 4 * hit,
  ];
  return {
    hipDrop: baseDrop + drop,
    hipX: 6 * hit,
    lean,
    headTilt: -8 * wind + 16 * hit,
    footNear: [32 + 9 * hit, 0],
    footFar: [-34 - 8 * hit, 0],
    handNear,
    handFar,
    armBendNear: 1,
    armBendFar: 1,
    scarfLift: 0.16 + 0.16 * hit,
  };
};

/** Pickaxe angle that pairs with digPose at a given phase. */
export const digPickAngle = (phase: number): number => {
  const ph = ((phase % 1) + 1) % 1;
  const stops: Array<[number, number]> = [
    [0.0, -24],
    [0.3, -42],
    [0.42, -14],
    [0.5, 20],
    [0.58, 118],
    [0.68, 112],
    [0.86, 28],
    [1.0, -24],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [p0, v0] = stops[i];
    const [p1, v1] = stops[i + 1];
    if (ph >= p0 && ph <= p1) {
      const t = (ph - p0) / (p1 - p0);
      const e = t * t * (3 - 2 * t);
      return v0 + (v1 - v0) * e;
    }
  }
  return stops[stops.length - 1][1];
};

/**
 * Dig-cycle phase. `start` is the shifted cycle origin = firstImpactFrame - (1 - impactPhase) * period,
 * so the pick tip lands exactly on the declared impact frames.
 */
export const phaseAt = (frame: number, start: number, period: number, impactPhase = 0.54) => {
  const firstHit = start + (1 - impactPhase) * period;
  return (((frame - firstHit) / period + impactPhase) % 1 + 1) % 1;
};

export const hold = (frame: number, fps = FPS) => frame / fps;

/* ------------------------------------------------------------------ */
/*  Pickaxe                                                            */
/* ------------------------------------------------------------------ */

export const PICK_HANDLE = 204;

export const PickaxeShape: React.FC<{
  x: number;
  y: number;
  angle: number;
  scale?: number;
  opacity?: number;
  steel?: string;
  grip?: boolean;
  blur?: boolean;
}> = ({ x, y, angle, scale = 1, opacity = 1, steel = "#4a5360", grip = true, blur = false }) => {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`} opacity={opacity}>
      <g filter={blur ? "url(#liBlur2)" : undefined}>
        {/* handle shadow */}
        <line x1={3} y1={48} x2={3} y2={-196} stroke="#000" strokeWidth={14} strokeLinecap="round" opacity={0.28} />
        {/* wooden handle */}
        <line x1={0} y1={48} x2={0} y2={-198} stroke="#6d4226" strokeWidth={13} strokeLinecap="round" />
        <line x1={-2.6} y1={46} x2={-2.6} y2={-196} stroke="#b87c4c" strokeWidth={3.6} strokeLinecap="round" />
        {/* grip wrap */}
        <rect x={-9.5} y={-18} width={19} height={38} rx={5} fill="#4d2f1a" />
        <path d="M -9 -8 L 9 -12 M -9 0 L 9 -4 M -9 8 L 9 4 M -9 16 L 9 12" stroke="#c4915e" strokeWidth={1.8} opacity={0.7} />
        {/* butt cap */}
        <rect x={-9} y={40} width={18} height={12} rx={4} fill={steel} stroke="#0b0d11" strokeWidth={3} />
        {/* steel head */}
        <path
          d="M -76 -179 C -48 -199 -20 -208 0 -208 C 24 -208 52 -200 76 -184 L 69 -173 C 48 -184 25 -191 2 -191 C -18 -191 -42 -183 -66 -166 Z"
          fill={steel}
          stroke="#090b0f"
          strokeWidth={5}
          strokeLinejoin="round"
        />
        <path d="M -65 -176 C -40 -193 -18 -200 2 -200 C 24 -200 46 -193 65 -180" fill="none" stroke="#b8c1cc" strokeWidth={3.2} strokeLinecap="round" opacity={0.85} />
        <path d="M -78 -177 L -72 -172 M 73 -186 L 67 -180" stroke="#dce3ec" strokeWidth={2.4} strokeLinecap="round" opacity={0.7} />
        {/* collar */}
        <rect x={-10} y={-202} width={20} height={13} rx={4} fill="#2c323b" stroke="#0a0c10" strokeWidth={3} />
        {grip && <circle cx={0} cy={2} r={8.5} fill={INK} />}
      </g>
    </g>
  );
};

/* ------------------------------------------------------------------ */
/*  Character                                                          */
/* ------------------------------------------------------------------ */

export type StickmanProps = {
  frame: number;
  x: number;
  y: number;
  scale?: number;
  facing?: 1 | -1;
  scarf: "red" | "blue";
  pose?: Pose;
  expression?: Expression;
  autoBlink?: boolean;
  blinkSeed?: number;
  glow?: number;
  opacity?: number;
  shadow?: boolean;
  shadowOpacity?: number;
  pickaxe?: { angle: number; length?: number } | null;
  scarfLift?: number;
  scarfPhase?: number;
};

const f2 = (n: number) => Math.round(n * 10) / 10;

export const Stickman: React.FC<StickmanProps> = ({
  frame,
  x,
  y,
  scale = 1,
  facing = 1,
  scarf,
  pose,
  expression,
  autoBlink = true,
  blinkSeed = 0,
  glow = 0,
  opacity = 1,
  shadow = true,
  shadowOpacity = 0.34,
  pickaxe = null,
  scarfLift,
  scarfPhase = 0,
}) => {
  const s = solvePose(pose);
  const p = s.p;
  const ex: Expression = { brow: 0, eyeOpen: 1, mouth: 0, open: 0, look: [0, 0], ...(expression ?? {}) };
  const flow = scarfLift ?? p.scarfLift ?? 0.12;
  const windT = frame + scarfPhase;

  const pal =
    scarf === "red"
      ? { main: RED, light: RED_LIGHT, dark: RED_DARK, glow: "#ff7e5c" }
      : { main: BLUE, light: BLUE_LIGHT, dark: BLUE_DARK, glow: "#7ec4ff" };

  const legPath = (hip: V2, knee: V2, foot: V2, color: string, w: number) => (
    <g>
      <path d={`M ${f2(hip[0])} ${f2(hip[1])} L ${f2(knee[0])} ${f2(knee[1])} L ${f2(foot[0])} ${f2(foot[1])}`} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
      <line x1={f2(foot[0] - 5)} y1={f2(foot[1])} x2={f2(foot[0] + 21)} y2={f2(foot[1] + 0.5)} stroke={color} strokeWidth={w} strokeLinecap="round" />
    </g>
  );

  const armPath = (shoulder: V2, elbow: V2, hand: V2, color: string, w: number) => (
    <path d={`M ${f2(shoulder[0])} ${f2(shoulder[1])} L ${f2(elbow[0])} ${f2(elbow[1])} L ${f2(hand[0])} ${f2(hand[1])}`} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
  );

  /* Scarf geometry */
  const lr = (p.lean * Math.PI) / 180;
  const up: V2 = [Math.sin(lr), -Math.cos(lr)];
  const knot: V2 = [
    s.neckBase[0] - up[0] * 6 - Math.cos(lr) * 21,
    s.neckBase[1] - up[1] * 6 + Math.sin(lr) * 21,
  ];
  const tails = [
    { len: 96 + 4 * Math.sin(windT * 0.05 + 0.4), w: 15, phase: 0.2 },
    { len: 78 + 5 * Math.sin(windT * 0.06 + 1.7), w: 12, phase: 1.4 },
  ].map((t, i) => {
    const lift = flow;
    const dx = -t.len * (0.86 + 0.04 * i);
    const dy = t.len * (0.36 - 0.9 * lift) + (i === 0 ? 8 : -2);
    const wv = Math.sin(windT * 0.2 - i * 1.2 + t.phase) * (7 + 8 * Math.abs(lift));
    const wv2 = Math.sin(windT * 0.33 + i * 2.1 + t.phase) * (3 + 4 * Math.abs(lift));
    const start: V2 = [knot[0] + i * 3, knot[1] + i * 6 - 2];
    const c1: V2 = [start[0] + dx * 0.34, start[1] + dy * 0.42 - wv * 0.5];
    const c2: V2 = [start[0] + dx * 0.68, start[1] + dy * 0.72 + wv];
    const end: V2 = [start[0] + dx + wv2, start[1] + dy + wv * 0.4];
    return {
      d: `M ${f2(start[0])} ${f2(start[1])} C ${f2(c1[0])} ${f2(c1[1])}, ${f2(c2[0])} ${f2(c2[1])}, ${f2(end[0])} ${f2(end[1])}`,
      w: t.w,
    };
  });

  const eyeOpen = clamp((ex.eyeOpen ?? 1) * (autoBlink ? blinkAt(frame, blinkSeed) : 1), 0.05, 1.6);
  const lookX = ex.look?.[0] ?? 0;
  const lookY = ex.look?.[1] ?? 0;
  const brow = ex.brow ?? 0;
  const mouthVal = clamp(ex.mouth ?? 0, -1, 1);
  const mouthOpen = clamp(ex.open ?? 0, 0, 1);
  const featureRot = s.headRot * 0.62;

  const handPick = pickaxe ? s.handNear : null;

  return (
    <g transform={`translate(${x} ${y}) scale(${facing * scale} ${scale})`} opacity={opacity}>
      {shadow && <ellipse cx={p.hipX + 4} cy={4} rx={82} ry={17} fill="#000000" opacity={shadowOpacity} filter="url(#liBlur8)" />}

      {/* scarf tails behind body */}
      <g>
        {tails.map((tail, i) => (
          <g key={i}>
            <path d={tail.d} fill="none" stroke="#000" strokeWidth={tail.w + 5} strokeLinecap="round" opacity={0.3} transform="translate(2.5 3)" />
            <path d={tail.d} fill="none" stroke={pal.dark} strokeWidth={tail.w + 3} strokeLinecap="round" />
            <path d={tail.d} fill="none" stroke={pal.main} strokeWidth={tail.w} strokeLinecap="round" />
            <path d={tail.d} fill="none" stroke={pal.light} strokeWidth={tail.w * 0.26} strokeLinecap="round" opacity={0.72} transform="translate(-1 -2.4)" />
          </g>
        ))}
      </g>

      {/* far limbs */}
      {legPath(s.hip, s.kneeFar, s.footFar, "#0b0e14", 12.5)}
      {armPath(s.shoulder, s.elbowFar, s.handFar, "#0b0e14", 11.5)}

      {/* far little hand */}
      <circle cx={f2(s.handFar[0])} cy={f2(s.handFar[1])} r={6.2} fill="#0b0e14" />

      {/* torso */}
      <path d={`M ${f2(s.hip[0])} ${f2(s.hip[1])} Q ${f2((s.hip[0] + s.neckBase[0]) / 2 + up[1] * 2)} ${f2((s.hip[1] + s.neckBase[1]) / 2 - up[0] * 2)} ${f2(s.neckBase[0])} ${f2(s.neckBase[1])}`} fill="none" stroke={INK} strokeWidth={17.5} strokeLinecap="round" />
      {/* hip joint */}
      <circle cx={f2(s.hip[0])} cy={f2(s.hip[1])} r={8.6} fill={INK} />

      {/* near leg */}
      {legPath(s.hip, s.kneeNear, s.footNear, INK, 14.5)}

      {/* pickaxe sits in front of torso, behind near hand */}
      {handPick && (
        <PickaxeShape x={handPick[0]} y={handPick[1]} angle={pickaxe!.angle} scale={1} steel={glow > 0.35 ? "#7c6742" : "#4a5360"} grip={false} />
      )}

      {/* scarf neck wrap */}
      <g transform={`translate(${f2(s.neckBase[0])} ${f2(s.neckBase[1])}) rotate(${f2(p.lean)})`}>
        <path d="M -25 -4 Q 0 12 25 -2" fill="none" stroke="#000" strokeWidth={20} strokeLinecap="round" opacity={0.22} transform="translate(2 3)" />
        <path d="M -25 -4 Q 0 12 25 -2" fill="none" stroke={pal.dark} strokeWidth={18} strokeLinecap="round" />
        <path d="M -25 -6 Q 0 8 25 -4" fill="none" stroke={pal.main} strokeWidth={13.5} strokeLinecap="round" />
        <path d="M -19 -7 Q -2 2 12 -2" fill="none" stroke={pal.light} strokeWidth={3} strokeLinecap="round" opacity={0.6} />
        <circle cx={-23} cy={0} r={8.5} fill={pal.dark} />
        <circle cx={-24} cy={-2} r={5.4} fill={pal.main} />
      </g>

      {/* head */}
      <g transform={`translate(${f2(s.head[0])} ${f2(s.head[1])}) rotate(${f2(s.headRot * 0.55)})`}>
        <ellipse cx={4} cy={10} rx={45} ry={44} fill="#000" opacity={0.24} filter="url(#liBlur8)" />
        <circle r={HEAD_R} fill={scarf === "blue" ? "url(#liHeadCool)" : "url(#liHeadShade)"} stroke={INK} strokeWidth={7.5} />
        {glow > 0.01 && (
          <circle
            r={HEAD_R - 2}
            fill={scarf === "red" ? "url(#liFaceGold)" : "url(#liGoldWash)"}
            opacity={clamp(glow) * 0.82}
          />
        )}
        {/* rim light */}
        {glow > 0.02 && (
          <path
            d={`M ${-HEAD_R * 0.72} ${HEAD_R * 0.56} A ${HEAD_R} ${HEAD_R} 0 0 0 ${HEAD_R * 0.74} ${HEAD_R * 0.5}`}
            fill="none"
            stroke="#ffe3a0"
            strokeWidth={6.5}
            strokeLinecap="round"
            opacity={clamp(glow) * 0.86}
          />
        )}
        {/* ears / temple tick */}
        <path d="M -36 -5 Q -45 -3 -42 8" fill="none" stroke={INK} strokeWidth={6.5} strokeLinecap="round" />

        <g transform={`rotate(${f2(featureRot)})`}>
          {/* eyebrows */}
          <g transform={`translate(${4 + lookX * 4} ${-15 + lookY * 3})`}>
            <line x1={-17} y1={-4} x2={-3} y2={-4} stroke={INK} strokeWidth={5.5} strokeLinecap="round" transform={`rotate(${brow * 17} -10 -4)`} />
            <line x1={11} y1={-4} x2={25} y2={-4} stroke={INK} strokeWidth={5.5} strokeLinecap="round" transform={`rotate(${-brow * 17} 18 -4)`} />
          </g>
          {/* eyes */}
          <g transform={`translate(${4 + lookX * 5} ${-1 + lookY * 4})`}>
            <ellipse cx={-10} cy={0} rx={4.5} ry={Math.max(1.1, 8.2 * eyeOpen)} fill="#0a0b0f" />
            <ellipse cx={17} cy={0} rx={5.2} ry={Math.max(1.2, 9.2 * eyeOpen)} fill="#0a0b0f" />
            {(ex.goldEyes ?? 0) > 0.05 && (
              <>
                <circle cx={-8.5} cy={-1.6} r={2.5} fill="#ffd76a" opacity={(ex.goldEyes ?? 0) * 0.95} />
                <circle cx={18.6} cy={-1.6} r={2.9} fill="#ffd76a" opacity={(ex.goldEyes ?? 0) * 0.95} />
              </>
            )}
            {(ex.sparkle ?? 0) > 0.05 && (
              <>
                <circle cx={-9} cy={-2.5} r={2.2} fill="#fff3c2" opacity={ex.sparkle} />
                <circle cx={19} cy={-2.5} r={2.6} fill="#fff3c2" opacity={ex.sparkle} />
              </>
            )}
            {eyeOpen > 0.45 && (
              <>
                <circle cx={-10.8} cy={-3.2 * eyeOpen} r={1.4} fill="#ffffff" opacity={0.85} />
                <circle cx={16} cy={-3.6 * eyeOpen} r={1.7} fill="#ffffff" opacity={0.85} />
              </>
            )}
          </g>
          {/* worry crease */}
          {brow < -0.25 && (
            <path d="M -4 -29 Q 3 -33 10 -29" fill="none" stroke={INK} strokeWidth={3.4} strokeLinecap="round" opacity={0.75} />
          )}
          {/* mouth */}
          <g transform={`translate(${12 + lookX * 2} ${21 + lookY * 2})`}>
            {mouthOpen > 0.12 ? (
              <g>
                <ellipse cx={0} cy={mouthVal * 2.5} rx={7.5 + 2.5 * Math.max(0, mouthVal)} ry={3.6 + 10.5 * mouthOpen} fill="#101116" stroke={INK} strokeWidth={3} />
                {mouthOpen > 0.45 && (
                  <path d={`M ${-5} ${3 + 5 * mouthOpen} Q 0 ${1 + 7 * mouthOpen} 5 ${3 + 5 * mouthOpen}`} fill="none" stroke="#d88075" strokeWidth={2.4} strokeLinecap="round" opacity={0.8} />
                )}
              </g>
            ) : (
              <path
                d={`M -11 0 Q 0 ${mouthVal * 8} 11 0`}
                fill="none"
                stroke={INK}
                strokeWidth={5}
                strokeLinecap="round"
              />
            )}
          </g>
          {/* dimple */}
          {mouthVal > 0.55 && mouthOpen <= 0.12 && (
            <path d="M 25 15 Q 29 18 26 22" fill="none" stroke={INK} strokeWidth={3.4} strokeLinecap="round" opacity={0.75} />
          )}
          {/* tear bead */}
          {(ex.tear ?? 0) > 0.05 && (
            <g opacity={clamp(ex.tear ?? 0)}>
              <path d="M -16.5 10 Q -21 17 -16.5 20 Q -12 17 -16.5 10 Z" fill="#bfe2ff" stroke="#ffffff" strokeWidth={1.1} opacity={0.92} />
              <circle cx={-17.5} cy={17} r={1.4} fill="#ffffff" opacity={0.8} />
            </g>
          )}
        </g>
      </g>

      {/* near arm */}
      {armPath(s.shoulder, s.elbowNear, s.handNear, INK, 14)}
      <circle cx={f2(s.handNear[0])} cy={f2(s.handNear[1])} r={8.2} fill={INK} />

      {/* sweat droplets */}
      {clamp(ex.sweat ?? 0) > 0.02 && (
        <g opacity={clamp(ex.sweat ?? 0)}>
          {[0, 1, 2].map((i) => {
            const local = (windT * (0.055 + i * 0.01) + i * 0.37) % 1;
            const sx = s.head[0] - 34 - i * 22 + Math.sin(local * 5 + i) * 8;
            const sy = s.head[1] - 22 + i * 26 + local * 80;
            const sc = 0.55 + i * 0.16;
            return (
              <g key={i} transform={`translate(${f2(sx)} ${f2(sy)}) scale(${sc})`} opacity={(1 - local) * 0.95}>
                <path d="M 0 -10 Q 7 1 0 7 Q -7 1 0 -10 Z" fill="#c7e9ff" stroke="#f5fbff" strokeWidth={1.2} />
                <circle cx={-2} cy={2} r={1.8} fill="#ffffff" opacity={0.85} />
              </g>
            );
          })}
        </g>
      )}
    </g>
  );
};

/** Free-standing pickaxe for drops / pickaxes resting on the ground. */
export const FreePickaxe: React.FC<{
  x: number;
  y: number;
  angle: number;
  scale?: number;
  opacity?: number;
  steel?: string;
  blur?: boolean;
}> = ({ x, y, angle, scale = 1, opacity = 1, steel = "#4a5360", blur = false }) => (
  <PickaxeShape x={x} y={y} angle={angle} scale={scale} opacity={opacity} steel={steel} grip={false} blur={blur} />
);

export const stickmanMeta = { HEAD_R, HEAD_AT, TORSO, LEG };
