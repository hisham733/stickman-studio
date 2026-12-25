import React from "react";
import { useCurrentFrame } from "remotion";
import { clamp, easeInOutCubic, easeOutCubic, impactShake, kf, lerp, ramp } from "./lib";
import { BONE, FONT_SERIF } from "./theme";
import { ShotCanvas, Motes, GoldMotes, Sparkle, cameraTransform, ImpactBurst } from "./Atmosphere";
import { DesertBackdrop } from "./Desert";
import { Stickman, EXPR, FreePickaxe, solvePose, type Expression, type Pose } from "./Stickman";
import { GoldBloom } from "./Gold";
import { Hole, DustPuff } from "./Props";

const ex = (base: Expression, add: Partial<Expression> = {}): Expression => ({ ...base, ...add });

/* ================================================================== */
/*  22 — The Fall                                                      */
/* ================================================================== */
export const Shot22BFall: React.FC = () => {
  const f = useCurrentFrame();
  const D = 54;
  const groundY = 1552;
  const ax = 300;
  const ay = groundY;
  const s = 2.05;
  const holeX = 800;
  const releaseF = 24;
  const hitF = 38;

  const tremble = f >= 16 && f < releaseF ? Math.sin(f * 2.6) * 1.2 : 0;
  const slip = ramp(f, releaseF, 38, easeOutCubic);
  const pose: Pose = {
    hipDrop: kf(f, [[0, 10], [releaseF, 12], [D, 20]]),
    lean: kf(f, [[0, 6], [releaseF, 8], [D, 14]]),
    headTilt: kf(f, [[0, 2], [14, 5], [34, 12], [D, 14]]),
    footNear: [30, 0],
    footFar: [-28, 0],
    handNear: f < releaseF ? [30 + tremble, 104 + 1.4 * Math.sin(f * 0.5)] : [lerp(30, 26, slip), lerp(104, 112, slip)],
    handFar: f < releaseF ? [-18, 98] : [lerp(-18, -13, slip), lerp(98, 104, slip)],
    armBendNear: 1,
    armBendFar: 1,
    scarfLift: 0.16 - 0.06 * ramp(f, releaseF, D),
  };
  const expr: Expression = ex(EXPR.sad, {
    brow: kf(f, [[0, -0.1], [10, 0.0], [20, -0.55], [32, -0.92], [D, -0.96]]),
    eyeOpen: kf(f, [[0, 1.18], [12, 1.28], [22, 1.36], [34, 0.94], [D, 0.86]]),
    mouth: kf(f, [[0, 0.06], [12, 0.0], [20, -0.32], [32, -0.78], [D, -0.86]]),
    open: kf(f, [[0, 0.08], [14, 0.16], [24, 0.3], [34, 0.22], [D, 0.2]]),
    tear: kf(f, [[0, 0], [26, 0.15], [44, 0.7], [D, 0.9]]),
    sweat: 0.4,
    look: [kf(f, [[0, 0.36], [20, 0.32], [34, 0.18], [D, 0.1]]), kf(f, [[0, 0.34], [22, 0.42], [36, 0.72], [D, 0.78]])],
    sparkle: 0,
    goldEyes: 0,
  });

  // held pick until the fingers let go
  const relPose: Pose = {
    hipDrop: 12,
    lean: 8,
    headTilt: 5,
    footNear: [30, 0],
    footFar: [-28, 0],
    handNear: [30, 104],
    handFar: [-18, 98],
    armBendNear: 1,
    armBendFar: 1,
    scarfLift: 0.16,
  };
  const relSolved = solvePose(relPose);
  const relX = ax + relSolved.handNear[0] * s;
  const relY = ay + relSolved.handNear[1] * s;
  const restX = 540;
  const restY = 1520;
  const restAngle = 72;

  const tf = clamp((f - releaseF) / (hitF - releaseF));
  const fallBounce = f >= hitF ? Math.abs(Math.sin((f - hitF) * 0.52)) * 20 * Math.exp(-(f - hitF) / 4.6) : 0;
  const heldNow = solvePose(pose).handNear;
  const heldX = ax + heldNow[0] * s;
  const heldY = ay + heldNow[1] * s;
  const pickX = f < releaseF ? heldX : lerp(relX, restX, tf);
  const pickY = f < releaseF ? heldY : lerp(relY, restY, tf * tf) - fallBounce;
  const pickAngle = f < releaseF ? 8 + tremble * 0.8 : lerp(8, restAngle, tf * tf) + (f >= hitF ? Math.sin((f - hitF) * 1.35) * 5.5 * Math.exp(-(f - hitF) / 5) : 0);

  const fallShake = impactShake(f, hitF, 2.4, 0.26, 4);
  const camX = kf(f, [[0, 430], [D, 470]]) + fallShake.x;
  const camY = kf(f, [[0, 1080], [D, 1150]]) + fallShake.y;
  const camS = kf(f, [[0, 1.0], [D, 1.1]]);

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX, y: camY, scale: camS })}
      overlay={<rect x={0} y={0} width={1080} height={1920} fill="url(#liCoolWash)" opacity={0.42} />}
      grain={0.52}
      vignette={0.95}
      background="#070a14"
    >
      <DesertBackdrop
        frame={f}
        variant="night"
        groundY={groundY}
        horizon={780}
        showSun={false}
        moon
        motes={22}
        motesColor="#a7b4dd"
        streaks={false}
        goldGlow={{ x: -10, y: 1440, r: 460, opacity: 0.9 }}
      />

      {/* warm spill from A's distant find, far behind B */}
      <g style={{ mixBlendMode: "screen" }}>
        <path d="M -40 1530 L 260 560 L 360 600 L 80 1540 Z" fill="#ffd98a" opacity={0.1} />
      </g>

      {/* B's shallow, empty hole */}
      <Hole x={holeX} y={1548} rx={82} depth={22} mound seed={15} glow={0} rim="#66759e" />
      <ellipse cx={holeX - 52} cy={1560} rx={20} ry={9} fill="#2a2a3c" stroke="#101018" strokeWidth={3} />
      <ellipse cx={holeX + 48} cy={1552} rx={14} ry={7} fill="#252536" stroke="#101018" strokeWidth={3} />

      {/* B's face breaks; the pick slides from his fingers */}
      <Stickman
        frame={f}
        x={ax}
        y={ay}
        scale={s}
        facing={1}
        scarf="blue"
        pose={pose}
        expression={expr}
        pickaxe={null}
        scarfLift={pose.scarfLift}
        glow={0.14 * (1 - ramp(f, 6, 36))}
      />

      {/* pickaxe: held, then falls, lands, settles */}
      {f >= 34 && <ellipse cx={restX + 90} cy={groundY + 2} rx={196} ry={18} fill="#000" opacity={0.3 * ramp(f, 34, 42)} filter="url(#liBlur8)" />}
      <FreePickaxe x={pickX} y={pickY} angle={pickAngle} scale={s} opacity={0.98} steel="#4a5670" />
      <DustPuff x={restX + 62} y={groundY - 4} t={(f - hitF) / 26} seed={31} scale={2.1} color="#9aa3c0" />
      <DustPuff x={restX - 30} y={groundY - 2} t={(f - hitF - 1) / 24} seed={35} scale={1.7} color="#8d96b4" />
      {f >= hitF && f < hitF + 20 && (
        <ImpactBurst frame={f} at={hitF} x={restX + 80} y={groundY} seed={19} power={0.62} gravity={0.18} count={11} color="#9aa3c4" ringColor="#c8d0ea" ring={0.6} radius={90} />
      )}

      <Motes frame={f} count={24} color="#a9b6df" x0={40} x1={1060} y0={160} y1={1500} speed={1.0} opacity={0.3} size={1.3} seed={47} />
    </ShotCanvas>
  );
};

/* ================================================================== */
/*  23 — Two Holes (ending)                                            */
/* ================================================================== */
export const Shot23Ending: React.FC = () => {
  const f = useCurrentFrame();
  const D = 114;
  const pull = ramp(f, 0, D - 8, easeInOutCubic);
  const camX = lerp(756, 560, pull);
  const camY = lerp(1210, 1000, pull);
  const camS = lerp(1.28, 0.96, pull);

  const groundY = 1372;
  const breath = Math.sin(f * 0.1);

  const aPose: Pose = {
    hipDrop: 88,
    lean: 2,
    headTilt: -4,
    footNear: [72, 0],
    footFar: [50, 0],
    handNear: [42, 72],
    handFar: [-22, 62],
    armBendNear: 1,
    armBendFar: 1,
    scarfLift: 0.18,
  };
  const aExpr: Expression = ex(EXPR.content, { eyeOpen: 0.84, mouth: 0.56, look: [0.2, 0.22], sparkle: 0.35 + 0.1 * Math.sin(f * 0.12), goldEyes: 0.42, tear: 0.12 });

  const bPose: Pose = {
    hipDrop: 96 - 1.4 * breath,
    lean: 10,
    headTilt: 14,
    footNear: [66, 0],
    footFar: [44, 0],
    handNear: [38, 80 + 0.8 * breath],
    handFar: [16, 84 + 0.8 * breath],
    armBendNear: 1,
    armBendFar: 1,
    scarfLift: 0.12,
  };
  const bExpr: Expression = ex(EXPR.sad, {
    brow: -0.82,
    eyeOpen: 0.72,
    mouth: -0.62,
    open: 0,
    look: [0.15, 0.55],
    tear: 0.25 + 0.2 * ramp(f, 56, 100),
    sweat: 0.1,
    sparkle: 0,
    goldEyes: 0.02,
  });

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX, y: camY, scale: camS })}
      overlay={<rect x={0} y={0} width={1080} height={1920} fill="url(#liCoolWash)" opacity={0.2} />}
      screenOverlay={<rect x={0} y={1540} width={1080} height={380} fill="url(#liBottomFade)" />}
      grain={0.52}
      vignette={0.95}
      background="#060a16"
    >
      <DesertBackdrop
        frame={f}
        variant="night"
        groundY={groundY}
        horizon={780}
        showSun={false}
        moon
        motes={34}
        motesColor="#a7b4dd"
        streaks
        goldGlow={{ x: 300, y: 1306, r: 450, opacity: 0.95 }}
      />

      {/* warm column of light rising from A's deep find */}
      <g style={{ mixBlendMode: "screen" }}>
        <path d="M 232 1368 L 368 1368 L 438 450 L 152 480 Z" fill="#ffd98a" opacity={0.12 + 0.025 * Math.sin(f * 0.16)} />
        <path d="M 262 1366 L 330 1366 L 356 560 L 224 580 Z" fill="#fff0c2" opacity={0.08} />
      </g>

      {/* A's hole: deep, golden, alive */}
      <Hole x={300} y={1372} rx={94} depth={84} seed={3} glow={1} frame={f} rim="#ffd27a" />
      <GoldBloom x={300} y={1314} r={310 + 16 * Math.sin(f * 0.16)} frame={f} opacity={0.72} speed={0.24} seed={3} />
      <Sparkle x={252} y={1288} size={26 + 6 * Math.sin(f * 0.22)} opacity={0.7} color="#fff1c0" rot={f * 2.2} />
      <Sparkle x={346} y={1330} size={18 + 4 * Math.sin(f * 0.28 + 1)} opacity={0.55} color="#ffe6a4" rot={-f * 2} />

      {/* A, at peace beside his find */}
      <Stickman
        frame={f}
        x={432}
        y={groundY - 2}
        scale={0.88}
        facing={-1}
        scarf="red"
        pose={aPose}
        expression={aExpr}
        pickaxe={null}
        scarfLift={0.2}
        glow={0.55}
      />
      <FreePickaxe x={494} y={groundY - 41} angle={14} scale={0.85} opacity={0.92} />

      {/* the trail of B's abandoned shallow holes */}
      <Hole x={566} y={1368} rx={32} depth={12} mound seed={8} glow={0} rim="#5c6b94" />
      <Hole x={650} y={1370} rx={36} depth={12} mound seed={7} glow={0} rim="#5c6b94" />

      {/* B's shallow hole, dark and empty */}
      <Hole x={812} y={1392} rx={72} depth={18} mound seed={11} glow={0} rim="#66759e" />

      {/* B sits idle beside it, head hung */}
      <Stickman
        frame={f}
        x={944}
        y={1392}
        scale={1.04}
        facing={-1}
        scarf="blue"
        pose={bPose}
        expression={bExpr}
        pickaxe={null}
        scarfLift={0.12}
        glow={0.03}
      />
      <FreePickaxe x={1012} y={1350} angle={15} scale={0.9} opacity={0.9} steel="#46506a" />
      <DustPuff x={944} y={1392} t={0.3 + 0.1 * Math.sin(f * 0.05)} seed={41} scale={0.2} color="#9aa3c0" />

      <GoldMotes frame={f} count={48} x0={170} x1={430} y0={620} y1={1362} opacity={0.78} seed={33} rise={1.0} />
      <Motes frame={f} count={34} color="#a9b6df" x0={60} x1={1050} y0={160} y1={1420} speed={1.1} opacity={0.32} size={1.3} seed={57} />
    </ShotCanvas>
  );
};

/* ================================================================== */
/*  24 — Final Card                                                    */
/* ================================================================== */
export const Shot24FinalCard: React.FC = () => {
  const f = useCurrentFrame();
  const blackOut = 1 - ramp(f, 0, 14, easeOutCubic);
  const headerIn = ramp(f, 4, 18, easeOutCubic);
  const l1 = ramp(f, 12, 28, easeOutCubic);
  const l2 = ramp(f, 20, 36, easeOutCubic);
  const l3 = ramp(f, 28, 44, easeOutCubic);
  const glow = 0.1 + 0.035 * Math.sin(f * 0.09);

  const line = (text: string, baseY: number, t: number, fill: string = BONE) => (
    <g transform={`translate(0 ${lerp(24, 0, t)})`} opacity={t * 0.98}>
      <text x={540} y={baseY} textAnchor="middle" fontFamily={FONT_SERIF} fontSize={82} letterSpacing={5} fill={fill}>
        {text}
      </text>
    </g>
  );

  return (
    <ShotCanvas
      frame={f}
      overlay={<rect x={0} y={0} width={1080} height={1920} fill="#000" opacity={blackOut} />}
      grain={0.5}
      vignette={0.96}
      background="#050403"
    >
      <rect x={-40} y={-40} width={1160} height={2000} fill="#070504" />
      <ellipse cx={540} cy={1000} rx={560} ry={470} fill="url(#liGoldGlow)" opacity={glow} />
      <ellipse cx={540} cy={1010} rx={320} ry={260} fill="url(#liGoldGlow)" opacity={glow * 0.55} />

      {/* header */}
      <g opacity={headerIn}>
        <text x={540} y={792} textAnchor="middle" fontFamily={FONT_SERIF} fontSize={26} letterSpacing={11} fill="#c9a25c">
          THE LAST INCH
        </text>
        <line x1={322} y1={783} x2={442} y2={783} stroke="#b88a4e" strokeWidth={1.6} opacity={0.55} />
        <line x1={638} y1={783} x2={758} y2={783} stroke="#b88a4e" strokeWidth={1.6} opacity={0.55} />
      </g>

      {/* the line */}
      {line("YOU MAY BE", 922, l1)}
      {line("CLOSER THAN", 1026, l2)}
      {line("YOU THINK.", 1130, l3, "#ffe9c0")}

      {/* drifting gold dust */}
      <GoldMotes frame={f} count={26} x0={90} x1={990} y0={420} y1={1500} opacity={0.26 + 0.1 * ramp(f, 20, 60)} seed={71} rise={0.45} />
      <Motes frame={f} count={14} color="#ffe8bc" x0={140} x1={940} y0={380} y1={1520} speed={0.45} opacity={0.18} size={1.2} seed={73} />
    </ShotCanvas>
  );
};
