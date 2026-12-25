import { StudioRegistry } from "./registry";
import type { ShotTemplateDefinition } from "./templateTypes";

export class ShotTemplateRegistry extends StudioRegistry<ShotTemplateDefinition> {
  constructor() {
    super("shot template");
  }
}
