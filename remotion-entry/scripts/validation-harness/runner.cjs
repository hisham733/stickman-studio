'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DEFAULT_WORK_DIR, SCHEMA_VERSION, EVIDENCE_CLASS } = require('./constants.cjs');
const { ValidationError, ThermalAbortError } = require('./errors.cjs');
const {
  buildValidationPlan,
  buildCandidatePlan,
  selectCandidates,
} = require('./plan.cjs');
const { getCandidate, knownCandidates } = require('./candidates.cjs');
const { targetDefinitions, getTargetDefinition, resolveFrameSelection } = require('./targets.cjs');
const {
  compareFrameSets,
  verifyBaselineRepeatability,
  loadFrameSetManifest,
  writeFrameSetManifest,
} = require('./pixel.cjs');
const {
  buildCondition,
  summarizePerformance,
  comparePerformanceSummaries,
  readHostMetadata,
  RenderSessionCache,
} = require('./timing.cjs');
const {
  runThermalGuarded,
  REAL_THERMAL_POLICY,
} = require('./thermal.cjs');
const {
  assertOutputIsolated,
  assertCandidateWorkspaceIsolated,
  materializeCandidateWorkspace,
  collectDeliverableHashes,
  assertDeliverablesUnchanged,
} = require('./workspace.cjs');
const {
  buildReportDocument,
  renderMarkdownReport,
  writeReportFiles,
} = require('./report.cjs');

function toList(value) {
  if (value === undefined || value === null || value === '') return [];
  if (Array.isArray(value)) return value.flatMap((item) => toList(item));
  return String(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function timestampRunId() {
  return new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
}

function makeRunRoot(repoRoot, options) {
  const workDir = path.resolve(options.workDir || DEFAULT_WORK_DIR);
  const runId = options.runId || timestampRunId();
  const runRoot = path.join(workDir, 'runs', runId);
  assertOutputIsolated({ outputDir: runRoot, workDir, repoRoot });
  return { workDir, runId, runRoot };
}

function buildPlanFromOptions(repoRoot, options) {
  return buildValidationPlan(repoRoot, {
    candidateIds: options.candidateIds,
    targetIds: options.targetIds,
    frameSet: options.frameSet,
    frames: options.frames,
    ranges: options.ranges,
    metrics: options.metrics,
    performance: options.performance,
    performanceWarmRuns: options.performanceWarmRuns,
    performanceColdRuns: options.performanceColdRuns,
  });
}

function summarizePlanForReport(plan) {
  return {
    schema_version: plan.schema_version,
    kind: plan.kind,
    generated_at: plan.generated_at,
    render_executed: plan.render_executed,
    thermal_policy: plan.thermal_policy,
    candidates: plan.candidates.map((candidate) => ({
      candidate_id: candidate.candidate_id,
      label: candidate.label,
      phase: candidate.phase,
      status: candidate.status,
      wiring_status: candidate.wiring_status,
      changed_files: candidate.changed_files,
      affected_compositions: candidate.affected_compositions,
      excluded_targets: candidate.excluded_targets,
      scheduled_targets: candidate.scheduled_targets,
    })),
    totals: plan.totals,
    safety: plan.safety,
  };
}

function buildDryRunData(plan, options, runRoot) {
  const groups = [];
  for (const candidate of plan.candidates) {
    for (const target of candidate.scheduled_targets) {
      const frames = target.frame_set.frames;
      groups.push({
        candidate_id: candidate.candidate_id,
        target_id: target.target_id,
        composition_id: target.composition_id,
        kind: 'pixel_baseline_repeatability',
        runs: 2,
        frames,
        frame_renders: frames.length * 2,
        workspace: path.join(runRoot, 'workspaces', 'baseline'),
        output: path.join(runRoot, 'frames', candidate.candidate_id, target.target_id, 'baseline'),
      });
      groups.push({
        candidate_id: candidate.candidate_id,
        target_id: target.target_id,
        composition_id: target.composition_id,
        kind: 'pixel_candidate',
        runs: 1,
        frames,
        frame_renders: frames.length,
        workspace: path.join(runRoot, 'workspaces', candidate.candidate_id),
        output: path.join(runRoot, 'frames', candidate.candidate_id, target.target_id, 'candidate'),
      });
      if (target.performance_validation.enabled) {
        const warm = target.performance_validation.warm_runs;
        const cold = target.performance_validation.cold_runs;
        if (warm > 0) {
          groups.push({
            candidate_id: candidate.candidate_id,
            target_id: target.target_id,
            composition_id: target.composition_id,
            kind: 'performance_warm_baseline_and_candidate',
            runs: warm * 2,
            frames,
            frame_renders: frames.length * warm * 2,
            condition_requirements: {
              same_cpu_frequency_regime: true,
              same_thermal_regime: true,
              same_graphics_backend: true,
              same_concurrency: true,
              warm_cache: true,
            },
          });
        }
        if (cold > 0) {
          groups.push({
            candidate_id: candidate.candidate_id,
            target_id: target.target_id,
            composition_id: target.composition_id,
            kind: 'performance_cold_baseline_and_candidate',
            runs: cold * 2,
            frames,
            frame_renders: frames.length * cold * 2,
            condition_requirements: {
              same_cpu_frequency_regime: true,
              same_thermal_regime: true,
              same_graphics_backend: true,
              same_concurrency: true,
              cold_cache: true,
            },
          });
        }
      }
    }
  }
  const plannedRenderTasks = groups.reduce((sum, group) => sum + group.frame_renders, 0);
  return {
    dry_run: true,
    real_render_invoked: false,
    remotion_invoked: false,
    chromium_invoked: false,
    thermal_guard: 'not_started_dry_run',
    thermal_policy: { ...REAL_THERMAL_POLICY },
    planned_frame_render_tasks: plannedRenderTasks,
    planned_group_count: groups.length,
    task_groups: groups,
    planned_run_root: runRoot,
    workspace_isolation: {
      baseline: path.join(runRoot, 'workspaces', 'baseline'),
      candidates: plan.candidates.reduce((acc, candidate) => {
        acc[candidate.candidate_id] = path.join(runRoot, 'workspaces', candidate.candidate_id);
        return acc;
      }, {}),
    },
    note: 'Dry-run computes the execution plan only; no Remotion, Chromium, ffmpeg, renderer, or thermal sensor process is invoked.',
  };
}

function writeOutputsIfRequested(report, options) {
  if (!options.outJson && !options.outMd) return report;
  writeReportFiles({ report, outJson: options.outJson, outMd: options.outMd });
  return report;
}

function executePlan(repoRoot, options = {}) {
  const plan = buildPlanFromOptions(repoRoot, options);
  const report = buildReportDocument({
    mode: 'plan',
    summary: {
      status: 'pass',
      ok: true,
      real_render_invoked: false,
      planned_real_frame_renders: plan.totals.total_real_frame_renders,
    },
    plan: summarizePlanForReport(plan),
    thermal_policy: plan.thermal_policy,
    limitations: [
      'Plan mode performs offline analysis only; no rendering, sensor read, or timing measurement occurs.',
      'Estimated frame renders are derived from selected frame sets, two baseline repeatability runs, one candidate run, and configured warm/cold performance runs.',
    ],
  });
  return writeOutputsIfRequested(report, options);
}

function executeDryRun(repoRoot, options = {}, deps = {}) {
  const plan = buildPlanFromOptions(repoRoot, options);
  const { runRoot } = makeRunRoot(repoRoot, options);
  const dryRun = buildDryRunData(plan, options, runRoot);
  const report = buildReportDocument({
    mode: 'dry-run',
    summary: {
      status: 'pass',
      ok: true,
      real_render_invoked: false,
      planned_real_frame_renders: dryRun.planned_frame_render_tasks,
    },
    plan: summarizePlanForReport(plan),
    dry_run: dryRun,
    thermal_policy: plan.thermal_policy,
    isolation: {
      workspaces: [dryRun.workspace_isolation.baseline, ...Object.values(dryRun.workspace_isolation.candidates)],
      approved_deliverables_unchanged: true,
      checked_deliverable_files: 0,
      note: 'Dry-run does not create or modify workspaces or outputs.',
    },
    limitations: [
      'Dry-run never invokes Remotion, Chromium, ffmpeg, a renderer, or thermal sensors.',
      'Dry-run reports planned frame render counts; real rendering requires validate mode with isolated wiring.',
    ],
  });
  return writeOutputsIfRequested(report, options);
}

function conditionForSample(hostMetadata, targetPlan, conditionMeta, thermal, cacheState) {
  const settings = targetPlan.render_settings || {};
  return buildCondition({
    ...(hostMetadata || {}),
    graphics_backend: (conditionMeta && conditionMeta.graphics_backend) || 'unknown',
    graphics_profile: (conditionMeta && conditionMeta.graphics_profile) || settings.profile || null,
    output_policy: (conditionMeta && conditionMeta.output_policy) || settings.outputPolicy || null,
    concurrency: settings.concurrency ?? null,
    codec: settings.codec || null,
    crf: settings.crf ?? null,
    image_format: settings.imageFormat || settings.image_format || null,
    scale: settings.scale ?? null,
    chromium_version: (conditionMeta && conditionMeta.chromium_version) || null,
    cache_state: cacheState,
    thermal_start_c: thermal ? thermal.start_temp_c : null,
    thermal_max_c: thermal ? thermal.max_temp_c : null,
    thermal_end_c: thermal ? thermal.end_temp_c : null,
  });
}

async function runRendererRun(input) {
  const {
    renderer,
    frames,
    targetPlan,
    candidatePlan,
    runKind,
    runIndex,
    outputDir,
    persist,
    deps,
    options,
    cacheState,
    hostMetadata,
  } = input;
  let storedResult = null;
  const cleanup = () => {
    if (!outputDir) return;
    try {
      fs.rmSync(outputDir, { recursive: true, force: true });
    } catch (_) {
      // cleanup is best effort
    }
  };
  const guarded = await runThermalGuarded({
    monitorFactory: deps.thermalMonitorFactory,
    render: async (guardContext) => {
      if (guardContext.isAborted()) {
        const error = new Error('thermal abort before renderer call');
        error.code = 'thermal_abort';
        throw error;
      }
      const result = await Promise.resolve(
        renderer.run({
          frames,
          signal: guardContext.signal,
          isAborted: guardContext.isAborted,
          abortInfo: guardContext.abortInfo,
          runKind,
          runIndex,
          candidateId: candidatePlan.candidate_id,
          targetId: targetPlan.target_id,
          width: targetPlan.width,
          height: targetPlan.height,
          workspace: renderer.workspaceRoot || null,
        }),
      );
      if (guardContext.isAborted()) {
        const error = new Error('thermal abort after renderer call');
        error.code = 'thermal_abort';
        throw error;
      }
      if (!result || !Array.isArray(result.frames)) {
        throw new ValidationError('renderer output is missing frames', 'missing_frame', { runKind, runIndex });
      }
      storedResult = result;
      return result;
    },
    cleanup,
  });
  const result = guarded.result;
  const thermal = guarded.thermal_report;
  if (persist && outputDir) {
    writeFrameSetManifest({
      outputDir,
      frames: result.frames,
      width: targetPlan.width,
      height: targetPlan.height,
      metadata: {
        candidate_id: candidatePlan.candidate_id,
        target_id: targetPlan.target_id,
        run_kind: runKind,
        run_index: runIndex,
        frame_set: targetPlan.frame_set ? targetPlan.frame_set.name : null,
        source_frames: frames,
      },
    });
  }
  const sample = {
    label: `${runKind}-${runIndex}`,
    run: runIndex,
    kind: runKind,
    frames: frames.length,
    timings: result.timings || {},
    condition: conditionForSample(
      hostMetadata,
      targetPlan,
      result.condition_meta || {},
      thermal,
      cacheState || 'warm',
    ),
    cache: result.cache || {},
    thermal: thermal
      ? {
          start_temp_c: thermal.start_temp_c,
          max_temp_c: thermal.max_temp_c,
          end_temp_c: thermal.end_temp_c,
          aborted: Boolean(thermal.abort_reason),
        }
      : null,
  };
  return { result, thermal_report: thermal, sample };
}

function slimComparison(comparison) {
  return {
    ok: comparison.ok,
    status: comparison.status,
    require_exact: comparison.require_exact,
    total_frames: comparison.total_frames,
    identical_frames: comparison.identical_frames,
    differing_frames: comparison.differing_frames,
    missing_frames: comparison.missing_frames,
    corrupted_frames: comparison.corrupted_frames,
    differing_pixels_total: comparison.differing_pixels_total,
    max_channel_difference: comparison.max_channel_difference,
    frames: comparison.frames.map((frame) => ({
      frame: frame.frame,
      ok: frame.ok,
      pixel_identical: frame.pixel_identical,
      status: frame.status || (frame.pixel_identical ? 'identical' : 'pixel_difference'),
      error: frame.error || null,
      differing_pixels: frame.differing_pixels,
      max_channel_difference: frame.max_channel_difference,
      hash_a: frame.hash_a,
      hash_b: frame.hash_b,
      hashes_equal: frame.hashes_equal,
      mae: frame.mae,
      psnr_db: frame.psnr_db,
      psnr_infinite: frame.psnr_infinite,
      ssim: frame.ssim,
    })),
  };
}

async function validateTargetPlan(input) {
  const {
    repoRoot,
    candidatePlan,
    targetPlan,
    baselineWorkspace,
    candidateWorkspace,
    runRoot,
    deps,
    options,
  } = input;
  if (typeof deps.rendererFactory !== 'function') {
    throw new ValidationError('validate requires a rendererFactory dependency', 'renderer_unavailable');
  }
  const hostMetadata = deps.hostMetadata || readHostMetadata(repoRoot);
  const frameOutputBase = path.join(runRoot, 'frames', candidatePlan.candidate_id, targetPlan.target_id);
  assertOutputIsolated({ outputDir: frameOutputBase, workDir: options.workDir || DEFAULT_WORK_DIR, repoRoot });
  const frames = targetPlan.frame_set.frames;
  const metrics = targetPlan.pixel_validation.optional_metrics;
  const thermalReports = [];
  let baselineRenderer = null;
  let candidateRenderer = null;
  let baselineCache = new RenderSessionCache();
  let candidateCache = new RenderSessionCache();
  const closeRenderers = async () => {
    for (const renderer of [baselineRenderer, candidateRenderer]) {
      if (renderer && typeof renderer.close === 'function') {
        try {
          await renderer.close();
        } catch (_) {
          // close is best effort
        }
      }
    }
    baselineRenderer = null;
    candidateRenderer = null;
  };
  try {
    baselineRenderer = await Promise.resolve(
      deps.rendererFactory({
        repoRoot,
        workspaceRoot: baselineWorkspace,
        workspaceKind: 'baseline',
        target: targetPlan,
        candidate: candidatePlan,
        settings: targetPlan.render_settings,
        cache: baselineCache,
      }),
    );
    const baselineRun1 = await runRendererRun({
      renderer: baselineRenderer,
      frames,
      targetPlan,
      candidatePlan,
      runKind: 'baseline-repeatability-1',
      runIndex: 1,
      outputDir: path.join(frameOutputBase, 'baseline-repeat-1'),
      persist: true,
      deps,
      options,
      cacheState: 'warm',
      hostMetadata,
    });
    thermalReports.push(baselineRun1.thermal_report);
    const baselineRun2 = await runRendererRun({
      renderer: baselineRenderer,
      frames,
      targetPlan,
      candidatePlan,
      runKind: 'baseline-repeatability-2',
      runIndex: 2,
      outputDir: path.join(frameOutputBase, 'baseline-repeat-2'),
      persist: true,
      deps,
      options,
      cacheState: 'warm',
      hostMetadata,
    });
    thermalReports.push(baselineRun2.thermal_report);

    const repeatability = verifyBaselineRepeatability({
      baselineRun1: baselineRun1.result.frames,
      baselineRun2: baselineRun2.result.frames,
      width: targetPlan.width,
      height: targetPlan.height,
      metrics,
    });
    const repeatabilitySummary = {
      ok: repeatability.ok,
      status: repeatability.status,
      candidate_attribution_allowed: repeatability.candidate_attribution_allowed,
      comparison: slimComparison(repeatability.comparison),
    };
    if (!repeatability.ok) {
      return {
        candidate_id: candidatePlan.candidate_id,
        target_id: targetPlan.target_id,
        composition_id: targetPlan.composition_id,
        frame_set: targetPlan.frame_set.name,
        status: 'fail',
        error: repeatability.status,
        baseline_repeatability: repeatabilitySummary,
        pixel: {
          ok: false,
          status: 'not_run_baseline_not_repeatable',
          candidate_compared: false,
          identical_frames: 0,
          total_frames: frames.length,
          differing_pixels_total: 0,
          max_channel_difference: 0,
          frames: [],
        },
        thermal_reports: thermalReports,
        thermal_report: thermalReports[thermalReports.length - 1] || null,
        workspace: { baseline: baselineWorkspace, candidate: candidateWorkspace, candidate_rendered: false },
      };
    }

    candidateRenderer = await Promise.resolve(
      deps.rendererFactory({
        repoRoot,
        workspaceRoot: candidateWorkspace,
        workspaceKind: 'candidate',
        target: targetPlan,
        candidate: candidatePlan,
        settings: targetPlan.render_settings,
        cache: candidateCache,
      }),
    );
    const candidateRun = await runRendererRun({
      renderer: candidateRenderer,
      frames,
      targetPlan,
      candidatePlan,
      runKind: 'candidate',
      runIndex: 1,
      outputDir: path.join(frameOutputBase, 'candidate'),
      persist: true,
      deps,
      options,
      cacheState: 'warm',
      hostMetadata,
    });
    thermalReports.push(candidateRun.thermal_report);
    const comparison = compareFrameSets({
      baseline: baselineRun1.result.frames,
      candidate: candidateRun.result.frames,
      width: targetPlan.width,
      height: targetPlan.height,
      metrics,
      requireExact: targetPlan.pixel_validation.require_zero_differing_pixels,
    });
    const pixel = {
      ...slimComparison(comparison),
      candidate_compared: true,
    };
    if (!comparison.ok) {
      return {
        candidate_id: candidatePlan.candidate_id,
        target_id: targetPlan.target_id,
        composition_id: targetPlan.composition_id,
        frame_set: targetPlan.frame_set.name,
        status: 'fail',
        error: comparison.status,
        baseline_repeatability: repeatabilitySummary,
        pixel,
        thermal_reports: thermalReports,
        thermal_report: thermalReports[thermalReports.length - 1] || null,
        workspace: { baseline: baselineWorkspace, candidate: candidateWorkspace, candidate_rendered: true },
      };
    }

    let performance = null;
    if (targetPlan.performance_validation && targetPlan.performance_validation.enabled) {
      const warmRuns = targetPlan.performance_validation.warm_runs;
      const coldRuns = targetPlan.performance_validation.cold_runs;
      const samples = {
        warm: { baseline: [], candidate: [] },
        cold: { baseline: [], candidate: [] },
      };
      let perfRunCounter = 0;
      for (let run = 1; run <= warmRuns; run += 1) {
        perfRunCounter += 1;
        const baselineRun = await runRendererRun({
          renderer: baselineRenderer,
          frames,
          targetPlan,
          candidatePlan,
          runKind: 'performance-warm-baseline',
          runIndex: run,
          outputDir: null,
          persist: false,
          deps,
          options,
          cacheState: 'warm',
          hostMetadata,
        });
        thermalReports.push(baselineRun.thermal_report);
        samples.warm.baseline.push(baselineRun.sample);
        const candidateRun = await runRendererRun({
          renderer: candidateRenderer,
          frames,
          targetPlan,
          candidatePlan,
          runKind: 'performance-warm-candidate',
          runIndex: run,
          outputDir: null,
          persist: false,
          deps,
          options,
          cacheState: 'warm',
          hostMetadata,
        });
        thermalReports.push(candidateRun.thermal_report);
        samples.warm.candidate.push(candidateRun.sample);
      }
      if (coldRuns > 0) {
        await closeRenderers();
        baselineCache = new RenderSessionCache();
        candidateCache = new RenderSessionCache();
        baselineRenderer = await Promise.resolve(
          deps.rendererFactory({
            repoRoot,
            workspaceRoot: baselineWorkspace,
            workspaceKind: 'baseline',
            target: targetPlan,
            candidate: candidatePlan,
            settings: targetPlan.render_settings,
            cache: baselineCache,
            cold: true,
          }),
        );
        candidateRenderer = await Promise.resolve(
          deps.rendererFactory({
            repoRoot,
            workspaceRoot: candidateWorkspace,
            workspaceKind: 'candidate',
            target: targetPlan,
            candidate: candidatePlan,
            settings: targetPlan.render_settings,
            cache: candidateCache,
            cold: true,
          }),
        );
        for (let run = 1; run <= coldRuns; run += 1) {
          perfRunCounter += 1;
          const baselineRun = await runRendererRun({
            renderer: baselineRenderer,
            frames,
            targetPlan,
            candidatePlan,
            runKind: 'performance-cold-baseline',
            runIndex: run,
            outputDir: null,
            persist: false,
            deps,
            options,
            cacheState: 'cold',
            hostMetadata,
          });
          thermalReports.push(baselineRun.thermal_report);
          samples.cold.baseline.push(baselineRun.sample);
          const candidateRun = await runRendererRun({
            renderer: candidateRenderer,
            frames,
            targetPlan,
            candidatePlan,
            runKind: 'performance-cold-candidate',
            runIndex: run,
            outputDir: null,
            persist: false,
            deps,
            options,
            cacheState: 'cold',
            hostMetadata,
          });
          thermalReports.push(candidateRun.thermal_report);
          samples.cold.candidate.push(candidateRun.sample);
        }
      }
      const groups = [];
      for (const cacheState of ['warm', 'cold']) {
        if (samples[cacheState].baseline.length === 0) continue;
        const baselineSummary = summarizePerformance(samples[cacheState].baseline);
        const candidateSummary = summarizePerformance(samples[cacheState].candidate);
        const delta = comparePerformanceSummaries(baselineSummary, candidateSummary);
        groups.push({
          cache_state: cacheState,
          baseline: baselineSummary,
          candidate: candidateSummary,
          delta,
        });
      }
      const primary = groups.find((group) => group.cache_state === 'warm') || groups[0];
      performance = {
        summary: {
          baseline: primary.baseline,
          candidate: primary.candidate,
          delta: primary.delta,
        },
        groups,
        warm_runs: warmRuns,
        cold_runs: coldRuns,
        runs_measured: perfRunCounter,
      };
    }

    return {
      candidate_id: candidatePlan.candidate_id,
      target_id: targetPlan.target_id,
      composition_id: targetPlan.composition_id,
      frame_set: targetPlan.frame_set.name,
      status: 'pass',
      baseline_repeatability: repeatabilitySummary,
      pixel,
      performance,
      thermal_reports: thermalReports,
      thermal_report: thermalReports[thermalReports.length - 1] || null,
      workspace: { baseline: baselineWorkspace, candidate: candidateWorkspace, candidate_rendered: true },
    };
  } finally {
    await closeRenderers();
  }
}

function resolveCandidateWorkspaceForValidation(repoRoot, runRoot, candidatePlan, options) {
  if (options.candidateWorkspace) {
    const workspaceRoot = path.resolve(options.candidateWorkspace);
    assertCandidateWorkspaceIsolated({ workspaceRoot, repoRoot });
    if (!fs.existsSync(workspaceRoot)) {
      throw new ValidationError(`candidate workspace not found: ${workspaceRoot}`, 'workspace_missing');
    }
    return { workspaceRoot, materialized: false, overlaidFiles: [] };
  }
  const overlay = options.overlay || (options.candidate && options.candidate.overlay) || [];
  const hasOverlay = Array.isArray(overlay) ? overlay.length > 0 : Object.keys(overlay).length > 0;
  const wiringRequired = Boolean(
    candidatePlan.wiring_required ||
      (candidatePlan.scheduled_targets || []).some((target) => target.wiring_required),
  );
  if (wiringRequired && !hasOverlay) {
    throw new ValidationError(
      `candidate ${candidatePlan.candidate_id} is isolated and not wired into an approved composition; provide --candidate-workspace with wired isolated copy or an explicit overlay`,
      'candidate_not_wired',
      { candidate_id: candidatePlan.candidate_id },
    );
  }
  const destination = path.join(runRoot, 'workspaces', candidatePlan.candidate_id);
  const info = materializeCandidateWorkspace({
    repoRoot,
    destination,
    target: options.targetForWorkspace || null,
    overlay,
  });
  return { workspaceRoot: info.workspace_root, materialized: true, overlaidFiles: info.overlaid_files };
}

async function executeValidate(repoRoot, options = {}, deps = {}) {
  const candidateIds = toList(options.candidateIds || options.candidates);
  if (candidateIds.length === 0) {
    throw new ValidationError('validate mode requires at least one explicit --candidate', 'candidate_required');
  }
  const normalizedOptions = { ...options, candidateIds };
  const plan = buildPlanFromOptions(repoRoot, normalizedOptions);
  if (!plan.totals.scheduled_targets) {
    throw new ValidationError('no affected targets are scheduled for the requested candidates', 'no_scheduled_targets');
  }
  const { workDir, runRoot } = makeRunRoot(repoRoot, normalizedOptions);
  fs.mkdirSync(runRoot, { recursive: true });
  const deliverablesBefore = collectDeliverableHashes(repoRoot);
  const results = [];
  let fatalError = null;

  for (const candidatePlan of plan.candidates) {
    if (fatalError) break;
    if (candidatePlan.status !== 'scheduled') continue;
    let candidateWorkspaceInfo;
    try {
      candidateWorkspaceInfo = resolveCandidateWorkspaceForValidation(repoRoot, runRoot, candidatePlan, normalizedOptions);
    } catch (error) {
      results.push({
        candidate_id: candidatePlan.candidate_id,
        target_id: null,
        status: 'error',
        error: (error && error.code) || 'workspace_error',
        message: String((error && error.message) || error),
        baseline_repeatability: null,
        pixel: null,
      });
      fatalError = error;
      break;
    }
    let runDeps = deps;
    if (typeof deps.rendererFactory !== 'function') {
      const { createRealRendererFactory } = require('./real-renderer.cjs');
      runDeps = { ...deps, rendererFactory: createRealRendererFactory(repoRoot) };
    }
    for (const targetPlan of candidatePlan.scheduled_targets) {
      try {
        const entry = await validateTargetPlan({
          repoRoot,
          candidatePlan,
          targetPlan,
          baselineWorkspace: repoRoot,
          candidateWorkspace: candidateWorkspaceInfo.workspaceRoot,
          runRoot,
          deps: runDeps,
          options: { ...normalizedOptions, workDir },
        });
        results.push(entry);
        if (entry.status !== 'pass') {
          fatalError = new Error(`validation failed: ${entry.error || entry.status}`);
          fatalError.code = entry.error || 'validation_failed';
          break;
        }
      } catch (error) {
        const thermal = error instanceof ThermalAbortError || (error && error.code === 'thermal_abort');
        const entry = {
          candidate_id: candidatePlan.candidate_id,
          target_id: targetPlan.target_id,
          composition_id: targetPlan.composition_id,
          frame_set: targetPlan.frame_set ? targetPlan.frame_set.name : 'custom',
          status: thermal ? 'thermal_abort' : 'error',
          error: (error && error.code) || (thermal ? 'thermal_abort' : 'validation_error'),
          message: String((error && error.message) || error),
          baseline_repeatability: null,
          pixel: null,
          thermal_report: (error && error.thermal) || null,
          no_retry: thermal ? true : undefined,
        };
        results.push(entry);
        fatalError = error;
        break;
      }
    }
  }

  const deliverablesAfter = collectDeliverableHashes(repoRoot);
  let deliverablesReport;
  try {
    const check = assertDeliverablesUnchanged(deliverablesBefore, deliverablesAfter);
    deliverablesReport = {
      approved_deliverables_unchanged: true,
      checked_deliverable_files: check.checked_files,
    };
  } catch (error) {
    deliverablesReport = {
      approved_deliverables_unchanged: false,
      checked_deliverable_files: Object.keys(deliverablesAfter).length,
      changes: error.details ? error.details.changes : null,
    };
    if (!fatalError) fatalError = error;
  }

  let status = 'pass';
  if (results.some((entry) => entry.status === 'thermal_abort')) status = 'thermal_abort';
  else if (fatalError || results.some((entry) => entry.status !== 'pass')) status = 'fail';
  if (!deliverablesReport.approved_deliverables_unchanged) status = 'fail';
  const report = buildReportDocument({
    mode: 'validate',
    summary: {
      status,
      ok: status === 'pass',
      real_render_invoked: true,
      candidates_validated: results.filter((entry) => entry.status === 'pass').length,
      error_code: fatalError ? fatalError.code || 'validation_failed' : null,
      no_retry: fatalError && fatalError.code === 'thermal_abort' ? true : undefined,
    },
    plan: summarizePlanForReport(plan),
    results,
    thermal_policy: { ...REAL_THERMAL_POLICY },
    isolation: {
      workspaces: [
        repoRoot,
        ...results
          .map((entry) => (entry.workspace ? entry.workspace.candidate : null))
          .filter(Boolean),
      ],
      approved_deliverables_unchanged: deliverablesReport.approved_deliverables_unchanged,
      checked_deliverable_files: deliverablesReport.checked_deliverable_files,
      ...(deliverablesReport.changes ? { deliverable_changes: deliverablesReport.changes } : {}),
    },
    limitations: [
      'Validate mode executes real rendering only when invoked without mocked renderer dependencies; non-render tests inject synthetic frame buffers and mocked thermal monitors.',
      'SSIM is a global luma SSIM; PSNR and MAE include alpha channel bytes.',
      'Encode timing is null on the lossless raw RGBA validation path because no lossy video encoding is performed.',
      'Performance summaries refuse to combine incompatible CPU frequency, thermal, graphics backend, concurrency, or cache condition groups.',
    ],
  });
  return writeOutputsIfRequested(report, normalizedOptions);
}

function executeCompare(repoRoot, options = {}, deps = {}) {
  if (!options.baselineDir || !options.candidateDir) {
    throw new ValidationError('compare mode requires --baseline-dir and --candidate-dir', 'missing_compare_inputs');
  }
  const baseline = loadFrameSetManifest(options.baselineDir);
  const candidate = loadFrameSetManifest(options.candidateDir, {
    width: baseline.width,
    height: baseline.height,
  });
  let repeatability = null;
  if (options.baselineRepeatDir) {
    const baselineRepeat = loadFrameSetManifest(options.baselineRepeatDir, {
      width: baseline.width,
      height: baseline.height,
    });
    repeatability = verifyBaselineRepeatability({
      baselineRun1: baseline.frames,
      baselineRun2: baselineRepeat.frames,
      width: baseline.width,
      height: baseline.height,
      metrics: options.metrics,
    });
  }
  if (repeatability && !repeatability.ok) {
    const report = buildReportDocument({
      mode: 'compare',
      summary: { status: 'fail', ok: false, real_render_invoked: false, error_code: repeatability.status },
      compare: {
        baseline_manifest: baseline.manifestPath || path.resolve(options.baselineDir),
        candidate_manifest: candidate.manifestPath || path.resolve(options.candidateDir),
        status: repeatability.status,
        candidate_compared: false,
        baseline_repeatability: slimComparison(repeatability.comparison),
      },
      thermal_policy: { ...REAL_THERMAL_POLICY },
      limitations: ['Offline compare mode reads saved raw RGBA frames only; no rendering or thermal sensor is invoked.'],
    });
    return writeOutputsIfRequested(report, options);
  }
  const comparison = compareFrameSets({
    baseline: baseline.frames,
    candidate: candidate.frames,
    width: baseline.width,
    height: baseline.height,
    metrics: options.metrics,
    requireExact: options.requireExact !== false,
  });
  const report = buildReportDocument({
    mode: 'compare',
    summary: {
      status: comparison.ok ? 'pass' : 'fail',
      ok: comparison.ok,
      real_render_invoked: false,
      error_code: comparison.ok ? null : comparison.status,
    },
    compare: {
      baseline_manifest: baseline.manifestPath || path.resolve(options.baselineDir),
      candidate_manifest: candidate.manifestPath || path.resolve(options.candidateDir),
      baseline_repeatability: repeatability ? slimComparison(repeatability.comparison) : null,
      status: comparison.status,
      ...slimComparison(comparison),
    },
    thermal_policy: { ...REAL_THERMAL_POLICY },
    limitations: ['Offline compare mode reads saved raw RGBA frames only; no rendering or thermal sensor is invoked.'],
  });
  return writeOutputsIfRequested(report, options);
}

function executeReport(repoRoot, options = {}) {
  const inputs = toList(options.input);
  if (inputs.length === 0) {
    const plan = buildPlanFromOptions(repoRoot, options);
    const report = buildReportDocument({
      mode: 'report',
      summary: { status: 'pass', ok: true, real_render_invoked: false },
      plan: summarizePlanForReport(plan),
      thermal_policy: plan.thermal_policy,
      limitations: ['Report generated from plan only; no rendering was performed.'],
    });
    return writeOutputsIfRequested(report, options);
  }
  const sourceReports = [];
  for (const input of inputs) {
    const resolved = path.resolve(input);
    if (!fs.existsSync(resolved)) {
      throw new ValidationError(`report input not found: ${resolved}`, 'missing_report_input');
    }
    sourceReports.push({ path: resolved, report: JSON.parse(fs.readFileSync(resolved, 'utf8')) });
  }
  const primary = sourceReports[0].report;
  const combinedResults = sourceReports.flatMap((item) => item.report.results || []);
  const combinedCompare = {};
  for (const item of sourceReports) {
    if (item.report.compare) combinedCompare[item.path] = item.report.compare;
  }
  const report = buildReportDocument({
    mode: 'report',
    summary: {
      status: sourceReports.every((item) => item.report.summary && item.report.summary.ok)
        ? 'pass'
        : 'fail',
      ok: sourceReports.every((item) => item.report.summary && item.report.summary.ok),
      real_render_invoked: false,
      source_reports: sourceReports.length,
    },
    plan: primary.plan || null,
    results: combinedResults,
    compare: Object.keys(combinedCompare).length === 1 ? Object.values(combinedCompare)[0] : combinedCompare,
    thermal_policy: primary.thermal_policy || { ...REAL_THERMAL_POLICY },
    isolation: primary.isolation || null,
    source_reports: sourceReports.map((item) => ({ path: item.path, mode: item.report.mode, status: item.report.summary ? item.report.summary.status : null })),
    limitations: [
      'Report mode aggregates saved JSON results only; no rendering, comparison recomputation, or thermal sensor is invoked.',
    ],
  });
  return writeOutputsIfRequested(report, options);
}

module.exports = {
  toList,
  makeRunRoot,
  buildDryRunData,
  executePlan,
  executeDryRun,
  executeValidate,
  executeCompare,
  executeReport,
  validateTargetPlan,
  runRendererRun,
  conditionForSample,
  slimComparison,
};
