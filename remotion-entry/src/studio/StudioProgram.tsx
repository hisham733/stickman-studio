import { useMemo, type FC } from "react";
import { useCurrentFrame } from "remotion";
import { defaultStudioRuntime } from "./runtime";
import type { StudioRuntime } from "./runtime";
import { StudioShotRenderer } from "./StudioShotRenderer";
import { buildStudioTimeline, locateTimelineFrame } from "./timeline";
import type { StudioProduction } from "./types";

export type StudioProgramProps = {
  readonly production: StudioProduction;
  readonly runtime?: StudioRuntime;
};

export const StudioProgram: FC<StudioProgramProps> = ({
  production,
  runtime = defaultStudioRuntime,
}) => {
  const frame = useCurrentFrame();
  const timeline = useMemo(() => buildStudioTimeline(production), [production]);
  const active = useMemo(() => locateTimelineFrame(timeline, frame), [timeline, frame]);
  return (
    <StudioShotRenderer
      runtime={runtime}
      production={production}
      shot={active.entry.shot}
      shotIndex={active.entry.shotIndex}
      shotCount={active.entry.shotCount}
      frame={active.localFrame}
      fps={timeline.fps}
      durationInFrames={active.entry.durationInFrames}
    />
  );
};
