import React from "react";
import { useCurrentFrame } from "remotion";
import { Adam } from "../components/Adam";
import { camera } from "../lib/camera";
import { ShotCanvas } from "../components/ShotCanvas";
import { DoorProp, PhoneRoom, Staircase } from "../components/SetPieces";
import { Fog, GlitchBars } from "../components/Fx";
import { shake } from "../lib/anim";

const Receiver: React.FC<{ x: number; y: number; scale?: number; rotate?: number }> = ({ x, y, scale = 1, rotate = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
    <path d="M -88 -8 Q -88 -48 -48 -48 L -20 -20 L 20 -20 L 48 -48 Q 88 -48 88 -8 Q 88 32 48 32 L 20 4 L -20 4 L -48 32 Q -88 32 -88 -8 Z" fill="#121815" stroke="#3d4b42" strokeWidth={4} />
    <rect x={-38} y={-18} width={76} height={34} rx={17} fill="#1d2923" />
    <ellipse cx={-68} cy={-8} rx={18} ry={12} fill="#26332c" />
    <ellipse cx={68} cy={-8} rx={18} ry={12} fill="#26332c" />
    <path d="M 78 28 Q 110 70 80 120 Q 50 160 20 190" stroke="#070a08" strokeWidth={7} fill="none" />
  </g>
);

const S5Shot1: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.0, 1.18], y: [0, 35], x: [0, -18], end: duration })} grain={0.55}>
      <rect width={1080} height={1920} fill="#050807" />
      <rect y={1040} width={1080} height={880} fill="#0a0e0b" />
      <path d="M 120 1040 L 960 1040 L 1080 1920 L 0 1920 Z" fill="#0d120f" />
      <path d="M 470 1040 L 610 1040 L 700 1920 L 380 1920 Z" fill="#020403" />
      <g transform="translate(540 1320)">
        <circle r={120 + Math.sin(frame * 0.18) * 18} fill="none" stroke="#8fcbb5" strokeWidth={2} opacity={0.15} />
        <rect x={-44} y={-64} width={88} height={128} rx={12} fill="#0b1412" stroke="#41524a" strokeWidth={3} />
        <rect x={-35} y={-54} width={70} height={96} rx={6} fill="#82c7b2" opacity={0.28} />
        <text x={0} y={-30} textAnchor="middle" fill="#c7e9da" fontSize={13} fontFamily="DejaVu Sans Mono, monospace">RING</text>
      </g>
      <Adam frame={frame} x={250} y={1680} scale={1.45} pose="look" expression="uneasy" />
    </ShotCanvas>
  );
};

const S5Shot2: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.0, 1.22], y: [0, -55], x: [0, 20], end: duration })} grain={0.56}>
      <Staircase frame={frame} />
      <Adam frame={frame} x={540} y={1520} scale={0.92} pose="walk" expression="uneasy" />
      <Fog frame={frame} y={1450} opacity={0.22} speed={0.4} scale={1.2} />
    </ShotCanvas>
  );
};

const S5Shot3: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.14, 1.02], y: [30, -30], x: [0, 15], end: duration })} grain={0.55}>
      <PhoneRoom frame={frame} />
      <Adam frame={frame} x={540} y={1740} scale={1.05} pose="stand" expression="uneasy" />
    </ShotCanvas>
  );
};

const S5Shot4: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.18, 1.34], x: [-120, 120], y: [0, -12], end: duration })} grain={0.58}>
      <PhoneRoom frame={frame} close />
      <text x={540} y={1730} textAnchor="middle" fill="#8fb9a2" fontSize={20} letterSpacing={6} fontFamily="DejaVu Sans Mono, monospace" opacity={0.65}>EVERY DATE IS DIFFERENT</text>
    </ShotCanvas>
  );
};

const S5Shot5: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.15, 1.4], x: [0, 30], y: [0, -15], end: duration })} grain={0.58}>
      <g filter="url(#blur12)" opacity={0.45}>
        <PhoneRoom frame={frame} close />
      </g>
      <Adam frame={frame} x={330} y={1870} scale={2.15} pose="look" expression="uneasy" />
      <Receiver x={555} y={985} scale={1.45} rotate={-18} />
      <ellipse cx={555} cy={985} rx={210} ry={160} fill="url(#phoneGlow)" opacity={0.18} filter="url(#blur24)" />
    </ShotCanvas>
  );
};

const S5Shot6: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const t = shake(frame, 2.2, 12);
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.35, 1.65], x: [0, -18], y: [0, 18], end: duration })} grain={0.6}>
      <g transform={`translate(${t.x} ${t.y})`}>
        <rect width={1080} height={1920} fill="#040706" />
        <g filter="url(#blur12)" opacity={0.32}>
          <PhoneRoom frame={frame} close />
        </g>
        <Adam frame={frame} x={470} y={2020} scale={2.6} pose="fear" expression="fear" />
        <Receiver x={630} y={845} scale={1.15} rotate={22} />
        <GlitchBars frame={frame} intensity={0.12 + Math.abs(Math.sin(frame * 0.4)) * 0.18} seed={44} />
      </g>
    </ShotCanvas>
  );
};

const S5Shot7: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const t = shake(frame, 5, 19);
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.05, 1.28], x: [0, -55], y: [0, 25], rotate: [0, 2], end: duration })} grain={0.58}>
      <g transform={`translate(${t.x} ${t.y})`}>
        <PhoneRoom frame={frame} />
        <Adam frame={frame} x={540} y={1690} scale={1.55} pose="turn" expression="fear" />
        <rect width={1080} height={1920} fill="#ff2a1c" opacity={0.04 + Math.abs(Math.sin(frame * 0.3)) * 0.05} />
      </g>
    </ShotCanvas>
  );
};

const S5Shot8: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const t = shake(frame, 6, 23);
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.25, 1.08], y: [90, -90], x: [0, 22], end: duration })} grain={0.6}>
      <g transform={`translate(${t.x} ${t.y})`}>
        <DoorProp frame={frame} open={0.12} />
        <rect width={1080} height={1920} fill="#ff2418" opacity={0.08 + Math.abs(Math.sin(frame * 0.35)) * 0.07} />
        <Adam frame={frame} x={350} y={1800} scale={1.25} pose="look" expression="fear" facing={1} />
      </g>
    </ShotCanvas>
  );
};

export const Scene5: React.FC<{ index: number; duration: number }> = ({ index, duration }) => {
  switch (index) {
    case 0: return <S5Shot1 duration={duration} />;
    case 1: return <S5Shot2 duration={duration} />;
    case 2: return <S5Shot3 duration={duration} />;
    case 3: return <S5Shot4 duration={duration} />;
    case 4: return <S5Shot5 duration={duration} />;
    case 5: return <S5Shot6 duration={duration} />;
    case 6: return <S5Shot7 duration={duration} />;
    case 7: return <S5Shot8 duration={duration} />;
    default: return null;
  }
};
