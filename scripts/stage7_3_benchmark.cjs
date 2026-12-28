#!/usr/bin/env node
'use strict';

/**
 * Stage 7.3 validation benchmark.
 *
 * Reuses the existing 36-frame Mini Periscope sample (ranges 18-23, 88-93,
 * 132-137, 232-237, 262-267, 285-290) and the exact production CRF 15 / PNG /
 * concurrency 4 / muted / external FFmpeg AAC mux. Larger progressive samples
 * use whole-film prefixes (0..N-1) with the same production settings.
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const ENTRY_ROOT = path.join(REPO_ROOT, 'remotion-entry');
const NODE_MODULES = path.join(ENTRY_ROOT, 'node_modules');
const PROD_ROOT = path.join(REPO_ROOT, 'productions', 'mini_periscope');
const GRAPHICS_MODULE = path.join(ENTRY_ROOT, 'scripts', 'graphics-backend.cjs');
const { selectComposition, renderMedia } = require(
  path.join(NODE_MODULES, '@remotion', 'renderer')
);
const { bundle } = require(path.join(NODE_MODULES, '@remotion', 'bundler'));
const { resolveGraphics } = require(GRAPHICS_MODULE);

const SAMPLE_36 = [
  [18, 23],
  [88, 93],
  [132, 137],
  [232, 237],
  [262, 267],
  [285, 290],
];

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const item = argv[i];
    if (!item.startsWith('--')) continue;
    const eq = item.indexOf('=');
    if (eq >= 0) args[item.slice(2, eq)] = item.slice(eq + 1);
    else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) {
      args[item.slice(2)] = argv[i + 1];
      i += 1;
    } else args[item.slice(2)] = true;
  }
  return args;
}

function resolveFrames(spec) {
  if (!spec || spec === '36') {
    return { frameRange: SAMPLE_36, frameCount: 36, kind: 'sample-36' };
  }
  const match = /^(\d+)-(\d+)$/.exec(spec);
  if (match) {
    const start = Number(match[1]);
    const end = Number(match[2]);
    if (!Number.isInteger(start) || !Number.isInteger(end) || end < start) {
      throw new Error(`invalid frame range: ${spec}`);
    }
    return { frameRange: [[start, end]], frameCount: end - start + 1, kind: spec };
  }
  if (/^\d+$/.test(spec)) {
    const count = Number(spec);
    return { frameRange: [[0, count - 1]], frameCount: count, kind: `prefix-${count}` };
  }
  throw new Error(`invalid --frames value: ${spec}`);
}

async function getServeUrl(explicit) {
  if (explicit) return explicit;
  const warmPath = '/tmp/opencode/mini_perf_bench/results/warm3.timing.json';
  try {
    const warm = JSON.parse(fs.readFileSync(warmPath, 'utf8'));
    const event = (warm.events || []).find((item) => item.event === 'bundle_done');
    if (event && event.serveUrl && fs.existsSync(event.serveUrl)) {
      return event.serveUrl;
    }
  } catch (_) {
    // fall through to fresh bundle
  }
  return await bundle({
    entryPoint: path.join(PROD_ROOT, 'index.tsx'),
    publicDir: path.join(PROD_ROOT, 'public'),
    rootDir: PROD_ROOT,
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const label = args.label || 'run';
  const profile = args.profile || 'deterministic';
  const outputPolicy =
    args['output-policy'] || (profile === 'fast' ? 'draft' : 'pixel_locked');
  const resultDir = path.resolve(args['result-dir'] || '/tmp/opencode/stage7_3_graphics/results');
  fs.mkdirSync(resultDir, { recursive: true });
  const outPrefix = path.join(resultDir, label);
  const { frameRange, frameCount, kind } = resolveFrames(args.frames);
  const t0 = Date.now();
  const hr0 = process.hrtime.bigint();
  const events = [];
  let browser = null;
  const stamp = (event, extra) => {
    events.push({
      event,
      ms: Date.now() - t0,
      hrms: Number(process.hrtime.bigint() - hr0) / 1e6,
      ...(extra || {}),
    });
  };
  try {
    const serveUrl = await getServeUrl(args['serve-url']);
    if (!fs.existsSync(serveUrl)) throw new Error(`serveUrl missing: ${serveUrl}`);
    const resolveStart = Date.now();
    const resolution = await resolveGraphics({
      profile,
      outputPolicy,
      entryRoot: ENTRY_ROOT,
      keepBrowser: true,
    });
    const resolveMs = Date.now() - resolveStart;
    browser = resolution.browser;
    const chromiumOptions = resolution.gl ? { gl: resolution.gl } : {};
    stamp('graphics_resolved', {
      resolveMs,
      profile,
      outputPolicy,
      resolvedProfile: resolution.report.resolvedProfile,
      backend: resolution.report.selected.backend,
      hardwareAccelerated: resolution.report.selected.hardwareAccelerated,
      fallbackReason: resolution.report.fallbackReason,
    });
    const selectStart = Date.now();
    const composition = await selectComposition({
      serveUrl,
      puppeteerInstance: browser,
      id: 'HowToSeeOverAWall',
      chromiumOptions,
    });
    const selectMs = Date.now() - selectStart;
    stamp('composition_selected', { selectMs });
    const silentOut = `${outPrefix}.silent.mp4`;
    const finalOut = `${outPrefix}.mp4`;
    const renderStart = Date.now();
    const renderHr = process.hrtime.bigint();
    let progressCount = 0;
    const renderResult = await renderMedia({
      serveUrl,
      puppeteerInstance: browser,
      composition,
      chromiumOptions,
      codec: 'h264',
      crf: 15,
      muted: true,
      imageFormat: 'png',
      scale: 1,
      outputLocation: silentOut,
      concurrency: 4,
      frameRange,
      hardwareAcceleration: 'disable',
      logLevel: 'error',
      onProgress: () => {
        progressCount += 1;
      },
    });
    const renderMs = Date.now() - renderStart;
    const renderHrMs = Number(process.hrtime.bigint() - renderHr) / 1e6;
    stamp('renderMedia_resolved', {
      renderMs,
      renderHrMs,
      slowestFrames: renderResult && renderResult.slowestFrames,
      progressCount,
    });
    const muxStart = Date.now();
    const mux = spawnSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        '-i',
        silentOut,
        '-i',
        path.join(PROD_ROOT, 'public', 'mix.wav'),
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '256k',
        '-ar',
        '48000',
        '-ac',
        '2',
        '-movflags',
        '+faststart',
        '-metadata',
        'title=How to See Over a Wall',
        finalOut,
      ],
      { cwd: PROD_ROOT, encoding: 'utf8', timeout: 120000 }
    );
    const muxMs = Date.now() - muxStart;
    stamp('ffmpeg_mux_done', { muxMs, status: mux.status, stderr: (mux.stderr || '').slice(0, 2000) });
    if (mux.status !== 0) throw new Error(`mux failed: ${mux.stderr}`);
    const closeStart = Date.now();
    await browser.close({ silent: true });
    browser = null;
    const closeMs = Date.now() - closeStart;
    stamp('browser_close_done', { closeMs });
    const totalMs = Date.now() - t0;
    const totalHrMs = Number(process.hrtime.bigint() - hr0) / 1e6;
    const timing = {
      label,
      profile,
      outputPolicy,
      kind,
      frames: frameRange,
      frameCount,
      t0_epoch: t0,
      totalMs,
      totalHrMs,
      phases: { resolveMs, selectMs, renderMs, renderHrMs, muxMs, closeMs },
      progressCount,
      events,
      resolution: resolution.report,
      outputs: { silentOut, finalOut },
      slowestFrames: renderResult && renderResult.slowestFrames,
      hardwareEncoding: false,
    };
    fs.writeFileSync(`${outPrefix}.timing.json`, JSON.stringify(timing, null, 2) + '\n');
    process.stdout.write(
      JSON.stringify({
        label,
        profile,
        outputPolicy,
        kind,
        frameCount,
        totalMs,
        phases: timing.phases,
        backend: resolution.report.selected.backend,
        hardwareAccelerated: resolution.report.selected.hardwareAccelerated,
        vendor: resolution.report.selected.vendor,
        glRenderer: resolution.report.selected.glRenderer,
        fallbackReason: resolution.report.fallbackReason,
        outputs: timing.outputs,
      }) + '\n'
    );
  } finally {
    if (browser) {
      try {
        await browser.close({ silent: true });
      } catch (_) {
        // ignore
      }
    }
  }
}

main().catch((error) => {
  process.stderr.write(String((error && error.stack) || error) + '\n');
  process.exit(1);
});
