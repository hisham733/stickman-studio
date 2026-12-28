#!/usr/bin/env node
'use strict';

/**
 * Central concurrency selection for Stickman Studio render entry points.
 *
 * Profiles:
 *   manual        preserve call-site default / explicit --concurrency value
 *   conservative  always select concurrency 1
 *   auto          opt-in; require compatible measured benchmark evidence and
 *                 resource/thermal headroom, otherwise fall back to 1
 *
 * Read-only detection. No browser launch, no render, no benchmark execution.
 */

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const thermalGuard = require('./thermal-guard.cjs');

const SCHEMA_VERSION = '1.0';
const PROFILES = Object.freeze(['manual', 'conservative', 'auto']);
const DEFAULT_HISTORY_PATH = path.resolve(
  __dirname,
  '..',
  '..',
  'reports',
  'concurrency',
  'benchmarks.jsonl'
);
const DEFAULT_THRESHOLDS = Object.freeze({
  min_memory_reserve_bytes: 2 * 1024 * 1024 * 1024,
  thermal_margin_c: 5.0,
  high_load_per_logical_cpu: 1.0,
  high_cpu_pressure_avg10: 50.0,
  min_improvement_ratio: 0.05,
  min_warm_runs: 2,
});
const COMPATIBILITY_KEYS = Object.freeze([
  'host',
  'platform',
  'cpu_model',
  'physical_cores',
  'logical_cores',
  'node_version',
  'remotion_version',
  'chromium_version',
  'graphics_backend',
  'graphics_kind',
  'graphics_vendor',
  'graphics_profile',
  'graphics_output_policy',
  'render_target_id',
  'render_composition_id',
  'render_width',
  'render_height',
  'render_fps',
  'render_frame_count',
  'render_sample_frame_set',
  'render_scale',
  'render_codec',
  'render_crf',
  'render_preset',
  'render_image_format',
  'scene_key',
  'cpu_governor',
  'cpu_freq_regime',
  'thermal_regime',
  'memory_regime',
  'load_regime',
  'cache_state',
]);

function nowIso() {
  return new Date().toISOString();
}

function finiteNumberOrNull(value) {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function round(value, digits = 3) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return null;
  const factor = 10 ** digits;
  return Math.round(Number(value) * factor) / factor;
}

function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
}

function sha256Text(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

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

function resolvePaths(deps = {}) {
  const custom = deps.paths || {};
  const proc = custom.proc || '/proc';
  const sysdev = custom.sysdev || '/sys/devices/system/cpu';
  const cgroup = custom.cgroup || '/sys/fs/cgroup';
  const hwmon = custom.hwmon || '/sys/class/hwmon';
  return {
    proc,
    sysdev,
    cgroup,
    hwmon,
    meminfo: custom.meminfo || path.join(proc, 'meminfo'),
    loadavg: custom.loadavg || path.join(proc, 'loadavg'),
    selfStatus: custom.selfStatus || path.join(proc, 'self', 'status'),
    selfCgroup: custom.selfCgroup || path.join(proc, 'self', 'cgroup'),
    pressureCpu: custom.pressureCpu || path.join(proc, 'pressure', 'cpu'),
    pressureMemory: custom.pressureMemory || path.join(proc, 'pressure', 'memory'),
    cpuinfo: custom.cpuinfo || path.join(proc, 'cpuinfo'),
  };
}

function readText(filePath, deps = {}) {
  if (deps.files && Object.prototype.hasOwnProperty.call(deps.files, filePath)) {
    const value = deps.files[filePath];
    return value === null || value === undefined ? null : String(value);
  }
  const reader = deps.readFileSync || fs.readFileSync;
  try {
    return String(reader(filePath, 'utf8'));
  } catch (_) {
    return null;
  }
}

function parseCpuList(text) {
  if (text === null || text === undefined) return null;
  const trimmed = String(text).trim();
  if (!trimmed) return null;
  const cpus = [];
  for (const part of trimmed.split(',')) {
    const token = part.trim();
    if (!token) continue;
    const range = /^(\d+)-(\d+)$/.exec(token);
    if (range) {
      const start = Number(range[1]);
      const end = Number(range[2]);
      if (!Number.isInteger(start) || !Number.isInteger(end) || end < start) return null;
      for (let index = start; index <= end; index += 1) cpus.push(index);
      continue;
    }
    if (/^\d+$/.test(token)) {
      cpus.push(Number(token));
      continue;
    }
    return null;
  }
  if (!cpus.length) return null;
  return Array.from(new Set(cpus)).sort((a, b) => a - b);
}

function parseMeminfo(text) {
  const result = {};
  if (!text) return result;
  for (const line of String(text).split(/\r?\n/)) {
    const match = /^([A-Za-z0-9_()]+):\s+(\d+)\s*(kB)?/.exec(line.trim());
    if (!match) continue;
    const value = Number(match[2]);
    if (!Number.isFinite(value)) continue;
    result[match[1]] = match[3] ? value * 1024 : value;
  }
  return result;
}

function parsePressure(text) {
  const result = { some_avg10: null, some_avg60: null, some_avg300: null, full_avg10: null };
  if (!text) return result;
  for (const line of String(text).split(/\r?\n/)) {
    const match = /^(some|full)\s+(.+)$/.exec(line.trim());
    if (!match) continue;
    const values = {};
    for (const token of match[2].split(/\s+/)) {
      const pair = /^([a-z0-9]+)=([0-9.]+)$/.exec(token);
      if (pair) values[pair[1]] = Number(pair[2]);
    }
    if (match[1] === 'some') {
      if (Number.isFinite(values.avg10)) result.some_avg10 = values.avg10;
      if (Number.isFinite(values.avg60)) result.some_avg60 = values.avg60;
      if (Number.isFinite(values.avg300)) result.some_avg300 = values.avg300;
    } else if (Number.isFinite(values.avg10)) {
      result.full_avg10 = values.avg10;
    }
  }
  return result;
}

function memoryRegime(availableBytes, thresholds) {
  if (!Number.isFinite(availableBytes)) return 'unknown';
  if (availableBytes >= thresholds.min_memory_reserve_bytes * 2) return 'ample';
  if (availableBytes >= thresholds.min_memory_reserve_bytes) return 'tight';
  return 'constrained';
}

function loadRegime(loadPerLogical, thresholds) {
  if (!Number.isFinite(loadPerLogical)) return 'unknown';
  if (loadPerLogical <= thresholds.high_load_per_logical_cpu * 0.5) return 'low';
  if (loadPerLogical <= thresholds.high_load_per_logical_cpu) return 'moderate';
  return 'high';
}

function thermalRegime(temperatureC, preflightMaxC, thresholds) {
  if (!Number.isFinite(temperatureC)) return 'unknown';
  const margin = thresholds.thermal_margin_c;
  if (temperatureC >= preflightMaxC - margin) return 'hot';
  if (temperatureC >= preflightMaxC - margin - 15) return 'warm';
  return 'cool';
}

function normalizeThermalReport(report, options = {}) {
  if (!report || typeof report !== 'object') {
    return {
      available: false,
      status: 'unavailable',
      ok: null,
      enabled: null,
      temp_c: null,
      max_temp_c: null,
      preflight_max_c: options.preflightMaxC ?? thermalGuard.DEFAULT_PREFLIGHT_MAX_C,
      stop_c: options.stopC ?? thermalGuard.DEFAULT_STOP_C,
      reason: 'thermal_report_unavailable',
    };
  }
  const sample = report.sample && typeof report.sample === 'object' ? report.sample : {};
  const thresholds =
    report.thresholds && typeof report.thresholds === 'object' ? report.thresholds : {};
  const tempCandidates = [
    report.max_temp_c,
    sample.max_c,
    report.end_temp_c,
    report.start_temp_c,
    sample.cpu_c,
  ];
  let tempC = null;
  for (const candidate of tempCandidates) {
    if (typeof candidate === 'number' && Number.isFinite(candidate)) {
      tempC = candidate;
      break;
    }
  }
  const enabled = report.enabled === undefined ? null : Boolean(report.enabled);
  const status = report.status || (enabled === false ? 'disabled' : 'unknown');
  const ok = report.ok === undefined ? (status === 'failed' ? false : null) : Boolean(report.ok);
  return {
    available: true,
    status,
    ok,
    enabled,
    temp_c: tempC,
    max_temp_c:
      typeof report.max_temp_c === 'number' && Number.isFinite(report.max_temp_c)
        ? report.max_temp_c
        : tempC,
    preflight_max_c:
      typeof thresholds.preflight_max_c === 'number'
        ? thresholds.preflight_max_c
        : options.preflightMaxC ?? thermalGuard.DEFAULT_PREFLIGHT_MAX_C,
    stop_c:
      typeof thresholds.stop_c === 'number'
        ? thresholds.stop_c
        : options.stopC ?? thermalGuard.DEFAULT_STOP_C,
    code: report.code || null,
    message: report.message || null,
    reason: report.abort_reason || null,
  };
}

function normalizeGraphicsReport(report) {
  if (!report || typeof report !== 'object') {
    return {
      available: false,
      backend: 'unknown',
      kind: 'unknown',
      vendor: 'unknown',
      gl: null,
      gl_renderer: null,
      resolved_profile: 'unknown',
      graphics_profile: 'unknown',
      output_policy: 'unknown',
      fallback_reason: null,
    };
  }
  const selected = report.selected && typeof report.selected === 'object' ? report.selected : {};
  const requested = report.requested && typeof report.requested === 'object' ? report.requested : {};
  return {
    available: true,
    backend: selected.backend || 'unknown',
    kind: selected.kind || 'unknown',
    vendor: selected.vendor || 'unknown',
    gl: selected.gl ?? null,
    gl_renderer: selected.glRenderer ?? null,
    resolved_profile: report.resolvedProfile || 'unknown',
    graphics_profile: requested.profile || report.resolvedProfile || 'unknown',
    output_policy: requested.outputPolicy || 'unknown',
    fallback_reason: report.fallbackReason ?? null,
  };
}

function readGpuMemory(options, deps) {
  if (options.gpuMemory && typeof options.gpuMemory === 'object') {
    return { available: true, source: 'provided', ...options.gpuMemory };
  }
  if (deps.gpuMemory && typeof deps.gpuMemory === 'object') {
    return { available: true, source: 'provided', ...deps.gpuMemory };
  }
  const enabled = options.probeGpuMemory === true;
  if (!enabled) {
    return {
      available: false,
      source: 'not_probed',
      total_bytes: null,
      used_bytes: null,
      free_bytes: null,
      reason: 'gpu_memory_probe_disabled',
    };
  }
  const spawn = deps.spawnSync || spawnSync;
  let result;
  try {
    result = spawn(
      'nvidia-smi',
      [
        '--query-gpu=memory.total,memory.used,memory.free',
        '--format=csv,noheader,nounits',
      ],
      { encoding: 'utf8', timeout: 1500 }
    );
  } catch (error) {
    return {
      available: false,
      source: 'nvidia-smi',
      total_bytes: null,
      used_bytes: null,
      free_bytes: null,
      reason: `nvidia_smi_error: ${(error && error.message) || error}`,
    };
  }
  if (!result || result.error || result.status !== 0) {
    return {
      available: false,
      source: 'nvidia-smi',
      total_bytes: null,
      used_bytes: null,
      free_bytes: null,
      reason: result && result.error ? String(result.error.message || result.error) : 'unavailable',
    };
  }
  const firstLine = String(result.stdout || '').trim().split(/\r?\n/)[0] || '';
  const parts = firstLine.split(',').map((item) => Number(item.trim()));
  if (parts.length < 3 || parts.some((item) => !Number.isFinite(item))) {
    return {
      available: false,
      source: 'nvidia-smi',
      total_bytes: null,
      used_bytes: null,
      free_bytes: null,
      reason: 'unparseable_nvidia_smi_output',
    };
  }
  return {
    available: true,
    source: 'nvidia-smi',
    total_bytes: Math.round(parts[0] * 1024 * 1024),
    used_bytes: Math.round(parts[1] * 1024 * 1024),
    free_bytes: Math.round(parts[2] * 1024 * 1024),
  };
}

function detectConcurrencyContext(options = {}, deps = {}) {
  const paths = resolvePaths(deps);
  const osImpl = deps.os || os;
  const thresholds = { ...DEFAULT_THRESHOLDS, ...(options.thresholds || {}) };
  const cpus = typeof osImpl.cpus === 'function' ? osImpl.cpus() : [];
  const totalLogical = Math.max(1, Array.isArray(cpus) ? cpus.length : 1);
  const cpuModel =
    options.cpuModel ||
    deps.cpuModel ||
    (cpus[0] && typeof cpus[0].model === 'string' ? cpus[0].model : null);

  const reasons = [];
  const selfStatus = readText(paths.selfStatus, deps);
  let affinityList = null;
  if (Array.isArray(options.affinity)) affinityList = options.affinity;
  else if (Array.isArray(deps.affinity)) affinityList = deps.affinity;
  else if (selfStatus) {
    const match = /^Cpus_allowed_list:\s*(.+)$/m.exec(selfStatus);
    affinityList = match ? parseCpuList(match[1]) : null;
  }
  if (!affinityList) {
    const parallelism =
      typeof osImpl.availableParallelism === 'function' ? osImpl.availableParallelism() : null;
    if (Number.isFinite(parallelism) && parallelism > 0) {
      affinityList = Array.from({ length: Math.min(totalLogical, parallelism) }, (_, i) => i);
      reasons.push('affinity_fallback_available_parallelism');
    } else {
      reasons.push('affinity_unavailable');
    }
  }

  let cpusetList = null;
  const cpusetPath = path.join(paths.cgroup, 'cpuset.cpus.effective');
  const cpusetText = readText(cpusetPath, deps);
  if (cpusetText !== null) cpusetList = parseCpuList(cpusetText);
  if (cpusetList === null) {
    const v1Cpuset = readText(path.join(paths.cgroup, 'cpuset', 'cpuset.cpus.effective'), deps);
    if (v1Cpuset !== null) cpusetList = parseCpuList(v1Cpuset);
  }

  const allCpus = Array.from({ length: totalLogical }, (_, index) => index);
  let effectiveCpuList = allCpus;
  if (affinityList) {
    effectiveCpuList = effectiveCpuList.filter((cpu) => affinityList.includes(cpu));
  }
  if (cpusetList) {
    effectiveCpuList = effectiveCpuList.filter((cpu) => cpusetList.includes(cpu));
  }
  if (!effectiveCpuList.length && affinityList) {
    effectiveCpuList = affinityList.filter((cpu) => cpu >= 0 && cpu < totalLogical);
  }
  const effectiveWithoutQuota = effectiveCpuList.length;

  let quotaCpus = null;
  const cpuMax = readText(path.join(paths.cgroup, 'cpu.max'), deps);
  if (cpuMax !== null) {
    const parts = cpuMax.trim().split(/\s+/);
    if (parts.length >= 2 && parts[0] !== 'max') {
      const quota = Number(parts[0]);
      const period = Number(parts[1]);
      if (Number.isFinite(quota) && quota > 0 && Number.isFinite(period) && period > 0) {
        quotaCpus = Math.max(1, Math.floor(quota / period));
      }
    }
  } else {
    const quotaText = readText(path.join(paths.cgroup, 'cpu', 'cpu.cfs_quota_us'), deps);
    const periodText = readText(path.join(paths.cgroup, 'cpu', 'cpu.cfs_period_us'), deps);
    if (quotaText !== null && periodText !== null) {
      const quota = Number(quotaText.trim());
      const period = Number(periodText.trim());
      if (Number.isFinite(quota) && quota > 0 && Number.isFinite(period) && period > 0) {
        quotaCpus = Math.max(1, Math.floor(quota / period));
      }
    }
  }

  let effectiveLogical = effectiveWithoutQuota;
  if (quotaCpus !== null) effectiveLogical = Math.min(effectiveLogical, quotaCpus);
  effectiveLogical = Math.max(1, effectiveLogical || 1);

  let physicalCores = null;
  let physicalSource = 'unavailable';
  if (Number.isInteger(options.physicalCores) && options.physicalCores > 0) {
    physicalCores = options.physicalCores;
    physicalSource = 'provided';
  } else if (Number.isInteger(deps.physicalCores) && deps.physicalCores > 0) {
    physicalCores = deps.physicalCores;
    physicalSource = 'provided';
  } else {
    const pairs = new Set();
    let readable = 0;
    const checkCpus = effectiveCpuList.length ? effectiveCpuList : allCpus;
    for (const cpu of checkCpus) {
      const base = path.join(paths.sysdev, `cpu${cpu}`, 'topology');
      const coreText = readText(path.join(base, 'core_id'), deps);
      const packageText = readText(path.join(base, 'physical_package_id'), deps);
      if (coreText === null || packageText === null) continue;
      const core = Number(coreText.trim());
      const pkg = Number(packageText.trim());
      if (!Number.isInteger(core) || !Number.isInteger(pkg)) continue;
      pairs.add(`${pkg}:${core}`);
      readable += 1;
    }
    if (readable === checkCpus.length && pairs.size > 0) {
      physicalCores = pairs.size;
      physicalSource = 'sysfs_topology';
    } else {
      reasons.push('physical_topology_unavailable');
    }
  }

  const meminfo = parseMeminfo(readText(paths.meminfo, deps));
  let hostTotal = meminfo.MemTotal ?? null;
  let hostAvailable = meminfo.MemAvailable ?? null;
  if (hostAvailable === null && Number.isFinite(meminfo.MemFree)) {
    hostAvailable =
      (meminfo.MemFree || 0) + (meminfo.Buffers || 0) + (meminfo.Cached || 0);
  }
  if (hostTotal === null && typeof osImpl.totalmem === 'function') {
    const value = osImpl.totalmem();
    if (Number.isFinite(value)) hostTotal = value;
  }
  if (hostAvailable === null && typeof osImpl.freemem === 'function') {
    const value = osImpl.freemem();
    if (Number.isFinite(value)) hostAvailable = value;
  }

  let cgroupMemoryLimit = null;
  let cgroupMemoryUsed = null;
  const memoryMaxText = readText(path.join(paths.cgroup, 'memory.max'), deps);
  const memoryCurrentText = readText(path.join(paths.cgroup, 'memory.current'), deps);
  if (memoryMaxText !== null && memoryMaxText.trim() !== 'max') {
    const limit = Number(memoryMaxText.trim());
    if (Number.isFinite(limit) && limit > 0) {
      cgroupMemoryLimit = limit;
      if (memoryCurrentText !== null) {
        const used = Number(memoryCurrentText.trim());
        if (Number.isFinite(used)) cgroupMemoryUsed = used;
      }
    }
  } else if (memoryMaxText === null) {
    const v1Limit = readText(
      path.join(paths.cgroup, 'memory', 'memory.limit_in_bytes'),
      deps
    );
    const v1Used = readText(
      path.join(paths.cgroup, 'memory', 'memory.usage_in_bytes'),
      deps
    );
    if (v1Limit !== null) {
      const limit = Number(v1Limit.trim());
      if (Number.isFinite(limit) && limit > 0 && limit < Number.MAX_SAFE_INTEGER / 2) {
        cgroupMemoryLimit = limit;
        if (v1Used !== null) {
          const used = Number(v1Used.trim());
          if (Number.isFinite(used)) cgroupMemoryUsed = used;
        }
      }
    }
  }
  let cgroupAvailable = null;
  if (cgroupMemoryLimit !== null) {
    cgroupAvailable = Math.max(0, cgroupMemoryLimit - (cgroupMemoryUsed || 0));
  }
  let availableMemory = hostAvailable;
  if (cgroupAvailable !== null) {
    availableMemory =
      availableMemory === null ? cgroupAvailable : Math.min(availableMemory, cgroupAvailable);
  }

  const swapTotal = meminfo.SwapTotal ?? null;
  const swapFree = meminfo.SwapFree ?? null;
  const swapUsed =
    Number.isFinite(swapTotal) && Number.isFinite(swapFree)
      ? Math.max(0, swapTotal - swapFree)
      : null;

  const memPressure = parsePressure(readText(path.join(paths.cgroup, 'memory.pressure'), deps));
  const cpuPressureCgroup = parsePressure(readText(path.join(paths.cgroup, 'cpu.pressure'), deps));
  const procMemPressure = parsePressure(readText(paths.pressureMemory, deps));
  const procCpuPressure = parsePressure(readText(paths.pressureCpu, deps));
  const pressure = {
    memory: memPressure.some_avg10 !== null ? memPressure : procMemPressure,
    memory_source: memPressure.some_avg10 !== null ? 'cgroup' : 'proc',
    cpu: cpuPressureCgroup.some_avg10 !== null ? cpuPressureCgroup : procCpuPressure,
    cpu_source: cpuPressureCgroup.some_avg10 !== null ? 'cgroup' : 'proc',
  };

  let load = [null, null, null];
  if (Array.isArray(options.loadavg)) load = options.loadavg;
  else if (Array.isArray(deps.loadavg)) load = deps.loadavg;
  else if (typeof osImpl.loadavg === 'function') {
    try {
      const values = osImpl.loadavg();
      if (Array.isArray(values)) load = values;
    } catch (_) {
      // unavailable fallback below
    }
  }
  if (!Array.isArray(load) || !Number.isFinite(Number(load[0]))) {
    const loadText = readText(paths.loadavg, deps);
    if (loadText) {
      const parts = loadText.trim().split(/\s+/).map((item) => Number(item));
      if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) load = parts.slice(0, 3);
    }
  }
  const load1 = Number.isFinite(Number(load[0])) ? Number(load[0]) : null;
  const loadPerLogical =
    load1 !== null && effectiveLogical > 0 ? round(load1 / effectiveLogical, 3) : null;

  const governorText =
    options.cpuGovernor !== undefined
      ? options.cpuGovernor
      : readText(path.join(paths.sysdev, 'cpu0', 'cpufreq', 'scaling_governor'), deps);
  const cpuGovernor = governorText === null ? null : String(governorText).trim() || null;
  const cpuinfo = readText(paths.cpuinfo, deps);
  let freqAvg = null;
  let freqMax = null;
  if (cpuinfo) {
    const freqs = [];
    for (const line of cpuinfo.split(/\r?\n/)) {
      if (!line.startsWith('cpu MHz')) continue;
      const value = Number(line.split(':').slice(1).join(':').trim());
      if (Number.isFinite(value)) freqs.push(value);
    }
    if (freqs.length) {
      freqAvg = round(freqs.reduce((sum, value) => sum + value, 0) / freqs.length, 1);
      freqMax = round(Math.max(...freqs), 1);
    }
  }
  if (typeof options.cpuFreqAvgMhz === 'number') freqAvg = options.cpuFreqAvgMhz;
  if (typeof options.cpuFreqMaxMhz === 'number') freqMax = options.cpuFreqMaxMhz;
  let freqRegime = 'unknown';
  if (Number.isFinite(freqAvg) && Number.isFinite(freqMax) && freqMax > 0) {
    freqRegime = freqAvg / freqMax >= 0.85 ? 'nominal' : 'reduced';
  }

  let thermalRaw = options.thermalReport || deps.thermalReport || null;
  if (!thermalRaw && typeof deps.preflightThermal === 'function') {
    try {
      thermalRaw = deps.preflightThermal(options.thermalSettings || {}, deps.thermalDeps || {});
    } catch (error) {
      thermalRaw = {
        status: 'failed',
        ok: false,
        enabled: true,
        code: (error && error.code) || 'thermal_preflight_failed',
        message: String((error && error.message) || error),
      };
    }
  } else if (!thermalRaw && !options.skipThermal && !deps.skipThermal) {
    try {
      thermalRaw = thermalGuard.preflightThermal(
        options.thermalSettings || {},
        deps.thermalDeps || {}
      );
    } catch (error) {
      thermalRaw = {
        status: 'failed',
        ok: false,
        enabled: true,
        code: (error && error.code) || 'thermal_preflight_failed',
        message: String((error && error.message) || error),
      };
    }
  }
  const thermal = normalizeThermalReport(thermalRaw, {
    preflightMaxC: options.preflightMaxC,
    stopC: options.stopC,
  });

  const graphics = normalizeGraphicsReport(options.graphicsReport || deps.graphicsReport);
  const gpuMemory = readGpuMemory(options, deps);

  const remotionPkg = options.remotionVersion
    ? { version: options.remotionVersion }
    : null;
  let remotionVersion = remotionPkg ? remotionPkg.version : null;
  if (remotionVersion === null) {
    const entryRoot = options.entryRoot || path.resolve(__dirname, '..');
    const packageText = readText(path.join(entryRoot, 'package.json'), deps);
    if (packageText) {
      try {
        const pkg = JSON.parse(packageText);
        remotionVersion = pkg.dependencies ? pkg.dependencies.remotion || null : null;
      } catch (_) {
        remotionVersion = null;
      }
    }
  }
  const nodeVersion = options.nodeVersion || deps.nodeVersion || process.version;
  let chromiumVersion = options.chromiumVersion || deps.chromiumVersion || null;
  if (chromiumVersion === null) {
    const entryRoot = options.entryRoot || path.resolve(__dirname, '..');
    const versionCandidates = [
      path.join(entryRoot, '.remotion', 'chrome-headless-shell', 'VERSION'),
      path.join(process.cwd(), '.remotion', 'chrome-headless-shell', 'VERSION'),
      path.join(path.resolve(entryRoot, '..'), '.remotion', 'chrome-headless-shell', 'VERSION'),
    ];
    for (const candidate of versionCandidates) {
      const text = readText(candidate, deps);
      if (text && text.trim()) {
        chromiumVersion = text.trim().split(/\r?\n/)[0].trim();
        break;
      }
    }
  }

  const memorySummary = {
    total_bytes: hostTotal,
    available_bytes: availableMemory,
    host_total_bytes: hostTotal,
    host_available_bytes: hostAvailable,
    cgroup_limit_bytes: cgroupMemoryLimit,
    cgroup_used_bytes: cgroupMemoryUsed,
    cgroup_available_bytes: cgroupAvailable,
  };

  return {
    schema_version: SCHEMA_VERSION,
    detected_at: nowIso(),
    platform: options.platform || deps.platform || process.platform,
    arch: options.arch || deps.arch || process.arch,
    host: options.host || deps.host || `${process.platform}-${process.arch}`,
    cpu: {
      model: cpuModel,
      physical_cores: physicalCores,
      physical_source: physicalSource,
      logical_cores: totalLogical,
      effective_logical: effectiveLogical,
      affinity: affinityList || null,
      cpuset: cpusetList || null,
      container_quota_cpus: quotaCpus,
      container_quota_available: quotaCpus !== null,
      cpuset_available: cpusetList !== null,
      affinity_available: Boolean(affinityList),
      reasons,
    },
    container: {
      cpu_quota_cpus: quotaCpus,
      cpuset: cpusetList || null,
      memory_limit_bytes: cgroupMemoryLimit,
      memory_used_bytes: cgroupMemoryUsed,
    },
    memory: memorySummary,
    swap: {
      total_bytes: swapTotal,
      free_bytes: swapFree,
      used_bytes: swapUsed,
      pressure: pressure.memory,
      pressure_source: pressure.memory_source,
    },
    pressure: {
      memory: pressure.memory,
      memory_source: pressure.memory_source,
      cpu: pressure.cpu,
      cpu_source: pressure.cpu_source,
    },
    load: {
      load1,
      load5: Number.isFinite(Number(load[1])) ? Number(load[1]) : null,
      load15: Number.isFinite(Number(load[2])) ? Number(load[2]) : null,
      per_logical_cpu: loadPerLogical,
    },
    governor: cpuGovernor,
    frequency: {
      avg_mhz: freqAvg,
      max_mhz: freqMax,
      regime: freqRegime,
    },
    thermal,
    graphics,
    gpu_memory: gpuMemory,
    toolchain: {
      node_version: nodeVersion,
      remotion_version: remotionVersion,
      chromium_version: chromiumVersion,
    },
    thresholds,
  };
}

function normalizeRender(render = {}) {
  const source = render && typeof render === 'object' ? render : {};
  const sceneKey =
    source.scene_key !== undefined
      ? source.scene_key
      : source.sceneKey !== undefined
        ? source.sceneKey
        : source.scene && typeof source.scene === 'object' && source.scene.key !== undefined
          ? source.scene.key
          : null;
  return {
    targetId: source.targetId ?? source.target_id ?? null,
    compositionId: source.compositionId ?? source.composition_id ?? null,
    width: Number.isFinite(Number(source.width)) ? Number(source.width) : null,
    height: Number.isFinite(Number(source.height)) ? Number(source.height) : null,
    fps: Number.isFinite(Number(source.fps)) ? Number(source.fps) : null,
    frameCount: Number.isFinite(Number(source.frameCount ?? source.frame_count))
      ? Number(source.frameCount ?? source.frame_count)
      : null,
    sampleFrameSet:
      source.sampleFrameSet ??
      source.sample_frame_set ??
      source.sampleFrameSetHash ??
      source.sample_frame_set_hash ??
      null,
    scale: Number.isFinite(Number(source.scale)) ? Number(source.scale) : 1,
    codec: source.codec ?? null,
    crf: Number.isFinite(Number(source.crf)) ? Number(source.crf) : null,
    preset: source.preset ?? null,
    imageFormat: source.imageFormat ?? source.image_format ?? null,
    sceneKey,
    cacheState: source.cacheState ?? source.cache_state ?? null,
  };
}

function buildCompatibilityContext(context, render = {}, options = {}) {
  const thresholds = { ...DEFAULT_THRESHOLDS, ...(context.thresholds || {}), ...(options.thresholds || {}) };
  const normalized = normalizeRender(render);
  const thermal = context.thermal || {};
  const preflightMax =
    Number.isFinite(Number(thermal.preflight_max_c))
      ? Number(thermal.preflight_max_c)
      : thresholds_preflight_max(options);
  const temperature =
    Number.isFinite(Number(thermal.temp_c)) ? Number(thermal.temp_c) : null;
  const memoryAvailable = context.memory ? context.memory.available_bytes : null;
  const loadPerCpu = context.load ? context.load.per_logical_cpu : null;
  return {
    host: context.host ?? null,
    platform: context.platform ?? null,
    cpu_model: context.cpu ? context.cpu.model ?? null : null,
    physical_cores: context.cpu ? context.cpu.physical_cores ?? null : null,
    logical_cores: context.cpu ? context.cpu.logical_cores ?? null : null,
    node_version: context.toolchain ? context.toolchain.node_version ?? null : null,
    remotion_version: context.toolchain ? context.toolchain.remotion_version ?? null : null,
    chromium_version: context.toolchain ? context.toolchain.chromium_version ?? null : null,
    graphics_backend: context.graphics ? context.graphics.backend ?? 'unknown' : 'unknown',
    graphics_kind: context.graphics ? context.graphics.kind ?? 'unknown' : 'unknown',
    graphics_vendor: context.graphics ? context.graphics.vendor ?? 'unknown' : 'unknown',
    graphics_profile: context.graphics
      ? context.graphics.graphics_profile ?? context.graphics.resolved_profile ?? 'unknown'
      : 'unknown',
    graphics_output_policy: context.graphics ? context.graphics.output_policy ?? 'unknown' : 'unknown',
    render_target_id: normalized.targetId,
    render_composition_id: normalized.compositionId,
    render_width: normalized.width,
    render_height: normalized.height,
    render_fps: normalized.fps,
    render_frame_count: normalized.frameCount,
    render_sample_frame_set: normalized.sampleFrameSet,
    render_scale: normalized.scale,
    render_codec: normalized.codec,
    render_crf: normalized.crf,
    render_preset: normalized.preset,
    render_image_format: normalized.imageFormat,
    scene_key: normalized.sceneKey,
    cpu_governor: context.governor ?? null,
    cpu_freq_regime: context.frequency ? context.frequency.regime ?? 'unknown' : 'unknown',
    thermal_regime: thermalRegime(temperature, preflightMax, thresholds),
    memory_regime: memoryRegime(memoryAvailable, thresholds),
    load_regime: loadRegime(loadPerCpu, thresholds),
    cache_state: normalized.cacheState ?? options.cacheState ?? 'unknown',
  };
}

function thresholds_preflight_max(options) {
  if (options && Number.isFinite(Number(options.preflightMaxC))) {
    return Number(options.preflightMaxC);
  }
  return thermalGuard.DEFAULT_PREFLIGHT_MAX_C;
}

function buildCompatibilityKey(compatibility) {
  return sha256Text(canonicalJson(compatibility || {}));
}

function validateBenchmarkRecord(record, options = {}) {
  const thresholds = { ...DEFAULT_THRESHOLDS, ...(options.thresholds || {}) };
  const minWarmRuns = Number.isInteger(options.minWarmRuns)
    ? options.minWarmRuns
    : thresholds.min_warm_runs;
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    return { valid: false, reason: 'record_not_object' };
  }
  if (record.schema_version !== SCHEMA_VERSION) {
    return { valid: false, reason: 'unsupported_schema_version' };
  }
  if (!Number.isInteger(record.concurrency) || record.concurrency < 1) {
    return { valid: false, reason: 'invalid_concurrency' };
  }
  if (record.status !== 'completed' && record.status !== undefined) {
    return { valid: false, reason: 'benchmark_not_completed' };
  }
  if (record.status === undefined) {
    return { valid: false, reason: 'incomplete_benchmark_record' };
  }
  if (record.incomplete === true || record.completed === false) {
    return { valid: false, reason: 'incomplete_benchmark_record' };
  }
  if (record.thermal_aborted === true) {
    return { valid: false, reason: 'thermal_aborted_benchmark' };
  }
  if (
    record.thermal &&
    typeof record.thermal === 'object' &&
    (record.thermal.aborted === true ||
      record.thermal.status === 'aborted' ||
      record.thermal.status === 'failed')
  ) {
    return { valid: false, reason: 'thermal_aborted_benchmark' };
  }
  if (!record.compatibility || typeof record.compatibility !== 'object') {
    return { valid: false, reason: 'missing_compatibility' };
  }
  for (const key of COMPATIBILITY_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(record.compatibility, key)) {
      return { valid: false, reason: `missing_compatibility_field:${key}` };
    }
  }
  const gate = record.gate;
  if (!gate || typeof gate !== 'object') {
    return { valid: false, reason: 'missing_gate' };
  }
  if (gate.thermal_status !== undefined) {
    const normalized = String(gate.thermal_status).toLowerCase();
    if (normalized.includes('abort') || normalized === 'failed') {
      return { valid: false, reason: 'thermal_aborted_benchmark' };
    }
    if (normalized !== 'ok' && normalized !== 'completed') {
      return { valid: false, reason: 'thermal_status_not_ok' };
    }
  } else {
    return { valid: false, reason: 'missing_thermal_status' };
  }
  if (gate.pixel_identical !== true) {
    return { valid: false, reason: 'pixel_identical_not_confirmed' };
  }
  if (gate.baseline_repeatable !== true) {
    return { valid: false, reason: 'baseline_not_repeatable' };
  }
  const measurement = record.measurement;
  if (!measurement || typeof measurement !== 'object') {
    return { valid: false, reason: 'missing_measurement' };
  }
  const warmRunCount = measurement.warm_run_count ?? measurement.warmRunCount;
  if (!Number.isInteger(warmRunCount) || warmRunCount < minWarmRuns) {
    return { valid: false, reason: 'insufficient_warm_runs' };
  }
  const runs = measurement.runs;
  if (!Array.isArray(runs) || runs.length < warmRunCount) {
    return { valid: false, reason: 'missing_measured_runs' };
  }
  if (!runs.every((value) => Number.isFinite(Number(value)) && Number(value) > 0)) {
    return { valid: false, reason: 'invalid_measured_runs' };
  }
  const medianMs = measurement.median_ms ?? measurement.medianMs;
  const p95Ms = measurement.p95_ms ?? measurement.p95Ms;
  if (!(Number.isFinite(Number(medianMs)) && Number(medianMs) > 0)) {
    return { valid: false, reason: 'invalid_median_ms' };
  }
  if (!(Number.isFinite(Number(p95Ms)) && Number(p95Ms) > 0)) {
    return { valid: false, reason: 'invalid_p95_ms' };
  }
  return {
    valid: true,
    record: {
      ...record,
      measurement: {
        ...measurement,
        warm_run_count: warmRunCount,
        median_ms: Number(medianMs),
        p95_ms: Number(p95Ms),
        peak_memory_bytes: Number.isFinite(Number(measurement.peak_memory_bytes))
          ? Number(measurement.peak_memory_bytes)
          : null,
      },
    },
  };
}

function loadCompatibleBenchmarks(options = {}) {
  const historyPath = options.historyPath
    ? path.resolve(options.historyPath)
    : DEFAULT_HISTORY_PATH;
  const result = {
    path: historyPath,
    exists: false,
    total_lines: 0,
    valid_records: 0,
    incompatible_records: 0,
    corrupt_lines: 0,
    invalid_records: [],
    incompatible: [],
    compatible_records: [],
    baseline_records: [],
    candidate_records: [],
  };
  let text = null;
  if (options.deps && options.deps.files &&
      Object.prototype.hasOwnProperty.call(options.deps.files, historyPath)) {
    text = options.deps.files[historyPath];
  } else {
    try {
      text = fs.readFileSync(historyPath, 'utf8');
    } catch (_) {
      text = null;
    }
  }
  if (text === null || text === undefined) return result;
  result.exists = true;
  const compatibility = options.compatibility || null;
  const expectedKey = compatibility ? buildCompatibilityKey(compatibility) : null;
  const allRecords = [];
  for (const rawLine of String(text).split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    result.total_lines += 1;
    let parsed;
    try {
      parsed = JSON.parse(rawLine);
    } catch (_) {
      result.corrupt_lines += 1;
      continue;
    }
    const validation = validateBenchmarkRecord(parsed, options);
    if (!validation.valid) {
      result.invalid_records.push({ line: result.total_lines, reason: validation.reason });
      continue;
    }
    result.valid_records += 1;
    const record = validation.record;
    const key = buildCompatibilityKey(record.compatibility);
    record.compatibility_key = key;
    allRecords.push(record);
    if (expectedKey === null || key !== expectedKey) {
      result.incompatible_records += 1;
      result.incompatible.push({ line: result.total_lines, record_id: record.record_id || null });
      continue;
    }
    result.compatible_records.push(record);
  }

  // Latest valid compatible record per concurrency.
  const latestByConcurrency = new Map();
  for (const record of allRecords) {
    if (expectedKey !== null && record.compatibility_key !== expectedKey) continue;
    const existing = latestByConcurrency.get(record.concurrency);
    if (!existing) {
      latestByConcurrency.set(record.concurrency, record);
      continue;
    }
    const existingTime = Date.parse(existing.recorded_at || '') || 0;
    const candidateTime = Date.parse(record.recorded_at || '') || 0;
    if (candidateTime >= existingTime) latestByConcurrency.set(record.concurrency, record);
  }
  for (const [concurrency, record] of latestByConcurrency.entries()) {
    if (concurrency === 1) result.baseline_records.push(record);
    else result.candidate_records.push(record);
  }
  result.candidate_records.sort((a, b) => a.concurrency - b.concurrency);
  return result;
}

function validateConcurrencyValue(value, label, context) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1) {
    return { ok: false, error: `${label} must be a positive integer` };
  }
  const totalLogical = context.cpu && context.cpu.logical_cores
    ? context.cpu.logical_cores
    : os.cpus().length;
  const maxCpus = Math.max(1, totalLogical || 1);
  if (number > maxCpus) {
    return { ok: false, error: `${label} ${number} exceeds logical CPUs ${maxCpus}` };
  }
  return { ok: true, value: number };
}

function summarizeContext(context) {
  return {
    platform: context.platform,
    arch: context.arch,
    host: context.host,
    cpu: { ...context.cpu },
    container: { ...context.container },
    memory: { ...context.memory },
    swap: { ...context.swap },
    load: { ...context.load },
    pressure: { ...context.pressure },
    governor: context.governor,
    frequency: { ...context.frequency },
    thermal: { ...context.thermal },
    graphics: { ...context.graphics },
    gpu_memory: { ...context.gpu_memory },
    toolchain: { ...context.toolchain },
  };
}

function selectConcurrency(options = {}) {
  const startedHr = process.hrtime.bigint();
  const profile = options.profile || 'manual';
  if (!PROFILES.includes(profile)) {
    return {
      schema_version: SCHEMA_VERSION,
      ok: false,
      action: 'abort',
      error_code: 'invalid_concurrency_profile',
      message: `invalid concurrency profile: ${profile}`,
      requested_profile: profile,
      requested_concurrency: options.manualConcurrency ?? null,
      selected_concurrency: null,
      fallback_used: false,
      fallback_reasons: [],
      reasons: ['invalid_concurrency_profile'],
      resource_constraints: {},
      caps: {},
      evidence: {},
      thermal: { decision: 'not_evaluated' },
      selection_overhead_ms: round(Number(process.hrtime.bigint() - startedHr) / 1e6, 3),
    };
  }
  const thresholds = { ...DEFAULT_THRESHOLDS, ...(options.thresholds || {}) };
  const context = options.context || detectConcurrencyContext(options, options.deps || {});
  const thermal = context.thermal || { status: 'unavailable', ok: null, enabled: null };
  const reasons = [];
  const fallbackReasons = [];
  const requestedConcurrency =
    options.manualConcurrency !== undefined && options.manualConcurrency !== null
      ? Number(options.manualConcurrency)
      : null;

  const finish = (payload) => ({
    schema_version: SCHEMA_VERSION,
    requested_profile: profile,
    requested_concurrency: requestedConcurrency,
    requested_default_concurrency:
      options.defaultConcurrency !== undefined ? Number(options.defaultConcurrency) : null,
    selection_overhead_ms: round(Number(process.hrtime.bigint() - startedHr) / 1e6, 3),
    resource_constraints: summarizeContext(context),
    ...payload,
  });

  const explicitConflict =
    profile !== 'manual' &&
    options.manualConcurrency !== undefined &&
    options.manualConcurrency !== null;
  if (explicitConflict) {
    return finish({
      ok: false,
      action: 'abort',
      error_code: 'concurrency_profile_conflict',
      message:
        `explicit concurrency ${requestedConcurrency} conflicts with concurrency profile ` +
        `'${profile}'; omit --concurrency when using conservative/auto`,
      selected_concurrency: null,
      fallback_used: false,
      fallback_reasons: ['concurrency_profile_conflict'],
      reasons: ['concurrency_profile_conflict'],
      caps: {},
      evidence: {},
      thermal: { ...thermal, decision: 'not_evaluated' },
    });
  }

  const thermalFailed =
    thermal.available !== false &&
    thermal.ok === false &&
    thermal.status !== 'disabled';
  if (thermalFailed) {
    return finish({
      ok: false,
      action: 'abort',
      error_code: thermal.code || 'thermal_preflight_failed',
      message: thermal.message || 'thermal preflight rejected concurrency selection',
      selected_concurrency: null,
      fallback_used: false,
      fallback_reasons: ['thermal_preflight_failed'],
      reasons: ['thermal_preflight_failed'],
      caps: {},
      evidence: {},
      thermal: { ...thermal, decision: 'preflight_rejected' },
    });
  }

  if (profile === 'manual') {
    const candidate =
      options.manualConcurrency !== undefined && options.manualConcurrency !== null
        ? options.manualConcurrency
        : options.defaultConcurrency !== undefined
          ? options.defaultConcurrency
          : 1;
    const validated = validateConcurrencyValue(candidate, 'manual concurrency', context);
    if (!validated.ok) {
      return finish({
        ok: false,
        action: 'abort',
        error_code: 'invalid_concurrency',
        message: validated.error,
        selected_concurrency: null,
        fallback_used: false,
        fallback_reasons: ['invalid_concurrency'],
        reasons: ['invalid_concurrency'],
        caps: {},
        evidence: {},
        thermal: { ...thermal, decision: thermal.status === 'disabled' ? 'disabled' : 'reported' },
      });
    }
    reasons.push(
      requestedConcurrency !== null ? 'manual_explicit_concurrency' : 'manual_default_concurrency'
    );
    return finish({
      ok: true,
      action: 'render',
      selected_concurrency: validated.value,
      fallback_used: false,
      fallback_reasons: [],
      reasons,
      caps: { hard_cap: validated.value },
      evidence: {},
      thermal: { ...thermal, decision: thermal.status === 'disabled' ? 'disabled' : 'reported' },
    });
  }

  if (profile === 'conservative') {
    return finish({
      ok: true,
      action: 'render',
      selected_concurrency: 1,
      fallback_used: false,
      fallback_reasons: [],
      reasons: ['conservative_profile'],
      caps: { hard_cap: 1 },
      evidence: {},
      thermal: { ...thermal, decision: thermal.status === 'disabled' ? 'disabled' : 'reported' },
    });
  }

  // auto
  const constraintReasons = [];
  const cpu = context.cpu || {};
  let hardCap = 1;
  const physical = Number.isInteger(cpu.physical_cores) && cpu.physical_cores > 0
    ? cpu.physical_cores
    : null;
  const effectiveLogical = Number.isInteger(cpu.effective_logical) && cpu.effective_logical > 0
    ? cpu.effective_logical
    : null;
  const quota = Number.isInteger(cpu.container_quota_cpus) && cpu.container_quota_cpus > 0
    ? cpu.container_quota_cpus
    : null;
  if (physical === null) {
    constraintReasons.push('physical_topology_unavailable');
  }
  if (effectiveLogical === null) {
    constraintReasons.push('cpu_limit_unavailable');
  }
  if (physical !== null && effectiveLogical !== null) {
    hardCap = Math.max(1, Math.min(physical, effectiveLogical));
    if (quota !== null) hardCap = Math.min(hardCap, quota);
  }
  if (cpu.affinity_available === false && !cpu.effective_logical) {
    constraintReasons.push('affinity_unavailable');
  }

  const memory = context.memory || {};
  const availableMemory = finiteNumberOrNull(memory.available_bytes);
  if (availableMemory === null) {
    constraintReasons.push('memory_unavailable');
  } else if (availableMemory < thresholds.min_memory_reserve_bytes) {
    constraintReasons.push('memory_headroom');
  }
  const memoryPressure = finiteNumberOrNull(
    context.pressure && context.pressure.memory
      ? context.pressure.memory.full_avg10
      : null
  );
  if (memoryPressure !== null && memoryPressure > 0) {
    constraintReasons.push('memory_pressure');
  }
  const swap = context.swap || {};
  const swapTotal = finiteNumberOrNull(swap.total_bytes);
  const swapFree = finiteNumberOrNull(swap.free_bytes);
  if (
    swapTotal !== null &&
    swapTotal > 0 &&
    swapFree !== null &&
    swapFree === 0 &&
    availableMemory !== null &&
    availableMemory < thresholds.min_memory_reserve_bytes * 2
  ) {
    constraintReasons.push('swap_pressure');
  }

  const loadPerCpu = finiteNumberOrNull(
    context.load ? context.load.per_logical_cpu : null
  );
  if (loadPerCpu === null) {
    constraintReasons.push('load_unavailable');
  } else if (loadPerCpu > thresholds.high_load_per_logical_cpu) {
    constraintReasons.push('high_load');
  }
  const cpuPressure = finiteNumberOrNull(
    context.pressure && context.pressure.cpu
      ? context.pressure.cpu.some_avg10
      : null
  );
  if (cpuPressure !== null && cpuPressure > thresholds.high_cpu_pressure_avg10) {
    constraintReasons.push('cpu_pressure');
  }

  const tempC = finiteNumberOrNull(thermal.temp_c);
  const maxTempC = finiteNumberOrNull(thermal.max_temp_c);
  const thermalMax = tempC !== null ? tempC : maxTempC;
  const preflightMax =
    finiteNumberOrNull(thermal.preflight_max_c) !== null
      ? Number(thermal.preflight_max_c)
      : thresholds_preflight_max(options);
  let thermalDecision = 'reported';
  if (thermal.enabled === false || thermal.status === 'disabled') {
    constraintReasons.push('thermal_protection_disabled');
    thermalDecision = 'disabled_reduced_to_one';
  } else if (thermalMax === null) {
    constraintReasons.push('thermal_unavailable');
    thermalDecision = 'unavailable';
  } else if (thermalMax >= preflightMax - thresholds.thermal_margin_c) {
    constraintReasons.push('thermal_margin');
    thermalDecision = 'reduced_to_one';
  } else {
    thermalDecision = 'headroom_ok';
  }

  const constraintsUnique = Array.from(new Set(constraintReasons));
  if (hardCap < 2 || constraintsUnique.length > 0) {
    hardCap = 1;
  }
  const caps = {
    physical_cores: physical,
    effective_logical_cpus: effectiveLogical,
    container_quota_cpus: quota,
    hard_cap: hardCap,
  };

  const compatibility = buildCompatibilityContext(context, options.render || {}, options);
  const compatibilityKey = buildCompatibilityKey(compatibility);
  const history = loadCompatibleBenchmarks({
    historyPath: options.historyPath,
    compatibility,
    thresholds,
    minWarmRuns: options.minWarmRuns,
    deps: options.deps,
  });

  if (hardCap < 2 || constraintsUnique.length > 0) {
    for (const reason of constraintsUnique) fallbackReasons.push(reason);
    if (hardCap < 2 && !constraintsUnique.length) fallbackReasons.push('hard_cap_one');
    return finish({
      ok: true,
      action: 'render',
      selected_concurrency: 1,
      fallback_used: true,
      fallback_reasons: Array.from(new Set(fallbackReasons)),
      reasons: ['auto_insufficient_resources'],
      caps,
      evidence: {
        history_path: history.path,
        history_exists: history.exists,
        compatible_key: compatibilityKey,
        compatible_benchmark_count: history.compatible_records.length,
        baseline_records: history.baseline_records.length,
        candidate_records: history.candidate_records.length,
      },
      compatibility,
      thermal: { ...thermal, decision: thermalDecision },
    });
  }

  if (!history.exists) {
    fallbackReasons.push('no_compatible_benchmark');
    reasons.push('history_missing');
  } else if (history.compatible_records.length === 0) {
    fallbackReasons.push('no_compatible_benchmark');
  }
  const baseline = history.baseline_records[0] || null;
  if (!baseline) fallbackReasons.push('no_baseline_benchmark');
  const eligible = [];
  if (baseline) {
    for (const candidate of history.candidate_records) {
      if (candidate.concurrency > hardCap) continue;
      const baseMedian = baseline.measurement.median_ms;
      const candidateMedian = candidate.measurement.median_ms;
      const improvement = (baseMedian - candidateMedian) / baseMedian;
      if (!(improvement >= thresholds.min_improvement_ratio && candidateMedian < baseMedian)) {
        continue;
      }
      if (candidate.measurement.p95_ms > baseline.measurement.p95_ms) continue;
      const peak = Number(candidate.measurement.peak_memory_bytes);
      if (
        Number.isFinite(peak) &&
        peak > 0 &&
        availableMemory !== null &&
        availableMemory < peak
      ) {
        continue;
      }
      eligible.push({ candidate, improvement });
    }
  }
  eligible.sort((a, b) => {
    if (b.improvement !== a.improvement) return b.improvement - a.improvement;
    return a.candidate.concurrency - b.candidate.concurrency;
  });

  const evidence = {
    history_path: history.path,
    history_exists: history.exists,
    compatible_key: compatibilityKey,
    compatible_benchmark_count: history.compatible_records.length,
    baseline_records: history.baseline_records.length,
    candidate_records: history.candidate_records.length,
    invalid_records: history.invalid_records.slice(0, 20),
    corrupt_lines: history.corrupt_lines,
    baseline: baseline
      ? {
          concurrency: baseline.concurrency,
          median_ms: baseline.measurement.median_ms,
          p95_ms: baseline.measurement.p95_ms,
          record_id: baseline.record_id || null,
        }
      : null,
    selected: null,
  };

  if (!eligible.length) {
    if (history.compatible_records.length > 0) fallbackReasons.push('no_improving_candidate');
    return finish({
      ok: true,
      action: 'render',
      selected_concurrency: 1,
      fallback_used: true,
      fallback_reasons: Array.from(new Set(fallbackReasons)),
      reasons: ['auto_no_compatible_evidence'],
      caps,
      evidence,
      compatibility,
      thermal: { ...thermal, decision: thermalDecision },
    });
  }

  const chosen = eligible[0].candidate;
  evidence.selected = {
    concurrency: chosen.concurrency,
    median_ms: chosen.measurement.median_ms,
    p95_ms: chosen.measurement.p95_ms,
    improvement_ratio: round(eligible[0].improvement, 4),
    record_id: chosen.record_id || null,
  };
  reasons.push('compatible_benchmark_improvement');
  return finish({
    ok: true,
    action: 'render',
    selected_concurrency: chosen.concurrency,
    fallback_used: false,
    fallback_reasons: [],
    reasons,
    caps,
    evidence,
    compatibility,
    thermal: { ...thermal, decision: thermalDecision },
  });
}

function parseAgentArgs(argv) {
  const { args } = parseArgs(argv);
  return { args };
}

async function main(argv) {
  const [command, ...rest] = argv;
  const { args } = parseAgentArgs(rest);
  const readRequestJson = () => {
    if (typeof args['request-json'] === 'string') return JSON.parse(args['request-json']);
    if (typeof args['input-json'] === 'string') {
      return JSON.parse(fs.readFileSync(path.resolve(args['input-json']), 'utf8'));
    }
    return null;
  };
  if (command === 'inspect') {
    const request = readRequestJson() || {};
    const context = detectConcurrencyContext(
      {
        ...request,
        probeGpuMemory: args['probe-gpu-memory'] === 'true' || args['gpu-memory'] === 'true',
      },
      {}
    );
    const payload = {
      schema_version: SCHEMA_VERSION,
      context: summarizeContext(context),
      compatibility: buildCompatibilityContext(context, request.render || {}, request),
    };
    process.stdout.write(JSON.stringify(payload, null, args.pretty === 'true' ? 2 : 0) + '\n');
    return;
  }
  if (command === 'select') {
    let request;
    if (typeof args['request-json'] === 'string') {
      request = JSON.parse(args['request-json']);
    } else if (typeof args['input-json'] === 'string') {
      request = JSON.parse(fs.readFileSync(path.resolve(args['input-json']), 'utf8'));
    } else {
      request = {};
      if (args.profile !== undefined) request.profile = args.profile;
      if (args.concurrency !== undefined) request.manualConcurrency = Number(args.concurrency);
      if (args['default-concurrency'] !== undefined) {
        request.defaultConcurrency = Number(args['default-concurrency']);
      }
      if (args.history !== undefined) request.historyPath = args.history;
      if (args['render-settings'] !== undefined) {
        request.render = JSON.parse(fs.readFileSync(path.resolve(args['render-settings']), 'utf8'));
      }
      if (args['thermal-report'] !== undefined) {
        request.thermalReport = JSON.parse(
          fs.readFileSync(path.resolve(args['thermal-report']), 'utf8')
        );
      }
      if (args['graphics-report'] !== undefined) {
        request.graphicsReport = JSON.parse(
          fs.readFileSync(path.resolve(args['graphics-report']), 'utf8')
        );
      }
      if (args['probe-gpu-memory'] === 'true') request.probeGpuMemory = true;
      if (args['cache-state'] !== undefined) request.cacheState = args['cache-state'];
      if (args['scene-key'] !== undefined) {
        request.render = { ...(request.render || {}), scene_key: args['scene-key'] };
      }
    }
    const decision = selectConcurrency(request);
    if (args.report !== undefined) {
      const reportPath = path.resolve(args.report);
      fs.mkdirSync(path.dirname(reportPath), { recursive: true });
      fs.writeFileSync(reportPath, JSON.stringify(decision, null, 2) + '\n');
    }
    process.stdout.write(JSON.stringify(decision) + '\n');
    process.exitCode = decision.action === 'render' ? 0 : 2;
    return;
  }
  throw new Error(
    'usage: concurrency-selector.cjs <inspect|select> [--profile manual|conservative|auto] ' +
      '[--concurrency N] [--default-concurrency N] [--render-settings PATH] ' +
      '[--history PATH] [--thermal-report PATH] [--graphics-report PATH] [--report PATH]'
  );
}

module.exports = {
  SCHEMA_VERSION,
  PROFILES,
  DEFAULT_HISTORY_PATH,
  DEFAULT_THRESHOLDS,
  COMPATIBILITY_KEYS,
  canonicalJson,
  parseArgs,
  parseCpuList,
  buildCompatibilityContext,
  buildCompatibilityKey,
  detectConcurrencyContext,
  validateBenchmarkRecord,
  loadCompatibleBenchmarks,
  selectConcurrency,
};

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(
      JSON.stringify({
        ok: false,
        code: error.code || 'concurrency_selector_error',
        error: String((error && error.message) || error),
      }) + '\n'
    );
    process.exitCode = 1;
  });
}
