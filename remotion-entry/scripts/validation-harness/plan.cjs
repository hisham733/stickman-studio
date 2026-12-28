'use strict';

const { SCHEMA_VERSION, EVIDENCE_CLASS, DEFAULT_PERFORMANCE_WARM_RUNS, DEFAULT_PERFORMANCE_COLD_RUNS } = require('./constants.cjs');
const { knownCandidates, getCandidate } = require('./candidates.cjs');
const { targetDefinitions, getTargetDefinition, resolveFrameSelection } = require('./targets.cjs');
const { identifyAffectedTargets } = require('./dependencies.cjs');
const { normalizeMetrics } = require('./pixel.cjs');
const { REAL_THERMAL_POLICY } = require('./thermal.cjs');

function selectCandidates(candidateIds) {
  if (!candidateIds || candidateIds.length === 0) return knownCandidates();
  return candidateIds.map((id) => getCandidate(id));
}

function buildCandidatePlan(repoRoot, candidate, targets, options = {}) {
  const affectedInfo = identifyAffectedTargets(repoRoot, candidate, targets, options);
  const requestedTargets = options.targetIds && options.targetIds.length > 0 ? new Set(options.targetIds) : null;
  const affectedById = new Map(affectedInfo.affected.map((item) => [item.target_id, item]));
  const scheduledTargets = [];
  const excludedTargets = [];

  for (const target of targets) {
    const affected = affectedById.get(target.id);
    if (!affected) {
      excludedTargets.push({
        target_id: target.id,
        composition_id: target.compositionId,
        reason: 'unaffected_composition_excluded',
        matched_files: [],
      });
      continue;
    }
    if (requestedTargets && !requestedTargets.has(target.id)) {
      excludedTargets.push({
        target_id: target.id,
        composition_id: target.compositionId,
        reason: 'filtered_by_target_selection',
        matched_files: affected.matched_files,
      });
      continue;
    }
    const frameSelection = resolveFrameSelection(target, {
      frameSet: options.frameSet,
      frames: options.frames,
      ranges: options.ranges,
    });
    const frameCount = frameSelection.frames.length;
    const requireZeroDiff = candidate.expectedVisualEquivalence !== false;
    const metrics = normalizeMetrics(options.metrics);
    const performanceEnabled = options.performance !== false;
    const warmRuns = Number.isInteger(options.performanceWarmRuns)
      ? options.performanceWarmRuns
      : DEFAULT_PERFORMANCE_WARM_RUNS;
    const coldRuns = Number.isInteger(options.performanceColdRuns)
      ? options.performanceColdRuns
      : DEFAULT_PERFORMANCE_COLD_RUNS;
    const pixelFrameRenders = frameCount * 3;
    const performanceFramesPerSide = performanceEnabled ? frameCount * (warmRuns + coldRuns) : 0;
    const performanceFrameRenders = performanceEnabled ? performanceFramesPerSide * 2 : 0;
    const scheduled = {
      target_id: target.id,
      target_label: target.label,
      composition_id: target.compositionId,
      related_composition_ids: target.relatedCompositionIds || [target.compositionId],
      production: target.production,
      entry_point: target.entryPoint,
      root_dir: target.rootDir,
      public_dir: target.publicDir,
      props_path: target.propsPath,
      fps: target.fps,
      width: target.width,
      height: target.height,
      total_frames: target.totalFrames,
      frame_set: {
        name: frameSelection.name,
        description: frameSelection.description,
        source: frameSelection.source,
        frame_count: frameCount,
        frames: frameSelection.frames,
        ranges: frameSelection.ranges,
        metadata: frameSelection.metadata || {},
      },
      render_settings: {
        ...target.settings,
        profile: 'deterministic',
        outputPolicy: 'pixel_locked',
        hardwareAcceleration: 'disable',
      },
      pixel_validation: {
        compare_lossless_raw_rgba: true,
        raw_format: 'rgba',
        baseline_repeatability_runs: 2,
        candidate_runs: 1,
        require_zero_differing_pixels: requireZeroDiff,
        per_frame_sha256: true,
        differing_pixels_and_max_difference: true,
        optional_metrics: metrics,
        frame_renders: pixelFrameRenders,
      },
      performance_validation: {
        enabled: performanceEnabled,
        warm_runs: warmRuns,
        cold_runs: coldRuns,
        frames_per_run: frameCount,
        frame_renders_per_side: performanceFramesPerSide,
        total_frame_renders: performanceFrameRenders,
        stages: ['startup_ms', 'bundle_ms', 'frame_processing_ms', 'capture_ms', 'encode_ms', 'total_ms'],
        record_cpu_frequency: true,
        record_thermal_conditions: true,
        record_graphics_backend: true,
        record_concurrency: true,
        record_cache_hits_misses: true,
        reject_incompatible_conditions: true,
      },
      estimated_real_frame_renders: pixelFrameRenders + performanceFrameRenders,
      affected_reason: affected.reason,
      matched_files: affected.matched_files,
      wiring_required: Boolean(
        candidate.wiringStatus && candidate.wiringStatus !== 'wired' && !candidate.overlay && !candidate.overlayFiles,
      ),
    };
    scheduledTargets.push(scheduled);
  }

  return {
    candidate_id: candidate.id,
    label: candidate.label,
    phase: candidate.phase || null,
    changed_files: candidate.changedFiles || [],
    integration_files: candidate.integrationFiles || [],
    candidate_export: candidate.candidateExport || null,
    wiring_status: candidate.wiringStatus || 'wired',
    expected_visual_equivalence: candidate.expectedVisualEquivalence !== false,
    notes: candidate.notes || null,
    affected_compositions: affectedInfo.affected,
    scheduled_targets: scheduledTargets,
    excluded_targets: excludedTargets,
    candidate_closure_files: affectedInfo.candidate_closure_files,
    status: scheduledTargets.length > 0 ? 'scheduled' : 'excluded_no_affected_target',
  };
}

function buildValidationPlan(repoRoot, options = {}) {
  const targets = targetDefinitions(repoRoot);
  const candidateIds = options.candidateIds || options.candidates || [];
  const candidates = selectCandidates(candidateIds.map ? candidateIds.map((item) => (typeof item === 'string' ? item : item.id)) : []);
  if (options.targetIds && options.targetIds.length > 0) {
    for (const id of options.targetIds) getTargetDefinition(repoRoot, id);
  }
  const candidatePlans = candidates.map((candidate) =>
    buildCandidatePlan(repoRoot, candidate, targets, options),
  );
  const totals = {
    candidates: candidatePlans.length,
    scheduled_candidates: candidatePlans.filter((item) => item.status === 'scheduled').length,
    scheduled_targets: 0,
    excluded_targets: 0,
    pixel_frame_renders: 0,
    performance_frame_renders: 0,
    total_real_frame_renders: 0,
    unique_frames_by_target: {},
  };
  for (const candidatePlan of candidatePlans) {
    totals.excluded_targets += candidatePlan.excluded_targets.length;
    for (const target of candidatePlan.scheduled_targets) {
      totals.scheduled_targets += 1;
      totals.pixel_frame_renders += target.pixel_validation.frame_renders;
      totals.performance_frame_renders += target.performance_validation.total_frame_renders;
      totals.total_real_frame_renders += target.estimated_real_frame_renders;
      const key = `${candidatePlan.candidate_id}:${target.target_id}:${target.frame_set.name}`;
      totals.unique_frames_by_target[key] = target.frame_set.frame_count;
    }
  }
  return {
    schema_version: SCHEMA_VERSION,
    kind: 'validation-plan',
    evidence_class: EVIDENCE_CLASS,
    generated_at: new Date().toISOString(),
    mode: 'plan',
    render_executed: false,
    thermal_policy: { ...REAL_THERMAL_POLICY },
    estimated_frame_renders_note:
      'Each selected frame is rendered 3 times for pixel gating (baseline repeatability x2 + candidate x1) plus performance warm/cold runs when enabled.',
    candidates: candidatePlans,
    totals,
    safety: {
      no_real_render_in_plan: true,
      approved_outputs_isolated: true,
      zero_differing_pixels_required_for_exact_candidates: true,
      thermal_thresholds_preserved: true,
      no_auto_retry_on_thermal_abort: true,
      unaffected_compositions_excluded: true,
      one_factor_at_a_time: true,
      candidate_activation_requires_explicit_isolated_wiring: true,
      restrictions: [
        'no approved deliverable modification',
        'no package installation',
        'no system configuration change',
        'no thermal threshold or sensor override',
        'no Phase 2 filter or texture experiments',
        'no git commit',
      ],
    },
  };
}

function describePlanText(plan) {
  const lines = [];
  lines.push(`Validation plan (${plan.generated_at})`);
  lines.push(`Candidates: ${plan.totals.scheduled_candidates}/${plan.totals.candidates} scheduled`);
  lines.push(
    `Estimated real frame renders: ${plan.totals.total_real_frame_renders} ` +
      `(pixel ${plan.totals.pixel_frame_renders}, performance ${plan.totals.performance_frame_renders})`,
  );
  for (const candidate of plan.candidates) {
    lines.push('');
    lines.push(`- ${candidate.candidate_id} [${candidate.status}] (${candidate.label})`);
    lines.push(`  affected: ${candidate.affected_compositions.map((item) => item.composition_id).join(', ') || 'none'}`);
    if (candidate.excluded_targets.length > 0) {
      lines.push(`  excluded: ${candidate.excluded_targets.map((item) => item.target_id).join(', ')}`);
    }
    for (const target of candidate.scheduled_targets) {
      lines.push(
        `  target ${target.target_id} (${target.composition_id}) frame-set=${target.frame_set.name} ` +
          `frames=${target.frame_set.frame_count} pixel=${target.pixel_validation.frame_renders} ` +
          `performance=${target.performance_validation.total_frame_renders} total=${target.estimated_real_frame_renders}`,
      );
      lines.push(`    frames: ${target.frame_set.frames.join(',')}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

module.exports = {
  selectCandidates,
  buildCandidatePlan,
  buildValidationPlan,
  describePlanText,
};
