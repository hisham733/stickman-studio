import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { loadFont } from "@remotion/google-fonts/Fredoka";
import { Defs } from "./art";
import { CAPTIONS } from "./captions";
import { S1Materials, S2Base, S3Scissor, S4Hydraulic, S5Connect, S6Assembly, S7Test, S8Pascal, S9Hero } from "./scenes";
import { HEIGHT, SCENES, WIDTH } from "./theme";

const { fontFamily } = loadFont("normal", { weights: ["500", "600", "700"], subsets: ["latin"] });
const FONT = `${fontFamily}, "DejaVu Sans", sans-serif`;

const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  let cue: { t: string; s: number; e: number } | null = null;
  for (const c of CAPTIONS) {
    if (frame >= c.s && frame < c.e) cue = c;
  }
  if (!cue) return null;
  const age = frame - cue.s;
  const remaining = cue.e - frame;
  const pop = 0.9 + 0.1 * Math.min(1, age / 4);
  const opacity = Math.min(1, age / 1.5) * Math.min(1, remaining / 3);
  return (
    <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          top: 1318,
          left: 40,
          right: 40,
          height: 170,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          opacity,
          transform: `scale(${pop})`,
        }}
      >
        <span
          style={{
            fontFamily: FONT,
            fontWeight: 700,
            fontSize: 88,
            lineHeight: 1,
            color: "#ffffff",
            WebkitTextStroke: "13px #11151d",
            paintOrder: "stroke fill",
            textShadow: "0 9px 0 rgba(0,0,0,0.22)",
            letterSpacing: 0.5,
            whiteSpace: "nowrap",
          }}
        >
          {cue.t}
        </span>
      </div>
    </AbsoluteFill>
  );
};

const SceneSvg: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={{ position: "absolute", inset: 0 }}>
    <Defs />
    {children}
  </svg>
);

export const HydraulicLift: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#bfe1ec" }}>
      <Audio src={staticFile("hydraulic_lift/audio/master.mp3")} />
      <Sequence from={SCENES.s1Materials.from} durationInFrames={SCENES.s1Materials.duration} name="S1 materials">
        <SceneSvg>
          <S1Materials />
        </SceneSvg>
      </Sequence>
      <Sequence from={SCENES.s2Base.from} durationInFrames={SCENES.s2Base.duration} name="S2 base">
        <SceneSvg>
          <S2Base />
        </SceneSvg>
      </Sequence>
      <Sequence from={SCENES.s3Scissor.from} durationInFrames={SCENES.s3Scissor.duration} name="S3 scissor">
        <SceneSvg>
          <S3Scissor />
        </SceneSvg>
      </Sequence>
      <Sequence from={SCENES.s4Hydraulic.from} durationInFrames={SCENES.s4Hydraulic.duration} name="S4 hydraulic">
        <SceneSvg>
          <S4Hydraulic />
        </SceneSvg>
      </Sequence>
      <Sequence from={SCENES.s5Connect.from} durationInFrames={SCENES.s5Connect.duration} name="S5 connect">
        <SceneSvg>
          <S5Connect />
        </SceneSvg>
      </Sequence>
      <Sequence from={SCENES.s6Assembly.from} durationInFrames={SCENES.s6Assembly.duration} name="S6 assembly">
        <SceneSvg>
          <S6Assembly />
        </SceneSvg>
      </Sequence>
      <Sequence from={SCENES.s7Test.from} durationInFrames={SCENES.s7Test.duration} name="S7 test">
        <SceneSvg>
          <S7Test />
        </SceneSvg>
      </Sequence>
      <Sequence from={SCENES.s8Pascal.from} durationInFrames={SCENES.s8Pascal.duration} name="S8 Pascal">
        <SceneSvg>
          <S8Pascal />
        </SceneSvg>
      </Sequence>
      <Sequence from={SCENES.s9Hero.from} durationInFrames={SCENES.s9Hero.duration} name="S9 hero">
        <SceneSvg>
          <S9Hero />
        </SceneSvg>
      </Sequence>
      <Captions />
    </AbsoluteFill>
  );
};
