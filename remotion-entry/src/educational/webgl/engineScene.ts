// WebGL2 four-stroke engine cutaway. All moving parts share one crank-angle
// state: slider-crank piston, 2:1 cam drive, valve lift, spark/flame, gas flow,
// 2:1 transmission gears, 3:1 final drive and 6:1 wheel rotation.
import {
  type DynamicMesh,
  GLRenderer,
  type GpuMesh,
  type GradientSpec,
  type Mat4,
  MeshBuilder,
  type P2,
  type P3,
  type RGBA,
  WHITE,
  mat4Identity,
  mat4Translate,
  mat4TranslateRotate,
  parseColor,
  projectorMatrix,
  withAlpha,
} from "../../studio/webgl/engine";
import { roundedRectPoints } from "../../studio/webgl/geometry";
import { DEG, gearProfile as trainGearProfile } from "../gears";
import {
  CAM_BASE_R,
  CAM_MAX_R,
  CAMSHAFT,
  CAM_SPROCKET_TEETH,
  CRANK,
  CRANK_R,
  CRANK_SPROCKET_TEETH,
  DIFF,
  DIFF_PINION,
  EXHAUST_VALVE_RX,
  EXHAUST_VALVE_X,
  FINAL_MODULE,
  FINAL_PINION_TEETH,
  FINAL_RING_TEETH,
  HEAD_ROOF_Y,
  INTAKE_VALVE_RX,
  INTAKE_VALVE_X,
  PISTON_CROWN_OFFSET,
  PISTON_HALF,
  PISTON_SKIRT_OFFSET,
  SPARK_TIP_Y,
  SPARK_X,
  TIMING_MODULE,
  TIMING_X,
  TRANS_DRIVE,
  TRANS_DRIVE_TEETH,
  TRANS_DRIVEN,
  TRANS_DRIVEN_TEETH,
  TRANS_MODULE,
  VALVE_SEAT_Y,
  WHEEL_L,
  WHEEL_R,
  WHEEL_RADIUS,
  type EngineState,
  clamp,
  mod,
  smooth,
} from "../engineMechanics";

const INK = parseColor("#07131F");
const silk = (value: string, alpha = 1): RGBA => parseColor(value, alpha);

const GOLD: RGBA = silk("#E4B04A");
const GOLD_LIGHT = silk("#FFF0B8");

const rounded = (cx: number, cy: number, w: number, h: number, r: number, n = 7): P2[] =>
  roundedRectPoints(cx, cy, w, h, r, n);

function addExtrudedSides(b: MeshBuilder, pts: P2[], zFront: number, zBack: number) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const dx = pts[j].x - pts[i].x;
    const dy = pts[j].y - pts[i].y;
    const len = Math.hypot(dx, dy);
    if (!(len > 1e-6)) continue;
    const nx = dy / len;
    const ny = -dx / len;
    const a = pts[i];
    const c = pts[j];
    const v0 = b.vertex(a.x, a.y, zFront, 0, 0, WHITE, nx, ny);
    const v1 = b.vertex(c.x, c.y, zFront, 0, 0, WHITE, nx, ny);
    const v2 = b.vertex(c.x, c.y, zBack, 0, 0, WHITE, nx, ny);
    const v3 = b.vertex(a.x, a.y, zBack, 0, 0, WHITE, nx, ny);
    b.quadIdx(v0, v1, v2, v3);
  }
}

function addCircleWall(b: MeshBuilder, r: number, zFront: number, zBack: number, n = 48) {
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    const nx = Math.cos(am);
    const ny = Math.sin(am);
    const p0 = { x: Math.cos(a0) * r, y: Math.sin(a0) * r };
    const p1 = { x: Math.cos(a1) * r, y: Math.sin(a1) * r };
    const v0 = b.vertex(p0.x, p0.y, zFront, 0, 0, WHITE, nx, ny);
    const v1 = b.vertex(p1.x, p1.y, zFront, 0, 0, WHITE, nx, ny);
    const v2 = b.vertex(p1.x, p1.y, zBack, 0, 0, WHITE, nx, ny);
    const v3 = b.vertex(p0.x, p0.y, zBack, 0, 0, WHITE, nx, ny);
    b.quadIdx(v0, v1, v2, v3);
  }
}

function polyline(points: readonly P2[], samples: number): P2[] {
  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    lengths.push(d);
    total += d;
  }
  const out: P2[] = [];
  for (let s = 0; s <= samples; s++) {
    const target = (s / samples) * total;
    let acc = 0;
    let k = 0;
    while (k < lengths.length - 1 && acc + lengths[k] < target) {
      acc += lengths[k];
      k++;
    }
    const a = points[k];
    const b = points[k + 1];
    const u = lengths[k] > 1e-6 ? clamp((target - acc) / lengths[k]) : 0;
    out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
  }
  return out;
}

function pointOnPolyline(points: readonly P2[], u: number): P2 {
  const eased = clamp(u);
  const scaled = eased * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(scaled));
  const local = scaled - i;
  const a = points[i];
  const b = points[i + 1];
  return { x: a.x + (b.x - a.x) * local, y: a.y + (b.y - a.y) * local };
}

type ShapePart = { sides: GpuMesh; face: GpuMesh; edge: GpuMesh };
type GearPart = { sides: GpuMesh; face: GpuMesh; edge: GpuMesh; detail: GpuMesh; radius: number };

const INTAKE_PORT: P2[] = [
  { x: -238, y: -286 }, { x: -186, y: -266 }, { x: -122, y: -232 },
  { x: -76, y: -210 }, { x: -52, y: -200 },
];
const EXHAUST_PORT: P2[] = [
  { x: 52, y: -200 }, { x: 82, y: -212 }, { x: 132, y: -238 },
  { x: 176, y: -258 }, { x: 214, y: -272 },
];
const INTAKE_FLOW: P2[] = [
  { x: -236, y: -286 }, { x: -186, y: -266 }, { x: -122, y: -232 },
  { x: -78, y: -210 }, { x: -54, y: -196 },
];
const EXHAUST_FLOW: P2[] = [
  { x: 52, y: -178 }, { x: 54, y: -196 }, { x: 84, y: -212 },
  { x: 132, y: -238 }, { x: 176, y: -258 }, { x: 212, y: -272 },
];

export class EngineScene {
  readonly renderer: GLRenderer;
  readonly gl: WebGL2RenderingContext;
  readonly textures = new Map<string, WebGLTexture>();
  readonly stats = {
    drawCalls: 0, triangles: 0, dynamicGeometryMs: 0, frameRenderMs: 0,
    meshes: 0, vertices: 0, trianglesUploaded: 0, dynamicBuffers: 0,
  };
  private readonly shapes = new Map<string, ShapePart>();
  private readonly gears = new Map<string, GearPart>();
  private readonly meshes = new Map<string, GpuMesh>();
  private readonly dynMap = new Map<string, DynamicMesh>();
  private readonly white: WebGLTexture;
  private readonly chainSamples: P2[];
  private readonly chainLengths: number[];
  private readonly chainTotal: number;
  private readonly wheelPart: Record<string, GpuMesh>;

  constructor(renderer: GLRenderer) {
    this.renderer = renderer;
    this.gl = renderer.gl;
    this.white = renderer.whiteTex;
    this.registerTextures();
    const chain = this.makeChainLoop();
    this.chainSamples = chain.samples;
    this.chainLengths = chain.lengths;
    this.chainTotal = chain.total;
    this.prepareStatic();
    this.wheelPart = this.buildWheel();
    this.stats.meshes = this.meshes.size + this.shapes.size * 3 + this.gears.size * 4;
    this.stats.dynamicBuffers = this.dynMap.size;
  }

  private registerTextures() {
    const specs: Record<string, GradientSpec> = {
      blockFace: { kind: "linear", stops: [
        { offset: 0, color: silk("#416588") }, { offset: 0.42, color: silk("#254665") },
        { offset: 0.78, color: silk("#142E49") }, { offset: 1, color: silk("#0A1B2E") }] },
      chainCover: { kind: "linear", stops: [
        { offset: 0, color: silk("#213F5D") }, { offset: 0.5, color: silk("#122B44") },
        { offset: 1, color: silk("#081827") }] },
      cavityFace: { kind: "radial", cx: 0.5, cy: 0.44, r: 0.72, stops: [
        { offset: 0, color: silk("#12304D") }, { offset: 0.55, color: silk("#0A1C30") },
        { offset: 1, color: silk("#040C16") }] },
      cylinderWall: { kind: "linear", x2: 0, y2: 1, stops: [
        { offset: 0, color: silk("#83A9C8") }, { offset: 0.45, color: silk("#426A8E") },
        { offset: 1, color: silk("#1D3A56") }] },
      steelFace: { kind: "linear", stops: [
        { offset: 0, color: silk("#FFFFFF") }, { offset: 0.35, color: silk("#D6E7F6") },
        { offset: 0.72, color: silk("#94AFC9") }, { offset: 1, color: silk("#607B97") }] },
      pistonFace: { kind: "linear", x2: 1, y2: 0, stops: [
        { offset: 0, color: silk("#F7FCFF") }, { offset: 0.24, color: silk("#CFE2F2") },
        { offset: 0.58, color: silk("#8FAAC3") }, { offset: 0.82, color: silk("#D2E2F0") },
        { offset: 1, color: silk("#738FAA") }] },
      crankFace: { kind: "linear", stops: [
        { offset: 0, color: silk("#D8E8F5") }, { offset: 0.38, color: silk("#8BA8C4") },
        { offset: 0.72, color: silk("#557594") }, { offset: 1, color: silk("#2C4864") }] },
      goldFace: { kind: "linear", stops: [
        { offset: 0, color: silk("#FFF2BD") }, { offset: 0.34, color: silk("#E8B64A") },
        { offset: 0.74, color: silk("#B67A22") }, { offset: 1, color: silk("#70450E") }] },
      intakeValveFace: { kind: "linear", stops: [
        { offset: 0, color: silk("#F4FCFF") }, { offset: 0.42, color: silk("#A9D6F2") },
        { offset: 0.8, color: silk("#5D97C6") }, { offset: 1, color: silk("#315D85") }] },
      exhaustValveFace: { kind: "linear", stops: [
        { offset: 0, color: silk("#FFF0D8") }, { offset: 0.38, color: silk("#E6B07A") },
        { offset: 0.78, color: silk("#B36F3D") }, { offset: 1, color: silk("#6C3A1E") }] },
      tireFace: { kind: "radial", cx: 0.5, cy: 0.46, r: 0.62, stops: [
        { offset: 0, color: silk("#23364C") }, { offset: 0.72, color: silk("#142334") },
        { offset: 1, color: silk("#091320") }] },
      rimFace: { kind: "linear", stops: [
        { offset: 0, color: silk("#F8FCFF") }, { offset: 0.3, color: silk("#C8DBEC") },
        { offset: 0.62, color: silk("#7E9AB6") }, { offset: 0.82, color: silk("#D5E5F3") },
        { offset: 1, color: silk("#5A7692") }] },
      gasIntake: { kind: "radial", cx: 0.5, cy: 0.25, r: 0.8, stops: [
        { offset: 0, color: silk("#7ED4FF", 0.68) }, { offset: 0.55, color: silk("#2F8DD8", 0.44) },
        { offset: 1, color: silk("#164B82", 0.28) }] },
      gasCompressed: { kind: "radial", cx: 0.5, cy: 0.35, r: 0.72, stops: [
        { offset: 0, color: silk("#C8F2FF", 0.8) }, { offset: 0.5, color: silk("#57B7F2", 0.58) },
        { offset: 1, color: silk("#1B5E9E", 0.34) }] },
      gasBurn: { kind: "radial", cx: 0.5, cy: 0.24, r: 0.82, stops: [
        { offset: 0, color: silk("#FFF4B8", 0.92) }, { offset: 0.34, color: silk("#FFB347", 0.78) },
        { offset: 0.72, color: silk("#E9612A", 0.6) }, { offset: 1, color: silk("#8F2A16", 0.42) }] },
      gasExhaust: { kind: "radial", cx: 0.5, cy: 0.25, r: 0.8, stops: [
        { offset: 0, color: silk("#FFC28C", 0.58) }, { offset: 0.55, color: silk("#B9856B", 0.42) },
        { offset: 1, color: silk("#6E5B5B", 0.26) }] },
      flameCore: { kind: "radial", cx: 0.5, cy: 0.5, r: 0.5, stops: [
        { offset: 0, color: silk("#FFFFFF", 0.98) }, { offset: 0.28, color: silk("#FFF3A6", 0.92) },
        { offset: 0.58, color: silk("#FFB23F", 0.72) }, { offset: 0.82, color: silk("#E45A24", 0.3) },
        { offset: 1, color: silk("#B52E15", 0) }] },
      sparkGlow: { kind: "radial", cx: 0.5, cy: 0.5, r: 0.5, stops: [
        { offset: 0, color: silk("#FFFFFF", 1) }, { offset: 0.18, color: silk("#E8FAFF", 0.95) },
        { offset: 0.42, color: silk("#79D8FF", 0.55) }, { offset: 0.75, color: silk("#3689E8", 0.16) },
        { offset: 1, color: silk("#1A4C9C", 0) }] },
    };
    for (const [name, spec] of Object.entries(specs)) {
      this.renderer.registerTexture(name, spec);
      this.textures.set(name, this.renderer.textures.get(name)!);
    }
  }

  private tex(name: string): WebGLTexture {
    return this.textures.get(name)!;
  }

  private registerMesh(mesh: GpuMesh, builder: MeshBuilder) {
    this.stats.meshes = (this.stats.meshes ?? 0) + 1;
    this.stats.vertices += builder.vertices.length / 11;
    this.stats.trianglesUploaded += builder.indices.length / 3;
    return mesh;
  }

  private solid(key: string, build: (b: MeshBuilder) => void, opts?: {
    isSide?: boolean; sideColor?: RGBA; sideDark?: RGBA;
  }): GpuMesh {
    const existing = this.meshes.get(key);
    if (existing) return existing;
    const b = new MeshBuilder();
    build(b);
    const mesh = this.registerMesh(this.renderer.uploadMesh(b, this.white, opts), b);
    this.meshes.set(key, mesh);
    return mesh;
  }

  private textured(key: string, texName: string, build: (b: MeshBuilder) => void): GpuMesh {
    const existing = this.meshes.get(key);
    if (existing) return existing;
    const b = new MeshBuilder();
    build(b);
    const mesh = this.registerMesh(this.renderer.uploadMesh(b, this.tex(texName)), b);
    this.meshes.set(key, mesh);
    return mesh;
  }

  private dyn(name: string, texture: WebGLTexture = this.white): DynamicMesh {
    let d = this.dynMap.get(name);
    if (!d) {
      d = this.renderer.createDynamicMesh(texture);
      this.dynMap.set(name, d);
    }
    return d;
  }

  private buildShape(
    key: string, pts: P2[], zFront: number, zBack: number, texName: string,
    sideColor: RGBA, sideDark: RGBA, edgeColor: RGBA = INK, edgeWidth = 3,
  ): ShapePart {
    const existing = this.shapes.get(key);
    if (existing) return existing;
    const sidesB = new MeshBuilder();
    addExtrudedSides(sidesB, pts, zFront, zBack);
    const sides = this.registerMesh(this.renderer.uploadMesh(sidesB, this.white, {
      isSide: true, sideColor, sideDark,
    }), sidesB);
    const faceB = new MeshBuilder();
    faceB.addPolygon(pts, zFront, WHITE, true);
    const face = this.registerMesh(this.renderer.uploadMesh(faceB, this.tex(texName)), faceB);
    const edgeB = new MeshBuilder();
    edgeB.addRibbon(pts.map((p) => ({ ...p, z: zFront })), edgeWidth, edgeColor, true);
    const edge = this.registerMesh(this.renderer.uploadMesh(edgeB, this.white), edgeB);
    const part = { sides, face, edge };
    this.shapes.set(key, part);
    return part;
  }

  private drawShape(key: string, model: Mat4, opacity = 1) {
    const part = this.shapes.get(key);
    if (!part) return;
    this.renderer.drawMesh(part.sides, model, opacity);
    this.renderer.drawMesh(part.face, model, opacity);
    this.renderer.drawMesh(part.edge, model, opacity);
  }

  private buildGear(
    key: string, teeth: number, module: number, depth: number, texName: string,
    sidesColor: RGBA, sidesDark: RGBA, detailColor: RGBA, holes = 0, goldHub = false,
  ): GearPart {
    const existing = this.gears.get(key);
    if (existing) return existing;
    const profile = trainGearProfile(teeth, module).map((p) => ({ x: p.x, y: p.y }));
    const pitchR = (module * teeth) / 2;
    const sideB = new MeshBuilder();
    addExtrudedSides(sideB, profile, 0, -depth);
    const sides = this.registerMesh(this.renderer.uploadMesh(sideB, this.white, {
      isSide: true, sideColor: sidesColor, sideDark: sidesDark,
    }), sideB);
    const faceB = new MeshBuilder();
    faceB.addStarFan(profile, 0, 0, 0, WHITE, true);
    const face = this.registerMesh(this.renderer.uploadMesh(faceB, this.tex(texName)), faceB);
    const edgeB = new MeshBuilder();
    edgeB.addRibbon(profile.map((p) => ({ ...p, z: 0 })), Math.max(1.7, module * 0.55), INK, true);
    edgeB.addCircleStroke(0, 0, 0.02, pitchR * 0.84, 1.4, withAlpha(silk("#FFFFFF"), 0.28), 28);
    const edge = this.registerMesh(this.renderer.uploadMesh(edgeB, this.white), edgeB);
    const detB = new MeshBuilder();
    const hubR = Math.max(8, pitchR * 0.26);
    detB.addDisk(0, 0, 0.04, hubR, hubR, 24, goldHub ? silk("#D9A63A") : silk("#27445F"));
    detB.addCircleStroke(0, 0, 0.04, hubR, 2.1, INK, 24);
    detB.addDisk(0, 0, 0.5, hubR * 0.42, hubR * 0.42, 16, goldHub ? GOLD_LIGHT : silk("#AFC7DC"));
    detB.addCircleStroke(0, 0, 0.5, hubR * 0.42, 1.5, INK, 16);
    for (let k = 0; k < holes; k++) {
      const a = (k / holes) * Math.PI * 2 + 0.35;
      const orbit = pitchR * 0.56;
      const pr = pitchR * 0.135;
      detB.addDisk(orbit * Math.cos(a), orbit * Math.sin(a), 0.06, pr, pr, 20, detailColor);
      detB.addCircleStroke(orbit * Math.cos(a), orbit * Math.sin(a), 0.06, pr, 1.8, INK, 20);
    }
    const detail = this.registerMesh(this.renderer.uploadMesh(detB, this.white), detB);
    const part = { sides, face, edge, detail, radius: pitchR };
    this.gears.set(key, part);
    return part;
  }

  private drawGear(key: string, cx: number, cy: number, z: number, rotDeg: number, opacity = 1) {
    const part = this.gears.get(key);
    if (!part) return;
    const model = mat4TranslateRotate(cx, cy, z, rotDeg);
    this.renderer.drawMesh(part.sides, model, opacity);
    this.renderer.drawMesh(part.face, model, opacity);
    this.renderer.drawMesh(part.edge, model, opacity);
    this.renderer.drawMesh(part.detail, model, opacity);
  }

  private makeChainLoop() {
    const r1 = (TIMING_MODULE * CRANK_SPROCKET_TEETH) / 2 + 4.6;
    const r2 = (TIMING_MODULE * CAM_SPROCKET_TEETH) / 2 + 4.8;
    const c1 = { x: TIMING_X, y: CRANK.y };
    const c2 = { x: TIMING_X, y: CAMSHAFT.y };
    const d = c1.y - c2.y;
    const ny = (r2 - r1) / d;
    const nx = Math.sqrt(Math.max(0, 1 - ny * ny));
    const aR = Math.atan2(ny, nx);
    const aL = Math.atan2(ny, -nx);
    const pts: P2[] = [];
    // Top of cam sprocket, left to right.
    const arcTop0 = aL;
    const arcTop1 = aR + Math.PI * 2;
    for (let i = 0; i <= 24; i++) {
      const a = arcTop0 + ((arcTop1 - arcTop0) * i) / 24;
      pts.push({ x: c2.x + Math.cos(a) * r2, y: c2.y + Math.sin(a) * r2 });
    }
    const kR = { x: c1.x + nx * r1, y: c1.y + ny * r1 };
    const cR = { x: c2.x + nx * r2, y: c2.y + ny * r2 };
    for (let i = 1; i <= 20; i++) {
      const u = i / 20;
      pts.push({ x: cR.x + (kR.x - cR.x) * u, y: cR.y + (kR.y - cR.y) * u });
    }
    // Bottom of crank sprocket, right to left.
    const arcBot0 = aR;
    const arcBot1 = aL;
    for (let i = 1; i <= 16; i++) {
      const a = arcBot0 + ((arcBot1 - arcBot0) * i) / 16;
      pts.push({ x: c1.x + Math.cos(a) * r1, y: c1.y + Math.sin(a) * r1 });
    }
    const kL = { x: c1.x - nx * r1, y: c1.y + ny * r1 };
    const cL = { x: c2.x - nx * r2, y: c2.y + ny * r2 };
    for (let i = 1; i <= 20; i++) {
      const u = i / 20;
      pts.push({ x: kL.x + (cL.x - kL.x) * u, y: kL.y + (cL.y - kL.y) * u });
    }
    const lengths: number[] = [];
    let total = 0;
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;
      const len = Math.hypot(pts[j].x - pts[i].x, pts[j].y - pts[i].y);
      lengths.push(len);
      total += len;
    }
    return { samples: pts, lengths, total };
  }

  private chainPointAt(uRaw: number): P2 {
    const u = mod(uRaw, 1);
    let target = u * this.chainTotal;
    for (let i = 0; i < this.chainLengths.length; i++) {
      const len = this.chainLengths[i];
      if (target <= len || i === this.chainLengths.length - 1) {
        const a = this.chainSamples[i];
        const b = this.chainSamples[(i + 1) % this.chainSamples.length];
        const t = len > 1e-6 ? clamp(target / len) : 0;
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      }
      target -= len;
    }
    return this.chainSamples[0];
  }

  private prepareStatic() {
    // ---- Cutaway housings -------------------------------------------------------
    this.buildShape(
      "timingCover", rounded(205, -34, 124, 854, 22), -42, -58, "chainCover",
      silk("#2B4C6A"), silk("#0F263E"), silk("#6C9CC3"), 2.4,
    );
    this.buildShape(
      "block", rounded(-42.5, 15, 385, 960, 40), -28, -54, "blockFace",
      silk("#274967"), silk("#0D2035"), INK, 4.2,
    );
    this.buildShape(
      "cavity", rounded(-40, 10, 320, 904, 26), -25.5, -25.5, "cavityFace",
      silk("#0A1B2E"), silk("#040C16"), silk("#5A8FB9"), 2.2,
    );

    // Frame bolts, coolant slots and machined highlights.
    this.solid("blockDetails", (b) => {
      const bolts = [
        [-207, -432], [124, -432], [-207, 447], [124, 447],
        [-207, -250], [124, -250], [-207, -80], [124, -80],
        [-207, 90], [124, 90], [-207, 260], [124, 260],
      ];
      for (const [x, y] of bolts) {
        b.addDisk(x, y, -25.8, 6.2, 6.2, 18, silk("#A8C1D7"));
        b.addCircleStroke(x, y, -25.8, 6.2, 1.6, INK, 18);
        b.addDisk(x, y, -25.6, 2.3, 2.3, 12, silk("#223D58"));
      }
      for (const y of [-330, -180, -30, 120, 270, 410]) {
        const pts = rounded(-218.5, y, 12, 68, 5, 4);
        b.addPolygon(pts, -25.8, silk("#1A5872"), false);
        b.addRibbon(pts.map((p) => ({ ...p, z: -25.8 })), 1.8, silk("#7ED9D7", 0.75), true);
      }
      b.addRibbon([
        { x: -189, y: -452, z: -25.8 }, { x: -189, y: -360, z: -25.8 },
      ], 2.4, silk("#8DC1E8", 0.55), false);
      b.addRibbon([
        { x: 105, y: 430, z: -25.8 }, { x: -170, y: 430, z: -25.8 },
      ], 2.2, silk("#8DC1E8", 0.42), false);
      b.addCircleStroke(CRANK.x, CRANK.y, -25.2, 150, 15, silk("#183650", 0.92), 64);
      b.addCircleStroke(CRANK.x, CRANK.y, -25.1, 150, 2.4, silk("#4F80AE", 0.72), 64);
      b.addCircleStroke(CRANK.x, CRANK.y, -25.1, 128, 2.0, silk("#2A4F73", 0.9), 64);
    });

    // Cylinder wall sleeves.
    this.textured("cylLeft", "cylinderWall", (b) => {
      b.addPolygon(rounded(-77.5, -45, 15, 285, 4, 4), -24.2, WHITE, true);
    });
    this.solid("cylLeftEdge", (b) => {
      b.addRibbon(rounded(-77.5, -45, 15, 285, 4, 4).map((p) => ({ ...p, z: -24.1 })), 2.2, INK, true);
    });
    this.textured("cylRight", "cylinderWall", (b) => {
      b.addPolygon(rounded(77.5, -45, 15, 285, 4, 4), -24.2, WHITE, true);
    });
    this.solid("cylRightEdge", (b) => {
      b.addRibbon(rounded(77.5, -45, 15, 285, 4, 4).map((p) => ({ ...p, z: -24.1 })), 2.2, INK, true);
    });

    // Head deck and valve guides behind the valves.
    this.solid("headDeck", (b) => {
      b.addColorQuad({ x: -150, y: -202 }, { x: 150, y: -202 }, { x: 150, y: -186 }, { x: -150, y: -186 },
        -23.8, silk("#3E6184"));
      b.addRibbon([{ x: -152, y: -202, z: -23.5 }, { x: 152, y: -202, z: -23.5 }], 3, silk("#9EC4E4", 0.65), false);
      for (const x of [INTAKE_VALVE_X, EXHAUST_VALVE_X]) {
        b.addDisk(x, -205, -23.2, 13, 5.5, 24, silk("#1A334C"));
        b.addCircleStroke(x, -205, -23.2, 13, 2.2, silk("#BDD6EC", 0.7), 24);
      }
      // Cam bearing pedestals.
      for (const x of [-142, 116]) {
        const pts = rounded(x, -374, 24, 46, 6, 4);
        b.addPolygon(pts, -22.6, silk("#355A7C"), false);
        b.addRibbon(pts.map((p) => ({ ...p, z: -22.6 })), 2.4, INK, true);
        b.addDisk(x, -388, -22.4, 8, 8, 18, GOLD);
        b.addCircleStroke(x, -388, -22.4, 8, 1.8, INK, 18);
      }
    });

    // Intake and exhaust ports as cutaway ducts.
    this.solid("portsIntake", (b) => {
      const pts = polyline(INTAKE_PORT, 24);
      b.addRibbon(pts.map((p) => ({ ...p, z: -21.4 })), 60, INK, false, true);
      b.addRibbon(pts.map((p) => ({ ...p, z: -21 })), 52, silk("#133553"), false, true);
      b.addRibbon(pts.map((p) => ({ ...p, z: -20.6 })), 30, silk("#23628F"), false, true);
      b.addRibbon(pts.map((p) => ({ ...p, z: -20.2 })), 4, silk("#8ED9FF", 0.8), false, true);
    });
    this.solid("portsExhaust", (b) => {
      const pts = polyline(EXHAUST_PORT, 24);
      b.addRibbon(pts.map((p) => ({ ...p, z: -21.4 })), 58, INK, false, true);
      b.addRibbon(pts.map((p) => ({ ...p, z: -21 })), 50, silk("#3E281C"), false, true);
      b.addRibbon(pts.map((p) => ({ ...p, z: -20.6 })), 28, silk("#95522E"), false, true);
      b.addRibbon(pts.map((p) => ({ ...p, z: -20.2 })), 4, silk("#FFB27C", 0.8), false, true);
    });

    // Shafts and supports.
    this.buildShape(
      "camShaft", rounded(32, CAMSHAFT.y, 344, 16, 7, 5), 10, -2, "steelFace",
      silk("#6E8CA9"), silk("#314C67"), INK, 2.4,
    );
    this.buildShape(
      "crankStub", rounded(102, CRANK.y, 206, 18, 7, 5), 2, -10, "steelFace",
      silk("#6E8CA9"), silk("#314C67"), INK, 2.4,
    );
    for (const [x, name] of [[-142, "camCollarA"], [116, "camCollarB"], [176, "camCollarC"]] as const) {
      this.buildShape(name, rounded(x, CAMSHAFT.y, 22, 28, 7, 5), 12, 2, "goldFace",
        silk("#B9822B"), silk("#6F4B16"), INK, 2.0);
    }

    // Valve spring seats.
    this.solid("springSeats", (b) => {
      for (const x of [INTAKE_VALVE_X, EXHAUST_VALVE_X]) {
        b.addRibbon([
          { x: x - 23, y: -298, z: 13 }, { x: x + 23, y: -298, z: 13 },
        ], 8, INK, false, true);
        b.addRibbon([
          { x: x - 21, y: -298, z: 13.2 }, { x: x + 21, y: -298, z: 13.2 },
        ], 4, silk("#8DAECB"), false, true);
      }
    });

    // Spark plug body.
    this.solid("sparkPlug", (b) => {
      // Ceramic upper insulator.
      const ceramic = rounded(0, -264, 30, 72, 8, 4);
      b.addPolygon(ceramic, 19, silk("#E6E2D8"), false);
      b.addRibbon(ceramic.map((p) => ({ ...p, z: 19 })), 2.5, INK, true);
      for (const y of [-282, -270, -258]) {
        b.addRibbon([{ x: -14, y, z: 19.1 }, { x: 14, y, z: 19.1 }], 3, silk("#AEB7BF"), false);
      }
      // Hex body, threads and electrode.
      const hex = rounded(0, -222, 40, 28, 5, 4);
      b.addPolygon(hex, 19.2, silk("#B7CCDF"), false);
      b.addRibbon(hex.map((p) => ({ ...p, z: 19.2 })), 2.6, INK, true);
      b.addRibbon([{ x: -15, y: -213, z: 19.3 }, { x: 15, y: -213, z: 19.3 }], 3.4, silk("#557899"), false);
      const lower = rounded(0, -202, 24, 16, 4, 4);
      b.addPolygon(lower, 19.2, silk("#859FB8"), false);
      b.addRibbon(lower.map((p) => ({ ...p, z: 19.2 })), 2.0, INK, true);
      b.addRibbon([{ x: 0, y: -196, z: 19.6 }, { x: 0, y: SPARK_TIP_Y + 1, z: 19.6 }], 5, INK, false, true);
      b.addRibbon([{ x: 0, y: -196, z: 19.8 }, { x: 0, y: SPARK_TIP_Y + 1, z: 19.8 }], 2.8, silk("#BED6EA"), false, true);
      b.addRibbon([
        { x: 11, y: -196, z: 19.8 }, { x: 11, y: -187, z: 19.8 }, { x: 1, y: -187, z: 19.8 },
      ], 3.6, silk("#C9DDEC"), false, true);
    });

    // Local moving-part shapes.
    const valveHead = (key: string, rx: number, ry: number, tex: string) => {
      const pts: P2[] = [];
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        pts.push({ x: Math.cos(a) * rx, y: Math.sin(a) * ry });
      }
      this.buildShape(key, pts, 0, -6, tex, silk("#7F9DB8"), silk("#314D67"), INK, 2.6);
      this.solid(`${key}Hi`, (b) => {
        const hi = Array.from({ length: 15 }, (_, i) => {
          const a = Math.PI * 0.12 + (i / 14) * Math.PI * 0.34;
          return { x: Math.cos(a) * rx * 0.7, y: Math.sin(a) * ry * 0.42 - 0.8, z: 0.4 };
        });
        b.addRibbon(hi, Math.max(2, ry * 0.34), withAlpha(silk("#FFFFFF"), 0.58), false, true);
      });
    };
    valveHead("intakeValve", INTAKE_VALVE_RX, 9.5, "intakeValveFace");
    valveHead("exhaustValve", EXHAUST_VALVE_RX, 9.5, "exhaustValveFace");
    this.buildShape(
      "valveBucket", rounded(0, 10, 46, 20, 5, 4), 0, -10, "steelFace",
      silk("#90ACC7"), silk("#3A5672"), INK, 2.6,
    );

    // Cam lobes: base circle r=26 with a rounded nose out to r=44 along +x.
    const lobePts: P2[] = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const wrapped = Math.atan2(Math.sin(a), Math.cos(a));
      const window = Math.max(0, 1 - Math.abs(wrapped) / (68 * DEG));
      const r = CAM_BASE_R + (CAM_MAX_R - CAM_BASE_R) * smooth(window);
      lobePts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    this.buildShape(
      "camLobe", lobePts, 0, -12, "goldFace", silk("#B37B24"), silk("#6D4814"), INK, 3.0,
    );
    this.solid("camLobeHi", (b) => {
      const arc = Array.from({ length: 13 }, (_, i) => {
        const a = -0.42 + (i / 12) * 0.84;
        return { x: Math.cos(a) * 35, y: Math.sin(a) * 35, z: 0.4 };
      });
      b.addRibbon(arc, 4.4, withAlpha(GOLD_LIGHT, 0.8), false, true);
      b.addCircleStroke(0, 0, 0.4, 13, 3.2, silk("#6C4816"), 26);
      b.addCircleStroke(0, 0, 0.5, 8, 2.4, withAlpha(silk("#FFF4CB"), 0.8), 22);
    });

    // Static chain band.
    this.solid("chainBase", (b) => {
      const loop = this.chainSamples.map((p) => ({ ...p, z: 5.8 }));
      b.addRibbon(loop, 21, INK, true);
      b.addRibbon(loop, 14, silk("#A6762E"), true);
      b.addRibbon(loop, 5, withAlpha(silk("#F5D183"), 0.72), true);
    });

    // Drivetrain static casing, shaft and universal joints.
    this.textured("gearboxCavity", "cavityFace", (b) => {
      b.addPolygon(rounded(55, 300, 270, 184, 28, 7), 22, WHITE, true);
    });
    this.solid("gearboxEdge", (b) => {
      b.addRibbon(rounded(55, 300, 270, 184, 28, 7).map((p) => ({ ...p, z: 22.2 })), 3, silk("#6FA1C9"), true);
    });
    this.solid("driveShaft", (b) => {
      const a = { x: TRANS_DRIVEN.x, y: TRANS_DRIVEN.y };
      const c = { x: DIFF_PINION.x, y: DIFF_PINION.y };
      const pts = [{ ...a, z: 31 }, { x: 68, y: 505, z: 31 }, { ...c, z: 31 }];
      b.addRibbon(pts, 28, INK, false, true);
      b.addRibbon(pts, 19, silk("#7895B1"), false, true);
      b.addRibbon(pts, 6, withAlpha(silk("#E4F2FF"), 0.86), false, true);
      for (const p of [a, c]) {
        b.addDisk(p.x, p.y, 32.4, 18, 18, 24, silk("#B7CCDF"));
        b.addCircleStroke(p.x, p.y, 32.4, 18, 2.8, INK, 24);
        b.addDisk(p.x, p.y, 32.6, 6, 6, 16, silk("#B9822B"));
        b.addCircleStroke(p.x, p.y, 32.6, 6, 1.8, INK, 16);
      }
    });
    this.solid("diffCasing", (b) => {
      b.addDisk(DIFF.x, DIFF.y, 23, 68, 68, 44, silk("#15324D"));
      b.addCircleStroke(DIFF.x, DIFF.y, 23, 68, 7, INK, 44);
      b.addCircleStroke(DIFF.x, DIFF.y, 23.2, 68, 2.4, silk("#6FA1C9", 0.8), 44);
      b.addCircleStroke(DIFF.x, DIFF.y, 23.1, 58, 2, silk("#3B648C", 0.7), 40);
    });

    // Static gear sets: timing sprockets, transmission pair and final drive.
    this.buildGear("crankSprocket", CRANK_SPROCKET_TEETH, TIMING_MODULE, 12, "steelFace",
      silk("#7D9AB6"), silk("#324D68"), silk("#1A3049"), 0, false);
    this.buildGear("camSprocket", CAM_SPROCKET_TEETH, TIMING_MODULE, 12, "goldFace",
      silk("#B37B24"), silk("#6D4814"), silk("#5E3F12"), 4, true);
    this.buildGear("transDriveGear", TRANS_DRIVE_TEETH, TRANS_MODULE, 12, "goldFace",
      silk("#B37B24"), silk("#6D4814"), silk("#5E3F12"), 0, true);
    this.buildGear("transDrivenGear", TRANS_DRIVEN_TEETH, TRANS_MODULE, 12, "steelFace",
      silk("#7794B0"), silk("#2F4A65"), silk("#1A3049"), 5, false);
    this.buildGear("diffRingGear", FINAL_RING_TEETH, FINAL_MODULE, 12, "goldFace",
      silk("#B37B24"), silk("#6D4814"), silk("#5E3F12"), 6, true);
    this.buildGear("diffPinion", FINAL_PINION_TEETH, FINAL_MODULE, 12, "steelFace",
      silk("#7794B0"), silk("#2F4A65"), silk("#1A3049"), 0, false);
  }

  private buildWheel(): Record<string, GpuMesh> {
    const out: Record<string, GpuMesh> = {};
    const tireSidesB = new MeshBuilder();
    addCircleWall(tireSidesB, WHEEL_RADIUS, 0, -24, 56);
    out.tireSides = this.registerMesh(this.renderer.uploadMesh(tireSidesB, this.white, {
      isSide: true, sideColor: silk("#142333"), sideDark: silk("#07101B"),
    }), tireSidesB);
    const tireFaceB = new MeshBuilder();
    tireFaceB.addAnnulus(0, 0, 0, WHEEL_RADIUS, 64, 56, WHITE);
    out.tireFace = this.registerMesh(this.renderer.uploadMesh(tireFaceB, this.tex("tireFace")), tireFaceB);
    const tireEdgeB = new MeshBuilder();
    tireEdgeB.addCircleStroke(0, 0, 0.05, WHEEL_RADIUS, 4.2, INK, 56);
    tireEdgeB.addCircleStroke(0, 0, 0.05, 64, 3, INK, 48);
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const p0 = { x: Math.cos(a) * 69, y: Math.sin(a) * 69, z: 0.08 };
      const p1 = { x: Math.cos(a) * 89, y: Math.sin(a) * 89, z: 0.08 };
      tireEdgeB.addRibbon([p0, p1], 3.2, withAlpha(silk("#31485F"), 0.82), false);
    }
    out.tireDetail = this.registerMesh(this.renderer.uploadMesh(tireEdgeB, this.white), tireEdgeB);
    const rimB = new MeshBuilder();
    rimB.addDisk(0, 0, 1.2, 64, 64, 48, WHITE, true);
    out.rimFace = this.registerMesh(this.renderer.uploadMesh(rimB, this.tex("rimFace")), rimB);
    const spokeB = new MeshBuilder();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
      const p0 = { x: Math.cos(a) * 11, y: Math.sin(a) * 11, z: 2.4 };
      const p1 = { x: Math.cos(a) * 61, y: Math.sin(a) * 61, z: 2.4 };
      spokeB.addRibbon([p0, p1], 14, INK, false, true);
      spokeB.addRibbon([p0, p1], 8.5, silk("#D6E7F5"), false, true);
      spokeB.addRibbon([p0, p1], 2.8, withAlpha(silk("#FFFFFF"), 0.8), false, true);
    }
    spokeB.addCircleStroke(0, 0, 2.5, 61, 3, INK, 40);
    out.rimSpokes = this.registerMesh(this.renderer.uploadMesh(spokeB, this.white), spokeB);
    const hubB = new MeshBuilder();
    hubB.addDisk(0, 0, 3.2, 16, 16, 24, WHITE, true);
    out.hubFill = this.registerMesh(this.renderer.uploadMesh(hubB, this.tex("goldFace")), hubB);
    const hubEdge = new MeshBuilder();
    hubEdge.addCircleStroke(0, 0, 3.3, 16, 3, INK, 24);
    hubEdge.addDisk(0, 0, 3.5, 5, 5, 16, silk("#70450E"));
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      hubEdge.addDisk(Math.cos(a) * 10, Math.sin(a) * 10, 3.5, 2.2, 2.2, 10, silk("#F4D48A"));
    }
    out.hubEdge = this.registerMesh(this.renderer.uploadMesh(hubEdge, this.white), hubEdge);
    return out;
  }

  private drawWheel(cx: number, cy: number, deg: number, opacity: number) {
    const p = this.wheelPart;
    const model = mat4TranslateRotate(cx, cy, 30, deg);
    this.renderer.drawMesh(p.tireSides, model, opacity);
    this.renderer.drawMesh(p.tireFace, model, opacity);
    this.renderer.drawMesh(p.tireDetail, model, opacity);
    this.renderer.drawMesh(p.rimFace, model, opacity);
    this.renderer.drawMesh(p.rimSpokes, model, opacity);
    this.renderer.drawMesh(p.hubFill, model, opacity);
    this.renderer.drawMesh(p.hubEdge, model, opacity);
  }

  private drawStatic(key: string, model: Mat4, opacity = 1) {
    const mesh = this.meshes.get(key);
    if (mesh) this.renderer.drawMesh(mesh, model, opacity);
  }

  private renderScene(state: EngineState) {
    const renderer = this.renderer;
    const root = mat4Identity();
    renderer.setProjection(projectorMatrix(state.camera), state.camera);
    renderer.resetDrawStats();
    this.stats.dynamicGeometryMs = 0;
    const tGeo0 = performance.now();

    // Backdrop and ground shadow.
    const proj = (x: number, y: number, z = 0) => {
      const yy = (y - (state.camera.targetY ?? 0));
      const xx = x - (state.camera.targetX ?? 0);
      const s = Math.sin(state.camera.yaw), c = Math.cos(state.camera.yaw);
      const up = Math.sin(state.camera.pitch), flat = Math.cos(state.camera.pitch);
      const depth = xx * s + (z + 90) * c;
      const scale = state.camera.zoom / (1 - (depth * flat - yy * up) / 3600);
      return { x: 540 + (xx * c - (z + 90) * s) * scale, y: 878 + (yy * flat + depth * up) * scale };
    };
    const base = proj(0, 520, 0);
    const shadow = proj(0, 470, -40);
    const shadowScale = Math.abs(proj(100, 470, -40).x - shadow.x) / 100;
    renderer.drawBackdrop(base.y, [shadow.x, shadow.y + 120 * shadowScale], [250 * shadowScale, 46 * shadowScale], 0.52);

    // Houses.
    this.drawShape("timingCover", root);
    this.drawShape("block", root);
    this.drawStatic("blockDetails", root);
    this.drawShape("cavity", root);
    this.drawStatic("cylLeft", root);
    this.drawStatic("cylLeftEdge", root);
    this.drawStatic("cylRight", root);
    this.drawStatic("cylRightEdge", root);
    this.drawStatic("headDeck", root);
    this.drawStatic("portsIntake", root);
    this.drawStatic("portsExhaust", root);

    // Gas fill behind the internals.
    const gasTop = HEAD_ROOF_Y + 2;
    const gasBottom = Math.max(gasTop + 2, state.pistonCrownY - 1);
    const strokeP = state.strokeProgress;
    let gasTex = "gasIntake";
    let gasOpacity = 0.42;
    const burning = state.sparkDelta < 174 && state.theta >= 360;
    if (burning) {
      gasTex = "gasBurn";
      gasOpacity = 0.78 * (1 - 0.48 * clamp(state.sparkDelta / 174));
    } else if (state.stroke === "compression") {
      gasTex = "gasCompressed";
      gasOpacity = 0.32 + 0.34 * smooth(strokeP);
    } else if (state.stroke === "exhaust") {
      gasTex = "gasExhaust";
      gasOpacity = 0.46 * (1 - 0.4 * smooth(strokeP));
    } else if (state.stroke === "power") {
      gasTex = "gasBurn";
      gasOpacity = 0.44;
    }
    {
      const b = new MeshBuilder();
      b.addPolygon([
        { x: -PISTON_HALF, y: gasTop }, { x: PISTON_HALF, y: gasTop },
        { x: PISTON_HALF, y: gasBottom }, { x: -PISTON_HALF, y: gasBottom },
      ], -16, WHITE, true);
      const d = this.dyn("gas", this.tex(gasTex));
      d.update(b);
      renderer.drawMesh(d, root, gasOpacity);
    }

    // Timing sprockets and chain (right-hand exposed drive bay).
    this.drawStatic("chainBase", root);
    this.drawGear("crankSprocket", TIMING_X, CRANK.y, 8, state.crankSprocketDeg);
    this.drawGear("camSprocket", TIMING_X, CAMSHAFT.y, 8, state.camSprocketDeg);
    {
      // Moving chain links: linear chain travel equals crank sprocket pitch arc.
      const pitchR = (TIMING_MODULE * CRANK_SPROCKET_TEETH) / 2;
      const travel = (2 * Math.PI * pitchR * state.theta) / 360;
      const shift = travel / this.chainTotal;
      const n = 46;
      const b = new MeshBuilder();
      for (let k = 0; k < n; k++) {
        const u0 = k / n + shift;
        const u1 = u0 + 0.42 / n;
        const a = this.chainPointAt(u0);
        const c = this.chainPointAt(u1);
        b.addRibbon([{ ...a, z: 6.4 }, { ...c, z: 6.4 }], 7.5, silk("#FFE3A0", 0.94), false, true);
      }
      const d = this.dyn("chainLinks");
      d.update(b);
      renderer.drawMesh(d, root, 0.94);
    }

    // Engine internals.
    this.drawStatic("camShaft", root);
    this.drawStatic("camCollarA", root);
    this.drawStatic("camCollarB", root);
    this.drawStatic("camCollarC", root);
    this.drawStatic("crankStub", root);
    this.drawStatic("springSeats", root);

    // Crankshaft web rotates with theta.
    {
      const model = mat4TranslateRotate(CRANK.x, CRANK.y, 0, state.theta);
      this.drawShape("crankWeb", model);
      this.drawStatic("crankArm", model);
      this.drawStatic("crankPinEdge", model);
      this.drawStatic("crankPinFace", model);
    }

    // Piston translates along the bore.
    {
      const model = mat4Translate(0, state.pistonPin.y, 6);
      this.drawShape("piston", model);
      this.drawStatic("pistonDetail", model);
    }

    // Connecting rod in world coordinates, in front of the piston skirt and
    // crank pin so both joints stay visible through the stroke.
    {
      const b = new MeshBuilder();
      const cp = state.crankPin;
      const pp = state.pistonPin;
      const z = 16;
      const p0 = { x: cp.x, y: cp.y, z };
      const p1 = { x: pp.x, y: pp.y, z };
      b.addRibbon([p0, p1], 36, INK, false, true);
      b.addRibbon([p0, p1], 27, silk("#7F9BB6"), false, true);
      b.addRibbon([p0, p1], 17, silk("#C5D8E9"), false, true);
      b.addRibbon([p0, p1], 5, withAlpha(silk("#F4FBFF"), 0.78), false, true);
      // Big-end cap and pin.
      b.addDisk(cp.x, cp.y, z + 0.6, 25, 25, 28, INK);
      b.addDisk(cp.x, cp.y, z + 0.8, 21, 21, 28, silk("#A9C3DA"));
      b.addCircleStroke(cp.x, cp.y, z + 0.9, 21, 2.4, INK, 28);
      b.addDisk(cp.x, cp.y, z + 1.2, 12, 12, 20, silk("#D9A63A"));
      b.addCircleStroke(cp.x, cp.y, z + 1.3, 12, 2, INK, 20);
      // Small-end eye at the piston pin.
      b.addDisk(pp.x, pp.y, z + 1.8, 17, 17, 24, INK);
      b.addDisk(pp.x, pp.y, z + 2.0, 13.5, 13.5, 24, silk("#BBD2E6"));
      b.addCircleStroke(pp.x, pp.y, z + 2.1, 13.5, 2, INK, 24);
      b.addDisk(pp.x, pp.y, z + 2.3, 6, 6, 16, silk("#D9A63A"));
      b.addCircleStroke(pp.x, pp.y, z + 2.4, 6, 1.6, INK, 16);
      const d = this.dyn("connectingRod");
      d.update(b);
      renderer.drawMesh(d, root);
    }

    // Valves: stems, springs, heads and buckets.
    {
      const b = new MeshBuilder();
      const addStem = (x: number, bucketTop: number, lift: number) => {
        const top = bucketTop + 20;
        const bottom = VALVE_SEAT_Y + lift;
        const pts = [{ x, y: top, z: 14 }, { x, y: bottom, z: 14 }];
        b.addRibbon(pts, 13, INK, false, true);
        b.addRibbon(pts, 8, silk("#B9CFE3"), false, true);
        b.addRibbon([{ x: x - 1.4, y: top + 2, z: 14.2 }, { x: x - 1.4, y: bottom - 2, z: 14.2 }], 2.4,
          withAlpha(silk("#FFFFFF"), 0.65), false, true);
      };
      addStem(INTAKE_VALVE_X, state.intakeBucketTopY, state.intakeLift);
      addStem(EXHAUST_VALVE_X, state.exhaustBucketTopY, state.exhaustLift);
      const d = this.dyn("valveStems");
      d.update(b);
      renderer.drawMesh(d, root);
    }
    {
      const b = new MeshBuilder();
      const addSpring = (x: number, bucketTop: number, lift: number, tone: string) => {
        const top = bucketTop + 20;
        const bottom = -299;
        const coils = 7;
        const pts: P3[] = [];
        const steps = coils * 4;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const y = top + (bottom - top) * u;
          const taper = Math.sin(Math.PI * clamp(u * 0.98 + 0.01));
          const xOffset = Math.cos(u * coils * Math.PI * 2) * 16 * (0.78 + 0.22 * taper);
          pts.push({ x: x + xOffset, y, z: 12 });
        }
        b.addRibbon(pts, 7.5, INK, false, true);
        b.addRibbon(pts, 4.2, silk(tone), false, true);
        b.addRibbon(pts, 1.5, withAlpha(silk("#FFFFFF"), 0.6), false, true);
        void lift;
      };
      addSpring(INTAKE_VALVE_X, state.intakeBucketTopY, state.intakeLift, "#B8DEF8");
      addSpring(EXHAUST_VALVE_X, state.exhaustBucketTopY, state.exhaustLift, "#F4C28E");
      const d = this.dyn("valveSprings");
      d.update(b);
      renderer.drawMesh(d, root);
    }
    {
      const mi = mat4Translate(INTAKE_VALVE_X, VALVE_SEAT_Y + state.intakeLift, 17);
      this.drawShape("intakeValve", mi);
      this.drawStatic("intakeValveHi", mi);
      const me = mat4Translate(EXHAUST_VALVE_X, VALVE_SEAT_Y + state.exhaustLift, 17);
      this.drawShape("exhaustValve", me);
      this.drawStatic("exhaustValveHi", me);
      const bi = mat4Translate(INTAKE_VALVE_X, state.intakeBucketTopY, 15);
      this.drawShape("valveBucket", bi);
      const be = mat4Translate(EXHAUST_VALVE_X, state.exhaustBucketTopY, 15);
      this.drawShape("valveBucket", be);
    }
    this.drawStatic("sparkPlug", root);

    // Camshaft lobes rotate at half crank speed.
    {
      const mi = mat4TranslateRotate(INTAKE_VALVE_X, CAMSHAFT.y, 18, state.intakeNoseDeg);
      this.drawShape("camLobe", mi);
      this.drawStatic("camLobeHi", mi);
      const me = mat4TranslateRotate(EXHAUST_VALVE_X, CAMSHAFT.y, 18, state.exhaustNoseDeg);
      this.drawShape("camLobe", me);
      this.drawStatic("camLobeHi", me);
    }

    // Spark flash and flame kernel.
    if (state.sparkStrength > 0.012) {
      const s = state.sparkStrength;
      const glowB = new MeshBuilder();
      const gr = 26 + 42 * s;
      glowB.addDisk(SPARK_X, SPARK_TIP_Y + 3, 26, gr, gr, 32, WHITE, true);
      const gd = this.dyn("sparkGlow", this.tex("sparkGlow"));
      gd.update(glowB);
      renderer.drawMesh(gd, root, clamp(s * 1.25));
      const rayB = new MeshBuilder();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + 0.25;
        const r0 = 4, r1 = (k % 2 === 0 ? 30 : 20) * (0.65 + 0.55 * s);
        rayB.addRibbon([
          { x: SPARK_X + Math.cos(a) * r0, y: SPARK_TIP_Y + 2 + Math.sin(a) * r0, z: 27 },
          { x: SPARK_X + Math.cos(a) * r1, y: SPARK_TIP_Y + 2 + Math.sin(a) * r1, z: 27 },
        ], 4.2 * (0.5 + 0.7 * s), silk("#FFF6B8", 0.95), false, true);
      }
      const rd = this.dyn("sparkRays");
      rd.update(rayB);
      renderer.drawMesh(rd, root, clamp(s * 1.4));
    }
    if (state.flameOpacity > 0.01) {
      const b = new MeshBuilder();
      const cy = -176 + 26 * smooth(state.burnProgress);
      b.addDisk(0, cy, 25, state.flameRadius, state.flameRadius, 40, WHITE, true);
      const d = this.dyn("flame", this.tex("flameCore"));
      d.update(b);
      renderer.drawMesh(d, root, clamp(state.flameOpacity));
    }

    // Gas particles: intake mixture flows in, exhaust gases flow out.
    const flowIntake = clamp(state.intakeLift / 3.2);
    if (flowIntake > 0.02) {
      const b = new MeshBuilder();
      const count = 18;
      for (let i = 0; i < count; i++) {
        const u = mod(i / count + state.frame * 0.021, 1);
        let p: P2;
        if (u < 0.62) {
          const q = pointOnPolyline(INTAKE_FLOW, u / 0.62);
          const jitter = Math.sin(i * 2.1 + state.frame * 0.07) * 5;
          p = { x: q.x, y: q.y + jitter };
        } else {
          const local = (u - 0.62) / 0.38;
          const ang = local * Math.PI * 2.3 + i * 0.8;
          const spread = 34 * (1 - 0.48 * local);
          p = {
            x: Math.sin(ang) * spread * 0.82,
            y: gasTop + 12 + local * Math.max(24, gasBottom - gasTop - 26) + Math.cos(ang * 1.3) * 8,
          };
        }
        const r = 2.4 + 2.2 * (0.5 + 0.5 * Math.sin(i * 1.7));
        b.addDisk(p.x, p.y, 21, r * 1.9, r * 1.9, 12, silk("#6EC8FF", 0.22));
        b.addDisk(p.x, p.y, 21.2, r, r, 12, silk("#D7F3FF", 0.94));
      }
      const d = this.dyn("flowIntake");
      d.update(b);
      renderer.drawMesh(d, root, flowIntake);
    }
    const flowExhaust = clamp(state.exhaustLift / 3.2);
    if (flowExhaust > 0.02) {
      const b = new MeshBuilder();
      const count = 16;
      for (let i = 0; i < count; i++) {
        const u = mod(i / count + state.frame * 0.019, 1);
        const q = pointOnPolyline(EXHAUST_FLOW, u);
        const dx = Math.cos(i * 1.9 + state.frame * 0.05) * 5 * (1 - 0.3 * u);
        const r = 2.6 + 2.4 * (0.5 + 0.5 * Math.sin(i * 2.3 + u * 5));
        const col = i % 3 === 0 ? "#FFD09B" : "#F09A63";
        b.addDisk(q.x + dx, q.y, 22, r * 2.1, r * 2.1, 12, silk("#FF8B4A", 0.2));
        b.addDisk(q.x + dx, q.y, 22.2, r, r, 12, silk(col, 0.86));
      }
      const d = this.dyn("flowExhaust");
      d.update(b);
      renderer.drawMesh(d, root, flowExhaust);
    }

    // Drivetrain overlay (transfer and finale only): drawn in front of the
    // engine cutaway as a powertrain schematic once the camera pulls back.
    const drive = state.driveAlpha;
    if (drive > 0.004) {
      this.drawStatic("gearboxCavity", root, drive);
      this.drawStatic("gearboxEdge", root, drive);
      this.drawStatic("driveShaft", root, drive);
      this.drawStatic("diffCasing", root, drive);
      // Transmission 20T -> 40T, 2:1 reduction.
      this.drawGear("transDriveGear", TRANS_DRIVE.x, TRANS_DRIVE.y, 30, state.theta, drive);
      this.drawGear("transDrivenGear", TRANS_DRIVEN.x, TRANS_DRIVEN.y, 30, state.transDrivenDeg, drive);
      // Final drive 45T ring + 15T pinion, 3:1 reduction.
      this.drawGear("diffRingGear", DIFF.x, DIFF.y, 30, state.wheelDeg, drive);
      this.drawGear("diffPinion", DIFF_PINION.x, DIFF_PINION.y, 32, state.pinionDeg, drive);
      // Rotating shaft glints.
      {
        const b = new MeshBuilder();
        const a = { x: TRANS_DRIVEN.x, y: TRANS_DRIVEN.y };
        const c = { x: DIFF_PINION.x, y: DIFF_PINION.y };
        const mid = { x: 68, y: 505 };
        const phase = mod(-state.transDrivenDeg / 360, 1);
        for (let k = 0; k < 5; k++) {
          const u = (k / 5 + phase) % 1;
          let p: P2;
          if (u < 0.72) {
            const q = u / 0.72;
            p = { x: a.x + (mid.x - a.x) * q, y: a.y + (mid.y - a.y) * q };
          } else {
            const q = (u - 0.72) / 0.28;
            p = { x: mid.x + (c.x - mid.x) * q, y: mid.y + (c.y - mid.y) * q };
          }
          b.addDisk(p.x, p.y, 34.2, 4.4, 4.4, 14, silk("#BDEBFF", 0.86));
        }
        const d = this.dyn("shaftGlints");
        d.update(b);
        renderer.drawMesh(d, root, drive);
      }
      this.drawWheel(WHEEL_L.x, WHEEL_L.y, state.wheelDeg, drive);
      this.drawWheel(WHEEL_R.x, WHEEL_R.y, state.wheelDeg, drive);
    }
    this.stats.dynamicGeometryMs = performance.now() - tGeo0;
    this.stats.drawCalls = renderer.drawStats.calls;
    this.stats.triangles = Math.round(renderer.drawStats.triangles);
  }

  prepareMovingShapes() {
    // Piston local shape (crown at pinY - 58, skirt at pinY + 48).
    const top = -PISTON_CROWN_OFFSET;
    const bottom = PISTON_SKIRT_OFFSET;
    const cy = (top + bottom) / 2;
    const h = bottom - top;
    const pts = rounded(0, cy, PISTON_HALF * 2, h, 12, 6);
    this.buildShape(
      "piston", pts, 8, -6, "pistonFace", silk("#8FAAC4"), silk("#3A5672"), INK, 3.2,
    );
    this.solid("pistonDetail", (b) => {
      // Ring grooves.
      for (const y of [-46, -37, -28]) {
        b.addRibbon([{ x: -63, y, z: 8.2 }, { x: 63, y, z: 8.2 }], 4.2, silk("#1B334B"), false);
        b.addRibbon([{ x: -63, y: y + 2.8, z: 8.25 }, { x: 63, y: y + 2.8, z: 8.25 }], 1.6,
          withAlpha(silk("#E9F5FF"), 0.55), false);
      }
      // Crown highlight and skirt reliefs.
      b.addRibbon([{ x: -52, y: -53, z: 8.25 }, { x: 52, y: -53, z: 8.25 }], 3.0,
        withAlpha(silk("#FFFFFF"), 0.62), false, true);
      for (const s of [-1, 1]) {
        const cut = rounded(s * 42, 34, 26, 26, 6, 4);
        b.addPolygon(cut, 8.15, silk("#152C43"), false);
        b.addRibbon(cut.map((p) => ({ ...p, z: 8.2 })), 2.4, INK, true);
      }
      // Wrist pin boss.
      b.addDisk(0, 0, 8.2, 20, 20, 24, silk("#27435F"));
      b.addCircleStroke(0, 0, 8.2, 20, 2.6, INK, 24);
      b.addCircleStroke(0, 0, 8.3, 20, 1.2, withAlpha(silk("#D8EBFF"), 0.55), 24);
    });

    // Crank web: pear-shaped counterweight with arm and pin.
    const web: P2[] = [];
    for (let i = 0; i < 56; i++) {
      const a = (i / 56) * Math.PI * 2;
      const down = Math.max(0, Math.sin(a));
      const r = 58 + 20 * Math.pow(down, 2.2);
      web.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    this.buildShape(
      "crankWeb", web, 4, -10, "crankFace", silk("#7B99B5"), silk("#304B65"), INK, 3.4,
    );
    this.solid("crankArm", (b) => {
      const arm = [{ x: 0, y: 4, z: 4.4 }, { x: 0, y: -CRANK_R, z: 4.4 }];
      b.addRibbon(arm, 56, INK, false, true);
      b.addRibbon(arm, 44, silk("#8EAAC5"), false, true);
      b.addRibbon(arm, 22, silk("#C8DAEA"), false, true);
      b.addRibbon(arm, 5, withAlpha(silk("#FFFFFF"), 0.7), false, true);
      b.addCircleStroke(0, 0, 4.5, 42, 4, INK, 36);
      b.addCircleStroke(0, 0, 4.6, 42, 1.8, withAlpha(silk("#E8F4FF"), 0.45), 36);
      b.addCircleStroke(0, 44, 4.5, 68, 3, withAlpha(silk("#D9A63A", 0.35), 1), 44);
    });
    const pinB = new MeshBuilder();
    pinB.addDisk(0, -CRANK_R, 6.2, 20, 20, 28, WHITE, true);
    this.meshes.set("crankPinFace", this.registerMesh(
      this.renderer.uploadMesh(pinB, this.tex("goldFace")), pinB,
    ));
    this.solid("crankPinEdge", (b) => {
      b.addCircleStroke(0, -CRANK_R, 6.3, 20, 3.2, INK, 28);
      b.addCircleStroke(0, -CRANK_R, 6.35, 12, 2.0, withAlpha(silk("#6D4814"), 0.75), 22);
      b.addRibbon([
        { x: -10, y: -CRANK_R - 10, z: 6.35 }, { x: 7, y: -CRANK_R - 12, z: 6.35 },
      ], 3.4, withAlpha(silk("#FFFFFF"), 0.62), false, true);
    });
  }

  render(state: EngineState) {
    if (!this.shapes.has("piston")) this.prepareMovingShapes();
    const t0 = performance.now();
    this.renderScene(state);
    this.stats.frameRenderMs = performance.now() - t0;
    this.stats.meshes = this.meshes.size + this.shapes.size * 3 + this.gears.size * 4;
    this.stats.dynamicBuffers = this.dynMap.size;
  }

  currentStats() {
    return {
      static: {
        meshes: this.stats.meshes, vertices: Math.round(this.stats.vertices),
        triangles: Math.round(this.stats.trianglesUploaded), textures: this.textures.size,
        dynamicBuffers: this.dynMap.size,
      },
      lastFrame: {
        drawCalls: this.stats.drawCalls, triangles: this.stats.triangles,
        dynamicGeometryMs: Math.round(this.stats.dynamicGeometryMs * 100) / 100,
        frameRenderMs: Math.round(this.stats.frameRenderMs * 100) / 100,
      },
    };
  }

  dispose() {
    this.textures.clear();
    this.shapes.clear();
    this.gears.clear();
    this.meshes.clear();
    this.dynMap.clear();
    this.renderer.dispose();
  }
}
