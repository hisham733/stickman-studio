import type { FC } from "react";
import type { StudioProduction, StudioShot } from "./types";
import type { StudioRuntime } from "./runtime";
import type { RendererMode } from "./webgl/rendererMode";

export type ShotTemplateProps = {
  readonly runtime: StudioRuntime;
  readonly production: StudioProduction;
  readonly shot: StudioShot;
  readonly shotIndex: number;
  readonly shotCount: number;
  readonly frame: number;
  readonly fps: number;
  readonly durationInFrames: number;
  readonly progress: number;
};

export type ShotTemplateDefinition = {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  readonly rendererModes?: readonly RendererMode[];
  readonly component: FC<ShotTemplateProps>;
};
