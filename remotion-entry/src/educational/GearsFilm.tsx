// Adapted from the approved external asset "Opus Gears" (Opus Motion Library,
// © 2026 Govindu Sasanka, MIT; ./external/LICENSES/opus-motion-library-MIT.txt).
// The imported component paints its own paper/line scene, pop-in and envelope;
// this version reuses its parent/child layout and tooth phase-lock relation
// inside the Window Gauge workbench, with a machined tooth profile, visible
// extrusion, coaxial lifting drum, rope and load.
import { path, type Point } from "./contact";
import {
  ADDENDUM, BENCH_Y, BLUE, BLUE_PITCH_RADIUS, BLUE_TEETH, DEG, DRUM_DEPTH, DRUM_RADIUS, DRUM_Z,
  DUO_CAMERA, GEAR_DEPTH, GEAR_Z, MODULE, ORANGE, ORANGE_PITCH_RADIUS, ORANGE_TEETH, WEIGHT_HEIGHT,
  WEIGHT_WIDTH, gearProfile, rotateProfile, type GearState,
} from "./gears";
import { projector, type Camera } from "./state";
import { ink } from "./Workbench";

type Project = ReturnType<typeof projector>;

const closed = (points: readonly Point[]) => path(points) + "Z";
const clamp = (t: number, min = 0, max = 1) => Math.min(max, Math.max(min, t));
const smooth = (t: number) => t * t * (3 - 2 * t);

const loop = (project: Project, cx: number, cy: number, z: number, r: number, n = 44): Point[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return project(cx + r * Math.cos(a), cy + r * Math.sin(a), z);
  });

const arc = (project: Project, cx: number, cy: number, z: number, r: number,
  from: number, to: number, segments = 18): Point[] =>
  Array.from({ length: segments + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / segments;
    return project(cx + r * Math.cos(a), cy + r * Math.sin(a), z);
  });

function faces(project: Project, left: number, right: number, top: number, bottom: number,
  back: number, front: number) {
  return {
    top: closed([project(left, top, back), project(right, top, back),
      project(right, top, front), project(left, top, front)]),
    side: closed([project(right, top, front), project(right, top, back),
      project(right, bottom, back), project(right, bottom, front)]),
    front: closed([project(left, top, front), project(right, top, front),
      project(right, bottom, front), project(left, bottom, front)]),
  };
}

type GearPalette = Readonly<{
  main: string; light: string; edge: string; dark: string; side: string; sideDark: string;
  pocket: string; hub: string; ring: string;
}>;

const BLUE_PALETTE: GearPalette = {
  main: "#2F91EA", light: "#7BC7FF", edge: "#1D6CC0", dark: "#0D3B70", side: "#155696",
  sideDark: "#0B355F", pocket: "#123F72", hub: "#43A6F5", ring: "#A9DCFF",
};
const ORANGE_PALETTE: GearPalette = {
  main: "#F58B24", light: "#FFC16C", edge: "#DC6F12", dark: "#77300A", side: "#AA4C0E",
  sideDark: "#6E2D07", pocket: "#873B0A", hub: "#FFA23D", ring: "#FFD79E",
};

function Gear({ project, camera, dataPart, cx, cy, teeth, rotationDeg, palette, gradientId }: {
  project: Project; camera: Camera; dataPart: string; cx: number; cy: number; teeth: number;
  rotationDeg: number; palette: GearPalette; gradientId: string;
}) {
  const radius = (MODULE * teeth) / 2;
  const frontZ = GEAR_Z + GEAR_DEPTH / 2;
  const backZ = GEAR_Z - GEAR_DEPTH / 2;
  const world = rotateProfile(gearProfile(teeth), rotationDeg, cx, cy);
  const front = world.map((pt) => project(pt.x, pt.y, frontZ));
  const back = world.map((pt) => project(pt.x, pt.y, backZ));
  const yawSin = Math.sin(camera.yaw), yawCos = Math.cos(camera.yaw), pitchUp = Math.sin(camera.pitch);
  const sides: { d: string; fill: string }[] = [];
  for (let i = 0; i < world.length; i++) {
    const j = (i + 1) % world.length;
    const dx = world[j].x - world[i].x, dy = world[j].y - world[i].y;
    const length = Math.hypot(dx, dy);
    if (!(length > 0)) continue;
    const nx = dy / length, ny = -dx / length;
    if (nx * yawSin - ny * yawCos * pitchUp <= 0.0001) continue;
    sides.push({
      d: closed([front[i], front[j], back[j], back[i]]),
      fill: nx * 0.6 - ny * 0.8 > 0 ? palette.side : palette.sideDark,
    });
  }

  const frontCenter = project(cx, cy, frontZ);
  const scale = Math.abs(project(cx + 100, cy, frontZ).x - frontCenter.x) / 100;
  const pocketCount = teeth >= 24 ? 6 : 4;
  const pocketRadius = radius * (teeth >= 24 ? 0.15 : 0.16);
  const pocketOrbit = radius * (teeth >= 24 ? 0.53 : 0.50);
  const pocketOffset = teeth >= 24 ? Math.PI / 6 : Math.PI / 4;
  const pockets = Array.from({ length: pocketCount }, (_, k) => {
    const a = rotationDeg * DEG + pocketOffset + (k / pocketCount) * Math.PI * 2;
    return closed(loop(project, cx + pocketOrbit * Math.cos(a), cy + pocketOrbit * Math.sin(a),
      frontZ, pocketRadius, 28));
  });
  const markerAngle = rotationDeg * DEG;
  const markerRadius = radius * 0.71;
  const marker = project(cx + markerRadius * Math.cos(markerAngle), cy + markerRadius * Math.sin(markerAngle), frontZ);
  const markerR = (teeth >= 24 ? 12 : 7) * scale;
  const hubRadius = teeth >= 24 ? 46 : 22;
  const hubFrontZ = frontZ + 8;
  const boltRadius = hubRadius * 0.27;

  return (
    <g data-part={dataPart} data-teeth={teeth} data-angle={rotationDeg.toFixed(4)}>
      {sides.map((side, i) => (
        <path key={i} d={side.d} fill={side.fill} stroke={palette.sideDark} strokeWidth="0.9" strokeLinejoin="round"/>
      ))}
      <path data-part={`${dataPart}-face`} d={closed(front)} fill={`url(#${gradientId})`}
        stroke={ink} strokeWidth="3.4" strokeLinejoin="round"/>
      <path d={closed(loop(project, cx, cy, frontZ, radius * 0.80, 56))} fill="none"
        stroke={palette.light} strokeWidth="2.4" opacity=".62"/>
      <path d={closed(loop(project, cx, cy, frontZ, radius * 0.885, 56))} fill="none"
        stroke={palette.dark} strokeWidth="1.6" opacity=".28"/>
      {pockets.map((pocket, i) => (
        <g key={i}>
          <path d={pocket} fill={palette.pocket} stroke={ink} strokeWidth="2.2"/>
          <path d={closed(loop(project,
            cx + pocketOrbit * Math.cos(rotationDeg * DEG + pocketOffset + (i / pocketCount) * Math.PI * 2),
            cy + pocketOrbit * Math.sin(rotationDeg * DEG + pocketOffset + (i / pocketCount) * Math.PI * 2),
            frontZ, pocketRadius * 0.72, 24))} fill="none" stroke={palette.ring} strokeWidth="2"
            opacity=".28"/>
        </g>
      ))}
      <path d={path(arc(project, cx, cy, frontZ, radius * 0.87, Math.PI * 1.12, Math.PI * 1.38))}
        fill="none" stroke="white" strokeWidth="4.5" strokeLinecap="round" opacity=".52"/>
      <path d={path(arc(project, cx, cy, frontZ, radius * 0.87, Math.PI * 1.42, Math.PI * 1.48))}
        fill="none" stroke="white" strokeWidth="4.5" strokeLinecap="round" opacity=".42"/>
      <circle data-part={`${dataPart}-marker`} cx={marker.x} cy={marker.y} r={markerR}
        fill="#FFF4D6" stroke={ink} strokeWidth="2.4"/>
      <path d={closed(loop(project, cx, cy, hubFrontZ - 7, hubRadius, 40))} fill={palette.sideDark}
        stroke={ink} strokeWidth="2.8"/>
      <path d={closed(loop(project, cx, cy, hubFrontZ, hubRadius, 40))} fill={`url(#${gradientId})`}
        stroke={ink} strokeWidth="3"/>
      <path d={closed(loop(project, cx, cy, hubFrontZ, hubRadius * 0.64, 32))} fill={palette.dark}
        stroke={ink} strokeWidth="2.2"/>
      <path d={closed(loop(project, cx, cy, hubFrontZ + 1, boltRadius, 24))} fill={palette.hub}
        stroke={ink} strokeWidth="2"/>
      <path d={path(arc(project, cx, cy, hubFrontZ, hubRadius * 0.86, Math.PI * 1.08, Math.PI * 1.48, 10))}
        fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" opacity=".58"/>
    </g>
  );
}

function Support({ project, x, wide }: { project: Project; x: number; wide: boolean }) {
  const left = x - 13, right = x + 13;
  const post = faces(project, left, right, -8, BENCH_Y, -52, -16);
  const footLeft = x - (wide ? 62 : 54), footRight = x + (wide ? 62 : 54);
  const foot = faces(project, footLeft, footRight, BENCH_Y - 22, BENCH_Y, -82, 26);
  const collar = faces(project, x - 20, x + 20, 198, 216, -46, -8);
  return (
    <g data-part="support" stroke={ink} strokeWidth="2.6" strokeLinejoin="round">
      <path d={post.side} fill="#12384A"/>
      <path d={post.front} fill="#1E5369"/>
      <path d={path([project(left + 5, 0, -16), project(left + 5, 420, -16)])} stroke="#58A2B4"
        strokeWidth="2.2" opacity=".55" fill="none"/>
      <path d={foot.side} fill="#0F2E3D"/>
      <path d={foot.top} fill="#32798D"/>
      <path d={foot.front} fill="#174256"/>
      <path d={path([project(footLeft + 8, BENCH_Y - 22, 12), project(footRight - 10, BENCH_Y - 22, 12)])}
        stroke="#8BD3DB" strokeWidth="2" opacity=".48" fill="none"/>
      <path d={collar.side} fill="#0F2E3D"/>
      <path d={collar.top} fill="#4B93A6"/>
      <path d={collar.front} fill="#276176"/>
    </g>
  );
}

function Drum({ project, state }: { project: Project; state: GearState }) {
  const { x, y } = ORANGE;
  const frontZ = DRUM_Z + DRUM_DEPTH / 2;
  const backZ = DRUM_Z - DRUM_DEPTH / 2;
  const radii = [DRUM_RADIUS - 1.2, DRUM_RADIUS - 4.2, DRUM_RADIUS - 7.2, DRUM_RADIUS - 10.2];
  const wraps = radii.map((radius, i) => {
    const fraction = clamp(state.wrapping - i, 0, 1);
    if (fraction <= 0) return null;
    const from = -0.95, to = -0.95 + 1.9 * fraction;
    return <g key={i}>
      <path d={path(arc(project, x, y, frontZ + 1, radius, from, to, 20))} fill="none"
        stroke="#3B2508" strokeWidth="6.2" strokeLinecap="round"/>
      <path d={path(arc(project, x, y, frontZ + 1, radius, from, to, 20))} fill="none"
        stroke="#F4E4C3" strokeWidth="3.2" strokeLinecap="round"/>
    </g>;
  });
  const rotation = state.drivenDeg * DEG;
  const bolt = project(x + 33 * Math.cos(rotation - 0.6), y + 33 * Math.sin(rotation - 0.6), frontZ + 2);
  const scale = Math.abs(project(x + 50, y, frontZ).x - project(x, y, frontZ).x) / 50;
  return (
    <g data-part="drum" data-angle={state.drivenDeg.toFixed(4)}>
      <defs>
        <linearGradient id="gear-drum-face" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#FFE08A"/><stop offset=".45" stopColor="#F5BE4D"/><stop offset="1" stopColor="#D89B2B"/>
        </linearGradient>
      </defs>
      <path d={closed(loop(project, x, y, backZ, DRUM_RADIUS, 48))} fill="#7A4D12" stroke={ink} strokeWidth="3.2"/>
      <path d={closed(loop(project, x, y, frontZ, DRUM_RADIUS, 48))} fill="url(#gear-drum-face)"
        stroke={ink} strokeWidth="3.2"/>
      <path d={closed(loop(project, x, y, frontZ, DRUM_RADIUS * 0.78, 40))} fill="#7A4E13"
        stroke="#4D300B" strokeWidth="2.6"/>
      <path d={closed(loop(project, x, y, frontZ, DRUM_RADIUS * 0.36, 32))} fill="#F1B744"
        stroke="#4D300B" strokeWidth="2.4"/>
      <path d={closed(loop(project, x, y, frontZ + 1, DRUM_RADIUS * 0.12, 20))} fill="#5A390C"
        stroke={ink} strokeWidth="1.8"/>
      {wraps}
      <circle data-part="drum-bolt" cx={bolt.x} cy={bolt.y} r={4.2 * scale} fill="#5A390C"
        stroke={ink} strokeWidth="1.8"/>
      <path d={path(arc(project, x, y, frontZ, DRUM_RADIUS * 0.91, Math.PI * 1.1, Math.PI * 1.42, 10))}
        fill="none" stroke="white" strokeWidth="3.4" strokeLinecap="round" opacity=".62"/>
    </g>
  );
}

function Weight({ project, state }: { project: Project; state: GearState }) {
  const top = state.weightTop;
  const bottom = top + WEIGHT_HEIGHT;
  const x = ORANGE.x + DRUM_RADIUS;
  const zBack = 38, zFront = 60;
  const left = x - WEIGHT_WIDTH / 2, right = x + WEIGHT_WIDTH / 2;
  const body = faces(project, left, right, top, bottom, zBack, zFront);
  const ring = loop(project, x, top - 9, 49, 8.5, 24);
  const cap = faces(project, x - 14, x + 14, top - 4, top + 3, zBack + 4, zFront + 4);
  const label = project(x, top + 42, zFront);
  const topLeft = project(left + 7, top + 9, zFront + 0.5);
  const topRight = project(right - 7, top + 9, zFront + 0.5);
  return (
    <g data-part="weight">
      <defs>
        <linearGradient id="gear-weight-face" x1="0" y1="0" x2=".8" y2="1">
          <stop stopColor="#F46D4C"/><stop offset=".5" stopColor="#DD4A2C"/><stop offset="1" stopColor="#B6301B"/>
        </linearGradient>
      </defs>
      <path d={closed(ring)} fill="none" stroke={ink} strokeWidth="7"/>
      <path d={closed(ring)} fill="none" stroke="#D9E2E7" strokeWidth="3.2"/>
      <path d={cap.side} fill="#8A2415" stroke={ink} strokeWidth="2.6" strokeLinejoin="round"/>
      <path d={cap.top} fill="#FF9273" stroke={ink} strokeWidth="2.6" strokeLinejoin="round"/>
      <path d={cap.front} fill="#C23A22" stroke={ink} strokeWidth="2.6" strokeLinejoin="round"/>
      <path d={body.side} fill="#8F2516" stroke={ink} strokeWidth="3" strokeLinejoin="round"/>
      <path d={body.top} fill="#FF9A7B" stroke={ink} strokeWidth="3" strokeLinejoin="round"/>
      <path d={body.front} fill="url(#gear-weight-face)" stroke={ink} strokeWidth="3.2" strokeLinejoin="round"/>
      <path d={path([topLeft, topRight])} stroke="#FFD3C4" strokeWidth="4" strokeLinecap="round" opacity=".72"/>
      <path d={path([project(left + 9, bottom - 10, zFront + 0.5), project(right - 9, bottom - 10, zFront + 0.5)])}
        stroke="#7E1F12" strokeWidth="5" strokeLinecap="round" opacity=".55"/>
      <text x={label.x} y={label.y + 10} textAnchor="middle" fill="#FFF8F2"
        fontFamily="'Fredoka', 'Arial Rounded MT Bold', 'Nunito', 'Ubuntu Sans', 'DejaVu Sans', sans-serif"
        fontWeight="900" fontSize="27" letterSpacing="1.5">LOAD</text>
      {[[left + 10, top + 10], [right - 10, top + 10]].map(([bx, by], i) => {
        const pt = project(bx, by, zFront + 1);
        return <circle key={i} cx={pt.x} cy={pt.y} r="3.2" fill="#FFD7C9" stroke="#8C2919" strokeWidth="1.4" opacity=".8"/>;
      })}
    </g>
  );
}

function Tag({ x, y, label, width, color, opacity = 1 }: {
  x: number; y: number; label: string; width: number; color: string; opacity?: number;
}) {
  return (
    <g transform={`translate(${x} ${y})`} opacity={opacity}>
      <rect x={-width / 2} y={-27} width={width} height="54" rx="27" fill="#F8FCFC" stroke={ink} strokeWidth="3"/>
      <rect x={-width / 2 + 5} y={-22} width={width - 10} height="44" rx="22" fill="none" stroke={color}
        strokeWidth="2" opacity=".55"/>
      <circle cx={-width / 2 + 31} cy="0" r="9" fill={color} stroke={ink} strokeWidth="2.2"/>
      <text x={-width / 2 + 51} y="10" fill={ink} fontFamily="'Fredoka', 'Arial Rounded MT Bold', 'Nunito', 'Ubuntu Sans', 'DejaVu Sans', sans-serif"
        fontWeight="900" fontSize="28" letterSpacing=".3">{label}</text>
    </g>
  );
}

function RatioMeter({ state }: { state: GearState }) {
  const opacity = smooth(clamp(state.frame / 10));
  const full = 2 * Math.PI * 19;
  const left = 150, right = 560;
  return (
    <g data-part="ratio-meter" opacity={opacity}>
      <rect x="96" y="228" width="888" height="176" rx="30" fill="#0D2F43" fillOpacity=".93"
        stroke="#65C3D3" strokeWidth="2.6"/>
      <rect x="112" y="243" width="856" height="146" rx="22" fill="none" stroke="#3D8498" strokeWidth="1.6"
        opacity=".65"/>
      <text x={left} y="294" fill="#8FD3FF" fontFamily="'Fredoka', 'Arial Rounded MT Bold', 'Nunito', 'Ubuntu Sans', 'DejaVu Sans', sans-serif"
        fontWeight="900" fontSize="30">12T DRIVER</text>
      {[0, 1, 2].map((i) => {
        const fill = clamp(state.driverTurns - i, 0, 1);
        return <g key={i}>
          <circle cx={left + 22 + i * 56} cy="346" r="18" fill="#173C52" stroke="#8FD3FF" strokeWidth="3"/>
          <circle cx={left + 22 + i * 56} cy="346" r="12" fill="#4EA9F2" opacity={fill > 0 ? 0.35 + 0.65 * fill : 0}/>
          {fill >= 1 && <path d={`M${left + 13 + i * 56} 346 l6 7 l12 -14`} fill="none" stroke={ink}
            strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>}
        </g>;
      })}
      <text x="412" y="344" textAnchor="middle" fill="#F5FAFB" fontSize="52" fontWeight="800">→</text>
      <text x="412" y="388" textAnchor="middle" fill="#9FC5D2" fontSize="23" fontWeight="700"
        fontFamily="'Fredoka', 'Arial Rounded MT Bold', 'Nunito', 'Ubuntu Sans', 'DejaVu Sans', sans-serif">3 : 1</text>
      <text x={right} y="294" fill="#FFC47A" fontFamily="'Fredoka', 'Arial Rounded MT Bold', 'Nunito', 'Ubuntu Sans', 'DejaVu Sans', sans-serif"
        fontWeight="900" fontSize="30">36T DRIVEN</text>
      <circle cx={right + 24} cy="350" r="21" fill="#3E2C18" stroke="#FFC47A" strokeWidth="3"/>
      <circle cx={right + 24} cy="350" r="19" fill="none" stroke="#F5A53B" strokeWidth="7"
        strokeDasharray={`${full * state.drivenTurns} ${full}`} strokeLinecap="round"
        transform={`rotate(-90 ${right + 24} 350)`}/>
      {state.drivenTurns >= 1 && <path d={`M${right + 14} 350 l7 8 l14 -16`} fill="none" stroke="#FFF4D6"
        strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round"/>}
      <text x={right + 62} y="361" fill="#F5FAFB" fontFamily="'Fredoka', 'Arial Rounded MT Bold', 'Nunito', 'Ubuntu Sans', 'DejaVu Sans', sans-serif"
        fontWeight="900" fontSize="31">1 turn</text>
    </g>
  );
}

function groundShadow(project: Project, cx: number, z: number, rx: number, rz: number) {
  return closed(loop(project, cx, BENCH_Y - 2, z, 1, 28).map((_, i) => {
    const a = (i / 28) * Math.PI * 2;
    return project(cx + rx * Math.cos(a), BENCH_Y - 2, z + rz * Math.sin(a));
  }));
}

const DUO_PROJECT = projector(DUO_CAMERA);
const FRONT_Z = GEAR_Z + GEAR_DEPTH / 2;
const DUO_ORANGE_CENTER = DUO_PROJECT(ORANGE.x, ORANGE.y, FRONT_Z);
const DUO_ORANGE_TOP = DUO_ORANGE_CENTER.y - (DUO_PROJECT(ORANGE.x,
  ORANGE.y + ORANGE_PITCH_RADIUS + ADDENDUM, FRONT_Z).y - DUO_ORANGE_CENTER.y);
const MESH_TAG_Y = DUO_ORANGE_TOP - 76;

export function GearsFilm({ state }: { state: GearState }) {
  const project = projector(state.camera);
  const blueCenter = project(BLUE.x, BLUE.y, FRONT_Z);
  const orangeEntryCenter = project(state.orangeX, ORANGE.y, FRONT_Z);
  const blueOuterY = project(BLUE.x, BLUE.y + BLUE_PITCH_RADIUS + ADDENDUM, FRONT_Z).y - blueCenter.y;
  const heroTagY = blueCenter.y + blueOuterY + 62;
  const supportOpacity = state.phase === "spin" ? 0
    : state.phase === "mesh" ? smooth(clamp(state.frame / 18)) : 1;
  const meshTagOpacity = smooth(clamp((state.frame - 26) / 12));
  const ropeX = ORANGE.x + DRUM_RADIUS;
  const ropeZ = DRUM_Z + DRUM_DEPTH / 2 + 2;
  const ropeTop = project(ropeX, ORANGE.y, ropeZ);
  const ropeBottom = project(ropeX, state.weightTop - 16, ropeZ);
  const gearShadowBlue = groundShadow(project, BLUE.x, 22, 150, 108);
  const gearShadowOrange = groundShadow(project, ORANGE.x, 22, 220, 132);
  const weightShadowOpacity = Math.max(0.12, 0.4 - state.lift / 700);
  const weightShadowRadius = 94 - state.lift * 0.12;
  const weightShadowPath = groundShadow(project, ropeX, 48, weightShadowRadius, 34);

  return (
    <g>
      <defs>
        <linearGradient id="gear-blue-face" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor={BLUE_PALETTE.light}/><stop offset=".46" stopColor={BLUE_PALETTE.main}/>
          <stop offset="1" stopColor={BLUE_PALETTE.edge}/>
        </linearGradient>
        <linearGradient id="gear-orange-face" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor={ORANGE_PALETTE.light}/><stop offset=".46" stopColor={ORANGE_PALETTE.main}/>
          <stop offset="1" stopColor={ORANGE_PALETTE.edge}/>
        </linearGradient>
      </defs>

      <g fill="#082B3B" stroke="none">
        <path d={gearShadowBlue} opacity={0.36 * supportOpacity} filter="url(#edu-cast)"/>
        <path d={gearShadowOrange} opacity={0.38 * supportOpacity} filter="url(#edu-cast)"/>
        {state.liftVisible && <path d={weightShadowPath} opacity={weightShadowOpacity} filter="url(#edu-soft)"/>}
      </g>

      <g opacity={supportOpacity}>
        <Support project={project} x={BLUE.x} wide={false}/>
        <Support project={project} x={ORANGE.x} wide={true}/>
      </g>

      {state.drivenVisible && (
        <Gear project={project} camera={state.camera} dataPart="gear-orange" cx={state.orangeX} cy={ORANGE.y}
          teeth={ORANGE_TEETH} rotationDeg={state.drivenDeg} palette={ORANGE_PALETTE} gradientId="gear-orange-face"/>
      )}
      <Gear project={project} camera={state.camera} dataPart="gear-blue" cx={BLUE.x} cy={BLUE.y}
        teeth={BLUE_TEETH} rotationDeg={state.driverDeg} palette={BLUE_PALETTE} gradientId="gear-blue-face"/>

      {state.liftVisible && (
        <>
          <g data-part="rope">
            <path d={path([ropeTop, ropeBottom])} fill="none" stroke={ink} strokeWidth="8.5" strokeLinecap="round"/>
            <path d={path([ropeTop, ropeBottom])} fill="none" stroke="#F4E4C3" strokeWidth="4.6" strokeLinecap="round"/>
            <path d={path([ropeTop, ropeBottom])} fill="none" stroke="#B89C63" strokeWidth="1.4"
              strokeDasharray="7 8" strokeLinecap="round" opacity=".9"/>
          </g>
          <Drum project={project} state={state}/>
          <Weight project={project} state={state}/>
        </>
      )}

      {state.phase === "ratio" && <RatioMeter state={state}/>}

      {state.phase === "spin" && (
        <Tag x={blueCenter.x} y={heroTagY} label="12-TEETH BLUE GEAR" width={392} color={BLUE_PALETTE.main}/>
      )}
      {state.phase === "mesh" && (
        <>
          <Tag x={blueCenter.x} y={MESH_TAG_Y} label="12T DRIVER" width={214} color={BLUE_PALETTE.main}
            opacity={meshTagOpacity}/>
          <Tag x={orangeEntryCenter.x} y={MESH_TAG_Y} label="36T DRIVEN" width={226}
            color={ORANGE_PALETTE.main} opacity={meshTagOpacity}/>
        </>
      )}
    </g>
  );
}
