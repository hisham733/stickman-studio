import { clamp, easeInQuad, easeOutCubic, smoothPulse } from "./math";
import { cloneSkeleton } from "./characterTypes";
import type { MotionDefinition, MotionResult, Skeleton } from "./characterTypes";
import type { MotionRegistry } from "./characterRegistries";

const withOffset = (
  skeleton: Skeleton,
  offsetX = 0,
  offsetY = 0,
  rotation = 0,
): MotionResult => ({ skeleton, offsetX, offsetY, rotation });

const walk: MotionDefinition = {
  id: "walk",
  label: "Walk cycle",
  category: "locomotion",
  loop: true,
  cycleSeconds: 0.8,
  defaultPose: "stand",
  apply: (skeleton, context) => {
    const next = cloneSkeleton(skeleton);
    const angle = context.phase * Math.PI * 2;
    const stride = Math.sin(angle);
    const leftLift = Math.max(0, Math.cos(angle));
    const rightLift = Math.max(0, -Math.cos(angle));
    next.leftFoot = { x: 110 - 18 + stride * 38, y: 296 - leftLift * 15 };
    next.rightFoot = { x: 110 + 18 - stride * 38, y: 296 - rightLift * 15 };
    next.leftKnee = {
      x: (next.hip.x + next.leftFoot.x) / 2 + 6,
      y: (next.hip.y + next.leftFoot.y) / 2 - leftLift * 4,
    };
    next.rightKnee = {
      x: (next.hip.x + next.rightFoot.x) / 2 + 6,
      y: (next.hip.y + next.rightFoot.y) / 2 - rightLift * 4,
    };
    next.leftHand = { x: 110 - 32 - stride * 28, y: 187 - leftLift * 5 };
    next.rightHand = { x: 110 + 32 + stride * 28, y: 187 - rightLift * 5 };
    next.leftElbow = {
      x: (next.shoulder.x + next.leftHand.x) / 2 - 5,
      y: (next.shoulder.y + next.leftHand.y) / 2 + 5,
    };
    next.rightElbow = {
      x: (next.shoulder.x + next.rightHand.x) / 2 + 5,
      y: (next.shoulder.y + next.rightHand.y) / 2 + 5,
    };
    return withOffset(next, 0, -Math.abs(Math.cos(angle)) * 5);
  },
};

const run: MotionDefinition = {
  id: "run",
  label: "Run cycle",
  category: "locomotion",
  loop: true,
  cycleSeconds: 0.5,
  defaultPose: "stand",
  apply: (skeleton, context) => {
    const next = cloneSkeleton(skeleton);
    const angle = context.phase * Math.PI * 2;
    const stride = Math.sin(angle);
    const leftLift = Math.max(0, Math.cos(angle));
    const rightLift = Math.max(0, -Math.cos(angle));
    next.hip = { x: 110, y: 187 };
    next.shoulder = { x: 118, y: 111 };
    next.head = { x: 130, y: 66 };
    next.leftFoot = { x: 110 - 8 + stride * 52, y: 296 - leftLift * 34 };
    next.rightFoot = { x: 110 + 8 - stride * 52, y: 296 - rightLift * 34 };
    next.leftKnee = {
      x: (next.hip.x + next.leftFoot.x) / 2 + 10,
      y: (next.hip.y + next.leftFoot.y) / 2 - leftLift * 9,
    };
    next.rightKnee = {
      x: (next.hip.x + next.rightFoot.x) / 2 + 10,
      y: (next.hip.y + next.rightFoot.y) / 2 - rightLift * 9,
    };
    next.leftElbow = { x: next.shoulder.x - 18 - stride * 12, y: 152 };
    next.leftHand = { x: next.shoulder.x - 24 - stride * 44, y: 157 + stride * 16 };
    next.rightElbow = { x: next.shoulder.x + 18 + stride * 12, y: 152 };
    next.rightHand = { x: next.shoulder.x + 24 + stride * 44, y: 157 - stride * 16 };
    return withOffset(next, 0, -Math.abs(Math.cos(angle)) * 8, 1.5);
  },
};

const dig: MotionDefinition = {
  id: "dig",
  label: "Dig cycle",
  category: "action",
  loop: true,
  cycleSeconds: 0.7,
  defaultPose: "dig",
  defaultExpression: "determined",
  apply: (skeleton, context) => {
    const next = cloneSkeleton(skeleton);
    const angle = context.phase * Math.PI * 2;
    const swing = Math.sin(angle);
    const effort = Math.abs(swing);
    next.hip = { x: 112, y: 208 + effort * 2 };
    next.shoulder = { x: 122 + swing * 5, y: 144 + effort * 4 };
    next.head = { x: 128 + swing * 6, y: 101 + effort * 4 };
    next.leftFoot = { x: 84, y: 296 };
    next.rightFoot = { x: 150, y: 296 };
    next.leftKnee = { x: 94, y: 248 };
    next.rightKnee = { x: 142, y: 248 };
    next.leftElbow = { x: 142 + swing * 6, y: 166 };
    next.leftHand = { x: 160 + swing * 17, y: 222 - swing * 12 };
    next.rightElbow = { x: 153 + swing * 6, y: 154 };
    next.rightHand = { x: 176 + swing * 17, y: 230 - swing * 12 };
    return withOffset(next, swing * 2, effort * 2);
  },
};

const jump: MotionDefinition = {
  id: "jump",
  label: "Jump arc",
  category: "action",
  loop: false,
  defaultPose: "stand",
  defaultExpression: "determined",
  apply: (skeleton, context) => {
    const next = cloneSkeleton(skeleton);
    const arc = smoothPulse(context.progress);
    next.leftFoot = { x: 84 + arc * 10, y: 296 - arc * 72 };
    next.rightFoot = { x: 136 - arc * 6, y: 296 - arc * 88 };
    next.leftKnee = { x: 82 - arc * 12, y: 246 - arc * 34 };
    next.rightKnee = { x: 136 + arc * 6, y: 246 - arc * 38 };
    next.leftElbow = { x: 86 - arc * 10, y: 150 - arc * 20 };
    next.leftHand = { x: 72 - arc * 20, y: 186 - arc * 76 };
    next.rightElbow = { x: 134 + arc * 10, y: 150 - arc * 20 };
    next.rightHand = { x: 148 + arc * 20, y: 186 - arc * 76 };
    return withOffset(next, 0, -arc * 220, -arc * 2.5);
  },
};

const fall: MotionDefinition = {
  id: "fall",
  label: "Fall and recover",
  category: "action",
  loop: false,
  defaultPose: "stand",
  defaultExpression: "afraid",
  apply: (skeleton, context) => {
    const next = cloneSkeleton(skeleton);
    const p = clamp(context.progress);
    const flail = Math.sin(p * Math.PI * 6);
    next.leftElbow = { x: 84 + flail * 8, y: 136 };
    next.leftHand = { x: 58 + flail * 18, y: 98 };
    next.rightElbow = { x: 136 + flail * 8, y: 136 };
    next.rightHand = { x: 162 + flail * 18, y: 98 };
    next.leftKnee = { x: 88, y: 243 };
    next.leftFoot = { x: 74 + flail * 8, y: 274 };
    next.rightKnee = { x: 136, y: 247 };
    next.rightFoot = { x: 146 - flail * 8, y: 281 };
    return withOffset(next, flail * 18, -460 * (1 - easeInQuad(p)), -16 + p * 20 + flail * 3);
  },
};

const reactionShock: MotionDefinition = {
  id: "reaction-shock",
  label: "Reaction: shock",
  category: "reaction",
  loop: false,
  defaultPose: "guard",
  defaultExpression: "shock",
  apply: (skeleton, context) => {
    const next = cloneSkeleton(skeleton);
    const p = context.progress;
    const env = p < 0.22 ? easeOutCubic(p / 0.22) : Math.max(0.35, 1 - (p - 0.22) * 0.65);
    next.shoulder = { x: 110, y: 112 - env * 4 };
    next.head = { x: 110 - env * 6, y: 66 - env * 3 };
    next.leftElbow = { x: 88 - env * 8, y: 116 - env * 12 };
    next.leftHand = { x: 72 - env * 28, y: 186 - env * 54 };
    next.rightElbow = { x: 132 + env * 8, y: 116 - env * 12 };
    next.rightHand = { x: 148 + env * 28, y: 186 - env * 54 };
    return withOffset(next, -env * 4, -env * 18, -env * 3);
  },
};

const reactionRecoil: MotionDefinition = {
  id: "reaction-recoil",
  label: "Reaction: recoil",
  category: "reaction",
  loop: false,
  defaultPose: "guard",
  defaultExpression: "afraid",
  apply: (skeleton, context) => {
    const next = cloneSkeleton(skeleton);
    const env = easeOutCubic(clamp(context.progress / 0.3));
    next.shoulder = { x: 110 - env * 8, y: 112 + env * 4 };
    next.head = { x: 110 - env * 18, y: 68 + env * 5 };
    next.leftElbow = { x: 82, y: 138 };
    next.leftHand = { x: 106 - env * 6, y: 112 };
    next.rightElbow = { x: 138, y: 142 };
    next.rightHand = { x: 116 - env * 6, y: 116 };
    return withOffset(next, -env * 12, env * 2, -env * 10);
  },
};

const reactionLaugh: MotionDefinition = {
  id: "reaction-laugh",
  label: "Reaction: laugh",
  category: "reaction",
  loop: false,
  defaultPose: "stand",
  defaultExpression: "happy",
  apply: (skeleton, context) => {
    const next = cloneSkeleton(skeleton);
    const p = context.progress;
    const bounce = Math.abs(Math.sin(p * Math.PI * 6));
    const shake = Math.sin(p * Math.PI * 10);
    next.shoulder = { x: 110 + shake * 3, y: 112 + bounce * 5 };
    next.head = { x: 113 + shake * 3, y: 66 + bounce * 7 };
    next.leftElbow = { x: 86, y: 150 };
    next.leftHand = { x: 108 + shake * 2, y: 178 };
    next.rightElbow = { x: 136, y: 148 };
    next.rightHand = { x: 120 - shake * 2, y: 166 };
    return withOffset(next, shake * 2, -bounce * 8, shake * 2);
  },
};

const reactionCower: MotionDefinition = {
  id: "reaction-cower",
  label: "Reaction: cower",
  category: "reaction",
  loop: false,
  defaultPose: "crouch",
  defaultExpression: "afraid",
  apply: (skeleton, context) => {
    const next = cloneSkeleton(skeleton);
    const p = context.progress;
    const env = easeOutCubic(clamp(p / 0.25));
    const tremble = Math.sin(p * Math.PI * 16) * 2;
    next.hip = { x: 110, y: 208 + env * 5 };
    next.shoulder = { x: 108, y: 142 + env * 5 };
    next.head = { x: 106 - env * 4, y: 98 + env * 8 };
    next.leftElbow = { x: 82, y: 128 };
    next.leftHand = { x: 102, y: 72 };
    next.rightElbow = { x: 142, y: 130 };
    next.rightHand = { x: 118, y: 70 };
    return withOffset(next, tremble, env * 5, -env * 3);
  },
};

export const BUILTIN_MOTIONS: readonly MotionDefinition[] = [
  {
    id: "idle",
    label: "Idle breathing",
    category: "idle",
    loop: true,
    cycleSeconds: 2.8,
    defaultPose: "idle",
    apply: (skeleton, context) => {
      const next = cloneSkeleton(skeleton);
      const sway = Math.sin(context.phase * Math.PI * 2);
      next.shoulder = { x: 110 + sway * 1.5, y: 112 - Math.abs(sway) * 2 };
      next.head = { x: 110 + sway * 2.2, y: 66 - Math.abs(sway) * 2 };
      next.leftHand = { x: 72 + sway * 2, y: 187 - sway * 2 };
      next.rightHand = { x: 148 + sway * 2, y: 187 + sway * 2 };
      return withOffset(next);
    },
  },
  walk,
  run,
  dig,
  jump,
  fall,
  reactionShock,
  reactionRecoil,
  reactionLaugh,
  reactionCower,
];

export const registerBuiltInMotions = (registry: MotionRegistry): void => {
  for (const motion of BUILTIN_MOTIONS) {
    if (!registry.has(motion.id)) {
      registry.register(motion);
    }
  }
};
