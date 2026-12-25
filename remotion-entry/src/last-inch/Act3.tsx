import React from "react";
import { useCurrentFrame } from "remotion";
import { clamp, easeOutCubic, impactShake, kf, lerp, ramp, rand, range } from "./lib";
import { ShotCanvas, Motes, GoldMotes, Sparkle, cameraTransform, ImpactBurst } from "./Atmosphere";
import { Stickman, EXPR, digPose, digPickAngle, solvePose, type Expression, type Pose } from "./Stickman";
import { GoldVein, GoldPile, GoldNugget, GoldBloom, GoldGlowPool, RockChunk } from "./Gold";
import { DustPuff } from "./Props";

const ex = (base: Expression, add: Partial<Expression> = {}): Expression => ({ ...base, ...add });
const easeInQuad = (t: number) => t * t;
const easeOutCubicV = (t: number) => easeOutCubic(clamp(t));

/** Approximate world-space centre of a character's head, for light washes. */
const facePoint = (x: number, y: number, s: number, facing: 1 | -1, pose?: Pose): [number, number] => {
  const sp = solvePose(pose);
  return [x + facing * s * sp.head[0], y + s * sp.head[1]];
};

/** Dark warm underground background used by the close gold shots. */
const CaveBg: React.FC<{ floorY: number; seed?: number; bandTop?: number }> = ({ floorY, seed = 1, bandTop = 300 }) => (
  <g>
    <rect x={-300} y={-300} width={1680} height={2520} fill="url(#liEarth)" />
    <g fill="none" strokeLinecap="round">
      <path d={`M -200 ${bandTop + 120} Q 180 ${bandTop + 70} 480 ${bandTop + 130} T 1280 ${bandTop + 100}`} stroke="#5c3825" strokeWidth={38} opacity={0.32} />
      <path d={`M -200 ${bandTop + 360} Q 220 ${bandTop + 410} 520 ${bandTop + 350} T 1280 ${bandTop + 380}`} stroke="#23130e" strokeWidth={46} opacity={0.5} />
      <path d={`M -200 ${bandTop + 620} Q 240 ${bandTop + 580} 540 ${bandTop + 640} T 1280 ${bandTop + 600}`} stroke="#4f3020" strokeWidth={30} opacity={0.34} />
      <path d={`M -200 ${bandTop + 860} Q 200 ${bandTop + 900} 520 ${bandTop + 850} T 1280 ${bandTop + 880}`} stroke="#1e110d" strokeWidth={50} opacity={0.5} />
    </g>
    {range(16).map((i) => {
      const s = seed * 4.3 + i * 6.1;
      const px = -120 + rand(s) * 1320;
      const py = 120 + rand(s + 1) * (floorY - 220);
      const rr = 12 + rand(s + 2) * 22;
      if (Math.abs(px - 560) < 360 && py > floorY - 420) return null;
      return <ellipse key={i} cx={px} cy={py} rx={rr * 1.5} ry={rr} fill="#2c1a13" stroke="#160d0a" strokeWidth={3} opacity={0.6} transform={`rotate(${(rand(s + 3) - 0.5) * 40} ${px} ${py})`} />;
    })}
    <path d={`M -300 ${floorY} Q 180 ${floorY - 16} 540 ${floorY - 6} T 1300 ${floorY - 10} L 1300 2100 L -300 2100 Z`} fill="#23140f" />
    <path d={`M -300 ${floorY + 34} Q 200 ${floorY + 16} 560 ${floorY + 28} T 1300 ${floorY + 22}`} fill="none" stroke="#4a2d1e" strokeWidth={9} opacity={0.55} />
    <path d={`M -300 ${floorY + 2} Q 180 ${floorY - 14} 540 ${floorY - 4} T 1300 ${floorY - 8}`} fill="none" stroke="#7d5234" strokeWidth={5} opacity={0.5} />
  </g>
);

/* ================================================================== */
/*  12 — Clang                                                         */
/* ================================================================== */
export const Shot12Clang: React.FC = () => {
  const f = useCurrentFrame();
  const hit = 10;
  const C: [number, number] = [648, 1122];

  // big macro pick incoming from the upper-left
  const t = clamp(f / hit);
  const swing = f <= hit ? 1 - easeInQuad(t) : 0;
  const after = Math.max(0, f - hit);
  const rebound = Math.min(1, after / 5);
  const tremble = after > 0 ? Math.sin(after * 2.5) * 6 * Math.max(0, 1 - after / 8) : 0;
  const dx = -330 * swing + 44 * rebound + tremble;
  const dy = -235 * swing + 54 * rebound + tremble * 0.4;
  const rot = -21 * swing + 3.4 * rebound;
  const flash = after >= 0 && f >= hit ? Math.max(0, 1 - after / 4) : 0;
  const glowIn = ramp(f, 0, hit);
  const glowOut = ramp(f, hit, 26);
  const shake = impactShake(f, hit, 6.0, 0.26, 8);
  const camS = kf(f, [[0, 1.01], [D_12, 1.075]]);
  const camX = kf(f, [[0, 640], [D_12, 652]]);
  const camY = kf(f, [[0, 1100], [D_12, 1112]]);

  const blade = (opacity: number, gx = 0, gy = 0, gr = 0) => (
    <g transform={`translate(${C[0] + dx + gx} ${C[1] + dy + gy}) rotate(${rot + gr})`} opacity={opacity}>
      {/* handle running out of frame bottom-left */}
      <line x1={-436} y1={-222} x2={-820} y2={620} stroke="#0a0605" strokeWidth={82} strokeLinecap="round" opacity={0.5} />
      <line x1={-430} y1={-224} x2={-812} y2={612} stroke="#5a341d" strokeWidth={66} strokeLinecap="round" />
      <line x1={-456} y1={-216} x2={-836} y2={608} stroke="#b87c4c" strokeWidth={15} strokeLinecap="round" opacity={0.85} />
      {[0, 1, 2, 3, 4].map((i) => (
        <line key={i} x1={-486 - i * 46} y1={-190 + i * 110} x2={-444 - i * 46} y2={-214 + i * 110} stroke="#2c180d" strokeWidth={11} strokeLinecap="round" opacity={0.7} />
      ))}
      <line x1={-480} y1={-200} x2={-760} y2={480} stroke="#e1b27f" strokeWidth={4} strokeLinecap="round" opacity={0.35} />
      {/* blade shadow */}
      <path d="M 6 8 C -66 -112, -250 -228, -486 -262 L -522 -220 C -306 -182, -140 -86, -48 34 Z" fill="#000" opacity={0.35} />
      {/* crescent steel blade, tip near (0,0) */}
      <path d="M 0 0 C -72 -114, -252 -222, -482 -254 L -514 -214 C -300 -178, -142 -84, -52 30 Z" fill="url(#liPickSteel)" stroke="#07080b" strokeWidth={15} strokeLinejoin="round" />
      {/* bright edge */}
      <path d="M -8 -6 C -86 -112, -262 -212, -482 -242" fill="none" stroke="#e9eef4" strokeWidth={10} strokeLinecap="round" opacity={0.85} />
      <path d="M -40 -46 C -130 -132, -280 -202, -458 -224" fill="none" stroke="#ffffff" strokeWidth={4} strokeLinecap="round" opacity={0.55} />
      <path d="M -70 -28 C -160 -102, -300 -164, -452 -192" fill="none" stroke="#2b323c" strokeWidth={12} strokeLinecap="round" opacity={0.45} />
      {/* collar where the handle meets the head */}
      <g transform="translate(-432 -218) rotate(52)">
        <rect x={-34} y={-26} width={68} height={52} rx={12} fill="#3a424e" stroke="#07080b" strokeWidth={9} />
        <rect x={-26} y={-20} width={52} height={12} rx={5} fill="#aab4c0" opacity={0.6} />
      </g>
    </g>
  );

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX + shake.x, y: camY + shake.y, scale: camS, rot: shake.rot * 0.2 })}
      grain={0.5}
      vignette={0.96}
      background="#0c0706"
    >
      {/* rock wall facets */}
      <rect x={-100} y={-100} width={1280} height={2120} fill="#140c09" />
      <path d="M -100 -100 L 1180 -100 L 1180 320 L 960 260 L 820 420 L 620 300 L 430 440 L 240 330 L -100 430 Z" fill="#1f120d" />
      <path d="M -100 1880 L 1180 1720 L 1180 2020 L -100 2020 Z" fill="#1a0f0b" />
      <path d="M -100 1900 L 420 1540 L 560 1660 L 900 1600 L 1180 1680 L 1180 2020 L -100 2020 Z" fill="#21130d" stroke="#0b0706" strokeWidth={8} />
      {/* the ore face */}
      <path d="M 360 1640 L 430 1250 L 580 1040 L 780 960 L 980 1040 L 1120 1280 L 1100 1580 L 900 1720 L 560 1750 Z" fill="#3c271c" stroke="#0a0605" strokeWidth={11} strokeLinejoin="round" />
      <path d="M 430 1250 L 580 1040 L 780 960 L 760 1150 L 560 1300 Z" fill="#57392a" opacity={0.6} />
      <path d="M 780 960 L 980 1040 L 1120 1280 L 1010 1260 L 860 1130 Z" fill="#2a1a13" opacity={0.7} />
      <path d="M 430 1250 L 560 1300 L 540 1580 L 360 1640 Z" fill="#4a3023" opacity={0.55} />
      <path d="M 980 1040 L 1060 1090 L 1090 1420 L 1000 1500 L 1100 1580 L 1120 1280 Z" fill="#2e1d15" opacity={0.5} />
      <path d="M 540 1300 L 760 1150 L 900 1280 L 820 1480 L 560 1520 Z" fill="#473024" opacity={0.45} />

      {/* gold veins laced through the rock */}
      <GoldVein points={[[160, 1500], [300, 1360], [460, 1300], [570, 1180], [648, 1122], [760, 1030], [860, 900], [980, 840], [1100, 700]]} width={26} glow={0.75 + 0.35 * glowOut} frame={f} chunks={11} seed={3} />
      <GoldVein points={[[570, 1180], [470, 1020], [390, 900], [320, 760]]} width={14} glow={0.7} frame={f + 9} chunks={5} seed={5} />
      <GoldVein points={[[760, 1030], [900, 1100], [1040, 1120], [1160, 1180]]} width={13} glow={0.65} frame={f + 17} chunks={5} seed={7} />
      <GoldVein points={[[460, 1300], [520, 1430], [480, 1560], [560, 1680]]} width={11} glow={0.55} frame={f + 4} chunks={4} seed={9} />
      <GoldNugget x={520} y={1400} size={56} rot={-14} seed={11} />
      <GoldNugget x={810} y={950} size={42} rot={18} seed={12} variant={1} />
      <GoldNugget x={880} y={1180} size={66} rot={-28} seed={13} />
      <GoldNugget x={720} y={1260} size={34} rot={38} seed={14} variant={1} />
      <GoldNugget x={970} y={1040} size={38} rot={-6} seed={15} />

      {/* glow around the point of contact */}
      <GoldBloom x={C[0]} y={C[1]} r={300 + 150 * glowOut} frame={f} opacity={0.5 + 0.3 * glowOut} speed={0.22} seed={2} />
      <GoldGlowPool x={C[0]} y={C[1] + 40} rx={250} ry={150} frame={f} opacity={0.5 + 0.4 * glowOut} seed={4} />

      {/* dark cracks radiating from the strike point */}
      <g fill="none" stroke="#0b0706" strokeLinecap="round" opacity={0.85}>
        <path d="M 648 1122 L 600 1220 L 620 1330 L 560 1440" strokeWidth={8} />
        <path d="M 648 1122 L 760 1170 L 830 1290 L 920 1340" strokeWidth={7} />
        <path d="M 648 1122 L 700 1040 L 690 960" strokeWidth={6} />
        <path d="M 600 1220 L 510 1240 M 830 1290 L 890 1250" strokeWidth={5} />
      </g>
      {/* gold light bleeding out of the cracks after impact */}
      {f >= hit && (
        <g style={{ mixBlendMode: "screen" }}>
          <path d="M 648 1122 L 600 1220 L 620 1330 L 560 1440" fill="none" stroke="#ffe08c" strokeWidth={10} strokeLinecap="round" opacity={0.9 * glowOut} filter="url(#liBlur2)" />
          <path d="M 648 1122 L 760 1170 L 830 1290 L 920 1340" fill="none" stroke="#ffe08c" strokeWidth={9} strokeLinecap="round" opacity={0.85 * glowOut} filter="url(#liBlur2)" />
          <path d="M 648 1122 L 700 1040 L 690 960" fill="none" stroke="#fff1b8" strokeWidth={7} strokeLinecap="round" opacity={0.8 * glowOut} filter="url(#liBlur2)" />
        </g>
      )}

      {/* shock rings expanding from contact */}
      {[0, 3, 6].map((delay, i) => {
        const q = (f - hit - delay) / 18;
        if (q < 0 || q > 1) return null;
        const rr = 46 + 640 * easeOutCubicV(q);
        return (
          <g key={i}>
            <ellipse cx={C[0]} cy={C[1]} rx={rr} ry={rr * 0.86} fill="none" stroke="#fff2c8" strokeWidth={(9 - i * 2) * (1 - q) + 1.5} opacity={(1 - q) * (0.8 - i * 0.2)} />
            <ellipse cx={C[0]} cy={C[1]} rx={rr * 0.82} ry={rr * 0.7} fill="none" stroke="#ffc24d" strokeWidth={(5 - i) * (1 - q) + 1} opacity={(1 - q) * 0.5} filter="url(#liBlur2)" />
          </g>
        );
      })}

      {/* motion trails behind the pick before contact */}
      {f <= hit && swing > 0.02 && blade(0.14 * (1 - swing), -70 * swing, -48 * swing, -4 * swing)}
      {f <= hit && swing > 0.02 && blade(0.24 * (1 - swing), -34 * swing, -24 * swing, -2 * swing)}
      {blade(1)}

      {/* impact bursts and hot flecks */}
      <ImpactBurst frame={f} at={hit} x={C[0]} y={C[1]} seed={12} power={2.1} color="#ffe6a6" ringColor="#fff6da" ring={0} count={38} gravity={0.2} />
      {f >= hit &&
        range(16).map((i) => {
          const q = clamp((f - hit) / 20);
          const ang = -1.9 + rand(77 + i * 3.3) * 3.9;
          const sp = 150 + rand(31 + i * 2.1) * 300;
          const px = C[0] + Math.cos(ang) * sp * easeOutCubicV(q);
          const py = C[1] + Math.sin(ang) * sp * easeOutCubicV(q) + 130 * q * q;
          const sz = 4 + rand(i * 5.7) * 10;
          return (
            <path key={i} d={`M ${px} ${py - sz} L ${px + sz * 0.6} ${py} L ${px} ${py + sz} L ${px - sz * 0.6} ${py} Z`} fill={i % 3 === 0 ? "#fff4c8" : "#ffc24a"} opacity={(1 - q) * 0.95} transform={`rotate(${ang * 57 + f * 6} ${px} ${py})`} />
          );
        })}
      {f >= hit && f < hit + 16 && (
        <>
          <Sparkle x={C[0] - 20} y={C[1] - 16} size={120 * (1 - (f - hit) / 18)} opacity={clamp(1 - (f - hit) / 14)} color="#fff8dc" rot={f * 5} />
          <Sparkle x={C[0] + 70} y={C[1] - 86} size={44 * (1 - (f - hit) / 22)} opacity={clamp(0.8 - (f - hit) / 18)} color="#ffe6a0" rot={-f * 4} />
        </>
      )}
      <GoldMotes frame={f} count={36} x0={360} x1={1020} y0={940} y1={1400} opacity={0.5 + 0.3 * glowIn} seed={9} rise={0.8} />

      {/* speed lines converging on the strike */}
      {f < hit + 2 &&
        range(14).map((i) => {
          const a = (i / 14) * Math.PI * 2 + 0.3;
          const r0 = 420 - 60 * t;
          const r1 = r0 + 130;
          return <line key={i} x1={C[0] + Math.cos(a) * r0} y1={C[1] + Math.sin(a) * r0 * 0.85} x2={C[0] + Math.cos(a) * r1} y2={C[1] + Math.sin(a) * r1 * 0.85} stroke="#ffe2a2" strokeWidth={3} strokeLinecap="round" opacity={0.18 * (0.4 + t)} />;
        })}

      {/* flash */}
      {flash > 0 && (
        <>
          <rect x={-200} y={-200} width={1500} height={2400} fill="#ffdf9c" opacity={flash * 0.26} />
          <rect x={-200} y={-200} width={1500} height={2400} fill="url(#liFaceGlow)" opacity={flash * 0.1} />
        </>
      )}
    </ShotCanvas>
  );
};
const D_12 = 36;

/* ================================================================== */
/*  13 — Frozen                                                        */
/* ================================================================== */
export const Shot13AHolds: React.FC = () => {
  const f = useCurrentFrame();
  const D = 54;
  const groundY = 1540;
  const ax = 360;
  const s = 1.78;
  const frozen = digPose(0.58, { power: 1 });
  const pick = digPickAngle(0.58);
  const reveal = ramp(f, 2, 46);
  const flicker = 0.72 + 0.2 * Math.sin(f * 0.62) * Math.sin(f * 0.21 + 1);
  const face = facePoint(ax, groundY, s, 1, frozen);

  const expr = ex(EXPR.surprised, {
    brow: kf(f, [[0, 0.48], [6, 0.12], [20, -0.34], [40, -0.3]]),
    eyeOpen: kf(f, [[0, 0.96], [7, 1.34], [28, 1.42]]),
    open: kf(f, [[0, 0.2], [10, 0.44], [36, 0.4]]),
    mouth: kf(f, [[0, 0.1], [16, 0.38]]),
    look: [0.46, 0.02],
    sparkle: ramp(f, 4, 26) * 0.95,
    goldEyes: ramp(f, 6, 30) * 0.8,
    sweat: 0.35 - 0.15 * reveal,
  });

  const camX = 596 + 18 * ramp(f, 0, D);
  const camY = 1212 + 10 * ramp(f, 0, D);
  const camS = 1.04 + 0.09 * ramp(f, 0, D, (t) => t * (2 - t));

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX, y: camY, scale: camS })}
      grain={0.5}
      vignette={0.98}
      background="#0b0606"
    >
      <CaveBg floorY={1558} seed={3} bandTop={240} />

      {/* dark shaft air on the left */}
      <rect x={-200} y={-200} width={860} height={1600} fill="#0d0706" opacity={0.4} />

      {/* the ore face on the right */}
      <g>
        <path d="M 902 1600 L 912 1370 L 968 1204 L 1044 1118 L 1260 1070 L 1260 1740 L 930 1660 Z" fill="url(#liRockG)" stroke="#0a0605" strokeWidth={11} strokeLinejoin="round" />
        <path d="M 912 1370 L 968 1204 L 1044 1118 L 1010 1300 L 942 1430 Z" fill="#b39a82" opacity={0.32} />
        <path d="M 1044 1118 L 1260 1070 L 1260 1400 L 1100 1340 Z" fill="#3a2b23" opacity={0.55} />
        <path d="M 930 1660 L 980 1460 L 1080 1560 L 1100 1730 Z" fill="#2a1c16" opacity={0.6} />
        <g fill="none" stroke="#0b0706" strokeLinecap="round">
          <path d="M 962 1530 L 1010 1430 L 990 1330 L 1030 1240" strokeWidth={8} />
          <path d="M 1010 1430 L 1100 1490 L 1180 1470" strokeWidth={7} />
          <path d="M 990 1330 L 1060 1300" strokeWidth={5} />
        </g>
        <GoldVein points={[[946, 1540], [985, 1470], [1012, 1400], [1032, 1330], [1088, 1270], [1160, 1226], [1260, 1190]]} width={20} glow={0.75 + 0.3 * reveal} frame={f} chunks={8} seed={13} />
        <GoldVein points={[[1012, 1400], [992, 1310], [1016, 1220], [1000, 1130]]} width={11} glow={0.7} frame={f + 8} chunks={4} seed={15} />
        <GoldVein points={[[1088, 1270], [1120, 1360], [1180, 1420], [1240, 1440]]} width={10} glow={0.65} frame={f + 3} chunks={4} seed={17} />
        <GoldNugget x={1012} y={1500} size={46} rot={-18} seed={21} />
        <GoldNugget x={1058} y={1370} size={34} rot={24} seed={22} variant={1} />
        <GoldNugget x={934} y={1570} size={30} rot={10} seed={23} />
      </g>

      {/* glow spilling out of the broken face */}
      <GoldGlowPool x={992} y={1516} rx={300} ry={160} frame={f} opacity={0.45 + 0.45 * reveal} seed={6} />
      <GoldBloom x={1010} y={1460} r={360 + 160 * reveal} frame={f} opacity={(0.34 + 0.45 * reveal) * flicker} speed={0.35} seed={4} />

      {/* warm light rays reaching toward A */}
      {reveal > 0.02 && (
        <g style={{ mixBlendMode: "screen" }}>
          <path d="M 962 1524 L 420 900 L 520 860 Z" fill="#ffe3a0" opacity={0.07 * reveal} />
          <path d="M 962 1524 L 640 760 L 760 780 Z" fill="#ffd98a" opacity={0.08 * reveal} />
          <path d="M 962 1524 L 180 1160 L 190 1300 Z" fill="#ffe0a0" opacity={0.06 * reveal} />
        </g>
      )}

      {/* dust trickling from the ceiling crack and drifting gold motes */}
      <DustPuff x={998} y={1540} t={f / 46} seed={8} scale={1.8} color="#d8ad76" />
      {range(7).map((i) => {
        const t = ((f + i * 11) % 44) / 44;
        const px = 850 + rand(i * 4.7 + 2) * 200;
        const py = 820 + t * 660;
        return <ellipse key={i} cx={px} cy={py} rx={2.4 + (i % 3)} ry={4.4 + (i % 2) * 2} fill="#a8896c" opacity={(0.25 + 0.3 * (1 - t)) * reveal} transform={`rotate(${f * 4 + i * 30} ${px} ${py})`} />;
      })}
      <GoldMotes frame={f} count={36} x0={700} x1={1060} y0={1080} y1={1540} opacity={0.4 + 0.4 * reveal} seed={13} rise={0.6} />

      {/* A, frozen mid-follow-through, pick buried in the ore */}
      <Stickman frame={f} x={ax} y={groundY} scale={s} facing={1} scarf="red" pose={frozen} expression={expr} pickaxe={{ angle: pick, length: 204 }} scarfLift={0.2} shadowOpacity={0.32} />

      {/* gold wash over his face */}
      <circle cx={face[0] + 34} cy={face[1] + 2} r={150} fill="url(#liFaceGold)" opacity={(0.3 + 0.35 * reveal) * flicker} style={{ mixBlendMode: "screen" }} />
      <circle cx={face[0] + 92} cy={face[1] - 4} r={92} fill="url(#liFaceGlow)" opacity={0.3 * reveal * flicker} style={{ mixBlendMode: "screen" }} />

      {/* lingering flash from the clang */}
      {f < 5 && <rect x={-100} y={-100} width={1280} height={2120} fill="#ffedc0" opacity={(1 - f / 5) * 0.32} />}
      <Motes frame={f} count={14} color="#ffdca4" x0={100} x1={1000} y0={700} y1={1600} speed={0.4} opacity={0.2} size={1.2} seed={41} />
    </ShotCanvas>
  );
};

/* ================================================================== */
/*  14 — Clearing the Rubble                                           */
/* ================================================================== */
export const Shot14ClearRubble: React.FC = () => {
  const f = useCurrentFrame();
  const D = 66;
  const groundY = 1520;
  const ax = 596;
  const s = 1.28;
  const pullFrames = [10, 22, 34, 46, 54];
  const reach = kf(f, [[0, 0.1], [4, 0.9], [9, 1], [14, 0.2], [18, 0.95], [23, 0.25], [26, 0.95], [34, 0.3], [38, 0.95], [46, 0.3], [50, 0.9], [56, 0.35], [62, 0.7], [D, 0.6]]);
  const handNear: [number, number] = [lerp(50, 92, reach), lerp(46, 18, reach)];
  const handFar: [number, number] = [26, 64];
  const pose: Pose = {
    hipDrop: 68 - 4 * reach,
    lean: 26 + 7 * reach,
    headTilt: 5 - 5 * reach,
    footNear: [50, 0],
    footFar: [-58, 2],
    handNear,
    handFar,
    armBendNear: 1,
    armBendFar: 1,
    scarfLift: 0.24,
  };
  const reveal = ramp(f, 18, 58, easeOutCubic);
  const face = facePoint(ax, groundY, s, 1, pose);

  const expr = ex(EXPR.curious, {
    brow: kf(f, [[0, 0.18], [18, 0.0], [34, -0.28], [52, -0.34]]),
    eyeOpen: kf(f, [[0, 1.06], [20, 1.22], [46, 1.4]]),
    mouth: kf(f, [[0, 0.14], [22, 0.32], [44, 0.56]]),
    open: kf(f, [[0, 0.06], [20, 0.2], [42, 0.44]]),
    look: [0.46, 0.12 - 0.08 * reveal],
    sparkle: ramp(f, 16, 42) * 0.95,
    goldEyes: ramp(f, 18, 44) * 0.75,
    sweat: 0.28,
  });

  const camX = 668 + 28 * ramp(f, 0, D);
  const camY = 1296 + 6 * ramp(f, 0, D);
  const camS = 1.02 + 0.105 * ramp(f, 0, D, (t) => t * (2 - t));

  // rubble chunks pulled off to the right
  const pieces = [
    { sx: 842, sy: 1484, size: 78, seed: 2, rot: -12, fx: 1072, fy: 1548, delay: 10 },
    { sx: 912, sy: 1456, size: 66, seed: 3, rot: 16, fx: 1036, fy: 1578, delay: 22 },
    { sx: 800, sy: 1492, size: 54, seed: 4, rot: 30, fx: 1100, fy: 1590, delay: 34 },
    { sx: 880, sy: 1420, size: 60, seed: 5, rot: -24, fx: 1010, fy: 1604, delay: 46 },
    { sx: 958, sy: 1498, size: 46, seed: 6, rot: 8, fx: 1078, fy: 1620, delay: 54 },
  ];

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX, y: camY, scale: camS })}
      screenOverlay={<rect x={0} y={1660} width={1080} height={260} fill="url(#liBottomFade)" />}
      grain={0.5}
      vignette={0.98}
      background="#0b0606"
    >
      <CaveBg floorY={groundY + 14} seed={6} bandTop={260} />

      {/* cavity behind the rubble */}
      <ellipse cx={892} cy={1462} rx={168} ry={132} fill="#160c07" />
      <GoldGlowPool x={892} y={1466} rx={240} ry={140} frame={f} opacity={0.35 + 0.55 * reveal} seed={3} />

      {/* seam running up the wall behind the rubble */}
      <GoldVein points={[[856, 1470], [862, 1380], [902, 1310], [894, 1220], [938, 1136], [920, 1040], [960, 960]]} width={17} glow={0.8} frame={f} chunks={7} seed={21} />
      <GoldVein points={[[902, 1310], [980, 1270], [1040, 1190], [1100, 1150]]} width={10} glow={0.7} frame={f + 6} chunks={4} seed={23} />
      <GoldVein points={[[862, 1380], [800, 1330], [760, 1240]]} width={9} glow={0.6} frame={f + 3} chunks={3} seed={25} />

      {/* the gold revealed inside the cavity */}
      <g opacity={0.25 + 0.75 * reveal}>
        <GoldPile x={878} y={1522} width={280} height={180} count={22} seed={17} frame={f} opacity={0.85} />
        <GoldNugget x={938} y={1450} size={58} rot={-18} seed={31} />
        <GoldNugget x={880} y={1428} size={40} rot={22} seed={32} variant={1} />
        <GoldNugget x={820} y={1468} size={34} rot={-6} seed={33} />
        <GoldNugget x={982} y={1488} size={44} rot={30} seed={34} variant={1} />
      </g>
      <GoldBloom x={890} y={1450} r={250 + 240 * reveal} frame={f} opacity={(0.3 + 0.5 * reveal) * (0.9 + 0.1 * Math.sin(f * 0.4))} speed={0.3} seed={5} />

      {/* light rays once the opening clears */}
      {reveal > 0.02 && (
        <g style={{ mixBlendMode: "screen" }}>
          <path d="M 892 1446 L 1060 900 L 1150 930 Z" fill="#ffe3a0" opacity={0.13 * reveal} />
          <path d="M 892 1446 L 760 760 L 860 760 Z" fill="#ffd88a" opacity={0.09 * reveal} />
          <path d="M 892 1446 L 420 860 L 500 830 Z" fill="#ffe6ac" opacity={0.08 * reveal} />
        </g>
      )}

      {/* A on his knees, clearing the rubble */}
      <Stickman frame={f} x={ax} y={groundY} scale={s} facing={1} scarf="red" pose={pose} expression={expr} pickaxe={null} scarfLift={0.22 + 0.08 * reach} shadowOpacity={0.34} />

      {/* remaining chunks / the ones that get pulled away */}
      {pieces.map((pc, i) => {
        const q = ramp(f, pc.delay, pc.delay + 11, easeOutCubic);
        const x = lerp(pc.sx, pc.fx, q);
        const y = lerp(pc.sy, pc.fy, q) - Math.sin(q * Math.PI) * 86;
        return (
          <g key={i}>
            <RockChunk x={x} y={y} size={pc.size} seed={pc.seed} rot={pc.rot + q * 140} fill={i % 2 === 0 ? "#463024" : "#3a271d"} />
            {q > 0 && q < 1 && <Sparkle x={x - 20} y={y - 24} size={18} opacity={0.5 * Math.sin(q * Math.PI)} color="#ffe6a4" rot={f * 6} />}
            {f >= pc.delay && f < pc.delay + 16 && <DustPuff x={pc.sx - 14} y={pc.sy + 22} t={(f - pc.delay) / 18} seed={40 + i} scale={1.25} color="#caa27c" />}
          </g>
        );
      })}

      {/* little gold glints tossed up during the clearing */}
      {pullFrames.map((pf, i) =>
        f >= pf && f < pf + 12 ? (
          <Sparkle key={i} x={856 - i * 10 + (f - pf) * 4} y={1440 - (f - pf) * 9 + (f - pf) * (f - pf) * 0.5} size={16 + (i % 2) * 8} opacity={1 - (f - pf) / 12} color="#fff0b8" rot={f * 5 + i * 20} />
        ) : null
      )}

      {/* rubble dust hanging in the gold light */}
      <DustPuff x={842} y={1500} t={(f - 6) / 40} seed={11} scale={1.9} color="#d3ab7f" />
      <DustPuff x={930} y={1470} t={(f - 26) / 36} seed={14} scale={1.6} color="#dcb587" />
      <GoldMotes frame={f} count={44} x0={680} x1={1060} y0={1180} y1={1500} opacity={0.25 + 0.55 * reveal} seed={19} rise={0.65} />
      <Motes frame={f} count={14} color="#ffdca4" x0={120} x1={860} y0={820} y1={1540} speed={0.45} opacity={0.2} size={1.2} seed={47} />

      {/* gold wash on A's face as the glow grows */}
      <circle cx={face[0] + 28} cy={face[1] + 2} r={120} fill="url(#liFaceGold)" opacity={(0.16 + 0.4 * reveal) * (0.9 + 0.1 * Math.sin(f * 0.5))} style={{ mixBlendMode: "screen" }} />
    </ShotCanvas>
  );
};

/* ================================================================== */
/*  15 — Gold Light                                                    */
/* ================================================================== */
export const Shot15GoldLight: React.FC = () => {
  const f = useCurrentFrame();
  const D = 60;
  const s = 2.9;
  const ax = 392;
  const ay = 1850;
  const rise = ramp(f, 4, 34, easeOutCubic);
  const pulse = 0.8 + 0.2 * Math.sin(f * 0.16);
  const pose: Pose = {
    hipDrop: 3,
    lean: 7 + 2 * rise,
    headTilt: 3 + 3 * rise,
    footNear: [24, 0],
    footFar: [-24, 0],
    handNear: [lerp(36, 42, rise), lerp(92, 80, rise)],
    handFar: [-20, 86],
    scarfLift: 0.26 + 0.08 * Math.sin(f * 0.11),
  };
  const face = facePoint(ax, ay, s, 1, pose);

  const expr = ex(EXPR.awe, {
    brow: kf(f, [[0, 0.18], [8, -0.12], [26, -0.34], [D, -0.32]]),
    eyeOpen: kf(f, [[0, 1.02], [10, 1.28], [28, 1.44], [D, 1.42]]),
    mouth: kf(f, [[0, 0.1], [14, 0.34], [34, 0.62], [D, 0.68]]),
    open: kf(f, [[0, 0.1], [12, 0.28], [34, 0.5]]),
    look: [0.5, -0.02],
    sparkle: clamp(ramp(f, 8, 30)) * 1,
    goldEyes: clamp(ramp(f, 8, 32)) * 0.95,
    sweat: 0.12,
  });

  const camX = 462 + 26 * ramp(f, 0, D);
  const camY = 960 + 2 * ramp(f, 0, D);
  const camS = 1.0 + 0.085 * ramp(f, 0, D, (t) => t * (2 - t));

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX, y: camY, scale: camS })}
      grain={0.48}
      vignette={0.9}
      background="#100907"
    >
      {/* dark cave behind */}
      <rect x={-300} y={-300} width={1700} height={2600} fill="url(#liEarth)" />
      <path d="M -300 300 L 260 200 L 420 420 L 560 330 L 660 720 L 520 980 L 620 1300 L 400 1620 L 380 2200 L -300 2200 Z" fill="#1b0f0c" opacity={0.85} />
      <path d="M -300 -200 L 900 -200 L 780 220 L 560 180 L 420 320 L 240 240 L -300 380 Z" fill="#24150f" />
      <g stroke="#3b2418" strokeWidth={26} strokeLinecap="round" opacity={0.35} fill="none">
        <path d="M -100 760 Q 160 700 320 760" />
        <path d="M -140 1180 Q 140 1120 340 1200" />
        <path d="M -80 1480 Q 150 1420 300 1500" />
      </g>

      {/* the source of the gold light, off to the right */}
      <GoldBloom x={1180} y={980} r={820} frame={f} opacity={(0.66 + 0.16 * rise) * pulse} speed={0.3} seed={8} />
      <GoldGlowPool x={1240} y={1120} rx={520} ry={700} frame={f} opacity={0.7} seed={4} />
      <GoldVein points={[[1130, 1480], [1090, 1280], [1120, 1080], [1070, 860], [1110, 660], [1080, 420]]} width={30} glow={1} frame={f} chunks={10} seed={31} />

      {/* soft light shafts raking across the frame from the right */}
      <g style={{ mixBlendMode: "screen" }}>
        <path d="M 1180 760 L -160 360 L -160 520 Z" fill="#ffe2a0" opacity={0.15 + 0.04 * rise} />
        <path d="M 1180 920 L -160 760 L -160 960 Z" fill="#ffd88a" opacity={0.12 + 0.04 * rise} />
        <path d="M 1180 1080 L -160 1320 L -160 1560 Z" fill="#ffcf7a" opacity={0.11 + 0.04 * rise} />
        <path d="M 1180 860 L -160 40 L -160 160 Z" fill="#fff0c0" opacity={0.08} />
      </g>

      {/* big blurred bokeh orbs */}
      {range(9).map((i) => {
        const bx = 620 + rand(i * 4.3 + 1) * 560;
        const by = 260 + rand(i * 2.9 + 5) * 1320 + Math.sin(f * 0.05 + i) * 12;
        const br = 34 + rand(i * 6.1) * 78;
        return <circle key={i} cx={bx} cy={by} r={br} fill="#ffd476" opacity={0.1 + 0.07 * rise} filter="url(#liBlur24)" />;
      })}

      {/* the gold wash behind A's head */}
      <circle cx={960} cy={900} r={520} fill="url(#liGoldGlow)" opacity={0.55 + 0.2 * rise} />

      {/* A, enormous and lit from the right */}
      <Stickman frame={f} x={ax} y={ay} scale={s} facing={1} scarf="red" pose={pose} expression={expr} pickaxe={null} scarfLift={0.3} shadow={false} />

      {/* warm side-light over the right of his face and head */}
      <circle cx={face[0] + 58} cy={face[1] - 4} r={188} fill="url(#liFaceGold)" opacity={(0.42 + 0.26 * rise) * pulse} style={{ mixBlendMode: "screen" }} />
      <circle cx={face[0] + 104} cy={face[1] - 14} r={120} fill="url(#liFaceGlow)" opacity={0.38 * pulse * (0.6 + 0.4 * rise)} style={{ mixBlendMode: "screen" }} />
      {/* rim of light along the scarf and shoulder */}
      <circle cx={face[0] + 10} cy={face[1] + 214} r={210} fill="url(#liGoldGlow)" opacity={0.26 * rise} style={{ mixBlendMode: "screen" }} />

      {/* gold flecks drifting between the hoard and his face */}
      <GoldMotes frame={f} count={62} x0={430} x1={1150} y0={420} y1={1500} opacity={0.55 + 0.3 * rise} seed={23} rise={0.5} />
      <Motes frame={f} count={20} color="#ffe8b8" x0={300} x1={1050} y0={300} y1={1500} speed={0.5} opacity={0.3} size={1.5} seed={51} />
      <Sparkle x={760 + Math.sin(f * 0.08) * 40} y={700 + Math.cos(f * 0.06) * 30} size={34 + 8 * Math.sin(f * 0.3)} opacity={0.5 * pulse} color="#fff4c8" rot={f * 2} />
      <Sparkle x={930} y={1100 + Math.sin(f * 0.1) * 30} size={24 + 6 * Math.sin(f * 0.25 + 1)} opacity={0.42 * pulse} color="#ffeeb4" rot={-f * 2.4} />
    </ShotCanvas>
  );
};

/* ================================================================== */
/*  16 — The Cavern                                                    */
/* ================================================================== */
export const Shot16Cavern: React.FC = () => {
  const f = useCurrentFrame();
  const D = 60;
  const pull = ramp(f, 0, D, easeOutCubic);
  const camS = lerp(1.44, 0.95, pull);
  const camX = lerp(620, 540, pull);
  const camY = lerp(1216, 1080, pull);
  const pulse = 0.86 + 0.14 * Math.sin(f * 0.17);
  const aX = 380;
  const aY = 1528;
  const aS = 0.44;

  const aPose: Pose = {
    hipDrop: 4,
    lean: 2,
    headTilt: -6,
    footNear: [24, 0],
    footFar: [-24, 0],
    handNear: [32, 86],
    handFar: [-20, 84],
    scarfLift: 0.22,
  };
  const aFace = facePoint(aX, aY, aS, 1, aPose);

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX, y: camY, scale: camS })}
      grain={0.48}
      vignette={0.95}
      background="#070506"
    >
      {/* cavern interior glow */}
      <rect x={-300} y={-300} width={1700} height={2600} fill="#0e0807" />
      <rect x={-300} y={520} width={1700} height={1600} fill="url(#liCavernGlow)" opacity={0.7} />
      <GoldBloom x={640} y={1280} r={800} frame={f} opacity={0.72 * pulse} speed={0.22} seed={2} />

      {/* back wall texture and giant veins */}
      <path d="M -200 300 L 160 220 L 320 420 L 520 340 L 700 520 L 880 400 L 1080 520 L 1300 420 L 1300 1650 L -200 1650 Z" fill="#2a1911" opacity={0.72} />
      <path d="M -200 340 L 140 300 L 300 500 L 500 430 L 680 620 L 880 500 L 1060 620 L 1300 520 L 1300 1500 L -200 1500 Z" fill="#3a2213" opacity={0.45} />
      <GoldVein points={[[40, 1240], [190, 1140], [360, 1170], [520, 1050], [680, 1090], [830, 968], [1000, 1000], [1180, 900]]} width={34} glow={0.95} frame={f} chunks={15} seed={21} />
      <GoldVein points={[[130, 760], [200, 900], [160, 1060], [230, 1200], [210, 1360]]} width={20} glow={0.8} frame={f + 7} chunks={7} seed={23} />
      <GoldVein points={[[880, 820], [960, 940], [1060, 980], [1140, 1120], [1230, 1160]]} width={22} glow={0.85} frame={f + 13} chunks={7} seed={25} />
      <GoldVein points={[[420, 1400], [560, 1320], [720, 1360], [880, 1280], [1040, 1310], [1180, 1240]]} width={19} glow={0.8} frame={f + 3} chunks={8} seed={27} />

      {/* ceiling and side rock silhouettes */}
      <path d="M -240 -240 L 1320 -240 L 1320 160 L 1150 130 L 1040 236 L 900 150 L 760 252 L 630 166 L 470 230 L 330 140 L 170 216 L -240 120 Z" fill="#150c0a" />
      <path d="M 330 140 L 360 300 L 410 170 Z M 470 230 L 520 390 L 560 190 Z M 760 252 L 790 380 L 840 180 Z M 1040 236 L 1080 360 L 1120 160 Z M 170 216 L 200 330 L 250 150 Z" fill="#180e0b" />
      <path d="M -240 120 L 120 170 L 150 520 L 70 800 L 160 1040 L 40 1300 L 130 1560 L -240 1600 Z" fill="#180e0b" />
      <path d="M 1320 140 L 1120 200 L 1080 560 L 1160 840 L 1080 1080 L 1180 1320 L 1120 1560 L 1320 1620 Z" fill="#150c0a" />

      {/* pale light beam from the shaft he came down */}
      <path d="M 236 -120 L 396 -120 L 520 1520 L 170 1520 Z" fill="#ffe3ac" opacity={0.06} />
      <path d="M 268 -120 L 350 -120 L 430 1500 L 250 1500 Z" fill="#fff0cc" opacity={0.05} />

      {/* gold floor */}
      <path d="M -200 1540 Q 220 1524 540 1534 T 1300 1528 L 1300 2200 L -200 2200 Z" fill="#2a1710" />
      <path d="M -200 1540 Q 220 1524 540 1534 T 1300 1528" fill="none" stroke="#7b4e28" strokeWidth={7} opacity={0.7} />
      <rect x={-200} y={1340} width={1500} height={680} fill="url(#liGoldWash)" opacity={0.5 * pulse} />
      {range(18).map((i) => {
        const key = 31 + i * 5.3;
        return <GoldNugget key={i} x={-80 + rand(key) * 1240} y={1566 + rand(key + 1) * 130} size={16 + rand(key + 2) * 30} rot={(rand(key + 3) - 0.5) * 80} seed={key} variant={i % 3 === 0 ? 1 : 0} opacity={0.9} />;
      })}

      {/* the hoard */}
      <GoldPile x={214} y={1548} width={430} height={330} count={34} seed={7} frame={f + 8} />
      <GoldPile x={1024} y={1556} width={360} height={250} count={26} seed={5} frame={f + 20} />
      <GoldPile x={650} y={1554} width={840} height={560} count={76} seed={11} frame={f} />
      <GoldBloom x={650} y={1280} r={540} frame={f} opacity={0.45 * pulse} speed={0.3} seed={6} />

      {/* coins and nuggets catching light on the mound */}
      {range(8).map((i) => {
        const key = 61 + i * 4.7;
        const px = 330 + rand(key) * 640;
        const py = 1030 - rand(key + 1) * 60 + (i % 3) * 70;
        return <Sparkle key={i} x={px} y={py} size={12 + rand(key + 2) * 16} opacity={0.45 + 0.45 * Math.sin(f * 0.2 + i * 1.7)} color="#fff3c4" rot={f * 2 + i * 30} />;
      })}

      {/* A, impossibly small in front of it */}
      <ellipse cx={aX} cy={aY + 4} rx={46} ry={9} fill="#000" opacity={0.4} />
      <Stickman
        frame={f}
        x={aX}
        y={aY}
        scale={aS}
        facing={1}
        scarf="red"
        pose={aPose}
        expression={ex(EXPR.awe, { brow: -0.3, eyeOpen: 1.3, mouth: 0.5, open: 0.42, sparkle: 0.9, goldEyes: 0.8, look: [0.4, -0.1] })}
        pickaxe={{ angle: -66, length: 204 }}
        scarfLift={0.24}
      />
      <circle cx={aFace[0] + 8} cy={aFace[1] - 2} r={42} fill="url(#liFaceGold)" opacity={0.32 * pulse} style={{ mixBlendMode: "screen" }} />

      {/* foreground silhouette rocks for depth */}
      <path d="M -200 1920 L 60 1730 L 180 1780 L 300 1700 L 360 1820 L 420 1990 L -200 2020 Z" fill="#0b0605" />
      <path d="M 1280 2020 L 1080 1800 L 960 1840 L 880 1740 L 800 1860 L 760 2020 Z" fill="#0b0605" />

      <GoldMotes frame={f} count={95} x0={40} x1={1180} y0={520} y1={1520} opacity={0.8} seed={29} rise={0.65} />
      <Motes frame={f} count={26} color="#ffe9bc" x0={200} x1={1050} y0={300} y1={1500} speed={0.5} opacity={0.3} size={1.5} seed={61} />
    </ShotCanvas>
  );
};

/* ================================================================== */
/*  17 — Belief                                                        */
/* ================================================================== */
export const Shot17Celebrate: React.FC = () => {
  const f = useCurrentFrame();
  const D = 84;
  const groundY = 1450;
  const s = 1.56;
  const ax = 372;

  // two jumps: 22..42 and 44..64
  const q1 = clamp((f - 22) / 20);
  const q2 = clamp((f - 44) / 20);
  const j1 = f >= 22 && f <= 42 ? 4 * q1 * (1 - q1) : 0;
  const j2 = f >= 44 && f <= 64 ? 4 * q2 * (1 - q2) : 0;
  const air = Math.max(j1, j2) * 168;
  const airborne = j1 > 0.001 || j2 > 0.001;
  const land1 = f >= 42 && f < 46;
  const land2 = f >= 64 && f < 69;
  const squash = Math.max(0, 1 - Math.abs(f - 42) / 4) + Math.max(0, 1 - Math.abs(f - 64) / 5);

  const erupt = ramp(f, 12, 24, easeOutCubic);
  const settle = ramp(f, 64, 74, easeOutCubic);

  const pose: Pose = {
    hipDrop: 8 + 22 * squash - 8 * (air / 168) - 4 * erupt,
    lean: 4 + 3 * erupt - 5 * (air / 168),
    headTilt: -2 - 8 * erupt + 4 * (air / 168),
    footNear: [26 + 12 * (air / 168), -18 * (air / 168)],
    footFar: [-24 - 10 * (air / 168), -10 * (air / 168)],
    handNear: [lerp(40, 46, erupt), lerp(94, -64, erupt) - 10 * (air / 168) + 4 * Math.sin(f * 0.55) * erupt],
    handFar: [lerp(-22, -42, erupt), lerp(88, -76, erupt) - 12 * (air / 168) + 8 * Math.sin(f * 0.7 + 1) * erupt * (1 - settle * 0.5)],
    armBendNear: 1,
    armBendFar: 1,
    scarfLift: 0.28 + 0.3 * (air / 168) + 0.12 * erupt,
  };
  const pick = lerp(-52, 16, erupt) + 6 * Math.sin(f * 0.6) * erupt * (1 - settle);

  const expr: Expression = ex(EXPR.celebrate, {
    brow: kf(f, [[0, -0.25], [10, 0.1], [20, 0.42], [64, 0.44], [D, 0.34]]),
    eyeOpen: kf(f, [[0, 1.22], [10, 1.16], [24, 1.04], [64, 1.0], [D, 0.9]]),
    mouth: kf(f, [[0, 0.3], [10, 0.72], [22, 1], [D, 1]]),
    open: kf(f, [[0, 0.12], [10, 0.3], [22, 0.62], [30, 0.78], [D, 0.72]]),
    look: [0.22, -0.06],
    sparkle: ramp(f, 14, 30) * 0.9,
    goldEyes: ramp(f, 12, 28) * 0.6,
    sweat: 0.18,
    tear: 0.3 * ramp(f, 50, 68),
  });

  const camX = 484 + 22 * ramp(f, 0, D);
  const camY = 1064 - 24 * ramp(f, 0, D) - air * 0.1;
  const camS = 1.03 + 0.07 * ramp(f, 0, D, (t) => t * (2 - t));
  const landShake = impactShake(f, 42, 2.6, 0.24, 5) ;
  const landShake2 = impactShake(f, 64, 2.8, 0.26, 5);
  const sx = landShake.x + landShake2.x;
  const sy = landShake.y + landShake2.y;
  const rootY = groundY - air;

  return (
    <ShotCanvas
      frame={f}
      camera={cameraTransform({ x: camX + sx, y: camY + sy, scale: camS })}
      screenOverlay={<rect x={0} y={1700} width={1080} height={220} fill="url(#liBottomFade)" />}
      grain={0.5}
      vignette={0.95}
      background="#0d0706"
    >
      {/* glowing cavern wall */}
      <rect x={-200} y={-200} width={1480} height={2320} fill="#170d0a" />
      <rect x={-200} y={300} width={1480} height={1700} fill="url(#liCavernGlow)" opacity={0.5} />
      <GoldBloom x={830} y={1200} r={600} frame={f} opacity={0.55 + 0.25 * erupt} speed={0.28} seed={4} />
      <g fill="none" strokeLinecap="round">
        <path d="M -100 500 L 140 560 L 260 700 L 420 660" stroke="#3d2416" strokeWidth={30} opacity={0.5} />
        <path d="M 620 260 L 760 380 L 960 340 L 1140 480" stroke="#3a2214" strokeWidth={32} opacity={0.45} />
      </g>
      <GoldVein points={[[40, 1280], [180, 1120], [330, 1080], [460, 900], [600, 840], [760, 660], [960, 620]]} width={22} glow={0.85} frame={f} chunks={9} seed={41} />
      <GoldVein points={[[760, 660], [880, 760], [1040, 740], [1150, 620]]} width={12} glow={0.7} frame={f + 5} chunks={4} seed={43} />
      <GoldVein points={[[180, 1120], [120, 980], [170, 820]]} width={12} glow={0.65} frame={f + 2} chunks={4} seed={45} />

      {/* floor */}
      <path d="M -160 1452 Q 260 1438 560 1448 T 1300 1440 L 1300 2200 L -160 2200 Z" fill="#27160f" />
      <path d="M -160 1452 Q 260 1438 560 1448 T 1300 1440" fill="none" stroke="#805327" strokeWidth={6} opacity={0.65} />
      <rect x={-160} y={1240} width={1460} height={700} fill="url(#liGoldWash)" opacity={0.36} />

      {/* big pile behind right */}
      <GoldPile x={842} y={1462} width={620} height={430} count={52} seed={9} frame={f} />
      <GoldPile x={140} y={1468} width={320} height={210} count={22} seed={13} frame={f + 11} />
      {range(10).map((i) => {
        const key = 71 + i * 5.9;
        return <GoldNugget key={i} x={-60 + rand(key) * 1180} y={1488 + rand(key + 1) * 70} size={14 + rand(key + 2) * 20} rot={(rand(key + 3) - 0.5) * 80} seed={key} variant={i % 2 === 0 ? 0 : 1} opacity={0.9} />;
      })}

      {/* landing dust and jumping sparkle */}
      <DustPuff x={ax - 30} y={groundY - 4} t={(f - 42) / 20} seed={13} scale={1.9} color="#d9b080" />
      <DustPuff x={ax + 34} y={groundY - 2} t={(f - 64) / 22} seed={17} scale={2.1} color="#d9b080" />
      {land1 && <ImpactBurst frame={f} at={42} x={ax + 20} y={groundY} seed={7} power={0.8} color="#e6c08e" count={12} ring={0.7} />}
      {land2 && <ImpactBurst frame={f} at={64} x={ax + 20} y={groundY} seed={9} power={0.9} color="#e6c08e" count={14} ring={0.8} />}

      {/* A leaps for joy */}
      <Stickman
        frame={f}
        x={ax + 18 * Math.sin(f * 0.07) * erupt}
        y={rootY}
        scale={s}
        facing={1}
        scarf="red"
        pose={pose}
        expression={expr}
        pickaxe={{ angle: pick, length: 204 }}
        scarfLift={0.34 + 0.3 * (air / 168)}
        shadow={!airborne}
        shadowOpacity={0.32}
      />
      {airborne && <ellipse cx={ax + 18} cy={groundY + 2} rx={76 - 18 * (air / 168)} ry={16 - 5 * (air / 168)} fill="#000" opacity={0.26} />}

      {/* burst of gold sparkles at the apex of each jump */}
      {[31, 53].map((ap, i) =>
        f >= ap - 5 && f < ap + 20 ? (
          <g key={i}>
            {range(9).map((k) => {
              const q = clamp((f - (ap - 4)) / 22);
              const ang = -Math.PI * 0.15 - (k / 8) * Math.PI * 0.8;
              const rr = 90 + 150 * easeOutCubicV(q);
              const px = ax + 22 + Math.cos(ang) * rr;
              const py = groundY - 300 - air + Math.sin(ang) * rr;
              return <Sparkle key={k} x={px} y={py} size={(10 + (k % 3) * 6) * (1 - q * 0.5)} opacity={(1 - q) * 0.95} color={k % 2 === 0 ? "#fff2c2" : "#ffd05c"} rot={f * 4 + k * 30} />;
            })}
          </g>
        ) : null
      )}

      <GoldMotes frame={f} count={56} x0={80} x1={1050} y0={760} y1={1480} opacity={0.55 + 0.3 * erupt} seed={33} rise={0.75} />
      <Motes frame={f} count={18} color="#ffe8b8" x0={100} x1={1000} y0={500} y1={1420} speed={0.5} opacity={0.28} size={1.4} seed={67} />
    </ShotCanvas>
  );
};
