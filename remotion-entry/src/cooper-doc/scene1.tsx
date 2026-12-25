import React from "react";
import {
  POSE,
  Plane,
  Stick,
  clamp01,
  ease,
  easeOut,
  lerp,
  type Shot,
} from "../../../../ai_project/animation/remotion-ai-video/src/viral/engine";
import * as Art from "./art";
import { SHOT_SPECS } from "./timeline";

const at = (n: number): number => SHOT_SPECS[n - 1].start;

const TerminalWindows: React.FC<{ readonly f: number }> = ({ f }) => (
  <g>
    {[0, 1, 2, 3, 4].map((i) => (
      <g key={i}>
        <rect x={70 + i * 196} y={520} width={154} height={620} rx={8} fill="#0a1b2d" stroke="#5e7488" strokeWidth={7} />
        <rect x={82 + i * 196} y={536} width={130} height={588} fill="url(#cd-dusk)" opacity={0.82} />
        <line x1={147 + i * 196} y1={536} x2={147 + i * 196} y2={1124} stroke="#43596c" strokeWidth={4} opacity={0.7} />
        <line x1={82 + i * 196} y1={834} x2={212 + i * 196} y2={834} stroke="#43596c" strokeWidth={4} opacity={0.7} />
        {i % 2 === 0 ? <rect x={94 + i * 196} y={820 + Math.sin(f * 0.04 + i) * 6} width={96} height={120} rx={22} fill="#10283d" opacity={0.45} /> : null}
      </g>
    ))}
  </g>
);

export const scene1Shots = (): Shot[] => [
  // 1 — Portland dusk establishing shot
  {
    at: at(1),
    bg: Art.C.midnight,
    pat: "none",
    cam: { z0: 1.0, z1: 1.1, py0: 10, py1: -26 },
    view: (t, f) => {
      const planeX = 600 + t * 0.18;
      return (
        <g>
          <rect x={-140} y={-120} width={1360} height={2140} fill="url(#cd-dusk)" />
          <Art.Stars f={f} count={26} opacity={0.45} />
          {[0, 1, 2].map((i) => (
            <Art.Cloud key={i} x={120 + i * 430 + Math.sin(f * 0.012 + i) * 22} y={330 + i * 90} s={1.9 - i * 0.2} color="#223956" />
          ))}
          <rect x={-120} y={1120} width={1320} height={800} fill="#07111c" />
          <path d="M-120 1380 L1200 1260 V1960 H-120 Z" fill="#0b1622" />
          <path d="M110 1960 L550 1330 M960 1960 L620 1330" stroke="#263847" strokeWidth={8} opacity={0.7} />
          <path d="M540 1330 L310 1960 M540 1330 L770 1960" stroke="#b08a4f" strokeWidth={3} strokeDasharray="34 38" opacity={0.45} />

          {/* terminal */}
          <g>
            <rect x={30} y={900} width={760} height={360} fill="#091725" stroke="#344c61" strokeWidth={7} />
            <rect x={18} y={872} width={784} height={38} fill="#243b51" stroke="#0a1724" strokeWidth={5} />
            <text x={412} y={1014} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={34} fill={Art.C.amber} letterSpacing={5}>PORTLAND INTERNATIONAL</text>
            {Array.from({ length: 9 }, (_, i) => (
              <rect key={i} x={70 + i * 77} y={1050} width={54} height={104} fill="#d39a4d" opacity={0.56 + 0.15 * Math.sin(f * 0.04 + i)} stroke="#222c36" strokeWidth={4} />
            ))}
            {Array.from({ length: 9 }, (_, i) => (
              <rect key={`b${i}`} x={70 + i * 77} y={1168} width={54} height={54} fill="#b37935" opacity={0.46} stroke="#222c36" strokeWidth={4} />
            ))}
            <rect x={578} y={1050} width={92} height={138} rx={8} fill="#0a1520" stroke={Art.C.amber} strokeWidth={5} />
            <text x={624} y={1118} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={24} fill={Art.C.gold} letterSpacing={2}>GATE</text>
            <text x={624} y={1158} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={40} fill={Art.C.paper}>4</text>
          </g>

          {/* control tower */}
          <g>
            <rect x={664} y={820} width={86} height={470} fill="#132538" stroke="#3b5369" strokeWidth={6} />
            <path d="M630 820 L784 820 L762 704 L652 704 Z" fill="#2a4055" stroke="#0b1724" strokeWidth={6} />
            <rect x={642} y={704} width={130} height={94} rx={10} fill="#21384d" stroke="#7c93a6" strokeWidth={5} />
            {[0, 1, 2, 3].map((i) => (
              <rect key={i} x={654 + i * 29} y={718} width={18} height={58} fill="#f0b65c" opacity={0.6 + 0.3 * Math.sin(f * 0.06 + i)} />
            ))}
            <line x1={707} y1={704} x2={707} y2={650} stroke="#7c93a6" strokeWidth={5} />
            <circle cx={707} cy={646} r={8} fill={Art.C.red} opacity={0.4 + 0.6 * Math.abs(Math.sin(f * 0.12))} />
          </g>

          {/* parked aircraft */}
          <Plane x={planeX} y={1262} s={0.92} rot={-1} gear />
          {/* runway edge + approach lights */}
          {Array.from({ length: 11 }, (_, i) => {
            const p = i / 10;
            const lx = lerp(80, 250, p);
            const ly = lerp(1760, 1340, p);
            const rx = lerp(1000, 840, p);
            const ry = ly;
            const pulse = 0.4 + 0.5 * Math.abs(Math.sin(f * 0.045 + i));
            return (
              <g key={i}>
                <circle cx={lx} cy={ly} r={7 + i * 0.8} fill={Art.C.amber} opacity={pulse} />
                <circle cx={rx} cy={ry} r={7 + i * 0.8} fill={Art.C.amber} opacity={pulse} />
              </g>
            );
          })}
          <path d="M0 1400 Q260 1320 470 1400 M720 1390 Q880 1340 1080 1430" stroke="#5b7184" strokeWidth={5} fill="none" opacity={0.35} />
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-stripes-dark)" opacity={0.25} />
        </g>
      );
    },
  },

  // 2 — Cooper enters the terminal and walks toward the ticket area
  {
    at: at(2),
    bg: "#091624",
    pat: "none",
    cam: { z0: 1.02, z1: 1.06, px0: 35, px1: -42 },
    view: (t, f) => {
      const p = easeOut(clamp01(t / 118));
      const cx = lerp(-70, 432, p);
      const walking = t < 126;
      const bob = walking ? Math.abs(Math.sin(t * 0.28)) * 8 : 0;
      const armSwing = walking ? Math.sin(t * 0.28) * 20 : 0;
      return (
        <g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="#091624" />
          <TerminalWindows f={f} />
          <rect x={-100} y={420} width={130} height={1040} fill="#172b3e" stroke="#3d586e" strokeWidth={7} />
          <rect x={1030} y={420} width={130} height={1040} fill="#172b3e" stroke="#3d586e" strokeWidth={7} />
          <Art.SignBoard x={540} y={320} w={490} h={98} text="TICKET LOBBY" sub="ALL FLIGHTS →" size={42} />
          {/* distant boarding display */}
          <rect x={770} y={520} width={190} height={192} rx={8} fill="#06111b" stroke="#5a7287" strokeWidth={6} />
          {[0, 1, 2, 3].map((i) => (
            <g key={i}>
              <text x={786} y={568 + i * 34} fontFamily={Art.SANS} fontWeight={700} fontSize={19} fill={i === 1 ? Art.C.gold : "#bdc9d2"}>FL {i === 1 ? "305" : i + 110}</text>
              <text x={936} y={568 + i * 34} textAnchor="end" fontFamily={Art.SANS} fontWeight={600} fontSize={17} fill={i === 1 ? Art.C.gold : "#8499aa"}>{i === 1 ? "ON TIME" : "SCHEDULED"}</text>
            </g>
          ))}
          {/* floor */}
          <rect x={-120} y={1398} width={1320} height={620} fill="#0f1d2b" />
          <path d="M-120 1398 H1200" stroke="#6f8596" strokeWidth={7} opacity={0.5} />
          <path d="M200 1398 L-60 1960 M520 1398 L430 1960 M840 1398 L990 1960" stroke="#2e4559" strokeWidth={4} opacity={0.6} />
          <ellipse cx={cx + 30} cy={1404 + bob * 0.2} rx={140} ry={23} fill="#000000" opacity={0.35} />
          {/* clerk at ticket desk */}
          <g>
            <rect x={690} y={1230} width={370} height={180} rx={6} fill="url(#cd-wood)" stroke={Art.C.midnight} strokeWidth={8} />
            <rect x={676} y={1214} width={398} height={28} rx={6} fill="#835b3d" stroke={Art.C.midnight} strokeWidth={6} />
            <text x={842} y={1344} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={27} fill={Art.C.cream} letterSpacing={3}>TICKETS</text>
            <Stick x={826} y={1246} s={1.14} flip={-1} look={Art.LOOK_CLERK} f={f} pose={{ face: "calm", la: [26, 40], ra: [80, 35] }} />
            <rect x={906} y={1120} width={112} height={72} rx={6} fill="#07121c" stroke="#6b8194" strokeWidth={4} />
            <text x={962} y={1150} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={18} fill={Art.C.gold}>TICKET</text>
            <text x={962} y={1176} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={18} fill={Art.C.gold}>COUNTER</text>
          </g>
          {/* Cooper walking with briefcase */}
          <Stick
            x={cx}
            y={1400 - bob}
            s={1.42}
            look={Art.LOOK_COOPER}
            f={f}
            pose={walking ? { ...POSE.walk(t, 24, 0.28), face: "calm", ra: [-8, 12] } : { face: "calm", lean: 2, ra: [12, 16], la: [8, 16] }}
          />
          <g transform={`translate(${cx + 68} ${1178 - bob * 0.5}) rotate(${armSwing * 0.12})`}>
            <Art.Briefcase x={0} y={0} s={0.42} rot={-4} />
          </g>
          {/* passing passenger silhouette */}
          <Stick x={100 - (t % 60) * 4} y={1380} s={1.05} look={Art.LOOK_PASSENGER} f={f} pose={POSE.walk(t + 20, 20, 0.26)} />
          <Art.Rain f={f} opacity={0.1} count={18} />
        </g>
      );
    },
  },

  // 3 — Buying the one-way ticket at the counter
  {
    at: at(3),
    bg: "#0a1826",
    pat: "none",
    cam: { z0: 1.03, z1: 1.12, py0: 10, py1: -18 },
    view: (t, f) => {
      const handoff = easeOut(clamp01((t - 34) / 52));
      const ticketX = lerp(655, 500, handoff);
      const ticketY = lerp(1108, 1126, handoff) - Math.sin(Math.PI * handoff) * 28;
      const ticketRot = lerp(8, -13, handoff);
      const cooperReach = clamp01((t - 22) / 32) * (1 - clamp01((t - 96) / 20) * 0.35);
      const clerkReach = clamp01((t - 14) / 24) * (1 - clamp01((t - 82) / 22) * 0.6);
      return (
        <g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="#0a1826" />
          <rect x={-80} y={0} width={1240} height={760} fill="#0d2032" />
          {/* large terminal window behind the clerk */}
          <rect x={400} y={260} width={910} height={760} rx={8} fill="#081521" stroke="#4e687f" strokeWidth={8} />
          <rect x={420} y={282} width={870} height={718} fill="url(#cd-dusk)" opacity={0.78} />
          <Plane x={830} y={760} s={0.82} gear rot={-2} />
          <line x1={760} y1={282} x2={760} y2={1000} stroke="#334b60" strokeWidth={8} />
          <line x1={1020} y1={282} x2={1020} y2={1000} stroke="#334b60" strokeWidth={8} />
          <Art.SignBoard x={270} y={342} w={390} h={96} text="TICKET COUNTER" size={39} />
          <rect x={-90} y={1290} width={1280} height={680} fill="#102131" />
          <path d="M-90 1290 H1190" stroke="#6f8394" strokeWidth={8} opacity={0.55} />
          {/* desk rail / luggage scale */}
          <rect x={-90} y={1256} width={1280} height={42} fill="#6f5339" stroke={Art.C.midnight} strokeWidth={7} />
          <rect x={-90} y={1298} width={1280} height={360} fill="url(#cd-wood)" stroke={Art.C.midnight} strokeWidth={8} />
          <rect x={520} y={1354} width={132} height={88} rx={8} fill="#b5a17e" stroke={Art.C.midnight} strokeWidth={5} />
          <text x={586} y={1386} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={19} fill={Art.C.midnight}>TICKET</text>
          <text x={586} y={1414} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={19} fill={Art.C.midnight}>STOCK</text>
          <text x={154} y={1442} fontFamily={Art.DISPLAY} fontSize={54} fill={Art.C.cream} opacity={0.55}>PORTLAND</text>
          {/* clerk behind counter */}
          <Stick
            x={748}
            y={1290}
            s={1.45}
            flip={-1}
            look={Art.LOOK_CLERK}
            f={f}
            pose={{ face: t > 62 ? "happy" : "calm", lean: 3, la: [-10 + clerkReach * 78, 22], ra: [24, 30], talk: Art.talk(f, t > 24 && t < 66) }}
          />
          {/* Cooper in front of counter */}
          <Stick
            x={296}
            y={1596}
            s={1.38}
            look={Art.LOOK_COOPER}
            f={f}
            pose={{ face: "calm", lean: 2, ra: [-10 + cooperReach * 86, 20], la: [8, 18], talk: Art.talk(f, t > 22 && t < 70) }}
          />
          <g transform="translate(330 1378)">
            <Art.Briefcase x={0} y={0} s={0.46} rot={3} />
          </g>
          {/* paper ticket transfer */}
          {t > 26 ? (
            <g transform={`translate(${ticketX} ${ticketY}) rotate(${ticketRot}) scale(${0.42 + Math.sin(Math.PI * handoff) * 0.05})`}>
              <Art.Ticket x={0} y={0} s={1} reveal={clamp01((t - 78) / 16)} />
            </g>
          ) : null}
          {/* cash on the desk */}
          {t > 18 && t < 62 ? (
            <g opacity={clamp01((t - 18) / 10) * (1 - clamp01((t - 50) / 12))}>
              <Art.CashBundle x={430} y={1232} s={0.35} rot={-4} />
            </g>
          ) : null}
          <Art.Rain f={f} opacity={0.08} count={16} />
        </g>
      );
    },
  },

  // 4 — Close-up of the ticket with Cooper walking toward the gate
  {
    at: at(4),
    bg: "#07121f",
    pat: "none",
    cam: { z0: 1.07, z1: 1.015, px0: 16, px1: -22 },
    view: (t, f) => {
      const w = ease(clamp01(t / 40));
      const ticketScale = lerp(1.08, 1.2, w) + Math.sin(t * 0.06) * 0.012;
      const reveal = clamp01((t - 12) / 20);
      const walkX = lerp(130, 780, easeOut(clamp01(t / 112)));
      const stepBob = Math.abs(Math.sin(t * 0.27)) * 7;
      return (
        <g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="#07121f" />
          <rect x={-80} y={100} width={1240} height={620} fill="#0e2235" />
          <TerminalWindows f={f} />
          <rect x={-80} y={0} width={1240} height={100} fill="#08131f" />
          <Art.SignBoard x={820} y={280} w={330} h={84} text="GATE 4" sub="FLIGHT 305" size={38} />
          {/* background Cooper walks along the concourse */}
          <g opacity={0.7}>
            <Stick x={walkX} y={1360 - stepBob} s={1.18} look={Art.LOOK_COOPER} f={f} pose={{ ...POSE.walk(t, 24, 0.29), face: "calm", ra: [-8, 12] }} />
            <g transform={`translate(${walkX + 63} ${1360 - stepBob - 225}) rotate(-2)`}>
              <Art.Briefcase x={0} y={0} s={0.36} />
            </g>
          </g>
          <path d="M-80 1292 H1160" stroke="#536b80" strokeWidth={8} opacity={0.55} />
          <rect x={-120} y={1296} width={1320} height={1880} fill="#0b1a29" />
          {/* glow behind ticket */}
          <ellipse cx={540} cy={1000} rx={460} ry={360} fill="#243d54" opacity={0.6} />
          <ellipse cx={540} cy={1000} rx={360} ry={270} fill="url(#cd-spot)" opacity={0.45} />
          {/* ticket held up to camera */}
          <g transform={`translate(540 980) rotate(${lerp(-12, -4, w)}) scale(${ticketScale})`}>
            <Art.Ticket x={0} y={0} s={1} reveal={reveal} />
          </g>
          {/* fingers holding the ticket edges */}
          <g opacity={0.9}>
            <path d="M132 1260 Q104 1180 160 1100" stroke="#0f1a24" strokeWidth={34} strokeLinecap="round" fill="none" />
            <path d="M948 760 Q1010 820 986 890" stroke="#0f1a24" strokeWidth={34} strokeLinecap="round" fill="none" />
          </g>
          <rect x={-120} y={1640} width={1320} height={280} fill="#040b12" opacity={0.5} />
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.22} />
        </g>
      );
    },
  },

  // 5 — Gate 4: ticket check and exit to the plane
  {
    at: at(5),
    bg: "#081521",
    pat: "none",
    cam: { z0: 1.02, z1: 1.05, px0: -18, px1: 28 },
    view: (t, f) => {
      const approach = easeOut(clamp01(t / 50));
      const exit = easeOut(clamp01((t - 92) / 46));
      const cx = t < 86 ? lerp(20, 486, approach) : lerp(486, 1060, exit);
      const walking = t < 54 || t > 92;
      const bob = walking ? Math.abs(Math.sin(t * 0.29)) * 8 : 0;
      const pass = easeOut(clamp01((t - 40) / 26));
      const returning = clamp01((t - 68) / 24);
      const ticketX = t < 68 ? lerp(560, 700, pass) : lerp(700, 610, returning);
      const ticketY = lerp(1120, 1058, pass) - Math.sin(Math.PI * pass) * 28 - returning * 30;
      const ticketRot = lerp(-8, 12, pass) * (1 - returning * 0.7);
      return (
        <g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="#081521" />
          <rect x={-80} y={80} width={1240} height={700} fill="#0c1f31" />
          <TerminalWindows f={f} />
          <rect x={-120} y={900} width={1320} height={1520} fill="#0e1d2c" />
          <path d="M-120 900 H1200" stroke="#61788b" strokeWidth={7} opacity={0.5} />
          <Art.SignBoard x={470} y={272} w={580} h={136} text="GATE 4" sub="FLIGHT 305 — SEATTLE" size={52} />
          {/* flight desk */}
          <g>
            <rect x={590} y={1130} width={330} height={220} rx={8} fill="url(#cd-wood)" stroke={Art.C.midnight} strokeWidth={9} />
            <rect x={580} y={1112} width={350} height={30} rx={6} fill="#865e40" stroke={Art.C.midnight} strokeWidth={6} />
            <text x={755} y={1232} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={26} fill={Art.C.cream} letterSpacing={3}>BOARDING</text>
            <rect x={688} y={1272} width={132} height={58} rx={5} fill="#09141e" stroke="#778c9e" strokeWidth={4} />
            <text x={754} y={1310} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={21} fill={Art.C.gold}>FLIGHT 305</text>
          </g>
          {/* exit door right */}
          <g>
            <rect x={1004} y={870} width={190} height={630} rx={12} fill="#06101a" stroke="#73889b" strokeWidth={9} />
            <rect x={1018} y={886} width={162} height={598} fill="#0a1826" />
            <rect x={1028} y={970} width={142} height={426} rx={8} fill="#040c14" />
            <path d="M1090 1010 H1160" stroke="#2c4256" strokeWidth={8} />
            <text x={1094} y={918} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={23} fill={Art.C.gold} letterSpacing={3}>TO AIRCRAFT</text>
            <rect x={1114} y={1150} width={22} height={92} rx={4} fill="#9fb0bc" />
          </g>
          {/* waiting chairs */}
          <g opacity={0.8}>
            {[0, 1, 2, 3].map((i) => (
              <g key={i}>
                <rect x={70 + i * 94} y={1288} width={74} height={94} rx={14} fill="#223c55" stroke="#09131f" strokeWidth={6} />
                <rect x={70 + i * 94} y={1378} width={74} height={20} rx={6} fill="#152a3d" />
                <line x1={80 + i * 94} y1={1398} x2={80 + i * 94} y2={1470} stroke="#09131f" strokeWidth={8} />
                <line x1={134 + i * 94} y1={1398} x2={134 + i * 94} y2={1470} stroke="#09131f" strokeWidth={8} />
              </g>
            ))}
          </g>
          {/* gate attendant */}
          <Stick
            x={710}
            y={1464}
            s={1.28}
            flip={-1}
            look={Art.LOOK_ATTENDANT}
            f={f}
            pose={{ face: t > 76 ? "calm" : "happy", lean: 3, la: [-8 + clamp01((t - 38) / 28) * 78, 20], ra: [18, 30], talk: Art.talk(f, t > 40 && t < 76) }}
          />
          {/* Cooper */}
          <Stick
            x={cx}
            y={1530 - bob}
            s={1.36}
            look={Art.LOOK_COOPER}
            f={f}
            pose={
              t > 54 && t < 92
                ? { face: "calm", lean: 1, ra: [72, 18], la: [10, 18] }
                : { ...POSE.walk(t, 24, 0.29), face: "calm", ra: t < 54 ? [-8, 12] : [10, 16] }
            }
          />
          <g transform={`translate(${cx + 70} ${1364 - bob}) rotate(${walking ? Math.sin(t * 0.29) * 2.4 : 0})`} opacity={t > 130 ? 1 - clamp01((t - 130) / 14) : 1}>
            <Art.Briefcase x={0} y={0} s={0.43} />
          </g>
          {t > 38 && t < 96 ? (
            <g transform={`translate(${ticketX} ${ticketY}) rotate(${ticketRot}) scale(0.28)`}>
              <Art.Ticket x={0} y={0} s={1} />
            </g>
          ) : null}
          {/* departure board bars */}
          <rect x={120} y={1100} width={200} height={150} rx={8} fill="#06111b" stroke="#5a7287" strokeWidth={6} />
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <rect x={138} y={1122 + i * 36} width={164} height={10} rx={4} fill={i === 0 ? Art.C.amber : "#6d8192"} opacity={i === 0 ? 0.8 : 0.5} />
              <rect x={138} y={1138 + i * 36} width={104} height={6} rx={3} fill="#516678" opacity={0.5} />
            </g>
          ))}
          <Art.Rain f={f} opacity={0.08} count={14} />
        </g>
      );
    },
  },

  // 6 — Cooper climbs the boarding stairs into the plane
  {
    at: at(6),
    bg: "#07111d",
    pat: "none",
    cam: { z0: 1.03, z1: 1.14, px0: 14, py0: 54, py1: -20 },
    view: (t, f) => {
      const climb = clamp01(t / 92);
      const cx = lerp(300, 704, easeOut(climb));
      const cy = lerp(1570, 996, easeOut(climb));
      const step = Math.sin(climb * Math.PI * 9);
      const fading = 1 - clamp01((t - 92) / 16);
      return (
        <g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-dusk)" />
          <Art.Stars f={f} count={18} opacity={0.38} />
          <Art.Cloud key={0} x={210 + Math.sin(f * 0.01) * 24} y={300} s={2.1} color="#263d57" />
          <Art.Cloud key={1} x={780 + Math.sin(f * 0.012 + 2) * 24} y={400} s={1.5} color="#223852" />
          <rect x={-120} y={1260} width={1320} height={760} fill="#09141f" />
          <path d="M-120 1260 H1200" stroke="#394f63" strokeWidth={8} opacity={0.5} />
          {Array.from({ length: 10 }, (_, i) => (
            <circle key={i} cx={70 + i * 110} cy={1320 + (i % 3) * 18} r={7} fill={Art.C.amber} opacity={0.35 + 0.55 * Math.abs(Math.sin(f * 0.04 + i))} />
          ))}
          <Art.Rain f={f} opacity={0.16} count={22} />
          {/* aircraft fuselage */}
          <Plane x={650} y={968} s={1.12} rot={0} gear />
          {/* open cabin door */}
          <g>
            <rect x={694} y={914} width={112} height={166} rx={20} fill="#07111a" stroke="#aab8c3" strokeWidth={8} />
            <rect x={706} y={930} width={88} height={136} rx={14} fill="#d59d51" opacity={0.48 + 0.12 * Math.sin(f * 0.08)} />
            <text x={804} y={882} fontFamily={Art.SANS} fontWeight={800} fontSize={21} fill={Art.C.paper} letterSpacing={2}>FLIGHT 305</text>
            <line x1={890} y1={914} x2={960} y2={914} stroke="#b7c4cc" strokeWidth={5} />
            <path d="M930 890 Q960 914 930 938" fill="none" stroke="#b7c4cc" strokeWidth={6} />
          </g>
          {/* boarding stairs: steps */}
          {Array.from({ length: 12 }, (_, i) => {
            const p = i / 11;
            const sx = lerp(248, 700, p);
            const sy = lerp(1580, 1084, p);
            return (
              <g key={i}>
                <line x1={sx} y1={sy} x2={sx + 118} y2={sy} stroke="#a8b7c1" strokeWidth={8} strokeLinecap="round" />
                <line x1={sx + 112} y1={sy} x2={sx + 112} y2={sy + 34} stroke="#546a7c" strokeWidth={5} />
                <line x1={sx} y1={sy - 58} x2={sx + 116} y2={sy - 58} stroke="#7e919f" strokeWidth={5} opacity={0.8} />
                <line x1={sx} y1={sy - 58} x2={sx} y2={sy} stroke="#7e919f" strokeWidth={4} opacity={0.8} />
              </g>
            );
          })}
          <line x1={268} y1={1492} x2={690} y2={1000} stroke="#d1dce2" strokeWidth={5} opacity={0.55} />
          <line x1={344} y1={1608} x2={784} y2={1110} stroke="#d1dce2" strokeWidth={5} opacity={0.55} />
          {t < 96 ? (
            <g opacity={fading}>
              <Stick
                x={cx}
                y={cy - Math.abs(step) * 6}
                s={lerp(1.3, 1.12, climb)}
                look={Art.LOOK_COOPER}
                f={f}
                pose={{ ...POSE.walk(t, 22, 0.3), face: "calm", ra: [-12, 10] }}
              />
              <g transform={`translate(${cx + 48} ${cy - Math.abs(step) * 6 - 198 * lerp(1.3, 1.12, climb)}) rotate(4)`}>
                <Art.Briefcase x={0} y={0} s={lerp(0.44, 0.38, climb)} />
              </g>
            </g>
          ) : null}
          {/* ground crew silhouette */}
          <Stick x={950} y={1430} s={1.05} flip={-1} look={Art.LOOK_PASSENGER_C} f={f} pose={{ face: "calm", la: [20, 30], ra: [14, 24] }} />
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-stripes-dark)" opacity={0.3} />
        </g>
      );
    },
  },

  // 7 — Takeoff at dusk
  {
    at: at(7),
    bg: "#060f1a",
    pat: "none",
    cam: { z0: 1.035, z1: 1.07, px0: 10, px1: -24, py0: 14, py1: -28 },
    view: (t, f) => {
      const p = easeOut(clamp01(t / 88));
      const planeX = lerp(210, 760, p);
      const planeY = lerp(1260, 828, p);
      const planeS = lerp(0.95, 0.7, p);
      const planeRot = lerp(-1, -9, p);
      const lift = p > 0.42;
      return (
        <g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-dusk)" />
          <Art.Stars f={f} count={22} opacity={0.35} />
          {[0, 1, 2].map((i) => (
            <Art.Cloud key={i} x={-40 + i * 420 + t * 1.4} y={420 + i * 120} s={2.3 - i * 0.2} color="#233b54" />
          ))}
          {/* distant skyline/terminal */}
          <rect x={-120} y={1230} width={1320} height={800} fill="#07111c" />
          <g opacity={0.65}>
            <rect x={-40} y={1190} width={240} height={190} fill="#0a1826" />
            <rect x={20} y={1120} width={110} height={260} fill="#0c1d2d" />
            {Array.from({ length: 8 }, (_, i) => <rect key={i} x={34 + i * 24} y={1150 + (i % 3) * 12} width={10} height={14} fill={Art.C.gold} opacity={0.6} />)}
            <line x1={240} y1={1320} x2={240} y2={1140} stroke="#31506a" strokeWidth={8} />
            <circle cx={240} cy={1136} r={11} fill={Art.C.red} opacity={0.5 + 0.5 * Math.abs(Math.sin(f * 0.12))} />
          </g>
          {/* runway in perspective */}
          <path d="M-120 1400 L1200 1320 V1660 L-120 2060 Z" fill="#0b1622" />
          <path d="M548 1316 L230 2040 M548 1316 L866 2040" stroke="#c59d58" strokeWidth={4} strokeDasharray="38 42" opacity={0.45} />
          <path d="M-120 1338 H1200" stroke="#475e72" strokeWidth={8} opacity={0.5} />
          {Array.from({ length: 13 }, (_, i) => {
            const x = lerp(60, 1010, i / 12);
            const y = lerp(1400, 1330, i / 12);
            return <circle key={i} cx={x} cy={y + 4} r={8} fill={Art.C.amber} opacity={0.4 + 0.6 * Math.abs(Math.sin(f * 0.05 + i))} />;
          })}
          <Plane x={planeX} y={planeY} s={planeS} rot={planeRot} gear={!lift} />
          {p > 0.22 ? (
            <g opacity={(1 - p * 0.65) * 0.5}>
              <path d={`M${planeX - 300} ${planeY + 34} q-140 20 -240 6`} fill="none" stroke="#cdd9df" strokeWidth={12} strokeLinecap="round" opacity={0.5} />
              <path d={`M${planeX - 260} ${planeY + 64} q-150 26 -270 14`} fill="none" stroke="#9eb2c0" strokeWidth={8} strokeLinecap="round" opacity={0.35} />
            </g>
          ) : null}
          {p > 0.56 ? (
            <g opacity={clamp01((p - 0.56) / 0.2)}>
              <line x1={planeX - 350} y1={planeY + 112} x2={planeX - 520} y2={planeY + 158} stroke="#d8e3e8" strokeWidth={4} opacity={0.35} />
              <line x1={planeX - 340} y1={planeY + 138} x2={planeX - 480} y2={planeY + 190} stroke="#d8e3e8" strokeWidth={3} opacity={0.25} />
            </g>
          ) : null}
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-stripes-dark)" opacity={0.18} />
        </g>
      );
    },
  },
];
