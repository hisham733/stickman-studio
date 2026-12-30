// WebGL2 port of the Mechanical Watch scene for the isolated proof of concept.
// Reuses the existing mechanical calculations, gear profiles, rotation schedules
// and camera/projector formulas from the production typescript modules.
import {
  MeshBuilder, GLRenderer, DynamicMesh, GpuMesh, RGBA, P2, P3,
  parseColor, withAlpha, WHITE, mat4Identity, mat4Multiply, mat4Translate,
  mat4RotateZ, mat4TranslateRotate, projectorMatrix, orthoPixelMatrix, GradientSpec,
} from "../../studio/webgl/engine";
import { projector, type Camera } from "../state";
import { DEG, gearProfile } from "../gears";
import {
  BALANCE, BARREL_TEETH, B, C, CENTER_PINION_TEETH, CENTER_WHEEL_TEETH,
  CROWN, CROWN_TEETH, CROWN_WHEEL, E, ESCAPE_PINION_TEETH, ESCAPE_TEETH, F,
  FOURTH_PINION_TEETH, FOURTH_WHEEL_TEETH, PALLET, RATCHET_TEETH, T,
  THIRD_PINION_TEETH, THIRD_WHEEL_TEETH, WATCH_MODULE, clamp, layerZ, smooth,
  type WatchState,
} from "../watchMechanics";

type Palette = {
  name: string;
  main: RGBA; light: RGBA; edge: RGBA; dark: RGBA; side: RGBA; sideDark: RGBA;
  pocket: RGBA; hub: RGBA; ring: RGBA; gradient: string;
};

const mkPalette = (name: string, gradient: string, c: Record<string, string>): Palette => ({
  name, gradient,
  main: parseColor(c.main), light: parseColor(c.light), edge: parseColor(c.edge),
  dark: parseColor(c.dark), side: parseColor(c.side), sideDark: parseColor(c.sideDark),
  pocket: parseColor(c.pocket), hub: parseColor(c.hub), ring: parseColor(c.ring),
});

const GOLD = mkPalette("GOLD", "goldFace", {
  main: "#E9B341", light: "#FFF0B0", edge: "#C7891E", dark: "#6E4708",
  side: "#B47A18", sideDark: "#75500C", pocket: "#7A5311", hub: "#FFD46E", ring: "#FFE9A8",
});
const STEEL = mkPalette("STEEL", "steelFace", {
  main: "#BFD1E3", light: "#FFFFFF", edge: "#8AA2BC", dark: "#3B526B",
  side: "#7D95AE", sideDark: "#48607A", pocket: "#4A6179", hub: "#E9F4FF", ring: "#FFFFFF",
});
const BLUE = mkPalette("BLUE", "blueFace", {
  main: "#3F8ED8", light: "#A7DBFF", edge: "#1F5F9E", dark: "#0D3459",
  side: "#235E96", sideDark: "#123E66", pocket: "#143E65", hub: "#74C3FF", ring: "#C8ECFF",
});

const INK = parseColor("#152338");
const BLACK_SHADOW = parseColor("#04101D");
const silk = (s: string, a = 1) => parseColor(s, a);

const arcPts = (cx: number, cy: number, z: number, r: number, from: number, to: number, n = 18): P3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, z };
  });

const spiralPts = (cx: number, cy: number, z: number, r0: number, r1: number,
  turns: number, rotDeg: number, breath = 0): P3[] => {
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
};

function roundedRect(cx: number, cy: number, w: number, h: number, r: number, n = 5): P2[] {
  const pts: P2[] = [];
  const x0 = cx - w / 2, y0 = cy - h / 2, x1 = cx + w / 2, y1 = cy + h / 2;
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

function localRadialBarQuad(cx: number, cy: number, z: number, angleDeg: number,
  r0: number, r1: number, halfWidth: number): P3[] {
  const a = angleDeg * DEG;
  const ux = Math.cos(a), uy = Math.sin(a);
  const nx = -uy, ny = ux;
  const q = (r: number, w: number): P3 => ({
    x: cx + ux * r + nx * w, y: cy + uy * r + ny * w, z,
  });
  return [q(r0, -halfWidth), q(r0, halfWidth), q(r1, halfWidth), q(r1, -halfWidth)];
}

function projectedRadialBarQuad(p: (x: number, y: number, z: number) => P2,
  cx: number, cy: number, z: number, angleDeg: number, r0: number, r1: number, halfWidth: number): P2[] {
  const a = angleDeg * DEG;
  const ux = Math.cos(a), uy = Math.sin(a);
  const nx = -uy, ny = ux;
  const q = (r: number, w: number): P2 => p(cx + ux * r + nx * w, cy + uy * r + ny * w, z);
  return [q(r0, -halfWidth), q(r0, halfWidth), q(r1, halfWidth), q(r1, -halfWidth)];
}

function handPolygonScreen(p: (x: number, y: number, z: number) => P2,
  cx: number, cy: number, z: number, angleDeg: number, length: number, halfWidth: number): P2[] {
  const a = angleDeg * DEG;
  const dx = Math.sin(a), dy = -Math.cos(a);
  const tip = p(cx + dx * length, cy + dy * length, z);
  const base = p(cx - dx * length * 0.16, cy - dy * length * 0.16, z);
  const shoulder = p(cx + dx * length * 0.72, cy + dy * length * 0.72, z);
  const nx = -(tip.y - base.y), ny = tip.x - base.x;
  const nl = Math.hypot(nx, ny) || 1;
  const ux = nx / nl, uy = ny / nl;
  return [
    { x: base.x + ux * halfWidth, y: base.y + uy * halfWidth },
    { x: shoulder.x + ux * halfWidth * 0.72, y: shoulder.y + uy * halfWidth * 0.72 },
    tip,
    { x: shoulder.x - ux * halfWidth * 0.72, y: shoulder.y - uy * halfWidth * 0.72 },
    { x: base.x - ux * halfWidth, y: base.y - uy * halfWidth },
  ];
}

type TextTexture = { tex: WebGLTexture; width: number; height: number; baseSize: number; baseline: number };

function makeTextTexture(gl: WebGL2RenderingContext, text: string, color: string,
  weight: number, baseSize: number, letterSpacing: number): TextTexture {
  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d")!;
  const font = `${weight} ${baseSize}px "Fredoka", "Arial Rounded MT Bold", "Nunito", sans-serif`;
  mctx.font = font;
  const chars = Array.from(text);
  const widths = chars.map((ch) => mctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + letterSpacing * (chars.length - 1);
  const pad = Math.ceil(baseSize * 0.12);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(2, Math.ceil(total + pad * 2));
  canvas.height = Math.ceil(baseSize * 1.5);
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = font;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = color;
  const baseline = Math.round(baseSize * 1.1);
  let x = pad;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], x, baseline);
    x += widths[i] + letterSpacing;
  }
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { tex, width: canvas.width, height: canvas.height, baseSize, baseline };
}

function addExtrudedSides(b: MeshBuilder, points: P2[], zFront: number, zBack: number, cx = 0, cy = 0) {
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const dx = points[j].x - points[i].x, dy = points[j].y - points[i].y;
    const len = Math.hypot(dx, dy);
    if (!(len > 0)) continue;
    const nx = dy / len, ny = -dx / len;
    const a = points[i], c = points[j];
    const v0 = b.vertex(cx + a.x, cy + a.y, zFront, 0, 0, WHITE, nx, ny);
    const v1 = b.vertex(cx + c.x, cy + c.y, zFront, 0, 0, WHITE, nx, ny);
    const v2 = b.vertex(cx + c.x, cy + c.y, zBack, 0, 0, WHITE, nx, ny);
    const v3 = b.vertex(cx + a.x, cy + a.y, zBack, 0, 0, WHITE, nx, ny);
    b.quadIdx(v0, v1, v2, v3);
  }
}

const GENTLE_5 = [
  { offset: 0, color: silk("#FFF0B0") },
  { offset: 0.42, color: silk("#EDBB4A") },
  { offset: 0.8, color: silk("#C98C22") },
  { offset: 1, color: silk("#9A6813") },
];
const STEEL_4 = [
  { offset: 0, color: silk("#FFFFFF") },
  { offset: 0.38, color: silk("#C7D8E9") },
  { offset: 0.78, color: silk("#8EA6BF") },
  { offset: 1, color: silk("#637C97") },
];
const BLUE_4 = [
  { offset: 0, color: silk("#A7DBFF") },
  { offset: 0.4, color: silk("#4B9BE2") },
  { offset: 0.8, color: silk("#2466A5") },
  { offset: 1, color: silk("#123F6B") },
];

export class WatchScene {
  readonly renderer: GLRenderer;
  readonly gl: WebGL2RenderingContext;
  readonly textures = new Map<string, WebGLTexture>();
  readonly texturePrepMs: number;
  readonly geometryPrepMs: number;
  readonly staticStats: { meshes: number; vertices: number; triangles: number; instancedBatches: number; instances: number; textures: number; shaders: number; dynamicBuffers: number } = { meshes: 0, vertices: 0, triangles: 0, instancedBatches: 0, instances: 0, textures: 0, shaders: 2, dynamicBuffers: 0 };
  readonly stats = { drawCalls: 0, triangles: 0, dynamicGeometryMs: 0, frameRenderMs: 0 };
  private readonly dynMap = new Map<string, DynamicMesh>();
  private readonly rings = new Map<string, { sides: GpuMesh; sideLines: GpuMesh; front: GpuMesh; edge: GpuMesh }>();
  private readonly gears = new Map<string, any>();
  private readonly simple = new Map<string, any>();
  private readonly white: WebGLTexture;
  private curProj: Float32Array = mat4Identity();
  private curCam: Camera = { yaw: 0, pitch: 0, targetY: 0, zoom: 1 };
  private dialText1: TextTexture | null = null;
  private dialText2: TextTexture | null = null;

  constructor(renderer: GLRenderer) {
    this.renderer = renderer;
    this.gl = renderer.gl;
    this.white = renderer.whiteTex;
    const t0 = performance.now();
    const specs: Record<string, GradientSpec> = {
      plateFace: { kind: "linear", stops: [{ offset: 0, color: silk("#355C82") }, { offset: 0.45, color: silk("#1B3A5A") }, { offset: 1, color: silk("#0B2138") }] },
      plateEdge: { kind: "linear", x2: 0, y2: 1, stops: [{ offset: 0, color: silk("#1B3B5B") }, { offset: 1, color: silk("#071728") }] },
      goldFace: { kind: "linear", stops: GENTLE_5 },
      steelFace: { kind: "linear", stops: STEEL_4 },
      blueFace: { kind: "linear", stops: BLUE_4 },
      springWell: { kind: "radial", cx: 0.42, cy: 0.36, r: 0.72, stops: [{ offset: 0, color: silk("#123B64") }, { offset: 0.62, color: silk("#0A223C") }, { offset: 1, color: silk("#061525") }] },
      bezelFace: { kind: "linear", stops: [{ offset: 0, color: silk("#FFFFFF") }, { offset: 0.22, color: silk("#C9D9EA") }, { offset: 0.5, color: silk("#7B96B2") }, { offset: 0.72, color: silk("#DCE9F6") }, { offset: 1, color: silk("#6F8AA6") }] },
      crownFace: { kind: "linear", x2: 1, y2: 0, stops: [{ offset: 0, color: silk("#5E7893") }, { offset: 0.35, color: silk("#D5E5F4") }, { offset: 0.62, color: silk("#91A9C1") }, { offset: 1, color: silk("#3D566F") }] },
      strap: { kind: "linear", x2: 1, y2: 0, stops: [{ offset: 0, color: silk("#081A2D") }, { offset: 0.5, color: silk("#173552") }, { offset: 1, color: silk("#081A2D") }] },
      dialFace: { kind: "radial", cx: 0.46, cy: 0.38, r: 0.70, stops: [{ offset: 0, color: silk("#2D73AE") }, { offset: 0.42, color: silk("#13416E") }, { offset: 0.82, color: silk("#0A2645") }, { offset: 1, color: silk("#06192E") }] },
      dialRim: { kind: "linear", stops: [{ offset: 0, color: silk("#F4E3B0") }, { offset: 0.5, color: silk("#C99A45") }, { offset: 1, color: silk("#6D4B16") }] },
      goldHand: { kind: "linear", stops: [{ offset: 0, color: silk("#FFF3C4") }, { offset: 0.5, color: silk("#EBC15C") }, { offset: 1, color: silk("#B47C1D") }] },
      steelHand: { kind: "linear", stops: [{ offset: 0, color: silk("#FFFFFF") }, { offset: 0.5, color: silk("#D7E6F4") }, { offset: 1, color: silk("#89A3BE") }] },
      crystalGlass: { kind: "radial", cx: 0.35, cy: 0.30, r: 0.80, stops: [{ offset: 0, color: silk("#FFFFFF", 0.55) }, { offset: 0.32, color: silk("#B7E6FF", 0.18) }, { offset: 0.72, color: silk("#5CA8E0", 0.08) }, { offset: 1, color: silk("#FFFFFF", 0.24) }] },
    };
    for (const [name, spec] of Object.entries(specs)) {
      renderer.registerTexture(name, spec);
      this.textures.set(name, renderer.textures.get(name)!);
    }
    this.textures.set("softShadow", renderer.softShadowTex);
    this.texturePrepMs = performance.now() - t0;
    const t1 = performance.now();
    this.prepareStatic();
    this.geometryPrepMs = performance.now() - t1;
    this.staticStats.meshes = renderer.telemetry.staticMeshCount ?? 0;
    this.staticStats.vertices = renderer.telemetry.staticVertices ?? 0;
    this.staticStats.triangles = renderer.telemetry.staticTriangles ?? 0;
    this.staticStats.instancedBatches = 2;
    this.staticStats.instances = 6 + 8;
    this.staticStats.textures = this.textures.size + 1;
  }

  private tex(name: string): WebGLTexture {
    return this.textures.get(name)!;
  }

  private registerMesh(mesh: GpuMesh, builder: MeshBuilder) {
    this.renderer.telemetry.staticMeshCount = (this.renderer.telemetry.staticMeshCount ?? 0) + 1;
    this.renderer.telemetry.staticVertices = (this.renderer.telemetry.staticVertices ?? 0) + builder.vertices.length / 11;
    this.renderer.telemetry.staticTriangles = (this.renderer.telemetry.staticTriangles ?? 0) + builder.indices.length / 3;
    return mesh;
  }

  private solid(key: string, build: (b: MeshBuilder) => void, opts?: any): GpuMesh {
    if (this.simple.has(key)) return this.simple.get(key);
    const b = new MeshBuilder();
    build(b);
    const m = this.registerMesh(this.renderer.uploadMesh(b, this.white, opts), b);
    this.simple.set(key, m);
    return m;
  }

  private textured(key: string, texName: string, build: (b: MeshBuilder) => void): GpuMesh {
    if (this.simple.has(key)) return this.simple.get(key);
    const b = new MeshBuilder();
    build(b);
    const m = this.registerMesh(this.renderer.uploadMesh(b, this.tex(texName)), b);
    this.simple.set(key, m);
    return m;
  }

  private dyn(name: string, texture: WebGLTexture = this.white, opts?: any): DynamicMesh {
    let d = this.dynMap.get(name);
    if (!d) {
      d = this.renderer.createDynamicMesh(texture, opts);
      this.dynMap.set(name, d);
    }
    return d;
  }

  private buildRing(key: string, opts: {
    rOuter: number; rInner: number; zFront: number; zBack: number; n: number;
    tex: string; sideFill: RGBA; sideDark: RGBA; edge: RGBA; edgeWidth: number;
  }) {
    const cached = this.rings.get(key);
    if (cached) return cached;
    const sidesB = new MeshBuilder();
    for (let i = 0; i < opts.n; i++) {
      const j = (i + 1) % opts.n;
      const a0 = (i / opts.n) * Math.PI * 2, a1 = (j / opts.n) * Math.PI * 2;
      const am = (a0 + a1) / 2;
      const nx = Math.cos(am), ny = Math.sin(am);
      const front0 = { x: Math.cos(a0) * opts.rOuter, y: Math.sin(a0) * opts.rOuter };
      const front1 = { x: Math.cos(a1) * opts.rOuter, y: Math.sin(a1) * opts.rOuter };
      const v0 = sidesB.vertex(front0.x, front0.y, opts.zFront, 0, 0, WHITE, nx, ny);
      const v1 = sidesB.vertex(front1.x, front1.y, opts.zFront, 0, 0, WHITE, nx, ny);
      const v2 = sidesB.vertex(front1.x, front1.y, opts.zBack, 0, 0, WHITE, nx, ny);
      const v3 = sidesB.vertex(front0.x, front0.y, opts.zBack, 0, 0, WHITE, nx, ny);
      sidesB.quadIdx(v0, v1, v2, v3);
    }
    const sides = this.registerMesh(this.renderer.uploadMesh(sidesB, this.white, {
      isSide: true, sideColor: opts.sideFill, sideDark: opts.sideDark,
    }), sidesB);
    const lineB = new MeshBuilder();
    const lineHalf = 0.34;
    for (let i = 0; i < opts.n; i++) {
      const a = (i / opts.n) * Math.PI * 2;
      const nx = Math.cos(a), ny = Math.sin(a), tx = -ny, ty = nx;
      const bx = nx * opts.rOuter, by = ny * opts.rOuter;
      const p0 = [bx - tx * lineHalf, by - ty * lineHalf], p1 = [bx + tx * lineHalf, by + ty * lineHalf];
      const v0 = lineB.vertex(p0[0], p0[1], opts.zFront, 0, 0, WHITE, nx, ny);
      const v1 = lineB.vertex(p1[0], p1[1], opts.zFront, 0, 0, WHITE, nx, ny);
      const v2 = lineB.vertex(p1[0], p1[1], opts.zBack, 0, 0, WHITE, nx, ny);
      const v3 = lineB.vertex(p0[0], p0[1], opts.zBack, 0, 0, WHITE, nx, ny);
      lineB.quadIdx(v0, v1, v2, v3);
    }
    const sideLines = this.registerMesh(this.renderer.uploadMesh(lineB, this.white, {
      isSide: true, sideColor: opts.sideDark, sideDark: opts.sideDark,
    }), lineB);
    const frontB = new MeshBuilder();
    frontB.addAnnulus(0, 0, opts.zFront, opts.rOuter, opts.rInner, opts.n, WHITE);
    const front = this.registerMesh(this.renderer.uploadMesh(frontB, this.tex(opts.tex)), frontB);
    const edgeB = new MeshBuilder();
    edgeB.addCircleStroke(0, 0, opts.zFront, opts.rOuter, opts.edgeWidth, opts.edge, opts.n);
    edgeB.addCircleStroke(0, 0, opts.zFront, opts.rInner, opts.edgeWidth, opts.edge, opts.n);
    const edge = this.registerMesh(this.renderer.uploadMesh(edgeB, this.white), edgeB);
    const out = { sides, sideLines, front, edge };
    this.rings.set(key, out);
    return out;
  }

  private prepareStatic() {
    // Strap stubs + stitches
    this.solid("strapStroke", (b) => {
      for (const s of [-1, 1]) {
        const pts: P2[] = [{ x: -64, y: s * 258 }, { x: 64, y: s * 258 }, { x: 56, y: s * 392 }, { x: -56, y: s * 392 }];
        b.addRibbon(pts.map((p) => ({ ...p, z: -8 })), 3 / 1.3, INK, true);
      }
    });
    this.textured("strapFill", "strap", (b) => {
      for (const s of [-1, 1]) {
        const pts: P2[] = [{ x: -64, y: s * 258 }, { x: 64, y: s * 258 }, { x: 56, y: s * 392 }, { x: -56, y: s * 392 }];
        b.addPolygon(pts, -8, WHITE, true);
      }
    });
    this.solid("strapStitch", (b) => {
      const col = silk("#D7B77A", 0.55);
      for (const s of [-1, 1]) {
        b.addDashedRibbon([{ x: -46, y: s * 282, z: -7 }, { x: 42, y: s * 282, z: -7 }], 2.2, col, 7, 6);
        b.addDashedRibbon([{ x: -42, y: s * 374, z: -7 }, { x: 44, y: s * 374, z: -7 }], 2.2, col, 7, 6);
      }
    });
    // Case rings
    this.buildRing("caseRing", {
      rOuter: 272, rInner: 236, zFront: 22, zBack: -34, n: 72, tex: "bezelFace",
      sideFill: silk("#B9CEE2"), sideDark: silk("#5D7690"), edge: INK, edgeWidth: 2.2,
    });
    this.buildRing("caseRehaut", {
      rOuter: 240, rInner: 232, zFront: 24, zBack: 22, n: 64, tex: "goldFace",
      sideFill: silk("#D7A742"), sideDark: silk("#8C641C"), edge: silk("#4A340F"), edgeWidth: 2.0,
    });
    // Case highlight arcs
    this.solid("caseArcs", (b) => {
      b.addRibbon(arcPts(0, 0, 23, 263, Math.PI * 1.08, Math.PI * 1.36, 18), 5, silk("#FFFFFF", 0.78), false, true);
      b.addRibbon(arcPts(0, 0, 23, 263, Math.PI * 1.41, Math.PI * 1.47, 6), 5, silk("#FFFFFF", 0.5), false, true);
      b.addRibbon(arcPts(0, 0, 23, 251, Math.PI * 0.05, Math.PI * 0.42, 18), 3.2, silk("#EAF6FF", 0.42), false, true);
    });
    // Baseplate
    this.textured("plateEdgeFill", "plateEdge", (b) => b.addDisk(0, 0, -4, 238, 238, 64, WHITE, true));
    this.solid("plateEdgeStroke", (b) => b.addCircleStroke(0, 0, -4, 238, 2.5, INK, 64));
    this.textured("plateFaceFill", "plateFace", (b) => b.addDisk(0, 0, 0, 236, 236, 64, WHITE, true));
    this.solid("plateFaceStroke", (b) => b.addCircleStroke(0, 0, 0, 236, 1.55, silk("#8FB5D4"), 64));
    this.solid("plateDecor", (b) => {
      const col = silk("#84B6DF", 0.24);
      for (const r of [226, 176, 122, 68]) b.addCircleStroke(0, 0, 0.4, r, 1.6, col, 64);
      const lineCol = silk("#0A1C31", 0.24);
      for (let i = 0; i < 40; i++) {
        const a = (i * Math.PI * 2) / 40;
        b.addRibbon([{ x: 40 * Math.cos(a), y: 40 * Math.sin(a), z: 0.5 }, { x: 218 * Math.cos(a), y: 218 * Math.sin(a), z: 0.5 }], 1.2, lineCol, false);
      }
    });
    this.solid("releaseRing", (b) => b.addCircleStroke(0, 0, 2, 230, 5, silk("#5FC4FF"), 64));
    // Instance: 6 jewels
    {
      const b = new MeshBuilder();
      b.addDisk(0, 0, 0, 15, 15, 32, silk("#D8B25B"));
      b.addCircleStroke(0, 0, 0, 15, 2, INK, 32);
      b.addDisk(0, 0, 0.01, 9.3, 9.3, 24, silk("#D63545"));
      b.addCircleStroke(0, 0, 0.01, 9.3, 1.6, silk("#7E1824"), 24);
      b.addDisk(-3.3, -3.6, 0.02, 3, 3, 16, silk("#FFADB6", 0.8));
      const mats = [B, C, T, F, E, BALANCE].map((pt) => mat4Translate(pt.x, pt.y, 1));
      const mesh = this.registerMesh(this.renderer.uploadMesh(b, this.white, { instances: mats }), b);
      this.simple.set("jewels", mesh);
    }
    // Instance: 8 baseplate screws
    {
      const b = new MeshBuilder();
      b.addDisk(0, 0, 0, 8, 8, 24, silk("#9FB9D3"));
      b.addCircleStroke(0, 0, 0, 8, 2, INK, 24);
      b.addRibbon([{ x: -5, y: 0, z: 0.2 }, { x: 5, y: 0, z: 0.2 }], 2, silk("#344A62"), false, true);
      const mats: Float32Array[] = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const cx = 222 * Math.cos(a), cy = 222 * Math.sin(a);
        mats.push(mat4Multiply(mat4Translate(cx, cy, 1), mat4RotateZ(((a + 1) * 180) / Math.PI)));
      }
      const mesh = this.registerMesh(this.renderer.uploadMesh(b, this.white, { instances: mats }), b);
      this.simple.set("screws", mesh);
    }
    // Prebuild all gear geometries
    const gearSpecs = [
      { teeth: BARREL_TEETH, module: WATCH_MODULE, depth: 16, pockets: false, hub: 0.14, palette: GOLD },
      { teeth: CENTER_PINION_TEETH, module: WATCH_MODULE, depth: 16, pockets: false, hub: 0.34, palette: STEEL },
      { teeth: CROWN_TEETH, module: 4, depth: 10, pockets: false, hub: 0.3, palette: STEEL },
      { teeth: RATCHET_TEETH, module: 4, depth: 11, pockets: false, hub: 0.28, palette: BLUE },
      { teeth: CENTER_WHEEL_TEETH, module: WATCH_MODULE, depth: 12, pockets: true, hub: 0.22, palette: GOLD },
      { teeth: THIRD_WHEEL_TEETH, module: WATCH_MODULE, depth: 12, pockets: true, hub: 0.22, palette: STEEL },
      { teeth: FOURTH_WHEEL_TEETH, module: WATCH_MODULE, depth: 12, pockets: true, hub: 0.22, palette: GOLD },
      { teeth: THIRD_PINION_TEETH, module: WATCH_MODULE, depth: 16, pockets: false, hub: 0.34, palette: STEEL },
      { teeth: FOURTH_PINION_TEETH, module: WATCH_MODULE, depth: 16, pockets: false, hub: 0.34, palette: STEEL },
      { teeth: ESCAPE_PINION_TEETH, module: WATCH_MODULE, depth: 16, pockets: false, hub: 0.36, palette: STEEL },
    ];
    for (const s of gearSpecs) this.gearMesh(s);
    // Barrel children
    this.textured("springWellFill", "springWell", (b) => b.addDisk(0, 0, 0.4, 77, 77, 48, WHITE, true));
    this.solid("springWellStroke", (b) => b.addCircleStroke(0, 0, 0.4, 77, 2.6, silk("#5A3B0D"), 48));
    this.solid("springWellInner", (b) => b.addCircleStroke(0, 0, 0.6, 72, 10, silk("#0A1B2D", 0.33), 48));
    this.textured("barrelCap", "steelFace", (b) => b.addDisk(0, 0, 1, 16, 16, 28, WHITE, true));
    this.solid("barrelCapStroke", (b) => b.addCircleStroke(0, 0, 1, 16, 2.6, INK, 28));
    this.solid("barrelCapArc", (b) => b.addRibbon(arcPts(0, 0, 0.8, 66, Math.PI * 1.12, Math.PI * 1.34, 12), 4, silk("#FFFFFF", 0.5), false, true));
    // Escape wheel
    this.buildEscapeWheel();
    // Pallet fork
    this.buildPalletFork();
    // Balance
    this.buildBalance();
    // Dial, crystal, chapter ring and hand overlay geometry
    this.buildTopAssemblyStatic();
  }

  private gearKey(s: any) {
    return `${s.teeth}|${s.module}|${s.depth}|${s.pockets}|${s.hub}|${s.palette.name}`;
  }

  private gearMesh(spec: { teeth: number; module: number; depth: number; pockets: boolean; hub: number; palette: Palette }) {
    const key = this.gearKey(spec);
    if (this.gears.has(key)) return this.gears.get(key);
    const profile = gearProfile(spec.teeth, spec.module).map((p) => ({ x: p.x, y: p.y }));
    const R = (spec.module * spec.teeth) / 2;
    const pal = spec.palette;
    const depth = spec.depth;
    const sidesB = new MeshBuilder();
    addExtrudedSides(sidesB, profile, 0, -depth);
    const sides = this.registerMesh(this.renderer.uploadMesh(sidesB, this.white, {
      isSide: true, sideColor: pal.side, sideDark: pal.sideDark,
    }), sidesB);
    const faceB = new MeshBuilder();
    faceB.addStarFan(profile, 0, 0, 0, WHITE, true);
    const face = this.registerMesh(this.renderer.uploadMesh(faceB, this.tex(pal.gradient)), faceB);
    const rimB = new MeshBuilder();
    rimB.addRibbon(profile.map((p) => ({ ...p, z: 0 })), 3, INK, true);
    rimB.addCircleStroke(0, 0, 0.01, R * 0.84, 2, withAlpha(pal.light, 0.62), 44);
    rimB.addCircleStroke(0, 0, 0.01, R * 0.91, 1.4, withAlpha(pal.dark, 0.35), 44);
    const rim = this.registerMesh(this.renderer.uploadMesh(rimB, this.white), rimB);
    let pockets: GpuMesh | undefined;
    if (spec.pockets) {
      const b = new MeshBuilder();
      const count = spec.teeth >= 24 ? 5 : 4;
      const pr = R * 0.145, orbit = R * 0.57, off = -Math.PI / 2 + 0.35;
      for (let k = 0; k < count; k++) {
        const a = off + (k / count) * Math.PI * 2;
        const cx = orbit * Math.cos(a), cy = orbit * Math.sin(a);
        b.addDisk(cx, cy, 0, pr, pr, 24, pal.pocket);
        b.addCircleStroke(cx, cy, 0, pr, 1.9, INK, 24);
        // Small inset highlight ellipse approximated as a thin ring.
        const ex = cx - 1.8, ey = cy - 2.2;
        const rx = pr * 0.52, ry = pr * 0.34;
        const pts: P3[] = [];
        for (let q = 0; q < 20; q++) {
          const t = (q / 20) * Math.PI * 2;
          pts.push({ x: ex + Math.cos(t) * rx, y: ey + Math.sin(t) * ry, z: 0.01 });
        }
        b.addRibbon(pts, 1.4, withAlpha(pal.ring, 0.3), true);
      }
      pockets = this.registerMesh(this.renderer.uploadMesh(b, this.white), b);
    }
    const glintB = new MeshBuilder();
    glintB.addRibbon(arcPts(0, 0, 0.02, R * 0.87, Math.PI * 1.12, Math.PI * 1.34, 12), 4, silk("#FFFFFF", 0.55), false, true);
    glintB.addRibbon(arcPts(0, 0, 0.02, R * 0.87, Math.PI * 1.40, Math.PI * 1.46, 5), 4, silk("#FFFFFF", 0.4), false, true);
    const hubR = R * spec.hub;
    glintB.addRibbon(arcPts(0, 0, 0.02, hubR * 0.86, Math.PI * 1.08, Math.PI * 1.45, 8), 2.6, silk("#FFFFFF", 0.6), false, true);
    const glints = this.registerMesh(this.renderer.uploadMesh(glintB, this.white), glintB);
    const hubOuterB = new MeshBuilder();
    hubOuterB.addDisk(0, 0, 0.03, hubR, hubR, 30, WHITE, true);
    const hubOuter = this.registerMesh(this.renderer.uploadMesh(hubOuterB, this.tex(pal.gradient)), hubOuterB);
    const hubDetB = new MeshBuilder();
    hubDetB.addCircleStroke(0, 0, 0, hubR, 2.6, INK, 30);
    hubDetB.addDisk(0, 0, 0.01, hubR * 0.62, hubR * 0.62, 24, pal.dark);
    hubDetB.addCircleStroke(0, 0, 0.01, hubR * 0.62, 1.9, INK, 24);
    hubDetB.addDisk(0, 0, 0.5, hubR * 0.28, hubR * 0.28, 16, pal.hub);
    hubDetB.addCircleStroke(0, 0, 0.5, hubR * 0.28, 1.6, INK, 16);
    const mx = R * 0.68 * Math.cos(0.4), my = R * 0.68 * Math.sin(0.4);
    hubDetB.addDisk(mx, my, 0.02, 4.4, 4.4, 16, silk("#FFF4D6"));
    hubDetB.addCircleStroke(mx, my, 0.02, 4.4, 1.8, INK, 16);
    const hubDetails = this.registerMesh(this.renderer.uploadMesh(hubDetB, this.white), hubDetB);
    const out = { sides, face, rim, pockets, glints, hubOuter, hubDetails };
    this.gears.set(key, out);
    return out;
  }

  private drawGear(spec: { teeth: number; module: number; depth: number; pockets: boolean; hub: number; palette: Palette },
    cx: number, cy: number, z: number, rotDeg: number, opacity: number, children?: () => void) {
    const m = this.gearMesh(spec);
    const model = mat4TranslateRotate(cx, cy, z, rotDeg);
    this.renderer.drawMesh(m.sides, model, opacity);
    this.renderer.drawMesh(m.face, model, opacity);
    this.renderer.drawMesh(m.rim, model, opacity);
    if (children) children();
    if (m.pockets) this.renderer.drawMesh(m.pockets, model, opacity);
    this.renderer.drawMesh(m.glints, mat4Translate(cx, cy, z), opacity);
    this.renderer.drawMesh(m.hubOuter, model, opacity);
    this.renderer.drawMesh(m.hubDetails, model, opacity);
  }

  private buildEscapeWheel() {
    const profile: P2[] = [];
    const ESCAPE_PROFILE = [
      { o: -0.5, r: 0.86 }, { o: -0.3, r: 0.92 }, { o: 0.0, r: 1.14 },
      { o: 0.15, r: 1.16 }, { o: 0.19, r: 0.95 }, { o: 0.5, r: 0.86 },
    ];
    const step = (Math.PI * 2) / ESCAPE_TEETH;
    for (let k = 0; k < ESCAPE_TEETH; k++) {
      for (const { o, r } of ESCAPE_PROFILE) {
        const a = (k + o) * step;
        profile.push({ x: 33 * r * Math.cos(a), y: 33 * r * Math.sin(a) });
      }
    }
    const sidesB = new MeshBuilder();
    addExtrudedSides(sidesB, profile, 0, -10);
    this.simple.set("escSides", this.registerMesh(this.renderer.uploadMesh(sidesB, this.white, {
      isSide: true, sideColor: silk("#B47A18"), sideDark: silk("#75500C"),
    }), sidesB));
    const faceB = new MeshBuilder();
    faceB.addStarFan(profile, 0, 0, 0, WHITE, true);
    this.simple.set("escFace", this.registerMesh(this.renderer.uploadMesh(faceB, this.tex("goldFace")), faceB));
    const detB = new MeshBuilder();
    detB.addRibbon(profile.map((p) => ({ ...p, z: 0 })), 3, INK, true);
    detB.addDisk(0, 0, 0.02, 23, 23, 32, silk("#0E2B4A"));
    detB.addCircleStroke(0, 0, 0.02, 23, 2.4, silk("#4E3309"), 32);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const cx = 15.5 * Math.cos(a), cy = 15.5 * Math.sin(a);
      detB.addDisk(cx, cy, 0.4, 4.6, 4.6, 16, silk("#0A1D32"));
      detB.addCircleStroke(cx, cy, 0.4, 4.6, 1.6, silk("#E8B64C"), 16);
    }
    this.simple.set("escDetails", this.registerMesh(this.renderer.uploadMesh(detB, this.white), detB));
    const innerB = new MeshBuilder();
    innerB.addDisk(0, 0, 0.6, 10, 10, 20, WHITE, true);
    this.simple.set("escInnerTex", this.registerMesh(this.renderer.uploadMesh(innerB, this.tex("steelFace")), innerB));
    const innerDetB = new MeshBuilder();
    innerDetB.addCircleStroke(0, 0, 0.6, 10, 2.2, INK, 20);
    innerDetB.addRibbon(arcPts(0, 0, 0, 29, Math.PI * 1.1, Math.PI * 1.34, 10), 3.6, silk("#FFFFFF", 0.55), false, true);
    this.simple.set("escInnerDet", this.registerMesh(this.renderer.uploadMesh(innerDetB, this.white), innerDetB));
  }

  private drawEscapeWheel(z: number, rotDeg: number, opacity: number) {
    const model = mat4TranslateRotate(E.x, E.y, z, rotDeg);
    this.renderer.drawMesh(this.simple.get("escSides") as GpuMesh, model, opacity);
    this.renderer.drawMesh(this.simple.get("escFace") as GpuMesh, model, opacity);
    this.renderer.drawMesh(this.simple.get("escDetails") as GpuMesh, model, opacity);
    this.renderer.drawMesh(this.simple.get("escInnerTex") as GpuMesh, model, opacity);
    this.renderer.drawMesh(this.simple.get("escInnerDet") as GpuMesh, model, opacity);
  }

  private buildPalletFork() {
    const dirAngle = (from: P2, to: P2) => Math.atan2(to.y - from.y, to.x - from.x);
    const toBalance = dirAngle(PALLET, BALANCE);
    const toEscape = dirAngle(PALLET, E);
    const tip = { x: 25 * Math.cos(toBalance), y: 25 * Math.sin(toBalance) };
    const hornL = { x: 25 * Math.cos(toBalance - 0.32), y: 25 * Math.sin(toBalance - 0.32) };
    const hornR = { x: 25 * Math.cos(toBalance + 0.32), y: 25 * Math.sin(toBalance + 0.32) };
    const mkArm = (sign: number) => {
      const a = toEscape + sign * 0.46;
      return {
        end: { x: 46 * Math.cos(a), y: 46 * Math.sin(a) },
        d: { x: 22 * Math.cos(a), y: 22 * Math.sin(a) },
      };
    };
    const aL = mkArm(-1), aR = mkArm(1);
    const armPath = (arm: any): P3[] => [
      { x: 0, y: 0, z: 0 }, { x: arm.d.x, y: arm.d.y, z: 0 }, { x: arm.end.x, y: arm.end.y, z: 0 },
    ];
    const armDarkB = new MeshBuilder();
    for (const arm of [aL, aR]) armDarkB.addRibbon(armPath(arm), 13, INK, false, true);
    this.simple.set("palletArmDark", this.registerMesh(this.renderer.uploadMesh(armDarkB, this.white), armDarkB));
    const armLightB = new MeshBuilder();
    for (const arm of [aL, aR]) armLightB.addRibbon(armPath(arm), 8, silk("#C9DBEC"), false, true);
    this.simple.set("palletArmLight", this.registerMesh(this.renderer.uploadMesh(armLightB, this.white), armLightB));
    const bodyB = new MeshBuilder();
    const body = [{ x: -7, y: 0 }, tip, { x: 7, y: 0 }];
    bodyB.addPolygon(body, 0, silk("#A9C2DA"), false);
    bodyB.addRibbon(body.map((p) => ({ ...p, z: 0 })), 3, INK, true);
    this.simple.set("palletBody", this.registerMesh(this.renderer.uploadMesh(bodyB, this.white), bodyB));
    const hornDarkB = new MeshBuilder();
    const hornPts = [{ ...hornL, z: 0 }, { ...tip, z: 0 }, { ...hornR, z: 0 }];
    hornDarkB.addRibbon(hornPts, 12, INK, false, true);
    this.simple.set("palletHornDark", this.registerMesh(this.renderer.uploadMesh(hornDarkB, this.white), hornDarkB));
    const hornLightB = new MeshBuilder();
    hornLightB.addRibbon(hornPts, 7, silk("#E6F2FD"), false, true);
    this.simple.set("palletHornLight", this.registerMesh(this.renderer.uploadMesh(hornLightB, this.white), hornLightB));
    const stonesB = new MeshBuilder();
    for (const arm of [aL, aR]) {
      const p = arm.end;
      const pts = [
        { x: p.x - 5, y: p.y, z: 1 }, { x: p.x, y: p.y - 6, z: 1 },
        { x: p.x + 5, y: p.y, z: 1 }, { x: p.x, y: p.y + 6, z: 1 },
      ];
      stonesB.addPolygon(pts, 1, silk("#E54858"), false);
      stonesB.addRibbon(pts, 2.2, silk("#6E1420"), true);
    }
    this.simple.set("palletStones", this.registerMesh(this.renderer.uploadMesh(stonesB, this.white), stonesB));
    const pivotB = new MeshBuilder();
    pivotB.addDisk(0, 0, 1, 9, 9, 24, WHITE, true);
    this.simple.set("palletPivotTex", this.registerMesh(this.renderer.uploadMesh(pivotB, this.tex("goldFace")), pivotB));
    const pivotDetB = new MeshBuilder();
    pivotDetB.addCircleStroke(0, 0, 1, 9, 2.4, INK, 24);
    pivotDetB.addDisk(0, 0, 1.5, 3.4, 3.4, 16, silk("#7B1C28"));
    this.simple.set("palletPivotDet", this.registerMesh(this.renderer.uploadMesh(pivotDetB, this.white), pivotDetB));
  }

  private drawPalletFork(z: number, forkDeg: number, opacity: number) {
    const model = mat4TranslateRotate(PALLET.x, PALLET.y, z, forkDeg);
    for (const key of ["palletArmDark", "palletArmLight", "palletBody", "palletHornDark", "palletHornLight", "palletStones", "palletPivotTex", "palletPivotDet"]) {
      this.renderer.drawMesh(this.simple.get(key) as GpuMesh, model, opacity);
    }
  }

  private buildBalance() {
    this.buildRing("balanceRing", {
      rOuter: 64, rInner: 53, zFront: 0, zBack: -9, n: 48, tex: "goldFace",
      sideFill: silk("#C69228"), sideDark: silk("#7B550E"), edge: INK, edgeWidth: 2.2,
    });
    this.solid("balanceShadow", (b) => b.addCircleStroke(0, 0, 7, 43, 8, silk("#081B30", 0.24), 44));
    this.solid("balanceArc", (b) => b.addRibbon(arcPts(0, 0, 0.4, 59.5, Math.PI * 1.05, Math.PI * 1.34, 12), 4, silk("#FFFFFF", 0.62), false, true));
    const wheelB = new MeshBuilder();
    for (let k = 0; k < 3; k++) {
      const a = Math.PI / 2 + (k * Math.PI * 2) / 3;
      const p1 = { x: 12 * Math.cos(a), y: 12 * Math.sin(a), z: 1 };
      const p2 = { x: 54 * Math.cos(a), y: 54 * Math.sin(a), z: 1 };
      wheelB.addRibbon([p1, p2], 11, INK, false, true);
      wheelB.addRibbon([p1, p2], 6.5, silk("#CFE1F2"), false, true);
    }
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI * 2) / 12;
      const cx = 61 * Math.cos(a), cy = 61 * Math.sin(a);
      wheelB.addDisk(cx, cy, 0.8, 3.6, 3.6, 12, silk("#FFE39B"));
      wheelB.addCircleStroke(cx, cy, 0.8, 3.6, 1.3, silk("#5A3B0A"), 12);
    }
    this.simple.set("balanceWheel", this.registerMesh(this.renderer.uploadMesh(wheelB, this.white), wheelB));
    const hubSteelB = new MeshBuilder();
    hubSteelB.addDisk(0, 0, 1.5, 22, 22, 32, WHITE, true);
    this.simple.set("balanceHubSteel", this.registerMesh(this.renderer.uploadMesh(hubSteelB, this.tex("steelFace")), hubSteelB));
    const hubGoldB = new MeshBuilder();
    hubGoldB.addDisk(0, 0, 2, 12, 12, 24, WHITE, true);
    this.simple.set("balanceHubGold", this.registerMesh(this.renderer.uploadMesh(hubGoldB, this.tex("goldFace")), hubGoldB));
    const hubDetB = new MeshBuilder();
    hubDetB.addCircleStroke(0, 0, 1.5, 22, 2.8, INK, 32);
    hubDetB.addCircleStroke(0, 0, 2, 12, 2.4, INK, 24);
    hubDetB.addDisk(0, 0, 2.5, 4.6, 4.6, 16, silk("#5B3B08"));
    hubDetB.addCircleStroke(0, 0, 2.5, 4.6, 1.6, INK, 16);
    this.simple.set("balanceHubDet", this.registerMesh(this.renderer.uploadMesh(hubDetB, this.white), hubDetB));
  }

  private renderScene(state: WatchState, frame: number, caption: string) {
    const renderer = this.renderer;
    const p = projector(state.camera);
    const proj = projectorMatrix(state.camera);
    this.curProj = proj;
    this.curCam = state.camera;
    renderer.setProjection(proj, state.camera);
    renderer.resetDrawStats();
    this.stats.dynamicGeometryMs = 0;
    const rootModel = mat4Identity();
    const w = state.weights;

    // Backdrop
    const base = p(0, 0, -40);
    const shadowC = p(0, 0, -45);
    const shadowY = p(0, 250, -45).y;
    const shadowScale = Math.abs(p(100, 0, -45).x - shadowC.x) / 100;
    renderer.drawBackdrop(base.y, [shadowC.x, shadowY], [292 * shadowScale, 46 * shadowScale], 0.55);

    // Case straps
    renderer.drawMesh(this.simple.get("strapFill") as GpuMesh, rootModel);
    renderer.drawMesh(this.simple.get("strapStroke") as GpuMesh, rootModel);
    renderer.drawMesh(this.simple.get("strapStitch") as GpuMesh, rootModel);
    for (const key of ["caseRing", "caseRehaut"]) {
      const rg = this.rings.get(key)!;
      renderer.drawMesh(rg.sides, rootModel);
      renderer.drawMesh(rg.sideLines, rootModel);
      renderer.drawMesh(rg.front, rootModel);
      renderer.drawMesh(rg.edge, rootModel);
    }
    renderer.drawMesh(this.simple.get("caseArcs") as GpuMesh, rootModel);

    // Crown (screen-space geometry matching the production billboard details)
    this.drawCrownScreen(state, p);

    // Stem (screen-space thick line, matching the production SVG stroke geometry)
    {
      const zCw = layerZ(1, state.explode) + 26;
      const s = p(287, 0, 12), e = p(CROWN_WHEEL.x, CROWN_WHEEL.y, zCw);
      const sc = this.screenScaleAt(p, (287 + CROWN_WHEEL.x) / 2, CROWN_WHEEL.y / 2, (12 + zCw) / 2);
      const t0 = performance.now();
      const b = new MeshBuilder();
      const p0 = { x: s.x, y: s.y, z: 0 };
      const p1 = { x: e.x, y: e.y, z: 0 };
      b.addRibbon([p0, p1], 12 * sc, INK, false, true);
      b.addRibbon([p0, p1], 8.5 * sc, silk("#B9CCE0"), false, true);
      b.addRibbon([p0, p1], 2.6 * sc, silk("#F6FBFF", 0.75), false, true);
      if (state.phase === "store") {
        b.addDashedRibbon([p0, p1], 3.4 * sc, silk("#4A7FB2", 0.85), 9 * sc, 13 * sc);
      }
      this.stats.dynamicGeometryMs += performance.now() - t0;
      this.drawScreenMesh("stem", this.white, b, Math.max(0.45, w[1]));
    }

    // Baseplate
    renderer.drawMesh(this.simple.get("plateEdgeFill") as GpuMesh, rootModel);
    renderer.drawMesh(this.simple.get("plateEdgeStroke") as GpuMesh, rootModel);
    renderer.drawMesh(this.simple.get("plateFaceFill") as GpuMesh, rootModel);
    renderer.drawMesh(this.simple.get("plateFaceStroke") as GpuMesh, rootModel);
    renderer.drawMesh(this.simple.get("plateDecor") as GpuMesh, rootModel);
    renderer.drawMesh(this.simple.get("jewels") as GpuMesh, rootModel);
    renderer.drawMesh(this.simple.get("screws") as GpuMesh, rootModel);
    if (state.phase === "release") {
      renderer.drawMesh(this.simple.get("releaseRing") as GpuMesh, rootModel, 0.18 + 0.12 * Math.sin(state.frame * 0.2));
    }

    // Barrel layer
    const z1 = layerZ(1, state.explode);
    const z2 = layerZ(2, state.explode);
    const z3 = layerZ(3, state.explode);
    const z4 = layerZ(4, state.explode);
    const z5 = layerZ(5, state.explode);
    const z6 = layerZ(6, state.explode);
    const top = z1 + 26;
    const op1 = w[1];
    const barrelSpec = { teeth: BARREL_TEETH, module: WATCH_MODULE, depth: 16, pockets: false, hub: 0.14, palette: GOLD };
    const centerPinionSpec = { teeth: CENTER_PINION_TEETH, module: WATCH_MODULE, depth: 16, pockets: false, hub: 0.34, palette: STEEL };
    const crownSpec = { teeth: CROWN_TEETH, module: 4, depth: 10, pockets: false, hub: 0.3, palette: STEEL };
    const ratchetSpec = { teeth: RATCHET_TEETH, module: 4, depth: 11, pockets: false, hub: 0.28, palette: BLUE };
    this.drawGear(barrelSpec, B.x, B.y, z1, state.barrelDeg, op1, () => {
      const model = mat4Translate(B.x, B.y, z1);
      renderer.drawMesh(this.simple.get("springWellFill") as GpuMesh, model, op1);
      renderer.drawMesh(this.simple.get("springWellStroke") as GpuMesh, model, op1);
      renderer.drawMesh(this.simple.get("springWellInner") as GpuMesh, model, op1);
      // mainspring
      {
        const t0 = performance.now();
        const springWidth = 6.5;
        const pts = spiralPts(B.x, B.y, z1 + 1.2, 16, 73 + (59 - 73) * state.tension,
          4.1 + (6.9 - 4.1) * state.tension, state.barrelDeg, 0);
        const b = new MeshBuilder();
        b.addRibbon(pts, springWidth + 4.5, silk("#06121F", 0.7), false, true);
        b.addRibbon(pts, springWidth, silk("#1E5A94"), false, true);
        b.addRibbon(pts, springWidth * 0.34, silk("#8CCBFF", 0.9), false, true);
        const d = this.dyn("mainspring");
        d.update(b);
        this.stats.dynamicGeometryMs += performance.now() - t0;
        renderer.drawMesh(d, rootModel, op1);
      }
      renderer.drawMesh(this.simple.get("barrelCap") as GpuMesh, model, op1);
      renderer.drawMesh(this.simple.get("barrelCapStroke") as GpuMesh, model, op1);
      renderer.drawMesh(this.simple.get("barrelCapArc") as GpuMesh, model, op1);
    });
    this.drawGear(centerPinionSpec, C.x, C.y, z1, state.centerDeg, op1);
    this.drawGear(crownSpec, CROWN_WHEEL.x, CROWN_WHEEL.y, top, state.crownDeg, op1);
    this.drawGear(ratchetSpec, B.x, B.y, top, state.ratchetDeg, op1);
    // barrel rod connector C z1 -> z2
    this.drawRod(state, C, z1 - 4, C, z2 - 3, 11, "#DCEBFA", op1, "rodBarrel");
    if (state.phase === "store") {
      const t0 = performance.now();
      const b = new MeshBuilder();
      for (let i = 0; i < 3; i++) {
        const a = state.crownDeg * DEG + (i * Math.PI * 2) / 3;
        const pts: P3[] = [];
        for (let q = 0; q <= 10; q++) {
          const ang = a + (0.85 * q) / 10;
          pts.push({ x: CROWN_WHEEL.x + 52 * Math.cos(ang), y: CROWN_WHEEL.y + 52 * Math.sin(ang), z: top + 2 });
        }
        b.addRibbon(pts, 4, silk("#7FD2FF", 0.78), false, true);
      }
      const d = this.dyn("windingArcs");
      d.update(b);
      this.stats.dynamicGeometryMs += performance.now() - t0;
      renderer.drawMesh(d, rootModel, op1 * smooth(state.frame / 12));
    }

    // Going train
    const centerWheelSpec = { teeth: CENTER_WHEEL_TEETH, module: WATCH_MODULE, depth: 12, pockets: true, hub: 0.22, palette: GOLD };
    const thirdWheelSpec = { teeth: THIRD_WHEEL_TEETH, module: WATCH_MODULE, depth: 12, pockets: true, hub: 0.22, palette: STEEL };
    const fourthWheelSpec = { teeth: FOURTH_WHEEL_TEETH, module: WATCH_MODULE, depth: 12, pockets: true, hub: 0.22, palette: GOLD };
    const thirdPinionSpec = { teeth: THIRD_PINION_TEETH, module: WATCH_MODULE, depth: 16, pockets: false, hub: 0.34, palette: STEEL };
    const fourthPinionSpec = { teeth: FOURTH_PINION_TEETH, module: WATCH_MODULE, depth: 16, pockets: false, hub: 0.34, palette: STEEL };
    const escapePinionSpec = { teeth: ESCAPE_PINION_TEETH, module: WATCH_MODULE, depth: 16, pockets: false, hub: 0.36, palette: STEEL };

    const op2 = w[2], op3 = w[3], op4 = w[4];
    this.drawRod(state, T, z2 - 4, T, z3 - 3, 11, "#DCEBFA", op2, "rodT");
    this.drawGear(centerWheelSpec, C.x, C.y, z2, state.centerDeg, op2);
    this.drawGear(thirdPinionSpec, T.x, T.y, z2, state.thirdDeg, op2);
    this.drawRod(state, F, z3 - 4, F, z4 - 3, 11, "#DCEBFA", op3, "rodF");
    this.drawGear(thirdWheelSpec, T.x, T.y, z3, state.thirdDeg, op3);
    this.drawGear(fourthPinionSpec, F.x, F.y, z3, state.fourthDeg, op3);
    this.drawRod(state, E, z4 - 4, E, z5 - 3, 11, "#DCEBFA", op4, "rodE");
    this.drawGear(fourthWheelSpec, F.x, F.y, z4, state.fourthDeg, op4);
    this.drawGear(escapePinionSpec, E.x, E.y, z4, state.escapeDeg, op4);
    if (state.flow > 0.01) {
      const t0 = performance.now();
      const flowSegs = [[B, C, z1, z2], [C, T, z2, z3], [T, F, z3, z4]] as const;
      const b = new MeshBuilder();
      flowSegs.forEach(([a, bb, za, zb], i) => {
        const s0 = p(a.x, a.y, za + 2), s1 = p(bb.x, bb.y, zb + 2);
        const sc = this.screenScaleAt(p, (a.x + bb.x) / 2, (a.y + bb.y) / 2, (za + zb) / 2 + 2);
        b.addRibbon([{ x: s0.x, y: s0.y, z: 0 }, { x: s1.x, y: s1.y, z: 0 }], 5 * sc, silk("#4FB7FF", 0.32), false, true);
        for (let k = 0; k < 3; k++) {
          const u = (((state.frame * 0.04 + i * 0.27 + k / 3) % 1) + 1) % 1;
          const x = a.x + (bb.x - a.x) * u, y = a.y + (bb.y - a.y) * u;
          const z = za + 2 + (zb - za) * u + 1;
          const sp = p(x, y, z);
          b.addDisk(sp.x, sp.y, 0, 10, 10, 18, silk("#5FC7FF", 0.23));
          b.addDisk(sp.x, sp.y, 0, 4.2, 4.2, 16, silk("#DFF5FF"));
          b.addCircleStroke(sp.x, sp.y, 0, 4.2, 1.6, silk("#2CA4F2"), 16);
        }
      });
      this.stats.dynamicGeometryMs += performance.now() - t0;
      this.drawScreenMesh("energyFlow", this.white, b, state.flow);
    }

    // Escapement
    const op5 = w[5];
    this.drawEscapeWheel(z5, state.escapeDeg, op5);
    this.drawPalletFork(z5 + 15, state.forkDeg, op5);
    this.drawRod(state, BALANCE, z5 - 6, BALANCE, z6 - 4, 9, "#E4F1FF", 1, "rodBalance");

    const op6 = w[6];
    if (op6 > 0.004) {
      const balBase = mat4Translate(BALANCE.x, BALANCE.y, z6);
      renderer.drawMesh(this.simple.get("balanceShadow") as GpuMesh, balBase, op6);
      // hairspring
      {
        const t0 = performance.now();
        const breath = Math.abs(state.balanceDeg) / 122;
        const pts = spiralPts(BALANCE.x, BALANCE.y, z6 + 8, 8, 40, 5.6, state.balanceDeg * 0.42, breath);
        const b = new MeshBuilder();
        b.addRibbon(pts, 5.2, silk("#071727", 0.55), false, true);
        b.addRibbon(pts, 2.8, silk("#3D8FE0"), false, true);
        b.addRibbon(pts, 0.9, silk("#B9E0FF", 0.85), false, true);
        const d = this.dyn("hairspring");
        d.update(b);
        this.stats.dynamicGeometryMs += performance.now() - t0;
        renderer.drawMesh(d, rootModel, op6);
      }
      const ring = this.rings.get("balanceRing")!;
      const wheelModel = mat4TranslateRotate(BALANCE.x, BALANCE.y, z6, state.balanceDeg);
      renderer.drawMesh(ring.sides, wheelModel, op6);
      renderer.drawMesh(ring.sideLines, wheelModel, op6);
      renderer.drawMesh(ring.front, wheelModel, op6);
      renderer.drawMesh(ring.edge, wheelModel, op6);
      renderer.drawMesh(this.simple.get("balanceArc") as GpuMesh, balBase, op6);
      renderer.drawMesh(this.simple.get("balanceWheel") as GpuMesh, wheelModel, op6);
      renderer.drawMesh(this.simple.get("balanceHubSteel") as GpuMesh, wheelModel, op6);
      renderer.drawMesh(this.simple.get("balanceHubGold") as GpuMesh, wheelModel, op6);
      renderer.drawMesh(this.simple.get("balanceHubDet") as GpuMesh, wheelModel, op6);
      // Impulse jewel (dynamic in world space)
      {
        const t0 = performance.now();
        const rot = state.balanceDeg * DEG;
        const pinAngle = Math.atan2(PALLET.y - BALANCE.y, PALLET.x - BALANCE.x) + rot * 0.9;
        const px = BALANCE.x + 18 * Math.cos(pinAngle), py = BALANCE.y + 18 * Math.sin(pinAngle);
        const b = new MeshBuilder();
        b.addDisk(px, py, z6 + 2, 5.4, 5.4, 16, silk("#E54858"));
        b.addCircleStroke(px, py, z6 + 2, 5.4, 2, silk("#6E1420"), 16);
        b.addDisk(px - 1.5, py - 1.7, z6 + 2.02, 1.7, 1.7, 12, silk("#FFC3CA", 0.85));
        const d = this.dyn("impulseJewel");
        d.update(b);
        this.stats.dynamicGeometryMs += performance.now() - t0;
        renderer.drawMesh(d, rootModel, op6);
      }
    }
    this.renderTopAssembly(state, p, proj);
    void frame; void caption;
    this.stats.drawCalls = renderer.drawStats.calls;
    this.stats.triangles = renderer.drawStats.triangles;
  }

  private drawScreenMesh(name: string, texture: WebGLTexture, builder: MeshBuilder, opacity = 1) {
    const renderer = this.renderer;
    renderer.setProjection(orthoPixelMatrix(renderer.width, renderer.height), { yaw: 0, pitch: 0 });
    const d = this.dyn(name, texture);
    d.update(builder);
    renderer.drawMesh(d, mat4Identity(), opacity);
    renderer.setProjection(this.curProj, this.curCam);
  }

  private screenScaleAt(p: ReturnType<typeof projector>, cx: number, cy: number, z: number) {
    return Math.abs(p(cx + 100, cy, z).x - p(cx, cy, z).x) / 100;
  }

  private drawRod(state: WatchState, a: P2, zA: number, b: P2, zB: number, width: number, color: string, opacity: number, name: string) {
    const t0 = performance.now();
    const p = projector(state.camera);
    const s = p(a.x, a.y, zA), e = p(b.x, b.y, zB);
    const midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2, midZ = (zA + zB) / 2;
    const sc = this.screenScaleAt(p, midX, midY, midZ);
    const w = Math.max(2, width * sc);
    const builder = new MeshBuilder();
    const p0 = { x: s.x, y: s.y, z: 0 }, p1 = { x: e.x, y: e.y, z: 0 };
    builder.addRibbon([p0, p1], w + 3.5, INK, false, true);
    builder.addRibbon([p0, p1], w, silk("#6E89A5"), false, true);
    builder.addRibbon([p0, p1], w * 0.38, silk(color, 0.9), false, true);
    this.stats.dynamicGeometryMs += performance.now() - t0;
    this.drawScreenMesh(name, this.white, builder, opacity);
  }

  private drawCrownScreen(state: WatchState, p: ReturnType<typeof projector>) {
    const renderer = this.renderer;
    const scale = Math.abs(p(100, 0, 10).x - p(0, 0, 10).x) / 100;
    const cp = p(CROWN.x, CROWN.y, 8);
    const ortho = orthoPixelMatrix(renderer.width, renderer.height);
    renderer.setProjection(ortho, { yaw: 0, pitch: 0 });
    // Soft shadow
    {
      const t0 = performance.now();
      const b = new MeshBuilder();
      b.addDisk(cp.x, cp.y + 4 * scale, 0, 19 * scale * 1.45, 29 * scale * 1.25, 32, BLACK_SHADOW, true);
      const d = this.dyn("crownShadow", this.tex("softShadow"));
      d.update(b);
      this.stats.dynamicGeometryMs += performance.now() - t0;
      renderer.drawMesh(d, mat4Identity(), 0.45);
    }
    // Crown face (rounded rect)
    {
      const t0 = performance.now();
      const pts = roundedRect(cp.x, cp.y, 32 * scale, 54 * scale, 10 * scale, 5);
      const b = new MeshBuilder();
      b.addPolygon(pts, 0, WHITE, true);
      b.addRibbon(pts.map((q) => ({ ...q, z: 0 })), 3 * scale, INK, true);
      const d = this.dyn("crownFace", this.tex("crownFace"));
      d.update(b);
      this.stats.dynamicGeometryMs += performance.now() - t0;
      renderer.drawMesh(d, mat4Identity());
    }
    // Ridges + highlight
    {
      const t0 = performance.now();
      const b = new MeshBuilder();
      for (let k = 0; k < 7; k++) {
        const a = state.crownDeg * DEG * 1.4 + k * ((Math.PI * 2) / 7);
        const y = Math.sin(a) * 21 * scale;
        const o = Math.cos(a) * 0.5 + 0.5;
        b.addRibbon([
          { x: cp.x - 12 * scale, y: cp.y + y, z: 0 },
          { x: cp.x + 12 * scale, y: cp.y + y, z: 0 },
        ], 3.2 * scale, silk("#3C5672", 0.25 + 0.6 * o), false, true);
      }
      b.addRibbon([
        { x: cp.x - 9 * scale, y: cp.y - 20 * scale, z: 0 },
        { x: cp.x - 9 * scale, y: cp.y + 14 * scale, z: 0 },
      ], 3 * scale, silk("#FFFFFF", 0.55), false, true);
      const d = this.dyn("crownLines");
      d.update(b);
      this.stats.dynamicGeometryMs += performance.now() - t0;
      renderer.drawMesh(d, mat4Identity());
    }
    renderer.setProjection(this.curProj, this.curCam);
  }

  private buildTopAssemblyStatic() {
    this.textured("dialRimFill", "dialRim", (b) => b.addDisk(0, 0, -1, 232, 232, 64, WHITE, true));
    this.solid("dialRimStroke", (b) => b.addCircleStroke(0, 0, -1, 232, 3, INK, 64));
    this.textured("dialFaceFill", "dialFace", (b) => b.addDisk(0, 0, 0, 230, 230, 64, WHITE, true));
    this.solid("dialFaceStroke", (b) => b.addCircleStroke(0, 0, 0, 230, 1.6, silk("#B8D6EE"), 64));
    this.solid("dialRings", (b) => {
      for (const r of [208, 176, 138, 96]) b.addCircleStroke(0, 0, 0.3, r, 1.2, silk("#8EC5F2", 0.13), 64);
    });
    this.solid("dialTicks", (b) => {
      for (let i = 0; i < 60; i++) {
        const major = i % 5 === 0;
        const pts = localRadialBarQuad(0, 0, 0.6, i * 6, major ? 182 : 187, 194, major ? 2.4 : 1.1);
        b.addPolygon(pts.map((p) => ({ x: p.x, y: p.y })), 0.6,
          major ? silk("#E8F3FF", 0.88) : silk("#8FAEC9", 0.58), false);
      }
    });
    this.solid("dialSubdial", (b) => {
      b.addDisk(F.x, F.y, 0.5, 44, 44, 40, silk("#081D35", 0.72));
      b.addCircleStroke(F.x, F.y, 0.5, 44, 2, silk("#C7DDF0"), 40);
    });
    this.solid("dialSubTicks", (b) => {
      for (let i = 0; i < 60; i++) {
        const major = i % 5 === 0;
        const pts = localRadialBarQuad(F.x, F.y, 0.8, i * 6 - 90, major ? 34 : 37, 41, major ? 1.6 : 0.8);
        b.addPolygon(pts.map((p) => ({ x: p.x, y: p.y })), 0.8,
          major ? silk("#D9E9F7", 0.9) : silk("#D9E9F7", 0.55), false);
      }
    });
    this.textured("crystalFill", "crystalGlass", (b) => b.addDisk(0, 0, 14, 231, 231, 64, WHITE, true));
    this.solid("crystalStroke", (b) => b.addCircleStroke(0, 0, 14, 231, 2.6, silk("#EAF8FF"), 64));
    this.solid("crystalGlint", (b) => {
      b.addPolygon([{ x: -175, y: -95 }, { x: -58, y: -150 }, { x: -122, y: 132 }, { x: -205, y: 70 }],
        14, silk("#FFFFFF", 0.10), false);
    });
    this.solid("crystalArcs", (b) => {
      b.addRibbon(arcPts(0, 0, 14.5, 214, Math.PI * 1.06, Math.PI * 1.28, 16), 7, silk("#FFFFFF", 0.55), false, true);
      b.addRibbon(arcPts(0, 0, 14.5, 214, Math.PI * 1.31, Math.PI * 1.35, 6), 7, silk("#FFFFFF", 0.38), false, true);
      b.addRibbon(arcPts(0, 0, 14.5, 208, Math.PI * 0.08, Math.PI * 0.32, 14), 3.2, silk("#DFF4FF", 0.36), false, true);
    });
    // Chapter ring static geometry
    {
      const sidesB = new MeshBuilder();
      const n = 64, zF = 1.2, zB = 0.2, r = 228;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const a0 = (i / n) * Math.PI * 2, a1 = (j / n) * Math.PI * 2;
        const am = (a0 + a1) / 2;
        const nx = Math.cos(am), ny = Math.sin(am);
        const f0 = { x: Math.cos(a0) * r, y: Math.sin(a0) * r };
        const f1 = { x: Math.cos(a1) * r, y: Math.sin(a1) * r };
        const v0 = sidesB.vertex(f0.x, f0.y, zF, 0, 0, WHITE, nx, ny);
        const v1 = sidesB.vertex(f1.x, f1.y, zF, 0, 0, WHITE, nx, ny);
        const v2 = sidesB.vertex(f1.x, f1.y, zB, 0, 0, WHITE, nx, ny);
        const v3 = sidesB.vertex(f0.x, f0.y, zB, 0, 0, WHITE, nx, ny);
        sidesB.quadIdx(v0, v1, v2, v3);
      }
      this.simple.set("chapterSides", this.registerMesh(this.renderer.uploadMesh(sidesB, this.white, {
        isSide: true, sideColor: silk("#6987A3"), sideDark: silk("#31485F"),
      }), sidesB));
      const frontB = new MeshBuilder();
      frontB.addAnnulus(0, 0, 1.2, 228, 192, 64, silk("rgba(8,28,48,0.42)"));
      this.simple.set("chapterFront", this.registerMesh(this.renderer.uploadMesh(frontB, this.white), frontB));
      const edgeB = new MeshBuilder();
      edgeB.addCircleStroke(0, 0, 1.2, 228, 2.2, silk("#D7E9F8"), 64);
      edgeB.addCircleStroke(0, 0, 1.2, 192, 2.2, silk("#D7E9F8"), 64);
      this.simple.set("chapterEdge", this.registerMesh(this.renderer.uploadMesh(edgeB, this.white), edgeB));
      const goldB = new MeshBuilder();
      const steelB = new MeshBuilder();
      const outlineB = new MeshBuilder();
      for (let i = 0; i < 12; i++) {
        const angle = i * 30 - 90;
        const major = i % 3 === 0;
        const pts = localRadialBarQuad(0, 0, 1.6, angle, major ? 176 : 180, major ? 204 : 199, major ? 7.2 : 4.2);
        const flat = pts.map((p) => ({ x: p.x, y: p.y }));
        if (major) goldB.addPolygon(flat, 1.6, WHITE, true);
        else steelB.addPolygon(flat, 1.6, WHITE, true);
        outlineB.addRibbon(pts, 1.5, INK, true);
      }
      this.simple.set("chapterMarkersGold", this.registerMesh(this.renderer.uploadMesh(goldB, this.tex("goldHand")), goldB));
      this.simple.set("chapterMarkersSteel", this.registerMesh(this.renderer.uploadMesh(steelB, this.tex("steelFace")), steelB));
      this.simple.set("chapterOutline", this.registerMesh(this.renderer.uploadMesh(outlineB, this.white), outlineB));
      const ticksB = new MeshBuilder();
      for (let i = 0; i < 60; i++) {
        if (i % 5 === 0) continue;
        const pts = localRadialBarQuad(0, 0, 1.6, i * 6 - 90, 187, 198, 1.25);
        ticksB.addPolygon(pts.map((p) => ({ x: p.x, y: p.y })), 1.6, silk("#D6E8F7", 0.82), false);
      }
      this.simple.set("chapterMinuteTicks", this.registerMesh(this.renderer.uploadMesh(ticksB, this.white), ticksB));
      const secB = new MeshBuilder();
      secB.addCircleStroke(F.x, F.y, 2.2, 45, 2.2, silk("#DCEBF8", 0.9), 40);
      this.simple.set("chapterSecondsRing", this.registerMesh(this.renderer.uploadMesh(secB, this.white), secB));
    }
  }

  private ensureDialText() {
    if (this.dialText1 && this.dialText2) return;
    try {
      if (!document.fonts.check('700 96px "Fredoka"') || !document.fonts.check('600 48px "Fredoka"')) return;
    } catch { /* proceed if FontFaceSet unavailable */ }
    if (!this.dialText1) this.dialText1 = makeTextTexture(this.gl, "MÉCANIQUE", "#E3F1FF", 700, 96, (4.5 / 21) * 96);
    if (!this.dialText2) this.dialText2 = makeTextTexture(this.gl, "MECHANICAL · 15 JEWELS", "#9EC4E5", 600, 48, (3 / 10.5) * 48);
  }

  private drawScreenBuilderNow(name: string, tex: WebGLTexture, b: MeshBuilder, opacity: number) {
    const d = this.dyn(name, tex);
    d.update(b);
    this.renderer.drawMesh(d, mat4Identity(), opacity);
  }

  private drawDialTextTexture(meta: TextTexture, p: (x: number, y: number, z: number) => P2,
    cx: number, cy: number, worldZ: number, fontPx: number, lift: number, opacity: number, name: string) {
    const pos = p(cx, cy, worldZ);
    const sc = fontPx / meta.baseSize;
    const w = meta.width * sc;
    const h = meta.height * sc;
    const left = pos.x - w / 2;
    const top = pos.y - 420 * lift - meta.baseline * sc;
    const b = new MeshBuilder();
    const v0 = b.vertex(left, top, 0, 0, 0, WHITE);
    const v1 = b.vertex(left + w, top, 0, 1, 0, WHITE);
    const v2 = b.vertex(left + w, top + h, 0, 1, 1, WHITE);
    const v3 = b.vertex(left, top + h, 0, 0, 1, WHITE);
    b.quadIdx(v0, v1, v2, v3);
    this.drawScreenBuilderNow(name, meta.tex, b, opacity);
  }

  private drawHandsScreen(state: WatchState, p: (x: number, y: number, z: number) => P2, zH: number, handsOpacity: number) {
    const renderer = this.renderer;
    const scale = this.screenScaleAt(p, 0, 0, zH);
    const hour = handPolygonScreen(p, C.x, C.y, zH, state.hourDeg, 114, 8.2 * scale);
    const minute = handPolygonScreen(p, C.x, C.y, zH, state.minuteDeg, 168, 6.4 * scale);
    const second = handPolygonScreen(p, F.x, F.y, zH, state.secondDeg, 36, 2.5 * scale);
    const cCap = p(C.x, C.y, zH + 1);
    const fCap = p(F.x, F.y, zH + 1);
    renderer.setProjection(orthoPixelMatrix(renderer.width, renderer.height), { yaw: 0, pitch: 0 });
    const draw = (name: string, tex: WebGLTexture, b: MeshBuilder, op = handsOpacity) => this.drawScreenBuilderNow(name, tex, b, op);
    // Shadows
    {
      const b = new MeshBuilder();
      for (const poly of [hour, minute, second]) {
        b.addPolygon(poly.map((q) => ({ x: q.x + 7, y: q.y + 10 })), 0, silk("#020A14", 0.32), false);
      }
      draw("handShadow", this.white, b);
    }
    // Hour hand
    {
      const b = new MeshBuilder();
      b.addPolygon(hour, 0, WHITE, true);
      draw("handHourFill", this.tex("goldHand"), b);
      const st = new MeshBuilder();
      st.addRibbon(hour.map((q) => ({ x: q.x, y: q.y, z: 0 })), 2.4 * scale, INK, true);
      draw("handHourStroke", this.white, st);
    }
    // Minute hand
    {
      const b = new MeshBuilder();
      b.addPolygon(minute, 0, WHITE, true);
      draw("handMinuteFill", this.tex("steelHand"), b);
      const st = new MeshBuilder();
      st.addRibbon(minute.map((q) => ({ x: q.x, y: q.y, z: 0 })), 2.4 * scale, INK, true);
      draw("handMinuteStroke", this.white, st);
    }
    // Second hand
    {
      const b = new MeshBuilder();
      b.addPolygon(second, 0, silk("#45A9FF"), false);
      draw("handSecondFill", this.white, b);
      const st = new MeshBuilder();
      st.addRibbon(second.map((q) => ({ x: q.x, y: q.y, z: 0 })), 1.8 * scale, INK, true);
      draw("handSecondStroke", this.white, st);
    }
    // Lume bars
    {
      const b = new MeshBuilder();
      const hp = projectedRadialBarQuad(p, C.x, C.y, zH + 1.4, state.hourDeg - 90, 28, 84, 1.5 * scale);
      b.addPolygon(hp, 0, silk("#FFF7E0", 0.9), false);
      draw("handLumeHour", this.white, b);
      const b2 = new MeshBuilder();
      const mp = projectedRadialBarQuad(p, C.x, C.y, zH + 1.4, state.minuteDeg - 90, 26, 124, 1.3 * scale);
      b2.addPolygon(mp, 0, silk("#F4FBFF", 0.9), false);
      draw("handLumeMinute", this.white, b2);
    }
    // Center cap (gold)
    {
      const r = 10.5 * scale;
      const b = new MeshBuilder();
      b.addDisk(cCap.x, cCap.y, 0, r, r, 28, WHITE, true);
      draw("handCapGoldFill", this.tex("goldFace"), b);
      const st = new MeshBuilder();
      st.addCircleStroke(cCap.x, cCap.y, 0, r, 2.4 * scale, INK, 28);
      draw("handCapGoldStroke", this.white, st);
      const hi = new MeshBuilder();
      hi.addDisk(cCap.x - 2 * scale, cCap.y - 2.4 * scale, 0, 3 * scale, 3 * scale, 16, silk("#FFF4D2", 0.9));
      draw("handCapHighlight", this.white, hi);
    }
    // Seconds staff cap (steel + red dot)
    {
      const r = 6 * scale;
      const b = new MeshBuilder();
      b.addDisk(fCap.x, fCap.y, 0, r, r, 24, WHITE, true);
      draw("handCapSteelFill", this.tex("steelFace"), b);
      const st = new MeshBuilder();
      st.addCircleStroke(fCap.x, fCap.y, 0, r, 2 * scale, INK, 24);
      draw("handCapSteelStroke", this.white, st);
      const dot = new MeshBuilder();
      dot.addDisk(fCap.x, fCap.y, 0, 2.2 * scale, 2.2 * scale, 16, silk("#E54858"));
      draw("handCapRedDot", this.white, dot);
    }
    renderer.setProjection(this.curProj, this.curCam);
  }

  private renderTopAssembly(state: WatchState, p: ReturnType<typeof projector>, proj: Float32Array) {
    const renderer = this.renderer;
    const z = layerZ(7, state.explode);
    const scale = this.screenScaleAt(p, 0, 0, z);
    const dialOpacity = state.topOpacity;
    const handsOpacity = state.handsOpacity;
    if (dialOpacity <= 0.004 && handsOpacity <= 0.004) return;
    const lift = smooth(state.lidLift);
    const crystalZ = z + 14;
    const topZ = z + 3.2;
    if (handsOpacity > 0.004) {
      this.drawRod(state, C, layerZ(1, state.explode) - 4, C, topZ, 9, "#DCEBFA", handsOpacity, "arborC");
      this.drawRod(state, F, layerZ(3, state.explode) - 4, F, topZ, 8, "#DCEBFA", handsOpacity, "arborF");
    }
    if (dialOpacity > 0.004) {
      const k = (420 * lift) / 960;
      const shifted = new Float32Array(proj);
      shifted[1] += k * proj[3];
      shifted[5] += k * proj[7];
      shifted[9] += k * proj[11];
      shifted[13] += k * proj[15];
      renderer.setProjection(shifted, state.camera);
      const model = mat4Translate(0, 0, z);
      const draw = (key: string) => renderer.drawMesh(this.simple.get(key) as GpuMesh, model, dialOpacity);
      draw("dialRimFill");
      draw("dialRimStroke");
      draw("dialFaceFill");
      draw("dialFaceStroke");
      draw("dialRings");
      draw("dialTicks");
      draw("dialSubdial");
      draw("dialSubTicks");
      this.ensureDialText();
      renderer.setProjection(orthoPixelMatrix(renderer.width, renderer.height), { yaw: 0, pitch: 0 });
      if (this.dialText1) this.drawDialTextTexture(this.dialText1, p, 0, -112, z + 1, 21 * scale, lift, dialOpacity, "dialText1");
      if (this.dialText2) this.drawDialTextTexture(this.dialText2, p, 0, -86, z + 1, 10.5 * scale, lift, dialOpacity, "dialText2");
      renderer.setProjection(shifted, state.camera);
      const glassTint = clamp(dialOpacity + 0.22 * handsOpacity);
      renderer.drawMesh(this.simple.get("crystalFill") as GpuMesh, model, dialOpacity * 0.3 * glassTint);
      draw("crystalStroke");
      draw("crystalGlint");
      draw("crystalArcs");
      renderer.setProjection(proj, state.camera);
      void crystalZ;
    }
    if (handsOpacity > 0.004) {
      const model = mat4Translate(0, 0, z);
      for (const key of ["chapterSides", "chapterFront", "chapterEdge", "chapterMarkersGold",
        "chapterMarkersSteel", "chapterOutline", "chapterMinuteTicks", "chapterSecondsRing"]) {
        renderer.drawMesh(this.simple.get(key) as GpuMesh, model, handsOpacity);
      }
      this.drawHandsScreen(state, p, z + 3.2, handsOpacity);
    }
  }

  dispose() {
    this.textures.clear();
    this.simple.clear();
    this.dynMap.clear();
    this.renderer.dispose();
  }

  render(state: WatchState, frame: number, caption: string) {
    const t0 = performance.now();
    this.renderScene(state, frame, caption);
    this.stats.frameRenderMs = performance.now() - t0;
  }

  currentStats() {
    return {
      static: { ...this.staticStats, dynamicBuffers: this.dynMap.size },
      lastFrame: { drawCalls: this.stats.drawCalls, triangles: Math.round(this.stats.triangles), dynamicGeometryMs: this.stats.dynamicGeometryMs, frameRenderMs: this.stats.frameRenderMs },
    };
  }
}
