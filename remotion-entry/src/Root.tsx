import React from "react";
import { Composition } from "remotion";
import {
  DEFAULT_STUDIO_SCENE,
  StudioScene,
  calculateStudioSceneMetadata,
} from "./StudioScene";
import { CooperDocumentary } from "./cooper-doc/CooperDocumentary";
import { FPS, HEIGHT, TOTAL_FRAMES, WIDTH } from "./cooper-doc/timeline";
import { TheLastSignal } from "./last-signal/TheLastSignal";
import { FPS as LS_FPS, HEIGHT as LS_HEIGHT, TOTAL_FRAMES as LS_TOTAL_FRAMES, WIDTH as LS_WIDTH } from "./last-signal/timeline";
import { TheLastSignalSubQ } from "./last-signal-subq/TheLastSignalSubQ";
import { TIMELINE as SUBQ_TIMELINE } from "./last-signal-subq/timeline-data";
import { TheLastInch } from "./last-inch/TheLastInch";
import { TOTAL_FRAMES as LI_TOTAL_FRAMES, FPS as LI_FPS } from "./last-inch/theme";
import {
  DEMO_PRODUCTION,
  STUDIO_DEFAULT_FPS,
  STUDIO_STAGE_HEIGHT,
  STUDIO_STAGE_WIDTH,
  StudioFilm,
  StudioPreview,
  calculateStudioProductionMetadata,
} from "./studio";

export const RemotionRoot: React.FC = () => {
  return (
    <>
    <Composition
      id="StickmanStudioScene"
      component={StudioScene}
      durationInFrames={120}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{
        scene: DEFAULT_STUDIO_SCENE,
        sceneIndex: 0,
        sceneTotal: 1,
        seed: 13,
      }}
      calculateMetadata={calculateStudioSceneMetadata}
    />

    <Composition
      id="DbCooperDocumentary"
      component={CooperDocumentary}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={WIDTH}
      height={HEIGHT}
    />

    <Composition
      id="TheLastSignalPart1"
      component={TheLastSignal}
      durationInFrames={LS_TOTAL_FRAMES}
      fps={LS_FPS}
      width={LS_WIDTH}
      height={LS_HEIGHT}
    />

    <Composition
      id="TheLastInch"
      component={TheLastInch}
      durationInFrames={LI_TOTAL_FRAMES}
      fps={LI_FPS}
      width={1080}
      height={1920}
    />

    <Composition
      id="TheLastSignalPart1SubQ"
      component={TheLastSignalSubQ}
      durationInFrames={SUBQ_TIMELINE.totalFrames}
      fps={SUBQ_TIMELINE.fps}
      width={SUBQ_TIMELINE.width}
      height={SUBQ_TIMELINE.height}
    />

    <Composition
      id="StudioPreview"
      component={StudioPreview}
      durationInFrames={1800}
      fps={STUDIO_DEFAULT_FPS}
      width={STUDIO_STAGE_WIDTH}
      height={STUDIO_STAGE_HEIGHT}
      defaultProps={{ production: DEMO_PRODUCTION }}
      calculateMetadata={calculateStudioProductionMetadata}
    />

    <Composition
      id="StudioFilm"
      component={StudioFilm}
      durationInFrames={1800}
      fps={STUDIO_DEFAULT_FPS}
      width={STUDIO_STAGE_WIDTH}
      height={STUDIO_STAGE_HEIGHT}
      defaultProps={{ production: DEMO_PRODUCTION }}
      calculateMetadata={calculateStudioProductionMetadata}
    />
    </>
  );
};
