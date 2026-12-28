'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '.cache',
  '.remotion',
  'out',
  'deliverables',
  'review',
  'session-analysis',
  'public',
  '.venv',
  '__pycache__',
]);

function toPosix(value) {
  return value.split(path.sep).join('/');
}

function isSourceFile(filePath) {
  return SOURCE_EXTENSIONS.has(path.extname(filePath));
}

function collectSourceFiles(directory, skipNames = SKIP_DIRS) {
  const results = [];
  if (!fs.existsSync(directory)) return results;
  const stat = fs.statSync(directory);
  if (stat.isFile()) {
    if (isSourceFile(directory)) results.push(directory);
    return results;
  }
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!skipNames.has(entry.name)) results.push(...collectSourceFiles(path.join(directory, entry.name), skipNames));
    } else if (entry.isFile() && isSourceFile(path.join(directory, entry.name))) {
      results.push(path.join(directory, entry.name));
    }
  }
  return results;
}

function resolveRelativeImport(repoRoot, fromFile, specifier) {
  if (!specifier.startsWith('.')) return null;
  const base = path.resolve(path.dirname(path.join(repoRoot, fromFile)), specifier);
  const candidates = [];
  const repoAbs = path.resolve(repoRoot);
  if (!(base === repoAbs || base.startsWith(repoAbs + path.sep))) {
    if (!fs.existsSync(base)) return null;
  }
  candidates.push(base);
  for (const ext of ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json']) candidates.push(`${base}${ext}`);
  for (const ext of ['.ts', '.tsx', '.js', '.jsx']) candidates.push(path.join(base, `index${ext}`));
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return toPosix(path.relative(repoRoot, candidate));
    }
  }
  return null;
}

function extractImportSpecifiers(source) {
  const specifiers = [];
  const patterns = [
    /\bimport\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g,
    /\bexport\s+(?:type\s+)?(?:\*|\{[\s\S]*?\})\s+from\s+["']([^"']+)["']/g,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(source))) specifiers.push(match[1]);
  }
  return specifiers;
}

function buildImportGraph(repoRoot, options = {}) {
  const sourceDirs = options.sourceDirs || ['remotion-entry/src', 'productions/mini_periscope'];
  const files = new Set();
  for (const dir of sourceDirs) {
    for (const file of collectSourceFiles(path.join(repoRoot, dir))) {
      files.add(toPosix(path.relative(repoRoot, file)));
    }
  }
  for (const extra of options.extraFiles || []) {
    const abs = path.join(repoRoot, extra);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) files.add(toPosix(path.relative(repoRoot, abs)));
  }
  const graph = {};
  const queue = Array.from(files);
  while (queue.length > 0) {
    const rel = queue.shift();
    if (graph[rel]) continue;
    const abs = path.join(repoRoot, rel);
    if (!fs.existsSync(abs)) {
      graph[rel] = { imports: [], rawImports: [] };
      continue;
    }
    const source = fs.readFileSync(abs, 'utf8');
    const rawImports = extractImportSpecifiers(source);
    const imports = [];
    for (const specifier of rawImports) {
      const resolved = resolveRelativeImport(repoRoot, rel, specifier);
      if (!resolved) continue;
      imports.push(resolved);
      if (!graph[resolved]) {
        if (isSourceFile(resolved)) queue.push(resolved);
        else graph[resolved] = { imports: [], rawImports: [] };
      }
    }
    graph[rel] = { imports, rawImports };
  }
  return graph;
}

function expandChangedFiles(repoRoot, entries) {
  const result = [];
  for (const entry of entries || []) {
    const normalized = toPosix(String(entry));
    const abs = path.join(repoRoot, normalized);
    if (fs.existsSync(abs)) {
      const stat = fs.statSync(abs);
      if (stat.isDirectory()) {
        for (const file of collectSourceFiles(abs)) result.push(toPosix(path.relative(repoRoot, file)));
      } else {
        result.push(normalized);
      }
    } else {
      result.push(normalized);
    }
  }
  return Array.from(new Set(result)).sort();
}

function closureOf(graph, startFiles) {
  const seen = new Set();
  const queue = [...startFiles];
  while (queue.length > 0) {
    const current = queue.shift();
    if (seen.has(current)) continue;
    seen.add(current);
    const node = graph[current];
    if (!node) continue;
    for (const next of node.imports || []) {
      if (!seen.has(next)) queue.push(next);
    }
  }
  return seen;
}

function identifyAffectedTargets(repoRoot, candidate, targets, options = {}) {
  const extraFiles = [
    ...(candidate.changedFiles || []),
    ...(candidate.integrationFiles || []),
  ];
  const graph = buildImportGraph(repoRoot, {
    sourceDirs: options.sourceDirs,
    extraFiles,
  });
  const candidateStart = expandChangedFiles(repoRoot, extraFiles);
  const candidateClosure = closureOf(graph, candidateStart);
  const affected = [];
  const unaffected = [];
  for (const target of targets) {
    const targetStart = expandChangedFiles(repoRoot, target.compositionRoots || []);
    const targetClosure = closureOf(graph, targetStart);
    const overlap = [];
    for (const file of candidateClosure) {
      if (targetClosure.has(file)) overlap.push(file);
    }
    for (const rootPrefix of target.moduleRoots || []) {
      for (const file of candidateClosure) {
        if (file === rootPrefix || file.startsWith(`${rootPrefix}/`)) overlap.push(file);
      }
    }
    const matched = Array.from(new Set(overlap)).sort();
    if (matched.length > 0) {
      affected.push({
        target_id: target.id,
        composition_id: target.compositionId,
        related_composition_ids: target.relatedCompositionIds || [target.compositionId],
        matched_files: matched,
        reason: `changed file dependency closure intersects ${target.id} composition closure or module root`,
      });
    } else {
      unaffected.push({
        target_id: target.id,
        composition_id: target.compositionId,
        reason: 'changed file dependency closure does not intersect this composition',
      });
    }
  }
  return {
    affected,
    unaffected,
    candidate_closure_files: Array.from(candidateClosure).sort(),
  };
}

module.exports = {
  SOURCE_EXTENSIONS,
  buildImportGraph,
  expandChangedFiles,
  closureOf,
  identifyAffectedTargets,
  collectSourceFiles,
};
