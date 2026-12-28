import React from "react";
import type { FC } from "react";
import type { ShotTemplateProps } from "../studio/templateTypes";
import { CAPTIONS } from "./captions";
import { SceneContext } from "./context";
import { Scene1, Scene2, Scene3 } from "./scenes1";
import { Scene4, Scene5, Scene6 } from "./scenes2";
import { Scene7, Scene8, Scene9, Scene10 } from "./scenes3";
import { C, FONT, H, W, clamp, ramp } from "./theme";

const SCENE_START: Readonly<Record<number, number>> = {
  1: 0,
  2: 360,
  3: 660,
  4: 1020,
  5: 1920,
  6: 2340,
  7: 2670,
  8: 3120,
  9: 3510,
  10: 3840,
};

const renderScene = (scene: number): React.ReactNode => {
  switch (scene) {
    case 1:
      return <Scene1 />;
    case 2:
      return <Scene2 />;
    case 3:
      return <Scene3 />;
    case 4:
      return <Scene4 />;
    case 5:
      return <Scene5 />;
    case 6:
      return <Scene6 />;
    case 7:
      return <Scene7 />;
    case 8:
      return <Scene8 />;
    case 9:
      return <Scene9 />;
    default:
      return <Scene10 />;
  }
};

const resolveScene = (shot: ShotTemplateProps["shot"], shotIndex: number): number => {
  const raw = shot.params?.scene;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return clamp(Math.round(raw), 1, 10);
  }
  if (typeof raw === "string" && raw.trim().length > 0) {
    return clamp(Math.round(Number(raw)), 1, 10);
  }
  return clamp(shotIndex + 1, 1, 10);
};

export const FlexoraTemplate: FC<ShotTemplateProps> = (props) => {
  const { runtime, production, shot, shotIndex, frame, fps, durationInFrames } = props;
  const scene = resolveScene(shot, shotIndex);
  const sceneStartFrame = SCENE_START[scene] ?? 0;
  const globalTime = (sceneStartFrame + frame) / fps;
  const active = CAPTIONS.find(
    (cue) => cue.scene === scene && globalTime >= cue.start - 0.02 && globalTime <= cue.end + 0.02,
  );
  const fadeIn = ramp(frame, 0, 6);
  const fadeOut = scene === 10 ? 1 : 1 - ramp(frame, durationInFrames - 6, durationInFrames);
  const overlay = 1 - Math.min(fadeIn, fadeOut);

  return (
    <SceneContext.Provider
      value={{ runtime, production, shotId: shot.id, frame, fps, durationInFrames }}
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          backgroundColor: "#040C19",
          overflow: "hidden",
        }}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          height="100%"
          style={{ display: "block", position: "absolute", inset: 0 }}
          preserveAspectRatio="xMidYMid meet"
        >
          {renderScene(scene)}
          {overlay > 0.001 ? <rect width={W} height={H} fill="#040C19" opacity={overlay} /> : null}
        </svg>
        {active !== undefined ? (
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 24,
              display: "flex",
              justifyContent: "center",
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                maxWidth: 1560,
                padding: "10px 28px",
                borderRadius: 18,
                backgroundColor: "rgba(4,13,27,0.84)",
                border: "1.5px solid rgba(25,211,197,0.45)",
                color: C.white,
                fontFamily: `${FONT}, sans-serif`,
                fontSize: 34,
                fontWeight: 700,
                lineHeight: 1.25,
                letterSpacing: 0.2,
                textAlign: "center",
                textShadow: "0 2px 8px rgba(0,0,0,0.6)",
              }}
            >
              {active.text}
            </div>
          </div>
        ) : null}
      </div>
    </SceneContext.Provider>
  );
};
