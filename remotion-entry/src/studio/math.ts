export const clamp = (value: number, min = 0, max = 1): number =>
  Math.min(max, Math.max(min, value));

export const lerp = (start: number, end: number, progress: number): number =>
  start + (end - start) * progress;

export const easeInOutCubic = (progress: number): number => {
  const t = clamp(progress);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

export const easeOutCubic = (progress: number): number => {
  const t = clamp(progress);
  return 1 - Math.pow(1 - t, 3);
};

export const easeInQuad = (progress: number): number => {
  const t = clamp(progress);
  return t * t;
};

export const smoothPulse = (progress: number): number => {
  const t = clamp(progress);
  return Math.sin(Math.PI * t);
};

export const seededValue = (seed: number, index: number): number => {
  const value = Math.sin(seed * 12.9898 + index * 78.233) * 43758.5453;
  return value - Math.floor(value);
};

export const hashString = (value: string): number => {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

export const stageProgress = (frame: number, durationInFrames: number): number =>
  durationInFrames <= 1 ? 0 : clamp(frame / (durationInFrames - 1));

export const formatSeconds = (frame: number, fps: number): string =>
  Math.max(0, frame / Math.max(1, fps)).toFixed(1);
