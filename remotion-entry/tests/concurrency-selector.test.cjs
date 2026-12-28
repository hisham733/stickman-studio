'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const selector = require(path.join(__dirname, '..', 'scripts', 'concurrency-selector.cjs'));
const graphics = require(path.join(__dirname, '..', 'scripts', 'graphics-backend.cjs'));

const RENDER = {
  targetId: 'test-render',
  compositionId: 'StudioFilm',
  width: 1080,
  height: 1920,
  fps: 30,
  frameCount: 90,
  sampleFrameSet: 'frames-0-89',
  scale: 1,
  codec: 'h264',
  crf: 18,
  preset: 'medium',
  imageFormat: 'png',
  scene_key: 'scene-test',
  cache_state: 'warm',
};

const GRAPHICS_REPORT = {
  schemaVersion: '1.0',
  requested: { profile: 'deterministic', outputPolicy: 'pixel_locked' },
  resolvedProfile: 'deterministic',
  selected: {
    backend: 'swiftshader',
    kind: 'software',
    vendor: 'SwiftShader',
    gl: null,
    glRenderer: 'ANGLE (Google, SwiftShader)',
    hardwareAccelerated: false,
    hardwareEncoding: false,
  },
  fallbackReason: null,
};

function baseContext(overrides = {}) {
  const context = {
    schema_version: '1.0',
    platform: 'linux',
    arch: 'x64',
    host: 'test-host',
    cpu: {
      model: 'Fake CPU',
      physical_cores: 4,
      physical_source: 'provided',
      logical_cores: 8,
      effective_logical: 4,
      affinity: [0, 1, 2, 3, 4, 5, 6, 7],
      cpuset: null,
      container_quota_cpus: 4,
      container_quota_available: true,
      cpuset_available: false,
      affinity_available: true,
      reasons: [],
    },
    container: {
      cpu_quota_cpus: 4,
      cpuset: null,
      memory_limit_bytes: null,
      memory_used_bytes: null,
    },
    memory: {
      total_bytes: 16 * 1024 ** 3,
      available_bytes: 8 * 1024 ** 3,
      host_total_bytes: 16 * 1024 ** 3,
      host_available_bytes: 8 * 1024 ** 3,
      cgroup_limit_bytes: null,
      cgroup_used_bytes: null,
      cgroup_available_bytes: null,
    },
    swap: {
      total_bytes: 2 * 1024 ** 3,
      free_bytes: 1024 ** 3,
      used_bytes: 1024 ** 3,
      pressure: { some_avg10: 0, full_avg10: 0 },
      pressure_source: 'proc',
    },
    pressure: {
      memory: { some_avg10: 0, full_avg10: 0 },
      memory_source: 'proc',
      cpu: { some_avg10: 5, full_avg10: 0 },
      cpu_source: 'proc',
    },
    load: { load1: 1.0, load5: 1.0, load15: 1.0, per_logical_cpu: 0.25 },
    governor: 'powersave',
    frequency: { avg_mhz: 2000, max_mhz: 2200, regime: 'nominal' },
    thermal: {
      available: true,
      status: 'ok',
      ok: true,
      enabled: true,
      temp_c: 45,
      max_temp_c: 45,
      preflight_max_c: 75,
      stop_c: 90,
      code: null,
      message: null,
      reason: null,
    },
    graphics: {
      available: true,
      backend: 'swiftshader',
      kind: 'software',
      vendor: 'SwiftShader',
      gl: null,
      gl_renderer: 'ANGLE (Google, SwiftShader)',
      resolved_profile: 'deterministic',
      graphics_profile: 'deterministic',
      output_policy: 'pixel_locked',
      fallback_reason: null,
    },
    gpu_memory: {
      available: true,
      source: 'provided',
      total_bytes: 4 * 1024 ** 3,
      used_bytes: 5 * 1024 ** 2,
      free_bytes: 4033 * 1024 ** 2,
    },
    toolchain: {
      node_version: 'v20.0.0',
      remotion_version: '4.0.534',
      chromium_version: '123.0.0',
    },
    thresholds: { ...selector.DEFAULT_THRESHOLDS },
  };
  return {
    ...context,
    ...overrides,
    cpu: { ...context.cpu, ...(overrides.cpu || {}) },
    memory: { ...context.memory, ...(overrides.memory || {}) },
    swap: { ...context.swap, ...(overrides.swap || {}) },
    pressure: { ...context.pressure, ...(overrides.pressure || {}) },
    load: { ...context.load, ...(overrides.load || {}) },
    frequency: { ...context.frequency, ...(overrides.frequency || {}) },
    thermal: { ...context.thermal, ...(overrides.thermal || {}) },
    graphics: { ...context.graphics, ...(overrides.graphics || {}) },
    toolchain: { ...context.toolchain, ...(overrides.toolchain || {}) },
  };
}

function makeRecord(context, render, concurrency, medianMs, p95Ms, overrides = {}) {
  const compatibility = selector.buildCompatibilityContext(context, render, {});
  return {
    schema_version: '1.0',
    record_id: `record-c${concurrency}-${medianMs}`,
    recorded_at: '2026-12-28T00:00:00.000Z',
    concurrency,
    status: 'completed',
    compatibility,
    measurement: {
      warm_run_count: 2,
      runs: [medianMs, medianMs * 1.02],
      median_ms: medianMs,
      p95_ms: p95Ms,
      peak_memory_bytes: 512 * 1024 ** 2,
    },
    gate: {
      pixel_identical: true,
      baseline_repeatable: true,
      thermal_status: 'ok',
    },
    ...overrides,
  };
}

function writeHistory(records, rawLines = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'concurrency-selector-test-'));
  const file = path.join(dir, 'benchmarks.jsonl');
  const lines = records.map((record) =>
    typeof record === 'string' ? record : JSON.stringify(record)
  );
  lines.push(...rawLines);
  fs.writeFileSync(file, lines.join('\n') + (lines.length ? '\n' : ''), 'utf8');
  return { dir, file };
}

function fakeOs() {
  return {
    cpus: () => Array.from({ length: 8 }, (_, index) => ({ model: 'Fake CPU', speed: 2200 })),
    availableParallelism: () => 8,
    loadavg: () => [1.0, 0.5, 0.25],
    totalmem: () => 16 * 1024 ** 3,
    freemem: () => 8 * 1024 ** 3,
  };
}

function testDetection() {
  const paths = {
    proc: '/fake/proc',
    sysdev: '/fake/sys',
    cgroup: '/fake/cg',
  };
  const files = {
    '/fake/proc/self/status': 'Name:\tnode\nCpus_allowed_list:\t0-7\n',
    '/fake/cg/cpuset.cpus.effective': '0-7\n',
    '/fake/cg/cpu.max': '400000 100000\n',
    '/fake/cg/memory.max': String(8 * 1024 ** 3) + '\n',
    '/fake/cg/memory.current': String(1024 ** 3) + '\n',
    '/fake/cg/memory.pressure': 'some avg10=0.10 avg60=0.00 avg300=0.00 total=1\nfull avg10=0.00 avg60=0.00 avg300=0.00 total=0\n',
    '/fake/cg/cpu.pressure': 'some avg10=2.50 avg60=0.00 avg300=0.00 total=1\nfull avg10=0.00 avg60=0.00 avg300=0.00 total=0\n',
    '/fake/proc/meminfo': [
      `MemTotal: ${16 * 1024 * 1024} kB`,
      `MemAvailable: ${12 * 1024 * 1024} kB`,
      `SwapTotal: ${2 * 1024 * 1024} kB`,
      `SwapFree: ${1024 * 1024} kB`,
    ].join('\n'),
    '/fake/proc/cpuinfo': 'model name : Fake CPU\ncpu MHz : 2000.000\ncpu MHz : 2200.000\n',
    '/fake/sys/cpu0/cpufreq/scaling_governor': 'powersave\n',
  };
  for (let cpu = 0; cpu < 8; cpu += 1) {
    files[`/fake/sys/cpu${cpu}/topology/core_id`] = String(cpu % 4);
    files[`/fake/sys/cpu${cpu}/topology/physical_package_id`] = '0';
  }
  const context = selector.detectConcurrencyContext(
    {
      host: 'fixture-host',
      thermalReport: { enabled: false, status: 'disabled', ok: true },
      graphicsReport: GRAPHICS_REPORT,
    },
    {
      os: fakeOs(),
      paths,
      files,
      nodeVersion: 'v20.0.0',
      remotionVersion: '4.0.534',
      chromiumVersion: '123.0.0',
    }
  );
  assert.equal(context.cpu.physical_cores, 4);
  assert.equal(context.cpu.logical_cores, 8);
  assert.equal(context.cpu.effective_logical, 4);
  assert.equal(context.cpu.container_quota_cpus, 4);
  assert.deepEqual(context.cpu.affinity, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(context.memory.cgroup_limit_bytes, 8 * 1024 ** 3);
  assert.equal(context.memory.available_bytes, 7 * 1024 ** 3);
  assert.equal(context.swap.used_bytes, 1024 ** 3);
  assert.equal(context.pressure.memory_source, 'cgroup');
  assert.equal(context.pressure.memory.full_avg10, 0);
  assert.equal(context.load.per_logical_cpu, 0.25);
  assert.equal(context.governor, 'powersave');
  assert.equal(context.frequency.regime, 'nominal');
  assert.equal(context.graphics.backend, 'swiftshader');
  assert.equal(context.thermal.status, 'disabled');

  const missing = selector.detectConcurrencyContext(
    { skipThermal: true },
    {
      os: fakeOs(),
      paths: { proc: '/none/proc', sysdev: '/none/sys', cgroup: '/none/cg' },
      files: {},
      nodeVersion: 'v20.0.0',
    }
  );
  assert.equal(missing.cpu.physical_cores, null);
  assert.ok(missing.cpu.reasons.includes('physical_topology_unavailable'));
  assert.equal(missing.cpu.container_quota_cpus, null);
  assert.equal(missing.thermal.available, false);
  assert.equal(missing.graphics.available, false);
  assert.equal(missing.memory.available_bytes, 8 * 1024 ** 3);

  const constrained = selector.detectConcurrencyContext(
    {
      skipThermal: true,
      thermalReport: { enabled: false, status: 'disabled', ok: true },
    },
    {
      os: fakeOs(),
      paths: { proc: '/fake/proc', sysdev: '/fake/sys', cgroup: '/fake/cg' },
      files: {
        '/fake/proc/self/status': 'Cpus_allowed_list:\t0-3\n',
        '/fake/cg/cpuset.cpus.effective': '2-5\n',
        '/fake/cg/cpu.max': '150000 100000\n',
      },
    }
  );
  assert.deepEqual(constrained.cpu.affinity, [0, 1, 2, 3]);
  assert.deepEqual(constrained.cpu.cpuset, [2, 3, 4, 5]);
  assert.equal(constrained.cpu.effective_logical, 1);
  assert.equal(constrained.cpu.container_quota_cpus, 1);
}

function testManualAndConservative() {
  const context = baseContext();
  let decision = selector.selectConcurrency({
    profile: 'manual',
    context,
    render: RENDER,
    historyPath: '/nonexistent/history.jsonl',
  });
  assert.equal(decision.action, 'render');
  assert.equal(decision.selected_concurrency, 1);
  assert.equal(decision.fallback_used, false);
  assert.deepEqual(decision.reasons, ['manual_default_concurrency']);

  decision = selector.selectConcurrency({
    profile: 'manual',
    manualConcurrency: 3,
    defaultConcurrency: 1,
    context,
    render: RENDER,
    historyPath: '/nonexistent/history.jsonl',
  });
  assert.equal(decision.selected_concurrency, 3);
  assert.deepEqual(decision.reasons, ['manual_explicit_concurrency']);

  decision = selector.selectConcurrency({
    profile: 'manual',
    manualConcurrency: 0,
    context,
    render: RENDER,
  });
  assert.equal(decision.action, 'abort');
  assert.equal(decision.error_code, 'invalid_concurrency');

  decision = selector.selectConcurrency({
    profile: 'manual',
    manualConcurrency: 99,
    context,
    render: RENDER,
  });
  assert.equal(decision.action, 'abort');
  assert.equal(decision.error_code, 'invalid_concurrency');

  decision = selector.selectConcurrency({
    profile: 'conservative',
    context,
    render: RENDER,
  });
  assert.equal(decision.action, 'render');
  assert.equal(decision.selected_concurrency, 1);
  assert.deepEqual(decision.reasons, ['conservative_profile']);

  decision = selector.selectConcurrency({
    profile: 'conservative',
    manualConcurrency: 2,
    context,
    render: RENDER,
  });
  assert.equal(decision.action, 'abort');
  assert.equal(decision.error_code, 'concurrency_profile_conflict');

  decision = selector.selectConcurrency({
    profile: 'turbo',
    context,
    render: RENDER,
  });
  assert.equal(decision.action, 'abort');
  assert.equal(decision.error_code, 'invalid_concurrency_profile');
}

function testAutoFallbacks() {
  const context = baseContext();
  let decision = selector.selectConcurrency({
    profile: 'auto',
    context,
    render: RENDER,
    historyPath: '/nonexistent/benchmarks.jsonl',
  });
  assert.equal(decision.action, 'render');
  assert.equal(decision.selected_concurrency, 1);
  assert.equal(decision.fallback_used, true);
  assert.ok(decision.fallback_reasons.includes('no_compatible_benchmark'));

  decision = selector.selectConcurrency({
    profile: 'auto',
    manualConcurrency: 2,
    context,
    render: RENDER,
  });
  assert.equal(decision.action, 'abort');
  assert.equal(decision.error_code, 'concurrency_profile_conflict');

  decision = selector.selectConcurrency({
    profile: 'auto',
    context: baseContext({ thermal: { ok: false, status: 'failed', code: 'thermal_preflight_rejected', message: 'too hot' } }),
    render: RENDER,
  });
  assert.equal(decision.action, 'abort');
  assert.equal(decision.error_code, 'thermal_preflight_rejected');
  assert.equal(decision.thermal.decision, 'preflight_rejected');

  decision = selector.selectConcurrency({
    profile: 'auto',
    context: baseContext({ load: { per_logical_cpu: 2.5 } }),
    render: RENDER,
  });
  assert.equal(decision.selected_concurrency, 1);
  assert.ok(decision.fallback_reasons.includes('high_load'));

  decision = selector.selectConcurrency({
    profile: 'auto',
    context: baseContext({ memory: { available_bytes: 512 * 1024 ** 2 } }),
    render: RENDER,
  });
  assert.equal(decision.selected_concurrency, 1);
  assert.ok(decision.fallback_reasons.includes('memory_headroom'));

  decision = selector.selectConcurrency({
    profile: 'auto',
    context: baseContext({ memory: { available_bytes: null } }),
    render: RENDER,
  });
  assert.ok(decision.fallback_reasons.includes('memory_unavailable'));

  decision = selector.selectConcurrency({
    profile: 'auto',
    context: baseContext({ memory: { available_bytes: null }, load: { per_logical_cpu: null } }),
    render: RENDER,
  });
  assert.equal(decision.selected_concurrency, 1);
  assert.ok(decision.fallback_reasons.includes('load_unavailable'));

  decision = selector.selectConcurrency({
    profile: 'auto',
    context: baseContext({ cpu: { physical_cores: null } }),
    render: RENDER,
  });
  assert.equal(decision.selected_concurrency, 1);
  assert.ok(decision.fallback_reasons.includes('physical_topology_unavailable'));

  decision = selector.selectConcurrency({
    profile: 'auto',
    context: baseContext({ thermal: { temp_c: 71, max_temp_c: 71 } }),
    render: RENDER,
  });
  assert.equal(decision.selected_concurrency, 1);
  assert.ok(decision.fallback_reasons.includes('thermal_margin'));
  assert.equal(decision.thermal.decision, 'reduced_to_one');

  decision = selector.selectConcurrency({
    profile: 'auto',
    context: baseContext({ thermal: { enabled: false, status: 'disabled', ok: true, temp_c: null } }),
    render: RENDER,
  });
  assert.equal(decision.selected_concurrency, 1);
  assert.ok(decision.fallback_reasons.includes('thermal_protection_disabled'));

  decision = selector.selectConcurrency({
    profile: 'auto',
    context: baseContext({ pressure: { cpu: { some_avg10: 80 }, memory: { some_avg10: 0, full_avg10: 0 } } }),
    render: RENDER,
  });
  assert.ok(decision.fallback_reasons.includes('cpu_pressure'));

  decision = selector.selectConcurrency({
    profile: 'auto',
    context: baseContext({ pressure: { memory: { some_avg10: 1, full_avg10: 0.5 } } }),
    render: RENDER,
  });
  assert.ok(decision.fallback_reasons.includes('memory_pressure'));
}

function testHistoryCompatibilityAndValidation() {
  const context = baseContext();
  const base = makeRecord(context, RENDER, 1, 1000, 1100);
  const good2 = makeRecord(context, RENDER, 2, 700, 800, {
    recorded_at: '2026-12-28T01:00:00.000Z',
  });
  const good3 = makeRecord(context, RENDER, 3, 500, 700, {
    recorded_at: '2026-12-28T02:00:00.000Z',
  });
  let history = writeHistory([base, good2]);
  try {
    let decision = selector.selectConcurrency({
      profile: 'auto',
      context,
      render: RENDER,
      historyPath: history.file,
    });
    assert.equal(decision.action, 'render');
    assert.equal(decision.selected_concurrency, 2);
    assert.equal(decision.fallback_used, false);
    assert.equal(decision.evidence.selected.concurrency, 2);
    assert.equal(decision.evidence.baseline.concurrency, 1);
  } finally {
    fs.rmSync(history.dir, { recursive: true, force: true });
  }

  // Compatibility key uses stable categories, not raw memory/temperature.
  const sameRegime = baseContext({
    memory: { available_bytes: 7.5 * 1024 ** 3 },
    thermal: { temp_c: 46, max_temp_c: 46 },
  });
  const keyA = selector.buildCompatibilityKey(selector.buildCompatibilityContext(context, RENDER, {}));
  const keyB = selector.buildCompatibilityKey(selector.buildCompatibilityContext(sameRegime, RENDER, {}));
  assert.equal(keyA, keyB);
  const differentBackend = baseContext({ graphics: { backend: 'hardware-angle', kind: 'hardware' } });
  const keyC = selector.buildCompatibilityKey(
    selector.buildCompatibilityContext(differentBackend, RENDER, {})
  );
  assert.notEqual(keyA, keyC);
  const differentRender = { ...RENDER, crf: 20 };
  const keyD = selector.buildCompatibilityKey(
    selector.buildCompatibilityContext(context, differentRender, {})
  );
  assert.notEqual(keyA, keyD);

  // Incompatible records are rejected.
  const incompatibleRender = makeRecord(context, { ...RENDER, crf: 20 }, 2, 600, 700);
  history = writeHistory([incompatibleRender]);
  try {
    const decision = selector.selectConcurrency({
      profile: 'auto',
      context,
      render: RENDER,
      historyPath: history.file,
    });
    assert.equal(decision.selected_concurrency, 1);
    assert.ok(decision.fallback_reasons.includes('no_compatible_benchmark'));
  } finally {
    fs.rmSync(history.dir, { recursive: true, force: true });
  }

  // Corrupted, incomplete, thermally aborted, and non-identical records rejected.
  const invalidRecords = [
    makeRecord(context, RENDER, 2, 500, 600, { status: 'running' }),
    makeRecord(context, RENDER, 2, 500, 600, { incomplete: true }),
    makeRecord(context, RENDER, 2, 500, 600, { thermal_aborted: true }),
    makeRecord(context, RENDER, 2, 500, 600, { gate: { pixel_identical: false, baseline_repeatable: true, thermal_status: 'ok' } }),
    makeRecord(context, RENDER, 2, 500, 600, { gate: { pixel_identical: true, baseline_repeatable: true, thermal_status: 'aborted' } }),
    makeRecord(context, RENDER, 2, 500, 600, { measurement: { warm_run_count: 1, runs: [500], median_ms: 500, p95_ms: 600 } }),
    '{not valid json',
  ];
  history = writeHistory(invalidRecords);
  try {
    const loaded = selector.loadCompatibleBenchmarks({
      historyPath: history.file,
      compatibility: selector.buildCompatibilityContext(context, RENDER, {}),
    });
    assert.equal(loaded.valid_records, 0);
    assert.equal(loaded.compatible_records.length, 0);
    assert.equal(loaded.corrupt_lines, 1);
    assert.ok(loaded.invalid_records.length >= 6);
    const reasons = loaded.invalid_records.map((item) => item.reason);
    assert.ok(reasons.includes('benchmark_not_completed'));
    assert.ok(reasons.includes('incomplete_benchmark_record'));
    assert.ok(reasons.includes('thermal_aborted_benchmark'));
    assert.ok(reasons.includes('pixel_identical_not_confirmed'));
    assert.ok(reasons.includes('insufficient_warm_runs'));
  } finally {
    fs.rmSync(history.dir, { recursive: true, force: true });
  }

  // No improvement or p95 regression falls back to 1.
  history = writeHistory([
    base,
    makeRecord(context, RENDER, 2, 1000, 1100),
  ]);
  try {
    let decision = selector.selectConcurrency({
      profile: 'auto',
      context,
      render: RENDER,
      historyPath: history.file,
    });
    assert.equal(decision.selected_concurrency, 1);
    assert.ok(decision.fallback_reasons.includes('no_improving_candidate'));
  } finally {
    fs.rmSync(history.dir, { recursive: true, force: true });
  }
  history = writeHistory([
    base,
    makeRecord(context, RENDER, 2, 600, 1300),
  ]);
  try {
    const decision = selector.selectConcurrency({
      profile: 'auto',
      context,
      render: RENDER,
      historyPath: history.file,
    });
    assert.equal(decision.selected_concurrency, 1);
    assert.ok(decision.fallback_reasons.includes('no_improving_candidate'));
  } finally {
    fs.rmSync(history.dir, { recursive: true, force: true });
  }

  // Baseline missing => fallback.
  history = writeHistory([makeRecord(context, RENDER, 2, 400, 500)]);
  try {
    const decision = selector.selectConcurrency({
      profile: 'auto',
      context,
      render: RENDER,
      historyPath: history.file,
    });
    assert.equal(decision.selected_concurrency, 1);
    assert.ok(decision.fallback_reasons.includes('no_baseline_benchmark'));
  } finally {
    fs.rmSync(history.dir, { recursive: true, force: true });
  }

  // Candidate above the current resource hard cap is never selected.
  history = writeHistory([base, good2, good3]);
  try {
    const decision = selector.selectConcurrency({
      profile: 'auto',
      context: baseContext({
        cpu: { effective_logical: 2, container_quota_cpus: 2 },
      }),
      render: RENDER,
      historyPath: history.file,
    });
    assert.equal(decision.caps.hard_cap, 2);
    assert.equal(decision.selected_concurrency, 2);
  } finally {
    fs.rmSync(history.dir, { recursive: true, force: true });
  }
}

function testCli() {
  const context = baseContext();
  const history = writeHistory([
    makeRecord(context, RENDER, 1, 1000, 1100),
    makeRecord(context, RENDER, 2, 650, 750, {
      recorded_at: '2026-12-28T01:00:00.000Z',
    }),
  ]);
  try {
    const request = JSON.stringify({
      profile: 'auto',
      context,
      render: RENDER,
      historyPath: history.file,
    });
    const result = spawnSync(
      process.execPath,
      [path.join(__dirname, '..', 'scripts', 'concurrency-selector.cjs'), 'select', '--request-json', request],
      { encoding: 'utf8' }
    );
    assert.equal(result.status, 0, result.stderr);
    const decision = JSON.parse(result.stdout.trim());
    assert.equal(decision.selected_concurrency, 2);
    assert.equal(decision.requested_profile, 'auto');
    assert.ok(decision.selection_overhead_ms >= 0);
    assert.ok(decision.resource_constraints);

    const inspect = spawnSync(
      process.execPath,
      [
        path.join(__dirname, '..', 'scripts', 'concurrency-selector.cjs'),
        'inspect',
        '--request-json',
        JSON.stringify({
          skipThermal: true,
          thermalReport: { enabled: false, status: 'disabled', ok: true },
          graphicsReport: GRAPHICS_REPORT,
        }),
      ],
      { encoding: 'utf8' }
    );
    assert.equal(inspect.status, 0, inspect.stderr);
    const inspected = JSON.parse(inspect.stdout.trim());
    assert.ok(inspected.context.cpu);
    assert.ok(inspected.context.memory);
    assert.ok(inspected.context.thermal);
    assert.ok(inspected.compatibility);
  } finally {
    fs.rmSync(history.dir, { recursive: true, force: true });
  }
}

async function testStandaloneWrapperIntegration() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'graphics-concurrency-test-'));
  const baseArgs = {
    entry: path.join(tmp, 'entry.ts'),
    composition: 'StudioFilm',
    output: path.join(tmp, 'out.mp4'),
    'root-dir': tmp,
    'thermal-disabled': true,
    report: path.join(tmp, 'report.json'),
    'concurrency-report': path.join(tmp, 'concurrency.json'),
  };
  fs.writeFileSync(baseArgs.entry, '// fake\n', 'utf8');

  const calls = { resolve: 0, renderOptions: null, browserClose: 0 };
  const fakeReport = GRAPHICS_REPORT;
  const fakeBrowser = {
    close: async () => {
      calls.browserClose += 1;
    },
  };
  const fakeRenderer = {
    selectComposition: async () => ({ width: 1080, height: 1920, fps: 30, durationInFrames: 90 }),
    renderMedia: async (options) => {
      calls.renderOptions = options;
      fs.writeFileSync(options.outputLocation, 'fake');
      return { slowestFrames: [] };
    },
  };
  const deps = {
    resolveGraphics: async () => {
      calls.resolve += 1;
      return { report: fakeReport, browser: fakeBrowser, gl: null, env: {} };
    },
    loadRemotion: () => ({
      renderer: fakeRenderer,
      bundler: { bundle: async () => path.join(tmp, 'serve') },
    }),
  };

  let report = await graphics.renderMain({ ...baseArgs }, deps);
  assert.equal(calls.resolve, 1);
  assert.equal(calls.browserClose, 1);
  assert.equal(calls.renderOptions.concurrency, 4);
  assert.equal(report.render.concurrency, 4);
  assert.equal(report.concurrency.requested_profile, 'manual');
  assert.equal(report.render.concurrencyProfile, 'manual');
  const reportFile = JSON.parse(fs.readFileSync(baseArgs.report, 'utf8'));
  assert.equal(reportFile.concurrency.selected_concurrency, 4);
  const concurrencyFile = JSON.parse(
    fs.readFileSync(baseArgs['concurrency-report'], 'utf8')
  );
  assert.equal(concurrencyFile.selected_concurrency, 4);

  calls.renderOptions = null;
  report = await graphics.renderMain({ ...baseArgs, concurrency: 2 }, deps);
  assert.equal(calls.renderOptions.concurrency, 2);
  assert.equal(report.render.concurrency, 2);

  calls.resolve = 0;
  await assert.rejects(
    graphics.renderMain(
      { ...baseArgs, concurrency: 2, 'concurrency-profile': 'auto' },
      deps
    ),
    (error) => error.code === 'concurrency_profile_conflict'
  );
  assert.equal(calls.resolve, 0, 'conflict must reject before browser resolution');

  calls.renderOptions = null;
  report = await graphics.renderMain(
    { ...baseArgs, 'concurrency-profile': 'auto' },
    {
      ...deps,
      selectConcurrency: () => ({
        schema_version: '1.0',
        ok: true,
        action: 'render',
        requested_profile: 'auto',
        selected_concurrency: 2,
        fallback_used: false,
        fallback_reasons: [],
        reasons: ['fixture_evidence'],
        selection_overhead_ms: 0.1,
      }),
    }
  );
  assert.equal(calls.renderOptions.concurrency, 2);
  assert.equal(report.concurrency.selected_concurrency, 2);
  fs.rmSync(tmp, { recursive: true, force: true });
}

async function main() {
  testDetection();
  testManualAndConservative();
  testAutoFallbacks();
  testHistoryCompatibilityAndValidation();
  testCli();
  await testStandaloneWrapperIntegration();
  process.stdout.write('concurrency-selector tests passed\n');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
