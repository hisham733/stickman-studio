import React from "react";
import { C, clamp } from "./theme";
import { FilmDefs, LivingRoom, TextLabel } from "./room";
import { ProjectorTable } from "./workshop";

export type ShotProps = {
  readonly f: number;
  readonly p: number;
  readonly dur: number;
  readonly g: number;
};

export const Shell: React.FC<{ readonly children: React.ReactNode }> = ({ children }) => (
  <svg
    viewBox="0 0 1080 1920"
    width="100%"
    height="100%"
    style={{ display: "block", position: "absolute", inset: 0 }}
    preserveAspectRatio="xMidYMid meet"
  >
    <FilmDefs />
    {children}
  </svg>
);

export const SceneChip: React.FC<{ readonly text: string; readonly accent?: string }> = ({
  text,
  accent = C.amber,
}) => {
  const w = text.length * 17 + 92;
  return (
    <g>
      <rect x={42} y={42} width={w} height={58} rx={29} fill="#06101C" opacity="0.82" stroke={accent} strokeWidth="2.5" />
      <circle cx="74" cy="71" r="8" fill={accent} />
      <TextLabel x={94} y={81} text={text} size={24} color={C.cream} weight={800} anchor="start" letterSpacing={3} />
    </g>
  );
};

export const StepTag: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly n: number;
  readonly label: string;
  readonly accent?: string;
}> = ({ x, y, n, label, accent = C.amber }) => (
  <g>
    <rect x={x} y={y} width={62 + label.length * 17} height="56" rx="28" fill="#06101C" opacity="0.88" stroke={accent} strokeWidth="2.5" />
    <circle cx={x + 28} cy={y + 28} r={20} fill={accent} />
    <TextLabel x={x + 28} y={y + 38} text={String(n)} size={27} color="#07111C" weight={900} />
    <TextLabel x={x + 60} y={y + 37} text={label} size={25} color={C.cream} weight={800} anchor="start" letterSpacing={1.5} />
  </g>
);

export const ItemTag: React.FC<{ readonly cx: number; readonly y: number; readonly text: string; readonly w?: number }> = ({
  cx,
  y,
  text,
  w,
}) => {
  const width = w ?? Math.max(96, text.length * 17 + 42);
  return (
    <g>
      <path d={`M ${cx} ${y - 26} V ${y - 8}`} stroke="#2A1813" strokeWidth="3" opacity="0.6" />
      <rect x={cx - width / 2} y={y - 8} width={width} height="44" rx="22" fill="#081421" opacity="0.9" stroke="#3B6180" strokeWidth="2" />
      <TextLabel x={cx} y={y + 22} text={text} size={25} color={C.cream} weight={750} />
    </g>
  );
};

/** Compact closed shoebox projector for the living-room wide shots. */
export const ProjectorSimple: React.FC<{
  readonly cx: number;
  readonly baseY: number;
  readonly scale?: number;
  readonly lensGlow?: number;
  readonly rotation?: number;
}> = ({ cx, baseY, scale = 0.62, lensGlow = 0.5, rotation = 0 }) => (
  <g transform={`translate(${cx} ${baseY}) rotate(${rotation}) scale(${scale})`}>
    <ellipse cx="0" cy="10" rx="160" ry="20" fill="#050810" opacity="0.42" />
    {/* cardboard body */}
    <path d="M -122 -150 L -98 -178 H 142 L 120 -150 Z" fill="#D9A369" stroke="#6F4427" strokeWidth="6" strokeLinejoin="round" />
    <path d="M 120 -150 L 142 -178 L 142 -28 L 120 0 Z" fill="#9A653D" stroke="#6F4427" strokeWidth="6" strokeLinejoin="round" />
    <rect x="-122" y="-150" width="242" height="150" rx="10" fill="url(#sb-card)" stroke="#6F4427" strokeWidth="7" />
    <rect x="-122" y="-150" width="242" height="150" rx="10" fill="url(#sb-card-grain)" opacity="0.7" />
    <path d="M -106 -136 H 106" stroke="#F7D9AB" strokeWidth="4" opacity="0.55" fill="none" />
    {/* phone peeking from back */}
    <rect x="118" y="-132" width="18" height="82" rx="6" fill="#101A2A" stroke="#050A12" strokeWidth="4" />
    <rect x="124" y="-124" width="7" height="66" rx="3" fill="#6FDDFF" opacity="0.8" />
    {/* lens */}
    <circle cx="-66" cy="-84" r="38" fill="#161A21" stroke="#080B10" strokeWidth="6" />
    <circle cx="-66" cy="-84" r="30" fill="url(#sb-lens)" stroke="#CFF7FF" strokeWidth="3" />
    <path d="M -84 -98 Q -78 -112 -64 -114" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" fill="none" opacity="0.8" />
    {/* black tape around rim */}
    {[-45, 45, 135, 225].map((a) => (
      <g key={a} transform={`rotate(${a} -66 -84)`}>
        <rect x="-74" y="-126" width="16" height="30" rx="2" fill="#171820" />
      </g>
    ))}
    <circle cx="-66" cy="-84" r="54" fill="#7FDFFF" opacity={clamp(lensGlow) * 0.22} />
    <TextLabel x={22} y={-58} text="DIY" size={26} color="#5C3A22" weight={900} letterSpacing={3} />
    <TextLabel x={22} y={-30} text="PROJECTOR" size={17} color="#5C3A22" weight={800} letterSpacing={2} />
  </g>
);

export const PROJECTOR_SIMPLE_LENS = { x: -66, y: -84 } as const;

export const TestRoom: React.FC<{
  readonly frame: number;
  readonly curtain: number;
  readonly lampOn: number;
  readonly dim: number;
  readonly projection?: React.ReactNode;
  readonly showBeam?: boolean;
  readonly showSofa?: boolean;
  readonly sofaX?: number;
  readonly sofaY?: number;
  readonly sofaScale?: number;
  readonly showProjector?: boolean;
  readonly beamOpacity?: number;
  readonly children?: React.ReactNode;
}> = ({
  frame,
  curtain,
  lampOn,
  dim,
  projection,
  showBeam = false,
  showSofa = true,
  sofaX = 500,
  sofaY = 1140,
  sofaScale = 0.72,
  showProjector = true,
  beamOpacity = 0.5,
  children,
}) => {
  const tableX = 52;
  const tableY = 1064;
  const projX = 270;
  const projScale = 0.6;
  const projBaseY = tableY;
  const lensX = projX + PROJECTOR_SIMPLE_LENS.x * projScale;
  const lensY = projBaseY + PROJECTOR_SIMPLE_LENS.y * projScale;
  const sofa = (
    <g>
      {showSofa ? (
        <g transform={`translate(${sofaX} ${sofaY}) scale(${sofaScale})`}>
          <ellipse cx="444" cy="570" rx="440" ry="42" fill="url(#sb-floor-shadow)" />
          <path d="M 82 500 L 68 556 M 792 500 L 810 556" stroke="#2A1B19" strokeWidth="18" strokeLinecap="round" />
          <rect x="36" y="0" width="816" height="320" rx="72" fill="url(#sb-sofa)" stroke="#12333B" strokeWidth="8" />
          <path d="M 408 24 V 300" stroke="#12333B" strokeWidth="6" opacity="0.55" />
          <rect x="74" y="28" width="332" height="256" rx="56" fill="url(#sb-cushion)" />
          <rect x="482" y="28" width="332" height="256" rx="56" fill="url(#sb-cushion)" />
          <rect x="6" y="244" width="136" height="286" rx="62" fill="#236069" stroke="#12333B" strokeWidth="8" />
          <rect x="746" y="244" width="136" height="286" rx="62" fill="#236069" stroke="#12333B" strokeWidth="8" />
          <rect x="98" y="332" width="654" height="210" rx="48" fill="url(#sb-sofa-seat)" stroke="#12333B" strokeWidth="8" />
          <path d="M 425 352 V 522" stroke="#12333B" strokeWidth="6" opacity="0.5" />
          <rect x="126" y="350" width="280" height="166" rx="36" fill="url(#sb-cushion)" />
          <rect x="446" y="350" width="280" height="166" rx="36" fill="url(#sb-cushion)" />
          <g transform="translate(648 256) rotate(13)">
            <rect x="-48" y="-46" width="96" height="92" rx="22" fill={C.coral} stroke="#5F2228" strokeWidth="6" />
          </g>
        </g>
      ) : null}
    </g>
  );
  return (
    <g>
      <LivingRoom curtain={curtain} lampOn={lampOn} dim={dim} frame={frame} showWhiteWall />
      {sofa}
      {/* projector table + device */}
      <g>
        <ProjectorTable x={tableX} y={tableY} w={400} h={250} />
        {showProjector ? <ProjectorSimple cx={projX} baseY={projBaseY} scale={projScale} lensGlow={showBeam ? 0.8 : 0.35} /> : null}
      </g>
      {showBeam ? (
        <polygon
          points={`${lensX},${lensY - 12} 250,120 610,120 610,760 250,760 ${lensX},${lensY + 12}`}
          fill="url(#sb-beam)"
          opacity={beamOpacity}
        />
      ) : null}
      {projection}
      {children}
    </g>
  );
};
