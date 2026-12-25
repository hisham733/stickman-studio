import type { FC } from "react";
import type { Vec2 } from "./types";

export type Skeleton = {
  readonly hip: Vec2;
  readonly shoulder: Vec2;
  readonly head: Vec2;
  readonly leftElbow: Vec2;
  readonly leftHand: Vec2;
  readonly rightElbow: Vec2;
  readonly rightHand: Vec2;
  readonly leftKnee: Vec2;
  readonly leftFoot: Vec2;
  readonly rightKnee: Vec2;
  readonly rightFoot: Vec2;
};

export type MutableSkeleton = {
  -readonly [Key in keyof Skeleton]: Skeleton[Key];
};

export const cloneSkeleton = (skeleton: Skeleton): MutableSkeleton => ({
  hip: { ...skeleton.hip },
  shoulder: { ...skeleton.shoulder },
  head: { ...skeleton.head },
  leftElbow: { ...skeleton.leftElbow },
  leftHand: { ...skeleton.leftHand },
  rightElbow: { ...skeleton.rightElbow },
  rightHand: { ...skeleton.rightHand },
  leftKnee: { ...skeleton.leftKnee },
  leftFoot: { ...skeleton.leftFoot },
  rightKnee: { ...skeleton.rightKnee },
  rightFoot: { ...skeleton.rightFoot },
});

export const midpoint = (start: Vec2, end: Vec2): Vec2 => ({
  x: (start.x + end.x) / 2,
  y: (start.y + end.y) / 2,
});

export const offsetPoint = (point: Vec2, x: number, y: number): Vec2 => ({
  x: point.x + x,
  y: point.y + y,
});

export type PoseDefinition = {
  readonly id: string;
  readonly label: string;
  readonly create: () => Skeleton;
};

export type ExpressionRenderProps = {
  readonly lineColor: string;
  readonly accent: string;
};

export type ExpressionDefinition = {
  readonly id: string;
  readonly label: string;
  readonly render: FC<ExpressionRenderProps>;
};

export type MotionCategory = "idle" | "locomotion" | "action" | "reaction";

export type MotionFrameContext = {
  readonly phase: number;
  readonly progress: number;
  readonly frame: number;
  readonly fps: number;
  readonly durationInFrames: number;
  readonly seed: number;
};

export type MotionResult = {
  readonly skeleton: Skeleton;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly rotation: number;
};

export type MotionDefinition = {
  readonly id: string;
  readonly label: string;
  readonly category: MotionCategory;
  readonly loop: boolean;
  readonly cycleSeconds?: number;
  readonly defaultPose?: string;
  readonly defaultExpression?: string;
  readonly apply: (skeleton: Skeleton, context: MotionFrameContext) => MotionResult;
};
