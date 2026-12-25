import { StudioRegistry } from "./registry";
import type { CharacterConfig } from "./types";
import type {
  ExpressionDefinition,
  MotionDefinition,
  PoseDefinition,
} from "./characterTypes";

export class CharacterRegistry extends StudioRegistry<CharacterConfig> {
  constructor() {
    super("character");
  }
}

export class PoseRegistry extends StudioRegistry<PoseDefinition> {
  constructor() {
    super("pose");
  }
}

export class ExpressionRegistry extends StudioRegistry<ExpressionDefinition> {
  constructor() {
    super("expression");
  }
}

export class MotionRegistry extends StudioRegistry<MotionDefinition> {
  constructor() {
    super("motion");
  }
}
