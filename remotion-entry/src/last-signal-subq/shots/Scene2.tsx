import React from "react";
import { useCurrentFrame } from "remotion";
import { Adam } from "../components/Adam";
import { camera } from "../lib/camera";
import { ShotCanvas } from "../components/ShotCanvas";
import { CarExterior, CarInterior, CarInteriorForeground, ForestRoad, PhoneProp } from "../components/SetPieces";
import { Fog, GlitchBars } from "../components/Fx";
import { ramp, shake } from "../lib/anim";

const S2Shot1: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.16, 1.28], x: [-95, 38], y: [0, -8], rotate: [0, -2], end: duration })}>
      <ForestRoad frame={frame} carX={460} brake />
      <g transform="rotate(-7 540 1600)">
        <CarExterior frame={frame} x={460} y={1600} scale={0.84} brake />
      </g>
      <g stroke="#c6d2ca" strokeWidth={5} opacity={0.18}>
        <path d="M 270 1800 Q 380 1700 440 1650" fill="none" />
        <path d="M 190 1840 Q 330 1730 410 1670" fill="none" />
      </g>
      <Fog frame={frame} y={1350} opacity={0.42} speed={1.2} />
    </ShotCanvas>
  );
};

const S2Shot2: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.1, 1.22], x: [15, -20], y: [0, -30], end: duration })}>
      <ForestRoad frame={frame} carX={640} />
      <CarExterior frame={frame} x={680} y={1540} scale={0.88} />
      <path d="M 590 1500 L 520 1600" stroke="#1e2623" strokeWidth={12} opacity={0.8} />
      <Adam frame={frame} x={420} y={1608} scale={1.12} pose="walk" expression="uneasy" facing={-1} />
      <Fog frame={frame} y={1280} opacity={0.38} speed={0.8} />
    </ShotCanvas>
  );
};

const S2Shot3: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.12, 1.28], x: [-30, 40], y: [0, 20], end: duration })}>
      <ForestRoad frame={frame} carX={780} />
      <CarExterior frame={frame} x={810} y={1540} scale={0.72} />
      <Adam frame={frame} x={360} y={1530} scale={1.08} pose="walk" expression="calm" />
      <Adam frame={frame + 4} x={600} y={1320} scale={0.84} pose="stand" expression="blank" />
      <Fog frame={frame} y={1230} opacity={0.42} speed={0.7} />
    </ShotCanvas>
  );
};

const S2Shot4: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.28, 1.52], x: [20, -55], y: [45, -8], end: duration })}>
      <ForestRoad frame={frame} carX={900} headlights />
      <Adam frame={frame} x={382} y={1640} scale={1.7} pose="stand" expression="uneasy" />
      <Adam frame={frame + 4} x={662} y={1628} scale={1.7} pose="double" expression="blank" glitch />
      <rect width={1080} height={1920} fill="#0a1511" opacity={0.28} />
      <Fog frame={frame} y={1250} opacity={0.3} speed={0.5} />
    </ShotCanvas>
  );
};

const S2Shot5: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const flash = frame < 16 || (frame > 27 && frame < 40) || (frame > 49 && frame < 56);
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.06, 1.12], x: [-10, 10], end: duration })}>
      <ForestRoad frame={frame} carX={520} headlights={flash} />
      <CarExterior frame={frame} x={520} y={1650} scale={0.75} />
      <Adam frame={frame} x={540} y={1390} scale={0.9} pose="double" expression="blank" opacity={flash ? 0.75 : 0} glitch={!flash} />
      <rect width={1080} height={1920} fill="#000" opacity={flash ? 0.02 : 0.22} />
      <Fog frame={frame} y={1260} opacity={flash ? 0.48 : 0.22} speed={1.3} />
    </ShotCanvas>
  );
};

const S2Shot6: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const t = shake(frame, 7, 3);
  const runX = ramp(frame, 0, duration, 720, 250);
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.14, 1.25], x: [-40, 25], y: [0, 30], end: duration })}>
      <g transform={`translate(${t.x} ${t.y})`}>
        <ForestRoad frame={frame} carX={860} />
        <CarExterior frame={frame} x={860} y={1580} scale={0.8} />
        <Adam frame={frame} x={runX} y={1540} scale={1.12} pose="walk" facing={-1} expression="fear" />
        <g fill="#9eaaa2" opacity={0.16}>
          {Array.from({ length: 14 }, (_, index) => <circle key={index} cx={runX + 60 + (index % 5) * 20} cy={1540 - (index % 4) * 95} r={2 + (index % 3)} />)}
        </g>
      </g>
    </ShotCanvas>
  );
};

const S2Shot7: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.04, 1.18], x: [0, -28], y: [0, 12], end: duration })}>
      <CarInterior frame={frame} phoneGlow />
      <Adam frame={frame} x={330} y={1458} scale={1.2} pose="look" expression="uneasy" />
      <CarInteriorForeground />
      <PhoneProp frame={frame} x={782} y={1120} scale={0.5} mode="incoming" rotate={8} />
    </ShotCanvas>
  );
};

const S2Shot8: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const t = shake(frame, 3.5, 9);
  const intensity = ramp(frame, 35, 52, 0, 0.8);
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.22, 1.46], x: [0, 18], y: [0, -16], end: duration })}>
      <g transform={`translate(${t.x} ${t.y})`}>
        <CarInterior frame={frame} phoneGlow={false} rearMirrorFigure />
        <Adam frame={frame} x={486} y={1960} scale={2.15} pose="fear" expression="fear" />
        <PhoneProp frame={frame} x={660} y={900} scale={0.36} mode="call" rotate={22} />
        <GlitchBars frame={frame} intensity={intensity} seed={8} />
      </g>
    </ShotCanvas>
  );
};

export const Scene2: React.FC<{ index: number; duration: number }> = ({ index, duration }) => {
  switch (index) {
    case 0: return <S2Shot1 duration={duration} />;
    case 1: return <S2Shot2 duration={duration} />;
    case 2: return <S2Shot3 duration={duration} />;
    case 3: return <S2Shot4 duration={duration} />;
    case 4: return <S2Shot5 duration={duration} />;
    case 5: return <S2Shot6 duration={duration} />;
    case 6: return <S2Shot7 duration={duration} />;
    case 7: return <S2Shot8 duration={duration} />;
    default: return null;
  }
};
