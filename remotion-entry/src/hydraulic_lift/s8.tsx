import React from "react";
import { useCurrentFrame } from "remotion";
import { BlueprintBg, ForceArrow, SceneHeader, Sparkle, Tag } from "./art";
import { C, FONT_STACK, pop, ramp } from "./theme";

const RT = FONT_STACK;

const CHAMBER =
  "M 190 650 Q 190 630 210 630 L 310 630 Q 330 630 330 650 L 330 890 Q 330 910 350 910 L 640 910 Q 660 910 660 890 L 660 610 Q 660 590 680 590 L 910 590 Q 930 590 930 610 L 930 915 Q 930 990 855 990 L 265 990 Q 190 990 190 915 Z";

const ROUTE: [number, number][][] = [
  [
    [260, 708],
    [260, 950],
  ],
  [
    [260, 950],
    [795, 950],
  ],
  [
    [795, 950],
    [795, 700],
  ],
];
const ROUTE_LEN = ROUTE.reduce(
  (sum, [a, b]) => sum + Math.hypot(b[0] - a[0], b[1] - a[1]),
  0,
);
const routePoint = (uRaw: number): [number, number] => {
  let d = (((uRaw % 1) + 1) % 1) * ROUTE_LEN;
  for (const [a, b] of ROUTE) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d <= len) {
      const k = d / len;
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    }
    d -= len;
  }
  return [795, 700];
};

const FluidParticles: React.FC<{ frame: number; opacity: number }> = ({ frame, opacity }) => (
  <g opacity={opacity}>
    {Array.from({ length: 16 }, (_, i) => {
      const [x, y] = routePoint(i / 16 + frame * 0.0045);
      const r = 4 + (i % 3) * 1.6;
      return (
        <g key={i}>
          <circle cx={x} cy={y} r={r * 2.2} fill={C.cyanSoft} opacity={0.13} />
          <circle cx={x} cy={y} r={r} fill="#E9FCFF" opacity={0.85} />
          <circle cx={x - r * 0.3} cy={y - r * 0.3} r={r * 0.35} fill="#FFFFFF" />
        </g>
      );
    })}
  </g>
);

const PistonPlate: React.FC<{ x: number; y: number; w: number; h?: number }> = ({ x, y, w, h = 28 }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx={10} fill="url(#hlMetal)" stroke={C.inkLine} strokeWidth={5} />
    <rect x={x + 12} y={y + 5} width={w - 24} height={6} rx={3} fill="#FFFFFF" opacity={0.55} />
    {[x + 16, x + w - 16].map((cx) => (
      <circle key={cx} cx={cx} cy={y + h / 2} r={4} fill={C.inkLine} opacity={0.65} />
    ))}
  </g>
);

export const S8Pascal: React.FC = () => {
  const f = useCurrentFrame();
  const inP = ramp(f, 0, 18);
  const cardP = pop(f, 4, 18);
  const formulaP = ramp(f, 12, 32);
  const eqTag = pop(f, 72, 14);
  const bottomP = pop(f, 104, 16);
  const pressurePulse = 0.5 + 0.5 * Math.sin(f / 7);
  const pistonBob = Math.sin(f / 7) * 3;

  return (
    <g>
      <BlueprintBg frame={f} />
      <SceneHeader n="08" title="PASCAL'S LAW" dark />

      {/* formula card */}
      <g opacity={cardP} transform={`translate(540 ${344 - (1 - cardP) * 26}) scale(${0.9 + 0.1 * cardP})`}>
        <rect x={-450} y={-102} width={900} height={204} rx={32} fill="#0F2542" stroke={C.cyan} strokeWidth={5} />
        <rect x={-450} y={-102} width={900} height={204} rx={32} fill="url(#hlGlowCyan)" opacity={0.22} />
        <text x={0} y={-62} textAnchor="middle" fontFamily={RT} fontWeight={600} fontSize={22} fill={C.cyanSoft} letterSpacing={3}>
          PRESSURE IN A CONFINED LIQUID
        </text>
        <text x={-18} y={20} textAnchor="middle" fontFamily={RT} fontWeight={700} fontSize={94} fill="#FFFFFF" letterSpacing={3}>
          P = F / A
        </text>
        <path d="M -260 44 L 260 44" stroke={C.cyan} strokeWidth={4} strokeLinecap="round" opacity={formulaP * 0.75} />
        <text x={0} y={88} textAnchor="middle" fontFamily={RT} fontWeight={600} fontSize={25} fill={C.navyText} opacity={0.92}>
          PRESSURE = FORCE ÷ AREA
        </text>
        <g opacity={formulaP}>
          <Sparkle x={-366} y={-30} size={17} opacity={0.55 + 0.35 * Math.sin(f / 6)} rot={f * 2} color={C.cyanSoft} />
          <Sparkle x={374} y={22} size={21} opacity={0.55 + 0.35 * Math.sin(f / 7 + 1)} rot={-f * 2} color={C.cyanSoft} />
        </g>
      </g>

      <g opacity={inP} transform={`translate(0 ${(1 - inP) * 28})`}>
        {/* chamber */}
        <path d={CHAMBER} fill="#0D365C" opacity={0.55} transform="translate(5 8)" />
        <path d={CHAMBER} fill="url(#hlWaterH)" opacity={0.9} />
        <path d={CHAMBER} fill="url(#hlGlowCyan)" opacity={0.3} />
        <path d={CHAMBER} fill="none" stroke="#E9FBFF" strokeWidth={11} opacity={0.25} />
        <path d={CHAMBER} fill="none" stroke="#B8EEFF" strokeWidth={7} strokeLinejoin="round" />
        <path d="M 208 652 L 208 872" stroke="#FFFFFF" strokeWidth={9} strokeLinecap="round" opacity={0.3} />
        <path d="M 940 612 L 940 902" stroke="#E9FCFF" strokeWidth={8} strokeLinecap="round" opacity={0.25} />

        {/* glass measurement ticks on large arm */}
        {Array.from({ length: 6 }, (_, i) => (
          <line key={i} x1={700} x2={726} y1={920 - i * 44} y2={920 - i * 44} stroke={C.cyanSoft} strokeWidth={3.5} opacity={0.6} />
        ))}

        {/* pressure ripple waves from small piston */}
        {[0, 1, 2].map((i) => {
          const u = ((f / 48 + i / 3) % 1 + 1) % 1;
          const r = 26 + u * 170;
          return (
            <ellipse
              key={i}
              cx={260}
              cy={760}
              rx={r}
              ry={r * 0.6}
              fill="none"
              stroke={C.cyanSoft}
              strokeWidth={4}
              opacity={(1 - u) * 0.5}
            />
          );
        })}

        <FluidParticles frame={f} opacity={0.78 + 0.18 * pressurePulse} />

        {/* small piston (left) */}
        <PistonPlate x={194} y={676 + pistonBob} w={132} />
        <rect x={248} y={560} width={24} height={120 + pistonBob} rx={10} fill="url(#hlMetal)" stroke={C.inkLine} strokeWidth={4.5} />
        <ForceArrow x={260} y={516} length={124} direction="down" color={C.orange} opacity={0.95} />
        <g transform={`translate(304 598)`}>
          <rect x={0} y={-20} width={64} height={42} rx={13} fill="#0F2542" stroke={C.orange} strokeWidth={4} />
          <text x={32} y={10} textAnchor="middle" fontFamily={RT} fontWeight={700} fontSize={29} fill={C.orangeLight}>
            F
          </text>
        </g>

        {/* large piston (right) */}
        <PistonPlate x={664} y={646 - pistonBob} w={262} />
        <ForceArrow x={795} y={642 - pistonBob} length={124} direction="up" color={C.yellow} opacity={0.95} />
        <g transform={`translate(862 590)`}>
          <rect x={0} y={-20} width={64} height={42} rx={13} fill="#0F2542" stroke={C.yellow} strokeWidth={4} />
          <text x={32} y={10} textAnchor="middle" fontFamily={RT} fontWeight={700} fontSize={29} fill={C.yellow}>
            F
          </text>
        </g>

        <Tag x={260} y={482} text="SMALL PISTON" tone="orange" fontSize={25} />
        <Tag x={795} y={482} text="LARGE PISTON" tone="yellow" fontSize={25} />

        {/* equal pressure badge between the two arms */}
        <g opacity={eqTag} transform={`translate(540 ${846}) scale(${0.86 + 0.14 * eqTag})`}>
          <Tag x={0} y={0} text="EQUAL PRESSURE" tone="night" fontSize={27} />
        </g>
      </g>

      {/* closing explanation card */}
      <g opacity={bottomP} transform={`translate(540 ${1170 - (1 - bottomP) * 24})`}>
        <rect x={-440} y={-72} width={880} height={144} rx={30} fill="#0F2542" stroke={C.cyan} strokeWidth={5} />
        <text x={0} y={-18} textAnchor="middle" fontFamily={RT} fontWeight={700} fontSize={33} fill={C.navyText}>
          PRESSURE TRAVELS THROUGH THE WHOLE LIQUID
        </text>
        <text x={0} y={24} textAnchor="middle" fontFamily={RT} fontWeight={600} fontSize={25} fill={C.cyanSoft}>
          Same pressure at every point — that's Pascal's Law.
        </text>
        <circle cx={-392} cy={0} r={15} fill={C.cyan} opacity={0.85 + 0.15 * pressurePulse} />
      </g>

      <Sparkle x={120} y={344} size={16} opacity={0.4 + 0.35 * Math.sin(f / 6)} rot={f * 2} color={C.cyanSoft} />
      <Sparkle x={962} y={780} size={19} opacity={0.4 + 0.35 * Math.sin(f / 7 + 1)} rot={-f * 2} color={C.cyanSoft} />
      <Sparkle x={140} y={1090} size={14} opacity={0.3 + 0.3 * Math.sin(f / 5)} rot={f * 3} color={C.cyanSoft} />
    </g>
  );
};
