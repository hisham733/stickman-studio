import React from "react";
import { useCurrentFrame } from "remotion";
import { CardboardBaseIso, CheckMark, Scissors, SceneHeader, Sparkle, Tag, WorkshopBg } from "./art";
import { C, FONT_STACK, clamp, easeOut, lerp, pop, ramp } from "./theme";

const RT = FONT_STACK;

const pointOnRect = (
  uRaw: number,
  x: number,
  y: number,
  w: number,
  h: number,
): { px: number; py: number; rot: number } => {
  const u = clamp(uRaw);
  if (u >= 1) return { px: x, py: y, rot: 0 };
  const per = 2 * (w + h);
  let d = u * per;
  if (d <= w) return { px: x + d, py: y, rot: 0 };
  d -= w;
  if (d <= h) return { px: x + w, py: y + d, rot: 90 };
  d -= h;
  if (d <= w) return { px: x + w - d, py: y + h, rot: 180 };
  d -= w;
  return { px: x, py: y + h - d, rot: 270 };
};

const PlatformBlank: React.FC<{ cx: number; cy: number; rot?: number; opacity?: number }> = ({
  cx,
  cy,
  rot = 0,
  opacity = 1,
}) => (
  <g transform={`translate(${cx} ${cy}) rotate(${rot})`} opacity={opacity} filter="url(#hlSoftShadow)">
    <rect x={-140} y={-67} width={280} height={158} rx={22} fill="url(#hlCardSideDark)" stroke={C.cardEdge} strokeWidth={5.5} />
    <rect x={-140} y={-79} width={280} height={150} rx={22} fill="url(#hlCardTop)" stroke={C.cardEdge} strokeWidth={5.5} />
    <rect x={-124} y={-65} width={248} height={122} rx={15} fill="none" stroke="#FFE2B8" strokeWidth={4} opacity={0.55} />
    <path d="M -90 -6 L -32 -6 M -32 -6 L -32 26 M 32 -6 L 90 -6 M -102 38 L 102 38" stroke={C.cardDeep} strokeWidth={5} opacity={0.28} strokeLinecap="round" />
    {[-110, 110].map((bx) => (
      <g key={bx}>
        <circle cx={bx} cy={-58} r={9} fill="url(#hlMetal)" stroke={C.cardDeep} strokeWidth={3.5} />
        <circle cx={bx} cy={-58} r={3.5} fill={C.cardDeep} />
        <circle cx={bx} cy={58} r={9} fill="url(#hlMetal)" stroke={C.cardDeep} strokeWidth={3.5} />
        <circle cx={bx} cy={58} r={3.5} fill={C.cardDeep} />
      </g>
    ))}
    <rect x={-22} y={16} width={44} height={18} rx={8} fill="none" stroke={C.cardDeep} strokeWidth={4.5} opacity={0.5} />
  </g>
);

const baseRect = { x: -365, y: -170, w: 500, h: 340 };
const platRect = { x: 200, y: -150, w: 150, h: 150 };
const rectPath = (r: { x: number; y: number; w: number; h: number }) =>
  `M ${r.x} ${r.y} H ${r.x + r.w} V ${r.y + r.h} H ${r.x} Z`;

export const S2Base: React.FC = () => {
  const f = useCurrentFrame();
  const sheetIn = easeOut(f, 0, 14);
  const sheetOp = ramp(f, 0, 8) * (1 - ramp(f, 90, 104));
  const cutB = ramp(f, 18, 58, false);
  const cutP = ramp(f, 64, 92, false);

  let scPx = 0;
  let scPy = 0;
  let scRot = 0;
  if (f < 62) {
    const p = pointOnRect(cutB, baseRect.x, baseRect.y, baseRect.w, baseRect.h);
    scPx = p.px;
    scPy = p.py;
    scRot = p.rot;
  } else if (f < 66) {
    const p0 = pointOnRect(1, baseRect.x, baseRect.y, baseRect.w, baseRect.h);
    const p1 = pointOnRect(0, platRect.x, platRect.y, platRect.w, platRect.h);
    const u = ramp(f, 62, 66);
    scPx = lerp(p0.px, p1.px, u);
    scPy = lerp(p0.py, p1.py, u) - Math.sin(u * Math.PI) * 26;
    scRot = lerp(270, 360, u);
  } else {
    const p = pointOnRect(cutP, platRect.x, platRect.y, platRect.w, platRect.h);
    scPx = p.px;
    scPy = p.py;
    scRot = p.rot;
  }
  const scOp = ramp(f, 8, 16) * (1 - ramp(f, 96, 108));

  const baseIn = ramp(f, 88, 102);
  const platIn = ramp(f, 86, 100);
  const baseLift = (1 - easeOut(f, 88, 112)) * 46;
  const platLift = (1 - easeOut(f, 86, 110)) * 40;
  const tagB = pop(f, 108, 14);
  const tagP = pop(f, 100, 14);
  const done = pop(f, 126, 14);

  return (
    <g>
      <WorkshopBg />
      <SceneHeader n="02" title="BUILD THE BASE" />

      {/* flat sheet being marked and cut */}
      <g transform={`translate(540 ${575 - (1 - sheetIn) * 60})`} opacity={sheetOp}>
        <g filter="url(#hlSoftShadow)">
          <rect x={-400} y={-216} width={800} height={470} rx={16} fill="url(#hlCardSideDark)" stroke={C.cardEdge} strokeWidth={5.5} />
          <rect x={-402} y={-227} width={792} height={456} rx={16} fill="url(#hlCardTop)" stroke={C.cardEdge} strokeWidth={5.5} />
          {Array.from({ length: 20 }, (_, i) => (
            <line key={i} x1={386} y1={-210 + i * 21} x2={390} y2={-199 + i * 21} stroke={C.cardDeep} strokeWidth={3.4} opacity={0.36} />
          ))}
          <path d="M -370 -190 Q -250 -202 -120 -190 M 60 196 Q 190 184 330 196" fill="none" stroke="#C28C55" strokeWidth={4} opacity={0.35} />
          <path d={rectPath(baseRect)} fill="none" stroke="#FFF7E8" strokeWidth={7} strokeDasharray="20 14" opacity={0.9} pathLength={1} />
          <path d={rectPath(baseRect)} fill="none" stroke="#6D411E" strokeWidth={8} pathLength={1} strokeDasharray={`${cutB} 1`} />
          <path d={rectPath(platRect)} fill="none" stroke="#FFF7E8" strokeWidth={7} strokeDasharray="18 13" opacity={0.9} pathLength={1} />
          <path d={rectPath(platRect)} fill="none" stroke="#6D411E" strokeWidth={8} pathLength={1} strokeDasharray={`${cutP} 1`} />
          <text x={-370} y={-196} fontFamily={RT} fontWeight={600} fontSize={22} fill="#8A5A2E" opacity={0.72} letterSpacing={1.5}>
            CARDBOARD SHEET
          </text>
          <text x={-360} y={145} fontFamily={RT} fontWeight={600} fontSize={19} fill="#FFF1DA" opacity={0.75}>
            STRONG BASE
          </text>
          <text x={216} y={-20} fontFamily={RT} fontWeight={600} fontSize={18} fill="#FFF1DA" opacity={0.75}>
            PLATFORM
          </text>
        </g>
        <Scissors x={scPx} y={scPy} rot={scRot} scale={0.72} open={0.55 + 0.35 * Math.sin(f / 2.4)} opacity={scOp} />
        {f > 20 && f < 100
          ? [0, 1].map((i) => (
              <Sparkle
                key={i}
                x={scPx + (i === 0 ? 52 : -40)}
                y={scPy + (i === 0 ? -42 : 36)}
                size={10}
                opacity={0.55 + 0.35 * Math.sin(f / 3 + i * 2)}
                rot={f * 8}
                color="#FFF3D6"
              />
            ))
          : null}
      </g>

      {/* finished strong base */}
      <g opacity={baseIn} transform={`translate(0 ${baseLift})`}>
        <CardboardBaseIso cx={488} cy={862} scale={0.93} label />
      </g>
      {/* finished small platform */}
      <PlatformBlank cx={818} cy={510 - platLift} rot={6} opacity={platIn} />

      <g opacity={tagP}>
        <Tag x={818} y={652} text="SMALL PLATFORM" tone="yellow" fontSize={30} scale={0.7 + 0.3 * tagP} />
      </g>
      <g opacity={tagB}>
        <Tag x={488} y={1042} text="STRONG BASE" tone="orange" fontSize={32} scale={0.7 + 0.3 * tagB} />
      </g>
      <g opacity={done}>
        <CheckMark x={648} y={1042} r={26} opacity={0.95} />
      </g>
      <Sparkle x={218} y={748} size={28} opacity={Math.sin(clamp((f - 104) / 32) * Math.PI) * 0.9} rot={f * 3} />
      <Sparkle x={920} y={690} size={24} opacity={Math.sin(clamp((f - 112) / 30) * Math.PI) * 0.9} rot={-f * 3} />
      <Sparkle x={790} y={470} size={20} opacity={Math.sin(clamp((f - 98) / 26) * Math.PI) * 0.8} rot={f * 2} />
    </g>
  );
};
