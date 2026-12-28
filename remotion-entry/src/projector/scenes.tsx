import React from "react";
import { useCurrentFrame } from "remotion";
import {
  Blade,
  BottleWhole,
  BoxClosed3D,
  BoxFront,
  BoxInterior,
  BoxOpen3D,
  DarkBg,
  GlueBottle,
  Lens,
  Marker,
  PaintRoller,
  PhoneCard,
  Sparkle,
  StudioBg,
  SunsetPhoto,
  Syringe,
} from "./art";
import { bob, C, clamp, easeOut, lerp, pulse, ramp, backOut } from "./theme";

const RAD = Math.PI / 180;

const pointOnCircle = (cx: number, cy: number, r: number, deg: number): [number, number] => [
  cx + r * Math.cos(deg * RAD),
  cy + r * Math.sin(deg * RAD),
];

/* ------------------------------------------------------------------ */
/* S1 — draw circles, cut them out                                     */
/* ------------------------------------------------------------------ */
export const S1Bottle: React.FC = () => {
  const f = useCurrentFrame();
  const c1 = ramp(f, 14, 46);
  const c2 = ramp(f, 52, 86);
  const cutFlash = f >= 96 && f < 112 ? Math.sin(((f - 96) / 16) * Math.PI) : 0;

  // marker path
  let mx = 0;
  let my = 0;
  let mrot = 0;
  let mOpacity = 1;
  if (f < 6) {
    mOpacity = ramp(f, 0, 6);
    mx = lerp(1250, 412 + 118 * Math.cos(140 * RAD), easeOut(f, 0, 12));
    my = lerp(660, 806 + 118 * Math.sin(140 * RAD), easeOut(f, 0, 12));
    mrot = 128;
  } else if (f < 46) {
    const t = ramp(f, 14, 46, false);
    const deg = 140 + t * 330;
    [mx, my] = pointOnCircle(412, 806, 118, deg);
    mrot = deg + 90;
  } else if (f < 52) {
    const t = ramp(f, 46, 52);
    const [ax, ay] = pointOnCircle(412, 806, 118, 470);
    const [bx, by] = pointOnCircle(650, 788, 112, 210);
    mx = lerp(ax, bx, t);
    my = lerp(ay, by, t) - Math.sin(t * Math.PI) * 40;
    mrot = lerp(560, 300, t);
  } else if (f < 86) {
    const t = ramp(f, 52, 86, false);
    const deg = 210 + t * 330;
    [mx, my] = pointOnCircle(650, 788, 112, deg);
    mrot = deg + 90;
  } else {
    const t = ramp(f, 86, 104);
    const [ax, ay] = pointOnCircle(650, 788, 112, 540);
    mx = lerp(ax, 1300, t);
    my = lerp(ay, 640, t);
    mrot = 600;
    mOpacity = 1 - ramp(f, 98, 104);
  }

  // blade path for cutting
  let bx = 0;
  let by = 0;
  let brot = 0;
  let bOpacity = 0;
  if (f >= 94 && f < 128) {
    bOpacity = Math.min(ramp(f, 94, 100), 1 - ramp(f, 122, 128));
    if (f < 100) {
      const t = easeOut(f, 94, 100);
      bx = lerp(1120, 412 + 118 * Math.cos(138 * RAD), t);
      by = lerp(420, 806 + 118 * Math.sin(138 * RAD), t);
      brot = 150;
    } else if (f < 112) {
      const deg = 138 + ramp(f, 100, 112, false) * 332;
      [bx, by] = pointOnCircle(412, 806, 118, deg);
      brot = deg + 90;
    } else if (f < 116) {
      const t = ramp(f, 112, 116);
      const [ax, ay] = pointOnCircle(412, 806, 118, 470);
      const [cx2, cy2] = pointOnCircle(650, 788, 112, 208);
      bx = lerp(ax, cx2, t);
      by = lerp(ay, cy2, t) - Math.sin(t * Math.PI) * 30;
      brot = 300;
    } else if (f < 126) {
      const deg = 208 + ramp(f, 116, 126, false) * 332;
      [bx, by] = pointOnCircle(650, 788, 112, deg);
      brot = deg + 90;
    } else {
      const t = ramp(f, 126, 132);
      bx = lerp(650 + 112 * Math.cos(540 * RAD), 1280, t);
      by = lerp(788 + 112 * Math.sin(540 * RAD), 400, t);
      brot = 600;
    }
  }

  const bottleOut = ramp(f, 156, 168);
  const piecePop = backOut(f, 124, 146);
  return (
    <g>
      <StudioBg />
      <g opacity={1 - bottleOut} transform={`translate(${540} 950) scale(${direction(piecePop)} ) translate(-540 -950)`}>
        <BottleWhole circle1={c1} circle2={c2} circleOpacity={1 - ramp(f, 124, 140)} cutFlash={cutFlash} />
        {/* glowing cut-out discs lifting off */}
        {piecePop > 0 ? (
          <g opacity={clamp(piecePop)}>
            <g transform={`translate(${412 + ramp(f, 134, 164) * 25} ${806 - piecePop * 26 - ramp(f, 134, 164) * 24})`}>
              <circle r={118} fill="url(#lensGrad)" stroke="#d9f6ff" strokeWidth={12} />
              <path d="M -70 -50 Q -46 -84 -8 -94" stroke="#ffffff" strokeWidth={12} fill="none" strokeLinecap="round" opacity={0.85} />
            </g>
            <g transform={`translate(${650 - ramp(f, 134, 164) * 20} ${788 - piecePop * 26 - ramp(f, 134, 164) * 24})`}>
              <circle r={112} fill="url(#lensGrad)" stroke="#d9f6ff" strokeWidth={12} />
              <path d="M -60 -52 Q -40 -80 -6 -88" stroke="#ffffff" strokeWidth={12} fill="none" strokeLinecap="round" opacity={0.85} />
            </g>
          </g>
        ) : null}
      </g>
      <Marker x={mx} y={my} rot={mrot} scale={1.02} opacity={mOpacity} />
      <Blade x={bx} y={by} rot={brot} scale={1.05} opacity={bOpacity} />
      <Sparkle x={412} y={690} size={30} opacity={f > 124 && f < 150 ? Math.sin(((f - 124) / 26) * Math.PI) : 0} rot={f * 4} />
      <Sparkle x={742} y={712} size={24} opacity={f > 130 && f < 158 ? Math.sin(((f - 130) / 28) * Math.PI) : 0} rot={-f * 4} />
    </g>
  );
};

// Helper kept tiny so the pop scale never goes negative.
function direction(v: number): number {
  return 1 + (Math.max(0, v) - 1) * 0.02;
}

/* ------------------------------------------------------------------ */
/* S2 — hold two pieces, glue edges, leave tiny gap                    */
/* ------------------------------------------------------------------ */
export const S2Lens: React.FC = () => {
  const f = useCurrentFrame();
  const cx = 540;
  const cy = 850;
  const scale = 0.86;
  const gap = lerp(170, 30, ramp(f, 0, 20));
  const glue = ramp(f, 30, 112);
  const enter = ramp(f, 0, 7);
  // Glue bottle travels around the rim while the glue line is laid down.
  const gAng = lerp(-150, 195, ramp(f, 24, 118));
  const rx = 300 * scale + 30;
  const ry = 320 * scale + 24;
  const gx = cx + rx * Math.cos(gAng * RAD);
  const gy = cy + ry * Math.sin(gAng * RAD);
  const gOpacity = Math.min(ramp(f, 20, 28), 1 - ramp(f, 112, 122));
  const gapPulse = f > 116 ? 0.5 + 0.5 * Math.sin((f - 116) / 5) : 0;
  const gapX = cx;
  const gapY = cy - 320 * scale + 6;
  return (
    <g>
      <StudioBg />
      <g opacity={enter}>
        <Lens cx={cx} cy={cy} scale={scale} gap={gap} glue={glue} rotate={lerp(-6, 0, ramp(f, 0, 24))} uid="s2" />
      </g>
      {/* tiny gap callout */}
      {f > 112 ? (
        <g opacity={clamp(ramp(f, 112, 124))}>
          <circle cx={gapX} cy={gapY} r={30 + gapPulse * 10} fill="none" stroke="#ffffff" strokeWidth={5} opacity={0.5 + gapPulse * 0.4} />
          <circle cx={gapX} cy={gapY} r={11} fill="#2a86b8" stroke="#e9f9ff" strokeWidth={4} />
          <path d={`M ${gapX - 58} ${gapY} L ${gapX - 26} ${gapY} M ${gapX - 44} ${gapY - 12} l -14 12 l 14 12`} stroke="#ffffff" strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d={`M ${gapX + 58} ${gapY} L ${gapX + 26} ${gapY} M ${gapX + 44} ${gapY - 12} l 14 12 l -14 12`} stroke="#ffffff" strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ) : null}
      <GlueBottle x={gx} y={gy} rot={gAng + 90} scale={1.05} opacity={gOpacity} />
      <Sparkle x={cx + 260} y={cy - 210} size={26} opacity={0.5 + 0.5 * Math.sin(f / 6)} rot={f * 2} />
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* S3 — fill the gap with a syringe, seal it                           */
/* ------------------------------------------------------------------ */
export const S3Syringe: React.FC = () => {
  const f = useCurrentFrame();
  const cx = 540;
  const cy = 900;
  const scale = 0.9;
  const water = ramp(f, 26, 98);
  const sealed = ramp(f, 112, 126);
  const gap = lerp(26, 0, sealed);
  const topY = cy - 320 * scale;
  // syringe
  const enter = easeOut(f, 0, 22);
  const leave = ramp(f, 100, 118);
  const sy = lerp(40, topY + 6, enter) + lerp(0, -560, leave);
  const sx = cx + 96 - ramp(f, 0, 22) * 96;
  const srot = -6;
  const sOpacity = Math.min(ramp(f, 0, 6), 1 - ramp(f, 112, 118));
  const plunge = ramp(f, 24, 98);
  const liquid = lerp(1, 0.22, plunge);
  // seal nozzle
  const sealIn = Math.min(ramp(f, 104, 116), 1 - ramp(f, 128, 134));
  return (
    <g>
      <StudioBg />
      <Lens cx={cx} cy={cy} scale={scale} gap={gap} water={water} sealed={sealed} gloss={ramp(f, 100, 122)} bubbleFrame={f} uid="s3" />
      <Syringe x={sx} y={sy} rot={srot} scale={1.34} opacity={sOpacity} plunge={plunge} liquid={liquid} />
      {/* water drops between needle tip and lens gap */}
      {f > 22 && f < 100 ? (
        <g opacity={ramp(f, 22, 30) * (1 - ramp(f, 94, 100))}>
          {[0, 1].map((i) => {
            const t = ((f - 22 + i * 9) % 18) / 18;
            return <circle key={i} cx={cx - 6 + t * 6} cy={topY - 22 + t * 34} r={6 * (1 - t * 0.4)} fill="#8ed9f5" opacity={0.85 * (1 - t)} />;
          })}
        </g>
      ) : null}
      {/* sealant bottle flips in to cap the opening */}
      {sealIn > 0 ? (
        <GlueBottle x={cx} y={topY + 6 - (1 - ramp(f, 104, 116)) * -160} rot={180} scale={0.9} opacity={sealIn * 0.98} />
      ) : null}
      <Sparkle x={cx + 250} y={cy - 190} size={26} opacity={Math.sin(((f - 108) / 24) * Math.PI) * 0.9} rot={f * 3} />
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* S4 — the finished convex lens                                       */
/* ------------------------------------------------------------------ */
export const S4Convex: React.FC = () => {
  const f = useCurrentFrame();
  const cx = 540;
  const cy = 910;
  const squash = lerp(0.42, 1, ramp(f, 0, 26));
  const wobble = Math.sin(f / 13) * 0.03;
  const scale = 1.0 * pulse(f, 0.015, 60) + wobble * 0.1;
  const rotate = lerp(-10, 0, ramp(f, 0, 30));
  return (
    <g>
      <StudioBg />
      <g transform={`translate(${cx} ${cy}) scale(${squash} 1) translate(${-cx} ${-cy})`}>
        <Lens
          cx={cx}
          cy={cy + bob(f, 8, 62)}
          scale={scale}
          rotate={rotate}
          water={1}
          sealed={1}
          gloss={ramp(f, 26, 76)}
          uid="s4"
        />
      </g>
      <Sparkle x={cx - 300} y={cy - 260} size={36} opacity={Math.sin(((f - 20) / 34) * Math.PI)} rot={f * 3} />
      <Sparkle x={cx + 320} y={cy + 180} size={30} opacity={Math.sin(((f - 42) / 36) * Math.PI)} rot={-f * 3} />
      <Sparkle x={cx + 260} y={cy - 300} size={22} opacity={Math.sin(((f - 54) / 30) * Math.PI)} rot={f * 2} />
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* S5 — cardboard box, cut a circular hole, glue ring                  */
/* ------------------------------------------------------------------ */
export const S5Hole: React.FC = () => {
  const f = useCurrentFrame();
  const enter = easeOut(f, 0, 18);
  const cy = lerp(1190, 990, enter);
  const scale = 0.95;
  const holeCx = 540;
  const holeCy = cy + 70 * scale;
  const holeR = 118 * scale;
  const draw = ramp(f, 20, 56);
  const hole = ramp(f, 60, 68);
  const cutFly = ramp(f, 62, 102, false);
  const circleOpacity = 1 - ramp(f, 58, 68);
  const glueRing = ramp(f, 86, 122);
  const gAng = lerp(-110, 250, ramp(f, 82, 124));
  const [gx, gy] = pointOnCircle(holeCx, holeCy, holeR + 30, gAng);
  const gOpacity = Math.min(ramp(f, 78, 86), 1 - ramp(f, 122, 130));
  // marker traces the circle before cutting
  let mx = holeCx + holeR * Math.cos(-110 * RAD);
  let my = holeCy + holeR * Math.sin(-110 * RAD);
  let mrot = 20;
  let mOpacity = 0;
  if (f >= 6 && f < 62) {
    mOpacity = Math.min(ramp(f, 6, 14), 1 - ramp(f, 56, 62));
    if (f < 20) {
      const t = easeOut(f, 6, 20);
      mx = lerp(1260, holeCx + holeR * Math.cos(-110 * RAD), t);
      my = lerp(holeCy - 320, holeCy + holeR * Math.sin(-110 * RAD), t);
    } else {
      const deg = -110 + ramp(f, 20, 56, false) * 356;
      [mx, my] = pointOnCircle(holeCx, holeCy, holeR, deg);
      mrot = deg + 90;
    }
  }
  return (
    <g>
      <StudioBg />
      <BoxFront cx={540} cy={cy} scale={scale} hole={hole} cutFly={cutFly} glueRing={glueRing} opacity={ramp(f, 0, 6)} />
      {/* ink circle being drawn */}
      {circleOpacity > 0 ? (
        <circle
          cx={holeCx}
          cy={holeCy}
          r={holeR}
          fill="none"
          stroke={C.ink}
          strokeWidth={10}
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={`${draw} 1`}
          transform={`rotate(-110 ${holeCx} ${holeCy})`}
          opacity={circleOpacity}
        />
      ) : null}
      <Marker x={mx} y={my} rot={mrot} scale={0.92} opacity={mOpacity} />
      <GlueBottle x={gx} y={gy} rot={gAng + 90} scale={0.72} opacity={gOpacity} />
      <Sparkle x={holeCx + 190} y={holeCy - 210} size={26} opacity={Math.sin(((f - 62) / 26) * Math.PI)} rot={f * 4} />
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* S6 — glue the lens over the hole, paint the inside black            */
/* ------------------------------------------------------------------ */
export const S6Paint: React.FC = () => {
  const f = useCurrentFrame();
  const frontPhase = f < 42;
  const frontOut = 1 - ramp(f, 28, 38);
  const interIn = Math.min(ramp(f, 34, 46), 1 - ramp(f, 126, 138));
  const boxIn = ramp(f, 136, 154);
  // lens drops onto the hole during the front phase
  const lensDrop = easeOut(f, 0, 22);
  const lensIn = ramp(f, 4, 22) * (lensDrop > 0 ? 1 : 0);
  const lensY = lerp(-520, 0, lensDrop);

  // paint progress over frames 46..118 (three horizontal passes)
  const p = ramp(f, 46, 118, false);
  const row = Math.min(2, Math.floor(p * 3));
  const local = p * 3 - row;
  let rollerX = lerp(-250, 250, local);
  if (row === 1) rollerX = lerp(250, -250, local);
  const rollerY = [-226, 0, 226][row];
  const rolling = f >= 44 && f <= 120;

  return (
    <g>
      <StudioBg />
      {frontPhase ? (
        <g opacity={frontOut}>
          <BoxFront cx={540} cy={990} scale={0.95} hole={1} glueRing={1 - ramp(f, 0, 14)} lensIn={lensIn} />
          {lensIn > 0 && lensIn < 1 ? (
            <g transform={`translate(0 ${lensY})`}>
              <g transform="translate(540 1056) scale(0.5)">
                <Lens cx={0} cy={0} scale={1} water={1} sealed={1} uid="s6drop" />
              </g>
            </g>
          ) : null}
          <Sparkle x={540 + 190} y={1056 - 210} size={30} opacity={Math.sin(((f - 20) / 22) * Math.PI)} rot={f * 4} />
        </g>
      ) : null}
      {interIn > 0 ? (
        <g opacity={interIn}>
          <g transform={`translate(540 930) scale(0.82)`}>
            <BoxInterior paint={p} />
            {rolling ? (
              <g transform={`translate(${rollerX} ${rollerY}) scale(1.22)`}>
                <PaintRoller x={0} y={0} />
              </g>
            ) : null}
          </g>
        </g>
      ) : null}
      {boxIn > 0 ? (
        <g opacity={boxIn}>
          <BoxOpen3D
            cx={540}
            cy={lerp(1040, 960, boxIn)}
            scale={0.86 * (0.94 + 0.06 * boxIn)}
            paint={1}
            rotate={lerp(-8, 0, boxIn)}
            opacity={boxIn}
          />
          <Sparkle x={740} y={690} size={34} opacity={Math.sin(((f - 144) / 28) * Math.PI)} rot={f * 3} />
        </g>
      ) : null}
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* S7 — phone brightness, rotation lock, place inside box              */
/* ------------------------------------------------------------------ */
export const S7Phone: React.FC = () => {
  const f = useCurrentFrame();
  // Phase A: phone UI
  const brightness = lerp(0.4, 1, ramp(f, 18, 52));
  const locked = ramp(f, 72, 84);
  const uiIn = easeOut(f, 0, 14);
  const uiOpacity = ramp(f, 0, 8);
  const uiY = lerp(520, 640, uiIn) + bob(f, 5, 55);
  // Phase B: flip and lower into the box
  const flipT = ramp(f, 110, 134);
  const lowerT = easeOut(f, 132, 176);
  const phoneRot = 180 * flipT;
  const phoneCy = lerp(uiY, 600, flipT) + lowerT * 350;
  const phoneScale = lerp(1.12, 0.9, flipT) * lerp(1, 0.6, lowerT);
  const phoneOpacity = uiOpacity * (1 - ramp(f, 168, 182));
  const boxIn = ramp(f, 116, 136);
  const insideBox = ramp(f, 168, 186);
  const close = ramp(f, 220, 240);
  const boxCy = lerp(1420, 1070, boxIn);
  return (
    <g>
      <StudioBg />
      {boxIn > 0 ? (
        <BoxOpen3D
          cx={540}
          cy={boxCy}
          scale={0.86}
          paint={1}
          phone={insideBox}
          phoneY={0}
          close={close}
          opacity={boxIn}
        />
      ) : null}
      {phoneOpacity > 0 ? (
        <PhoneCard
          cx={540}
          cy={phoneCy}
          scale={phoneScale}
          rotate={phoneRot + (locked > 0.5 ? 0 : Math.sin(f / 4) * 0.8 * (1 - ramp(f, 60, 72)))}
          brightness={brightness}
          showSlider={ramp(f, 8, 20)}
          showRotate={ramp(f, 40, 52)}
          locked={locked}
          flip={flipT > 0.5 ? 1 : 0}
          opacity={phoneOpacity}
        />
      ) : null}
      {/* little sparkle when the screen locks */}
      <Sparkle x={760} y={600} size={28} opacity={Math.sin(clamp((f - 82) / 26) * Math.PI)} rot={f * 4} />
      <Sparkle x={300} y={560} size={22} opacity={Math.sin(clamp((f - 196) / 26) * Math.PI)} rot={f * 3} />
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* Projection helpers                                                  */
/* ------------------------------------------------------------------ */
const Projection: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  blur: number;
  opacity: number;
  glow?: number;
  scale?: number;
}> = ({ x, y, w, h, blur, opacity, glow = 0.5, scale = 1 }) => {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const ww = w * scale;
  const hh = h * scale;
  return (
    <g opacity={opacity}>
      <ellipse cx={cx} cy={cy} rx={ww * 0.78} ry={hh * 0.86} fill="#ffe9b0" opacity={0.18 * glow * (1 - Math.min(1, blur / 40))} />
      <g style={{ filter: `blur(${blur}px)` }}>
        <rect x={cx - ww / 2} y={cy - hh / 2} width={ww} height={hh} rx={14} fill="#1c1c3a" opacity={0.55} />
        <SunsetPhoto x={cx - ww / 2} y={cy - hh / 2} w={ww} h={hh} radius={12} />
      </g>
      {blur < 3 ? (
        <rect x={cx - ww / 2} y={cy - hh / 2} width={ww} height={hh} rx={12} fill="none" stroke="#ffeec2" strokeWidth={4} opacity={0.45} />
      ) : null}
    </g>
  );
};

const LightCone: React.FC<{ fromX: number; fromY: number; toX: number; toY: number; w: number; h: number; opacity: number }> = ({
  fromX,
  fromY,
  toX,
  toY,
  w,
  h,
  opacity,
}) => (
  <g style={{ filter: "blur(10px)" }} opacity={opacity}>
    <path
      d={`M ${fromX - 26} ${fromY} L ${toX - w / 2} ${toY - h / 2} L ${toX + w / 2} ${toY - h / 2} L ${fromX + 26} ${fromY} Z`}
      fill="url(#coneGrad)"
    />
    <path
      d={`M ${fromX - 26} ${fromY} L ${toX - w / 2} ${toY + h / 2} L ${toX + w / 2} ${toY + h / 2} L ${fromX + 26} ${fromY} Z`}
      fill="url(#coneGrad)"
      opacity={0.55}
    />
  </g>
);

/* ------------------------------------------------------------------ */
/* S8 — dark room, white wall, focus with phone                        */
/* ------------------------------------------------------------------ */
export const S8Project: React.FC = () => {
  const f = useCurrentFrame();
  const lightsOff = ramp(f, 0, 10);
  const phaseB = ramp(f, 76, 90); // top-down open box adjustment
  // focus progression across the whole scene: sharpens mostly after phase B starts
  const focus = ramp(f, 116, 184);
  const blur = lerp(20, 0, focus);
  const imgOpacity = ramp(f, 12, 30);
  const imgScale = lerp(0.9, 1.0, focus);

  // phone slides back and forth inside the box, settling as it finds focus
  const swing = Math.sin(((f - 88) / 26) * Math.PI * 2) * (1 - focus) * 62;
  const settle = Math.sin(((f - 88) / 26) * Math.PI * 2) * (1 - focus) * 10;

  const boxCy = 1270;
  const boxScale = 0.82;
  const lensWorldX = 540;
  const lensWorldY = boxCy + 180 * boxScale - 60;

  return (
    <g>
      <DarkBg />
      {/* moment the room lights switch off */}
      {lightsOff < 1 ? <rect x={0} y={0} width={1080} height={1920} fill="#ffeab4" opacity={(1 - lightsOff) * 0.22} /> : null}
      {/* wall */}
      <rect x={150} y={150} width={780} height={700} rx={14} fill="#8388be" opacity={0.2} />
      <LightCone fromX={lensWorldX} fromY={lensWorldY - 60} toX={540} toY={330} w={640 * imgScale} h={360 * imgScale} opacity={imgOpacity * 0.95} />
      <Projection x={220} y={150} w={640} h={360} blur={blur} opacity={imgOpacity} scale={imgScale} glow={1} />

      {/* closed box in phase A */}
      {phaseB < 1 ? (
        <g opacity={1 - phaseB}>
          <BoxClosed3D cx={520 + settle} cy={boxCy + 8} scale={boxScale} rotate={-7} lens={0} />
          <Sparkle x={250} y={250} size={28} opacity={Math.sin(clamp((f - 168) / 24) * Math.PI)} rot={f * 4} />
          <Sparkle x={850} y={480} size={24} opacity={Math.sin(clamp((f - 178) / 24) * Math.PI)} rot={-f * 4} />
        </g>
      ) : null}

      {/* open box with phone moving back and forth, visualised like the reference */}
      {phaseB > 0 ? (
        <g opacity={phaseB}>
          <BoxOpen3D
            cx={540}
            cy={boxCy + 10}
            scale={boxScale}
            paint={1}
            phone={1}
            phoneY={swing}
            close={0}
          />
        </g>
      ) : null}
      {focus > 0.96 ? (
        <g>
          <Sparkle x={240} y={180} size={34} opacity={Math.sin(clamp((f - 178) / 26) * Math.PI)} rot={f * 4} />
          <Sparkle x={838} y={470} size={28} opacity={Math.sin(clamp((f - 186) / 26) * Math.PI)} rot={-f * 4} />
        </g>
      ) : null}
    </g>
  );
};

/* ------------------------------------------------------------------ */
/* S9 — congratulations, flat lay recap, final hero                    */
/* ------------------------------------------------------------------ */
export const S9Final: React.FC = () => {
  const f = useCurrentFrame();
  const phaseA = f < 34;
  const flatIn = f >= 34 && f < 126;
  const hero = f >= 126;
  const push = lerp(1, 1.05, ramp(f, 126, 200, false));

  return (
    <g>
      {phaseA ? (
        <g>
          <DarkBg />
          <LightCone fromX={540} fromY={1280} toX={540} toY={410} w={700} h={394} opacity={0.85} />
          <Projection x={190} y={220} w={700} h={394} blur={0} opacity={1} scale={1 + 0.02 * Math.sin(f / 8)} glow={1} />
          <BoxClosed3D cx={540} cy={1360} scale={0.9} rotate={-4} lens={0} />
          <Sparkle x={210} y={250} size={34} opacity={0.7 + 0.3 * Math.sin(f / 5)} rot={f * 4} />
          <Sparkle x={850} y={560} size={28} opacity={0.6 + 0.4 * Math.sin(f / 6)} rot={-f * 4} />
        </g>
      ) : null}
      {flatIn ? (
        <g>
          <StudioBg />
          {/* empty bottle slides in from the left */}
          <g opacity={ramp(f, 34, 44)} transform={`translate(${lerp(-120, 0, easeOut(f, 34, 52))} 0)`}>
            <g transform="translate(240 1000) scale(0.44) translate(-540 -1030)">
              <BottleWhole circle1={0} circle2={0} circleOpacity={0} />
            </g>
          </g>
          {/* finished projector box slides in from the right */}
          <g opacity={ramp(f, 50, 60)} transform={`translate(${lerp(160, 0, easeOut(f, 50, 68))} 0)`}>
            <BoxClosed3D cx={712} cy={1072} scale={0.76} lens={1} rotate={-3} />
          </g>
          <Sparkle x={470} y={760} size={34} opacity={Math.sin(clamp((f - 68) / 28) * Math.PI)} rot={f * 4} />
          <Sparkle x={900} y={860} size={24} opacity={Math.sin(clamp((f - 78) / 24) * Math.PI)} rot={-f * 3} />
        </g>
      ) : null}
      {hero ? (
        <g>
          <g transform={`translate(540 1200) scale(${push}) translate(-540 -1200)`}>
            <DarkBg />
            <LightCone fromX={540} fromY={1300} toX={540} toY={430} w={740} h={416} opacity={0.9} />
            <Projection x={170} y={220} w={740} h={416} blur={0} opacity={1} scale={1 + 0.015 * Math.sin(f / 9)} glow={1} />
            <BoxClosed3D cx={540} cy={1370} scale={0.95} rotate={-3} lens={0} />
          </g>
          <Sparkle x={180} y={250} size={36} opacity={0.65 + 0.35 * Math.sin(f / 6)} rot={f * 4} />
          <Sparkle x={880} y={570} size={30} opacity={0.6 + 0.4 * Math.sin(f / 7)} rot={-f * 4} />
          <Sparkle x={320} y={640} size={22} opacity={0.5 + 0.5 * Math.sin(f / 5 + 1)} rot={f * 3} />
        </g>
      ) : null}
    </g>
  );
};
