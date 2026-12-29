import { defaultStudioRuntime, type StudioRuntime } from "../studio/runtime";
import type { ShotTemplateProps } from "../studio/templateTypes";
import { Captions } from "./Captions";
import { gaugeState } from "./state";
import { WindowGauge } from "./WindowGauge";
import { Workbench } from "./Workbench";

function EducationalTabletop({ shot, frame, durationInFrames }: ShotTemplateProps) {
  if (shot.params?.subject !== "window-gauge") {
    throw new Error(`Unsupported educational subject for shot ${shot.id}`);
  }
  const state = gaugeState(String(shot.params.phase), frame, durationInFrames);
  return (
    <Workbench camera={state.camera}>
      <WindowGauge state={state}/>
      {shot.caption && <Captions text={shot.caption} frame={frame} y={state.captionY}/>}
    </Workbench>
  );
}

export function registerEducationalTemplate(runtime: StudioRuntime = defaultStudioRuntime) {
  const id = "educational-tabletop";
  if (runtime.templates.get(id)?.component === EducationalTabletop) return;
  runtime.templates.register({ id, label: "Educational tabletop", component: EducationalTabletop });
}

registerEducationalTemplate();
