import React from "react";
import {
  POSE,
  Plane,
  Stick,
  clamp01,
  easeOut,
  lerp,
  ramp,
  type Shot,
} from "../../../../ai_project/animation/remotion-ai-video/src/viral/engine";
import * as Art from "./art";
import { SHOT_SPECS } from "./timeline";

const at = (n: number): number => SHOT_SPECS[n - 1].start;

const CabinShell: React.FC<{ readonly f: number; readonly warm?: number }> = ({ f, warm = 0 }) => (
  <g>
    <rect x={-120} y={0} width={1320} height={430} fill="#0b1a2a" />
    <path d="M-120 286 Q540 122 1200 286 L1200 468 Q540 330 -120 468 Z" fill="#0b1a2a" stroke="#3c5972" strokeWidth={7} />
    <path d="M-90 390 Q540 245 1170 390" stroke="#516b83" strokeWidth={4} fill="none" opacity={0.65} />
    {[-40, 190, 420, 650, 880, 1110].map((x, i) => (
      <g key={x}>
        <rect x={x - 54} y={170 - Math.abs(540 - x) * 0.06} width={108} height={16} rx={8} fill="#e5c78f" opacity={0.45 + 0.2 * Math.sin(f * 0.04 + i) + warm * 0.15} />
        <ellipse cx={x} cy={282} rx={88} ry={12} fill="#06111b" opacity={0.4} />
      </g>
    ))}
    <rect x={-120} y={468} width={1320} height={498} fill="#12273b" />
    <rect x={-120} y={966} width={1320} height={510} fill="#0e2032" />
    {[80, 300, 520, 740, 960].map((x) => (
      <Art.CabinWindow key={x} x={x} y={578} f={f} />
    ))}
    <path d="M-120 966 H1200" stroke="#3a5268" strokeWidth={5} opacity={0.55} />
    <rect x={-120} y={1476} width={1320} height={564} fill="#0a1724" />
    <path d="M-120 1476 H1200" stroke="#6a8091" strokeWidth={7} opacity={0.5} />
    <path d="M150 1476 L-20 1960 M490 1476 L440 1960 M820 1476 L880 1960" stroke="#233b50" strokeWidth={4} opacity={0.65} />
  </g>
);

const FoldNote: React.FC<{ readonly x: number; readonly y: number; readonly rot?: number; readonly open?: number; readonly s?: number }> = ({
  x,
  y,
  rot = 0,
  open = 1,
  s = 1,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <rect x={-90} y={-62} width={180} height={124} rx={4} fill="#f3ead3" stroke={Art.C.midnight} strokeWidth={6} />
    <line x1={0} y1={-62} x2={0} y2={62} stroke="#b6a888" strokeWidth={3} opacity={0.7} />
    <path d={`M-64 -28 H-18 M-64 -2 H-20 M12 -28 H64 M12 -2 H50 M-64 28 H-16`} stroke="#5c5447" strokeWidth={6} strokeLinecap="round" opacity={0.8} />
    {open > 0.45 ? (
      <rect x={-36} y={26} width={72} height={18} rx={3} fill={Art.C.gold} opacity={(open - 0.45) * 1.4} transform="rotate(-7)" />
    ) : null}
  </g>
);

export const scene2Shots = (): Shot[] => [
  // 8 — Flight 305 in the air
  {
    at: at(8),
    bg: "#050d17",
    pat: "none",
    cam: { z0: 1.01, z1: 1.05, shake: 1.4, px0: -12, px1: 16 },
    view: (t, f) => (
      <g>
        <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-night)" />
        <Art.Stars f={f} count={30} opacity={0.6} />
        <g opacity={0.7}>
          <circle cx={820} cy={400} r={92} fill="#c9d1d4" opacity={0.65} />
          <circle cx={858} cy={372} r={86} fill="#0b1c33" />
        </g>
        {[0, 1, 2, 3].map((i) => (
          <Art.Cloud key={i} x={((i * 330 + t * 3.2) % 1500) - 200} y={1040 + i * 100} s={2.2 - i * 0.2} color="#1a304b" />
        ))}
        {[0, 1, 2].map((i) => (
          <ellipse key={i} cx={300 + i * 260 + t * 1.6} cy={1420 + i * 54} rx={350} ry={98} fill="#132b45" opacity={0.5 - i * 0.1} />
        ))}
        <Plane x={548} y={890 + Math.sin(f * 0.1) * 6} s={1.06} rot={-2.5} />
        <ellipse cx={537} cy={924} rx={364} ry={16} fill="#000000" opacity={0.28} />
        <path d="M250 950 Q60 1012 -110 1080" stroke="#c8d5de" strokeWidth={5} fill="none" opacity={0.18} />
        <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-grain)" opacity={0.2} />
      </g>
    ),
  },

  // 9 — Cooper enters and walks through the cabin aisle
  {
    at: at(9),
    bg: "#0b1726",
    pat: "none",
    cam: { z0: 1.03, z1: 1.07, px0: 30, px1: -24 },
    view: (t, f) => {
      const p = easeOut(clamp01(t / 74));
      const cx = lerp(-90, 430, p);
      const bob = Math.abs(Math.sin(t * 0.3)) * 7;
      const attX = lerp(1010, 880, easeOut(clamp01(t / 62)));
      return (
        <g>
          <CabinShell f={f} />
          {/* background row of seats */}
          {[150, 405, 660, 915].map((x) => (
            <Art.SeatRow key={x} x={x} ys={[1468]} />
          ))}
          {/* cockpit door right */}
          <rect x={776} y={760} width={216} height={438} rx={18} fill="#091420" stroke="#6d8192" strokeWidth={8} />
          <rect x={794} y={786} width={180} height={130} rx={8} fill="#143048" opacity={0.9 + 0.1 * Math.sin(f * 0.06)} />
          <text x={884} y={850} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={21} fill={Art.C.cream} letterSpacing={2}>COCKPIT</text>
          <rect x={846} y={1034} width={76} height={18} rx={7} fill="#9aabb7" />
          {/* attendant at the far end */}
          <Stick x={attX} y={1460} s={1.24} flip={-1} look={Art.LOOK_ATTENDANT} f={f} pose={{ face: "calm", lean: 2, la: [16, 26], ra: [28, 40] }} />
          {/* foreground seat edges */}
          <path d="M-80 1960 Q-10 1550 110 1500 L110 2050 L-80 2050 Z" fill="#07121e" />
          <path d="M1160 1960 Q1090 1550 970 1500 L970 2050 L1160 2050 Z" fill="#07121e" />
          {/* Cooper entering and walking */}
          <ellipse cx={cx + 18} cy={1488} rx={140} ry={20} fill="#000000" opacity={0.32} />
          <Stick x={cx} y={1492 - bob} s={1.38} look={Art.LOOK_COOPER} f={f} pose={{ ...POSE.walk(t, 23, 0.3), face: "calm", ra: [-8, 12] }} />
          <g transform={`translate(${cx + 69} ${1492 - bob - 252}) rotate(${Math.sin(t * 0.3) * 2})`}>
            <Art.Briefcase x={0} y={0} s={0.43} />
          </g>
          <g opacity={0.5}>
            <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-stripes-dark)" />
          </g>
        </g>
      );
    },
  },

  // 10 — Cooper takes his seat as the attendant approaches
  {
    at: at(10),
    bg: "#0b1726",
    pat: "none",
    cam: { z0: 1.04, z1: 1.1, px0: 26, px1: -22, py0: 8, py1: -12 },
    view: (t, f) => {
      const sitP = easeOut(clamp01((t - 6) / 24));
      const cx = lerp(280, 356, sitP);
      const cy = lerp(1496, 1438, sitP);
      const attX = lerp(1010, 742, easeOut(clamp01(t / 44)));
      const attWalk = t < 44;
      const pose = sitP < 0.82
        ? { ...POSE.sit, face: "calm" as const, ll: [lerp(26, 84, sitP), lerp(20, 4, sitP)] as const, rl: [lerp(10, 78, sitP), 0] as const, ra: [-12, 22] as const, la: [26, 30] as const, lean: lerp(8, 0, sitP) }
        : { ...POSE.sit, face: "calm" as const, ra: [-12, 22] as const, la: [26, 30] as const };
      return (
        <g>
          <CabinShell f={f} />
          {[130, 378, 626, 874].map((x) => (
            <Art.SeatRow key={x} x={x} ys={[1452]} />
          ))}
          {/* window glow behind Cooper */}
          <ellipse cx={350} cy={800} rx={330} ry={460} fill="url(#cd-window-glow)" opacity={0.1} />
          <Stick x={cx} y={cy} s={1.43} look={Art.LOOK_COOPER} f={f} pose={pose} />
          <g transform={`translate(${cx + 96} ${cy - 176}) rotate(2)`}>
            <Art.Briefcase x={0} y={0} s={0.43} />
          </g>
          {/* armrest / foreground seat structure */}
          <rect x={104} y={1336} width={196} height={26} rx={9} fill="#314c66" stroke={Art.C.midnight} strokeWidth={6} />
          <path d="M104 1362 H300 V1780 Q104 1820 80 1500 Z" fill="#0c1d2d" opacity={0.9} />
          {/* attendant approaching */}
          <Stick
            x={attX}
            y={1498 - (attWalk ? Math.abs(Math.sin(t * 0.3)) * 6 : 0)}
            s={1.35}
            flip={-1}
            look={Art.LOOK_ATTENDANT}
            f={f}
            pose={attWalk ? { ...POSE.walk(t, 22, 0.3), face: "calm", la: [18, 30], ra: [-4, 18] } : { face: "calm", lean: 3, la: [24, 32], ra: [40, 34] }}
          />
          <Art.Rain f={f} opacity={0.07} count={10} />
        </g>
      );
    },
  },

  // 11 — The note handoff
  {
    at: at(11),
    bg: "#0b1726",
    pat: "none",
    cam: { z0: 1.03, z1: 1.12, py0: 0, py1: -18 },
    view: (t, f) => {
      const p = easeOut(clamp01((t - 16) / 38));
      const received = p > 0.72;
      const noteX = lerp(486, 632, p);
      const noteY = lerp(1038, 1012, p) - Math.sin(Math.PI * p) * 24;
      const noteRot = lerp(-12, 8, p);
      const armP = clamp01((t - 8) / 28);
      const takeP = clamp01((t - 28) / 28);
      return (
        <g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="#0b1726" />
          <rect x={-120} y={0} width={1320} height={560} fill="#0b1a2a" />
          <path d="M-120 250 Q540 110 1200 250 L1200 500 Q540 350 -120 500 Z" fill="#0a1726" stroke="#3c5972" strokeWidth={7} />
          <path d="M-90 410 Q540 270 1170 410" stroke="#4c657d" strokeWidth={4} opacity={0.6} fill="none" />
          <rect x={-120} y={500} width={1320} height={470} fill="#12273b" />
          <Art.CabinWindow x={90} y={640} w={190} h={220} f={f} />
          <Art.CabinWindow x={800} y={640} w={190} h={220} f={f} />
          <Art.CabinWindow x={470} y={620} w={140} h={170} f={f} />
          {/* seat backs behind them */}
          <rect x={-80} y={1052} width={420} height={700} rx={44} fill="#18324b" stroke="#08121e" strokeWidth={9} />
          <rect x={20} y={1112} width={230} height={22} rx={10} fill="#43607c" opacity={0.45} />
          <rect x={720} y={1020} width={420} height={760} rx={44} fill="#15304a" stroke="#08121e" strokeWidth={9} />
          {/* Cooper seated left */}
          <Stick
            x={326}
            y={1500}
            s={1.52}
            look={Art.LOOK_COOPER}
            f={f}
            pose={{ ...POSE.sit, face: "calm", lean: 2, ra: [lerp(-10, 58, armP), 20], la: [26, 30] }}
          />
          <g transform="translate(142 1290) rotate(-4)">
            <Art.Briefcase x={0} y={0} s={0.62} />
          </g>
          {/* attendant right */}
          <Stick
            x={786}
            y={1520}
            s={1.48}
            flip={-1}
            look={Art.LOOK_ATTENDANT}
            f={f}
            pose={{ face: received ? "shock" : "calm", lean: 3, la: [lerp(18, 72, takeP), 22], ra: [22, 34], talk: Art.talk(f, received && t > 52) }}
          />
          {/* the note */}
          <FoldNote x={noteX} y={noteY} rot={noteRot} open={received ? 0.65 + 0.35 * takeP : 0.2} s={0.92 + Math.sin(Math.PI * p) * 0.06} />
          {/* contact highlight */}
          {p > 0.86 ? (
            <g opacity={0.24 * (1 - ramp(t, 64, 40))}>
              <ellipse cx={640} cy={1030} rx={180} ry={130} fill="url(#cd-spot)" />
            </g>
          ) : null}
          <path d="M0 1620 H1080 V1960 H0 Z" fill="#08131f" opacity={0.45} />
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.22} />
        </g>
      );
    },
  },

  // 12 — The note is read; cut to Cooper's hand on the briefcase
  {
    at: at(12),
    bg: "#0b1726",
    pat: "none",
    cam: { z0: 1.03, z1: 1.1, py0: 8, py1: -16 },
    view: (t, f) => {
      const cut = t >= 62;
      if (!cut) {
        const readP = easeOut(clamp01(t / 32));
        const shockP = clamp01((t - 22) / 22);
        const shake = shockP * Math.sin(f * 1.8) * 3;
        const face = shockP > 0.45 ? "shock" : "calm";
        return (
          <g>
            <rect x={-120} y={-120} width={1320} height={2160} fill="#0d1c2c" />
            <rect x={-120} y={0} width={1320} height={560} fill="#0c1c2c" />
            <path d="M-120 270 Q540 130 1200 270 L1200 520 Q540 370 -120 520 Z" fill="#0b1a2a" stroke="#3d5b73" strokeWidth={7} />
            <rect x={-120} y={520} width={1320} height={500} fill="#142a3e" />
            <Art.CabinWindow x={80} y={640} w={180} h={210} f={f} />
            <Art.CabinWindow x={810} y={640} w={180} h={210} f={f} />
            <Art.CabinWindow x={460} y={470} w={160} h={190} f={f} />
            <ellipse cx={540} cy={870} rx={360} ry={500} fill="url(#cd-spot)" opacity={0.22} />
            <Stick
              x={540 + shake}
              y={1560}
              s={1.88}
              flip={-1}
              look={Art.LOOK_ATTENDANT}
              f={f}
              pose={{
                face,
                lean: lerp(4, 9, shockP),
                la: [lerp(20, 80, readP), 24],
                ra: [lerp(14, 70, readP), 30],
                talk: Art.talk(f, shockP > 0.5),
              }}
            />
            <FoldNote x={450} y={1082 - readP * 8 + shake} rot={lerp(-26, -6, readP)} open={0.25 + readP * 0.75} s={1.12} />
            {shockP > 0.4 ? (
              <g opacity={shockP}>
                <path d="M340 760 Q260 730 210 650 M742 760 Q820 734 874 660" stroke="#f2cd7e" strokeWidth={7} fill="none" strokeLinecap="round" />
                <circle cx={266} cy={708} r={5} fill="#f2cd7e" />
                <circle cx={830} cy={716} r={5} fill="#f2cd7e" />
              </g>
            ) : null}
            <rect x={-120} y={0} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.22} />
          </g>
        );
      }
      const t2 = t - 62;
      const handP = easeOut(clamp01(t2 / 22));
      const tap = Math.sin(t2 * 0.18) * 4;
      return (
        <g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="#0a1826" />
          <rect x={-120} y={0} width={1320} height={430} fill="#0c1c2c" />
          <path d="M-120 250 Q540 116 1200 250 L1200 500 Q540 350 -120 500 Z" fill="#0b1a2a" stroke="#3d5b73" strokeWidth={7} />
          <rect x={-120} y={500} width={1320} height={520} fill="#11263a" />
          <Art.CabinWindow x={80} y={600} w={185} h={215} f={f} />
          <Art.CabinWindow x={790} y={600} w={185} h={215} f={f} />
          <rect x={-120} y={1010} width={1320} height={480} fill="#0d1e2f" />
          <rect x={-120} y={1480} width={1320} height={580} fill="#0a1724" />
          {/* seat back supports */}
          <path d="M-120 1510 Q170 1390 420 1410 L420 2050 L-120 2050 Z" fill="#17314a" stroke="#07111d" strokeWidth={9} />
          <path d="M1200 1510 Q920 1390 680 1412 L680 2050 L1200 2050 Z" fill="#142e47" stroke="#07111d" strokeWidth={9} />
          {/* Cooper close, seated */}
          <Stick
            x={420}
            y={1580}
            s={1.86}
            look={Art.LOOK_COOPER}
            f={f}
            pose={{ ...POSE.sit, face: "calm", lean: 2, ra: [lerp(4, 28, handP), lerp(24, 44, handP)], la: [28, 34] }}
          />
          {/* briefcase on his lap/seat */}
          <g transform={`translate(648 1218) rotate(${-4 + tap * 0.12}) scale(${1.02 + handP * 0.025})`}>
            <Art.Briefcase x={0} y={0} s={1.18} rot={0} />
            <ellipse cx={-24} cy={-16} rx={42} ry={18} fill="#e6b65c" opacity={0.22} />
          </g>
          {/* hand resting on the briefcase */}
          <g transform={`translate(${lerp(610, 602, handP)} ${lerp(1178, 1130, handP) + tap}) rotate(18)`}>
            <path d="M-140 48 Q-86 -18 -28 -6 Q8 0 28 18 Q-20 42 -76 46 Q-108 48 -140 48 Z" fill="#0b141d" stroke={Art.C.midnight} strokeWidth={7} />
            <circle cx={-2} cy={10} r={22} fill="#09121b" />
          </g>
          <ellipse cx={470} cy={1430} rx={420} ry={520} fill="url(#cd-spot)" opacity={0.09} />
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.22} />
        </g>
      );
    },
  },

  // 13 — Demands relayed: attendant runs to cockpit, pilot reacts, radio calls go out
  {
    at: at(13),
    bg: "#0b1726",
    pat: "none",
    cam: { z0: 1.03, z1: 1.11, px0: -34, px1: 24, py0: 6, py1: -14 },
    view: (t, f) => {
      const moveP = easeOut(clamp01((t - 18) / 106));
      const attX = lerp(470, 748, moveP);
      const attWalking = t < 126;
      const atCockpit = t > 112;
      const noteX = lerp(attX + 56, 812, clamp01((t - 112) / 22));
      const noteY = lerp(1044, 1070, clamp01((t - 112) / 22));
      const pilotTurn = easeOut(clamp01((t - 134) / 28));
      const pilotTalk = t > 168;
      const radioOn = t > 162;
      const pulse = 0.55 + 0.45 * Math.sin(f * 0.2);
      return (
        <g>
          <CabinShell f={f} warm={0.1} />
          {/* seats behind Cooper and attendant */}
          {[135, 385].map((x) => (
            <Art.SeatRow key={x} x={x} ys={[1456]} />
          ))}
          {/* cockpit cutaway right */}
          <g>
            <rect x={836} y={700} width={340} height={740} rx={20} fill="#0b1a2a" stroke="#5e768c" strokeWidth={8} />
            <rect x={858} y={724} width={294} height={260} rx={10} fill="#07111a" opacity={0.75} />
            {[0, 1, 2, 3].map((i) => (
              <circle key={i} cx={892 + i * 66} cy={790} r={16} fill={i === 0 ? Art.C.red : i === 1 ? Art.C.amber : Art.C.teal} opacity={0.55 + 0.35 * Math.sin(f * 0.13 + i)} />
            ))}
            <rect x={858} y={1010} width={294} height={404} rx={10} fill="#122b40" stroke="#3d5970" strokeWidth={5} />
            <text x={1005} y={1058} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={21} fill={Art.C.cream} letterSpacing={3}>FLIGHT DECK</text>
            <text x={1005} y={1090} textAnchor="middle" fontFamily={Art.SANS} fontWeight={600} fontSize={16} fill={Art.C.gold} letterSpacing={2}>FLIGHT 305</text>
            {/* checklist monitor */}
            <rect x={866} y={1110} width={180} height={126} rx={7} fill="#06121c" stroke={radioOn ? Art.C.amber : "#4b6378"} strokeWidth={4} />
            <text x={880} y={1140} fontFamily={Art.SANS} fontWeight={700} fontSize={15} fill={radioOn ? Art.C.gold : "#7b92a5"} letterSpacing={2}>DEMANDS</text>
            <text x={880} y={1174} fontFamily={Art.SANS} fontWeight={700} fontSize={17} fill={t > 96 ? Art.C.cream : "#687e90"}>$200,000</text>
            <text x={880} y={1208} fontFamily={Art.SANS} fontWeight={700} fontSize={17} fill={t > 150 ? Art.C.cream : "#687e90"}>4 PARACHUTES</text>
            {radioOn ? <circle cx={1024} cy={1152} r={7} fill={Art.C.red} opacity={pulse} /> : null}
            {/* pilot seated at controls, facing instrument panel then turning */}
            <g transform={`translate(${lerp(1000, 936, pilotTurn)} 1470)`}>
              <Stick
                x={0}
                y={0}
                s={1.18}
                flip={pilotTurn < 0.45 ? 1 : -1}
                look={Art.LOOK_PILOT}
                f={f}
                pose={{ face: pilotTalk ? "shock" : "calm", lean: 2, la: [lerp(30, 64, pilotTurn), 28], ra: [lerp(34, 72, radioOn ? 1 : 0.4), 34], talk: Art.talk(f, pilotTalk) }}
              />
            </g>
            {/* radio handset waves */}
            {radioOn ? (
              <g opacity={clamp01((t - 162) / 14)}>
                {[0, 1, 2, 3].map((i) => {
                  const p = ((f * 0.018 + i * 0.25) % 1);
                  return (
                    <g key={i} opacity={(1 - p) * 0.8}>
                      <path d={`M${880 - p * 150} ${1260 - p * 46} q-42 54 0 106`} fill="none" stroke={Art.C.gold} strokeWidth={6} strokeLinecap="round" />
                      <path d={`M${846 - p * 180} ${1246 - p * 60} q-54 72 0 136`} fill="none" stroke={Art.C.amber} strokeWidth={4} strokeLinecap="round" opacity={0.6} />
                    </g>
                  );
                })}
              </g>
            ) : null}
          </g>
          {/* Cooper seated left with briefcase */}
          <Stick x={190} y={1492} s={1.34} look={Art.LOOK_COOPER} f={f} pose={{ ...POSE.sit, face: "calm", lean: 2, ra: [30 + Math.sin(t * 0.05) * 5, 34], la: [26, 30] }} />
          <g transform="translate(292 1320) rotate(1)">
            <Art.Briefcase x={0} y={0} s={0.48} />
          </g>
          {/* attendant carrying the note to the cockpit */}
          <g>
            <ellipse cx={attX + 14} cy={1498} rx={108} ry={17} fill="#000000" opacity={0.3} />
            <Stick
              x={attX}
              y={1498 - (attWalking ? Math.abs(Math.sin(t * 0.32)) * 5 : 0)}
              s={1.32}
              look={Art.LOOK_ATTENDANT}
              f={f}
              pose={
                attWalking
                  ? { ...POSE.walk(t, 22, 0.32), face: "shock", la: [12, 22], ra: [52, 28] }
                  : { face: atCockpit ? "shock" : "calm", lean: 4, ra: [lerp(42, 80, pilotTurn), 28], la: [20, 30], talk: Art.talk(f, atCockpit && t < 210) }
              }
            />
            <FoldNote x={noteX} y={noteY + (attWalking ? Math.sin(t * 0.32) * 4 : 0)} rot={attWalking ? -12 : lerp(-12, 8, pilotTurn)} open={0.55} s={0.6} />
          </g>
          {/* foreground aisle seats framing */}
          <path d="M-120 1960 L-120 1480 Q20 1370 96 1470 L60 1960 Z" fill="#07121e" opacity={0.93} />
          <path d="M1200 1960 L1200 1480 Q1056 1372 982 1480 L1020 1960 Z" fill="#07121e" opacity={0.93} />
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.22} />
        </g>
      );
    },
  },
];
