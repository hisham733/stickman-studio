// WebGL2 3D turbofan cutaway, exploded assembly, airflow and aircraft scenes.
// Uses the existing GLRenderer/MeshBuilder/DynamicMesh primitives with a
// deterministic painter-sorted triangle pipeline (no new engine, no deps).
import {
  type DynamicMesh,
  GLRenderer,
  type GradientSpec,
  type Mat4,
  MeshBuilder,
  mat4Identity,
  parseColor,
  projectorMatrix,
  type RGBA,
} from "../../studio/webgl/engine";
import type { Camera } from "../state";
import {
  AIRCRAFT_ENGINE_MOUNT,
  AIRCRAFT_ENGINE_MOUNT_FAR,
  BLADE_ROWS,
  type BladeRow,
  type BladeSection,
  BYPASS_EXIT_RGB,
  BYPASS_RGB,
  FAN,
  type ModuleId,
  SHELL_CUT_END_DEG,
  SHELL_CUT_START_DEG,
  type TurbofanState,
  type V3,
  aircraftWorldPoint,
  clamp,
  coreCowlOuterAt,
  coreFlowRgbAt,
  coreHubAt,
  coreTipAt,
  engineWorldPoint,
  flowPathU,
  flowSpeedAt,
  mix,
  mod,
  mountedEngineWorldPoint,
  nacelleInnerAt,
  nacelleOuterAt,
  projectLocal,
  spoolAngleAt,
  smooth,
} from "../turbofanMechanics";

type RGB = [number, number, number];

// ---------------------------------------------------------------------------
// Small vector helpers.
// ---------------------------------------------------------------------------
const scalar = (p: V3, k: number): V3 => ({ x: p.x * k, y: p.y * k, z: p.z * k });
const addV = (a: V3, b: V3): V3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const subV = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dotV = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
const crossV = (a: V3, b: V3): V3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const lenV = (a: V3) => Math.hypot(a.x, a.y, a.z);
const normV = (a: V3): V3 => {
  const l = lenV(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
const mixRgb = (a: RGB, b: RGB, t: number): RGB => [
  mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t),
];
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const linspace = (a: number, b: number, n: number): number[] => {
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(mix(a, b, i / (n - 1)));
  return out;
};
const rnd = (k: number) => {
  const v = Math.sin(k * 12.9898 + 4.1414) * 43758.5453;
  return v - Math.floor(v);
};

const LIGHT = normV({ x: -0.45, y: -0.72, z: 0.52 });
const FILL = normV({ x: 0.60, y: 0.35, z: 0.55 });

// ---------------------------------------------------------------------------
// Depth-sorted passes.
// ---------------------------------------------------------------------------
type TriItem = {
  ax: number; ay: number; az: number; bx: number; by: number; bz: number;
  cx: number; cy: number; cz: number;
  r0: number; g0: number; b0: number; r1: number; g1: number; b1: number;
  r2: number; g2: number; b2: number; a: number; w: number;
};

class TriPass {
  private items: TriItem[] = [];
  constructor(private readonly weight: (x: number, y: number, z: number) => number) {}
  add(p0: V3, p1: V3, p2: V3, c: RGB, alpha: number) {
    this.addGrad(p0, p1, p2, c, c, c, alpha);
  }
  addGrad(p0: V3, p1: V3, p2: V3, c0: RGB, c1: RGB, c2: RGB, alpha: number) {
    const w = this.weight((p0.x + p1.x + p2.x) / 3, (p0.y + p1.y + p2.y) / 3, (p0.z + p1.z + p2.z) / 3);
    this.items.push({
      ax: p0.x, ay: p0.y, az: p0.z, bx: p1.x, by: p1.y, bz: p1.z,
      cx: p2.x, cy: p2.y, cz: p2.z,
      r0: c0[0], g0: c0[1], b0: c0[2], r1: c1[0], g1: c1[1], b1: c1[2],
      r2: c2[0], g2: c2[1], b2: c2[2], a: alpha, w,
    });
  }
  build(): MeshBuilder {
    const b = new MeshBuilder();
    const sorted = this.items.slice().sort((p, q) => q.w - p.w);
    for (const t of sorted) {
      const i0 = b.vertex(t.ax, t.ay, t.az, 0, 0, [t.r0, t.g0, t.b0, t.a]);
      const i1 = b.vertex(t.bx, t.by, t.bz, 0, 0, [t.r1, t.g1, t.b1, t.a]);
      const i2 = b.vertex(t.cx, t.cy, t.cz, 0, 0, [t.r2, t.g2, t.b2, t.a]);
      b.tri(i0, i1, i2);
    }
    return b;
  }
}

type GlowItem = {
  c: V3; ax: V3; ay: V3; r: number; g: number; b: number; a: number; w: number;
};

class GlowPass {
  private items: GlowItem[] = [];
  constructor(private readonly weight: (x: number, y: number, z: number) => number) {}
  add(c: V3, ax: V3, ay: V3, color: RGB, alpha: number) {
    this.items.push({
      c, ax, ay, r: color[0], g: color[1], b: color[2], a: alpha,
      w: this.weight(c.x, c.y, c.z),
    });
  }
  build(): MeshBuilder {
    const b = new MeshBuilder();
    const sorted = this.items.slice().sort((p, q) => q.w - p.w);
    for (const t of sorted) {
      const col: RGBA = [t.r, t.g, t.b, t.a];
      const c = t.c, ax = t.ax, ay = t.ay;
      const p00 = { x: c.x - ax.x - ay.x, y: c.y - ax.y - ay.y, z: c.z - ax.z - ay.z };
      const p10 = { x: c.x + ax.x - ay.x, y: c.y + ax.y - ay.y, z: c.z + ax.z - ay.z };
      const p11 = { x: c.x + ax.x + ay.x, y: c.y + ax.y + ay.y, z: c.z + ax.z + ay.z };
      const p01 = { x: c.x - ax.x + ay.x, y: c.y - ax.y + ay.y, z: c.z - ax.z + ay.z };
      const i0 = b.vertex(p00.x, p00.y, p00.z, 0, 0, col);
      const i1 = b.vertex(p10.x, p10.y, p10.z, 1, 0, col);
      const i2 = b.vertex(p11.x, p11.y, p11.z, 1, 1, col);
      const i3 = b.vertex(p01.x, p01.y, p01.z, 0, 1, col);
      b.quadIdx(i0, i1, i2, i3);
    }
    return b;
  }
}

type AddOpts = { alpha?: number; emissive?: number; unlit?: boolean };

class FrameCtx {
  readonly camera: Camera;
  readonly view: V3;
  readonly right: V3;
  readonly up: V3;
  readonly weight: (x: number, y: number, z: number) => number;
  readonly main: TriPass;
  readonly trans: TriPass;
  readonly back: TriPass;
  readonly glowBack: GlowPass;
  readonly glowFx: GlowPass;

  constructor(camera: Camera) {
    this.camera = camera;
    const s = Math.sin(camera.yaw), c = Math.cos(camera.yaw);
    const upP = Math.sin(camera.pitch), flat = Math.cos(camera.pitch);
    this.view = normV({ x: flat * s, y: -upP, z: flat * c });
    this.right = { x: c, y: 0, z: -s };
    this.up = { x: upP * s, y: flat, z: upP * c };
    const tx = camera.targetX ?? 0;
    const ty = camera.targetY;
    this.weight = (x: number, y: number, z: number) => {
      const dx = x - tx, dy = y - ty;
      return 3600 - flat * (dx * s + (z + 90) * c) + upP * dy;
    };
    this.main = new TriPass(this.weight);
    this.trans = new TriPass(this.weight);
    this.back = new TriPass(this.weight);
    this.glowBack = new GlowPass(this.weight);
    this.glowFx = new GlowPass(this.weight);
  }

  shade(base: RGB, n: V3, emissive = 0): RGB {
    const nn = dotV(n, this.view) < 0 ? scalar(n, -1) : n;
    const dif = Math.max(0, dotV(nn, LIGHT));
    const fill = Math.max(0, dotV(nn, FILL));
    const half = normV(addV(LIGHT, this.view));
    const spec = Math.pow(Math.max(0, dotV(nn, half)), 18);
    let b = 0.28 + 0.66 * dif + 0.16 * fill;
    b = 1 + (b - 1) * (1 - emissive);
    const sp = spec * 0.42 * (1 - 0.5 * emissive);
    return [
      clamp01(base[0] * b + sp),
      clamp01(base[1] * b + sp),
      clamp01(base[2] * b + sp),
    ];
  }

  addTri(pass: TriPass, p0: V3, p1: V3, p2: V3, base: RGB, opts?: AddOpts) {
    const alpha = opts?.alpha ?? 1;
    if (opts?.unlit) {
      pass.add(p0, p1, p2, base, alpha);
      return;
    }
    const n = normV(crossV(subV(p1, p0), subV(p2, p0)));
    const c = this.shade(base, n, opts?.emissive ?? 0);
    pass.add(p0, p1, p2, c, alpha);
  }
  addQuad(pass: TriPass, p0: V3, p1: V3, p2: V3, p3: V3, base: RGB, opts?: AddOpts) {
    this.addTri(pass, p0, p1, p2, base, opts);
    this.addTri(pass, p0, p2, p3, base, opts);
  }
  addGlow(center: V3, radius: number, color: RGB, alpha: number, back = false) {
    if (alpha <= 0.003 || radius <= 0.01) return;
    const ax = scalar(this.right, radius);
    const ay = scalar(this.up, radius);
    (back ? this.glowBack : this.glowFx).add(center, ax, ay, color, alpha);
  }
  addGlowEllipse(center: V3, rx: number, ry: number, color: RGB, alpha: number, back = false) {
    if (alpha <= 0.003) return;
    const ax = scalar(this.right, rx);
    const ay = scalar(this.up, ry);
    (back ? this.glowBack : this.glowFx).add(center, ax, ay, color, alpha);
  }
  addStreak(center: V3, dir: V3, halfLen: number, halfWid: number, color: RGB, alpha: number, back = false) {
    if (alpha <= 0.003 || halfLen <= 0.01) return;
    const d = lenV(dir) > 1e-6 ? normV(dir) : this.right;
    const dx = dotV(d, this.right), dy = dotV(d, this.up);
    const l = Math.hypot(dx, dy);
    let ax: V3, ay: V3;
    if (l < 1e-5) {
      ax = scalar(this.right, halfLen);
      ay = scalar(this.up, halfWid);
    } else {
      ax = addV(scalar(this.right, (dx / l) * halfLen), scalar(this.up, (dy / l) * halfLen));
      ay = addV(scalar(this.right, (-dy / l) * halfWid), scalar(this.up, (dx / l) * halfWid));
    }
    (back ? this.glowBack : this.glowFx).add(center, ax, ay, color, alpha);
  }
}

type MapFn = (p: V3, module?: ModuleId) => V3;

class ModelBuilder {
  module: ModuleId | undefined = undefined;
  constructor(
    readonly ctx: FrameCtx,
    readonly map: MapFn,
    readonly scale = 1,
  ) {}
  private m(p: V3): V3 {
    return this.map(p, this.module);
  }
  tri(p0: V3, p1: V3, p2: V3, base: RGB, opts?: AddOpts, pass: "main" | "trans" = "main") {
    const target = pass === "main" ? this.ctx.main : this.ctx.trans;
    this.ctx.addTri(target, this.m(p0), this.m(p1), this.m(p2), base, opts);
  }
  quad(p0: V3, p1: V3, p2: V3, p3: V3, base: RGB, opts?: AddOpts, pass: "main" | "trans" = "main") {
    const target = pass === "main" ? this.ctx.main : this.ctx.trans;
    this.ctx.addQuad(target, this.m(p0), this.m(p1), this.m(p2), this.m(p3), base, opts);
  }
  glow(p: V3, radius: number, color: RGB, alpha: number, back = false) {
    this.ctx.addGlow(this.m(p), radius * this.scale, color, alpha, back);
  }
  streak(p: V3, dir: V3, halfLen: number, halfWid: number, color: RGB, alpha: number, back = false) {
    const a = this.m(p);
    const b = this.m(addV(p, dir));
    this.ctx.addStreak(a, subV(b, a), halfLen * this.scale, halfWid * this.scale, color, alpha, back);
  }
}

// ---------------------------------------------------------------------------
// Geometry primitives (engine-local / aircraft-local coordinates).
// ---------------------------------------------------------------------------
type GeoPass = "main" | "trans";

function addCylinder(
  mb: ModelBuilder,
  xs: number[],
  rAt: (x: number) => number,
  a0Deg: number,
  a1Deg: number,
  aSeg: number,
  colorAt: (x: number, aDeg: number) => RGB,
  opts: AddOpts & { pass?: GeoPass } = {},
) {
  const pass = opts.pass ?? "main";
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i], x1 = xs[i + 1];
    const r0 = rAt(x0), r1 = rAt(x1);
    for (let j = 0; j < aSeg; j++) {
      const aA = (a0Deg + ((a1Deg - a0Deg) * j) / aSeg) * (Math.PI / 180);
      const aB = (a0Deg + ((a1Deg - a0Deg) * (j + 1)) / aSeg) * (Math.PI / 180);
      const p00 = { x: x0, y: r0 * Math.sin(aA), z: r0 * Math.cos(aA) };
      const p01 = { x: x0, y: r0 * Math.sin(aB), z: r0 * Math.cos(aB) };
      const p10 = { x: x1, y: r1 * Math.sin(aA), z: r1 * Math.cos(aA) };
      const p11 = { x: x1, y: r1 * Math.sin(aB), z: r1 * Math.cos(aB) };
      const midA = a0Deg + ((a1Deg - a0Deg) * (j + 0.5)) / aSeg;
      const col = colorAt((x0 + x1) / 2, midA);
      mb.quad(p00, p01, p11, p10, col, opts, pass);
    }
  }
}

function addRevolve(
  mb: ModelBuilder,
  profile: readonly { x: number; r: number }[],
  a0Deg: number,
  a1Deg: number,
  aSeg: number,
  colorAt: (x: number, aDeg: number, r: number) => RGB,
  opts: AddOpts & { pass?: GeoPass } = {},
) {
  const pass = opts.pass ?? "main";
  for (let i = 0; i < profile.length - 1; i++) {
    const A = profile[i], B = profile[i + 1];
    for (let j = 0; j < aSeg; j++) {
      const aA = (a0Deg + ((a1Deg - a0Deg) * j) / aSeg) * (Math.PI / 180);
      const aB = (a0Deg + ((a1Deg - a0Deg) * (j + 1)) / aSeg) * (Math.PI / 180);
      const p00 = { x: A.x, y: A.r * Math.sin(aA), z: A.r * Math.cos(aA) };
      const p01 = { x: A.x, y: A.r * Math.sin(aB), z: A.r * Math.cos(aB) };
      const p10 = { x: B.x, y: B.r * Math.sin(aA), z: B.r * Math.cos(aA) };
      const p11 = { x: B.x, y: B.r * Math.sin(aB), z: B.r * Math.cos(aB) };
      const midA = a0Deg + ((a1Deg - a0Deg) * (j + 0.5)) / aSeg;
      const col = colorAt((A.x + B.x) / 2, midA, (A.r + B.r) / 2);
      mb.quad(p00, p01, p11, p10, col, opts, pass);
    }
  }
}

function addCutFace(
  mb: ModelBuilder,
  xs: number[],
  rOuterAt: (x: number) => number,
  rInnerAt: (x: number) => number,
  angleDeg: number,
  color: RGB,
  opts: AddOpts = {},
) {
  const a = angleDeg * (Math.PI / 180);
  const sa = Math.sin(a), ca = Math.cos(a);
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i], x1 = xs[i + 1];
    const po0 = { x: x0, y: rOuterAt(x0) * sa, z: rOuterAt(x0) * ca };
    const po1 = { x: x1, y: rOuterAt(x1) * sa, z: rOuterAt(x1) * ca };
    const pi0 = { x: x0, y: rInnerAt(x0) * sa, z: rInnerAt(x0) * ca };
    const pi1 = { x: x1, y: rInnerAt(x1) * sa, z: rInnerAt(x1) * ca };
    mb.quad(po0, po1, pi1, pi0, color, opts);
  }
}

function addDiskX(
  mb: ModelBuilder,
  x: number,
  rOuter: number,
  rInner: number,
  a0Deg: number,
  a1Deg: number,
  aSeg: number,
  color: RGB,
  opts: AddOpts = {},
) {
  for (let j = 0; j < aSeg; j++) {
    const aA = (a0Deg + ((a1Deg - a0Deg) * j) / aSeg) * (Math.PI / 180);
    const aB = (a0Deg + ((a1Deg - a0Deg) * (j + 1)) / aSeg) * (Math.PI / 180);
    const po0 = { x, y: rOuter * Math.sin(aA), z: rOuter * Math.cos(aA) };
    const po1 = { x, y: rOuter * Math.sin(aB), z: rOuter * Math.cos(aB) };
    const pi0 = { x, y: rInner * Math.sin(aA), z: rInner * Math.cos(aA) };
    const pi1 = { x, y: rInner * Math.sin(aB), z: rInner * Math.cos(aB) };
    mb.quad(po0, po1, pi1, pi0, color, opts);
  }
}

function addDiskXY(
  mb: ModelBuilder,
  cx: number, cy: number, z: number, r: number, n: number, color: RGB, opts: AddOpts = {},
) {
  const c = { x: cx, y: cy, z };
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const p0 = { x: cx + Math.cos(a0) * r, y: cy + Math.sin(a0) * r, z };
    const p1 = { x: cx + Math.cos(a1) * r, y: cy + Math.sin(a1) * r, z };
    mb.tri(c, p0, p1, color, opts);
  }
}

function addBox(
  mb: ModelBuilder,
  cx: number, cy: number, cz: number,
  hx: number, hy: number, hz: number,
  color: RGB, opts: AddOpts = {},
) {
  const x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy, z0 = cz - hz, z1 = cz + hz;
  const p = (x: number, y: number, z: number): V3 => ({ x, y, z });
  mb.quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), color, opts);
  mb.quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y1, z0), p(x0, y1, z0), color, opts);
  mb.quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), color, opts);
  mb.quad(p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1), color, opts);
  mb.quad(p(x0, y0, z0), p(x0, y1, z0), p(x0, y1, z1), p(x0, y0, z1), color, opts);
  mb.quad(p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1), color, opts);
}

// ---------------------------------------------------------------------------
// Engine blade rows and fan.
// ---------------------------------------------------------------------------
const BLADE_PALETTE: Record<BladeSection, {
  rotorRoot: RGB; rotorTip: RGB; statorRoot: RGB; statorTip: RGB; emissive: number;
}> = {
  LPC: {
    rotorRoot: [0.42, 0.62, 0.82], rotorTip: [0.80, 0.91, 0.99],
    statorRoot: [0.40, 0.54, 0.68], statorTip: [0.56, 0.70, 0.83], emissive: 0.10,
  },
  HPC: {
    rotorRoot: [0.52, 0.70, 0.86], rotorTip: [0.88, 0.95, 1.0],
    statorRoot: [0.36, 0.50, 0.64], statorTip: [0.52, 0.66, 0.80], emissive: 0.10,
  },
  HPT: {
    rotorRoot: [0.92, 0.48, 0.20], rotorTip: [1.0, 0.84, 0.50],
    statorRoot: [0.88, 0.44, 0.18], statorTip: [1.0, 0.70, 0.34], emissive: 0.34,
  },
  LPT: {
    rotorRoot: [0.86, 0.50, 0.30], rotorTip: [1.0, 0.86, 0.60],
    statorRoot: [0.78, 0.45, 0.30], statorTip: [0.96, 0.70, 0.46], emissive: 0.24,
  },
};

function addBladeRow(mb: ModelBuilder, row: BladeRow, spinDeg: number) {
  const pal = BLADE_PALETTE[row.section];
  const isRotor = row.kind === "rotor";
  const spin = isRotor ? spinDeg : 0;
  const n = row.blades;
  const twist = row.twistDeg * (Math.PI / 180) * (isRotor ? 1 : 0.65);
  const segs = row.section === "HPC" ? 1 : 2;
  for (let k = 0; k < n; k++) {
    const base = (spin * Math.PI) / 180 + (k / n) * Math.PI * 2;
    for (let s = 0; s < segs; s++) {
      const f0 = s / segs, f1 = (s + 1) / segs;
      const r0 = mix(row.hub - 1, row.tip + 1, f0);
      const r1 = mix(row.hub - 1, row.tip + 1, f1);
      const ang0 = base + twist * (f0 - 0.5);
      const ang1 = base + twist * (f1 - 0.5);
      const c0 = row.chord * (0.78 + 0.22 * (1 - f0));
      const c1 = row.chord * (0.78 + 0.22 * (1 - f1));
      const sx0 = row.x + mix(-1.5, 2.5, f0);
      const sx1 = row.x + mix(-1.5, 2.5, f1);
      const pLE0 = { x: sx0 - c0 * 0.5, y: r0 * Math.sin(ang0), z: r0 * Math.cos(ang0) };
      const pTE0 = { x: sx0 + c0 * 0.5, y: r0 * Math.sin(ang0), z: r0 * Math.cos(ang0) };
      const pLE1 = { x: sx1 - c1 * 0.5, y: r1 * Math.sin(ang1), z: r1 * Math.cos(ang1) };
      const pTE1 = { x: sx1 + c1 * 0.5, y: r1 * Math.sin(ang1), z: r1 * Math.cos(ang1) };
      const fm = (f0 + f1) / 2;
      const root = isRotor ? pal.rotorRoot : pal.statorRoot;
      const tip = isRotor ? pal.rotorTip : pal.statorTip;
      const col = mixRgb(root, tip, fm);
      mb.quad(pLE0, pTE0, pTE1, pLE1, col, { emissive: pal.emissive });
    }
  }
}

function addFan(mb: ModelBuilder, spinDeg: number) {
  const n = FAN.blades;
  const twist = FAN.twistDeg * (Math.PI / 180);
  const segs = 4;
  const rootC: RGB = [0.42, 0.56, 0.70];
  const tipC: RGB = [0.92, 0.96, 1.0];
  for (let k = 0; k < n; k++) {
    const base = (spinDeg * Math.PI) / 180 + (k / n) * Math.PI * 2;
    for (let s = 0; s < segs; s++) {
      const f0 = s / segs, f1 = (s + 1) / segs;
      const r0 = mix(FAN.hub - 3, FAN.tip + 3, f0);
      const r1 = mix(FAN.hub - 3, FAN.tip + 3, f1);
      const chord0 = mix(20, FAN.chord, Math.pow(f0, 0.55));
      const chord1 = mix(20, FAN.chord, Math.pow(f1, 0.55));
      const x0 = FAN.x + mix(-8, 12, f0);
      const x1 = FAN.x + mix(-8, 12, f1);
      const a0 = base + twist * (f0 - 0.5);
      const a1 = base + twist * (f1 - 0.5);
      const pLE0 = { x: x0 - chord0 * 0.5, y: r0 * Math.sin(a0), z: r0 * Math.cos(a0) };
      const pTE0 = { x: x0 + chord0 * 0.5, y: r0 * Math.sin(a0), z: r0 * Math.cos(a0) };
      const pLE1 = { x: x1 - chord1 * 0.5, y: r1 * Math.sin(a1), z: r1 * Math.cos(a1) };
      const pTE1 = { x: x1 + chord1 * 0.5, y: r1 * Math.sin(a1), z: r1 * Math.cos(a1) };
      const fm = (f0 + f1) / 2;
      mb.quad(pLE0, pTE0, pTE1, pLE1, mixRgb(rootC, tipC, fm), { emissive: 0.10 });
    }
  }
}

function addSpinner(mb: ModelBuilder, spinDeg: number) {
  const phase = (spinDeg * Math.PI) / 180;
  addRevolve(
    mb,
    [
      { x: -444, r: 3 }, { x: -432, r: 14 }, { x: -414, r: 30 },
      { x: -392, r: 44 }, { x: -376, r: 52 },
    ],
    0, 360, 26,
    (x, aDeg) => {
      const swirl = mod(aDeg * (Math.PI / 180) + (x + 444) * 0.028 + phase, Math.PI * 2);
      return swirl < 0.75 ? [0.17, 0.44, 0.80] : [0.90, 0.95, 1.0];
    },
    { emissive: 0.14 },
  );
}

// ---------------------------------------------------------------------------
// Closed nacelle engine for aircraft wing mounts.
// ---------------------------------------------------------------------------
function drawClosedEngine(mb: ModelBuilder, state: TurbofanState) {
  const spin = spoolAngleAt("N1", state.absoluteFrame);
  const xs = [-470, -445, -400, -350, -290, -210, -120, -30, 70, 170, 260, 340, 400, 430];
  addCylinder(mb, xs, nacelleOuterAt, 0, 360, 28, (x) => {
    if (x > -448 && x < -398) return [0.15, 0.42, 0.78];
    if (x > -390 && x < -372) return [0.92, 0.74, 0.34];
    if (x > 150 && x < 240) return [0.15, 0.42, 0.80];
    for (const rx of [-350, -20, 300]) if (Math.abs(x - rx) < 4) return [0.62, 0.76, 0.88];
    return [0.88, 0.92, 0.97];
  }, { emissive: 0.12 });
  addCylinder(mb, [-474, -430, -380, -330, -300], (x) => nacelleInnerAt(x) - 1.5, 0, 360, 24,
    () => [0.09, 0.16, 0.26], { emissive: 0.05 });
  addRevolve(mb, [
    { x: -474, r: nacelleInnerAt(-470) - 1 }, { x: -476, r: 198 }, { x: -472, r: 212 },
    { x: -458, r: 225 }, { x: -440, r: 232 },
  ], 0, 360, 28, () => [0.90, 0.94, 0.99], { emissive: 0.16 });
  addDiskX(mb, -332, nacelleInnerAt(-330) - 2, 52, 0, 360, 28, [0.11, 0.19, 0.29], { emissive: 0.04 });
  addSpinner(mb, spin);
  addCylinder(mb, [-380, -326], () => FAN.hub, 0, 360, 22, () => [0.60, 0.74, 0.88], { emissive: 0.08 });
  addCylinder(mb, [-362, -354], () => FAN.hub + 2, 0, 360, 22, () => [0.92, 0.74, 0.36], { emissive: 0.2 });
  addFan(mb, spin);
  // rear nozzle lip and hot core plug
  addCylinder(mb, [418, 434], () => 170, 0, 360, 24, () => [0.70, 0.80, 0.88], { emissive: 0.15 });
  addCylinder(mb, [430, 520], (x) => mix(140, 58, clamp((x - 430) / 90)), 0, 360, 22,
    () => [0.28, 0.28, 0.32], { emissive: 0.08 });
  const f = state.flame;
  mb.glow({ x: 462, y: 0, z: 0 }, 74, [1.0, 0.55, 0.20], 0.46 * f);
  mb.glow({ x: 560, y: 0, z: 0 }, 110, [1.0, 0.68, 0.32], 0.30 * f);
  const climb = smooth(clamp(state.aircraft.climb * 1.4));
  if (climb > 0.01) {
    for (let k = 0; k < 8; k++) {
      mb.streak(
        { x: 540 + k * 105, y: 0, z: 0 }, { x: 110, y: 0, z: 0 },
        145, 44 - k * 4, k % 2 ? [1.0, 0.90, 0.62] : [1.0, 0.64, 0.28],
        0.34 * climb,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Full cutaway / transparent / exploded turbofan.
// ---------------------------------------------------------------------------
function drawEngineFull(mb: ModelBuilder, state: TurbofanState) {
  const explode = state.explode;
  const flick = state.flameFlicker;
  const spinN1 = spoolAngleAt("N1", state.absoluteFrame);
  const spinN2 = spoolAngleAt("N2", state.absoluteFrame);
  const cutA0 = SHELL_CUT_START_DEG;
  const cutA1 = SHELL_CUT_END_DEG;
  const cutSpan = cutA1 - cutA0;
  const cutAEnd = cutA0 - 360 + cutSpan; // -110 deg = 250 deg equivalent

  // ---- Outer nacelle ------------------------------------------------------
  const nacelleColor = (x: number): RGB => {
    if (x > -448 && x < -400) return [0.15, 0.43, 0.79];
    if (x > -392 && x < -374) return [0.92, 0.74, 0.34];
    if (x > 140 && x < 235) return [0.15, 0.43, 0.80];
    return [0.87, 0.92, 0.97];
  };
  const xsNac = [-470, -445, -420, -390, -355, -300, -240, -170, -90, -10, 70, 150, 230, 310, 380, 430];
  const transparent = state.shellMode === "transparent";
  if (state.shellAlpha > 0.02) {
    if (transparent) {
      addCylinder(mb, xsNac, nacelleOuterAt, 0, 360, 32, () => [0.60, 0.80, 0.96], {
        pass: "trans", alpha: state.shellAlpha, emissive: 0.25,
      });
      for (const rx of [-440, -350, -200, 0, 160, 300, 425]) {
        addCylinder(mb, [rx - 2.5, rx + 2.5], (x) => nacelleOuterAt(x) + 2, 0, 360, 32,
          () => [0.80, 0.92, 1.0], { pass: "trans", alpha: 0.55, emissive: 0.4 });
      }
    } else if (explode < 0.02) {
      addCylinder(mb, xsNac, nacelleOuterAt, cutA0, cutA1, 26, (x) => nacelleColor(x), { emissive: 0.08 });
      addCylinder(mb, xsNac, (x) => nacelleInnerAt(x) - 1.5, cutA0, cutA1, 26,
        () => [0.10, 0.17, 0.27], { emissive: 0.04 });
      addCutFace(mb, xsNac, nacelleOuterAt, (x) => nacelleInnerAt(x) - 1.5, cutA0, [0.80, 0.90, 0.98], { emissive: 0.16 });
      addCutFace(mb, xsNac, nacelleOuterAt, (x) => nacelleInnerAt(x) - 1.5, cutAEnd, [0.80, 0.90, 0.98], { emissive: 0.16 });
    } else {
      addCylinder(mb, xsNac, nacelleOuterAt, cutA0, cutA1, 22, (x) => nacelleColor(x), {
        pass: "trans", alpha: state.shellAlpha * 0.85, emissive: 0.1,
      });
    }
    // Intake lip and exhaust lip rings (opaque accents).
    addRevolve(mb, [
      { x: -472, r: nacelleInnerAt(-470) - 1 }, { x: -476, r: 198 }, { x: -472, r: 212 },
      { x: -458, r: 225 }, { x: -440, r: 232 },
    ], 0, 360, 32, () => [0.91, 0.95, 1.0], { emissive: 0.18 });
    addRevolve(mb, [
      { x: 424, r: 159 }, { x: 436, r: 163 }, { x: 436, r: 183 }, { x: 424, r: 189 },
    ], 0, 360, 32, () => [0.82, 0.89, 0.96], { emissive: 0.16 });
  }

  // ---- Core cowl and casing walls (split per module so exploded view works) -
  const cowlSegments: { module: ModuleId; x0: number; x1: number }[] = [
    { module: "compressor", x0: -300, x1: 12 },
    { module: "combustor", x0: 12, x1: 166 },
    { module: "turbine", x0: 166, x1: 438 },
    { module: "nozzle", x0: 438, x1: 452 },
  ];
  for (const seg of cowlSegments) {
    mb.module = seg.module;
    const xs = linspace(seg.x0, seg.x1, 6);
    addCylinder(mb, xs, coreCowlOuterAt, cutA0, cutA1, 22, (x) => {
      const t = clamp((x + 300) / 750);
      return mixRgb([0.52, 0.66, 0.80], [0.45, 0.44, 0.50], t);
    }, { emissive: 0.08 });
    addCutFace(mb, xs, coreCowlOuterAt, (x) => coreCowlOuterAt(x) - 7, cutA0, [0.72, 0.84, 0.94], { emissive: 0.15 });
    addCutFace(mb, xs, coreCowlOuterAt, (x) => coreCowlOuterAt(x) - 7, cutAEnd, [0.72, 0.84, 0.94], { emissive: 0.15 });
  }
  const casingSegments: { module: ModuleId; x0: number; x1: number; base: RGB }[] = [
    { module: "compressor", x0: -292, x1: 12, base: [0.12, 0.21, 0.31] },
    { module: "combustor", x0: 12, x1: 166, base: [0.17, 0.20, 0.26] },
    { module: "turbine", x0: 166, x1: 438, base: [0.22, 0.18, 0.18] },
  ];
  for (const seg of casingSegments) {
    mb.module = seg.module;
    const xs = linspace(seg.x0, seg.x1, 7);
    addCylinder(mb, xs, (x) => coreTipAt(x) + 6.5, cutA0, cutA1, 22, () => seg.base, { emissive: 0.05 });
    addCutFace(mb, xs, (x) => coreTipAt(x) + 9, (x) => coreTipAt(x) + 4, cutA0, [0.62, 0.74, 0.86], { emissive: 0.14 });
    addCutFace(mb, xs, (x) => coreTipAt(x) + 9, (x) => coreTipAt(x) + 4, cutAEnd, [0.62, 0.74, 0.86], { emissive: 0.14 });
  }

  // ---- Rotor drums ---------------------------------------------------------
  mb.module = "compressor";
  addCylinder(mb, linspace(-285, -184, 5), coreHubAt, 0, 360, 22, () => [0.42, 0.56, 0.72], { emissive: 0.05 });
  addCylinder(mb, linspace(-168, -4, 6), coreHubAt, 0, 360, 22, () => [0.50, 0.64, 0.78], { emissive: 0.05 });
  for (const rx of [-272, -238, -204, -160, -124, -88, -52, -16]) {
    addCylinder(mb, [rx - 2.4, rx + 2.4], () => coreHubAt(rx) + 1.6, 0, 360, 20,
      () => [0.74, 0.83, 0.92], { emissive: 0.16 });
  }
  mb.module = "turbine";
  addCylinder(mb, linspace(170, 232, 4), coreHubAt, 0, 360, 22, () => [0.60, 0.42, 0.36], { emissive: 0.12 });
  addCylinder(mb, linspace(252, 430, 5), coreHubAt, 0, 360, 22, () => [0.52, 0.40, 0.37], { emissive: 0.10 });
  for (const rx of [188, 226, 278, 324, 370, 416]) {
    addCylinder(mb, [rx - 2.6, rx + 2.6], () => coreHubAt(rx) + 1.8, 0, 360, 20,
      () => [0.94, 0.70, 0.42], { emissive: 0.34 });
  }

  // ---- Coaxial shafts (N1 inside, N2 half-shell around it) -----------------
  if (explode < 0.05 && state.shellMode !== "exploded") {
    mb.module = undefined;
    const shaftE = 0.14 + 0.4 * state.shaftGlow;
    addCylinder(mb, [-352, -150, 0, 200, 416], () => 10, 0, 360, 16,
      () => [0.95, 0.76, 0.34], { emissive: shaftE });
    addCylinder(mb, linspace(-160, 226, 5), () => 21, cutA0, cutA1, 14,
      () => [0.42, 0.62, 0.84], { emissive: 0.12 + 0.3 * state.shaftGlow });
    for (const x of [-160, 226]) {
      addCylinder(mb, [x - 3, x + 3], () => 23, 0, 360, 16, () => [0.62, 0.76, 0.90], { emissive: 0.2 });
    }
    if (state.shaftGlow > 0.02) {
      const g = state.shaftGlow;
      // Continuous glowing N2 collar (blue) and inner N1 shaft (gold) along the axis.
      mb.streak({ x: -60, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }, 338, 19, [0.34, 0.66, 1.0], 0.34 * g);
      mb.streak({ x: 30, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }, 388, 9.5, [1.0, 0.80, 0.36], 0.60 * g);
      for (const sx of [-150, -80, -10, 60, 130]) {
        mb.glow({ x: sx, y: 0, z: 0 }, 21, [1.0, 0.84, 0.44], 0.28 * g);
      }
      for (const sx of [-130, 20, 170]) {
        mb.glow({ x: sx, y: 0, z: 0 }, 34, [0.42, 0.70, 1.0], 0.20 * g);
      }
      mb.glow({ x: -352, y: 0, z: 0 }, 27, [1.0, 0.82, 0.42], 0.42 * g);
      mb.glow({ x: 416, y: 0, z: 0 }, 27, [1.0, 0.82, 0.42], 0.42 * g);
      mb.glow({ x: 226, y: 0, z: 0 }, 24, [0.55, 0.78, 1.0], 0.42 * g);
    }
  }

  // ---- Fan module ----------------------------------------------------------
  mb.module = "fan";
  addSpinner(mb, spinN1);
  addCylinder(mb, [-380, -326], () => FAN.hub, 0, 360, 24, () => [0.62, 0.76, 0.90], { emissive: 0.08 });
  addCylinder(mb, [-362, -354], () => FAN.hub + 2, 0, 360, 24, () => [0.92, 0.74, 0.36], { emissive: 0.2 });
  addFan(mb, spinN1);

  // Fan outlet guide vanes in the bypass duct (static).
  if (explode < 0.02) {
    mb.module = undefined;
    const ogvX = -296;
    const hubR = coreCowlOuterAt(ogvX) + 6;
    const tipR = nacelleInnerAt(ogvX) - 6;
    for (let k = 0; k < 16; k++) {
      const a = ((k / 16) * 360 + 12) * (Math.PI / 180);
      const twist = 0.22;
      const p0 = { x: ogvX - 7 + 3, y: hubR * Math.sin(a), z: hubR * Math.cos(a) };
      const p1 = { x: ogvX + 7 + 3, y: hubR * Math.sin(a), z: hubR * Math.cos(a) };
      const p2 = { x: ogvX + 9 - 4, y: tipR * Math.sin(a + twist), z: tipR * Math.cos(a + twist) };
      const p3 = { x: ogvX - 11 - 4, y: tipR * Math.sin(a + twist), z: tipR * Math.cos(a + twist) };
      mb.quad(p0, p1, p2, p3, [0.50, 0.63, 0.76], { emissive: 0.08 });
    }
  }

  // ---- Blade rows ----------------------------------------------------------
  for (const row of BLADE_ROWS) {
    mb.module = row.section === "LPC" || row.section === "HPC" ? "compressor" : "turbine";
    const spin = row.spool === "N1" ? spinN1 : row.spool === "N2" ? spinN2 : 0;
    addBladeRow(mb, row, spin);
  }

  // ---- Combustor -----------------------------------------------------------
  mb.module = "combustor";
  const xsComb = linspace(12, 160, 8);
  addCylinder(mb, xsComb, () => 106, cutA0, cutA1, 24, (x) => {
    const heat = smooth(clamp((x - 12) / 148));
    return [mix(0.42, 0.50, heat), mix(0.34, 0.28, heat), mix(0.40, 0.26, heat)];
  }, { emissive: 0.06 });
  addCutFace(mb, xsComb, () => 106, () => 99, cutA0, [0.86, 0.72, 0.56], { emissive: 0.15 });
  addCutFace(mb, xsComb, () => 106, () => 99, cutAEnd, [0.86, 0.72, 0.56], { emissive: 0.15 });
  // Outer liner inner wall (kept sector) and inner liner outer wall.
  addCylinder(mb, linspace(18, 156, 8), () => 96, cutA0, cutA1, 24, (x) => {
    const heat = smooth(clamp((x - 18) / 90));
    const cool = smooth(clamp((x - 110) / 46));
    return mixRgb(mixRgb([0.56, 0.28, 0.16], [1.0, 0.56, 0.22], heat), [1.0, 0.68, 0.34], cool * 0.5);
  }, { emissive: 0.72 });
  addCylinder(mb, linspace(18, 156, 8), () => 60, 0, 360, 24, (x) => {
    const heat = smooth(clamp((x - 18) / 90));
    return mixRgb([0.50, 0.24, 0.14], [1.0, 0.58, 0.24], heat);
  }, { emissive: 0.70 });
  addDiskX(mb, 18, 96, 60, 0, 360, 28, [0.38, 0.28, 0.28], { emissive: 0.12 });
  for (const x of [42, 150]) {
    addCylinder(mb, [x - 2.5, x + 2.5], () => 97, cutA0, cutA1, 22, () => [1.0, 0.76, 0.46], { emissive: 0.78 });
  }
  // Injector bodies around the dome.
  for (let k = 0; k < 6; k++) {
    const a = ((15 + k * 60) * Math.PI) / 180;
    const sn = Math.sin(a), cs = Math.cos(a);
    const rA = 105, rB = 89;
    const p0 = { x: 15, y: rA * sn, z: rA * cs };
    const p1 = { x: 27, y: rB * sn, z: rB * cs };
    mb.tri(
      { x: p0.x - 4, y: p0.y, z: p0.z }, { x: p0.x + 4, y: p0.y, z: p0.z },
      { x: p1.x + 3, y: p1.y, z: p1.z }, [0.82, 0.68, 0.40], { emissive: 0.22 },
    );
    mb.tri(
      { x: p0.x - 4, y: p0.y, z: p0.z }, { x: p1.x + 3, y: p1.y, z: p1.z },
      { x: p1.x - 3, y: p1.y, z: p1.z }, [0.58, 0.46, 0.28], { emissive: 0.18 },
    );
  }

  // ---- Nozzle module -------------------------------------------------------
  mb.module = "nozzle";
  const xsNoz = linspace(438, 520, 6);
  const nozzleOuter = (x: number) => coreTipAt(x) + 10;
  addCylinder(mb, xsNoz, nozzleOuter, cutA0, cutA1, 24, (x) => {
    const t = clamp((x - 438) / 82);
    return mixRgb([0.50, 0.42, 0.44], [0.36, 0.31, 0.34], t);
  }, { emissive: 0.10 });
  addCutFace(mb, xsNoz, nozzleOuter, (x) => coreTipAt(x) + 1, cutA0, [0.84, 0.68, 0.52], { emissive: 0.18 });
  addCutFace(mb, xsNoz, nozzleOuter, (x) => coreTipAt(x) + 1, cutAEnd, [0.84, 0.68, 0.52], { emissive: 0.18 });
  addCylinder(mb, linspace(438, 558, 8), (x) => Math.max(3, coreHubAt(x)), 0, 360, 24, (x) => {
    const t = clamp((x - 438) / 120);
    return mixRgb([0.42, 0.36, 0.34], [0.66, 0.44, 0.30], t);
  }, { emissive: 0.12 });
  for (const [x, r] of [[438, coreHubAt(438) + 2], [520, coreHubAt(520) + 2]] as const) {
    addCylinder(mb, [x - 2.5, x + 2.5], () => r, 0, 360, 22, () => [0.76, 0.64, 0.52], { emissive: 0.2 });
  }

  // ---- Continuous combustor flame, injector spray and exhaust glow ---------
  const flame = state.flame * flick;
  if (flame > 0.008) {
    mb.module = "combustor";
    mb.glow({ x: 96, y: 0, z: 0 }, 88, [1.0, 0.52, 0.16], 0.26 * flame);
    for (let k = 0; k < 16; k++) {
      const angDeg = k * 22.5 + 8 * Math.sin(k * 1.7 + state.timeSec * 0.9);
      const a = angDeg * (Math.PI / 180);
      const u = mod(k * 0.37 + state.timeSec * 0.45, 1);
      const x = 42 + 96 * u;
      const rr = 78 + 8 * Math.sin(k * 2.1);
      const p = { x, y: rr * Math.sin(a), z: rr * Math.cos(a) };
      const fl = 0.72 + 0.28 * Math.sin(state.absoluteFrame * 0.8 + k * 1.9);
      const radius = (13 + 11 * Math.pow(Math.sin(k * 1.3), 2)) * (0.72 + 0.36 * Math.sin(u * Math.PI));
      mb.glow(p, radius * 1.55, [1.0, 0.46, 0.13], 0.40 * flame * fl);
      mb.glow(p, radius * 0.86, [1.0, 0.80, 0.40], 0.58 * flame * fl);
      mb.glow({ x: x + 6, y: p.y * 0.95, z: p.z * 0.95 }, radius * 0.42, [1.0, 0.96, 0.80], 0.68 * flame * fl);
    }
    for (let k = 0; k < 6; k++) {
      const ang = ((15 + k * 60) * Math.PI) / 180;
      const y0 = 90 * Math.sin(ang), z0 = 90 * Math.cos(ang);
      mb.glow({ x: 25, y: y0, z: z0 }, 6.5, [1.0, 0.92, 0.55], 0.85 * flame);
      for (let j = 0; j < 4; j++) {
        const u = mod(state.timeSec * 1.15 + k * 0.19 + j * 0.25, 1);
        const x = 20 + 42 * u;
        const rr = 90 - 13 * u;
        const aa = ang + 0.28 * u;
        mb.streak(
          { x, y: rr * Math.sin(aa), z: rr * Math.cos(aa) },
          { x: 18, y: -2 * Math.sin(aa), z: -2 * Math.cos(aa) },
          4 + 6 * u, 2.0, [1.0, 0.88, 0.45], (0.55 + 0.35 * flame) * (1 - 0.45 * u),
        );
      }
    }
  }

  if (state.flow > 0.01) {
    mb.module = "nozzle";
    const flow = state.flow;
    const plume = state.plume;
    mb.glow({ x: 525, y: 0, z: 0 }, 62, [1.0, 0.62, 0.24], 0.36 * flow * plume);
    for (let k = 0; k < 9; k++) {
      const x = 540 + k * 48;
      const rad = 26 + k * 8;
      const fade = Math.max(0.15, 1 - k * 0.085);
      mb.glow({ x, y: 0, z: 0 }, rad * 1.45, [1.0, 0.56, 0.20], 0.20 * flow * plume * fade);
      mb.glow({ x, y: 0, z: 0 }, rad * 0.8, [1.0, 0.84, 0.50], 0.22 * flow * plume * (1 - k * 0.07));
    }
    for (let k = 0; k < 7; k++) {
      const y = (k - 3) * 15;
      const z = 20 * Math.cos(k * 1.9);
      mb.streak(
        { x: 600 + k * 38, y, z }, { x: 70, y: y * 0.12, z: 0 },
        130 + k * 30, 13 + k * 2.2,
        k % 2 ? [1.0, 0.86, 0.54] : [1.0, 0.66, 0.28], 0.28 * flow * plume,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Airflow particles (bypass + core streams, warm core gradient).
// ---------------------------------------------------------------------------
function bypassPoint(x: number, lane: number, angDeg: number): V3 {
  const a = angDeg * (Math.PI / 180);
  let r: number;
  if (x < -300) {
    const inner = coreCowlOuterAt(-300), outer = nacelleInnerAt(-300);
    const target = inner + (outer - inner) * lane;
    const start = 225 + 85 * lane;
    r = mix(start, target, smooth(clamp((x + 660) / 360)));
  } else if (x <= 430) {
    const inner = coreCowlOuterAt(x), outer = nacelleInnerAt(x);
    r = inner + (outer - inner) * lane;
  } else {
    const inner = coreCowlOuterAt(430), outer = nacelleInnerAt(430);
    const exitR = inner + (outer - inner) * lane;
    r = exitR + (x - 430) * 0.04 * (lane - 0.5);
  }
  return { x, y: r * Math.sin(a), z: r * Math.cos(a) };
}

function corePoint(x: number, lane: number, angDeg: number): V3 {
  const a = angDeg * (Math.PI / 180);
  let r: number;
  if (x < -300) {
    const h = coreHubAt(-300), t = coreTipAt(-300);
    const target = h + (t - h) * lane;
    const start = 30 + 150 * lane;
    r = mix(start, target, smooth(clamp((x + 660) / 360)));
  } else if (x <= 520) {
    const h = coreHubAt(x), t = coreTipAt(x);
    r = h + (t - h) * lane;
  } else {
    const h = coreHubAt(520), t = coreTipAt(520);
    const exitR = h + (t - h) * lane;
    r = exitR + (x - 520) * 0.09 * (lane - 0.3);
  }
  return { x, y: r * Math.sin(a), z: r * Math.cos(a) };
}

function addEngineFlow(ctx: FrameCtx, state: TurbofanState) {
  const flow = state.flow;
  if (flow <= 0.01) return;
  const t = state.timeSec;
  const mapP = (p: V3) => engineWorldPoint(state, p);

  // Bypass stream: ~10x more particles than the core (BPR ≈ 10:1).
  const NB = 92;
  for (let i = 0; i < NB; i++) {
    const u0 = rnd(i + 1);
    const lane = 0.08 + 0.84 * rnd(i + 101);
    const angDeg = -102 + 124 * rnd(i + 201);
    const s = mod(u0 + t * 0.19, 1);
    const x = -660 + 1320 * flowPathU(s);
    const p = bypassPoint(x, lane, angDeg);
    const q = bypassPoint(x + 26, lane, angDeg);
    const sp = flowSpeedAt(s);
    let col: RGB = mixRgb(BYPASS_RGB, [0.34, 0.78, 1.0], smooth(s));
    if (x > 430) col = mixRgb(BYPASS_RGB, BYPASS_EXIT_RGB, smooth(clamp((x - 430) / 200)));
    const halfLen = (6 + 25 * sp) * (0.65 + 0.5 * rnd(i + 301)) * (x > 430 ? 1.35 : 1) * (0.8 + 0.45 * state.plume);
    const halfWid = 1.7 + 1.7 * rnd(i + 401);
    const alpha = flow * state.bypassBoost * (0.58 + 0.36 * rnd(i + 501));
    const wp = mapP(p);
    ctx.addStreak(wp, subV(mapP(q), wp), halfLen, halfWid, col, alpha);
    ctx.addGlow(wp, halfWid * 2.8, col, alpha * 0.24);
  }

  // Core stream: cooler blue at intake, warmer through compression,
  // orange in the combustor, bright gold at the exhaust.
  const NC = 18;
  for (let i = 0; i < NC; i++) {
    const u0 = rnd(i + 921);
    const lane = 0.22 + 0.56 * rnd(i + 911);
    const angDeg = -80 + 92 * rnd(i + 901);
    const s = mod(u0 + t * 0.235, 1);
    const x = -680 + 1520 * flowPathU(s);
    const p = corePoint(x, lane, angDeg);
    const q = corePoint(x + 20, lane, angDeg);
    const sp = flowSpeedAt(s);
    const col = coreFlowRgbAt(x);
    const halfLen = (7 + 32 * sp) * (0.7 + 0.5 * rnd(i + 931)) * (x > 480 ? 1.75 : 1) * (0.8 + 0.4 * state.plume);
    const halfWid = 1.9 + 1.6 * rnd(i + 941);
    const alpha = flow * state.coreBoost * (0.68 + 0.3 * rnd(i + 951));
    const wp = mapP(p);
    ctx.addStreak(wp, subV(mapP(q), wp), halfLen, halfWid, col, alpha);
    ctx.addGlow(wp, halfWid * 2.9, col, alpha * 0.27);
  }
}

// ---------------------------------------------------------------------------
// Aircraft, runway, sky and clouds.
// ---------------------------------------------------------------------------
const FUSELAGE: readonly { x: number; r: number }[] = [
  { x: -338, r: 6 }, { x: -305, r: 16 }, { x: -262, r: 27 }, { x: -200, r: 35 },
  { x: -110, r: 40 }, { x: 0, r: 42 }, { x: 110, r: 42 }, { x: 200, r: 41 },
  { x: 260, r: 37 }, { x: 300, r: 29 }, { x: 325, r: 18 }, { x: 340, r: 6 },
];
function fusRadius(x: number): number {
  if (x <= FUSELAGE[0].x) return FUSELAGE[0].r;
  const last = FUSELAGE[FUSELAGE.length - 1];
  if (x >= last.x) return last.r;
  for (let i = 1; i < FUSELAGE.length; i++) {
    if (x <= FUSELAGE[i].x) {
      const a = FUSELAGE[i - 1], b = FUSELAGE[i];
      const u = (x - a.x) / Math.max(1e-9, b.x - a.x);
      return a.r + (b.r - a.r) * u;
    }
  }
  return last.r;
}

function drawFuselage(mb: ModelBuilder) {
  addCylinder(mb, FUSELAGE.map((s) => s.x), fusRadius, 0, 360, 22, (x, aDeg) => {
    const r = fusRadius(x);
    const a = aDeg * (Math.PI / 180);
    const y = r * Math.sin(a);
    if (x > 286 && x < 318 && y < -4 && y > -32 && Math.abs(Math.cos(a)) > 0.30) return [0.06, 0.12, 0.20];
    if (y > 14) return [0.66, 0.79, 0.90];
    if (y > 2 && y < 9) return [0.15, 0.40, 0.74];
    return [0.93, 0.96, 0.99];
  }, { emissive: 0.12 });

  // Cabin windows on the near side.
  for (let i = 0; i < 18; i++) {
    const x = -222 + i * 25;
    const y = -5;
    const r = fusRadius(x);
    const z = Math.sqrt(Math.max(0, r * r - y * y)) + 0.8;
    mb.quad(
      { x: x - 5.5, y: y - 3, z }, { x: x + 5.5, y: y - 3, z },
      { x: x + 5.5, y: y + 3, z }, { x: x - 5.5, y: y + 3, z },
      [0.07, 0.13, 0.22], { emissive: 0.25 },
    );
  }
  // Cockpit side glazing highlight.
  for (const dx of [0, 11]) {
    const x = 296 + dx;
    const r = fusRadius(x);
    mb.quad(
      { x: x - 4, y: -24, z: Math.sqrt(Math.max(0, r * r - 576)) + 0.8 },
      { x: x + 4, y: -24, z: Math.sqrt(Math.max(0, r * r - 576)) + 0.8 },
      { x: x + 4, y: -17, z: Math.sqrt(Math.max(0, r * r - 289)) + 0.8 },
      { x: x - 4, y: -17, z: Math.sqrt(Math.max(0, r * r - 289)) + 0.8 },
      [0.22, 0.42, 0.62], { emissive: 0.35 },
    );
  }
}

function addWingSlab(mb: ModelBuilder, sign: number) {
  const t = 3;
  const rootLE = { x: 74, y: 12, z: sign * 36 };
  const rootTE = { x: -76, y: 14, z: sign * 36 };
  const tipLE = { x: -30, y: 2, z: sign * 288 };
  const tipTE = { x: -124, y: 4, z: sign * 288 };
  const off = (p: V3, dy: number): V3 => ({ x: p.x, y: p.y + dy, z: p.z });
  mb.quad(off(rootLE, -t), off(rootTE, -t), off(tipTE, -t), off(tipLE, -t), [0.87, 0.92, 0.97], { emissive: 0.13 });
  mb.quad(off(rootLE, t), off(rootTE, t), off(tipTE, t), off(tipLE, t), [0.54, 0.66, 0.79], { emissive: 0.06 });
  mb.quad(off(rootLE, -t), off(tipLE, -t), off(tipLE, t), off(rootLE, t), [0.78, 0.86, 0.94], { emissive: 0.11 });
  mb.quad(off(rootTE, -t), off(tipTE, -t), off(tipTE, t), off(rootTE, t), [0.72, 0.81, 0.90], { emissive: 0.09 });
  mb.quad(off(tipLE, -t), off(tipTE, -t), off(tipTE, t), off(tipLE, t), [0.70, 0.80, 0.90], { emissive: 0.09 });
  // Winglet.
  const z0 = sign * 288 - 3, z1 = sign * 288 + 3;
  mb.quad(
    { x: -72, y: 2, z: z1 }, { x: -120, y: 4, z: z1 },
    { x: -134, y: -26, z: z1 }, { x: -94, y: -24, z: z1 },
    [0.16, 0.40, 0.74], { emissive: 0.12 },
  );
  mb.quad(
    { x: -72, y: 2, z: z0 }, { x: -120, y: 4, z: z0 },
    { x: -134, y: -26, z: z0 }, { x: -94, y: -24, z: z0 },
    [0.10, 0.28, 0.55], { emissive: 0.08 },
  );
  mb.quad(
    { x: -72, y: 2, z: z0 }, { x: -94, y: -24, z: z0 },
    { x: -94, y: -24, z: z1 }, { x: -72, y: 2, z: z1 },
    [0.55, 0.68, 0.84], { emissive: 0.1 },
  );
}

function addTail(mb: ModelBuilder) {
  // Vertical fin.
  const fin = [
    { x: -182, y: -25 }, { x: -308, y: -8 }, { x: -338, y: -108 }, { x: -254, y: -114 },
  ];
  const th = 4;
  for (const z of [-th, th]) {
    mb.quad(
      { x: fin[0].x, y: fin[0].y, z }, { x: fin[1].x, y: fin[1].y, z },
      { x: fin[2].x, y: fin[2].y, z }, { x: fin[3].x, y: fin[3].y, z },
      z > 0 ? [0.16, 0.40, 0.74] : [0.11, 0.30, 0.58], { emissive: 0.11 },
    );
  }
  for (let i = 0; i < 4; i++) {
    const a = fin[i], b = fin[(i + 1) % 4];
    mb.quad(
      { x: a.x, y: a.y, z: -th }, { x: b.x, y: b.y, z: -th },
      { x: b.x, y: b.y, z: th }, { x: a.x, y: a.y, z: th },
      [0.10, 0.27, 0.52], { emissive: 0.08 },
    );
  }
  const stripe = [
    { x: -230, y: -84 }, { x: -296, y: -46 }, { x: -284, y: -32 }, { x: -218, y: -70 },
  ];
  for (const z of [-th - 0.5, th + 0.5]) {
    mb.quad(
      { x: stripe[0].x, y: stripe[0].y, z }, { x: stripe[1].x, y: stripe[1].y, z },
      { x: stripe[2].x, y: stripe[2].y, z }, { x: stripe[3].x, y: stripe[3].y, z },
      [0.92, 0.95, 0.98], { emissive: 0.16 },
    );
  }
  // Horizontal stabilizers.
  for (const sign of [-1, 1]) {
    const t = 2;
    const y = -2 + (sign > 0 ? 0 : 0);
    const rLE = { x: -254, y, z: sign * 10 }, rTE = { x: -306, y, z: sign * 10 };
    const tLE = { x: -302, y: y - 2, z: sign * 122 }, tTE = { x: -344, y: y - 2, z: sign * 122 };
    const off = (p: V3, dy: number): V3 => ({ x: p.x, y: p.y + dy, z: p.z });
    mb.quad(off(rLE, -t), off(rTE, -t), off(tTE, -t), off(tLE, -t), [0.84, 0.90, 0.96], { emissive: 0.12 });
    mb.quad(off(rLE, t), off(rTE, t), off(tTE, t), off(tLE, t), [0.52, 0.64, 0.78], { emissive: 0.06 });
    mb.quad(off(rLE, -t), off(tLE, -t), off(tLE, t), off(rLE, t), [0.75, 0.84, 0.92], { emissive: 0.1 });
  }
}

function drawGear(mb: ModelBuilder, state: TurbofanState) {
  const g = clamp(state.aircraft.gear);
  if (g < 0.02) return;
  const gy = (down: number) => mix(56, down, g);
  const metal: RGB = [0.74, 0.81, 0.89];
  // Nose gear.
  const noseTop = gy(38), noseY = gy(138);
  addBox(mb, 212, (noseTop + noseY) / 2, 0, 3.4, Math.abs(noseY - noseTop) / 2, 3.4, metal, { emissive: 0.1 });
  addDiskXY(mb, 212, noseY, 10, 13, 16, [0.06, 0.08, 0.11], {});
  addDiskXY(mb, 212, noseY, 11, 6, 12, [0.68, 0.75, 0.84], { emissive: 0.2 });
  // Main gear (near and far).
  for (const sign of [1, -1]) {
    const z = 66 * sign;
    const top = gy(26), mainY = gy(134);
    addBox(mb, -26, (top + mainY) / 2, z, 4.5, Math.abs(mainY - top) / 2, 4.5, metal, { emissive: 0.1 });
    addDiskXY(mb, -26, mainY, z + 11 * sign, 20, 20, [0.06, 0.08, 0.11], {});
    addDiskXY(mb, -26, mainY, z + 12 * sign, 9, 14, [0.68, 0.75, 0.84], { emissive: 0.2 });
  }
}

function drawAircraft(ctx: FrameCtx, state: TurbofanState) {
  const ac = state.aircraft;
  const body = new ModelBuilder(ctx, (p) => aircraftWorldPoint(ac, p), ac.scale);
  drawFuselage(body);
  addWingSlab(body, 1);
  addWingSlab(body, -1);
  addTail(body);
  drawGear(body, state);
  // Engine pylons and mounted turbofans.
  for (const mount of [AIRCRAFT_ENGINE_MOUNT, AIRCRAFT_ENGINE_MOUNT_FAR]) {
    addBox(body, 46, 19, mount.z, 30, 14, 6, [0.72, 0.80, 0.88], { emissive: 0.1 });
    const emb = new ModelBuilder(
      ctx, (p) => mountedEngineWorldPoint(ac, mount, p), ac.scale * mount.scale,
    );
    drawClosedEngine(emb, state);
  }
}

function skyColor(v: number, mode: "runway" | "climb"): RGB {
  const stops = mode === "climb"
    ? [
      { t: 0, c: [0.05, 0.18, 0.40] }, { t: 0.36, c: [0.16, 0.40, 0.70] },
      { t: 0.52, c: [0.44, 0.69, 0.90] }, { t: 0.60, c: [0.96, 0.84, 0.70] },
      { t: 0.72, c: [0.84, 0.88, 0.94] }, { t: 1, c: [0.70, 0.80, 0.90] },
    ]
    : [
      { t: 0, c: [0.04, 0.13, 0.30] }, { t: 0.32, c: [0.12, 0.30, 0.56] },
      { t: 0.50, c: [0.42, 0.48, 0.66] }, { t: 0.58, c: [0.92, 0.60, 0.42] },
      { t: 0.66, c: [0.98, 0.72, 0.50] }, { t: 0.78, c: [0.62, 0.48, 0.44] },
      { t: 1, c: [0.28, 0.26, 0.30] },
    ];
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i].t) {
      const u = (v - stops[i - 1].t) / (stops[i].t - stops[i - 1].t);
      return mixRgb(stops[i - 1].c as RGB, stops[i].c as RGB, u);
    }
  }
  return stops[stops.length - 1].c as RGB;
}

function addSky(ctx: FrameCtx, state: TurbofanState) {
  const cam = ctx.camera;
  const tx = cam.targetX ?? 0, ty = cam.targetY;
  const z = -1400;
  const bands = 16;
  const topY = ty - 2600, bottomY = ty + 2600;
  const mode = state.aircraft.climb > 0 ? "climb" : "runway";
  for (let i = 0; i < bands; i++) {
    const y0 = mix(topY, bottomY, i / bands);
    const y1 = mix(topY, bottomY, (i + 1) / bands);
    const c0 = skyColor(i / bands, mode);
    const c1 = skyColor((i + 1) / bands, mode);
    const tl = { x: tx - 7000, y: y0, z }, tr = { x: tx + 7000, y: y0, z };
    const br = { x: tx + 7000, y: y1, z }, bl = { x: tx - 7000, y: y1, z };
    ctx.back.addGrad(tl, tr, br, c0, c0, c1, 1);
    ctx.back.addGrad(tl, br, bl, c0, c1, c1, 1);
  }
  const sunCol: RGB = mode === "climb" ? [1.0, 0.90, 0.72] : [1.0, 0.72, 0.44];
  ctx.addGlow({ x: tx + 520, y: ty - 90, z: -1200 }, 700, sunCol, mode === "climb" ? 0.28 : 0.36, true);
}

function addClouds(ctx: FrameCtx, state: TurbofanState) {
  const ac = state.aircraft;
  const t = state.timeSec;
  if (!ac.cloudSea) {
    // Runway shot: thin distant clouds near the horizon.
    for (let i = 0; i < 10; i++) {
      const x = -1500 + i * 330 + rnd(i + 5) * 120 - mod(ac.runwayOffset * 0.02, 330);
      const y = 120 + rnd(i + 9) * 70;
      const z = -1100 - rnd(i + 3) * 220;
      const r = 90 + rnd(i + 13) * 110;
      ctx.addGlow({ x, y: y + r * 0.12, z }, r * 1.05, [0.86, 0.76, 0.80], 0.20, true);
      ctx.addGlow({ x, y, z }, r * 0.88, [1.0, 0.88, 0.80], 0.20, true);
    }
    return;
  }
  const shift = ac.cloudShift;
  const climb = ac.climb;
  const drift = t * 60;
  // Distant cloud sea (behind runway and aircraft).
  for (let c = 0; c < 22; c++) {
    const baseX = -2000 + ((c * 331) % 4000);
    const px = mod(baseX - drift * 0.45 + 2000, 4000) - 2000;
    const z = -960 + ((c * 157) % 840);
    const layer = c % 4;
    const py = 110 + layer * 92 + shift * 120 + rnd(c + 21) * 60;
    const clusterR = 170 + rnd(c + 31) * 160;
    for (let k = 0; k < 4; k++) {
      const ox = (rnd(c * 7 + k + 41) - 0.5) * clusterR * 2.1;
      const oy = (rnd(c * 11 + k + 51) - 0.5) * clusterR * 0.38;
      const rr = clusterR * (0.55 + 0.45 * rnd(c * 13 + k + 61));
      ctx.addGlow({ x: px + ox, y: py + oy + rr * 0.18, z }, rr * 1.08, [0.68, 0.80, 0.94], 0.62, true);
      ctx.addGlow({ x: px + ox, y: py + oy, z }, rr * 0.92, [0.97, 0.99, 1.0], 0.82, true);
    }
  }
  // Foreground cloud deck below the aircraft (in front of runway/ground).
  const fg = smooth(clamp(climb * 1.5));
  for (let c = 0; c < 18; c++) {
    const baseX = -1400 + ((c * 419) % 2800);
    const px = mod(baseX - drift * 1.15 + 1400, 2800) - 1400;
    const z = 110 + ((c * 131) % 430);
    const layer = c % 3;
    const py = 300 + layer * 86 + shift * 95 + rnd(c + 71) * 45;
    const r = 170 + rnd(c + 81) * 130;
    for (let k = 0; k < 4; k++) {
      const ox = (rnd(c * 5 + k + 91) - 0.5) * r * 1.9;
      const oy = (rnd(c * 9 + k + 95) - 0.5) * r * 0.32;
      const rr = r * (0.58 + 0.42 * rnd(c * 3 + k + 97));
      ctx.addGlow({ x: px + ox, y: py + oy + rr * 0.16, z }, rr * 1.04, [0.72, 0.83, 0.96], 0.42 + 0.22 * fg);
      ctx.addGlow({ x: px + ox, y: py + oy, z }, rr * 0.9, [0.99, 1.0, 1.0], 0.58 + 0.24 * fg);
      // Small bright cauliflower puff at the top edge for cloud definition.
      const tr = rr * 0.42;
      ctx.addGlow({ x: px + ox + (rnd(c * 17 + k + 111) - 0.5) * rr * 0.9, y: py + oy - rr * 0.42, z }, tr, [1.0, 1.0, 1.0], 0.72 + 0.16 * fg);
    }
  }
}

function addRunway(ctx: FrameCtx, state: TurbofanState) {
  const ac = state.aircraft;
  const climb = ac.climb;
  const fading = climb > 0.001;
  const alpha = fading ? 1 - smooth(clamp(climb / 0.30)) : 1;
  if (alpha <= 0.012) return;
  const offset = ac.runwayOffset;
  const yGround = 155, yRwy = 151;
  const grass: RGB = [0.08, 0.17, 0.14];
  const asphalt: RGB = [0.16, 0.19, 0.25];
  const pass = fading ? ctx.trans : ctx.main;
  ctx.addQuad(pass,
    { x: -4200, y: yGround, z: -2600 }, { x: 4200, y: yGround, z: -2600 },
    { x: 4200, y: yGround, z: 2600 }, { x: -4200, y: yGround, z: 2600 },
    grass, { emissive: 0.18, alpha });
  ctx.addQuad(pass,
    { x: -4200, y: yRwy, z: -168 }, { x: 4200, y: yRwy, z: -168 },
    { x: 4200, y: yRwy, z: 168 }, { x: -4200, y: yRwy, z: 168 },
    asphalt, { emissive: 0.10, alpha });
  // Edge lines.
  for (const z of [-158, 158]) {
    ctx.addQuad(pass,
      { x: -3000, y: 150.4, z: z - 3 }, { x: 3000, y: 150.4, z: z - 3 },
      { x: 3000, y: 150.4, z: z + 3 }, { x: -3000, y: 150.4, z: z + 3 },
      [0.80, 0.86, 0.92], { emissive: 0.35, alpha });
  }
  // Moving centreline dashes.
  const period = 220;
  const shift = mod(offset, period);
  for (let k = -11; k <= 11; k++) {
    const cx = k * period - shift;
    if (Math.abs(cx) > 2400) continue;
    ctx.addQuad(pass,
      { x: cx - 55, y: 150.2, z: -4.5 }, { x: cx + 55, y: 150.2, z: -4.5 },
      { x: cx + 55, y: 150.2, z: 4.5 }, { x: cx - 55, y: 150.2, z: 4.5 },
      [0.88, 0.92, 0.96], { emissive: 0.40, alpha });
  }
  // Runway edge lights rushing past.
  const lshift = mod(offset, 110);
  for (let k = -24; k <= 24; k++) {
    const lx = k * 110 - lshift;
    if (Math.abs(lx) > 2500) continue;
    for (const z of [-178, 178]) {
      const col: RGB = k % 2 === 0 ? [1.0, 0.78, 0.38] : [0.65, 0.88, 1.0];
      ctx.addGlow({ x: lx, y: 146, z }, 6.0, col, 0.82 * alpha);
      ctx.addGlow({ x: lx, y: 146, z }, 2.4, [1, 1, 1], 0.82 * alpha);
    }
  }
}

// ---------------------------------------------------------------------------
// Scene wrapper using the existing GLRenderer.
// ---------------------------------------------------------------------------
const IDENTITY: Mat4 = mat4Identity();

export class TurbofanScene {
  readonly renderer: GLRenderer;
  readonly gl: WebGL2RenderingContext;
  readonly textures = new Map<string, WebGLTexture>();
  readonly stats = {
    drawCalls: 0, triangles: 0, meshes: 0, dynamicBuffers: 0, frameRenderMs: 0,
  };
  private readonly dyn = new Map<string, DynamicMesh>();

  constructor(renderer: GLRenderer) {
    this.renderer = renderer;
    this.gl = renderer.gl;
    this.registerTextures();
    const soft = this.textures.get("softGlow")!;
    this.dyn.set("back", renderer.createDynamicMesh(renderer.whiteTex));
    this.dyn.set("glowBack", renderer.createDynamicMesh(soft));
    this.dyn.set("main", renderer.createDynamicMesh(renderer.whiteTex));
    this.dyn.set("trans", renderer.createDynamicMesh(renderer.whiteTex));
    this.dyn.set("glowFx", renderer.createDynamicMesh(soft));
    this.stats.meshes = this.textures.size + this.dyn.size;
    this.stats.dynamicBuffers = this.dyn.size;
  }

  private registerTextures() {
    const softGlow: GradientSpec = {
      kind: "radial", cx: 0.5, cy: 0.5, r: 0.5,
      stops: [
        { offset: 0, color: parseColor("#FFFFFF", 1.0) },
        { offset: 0.22, color: parseColor("#FFFFFF", 0.82) },
        { offset: 0.55, color: parseColor("#FFFFFF", 0.32) },
        { offset: 1, color: parseColor("#FFFFFF", 0.0) },
      ],
    };
    this.renderer.registerTexture("softGlow", softGlow);
    this.textures.set("softGlow", this.renderer.textures.get("softGlow")!);
  }

  private drawDyn(name: string, pass: { build(): MeshBuilder }) {
    const dyn = this.dyn.get(name)!;
    const builder = pass.build();
    dyn.update(builder);
    if (builder.indices.length > 0) {
      this.renderer.drawMesh(dyn, IDENTITY, 1);
    }
  }

  private renderBackdrop(state: TurbofanState) {
    const cam = state.camera;
    const proj = (x: number, y: number, z: number) => projectLocal(cam, x, y, z);
    const base = proj(0, 560, 0);
    const shadow = proj(0, 470, -40);
    const shadowScale = Math.abs(proj(100, 470, -40).x - shadow.x) / 100;
    this.renderer.drawBackdrop(
      base.y,
      [shadow.x, shadow.y + 120 * shadowScale],
      [250 * shadowScale, 46 * shadowScale],
      0.48,
    );
  }

  render(state: TurbofanState) {
    const t0 = performance.now();
    this.renderer.setProjection(projectorMatrix(state.camera), state.camera);
    this.renderer.resetDrawStats();
    const ctx = new FrameCtx(state.camera);

    if (state.sky > 0.01) {
      addSky(ctx, state);
    } else {
      this.renderBackdrop(state);
    }

    if (state.aircraft.visible) {
      addClouds(ctx, state);
      addRunway(ctx, state);
      drawAircraft(ctx, state);
    } else {
      const mb = new ModelBuilder(ctx, (p, module) => engineWorldPoint(state, p, module), 1);
      drawEngineFull(mb, state);
      addEngineFlow(ctx, state);
    }

    const order: { name: string; pass: { build(): MeshBuilder } }[] = [
      { name: "back", pass: ctx.back },
      { name: "glowBack", pass: ctx.glowBack },
      { name: "main", pass: ctx.main },
      { name: "trans", pass: ctx.trans },
      { name: "glowFx", pass: ctx.glowFx },
    ];
    for (const item of order) this.drawDyn(item.name, item.pass);

    this.stats.drawCalls = this.renderer.drawStats.calls;
    this.stats.triangles = Math.round(this.renderer.drawStats.triangles);
    this.stats.frameRenderMs = performance.now() - t0;
  }

  currentStats() {
    return {
      drawCalls: this.stats.drawCalls,
      triangles: this.stats.triangles,
      meshes: this.stats.meshes,
      dynamicBuffers: this.stats.dynamicBuffers,
      textures: this.textures.size,
      frameRenderMs: this.stats.frameRenderMs,
    };
  }

  dispose() {
    for (const d of this.dyn.values()) {
      this.renderer.disposeDynamicMesh(d);
    }
    this.dyn.clear();
    for (const tex of this.textures.values()) {
      this.renderer.disposeTexture(tex);
    }
    this.textures.clear();
  }
}
