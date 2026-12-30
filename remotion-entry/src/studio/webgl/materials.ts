// Metallic materials and reusable gradient textures for GPU-native scenes.

import {
  type GradientSpec,
  type GradientStop,
  type RGBA,
  parseColor,
} from "./engine";

export type Palette = {
  readonly name: string;
  readonly gradient: string;
  readonly main: RGBA;
  readonly light: RGBA;
  readonly edge: RGBA;
  readonly dark: RGBA;
  readonly side: RGBA;
  readonly sideDark: RGBA;
  readonly pocket: RGBA;
  readonly hub: RGBA;
  readonly ring: RGBA;
};

export const makePalette = (
  name: string,
  gradient: string,
  c: Record<string, string>,
): Palette => ({
  name,
  gradient,
  main: parseColor(c.main),
  light: parseColor(c.light),
  edge: parseColor(c.edge),
  dark: parseColor(c.dark),
  side: parseColor(c.side),
  sideDark: parseColor(c.sideDark),
  pocket: parseColor(c.pocket),
  hub: parseColor(c.hub),
  ring: parseColor(c.ring),
});

export const GOLD_PALETTE = makePalette("GOLD", "goldFace", {
  main: "#E9B341", light: "#FFF0B0", edge: "#C7891E", dark: "#6E4708",
  side: "#B47A18", sideDark: "#75500C", pocket: "#7A5311", hub: "#FFD46E", ring: "#FFE9A8",
});

export const STEEL_PALETTE = makePalette("STEEL", "steelFace", {
  main: "#BFD1E3", light: "#FFFFFF", edge: "#8AA2BC", dark: "#3B526B",
  side: "#7D95AE", sideDark: "#48607A", pocket: "#4A6179", hub: "#E9F4FF", ring: "#FFFFFF",
});

export const BLUE_PALETTE = makePalette("BLUE", "blueFace", {
  main: "#3F8ED8", light: "#A7DBFF", edge: "#1F5F9E", dark: "#0D3459",
  side: "#235E96", sideDark: "#123E66", pocket: "#143E65", hub: "#74C3FF", ring: "#C8ECFF",
});

const stop = (offset: number, color: string, alpha = 1): GradientStop => ({
  offset,
  color: parseColor(color, alpha),
});

export const GOLD_FACE_GRADIENT: GradientSpec = {
  kind: "linear",
  stops: [stop(0, "#FFF4C4"), stop(0.28, "#F2C95E"), stop(0.56, "#D99A2D"), stop(0.8, "#A86E18"), stop(1, "#6E4708")],
};
export const STEEL_FACE_GRADIENT: GradientSpec = {
  kind: "linear",
  stops: [stop(0, "#FFFFFF"), stop(0.34, "#DCE9F6"), stop(0.66, "#A9C0D8"), stop(1, "#6E89A5")],
};
export const BLUE_FACE_GRADIENT: GradientSpec = {
  kind: "linear",
  stops: [stop(0, "#A7DBFF"), stop(0.36, "#5AA6EA"), stop(0.7, "#2A6FB4"), stop(1, "#0D3459")],
};

export const METALLIC_GRADIENTS: Record<string, GradientSpec> = {
  goldFace: GOLD_FACE_GRADIENT,
  steelFace: STEEL_FACE_GRADIENT,
  blueFace: BLUE_FACE_GRADIENT,
};

export const EDUCATIONAL_BACKGROUND_GRADIENT: GradientSpec = {
  kind: "linear",
  x2: 0,
  y2: 1,
  stops: [stop(0, "#0B2340"), stop(0.5, "#061524"), stop(1, "#040C16")],
};
