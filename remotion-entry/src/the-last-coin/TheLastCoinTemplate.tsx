import React from "react";
import type { FC } from "react";
import type { ShotTemplateProps } from "../studio/templateTypes";
import { C, clamp, PROJECT_ID, W, H } from "./theme";
import {
  Scene1QuietStreet,
  Scene2LastCoin,
  Scene3InsertCoin,
  Scene4StuckCan,
  Scene5ShakeMachine,
  Scene6GiveUp,
  Scene7CanDrops,
  Scene8StormDrain,
} from "./scenes";

const resolveScene = (shot: ShotTemplateProps["shot"], shotIndex: number): number => {
  const raw = shot.params?.scene;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return clamp(Math.round(raw), 1, 8);
  }
  if (typeof raw === "string" && raw.trim().length > 0) {
    return clamp(Math.round(Number(raw)), 1, 8);
  }
  return clamp(shotIndex + 1, 1, 8);
};

const renderScene = (
  scene: number,
  frame: number,
  durationInFrames: number,
  fps: number,
): React.ReactNode => {
  const props = { frame, duration: durationInFrames, fps };
  switch (scene) {
    case 1:
      return <Scene1QuietStreet {...props} />;
    case 2:
      return <Scene2LastCoin {...props} />;
    case 3:
      return <Scene3InsertCoin {...props} />;
    case 4:
      return <Scene4StuckCan {...props} />;
    case 5:
      return <Scene5ShakeMachine {...props} />;
    case 6:
      return <Scene6GiveUp {...props} />;
    case 7:
      return <Scene7CanDrops {...props} />;
    case 8:
      return <Scene8StormDrain {...props} />;
    default:
      return null;
  }
};

export const TheLastCoinTemplate: FC<ShotTemplateProps> = ({
  production,
  shot,
  shotIndex,
  frame,
  fps,
  durationInFrames,
}) => {
  if (production.id !== PROJECT_ID) {
    return null;
  }
  const scene = resolveScene(shot, shotIndex);
  const fadeIn = clamp(frame / 3);
  const fadeOut = shotIndex >= 7 ? 1 : 1 - clamp((frame - (durationInFrames - 3)) / 3);
  const overlay = 1 - Math.min(fadeIn, fadeOut);
  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        backgroundColor: C.night0,
        overflow: "hidden",
      }}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid slice"
        style={{ display: "block", position: "absolute", inset: 0 }}
      >
        {renderScene(scene, frame, durationInFrames, fps)}
        {overlay > 0.001 ? <rect width={W} height={H} fill={C.night0} opacity={overlay} /> : null}
      </svg>
    </div>
  );
};
