/**
 * Thin-lens model shared by every ray and focusing shot.
 *
 * Units are diagram pixels in the science cutaway. The lens sits at x = 0,
 * the optical axis is y = 0 (mathematical +y up), object and image distances
 * are positive magnitudes. A real, magnified, inverted image requires
 * f < u < 2f and v = u f / (u - f).
 */
export const LENS_F = 120;
export const WALL_V = 480; // 4f, fixed wall distance from lens
export const FOCUS_U = 160; // 4f/3 => v = 4f = 480, m = 3
export const OBJECT_HALF_HEIGHT = 38;
export const IMAGE_HALF_HEIGHT_FOCUS = 114;
export const MAGNIFICATION_FOCUS = 3;

export const thinLensImageDistance = (u: number, f = LENS_F): number =>
  (u * f) / (u - f);

export const thinLensMagnification = (u: number, f = LENS_F): number =>
  thinLensImageDistance(u, f) / u;

export const thinLensResidual = (u: number, v: number, f = LENS_F): number =>
  1 / f - (1 / u + 1 / v);

/**
 * Height on the fixed wall (math +y up) of a ray launched from object height h.
 * kind "parallel": refracts through the far focal point (f, 0).
 * kind "center": passes undeviated through the optical centre (0, 0).
 * Both agree at y = -h * v / u exactly when 1/f = 1/u + 1/v.
 */
export const wallRayHeight = (
  u: number,
  h: number,
  kind: "parallel" | "center",
  v = WALL_V,
  f = LENS_F,
): number => {
  if (kind === "parallel") {
    // y(x) = h * (1 - x/f)
    return h * (1 - v / f);
  }
  // y(x) = -h * x/u
  return (-h * v) / u;
};

export const raySlopeAfterLens = (h: number, kind: "parallel" | "center", f = LENS_F) =>
  kind === "parallel" ? -h / f : 0;

export const imageHeightAtWall = (
  u: number,
  h: number,
  kind: "parallel" | "center" = "center",
  v = WALL_V,
): number => wallRayHeight(u, h, kind, v);

/** Blur spread on the fixed wall at height h (half of top/bottom ray mismatch). */
export const wallBlurRadius = (u: number, h: number, v = WALL_V): number =>
  Math.abs(wallRayHeight(u, h, "parallel", v) - wallRayHeight(u, h, "center", v)) / 2;

/** Approximate SVG blur strength (stdDeviation) normalized from blur radius. */
export const blurStdDeviation = (u: number, h = OBJECT_HALF_HEIGHT): number =>
  Math.min(11, wallBlurRadius(u, h) / 5.5);

export const FOCUS_SLIDER_MIN = 136;
export const FOCUS_SLIDER_MAX = 190;

/**
 * Focus sweep used in shot 21: starts over-focused (u too large), slides toward
 * the lens, overshoots slightly, then lands on FOCUS_U. u stays in (f, 2f), so
 * every state is a real, magnified, inverted image.
 */
export const focusSweepU = (t: number): number => {
  const x = Math.max(0, Math.min(1, t));
  const start = 188;
  const overshoot = 145;
  if (x < 0.34) {
    const k = x / 0.34;
    return start + (overshoot - start) * (k * k * (3 - 2 * k));
  }
  if (x < 0.62) {
    const k = (x - 0.34) / 0.28;
    return overshoot + (FOCUS_U - overshoot) * (k * k * (3 - 2 * k));
  }
  return FOCUS_U;
};
