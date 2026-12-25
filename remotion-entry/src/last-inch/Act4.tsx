import React from "react";
import { useCurrentFrame } from "remotion";
import { easeInOutCubic, easeOutCubic, easeOutQuad, kf, lerp, ramp, rand, range } from "./lib";
import { FONT_SERIF } from "./theme";
import { ShotCanvas, Motes, GoldMotes, Sparkle, WindStreaks, cameraTransform } from "./Atmosphere";
import { DesertBackdrop } from "./Desert";
import { Stickman, EXPR, FreePickaxe, locomotionPose, type Expression, type Pose } from "./Stickman";
import { GoldVein, GoldPile, GoldNugget, GoldBloom } from "./Gold";
import { Hole, DustPuff } from "./Props";

const ex = (base: Expression, add: Partial<Expression> = {}): Expression => ({ ...base, ...add });

/* ================================================================== */
/*  18 — The Rush                                                      */
/* ================================================================== */
export const Shot18BRush: React.FC = () => {
  const f = useCurrentFrame();
  const D = 78;
  const groundY = 1398;
  const bxAt = (fr: number) => lerp(1120, 445, ramp(fr, 0, 72, easeOutQuad));
  const bx = bxAt(f);
  const phase = f / 13;
  const rise = ramp(f, 28, 68, easeOutCubic);
  const pose = locomotionPose(phase, { run: true, lean: 30, carryPick: true, stride: 66, lift: 60 });
  const expr: Expression = ex(EXPR.greedy, {
    brow: 0.52,
    eyeOpen: 1.36,
    mouth: 0.84,
    open: 0.5,
    look: [0.34, -0.04],
    sweat: 0.4,
    sparkle: 0.35 + 0.45 * rise,
    goldEyes: 0.35 + 0.5 * rise,
  });

  const camX = kf(f, [[0, 650], [D, 476]]);
  const camY = 1000 + 4 * Math.sin(f * 0.4);
  const camS = 1.06;

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX + 2.2 * Math.sin(f * 0.9), y: camY + 2 * Math.sin(f * 0.62), scale: camS })}
      grain={0.52}
      vignette={0.96}
      background="#070a14"
    >
      <DesertBackdrop
        frame={f}
        variant="night"
        groundY={groundY}
        horizon={860}
        showSun={false}
        moon={false}
        motes={26}
        motesColor="#9fb2e2"
        streaks={false}
        goldGlow={{ x: 150, y: 1310, r: 560, opacity: 0.95 }}
      />

      {/* light shafts escaping from A's shaft */}
      <g style={{ mixBlendMode: "screen" }}>
        <path d="M 66 1392 L 296 1400 L 430 300 L -90 340 Z" fill="#ffd98a" opacity={0.12 + 0.03 * Math.sin(f * 0.2)} />
        <path d="M 96 1390 L 186 1395 L 70 400 L -170 480 Z" fill="#ffe8b0" opacity={0.1} />
      </g>
      <Hole x={150} y={1398} rx={112} depth={90} seed={3} glow={0.95} frame={f} rim="#ffd27a" />
      <GoldPile x={146} y={1412} width={170} height={46} count={14} seed={21} glow={false} frame={f} />
      <GoldBloom x={150} y={1338} r={400 + 24 * Math.sin(f * 0.17)} frame={f} opacity={0.7} speed={0.25} seed={4} />

      {/* B's trail of abandoned shallow holes */}
      <Hole x={962} y={1406} rx={56} depth={16} mound seed={7} glow={0} rim="#62719a" />
      <Hole x={792} y={1404} rx={50} depth={16} mound seed={9} glow={0} rim="#62719a" />

      {/* dust kicked up behind B */}
      {range(4).map((k) => {
        const pf = f - k * 6.5;
        if (pf <= 0) return null;
        const px = bxAt(pf) + 46;
        return <DustPuff key={k} x={px} y={groundY - 4} t={(k * 6.5) / 26} seed={20 + k} scale={1.55 + 0.15 * k} color="#c6b9b2" />;
      })}

      {/* B sprinting toward the gold */}
      <Stickman
        frame={f}
        x={bx}
        y={groundY}
        scale={1.02}
        facing={-1}
        scarf="blue"
        pose={pose}
        expression={expr}
        pickaxe={{ angle: -58 + 6 * Math.sin(phase * Math.PI * 2 + 0.6), length: 204 }}
        scarfLift={0.95}
        glow={0.14 + 0.46 * rise}
      />

      {/* loose sand kicked out behind each stride */}
      {range(3).map((k) => {
        const pf = f - k * 6.5;
        if (pf <= 0) return null;
        const px = bxAt(pf) + 34;
        const q = (k * 6.5) / 22;
        return <ellipse key={k} cx={px + 18 * q} cy={groundY - 10 - 24 * Math.sin(q * Math.PI)} rx={4 + 3 * q} ry={2.4 + 2 * q} fill="#a39ab0" opacity={(1 - q) * 0.6} />;
      })}

      {/* gold dust rolling out of the shaft */}
      <GoldMotes frame={f} count={58} x0={20} x1={430} y0={720} y1={1394} opacity={0.8} seed={11} rise={1.15} />
      <Sparkle x={150} y={1290} size={30 + 7 * Math.sin(f * 0.25)} opacity={0.65} color="#fff1c0" rot={f * 2.5} />
      <Sparkle x={248} y={1360} size={18 + 4 * Math.sin(f * 0.3 + 1)} opacity={0.5} color="#ffe6a4" rot={-f * 2} />
      <Motes frame={f} count={30} color="#aebbe4" x0={120} x1={1020} y0={200} y1={1400} speed={1.2} opacity={0.32} size={1.3} seed={29} />
      <WindStreaks frame={f} count={5} y0={980} y1={1370} opacity={0.24} speed={8.5} seed={13} />
    </ShotCanvas>
  );
};

/* ================================================================== */
/*  19 — He Sees It                                                    */
/* ================================================================== */
export const Shot19BSeesGold: React.FC = () => {
  const f = useCurrentFrame();
  const D = 54;
  const groundY = 1512;
  const bx = 742;
  const s = 1.48;
  const pant = 0.5 + 0.5 * Math.sin(f * 0.62);
  const rise = ramp(f, 0, 26, easeOutCubic);
  const pose: Pose = {
    hipDrop: 24 + 3 * pant - 4 * rise,
    lean: 25 - 6 * rise,
    headTilt: 5 + 3 * rise,
    footNear: [40, 0],
    footFar: [-36, 2],
    handNear: [26, 60],
    handFar: [56, 100],
    armBendNear: 1,
    armBendFar: 1,
    scarfLift: 0.22 + 0.05 * Math.sin(f * 0.2),
  };
  const expr: Expression = ex(EXPR.greedy, {
    brow: kf(f, [[0, 0.34], [14, 0.5], [D, 0.28]]),
    eyeOpen: kf(f, [[0, 1.2], [14, 1.38], [D, 1.44]]),
    mouth: kf(f, [[0, 0.5], [18, 0.8], [D, 0.66]]),
    open: kf(f, [[0, 0.34], [18, 0.58], [D, 0.5]]),
    look: [0.38, 0.2],
    sweat: 0.55,
    sparkle: ramp(f, 8, 30) * 0.95,
    goldEyes: 0.25 + 0.7 * ramp(f, 6, 28),
  });

  const camX = kf(f, [[0, 560], [D, 512]]);
  const camY = kf(f, [[0, 1128], [D, 1098]]);
  const camS = kf(f, [[0, 1.0], [D, 1.07]]);

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX, y: camY, scale: camS })}
      grain={0.52}
      vignette={0.96}
      background="#070a14"
    >
      <DesertBackdrop
        frame={f}
        variant="night"
        groundY={groundY}
        horizon={800}
        showSun={false}
        moon
        motes={28}
        motesColor="#a7b4dd"
        streaks={false}
        embers
        goldGlow={{ x: 180, y: 1400, r: 580, opacity: 1 }}
      />

      {/* light column pouring out of A's shaft */}
      <g style={{ mixBlendMode: "screen" }}>
        <path d="M 118 1508 L 22 260 L 340 260 L 252 1512 Z" fill="#ffd98a" opacity={0.12 + 0.025 * Math.sin(f * 0.2)} />
        <path d="M 190 1516 L 1080 470 L 1080 840 Z" fill="#ffdd98" opacity={0.08 + 0.04 * rise} />
        <path d="M 160 1510 L 1080 960 L 1080 1210 Z" fill="#ffd280" opacity={0.06 + 0.03 * rise} />
      </g>

      {/* A's deep shaft, rim and the gold visible inside it */}
      <Hole x={178} y={1522} rx={176} depth={120} seed={5} glow={1} frame={f} rim="#ffd27a" />
      <GoldPile x={176} y={1560} width={252} height={58} count={20} seed={31} glow={false} frame={f} />
      <GoldNugget x={322} y={1516} size={24} rot={18} seed={41} />
      <GoldNugget x={86} y={1532} size={20} rot={-24} seed={42} variant={1} />
      <GoldNugget x={252} y={1552} size={18} rot={40} seed={43} />
      <GoldBloom x={180} y={1456} r={420 + 18 * Math.sin(f * 0.2)} frame={f} opacity={0.85} speed={0.25} seed={5} />
      <Sparkle x={132} y={1444} size={34 + 8 * Math.sin(f * 0.25)} opacity={0.75} color="#fff2c4" rot={f * 2.6} />
      <Sparkle x={268} y={1500} size={22 + 5 * Math.sin(f * 0.3 + 1)} opacity={0.6} color="#ffe5a0" rot={-f * 2.2} />

      {/* B arrives breathless at the rim */}
      <Stickman
        frame={f}
        x={bx}
        y={groundY}
        scale={s}
        facing={-1}
        scarf="blue"
        pose={pose}
        expression={expr}
        pickaxe={{ angle: 150, length: 204 }}
        scarfLift={pose.scarfLift}
        glow={0.2 + 0.55 * rise}
      />

      <GoldMotes frame={f} count={72} x0={20} x1={470} y0={980} y1={1520} opacity={0.82} seed={17} rise={0.95} />
      <Sparkle x={bx - 150} y={1090} size={20 + 5 * Math.sin(f * 0.3 + 2)} opacity={0.5 * rise} color="#fff0bc" rot={f * 2} />
      <Motes frame={f} count={26} color="#a9b6df" x0={300} x1={1060} y0={220} y1={1460} speed={1.1} opacity={0.3} size={1.3} seed={37} />
    </ShotCanvas>
  );
};

/* ================================================================== */
/*  20 — The Other Hole                                                */
/* ================================================================== */
export const Shot20BLooksBack: React.FC = () => {
  const f = useCurrentFrame();
  const D = 48;
  const groundY = 1512;
  const bx = 520;
  const s = 1.72;
  const turn = ramp(f, 10, 26, easeInOutCubic);
  const pant = 0.5 + 0.5 * Math.sin(f * 0.55);
  const pose: Pose = {
    hipDrop: 18 + 2 * pant,
    lean: lerp(20, 9, turn),
    headTilt: lerp(2, -4, turn),
    footNear: [34, 0],
    footFar: [-30, 0],
    handNear: [26, 60],
    handFar: [52, 96],
    armBendNear: 1,
    armBendFar: 1,
    scarfLift: 0.2 + 0.04 * Math.sin(f * 0.2),
  };
  const expr: Expression = ex(EXPR.excited, {
    brow: kf(f, [[0, 0.36], [12, 0.42], [24, -0.05], [D, -0.2]]),
    eyeOpen: kf(f, [[0, 1.36], [12, 1.34], [24, 1.08], [D, 1.02]]),
    mouth: kf(f, [[0, 0.6], [10, 0.45], [24, 0.06], [D, -0.05]]),
    open: kf(f, [[0, 0.42], [12, 0.3], [24, 0.12], [D, 0.06]]),
    look: [kf(f, [[0, 0.42], [11, 0.42], [25, -0.42], [D, -0.44]]), kf(f, [[0, 0.16], [24, 0.3], [D, 0.34]])],
    sparkle: 0.85 * (1 - turn),
    goldEyes: 0.06 + 0.84 * (1 - turn),
    sweat: 0.45,
  });

  const camX = kf(f, [[0, 488], [10, 492], [28, 620], [D, 642]]);
  const camY = kf(f, [[0, 1000], [D, 1054]]);
  const camS = kf(f, [[0, 1.28], [10, 1.3], [30, 1.1], [D, 1.07]]);

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX, y: camY, scale: camS })}
      overlay={<rect x={0} y={0} width={1080} height={1920} fill="url(#liCoolWash)" opacity={0.28 + 0.5 * turn} />}
      grain={0.52}
      vignette={0.96}
      background="#070a14"
    >
      <DesertBackdrop
        frame={f}
        variant="night"
        groundY={groundY}
        horizon={800}
        showSun={false}
        moon
        motes={24}
        motesColor="#a7b4dd"
        streaks={false}
        goldGlow={{ x: 16, y: 1420, r: 520, opacity: 0.95 * (1 - 0.22 * turn) }}
      />

      {/* gold rays spilling in from A's shaft off the left edge */}
      <g style={{ mixBlendMode: "screen" }}>
        <path d="M -30 1500 L 320 320 L 470 350 L 150 1506 Z" fill="#ffd98a" opacity={0.13 * (1 - 0.6 * turn)} />
        <path d="M -30 1512 L 600 760 L 600 1010 Z" fill="#ffdd98" opacity={0.09 * (1 - 0.55 * turn)} />
      </g>
      <Hole x={8} y={1512} rx={152} depth={90} seed={5} glow={1} frame={f} rim="#ffd27a" />
      <GoldBloom x={16} y={1432} r={470 + 16 * Math.sin(f * 0.2)} frame={f} opacity={0.8 * (1 - 0.2 * turn)} speed={0.25} seed={5} />

      {/* B's own shallow, empty hole on the right */}
      <Hole x={886} y={1520} rx={64} depth={18} mound seed={11} glow={0} rim="#66759e" />
      <ellipse cx={948} cy={1536} rx={22} ry={11} fill="#2a2a3c" stroke="#101018" strokeWidth={3} />
      <ellipse cx={938} cy={1531} rx={9} ry={4} fill="#5c627a" opacity={0.5} />

      {/* B glances from the gold to his own shallow scrape */}
      <Stickman
        frame={f}
        x={bx}
        y={groundY}
        scale={s}
        facing={-1}
        scarf="blue"
        pose={pose}
        expression={expr}
        pickaxe={{ angle: 150, length: 204 }}
        scarfLift={pose.scarfLift}
        glow={0.18 + 0.6 * (1 - turn)}
      />

      <GoldMotes frame={f} count={44} x0={-20} x1={310} y0={940} y1={1510} opacity={0.75 * (1 - 0.45 * turn)} seed={19} rise={0.85} />
      <Sparkle x={130} y={1390} size={26 + 6 * Math.sin(f * 0.25)} opacity={0.65 * (1 - 0.5 * turn)} color="#fff1c0" rot={f * 2.4} />
      <Motes frame={f} count={28} color="#a9b6df" x0={200} x1={1060} y0={200} y1={1440} speed={1.1} opacity={0.32} size={1.3} seed={43} />
      <WindStreaks frame={f} count={4} y0={1000} y1={1460} opacity={0.18} speed={5.5} seed={21} />
    </ShotCanvas>
  );
};

/* ================================================================== */
/*  21 — The Last Inch (cutaway)                                       */
/* ================================================================== */
export const Shot21Cutaway: React.FC = () => {
  const f = useCurrentFrame();
  const pull = ramp(f, 4, 94, easeInOutCubic);
  const camX = lerp(772, 540, pull);
  const camY = lerp(560, 960, pull);
  const camS = lerp(1.58, 1.0, pull);
  const pulse = 0.78 + 0.22 * Math.sin(f * 0.24);

  const surfaceY = 330;
  const tip: [number, number] = [742, 384];
  const notch = "M 788 316 L 874 316 L 874 360 Q 872 392 848 398 L 812 398 Q 790 392 788 360 Z";
  const cavern = "M 26 1108 C 116 1004, 420 980, 560 1080 C 642 1162, 640 1342, 558 1452 C 468 1572, 216 1590, 108 1500 C -2 1400, -44 1202, 26 1108 Z";

  const bPose: Pose = {
    hipDrop: 10,
    lean: 12,
    headTilt: 8,
    footNear: [20, 0],
    footFar: [-22, 0],
    handNear: [28, 88],
    handFar: [-10, 86],
    armBendNear: 1,
    armBendFar: 1,
    scarfLift: 0.18,
  };
  const bExpr: Expression = ex(EXPR.curious, {
    brow: 0.04,
    eyeOpen: 1.16,
    mouth: 0.12,
    open: 0.08,
    look: [0.3, 0.5],
    goldEyes: 0.25,
    sweat: 0.15,
  });

  const aPose: Pose = {
    hipDrop: 8,
    lean: 4,
    headTilt: -2,
    footNear: [22, 0],
    footFar: [-24, 0],
    handNear: [26, 96],
    handFar: [-18, 94],
    scarfLift: 0.2,
  };
  const aExpr: Expression = ex(EXPR.content, { look: [0.25, 0.2], sparkle: 0.55, goldEyes: 0.5 });

  const labelIn = ramp(f, 34, 62, easeOutCubic);

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX, y: camY, scale: camS })}
      grain={0.5}
      vignette={0.94}
      background="#070506"
    >
      {/* night sky above the ground line */}
      <rect x={-200} y={-200} width={1500} height={560} fill="#080d20" />
      <rect x={-200} y={-200} width={1500} height={560} fill="url(#liSkyNight)" opacity={0.9} />
      {range(48).map((i) => {
        const sx = -60 + rand(i * 5.3 + 1) * 1200;
        const sy = 12 + Math.pow(rand(i * 7.1 + 2), 1.2) * 298;
        return <circle key={i} cx={sx} cy={sy} r={0.9 + Math.pow(rand(i * 3.3 + 3), 2) * 2.2} fill="#eef0ff" opacity={0.3 + 0.5 * Math.abs(Math.sin(f * 0.03 + i * 2.1))} />;
      })}
      <circle cx={940} cy={112} r={42} fill="url(#liMoonGlow)" opacity={0.8} />
      <circle cx={940} cy={112} r={13} fill="#e8e4d5" />

      {/* earth cutaway block */}
      <path d={`M -100 2120 L -100 ${surfaceY} L 1180 ${surfaceY} L 1180 2120 Z`} fill="#2a1811" />
      <path d={`M -100 ${surfaceY} L 1180 ${surfaceY} L 1180 ${surfaceY + 42} Q 900 ${surfaceY + 36} 600 ${surfaceY + 44} T -100 ${surfaceY + 38} Z`} fill="#3d2719" opacity={0.95} />

      {/* strata lines */}
      {[470, 560, 700, 840, 1120, 1290, 1650, 1850].map((y, i) => (
        <path
          key={i}
          d={`M -60 ${y} Q 180 ${y - 40} 420 ${y + 20} T 900 ${y - 10} T 1160 ${y + 15}`}
          fill="none"
          stroke={i % 2 === 0 ? "#5d3d27" : "#150d0a"}
          strokeWidth={i % 2 === 0 ? 12 : 22}
          strokeLinecap="round"
          opacity={i % 2 === 0 ? 0.3 : 0.42}
        />
      ))}
      {/* buried stones */}
      {range(24).map((i) => {
        const s = 71 + i * 4.9;
        const px = 20 + rand(s) * 1040;
        const py = 430 + rand(s + 1) * 1460;
        if (py < 920 && px > 120 && px < 330) return null;
        if (py > 1020 && py < 1600 && px > 10 && px < 600) return null;
        if (px > 680 && px < 820 && py > 380 && py < 1400) return null;
        const rr = 8 + rand(s + 2) * 18;
        return <ellipse key={i} cx={px} cy={py} rx={rr * 1.4} ry={rr * 0.8} fill={i % 2 === 0 ? "#3b2418" : "#1a100c"} opacity={0.6} transform={`rotate(${(rand(s + 3) - 0.5) * 50} ${px} ${py})`} />;
      })}

      {/* surface detail */}
      <path d={`M 72 ${surfaceY + 2} Q 96 ${surfaceY - 16} 122 ${surfaceY + 1} Z`} fill="#3a2519" />
      <path d={`M 296 ${surfaceY + 1} Q 322 ${surfaceY - 15} 348 ${surfaceY + 2} Z`} fill="#3a2519" />
      <path d="M 738 332 Q 760 308 790 328 Z" fill="#3a2519" stroke="#1a100c" strokeWidth={3} />
      <path d={`M -60 ${surfaceY} L 786 ${surfaceY}`} fill="none" stroke="#7a5a3c" strokeWidth={4} opacity={0.55} />
      <path d={`M 876 ${surfaceY} L 1140 ${surfaceY}`} fill="none" stroke="#7a5a3c" strokeWidth={4} opacity={0.55} />

      {/* B's shallow notch, cut in cross-section */}
      <path d={notch} fill="#07070d" />
      <path d="M 788 342 Q 792 390 812 398" fill="none" stroke="#9aa6cc" strokeWidth={3.5} strokeLinecap="round" opacity={0.5} />
      <path d="M 874 342 Q 870 390 848 398" fill="none" stroke="#9aa6cc" strokeWidth={3.5} strokeLinecap="round" opacity={0.35} />
      <path d="M 800 388 Q 830 394 860 388" fill="none" stroke="#363c58" strokeWidth={4} opacity={0.5} />

      {/* A's shaft from the surface down into the cavern */}
      <path d="M 202 330 L 274 330 L 314 1096 L 148 1096 Z" fill="#0e0807" />
      <path d="M 202 330 L 274 330 L 314 1096 L 148 1096 Z" fill="url(#liShaftDark)" opacity={0.85} />
      <path d="M 212 360 L 264 360 L 284 1030 L 184 1030 Z" fill="#ffd88c" opacity={0.13} filter="url(#liBlur8)" />
      {/* light beam climbing out of the shaft into the sky */}
      <g style={{ mixBlendMode: "screen" }}>
        <path d="M 202 332 L 274 332 L 356 -30 L 116 -30 Z" fill="#ffd98a" opacity={0.17 + 0.02 * Math.sin(f * 0.2)} />
        <path d="M 216 332 L 258 332 L 296 20 L 186 20 Z" fill="#fff0c2" opacity={0.1} />
      </g>
      <ellipse cx={238} cy={332} rx={40} ry={10} fill="#070506" />

      {/* cavern */}
      <path d={cavern} fill="#120a07" />
      <path d={cavern} fill="url(#liCavernGlow)" opacity={0.42} />
      <path d="M 20 1480 Q 180 1436 320 1450 T 612 1472 L 612 1660 L 20 1660 Z" fill="#1b0f0a" />
      <GoldBloom x={310} y={1340} r={380} frame={f} opacity={0.7} speed={0.25} seed={7} />
      <GoldVein points={[[96, 1190], [150, 1106], [214, 1168], [232, 1290]]} width={16} glow={0.85} frame={f} chunks={5} seed={31} />
      <GoldVein points={[[452, 1112], [512, 1160], [548, 1250], [556, 1330]]} width={13} glow={0.75} frame={f + 6} chunks={4} seed={33} />
      <GoldPile x={300} y={1458} width={470} height={250} count={46} seed={7} frame={f} />
      <GoldPile x={128} y={1486} width={250} height={160} count={20} seed={11} frame={f + 4} />
      <GoldPile x={512} y={1480} width={190} height={128} count={16} seed={13} frame={f + 9} />
      <Sparkle x={300} y={1228} size={30 + 7 * Math.sin(f * 0.25)} opacity={0.7} color="#fff2c4" rot={f * 2.4} />
      <Sparkle x={182} y={1360} size={20 + 5 * Math.sin(f * 0.3 + 1)} opacity={0.55} color="#ffe6a4" rot={-f * 2} />
      <Sparkle x={432} y={1332} size={22 + 5 * Math.sin(f * 0.28 + 2)} opacity={0.6} color="#fff0bc" rot={f * 1.8} />

      {/* A resting by his hoard */}
      <Stickman
        frame={f}
        x={574}
        y={1478}
        scale={0.42}
        facing={-1}
        scarf="red"
        pose={aPose}
        expression={aExpr}
        pickaxe={null}
        scarfLift={0.22}
        glow={0.55}
      />
      <FreePickaxe x={604} y={1440} angle={14} scale={0.82} opacity={0.95} />

      {/* the gold vein running from A's cavern toward B's hole — and stopping short */}
      <GoldVein
        points={[[480, 1330], [590, 1270], [660, 1160], [676, 1020], [726, 900], [700, 780], [760, 660], [744, 540], [776, 452], [742, 384]]}
        width={22}
        glow={1}
        frame={f}
        chunks={14}
        seed={41}
      />
      <GoldVein points={[[676, 1020], [640, 940], [660, 860]]} width={9} glow={0.55} frame={f + 4} chunks={3} seed={43} />
      <GoldNugget x={tip[0]} y={tip[1]} size={26} rot={22} seed={77} />
      <GoldBloom x={tip[0]} y={tip[1]} r={150} frame={f} opacity={0.6 * pulse} speed={0.3} seed={9} />
      <Sparkle x={tip[0]} y={tip[1] - 4} size={22 + 5 * Math.sin(f * 0.3)} opacity={0.8 * pulse} color="#fff4cc" rot={f * 2.6} />

      {/* the gap bracketed: one thin inch */}
      <g opacity={labelIn}>
        <line x1={750} y1={336} x2={750} y2={362} stroke="#ffe8b6" strokeWidth={2.4} strokeLinecap="round" />
        <line x1={786} y1={336} x2={786} y2={370} stroke="#ffe8b6" strokeWidth={2.4} strokeLinecap="round" />
        <line x1={750} y1={348} x2={786} y2={348} stroke="#ffe8b6" strokeWidth={2.4} strokeLinecap="round" />
        <path d="M 806 498 Q 794 438 790 378" fill="none" stroke="#ffe7b2" strokeWidth={2.2} strokeLinecap="round" opacity={0.55} />
        <text x={1052} y={524} textAnchor="end" fontFamily={FONT_SERIF} fontSize={27} letterSpacing={5} fill="#ffe8b6" opacity={0.94}>
          THE LAST INCH
        </text>
        <line x1={806} y1={542} x2={1052} y2={542} stroke="#c99a58" strokeWidth={1.6} opacity={0.5} />
      </g>

      {/* B at the surface beside his hole */}
      <Stickman
        frame={f}
        x={930}
        y={331}
        scale={0.42}
        facing={-1}
        scarf="blue"
        pose={bPose}
        expression={bExpr}
        pickaxe={null}
        scarfLift={0.18}
        glow={0.15}
      />

      {/* gold motes climbing the shaft and drifting over the surface */}
      <GoldMotes frame={f} count={30} x0={168} x1={312} y0={40} y1={320} opacity={0.8} seed={23} rise={0.8} />
      <GoldMotes frame={f} count={34} x0={80} x1={560} y0={1120} y1={1470} opacity={0.7} seed={27} rise={0.45} />
      <Motes frame={f} count={22} color="#9fb0dd" x0={-20} x1={1080} y0={20} y1={300} speed={0.6} opacity={0.26} size={1.2} seed={53} />

      {/* cool wash over B's side, warm over A's */}
      <rect x={-200} y={-200} width={900} height={2400} fill="url(#liWarmWash)" opacity={0.24} style={{ mixBlendMode: "screen" }} />
    </ShotCanvas>
  );
};
