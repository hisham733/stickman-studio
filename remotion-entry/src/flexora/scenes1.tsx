import React from "react";
import type { FC } from "react";
import {
  Actor,
  Backdrop,
  BaseDefs,
  BrandMark,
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
import { BIZ, S1_BIZ_ORDER, S5_WORKFLOWS } from "./workflows";
import { C, FONT, clamp, easeInOutCubic, easeOutBack, easeOutCubic, lerp, ramp } from "./theme";

/* ================================================================== */
/* SCENE 1 — Different businesses. Different operations.               */
/* ================================================================== */

export const Scene1: FC = () => {
  const { frame } = useScene();
  const p = "s1";
  const ENV = 60;
  const active = Math.min(5, Math.floor(frame / ENV));
  const lf = frame - active * ENV;
  const listX = 100;
  const listY = 196;
  const listW = 640;
  const listH = 650;
  const envX = 780;
  const envY = 196;
  const envW = 1010;
  const envH = 650;
  const rowY = (i: number): number => listY + 36 + i * 92;
  const prev = lf < 12 && active > 0 ? active - 1 : active;
  const hlT = lf < 12 ? easeOutCubic(clamp(lf / 12)) : 1;
  const hlY = lerp(rowY(prev), rowY(active), hlT);
  const activeBiz = S1_BIZ_ORDER[active];
  const tags = BIZ[activeBiz].tags;
  const accent = BIZ[activeBiz].accent;
  const tagWidths = tags.map((t) => t.length * 12.4 + 62);
  const totalTagW = tagWidths.reduce((a, b) => a + b, 0) + 16 * (tags.length - 1);
  let tagCursor = envX + (envW - totalTagW) / 2;
  const customerIds = ["customerA", "customerB", "customerC"];
  const staffIds = ["staffA", "staffB", "staffC"];

  return (
    <g>
      <BaseDefs p={p} />
      <Backdrop p={p} glowX={1560} glowY={180} glowR={700} glow2X={140} glow2Y={950} />
      <Headline kicker="EVERY BUSINESS IS DIFFERENT" title="Different businesses. Different operations." frame={frame} size={60} />

      {/* Business selector */}
      <Panel p={p} x={listX} y={listY} w={listW} h={listH} r={30} />
      <Label x={listX + 34} y={listY + 40} text="WHO YOU SERVE" size={19} color={C.faint} weight={800} spacing={3.2} />
      <Label x={listX + listW - 34} y={listY + 40} text={`0${active + 1} / 06`} size={19} color={C.teal} weight={700} spacing={2} anchor="end" />
      <rect x={listX + 28} y={hlY} width={listW - 56} height={80} rx={20} fill="rgba(25,211,197,0.13)" stroke={accent} strokeOpacity={0.6} strokeWidth={2.2} />
      <rect x={listX + 28} y={hlY + 14} width={6} height={52} rx={3} fill={accent} />
      {S1_BIZ_ORDER.map((kind, i) => {
        const biz = BIZ[kind];
        const y = rowY(i);
        const on = i === active;
        return (
          <g key={kind} opacity={on ? 1 : 0.6}>
            <circle cx={listX + 72} cy={y + 40} r={25} fill={on ? biz.accent : "#12365B"} opacity={on ? 0.22 : 1} />
            <Glyph name={biz.icon} x={listX + 58} y={y + 26} size={28} color={on ? biz.accent : C.dim} />
            <text x={listX + 114} y={y + 49} fontFamily={FONT} fontSize={30} fontWeight={800} fill={on ? C.white : "#C6D6E8"} letterSpacing={0.2}>
              {biz.short}
            </text>
            {on ? <circle cx={listX + listW - 52} cy={y + 40} r={7} fill={biz.accent} /> : null}
            {i < 5 && !on && (i + 1) !== active ? (
              <line x1={listX + 52} x2={listX + listW - 52} y1={y + 86} y2={y + 86} stroke="#1E4B73" strokeWidth={1.5} opacity={0.5} />
            ) : null}
          </g>
        );
      })}
      {/* segment progress */}
      <Label x={listX + 34} y={listY + listH - 66} text="BUSINESS MIX" size={17} color={C.faint} weight={800} spacing={3} />
      {Array.from({ length: 6 }).map((_, i) => {
        const segW = (listW - 68 - 5 * 10) / 6;
        const x = listX + 34 + i * (segW + 10);
        const fill = i < active ? 1 : i === active ? clamp((frame - active * ENV) / ENV) : 0;
        return (
          <g key={i}>
            <rect x={x} y={listY + listH - 46} width={segW} height={7} rx={3.5} fill="#1B4269" />
            <rect x={x} y={listY + listH - 46} width={segW * fill} height={7} rx={3.5} fill={i === active ? BIZ[S1_BIZ_ORDER[i]].accent : C.teal} />
          </g>
        );
      })}

      {/* Environment stage */}
      {S1_BIZ_ORDER.map((kind, i) => {
        const vis = frame - i * ENV;
        if (vis < -12 || vis > ENV + 12) return null;
        const enter = easeOutCubic(clamp(vis / 12));
        const exit = easeInOutCubic(clamp((frame - (i + 1) * ENV) / 9));
        const opacity = clamp(vis / 9) * (1 - exit);
        if (opacity <= 0.002) return null;
        const dx = (1 - enter) * 130 - exit * 90;
        const local = clamp(vis, 0, ENV);
        const walk = easeOutCubic(clamp((local - 4) / 34));
        return (
          <g key={kind} transform={`translate(${dx} 0)`} opacity={opacity}>
            <BizEnv
              p={p}
              clipId={`env-${i}`}
              kind={kind}
              x={envX}
              y={envY}
              w={envW}
              h={envH}
              frame={frame}
              staff={staffIds[i % 3]}
              customer={customerIds[i % 3]}
              customerDx={lerp(-230, 26, walk)}
              customerMotion={local < 40 ? "walk" : "idle"}
              customerExpr="happy"
              staffPose={i % 2 === 0 ? "point" : "stand"}
              staffExpr="happy"
              indexLabel={`BUSINESS 0${i + 1} / 06`}
            />
          </g>
        );
      })}

      {/* Operation tags for the active business */}
      {tags.map((tag, i) => {
        const t = easeOutCubic(clamp((lf - 6 - i * 7) / 12));
        const w = tagWidths[i];
        const x = tagCursor;
        tagCursor += w + 16;
        return (
          <g key={tag} opacity={t} transform={`translate(0 ${(1 - t) * 14})`}>
            <rect x={x} y={852} width={w} height={44} rx={22} fill="rgba(6,19,36,0.92)" stroke={accent} strokeOpacity={0.55} strokeWidth={1.8} />
            <circle cx={x + 24} cy={874} r={5} fill={accent} />
            <text x={x + 40} y={882} fontFamily={FONT} fontSize={21} fontWeight={700} fill={C.white} letterSpacing={0.2}>
              {tag}
            </text>
          </g>
        );
      })}
    </g>
  );
};

/* ================================================================== */
/* SCENE 2 — The queue problem, then a better way                      */
/* ================================================================== */

const PX = 140;
const PY = 196;
const PW = 1640;
const PH = 690;

const chaosTickets = [
  { x: 700, code: "A-104", c: "#FFB454", r: -7 },
  { x: 806, code: "D-012", c: "#5AA9FF", r: 5 },
  { x: 914, code: "P-031", c: "#B794F6", r: -4 },
  { x: 1020, code: "A-118", c: "#FF8F6B", r: 8 },
  { x: 1124, code: "D-015", c: "#5AA9FF", r: -6 },
  { x: 1226, code: "P-036", c: "#B794F6", r: 4 },
];

export const Scene2: FC = () => {
  const { frame } = useScene();
  const p = "s2";
  const sp = easeInOutCubic(clamp((frame - 200) / 62));
  const sweepX = PX + PW * sp;
  const sweeping = frame > 200 && frame < 262;
  const cleanGlow = ramp(frame, 250, 280);

  const chaosCard = (x: number, y: number, title: string, icon: "store" | "bag" | "phone", rot: number, color: string, opacity: number): React.ReactNode => (
    <g transform={`translate(${x} ${y}) rotate(${rot + Math.sin(frame / 26 + x * 0.01) * 1.6})`} opacity={opacity}>
      <rect x={0} y={0} width={290} height={138} rx={18} fill="#0F2B4F" stroke={color} strokeWidth={3} />
      <circle cx={38} cy={38} r={20} fill={color} opacity={0.22} />
      <Glyph name={icon} x={25} y={25} size={26} color={color} />
      <text x={68} y={46} fontFamily={FONT} fontSize={23} fontWeight={800} fill={C.white}>
        {title}
      </text>
      {[0, 1, 2].map((r) => (
        <g key={r}>
          <rect x={22} y={64 + r * 22} width={246 - r * 42} height={12} rx={6} fill={color} opacity={0.3 - r * 0.06} />
        </g>
      ))}
    </g>
  );

  return (
    <g>
      <BaseDefs p={p} accent={C.amber} />
      <Backdrop p={p} glowX={1420} glowY={120} glowR={620} glow2X={180} glow2Y={950} accent={C.amber} />
      <Headline kicker="THE PROBLEM" title="Your operations shouldn't be limited by your queue system." frame={frame} size={50} accent={C.amber} />

      <rect x={PX} y={PY + 12} width={PW} height={PH} rx={30} fill="#020812" opacity={0.5} />
      <rect x={PX} y={PY} width={PW} height={PH} rx={30} fill="#0A1C34" />
      <clipPath id="s2-stage">
        <rect x={PX} y={PY} width={PW} height={PH} rx={30} />
      </clipPath>
      <defs>
        <clipPath id="s2-chaos-region">
          <rect x={sweepX} y={PY} width={PX + PW - sweepX} height={PH} />
        </clipPath>
        <clipPath id="s2-clean-region">
          <rect x={PX} y={PY} width={Math.max(0, sweepX - PX)} height={PH} />
        </clipPath>
      </defs>

      <g clipPath="url(#s2-stage)">
        {/* ---------------- CHAOS ---------------- */}
        <g clipPath="url(#s2-chaos-region)">
          <rect x={PX} y={PY} width={PW} height={PH} fill="#0B1D35" />
          <circle cx={360} cy={330} r={360} fill="#FF7A7A" opacity={0.07} />
          <rect x={PX} y={PY} width={PW} height={PH} fill={`url(#${p}-grid)`} opacity={0.22} />

          <Pill x={180} y={228} w={226} h={42} label="Manual tickets" size={19} fill="rgba(255,122,122,0.12)" stroke="rgba(255,122,122,0.5)" color="#FFC9C9" dot="#FF7A7A" />
          <Pill x={422} y={228} w={196} h={42} label="No visibility" size={19} fill="rgba(255,122,122,0.12)" stroke="rgba(255,122,122,0.5)" color="#FFC9C9" dot="#FF7A7A" />
          <Pill x={634} y={228} w={204} h={42} label="Mixed queues" size={19} fill="rgba(255,122,122,0.12)" stroke="rgba(255,122,122,0.5)" color="#FFC9C9" dot="#FF7A7A" />

          {/* tangled connectors */}
          {[
            { d: "M470 400 C 620 380 600 590 760 620", c: "#FFB454" },
            { d: "M500 470 C 680 520 650 640 900 630", c: "#B794F6" },
            { d: "M470 560 C 640 640 720 560 880 612", c: "#5AA9FF" },
            { d: "M820 470 C 720 540 860 600 1010 624", c: "#FF7A7A" },
          ].map((path, i) => (
            <path key={i} d={path.d} fill="none" stroke={path.c} strokeWidth={5} strokeLinecap="round" strokeDasharray="14 12" strokeDashoffset={-frame * (1.4 + i * 0.3)} opacity={0.65} />
          ))}

          {chaosCard(190, 300, "In-store", "store", -7, "#FFB454", 0.96)}
          {chaosCard(245, 420, "Online pickup", "bag", 4, "#B794F6", 0.96)}
          {chaosCard(198, 545, "Phone orders", "phone", -2, "#5AA9FF", 0.96)}

          {/* one shared queue rail */}
          <rect x={640} y={640} width={830} height={62} rx={18} fill="#102A4B" stroke="rgba(255,176,84,0.55)" strokeWidth={2.5} />
          <text x={1055} y={679} textAnchor="middle" fontFamily={FONT} fontSize={22} fontWeight={800} letterSpacing={4} fill="#FFD9A8" opacity={0.85}>
            ONE SHARED QUEUE
          </text>
          {chaosTickets.map((tk, i) => (
            <g key={tk.code} transform={`translate(${tk.x} ${592 + Math.sin(frame / 13 + i * 1.3) * 9}) rotate(${tk.r + Math.sin(frame / 17 + i) * 3})`}>
              <rect x={0} y={0} width={94} height={50} rx={10} fill="#F7FBFF" stroke={tk.c} strokeWidth={4} />
              <text x={47} y={32} textAnchor="middle" fontFamily={FONT} fontSize={22} fontWeight={800} fill="#071426">
                {tk.code}
              </text>
            </g>
          ))}

          {["customerA", "customerB", "customerC"].map((id, i) => (
            <Actor
              key={id}
              id={id}
              x={712 + i * 188 + Math.sin(frame / 15 + i * 2) * 4}
              y={806}
              scale={1.62}
              pose="stand"
              expression={i === 0 ? "thinking" : i === 1 ? "sad" : "angry"}
              motion="idle"
              facing="right"
            />
          ))}
          {[0, 1, 2].map((i) => (
            <g key={i} opacity={0.55 + 0.35 * Math.sin(frame / 9 + i)}>
              <circle cx={742 + i * 188} cy={468 - (i % 2) * 16} r={21} fill="#0B1D35" stroke="#FFB454" strokeWidth={2.5} />
              <text x={742 + i * 188} y={477 - (i % 2) * 16} textAnchor="middle" fontFamily={FONT} fontSize={25} fontWeight={800} fill="#FFB454">
                ?
              </text>
            </g>
          ))}

          {/* overwhelmed staff + desk */}
          <Actor id="staffB" x={1548 + Math.sin(frame / 7) * 5} y={826} scale={1.7} pose="reach" expression="shock" motion="idle" facing="left" />
          <rect x={1420} y={742} width={340} height={144} rx={18} fill="#12365B" stroke="rgba(255,176,84,0.45)" strokeWidth={2.5} />
          <rect x={1412} y={736} width={356} height={20} rx={10} fill="#245F96" />
          <text x={1590} y={836} textAnchor="middle" fontFamily={FONT} fontSize={21} fontWeight={800} letterSpacing={3.4} fill={C.white} opacity={0.55}>
            FRONT DESK
          </text>
          {[
            { x: 1440, y: 330, r: -14, c: "#FFB454", code: "A-104" },
            { x: 1600, y: 300, r: 12, c: "#5AA9FF", code: "D-012" },
            { x: 1700, y: 420, r: 18, c: "#B794F6", code: "P-031" },
            { x: 1500, y: 470, r: -8, c: "#FF8F6B", code: "A-118" },
          ].map((tk, i) => (
            <g key={i} transform={`translate(${tk.x} ${tk.y + Math.sin(frame / 10 + i * 1.7) * 14}) rotate(${tk.r + Math.sin(frame / 12 + i) * 6})`}>
              <rect x={0} y={0} width={92} height={48} rx={10} fill="#F7FBFF" stroke={tk.c} strokeWidth={4} />
              <text x={46} y={31} textAnchor="middle" fontFamily={FONT} fontSize={21} fontWeight={800} fill="#071426">
                {tk.code}
              </text>
            </g>
          ))}
          {[
            { x: 1785 - 100, y: 252 },
            { x: 1380, y: 252 },
          ].map((pos, i) => (
            <g key={i} opacity={0.6 + 0.4 * Math.sin(frame / 7 + i * 2)}>
              <circle cx={pos.x} cy={pos.y} r={19} fill="#FF7A7A" />
              <text x={pos.x} y={pos.y + 9} textAnchor="middle" fontFamily={FONT} fontSize={26} fontWeight={900} fill="#2A0707">
                !
              </text>
            </g>
          ))}
        </g>

        {/* ---------------- CLEAN ---------------- */}
        <g clipPath="url(#s2-clean-region)">
          <rect x={PX} y={PY} width={PW} height={PH} fill="#0A1F3A" />
          <rect x={PX} y={PY} width={PW} height={PH} fill={`url(#${p}-grid)`} opacity={0.3} />
          <circle cx={330} cy={430} r={330} fill={`url(#${p}-glow)`} opacity={0.8} />
          <circle cx={1430} cy={430} r={420} fill={`url(#${p}-glow)`} opacity={0.65} />
          <Pill x={PX + 620} y={226} w={430} h={46} label="A BETTER WAY IS ALREADY HERE" size={20} color={C.tealSoft} fill="rgba(25,211,197,0.12)" stroke="rgba(25,211,197,0.55)" letterSpacing={2.4} />

          {/* QR stand */}
          <rect x={200} y={286} width={310} height={520} rx={24} fill="#0D2748" stroke="rgba(25,211,197,0.45)" strokeWidth={2.4} />
          <Pill x={236} y={308} w={238} h={42} label="SCAN TO JOIN" size={19} fill="rgba(25,211,197,0.16)" stroke="rgba(25,211,197,0.55)" color={C.tealSoft} dot={C.teal} letterSpacing={2} />
          <QR x={252} y={372} size={206} seed="flexora-clean-counter-1" />
          <Label x={355} y={624} text="Counter 1 · In-store" size={23} color={C.white} weight={800} anchor="middle" />
          <Label x={355} y={656} text="Join from your phone in seconds" size={17} color={C.dim} weight={600} anchor="middle" />
          <rect x={280} y={690} width={150} height={54} rx={16} fill="rgba(25,211,197,0.14)" stroke="rgba(25,211,197,0.5)" strokeWidth={2} />
          <Label x={355} y={714} text="QUEUE" size={15} color={C.teal} weight={800} anchor="middle" spacing={3} />
          <Label x={355} y={735} text="A-104" size={20} color={C.white} weight={800} anchor="middle" />

          {/* guided queue */}
          <line x1={586} x2={1100} y1={700} y2={700} stroke={C.teal} strokeWidth={3} opacity={0.35} strokeDasharray="4 12" />
          {["customerA", "customerB", "customerC"].map((id, i) => (
            <g key={id}>
              <circle cx={632 + i * 146} cy={700} r={11 + 3 * Math.sin(frame / 12 + i)} fill="none" stroke={C.teal} strokeWidth={2.5} opacity={0.6} />
              <circle cx={632 + i * 146} cy={700} r={4} fill={C.teal} />
              <Actor id={id} x={632 + i * 146} y={824} scale={1.62} pose="stand" expression="happy" motion="idle" facing="right" />
              <g transform={`translate(${596 + i * 146} ${468 + (i % 2) * 14})`}>
                <rect x={0} y={0} width={86} height={44} rx={9} fill="#F7FBFF" stroke={C.teal} strokeWidth={4} />
                <text x={43} y={29} textAnchor="middle" fontFamily={FONT} fontSize={20} fontWeight={800} fill="#071426">
                  {`A-10${i + 2}`}
                </text>
              </g>
            </g>
          ))}

          {/* Now serving display */}
          <rect x={1176} y={286} width={472} height={128} rx={22} fill="#0D2748" stroke="rgba(25,211,197,0.5)" strokeWidth={2.4} />
          <Label x={1206} y={328} text="NOW SERVING" size={18} color={C.teal} weight={800} spacing={3.6} />
          <Label x={1206} y={390} text="A-098" size={54} color={C.white} weight={800} spacing={1} />
          <Label x={1616} y={334} text="Counter 1" size={21} color={C.dim} weight={700} anchor="end" />
          <Label x={1616} y={364} text="In-store workflow" size={18} color={C.faint} weight={600} anchor="end" />
          <circle cx={1608} cy={392} r={6} fill={C.green} />
          <Label x={1594} y={398} text="Live" size={18} color={C.green} weight={700} anchor="end" />

          {/* counter + staff */}
          <Actor id="staffA" x={1470} y={880} scale={1.72} pose="point" expression="happy" motion="idle" facing="left" />
          <rect x={1160} y={716} width={612} height={176} rx={20} fill="#123A63" stroke="rgba(25,211,197,0.5)" strokeWidth={2.5} />
          <rect x={1152} y={708} width={628} height={22} rx={11} fill="#245F96" />
          <rect x={1184} y={740} width={564} height={4} fill={C.teal} opacity={0.55} />
          <text x={1466} y={832} textAnchor="middle" fontFamily={FONT} fontSize={22} fontWeight={800} letterSpacing={3.6} fill={C.white} opacity={0.58}>
            COUNTER 1 · FLEXORA
          </text>
          <rect x={1196} y={646} width={88} height={60} rx={10} fill="#08182C" stroke="#3B7FB5" strokeWidth={2.5} />
          <rect x={1206} y={655} width={68} height={32} rx={5} fill={C.teal} opacity={0.9} />
          <rect x={1620} y={664} width={98} height={42} rx={8} fill="#0A1B31" stroke={C.teal} strokeWidth={2} />
          <rect x={1632} y={674} width={74} height={22} rx={5} fill="#F7FBFF" opacity={0.9} />
          <circle cx={1752} cy={684} r={8} fill={C.green} opacity={0.9} />
        </g>

        {/* ---------------- SWEEP BEAM ---------------- */}
        {sweeping ? (
          <g>
            <rect x={sweepX - 250} y={PY} width={250} height={PH} fill={`url(#${p}-beam)`} opacity={0.65} />
            <rect x={sweepX - 3} y={PY} width={6} height={PH} fill="#EFFFFD" opacity={0.95} />
            <rect x={sweepX - 16} y={PY} width={32} height={PH} fill={C.teal} opacity={0.25} />
            {[0, 1, 2, 3, 4].map((i) => (
              <circle key={i} cx={sweepX - 30 - i * 26} cy={300 + i * 108 + Math.sin(frame / 6 + i) * 22} r={5 - i * 0.5} fill={C.tealSoft} opacity={0.7 - i * 0.1} />
            ))}
          </g>
        ) : null}

        {/* Clean-state glow after sweep */}
        {cleanGlow > 0 && sp >= 1 ? (
          <g opacity={cleanGlow * (0.45 + 0.2 * Math.sin(frame / 14))}>
            <rect x={PX + 2} y={PY + 2} width={PW - 4} height={PH - 4} rx={28} fill="none" stroke={C.teal} strokeWidth={5} />
          </g>
        ) : null}
      </g>
      <rect x={PX + 1} y={PY + 1} width={PW - 2} height={PH - 2} rx={29} fill="none" stroke="rgba(120,190,255,0.28)" strokeWidth={2} />
    </g>
  );
};

/* ================================================================== */
/* SCENE 3 — Flexora brand reveal + illustrative dashboard             */
/* ================================================================== */

export const Scene3: FC = () => {
  const { frame } = useScene();
  const p = "s3";
  const brandOut = ramp(frame, 100, 126);
  const markIn = ramp(frame, 16, 34);
  const markScale = 1.55 * Math.max(0.01, easeOutBack(ramp(frame, 18, 54)));
  const wordT = ramp(frame, 34, 58);
  const subT = ramp(frame, 58, 82);
  const ringT = ramp(frame, 8, 46);
  const headerT = ramp(frame, 104, 132);
  const dashT = easeOutCubic(ramp(frame, 104, 150));
  const dx = 130;
  const dy = 124;
  const dw = 1660;
  const dh = 780;
  const cards = S5_WORKFLOWS;

  return (
    <g>
      <BaseDefs p={p} />
      <Backdrop p={p} glowX={960} glowY={410} glowR={760} glow2X={240} glow2Y={930} glow2R={560} />
      {/* drifting particles */}
      {Array.from({ length: 26 }).map((_, i) => {
        const bx = 120 + ((i * 317) % 1680);
        const by = 140 + ((i * 197) % 820);
        const ph = frame / (44 + (i % 5) * 9) + i * 1.7;
        return (
          <circle key={i} cx={bx + Math.sin(ph) * 28} cy={by + Math.cos(ph * 0.8) * 20} r={2 + (i % 4)} fill={i % 3 === 0 ? C.tealSoft : "#9BD8FF"} opacity={0.14 + 0.16 * (0.5 + 0.5 * Math.sin(ph * 1.3))} />
        );
      })}

      {/* Phase A — hero brand reveal */}
      <g opacity={1 - brandOut} transform={`translate(0 ${-34 * brandOut})`}>
        <g opacity={ringT}>
          <circle cx={960} cy={392} r={250 + 26 * Math.sin(frame / 18)} fill="none" stroke={C.teal} strokeWidth={2} opacity={0.28} />
          <circle cx={960} cy={392} r={310} fill="none" stroke={C.teal} strokeWidth={1.5} opacity={0.16} strokeDasharray="4 16" />
          <g transform={`rotate(${frame * 0.7} 960 392)`}>
            <circle cx={960} cy={392} r={282} fill="none" stroke={C.teal} strokeWidth={3} opacity={0.5} strokeDasharray="120 420" strokeLinecap="round" />
          </g>
          <g transform={`rotate(${-frame * 0.5} 960 392)`}>
            <circle cx={960} cy={392} r={340} fill="none" stroke={C.blue} strokeWidth={2.5} opacity={0.35} strokeDasharray="80 640" strokeLinecap="round" />
          </g>
        </g>
        <g opacity={markIn}>
          <BrandMark p={p} x={960 - 36 * markScale} y={392 - 34 * markScale - 28} s={markScale} glow={0.8} />
        </g>
        <g opacity={wordT} transform={`translate(0 ${(1 - wordT) * 26})`}>
          <text x={960} y={656} textAnchor="middle" fontFamily={FONT} fontSize={136} fontWeight={900} fill={C.white} letterSpacing={22}>
            FLEXORA
          </text>
        </g>
        <g opacity={subT} transform={`translate(0 ${(1 - subT) * 16})`}>
          <line x1={960 - 380 - subT * 40} x2={960 - 300} y1={700} y2={700} stroke={C.teal} strokeWidth={2.5} opacity={0.75} />
          <line x1={960 + 300} x2={960 + 380 + subT * 40} y1={700} y2={700} stroke={C.teal} strokeWidth={2.5} opacity={0.75} />
          <text x={960} y={712} textAnchor="middle" fontFamily={FONT} fontSize={34} fontWeight={700} fill={C.tealSoft} letterSpacing={11}>
            QUEUE MANAGEMENT SYSTEM
          </text>
        </g>
      </g>

      {/* Phase B — small brand lock + dashboard */}
      <g opacity={headerT} transform={`translate(0 ${(1 - headerT) * -10})`}>
        <BrandMark p={p} x={686} y={30} s={0.78} />
        <text x={758} y={82} fontFamily={FONT} fontSize={38} fontWeight={900} fill={C.white} letterSpacing={6}>
          FLEXORA
        </text>
        <line x1={986} x2={986} y1={40} y2={86} stroke="#2B5C8A" strokeWidth={2.5} />
        <text x={1010} y={78} fontFamily={FONT} fontSize={24} fontWeight={600} fill={C.dim} letterSpacing={1.2}>
          Queue Management System
        </text>
      </g>

      <g opacity={clamp(dashT * 1.2)} transform={`translate(0 ${(1 - dashT) * 70})`}>
        <Panel p={p} x={dx} y={dy} w={dw} h={dh} r={30} />
        {/* window bar */}
        <line x1={dx} x2={dx + dw} y1={dy + 64} y2={dy + 64} stroke="#9BD8FF" strokeWidth={1.5} opacity={0.16} />
        {[0, 1, 2].map((i) => (
          <circle key={i} cx={dx + 38 + i * 24} cy={dy + 33} r={7} fill={["#FF7A7A", "#FFC857", "#4ADE80"][i]} opacity={0.85} />
        ))}
        <text x={dx + 118} y={dy + 40} fontFamily={FONT} fontSize={21} fontWeight={700} fill="#C6D6E8">
          Flexora · Branch Overview
        </text>
        <Pill x={dx + dw - 158} y={dy + 15} w={134} h={36} label="Illustrative" size={16} fill="rgba(157,180,204,0.1)" stroke="rgba(157,180,204,0.35)" color={C.dim} weight={600} />
        <Pill x={dx + dw - 408} y={dy + 14} w={236} h={38} label="1 Branch · 3 Workflows" size={17} fill="rgba(25,211,197,0.12)" stroke="rgba(25,211,197,0.45)" color={C.tealSoft} letterSpacing={0.4} />

        {/* sidebar */}
        <rect x={dx + 24} y={dy + 84} width={300} height={672} rx={22} fill="#0B2442" stroke="rgba(120,190,255,0.2)" strokeWidth={2} />
        <Label x={dx + 48} y={dy + 122} text="BRANCH" size={17} color={C.teal} weight={800} spacing={3.2} />
        <rect x={dx + 44} y={dy + 138} width={260} height={100} rx={18} fill="rgba(25,211,197,0.11)" stroke="rgba(25,211,197,0.45)" strokeWidth={2} />
        <IconBadge name="building" x={dx + 58} y={dy + 160} size={56} color={C.teal} fill="rgba(25,211,197,0.16)" stroke="rgba(25,211,197,0.4)" />
        <Label x={dx + 126} y={dy + 184} text="City Centre" size={26} color={C.white} weight={800} />
        <Label x={dx + 126} y={dy + 212} text="Branch 01 · Open" size={18} color={C.green} weight={600} />
        {["Workflows", "Queues", "Tickets", "Team", "Reports"].map((item, i) => {
          const y = dy + 268 + i * 52;
          const on = i === 0;
          return (
            <g key={item}>
              {on ? <rect x={dx + 42} y={y - 30} width={264} height={44} rx={14} fill="rgba(25,211,197,0.14)" stroke="rgba(25,211,197,0.4)" strokeWidth={1.8} /> : null}
              <circle cx={dx + 66} cy={y - 8} r={5} fill={on ? C.teal : "#3B6B99"} />
              <text x={dx + 86} y={y} fontFamily={FONT} fontSize={22} fontWeight={on ? 800 : 600} fill={on ? C.white : C.dim}>
                {item}
              </text>
            </g>
          );
        })}
        <rect x={dx + 44} y={dy + 618} width={260} height={112} rx={18} fill="#0A1E3A" stroke="rgba(120,190,255,0.2)" strokeWidth={1.8} />
        <circle cx={dx + 68} cy={dy + 650} r={6} fill={C.green} opacity={0.6 + 0.4 * Math.sin(frame / 10)} />
        <Label x={dx + 84} y={dy + 656} text="All systems live" size={20} color={C.white} weight={700} />
        <Label x={dx + 66} y={dy + 690} text="Queues syncing in real time" size={16} color={C.dim} weight={500} />
        <rect x={dx + 66} y={dy + 704} width={216} height={6} rx={3} fill="#1B4269" />
        <rect x={dx + 66} y={dy + 704} width={150 + 40 * Math.sin(frame / 22)} height={6} rx={3} fill={C.teal} opacity={0.85} />

        {/* stat cards */}
        {[
          { label: "TICKETS TODAY", value: "128", icon: "queue" as const },
          { label: "WAITING NOW", value: "14", icon: "user" as const },
          { label: "AVG. WAIT", value: "6m 20s", icon: "clock" as const },
        ].map((stat, i) => {
          const x = dx + 348 + i * 420;
          const t = clamp(ramp(frame, 126 + i * 8, 148 + i * 8));
          return (
            <g key={stat.label} opacity={t} transform={`translate(0 ${(1 - t) * 18})`}>
              <rect x={x} y={dy + 84} width={404} height={88} rx={18} fill="#0D2A4B" stroke="rgba(120,190,255,0.22)" strokeWidth={1.8} />
              <IconBadge name={stat.icon} x={x + 18} y={dy + 100} size={56} color={C.teal} fill="rgba(25,211,197,0.12)" stroke="rgba(25,211,197,0.35)" />
              <Label x={x + 92} y={dy + 118} text={stat.label} size={16} color={C.dim} weight={800} spacing={2.2} />
              <Label x={x + 92} y={dy + 154} text={stat.value} size={34} color={C.white} weight={800} />
            </g>
          );
        })}

        {/* section heading */}
        <Label x={dx + 348} y={dy + 222} text="Workflows" size={27} color={C.white} weight={800} />
        <Label x={dx + 560} y={dy + 222} text="Each workflow runs its own queues, tickets and QR codes." size={18} color={C.dim} weight={500} />
        <Pill x={dx + dw - 168} y={dy + 196} w={144} h={36} label="3 active" size={17} fill="rgba(74,222,128,0.1)" stroke="rgba(74,222,128,0.4)" color={C.green} dot={C.green} />

        {/* connectors from branch card to workflow cards */}
        {cards.map((wf, i) => {
          const cx = dx + 348 + i * 420 + 202;
          const d = `M${dx + 306} ${dy + 188} C ${dx + 330} ${dy + 250}, ${cx - 80} ${dy + 250}, ${cx} ${dy + 274}`;
          return (
            <g key={wf.name} opacity={clamp(ramp(frame, 140, 170))}>
              <path d={d} fill="none" stroke={wf.accent} strokeWidth={2.5} opacity={0.35} strokeDasharray="5 11" strokeDashoffset={-frame * 1.2} />
              <circle cx={cx} cy={dy + 274} r={5} fill={wf.accent} />
            </g>
          );
        })}

        {/* workflow cards */}
        {cards.map((wf, i) => {
          const x = dx + 348 + i * 420;
          const y = dy + 246;
          const w = 404;
          const h = 492;
          const t = easeOutCubic(clamp(ramp(frame, 136 + i * 14, 160 + i * 14)));
          return (
            <g key={wf.name} opacity={t} transform={`translate(0 ${(1 - t) * 26})`}>
              <rect x={x} y={y + 10} width={w} height={h} rx={22} fill="#020812" opacity={0.4} />
              <rect x={x} y={y} width={w} height={h} rx={22} fill="url(#s3-card)" stroke={wf.accent} strokeOpacity={0.5} strokeWidth={2.4} />
              <circle cx={x + 52} cy={y + 56} r={30} fill={wf.accent} opacity={0.16} />
              <Glyph name={wf.icon} x={x + 34} y={y + 38} size={36} color={wf.accent} />
              <Label x={x + 96} y={y + 52} text={wf.name} size={29} color={C.white} weight={800} />
              <Label x={x + 96} y={y + 78} text="Own workflow · own queues" size={16} color={C.dim} weight={500} />
              <Pill x={x + w - 88} y={y + 26} w={68} h={30} label="Live" size={15} fill="rgba(74,222,128,0.12)" stroke="rgba(74,222,128,0.45)" color={C.green} dot={C.green} />
              <Divider x1={x + 22} x2={x + w - 22} y={y + 104} />
              {wf.queues.map((q, qi) => (
                <g key={q.name}>
                  <rect x={x + 22} y={y + 120 + qi * 64} width={w - 44} height={54} rx={13} fill="rgba(6,18,34,0.6)" stroke="rgba(120,190,255,0.18)" strokeWidth={1.6} />
                  <circle cx={x + 44} cy={y + 147 + qi * 64} r={5} fill={wf.accent} />
                  <text x={x + 60} y={y + 155 + qi * 64} fontFamily={FONT} fontSize={21} fontWeight={700} fill={C.white}>
                    {q.name}
                  </text>
                  <text x={x + w - 38} y={y + 154 + qi * 64} textAnchor="end" fontFamily={FONT} fontSize={20} fontWeight={800} fill={wf.accent} letterSpacing={0.6}>
                    {`Now serving ${q.now}`}
                  </text>
                </g>
              ))}
              <QR x={x + 24} y={y + 264} size={112} seed={wf.qrSeeds[0]} />
              <Label x={x + 156} y={y + 304} text="Scan to join" size={22} color={C.white} weight={800} />
              <Label x={x + 156} y={y + 332} text="Queue QR · Counter 1" size={16} color={C.dim} weight={500} />
              <Label x={x + 156} y={y + 372} text={`${wf.queues[0].waiting.length + wf.queues[1].waiting.length} waiting`} size={25} color={wf.accent} weight={800} />
              <Label x={x + 156} y={y + 398} text="Independent queue" size={16} color={C.dim} weight={500} />
              <rect x={x + 24} y={y + 420} width={w - 48} height={8} rx={4} fill="#183E66" />
              <rect x={x + 24} y={y + 420} width={(w - 48) * (0.42 + 0.08 * i)} height={8} rx={4} fill={wf.accent} />
              <Label x={x + 24} y={y + 452} text="Queue load" size={15} color={C.faint} weight={700} spacing={1.6} />
              <Label x={x + w - 24} y={y + 452} text="updates live" size={15} color={C.faint} weight={600} anchor="end" />
            </g>
          );
        })}
        <defs>
          <linearGradient id="s3-card" x1="0" y1="0" x2="0.3" y2="1">
            <stop offset="0" stopColor="#143A66" />
            <stop offset="1" stopColor="#0B2340" />
          </linearGradient>
        </defs>
      </g>
    </g>
  );
};
