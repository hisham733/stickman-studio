import type { FC } from "react";
import type { ShotTemplateProps } from "../studio/templateTypes";
import { SHOT_STARTS } from "./theme";
import { Shell } from "./shotKit";
import type { ShotProps } from "./shotKit";
import { Shot01, Shot02, Shot03, Shot04, Shot05, Shot06, Shot07, Shot08, Shot09, Shot10, Shot11, Shot12, Shot13 } from "./shotsA";
import { Shot14, Shot15, Shot16, Shot17, Shot18, Shot19, Shot20, Shot21, Shot22, Shot23 } from "./shotsB";
import { Shot24, Shot25, Shot26, Shot27, Shot28 } from "./shotsC";

const SHOTS: ReadonlyArray<FC<ShotProps>> = [
  Shot01, Shot02, Shot03, Shot04, Shot05, Shot06, Shot07, Shot08, Shot09, Shot10,
  Shot11, Shot12, Shot13, Shot14, Shot15, Shot16, Shot17, Shot18, Shot19, Shot20,
  Shot21, Shot22, Shot23, Shot24, Shot25, Shot26, Shot27, Shot28,
];

const resolveShotNumber = (shot: ShotTemplateProps["shot"], shotIndex: number): number => {
  const raw = shot.params?.shot;
  if (typeof raw === "number" && Number.isFinite(raw)) return Math.max(1, Math.min(28, Math.round(raw)));
  if (typeof raw === "string" && raw.trim().length > 0) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) return Math.max(1, Math.min(28, Math.round(parsed)));
  }
  return Math.max(1, Math.min(28, shotIndex + 1));
};

export const ShoeboxTemplate: FC<ShotTemplateProps> = (props) => {
  const { shot, shotIndex, frame, durationInFrames } = props;
  const shotNumber = resolveShotNumber(shot, shotIndex);
  const duration = Math.max(1, durationInFrames || shot.durationInFrames || 1);
  const f = Math.max(0, Math.min(duration - 1, frame));
  const p = duration > 1 ? f / (duration - 1) : 1;
  const g = (SHOT_STARTS[shotNumber - 1] ?? 0) + f;
  const Shot = SHOTS[shotNumber - 1] ?? Shot01;
  return (
    <div style={{ position: "relative", width: "100%", height: "100%", backgroundColor: "#08111F", overflow: "hidden" }}>
      <Shell>
        <Shot f={f} p={p} dur={duration} g={g} />
      </Shell>
    </div>
  );
};
