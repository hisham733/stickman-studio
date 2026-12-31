#!/usr/bin/env node
'use strict';

/**
 * One-browser, one-bundle batch still renderer for Stage 3.
 *
 * The Python supervisor decides which jobs are cache misses and invokes this
 * helper only for those missing jobs. The helper prepares/reuses one
 * persistent Remotion bundle, opens one browser, selects a composition once
 * per (composition, input props, metadata dependencies) group, renders only
 * requested frames, and always closes resources in finally blocks.
 */

const fs = require('node:fs');
const path = require('node:path');
const bundleCache = require('./bundle-cache.cjs');

const RESULT_PREFIX = 'BATCH_STILLS_RESULT=';
const DEFAULT_BROWSER_CLOSE_TIMEOUT_MS = 10000;

function nowMs() {
  return Number(process.hrtime.bigint()) / 1e6;
}

function msSince(start) {
  return Math.round((nowMs() - start) * 1000) / 1000;
}

function roundMs(value) {
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 1000) / 1000;
}

function canonicalJson(value) {
  return bundleCache.canonicalJson(value);
}

function canonicalSha256(value) {
  return bundleCache.canonicalSha256(value);
}

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(path.resolve(filePath), 'utf8'));
}

function loadRemotionDefault(entryRoot) {
  const modules = path.join(entryRoot, 'node_modules');
  const renderer = require(path.join(modules, '@remotion', 'renderer'));
  const bundler = require(path.join(modules, '@remotion', 'bundler'));
  return { renderer, bundler };
}

function uniqueOutputPathsError(jobs) {
  const seen = new Set();
  for (const job of jobs) {
    const resolved = path.resolve(String(job.output_path || ''));
    if (seen.has(resolved)) {
      return `duplicate output_path for batch job: ${resolved}`;
    }
    seen.add(resolved);
  }
  return null;
}

function createMetrics() {
  return {
    measured: true,
    estimated_savings_ms: null,
    bundle_cache_hit: false,
    bundle_cache_reason: null,
    bundle_lookup_ms: 0,
    bundle_verification_ms: 0,
    bundle_build_ms: 0,
    browser_launch_count: 0,
    browser_startup_ms: 0,
    composition_selection_count: 0,
    composition_selection_ms: 0,
    composition_selection_reuse_count: 0,
    total_requested_frames: 0,
    rendered_frames: 0,
    reused_frames: 0,
    failed_frames: 0,
    cancelled_frames: 0,
    cleanup_ms: 0,
    cache_bytes_read: 0,
    cache_bytes_written: 0,
    total_ms: 0,
  };
}

function normalizeJob(job, index) {
  if (!job || typeof job !== 'object') {
    throw new Error(`batch job at index ${index} must be an object`);
  }
  if (!job.job_id || typeof job.job_id !== 'string') {
    throw new Error(`batch job at index ${index} requires job_id`);
  }
  const frame = Number(job.frame);
  if (!Number.isInteger(frame) || frame < 0) {
    throw new Error(`batch job ${job.job_id} has invalid frame`);
  }
  if (!job.output_path || typeof job.output_path !== 'string') {
    throw new Error(`batch job ${job.job_id} requires output_path`);
  }
  const imageFormat = String(job.image_format || 'png');
  if (!['png', 'jpeg', 'webp'].includes(imageFormat)) {
    throw new Error(`batch job ${job.job_id} has unsupported image_format ${imageFormat}`);
  }
  return {
    job_id: job.job_id,
    frame,
    output_path: path.resolve(job.output_path),
    image_format: imageFormat,
    composition_id: job.composition_id ? String(job.composition_id) : null,
    props_path: job.props_path ? path.resolve(job.props_path) : null,
    input_props: job.input_props && typeof job.input_props === 'object' ? job.input_props : null,
    metadata_dependencies: job.metadata_dependencies === undefined ? null : job.metadata_dependencies,
  };
}

function jobInputProps(job, options, defaultPropsCache) {
  if (job.input_props) return job.input_props;
  if (job.props_path) return readJsonFile(job.props_path);
  if (options.input_props && typeof options.input_props === 'object') return options.input_props;
  if (options.props_path) {
    const key = path.resolve(options.props_path);
    if (!defaultPropsCache.has(key)) defaultPropsCache.set(key, readJsonFile(key));
    return defaultPropsCache.get(key);
  }
  return {};
}

function jobSelectionDescriptor(job, options, defaultProps) {
  const inputProps = jobInputProps(job, options, defaultProps);
  const compositionId = job.composition_id || String(options.composition_id || options.compositionId || '');
  if (!compositionId) {
    throw new Error(`batch job ${job.job_id} requires composition_id`);
  }
  const metadataDependencies = job.metadata_dependencies !== null ? job.metadata_dependencies : options.metadata_dependencies || null;
  const key = canonicalSha256({
    schema_version: '1.0',
    composition_id: compositionId,
    input_props: inputProps,
    metadata_dependencies: metadataDependencies,
  });
  return { key, compositionId, inputProps, metadataDependencies };
}

async function mapWithConcurrency(items, limit, worker, isCancelled) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const width = Math.max(1, Math.min(Number(limit) || 1, items.length));
  async function runWorker() {
    for (;;) {
      const current = nextIndex;
      nextIndex += 1;
      if (current >= items.length) return;
      results[current] = await worker(items[current], current);
    }
  }
  await Promise.all(Array.from({ length: width }, () => runWorker()));
  return results;
}

async function closeBrowserSafely(browser, deps) {
  if (!browser) return { ok: true };
  try {
    if (typeof deps.closeBrowser === 'function') {
      await deps.closeBrowser(browser);
    } else if (typeof browser.close === 'function') {
      await browser.close({ silent: true });
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: String((error && error.message) || error) };
  }
}

async function runBatch(options = {}, deps = {}) {
  const metrics = createMetrics();
  const started = nowMs();
  let jobs = [];
  try {
    const rawJobs = Array.isArray(options.jobs) ? options.jobs : [];
    jobs = rawJobs.map((job, index) => normalizeJob(job, index));
  } catch (error) {
    metrics.total_ms = msSince(started);
    return {
      ok: false,
      error: String((error && error.message) || error),
      metrics,
      jobs: [],
    };
  }
  metrics.total_requested_frames = jobs.length;
  if (jobs.length === 0) {
    metrics.total_ms = msSince(started);
    return { ok: true, metrics, jobs: [] };
  }
  const duplicateError = uniqueOutputPathsError(jobs);
  if (duplicateError) {
    metrics.failed_frames = jobs.length;
    metrics.total_ms = msSince(started);
    return {
      ok: false,
      error: duplicateError,
      metrics,
      jobs: jobs.map((job) => ({
        job_id: job.job_id,
        status: 'failed',
        error: duplicateError,
      })),
    };
  }

  const entryPoint = options.entry_point || options.entryPoint;
  const rootDir = options.root_dir || options.rootDir;
  if (!entryPoint || !rootDir) {
    const error = 'entry_point and root_dir are required';
    metrics.failed_frames = jobs.length;
    metrics.total_ms = msSince(started);
    return {
      ok: false,
      error,
      metrics,
      jobs: jobs.map((job) => ({ job_id: job.job_id, status: 'failed', error })),
    };
  }
  const entryRoot = options.entry_root || options.entryRoot || rootDir;
  const browserExecutable = options.browser_executable || options.browserExecutable || null;
  const chromiumOptions = options.chromium_options || options.chromiumOptions || {};
  const disableCache = Boolean(options.disable_cache || options.disableCache);
  const frameConcurrency = Math.max(1, Number(options.frame_concurrency || options.frameConcurrency || 1));

  const cancelState = { cancelled: false, cancelSignal: null, listeners: new Set() };
  const requestCancel = () => {
    if (cancelState.cancelled) return;
    cancelState.cancelled = true;
    try {
      if (cancelState.cancelSignal && typeof cancelState.cancelSignal.cancel === 'function') {
        cancelState.cancelSignal.cancel();
      }
    } catch (_) {
      // cancellation is best effort
    }
    for (const listener of cancelState.listeners) {
      try {
        listener();
      } catch (_) {
        // listener failure must not block cleanup
      }
    }
  };
  let unregisterCancel = null;
  if (deps.cancelController) {
    if (typeof deps.cancelController.onCancel === 'function') {
      const listener = () => requestCancel();
      if (deps.cancelController.aborted) requestCancel();
      else deps.cancelController.onCancel(listener);
    }
  } else if (typeof deps.registerCancel === 'function') {
    unregisterCancel = deps.registerCancel(requestCancel);
  }

  const jobReports = new Map(
    jobs.map((job) => [job.job_id, { job_id: job.job_id, status: 'pending', error: null, elapsed_ms: 0 }])
  );
  let browser = null;
  let ephemeralBundle = null;
  let serveUrl = null;
  const defaultPropsCache = new Map();

  try {
    const remotion = (deps.loadRemotion || loadRemotionDefault)(entryRoot);
    const renderer = deps.renderer || (remotion && remotion.renderer);
    const bundler = deps.bundler || (remotion && remotion.bundler);
    if (!renderer) {
      throw new Error('Remotion renderer module is unavailable');
    }

    // Prepare or reuse one bundle for the batch.
    if (!cancelState.cancelled) {
      const bundleInput = {
        entryPoint: path.resolve(entryPoint),
        rootDir: path.resolve(rootDir),
        publicDir: options.public_dir === undefined ? options.publicDir : options.public_dir,
        cacheDir: options.cache_dir || options.cacheDir,
        nodeModulesRoot: options.node_modules_root || options.nodeModulesRoot,
        projectRoot: options.project_root || options.projectRoot,
        externalSources: options.external_sources || options.externalSources || [],
        disableCache,
        buildOptions: options.build_options || options.buildOptions || null,
      };
      let prepared = null;
      if (!disableCache) {
        const prepare = deps.prepareBundle || bundleCache.prepareBundle;
        prepared = await prepare(bundleInput, {
          bundler,
          loadBuildConfig: deps.loadBuildConfig,
          bundle: deps.bundle,
        });
        const preparedMetrics = prepared && prepared.metrics ? prepared.metrics : {};
        metrics.bundle_cache_hit = Boolean(prepared && prepared.cache_hit);
        metrics.bundle_cache_reason = prepared ? prepared.reason : 'bundle_prepare_failed';
        metrics.bundle_lookup_ms = roundMs(preparedMetrics.lookup_ms || 0) || 0;
        metrics.bundle_verification_ms = roundMs(preparedMetrics.verification_ms || 0) || 0;
        metrics.bundle_build_ms = roundMs(preparedMetrics.build_ms || 0) || 0;
        metrics.cache_bytes_read += Number(preparedMetrics.bytes_read || 0);
        metrics.cache_bytes_written += Number(preparedMetrics.bytes_written || 0);
      } else {
        metrics.bundle_cache_reason = 'cache_disabled';
      }
      if (prepared && prepared.ok && prepared.available && prepared.serve_url) {
        serveUrl = prepared.serve_url;
      } else {
        const buildEphemeral = deps.buildEphemeralBundle || bundleCache.buildEphemeralBundle;
        ephemeralBundle = await buildEphemeral(bundleInput, {
          bundler,
          loadBuildConfig: deps.loadBuildConfig,
          bundle: deps.bundle,
        });
        metrics.bundle_build_ms += Number(ephemeralBundle.build_ms || 0);
        serveUrl = ephemeralBundle.serve_url;
      }
    }

    if (!cancelState.cancelled) {
      const openBrowser = deps.openBrowser || (renderer && renderer.openBrowser);
      if (typeof openBrowser !== 'function') {
        throw new Error('Remotion openBrowser is unavailable');
      }
      const browserStarted = nowMs();
      metrics.browser_launch_count = 1;
      const openOptions = { logLevel: 'error', chromiumOptions };
      if (browserExecutable) openOptions.browserExecutable = browserExecutable;
      browser = await openBrowser('chrome', openOptions);
      metrics.browser_startup_ms = msSince(browserStarted);
      if (chromiumOptions.gl === 'angle') {
        const raw = await browser.connection.send('SystemInfo.getInfo');
        const info = raw.value || raw;
        metrics.gl_renderer = info.gpu?.auxAttributes?.glRenderer || null;
      }
    }

    if (cancelState.cancelled) {
      for (const job of jobs) {
        jobReports.set(job.job_id, {
          job_id: job.job_id,
          status: 'cancelled',
          error: 'cancelled before rendering',
          elapsed_ms: 0,
        });
      }
      metrics.cancelled_frames = jobs.length;
      return { ok: false, metrics, jobs: Array.from(jobReports.values()) };
    }

    const rendererCancel =
      renderer && typeof renderer.makeCancelSignal === 'function' ? renderer.makeCancelSignal() : null;
    if (rendererCancel && typeof rendererCancel === 'object' && rendererCancel.cancelSignal) {
      cancelState.cancelSignal = rendererCancel;
    }

    // Group jobs by selection inputs; selection is reused only within a group.
    const groups = new Map();
    for (const job of jobs) {
      let descriptor;
      try {
        descriptor = jobSelectionDescriptor(job, options, defaultPropsCache);
      } catch (error) {
        jobReports.set(job.job_id, {
          job_id: job.job_id,
          status: 'failed',
          error: String((error && error.message) || error),
          elapsed_ms: 0,
        });
        continue;
      }
      const groupKey = descriptor.key;
      if (!groups.has(groupKey)) {
        groups.set(groupKey, {
          key: groupKey,
          compositionId: descriptor.compositionId,
          inputProps: descriptor.inputProps,
          jobs: [],
          composition: null,
        });
      }
      groups.get(groupKey).jobs.push(job);
    }

    for (const group of groups.values()) {
      if (cancelState.cancelled) {
        for (const job of group.jobs) {
          if (jobReports.get(job.job_id).status === 'pending') {
            jobReports.set(job.job_id, {
              job_id: job.job_id,
              status: 'cancelled',
              error: 'cancelled before composition selection',
              elapsed_ms: 0,
            });
          }
        }
        continue;
      }
      if (!group.composition) {
        const selectStarted = nowMs();
        try {
          metrics.composition_selection_count += 1;
          group.composition = await renderer.selectComposition({
            serveUrl,
            puppeteerInstance: browser,
            id: group.compositionId,
            chromiumOptions,
            inputProps: group.inputProps,
            logLevel: 'error',
          });
        } catch (error) {
          metrics.composition_selection_ms += msSince(selectStarted);
          const message = String((error && error.message) || error);
          for (const job of group.jobs) {
            jobReports.set(job.job_id, {
              job_id: job.job_id,
              status: cancelState.cancelled ? 'cancelled' : 'failed',
              error: message,
              elapsed_ms: 0,
            });
          }
          continue;
        }
        metrics.composition_selection_ms += msSince(selectStarted);
        metrics.composition_selection_reuse_count += Math.max(0, group.jobs.length - 1);
      } else {
        metrics.composition_selection_reuse_count += 1;
      }

      const renderJob = async (job) => {
        const report = jobReports.get(job.job_id);
        if (report.status !== 'pending') return;
        if (cancelState.cancelled) {
          jobReports.set(job.job_id, {
            job_id: job.job_id,
            status: 'cancelled',
            error: 'cancelled before frame render',
            elapsed_ms: 0,
          });
          return;
        }
        const jobStarted = nowMs();
        try {
          const renderOptions = {
            serveUrl,
            puppeteerInstance: browser,
            composition: group.composition,
            chromiumOptions,
            inputProps: group.inputProps,
            imageFormat: job.image_format,
            frame: job.frame,
            output: job.output_path,
            overwrite: true,
            logLevel: 'error',
          };
          if (cancelState.cancelSignal && cancelState.cancelSignal.cancelSignal) {
            renderOptions.cancelSignal = cancelState.cancelSignal.cancelSignal;
          }
          await renderer.renderStill(renderOptions);
          if (cancelState.cancelled) {
            try {
              fs.rmSync(job.output_path, { force: true });
            } catch (_) {
              // best effort cleanup
            }
            jobReports.set(job.job_id, {
              job_id: job.job_id,
              status: 'cancelled',
              error: 'cancelled',
              elapsed_ms: msSince(jobStarted),
            });
            return;
          }
          if (!fs.existsSync(job.output_path) || fs.statSync(job.output_path).size <= 0) {
            jobReports.set(job.job_id, {
              job_id: job.job_id,
              status: 'failed',
              error: `renderer did not produce a non-empty still: ${job.output_path}`,
              elapsed_ms: msSince(jobStarted),
            });
            return;
          }
          jobReports.set(job.job_id, {
            job_id: job.job_id,
            status: 'rendered',
            error: null,
            elapsed_ms: msSince(jobStarted),
          });
        } catch (error) {
          try {
            fs.rmSync(job.output_path, { force: true });
          } catch (_) {
            // best effort cleanup
          }
          const message = String((error && error.message) || error);
          const cancelled =
            cancelState.cancelled ||
            (error && ['render_cancelled', 'render_aborted'].includes(error.code));
          jobReports.set(job.job_id, {
            job_id: job.job_id,
            status: cancelled ? 'cancelled' : 'failed',
            error: message,
            elapsed_ms: msSince(jobStarted),
          });
        }
      };

      await mapWithConcurrency(
        group.jobs,
        frameConcurrency,
        renderJob,
        () => cancelState.cancelled
      );
    }
  } catch (error) {
    const message = String((error && error.message) || error);
    for (const job of jobs) {
      const report = jobReports.get(job.job_id);
      if (!report || report.status === 'pending' || report.status === 'rendered') continue;
      jobReports.set(job.job_id, {
        job_id: job.job_id,
        status: cancelState.cancelled ? 'cancelled' : 'failed',
        error: message,
        elapsed_ms: report.elapsed_ms || 0,
      });
    }
    for (const job of jobs) {
      const report = jobReports.get(job.job_id);
      if (!report || report.status === 'pending') {
        jobReports.set(job.job_id, {
          job_id: job.job_id,
          status: cancelState.cancelled ? 'cancelled' : 'failed',
          error: message,
          elapsed_ms: 0,
        });
      }
    }
  } finally {
    const cleanupStarted = nowMs();
    if (unregisterCancel && typeof unregisterCancel === 'function') {
      try {
        unregisterCancel();
      } catch (_) {
        // best effort
      }
    }
    await closeBrowserSafely(browser, deps);
    if (ephemeralBundle && typeof ephemeralBundle.cleanup === 'function') {
      try {
        ephemeralBundle.cleanup();
      } catch (_) {
        // best effort
      }
    }
    metrics.cleanup_ms = msSince(cleanupStarted);
  }

  const reports = jobs.map((job) => {
    const report = jobReports.get(job.job_id) || {
      job_id: job.job_id,
      status: 'failed',
      error: 'missing job result',
      elapsed_ms: 0,
    };
    return report;
  });
  metrics.rendered_frames = reports.filter((item) => item.status === 'rendered').length;
  metrics.failed_frames = reports.filter((item) => item.status === 'failed').length;
  metrics.cancelled_frames = reports.filter((item) => item.status === 'cancelled').length;
  metrics.total_ms = msSince(started);
  return {
    ok: metrics.failed_frames === 0 && metrics.cancelled_frames === 0,
    metrics,
    jobs: reports,
  };
}

function parseCliArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (!item.startsWith('--')) continue;
    const equals = item.indexOf('=');
    if (equals >= 0) {
      args[item.slice(2, equals)] = item.slice(equals + 1);
    } else {
      const next = argv[index + 1];
      if (next !== undefined && !next.startsWith('--')) {
        args[item.slice(2)] = next;
        index += 1;
      } else {
        args[item.slice(2)] = true;
      }
    }
  }
  return args;
}

async function main(argv) {
  const args = parseCliArgs(argv);
  const inputPath = args.input;
  if (!inputPath) {
    throw new Error('--input=<path> is required');
  }
  const options = JSON.parse(fs.readFileSync(path.resolve(String(inputPath)), 'utf8'));
  const signalController = {
    aborted: false,
    listeners: new Set(),
    onCancel(listener) {
      this.listeners.add(listener);
    },
    abort() {
      if (this.aborted) return;
      this.aborted = true;
      for (const listener of this.listeners) {
        try {
          listener();
        } catch (_) {
          // ignore
        }
      }
    },
  };
  const onSignal = () => signalController.abort();
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);
  try {
    const result = await runBatch(options, { cancelController: signalController });
    process.stdout.write(`${RESULT_PREFIX}${JSON.stringify(result)}\n`);
    return result.ok ? 0 : 1;
  } finally {
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
  }
}

module.exports = {
  RESULT_PREFIX,
  runBatch,
  loadRemotionDefault,
  parseCliArgs,
};

if (require.main === module) {
  main(process.argv.slice(2))
    .then((code) => {
      process.exitCode = typeof code === 'number' ? code : 0;
    })
    .catch((error) => {
      process.stderr.write(
        `${JSON.stringify({
          ok: false,
          code: error.code || 'batch_stills_error',
          error: String((error && error.message) || error),
        })}\n`
      );
      process.exitCode = 1;
    });
}
