// Isolated WebGL2 2.5D vector renderer for the Mechanical Watch proof of concept.
// No external dependencies; everything uses the browser's native WebGL2 APIs.

export type RGBA = [number, number, number, number];
export type P2 = { x: number; y: number };
export type P3 = { x: number; y: number; z: number };

export const WHITE: RGBA = [1, 1, 1, 1];

export function parseColor(value: string, alpha = 1): RGBA {
  const s = value.trim();
  if (s.startsWith("#")) {
    let h = s.slice(1);
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const n = parseInt(h, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, alpha];
  }
  const m = s.match(/rgba?\(([^)]+)\)/i);
  if (m) {
    const p = m[1].split(",").map((x) => parseFloat(x));
    return [p[0] / 255, p[1] / 255, p[2] / 255, (p[3] ?? 1) * alpha];
  }
  throw new Error("Unsupported color: " + s);
}

export function withAlpha(c: RGBA, a: number): RGBA {
  return [c[0], c[1], c[2], c[3] * a];
}

export function mixColor(a: RGBA, b: RGBA, t: number): RGBA {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
}

export type Mat4 = Float32Array;

export const mat4Identity = (): Mat4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export function mat4Multiply(a: Mat4, b: Mat4): Mat4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}

export function mat4Translate(x: number, y: number, z: number): Mat4 {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
}

export function mat4RotateZ(deg: number): Mat4 {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a);
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export function mat4Scale(x: number, y: number, z: number): Mat4 {
  return new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);
}

export function mat4TranslateRotate(x: number, y: number, z: number, deg: number): Mat4 {
  return mat4Multiply(mat4Translate(x, y, z), mat4RotateZ(deg));
}

// Exact homogeneous form of the existing SVG projector() in state.ts.
export function projectorMatrix(camera: { yaw: number; pitch: number; targetY: number; zoom: number; targetX?: number }): Mat4 {
  const { yaw, pitch, targetY, zoom } = camera;
  const targetX = camera.targetX ?? 0;
  const s = Math.sin(yaw), c = Math.cos(yaw), up = Math.sin(pitch), flat = Math.cos(pitch);
  const W = [-flat * s, up, -flat * c, 3600 + flat * s * targetX - 90 * flat * c - up * targetY];
  const A = [c, 0, -s, -c * targetX - 90 * s];
  const B = [up * s, flat, up * c, -flat * targetY - up * s * targetX + 90 * up * c];
  const kx = zoom * (3600 / 540);
  const ky = zoom * (3600 / 960);
  const constY = 1 - 878 / 960;
  const rowX = A.map((v) => v * kx);
  const rowY = [0, 1, 2, 3].map((i) => constY * W[i] - ky * B[i]);
  const rowZ = [0, 0, 0, 0];
  const rowW = W;
  // Column-major WebGL matrix.
  return new Float32Array([
    rowX[0], rowY[0], rowZ[0], rowW[0],
    rowX[1], rowY[1], rowZ[1], rowW[1],
    rowX[2], rowY[2], rowZ[2], rowW[2],
    rowX[3], rowY[3], rowZ[3], rowW[3],
  ]);
}

export function orthoPixelMatrix(width: number, height: number): Mat4 {
  // x right/y down pixels -> NDC
  return new Float32Array([
    2 / width, 0, 0, 0,
    0, -2 / height, 0, 0,
    0, 0, 1, 0,
    -1, 1, 0, 1,
  ]);
}

export type GradientStop = { offset: number; color: RGBA };

export type GradientSpec =
  | { kind: "linear"; x1?: number; y1?: number; x2?: number; y2?: number; stops: GradientStop[] }
  | { kind: "radial"; cx?: number; cy?: number; r?: number; stops: GradientStop[] };

export function makeGradientTexture(gl: WebGL2RenderingContext, spec: GradientSpec, size = 64): WebGLTexture {
  const data = new Uint8Array(size * size * 4);
  const sample = (tRaw: number): RGBA => {
    const stops = spec.stops;
    const t = Math.max(0, Math.min(1, tRaw));
    if (t <= stops[0].offset) return stops[0].color;
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i].offset) {
        const a = stops[i - 1], b = stops[i];
        const u = (t - a.offset) / Math.max(1e-6, b.offset - a.offset);
        return mixColor(a.color, b.color, u);
      }
    }
    return stops[stops.length - 1].color;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size, v = (y + 0.5) / size;
      let t: number;
      if (spec.kind === "linear") {
        const x1 = spec.x1 ?? 0, y1 = spec.y1 ?? 0, x2 = spec.x2 ?? 1, y2 = spec.y2 ?? 1;
        const dx = x2 - x1, dy = y2 - y1;
        t = ((u - x1) * dx + (v - y1) * dy) / Math.max(1e-9, dx * dx + dy * dy);
      } else {
        const cx = spec.cx ?? 0.5, cy = spec.cy ?? 0.5, r = spec.r ?? 0.5;
        t = Math.hypot(u - cx, v - cy) / r;
      }
      const c = sample(t);
      const i = (y * size + x) * 4;
      data[i] = Math.round(c[0] * 255);
      data[i + 1] = Math.round(c[1] * 255);
      data[i + 2] = Math.round(c[2] * 255);
      data[i + 3] = Math.round(c[3] * 255);
    }
  }
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

export function makeSolidTexture(gl: WebGL2RenderingContext, c: RGBA): WebGLTexture {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
    new Uint8Array([c[0] * 255, c[1] * 255, c[2] * 255, c[3] * 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  return tex;
}

export function makeSoftShadowTexture(gl: WebGL2RenderingContext, size = 64): WebGLTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1;
      const v = ((y + 0.5) / size) * 2 - 1;
      const d = Math.hypot(u, v);
      const a = Math.max(0, 1 - Math.min(1, Math.max(0, (d - 0.35) / 0.65)));
      const i = (y * size + x) * 4;
      data[i] = 255; data[i + 1] = 255; data[i + 2] = 255;
      data[i + 3] = Math.round((a * a * (3 - 2 * a)) * 255);
    }
  }
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

export class MeshBuilder {
  readonly vertices: number[] = [];
  readonly indices: number[] = [];

  vertex(x: number, y: number, z: number, u: number, v: number, c: RGBA, nx = 0, ny = 0): number {
    const i = this.vertices.length / 11;
    this.vertices.push(x, y, z, u, v, c[0], c[1], c[2], c[3], nx, ny);
    return i;
  }

  tri(a: number, b: number, c: number) {
    this.indices.push(a, b, c);
  }

  quadIdx(a: number, b: number, c: number, d: number) {
    this.indices.push(a, b, c, a, c, d);
  }

  addColorQuad(p0: P2, p1: P2, p2: P2, p3: P2, z: number, c: RGBA) {
    const a = this.vertex(p0.x, p0.y, z, 0, 0, c);
    const b = this.vertex(p1.x, p1.y, z, 1, 0, c);
    const d = this.vertex(p2.x, p2.y, z, 1, 1, c);
    const e = this.vertex(p3.x, p3.y, z, 0, 1, c);
    this.quadIdx(a, b, d, e);
  }

  addDisk(cx: number, cy: number, z: number, rx: number, ry: number, n: number, color: RGBA, texture = false) {
    const uvBbox = texture;
    const c = this.vertex(cx, cy, z, 0.5, 0.5, color);
    const start = this.vertices.length / 11;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
      const u = uvBbox ? 0.5 + (x - cx) / (rx * 2) : 0;
      const v = uvBbox ? 0.5 + (y - cy) / (ry * 2) : 0;
      this.vertex(x, y, z, u, v, color);
    }
    for (let i = 0; i < n; i++) {
      const a = start + i, b = start + ((i + 1) % n);
      this.tri(c, a, b);
    }
  }

  addAnnulus(cx: number, cy: number, z: number, rOuter: number, rInner: number, n: number, color: RGBA) {
    const start = this.vertices.length / 11;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      for (const r of [rOuter, rInner]) {
        const x = cx + ca * r, y = cy + sa * r;
        this.vertex(x, y, z, 0.5 + x / (rOuter * 2), 0.5 + y / (rOuter * 2), color);
      }
    }
    for (let i = 0; i < n; i++) {
      const a = start + i * 2, b = start + ((i + 1) % n) * 2;
      this.quadIdx(a, b, b + 1, a + 1);
    }
  }

  // Closed or open ribbon in world/local coordinates with width in world units.
  addRibbon(points: P3[], width: number, color: RGBA, closed: boolean, roundCaps = false) {
    const n = points.length;
    if (n < 2) return;
    const half = width / 2;
    const left: P3[] = [];
    const right: P3[] = [];
    const segCount = closed ? n : n - 1;
    for (let i = 0; i < n; i++) {
      let t1x = 0, t1y = 0, t2x = 0, t2y = 0;
      if (closed) {
        const p = points[(i - 1 + n) % n], c = points[i], nx = points[(i + 1) % n];
        t1x = c.x - p.x; t1y = c.y - p.y;
        t2x = nx.x - c.x; t2y = nx.y - c.y;
      } else {
        const c = points[i];
        if (i > 0) { t1x = c.x - points[i - 1].x; t1y = c.y - points[i - 1].y; }
        if (i < n - 1) { t2x = points[i + 1].x - c.x; t2y = points[i + 1].y - c.y; }
        if (i === 0) { t1x = t2x; t1y = t2y; }
        if (i === n - 1) { t2x = t1x; t2y = t1y; }
      }
      const l1 = Math.hypot(t1x, t1y) || 1, l2 = Math.hypot(t2x, t2y) || 1;
      const n1x = -t1y / l1, n1y = t1x / l1;
      const n2x = -t2y / l2, n2y = t2x / l2;
      let nx = n1x + n2x, ny = n1y + n2y;
      const nl = Math.hypot(nx, ny);
      if (nl < 1e-5) { nx = n1x; ny = n1y; } else { nx /= nl; ny /= nl; }
      const dot = Math.max(0.25, nx * n1x + ny * n1y);
      const m = Math.min(3, 1 / dot);
      const px = points[i].x, py = points[i].y, pz = points[i].z;
      left.push({ x: px + nx * half * m, y: py + ny * half * m, z: pz });
      right.push({ x: px - nx * half * m, y: py - ny * half * m, z: pz });
    }
    const start = this.vertices.length / 11;
    for (let i = 0; i < n; i++) {
      const l = left[i], r = right[i];
      this.vertex(l.x, l.y, l.z, 0, 0, color);
      this.vertex(r.x, r.y, r.z, 0, 0, color);
    }
    for (let i = 0; i < segCount; i++) {
      const j = (i + 1) % n;
      const a = start + i * 2, b = start + j * 2;
      this.quadIdx(a, b, b + 1, a + 1);
    }
    if (roundCaps && !closed) {
      for (const idx of [0, n - 1]) {
        const p = points[idx];
        const c = this.vertex(p.x, p.y, p.z, 0, 0, color);
        const s = this.vertices.length / 11;
        const capN = 8;
        for (let k = 0; k < capN; k++) {
          const a = (k / capN) * Math.PI * 2;
          this.vertex(p.x + Math.cos(a) * half, p.y + Math.sin(a) * half, p.z, 0, 0, color);
        }
        for (let k = 0; k < capN; k++) this.tri(c, s + k, s + ((k + 1) % capN));
      }
    }
  }

  addDashedRibbon(points: P3[], width: number, color: RGBA, dash: number, gap: number) {
    let travel = 0;
    let drawing = true;
    let remaining = dash;
    let seg: P3[] = [{ ...points[0] }];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      let pos = 0;
      while (pos < len - 1e-6) {
        const step = Math.min(remaining, len - pos);
        const t1 = pos / len, t2 = (pos + step) / len;
        const p1 = { x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1, z: a.z + (b.z - a.z) * t1 };
        const p2 = { x: a.x + (b.x - a.x) * t2, y: a.y + (b.y - a.y) * t2, z: a.z + (b.z - a.z) * t2 };
        if (drawing) {
          if (seg.length === 0) seg.push(p1);
          seg.push(p2);
        }
        pos += step;
        remaining -= step;
        if (remaining <= 1e-6) {
          if (drawing && seg.length >= 2) this.addRibbon(seg, width, color, false, false);
          drawing = !drawing;
          remaining = drawing ? dash : gap;
          seg = drawing ? [p2] : [];
        }
      }
      travel += len;
    }
    if (drawing && seg.length >= 2) this.addRibbon(seg, width, color, false, false);
    return travel;
  }

  addPolygon(points: P2[], z: number, color: RGBA, texture: boolean) {
    const n = points.length;
    if (n < 3) return;
    let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
    for (const p of points) {
      minx = Math.min(minx, p.x); maxx = Math.max(maxx, p.x);
      miny = Math.min(miny, p.y); maxy = Math.max(maxy, p.y);
    }
    const w = Math.max(1e-6, maxx - minx), h = Math.max(1e-6, maxy - miny);
    // Ear clipping (handles both orientations).
    let area = 0;
    for (let i = 0; i < n; i++) {
      const a = points[i], b = points[(i + 1) % n];
      area += a.x * b.y - b.x * a.y;
    }
    const ccw = area > 0;
    const idx = Array.from({ length: n }, (_, i) => i);
    const tris: number[][] = [];
    const inside = (p: P2, a: P2, b: P2, c: P2) => {
      const s1 = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
      const s2 = (c.x - b.x) * (p.y - b.y) - (c.y - b.y) * (p.x - b.x);
      const s3 = (a.x - c.x) * (p.y - c.y) - (a.y - c.y) * (p.x - c.x);
      if (ccw) return s1 >= -1e-9 && s2 >= -1e-9 && s3 >= -1e-9;
      return s1 <= 1e-9 && s2 <= 1e-9 && s3 <= 1e-9;
    };
    let guard = 0;
    while (idx.length > 3 && guard++ < n * n * 2) {
      let clipped = false;
      for (let i = 0; i < idx.length; i++) {
        const ia = idx[(i - 1 + idx.length) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length];
        const a = points[ia], b = points[ib], c = points[ic];
        const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
        if ((ccw && cross <= 1e-9) || (!ccw && cross >= -1e-9)) continue;
        let contains = false;
        for (const j of idx) {
          if (j === ia || j === ib || j === ic) continue;
          if (inside(points[j], a, b, c)) { contains = true; break; }
        }
        if (contains) continue;
        tris.push([ia, ib, ic]);
        idx.splice(i, 1);
        clipped = true;
        break;
      }
      if (!clipped) break;
    }
    if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]]);
    if (tris.length === 0) {
      for (let i = 1; i < n - 1; i++) tris.push([0, i, i + 1]);
    }
    const start = this.vertices.length / 11;
    for (const p of points) {
      const u = texture ? (p.x - minx) / w : 0;
      const v = texture ? (p.y - miny) / h : 0;
      this.vertex(p.x, p.y, z, u, v, color);
    }
    for (const t of tris) this.indices.push(start + t[0], start + t[1], start + t[2]);
  }

  addStarFan(points: P2[], cx: number, cy: number, z: number, color: RGBA, texture: boolean) {
    const n = points.length;
    if (n < 3) return;
    let maxR = 0;
    for (const p of points) maxR = Math.max(maxR, Math.hypot(p.x - cx, p.y - cy));
    const c = this.vertex(cx, cy, z, texture ? 0.5 : 0, texture ? 0.5 : 0, color);
    const start = this.vertices.length / 11;
    for (const p of points) {
      const u = texture ? 0.5 + (p.x - cx) / (maxR * 2) : 0;
      const v = texture ? 0.5 + (p.y - cy) / (maxR * 2) : 0;
      this.vertex(p.x, p.y, z, u, v, color);
    }
    for (let i = 0; i < n; i++) this.tri(c, start + i, start + ((i + 1) % n));
  }

  addCircleStroke(cx: number, cy: number, z: number, r: number, width: number, color: RGBA, n = 56, closed = true) {
    const pts: P3[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, z });
    }
    this.addRibbon(pts, width, color, closed);
  }

  addArc(cx: number, cy: number, z: number, r: number, from: number, to: number, width: number, color: RGBA, n = 18, roundCaps = true) {
    const pts: P3[] = [];
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, z });
    }
    this.addRibbon(pts, width, color, false, roundCaps);
  }
}

export type GpuMesh = {
  vao: WebGLVertexArrayObject;
  count: number;
  texture: WebGLTexture;
  instances: number;
  isSide?: boolean;
  sideColor?: RGBA;
  sideDark?: RGBA;
};

const MAIN_VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aUV;
layout(location=2) in vec4 aColor;
layout(location=3) in vec2 aNormal;
layout(location=4) in mat4 aInst;
uniform mat4 uProj;
uniform mat4 uModel;
out vec2 vUV;
out vec4 vColor;
out vec2 vNormal;
void main() {
  vec4 world = uModel * aInst * vec4(aPos, 1.0);
  gl_Position = uProj * world;
  vUV = aUV;
  vColor = aColor;
  vNormal = (uModel * vec4(aNormal, 0.0, 0.0)).xy;
}`;

const MAIN_FS = `#version 300 es
precision highp float;
in vec2 vUV;
in vec4 vColor;
in vec2 vNormal;
uniform sampler2D uTex;
uniform float uOpacity;
uniform float uShadeMode;
uniform vec4 uSideColor;
uniform vec4 uSideDark;
uniform vec3 uCameraSide;
out vec4 outColor;
void main() {
  if (uShadeMode > 0.5) {
    float vis = vNormal.x * uCameraSide.x - vNormal.y * uCameraSide.y * uCameraSide.z;
    if (vis <= 0.0001) discard;
    vec3 c = (vNormal.x * 0.6 - vNormal.y * 0.8 > 0.0) ? uSideColor.rgb : uSideDark.rgb;
    outColor = vec4(c, uOpacity);
  } else {
    vec4 c = texture(uTex, vUV) * vColor;
    c.a *= uOpacity;
    outColor = c;
  }
}`;

const BACKDROP_VS = `#version 300 es
uniform vec2 uRes;
out vec2 vPix;
void main() {
  vec2 ndc;
  if (gl_VertexID == 0) ndc = vec2(-1.0, -1.0);
  else if (gl_VertexID == 1) ndc = vec2(3.0, -1.0);
  else ndc = vec2(-1.0, 3.0);
  vPix = vec2((ndc.x * 0.5 + 0.5) * uRes.x, (1.0 - (ndc.y * 0.5 + 0.5)) * uRes.y);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`;

const BACKDROP_FS = `#version 300 es
precision highp float;
in vec2 vPix;
uniform vec2 uRes;
uniform float uBaseY;
uniform vec2 uShadowCenter;
uniform vec2 uShadowRadius;
uniform float uShadowOpacity;
out vec4 outColor;
vec3 stopColor(float t) {
  vec3 c0 = vec3(0.105882, 0.270588, 0.431373); // #1B456E
  vec3 c1 = vec3(0.054902, 0.152941, 0.262745); // #0E2743
  vec3 c2 = vec3(0.023529, 0.062745, 0.113725); // #06101D
  if (t < 0.45) return mix(c0, c1, t / 0.45);
  return mix(c1, c2, clamp((t - 0.45) / 0.55, 0.0, 1.0));
}
void blendOver(inout vec3 dst, vec3 src, float a) { dst = mix(dst, src, clamp(a, 0.0, 1.0)); }
void main() {
  vec2 uv = vPix / uRes;
  float t = length(vec2((uv.x - 0.5) / 0.62, (uv.y - 0.46) / 0.62));
  vec3 col = stopColor(t);
  // Stage rings
  vec2 c = vec2(540.0, uBaseY - 20.0);
  float d = distance(vPix, c);
  float aa = fwidth(d) + 0.6;
  float radii[3];
  radii[0] = 330.0; radii[1] = 470.0; radii[2] = 630.0;
  for (int i = 0; i < 3; i++) {
    float r = radii[i];
    float cov = 1.0 - smoothstep(0.7 - 0.5, 0.7 + 0.5, abs(d - r));
    // width 1.4 => half 0.7
    blendOver(col, vec3(0.45098, 0.72157, 0.93333), cov * (0.13 - float(i) * 0.03));
  }
  // Subtle horizontal lines
  for (int i = 0; i < 6; i++) {
    float ly = 250.0 + float(i) * 235.0;
    float cov = 1.0 - smoothstep(0.5, 1.5, abs(vPix.y - ly));
    blendOver(col, vec3(0.545098, 0.772549, 0.941176), cov * 0.035);
  }
  // Soft backdrop shadow under the case
  vec2 q = (vPix - uShadowCenter) / max(uShadowRadius, vec2(1.0));
  float sd = length(q);
  float sh = uShadowOpacity * (1.0 - smoothstep(0.35, 1.35, sd));
  blendOver(col, vec3(0.007843, 0.031373, 0.070588), sh);
  outColor = vec4(col, 1.0);
}`;

export class GLRenderer {
  readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  readonly width: number;
  readonly height: number;
  readonly whiteTex: WebGLTexture;
  readonly softShadowTex: WebGLTexture;
  readonly textures = new Map<string, WebGLTexture>();
  readonly shaderCompileMs: number;
  readonly contextInitMs: number;
  readonly backend: Record<string, string>;
  readonly drawStats = { calls: 0, triangles: 0 };
  readonly telemetry: Record<string, any> = {};
  private readonly mainProgram: WebGLProgram;
  private readonly backdropProgram: WebGLProgram;
  private readonly backdropVao: WebGLVertexArrayObject;
  private readonly loc: Record<string, WebGLUniformLocation | null>;
  private readonly backdropLoc: Record<string, WebGLUniformLocation | null>;
  private readonly identityInst: WebGLBuffer;
  private readonly meshes = new Set<GpuMesh>();
  private readonly dynamicMeshes = new Set<DynamicMesh>();
  private currentProj: Mat4 = mat4Identity();
  private currentSideCamera: [number, number, number] = [0, 0, 0];

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    const t0 = performance.now();
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: true,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error("WebGL2 context unavailable");
    this.gl = gl;
    this.canvas = canvas;
    this.width = width;
    this.height = height;
    this.contextInitMs = performance.now() - t0;
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    this.backend = {
      renderer: String(gl.getParameter(gl.RENDERER)),
      vendor: String(gl.getParameter(gl.VENDOR)),
      version: String(gl.getParameter(gl.VERSION)),
      shadingLanguage: String(gl.getParameter(gl.SHADING_LANGUAGE_VERSION)),
      unmaskedRenderer: dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : "",
      unmaskedVendor: dbg ? String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL)) : "",
      maxTextureSize: String(gl.getParameter(gl.MAX_TEXTURE_SIZE)),
      timerQueryExtension: gl.getExtension("EXT_disjoint_timer_query_webgl2") ? "available" : "unavailable",
    };
    const tShader = performance.now();
    this.mainProgram = this.program(MAIN_VS, MAIN_FS);
    this.backdropProgram = this.program(BACKDROP_VS, BACKDROP_FS);
    this.shaderCompileMs = performance.now() - tShader;
    this.loc = {
      uProj: gl.getUniformLocation(this.mainProgram, "uProj"),
      uModel: gl.getUniformLocation(this.mainProgram, "uModel"),
      uTex: gl.getUniformLocation(this.mainProgram, "uTex"),
      uOpacity: gl.getUniformLocation(this.mainProgram, "uOpacity"),
      uShadeMode: gl.getUniformLocation(this.mainProgram, "uShadeMode"),
      uSideColor: gl.getUniformLocation(this.mainProgram, "uSideColor"),
      uSideDark: gl.getUniformLocation(this.mainProgram, "uSideDark"),
      uCameraSide: gl.getUniformLocation(this.mainProgram, "uCameraSide"),
    };
    this.backdropLoc = {
      uRes: gl.getUniformLocation(this.backdropProgram, "uRes"),
      uBaseY: gl.getUniformLocation(this.backdropProgram, "uBaseY"),
      uShadowCenter: gl.getUniformLocation(this.backdropProgram, "uShadowCenter"),
      uShadowRadius: gl.getUniformLocation(this.backdropProgram, "uShadowRadius"),
      uShadowOpacity: gl.getUniformLocation(this.backdropProgram, "uShadowOpacity"),
    };
    this.whiteTex = makeSolidTexture(gl, [1, 1, 1, 1]);
    this.softShadowTex = makeSoftShadowTexture(gl);
    this.identityInst = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.identityInst);
    gl.bufferData(gl.ARRAY_BUFFER, mat4Identity(), gl.STATIC_DRAW);
    // Fullscreen empty VAO for backdrop shader (uses gl_VertexID).
    this.backdropVao = gl.createVertexArray()!;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.viewport(0, 0, width, height);
  }

  private compile(type: number, src: string): WebGLShader {
    const gl = this.gl;
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error("Shader compile failed: " + gl.getShaderInfoLog(s));
    }
    return s;
  }

  private program(vs: string, fs: string): WebGLProgram {
    const gl = this.gl;
    const p = gl.createProgram()!;
    gl.attachShader(p, this.compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, this.compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error("Program link failed: " + gl.getProgramInfoLog(p));
    }
    return p;
  }

  registerTexture(name: string, spec: GradientSpec) {
    const t0 = performance.now();
    const tex = makeGradientTexture(this.gl, spec);
    this.textures.set(name, tex);
    return performance.now() - t0;
  }

  private setupVertexLayout(vao: WebGLVertexArrayObject, vbo: WebGLBuffer, instVbo?: WebGLBuffer) {
    const gl = this.gl;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    const stride = 11 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 3 * 4);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 5 * 4);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, stride, 9 * 4);
    gl.bindBuffer(gl.ARRAY_BUFFER, instVbo ?? this.identityInst);
    for (let k = 0; k < 4; k++) {
      gl.enableVertexAttribArray(4 + k);
      gl.vertexAttribPointer(4 + k, 4, gl.FLOAT, false, 64, k * 16);
      gl.vertexAttribDivisor(4 + k, 1);
    }
    gl.bindVertexArray(null);
  }

  uploadMesh(builder: MeshBuilder, texture: WebGLTexture, opts?: {
    instances?: Mat4[];
    isSide?: boolean;
    sideColor?: RGBA;
    sideDark?: RGBA;
  }): GpuMesh {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    const vbo = gl.createBuffer()!;
    const ibo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.vertices), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(builder.indices), gl.STATIC_DRAW);
    let instVbo: WebGLBuffer | undefined;
    if (opts?.instances && opts.instances.length > 0) {
      instVbo = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, instVbo);
      const flat = new Float32Array(opts.instances.length * 16);
      opts.instances.forEach((m, i) => flat.set(m, i * 16));
      gl.bufferData(gl.ARRAY_BUFFER, flat, gl.STATIC_DRAW);
    }
    this.setupVertexLayout(vao, vbo, instVbo);
    // Keep element buffer binding on the VAO
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bindVertexArray(null);
    const mesh = {
      vao,
      count: builder.indices.length,
      texture,
      instances: opts?.instances?.length ?? 1,
      isSide: opts?.isSide,
      sideColor: opts?.sideColor,
      sideDark: opts?.sideDark,
    };
    this.meshes.add(mesh);
    return mesh;
  }

  createDynamicMesh(
    texture: WebGLTexture,
    opts?: { isSide?: boolean; sideColor?: RGBA; sideDark?: RGBA },
  ): DynamicMesh {
    const mesh = new DynamicMesh(this, texture, opts);
    this.dynamicMeshes.add(mesh);
    return mesh;
  }

  setProjection(proj: Mat4, camera: { yaw: number; pitch: number }) {
    this.currentProj = proj;
    this.currentSideCamera = [Math.sin(camera.yaw), Math.cos(camera.yaw), Math.sin(camera.pitch)];
  }

  resetDrawStats() {
    this.drawStats.calls = 0;
    this.drawStats.triangles = 0;
  }

  drawBackdrop(baseY: number, shadowCenter: [number, number], shadowRadius: [number, number], shadowOpacity: number) {
    const gl = this.gl;
    gl.useProgram(this.backdropProgram);
    gl.uniform2f(this.backdropLoc.uRes!, this.width, this.height);
    gl.uniform1f(this.backdropLoc.uBaseY!, baseY);
    gl.uniform2f(this.backdropLoc.uShadowCenter!, shadowCenter[0], shadowCenter[1]);
    gl.uniform2f(this.backdropLoc.uShadowRadius!, shadowRadius[0], shadowRadius[1]);
    gl.uniform1f(this.backdropLoc.uShadowOpacity!, shadowOpacity);
    gl.bindVertexArray(this.backdropVao);
    gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    gl.bindVertexArray(null);
    this.drawStats.calls++;
  }

  drawMesh(mesh: GpuMesh | DynamicMesh, model: Mat4, opacity = 1) {
    const gl = this.gl;
    const isDyn = mesh instanceof DynamicMesh;
    const g = isDyn ? mesh.gpu! : (mesh as GpuMesh);
    gl.useProgram(this.mainProgram);
    gl.uniformMatrix4fv(this.loc.uProj!, false, this.currentProj);
    gl.uniformMatrix4fv(this.loc.uModel!, false, model);
    gl.uniform1i(this.loc.uTex!, 0);
    gl.uniform1f(this.loc.uOpacity!, opacity);
    gl.uniform1f(this.loc.uShadeMode!, g.isSide ? 1 : 0);
    if (g.isSide) {
      const sc = g.sideColor ?? [1, 1, 1, 1];
      const sd = g.sideDark ?? [0, 0, 0, 1];
      gl.uniform4f(this.loc.uSideColor!, sc[0], sc[1], sc[2], sc[3]);
      gl.uniform4f(this.loc.uSideDark!, sd[0], sd[1], sd[2], sd[3]);
      gl.uniform3f(this.loc.uCameraSide!, this.currentSideCamera[0], this.currentSideCamera[1], this.currentSideCamera[2]);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, g.texture);
    gl.bindVertexArray(g.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0, g.instances);
    gl.bindVertexArray(null);
    this.drawStats.calls++;
    this.drawStats.triangles += g.count / 3 * g.instances;
  }

  disposeMesh(mesh: GpuMesh) {
    const gl = this.gl;
    if (mesh.vao) gl.deleteVertexArray(mesh.vao);
    if (mesh.texture && mesh.texture !== this.whiteTex && mesh.texture !== this.softShadowTex) {
      gl.deleteTexture(mesh.texture);
    }
  }

  disposeTexture(texture: WebGLTexture | null | undefined) {
    if (!texture) return;
    if (texture === this.whiteTex || texture === this.softShadowTex) return;
    this.gl.deleteTexture(texture);
    for (const [name, value] of this.textures) {
      if (value === texture) this.textures.delete(name);
    }
  }

  disposeDynamicMesh(mesh: DynamicMesh) {
    mesh.dispose();
    this.dynamicMeshes.delete(mesh);
  }

  dispose() {
    const gl = this.gl;
    for (const dyn of this.dynamicMeshes) dyn.dispose();
    this.dynamicMeshes.clear();
    for (const mesh of this.meshes) this.disposeMesh(mesh);
    this.meshes.clear();
    for (const tex of this.textures.values()) this.disposeTexture(tex);
    this.textures.clear();
    gl.deleteTexture(this.whiteTex);
    gl.deleteTexture(this.softShadowTex);
    gl.deleteProgram(this.mainProgram);
    gl.deleteProgram(this.backdropProgram);
    gl.deleteVertexArray(this.backdropVao);
    gl.deleteBuffer(this.identityInst);
    gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.useProgram(null);
  }
}

export class DynamicMesh {
  gpu: GpuMesh | null = null;
  private vbo: WebGLBuffer;
  private ibo: WebGLBuffer;
  private vao: WebGLVertexArrayObject;
  private capacityVerts = 0;
  private capacityIndices = 0;
  private readonly renderer: GLRenderer;
  readonly texture: WebGLTexture;
  readonly isSide: boolean;
  readonly sideColor?: RGBA;
  readonly sideDark?: RGBA;

  constructor(renderer: any, texture: WebGLTexture, opts?: { isSide?: boolean; sideColor?: RGBA; sideDark?: RGBA }) {
    this.renderer = renderer;
    this.texture = texture;
    this.isSide = !!opts?.isSide;
    this.sideColor = opts?.sideColor;
    this.sideDark = opts?.sideDark;
    const gl = renderer.gl as WebGL2RenderingContext;
    this.vao = gl.createVertexArray()!;
    this.vbo = gl.createBuffer()!;
    this.ibo = gl.createBuffer()!;
    renderer.setupVertexLayout(this.vao, this.vbo);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bindVertexArray(null);
    this.gpu = { vao: this.vao, count: 0, texture, instances: 1, isSide: this.isSide, sideColor: this.sideColor, sideDark: this.sideDark };
  }

  update(builder: MeshBuilder) {
    const gl = this.renderer.gl as WebGL2RenderingContext;
    const verts = new Float32Array(builder.vertices);
    const inds = new Uint32Array(builder.indices);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    if (verts.length > this.capacityVerts) {
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      this.capacityVerts = verts.length;
    } else if (verts.length > 0) {
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    if (inds.length > this.capacityIndices) {
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, inds, gl.DYNAMIC_DRAW);
      this.capacityIndices = inds.length;
    } else if (inds.length > 0) {
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, inds);
    }
    gl.bindVertexArray(null);
    this.gpu!.count = builder.indices.length;
    this.gpu!.instances = 1;
  }

  dispose() {
    const gl = this.renderer.gl as WebGL2RenderingContext;
    gl.deleteVertexArray(this.vao);
    gl.deleteBuffer(this.vbo);
    gl.deleteBuffer(this.ibo);
    if (this.texture && this.texture !== this.renderer.whiteTex && this.texture !== this.renderer.softShadowTex) {
      gl.deleteTexture(this.texture);
    }
    this.gpu = null;
  }
}
