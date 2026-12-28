import React from "react";
import type { FC } from "react";
import {
  Actor,
  Backdrop,
  BaseDefs,
  BrandMark,
  Cursor,
  Divider,
  Glyph,
  Headline,
  IconBadge,
  Label,
  Panel,
  Pill,
  Phone,
  QR,
} from "./art";
import { useScene } from "./context";
import { MONTAGE } from "./workflows";
import {
  C,
  FONT,
  MONO,
  clamp,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  lerp,
  pathTrack,
  ramp,
  track,
} from "./theme";

const pulseWindow = (frame: number, at: number, len = 12): number => {
  const d = frame - at;
  return d >= 0 && d <= len ? Math.sin((d / len) * Math.PI) : 0;
};

const scanBeam = (frame: number, start: number, end: number): number => {
  if (frame < start || frame > end) return 0;
  return clamp((frame - start) / Math.max(1, end - start));
};

/* ================================================================== */
/* SCENE 7 — Scan. Join. Track your position.                          */
/* ================================================================== */

const S7_STEPS = [
  { n: "1", label: "Scan QR" },
  { n: "2", label: "Join queue" },
  { n: "3", label: "Track position" },
] as const;

export const Scene7: FC = () => {
  const { frame } = useScene();
  const p = "s7";
  const switchT = easeInOutCubic(ramp(frame, 326, 348));
  const activeStep = frame < 100 ? 0 : frame < 346 ? 1 : 2;

  const scan1 = scanBeam(frame, 100, 132);
  const scan2 = scanBeam(frame, 346, 374);
  const scanProgress = scan1 > 0 ? scan1 : scan2;
  const scanning = scan1 > 0 || scan2 > 0;

  const cam1Op = 1 - ramp(frame, 122, 136);
  const load1Op = Math.min(ramp(frame, 124, 136), 1 - ramp(frame, 152, 164));
  const ticket1Op = ramp(frame, 150, 166) * (1 - ramp(frame, 332, 346));
  const cam2Op = ramp(frame, 332, 348) * (1 - ramp(frame, 358, 370));
  const load2Op = Math.min(ramp(frame, 356, 366), 1 - ramp(frame, 376, 388));
  const loadOp = Math.max(load1Op, load2Op);
  const ticket2Op = ramp(frame, 374, 390);

  const pos1 = frame < 212 ? 5 : frame < 238 ? 3 : 2;
  const pos2 = frame < 426 ? 2 : 1;
  const pos1Pulse = Math.max(pulseWindow(frame, 212, 12), pulseWindow(frame, 238, 12));
  const pos2Pulse = pulseWindow(frame, 426, 12);

  const pos1Cont = track(frame, [[150, 5], [207, 5], [215, 3], [234, 3], [242, 2]]);
  const pos2Cont = track(frame, [[374, 2], [418, 2], [428, 1]]);
  const prog1 = clamp((6 - pos1Cont) / 6);
  const prog2 = clamp((3 - pos2Cont) / 3);

  const now1 = frame < 215 ? "A-098" : frame < 242 ? "A-101" : "A-103";
  const now2 = frame < 428 ? "H-012" : "H-014";

  const cameraView = (start: number, end: number, seed: string, hint: string): React.ReactNode => {
    const prog = scanBeam(frame, start, end);
    const active = frame >= start && frame <= end;
    const lineY = 388 + prog * 198;
    return (
      <g>
        <rect x={1029} y={249} width={382} height={592} fill="#061426" />
        <rect x={1029} y={249} width={382} height={592} fill={`url(#${p}-grid)`} opacity={0.24} />
        <text x={1220} y={318} textAnchor="middle" fontFamily={FONT} fontSize={22} fontWeight={800} fill={C.white}>
          Scan QR to join
        </text>
        <text x={1220} y={344} textAnchor="middle" fontFamily={FONT} fontSize={15} fontWeight={500} fill={C.dim}>
          {hint}
        </text>
        <QR x={1124} y={394} size={192} seed={seed} opacity={0.6} />
        <g fill="none" stroke={C.teal} strokeWidth={4} strokeLinecap="round">
          <path d="M1110 402 V380 H1132" />
          <path d="M1308 380 H1330 V402" />
          <path d="M1110 578 V600 H1132" />
          <path d="M1308 600 H1330 V578" />
        </g>
        {active ? (
          <g>
            <rect x={1110} y={lineY - 18} width={220} height={24} fill={C.teal} opacity={0.18} />
            <rect x={1110} y={lineY} width={220} height={5} rx={2.5} fill={C.tealSoft} opacity={0.95} />
          </g>
        ) : null}
        <text
          x={1220}
          y={658}
          textAnchor="middle"
          fontFamily={FONT}
          fontSize={16}
          fontWeight={600}
          fill={active ? C.tealSoft : C.dim}
        >
          {active ? "Scanning QR code…" : "Hold steady inside the frame"}
        </text>
        <rect x={1092} y={700} width={256} height={44} rx={22} fill="rgba(25,211,197,0.12)" stroke="rgba(25,211,197,0.45)" strokeWidth={1.6} />
        <circle cx={1118} cy={722} r={5} fill={C.teal} />
        <text x={1134} y={728} fontFamily={FONT} fontSize={16} fontWeight={700} fill={C.tealSoft}>
          Your ticket appears instantly
        </text>
      </g>
    );
  };

  const ticketView = (opacity: number, o: {
    code: string;
    queueLabel: string;
    inQueue: string;
    position: number;
    pulse: number;
    now: string;
    progress: number;
  }): React.ReactNode => (
    <g opacity={opacity}>
      <rect x={1029} y={249} width={382} height={592} fill="#081A30" />
      <rect x={1046} y={330} width={348} height={452} rx={24} fill="#0E2C4F" stroke={C.teal} strokeWidth={2.6} />
      <text x={1072} y={366} fontFamily={FONT} fontSize={13} fontWeight={800} fill={C.faint} letterSpacing={2.2}>
        YOUR TICKET
      </text>
      <rect x={1270} y={346} width={100} height={28} rx={14} fill="rgba(74,222,128,0.12)" stroke="rgba(74,222,128,0.45)" strokeWidth={1.5} />
      <circle cx={1288} cy={360} r={4} fill={C.green} />
      <text x={1300} y={365} fontFamily={FONT} fontSize={14} fontWeight={700} fill={C.green}>
        Joined
      </text>
      <text x={1220} y={458} textAnchor="middle" fontFamily={MONO} fontSize={74} fontWeight={700} fill={C.white} letterSpacing={1}>
        {o.code}
      </text>
      <text x={1220} y={494} textAnchor="middle" fontFamily={FONT} fontSize={16} fontWeight={800} fill={C.tealSoft} letterSpacing={1.6}>
        {o.queueLabel}
      </text>
      <line x1={1072} y1={514} x2={1368} y2={514} stroke="#9BD8FF" strokeWidth={1.4} opacity={0.16} />
      <text x={1220} y={544} textAnchor="middle" fontFamily={FONT} fontSize={13} fontWeight={800} fill={C.faint} letterSpacing={2.4}>
        YOUR POSITION
      </text>
      <g transform={`translate(1220 612) scale(${1 + 0.16 * o.pulse}) translate(-1220 -612)`}>
        <text x={1220} y={638} textAnchor="middle" fontFamily={FONT} fontSize={86} fontWeight={900} fill={C.teal}>
          {o.position}
        </text>
      </g>
      <text x={1220} y={666} textAnchor="middle" fontFamily={FONT} fontSize={16} fontWeight={600} fill={C.dim}>
        {o.inQueue}
      </text>
      <text x={1220} y={704} textAnchor="middle" fontFamily={FONT} fontSize={12} fontWeight={800} fill={C.faint} letterSpacing={2.2}>
        NOW SERVING
      </text>
      <text x={1220} y={738} textAnchor="middle" fontFamily={FONT} fontSize={28} fontWeight={800} fill={C.white}>
        {o.now}
      </text>
      <rect x={1072} y={758} width={296} height={6} rx={3} fill="#183E66" />
      <rect x={1072} y={758} width={296 * clamp(o.progress)} height={6} rx={3} fill={C.teal} />
    </g>
  );

  return (
    <g>
      <BaseDefs p={p} />
      <Backdrop p={p} glowX={1480} glowY={150} glowR={640} glow2X={220} glow2Y={930} />
      <Headline kicker="JOIN ANY QUEUE FROM YOUR PHONE" title="Scan. Join. Track your position." frame={frame} size={54} />

      {/* step chips */}
      {S7_STEPS.map((step, i) => {
        const x = 539 + i * 286;
        const on = i === activeStep;
        const done = i < activeStep;
        const color = on ? C.teal : done ? C.green : C.dim;
        return (
          <g key={step.label} opacity={on ? 1 : done ? 0.9 : 0.6}>
            <rect
              x={x}
              y={176}
              width={270}
              height={40}
              rx={20}
              fill={on ? "rgba(25,211,197,0.14)" : "rgba(157,180,204,0.06)"}
              stroke={on ? "rgba(25,211,197,0.6)" : "rgba(157,180,204,0.28)"}
              strokeWidth={1.6}
            />
            <circle cx={x + 24} cy={196} r={5} fill={color} />
            <text x={x + 40} y={202} fontFamily={FONT} fontSize={18} fontWeight={700} fill={on ? C.white : C.dim}>
              {`${step.n} · ${step.label}`}
            </text>
          </g>
        );
      })}

      {/* QR stand panel */}
      <Panel p={p} x={100} y={240} w={700} h={612} r={28} />
      <IconBadge
        name="qr"
        x={136}
        y={264}
        size={58}
        color={C.teal}
        fill="rgba(25,211,197,0.14)"
        stroke="rgba(25,211,197,0.45)"
      />
      <Label x={210} y={298} text="Scan the QR for your queue" size={26} weight={800} />
      <Label x={210} y={324} text="One code per queue · joins from any phone" size={15} color={C.dim} weight={500} />

      {/* QR card A — In-store */}
      <g opacity={1 - switchT}>
        <rect x={310} y={358} width={280} height={280} rx={22} fill="none" stroke="rgba(25,211,197,0.45)" strokeWidth={2} />
        <QR x={320} y={368} size={260} seed="flexora-inst-1" />
        <Label x={450} y={678} text="Counter 1 · In-store" size={27} weight={800} anchor="middle" />
        <Label x={450} y={706} text="In-store workflow · now serving A-098" size={16} color={C.dim} weight={600} anchor="middle" />
      </g>

      {/* QR card B — Salon */}
      <g opacity={switchT}>
        <rect x={310} y={358} width={280} height={280} rx={22} fill="none" stroke="rgba(229,139,245,0.5)" strokeWidth={2} />
        <QR x={320} y={368} size={260} seed="flexora-salon-hair" />
        <Label x={450} y={678} text="Hair · Salon" size={27} weight={800} anchor="middle" />
        <Label x={450} y={706} text="Hair workflow · now serving H-012" size={16} color={C.dim} weight={600} anchor="middle" />
      </g>

      {/* scan line over the active QR */}
      {scanning ? (
        <g>
          <rect x={320} y={368 + scanProgress * 252} width={260} height={26} fill={C.teal} opacity={0.2} />
          <rect x={320} y={368 + scanProgress * 252} width={260} height={5} rx={2.5} fill={C.tealSoft} opacity={0.95} />
        </g>
      ) : null}

      <Pill
        x={200}
        y={760}
        w={500}
        h={44}
        label="No app download · one phone · every ticket in one place"
        size={16}
        color={C.tealSoft}
        fill="rgba(25,211,197,0.1)"
        stroke="rgba(25,211,197,0.42)"
        dot={C.green}
        letterSpacing={0.1}
      />

      {/* beam QR -> phone */}
      <path
        d="M612 498 C 760 452, 880 540, 1008 502"
        fill="none"
        stroke={C.teal}
        strokeWidth={2.6}
        strokeDasharray="5 12"
        strokeDashoffset={-frame * 2.4}
        opacity={scanning ? 0.9 : 0.32}
        strokeLinecap="round"
      />

      {/* phone */}
      <Phone x={1010} y={230} w={420} h={630}>
        <g opacity={cam1Op}>{cameraView(100, 132, "flexora-inst-1", "Point at Counter 1 · In-store")}</g>

        <g opacity={loadOp}>
          <rect x={1029} y={249} width={382} height={592} fill="#081A30" />
          <circle cx={1220} cy={452} r={42} fill="none" stroke="#1B4269" strokeWidth={8} />
          <circle
            cx={1220}
            cy={452}
            r={42}
            fill="none"
            stroke={C.teal}
            strokeWidth={8}
            strokeLinecap="round"
            strokeDasharray="72 192"
            transform={`rotate(${(frame * 9) % 360} 1220 452)`}
          />
          <circle cx={1220} cy={452} r={8} fill={C.teal} opacity={0.8} />
          <text x={1220} y={548} textAnchor="middle" fontFamily={FONT} fontSize={25} fontWeight={800} fill={C.white}>
            {frame < 300 ? "Joining queue…" : "Joining Hair queue…"}
          </text>
          <text x={1220} y={578} textAnchor="middle" fontFamily={FONT} fontSize={16} fontWeight={500} fill={C.dim}>
            Reserving your place in line
          </text>
        </g>

        {ticketView(ticket1Op, {
          code: "A-104",
          queueLabel: "IN-STORE · COUNTER 1",
          inQueue: "in the In-store queue",
          position: pos1,
          pulse: pos1Pulse,
          now: now1,
          progress: prog1,
        })}

        <g opacity={cam2Op}>{cameraView(350, 372, "flexora-salon-hair", "Point at Hair · Salon counter")}</g>

        {ticketView(ticket2Op, {
          code: "B-021",
          queueLabel: "HAIR · SALON",
          inQueue: "in the Hair queue",
          position: pos2,
          pulse: pos2Pulse,
          now: now2,
          progress: prog2,
        })}
      </Phone>

      <Label
        x={960}
        y={886}
        text="One phone · scan any queue · keep every ticket"
        size={21}
        color={C.dim}
        weight={600}
        anchor="middle"
      />
    </g>
  );
};

/* ================================================================== */
/* SCENE 8 — Complete Queue visibility and control.                    */
/* ================================================================== */

type S8Row = {
  readonly id: string;
  readonly code: string;
  readonly counter: string;
  readonly workflow: string;
  readonly wait: string;
  readonly base: number;
};

const S8_ROWS: readonly S8Row[] = [
  { id: "a098", code: "A-098", counter: "Counter 1", workflow: "In-store", wait: "04:12", base: 0 },
  { id: "a101", code: "A-101", counter: "Counter 1", workflow: "In-store", wait: "02:05", base: 1 },
  { id: "a104", code: "A-104", counter: "Counter 1", workflow: "In-store", wait: "01:48", base: 2 },
  { id: "d012", code: "D-012", counter: "Lane 1", workflow: "Drive-through", wait: "01:40", base: 3 },
  { id: "p031", code: "P-031", counter: "Pickup 1", workflow: "Online Pickup", wait: "00:55", base: 4 },
];

const S8_TX = 136;
const S8_TY = 268;
const S8_TW = 1096;
const S8_TH = 538;
const S8_ROW_TOP = 316;
const S8_ROW_PITCH = 88;
const S8_ROW_H = 76;

export const Scene8: FC = () => {
  const { frame } = useScene();
  const p = "s8";
  const swap = easeInOutCubic(ramp(frame, 48, 100));
  const baseY = (i: number): number => S8_ROW_TOP + i * S8_ROW_PITCH;
  const rowY = (row: S8Row): number => {
    if (row.id === "a104") return lerp(baseY(2), baseY(1), swap);
    if (row.id === "a101") return lerp(baseY(1), baseY(2), swap);
    return baseY(row.base);
  };

  const pop = (at: number): number => 1 + 0.1 * pulseWindow(frame, at, 14);

  const waiting = frame >= 160 ? 13 : 14;
  const inService = frame >= 330 ? 3 : frame >= 160 ? 4 : 3;
  const served = frame >= 330 ? 129 : 128;

  const cursor = pathTrack(frame, [
    { f: 0, x: 620, y: 760 },
    { f: 20, x: 230, y: 620 },
    { f: 42, x: 192, y: 530 },
    { f: 48, x: 192, y: 530 },
    { f: 100, x: 192, y: 442 },
    { f: 106, x: 192, y: 442 },
    { f: 148, x: 1022, y: 442 },
    { f: 162, x: 1022, y: 442 },
    { f: 240, x: 1270, y: 690 },
    { f: 330, x: 1320, y: 760 },
  ]);

  const pressPulse = (at: number, hold: number, fade: number): number => {
    const d = frame - at;
    if (d < 0 || d > hold + fade) return 0;
    return Math.min(clamp(d / 2), 1 - clamp((d - hold) / fade));
  };
  const pressed = Math.max(pressPulse(45, 8, 6), pressPulse(157, 6, 8));
  const ripple = Math.max(
    frame >= 45 && frame <= 61 ? (frame - 45) / 16 : 0,
    frame >= 157 && frame <= 173 ? (frame - 157) / 16 : 0,
  );
  const cursorOp = 1 - ramp(frame, 300, 330);

  const statusStyle = (label: string): { color: string; fill: string; stroke: string } => {
    switch (label) {
      case "In Service":
        return { color: C.teal, fill: "rgba(25,211,197,0.14)", stroke: "rgba(25,211,197,0.55)" };
      case "Completed":
        return { color: C.green, fill: "rgba(74,222,128,0.12)", stroke: "rgba(74,222,128,0.5)" };
      case "Ready":
        return { color: C.blue, fill: "rgba(90,169,255,0.12)", stroke: "rgba(90,169,255,0.5)" };
      default:
        return { color: C.amber, fill: "rgba(255,180,84,0.12)", stroke: "rgba(255,180,84,0.5)" };
    }
  };

  const statusFor = (row: S8Row): string => {
    if (row.id === "a098") return frame >= 330 ? "Completed" : "In Service";
    if (row.id === "a104") return frame >= 160 ? "In Service" : "Waiting";
    if (row.id === "p031") return "Ready";
    return "Waiting";
  };

  const statCard = (
    x: number,
    y: number,
    label: string,
    value: string,
    icon: "queue" | "user" | "check" | "clock",
    note: string,
    noteColor: string,
    scale: number,
  ): React.ReactNode => (
    <g>
      <Panel p={p} x={x} y={y} w={246} h={140} r={20} stroke="rgba(120,190,255,0.24)" />
      <Label x={x + 20} y={y + 36} text={label} size={14} color={C.faint} weight={800} spacing={1.8} />
      <IconBadge
        name={icon}
        x={x + 246 - 62}
        y={y + 18}
        size={44}
        color={C.teal}
        fill="rgba(25,211,197,0.12)"
        stroke="rgba(25,211,197,0.35)"
      />
      <g transform={`translate(${x + 20} ${y + 100}) scale(${scale}) translate(${-(x + 20)} ${-(y + 100)})`}>
        <Label x={x + 20} y={y + 100} text={value} size={46} weight={800} />
      </g>
      <Label x={x + 20} y={y + 124} text={note} size={13} color={noteColor} weight={600} />
    </g>
  );

  const loads = [
    { name: "In-store", value: frame >= 330 ? 4 : frame >= 160 ? 5 : 6, accent: C.teal },
    { name: "Drive-through", value: 4, accent: C.blue },
    { name: "Online pickup", value: 3, accent: C.amber },
  ] as const;

  const renderRow = (row: S8Row): React.ReactNode => {
    const y = rowY(row);
    const status = statusFor(row);
    const st = statusStyle(status);
    const isDrag = row.id === "a104";
    const dragActive = isDrag && frame >= 45 && frame < 200;
    const doneActive = row.id === "a098" && frame >= 330;
    const rowStroke = dragActive ? C.teal : doneActive ? "rgba(74,222,128,0.55)" : "rgba(120,190,255,0.2)";
    const rowFill = dragActive ? "rgba(25,211,197,0.1)" : doneActive ? "rgba(74,222,128,0.06)" : "rgba(6,18,34,0.5)";
    const liftShadow = dragActive && frame < 104;
    const handlePulse = isDrag && frame >= 26 && frame < 45 ? 0.5 + 0.5 * Math.sin(frame / 3) : 0;
    const clickPulse = isDrag ? pulseWindow(frame, 157, 14) : 0;
    return (
      <g key={row.id}>
        {liftShadow ? (
          <rect x={S8_TX + 20} y={y + 8} width={S8_TW - 40} height={S8_ROW_H} rx={16} fill="#020812" opacity={0.5} />
        ) : null}
        <rect
          x={S8_TX + 20}
          y={y}
          width={S8_TW - 40}
          height={S8_ROW_H}
          rx={16}
          fill={rowFill}
          stroke={rowStroke}
          strokeWidth={dragActive ? 2.6 : 1.8}
        />
        <g opacity={isDrag ? 1 : 0.55}>
          <line x1={180} x2={204} y1={y + 28} y2={y + 28} stroke={dragActive ? C.teal : C.faint} strokeWidth={3} strokeLinecap="round" />
          <line x1={180} x2={204} y1={y + 38} y2={y + 38} stroke={dragActive ? C.teal : C.faint} strokeWidth={3} strokeLinecap="round" />
          <line x1={180} x2={204} y1={y + 48} y2={y + 48} stroke={dragActive ? C.teal : C.faint} strokeWidth={3} strokeLinecap="round" />
          {handlePulse > 0 ? (
            <circle
              cx={192}
              cy={y + 38}
              r={20 + handlePulse * 8}
              fill="none"
              stroke={C.teal}
              strokeWidth={2.4}
              opacity={0.8 * (1 - handlePulse * 0.6)}
            />
          ) : null}
        </g>
        <text x={228} y={y + 49} fontFamily={MONO} fontSize={27} fontWeight={700} fill={C.white}>
          {row.code}
        </text>
        <text x={400} y={y + 48} fontFamily={FONT} fontSize={20} fontWeight={600} fill="#C6D6E8">
          {row.counter}
        </text>
        <text x={600} y={y + 48} fontFamily={FONT} fontSize={18} fontWeight={500} fill={C.dim}>
          {row.workflow}
        </text>
        <text x={806} y={y + 48} fontFamily={MONO} fontSize={18} fontWeight={600} fill="#C6D6E8">
          {row.wait}
        </text>
        <rect x={940} y={y + 20} width={164} height={38} rx={19} fill={st.fill} stroke={st.stroke} strokeWidth={1.6} />
        <circle cx={962} cy={y + 39} r={5} fill={st.color} />
        <text x={978} y={y + 46} fontFamily={FONT} fontSize={17} fontWeight={700} fill={st.color}>
          {status}
        </text>
        {clickPulse > 0 ? (
          <circle cx={1022} cy={y + 39} r={26 + clickPulse * 16} fill="none" stroke={C.teal} strokeWidth={3} opacity={1 - clickPulse * 0.8} />
        ) : null}
      </g>
    );
  };

  return (
    <g>
      <BaseDefs p={p} />
      <Backdrop p={p} glowX={1480} glowY={140} glowR={660} glow2X={200} glow2Y={940} />
      <Headline kicker="EVERY QUEUE · ONE LIVE VIEW" title="Complete Queue visibility and control." frame={frame} size={50} />

      <Panel p={p} x={110} y={192} w={1700} h={628} r={30} />
      <IconBadge
        name="building"
        x={136}
        y={204}
        size={52}
        color={C.teal}
        fill="rgba(25,211,197,0.14)"
        stroke="rgba(25,211,197,0.45)"
      />
      <Label x={202} y={234} text="City Centre Branch" size={25} weight={800} />
      <Label x={202} y={256} text="Live queue control · all workflows" size={15} color={C.dim} weight={500} />
      <Pill
        x={1450}
        y={208}
        w={200}
        h={36}
        label="3 active workflows"
        size={15}
        fill="rgba(74,222,128,0.1)"
        stroke="rgba(74,222,128,0.4)"
        color={C.green}
        dot={C.green}
      />
      <Pill
        x={1666}
        y={208}
        w={108}
        h={36}
        label="Illustrative"
        size={14}
        fill="rgba(157,180,204,0.08)"
        stroke="rgba(157,180,204,0.32)"
        color={C.dim}
        weight={600}
      />

      {/* queue table */}
      <Panel p={p} x={S8_TX} y={S8_TY} w={S8_TW} h={S8_TH} r={24} stroke="rgba(120,190,255,0.22)" />
      {[
        { x: 228, label: "TICKET" },
        { x: 400, label: "COUNTER" },
        { x: 600, label: "WORKFLOW" },
        { x: 806, label: "WAIT" },
        { x: 940, label: "STATUS" },
      ].map((h) => (
        <Label key={h.label} x={h.x} y={298} text={h.label} size={13} color={C.faint} weight={800} spacing={1.8} />
      ))}
      <Divider x1={S8_TX + 20} x2={S8_TX + S8_TW - 20} y={306} />
      {[0, 1, 3, 4, 2].map((idx) => renderRow(S8_ROWS[idx]))}
      <Divider x1={S8_TX + 20} x2={S8_TX + S8_TW - 20} y={762} />
      <Label x={158} y={788} text="Drag tickets to reorder · click a status to update it instantly" size={16} color={C.dim} weight={600} />
      <Label x={1212} y={788} text="Live sync · 5 tickets shown" size={14} color={C.faint} weight={600} anchor="end" />

      {/* stat cards */}
      {statCard(
        1260,
        268,
        "WAITING NOW",
        String(waiting),
        "queue",
        frame >= 160 ? "−1 moved to service" : "across all workflows",
        frame >= 160 ? C.tealSoft : C.dim,
        pop(160),
      )}
      {statCard(
        1528,
        268,
        "IN SERVICE",
        String(inService),
        "user",
        frame >= 330 ? "1 completed · 3 active" : frame >= 160 ? "+1 started service" : "being served now",
        frame >= 160 ? C.tealSoft : C.dim,
        Math.max(pop(160), pop(330)),
      )}
      {statCard(
        1260,
        422,
        "SERVED TODAY",
        String(served),
        "check",
        frame >= 330 ? "+1 journey completed" : "tickets completed",
        frame >= 330 ? C.green : C.dim,
        pop(330),
      )}
      {statCard(1528, 422, "AVG. WAIT", "6m 20s", "clock", "live · last 30 min", C.dim, 1)}

      {/* workflow load card */}
      <Panel p={p} x={1260} y={576} w={514} h={230} r={22} stroke="rgba(120,190,255,0.22)" />
      <Label x={1284} y={608} text="QUEUE LOAD BY WORKFLOW" size={14} color={C.faint} weight={800} spacing={1.8} />
      <Pill
        x={1698}
        y={586}
        w={56}
        h={26}
        label="Live"
        size={12}
        fill="rgba(74,222,128,0.1)"
        stroke="rgba(74,222,128,0.4)"
        color={C.green}
        dot={C.green}
      />
      {loads.map((l, i) => {
        const y = 650 + i * 48;
        return (
          <g key={l.name}>
            <Label x={1284} y={y} text={l.name} size={19} weight={700} />
            <rect x={1476} y={y - 14} width={230} height={10} rx={5} fill="#183E66" />
            <rect x={1476} y={y - 14} width={230 * (l.value / 8)} height={10} rx={5} fill={l.accent} />
            <Label x={1748} y={y} text={String(l.value)} size={19} color={l.accent} weight={800} anchor="end" />
          </g>
        );
      })}

      {/* cursor */}
      <g opacity={cursorOp}>
        <Cursor x={cursor.x} y={cursor.y} scale={1.4} pressed={pressed} ripple={ripple} />
      </g>
    </g>
  );
};

/* ================================================================== */
/* SCENE 9 — One customer journey. Multiple Queues.                   */
/* ================================================================== */

const drawBag = (
  x: number,
  y: number,
  code: string,
  accent: string,
  opacity = 1,
  glow = 0,
  scale = 1,
): React.ReactNode => (
  <g
    opacity={opacity}
    transform={`translate(${x + 29} ${y + 32}) scale(${scale}) translate(${-(x + 29)} ${-(y + 32)})`}
  >
    {glow > 0 ? <circle cx={x + 29} cy={y + 32} r={56} fill={accent} opacity={0.18 * glow} /> : null}
    <path d={`M${x + 16} ${y + 14} v-6 a13 11 0 0 1 26 0 v6`} fill="none" stroke={accent} strokeWidth={3.2} strokeLinecap="round" />
    <rect x={x} y={y} width={58} height={64} rx={11} fill="#153A63" stroke={accent} strokeWidth={2.4} />
    <text x={x + 29} y={y + 40} textAnchor="middle" fontFamily={FONT} fontSize={16} fontWeight={800} fill={C.white}>
      {code}
    </text>
  </g>
);

export const Scene9: FC = () => {
  const { frame } = useScene();
  const p = "s9";

  const payDone = frame >= 76;
  const pickDone = frame >= 297;
  const compDone = frame >= 304;
  const pickActive = frame >= 76 && frame < 297;
  const compActive = frame >= 297;

  const ribbonStage = !payDone
    ? { label: "At payment counter", color: C.amber, fill: "rgba(255,180,84,0.12)", stroke: "rgba(255,180,84,0.5)" }
    : frame < 225
      ? { label: "Paid · heading to pickup", color: C.tealSoft, fill: "rgba(25,211,197,0.12)", stroke: "rgba(25,211,197,0.5)" }
      : frame < 297
        ? { label: "Ready for pickup", color: C.green, fill: "rgba(74,222,128,0.12)", stroke: "rgba(74,222,128,0.5)" }
        : frame < 304
          ? { label: "Collecting order", color: C.tealSoft, fill: "rgba(25,211,197,0.12)", stroke: "rgba(25,211,197,0.5)" }
          : { label: "Journey complete", color: C.green, fill: "rgba(74,222,128,0.12)", stroke: "rgba(74,222,128,0.5)" };

  const heroX = track(frame, [
    [0, 300],
    [40, 300],
    [64, 560],
    [80, 560],
    [128, 1180],
    [236, 1180],
    [268, 1460],
    [329, 1460],
  ]);
  const heroWalking =
    (frame >= 40 && frame < 64) ||
    (frame >= 80 && frame < 128) ||
    (frame >= 236 && frame < 268);
  const heroPose = frame >= 270 && frame < 302 ? "reach" : "stand";

  const payNow = frame < 64 ? "A-098" : frame < 114 ? "A-104" : "A-101";
  const pickNow = frame < 225 ? "P-031" : "A-104";
  const approved = ramp(frame, 72, 84);
  const tapPulse = pulseWindow(frame, 62, 16);
  const terminalGreen = ramp(frame, 68, 78);

  const shelfGlow = frame >= 225 && frame < 297 ? 0.6 + 0.4 * Math.sin(frame / 6) : 0;
  const shelfPop = 1 + 0.12 * pulseWindow(frame, 225, 12);
  const carryT = easeInOutCubic(ramp(frame, 272, 294));
  const carryOp = ramp(frame, 268, 274);
  const carryX = lerp(1248, 1477, carryT);
  const carryY = lerp(404, 524, carryT);

  const stepCircle = (cx: number, label: string, state: "done" | "active" | "todo"): React.ReactNode => {
    const color = state === "done" ? C.green : state === "active" ? C.teal : C.faint;
    const fill =
      state === "done"
        ? "rgba(74,222,128,0.16)"
        : state === "active"
          ? "rgba(25,211,197,0.18)"
          : "rgba(157,180,204,0.08)";
    return (
      <g>
        {state === "active" ? (
          <circle cx={cx} cy={207} r={22 + 3 * Math.sin(frame / 5)} fill="none" stroke={color} strokeWidth={2} opacity={0.35} />
        ) : null}
        <circle cx={cx} cy={207} r={16} fill={fill} stroke={color} strokeWidth={2.2} />
        {state === "done" ? (
          <path
            d={`M${cx - 7} 207 l5 5 l9 -10`}
            fill="none"
            stroke={color}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <circle cx={cx} cy={207} r={4.5} fill={color} />
        )}
        <text x={cx + 24} y={213} fontFamily={FONT} fontSize={18} fontWeight={700} fill={state === "todo" ? C.dim : color}>
          {label}
        </text>
      </g>
    );
  };

  return (
    <g>
      <BaseDefs p={p} />
      <Backdrop p={p} glowX={1480} glowY={140} glowR={660} glow2X={200} glow2Y={940} />
      <Headline kicker="ONE TICKET · EVERY STEP" title="One customer journey. Multiple Queues." frame={frame} size={52} />

      {/* journey ribbon */}
      <Panel p={p} x={400} y={174} w={1120} h={66} r={33} topLine={false} />
      <rect x={424} y={186} width={132} height={42} rx={14} fill="#0A1B31" stroke={C.teal} strokeWidth={2} />
      <text x={490} y={214} textAnchor="middle" fontFamily={MONO} fontSize={22} fontWeight={700} fill={C.white}>
        A-104
      </text>
      <line x1={740} x2={838} y1={207} y2={207} stroke={payDone ? C.green : C.faint} strokeWidth={2.4} strokeDasharray="5 8" opacity={0.7} />
      <line x1={966} x2={1078} y1={207} y2={207} stroke={pickDone ? C.green : C.faint} strokeWidth={2.4} strokeDasharray="5 8" opacity={0.7} />
      {stepCircle(620, "Payment", payDone ? "done" : "active")}
      {stepCircle(860, "Pickup", pickDone ? "done" : pickActive ? "active" : "todo")}
      {stepCircle(1100, "Complete", compDone ? "done" : compActive ? "active" : "todo")}
      <Pill
        x={1236}
        y={186}
        w={262}
        h={42}
        label={ribbonStage.label}
        size={15}
        fill={ribbonStage.fill}
        stroke={ribbonStage.stroke}
        color={ribbonStage.color}
        dot={ribbonStage.color}
        letterSpacing={0.1}
      />

      {/* ---------------- PAYMENT PANEL ---------------- */}
      <Panel p={p} x={100} y={258} w={820} h={570} r={28} stroke="rgba(25,211,197,0.5)" />
      <Label x={132} y={298} text="PAYMENT QUEUE · IN-STORE WORKFLOW" size={15} color={C.teal} weight={800} spacing={2} />
      <Label x={132} y={338} text="Pay at Counter 1" size={29} weight={800} />
      <rect x={592} y={278} width={300} height={86} rx={16} fill="#0A1B31" stroke="rgba(25,211,197,0.4)" strokeWidth={1.8} />
      <Label x={612} y={304} text="NOW SERVING" size={12} color={C.teal} weight={800} spacing={2} />
      <Label x={612} y={344} text={payNow} size={32} color={C.white} weight={800} spacing={0.4} />

      {/* amount card / approved card */}
      <rect x={132} y={362} width={330} height={140} rx={18} fill="rgba(6,18,34,0.55)" stroke="rgba(120,190,255,0.2)" strokeWidth={1.8} />
      <g opacity={1 - approved}>
        <Label x={154} y={390} text="AMOUNT DUE" size={12} color={C.faint} weight={800} spacing={2} />
        <Label x={154} y={432} text="$24.50" size={36} weight={800} />
        <Label x={154} y={462} text="Order #A-104 · In-store" size={15} color={C.dim} weight={600} />
      </g>
      <g opacity={approved}>
        <circle cx={176} cy={408} r={20} fill="rgba(74,222,128,0.16)" stroke={C.green} strokeWidth={2.2} />
        <Glyph name="check" x={161} y={393} size={30} color={C.green} strokeWidth={4.4} />
        <Label x={208} y={404} text="Payment approved" size={21} color={C.green} weight={800} />
        <Label x={208} y={428} text="Ticket A-104 · $24.50 paid" size={15} color={C.dim} weight={600} />
        <Label x={154} y={474} text="Same ticket moves to Pickup" size={15} color={C.tealSoft} weight={700} />
      </g>

      {/* counter */}
      <rect x={150} y={596} width={720} height={128} rx={18} fill="#123A63" stroke="rgba(25,211,197,0.45)" strokeWidth={2.4} />
      <rect x={142} y={588} width={736} height={22} rx={11} fill="#245F96" />
      <rect x={176} y={620} width={668} height={4} fill={C.teal} opacity={0.5} />
      <text x={510} y={692} textAnchor="middle" fontFamily={FONT} fontSize={20} fontWeight={800} letterSpacing={3.5} fill={C.white} opacity={0.6}>
        COUNTER 1 · PAYMENT
      </text>
      <Actor id="staffA" x={744} y={640} scale={1.04} pose="point" expression="happy" motion="idle" facing="left" />
      {/* terminal */}
      <rect x={486} y={544} width={104} height={56} rx={10} fill="#08182C" stroke="#3B7FB5" strokeWidth={2.5} />
      <rect
        x={496}
        y={552}
        width={84}
        height={30}
        rx={6}
        fill={terminalGreen > 0.5 ? C.green : C.teal}
        opacity={0.85}
      />
      {tapPulse > 0 ? (
        <circle cx={538} cy={567} r={18 + tapPulse * 26} fill="none" stroke={C.tealSoft} strokeWidth={3} opacity={1 - tapPulse * 0.8} />
      ) : null}
      <circle cx={586} cy={578} r={4.5} fill={terminalGreen > 0.5 ? C.green : "#3B7FB5"} />

      {/* ---------------- PICKUP PANEL ---------------- */}
      <Panel p={p} x={1000} y={258} w={820} h={570} r={28} stroke="rgba(255,180,84,0.5)" />
      <Label x={1032} y={298} text="PICKUP QUEUE · PICKUP 1" size={15} color={C.amber} weight={800} spacing={2} />
      <Label x={1032} y={338} text="Collect at Pickup 1" size={29} weight={800} />
      <rect x={1492} y={278} width={300} height={86} rx={16} fill="#0A1B31" stroke="rgba(255,180,84,0.4)" strokeWidth={1.8} />
      <Label x={1512} y={304} text="NOW SERVING" size={12} color={C.amber} weight={800} spacing={2} />
      <Label x={1512} y={344} text={pickNow} size={32} color={C.white} weight={800} spacing={0.4} />

      {/* pickup shelf */}
      <rect x={1032} y={366} width={330} height={170} rx={16} fill="rgba(6,18,34,0.55)" stroke="rgba(120,190,255,0.2)" strokeWidth={1.8} />
      <Label x={1052} y={390} text="PICKUP SHELF" size={12} color={C.faint} weight={800} spacing={2} />
      <line x1={1048} y1={478} x2={1346} y2={478} stroke="#2B5C8A" strokeWidth={6} strokeLinecap="round" />
      {drawBag(1064, 404, "P-031", C.blue)}
      {drawBag(1156, 404, "P-034", C.blue)}
      {frame < 272 ? drawBag(1248, 404, "A-104", C.amber, 1, shelfGlow, shelfPop) : null}
      <Label x={1052} y={514} text="Same ticket A-104 · ready for pickup" size={14} color={C.dim} weight={600} />

      <Pill
        x={1032}
        y={540}
        w={296}
        h={40}
        label={frame < 225 ? "Preparing order" : frame < 297 ? "Order ready · A-104" : "Order collected"}
        size={15}
        fill={frame < 225 ? "rgba(255,180,84,0.1)" : "rgba(74,222,128,0.12)"}
        stroke={frame < 225 ? "rgba(255,180,84,0.45)" : "rgba(74,222,128,0.5)"}
        color={frame < 225 ? C.amber : C.green}
        dot={frame < 225 ? C.amber : C.green}
        letterSpacing={0.1}
      />

      {/* counter + staff */}
      <rect x={1050} y={596} width={720} height={128} rx={18} fill="#123A63" stroke="rgba(255,180,84,0.4)" strokeWidth={2.4} />
      <rect x={1042} y={588} width={736} height={22} rx={11} fill="#245F96" />
      <rect x={1076} y={620} width={668} height={4} fill={C.amber} opacity={0.5} />
      <text x={1220} y={692} textAnchor="middle" fontFamily={FONT} fontSize={20} fontWeight={800} letterSpacing={3.5} fill={C.white} opacity={0.6}>
        PICKUP 1 · ONLINE PICKUP
      </text>
      <Actor id="staffB" x={1624} y={640} scale={1.04} pose="point" expression="happy" motion="idle" facing="left" />

      {/* floor journey track */}
      <line x1={230} y1={736} x2={1660} y2={736} stroke={C.teal} strokeWidth={2.6} strokeDasharray="4 14" opacity={0.32} />
      {[560, 1180, 1460].map((x) => (
        <circle
          key={x}
          cx={x}
          cy={736}
          r={7}
          fill={heroX >= x - 8 ? C.teal : "#123A63"}
          stroke={C.teal}
          strokeWidth={2}
          opacity={0.85}
        />
      ))}

      {/* hero customer + carried bag */}
      <Actor
        id="customerA"
        x={heroX}
        y={700}
        scale={1.32}
        pose={heroPose}
        expression="happy"
        motion={heroWalking ? "walk" : "idle"}
        facing="right"
      />
      {carryOp > 0 ? drawBag(carryX, carryY, "A-104", C.green, carryOp) : null}

      {/* completion sparkles + badge */}
      {frame >= 297
        ? Array.from({ length: 10 }).map((_, i) => {
            const t = easeOutCubic(ramp(frame, 297 + i * 0.8, 321 + i * 0.8));
            if (t <= 0) return null;
            const ang = -Math.PI / 2 + (i - 4.5) * 0.32;
            const dist = 40 + t * 130;
            const px = 1460 + Math.cos(ang) * dist;
            const py = 470 + Math.sin(ang) * dist;
            const op = 1 - ramp(frame, 306, 324);
            return (
              <circle key={i} cx={px} cy={py} r={4 + (i % 3)} fill={i % 2 === 0 ? C.green : C.tealSoft} opacity={op * 0.9} />
            );
          })
        : null}
      <g
        opacity={clamp(easeOutBack(ramp(frame, 302, 318)))}
        transform={`translate(0 ${(1 - easeOutCubic(ramp(frame, 302, 318))) * 14})`}
      >
        <rect x={1540} y={470} width={250} height={52} rx={26} fill="rgba(74,222,128,0.12)" stroke="rgba(74,222,128,0.55)" strokeWidth={2} />
        <circle cx={1568} cy={496} r={13} fill={C.green} />
        <Glyph name="check" x={1558} y={486} size={20} color="#06251A" strokeWidth={4} />
        <text x={1590} y={502} fontFamily={FONT} fontSize={18} fontWeight={800} fill={C.green}>
          Journey complete
        </text>
      </g>
    </g>
  );
};

/* ================================================================== */
/* SCENE 10 — Brand finale: montage then FLEXORA end card              */
/* ================================================================== */

const S10_TILE_W = 530;
const S10_TILE_H = 316;
const S10_TILE_X = (col: number): number => 130 + col * 565;
const S10_TILE_Y = (row: number): number => 170 + row * 334;

export const Scene10: FC = () => {
  const { frame } = useScene();
  const p = "s10";
  const montageOut = 1 - ramp(frame, 140, 158);
  const brandIn = ramp(frame, 148, 166);
  const markScale = 1.7 * easeOutBack(ramp(frame, 154, 190));
  const wordT = ramp(frame, 168, 190);
  const subT = ramp(frame, 182, 204);
  const tagT = ramp(frame, 266, 286);
  const ctaT = ramp(frame, 352, 372);
  const stripT = ramp(frame, 166, 190);
  const ringsT = ramp(frame, 150, 190);

  return (
    <g>
      <BaseDefs p={p} />
      <Backdrop p={p} glowX={960} glowY={360} glowR={760} glow2X={240} glow2Y={950} glow2R={560} />

      {/* phase A — 3x2 montage */}
      {montageOut > 0.002 ? (
        <g opacity={montageOut}>
          <text x={960} y={112} textAnchor="middle" fontFamily={FONT} fontSize={24} fontWeight={800} fill={C.tealSoft} letterSpacing={4}>
            ONE PLATFORM · EVERY CUSTOMER-SERVING BUSINESS
          </text>
          {MONTAGE.map((m, i) => {
            const col = i % 3;
            const row = Math.floor(i / 3);
            const x = S10_TILE_X(col);
            const y = S10_TILE_Y(row);
            const t = easeOutBack(ramp(frame, 7 + i * 6, 27 + i * 6));
            const op = ramp(frame, 7 + i * 6, 24 + i * 6);
            const scale = 0.9 + 0.1 * t;
            return (
              <g
                key={m.name}
                opacity={clamp(op)}
                transform={`translate(${x + S10_TILE_W / 2} ${y + S10_TILE_H / 2}) scale(${scale}) translate(${-(x + S10_TILE_W / 2)} ${-(y + S10_TILE_H / 2)})`}
              >
                <Panel p={p} x={x} y={y} w={S10_TILE_W} h={S10_TILE_H} r={24} stroke={`${m.accent}66`} strokeWidth={2.2} />
                <IconBadge name={m.icon} x={x + 24} y={y + 24} size={64} color={m.accent} fill={`${m.accent}1F`} stroke={`${m.accent}66`} />
                <Label x={x + 106} y={y + 54} text={m.name} size={27} weight={800} />
                <Label x={x + 106} y={y + 82} text="Own workflows · own queues" size={16} color={C.dim} weight={500} />
                <Pill
                  x={x + S10_TILE_W - 96}
                  y={y + 24}
                  w={72}
                  h={30}
                  label="Live"
                  size={14}
                  fill="rgba(74,222,128,0.1)"
                  stroke="rgba(74,222,128,0.4)"
                  color={C.green}
                  dot={C.green}
                />
                <Divider x1={x + 24} x2={x + S10_TILE_W - 24} y={y + 104} />
                {m.flows.map((flow, fi) => (
                  <g key={flow}>
                    <circle cx={x + 38} cy={y + 140 + fi * 44} r={6} fill={m.accent} />
                    <text x={x + 58} y={y + 148 + fi * 44} fontFamily={FONT} fontSize={23} fontWeight={700} fill={C.white}>
                      {flow}
                    </text>
                  </g>
                ))}
                <QR x={x + S10_TILE_W - 116} y={y + 124} size={92} seed={`flexora-final-${i}`} />
                <rect x={x + 24} y={y + S10_TILE_H - 66} width={248} height={38} rx={19} fill={`${m.accent}1A`} stroke={`${m.accent}55`} strokeWidth={1.5} />
                <circle cx={x + 48} cy={y + S10_TILE_H - 47} r={5} fill={m.accent} />
                <text x={x + 64} y={y + S10_TILE_H - 41} fontFamily={FONT} fontSize={17} fontWeight={700} fill={m.accent}>
                  Independent queues
                </text>
                <Label x={x + S10_TILE_W - 26} y={y + S10_TILE_H - 41} text="Every ticket tracked" size={15} color={C.dim} weight={600} anchor="end" />
              </g>
            );
          })}
        </g>
      ) : null}

      {/* phase B — FLEXORA end card */}
      <g opacity={brandIn}>
        <g opacity={ringsT}>
          <circle cx={960} cy={318} r={190 + 16 * Math.sin(frame / 18)} fill="none" stroke={C.teal} strokeWidth={2} opacity={0.26} />
          <circle cx={960} cy={318} r={236} fill="none" stroke={C.teal} strokeWidth={1.5} opacity={0.16} strokeDasharray="4 16" />
          <g transform={`rotate(${frame * 0.7} 960 318)`}>
            <circle cx={960} cy={318} r={214} fill="none" stroke={C.teal} strokeWidth={3} opacity={0.5} strokeDasharray="110 380" strokeLinecap="round" />
          </g>
          <g transform={`rotate(${-frame * 0.5} 960 318)`}>
            <circle cx={960} cy={318} r={262} fill="none" stroke={C.blue} strokeWidth={2.5} opacity={0.32} strokeDasharray="70 480" strokeLinecap="round" />
          </g>
        </g>
        <g opacity={ramp(frame, 154, 170)}>
          <BrandMark p={p} x={960 - 36 * markScale} y={318 - 36 * markScale} s={markScale} glow={0.85} />
        </g>
        <g opacity={wordT} transform={`translate(0 ${(1 - wordT) * 24})`}>
          <text x={960} y={590} textAnchor="middle" fontFamily={FONT} fontSize={148} fontWeight={900} fill={C.white} letterSpacing={24}>
            FLEXORA
          </text>
        </g>
        <g opacity={subT} transform={`translate(0 ${(1 - subT) * 16})`}>
          <line x1={960 - 340} x2={960 - 280} y1={640} y2={640} stroke={C.teal} strokeWidth={2.4} opacity={0.7} />
          <line x1={960 + 280} x2={960 + 340} y1={640} y2={640} stroke={C.teal} strokeWidth={2.4} opacity={0.7} />
          <text x={960} y={652} textAnchor="middle" fontFamily={FONT} fontSize={34} fontWeight={700} fill={C.tealSoft} letterSpacing={9}>
            Queue Management System
          </text>
        </g>
        <g opacity={tagT} transform={`translate(0 ${(1 - tagT) * 16})`}>
          <text x={960} y={746} textAnchor="middle" fontFamily={FONT} fontSize={46} fontWeight={800} fill={C.white} letterSpacing={0.4}>
            Your workflows. Your queues. Your way.
          </text>
        </g>
        <g opacity={clamp(ctaT)} transform={`translate(0 ${(1 - easeOutCubic(ctaT)) * 18})`}>
          <rect x={660} y={788} width={600} height={58} rx={29} fill="rgba(25,211,197,0.14)" stroke={C.teal} strokeWidth={2.4} />
          <circle cx={700} cy={817} r={6} fill={C.green} />
          <text x={972} y={826} textAnchor="middle" fontFamily={FONT} fontSize={25} fontWeight={800} fill={C.white} letterSpacing={0.3}>
            Move every customer forward.
          </text>
        </g>
        <Label
          x={960}
          y={906}
          text="Restaurants · Salons · Retail stores · Clinics · Banks · Service centers · Schools · Telecom shops"
          size={18}
          color={C.dim}
          weight={600}
          anchor="middle"
          opacity={stripT}
          spacing={0.4}
        />
      </g>
    </g>
  );
};

