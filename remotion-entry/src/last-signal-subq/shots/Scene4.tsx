import React from "react";
import { useCurrentFrame } from "remotion";
import { Adam } from "../components/Adam";
import { camera } from "../lib/camera";
import { ShotCanvas } from "../components/ShotCanvas";
import { CctvFeed, MonitorWall } from "../components/SetPieces";
import { GlitchBars } from "../components/Fx";
import { ramp, shake } from "../lib/anim";

const S4Shot1: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.0, 1.2], y: [0, 30], x: [0, -20], end: duration })} grain={0.55}>
      <rect width={1080} height={1920} fill="#040706" />
      <rect x={260} y={180} width={560} height={1050} fill="#0b100d" stroke="#1d2621" strokeWidth={12} />
      <rect x={300} y={220} width={480} height={970} fill="#060a08" />
      <rect x={330} y={250} width={420} height={870} fill="#0e1712" />
      <rect x={330} y={250} width={420} height={870} fill="#66c7a3" opacity={0.06} />
      <path d="M 330 250 L 750 250" stroke="#28352e" strokeWidth={6} />
      <circle cx={540} cy={540} r={170} fill="url(#lampGlow)" opacity={0.12} />
      <Adam frame={frame} x={540} y={1510} scale={1.6} pose="walk" expression="uneasy" />
      <rect x={330} y={1080} width={420} height={10} fill="#1d2822" />
      <text x={540} y={1160} textAnchor="middle" fill="#7f9a89" fontSize={17} letterSpacing={6} fontFamily="DejaVu Sans Mono, monospace">SECURITY</text>
    </ShotCanvas>
  );
};

const S4Shot2: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.06, 1.18], x: [-45, 45], y: [0, -20], end: duration })} grain={0.54} scanlines={0.18}>
      <MonitorWall frame={frame} reveal={0} />
      <Adam frame={frame} x={250} y={1780} scale={1.55} pose="back" />
    </ShotCanvas>
  );
};

const S4Shot3: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.08, 1.36], x: [0, 60], y: [0, -55], end: duration })} grain={0.54} scanlines={0.22}>
      <MonitorWall frame={frame} reveal={0.12} />
      <Adam frame={frame} x={210} y={1800} scale={1.6} pose="back" />
    </ShotCanvas>
  );
};

const S4Shot4: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const reveal = ramp(frame, 8, 30, 0.12, 1);
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.18, 1.55], x: [-20, 35], y: [20, -75], end: duration })} grain={0.56} scanlines={0.28}>
      <MonitorWall frame={frame} reveal={reveal} />
      <Adam frame={frame} x={170} y={1840} scale={1.6} pose="back" opacity={0.85} />
      <GlitchBars frame={frame} intensity={0.08 + reveal * 0.15} seed={24} />
    </ShotCanvas>
  );
};

const S4Shot5: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const t = shake(frame, 3.5, 6);
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.35, 2.35], x: [0, 15], y: [0, 40], end: duration })} grain={0.6} scanlines={0.45}>
      <rect width={1080} height={1920} fill="#030504" />
      <g transform={`translate(${t.x} ${t.y}) translate(0 510) scale(1.35)`}>
        <rect x={-10} y={-10} width={820} height={520} fill="#020403" stroke="#25312b" strokeWidth={14} />
        <CctvFeed frame={frame} reveal={1} />
      </g>
      <GlitchBars frame={frame} intensity={0.2 + Math.abs(Math.sin(frame * 0.6)) * 0.25} seed={29} />
    </ShotCanvas>
  );
};

const S4Shot6: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.3, 1.9], x: [0, -25], y: [0, 18], end: duration })} grain={0.62} scanlines={0.5}>
      <rect width={1080} height={1920} fill="#030504" />
      <g transform="translate(0 560) scale(1.35)">
        <CctvFeed frame={frame} reveal={0.2} turn={1} smile={0.1} />
      </g>
      <GlitchBars frame={frame} intensity={0.18 + Math.abs(Math.sin(frame * 0.45)) * 0.2} seed={33} />
    </ShotCanvas>
  );
};

const S4Shot7: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.45, 2.25], x: [10, -15], y: [0, 25], end: duration })} grain={0.65} scanlines={0.55}>
      <rect width={1080} height={1920} fill="#030504" />
      <g transform="translate(-40 560) scale(1.45)">
        <CctvFeed frame={frame} reveal={0.1} turn={1} smile={1} />
      </g>
      <GlitchBars frame={frame} intensity={0.35 + Math.abs(Math.sin(frame * 0.7)) * 0.3} seed={38} />
    </ShotCanvas>
  );
};

const S4Shot8: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.3, 1.05], x: [0, -20], y: [0, 15], end: duration })} grain={0.58} scanlines={0.15}>
      <MonitorWall frame={frame} blackout={1} />
      <rect width={1080} height={1920} fill="#000" opacity={0.25} />
    </ShotCanvas>
  );
};

export const Scene4: React.FC<{ index: number; duration: number }> = ({ index, duration }) => {
  switch (index) {
    case 0: return <S4Shot1 duration={duration} />;
    case 1: return <S4Shot2 duration={duration} />;
    case 2: return <S4Shot3 duration={duration} />;
    case 3: return <S4Shot4 duration={duration} />;
    case 4: return <S4Shot5 duration={duration} />;
    case 5: return <S4Shot6 duration={duration} />;
    case 6: return <S4Shot7 duration={duration} />;
    case 7: return <S4Shot8 duration={duration} />;
    default: return null;
  }
};
