// Shared dimensions and kinematics constants for the elevator cutaway demo.
// World: X right, Y up, Z toward the camera. 1 unit ~= 1 metre.

export const TOTAL_FRAMES = 450;
export const FPS = 30;
export const TOTAL_SECONDS = TOTAL_FRAMES / FPS;

export const RIG = {
  shaftHalfWidth: 2.2,
  backZ: -1.5,
  wallThickness: 0.28,
  frontZ: 1.56,
  shaftTopY: 12.35,
  machineRoofY: 14.8,
  sheave: {x: 0, y: 13.35, z: 0, radius: 0.9, thickness: 0.32},
  ropeZ: 0.075,
  ropeMinor: 0.045,
  cabin: {
    x: -0.95,
    width: 1.9,
    height: 2.4,
    depth: 1.6,
    startY: 1.35,
    travel: 7,
    attachmentY: 1.3,
  },
  counterweight: {
    x: 0.95,
    width: 0.72,
    height: 2.1,
    depth: 0.44,
    startY: 8.35,
    attachmentY: 1.12,
  },
  door: {
    centreX: -0.95,
    openingWidth: 1.6,
    height: 2.15,
    z: 1.54,
    panelWidth: 0.8,
    slide: 0.62,
  },
  person: {
    lobbyZ: 2.05,
    startX: 1.35,
    endX: 0.57,
    height: 1.65,
  },
} as const;

export const SHOT_DURATIONS = [90, 90, 120, 90, 60] as const;
export const SHOT_STARTS = [0, 90, 180, 300, 390] as const;
