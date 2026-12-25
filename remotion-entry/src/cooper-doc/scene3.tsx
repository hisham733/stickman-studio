import React from "react";
import {
  Chute,
  POSE,
  Plane,
  Stick,
  clamp01,
  ease,
  easeOut,
  lerp,
  ramp,
  type Shot,
} from "../../../../ai_project/animation/remotion-ai-video/src/viral/engine";
import * as Art from "./art";
import { SHOT_SPECS } from "./timeline";

const at = (n: number): number => SHOT_SPECS[n - 1].start;

export const ParaFigure: React.FC<{
  readonly x: number;
  readonly cy: number;
  readonly s: number;
  readonly rot?: number;
  readonly opacity?: number;
  readonly f: number;
  readonly open?: number;
}> = ({ x, cy, s, rot = 0, opacity = 1, f, open = 1 }) => {
  const stickS = s * 0.95;
  const harnessY = cy + 150 * s;
  const feetY = harnessY + 286 * stickS;
  const canopyW = 110 * s * open;
  const px = 0;
  return (
    <g transform={`translate(${x} ${cy}) rotate(${rot})`} opacity={opacity}>
      {open > 0.15 ? (
        <g transform={`scale(${0.25 + 0.75 * open} 1)`}>
          <Chute x={0} y={0} s={s} color="#cfc5ad" />
        </g>
      ) : null}
      <g opacity={open < 0.45 ? 1 : 0.95}>
        <line x1={-canopyW} y1={0} x2={0} y2={harnessY - cy} stroke={Art.C.midnight} strokeWidth={3} opacity={open > 0.2 ? 0.55 : 0} />
        <line x1={canopyW} y1={0} x2={0} y2={harnessY - cy} stroke={Art.C.midnight} strokeWidth={3} opacity={open > 0.2 ? 0.55 : 0} />
      </g>
      <Stick x={px} y={feetY} s={stickS} look={Art.LOOK_COOPER} f={f} pose={{ ...POSE.hands, face: "calm", la: [138, 12], ra: [150, 6] }} />
    </g>
  );
};

const NightRunway: React.FC<{ readonly f: number; readonly mode?: "land" | "takeoff" }> = ({ f, mode = "land" }) => (
  <g>
    <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-night)" />
    <Art.Stars f={f} count={22} opacity={0.38} />
    {[0, 1, 2].map((i) => (
      <Art.Cloud key={i} x={70 + i * 380 + Math.sin(f * 0.015 + i) * 32} y={300 + i * 130} s={2.1 - i * 0.2} color="#1d3149" />
    ))}
    {/* distant terminal / city */}
    <g opacity={mode === "land" ? 0.95 : 0.6}>
      <rect x={-140} y={1090} width={1360} height={260} fill="#07111c" />
      <path d="M-140 1090 H1220 V1160 H-140 Z" fill="#0c1c2c" />
      {Array.from({ length: 14 }, (_, i) => (
        <rect key={i} x={-80 + i * 96} y={1120} width={22} height={30} fill={Art.C.gold} opacity={0.4 + 0.35 * Math.sin(f * 0.05 + i)} />
      ))}
      <rect x={90} y={980} width={230} height={130} fill="#0a1826" />
      <rect x={160} y={936} width={90} height={174} fill="#0d2032" />
      <rect x={170} y={960} width={20} height={38} fill={Art.C.gold} opacity={0.55} />
      <text x={225} y={1112} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={27} fill={Art.C.cream} letterSpacing={3}>SEATTLE</text>
    </g>
    {/* runway */}
    <path d="M-140 1330 L1220 1330 L1360 1960 L-240 1960 Z" fill="#09141f" />
    <path d="M-140 1330 H1220" stroke="#415a6f" strokeWidth={7} opacity={0.5} />
    <path d="M548 1344 L510 1960 M586 1344 L700 1960" stroke="#c7a363" strokeWidth={4} strokeDasharray="34 40" opacity={0.5} />
    <line x1={80} y1={1340} x2={-30} y2={1960} stroke="#d9dfe2" strokeWidth={12} opacity={0.32} />
    <line x1={1000} y1={1340} x2={1110} y2={1960} stroke="#d9dfe2" strokeWidth={12} opacity={0.32} />
    {Array.from({ length: 16 }, (_, i) => {
      const p = i / 15;
      const y = lerp(1348, 1900, p);
      const spread = lerp(160, 520, p);
      return (
        <g key={i}>
          <circle cx={540 - spread} cy={y} r={6 + p * 5} fill={Art.C.amber} opacity={0.35 + 0.55 * Math.abs(Math.sin(f * 0.05 + i * 0.7))} />
          <circle cx={540 + spread} cy={y} r={6 + p * 5} fill={Art.C.amber} opacity={0.35 + 0.55 * Math.abs(Math.sin(f * 0.05 + i * 0.7 + 1))} />
          <rect x={540 - 20 - p * 24} y={y} width={40 + p * 48} height={8 + p * 4} fill="#d6dbdd" opacity={0.25} />
        </g>
      );
    })}
    <Art.Rain f={f} opacity={0.24} count={30} />
  </g>
);

export const scene3Shots = (): Shot[] => [
  // 14 — Landing in Seattle
  {
    at: at(14),
    bg: "#050c16",
    pat: "none",
    cam: { z0: 1.06, z1: 1.025, px0: 46, px1: -24, py0: -18, py1: 24, shake: 1.4 },
    view: (t, f) => {
      const p = easeOut(clamp01(t / 78));
      const px = lerp(820, 520, p);
      const py = lerp(500, 1190, p);
      const rot = lerp(-9, 0, p);
      const s = lerp(0.78, 1.0, p);
      const touchdown = clamp01((t - 66) / 20);
      return (
        <g>
          <NightRunway f={f} mode="land" />
          {touchdown > 0 ? (
            <g opacity={touchdown}>
              <path d="M360 1300 Q220 1318 110 1352 M470 1310 Q360 1336 250 1380" stroke="#b9c7d0" strokeWidth={10} fill="none" opacity={0.35} />
              <ellipse cx={500} cy={1336} rx={280} ry={26} fill="#d4dde2" opacity={0.22} />
            </g>
          ) : null}
          <Plane x={px} y={py} s={s} rot={rot} gear={p > 0.56} />
          <ellipse cx={px} cy={py + 124 * s} rx={340 * s} ry={18} fill="#000000" opacity={0.34} />
        </g>
      );
    },
  },

  // 15 — Money and parachutes handed over on the Seattle tarmac
  {
    at: at(15),
    bg: "#060f1a",
    pat: "none",
    cam: { z0: 1.04, z1: 1.13, px0: 24, px1: -20, py0: 8, py1: -14 },
    view: (t, f) => {
      const p1 = easeOut(clamp01((t - 4) / 38));
      const p2 = easeOut(clamp01((t - 24) / 46));
      const exitP = easeOut(clamp01((t - 6) / 88));
      const crowdP = easeOut(clamp01(t / 50));
      const bundleX = lerp(676, 468, p1);
      const bundleY = lerp(1090, 1174, p1) - Math.sin(Math.PI * p1) * 28;
      const chuteX = lerp(760, 600, p2);
      const chuteY = lerp(1004, 1060, p2) - Math.sin(Math.PI * p2) * 22;
      const bundleHeld = p1 > 0.88;
      const chuteHeld = p2 > 0.88;
      return (
        <g>
          <rect x={-120} y={-120} width={1320} height={2140} fill="url(#cd-night-horizon)" />
          <Art.Stars f={f} count={14} opacity={0.3} />
          {/* aircraft rear door and glow */}
          <g opacity={0.96}>
            <Plane x={760} y={730} s={0.92} rot={0} gear />
            <rect x={562} y={732} width={94} height={132} rx={18} fill="#07111b" stroke="#a6b3be" strokeWidth={7} />
            <rect x={574} y={746} width={70} height={104} rx={12} fill="#e0a457" opacity={0.46 + 0.12 * Math.sin(f * 0.06)} />
          </g>
          {/* terminal & tarmac lights */}
          <rect x={-120} y={1092} width={340} height={258} fill="#091724" />
          <rect x={-120} y={1060} width={372} height={44} fill="#193045" />
          <text x={74} y={1152} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={29} fill={Art.C.cream} letterSpacing={3}>SEATTLE</text>
          <path d="M-120 1346 H1200" stroke="#6a7f90" strokeWidth={7} opacity={0.45} />
          <rect x={-120} y={1348} width={1320} height={620} fill="#0a1520" />
          <path d="M-120 1420 Q250 1380 530 1430 T1200 1404" stroke="#31485c" strokeWidth={4} opacity={0.8} fill="none" />
          <path d="M-120 1510 Q270 1470 560 1520 T1200 1490" stroke="#31485c" strokeWidth={4} opacity={0.6} fill="none" />
          {Array.from({ length: 9 }, (_, i) => (
            <circle key={i} cx={50 + i * 136} cy={1376 + (i % 2) * 14} r={7} fill={Art.C.amber} opacity={0.35 + 0.5 * Math.abs(Math.sin(f * 0.04 + i))} />
          ))}
          {/* passengers leaving behind */}
          <g opacity={0.82}>
            <Stick x={lerp(700, 70, exitP)} y={1320} s={0.96} look={Art.LOOK_PASSENGER} f={f} pose={POSE.walk(t + 10, 20, 0.28)} />
            <Stick x={lerp(620, -40, exitP)} y={1300} s={0.9} look={Art.LOOK_PASSENGER_B} f={f} pose={POSE.walk(t + 40, 18, 0.26)} />
            <Stick x={lerp(780, 210, exitP)} y={1290} s={0.88} look={Art.LOOK_PASSENGER_C} f={f} pose={POSE.walk(t + 20, 17, 0.3)} />
          </g>
          {/* crew member handing over ransom and parachutes */}
          <Stick
            x={748}
            y={1520}
            s={1.37}
            flip={-1}
            look={Art.LOOK_ATTENDANT}
            f={f}
            pose={{
              face: "calm",
              lean: 3,
              la: [lerp(24, 88, crowdP), 24],
              ra: [lerp(20, 54, p2), 30],
              talk: Art.talk(f, t > 10 && t < 62),
            }}
          />
          {/* Cooper receiving */}
          <Stick
            x={350}
            y={1550}
            s={1.4}
            look={Art.LOOK_COOPER}
            f={f}
            pose={{
              face: "calm",
              lean: 2,
              ra: [lerp(-10, 60, clamp01((t - 2) / 30)) - (bundleHeld ? 18 : 0), 24],
              la: [lerp(8, 50, clamp01((t - 22) / 30)) - (chuteHeld ? 6 : 0), 28],
            }}
          />
          <ellipse cx={380} cy={1560} rx={160} ry={22} fill="#000000" opacity={0.32} />
          {bundleHeld ? (
            <g transform={`translate(${420} ${1216}) rotate(${-4 + Math.sin(t * 0.05) * 1.5})`}>
              <Art.CashBundle x={0} y={0} s={0.65} />
            </g>
          ) : t > 3 ? (
            <Art.CashBundle x={bundleX} y={bundleY} s={lerp(0.46, 0.58, p1)} rot={lerp(-16, 5, p1)} />
          ) : null}
          {chuteHeld ? (
            <g transform={`translate(288 1218) rotate(-8)`}>
              <Art.ParachutePack x={0} y={0} s={0.44} />
            </g>
          ) : t > 22 ? (
            <Art.ParachutePack x={chuteX} y={chuteY} s={lerp(0.38, 0.42, p2)} rot={lerp(12, -4, p2)} />
          ) : null}
          <Art.Rain f={f} opacity={0.3} count={28} />
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.2} />
        </g>
      );
    },
  },

  // 16 — Crew held aboard; cockpit prepares for takeoff
  {
    at: at(16),
    bg: "#0a1726",
    pat: "none",
    cam: { z0: 1.05, z1: 1.1, px0: -14, px1: 12, shake: 1.5 },
    view: (t, f) => {
      const closeP = easeOut(clamp01(t / 56));
      const throttleP = easeOut(clamp01((t - 36) / 30));
      const away = clamp01(t / 80);
      return (
        <g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="#0b1726" />
          <rect x={-120} y={322} width={1320} height={310} fill="#0a1827" />
          <path d="M-120 456 Q540 320 1200 456 L1200 632 Q540 500 -120 632 Z" fill="#0a1827" stroke="#3c5972" strokeWidth={6} />
          <rect x={-120} y={630} width={1320} height={370} fill="#12273b" />
          <Art.CabinWindow x={90} y={690} w={180} h={200} f={f} />
          <Art.CabinWindow x={820} y={690} w={180} h={200} f={f} />
          {/* cockpit windows and instrument glow on right */}
          <g>
            <path d="M540 430 H1200 V900 H540 Z" fill="#0a1828" />
            <path d="M600 500 Q800 448 1160 500 L1160 760 Q800 708 600 760 Z" fill="#081521" stroke="#60778b" strokeWidth={7} />
            <path d="M600 500 Q800 448 1160 500" stroke="#8ba0b1" strokeWidth={5} fill="none" opacity={0.55} />
            <Art.Stars f={f} count={10} opacity={0.6} />
            <circle cx={1022} cy={560} r={52} fill="#c5cecf" opacity={0.55} />
            <circle cx={1048} cy={538} r={48} fill="#091725" />
            <rect x={560} y={760} width={690} height={200} rx={14} fill="#08131f" stroke="#3e566b" strokeWidth={7} />
            {[0, 1, 2, 3, 4].map((i) => (
              <circle key={i} cx={630 + i * 96} cy={820} r={18} fill={i % 2 === 0 ? Art.C.amber : Art.C.teal} opacity={0.36 + 0.45 * Math.abs(Math.sin(f * 0.1 + i))} />
            ))}
            {[0, 1, 2, 3].map((i) => (
              <rect key={`bar${i}`} x={628 + i * 110} y={872} width={72} height={10} rx={4} fill={i === 2 ? Art.C.red : "#657d91"} opacity={0.6} />
            ))}
            {/* throttle lever */}
            <g transform={`translate(928 ${958 + throttleP * 26})`}>
              <rect x={-10} y={-78} width={20} height={128} rx={6} fill="#bcc7cf" stroke={Art.C.midnight} strokeWidth={5} />
              <rect x={-32} y={-104} width={64} height={34} rx={8} fill={Art.C.red} stroke={Art.C.midnight} strokeWidth={5} />
            </g>
            <text x={994} y={928} fontFamily={Art.SANS} fontWeight={700} fontSize={16} fill={Art.C.cream} letterSpacing={2}>THROTTLE</text>
          </g>
          {/* crew seated and strapped */}
          <Stick x={754} y={1484} s={1.34} flip={-1} look={Art.LOOK_ATTENDANT} f={f} pose={{ ...POSE.sit, face: t > 42 ? "shock" : "calm", lean: 2, la: [44, 36], ra: [42, 40], talk: Art.talk(f, t > 16 && t < 58) }} />
          <Stick x={966} y={1484} s={1.34} flip={-1} look={Art.LOOK_PILOT} f={f} pose={{ ...POSE.sit, face: t > 42 ? "shock" : "calm", lean: 2, la: [64, 34], ra: [lerp(45, 78, throttleP), 34], talk: Art.talk(f, t > 54) }} />
          {/* seat backs / straps in front */}
          <rect x={670} y={1120} width={186} height={470} rx={42} fill="#17314a" stroke="#07111d" strokeWidth={7} opacity={0.72} />
          <rect x={880} y={1120} width={186} height={470} rx={42} fill="#17314a" stroke="#07111d" strokeWidth={7} opacity={0.72} />
          <path d="M690 1210 Q758 1460 834 1600 M900 1210 Q968 1460 1044 1600" stroke="#8d9ba4" strokeWidth={7} fill="none" opacity={0.7} />
          {/* cabin door closed left */}
          <g>
            <rect x={-20} y={700} width={210} height={690} rx={20} fill="#0a1825" stroke="#6b8092" strokeWidth={8} />
            <rect x={0} y={720} width={170} height={286} rx={12} fill="#122a3e" />
            <text x={85} y={772} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={22} fill={Art.C.cream} letterSpacing={3}>CABIN DOOR</text>
            <text x={85} y={806} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={17} fill={Art.C.gold} letterSpacing={2}>{closeP > 0.5 ? "LOCKED" : "CLOSING"}</text>
            <rect x={142} y={1040} width={20} height={88} rx={4} fill="#a1afb9" />
          </g>
          {/* Cooper standing in doorway with ransom bag and chute pack */}
          <Stick x={226} y={1518} s={1.4} look={Art.LOOK_COOPER} f={f} pose={{ face: "calm", lean: 2, ra: [lerp(22, 32, away), 30], la: [16, 24] }} />
          <g transform={`translate(294 1188) rotate(2)`}>
            <Art.CashBundle x={0} y={0} s={0.58} />
          </g>
          <g transform="translate(160 1244) rotate(-7)">
            <Art.ParachutePack x={0} y={0} s={0.4} />
          </g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.22} />
        </g>
      );
    },
  },

  // 17 — Takeoff again, ordered toward Mexico City
  {
    at: at(17),
    bg: "#040b14",
    pat: "none",
    cam: { z0: 1.035, z1: 1.07, px0: -12, px1: 28, py0: 20, py1: -24 },
    view: (t, f) => {
      const p = easeOut(clamp01(t / 84));
      const px = lerp(128, 812, p);
      const py = lerp(1332, 506, p);
      const rot = lerp(-15, -10, p);
      const s = lerp(0.86, 0.62, p);
      const route = clamp01(t / 90);
      return (
        <g>
          <NightRunway f={f} mode="takeoff" />
          {/* ordered route overlay */}
          <g opacity={0.72}>
            <path d="M90 1160 Q360 760 930 590" stroke={Art.C.amber} strokeWidth={4} strokeDasharray="14 14" fill="none" opacity={route} />
            <circle cx={930} cy={590} r={13} fill="none" stroke={Art.C.gold} strokeWidth={4} opacity={route} />
            <circle cx={930} cy={590} r={5} fill={Art.C.gold} opacity={route} />
            <text x={922} y={556} textAnchor="end" fontFamily={Art.SANS} fontWeight={800} fontSize={24} fill={Art.C.gold} letterSpacing={3} opacity={route}>MEXICO CITY</text>
            <text x={922} y={612} textAnchor="end" fontFamily={Art.SANS} fontWeight={600} fontSize={15} fill={Art.C.cream} letterSpacing={2} opacity={route}>ORDERED DESTINATION</text>
          </g>
          <Plane x={px} y={py} s={s} rot={rot} gear={p < 0.34} />
          {p > 0.42 ? (
            <g opacity={clamp01((p - 0.42) / 0.25)}>
              <line x1={px - 270} y1={py + 110} x2={px - 470} y2={py + 170} stroke="#d6e0e6" strokeWidth={4} opacity={0.3} />
              <line x1={px - 252} y1={py + 150} x2={px - 430} y2={py + 220} stroke="#d6e0e6" strokeWidth={3} opacity={0.22} />
            </g>
          ) : null}
          <Art.Rain f={f} opacity={0.12} count={18} />
        </g>
      );
    },
  },

  // 18 — Cooper opens the rear cabin door; wind and rain flood the cabin
  {
    at: at(18),
    bg: "#08131f",
    pat: "none",
    cam: { z0: 1.04, z1: 1.12, px0: -10, px1: 16, shake: 2.8 },
    view: (t, f) => {
      const open = easeOut(clamp01((t - 8) / 30));
      const hold = clamp01((t - 48) / 24);
      return (
        <g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="#0a1827" />
          <rect x={-120} y={0} width={1320} height={520} fill="#091624" />
          <path d="M-120 286 Q540 148 1200 286 L1200 500 Q540 360 -120 500 Z" fill="#091624" stroke="#38546d" strokeWidth={7} />
          {/* wall */}
          <rect x={-120} y={500} width={1320} height={500} fill="#12263a" />
          <Art.CabinWindow x={80} y={600} w={180} h={200} f={f} />
          {/* open doorway frame at right-center */}
          <g>
            <rect x={606} y={512} width={304} height={732} rx={26} fill="#06101a" stroke="#899aa7" strokeWidth={12} />
            <rect x={626} y={532} width={264} height={690} rx={18} fill="url(#cd-night)" />
            <Art.Stars f={f} count={14} opacity={0.72} />
            {[0, 1].map((i) => (
              <Art.Cloud key={i} x={700 + i * 90} y={760 + i * 180} s={1.3} color="#1c3149" />
            ))}
            <Art.Rain f={f} opacity={0.9 * open} count={18} />
            {/* door slab opens outward, shrinking into its hinge side */}
            <g transform={`translate(606 512) scale(${1 - open * 0.8} 1) translate(-606 -512)`}>
              <rect x={606} y={512} width={292} height={722} rx={20} fill="#5d707f" stroke="#1a2a38" strokeWidth={9} />
              <rect x={650} y={622} width={180} height={310} rx={12} fill="#34495c" stroke="#1a2a38" strokeWidth={5} />
              <text x={740} y={760} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={22} fill={Art.C.cream} letterSpacing={2}>REAR EXIT</text>
              <rect x={860} y={850} width={24} height={110} rx={6} fill="#b4c1c9" />
            </g>
            {/* wind streaks and loose paper */}
            {open > 0.35
              ? Array.from({ length: 17 }, (_, i) => {
                  const p = ((f * 0.035 + i * 0.17) % 1);
                  const y = 600 + ((i * 97) % 580);
                  const x = 900 - p * (620 + (i % 3) * 120);
                  return (
                    <line
                      key={i}
                      x1={x}
                      y1={y}
                      x2={x - 140 - (i % 4) * 30}
                      y2={y + 16 + (i % 3) * 10}
                      stroke="#d6e5ef"
                      strokeWidth={3}
                      opacity={(1 - p) * 0.48 * open}
                      strokeLinecap="round"
                    />
                  );
                })
              : null}
          </g>
          {/* strapped crew/foreground left */}
          <g>
            <path d="M-120 1960 L-120 1200 Q80 1100 200 1260 L220 1960 Z" fill="#07121e" opacity={0.9} />
            <Stick x={198} y={1690} s={1.43} look={Art.LOOK_ATTENDANT} f={f} pose={{ ...POSE.sit, face: "panic", la: [92, 52], ra: [88, 48] }} />
            <path d="M96 1400 Q188 1560 292 1730" stroke="#697b87" strokeWidth={11} fill="none" opacity={0.85} />
            <path d="M270 1372 Q214 1540 120 1740" stroke="#697b87" strokeWidth={11} fill="none" opacity={0.85} />
          </g>
          {/* Cooper at open doorway with chute pack and money bag */}
          <Stick
            x={510 + Math.sin(t * 0.1) * 2}
            y={1570}
            s={1.5}
            look={Art.LOOK_COOPER}
            f={f}
            pose={{ face: "calm", lean: 9 + open * 8, ra: [lerp(82, 142, open), 22], la: [lerp(30, 76, hold), 26], talk: 0 }}
          />
          <g transform={`translate(${438 - open * 12} ${1270}) rotate(${-7 - open * 8})`}>
            <Art.ParachutePack x={0} y={0} s={0.46} />
          </g>
          <g transform={`translate(${596 + open * 42} ${1356 + Math.sin(f * 0.14) * 4}) rotate(${10 + open * 10})`}>
            <Art.CashBundle x={0} y={0} s={0.48} />
          </g>
          <Art.Rain f={f} opacity={0.18 * open} count={20} />
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.26} />
        </g>
      );
    },
  },

  // 19 — The jump
  {
    at: at(19),
    bg: "#040b15",
    pat: "none",
    cam: { z0: 1.03, z1: 1.1, px0: 24, px1: -28, py0: -22, py1: 20, shake: 2.4 },
    view: (t, f) => {
      const p = easeOut(clamp01(t / 94));
      const planeX = lerp(880, 1080, p);
      const planeY = lerp(468, 380, p);
      const freeP = easeOut(clamp01(t / 24));
      const chuteOpen = easeOut(clamp01((t - 17) / 26));
      const driftP = easeOut(clamp01((t - 24) / 76));
      const fx = lerp(878, 592, freeP);
      const fy = lerp(746, 1034, freeP);
      const cx = lerp(790, 502, driftP);
      const cy = lerp(802, 926, driftP);
      const rot = lerp(-30, 8, freeP);
      return (
        <g>
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-night)" />
          <Art.Stars f={f} count={28} opacity={0.56} />
          <g opacity={0.8}>
            <circle cx={834} cy={392} r={82} fill="#c9d3d6" opacity={0.64} />
            <circle cx={868} cy={366} r={76} fill="#091827" />
          </g>
          {[0, 1, 2, 3].map((i) => (
            <Art.Cloud key={i} x={((i * 330 + t * (2.2 + i * 0.4)) % 1500) - 200} y={1160 + i * 140} s={2.3 - i * 0.2} color="#162d47" />
          ))}
          <Art.Rain f={f} opacity={0.26} count={26} />
          {/* receding aircraft */}
          <Plane x={planeX} y={planeY} s={lerp(0.84, 0.66, p)} rot={-7} gear={false} />
          {t > 8 ? (
            <g opacity={clamp01((t - 8) / 14)}>
              <rect x={planeX + 170} y={planeY + 78} width={84} height={30} rx={8} fill="#e2aa52" opacity={0.55 + 0.2 * Math.sin(f * 0.14)} />
              <rect x={planeX + 150} y={planeY + 60} width={70} height={20} rx={6} fill="#b9c6d0" opacity={0.5} />
            </g>
          ) : null}
          {/* free-fall before chute opens */}
          {chuteOpen < 0.32 ? (
            <Stick
              x={fx}
              y={fy}
              s={1.05}
              look={Art.LOOK_COOPER}
              f={f}
              pose={{ face: "calm", la: [130, 40], ra: [150, 50], ll: [30, 74], rl: [-28, 64], lean: 12, rot }}
            />
          ) : null}
          {chuteOpen > 0.12 ? (
            <ParaFigure x={cx} cy={cy} s={lerp(0.24, 1.03, chuteOpen)} rot={lerp(-16, 3, chuteOpen)} opacity={chuteOpen} f={f} open={chuteOpen} />
          ) : null}
          {chuteOpen > 0.4 ? (
            <g opacity={clamp01((chuteOpen - 0.4) / 0.4)}>
              <path d={`M${cx - 150} ${cy + 20} Q${cx - 230} ${cy + 160} ${cx - 130} ${cy + 320}`} stroke="#d3e0e8" strokeWidth={5} fill="none" opacity={0.22} />
              <path d={`M${cx + 140} ${cy + 50} Q${cx + 206} ${cy + 176} ${cx + 112} ${cy + 336}`} stroke="#d3e0e8" strokeWidth={4} fill="none" opacity={0.18} />
            </g>
          ) : null}
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-grain)" opacity={0.2} />
        </g>
      );
    },
  },

  // 20 — Descent into the forest canopy
  {
    at: at(20),
    bg: "#061416",
    pat: "none",
    cam: { z0: 1.03, z1: 1.1, px0: 10, px1: -18, py0: -20, py1: 24 },
    view: (t, f) => {
      const p = ease(clamp01(t / 84));
      const fx = lerp(640, 438, p);
      const fy = lerp(460, 1010, p);
      const fs = lerp(0.66, 0.4, p);
      return (
        <g>
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-night)" />
          <Art.Stars f={f} count={16} opacity={0.38} />
          <circle cx={820} cy={330} r={78} fill="#b9c9cf" opacity={0.35} />
          <circle cx={852} cy={306} r={74} fill="#0b1d2e" />
          {[0, 1, 2].map((i) => (
            <Art.Cloud key={i} x={((i * 420 + t * 1.8) % 1500) - 180} y={520 + i * 130} s={2.2 - i * 0.2} color="#1a3048" />
          ))}
          <Art.ForestLayer f={f} y={1510} scale={1.38} color="#0c2928" count={11} drift={14} opacity={0.95} />
          <Art.FogBand y={1260} h={330} opacity={0.45} />
          <Art.ForestLayer f={f} y={1720} scale={1.8} color="#092222" count={10} drift={8} opacity={1} />
          <Art.FogBand y={1540} h={300} opacity={0.4} />
          <ParaFigure x={fx} cy={fy} s={fs} rot={lerp(-4, 3, p)} f={f} open={0.72 + 0.28 * clamp01(t / 30)} />
          <Art.ForestLayer f={f} y={1980} scale={2.15} color="#041314" count={7} drift={4} />
          <Art.FogBand y={1770} h={340} opacity={0.5} />
          <Art.Rain f={f} opacity={0.2} count={22} />
        </g>
      );
    },
  },

  // 21 — Vanishing into darkness
  {
    at: at(21),
    bg: "#041012",
    pat: "none",
    cam: { z0: 1.0, z1: 1.12, px0: 0, px1: 8, py0: 0, py1: -16 },
    view: (t, f) => {
      const p = ease(clamp01(t / 72));
      const fx = lerp(560, 470, p);
      const fy = lerp(700, 1110, p);
      const fs = lerp(0.45, 0.28, p);
      const fade = 1 - clamp01((p - 0.52) / 0.42);
      const dark = ramp(t, 30, 40);
      return (
        <g>
          <rect x={-140} y={-120} width={1360} height={2140} fill="#071719" />
          <rect x={-140} y={-120} width={1360} height={1100} fill="#0b2024" />
          <Art.ForestLayer f={f} y={1460} scale={1.7} color="#092425" count={10} drift={6} />
          <Art.FogBand y={1260} h={360} opacity={0.35} />
          <ParaFigure x={fx} cy={fy} s={fs} rot={0} f={f} opacity={fade} open={1} />
          <Art.ForestLayer f={f} y={1800} scale={2.5} color="#051719" count={7} drift={3} />
          <Art.ForestLayer f={f} y={2100} scale={3.1} color="#020b0d" count={5} />
          <Art.FogBand y={1640} h={380} opacity={0.32} />
          <path d="M-80 520 Q260 770 180 1380 M1160 480 Q820 760 920 1420" stroke="#020b0d" strokeWidth={64} fill="none" opacity={0.9} />
          {Array.from({ length: 11 }, (_, i) => (
            <ellipse key={i} cx={(i * 127) % 1080} cy={620 + ((i * 71) % 500)} rx={4 + (i % 2) * 2} ry={2} fill="#d9b76c" opacity={0.12 + 0.2 * Math.abs(Math.sin(f * 0.04 + i))} />
          ))}
          <Art.Rain f={f} opacity={0.2} count={24} />
          <rect x={-140} y={-120} width={1360} height={2140} fill="#000000" opacity={dark * 0.34} />
        </g>
      );
    },
  },
];
