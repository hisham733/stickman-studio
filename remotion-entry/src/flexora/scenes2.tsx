import React from "react";
import type { FC } from "react";
import {
  Backdrop,
  BaseDefs,
  Cursor,
  Divider,
  Glyph,
  Headline,
  IconBadge,
  Label,
  Panel,
  Pill,
  QR,
} from "./art";
import { useScene } from "./context";
import { BizEnv } from "./bizenv";
import { BIZ, MONTAGE, S4_ITEMS, S5_WORKFLOWS } from "./workflows";
import {
  C,
  FONT,
  clamp,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  lerp,
  pathTrack,
  ramp,
} from "./theme";

/* ================================================================== */
/* SCENE 4 — Any business. Your own Workflows. One system.            */
/* ================================================================== */

const S4_STARTS = [0, 180, 330, 480] as const;
const S4_ENDS = [180, 330, 480, 630] as const;

export const Scene4: FC = () => {
  const { frame } = useScene();
  const p = "s4";
  const montage = frame >= 630;
  const montageT = ramp(frame, 624, 648);

  const RX = 900;
  const RY = 196;
  const RW = 920;
  const RH = 640;

  return (
    <g>
      <BaseDefs p={p} />
      <Backdrop p={p} glowX={1500} glowY={140} glowR={660} glow2X={180} glow2Y={940} />
      <Headline
        kicker="BUILT AROUND YOUR OPERATIONS"
        title="Any business. Your own Workflows. One system."
        frame={frame}
        size={52}
      />

      {/* ---------------- Per-business workflow stages ---------------- */}
      {!montage
        ? S4_ITEMS.map((item, i) => {
            const start = S4_STARTS[i];
            const end = S4_ENDS[i];
            const inT = i === 0 ? 1 : easeOutCubic(ramp(frame, start - 10, start + 12));
            const outT = i === 3 ? 0 : easeInOutCubic(ramp(frame, end - 10, end + 10));
            const op = clamp(inT * (1 - outT));
            if (op <= 0.002) return null;
            const dx = (1 - inT) * 64 - outT * 44;
            const accent = item.accent;
            const staffIds = ["staffA", "staffB", "staffC"];
            const customerIds = ["customerA", "customerB", "customerC"];
            const workCount = item.workflows.length;
            return (
              <g key={item.kind} opacity={op}>
                <g transform={`translate(${dx} 0)`}>
                  <BizEnv
                    p={p}
                    clipId={`s4-env-${i}`}
                    kind={item.kind}
                    x={104}
                    y={206}
                    w={760}
                    h={620}
                    frame={frame}
                    staff={staffIds[i % 3]}
                    customer={customerIds[i % 3]}
                    customerDx={lerp(-190, 20, easeOutCubic(ramp(frame, start + 8, start + 52)))}
                    customerMotion={frame < start + 46 ? "idle" : "idle"}
                    customerExpr="happy"
                    staffPose={i % 2 === 0 ? "point" : "stand"}
                    staffExpr="happy"
                    indexLabel={`BUSINESS 0${i + 1} / 04`}
                  />

                  <Panel p={p} x={RX} y={RY} w={RW} h={RH} r={28} stroke={`${accent}66`} />
                  <IconBadge
                    name={BIZ[item.kind].icon}
                    x={RX + 26}
                    y={RY + 24}
                    size={62}
                    color={accent}
                    fill={`${accent}22`}
                    stroke={`${accent}66`}
                  />
                  <Label x={RX + 106} y={RY + 56} text={`${item.title} workflows`} size={31} weight={800} />
                  <Label
                    x={RX + 106}
                    y={RY + 86}
                    text="Each workflow runs its own queues, tickets and QR codes"
                    size={17}
                    color={C.dim}
                    weight={500}
                  />
                  <Pill
                    x={RX + RW - 146}
                    y={RY + 26}
                    w={120}
                    h={34}
                    label={`${workCount} active`}
                    size={16}
                    fill="rgba(74,222,128,0.1)"
                    stroke="rgba(74,222,128,0.4)"
                    color={C.green}
                    dot={C.green}
                  />
                  <Divider x1={RX + 24} x2={RX + RW - 24} y={RY + 102} />

                  {item.workflows.map((wf, k) => {
                    const rowY = RY + 112 + k * 168;
                    const rowX = RX + 24;
                    const rowW = RW - 48;
                    const accentW = "#19D3C5";
                    const pop = easeOutCubic(ramp(frame, start + 8 + k * 5, start + 26 + k * 5));
                    const tickets = [101, 102, 103].map((n) => `${wf.ticketPrefix}-${n}`);
                    const nowCode = `${wf.ticketPrefix}-0${98 - k * 7}`;
                    return (
                      <g key={wf.name} opacity={i === 0 ? pop : clamp(pop + (1 - pop) * 0.4)} transform={`translate(0 ${(1 - pop) * 16})`}>
                        <rect
                          x={rowX}
                          y={rowY}
                          width={rowW}
                          height={154}
                          rx={20}
                          fill="#0C2444"
                          stroke="rgba(120,190,255,0.22)"
                          strokeWidth={1.8}
                        />
                        <rect x={rowX} y={rowY + 18} width={6} height={118} rx={3} fill={k === 0 ? accentW : accent} />
                        <IconBadge
                          name={wf.icon}
                          x={rowX + 22}
                          y={rowY + 44}
                          size={64}
                          color={accent}
                          fill={`${accent}1F`}
                          stroke={`${accent}55`}
                        />
                        <Label x={rowX + 104} y={rowY + 54} text={wf.name} size={28} weight={800} />
                        <Label x={rowX + 104} y={rowY + 82} text={wf.sub} size={17} color={C.dim} weight={500} />
                        {tickets.map((tk, ti) => {
                          const chipW = 68;
                          const cx = rowX + 104 + ti * (chipW + 6);
                          return (
                            <g key={tk}>
                              <rect
                                x={cx}
                                y={rowY + 102}
                                width={chipW}
                                height={30}
                                rx={9}
                                fill="rgba(247,251,255,0.06)"
                                stroke="rgba(157,180,204,0.3)"
                                strokeWidth={1.4}
                              />
                              <text
                                x={cx + chipW / 2}
                                y={rowY + 122}
                                textAnchor="middle"
                                fontFamily={FONT}
                                fontSize={16}
                                fontWeight={700}
                                fill={C.white}
                              >
                                {tk}
                              </text>
                            </g>
                          );
                        })}
                        <Label
                          x={rowX + 520}
                          y={rowY + 46}
                          text="NOW SERVING"
                          size={14}
                          color={C.faint}
                          weight={800}
                          spacing={2}
                        />
                        <Label x={rowX + 520} y={rowY + 92} text={nowCode} size={38} color={accent} weight={800} spacing={0.4} />
                        <Label
                          x={rowX + 520}
                          y={rowY + 122}
                          text={`${wf.queue} · own queue`}
                          size={16}
                          color={C.dim}
                          weight={600}
                        />
                        <QR x={rowX + rowW - 110} y={rowY + 30} size={94} seed={`flexora-s4-${item.kind}-${k}`} />
                      </g>
                    );
                  })}
                  <Label
                    x={RX + 26}
                    y={RY + RH - 26}
                    text="One branch · every workflow has its own queues, tickets and QR codes"
                    size={16}
                    color={C.faint}
                    weight={600}
                  />
                </g>
              </g>
            );
          })
        : null}

      {/* ---------------- Montage: every customer-serving business ---------------- */}
      {montage ? (
        <g opacity={montageT}>
          {MONTAGE.map((m, i) => {
            const col = i % 3;
            const row = Math.floor(i / 3);
            const x = 130 + col * 565;
            const y = 196 + row * 264;
            const w = 530;
            const h = 242;
            const t = easeOutBack(ramp(frame, 632 + i * 9, 658 + i * 9));
            const op = ramp(frame, 630 + i * 9, 650 + i * 9);
            return (
              <g key={m.name} opacity={op} transform={`translate(0 ${(1 - t) * 22}) scale(${0.92 + 0.08 * t})`}>
                <Panel
                  p={p}
                  x={x}
                  y={y}
                  w={w}
                  h={h}
                  r={22}
                  stroke={`${m.accent}66`}
                  strokeWidth={2.2}
                />
                <IconBadge
                  name={m.icon}
                  x={x + 22}
                  y={y + 24}
                  size={66}
                  color={m.accent}
                  fill={`${m.accent}1F`}
                  stroke={`${m.accent}66`}
                />
                <Label x={x + 106} y={y + 56} text={m.name} size={28} weight={800} />
                <Label
                  x={x + 106}
                  y={y + 84}
                  text="Own workflows · own queues"
                  size={16}
                  color={C.dim}
                  weight={500}
                />
                <Divider x1={x + 22} x2={x + w - 22} y={y + 112} />
                {m.flows.map((flow, fi) => {
                  const ft = easeOutCubic(ramp(frame, 644 + i * 8 + fi * 6, 660 + i * 8 + fi * 6));
                  return (
                    <g key={flow} opacity={ft} transform={`translate(${(1 - ft) * 14} 0)`}>
                      <circle cx={x + 34} cy={y + 136 + fi * 36} r={6} fill={m.accent} />
                      <Label x={x + 52} y={y + 143 + fi * 36} text={flow} size={22} weight={700} />
                    </g>
                  );
                })}
                <QR x={x + w - 112} y={y + 126} size={88} seed={`flexora-montage-${i}`} />
                <rect
                  x={x + 22}
                  y={y + h - 46}
                  width={230}
                  height={32}
                  rx={16}
                  fill={`${m.accent}1A`}
                  stroke={`${m.accent}55`}
                  strokeWidth={1.4}
                />
                <circle cx={x + 42} cy={y + h - 30} r={4.5} fill={m.accent} />
                <text
                  x={x + 56}
                  y={y + h - 23}
                  fontFamily={FONT}
                  fontSize={16}
                  fontWeight={700}
                  fill={m.accent}
                >
                  Independent queues
                </text>
                <Label
                  x={x + 270}
                  y={y + h - 22}
                  text="2 workflows"
                  size={16}
                  color={C.faint}
                  weight={600}
                />
              </g>
            );
          })}

          <g opacity={easeOutBack(ramp(frame, 760, 792))} transform={`translate(0 ${(1 - easeOutCubic(ramp(frame, 760, 790))) * 30})`}>
            <rect
              x={360}
              y={748}
              width={1200}
              height={92}
              rx={26}
              fill="rgba(10,31,58,0.94)"
              stroke="rgba(25,211,197,0.65)"
              strokeWidth={2.4}
            />
            <circle cx={404} cy={794} r={9} fill={C.green} />
            <text
              x={960}
              y={808}
              textAnchor="middle"
              fontFamily={FONT}
              fontSize={36}
              fontWeight={800}
              fill={C.white}
              letterSpacing={0.4}
            >
              If you serve customers, Flexora fits your business.
            </text>
          </g>
          <Label
            x={960}
            y={878}
            text="Restaurants · Salons · Retail · Clinics · Banks · Service centers · Schools · Telecom"
            size={19}
            color={C.dim}
            weight={600}
            anchor="middle"
            spacing={0.6}
            opacity={ramp(frame, 770, 800)}
          />
        </g>
      ) : null}
    </g>
  );
};

/* ================================================================== */
/* SCENE 5 — One Branch. Multiple Workflows. Independent Queues.      */
/* ================================================================== */

const S5_COL_X = [110, 690, 1270] as const;
const S5_COL_Y = 320;
const S5_COL_W = 540;
const S5_COL_H = 534;

export const Scene5: FC = () => {
  const { frame } = useScene();
  const p = "s5";
  const focusIdx = frame >= 257 ? 2 : frame >= 152 ? 1 : frame >= 42 ? 0 : -1;
  const allDone = frame >= 330;

  const btn = (i: number): { x: number; y: number } => ({
    x: S5_COL_X[i] + S5_COL_W - 134 + 56,
    y: S5_COL_Y + 26 + 18,
  });

  const cur = pathTrack(frame, [
    { f: 0, x: 880, y: 540 },
    { f: 26, x: btn(0).x, y: btn(0).y },
    { f: 140, x: btn(0).x, y: btn(0).y },
    { f: 150, x: btn(1).x, y: btn(1).y },
    { f: 246, x: btn(1).x, y: btn(1).y },
    { f: 256, x: btn(2).x, y: btn(2).y },
    { f: 340, x: btn(2).x, y: btn(2).y },
    { f: 400, x: 930, y: 620 },
  ]);

  const pressPulse = (f: number): number => {
    const d = frame - f;
    if (d < 0 || d > 10) return 0;
    return Math.min(clamp(d / 2), 1 - clamp((d - 5) / 5));
  };
  const pressed = Math.max(pressPulse(42), pressPulse(152), pressPulse(257));
  const rippleAt = (f: number): number => {
    const d = frame - f;
    return d >= 0 && d <= 16 ? d / 16 : 0;
  };
  const ripple = Math.max(rippleAt(42), rippleAt(152), rippleAt(257));

  const branchT = easeOutCubic(ramp(frame, 0, 20));

  return (
    <g>
      <BaseDefs p={p} />
      <Backdrop p={p} glowX={1420} glowY={120} glowR={680} glow2X={220} glow2Y={960} />
      <Headline
        kicker="ONE BRANCH · EVERY WORKFLOW"
        title="One Branch. Multiple Workflows. Independent Queues."
        frame={frame}
        size={46}
      />

      {/* Branch node */}
      <g opacity={branchT} transform={`translate(0 ${(1 - branchT) * -18})`}>
        <Panel p={p} x={620} y={186} w={680} h={92} r={24} />
        <IconBadge
          name="building"
          x={640}
          y={200}
          size={62}
          color={C.teal}
          fill="rgba(25,211,197,0.16)"
          stroke="rgba(25,211,197,0.5)"
        />
        <Label x={716} y={230} text="CITY CENTRE BRANCH" size={25} weight={800} spacing={1.2} />
        <Label
          x={716}
          y={258}
          text="1 branch · every workflow managed together"
          size={17}
          color={C.dim}
          weight={500}
        />
        <Pill
          x={1150}
          y={214}
          w={126}
          h={36}
          label="3 workflows"
          size={16}
          fill="rgba(25,211,197,0.12)"
          stroke="rgba(25,211,197,0.45)"
          color={C.tealSoft}
        />
      </g>

      {/* connectors from branch to workflow columns */}
      {S5_COL_X.map((x, i) => {
        const wf = S5_WORKFLOWS[i];
        const cx = x + S5_COL_W / 2;
        const t = easeOutCubic(ramp(frame, 14 + i * 4, 40 + i * 4));
        if (t <= 0) return null;
        return (
          <g key={wf.name} opacity={t}>
            <path
              d={`M960 278 C 960 304, ${cx} 290, ${cx} 318`}
              fill="none"
              stroke={wf.accent}
              strokeWidth={3}
              opacity={0.65}
              strokeDasharray="6 12"
              strokeDashoffset={-frame * 1.5}
              strokeLinecap="round"
            />
            <circle cx={cx} cy={318} r={5.5} fill={wf.accent} />
          </g>
        );
      })}

      {/* workflow columns */}
      {S5_WORKFLOWS.map((wf, i) => {
        const x = S5_COL_X[i];
        const accent = wf.accent;
        const appear = easeOutCubic(ramp(frame, 6 + i * 5, 32 + i * 5));
        const selected = focusIdx === i && !allDone;
        const dim = focusIdx >= 0 && !allDone && focusIdx !== i ? 0.55 : 1;
        const lifted = selected ? -12 : 0;
        const pillLabel = allDone ? "Live" : selected ? "Selected" : "Select";
        const pillColor = allDone ? C.green : selected ? accent : C.dim;
        const pillFill = allDone
          ? "rgba(74,222,128,0.12)"
          : selected
            ? `${accent}22`
            : "rgba(157,180,204,0.08)";
        const pillStroke = allDone
          ? "rgba(74,222,128,0.45)"
          : selected
            ? `${accent}88`
            : "rgba(157,180,204,0.3)";

        return (
          <g key={wf.name} opacity={appear * dim} transform={`translate(0 ${(1 - appear) * 34 + lifted})`}>
            <Panel
              p={p}
              x={x}
              y={S5_COL_Y}
              w={S5_COL_W}
              h={S5_COL_H}
              r={26}
              stroke={selected ? accent : "rgba(120,190,255,0.24)"}
              strokeWidth={selected ? 3.2 : 2}
            />
            {selected ? (
              <rect
                x={x + 2}
                y={S5_COL_Y + 2}
                width={S5_COL_W - 4}
                height={S5_COL_H - 4}
                rx={24}
                fill="none"
                stroke={accent}
                strokeWidth={5}
                opacity={0.22 + 0.12 * Math.sin(frame / 6)}
              />
            ) : null}
            <IconBadge
              name={wf.icon}
              x={x + 22}
              y={S5_COL_Y + 24}
              size={64}
              color={accent}
              fill={`${accent}1F`}
              stroke={`${accent}66`}
            />
            <Label x={x + 100} y={S5_COL_Y + 56} text={wf.name} size={30} weight={800} />
            <Label
              x={x + 100}
              y={S5_COL_Y + 84}
              text="Workflow · own queues"
              size={16}
              color={C.dim}
              weight={500}
            />
            <rect
              x={x + S5_COL_W - 134}
              y={S5_COL_Y + 26}
              width={112}
              height={36}
              rx={18}
              fill={pillFill}
              stroke={pillStroke}
              strokeWidth={1.6}
            />
            <circle cx={x + S5_COL_W - 110} cy={S5_COL_Y + 44} r={4.5} fill={pillColor} />
            <text
              x={x + S5_COL_W - 98}
              y={S5_COL_Y + 49}
              fontFamily={FONT}
              fontSize={16}
              fontWeight={700}
              fill={pillColor}
            >
              {pillLabel}
            </text>

            {wf.queues.map((q, qi) => {
              const cardX = x + 18;
              const cardW = S5_COL_W - 36;
              const qy = S5_COL_Y + 110 + qi * 176;
              return (
                <g key={q.name}>
                  <rect
                    x={cardX}
                    y={qy}
                    width={cardW}
                    height={164}
                    rx={18}
                    fill="rgba(6,18,34,0.62)"
                    stroke={selected ? `${accent}88` : "rgba(120,190,255,0.2)"}
                    strokeWidth={1.8}
                  />
                  <rect x={cardX} y={qy + 16} width={5} height={132} rx={2.5} fill={accent} opacity={0.85} />
                  <Label x={cardX + 18} y={qy + 34} text={q.name} size={23} weight={800} />
                  <QR x={cardX + cardW - 102} y={qy + 14} size={86} seed={wf.qrSeeds[qi]} />
                  <Label
                    x={cardX + 18}
                    y={qy + 62}
                    text="NOW SERVING"
                    size={12}
                    color={C.faint}
                    weight={800}
                    spacing={2}
                  />
                  <Label x={cardX + 18} y={qy + 100} text={q.now} size={37} color={accent} weight={800} spacing={0.4} />
                  <Label
                    x={cardX + 196}
                    y={qy + 62}
                    text="WAITING"
                    size={12}
                    color={C.faint}
                    weight={800}
                    spacing={1.8}
                  />
                  {q.waiting.map((tk, ti) => {
                    const chipW = 62;
                    const cx = cardX + 196 + ti * (chipW + 6);
                    return (
                      <g key={tk}>
                        <rect
                          x={cx}
                          y={qy + 72}
                          width={chipW}
                          height={28}
                          rx={8}
                          fill="rgba(247,251,255,0.07)"
                          stroke="rgba(157,180,204,0.3)"
                          strokeWidth={1.3}
                        />
                        <text
                          x={cx + chipW / 2}
                          y={qy + 91}
                          textAnchor="middle"
                          fontFamily={FONT}
                          fontSize={15}
                          fontWeight={700}
                          fill={C.white}
                        >
                          {tk}
                        </text>
                      </g>
                    );
                  })}
                  <rect x={cardX + 18} y={qy + 144} width={cardW - 36} height={6} rx={3} fill="#183E66" />
                  <rect
                    x={cardX + 18}
                    y={qy + 144}
                    width={(cardW - 36) * (0.34 + 0.12 * qi + 0.04 * i)}
                    height={6}
                    rx={3}
                    fill={accent}
                  />
                </g>
              );
            })}

            <rect
              x={x + 18}
              y={S5_COL_Y + 468}
              width={allDone ? 196 : selected ? 200 : 190}
              height={36}
              rx={18}
              fill={allDone ? "rgba(74,222,128,0.1)" : `${accent}1A`}
              stroke={allDone ? "rgba(74,222,128,0.45)" : `${accent}66`}
              strokeWidth={1.5}
            />
            <circle cx={x + 40} cy={S5_COL_Y + 486} r={4.5} fill={allDone ? C.green : accent} />
            <text
              x={x + 54}
              y={S5_COL_Y + 492}
              fontFamily={FONT}
              fontSize={16}
              fontWeight={700}
              fill={allDone ? C.green : accent}
            >
              {allDone ? "Live · independent" : selected ? "Independent queue" : "Own queue"}
            </text>
            <Label
              x={x + 232}
              y={S5_COL_Y + 492}
              text={`${wf.queues.length} queues · never mixes`}
              size={15}
              color={C.dim}
              weight={500}
            />
          </g>
        );
      })}

      {/* cursor */}
      <g opacity={1 - ramp(frame, 360, 390)}>
        <Cursor x={cur.x} y={cur.y} scale={1.35} pressed={pressed} ripple={ripple} />
      </g>

      {/* bottom status strip */}
      <g opacity={easeOutCubic(ramp(frame, 332, 362))}>
        <Pill
          x={720}
          y={872}
          w={480}
          h={44}
          label="Each workflow runs independently — under one branch"
          size={18}
          color={C.tealSoft}
          fill="rgba(25,211,197,0.1)"
          stroke="rgba(25,211,197,0.45)"
          dot={C.green}
          letterSpacing={0.2}
        />
      </g>
    </g>
  );
};

/* ================================================================== */
/* SCENE 6 — Duplicate. Customize. Operate independently.             */
/* ================================================================== */

const S6_LX = 100;
const S6_RX = 1000;
const S6_Y = 186;
const S6_PW = 820;
const S6_PH = 640;

const S6_ORIG = [
  { name: "Counter 1", now: "A-098", waiting: ["A-101", "A-102", "A-103"] },
  { name: "Counter 2", now: "A-087", waiting: ["A-091", "A-094"] },
] as const;

const S6_COPY_READY = [
  { now: "E-004", waiting: ["E-005", "E-006", "E-007"] },
  { now: "E-001", waiting: ["E-002", "E-003"] },
] as const;

export const Scene6: FC = () => {
  const { frame } = useScene();
  const p = "s6";
  const accent = C.amber;
  const copyIn = easeOutCubic(ramp(frame, 56, 86));
  const copyX = S6_RX + (1 - copyIn) * 120;

  const btnX = S6_LX + S6_PW / 2 - 170;
  const btnY = S6_Y + S6_PH - 100;
  const btnW = 340;
  const btnH = 58;

  const cur = pathTrack(frame, [
    { f: 0, x: 760, y: 600 },
    { f: 14, x: 820, y: 700 },
    { f: 42, x: btnX + btnW / 2, y: btnY + btnH / 2 },
    { f: 62, x: btnX + btnW / 2, y: btnY + btnH / 2 },
    { f: 84, x: 760, y: 620 },
  ]);

  const pressPulse = (f: number, hold = 5, fade = 8): number => {
    const d = frame - f;
    if (d < 0 || d > hold + fade) return 0;
    return Math.min(clamp(d / 2), 1 - clamp((d - hold) / fade));
  };
  const pressed = pressPulse(50);
  const ripple = frame >= 52 && frame <= 69 ? (frame - 52) / 17 : 0;

  const NAME = "Express In-store";
  const typingName = frame >= 112 && frame < 150;
  const typedName =
    frame < 112
      ? "In-store"
      : frame >= 150
        ? NAME
        : NAME.slice(0, Math.max(1, Math.floor(clamp((frame - 112) / 38) * NAME.length)));

  const queueName = (qi: number, base: string, edit: string): string => {
    if (frame < 164) return base;
    if (frame >= 182) return edit;
    return edit.slice(0, Math.max(1, Math.floor(clamp((frame - 164) / 18) * edit.length)));
  };

  const copyTicketsReady = frame >= 212;
  const ticketPop = easeOutBack(ramp(frame, 212, 230));

  const renderQueueRows = (
    panelX: number,
    side: "original" | "copy",
    xOffset: number,
  ): React.ReactNode => {
    return [0, 1].map((qi) => {
      const rowX = panelX + 24;
      const rowW = S6_PW - 48;
      const rowY = S6_Y + 116 + qi * 162;
      const rowH = 160;
      const isCopy = side === "copy";
      const accentRow = isCopy ? accent : C.teal;
      const base = S6_ORIG[qi];
      const ready = S6_COPY_READY[qi];
      const qName = isCopy ? queueName(qi, base.name, `Express ${qi + 1}`) : base.name;
      const now = isCopy && copyTicketsReady ? ready.now : base.now;
      const waiting = isCopy && copyTicketsReady ? ready.waiting : base.waiting;
      const seed =
        !isCopy || frame < 178 ? `flexora-inst-${qi + 1}` : `flexora-express-${qi + 1}`;
      const showCaret = isCopy && frame >= 164 && frame < 182 && qi < 2;
      return (
        <g key={`${side}-${qi}`}>
          <rect
            x={rowX + xOffset}
            y={rowY}
            width={rowW}
            height={rowH}
            rx={20}
            fill="rgba(6,18,34,0.6)"
            stroke={isCopy ? `${accent}55` : "rgba(120,190,255,0.22)"}
            strokeWidth={1.8}
          />
          <rect x={rowX + xOffset} y={rowY + 16} width={5} height={rowH - 32} rx={2.5} fill={accentRow} />
          <Label x={rowX + xOffset + 20} y={rowY + 40} text={qName} size={26} weight={800} />
          {showCaret ? (
            <rect
              x={rowX + xOffset + 22 + qName.length * 13.7 + 2}
              y={rowY + 18}
              width={2.5}
              height={28}
              fill={accent}
              opacity={0.5 + 0.5 * Math.sin(frame / 2.4)}
            />
          ) : null}
          <QR x={rowX + xOffset + rowW - 112} y={rowY + 26} size={94} seed={seed} />
          <Label
            x={rowX + xOffset + 20}
            y={rowY + 74}
            text="NOW SERVING"
            size={13}
            color={C.faint}
            weight={800}
            spacing={2}
          />
          <Label
            x={rowX + xOffset + 20}
            y={rowY + 116}
            text={now}
            size={38}
            color={accentRow}
            weight={800}
            spacing={0.4}
          />
          <Label
            x={rowX + xOffset + 228}
            y={rowY + 74}
            text="WAITING"
            size={12}
            color={C.faint}
            weight={800}
            spacing={1.8}
          />
          {waiting.map((tk, ti) => {
            const chipW = 64;
            const cx = rowX + xOffset + 228 + ti * (chipW + 6);
            const pop = isCopy && copyTicketsReady ? ticketPop : 1;
            return (
              <g key={tk} opacity={clamp(pop, 0.001, 1)} transform={`translate(${cx + 32} ${rowY + 100}) scale(${pop}) translate(${-(cx + 32)} ${-(rowY + 100)})`}>
                <rect
                  x={cx}
                  y={rowY + 84}
                  width={chipW}
                  height={30}
                  rx={9}
                  fill="rgba(247,251,255,0.07)"
                  stroke={isCopy && copyTicketsReady ? `${accent}77` : "rgba(157,180,204,0.3)"}
                  strokeWidth={1.4}
                />
                <text
                  x={cx + chipW / 2}
                  y={rowY + 104}
                  textAnchor="middle"
                  fontFamily={FONT}
                  fontSize={16}
                  fontWeight={700}
                  fill={C.white}
                >
                  {tk}
                </text>
              </g>
            );
          })}
          <rect x={rowX + xOffset + 20} y={rowY + 138} width={rowW - 160} height={6} rx={3} fill="#183E66" />
          <rect
            x={rowX + xOffset + 20}
            y={rowY + 138}
            width={(rowW - 160) * (0.4 + 0.12 * qi)}
            height={6}
            rx={3}
            fill={accentRow}
          />
        </g>
      );
    });
  };

  return (
    <g>
      <BaseDefs p={p} accent={accent} />
      <Backdrop p={p} glowX={1480} glowY={160} glowR={600} glow2X={180} glow2Y={940} accent={accent} />
      <Headline
        kicker="DUPLICATE · CUSTOMIZE · OPERATE"
        title="Duplicate. Customize. Operate independently."
        frame={frame}
        size={54}
        accent={C.teal}
      />

      {/* ---------------- ORIGINAL PANEL ---------------- */}
      <Panel
        p={p}
        x={S6_LX}
        y={S6_Y}
        w={S6_PW}
        h={S6_PH}
        r={28}
        stroke="rgba(25,211,197,0.55)"
        strokeWidth={2.4}
      />
      <IconBadge
        name="store"
        x={S6_LX + 22}
        y={S6_Y + 20}
        size={62}
        color={C.teal}
        fill="rgba(25,211,197,0.15)"
        stroke="rgba(25,211,197,0.5)"
      />
      <Label x={S6_LX + 104} y={S6_Y + 56} text="In-store" size={33} weight={800} />
      <Label
        x={S6_LX + 104}
        y={S6_Y + 86}
        text="Original workflow · stays untouched"
        size={17}
        color={C.dim}
        weight={500}
      />
      <Pill
        x={S6_LX + S6_PW - 152}
        y={S6_Y + 24}
        w={126}
        h={36}
        label="Original"
        size={16}
        fill="rgba(25,211,197,0.12)"
        stroke="rgba(25,211,197,0.45)"
        color={C.tealSoft}
        dot={C.teal}
      />
      <Divider x1={S6_LX + 24} x2={S6_LX + S6_PW - 24} y={S6_Y + 102} />
      {renderQueueRows(S6_LX, "original", 0)}

      {/* Duplicate button */}
      <g>
        <rect
          x={btnX}
          y={btnY + 6}
          width={btnW}
          height={btnH}
          rx={18}
          fill="#020812"
          opacity={0.45}
        />
        <rect
          x={btnX}
          y={btnY + pressed * 3}
          width={btnW}
          height={btnH}
          rx={18}
          fill={frame >= 56 ? "rgba(25,211,197,0.22)" : "rgba(25,211,197,0.14)"}
          stroke={C.teal}
          strokeWidth={2.4}
        />
        <Glyph name="copy" x={btnX + 38} y={btnY + 14 + pressed * 3} size={30} color={C.tealSoft} />
        <text
          x={btnX + 84}
          y={btnY + 37 + pressed * 3}
          fontFamily={FONT}
          fontSize={23}
          fontWeight={800}
          fill={C.white}
          letterSpacing={0.3}
        >
          {frame >= 56 ? "Workflow duplicated" : "Duplicate workflow"}
        </text>
        {frame >= 56 && frame < 100 ? (
          <g opacity={easeOutCubic(ramp(frame, 56, 68))}>
            <circle cx={btnX + btnW - 36} cy={btnY + 29} r={13} fill={C.green} />
            <Glyph name="check" x={btnX + btnW - 46} y={btnY + 19} size={20} color="#06251A" strokeWidth={4} />
          </g>
        ) : null}
      </g>

      {/* three-step tracker inside left panel gap */}
      {["Duplicate", "Customize", "Operate"].map((step, i) => {
        const active = i === 0 ? frame < 108 : i === 1 ? frame >= 108 && frame < 207 : frame >= 207;
        const x = S6_LX + S6_PW / 2 - 3 * 74 - 8 + i * 156;
        return (
          <g key={step} opacity={active ? 1 : 0.45}>
            <rect
              x={x}
              y={S6_Y + S6_PH - 184}
              width={142}
              height={34}
              rx={17}
              fill={active ? "rgba(25,211,197,0.14)" : "rgba(157,180,204,0.06)"}
              stroke={active ? "rgba(25,211,197,0.6)" : "rgba(157,180,204,0.25)"}
              strokeWidth={1.4}
            />
            <text
              x={x + 71}
              y={S6_Y + S6_PH - 161}
              textAnchor="middle"
              fontFamily={FONT}
              fontSize={16}
              fontWeight={700}
              fill={active ? C.white : C.dim}
            >
              {`${i + 1} · ${step}`}
            </text>
          </g>
        );
      })}

      {/* arrow in the gap */}
      <g opacity={easeOutCubic(ramp(frame, 58, 88))}>
        <line
          x1={S6_LX + S6_PW + 4}
          x2={S6_RX - 12}
          y1={S6_Y + 280}
          y2={S6_Y + 280}
          stroke={accent}
          strokeWidth={3}
          strokeDasharray="5 8"
          strokeDashoffset={-frame * 1.6}
        />
        <path d={`M${S6_RX - 12} ${S6_Y + 271} L${S6_RX - 2} ${S6_Y + 280} L${S6_RX - 12} ${S6_Y + 289} Z`} fill={accent} />
      </g>

      {/* ---------------- COPY PANEL ---------------- */}
      <g opacity={copyIn} transform={`translate(${copyX - S6_RX} 0)`}>
        <Panel
          p={p}
          x={S6_RX}
          y={S6_Y}
          w={S6_PW}
          h={S6_PH}
          r={28}
          stroke={`${accent}88`}
          strokeWidth={2.6}
        />
        <IconBadge
          name={frame < 110 ? "copy" : "store"}
          x={S6_RX + 22}
          y={S6_Y + 20}
          size={62}
          color={accent}
          fill={`${accent}22`}
          stroke={`${accent}66`}
        />
        <rect
          x={S6_RX + 94}
          y={S6_Y + 18}
          width={380}
          height={56}
          rx={14}
          fill={typingName ? "rgba(255,180,84,0.1)" : "rgba(6,18,34,0.3)"}
          stroke={typingName ? accent : frame >= 150 ? `${accent}77` : "rgba(157,180,204,0.22)"}
          strokeWidth={typingName ? 2.4 : 1.5}
        />
        <Label x={S6_RX + 108} y={S6_Y + 55} text={typedName} size={32} weight={800} color={C.white} />
        {typingName ? (
          <rect
            x={S6_RX + 110 + typedName.length * 17.4}
            y={S6_Y + 30}
            width={3}
            height={34}
            fill={accent}
            opacity={0.4 + 0.6 * Math.sin(frame / 2.2)}
          />
        ) : null}
        <Label
          x={S6_RX + 104}
          y={S6_Y + 92}
          text={frame < 108 ? "Copied workflow · customize its name" : "Custom workflow · own queues and identity"}
          size={17}
          color={C.dim}
          weight={500}
        />
        <Pill
          x={S6_RX + S6_PW - 152}
          y={S6_Y + 24}
          w={126}
          h={36}
          label={frame >= 240 ? "Live" : frame >= 150 ? "Updated" : "Copy"}
          size={16}
          fill={frame >= 240 ? "rgba(74,222,128,0.1)" : "rgba(255,180,84,0.12)"}
          stroke={frame >= 240 ? "rgba(74,222,128,0.45)" : "rgba(255,180,84,0.5)"}
          color={frame >= 240 ? C.green : accent}
          dot={frame >= 240 ? C.green : accent}
        />
        <Divider x1={S6_RX + 24} x2={S6_RX + S6_PW - 24} y={S6_Y + 108} />
        {renderQueueRows(S6_RX, "copy", 0)}
      </g>

      {/* cursor */}
      <g opacity={1 - ramp(frame, 66, 86)}>
        <Cursor x={cur.x} y={cur.y} scale={1.35} pressed={pressed} ripple={ripple} />
      </g>

      {/* bottom hint + completion banner */}
      <Label
        x={960}
        y={862}
        text="Duplicate a workflow → rename it and its queues → run it side by side."
        size={23}
        color={C.dim}
        weight={600}
        anchor="middle"
        opacity={easeOutCubic(ramp(frame, 64, 92))}
      />
      <g opacity={easeOutBack(ramp(frame, 244, 274))}>
        <Pill
          x={660}
          y={882}
          w={600}
          h={46}
          label="Original untouched · New workflow independent"
          size={20}
          color={C.tealSoft}
          fill="rgba(25,211,197,0.1)"
          stroke="rgba(25,211,197,0.5)"
          dot={C.green}
          letterSpacing={0.2}
        />
      </g>
    </g>
  );
};
