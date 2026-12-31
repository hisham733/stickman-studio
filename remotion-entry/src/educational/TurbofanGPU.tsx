import { useRef } from "react";
import { Captions } from "./Captions";
import { path, type Point } from "./contact";
import {
  AIRCRAFT_ENGINE_MOUNT,
  COMBUSTOR_TEMP_C,
  MODULE_ANCHORS,
  MODULES,
  type ModuleId,
  type TurbofanState,
  clamp,
  projectEnginePoint,
  projectMountedEnginePoint,
  smooth,
} from "./turbofanMechanics";
import { GpuScene } from "../studio/webgl/GpuScene";
import type { GLRenderer } from "../studio/webgl/engine";
import { TurbofanScene } from "./webgl/turbofanScene";

const FONT = "'Fredoka', 'Arial Rounded MT Bold', 'Nunito', 'DejaVu Sans', sans-serif";

function TopChip({ text, y = 100, opacity = 1 }: { text: string; y?: number; opacity?: number }) {
  const fontSize = 25;
  const w = Math.max(270, text.length * fontSize * 0.62 + 86);
  return (
    <g data-part="top-chip" opacity={opacity} transform={`translate(540 ${y})`}>
      <rect x={-w / 2} y={-27} width={w} height={54} rx={27}
        fill="#07182B" fillOpacity=".92" stroke="#3B79AA" strokeWidth="2"/>
      <circle cx={-w / 2 + 31} cy="0" r="7" fill="#65CFFF"/>
      <text x={-w / 2 + 50} y="8.5" fill="#EAF6FF" fontFamily={FONT}
        fontWeight="700" fontSize={fontSize} letterSpacing="1.4">{text}</text>
    </g>
  );
}

function ModuleStrip({ state }: { state: TurbofanState }) {
  const x0 = 62;
  const gap = 8;
  const total = 956;
  const seg = (total - gap * (MODULES.length - 1)) / MODULES.length;
  const y = 168;
  return (
    <g data-part="module-strip" opacity={state.bandOpacity}>
      <rect x={x0 - 8} y={y - 8} width={total + 16} height={60} rx="20"
        fill="#04111F" fillOpacity=".72" stroke="#214B70" strokeWidth="1.6"/>
      {MODULES.map((m, i) => {
        const sx = x0 + i * (seg + gap);
        const w = state.activeModules[i] ?? 0;
        const on = w > 0.5;
        const color = m.color;
        return (
          <g key={m.id} data-part="module-segment" data-module={m.id} data-active={on ? "true" : "false"}>
            <rect x={sx} y={y} width={seg} height={44} rx="13"
              fill={on ? color : "#0A2036"}
              fillOpacity={on ? 0.92 : 0.8}
              stroke={on ? "#FFFFFF" : "#2C567C"}
              strokeWidth={on ? 2.2 : 1.2}/>
            {!on && w > 0.02 && (
              <rect x={sx} y={y} width={seg} height={44} rx="13"
                fill={color} fillOpacity={0.18 + 0.35 * w}/>
            )}
            <text x={sx + seg / 2} y={y + 28} textAnchor="middle"
              fill={on ? "#061321" : "#B6D5EC"} fontFamily={FONT}
              fontWeight="900" fontSize={m.label.length > 9 ? 14.5 : 16} letterSpacing=".5">
              {m.label}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function SubPill({ text, opacity = 1 }: { text: string; opacity?: number }) {
  const fontSize = text.length > 44 ? 15.5 : text.length > 34 ? 17 : 18.5;
  const w = Math.min(1004, Math.max(300, text.length * fontSize * 0.62 + 72));
  return (
    <g data-part="sub-pill" opacity={opacity} transform="translate(540 244)">
      <rect x={-w / 2} y={-18} width={w} height="36" rx="18" fill="#06172A" fillOpacity=".84"
        stroke="#2A557C" strokeWidth="1.4"/>
      <text x="0" y="6.5" textAnchor="middle" fill="#BFE1F8" fontFamily={FONT}
        fontWeight="700" fontSize={fontSize} letterSpacing="1.1">{text}</text>
    </g>
  );
}

function Callout({ anchor, x, y, text, color = "#7FD2FF", opacity = 1, dataLabel }: {
  anchor: Point; x: number; y: number; text: string; color?: string; opacity?: number; dataLabel?: string;
}) {
  if (opacity <= 0.01) return null;
  const fontSize = 21;
  const w = Math.min(430, Math.max(128, text.length * fontSize * 0.63 + 46));
  const cx = Math.min(1030 - w / 2, Math.max(50 + w / 2, x));
  const cy = Math.min(1460, Math.max(330, y));
  const ax = Math.min(1050, Math.max(30, anchor.x));
  const ay = Math.min(1500, Math.max(120, anchor.y));
  const line = path([{ x: cx, y: cy + 18 }, { x: ax, y: ay }]);
  return (
    <g opacity={opacity} data-part="callout" data-label={dataLabel ?? text}>
      <path d={line} stroke={color} strokeWidth="2.4" strokeDasharray="6 5" opacity=".86" fill="none"/>
      <circle cx={ax} cy={ay} r="5.4" fill={color} stroke="#04101C" strokeWidth="2.2"/>
      <g transform={`translate(${cx} ${cy})`}>
        <rect x={-w / 2} y="-20" width={w} height="40" rx="20"
          fill="#06172A" fillOpacity=".92" stroke={color} strokeWidth="1.9"/>
        <circle cx={-w / 2 + 18} cy="0" r="4.6" fill={color}/>
        <text x="5" y="7.4" textAnchor="middle" fill="#ECF8FF" fontFamily={FONT}
          fontWeight="700" fontSize={fontSize} letterSpacing=".6">{text}</text>
      </g>
    </g>
  );
}

function ShaftPanel({ state, opacity }: { state: TurbofanState; opacity: number }) {
  if (opacity <= 0.01) return null;
  const row = (y: number, spool: string, left: string, right: string, color: string, note: string) => {
    const lw = left.length > 7 ? 156 : 120;
    const lx1 = 196 + lw;
    const arrowX = lx1 + 16;
    return (
      <g transform={`translate(0 ${y})`}>
        <line x1={lx1 - 6} y1="0" x2="908" y2="0" stroke={color} strokeWidth="9" strokeLinecap="round" opacity="0.32"/>
        <line x1={lx1 + 8} y1="0" x2="908" y2="0" stroke={color} strokeWidth="3.2" strokeLinecap="round"/>
        <polygon points={`${arrowX},0 ${arrowX + 24},-11 ${arrowX + 24},11`} fill={color}/>
        <text x="618" y="-14" textAnchor="middle" fill={color} fontFamily={FONT} fontWeight="700"
          fontSize="16" letterSpacing="1.0">{note}</text>
        <rect x="92" y="-19" width="68" height="38" rx="19" fill={color} fillOpacity="0.92" stroke="#FFFFFF" strokeWidth="1.6"/>
        <text x="126" y="7" textAnchor="middle" fill="#061321" fontFamily={FONT} fontWeight="900" fontSize="19">{spool}</text>
        <rect x="196" y="-23" width={lw} height="46" rx="13" fill="#0B2338" stroke={color} strokeWidth="1.8"/>
        <text x={196 + lw / 2} y="7" textAnchor="middle" fill="#E6F5FF"
          fontFamily={FONT} fontWeight="700" fontSize="18">{left}</text>
        <rect x="770" y="-23" width="134" height="46" rx="13" fill="#0B2338" stroke={color} strokeWidth="1.8"/>
        <text x="837" y="7" textAnchor="middle" fill="#E6F5FF" fontFamily={FONT} fontWeight="700" fontSize="18">{right}</text>
      </g>
    );
  };
  return (
    <g data-part="shaft-panel" opacity={opacity}>
      <rect x="64" y="1262" width="952" height="214" rx="26" fill="#06172A" fillOpacity="0.9"
        stroke="#2A557C" strokeWidth="2"/>
      {row(1324, "N2", "HPC", "HPT", "#7FD2FF", "N2 SHAFT · HPT DRIVES HPC")}
      {row(1418, "N1", "FAN · LPC", "LPT", "#FFD37A", "N1 SHAFT · LPT DRIVES FAN + LPC")}
    </g>
  );
}

function moduleAnchor(state: TurbofanState, id: ModuleId): Point {
  return projectEnginePoint(state, MODULE_ANCHORS[id], id);
}

export function TurbofanOverlay({ state, caption }: { state: TurbofanState; caption?: string }) {
  const op = state.calloutOpacity;
  const cap = state.calloutOpacity;
  const phase = state.phase;
  const f = state.frame;
  const push = smooth(clamp((f - 122) / 86));

  // Bloom-like SVG glows over the WebGL render.
  const combCenter = projectEnginePoint(state, { x: 96, y: 0, z: 0 }, "combustor");
  const combEdge = projectEnginePoint(state, { x: 96, y: 100, z: 0 }, "combustor");
  const combR = Math.hypot(combEdge.x - combCenter.x, combEdge.y - combCenter.y) * 1.85;
  const combGlow =
    phase === "combustor" ? 0.55 * state.flame
      : phase === "full" ? 0.28 * state.flame
        : phase === "turbine" ? 0.18 * state.flame
          : phase === "exhaust" ? 0.14 * state.flame
            : 0;
  const nozCenter = projectEnginePoint(state, { x: 560, y: 0, z: 0 }, "nozzle");
  const nozEdge = projectEnginePoint(state, { x: 560, y: 100, z: 0 }, "nozzle");
  const nozR = Math.hypot(nozEdge.x - nozCenter.x, nozEdge.y - nozCenter.y) * 2.0;
  const nozGlow =
    phase === "exhaust" ? 0.26 * state.flow * state.plume
      : phase === "full" ? 0.18 * state.flow * state.plume
        : 0;

  const explodedItems: { id: ModuleId; text: string; x: number; color: string; th: number }[] = [
    { id: "fan", text: "FAN · N1", x: 236, color: "#63C8FF", th: 0.05 },
    { id: "compressor", text: "COMPRESSOR", x: 856, color: "#8CE3C8", th: 0.25 },
    { id: "combustor", text: "COMBUSTOR", x: 236, color: "#FFAD4D", th: 0.45 },
    { id: "turbine", text: "TURBINE", x: 856, color: "#FFD37A", th: 0.63 },
    { id: "nozzle", text: "NOZZLE · THRUST", x: 250, color: "#FFE9B0", th: 0.80 },
  ];

  return (
    <svg width="100%" height="100%" viewBox="0 0 1080 1920"
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <defs>
        <radialGradient id="combGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFE7A6" stopOpacity="0.95"/>
          <stop offset="38%" stopColor="#FF9A3C" stopOpacity="0.55"/>
          <stop offset="72%" stopColor="#FF6A1A" stopOpacity="0.18"/>
          <stop offset="100%" stopColor="#FF6A1A" stopOpacity="0"/>
        </radialGradient>
        <radialGradient id="nozGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFF2CC" stopOpacity="0.85"/>
          <stop offset="40%" stopColor="#FFB45A" stopOpacity="0.45"/>
          <stop offset="100%" stopColor="#FF7A28" stopOpacity="0"/>
        </radialGradient>
        <radialGradient id="captionHalo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#04101C" stopOpacity="0.72"/>
          <stop offset="55%" stopColor="#04101C" stopOpacity="0.52"/>
          <stop offset="100%" stopColor="#04101C" stopOpacity="0"/>
        </radialGradient>
      </defs>

      {combGlow > 0.01 && state.explode < 0.25 && (
        <circle data-part="combustor-glow" cx={combCenter.x} cy={combCenter.y} r={Math.max(10, combR)}
          fill="url(#combGlow)" opacity={combGlow}/>
      )}
      {nozGlow > 0.01 && (
        <circle data-part="nozzle-glow" cx={nozCenter.x} cy={nozCenter.y} r={Math.max(10, nozR)}
          fill="url(#nozGlow)" opacity={nozGlow}/>
      )}

      <TopChip text={state.tag} opacity={state.tagOpacity}/>
      <ModuleStrip state={state}/>
      <SubPill text={state.subtitle} opacity={state.bandOpacity}/>

      {phase === "runway" && (
        <>
          <Callout
            anchor={projectMountedEnginePoint(state, { x: -420, y: -40, z: 0 }, AIRCRAFT_ENGINE_MOUNT)}
            x={820} y={640} text="TURBOFAN ENGINE" color="#7FD2FF"
            opacity={cap * (1 - push)} dataLabel="runway-engine"/>
          <Callout
            anchor={projectMountedEnginePoint(state, { x: -360, y: -120, z: 40 }, AIRCRAFT_ENGINE_MOUNT)}
            x={820} y={1060} text="FAN SPINS · AIR IN" color="#63C8FF"
            opacity={cap * push} dataLabel="runway-fan"/>
        </>
      )}

      {phase === "exploded" && explodedItems.map((item) => {
        const anchor = moduleAnchor(state, item.id);
        const itemOp = smooth(clamp((state.explode - item.th) / 0.10)) * op;
        return (
          <Callout key={item.id} anchor={anchor} x={item.x} y={anchor.y}
            text={item.text} color={item.color} opacity={itemOp}
            dataLabel={`exploded-${item.id}`}/>
        );
      })}

      {phase === "fan" && (
        <>
          <Callout
            anchor={projectEnginePoint(state, { x: -352, y: -150, z: 55 }, "fan")}
            x={810} y={480} text="FAN · 18 BLADES" color="#63C8FF" opacity={op} dataLabel="fan-blades"/>
          <Callout
            anchor={projectEnginePoint(state, { x: -560, y: -40, z: 30 }, "fan")}
            x={250} y={640} text="AIR IN →" color="#7FD2FF" opacity={op} dataLabel="fan-air-in"/>
          <Callout
            anchor={projectEnginePoint(state, { x: -352, y: 34, z: 34 }, "fan")}
            x={810} y={1240} text="N1 SPOOL" color="#FFD37A" opacity={op} dataLabel="fan-n1"/>
        </>
      )}

      {phase === "bypass" && (
        <>
          <Callout
            anchor={projectEnginePoint(state, { x: -50, y: -120, z: 84 })}
            x={300} y={540} text="BYPASS AIR · ~90%" color="#63C8FF" opacity={op} dataLabel="bypass-air"/>
          <Callout
            anchor={projectEnginePoint(state, { x: -60, y: -66, z: 46 })}
            x={820} y={1080} text="CORE AIR · ~10%" color="#FFD27A" opacity={op} dataLabel="core-air"/>
        </>
      )}

      {phase === "compressor" && (
        <>
          <Callout
            anchor={projectEnginePoint(state, { x: -88, y: -88, z: 24 }, "compressor")}
            x={840} y={480} text="ROTOR · SPINS" color="#8CE3C8" opacity={op} dataLabel="compressor-rotor"/>
          <Callout
            anchor={projectEnginePoint(state, { x: -106, y: -86, z: 22 }, "compressor")}
            x={260} y={560} text="STATOR · FIXED" color="#7FD2FF" opacity={op} dataLabel="compressor-stator"/>
          <Callout
            anchor={projectEnginePoint(state, { x: -140, y: 42, z: 42 }, "compressor")}
            x={280} y={1230} text="N2 SPOOL DRIVES HPC" color="#FFD37A" opacity={op} dataLabel="compressor-n2"/>
        </>
      )}

      {phase === "combustor" && (
        <>
          <Callout
            anchor={projectEnginePoint(state, { x: 22, y: -60, z: 78 }, "combustor")}
            x={270} y={560} text="FUEL INJECTORS" color="#FFE08A" opacity={op} dataLabel="combustor-injectors"/>
          <Callout
            anchor={projectEnginePoint(state, { x: 106, y: -46, z: 70 }, "combustor")}
            x={790} y={470} text="CONTINUOUS FLAME" color="#FFAD4D" opacity={op} dataLabel="combustor-flame"/>
          <Callout
            anchor={projectEnginePoint(state, { x: 120, y: 24, z: 76 }, "combustor")}
            x={800} y={1180} text={`≈ ${COMBUSTOR_TEMP_C.toLocaleString("en-US")} °C · ENERGY ↑`}
            color="#FFD27A" opacity={op} dataLabel="combustor-temperature"/>
        </>
      )}

      {phase === "turbine" && (
        <>
          <Callout
            anchor={projectEnginePoint(state, { x: 200, y: -100, z: 24 }, "turbine")}
            x={840} y={470} text="HPT → N2 SHAFT" color="#FFD37A" opacity={op} dataLabel="turbine-hpt"/>
          <Callout
            anchor={projectEnginePoint(state, { x: 340, y: -112, z: 28 }, "turbine")}
            x={820} y={760} text="LPT → N1 SHAFT" color="#FFB46A" opacity={op} dataLabel="turbine-lpt"/>
          <Callout
            anchor={projectEnginePoint(state, { x: 105, y: 0, z: 18 })}
            x={290} y={560} text="N2 SHAFT · HPC + HPT" color="#7FD2FF" opacity={op} dataLabel="turbine-n2-shaft"/>
          <Callout
            anchor={projectEnginePoint(state, { x: 230, y: 0, z: 16 })}
            x={300} y={1200} text="N1 SHAFT · FAN + LPT" color="#FFD37A" opacity={op} dataLabel="turbine-n1-shaft"/>
        </>
      )}

      {phase === "exhaust" && (
        <>
          <Callout
            anchor={projectEnginePoint(state, { x: 470, y: -126, z: 70 }, "nozzle")}
            x={310} y={520} text="BYPASS STREAM →" color="#63C8FF" opacity={op} dataLabel="exhaust-bypass"/>
          <Callout
            anchor={projectEnginePoint(state, { x: 640, y: 26, z: 10 }, "nozzle")}
            x={810} y={820} text="CORE JET →" color="#FFD27A" opacity={op} dataLabel="exhaust-core"/>
          <Callout
            anchor={projectEnginePoint(state, { x: 150, y: 62, z: 40 })}
            x={300} y={1180} text="FORWARD THRUST ←" color="#FFB65C" opacity={op} dataLabel="exhaust-thrust"/>
        </>
      )}

      {phase === "full" && (
        <>
          <Callout
            anchor={projectEnginePoint(state, { x: -352, y: -120, z: 55 }, "fan")}
            x={800} y={470} text="FAN · LPT · N1" color="#63C8FF" opacity={op} dataLabel="full-n1"/>
          <Callout
            anchor={projectEnginePoint(state, { x: -60, y: -82, z: 48 }, "compressor")}
            x={280} y={540} text="HPC · HPT · N2" color="#FFD37A" opacity={op} dataLabel="full-n2"/>
          <Callout
            anchor={projectEnginePoint(state, { x: 360, y: -108, z: 70 }, "turbine")}
            x={800} y={1210} text="BYPASS + CORE" color="#8CE3C8" opacity={op} dataLabel="full-flow"/>
        </>
      )}

      {phase === "reassemble" && (
        <Callout
          anchor={projectEnginePoint(state, { x: 40, y: -70, z: 55 })}
          x={790} y={520} text="ALL MODULES CONNECTED" color="#8CE3C8"
          opacity={smooth(clamp((f - 96) / 18)) * op} dataLabel="reassembled"/>
      )}

      {phase === "turbine" && (
        <ShaftPanel state={state} opacity={op * smooth(clamp((f - 34) / 24))}/>
      )}

      {phase === "climb" && (
        <ellipse data-part="caption-halo" cx="540" cy={state.captionY - 8} rx="600" ry="140"
          fill="url(#captionHalo)" opacity="0.95"/>
      )}

      {caption && <Captions text={caption} frame={state.frame} y={state.captionY}/>}
    </svg>
  );
}

export function TurbofanGpuStage({
  state,
  caption,
  frame,
  showOverlay,
  onRenderer,
}: {
  state: TurbofanState;
  caption?: string;
  frame: number;
  showOverlay: boolean;
  onRenderer?: (info: { backend: Record<string, string>; contextInitMs: number; shaderCompileMs: number }) => void;
}) {
  const latest = useRef({ state, frame });
  latest.current = { state, frame };
  const sceneRef = useRef<{ scene: TurbofanScene; renderer: GLRenderer } | null>(null);
  const createScene = (renderer: GLRenderer) => {
    if (!sceneRef.current) {
      sceneRef.current = { scene: new TurbofanScene(renderer), renderer };
    }
    const scene = sceneRef.current.scene;
    return {
      render: (renderFrame: number) => {
        const current = latest.current;
        scene.render(current.state);
        void renderFrame;
      },
      dispose: () => {
        try {
          scene.dispose();
        } finally {
          sceneRef.current = null;
        }
      },
    };
  };
  return (
    <GpuScene
      width={1080}
      height={1920}
      frame={frame}
      background="#06101D"
      createScene={createScene}
      onRenderer={onRenderer}
      overlay={showOverlay ? <TurbofanOverlay state={state} caption={caption}/> : null}
    />
  );
}
