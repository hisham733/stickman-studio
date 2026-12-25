import React from "react";
import {
  AbsoluteFill,
  Audio,
  Sequence,
  staticFile,
  useVideoConfig,
} from "remotion";
import type { CalculateMetadataFunction } from "remotion";
import { assetSrc } from "../../../ai_project/animation/remotion-ai-video/src/pro/tiktokStickmanHorror/assets";
import { FPS } from "../../../ai_project/animation/remotion-ai-video/src/pro/tiktokStickmanHorror/constants";
import { SceneView } from "../../../ai_project/animation/remotion-ai-video/src/pro/tiktokStickmanHorror/SceneView";
import type {
  HorrorScene,
  SfxCue,
  SfxName,
} from "../../../ai_project/animation/remotion-ai-video/src/pro/tiktokStickmanHorror/types";

export type StudioSceneProps = {
  readonly scene: HorrorScene;
  readonly sceneIndex?: number;
  readonly sceneTotal?: number;
  readonly seed?: number;
};

const BUILT_IN_SFX: Record<SfxName, string> = {
  heartbeat: "tiktok-horror/heartbeat.mp3",
  riser: "tiktok-horror/riser.mp3",
  whoosh: "tiktok-horror/whoosh.mp3",
};

const SceneSfx: React.FC<{ readonly cues: readonly SfxCue[] }> = ({ cues }) => {
  return (
    <>
      {cues.map((cue, index) => {
        const source = cue.src?.trim()
          ? assetSrc(cue.src.trim())
          : cue.name
            ? staticFile(BUILT_IN_SFX[cue.name])
            : null;
        if (!source) {
          return null;
        }
        const atSeconds = cue.atSeconds ?? cue.at ?? 0;
        const from = Math.max(0, Math.round(atSeconds * FPS));
        const durationInFrames =
          typeof cue.durationInSeconds === "number" &&
          Number.isFinite(cue.durationInSeconds) &&
          cue.durationInSeconds > 0
            ? Math.max(1, Math.round(cue.durationInSeconds * FPS))
            : undefined;
        const baseVolume = cue.name
          ? cue.name === "heartbeat"
            ? 0.72
            : cue.name === "riser"
              ? 0.62
              : 0.5
          : 0.5;
        const volume = Math.min(1, Math.max(0, cue.volume ?? baseVolume));
        return (
          <Sequence
            key={`studio-sfx-${index}`}
            from={from}
            durationInFrames={durationInFrames}
            premountFor={24}
            name={`studio-sfx-${cue.name ?? "custom"}-${from}`}
          >
            <Audio src={source} volume={volume} loop={cue.loop} />
          </Sequence>
        );
      })}
    </>
  );
};

export const DEFAULT_STUDIO_SCENE: HorrorScene = {
  durationInSeconds: 4,
  narrationOrCaption: "Scene-only Remotion entry",
  stickmanAction: "idle",
  moodEffect: "fog",
  cameraMotion: "slowZoomIn",
  cameraPreset: "pushIn",
  setting: "road",
  threat: "none",
};

export const StudioScene: React.FC<StudioSceneProps> = ({
  scene,
  sceneIndex = 0,
  sceneTotal = 1,
  seed = 13,
}) => {
  const { durationInFrames } = useVideoConfig();
  const voiceoverSrc = scene.voiceoverSrc?.trim();
  return (
    <AbsoluteFill>
      <SceneView
        scene={scene}
        index={sceneIndex}
        total={sceneTotal}
        durationInFrames={durationInFrames}
        seed={seed}
      />
      {voiceoverSrc ? (
        <Audio
          src={assetSrc(voiceoverSrc)}
          volume={scene.voiceoverVolume ?? 1}
        />
      ) : null}
      <SceneSfx cues={scene.sfx ?? []} />
    </AbsoluteFill>
  );
};

export const calculateStudioSceneMetadata: CalculateMetadataFunction<
  StudioSceneProps
> = ({ props }) => {
  const scene = props.scene ?? DEFAULT_STUDIO_SCENE;
  const fps = 30;
  const durationInFrames =
    typeof scene.durationInFrames === "number" &&
    Number.isFinite(scene.durationInFrames) &&
    scene.durationInFrames > 0
      ? Math.max(1, Math.round(scene.durationInFrames))
      : Math.max(1, Math.round((scene.durationInSeconds ?? 4) * fps));
  return {
    durationInFrames,
    fps,
    width: 1080,
    height: 1920,
  };
};
