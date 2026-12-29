export type Point = Readonly<{ x: number; y: number }>;

// A closed capsule sampled once in the material's own coordinate system.
export function slotContour(radius: number, halfStraight: number): Point[] {
  const points: Point[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 48; i++) {
      const angle = (Math.PI * i) / 48;
      points.push({
        x: side * radius * Math.cos(angle),
        y: side * (halfStraight + radius * Math.sin(angle)),
      });
    }
  }
  return [...points, points[0]];
}

// Cut by distance, including a partial segment. The tool's local origin is its tip.
export function contactPath(points: readonly Point[]) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = lengths[lengths.length - 1];
  if (!(total > 0)) throw new Error("Contact requires a nonempty path");
  return (progress: number): Point[] => {
    if (progress >= 1) return [...points];
    if (progress <= 0) return [points[0]];
    const distance = total * progress;
    const i = lengths.findIndex((length) => length >= distance);
    const t = (distance - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
    const a = points[i - 1], b = points[i];
    return [...points.slice(0, i), { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }];
  };
}

export const path = (points: readonly Point[]) =>
  "M" + points.map(({ x, y }) => `${x},${y}`).join("L");
