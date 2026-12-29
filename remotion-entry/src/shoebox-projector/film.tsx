import React from "react";
import { C, clamp, DISPLAY_FONT, polar, roundedRect, seeded } from "./theme";
import { RocketContent, TextLabel } from "./room";

export const Cam: React.FC<{
  readonly cx?: number;
  readonly cy?: number;
  readonly scale?: number;
  readonly tx?: number;
  readonly ty?: number;
  readonly rotate?: number;
  readonly children: React.ReactNode;
}> = ({ cx = 540, cy = 960, scale = 1, tx = 0, ty = 0, rotate = 0, children }) => (
  <g transform={`translate(${540 + tx} ${960 + ty}) rotate(${rotate}) scale(${scale}) translate(${-cx} ${-cy})`}>
    {children}
  </g>
);

export const arcPath = (
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  sweepDeg: number,
): string => {
  const sweep = Math.max(0.001, Math.min(359.99, sweepDeg));
  const p0 = polar(cx, cy, r, startDeg);
  const p1 = polar(cx, cy, r, startDeg + sweep);
  const large = sweep > 180 ? 1 : 0;
  return `M ${p0.x} ${p0.y} A ${r} ${r} 0 ${large} 1 ${p1.x} ${p1.y}`;
};

export const ProjectionBeam: React.FC<{
  readonly fromX: number;
  readonly fromY: number;
  readonly toCx: number;
  readonly toCy: number;
  readonly w: number;
  readonly h: number;
  readonly opacity?: number;
}> = ({ fromX, fromY, toCx, toCy, w, h, opacity = 0.32 }) => {
  const pts = [
    `${fromX},${fromY - 13}`,
    `${toCx - w / 2},${toCy - h / 2}`,
    `${toCx + w / 2},${toCy - h / 2}`,
    `${toCx + w / 2},${toCy + h / 2}`,
    `${toCx - w / 2},${toCy + h / 2}`,
    `${fromX},${fromY + 13}`,
  ].join(" ");
  return <polygon points={pts} fill="url(#sb-beam)" opacity={opacity} />;
};

export const Sparkles: React.FC<{
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
  readonly appear?: number;
  readonly count?: number;
  readonly seed?: number;
  readonly frame?: number;
  readonly color?: string;
}> = ({ cx, cy, rx, ry, appear = 1, count = 10, seed = 3, frame = 0, color = C.gold }) => {
  const a = clamp(appear);
  if (a <= 0.001) return null;
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const delay = (i % 5) * 0.06;
        const k = clamp((a - delay) / (1 - delay));
        if (k <= 0) return null;
        const ang = seeded(seed + i * 3) * Math.PI * 2;
        const rad = 0.55 + seeded(seed + i * 3 + 1) * 0.55;
        const x = cx + Math.cos(ang) * rx * rad;
        const y = cy + Math.sin(ang) * ry * rad + Math.sin(frame * 0.09 + i) * 5;
        const sz = (8 + seeded(seed + i * 3 + 2) * 12) * k;
        const op = (0.5 + 0.5 * Math.abs(Math.sin(frame * 0.12 + i * 1.4))) * k;
        return (
          <path
            key={i}
            transform={`translate(${x} ${y}) rotate(${frame * 1.1 + i * 23})`}
            d={`M 0 ${-sz} Q ${sz * 0.16} ${-sz * 0.16} ${sz} 0 Q ${sz * 0.16} ${sz * 0.16} 0 ${sz} Q ${-sz * 0.16} ${sz * 0.16} ${-sz} 0 Q ${-sz * 0.16} ${-sz * 0.16} 0 ${-sz} Z`}
            fill={i % 3 === 0 ? C.cyan : color}
            opacity={op}
          />
        );
      })}
    </g>
  );
};

export const ImpactRing: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly progress: number;
  readonly rx?: number;
  readonly ry?: number;
  readonly color?: string;
}> = ({ x, y, progress, rx = 120, ry = 34, color = C.gold }) => {
  const k = clamp(progress);
  if (k <= 0 || k >= 1) return null;
  return (
    <ellipse
      cx={x}
      cy={y}
      rx={rx * (0.3 + k * 0.9)}
      ry={ry * (0.3 + k * 0.9)}
      fill="none"
      stroke={color}
      strokeWidth={8 * (1 - k) + 2}
      opacity={(1 - k) * 0.7}
    />
  );
};

export const OrientationLockBadge: React.FC<{
  readonly cx: number;
  readonly cy: number;
  readonly locked: boolean;
  readonly frame: number;
  readonly scale?: number;
  readonly opacity?: number;
}> = ({ cx, cy, locked, frame, scale = 1, opacity = 1 }) => {
  const col = locked ? C.teal : C.coral;
  const rot = (frame * 2.1) % 360;
  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale})`} opacity={opacity}>
      <circle r="52" fill="#071320" opacity="0.9" stroke={col} strokeWidth="5" />
      <g transform={`rotate(${locked ? 0 : rot})`}>
        <path d="M -34 4 A 34 34 0 1 1 22 -26" stroke={col} strokeWidth="7" fill="none" strokeLinecap="round" />
        <path d="M 8 -34 L 25 -27 L 21 -9" stroke={col} strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <rect x="-17" y="-2" width="34" height="28" rx="6" fill={col} stroke="#05101A" strokeWidth="3.5" />
      <path
        d={locked ? "M -9 -2 V -12 Q -9 -24 0 -24 Q 9 -24 9 -12 V -2" : "M -9 -2 V -12 Q -9 -24 0 -24 Q 9 -24 9 -14"}
        stroke={col}
        strokeWidth="7"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="0" cy="11" r="4" fill="#05101A" />
      {locked ? (
        <g>
          <circle cx="36" cy="-34" r="18" fill={C.teal} stroke="#05101A" strokeWidth="4" />
          <path d="M 27 -34 L 34 -27 L 46 -41" stroke="#05101A" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ) : null}
    </g>
  );
};

export const BeforeAfterCard: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly w?: number;
  readonly h?: number;
  readonly kind: "before" | "after";
  readonly opacity?: number;
  readonly frame: number;
}> = ({ x, y, w = 350, h = 166, kind, opacity = 1, frame }) => {
  const after = kind === "after";
  const accent = after ? C.teal : C.coral;
  const label = after ? "AFTER" : "BEFORE";
  const imgW = 76;
  const imgH = 126;
  return (
    <g opacity={opacity}>
      <rect x={x + 6} y={y + 8} width={w} height={h} rx="24" fill="#03070E" opacity="0.5" />
      <rect x={x} y={y} width={w} height={h} rx="24" fill="#0A1525" stroke={accent} strokeWidth="4" />
      <TextLabel x={x + 26} y={y + 42} text={label} size={24} color={accent} weight={850} anchor="start" letterSpacing={4} />
      <TextLabel x={x + 26} y={y + 78} text={after ? "Upright" : "Inverted"} size={30} color={C.cream} weight={850} anchor="start" />
      <TextLabel x={x + 26} y={y + 112} text={after ? "Sharp" : "Blurry"} size={24} color="#B9CCDF" weight={650} anchor="start" />
      <TextLabel x={x + 26} y={y + 142} text={after ? "Fixed" : "180° off"} size={24} color="#B9CCDF" weight={650} anchor="start" />
      <clipPath id={`ba-clip-${kind}`}>
        <rect x={x + w - imgW - 22} y={y + 20} width={imgW} height={imgH} rx="12" />
      </clipPath>
      <filter id={`ba-blur-${kind}`} x="-30%" y="-20%" width="160%" height="140%">
        <feGaussianBlur stdDeviation={after ? 0 : 3.4} />
      </filter>
      <g clipPath={`url(#ba-clip-${kind})`}>
        <rect x={x + w - imgW - 22} y={y + 20} width={imgW} height={imgH} fill="#142538" />
        <g filter={`url(#ba-blur-${kind})`}>
          <g transform={`rotate(${after ? 0 : 180} ${x + w - imgW / 2 - 22} ${y + 20 + imgH / 2})`}>
            <svg x={x + w - imgW - 22} y={y + 20} width={imgW} height={imgH} viewBox="0 0 300 560" preserveAspectRatio="xMidYMid slice">
              <RocketContent t={after ? 0.42 : 0.42} frame={frame} />
            </svg>
          </g>
        </g>
        <rect x={x + w - imgW - 22} y={y + 20} width={imgW} height={imgH} fill="#FFE8BD" opacity="0.06" />
      </g>
      <rect x={x + w - imgW - 22} y={y + 20} width={imgW} height={imgH} rx="12" fill="none" stroke={accent} strokeWidth="3" opacity="0.65" />
      {after ? (
        <g>
          <circle cx={x + w - 22} cy={y + 22} r="21" fill={C.teal} stroke="#06111C" strokeWidth="4" />
          <path d={`M ${x + w - 32} ${y + 22} l 7 8 l 13 -16`} stroke="#06111C" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ) : null}
    </g>
  );
};

export const MiniCheck: React.FC<{
  readonly cx: number;
  readonly cy: number;
  readonly r?: number;
  readonly opacity?: number;
  readonly color?: string;
}> = ({ cx, cy, r = 28, opacity = 1, color = C.teal }) => (
  <g opacity={opacity}>
    <circle cx={cx} cy={cy} r={r} fill={color} stroke="#04101A" strokeWidth="5" />
    <path d={`M ${cx - r * 0.42} ${cy} l ${r * 0.3} ${r * 0.32} l ${r * 0.56} ${-r * 0.64}`} stroke="#04101A" strokeWidth={r * 0.22} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

export const BigStepBadge: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly num: number;
  readonly opacity?: number;
  readonly accent?: string;
}> = ({ x, y, num, opacity = 1, accent = C.amber }) => (
  <g opacity={opacity}>
    <circle cx={x} cy={y} r="32" fill={accent} stroke="#07111C" strokeWidth="5" />
    <TextLabel x={x} y={y + 13} text={String(num)} size={38} color="#07111C" weight={900} font={DISPLAY_FONT} />
  </g>
);

export const PanelCard: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly fill?: string;
  readonly stroke?: string;
  readonly radius?: number;
  readonly opacity?: number;
}> = ({ x, y, w, h, fill = "#081727", stroke = "#3B6180", radius = 28, opacity = 1 }) => (
  <g opacity={opacity}>
    <rect x={x + 6} y={y + 8} width={w} height={h} rx={radius} fill="#02060D" opacity="0.45" />
    <path d={roundedRect(x, y, w, h, radius)} fill={fill} opacity="0.92" stroke={stroke} strokeWidth="3" />
  </g>
);

export const SoftVignette: React.FC<{ readonly opacity?: number }> = ({ opacity = 1 }) => (
  <g opacity={opacity}>
    <rect x="0" y="0" width="1080" height="120" fill="url(#sb-top-scrim)" opacity="0.55" />
    <rect x="0" y="1730" width="1080" height="190" fill="url(#sb-bottom-scrim)" opacity="0.75" />
    <rect x="0" y="0" width="36" height="1920" fill="#03070E" opacity="0.24" />
    <rect x="1044" y="0" width="36" height="1920" fill="#03070E" opacity="0.24" />
  </g>
);
