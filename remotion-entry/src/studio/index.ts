import "../educational/register";

export {
  StudioFilm,
  StudioPreview,
  calculateStudioProductionMetadata,
} from "./StudioPreview";
export type { StudioProductionProps } from "./StudioPreview";
export { StudioProgram } from "./StudioProgram";
export { StudioShotRenderer } from "./StudioShotRenderer";
export type { StudioShotRendererProps } from "./StudioShotRenderer";
export { StageBackdrop, BackdropRegistry, BUILTIN_BACKDROPS } from "./backdrops";
export { CastLayer, CharacterActor } from "./CharacterActor";
export { StickCharacter } from "./StickCharacter";
export { PropLayer, PropRegistry, BUILTIN_PROPS } from "./props";
export { ShotTemplateRegistry } from "./templateRegistry";
export type { ShotTemplateDefinition, ShotTemplateProps } from "./templateTypes";
export { BUILTIN_SHOT_TEMPLATES } from "./shotTemplates";
export { createStudioRuntime, defaultStudioRuntime } from "./runtime";
export type { StudioRuntime } from "./runtime";
export { buildStudioTimeline, locateTimelineFrame } from "./timeline";
export { DEMO_PRODUCTION } from "./demoProduction";
export * from "./types";
export * from "./webgl";
