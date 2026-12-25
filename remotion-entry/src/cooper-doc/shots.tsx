import type { Shot } from "../../../../ai_project/animation/remotion-ai-video/src/viral/engine";
import { scene1Shots } from "./scene1";
import { scene2Shots } from "./scene2";
import { scene3Shots } from "./scene3";
import { scene4Shots } from "./scene4";
import { scene5Shots } from "./scene5";
import { scene6Shots } from "./scene6";

export const allShots = (): Shot[] => [
  ...scene1Shots(),
  ...scene2Shots(),
  ...scene3Shots(),
  ...scene4Shots(),
  ...scene5Shots(),
  ...scene6Shots(),
];
