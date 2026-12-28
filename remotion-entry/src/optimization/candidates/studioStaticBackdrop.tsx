import { memo, type FC } from "react";
import { cachedGeometry } from "../CachedGeometry";
import { StaticLayer } from "../StaticLayer";
import { seededValue } from "../../studio/math";
import type { StudioRuntime } from "../../studio/runtime";
import type { StudioShot } from "../../studio/types";

export const STATIC_STUDIO_BACKDROP_IDS = ["street", "warehouse", "forest", "studio"] as const;
export const STUDIO_STAR_GEOMETRY_VERSION = 1;

export type StudioStarGeometry = {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly opacity: number;
};

export function isStaticStudioBackdrop(backdropId: string): boolean {
  return (STATIC_STUDIO_BACKDROP_IDS as readonly string[]).includes(backdropId);
}

export function getStudioStars(seed: number, count: number): readonly StudioStarGeometry[] {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError("Studio star count must be a non-negative integer.");
  }
  return cachedGeometry(
    seed,
    { count, kind: "studio-stars", version: STUDIO_STAR_GEOMETRY_VERSION },
    () => {
      const stars = Array.from({ length: count }, (_, index) => {
        const x = seededValue(seed, index * 3) * 1080;
        const y = 80 + seededValue(seed, index * 3 + 1) * 760;
        const radius = 1.4 + seededValue(seed, index * 3 + 2) * 2.4;
        const opacity = 0.28 + seededValue(seed, index + 99) * 0.58;
        return Object.freeze({ x, y, radius, opacity });
      });
      return Object.freeze(stars);
    },
  );
}

export const StudioStarsCandidate: FC<{ readonly seed: number; readonly count: number }> = memo(
  ({ seed, count }) => {
    const stars = getStudioStars(seed, count);
    return (
      <StaticLayer>
        <g>
          {stars.map((star, index) => (
            <circle
              key={`star-${index}`}
              cx={star.x}
              cy={star.y}
              r={star.radius}
              fill="#f8eed6"
              opacity={star.opacity}
            />
          ))}
        </g>
      </StaticLayer>
    );
  },
);
StudioStarsCandidate.displayName = "StudioStarsCandidate";

export type StudioStaticBackdropCandidateProps = {
  readonly runtime: StudioRuntime;
  readonly shot: StudioShot;
  readonly accent: string;
  readonly seed: number;
};

export function areStudioStaticBackdropPropsEqual(
  previous: StudioStaticBackdropCandidateProps,
  next: StudioStaticBackdropCandidateProps,
): boolean {
  const sameShot =
    previous.shot === next.shot ||
    (previous.shot.id === next.shot.id && previous.shot.backdrop === next.shot.backdrop);
  return (
    previous.runtime === next.runtime &&
    sameShot &&
    previous.accent === next.accent &&
    previous.seed === next.seed
  );
}

export const StudioStaticBackdropCandidate: FC<StudioStaticBackdropCandidateProps> = memo(
  ({ runtime, shot, accent, seed }) => {
    const definition = runtime.backdrops.require(shot.backdrop ?? "studio");
    if (!isStaticStudioBackdrop(definition.id)) {
      throw new Error(
        `StudioStaticBackdropCandidate only supports static backdrops; "${definition.id}" depends on frame/progress.`,
      );
    }
    const Renderer = definition.render;
    return (
      <StaticLayer>
        <Renderer
          shot={shot}
          frame={0}
          fps={30}
          durationInFrames={1}
          progress={0}
          accent={accent}
          seed={seed}
        />
      </StaticLayer>
    );
  },
  areStudioStaticBackdropPropsEqual,
);
StudioStaticBackdropCandidate.displayName = "StudioStaticBackdropCandidate";
