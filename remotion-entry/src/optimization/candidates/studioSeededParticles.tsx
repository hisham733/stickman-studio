import { memo, type FC } from "react";
import { cachedGeometry } from "../CachedGeometry";
import { seededValue } from "../../studio/math";

export const ACTION_STREAK_GEOMETRY_VERSION = 1;

export type ActionStreakGeometry = {
  readonly y: number;
  readonly length: number;
  readonly opacity: number;
};

export function getActionStreakGeometry(
  seed: number,
  count: number,
): readonly ActionStreakGeometry[] {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError("Action streak count must be a non-negative integer.");
  }
  return cachedGeometry(
    seed,
    { count, kind: "studio-action-streaks", version: ACTION_STREAK_GEOMETRY_VERSION },
    () => {
      const streaks = Array.from({ length: count }, (_, index) => {
        const y = 620 + seededValue(seed, index) * 760;
        const length = 120 + seededValue(seed, index + 10) * 210;
        const opacity = 0.22 + seededValue(seed, index + 21) * 0.36;
        return Object.freeze({ y, length, opacity });
      });
      return Object.freeze(streaks);
    },
  );
}

export type ActionStreaksCandidateProps = {
  readonly seed: number;
  readonly progress: number;
  readonly color: string;
  readonly count?: number;
  readonly groupOpacity?: number;
};

export const ActionStreaksCandidate: FC<ActionStreaksCandidateProps> = memo(
  ({ seed, progress, color, count = 10, groupOpacity = 0.55 }) => {
    const streaks = getActionStreakGeometry(seed, count);
    return (
      <g opacity={groupOpacity}>
        {streaks.map((streak, index) => {
          const x = -320 + ((progress * 1900 + index * 183) % 1600);
          return (
            <line
              key={`streak-${index}`}
              x1={x}
              y1={streak.y}
              x2={x + streak.length}
              y2={streak.y - 26}
              stroke={color}
              strokeWidth={3 + (index % 3)}
              strokeLinecap="round"
              opacity={streak.opacity}
            />
          );
        })}
      </g>
    );
  },
);
ActionStreaksCandidate.displayName = "ActionStreaksCandidate";
