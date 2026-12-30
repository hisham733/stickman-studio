#!/usr/bin/env node
'use strict';

/**
 * Central graphics backend selection for Stickman Studio.
 *
 * Profiles:
 *   deterministic  SwiftShader software WebGL (default; preserves existing output/hash)
 *   fast           hardware ANGLE (prefers NVIDIA, Intel ICD fallback)
 *   auto           probe/validate hardware, respect output policy, fall back safely
 *
 * Output policies:
 *   pixel_locked   approved/final master: never use hardware unless profile is fast + draft
 *   draft          iteration/preview: hardware allowed
 *   gpu_native     WebGL2/hybrid production: hardware ANGLE WebGL2 required, no software fallback
 */

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_ENTRY_ROOT = path.resolve(__dirname, '..');
const PROFILES = Object.freeze(['deterministic', 'fast', 'auto']);
const OUTPUT_POLICIES = Object.freeze(['draft', 'pixel_locked', 'gpu_native']);
const HARDWARE_ENCODING = false;
const INTEL_ICD_PATH = '/usr/share/vulkan/icd.d/intel_icd.json';
const thermalGuard = require('./thermal-guard.cjs');
const concurrencySelector = require('./concurrency-selector.cjs');
const bundleCache = require('./bundle-cache.cjs');

function parseArgs(argv) {
  const args = {};
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const item = argv[i];
    if (item.startsWith('--')) {
      const eq = item.indexOf('=');
      if (eq >= 0) {
        args[item.slice(2, eq)] = item.slice(eq + 1);
      } else {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          args[item.slice(2)] = next;
          i += 1;
        } else {
          args[item.slice(2)] = true;
        }
      }
    } else {
      positional.push(item);
    }
  }
  return { args, positional };
}

function loadRemotion(entryRoot) {
  const nodeModules = path.join(entryRoot, 'node_modules');
  const renderer = require(path.join(nodeModules, '@remotion', 'renderer'));
  const bundler = require(path.join(nodeModules, '@remotion', 'bundler'));
  return { renderer, bundler };
}

function withEnv(env, fn) {
  const keys = Object.keys(env || {});
  const previous = {};
  for (const key of keys) {
    previous[key] = process.env[key];
    process.env[key] = env[key];
  }
  const restore = () => {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  };
  try {
    const result = fn();
    if (result && typeof result.then === 'function') {
      return result.finally(restore);
    }
    restore();
    return result;
  } catch (error) {
    restore();
    throw error;
  }
}

function classifyBackend(info) {
  const renderer = String(info.glRenderer || '');
  const displayType = String(info.displayType || '');
  const parts = String(info.glImplementationParts || '');
  const lower = `${renderer} ${displayType} ${parts}`.toLowerCase();
  const software =
    lower.includes('swiftshader') ||
    lower.includes('llvmpipe') ||
    lower.includes('softpipe') ||
    lower.includes('software');
  const webglOk = Boolean(info.webgl && info.webgl.webgl);
  const hardware = webglOk && !software && /angle\s*\(/i.test(renderer);
  let vendor = 'unknown';
  if (/nvidia/i.test(renderer)) vendor = 'NVIDIA';
  else if (/intel/i.test(renderer)) vendor = 'Intel';
  else if (/amd|radeon/i.test(renderer)) vendor = 'AMD';
  else if (/mesa/i.test(renderer)) vendor = 'Mesa';
  else if (software || displayType === 'ANGLE_SWIFTSHADER') vendor = 'SwiftShader';
  return {
    kind: hardware ? 'hardware' : software ? 'software' : 'none',
    hardware,
    software,
    webglOk,
    vendor,
    backend: hardware ? 'hardware-angle' : software ? 'swiftshader' : 'unavailable',
  };
}

function extractFlags(commandLine) {
  return String(commandLine || '')
    .split(/\s+/)
    .filter((token) =>
      /use-gl|use-angle|use-vulkan|ignore-gpu|enable-gpu|Vulkan|UseSkiaRenderer|swiftshader/.test(
        token
      )
    );
}

async function realProbeCandidate({ renderer, gl, env, keepBrowser }) {
  const chromiumOptions = gl ? { gl } : {};
  let browser = null;
  try {
    browser = await withEnv(env || {}, () =>
      renderer.openBrowser('chrome', { logLevel: 'error', chromiumOptions })
    );
    const raw = await browser.connection.send('SystemInfo.getInfo');
    const sys = raw && raw.value ? raw.value : raw;
    const gpu = sys && sys.gpu ? sys.gpu : null;
    const aux = (gpu && gpu.auxAttributes) || {};
    let webgl = { webgl: false, error: 'not evaluated' };
    try {
      const page = await browser.newPage({
        context: () => null,
        logLevel: 'error',
        indent: false,
        pageIndex: 0,
        onBrowserLog: null,
        onLog: () => undefined,
      });
      await new Promise((resolve) => setTimeout(resolve, 150));
      webgl = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        let gl2 = null;
        let gl1 = null;
        let error = null;
        try {
          gl2 = canvas.getContext('webgl2');
          if (!gl2) gl1 = canvas.getContext('webgl');
        } catch (e) {
          error = String(e);
        }
        const gl = gl2 || gl1;
        if (!gl) return { webgl: false, error };
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        const canvas2d = document.createElement('canvas');
        canvas2d.width = 64;
        canvas2d.height = 64;
        const ctx = canvas2d.getContext('2d');
        if (ctx) {
          ctx.fillStyle = 'rgb(10, 120, 240)';
          ctx.fillRect(0, 0, 64, 64);
        }
        return {
          webgl: true,
          isWebGL2: Boolean(gl2),
          version: gl.getParameter(gl.VERSION),
          renderer: gl.getParameter(gl.RENDERER),
          unmaskedVendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : null,
          unmaskedRenderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null,
          canvas2dPixel: ctx ? Array.from(ctx.getImageData(1, 1, 1, 1).data) : null,
        };
      });
    } catch (e) {
      webgl = { webgl: false, error: String((e && e.message) || e) };
    }
    const info = {
      requestedGl: gl || 'default',
      gl: gl || null,
      env: Object.keys(env || {}),
      webgl,
      gpuDevices: (gpu && gpu.devices) || [],
      displayType: aux.displayType || null,
      glImplementationParts: aux.glImplementationParts || null,
      glRenderer: aux.glRenderer || null,
      featureStatus: (gpu && gpu.featureStatus) || null,
      glFlagTokens: extractFlags(sys && sys.commandLine),
    };
    const classification = classifyBackend(info);
    const result = { ok: classification.webglOk && classification.kind !== 'none', info, classification };
    if (keepBrowser && result.ok) {
      result.browser = browser;
      browser = null;
    }
    return result;
  } catch (error) {
    return {
      ok: false,
      error: String((error && error.stack) || error),
      info: {
        requestedGl: gl || 'default',
        gl: gl || null,
        env: Object.keys(env || {}),
        webgl: { webgl: false },
        glRenderer: null,
        displayType: null,
        glImplementationParts: null,
      },
      classification: { kind: 'none', hardware: false, software: false, webglOk: false, vendor: 'unknown', backend: 'unavailable' },
    };
  } finally {
    if (browser) {
      try {
        await browser.close({ silent: true });
      } catch (_) {
        // best effort close
      }
    }
  }
}

function hardwareCandidates() {
  const candidates = [{ label: 'angle-default', gl: 'angle', env: {}, accept: 'hardware' }];
  if (fs.existsSync(INTEL_ICD_PATH)) {
    candidates.push({
      label: 'angle-intel-icd',
      gl: 'angle',
      env: { VK_ICD_FILENAMES: INTEL_ICD_PATH },
      accept: 'hardware',
    });
  }
  return candidates;
}

function deterministicCandidates() {
  return [
    { label: 'default-swiftshader', gl: null, env: {}, accept: 'software' },
    { label: 'swangle-swiftshader', gl: 'swangle', env: {}, accept: 'software' },
  ];
}

function selectionPayload(attempt, requested, resolvedProfile, fallbackReason, timing) {
  const info = attempt.info;
  return {
    schemaVersion: '1.0',
    requested,
    resolvedProfile,
    selected: {
      backend: attempt.classification.backend,
      kind: attempt.classification.kind,
      hardwareAccelerated: attempt.classification.hardware,
      gl: info.gl,
      env: attempt.env || {},
      candidate: attempt.label,
      glRenderer: info.glRenderer,
      displayType: info.displayType,
      glImplementationParts: info.glImplementationParts,
      vendor: attempt.classification.vendor,
      gpuDevices: info.gpuDevices || [],
      glFlagTokens: info.glFlagTokens || [],
      webgl: info.webgl,
      hardwareEncoding: HARDWARE_ENCODING,
      hardwareAcceleration: 'disable',
    },
    fallbackReason: fallbackReason || null,
    attempts: timing.attempts,
    timing: { probeMs: timing.probeMs },
  };
}

function summarizeAttempt(attempt, durationMs) {
  return {
    label: attempt.label,
    gl: attempt.gl,
    env: Object.keys(attempt.env || {}),
    accepted: Boolean(attempt.ok),
    durationMs,
    error: attempt.error || null,
    backend: attempt.classification ? attempt.classification.backend : 'unavailable',
    kind: attempt.classification ? attempt.classification.kind : 'none',
    vendor: attempt.classification ? attempt.classification.vendor : 'unknown',
    glRenderer: attempt.info ? attempt.info.glRenderer : null,
    displayType: attempt.info ? attempt.info.displayType : null,
    glImplementationParts: attempt.info ? attempt.info.glImplementationParts : null,
    webgl: attempt.info ? Boolean(attempt.info.webgl && attempt.info.webgl.webgl) : false,
  };
}

async function tryCandidates(candidates, options) {
  const { probeImpl, entryRoot, keepBrowser, attempts, probeStarted } = options;
  for (const candidate of candidates) {
    const started = Date.now();
    let attempt;
    try {
      if (probeImpl) {
        attempt = await probeImpl({
          label: candidate.label,
          gl: candidate.gl,
          env: candidate.env,
          keepBrowser,
          entryRoot,
        });
      } else {
        const { renderer } = loadRemotion(entryRoot);
        attempt = await realProbeCandidate({
          renderer,
          gl: candidate.gl,
          env: candidate.env,
          keepBrowser,
        });
      }
    } catch (error) {
      attempt = {
        ok: false,
        error: String((error && error.message) || error),
        info: null,
        classification: { kind: 'none', hardware: false, software: false, webglOk: false, vendor: 'unknown', backend: 'unavailable' },
      };
    }
    const durationMs = Date.now() - started;
    const classification = attempt.classification || classifyBackend(attempt.info || {});
    const accepted =
      Boolean(attempt.ok) &&
      !attempt.error &&
      Boolean(attempt.info) &&
      Boolean(attempt.info.webgl && attempt.info.webgl.webgl) &&
      (candidate.accept === 'hardware'
        ? classification.hardware
        : classification.software || classification.kind === 'software');
    const record = {
      label: candidate.label,
      gl: candidate.gl,
      env: candidate.env,
      accept: candidate.accept,
      ok: accepted,
      error: attempt.error || (accepted ? null : `backend did not satisfy ${candidate.accept} validation`),
      info: attempt.info,
      classification,
      browser: accepted ? attempt.browser || null : null,
    };
    attempts.push(summarizeAttempt(record, durationMs));
    if (accepted) {
      return {
        record,
        attempts,
        probeMs: Date.now() - probeStarted,
      };
    }
    if (attempt.browser) {
      try {
        await attempt.browser.close({ silent: true });
      } catch (_) {
        // ignore
      }
    }
  }
  return { record: null, attempts, probeMs: Date.now() - probeStarted };
}

async function resolveGraphics(options = {}, deps = {}) {
  const profile = options.profile || 'deterministic';
  const outputPolicy = options.outputPolicy || 'pixel_locked';
  const entryRoot = options.entryRoot || DEFAULT_ENTRY_ROOT;
  const keepBrowser = Boolean(options.keepBrowser);
  if (!PROFILES.includes(profile)) {
    const error = new Error(`invalid graphics profile: ${profile}`);
    error.code = 'invalid_graphics_profile';
    throw error;
  }
  if (!OUTPUT_POLICIES.includes(outputPolicy)) {
    const error = new Error(`invalid graphics output policy: ${outputPolicy}`);
    error.code = 'invalid_graphics_output_policy';
    throw error;
  }
  if (profile === 'deterministic' && outputPolicy === 'gpu_native') {
    const error = new Error(
      'gpu_native output policy requires a hardware graphics profile, not deterministic'
    );
    error.code = 'graphics_policy_conflict';
    throw error;
  }
  if (profile === 'fast' && outputPolicy === 'pixel_locked') {
    const error = new Error(
      'graphics profile fast cannot be used with output policy pixel_locked; use draft for hardware previews'
    );
    error.code = 'graphics_policy_conflict';
    throw error;
  }
  const requested = { profile, outputPolicy };
  const attempts = [];
  const probeStarted = Date.now();
  const probeImpl = deps.probeCandidate || null;
  const run = (candidates) =>
    tryCandidates(candidates, { probeImpl, entryRoot, keepBrowser, attempts, probeStarted });

  if (profile === 'deterministic') {
    const det = await run(deterministicCandidates());
    if (!det.record) {
      const error = new Error(
        `no deterministic software graphics candidate passed validation: ${JSON.stringify(attempts)}`
      );
      error.code = 'graphics_unavailable';
      error.attempts = attempts;
      throw error;
    }
    const report = selectionPayload(det.record, requested, 'deterministic', null, det);
    return { report, browser: det.record.browser, gl: det.record.gl, env: det.record.env };
  }

  if (profile === 'fast') {
    const hw = await run(hardwareCandidates());
    if (!hw.record) {
      const error = new Error(
        `no hardware ANGLE graphics candidate passed validation: ${JSON.stringify(attempts)}`
      );
      error.code = 'graphics_unavailable';
      error.attempts = attempts;
      throw error;
    }
    if (outputPolicy === 'gpu_native' && !(hw.record.info.webgl && hw.record.info.webgl.isWebGL2)) {
      const error = new Error('gpu_native output policy requires hardware WebGL2');
      error.code = 'gpu_native_unavailable';
      error.attempts = attempts;
      throw error;
    }
    const report = selectionPayload(hw.record, requested, 'fast', null, hw);
    return { report, browser: hw.record.browser, gl: hw.record.gl, env: hw.record.env };
  }

  // auto
  const hw = await run(hardwareCandidates());
  if (outputPolicy === 'gpu_native') {
    if (hw.record) {
      const report = selectionPayload(hw.record, requested, 'fast', null, hw);
      return { report, browser: hw.record.browser, gl: hw.record.gl, env: hw.record.env };
    }
    const reasonParts = attempts
      .filter((item) => item.accept === 'hardware')
      .map((item) => `${item.label}: ${item.error || item.kind}`);
    const error = new Error(
      `gpu_native output policy requires hardware WebGL2; no software fallback: ${reasonParts.join('; ') || 'not detected'}`
    );
    error.code = 'graphics_unavailable';
    error.attempts = attempts;
    throw error;
  }
  if (outputPolicy === 'pixel_locked') {
    // Record that hardware was detected/validated, but keep the pixel-locked
    // deterministic backend; never silently switch an approved master.
    if (hw.record && hw.record.browser) {
      try {
        await hw.record.browser.close({ silent: true });
      } catch (_) {
        // ignore
      }
    }
    const det = await run(deterministicCandidates());
    if (!det.record) {
      const error = new Error(
        `no deterministic fallback candidate passed validation: ${JSON.stringify(attempts)}`
      );
      error.code = 'graphics_unavailable';
      error.attempts = attempts;
      throw error;
    }
    const report = selectionPayload(
      det.record,
      requested,
      'deterministic',
      'output_policy_pixel_locked',
      det
    );
    report.hardwareProbe = {
      available: Boolean(hw.record),
      selectedCandidate: hw.record ? hw.record.label : null,
      vendor: hw.record ? hw.record.classification.vendor : null,
      glRenderer: hw.record && hw.record.info ? hw.record.info.glRenderer : null,
    };
    return { report, browser: det.record.browser, gl: det.record.gl, env: det.record.env };
  }

  if (hw.record) {
    const report = selectionPayload(hw.record, requested, 'fast', null, hw);
    return { report, browser: hw.record.browser, gl: hw.record.gl, env: hw.record.env };
  }
  const reasonParts = attempts
    .filter((item) => item.accept === 'hardware')
    .map((item) => `${item.label}: ${item.error || item.kind}`);
  const det = await run(deterministicCandidates());
  if (!det.record) {
    const error = new Error(
      `auto graphics found no usable backend: ${JSON.stringify(attempts)}`
    );
    error.code = 'graphics_unavailable';
    error.attempts = attempts;
    throw error;
  }
  const report = selectionPayload(
    det.record,
    requested,
    'deterministic',
    `hardware_unavailable: ${reasonParts.join('; ') || 'not detected'}`,
    det
  );
  report.hardwareProbe = { available: false, attempts: reasonParts };
  return { report, browser: det.record.browser, gl: det.record.gl, env: det.record.env };
}

async function probeMain(args) {
  const result = await resolveGraphics({
    profile: args.profile || 'deterministic',
    outputPolicy: args['output-policy'] || 'pixel_locked',
    entryRoot: args['entry-root'] ? path.resolve(args['entry-root']) : DEFAULT_ENTRY_ROOT,
    keepBrowser: false,
  });
  if (args.report) {
    fs.mkdirSync(path.dirname(path.resolve(args.report)), { recursive: true });
    fs.writeFileSync(path.resolve(args.report), JSON.stringify(result.report, null, 2) + '\n');
  }
  process.stdout.write(JSON.stringify(result.report) + '\n');
}

function thermalSettingsFromGraphicsArgs(args) {
  const disabled = args['no-thermal'] === true || args['thermal-disabled'] === true;
  return thermalGuard.normalizeThermalSettings({
    enabled: disabled
      ? false
      : args.thermal !== undefined
        ? args.thermal
        : args['thermal-enabled'],
    preflight_max_c: args['thermal-preflight-max-c'],
    stop_c: args['thermal-stop-c'],
    poll_seconds: args['thermal-poll-seconds'],
    monitor_gpu:
      args['thermal-monitor-gpu'] !== undefined ? args['thermal-monitor-gpu'] : undefined,
    cpu_sensor_path: args['thermal-cpu-sensor'],
    gpu_sensor_path: args['thermal-gpu-sensor'],
    missing_sensor_policy: args['thermal-missing-sensor-policy'],
    sensor_failure_limit: args['thermal-sensor-failure-limit'],
    thermald_enabled:
      args['thermal-no-thermald'] === true
        ? false
        : args['thermal-thermald'] !== undefined
          ? args['thermal-thermald']
          : args['thermal-thermald-enabled'],
    thermald_poll_seconds: args['thermal-thermald-poll-seconds'],
  });
}

async function renderMain(args, deps = {}) {
  const entry = args.entry;
  const compositionId = args.composition;
  const output = args.output;
  if (!entry || !compositionId || !output) {
    throw new Error('--entry, --composition and --output are required');
  }
  const resolvedEntry = path.resolve(entry);
  const outputPath = path.resolve(output);
  const rootDir = args['root-dir'] ? path.resolve(args['root-dir']) : path.dirname(resolvedEntry);
  const publicDir = args['public-dir']
    ? path.resolve(args['public-dir'])
    : fs.existsSync(path.join(rootDir, 'public'))
      ? path.join(rootDir, 'public')
      : null;
  const profile = args.profile || 'deterministic';
  const outputPolicy = args['output-policy'] || 'pixel_locked';
  const crf = args.crf !== undefined ? Number(args.crf) : 15;
  const concurrencyProfile = args['concurrency-profile'] || 'manual';
  const concurrencyExplicit = args.concurrency !== undefined;
  if (!concurrencySelector.PROFILES.includes(concurrencyProfile)) {
    const error = new Error(`invalid concurrency profile: ${concurrencyProfile}`);
    error.code = 'invalid_concurrency_profile';
    throw error;
  }
  if (concurrencyExplicit && concurrencyProfile !== 'manual') {
    const error = new Error(
      `explicit --concurrency conflicts with --concurrency-profile=${concurrencyProfile}`
    );
    error.code = 'concurrency_profile_conflict';
    throw error;
  }
  const defaultConcurrency = 4;
  const concurrency = concurrencyExplicit ? Number(args.concurrency) : defaultConcurrency;
  const scale = args.scale !== undefined ? Number(args.scale) : 1;
  const muted = args.muted !== 'false';
  const imageFormat = args['image-format'] || 'png';
  const codec = args.codec || 'h264';
  const inputProps = args.props ? JSON.parse(fs.readFileSync(path.resolve(args.props), 'utf8')) : {};
  const entryRoot = args['entry-root'] ? path.resolve(args['entry-root']) : DEFAULT_ENTRY_ROOT;
  const thermalSettings = thermalSettingsFromGraphicsArgs(args);
  const started = Date.now();
  let browser = null;
  let cancelRender = null;
  let thermalAborted = false;
  let thermalReport = null;
  let timingReportWritten = false;
  const writeThermalReport = (report) => {
    if (!report || !args['thermal-report']) return;
    try {
      fs.mkdirSync(path.dirname(path.resolve(args['thermal-report'])), { recursive: true });
      fs.writeFileSync(
        path.resolve(args['thermal-report']),
        JSON.stringify(report, null, 2) + '\n'
      );
    } catch (_) {
      // report path failure should not hide the real render/thermal result
    }
  };
  const writeFailureReport = (error, report) => {
    if (!args.report) return;
    try {
      fs.mkdirSync(path.dirname(path.resolve(args.report)), { recursive: true });
      fs.writeFileSync(
        path.resolve(args.report),
        JSON.stringify(
          {
            ok: false,
            code: (error && error.code) || 'graphics_error',
            error: String((error && error.message) || error),
            thermal: report || null,
          },
          null,
          2
        ) + '\n'
      );
    } catch (_) {
      // best effort failure report
    }
  };
  const thermalSummary = (report) => {
    if (!report) return null;
    return {
      enabled: report.enabled,
      status: report.status,
      code: report.code || null,
      abort_reason: report.abort_reason || null,
      start_temp_c: report.start_temp_c,
      max_temp_c: report.max_temp_c,
      end_temp_c: report.end_temp_c,
      monitoring_overhead_ms: report.monitoring_overhead_ms,
    };
  };
  const monitor = new thermalGuard.ThermalMonitor(thermalSettings, {
    onAbort: (abort) => {
      thermalAborted = true;
      if (cancelRender) {
        try {
          cancelRender();
        } catch (_) {
          // cancellation is best effort; render rejection is handled below
        }
      }
      if (browser) {
        try {
          const closing = browser.close({ silent: true });
          if (closing && typeof closing.catch === 'function') closing.catch(() => undefined);
        } catch (_) {
          // browser close is best effort
        }
      }
    },
  });
  const removePartialOutput = () => {
    try {
      if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
    } catch (_) {
      // best effort cleanup
    }
  };
  try {
    const startResult = monitor.start();
    if (!startResult.started) {
      if (startResult.disabled) {
        thermalReport = startResult.report;
      } else {
        thermalReport = startResult.report;
        const error = new Error(
          (thermalReport && thermalReport.message) || 'thermal preflight rejected'
        );
        error.code = (thermalReport && thermalReport.code) || 'thermal_preflight_rejected';
        error.thermal = thermalReport;
        throw error;
      }
    }
    const resolution = await (deps.resolveGraphics || resolveGraphics)({
      profile,
      outputPolicy,
      entryRoot,
      keepBrowser: true,
    });
    browser = resolution.browser;
    if (thermalSettings.enabled && monitor.aborted) {
      const error = new Error('thermal abort during graphics resolution');
      error.code = 'thermal_abort';
      error.thermal = monitor.stop();
      throw error;
    }
    const { renderer, bundler } = (deps.loadRemotion || loadRemotion)(entryRoot);
    const chromiumOptions = resolution.gl ? { gl: resolution.gl } : {};
    const timing = {
      resolveMs: Date.now() - started,
      bundleMs: 0,
      selectMs: 0,
      renderMs: 0,
      closeMs: 0,
    };
    const explicitServeUrl = args['serve-url'] || null;
    let serveUrl = explicitServeUrl;
    let bundleMetrics = {
      cache_hit: explicitServeUrl ? null : false,
      reason: explicitServeUrl ? 'explicit_serve_url' : null,
      source: explicitServeUrl ? 'explicit_serve_url' : null,
      measured: true,
      estimated_savings_ms: null,
    };
    if (!serveUrl) {
      const bundleStarted = Date.now();
      const cacheDisabled =
        args['no-bundle-cache'] === true ||
        args['disable-bundle-cache'] === true ||
        args['bundle-cache'] === false ||
        args['bundle-cache'] === 'false';
      const configuredCacheDir =
        args['bundle-cache-dir'] !== undefined && args['bundle-cache-dir'] !== true
          ? path.resolve(String(args['bundle-cache-dir']))
          : process.env.STICKMAN_BUNDLE_CACHE_DIR
            ? path.resolve(process.env.STICKMAN_BUNDLE_CACHE_DIR)
            : null;
      const persistentRequested =
        !cacheDisabled &&
        (configuredCacheDir !== null ||
          args['bundle-cache'] === true ||
          args['bundle-cache'] === 'true');
      let prepared = null;
      if (persistentRequested) {
        const prepare = deps.prepareBundle || bundleCache.prepareBundle;
        try {
          prepared = await prepare(
            {
              entryPoint: resolvedEntry,
              rootDir,
              publicDir,
              cacheDir: configuredCacheDir || undefined,
              projectRoot: args['project-root'] ? path.resolve(String(args['project-root'])) : undefined,
            },
            { bundler, loadBuildConfig: deps.loadBuildConfig, bundle: deps.bundle }
          );
        } catch (error) {
          prepared = {
            ok: false,
            available: false,
            reason: 'bundle_cache_error',
            error: String((error && error.message) || error),
            metrics: {},
          };
        }
        if (prepared && prepared.ok && prepared.available && prepared.serve_url) {
          serveUrl = prepared.serve_url;
          bundleMetrics = {
            ...(prepared.metrics || {}),
            cache_hit: Boolean(prepared.cache_hit),
            reason: prepared.reason,
            source: 'bundle_cache',
          };
        } else {
          bundleMetrics = {
            ...((prepared && prepared.metrics) || {}),
            cache_hit: false,
            reason: (prepared && prepared.reason) || 'fallback_direct',
            source: 'fallback_direct',
          };
          if (prepared && prepared.error) bundleMetrics.fallback_reason = prepared.error;
        }
      } else if (cacheDisabled) {
        bundleMetrics.reason = 'cache_disabled';
        bundleMetrics.source = 'direct';
      } else {
        bundleMetrics.reason = 'persistent_bundle_cache_not_requested';
        bundleMetrics.source = 'direct';
      }
      if (!serveUrl) {
        const bundleOptions = { entryPoint: resolvedEntry, rootDir };
        if (publicDir) bundleOptions.publicDir = publicDir;
        serveUrl = await bundler.bundle(bundleOptions);
      }
      timing.bundleMs = Date.now() - bundleStarted;
      timing.bundleCacheLookupMs = Number(bundleMetrics.lookup_ms || 0);
      timing.bundleCacheVerificationMs = Number(bundleMetrics.verification_ms || 0);
      timing.bundleCacheBuildMs = Number(bundleMetrics.build_ms || 0);
    }
    const selectStarted = Date.now();
    const composition = await renderer.selectComposition({
      serveUrl,
      puppeteerInstance: browser,
      id: compositionId,
      chromiumOptions,
      inputProps,
    });
    timing.selectMs = Date.now() - selectStarted;
    let cancelSignal;
    if (thermalSettings.enabled) {
      if (typeof renderer.makeCancelSignal !== 'function') {
        const error = new Error(
          'Remotion renderer does not expose makeCancelSignal; thermal protection cannot safely cancel rendering'
        );
        error.code = 'thermal_cancel_unavailable';
        throw error;
      }
      const signal = renderer.makeCancelSignal();
      cancelSignal = signal.cancelSignal;
      cancelRender = signal.cancel;
    }
    if (thermalSettings.enabled && monitor.aborted) {
      const error = new Error('thermal abort before rendering');
      error.code = 'thermal_abort';
      error.thermal = monitor.stop();
      throw error;
    }
    const concurrencyStarted = Date.now();
    const concurrencyDecision = (deps.selectConcurrency || concurrencySelector.selectConcurrency)({
      profile: concurrencyProfile,
      manualConcurrency: concurrencyExplicit ? Number(args.concurrency) : undefined,
      defaultConcurrency,
      render: {
        targetId: 'standalone-graphics-render',
        compositionId,
        width: composition.width,
        height: composition.height,
        fps: composition.fps,
        frameCount: composition.durationInFrames,
        sampleFrameSet: args.frames ? String(args.frames) : null,
        scale,
        codec,
        crf,
        preset: args.preset || 'medium',
        imageFormat,
        scene_key: args['scene-key'] || compositionId,
        cache_state: args['cache-state'] || 'cold',
      },
      thermalReport: startResult.report || monitor.preflightReport || null,
      graphicsReport: resolution.report,
      historyPath: args['concurrency-history'],
      nodeBinary: process.execPath,
    });
    if (concurrencyDecision.action !== 'render') {
      const error = new Error(
        concurrencyDecision.message || 'concurrency selection aborted the render'
      );
      error.code = concurrencyDecision.error_code || 'concurrency_selection_aborted';
      throw error;
    }
    const selectedConcurrency = Number(concurrencyDecision.selected_concurrency);
    concurrencyDecision.selection_timings = {
      selector_ms: Date.now() - concurrencyStarted,
    };
    if (args['concurrency-report']) {
      try {
        fs.mkdirSync(path.dirname(path.resolve(args['concurrency-report'])), {
          recursive: true,
        });
        fs.writeFileSync(
          path.resolve(args['concurrency-report']),
          JSON.stringify(concurrencyDecision, null, 2) + '\n'
        );
      } catch (_) {
        // non-fatal report write failure
      }
    }
    const renderStarted = Date.now();
    const renderOptions = {
      serveUrl,
      puppeteerInstance: browser,
      composition,
      chromiumOptions,
      inputProps,
      codec,
      crf,
      muted,
      imageFormat,
      scale,
      outputLocation: outputPath,
      concurrency: selectedConcurrency,
      hardwareAcceleration: 'disable',
      logLevel: 'error',
    };
    if (cancelSignal) renderOptions.cancelSignal = cancelSignal;
    if (args.frames) {
      const rawFrames = String(args.frames);
      if (/^\d+$/.test(rawFrames)) renderOptions.frameRange = Number(rawFrames);
      else {
        const match = /^(\d+)-(\d+)$/.exec(rawFrames);
        if (!match) throw new Error(`invalid --frames value: ${rawFrames}`);
        renderOptions.frameRange = [[Number(match[1]), Number(match[2])]];
      }
    }
    if (args['every-nth-frame']) renderOptions.everyNthFrame = Number(args['every-nth-frame']);
    const renderResult = await renderer.renderMedia(renderOptions);
    timing.renderMs = Date.now() - renderStarted;
    if (thermalSettings.enabled && monitor.aborted) {
      const error = new Error('thermal abort during render');
      error.code = 'thermal_abort';
      error.thermal = monitor.stop();
      throw error;
    }
    const closeStarted = Date.now();
    if (browser) {
      await browser.close({ silent: true });
      browser = null;
    }
    timing.closeMs = Date.now() - closeStarted;
    timing.totalMs = Date.now() - started;
    if (thermalSettings.enabled || !monitor.stopped) {
      thermalReport = monitor.stop();
    } else if (monitor.finalReport) {
      thermalReport = monitor.finalReport;
    } else {
      thermalReport = monitor.stop();
    }
    writeThermalReport(thermalReport);
    if (thermalSettings.enabled && monitor.aborted) {
      removePartialOutput();
      const error = new Error(
        `thermal abort: ${thermalReport && thermalReport.abort ? thermalReport.abort.message : 'render stopped'}`
      );
      error.code = 'thermal_abort';
      error.thermal = thermalReport;
      timingReportWritten = true;
      throw error;
    }
    const report = {
      ...resolution.report,
      thermal: thermalReport,
      render: {
        composition: compositionId,
        output: outputPath,
        serveUrl,
        crf,
        concurrency: selectedConcurrency,
        concurrencyProfile,
        scale,
        muted,
        imageFormat,
        codec,
        hardwareEncoding: HARDWARE_ENCODING,
        hardwareAcceleration: 'disable',
        frames: args.frames || null,
        slowestFrames: renderResult && renderResult.slowestFrames ? renderResult.slowestFrames : null,
        bundle_cache: bundleMetrics,
        timings: { ...timing, concurrencyMs: concurrencyDecision.selection_timings.selector_ms },
      },
      bundle_cache: bundleMetrics,
      concurrency: concurrencyDecision,
    };
    if (args.report) {
      fs.mkdirSync(path.dirname(path.resolve(args.report)), { recursive: true });
      fs.writeFileSync(path.resolve(args.report), JSON.stringify(report, null, 2) + '\n');
      timingReportWritten = true;
    }
    process.stdout.write(
      JSON.stringify({
        output: outputPath,
        composition: compositionId,
        profile,
        outputPolicy,
        resolvedProfile: report.resolvedProfile,
        backend: report.selected.backend,
        hardwareAccelerated: report.selected.hardwareAccelerated,
        fallbackReason: report.fallbackReason,
        concurrency: selectedConcurrency,
        concurrencyProfile,
        concurrencyFallbackReasons: concurrencyDecision.fallback_reasons || [],
        timings: timing,
        thermal: thermalSummary(thermalReport),
      }) + '\n'
    );
    return report;
  } catch (error) {
    if (browser) {
      try {
        await browser.close({ silent: true });
      } catch (_) {
        // ignore
      }
      browser = null;
    }
    try {
      if (thermalSettings.enabled || !monitor.stopped) {
        thermalReport = monitor.stop() || thermalReport;
      } else if (monitor.finalReport) {
        thermalReport = monitor.finalReport;
      }
    } catch (_) {
      // preserve original error if stopping monitor fails
    }
    if (thermalAborted || (thermalSettings.enabled && monitor.aborted)) {
      removePartialOutput();
      const abortMessage =
        thermalReport && thermalReport.abort
          ? thermalReport.abort.message
          : 'render stopped by thermal protection';
      const thermalError = new Error(`thermal abort: ${abortMessage}`);
      thermalError.code = 'thermal_abort';
      thermalError.thermal = thermalReport;
      writeThermalReport(thermalReport);
      if (!timingReportWritten) writeFailureReport(thermalError, thermalReport);
      throw thermalError;
    }
    if (thermalReport && error && typeof error === 'object') error.thermal = thermalReport;
    writeThermalReport(thermalReport);
    if (!timingReportWritten && error && error.thermal) {
      writeFailureReport(error, thermalReport);
    }
    throw error;
  }
}

async function main(argv) {
  const [command, ...rest] = argv;
  const { args } = parseArgs(rest);
  if (command === 'probe') {
    await probeMain(args);
    return;
  }
  if (command === 'render') {
    await renderMain(args);
    return;
  }
  if (command === 'resolve') {
    const result = await resolveGraphics({
      profile: args.profile || 'deterministic',
      outputPolicy: args['output-policy'] || 'pixel_locked',
      entryRoot: args['entry-root'] ? path.resolve(args['entry-root']) : DEFAULT_ENTRY_ROOT,
      keepBrowser: false,
    });
    process.stdout.write(JSON.stringify(result.report) + '\n');
    return;
  }
  throw new Error(
    'usage: graphics-backend.cjs <probe|resolve|render> [--profile deterministic|fast|auto] [--output-policy draft|pixel_locked] [--concurrency-profile manual|conservative|auto] ...'
  );
}

module.exports = {
  DEFAULT_ENTRY_ROOT,
  PROFILES,
  OUTPUT_POLICIES,
  HARDWARE_ENCODING,
  classifyBackend,
  resolveGraphics,
  hardwareCandidates,
  deterministicCandidates,
  parseArgs,
  renderMain,
  thermalSettingsFromGraphicsArgs,
  thermalGuard,
};

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    const payload = {
      ok: false,
      code: error.code || 'graphics_error',
      error: String((error && error.message) || error),
      attempts: error.attempts || undefined,
    };
    if (error && error.thermal) payload.thermal = error.thermal;
    process.stderr.write(JSON.stringify(payload) + '\n');
    process.exitCode = 1;
  });
}
