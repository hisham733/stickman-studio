import { defaultStudioRuntime, type StudioRuntime } from "../studio/runtime";
import type { ShotTemplateProps } from "../studio/templateTypes";
import { Captions } from "./Captions";
import { EngineGpuStage } from "./EngineGPU";
import { engineState } from "./engineMechanics";
import { gearState } from "./gears";
import { GearsFilm } from "./GearsFilm";
import { MechanicalWatch } from "./MechanicalWatch";
import { TurbofanGpuStage } from "./TurbofanGPU";
import { TurbofanStage } from "../studio/cinema/TurbofanStage";
import { ElevatorStage } from "./elevator/ElevatorStage";
import { turbofanState } from "./turbofanMechanics";
import { watchState } from "./watchMechanics";
import { WatchGpuStage } from "./WatchGPU";
import { resolveRendererMode } from "../studio/webgl/rendererMode";
import type { RendererMode } from "../studio/webgl/rendererMode";
import { gaugeState } from "./state";
import { WindowGauge } from "./WindowGauge";
import { Workbench } from "./Workbench";

function EducationalTabletop({ production, shot, shotIndex, frame, durationInFrames }: ShotTemplateProps) {
  const renderer = resolveRendererMode({ production, shot });
  const mode: RendererMode = renderer.mode;
  if (shot.params?.subject === "mechanical-watch") {
    const state = watchState(String(shot.params.phase) as Parameters<typeof watchState>[0],
      frame, durationInFrames);
    if (mode === "svg") {
      return <MechanicalWatch state={state} caption={shot.caption}/>;
    }
    return (
      <WatchGpuStage
        state={state}
        caption={shot.caption}
        frame={frame}
        showOverlay={mode === "hybrid"}
      />
    );
  }
  if (shot.params?.subject === "four-stroke-engine") {
    if (mode === "svg") {
      throw new Error(
        `Shot ${shot.id} subject 'four-stroke-engine' requires the WebGL2 or Hybrid renderer; ` +
        "SVG is not available for this GPU-native subject.",
      );
    }
    const state = engineState(String(shot.params.phase) as Parameters<typeof engineState>[0],
      frame, durationInFrames);
    return (
      <EngineGpuStage
        state={state}
        caption={shot.caption}
        frame={frame}
        showOverlay={mode === "hybrid"}
      />
    );
  }
  if (shot.params?.subject === "turbofan-engine") {
    if (mode === "svg") {
      throw new Error(
        `Shot ${shot.id} subject 'turbofan-engine' requires the WebGL2 or Hybrid renderer; ` +
        "SVG is not available for this GPU-native subject.",
      );
    }
    if (shot.params.variant === "cinematic-3d") {
      const { start, heading, first, second, label } = shot.params;
      if (mode !== "hybrid" || durationInFrames !== 225 || production.fps !== 30 ||
          production.shots.length !== 16 || start !== shotIndex * 225 ||
          production.width !== 1080 || production.height !== 1920) {
        throw new Error("Cinematic turbofan requires hybrid, 225-frame shots at 1080x1920 / 30 fps");
      }
      return <TurbofanStage {...{frame, start, heading, first, second, label}} />;
    }
    const state = turbofanState(String(shot.params.phase) as Parameters<typeof turbofanState>[0],
      frame, durationInFrames);
    return (
      <TurbofanGpuStage
        state={state}
        caption={shot.caption}
        frame={frame}
        showOverlay={mode === "hybrid"}
      />
    );
  }
  if (shot.params?.subject === "elevator") {
    if (mode !== "hybrid") {
      throw new Error(
        `Shot ${shot.id} subject 'elevator' requires the Hybrid renderer; SVG/WebGL2-only is not available.`,
      );
    }
    if (shot.params.variant !== "cartoon-3d") {
      throw new Error(`Shot ${shot.id} subject 'elevator' requires variant 'cartoon-3d'`);
    }
    return (
      <ElevatorStage
        frame={frame}
        start={shot.params.start}
        duration={durationInFrames}
        label={shot.params.label}
        heading={shot.params.heading}
        first={shot.params.first}
        second={shot.params.second}
        language={shot.params.language}
      />
    );
  }
  if (mode !== "svg") {
    throw new Error(
      `Shot ${shot.id} requested renderer '${mode}' but subject '${String(shot.params?.subject ?? "unknown")}' only supports svg; ` +
      "use renderer 'svg' or register a GPU scene for this subject.",
    );
  }
  if (shot.params?.subject === "window-gauge") {
    const state = gaugeState(String(shot.params.phase), frame, durationInFrames);
    return (
      <Workbench camera={state.camera}>
        <WindowGauge state={state}/>
        {shot.caption && <Captions text={shot.caption} frame={frame} y={state.captionY}/>}
      </Workbench>
    );
  }
  if (shot.params?.subject === "gears") {
    const state = gearState(String(shot.params.phase), frame, durationInFrames);
    return (
      <Workbench camera={state.camera}>
        <GearsFilm state={state}/>
        {shot.caption && <Captions text={shot.caption} frame={frame} y={state.captionY}/>}
      </Workbench>
    );
  }
  throw new Error(`Unsupported educational subject for shot ${shot.id}`);
}

export function registerEducationalTemplate(runtime: StudioRuntime = defaultStudioRuntime) {
  const id = "educational-tabletop";
  if (runtime.templates.get(id)?.component === EducationalTabletop) return;
  runtime.templates.register({
    id,
    label: "Educational tabletop",
    rendererModes: ["svg", "webgl2", "hybrid"],
    component: EducationalTabletop,
  });
}

registerEducationalTemplate();
