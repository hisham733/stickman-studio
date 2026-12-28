'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const batch = require(path.join(__dirname, '..', 'scripts', 'batch-stills.cjs'));

function rmrf(directory) {
  try {
    fs.rmSync(directory, { recursive: true, force: true });
  } catch (_) {
    // best effort
  }
}

function writeJson(filePath, payload) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(payload));
}

function makeOptions(tmpRoot, jobs, extra = {}) {
  const propsPath = path.join(tmpRoot, 'props.json');
  writeJson(propsPath, { production: { id: 'demo', width: 64, height: 96, shots: [] } });
  return {
    entry_point: path.join(tmpRoot, 'entry', 'src', 'index.ts'),
    root_dir: path.join(tmpRoot, 'entry'),
    entry_root: path.join(tmpRoot, 'entry'),
    props_path: propsPath,
    composition_id: 'StudioPreview',
    cache_dir: path.join(tmpRoot, 'cache'),
    jobs,
    ...extra,
  };
}

function makeJob(tmpRoot, frame, extra = {}) {
  return {
    job_id: `job-${frame}${extra.suffix || ''}`,
    frame,
    output_path: path.join(tmpRoot, 'out', `frame-${frame}${extra.suffix || ''}.png`),
    image_format: 'png',
    expected_width: 64,
    expected_height: 96,
    ...extra,
  };
}

function fakePrepare(state, result = {}) {
  return async (options, deps) => {
    state.prepareCalls += 1;
    state.prepareOptions.push(options);
    return {
      ok: true,
      available: true,
      cache_hit: false,
      reason: 'miss',
      serve_url: path.join(state.tmp, 'prepared-bundle'),
      metrics: {
        lookup_ms: 1,
        verification_ms: 2,
        build_ms: 5,
        bytes_read: 7,
        bytes_written: 11,
        cache_hit: false,
        reason: 'miss',
      },
      ...result,
    };
  };
}

function makeFakeDeps(tmpRoot, behavior = {}) {
  const state = {
    tmp: tmpRoot,
    prepareCalls: 0,
    prepareOptions: [],
    ephemeralCalls: 0,
    ephemeralCleanup: 0,
    openBrowserCalls: 0,
    closeBrowserCalls: 0,
    selectCalls: 0,
    selectInputs: [],
    renderCalls: [],
    active: 0,
    maxActive: 0,
    cancelRequests: 0,
    cancelUnregistered: false,
    requestCancel: null,
  };
  const renderer = {
    openBrowser: async () => {
      state.openBrowserCalls += 1;
      if (behavior.openError) throw new Error('browser open failed');
      return {
        id: 'browser-1',
        close: async () => {
          state.closeBrowserCalls += 1;
          if (behavior.closeError) throw new Error('close failed');
        },
      };
    },
    makeCancelSignal: () => ({
      cancelSignal: () => {},
      cancel: () => {
        state.cancelRequests += 1;
      },
    }),
    selectComposition: async (options) => {
      state.selectCalls += 1;
      state.selectInputs.push(options.inputProps);
      if (behavior.selectError) throw new Error('select failed');
      return {
        id: options.id,
        width: 64,
        height: 96,
        fps: 30,
        durationInFrames: 10,
        props: options.inputProps,
      };
    },
    renderStill: async (options) => {
      state.renderCalls.push(options.frame);
      state.active += 1;
      state.maxActive = Math.max(state.maxActive, state.active);
      try {
        if (behavior.delayMs) {
          await new Promise((resolve) => setTimeout(resolve, behavior.delayMs));
        }
        if (behavior.failFrames && behavior.failFrames.includes(options.frame)) {
          fs.mkdirSync(path.dirname(options.output), { recursive: true });
          fs.writeFileSync(options.output, 'partial');
          throw new Error(`injected failure for frame ${options.frame}`);
        }
        if (behavior.cancelOnFrame === options.frame && state.requestCancel) {
          fs.mkdirSync(path.dirname(options.output), { recursive: true });
          fs.writeFileSync(options.output, 'cancelled-partial');
          state.requestCancel();
          return;
        }
        fs.mkdirSync(path.dirname(options.output), { recursive: true });
        fs.writeFileSync(options.output, `frame-${options.frame}`);
      } finally {
        state.active -= 1;
      }
    },
  };
  const deps = {
    loadRemotion: () => ({
      renderer,
      bundler: { bundle: async () => path.join(tmpRoot, 'direct') },
    }),
    prepareBundle: fakePrepare(state, behavior.prepareResult || {}),
    buildEphemeralBundle: async () => {
      state.ephemeralCalls += 1;
      return {
        ok: true,
        serve_url: path.join(tmpRoot, 'ephemeral-bundle'),
        build_ms: 9,
        cleanup: () => {
          state.ephemeralCleanup += 1;
        },
      };
    },
    registerCancel: (callback) => {
      state.requestCancel = callback;
      return () => {
        state.cancelUnregistered = true;
      };
    },
  };
  if (behavior.openBrowser) deps.openBrowser = behavior.openBrowser;
  return { deps, state };
}

async function testEmptyJobsNoBundleOrBrowser() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'batch-stills-empty-'));
  try {
    const { deps, state } = makeFakeDeps(tmpRoot);
    const result = await batch.runBatch(makeOptions(tmpRoot, [], { props_path: null }), deps);
    assert.equal(result.ok, true);
    assert.equal(result.metrics.total_requested_frames, 0);
    assert.equal(result.metrics.bundle_cache_hit, false);
    assert.equal(result.metrics.browser_launch_count, 0);
    assert.equal(state.prepareCalls, 0);
    assert.equal(state.openBrowserCalls, 0);
    assert.equal(state.selectCalls, 0);
    assert.equal(state.renderCalls.length, 0);
  } finally {
    rmrf(tmpRoot);
  }
}

async function testOneBundleOneBrowserOneSelectionManyFrames() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'batch-stills-shared-'));
  try {
    const jobs = [1, 5, 8].map((frame) => makeJob(tmpRoot, frame));
    const { deps, state } = makeFakeDeps(tmpRoot);
    const result = await batch.runBatch(makeOptions(tmpRoot, jobs), deps);
    assert.equal(result.ok, true);
    assert.equal(state.prepareCalls, 1);
    assert.equal(state.ephemeralCalls, 0);
    assert.equal(state.openBrowserCalls, 1);
    assert.equal(state.closeBrowserCalls, 1);
    assert.equal(state.selectCalls, 1);
    assert.deepEqual(state.renderCalls.sort((a, b) => a - b), [1, 5, 8]);
    for (const job of jobs) {
      assert.equal(fs.readFileSync(job.output_path, 'utf8'), `frame-${job.frame}`);
    }
    assert.equal(result.metrics.total_requested_frames, 3);
    assert.equal(result.metrics.rendered_frames, 3);
    assert.equal(result.metrics.failed_frames, 0);
    assert.equal(result.metrics.cancelled_frames, 0);
    assert.equal(result.metrics.browser_launch_count, 1);
    assert.equal(result.metrics.composition_selection_count, 1);
    assert.ok(result.metrics.browser_startup_ms >= 0);
    assert.ok(result.metrics.composition_selection_ms >= 0);
    assert.ok(result.metrics.cleanup_ms >= 0);
    assert.equal(result.metrics.bundle_cache_reason, 'miss');
    assert.equal(result.metrics.estimated_savings_ms, null);
    assert.equal(result.metrics.cache_bytes_read, 7);
    assert.equal(result.metrics.cache_bytes_written, 11);
  } finally {
    rmrf(tmpRoot);
  }
}

async function testDifferentPropsRequireReselection() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'batch-stills-props-'));
  try {
    const jobs = [
      makeJob(tmpRoot, 1, { input_props: { production: { id: 'a' } } }),
      makeJob(tmpRoot, 2, { input_props: { production: { id: 'a' } } }),
      makeJob(tmpRoot, 3, { input_props: { production: { id: 'b' } } }),
    ];
    const { deps, state } = makeFakeDeps(tmpRoot);
    const result = await batch.runBatch(makeOptions(tmpRoot, jobs), deps);
    assert.equal(result.ok, true);
    assert.equal(state.openBrowserCalls, 1);
    assert.equal(state.prepareCalls, 1);
    assert.equal(state.selectCalls, 2, 'one selection per compatible props group');
    assert.equal(state.renderCalls.length, 3);
    assert.equal(result.metrics.composition_selection_count, 2);
    assert.equal(result.metrics.composition_selection_reuse_count, 1);
  } finally {
    rmrf(tmpRoot);
  }
}

async function testIndividualFailureIsolationAndCleanup() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'batch-stills-failure-'));
  try {
    const jobs = [1, 5, 8].map((frame) => makeJob(tmpRoot, frame));
    const { deps, state } = makeFakeDeps(tmpRoot, { failFrames: [5] });
    const result = await batch.runBatch(makeOptions(tmpRoot, jobs), deps);
    assert.equal(result.ok, false);
    assert.equal(state.openBrowserCalls, 1);
    assert.equal(state.closeBrowserCalls, 1);
    assert.equal(state.renderCalls.length, 3);
    assert.equal(fs.existsSync(jobs[0].output_path), true);
    assert.equal(fs.existsSync(jobs[1].output_path), false, 'failed partial output removed');
    assert.equal(fs.existsSync(jobs[2].output_path), true);
    const statuses = Object.fromEntries(result.jobs.map((item) => [item.job_id, item.status]));
    assert.equal(statuses[jobs[0].job_id], 'rendered');
    assert.equal(statuses[jobs[1].job_id], 'failed');
    assert.equal(statuses[jobs[2].job_id], 'rendered');
    assert.equal(result.metrics.rendered_frames, 2);
    assert.equal(result.metrics.failed_frames, 1);
  } finally {
    rmrf(tmpRoot);
  }
}

async function testCancellationClosesBrowserAndStopsFurtherFrames() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'batch-stills-cancel-'));
  try {
    const jobs = [1, 5].map((frame) => makeJob(tmpRoot, frame));
    const { deps, state } = makeFakeDeps(tmpRoot, { cancelOnFrame: 1 });
    const result = await batch.runBatch(makeOptions(tmpRoot, jobs), deps);
    assert.equal(result.ok, false);
    assert.equal(state.cancelRequests >= 1, true);
    assert.equal(state.closeBrowserCalls, 1);
    assert.equal(state.cancelUnregistered, true);
    assert.deepEqual(state.renderCalls, [1], 'queued frame must not render after cancellation');
    assert.equal(fs.existsSync(jobs[0].output_path), false, 'cancelled partial cleaned');
    assert.equal(fs.existsSync(jobs[1].output_path), false);
    assert.equal(result.metrics.cancelled_frames, 2);
  } finally {
    rmrf(tmpRoot);
  }
}

async function testSelectionFailureStillClosesBrowser() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'batch-stills-select-fail-'));
  try {
    const jobs = [1, 5].map((frame) => makeJob(tmpRoot, frame));
    const { deps, state } = makeFakeDeps(tmpRoot, { selectError: true });
    const result = await batch.runBatch(makeOptions(tmpRoot, jobs), deps);
    assert.equal(result.ok, false);
    assert.equal(state.openBrowserCalls, 1);
    assert.equal(state.closeBrowserCalls, 1);
    assert.equal(state.renderCalls.length, 0);
    assert.equal(result.metrics.failed_frames, 2);
  } finally {
    rmrf(tmpRoot);
  }
}

async function testFrameConcurrencyBound() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'batch-stills-concurrency-'));
  try {
    const jobs = [1, 2, 3, 4].map((frame) => makeJob(tmpRoot, frame));
    const { deps, state } = makeFakeDeps(tmpRoot, { delayMs: 25 });
    const result = await batch.runBatch(
      makeOptions(tmpRoot, jobs, { frame_concurrency: 2 }),
      deps
    );
    assert.equal(result.ok, true);
    assert.equal(state.openBrowserCalls, 1);
    assert.equal(state.maxActive, 2, 'browser page concurrency must respect selected limit');
    assert.equal(state.renderCalls.length, 4);
  } finally {
    rmrf(tmpRoot);
  }
}

async function testCacheDisabledAndFallbackUseOneEphemeralBundle() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'batch-stills-disabled-'));
  try {
    const jobs = [1, 5].map((frame) => makeJob(tmpRoot, frame));
    const { deps, state } = makeFakeDeps(tmpRoot);
    const disabled = await batch.runBatch(
      makeOptions(tmpRoot, jobs, { disable_cache: true }),
      deps
    );
    assert.equal(disabled.ok, true);
    assert.equal(state.prepareCalls, 0);
    assert.equal(state.ephemeralCalls, 1);
    assert.equal(state.ephemeralCleanup, 1);
    assert.equal(state.openBrowserCalls, 1);
    assert.equal(disabled.metrics.bundle_cache_reason, 'cache_disabled');
    assert.ok(disabled.metrics.bundle_build_ms >= 0);

    const fallbackState = makeFakeDeps(tmpRoot, {
      prepareResult: { ok: false, available: false, cache_hit: false, reason: 'corrupt_artifact' },
    });
    const fallback = await batch.runBatch(
      makeOptions(tmpRoot, [makeJob(tmpRoot, 9, { suffix: '-fb' })]),
      fallbackState.deps
    );
    assert.equal(fallback.ok, true);
    assert.equal(fallbackState.state.prepareCalls, 1);
    assert.equal(fallbackState.state.ephemeralCalls, 1);
    assert.equal(fallbackState.state.ephemeralCleanup, 1);
    assert.equal(fallbackState.state.openBrowserCalls, 1);
    assert.equal(fallback.metrics.bundle_cache_reason, 'corrupt_artifact');
  } finally {
    rmrf(tmpRoot);
  }
}

async function main() {
  await testEmptyJobsNoBundleOrBrowser();
  await testOneBundleOneBrowserOneSelectionManyFrames();
  await testDifferentPropsRequireReselection();
  await testIndividualFailureIsolationAndCleanup();
  await testCancellationClosesBrowserAndStopsFurtherFrames();
  await testSelectionFailureStillClosesBrowser();
  await testFrameConcurrencyBound();
  await testCacheDisabledAndFallbackUseOneEphemeralBundle();
  process.stdout.write('batch-stills tests passed\n');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
