import React from "react";
import { useCurrentFrame } from "remotion";
import { clamp, easeOutCubic, impactShake, kf, lerp, ramp, rand, range } from "./lib";
import { ShotCanvas, Motes, WindStreaks, cameraTransform, ImpactBurst, Sparkle } from "./Atmosphere";
import { DesertBackdrop, DesertForeground } from "./Desert";
import { EXPR, Stickman, digPickAngle, digPose, locomotionPose, phaseAt, type Expression, type Pose } from "./Stickman";
import { Birds } from "./Desert";
import { Hole, DustPuff } from "./Props";

const ex = (base: Expression, add: Partial<Expression> = {}): Expression => ({ ...base, ...add });
const A_IMPACT = 0.58;
const BottomFade = <rect x={0} y={1580} width={1080} height={340} fill="url(#liBottomFade)" />;

/* ================================================================== */
/*  04 — One Spot, Two Tempers                                         */
/* ================================================================== */
export const Shot04SurfaceDig: React.FC = () => {
  const f = useCurrentFrame();
  const D = 108;
  const groundY = 1482;
  const s = 0.95;
  const ax = 138;
  const bx = 880;
  const aHoleX = 372;
  const bHoleX = 632;

  const aPeriod = 27;
  const aStart = 9 - (1 - A_IMPACT) * aPeriod; // first impact at f=9
  const aPhase = phaseAt(f, aStart, aPeriod, A_IMPACT);
  const aHits = [9, 36, 63, 90];
  const aLastHit = aHits.filter((h) => h <= f).pop() ?? -100;
  const aKick = Math.max(0, 1 - (f - aLastHit) / 6);

  // B: two quick, sloppy strikes, then stops and looks around
  const bPeriod = 15;
  const bStart = 8 - (1 - A_IMPACT) * bPeriod;
  const bStop = 29;
  const bPhase = phaseAt(Math.min(f, bStop), bStart, bPeriod, A_IMPACT);
  const bHits = [8, 23];
  const bLastHit = bHits.filter((h) => h <= f).pop() ?? -100;
  const bKick = Math.max(0, 1 - (f - bLastHit) / 6);

  const bPickDig = digPickAngle(bPhase);
  const stand: Pose = { hipDrop: 7, lean: 1, headTilt: 2, footNear: [22, 0], footFar: [-24, 0], handNear: [40, 74], handFar: [-16, 68], scarfLift: 0.3 };
  const rise = ramp(f, 30, 43, easeOutCubic);
  const lookLeft = ramp(f, 43, 49) - ramp(f, 58, 64);
  const lookRight = ramp(f, 60, 66) - ramp(f, 76, 82);
  const shrug = ramp(f, 74, 80, easeOutCubic) - ramp(f, 92, 100);
  const bStand: Pose = {
    ...stand,
    hipDrop: 7 + 2 * shrug + (f > 46 ? Math.sin(f * 0.16) * 1.4 : 0),
    headTilt: 4 - 17 * lookLeft + 19 * lookRight + 4 * shrug,
    handNear: [42, 72],
    handFar: [-16 - 4 * shrug, 68 - 10 * shrug],
    scarfLift: 0.3,
  };
  const bPose = mixPoseSafe(bDigAtStop(bPhase), bStand, f < 30 ? 0 : rise);
  const bPick = lerp(f < 30 ? bPickDig : digPickAngle(bStopPhase(bStart, bStop, bPeriod)), 5, f < 30 ? 0 : rise);
  const bExpr: Expression =
    f < 30
      ? ex(EXPR.strained, { eyeOpen: 0.78, mouth: -0.15, open: 0.28, sweat: 0.5 })
      : lookLeft > 0.4
        ? ex(EXPR.curious, { look: [0.3, 0.1], brow: 0.1, mouth: 0.1, open: 0.08, sweat: 0.35 })
        : lookRight > 0.4
          ? ex(EXPR.exhausted, { look: [0.4, 0.05], mouth: 0.05, open: 0.2, sweat: 0.4 })
          : ex(EXPR.exhausted, { look: [0.1, 0.1], mouth: 0.1, open: 0.15, sweat: 0.3 });

  const aPose = digPose(aPhase, { power: 1 });
  const aPick = digPickAngle(aPhase);
  const aExpr = ex(EXPR.determined, { brow: 0.78, eyeOpen: 0.9, mouth: 0.15, open: 0.1, look: [0.15, 0.28], sweat: 0.2 });
  const shake = impactShake(f, aLastHit, 2.4, 0.34, 2);

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: 540 + shake.x, y: 1075 + shake.y, scale: 1.0 + 0.035 * ramp(f, 0, D) })}
      screenOverlay={BottomFade}
      grain={0.55}
      vignette={0.96}
      background="#2a1310"
    >
      <DesertBackdrop frame={f} variant="warm" groundY={groundY + 12} horizon={842} sunX={790} sunY={734} sunScale={1.2} sunOpacity={0.88} motes={44} streaks />
      <DesertForeground frame={f} groundY={groundY + 40} variant="warm" scale={1.02} opacity={0.92} />

      {/* holes */}
      <Hole x={aHoleX} y={groundY + 4} rx={116} depth={46 + (f / D) * 14} ry={36} seed={3} frame={f} mound />
      <Hole x={bHoleX} y={groundY + 4} rx={88} depth={18} ry={27} seed={11} frame={f} mound rim="#d39766" dark={0.56} />

      {/* A digging steadily */}
      <Stickman frame={f} x={ax} y={groundY} scale={s} facing={1} scarf="red" pose={aPose} expression={aExpr} pickaxe={{ angle: aPick, length: 204 }} scarfLift={0.34 + 0.14 * aKick} shadowOpacity={0.34} />
      {/* B, then upright looking around */}
      <Stickman frame={f} x={bx} y={groundY} scale={s} facing={-1} scarf="blue" pose={bPose} expression={bExpr} pickaxe={{ angle: bPick, length: 204 }} scarfLift={0.32 + 0.12 * bKick} shadowOpacity={0.32} />

      {/* impact dust & debris */}
      {aHits.map((h, i) => (
        <ImpactBurst key={i} frame={f} at={h} x={ax + 337 * s} y={groundY + 2} seed={4 + i * 3} power={1.0} color="#d59b64" ringColor="#ffe0ae" count={16} ring={0} />
      ))}
      {bHits.map((h, i) => (
        <ImpactBurst key={i} frame={f} at={h} x={bx - 337 * s} y={groundY + 2} seed={9 + i * 3} power={0.75} color="#cf9560" ringColor="#ffe0ae" count={11} ring={0} />
      ))}
      {/* dust kicked inside A's hole */}
      {aHits.map((h, i) => (
        <g key={i}>
          <DustPuff x={aHoleX + (i % 2 === 0 ? -24 : 26)} y={groundY - 6} t={(f - h) / 22} seed={7 + i} scale={1.15} color="#d6a26d" />
          <DustPuff x={aHoleX - 40} y={groundY - 2} t={(f - h - 4) / 26} seed={15 + i} scale={1.5} color="#c99564" />
        </g>
      ))}

      <Motes frame={f} count={18} color="#ffe2b4" y0={400} y1={1500} speed={0.6} opacity={0.26} size={1.05} seed={31} />
    </ShotCanvas>
  );
};

function bStopPhase(bStart: number, bStop: number, bPeriod: number) {
  return phaseAt(bStop, bStart, bPeriod, A_IMPACT);
}
const bDigAtStop = (phase: number) => digPose(phase, { power: 0.72 });

function mixPoseSafe(a: Pose, b: Pose, t: number): Pose {
  const c = clamp(t);
  const lv = (p: [number, number] | undefined, q: [number, number] | undefined, d: [number, number]): [number, number] => {
    const pp = p ?? d;
    const qq = q ?? d;
    return [lerp(pp[0], qq[0], c), lerp(pp[1], qq[1], c)];
  };
  return {
    hipDrop: lerp(a.hipDrop ?? 7, b.hipDrop ?? 7, c),
    hipX: lerp(a.hipX ?? 0, b.hipX ?? 0, c),
    lean: lerp(a.lean ?? 0, b.lean ?? 0, c),
    headTilt: lerp(a.headTilt ?? 0, b.headTilt ?? 0, c),
    footNear: lv(a.footNear, b.footNear, [22, 0]),
    footFar: lv(a.footFar, b.footFar, [-24, 0]),
    handNear: lv(a.handNear, b.handNear, [28, 102]),
    handFar: lv(a.handFar, b.handFar, [-22, 100]),
    scarfLift: lerp(a.scarfLift ?? 0.12, b.scarfLift ?? 0.12, c),
  };
}

/* ================================================================== */
/*  05 — The Steady Rhythm                                             */
/* ================================================================== */
export const Shot05AClose: React.FC = () => {
  const f = useCurrentFrame();
  const D = 72;
  const groundY = 1580;
  const s = 1.7;
  const ax = 170;
  const holeX = 578;
  const period = 27;
  const start = 9 - (1 - A_IMPACT) * period;
  const phase = phaseAt(f, start, period, A_IMPACT);
  const hits = [9, 36, 63];
  const lastHit = hits.filter((h) => h <= f).pop() ?? -100;
  const kick = Math.max(0, 1 - (f - lastHit) / 7);
  const shake = impactShake(f, lastHit, 3.2, 0.4, 5);
  const camX = kf(f, [[0, 462], [D, 496]]);
  const camY = kf(f, [[0, 1205], [D, 1228]]);
  const camS = kf(f, [[0, 1.2], [D, 1.285]]);

  const pose = digPose(phase, { power: 1 });
  const pick = digPickAngle(phase);
  const effort = kick;
  const expr: Expression = ex(EXPR.determined, {
    brow: 0.78,
    eyeOpen: 0.86 - 0.12 * effort,
    mouth: 0.22 + 0.08 * effort,
    open: 0.08 + 0.16 * effort,
    look: [0.12, 0.3],
    sweat: 0.4 + 0.35 * ramp(f, 18, 62),
  });
  const tipX = ax + 337 * s;

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX + shake.x * 0.6, y: camY + shake.y * 0.6, scale: camS, rot: shake.rot * 0.3 })}
      screenOverlay={BottomFade}
      grain={0.54}
      vignette={0.96}
      background="#2a1310"
    >
      <DesertBackdrop frame={f} variant="warm" groundY={groundY} horizon={900} sunX={782} sunY={782} sunScale={1.36} sunOpacity={0.92} motes={48} streaks />
      <Birds frame={f} x={740} y={660} count={4} opacity={0.5} />

      {/* B drifts away small in the hazy background */}
      <g opacity={0.62}>
        <ellipse cx={890} cy={groundY - 30} rx={160} ry={26} fill="#c98f60" opacity={0.28} filter="url(#liBlur24)" />
        <Stickman
          frame={f}
          x={806 + ramp(f, 0, D) * 26}
          y={groundY - 56}
          scale={0.54}
          facing={1}
          scarf="blue"
          pose={locomotionPose(f / 20, { stride: 32, lift: 17, armAmp: 26, bob: 5, carryPick: true, lean: 8 })}
          expression={ex(EXPR.curious, { look: [0.2, 0] })}
          pickaxe={{ angle: -58, length: 204 }}
          scarfLift={0.36}
          shadowOpacity={0.2}
          autoBlink={false}
        />
      </g>
      {/* soft heat haze in front of the background figure */}
      <rect x={-200} y={groundY - 520} width={1500} height={700} fill="url(#liHaze)" opacity={0.36} />

      {/* A's crater */}
      <Hole x={holeX} y={groundY + 6} rx={190} ry={50} depth={95 + 8 * ramp(f, 0, D)} seed={5} frame={f} mound />

      <Stickman frame={f} x={ax} y={groundY} scale={s} facing={1} scarf="red" pose={pose} expression={expr} pickaxe={{ angle: pick, length: 204 }} scarfLift={0.34 + 0.18 * kick} shadowOpacity={0.34} shadow={false} />

      {hits.map((h, i) => (
        <ImpactBurst key={i} frame={f} at={h} x={tipX} y={groundY + 2} seed={6 + i * 5} power={1.12} color="#d49a63" ringColor="#ffe3b3" count={20} ring={0} />
      ))}
      {hits.map((h, i) => (
        <g key={i}>
          <DustPuff x={tipX - 10} y={groundY - 4} t={(f - h) / 24} seed={12 + i} scale={1.6} color="#d9a26b" />
          <DustPuff x={holeX - 60} y={groundY - 6} t={(f - h - 3) / 30} seed={22 + i} scale={2.0} color="#c99363" />
          <DustPuff x={holeX + 60} y={groundY - 2} t={(f - h - 6) / 32} seed={32 + i} scale={1.8} color="#dda873" />
        </g>
      ))}
      {/* floating grit hanging in the light */}
      <Motes frame={f} count={22} color="#ffdca8" x0={250} x1={1080} y0={900} y1={1650} speed={0.55} opacity={0.34} size={1.35} seed={44} />
      <Motes frame={f} count={16} color="#ffe7c2" y0={400} y1={1300} speed={0.4} opacity={0.24} size={1.2} seed={52} />
    </ShotCanvas>
  );
};

/* ================================================================== */
/*  06 — Not Here                                                      */
/* ================================================================== */
export const Shot06BAbandons: React.FC = () => {
  const f = useCurrentFrame();
  const D = 66;
  const groundY = 1530;
  const sA = 0.8;
  const sB = 1.32;
  const ax = 150;
  const bx = 500;
  const bHoleX = 820;

  // background A: global impact grid 219 + 27k -> local 18, 45
  const aHits = [18, 45];
  const aLast = aHits.filter((h) => h <= f).pop() ?? -100;
  const aPhase = phaseAt(f, 18 - (1 - A_IMPACT) * 27, 27, A_IMPACT);
  const aPose = digPose(aPhase, { power: 1 });
  const aPick = digPickAngle(aPhase);

  // B: two half-hearted tries at the second spot, then shoulders the pick
  const bHits = [7, 25];
  const bPeriod = 18;
  const bStart = 7 - (1 - A_IMPACT) * bPeriod;
  const bEnd = 30;
  const bPhase = phaseAt(Math.min(f, bEnd), bStart, bPeriod, A_IMPACT);
  const bLast = bHits.filter((h) => h <= f).pop() ?? -100;
  const bKick = Math.max(0, 1 - (f - bLast) / 7);
  const dig = digPose(bPhase, { power: 0.62 });
  const rise = ramp(f, 30, 43, easeOutCubic);
  const shrug = ramp(f, 42, 49) - ramp(f, 54, 60);
  const stand: Pose = {
    hipDrop: 7 + 2 * shrug,
    lean: 1 + 2 * shrug,
    headTilt: kf(f, [[30, 8], [38, 2], [46, -5], [54, -1], [62, 5]]),
    footNear: [24, 0],
    footFar: [-24, 0],
    handNear: [52 + 2 * shrug, 62],
    handFar: [-16 - 4 * shrug, 68 - 8 * shrug],
    scarfLift: 0.32 + 0.04 * Math.sin(f * 0.2),
  };
  const bPose = mixPoseSafe(dig, stand, f < 30 ? 0 : rise);
  const bPick = lerp(digPickAngle(bPhase), -58, f < 30 ? 0 : rise);
  const glanceA = ramp(f, 17, 23) - ramp(f, 29, 35);
  const bored = ramp(f, 33, 41);
  const bExpr: Expression =
    f < 30
      ? ex(EXPR.strained, { brow: 0.12 + 0.25 * glanceA, eyeOpen: 0.8, mouth: 0.05, open: 0.18, look: [-0.35 * glanceA, 0.22], sweat: 0.35 })
      : ex(EXPR.exhausted, { brow: 0.1, eyeOpen: 0.72, mouth: 0.18 + 0.15 * bored, open: 0.05, look: [-0.28 * (1 - bored) + 0.34 * bored, 0.04], sweat: 0.25 });
  const shake = impactShake(f, aLast, 1.8, 0.35, 8);

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: 525 + shake.x, y: 1138 + shake.y, scale: 1.06 + 0.03 * ramp(f, 0, D) })}
      screenOverlay={BottomFade}
      grain={0.55}
      vignette={0.96}
      background="#2a1310"
    >
      <DesertBackdrop frame={f} variant="warm" groundY={groundY + 20} horizon={878} sunX={700} sunY={770} sunScale={1.28} sunOpacity={0.9} motes={42} streaks />

      {/* background A, still swinging */}
      <g opacity={0.86}>
        <Hole x={ax + 240 * sA} y={groundY + 2} rx={84} depth={66} ry={27} seed={5} frame={f} mound />
        <Stickman frame={f} x={ax} y={groundY} scale={sA} facing={1} scarf="red" pose={aPose} expression={ex(EXPR.determined, { brow: 0.7, look: [0.15, 0.3] })} pickaxe={{ angle: aPick, length: 204 }} shadowOpacity={0.25} />
        {aHits.map((h, i) => (
          <ImpactBurst key={i} frame={f} at={h} x={ax + 337 * sA} y={groundY + 2} seed={4 + i * 4} power={0.8} color="#d29a64" count={10} ring={0} />
        ))}
      </g>
      <rect x={-200} y={groundY - 470} width={900} height={640} fill="url(#liHaze)" opacity={0.24} />

      {/* B's second shallow hole */}
      <Hole x={bHoleX} y={groundY + 6} rx={130} ry={38} depth={24} seed={17} frame={f} mound rim="#d59b69" dark={0.62} />

      <Stickman frame={f} x={bx} y={groundY} scale={sB} facing={1} scarf="blue" pose={bPose} expression={bExpr} pickaxe={{ angle: bPick, length: 204 }} scarfLift={0.32 + 0.16 * bKick} shadowOpacity={0.34} />

      {bHits.map((h, i) => (
        <g key={i}>
          <ImpactBurst frame={f} at={h} x={bx + 337 * sB} y={groundY + 2} seed={15 + i * 5} power={0.72} color="#cf9560" count={10} ring={0} />
          <DustPuff x={bx + 337 * sB - 20} y={groundY - 2} t={(f - h) / 24} seed={8 + i} scale={1.5} color="#d49c6a" />
        </g>
      ))}

      <DesertForeground frame={f} groundY={groundY + 54} variant="warm" scale={1.02} opacity={0.86} />
      <Motes frame={f} count={16} color="#ffe2b4" y0={420} y1={1500} speed={0.55} opacity={0.24} size={1.1} seed={37} />
    </ShotCanvas>
  );
};

/* ================================================================== */
/*  07 — Somewhere Else                                                */
/* ================================================================== */
export const Shot07BNewHole: React.FC = () => {
  const f = useCurrentFrame();
  const D = 54;
  const groundY = 1510;
  const sA = 0.72;
  const sB = 0.98;
  const ax = 118;
  const bEndX = 690;
  const bHoleX = 928;
  const aHits = [6, 33, 60];
  const aPhase = phaseAt(f, 6 - (1 - A_IMPACT) * 27, 27, A_IMPACT);
  const aPose = digPose(aPhase, { power: 1 });
  const aPick = digPickAngle(aPhase);

  // B trots in with the pick on his shoulder
  const arrive = ramp(f, 0, 26, (t) => t * (2 - t));
  const bx = lerp(330, bEndX, arrive);
  const walkPhase = f / 13 + 0.15;
  const trot = locomotionPose(walkPhase, { stride: 38, lift: 22, armAmp: 30, bob: 7, carryPick: true, lean: 11 });
  const bPeriod = 14;
  const bStart = 40 - (1 - A_IMPACT) * bPeriod; // impacts at local 40, 54
  const bPhase = phaseAt(Math.max(f, bStart), bStart, bPeriod, A_IMPACT);
  const bDig = digPose(bPhase, { power: 0.85 });
  const settle = ramp(f, 26, 33, easeOutCubic);
  const bPose = mixPoseSafe(trot, bDig, settle);
  const bPick = lerp(-62, digPickAngle(bPhase), settle);
  const bHits = [40, 54];
  const bLast = bHits.filter((h) => h <= f).pop() ?? -100;
  const bKick = Math.max(0, 1 - (f - bLast) / 6);
  const bExpr: Expression =
    f < 28
      ? ex(EXPR.determined, { brow: 0.45, eyeOpen: 1.02, mouth: 0.5, open: 0.14, look: [0.3, 0], sweat: 0.1 })
      : ex(EXPR.strained, { brow: 0.5, eyeOpen: 0.82, mouth: 0.1, open: 0.16, look: [0.2, 0.3], sweat: 0.3 });
  const camX = kf(f, [[0, 530], [D, 585]]);
  const camY = kf(f, [[0, 1118], [D, 1126]]);
  const camS = kf(f, [[0, 1.01], [D, 1.055]]);

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX, y: camY, scale: camS })}
      screenOverlay={BottomFade}
      grain={0.55}
      vignette={0.96}
      background="#2a1310"
    >
      <DesertBackdrop frame={f} variant="warm" groundY={groundY + 18} horizon={870} sunX={742} sunY={770} sunScale={1.28} sunOpacity={0.9} motes={44} streaks />

      {/* A keeps his rhythm on the left, small in the middle distance */}
      <g opacity={0.88}>
        <Hole x={ax + 240 * sA} y={groundY + 2} rx={78} depth={72} ry={25} seed={5} frame={f} mound />
        <Stickman frame={f} x={ax} y={groundY} scale={sA} facing={1} scarf="red" pose={aPose} expression={ex(EXPR.determined, { brow: 0.7, look: [0.15, 0.3], sweat: 0.3 })} pickaxe={{ angle: aPick, length: 204 }} shadowOpacity={0.24} />
        {aHits.map((h, i) => (
          <ImpactBurst key={i} frame={f} at={h} x={ax + 337 * sA} y={groundY + 2} seed={4 + i * 4} power={0.75} color="#d29a64" count={10} ring={0} />
        ))}
      </g>
      <rect x={-200} y={groundY - 470} width={640} height={640} fill="url(#liHaze)" opacity={0.22} />

      {/* B's third hole */}
      <Hole x={bHoleX} y={groundY + 6} rx={102} ry={32} depth={18} seed={23} frame={f} mound rim="#d59b69" dark={0.56} />

      {/* running dust */}
      {[0, 1, 2, 3].map((i) => (
        <DustPuff key={i} x={bx - 40 - i * 26} y={groundY - 2} t={(f - i * 6) / 16} seed={30 + i} scale={1.0} color="#d29b69" />
      ))}

      <Stickman
        frame={f}
        x={bx}
        y={groundY}
        scale={sB}
        facing={1}
        scarf="blue"
        pose={bPose}
        expression={bExpr}
        pickaxe={{ angle: bPick, length: 204 }}
        scarfLift={f < 28 ? 0.78 : 0.36 + 0.14 * bKick}
        shadowOpacity={0.34}
      />

      {bHits.map((h, i) => (
        <g key={i}>
          <ImpactBurst frame={f} at={h} x={bEndX + 337 * sB} y={groundY + 2} seed={31 + i * 5} power={0.85} color="#ce9662" count={12} ring={0} />
          <DustPuff x={bEndX + 337 * sB - 18} y={groundY - 4} t={(f - h) / 22} seed={14 + i} scale={1.4} color="#d49c6a" />
        </g>
      ))}

      <DesertForeground frame={f} groundY={groundY + 54} variant="warm" scale={1.02} opacity={0.86} />
      <Motes frame={f} count={18} color="#ffe2b4" y0={400} y1={1500} speed={0.7} opacity={0.26} size={1.1} seed={41} />
    </ShotCanvas>
  );
};

/* ================================================================== */
/*  08 — Time Passes                                                   */
/* ================================================================== */
export const Shot08Timelapse: React.FC = () => {
  const f = useCurrentFrame();
  const D = 120;
  const groundY = 1490;
  const s = 0.82;
  const ax = 200;
  const aHoleX = ax + 240 * s;
  const period = 27;
  const aHits = [6, 33, 60, 87, 114];
  const aLast = aHits.filter((h) => h <= f).pop() ?? -100;
  const phase = phaseAt(f, 6 - (1 - A_IMPACT) * period, period, A_IMPACT);
  const pose = digPose(phase, { power: 0.96 });
  const pick = digPickAngle(phase);
  const kick = Math.max(0, 1 - (f - aLast) / 6);
  const shake = impactShake(f, aLast, 1.6, 0.4, 3);

  const duskO = ramp(f, 18, 62);
  const nightO = ramp(f, 56, 98);
  const starsUp = nightO;
  const camX = kf(f, [[0, 524], [D, 552]]);
  const camY = kf(f, [[0, 1072], [D, 1044]]);
  const camS = kf(f, [[0, 1.045], [D, 0.985]]);

  const trail = [
    { x: 560, rx: 44, depth: 10, seed: 31, d: 0 },
    { x: 646, rx: 50, depth: 13, seed: 32, d: 1 },
    { x: 742, rx: 40, depth: 11, seed: 33, d: 2 },
    { x: 846, rx: 56, depth: 15, seed: 34, d: 3 },
    { x: 950, rx: 48, depth: 12, seed: 35, d: 4 },
  ];
  const bw = ramp(f, 0, D);
  const bx = lerp(500, 906, bw);
  const bwPhase = f / 17;
  const tumbleX = kf(f, [[12, 1130], [84, -80]]);
  const roll = (tumbleX - 1130) / 22;
  const stars = range(34);

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX + shake.x, y: camY + shake.y, scale: camS })}
      screenOverlay={BottomFade}
      grain={0.55}
      vignette={0.98}
      background="#120c12"
    >
      <DesertBackdrop frame={f} variant="warm" groundY={groundY} horizon={862} sunX={800} sunY={746} sunScale={1.25} sunOpacity={0.9 - 0.35 * duskO} motes={40} streaks />
      {/* dusk sky sweep */}
      <g opacity={duskO}>
        <DesertBackdrop frame={f} variant="dusk" groundY={groundY} horizon={862} sunX={622} sunY={800} sunScale={1.45} sunOpacity={0.92} motes={24} streaks={false} />
      </g>
      {/* night falls */}
      <g opacity={nightO}>
        <DesertBackdrop frame={f} variant="night" groundY={groundY} horizon={862} sunX={720} sunY={640} showSun={false} moon motes={20} motesColor="#cfd9f2" streaks={false} stars={110} />
      </g>
      {/* extra stars come out */}
      <g opacity={starsUp * 0.85}>
        {stars.map((i) => {
          const sx = rand(i * 6.3 + 2) * 1060 + 10;
          const sy = 40 + rand(i * 3.7 + 5) * 690;
          const tw = 0.5 + 0.5 * Math.sin(f * 0.09 + i * 2.2);
          return <circle key={i} cx={sx} cy={sy} r={1 + rand(i + 3) * 2.1} fill="#eef1ff" opacity={0.35 + 0.55 * tw} />;
        })}
      </g>

      {/* little B wandering off, losing interest somewhere to the right */}
      <g opacity={0.72 * (1 - 0.35 * nightO)}>
        <Stickman
          frame={f}
          x={bx}
          y={groundY - 66}
          scale={0.4}
          facing={1}
          scarf="blue"
          pose={locomotionPose(bwPhase, { stride: 34, lift: 18, armAmp: 26, bob: 5, carryPick: true, lean: 8 })}
          expression={ex(EXPR.exhausted, { look: [0.2, 0.1] })}
          pickaxe={{ angle: -60, length: 204 }}
          scarfLift={0.7}
          shadowOpacity={0.2}
          autoBlink={false}
        />
      </g>

      {/* B's trail of shallow abandoned holes */}
      {trail.map((t, i) => (
        <Hole key={i} x={t.x} y={groundY + 8} rx={t.rx} ry={t.rx * 0.28} depth={t.depth} seed={t.seed} frame={f} mound rim="#d59b69" dark={0.58} />
      ))}
      {/* A's single deep crater, getting deeper */}
      <Hole x={aHoleX} y={groundY + 4} rx={112} depth={122 + 12 * ramp(f, 0, D)} ry={37} seed={5} frame={f} mound />

      <Stickman frame={f} x={ax} y={groundY} scale={s} facing={1} scarf="red" pose={pose} expression={ex(EXPR.determined, { brow: 0.68, eyeOpen: 0.88, mouth: 0.2, open: 0.1, look: [0.12, 0.3], sweat: 0.45 })} pickaxe={{ angle: pick, length: 204 }} scarfLift={0.34 + 0.18 * kick} shadowOpacity={0.3} />
      {aHits.map((h, i) => (
        <g key={i}>
          <ImpactBurst frame={f} at={h} x={ax + 337 * s} y={groundY + 2} seed={4 + i * 4} power={0.85} color="#d29a64" count={12} ring={0} />
          <DustPuff x={ax + 337 * s - 14} y={groundY - 4} t={(f - h) / 22} seed={5 + i} scale={1.3} color="#d39c68" />
        </g>
      ))}

      {/* tumbleweed rolling through the time-lapse */}
      <g transform={`translate(${tumbleX} ${groundY - 20 - Math.abs(Math.sin(f * 0.28)) * 12}) rotate(${roll * 360})`} opacity={0.55}>
        <circle r={24} fill="none" stroke="#5b3a22" strokeWidth={4} />
        <path d="M -20 -8 Q 0 -26 20 -6 M -22 6 Q -4 24 22 4 M -8 -22 Q 6 -4 -6 22 M 10 -20 Q -8 2 8 20" fill="none" stroke="#6f4a2c" strokeWidth={3} strokeLinecap="round" />
      </g>

      <DesertForeground frame={f} groundY={groundY + 58} variant="dusk" scale={1.02} opacity={0.84} />
      <Motes frame={f} count={34} color="#ffd9a4" y0={200} y1={1600} speed={1.9} opacity={0.32} size={1.1} seed={57} />
      <WindStreaks frame={f} count={7} y0={800} y1={1500} opacity={0.26} speed={2.2} seed={4} />
    </ShotCanvas>
  );
};

/* ================================================================== */
/*  09 — Hard Rock                                                     */
/* ================================================================== */
export const Shot09AHardRock: React.FC = () => {
  const f = useCurrentFrame();
  const D = 108;
  const floorY = 1398;
  const s = 1.28;
  const ax = 420;
  const shaftL = 172;
  const shaftR = 828;
  const hits = [21, 48, 75, 102];
  const period = 27;
  const start = 21 - (1 - A_IMPACT) * period;
  const phase = phaseAt(f, start, period, A_IMPACT);
  const lastHit = hits.filter((h) => h <= f).pop() ?? -100;
  const kick = Math.max(0, 1 - (f - lastHit) / 7);
  const power = 0.94 - 0.16 * ramp(f, 50, 94);
  const pose = digPose(phase, { power });
  const pick = digPickAngle(phase);
  const tipX = ax + 337 * s;
  const tipY = floorY + 2;

  const tired = ramp(f, 30, 88);
  const expr = ex(EXPR.determined, {
    brow: kf(f, [[0, 0.76], [40, 0.58], [72, 0.28], [88, 0.08], [104, 0.32]]),
    eyeOpen: kf(f, [[0, 0.92], [42, 0.84], [76, 0.7], [96, 0.66], [108, 0.74]]),
    mouth: kf(f, [[0, 0.14], [40, 0.02], [72, -0.28], [90, -0.32], [108, -0.12]]),
    open: kf(f, [[0, 0.08], [40, 0.18], [74, 0.34], [94, 0.3], [106, 0.24]]),
    look: [0.12, 0.34],
    sweat: 0.32 + 0.62 * tired,
  });

  const shake = impactShake(f, lastHit, 5.2, 0.3, 4);
  const camS = 1.0 + 0.052 * ramp(f, 0, D);
  const camX = 540 + 4 * ramp(f, 0, D);
  const camY = 958 + 16 * ramp(f, 0, D);

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX + shake.x, y: camY + shake.y, scale: camS, rot: shake.rot * 0.35 })}
      screenOverlay={BottomFade}
      grain={0.58}
      vignette={0.98}
      background="#0d0708"
    >
      {/* --- sliver of desert sky above the shaft --- */}
      <rect x={-40} y={-40} width={1160} height={360} fill="url(#liSkyWarm)" />
      <circle cx={816} cy={204} r={150} fill="url(#liSunHalo)" opacity={0.68} />
      <circle cx={816} cy={204} r={64} fill="url(#liSunDisc)" />
      <path d="M 650 300 L 700 246 L 740 262 L 790 222 L 834 258 L 878 240 L 920 274 L 960 248 L 1000 300 Z" fill="#8a4d32" opacity={0.72} />
      <path d="M -20 300 L 70 262 L 130 278 L 196 244 L 260 282 L 320 260 L 390 296 L 450 268 L 520 300 Z" fill="#935438" opacity={0.68} />
      <path d="M -20 300 L -20 270 Q 90 232 210 268 Q 330 300 450 262 Q 560 230 680 270 Q 800 300 950 252 L 1110 282 L 1110 310 L -20 310 Z" fill="#a8623f" opacity={0.6} />

      {/* --- earth cross-section --- */}
      <path d="M -20 300 Q 160 286 360 298 Q 540 308 720 294 Q 900 282 1100 300 L 1100 1940 L -20 1940 Z" fill="url(#liEarth)" />
      {/* strata bands */}
      <g fill="none" strokeLinecap="round" opacity={0.55}>
        <path d="M -20 500 Q 220 462 460 498 T 1100 484" stroke="#70452e" strokeWidth={34} opacity={0.45} />
        <path d="M -20 690 Q 200 724 460 686 T 1100 706" stroke="#24130e" strokeWidth={44} opacity={0.6} />
        <path d="M -20 910 Q 240 880 480 916 T 1100 892" stroke="#5a3624" strokeWidth={30} opacity={0.42} />
        <path d="M -20 1120 Q 210 1158 460 1118 T 1100 1140" stroke="#22120d" strokeWidth={46} opacity={0.55} />
        <path d="M -20 1280 Q 260 1246 520 1276 T 1100 1258" stroke="#65402b" strokeWidth={26} opacity={0.38} />
        <path d="M -20 1560 Q 220 1588 520 1554 T 1100 1576" stroke="#22120d" strokeWidth={52} opacity={0.5} />
        <path d="M -20 1750 Q 280 1722 560 1756 T 1100 1738" stroke="#5d3a26" strokeWidth={36} opacity={0.35} />
      </g>
      {/* buried stones */}
      {range(28).map((i) => {
        const seed = 80 + i * 4.7;
        const px = rand(seed) * 1080;
        const py = 360 + rand(seed + 1) * 1460;
        if (px > 140 && px < 870 && py < 1450 && py > 280) return null;
        const rr = 8 + rand(seed + 2) * 22;
        return <ellipse key={i} cx={px} cy={py} rx={rr * 1.5} ry={rr} fill="#3d281e" stroke="#20130e" strokeWidth={3} opacity={0.72} transform={`rotate(${(rand(seed + 3) - 0.5) * 50} ${px} ${py})`} />;
      })}

      {/* --- the shaft --- */}
      <path d={`M ${shaftL} 300 L ${shaftR} 300 L ${shaftR - 22} 1408 L ${shaftL + 36} 1408 Z`} fill="url(#liShaftDark)" />
      <path d={`M ${shaftL + 60} 300 L ${shaftR - 46} 300 L ${shaftR - 68} 1408 L ${shaftL + 84} 1408 Z`} fill="#160d0a" opacity={0.72} />
      {/* shaft side walls texture */}
      <path d={`M ${shaftL} 300 L ${shaftL + 34} 300 L ${shaftL + 68} 1408 L ${shaftL + 36} 1408 Z`} fill="#3f271b" opacity={0.55} />
      <path d={`M ${shaftR} 300 L ${shaftR - 28} 300 L ${shaftR - 56} 1408 L ${shaftR - 22} 1408 Z`} fill="#301c14" opacity={0.6} />
      {range(12).map((i) => {
        const py = 360 + i * 86;
        const wL = 9 + rand(i * 3.1) * 16;
        return (
          <g key={`g${i}`} opacity={0.42}>
            <path d={`M ${shaftL + 36 + (py - 300) * 0.024} ${py} l ${wL} ${8 + rand(i) * 6} l ${-wL} ${18 + rand(i + 4) * 10} Z`} fill="#5a3a27" />
            <path d={`M ${shaftR - 34 - (py - 300) * 0.016} ${py + 22} l ${-wL * 0.8} ${9} l ${wL * 0.8} ${16} Z`} fill="#4a2e1e" />
          </g>
        );
      })}

      {/* shaft floor and rubble */}
      <path d={`M ${shaftL + 36} 1408 Q 510 1428 ${shaftR - 22} 1408 L ${shaftR + 10} 1446 Q 510 1472 186 1446 Z`} fill="#3c2418" />
      <path d={`M ${shaftL + 36} 1408 Q 510 1426 ${shaftR - 22} 1408`} fill="none" stroke="#6f4a31" strokeWidth={5} opacity={0.55} />

      {/* wooden ladder on the left wall */}
      <g strokeLinecap="round" opacity={0.92}>
        <line x1={206} y1={322} x2={236} y2={1386} stroke="#70482b" strokeWidth={11} />
        <line x1={244} y1={318} x2={274} y2={1384} stroke="#5f3d24" strokeWidth={11} />
        <line x1={204} y1={326} x2={242} y2={322} stroke="#b17a4e" strokeWidth={3.5} opacity={0.65} />
        <line x1={234} y1={1382} x2={272} y2={1378} stroke="#b17a4e" strokeWidth={3.5} opacity={0.55} />
        {range(20).map((i) => {
          const py = 372 + i * 52;
          const px = 207 + ((py - 322) / 1064) * 30;
          return <line key={i} x1={px} y1={py} x2={px + 38} y2={py - 3} stroke={i % 2 === 0 ? "#8f5f3a" : "#a26d45"} strokeWidth={8} />;
        })}
      </g>

      {/* pale light spilling down from the surface */}
      <path d={`M 220 300 L 790 300 L 750 1396 L 286 1396 Z`} fill="#ffd9a2" opacity={0.07} />
      <path d={`M 260 300 L 690 300 L 660 1380 L 310 1380 Z`} fill="#ffe2b4" opacity={0.05} />

      {/* falling grit */}
      {range(6).map((i) => {
        const dur = 46 + i * 9;
        const tt = ((f + i * 17) % dur) / dur;
        const px = 260 + rand(i * 5.3 + 2) * 470 + Math.sin(f * 0.12 + i) * 9;
        const py = 312 + tt * tt * 1030;
        return <ellipse key={i} cx={px} cy={py} rx={2.2 + (i % 3)} ry={4 + (i % 2) * 2} fill="#c89462" opacity={0.35 + 0.35 * (1 - tt)} transform={`rotate(${f * 5 + i * 30} ${px} ${py})`} />;
      })}
      <DustPuff x={640} y={320} t={(f - 8) / 34} seed={5} scale={1.9} color="#d5a06d" />

      {/* --- the hard rock face --- */}
      <g>
        <path d={`M 772 1412 L 788 1258 L 832 1128 L 900 1086 L 968 1136 L 1014 1286 L 1050 1412 L 990 1456 L 800 1454 Z`} fill="url(#liRockG)" stroke="#1f1612" strokeWidth={7} strokeLinejoin="round" />
        <path d="M 832 1128 L 900 1086 L 946 1172 L 878 1208 L 822 1208 Z" fill="#b29a83" opacity={0.5} />
        <path d="M 900 1086 L 968 1136 L 1006 1292 L 946 1172 Z" fill="#4a392f" opacity={0.55} />
        <path d="M 788 1258 L 878 1208 L 858 1320 L 802 1340 Z" fill="#c2a98f" opacity={0.35} />
        <path d="M 946 1172 L 1006 1292 L 968 1360 L 858 1320 Z" fill="#3e2f27" opacity={0.45} />
        <path d="M 788 1302 L 832 1316 L 852 1368 L 810 1398" fill="none" stroke="#2a1e18" strokeWidth={5} strokeLinecap="round" opacity={0.7} />
        <path d="M 896 1152 L 908 1224 L 876 1290" fill="none" stroke="#2a1e18" strokeWidth={4} strokeLinecap="round" opacity={0.55} />
        {/* fresh cracks appear with each strike */}
        <path d="M 836 1392 L 880 1352 L 874 1318 L 910 1280" fill="none" stroke="#1a110d" strokeWidth={6} strokeLinecap="round" opacity={Math.min(1, ramp(f, 20, 30) * 0.9)} />
        <path d="M 838 1388 L 808 1344 L 822 1308" fill="none" stroke="#1a110d" strokeWidth={5} strokeLinecap="round" opacity={Math.min(0.95, ramp(f, 47, 56) * 0.9)} />
        <path d="M 842 1396 L 894 1378 L 934 1390" fill="none" stroke="#1a110d" strokeWidth={5} strokeLinecap="round" opacity={Math.min(0.95, ramp(f, 74, 82) * 0.9)} />
        <path d="M 872 1322 L 898 1334 L 920 1318" fill="none" stroke="#1a110d" strokeWidth={4} strokeLinecap="round" opacity={Math.min(0.9, ramp(f, 74, 82))} />
      </g>

      {/* chips knocked loose at the base */}
      {range(6).map((i) => (
        <path key={i} d="M 0 0 L 10 -6 L 17 4 L 5 9 Z" fill="#7c6654" stroke="#2a1e18" strokeWidth={2} transform={`translate(${770 + i * 13 + (i % 3) * 6} ${1408 + (i % 2) * 8}) rotate(${i * 37})`} opacity={0.9} />
      ))}

      {/* A at the bottom, swinging at the rock */}
      <ellipse cx={ax + 18} cy={floorY + 10} rx={168} ry={26} fill="#000" opacity={0.35} filter="url(#liBlur12)" />
      <Stickman frame={f} x={ax} y={floorY} scale={s} facing={1} scarf="red" pose={pose} expression={expr} pickaxe={{ angle: pick, length: 204 }} scarfLift={0.34 + 0.16 * kick} shadowOpacity={0.36} />

      {hits.map((h, i) => (
        <g key={i}>
          <ImpactBurst frame={f} at={h} x={tipX} y={tipY} seed={21 + i * 6} power={0.92} color="#c9b198" ringColor="#ffe4b8" count={14} ring={0.55} gravity={0.3} />
          {f >= h && f < h + 10 && (
            <Sparkle x={tipX} y={tipY - 4} size={34 - (f - h) * 2.2} opacity={(1 - (f - h) / 10) * 0.95} color="#fff1cf" rot={f * 11} />
          )}
        </g>
      ))}
      <DustPuff x={tipX - 20} y={floorY - 2} t={(f - (hits.filter((h) => h <= f).pop() ?? -100)) / 26} seed={9} scale={1.5} color="#b99a80" />

      <Motes frame={f} count={24} color="#ffdba6" x0={210} x1={830} y0={420} y1={1380} speed={0.5} opacity={0.34} size={1.2} seed={66} rise={-0.15} />
    </ShotCanvas>
  );
};

/* ================================================================== */
/*  10 — The Laugh                                                     */
/* ================================================================== */
export const Shot10BLaughs: React.FC = () => {
  const f = useCurrentFrame();
  const D = 102;
  const groundY = 1530;
  const sB = 1.3;
  const bx = 778;
  const bHoleX = 654;
  const sA = 0.72;
  const ax = 206;
  const aHits = [21, 48, 75];
  const aPhase = phaseAt(f, 21 - (1 - A_IMPACT) * 27, 27, A_IMPACT);
  const aPose = digPose(aPhase, { power: 1 });
  const aPick = digPickAngle(aPhase);

  const env = Math.min(ramp(f, 2, 10), 1 - ramp(f, 86, 96));
  const laugh = Math.pow(Math.max(0, Math.sin((f - 2) * 0.3)), 0.8) * env;
  const wipe = ramp(f, 68, 74) - ramp(f, 82, 89);
  const tear = 0.35 + 0.45 * ramp(f, 26, 56);
  const sway = Math.sin(f * 0.11) * 2;
  const head = -7 * laugh - 2 + sway;
  const poseB: Pose = {
    hipDrop: 8 - 3.5 * laugh - 1.5 * wipe,
    lean: 4 - 10 * laugh - 5 * wipe,
    headTilt: head,
    footNear: [27, 0],
    footFar: [-25, 0],
    handNear: [lerp(78 + 9 * laugh, 22, wipe), lerp(36 - 10 * laugh, -58 + Math.sin(f * 0.9) * 5, wipe)],
    handFar: [lerp(18 + 8 * laugh, 14, wipe), lerp(54 + 12 * laugh, 46, wipe)],
    scarfLift: 0.32 + 0.1 * laugh,
  };
  const exprB: Expression = ex(EXPR.mock, {
    brow: -0.28,
    eyeOpen: 0.2 + 0.25 * (1 - laugh) + 0.2 * wipe,
    mouth: 0.96,
    open: 0.74 * laugh + 0.12,
    look: [0.48, 0],
    sweat: 0.12,
    tear,
  });

  const camX = kf(f, [[0, 530], [D, 566]]);
  const camY = kf(f, [[0, 1106], [D, 1114]]);
  const camS = kf(f, [[0, 1.04], [D, 1.11]]);

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX, y: camY, scale: camS })}
      screenOverlay={BottomFade}
      grain={0.56}
      vignette={0.97}
      background="#2a1310"
    >
      <DesertBackdrop frame={f} variant="warm" groundY={groundY + 16} horizon={872} sunX={700} sunY={764} sunScale={1.26} sunOpacity={0.9} motes={42} streaks />
      <Birds frame={f} x={430} y={640} count={4} opacity={0.45} />

      {/* A in the background, never looking up */}
      <g opacity={0.92}>
        <Hole x={ax + 240 * sA} y={groundY - 48} rx={70} depth={80} ry={23} seed={5} frame={f} mound />
        <Stickman frame={f} x={ax} y={groundY - 52} scale={sA} facing={1} scarf="red" pose={aPose} expression={ex(EXPR.determined, { brow: 0.72, eyeOpen: 0.88, mouth: 0.12, look: [0.12, 0.3], sweat: 0.45 })} pickaxe={{ angle: aPick, length: 204 }} scarfLift={0.36} shadowOpacity={0.24} />
        {aHits.map((h, i) => (
          <ImpactBurst key={i} frame={f} at={h} x={ax + 337 * sA} y={groundY - 50} seed={5 + i * 4} power={0.78} color="#d29a64" count={10} ring={0} />
        ))}
      </g>
      <rect x={-200} y={groundY - 500} width={640} height={580} fill="url(#liHaze)" opacity={0.2} />

      {/* B's pathetic shallow hole */}
      <Hole x={bHoleX} y={groundY + 8} rx={96} ry={29} depth={20} seed={29} frame={f} mound rim="#d59b69" dark={0.6} />

      <Stickman frame={f} x={bx} y={groundY} scale={sB} facing={-1} scarf="blue" pose={poseB} expression={exprB} pickaxe={null} scarfLift={0.34 + 0.18 * laugh} shadowOpacity={0.34} />

      {/* laugh accents: little tears of mirth and puffs */}
      {laugh > 0.4 && (
        <g>
          <Sparkle x={bx - 92} y={groundY - 318} size={12 + 5 * laugh} opacity={0.7 * laugh} color="#ffe6b8" rot={f * 3} />
          <line x1={bx - 142} y1={groundY - 280} x2={bx - 160 - 8 * laugh} y2={groundY - 296} stroke="#ffe2b0" strokeWidth={4} strokeLinecap="round" opacity={0.55 * laugh} />
          <line x1={bx - 148} y1={groundY - 250} x2={bx - 170 - 8 * laugh} y2={groundY - 244} stroke="#ffe2b0" strokeWidth={4} strokeLinecap="round" opacity={0.45 * laugh} />
        </g>
      )}
      <DustPuff x={axisGuard(bx - 60, f, 10)} y={groundY - 2} t={(f - 12) / 24} seed={18} scale={1.3} color="#cfa078" />

      <DesertForeground frame={f} groundY={groundY + 56} variant="warm" scale={1.03} opacity={0.9} />
      <Motes frame={f} count={18} color="#ffe2b4" y0={420} y1={1500} speed={0.55} opacity={0.25} size={1.1} seed={73} />
    </ShotCanvas>
  );
};

function axisGuard(x: number, _f: number, _b: number) {
  return x;
}

/* ================================================================== */
/*  11 — The Abandoned Hole                                            */
/* ================================================================== */
export const Shot11BLeaves: React.FC = () => {
  const f = useCurrentFrame();
  const D = 60;
  const groundY = 1530;
  const sB = 1.3;
  const bHoleX = 654;
  const sA = 0.72;
  const ax = 206;
  const aHits = [0, 27, 54];
  const aLast = aHits.filter((h) => h <= f).pop() ?? -100;
  const aPhase = phaseAt(f, 0 - (1 - A_IMPACT) * 27, 27, A_IMPACT);
  const aPose = digPose(aPhase, { power: 1 });
  const aPick = digPickAngle(aPhase);

  // B's one last lazy swing at the shallow hole
  const bHit = 8;
  const bPeriod = 16;
  const bStart = bHit - (1 - A_IMPACT) * bPeriod;
  const bPhase = phaseAt(f, bStart, bPeriod, A_IMPACT);
  const lazy = digPose(bPhase, { power: 0.55 });
  const rise = ramp(f, 12, 24, easeOutCubic);
  const shoulder: Pose = {
    hipDrop: 7,
    lean: 2,
    headTilt: kf(f, [[16, 12], [24, 8], [30, 2]]),
    footNear: [24, 0],
    footFar: [-24, 0],
    handNear: [52, 62],
    handFar: [-16, 68],
    scarfLift: 0.32,
  };
  const carryStand = mixPoseSafe(lazy, shoulder, rise);

  // then he turns and trudges off to the right
  const turned = f >= 29;
  const walkStart = 30;
  const walkPhase = (f - walkStart) / 15;
  const walk = locomotionPose(walkPhase, { stride: 34, lift: 18, armAmp: 28, bob: 6, carryPick: true, lean: 9, headTilt: -2 });
  const toWalk = ramp(f, walkStart, walkStart + 7, easeOutCubic);
  const pose = turned ? mixPoseSafe(shoulder, walk, toWalk) : carryStand;
  const pick = turned ? lerp(-58, -60, toWalk) + Math.sin(f * 0.24) * 2 : lerp(digPickAngle(bPhase), -58, rise);
  const bx = turned ? 776 + ramp(f, walkStart, D, (t) => t) * 218 : 786 - 10 * rise;

  const bExpr: Expression = f < 12
    ? ex(EXPR.exhausted, { brow: 0.05, eyeOpen: 0.75, mouth: 0.08, open: 0.14, look: [0.15, 0.3], sweat: 0.2 })
    : f < 27
      ? ex(EXPR.exhausted, { brow: -0.05, eyeOpen: 0.72, mouth: 0.24, open: 0.02, look: [0.25, 0.18] })
      : ex(EXPR.content, { brow: 0.0, eyeOpen: 0.82, mouth: 0.32, open: 0, look: [0.32, 0] });
  const lazyKick = Math.max(0, 1 - Math.abs(f - bHit) / 6);
  const shake = impactShake(f, aLast, 1.5, 0.36, 9);
  const camX = kf(f, [[0, 536], [D, 600]]);
  const camY = kf(f, [[0, 1112], [D, 1100]]);
  const camS = kf(f, [[0, 1.06], [D, 0.98]]);

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX + shake.x, y: camY + shake.y, scale: camS })}
      screenOverlay={BottomFade}
      grain={0.56}
      vignette={0.97}
      background="#2a1310"
    >
      <DesertBackdrop frame={f} variant="warm" groundY={groundY + 16} horizon={872} sunX={700} sunY={764} sunScale={1.26} sunOpacity={0.9} motes={42} streaks />

      {/* A behind, still in his rhythm */}
      <g opacity={0.92}>
        <Hole x={ax + 240 * sA} y={groundY - 48} rx={70} depth={84} ry={23} seed={5} frame={f} mound />
        <Stickman frame={f} x={ax} y={groundY - 52} scale={sA} facing={1} scarf="red" pose={aPose} expression={ex(EXPR.determined, { brow: 0.72, eyeOpen: 0.88, mouth: 0.12, look: [0.12, 0.3], sweat: 0.45 })} pickaxe={{ angle: aPick, length: 204 }} scarfLift={0.36} shadowOpacity={0.24} />
        {aHits.map((h, i) => (
          <ImpactBurst key={i} frame={f} at={h} x={ax + 337 * sA} y={groundY - 50} seed={5 + i * 4} power={0.78} color="#d29a64" count={10} ring={0} />
        ))}
      </g>
      <rect x={-200} y={groundY - 500} width={640} height={580} fill="url(#liHaze)" opacity={0.2} />

      <Hole x={bHoleX} y={groundY + 8} rx={96} ry={29} depth={20} seed={29} frame={f} mound rim="#d59b69" dark={0.6} />

      {/* lazy strike dust */}
      <ImpactBurst frame={f} at={bHit} x={776 - 337 * sB} y={groundY + 2} seed={37} power={0.62} color="#cf9560" count={9} ring={0} />
      <DustPuff x={776 - 337 * sB + 14} y={groundY - 2} t={(f - bHit) / 24} seed={15} scale={1.3} color="#d49c6a" />

      {/* B turns and trudges away */}
      {range(4).map((i) => (
        <DustPuff key={i} x={bx - 30 - i * 22} y={groundY - 2} t={(f - walkStart - i * 7) / 15} seed={60 + i} scale={1.1} color="#d19a68" />
      ))}
      <Stickman
        frame={f}
        x={bx}
        y={groundY}
        scale={sB}
        facing={turned ? 1 : -1}
        scarf="blue"
        pose={pose}
        expression={bExpr}
        pickaxe={{ angle: pick, length: 204 }}
        scarfLift={turned ? 0.4 + 0.12 * toWalk : 0.32 + 0.14 * lazyKick}
        shadowOpacity={0.34}
      />

      <DesertForeground frame={f} groundY={groundY + 56} variant="warm" scale={1.03} opacity={0.9} />
      <Motes frame={f} count={18} color="#ffe2b4" y0={420} y1={1500} speed={0.55} opacity={0.25} size={1.1} seed={79} />
    </ShotCanvas>
  );
};
