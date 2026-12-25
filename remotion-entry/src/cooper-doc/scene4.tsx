import React from "react";
import {
  POSE,
  Plane,
  Stick,
  clamp01,
  easeOut,
  lerp,
  type Look,
  type Shot,
} from "../../../../ai_project/animation/remotion-ai-video/src/viral/engine";
import * as Art from "./art";
import { SHOT_SPECS } from "./timeline";

const at = (n: number): number => SHOT_SPECS[n - 1].start;

const Torch: React.FC<{ readonly x: number; readonly y: number; readonly f: number; readonly angle: number; readonly len?: number; readonly opacity?: number }> = ({
  x,
  y,
  f,
  angle,
  len = 320,
  opacity = 0.17,
}) => {
  const sweep = angle + Math.sin(f * 0.055) * 10;
  return (
    <g transform={`translate(${x} ${y}) rotate(${sweep})`} opacity={opacity}>
      <path d={`M0 0 L${len} -46 L${len} 64 Z`} fill="#fff1c6" />
      <ellipse cx={len} cy={9} rx={38} ry={58} fill="#fff5d6" opacity={0.45} />
      <rect x={-20} y={-11} width={30} height={22} rx={7} fill="#0b1722" stroke="#b2c0ca" strokeWidth={4} />
    </g>
  );
};

const Overcast: React.FC<{ readonly f: number }> = ({ f }) => (
  <g>
    <rect x={-120} y={-120} width={1320} height={1400} fill="url(#cd-overcast)" />
    {[0, 1, 2, 3].map((i) => (
      <Art.Cloud key={i} x={110 + i * 310 + Math.sin(f * 0.012 + i) * 22} y={290 + (i % 2) * 120} s={2.0 - i * 0.15} color="#c3ccd0" />
    ))}
    <rect x={-120} y={-120} width={1320} height={900} fill="#1a2938" opacity={0.18} />
  </g>
);

const PNWMap: React.FC<{ readonly f: number; readonly t: number }> = ({ f, t }) => {
  const pin = easeOut(clamp01((t - 22) / 28));
  const route = easeOut(clamp01((t - 38) / 44));
  const leads = clamp01((t - 62) / 24);
  return (
    <g>
      <rect x={48} y={426} width={674} height={756} rx={14} fill="#0a1620" opacity={0.65} transform="translate(10 12)" />
      <rect x={48} y={426} width={674} height={756} rx={14} fill="#d6c9ad" stroke="#16283a" strokeWidth={10} />
      <rect x={48} y={426} width={674} height={90} rx={14} fill="#13263a" />
      <text x={78} y={486} fontFamily={Art.DISPLAY} fontSize={48} fill={Art.C.gold} letterSpacing={4}>NORJAK</text>
      <text x={310} y={462} fontFamily={Art.SANS} fontWeight={700} fontSize={16} fill={Art.C.cream} letterSpacing={2}>FEDERAL INVESTIGATION</text>
      <text x={310} y={486} fontFamily={Art.SANS} fontWeight={600} fontSize={15} fill="#a9bdc8" letterSpacing={2}>D.B. COOPER / FLIGHT 305</text>
      {/* ocean */}
      <path d="M60 516 H148 Q108 600 142 700 Q112 802 146 886 Q104 978 140 1060 L60 1170 Z" fill="#6f8fa3" opacity={0.75} />
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M76 ${580 + i * 110} q26 -12 46 0`} stroke="#c4d4dc" strokeWidth={4} fill="none" opacity={0.55} />
      ))}
      {/* simplified state shapes */}
      <path d="M148 524 H520 V610 L488 620 L500 716 H332 V760 H148 Z" fill="#c9bc9c" stroke="#5d5545" strokeWidth={4} />
      <path d="M148 760 H332 V716 H500 L488 996 H300 L214 970 L148 906 Z" fill="#d4c7aa" stroke="#5d5545" strokeWidth={4} />
      <path d="M520 524 H574 L606 602 L582 668 L614 730 L590 888 L540 962 L488 996 L500 716 L488 620 L520 610 Z" fill="#c3b596" stroke="#5d5545" strokeWidth={4} />
      <path d="M214 970 L300 996 L360 1018 L344 1088 L300 1140 L160 1128 L140 1060 L148 906 Z" fill="#c6b99a" stroke="#5d5545" strokeWidth={4} />
      <path d="M360 1018 L590 888 L610 960 L544 1102 L486 1160 L392 1146 L344 1088 Z" fill="#d0c3a5" stroke="#5d5545" strokeWidth={4} />
      <text x={300} y={720} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={23} fill="#4e4a3e" letterSpacing={3}>WASHINGTON</text>
      <text x={294} y={876} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={30} fill="#4e4a3e" letterSpacing={3}>OREGON</text>
      <text x={554} y={792} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={24} fill="#4e4a3e" transform="rotate(90 554 792)" letterSpacing={3}>IDAHO</text>
      <text x={238} y={1066} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={20} fill="#4e4a3e" letterSpacing={2}>CALIF</text>
      <text x={486} y={1062} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={20} fill="#4e4a3e" letterSpacing={2}>NEVADA</text>
      {/* Columbia River */}
      <path d="M142 842 Q218 808 290 836 T438 826 T500 868" stroke="#467f9a" strokeWidth={9} fill="none" opacity={0.85} />
      <text x={256} y={788} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={16} fill="#2f6784" letterSpacing={1.5}>COLUMBIA RIVER</text>
      {/* city dots */}
      {[
        { x: 208, y: 650, name: "PORTLAND" },
        { x: 280, y: 586, name: "SEATTLE" },
        { x: 410, y: 802, name: "RENO" },
      ].map((c, i) => (
        <g key={c.name} opacity={clamp01(pin * 1.5 - i * 0.1)}>
          <circle cx={c.x} cy={c.y} r={9} fill="#1d3145" stroke="#f3e7ce" strokeWidth={3} />
          <text x={c.x + 16} y={c.y + 6} fontFamily={Art.SANS} fontWeight={800} fontSize={18} fill="#1c2c3a" letterSpacing={1.2}>{c.name}</text>
        </g>
      ))}
      {/* route */}
      <path d="M208 650 Q274 542 280 586 Q360 650 410 690 T410 802" pathLength={1} stroke={Art.C.crimson} strokeWidth={7} strokeDasharray={`${route} 1`} fill="none" />
      {route > 0.2 ? <path d="M400 790 L412 802 L424 786" stroke={Art.C.crimson} strokeWidth={7} fill="none" opacity={route} /> : null}
      {/* red pins and strings */}
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const px = [172, 348, 452, 534, 302, 588][i];
        const py = [704, 720, 630, 850, 928, 740][i];
        const visible = clamp01((leads * 6.5 - i) / 1.2);
        return (
          <g key={i} opacity={visible} transform={`translate(${px} ${py}) scale(${0.6 + visible * 0.4})`}>
            <circle cx={0} cy={0} r={13} fill={i % 2 === 0 ? Art.C.red : Art.C.amber} stroke="#101c27" strokeWidth={4} />
            <circle cx={0} cy={0} r={4} fill="#f6ead2" />
            <path d="M0 -13 Q16 -46 30 -38" stroke={Art.C.crimson} strokeWidth={3} fill="none" opacity={0.7} />
            <rect x={24} y={-48} width={46} height={26} rx={3} fill="#efe2c4" stroke="#756c5c" strokeWidth={2} />
          </g>
        );
      })}
      <path d="M172 704 L348 720 L452 630 L534 850 L302 928" stroke={Art.C.crimson} strokeWidth={3} fill="none" opacity={0.5 * leads} />
      {/* tape corners */}
      <rect x={62} y={440} width={56} height={18} fill="#d8b25c" opacity={0.6} transform="rotate(-24 90 449)" />
      <rect x={646} y={440} width={56} height={18} fill="#d8b25c" opacity={0.6} transform="rotate(22 674 449)" />
      <rect x={62} y={1146} width={56} height={18} fill="#d8b25c" opacity={0.6} transform="rotate(23 90 1155)" />
      <rect x={646} y={1146} width={56} height={18} fill="#d8b25c" opacity={0.6} transform="rotate(-22 674 1155)" />
      <circle cx={690} cy={1112} r={10 + Math.sin(f * 0.08) * 2} fill={Art.C.amber} opacity={0.75} />
    </g>
  );
};

const QuestionCard: React.FC<{ readonly x: number; readonly y: number; readonly s?: number; readonly rot?: number }> = ({ x, y, s = 1, rot = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <rect x={-108} y={-108} width={216} height={216} rx={12} fill="#000000" opacity={0.28} transform="translate(10 12)" />
    <rect x={-108} y={-108} width={216} height={216} rx={12} fill="#efd06e" stroke="#16283a" strokeWidth={8} />
    <text x={0} y={58} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={190} fill="#16283a">?</text>
    <rect x={-108} y={-108} width={216} height={30} rx={10} fill="#d2ae4c" opacity={0.7} />
  </g>
);

export const scene4Shots = (): Shot[] => [
  // 22 — Reno airfield: pilots and agents converge on the parked aircraft
  {
    at: at(22),
    bg: "#050d18",
    pat: "none",
    cam: { z0: 1.03, z1: 1.12, px0: 22, px1: -18, py0: 8, py1: -10 },
    view: (t, f) => {
      const p = easeOut(clamp01(t / 92));
      const aX = lerp(1110, 744, p);
      const bX = lerp(1220, 868, p);
      const p1X = lerp(488, 344, p);
      const p2X = lerp(574, 430, p);
      const walkA = Math.abs(Math.sin(t * 0.34)) * 7;
      const walkB = Math.abs(Math.sin(t * 0.3 + 1)) * 6;
      return (
        <g>
          <rect x={-120} y={-120} width={1320} height={2140} fill="url(#cd-night)" />
          <Art.Stars f={f} count={26} opacity={0.48} />
          <circle cx={842} cy={340} r={72} fill="#c8d3d6" opacity={0.6} />
          <circle cx={872} cy={314} r={68} fill="#081524" />
          <path d="M-120 1190 L120 1084 L280 1168 L470 1056 L670 1164 L830 1082 L1200 1210 V1380 H-120 Z" fill="#07131f" />
          {/* far hangar */}
          <g>
            <rect x={630} y={968} width={430} height={330} fill="#0b1a29" stroke="#294156" strokeWidth={7} />
            <path d="M610 968 Q845 880 1080 968 Z" fill="#132a3d" stroke="#476176" strokeWidth={6} />
            <rect x={672} y={1074} width={346} height={224} fill="#07131f" stroke="#354d62" strokeWidth={5} />
            {[0, 1, 2, 3, 4].map((i) => (
              <line key={i} x1={716 + i * 66} y1={1074} x2={716 + i * 66} y2={1298} stroke="#2b4054" strokeWidth={4} />
            ))}
            <Art.SignBoard x={836} y={1018} w={310} h={72} text="RENO AIRFIELD" size={31} border={Art.C.cream} fill="#0d1d2d" />
            <rect x={700} y={1164} width={74} height={82} fill="#d59d51" opacity={0.38 + 0.1 * Math.sin(f * 0.06)} />
          </g>
          {/* tarmac */}
          <rect x={-120} y={1290} width={1320} height={760} fill="#0a1520" />
          <path d="M-120 1290 H1200" stroke="#3e566b" strokeWidth={8} opacity={0.55} />
          <path d="M140 1960 L360 1290 M920 1960 L760 1290" stroke="#c59d58" strokeWidth={4} strokeDasharray="34 42" opacity={0.33} />
          {Array.from({ length: 13 }, (_, i) => (
            <g key={i}>
              <rect x={-40 + i * 92} y={1302} width={50} height={9} rx={4} fill="#b7c6cf" opacity={0.16} />
              <circle cx={-30 + i * 95} cy={1270} r={6} fill={i % 3 === 0 ? Art.C.amber : Art.C.blue} opacity={0.4 + 0.5 * Math.abs(Math.sin(f * 0.05 + i))} />
            </g>
          ))}
          {/* parked aircraft with open door */}
          <Plane x={298} y={1030 + Math.sin(f * 0.04) * 1.5} s={1.06} gear />
          <g>
            <rect x={342} y={986} width={112} height={164} rx={20} fill="#f0b35d" opacity={0.52 + 0.1 * Math.sin(f * 0.06)} />
            <rect x={342} y={986} width={112} height={164} rx={20} fill="none" stroke="#aebbc5" strokeWidth={8} />
            <rect x={454} y={1008} width={62} height={122} rx={10} fill="#0c1a27" opacity={0.85} />
          </g>
          <ellipse cx={298} cy={1230} rx={280} ry={26} fill="#000000" opacity={0.35} />
          {/* agents arriving from right, flashlights sweeping toward aircraft */}
          <Torch x={aX - 36} y={1394 - walkA} f={f} angle={172} len={360} opacity={0.18} />
          <Torch x={bX - 28} y={1362 - walkB} f={f} angle={178} len={300} opacity={0.13} />
          <Stick
            x={aX}
            y={1590 - walkA}
            s={1.32}
            flip={-1}
            look={Art.LOOK_AGENT_A}
            f={f}
            pose={{ ...POSE.walk(t, 22, 0.3), face: "calm", ra: [70, 16], la: [12, 22] }}
          />
          <Stick
            x={bX}
            y={1562 - walkB}
            s={1.28}
            flip={-1}
            look={Art.LOOK_AGENT_B}
            f={f}
            pose={{ ...POSE.walk(t + 18, 20, 0.28), face: "calm", ra: [62, 24], la: [26, 34] }}
          />
          {/* notebook on second agent */}
          <rect x={bX - 108} y={1322 - walkB} width={58} height={76} rx={5} fill={Art.C.paper} stroke={Art.C.midnight} strokeWidth={5} transform={`rotate(-12 ${bX - 78} ${1360 - walkB})`} />
          {/* two pilots walking out from the aircraft */}
          <Stick
            x={p1X}
            y={1518}
            s={1.2}
            flip={-1}
            look={Art.LOOK_PILOT}
            f={f}
            pose={{ ...POSE.walk(t + 30, 20, 0.29), face: "calm", la: [14, 22], ra: [-4, 16] }}
          />
          <Stick
            x={p2X}
            y={1488}
            s={1.14}
            flip={-1}
            look={Art.LOOK_PILOT}
            f={f}
            pose={{ ...POSE.walk(t + 54, 19, 0.27), face: "calm", la: [10, 22], ra: [36, 34] }}
          />
          {/* small stair / ramp */}
          <path d="M430 1280 L620 1280 L594 1334 L458 1334 Z" fill="#1b3043" stroke="#60788c" strokeWidth={5} />
          <Art.Rain f={f} opacity={0.14} count={18} />
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.24} />
        </g>
      );
    },
  },

  // 23 — Agents arrive at the overcast treeline
  {
    at: at(23),
    bg: "#263643",
    pat: "none",
    cam: { z0: 1.02, z1: 1.08, px0: 34, px1: -20, py0: 4, py1: -8 },
    view: (t, f) => {
      const p = easeOut(clamp01(t / 82));
      const leadX = lerp(-30, 418, p);
      const secondX = lerp(-160, 286, p);
      const stop = t > 82;
      const bob = (on: boolean, ph: number) => (on ? Math.abs(Math.sin(t * 0.3 + ph)) * 6 : 0);
      return (
        <g>
          <Overcast f={f} />
          <path d="M-120 1020 Q180 904 420 982 T860 930 T1200 1004 V1320 H-120 Z" fill="#334956" opacity={0.7} />
          <Art.ForestLayer f={f} y={1210} scale={1.28} color="#173835" count={12} drift={10} opacity={0.85} />
          <Art.FogBand y={1030} h={260} opacity={0.5} />
          <Art.ForestLayer f={f} y={1408} scale={1.74} color="#0e2a2b" count={10} drift={6} />
          <Art.FogBand y={1220} h={260} opacity={0.45} />
          {/* meadow / muddy ground */}
          <rect x={-120} y={1360} width={1320} height={720} fill="#3d4c45" />
          <path d="M-120 1360 H1200" stroke="#88968a" strokeWidth={6} opacity={0.45} />
          <path d="M-120 1490 Q230 1400 500 1470 T1200 1440 V2000 H-120 Z" fill="#2f3d36" />
          {Array.from({ length: 24 }, (_, i) => {
            const x = -40 + i * 48 + ((i * 37) % 31);
            const y = 1390 + ((i * 61) % 360);
            const h = 28 + (i % 4) * 12;
            return <path key={i} d={`M${x} ${y} q${(i % 2 ? 1 : -1) * 8} ${-h * 0.6} ${(i % 2 ? 1 : -1) * 14} ${-h}`} stroke="#63775f" strokeWidth={4} fill="none" opacity={0.65} />;
          })}
          <Art.ForestLayer f={f} y={1960} scale={2.4} color="#061414" count={6} drift={2} />
          {/* agents arriving with notebooks and evidence bag */}
          <Stick
            x={leadX}
            y={1578 - bob(!stop, 0)}
            s={1.36}
            look={Art.LOOK_AGENT_A}
            f={f}
            pose={!stop ? { ...POSE.walk(t, 22, 0.29), face: "calm", ra: [58, 22], la: [10, 24] } : { face: "calm", lean: 4, ra: [72, 14], la: [16, 26] }}
          />
          <g transform={`translate(${leadX + 82} ${1370 - bob(!stop, 0)}) rotate(${stop ? 6 : -10})`}>
            <rect x={-36} y={-48} width={72} height={96} rx={6} fill={Art.C.paper} stroke={Art.C.midnight} strokeWidth={6} />
            <path d="M-20 -24 H20 M-20 0 H18 M-20 24 H10" stroke="#6b6353" strokeWidth={5} strokeLinecap="round" />
          </g>
          <Stick
            x={secondX}
            y={1548 - bob(!stop, 1.2)}
            s={1.3}
            look={Art.LOOK_AGENT_B}
            f={f}
            pose={!stop ? { ...POSE.walk(t + 20, 20, 0.27), face: "calm", la: [52, 24], ra: [8, 22] } : { face: "calm", lean: 8, la: [44, 36], ra: [26, 30] }}
          />
          {/* evidence kit in second agent's hand */}
          <g transform={`translate(${secondX - 60} ${1428 - bob(!stop, 1.2)}) rotate(-8)`}>
            <rect x={-44} y={-30} width={88} height={72} rx={8} fill="#6f5340" stroke={Art.C.midnight} strokeWidth={6} />
            <path d="M-22 -30 V-46 Q0 -58 22 -46 V-30" fill="none" stroke={Art.C.midnight} strokeWidth={6} />
            <rect x={-26} y={-6} width={52} height={22} rx={3} fill={Art.C.paper} />
          </g>
          {/* scene marker flag at treeline */}
          <line x1={738} y1={1170} x2={738} y2={1430} stroke="#d9d2bd" strokeWidth={5} />
          <path d="M738 1170 L806 1192 L738 1216 Z" fill={Art.C.gold} stroke={Art.C.midnight} strokeWidth={4} />
          <Art.Rain f={f} opacity={0.2} count={22} />
        </g>
      );
    },
  },

  // 24 — Search line sweeps through the dense forest
  {
    at: at(24),
    bg: "#102420",
    pat: "none",
    cam: { z0: 1.02, z1: 1.06, px0: -20, px1: 18 },
    view: (t, f) => {
      const row = (i: number) => {
        const x = -310 + t * 2.5 + i * 238;
        const depth = i / 4;
        const y = lerp(1610, 1390, depth) + ((i * 17) % 26);
        const s = lerp(1.3, 0.96, depth);
        const look: Look = i % 3 === 0 ? Art.LOOK_AGENT_A : i % 3 === 1 ? Art.LOOK_AGENT_B : Art.LOOK_PILOT;
        return { x, y, s, look, bob: Math.abs(Math.sin(t * 0.25 + i * 0.9)) * (5 + (i % 2) * 2) };
      };
      return (
        <g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="#16302e" />
          <rect x={-120} y={-120} width={1320} height={900} fill="#34505a" />
          <path d="M-120 760 Q260 640 520 720 T1200 680 V1100 H-120 Z" fill="#1c3a39" />
          <Art.FogBand y={700} h={380} opacity={0.42} />
          <Art.ForestLayer f={f} y={1280} scale={1.55} color="#153b36" count={13} drift={10} />
          <Art.FogBand y={1050} h={300} opacity={0.45} />
          <Art.ForestLayer f={f} y={1520} scale={2.0} color="#0d2c2a" count={10} drift={6} />
          <rect x={-120} y={1580} width={1320} height={540} fill="#17342f" />
          <path d="M-120 1580 H1200" stroke="#65847a" strokeWidth={5} opacity={0.4} />
          <Art.FogBand y={1470} h={300} opacity={0.38} />
          {/* searchers in staggered depth rows */}
          {[4, 3, 2, 1, 0].map((i) => {
            const r = row(i);
            const searching = i % 2 === 0;
            return (
              <g key={i} opacity={lerp(0.84, 1, i / 4)}>
                <ellipse cx={r.x} cy={r.y + 4} rx={76 * r.s} ry={12} fill="#000000" opacity={0.28} />
                <Stick
                  x={r.x}
                  y={r.y - r.bob}
                  s={r.s}
                  look={r.look}
                  f={f}
                  pose={{
                    ...POSE.walk(t + i * 24, 22, 0.25),
                    face: "calm",
                    lean: 12,
                    ra: searching ? [78, 18] : [40, 34],
                    la: searching ? [28, 34] : [62, 16],
                    talk: 0,
                  }}
                />
                {searching ? (
                  <Torch x={r.x + 56 * r.s} y={r.y - 286 * r.s} f={f + i * 20} angle={84} len={180 * r.s} opacity={0.13} />
                ) : (
                  <line x1={r.x + 58 * r.s} y1={r.y - 322 * r.s} x2={r.x + 78 * r.s} y2={r.y - 6} stroke="#6d5a42" strokeWidth={7 * r.s} opacity={0.85} />
                )}
              </g>
            );
          })}
          {/* forest-floor markers passed by the line */}
          <g opacity={clamp01((t - 28) / 20)} transform="translate(250 1588) scale(0.78)">
            <Art.EvidenceMarker x={0} y={0} n={1} />
          </g>
          <g opacity={clamp01((t - 86) / 20)} transform="translate(796 1568) scale(0.72)">
            <Art.EvidenceMarker x={0} y={0} n={2} />
          </g>
          <Art.FogBand y={1710} h={260} opacity={0.35} />
          {/* sliding foreground trunks establish the side-tracking camera */}
          {[0, 1, 2, 3, 4].map((i) => {
            const x = ((i * 340 - t * 3.4) % 1700 + 1700) % 1700 - 300;
            return (
              <g key={i}>
                <rect x={x} y={-120} width={76 + (i % 2) * 34} height={2200} fill="#061311" />
                <path d={`M${x + 18} 300 q${i % 2 ? 42 : -42} 180 8 420`} stroke="#0b211e" strokeWidth={16} fill="none" />
                <path d={`M${x + 84} 300 q${i % 2 ? -78 : 80} 210 -18 560`} stroke="#071715" strokeWidth={12} fill="none" />
                <path d={`M${x + 60} 1300 q${i % 2 ? -54 : 68} 190 -20 480`} stroke="#071715" strokeWidth={13} fill="none" />
              </g>
            );
          })}
          <Art.Rain f={f} opacity={0.22} count={24} />
        </g>
      );
    },
  },

  // 25 — Evidence marker: a crouched agent points and a second photographs
  {
    at: at(25),
    bg: "#11251f",
    pat: "none",
    cam: { z0: 1.05, z1: 1.17, px0: 22, px1: -16, py0: 14, py1: -10 },
    view: (t, f) => {
      const point = easeOut(clamp01((t - 18) / 30));
      const flashA = Math.max(0, 1 - Math.abs(t - 64) / 6);
      const flashB = Math.max(0, 1 - Math.abs(t - 104) / 6);
      const flash = Math.max(flashA, flashB);
      const wave = Math.sin(f * 0.13) * 1.5;
      return (
        <g>
          <rect x={-120} y={-120} width={1320} height={1200} fill="#1e3936" />
          <Art.ForestLayer f={f} y={760} scale={1.75} color="#0e2c2a" count={12} drift={4} opacity={0.78} />
          <Art.FogBand y={720} h={440} opacity={0.34} />
          <path d="M-120 1020 Q180 932 470 1010 T1200 982 V1960 H-120 Z" fill="#263d33" />
          {/* forest floor debris */}
          {Array.from({ length: 32 }, (_, i) => {
            const x = ((i * 181) % 1160) - 60;
            const y = 1110 + ((i * 97) % 610);
            const rot = (i * 37) % 180;
            return (
              <g key={i} transform={`translate(${x} ${y}) rotate(${rot})`} opacity={0.55 + (i % 3) * 0.1}>
                <ellipse cx={0} cy={0} rx={18 + (i % 4) * 8} ry={7 + (i % 3) * 3} fill={i % 3 === 0 ? "#6c5a3d" : i % 3 === 1 ? "#3c5641" : "#7d6844"} />
                <line x1={-12} y1={0} x2={12} y2={0} stroke="#243a2e" strokeWidth={3} />
              </g>
            );
          })}
          {/* low fog / ground shadow */}
          <ellipse cx={610} cy={1420} rx={330} ry={62} fill="#0a1714" opacity={0.36} />
          {/* evidence: torn parachute strap / cloth + marker */}
          <g transform="translate(604 1378) rotate(-14)">
            <path d="M-112 0 Q-48 -38 24 -6 T116 12 L104 36 Q34 16 -26 40 T-104 26 Z" fill="#b9b29c" stroke="#17251f" strokeWidth={6} />
            <path d="M-76 6 Q-20 -8 32 10 M10 26 L64 18" stroke="#7e7866" strokeWidth={4} fill="none" />
            <rect x={72} y={-16} width={44} height={30} rx={6} fill="none" stroke="#d8b46a" strokeWidth={8} transform="rotate(5 94 -1)" />
          </g>
          <g transform={`translate(742 1436) rotate(${wave})`}>
            <Art.EvidenceMarker x={0} y={0} n={1} s={1.02} />
          </g>
          {/* agent 2 photographing from the right */}
          <Stick
            x={902}
            y={1620}
            s={1.5}
            flip={-1}
            look={Art.LOOK_AGENT_B}
            f={f}
            pose={{ ...POSE.sit, face: "calm", lean: 12, ra: [84, 16], la: [76, 26] }}
          />
          <g transform={`translate(812 ${1338}) rotate(-6)`}>
            <rect x={-58} y={-38} width={116} height={76} rx={10} fill="#101c27" stroke="#b0bec8" strokeWidth={6} />
            <circle cx={-64} cy={0} r={30} fill="#172c3d" stroke="#c6d2da" strokeWidth={7} />
            <circle cx={-64} cy={0} r={15} fill="#3c617b" />
            <rect x={26} y={-60} width={34} height={20} rx={5} fill="#d3dee5" />
          </g>
          {/* agent 1 crouched and pointing at the marker */}
          <Stick
            x={342}
            y={1616}
            s={1.56}
            look={Art.LOOK_AGENT_A}
            f={f}
            pose={{
              ...POSE.sit,
              face: "calm",
              lean: 15,
              ra: [lerp(8, 72, point), lerp(24, 12, point)],
              la: [30, 34],
              talk: Art.talk(f, t > 22 && t < 66),
            }}
          />
          <g transform={`translate(650 1480) rotate(${flash * 18})`}>
            <rect x={-46} y={-22} width={92} height={44} rx={4} fill="#f2ead4" stroke={Art.C.midnight} strokeWidth={5} />
            <circle cx={0} cy={0} r={13} fill="none" stroke="#9e946f" strokeWidth={4} />
            <path d="M-28 -22 V-34 H-8 V-22 M10 -22 V-34 H30 V-22" stroke={Art.C.midnight} strokeWidth={4} fill="none" />
          </g>
          {/* camera flash */}
          <rect x={-120} y={-120} width={1320} height={2160} fill="#ffffff" opacity={flash * 0.55} />
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.24} />
        </g>
      );
    },
  },

  // 26 — Field headquarters: the NORJAK wall map and leads
  {
    at: at(26),
    bg: "#101c26",
    pat: "none",
    cam: { z0: 1.04, z1: 1.1, px0: 24, px1: -16, py0: 0, py1: -8 },
    view: (t, f) => {
      const point = clamp01((t - 34) / 26);
      const shrug = clamp01((t - 70) / 22);
      return (
        <g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="#122230" />
          <rect x={-120} y={-120} width={1320} height={330} fill="#0b1823" />
          <rect x={-120} y={1080} width={1320} height={260} fill="#152c3d" />
          <path d="M-120 1080 H1200" stroke="#35526a" strokeWidth={8} opacity={0.6} />
          {/* wall planks / evidence photos and notes beside the map */}
          <PNWMap f={f} t={t} />
          <g>
            {[
              { x: 768, y: 476, w: 102, h: 128, r: -4, tab: "PHOTO 1" },
              { x: 890, y: 496, w: 102, h: 128, r: 3, tab: "PHOTO 2" },
              { x: 1002, y: 462, w: 102, h: 128, r: -2, tab: "SKETCH" },
              { x: 786, y: 644, w: 210, h: 128, r: 2, tab: "WITNESS LIST" },
              { x: 986, y: 662, w: 120, h: 118, r: -5, tab: "LEAD 14" },
            ].map((n, i) => (
              <g key={i} transform={`translate(${n.x + n.w / 2} ${n.y + n.h / 2}) rotate(${n.r})`}>
                <rect x={-n.w / 2} y={-n.h / 2} width={n.w} height={n.h} rx={5} fill={i < 3 ? "#e7dec8" : i === 3 ? "#e9d79d" : "#dfd5be"} stroke="#1a2a37" strokeWidth={4} />
                {i < 3 ? (
                  <g opacity={0.8}>
                    <circle cx={0} cy={-20} r={18 + (i % 2) * 3} fill="#8f9c9d" />
                    <path d="M-32 36 Q0 4 32 36 Z" fill="#6f7f85" />
                  </g>
                ) : (
                  <g stroke="#776f5c" strokeWidth={3} opacity={0.7}>
                    {Array.from({ length: 5 }, (_, k) => (
                      <line key={k} x1={-n.w / 2 + 14} y1={-n.h / 2 + 26 + k * 16} x2={n.w / 2 - 16 - (k % 2) * 30} y2={-n.h / 2 + 26 + k * 16} />
                    ))}
                  </g>
                )}
                <rect x={-n.w / 2 + 8} y={n.h / 2 - 20} width={n.w - 16} height={14} rx={2} fill="#15283a" opacity={0.85} />
              </g>
            ))}
            <path d="M812 560 Q900 620 976 700" stroke={Art.C.crimson} strokeWidth={4} fill="none" opacity={0.65} />
            <circle cx={984} cy={700} r={9} fill={Art.C.red} stroke="#131f2a" strokeWidth={4} />
          </g>
          {/* pinned question card on right board */}
          <g transform={`translate(900 856) rotate(4)`}>
            <rect x={-92} y={-72} width={184} height={144} rx={8} fill="#ead7a0" stroke="#172735" strokeWidth={5} />
            <text x={0} y={28} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={100} fill={Art.C.crimson}>?</text>
          </g>
          {/* overhead lamp and warm wash */}
          <Art.LampCone x={560} y={150} w={640} h={810} opacity={0.42} />
          {/* desk foreground */}
          <rect x={-120} y={1416} width={1320} height={640} fill="#2c2018" />
          <rect x={-120} y={1416} width={1320} height={32} fill="#6c4c33" />
          <g opacity={0.9}>
            <rect x={60} y={1464} width={260} height={170} rx={8} fill={Art.C.paper} transform="rotate(-4 190 1549)" stroke={Art.C.midnight} strokeWidth={5} />
            <rect x={170} y={1500} width={210} height={150} rx={6} fill="#d9c28c" transform="rotate(6 275 1575)" stroke={Art.C.midnight} strokeWidth={5} />
            <g transform="translate(470 1570) rotate(-2)">
              <Art.LaptopOrRadio x={0} y={0} s={1.0} glow={0.5 + 0.3 * Math.sin(f * 0.08)} />
            </g>
            <g transform="translate(672 1630) rotate(3)">
              <rect x={-78} y={-84} width={156} height={168} rx={6} fill="#e9dcc0" stroke={Art.C.midnight} strokeWidth={5} />
              <text x={0} y={-42} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={19} fill={Art.C.crimson} letterSpacing={2}>LEADS</text>
              {[0, 1, 2, 3].map((i) => (
                <line key={i} x1={-54} y1={-12 + i * 26} x2={54 - (i % 2) * 14} y2={-12 + i * 26} stroke="#6f6654" strokeWidth={4} />
              ))}
            </g>
          </g>
          {/* agent pointing at the map */}
          <Stick
            x={818}
            y={1636}
            s={1.37}
            flip={-1}
            look={Art.LOOK_AGENT_A}
            f={f}
            pose={{ face: "calm", lean: 4, ra: [lerp(24, 82, point), 12], la: [18, 28], talk: Art.talk(f, t > 26 && t < 80) }}
          />
          {/* second agent with a notepad, shrugs */}
          <Stick
            x={1012}
            y={1648}
            s={1.32}
            flip={-1}
            look={Art.LOOK_AGENT_B}
            f={f}
            pose={{ face: t > 74 ? "sad" : "calm", lean: 2, la: [52, 46], ra: [lerp(30, -32 - shrug * 34, shrug), 26], talk: Art.talk(f, t > 56) }}
          />
          <g transform={`translate(930 ${1436 - shrug * 6}) rotate(-8)`}>
            <rect x={-44} y={-58} width={88} height={116} rx={5} fill={Art.C.paper} stroke={Art.C.midnight} strokeWidth={5} />
            <path d="M-26 -28 H26 M-26 -2 H24 M-26 24 H10" stroke="#6e6656" strokeWidth={5} strokeLinecap="round" />
          </g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.24} />
        </g>
      );
    },
  },

  // 27 — Unknown identity: the case file, silhouette and question-mark card
  {
    at: at(27),
    bg: "#0d1924",
    pat: "none",
    cam: { z0: 1.045, z1: 1.14, px0: -12, px1: 14, py0: 6, py1: -12 },
    view: (t, f) => {
      const place = easeOut(clamp01((t - 26) / 34));
      const shake = Math.sin(t * 0.2) * 4.5 * clamp01((t - 46) / 18);
      const reach = clamp01((t - 12) / 34);
      return (
        <g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="#0f2030" />
          <rect x={-120} y={-120} width={1320} height={560} fill="#0a1724" />
          <rect x={-120} y={1100} width={1320} height={420} fill="#152b3c" />
          {/* dim board behind */}
          <g opacity={0.36}>
            <rect x={40} y={210} width={430} height={300} rx={8} fill="#d7cdb7" stroke="#0b1722" strokeWidth={6} />
            <rect x={500} y={250} width={250} height={170} rx={6} fill="#d7cdb7" stroke="#0b1722" strokeWidth={6} />
            <path d="M70 360 H420 M70 410 H350 M530 320 H710 M530 360 H660" stroke="#6c6557" strokeWidth={5} />
          </g>
          {/* spotlight */}
          <Art.LampCone x={560} y={110} w={650} h={1050} opacity={0.45} />
          {/* desk surface */}
          <rect x={-120} y={1390} width={1320} height={660} fill="#33241a" />
          <rect x={-120} y={1390} width={1320} height={34} fill="#775538" />
          <path d="M-120 1490 H1200 M-120 1650 H1200" stroke="#20150e" strokeWidth={5} opacity={0.5} />
          {/* case file */}
          <g transform={`translate(${420} ${1110 + Math.sin(t * 0.04) * 1.5})`}>
            <Art.FileFolder x={-20} y={40} rot={-5} label="D.B. COOPER" tab="CASE FILE" />
            {/* visible document slipping from folder */}
            <g transform="translate(24 -8) rotate(4)">
              <rect x={-176} y={-132} width={352} height={268} rx={5} fill="#ede3cc" stroke="#101e29" strokeWidth={5} />
              <text x={-146} y={-88} fontFamily={Art.SANS} fontWeight={800} fontSize={24} fill={Art.C.crimson} letterSpacing={3}>UNKNOWN SUBJECT</text>
              <text x={-146} y={-54} fontFamily={Art.SANS} fontWeight={700} fontSize={19} fill="#314150" letterSpacing={2}>ALIAS: DAN COOPER</text>
              <path d="M-146 -20 H140 M-146 16 H96" stroke="#7f7868" strokeWidth={5} opacity={0.6} />
            </g>
          </g>
          {/* mugshot / silhouette sheet */}
          <g transform={`translate(788 1046) rotate(3)`}>
            <rect x={-168} y={-230} width={336} height={482} rx={6} fill="#000000" opacity={0.3} transform="translate(12 14)" />
            <rect x={-168} y={-230} width={336} height={482} rx={6} fill="#e7dec9" stroke="#101e29" strokeWidth={7} />
            <text x={-140} y={-188} fontFamily={Art.SANS} fontWeight={800} fontSize={22} fill={Art.C.crimson} letterSpacing={3}>FBI — SEATTLE</text>
            {Array.from({ length: 8 }, (_, i) => (
              <line key={i} x1={-140} y1={-140 + i * 44} x2={140} y2={-140 + i * 44} stroke="#a9a18e" strokeWidth={3} />
            ))}
            <g fill="#152435">
              <circle cx={0} cy={-42} r={74} />
              <path d="M-126 116 Q-118 24 -62 0 Q0 30 62 0 Q118 24 126 116 Z" />
            </g>
            <path d="M-38 -50 Q0 -64 38 -50" stroke="#e7dec9" strokeWidth={7} fill="none" opacity={0.5} />
            <text x={0} y={212} textAnchor="middle" fontFamily={Art.DISPLAY} fontSize={38} fill="#1a2b3a" letterSpacing={3}>IDENTITY UNKNOWN</text>
            <text x={0} y={240} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={15} fill="#53606a" letterSpacing={2}>HGT 6&apos;1&quot; · 180 LBS · BROWN EYES</text>
          </g>
          {/* question card being placed on the file */}
          {t > 20 ? (
            <g opacity={clamp01((t - 20) / 12)}>
              <QuestionCard x={lerp(602, 676, place)} y={lerp(972, 1076, place) + Math.sin(Math.min(1, place) * Math.PI) * 34} s={lerp(0.64, 0.78, place)} rot={lerp(-18, 7, place)} />
            </g>
          ) : null}
          {/* agent on the left leaning in, places the card, then shakes his head */}
          <Stick
            x={188}
            y={1712}
            s={1.58}
            look={Art.LOOK_AGENT_B}
            f={f}
            pose={{
              face: t > 52 ? "sad" : "calm",
              lean: lerp(8, 16, reach),
              tilt: shake,
              ra: [lerp(34, 86, reach) - place * 20, 18],
              la: [16, 28],
              talk: 0,
            }}
          />
          {/* his hand shadow / arm reaching across the desk */}
          <path d={`M${286 + reach * 76} ${1352} Q${390 + reach * 110} ${1250 + place * 40} ${lerp(560, 640, place)} ${lerp(1060, 1090, place)}`} stroke="#1e3042" strokeWidth={26} fill="none" strokeLinecap="round" opacity={0.95} />
          <circle cx={lerp(578, 654, place)} cy={lerp(1044, 1086, place)} r={24} fill="#e3c3a4" stroke="#172735" strokeWidth={6} />
          {/* side desk props: stamped notepad and paperclip */}
          <g transform="translate(890 1574) rotate(-6)" opacity={0.9}>
            <rect x={-100} y={-64} width={200} height={128} rx={6} fill="#d9ceb6" stroke="#101e29" strokeWidth={5} />
            <text x={0} y={-22} textAnchor="middle" fontFamily={Art.SANS} fontWeight={800} fontSize={19} fill="#314150" letterSpacing={2}>UNKNOWN</text>
            <text x={0} y={16} textAnchor="middle" fontFamily={Art.SANS} fontWeight={700} fontSize={16} fill="#6d6452" letterSpacing={1}>NO MATCH ON FILE</text>
            <circle cx={68} cy={-46} r={10} fill="none" stroke={Art.C.crimson} strokeWidth={4} />
          </g>
          <rect x={-120} y={-120} width={1320} height={2160} fill="url(#cd-grain)" opacity={0.26} />
        </g>
      );
    },
  },
];
