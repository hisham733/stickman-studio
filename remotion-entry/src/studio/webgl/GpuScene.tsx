// Generic React bridge that renders a GPU-native WebGL2 scene per Remotion
// frame and layers React/SVG overlays above the canvas.

import React, { useLayoutEffect, useRef } from "react";
import { AbsoluteFill } from "remotion";
import { GLRenderer } from "./engine";

export type GpuSceneController = {
  render(frame: number): void;
  dispose?(): void;
};

export type GpuSceneProps = {
  readonly width: number;
  readonly height: number;
  readonly frame: number;
  readonly background?: string;
  readonly className?: string;
  readonly style?: React.CSSProperties;
  readonly createScene: (renderer: GLRenderer) => GpuSceneController;
  readonly onRenderer?: (info: {
    backend: Record<string, string>;
    contextInitMs: number;
    shaderCompileMs: number;
  }) => void;
  readonly renderKey?: string | number;
  readonly overlay?: React.ReactNode;
  readonly children?: React.ReactNode;
  readonly onError?: (error: Error) => void;
};

export function GpuScene({
  width,
  height,
  frame,
  background = "#06101D",
  className,
  style,
  createScene,
  onRenderer,
  overlay,
  children,
  onError,
}: GpuSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<GLRenderer | null>(null);
  const sceneRef = useRef<GpuSceneController | null>(null);
  const createRef = useRef(createScene);
  createRef.current = createScene;
  const onRendererRef = useRef(onRenderer);
  onRendererRef.current = onRenderer;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let renderer: GLRenderer | null = rendererRef.current;
    let scene: GpuSceneController | null = sceneRef.current;
    try {
      if (!renderer || !scene) {
        renderer = new GLRenderer(canvas, width, height);
        scene = createRef.current(renderer);
        rendererRef.current = renderer;
        sceneRef.current = scene;
        onRendererRef.current?.({
          backend: { ...renderer.backend },
          contextInitMs: renderer.contextInitMs,
          shaderCompileMs: renderer.shaderCompileMs,
        });
      }
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      if (onErrorRef.current) {
        onErrorRef.current(err);
        return undefined;
      }
      throw err;
    }
    try {
      scene.render(frame);
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      if (onErrorRef.current) onErrorRef.current(err);
      else throw err;
    }
    return undefined;
  }, [frame, width, height]);

  useLayoutEffect(() => {
    return () => {
      try {
        sceneRef.current?.dispose?.();
      } catch {
        // ignore disposal failures
      }
      try {
        if (!sceneRef.current?.dispose) rendererRef.current?.dispose();
      } catch {
        // ignore disposal failures
      }
      sceneRef.current = null;
      rendererRef.current = null;
    };
  }, []);

  return (
    <AbsoluteFill style={{ background, overflow: "hidden", ...style }} className={className}>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }}
      />
      {overlay}
      {children}
    </AbsoluteFill>
  );
}
