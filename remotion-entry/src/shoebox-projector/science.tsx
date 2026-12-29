import React from "react";
import {
  blurStdDeviation,
  FOCUS_U,
  LENS_F,
  OBJECT_HALF_HEIGHT,
  WALL_V,
  wallRayHeight,
} from "./optics";
import { C, clamp, DISPLAY_FONT, lerp, polar, STAGE_FONT } from "./theme";
import { RocketContent, TextLabel } from "./room";

export const SCI = {
  axisY: 1040,
  lensX: 480,
  wallX: 960,
  f: LENS_F,
  wallV: WALL_V,
} as const;

type Pt = { readonly x: number; readonly y: number };

export const ScienceBackground: React.FC<{
  readonly kicker?: string;
  readonly title?: string;
  readonly subtitle?: string;
  readonly frame?: number;
  readonly accent?: string;
  readonly titleSize?: number;
}> = ({ kicker = "OPTICS LAB", title = "How the lens works", subtitle, frame = 0, accent = C.cyan, titleSize = 64 }) => (
  <g>
    <rect x="0" y="0" width="1080" height="1920" fill="url(#sb-science)" />
    <rect x="0" y="0" width="1080" height="1920" fill="url(#sb-grid)" opacity="0.55" />
    <ellipse cx="540" cy="1020" rx="620" ry="620" fill="url(#sb-science-glow)" />
    {Array.from({ length: 16 }, (_, i) => (
      <circle key={i} cx={60 + ((i * 173) % 960)} cy={70 + ((i * 257) % 1740)} r={1.4 + (i % 3)} fill="#8FE9FF" opacity={0.18 + 0.2 * Math.abs(Math.sin(frame * 0.04 + i))} />
    ))}
    {/* blueprint frame */}
    <g opacity="0.5" stroke={accent} fill="none">
      <path d="M 42 42 H 146 M 42 42 V 146 M 1038 42 H 934 M 1038 42 V 146 M 42 1878 H 146 M 42 1878 V 1774 M 1038 1878 H 934 M 1038 1878 V 1774" strokeWidth="5" />
      <circle cx="540" cy="960" r="452" strokeWidth="2" strokeDasharray="3 14" opacity="0.45" />
      <circle cx="540" cy="960" r="388" strokeWidth="1.5" opacity="0.3" />
    </g>
    <TextLabel x={82} y={118} text={kicker.toUpperCase()} size={26} color={accent} weight={800} anchor="start" letterSpacing={6} />
    <TextLabel x={82} y={196} text={title} size={titleSize} color={C.cream} weight={900} anchor="start" font={DISPLAY_FONT} />
    {subtitle ? (
      <TextLabel x={82} y={252} text={subtitle} size={32} color="#C6D8EA" weight={650} anchor="start" />
    ) : null}
    <path d={`M 82 ${subtitle ? 280 : 228} H 420`} stroke={accent} strokeWidth="5" />
    <path d={`M 438 ${subtitle ? 280 : 228} H 998`} stroke="#3B6180" strokeWidth="3" strokeDasharray="10 10" />
  </g>
);

export const LensProfile: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly height: number;
  readonly width: number;
  readonly opacity?: number;
  readonly glow?: number;
}> = ({ x, y, height, width, opacity = 1, glow = 0.6 }) => {
  const h2 = height / 2;
  const w2 = width / 2;
  const path = `M ${x} ${y - h2} Q ${x - w2 * 1.55} ${y} ${x} ${y + h2} Q ${x + w2 * 1.55} ${y} ${x} ${y - h2} Z`;
  return (
    <g opacity={opacity}>
      <ellipse cx={x} cy={y} rx={width * 1.25} ry={height * 0.52} fill="#5BD8FF" opacity={glow * 0.14} />
      <path d={path} fill="url(#sb-lens-profile)" stroke="#D7FAFF" strokeWidth="5" />
      <path d={`M ${x - 5} ${y - h2 * 0.66} Q ${x - w2 * 0.64} ${y - h2 * 0.1} ${x - 4} ${y + h2 * 0.24}`} stroke="#FFFFFF" strokeWidth="7" fill="none" strokeLinecap="round" opacity="0.72" />
      <path d={`M ${x + 6} ${y + h2 * 0.12} Q ${x + w2 * 0.56} ${y + h2 * 0.44} ${x + 2} ${y + h2 * 0.68}`} stroke="#E9FDFF" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.42" />
      <path d={`M ${x} ${y - h2 - 14} V ${y - h2 + 6} M ${x} ${y + h2 - 6} V ${y + h2 + 14}`} stroke="#A9D9E8" strokeWidth="4" strokeLinecap="round" />
      <path d={`M ${x} ${y - h2} V ${y + h2}`} stroke="#DFFAFF" strokeWidth="1.5" strokeDasharray="4 8" opacity="0.55" />
    </g>
  );
};

const pointOnPolyline = (points: readonly Pt[], progress: number): Pt => {
  const p = clamp(progress);
  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const l = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    lengths.push(l);
    total += l;
  }
  let remaining = p * total;
  for (let i = 1; i < points.length; i += 1) {
    const l = lengths[i - 1];
    if (remaining <= l || i === points.length - 1) {
      const k = l > 0 ? clamp(remaining / l) : 0;
      return {
        x: lerp(points[i - 1].x, points[i].x, k),
        y: lerp(points[i - 1].y, points[i].y, k),
      };
    }
    remaining -= l;
  }
  return points[points.length - 1];
};

export const RayPath: React.FC<{
  readonly points: readonly Pt[];
  readonly color: string;
  readonly progress: number;
  readonly width?: number;
  readonly head?: boolean;
  readonly dashed?: boolean;
  readonly opacity?: number;
}> = ({ points, color, progress, width = 7, head = true, dashed = false, opacity = 1 }) => {
  const p = clamp(progress);
  if (p <= 0.002) return null;
  const d = points.map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x} ${pt.y}`).join(" ");
  const tip = pointOnPolyline(points, p);
  return (
    <g opacity={opacity}>
      <path d={d} stroke={color} strokeWidth={width + 10} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.16} pathLength={1} strokeDasharray={`${p} 1.2`} />
      <path
        d={d}
        stroke={color}
        strokeWidth={width}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        strokeDasharray={`${p} 1.2`}
        strokeDashoffset={0}
      />
      {dashed ? (
        <path d={d} stroke="#FFFFFF" strokeWidth={width * 0.28} fill="none" strokeLinecap="round" strokeDasharray="8 12" opacity={0.65 * p} />
      ) : null}
      {head && p < 0.995 ? (
        <>
          <circle cx={tip.x} cy={tip.y} r={width * 1.75} fill={color} opacity={0.24} />
          <circle cx={tip.x} cy={tip.y} r={width * 0.8} fill="#FFFFFF" />
        </>
      ) : null}
    </g>
  );
};

export const ScienceDiagram: React.FC<{
  readonly frame: number;
  readonly u?: number;
  readonly rocketT?: number;
  readonly showTopParallel?: number;
  readonly showTopCenter?: number;
  readonly showBottomParallel?: number;
  readonly showBottomCenter?: number;
  readonly showImage?: number;
  readonly imageInverted?: boolean;
  readonly showObject?: boolean;
  readonly showDistances?: boolean;
  readonly showFocalLabels?: boolean;
  readonly showAxis?: boolean;
  readonly showLensLabel?: boolean;
  readonly showRayLegend?: boolean;
  readonly showImageLabel?: boolean;
  readonly showFormula?: boolean;
  readonly labelsOpacity?: number;
  readonly id?: string;
  readonly blurOverride?: number;
  readonly imageHalo?: number;
  readonly dimOther?: number;
}> = ({
  frame,
  u = FOCUS_U,
  rocketT = 0.28,
  showTopParallel = 0,
  showTopCenter = 0,
  showBottomParallel = 0,
  showBottomCenter = 0,
  showImage = 0,
  imageInverted = true,
  showObject = true,
  showDistances = false,
  showFocalLabels = true,
  showAxis = true,
  showLensLabel = false,
  showRayLegend = false,
  showImageLabel = false,
  showFormula = false,
  labelsOpacity = 1,
  id = "sci",
  blurOverride,
  imageHalo = 0.8,
  dimOther = 0,
}) => {
  const { axisY, lensX, wallX, f, wallV } = SCI;
  const h = OBJECT_HALF_HEIGHT;
  const objectX = lensX - u;
  const blur = blurOverride ?? blurStdDeviation(u, h);
  const topY = axisY - h;
  const bottomY = axisY + h;
  const wallTopParallel = axisY - wallRayHeight(u, h, "parallel", wallV); // screen coord
  const wallTopCenter = axisY - wallRayHeight(u, h, "center", wallV);
  const wallBottomParallel = axisY - wallRayHeight(u, -h, "parallel", wallV);
  const wallBottomCenter = axisY - wallRayHeight(u, -h, "center", wallV);
  const farF = { x: lensX + f, y: axisY };
  const nearF = { x: lensX - f, y: axisY };
  const center = { x: lensX, y: axisY };
  const topPts: Pt[] = [
    { x: objectX, y: topY },
    { x: lensX, y: topY },
    farF,
    { x: wallX, y: wallTopParallel },
  ];
  const topCenterPts: Pt[] = [
    { x: objectX, y: topY },
    center,
    { x: wallX, y: wallTopCenter },
  ];
  const bottomPts: Pt[] = [
    { x: objectX, y: bottomY },
    { x: lensX, y: bottomY },
    farF,
    { x: wallX, y: wallBottomParallel },
  ];
  const bottomCenterPts: Pt[] = [
    { x: objectX, y: bottomY },
    center,
    { x: wallX, y: wallBottomCenter },
  ];
  const imgX = wallX - 148;
  const imgY = axisY - 114;
  const imgW = 126;
  const imgH = 228;
  const blurId = `sb-sci-blur-${id}`;
  const clipId = `sb-sci-img-${id}`;
  return (
    <g>
      {dimOther > 0 ? <rect x="0" y="260" width="1080" height="1220" fill="#06111F" opacity={dimOther * 0.35} /> : null}

      {/* projection wall */}
      <g>
        <rect x={wallX + 12} y={axisY - 400} width="38" height="800" rx="8" fill="#E9DDC9" stroke="#8A7A67" strokeWidth="5" />
        <rect x={wallX + 12} y={axisY - 400} width="38" height="800" rx="8" fill="none" stroke="#FFF8EA" strokeWidth="2" opacity="0.6" />
        <path d={`M ${wallX + 31} ${axisY - 360} V ${axisY + 360}`} stroke="#C9BBA8" strokeWidth="3" strokeDasharray="8 12" opacity="0.6" />
        <ellipse cx={imgX + imgW / 2} cy={axisY} rx={imgW * 1.2} ry={imgH * 0.72} fill="url(#sb-proj-halo)" opacity={imageHalo} />
        {showImage > 0.01 ? (
          <>
            <defs>
              <clipPath id={clipId}>
                <rect x={imgX} y={imgY} width={imgW} height={imgH} rx="14" />
              </clipPath>
              <filter id={blurId} x="-30%" y="-15%" width="160%" height="130%">
                <feGaussianBlur stdDeviation={blur} />
              </filter>
            </defs>
            <g opacity={showImage} filter={blur > 0.05 ? `url(#${blurId})` : undefined}>
              <g clipPath={`url(#${clipId})`}>
                <g transform={`rotate(${imageInverted ? 180 : 0} ${imgX + imgW / 2} ${axisY})`}>
                  <svg x={imgX} y={imgY} width={imgW} height={imgH} viewBox="0 0 300 560" preserveAspectRatio="xMidYMid slice">
                    <RocketContent t={rocketT} frame={frame} />
                  </svg>
                </g>
                <rect x={imgX} y={imgY} width={imgW} height={imgH} fill="#FFE9BF" opacity="0.06" />
                <rect x={imgX} y={imgY} width={imgW} height={imgH} fill="#000000" opacity="0.12" />
              </g>
              <rect x={imgX} y={imgY} width={imgW} height={imgH} rx="14" fill="none" stroke="#FFE8BE" strokeWidth="3" opacity="0.35" />
            </g>
          </>
        ) : null}
        <TextLabel x={wallX + 31} y={axisY + 438} text="WALL" size={22} color="#9DB7CF" weight={800} letterSpacing={4} />
      </g>

      {/* optical axis */}
      {showAxis ? (
        <g opacity={labelsOpacity}>
          <path d={`M 84 ${axisY} H ${wallX + 74}`} stroke="#D7E6FF" strokeWidth="3.5" strokeDasharray="16 12" opacity="0.58" />
          <path d={`M ${wallX + 64} ${axisY - 11} L ${wallX + 84} ${axisY} L ${wallX + 64} ${axisY + 11}`} stroke="#D7E6FF" strokeWidth="3.5" fill="none" opacity="0.7" />
          <TextLabel x={92} y={axisY - 22} text="Optical axis" size={26} color="#B9CCDF" weight={700} anchor="start" opacity={0.85} />
        </g>
      ) : null}

      {/* focal points */}
      <g opacity={labelsOpacity}>
        {[nearF, farF].map((fp, i) => (
          <g key={i}>
            <circle cx={fp.x} cy={fp.y} r="15" fill="#0C1D31" stroke={C.gold} strokeWidth="4" />
            <circle cx={fp.x} cy={fp.y} r="7" fill={C.gold} />
            {showFocalLabels ? (
              <TextLabel x={fp.x} y={fp.y + 56} text={i === 0 ? "F" : "F′"} size={34} color={C.gold} weight={900} />
            ) : null}
          </g>
        ))}
      </g>

      {/* phone / object */}
      {showObject ? (
        <g>
          <ellipse cx={objectX - 22} cy={axisY + 86} rx="42" ry="10" fill="#02060D" opacity="0.5" />
          <rect x={objectX - 50} y={axisY - 78} width="58" height="156" rx="14" fill="#101B2C" stroke="#050A12" strokeWidth="5" />
          <rect x={objectX - 44} y={axisY - 70} width="44" height="140" rx="8" fill="#07111F" />
          <clipPath id={`sb-sci-phone-${id}`}>
            <rect x={objectX - 42} y={axisY - 68} width="40" height="136" rx="7" />
          </clipPath>
          <g clipPath={`url(#sb-sci-phone-${id})`}>
            <svg x={objectX - 42} y={axisY - 68} width="40" height="136" viewBox="0 0 300 560" preserveAspectRatio="xMidYMid slice">
              <RocketContent t={rocketT} frame={frame} />
            </svg>
          </g>
          <rect x={objectX - 3} y={axisY - 56} width="6" height="112" rx="3" fill="#7BE6FF" opacity="0.55" />
          <circle cx={objectX} cy={topY} r="7" fill={C.orange} stroke="#FFF3DE" strokeWidth="2" />
          <circle cx={objectX} cy={bottomY} r="7" fill={C.cyan} stroke="#FFF3DE" strokeWidth="2" />
          {showAxis ? (
            <path d={`M ${objectX + 8} ${topY} v 22 M ${objectX + 8} ${bottomY} v -22`} stroke="#FFFFFF" strokeWidth="3" opacity="0.8" />
          ) : null}
        </g>
      ) : null}

      {/* lens */}
      <LensProfile x={lensX} y={axisY} height={300} width={46} glow={0.7} />
      {showLensLabel ? (
        <g opacity={labelsOpacity}>
          <path d={`M ${lensX + 26} ${axisY - 142} L ${lensX + 94} ${axisY - 214} H ${lensX + 220}`} stroke={C.cyan} strokeWidth="3.5" fill="none" />
          <circle cx={lensX + 94} cy={axisY - 214} r="6" fill={C.cyan} />
          <TextLabel x={lensX + 236} y={axisY - 203} text="Convex Lens" size={34} color={C.cream} weight={850} anchor="start" />
        </g>
      ) : null}

      {/* rays */}
      <RayPath points={topPts} color={C.orange} progress={showTopParallel} width={8} />
      <RayPath points={topCenterPts} color="#FFD27D" progress={showTopCenter} width={6} />
      <RayPath points={bottomPts} color={C.cyan} progress={showBottomParallel} width={8} />
      <RayPath points={bottomCenterPts} color="#9BEAFF" progress={showBottomCenter} width={6} />

      {/* wall hit markers */}
      {showTopParallel > 0.99 ? <circle cx={wallX} cy={wallTopParallel} r="11" fill="none" stroke={C.orange} strokeWidth="4" /> : null}
      {showTopCenter > 0.99 ? <circle cx={wallX} cy={wallTopCenter} r="7" fill={C.orange} /> : null}
      {showBottomParallel > 0.99 ? <circle cx={wallX} cy={wallBottomParallel} r="11" fill="none" stroke={C.cyan} strokeWidth="4" /> : null}
      {showBottomCenter > 0.99 ? <circle cx={wallX} cy={wallBottomCenter} r="7" fill={C.cyan} /> : null}

      {/* distance brackets */}
      {showDistances ? (
        <g opacity={labelsOpacity}>
          <path d={`M ${objectX} ${axisY + 224} V ${axisY + 258} M ${lensX} ${axisY + 224} V ${axisY + 258} M ${objectX} ${axisY + 242} H ${lensX}`} stroke={C.orange} strokeWidth="4" />
          <path d={`M ${objectX + 12} ${axisY + 232} L ${objectX} ${axisY + 242} L ${objectX + 12} ${axisY + 252} M ${lensX - 12} ${axisY + 232} L ${lensX} ${axisY + 242} L ${lensX - 12} ${axisY + 252}`} stroke={C.orange} strokeWidth="4" fill="none" />
          <rect x={(objectX + lensX) / 2 - 96} y={axisY + 220} width="192" height="46" rx="23" fill="#081727" stroke="#573C2A" strokeWidth="2" />
          <TextLabel x={(objectX + lensX) / 2} y={axisY + 252} text={`u = ${Math.round(u)} px`} size={30} color="#FFD0A0" weight={800} />
          <path d={`M ${lensX} ${axisY + 292} V ${axisY + 326} M ${wallX} ${axisY + 292} V ${axisY + 326} M ${lensX} ${axisY + 310} H ${wallX}`} stroke={C.cyan} strokeWidth="4" />
          <path d={`M ${lensX + 12} ${axisY + 300} L ${lensX} ${axisY + 310} L ${lensX + 12} ${axisY + 320} M ${wallX - 12} ${axisY + 300} L ${wallX} ${axisY + 310} L ${wallX - 12} ${axisY + 320}`} stroke={C.cyan} strokeWidth="4" fill="none" />
          <rect x={(lensX + wallX) / 2 - 96} y={axisY + 288} width="192" height="46" rx="23" fill="#081727" stroke="#24465B" strokeWidth="2" />
          <TextLabel x={(lensX + wallX) / 2} y={axisY + 320} text={`v = ${wallV} px`} size={30} color="#B8F1FF" weight={800} />
        </g>
      ) : null}

      {showRayLegend ? (
        <g opacity={labelsOpacity}>
          <rect x="78" y="1352" width="420" height="88" rx="22" fill="#081727" opacity="0.9" stroke="#34526C" strokeWidth="3" />
          <path d="M 112 1396 H 176" stroke={C.orange} strokeWidth="8" strokeLinecap="round" />
          <TextLabel x={194} y={1406} text="Top of image" size={28} color={C.cream} weight={750} anchor="start" />
          <path d="M 388 1396 H 452" stroke={C.cyan} strokeWidth="8" strokeLinecap="round" />
          <TextLabel x={466} y={1406} text="Bottom" size={28} color={C.cream} weight={750} anchor="start" />
        </g>
      ) : null}

      {showImageLabel ? (
        <g opacity={labelsOpacity}>
          <path d={`M ${imgX + imgW / 2} ${axisY + 152} V ${axisY + 190}`} stroke={C.amber} strokeWidth="4" />
          <rect x={imgX - 128} y={axisY + 190} width="352" height="62" rx="31" fill="#081727" stroke={C.amber} strokeWidth="3" />
          <TextLabel x={imgX + 48} y={axisY + 230} text="Real Inverted Image" size={30} color={C.cream} weight={850} />
        </g>
      ) : null}

      {showFormula ? (
        <g opacity={labelsOpacity}>
          <rect x="186" y="1480" width="708" height="190" rx="30" fill="#081727" opacity="0.92" stroke="#3B6180" strokeWidth="3" />
          <TextLabel x={540} y={1540} text="THIN LENS EQUATION" size={24} color={C.cyan} weight={800} letterSpacing={5} />
          <TextLabel x={540} y={1618} text="1/f  =  1/u  +  1/v" size={70} color={C.cream} weight={850} font={DISPLAY_FONT} />
          <TextLabel x={540} y={1660} text="f = 120   ·   u = 160   ·   v = 480   ·   m = v/u = 3×" size={26} color="#B9CCDF" weight={650} />
        </g>
      ) : null}

      {/* subtle corner index */}
      <TextLabel x={996} y={1880} text={`FIG. ${id.toUpperCase()}`} size={20} color="#5E88A6" weight={700} anchor="end" letterSpacing={3} opacity={0.8} />
    </g>
  );
};

export const LensCloseup: React.FC<{
  readonly frame: number;
  readonly rayProgress: number;
  readonly lensX?: number;
  readonly axisY?: number;
  readonly focalX?: number;
  readonly focalReveal?: number;
  readonly labelReveal?: number;
}> = ({ frame, rayProgress, lensX = 372, axisY = 1030, focalX = 748, focalReveal = 1, labelReveal = 1 }) => {
  const lensTop = axisY - 350;
  const lensBottom = axisY + 350;
  const lensW = 150;
  const lensPath = `M ${lensX} ${lensTop} Q ${lensX - lensW} ${axisY} ${lensX} ${lensBottom} Q ${lensX + lensW} ${axisY} ${lensX} ${lensTop} Z`;
  const offsets = [-250, -125, 0, 125, 250];
  const colors = [C.orange, "#FFD27D", C.cyan, "#9BEAFF", C.orange];
  return (
    <g>
      {/* axis */}
      <path d={`M 52 ${axisY} H 1024`} stroke="#D7E6FF" strokeWidth="3.5" strokeDasharray="16 12" opacity="0.5" />
      <TextLabel x={540} y={axisY + 6} text="" />
      {/* lens body */}
      <ellipse cx={lensX} cy={axisY} rx={lensW * 1.2} ry={lensBottom - lensTop} fill="#5BD8FF" opacity="0.08" />
      <ellipse cx={lensX} cy={axisY} rx={lensW * 1.5} ry={lensBottom - lensTop + 50} fill="none" stroke="#5BD8FF" strokeWidth="2" strokeDasharray="6 14" opacity="0.25" />
      <path d={lensPath} fill="url(#sb-lens-profile)" stroke="#D7FAFF" strokeWidth="7" />
      <path d={`M ${lensX - 18} ${axisY - 238} Q ${lensX - 100} ${axisY - 70} ${lensX - 16} ${axisY + 34}`} stroke="#FFFFFF" strokeWidth="16" fill="none" strokeLinecap="round" opacity="0.68" />
      <path d={`M ${lensX + 24} ${axisY + 60} Q ${lensX + 88} ${axisY + 168} ${lensX + 6} ${axisY + 242}`} stroke="#E9FDFF" strokeWidth="9" fill="none" strokeLinecap="round" opacity="0.4" />
      <path d={`M ${lensX} ${axisY - 360} V ${axisY + 360}`} stroke="#DFFAFF" strokeWidth="2" strokeDasharray="5 10" opacity="0.55" />
      {/* parallel rays */}
      {offsets.map((dy, i) => {
        const y = axisY + dy;
        const afterX = 1024;
        const afterY = axisY - (dy * (afterX - focalX)) / (focalX - lensX);
        const pts: Pt[] = [
          { x: 62, y },
          { x: lensX, y },
          { x: focalX, y: axisY },
          { x: afterX, y: afterY },
        ];
        const delay = i * 0.06;
        const p = clamp((rayProgress - delay) / (1 - 4 * 0.06));
        return <RayPath key={i} points={pts} color={colors[i]} progress={p} width={i === 2 ? 6 : 8} head={p < 0.995 && p > 0.01} opacity={0.95} />;
      })}
      {/* focal point */}
      <g opacity={focalReveal}>
        <circle cx={focalX} cy={axisY} r={22 + 5 * Math.sin(frame * 0.18)} fill="none" stroke={C.gold} strokeWidth="4" opacity="0.5" />
        <circle cx={focalX} cy={axisY} r="15" fill="#0C1D31" stroke={C.gold} strokeWidth="5" />
        <circle cx={focalX} cy={axisY} r="7" fill={C.gold} />
        <path d={`M ${focalX + 20} ${axisY - 16} L ${focalX + 90} ${axisY - 92} H ${focalX + 180}`} stroke={C.gold} strokeWidth="4" fill="none" />
        <TextLabel x={focalX + 96} y={axisY - 106} text="Focal Point" size={38} color={C.cream} weight={850} anchor="start" />
        <TextLabel x={focalX + 96} y={axisY - 68} text="rays meet here" size={25} color="#C6D8EA" weight={650} anchor="start" />
      </g>
      {/* lens label */}
      <g opacity={labelReveal}>
        <path d={`M ${lensX + 60} ${axisY - 250} L ${lensX + 150} ${axisY - 322} H ${lensX + 286}`} stroke={C.cyan} strokeWidth="4" fill="none" />
        <TextLabel x={lensX + 150} y={axisY - 334} text="Convex Lens" size={42} color={C.cream} weight={900} anchor="start" font={DISPLAY_FONT} />
        <TextLabel x={lensX + 150} y={axisY - 288} text="curves outward · converges light" size={25} color="#B9CCDF" weight={650} anchor="start" />
      </g>
      <TextLabel x={84} y={axisY + 300} text="PARALLEL RAYS" size={24} color={C.cyan} weight={800} anchor="start" letterSpacing={4} opacity={clamp(rayProgress * 2)} />
      <path d={`M 84 ${axisY - 300} V ${axisY + 270}`} stroke="#3B6180" strokeWidth="4" strokeDasharray="4 10" />
    </g>
  );
};

/** Small labelled equation/result badge used in the recap and focus shots. */
export const FormulaBadge: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly w?: number;
  readonly h?: number;
  readonly kicker?: string;
  readonly formula: string;
  readonly detail?: string;
  readonly accent?: string;
  readonly opacity?: number;
}> = ({ x, y, w = 660, h = 140, kicker, formula, detail, accent = C.cyan, opacity = 1 }) => (
  <g opacity={opacity}>
    <rect x={x} y={y} width={w} height={h} rx="28" fill="#071525" opacity="0.92" stroke={accent} strokeWidth="3" />
    {kicker ? <TextLabel x={x + 34} y={y + 40} text={kicker.toUpperCase()} size={22} color={accent} weight={800} anchor="start" letterSpacing={4} /> : null}
    <TextLabel x={x + w / 2} y={y + (kicker ? 90 : 74)} text={formula} size={44} color={C.cream} weight={850} font={kicker ? STAGE_FONT : DISPLAY_FONT} />
    {detail ? <TextLabel x={x + w / 2} y={y + 124} text={detail} size={24} color="#B9CCDF" weight={650} /> : null}
  </g>
);

export const focusBlurForU = (u: number): number => blurStdDeviation(u, OBJECT_HALF_HEIGHT);
export const rayAngleDeg = (dy: number, dx: number): number => (Math.atan2(dy, dx) * 180) / Math.PI;
export const marker = (x: number, y: number, r: number, color: string) => polar(x, y, r, -90).x;
