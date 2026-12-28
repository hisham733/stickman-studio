import React from "react";
import type { FC } from "react";
import { Can, Coin, ImpactLines, Sparkle, StreetBackdrop, VendingInterior, VendingMachine } from "./art";
import type { CanColor } from "./art";
import {
  STAND_POSE,
  StickFigure,
  clonePose,
  figureHandWorld,
  mixPose,
} from "./figure";
import type { Expression, Pose } from "./figure";
import { C, clamp, easeInCubic, easeInOutCubic, easeOutCubic, lerp, pulse, ramp, track } from "./theme";

export type SceneProps = {
  readonly frame: number;
  readonly duration: number;
  readonly fps: number;
};

const MACHINE_X = 580;
const MACHINE_Y = 620;

const p = (x: number, y: number) => ({ x, y });

const withPose = (base: Pose, patch: Partial<Pose>): Pose => ({ ...clonePose(base), ...patch });

const cameraWrap = (zoom: number, focusX: number, focusY: number, children: React.ReactNode) => (
  <g
    transform={`translate(${focusX * (1 - zoom)} ${focusY * (1 - zoom)}) scale(${zoom})`}
  >
    {children}
  </g>
);

// ============================================================ SHOT 1 — quiet street

export const Scene1QuietStreet: FC<SceneProps> = ({ frame, duration }) => {
  const zoom = lerp(1.0, 1.035, easeInOutCubic(frame / duration));
  const breathe = Math.sin(frame * 0.22) * 3;
  const lookX = track(frame, [
    [0, 0.2],
    [14, 0.25],
    [26, 0.85],
    [44, 0.9],
  ]);
  const pose = withPose(STAND_POSE, {
    shoulder: p(2, -394 + breathe * 0.35),
    head: p(10 + lookX * 3, -466 + breathe * 0.5),
    handL: p(-30, -216 + breathe * 0.3),
    handR: p(48, -214 + breathe * 0.3),
    elbowL: p(-38, -330),
    elbowR: p(42, -330),
  });
  const sweat = ramp(frame, 16, 30) * (1 - ramp(frame, 34, 44));
  return (
    <svg viewBox="0 0 1080 1920" width="100%" height="100%" style={{ display: "block" }}>
      {cameraWrap(zoom, 540, 1100, (
        <>
          <StreetBackdrop frame={frame} warmPulse={0.96 + 0.04 * Math.sin(frame * 0.2)} showDrain />
          <VendingMachine x={MACHINE_X} y={MACHINE_Y} glow={0.95 + 0.05 * Math.sin(frame * 0.25)} />
          <StickFigure
            x={336}
            y={1526}
            scale={1.02}
            pose={pose}
            expression="tired"
            lookX={lookX}
            lookY={0.15}
            blink={ramp(frame, 34, 37) > 0 && frame < 40 ? 1 : 0}
          />
          {sweat > 0.01 ? (
            <ellipse cx={300} cy={1052 + ramp(frame, 16, 44) * 32} rx={7} ry={10} fill="#8fd4ff" opacity={0.7 * sweat} />
          ) : null}
        </>
      ))}
    </svg>
  );
};

// ============================================================ SHOT 2 — one last coin

export const Scene2LastCoin: FC<SceneProps> = ({ frame, duration }) => {
  const zoom = lerp(1.0, 1.05, easeInOutCubic(frame / duration));
  const scale = 2.06;
  const cx = 414;
  const cy = 2040;
  const pocketIn = ramp(frame, 2, 10);
  const pullOut = ramp(frame, 10, 20);
  const settle = ramp(frame, 20, 27);
  const hesitate = Math.sin(frame * 1.1) * (frame > 27 && frame < 36 ? 0.6 : 0.15);

  const handX = lerp(lerp(50, 36, pocketIn), lerp(36, 120, easeOutCubic(pullOut)), 1);
  const handY = lerp(lerp(-216, -246, pocketIn), lerp(-246, -366, easeOutCubic(pullOut)), 1) - settle * 22 + hesitate;
  const elbowX = lerp(44, 78, pullOut);
  const elbowY = lerp(-332, -316, pullOut);

  const pose = withPose(STAND_POSE, {
    shoulder: p(2 - settle * 3, -398),
    head: p(8 + settle * 4 + (frame > 33 ? 6 : 0), -470 + Math.sin(frame * 0.25) * 1.6),
    elbowR: p(elbowX, elbowY),
    handR: p(handX, handY + settle * 20),
    handL: p(-34, -214),
  });

  const headTurn = track(frame, [
    [0, 0],
    [22, 0],
    [30, 1],
    [38, 1],
    [44, 1],
  ]);
  const lookX = track(frame, [
    [0, 0.3],
    [8, 0.1],
    [15, 0.25],
    [20, 0.3],
    [27, 0.35],
    [33, 0.95],
    [44, 1],
  ]);
  const lookY = track(frame, [
    [0, 0.2],
    [10, 0.7],
    [17, 0.4],
    [22, 0.7],
    [30, 0.65],
    [36, 0.1],
    [44, 0],
  ]);
  const expression: Expression =
    frame < 10 ? "tired" : frame < 30 ? "sad" : frame < 36 ? "hesitant" : "resolved";
  const coinVisible = frame >= 11;
  const coinWorld = figureHandWorld(cx, cy, scale, pose, "R");
  const coinR = 31;
  const glint = pulse(frame, 22, 9);
  return (
    <svg viewBox="0 0 1080 1920" width="100%" height="100%" style={{ display: "block" }}>
      <defs>
        <radialGradient id="lc-s2-warm" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffb347" stopOpacity="0.5" />
          <stop offset="55%" stopColor="#ff8a3d" stopOpacity="0.17" />
          <stop offset="100%" stopColor="#ff8a3d" stopOpacity="0" />
        </radialGradient>
      </defs>
      {cameraWrap(zoom, 520, 1000, (
        <>
          <g transform="translate(-180 -140) scale(1.24)">
            <StreetBackdrop frame={frame} warmPulse={1} dim={0.8} showDrain={false} />
          </g>
          <rect x={0} y={0} width={1080} height={1920} fill="#050816" opacity={0.35} />
          <ellipse cx={1000} cy={1120} rx={640} ry={900} fill="url(#lc-s2-warm)" />
          {/* hint of machine edge on the right */}
          <rect x={946} y={330} width={160} height={1280} rx={26} fill="#0e1429" stroke="#3b4872" strokeWidth={6} opacity={0.9} />
          <rect x={966} y={400} width={110} height={210} rx={12} fill="#ffb347" opacity={0.2} />
          <StickFigure
            x={cx}
            y={cy}
            scale={scale}
            pose={pose}
            expression={expression}
            lookX={lookX}
            lookY={lookY}
            blink={ramp(frame, 14, 16) > 0 && frame < 18 ? 1 : 0}
            showShadow={false}
          />
          {coinVisible ? (
            <>
              <Coin
                x={coinWorld.x + 4 + settle * 10}
                y={coinWorld.y - 16 - settle * 14}
                r={coinR}
                rotation={Math.sin(frame * 0.4) * 6 - 8}
                shine={0.6 + glint * 0.4}
              />
              <Sparkle
                x={coinWorld.x + coinR * 0.8}
                y={coinWorld.y - coinR * 1.5}
                size={18 + glint * 14}
                opacity={0.35 + glint * 0.65}
                color="#fff3b0"
              />
              {frame >= 20 && frame <= 28 ? (
                <Sparkle x={coinWorld.x - 28} y={coinWorld.y - 24} size={9 * pulse(frame, 24, 6)} opacity={0.8} color="#ffe58f" />
              ) : null}
            </>
          ) : null}
          {/* pocket fold detail */}
          <g transform={`translate(${cx - 20} ${cy - 246 * scale})`}>
            <path
              d="M0 0 q52 22 104 -2"
              fill="none"
              stroke={C.outline}
              strokeWidth={10}
              strokeLinecap="round"
              opacity={0.55}
            />
          </g>
        </>
      ))}
    </svg>
  );
};

// ============================================================ SHOT 3 — insert coin + press button

const FingeredHand: FC<{
  readonly x: number;
  readonly y: number;
  readonly fingerX: number;
  readonly fingerY: number;
  readonly press?: number;
}> = ({ x, y, fingerX, fingerY, press = 0 }) => {
  const dx = fingerX - x;
  const dy = fingerY - y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const palmX = x - ux * 64;
  const palmY = y - uy * 64;
  const tipX = x + ux * 34 - ux * press * 14;
  const tipY = y + uy * 34 - uy * press * 14;
  return (
    <g>
      {/* forearm */}
      <line x1={palmX - ux * 900} y1={palmY - uy * 900} x2={palmX} y2={palmY} stroke={C.outline} strokeWidth={128} strokeLinecap="round" />
      <line x1={palmX - ux * 900} y1={palmY - uy * 900} x2={palmX} y2={palmY} stroke={C.hoodieLight} strokeWidth={108} strokeLinecap="round" />
      {/* palm */}
      <circle cx={palmX} cy={palmY} r={74} fill={C.skin} stroke={C.outline} strokeWidth={14} />
      {/* index finger */}
      <line x1={palmX + ux * 40} y1={palmY + uy * 40} x2={tipX} y2={tipY} stroke={C.outline} strokeWidth={54} strokeLinecap="round" />
      <line x1={palmX + ux * 40} y1={palmY + uy * 40} x2={tipX} y2={tipY} stroke={C.skin} strokeWidth={34} strokeLinecap="round" />
      {/* thumb */}
      <line x1={palmX - uy * 44} y1={palmY + ux * 44} x2={palmX - uy * 40 + ux * 32} y2={palmY + ux * 40 + uy * 32} stroke={C.outline} strokeWidth={40} strokeLinecap="round" />
      <line x1={palmX - uy * 44} y1={palmY + ux * 44} x2={palmX - uy * 40 + ux * 32} y2={palmY + ux * 40 + uy * 32} stroke={C.skin} strokeWidth={24} strokeLinecap="round" />
    </g>
  );
};

export const Scene3InsertCoin: FC<SceneProps> = ({ frame, duration }) => {
  const zoom = lerp(1.0, 1.045, easeInOutCubic(frame / duration));
  const slot = { x: 648, y: 588 };
  const button = { x: 462, y: 884 };

  const insertPhase = ramp(frame, 0, 6);
  const coinIn = frame >= 0 && frame <= 7;
  const coinDrop = easeInCubic(ramp(frame, 5, 8));
  const withdraw = ramp(frame, 7, 13);

  const pressApproach = ramp(frame, 13, 19);
  const pressDown = pulse(frame, 22, 2.2);
  const recoil = ramp(frame, 22, 26);
  const selected = frame >= 21;
  const ring = pulse(frame, 22, 7);

  // hand position: coin insertion 0-13, then button 13-29
  let handX = 0;
  let handY = 0;
  let fingerX = 0;
  let fingerY = 0;
  if (frame < 13) {
    handX = lerp(170, slot.x - 44, easeOutCubic(insertPhase));
    handY = lerp(780, slot.y, easeOutCubic(insertPhase));
    if (withdraw > 0) {
      handX = lerp(handX, 120, easeOutCubic(withdraw));
      handY = lerp(handY, 690, easeOutCubic(withdraw));
    }
    fingerX = slot.x;
    fingerY = slot.y;
  } else {
    handX = lerp(110, button.x - 38, easeOutCubic(pressApproach));
    handY = lerp(790, button.y + 44, easeOutCubic(pressApproach));
    if (recoil > 0) {
      handX -= recoil * 34;
      handY -= recoil * 10;
    }
    fingerX = button.x;
    fingerY = button.y + 6;
  }

  const panelButtons: Array<{ id: string; x: number; y: number; color: CanColor }> = [
    { id: "A1", x: 462, y: 884, color: "orange" },
    { id: "A2", x: 704, y: 884, color: "cyan" },
    { id: "B1", x: 462, y: 1084, color: "purple" },
    { id: "B2", x: 704, y: 1084, color: "lime" },
    { id: "C1", x: 462, y: 1284, color: "blue" },
    { id: "C2", x: 704, y: 1284, color: "red" },
  ];

  return (
    <svg viewBox="0 0 1080 1920" width="100%" height="100%" style={{ display: "block" }}>
      <defs>
        <linearGradient id="lc-s3-body" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#202a4d" />
          <stop offset="45%" stopColor="#121830" />
          <stop offset="100%" stopColor="#070a16" />
        </linearGradient>
        <linearGradient id="lc-s3-panel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1c2544" />
          <stop offset="100%" stopColor="#0b1022" />
        </linearGradient>
        <radialGradient id="lc-s3-warm" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffb347" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#ffb347" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="lc-s3-btn" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffe9b0" stopOpacity="0.9" />
          <stop offset="45%" stopColor="#ffb347" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#ff8a3d" stopOpacity="0" />
        </radialGradient>
      </defs>
      {cameraWrap(zoom, 540, 900, (
        <>
          <rect width={1080} height={1920} fill="#070a16" />
          {/* machine body background */}
          <rect x={-40} y={-40} width={1160} height={2000} fill="url(#lc-s3-body)" />
          {/* window edge on the left with cans */}
          <rect x={-40} y={150} width={250} height={1500} fill="#0c1024" stroke="#3c4a74" strokeWidth={8} />
          <rect x={-30} y={170} width={220} height={1460} fill="#161226" />
          <ellipse cx={160} cy={600} rx={220} ry={300} fill="url(#lc-s3-warm)" opacity={0.7} />
          {[380, 660, 940, 1220].map((y, i) => (
            <g key={y}>
              <rect x={-20} y={y + 110} width={230} height={14} fill="#7f90b8" opacity={0.6} />
              <Can x={70} y={y + 40} w={64} h={120} color={(["cyan", "orange", "purple", "lime"] as CanColor[])[i]} />
            </g>
          ))}
          <rect x={-40} y={150} width={250} height={1500} fill="none" stroke="#ffd27a" strokeWidth={4} opacity={0.16} />

          {/* control panel */}
          <rect x={272} y={210} width={736} height={1500} rx={44} fill="url(#lc-s3-panel)" stroke="#40507f" strokeWidth={10} />
          <rect x={300} y={238} width={680} height={1444} rx={32} fill="none" stroke="#5a6b9c" strokeWidth={3} opacity={0.4} />
          {[[312, 250], [996, 250], [312, 1670], [996, 1670]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={12} fill="#2a3558" stroke="#6e7fae" strokeWidth={3} />
          ))}

          {/* LED display */}
          <rect x={350} y={296} width={580} height={168} rx={22} fill="#041018" stroke="#2d3d5c" strokeWidth={7} />
          <rect x={366} y={312} width={548} height={136} rx={14} fill="#06141d" />
          <text
            x={640}
            y={410}
            textAnchor="middle"
            fontFamily='"DejaVu Sans Mono", monospace'
            fontSize={108}
            fontWeight={800}
            fill={selected ? "#7ff3ff" : "#2c4a58"}
            opacity={selected ? 0.95 + 0.05 * Math.sin(frame) : 0.85}
          >
            {frame < 15 ? "---" : selected ? "A1" : "..."}
          </text>
          <circle cx={892} cy={380} r={14} fill={selected ? "#7cffb2" : "#2f4a57"} />
          <circle cx={892} cy={380} r={26} fill={selected ? "#7cffb2" : "#2f4a57"} opacity={0.2} />

          {/* coin slot */}
          <rect x={520} y={516} width={256} height={180} rx={26} fill="#121a31" stroke="#4a5b8d" strokeWidth={7} />
          <rect x={slot.x - 18} y={slot.y - 54} width={36} height={108} rx={8} fill="#03050c" stroke="#ffb347" strokeWidth={5} opacity={0.95} />
          <rect x={slot.x - 10} y={slot.y - 44} width={20} height={88} rx={5} fill="#000000" />
          <ellipse cx={slot.x} cy={slot.y} rx={74} ry={104} fill="url(#lc-s3-warm)" opacity={0.55 + pulse(frame, 6, 5) * 0.4} />
          <text x={648} y={744} textAnchor="middle" fontSize={30} fontWeight={700} letterSpacing={4} fill="#9db0d8" fontFamily='"DejaVu Sans", Arial, sans-serif'>
            INSERT COIN
          </text>

          {/* buttons */}
          {panelButtons.map((b) => {
            const isSel = b.id === "A1";
            const pressOffset = isSel ? pressDown * 12 : 0;
            const lit = isSel && selected;
            return (
              <g key={b.id} transform={`translate(${b.x} ${b.y + pressOffset})`}>
                {isSel && ring > 0.01 ? (
                  <circle r={128 + (1 - ring) * 60} fill="url(#lc-s3-btn)" opacity={ring * 0.9} />
                ) : null}
                <rect x={-92} y={-78} width={184} height={156} rx={24} fill={lit ? "#ffcf7a" : "#1b2440"} stroke={lit ? "#fff1c0" : "#4f6090"} strokeWidth={7} />
                <circle cx={0} cy={-10} r={34} fill={lit ? "#ff9a3d" : CAN_BUTTON_COLOR[b.color]} opacity={lit ? 1 : 0.72} />
                <text y={52} textAnchor="middle" fontSize={30} fontWeight={800} fill={lit ? "#3b1e05" : "#b7c5e6"} fontFamily='"DejaVu Sans", Arial, sans-serif'>
                  {b.id}
                </text>
              </g>
            );
          })}

          {/* coin dropping into slot */}
          {coinIn ? (
            <Coin
              x={lerp(handX + 52, slot.x, easeOutCubic(insertPhase))}
              y={lerp(handY, slot.y, easeOutCubic(insertPhase)) + coinDrop * 4}
              r={48}
              rotation={lerp(-24, 88, insertPhase) + coinDrop * 80}
              opacity={1 - coinDrop}
            />
          ) : null}

          {/* hand */}
          <FingeredHand
            x={handX}
            y={handY}
            fingerX={fingerX}
            fingerY={frame < 13 ? fingerY : fingerY + pressDown * 12}
            press={pressDown}
          />

          {/* click flash on button */}
          {ring > 0.01 ? (
            <circle cx={button.x} cy={button.y} r={110 + (1 - ring) * 90} fill="none" stroke="#ffe9b0" strokeWidth={8 * ring} opacity={ring} />
          ) : null}

          {/* vignette */}
          <rect width={1080} height={1920} fill="#000000" opacity={0.06} />
        </>
      ))}
    </svg>
  );
};

const CAN_BUTTON_COLOR: Record<CanColor, string> = {
  cyan: "#38d6ff",
  orange: "#ff9a3d",
  purple: "#b48cff",
  lime: "#9be36b",
  red: "#ff7a7a",
  blue: "#5aa9ff",
};

// ============================================================ SHOT 4 — stuck can + disbelief

export const Scene4StuckCan: FC<SceneProps> = ({ frame, duration }) => {
  const cut = 25;
  if (frame < cut) {
    const zoom = lerp(1.0, 1.06, easeInOutCubic(frame / cut));
    return (
      <svg viewBox="0 0 1080 1920" width="100%" height="100%" style={{ display: "block" }}>
        {cameraWrap(zoom, 620, 1180, <VendingInterior frame={frame} duration={cut} />)}
      </svg>
    );
  }
  const local = frame - cut;
  const rDuration = duration - cut;
  const scale = 2.12;
  const cx = 410;
  const cy = 2020;
  const fade = ramp(local, 1, 6);
  const recoil = easeOutCubic(ramp(local, 5, 14));
  const headDrop = ramp(local, 7, 17);
  const lookX = track(local, [
    [0, 0.8],
    [5, 0.75],
    [12, 0.4],
    [20, 0.2],
  ]);
  const pose = withPose(STAND_POSE, {
    shoulder: p(2 - recoil * 8, -398 + headDrop * 8),
    head: p(8 - recoil * 6, -470 + headDrop * 14),
    handL: p(-30, -214),
    handR: p(44 - recoil * 6, -216 + headDrop * 10),
    elbowR: p(38, -330 + headDrop * 6),
  });
  const expression: Expression = local < 5 ? "hopeful" : local < 8 ? "surprised" : "disbelief";
  return (
    <svg viewBox="0 0 1080 1920" width="100%" height="100%" style={{ display: "block" }}>
      <defs>
        <radialGradient id="lc-s4-warm" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffb347" stopOpacity="0.5" />
          <stop offset="55%" stopColor="#ff8a3d" stopOpacity="0.15" />
          <stop offset="100%" stopColor="#ff8a3d" stopOpacity="0" />
        </radialGradient>
      </defs>
      {cameraWrap(1.0 + 0.04 * ramp(local, 0, rDuration), 520, 1020, (
        <>
          <g transform="translate(-180 -140) scale(1.24)">
            <StreetBackdrop frame={frame} warmPulse={1} dim={0.78} showDrain={false} />
          </g>
          <rect x={0} y={0} width={1080} height={1920} fill="#050816" opacity={0.36} />
          <ellipse cx={1000} cy={1120} rx={640} ry={900} fill="url(#lc-s4-warm)" />
          <StickFigure
            x={cx}
            y={cy}
            scale={scale}
            pose={pose}
            expression={expression}
            lookX={lookX}
            lookY={lerp(0, 0.15, ramp(local, 4, 12))}
            blink={fade > 0 && local < 4 ? 1 : 0}
            showShadow={false}
          />
          {local < 3 ? (
            <Sparkle x={cx + 132 * scale} y={cy - 470 * scale} size={26 * (1 - local / 3)} opacity={0.8} color="#ffe58f" />
          ) : null}
        </>
      ))}
    </svg>
  );
};

// ============================================================ SHOT 5 — shake the machine

const gripPose = (): Pose =>
  withPose(STAND_POSE, {
    hip: p(10, -238),
    shoulder: p(36, -378),
    head: p(42, -450),
    elbowL: p(80, -292),
    handL: p(116, -262),
    elbowR: p(86, -332),
    handR: p(118, -350),
    kneeL: p(-46, -128),
    footL: p(-60, -4),
    kneeR: p(38, -124),
    footR: p(50, -4),
  });

export const Scene5ShakeMachine: FC<SceneProps> = ({ frame, duration }) => {
  const tilt = track(frame, [
    [0, 0],
    [5, 0],
    [8, -1.9],
    [12, 1.7],
    [16, -1.3],
    [20, 0.5],
    [22, 0.7],
    [25, -2.1],
    [29, 1.8],
    [33, -1.1],
    [36, 0.5],
    [40, -1.5],
    [44, 0],
  ]);
  const tiltRad = (tilt * Math.PI) / 180;
  const contactDx = 350 * Math.sin(tiltRad);
  const strainPhase = Math.abs(tilt) / 2.1;
  const shakeActive = ramp(frame, 5, 8) * (1 - ramp(frame, 42, 45));
  const jiggle = shakeActive * (0.7 + 0.3 * Math.sin(frame * 2.4));
  const shakeX = tilt * 2.2;

  const base = gripPose();
  const pose: Pose = {
    ...base,
    hip: p(base.hip.x + contactDx * 0.12, base.hip.y + strainPhase * 6),
    shoulder: p(base.shoulder.x + contactDx * 0.55, base.shoulder.y + strainPhase * 5),
    head: p(base.head.x + contactDx * 0.6, base.head.y + strainPhase * 5),
    elbowL: p(base.elbowL.x + contactDx * 0.8, base.elbowL.y + strainPhase * 4),
    handL: p(base.handL.x + contactDx, base.handL.y + strainPhase * 3),
    elbowR: p(base.elbowR.x + contactDx * 0.8, base.elbowR.y + strainPhase * 4),
    handR: p(base.handR.x + contactDx, base.handR.y + strainPhase * 3),
  };
  const expression: Expression = frame < 5 ? "frustrated" : strainPhase > 0.55 ? "strain" : "frustrated";
  const zoom = lerp(1.0, 1.035, easeInOutCubic(frame / duration));
  return (
    <svg viewBox="0 0 1080 1920" width="100%" height="100%" style={{ display: "block" }}>
      {cameraWrap(zoom, 520, 1180, (
        <>
          <StreetBackdrop frame={frame} warmPulse={0.85 + 0.15 * Math.sin(frame * 0.9)} showDrain />
          <VendingMachine
            x={MACHINE_X}
            y={MACHINE_Y}
            tilt={tilt}
            shakeX={shakeX}
            jiggle={jiggle}
            glow={0.9 + 0.1 * Math.sin(frame * 1.3)}
          />
          <StickFigure
            x={468}
            y={1525}
            scale={1.06}
            pose={pose}
            expression={expression}
            lookX={0.9}
            lookY={0.15}
          />
          {/* sweat and effort sparks */}
          {shakeActive > 0.2
            ? [0, 1, 2].map((i) => {
                const t = (frame * 1.4 + i * 2.1) % 3;
                return (
                  <circle
                    key={i}
                    cx={440 + i * 22 - t * 28}
                    cy={1010 - t * 26 + i * 14}
                    r={6 - t}
                    fill="#9bd8ff"
                    opacity={clamp(0.8 - t * 0.25) * shakeActive}
                  />
                );
              })
            : null}
          <ImpactLines x={590} y={1190} amount={shakeActive * 0.5 * strainPhase} color="#ffd27a" />
          {frame < 7 ? (
            <path d="M478 1050 q-16 26 -2 44" fill="none" stroke="#8fb3ff" strokeWidth={5} opacity={0.35} strokeLinecap="round" />
          ) : null}
        </>
      ))}
    </svg>
  );
};

// ============================================================ SHOT 6 — give up

export const Scene6GiveUp: FC<SceneProps> = ({ frame, duration }) => {
  const settleTilt = frame < 8 ? 0.45 * Math.exp(-frame * 0.45) * Math.sin(frame * 1.8) : 0;
  const stepProgress = ramp(frame, 4, 17);
  const x = lerp(468, 386, easeInOutCubic(stepProgress));
  const stepPhase = stepProgress * Math.PI * 2;
  const stepLiftL = Math.max(0, Math.sin(stepPhase)) * 20;
  const stepLiftR = Math.max(0, -Math.sin(stepPhase)) * 20;
  const bob = Math.abs(Math.sin(stepPhase)) * 7;

  const release = ramp(frame, 0, 6);
  const drop = ramp(frame, 10, 20);
  const start = gripPose();
  const end = withPose(STAND_POSE, {
    hip: p(-2, -246 + drop * 8),
    shoulder: p(-4, -394 + drop * 24),
    head: p(-2 + drop * 2, -464 + drop * 34),
    elbowL: p(-40, -326 + drop * 14),
    handL: p(-34, -212 + drop * 8),
    elbowR: p(36, -322 + drop * 18),
    handR: p(34 - drop * 4, -208 + drop * 10),
    kneeL: p(-30, -132),
    footL: p(-44, -4),
    kneeR: p(30, -132),
    footR: p(38, -4),
  });
  const pose: Pose = {
    ...mixPose(start, end, clamp(release * 0.7 + drop * 0.3)),
    hip: p(lerp(start.hip.x, end.hip.x, clamp(stepProgress * 0.7 + drop * 0.3)), lerp(start.hip.y, end.hip.y, drop) - bob),
    shoulder: p(lerp(start.shoulder.x, end.shoulder.x, clamp(stepProgress * 0.5 + drop * 0.5)), lerp(start.shoulder.y, end.shoulder.y, drop) - bob * 0.5),
    head: p(lerp(start.head.x, end.head.x, clamp(stepProgress * 0.5 + drop * 0.5)), lerp(start.head.y, end.head.y, drop) - bob * 0.4),
    kneeL: p(lerp(start.kneeL.x, end.kneeL.x, stepProgress), lerp(start.kneeL.y, end.kneeL.y, stepProgress) - stepLiftL * 0.5),
    footL: p(lerp(start.footL.x, end.footL.x, stepProgress), lerp(start.footL.y, end.footL.y, stepProgress) - stepLiftL),
    kneeR: p(lerp(start.kneeR.x, end.kneeR.x, stepProgress), lerp(start.kneeR.y, end.kneeR.y, stepProgress) - stepLiftR * 0.5),
    footR: p(lerp(start.footR.x, end.footR.x, stepProgress), lerp(start.footR.y, end.footR.y, stepProgress) - stepLiftR),
    elbowL: p(lerp(start.elbowL.x, end.elbowL.x, clamp(stepProgress * 0.5 + drop * 0.5)), lerp(start.elbowL.y, end.elbowL.y, drop)),
    handL: p(lerp(start.handL.x, end.handL.x, clamp(stepProgress * 0.5 + drop * 0.5)), lerp(start.handL.y, end.handL.y, drop)),
    elbowR: p(lerp(start.elbowR.x, end.elbowR.x, clamp(stepProgress * 0.5 + drop * 0.5)), lerp(start.elbowR.y, end.elbowR.y, drop)),
    handR: p(lerp(start.handR.x, end.handR.x, clamp(stepProgress * 0.5 + drop * 0.5)), lerp(start.handR.y, end.handR.y, drop)),
  };

  const expression: Expression = frame < 7 ? "frustrated" : frame < 10 ? "tired" : "gaveup";
  const breath = Math.sin(frame * 0.22) * 2 * ramp(frame, 18, 24);
  const exhale = ramp(frame, 17, 20) * (1 - ramp(frame, 22, 29));
  const zoom = lerp(1.02, 1.0, easeInOutCubic(frame / duration));
  return (
    <svg viewBox="0 0 1080 1920" width="100%" height="100%" style={{ display: "block" }}>
      {cameraWrap(zoom, 520, 1180, (
        <>
          <StreetBackdrop frame={frame} warmPulse={0.9 + 0.1 * Math.sin(frame * 0.3)} showDrain />
          <VendingMachine x={MACHINE_X} y={MACHINE_Y} tilt={settleTilt} jiggle={0.12 * Math.exp(-frame * 0.15)} />
          <StickFigure
            x={x}
            y={1525}
            scale={1.05}
            pose={{
              ...pose,
              shoulder: p(pose.shoulder.x, pose.shoulder.y + breath * 0.4),
              head: p(pose.head.x, pose.head.y + breath * 0.6),
            }}
            expression={expression}
            lookX={track(frame, [
              [0, 0.9],
              [8, 0.7],
              [17, 0.15],
              [29, 0.05],
            ])}
            lookY={track(frame, [
              [0, 0.1],
              [17, 0.6],
              [29, 0.8],
            ])}
            blink={ramp(frame, 23, 25) > 0 && frame < 28 ? 1 : 0}
          />
          {exhale > 0.01 ? (
            <g opacity={exhale * 0.75}>
              <ellipse cx={x + 90} cy={1518 - 470 * 1.05} rx={24} ry={16} fill="#cfe0ff" opacity={0.35} />
              <ellipse cx={x + 124} cy={1500 - 470 * 1.05} rx={18} ry={12} fill="#cfe0ff" opacity={0.28} />
              <ellipse cx={x + 154} cy={1486 - 470 * 1.05} rx={12} ry={8} fill="#cfe0ff" opacity={0.2} />
            </g>
          ) : null}
        </>
      ))}
    </svg>
  );
};

// ============================================================ SHOT 7 — can drops + delighted reach

export const Scene7CanDrops: FC<SceneProps> = ({ frame, duration }) => {
  const cut = 15;
  if (frame < cut) {
    const local = frame;
    const fall = easeInCubic(ramp(local, 0, 6));
    const dropY = lerp(260, 1010, fall);
    const bounceT = local >= 6 && local <= 9 ? Math.sin(((local - 6) / 3) * Math.PI) : 0;
    const impact = pulse(local, 6, 3.5);
    const canRotation = lerp(-30, 86, easeOutCubic(ramp(local, 0, 6))) + bounceT * 8;
    const canY = dropY - bounceT * 58;
    const squash = local >= 6 && local < 8 ? pulse(local, 6.5, 1.6) : 0;
    const handReach = easeOutCubic(ramp(local, 9, 15));
    return (
      <svg viewBox="0 0 1080 1920" width="100%" height="100%" style={{ display: "block" }}>
        <defs>
          <linearGradient id="lc-s7-cab" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1d2545" />
            <stop offset="55%" stopColor="#11172e" />
            <stop offset="100%" stopColor="#070a16" />
          </linearGradient>
          <radialGradient id="lc-s7-tray" cx="50%" cy="58%" r="55%">
            <stop offset="0%" stopColor="#ffb347" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#ffb347" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width={1080} height={1920} fill="#070a16" />
        <rect x={30} y={40} width={1020} height={1840} rx={52} fill="url(#lc-s7-cab)" stroke="#3d4a76" strokeWidth={12} />
        {/* upper machine hints */}
        <rect x={90} y={90} width={900} height={220} rx={34} fill="#0a0f20" stroke="#2f3c60" strokeWidth={6} />
        <text x={540} y={232} textAnchor="middle" fontSize={74} fontWeight={900} letterSpacing={12} fill="#ffd27a" opacity={0.35} fontFamily='"DejaVu Sans", Arial, sans-serif'>
          PICK UP
        </text>
        {/* tray recess */}
        <rect x={130} y={640} width={820} height={760} rx={54} fill="#04060d" stroke="#4b5c8f" strokeWidth={12} />
        <rect x={160} y={670} width={760} height={700} rx={40} fill="#02040a" />
        <rect x={160} y={670} width={760} height={700} rx={40} fill="url(#lc-s7-tray)" opacity={0.65 + impact * 0.9} />
        <rect x={130} y={640} width={820} height={54} rx={24} fill="#2b3760" stroke="#5d6fa3" strokeWidth={4} />
        <rect x={160} y={1268} width={760} height={40} rx={16} fill="#3a4877" opacity={0.85} />
        {/* flap */}
        <path d="M400 700 L680 700 L640 790 L440 790 Z" fill="#1a223c" stroke="#6d7eb0" strokeWidth={5} opacity={0.9} />
        {/* falling can */}
        <Can x={540} y={canY} w={176} h={300} color="orange" rotation={canRotation} squash={squash} />
        <ellipse cx={540} cy={1240} rx={150} ry={22} fill="#000000" opacity={0.35 * fall} />
        {impact > 0.01 ? (
          <>
            <ImpactLines x={540} y={1245} amount={impact} color="#ffe3a8" />
            <ellipse cx={540} cy={1220} rx={200 + (1 - impact) * 80} ry={70 + (1 - impact) * 20} fill="none" stroke="#ffd27a" strokeWidth={8 * impact} opacity={impact} />
          </>
        ) : null}
        {/* reaching fingers from left */}
        {handReach > 0.01 ? (
          <g transform={`translate(${lerp(-260, 300, handReach)} 1180)`}>
            <line x1={-900} y1={0} x2={0} y2={0} stroke={C.outline} strokeWidth={150} strokeLinecap="round" />
            <line x1={-900} y1={0} x2={0} y2={0} stroke={C.hoodieLight} strokeWidth={128} strokeLinecap="round" />
            <circle cx={0} cy={0} r={92} fill={C.skin} stroke={C.outline} strokeWidth={16} />
            <rect x={56} y={-62} width={140} height={46} rx={23} fill={C.skin} stroke={C.outline} strokeWidth={14} />
            <rect x={56} y={-8} width={160} height={46} rx={23} fill={C.skin} stroke={C.outline} strokeWidth={14} />
            <rect x={46} y={46} width={130} height={44} rx={22} fill={C.skin} stroke={C.outline} strokeWidth={14} />
          </g>
        ) : null}
        {local >= 10 ? (
          <Sparkle x={540} y={canY - 150} size={30} opacity={0.8 * ramp(local, 10, 14)} color="#fff0a8" />
        ) : null}
      </svg>
    );
  }

  // part B: character grabs the can
  const local = frame - cut;
  const rDuration = duration - cut;
  const scale = 1.05;
  const cx = 486;
  const cy = 1525;
  const grab = easeOutCubic(ramp(local, 0, 5));
  const lift = easeInOutCubic(ramp(local, 5, 14));
  const bounceY = Math.sin(clamp(grab) * Math.PI) * -6;

  const bendPose = withPose(STAND_POSE, {
    hip: p(22, -236),
    shoulder: p(74, -318),
    head: p(78, -388),
    elbowL: p(20, -286),
    handL: p(-6, -210),
    elbowR: p(160, -268),
    handR: p(206, -170),
    kneeL: p(-16, -128),
    footL: p(-42, -4),
    kneeR: p(66, -116),
    footR: p(84, -4),
  });
  const liftPose = withPose(STAND_POSE, {
    hip: p(4, -246),
    shoulder: p(18, -394),
    head: p(22, -466),
    elbowL: p(-30, -320),
    handL: p(-28, -212),
    elbowR: p(112, -322),
    handR: p(158, -362),
    kneeL: p(-26, -132),
    footL: p(-40, -4),
    kneeR: p(34, -132),
    footR: p(44, -4),
  });
  const basePose = mixPose(bendPose, liftPose, lift);
  const pose = withPose(basePose, {
    shoulder: p(basePose.shoulder.x, basePose.shoulder.y + bounceY),
    head: p(basePose.head.x, basePose.head.y + bounceY),
    handR: p(basePose.handR.x, basePose.handR.y + bounceY),
  });
  const lookX = track(local, [
    [0, 0.9],
    [4, 0.95],
    [9, 0.6],
    [14, 0.4],
  ]);
  const lookY = track(local, [
    [0, 0.8],
    [4, 0.9],
    [8, 0.4],
    [12, 0.1],
    [14, 0],
  ]);
  const expression: Expression = local < 3 ? "surprised" : "delighted";
  const handWorld = figureHandWorld(cx, cy, scale, pose, "R");
  const sparkle = ramp(local, 4, 10);
  const zoom = lerp(1.55, 1.7, easeOutCubic(local / rDuration));
  const trayCan = { x: MACHINE_X + 199, y: MACHINE_Y + 768 };
  const grabbed = easeOutCubic(ramp(local, 0, 5));
  const canX = lerp(trayCan.x, handWorld.x + 20, grabbed);
  const canY = lerp(trayCan.y, handWorld.y - 52, grabbed);
  return (
    <svg viewBox="0 0 1080 1920" width="100%" height="100%" style={{ display: "block" }}>
      {cameraWrap(zoom, 620, 1230, (
        <>
          <StreetBackdrop frame={frame} warmPulse={1} showDrain />
          <VendingMachine x={MACHINE_X} y={MACHINE_Y} trayPulse={0.8 + 0.2 * Math.sin(frame * 0.6)} />
          <StickFigure
            x={cx}
            y={cy}
            scale={scale}
            pose={pose}
            expression={expression}
            lookX={lookX}
            lookY={lookY}
          />
          <Can
            x={canX}
            y={canY}
            w={70}
            h={116}
            color="orange"
            rotation={lerp(18, -14, lift) * grabbed + 10 * (1 - grabbed)}
          />
          {sparkle > 0.01 ? (
            <>
              <Sparkle x={handWorld.x + 70} y={handWorld.y - 130} size={32 * sparkle} opacity={sparkle} color="#fff3b0" />
              <Sparkle x={handWorld.x - 40} y={handWorld.y - 150} size={20 * sparkle} opacity={sparkle * 0.8} color="#ffe58f" />
              <Sparkle x={cx + 180} y={cy - 500} size={24 * sparkle} opacity={sparkle * 0.9} color="#ffd27a" />
            </>
          ) : null}
        </>
      ))}
    </svg>
  );
};

// ============================================================ SHOT 8 — slip, roll, storm drain, freeze

export const Scene8StormDrain: FC<SceneProps> = ({ frame, duration }) => {
  const zoom = lerp(1.0, 1.07, easeInOutCubic(ramp(frame, 10, duration)));
  const scale = 1.05;
  const cx = 432;
  const cy = 1524;

  const slip = ramp(frame, 1, 4);
  const holdPose = withPose(STAND_POSE, {
    hip: p(2, -248),
    shoulder: p(8, -396),
    head: p(12, -470),
    elbowL: p(-38, -330),
    handL: p(-30, -214),
    elbowR: p(72, -382),
    handR: p(128, -398),
    kneeL: p(-28, -134),
    footL: p(-42, -4),
    kneeR: p(30, -134),
    footR: p(40, -4),
  });
  const frozen = ramp(frame, 8, 11);
  const pose = withPose(holdPose, {
    shoulder: p(holdPose.shoulder.x - frozen * 4, holdPose.shoulder.y + frozen * 5),
    head: p(holdPose.head.x + slip * 2, holdPose.head.y + frozen * 3),
    handR: p(holdPose.handR.x + slip * 10, holdPose.handR.y + slip * 14),
    handL: p(holdPose.handL.x - frozen * 3, holdPose.handL.y),
  });

  const expression: Expression = frame < 2 ? "delighted" : frame < 5 ? "surprised" : "frozen";
  const lookX = track(frame, [
    [0, 0.7],
    [4, 0.8],
    [10, 0.2],
    [16, -0.55],
    [22, -0.6],
    [29, -0.6],
  ]);
  const lookY = track(frame, [
    [0, 0],
    [4, 0.35],
    [10, 0.8],
    [16, 0.95],
    [29, 0.95],
  ]);

  // can world path
  const startHand = figureHandWorld(cx, cy, scale, holdPose, "R");
  const start = { x: startHand.x + 20, y: startHand.y - 52 };
  const impact = { x: 505, y: 1636 };
  const fallT = ramp(frame, 2, 10);
  const fallX = lerp(start.x, impact.x, fallT);
  const fallY = lerp(start.y, impact.y, easeInCubic(fallT));
  const bounceT = frame >= 10 && frame <= 13 ? Math.sin(((frame - 10) / 3) * Math.PI) : 0;
  const bounceY = impact.y - bounceT * 44;
  const rollT = easeInOutCubic(ramp(frame, 13, 20));
  const drainPoint = { x: 344, y: 1788 };
  const rollX = lerp(impact.x, drainPoint.x, rollT);
  const rollY = lerp(impact.y, drainPoint.y, rollT);
  const disappear = ramp(frame, 20, 22);
  let canX = start.x;
  let canY = start.y;
  let canRot = 12;
  let canSquash = 0;
  let canOpacity = 1;
  let canScale = 1;
  if (frame >= 2 && frame < 10) {
    canX = fallX;
    canY = fallY;
    canRot = 12 + fallT * 300;
  } else if (frame >= 10 && frame < 13) {
    canX = impact.x;
    canY = bounceY;
    canRot = 12 + 300 + (frame - 10) * 70;
    canSquash = pulse(frame, 10.3, 1.6);
  } else if (frame >= 13) {
    canX = rollX;
    canY = rollY - Math.abs(Math.sin(frame * 1.8)) * 4 * (1 - rollT);
    canRot = 12 + 300 + 210 + rollT * 760;
    canScale = lerp(1, 0.78, rollT);
    canOpacity = 1 - disappear;
  }
  const impactFlash = pulse(frame, 10, 3);
  const drainFlash = ramp(frame, 20, 23) * (1 - ramp(frame, 26, 30) * 0.6);
  const bounceShadowY = frame >= 2 && frame < 13 ? Math.min(impact.y + 34, canY + 120) : 0;

  return (
    <svg viewBox="0 0 1080 1920" width="100%" height="100%" style={{ display: "block" }}>
      {cameraWrap(zoom, 470, 1320, (
        <>
          <StreetBackdrop frame={frame} warmPulse={0.9} showDrain drainGlow={drainFlash} />
          <VendingMachine x={MACHINE_X} y={MACHINE_Y} glow={0.85} />
          <StickFigure
            x={cx}
            y={cy}
            scale={scale}
            pose={pose}
            expression={expression}
            lookX={lookX}
            lookY={lookY}
            blink={0}
          />
          {/* can */}
          {frame >= 2 && canOpacity > 0.01 ? (
            <>
              {frame < 13 ? (
                <ellipse cx={canX} cy={Math.min(bounceShadowY, 1690)} rx={70} ry={14} fill="#000000" opacity={0.3} />
              ) : (
                <ellipse cx={canX} cy={canY + 48 * canScale} rx={58 * canScale} ry={12 * canScale} fill="#000000" opacity={0.34 * canOpacity} />
              )}
              <g opacity={canOpacity}>
                <Can
                  x={canX}
                  y={canY}
                  w={78 * canScale}
                  h={128 * canScale}
                  color="orange"
                  rotation={canRot}
                  squash={canSquash}
                />
              </g>
            </>
          ) : null}
          {frame < 2 ? (
            <Can x={start.x} y={start.y} w={82} h={134} color="orange" rotation={12} />
          ) : null}

          {/* slip and fall motion lines */}
          {frame >= 1 && frame <= 4 ? (
            <g stroke="#ffe3a8" strokeWidth={5} strokeLinecap="round" opacity={0.7 * (1 - ramp(frame, 1, 4))}>
              <path d={`M${start.x - 40} ${start.y + 20} L${start.x - 66} ${start.y + 62}`} />
              <path d={`M${start.x + 20} ${start.y + 60} L${start.x + 16} ${start.y + 96}`} />
            </g>
          ) : null}
          {frame >= 4 && frame < 10 ? (
            <g stroke="#ffe3a8" strokeWidth={4} opacity={0.4} strokeLinecap="round">
              <path d={`M${canX} ${canY - 90} L${canX} ${canY - 130}`} />
              <path d={`M${canX - 24} ${canY - 76} L${canX - 36} ${canY - 112}`} />
              <path d={`M${canX + 24} ${canY - 76} L${canX + 36} ${canY - 112}`} />
            </g>
          ) : null}

          {/* pavement impact */}
          {impactFlash > 0.01 ? (
            <>
              <ImpactLines x={impact.x} y={impact.y + 10} amount={impactFlash} color="#ffe3a8" />
              <ellipse cx={impact.x} cy={impact.y + 24} rx={90 + (1 - impactFlash) * 70} ry={24} fill="none" stroke="#ffd27a" strokeWidth={6 * impactFlash} opacity={impactFlash} />
            </>
          ) : null}

          {/* rolling dust puffs */}
          {frame >= 13 && frame <= 21
            ? [0, 1, 2].map((i) => {
                const t = ((frame - 13) / 8 + i * 0.3) % 1;
                return (
                  <circle
                    key={i}
                    cx={lerp(impact.x + 30, drainPoint.x + 10, clamp(rollT - 0.1 + i * 0.05)) + 20}
                    cy={lerp(impact.y + 22, drainPoint.y + 22, clamp(rollT)) - 6 - t * 8}
                    r={8 + t * 10}
                    fill="#9fb3d9"
                    opacity={(1 - t) * 0.25}
                  />
                );
              })
            : null}

          {/* drain ripple when can disappears */}
          {drainFlash > 0.01 ? (
            <>
              <ellipse
                cx={drainPoint.x}
                cy={drainPoint.y + 22}
                rx={36 + ramp(frame, 20, 27) * 54}
                ry={12 + ramp(frame, 20, 27) * 18}
                fill="none"
                stroke="#7fd7ff"
                strokeWidth={5}
                opacity={drainFlash * 0.8}
              />
              <Sparkle x={drainPoint.x - 28} y={drainPoint.y - 10} size={16} opacity={drainFlash * 0.7} color="#9fe4ff" />
            </>
          ) : null}

          {/* final reaction emphasis lines */}
          {frame >= 22 ? (
            <g opacity={0.5 * ramp(frame, 22, 25)} stroke="#cfe0ff" strokeWidth={4} strokeLinecap="round">
              <path d={`M${cx - 110} ${cy - 500} l-22 -10`} />
              <path d={`M${cx + 130} ${cy - 500} l22 -10`} />
              <path d={`M${cx - 118} ${cy - 440} l-26 8`} />
              <path d={`M${cx + 138} ${cy - 440} l26 8`} />
            </g>
          ) : null}
        </>
      ))}
    </svg>
  );
};
