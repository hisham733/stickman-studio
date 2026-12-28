'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ValidationError } = require('./errors.cjs');
const { sha256Buffer, validateRgbaBuffer } = require('./pixel.cjs');
const { RenderSessionCache, nowMs } = require('./timing.cjs');
const { resolveWorkspaceEntry } = require('./workspace.cjs');

function withEnv(env, fn) {
  const keys = Object.keys(env || {});
  const previous = {};
  for (const key of keys) {
    previous[key] = process.env[key];
    process.env[key] = env[key];
  }
  let result;
  try {
    result = fn();
  } catch (error) {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
    throw error;
  }
  if (result && typeof result.then === 'function') {
    return result.finally(() => {
      for (const key of keys) {
        if (previous[key] === undefined) delete process.env[key];
        else process.env[key] = previous[key];
      }
    });
  }
  for (const key of keys) {
    if (previous[key] === undefined) delete process.env[key];
    else process.env[key] = previous[key];
  }
  return result;
}

function decodePngBufferToRgba(pngBuffer, width, height) {
  const expected = width * height * 4;
  const proc = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', 'pipe:0', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'],
    { input: pngBuffer, maxBuffer: Math.max(expected * 2, 1024 * 1024) },
  );
  if (proc.error) {
    throw new ValidationError(`ffmpeg decode failed: ${proc.error.message || proc.error}`, 'decode_failed');
  }
  if (proc.status !== 0) {
    throw new ValidationError(
      `ffmpeg decode failed: ${String(proc.stderr || '').trim().slice(0, 400)}`,
      'decode_failed',
    );
  }
  const out = proc.stdout;
  if (!out || out.byteLength !== expected) {
    throw new ValidationError(
      `decoded frame byte count ${out ? out.byteLength : 0} does not match ${expected}`,
      'corrupted_frame',
    );
  }
  return validateRgbaBuffer(out, { width, height, label: 'decoded frame' });
}

function loadTargetInputProps(repoRoot, workspaceRoot, target) {
  if (!target.propsPath) return {};
  const workspaceProps = path.join(workspaceRoot, target.propsPath);
  const repoProps = path.join(repoRoot, target.propsPath);
  const file = fs.existsSync(workspaceProps) ? workspaceProps : repoProps;
  if (!fs.existsSync(file)) {
    throw new ValidationError(`target props file not found: ${target.propsPath}`, 'props_missing');
  }
  return { production: JSON.parse(fs.readFileSync(file, 'utf8')) };
}

function createRemotionRenderer(options = {}) {
  const repoRoot = path.resolve(options.repoRoot);
  const workspaceRoot = path.resolve(options.workspaceRoot || repoRoot);
  const target = options.target;
  const settings = options.settings || target.settings || {};
  const cache = options.cache || new RenderSessionCache();
  const entryRoot = path.join(workspaceRoot, 'remotion-entry');
  const nodeModules = path.join(entryRoot, 'node_modules');
  const graphicsScript = path.join(repoRoot, 'remotion-entry', 'scripts', 'graphics-backend.cjs');
  let state = null;
  let closed = false;

  async function ensureState() {
    if (state) return state;
    if (!fs.existsSync(nodeModules)) {
      throw new ValidationError(`remotion node_modules not found: ${nodeModules}`, 'renderer_unavailable');
    }
    const renderer = require(path.join(nodeModules, '@remotion', 'renderer'));
    const bundler = require(path.join(nodeModules, '@remotion', 'bundler'));
    const graphics = require(graphicsScript);
    const resolution = await graphics.resolveGraphics({
      profile: settings.profile || 'deterministic',
      outputPolicy: settings.outputPolicy || 'pixel_locked',
      entryRoot,
      keepBrowser: true,
    });
    const entryPoint = resolveWorkspaceEntry(repoRoot, workspaceRoot, target);
    const rootDir = path.join(workspaceRoot, target.rootDir);
    const publicDir = target.publicDir ? path.join(workspaceRoot, target.publicDir) : null;
    const inputProps = loadTargetInputProps(repoRoot, workspaceRoot, target);
    state = { renderer, bundler, graphics, resolution, entryPoint, rootDir, publicDir, inputProps };
    return state;
  }

  async function run(args = {}) {
    if (closed) {
      throw new ValidationError('renderer session is closed', 'renderer_closed');
    }
    const frames = (args.frames || []).map(Number).sort((a, b) => a - b);
    if (frames.length === 0) {
      throw new ValidationError('renderer run requires at least one frame', 'invalid_frame_selection');
    }
    const signal = args.signal;
    if (signal && signal.aborted) {
      const error = new Error('render aborted before start');
      error.code = 'render_cancelled';
      throw error;
    }
    const totalStart = process.hrtime.bigint();
    const startupStart = process.hrtime.bigint();
    const s = await ensureState();
    const chromiumOptions = s.resolution.gl ? { gl: s.resolution.gl } : {};
    const bundleKey = `${workspaceRoot}|${s.entryPoint}|${s.rootDir}|${s.publicDir || ''}`;
    const bundleWasCached = cache.has(bundleKey);
    const bundleStart = process.hrtime.bigint();
    const serveUrl = await cache.getOrCreate(bundleKey, async () => {
      const bundleOptions = { entryPoint: s.entryPoint, rootDir: s.rootDir };
      if (s.publicDir && fs.existsSync(s.publicDir)) bundleOptions.publicDir = s.publicDir;
      return withEnv(s.resolution.env, () => s.bundler.bundle(bundleOptions));
    });
    const bundleMs = nowMs(bundleStart);
    const selectStart = process.hrtime.bigint();
    const composition = await s.renderer.selectComposition({
      serveUrl,
      puppeteerInstance: s.resolution.browser,
      id: target.compositionId,
      chromiumOptions,
      inputProps: s.inputProps,
    });
    const selectMs = nowMs(selectStart);
    const startupMs = nowMs(startupStart) - bundleMs;
    if (signal && signal.aborted) {
      const error = new Error('render aborted before frame capture');
      error.code = 'render_cancelled';
      throw error;
    }
    const cancel = typeof s.renderer.makeCancelSignal === 'function' ? s.renderer.makeCancelSignal() : null;
    const onAbort = () => {
      if (cancel) {
        try {
          cancel.cancel();
        } catch (_) {
          // cancellation is best effort
        }
      }
    };
    if (signal && cancel) signal.addEventListener('abort', onAbort, { once: true });
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stage743-frames-'));
    const pngByFrame = new Map();
    const captureStart = process.hrtime.bigint();
    try {
      const renderOptions = {
        serveUrl,
        puppeteerInstance: s.resolution.browser,
        composition,
        inputProps: s.inputProps,
        chromiumOptions,
        imageFormat: 'png',
        frames,
        outputDir: tempDir,
        concurrency: settings.concurrency ?? 4,
        scale: settings.scale ?? 1,
        muted: settings.muted !== false,
        onFrameBuffer: (buffer, frame) => {
          pngByFrame.set(Number(frame), buffer);
        },
        onStart: () => {},
        onFrameUpdate: () => {},
        logLevel: 'error',
      };
      if (cancel) renderOptions.cancelSignal = cancel.cancelSignal;
      await withEnv(s.resolution.env, () => s.renderer.renderFrames(renderOptions));
    } catch (error) {
      if ((signal && signal.aborted) || (cancel && cancel.cancelSignal && cancel.cancelSignal.cancelled)) {
        const abortError = new Error('render cancelled');
        abortError.code = 'render_cancelled';
        throw abortError;
      }
      throw error;
    } finally {
      if (signal && cancel) signal.removeEventListener('abort', onAbort);
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch (_) {
        // temp cleanup is best effort
      }
    }
    const captureMs = nowMs(captureStart);
    const processingStart = process.hrtime.bigint();
    const results = [];
    for (const frame of frames) {
      const png = pngByFrame.get(Number(frame));
      if (!png) {
        throw new ValidationError(`missing rendered output for frame ${frame}`, 'missing_frame', { frame });
      }
      const buffer = decodePngBufferToRgba(png, target.width, target.height);
      results.push({ frame, buffer, sha256: sha256Buffer(buffer) });
    }
    const frameProcessingMs = nowMs(processingStart);
    const totalMs = nowMs(totalStart);
    const cacheStats = cache.stats();
    return {
      frames: results,
      timings: {
        startup_ms: startupMs,
        bundle_ms: bundleMs,
        frame_processing_ms: frameProcessingMs,
        capture_ms: captureMs,
        encode_ms: null,
        total_ms: totalMs,
      },
      encode_note: 'lossless raw RGBA frame validation path; no lossy encoding performed',
      condition_meta: {
        graphics_backend: s.resolution.report && s.resolution.report.selected ? s.resolution.report.selected.backend : null,
        graphics_profile: s.resolution.report ? s.resolution.report.resolvedProfile : null,
        output_policy: s.resolution.report ? s.resolution.report.requested && s.resolution.report.requested.outputPolicy : settings.outputPolicy,
        chromium_version: s.resolution.report && s.resolution.report.selected ? s.resolution.report.selected.browserVersion || null : null,
      },
      cache: {
        bundle_cache: bundleWasCached ? 'hit' : 'miss',
        hits: cacheStats.hits,
        misses: cacheStats.misses,
        geometry_hits: 0,
        geometry_misses: 0,
      },
      bundle_ms_measured: bundleMs,
    };
  }

  async function close() {
    if (closed) return;
    closed = true;
    if (state && state.resolution && state.resolution.browser) {
      try {
        await state.resolution.browser.close({ silent: true });
      } catch (_) {
        // browser close is best effort
      }
    }
    state = null;
  }

  return { run, close, cache };
}

function createRealRendererFactory(repoRoot) {
  return (options) => createRemotionRenderer({ ...options, repoRoot });
}

module.exports = {
  decodePngBufferToRgba,
  createRemotionRenderer,
  createRealRendererFactory,
};
