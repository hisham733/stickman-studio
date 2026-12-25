import type { FC } from "react";
import { clamp, stageProgress } from "./math";
import type { StudioRuntime } from "./runtime";
import type { StudioProduction, StudioShot } from "./types";

export type StudioShotRendererProps = {
  readonly runtime: StudioRuntime;
  readonly production: StudioProduction;
  readonly shot: StudioShot;
  readonly shotIndex: number;
  readonly shotCount: number;
  readonly frame: number;
  readonly fps: number;
  readonly durationInFrames: number;
};

export const StudioShotRenderer: FC<StudioShotRendererProps> = ({
  runtime,
  production,
  shot,
  shotIndex,
  shotCount,
  frame,
  fps,
  durationInFrames,
}) => {
  const definition = runtime.templates.require(shot.template);
  const Template = definition.component;
  const localFrame = clamp(Math.floor(frame), 0, Math.max(0, durationInFrames - 1));
  const progress = stageProgress(localFrame, durationInFrames);
  return (
    <Template
      runtime={runtime}
      production={production}
      shot={shot}
      shotIndex={shotIndex}
      shotCount={shotCount}
      frame={localFrame}
      fps={fps}
      durationInFrames={durationInFrames}
      progress={progress}
    />
  );
};
