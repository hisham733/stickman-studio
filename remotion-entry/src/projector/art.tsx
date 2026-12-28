import React from "react";
import { C, clamp } from "./theme";

/* ------------------------------------------------------------------ */
/* Shared defs                                                         */
/* ------------------------------------------------------------------ */
export const Defs: React.FC = () => (
  <defs>
    <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#c9e8f1" />
      <stop offset="55%" stopColor={C.sky} />
      <stop offset="100%" stopColor="#b2d9e5" />
    </linearGradient>
    <linearGradient id="woodGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={C.woodLight} />
      <stop offset="45%" stopColor={C.wood} />
      <stop offset="100%" stopColor={C.woodShade} />
    </linearGradient>
    <linearGradient id="matGrad" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0%" stopColor="#33949a" />
      <stop offset="50%" stopColor={C.mat} />
      <stop offset="100%" stopColor="#277a81" />
    </linearGradient>
    <linearGradient id="plasticGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="#d8f2f9" stopOpacity="0.82" />
      <stop offset="30%" stopColor="#eaf8fb" stopOpacity="0.72" />
      <stop offset="70%" stopColor="#c2e7f2" stopOpacity="0.78" />
      <stop offset="100%" stopColor="#a9d9e7" stopOpacity="0.86" />
    </linearGradient>
    <linearGradient id="waterGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#8ad3ef" />
      <stop offset="45%" stopColor="#57b6df" />
      <stop offset="100%" stopColor="#3392c4" />
    </linearGradient>
    <linearGradient id="capGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor={C.capLight} />
      <stop offset="40%" stopColor={C.cap} />
      <stop offset="100%" stopColor={C.capDark} />
    </linearGradient>
    <linearGradient id="lensGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stopColor="#eefbff" stopOpacity="0.95" />
      <stop offset="40%" stopColor="#b9e9f7" stopOpacity="0.86" />
      <stop offset="100%" stopColor="#7fcbea" stopOpacity="0.9" />
    </linearGradient>
    <linearGradient id="lensWaterGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#8ad8f4" />
      <stop offset="45%" stopColor="#55b8e3" />
      <stop offset="100%" stopColor="#2e97cc" />
    </linearGradient>
    <linearGradient id="cardGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stopColor="#e5af7a" />
      <stop offset="45%" stopColor={C.card} />
      <stop offset="100%" stopColor="#b97b47" />
    </linearGradient>
    <linearGradient id="cardGradDark" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stopColor="#b47c50" />
      <stop offset="50%" stopColor="#94613a" />
      <stop offset="100%" stopColor="#7c4f2e" />
    </linearGradient>
    <linearGradient id="markerGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={C.markerLight} />
      <stop offset="45%" stopColor={C.marker} />
      <stop offset="100%" stopColor="#e09a22" />
    </linearGradient>
    <linearGradient id="glueBodyGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="#ffffff" />
      <stop offset="55%" stopColor={C.glueWhite} />
      <stop offset="100%" stopColor="#cfd7df" />
    </linearGradient>
    <linearGradient id="glueBlueGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="#5b8ff0" />
      <stop offset="45%" stopColor={C.glueBlue} />
      <stop offset="100%" stopColor="#1e4bb0" />
    </linearGradient>
    <linearGradient id="syringeGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stopColor="#f2fbfe" />
      <stop offset="50%" stopColor={C.syringe} />
      <stop offset="100%" stopColor="#b9dbe8" />
    </linearGradient>
    <linearGradient id="synLiquid" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#8fd6f2" />
      <stop offset="100%" stopColor="#3d9fd0" />
    </linearGradient>
    <linearGradient id="darkSky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#443f7b" />
      <stop offset="55%" stopColor={C.darkBg} />
      <stop offset="100%" stopColor="#332f63" />
    </linearGradient>
    <linearGradient id="coneGrad" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0%" stopColor="#fff6d8" stopOpacity="0.5" />
      <stop offset="60%" stopColor="#fff2c8" stopOpacity="0.14" />
      <stop offset="100%" stopColor="#fff2c8" stopOpacity="0.02" />
    </linearGradient>
    <radialGradient id="sunGlow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0%" stopColor="#fff7d8" stopOpacity="0.85" />
      <stop offset="45%" stopColor="#ffe9a8" stopOpacity="0.35" />
      <stop offset="100%" stopColor="#ffe9a8" stopOpacity="0" />
    </radialGradient>
    <filter id="softShadow" x="-30%" y="-30%" width="160%" height="170%">
      <feDropShadow dx="0" dy="14" stdDeviation="16" floodColor="#0b1a24" floodOpacity="0.28" />
    </filter>
    <filter id="smallShadow" x="-30%" y="-30%" width="160%" height="170%">
      <feDropShadow dx="0" dy="6" stdDeviation="7" floodColor="#0b1a24" floodOpacity="0.25" />
    </filter>
  </defs>
);

/* ------------------------------------------------------------------ */
/* Backgrounds                                                         */
/* ------------------------------------------------------------------ */
export const StudioBg: React.FC = () => (
  <g>
    <rect x={0} y={0} width={1080} height={1920} fill="url(#skyGrad)" />
    <ellipse cx={180} cy={140} rx={520} ry={420} fill="#e6f6fb" opacity={0.35} />
    {/* table */}
    <rect x={0} y={612} width={1080} height={1308} fill="url(#woodGrad)" />
    <rect x={0} y={612} width={1080} height={16} fill="#f5d3a8" opacity={0.6} />
    <line x1={0} y1={700} x2={1080} y2={686} stroke={C.woodLine} strokeWidth={3} opacity={0.5} />
    <path d="M 0 760 Q 240 742 520 760 T 1080 752" stroke={C.woodLine} strokeWidth={3} fill="none" opacity={0.35} />
    <path d="M 660 665 q 60 -8 120 0 M 820 720 q 52 -6 104 0 M 90 668 q 40 -5 80 0" stroke={C.woodLine} strokeWidth={3} fill="none" opacity={0.45} />
    {/* cutting mat */}
    <path d="M 74 790 L 1006 790 L 1230 1920 L -150 1920 Z" fill="url(#matGrad)" />
    <path d="M 74 790 L 1006 790" stroke="#7dc0c4" strokeWidth={6} opacity={0.7} />
    {/* mat grid */}
    {Array.from({ length: 13 }, (_, i) => {
      const topX = 90 + (i * 900) / 12;
      const botX = -130 + (i * 1340) / 12;
      return (
        <line key={`v${i}`} x1={topX} y1={798} x2={botX} y2={1920} stroke={C.matLine} strokeWidth={2.4} opacity={0.55} />
      );
    })}
    {Array.from({ length: 12 }, (_, i) => {
      const t = (i + 1) / 13;
      const y = 790 + Math.pow(t, 1.35) * 1130;
      return <line key={`h${i}`} x1={-150} y1={y} x2={1230} y2={y} stroke={C.matLine} strokeWidth={2.4} opacity={0.5} />;
    })}
    {/* soft light sheen on the mat */}
    <path d="M 640 790 L 900 790 L 470 1920 L 120 1920 Z" fill="#ffffff" opacity={0.055} />
    <path d="M 1020 790 L 1110 790 L 760 1920 L 640 1920 Z" fill="#000000" opacity={0.06} />
    <rect x={0} y={1660} width={1080} height={260} fill="#0b3a40" opacity={0.18} />
  </g>
);

export const DarkBg: React.FC = () => (
  <g>
    <rect x={0} y={0} width={1080} height={1920} fill="url(#darkSky)" />
    {/* striped wall */}
    {Array.from({ length: 14 }, (_, i) => (
      <rect
        key={i}
        x={i * 80 - 20}
        y={0}
        width={84}
        height={1080}
        fill={i % 2 === 0 ? C.darkWall : C.darkWall2}
        opacity={0.42}
      />
    ))}
    <rect x={0} y={0} width={1080} height={1080} fill="#1d1b45" opacity={0.2} />
    <rect x={0} y={1020} width={1080} height={900} fill={C.darkTable} />
    <path d="M 70 1088 L 1010 1088 L 1230 1920 L -150 1920 Z" fill={C.darkMat} />
    {Array.from({ length: 11 }, (_, i) => {
      const topX = 90 + (i * 900) / 10;
      const botX = -130 + (i * 1340) / 10;
      return <line key={`dv${i}`} x1={topX} y1={1096} x2={botX} y2={1920} stroke={C.darkMatLine} strokeWidth={2.5} opacity={0.45} />;
    })}
    {Array.from({ length: 8 }, (_, i) => {
      const t = (i + 1) / 9;
      const y = 1088 + Math.pow(t, 1.3) * 830;
      return <line key={`dh${i}`} x1={-150} y1={y} x2={1230} y2={y} stroke={C.darkMatLine} strokeWidth={2.5} opacity={0.45} />;
    })}
    <path d="M 700 1088 L 940 1088 L 520 1920 L 220 1920 Z" fill="#ffffff" opacity={0.035} />
    <rect x={0} y={0} width={1080} height={1920} fill="#221f4f" opacity={0.12} />
  </g>
);

/* ------------------------------------------------------------------ */
/* Sparkle                                                             */
/* ------------------------------------------------------------------ */
export const Sparkle: React.FC<{ x: number; y: number; size?: number; opacity: number; rot?: number }> = ({
  x,
  y,
  size = 34,
  opacity,
  rot = 0,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`} opacity={opacity}>
    <path
      d={`M 0 ${-size} Q ${size * 0.16} ${-size * 0.16} ${size} 0 Q ${size * 0.16} ${size * 0.16} 0 ${size} Q ${-size * 0.16} ${size * 0.16} ${-size} 0 Q ${-size * 0.16} ${-size * 0.16} 0 ${-size} Z`}
      fill="#ffffff"
    />
  </g>
);

/* ------------------------------------------------------------------ */
/* Plastic bottle (S1)                                                 */
/* ------------------------------------------------------------------ */
export const BOTTLE_BODY =
  "M 486 536 L 486 592 C 392 646 250 726 250 884 L 250 1500 C 250 1602 320 1660 420 1668 L 660 1668 C 760 1660 830 1602 830 1500 L 830 884 C 830 726 688 646 594 592 L 594 536 Z";

export const BottleWhole: React.FC<{
  circle1: number;
  circle2: number;
  circleOpacity?: number;
  cutFlash?: number;
}> = ({ circle1, circle2, circleOpacity = 1, cutFlash = 0 }) => {
  const c1Len = 2 * Math.PI * 118;
  const c2Len = 2 * Math.PI * 112;
  return (
    <g filter="url(#softShadow)">
      <ellipse cx={540} cy={1688} rx={392} ry={48} fill="#0d3b41" opacity={0.36} />
      {/* body */}
      <path d={BOTTLE_BODY} fill="url(#plasticGrad)" stroke={C.plasticEdge} strokeWidth={7} strokeLinejoin="round" />
      {/* water */}
      <clipPath id="bottleClip">
        <path d={BOTTLE_BODY} />
      </clipPath>
      <g clipPath="url(#bottleClip)">
        <rect x={240} y={1046} width={600} height={640} fill="url(#waterGrad)" opacity={0.86} />
        <ellipse cx={540} cy={1046} rx={296} ry={26} fill="#a9dff2" opacity={0.85} />
        <ellipse cx={540} cy={1060} rx={296} ry={22} fill="#4faed8" opacity={0.5} />
        {/* ripples inside water */}
        <path d="M 300 1140 Q 420 1160 560 1140 T 790 1144" stroke="#ffffff" strokeWidth={5} fill="none" opacity={0.4} />
        <path d="M 320 1400 Q 460 1420 610 1400 T 800 1404" stroke="#ffffff" strokeWidth={5} fill="none" opacity={0.25} />
        {/* ribs */}
        <path d="M 250 928 Q 540 962 830 928" stroke="#ffffff" strokeWidth={7} fill="none" opacity={0.8} />
        <path d="M 250 976 Q 540 1010 830 976" stroke="#ffffff" strokeWidth={6} fill="none" opacity={0.65} />
        <path d="M 250 1380 Q 540 1414 830 1380" stroke="#ffffff" strokeWidth={7} fill="none" opacity={0.6} />
        <path d="M 250 1480 Q 540 1514 830 1480" stroke="#ffffff" strokeWidth={7} fill="none" opacity={0.65} />
        <path d="M 250 1560 Q 540 1596 830 1560" stroke="#ffffff" strokeWidth={6} fill="none" opacity={0.55} />
        {/* vertical highlights */}
        <rect x={288} y={950} width={22} height={420} rx={11} fill="#ffffff" opacity={0.75} />
        <rect x={330} y={1220} width={16} height={280} rx={8} fill="#ffffff" opacity={0.5} />
        <rect x={772} y={960} width={20} height={360} rx={10} fill="#ffffff" opacity={0.7} />
        <rect x={740} y={1280} width={14} height={220} rx={7} fill="#ffffff" opacity={0.45} />
        <rect x={300} y={660} width={20} height={180} rx={10} fill="#ffffff" opacity={0.55} transform="rotate(-24 310 750)" />
      </g>
      {/* cap */}
      <rect x={450} y={378} width={180} height={126} rx={20} fill="url(#capGrad)" stroke="#173a8c" strokeWidth={6} />
      {Array.from({ length: 11 }, (_, i) => (
        <line key={i} x1={466 + i * 14.5} y1={392} x2={466 + i * 14.5} y2={492} stroke="#7ba4f5" strokeWidth={4} opacity={0.55} />
      ))}
      <ellipse cx={540} cy={382} rx={88} ry={16} fill="#7da7f6" opacity={0.85} />
      <rect x={438} y={494} width={204} height={46} rx={16} fill="url(#capGrad)" stroke="#173a8c" strokeWidth={6} />
      <rect x={460} y={500} width={70} height={12} rx={6} fill="#88aff8" opacity={0.6} />
      {/* drawn circles */}
      <g opacity={circleOpacity}>
        <circle
          cx={412}
          cy={806}
          r={118}
          fill="none"
          stroke={C.ink}
          strokeWidth={10}
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={`${circle1} 1`}
          transform="rotate(-98 412 806)"
        />
        <circle
          cx={650}
          cy={788}
          r={112}
          fill="none"
          stroke={C.ink}
          strokeWidth={10}
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={`${circle2} 1`}
          transform="rotate(-88 650 788)"
        />
        {cutFlash > 0 ? (
          <>
            <circle cx={412} cy={806} r={118} fill="#ffffff" opacity={0.35 * cutFlash} />
            <circle cx={650} cy={788} r={112} fill="#ffffff" opacity={0.35 * cutFlash} />
          </>
        ) : null}
      </g>
      <title>{`${c1Len}-${c2Len}`}</title>
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* Convex lens (two glued curved pieces)                               */
/* ------------------------------------------------------------------ */
const HALF_LEFT = "M 0 -320 A 320 320 0 0 0 0 320 Z";
const HALF_RIGHT = "M 0 -320 A 320 320 0 0 1 0 320 Z";
const RIM_LEFT = "M 0 -320 A 320 320 0 0 0 0 320";
const RIM_RIGHT = "M 0 -320 A 320 320 0 0 1 0 320";

export const Lens: React.FC<{
  cx: number;
  cy: number;
  scale?: number;
  rotate?: number;
  gap?: number;
  water?: number;
  sealed?: number;
  glue?: number;
  gloss?: number;
  bubbleFrame?: number;
  opacity?: number;
  uid: string;
}> = ({ cx, cy, scale = 1, rotate = 0, gap = 0, water = 0, sealed = 0, glue = 0, gloss = 0, bubbleFrame = 0, opacity = 1, uid }) => {
  const half = gap / 2;
  const waterTop = 320 - clamp(water) * 640;
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${rotate}) scale(${scale})`} opacity={opacity}>
      <defs>
        <clipPath id={`lensClip-${uid}`}>
          <path d={HALF_LEFT} transform={`translate(${-half} 0)`} />
          <path d={HALF_RIGHT} transform={`translate(${half} 0)`} />
        </clipPath>
      </defs>
      {/* rim */}
      <g transform={`translate(${-half} 0)`}>
        <path d={HALF_LEFT} fill="url(#lensGrad)" stroke="#d9f6ff" strokeWidth={14} strokeLinejoin="round" />
        <path d={HALF_LEFT} fill="none" stroke="#7cc6e4" strokeWidth={4} opacity={0.9} />
      </g>
      <g transform={`translate(${half} 0)`}>
        <path d={HALF_RIGHT} fill="url(#lensGrad)" stroke="#d9f6ff" strokeWidth={14} strokeLinejoin="round" />
        <path d={HALF_RIGHT} fill="none" stroke="#7cc6e4" strokeWidth={4} opacity={0.9} />
      </g>
      {/* water */}
      {water > 0 ? (
        <g clipPath={`url(#lensClip-${uid})`}>
          <rect x={-330} y={waterTop} width={660} height={340 - waterTop + 10} fill="url(#lensWaterGrad)" opacity={0.96} />
          {water < 0.995 ? <ellipse cx={0} cy={waterTop} rx={250} ry={26} fill="#c3ecf9" opacity={0.75} /> : null}
          {water < 0.995 ? <ellipse cx={0} cy={waterTop + 12} rx={250} ry={22} fill="#5cb9e2" opacity={0.55} /> : null}
          {[0, 1, 2, 3, 4].map((i) => {
            const bx = [-120, 70, 150, -60, 30][i];
            const phase = (bubbleFrame + i * 37) % 90;
            const by = 300 - phase * 2.6 - i * 24;
            if (by < waterTop + 16) return null;
            return <circle key={i} cx={bx + Math.sin((bubbleFrame + i * 20) / 14) * 12} cy={by} r={[9, 6, 11, 7, 5][i]} fill="#e7f8ff" opacity={0.55} />;
          })}
        </g>
      ) : null}
      {/* glass highlights */}
      <g clipPath={`url(#lensClip-${uid})`}>
        <path d="M -230 -96 Q -206 -196 -104 -246" stroke="#ffffff" strokeWidth={22} strokeLinecap="round" fill="none" opacity={0.85} />
        <path d="M -262 -18 Q -252 -60 -236 -96" stroke="#ffffff" strokeWidth={16} strokeLinecap="round" fill="none" opacity={0.65} />
        <path d="M 150 236 Q 212 196 240 128" stroke="#ffffff" strokeWidth={18} strokeLinecap="round" fill="none" opacity={0.7} />
        <path d="M 264 62 Q 274 92 268 118" stroke="#ffffff" strokeWidth={13} strokeLinecap="round" fill="none" opacity={0.55} />
        {gloss > 0 ? (
          <path
            d="M -420 -260 L -300 -400 L 60 -400 L -420 120 Z"
            fill="#ffffff"
            opacity={0.22 * gloss}
            transform={`translate(${(gloss - 0.5) * 620} 0)`}
          />
        ) : null}
      </g>
      {/* seam */}
      {sealed > 0 ? (
        <g opacity={sealed}>
          <line x1={0} y1={-268} x2={0} y2={268} stroke="#c9f1fd" strokeWidth={9} opacity={0.55} />
          <line x1={0} y1={-268} x2={0} y2={268} stroke="#5eb8dd" strokeWidth={3} opacity={0.45} />
          <ellipse cx={0} cy={-292} rx={26} ry={16} fill="#d9f6ff" opacity={0.85} />
        </g>
      ) : null}
      {/* glue line along the outer rim */}
      {glue > 0 ? (
        <g>
          <path
            d={RIM_LEFT}
            fill="none"
            stroke="#f4fcff"
            strokeWidth={24}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={`${clamp(glue)} 1`}
            opacity={0.85}
            transform={`translate(${-half} 0)`}
          />
          <path
            d={RIM_RIGHT}
            fill="none"
            stroke="#f4fcff"
            strokeWidth={24}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={`${clamp(glue * 0.55)} 1`}
            opacity={0.8}
            transform={`translate(${half} 0) scale(-1 1)`}
          />
        </g>
      ) : null}
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* Tools                                                               */
/* ------------------------------------------------------------------ */
export const Marker: React.FC<{ x: number; y: number; rot?: number; scale?: number; opacity?: number }> = ({
  x,
  y,
  rot = 0,
  scale = 1,
  opacity = 1,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`} opacity={opacity} filter="url(#smallShadow)">
    {/* nib + collar on the left, long body to the right */}
    <path d="M -222 0 L -196 -14 L -160 -24 L -160 24 L -196 14 Z" fill="#eef3f6" stroke={C.ink} strokeWidth={4} />
    <path d="M -232 0 L -210 -8 L -210 8 Z" fill={C.ink} />
    <rect x={-162} y={-32} width={282} height={64} rx={26} fill="url(#markerGrad)" stroke="#a8701a" strokeWidth={4} />
    <rect x={-140} y={-24} width={200} height={14} rx={7} fill="#ffe19a" opacity={0.75} />
    <rect x={116} y={-34} width={64} height={68} rx={14} fill={C.markerDark} />
    <rect x={126} y={-26} width={10} height={52} rx={5} fill="#4b586b" opacity={0.7} />
  </g>
);

export const GlueBottle: React.FC<{ x: number; y: number; rot?: number; scale?: number; opacity?: number }> = ({
  x,
  y,
  rot = 0,
  scale = 1,
  opacity = 1,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`} opacity={opacity} filter="url(#smallShadow)">
    {/* origin at nozzle tip; body extends up */}
    <path d="M 0 0 L -20 -34 L 20 -34 Z" fill={C.glueNozzle} stroke="#b76e12" strokeWidth={4} strokeLinejoin="round" />
    <rect x={-40} y={-96} width={80} height={62} rx={14} fill="url(#glueBlueGrad)" stroke="#163b8f" strokeWidth={5} />
    <rect x={-48} y={-186} width={96} height={104} rx={34} fill="url(#glueBodyGrad)" stroke="#9aa6b1" strokeWidth={5} />
    <rect x={-30} y={-166} width={18} height={64} rx={9} fill="#ffffff" opacity={0.85} />
    <rect x={-34} y={-106} width={68} height={12} fill="#b9c3cd" opacity={0.8} />
  </g>
);

export const Syringe: React.FC<{
  x: number;
  y: number;
  rot?: number;
  scale?: number;
  opacity?: number;
  plunge?: number;
  liquid?: number;
}> = ({ x, y, rot = 0, scale = 1, opacity = 1, plunge = 0, liquid = 1 }) => {
  const bodyTop = -190;
  const bodyBottom = -60;
  const liquidTop = bodyBottom - clamp(liquid) * 104;
  const plungerTop = bodyTop - 70 + clamp(plunge) * 70;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`} opacity={opacity} filter="url(#smallShadow)">
      {/* needle */}
      <line x1={0} y1={0} x2={0} y2={-52} stroke="#33485a" strokeWidth={7} strokeLinecap="round" />
      <rect x={-14} y={-76} width={28} height={30} rx={6} fill="url(#glueBlueGrad)" />
      {/* barrel */}
      <rect x={-48} y={bodyTop} width={96} height={140} rx={16} fill="url(#syringeGrad)" stroke="#2c3e4d" strokeWidth={6} />
      <clipPath id="syringeClip">
        <rect x={-41} y={bodyTop + 7} width={82} height={126} rx={12} />
      </clipPath>
      <g clipPath="url(#syringeClip)">
        <rect x={-44} y={liquidTop} width={88} height={bodyBottom - liquidTop + 10} fill="url(#synLiquid)" opacity={0.9} />
        <ellipse cx={0} cy={liquidTop} rx={42} ry={9} fill="#b9e6f8" opacity={0.75} />
      </g>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <line key={i} x1={-30} y1={bodyTop + 34 + i * 17} x2={i % 2 === 0 ? -4 : 2} y2={bodyTop + 34 + i * 17} stroke={C.syringeLine} strokeWidth={3.5} opacity={0.85} />
      ))}
      <rect x={-36} y={bodyTop + 12} width={10} height={100} rx={5} fill="#ffffff" opacity={0.75} />
      {/* flange */}
      <rect x={-74} y={bodyTop - 16} width={148} height={20} rx={10} fill="#e8f4f9" stroke="#2c3e4d" strokeWidth={5} />
      {/* plunger */}
      <rect x={-18} y={plungerTop} width={36} height={bodyTop - plungerTop + 24} rx={8} fill="#d7e2e9" stroke="#2c3e4d" strokeWidth={5} />
      <rect x={-44} y={plungerTop - 18} width={88} height={24} rx={10} fill="#eef5f8" stroke="#2c3e4d" strokeWidth={5} />
      <rect x={-10} y={plungerTop + 16} width={8} height={bodyTop - plungerTop - 18} fill="#ffffff" opacity={0.6} />
    </g>
  );
};

export const Blade: React.FC<{ x: number; y: number; rot?: number; scale?: number; opacity?: number }> = ({
  x,
  y,
  rot = 0,
  scale = 1,
  opacity = 1,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`} opacity={opacity} filter="url(#smallShadow)">
    {/* blade tip at origin, handle up-right */}
    <path d="M 0 0 L -14 -16 L 38 -44 L 54 -20 Z" fill="#dfe8ee" stroke="#5e7180" strokeWidth={4} strokeLinejoin="round" />
    <path d="M 22 -44 L 42 -78 L 96 -46 L 74 -12 Z" fill="url(#markerGrad)" stroke="#a8701a" strokeWidth={4} />
    <rect x={68} y={-70} width={16} height={44} rx={8} fill={C.markerDark} transform="rotate(30 76 -48)" />
  </g>
);

export const PaintRoller: React.FC<{ x: number; y: number; rot?: number; scale?: number; opacity?: number }> = ({
  x,
  y,
  rot = 0,
  scale = 1,
  opacity = 1,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`} opacity={opacity} filter="url(#smallShadow)">
    {/* origin at roller center; handle extends up */}
    <rect x={-52} y={-34} width={104} height={68} rx={12} fill="#9aa6b3" stroke="#2c3a48" strokeWidth={5} />
    <rect x={-44} y={-28} width={88} height={16} rx={8} fill="#e9eff4" opacity={0.8} />
    <rect x={-52} y={-34} width={104} height={22} fill="#1b1d2b" opacity={0.85} />
    <rect x={-12} y={-62} width={24} height={30} rx={6} fill="#cfd7de" stroke="#2c3a48" strokeWidth={5} />
    <rect x={-11} y={-132} width={22} height={74} rx={11} fill="url(#markerGrad)" stroke="#a8701a" strokeWidth={4} />
    <circle cx={0} cy={-158} r={30} fill="url(#markerGrad)" stroke="#a8701a" strokeWidth={4} />
    <path d="M -14 -170 Q -4 -182 10 -176" stroke="#ffe6a8" strokeWidth={7} fill="none" strokeLinecap="round" opacity={0.8} />
  </g>
);

/* ------------------------------------------------------------------ */
/* Sunset picture                                                      */
/* ------------------------------------------------------------------ */
export const SunsetPhoto: React.FC<{ x: number; y: number; w: number; h: number; radius?: number }> = ({
  x,
  y,
  w,
  h,
  radius = 0,
}) => (
  <svg x={x} y={y} width={w} height={h} viewBox="0 0 400 225" preserveAspectRatio="none">
    <defs>
      <linearGradient id="sunsetSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#ff5470" />
        <stop offset="45%" stopColor="#ff7067" />
        <stop offset="100%" stopColor="#ffc06b" />
      </linearGradient>
      <linearGradient id="sunsetWater" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#f58a72" />
        <stop offset="100%" stopColor="#d95a78" />
      </linearGradient>
      <clipPath id="sunsetClip">
        <rect x={0} y={0} width={400} height={225} rx={radius} />
      </clipPath>
    </defs>
    <g clipPath="url(#sunsetClip)">
      <rect width={400} height={225} fill="url(#sunsetSky)" />
      <rect x={0} y={30} width={400} height={16} fill="#ff8b7d" opacity={0.45} />
      <rect x={40} y={62} width={150} height={10} fill="#ffb187" opacity={0.5} />
      <rect x={240} y={18} width={120} height={10} fill="#ff9a8c" opacity={0.45} />
      <circle cx={270} cy={92} r={72} fill="url(#sunGlow)" />
      <circle cx={270} cy={92} r={44} fill="#ffecb5" />
      <circle cx={270} cy={92} r={44} fill="none" stroke="#fff5d6" strokeWidth={3} opacity={0.8} />
      {/* mountains */}
      <path d="M -10 150 L 48 110 L 92 138 L 142 102 L 190 150 Z" fill="#6c2849" />
      <path d="M 34 150 L 84 120 L 116 150 Z" fill="#56203f" opacity={0.7} />
      <path d="M 292 150 L 342 112 L 376 134 L 410 108 L 410 150 Z" fill="#622446" />
      {/* water */}
      <rect x={0} y={148} width={400} height={90} fill="url(#sunsetWater)" />
      <ellipse cx={270} cy={160} rx={34} ry={7} fill="#ffe5a8" opacity={0.9} />
      <rect x={224} y={172} width={92} height={4} rx={2} fill="#ffe0a2" opacity={0.8} />
      <rect x={236} y={184} width={68} height={4} rx={2} fill="#ffe0a2" opacity={0.7} />
      <rect x={250} y={196} width={40} height={4} rx={2} fill="#ffe0a2" opacity={0.6} />
      <path d="M 0 198 Q 80 186 160 200 T 400 196 L 400 230 L 0 230 Z" fill="#5a2344" opacity={0.85} />
      {/* birds */}
      <path d="M 88 60 q 7 -7 13 0 q 6 -7 13 0" fill="none" stroke="#5a2344" strokeWidth={3.5} strokeLinecap="round" />
      <path d="M 132 44 q 5 -5 10 0 q 5 -5 10 0" fill="none" stroke="#5a2344" strokeWidth={3} strokeLinecap="round" />
      <path d="M 330 56 q 6 -6 11 0 q 5 -6 11 0" fill="none" stroke="#5a2344" strokeWidth={3} strokeLinecap="round" />
    </g>
  </svg>
);

/* ------------------------------------------------------------------ */
/* Phone                                                               */
/* ------------------------------------------------------------------ */
export const PhoneCard: React.FC<{
  cx: number;
  cy: number;
  scale?: number;
  rotate?: number;
  brightness?: number;
  showSlider?: number;
  showRotate?: number;
  locked?: number;
  flip?: number;
  opacity?: number;
}> = ({ cx, cy, scale = 1, rotate = 0, brightness = 0.5, showSlider = 1, showRotate = 1, locked = 0, flip = 0, opacity = 1 }) => {
  const W = 860;
  const H = 400;
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${rotate}) scale(${scale})`} opacity={opacity} filter="url(#softShadow)">
      {/* body */}
      <rect x={-W / 2} y={-H / 2} width={W} height={H} rx={46} fill={C.phoneEdge} />
      <rect x={-W / 2 + 8} y={-H / 2 + 8} width={W - 16} height={H - 16} rx={40} fill={C.phone} />
      {/* screen */}
      <g transform={`translate(0 0) scale(${flip >= 0.5 ? -1 : 1} ${flip >= 0.5 ? -1 : 1})`}>
        <svg x={-W / 2 + 22} y={-H / 2 + 22} width={W - 44} height={H - 44} viewBox="0 0 400 225" preserveAspectRatio="none">
          <defs>
            <clipPath id="phoneScreenClip">
              <rect x={0} y={0} width={400} height={225} rx={28} />
            </clipPath>
          </defs>
          <g clipPath="url(#phoneScreenClip)">
            <rect width={400} height={225} fill="#1a1f30" />
            <g opacity={0.25 + 0.75 * brightness}>
              <svg x={0} y={0} width={400} height={225} viewBox="0 0 400 225" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="sunsetSkyP" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ff5470" />
                    <stop offset="45%" stopColor="#ff7067" />
                    <stop offset="100%" stopColor="#ffc06b" />
                  </linearGradient>
                  <linearGradient id="sunsetWaterP" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f58a72" />
                    <stop offset="100%" stopColor="#d95a78" />
                  </linearGradient>
                </defs>
                <rect width={400} height={225} fill="url(#sunsetSkyP)" />
                <circle cx={270} cy={92} r={65} fill="#ffe9a8" opacity={0.35} />
                <circle cx={270} cy={92} r={44} fill="#ffecb5" />
                <path d="M -10 150 L 48 110 L 92 138 L 142 102 L 190 150 Z" fill="#6c2849" />
                <path d="M 292 150 L 342 112 L 376 134 L 410 108 L 410 150 Z" fill="#622446" />
                <rect x={0} y={148} width={400} height={90} fill="url(#sunsetWaterP)" />
                <ellipse cx={270} cy={160} rx={34} ry={7} fill="#ffe5a8" opacity={0.9} />
                <path d="M 88 60 q 7 -7 13 0 q 6 -7 13 0" fill="none" stroke="#5a2344" strokeWidth={3.5} />
                <path d="M 330 56 q 6 -6 11 0 q 5 -6 11 0" fill="none" stroke="#5a2344" strokeWidth={3} />
              </svg>
            </g>
            {/* brightness control pill */}
            {showSlider > 0 ? (
              <g opacity={showSlider} transform={`translate(${(1 - showSlider) * -40} 0)`}>
                <rect x={24} y={152} width={188} height={44} rx={22} fill="#10131f" opacity={0.82} />
                {/* sun icon */}
                <circle cx={50} cy={174} r={7.5} fill="#ffd35c" />
                {Array.from({ length: 8 }, (_, i) => {
                  const a = (i / 8) * Math.PI * 2;
                  return (
                    <line
                      key={i}
                      x1={50 + Math.cos(a) * 11}
                      y1={174 + Math.sin(a) * 11}
                      x2={50 + Math.cos(a) * 15}
                      y2={174 + Math.sin(a) * 15}
                      stroke="#ffd35c"
                      strokeWidth={2.6}
                      strokeLinecap="round"
                    />
                  );
                })}
                <rect x={76} y={170} width={98} height={8} rx={4} fill="#59637a" />
                <rect x={76} y={170} width={98 * clamp(brightness)} height={8} rx={4} fill="#ffd35c" />
                <circle cx={76 + 98 * clamp(brightness)} cy={174} r={10.5} fill="#ffffff" stroke="#d6dbe4" strokeWidth={2} />
              </g>
            ) : null}
            {/* rotation control pill */}
            {showRotate > 0 ? (
              <g opacity={showRotate} transform={`translate(${(1 - showRotate) * 40} 0)`}>
                <rect x={296} y={152} width={78} height={44} rx={22} fill="#10131f" opacity={0.82} />
                <circle cx={335} cy={174} r={17} fill={locked > 0.5 ? "#33b36b" : "#e8edf5"} />
                {locked > 0.5 ? (
                  <g>
                    <rect x={328} y={171} width={14} height={11} rx={3} fill="#0f2c1c" />
                    <path d="M 331 171 v -4 a 4 4 0 0 1 8 0 v 4" fill="none" stroke="#0f2c1c" strokeWidth={2.6} />
                  </g>
                ) : (
                  <g fill="none" stroke="#253044" strokeWidth={3} strokeLinecap="round">
                    <path d="M 326 170 a 11 11 0 0 1 18 -4" />
                    <path d="M 344 179 a 11 11 0 0 1 -18 4" />
                    <path d="M 344 160 l 2 7 l -7 -1" />
                    <path d="M 326 189 l -2 -7 l 7 1" />
                  </g>
                )}
              </g>
            ) : null}
          </g>
        </svg>
      </g>
      {/* glass glare */}
      <path d={`M ${-W / 2 + 40} ${-H / 2 + 30} L ${-W / 2 + 170} ${-H / 2 + 30} L ${-W / 2 + 70} ${H / 2 - 30} L ${-W / 2 + 30} ${H / 2 - 30} Z`} fill="#ffffff" opacity={0.06} />
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* Cardboard box pieces                                                */
/* ------------------------------------------------------------------ */
export const BoxFront: React.FC<{
  cx: number;
  cy: number;
  scale?: number;
  hole?: number;
  cutFly?: number;
  glueRing?: number;
  lensIn?: number;
  opacity?: number;
  prune?: number;
}> = ({ cx, cy, scale = 1, hole = 0, cutFly = 0, glueRing = 0, lensIn = 0, opacity = 1, prune = 0 }) => {
  const holeR = 118;
  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale})`} opacity={opacity}>
      <ellipse cx={0} cy={422} rx={420} ry={54} fill="#0d3b41" opacity={0.32 * (1 - prune * 0.6)} />
      {/* top flaps */}
      <path d="M -396 -360 L 396 -360 L 430 -292 L -430 -292 Z" fill="#dba771" stroke={C.cardDark} strokeWidth={5} strokeLinejoin="round" />
      <path d="M -416 -292 L 416 -292 L 416 -252 L -416 -252 Z" fill="#c98e5a" stroke={C.cardDark} strokeWidth={5} />
      {/* body */}
      <g filter="url(#softShadow)">
        <rect x={-420} y={-254} width={840} height={676} rx={16} fill="url(#cardGrad)" stroke={C.cardDark} strokeWidth={6} />
      </g>
      <rect x={-420} y={-254} width={840} height={26} fill="#f0c08d" opacity={0.55} />
      <rect x={-420} y={-254} width={30} height={676} fill="#e8b782" opacity={0.35} />
      <rect x={386} y={-254} width={34} height={676} fill="#8b592f" opacity={0.25} />
      {/* hole */}
      <circle cx={0} cy={70} r={holeR} fill="#26283a" opacity={hole > 0 ? 1 : 0} />
      <circle cx={0} cy={70} r={holeR} fill="none" stroke="#5c4029" strokeWidth={10} opacity={hole > 0 ? 0.9 : 0} />
      <circle cx={0} cy={70} r={holeR + 8} fill="none" stroke="#7c5232" strokeWidth={3} opacity={hole > 0 ? 0.6 : 0} />
      {/* cut-out disc falling away */}
      {cutFly > 0 ? (
        <g transform={`translate(${cutFly * 90} ${cutFly * 520}) rotate(${cutFly * 140})`} opacity={clamp(1.3 - cutFly)}>
          <circle cx={0} cy={70} r={holeR} fill="#d49a63" stroke={C.cardDark} strokeWidth={5} />
          <circle cx={0} cy={70} r={holeR - 8} fill="none" stroke="#f0c491" strokeWidth={4} opacity={0.6} />
        </g>
      ) : null}
      {/* glue ring */}
      {glueRing > 0 ? (
        <circle
          cx={0}
          cy={70}
          r={holeR + 24}
          fill="none"
          stroke="#f6fcff"
          strokeWidth={18}
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={`${clamp(glueRing)} 1`}
          transform="rotate(-90 0 70)"
          opacity={0.88}
        />
      ) : null}
      {/* lens placed over the hole */}
      {lensIn > 0 ? (
        <g transform={`translate(0 70) scale(${0.36 * lensIn})`}>
          <Lens cx={0} cy={0} scale={1} water={1} sealed={1} uid="boxFrontLens" />
        </g>
      ) : null}
    </g>
  );
};

export const BoxInterior: React.FC<{ paint: number; opacity?: number }> = ({ paint, opacity = 1 }) => {
  const p = clamp(paint);
  return (
    <g opacity={opacity} filter="url(#softShadow)">
      <rect x={-380} y={-420} width={760} height={840} rx={16} fill="url(#cardGrad)" stroke={C.cardDark} strokeWidth={6} />
      <rect x={-380} y={-420} width={760} height={22} fill="#f0c08d" opacity={0.5} />
      {/* walls + floor */}
      <rect x={-300} y={-340} width={600} height={680} rx={6} fill="#b47c4c" stroke="#8f5f37" strokeWidth={5} />
      <path d="M -300 -340 L 300 -340 L 264 -282 L -264 -282 Z" fill="#c48a57" />
      <path d="M -300 -340 L 264 -282 L 264 300 L -300 340 Z" fill="#a9713f" />
      <path d="M 300 -340 L -264 -282 L -264 300 L 300 340 Z" fill="#9c6739" />
      <path d="M -264 -282 L 264 -282 L 264 300 L -264 300 Z" fill="#8d5c33" />
      {/* paint overlay */}
      <clipPath id="interiorClip">
        <rect x={-297} y={-337} width={594} height={674} rx={5} />
      </clipPath>
      {p > 0 ? (
        <g clipPath="url(#interiorClip)">
          <rect x={-300} y={-340} width={600} height={p * 684} fill={C.cardDeep} />
          <rect x={-300} y={-340} width={600} height={p * 684} fill="#12162a" opacity={0.25} />
          <rect x={-300} y={-340 + p * 684 - 26} width={600} height={26} fill="#3a3e58" opacity={0.8} />
        </g>
      ) : null}
      <path d="M -264 -282 L 264 -282 L 264 300 L -264 300 Z" fill="none" stroke="#6f482a" strokeWidth={3} opacity={0.5} />
    </g>
  );
};

export const BoxOpen3D: React.FC<{
  cx: number;
  cy: number;
  scale?: number;
  paint?: number;
  phone?: number;
  phoneY?: number;
  close?: number;
  opacity?: number;
  rotate?: number;
}> = ({ cx, cy, scale = 1, paint = 1, phone = 0, phoneY = 0, close = 0, opacity = 1, rotate = 0 }) => {
  const p = clamp(paint);
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${rotate}) scale(${scale})`} opacity={opacity}>
      <ellipse cx={0} cy={330} rx={410} ry={58} fill="#081c22" opacity={0.34} />
      {/* front face */}
      <path d="M -360 60 L 360 60 L 330 300 L -330 300 Z" fill="url(#cardGrad)" stroke={C.cardDark} strokeWidth={6} strokeLinejoin="round" />
      <path d="M -360 60 L 360 60 L 352 92 L -352 92 Z" fill="#f0c08d" opacity={0.5} />
      {/* interior (open top) */}
      <path d="M -360 60 L -275 -170 L 275 -170 L 360 60 Z" fill="#a9713f" stroke={C.cardDark} strokeWidth={6} strokeLinejoin="round" />
      <path d="M -340 46 L -264 -152 L 264 -152 L 340 46 Z" fill="#8d5c33" />
      <path d="M -264 -152 L 264 -152 L 288 -80 L -288 -80 Z" fill="#9c6739" />
      <path d="M -288 -80 L 288 -80 L 318 34 L -318 34 Z" fill="#7d4f2c" />
      <path d="M -264 -152 L -288 -80 L -318 34 L -340 46 L -275 -170 Z" fill="#b47c4c" />
      <path d="M 264 -152 L 288 -80 L 318 34 L 340 46 L 275 -170 Z" fill="#a06c3d" />
      {p > 0 ? (
        <g opacity={p}>
          <path d="M -340 46 L -264 -152 L 264 -152 L 340 46 Z" fill="#1c2036" />
          <path d="M -264 -152 L 264 -152 L 288 -80 L -288 -80 Z" fill="#252a44" />
          <path d="M -288 -80 L 288 -80 L 318 34 L -318 34 Z" fill="#151a2e" />
          <path d="M -264 -152 L -288 -80 L -318 34 L -340 46 L -275 -170 Z" fill="#2b3050" />
          <path d="M 264 -152 L 288 -80 L 318 34 L 340 46 L 275 -170 Z" fill="#1f243d" />
        </g>
      ) : null}
      {/* phone slab inside */}
      {phone > 0 ? (
        <g opacity={phone} transform={`translate(0 ${-30 + phoneY}) rotate(-3)`}>
          <rect x={-160} y={-40} width={320} height={86} rx={16} fill="#39435e" stroke="#161b2c" strokeWidth={5} />
          <rect x={-146} y={-28} width={292} height={10} rx={5} fill="#7d8bb0" opacity={0.6} />
          <rect x={-160} y={-40} width={60} height={86} rx={14} fill="#2a3450" opacity={0.7} />
        </g>
      ) : null}
      {/* lid closing */}
      {close > 0 ? (
        <g opacity={close}>
          <path
            d={`M -360 60 L ${-275} ${-170} L 275 ${-170} L 360 60 Z`}
            fill="#d79b63"
            stroke={C.cardDark}
            strokeWidth={6}
            transform={`translate(0 ${(1 - close) * 60})`}
          />
          <path
            d="M -24 -170 L 38 -170 L 54 60 L -8 60 Z"
            fill={C.tape}
            opacity={0.95}
            transform={`translate(0 ${(1 - close) * 60})`}
          />
        </g>
      ) : null}
      {/* lens on front face */}
      <g transform="translate(0 180)">
        <circle r={70} fill="#1f4f78" stroke="#e4f7ff" strokeWidth={9} />
        <circle r={58} fill="#57b6df" />
        <circle r={58} fill="url(#lensWaterGrad)" opacity={0.9} />
        <path d="M -34 -26 Q -18 -46 10 -48" stroke="#ffffff" strokeWidth={8} fill="none" strokeLinecap="round" opacity={0.85} />
      </g>
    </g>
  );
};

export const BoxClosed3D: React.FC<{
  cx: number;
  cy: number;
  scale?: number;
  lens?: number;
  opacity?: number;
  rotate?: number;
  shadow?: number;
}> = ({ cx, cy, scale = 1, lens = 0, opacity = 1, rotate = 0, shadow = 1 }) => (
  <g transform={`translate(${cx} ${cy}) rotate(${rotate}) scale(${scale})`} opacity={opacity}>
    {shadow > 0 ? <ellipse cx={0} cy={330} rx={420} ry={60} fill="#07161c" opacity={0.36 * shadow} /> : null}
    {/* front face */}
    <path d="M -360 60 L 360 60 L 330 300 L -330 300 Z" fill="url(#cardGrad)" stroke={C.cardDark} strokeWidth={6} strokeLinejoin="round" />
    <path d="M -360 60 L 360 60 L 354 86 L -354 86 Z" fill="#f0c08d" opacity={0.45} />
    {/* top lid */}
    <path d="M -360 60 L -275 -170 L 275 -170 L 360 60 Z" fill="#d99e67" stroke={C.cardDark} strokeWidth={6} strokeLinejoin="round" />
    <path d="M -360 60 L -275 -170 L 275 -170 L 360 60 Z" fill="#e8b782" opacity={0.3} />
    <path d="M -320 32 L -244 -158 L -50 -158 L -112 32 Z" fill="#ffffff" opacity={0.07} />
    {/* lid seam */}
    <path d="M -352 46 L 352 46" stroke="#8f5f37" strokeWidth={4} opacity={0.55} />
    {/* tape strip */}
    <path d="M -22 -170 L 40 -170 L 56 60 L -6 60 Z" fill={C.tape} opacity={0.95} />
    <path d="M -6 60 L 56 60 L 50 300 L -12 300 Z" fill={C.tape} opacity={0.88} />
    <path d="M 12 -170 L 20 -170 L 36 60 L 28 60 Z" fill="#f3d79d" opacity={0.55} />
    {/* packing marks */}
    <g stroke="#4c3524" strokeWidth={4} opacity={0.65} fill="none" strokeLinecap="round">
      <path d="M -250 232 l 12 -16 l 12 16" />
      <path d="M -250 250 l 12 -16 l 12 16" />
      <path d="M -224 232 l 12 -16 l 12 16" />
      <path d="M -224 250 l 12 -16 l 12 16" />
    </g>
    {lens > 0 ? (
      <g transform="translate(-176 190)" opacity={lens}>
        <circle r={74} fill="#1f4f78" stroke="#e4f7ff" strokeWidth={10} />
        <circle r={62} fill="#57b6df" />
        <circle r={62} fill="url(#lensWaterGrad)" opacity={0.92} />
        <path d="M -38 -28 Q -20 -50 12 -52" stroke="#ffffff" strokeWidth={9} fill="none" strokeLinecap="round" opacity={0.9} />
        <path d="M 28 32 Q 42 20 46 2" stroke="#ffffff" strokeWidth={6} fill="none" strokeLinecap="round" opacity={0.6} />
      </g>
    ) : null}
  </g>
);
