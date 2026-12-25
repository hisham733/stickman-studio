import React from "react";
import { useCurrentFrame } from "remotion";
import { clamp, easeInOutCubic, easeOutBack, easeOutCubic, kf, lerp, ramp, rand, range } from "./lib";
import { FONT_SANS, FONT_SERIF, INK } from "./theme";
import { ShotCanvas, Motes, WindStreaks, cameraTransform, Sparkle, glowPulse } from "./Atmosphere";
import { Birds, DesertBackdrop, DesertForeground } from "./Desert";
import { EXPR, Stickman, locomotionPose, solvePose, type Expression, type Pose } from "./Stickman";
import { TreasureMap, DustPuff } from "./Props";

const ex = (base: Expression, add: Partial<Expression> = {}): Expression => ({ ...base, ...add });

/* ================================================================== */
/*  01 — The Desert                                                    */
/* ================================================================== */
export const Shot01Desert: React.FC = () => {
  const f = useCurrentFrame();
  const D = 84;
  const camScale = kf(f, [[0, 0.93], [D, 1.075]], easeInOutCubic);
  const camX = kf(f, [[0, 520], [D, 560]], easeInOutCubic);
  const camY = kf(f, [[0, 945], [D, 1005]], easeInOutCubic);

  const groundY = 1428;
  const walkA = ramp(f, 0, 35, easeOutCubic);
  const walkB = ramp(f, 0, 41, easeOutCubic);
  const ax = lerp(322, 428, walkA);
  const bx = lerp(430, 612, walkB);
  const s = 0.46;

  const kneelA: Pose = { hipDrop: 84, lean: 34, headTilt: kf(f, [[42, 18], [58, 10], [68, 2]]), footNear: [62, 0], footFar: [-28, 0], handNear: [86, 62], handFar: [-6, 64], scarfLift: 0.4 };
  const kneelB: Pose = { hipDrop: 80, lean: 32, headTilt: kf(f, [[44, 18], [58, 10], [68, -4]]), footNear: [58, 0], footFar: [-26, 0], handNear: [80, 62], handFar: [-8, 62], scarfLift: 0.4 };
  const poseA = f < 35 ? locomotionPose(f / 23, { stride: 33, lift: 17, armAmp: 26, bob: 4 }) : f < 50 ? mixPoseSafe(locomotionPose(35 / 23, { stride: 33, lift: 17, armAmp: 26, bob: 4 }), kneelA, ramp(f, 35, 50)) : kneelA;
  const poseB = f < 41 ? locomotionPose(f / 23 + 0.42, { stride: 33, lift: 17, armAmp: 26, bob: 4 }) : f < 54 ? mixPoseSafe(locomotionPose(41 / 23 + 0.42, { stride: 33, lift: 17, armAmp: 26, bob: 4 }), kneelB, ramp(f, 41, 54)) : kneelB;
  const mapIn = ramp(f, 37, 52, easeOutBack);
  const titleO = Math.min(ramp(f, 6, 22), 1 - ramp(f, 56, 74));
  const titleY = lerp(14, 0, ramp(f, 6, 24, easeOutCubic));
  const lookAtEach = f > 58;
  const exprA = f < 44 ? EXPR.curious : lookAtEach ? ex(EXPR.determined, { mouth: 0.6, look: [0.35, 0] }) : ex(EXPR.determined, { look: [0.2, 0.25] });
  const exprB = f < 48 ? ex(EXPR.curious, { look: [0.2, 0.2] }) : lookAtEach ? ex(EXPR.excited, { look: [-0.3, 0], mouth: 0.9, open: 0.3 }) : ex(EXPR.curious, { look: [0.15, 0.25] });

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX, y: camY, scale: camScale })}
      grain={0.62}
      vignette={0.98}
      background="#2a1310"
    >
      <DesertBackdrop frame={f} variant="warm" groundY={groundY} horizon={835} sunX={720} sunY={742} sunScale={1.25} sunOpacity={0.95} motes={48} streaks />
      <Birds frame={f} x={690} y={640} count={5} opacity={0.72} />
      <WindStreaks frame={f} count={8} y0={900} y1={1420} opacity={0.2} speed={1.05} seed={3} />
      {/* drifting dust at crest */}
      {range(10).map((i) => {
        const px = 280 + ((rand(i * 3.3) * 900 + f * (0.7 + rand(i + 2) * 0.8)) % 1000);
        const py = 1400 - rand(i * 5.1) * 38 - Math.sin(f * 0.05 + i) * 5;
        return <ellipse key={i} cx={px} cy={py} rx={34 + rand(i) * 40} ry={7 + rand(i + 3) * 8} fill="#e7b07a" opacity={0.16} filter="url(#liBlur8)" />;
      })}

      {/* map on the ground */}
      <g transform={`translate(556 ${groundY + 6}) scale(${0.2 * mapIn})`} opacity={mapIn}>
        <TreasureMap x={0} y={0} frame={f} scale={1} rot={-5} />
      </g>
      <ellipse cx={556} cy={groundY + 12} rx={56 * mapIn} ry={8} fill="#ffdf9c" opacity={0.28 * glowPulse(f)} filter="url(#liBlur8)" />

      <Stickman frame={f} x={ax} y={groundY + 2} scale={s} facing={1} scarf="red" pose={poseA} expression={exprA} pickaxe={null} scarfLift={f > 51 ? 0.35 : undefined} shadowOpacity={0.32} />
      <Stickman frame={f} x={bx} y={groundY + 2} scale={s} facing={-1} scarf="blue" pose={poseB} expression={exprB} pickaxe={null} scarfLift={f > 55 ? 0.32 : undefined} shadowOpacity={0.32} />
      <DustPuff x={ax - 12} y={groundY} t={(f - 38) / 16} seed={4} scale={0.7} />
      <DustPuff x={bx - 14} y={groundY} t={(f - 44) / 16} seed={9} scale={0.7} color="#d6a271" />
      {f > 61 && (
        <g transform={`translate(${ax + 30} ${groundY - 150})`}>
          <Sparkle x={0} y={0} size={13} opacity={0.8} color="#ffe9b0" rot={f * 2} />
          <Sparkle x={270} y={-24} size={11} opacity={0.7} color="#ffd68a" rot={-f * 2} />
        </g>
      )}

      <DesertForeground frame={f} groundY={groundY + 80} variant="warm" scale={1.06} opacity={0.95} />
      <DesertForeground frame={f} groundY={groundY + 100} variant="warm" scale={1.1} flip opacity={0.92} />

      {titleO > 0.001 && (
        <g opacity={titleO} transform={`translate(0 ${titleY})`}>
          <text x={540} y={462} textAnchor="middle" fontFamily={FONT_SERIF} fontSize={94} letterSpacing={8} fill="#1c0b08" opacity={0.55}>
            THE LAST INCH
          </text>
          <text x={540} y={458} textAnchor="middle" fontFamily={FONT_SERIF} fontSize={94} letterSpacing={8} fill="#f9f0da">
            THE LAST INCH
          </text>
          <g opacity={0.85}>
            <line x1={248} y1={508} x2={404} y2={508} stroke="#f6deb6" strokeWidth={2} />
            <text x={540} y={516} textAnchor="middle" fontFamily={FONT_SANS} fontSize={25} letterSpacing={10} fill="#ffe7c2">
              A SILENT SHORT
            </text>
            <line x1={676} y1={508} x2={832} y2={508} stroke="#f6deb6" strokeWidth={2} />
          </g>
        </g>
      )}
      <Motes frame={f} count={18} color="#ffe2b0" y0={300} y1={1500} speed={0.45} opacity={0.3} size={1.15} seed={9} />
    </ShotCanvas>
  );
};

/* ================================================================== */
/*  02 — The Map                                                       */
/* ================================================================== */
const OverlayArm: React.FC<{ x: number; y: number; scale: number; facing: 1 | -1; pose: Pose }> = ({ x, y, scale, facing, pose }) => {
  const s = solvePose(pose);
  const d = `M ${s.shoulder[0].toFixed(1)} ${s.shoulder[1].toFixed(1)} L ${s.elbowNear[0].toFixed(1)} ${s.elbowNear[1].toFixed(1)} L ${s.handNear[0].toFixed(1)} ${s.handNear[1].toFixed(1)}`;
  return (
    <g transform={`translate(${x} ${y}) scale(${facing * scale} ${scale})`}>
      <path d={d} fill="none" stroke={INK} strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={s.handNear[0]} cy={s.handNear[1]} r={8.2} fill={INK} />
    </g>
  );
};

export const Shot02Map: React.FC = () => {
  const f = useCurrentFrame();
  const D = 66;
  const camScale = kf(f, [[0, 1.0], [D, 1.06]], easeInOutCubic);
  const camY = kf(f, [[0, 1000], [D, 992]], easeInOutCubic);
  const groundY = 1500;

  // A taps the big X with two firm taps
  const tapA = Math.sin(clamp((f - 24) / 6) * Math.PI) + Math.sin(clamp((f - 35) / 6) * Math.PI);
  // B jabs at his own spot twice, then throws a hand up excitedly
  const jabB = Math.sin(clamp((f - 14) / 5) * Math.PI) + Math.sin(clamp((f - 22) / 5) * Math.PI);
  const brag = ramp(f, 34, 40, easeOutCubic) - ramp(f, 48, 54);
  const glance = ramp(f, 48, 56);
  const nodA = Math.sin(clamp((f - 52) / 9) * Math.PI * 2) * 5;
  const bounceB = f > 52 ? Math.abs(Math.sin((f - 52) * 0.36)) * 6 : 0;
  const leanIn = 36 + 4 * Math.exp(-Math.pow((f - 10) / 7, 2));
  const s = 1.34;
  const rootY = 1508;
  const aX = 336;
  const bX = 744;

  const tapArmX = 40;
  const tapArmY = 117;
  const poseA: Pose = {
    hipDrop: 80,
    hipX: 2,
    lean: lerp(leanIn, 32, glance),
    headTilt: lerp(kf(f, [[0, 18], [12, 24], [30, 21], [48, 18]]) + nodA, 4, glance),
    footNear: [62, 0],
    footFar: [-30, 0],
    handNear: [lerp(tapArmX + 2 * tapA, 54, glance), lerp(tapArmY + 2 * tapA, 92, glance)],
    handFar: [16, 78],
    scarfLift: 0.36 + 0.04 * Math.sin(f * 0.15),
  };
  const bPoint: [number, number] = [68 + 4 * jabB, 106 - 6 * jabB];
  const bUp: [number, number] = [-42, -74];
  const bNear: [number, number] = [lerp(lerp(bPoint[0], bUp[0], brag), 58, glance), lerp(lerp(bPoint[1], bUp[1], brag), 96, glance)];
  const poseB: Pose = {
    hipDrop: 80 - bounceB,
    lean: lerp(leanIn - 3, 30, glance) - 10 * brag,
    headTilt: lerp(kf(f, [[0, 18], [12, 24], [30, 20]]) + 3 * jabB, 0, glance) - 8 * brag,
    footNear: [60, 0],
    footFar: [-26, 0],
    handNear: bNear,
    handFar: [-20, 66],
    scarfLift: 0.36 + 0.26 * brag,
  };
  const exprA = glance > 0.4 ? ex(EXPR.determined, { mouth: 0.55, look: [0.35, 0], brow: 0.5 }) : ex(EXPR.determined, { look: [0.25 + 0.04 * Math.sin(f * 0.9), 0.32], brow: 0.72 });
  const exprB = brag > 0.3 ? ex(EXPR.excited, { look: [-0.15, -0.12], mouth: 0.9, open: 0.32 }) : glance > 0.4 ? ex(EXPR.excited, { look: [-0.3, 0], mouth: 0.95, open: 0.34 }) : ex(EXPR.curious, { look: [-0.18, 0.3], mouth: 0.25, open: 0.08 });
  const ambient = 0.5 + 0.5 * Math.sin(f * 0.12);
  const mapX = 540;
  const mapY = 1500;

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: 540, y: camY, scale: camScale })}
      grain={0.58}
      vignette={0.95}
      background="#2a1310"
    >
      <DesertBackdrop frame={f} variant="warm" groundY={groundY} horizon={838} sunX={806} sunY={692} sunScale={1.35} sunOpacity={0.9} motes={44} streaks />
      <Birds frame={f} x={250} y={600} count={4} opacity={0.55} />
      <DesertForeground frame={f} groundY={groundY + 34} variant="warm" scale={1.04} opacity={0.9} />

      {/* the two crouched behind the spread map */}
      <Stickman frame={f} x={aX} y={rootY} scale={s} facing={1} scarf="red" pose={poseA} expression={exprA} pickaxe={null} scarfLift={0.36 + 0.04 * Math.sin(f * 0.15)} shadow={false} />
      <Stickman frame={f} x={bX} y={rootY} scale={s} facing={-1} scarf="blue" pose={poseB} expression={exprB} pickaxe={null} scarfLift={0.38 + 0.05 * Math.sin(f * 0.18 + 1)} shadow={false} />

      {/* map spread in the foreground, covering their knees */}
      <g transform={`translate(${mapX} ${mapY + Math.sin(f * 0.09) * 1.5})`}>
        <ellipse cx={0} cy={104} rx={275} ry={58} fill="#000" opacity={0.38} filter="url(#liBlur24)" />
        <TreasureMap x={0} y={0} scale={1.12} rot={-2.5 + Math.sin(f * 0.06) * 0.5} frame={f} reveal={1} />
        <ellipse cx={-64} cy={-22} rx={86} ry={72} fill="#ffca5e" opacity={(0.15 + 0.08 * ambient) * (1 - 0.3 * brag)} filter="url(#liBlur24)" />
        {/* hand-drawn anticipation marks near the X when A taps */}
        {f > 22 && f < 46 && (
          <g opacity={Math.min(ramp(f, 22, 28), 1 - ramp(f, 40, 46)) * 0.9} transform="translate(-64 -22)">
            {[-1, 1].map((d) => (
              <line key={d} x1={d * 48} y1={-46} x2={d * 62} y2={-60} stroke="#ffe6a8" strokeWidth={4} strokeLinecap="round" />
            ))}
          </g>
        )}
        {/* soft crease shadow where bodies tuck behind the top edge */}
        <path d="M -250 -128 Q 0 -168 250 -132" fill="none" stroke="#000" strokeWidth={16} opacity={0.2} filter="url(#liBlur8)" />
      </g>

      {/* pointing arms drawn over the parchment */}
      <OverlayArm x={aX} y={rootY} scale={s} facing={1} pose={poseA} />
      <OverlayArm x={bX} y={rootY} scale={s} facing={-1} pose={poseB} />

      {/* foreground framing rocks */}
      <g opacity={0.95}>
        <path d={`M -40 ${H - 10} L -40 ${H - 250} Q 20 ${H - 314} 100 ${H - 214} Q 164 ${H - 148} 214 ${H - 78} L 256 ${H + 20} Z`} fill="#170b0b" />
        <path d={`M ${W + 40} ${H - 30} L ${W + 40} ${H - 228} Q ${W - 24} ${H - 292} ${W - 112} ${H - 204} Q ${W - 170} ${H - 146} ${W - 220} ${H - 74} L ${W - 266} ${H + 20} Z`} fill="#150a0a" />
      </g>
      <Motes frame={f} count={16} color="#ffe0aa" y0={400} y1={1500} speed={0.5} opacity={0.28} size={1.1} seed={12} />
    </ShotCanvas>
  );
};

/* ================================================================== */
/*  03 — Pickaxes Up                                                   */
/* ================================================================== */
export const Shot03Pickaxes: React.FC = () => {
  const f = useCurrentFrame();
  const D = 60;
  const groundY = 1512;
  const camScale = kf(f, [[0, 1.02], [D, 1.14]], easeInOutCubic);
  const camY = kf(f, [[0, 1040], [D, 1012]], easeInOutCubic);
  const rise = ramp(f, 8, 30, easeOutCubic);
  const hoist = ramp(f, 24, 43, easeOutCubic);
  const hopB = f > 46 ? Math.abs(Math.sin((f - 46) * 0.32)) * 9 * (1 - ramp(f, 54, 60)) : 0;
  const nodA = Math.sin(clamp((f - 42) / 12) * Math.PI * 2) * 5;
  const s = 1.48;

  const gripPose = (drop: number, u: number, lean0: number): { pose: Pose; pick: number } => {
    // u 0=crouched on planted pick, 1=holding pick high
    const hipDrop = lerp(drop, 8, u);
    const lean = lerp(42, -7, u);
    const headTilt = lerp(27, -9, u);
    const handNear: [number, number] = [lerp(80, 24, u), lerp(95, -103, u)];
    const handFar: [number, number] = [lerp(48, 18, u), lerp(96, 96, u)];
    const pick = lerp(-4, -8, u) + (u > 0.85 ? Math.sin(f * 0.26) * 2.2 : 0);
    return {
      pose: {
        hipDrop,
        lean,
        headTilt,
        footNear: [lerp(40, 30, u), 0],
        footFar: [lerp(-33, -30, u), 0],
        handNear,
        handFar,
        scarfLift: lerp(0.28, 0.5, u),
      },
      pick,
    };
  };

  const aBase = gripPose(70 - 4 * rise, rise, 0);
  const bBase = gripPose(70 - 4 * rise, rise, 0);
  const poseA: Pose = { ...aBase.pose, headTilt: aBase.pose.headTilt! + nodA, lean: aBase.pose.lean! + hoist * 2 };
  const poseB: Pose = { ...bBase.pose, hipDrop: bBase.pose.hipDrop! - hopB, headTilt: bBase.pose.headTilt! - 3 * hoist + (f > 48 ? Math.sin((f - 48) * 0.6) * 3 : 0), handNear: [bBase.pose.handNear![0], bBase.pose.handNear![1] - hopB * 0.5], scarfLift: 0.52 + hopB * 0.025 };
  const pickA = lerp(aBase.pick, -8, hoist) + Math.sin(f * 0.2) * 1.8;
  const pickB = lerp(bBase.pick, -8, hoist) + Math.sin(f * 0.24 + 1.2) * 2.2;

  const strain = ex(EXPR.strained, { eyeOpen: 0.8, mouth: -0.1, look: [0.1, 0.15] });
  const eager = ex(EXPR.determined, { brow: 0.55, eyeOpen: 1.05, mouth: 0.45, open: 0.08, look: [0.28, -0.02] });
  const hype = ex(EXPR.excited, { brow: 0.42, eyeOpen: 1.1, mouth: 0.95, open: 0.2, look: [-0.28, -0.02] });
  const exprA: Expression = rise < 0.35 ? strain : f > 44 ? ex(EXPR.determined, { ...eager, mouth: 0.75, look: [-0.05, -0.05] }) : eager;
  const exprB: Expression = rise < 0.35 ? ex(strain, { brow: 0.45 }) : f > 44 ? hype : ex(EXPR.excited, { look: [0.15, -0.05], mouth: 0.8, open: 0.2 });

  const sunPulse = glowPulse(f, 0.09);

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: 540, y: camY, scale: camScale, rot: lerp(-1.1, 0.4, f / D) })}
      grain={0.56}
      vignette={0.94}
      background="#2a1310"
    >
      <DesertBackdrop frame={f} variant="warm" groundY={groundY} horizon={902} sunX={540} sunY={752} sunScale={1.62} sunOpacity={0.94} motes={54} streaks />
      {/* sun rays behind the two */}
      <g opacity={0.22 + 0.06 * sunPulse}>
        {range(9).map((i) => {
          const a = -Math.PI * 0.92 + (i / 8) * Math.PI * 0.84 + Math.sin(f * 0.04 + i) * 0.02;
          const x1 = 540 + Math.cos(a) * 170;
          const y1 = 752 + Math.sin(a) * 170;
          const x2 = 540 + Math.cos(a) * 760;
          const y2 = 752 + Math.sin(a) * 760;
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#ffd9a2" strokeWidth={22 + (i % 2) * 16} strokeLinecap="round" opacity={0.35} filter="url(#liBlur24)" />;
        })}
      </g>

      {/* dust kicked up as they rise */}
      <DustPuff x={360} y={groundY} t={(f - 28) / 22} seed={2} scale={1.25} color="#d8a070" />
      <DustPuff x={724} y={groundY} t={(f - 30) / 22} seed={7} scale={1.25} color="#c99769" />

      <Stickman frame={f} x={362} y={groundY} scale={s} facing={1} scarf="red" pose={poseA} expression={exprA} pickaxe={{ angle: pickA, length: 208 }} scarfLift={lerp(0.34, 0.62, rise) + 0.05 * Math.sin(f * 0.3)} shadowOpacity={0.36} />
      <Stickman frame={f} x={722} y={groundY} scale={s} facing={-1} scarf="blue" pose={poseB} expression={exprB} pickaxe={{ angle: pickB, length: 208 }} scarfLift={lerp(0.36, 0.66, rise) + 0.06 * Math.sin(f * 0.34 + 1)} shadowOpacity={0.36} />

      {/* tiny glints on the pick heads as they reach the light */}
      {f > 30 && (
        <g>
          <Sparkle x={420} y={groundY - 264 - 40 * hoist} size={18 + 8 * Math.sin(f * 0.4)} opacity={Math.min(ramp(f, 30, 38) * 0.9, 0.35 + 0.35 * Math.sin(f * 0.5))} color="#fff4cf" rot={f * 3} />
          <Sparkle x={680} y={groundY - 268 - 38 * hoist} size={16 + 7 * Math.sin(f * 0.44 + 1)} opacity={Math.min(ramp(f, 32, 40) * 0.9, 0.35 + 0.35 * Math.sin(f * 0.52 + 1))} color="#fff4cf" rot={-f * 3} />
        </g>
      )}

      <DesertForeground frame={f} groundY={groundY + 70} variant="warm" scale={1.08} opacity={0.96} />
      <DesertForeground frame={f} groundY={groundY + 84} variant="warm" scale={1.12} flip opacity={0.94} />
      <Motes frame={f} count={24} color="#ffe6bd" y0={360} y1={1520} speed={0.8} opacity={0.34} size={1.2} seed={21} rise={0.2} />
    </ShotCanvas>
  );
};

function mixPoseSafe(a: Pose, b: Pose, t: number): Pose {
  const c = clamp(t);
  const lerpV2 = (p: [number, number] | undefined, q: [number, number] | undefined, d: [number, number]): [number, number] => {
    const pp = p ?? d;
    const qq = q ?? d;
    return [lerp(pp[0], qq[0], c), lerp(pp[1], qq[1], c)];
  };
  return {
    hipDrop: lerp(a.hipDrop ?? 7, b.hipDrop ?? 7, c),
    hipX: lerp(a.hipX ?? 0, b.hipX ?? 0, c),
    lean: lerp(a.lean ?? 0, b.lean ?? 0, c),
    headTilt: lerp(a.headTilt ?? 0, b.headTilt ?? 0, c),
    footNear: lerpV2(a.footNear, b.footNear, [22, 0]),
    footFar: lerpV2(a.footFar, b.footFar, [-24, 0]),
    handNear: lerpV2(a.handNear, b.handNear, [28, 102]),
    handFar: lerpV2(a.handFar, b.handFar, [-22, 100]),
    scarfLift: lerp(a.scarfLift ?? 0.12, b.scarfLift ?? 0.12, c),
  };
}

const H = 1920;
const W = 1080;
