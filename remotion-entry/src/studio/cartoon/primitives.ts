// Reusable indexed primitives for the Cartoon 3D engine.
// Vertex layout: interleaved position (3) + normal (3) floats, Y up.

import {TAU, normalMatrix3, type Mat4, type V3} from "./math";

export type MeshData = {vertices: Float32Array; indices: Uint32Array};

class Builder {
  v: number[] = [];
  i: number[] = [];
  vertex(p: V3, n: V3) {
    const index = this.v.length / 6;
    this.v.push(p[0], p[1], p[2], n[0], n[1], n[2]);
    return index;
  }
  tri(a: number, b: number, c: number) {
    if (a !== b && b !== c && c !== a) this.i.push(a, b, c);
  }
  quad(a: number, b: number, c: number, d: number) {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }
  build(): MeshData {
    return {vertices: new Float32Array(this.v), indices: new Uint32Array(this.i)};
  }
}

function addGrid(
  b: Builder,
  rows: number,
  cols: number,
  point: (u: number, v: number) => {p: V3; n: V3},
  flip = false,
) {
  const offset = b.v.length / 6;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const {p, n} = point(i / cols, j / rows);
      b.vertex(p, n);
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = offset + j * (cols + 1) + i;
      const b0 = a + 1;
      const c = a + cols + 2;
      const d = a + cols + 1;
      if (flip) {
        b.tri(a, c, b0);
        b.tri(a, d, c);
      } else {
        b.tri(a, b0, c);
        b.tri(a, c, d);
      }
    }
  }
}

export function emptyMesh(): MeshData {
  return new Builder().build();
}

export function mergeMeshes(...meshes: MeshData[]): MeshData {
  const b = new Builder();
  for (const mesh of meshes) {
    const offset = b.v.length / 6;
    b.v.push(...mesh.vertices);
    for (let i = 0; i < mesh.indices.length; i++) b.i.push(mesh.indices[i] + offset);
  }
  return b.build();
}

export function transformMesh(mesh: MeshData, m: Mat4): MeshData {
  const nm = normalMatrix3(m);
  const out = new Float32Array(mesh.vertices.length);
  for (let i = 0; i < mesh.vertices.length; i += 6) {
    const x = mesh.vertices[i], y = mesh.vertices[i + 1], z = mesh.vertices[i + 2];
    out[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
    out[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    out[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    const nx = mesh.vertices[i + 3], ny = mesh.vertices[i + 4], nz = mesh.vertices[i + 5];
    const ox = nm[0] * nx + nm[3] * ny + nm[6] * nz;
    const oy = nm[1] * nx + nm[4] * ny + nm[7] * nz;
    const oz = nm[2] * nx + nm[5] * ny + nm[8] * nz;
    const l = Math.hypot(ox, oy, oz) || 1;
    out[i + 3] = ox / l;
    out[i + 4] = oy / l;
    out[i + 5] = oz / l;
  }
  return {vertices: out, indices: new Uint32Array(mesh.indices)};
}

export function box(w: number, h: number, d: number): MeshData {
  const b = new Builder();
  const hx = w / 2, hy = h / 2, hz = d / 2;
  const faces: Array<[V3, V3]> = [
    [[1, 0, 0], [0, 0, -1]],
    [[-1, 0, 0], [0, 0, 1]],
    [[0, 1, 0], [1, 0, 0]],
    [[0, -1, 0], [1, 0, 0]],
    [[0, 0, 1], [1, 0, 0]],
    [[0, 0, -1], [-1, 0, 0]],
  ];
  for (const [n, u] of faces) {
    // V = N x U so U x V = N.
    const v: V3 = [
      n[1] * u[2] - n[2] * u[1],
      n[2] * u[0] - n[0] * u[2],
      n[0] * u[1] - n[1] * u[0],
    ];
    const hn = Math.abs(n[0]) * hx + Math.abs(n[1]) * hy + Math.abs(n[2]) * hz;
    const uh = Math.abs(u[0]) * hx + Math.abs(u[1]) * hy + Math.abs(u[2]) * hz;
    const vh = Math.abs(v[0]) * hx + Math.abs(v[1]) * hy + Math.abs(v[2]) * hz;
    const c: V3 = [n[0] * hn, n[1] * hn, n[2] * hn];
    const corner = (su: number, sv: number): V3 => [
      c[0] + u[0] * uh * su + v[0] * vh * sv,
      c[1] + u[1] * uh * su + v[1] * vh * sv,
      c[2] + u[2] * uh * su + v[2] * vh * sv,
    ];
    const pts = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    const idx = pts.map((p) => b.vertex(p, n));
    b.quad(idx[0], idx[1], idx[2], idx[3]);
  }
  return b.build();
}

// Rounded cube from a superellipsoid cube map. `squareness` > 2 rounds edges;
// 5..8 reads as a soft toon box while keeping flat-ish faces.
export function roundedBox(w: number, h: number, d: number, squareness = 5, segments = 10): MeshData {
  const b = new Builder();
  const hx = w / 2, hy = h / 2, hz = d / 2;
  const n = squareness;
  const faces: Array<[V3, V3]> = [
    [[1, 0, 0], [0, 0, -1]],
    [[-1, 0, 0], [0, 0, 1]],
    [[0, 1, 0], [1, 0, 0]],
    [[0, -1, 0], [1, 0, 0]],
    [[0, 0, 1], [1, 0, 0]],
    [[0, 0, -1], [-1, 0, 0]],
  ];
  for (const [N, U] of faces) {
    const V: V3 = [
      N[1] * U[2] - N[2] * U[1],
      N[2] * U[0] - N[0] * U[2],
      N[0] * U[1] - N[1] * U[0],
    ];
    addGrid(b, segments, segments, (u, v) => {
      const su = u * 2 - 1, sv = v * 2 - 1;
      const cube: V3 = [
        N[0] + U[0] * su + V[0] * sv,
        N[1] + U[1] * su + V[1] * sv,
        N[2] + U[2] * su + V[2] * sv,
      ];
      const s = Math.pow(
        Math.pow(Math.abs(cube[0]), n) + Math.pow(Math.abs(cube[1]), n) + Math.pow(Math.abs(cube[2]), n),
        -1 / n,
      );
      const p: V3 = [cube[0] * s * hx, cube[1] * s * hy, cube[2] * s * hz];
      const g: V3 = [
        Math.sign(p[0]) * Math.pow(Math.abs(p[0] / hx), n - 1) / hx,
        Math.sign(p[1]) * Math.pow(Math.abs(p[1] / hy), n - 1) / hy,
        Math.sign(p[2]) * Math.pow(Math.abs(p[2] / hz), n - 1) / hz,
      ];
      const gl = Math.hypot(g[0], g[1], g[2]) || 1;
      return {p, n: [g[0] / gl, g[1] / gl, g[2] / gl]};
    });
  }
  return b.build();
}

export function sphere(radius: number, cols = 24, rows = 16, thetaLength = Math.PI): MeshData {
  const b = new Builder();
  addGrid(b, rows, cols, (u, v) => {
    const theta = u * TAU;
    const phi = v * thetaLength;
    const sp = Math.sin(phi);
    const p: V3 = [
      radius * sp * Math.sin(theta),
      radius * Math.cos(phi),
      radius * sp * Math.cos(theta),
    ];
    return {p, n: [sp * Math.sin(theta), Math.cos(phi), sp * Math.cos(theta)]};
  }, true);
  return b.build();
}

export function cylinder(rTop: number, rBottom: number, height: number, segments = 24, capped = true): MeshData {
  const b = new Builder();
  const h = height / 2;
  const slope = (rTop - rBottom) / height;
  addGrid(b, 1, segments, (u, v) => {
    // v=0 bottom, v=1 top for outward winding.
    const theta = u * TAU;
    const r = rBottom + (rTop - rBottom) * v;
    const y = -h + height * v;
    const nl = Math.hypot(1, slope);
    return {
      p: [r * Math.sin(theta), y, r * Math.cos(theta)],
      n: [Math.sin(theta) / nl, -slope / nl, Math.cos(theta) / nl],
    };
  });
  if (capped) {
    for (const [y, normalY, top] of [[h, 1, true], [-h, -1, false]] as const) {
      const r = top ? rTop : rBottom;
      if (r <= 1e-6) continue;
      const center = b.vertex([0, y, 0], [0, normalY, 0]);
      const ring: number[] = [];
      for (let i = 0; i <= segments; i++) {
        const theta = (i / segments) * TAU;
        ring.push(b.vertex([r * Math.sin(theta), y, r * Math.cos(theta)], [0, normalY, 0]));
      }
      for (let i = 0; i < segments; i++) {
        if (top) b.tri(center, ring[i], ring[i + 1]);
        else b.tri(center, ring[i + 1], ring[i]);
      }
    }
  }
  return b.build();
}

export function cone(radius: number, height: number, segments = 24): MeshData {
  return cylinder(0, radius, height, segments, true);
}

export function capsule(radius: number, length: number, cols = 20, capRows = 6, pivotTop = false): MeshData {
  const b = new Builder();
  const half = length / 2;
  const rows = capRows * 2 + 2;
  addGrid(b, rows, cols, (u, v) => {
    const theta = u * TAU;
    const t = v * (capRows * 2 + 2);
    let y: number;
    let radial: number;
    let ny: number;
    if (t <= capRows) {
      const phi = (t / capRows) * (Math.PI / 2);
      radial = radius * Math.sin(phi);
      y = half + radius * Math.cos(phi);
      ny = Math.cos(phi);
    } else if (t <= capRows + 2) {
      const k = (t - capRows) / 2;
      radial = radius;
      y = half - length * k;
      ny = 0;
    } else {
      const phi = Math.PI / 2 + ((t - capRows - 2) / capRows) * (Math.PI / 2);
      radial = radius * Math.sin(phi);
      y = -half + radius * Math.cos(phi);
      ny = Math.cos(phi);
    }
    const sr = radial / radius;
    const p: V3 = [radial * Math.sin(theta), y, radial * Math.cos(theta)];
    if (pivotTop) p[1] -= half + radius;
    return {
      p,
      n: [sr * Math.sin(theta), ny, sr * Math.cos(theta)],
    };
  }, true);
  return b.build();
}

export function torus(majorRadius: number, minorRadius: number, majorSegments = 40, minorSegments = 12): MeshData {
  const b = new Builder();
  addGrid(b, minorSegments, majorSegments, (u, v) => {
    const theta = u * TAU;
    const phi = v * TAU;
    const rr = majorRadius + minorRadius * Math.cos(phi);
    const p: V3 = [rr * Math.sin(theta), minorRadius * Math.sin(phi), rr * Math.cos(theta)];
    const n: V3 = [Math.cos(phi) * Math.sin(theta), Math.sin(phi), Math.cos(phi) * Math.cos(theta)];
    return {p, n};
  });
  return b.build();
}

// Partial torus lying in the XY plane (axis along Z). Angles are measured in
// the plane so theta=PI/2 points to +X and theta=PI points to +Y.
export function arcTorus(
  majorRadius: number,
  minorRadius: number,
  thetaStart: number,
  thetaEnd: number,
  majorSegments = 32,
  minorSegments = 10,
): MeshData {
  const b = new Builder();
  addGrid(b, minorSegments, majorSegments, (u, v) => {
    const theta = thetaStart + (thetaEnd - thetaStart) * u;
    const phi = v * TAU;
    const rr = majorRadius + minorRadius * Math.cos(phi);
    return {
      p: [rr * Math.sin(theta), -rr * Math.cos(theta), minorRadius * Math.sin(phi)],
      n: [Math.sin(theta) * Math.cos(phi), -Math.cos(theta) * Math.cos(phi), Math.sin(phi)],
    };
  });
  return b.build();
}

export function planeXY(w: number, h: number): MeshData {
  const b = new Builder();
  const hw = w / 2, hh = h / 2;
  const n: V3 = [0, 0, 1];
  const pts: V3[] = [
    [-hw, -hh, 0], [hw, -hh, 0], [hw, hh, 0], [-hw, hh, 0],
  ];
  const idx = pts.map((p) => b.vertex(p, n));
  b.quad(idx[0], idx[1], idx[2], idx[3]);
  return b.build();
}

export function planeXZ(w: number, d: number): MeshData {
  const b = new Builder();
  const hw = w / 2, hd = d / 2;
  const n: V3 = [0, 1, 0];
  const pts: V3[] = [
    [-hw, 0, hd], [hw, 0, hd], [hw, 0, -hd], [-hw, 0, -hd],
  ];
  const idx = pts.map((p) => b.vertex(p, n));
  b.quad(idx[0], idx[1], idx[2], idx[3]);
  return b.build();
}

export function disc(radius: number, segments = 32): MeshData {
  const b = new Builder();
  const center = b.vertex([0, 0, 0], [0, 1, 0]);
  const ring: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * TAU;
    ring.push(b.vertex([radius * Math.sin(theta), 0, radius * Math.cos(theta)], [0, 1, 0]));
  }
  for (let i = 0; i < segments; i++) b.tri(center, ring[i], ring[i + 1]);
  return b.build();
}

export type MeshDataMap = Record<string, MeshData>;
