import React from "react";
import { AbsoluteFill, staticFile } from "remotion";
import { clamp, rand, W, H, wobble } from "./lib";
import { Defs } from "./Defs";

export const cameraTransform = (opts: { x?: number; y?: number; scale?: number; shiftX?: number; shiftY?: number; rot?: number } = {}) => {
  const { x = 540, y = 960, scale = 1, shiftX = 0, shiftY = 0, rot = 0 } = opts;
  return `translate(${540 + shiftX} ${960 + shiftY}) rotate(${rot}) scale(${scale}) translate(${-x} ${-y})`;
};

export const ShotCanvas: React.FC<{
  children: React.ReactNode;
  camera?: string;
  overlay?: React.ReactNode;
  screenOverlay?: React.ReactNode;
  grain?: number;
  vignette?: number;
  background?: string;
  frame: number;
}> = ({ children, camera, overlay, screenOverlay, grain = 0.55, vignette = 0.9, background = "#07080d", frame }) => {
  const gx = Math.floor(rand(Math.floor(frame / 2) * 1.31 + 3) * 512);
  const gy = Math.floor(rand(Math.floor(frame / 2) * 2.17 + 7) * 512);
  return (
    <AbsoluteFill style={{ backgroundColor: background, overflow: "hidden" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" preserveAspectRatio="none" style={{ position: "absolute", inset: 0 }}>
        <Defs />
        <g transform={camera ?? cameraTransform()}>{children}</g>
        {overlay}
        {vignette > 0.001 && <rect width={W} height={H} fill="url(#liVignette)" opacity={vignette} />}
        {screenOverlay}
      </svg>
      {grain > 0.001 && (
        <AbsoluteFill
          style={{
            backgroundImage: `url(${staticFile("last-inch/textures/grain.png")})`,
            backgroundSize: "540px 540px",
            backgroundPosition: `${gx}px ${gy}px`,
            opacity: clamp(grain) * 0.3,
            mixBlendMode: "overlay",
            pointerEvents: "none",
          }}
        />
      )}
    </AbsoluteFill>
  );
};

/** Soft drifting dust / sand motes. */
export const Motes: React.FC<{
  frame: number;
  count?: number;
  color?: string;
  x0?: number;
  x1?: number;
  y0?: number;
  y1?: number;
  speed?: number;
  opacity?: number;
  seed?: number;
  size?: number;
  rise?: number;
}> = ({ frame, count = 50, color = "#ffd9a3", x0 = -40, x1 = 1120, y0 = 100, y1 = 1850, speed = 0.7, opacity = 0.6, seed = 1, size = 1, rise = 0.1 }) => {
  const span = x1 - x0;
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const s = seed * 17.3 + i * 6.71;
        const sp = speed * (0.35 + rand(s + 1) * 1.25);
        const px = x0 + ((((rand(s) * span + frame * sp) % span) + span) % span);
        const baseY = y0 + rand(s + 2) * (y1 - y0);
        const py = baseY + Math.sin(frame * 0.018 * (0.5 + rand(s + 3)) + i * 1.9) * 22 - frame * rise * (0.3 + rand(s + 4));
        const r = (0.9 + rand(s + 5) * 2.3) * size;
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(frame * 0.035 + i * 2.4));
        return <circle key={i} cx={px} cy={py} r={r} fill={color} opacity={opacity * tw * (0.35 + 0.65 * rand(s + 6))} />;
      })}
    </g>
  );
};

export const GoldMotes: React.FC<{
  frame: number;
  count?: number;
  x0?: number;
  x1?: number;
  y0?: number;
  y1?: number;
  opacity?: number;
  seed?: number;
  rise?: number;
  glow?: boolean;
}> = ({ frame, count = 46, x0 = 0, x1 = 1080, y0 = 0, y1 = 1920, opacity = 1, seed = 5, rise = 0.55, glow = true }) => {
  const spanX = x1 - x0;
  const spanY = y1 - y0;
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const s = seed * 13.7 + i * 9.31;
        const speedX = (rand(s) - 0.5) * 1.5;
        const speedY = rise * (0.35 + rand(s + 1) * 1.5);
        const px = x0 + ((((rand(s + 2) * spanX + frame * speedX) % spanX) + spanX) % spanX);
        const py = y0 + ((((rand(s + 3) * spanY - frame * speedY) % spanY) + spanY) % spanY);
        const tw = 0.25 + 0.75 * Math.pow(Math.abs(Math.sin(frame * 0.07 + i * 1.71)), 2.2);
        const r = 1.1 + Math.pow(rand(s + 4), 2) * 4.2;
        const cross = rand(s + 5) > 0.72;
        return (
          <g key={i} opacity={opacity * tw}>
            {glow && <circle cx={px} cy={py} r={r * 4.4} fill="url(#liGoldGlow)" opacity={0.45} />}
            <circle cx={px} cy={py} r={r} fill={rand(s + 6) > 0.4 ? "#ffe8a4" : "#ffc84d"} />
            {cross && (
              <g stroke="#fff2c4" strokeWidth={1.2} opacity={0.85}>
                <line x1={px - r * 4.2} y1={py} x2={px + r * 4.2} y2={py} />
                <line x1={px} y1={py - r * 4.2} x2={px} y2={py + r * 4.2} />
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
};

/** Animated impact flash / dust ring used on strikes. */
export const ImpactBurst: React.FC<{
  frame: number;
  at: number;
  x: number;
  y: number;
  seed?: number;
  color?: string;
  ringColor?: string;
  power?: number;
  gravity?: number;
  count?: number;
  radius?: number;
  ring?: number;
}> = ({ frame, at, x, y, seed = 1, color = "#e8b27c", ringColor = "#ffe2ae", power = 1, gravity = 0.22, count = 14, radius = 120, ring = 1 }) => {
  const d = frame - at;
  if (d < 0 || d > 34) return null;
  const t = d / 30;
  const env = Math.max(0, 1 - d / 34);
  const ringR = 16 + 150 * power * (1 - Math.exp(-d * 0.22));
  return (
    <g>
      {ring > 0 && <ellipse cx={x} cy={y} rx={ringR} ry={ringR * 0.32} fill="none" stroke={ringColor} strokeWidth={5 * env * power} opacity={0.48 * env * ring} />}
      {Array.from({ length: count }, (_, i) => {
        const s = seed * 7.1 + i * 4.3;
        const ang = Math.PI + (rand(s) - 0.5) * 2.4;
        const sp = (55 + rand(s + 1) * 130) * power;
        const px = x + Math.cos(ang) * sp * t + Math.sin(t * 9 + i) * 4;
        const py = y + Math.sin(ang) * sp * t * 0.8 + gravity * 430 * t * t;
        const r = (1.6 + rand(s + 2) * 4.5) * power;
        const op = env * (0.4 + 0.6 * rand(s + 4));
        return (
          <ellipse
            key={i}
            cx={px}
            cy={py}
            rx={r}
            ry={r * (0.45 + 0.6 * rand(s + 5))}
            fill={rand(s + 6) > 0.35 ? color : "#ffdca6"}
            opacity={op}
            transform={`rotate(${(rand(s + 7) - 0.5) * 140 + t * 180} ${px} ${py})`}
          />
        );
      })}
      {Array.from({ length: 6 }, (_, i) => {
        const s = seed * 3.3 + i * 8.1;
        const px = x + (rand(s) - 0.5) * 140 * (0.4 + t * 1.4) * power;
        const py = y - 8 - 28 * t - rand(s + 2) * 95 * t * t;
        return <circle key={`p${i}`} cx={px} cy={py} r={9 + rand(s + 3) * 14} fill={color} opacity={0.18 * env} filter="url(#liBlur8)" />;
      })}
    </g>
  );
};


export const SoftLine: React.FC<{
  d: string;
  color?: string;
  width?: number;
  opacity?: number;
}> = ({ d, color = "#ffd2a0", width = 3, opacity = 0.4 }) => (
  <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" opacity={opacity} />
);

export const Sparkle: React.FC<{ x: number; y: number; size?: number; opacity?: number; color?: string; rot?: number }> = ({
  x,
  y,
  size = 14,
  opacity = 1,
  color = "#fff2c4",
  rot = 0,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`} opacity={opacity}>
    <circle r={size * 1.8} fill="url(#liGoldGlow)" opacity={0.55} />
    <path d={`M 0 ${-size} Q ${size * 0.12} ${-size * 0.12} ${size} 0 Q ${size * 0.12} ${size * 0.12} 0 ${size} Q ${-size * 0.12} ${size * 0.12} ${-size} 0 Q ${-size * 0.12} ${-size * 0.12} 0 ${-size} Z`} fill={color} />
  </g>
);

/** Floating wind-streak lines across the desert. */
export const WindStreaks: React.FC<{ frame: number; count?: number; y0?: number; y1?: number; opacity?: number; speed?: number; seed?: number }> = ({
  frame,
  count = 5,
  y0 = 500,
  y1 = 1200,
  opacity = 0.35,
  speed = 5,
  seed = 3,
}) => (
  <g opacity={opacity}>
    {Array.from({ length: count }, (_, i) => {
      const s = seed * 3.1 + i * 7.7;
      const y = y0 + rand(s) * (y1 - y0);
      const len = 140 + rand(s + 1) * 220;
      const x = (((rand(s + 2) * 1400 + frame * speed * (0.6 + rand(s + 3))) % 1500) - 240) | 0;
      return <path key={i} d={`M ${x} ${y} q ${len / 2} ${-8 - rand(s + 4) * 10} ${len} ${-2 - rand(s + 5) * 6}`} fill="none" stroke="url(#liWindStreak)" strokeWidth={2 + rand(s + 6) * 3} strokeLinecap="round" />;
    })}
  </g>
);

export const glowPulse = (frame: number, speed = 0.08, min = 0.75, seed = 0) => min + (1 - min) * (0.5 + 0.5 * Math.sin(frame * speed + wobble(frame * 0.03, seed) * 1.6));
