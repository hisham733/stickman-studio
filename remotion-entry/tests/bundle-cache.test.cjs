'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const bundleCache = require(
  path.join(__dirname, '..', 'scripts', 'bundle-cache.cjs')
);

function rmrf(directory) {
  try {
    fs.rmSync(directory, { recursive: true, force: true });
  } catch (_) {
    // best effort
  }
}

function write(filePath, contents) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, contents);
}

function copyDir(source, destination) {
  if (!fs.existsSync(source)) return;
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const fullSource = path.join(source, entry.name);
    const fullDest = path.join(destination, entry.name);
    if (entry.isDirectory()) copyDir(fullSource, fullDest);
    else if (entry.isFile()) fs.copyFileSync(fullSource, fullDest);
  }
}

function makeWorkspace(tmpRoot, name = 'workspace') {
  const rootDir = path.join(tmpRoot, name);
  write(path.join(rootDir, 'src', 'index.ts'), 'console.log("entry");\n');
  write(path.join(rootDir, 'src', 'scene.ts'), 'export const scene = 1;\n');
  write(path.join(rootDir, 'remotion.config.ts'), 'Config.setRspack(true);\n');
  write(
    path.join(rootDir, 'package.json'),
    JSON.stringify({
      name: 'synthetic-entry',
      version: '0.1.0',
      dependencies: { remotion: '4.0.534', '@remotion/cli': '4.0.534' },
    })
  );
  write(
    path.join(rootDir, 'package-lock.json'),
    JSON.stringify({ name: 'synthetic-entry', lockfileVersion: 3 })
  );
  for (const [name_, version] of [
    ['remotion', '4.0.534'],
    ['@remotion/cli', '4.0.534'],
    ['@remotion/bundler', '4.0.534'],
    ['@remotion/renderer', '4.0.534'],
  ]) {
    write(
      path.join(rootDir, 'node_modules', ...name_.split('/'), 'package.json'),
      JSON.stringify({ name: name_, version })
    );
  }
  write(path.join(rootDir, 'public', 'fonts', 'demo.woff2'), 'font-bytes-v1');
  write(path.join(rootDir, 'public', 'images', 'texture.png'), 'texture-v1');
  return rootDir;
}

function buildConfig() {
  return {
    rspack: true,
    publicPath: null,
    publicDir: null,
    enableCaching: true,
    askAIEnabled: true,
    keyboardShortcutsEnabled: true,
    audioLatencyHint: null,
    overrides: {},
  };
}

function fakeBundler(state, options = {}) {
  return {
    async bundle(bundleOptions) {
      state.calls += 1;
      if (options.delayMs) {
        await new Promise((resolve) => setTimeout(resolve, options.delayMs));
      }
      const outDir = bundleOptions.outDir;
      assert.ok(outDir, 'persistent bundle build must pass outDir');
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(
        path.join(outDir, 'index.html'),
        `<html><body>${bundleOptions.rspack ? 'rspack' : 'webpack'}:${state.calls}</body></html>`
      );
      fs.writeFileSync(path.join(outDir, 'bundle.js'), `window.bundle = ${state.calls};\n`);
      if (bundleOptions.publicDir) {
        copyDir(bundleOptions.publicDir, path.join(outDir, 'public'));
      }
      if (options.markerFile) {
        fs.appendFileSync(options.markerFile, `${process.pid}\n`);
      }
      if (options.corruptBuild) {
        fs.writeFileSync(path.join(outDir, 'index.html'), '');
      }
      return outDir;
    },
  };
}

function depsFor(state, options = {}) {
  return {
    bundler: fakeBundler(state, options),
    loadBuildConfig: async () => buildConfig(),
  };
}

function prepareOptions(rootDir, cacheDir, extra = {}) {
  return {
    entryPoint: path.join(rootDir, 'src', 'index.ts'),
    rootDir,
    cacheDir,
    ...extra,
  };
}

async function testMissThenPersistentHit() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-cache-hit-'));
  try {
    const rootDir = makeWorkspace(tmpRoot);
    const cacheDir = path.join(tmpRoot, 'cache');
    const state = { calls: 0 };
    const options = prepareOptions(rootDir, cacheDir, { publicDir: path.join(rootDir, 'public') });
    const first = await bundleCache.prepareBundle(options, depsFor(state));
    assert.equal(first.ok, true, first.error);
    assert.equal(first.cache_hit, false);
    assert.equal(first.reason, 'miss');
    assert.equal(state.calls, 1);
    assert.ok(first.serve_url && fs.existsSync(path.join(first.serve_url, 'index.html')));
    assert.ok(first.metrics.build_ms >= 0);
    assert.ok(first.metrics.bytes_written > 0);
    assert.equal(first.metrics.cache_hit, false);

    const manifestPath = path.join(
      cacheDir,
      'entries',
      first.key.slice(0, 2),
      first.key,
      'manifest.json'
    );
    const manifestRaw = fs.readFileSync(manifestPath, 'utf8');
    assert.ok(!manifestRaw.includes(cacheDir), 'manifest must not contain absolute cache path');
    assert.ok(!manifestRaw.includes(rootDir), 'manifest must not contain absolute workspace path');
    const manifest = JSON.parse(manifestRaw);
    assert.equal(manifest.cache_namespace, bundleCache.CACHE_NAMESPACE);
    assert.equal(manifest.cache_key, first.key);
    assert.ok(manifest.outputs.every((item) => !path.isAbsolute(item.path)));
    assert.ok(manifest.outputs.some((item) => item.path === 'public/fonts/demo.woff2'));

    const second = await bundleCache.prepareBundle(options, depsFor(state));
    assert.equal(second.ok, true);
    assert.equal(second.cache_hit, true);
    assert.equal(second.reason, 'hit');
    assert.equal(second.key, first.key);
    assert.equal(second.serve_url, first.serve_url);
    assert.equal(state.calls, 1, 'hit must not bundle');
    assert.ok(second.metrics.lookup_ms >= 0);
    assert.ok(second.metrics.verification_ms >= 0);
    assert.ok(second.metrics.bytes_read > 0);
  } finally {
    rmrf(tmpRoot);
  }
}

async function testInvalidationMatrix() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-cache-inv-'));
  try {
    const externalFile = path.join(tmpRoot, 'external-composition.tsx');
    write(externalFile, 'export const External = () => null;\n');
    const scenario = async (name, mutate) => {
      const rootDir = makeWorkspace(tmpRoot, `ws-${name}`);
      const cacheDir = path.join(tmpRoot, `cache-${name}`);
      const state = { calls: 0 };
      const options = prepareOptions(rootDir, cacheDir, {
        publicDir: path.join(rootDir, 'public'),
        externalSources: [{ label: 'external-composition', path: externalFile }],
      });
      const first = await bundleCache.prepareBundle(options, depsFor(state));
      assert.equal(first.ok, true, `${name}: ${first.error}`);
      assert.equal(first.cache_hit, false);
      mutate(rootDir);
      const second = await bundleCache.prepareBundle(options, depsFor(state));
      assert.equal(second.ok, true, `${name}: ${second.error}`);
      assert.notEqual(second.key, first.key, `${name} must change bundle identity`);
      assert.equal(second.cache_hit, false, `${name} must miss after change`);
      assert.equal(state.calls, 2, `${name} must rebuild`);
    };
    await scenario('source', (rootDir) =>
      write(path.join(rootDir, 'src', 'scene.ts'), 'export const scene = 2;\n')
    );
    await scenario('external', () =>
      write(externalFile, 'export const External = () => "changed";\n')
    );
    await scenario('font-asset', (rootDir) =>
      write(path.join(rootDir, 'public', 'fonts', 'demo.woff2'), 'font-bytes-v2')
    );
    await scenario('config', (rootDir) =>
      write(path.join(rootDir, 'remotion.config.ts'), 'Config.setRspack(false);\n')
    );
    await scenario('package-lock', (rootDir) =>
      write(
        path.join(rootDir, 'package-lock.json'),
        JSON.stringify({ name: 'synthetic-entry', lockfileVersion: 3, changed: true })
      )
    );
    await scenario('toolchain', (rootDir) =>
      write(
        path.join(rootDir, 'node_modules', '@remotion', 'bundler', 'package.json'),
        JSON.stringify({ name: '@remotion/bundler', version: '4.0.535' })
      )
    );
    await scenario('build-env', () => {
      process.env.NODE_ENV = process.env.NODE_ENV === 'production' ? 'development' : 'production';
    });
  } finally {
    delete process.env.NODE_ENV;
    rmrf(tmpRoot);
  }
}

async function testCorruptionRejectedAndLeftUntouched() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-cache-corrupt-'));
  try {
    const rootDir = makeWorkspace(tmpRoot);
    const cacheDir = path.join(tmpRoot, 'cache');
    const state = { calls: 0 };
    const options = prepareOptions(rootDir, cacheDir, { publicDir: path.join(rootDir, 'public') });
    const first = await bundleCache.prepareBundle(options, depsFor(state));
    assert.equal(first.ok, true);
    const entryDir = path.join(cacheDir, 'entries', first.key.slice(0, 2), first.key);

    const bundleFile = path.join(entryDir, 'bundle', 'bundle.js');
    const tampered = 'tampered-bundle';
    fs.writeFileSync(bundleFile, tampered);
    const rejected = await bundleCache.prepareBundle(options, depsFor(state));
    assert.equal(rejected.ok, false);
    assert.equal(rejected.available, false);
    assert.equal(rejected.cache_hit, false);
    assert.match(rejected.reason, /corrupt_artifact|invalid_manifest/);
    assert.equal(fs.readFileSync(bundleFile, 'utf8'), tampered, 'corrupt entry left untouched');

    fs.writeFileSync(path.join(entryDir, 'manifest.json'), '{not json');
    const rejectedManifest = await bundleCache.prepareBundle(options, depsFor(state));
    assert.equal(rejectedManifest.available, false);
    assert.equal(rejectedManifest.reason, 'invalid_manifest');
    assert.equal(fs.readFileSync(path.join(entryDir, 'manifest.json'), 'utf8'), '{not json');
  } finally {
    rmrf(tmpRoot);
  }
}

async function testStaleLockRecovery() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-cache-stale-'));
  try {
    const rootDir = makeWorkspace(tmpRoot);
    const cacheDir = path.join(tmpRoot, 'cache');
    const state = { calls: 0 };
    const options = prepareOptions(rootDir, cacheDir);
    const setup = await bundleCache.loadSetup(options, depsFor(state));
    const key = setup.identityResult.key;
    bundleCache.ensureCacheRoot(cacheDir);
    const lockDir = path.join(cacheDir, 'locks');
    fs.mkdirSync(lockDir, { recursive: true });
    fs.writeFileSync(
      path.join(lockDir, `${key}.lock`),
      JSON.stringify({ pid: 99999999, token: 'dead', created_at: new Date(0).toISOString() })
    );
    const staleTmp = path.join(cacheDir, 'tmp', 'build-stale');
    fs.mkdirSync(staleTmp, { recursive: true });
    fs.writeFileSync(path.join(staleTmp, 'partial'), 'partial');
    const result = await bundleCache.prepareBundle(options, depsFor(state));
    assert.equal(result.ok, true, `${result.reason}: ${result.error}`);
    assert.equal(result.cache_hit, false);
    assert.equal(state.calls, 1);
    assert.ok(fs.existsSync(path.join(result.serve_url, 'index.html')));
    assert.equal(fs.existsSync(path.join(lockDir, `${key}.lock`)), false);
  } finally {
    rmrf(tmpRoot);
  }
}

async function testDisabledAndIncomplete() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-cache-disabled-'));
  try {
    const rootDir = makeWorkspace(tmpRoot);
    const cacheDir = path.join(tmpRoot, 'cache-disabled');
    const state = { calls: 0 };
    const disabled = await bundleCache.prepareBundle(
      prepareOptions(rootDir, cacheDir, { disableCache: true }),
      depsFor(state)
    );
    assert.equal(disabled.ok, true);
    assert.equal(disabled.available, false);
    assert.equal(disabled.reason, 'cache_disabled');
    assert.equal(state.calls, 0);
    assert.equal(fs.existsSync(cacheDir), false, 'disabled cache must not create cache dir');

    fs.rmSync(path.join(rootDir, 'package-lock.json'));
    const incomplete = await bundleCache.prepareBundle(
      prepareOptions(rootDir, path.join(tmpRoot, 'cache-incomplete')),
      depsFor(state)
    );
    assert.equal(incomplete.ok, false);
    assert.match(incomplete.reason, /^dependency_incomplete:/);
    assert.equal(state.calls, 0);
  } finally {
    rmrf(tmpRoot);
  }
}

function runChild(script, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

async function testConcurrentPublication() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-cache-concurrent-'));
  try {
    const rootDir = makeWorkspace(tmpRoot);
    const cacheDir = path.join(tmpRoot, 'cache');
    const markerFile = path.join(tmpRoot, 'builds.log');
    const childScript = path.join(tmpRoot, 'child.cjs');
    const modulePath = path.join(__dirname, '..', 'scripts', 'bundle-cache.cjs');
    fs.writeFileSync(
      childScript,
      `'use strict';
const fs = require('node:fs');
const path = require('node:path');
const bundleCache = require(${JSON.stringify(modulePath)});
const args = JSON.parse(process.argv[2]);
const markerFile = process.argv[3];
const state = { calls: 0 };
const bundler = {
  async bundle(options) {
    state.calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 250));
    fs.mkdirSync(options.outDir, { recursive: true });
    fs.writeFileSync(path.join(options.outDir, 'index.html'), '<html>ok</html>');
    fs.writeFileSync(path.join(options.outDir, 'bundle.js'), 'bundle');
    if (options.publicDir) {
      const copy = (src, dest) => {
        fs.mkdirSync(dest, { recursive: true });
        for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
          const from = path.join(src, entry.name);
          const to = path.join(dest, entry.name);
          if (entry.isDirectory()) copy(from, to);
          else if (entry.isFile()) fs.copyFileSync(from, to);
        }
      };
      copy(options.publicDir, path.join(options.outDir, 'public'));
    }
    fs.appendFileSync(markerFile, process.pid + '\\n');
    return options.outDir;
  },
};
bundleCache.prepareBundle(args, {
  bundler,
  loadBuildConfig: async () => ({
    rspack: true, publicPath: null, publicDir: null, enableCaching: true,
    askAIEnabled: true, keyboardShortcutsEnabled: true, audioLatencyHint: null, overrides: {},
  }),
}).then((result) => {
  process.stdout.write(JSON.stringify({ ok: result.ok, cache_hit: result.cache_hit, reason: result.reason }) + '\\n');
});
`
    );
    const optionsJson = JSON.stringify(prepareOptions(rootDir, cacheDir));
    const [left, right] = await Promise.all([
      runChild(childScript, [optionsJson, markerFile]),
      runChild(childScript, [optionsJson, markerFile]),
    ]);
    assert.equal(left.code, 0, left.stderr);
    assert.equal(right.code, 0, right.stderr);
    const leftResult = JSON.parse(left.stdout.trim());
    const rightResult = JSON.parse(right.stdout.trim());
    assert.ok(leftResult.ok && rightResult.ok, `left=${JSON.stringify(leftResult)} right=${JSON.stringify(rightResult)} stderr=${left.stderr} ${right.stderr}`);
    const hits = [leftResult, rightResult].filter((item) => item.cache_hit);
    assert.ok(hits.length >= 1, 'one concurrent publisher must observe the published cache hit');
    const builds = fs.readFileSync(markerFile, 'utf8').trim().split('\n').filter(Boolean);
    assert.equal(builds.length, 1, 'per-key lock must prevent duplicate cold builds');
  } finally {
    rmrf(tmpRoot);
  }
}

async function testGraphicsBackendIntegration() {
  const graphics = require(path.join(__dirname, '..', 'scripts', 'graphics-backend.cjs'));
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-cache-graphics-'));
  try {
    const output = path.join(tmpRoot, 'out.mp4');
    const entry = path.join(tmpRoot, 'entry.ts');
    fs.writeFileSync(entry, '// fake\n');
    const calls = { prepare: 0, directBundle: 0, browserClose: 0, renderOptions: null };
    const fakeBrowser = {
      close: async () => {
        calls.browserClose += 1;
      },
    };
    const fakeRenderer = {
      selectComposition: async () => ({
        width: 1080,
        height: 1920,
        fps: 30,
        durationInFrames: 30,
      }),
      renderMedia: async (options) => {
        calls.renderOptions = options;
        fs.writeFileSync(options.outputLocation, 'fake-video');
        return { slowestFrames: [] };
      },
    };
    const baseDeps = {
      resolveGraphics: async () => ({
        report: {
          schemaVersion: '1.0',
          requested: { profile: 'deterministic', outputPolicy: 'pixel_locked' },
          resolvedProfile: 'deterministic',
          selected: {
            backend: 'swiftshader',
            kind: 'software',
            hardwareAccelerated: false,
            gl: null,
            env: {},
            hardwareEncoding: false,
            hardwareAcceleration: 'disable',
          },
          fallbackReason: null,
          attempts: [],
          timing: { probeMs: 1 },
        },
        browser: fakeBrowser,
        gl: null,
        env: {},
      }),
      loadRemotion: () => ({
        renderer: fakeRenderer,
        bundler: {
          bundle: async () => {
            calls.directBundle += 1;
            return path.join(tmpRoot, 'ephemeral-bundle');
          },
        },
      }),
      selectConcurrency: () => ({
        schema_version: '1.0',
        ok: true,
        action: 'render',
        requested_profile: 'manual',
        selected_concurrency: 4,
        fallback_used: false,
        fallback_reasons: [],
        reasons: ['fixture'],
        selection_overhead_ms: 0,
      }),
    };
    const baseArgs = {
      entry,
      composition: 'StudioFilm',
      output,
      'root-dir': tmpRoot,
      'thermal-disabled': true,
    };
    const preparedReport = await graphics.renderMain(
      { ...baseArgs, 'bundle-cache-dir': path.join(tmpRoot, 'cache') },
      {
        ...baseDeps,
        prepareBundle: async (options) => {
          calls.prepare += 1;
          assert.ok(options.cacheDir.endsWith('cache'));
          return {
            ok: true,
            available: true,
            cache_hit: false,
            reason: 'miss',
            serve_url: path.join(tmpRoot, 'prepared-bundle'),
            metrics: { lookup_ms: 1, verification_ms: 2, build_ms: 3, cache_hit: false },
          };
        },
      }
    );
    assert.equal(calls.prepare, 1);
    assert.equal(calls.directBundle, 0);
    assert.equal(calls.renderOptions.serveUrl, path.join(tmpRoot, 'prepared-bundle'));
    assert.equal(preparedReport.render.bundle_cache.reason, 'miss');
    assert.equal(preparedReport.bundle_cache.lookup_ms, 1);

    calls.renderOptions = null;
    const explicit = await graphics.renderMain(
      { ...baseArgs, 'serve-url': '/explicit/bundle', 'bundle-cache-dir': path.join(tmpRoot, 'cache') },
      {
        ...baseDeps,
        prepareBundle: async () => {
          throw new Error('explicit serve URL must be respected without bundle cache lookup');
        },
      }
    );
    assert.equal(calls.renderOptions.serveUrl, '/explicit/bundle');
    assert.equal(explicit.render.bundle_cache.source, 'explicit_serve_url');

    calls.prepare = 0;
    calls.directBundle = 0;
    calls.renderOptions = null;
    const fallback = await graphics.renderMain(
      { ...baseArgs, 'bundle-cache': 'true' },
      {
        ...baseDeps,
        prepareBundle: async () => {
          calls.prepare += 1;
          return { ok: false, available: false, reason: 'corrupt_artifact', metrics: {} };
        },
      }
    );
    assert.equal(calls.prepare, 1);
    assert.equal(calls.directBundle, 1);
    assert.equal(fallback.render.bundle_cache.source, 'fallback_direct');
    assert.equal(fallback.render.bundle_cache.reason, 'corrupt_artifact');
  } finally {
    rmrf(tmpRoot);
  }
}

async function main() {
  await testMissThenPersistentHit();
  await testInvalidationMatrix();
  await testCorruptionRejectedAndLeftUntouched();
  await testStaleLockRecovery();
  await testDisabledAndIncomplete();
  await testConcurrentPublication();
  await testGraphicsBackendIntegration();
  process.stdout.write('bundle-cache tests passed\n');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
