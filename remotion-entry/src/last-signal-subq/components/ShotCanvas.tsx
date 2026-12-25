import React from "react";
import { AbsoluteFill } from "remotion";
import { Defs } from "./Defs";
import { Grain, Scanlines, Vignette } from "./Fx";

export const ShotCanvas: React.FC<{
  camera: string;
  children: React.ReactNode;
  overlay?: React.ReactNode;
  grain?: number;
  vignette?: number;
  scanlines?: number;
  background?: string;
}> = ({ camera, children, overlay, grain = 0.42, vignette = 1, scanlines = 0, background = "#020303" }) => {
  return (
    <AbsoluteFill style={{ background }}>
      <svg viewBox="0 0 1080 1920" width="100%" height="100%">
        <Defs />
        <g transform={camera}>{children}</g>
        {overlay}
        {scanlines > 0 && <Scanlines opacity={scanlines} />}
        <Grain opacity={grain} />
        <Vignette strength={vignette} />
      </svg>
    </AbsoluteFill>
  );
};
