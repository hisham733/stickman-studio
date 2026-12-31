import { useRef } from "react";
import { Captions } from "./Captions";
import { path, type Point } from "./contact";
import {
  CAMSHAFT,
  CRANK,
  DIFF,
  EXHAUST_VALVE_X,
  INTAKE_VALVE_X,
  SPARK_TIP_Y,
  SPARK_X,
  TIMING_X,
  TRANS_DRIVEN,
  VALVE_SEAT_Y,
  WHEEL_R,
  type EngineState,
  projectPointLocal,
  smooth,
} from "./engineMechanics";
import { GpuScene } from "../studio/webgl/GpuScene";
import type { GLRenderer } from "../studio/webgl/engine";
import { EngineScene } from "./webgl/engineScene";

const FONT = "'Fredoka', 'Arial Rounded MT Bold', 'Nunito', 'DejaVu Sans', sans-serif";
const STROKES = [
  { name: "INTAKE", color: "#59C8FF" },
  { name: "COMPRESSION", color: "#7FE5CD" },
  { name: "POWER", color: "#FFB34D" },
  { name: "EXHAUST", color: "#FF8A68" },
] as const;

function TopChip({ text, y = 104, opacity = 1 }: { text: string; y?: number; opacity?: number }) {
  const fontSize = 25;
  const w = Math.max(250, text.length * fontSize * 0.62 + 82);
  return (
    <g data-part="top-chip" opacity={opacity} transform={`translate(540 ${y})`}>
      <rect x={-w / 2} y={-27} width={w} height={54} rx={27}
        fill="#07182B" fillOpacity=".92" stroke="#3B79AA" strokeWidth="2"/>
      <circle cx={-w / 2 + 31} cy="0" r="7" fill="#65CFFF"/>
      <text x={-w / 2 + 50} y="8.5" fill="#EAF6FF" fontFamily={FONT}
        fontWeight="700" fontSize={fontSize} letterSpacing="1.5">{text}</text>
    </g>
  );
}

function CycleStrip({ state }: { state: EngineState }) {
  const width = 760;
  const x0 = 160;
  const seg = width / 4;
  const y = 182;
  const active = state.strokeIndex;
  return (
    <g data-part="cycle-strip" data-active={state.stroke} opacity={state.bandOpacity}>
      <rect x={x0 - 5} y={y - 5} width={width + 10} height={58} rx="18"
        fill="#04111F" fillOpacity=".72" stroke="#214B70" strokeWidth="1.6"/>
      {STROKES.map((item, i) => {
        const sx = x0 + i * seg;
        const isActive = i === active;
        const progress = isActive ? state.strokeProgress : 0;
        return (
          <g key={item.name} data-part="cycle-segment" data-stroke={item.name.toLowerCase()}
            data-active={isActive ? "true" : "false"}>
            <rect x={sx + 3} y={y} width={seg - 6} height={46} rx="13"
              fill={isActive ? item.color : "#0A2036"}
              fillOpacity={isActive ? 0.94 : 0.84}
              stroke={isActive ? "#FFFFFF" : "#2C567C"}
              strokeWidth={isActive ? 2.2 : 1.2}/>
            <text x={sx + seg / 2} y={y + 29.5} textAnchor="middle"
              fill={isActive ? "#061321" : "#A8C9E3"} fontFamily={FONT}
              fontWeight="900" fontSize={isActive ? 19 : 17.5} letterSpacing=".8">
              {item.name}
            </text>
            {isActive && (
              <rect x={sx + 8} y={y + 42} width={(seg - 16) * progress} height={4} rx="2"
                fill="#FFFFFF" opacity=".92"/>
            )}
          </g>
        );
      })}
    </g>
  );
}

function Callout({ x, y, text, color = "#7FD2FF", opacity = 1, anchor, dataLabel }: {
  x: number; y: number; text: string; color?: string; opacity?: number; anchor?: Point; dataLabel?: string;
}) {
  const fontSize = 21;
  const w = Math.max(112, text.length * fontSize * 0.64 + 44);
  const cx = Math.min(1024 - w / 2 - 8, Math.max(56 + w / 2, x));
  const line = anchor
    ? path([{ x: cx, y: y + 17 }, { x: anchor.x, y: anchor.y }])
    : "";
  return (
    <g opacity={opacity} data-part="callout" data-label={dataLabel ?? text}>
      {anchor && (
        <>
          <path d={line} stroke={color} strokeWidth="2.4" strokeDasharray="6 5" opacity=".86" fill="none"/>
          <circle cx={anchor.x} cy={anchor.y} r="5.2" fill={color} stroke="#04101C" strokeWidth="2.2"/>
        </>
      )}
      <g transform={`translate(${cx} ${y})`}>
        <rect x={-w / 2} y="-19" width={w} height="38" rx="19"
          fill="#06172A" fillOpacity=".92" stroke={color} strokeWidth="1.9"/>
        <circle cx={-w / 2 + 17} cy="0" r="4.5" fill={color}/>
        <text x="5" y="7.2" textAnchor="middle" fill="#ECF8FF" fontFamily={FONT}
          fontWeight="700" fontSize={fontSize} letterSpacing=".8">{text}</text>
      </g>
    </g>
  );
}

function worldPoint(state: EngineState, x: number, y: number, z = 0): Point {
  return projectPointLocal(state.camera, x, y, z);
}

export function EngineOverlay({ state, caption }: { state: EngineState; caption?: string }) {
  const cam = state.calloutOpacity;
  const transfer = state.transferCallout;
  const rodMid = {
    x: (state.crankPin.x + state.pistonPin.x) / 2,
    y: (state.crankPin.y + state.pistonPin.y) / 2,
  };
  const showSub = state.phase === "cycle" || state.phase === "transfer" || state.phase === "finale";
  const subOpacity = showSub ? smooth(state.frame / 14) * (state.phase === "transfer" ? smooth((state.frame - 24) / 20) : 1) : 0;

  const cutawayItems = [
    { key: "camshaft", text: "CAMSHAFT", x: 212, y: 392, anchor: worldPoint(state, -42, CAMSHAFT.y - 2, 14), color: "#FFD070" },
    { key: "spark-plug", text: "SPARK PLUG", x: 882, y: 486, anchor: worldPoint(state, SPARK_X + 10, -254, 18), color: "#9FE0FF" },
    { key: "valves", text: "VALVES", x: 206, y: 642, anchor: worldPoint(state, INTAKE_VALVE_X, VALVE_SEAT_Y - 10, 14), color: "#7FD2FF" },
    { key: "timing-chain", text: "TIMING CHAIN 2:1", x: 886, y: 760, anchor: worldPoint(state, TIMING_X + 52, -180, 6), color: "#FFD070" },
    { key: "piston", text: "PISTON", x: 204, y: 876, anchor: worldPoint(state, -PISTON_HALF_ANCHOR, state.pistonPin.y - 20, 12), color: "#B9E4FF" },
    { key: "connecting-rod", text: "CONNECTING ROD", x: 862, y: 1040, anchor: worldPoint(state, rodMid.x, rodMid.y, 16), color: "#D9ECFF" },
    { key: "crankshaft", text: "CRANKSHAFT", x: 222, y: 1292, anchor: worldPoint(state, 0, CRANK.y + 26, 4), color: "#FFD070" },
  ];

  return (
    <svg width="100%" height="100%" viewBox="0 0 1080 1920"
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <TopChip text={state.tag} opacity={state.tagOpacity}/>
      <CycleStrip state={state}/>
      {showSub && (
        <g data-part="timing-caption" opacity={subOpacity}>
          <rect x="310" y="244" width="460" height="34" rx="17" fill="#06172A" fillOpacity=".8"
            stroke="#2A557C" strokeWidth="1.4"/>
          <text x="540" y="267" textAnchor="middle" fill="#BFE1F8" fontFamily={FONT}
            fontWeight="700" fontSize="18.5" letterSpacing="1.4">2 CRANK TURNS · 1 CAM TURN</text>
        </g>
      )}

      {state.phase === "cutaway" && cutawayItems.map((item, i) => (
        <Callout key={item.key} x={item.x} y={item.y} text={item.text} color={item.color}
          anchor={item.anchor}
          opacity={smooth((state.t - (0.06 + i * 0.052)) / 0.08) * smooth((state.duration - 1 - state.frame) / 8)}
          dataLabel={item.key}/>
      ))}

      {state.phase === "intake" && (
        <>
          <Callout x={214} y={470} text="AIR + FUEL" color="#7FD2FF"
            anchor={worldPoint(state, -150, -246, -20)} opacity={cam}/>
          <Callout x={208} y={682} text="INTAKE OPEN" color="#59C8FF"
            anchor={worldPoint(state, INTAKE_VALVE_X, VALVE_SEAT_Y + state.intakeLift, 14)} opacity={cam}/>
          <Callout x={866} y={584} text="EXHAUST CLOSED" color="#7897B2"
            anchor={worldPoint(state, EXHAUST_VALVE_X, VALVE_SEAT_Y, 14)} opacity={cam}/>
        </>
      )}

      {state.phase === "compression" && (
        <>
          <Callout x={214} y={490} text="INTAKE CLOSED" color="#7897B2"
            anchor={worldPoint(state, INTAKE_VALVE_X, VALVE_SEAT_Y, 14)} opacity={cam}/>
          <Callout x={868} y={500} text="EXHAUST CLOSED" color="#7897B2"
            anchor={worldPoint(state, EXHAUST_VALVE_X, VALVE_SEAT_Y, 14)} opacity={cam}/>
          <Callout x={540} y={1380} text="MIXTURE UNDER PRESSURE" color="#7FE5CD" opacity={cam * 0.96}/>
        </>
      )}

      {state.phase === "spark" && (
        <>
          <Callout x={208} y={560} text="VALVES CLOSED" color="#7897B2"
            anchor={worldPoint(state, INTAKE_VALVE_X, VALVE_SEAT_Y, 14)} opacity={cam}/>
          <Callout x={846} y={620} text="SPARK AT TDC" color="#FFE08A"
            anchor={worldPoint(state, SPARK_X, SPARK_TIP_Y, 24)} opacity={cam}/>
        </>
      )}

      {state.phase === "power" && (
        <>
          <Callout x={214} y={522} text="EXPANDING GASES" color="#FFB34D"
            anchor={worldPoint(state, -26, -166, 22)} opacity={cam}/>
          <Callout x={858} y={570} text="VALVES CLOSED" color="#7897B2"
            anchor={worldPoint(state, EXHAUST_VALVE_X, VALVE_SEAT_Y, 14)} opacity={cam}/>
          <Callout x={866} y={1050} text="PISTON DRIVEN DOWN" color="#FFD489"
            anchor={worldPoint(state, 46, state.pistonPin.y - 16, 12)} opacity={cam}/>
        </>
      )}

      {state.phase === "exhaust" && (
        <>
          <Callout x={216} y={466} text="INTAKE CLOSED" color="#7897B2"
            anchor={worldPoint(state, INTAKE_VALVE_X, VALVE_SEAT_Y, 14)} opacity={cam}/>
          <Callout x={832} y={520} text="EXHAUST OPEN" color="#FF8A68"
            anchor={worldPoint(state, EXHAUST_VALVE_X, VALVE_SEAT_Y + state.exhaustLift, 14)} opacity={cam}/>
          <Callout x={862} y={770} text="HOT GASES OUT" color="#FFB37F"
            anchor={worldPoint(state, 178, -258, -18)} opacity={cam}/>
        </>
      )}

      {state.phase === "cycle" && (
        <>
          <Callout x={886} y={472} text="CAM 1 TURN" color="#FFD070"
            anchor={worldPoint(state, TIMING_X, CAMSHAFT.y, 10)} opacity={cam}/>
          <Callout x={880} y={1210} text="CRANK 2 TURNS" color="#7FD2FF"
            anchor={worldPoint(state, TIMING_X, CRANK.y, 10)} opacity={cam}/>
        </>
      )}

      {state.phase === "transfer" && (
        <>
          <Callout x={218} y={768} text="FLYWHEEL" color="#D9ECFF"
            anchor={worldPoint(state, CRANK.x, CRANK.y, 4)} opacity={transfer}/>
          <Callout x={864} y={742} text="GEARBOX 2:1" color="#FFD070"
            anchor={worldPoint(state, TRANS_DRIVEN.x - 22, TRANS_DRIVEN.y - 46, 30)} opacity={transfer}/>
          <Callout x={214} y={1072} text="DRIVESHAFT" color="#B9E4FF"
            anchor={worldPoint(state, 62, 498, 32)} opacity={transfer}/>
          <Callout x={220} y={1300} text="DIFFERENTIAL 3:1" color="#FFD070"
            anchor={worldPoint(state, DIFF.x - 22, DIFF.y - 18, 30)} opacity={transfer}/>
          <Callout x={866} y={1248} text="WHEELS 6:1 TOTAL" color="#7FE5CD"
            anchor={worldPoint(state, WHEEL_R.x + 12, WHEEL_R.y - 42, 30)} opacity={transfer}/>
        </>
      )}

      {state.phase === "finale" && (
        <>
          <Callout x={866} y={760} text="GEARBOX 2:1" color="#FFD070"
            anchor={worldPoint(state, TRANS_DRIVEN.x - 10, TRANS_DRIVEN.y - 42, 30)} opacity={transfer}/>
          <Callout x={866} y={1248} text="WHEELS 6:1 TOTAL" color="#7FE5CD"
            anchor={worldPoint(state, WHEEL_R.x + 12, WHEEL_R.y - 42, 30)} opacity={transfer}/>
          <Callout x={214} y={1300} text="DIFFERENTIAL 3:1" color="#FFD070"
            anchor={worldPoint(state, DIFF.x - 22, DIFF.y - 18, 30)} opacity={transfer}/>
        </>
      )}

      {caption && <Captions text={caption} frame={state.frame} y={state.captionY}/>}
    </svg>
  );
}

const PISTON_HALF_ANCHOR = 52;

export function EngineGpuStage({
  state,
  caption,
  frame,
  showOverlay,
  onRenderer,
}: {
  state: EngineState;
  caption?: string;
  frame: number;
  showOverlay: boolean;
  onRenderer?: (info: { backend: Record<string, string>; contextInitMs: number; shaderCompileMs: number }) => void;
}) {
  const latest = useRef({ state, frame });
  latest.current = { state, frame };
  const sceneRef = useRef<{ scene: EngineScene; renderer: GLRenderer } | null>(null);
  const createScene = (renderer: GLRenderer) => {
    if (!sceneRef.current) {
      sceneRef.current = { scene: new EngineScene(renderer), renderer };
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
      overlay={showOverlay ? <EngineOverlay state={state} caption={caption}/> : null}
    />
  );
}
