import type { FC } from "react";
import { defaultStudioRuntime } from "../studio/runtime";
import type { ShotTemplateDefinition, ShotTemplateProps } from "../studio/templateTypes";
import { ShoeboxTemplate } from "./ShoeboxTemplate";
import { PROJECT_ID } from "./theme";

let originalInsert: ShotTemplateDefinition | null = null;

export const registerShoeboxTemplate = (): void => {
  if (originalInsert !== null) {
    return;
  }
  const existing = defaultStudioRuntime.templates.require("insert");
  originalInsert = existing;
  const ShoeboxInsert: FC<ShotTemplateProps> = (props) => {
    if (props.production.id === PROJECT_ID) {
      return <ShoeboxTemplate {...props} />;
    }
    const Original = originalInsert!.component;
    return <Original {...props} />;
  };
  defaultStudioRuntime.templates.replace({
    ...existing,
    component: ShoeboxInsert,
  });
};

registerShoeboxTemplate();
