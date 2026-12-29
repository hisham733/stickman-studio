import type { ReactNode } from "react";
import { type Point, path } from "./contact";
import { benchY, projector, type Camera } from "./state";

export const ink = "#152338";
export const polygon = (...points: Point[]) => path(points) + "Z";

export function Workbench({ camera, children }: { camera: Camera; children: ReactNode }) {
  const p = projector(camera);
  const ground = (x: number, z: number) => p(x, benchY, z);
  const mat = polygon(ground(-1300, -1100), ground(1300, -1100),
    ground(1300, 1250), ground(-1300, 1250));
  const grid = Array.from({ length: 25 }, (_, i) => {
    const x = (i - 12) * 100, z = (i - 10) * 100;
    return path([ground(x, -1100), ground(x, 1250)]) +
      (z <= 1250 ? path([ground(-1300, z), ground(1300, z)]) : "");
  }).join("");
  const edge = [ground(-4500, -3400), ground(3500, -3400)];
  return (
    <svg width="100%" height="100%" viewBox="0 0 1080 1920" style={{ background: "#AFD2DF" }}>
      <defs>
        <linearGradient id="edu-wood" x2="0" y2="1">
          <stop stopColor="#F6C990"/><stop offset="1" stopColor="#E8A565"/>
        </linearGradient>
        <filter id="edu-soft"><feGaussianBlur stdDeviation="7"/></filter>
        <filter id="edu-cast" x="-25%" y="-50%" width="150%" height="200%">
          <feGaussianBlur stdDeviation="21"/>
        </filter>
      </defs>
      <rect width="1080" height="1920" fill="#AFD2DF"/>
      <path d={polygon(...edge, { x: 3500, y: 2500 }, { x: -3500, y: 2500 })}
        fill="url(#edu-wood)" stroke="#B98257" strokeWidth="2"/>
      <path d={[-3000, -2500, -2000, -1500, 1300, 1450].map(z =>
        path([ground(-2100, z), ground(2100, z)])).join("")} stroke="#B17E53" opacity=".36"/>
      <path d={mat} fill="#247C89" stroke="#185968" strokeWidth="5"/>
      <path d={grid} fill="none" stroke="#ABE3DC" strokeWidth="1.7" opacity=".46"/>
      {children}
    </svg>
  );
}
