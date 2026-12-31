// Explicit renderer selection shared by Studio production, preview and film.
// Absence of an explicit renderer keeps the historical SVG behavior so existing
// productions retain their original renderer and output settings.

export type RendererMode = "svg" | "webgl2" | "hybrid";
export const RENDERER_MODES: readonly RendererMode[] = ["svg", "webgl2", "hybrid"];

export type RendererResolution = {
  readonly mode: RendererMode;
  readonly source: "shot" | "production" | "params" | "default_svg";
  readonly explicit: boolean;
};

export function normalizeRendererMode(value: unknown): RendererMode | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase().replace(/[_\s]+/g, "-");
  if (normalized === "svg") return "svg";
  if (normalized === "webgl2" || normalized === "webgl-2" || normalized === "webgl") return "webgl2";
  if (normalized === "hybrid") return "hybrid";
  return null;
}

export function parseRendererValue(value: unknown): RendererMode | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return normalizeRendererMode((value as { mode?: unknown }).mode);
  }
  return normalizeRendererMode(value);
}

export function resolveRendererMode(input: {
  production?: { renderer?: unknown };
  shot?: { renderer?: unknown; params?: Record<string, unknown> };
}): RendererResolution {
  const shotMode = parseRendererValue(input.shot?.renderer);
  if (shotMode) return { mode: shotMode, source: "shot", explicit: true };
  const paramMode = parseRendererValue(input.shot?.params?.renderer);
  if (paramMode) return { mode: paramMode, source: "params", explicit: true };
  const productionMode = parseRendererValue(input.production?.renderer);
  if (productionMode) return { mode: productionMode, source: "production", explicit: true };
  return { mode: "svg", source: "default_svg", explicit: false };
}

// Advisory defaults for new productions. Existing productions are never
// rewritten automatically; builders call this only when creating new input.
export function recommendRenderer(input: {
  subject?: string;
  mechanical?: boolean;
  repeatedGeometry?: boolean;
  captions?: boolean;
  diagrams?: boolean;
  stickman?: boolean;
  lightweight?: boolean;
}): RendererMode {
  if (input.stickman || input.lightweight) return "svg";
  const complex = input.mechanical || input.repeatedGeometry;
  if (complex && (input.captions || input.diagrams)) return "hybrid";
  if (complex) return "webgl2";
  if (
    input.subject === "mechanical-watch" || input.subject === "four-stroke-engine"
    || input.subject === "turbofan-engine" || input.subject === "gears"
    || input.subject === "elevator"
  ) return "hybrid";
  return "svg";
}
