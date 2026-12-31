// Small dependency-free 3D math helpers for the Cartoon 3D engine.
// Column-major 4x4 matrices (WebGL convention). World: X right, Y up, Z toward viewer.

export type V3 = [number, number, number];
export type RGB = [number, number, number];
export type Mat4 = Float32Array;

export const TAU = Math.PI * 2;

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mix3 = (a: V3, b: V3, t: number): V3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
export const add3 = (a: V3, b: V3, s = 1): V3 => [
  a[0] + b[0] * s,
  a[1] + b[1] * s,
  a[2] + b[2] * s,
];
export const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale3 = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len3 = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const normalize3 = (a: V3): V3 => {
  const d = len3(a) || 1;
  return [a[0] / d, a[1] / d, a[2] / d];
};

export const smooth = (t: number) => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};
export const smoother = (t: number) => {
  const u = clamp(t, 0, 1);
  return u * u * u * (u * (u * 6 - 15) + 10);
};
export const easeBetween = (time: number, start: number, end: number) =>
  smoother((time - start) / Math.max(1e-9, end - start));

// Deterministic hash in [0,1) for seeded effects without allocating state.
export const hash01 = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

export const mat4 = (): Mat4 => new Float32Array([
  1, 0, 0, 0,
  0, 1, 0, 0,
  0, 0, 1, 0,
  0, 0, 0, 1,
]);

export function mat4Multiply(a: Mat4, b: Mat4): Mat4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] =
        a[r] * b[c * 4] +
        a[4 + r] * b[c * 4 + 1] +
        a[8 + r] * b[c * 4 + 2] +
        a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}

export const mat4Translate = (x: number, y: number, z: number): Mat4 =>
  new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);

export const mat4Scale = (x: number, y: number, z: number): Mat4 =>
  new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);

export function mat4RotateX(a: number): Mat4 {
  const c = Math.cos(a), s = Math.sin(a);
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
}
export function mat4RotateY(a: number): Mat4 {
  const c = Math.cos(a), s = Math.sin(a);
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
}
export function mat4RotateZ(a: number): Mat4 {
  const c = Math.cos(a), s = Math.sin(a);
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export type Transform = {
  position?: V3;
  rotation?: V3;
  scale?: V3 | number;
};

export function mat4FromTransform(t: Transform | undefined): Mat4 {
  const p = t?.position ?? [0, 0, 0];
  const r = t?.rotation ?? [0, 0, 0];
  const s = t?.scale ?? 1;
  const sc: V3 = typeof s === "number" ? [s, s, s] : s;
  let m = mat4Translate(p[0], p[1], p[2]);
  // R = Rz * Ry * Rx so Y is yaw, Z is screen-plane spin.
  m = mat4Multiply(m, mat4RotateZ(r[2]));
  m = mat4Multiply(m, mat4RotateY(r[1]));
  m = mat4Multiply(m, mat4RotateX(r[0]));
  return mat4Multiply(m, mat4Scale(sc[0], sc[1], sc[2]));
}

export function transformPoint(m: Mat4, p: V3): V3 {
  const x = p[0], y = p[1], z = p[2];
  const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
  return [
    (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
    (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
    (m[2] * x + m[6] * y + m[10] * z + m[14]) / w,
  ];
}

export function normalMatrix3(m: Mat4): Float32Array {
  // Inverse transpose of the upper-left 3x3.
  const a00 = m[0], a01 = m[1], a02 = m[2];
  const a10 = m[4], a11 = m[5], a12 = m[6];
  const a20 = m[8], a21 = m[9], a22 = m[10];
  const b01 = a22 * a11 - a12 * a21;
  const b11 = -a22 * a10 + a12 * a20;
  const b21 = a21 * a10 - a11 * a20;
  let det = a00 * b01 + a01 * b11 + a02 * b21;
  if (Math.abs(det) < 1e-12) det = 1e-12;
  const inv = 1 / det;
  // Cofactor matrix transpose = inverse; we need transpose of inverse.
  return new Float32Array([
    b01 * inv, b11 * inv, b21 * inv,
    (-a22 * a01 + a02 * a21) * inv, (a22 * a00 - a02 * a20) * inv, (-a21 * a00 + a01 * a20) * inv,
    (a12 * a01 - a02 * a11) * inv, (-a12 * a00 + a02 * a10) * inv, (a11 * a00 - a01 * a10) * inv,
  ]);
}

export type Camera = {
  eye: V3;
  target: V3;
  up?: V3;
  fov: number; // vertical field of view, radians
  near?: number;
  far?: number;
};

export function lookAt(eye: V3, target: V3, up: V3 = [0, 1, 0]): Mat4 {
  const f = normalize3(sub3(target, eye));
  let s = cross3(f, up);
  if (len3(s) < 1e-6) s = cross3(f, [0, 0, 1]);
  s = normalize3(s);
  const u = cross3(s, f);
  return new Float32Array([
    s[0], u[0], -f[0], 0,
    s[1], u[1], -f[1], 0,
    s[2], u[2], -f[2], 0,
    -dot3(s, eye), -dot3(u, eye), dot3(f, eye), 1,
  ]);
}

export function perspective(fov: number, aspect: number, near = 0.1, far = 100): Mat4 {
  const f = 1 / Math.tan(fov / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

export function ortho(left: number, right: number, bottom: number, top: number, near: number, far: number): Mat4 {
  const lr = 1 / (left - right);
  const bt = 1 / (bottom - top);
  const nf = 1 / (near - far);
  return new Float32Array([
    -2 * lr, 0, 0, 0,
    0, -2 * bt, 0, 0,
    0, 0, 2 * nf, 0,
    (left + right) * lr, (top + bottom) * bt, (far + near) * nf, 1,
  ]);
}

export function cameraMatrices(cam: Camera, aspect: number) {
  const view = lookAt(cam.eye, cam.target, cam.up ?? [0, 1, 0]);
  const proj = perspective(cam.fov, aspect, cam.near ?? 0.08, cam.far ?? 90);
  return {view, proj, viewProj: mat4Multiply(proj, view)};
}

export function projectPoint(cam: Camera, point: V3, width: number, height: number) {
  const {viewProj} = cameraMatrices(cam, width / height);
  const p = transformPoint(viewProj, point);
  const x = (p[0] * 0.5 + 0.5) * width;
  const y = (1 - (p[1] * 0.5 + 0.5)) * height;
  return {x, y, depth: p[2], visible: p[2] > -1 && p[2] < 1 && x >= 0 && x <= width && y >= 0 && y <= height};
}

export type CameraKey = {frame: number} & Camera;

export function cameraTrack(time: number, keys: readonly CameraKey[]): Camera {
  if (!keys.length) throw new Error("cameraTrack requires at least one key");
  if (keys.length === 1) return {...keys[0]};
  const first = keys[0], last = keys[keys.length - 1];
  if (time <= first.frame) return {...first};
  if (time >= last.frame) return {...last};
  let i = 0;
  while (i < keys.length - 2 && time > keys[i + 1].frame) i++;
  const k0 = keys[Math.max(0, i - 1)];
  const k1 = keys[i];
  const k2 = keys[i + 1];
  const k3 = keys[Math.min(keys.length - 1, i + 2)];
  const span = Math.max(1e-6, k2.frame - k1.frame);
  const u = (time - k1.frame) / span;
  const cr = (a: number, b: number, c: number, d: number) => {
    const u2 = u * u, u3 = u2 * u;
    return 0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
  };
  const mixVec = (a: V3, b: V3, c: V3, d: V3): V3 => [
    cr(a[0], b[0], c[0], d[0]),
    cr(a[1], b[1], c[1], d[1]),
    cr(a[2], b[2], c[2], d[2]),
  ];
  const up0 = k0.up ?? [0, 1, 0], up1 = k1.up ?? [0, 1, 0];
  const up2 = k2.up ?? [0, 1, 0], up3 = k3.up ?? [0, 1, 0];
  return {
    eye: mixVec(k0.eye, k1.eye, k2.eye, k3.eye),
    target: mixVec(k0.target, k1.target, k2.target, k3.target),
    up: mixVec(up0, up1, up2, up3),
    fov: cr(k0.fov, k1.fov, k2.fov, k3.fov),
    near: k1.near,
    far: k1.far,
  };
}
