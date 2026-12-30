import type { ReactNode } from "react";
import { Captions } from "./Captions";
import { path, type Point } from "./contact";
import { DEG, gearProfile, rotateProfile } from "./gears";
import { projector, type Camera } from "./state";
import { ink } from "./Workbench";
import {
  BALANCE, BARREL_TEETH, B, C, CENTER_PINION_TEETH, CENTER_WHEEL_TEETH,
  CROWN, CROWN_TEETH, CROWN_WHEEL, E, ESCAPE_PINION_TEETH, ESCAPE_TEETH, F, FOURTH_PINION_TEETH,
  FOURTH_WHEEL_TEETH, PALLET, RATCHET_TEETH, T, THIRD_PINION_TEETH, THIRD_WHEEL_TEETH,
  WATCH_MODULE, clamp, handPolygon, layerZ, smooth, type WatchState,
} from "./watchMechanics";

type Project = ReturnType<typeof projector>;
type Palette = Readonly<{
  main: string; light: string; edge: string; dark: string; side: string; sideDark: string;
  pocket: string; hub: string; ring: string;
}>;

const GOLD: Palette = { main: "#E9B341", light: "#FFF0B0", edge: "#C7891E", dark: "#6E4708",
  side: "#B47A18", sideDark: "#75500C", pocket: "#7A5311", hub: "#FFD46E", ring: "#FFE9A8" };
const STEEL: Palette = { main: "#BFD1E3", light: "#FFFFFF", edge: "#8AA2BC", dark: "#3B526B",
  side: "#7D95AE", sideDark: "#48607A", pocket: "#4A6179", hub: "#E9F4FF", ring: "#FFFFFF" };
const BLUE: Palette = { main: "#3F8ED8", light: "#A7DBFF", edge: "#1F5F9E", dark: "#0D3459",
  side: "#235E96", sideDark: "#123E66", pocket: "#143E65", hub: "#74C3FF", ring: "#C8ECFF" };

const closed = (points: readonly Point[]) => path(points) + "Z";
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const loop = (p: Project, cx: number, cy: number, z: number, r: number, n = 56): Point[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return p(cx + r * Math.cos(a), cy + r * Math.sin(a), z);
  });
const arc = (p: Project, cx: number, cy: number, z: number, r: number,
  from: number, to: number, n = 18): Point[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return p(cx + r * Math.cos(a), cy + r * Math.sin(a), z);
  });
const screenScale = (p: Project, cx: number, cy: number, z: number) =>
  Math.abs(p(cx + 100, cy, z).x - p(cx, cy, z).x) / 100;

function spiral(p: Project, cx: number, cy: number, z: number, r0: number, r1: number,
  turns: number, rotDeg: number, breath = 0): Point[] {
  const n = Math.round(300 * turns);
  const rot = rotDeg * DEG + breath * 0.25;
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    const a = rot + u * turns * Math.PI * 2;
    const r = r0 + (r1 - r0) * Math.pow(u, 0.92) * (1 + 0.09 * breath * u);
    return p(cx + r * Math.cos(a), cy + r * Math.sin(a), z);
  });
}

// --- Primitive solids -------------------------------------------------------------
function Gear({ p, camera, cx, cy, teeth, module, rotationDeg, z, depth, palette, gradientId,
  dataPart, pockets = true, hubFactor = 0.22, children }: {
  p: Project; camera: Camera; cx: number; cy: number; teeth: number; module: number;
  rotationDeg: number; z: number; depth: number; palette: Palette; gradientId: string;
  dataPart: string; pockets?: boolean; hubFactor?: number; children?: ReactNode;
}) {
  const radius = (module * teeth) / 2;
  const frontZ = z;
  const backZ = z - depth;
  const world = rotateProfile(gearProfile(teeth, module), rotationDeg, cx, cy);
  const front = world.map((pt) => p(pt.x, pt.y, frontZ));
  const back = world.map((pt) => p(pt.x, pt.y, backZ));
  const yawSin = Math.sin(camera.yaw), yawCos = Math.cos(camera.yaw);
  const pitchSin = Math.sin(camera.pitch);
  const sides: { d: string; fill: string }[] = [];
  for (let i = 0; i < world.length; i++) {
    const j = (i + 1) % world.length;
    const dx = world[j].x - world[i].x, dy = world[j].y - world[i].y;
    const len = Math.hypot(dx, dy);
    if (!(len > 0)) continue;
    const nx = dy / len, ny = -dx / len;
    if (nx * yawSin - ny * yawCos * pitchSin <= 0.0001) continue;
    sides.push({ d: closed([front[i], front[j], back[j], back[i]]),
      fill: nx * 0.6 - ny * 0.8 > 0 ? palette.side : palette.sideDark });
  }
  const center = p(cx, cy, frontZ);
  const scale = screenScale(p, cx, cy, frontZ);
  const pocketCount = teeth >= 24 ? 5 : 4;
  const pocketRadius = radius * 0.145;
  const pocketOrbit = radius * 0.57;
  const pocketOffset = -Math.PI / 2 + 0.35;
  const pocketsPaths = pockets ? Array.from({ length: pocketCount }, (_, k) => {
    const a = rotationDeg * DEG + pocketOffset + (k / pocketCount) * Math.PI * 2;
    return closed(loop(p, cx + pocketOrbit * Math.cos(a), cy + pocketOrbit * Math.sin(a), frontZ, pocketRadius, 24));
  }) : [];
  const hubR = radius * hubFactor;
  return (
    <g data-part={dataPart} data-teeth={teeth} data-angle={rotationDeg.toFixed(4)}>
      {sides.map((side, i) => (
        <path key={i} d={side.d} fill={side.fill} stroke={palette.sideDark} strokeWidth={0.8 * scale}
          strokeLinejoin="round"/>
      ))}
      <path data-part={`${dataPart}-face`} d={closed(front)} fill={`url(#${gradientId})`}
        stroke={ink} strokeWidth={3 * scale} strokeLinejoin="round"/>
      <path d={closed(loop(p, cx, cy, frontZ, radius * 0.84, 44))} fill="none" stroke={palette.light}
        strokeWidth={2 * scale} opacity=".62"/>
      <path d={closed(loop(p, cx, cy, frontZ, radius * 0.91, 44))} fill="none" stroke={palette.dark}
        strokeWidth={1.4 * scale} opacity=".35"/>
      {children}
      {pocketsPaths.map((d, i) => {
        const a = rotationDeg * DEG + pocketOffset + (i / pocketCount) * Math.PI * 2;
        const pc = p(cx + pocketOrbit * Math.cos(a), cy + pocketOrbit * Math.sin(a), frontZ);
        return (
          <g key={i}>
            <path d={d} fill={palette.pocket} stroke={ink} strokeWidth={1.9 * scale}/>
            <ellipse cx={pc.x - 1.8 * scale} cy={pc.y - 2.2 * scale} rx={pocketRadius * 0.52 * scale}
              ry={pocketRadius * 0.34 * scale} fill="none" stroke={palette.ring} strokeWidth={1.4 * scale} opacity=".3"/>
          </g>
        );
      })}
      <path d={path(arc(p, cx, cy, frontZ, radius * 0.87, Math.PI * 1.12, Math.PI * 1.34, 12))}
        fill="none" stroke="white" strokeWidth={4 * scale} strokeLinecap="round" opacity=".55"/>
      <path d={path(arc(p, cx, cy, frontZ, radius * 0.87, Math.PI * 1.40, Math.PI * 1.46, 5))}
        fill="none" stroke="white" strokeWidth={4 * scale} strokeLinecap="round" opacity=".4"/>
      <circle data-part={`${dataPart}-marker`}
        cx={p(cx + radius * 0.68 * Math.cos(rotationDeg * DEG + 0.4), cy + radius * 0.68 * Math.sin(rotationDeg * DEG + 0.4), frontZ).x}
        cy={p(cx + radius * 0.68 * Math.cos(rotationDeg * DEG + 0.4), cy + radius * 0.68 * Math.sin(rotationDeg * DEG + 0.4), frontZ).y}
        r={4.4 * scale} fill="#FFF4D6" stroke={ink} strokeWidth={1.8 * scale}/>
      <path data-part={`${dataPart}-center`} d={closed([center])} fill="none" stroke="none"/>
      <path d={closed(loop(p, cx, cy, frontZ, hubR, 30))} fill={`url(#${gradientId})`}
        stroke={ink} strokeWidth={2.6 * scale}/>
      <path d={closed(loop(p, cx, cy, frontZ, hubR * 0.62, 24))} fill={palette.dark}
        stroke={ink} strokeWidth={1.9 * scale}/>
      <path d={closed(loop(p, cx, cy, frontZ + 0.5, hubR * 0.28, 16))} fill={palette.hub}
        stroke={ink} strokeWidth={1.6 * scale}/>
      <path d={path(arc(p, cx, cy, frontZ, hubR * 0.86, Math.PI * 1.08, Math.PI * 1.45, 8))}
        fill="none" stroke="white" strokeWidth={2.6 * scale} strokeLinecap="round" opacity=".6"/>
    </g>
  );
}

function Ring({ p, camera, cx, cy, zFront, zBack, rOuter, rInner, faceFill, sideFill, sideDark,
  edge, dataPart, n = 56, opacity = 1 }: {
  p: Project; camera: Camera; cx: number; cy: number; zFront: number; zBack: number;
  rOuter: number; rInner: number; faceFill: string; sideFill: string; sideDark: string;
  edge?: string; dataPart?: string; n?: number; opacity?: number;
}) {
  const of = loop(p, cx, cy, zFront, rOuter, n);
  const ob = loop(p, cx, cy, zBack, rOuter, n);
  const yawSin = Math.sin(camera.yaw), yawCos = Math.cos(camera.yaw), pitchSin = Math.sin(camera.pitch);
  const sides: { d: string; fill: string }[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a0 = (i / n) * Math.PI * 2, a1 = (j / n) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    const nx = Math.cos(am), ny = Math.sin(am);
    if (nx * yawSin - ny * yawCos * pitchSin <= 0.0001) continue;
    sides.push({ d: closed([of[i], of[j], ob[j], ob[i]]),
      fill: nx * 0.6 - ny * 0.8 > 0 ? sideFill : sideDark });
  }
  const outer = closed(loop(p, cx, cy, zFront, rOuter, n));
  const inner = closed(loop(p, cx, cy, zFront, rInner, n));
  return (
    <g data-part={dataPart} opacity={opacity}>
      {sides.map((s, i) => <path key={i} d={s.d} fill={s.fill} stroke={sideDark} strokeWidth="0.8"/>)}
      <path d={outer + inner} fillRule="evenodd" fill={faceFill} stroke={edge ?? ink} strokeWidth="2.8"
        strokeLinejoin="round"/>
    </g>
  );
}

function rod(p: Project, a: Point, zA: number, b: Point, zB: number, width: number, color = "#DCEBFA") {
  const s = p(a.x, a.y, zA), e = p(b.x, b.y, zB);
  const w = Math.max(2, width * screenScale(p, (a.x + b.x) / 2, (a.y + b.y) / 2, (zA + zB) / 2));
  return (
    <g>
      <path d={path([s, e])} stroke={ink} strokeWidth={w + 3.5} strokeLinecap="round"/>
      <path d={path([s, e])} stroke="#6E89A5" strokeWidth={w} strokeLinecap="round"/>
      <path d={path([s, e])} stroke={color} strokeWidth={w * 0.38} strokeLinecap="round" opacity=".9"/>
    </g>
  );
}

// --- Movement parts ---------------------------------------------------------------
function Baseplate({ p, state }: { p: Project; state: WatchState }) {
  const z = 0;
  const scale = screenScale(p, 0, 0, z);
  const jewels = [B, C, T, F, E, BALANCE];
  return (
    <g data-part="baseplate">
      <path d={closed(loop(p, 0, 0, z - 4, 238, 64))} fill="url(#plateEdge)" stroke={ink} strokeWidth="3.2"/>
      <path d={closed(loop(p, 0, 0, z, 236, 64))} fill="url(#plateFace)" stroke="#8FB5D4" strokeWidth="2"/>
      {[226, 176, 122, 68].map((r) => (
        <path key={r} d={closed(loop(p, 0, 0, z + 0.4, r, 64))} fill="none" stroke="#84B6DF"
          strokeWidth={1.6 * scale} opacity=".24"/>
      ))}
      <g>
        {Array.from({ length: 40 }, (_, i) => {
          const a = (i * Math.PI * 2) / 40;
          return <path key={i} d={path([p(40 * Math.cos(a), 40 * Math.sin(a), z + 0.5), p(218 * Math.cos(a), 218 * Math.sin(a), z + 0.5)])}
            stroke="#0A1C31" strokeWidth={1.2 * scale} opacity=".24"/>;
        })}
      </g>
      {jewels.map((pt, i) => {
        const c = p(pt.x, pt.y, z + 1);
        const outer = p(pt.x + 15, pt.y, z + 1);
        const r = Math.abs(outer.x - c.x);
        return <g key={i} data-part="jewel">
          <circle cx={c.x} cy={c.y} r={r} fill="#D8B25B" stroke={ink} strokeWidth={2 * scale}/>
          <circle cx={c.x} cy={c.y} r={r * 0.62} fill="#D63545" stroke="#7E1824" strokeWidth={1.6 * scale}/>
          <circle cx={c.x - r * 0.22} cy={c.y - r * 0.24} r={r * 0.2} fill="#FFADB6" opacity=".8"/>
        </g>;
      })}
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const cx = 222 * Math.cos(a), cy = 222 * Math.sin(a);
        const c = p(cx, cy, z + 1);
        return <g key={i}>
          <circle cx={c.x} cy={c.y} r={8 * scale} fill="#9FB9D3" stroke={ink} strokeWidth={2 * scale}/>
          <path d={path([p(cx - 5 * Math.cos(a + 1), cy - 5 * Math.sin(a + 1), z + 1.2), p(cx + 5 * Math.cos(a + 1), cy + 5 * Math.sin(a + 1), z + 1.2)])}
            stroke="#344A62" strokeWidth={2 * scale} strokeLinecap="round"/>
        </g>;
      })}
      {state.phase === "release" && (
        <path d={closed(loop(p, 0, 0, z + 2, 230, 64))} fill="none" stroke="#5FC4FF"
          strokeWidth={5 * scale} opacity={0.18 + 0.12 * Math.sin(state.frame * 0.2)}/>
      )}
    </g>
  );
}

function Case({ p, state }: { p: Project; state: WatchState }) {
  const scale = screenScale(p, 0, 0, 10);
  const crownP = p(CROWN.x, CROWN.y, 8);
  const ridge = (k: number) => {
    const a = state.crownDeg * DEG * 1.4 + k * (Math.PI * 2 / 7);
    return { y: Math.sin(a) * 21 * scale, o: Math.cos(a) * 0.5 + 0.5 };
  };
  const caseParts = (
    <g data-part="case">
      {/* Navy strap stubs behind the case */}
      {[-1, 1].map((s) => {
        const pts = [p(-64, s * 258, -8), p(64, s * 258, -8), p(56, s * 392, -8), p(-56, s * 392, -8)];
        return <g key={s}>
          <path d={closed(pts)} fill="url(#strap)" stroke={ink} strokeWidth="3"/>
          <path d={path([p(-46, s * 282, -7), p(42, s * 282, -7)]) + path([p(-42, s * 374, -7), p(44, s * 374, -7)])}
            stroke="#D7B77A" strokeWidth={2.2 * scale} strokeDasharray={`${7 * scale} ${6 * scale}`} opacity=".55"/>
        </g>;
      })}
      <Ring p={p} camera={state.camera} cx={0} cy={0} zFront={22} zBack={-34} rOuter={272} rInner={236}
        faceFill="url(#bezelFace)" sideFill="#B9CEE2" sideDark="#5D7690" edge={ink} dataPart="case-ring" n={72}/>
      <Ring p={p} camera={state.camera} cx={0} cy={0} zFront={24} zBack={22} rOuter={240} rInner={232}
        faceFill="url(#goldFace)" sideFill="#D7A742" sideDark="#8C641C" edge="#4A340F" dataPart="case-rehaut" n={64}/>
      <path d={path(arc(p, 0, 0, 23, 263, Math.PI * 1.08, Math.PI * 1.36, 18))} fill="none"
        stroke="white" strokeWidth={5 * scale} strokeLinecap="round" opacity=".78"/>
      <path d={path(arc(p, 0, 0, 23, 263, Math.PI * 1.41, Math.PI * 1.47, 6))} fill="none"
        stroke="white" strokeWidth={5 * scale} strokeLinecap="round" opacity=".5"/>
      <path d={path(arc(p, 0, 0, 23, 251, Math.PI * 0.05, Math.PI * 0.42, 18))} fill="none"
        stroke="#EAF6FF" strokeWidth={3.2 * scale} strokeLinecap="round" opacity=".42"/>
      {/* Crown */}
      <g data-part="crown" data-angle={state.crownDeg.toFixed(4)}>
        <ellipse cx={crownP.x} cy={crownP.y + 4 * scale} rx={19 * scale} ry={29 * scale}
          fill="#04101D" opacity=".45" filter="url(#softBlur)"/>
        <rect x={crownP.x - 16 * scale} y={crownP.y - 27 * scale} width={32 * scale} height={54 * scale}
          rx={10 * scale} fill="url(#crownFace)" stroke={ink} strokeWidth={3 * scale}/>
        {[0, 1, 2, 3, 4, 5, 6].map((k) => {
          const r = ridge(k);
          return <path key={k} d={path([{ x: crownP.x - 12 * scale, y: crownP.y + r.y }, { x: crownP.x + 12 * scale, y: crownP.y + r.y }])}
            stroke="#3C5672" strokeWidth={3.2 * scale} strokeLinecap="round" opacity={0.25 + 0.6 * r.o}/>;
        })}
        <path d={path([{ x: crownP.x - 9 * scale, y: crownP.y - 20 * scale }, { x: crownP.x - 9 * scale, y: crownP.y + 14 * scale }])}
          stroke="white" strokeWidth={3 * scale} strokeLinecap="round" opacity=".55"/>
      </g>
    </g>
  );
  return caseParts;
}

function Stem({ p, state }: { p: Project; state: WatchState }) {
  const zCw = layerZ(1, state.explode) + 26;
  const a = p(287, 0, 12), b = p(CROWN_WHEEL.x, CROWN_WHEEL.y, zCw);
  const scale = screenScale(p, 0, 0, zCw);
  const moving = state.phase === "store" ? 1 : 0;
  return (
    <g data-part="stem" opacity={Math.max(0.45, state.weights[1])}>
      <path d={path([a, b])} stroke={ink} strokeWidth={12 * scale} strokeLinecap="round"/>
      <path d={path([a, b])} stroke="#B9CCE0" strokeWidth={8.5 * scale} strokeLinecap="round"/>
      <path d={path([a, b])} stroke="#F6FBFF" strokeWidth={2.6 * scale} strokeLinecap="round" opacity=".75"/>
      {moving > 0 && <path d={path([a, b])} stroke="#4A7FB2" strokeWidth={3.4 * scale}
        strokeDasharray={`${9 * scale} ${13 * scale}`} strokeDashoffset={-state.crownDeg * 0.35 * scale} opacity=".85"/>}
    </g>
  );
}

function mainspringPoints(p: Project, state: WatchState, z: number) {
  const turns = mix(4.1, 6.9, state.tension);
  const outer = mix(73, 59, state.tension);
  return spiral(p, B.x, B.y, z + 1.2, 16, outer, turns, state.barrelDeg, 0);
}

function BarrelLayer({ p, state }: { p: Project; state: WatchState }) {
  const z = layerZ(1, state.explode);
  const scale = screenScale(p, B.x, B.y, z);
  const spring = mainspringPoints(p, state, z);
  const springWidth = Math.max(2, 6.5 * scale);
  const top = layerZ(1, state.explode) + 26;
  return (
    <g data-part="layer-barrel" opacity={state.weights[1]}>
      <Gear p={p} camera={state.camera} cx={B.x} cy={B.y} teeth={BARREL_TEETH} module={WATCH_MODULE}
        rotationDeg={state.barrelDeg} z={z} depth={16} palette={GOLD} gradientId="goldFace"
        dataPart="barrel-gear" pockets={false} hubFactor={0.14}>
        <path d={closed(loop(p, B.x, B.y, z + 0.4, 77, 48))} fill="url(#springWell)" stroke="#5A3B0D" strokeWidth={2.6 * scale}/>
        <path d={closed(loop(p, B.x, B.y, z + 0.6, 72, 48))} fill="none" stroke="#0A1B2D" strokeWidth={10 * scale} opacity=".33"/>
        <g data-part="mainspring" data-tension={state.tension.toFixed(4)}>
          <path d={path(spring)} fill="none" stroke="#06121F" strokeWidth={springWidth + 4.5 * scale} strokeLinecap="round" opacity=".7"/>
          <path d={path(spring)} fill="none" stroke="#1E5A94" strokeWidth={springWidth} strokeLinecap="round"/>
          <path d={path(spring)} fill="none" stroke="#8CCBFF" strokeWidth={springWidth * 0.34} strokeLinecap="round" opacity=".9"/>
        </g>
        <circle cx={p(B.x, B.y, z + 1).x} cy={p(B.x, B.y, z + 1).y} r={16 * scale} fill="url(#steelFace)"
          stroke={ink} strokeWidth={2.6 * scale}/>
        <path d={path(arc(p, B.x, B.y, z + 0.8, 66, Math.PI * 1.12, Math.PI * 1.34, 12))} fill="none"
          stroke="white" strokeWidth={4 * scale} strokeLinecap="round" opacity=".5"/>
      </Gear>
      <Gear p={p} camera={state.camera} cx={C.x} cy={C.y} teeth={CENTER_PINION_TEETH} module={WATCH_MODULE}
        rotationDeg={state.centerDeg} z={z} depth={16} palette={STEEL} gradientId="steelFace"
        dataPart="center-pinion" pockets={false} hubFactor={0.34}/>
      <Gear p={p} camera={state.camera} cx={CROWN_WHEEL.x} cy={CROWN_WHEEL.y} teeth={CROWN_TEETH} module={4}
        rotationDeg={state.crownDeg} z={top} depth={10} palette={STEEL} gradientId="steelFace"
        dataPart="crown-wheel" pockets={false} hubFactor={0.3}/>
      <Gear p={p} camera={state.camera} cx={B.x} cy={B.y} teeth={RATCHET_TEETH} module={4}
        rotationDeg={state.ratchetDeg} z={top} depth={11} palette={BLUE} gradientId="blueFace"
        dataPart="ratchet-wheel" pockets={false} hubFactor={0.28}/>
      <RodConnector p={p} a={C} zA={z} b={C} zB={layerZ(2, state.explode)} width={11}/>
      {state.phase === "store" && (
        <g data-part="winding-arcs" opacity={smooth(state.frame / 12)}>
          {[0, 1, 2].map((i) => {
            const a = state.crownDeg * DEG + i * Math.PI * 2 / 3;
            return <path key={i} d={path(arc(p, CROWN_WHEEL.x, CROWN_WHEEL.y, top + 2, 52, a, a + 0.85, 10))}
              fill="none" stroke="#7FD2FF" strokeWidth={4 * scale} strokeLinecap="round" opacity=".78"/>;
          })}
        </g>
      )}
    </g>
  );
}

function RodConnector({ p, a, zA, b, zB, width }: { p: Project; a: Point; zA: number; b: Point; zB: number; width: number }) {
  return rod(p, a, zA - 4, b, zB - 3, width);
}

function GoingTrain({ p, state }: { p: Project; state: WatchState }) {
  const z1 = layerZ(1, state.explode), z2 = layerZ(2, state.explode);
  const z3 = layerZ(3, state.explode), z4 = layerZ(4, state.explode);
  const z5 = layerZ(5, state.explode);
  const flowSegs = [[B, C, z1, z2], [C, T, z2, z3], [T, F, z3, z4]] as const;
  return (
    <>
      <g data-part="layer-center" opacity={state.weights[2]}>
        <RodConnector p={p} a={T} zA={z2} b={T} zB={z3} width={11}/>
        <Gear p={p} camera={state.camera} cx={C.x} cy={C.y} teeth={CENTER_WHEEL_TEETH} module={WATCH_MODULE}
          rotationDeg={state.centerDeg} z={z2} depth={12} palette={GOLD} gradientId="goldFace"
          dataPart="center-wheel"/>
        <Gear p={p} camera={state.camera} cx={T.x} cy={T.y} teeth={THIRD_PINION_TEETH} module={WATCH_MODULE}
          rotationDeg={state.thirdDeg} z={z2} depth={16} palette={STEEL} gradientId="steelFace"
          dataPart="third-pinion" pockets={false} hubFactor={0.34}/>
      </g>
      <g data-part="layer-third" opacity={state.weights[3]}>
        <RodConnector p={p} a={F} zA={z3} b={F} zB={z4} width={11}/>
        <Gear p={p} camera={state.camera} cx={T.x} cy={T.y} teeth={THIRD_WHEEL_TEETH} module={WATCH_MODULE}
          rotationDeg={state.thirdDeg} z={z3} depth={12} palette={STEEL} gradientId="steelFace"
          dataPart="third-wheel"/>
        <Gear p={p} camera={state.camera} cx={F.x} cy={F.y} teeth={FOURTH_PINION_TEETH} module={WATCH_MODULE}
          rotationDeg={state.fourthDeg} z={z3} depth={16} palette={STEEL} gradientId="steelFace"
          dataPart="fourth-pinion" pockets={false} hubFactor={0.34}/>
      </g>
      <g data-part="layer-fourth" opacity={state.weights[4]}>
        <RodConnector p={p} a={E} zA={z4} b={E} zB={z5} width={11}/>
        <Gear p={p} camera={state.camera} cx={F.x} cy={F.y} teeth={FOURTH_WHEEL_TEETH} module={WATCH_MODULE}
          rotationDeg={state.fourthDeg} z={z4} depth={12} palette={GOLD} gradientId="goldFace"
          dataPart="fourth-wheel"/>
        <Gear p={p} camera={state.camera} cx={E.x} cy={E.y} teeth={ESCAPE_PINION_TEETH} module={WATCH_MODULE}
          rotationDeg={state.escapeDeg} z={z4} depth={16} palette={STEEL} gradientId="steelFace"
          dataPart="escape-pinion" pockets={false} hubFactor={0.36}/>
        <circle data-part="motion-marker" cx={p(T.x, T.y, z4 + 1).x} cy={p(T.x, T.y, z4 + 1).y} r="0"/>
      </g>
      {state.flow > 0.01 && (
        <g data-part="energy-flow" opacity={state.flow}>
          {flowSegs.map(([a, b, za, zb], i) => (
            <g key={i}>
              <path d={path([p(a.x, a.y, za + 2), p(b.x, b.y, zb + 2)])} fill="none" stroke="#4FB7FF"
                strokeWidth={5 * screenScale(p, (a.x + b.x) / 2, (a.y + b.y) / 2, (za + zb) / 2)}
                strokeLinecap="round" opacity=".32"/>
              {[0, 1, 2].map((k) => {
                const u = ((state.frame * 0.04 + i * 0.27 + k / 3) % 1 + 1) % 1;
                const pt = p(mix(a.x, b.x, u), mix(a.y, b.y, u), mix(za, zb, u) + 3);
                return <g key={k}>
                  <circle cx={pt.x} cy={pt.y} r={10} fill="#5FC7FF" opacity=".23"/>
                  <circle cx={pt.x} cy={pt.y} r={4.2} fill="#DFF5FF" stroke="#2CA4F2" strokeWidth="1.6"/>
                </g>;
              })}
            </g>
          ))}
        </g>
      )}
    </>
  );
}

// --- Escapement -------------------------------------------------------------------
const ESCAPE_PROFILE = [
  { o: -0.50, r: 0.86 }, { o: -0.30, r: 0.92 }, { o: 0.00, r: 1.14 },
  { o: 0.15, r: 1.16 }, { o: 0.19, r: 0.95 }, { o: 0.50, r: 0.86 },
] as const;

function escapeWorld(rotationDeg: number): Point[] {
  const step = (Math.PI * 2) / ESCAPE_TEETH;
  const pts: Point[] = [];
  for (let k = 0; k < ESCAPE_TEETH; k++) {
    for (const { o, r } of ESCAPE_PROFILE) {
      const a = rotationDeg * DEG + (k + o) * step;
      pts.push({ x: E.x + 33 * r * Math.cos(a), y: E.y + 33 * r * Math.sin(a) });
    }
  }
  return pts;
}

function EscapeWheel({ p, state }: { p: Project; state: WatchState }) {
  const z = layerZ(5, state.explode);
  const depth = 10;
  const world = escapeWorld(state.escapeDeg);
  const front = world.map((pt) => p(pt.x, pt.y, z));
  const back = world.map((pt) => p(pt.x, pt.y, z - depth));
  const yawSin = Math.sin(state.camera.yaw), yawCos = Math.cos(state.camera.yaw), pitchSin = Math.sin(state.camera.pitch);
  const scale = screenScale(p, E.x, E.y, z);
  const sides: { d: string; fill: string }[] = [];
  for (let i = 0; i < world.length; i++) {
    const j = (i + 1) % world.length;
    const dx = world[j].x - world[i].x, dy = world[j].y - world[i].y;
    const len = Math.hypot(dx, dy);
    if (!(len > 0)) continue;
    const nx = dy / len, ny = -dx / len;
    if (nx * yawSin - ny * yawCos * pitchSin <= 0.0001) continue;
    sides.push({ d: closed([front[i], front[j], back[j], back[i]]),
      fill: nx * 0.6 - ny * 0.8 > 0 ? "#B47A18" : "#75500C" });
  }
  return (
    <g data-part="escape-wheel" data-angle={state.escapeDeg.toFixed(4)} data-teeth={ESCAPE_TEETH}>
      {sides.map((s, i) => <path key={i} d={s.d} fill={s.fill} stroke="#75500C" strokeWidth={0.8 * scale}/>)}
      <path d={closed(front)} fill="url(#goldFace)" stroke={ink} strokeWidth={3 * scale} strokeLinejoin="round"/>
      <path d={closed(loop(p, E.x, E.y, z + 0.2, 23, 32))} fill="#0E2B4A" stroke="#4E3309" strokeWidth={2.4 * scale}/>
      {[0, 1, 2, 3, 4].map((k) => {
        const a = state.escapeDeg * DEG + (k / 5) * Math.PI * 2;
        return <circle key={k} cx={p(E.x + 15.5 * Math.cos(a), E.y + 15.5 * Math.sin(a), z + 0.4).x}
          cy={p(E.x + 15.5 * Math.cos(a), E.y + 15.5 * Math.sin(a), z + 0.4).y} r={4.6 * scale}
          fill="#0A1D32" stroke="#E8B64C" strokeWidth={1.6 * scale}/>;
      })}
      <path d={closed(loop(p, E.x, E.y, z + 0.6, 10, 26))} fill="url(#steelFace)" stroke={ink} strokeWidth={2.2 * scale}/>
      <path d={path(arc(p, E.x, E.y, z, 29, Math.PI * 1.1, Math.PI * 1.34, 10))} fill="none" stroke="white"
        strokeWidth={3.6 * scale} strokeLinecap="round" opacity=".55"/>
    </g>
  );
}

function PalletFork({ p, state }: { p: Project; state: WatchState }) {
  const z = layerZ(5, state.explode) + 15;
  const scale = screenScale(p, PALLET.x, PALLET.y, z);
  const rot = state.forkDeg * DEG;
  const rotPt = (pt: Point): Point => ({
    x: PALLET.x + pt.x * Math.cos(rot) - pt.y * Math.sin(rot),
    y: PALLET.y + pt.x * Math.sin(rot) + pt.y * Math.cos(rot),
  });
  const dirAngle = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x);
  const toBalance = dirAngle(PALLET, BALANCE);
  const toEscape = dirAngle(PALLET, E);
  const tip = rotPt({ x: 25 * Math.cos(toBalance), y: 25 * Math.sin(toBalance) });
  const hornL = rotPt({ x: 25 * Math.cos(toBalance - 0.32), y: 25 * Math.sin(toBalance - 0.32) });
  const hornR = rotPt({ x: 25 * Math.cos(toBalance + 0.32), y: 25 * Math.sin(toBalance + 0.32) });
  const arm = (sign: number) => {
    const a = toEscape + sign * 0.46;
    const end = rotPt({ x: 46 * Math.cos(a), y: 46 * Math.sin(a) });
    return { end, d: rotPt({ x: 22 * Math.cos(a), y: 22 * Math.sin(a) }) };
  };
  const aL = arm(-1), aR = arm(1);
  const stone = (pt: Point) => closed([
    p(pt.x - 5, pt.y, z + 1), p(pt.x, pt.y - 6, z + 1), p(pt.x + 5, pt.y, z + 1), p(pt.x, pt.y + 6, z + 1),
  ]);
  const body = closed([p(PALLET.x - 7, PALLET.y, z), p(tip.x, tip.y, z), p(PALLET.x + 7, PALLET.y, z)]);
  const horn = path([p(hornL.x, hornL.y, z), p(tip.x, tip.y, z), p(hornR.x, hornR.y, z)]);
  return (
    <g data-part="pallet-fork" data-angle={state.forkDeg.toFixed(4)}>
      <path d={path([p(PALLET.x, PALLET.y, z), p(aL.d.x, aL.d.y, z), p(aL.end.x, aL.end.y, z)])}
        fill="none" stroke={ink} strokeWidth={13 * scale} strokeLinecap="round" strokeLinejoin="round"/>
      <path d={path([p(PALLET.x, PALLET.y, z), p(aR.d.x, aR.d.y, z), p(aR.end.x, aR.end.y, z)])}
        fill="none" stroke={ink} strokeWidth={13 * scale} strokeLinecap="round" strokeLinejoin="round"/>
      <path d={path([p(PALLET.x, PALLET.y, z), p(aL.d.x, aL.d.y, z), p(aL.end.x, aL.end.y, z)])}
        fill="none" stroke="#C9DBEC" strokeWidth={8 * scale} strokeLinecap="round" strokeLinejoin="round"/>
      <path d={path([p(PALLET.x, PALLET.y, z), p(aR.d.x, aR.d.y, z), p(aR.end.x, aR.end.y, z)])}
        fill="none" stroke="#C9DBEC" strokeWidth={8 * scale} strokeLinecap="round" strokeLinejoin="round"/>
      <path d={body} fill="#A9C2DA" stroke={ink} strokeWidth={3 * scale} strokeLinejoin="round"/>
      <path d={horn} fill="none" stroke={ink} strokeWidth={12 * scale} strokeLinecap="round" strokeLinejoin="round"/>
      <path d={horn} fill="none" stroke="#E6F2FD" strokeWidth={7 * scale} strokeLinecap="round" strokeLinejoin="round"/>
      <path d={stone(aL.end)} fill="#E54858" stroke="#6E1420" strokeWidth={2.2 * scale}/>
      <path d={stone(aR.end)} fill="#E54858" stroke="#6E1420" strokeWidth={2.2 * scale}/>
      <circle cx={p(PALLET.x, PALLET.y, z + 1).x} cy={p(PALLET.x, PALLET.y, z + 1).y} r={9 * scale}
        fill="url(#goldFace)" stroke={ink} strokeWidth={2.4 * scale}/>
      <circle cx={p(PALLET.x, PALLET.y, z + 1.5).x} cy={p(PALLET.x, PALLET.y, z + 1.5).y} r={3.4 * scale}
        fill="#7B1C28"/>
    </g>
  );
}

function BalanceStaff({ p, state }: { p: Project; state: WatchState }) {
  const zBal = layerZ(6, state.explode);
  const zEsc = layerZ(5, state.explode);
  return rod(p, BALANCE, zEsc - 6, BALANCE, zBal - 4, 9, "#E4F1FF");
}

function Balance({ p, state }: { p: Project; state: WatchState }) {
  const z = layerZ(6, state.explode);
  const scale = screenScale(p, BALANCE.x, BALANCE.y, z);
  const rot = state.balanceDeg * DEG;
  const breath = Math.abs(state.balanceDeg) / 122;
  const spring = spiral(p, BALANCE.x, BALANCE.y, z + 8, 8, 40, 5.6, state.balanceDeg * 0.42, breath);
  const pinAngle = Math.atan2(PALLET.y - BALANCE.y, PALLET.x - BALANCE.x) + rot * 0.9;
  const pin = p(BALANCE.x + 18 * Math.cos(pinAngle), BALANCE.y + 18 * Math.sin(pinAngle), z + 2);
  return (
    <g data-part="balance-assembly" opacity={state.weights[6]}>
      <path d={closed(loop(p, BALANCE.x, BALANCE.y, z + 7, 43, 44))} fill="none" stroke="#081B30"
        strokeWidth={8 * scale} opacity=".24"/>
      <g data-part="hairspring" data-angle={state.balanceDeg.toFixed(4)}>
        <path d={path(spring)} fill="none" stroke="#071727" strokeWidth={5.2 * scale} strokeLinecap="round" opacity=".55"/>
        <path d={path(spring)} fill="none" stroke="#3D8FE0" strokeWidth={2.8 * scale} strokeLinecap="round"/>
        <path d={path(spring)} fill="none" stroke="#B9E0FF" strokeWidth={0.9 * scale} strokeLinecap="round" opacity=".85"/>
      </g>
      <g data-part="balance-wheel" data-angle={state.balanceDeg.toFixed(4)}>
        <Ring p={p} camera={state.camera} cx={BALANCE.x} cy={BALANCE.y} zFront={z} zBack={z - 9}
          rOuter={64} rInner={53} faceFill="url(#goldFace)" sideFill="#C69228" sideDark="#7B550E"
          edge={ink} n={48}/>
        <path d={path(arc(p, BALANCE.x, BALANCE.y, z + 0.4, 59.5, Math.PI * 1.05, Math.PI * 1.34, 12))}
          fill="none" stroke="white" strokeWidth={4 * scale} strokeLinecap="round" opacity=".62"/>
        {[0, 1, 2].map((k) => {
          const a = rot + Math.PI / 2 + (k * Math.PI * 2) / 3;
          const a1 = p(BALANCE.x + 12 * Math.cos(a), BALANCE.y + 12 * Math.sin(a), z + 1);
          const a2 = p(BALANCE.x + 54 * Math.cos(a), BALANCE.y + 54 * Math.sin(a), z + 1);
          return <g key={k}>
            <path d={path([a1, a2])} stroke={ink} strokeWidth={11 * scale} strokeLinecap="round"/>
            <path d={path([a1, a2])} stroke="#CFE1F2" strokeWidth={6.5 * scale} strokeLinecap="round"/>
          </g>;
        })}
        {Array.from({ length: 12 }, (_, k) => {
          const a = rot + (k * Math.PI * 2) / 12;
          const pt = p(BALANCE.x + 61 * Math.cos(a), BALANCE.y + 61 * Math.sin(a), z + 0.8);
          return <circle key={k} cx={pt.x} cy={pt.y} r={3.6 * scale} fill="#FFE39B" stroke="#5A3B0A" strokeWidth={1.3 * scale}/>;
        })}
        <circle cx={p(BALANCE.x, BALANCE.y, z + 1.5).x} cy={p(BALANCE.x, BALANCE.y, z + 1.5).y} r={22 * scale}
          fill="url(#steelFace)" stroke={ink} strokeWidth={2.8 * scale}/>
        <circle cx={p(BALANCE.x, BALANCE.y, z + 2).x} cy={p(BALANCE.x, BALANCE.y, z + 2).y} r={12 * scale}
          fill="url(#goldFace)" stroke={ink} strokeWidth={2.4 * scale}/>
        <circle cx={p(BALANCE.x, BALANCE.y, z + 2.5).x} cy={p(BALANCE.x, BALANCE.y, z + 2.5).y} r={4.6 * scale}
          fill="#5B3B08" stroke={ink} strokeWidth={1.6 * scale}/>
        <circle data-part="impulse-jewel" cx={pin.x} cy={pin.y} r={5.4 * scale} fill="#E54858"
          stroke="#6E1420" strokeWidth={2 * scale}/>
        <circle cx={pin.x - 1.5 * scale} cy={pin.y - 1.7 * scale} r={1.7 * scale} fill="#FFC3CA" opacity=".85"/>
      </g>
    </g>
  );
}

function Escapement({ p, state }: { p: Project; state: WatchState }) {
  return (
    <>
      <g data-part="layer-escape" opacity={state.weights[5]}>
        <EscapeWheel p={p} state={state}/>
        <PalletFork p={p} state={state}/>
      </g>
      <BalanceStaff p={p} state={state}/>
      <Balance p={p} state={state}/>
    </>
  );
}

// --- Hands, dial and crystal ------------------------------------------------------
function radialBar(p: Project, cx: number, cy: number, z: number, angleDeg: number,
  r0: number, r1: number, halfWidth: number): string {
  const a = angleDeg * DEG;
  const ux = Math.cos(a), uy = Math.sin(a);
  const nx = -uy, ny = ux;
  const q = (r: number, w: number) => p(cx + ux * r + nx * w, cy + uy * r + ny * w, z);
  return closed([q(r0, -halfWidth), q(r0, halfWidth), q(r1, halfWidth), q(r1, -halfWidth)]);
}

function DialFace({ p, state, z }: { p: Project; state: WatchState; z: number }) {
  const scale = screenScale(p, 0, 0, z);
  return (
    <g data-part="dial">
      <path d={closed(loop(p, 0, 0, z - 1, 232, 64))} fill="url(#dialRim)" stroke={ink} strokeWidth={3 * scale}/>
      <path d={closed(loop(p, 0, 0, z, 230, 64))} fill="url(#dialFace)" stroke="#B8D6EE" strokeWidth={1.6 * scale}/>
      {[208, 176, 138, 96].map((r) => (
        <path key={r} d={closed(loop(p, 0, 0, z + 0.3, r, 64))} fill="none" stroke="#8EC5F2"
          strokeWidth={1.2 * scale} opacity=".13"/>
      ))}
      {Array.from({ length: 60 }, (_, i) => {
        const a = i * 6;
        const major = i % 5 === 0;
        return <path key={i} d={radialBar(p, 0, 0, z + 0.6, a, major ? 182 : 187, 194, major ? 2.4 : 1.1)}
          fill={major ? "#E8F3FF" : "#8FAEC9"} opacity={major ? 0.88 : 0.58}/>;
      })}
      <path d={closed(loop(p, F.x, F.y, z + 0.5, 44, 40))} fill="#081D35" fillOpacity=".72" stroke="#C7DDF0"
        strokeWidth={2 * scale}/>
      {Array.from({ length: 60 }, (_, i) => {
        const a = i * 6 - 90;
        const major = i % 5 === 0;
        return <path key={i} d={radialBar(p, F.x, F.y, z + 0.8, a, major ? 34 : 37, 41, major ? 1.6 : 0.8)}
          fill="#D9E9F7" opacity={major ? 0.9 : 0.55}/>;
      })}
      <text x={p(0, -112, z + 1).x} y={p(0, -112, z + 1).y} textAnchor="middle" fill="#E3F1FF"
        fontFamily="'Fredoka', 'Arial Rounded MT Bold', 'Nunito', sans-serif" fontWeight="700" fontSize={21 * scale}
        letterSpacing={4.5 * scale}>MÉCANIQUE</text>
      <text x={p(0, -86, z + 1).x} y={p(0, -86, z + 1).y} textAnchor="middle" fill="#9EC4E5"
        fontFamily="'Fredoka', 'Arial Rounded MT Bold', 'Nunito', sans-serif" fontWeight="600" fontSize={10.5 * scale}
        letterSpacing={3 * scale}>MECHANICAL · 15 JEWELS</text>
    </g>
  );
}

function Hands({ p, state, z }: { p: Project; state: WatchState; z: number }) {
  const scale = screenScale(p, 0, 0, z);
  const hour = handPolygon(p, C.x, C.y, z, state.hourDeg, 114, 8.2 * scale);
  const minute = handPolygon(p, C.x, C.y, z, state.minuteDeg, 168, 6.4 * scale);
  const second = handPolygon(p, F.x, F.y, z, state.secondDeg, 36, 2.5 * scale);
  const cCap = p(C.x, C.y, z + 1);
  const fCap = p(F.x, F.y, z + 1);
  return (
    <g data-part="hands" data-hour={state.hourDeg.toFixed(4)} data-minute={state.minuteDeg.toFixed(4)}
      data-second={state.secondDeg.toFixed(4)} opacity={state.handsOpacity}>
      <g transform="translate(7 10)" opacity=".32">
        <path d={hour} fill="#020A14"/><path d={minute} fill="#020A14"/><path d={second} fill="#020A14"/>
      </g>
      <path data-part="hour-hand" d={hour} fill="url(#goldHand)" stroke={ink} strokeWidth={2.4 * scale} strokeLinejoin="round"/>
      <path data-part="minute-hand" d={minute} fill="url(#steelHand)" stroke={ink} strokeWidth={2.4 * scale} strokeLinejoin="round"/>
      <path data-part="second-hand" d={second} fill="#45A9FF" stroke={ink} strokeWidth={1.8 * scale} strokeLinejoin="round"/>
      <path d={radialBar(p, C.x, C.y, z + 1.4, state.hourDeg - 90, 28, 84, 1.5 * scale)} fill="#FFF7E0" opacity=".9"/>
      <path d={radialBar(p, C.x, C.y, z + 1.4, state.minuteDeg - 90, 26, 124, 1.3 * scale)} fill="#F4FBFF" opacity=".9"/>
      <circle cx={cCap.x} cy={cCap.y} r={10.5 * scale} fill="url(#goldFace)" stroke={ink} strokeWidth={2.4 * scale}/>
      <circle cx={cCap.x - 2 * scale} cy={cCap.y - 2.4 * scale} r={3 * scale} fill="#FFF4D2" opacity=".9"/>
      <circle cx={fCap.x} cy={fCap.y} r={6 * scale} fill="url(#steelFace)" stroke={ink} strokeWidth={2 * scale}/>
      <circle data-part="seconds-staff-cap" cx={fCap.x} cy={fCap.y} r={2.2 * scale} fill="#E54858"/>
    </g>
  );
}

function TopAssembly({ p, state }: { p: Project; state: WatchState }) {
  const z = layerZ(7, state.explode);
  const scale = screenScale(p, 0, 0, z);
  const dialOpacity = state.topOpacity;
  const handsOpacity = state.handsOpacity;
  if (dialOpacity <= 0.004 && handsOpacity <= 0.004) return null;
  const lift = smooth(state.lidLift);
  const crystalZ = z + 14;
  const glint = [p(-175, -95, crystalZ), p(-58, -150, crystalZ), p(-122, 132, crystalZ), p(-205, 70, crystalZ)];
  const glassTint = clamp(dialOpacity + 0.22 * handsOpacity);
  const topZ = z + 3.2;
  return (
    <>
      {handsOpacity > 0.004 && (
        <g data-part="hand-arbors" opacity={handsOpacity}>
          {rod(p, C, layerZ(1, state.explode) - 4, C, topZ, 9)}
          {rod(p, F, layerZ(3, state.explode) - 4, F, topZ, 8)}
        </g>
      )}
      {dialOpacity > 0.004 && (
        <g data-part="dial-crystal" opacity={dialOpacity} transform={`translate(0 ${-420 * lift})`}>
          <DialFace p={p} state={state} z={z}/>
          <path d={closed(loop(p, 0, 0, crystalZ, 231, 64))} fill="url(#crystalGlass)" fillOpacity={0.3 * glassTint}
            stroke="#EAF8FF" strokeWidth={2.6 * scale}/>
          <path d={closed(glint)} fill="#FFFFFF" opacity=".10"/>
          <path d={path(arc(p, 0, 0, crystalZ + 0.5, 214, Math.PI * 1.06, Math.PI * 1.28, 16))} fill="none"
            stroke="white" strokeWidth={7 * scale} strokeLinecap="round" opacity=".55"/>
          <path d={path(arc(p, 0, 0, crystalZ + 0.5, 214, Math.PI * 1.31, Math.PI * 1.35, 6))} fill="none"
            stroke="white" strokeWidth={7 * scale} strokeLinecap="round" opacity=".38"/>
          <path d={path(arc(p, 0, 0, crystalZ + 0.5, 208, Math.PI * 0.08, Math.PI * 0.32, 14))} fill="none"
            stroke="#DFF4FF" strokeWidth={3.2 * scale} strokeLinecap="round" opacity=".36"/>
        </g>
      )}
      {handsOpacity > 0.004 && (
        <g data-part="chapter-ring" opacity={handsOpacity}>
          <Ring p={p} camera={state.camera} cx={0} cy={0} zFront={z + 1.2} zBack={z + 0.2} rOuter={228}
            rInner={192} faceFill="rgba(8,28,48,0.42)" sideFill="#6987A3" sideDark="#31485F" edge="#D7E9F8" n={64}/>
          {Array.from({ length: 12 }, (_, i) => {
            const a = i * 30 - 90;
            const major = i % 3 === 0;
            return <g key={i}>
              <path d={radialBar(p, 0, 0, z + 1.6, a, major ? 176 : 180, major ? 204 : 199, major ? 7.2 : 4.2)}
                fill={major ? "url(#goldHand)" : "url(#steelFace)"} stroke={ink} strokeWidth={1.5 * scale} strokeLinejoin="round"/>
            </g>;
          })}
          {Array.from({ length: 60 }, (_, i) => {
            if (i % 5 === 0) return null;
            return <path key={i} d={radialBar(p, 0, 0, z + 1.6, i * 6 - 90, 187, 198, 1.25)} fill="#D6E8F7" opacity=".82"/>;
          })}
          <path d={closed(loop(p, F.x, F.y, z + 2.2, 45, 40))} fill="none" stroke="#DCEBF8" strokeWidth={2.2 * scale}
            opacity=".9"/>
        </g>
      )}
      {handsOpacity > 0.004 && <Hands p={p} state={state} z={z + 3.2}/>}
    </>
  );
}

// --- Stage, labels and film -------------------------------------------------------
function Backdrop({ p }: { p: Project }) {
  const base = p(0, 0, -40);
  return (
    <g>
      <defs>
        <radialGradient id="stageGlow" cx="50%" cy="46%" r="62%">
          <stop stopColor="#1B456E"/><stop offset=".45" stopColor="#0E2743"/><stop offset="1" stopColor="#06101D"/>
        </radialGradient>
        <radialGradient id="dialFace" cx="46%" cy="38%" r="70%">
          <stop stopColor="#2D73AE"/><stop offset=".42" stopColor="#13416E"/><stop offset=".82" stopColor="#0A2645"/>
          <stop offset="1" stopColor="#06192E"/>
        </radialGradient>
        <linearGradient id="dialRim" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#F4E3B0"/><stop offset=".5" stopColor="#C99A45"/><stop offset="1" stopColor="#6D4B16"/>
        </linearGradient>
        <linearGradient id="plateFace" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#355C82"/><stop offset=".45" stopColor="#1B3A5A"/><stop offset="1" stopColor="#0B2138"/>
        </linearGradient>
        <linearGradient id="plateEdge" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#1B3B5B"/><stop offset="1" stopColor="#071728"/>
        </linearGradient>
        <linearGradient id="goldFace" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#FFF0B0"/><stop offset=".42" stopColor="#EDBB4A"/><stop offset=".8" stopColor="#C98C22"/>
          <stop offset="1" stopColor="#9A6813"/>
        </linearGradient>
        <linearGradient id="steelFace" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#FFFFFF"/><stop offset=".38" stopColor="#C7D8E9"/><stop offset=".78" stopColor="#8EA6BF"/>
          <stop offset="1" stopColor="#637C97"/>
        </linearGradient>
        <linearGradient id="blueFace" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#A7DBFF"/><stop offset=".4" stopColor="#4B9BE2"/><stop offset=".8" stopColor="#2466A5"/>
          <stop offset="1" stopColor="#123F6B"/>
        </linearGradient>
        <radialGradient id="springWell" cx="42%" cy="36%" r="72%">
          <stop stopColor="#123B64"/><stop offset=".62" stopColor="#0A223C"/><stop offset="1" stopColor="#061525"/>
        </radialGradient>
        <linearGradient id="bezelFace" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#FFFFFF"/><stop offset=".22" stopColor="#C9D9EA"/><stop offset=".5" stopColor="#7B96B2"/>
          <stop offset=".72" stopColor="#DCE9F6"/><stop offset="1" stopColor="#6F8AA6"/>
        </linearGradient>
        <linearGradient id="crownFace" x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#5E7893"/><stop offset=".35" stopColor="#D5E5F4"/><stop offset=".62" stopColor="#91A9C1"/>
          <stop offset="1" stopColor="#3D566F"/>
        </linearGradient>
        <linearGradient id="strap" x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#081A2D"/><stop offset=".5" stopColor="#173552"/><stop offset="1" stopColor="#081A2D"/>
        </linearGradient>
        <linearGradient id="goldHand" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#FFF3C4"/><stop offset=".5" stopColor="#EBC15C"/><stop offset="1" stopColor="#B47C1D"/>
        </linearGradient>
        <linearGradient id="steelHand" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#FFFFFF"/><stop offset=".5" stopColor="#D7E6F4"/><stop offset="1" stopColor="#89A3BE"/>
        </linearGradient>
        <radialGradient id="crystalGlass" cx="35%" cy="30%" r="80%">
          <stop stopColor="#FFFFFF" stopOpacity=".55"/><stop offset=".32" stopColor="#B7E6FF" stopOpacity=".18"/>
          <stop offset=".72" stopColor="#5CA8E0" stopOpacity=".08"/><stop offset="1" stopColor="#FFFFFF" stopOpacity=".24"/>
        </radialGradient>
        <filter id="softBlur"><feGaussianBlur stdDeviation="9"/></filter>
        <filter id="bigBlur" x="-40%" y="-80%" width="180%" height="260%"><feGaussianBlur stdDeviation="24"/></filter>
      </defs>
      <rect width="1080" height="1920" fill="url(#stageGlow)"/>
      {[330, 470, 630].map((r, i) => (
        <circle key={r} cx="540" cy={base.y - 20} r={r} fill="none" stroke="#73B8EE" strokeWidth="1.4"
          opacity={0.13 - i * 0.03}/>
      ))}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path key={i} d={`M0 ${250 + i * 235} H1080`} stroke="#8BC5F0" strokeWidth="1" opacity=".035"/>
      ))}
      <ellipse cx={p(0, 0, -45).x} cy={p(0, 250, -45).y} rx={292 * screenScale(p, 0, 0, -45)}
        ry={46 * screenScale(p, 0, 0, -45)} fill="#020812" opacity=".55" filter="url(#bigBlur)"/>
    </g>
  );
}

function chipWidth(text: string, fontSize = 26) {
  return Math.max(210, text.length * fontSize * 0.61 + 74);
}

function TopChip({ text, y = 126, accent = "#59C7FF", opacity = 1, dataPart }: {
  text: string; y?: number; accent?: string; opacity?: number; dataPart?: string;
}) {
  const w = chipWidth(text);
  return (
    <g data-part={dataPart} opacity={opacity} transform={`translate(540 ${y})`}>
      <rect x={-w / 2} y={-28} width={w} height={56} rx={28} fill="#081A2E" fillOpacity=".88" stroke="#3C78AA"
        strokeWidth="2"/>
      <circle cx={-w / 2 + 32} cy="0" r="7" fill={accent}/>
      <text x={-w / 2 + 52} y="9" fill="#E8F5FF" fontFamily="'Fredoka', 'Arial Rounded MT Bold', 'Nunito', sans-serif"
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
      {anchor && <path d={path([{ x, y: y + 18 }, anchor])} stroke={color} strokeWidth="2.2" strokeDasharray="5 5"
        opacity=".8"/>}
      {anchor && <circle cx={anchor.x} cy={anchor.y} r="5" fill={color} stroke="#06101D" strokeWidth="2"/>}
      <g transform={`translate(${x} ${y})`}>
        <rect x={-w / 2} y="-19" width={w} height="38" rx="19" fill="#07192C" fillOpacity=".9" stroke={color}
          strokeWidth="1.8"/>
        <text x="0" y="7" textAnchor="middle" fill="#EAF6FF"
          fontFamily="'Fredoka', 'Arial Rounded MT Bold', 'Nunito', sans-serif" fontWeight="700" fontSize="21"
          letterSpacing="1">{text}</text>
      </g>
    </g>
  );
}

export function MechanicalWatch({ state, caption }: { state: WatchState; caption?: string }) {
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
    <svg width="100%" height="100%" viewBox="0 0 1080 1920" style={{ background: "#06101D" }}>
      <Backdrop p={p}/>
      <Case p={p} state={state}/>
      <Stem p={p} state={state}/>
      <Baseplate p={p} state={state}/>
      <BarrelLayer p={p} state={state}/>
      <GoingTrain p={p} state={state}/>
      <Escapement p={p} state={state}/>
      <TopAssembly p={p} state={state}/>

      <TopChip text={state.tag} opacity={state.tagOpacity}/>
      {["inside", "hands", "precision"].includes(state.phase) && state.tagOpacity > 0.01 && (
        <g data-part="digital-time" opacity={state.tagOpacity}>
          <rect x="418" y="166" width="244" height="40" rx="20" fill="#071A2D" fillOpacity=".82" stroke="#2E5D86"
            strokeWidth="1.6"/>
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
          <text x="378" y="203" fill="#FFF2D4" fontFamily="'Fredoka', 'Arial Rounded MT Bold', 'Nunito', sans-serif"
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
            const label = (anchor: Point, dx: number, dy: number): { x: number; y: number } => ({
              x: Math.min(900, Math.max(180, anchor.x + dx)),
              y: Math.min(1440, Math.max(240, anchor.y + dy)),
            });
            const cLab = label(cp, -150, -112);
            const t2Lab = label(tp2, 150, 96);
            const t3Lab = label(tp3, -150, -112);
            const fLab = label(fp, 150, 90);
            const cAt = { x: cp.x, y: cp.y }, t2At = { x: tp2.x, y: tp2.y };
            const t3At = { x: tp3.x, y: tp3.y }, fAt = { x: fp.x, y: fp.y };
            return (
              <>
                {p1 > 0.01 && (
                  <>
                    <Callout x={cLab.x} y={cLab.y} text="30T WHEEL" opacity={p1} anchor={cAt}/>
                    <Callout x={t2Lab.x} y={t2Lab.y} text="12T PINION" color="#FFCB6B" opacity={p1} anchor={t2At}/>
                  </>
                )}
                {p2 > 0.01 && (
                  <>
                    <Callout x={t3Lab.x} y={t3Lab.y} text="30T WHEEL" opacity={p2} anchor={t3At}/>
                    <Callout x={fLab.x} y={fLab.y} text="12T PINION" color="#FFCB6B" opacity={p2} anchor={fAt}/>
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
