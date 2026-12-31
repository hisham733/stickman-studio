import type {RGB, V3} from "./math";

export type MaterialDef = {
  color: RGB;
  roughness?: number;
  emission?: RGB;
  bands?: number;
  rim?: number;
  specular?: number;
  unlit?: boolean;
  doubleSided?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  contactReceiver?: boolean;
  noOutline?: boolean;
};

export type DirectionalLight = {
  direction: V3; // direction the light travels
  color: RGB;
  intensity: number;
};

export type ShadowConfig = {
  enabled: boolean;
  center: V3;
  size: number;
  distance: number;
  resolution: number;
  bias?: number;
};

export type LightDef = {
  directional: DirectionalLight;
  ambient: {color: RGB; intensity: number};
  rim: {color: RGB; intensity: number; power: number};
  shadow: ShadowConfig;
};

export const defaultLights: LightDef = {
  directional: {direction: [0.45, -0.9, -0.55], color: [1.0, 0.95, 0.86], intensity: 0.92},
  ambient: {color: [0.46, 0.58, 0.72], intensity: 0.5},
  rim: {color: [0.45, 0.85, 1.0], intensity: 0.55, power: 2.4},
  shadow: {
    enabled: true,
    center: [0, 3, 0],
    size: 6.5,
    distance: 24,
    resolution: 1024,
    bias: 0.0022,
  },
};

export type BloomConfig = {
  threshold: number;
  strength: number;
};

export type OutlineConfig = {
  color: RGB;
  thickness: number;
  strength: number;
  normalThreshold: number;
  depthThreshold: number;
};

export const defaultOutline: OutlineConfig = {
  color: [0.055, 0.075, 0.12],
  thickness: 1.35,
  strength: 0.96,
  normalThreshold: 0.34,
  depthThreshold: 0.02,
};

export const defaultBloom: BloomConfig = {threshold: 0.72, strength: 0.55};
