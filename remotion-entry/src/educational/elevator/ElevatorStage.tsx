import {AbsoluteFill} from "remotion";
import {Cartoon} from "../../studio/cartoon/Cartoon";
import {ElevatorCard} from "./ElevatorCard";
import {elevatorModel} from "./elevatorModel";
import {elevatorPose} from "./elevatorState";
import {RIG, SHOT_DURATIONS, SHOT_STARTS, TOTAL_FRAMES} from "./elevatorRig";

type Props = {
  frame: number;
  start: unknown;
  duration: unknown;
  label: unknown;
  heading: unknown;
  first: unknown;
  second: unknown;
  language?: unknown;
};

// Validates that the five contiguous shots rebuild the shared 450-frame clock.
export function assertElevatorTimeline(start: unknown, duration: unknown): {start: number; duration: number} {
  if (
    typeof start !== "number" || !Number.isInteger(start) || start < 0 ||
    typeof duration !== "number" || !Number.isInteger(duration) ||
    start + duration > TOTAL_FRAMES
  ) {
    throw new Error("Invalid elevator shot position");
  }
  const index = SHOT_STARTS.indexOf(start as (typeof SHOT_STARTS)[number]);
  if (index >= 0 && duration !== SHOT_DURATIONS[index]) {
    throw new Error(`Elevator shot ${index + 1} must be ${SHOT_DURATIONS[index]} frames`);
  }
  return {start, duration};
}

export function ElevatorStage({frame, start, duration, label, heading, first, second, language}: Props) {
  const position = assertElevatorTimeline(start, duration);
  if (frame < 0 || frame >= position.duration) {
    throw new Error("Elevator frame outside shot duration");
  }
  if (
    typeof heading !== "string" || typeof label !== "string" ||
    typeof first !== "string" || typeof second !== "string"
  ) {
    throw new Error("Missing elevator caption");
  }
  const absoluteFrame = position.start + frame;
  const pose = elevatorPose(absoluteFrame);
  return (
    <AbsoluteFill style={{backgroundColor: "#0a1528"}}>
      <Cartoon width={1080} height={1920} model={elevatorModel} pose={pose}/>
      <ElevatorCard
        frame={frame}
        duration={position.duration}
        label={label}
        heading={heading}
        first={first}
        second={second}
        language={typeof language === "string" ? language : "ar"}
      />
    </AbsoluteFill>
  );
}

export const ELEVATOR_RIG = RIG;
