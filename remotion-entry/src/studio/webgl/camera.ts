// Camera projection and transformation helpers shared by GPU scenes.

export {
  projectorMatrix,
  orthoPixelMatrix,
  mat4Identity,
  mat4Multiply,
  mat4Translate,
  mat4RotateZ,
  mat4Scale,
  mat4TranslateRotate,
  type Mat4,
} from "./engine";

export type Camera = {
  readonly yaw: number;
  readonly pitch: number;
  readonly targetY: number;
  readonly zoom: number;
  readonly targetX?: number;
};

export const CAMERA_FRONT: Camera = { yaw: 0, pitch: 0.15, targetY: 0, zoom: 1.19 };
export const CAMERA_THREE_QUARTER: Camera = { yaw: 0.59, pitch: 0.32, targetY: 0, zoom: 1.12 };
export const CAMERA_OVERHEAD: Camera = { yaw: 0, pitch: Math.PI / 2, targetY: 0, zoom: 1 };

export function projectPoint(
  camera: Camera,
  x: number,
  y: number,
  z: number,
): { x: number; y: number } {
  const s = Math.sin(camera.yaw);
  const c = Math.cos(camera.yaw);
  const up = Math.sin(camera.pitch);
  const flat = Math.cos(camera.pitch);
  const targetX = camera.targetX ?? 0;
  const dx = x - targetX;
  const depth = dx * s + (z + 90) * c;
  const dy = y - camera.targetY;
  const scale = camera.zoom / (1 - (depth * flat - dy * up) / 3600);
  return {
    x: 540 + (dx * c - (z + 90) * s) * scale,
    y: 878 + (dy * flat + depth * up) * scale,
  };
}

export function screenScaleAt(
  camera: Camera,
  x: number,
  y: number,
  z: number,
): number {
  const a = projectPoint(camera, x, y, z);
  const b = projectPoint(camera, x + 100, y, z);
  return Math.hypot(b.x - a.x, b.y - a.y) / 100;
}
