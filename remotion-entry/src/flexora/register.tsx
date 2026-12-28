import type { FC } from "react";
import { defaultStudioRuntime } from "../studio/runtime";
import type { ShotTemplateDefinition, ShotTemplateProps } from "../studio/templateTypes";
import { FlexoraTemplate } from "./FlexoraTemplate";
import { PROJECT_ID } from "./theme";

let originalInsert: ShotTemplateDefinition | null = null;

export const registerFlexoraTemplate = (): void => {
  if (originalInsert !== null) {
    return;
  }
  const existing = defaultStudioRuntime.templates.require("insert");
  originalInsert = existing;
  const FlexoraInsert: FC<ShotTemplateProps> = (props) => {
    if (props.production.id === PROJECT_ID) {
      return <FlexoraTemplate {...props} />;
    }
    const Original = originalInsert!.component;
    return <Original {...props} />;
  };
  defaultStudioRuntime.templates.replace({
    ...existing,
    component: FlexoraInsert,
  });
};

registerFlexoraTemplate();
