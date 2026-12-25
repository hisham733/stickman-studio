import type { FC } from "react";
import type { CalculateMetadataFunction } from "remotion";
import { DEMO_PRODUCTION } from "./demoProduction";
import { StudioProgram } from "./StudioProgram";
import { buildStudioTimeline } from "./timeline";
import type { StudioProductionProps } from "./types";

export type { StudioProductionProps };

const StudioProductionComposition: FC<StudioProductionProps> = ({
  production = DEMO_PRODUCTION,
}) => <StudioProgram production={production} />;

export const StudioPreview: FC<StudioProductionProps> = StudioProductionComposition;

export const StudioFilm: FC<StudioProductionProps> = StudioProductionComposition;

export const calculateStudioProductionMetadata: CalculateMetadataFunction<
  StudioProductionProps
> = ({ props }) => {
  const timeline = buildStudioTimeline(props.production ?? DEMO_PRODUCTION);
  return {
    durationInFrames: timeline.durationInFrames,
    fps: timeline.fps,
    width: timeline.width,
    height: timeline.height,
  };
};
