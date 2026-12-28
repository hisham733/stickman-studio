import { createContext, useContext } from "react";
import type { StudioProduction } from "../studio/types";
import type { StudioRuntime } from "../studio/runtime";

export type SceneContextValue = {
  readonly runtime: StudioRuntime;
  readonly production: StudioProduction;
  readonly shotId: string;
  readonly frame: number;
  readonly fps: number;
  readonly durationInFrames: number;
};

export const SceneContext = createContext<SceneContextValue | null>(null);

export const useScene = (): SceneContextValue => {
  const value = useContext(SceneContext);
  if (value === null) {
    throw new Error("useScene must be used inside a Flexora scene");
  }
  return value;
};

export const hashString = (value: string): number => {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};
