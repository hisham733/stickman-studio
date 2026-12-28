'use strict';

const CANDIDATES = Object.freeze([
  {
    id: 'studio-static-backdrop',
    label: 'Studio static backdrops',
    phase: 'phase1',
    changedFiles: ['remotion-entry/src/optimization/candidates/studioStaticBackdrop.tsx'],
    integrationFiles: ['remotion-entry/src/optimization/candidates/studioStaticBackdrop.tsx'],
    candidateExport: 'StudioStaticBackdropCandidate',
    expectedVisualEquivalence: true,
    wiringStatus: 'isolated-not-wired',
    notes: 'Candidate component lives in optimization/candidates; approved Studio source is untouched.',
  },
  {
    id: 'studio-seeded-stars',
    label: 'Studio seeded stars',
    phase: 'phase1',
    changedFiles: ['remotion-entry/src/optimization/candidates/studioStaticBackdrop.tsx'],
    integrationFiles: ['remotion-entry/src/optimization/candidates/studioStaticBackdrop.tsx'],
    candidateExport: 'StudioStarsCandidate',
    expectedVisualEquivalence: true,
    wiringStatus: 'isolated-not-wired',
    notes: 'Seeded star geometry is cached; candidate component is isolated from Studio source.',
  },
  {
    id: 'studio-action-streaks',
    label: 'Studio action streaks',
    phase: 'phase1',
    changedFiles: ['remotion-entry/src/optimization/candidates/studioSeededParticles.tsx'],
    integrationFiles: ['remotion-entry/src/optimization/candidates/studioSeededParticles.tsx'],
    candidateExport: 'ActionStreaksCandidate',
    expectedVisualEquivalence: true,
    wiringStatus: 'isolated-not-wired',
    notes: 'Static streak geometry is cached; animated progress remains outside the cache.',
  },
  {
    id: 'subq-tree-geometry',
    label: 'SubQ tree geometry',
    phase: 'phase1',
    changedFiles: ['remotion-entry/src/optimization/candidates/subqGeometry.tsx'],
    integrationFiles: ['remotion-entry/src/optimization/candidates/subqGeometry.tsx'],
    candidateExport: 'SubqTreeLayerCandidate',
    expectedVisualEquivalence: true,
    wiringStatus: 'isolated-not-wired',
    notes: 'Tree points and path strings are cached; per-layer offset and opacity stay dynamic.',
  },
  {
    id: 'subq-star-geometry',
    label: 'SubQ star geometry',
    phase: 'phase1',
    changedFiles: ['remotion-entry/src/optimization/candidates/subqGeometry.tsx'],
    integrationFiles: ['remotion-entry/src/optimization/candidates/subqGeometry.tsx'],
    candidateExport: 'SubqStarsCandidate',
    expectedVisualEquivalence: true,
    wiringStatus: 'isolated-not-wired',
    notes: 'Static star coordinates are cached; frame twinkle opacity is computed at render time.',
  },
]);

function knownCandidates() {
  return CANDIDATES.map((candidate) => ({ ...candidate }));
}

function getCandidate(candidateId) {
  const found = CANDIDATES.find((candidate) => candidate.id === candidateId);
  if (!found) {
    const error = new Error(
      `unknown candidate: ${candidateId}; available: ${CANDIDATES.map((item) => item.id).join(', ')}`,
    );
    error.code = 'unknown_candidate';
    throw error;
  }
  return { ...found };
}

module.exports = { CANDIDATES, knownCandidates, getCandidate };
