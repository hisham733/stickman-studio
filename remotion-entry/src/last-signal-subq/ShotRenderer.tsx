import React from "react";
import type { Shot } from "./types";
import { Scene1 } from "./shots/Scene1";
import { Scene2 } from "./shots/Scene2";
import { Scene3 } from "./shots/Scene3";
import { Scene4 } from "./shots/Scene4";
import { Scene5 } from "./shots/Scene5";
import { Scene6 } from "./shots/Scene6";

const sceneMap: Record<string, React.FC<{ index: number; duration: number }>> = {
  s1_first_call: Scene1,
  s2_man_who_doesnt_move: Scene2,
  s3_abandoned_station: Scene3,
  s4_recording: Scene4,
  s5_truth: Scene5,
  s6_final_call: Scene6,
};

export const ShotRenderer: React.FC<{ shot: Shot }> = ({ shot }) => {
  const Scene = sceneMap[shot.scene];
  const index = (shot.n - 1) % 8;
  if (!Scene) return null;
  return <Scene index={index} duration={shot.duration} />;
};
