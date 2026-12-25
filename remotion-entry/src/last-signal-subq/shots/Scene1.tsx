import React from "react";
import { useCurrentFrame } from "remotion";
import { Adam } from "../components/Adam";
import { camera } from "../lib/camera";
import { ShotCanvas } from "../components/ShotCanvas";
import { CarExterior, CarInterior, CarInteriorForeground, ForestRoad, PhoneProp, Rain } from "../components/SetPieces";
import { Fog } from "../components/Fx";
import { ramp } from "../lib/anim";

const Title: React.FC<{ frame: number }> = ({ frame }) => {
  const opacity = ramp(frame, 8, 24, 0, 1) * ramp(frame, 92, 108, 1, 0);
  return (
    <g opacity={opacity}>
      <text x={540} y={330} textAnchor="middle" fill="#e9e6d8" fontSize={76} fontWeight="bold" letterSpacing={8} fontFamily="DejaVu Serif, serif">THE LAST SIGNAL</text>
      <text x={540} y={382} textAnchor="middle" fill="#aab8ad" fontSize={25} letterSpacing={7} fontFamily="DejaVu Sans Mono, monospace">PART 1 - DON'T ANSWER THE PHONE</text>
      <path d="M 300 414 L 780 414" stroke="#7e8d82" strokeWidth={2} opacity={0.7} />
    </g>
  );
};

const S1Shot1: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.0, 1.06], x: [-18, 14], y: [0, -14], end: duration })}>
      <ForestRoad frame={frame} carX={420} />
      <CarExterior frame={frame} x={420} y={1600} scale={0.78} />
      <Fog frame={frame} y={1080} opacity={0.38} speed={0.6} />
      <Title frame={frame} />
    </ShotCanvas>
  );
};

const S1Shot2: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.02, 1.1], x: [0, 22], y: [0, -10], end: duration })}>
      <CarInterior frame={frame} phoneGlow />
      <Adam frame={frame} x={340} y={1452} scale={1.28} pose="stand" expression="calm" />
      <CarInteriorForeground />
      <PhoneProp frame={frame} x={770} y={1110} scale={0.46} mode="incoming" rotate={12} />
    </ShotCanvas>
  );
};

const S1Shot3: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.2, 1.48], x: [0, -18], y: [0, 18], end: duration })}>
      <g filter="url(#blur12)" opacity={0.48}>
        <CarInterior frame={frame} phoneGlow={false} />
      </g>
      <PhoneProp frame={frame} x={540} y={900} scale={1.35} mode="unknown" rotate={-4} />
    </ShotCanvas>
  );
};

const S1Shot4: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.2, 1.36], x: [0, 18], y: [0, -12], end: duration })}>
      <CarInterior frame={frame} phoneGlow={false} />
      <Adam frame={frame} x={485} y={1940} scale={2.25} pose="look" expression="uneasy" />
      <PhoneProp frame={frame} x={600} y={1010} scale={0.32} mode="call" rotate={18} />
      <g transform="translate(720 840)" opacity={0.7}>
        {Array.from({ length: 14 }, (_, index) => {
          const h = 18 + Math.abs(Math.sin(frame * 0.35 + index * 1.4)) * 80;
          return <rect key={index} x={index * 15} y={-h / 2} width={5} height={h} rx={2} fill="#9ed8df" opacity={0.35 + (index % 3) * 0.15} />;
        })}
      </g>
    </ShotCanvas>
  );
};

const S1Shot5: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.04, 1.16], x: [0, -22], y: [0, 8], end: duration })}>
      <CarInterior frame={frame} phoneGlow />
      <Adam frame={frame} x={320} y={1450} scale={1.16} pose="stand" expression="uneasy" />
      <CarInteriorForeground />
      <PhoneProp frame={frame} x={586} y={1040} scale={0.31} mode="call" rotate={18} />
    </ShotCanvas>
  );
};

const S1Shot6: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.0, 1.36], y: [0, 82], end: duration })}>
      <CarInterior frame={frame} phoneGlow={false} />
      <PhoneProp frame={frame} x={790} y={1210} scale={0.42} mode="ended" rotate={10} />
      <g opacity={0.8} transform="translate(540 950)">
        <circle cx={0} cy={-180} r={34} fill="#ecebdf" />
        <path d="M -30 -140 L 30 -140 L 38 -20 L -38 -20 Z" fill="#0a0c0f" />
        <path d="M -18 -20 L -28 72 M 18 -20 L 28 72" stroke="#0a0c0f" strokeWidth={18} strokeLinecap="round" />
      </g>
      <Rain frame={frame} count={30} opacity={0.18} />
    </ShotCanvas>
  );
};

const S1Shot7: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.12, 1.3], x: [0, 12], y: [0, -18], end: duration })}>
      <ForestRoad frame={frame} carX={520} />
      <CarExterior frame={frame} x={520} y={1660} scale={0.68} />
      <ellipse cx={540} cy={1370} rx={190} ry={260} fill="#e8ffd5" opacity={0.045} filter="url(#blur24)" />
      <Adam frame={frame} x={540} y={1428} scale={0.86} pose="stand" expression="blank" />
      <Fog frame={frame} y={1240} opacity={0.35} speed={0.5} />
    </ShotCanvas>
  );
};

const S1Shot8: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.08, 1.47], x: [0, 18], y: [0, 88], end: duration })}>
      <ForestRoad frame={frame} carX={480} brake />
      <CarExterior frame={frame} x={480} y={1760} scale={0.96} brake />
      <Adam frame={frame} x={540} y={1308} scale={1.0} pose="stand" expression="blank" />
      <g stroke="#dbe8df" strokeWidth={2} opacity={0.18}>
        {Array.from({ length: 18 }, (_, index) => <path key={index} d={`M ${index * 70} ${1180 + (index % 5) * 80} l 95 0`} />)}
      </g>
      <Fog frame={frame} y={1190} opacity={0.48} speed={0.9} />
    </ShotCanvas>
  );
};

export const Scene1: React.FC<{ index: number; duration: number }> = ({ index, duration }) => {
  switch (index) {
    case 0: return <S1Shot1 duration={duration} />;
    case 1: return <S1Shot2 duration={duration} />;
    case 2: return <S1Shot3 duration={duration} />;
    case 3: return <S1Shot4 duration={duration} />;
    case 4: return <S1Shot5 duration={duration} />;
    case 5: return <S1Shot6 duration={duration} />;
    case 6: return <S1Shot7 duration={duration} />;
    case 7: return <S1Shot8 duration={duration} />;
    default: return null;
  }
};
