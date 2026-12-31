import {useLayoutEffect, useRef, type CSSProperties} from "react";
import {cancelRender} from "remotion";
import {createCartoonStage, type CartoonStage} from "./stage";
import type {Pose, SceneModel} from "./scene";

export type CartoonProps = {
  width: number;
  height: number;
  model: SceneModel;
  pose: Pose;
  style?: CSSProperties;
};

// Keeps a single WebGL2 context alive across frames and draws synchronously
// before Remotion captures each frame, matching the native cinematic stage.
export function Cartoon({width, height, model, pose, style}: CartoonProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<CartoonStage | null>(null);
  useLayoutEffect(() => {
    const element = canvas.current!;
    const controller = createCartoonStage(element, model);
    stage.current = controller;
    const lost = () => {
      controller.dispose();
      cancelRender(new Error("Cartoon 3D WebGL2 context lost; render cancelled"));
    };
    element.addEventListener("webglcontextlost", lost);
    return () => {
      element.removeEventListener("webglcontextlost", lost);
      controller.dispose();
      stage.current = null;
    };
  }, [model, width, height]);
  useLayoutEffect(() => {
    stage.current!.draw(pose);
  }, [model, width, height, pose]);
  return (
    <canvas
      ref={canvas}
      width={width}
      height={height}
      style={{width: "100%", height: "100%", display: "block", ...style}}
    />
  );
}
