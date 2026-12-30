import { contactPath, slotContour, type Point } from "./contact";

export type Camera = Readonly<{ yaw: number; pitch: number; targetY: number; zoom: number; targetX?: number }>;
export const front: Camera = { yaw: 0, pitch: 0.15, targetY: 0, zoom: 1.19 };
export const threeQuarter: Camera = { yaw: 0.59, pitch: 0.32, targetY: 0, zoom: 1.12 };
export const overhead: Camera = { yaw: 0, pitch: Math.PI / 2, targetY: 0, zoom: 1 };

// Positive y points down, positive z toward the front. One pinhole projection
// covers the work surface, glass, water, guides, cardboard and blade contact.
export function projector({ yaw, pitch, targetY, zoom, targetX = 0 }: Camera) {
  const s = Math.sin(yaw), c = Math.cos(yaw), up = Math.sin(pitch), flat = Math.cos(pitch);
  return (x: number, y: number, z: number): Point => {
    const dx = x - targetX;
    const depth = dx * s + (z + 90) * c;
    const dy = y - targetY;
    const scale = zoom / (1 - (depth * flat - dy * up) / 3600);
    return { x: 540 + (dx * c - (z + 90) * s) * scale, y: 878 + (dy * flat + depth * up) * scale };
  };
}

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const slot = slotContour(119, 225);
const trace = contactPath(slot);
export const card = { halfWidth: 298, halfHeight: 396, back: 18, face: 36 };
export const cavity = { left: -330, right: 330, top: -396, bottom: 398, back: -216, front: -12 };
export const mark = -203;
export const floatCenter = { x: -36, z: -33 };
export const benchY = 432;

// Completed operations are functions of the phase, never of the last frame visited.
export function gaugeState(phase: string, frame: number, duration: number) {
  const index = ["cut", "insert", "turn", "fill"].indexOf(phase);
  if (index < 0) throw new Error(`Unknown gauge phase: ${phase}`);
  const t = clamp(frame / Math.max(1, duration - 1));
  const cut = index === 0 ? (frame + 1) / duration : 1;
  const release = index === 0 ? 0 : index === 1 ? clamp((frame + 1) / 13) : 1;
  const insertion = index < 1 ? 0 : index === 1 ? smooth(clamp((t - 0.30) / 0.70)) : 1;
  const turn = index < 2 ? 0 : index === 2 ? smooth(t) : 1;
  const cardY = -810 * (1 - insertion);
  const camera = {
    yaw: threeQuarter.yaw * turn,
    pitch: mix(front.pitch, threeQuarter.pitch, turn),
    targetY: cardY + 56 * (1 - insertion),
    zoom: mix(front.zoom, threeQuarter.zoom, turn),
  };
  const project = projector(camera);
  const onCard = ({ x, y }: Point) => project(x, y + cardY, card.face);
  const seam = trace(cut).map(onCard);
  const end = seam[seam.length - 1];
  const lift = smooth(clamp(release * 1.8));
  const tip = { x: end.x + 850 * lift, y: end.y - 360 * lift };
  // Clear the thickness before moving the plug across the board's face.
  const drop = clamp((release - 2 / 13) * 13 / 11);
  const outward = (card.face - card.back + 3) * clamp(release * 6.5) + 69 * drop;
  const plugX = -680 * drop * (0.4 + 0.6 * drop);
  const plug = slot.map(({ x, y }) =>
    project(x + plugX, y - 810 + 730 * drop ** 2, card.face + outward));

  // Uniform cross-section: volume is proportional to depth. A shallow initial
  // layer keeps the float buoyant. The jet reaches it before the level rises.
  const filling = index === 3;
  const fill = filling ? clamp((t - 0.08) / 0.77) : 0;
  const surfaceY = mix(297, mark, fill);
  const stream = filling && t < 0.85;
  const jetY = mix(-580, surfaceY, clamp((frame + 1) / (duration * 0.08)));
  const spout = filling ? 1 : index === 2 ? smooth(clamp((t - 0.70) / 0.30)) : 0;
  return {
    camera, cardY, cut, seam, tip, bladeVisible: lift < 1, plug, release, insertion,
    opening: slot.map(onCard), detached: cut === 1 && release > 0,
    fill, surfaceY, floatY: surfaceY - 9, stream, jetY, spout,
    captionY: phase === "cut" ? 1390 : phase === "insert" ? 238 : 1540,
  };
}

export type GaugeState = ReturnType<typeof gaugeState>;
