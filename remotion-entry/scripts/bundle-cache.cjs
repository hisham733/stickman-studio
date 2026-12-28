#!/usr/bin/env node
'use strict';

/**
 * Content-addressed persistent Remotion bundle cache.
 *
 * The cache stores complete, self-contained bundle directories (including
 * copied public assets) together with an ownership marker and a manifest that
 * validates every output file before reuse. Builds happen in private staging
 * directories and are published atomically under a per-key lock.
 *
 * This module deliberately uses only Node built-ins so the identity and
 * validation logic can be unit-tested with injected fake bundlers and without
 * launching a browser, bundler, or renderer.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const CACHE_NAMESPACE = 'stickman-bundles-v1';
const CACHE_SCHEMA_VERSION = '1.0';
const IDENTITY_SCHEMA_VERSION = '2.0';
const CACHE_MARKER_FILENAME = '.stickman-bundles-cache.json';
const CACHE_MARKER_OWNER = 'stickman-studio:bundles-cache';
const DEFAULT_RELATIVE_CACHE_DIR = path.join('.cache', 'stickman-studio', 'bundles');
const DEFAULT_EXCLUDED_DIRS = new Set([
  '.git',
  '.cache',
  '.remotion',
  '.venv',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  '.ruff_cache',
  'node_modules',
]);
const PUBLIC_EXCLUDED_DIRS = new Set(['.git', '.cache', '.remotion', 'node_modules']);
const LOCK_POLL_MS = 25;
const LOCK_TIMEOUT_MS = 180000;
const LOCK_STALE_MS = 15 * 60 * 1000;

class BundleCacheError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'BundleCacheError';
    this.code = code || 'bundle_cache_error';
  }
}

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

function sleepSync(milliseconds) {
  const buffer = new Int32Array(new SharedArrayBuffer(4));
  Atomics.wait(buffer, 0, 0, Math.max(1, milliseconds));
}

function toPosix(value) {
  return String(value).split(path.sep).join('/');
}

function canonicalJson(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys
    .filter((key) => value[key] !== undefined)
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
    .join(',')}}`;
}

function sha256Text(text) {
  return crypto.createHash('sha256').update(String(text)).digest('hex');
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  const descriptor = fs.openSync(filePath, 'r');
  try {
    const buffer = Buffer.allocUnsafe(1024 * 1024);
    let read = 0;
    while ((read = fs.readSync(descriptor, buffer, 0, buffer.length, null)) > 0) {
      hash.update(buffer.subarray(0, read));
    }
  } finally {
    fs.closeSync(descriptor);
  }
  return hash.digest('hex');
}

function canonicalSha256(value) {
  return sha256Text(canonicalJson(value));
}

function fileExistsRegular(filePath) {
  try {
    const stat = fs.lstatSync(filePath);
    return stat.isFile();
  } catch (_) {
    return false;
  }
}

function dirExists(directoryPath) {
  try {
    return fs.statSync(directoryPath).isDirectory();
  } catch (_) {
    return false;
  }
}

function isInside(parent, child) {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function fingerprintPath(targetPath, options = {}) {
  const resolved = path.resolve(targetPath);
  const excluded = options.excludeDirNames || DEFAULT_EXCLUDED_DIRS;
  const files = [];
  const symlinks = [];
  let stat;
  try {
    stat = fs.statSync(resolved);
  } catch (_) {
    return { exists: false, kind: 'missing', sha256: sha256Text(canonicalJson({ files: [], symlinks: [] })), file_count: 0, bytes: 0 };
  }
  if (stat.isFile()) {
    return {
      exists: true,
      kind: 'file',
      sha256: sha256File(resolved),
      file_count: 1,
      bytes: stat.size,
    };
  }
  if (!stat.isDirectory()) {
    throw new BundleCacheError(`unsupported path type: ${path.basename(resolved)}`, 'invalid_source');
  }
  const visit = (directory) => {
    const entries = fs
      .readdirSync(directory, { withFileTypes: true })
      .sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      const full = path.join(directory, entry.name);
      const relative = toPosix(path.relative(resolved, full));
      if (entry.isSymbolicLink()) {
        const target = fs.readlinkSync(full);
        symlinks.push({ path: relative, target: toPosix(target) });
      } else if (entry.isDirectory()) {
        if (excluded.has(entry.name)) continue;
        visit(full);
      } else if (entry.isFile()) {
        const fileStat = fs.statSync(full);
        files.push({ path: relative, sha256: sha256File(full), size_bytes: fileStat.size });
      } else {
        throw new BundleCacheError(`unsupported filesystem entry in tree: ${relative}`, 'invalid_source');
      }
    }
  };
  visit(resolved);
  files.sort((left, right) => left.path.localeCompare(right.path));
  symlinks.sort((left, right) => left.path.localeCompare(right.path));
  const canvas = { files, symlinks };
  return {
    exists: true,
    kind: 'directory',
    sha256: canonicalSha256(canvas),
    file_count: files.length + symlinks.length,
    bytes: files.reduce((sum, item) => sum + item.size_bytes, 0),
  };
}

function readJsonIfPresent(filePath) {
  if (!fileExistsRegular(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (_) {
    return undefined;
  }
}

function packageVersion(filePath) {
  const parsed = readJsonIfPresent(filePath);
  if (parsed && typeof parsed === 'object' && typeof parsed.version === 'string' && parsed.version.trim()) {
    return parsed.version.trim();
  }
  return null;
}

function packageDependencyVersion(packageJson, name) {
  if (!packageJson || typeof packageJson !== 'object') return null;
  for (const section of ['dependencies', 'devDependencies', 'peerDependencies']) {
    const table = packageJson[section];
    if (table && typeof table === 'object' && typeof table[name] === 'string') {
      return table[name].trim();
    }
  }
  return null;
}

function resolveLockfile(rootDir, nodeModulesRoot) {
  const candidates = [
    path.join(rootDir, 'package-lock.json'),
    path.join(rootDir, 'npm-shrinkwrap.json'),
  ];
  const modulesPath = nodeModulesRoot || path.join(rootDir, 'node_modules');
  try {
    const realModules = fs.realpathSync(modulesPath);
    const parent = path.dirname(realModules);
    candidates.push(path.join(parent, 'package-lock.json'));
  } catch (_) {
    // node_modules might be absent in synthetic tests; local candidates remain.
  }
  for (const candidate of candidates) {
    if (fileExistsRegular(candidate)) return candidate;
  }
  return null;
}

function labelForPath(rootDir, targetPath) {
  if (isInside(rootDir, targetPath)) {
    return toPosix(path.relative(rootDir, targetPath)) || '.';
  }
  return path.basename(targetPath);
}

function fingerprintConfigFile(rootDir, filename) {
  const full = path.join(rootDir, filename);
  if (!fileExistsRegular(full)) return { name: filename, present: false };
  const stat = fs.statSync(full);
  return {
    name: filename,
    present: true,
    sha256: sha256File(full),
    size_bytes: stat.size,
  };
}

function readInstalledToolchain(rootDir, nodeModulesRoot) {
  const nodeModules = nodeModulesRoot || path.join(rootDir, 'node_modules');
  const rootPackage = readJsonIfPresent(path.join(rootDir, 'package.json'));
  const installed = (name) => {
    const filePath = path.join(nodeModules, ...name.split('/'), 'package.json');
    const value = packageVersion(filePath);
    if (value) return value;
    return packageDependencyVersion(rootPackage, name);
  };
  const remotionVersion = installed('remotion');
  const cliVersion = installed('@remotion/cli');
  const bundlerVersion = installed('@remotion/bundler') || installed('remotion');
  const rendererVersion = installed('@remotion/renderer') || installed('remotion');
  const reasons = [];
  if (!remotionVersion) reasons.push('remotion_version_unknown');
  if (!cliVersion) reasons.push('remotion_cli_version_unknown');
  if (!bundlerVersion) reasons.push('bundler_version_unknown');
  return {
    toolchain: {
      node_version: process.version,
      platform: process.platform,
      arch: process.arch,
      remotion_version: remotionVersion || null,
      remotion_cli_version: cliVersion || null,
      bundler_version: bundlerVersion || null,
      renderer_version: rendererVersion || null,
    },
    reasons,
  };
}

function buildEnvIdentity(options = {}) {
  const allowedDefaultKeys = [
    'NODE_ENV',
    'NODE_OPTIONS',
    'REMOTION_LOG_LEVEL',
    'RSPACK_MODE',
    'WEBPACK_MODE',
  ];
  const explicitKeys = Array.isArray(options.buildEnvKeys) ? options.buildEnvKeys.map(String) : [];
  const keys = Array.from(new Set([...allowedDefaultKeys, ...explicitKeys])).sort();
  const values = [];
  const includedKeys = [];
  const sensitive =
    /(secret|token|password|passwd|credential|authorization|api[_-]?key|private[_-]?key)/i;
  for (const key of keys) {
    if (sensitive.test(key)) continue;
    includedKeys.push(key);
    const value =
      options.buildEnv && Object.prototype.hasOwnProperty.call(options.buildEnv, key)
        ? options.buildEnv[key]
        : process.env[key];
    values.push([key, value === undefined ? null : String(value)]);
  }
  return {
    keys: includedKeys,
    values_sha256: canonicalSha256(values),
  };
}

function findConfigFile(rootDir) {
  for (const name of ['remotion.config.ts', 'remotion.config.js']) {
    if (fileExistsRegular(path.join(rootDir, name))) {
      return name;
    }
  }
  return null;
}

async function defaultLoadBuildConfig({ rootDir, nodeModulesRoot }) {
  const nodeModules = nodeModulesRoot || path.join(rootDir, 'node_modules');
  const configFile = findConfigFile(rootDir);
  const loaderPath = path.join(nodeModules, '@remotion', 'cli', 'dist', 'get-config-file-name.js');
  const configModulePath = path.join(nodeModules, '@remotion', 'cli', 'dist', 'config', 'index.js');
  const clientPath = path.join(nodeModules, '@remotion', 'renderer', 'client');
  const cliAvailable = fileExistsRegular(loaderPath) && fileExistsRegular(configModulePath);
  if (!cliAvailable) {
    if (configFile) {
      throw new BundleCacheError(
        `remotion config ${configFile} exists but @remotion/cli config loader is unavailable`,
        'config_loader_unavailable'
      );
    }
    return {
      source: 'defaults',
      rspack: false,
      publicPath: null,
      publicDir: null,
      enableCaching: true,
      askAIEnabled: null,
      keyboardShortcutsEnabled: null,
      audioLatencyHint: null,
      overrides: {},
    };
  }
  const configModule = require(configModulePath);
  if (configModule.ConfigInternals && typeof configModule.ConfigInternals.resetConfigOptions === 'function') {
    configModule.ConfigInternals.resetConfigOptions();
  }
  if (configFile) {
    const loader = require(loaderPath);
    await loader.loadConfig(rootDir);
  }
  let optionsApi = null;
  try {
    optionsApi = require(clientPath).BrowserSafeApis.options;
  } catch (_) {
    optionsApi = null;
  }
  const optionValue = (api, name) => {
    if (!api || !api[name]) return null;
    const option = api[name];
    try {
      const configValue = typeof option.getConfigValue === 'function' ? option.getConfigValue() : null;
      if (configValue !== null && configValue !== undefined) return configValue;
      const result = option.getValue({ commandLine: {} });
      return result && result.value !== undefined ? result.value : null;
    } catch (_) {
      return null;
    }
  };
  const internals = configModule.ConfigInternals || {};
  return {
    source: configFile || 'cli-defaults',
    rspack: Boolean(optionValue(optionsApi, 'rspackOption')),
    publicPath: optionValue(optionsApi, 'publicPathOption'),
    publicDir: optionValue(optionsApi, 'publicDirOption'),
    enableCaching: optionValue(optionsApi, 'bundleCacheOption') !== false,
    askAIEnabled: optionValue(optionsApi, 'askAIOption'),
    keyboardShortcutsEnabled: optionValue(optionsApi, 'keyboardShortcutsOption'),
    audioLatencyHint: optionValue(optionsApi, 'audioLatencyHintOption'),
    overrides: {
      bundlerOverride: typeof internals.getBundlerOverrideFn === 'function' ? internals.getBundlerOverrideFn() : null,
      rspackOverride: typeof internals.getRspackOverrideFn === 'function' ? internals.getRspackOverrideFn() : null,
      webpackOverride: typeof internals.getWebpackOverrideFn === 'function' ? internals.getWebpackOverrideFn() : null,
    },
  };
}

function normalizeBuildConfig(config = {}) {
  return {
    source: config.source || 'provided',
    rspack: Boolean(config.rspack),
    publicPath: config.publicPath === undefined ? null : config.publicPath,
    publicDir: config.publicDir === undefined ? null : config.publicDir,
    enableCaching: config.enableCaching !== false,
    askAIEnabled: config.askAIEnabled === undefined ? null : config.askAIEnabled,
    keyboardShortcutsEnabled:
      config.keyboardShortcutsEnabled === undefined ? null : config.keyboardShortcutsEnabled,
    audioLatencyHint: config.audioLatencyHint === undefined ? null : config.audioLatencyHint,
    overrides: config.overrides || {},
  };
}

function normalizeExternalSources(rootDir, externalSources) {
  const list = Array.isArray(externalSources) ? externalSources : [];
  return list
    .map((item, index) => {
      if (typeof item === 'string') {
        return { label: path.basename(item), path: path.resolve(rootDir, item), index };
      }
      if (item && typeof item === 'object' && item.path) {
        const label = item.label ? String(item.label) : path.basename(String(item.path));
        return { label, path: path.resolve(String(item.path)), index };
      }
      throw new BundleCacheError(`invalid external source entry at index ${index}`, 'invalid_options');
    })
    .sort((left, right) => left.label.localeCompare(right.label) || left.index - right.index);
}

function normalizeOptions(options = {}) {
  const rootDir = path.resolve(options.rootDir || options.root_dir || process.cwd());
  const entryPoint = path.resolve(options.entryPoint || options.entry_point || path.join(rootDir, 'src', 'index.ts'));
  const nodeModulesRoot = options.nodeModulesRoot
    ? path.resolve(options.nodeModulesRoot)
    : path.join(rootDir, 'node_modules');
  const projectRoot = options.projectRoot ? path.resolve(options.projectRoot) : path.dirname(rootDir);
  const cacheDir = path.resolve(
    options.cacheDir || options.cache_dir || path.join(projectRoot, DEFAULT_RELATIVE_CACHE_DIR)
  );
  const sourceRoots = Array.isArray(options.sourceRoots)
    ? options.sourceRoots.map((item) => path.resolve(rootDir, String(item)))
    : [path.join(rootDir, 'src')];
  return {
    rootDir,
    entryPoint,
    nodeModulesRoot,
    projectRoot,
    cacheDir,
    sourceRoots,
    publicDirOption: options.publicDir !== undefined ? options.publicDir : options.public_dir,
    externalSources: normalizeExternalSources(rootDir, options.externalSources || options.external_sources),
    disableCache: Boolean(options.disableCache || options.disable_cache),
    buildOptions: options.buildOptions || null,
    buildEnv: options.buildEnv || null,
    buildEnvKeys: options.buildEnvKeys || null,
    lockTimeoutMs: options.lockTimeoutMs || LOCK_TIMEOUT_MS,
    lockStaleMs: options.lockStaleMs || LOCK_STALE_MS,
  };
}

function computeIdentity(resolved, buildConfig) {
  const reasons = [];
  const configFiles = ['package.json', 'package-lock.json', 'npm-shrinkwrap.json', 'remotion.config.ts', 'remotion.config.js', 'tsconfig.json'].map(
    (name) => fingerprintConfigFile(resolved.rootDir, name)
  );
  const packageJson = configFiles.find((item) => item.name === 'package.json');
  if (!packageJson || !packageJson.present) {
    reasons.push('package_json_missing');
  }
  if (!fileExistsRegular(resolved.entryPoint)) {
    reasons.push('entry_point_missing');
  }
  const entryPointDescriptor = fileExistsRegular(resolved.entryPoint)
    ? {
        path: labelForPath(resolved.rootDir, resolved.entryPoint),
        sha256: sha256File(resolved.entryPoint),
        size_bytes: fs.statSync(resolved.entryPoint).size,
      }
    : null;
  if (!entryPointDescriptor) reasons.push('entry_point_unreadable');

  const sourceTrees = [];
  for (const sourceRoot of resolved.sourceRoots) {
    let descriptor;
    try {
      descriptor = fingerprintPath(sourceRoot);
    } catch (error) {
      descriptor = { exists: false, error: String(error.message || error) };
    }
    if (!descriptor.exists) {
      reasons.push(`source_tree_missing:${labelForPath(resolved.rootDir, sourceRoot)}`);
    } else {
      sourceTrees.push({
        path: labelForPath(resolved.rootDir, sourceRoot),
        sha256: descriptor.sha256,
        file_count: descriptor.file_count,
        bytes: descriptor.bytes,
      });
    }
  }
  const sourceTree = {
    roots: sourceTrees,
    sha256: canonicalSha256(sourceTrees),
  };

  const externalSources = [];
  for (const item of resolved.externalSources) {
    let descriptor;
    try {
      descriptor = fingerprintPath(item.path, { excludeDirNames: PUBLIC_EXCLUDED_DIRS });
    } catch (error) {
      descriptor = { exists: false, error: String(error.message || error) };
    }
    if (!descriptor.exists) {
      reasons.push(`external_source_missing:${item.label}`);
      continue;
    }
    externalSources.push({
      label: item.label,
      kind: descriptor.kind,
      sha256: descriptor.sha256,
      file_count: descriptor.file_count,
      bytes: descriptor.bytes,
    });
  }
  const externalSourceIdentity = {
    sha256: canonicalSha256(externalSources),
    sources: externalSources,
  };

  let resolvedPublicDir = null;
  let publicDirSource = 'absent';
  const configuredPublicDir =
    resolved.publicDirOption !== undefined && resolved.publicDirOption !== null && resolved.publicDirOption !== false
      ? resolved.publicDirOption
      : buildConfig.publicDir;
  if (configuredPublicDir) {
    resolvedPublicDir = path.resolve(resolved.rootDir, String(configuredPublicDir));
    publicDirSource = 'configured';
  } else {
    const defaultPublic = path.join(resolved.rootDir, 'public');
    if (dirExists(defaultPublic)) {
      resolvedPublicDir = defaultPublic;
      publicDirSource = 'default';
    }
  }
  let publicAssets = {
    exists: false,
    sha256: sha256Text(canonicalJson({ files: [], symlinks: [] })),
    file_count: 0,
    bytes: 0,
  };
  if (resolvedPublicDir) {
    if (!dirExists(resolvedPublicDir)) {
      reasons.push('public_dir_missing');
    } else {
      try {
        const descriptor = fingerprintPath(resolvedPublicDir, { excludeDirNames: PUBLIC_EXCLUDED_DIRS });
        publicAssets = {
          exists: true,
          sha256: descriptor.sha256,
          file_count: descriptor.file_count,
          bytes: descriptor.bytes,
        };
      } catch (error) {
        reasons.push(`public_dir_unreadable:${String(error.message || error)}`);
      }
    }
  }

  const lockPath = resolveLockfile(resolved.rootDir, resolved.nodeModulesRoot);
  const lockDescriptor = lockPath
    ? {
        name: path.basename(lockPath),
        sha256: sha256File(lockPath),
        size_bytes: fs.statSync(lockPath).size,
      }
    : { name: 'package-lock.json', present: false };
  if (!lockPath) reasons.push('package_lock_missing');

  const toolchainResult = readInstalledToolchain(resolved.rootDir, resolved.nodeModulesRoot);
  reasons.push(...toolchainResult.reasons);

  const buildOptionIdentity = {
    rspack: buildConfig.rspack,
    public_path: buildConfig.publicPath === undefined ? null : buildConfig.publicPath,
    enable_caching: buildConfig.enableCaching !== false,
    ask_ai_enabled: buildConfig.askAIEnabled === undefined ? null : buildConfig.askAIEnabled,
    keyboard_shortcuts_enabled:
      buildConfig.keyboardShortcutsEnabled === undefined ? null : buildConfig.keyboardShortcutsEnabled,
    audio_latency_hint:
      buildConfig.audioLatencyHint === undefined ? null : buildConfig.audioLatencyHint,
    config_files: configFiles,
  };

  const identity = {
    schema_version: IDENTITY_SCHEMA_VERSION,
    cache_namespace: CACHE_NAMESPACE,
    entry_point: entryPointDescriptor,
    source_tree: sourceTree,
    external_sources: externalSourceIdentity,
    public_assets: {
      source: publicDirSource,
      exists: publicAssets.exists,
      sha256: publicAssets.sha256,
      file_count: publicAssets.file_count,
      bytes: publicAssets.bytes,
    },
    package_json: packageJson && packageJson.present ? packageJson : null,
    package_lock: lockDescriptor,
    config_files: configFiles,
    build_options: buildOptionIdentity,
    build_env: buildEnvIdentity({
      buildEnv: resolved.buildEnv,
      buildEnvKeys: resolved.buildEnvKeys,
    }),
    toolchain: toolchainResult.toolchain,
  };
  const uniqueReasons = Array.from(new Set(reasons)).sort();
  const complete = uniqueReasons.length === 0;
  const key = canonicalSha256(identity);
  return {
    identity,
    key,
    complete,
    reasons: uniqueReasons,
    resolvedPublicDir,
    publicDirSource,
    bundleOptions: {
      entryPoint: resolved.entryPoint,
      rootDir: resolved.rootDir,
      outDir: null,
      publicDir: resolvedPublicDir,
      publicPath: buildConfig.publicPath,
      rspack: Boolean(buildConfig.rspack),
      enableCaching: buildConfig.enableCaching !== false,
      askAIEnabled: buildConfig.askAIEnabled,
      keyboardShortcutsEnabled: buildConfig.keyboardShortcutsEnabled,
      audioLatencyHint: buildConfig.audioLatencyHint,
      symlinkPublicDir: false,
      bundlerOverride: buildConfig.overrides.bundlerOverride || undefined,
      rspackOverride: buildConfig.overrides.rspackOverride || undefined,
      webpackOverride: buildConfig.overrides.webpackOverride || undefined,
    },
  };
}

async function loadSetup(options = {}, deps = {}) {
  const resolved = normalizeOptions(options);
  let buildConfig;
  try {
    if (resolved.buildOptions) {
      buildConfig = normalizeBuildConfig(resolved.buildOptions);
    } else if (typeof deps.loadBuildConfig === 'function') {
      buildConfig = normalizeBuildConfig(
        await deps.loadBuildConfig({
          rootDir: resolved.rootDir,
          nodeModulesRoot: resolved.nodeModulesRoot,
        })
      );
    } else {
      buildConfig = normalizeBuildConfig(
        await defaultLoadBuildConfig({
          rootDir: resolved.rootDir,
          nodeModulesRoot: resolved.nodeModulesRoot,
        })
      );
    }
  } catch (error) {
    return {
      resolved,
      buildConfig: normalizeBuildConfig({}),
      identityResult: {
        identity: null,
        key: null,
        complete: false,
        reasons: [`build_config_unavailable:${String(error.message || error)}`],
        resolvedPublicDir: null,
        publicDirSource: 'unknown',
        bundleOptions: null,
      },
    };
  }
  const identityResult = computeIdentity(resolved, buildConfig);
  return { resolved, buildConfig, identityResult };
}

function markerPath(cacheDir) {
  return path.join(cacheDir, CACHE_MARKER_FILENAME);
}

function ensureCacheRoot(cacheDir) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const marker = markerPath(cacheDir);
  const validateMarker = () => {
    const raw = fs.readFileSync(marker, 'utf8');
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      parsed.owner !== CACHE_MARKER_OWNER ||
      parsed.namespace !== CACHE_NAMESPACE ||
      parsed.schema_version !== CACHE_SCHEMA_VERSION
    ) {
      throw new BundleCacheError('cache marker has unexpected owner or schema', 'cache_marker_conflict');
    }
  };
  if (fs.existsSync(marker)) {
    try {
      validateMarker();
    } catch (error) {
      throw new BundleCacheError(`cache marker is unreadable: ${error.message}`, 'cache_marker_invalid');
    }
    return;
  }
  const entries = fs.readdirSync(cacheDir).filter((name) => name !== CACHE_MARKER_FILENAME);
  if (entries.length > 0) {
    throw new BundleCacheError('refusing unmarked non-empty bundle cache directory', 'unmarked_cache');
  }
  const markerPayload = `${JSON.stringify(
    {
      schema_version: CACHE_SCHEMA_VERSION,
      owner: CACHE_MARKER_OWNER,
      namespace: CACHE_NAMESPACE,
    },
    null,
    2
  )}\n`;
  // Publish the ownership marker atomically from the parent directory so a
  // concurrent process never observes a partially written marker or marker
  // temp file inside the cache directory itself.
  const temporary = path.join(
    path.dirname(cacheDir),
    `.bundle-cache-marker-${process.pid}-${crypto.randomBytes(6).toString('hex')}.tmp`
  );
  try {
    fs.writeFileSync(temporary, markerPayload, { mode: 0o644 });
    fs.renameSync(temporary, marker);
  } catch (error) {
    try {
      if (fs.existsSync(temporary)) fs.rmSync(temporary, { force: true });
    } catch (_) {
      // best effort
    }
    if (error && error.code === 'EEXIST') {
      validateMarker();
      return;
    }
    throw error;
  }
}

function writeFileDurable(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const descriptor = fs.openSync(filePath, 'w', 0o644);
  try {
    fs.writeSync(descriptor, data);
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
}

function writeJsonAtomic(filePath, payload) {
  const temporary = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  try {
    writeFileDurable(temporary, `${JSON.stringify(payload, null, 2)}\n`);
    fs.renameSync(temporary, filePath);
  } finally {
    try {
      if (fs.existsSync(temporary)) fs.rmSync(temporary, { force: true });
    } catch (_) {
      // best-effort temporary cleanup
    }
  }
}

function entryDirFor(cacheDir, key) {
  return path.join(cacheDir, 'entries', key.slice(0, 2), key);
}

function isValidRelativeBundlePath(relativePath) {
  if (typeof relativePath !== 'string' || !relativePath || relativePath.includes('\0')) return false;
  if (path.isAbsolute(relativePath)) return false;
  const normalized = relativePath.split('\\').join('/');
  if (normalized.split('/').some((segment) => segment === '..' || segment === '')) return false;
  return true;
}

function validateEntry(entryDir, key, identity) {
  const result = {
    ok: false,
    reason: 'cache_entry_missing',
    bytes_read: 0,
    error: null,
    manifest: null,
  };
  if (!dirExists(entryDir)) return result;
  const manifestPath = path.join(entryDir, 'manifest.json');
  if (!fileExistsRegular(manifestPath)) {
    result.reason = 'invalid_manifest';
    result.error = 'manifest.json is missing';
    return result;
  }
  let manifest;
  try {
    const raw = fs.readFileSync(manifestPath);
    result.bytes_read += raw.byteLength;
    manifest = JSON.parse(raw.toString('utf8'));
  } catch (error) {
    result.reason = 'invalid_manifest';
    result.error = `manifest is unreadable: ${error.message}`;
    return result;
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    result.reason = 'invalid_manifest';
    result.error = 'manifest must be a JSON object';
    return result;
  }
  if (
    manifest.schema_version !== CACHE_SCHEMA_VERSION ||
    manifest.cache_namespace !== CACHE_NAMESPACE ||
    manifest.cache_key !== key ||
    manifest.identity_sha256 !== canonicalSha256(identity) ||
    typeof manifest.bundle_dir !== 'string' ||
    manifest.bundle_dir !== 'bundle'
  ) {
    result.reason = 'invalid_manifest';
    result.error = 'manifest metadata does not match the requested bundle identity';
    return result;
  }
  if (canonicalJson(manifest.identity) !== canonicalJson(identity)) {
    result.reason = 'invalid_manifest';
    result.error = 'manifest identity does not match the current inputs';
    return result;
  }
  if (!Array.isArray(manifest.outputs) || manifest.outputs.length === 0) {
    result.reason = 'invalid_manifest';
    result.error = 'manifest has no bundle outputs';
    return result;
  }
  const bundleDir = path.join(entryDir, manifest.bundle_dir);
  if (!dirExists(bundleDir)) {
    result.reason = 'corrupt_artifact';
    result.error = 'bundle directory is missing';
    return result;
  }
  const indexPath = path.join(bundleDir, 'index.html');
  if (!fileExistsRegular(indexPath)) {
    result.reason = 'corrupt_artifact';
    result.error = 'bundle index.html is missing';
    return result;
  }
  const expected = new Map();
  for (const item of manifest.outputs) {
    if (
      !item ||
      typeof item !== 'object' ||
      !isValidRelativeBundlePath(item.path) ||
      typeof item.sha256 !== 'string' ||
      !/^[0-9a-f]{64}$/.test(item.sha256) ||
      !Number.isInteger(item.size_bytes) ||
      item.size_bytes < 0
    ) {
      result.reason = 'invalid_manifest';
      result.error = 'manifest output entry is invalid';
      return result;
    }
    if (expected.has(item.path)) {
      result.reason = 'invalid_manifest';
      result.error = `duplicate manifest output: ${item.path}`;
      return result;
    }
    expected.set(item.path, item);
  }
  let observed;
  try {
    observed = listBundleFiles(bundleDir);
  } catch (error) {
    result.reason = 'corrupt_artifact';
    result.error = String(error.message || error);
    return result;
  }
  if (observed.symlinks.length > 0) {
    result.reason = 'corrupt_artifact';
    result.error = 'bundle contains symlinks';
    return result;
  }
  if (observed.files.length !== expected.size) {
    result.reason = 'corrupt_artifact';
    result.error = 'bundle file list does not match manifest';
    return result;
  }
  for (const file of observed.files) {
    const recorded = expected.get(file.path);
    if (!recorded) {
      result.reason = 'corrupt_artifact';
      result.error = `unexpected bundle file: ${file.path}`;
      return result;
    }
    let digest;
    try {
      digest = sha256File(file.absolute);
      result.bytes_read += fs.statSync(file.absolute).size;
    } catch (error) {
      result.reason = 'corrupt_artifact';
      result.error = `bundle file unreadable: ${file.path}`;
      return result;
    }
    const size = fs.statSync(file.absolute).size;
    if (digest !== recorded.sha256 || size !== recorded.size_bytes) {
      result.reason = 'corrupt_artifact';
      result.error = `bundle file changed: ${file.path}`;
      return result;
    }
  }
  result.ok = true;
  result.reason = 'cache_hit';
  result.manifest = manifest;
  result.bundle_dir = bundleDir;
  result.serve_url = bundleDir;
  return result;
}

function listBundleFiles(bundleDir) {
  const files = [];
  const symlinks = [];
  const visit = (directory) => {
    const entries = fs
      .readdirSync(directory, { withFileTypes: true })
      .sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      const full = path.join(directory, entry.name);
      const relative = toPosix(path.relative(bundleDir, full));
      if (entry.isSymbolicLink()) {
        symlinks.push(relative);
      } else if (entry.isDirectory()) {
        visit(full);
      } else if (entry.isFile()) {
        const stat = fs.statSync(full);
        files.push({ path: relative, absolute: full, size_bytes: stat.size });
      } else {
        throw new BundleCacheError(`unsupported bundle entry: ${relative}`, 'corrupt_artifact');
      }
    }
  };
  visit(bundleDir);
  files.sort((left, right) => left.path.localeCompare(right.path));
  symlinks.sort((left, right) => left.localeCompare(right));
  return { files, symlinks };
}

function verifyPublicCopy(publicDir, bundleDir) {
  if (!publicDir) return { checked: 0 };
  if (!dirExists(publicDir)) return { checked: 0 };
  const sourceTree = fingerprintPath(publicDir, { excludeDirNames: PUBLIC_EXCLUDED_DIRS });
  const sourceFiles = [];
  const collect = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(directory, entry.name);
      const relative = toPosix(path.relative(publicDir, full));
      if (entry.isSymbolicLink()) {
        throw new BundleCacheError(`public directory contains a symlink: ${relative}`, 'public_symlink');
      }
      if (entry.isDirectory()) {
        if (PUBLIC_EXCLUDED_DIRS.has(entry.name)) continue;
        collect(full);
      } else if (entry.isFile()) {
        sourceFiles.push(relative);
      }
    }
  };
  collect(publicDir);
  const bundlePublic = path.join(bundleDir, 'public');
  for (const relative of sourceFiles.sort()) {
    const expected = path.join(publicDir, ...relative.split('/'));
    const copied = path.join(bundlePublic, ...relative.split('/'));
    if (!fileExistsRegular(copied)) {
      throw new BundleCacheError(`bundle public asset missing: ${relative}`, 'public_asset_missing');
    }
    if (sha256File(expected) !== sha256File(copied)) {
      throw new BundleCacheError(`bundle public asset differs: ${relative}`, 'public_asset_mismatch');
    }
  }
  return { checked: sourceFiles.length, public_tree_sha256: sourceTree.sha256 };
}

function processAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error && error.code === 'EPERM';
  }
}

function acquireLock(lockPath, options = {}) {
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  const timeoutMs = options.timeoutMs || LOCK_TIMEOUT_MS;
  const staleMs = options.staleMs || LOCK_STALE_MS;
  const token = `${process.pid}-${crypto.randomBytes(8).toString('hex')}`;
  const payload = JSON.stringify({
    pid: process.pid,
    token,
    created_at: new Date().toISOString(),
  });
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      const descriptor = fs.openSync(lockPath, 'wx', 0o644);
      try {
        fs.writeSync(descriptor, payload);
        fs.fsyncSync(descriptor);
      } finally {
        fs.closeSync(descriptor);
      }
      return { lockPath, token };
    } catch (error) {
      if (!error || error.code !== 'EEXIST') throw error;
    }
    let stale = false;
    try {
      const stat = fs.statSync(lockPath);
      const parsed = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
      const age = Date.now() - stat.mtimeMs;
      if (Date.now() - Date.parse(parsed.created_at || 0) > staleMs) stale = true;
      if (Number.isInteger(parsed.pid) && !processAlive(parsed.pid)) stale = true;
      if (age > staleMs) stale = true;
    } catch (_) {
      try {
        const stat = fs.statSync(lockPath);
        if (Date.now() - stat.mtimeMs > staleMs) stale = true;
      } catch (_) {
        stale = false;
      }
    }
    if (stale) {
      try {
        const quarantine = `${lockPath}.stale.${token}`;
        fs.renameSync(lockPath, quarantine);
        fs.rmSync(quarantine, { force: true });
        continue;
      } catch (_) {
        // Another process won the stale-lock cleanup race; retry.
      }
    }
    if (Date.now() >= deadline) {
      throw new BundleCacheError('timed out waiting for bundle cache lock', 'bundle_cache_lock_timeout');
    }
    sleepSync(LOCK_POLL_MS);
  }
}

function releaseLock(lock) {
  if (!lock) return;
  try {
    const raw = JSON.parse(fs.readFileSync(lock.lockPath, 'utf8'));
    if (raw && raw.token === lock.token) {
      fs.unlinkSync(lock.lockPath);
    }
  } catch (_) {
    // Best-effort release; stale detection recovers abandoned locks.
  }
}

function baseMetrics() {
  return {
    cache_hit: false,
    reason: null,
    lookup_ms: 0,
    verification_ms: 0,
    build_ms: 0,
    bytes_read: 0,
    bytes_written: 0,
    lock_wait_ms: 0,
    measured: true,
    estimated_savings_ms: null,
  };
}

function buildManifest(key, identity, bundleDir) {
  const listed = listBundleFiles(bundleDir);
  if (listed.symlinks.length > 0) {
    throw new BundleCacheError('bundle contains symlinks; refusing persistent cache', 'bundle_symlink');
  }
  const outputs = listed.files
    .map((file) => ({
      path: file.path,
      sha256: sha256File(file.absolute),
      size_bytes: file.size_bytes,
    }))
    .sort((left, right) => left.path.localeCompare(right.path));
  return {
    schema_version: CACHE_SCHEMA_VERSION,
    cache_namespace: CACHE_NAMESPACE,
    cache_key: key,
    identity_sha256: canonicalSha256(identity),
    identity,
    bundle_dir: 'bundle',
    outputs,
    bundle_sha256: canonicalSha256(outputs),
    total_bytes: outputs.reduce((sum, item) => sum + item.size_bytes, 0),
    created_at: new Date().toISOString(),
  };
}

async function buildIntoStage({ resolved, identityResult, bundler, stageDir, deps }) {
  const bundleDir = path.join(stageDir, 'bundle');
  fs.mkdirSync(bundleDir, { recursive: true });
  const buildConfig = identityResult;
  const options = { ...buildConfig.bundleOptions, outDir: bundleDir };
  if (options.publicDir === null || options.publicDir === undefined) delete options.publicDir;
  for (const key of Object.keys(options)) {
    if (options[key] === undefined) delete options[key];
  }
  const buildStart = nowMs();
  try {
    if (deps && typeof deps.bundle === 'function') {
      await deps.bundle(options, { rootDir: resolved.rootDir, stageDir, bundleDir });
    } else {
      if (!bundler || typeof bundler.bundle !== 'function') {
        throw new BundleCacheError('Remotion bundler is unavailable', 'bundler_unavailable');
      }
      await bundler.bundle(options);
    }
  } catch (error) {
    throw new BundleCacheError(`bundle build failed: ${String(error.message || error)}`, 'bundle_build_failed');
  }
  const buildMs = msSince(buildStart);
  if (!fileExistsRegular(path.join(bundleDir, 'index.html'))) {
    throw new BundleCacheError('bundle build did not produce index.html', 'bundle_incomplete');
  }
  verifyPublicCopy(identityResult.resolvedPublicDir, bundleDir);
  return { bundleDir, build_ms: buildMs };
}

async function prepareBundle(options = {}, deps = {}) {
  const metrics = baseMetrics();
  const totalStarted = nowMs();
  const { resolved, identityResult } = await loadSetup(options, deps);
  metrics.total_ms = 0;
  if (resolved.disableCache) {
    metrics.reason = 'cache_disabled';
    metrics.lookup_ms = msSince(totalStarted);
    metrics.total_ms = msSince(totalStarted);
    return {
      ok: true,
      available: false,
      cache_hit: false,
      reason: 'cache_disabled',
      key: identityResult.key,
      identity: identityResult.identity,
      serve_url: null,
      metrics,
    };
  }
  if (!identityResult.complete || !identityResult.key) {
    metrics.reason = `dependency_incomplete:${identityResult.reasons.join(',')}`;
    metrics.lookup_ms = msSince(totalStarted);
    metrics.total_ms = msSince(totalStarted);
    return {
      ok: false,
      available: false,
      cache_hit: false,
      reason: metrics.reason,
      key: null,
      identity: identityResult.identity,
      serve_url: null,
      metrics,
    };
  }
  try {
    ensureCacheRoot(resolved.cacheDir);
  } catch (error) {
    metrics.reason = error.code || 'cache_root_error';
    metrics.lookup_ms = msSince(totalStarted);
    metrics.total_ms = msSince(totalStarted);
    return {
      ok: false,
      available: false,
      cache_hit: false,
      reason: `${metrics.reason}:${String(error.message || error)}`,
      key: identityResult.key,
      identity: identityResult.identity,
      serve_url: null,
      metrics,
    };
  }
  const entryDir = entryDirFor(resolved.cacheDir, identityResult.key);
  const lookupStarted = nowMs();
  if (dirExists(entryDir)) {
    const verificationStarted = nowMs();
    const validation = validateEntry(entryDir, identityResult.key, identityResult.identity);
    metrics.verification_ms = msSince(verificationStarted);
    metrics.bytes_read += validation.bytes_read;
    metrics.lookup_ms = msSince(lookupStarted);
    if (validation.ok) {
      metrics.cache_hit = true;
      metrics.reason = 'hit';
      metrics.total_ms = msSince(totalStarted);
      return {
        ok: true,
        available: true,
        cache_hit: true,
        reason: 'hit',
        key: identityResult.key,
        identity: identityResult.identity,
        serve_url: validation.serve_url,
        bundle_dir: validation.bundle_dir,
        manifest: validation.manifest,
        metrics,
      };
    }
    metrics.reason = validation.reason;
    metrics.error = validation.error;
    metrics.total_ms = msSince(totalStarted);
    return {
      ok: false,
      available: false,
      cache_hit: false,
      reason: validation.reason,
      error: validation.error,
      key: identityResult.key,
      identity: identityResult.identity,
      serve_url: null,
      metrics,
    };
  }
  metrics.lookup_ms = msSince(lookupStarted);

  const lockStarted = nowMs();
  let lock = null;
  let stageDir = null;
  try {
    lock = acquireLock(path.join(resolved.cacheDir, 'locks', `${identityResult.key}.lock`), {
      timeoutMs: resolved.lockTimeoutMs,
      staleMs: resolved.lockStaleMs,
    });
    metrics.lock_wait_ms = msSince(lockStarted);
    // Another process may have completed publication while we waited.
    if (dirExists(entryDir)) {
      const verificationStarted = nowMs();
      const validation = validateEntry(entryDir, identityResult.key, identityResult.identity);
      metrics.verification_ms += msSince(verificationStarted);
      metrics.bytes_read += validation.bytes_read;
      if (validation.ok) {
        metrics.cache_hit = true;
        metrics.reason = 'concurrent_publish_hit';
        metrics.total_ms = msSince(totalStarted);
        return {
          ok: true,
          available: true,
          cache_hit: true,
          reason: 'concurrent_publish_hit',
          key: identityResult.key,
          identity: identityResult.identity,
          serve_url: validation.serve_url,
          bundle_dir: validation.bundle_dir,
          manifest: validation.manifest,
          metrics,
        };
      }
      metrics.reason = validation.reason;
      metrics.error = validation.error;
      metrics.total_ms = msSince(totalStarted);
      return {
        ok: false,
        available: false,
        cache_hit: false,
        reason: validation.reason,
        error: validation.error,
        key: identityResult.key,
        identity: identityResult.identity,
        serve_url: null,
        metrics,
      };
    }
    const tmpRoot = path.join(resolved.cacheDir, 'tmp');
    fs.mkdirSync(tmpRoot, { recursive: true });
    stageDir = fs.mkdtempSync(path.join(tmpRoot, 'build-'));
    const bundleResult = await buildIntoStage({
      resolved,
      identityResult,
      bundler: deps.bundler,
      stageDir,
      deps,
    });
    metrics.build_ms = bundleResult.build_ms;
    const manifest = buildManifest(identityResult.key, identityResult.identity, bundleResult.bundleDir);
    const manifestPath = path.join(stageDir, 'manifest.json');
    writeFileDurable(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    metrics.bytes_written += Buffer.byteLength(JSON.stringify(manifest, null, 2)) + 1;
    metrics.bytes_written += manifest.outputs.reduce((sum, item) => sum + item.size_bytes, 0);
    const stagedValidation = validateEntry(stageDir, identityResult.key, identityResult.identity);
    if (!stagedValidation.ok) {
      throw new BundleCacheError(
        `staged bundle failed validation: ${stagedValidation.reason}: ${stagedValidation.error || ''}`,
        'staged_validation_failed'
      );
    }
    fs.mkdirSync(path.dirname(entryDir), { recursive: true });
    try {
      fs.renameSync(stageDir, entryDir);
      stageDir = null;
    } catch (error) {
      if (dirExists(entryDir)) {
        const validation = validateEntry(entryDir, identityResult.key, identityResult.identity);
        if (validation.ok) {
          metrics.cache_hit = true;
          metrics.reason = 'concurrent_publish_hit';
          metrics.total_ms = msSince(totalStarted);
          return {
            ok: true,
            available: true,
            cache_hit: true,
            reason: 'concurrent_publish_hit',
            key: identityResult.key,
            identity: identityResult.identity,
            serve_url: validation.serve_url,
            bundle_dir: validation.bundle_dir,
            manifest: validation.manifest,
            metrics,
          };
        }
      }
      throw error;
    }
    metrics.reason = 'miss';
    metrics.total_ms = msSince(totalStarted);
    return {
      ok: true,
      available: true,
      cache_hit: false,
      reason: 'miss',
      key: identityResult.key,
      identity: identityResult.identity,
      serve_url: path.join(entryDir, 'bundle'),
      bundle_dir: path.join(entryDir, 'bundle'),
      manifest,
      metrics,
    };
  } catch (error) {
    metrics.reason = error.code || 'bundle_cache_error';
    metrics.error = String(error.message || error);
    metrics.total_ms = msSince(totalStarted);
    return {
      ok: false,
      available: false,
      cache_hit: false,
      reason: metrics.reason,
      error: metrics.error,
      key: identityResult.key,
      identity: identityResult.identity,
      serve_url: null,
      metrics,
    };
  } finally {
    if (stageDir) {
      try {
        fs.rmSync(stageDir, { recursive: true, force: true });
      } catch (_) {
        // best-effort cleanup of private staging directory
      }
    }
    releaseLock(lock);
  }
}

async function buildEphemeralBundle(options = {}, deps = {}) {
  const { resolved, identityResult } = await loadSetup(options, deps);
  if (!identityResult.bundleOptions) {
    throw new BundleCacheError('bundle setup is incomplete', 'setup_incomplete');
  }
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'stickman-bundle-ephemeral-'));
  const bundleDir = path.join(tempRoot, 'bundle');
  fs.mkdirSync(bundleDir, { recursive: true });
  const bundleOptions = { ...identityResult.bundleOptions, outDir: bundleDir };
  if (bundleOptions.publicDir === null || bundleOptions.publicDir === undefined) delete bundleOptions.publicDir;
  for (const key of Object.keys(bundleOptions)) {
    if (bundleOptions[key] === undefined) delete bundleOptions[key];
  }
  const started = nowMs();
  try {
    if (deps && typeof deps.bundle === 'function') {
      await deps.bundle(bundleOptions, { rootDir: resolved.rootDir, stageDir: tempRoot, bundleDir });
    } else {
      if (!deps.bundler || typeof deps.bundler.bundle !== 'function') {
        throw new BundleCacheError('Remotion bundler is unavailable', 'bundler_unavailable');
      }
      await deps.bundler.bundle(bundleOptions);
    }
    if (!fileExistsRegular(path.join(bundleDir, 'index.html'))) {
      throw new BundleCacheError('ephemeral bundle missing index.html', 'bundle_incomplete');
    }
    return {
      ok: true,
      serve_url: bundleDir,
      bundle_dir: bundleDir,
      build_ms: msSince(started),
      cleanup: () => {
        try {
          fs.rmSync(tempRoot, { recursive: true, force: true });
        } catch (_) {
          // best-effort temp cleanup
        }
      },
    };
  } catch (error) {
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    } catch (_) {
      // best-effort temp cleanup
    }
    throw error;
  }
}

function parseCliArgs(argv) {
  const args = {};
  const positional = [];
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (item.startsWith('--')) {
      const equals = item.indexOf('=');
      let key;
      let value;
      if (equals >= 0) {
        key = item.slice(2, equals);
        value = item.slice(equals + 1);
      } else {
        key = item.slice(2);
        const next = argv[index + 1];
        if (next !== undefined && !next.startsWith('--')) {
          value = next;
          index += 1;
        } else {
          value = true;
        }
      }
      if (Object.prototype.hasOwnProperty.call(args, key)) {
        args[key] = Array.isArray(args[key]) ? [...args[key], value] : [args[key], value];
      } else {
        args[key] = value;
      }
    } else {
      positional.push(item);
    }
  }
  return { args, positional };
}

function optionsFromCli(args) {
  const externalSources = [];
  for (const [key, value] of Object.entries(args)) {
    if (key === 'external-source' || key === 'external-source-path') {
      const values = Array.isArray(value) ? value : [value];
      for (const entry of values) {
        const separator = String(entry).indexOf('::');
        if (separator > 0) {
          externalSources.push({
            label: String(entry).slice(0, separator),
            path: String(entry).slice(separator + 2),
          });
        } else {
          externalSources.push(String(entry));
        }
      }
    }
  }
  return {
    entryPoint: args.entry || args['entry-point'],
    rootDir: args['root-dir'],
    publicDir: args['public-dir'],
    cacheDir: args['cache-dir'],
    nodeModulesRoot: args['node-modules-root'] || args['node-modules'],
    projectRoot: args['project-root'],
    disableCache: args['disable-cache'] === true || args['no-bundle-cache'] === true,
    externalSources,
  };
}

async function loadRealBundler(rootDir, nodeModulesRoot) {
  const modules = nodeModulesRoot || path.join(rootDir, 'node_modules');
  return require(path.join(modules, '@remotion', 'bundler'));
}

async function main(argv) {
  const { args, positional } = parseCliArgs(argv);
  const command = positional[0] || 'prepare';
  if (command === 'inspect') {
    const { resolved, buildConfig, identityResult } = await loadSetup(optionsFromCli(args));
    process.stdout.write(
      `${JSON.stringify(
        {
          ok: identityResult.complete,
          key: identityResult.key,
          complete: identityResult.complete,
          reasons: identityResult.reasons,
          identity: identityResult.identity,
          build_config_source: buildConfig.source,
          public_dir_source: identityResult.publicDirSource,
          cache_dir: resolved.cacheDir,
        },
        null,
        2
      )}\n`
    );
    return identityResult.complete ? 0 : 1;
  }
  if (command !== 'prepare') {
    throw new BundleCacheError(`unknown command: ${command}`, 'invalid_command');
  }
  const options = optionsFromCli(args);
  let deps = {};
  try {
    if (!options.disableCache) {
      const resolvedRoot = path.resolve(options.rootDir || process.cwd());
      deps.bundler = await loadRealBundler(resolvedRoot, options.nodeModulesRoot && path.resolve(options.nodeModulesRoot));
    } else {
      const resolvedRoot = path.resolve(options.rootDir || process.cwd());
      deps.bundler = await loadRealBundler(resolvedRoot, options.nodeModulesRoot && path.resolve(options.nodeModulesRoot));
    }
  } catch (error) {
    process.stdout.write(
      `BUNDLE_RESULT=${JSON.stringify({
        ok: false,
        available: false,
        reason: 'bundler_unavailable',
        error: String(error.message || error),
      })}\n`
    );
    return 1;
  }
  const result = await prepareBundle(options, deps);
  process.stdout.write(
    `BUNDLE_RESULT=${JSON.stringify({
      ok: result.ok,
      available: result.available,
      cache_hit: result.cache_hit,
      reason: result.reason,
      key: result.key,
      serve_url: result.serve_url,
      bundle_dir: result.bundle_dir,
      metrics: result.metrics,
      error: result.error || null,
    })}\n`
  );
  return result.ok && result.available ? 0 : 1;
}

module.exports = {
  CACHE_NAMESPACE,
  CACHE_SCHEMA_VERSION,
  IDENTITY_SCHEMA_VERSION,
  CACHE_MARKER_FILENAME,
  CACHE_MARKER_OWNER,
  DEFAULT_RELATIVE_CACHE_DIR,
  BundleCacheError,
  canonicalJson,
  canonicalSha256,
  sha256Text,
  sha256File,
  fingerprintPath,
  computeIdentity,
  loadSetup,
  prepareBundle,
  buildEphemeralBundle,
  validateEntry,
  ensureCacheRoot,
  acquireLock,
  releaseLock,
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
          code: error.code || 'bundle_cache_error',
          error: String((error && error.message) || error),
        })}\n`
      );
      process.exitCode = 1;
    });
}
