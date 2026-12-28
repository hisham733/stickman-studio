'use strict';

const fs = require('node:fs');
const path = require('node:path');

const COMMON_RENDER_SETTINGS = Object.freeze({
  profile: 'deterministic',
  outputPolicy: 'pixel_locked',
  codec: 'h264',
  crf: 15,
  concurrency: 4,
  scale: 1,
  muted: true,
  imageFormat: 'png',
  hardwareAcceleration: 'disable',
});

const STUDIO_FRAMES = Object.freeze([60, 165, 275, 550, 800, 1000, 1080, 1240, 1460, 1745]);
const STUDIO_QUICK = Object.freeze([60, 275, 800, 1080, 1745]);
const MINI_RANGES = Object.freeze([
  [18, 23],
  [88, 93],
  [132, 137],
  [232, 237],
  [262, 267],
  [285, 290],
]);
const MINI_FRAMES = Object.freeze(expandRanges(MINI_RANGES));
const MINI_QUICK = Object.freeze([20, 90, 134, 234, 264, 288]);
const PROJECTOR_FRAMES = Object.freeze([84, 259, 416, 536, 652, 792, 997, 1235, 1445]);
const PROJECTOR_QUICK = Object.freeze([259, 997, 1235]);
const LAST_SIGNAL_FRAMES = Object.freeze([420, 1215, 2070, 2955, 3780, 4800]);
const LAST_SIGNAL_QUICK = Object.freeze([420, 2070, 4800]);
const SUBQ_TIER1_FRAMES = Object.freeze([
  55, 367, 580, 787,
  887, 1162, 1257, 1542,
  1650, 2000, 2120, 2240, 2487,
  2600, 2800, 2902, 3007, 3210, 3310,
  3412, 3622, 3832, 4147,
  4270, 4700, 4855, 5165, 5320,
]);
const SUBQ_QUICK = Object.freeze([55, 887, 2120, 2800, 3412, 4700]);

function expandRanges(ranges) {
  const frames = [];
  for (const [start, end] of ranges) {
    for (let frame = start; frame <= end; frame += 1) frames.push(frame);
  }
  return frames;
}

function readSubqShots(repoRoot) {
  const filePath = path.join(repoRoot, 'remotion-entry', 'src', 'last-signal-subq', 'timeline-data.ts');
  if (!fs.existsSync(filePath)) return [];
  const source = fs.readFileSync(filePath, 'utf8');
  const match = source.match(/export const TIMELINE: Timeline = (\{[\s\S]*?\n\});/);
  if (!match) return [];
  let timeline;
  try {
    timeline = JSON.parse(match[1]);
  } catch (_) {
    return [];
  }
  if (!timeline || !Array.isArray(timeline.shots)) return [];
  return timeline.shots;
}

function buildSubqTier2(repoRoot) {
  const shots = readSubqShots(repoRoot);
  const frames = new Set();
  for (const shot of shots) {
    frames.add(Math.floor((shot.start + shot.end) / 2));
    frames.add(shot.start + 2);
    frames.add(shot.end - 3);
  }
  return Array.from(frames).sort((a, b) => a - b);
}

function targetDefinitions(repoRoot) {
  return [
    {
      id: 'studio',
      label: 'Studio / Last Light',
      compositionId: 'StudioFilm',
      relatedCompositionIds: ['StudioFilm', 'StudioPreview'],
      production: 'productions/the_last_light',
      entryPoint: 'remotion-entry/src/index.ts',
      rootDir: 'remotion-entry',
      publicDir: null,
      propsPath: 'productions/the_last_light/studio_production.json',
      fps: 30,
      width: 1080,
      height: 1920,
      totalFrames: 1800,
      settings: { ...COMMON_RENDER_SETTINGS },
      compositionRoots: ['remotion-entry/src/studio/StudioPreview.tsx'],
      moduleRoots: ['remotion-entry/src/studio'],
      frameSets: {
        representative: {
          description: 'Ten mid-shot frames spanning templates and backdrops from the Stage 7.4.3 plan.',
          frames: Array.from(STUDIO_FRAMES),
          source: 'docs/STAGE7_4_3_VALIDATION_PLAN.md §2',
        },
        quick: {
          description: 'Five-frame subset for quick still checks.',
          frames: Array.from(STUDIO_QUICK),
          source: 'Stage 7.4.3 representative subset',
        },
      },
      defaultFrameSet: 'representative',
      reasons: ['studio static backdrop', 'studio seeded stars', 'studio action streaks'],
    },
    {
      id: 'subq',
      label: 'Last Signal SubQ',
      compositionId: 'TheLastSignalPart1SubQ',
      relatedCompositionIds: ['TheLastSignalPart1SubQ'],
      production: 'remotion-entry/src/last-signal-subq',
      entryPoint: 'remotion-entry/src/index.ts',
      rootDir: 'remotion-entry',
      publicDir: null,
      propsPath: null,
      fps: 30,
      width: 1080,
      height: 1920,
      totalFrames: 5400,
      settings: { ...COMMON_RENDER_SETTINGS },
      compositionRoots: ['remotion-entry/src/last-signal-subq/TheLastSignalSubQ.tsx'],
      moduleRoots: ['remotion-entry/src/last-signal-subq'],
      frameSets: {
        tier1: {
          description: 'Enumerated shot midpoints across the six SubQ scenes (the plan text says 22; the explicit list enumerates 28).',
          frames: Array.from(SUBQ_TIER1_FRAMES),
          declared_plan_frame_count: 22,
          enumerated_frame_count: SUBQ_TIER1_FRAMES.length,
          source: 'docs/STAGE7_4_3_VALIDATION_PLAN.md §2',
        },
        representative: {
          description: 'Alias of Tier 1 for uniform CLI selection.',
          frames: Array.from(SUBQ_TIER1_FRAMES),
          declared_plan_frame_count: 22,
          enumerated_frame_count: SUBQ_TIER1_FRAMES.length,
          source: 'docs/STAGE7_4_3_VALIDATION_PLAN.md §2',
        },
        quick: {
          description: 'One midpoint per scene.',
          frames: Array.from(SUBQ_QUICK),
          source: 'Stage 7.4.3 representative subset',
        },
        tier2: {
          description: 'All 48 shot midpoints plus start+2 and end-3 frames per shot.',
          frames: buildSubqTier2(repoRoot),
          derived_from: 'remotion-entry/src/last-signal-subq/timeline-data.ts',
          source: 'docs/STAGE7_4_3_VALIDATION_PLAN.md §2',
        },
      },
      defaultFrameSet: 'tier1',
      reasons: ['SubQ tree geometry', 'SubQ star geometry'],
    },
    {
      id: 'mini_periscope',
      label: 'Mini Periscope',
      compositionId: 'HowToSeeOverAWall',
      relatedCompositionIds: ['HowToSeeOverAWall'],
      production: 'productions/mini_periscope',
      entryPoint: 'productions/mini_periscope/index.tsx',
      rootDir: 'productions/mini_periscope',
      publicDir: 'productions/mini_periscope/public',
      propsPath: null,
      fps: 30,
      width: 1080,
      height: 1920,
      totalFrames: 300,
      settings: { ...COMMON_RENDER_SETTINGS },
      compositionRoots: ['productions/mini_periscope/index.tsx'],
      moduleRoots: ['productions/mini_periscope'],
      frameSets: {
        representative: {
          description: 'Existing six 6-frame ranges (36 frames), including Workshop optics and Park.',
          frames: Array.from(MINI_FRAMES),
          ranges: MINI_RANGES.map(([start, end]) => [start, end]),
          source: 'docs/STAGE7_4_3_VALIDATION_PLAN.md §2',
        },
        quick: {
          description: 'One midpoint per existing 6-frame range.',
          frames: Array.from(MINI_QUICK),
          source: 'docs/STAGE7_4_3_VALIDATION_PLAN.md §2',
        },
      },
      defaultFrameSet: 'representative',
      reasons: ['existing Mini Periscope harness'],
    },
    {
      id: 'projector',
      label: 'Bottle Lens Projector',
      compositionId: 'BottleLensProjector',
      relatedCompositionIds: ['BottleLensProjector'],
      production: 'remotion-entry/src/projector',
      entryPoint: 'remotion-entry/src/index.ts',
      rootDir: 'remotion-entry',
      publicDir: null,
      propsPath: null,
      fps: 30,
      width: 1080,
      height: 1920,
      totalFrames: 1545,
      settings: { ...COMMON_RENDER_SETTINGS },
      compositionRoots: ['remotion-entry/src/projector/ProjectorTutorial.tsx'],
      moduleRoots: ['remotion-entry/src/projector'],
      frameSets: {
        representative: {
          description: 'One midpoint per scene, including heavy softShadow/smallShadow scenes s2/s7/s8.',
          frames: Array.from(PROJECTOR_FRAMES),
          heavy_scene_frames: [259, 997, 1235],
          source: 'docs/STAGE7_4_3_VALIDATION_PLAN.md §2',
        },
        quick: {
          description: 'Heavy shadow scenes s2/s7/s8.',
          frames: Array.from(PROJECTOR_QUICK),
          source: 'Stage 7.4.3 representative subset',
        },
      },
      defaultFrameSet: 'representative',
      reasons: ['projector defs hoist'],
    },
    {
      id: 'last_signal',
      label: 'Last Signal Original',
      compositionId: 'TheLastSignalPart1',
      relatedCompositionIds: ['TheLastSignalPart1'],
      production: 'remotion-entry/src/last-signal',
      entryPoint: 'remotion-entry/src/index.ts',
      rootDir: 'remotion-entry',
      publicDir: null,
      propsPath: null,
      fps: 30,
      width: 1080,
      height: 1920,
      totalFrames: 5400,
      settings: { ...COMMON_RENDER_SETTINGS },
      compositionRoots: ['remotion-entry/src/last-signal/TheLastSignal.tsx'],
      moduleRoots: ['remotion-entry/src/last-signal'],
      frameSets: {
        representative: {
          description: 'One midpoint per scene, covering ls-glow and ls-grain.',
          frames: Array.from(LAST_SIGNAL_FRAMES),
          source: 'docs/STAGE7_4_3_VALIDATION_PLAN.md §2',
        },
        quick: {
          description: 'Three-scene subset.',
          frames: Array.from(LAST_SIGNAL_QUICK),
          source: 'Stage 7.4.3 representative subset',
        },
      },
      defaultFrameSet: 'representative',
      reasons: ['ls-glow and full-frame ls-grain'],
    },
  ];
}

function getTargetDefinition(repoRoot, targetId) {
  const found = targetDefinitions(repoRoot).find((target) => target.id === targetId);
  if (!found) {
    const error = new Error(`unknown target: ${targetId}`);
    error.code = 'unknown_target';
    throw error;
  }
  return found;
}

function resolveFrameSelection(target, options = {}) {
  if (Array.isArray(options.frames) && options.frames.length > 0) {
    return validateFrames(target, options.frames, 'custom');
  }
  if (typeof options.ranges === 'string' && options.ranges.trim()) {
    const ranges = options.ranges.split(',').map((part) => {
      const match = /^(\d+)(?:-(\d+))?$/.exec(part.trim());
      if (!match) {
        const error = new Error(`invalid frame range: ${part}`);
        error.code = 'invalid_frame_selection';
        throw error;
      }
      const start = Number(match[1]);
      const end = match[2] === undefined ? start : Number(match[2]);
      if (end < start) {
        const error = new Error(`invalid frame range: ${part}`);
        error.code = 'invalid_frame_selection';
        throw error;
      }
      return [start, end];
    });
    return validateFrames(target, expandRanges(ranges), 'custom-ranges');
  }
  const name = options.frameSet || target.defaultFrameSet || 'representative';
  const set = target.frameSets[name];
  if (!set) {
    const error = new Error(
      `unknown frame set "${name}" for target ${target.id}; available: ${Object.keys(target.frameSets).join(', ')}`,
    );
    error.code = 'unknown_frame_set';
    throw error;
  }
  return {
    name,
    description: set.description,
    source: set.source || null,
    ranges: set.ranges || null,
    frames: validateFrames(target, set.frames, name).frames,
    metadata: {
      declared_plan_frame_count: set.declared_plan_frame_count,
      enumerated_frame_count: set.enumerated_frame_count,
      heavy_scene_frames: set.heavy_scene_frames,
      derived_from: set.derived_from,
    },
  };
}

function validateFrames(target, frames, name) {
  const normalized = [];
  for (const raw of frames) {
    const frame = Number(raw);
    if (!Number.isInteger(frame)) {
      const error = new Error(`frame must be an integer: ${raw}`);
      error.code = 'invalid_frame_selection';
      throw error;
    }
    if (frame < 0 || frame >= target.totalFrames) {
      const error = new Error(
        `frame ${frame} is outside target ${target.id} range 0-${target.totalFrames - 1}`,
      );
      error.code = 'invalid_frame_selection';
      throw error;
    }
    normalized.push(frame);
  }
  const unique = Array.from(new Set(normalized)).sort((a, b) => a - b);
  if (unique.length === 0) {
    const error = new Error('frame selection is empty');
    error.code = 'invalid_frame_selection';
    throw error;
  }
  return { name, frames: unique };
}

function loadTargetProps(repoRoot, target) {
  if (!target.propsPath) return {};
  const propsFile = path.join(repoRoot, target.propsPath);
  if (!fs.existsSync(propsFile)) {
    const error = new Error(`target props file not found: ${target.propsPath}`);
    error.code = 'props_missing';
    throw error;
  }
  return { production: JSON.parse(fs.readFileSync(propsFile, 'utf8')) };
}

module.exports = {
  COMMON_RENDER_SETTINGS,
  STUDIO_FRAMES,
  STUDIO_QUICK,
  MINI_RANGES,
  MINI_FRAMES,
  MINI_QUICK,
  PROJECTOR_FRAMES,
  PROJECTOR_QUICK,
  LAST_SIGNAL_FRAMES,
  LAST_SIGNAL_QUICK,
  SUBQ_TIER1_FRAMES,
  SUBQ_QUICK,
  expandRanges,
  readSubqShots,
  buildSubqTier2,
  targetDefinitions,
  getTargetDefinition,
  resolveFrameSelection,
  validateFrames,
  loadTargetProps,
};
