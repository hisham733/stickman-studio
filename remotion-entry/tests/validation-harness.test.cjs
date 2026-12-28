'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const HARNESS = path.join(__dirname, '..', 'scripts', 'validation-harness');
const pixel = require(path.join(HARNESS, 'pixel.cjs'));
const timing = require(path.join(HARNESS, 'timing.cjs'));
const thermal = require(path.join(HARNESS, 'thermal.cjs'));
const workspace = require(path.join(HARNESS, 'workspace.cjs'));
const planModule = require(path.join(HARNESS, 'plan.cjs'));
const reportModule = require(path.join(HARNESS, 'report.cjs'));
const runner = require(path.join(HARNESS, 'runner.cjs'));
const dependencies = require(path.join(HARNESS, 'dependencies.cjs'));
const targets = require(path.join(HARNESS, 'targets.cjs'));
const cli = require(path.join(HARNESS, 'cli.cjs'));

const REPO_ROOT = path.resolve(__dirname, '..', '..');
let passed = 0;

function test(name, body) {
  body();
  passed += 1;
  process.stdout.write(`ok ${passed} - ${name}\n`);
}

async function testAsync(name, body) {
  await body();
  passed += 1;
  process.stdout.write(`ok ${passed} - ${name}\n`);
}

function tempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeFrame(width, height, value = 10) {
  const buffer = Buffer.alloc(width * height * 4, value);
  for (let index = 0; index < buffer.length; index += 4) {
    buffer[index + 3] = 255;
  }
  return buffer;
}

function makeBuffer(width, height, seed = 0) {
  const buffer = Buffer.alloc(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    buffer[offset] = (seed + index * 7) % 256;
    buffer[offset + 1] = (seed + index * 11) % 256;
    buffer[offset + 2] = (seed + index * 13) % 256;
    buffer[offset + 3] = 255;
  }
  return buffer;
}

function mockThermalMonitorFactory(log) {
  return ({ onAbort }) => {
    const monitor = {
      aborted: false,
      abortInfo: null,
      startCalls: 0,
      stopCalls: 0,
      start() {
        monitor.startCalls += 1;
        if (log) log.push({ event: 'thermal_start' });
        return { started: true, report: { ok: true, status: 'ok' } };
      },
      stop() {
        monitor.stopCalls += 1;
        if (log) log.push({ event: 'thermal_stop' });
        return {
          ok: true,
          status: 'ok',
          start_temp_c: 40,
          max_temp_c: 45,
          end_temp_c: 41,
          abort_reason: monitor.aborted ? 'cpu_temperature' : null,
          abort: monitor.abortInfo,
        };
      },
      triggerAbort(details = { reason: 'cpu_temperature', message: 'CPU temperature 90.0C reached stop threshold 90.0C' }) {
        monitor.aborted = true;
        monitor.abortInfo = details;
        onAbort(details);
      },
    };
    return monitor;
  };
}

function mockRendererFactory(width, height, options = {}) {
  const state = { calls: [], closed: 0 };
  const factory = (opts) => {
    state.calls.push({ workspaceKind: opts.workspaceKind, runKinds: [] });
    const workspaceEntry = state.calls[state.calls.length - 1];
    return {
      workspaceRoot: opts.workspaceRoot,
      async run(runOptions) {
        workspaceEntry.runKinds.push(runOptions.runKind);
        if (runOptions.isAborted && runOptions.isAborted()) {
          const error = new Error('cancelled');
          error.code = 'render_cancelled';
          throw error;
        }
        if (typeof options.duringRun === 'function') await options.duringRun(runOptions);
        if (runOptions.signal && runOptions.signal.aborted) {
          const error = new Error('cancelled');
          error.code = 'render_cancelled';
          throw error;
        }
        const frames = runOptions.frames.map((frame) => {
          const buffer = makeFrame(width, height, 20);
          if (typeof options.mutate === 'function') {
            options.mutate({ buffer, frame, workspaceKind: opts.workspaceKind, runKind: runOptions.runKind, runIndex: runOptions.runIndex });
          }
          return { frame, buffer, sha256: pixel.sha256Buffer(buffer) };
        });
        if (opts.cache) {
          if (runOptions.runKind.includes('repeatability-1')) opts.cache.recordMiss();
          else opts.cache.recordHit();
        }
        const cacheStats = opts.cache ? opts.cache.stats() : { hits: 0, misses: 0 };
        return {
          frames,
          timings: {
            startup_ms: 5,
            bundle_ms: 2,
            frame_processing_ms: 1,
            capture_ms: 4,
            encode_ms: null,
            total_ms: 12,
          },
          condition_meta: {
            graphics_backend: options.graphicsBackend || 'swiftshader',
            graphics_profile: 'deterministic',
            output_policy: 'pixel_locked',
          },
          cache: {
            bundle_cache: runOptions.runKind.includes('repeatability-1') ? 'miss' : 'hit',
            hits: cacheStats.hits,
            misses: cacheStats.misses,
          },
        };
      },
      async close() {
        state.closed += 1;
      },
    };
  };
  return { factory, state };
}

function makeTinyTargetPlan(overrides = {}) {
  return {
    target_id: 'tiny',
    composition_id: 'TinyComposition',
    width: 4,
    height: 4,
    frame_set: { name: 'toy', frames: [0, 1] },
    render_settings: {
      profile: 'deterministic',
      outputPolicy: 'pixel_locked',
      codec: 'h264',
      crf: 15,
      concurrency: 2,
      scale: 1,
      imageFormat: 'png',
    },
    pixel_validation: {
      require_zero_differing_pixels: true,
      optional_metrics: { ssim: true, psnr: true, mae: true },
    },
    performance_validation: {
      enabled: true,
      warm_runs: 2,
      cold_runs: 0,
    },
    ...overrides,
  };
}

function writeFixtureFile(root, rel, content) {
  const filePath = path.join(root, rel);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
  return filePath;
}

async function main() {
  test('identical raw RGBA frames report zero differing pixels and deterministic hashes', () => {
    const frame = makeBuffer(4, 4, 3);
    const comparison = pixel.compareRgbaFrames(frame, Buffer.from(frame), {
      width: 4,
      height: 4,
      metrics: { ssim: true, psnr: true, mae: true },
    });
    assert.equal(comparison.ok, true);
    assert.equal(comparison.pixel_identical, true);
    assert.equal(comparison.differing_pixels, 0);
    assert.equal(comparison.max_channel_difference, 0);
    assert.equal(comparison.hash_a, comparison.hash_b);
    assert.equal(comparison.hashes_equal, true);
    assert.equal(comparison.mae, 0);
    assert.equal(comparison.psnr_infinite, true);
    assert.equal(comparison.psnr_db, null);
    assert.equal(comparison.ssim, 1);

    const set = pixel.compareFrameSets({
      baseline: [{ frame: 0, buffer: frame }],
      candidate: [{ frame: 0, buffer: Buffer.from(frame) }],
      width: 4,
      height: 4,
      metrics: { ssim: true, psnr: true, mae: true },
      requireExact: true,
    });
    assert.equal(set.ok, true);
    assert.equal(set.status, 'pass');
    assert.equal(set.identical_frames, 1);
    assert.equal(set.differing_frames, 0);
    assert.equal(set.frames[0].frame, 0);
  });

  test('changed pixel detection reports exact differing pixel count and max difference', () => {
    const baseline = makeBuffer(4, 4, 5);
    const changed = Buffer.from(baseline);
    changed[0] = baseline[0] + 100 > 255 ? baseline[0] - 100 : baseline[0] + 100;
    changed[4 * 2 + 1] = baseline[4 * 2 + 1] + 1;
    const comparison = pixel.compareRgbaFrames(baseline, changed, {
      width: 4,
      height: 4,
      metrics: { ssim: true, psnr: true, mae: true },
    });
    assert.equal(comparison.ok, false);
    assert.equal(comparison.equal, false);
    assert.equal(comparison.differing_pixels, 2);
    assert.equal(comparison.max_channel_difference, 100);
    assert.equal(comparison.max_pixel_difference, 100);
    assert.notEqual(comparison.hash_a, comparison.hash_b);
    assert.ok(comparison.mae > 0);
    assert.ok(comparison.psnr_db > 0 && Number.isFinite(comparison.psnr_db));
    assert.ok(comparison.ssim < 1 && comparison.ssim > 0);
    assert.equal(comparison.psnr_infinite, false);

    const metricsOptional = pixel.compareRgbaFrames(baseline, changed, { width: 4, height: 4 });
    assert.equal(metricsOptional.mae, undefined);
    assert.equal(metricsOptional.psnr_db, undefined);
    assert.equal(metricsOptional.ssim, undefined);

    const set = pixel.compareFrameSets({
      baseline: [{ frame: 10, buffer: baseline }],
      candidate: [{ frame: 10, buffer: changed }],
      width: 4,
      height: 4,
      requireExact: true,
    });
    assert.equal(set.ok, false);
    assert.equal(set.status, 'pixel_difference');
    assert.equal(set.differing_frames, 1);
    assert.equal(set.differing_pixels_total, 2);
    assert.equal(set.max_channel_difference, 100);
  });

  test('baseline repeatability failure blocks candidate attribution', () => {
    const first = makeFrame(4, 4, 1);
    const second = makeFrame(4, 4, 2);
    const repeat = pixel.verifyBaselineRepeatability({
      baselineRun1: [{ frame: 0, buffer: first }],
      baselineRun2: [{ frame: 0, buffer: second }],
      width: 4,
      height: 4,
    });
    assert.equal(repeat.ok, false);
    assert.equal(repeat.status, 'baseline_not_repeatable');
    assert.equal(repeat.candidate_attribution_allowed, false);
    assert.equal(repeat.comparison.differing_pixels_total, 16);

    const missingRepeat = pixel.verifyBaselineRepeatability({
      baselineRun1: [{ frame: 0, buffer: first }],
      baselineRun2: [],
      width: 4,
      height: 4,
    });
    assert.equal(missingRepeat.ok, false);
    assert.equal(missingRepeat.status, 'baseline_output_invalid');
  });

  test('missing and corrupted frame outputs fail with explicit error codes', () => {
    assert.throws(
      () => pixel.validateRgbaBuffer(null, { width: 4, height: 4 }),
      (error) => error.code === 'missing_frame',
    );
    assert.throws(
      () => pixel.validateRgbaBuffer(Buffer.alloc(5), { width: 4, height: 4 }),
      (error) => error.code === 'corrupted_frame',
    );
    assert.throws(
      () => pixel.validateRgbaBuffer(Buffer.alloc(64), { width: 0, height: 4 }),
      (error) => error.code === 'invalid_dimensions',
    );
    const set = pixel.compareFrameSets({
      baseline: [{ frame: 0, buffer: makeFrame(4, 4, 1) }],
      candidate: [{ frame: 1, buffer: makeFrame(4, 4, 1) }],
      width: 4,
      height: 4,
    });
    assert.equal(set.ok, false);
    assert.equal(set.status, 'missing_frame');
    assert.deepEqual(set.missing_frames, [0, 1]);

    const temp = tempDir('stage743-corrupt-');
    try {
      const rawMissing = path.join(temp, 'missing.rgba');
      assert.throws(
        () => pixel.readRawFrameFile(rawMissing, { width: 4, height: 4 }),
        (error) => error.code === 'missing_frame',
      );
      const outputDir = path.join(temp, 'frames');
      const manifest = pixel.writeFrameSetManifest({
        outputDir,
        frames: [{ frame: 0, buffer: makeFrame(4, 4, 1) }],
        width: 4,
        height: 4,
      });
      assert.equal(manifest.frame_count, 1);
      const loaded = pixel.loadFrameSetManifest(outputDir);
      assert.equal(loaded.frames.size, 1);
      const rawPath = path.join(outputDir, manifest.frames[0].file);
      const original = fs.readFileSync(rawPath);
      rawPath && fs.writeFileSync(rawPath, Buffer.concat([original, Buffer.from([0])]));
      assert.throws(
        () => pixel.loadFrameSetManifest(outputDir),
        (error) => error.code === 'corrupted_frame',
      );
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });

  test('thermal policy preserves Stage 7.3.1 thresholds and rejects bypass or fake sensors', () => {
    const accepted = thermal.assertThermalPolicy({});
    assert.equal(accepted.policy.preflight_max_c, 75);
    assert.equal(accepted.policy.stop_c, 90);
    assert.equal(accepted.policy.poll_seconds, 0.5);
    assert.equal(accepted.policy.missing_sensor_policy, 'fail');
    assert.throws(
      () => thermal.assertThermalPolicy({ enabled: false }),
      (error) => error.code === 'thermal_policy_violation',
    );
    assert.throws(
      () => thermal.assertThermalPolicy({ stop_c: 95 }),
      (error) => error.code === 'thermal_policy_violation',
    );
    assert.throws(
      () => thermal.assertThermalPolicy({ cpu_sensor_path: '/tmp/fake-sensor' }),
      (error) => error.code === 'thermal_policy_violation',
    );
    assert.throws(
      () => cli.buildOptions({ 'no-thermal': true }),
      (error) => error.code === 'thermal_policy_violation',
    );
    assert.throws(
      () => cli.buildOptions({ 'thermal-stop-c': '110' }),
      (error) => error.code === 'thermal_policy_violation',
    );
  });

  await testAsync('thermal cancellation stops immediately, cleans partial output, and never retries', async () => {
    let abortCallback = null;
    let monitor = null;
    let startCalls = 0;
    let renderCalls = 0;
    let cleanupCalls = 0;
    let cancelled = false;
    const monitorFactory = ({ onAbort }) => {
      abortCallback = onAbort;
      monitor = {
        aborted: false,
        abortInfo: null,
        start() {
          startCalls += 1;
          return { started: true, report: { ok: true, status: 'ok' } };
        },
        stop() {
          return {
            ok: false,
            status: 'aborted',
            abort_reason: monitor.aborted ? 'cpu_temperature' : null,
            abort: monitor.abortInfo,
            start_temp_c: 40,
            max_temp_c: 92,
            end_temp_c: 80,
          };
        },
      };
      return monitor;
    };
    await assert.rejects(
      thermal.runThermalGuarded({
        monitorFactory,
        cleanup: () => {
          cleanupCalls += 1;
        },
        render: ({ signal, isAborted }) =>
          new Promise((resolve, reject) => {
            renderCalls += 1;
            const timer = setTimeout(() => resolve({ late: true }), 200);
            signal.addEventListener(
              'abort',
              () => {
                cancelled = true;
                clearTimeout(timer);
                const error = new Error('cancelled');
                error.code = 'render_cancelled';
                reject(error);
              },
              { once: true },
            );
            setTimeout(() => {
              monitor.aborted = true;
              monitor.abortInfo = { reason: 'cpu_temperature', message: 'CPU 92C >= 90C' };
              abortCallback(monitor.abortInfo);
            }, 10);
            assert.equal(isAborted(), false);
          }),
      }),
      (error) => {
        assert.equal(error.code, 'thermal_abort');
        assert.equal(error.noRetry, true);
        assert.equal(error.thermal.status, 'aborted');
        assert.equal(error.thermal.abort_reason, 'cpu_temperature');
        return true;
      },
    );
    assert.equal(cancelled, true);
    assert.equal(cleanupCalls, 1);
    assert.equal(renderCalls, 1);
    assert.equal(startCalls, 1);

    let preflightRenderCalls = 0;
    let preflightCleanupCalls = 0;
    await assert.rejects(
      thermal.runThermalGuarded({
        monitorFactory: () => ({
          aborted: false,
          start() {
            return {
              started: false,
              report: {
                ok: false,
                status: 'failed',
                code: 'thermal_preflight_rejected',
                message: 'CPU temperature 76.0C is at or above preflight limit 75.0C',
              },
            };
          },
          stop() {
            return { ok: false, status: 'failed', code: 'thermal_preflight_rejected' };
          },
        }),
        cleanup: () => {
          preflightCleanupCalls += 1;
        },
        render: async () => {
          preflightRenderCalls += 1;
          return {};
        },
      }),
      (error) => error.code === 'thermal_preflight_rejected' && error.noRetry === true,
    );
    assert.equal(preflightRenderCalls, 0);
    assert.equal(preflightCleanupCalls, 1);
  });

  test('performance summaries report median and tail latency and refuse incompatible conditions', () => {
    const baseCondition = timing.buildCondition({
      host: 'test-host',
      cpu_model: 'Test CPU',
      cpu_governor: 'powersave',
      cpu_freq_avg_mhz: 1800,
      cpu_freq_max_mhz: 2400,
      thermal_start_c: 45,
      thermal_max_c: 50,
      thermal_end_c: 46,
      graphics_backend: 'swiftshader',
      graphics_profile: 'deterministic',
      output_policy: 'pixel_locked',
      concurrency: 4,
      codec: 'h264',
      crf: 15,
      image_format: 'png',
      scale: 1,
      node_version: 'v20.19.6',
      remotion_version: '4.0.534',
      cache_state: 'warm',
    });
    const samples = [];
    for (const total of [100, 120, 110]) {
      samples.push({
        label: `warm-${total}`,
        frames: 10,
        timings: {
          startup_ms: 10,
          bundle_ms: 5,
          frame_processing_ms: 20,
          capture_ms: 50,
          encode_ms: null,
          total_ms: total,
        },
        condition: baseCondition,
        cache: { bundle_cache: total === 100 ? 'miss' : 'hit', hits: 2, misses: 1 },
        thermal: { start_temp_c: 45, max_temp_c: 50, end_temp_c: 46, aborted: false },
      });
    }
    const summary = timing.summarizePerformance(samples);
    assert.equal(summary.sample_count, 3);
    assert.equal(summary.median_latency_ms, 110);
    assert.equal(summary.tail_latency_ms.p95, 119);
    assert.equal(summary.tail_latency_ms.max, 120);
    assert.equal(summary.stages.startup_ms.median, 10);
    assert.equal(summary.stages.encode_ms, null);
    assert.equal(summary.cache.bundle_hits, 2);
    assert.equal(summary.cache.bundle_misses, 1);
    assert.equal(summary.cache.hits, 6);
    assert.equal(summary.cache.misses, 3);
    assert.equal(summary.frames_per_second.median, timing.summarizeNumbers([100, 83.333, 90.909]).median);

    const incompatible = samples.concat([
      {
        ...samples[0],
        condition: { ...baseCondition, graphics_backend: 'hardware-angle' },
      },
    ]);
    assert.throws(
      () => timing.summarizePerformance(incompatible),
      (error) => error.code === 'incompatible_conditions',
    );
    const grouped = timing.summarizePerformance(incompatible, { groupByCondition: true });
    assert.equal(grouped.groups.length, 2);

    const otherSummary = timing.summarizePerformance([
      { ...samples[0], condition: { ...baseCondition, concurrency: 8 } },
    ]);
    assert.throws(
      () => timing.comparePerformanceSummaries(summary, otherSummary),
      (error) => error.code === 'incompatible_conditions',
    );
    const candidateSummary = timing.summarizePerformance(
      samples.map((sample) => ({ ...sample, timings: { ...sample.timings, total_ms: sample.timings.total_ms - 10 } })),
    );
    const delta = timing.comparePerformanceSummaries(summary, candidateSummary);
    assert.equal(delta.comparable, true);
    assert.equal(delta.median_delta_ms, -10);
    assert.ok(delta.median_delta_percent < 0);
  });

  await testAsync('cache behavior records hits, misses, eviction, and warm/cold session reuse', async () => {
    const cache = new timing.RenderSessionCache({ maxEntries: 2 });
    let computes = 0;
    const create = async () => {
      computes += 1;
      return `value-${computes}`;
    };
    assert.equal(await cache.getOrCreate('a', create), 'value-1');
    assert.equal(await cache.getOrCreate('a', create), 'value-1');
    assert.equal(await cache.getOrCreate('b', create), 'value-2');
    assert.equal(await cache.getOrCreate('c', create), 'value-3');
    assert.equal(cache.has('a'), false);
    const stats = cache.stats();
    assert.equal(stats.hits, 1);
    assert.equal(stats.misses, 3);
    assert.equal(stats.evictions, 1);
    assert.equal(stats.entries, 2);
    assert.equal(computes, 3);

    const tempWork = tempDir('stage743-validate-');
    try {
      const renderer = mockRendererFactory(4, 4);
      const targetPlan = makeTinyTargetPlan();
      const result = await runner.validateTargetPlan({
        repoRoot: REPO_ROOT,
        candidatePlan: { candidate_id: 'fixture-candidate' },
        targetPlan,
        baselineWorkspace: REPO_ROOT,
        candidateWorkspace: path.join(tempWork, 'candidate-workspace'),
        runRoot: path.join(tempWork, 'run'),
        deps: {
          rendererFactory: renderer.factory,
          thermalMonitorFactory: mockThermalMonitorFactory(),
          hostMetadata: { host: 'test-host', cpu_governor: 'powersave', cpu_freq_avg_mhz: 1800, node_version: 'v20.19.6', remotion_version: '4.0.534' },
        },
        options: { workDir: tempWork },
      });
      assert.equal(result.status, 'pass');
      assert.equal(result.pixel.ok, true);
      assert.equal(result.performance.summary.candidate.sample_count, 2);
      assert.ok(result.performance.summary.candidate.cache.hits >= 2);
      assert.equal(typeof result.performance.summary.candidate.cache.misses, 'number');
      assert.equal(renderer.state.calls.length, 2);
      assert.equal(renderer.state.calls.filter((entry) => entry.workspaceKind === 'candidate').length, 1);
      assert.equal(renderer.state.closed, 2);
    } finally {
      fs.rmSync(tempWork, { recursive: true, force: true });
    }
  });

  await testAsync('pixel difference fails validation and baseline repeatability failure skips candidate render', async () => {
    const tempWork = tempDir('stage743-diff-');
    try {
      const differing = mockRendererFactory(4, 4, {
        mutate: ({ buffer, workspaceKind, runKind }) => {
          if (workspaceKind === 'candidate' && runKind === 'candidate') buffer[0] = (buffer[0] + 1) % 256;
        },
      });
      const targetPlan = makeTinyTargetPlan({ performance_validation: { enabled: false, warm_runs: 0, cold_runs: 0 } });
      const diffResult = await runner.validateTargetPlan({
        repoRoot: REPO_ROOT,
        candidatePlan: { candidate_id: 'fixture-candidate' },
        targetPlan,
        baselineWorkspace: REPO_ROOT,
        candidateWorkspace: path.join(tempWork, 'candidate-workspace'),
        runRoot: path.join(tempWork, 'run-diff'),
        deps: {
          rendererFactory: differing.factory,
          thermalMonitorFactory: mockThermalMonitorFactory(),
          hostMetadata: { host: 'test-host' },
        },
        options: { workDir: tempWork },
      });
      assert.equal(diffResult.status, 'fail');
      assert.equal(diffResult.error, 'pixel_difference');
      assert.equal(diffResult.pixel.differing_frames, 2);
      assert.equal(diffResult.pixel.differing_pixels_total, 2);

      const unstable = mockRendererFactory(4, 4, {
        mutate: ({ buffer, runKind }) => {
          if (runKind === 'baseline-repeatability-2') buffer[0] = (buffer[0] + 5) % 256;
        },
      });
      const repeatResult = await runner.validateTargetPlan({
        repoRoot: REPO_ROOT,
        candidatePlan: { candidate_id: 'fixture-candidate' },
        targetPlan,
        baselineWorkspace: REPO_ROOT,
        candidateWorkspace: path.join(tempWork, 'candidate-workspace'),
        runRoot: path.join(tempWork, 'run-repeat'),
        deps: {
          rendererFactory: unstable.factory,
          thermalMonitorFactory: mockThermalMonitorFactory(),
          hostMetadata: { host: 'test-host' },
        },
        options: { workDir: tempWork },
      });
      assert.equal(repeatResult.status, 'fail');
      assert.equal(repeatResult.error, 'baseline_not_repeatable');
      assert.equal(repeatResult.pixel.candidate_compared, false);
      assert.equal(unstable.state.calls.filter((entry) => entry.workspaceKind === 'candidate').length, 0);
      const candidateRuns = unstable.state.calls.flatMap((entry) => entry.runKinds).filter((kind) => kind === 'candidate');
      assert.equal(candidateRuns.length, 0);
    } finally {
      fs.rmSync(tempWork, { recursive: true, force: true });
    }
  });

  await testAsync('thermal abort during validate returns thermal_abort with no retry and no candidate render', async () => {
    const tempWork = tempDir('stage743-abort-');
    try {
      let monitorInstance = null;
      const factory = ({ onAbort }) => {
        const monitor = {
          aborted: false,
          abortInfo: null,
          start() {
            return { started: true, report: { ok: true, status: 'ok' } };
          },
          stop() {
            return {
              ok: false,
              status: 'aborted',
              abort_reason: monitor.aborted ? 'cpu_temperature' : null,
              abort: monitor.abortInfo,
              start_temp_c: 50,
              max_temp_c: 91,
              end_temp_c: 80,
            };
          },
          trigger() {
            monitor.aborted = true;
            monitor.abortInfo = { reason: 'cpu_temperature', message: 'CPU 91C >= 90C' };
            onAbort(monitor.abortInfo);
          },
        };
        monitorInstance = monitor;
        return monitor;
      };
      const renderer = mockRendererFactory(4, 4, {
        duringRun: async () => {
          if (monitorInstance && !monitorInstance.aborted) monitorInstance.trigger();
        },
      });
      const targetPlan = makeTinyTargetPlan({ performance_validation: { enabled: false, warm_runs: 0, cold_runs: 0 } });
      await assert.rejects(
        runner.validateTargetPlan({
          repoRoot: REPO_ROOT,
          candidatePlan: { candidate_id: 'fixture-candidate' },
          targetPlan,
          baselineWorkspace: REPO_ROOT,
          candidateWorkspace: path.join(tempWork, 'candidate-workspace'),
          runRoot: path.join(tempWork, 'run-abort'),
          deps: {
            rendererFactory: renderer.factory,
            thermalMonitorFactory: factory,
            hostMetadata: { host: 'test-host' },
          },
          options: { workDir: tempWork },
        }),
        (error) => error.code === 'thermal_abort' && error.noRetry === true,
      );
      const allRuns = renderer.state.calls.flatMap((entry) => entry.runKinds);
      assert.equal(allRuns.length, 1);
      assert.equal(fs.existsSync(path.join(tempWork, 'run-abort', 'frames')), false);
    } finally {
      fs.rmSync(tempWork, { recursive: true, force: true });
    }
  });

  test('candidate isolation, approved output protection, and unaffected composition exclusion', () => {
    const fixtureRoot = tempDir('stage743-fixture-');
    const tempWork = tempDir('stage743-work-');
    try {
      writeFixtureFile(fixtureRoot, 'remotion-entry/src/studio/math.ts', 'export const value = 1;\n');
      writeFixtureFile(
        fixtureRoot,
        'remotion-entry/src/studio/StudioPreview.tsx',
        'import { value } from "./math";\nexport const StudioPreview = value;\n',
      );
      writeFixtureFile(fixtureRoot, 'remotion-entry/src/projector/ProjectorTutorial.tsx', 'export const P = 1;\n');
      writeFixtureFile(
        fixtureRoot,
        'remotion-entry/src/optimization/candidates/studioStaticBackdrop.tsx',
        'import { value } from "../../studio/math";\nexport const candidate = value;\n',
      );
      const fixtureTargets = [
        {
          id: 'studio',
          compositionId: 'StudioFilm',
          relatedCompositionIds: ['StudioFilm', 'StudioPreview'],
          compositionRoots: ['remotion-entry/src/studio/StudioPreview.tsx'],
          moduleRoots: ['remotion-entry/src/studio'],
        },
        {
          id: 'projector',
          compositionId: 'BottleLensProjector',
          relatedCompositionIds: ['BottleLensProjector'],
          compositionRoots: ['remotion-entry/src/projector/ProjectorTutorial.tsx'],
          moduleRoots: ['remotion-entry/src/projector'],
        },
      ];
      const affected = dependencies.identifyAffectedTargets(
        fixtureRoot,
        {
          changedFiles: ['remotion-entry/src/optimization/candidates/studioStaticBackdrop.tsx'],
          integrationFiles: ['remotion-entry/src/optimization/candidates/studioStaticBackdrop.tsx'],
        },
        fixtureTargets,
      );
      assert.deepEqual(affected.affected.map((item) => item.target_id), ['studio']);
      assert.deepEqual(affected.unaffected.map((item) => item.target_id), ['projector']);

      const destination = path.join(tempWork, 'isolated-candidate');
      const sourceFile = path.join(fixtureRoot, 'remotion-entry/src/studio/math.ts');
      const sourceBefore = fs.readFileSync(sourceFile, 'utf8');
      const materialized = workspace.materializeCandidateWorkspace({
        repoRoot: fixtureRoot,
        destination,
        includePaths: ['remotion-entry/src/studio/math.ts'],
        overlay: [{ destFile: 'remotion-entry/src/studio/math.ts', content: 'export const value = 2;\n' }],
      });
      assert.equal(materialized.isolated, true);
      assert.equal(fs.readFileSync(sourceFile, 'utf8'), sourceBefore);
      assert.equal(fs.readFileSync(path.join(destination, 'remotion-entry/src/studio/math.ts'), 'utf8'), 'export const value = 2;\n');
      assert.throws(
        () => workspace.assertCandidateWorkspaceIsolated({ workspaceRoot: fixtureRoot, repoRoot: fixtureRoot }),
        (error) => error.code === 'candidate_not_isolated',
      );
      assert.throws(
        () =>
          workspace.assertOutputIsolated({
            outputDir: path.join(fixtureRoot, 'productions', 'demo', 'deliverables', 'out'),
            workDir: path.join(fixtureRoot, 'productions', 'demo', 'deliverables'),
            repoRoot: fixtureRoot,
          }),
        (error) => error.code === 'output_not_isolated' || error.code === 'deliverable',
      );
      assert.throws(
        () =>
          workspace.assertOutputIsolated({
            outputDir: path.join(tempWork, 'deliverables', 'out'),
            workDir: tempWork,
            repoRoot: fixtureRoot,
          }),
        (error) => error.code === 'output_not_isolated',
      );
      assert.throws(
        () =>
          workspace.assertOutputIsolated({
            outputDir: path.join(fixtureRoot, 'remotion-entry', 'src', 'out'),
            workDir: fixtureRoot,
            repoRoot: fixtureRoot,
          }),
        (error) => error.code === 'output_not_isolated',
      );
    } finally {
      fs.rmSync(fixtureRoot, { recursive: true, force: true });
      fs.rmSync(tempWork, { recursive: true, force: true });
    }
  });

  test('initial plan prioritizes the five implemented candidates and excludes unaffected targets', () => {
    const plan = planModule.buildValidationPlan(REPO_ROOT, {
      candidateIds: [
        'studio-static-backdrop',
        'studio-seeded-stars',
        'studio-action-streaks',
        'subq-tree-geometry',
        'subq-star-geometry',
      ],
    });
    assert.equal(plan.candidates.length, 5);
    assert.equal(plan.totals.scheduled_candidates, 5);
    assert.equal(plan.totals.scheduled_targets, 5);
    assert.equal(plan.totals.excluded_targets, 20);
    assert.equal(plan.totals.pixel_frame_renders, 258);
    assert.equal(plan.totals.performance_frame_renders, 516);
    assert.equal(plan.totals.total_real_frame_renders, 774);
    const studio = plan.candidates.find((item) => item.candidate_id === 'studio-static-backdrop');
    assert.deepEqual(studio.scheduled_targets.map((item) => item.target_id), ['studio']);
    assert.equal(studio.scheduled_targets[0].composition_id, 'StudioFilm');
    assert.equal(studio.scheduled_targets[0].frame_set.name, 'representative');
    assert.deepEqual(studio.scheduled_targets[0].frame_set.frames, [60, 165, 275, 550, 800, 1000, 1080, 1240, 1460, 1745]);
    assert.ok(studio.excluded_targets.some((item) => item.target_id === 'projector'));
    assert.ok(studio.excluded_targets.some((item) => item.target_id === 'mini_periscope'));
    const subq = plan.candidates.find((item) => item.candidate_id === 'subq-tree-geometry');
    assert.deepEqual(subq.scheduled_targets.map((item) => item.target_id), ['subq']);
    assert.equal(subq.scheduled_targets[0].composition_id, 'TheLastSignalPart1SubQ');
    assert.equal(subq.scheduled_targets[0].frame_set.frames.length, 28);
    assert.equal(subq.scheduled_targets[0].frame_set.frames[0], 55);
    assert.equal(subq.scheduled_targets[0].pixel_validation.require_zero_differing_pixels, true);
    assert.equal(subq.scheduled_targets[0].pixel_validation.baseline_repeatability_runs, 2);
    assert.equal(subq.scheduled_targets[0].render_settings.profile, 'deterministic');
    assert.equal(subq.scheduled_targets[0].render_settings.outputPolicy, 'pixel_locked');
    assert.equal(plan.safety.unaffected_compositions_excluded, true);
    assert.equal(plan.safety.thermal_thresholds_preserved, true);
    assert.equal(plan.render_executed, false);

    const allMini = targets.resolveFrameSelection(targets.getTargetDefinition(REPO_ROOT, 'mini_periscope'), {
      frameSet: 'representative',
    });
    assert.equal(allMini.frames.length, 36);
    assert.deepEqual(allMini.frames.slice(0, 6), [18, 19, 20, 21, 22, 23]);
    assert.throws(
      () => targets.validateFrames(targets.getTargetDefinition(REPO_ROOT, 'studio'), [1800], 'custom'),
      (error) => error.code === 'invalid_frame_selection',
    );
    const subqTier2 = targets.resolveFrameSelection(targets.getTargetDefinition(REPO_ROOT, 'subq'), {
      frameSet: 'tier2',
    });
    assert.ok(subqTier2.frames.length >= 48);
    assert.ok(subqTier2.frames.includes(2));
    assert.ok(subqTier2.frames.includes(107));
    const projectorFrames = targets.resolveFrameSelection(targets.getTargetDefinition(REPO_ROOT, 'projector'), {
      frameSet: 'representative',
    });
    assert.deepEqual(projectorFrames.frames, [84, 259, 416, 536, 652, 792, 997, 1235, 1445]);
    for (const heavy of [259, 997, 1235]) assert.ok(projectorFrames.frames.includes(heavy));
  });

  test('dry-run never invokes renderer, Remotion, or Chromium and reports planned tasks', () => {
    let rendererFactoryCalls = 0;
    const throwingFactory = () => {
      rendererFactoryCalls += 1;
      throw new Error('real renderer must not be invoked during dry-run');
    };
    const report = runner.executeDryRun(
      REPO_ROOT,
      {
        candidateIds: ['studio-static-backdrop'],
        targetIds: ['studio'],
        frameSet: 'quick',
        workDir: path.join(os.tmpdir(), 'stage743-dry-work-never-created'),
        runId: 'dry-test',
      },
      { rendererFactory: throwingFactory },
    );
    assert.equal(rendererFactoryCalls, 0);
    assert.equal(report.mode, 'dry-run');
    assert.equal(report.summary.status, 'pass');
    assert.equal(report.summary.real_render_invoked, false);
    assert.equal(report.dry_run.real_render_invoked, false);
    assert.equal(report.dry_run.remotion_invoked, false);
    assert.equal(report.dry_run.chromium_invoked, false);
    assert.equal(report.dry_run.thermal_guard, 'not_started_dry_run');
    assert.equal(report.dry_run.planned_frame_render_tasks, 45);
    assert.equal(report.plan.totals.pixel_frame_renders, 15);
    assert.equal(report.plan.totals.performance_frame_renders, 30);
    assert.equal(fs.existsSync(report.dry_run.planned_run_root), false);
    assert.ok(report.plan.candidates[0].scheduled_targets.every((item) => item.wiring_required === true));
    const markdown = reportModule.renderMarkdownReport(report);
    assert.match(markdown, /## Dry-run/);
    assert.match(markdown, /Real rendering invoked: \*\*false\*\*/);
  });

  test('offline compare mode, report generation, and CLI usage examples', () => {
    const temp = tempDir('stage743-compare-');
    try {
      const width = 4;
      const height = 4;
      const baselineDir = path.join(temp, 'baseline');
      const repeatDir = path.join(temp, 'baseline-repeat');
      const candidateDir = path.join(temp, 'candidate');
      const frame = makeFrame(width, height, 30);
      const changed = Buffer.from(frame);
      changed[1] = 100;
      pixel.writeFrameSetManifest({
        outputDir: baselineDir,
        frames: [{ frame: 0, buffer: frame }],
        width,
        height,
      });
      pixel.writeFrameSetManifest({
        outputDir: repeatDir,
        frames: [{ frame: 0, buffer: frame }],
        width,
        height,
      });
      pixel.writeFrameSetManifest({
        outputDir: candidateDir,
        frames: [{ frame: 0, buffer: changed }],
        width,
        height,
      });
      const passingRepeat = runner.executeCompare(REPO_ROOT, {
        baselineDir,
        candidateDir,
        baselineRepeatDir: repeatDir,
        metrics: { ssim: true, psnr: true, mae: true },
      });
      assert.equal(passingRepeat.mode, 'compare');
      assert.equal(passingRepeat.summary.status, 'fail');
      assert.equal(passingRepeat.summary.error_code, 'pixel_difference');
      assert.equal(passingRepeat.compare.differing_pixels_total, 1);
      assert.equal(passingRepeat.compare.max_channel_difference, 70);

      const failingRepeatDir = path.join(temp, 'baseline-repeat-different');
      pixel.writeFrameSetManifest({
        outputDir: failingRepeatDir,
        frames: [{ frame: 0, buffer: makeFrame(width, height, 31) }],
        width,
        height,
      });
      const repeatFailure = runner.executeCompare(REPO_ROOT, {
        baselineDir,
        candidateDir,
        baselineRepeatDir: failingRepeatDir,
      });
      assert.equal(repeatFailure.summary.status, 'fail');
      assert.equal(repeatFailure.summary.error_code, 'baseline_not_repeatable');
      assert.equal(repeatFailure.compare.candidate_compared, false);

      const identicalDir = path.join(temp, 'identical');
      pixel.writeFrameSetManifest({
        outputDir: identicalDir,
        frames: [{ frame: 0, buffer: frame }],
        width,
        height,
      });
      const identical = runner.executeCompare(REPO_ROOT, {
        baselineDir,
        candidateDir: identicalDir,
        outJson: path.join(temp, 'report.json'),
        outMd: path.join(temp, 'report.md'),
      });
      assert.equal(identical.summary.status, 'pass');
      assert.equal(fs.existsSync(path.join(temp, 'report.json')), true);
      assert.equal(fs.existsSync(path.join(temp, 'report.md')), true);
      const reportText = fs.readFileSync(path.join(temp, 'report.md'), 'utf8');
      assert.match(reportText, /Automated Visual & Performance Validation Report/);
      assert.match(reportText, /Offline comparison/);
      assert.match(reportText, /Limitations/);

      const aggregated = runner.executeReport(REPO_ROOT, {
        input: [path.join(temp, 'report.json')],
        outMd: path.join(temp, 'aggregated.md'),
      });
      assert.equal(aggregated.mode, 'report');
      assert.ok(fs.existsSync(path.join(temp, 'aggregated.md')));
      const planReport = runner.executePlan(REPO_ROOT, {
        candidateIds: ['studio-static-backdrop'],
        targetIds: ['studio'],
        frameSet: 'quick',
        metrics: { ssim: true, psnr: true, mae: true },
      });
      assert.equal(planReport.mode, 'plan');
      assert.equal(planReport.summary.real_render_invoked, false);
      assert.match(reportModule.renderMarkdownReport(planReport), /Validation plan/);
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });

  await testAsync('CLI main dispatches non-render modes and rejects unknown modes', async () => {
    const temp = tempDir('stage743-cli-');
    try {
      const outJson = path.join(temp, 'plan.json');
      const outMd = path.join(temp, 'plan.md');
      const report = await cli.main([
        'dry-run',
        '--candidate',
        'studio-static-backdrop',
        '--target',
        'studio',
        '--frame-set',
        'quick',
        '--out-json',
        outJson,
        '--out-md',
        outMd,
      ]);
      assert.equal(report.mode, 'dry-run');
      assert.equal(report.summary.real_render_invoked, false);
      assert.equal(fs.existsSync(outJson), true);
      assert.equal(fs.existsSync(outMd), true);
      await assert.rejects(
        cli.main(['render-all']),
        (error) => error.code === 'unknown_mode',
      );
      await assert.rejects(
        cli.main(['validate', '--candidate', 'studio-static-backdrop', '--no-thermal']),
        (error) => error.code === 'thermal_policy_violation',
      );
      const unwiredRoot = path.join(temp, 'unwired');
      const unwiredReport = await runner.executeValidate(
        REPO_ROOT,
        {
          candidateIds: ['studio-static-backdrop'],
          targetIds: ['studio'],
          frameSet: 'quick',
          workDir: unwiredRoot,
          runId: 'unwired-check',
        },
        {},
      );
      assert.equal(unwiredReport.summary.status, 'fail');
      assert.equal(unwiredReport.summary.error_code, 'candidate_not_wired');
      assert.equal(unwiredReport.results[0].error, 'candidate_not_wired');
      assert.equal(fs.existsSync(path.join(unwiredRoot, 'runs', 'unwired-check', 'workspaces')), false);
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });

  process.stdout.write(`validation-harness tests passed (${passed} tests)\n`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
