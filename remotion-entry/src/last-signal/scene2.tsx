import React from "react";
import { POSE, clamp01, ease, easeOut, lerp, type Shot } from "../../../../ai_project/animation/remotion-ai-video/src/viral/engine";
import * as Art from "./art";
import { SHOT_SPECS } from "./timeline";

const at = (n: number): number => SHOT_SPECS[n - 1].start;

const ForestRoad: React.FC<{ readonly f: number; readonly mist?: number; readonly horizon?: number }> = ({ f, mist = 1, horizon = 1050 }) => (
  <g>
    <rect x={-120} y={-120} width={1320} height={2140} fill="url(#ls-horizon)" />
    <Art.Stars f={f} count={20} opacity={0.24} />
    <Art.OwlMoon x={815} y={250} s={0.82} />
    <Art.CloudPuff x={220 + Math.sin(f * 0.008) * 5} y={408} s={1.36} opacity={0.7} />
    <Art.CloudPuff x={710} y={520} s={1.06} opacity={0.52} />
    <g>
      {Array.from({ length: 11 }, (_, i) => {
        const x = -130 + i * 132 + ((i * 47) % 30);
        return <Art.Pine key={i} x={x} y={horizon + 20 + (i % 3) * 22} s={0.82 + (i % 4) * 0.18} color="#081a18" />;
      })}
    </g>
    <Art.FogBand y={horizon - 170} h={330} opacity={0.68 * mist} drift={Math.sin(f * 0.013) * 22} />
    <path d={`M-120 ${horizon + 78} H1200 V1980 H-120 Z`} fill="url(#ls-road)" />
    <path d={`M-120 ${horizon + 76} H1200`} stroke="#516770" strokeWidth={5} opacity={0.5} />
    <path d={`M520 ${horizon + 76} L360 1980 M580 ${horizon + 76} L740 1980`} stroke="#b7ae94" strokeWidth={5} opacity={0.3} strokeDasharray="28 36" />
    <path d={`M-120 ${horizon + 250} Q280 ${horizon + 196} 650 ${horizon + 268} T1200 ${horizon + 232}`} stroke="#334a53" strokeWidth={4} fill="none" opacity={0.45} />
    <Art.ForestLayer f={f} y={horizon + 4} scale={1.38} color="#0a1d1b" count={9} opacity={0.9} />
    <Art.FogBand y={horizon + 190} h={280} opacity={0.32 * mist} drift={Math.cos(f * 0.01) * 26} />
    <ellipse cx={540} cy={1440} rx={520} ry={130} fill="#000000" opacity={0.25} />
    <Art.FogBand y={1320} h={260} opacity={0.24 * mist} drift={Math.sin(f * 0.017) * 18} />
  </g>
);

const CarShellSide: React.FC<{ readonly f: number; readonly x: number; readonly y: number; readonly door?: number; readonly lights?: number; readonly brake?: number }> = ({ f, x, y, door = 0, lights = 1, brake = 0 }) => (
  <Art.Car x={x} y={y} s={0.95} rot={0} lights={lights} brake={brake} door={door} f={f} />
);

const StopSignFlash: React.FC<{ readonly f: number }> = ({ f }) => (
  <g opacity={0.22 + 0.08 * Math.sin(f * 0.2)}>
    <path d="M-120 1880 Q300 1710 680 1780 T1200 1710" stroke="#73868b" strokeWidth={4} fill="none" />
  </g>
);

export const scene2Shots = (): Shot[] => [
  // 9 — Brakes
  {
    at: at(9), bg: "#03090e", pat: "none",
    cam: { z0: 1.04, z1: 1.16, px0: -18, px1: 16, py0: 4, py1: -8, shake: 3.4 },
    view: (t, f) => {
      const skid = easeOut(clamp01(t / 34));
      const cx = lerp(430, 600, skid) + Math.sin(t * 0.32) * 4 * clamp01(1 - t / 70);
      const brake = clamp01(t / 12);
      return (
        <g>
          <ForestRoad f={f} />
          <Art.Pine x={30} y={1880} s={1.55} color="#030c0b" />
          <Art.Pine x={1075} y={1850} s={1.4} color="#030c0b" />
          <g transform={`translate(${Math.sin(f * 0.8) * 1.4 * clamp01(1 - t / 50)} 0)`}>
            <CarShellSide f={f} x={cx} y={1352} door={0} lights={1} brake={brake} />
          </g>
          {/* skid smoke and tire burst */}
          <g opacity={0.65 * clamp01((t - 4) / 16)}>
            <ellipse cx={cx - 110} cy={1416} rx={140 + t * 1.8} ry={36 + t * 0.4} fill="#9eafb0" opacity={0.22} />
            <ellipse cx={cx + 110} cy={1418} rx={120 + t * 1.4} ry={30} fill="#aebdbc" opacity={0.18} />
          </g>
          {Array.from({ length: 8 }, (_, i) => (
            <line key={i} x1={cx - 260 + i * 74} y1={1434} x2={cx - 520 + i * 88} y2={1434} stroke={Art.C.red} strokeWidth={4} opacity={0.36 * (1 - skid * 0.6)} />
          ))}
          <StopSignFlash f={f} />
          <Art.FogBand y={1260} h={260} opacity={0.28} drift={-Math.sin(f * 0.02) * 30} />
          <rect x={0} y={0} width={1080} height={1920} fill={Art.C.red} opacity={0.04 * brake} />
        </g>
      );
    },
  },
  // 10 — Adam steps out
  {
    at: at(10), bg: "#03090e", pat: "none",
    cam: { z0: 1.02, z1: 1.1, px0: 18, px1: -20, py0: 0, py1: 10, shake: 1.8 },
    view: (t, f) => {
      const walk = easeOut(clamp01((t - 4) / 96));
      const ax = lerp(720, 438, walk);
      const ay = lerp(1500, 1450, walk);
      const pose = { ...POSE.walk(t + 12, 22, 0.28), face: "calm" as const, lean: 5 + walk * 3, talk: 0 };
      return (
        <g>
          <ForestRoad f={f} />
          <Art.Car x={902} y={1368} s={1.02} lights={1} brake={0.1} door={1} f={f} />
          {/* door and interior spill */}
          <path d="M764 1320 L690 1376 L696 1456 L774 1432 Z" fill="#12252c" stroke="#04090b" strokeWidth={7} opacity={0.9} />
          <ellipse cx={690} cy={1420} rx={140} ry={180} fill={Art.C.amber} opacity={0.12} filter="url(#ls-glow)" />
          {/* the stranger ahead in the light */}
          <g transform="translate(250 1336)">
            <ellipse cx={0} cy={18} rx={90} ry={19} fill="#000000" opacity={0.35} />
            <Art.Adam x={0} y={0} s={1.45} f={f} look={Art.LOOK_STRANGER} pose={{ face: "calm", lean: 0, la: [2, 12], ra: [-2, 12], ll: [2, 0], rl: [-2, 0] }} />
          </g>
          <Art.HeadlightBeam x={930} y={1290} len={900} spread={280} rot={182} opacity={0.35} />
          <Art.Adam x={ax} y={ay} s={1.34} f={f} pose={pose} />
          <ellipse cx={ax} cy={ay + 10} rx={72} ry={16} fill="#000000" opacity={0.32} />
          <Art.FogBand y={1380} h={280} opacity={0.34} drift={Math.sin(f * 0.02) * 22} />
          <Art.Rain f={f} opacity={0.18} count={20} />
        </g>
      );
    },
  },
  // 11 — Still
  {
    at: at(11), bg: "#03090e", pat: "none",
    cam: { z0: 1.04, z1: 1.18, px0: -12, px1: 4, py0: 6, py1: -10, shake: 1.0 },
    view: (t, f) => {
      const p = easeOut(clamp01(t / 84));
      return (
        <g>
          <ForestRoad f={f} horizon={1030} />
          <Art.HeadlightBeam x={180} y={1270} len={1040} spread={340} rot={4} opacity={0.46} />
          {/* over-shoulder Adam foreground left */}
          <g transform="translate(150 1840)">
            <Art.Adam x={0} y={0} s={2.55} flip={1} f={f} pose={{ face: "calm", lean: 8, tilt: 2, la: [18, 38], ra: [30, 44], talk: 0 }} />
          </g>
          {/* stranger in the glare, perfectly still */}
          <g transform={`translate(${628 - p * 8} ${1360})`}>
            <ellipse cx={0} cy={18} rx={100} ry={20} fill="#000000" opacity={0.38} />
            <Art.Adam x={0} y={0} s={1.7} f={0} look={Art.LOOK_STRANGER} pose={{ face: "calm", lean: 0, tilt: 0, la: [2, 10], ra: [-2, 10], ll: [1, 0], rl: [-1, 0] }} />
            <ellipse cx={0} cy={-290} rx={120} ry={150} fill={Art.C.gold} opacity={0.12} filter="url(#ls-glow)" />
            <ellipse cx={0} cy={30} rx={136} ry={48} fill="#000000" opacity={0.3} />
          </g>
          <Art.FogBand y={1300} h={330} opacity={0.5} drift={Math.sin(f * 0.016) * 25} />
          <Art.FogBand y={1510} h={230} opacity={0.3} drift={-Math.cos(f * 0.013) * 20} />
          <rect x={0} y={0} width={1080} height={1920} fill="#030a0d" opacity={0.1} />
        </g>
      );
    },
  },
  // 12 — Same clothes
  {
    at: at(12), bg: "#050c10", pat: "none",
    cam: { z0: 1.03, z1: 1.09, px0: -6, px1: 8, py0: 18, py1: -16, shake: 1.1 },
    view: (t, f) => {
      const scan = easeOut(clamp01(t / 110));
      const yScan = lerp(640, 1540, scan);
      const pair = (x: number, delay: number, isStranger: boolean) => (
        <g transform={`translate(${x} 0)`}>
          <ellipse cx={0} cy={1452} rx={130} ry={26} fill="#000000" opacity={0.35} />
          <Art.Adam x={0} y={1420} s={1.82} f={f + delay} look={isStranger ? Art.LOOK_STRANGER : Art.LOOK_ADAM}
            pose={isStranger
              ? { face: "calm", lean: 0, la: [3, 12], ra: [-3, 12], ll: [2, 0], rl: [-2, 0] }
              : { face: "shock", lean: 2, tilt: 4 + Math.sin(f * 0.06) * 2, la: [10, 20], ra: [16, 26], ll: [4, 0], rl: [-4, 0] }} />
        </g>
      );
      return (
        <g>
          <rect x={-100} y={-80} width={1280} height={2080} fill="url(#ls-horizon)" />
          <Art.ForestLayer f={f} y={1000} scale={1.15} color="#091a18" count={10} opacity={0.75} />
          <path d="M-100 1080 H1180 V1980 H-100 Z" fill="#071015" />
          <ellipse cx={540} cy={1240} rx={560} ry={680} fill={Art.C.amber} opacity={0.11} filter="url(#ls-glow)" />
          {pair(292, 0, false)}
          {pair(786, 7, true)}
          {/* comparison scanline and brackets */}
          <rect x={88} y={yScan} width={374} height={4} fill={Art.C.gold} opacity={0.65} />
          <rect x={608} y={yScan} width={374} height={4} fill={Art.C.red} opacity={0.65} />
          <g opacity={0.9}>
            {[146, 626].map((x, i) => (
              <g key={x} transform={`translate(${x} 0)`}>
                <path d="M0 560 V520 H52 M380 520 H428 V560 M428 1500 V1544 H376 M52 1544 H0 V1500" fill="none" stroke={i === 0 ? Art.C.gold : Art.C.red} strokeWidth={5} opacity={0.7} />
              </g>
            ))}
          </g>
          <g transform="translate(540 602)">
            <rect x={-164} y={-36} width={328} height={72} rx={12} fill="#071116" stroke={Art.C.amber} strokeWidth={4} />
            <text x={0} y={10} textAnchor="middle" fontFamily={Art.MONO} fontSize={24} fill={Art.C.gold} letterSpacing={4}>IDENTICAL OUTFIT</text>
          </g>
          {[
            ["SAME COAT", 700, 0.34],
            ["SAME BOOTS", 1248, 0.64],
            ["SAME WATCH", 920, 0.48],
          ].map(([label, y, p]) => (
            <g key={label as string} transform={`translate(540 ${y})`} opacity={scan > (p as number) ? 0.95 : 0}>
              <rect x={-118} y={-25} width={236} height={50} rx={8} fill="#071116" stroke="#587078" strokeWidth={3} />
              <text x={0} y={8} textAnchor="middle" fontFamily={Art.MONO} fontSize={21} fill={Art.C.bone} letterSpacing={4}>{label}</text>
            </g>
          ))}
          <Art.FogBand y={1260} h={300} opacity={0.36} drift={Math.sin(f * 0.02) * 22} />
          <Art.Rain f={f} opacity={0.18} count={24} />
        </g>
      );
    },
  },
  // 13 — The flicker / gone
  {
    at: at(13), bg: "#020609", pat: "none",
    cam: { z0: 1.06, z1: 1.15, px0: 10, px1: -14, py0: 0, py1: 6, shake: 3.2 },
    view: (t, f) => {
      const flick = t < 50 || Math.sin(t * 0.62) > 0.28;
      const after = clamp01((t - 82) / 18);
      const figureVisible = t < 50 ? 1 : t < 82 ? (Math.sin(t * 0.62) > 0.28 ? 1 : 0) : 0;
      return (
        <g>
          <g opacity={flick ? 1 : 0.28}>
            <ForestRoad f={f} horizon={1030} mist={1.2} />
            <Art.Car x={238} y={1402} s={1.02} lights={flick ? 1 : 0.18} brake={0.3} door={1} f={f} />
            <Art.HeadlightBeam x={290} y={1332} len={880} spread={330} rot={-2} opacity={flick ? 0.5 : 0.06} />
          </g>
          {figureVisible ? (
            <g transform={`translate(${604 + Math.sin(t * 0.1) * 2} ${1344})`} opacity={0.92}>
              <Art.Adam x={0} y={0} s={1.66} f={0} look={Art.LOOK_STRANGER} pose={{ face: "calm", lean: 0, la: [2, 10], ra: [-2, 10] }} />
            </g>
          ) : null}
          {/* foreground Adam spin/reaction */}
          <g transform={`translate(${lerp(266, 216, after)} 0)`}>
            <Art.Adam x={0} y={1730} s={2.08} f={f} pose={{
              face: "panic", lean: lerp(8, -4, after), tilt: Math.sin(f * 0.2) * 3,
              la: [lerp(24, 74, after), 42], ra: [lerp(40, 108, after), 48], ll: [10, 4], rl: [-8, 6], talk: after > 0.3 ? 0.3 + 0.2 * Math.abs(Math.sin(f * 0.6)) : 0,
            }} />
          </g>
          {!flick ? <rect x={0} y={0} width={1080} height={1920} fill="#010305" opacity={0.48} /> : null}
          <rect x={0} y={0} width={1080} height={1920} fill="#dfe9e8" opacity={flick ? 0.015 : 0} />
          <Art.FogBand y={1240} h={360} opacity={0.4} drift={Math.sin(f * 0.03) * 34} />
        </g>
      );
    },
  },
  // 14 — Run back
  {
    at: at(14), bg: "#02070b", pat: "none",
    cam: { z0: 1.03, z1: 1.17, px0: -28, px1: 22, py0: -8, py1: 8, shake: 4.0 },
    view: (t, f) => {
      const p = ease(clamp01(t / 102));
      const ax = lerp(150, 596, p);
      const ay = 1504 - Math.abs(Math.sin(t * 0.7)) * 12;
      return (
        <g>
          <ForestRoad f={f} horizon={1020} mist={0.9} />
          <Art.Car x={882} y={1370} s={1.08} lights={1} brake={0.2} door={1} f={f} />
          <ellipse cx={786} cy={1340} rx={140} ry={170} fill={Art.C.amber} opacity={0.11} filter="url(#ls-glow)" />
          <g transform={`translate(${ax} ${ay})`}>
            <ellipse cx={0} cy={14} rx={86} ry={18} fill="#000000" opacity={0.36} />
            <Art.Adam x={0} y={0} s={1.55} f={f} pose={{ ...POSE.run(t), face: "panic", talk: 0.3 + 0.3 * Math.abs(Math.sin(f * 0.8)) }} />
          </g>
          {/* speed streaks and kicked fog */}
          {Array.from({ length: 9 }, (_, i) => (
            <line key={i} x1={ax - 80 - i * 34} y1={1220 + i * 46} x2={ax - 280 - i * 55} y2={1226 + i * 46} stroke="#b9caca" strokeWidth={4} opacity={0.16} />
          ))}
          <ellipse cx={ax - 40} cy={1470} rx={150} ry={34} fill="#9eb1b2" opacity={0.18} />
          <Art.FogBand y={1340} h={300} opacity={0.36} drift={Math.sin(f * 0.025) * 28} />
          <Art.Rain f={f} opacity={0.24} count={24} />
        </g>
      );
    },
  },
  // 15 — Ringing again on the seat
  {
    at: at(15), bg: "#03090d", pat: "none",
    cam: { z0: 1.04, z1: 1.16, px0: 16, px1: -10, py0: 4, py1: -8, shake: 1.8 },
    view: (t, f) => {
      const grab = easeOut(clamp01((t - 24) / 34));
      const vib = Math.sin(f * 2.4) * (2.5 + 1.5 * Math.sin(f * 0.4));
      return (
        <g>
          <rect x={-100} y={-80} width={1280} height={2080} fill="#071116" />
          {/* open car doorway framing seat */}
          <path d="M-80 -80 H1160 V1980 H-80 Z" fill="#09161b" />
          <path d="M110 250 L870 190 L1010 1260 L270 1340 Z" fill="#162930" stroke="#04090b" strokeWidth={12} />
          <path d="M150 286 L830 232 L950 1130 L300 1200 Z" fill="#071015" />
          <g clipPath="none">
            <ellipse cx={570} cy={632} rx={310} ry={440} fill="#0b1b21" />
            <rect x={340} y={560} width={450} height={270} rx={72} fill="#243b43" stroke="#03080a" strokeWidth={10} />
            <rect x={366} y={600} width={398} height={30} rx={12} fill="#496068" opacity={0.45} />
            <path d="M330 820 Q560 880 800 810 L780 1200 Q560 1280 340 1200 Z" fill="#182d34" stroke="#03080a" strokeWidth={9} />
          </g>
          <g transform={`translate(${lerp(604 + vib, 674, grab)} ${lerp(792, 760, grab)}) rotate(${lerp(-12, 34, grab)})`}>
            <Art.PhoneDevice x={0} y={0} s={0.82} state="incoming" f={f} glow={1} />
          </g>
          {/* arm reaching in from right */}
          <g transform={`translate(${lerp(1140, 746, grab)} ${lerp(1040, 788, grab)}) rotate(${lerp(-20, -34, grab)})`}>
            <path d="M0 0 Q-130 26 -236 86 L-260 154 Q-100 150 30 72 Z" fill="#435254" stroke="#03080a" strokeWidth={9} />
            <path d="M-236 86 Q-282 110 -288 144 Q-242 162 -214 132 Z" fill="#d0ad8b" stroke="#03080a" strokeWidth={7} />
          </g>
          <ellipse cx={600} cy={850} rx={300} ry={350} fill={Art.C.gold} opacity={0.12} filter="url(#ls-glow)" />
          <path d="M0 0 H1080 V360 H0 Z" fill="#03090c" opacity={0.55} />
          <Art.Rain f={f} opacity={0.22} count={18} />
          <rect x={0} y={0} width={1080} height={1920} fill="url(#ls-vignette)" />
        </g>
      );
    },
  },
  // 16 — I told you not to stop!
  {
    at: at(16), bg: "#03080c", pat: "none",
    cam: { z0: 1.06, z1: 1.22, px0: 10, px1: -14, py0: 4, py1: -12, shake: 3.8 },
    view: (t, f) => {
      const jolt = Math.sin(f * 1.1) * 3.5 * clamp01(t / 18);
      return (
        <g>
          {/* interior darkness + windshield glancing light */}
          <rect x={-100} y={-80} width={1280} height={2080} fill="#040b0f" />
          <path d="M-60 220 Q540 110 1140 220 L1140 760 Q540 660 -60 760 Z" fill="#0a1c24" />
          <path d="M-60 220 Q540 110 1140 220" stroke="#3c545b" strokeWidth={8} fill="none" />
          <ellipse cx={540} cy={470} rx={430} ry={220} fill={Art.C.fog} opacity={0.08} filter="url(#ls-glow)" />
          <g transform={`translate(${jolt} 0)`}>
            <Art.Adam x={440} y={1740} s={2.42} f={f} pose={{
              face: "panic", lean: 3, tilt: 3 + Math.sin(f * 0.14) * 2,
              la: [22, 40], ra: [128, 148], ll: [36, 12], rl: [26, 18], talk: 0,
            }} />
            {/* handset pressed to head */}
            <g transform="translate(584 1046) rotate(10)">
              <rect x={-46} y={-112} width={92} height={214} rx={24} fill="#050b0f" stroke="#71868b" strokeWidth={7} />
              <rect x={-32} y={-92} width={64} height={166} rx={12} fill="#16333c" opacity={0.75} />
            </g>
            <path d="M586 1024 Q616 1032 630 1084" stroke="#d0ad8b" strokeWidth={22} fill="none" strokeLinecap="round" />
          </g>
          {/* voice waves and text pulse */}
          <g transform="translate(664 1022)" opacity={0.58}>
            {Array.from({ length: 6 }, (_, i) => {
              const h = 20 + 54 * Math.abs(Math.sin(f * 0.48 + i * 1.3));
              return <rect key={i} x={i * 19} y={-h / 2} width={8} height={h} rx={4} fill={Art.C.red} opacity={0.8 - i * 0.09} />;
            })}
          </g>
          <ellipse cx={586} cy={1048} rx={170} ry={230} fill={Art.C.gold} opacity={0.1} filter="url(#ls-glow)" />
          <rect x={0} y={0} width={1080} height={1920} fill="url(#ls-vignette)" />
          <rect x={0} y={0} width={1080} height={1920} fill={Art.C.red} opacity={0.05 + 0.02 * Math.sin(f * 0.3)} />
        </g>
      );
    },
  },
];
