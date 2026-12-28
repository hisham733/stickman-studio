import React from "react";
import { Actor, Glyph } from "./art";
import { BIZ, type BizKind } from "./workflows";
import { C, FONT, clamp } from "./theme";

const ENV_SUB: Record<BizKind, string> = {
  restaurant: "ORDER & PAY",
  salon: "FRONT DESK",
  retail: "CHECKOUT",
  clinic: "RECEPTION",
  bank: "TELLER",
  car: "SERVICE DESK",
};

export const BizEnv: React.FC<{
  readonly p: string;
  readonly clipId: string;
  readonly kind: BizKind;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly frame: number;
  readonly staff: string;
  readonly customer: string;
  readonly customerDx?: number;
  readonly customerDy?: number;
  readonly staffPose?: string;
  readonly staffExpr?: string;
  readonly customerExpr?: string;
  readonly customerPose?: string;
  readonly customerMotion?: string;
  readonly customerMotionStart?: number;
  readonly customerMotionDuration?: number;
  readonly customerOpacity?: number;
  readonly staffOpacity?: number;
  readonly indexLabel?: string;
  readonly dim?: number;
  readonly hideCustomer?: boolean;
}> = ({
  p,
  clipId,
  kind,
  x,
  y,
  w,
  h,
  frame,
  staff,
  customer,
  customerDx = 0,
  customerDy = 0,
  staffPose = "point",
  staffExpr = "happy",
  customerExpr = "happy",
  customerPose,
  customerMotion = "idle",
  customerMotionStart,
  customerMotionDuration,
  customerOpacity = 1,
  staffOpacity = 1,
  indexLabel,
  dim = 0,
  hideCustomer = false,
}) => {
  const biz = BIZ[kind];
  const accent = biz.accent;
  const k = h / 650;
  const floorY = y + h * 0.885;
  const cTop = y + h * 0.705;
  const cBottom = y + h * 0.905;
  const cX0 = x + w * 0.585;
  const cX1 = x + w * 0.985;
  const staffX = x + w * 0.82;
  const staffGround = cTop + 84 * k;
  const customerX = x + w * 0.44;
  const charScale = 1.9 * (0.86 + 0.14 * k);
  const clip = `${p}-clip-${clipId}`;
  const pulse = 0.82 + 0.18 * Math.sin((frame / 30) * Math.PI * 1.1 + (kind === "bank" ? 1 : 0));

  const signW = biz.label.length * 15.2 * k + 118 * k;
  const signX = x + 34 * k;
  const signY = y + 34 * k;
  const signH = 68 * k;

  const decor = (): React.ReactNode => {
    switch (kind) {
      case "restaurant":
        return (
          <g>
            {[0.58, 0.7, 0.82].map((fx, i) => (
              <g key={i}>
                <line x1={x + w * fx} y1={y} x2={x + w * fx} y2={y + 78 * k + i * 12 * k} stroke="#2B5C8A" strokeWidth={4 * k} />
                <path d={`M${x + w * fx - 34 * k} ${y + 78 * k + i * 12 * k} h${68 * k} l${-14 * k} ${-34 * k} h${-40 * k} z`} fill={accent} opacity={0.78} />
                <ellipse cx={x + w * fx} cy={y + 104 * k + i * 12 * k} rx={46 * k} ry={16 * k} fill="#FFE3B8" opacity={0.2 * (0.7 + 0.3 * Math.sin(frame / 9 + i))} />
              </g>
            ))}
            <rect x={x + w * 0.62} y={y + h * 0.34} width={w * 0.33} height={10 * k} rx={5 * k} fill="#2B5C8A" />
            {[0, 1, 2, 3].map((i) => (
              <ellipse key={i} cx={x + w * (0.655 + i * 0.075)} cy={y + h * 0.34 - 9 * k} rx={24 * k} ry={9 * k} fill="#F7FBFF" opacity={0.5} />
            ))}
            <rect x={x + w * 0.62} y={y + h * 0.47} width={w * 0.33} height={10 * k} rx={5 * k} fill="#2B5C8A" />
            {[0, 1, 2, 3, 4].map((i) => (
              <rect key={i} x={x + w * (0.64 + i * 0.06)} y={y + h * 0.47 - 34 * k} width={24 * k} height={32 * k} rx={6 * k} fill={["#FFA06B", "#FFD27A", "#F7FBFF", "#FF8F6B", "#FFE3B8"][i]} opacity={0.72} />
            ))}
          </g>
        );
      case "salon":
        return (
          <g>
            <rect x={x + w * 0.6} y={y + h * 0.15} width={w * 0.17} height={h * 0.45} rx={w * 0.085} fill="#102B4A" stroke={accent} strokeWidth={4 * k} opacity={0.95} />
            <rect x={x + w * 0.615} y={y + h * 0.175} width={w * 0.14} height={h * 0.4} rx={w * 0.07} fill="#1A4470" opacity={0.9} />
            <path d={`M${x + w * 0.63} ${y + h * 0.5} q${w * 0.055} ${-h * 0.2} ${w * 0.11} 0`} fill="none" stroke="#BFF6FF" strokeWidth={3 * k} opacity={0.4} />
            <rect x={x + w * 0.80} y={y + h * 0.3} width={w * 0.17} height={10 * k} rx={5 * k} fill="#2B5C8A" />
            {[0, 1, 2, 3, 4].map((i) => (
              <g key={i}>
                <rect x={x + w * (0.815 + i * 0.03)} y={y + h * 0.3 - (46 + (i % 2) * 8) * k} width={16 * k} height={(40 + (i % 2) * 8) * k} rx={5 * k} fill={["#E58BF5", "#19D3C5", "#FFB454", "#B794F6", "#5AA9FF"][i]} opacity={0.85} />
                <rect x={x + w * (0.819 + i * 0.03)} y={y + h * 0.3 - (56 + (i % 2) * 8) * k} width={8 * k} height={10 * k} rx={3 * k} fill="#F7FBFF" opacity={0.8} />
              </g>
            ))}
            <circle cx={x + w * 0.895} cy={y + h * 0.44} r={26 * k} fill={accent} opacity={0.16} />
          </g>
        );
      case "retail":
        return (
          <g>
            {[0.31, 0.45].map((fy, row) => (
              <g key={row}>
                <rect x={x + w * 0.62} y={y + h * fy} width={w * 0.34} height={10 * k} rx={5 * k} fill="#2B5C8A" />
                {[0, 1, 2, 3, 4].map((i) => (
                  <rect key={i} x={x + w * (0.635 + i * 0.06)} y={y + h * fy - (38 + ((i + row) % 3) * 8) * k} width={30 * k} height={(38 + ((i + row) % 3) * 8) * k} rx={6 * k} fill={["#66B6FF", "#F7FBFF", "#FFB454", "#19D3C5", "#B794F6"][(i + row) % 5]} opacity={0.72} />
                ))}
              </g>
            ))}
            <circle cx={x + w * 0.9} cy={y + h * 0.15} r={34 * k} fill={accent} opacity={0.15} />
            <Glyph name="bag" x={x + w * 0.9 - 22 * k} y={y + h * 0.15 - 22 * k} size={44 * k} color={accent} />
          </g>
        );
      case "clinic":
        return (
          <g>
            <rect x={x + w * 0.63} y={y + h * 0.12} width={76 * k} height={76 * k} rx={18 * k} fill={accent} opacity={0.2} />
            <rect x={x + w * 0.63 + 30 * k} y={y + h * 0.12 + 16 * k} width={16 * k} height={44 * k} rx={4 * k} fill={accent} opacity={0.9} />
            <rect x={x + w * 0.63 + 16 * k} y={y + h * 0.12 + 30 * k} width={44 * k} height={16 * k} rx={4 * k} fill={accent} opacity={0.9} />
            <rect x={x + w * 0.80} y={y + h * 0.12} width={w * 0.15} height={h * 0.24} rx={10 * k} fill="#12365B" stroke="#2B5C8A" strokeWidth={3 * k} />
            <line x1={x + w * 0.875} y1={y + h * 0.13} x2={x + w * 0.875} y2={y + h * 0.35} stroke="#2B5C8A" strokeWidth={3 * k} />
            <circle cx={x + w * 0.865} cy={y + h * 0.24} r={5 * k} fill={C.teal} />
            <circle cx={x + w * 0.885} cy={y + h * 0.24} r={5 * k} fill={C.teal} />
            <rect x={x + w * 0.63} y={y + h * 0.44} width={w * 0.3} height={10 * k} rx={5 * k} fill="#2B5C8A" />
            {[0, 1, 2].map((i) => (
              <rect key={i} x={x + w * (0.655 + i * 0.09)} y={y + h * 0.44 - 34 * k} width={26 * k} height={32 * k} rx={7 * k} fill={["#5EEAA8", "#F7FBFF", "#5AA9FF"][i]} opacity={0.6} />
            ))}
          </g>
        );
      case "bank":
        return (
          <g>
            {[0.64, 0.765].map((fx, i) => (
              <g key={i}>
                <rect x={x + w * fx - 20 * k} y={y + h * 0.2} width={40 * k} height={h * 0.42} rx={5 * k} fill="#173E68" />
                <rect x={x + w * fx - 30 * k} y={y + h * 0.19} width={60 * k} height={16 * k} rx={5 * k} fill={accent} opacity={0.7} />
                <rect x={x + w * fx - 30 * k} y={y + h * 0.62 - 12 * k} width={60 * k} height={14 * k} rx={5 * k} fill={accent} opacity={0.55} />
              </g>
            ))}
            <circle cx={x + w * 0.9} cy={y + h * 0.3} r={52 * k} fill="#102B4A" stroke={accent} strokeWidth={5 * k} opacity={0.95} />
            <circle cx={x + w * 0.9} cy={y + h * 0.3} r={30 * k} fill="none" stroke={accent} strokeWidth={3 * k} opacity={0.6} />
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
              const a = (i / 8) * Math.PI * 2 + frame / 90;
              return <line key={i} x1={x + w * 0.9 + Math.cos(a) * 30 * k} y1={y + h * 0.3 + Math.sin(a) * 30 * k} x2={x + w * 0.9 + Math.cos(a) * 44 * k} y2={y + h * 0.3 + Math.sin(a) * 44 * k} stroke={accent} strokeWidth={4 * k} opacity={0.7} />;
            })}
          </g>
        );
      case "car":
        return (
          <g>
            <rect x={x + w * 0.62} y={y + h * 0.12} width={w * 0.34} height={h * 0.42} rx={10 * k} fill="#102B4A" stroke="#2B5C8A" strokeWidth={4 * k} />
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <line key={i} x1={x + w * 0.63} y1={y + h * 0.16 + i * h * 0.05} x2={x + w * 0.95} y2={y + h * 0.16 + i * h * 0.05} stroke="#3B7FB5" strokeWidth={4 * k} opacity={0.45} />
            ))}
            <Glyph name="car" x={x + w * 0.66} y={y + h * 0.21} size={64 * k} color={accent} />
            <Glyph name="wrench" x={x + w * 0.78} y={y + h * 0.21} size={64 * k} color={accent} />
            <rect x={x + w * 0.89} y={y + h * 0.26} width={8 * k} height={62 * k} rx={4 * k} fill={accent} opacity={0.75} />
            <circle cx={x + w * 0.893} cy={y + h * 0.26} r={12 * k} fill="none" stroke={accent} strokeWidth={5 * k} opacity={0.8} />
          </g>
        );
    }
  };

  return (
    <g>
      <defs>
        <clipPath id={clip}>
          <rect x={x} y={y} width={w} height={h} rx={28} />
        </clipPath>
        <linearGradient id={`${clip}-wall`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0D2948" />
          <stop offset="1" stopColor="#0A1F3A" />
        </linearGradient>
        <linearGradient id={`${clip}-counter`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1B4B7C" />
          <stop offset="1" stopColor="#0F2E52" />
        </linearGradient>
        <radialGradient id={`${clip}-light`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor={accent} stopOpacity="0.32" />
          <stop offset="1" stopColor={accent} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x={x} y={y + 12} width={w} height={h} rx={28} fill="#020812" opacity={0.5} />
      <g clipPath={`url(#${clip})`} opacity={1 - dim * 0.55}>
        <rect x={x} y={y} width={w} height={h} fill={`url(#${clip}-wall)`} />
        <rect x={x} y={y} width={w} height={h * 0.56} fill={accent} opacity={0.075} />
        <circle cx={x + w * 0.22} cy={y + h * 0.16} r={w * 0.3} fill={`url(#${clip}-light)`} />
        <rect x={x} y={y + h * 0.56} width={w} height={4 * k} fill="#2B5C8A" opacity={0.5} />
        {decor()}
        <rect x={x + w * 0.02} y={y + h * 0.56} width={w * 0.56} height={h * 0.325} fill="#0A1D36" opacity={0.55} />
        <rect x={x} y={floorY - 2} width={w} height={h} fill="#0A1F3A" />
        <rect x={x} y={floorY - 3} width={w} height={5} fill="#2B5C8A" opacity={0.6} />
        <rect x={x + w * 0.2} y={floorY + h * 0.045} width={w * 0.22} height={8 * k} rx={4 * k} fill={accent} opacity={0.35} />
        <ellipse cx={x + w * 0.44} cy={floorY + 4} rx={w * 0.08} ry={10 * k} fill={accent} opacity={0.14} />

        {/* staff behind counter */}
        <Actor
          id={staff}
          x={staffX}
          y={staffGround}
          scale={charScale}
          pose={staffPose}
          expression={staffExpr}
          motion="idle"
          facing="left"
          opacity={staffOpacity}
        />

        {/* counter */}
        <rect x={cX0} y={cTop + 10 * k} width={cX1 - cX0} height={cBottom - cTop} rx={16 * k} fill="#020812" opacity={0.4} />
        <rect x={cX0} y={cTop} width={cX1 - cX0} height={cBottom - cTop} rx={16 * k} fill={`url(#${clip}-counter)`} stroke={accent} strokeOpacity={0.35} strokeWidth={2.5} />
        <rect x={cX0 - 8 * k} y={cTop - 10 * k} width={cX1 - cX0 + 16 * k} height={24 * k} rx={12 * k} fill="#245F96" />
        <rect x={cX0 + 10 * k} y={cTop - 8 * k} width={(cX1 - cX0) * 0.45} height={5 * k} rx={2.5 * k} fill="#9BD8FF" opacity={0.45} />
        <rect x={cX0 + 14 * k} y={cTop + 20 * k} width={(cX1 - cX0) - 28 * k} height={4 * k} fill={accent} opacity={0.55} />
        <text
          x={(cX0 + cX1) / 2}
          y={cTop + (cBottom - cTop) * 0.62}
          textAnchor="middle"
          fontFamily={FONT}
          fontSize={21 * k}
          fontWeight={700}
          letterSpacing={3.4 * k}
          fill={C.white}
          opacity={0.55}
        >
          {ENV_SUB[kind]}
        </text>
        {/* POS terminal */}
        <g transform={`translate(${cX0 + 24 * k} ${cTop - 66 * k})`}>
          <rect x={0} y={0} width={84 * k} height={58 * k} rx={10 * k} fill="#08182C" stroke="#3B7FB5" strokeWidth={2.5} />
          <rect x={10 * k} y={9 * k} width={64 * k} height={30 * k} rx={5 * k} fill={accent} opacity={0.85} />
          <rect x={14 * k} y={14 * k} width={30 * k} height={5 * k} rx={2.5 * k} fill="#04101E" opacity={0.6} />
          <rect x={14 * k} y={23 * k} width={44 * k} height={5 * k} rx={2.5 * k} fill="#04101E" opacity={0.45} />
          <circle cx={22 * k} cy={49 * k} r={4 * k} fill={C.green} />
          <circle cx={36 * k} cy={49 * k} r={4 * k} fill="#3B7FB5" />
          <circle cx={50 * k} cy={49 * k} r={4 * k} fill="#3B7FB5" />
        </g>
        {/* ticket tray + call light */}
        <rect x={cX1 - 112 * k} y={cTop - 30 * k} width={72 * k} height={22 * k} rx={6 * k} fill="#0A1B31" stroke={accent} strokeWidth={2} />
        <rect x={cX1 - 104 * k} y={cTop - 44 * k} width={52 * k} height={18 * k} rx={4 * k} fill="#F7FBFF" opacity={0.88} />
        <line x1={cX1 - 96 * k} y1={cTop - 35 * k} x2={cX1 - 62 * k} y2={cTop - 35 * k} stroke="#071426" strokeWidth={3} opacity={0.5} />
        <circle cx={cX1 - 30 * k} cy={cTop - 28 * k} r={10 * k} fill={C.green} opacity={0.55 + 0.4 * pulse} />
        <circle cx={cX1 - 30 * k} cy={cTop - 28 * k} r={20 * k} fill="none" stroke={C.green} strokeWidth={2.5} opacity={0.35 * pulse} />

        {/* customer in front */}
        {!hideCustomer ? (
          <Actor
            id={customer}
            x={customerX}
            y={floorY}
            scale={charScale}
            pose={customerPose}
            expression={customerExpr}
            motion={customerMotion}
            facing="right"
            dx={customerDx}
            dy={customerDy}
            motionStartFrame={customerMotionStart}
            motionDurationInFrames={customerMotionDuration}
            opacity={customerOpacity}
          />
        ) : null}

        {/* business sign */}
        <g>
          <rect x={signX} y={signY} width={signW} height={signH} rx={signH / 2} fill="rgba(5,16,31,0.82)" stroke={accent} strokeOpacity={0.6} strokeWidth={2.5} />
          <circle cx={signX + signH / 2} cy={signY + signH / 2} r={signH * 0.34} fill={accent} opacity={0.18} />
          <Glyph name={biz.icon} x={signX + signH * 0.26} y={signY + signH * 0.26} size={signH * 0.48} color={accent} />
          <text x={signX + signH + 16 * k} y={signY + signH * 0.64} fontFamily={FONT} fontSize={27 * k} fontWeight={800} fill={C.white} letterSpacing={2.2 * k}>
            {biz.label}
          </text>
        </g>
        {indexLabel ? (
          <text x={signX + 6 * k} y={signY + signH + 34 * k} fontFamily={FONT} fontSize={22 * k} fontWeight={700} fill={accent} letterSpacing={3.5 * k} opacity={0.9}>
            {indexLabel}
          </text>
        ) : null}

        {/* soft floor light */}
        <rect x={x} y={y + h - 100 * k} width={w} height={100 * k} fill={`url(#${clip}-light)`} opacity={0.25} transform={`rotate(180 ${x + w / 2} ${y + h - 50 * k})`} />
      </g>
      <rect x={x + 1} y={y + 1} width={w - 2} height={h - 2} rx={28} fill="none" stroke="rgba(120,190,255,0.28)" strokeWidth={2} />
    </g>
  );
};

export const clampProgress = (frame: number, start: number, end: number): number => clamp((frame - start) / Math.max(1, end - start));
