// Reusable GPU-native geometry helpers promoted from the approved productions.
// All helpers operate on the existing zero-dependency MeshBuilder.

import {
  MeshBuilder,
  WHITE,
  type P2,
  type P3,
  type RGBA,
} from "./engine";

export const DEG = Math.PI / 180;

export function loopPoints(cx: number, cy: number, z: number, r: number, n = 56): P3[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, z };
  });
}

export function arcPoints(
  cx: number,
  cy: number,
  z: number,
  r: number,
  from: number,
  to: number,
  n = 18,
): P3[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, z };
  });
}

export function spiralPoints(
  cx: number,
  cy: number,
  z: number,
  r0: number,
  r1: number,
  turns: number,
  rotDeg: number,
  breath = 0,
): P3[] {
  const n = Math.round(300 * turns);
  const rot = rotDeg * DEG + breath * 0.25;
  const pts: P3[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const a = rot + u * turns * Math.PI * 2;
    const r = r0 + (r1 - r0) * Math.pow(u, 0.92) * (1 + 0.09 * breath * u);
    pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), z });
  }
  return pts;
}

export function roundedRectPoints(
  cx: number,
  cy: number,
  w: number,
  h: number,
  r: number,
  n = 5,
): P2[] {
  const pts: P2[] = [];
  const x0 = cx - w / 2;
  const y0 = cy - h / 2;
  const x1 = cx + w / 2;
  const y1 = cy + h / 2;
  const corners = [
    { x: x1 - r, y: y0 + r, a0: -Math.PI / 2, a1: 0 },
    { x: x1 - r, y: y1 - r, a0: 0, a1: Math.PI / 2 },
    { x: x0 + r, y: y1 - r, a0: Math.PI / 2, a1: Math.PI },
    { x: x0 + r, y: y0 + r, a0: Math.PI, a1: Math.PI * 1.5 },
  ];
  for (const c of corners) {
    for (let i = 0; i <= n; i++) {
      const a = c.a0 + ((c.a1 - c.a0) * i) / n;
      pts.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r });
    }
  }
  return pts;
}

export type GearProfileOptions = {
  pressureAngleDeg?: number;
  addendumFactor?: number;
  dedendumFactor?: number;
  samplesPerTooth?: number;
};

// Standard involute-like gear outline. Shared by SVG and WebGL2 scenes.
export function gearProfile(
  teeth: number,
  module: number,
  rotationDeg = 0,
  cx = 0,
  cy = 0,
  options: GearProfileOptions = {},
): P2[] {
  const pitchR = (module * teeth) / 2;
  const addendum = module * (options.addendumFactor ?? 1.0);
  const dedendum = module * (options.dedendumFactor ?? 1.25);
  const outerR = pitchR + addendum;
  const rootR = Math.max(module * 0.5, pitchR - dedendum);
  const pressure = (options.pressureAngleDeg ?? 20) * DEG;
  const baseR = pitchR * Math.cos(pressure);
  const perTooth = options.samplesPerTooth ?? 12;
  const toothPitch = (Math.PI * 2) / teeth;
  const rot = rotationDeg * DEG;
  const pts: P2[] = [];
  for (let t = 0; t < teeth; t++) {
    for (let i = 0; i < perTooth; i++) {
      const u = i / perTooth;
      const angle = rot + t * toothPitch + u * toothPitch;
      let r: number;
      if (u < 0.12) r = rootR + (pitchR - rootR) * (u / 0.12);
      else if (u < 0.5) {
        const v = (u - 0.12) / 0.38;
        r = pitchR + addendum * Math.sin((v * Math.PI) / 2);
      } else if (u < 0.88) {
        const v = (u - 0.5) / 0.38;
        r = outerR - (outerR - pitchR) * Math.sin((v * Math.PI) / 2);
      } else {
        const v = (u - 0.88) / 0.12;
        r = pitchR - (pitchR - rootR) * v;
      }
      const minR = Math.max(rootR, Math.min(r, outerR, baseR === 0 ? outerR : outerR));
      pts.push({ x: cx + Math.cos(angle) * minR, y: cy + Math.sin(angle) * minR });
    }
  }
  return pts;
}

export function addExtrudedSides(
  builder: MeshBuilder,
  points: P2[],
  zFront: number,
  zBack: number,
  color: RGBA,
  cx = 0,
  cy = 0,
): void {
  const n = points.length;
  if (n < 2) return;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = points[i];
    const b = points[j];
    const a0 = builder.vertex(a.x + cx, a.y + cy, zFront, 0, 0, color);
    const b0 = builder.vertex(b.x + cx, b.y + cy, zFront, 0, 0, color);
    const b1 = builder.vertex(b.x + cx, b.y + cy, zBack, 0, 0, color);
    const a1 = builder.vertex(a.x + cx, a.y + cy, zBack, 0, 0, color);
    builder.quadIdx(a0, b0, b1, a1);
  }
}

// Extruded polygon with front face, optional side wall and textured front.
export function addExtrudedPolygon(
  builder: MeshBuilder,
  points: P2[],
  zFront: number,
  zBack: number,
  color: RGBA,
  sideColor?: RGBA,
): void {
  if (sideColor) addExtrudedSides(builder, points, zFront, zBack, sideColor);
  builder.addPolygon(points, zFront, color, true);
}

export function addGearMesh(
  builder: MeshBuilder,
  options: {
    teeth: number;
    module: number;
    rotationDeg?: number;
    cx?: number;
    cy?: number;
    z?: number;
    depth?: number;
    color: RGBA;
    sideColor?: RGBA;
  },
): P2[] {
  const cx = options.cx ?? 0;
  const cy = options.cy ?? 0;
  const z = options.z ?? 0;
  const depth = options.depth ?? 6;
  const profile = gearProfile(options.teeth, options.module, options.rotationDeg ?? 0, cx, cy);
  if (options.sideColor) {
    addExtrudedSides(builder, profile, z, z - depth, options.sideColor, cx, cy);
  }
  builder.addPolygon(profile, z, options.color, true);
  return profile;
}

// Mechanical shaft or arbor with a cylindrical screen-space silhouette.
export function addShaft(
  builder: MeshBuilder,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  radius: number,
  color: RGBA,
): void {
  const pts: P3[] = [];
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, z: z0 + (z1 - z0) * t });
  }
  builder.addRibbon(pts, radius * 2, color, false, true);
}

export function addHub(
  builder: MeshBuilder,
  cx: number,
  cy: number,
  z: number,
  radius: number,
  color: RGBA,
  boreRadius = radius * 0.28,
  boreColor?: RGBA,
): void {
  builder.addDisk(cx, cy, z, radius, radius, 32, color, true);
  if (boreRadius > 0) {
    builder.addDisk(cx, cy, z + 0.4, boreRadius, boreRadius, 20, boreColor ?? color, false);
  }
}

// Contact anchor: maps world coordinates to screen coordinates for overlays.
export function contactAnchor<T extends { x: number; y: number }>(
  project: (x: number, y: number, z: number) => T,
  x: number,
  y: number,
  z: number,
): T {
  return project(x, y, z);
}

// Liquid-level helper shared by tank / gauge scenes.
export function liquidLevel(input: {
  bottom: number;
  top: number;
  fill: number;
}): number {
  const t = Math.max(0, Math.min(1, input.fill));
  return input.bottom + (input.top - input.bottom) * t;
}

// Rotation relationship between meshed gears: driven gear turns the opposite
// way proportional to the tooth ratio.
export function meshedGearAngle(input: {
  driverAngleDeg: number;
  driverTeeth: number;
  drivenTeeth: number;
  phaseOffsetDeg?: number;
}): number {
  const ratio = input.driverTeeth / Math.max(1, input.drivenTeeth);
  return -input.driverAngleDeg * ratio + (input.phaseOffsetDeg ?? 0);
}

export function buildSolidMesh(
  build: (builder: MeshBuilder) => void,
): MeshBuilder {
  const builder = new MeshBuilder();
  build(builder);
  return builder;
}

export { WHITE };
