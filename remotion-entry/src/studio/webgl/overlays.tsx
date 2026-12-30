// Reusable React/SVG overlay primitives rendered above GPU-native scenes.
// These stay deterministic with Remotion frames and never touch WebGL state.

import React from "react";
import type { Point } from "../../educational/contact";

export type OverlayLayerProps = {
  readonly width?: number;
  readonly height?: number;
  readonly children?: React.ReactNode;
};

export function OverlayLayer({ width = 1080, height = 1920, children }: OverlayLayerProps) {
  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${width} ${height}`}
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
    >
      {children}
    </svg>
  );
}

const FONT = "'Fredoka', 'Arial Rounded MT Bold', 'Nunito', 'DejaVu Sans', sans-serif";

export function LabelChip({
  text,
  x,
  y,
  color = "#7FD2FF",
  opacity = 1,
  fontSize = 21,
}: {
  text: string;
  x: number;
  y: number;
  color?: string;
  opacity?: number;
  fontSize?: number;
}) {
  const width = Math.max(120, text.length * fontSize * 0.68 + 46);
  return (
    <g opacity={opacity} transform={`translate(${x} ${y})`}>
      <rect x={-width / 2} y={-19} width={width} height={38} rx="19"
        fill="#07192C" fillOpacity=".9" stroke={color} strokeWidth="1.8" />
      <text x="0" y={fontSize * 0.33} textAnchor="middle" fill="#EAF6FF"
        fontFamily={FONT} fontWeight="700" fontSize={fontSize} letterSpacing="1">
        {text}
      </text>
    </g>
  );
}

export function scientificArrowPath(from: Point, to: Point): string {
  return `M ${from.x} ${from.y} L ${to.x} ${to.y}`;
}

export function ScientificArrow({
  from,
  to,
  color = "#7FD2FF",
  opacity = 1,
  strokeWidth = 2.2,
  dashed = false,
}: {
  from: Point;
  to: Point;
  color?: string;
  opacity?: number;
  strokeWidth?: number;
  dashed?: boolean;
}) {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const head = 10;
  const left = { x: to.x - Math.cos(angle - 0.45) * head, y: to.y - Math.sin(angle - 0.45) * head };
  const right = { x: to.x - Math.cos(angle + 0.45) * head, y: to.y - Math.sin(angle + 0.45) * head };
  return (
    <g opacity={opacity}>
      <path d={scientificArrowPath(from, to)} stroke={color} strokeWidth={strokeWidth}
        strokeDasharray={dashed ? "5 5" : undefined} fill="none" />
      <path d={`M ${to.x} ${to.y} L ${left.x} ${left.y} L ${right.x} ${right.y} Z`} fill={color} />
    </g>
  );
}

export function ContactDot({
  point,
  color = "#7FD2FF",
  radius = 5,
}: {
  point: Point;
  color?: string;
  radius?: number;
}) {
  return <circle cx={point.x} cy={point.y} r={radius} fill={color} stroke="#06101D" strokeWidth="2" />;
}

export function ScientificLabel({
  text,
  position,
  anchor,
  color = "#7FD2FF",
  opacity = 1,
}: {
  text: string;
  position: Point;
  anchor?: Point;
  color?: string;
  opacity?: number;
}) {
  return (
    <g opacity={opacity}>
      {anchor && (
        <path
          d={`M ${position.x} ${position.y + 18} L ${anchor.x} ${anchor.y}`}
          stroke={color}
          strokeWidth="2.2"
          strokeDasharray="5 5"
          opacity=".8"
        />
      )}
      {anchor && <ContactDot point={anchor} color={color} />}
      <LabelChip text={text} x={position.x} y={position.y} color={color} />
    </g>
  );
}

export function EducationalBackground({
  width = 1080,
  height = 1920,
  color = "#06101D",
  children,
}: {
  width?: number;
  height?: number;
  color?: string;
  children?: React.ReactNode;
}) {
  return (
    <div style={{ position: "absolute", inset: 0, background: color, width, height }}>
      {children}
    </div>
  );
}
