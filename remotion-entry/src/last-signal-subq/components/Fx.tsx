import React from "react";
import { hash } from "../lib/anim";

export const Fog: React.FC<{ frame: number; y?: number; opacity?: number; speed?: number; scale?: number }> = ({
  frame,
  y = 1280,
  opacity = 0.55,
  speed = 0.5,
  scale = 1,
}) => {
  const drift = frame * speed;
  const bands = [
    { y: 0, h: 120, o: 0.5, s: 1.2 },
    { y: 78, h: 86, o: 0.36, s: 0.8 },
    { y: 155, h: 150, o: 0.28, s: 1.45 },
    { y: 260, h: 110, o: 0.2, s: 0.65 },
  ];
  return (
    <g opacity={opacity} transform={`translate(0 ${y}) scale(${scale})`}>
      {bands.map((band, index) => (
        <ellipse
          key={index}
          cx={540 + Math.sin(drift * 0.012 + index * 1.8) * 260}
          cy={band.y}
          rx={720 * band.s}
          ry={band.h}
          fill="url(#fogGrad)"
          opacity={band.o}
          filter="url(#blur24)"
        />
      ))}
      <ellipse cx={540 - drift * 0.4} cy={90} rx={680} ry={70} fill="url(#fogGrad)" opacity={0.3} filter="url(#blur12)" />
    </g>
  );
};

export const Grain: React.FC<{ opacity?: number }> = ({ opacity = 0.45 }) => (
  <rect width={1080} height={1920} filter="url(#filmGrain)" opacity={opacity} style={{ mixBlendMode: "screen" }} />
);

export const Vignette: React.FC<{ strength?: number }> = ({ strength = 1 }) => (
  <rect width={1080} height={1920} fill="url(#vignetteGrad)" opacity={strength} />
);

export const Scanlines: React.FC<{ opacity?: number }> = ({ opacity = 0.8 }) => (
  <rect width={1080} height={1920} fill="url(#scanlines)" opacity={opacity} />
);

export const GlitchBars: React.FC<{ frame: number; intensity: number; seed?: number }> = ({
  frame,
  intensity,
  seed = 0,
}) => {
  if (intensity <= 0.01) return null;
  const bars = Array.from({ length: 7 }, (_, index) => {
    const y = hash(index * 5.1 + seed + Math.floor(frame / 2)) * 1920;
    const h = 4 + hash(index * 8.7 + frame + seed) * 42;
    const x = (hash(index * 2.3 + Math.floor(frame / 3) + seed) - 0.5) * 120;
    const color = index % 3 === 0 ? "#ff3b30" : index % 3 === 1 ? "#42e8ff" : "#d9ffe9";
    return { y, h, x, color, opacity: 0.12 + hash(index + frame) * 0.28 };
  });
  return (
    <g opacity={intensity}>
      {bars.map((bar, index) => (
        <rect key={index} x={bar.x} y={bar.y} width={1080} height={bar.h} fill={bar.color} opacity={bar.opacity} />
      ))}
    </g>
  );
};

export const Flash: React.FC<{ opacity: number; color?: string }> = ({ opacity, color = "#ffffff" }) =>
  opacity > 0.001 ? <rect width={1080} height={1920} fill={color} opacity={opacity} /> : null;
