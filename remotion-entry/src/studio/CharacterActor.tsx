import type { FC } from "react";
import { clamp, hashString } from "./math";
import { resolveCharacterConfig } from "./characterPresets";
import { StickCharacter } from "./StickCharacter";
import type {
  CharacterPlacement,
  StudioProduction,
  StudioShot,
} from "./types";
import type { StudioRuntime } from "./runtime";

export type CharacterActorProps = {
  readonly runtime: StudioRuntime;
  readonly production: StudioProduction;
  readonly placement: CharacterPlacement;
  readonly frame: number;
  readonly fps: number;
  readonly shotDurationInFrames: number;
  readonly highlight?: boolean;
  readonly dim?: boolean;
  readonly seed?: number;
};

export const CharacterActor: FC<CharacterActorProps> = ({
  runtime,
  production,
  placement,
  frame,
  fps,
  shotDurationInFrames,
  highlight = false,
  dim = false,
  seed = 0,
}) => {
  const casting = production.characters[placement.characterId];
  if (casting === undefined) {
    throw new Error(
      `Unknown character '${placement.characterId}' in production '${production.id}'`,
    );
  }
  const config = resolveCharacterConfig(casting, runtime.characters);
  const motionId = placement.motion ?? config.defaultMotion ?? "idle";
  const motion = runtime.motions.require(motionId);
  const poseId = placement.pose ?? motion.defaultPose ?? config.defaultPose ?? "idle";
  const pose = runtime.poses.require(poseId);
  const expressionId =
    placement.expression ?? motion.defaultExpression ?? config.defaultExpression ?? "neutral";
  const motionStart = Math.max(0, placement.motionStartFrame ?? 0);
  const availableDuration = Math.max(1, shotDurationInFrames - motionStart);
  const motionDuration = Math.max(1, placement.motionDurationInFrames ?? availableDuration);
  const localMotionFrame = clamp(frame - motionStart, 0, Math.max(0, motionDuration - 1));
  const progress = motionDuration <= 1 ? 1 : localMotionFrame / (motionDuration - 1);
  const cycleSeconds = motion.cycleSeconds ?? 0.8;
  const cycles = motion.loop
    ? Math.max(1, motionDuration / Math.max(1, fps * cycleSeconds))
    : 1;
  const phase = motion.loop ? progress * cycles : progress;
  const poseResult = motion.apply(pose.create(), {
    phase,
    progress,
    frame: localMotionFrame,
    fps,
    durationInFrames: motionDuration,
    seed,
  });
  const tool =
    placement.tool ??
    (motionId === "dig" || poseId === "dig" ? "shovel" : "none");
  const scale = (placement.scale ?? 1) * (config.scale ?? 1);
  const groundY = placement.y ?? 1500;
  const opacity = (placement.opacity ?? 1) * (dim ? 0.38 : 1);
  const stageX = placement.x + poseResult.offsetX * scale;
  const stageY = groundY + poseResult.offsetY * scale;
  const shadowScale =
    poseResult.offsetY < 0 ? Math.max(0.55, 1 + poseResult.offsetY / 600) : 1;
  const facingLeft = placement.facing === "left";
  return (
    <g>
      {highlight ? (
        <ellipse
          cx={placement.x}
          cy={groundY + 12}
          rx={74 * scale}
          ry={20 * scale}
          fill={config.palette.accent}
          opacity={0.24}
        />
      ) : null}
      <ellipse
        cx={placement.x}
        cy={groundY + 11}
        rx={58 * scale * shadowScale}
        ry={10 * scale}
        fill="#000000"
        opacity={0.32 * opacity}
      />
      <g opacity={opacity}>
        <g transform={`translate(${stageX} ${stageY}) scale(${scale}) translate(-110 -296)`}>
          <g transform={`rotate(${poseResult.rotation} 110 190)`}>
            <g transform={facingLeft ? "translate(220 0) scale(-1 1)" : undefined}>
              <StickCharacter
                config={config}
                skeleton={poseResult.skeleton}
                expression={expressionId}
                expressions={runtime.expressions}
                tool={tool}
              />
            </g>
          </g>
        </g>
      </g>
    </g>
  );
};

export type CastLayerProps = {
  readonly runtime: StudioRuntime;
  readonly production: StudioProduction;
  readonly shot: StudioShot;
  readonly frame: number;
  readonly fps: number;
  readonly durationInFrames: number;
  readonly highlightCharacterId?: string;
  readonly dimOthers?: boolean;
};

export const CastLayer: FC<CastLayerProps> = ({
  runtime,
  production,
  shot,
  frame,
  fps,
  durationInFrames,
  highlightCharacterId,
  dimOthers = false,
}) => {
  const placements = shot.characters ?? [];
  const focusId = highlightCharacterId ?? shot.focusCharacterId;
  return (
    <>
      {placements.map((placement, index) => {
        const isHighlight = focusId === placement.characterId;
        const isDim = dimOthers && focusId !== undefined && !isHighlight;
        const seed = (hashString(`${shot.id}:${placement.characterId}:${index}`) % 1000) / 1000;
        return (
          <CharacterActor
            key={`${placement.characterId}-${index}`}
            runtime={runtime}
            production={production}
            placement={placement}
            frame={frame}
            fps={fps}
            shotDurationInFrames={durationInFrames}
            highlight={isHighlight}
            dim={isDim}
            seed={seed}
          />
        );
      })}
    </>
  );
};
