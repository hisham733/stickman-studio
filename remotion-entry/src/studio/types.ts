export const STUDIO_STAGE_WIDTH = 1080;
export const STUDIO_STAGE_HEIGHT = 1920;
export const STUDIO_DEFAULT_FPS = 30;
export const STUDIO_DEFAULT_GROUND_Y = 1500;

export type Vec2 = {
  readonly x: number;
  readonly y: number;
};

export type CharacterAccessoryId =
  | "none"
  | "scarf"
  | "cap"
  | "helmet"
  | "backpack"
  | "hood";

export type CharacterHeadShape = "round" | "square";

export type CharacterPalette = {
  readonly body: string;
  readonly skin: string;
  readonly accent: string;
  readonly outline: string;
};

export type CharacterConfig = {
  readonly id: string;
  readonly name: string;
  readonly palette: CharacterPalette;
  readonly headShape?: CharacterHeadShape;
  readonly accessory?: CharacterAccessoryId;
  readonly defaultPose?: string;
  readonly defaultExpression?: string;
  readonly defaultMotion?: string;
  readonly scale?: number;
};

export type CharacterCasting = {
  readonly libraryId: string;
  readonly name?: string;
  readonly palette?: Partial<CharacterPalette>;
  readonly headShape?: CharacterHeadShape;
  readonly accessory?: CharacterAccessoryId;
  readonly defaultPose?: string;
  readonly defaultExpression?: string;
  readonly defaultMotion?: string;
  readonly scale?: number;
};

export type CharacterPlacement = {
  readonly characterId: string;
  readonly x: number;
  readonly y?: number;
  readonly scale?: number;
  readonly facing?: "left" | "right";
  readonly pose?: string;
  readonly expression?: string;
  readonly motion?: string;
  readonly motionStartFrame?: number;
  readonly motionDurationInFrames?: number;
  readonly tool?: "shovel" | "none";
  readonly opacity?: number;
};

export type PropPlacement = {
  readonly propId: string;
  readonly x: number;
  readonly y: number;
  readonly scale?: number;
  readonly rotation?: number;
  readonly layer?: "back" | "front";
  readonly opacity?: number;
  readonly label?: string;
};

export type DialogueCue = {
  readonly speakerId: string;
  readonly text: string;
  readonly startFrame?: number;
  readonly endFrame?: number;
};

export type StudioRendererMode = "svg" | "webgl2" | "hybrid";

export type StudioRendererConfig =
  | StudioRendererMode
  | {
      readonly mode: StudioRendererMode;
      readonly graphics_profile?: string;
      readonly output_policy?: string;
    };

export type StudioShot = {
  readonly id: string;
  readonly template: string;
  readonly title?: string;
  readonly subtitle?: string;
  readonly caption?: string;
  readonly durationInFrames: number;
  readonly backdrop?: string;
  readonly characters?: readonly CharacterPlacement[];
  readonly props?: readonly PropPlacement[];
  readonly dialogue?: readonly DialogueCue[];
  readonly focusCharacterId?: string;
  readonly accent?: string;
  readonly renderer?: StudioRendererConfig;
  readonly params?: Readonly<Record<string, string | number | boolean>>;
};

export type StudioProduction = {
  readonly schemaVersion?: string;
  readonly id: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly fps?: number;
  readonly width?: number;
  readonly height?: number;
  readonly backgroundColor?: string;
  readonly renderer?: StudioRendererConfig;
  readonly characters: Readonly<Record<string, CharacterCasting>>;
  readonly shots: readonly StudioShot[];
};

export type StudioProductionProps = {
  readonly production?: StudioProduction;
};

export type StudioTimelineEntry = {
  readonly shot: StudioShot;
  readonly shotIndex: number;
  readonly shotCount: number;
  readonly startFrame: number;
  readonly endFrame: number;
  readonly durationInFrames: number;
};
