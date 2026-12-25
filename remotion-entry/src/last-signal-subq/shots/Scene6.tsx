import React from "react";
import { useCurrentFrame } from "remotion";
import { Adam } from "../components/Adam";
import { camera } from "../lib/camera";
import { ShotCanvas } from "../components/ShotCanvas";
import { DoorProp, Dust, PhoneProp, PhotoWall } from "../components/SetPieces";
import { GlitchBars } from "../components/Fx";
import { ramp, shake } from "../lib/anim";

const S6Shot1: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.1, 1.22], x: [-80, 80], y: [0, -12], end: duration })} grain={0.55}>
      <PhotoWall frame={frame} />
      <Adam frame={frame} x={300} y={1710} scale={1.38} pose="walk" expression="uneasy" />
      <Dust frame={frame} count={55} />
    </ShotCanvas>
  );
};

const S6Shot2: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.05, 1.38], x: [0, -15], y: [0, 25], end: duration })} grain={0.58}>
      <PhotoWall frame={frame} close />
      <Dust frame={frame} count={70} />
    </ShotCanvas>
  );
};

const S6Shot3: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.08, 1.24], x: [0, 25], y: [0, -12], end: duration })} grain={0.56}>
      <g filter="url(#blur12)" opacity={0.4}>
        <PhotoWall frame={frame} close />
      </g>
      <Adam frame={frame} x={430} y={1860} scale={1.72} pose="look" expression="uneasy" />
      <PhoneProp frame={frame} x={565} y={1518} scale={0.72} mode="incoming" rotate={-9} />
    </ShotCanvas>
  );
};

const S6Shot4: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const t = shake(frame, 1.6, 31);
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.3, 1.52], x: [0, -14], y: [0, 12], end: duration })} grain={0.6}>
      <g transform={`translate(${t.x} ${t.y})`}>
        <rect width={1080} height={1920} fill="#030504" />
        <g filter="url(#blur12)" opacity={0.3}>
          <PhotoWall frame={frame} close />
        </g>
        <Adam frame={frame} x={470} y={2040} scale={2.62} pose="look" expression="uneasy" />
        <PhoneProp frame={frame} x={650} y={900} scale={0.44} mode="call" rotate={24} />
      </g>
    </ShotCanvas>
  );
};

const S6Shot5: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.42, 1.72], x: [0, 10], y: [0, -8], end: duration })} grain={0.62}>
      <rect width={1080} height={1920} fill="#030504" />
      <ellipse cx={510} cy={780} rx={430} ry={520} fill="#1d302a" opacity={0.32} filter="url(#blur24)" />
      <Adam frame={frame} x={470} y={2040} scale={2.62} pose="look" expression="fear" />
      <PhoneProp frame={frame} x={650} y={900} scale={0.44} mode="son" rotate={24} />
      <g opacity={0.35}>
        {Array.from({ length: 9 }, (_, index) => (
          <rect key={index} x={620 + index * 18} y={980} width={5} height={20 + Math.abs(Math.sin(frame * 0.3 + index)) * 80} fill="#95c6b6" />
        ))}
      </g>
    </ShotCanvas>
  );
};

const S6Shot6: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const t = shake(frame, 1.4, 37);
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.55, 1.62], x: [0, -4], y: [0, 3], end: duration })} grain={0.64}>
      <g transform={`translate(${t.x} ${t.y})`}>
        <rect width={1080} height={1920} fill="#020303" />
        <ellipse cx={540} cy={820} rx={360} ry={420} fill="#17231f" opacity={0.35} filter="url(#blur24)" />
        <Adam frame={frame} x={490} y={2040} scale={2.62} pose="fear" expression="fear" />
        <GlitchBars frame={frame} intensity={0.05 + Math.abs(Math.sin(frame * 0.25)) * 0.08} seed={47} />
      </g>
    </ShotCanvas>
  );
};

const S6Shot7: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const knock = frame > 18 && frame < 90 ? Math.max(0, Math.sin((frame - 18) * 0.55)) : 0;
  const t = shake(frame, knock * 8, 43);
  return (
    <ShotCanvas camera={camera(frame, { scale: [1.08, 1.16], x: [0, 12], y: [0, -18], end: duration })} grain={0.6}>
      <g transform={`translate(${t.x} ${t.y})`}>
        <DoorProp frame={frame} knock={knock} open={0.02} />
        <Dust frame={frame} count={60} />
        <Adam frame={frame} x={250} y={1800} scale={1.05} pose="look" expression="fear" opacity={0.9} />
      </g>
    </ShotCanvas>
  );
};

const S6Shot8: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const hand = ramp(frame, 20, 105, 0, 1);
  const black = ramp(frame, 122, 128, 0, 1);
  const title = ramp(frame, 138, 148, 0, 1);
  return (
    <ShotCanvas
      camera={camera(frame, { scale: [1.15, 1.75], x: [0, 55], y: [0, -70], end: duration })}
      overlay={
        <>
          <rect width={1080} height={1920} fill="#000" opacity={black} />
          <g opacity={title}>
            <text x={540} y={860} textAnchor="middle" fill="#d9d8cc" fontSize={44} letterSpacing={5} fontFamily="DejaVu Serif, serif">TO BE CONTINUED...</text>
            <text x={540} y={924} textAnchor="middle" fill="#8c9a90" fontSize={19} letterSpacing={3} fontFamily="DejaVu Sans Mono, monospace">THE CALL CAME FROM 27 YEARS IN THE FUTURE.</text>
          </g>
        </>
      }
      grain={0.6}
    >
      <DoorProp frame={frame} open={0.06 + hand * 0.05} />
      <Adam frame={frame} x={300} y={1810} scale={1.35} pose="walk" expression="fear" />
      <g opacity={0.9}>
        <path d={`M 382 1430 Q ${420 + hand * 120} 1320 ${690} ${1110 - hand * 30}`} stroke="#151922" strokeWidth={26} fill="none" strokeLinecap="round" />
        <circle cx={690} cy={1110 - hand * 30} r={14} fill="#f1efe4" stroke="#c8c6bb" strokeWidth={2} />
      </g>
      <rect x={680} y={1030} width={68} height={20} rx={8} fill="#645a42" opacity={0.9} />
    </ShotCanvas>
  );
};

export const Scene6: React.FC<{ index: number; duration: number }> = ({ index, duration }) => {
  switch (index) {
    case 0: return <S6Shot1 duration={duration} />;
    case 1: return <S6Shot2 duration={duration} />;
    case 2: return <S6Shot3 duration={duration} />;
    case 3: return <S6Shot4 duration={duration} />;
    case 4: return <S6Shot5 duration={duration} />;
    case 5: return <S6Shot6 duration={duration} />;
    case 6: return <S6Shot7 duration={duration} />;
    case 7: return <S6Shot8 duration={duration} />;
    default: return null;
  }
};
