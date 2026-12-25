import {
  STUDIO_DEFAULT_FPS,
  STUDIO_STAGE_HEIGHT,
  STUDIO_STAGE_WIDTH,
} from "./types";
import type { StudioProduction, StudioTimelineEntry } from "./types";

export type StudioTimeline = {
  readonly fps: number;
  readonly width: number;
  readonly height: number;
  readonly durationInFrames: number;
  readonly entries: readonly StudioTimelineEntry[];
};

const positiveInteger = (value: number | undefined, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.max(1, Math.round(value))
    : fallback;

export const buildStudioTimeline = (production: StudioProduction): StudioTimeline => {
  if (production.shots.length === 0) {
    throw new Error(`Production "${production.id}" must contain at least one shot.`);
  }
  const fps = positiveInteger(production.fps, STUDIO_DEFAULT_FPS);
  let cursor = 0;
  const entries = production.shots.map((shot, shotIndex) => {
    const durationInFrames = positiveInteger(shot.durationInFrames, fps);
    const entry: StudioTimelineEntry = {
      shot,
      shotIndex,
      shotCount: production.shots.length,
      startFrame: cursor,
      endFrame: cursor + durationInFrames - 1,
      durationInFrames,
    };
    cursor += durationInFrames;
    return entry;
  });
  return {
    fps,
    width: positiveInteger(production.width, STUDIO_STAGE_WIDTH),
    height: positiveInteger(production.height, STUDIO_STAGE_HEIGHT),
    durationInFrames: cursor,
    entries,
  };
};

export type LocatedTimelineFrame = {
  readonly entry: StudioTimelineEntry;
  readonly localFrame: number;
};

export const locateTimelineFrame = (
  timeline: StudioTimeline,
  frame: number,
): LocatedTimelineFrame => {
  const bounded = Math.max(
    0,
    Math.min(timeline.durationInFrames - 1, Math.floor(frame)),
  );
  const entry =
    timeline.entries.find(
      (candidate) => bounded >= candidate.startFrame && bounded <= candidate.endFrame,
    ) ?? timeline.entries[timeline.entries.length - 1];
  return { entry, localFrame: bounded - entry.startFrame };
};
