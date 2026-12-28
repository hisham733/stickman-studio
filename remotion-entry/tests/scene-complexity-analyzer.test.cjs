'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const analyzer = require(path.join(__dirname, '..', 'scripts', 'scene-complexity-analyzer.cjs'));

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const ANALYZER_PATH = path.join(__dirname, '..', 'scripts', 'scene-complexity-analyzer.cjs');

let passed = 0;
function test(name, body) {
  body();
  passed += 1;
  process.stdout.write(`ok ${passed} - ${name}\n`);
}

function lineOf(content, needle) {
  const index = content.indexOf(needle);
  assert.ok(index >= 0, `fixture contains ${needle}`);
  return content.slice(0, index).split('\n').length;
}

function makeFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scene-complexity-fixture-'));
  const src = path.join(root, 'src');
  fs.mkdirSync(src, { recursive: true });
  const staticLines = [
    'import React from "react";',
    'function seededValue(seed: number, index: number): number { return seed + index; }',
    'export function Scene1() {',
    '  return (',
    '    <g>',
    '      <defs>',
    '        <filter id="soft" x="-20%" y="-20%" width="140%" height="140%">',
    '          <feDropShadow dx="0" dy="4" stdDeviation="3" />',
    '        </filter>',
    '        <filter id="grain" x="0" y="0" width="100%" height="100%">',
    '          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="7" />',
    '        </filter>',
    '        <pattern id="dots" width="10" height="10" patternUnits="userSpaceOnUse">',
    '          <circle cx="1" cy="1" r="1" />',
    '        </pattern>',
    '        <linearGradient id="dup" />',
    '        <linearGradient id="dup" />',
    '      </defs>',
    '      <rect width={1080} height={1920} fill="url(#dots)" />',
    '      <g filter="url(#soft)">',
    '        <rect width={100} height={100} />',
    '      </g>',
    '      <rect width={1080} height={1920} filter="url(#grain)" opacity={0.4} />',
    '      {Array.from({ length: 4 }, (_, i) => (',
    '        <circle key={i} cx={Math.sin(i) * 100} cy={seededValue(1, i)} />',
    '      ))}',
    '    </g>',
    '  );',
    '}',
  ];
  const animatedLines = [
    'import React from "react";',
    'export function Scene2({ frame, progress }: { frame: number; progress: number }) {',
    '  return (',
    '    <g>',
    '      <rect x={progress * 100} filter="url(#missing)" />',
    '      <g style={{ filter: `blur(${progress * 4}px)` }}>',
    '        <circle cx={frame} cy={0} r={10} />',
    '      </g>',
    '      <g style={{ filter: "blur(10px)" }}>',
    '        <path d="M0 0" fill="url(#dots)" />',
    '      </g>',
    '      {Array.from({ length: 3 }, (_, i) => <path key={i} d="M0 0" />)}',
    '      {items.map((item) => <g key={item}>{item}</g>)}',
    '    </g>',
    '  );',
    '}',
  ];
  const staticContent = staticLines.join('\n');
  const animatedContent = animatedLines.join('\n');
  fs.writeFileSync(path.join(src, 'StaticScene.tsx'), `${staticContent}\n`);
  fs.writeFileSync(path.join(src, 'AnimatedScene.tsx'), `${animatedContent}\n`);
  return { root, src, staticContent, animatedContent };
}

test('analyzer fixture reports filters, turbulence, full-frame patterns, mappings, duplicates and component signals', () => {
  const fixture = makeFixture();
  try {
    const target = analyzer.analyzeTarget('src', { root: fixture.root, name: 'fixture' });
    const s = target.summary;
    assert.equal(target.name, 'fixture');
    assert.equal(target.files.length, 2);
    assert.equal(target.evidence.staticIndicators, true);
    assert.equal(target.evidence.measuredBottlenecks, false);
    assert.equal(target.evidence.thresholdApplied, false);
    assert.deepEqual(target.measuredBottlenecks, []);
    assert.equal(s.filterDefinitionCount, 2);
    assert.equal(s.turbulenceFilterDefinitionCount, 1);
    assert.equal(s.shadowFilterDefinitionCount, 1);
    assert.equal(s.blurFilterDefinitionCount, 0);
    assert.equal(s.filterReferenceCount, 3);
    assert.equal(s.fullFrameFilterReferenceCount, 1);
    assert.equal(s.turbulencePrimitiveCount, 1);
    assert.equal(s.patternDefinitionCount, 1);
    assert.equal(s.patternReferenceCount, 2);
    assert.equal(s.fullFramePatternFillCount, 1);
    assert.equal(s.cssFilterExpressionCount, 2);
    assert.equal(s.mappedElementCount, 3);
    assert.equal(s.mapCallCount, 1);
    assert.equal(s.arrayFromCallCount, 2);
    assert.equal(s.duplicateDefinitionIdCount, 1);
    assert.equal(s.staticCandidateCount, 1);
    assert.equal(s.animatedComponentCount, 1);
    assert.ok(s.potentialRepeatedComputationCount >= 2, 'math/seeded calls detected');

    const softFilter = target.filterDefinitions.find((entry) => entry.id === 'soft');
    assert.ok(softFilter, 'soft filter found');
    assert.deepEqual(softFilter.categories, ['shadow']);
    assert.equal(softFilter.region.width, '140%');
    assert.equal(softFilter.regionAreaMultiplier, 1.96);
    assert.equal(softFilter.file, 'src/StaticScene.tsx');
    assert.equal(softFilter.line, lineOf(fixture.staticContent, 'id="soft"'));

    const turbulence = target.turbulencePrimitives[0];
    assert.equal(turbulence.filterId, 'grain');
    assert.equal(turbulence.baseFrequency, '0.8');
    assert.equal(turbulence.numOctaves, '2');
    assert.equal(turbulence.seed, '7');
    assert.equal(turbulence.file, 'src/StaticScene.tsx');
    assert.equal(turbulence.line, lineOf(fixture.staticContent, '<feTurbulence'));

    const fullFrameFilter = target.fullFrameFilters[0];
    assert.equal(fullFrameFilter.id, 'grain');
    assert.equal(fullFrameFilter.component, 'Scene1');
    assert.equal(fullFrameFilter.line, lineOf(fixture.staticContent, 'filter="url(#grain)"'));

    const patternDef = target.patternDefinitions[0];
    assert.equal(patternDef.id, 'dots');
    assert.equal(patternDef.patternUnits, 'userSpaceOnUse');
    assert.equal(patternDef.line, lineOf(fixture.staticContent, 'id="dots"'));

    const fullFramePattern = target.fullFramePatterns[0];
    assert.equal(fullFramePattern.id, 'dots');
    assert.equal(fullFramePattern.attribute, 'fill');
    assert.equal(fullFramePattern.line, lineOf(fixture.staticContent, 'fill="url(#dots)"'));

    const duplicate = target.duplicateDefinitionIds[0];
    assert.equal(duplicate.id, 'dup');
    assert.equal(duplicate.definitions.length, 2);
    assert.equal(duplicate.definitions[0].line, lineOf(fixture.staticContent, '<linearGradient id="dup" />'));
    assert.equal(
      duplicate.definitions[1].line,
      lineOf(fixture.staticContent, '<linearGradient id="dup" />') + 1,
    );

    const staticNames = target.staticCandidates.map((entry) => entry.name);
    const animatedNames = target.animatedCandidates.map((entry) => entry.name);
    assert.ok(staticNames.includes('Scene1'));
    assert.ok(animatedNames.includes('Scene2'));

    const missing = target.unresolvedReferences.find((entry) => entry.id === 'missing');
    assert.ok(missing, 'missing filter reference reported');
    assert.equal(missing.reason, 'undefined-filter-reference');
    assert.equal(missing.file, 'src/AnimatedScene.tsx');
    assert.equal(missing.line, lineOf(fixture.animatedContent, 'filter="url(#missing)"'));

    const cssExpressions = target.cssFilterExpressions.map((entry) => entry.kind);
    assert.deepEqual(cssExpressions, ['blur', 'blur']);
    assert.ok(
      target.potentialRepeatedComputations.some(
        (entry) => entry.kind === 'math-call' && entry.name === 'sin' && entry.component === 'Scene1',
      ),
      'Math.sin detected inside component',
    );
    assert.ok(
      target.potentialRepeatedComputations.some(
        (entry) => entry.kind === 'seeded-call' && entry.name === 'seededValue',
      ),
      'seededValue detected',
    );

    assert.ok(target.scenes.some((scene) => scene.name === 'Scene1' && scene.summary.staticCandidateCount === 1));
    assert.ok(target.scenes.some((scene) => scene.name === 'Scene2' && scene.summary.animatedComponentCount === 1));
  } finally {
    fs.rmSync(fixture.root, { recursive: true, force: true });
  }
});

test('analyzer formats human and JSON reports with evidence distinction and no thresholds', () => {
  const fixture = makeFixture();
  try {
    const report = analyzer.analyzeRepository({ root: fixture.root, targets: ['src'] });
    assert.equal(report.schemaVersion, 1);
    assert.equal(report.evidenceClass, 'static-source-indicator');
    assert.deepEqual(report.thresholdsApplied, []);
    assert.deepEqual(report.measuredBottlenecks, []);
    assert.match(report.evidenceNote, /not measured performance bottlenecks/i);
    const target = report.targets[0];
    assert.equal(target.name, 'src');
    const human = analyzer.formatHumanReport(report);
    assert.match(human, /Scene Complexity Analyzer Report/);
    assert.match(human, /Evidence: static source indicators only; measured bottlenecks: none; thresholds: none/);
    assert.match(human, /src\/StaticScene\.tsx:\d+/);
    assert.match(human, /\[FULL-FRAME\]/);
    assert.doesNotMatch(human, /\b(?:PASS|FAIL)\b/);

    const json = JSON.parse(JSON.stringify(report));
    assert.equal(json.targets[0].summary.turbulencePrimitiveCount, 1);
    assert.equal(json.targets[0].filterDefinitions.length, 2);
  } finally {
    fs.rmSync(fixture.root, { recursive: true, force: true });
  }
});

test('standalone CLI supports JSON, human and help output without render gates', () => {
  const fixture = makeFixture();
  try {
    const jsonRun = spawnSync(
      process.execPath,
      [ANALYZER_PATH, '--root', fixture.root, '--target', 'src', '--format', 'json'],
      { encoding: 'utf8' },
    );
    assert.equal(jsonRun.status, 0, jsonRun.stderr);
    const report = JSON.parse(jsonRun.stdout);
    assert.equal(report.targets[0].summary.filterReferenceCount, 3);
    assert.deepEqual(report.thresholdsApplied, []);

    const humanRun = spawnSync(
      process.execPath,
      [ANALYZER_PATH, '--root', fixture.root, '--target', 'src'],
      { encoding: 'utf8' },
    );
    assert.equal(humanRun.status, 0, humanRun.stderr);
    assert.match(humanRun.stdout, /^# Scene Complexity Analyzer Report/);

    const helpRun = spawnSync(process.execPath, [ANALYZER_PATH, '--help'], { encoding: 'utf8' });
    assert.equal(helpRun.status, 0, helpRun.stderr);
    assert.match(helpRun.stdout, /No render, no thresholds, no pass\/fail gate/);
  } finally {
    fs.rmSync(fixture.root, { recursive: true, force: true });
  }
});

test('analyzer baselines on existing compositions match known static facts', () => {
  const subq = analyzer.analyzeTarget('remotion-entry/src/last-signal-subq', {
    root: REPO_ROOT,
    name: 'last-signal-subq',
  });
  assert.equal(subq.summary.turbulencePrimitiveCount, 1);
  assert.equal(subq.summary.turbulenceFilterDefinitionCount, 1);
  assert.equal(subq.summary.filterReferenceCount, 35);
  assert.equal(subq.summary.fullFrameFilterReferenceCount, 1);
  const turbulence = subq.turbulencePrimitives[0];
  assert.equal(turbulence.filterId, 'filmGrain');
  assert.match(turbulence.file, /last-signal-subq\/components\/Defs\.tsx$/);
  assert.ok(turbulence.line >= 1);
  const fullFrameFilter = subq.fullFrameFilters[0];
  assert.equal(fullFrameFilter.id, 'filmGrain');
  assert.match(fullFrameFilter.file, /last-signal-subq\/components\/Fx\.tsx$/);

  const studio = analyzer.analyzeTarget('remotion-entry/src/studio', {
    root: REPO_ROOT,
    name: 'studio',
  });
  assert.equal(studio.summary.filterDefinitionCount, 0);
  assert.equal(studio.summary.filterReferenceCount, 0);
  assert.equal(studio.summary.turbulencePrimitiveCount, 0);
  const studioStatic = studio.staticCandidates.map((entry) => entry.name);
  for (const name of ['Stars', 'StreetBackdrop', 'WarehouseBackdrop', 'ForestBackdrop', 'StudioBackdrop']) {
    assert.ok(studioStatic.includes(name), `studio static candidate ${name}`);
  }

  const mini = analyzer.analyzeTarget('productions/mini_periscope', {
    root: REPO_ROOT,
    name: 'production:mini_periscope',
  });
  assert.equal(mini.summary.filterReferenceCount, 5);
  assert.equal(mini.summary.patternDefinitionCount, 3);
  assert.ok(mini.mappedElements.some((entry) => entry.kind === 'repeat-helper' && entry.name === 'seq'));
  assert.equal(mini.summary.fullFramePatternFillCount, 1);

  const lastInch = analyzer.analyzeTarget('remotion-entry/src/last-inch', {
    root: REPO_ROOT,
    name: 'last-inch',
  });
  assert.ok(
    lastInch.duplicateDefinitionIds.some((entry) => entry.id === 'liHaze' && entry.definitions.length === 2),
    'existing duplicate liHaze definition IDs reported',
  );
});

process.stdout.write(`1..${passed}\n`);
