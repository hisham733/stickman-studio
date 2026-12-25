import type { PoseDefinition, Skeleton } from "./characterTypes";
import type { PoseRegistry } from "./characterRegistries";

const base = (): Skeleton => ({
  hip: { x: 110, y: 190 },
  shoulder: { x: 110, y: 112 },
  head: { x: 110, y: 66 },
  leftElbow: { x: 88, y: 151 },
  leftHand: { x: 72, y: 187 },
  rightElbow: { x: 132, y: 151 },
  rightHand: { x: 148, y: 187 },
  leftKnee: { x: 94, y: 244 },
  leftFoot: { x: 84, y: 296 },
  rightKnee: { x: 126, y: 244 },
  rightFoot: { x: 136, y: 296 },
});

export const BUILTIN_POSES: readonly PoseDefinition[] = [
  { id: "idle", label: "Idle", create: base },
  {
    id: "stand",
    label: "Stand",
    create: () => {
      const pose = base();
      return {
        ...pose,
        leftElbow: { x: 92, y: 150 },
        leftHand: { x: 86, y: 188 },
        rightElbow: { x: 128, y: 150 },
        rightHand: { x: 134, y: 188 },
      };
    },
  },
  {
    id: "point",
    label: "Point",
    create: () => {
      const pose = base();
      return {
        ...pose,
        rightElbow: { x: 144, y: 132 },
        rightHand: { x: 190, y: 124 },
        leftElbow: { x: 90, y: 153 },
        leftHand: { x: 76, y: 190 },
      };
    },
  },
  {
    id: "guard",
    label: "Guard",
    create: () => {
      const pose = base();
      return {
        ...pose,
        leftElbow: { x: 84, y: 140 },
        leftHand: { x: 120, y: 132 },
        rightElbow: { x: 136, y: 142 },
        rightHand: { x: 100, y: 134 },
        leftKnee: { x: 90, y: 244 },
        rightKnee: { x: 130, y: 244 },
      };
    },
  },
  {
    id: "reach",
    label: "Reach",
    create: () => {
      const pose = base();
      return {
        ...pose,
        leftElbow: { x: 136, y: 136 },
        leftHand: { x: 184, y: 130 },
        rightElbow: { x: 142, y: 122 },
        rightHand: { x: 190, y: 114 },
      };
    },
  },
  {
    id: "crouch",
    label: "Crouch",
    create: () => {
      const pose = base();
      return {
        ...pose,
        hip: { x: 110, y: 208 },
        shoulder: { x: 110, y: 142 },
        head: { x: 110, y: 98 },
        leftElbow: { x: 86, y: 170 },
        leftHand: { x: 80, y: 210 },
        rightElbow: { x: 134, y: 170 },
        rightHand: { x: 140, y: 210 },
        leftKnee: { x: 82, y: 246 },
        leftFoot: { x: 78, y: 296 },
        rightKnee: { x: 138, y: 246 },
        rightFoot: { x: 144, y: 296 },
      };
    },
  },
  {
    id: "dig",
    label: "Dig stance",
    create: () => {
      const pose = base();
      return {
        ...pose,
        hip: { x: 112, y: 208 },
        shoulder: { x: 122, y: 144 },
        head: { x: 128, y: 101 },
        leftElbow: { x: 140, y: 170 },
        leftHand: { x: 160, y: 222 },
        rightElbow: { x: 152, y: 158 },
        rightHand: { x: 176, y: 228 },
        leftKnee: { x: 94, y: 248 },
        leftFoot: { x: 84, y: 296 },
        rightKnee: { x: 142, y: 248 },
        rightFoot: { x: 150, y: 296 },
      };
    },
  },
  {
    id: "look",
    label: "Look",
    create: () => {
      const pose = base();
      return {
        ...pose,
        rightElbow: { x: 146, y: 108 },
        rightHand: { x: 140, y: 78 },
        leftElbow: { x: 90, y: 153 },
        leftHand: { x: 76, y: 190 },
      };
    },
  },
];

export const registerBuiltInPoses = (registry: PoseRegistry): void => {
  for (const pose of BUILTIN_POSES) {
    if (!registry.has(pose.id)) {
      registry.register(pose);
    }
  }
};
