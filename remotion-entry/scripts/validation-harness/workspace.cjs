'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');

const COPY_SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '.cache',
  '.remotion',
  'out',
  'review',
  'session-analysis',
  '.venv',
  '__pycache__',
]);

const ENTRY_WORKSPACE_PATHS = [
  'remotion-entry/src',
  'remotion-entry/package.json',
  'remotion-entry/tsconfig.json',
  'remotion-entry/remotion.config.ts',
];

function toPosix(value) {
  return value.split(path.sep).join('/');
}

function isInside(parent, child) {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function assertOutputIsolated(options) {
  const outputDir = path.resolve(options.outputDir);
  const workDir = path.resolve(options.workDir);
  const repoRoot = path.resolve(options.repoRoot);
  if (!isInside(workDir, outputDir)) {
    throw new ValidationError(
      `experimental output must stay inside work dir: ${outputDir} is outside ${workDir}`,
      'output_not_isolated',
    );
  }
  const segments = outputDir.split(path.sep);
  if (segments.includes('deliverables')) {
    throw new ValidationError(
      `experimental output must never be written under a deliverables directory: ${outputDir}`,
      'output_not_isolated',
    );
  }
  if (
    outputDir === repoRoot ||
    isInside(path.join(repoRoot, 'remotion-entry', 'src'), outputDir) ||
    isInside(path.join(repoRoot, 'productions'), outputDir)
  ) {
    throw new ValidationError(
      `experimental output must not modify approved source or production folders: ${outputDir}`,
      'output_not_isolated',
    );
  }
  return outputDir;
}

function assertCandidateWorkspaceIsolated(options) {
  const workspaceRoot = path.resolve(options.workspaceRoot);
  const repoRoot = path.resolve(options.repoRoot);
  if (workspaceRoot === repoRoot) {
    throw new ValidationError(
      'candidate workspace must be an isolated copy, not the approved repository root',
      'candidate_not_isolated',
    );
  }
  if (
    isInside(path.join(repoRoot, 'remotion-entry', 'src'), workspaceRoot) ||
    isInside(path.join(repoRoot, 'productions'), workspaceRoot)
  ) {
    throw new ValidationError(
      `candidate workspace must not live inside approved source: ${workspaceRoot}`,
      'candidate_not_isolated',
    );
  }
  return workspaceRoot;
}

function collectDeliverableHashes(repoRoot) {
  const result = {};
  const productionsRoot = path.join(repoRoot, 'productions');
  if (!fs.existsSync(productionsRoot)) return result;
  for (const entry of fs.readdirSync(productionsRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory()) continue;
    const deliverablesDir = path.join(productionsRoot, entry.name, 'deliverables');
    if (!fs.existsSync(deliverablesDir) || !fs.statSync(deliverablesDir).isDirectory()) continue;
    const walk = (dir) => {
      for (const child of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        const full = path.join(dir, child.name);
        if (child.isDirectory()) walk(full);
        else if (child.isFile()) {
          result[toPosix(path.relative(repoRoot, full))] = sha256File(full);
        }
      }
    };
    walk(deliverablesDir);
  }
  return result;
}

function assertDeliverablesUnchanged(before, after) {
  const keys = Array.from(new Set([...Object.keys(before || {}), ...Object.keys(after || {})])).sort();
  const changes = [];
  for (const key of keys) {
    if ((before || {})[key] !== (after || {})[key]) {
      changes.push({ file: key, before: (before || {})[key] || null, after: (after || {})[key] || null });
    }
  }
  if (changes.length > 0) {
    throw new ValidationError(
      `approved deliverables changed during validation: ${changes.map((item) => item.file).join(', ')}`,
      'approved_deliverables_modified',
      { changes },
    );
  }
  return { ok: true, checked_files: keys.length, changes: [] };
}

function copyRecursive(source, destination) {
  const stat = fs.statSync(source);
  if (stat.isDirectory()) {
    fs.mkdirSync(destination, { recursive: true });
    for (const entry of fs.readdirSync(source, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.isDirectory() && COPY_SKIP_DIRS.has(entry.name)) continue;
      copyRecursive(path.join(source, entry.name), path.join(destination, entry.name));
    }
  } else if (stat.isFile()) {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(source, destination);
  }
}

function includesForTarget(target) {
  const paths = [...ENTRY_WORKSPACE_PATHS];
  if (target && target.production && target.production.startsWith('productions/')) {
    paths.push(target.production);
  }
  return paths;
}

function materializeCandidateWorkspace(options) {
  const repoRoot = path.resolve(options.repoRoot);
  const destination = path.resolve(options.destination);
  assertCandidateWorkspaceIsolated({ workspaceRoot: destination, repoRoot });
  if (fs.existsSync(destination) && fs.readdirSync(destination).length > 0 && !options.overwrite) {
    throw new ValidationError(`candidate workspace already exists: ${destination}`, 'workspace_exists');
  }
  if (options.overwrite && fs.existsSync(destination)) {
    fs.rmSync(destination, { recursive: true, force: true });
  }
  fs.mkdirSync(destination, { recursive: true });
  const includePaths = options.includePaths || includesForTarget(options.target);
  for (const rel of includePaths) {
    const source = path.join(repoRoot, rel);
    if (!fs.existsSync(source)) continue;
    copyRecursive(source, path.join(destination, rel));
  }
  const sourceNodeModules = path.join(repoRoot, 'remotion-entry', 'node_modules');
  const destinationNodeModules = path.join(destination, 'remotion-entry', 'node_modules');
  let nodeModulesLinked = false;
  if (fs.existsSync(sourceNodeModules) && !fs.existsSync(destinationNodeModules)) {
    try {
      fs.mkdirSync(path.dirname(destinationNodeModules), { recursive: true });
      fs.symlinkSync(sourceNodeModules, destinationNodeModules, 'dir');
      nodeModulesLinked = true;
    } catch (_) {
      nodeModulesLinked = false;
    }
  }
  const overlaidFiles = [];
  const overlay = options.overlay || (options.candidate && options.candidate.overlay) || [];
  const overlayEntries = Array.isArray(overlay)
    ? overlay
    : Object.entries(overlay).map(([destFile, value]) => ({ destFile, content: value }));
  for (const entry of overlayEntries) {
    const destRel = toPosix(entry.destFile || entry.to || entry.destination);
    if (!destRel || destRel.startsWith('..') || path.isAbsolute(destRel)) {
      throw new ValidationError(`invalid overlay destination: ${destRel}`, 'invalid_overlay');
    }
    const destPath = path.join(destination, destRel);
    if (!isInside(destination, destPath)) {
      throw new ValidationError(`overlay escapes candidate workspace: ${destRel}`, 'invalid_overlay');
    }
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    if (entry.content !== undefined) {
      fs.writeFileSync(destPath, String(entry.content));
    } else if (entry.sourceFile || entry.from) {
      const fromRel = entry.sourceFile || entry.from;
      const fromPath = path.isAbsolute(fromRel) ? fromRel : path.join(repoRoot, fromRel);
      if (!fs.existsSync(fromPath)) {
        throw new ValidationError(`overlay source not found: ${fromRel}`, 'invalid_overlay');
      }
      copyRecursive(fromPath, destPath);
    } else {
      throw new ValidationError(`overlay entry needs content or sourceFile: ${destRel}`, 'invalid_overlay');
    }
    overlaidFiles.push(destRel);
  }
  return {
    workspace_root: destination,
    isolated: true,
    include_paths: includePaths,
    overlaid_files: overlaidFiles,
    node_modules_linked: nodeModulesLinked,
  };
}

function resolveWorkspaceEntry(repoRoot, workspaceRoot, target) {
  const inWorkspace = path.join(workspaceRoot, target.entryPoint);
  if (fs.existsSync(inWorkspace)) return inWorkspace;
  const inRepo = path.join(repoRoot, target.entryPoint);
  if (workspaceRoot === repoRoot && fs.existsSync(inRepo)) return inRepo;
  return inWorkspace;
}

module.exports = {
  ENTRY_WORKSPACE_PATHS,
  toPosix,
  isInside,
  sha256File,
  assertOutputIsolated,
  assertCandidateWorkspaceIsolated,
  collectDeliverableHashes,
  assertDeliverablesUnchanged,
  copyRecursive,
  includesForTarget,
  materializeCandidateWorkspace,
  resolveWorkspaceEntry,
};
