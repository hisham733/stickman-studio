import React from "react";
import { useCurrentFrame } from "remotion";
import { Adam } from "../components/Adam";
import { camera } from "../lib/camera";
import { ShotCanvas } from "../components/ShotCanvas";
import { Rain, StoreInterior, TVSet } from "../components/SetPieces";
import { Backdrop } from "../components/Backdrop";
import { GasStation } from "../components/GasStation";
import { Fog, GlitchBars } from "../components/Fx";
import { flicker, ramp, shake } from "../lib/anim";

const S3Shot1: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.18, 1.03], y: [-90, 38], x: [20, -12], end: duration })}>
      <Backdrop frame={frame} horizon={1234} mist={1.4} parallax={0.9} />
      <GasStation frame={frame} lit />
      <Fog frame={frame} y={1220} opacity={0.55} speed={0.6} />
      <Rain frame={frame} count={35} opacity={0.18} />
      <text x={540} y={270} textAnchor="middle" fill="#c9d4c9" fontSize={24} letterSpacing={8} fontFamily="DejaVu Sans Mono, monospace" opacity={0.6}>LAST STOP - 2:31 AM</text>
    </ShotCanvas>
  );
};

const S3Shot2: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.12, 1.26], x: [-20, 38], y: [0, -22], end: duration })}>
      <Backdrop frame={frame + 20} horizon={1234} mist={1.2} parallax={1.1} moon={false} />
      <GasStation frame={frame + 12} lit />
      <Adam frame={frame} x={390} y={1510} scale={1.14} pose="walk" expression="uneasy" />
      <Fog frame={frame} y={1320} opacity={0.4} speed={0.9} />
      <Rain frame={frame} count={45} opacity={0.22} />
    </ShotCanvas>
  );
};

const S3Shot3: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.08, 1.18], x: [-35, 30], y: [0, 12], end: duration })} grain={0.5}>
      <StoreInterior frame={frame} />
      <Adam frame={frame} x={280 + ramp(frame, 0, duration, 0, 230)} y={1600} scale={1.18} pose="walk" expression="uneasy" />
      <rect x={120} y={330} width={190} height={520} fill="#020403" opacity={0.35} />
    </ShotCanvas>
  );
};

const S3Shot4: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const lamp = flicker(frame, 18);
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.1, 1.38], y: [0, 150], x: [0, -20], end: duration })} grain={0.55}>
      <StoreInterior frame={frame} />
      <rect width={1080} height={1920} fill="#e7ffd5" opacity={lamp > 0.55 ? 0.025 : 0.002} />
      <g opacity={0.75}>
        <path d="M 140 1380 L 260 810 L 328 1380 Z" fill="#000" opacity={0.55} />
        <path d="M 760 1380 L 860 760 L 940 1380 Z" fill="#000" opacity={0.45} />
      </g>
      <Fog frame={frame + 30} y={1280} opacity={0.2} speed={0.4} scale={1.2} />
    </ShotCanvas>
  );
};

const S3Shot5: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.03, 1.25], x: [0, 55], y: [0, -30], end: duration })} grain={0.52}>
      <StoreInterior frame={frame} tv />
      <TVSet frame={frame + 12} mode="static" x={770} y={870} scale={0.72} />
      <Adam frame={frame} x={300} y={1600} scale={1.18} pose="stand" expression="uneasy" />
      <rect x={650} y={740} width={260} height={290} fill="#92c3a2" opacity={0.06} filter="url(#blur24)" />
    </ShotCanvas>
  );
};

const S3Shot6: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const t = shake(frame, 2.2, 41);
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.0, 1.38], x: [0, 30], y: [0, 48], end: duration })} grain={0.5} scanlines={0.25}>
      <g transform={`translate(${t.x} ${t.y})`}>
        <StoreInterior frame={frame} tv />
        <TVSet frame={frame} mode="news" x={540} y={760} scale={1.45} />
        <Adam frame={frame} x={160} y={1740} scale={1.35} pose="stand" expression="fear" opacity={0.7} />
        <GlitchBars frame={frame} intensity={0.15 + Math.abs(Math.sin(frame * 0.4)) * 0.22} seed={14} />
      </g>
    </ShotCanvas>
  );
};

const S3Shot7: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const facing = ramp(frame, 14, 34, 1, -1);
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.16, 1.25], x: [0, 170], y: [0, 25], end: duration })} grain={0.52}>
      <StoreInterior frame={frame} />
      <Adam frame={frame} x={540} y={1620} scale={1.45} pose="turn" facing={facing} expression="fear" />
      <g opacity={0.5}>
        <path d="M 760 830 L 790 1320" stroke="#1b241e" strokeWidth={12} />
        <path d="M 710 860 Q 790 900 850 1010 L 810 1120 Q 760 1000 690 960 Z" fill="#111813" />
      </g>
    </ShotCanvas>
  );
};

const S3Shot8: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const t = shake(frame, 4, 33);
  const shadow = ramp(frame, 8, 22, 0, 0.6) * ramp(frame, 36, 54, 0.6, 0);
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.1, 1.38], x: [0, -75], y: [0, 25], end: duration })} grain={0.56}>
      <g transform={`translate(${t.x} ${t.y})`}>
        <StoreInterior frame={frame} />
        <Adam frame={frame} x={300} y={1640} scale={1.2} pose="look" expression="fear" phone />
        <g opacity={shadow}>
          <Adam frame={frame + 15} x={730} y={1420} scale={1.5} pose="double" expression="blank" glitch />
        </g>
        <g transform="translate(820 1040)" opacity={0.8}>
          <path d="M -55 0 L 55 0 L 72 260 L -72 260 Z" fill="#0c110e" />
          <path d="M -40 20 L 40 20" stroke="#263229" strokeWidth={4} />
        </g>
      </g>
      <GlitchBars frame={frame} intensity={0.08 + Math.abs(Math.sin(frame * 0.33)) * 0.14} seed={18} />
    </ShotCanvas>
  );
};

export const Scene3: React.FC<{ index: number; duration: number }> = ({ index, duration }) => {
  switch (index) {
    case 0: return <S3Shot1 duration={duration} />;
    case 1: return <S3Shot2 duration={duration} />;
    case 2: return <S3Shot3 duration={duration} />;
    case 3: return <S3Shot4 duration={duration} />;
    case 4: return <S3Shot5 duration={duration} />;
    case 5: return <S3Shot6 duration={duration} />;
    case 6: return <S3Shot7 duration={duration} />;
    case 7: return <S3Shot8 duration={duration} />;
    default: return null;
  }
};
