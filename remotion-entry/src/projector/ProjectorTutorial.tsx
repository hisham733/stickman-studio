import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { loadFont } from "@remotion/google-fonts/Fredoka";
import { Defs } from "./art";
import { CAPTIONS } from "./captions";
import { S1Bottle, S2Lens, S3Syringe, S4Convex, S5Hole, S6Paint, S7Phone, S8Project, S9Final } from "./scenes";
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

export const ProjectorTutorial: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#bfe1ec" }}>
      <Audio src={staticFile("projector/audio/master.mp3")} />
      <Sequence from={SCENES.s1Bottle.from} durationInFrames={SCENES.s1Bottle.duration} name="S1 bottle">
        <SceneSvg>
          <S1Bottle />
        </SceneSvg>
      </Sequence>
      <Sequence from={SCENES.s2Lens.from} durationInFrames={SCENES.s2Lens.duration} name="S2 glue lens">
        <SceneSvg>
          <S2Lens />
        </SceneSvg>
      </Sequence>
      <Sequence from={SCENES.s3Syringe.from} durationInFrames={SCENES.s3Syringe.duration} name="S3 water">
        <SceneSvg>
          <S3Syringe />
        </SceneSvg>
      </Sequence>
      <Sequence from={SCENES.s4Convex.from} durationInFrames={SCENES.s4Convex.duration} name="S4 convex lens">
        <SceneSvg>
          <S4Convex />
        </SceneSvg>
      </Sequence>
      <Sequence from={SCENES.s5Hole.from} durationInFrames={SCENES.s5Hole.duration} name="S5 box hole">
        <SceneSvg>
          <S5Hole />
        </SceneSvg>
      </Sequence>
      <Sequence from={SCENES.s6Paint.from} durationInFrames={SCENES.s6Paint.duration} name="S6 paint black">
        <SceneSvg>
          <S6Paint />
        </SceneSvg>
      </Sequence>
      <Sequence from={SCENES.s7Phone.from} durationInFrames={SCENES.s7Phone.duration} name="S7 phone">
        <SceneSvg>
          <S7Phone />
        </SceneSvg>
      </Sequence>
      <Sequence from={SCENES.s8Project.from} durationInFrames={SCENES.s8Project.duration} name="S8 focus">
        <SceneSvg>
          <S8Project />
        </SceneSvg>
      </Sequence>
      <Sequence from={SCENES.s9Final.from} durationInFrames={SCENES.s9Final.duration} name="S9 final">
        <SceneSvg>
          <S9Final />
        </SceneSvg>
      </Sequence>
      <Captions />
    </AbsoluteFill>
  );
};
