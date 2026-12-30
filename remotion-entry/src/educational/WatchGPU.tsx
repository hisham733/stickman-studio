import { useRef } from "react";
import { Captions } from "./Captions";
import { path, type Point } from "./contact";
import { projector } from "./state";
import {
  BALANCE, B, C, CROWN, F, PALLET, T,
  layerZ, smooth, type WatchState,
} from "./watchMechanics";
import { GpuScene } from "../studio/webgl/GpuScene";
import type { GLRenderer } from "../studio/webgl/engine";
import { WatchScene } from "./webgl/watchScene";

function chipWidth(text: string, fontSize = 26) {
  return Math.max(210, text.length * fontSize * 0.61 + 74);
}

function TopChip({ text, y = 126, accent = "#59C7FF", opacity = 1, dataPart }: {
  text: string; y?: number; accent?: string; opacity?: number; dataPart?: string;
}) {
  const w = chipWidth(text);
  return (
    <g data-part={dataPart} opacity={opacity} transform={`translate(540 ${y})`}>
      <rect x={-w / 2} y={-28} width={w} height={56} rx={28} fill="#081A2E" fillOpacity=".88" stroke="#3C78AA" strokeWidth="2"/>
      <circle cx={-w / 2 + 32} cy="0" r="7" fill={accent}/>
      <text x={-w / 2 + 52} y="9" fill="#E8F5FF"
        fontFamily="'Fredoka', 'Arial Rounded MT Bold', 'Nunito', sans-serif"
        fontWeight="700" fontSize="26" letterSpacing="1.6">{text}</text>
    </g>
  );
}

function Callout({ x, y, text, color = "#7FD2FF", opacity = 1, anchor }: {
  x: number; y: number; text: string; color?: string; opacity?: number; anchor?: Point;
}) {
  const w = Math.max(120, text.length * 15.5 + 46);
  return (
    <g opacity={opacity}>
      {anchor && <path d={path([{ x, y: y + 18 }, anchor])} stroke={color} strokeWidth="2.2" strokeDasharray="5 5" opacity=".8"/>}
      {anchor && <circle cx={anchor.x} cy={anchor.y} r="5" fill={color} stroke="#06101D" strokeWidth="2"/>}
      <g transform={`translate(${x} ${y})`}>
        <rect x={-w / 2} y="-19" width={w} height="38" rx="19" fill="#07192C" fillOpacity=".9" stroke={color} strokeWidth="1.8"/>
        <text x="0" y="7" textAnchor="middle" fill="#EAF6FF"
          fontFamily="'Fredoka', 'Arial Rounded MT Bold', 'Nunito', sans-serif"
          fontWeight="700" fontSize="21" letterSpacing="1">{text}</text>
      </g>
    </g>
  );
}

export function WatchOverlay({ state, caption }: { state: WatchState; caption?: string }) {
  const p = projector(state.camera);
  const barrelAnchor = p(B.x, B.y, layerZ(1, state.explode) + 1);
  const crownAnchor = p(CROWN.x, 0, 12);
  const palletAnchor = p(PALLET.x, PALLET.y, layerZ(5, state.explode) + 16);
  const balanceAnchor = p(BALANCE.x, BALANCE.y, layerZ(6, state.explode));
  const secondsAnchor = p(F.x, F.y, layerZ(7, state.explode) + 3);
  const storeOpacity = state.phase === "store" ? smooth(state.frame / 14) * smooth((state.duration - state.frame) / 14) : 0;
  const controlOpacity = state.phase === "control" ? smooth(state.frame / 12) * smooth((state.duration - state.frame) / 12) : 0;
  const handsOpacity = state.phase === "hands" ? smooth(state.frame / 14) * smooth((state.duration - state.frame) / 12) : 0;
  return (
    <svg width="100%" height="100%" viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <TopChip text={state.tag} opacity={state.tagOpacity}/>
      {["inside", "hands", "precision"].includes(state.phase) && state.tagOpacity > 0.01 && (
        <g data-part="digital-time" opacity={state.tagOpacity}>
          <rect x="418" y="166" width="244" height="40" rx="20" fill="#071A2D" fillOpacity=".82" stroke="#2E5D86" strokeWidth="1.6"/>
          <text x="540" y="194" textAnchor="middle" fill="#B9DCF7"
            fontFamily="'Fredoka', 'Arial Rounded MT Bold', 'Nunito', monospace" fontWeight="700" fontSize="23"
            letterSpacing="2.4">{state.digitalTime}</text>
        </g>
      )}
      {state.phase === "control" && (
        <g data-part="escapement-status" data-state={state.escapement} opacity={smooth(state.frame / 10)}>
          <rect x="330" y="172" width={state.escapement === "release" ? 250 : 214} height="46" rx="23"
            fill={state.escapement === "release" ? "#3C2A08" : "#0A2B40"}
            stroke={state.escapement === "release" ? "#FFBE4D" : "#5BC9FF"} strokeWidth="2.4"/>
          <circle cx="360" cy="195" r="7" fill={state.escapement === "release" ? "#FFBE4D" : "#5BC9FF"}/>
          <text x="378" y="203" fill="#FFF2D4"
            fontFamily="'Fredoka', 'Arial Rounded MT Bold', 'Nunito', sans-serif"
            fontWeight="800" fontSize="25" letterSpacing="1.8">{state.escapement === "release" ? "RELEASE" : "LOCKED"}</text>
          {Array.from({ length: 8 }, (_, i) => {
            const x = 650 + i * 24;
            const done = i < state.beatIndex || (i === state.beatIndex && state.beatProgress >= 0.99);
            const active = i === state.beatIndex && state.beatProgress > 0.02 && !done;
            return <circle key={i} cx={x} cy="195" r="7" fill={done ? "#5BC9FF" : active ? "#FFBE4D" : "#12344F"}
              stroke="#4B81AC" strokeWidth="1.8"/>;
          })}
        </g>
      )}
      {state.phase === "store" && (
        <>
          <Callout x={barrelAnchor.x - 75} y={barrelAnchor.y - 155} text="MAINSPRING" opacity={storeOpacity}
            anchor={{ x: barrelAnchor.x - 32, y: barrelAnchor.y - 38 }}/>
          <Callout x={Math.min(900, crownAnchor.x + 20)} y={crownAnchor.y - 95} text="CROWN" opacity={storeOpacity}
            anchor={{ x: crownAnchor.x, y: crownAnchor.y - 28 }}/>
        </>
      )}
      {state.phase === "control" && (
        <>
          <Callout x={Math.min(900, balanceAnchor.x + 205)} y={balanceAnchor.y - 128} text="BALANCE WHEEL"
            opacity={controlOpacity} anchor={{ x: balanceAnchor.x + 46, y: balanceAnchor.y - 34 }}/>
          <Callout x={palletAnchor.x + 255} y={palletAnchor.y - 84} text="PALLET FORK" color="#FFCB6B"
            opacity={controlOpacity} anchor={{ x: palletAnchor.x + 34, y: palletAnchor.y - 24 }}/>
        </>
      )}
      {state.phase === "hands" && (
        <Callout x={Math.min(900, secondsAnchor.x + 235)} y={secondsAnchor.y + 64} text="SMALL SECONDS"
          opacity={handsOpacity} anchor={{ x: secondsAnchor.x + 44, y: secondsAnchor.y + 20 }}/>
      )}
      {state.phase === "transfer" && (
        <g data-part="transfer-callouts">
          {(() => {
            const z2 = layerZ(2, state.explode), z3 = layerZ(3, state.explode);
            const cp = p(C.x, C.y, z2), tp2 = p(T.x, T.y, z2);
            const tp3 = p(T.x, T.y, z3), fp = p(F.x, F.y, z3);
            const fade = smooth(state.frame / 12) * smooth((state.duration - state.frame) / 12);
            const p1 = fade * (1 - smooth((state.transferPair - 0.15) / 0.55));
            const p2 = fade * smooth((state.transferPair - 0.25) / 0.55);
            const label = (anchor: Point, dx: number, dy: number) => ({
              x: Math.min(900, Math.max(180, anchor.x + dx)),
              y: Math.min(1440, Math.max(240, anchor.y + dy)),
            });
            const cLab = label(cp, -150, -112), t2Lab = label(tp2, 150, 96);
            const t3Lab = label(tp3, -150, -112), fLab = label(fp, 150, 90);
            return (
              <>
                {p1 > 0.01 && (
                  <>
                    <Callout x={cLab.x} y={cLab.y} text="30T WHEEL" opacity={p1} anchor={{ x: cp.x, y: cp.y }}/>
                    <Callout x={t2Lab.x} y={t2Lab.y} text="12T PINION" color="#FFCB6B" opacity={p1} anchor={{ x: tp2.x, y: tp2.y }}/>
                  </>
                )}
                {p2 > 0.01 && (
                  <>
                    <Callout x={t3Lab.x} y={t3Lab.y} text="30T WHEEL" opacity={p2} anchor={{ x: tp3.x, y: tp3.y }}/>
                    <Callout x={fLab.x} y={fLab.y} text="12T PINION" color="#FFCB6B" opacity={p2} anchor={{ x: fp.x, y: fp.y }}/>
                  </>
                )}
              </>
            );
          })()}
        </g>
      )}
      {caption && <Captions text={caption} frame={state.frame} y={state.captionY}/>}
    </svg>
  );
}


export function WatchGpuStage({
  state,
  caption,
  frame,
  showOverlay,
  onRenderer,
}: {
  state: WatchState;
  caption?: string;
  frame: number;
  showOverlay: boolean;
  onRenderer?: (info: { backend: Record<string, string>; contextInitMs: number; shaderCompileMs: number }) => void;
}) {
  const latest = useRef({ state, caption, frame });
  latest.current = { state, caption, frame };
  const sceneRef = useRef<{ scene: WatchScene; renderer: GLRenderer } | null>(null);
  const createScene = (renderer: GLRenderer) => {
    if (!sceneRef.current) {
      sceneRef.current = { scene: new WatchScene(renderer), renderer };
    }
    const scene = sceneRef.current.scene;
    return {
      render: (renderFrame: number) => {
        const current = latest.current;
        scene.render(current.state, renderFrame, current.caption ?? "");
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
      overlay={showOverlay ? <WatchOverlay state={state} caption={caption} /> : null}
    />
  );
}
