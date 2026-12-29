import React from "react";
import { clamp, lerp, piePath, polar, seeded } from "./theme";

export const WorkshopBg: React.FC<{
  readonly frame?: number;
  readonly dim?: number;
  readonly showBench?: boolean;
}> = ({ frame = 0, dim = 0, showBench = true }) => {
  const flicker = 0.93 + 0.07 * Math.sin(frame * 0.17 + 1.2);
  return (
    <g>
      <rect x="0" y="0" width="1080" height="1920" fill="#0B1C22" />
      <rect x="0" y="0" width="1080" height="1250" fill="#123038" />
      <rect x="0" y="0" width="1080" height="1250" fill="url(#sb-grid)" opacity="0.45" />
      {/* plaster patches and pipes */}
      <g opacity="0.35">
        <path d="M 0 560 H 1080 M 0 880 H 1080" stroke="#071318" strokeWidth="4" />
        <path d="M 80 0 V 88 H 300 V 0 M 760 0 V 120 H 1010" stroke="#31515A" strokeWidth="14" fill="none" strokeLinejoin="round" />
        <rect x="64" y="600" width="230" height="160" rx="8" fill="none" stroke="#31515A" strokeWidth="4" strokeDasharray="14 10" />
      </g>

      {/* shelves left */}
      <g>
        <rect x="48" y="286" width="282" height="22" rx="5" fill="#5B3D29" />
        <rect x="60" y="176" width="94" height="110" rx="10" fill="#AA6E42" stroke="#4A2C1E" strokeWidth="5" />
        <rect x="68" y="188" width="78" height="34" rx="5" fill="#E8C891" opacity="0.85" />
        <path d="M 76 202 H 138 M 76 210 H 118" stroke="#6E4528" strokeWidth="4" />
        <rect x="168" y="204" width="62" height="82" rx="8" fill="#6E8F88" opacity="0.85" stroke="#213B3D" strokeWidth="5" />
        <rect x="176" y="192" width="46" height="16" rx="5" fill="#B86B4D" />
        <rect x="242" y="224" width="58" height="62" rx="8" fill="#D4A35E" stroke="#6B4324" strokeWidth="5" />
        <path d="M 252 242 H 290 M 252 256 H 278" stroke="#6B4324" strokeWidth="4" />
      </g>
      {/* shelf right */}
      <g>
        <rect x="792" y="300" width="246" height="22" rx="5" fill="#5B3D29" />
        <rect x="812" y="214" width="58" height="86" rx="8" fill="#3A7F7A" stroke="#173B3D" strokeWidth="5" />
        <rect x="822" y="202" width="38" height="16" rx="5" fill="#D1A55D" />
        <circle cx="928" cy="254" r="46" fill="#253F4D" stroke="#132934" strokeWidth="6" />
        <circle cx="928" cy="254" r="30" fill="#3D6072" />
        <path d="M 910 232 L 928 282 M 928 220 V 288 M 946 232 L 928 282" stroke="#91D9D0" strokeWidth="5" opacity="0.7" />
        <rect x="982" y="244" width="42" height="56" rx="6" fill="#C16C4C" stroke="#5C2A25" strokeWidth="5" />
      </g>
      {/* pegboard center */}
      <g>
        <rect x="366" y="120" width="404" height="322" rx="12" fill="#0B2027" stroke="#3F5D64" strokeWidth="6" />
        {Array.from({ length: 9 }, (_, r) =>
          Array.from({ length: 13 }, (_, c) => (
            <circle key={`${r}-${c}`} cx={388 + c * 29} cy={142 + r * 34} r="3" fill="#5D7E84" opacity="0.55" />
          )),
        )}
        {/* hanging tools */}
        <g stroke="#0A1318" strokeWidth="7" strokeLinecap="round" fill="none">
          <path d="M 420 170 V 330" />
          <circle cx="420" cy="166" r="18" />
          <path d="M 464 176 L 488 322 M 482 180 L 510 318" />
          <path d="M 548 172 L 560 306" />
          <path d="M 548 172 L 534 190 M 548 172 L 562 190" />
          <path d="M 620 170 Q 650 220 628 314" stroke="#C18D4A" strokeWidth="14" />
          <path d="M 690 172 V 298" stroke="#D6A75C" strokeWidth="12" />
          <path d="M 676 300 H 704" stroke="#D6A75C" strokeWidth="12" />
        </g>
        <rect x="406" y="326" width="28" height="46" rx="5" fill="#C57446" />
        <rect x="684" y="290" width="30" height="62" rx="6" fill="#5B98A0" />
      </g>
      {/* hanging lamp */}
      <g>
        <path d="M 540 0 V 170" stroke="#061015" strokeWidth="8" />
        <path d="M 462 244 Q 540 142 618 244 Z" fill="#D2934D" stroke="#35221B" strokeWidth="8" />
        <ellipse cx="540" cy="246" rx="78" ry="15" fill="#FFE2A3" opacity="0.9" />
        {Array.from({ length: 5 }, (_, i) => (
          <path key={i} d={`M ${490 + i * 25} 250 L ${400 + i * 70} 1170`} stroke="#FFD58C" strokeWidth="2" opacity="0.09" />
        ))}
        <polygon points="462,244 618,244 900,1220 180,1220" fill="#FFD58C" opacity={0.07 * flicker} />
      </g>

      {/* dust motes */}
      {Array.from({ length: 22 }, (_, i) => {
        const x = 120 + seeded(i + 201) * 840;
        const base = 280 + seeded(i + 260) * 780;
        const y = base + Math.sin(frame * 0.035 + i * 1.7) * 16;
        return <circle key={i} cx={x + Math.cos(frame * 0.025 + i) * 12} cy={y} r={1.8 + seeded(i + 310) * 2.6} fill="#FFE8B0" opacity={0.16 + 0.2 * seeded(i + 360)} />;
      })}

      {showBench ? (
        <g>
          {/* bench top */}
          <rect x="0" y="1182" width="1080" height="128" fill="url(#sb-bench)" />
          <rect x="0" y="1182" width="1080" height="128" fill="url(#sb-grain)" opacity="0.75" />
          <path d="M 0 1182 H 1080" stroke="#F0C792" strokeWidth="5" opacity="0.55" />
          <path d="M 0 1310 H 1080" stroke="#2A1813" strokeWidth="12" />
          <path d="M 0 1310 H 1080" stroke="#C98D57" strokeWidth="3" opacity="0.6" />
          {Array.from({ length: 5 }, (_, i) => (
            <path key={i} d={`M 0 ${1202 + i * 21} H 1080`} stroke="#5A341F" strokeWidth="2" opacity="0.3" />
          ))}
          <path d="M 250 1182 V 1310 M 690 1182 V 1310" stroke="#4B2B1D" strokeWidth="4" opacity="0.55" />
          {/* front bench cabinet */}
          <rect x="0" y="1318" width="1080" height="602" fill="#3C251D" />
          <rect x="0" y="1318" width="1080" height="602" fill="url(#sb-grain)" opacity="0.35" />
          <rect x="44" y="1370" width="450" height="230" rx="10" fill="#4C3024" stroke="#241511" strokeWidth="7" />
          <rect x="540" y="1370" width="490" height="230" rx="10" fill="#4C3024" stroke="#241511" strokeWidth="7" />
          <rect x="44" y="1640" width="450" height="230" rx="10" fill="#452B20" stroke="#241511" strokeWidth="7" />
          <rect x="540" y="1640" width="490" height="230" rx="10" fill="#452B20" stroke="#241511" strokeWidth="7" />
          <rect x="214" y="1468" width="110" height="18" rx="9" fill="#C9955D" stroke="#6B4528" strokeWidth="4" />
          <rect x="730" y="1468" width="110" height="18" rx="9" fill="#C9955D" stroke="#6B4528" strokeWidth="4" />
          <rect x="214" y="1738" width="110" height="18" rx="9" fill="#C9955D" stroke="#6B4528" strokeWidth="4" />
          <rect x="730" y="1738" width="110" height="18" rx="9" fill="#C9955D" stroke="#6B4528" strokeWidth="4" />
          {/* bench clutter left/right edges */}
          <g transform="translate(54 1108)">
            <rect x="0" y="0" width="72" height="78" rx="10" fill="#2D4C5B" stroke="#0E2029" strokeWidth="5" />
            <path d="M 16 0 L 26 -64 M 34 0 L 40 -78 M 52 0 L 54 -56" stroke="#E8B867" strokeWidth="9" strokeLinecap="round" />
            <path d="M 26 -64 L 22 -84 M 40 -78 L 38 -98 M 54 -56 L 58 -76" stroke="#E8B867" strokeWidth="7" strokeLinecap="round" />
          </g>
          <g transform="translate(972 1120)">
            <rect x="0" y="0" width="64" height="66" rx="8" fill="#A45E40" stroke="#4A251D" strokeWidth="5" />
            <path d="M 14 16 H 50 M 14 32 H 44 M 14 48 H 52" stroke="#F2D7B6" strokeWidth="4" strokeLinecap="round" />
          </g>
        </g>
      ) : null}

      {dim > 0 ? <rect x="0" y="0" width="1080" height="1920" fill="#030910" opacity={clamp(dim)} /> : null}
    </g>
  );
};

export const WorkbenchShadow: React.FC<{
  readonly cx: number;
  readonly cy?: number;
  readonly rx: number;
  readonly ry?: number;
  readonly opacity?: number;
}> = ({ cx, cy = 1194, rx, ry = 18, opacity = 0.42 }) => (
  <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#180D0D" opacity={opacity} />
);

export const Pencil: React.FC<{
  readonly tipX: number;
  readonly tipY: number;
  readonly angle?: number;
  readonly length?: number;
  readonly scale?: number;
}> = ({ tipX, tipY, angle = -40, length = 215, scale = 1 }) => (
  <g transform={`translate(${tipX} ${tipY}) rotate(${angle}) scale(${scale})`}>
    {/* graphite tip */}
    <path d="M 0 0 L 17 -7 L 17 7 Z" fill="#23262E" />
    {/* wood cone */}
    <path d="M 17 -7 L 48 -11 L 48 11 L 17 7 Z" fill="#E7BE8A" stroke="#7A4A2B" strokeWidth="2.5" />
    <path d="M 28 -9 L 28 9" stroke="#B78252" strokeWidth="2" opacity="0.7" />
    {/* yellow hex body */}
    <rect x="48" y="-11" width={length - 88} height="22" fill="#F2B93F" stroke="#7A4A1B" strokeWidth="3" />
    <path d={`M 48 -3 H ${length - 40} M 48 4 H ${length - 40}`} stroke="#FFD86E" strokeWidth="3" opacity="0.8" />
    <rect x={length - 42} y="-12.5" width="20" height="25" fill="#B7BCC7" stroke="#4C5664" strokeWidth="3" />
    <rect x={length - 24} y="-13" width="24" height="26" rx="7" fill="#E67C82" stroke="#7D333C" strokeWidth="3" />
  </g>
);

export const Scissors: React.FC<{
  readonly pivotX: number;
  readonly pivotY: number;
  readonly angle?: number;
  readonly open?: number;
  readonly scale?: number;
}> = ({ pivotX, pivotY, angle = 0, open = 0.16, scale = 1 }) => (
  <g transform={`translate(${pivotX} ${pivotY}) rotate(${angle}) scale(${scale})`}>
    {[-1, 1].map((side) => (
      <g key={side} transform={`rotate(${side * open * 34})`}>
        {/* blade */}
        <path
          d={`M 0 ${side * 3} L 146 ${side * 8} L 154 ${side * 4} L 18 ${side * -8} Z`}
          fill="url(#sb-metal)"
          stroke="#374252"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path d={`M 24 ${side * 1} L 128 ${side * 5}`} stroke="#FFFFFF" strokeWidth="3" opacity="0.65" />
        {/* handle */}
        <path
          d={`M 0 ${side * 3} Q -44 ${side * 14} -82 ${side * 26}`}
          stroke={side === -1 ? "#D9544E" : "#B43F46"}
          strokeWidth="18"
          strokeLinecap="round"
          fill="none"
        />
        <ellipse cx="-104" cy={side * 36} rx="34" ry="22" fill="none" stroke={side === -1 ? "#D9544E" : "#B43F46"} strokeWidth="15" transform={`rotate(${side * 22} -104 ${side * 36})`} />
      </g>
    ))}
    <circle cx="0" cy="0" r="8" fill="#D7DEE8" stroke="#344050" strokeWidth="4" />
  </g>
);

export const Magnifier: React.FC<{
  readonly cx: number;
  readonly cy: number;
  readonly rotation?: number;
  readonly radius?: number;
  readonly scale?: number;
  readonly handle?: number;
}> = ({ cx, cy, rotation = 0, radius = 74, scale = 1, handle = 1 }) => (
  <g transform={`translate(${cx} ${cy}) rotate(${rotation}) scale(${scale})`}>
    {/* handle extends to lower-right by default */}
    <g transform="rotate(40)">
      <rect x={radius - 4} y="-15" width={138 * handle} height="30" rx="15" fill="#7A432D" stroke="#2A1713" strokeWidth="7" />
      <rect x={radius + 8} y="-8" width={114 * handle} height="8" rx="4" fill="#C48451" opacity="0.6" />
      <rect x={radius - 10} y="-21" width="30" height="42" rx="10" fill="url(#sb-metal)" stroke="#36404E" strokeWidth="6" />
    </g>
    <circle cx="0" cy="0" r={radius + 8} fill="#232B35" stroke="#10161E" strokeWidth="7" />
    <circle cx="0" cy="0" r={radius + 2} fill="none" stroke="#AEB9C8" strokeWidth="5" />
    <circle cx="0" cy="0" r={radius - 2} fill="url(#sb-lens)" stroke="#D5F8FF" strokeWidth="3" />
    <path d={`M ${-radius * 0.56} ${-radius * 0.18} Q ${-radius * 0.38} ${-radius * 0.62} ${radius * 0.12} ${-radius * 0.66}`} stroke="#FFFFFF" strokeWidth={radius * 0.1} strokeLinecap="round" opacity="0.76" fill="none" />
    <path d={`M ${radius * 0.52} ${radius * 0.12} Q ${radius * 0.34} ${radius * 0.52} ${-radius * 0.06} ${radius * 0.62}`} stroke="#DDFBFF" strokeWidth={radius * 0.055} strokeLinecap="round" opacity="0.45" fill="none" />
  </g>
);

export const LooseLens: React.FC<{
  readonly cx: number;
  readonly cy: number;
  readonly radius?: number;
  readonly rotation?: number;
  readonly tilt?: number;
  readonly opacity?: number;
}> = ({ cx, cy, radius = 74, rotation = 0, tilt = 0, opacity = 1 }) => (
  <g transform={`translate(${cx} ${cy}) rotate(${rotation}) scale(1 ${1 - Math.abs(tilt) * 0.35})`} opacity={opacity}>
    <circle cx="0" cy="0" r={radius + 8} fill="#202A36" stroke="#0B1119" strokeWidth="7" />
    <circle cx="0" cy="0" r={radius + 2} fill="none" stroke="#B8C4D4" strokeWidth="5" />
    <circle cx="0" cy="0" r={radius - 2} fill="url(#sb-lens)" stroke="#D5F8FF" strokeWidth="3" />
    <path d={`M ${-radius * 0.58} ${-radius * 0.18} Q ${-radius * 0.4} ${-radius * 0.64} ${radius * 0.1} ${-radius * 0.66}`} stroke="#FFFFFF" strokeWidth={radius * 0.11} strokeLinecap="round" opacity="0.8" fill="none" />
    <path d={`M ${radius * 0.5} ${radius * 0.14} Q ${radius * 0.34} ${radius * 0.54} ${-radius * 0.06} ${radius * 0.62}`} stroke="#E2FCFF" strokeWidth={radius * 0.055} strokeLinecap="round" opacity="0.5" fill="none" />
  </g>
);

export const TapeRoll: React.FC<{
  readonly cx: number;
  readonly cy: number;
  readonly scale?: number;
  readonly rotation?: number;
}> = ({ cx, cy, scale = 1, rotation = 0 }) => (
  <g transform={`translate(${cx} ${cy}) rotate(${rotation}) scale(${scale})`}>
    <ellipse cx="0" cy="14" rx="58" ry="20" fill="#120C0E" opacity="0.4" />
    <circle cx="0" cy="0" r="52" fill="url(#sb-tape)" stroke="#06070B" strokeWidth="5" />
    <circle cx="0" cy="0" r="42" fill="none" stroke="#3B3E4C" strokeWidth="7" opacity="0.6" />
    <circle cx="0" cy="0" r="28" fill="#B78352" stroke="#5F3A22" strokeWidth="5" />
    <circle cx="0" cy="0" r="20" fill="#2A1C17" />
    <path d="M -44 -18 Q -34 -44 -8 -48" stroke="#6D7387" strokeWidth="5" strokeLinecap="round" fill="none" opacity="0.65" />
  </g>
);

export const PhoneStand: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly fold?: number;
  readonly scale?: number;
  readonly wobble?: number;
}> = ({ x, y, fold = 1, scale = 1, wobble = 0 }) => {
  const f = clamp(fold);
  const backH = 86 * f;
  const lipH = 34 * f;
  const baseW = lerp(206, 142, f);
  return (
    <g transform={`translate(${x} ${y}) rotate(${wobble}) scale(${scale})`}>
      <ellipse cx="0" cy="12" rx={baseW * 0.6} ry="14" fill="#180D0D" opacity="0.36" />
      {/* base */}
      <path
        d={`M ${-baseW / 2} -10 L ${baseW / 2} -10 L ${baseW / 2 + 10} 8 L ${-baseW / 2 - 10} 8 Z`}
        fill="url(#sb-card)"
        stroke="#6F4427"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      {/* back wall (left) */}
      <path
        d={`M ${-baseW / 2} -10 L ${-baseW / 2 + 8} ${-10 - backH} L ${-baseW / 2 + 32} ${-10 - backH} L ${-baseW / 2 + 24} -10 Z`}
        fill="url(#sb-card-dark)"
        stroke="#5D3922"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      {/* front lip (right) */}
      <path
        d={`M ${baseW / 2 - 18} -10 L ${baseW / 2 - 10} ${-10 - lipH} L ${baseW / 2 + 10} ${-10 - lipH} L ${baseW / 2 + 4} -10 Z`}
        fill="url(#sb-card-dark)"
        stroke="#5D3922"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      {/* crease lines and corrugated edge */}
      <path d={`M ${-baseW / 2 + 24} -10 L ${baseW / 2 - 18} -10`} stroke="#7A4C2B" strokeWidth="4" strokeDasharray="9 7" opacity="0.8" />
      <path d={`M ${-baseW / 2 + 14} -14 L ${-baseW / 2 + 22} ${-10 - backH + 4}`} stroke="#F1C995" strokeWidth="3" opacity="0.5" />
      {f > 0.55 ? (
        <path d={`M ${baseW / 2 - 8} ${-40 - lipH * 0.1} l 14 0 M ${baseW / 2 - 8} ${-30} l 12 0`} stroke="#EAC08F" strokeWidth="3" opacity="0.65" />
      ) : null}
    </g>
  );
};

export const ProjectorExterior: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly scale?: number;
  readonly cutProgress?: number;
  readonly lensMounted?: boolean;
  readonly tape?: number;
  readonly phoneIn?: boolean;
  readonly standFold?: number;
  readonly adjust?: number;
  readonly screenOn?: boolean;
  readonly traceProgress?: number;
  readonly showHoleOutline?: boolean;
  readonly glow?: number;
  readonly id: string;
  readonly shadow?: boolean;
  readonly rotation?: number;
}> = ({
  x,
  y,
  scale = 1,
  cutProgress = 0,
  lensMounted = false,
  tape = 0,
  phoneIn = false,
  standFold = 0,
  adjust = 0,
  screenOn = true,
  traceProgress = 0,
  showHoleOutline = true,
  glow = 0,
  id,
  shadow = true,
  rotation = 0,
}) => {
  const lensX = 112;
  const lensY = 210;
  const holeR = 74;
  const cut = clamp(cutProgress);
  const phoneX = 348 + adjust * 42;
  const tapeAngles = [-45, 45, 135, 225];
  return (
    <g transform={`rotate(${rotation} ${x + 380 * scale} ${y + 210 * scale}) translate(${x} ${y}) scale(${scale})`}>
      {shadow ? <ellipse cx="386" cy="384" rx="370" ry="36" fill="#140B0B" opacity="0.36" /> : null}
      {/* top flap + side cutaway window */}
      <path d="M 152 44 L 706 18 L 730 44 L 176 70 Z" fill="url(#sb-card)" stroke="#6B4327" strokeWidth="6" strokeLinejoin="round" />
      <path d="M 196 48 L 678 26" stroke="#8B5D39" strokeWidth="3" opacity="0.65" />
      <rect x="146" y="44" width="588" height="312" rx="18" fill="#2A1C19" opacity="0.72" stroke="#D8A36B" strokeWidth="6" />
      <rect x="164" y="62" width="550" height="276" rx="10" fill="#1A1317" stroke="#B88352" strokeWidth="5" strokeDasharray="14 10" opacity="0.95" />
      <rect x="164" y="62" width="550" height="276" rx="10" fill="url(#sb-card-grain)" opacity="0.35" />
      {/* interior back fold line */}
      <path d="M 190 92 H 690 M 190 316 H 690" stroke="#C9955D" strokeWidth="3" opacity="0.22" />
      {/* interior rail */}
      <rect x="228" y="332" width="462" height="12" rx="6" fill="#8D5C39" opacity="0.8" />
      {Array.from({ length: 11 }, (_, i) => (
        <circle key={i} cx={254 + i * 40} cy="338" r="3.5" fill="#40281A" opacity="0.8" />
      ))}
      {/* stand inside */}
      {standFold > 0 ? <PhoneStand x={phoneX + 16} y={336} fold={standFold} scale={0.78} /> : null}
      {/* phone inside on stand */}
      {phoneIn ? (
        <g transform={`translate(${phoneX - 20} 96)`}>
          {screenOn ? <ellipse cx="0" cy="118" rx="74" ry="140" fill="#6EDCFF" opacity="0.16" /> : null}
          <rect x="0" y="0" width="40" height="238" rx="12" fill="#101A2A" stroke="#050A12" strokeWidth="6" />
          <rect x="-2" y="10" width="11" height="216" rx="6" fill={screenOn ? "#6FDDFF" : "#1A2536"} />
          <rect x="8" y="16" width="6" height="204" rx="3" fill={screenOn ? "#FFF0C8" : "#263345"} opacity={screenOn ? 0.85 : 0.4} />
          {screenOn ? (
            <g transform="translate(-4 62) rotate(-90)">
              <path d="M 0 -44 Q 13 -16 0 22 Q -13 -16 0 -44 Z" fill="#FFF3DE" transform="scale(0.5)" />
              <path d="M -3 12 L -14 26 H 8 Z" fill="#FF8A3D" />
            </g>
          ) : null}
          <rect x="29" y="84" width="10" height="44" rx="4" fill="#26364C" />
        </g>
      ) : null}
      {/* front face */}
      <rect x="18" y="34" width="168" height="338" rx="18" fill="url(#sb-card)" stroke="#6B4327" strokeWidth="8" />
      <rect x="18" y="34" width="168" height="338" rx="18" fill="url(#sb-card-grain)" opacity="0.7" />
      <path d="M 28 52 Q 106 36 178 50" stroke="#F6D4A1" strokeWidth="5" fill="none" opacity="0.55" />
      <path d="M 24 348 Q 106 362 182 344" stroke="#6B4327" strokeWidth="5" fill="none" opacity="0.65" />
      <rect x="32" y="60" width="14" height="286" rx="7" fill="#EBC391" opacity="0.36" />

      {/* opening being cut progressively */}
      {showHoleOutline && cut < 1 && traceProgress > 0 ? (
        <circle
          cx={lensX}
          cy={lensY}
          r={holeR}
          fill="none"
          stroke="#3D2A1E"
          strokeWidth="5"
          strokeDasharray="12 8"
          strokeDashoffset={0}
          opacity={0.45 + 0.45 * traceProgress}
          transform={`rotate(-90 ${lensX} ${lensY})`}
        />
      ) : null}
      {cut > 0 && !lensMounted ? (
        <>
          <clipPath id={`${id}-cut-clip`}>
            <path d={piePath(lensX, lensY, holeR, cut)} />
          </clipPath>
          <g clipPath={`url(#${id}-cut-clip)`}>
            <circle cx={lensX} cy={lensY} r={holeR} fill="#0B0A10" />
            <circle cx={lensX} cy={lensY} r={holeR - 8} fill="#171018" />
            <path d={`M ${lensX - 28} ${lensY + 28} L ${lensX + 28} ${lensY - 28}`} stroke="#C59058" strokeWidth="4" opacity="0.25" />
          </g>
          <path d={`M ${lensX} ${lensY} L ${polar(lensX, lensY, holeR, -90 + cut * 360).x} ${polar(lensX, lensY, holeR, -90 + cut * 360).y}`} stroke="#2A1A12" strokeWidth="2" opacity="0.4" />
        </>
      ) : null}
      {cut >= 1 && !lensMounted ? (
        <>
          <circle cx={lensX} cy={lensY} r={holeR} fill="#0B0A10" />
          <circle cx={lensX} cy={lensY} r={holeR - 2} fill="none" stroke="#5A3A25" strokeWidth="7" />
          <path d={`M ${lensX - 34} ${lensY + 26} L ${lensX + 26} ${lensY - 32}`} stroke="#C59058" strokeWidth="4" opacity="0.24" />
        </>
      ) : null}

      {/* mounted lens */}
      {lensMounted ? (
        <g>
          <circle cx={lensX} cy={lensY} r={holeR + 2} fill="#161A21" stroke="#080B10" strokeWidth="7" />
          <circle cx={lensX} cy={lensY} r={holeR - 9} fill="url(#sb-lens)" stroke="#CFF7FF" strokeWidth="4" />
          <circle cx={lensX} cy={lensY} r={holeR - 20} fill="none" stroke="#E8FDFF" strokeWidth="2.5" opacity="0.4" />
          <path d={`M ${lensX - 42} ${lensY - 16} Q ${lensX - 30} ${lensY - 48} ${lensX + 6} ${lensY - 52}`} stroke="#FFFFFF" strokeWidth="9" strokeLinecap="round" opacity="0.78" fill="none" />
          <path d={`M ${lensX + 34} ${lensY + 14} Q ${lensX + 22} ${lensY + 42} ${lensX - 8} ${lensY + 48}`} stroke="#DDFBFF" strokeWidth="5" strokeLinecap="round" opacity="0.5" fill="none" />
          {glow > 0 ? <circle cx={lensX} cy={lensY} r={holeR + 22} fill="#7FDFFF" opacity={glow * 0.2} /> : null}
        </g>
      ) : null}

      {/* black tape strips wrap around rim */}
      {tape > 0
        ? tapeAngles.map((angle, i) => {
            const local = clamp(tape - i * 0.25);
            if (local <= 0) return null;
            const grow = clamp(local * 3);
            return (
              <g key={angle} transform={`rotate(${angle} ${lensX} ${lensY})`} opacity={clamp(local * 2)}>
                <path
                  d={`M ${lensX} ${lensY - 102} L ${lensX} ${lensY - 64}`}
                  stroke="url(#sb-tape)"
                  strokeWidth="26"
                  strokeLinecap="butt"
                  strokeDasharray={`${42 * grow} 100`}
                />
                <path
                  d={`M ${lensX} ${lensY - 101} L ${lensX} ${lensY - 66}`}
                  stroke="#4A4E60"
                  strokeWidth="3"
                  strokeLinecap="round"
                  opacity="0.55"
                  strokeDasharray={`${38 * grow} 100`}
                />
                <path
                  d={`M ${lensX - 11} ${lensY - 97} l 22 0`}
                  stroke="#0A0B10"
                  strokeWidth="2.5"
                  opacity="0.75"
                />
              </g>
            );
          })
        : null}
      <path d={`M ${lensX} ${lensY - 88} Q ${lensX} ${lensY - 102} ${lensX + 8} ${lensY - 106}`} stroke="#2B2D3A" strokeWidth="5" fill="none" opacity="0.35" />
      {/* side wall edge bracket */}
      <path d="M 186 46 V 358" stroke="#F0C591" strokeWidth="4" opacity="0.5" />
      <path d="M 196 388 Q 420 404 706 356" stroke="#1A1012" strokeWidth="8" opacity="0.28" fill="none" />
    </g>
  );
};

export const CardboardSheet: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly scale?: number;
  readonly rotation?: number;
  readonly w?: number;
  readonly h?: number;
}> = ({ x, y, scale = 1, rotation = 0, w = 190, h = 128 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotation}) scale(${scale})`}>
    <ellipse cx="4" cy="16" rx={w * 0.58} ry={h * 0.58} fill="#160D0D" opacity="0.3" />
    <rect x={-w / 2} y={-h / 2} width={w} height={h} rx="6" fill="url(#sb-card)" stroke="#6B4327" strokeWidth="6" />
    <rect x={-w / 2} y={-h / 2} width={w} height={h} rx="6" fill="url(#sb-card-grain)" opacity="0.8" />
    <path d={`M ${-w / 2 + 12} ${-h / 2 + 14} L ${w / 2 - 16} ${-h / 2 + 12}`} stroke="#F6D7A8" strokeWidth="4" opacity="0.5" />
    <path d={`M ${w / 2 - 30} ${-h / 2} l 16 0 M ${w / 2 - 30} ${h / 2} l 16 0`} stroke="#6B4327" strokeWidth="3" opacity="0.5" />
  </g>
);

export const ProjectorTable: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly w?: number;
  readonly h?: number;
}> = ({ x, y, w = 410, h = 270 }) => (
  <g>
    <ellipse cx={x + w / 2} cy={y + h + 16} rx={w * 0.66} ry="30" fill="#03070E" opacity="0.45" />
    <rect x={x} y={y} width={w} height="28" rx="10" fill="#9A5F3A" stroke="#3A2118" strokeWidth="6" />
    <rect x={x + 6} y={y + 8} width={w - 12} height="88" fill="#4B2E23" opacity="0.35" />
    <path d={`M ${x + 36} ${y + 28} V ${y + h} M ${x + w - 36} ${y + 28} V ${y + h}`} stroke="#2B1A16" strokeWidth="18" strokeLinecap="round" />
    <path d={`M ${x + 36} ${y + 28} V ${y + h} M ${x + w - 36} ${y + 28} V ${y + h}`} stroke="#6F452C" strokeWidth="7" strokeLinecap="round" opacity="0.7" />
    <rect x={x + 36} y={y + h - 70} width={w - 72} height="18" rx="7" fill="#4B2E23" />
  </g>
);
