'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');

const STAGE_KEYS = Object.freeze([
  'startup_ms',
  'bundle_ms',
  'frame_processing_ms',
  'capture_ms',
  'encode_ms',
  'total_ms',
]);

const CONDITION_COMPATIBILITY_FIELDS = Object.freeze([
  'host',
  'cpu_governor',
  'cpu_freq_regime',
  'thermal_regime',
  'graphics_backend',
  'graphics_profile',
  'output_policy',
  'concurrency',
  'codec',
  'crf',
  'image_format',
  'scale',
  'node_version',
  'remotion_version',
  'chromium_version',
  'cache_state',
]);

function round(value, digits = 3) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function toFiniteOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function toNonNegativeInt(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.trunc(number);
}

function percentile(sortedValues, p) {
  if (sortedValues.length === 0) return null;
  if (sortedValues.length === 1) return round(sortedValues[0]);
  const index = (sortedValues.length - 1) * p;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;
  const value = sortedValues[lower] * (1 - weight) + sortedValues[upper] * weight;
  return round(value);
}

function summarizeNumbers(values, options = {}) {
  const numbers = (values || []).filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (numbers.length === 0) {
    return { count: 0, min: null, median: null, p90: null, p95: null, p99: null, max: null };
  }
  const result = {
    count: numbers.length,
    min: round(numbers[0]),
    median: percentile(numbers, 0.5),
    p90: percentile(numbers, 0.9),
    p95: percentile(numbers, 0.95),
    p99: percentile(numbers, 0.99),
    max: round(numbers[numbers.length - 1]),
  };
  if (options.includeMean) {
    result.mean = round(numbers.reduce((sum, value) => sum + value, 0) / numbers.length);
  }
  return result;
}

function deriveFrequencyRegime(input) {
  if (input.cpu_freq_regime) return String(input.cpu_freq_regime);
  const avg = toFiniteOrNull(input.cpu_freq_avg_mhz);
  if (avg === null) return 'unknown';
  return `${Math.round(avg / 200) * 200}MHz-band`;
}

function deriveThermalRegime(input) {
  if (input.thermal_regime) return String(input.thermal_regime);
  const start = toFiniteOrNull(input.thermal_start_c);
  if (start === null) return 'unknown';
  if (start < 60) return 'cool';
  if (start < 72) return 'warm';
  return 'hot';
}

function buildCondition(input = {}) {
  const avgFreq = toFiniteOrNull(input.cpu_freq_avg_mhz);
  const maxFreq = toFiniteOrNull(input.cpu_freq_max_mhz);
  return {
    host: input.host === undefined ? null : input.host,
    cpu_model: input.cpu_model || null,
    cpu_governor: input.cpu_governor || null,
    cpu_freq_avg_mhz: avgFreq,
    cpu_freq_max_mhz: maxFreq,
    cpu_freq_regime: deriveFrequencyRegime(input),
    thermal_start_c: toFiniteOrNull(input.thermal_start_c),
    thermal_max_c: toFiniteOrNull(input.thermal_max_c),
    thermal_end_c: toFiniteOrNull(input.thermal_end_c),
    thermal_regime: deriveThermalRegime(input),
    graphics_backend: input.graphics_backend || null,
    graphics_profile: input.graphics_profile || null,
    output_policy: input.output_policy || null,
    concurrency: toFiniteOrNull(input.concurrency),
    codec: input.codec || null,
    crf: toFiniteOrNull(input.crf),
    image_format: input.image_format || null,
    scale: toFiniteOrNull(input.scale),
    node_version: input.node_version || null,
    remotion_version: input.remotion_version || null,
    chromium_version: input.chromium_version || null,
    cache_state: input.cache_state || 'warm',
  };
}

function normalizeCache(cache = {}) {
  const geometry = cache.geometry || {};
  const geometryHits = toNonNegativeInt(cache.geometry_hits ?? geometry.hits ?? 0);
  const geometryMisses = toNonNegativeInt(cache.geometry_misses ?? geometry.misses ?? 0);
  const bundleCache = cache.bundle_cache || cache.bundle || 'unknown';
  const defaultHits = geometryHits + (bundleCache === 'hit' ? 1 : 0);
  const defaultMisses = geometryMisses + (bundleCache === 'miss' ? 1 : 0);
  return {
    bundle_cache: bundleCache,
    hits: toNonNegativeInt(cache.hits ?? cache.total_hits ?? defaultHits),
    misses: toNonNegativeInt(cache.misses ?? cache.total_misses ?? defaultMisses),
    geometry_hits: geometryHits,
    geometry_misses: geometryMisses,
  };
}

function normalizeTimingSample(sample = {}) {
  const rawStages = sample.stages || sample.timings || {};
  const stages = {};
  for (const key of STAGE_KEYS) {
    const rawValue = rawStages[key] !== undefined ? rawStages[key] : sample[key];
    const value = toFiniteOrNull(rawValue);
    if (value !== null && value < 0) {
      throw new ValidationError(`timing ${key} must be non-negative`, 'invalid_timing');
    }
    stages[key] = value;
  }
  if (stages.total_ms === null) {
    const parts = STAGE_KEYS.filter((key) => key !== 'total_ms').map((key) => stages[key]);
    if (parts.some((value) => value !== null)) {
      stages.total_ms = round(parts.reduce((sum, value) => sum + (value || 0), 0));
    }
  }
  if (stages.total_ms === null) {
    throw new ValidationError('timing sample requires total_ms or measurable stages', 'invalid_timing');
  }
  const condition = buildCondition(sample.condition || {});
  const frames = toFiniteOrNull(sample.frames);
  const cache = normalizeCache(sample.cache || {});
  return {
    label: sample.label || null,
    run: sample.run === undefined ? null : sample.run,
    kind: sample.kind || null,
    frames: frames === null ? null : toNonNegativeInt(frames),
    stages,
    frames_per_second:
      frames !== null && frames > 0 && stages.total_ms > 0
        ? round((frames * 1000) / stages.total_ms)
        : null,
    condition,
    condition_key: conditionKey(condition),
    cache,
    thermal: sample.thermal || null,
  };
}

function conditionKey(conditionInput = {}) {
  const condition = buildCondition(conditionInput);
  const subset = {};
  for (const field of CONDITION_COMPATIBILITY_FIELDS) subset[field] = condition[field] === undefined ? null : condition[field];
  return JSON.stringify(subset);
}

function assertConditionsCompatible(conditions) {
  const keys = Array.from(new Set(conditions.map((condition) => conditionKey(condition))));
  if (keys.length > 1) {
    throw new ValidationError(
      `incompatible benchmark conditions: ${keys.length} distinct condition groups cannot be combined`,
      'incompatible_conditions',
      { condition_keys: keys },
    );
  }
  return keys[0] || null;
}

function aggregateCache(samples) {
  const totals = {
    bundle_hits: 0,
    bundle_misses: 0,
    geometry_hits: 0,
    geometry_misses: 0,
    hits: 0,
    misses: 0,
  };
  for (const sample of samples) {
    const cache = sample.cache;
    if (cache.bundle_cache === 'hit') totals.bundle_hits += 1;
    if (cache.bundle_cache === 'miss') totals.bundle_misses += 1;
    totals.geometry_hits += cache.geometry_hits;
    totals.geometry_misses += cache.geometry_misses;
    totals.hits += cache.hits;
    totals.misses += cache.misses;
  }
  return totals;
}

function summarizePerformanceGroup(samples) {
  if (!Array.isArray(samples) || samples.length === 0) {
    throw new ValidationError('performance summary requires at least one sample', 'no_performance_samples');
  }
  const normalized = samples.map(normalizeTimingSample);
  const conditionKeys = Array.from(new Set(normalized.map((sample) => sample.condition_key)));
  if (conditionKeys.length > 1) {
    throw new ValidationError(
      'incompatible benchmark conditions: refusing to combine samples from different regimes',
      'incompatible_conditions',
      { condition_keys: conditionKeys },
    );
  }
  const stages = {};
  for (const key of STAGE_KEYS) {
    const values = normalized.map((sample) => sample.stages[key]).filter((value) => value !== null);
    stages[key] = values.length > 0 ? summarizeNumbers(values) : null;
  }
  const totalValues = normalized.map((sample) => sample.stages.total_ms);
  const fpsValues = normalized.map((sample) => sample.frames_per_second).filter((value) => value !== null);
  const totalSummary = summarizeNumbers(totalValues);
  const thermalValues = normalized
    .map((sample) => sample.thermal)
    .filter((thermal) => thermal && typeof thermal === 'object');
  return {
    ok: true,
    condition: normalized[0].condition,
    condition_key: conditionKeys[0],
    sample_count: normalized.length,
    stages,
    total_ms: totalSummary,
    median_latency_ms: totalSummary.median,
    tail_latency_ms: {
      p95: totalSummary.p95,
      p99: totalSummary.p99,
      max: totalSummary.max,
    },
    frames_per_second: fpsValues.length > 0 ? summarizeNumbers(fpsValues) : null,
    cache: aggregateCache(normalized),
    thermal: {
      recorded_runs: thermalValues.length,
      max_start_c: thermalValues.length ? Math.max(...thermalValues.map((item) => Number(item.start_temp_c ?? 0))) : null,
      max_observed_c: thermalValues.length ? Math.max(...thermalValues.map((item) => Number(item.max_temp_c ?? 0))) : null,
      aborted_runs: thermalValues.filter((item) => item.aborted).length,
    },
    samples: normalized.map((sample) => ({
      label: sample.label,
      run: sample.run,
      kind: sample.kind,
      frames: sample.frames,
      stages: sample.stages,
      frames_per_second: sample.frames_per_second,
      cache: sample.cache,
    })),
  };
}

function summarizePerformance(samples, options = {}) {
  if (!Array.isArray(samples) || samples.length === 0) {
    throw new ValidationError('performance summary requires at least one sample', 'no_performance_samples');
  }
  if (options.groupByCondition) {
    const normalized = samples.map(normalizeTimingSample);
    const groups = new Map();
    for (const sample of normalized) {
      if (!groups.has(sample.condition_key)) groups.set(sample.condition_key, []);
      groups.get(sample.condition_key).push(sample);
    }
    return {
      ok: true,
      groups: Array.from(groups.values()).map((group) => summarizePerformanceGroup(group)),
    };
  }
  return summarizePerformanceGroup(samples);
}

function comparePerformanceSummaries(baselineSummary, candidateSummary) {
  if (!baselineSummary || !candidateSummary) {
    throw new ValidationError('both performance summaries are required', 'missing_performance_summary');
  }
  if (baselineSummary.condition_key !== candidateSummary.condition_key) {
    throw new ValidationError(
      'incompatible benchmark conditions: baseline and candidate summaries cannot be compared',
      'incompatible_conditions',
      {
        baseline_condition_key: baselineSummary.condition_key,
        candidate_condition_key: candidateSummary.condition_key,
      },
    );
  }
  const baselineMedian = baselineSummary.median_latency_ms;
  const candidateMedian = candidateSummary.median_latency_ms;
  const baselineP95 = baselineSummary.tail_latency_ms ? baselineSummary.tail_latency_ms.p95 : null;
  const candidateP95 = candidateSummary.tail_latency_ms ? candidateSummary.tail_latency_ms.p95 : null;
  return {
    ok: true,
    comparable: true,
    condition_key: baselineSummary.condition_key,
    baseline_median_ms: baselineMedian,
    candidate_median_ms: candidateMedian,
    median_delta_ms: baselineMedian !== null && candidateMedian !== null ? round(candidateMedian - baselineMedian) : null,
    median_delta_percent:
      baselineMedian !== null && candidateMedian !== null && baselineMedian > 0
        ? round(((candidateMedian - baselineMedian) / baselineMedian) * 100, 2)
        : null,
    baseline_p95_ms: baselineP95,
    candidate_p95_ms: candidateP95,
    p95_delta_ms: baselineP95 !== null && candidateP95 !== null ? round(candidateP95 - baselineP95) : null,
    baseline_fps_median:
      baselineSummary.frames_per_second && baselineSummary.frames_per_second.median !== undefined
        ? baselineSummary.frames_per_second.median
        : null,
    candidate_fps_median:
      candidateSummary.frames_per_second && candidateSummary.frames_per_second.median !== undefined
        ? candidateSummary.frames_per_second.median
        : null,
  };
}

class RenderSessionCache {
  constructor(options = {}) {
    this.maxEntries = Number.isInteger(options.maxEntries) && options.maxEntries > 0 ? options.maxEntries : 64;
    this.entries = new Map();
    this.hits = 0;
    this.misses = 0;
    this.evictions = 0;
  }

  has(key) {
    return this.entries.has(key);
  }

  async getOrCreate(key, factory) {
    if (this.entries.has(key)) {
      this.hits += 1;
      const value = this.entries.get(key);
      this.entries.delete(key);
      this.entries.set(key, value);
      return value;
    }
    this.misses += 1;
    const value = await factory();
    if (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) {
        this.entries.delete(oldest);
        this.evictions += 1;
      }
    }
    this.entries.set(key, value);
    return value;
  }

  recordHit(count = 1) {
    this.hits += count;
  }

  recordMiss(count = 1) {
    this.misses += count;
  }

  stats() {
    return {
      hits: this.hits,
      misses: this.misses,
      lookups: this.hits + this.misses,
      entries: this.entries.size,
      evictions: this.evictions,
    };
  }
}

function readTextIfExists(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (_) {
    return null;
  }
}

function readHostMetadata(repoRoot, deps = {}) {
  const cpuInfo =
    deps.cpuInfoText !== undefined
      ? deps.cpuInfoText
      : readTextIfExists('/proc/cpuinfo') || '';
  const lines = cpuInfo.split(/\r?\n/);
  let cpuModel = null;
  const freqs = [];
  for (const line of lines) {
    if (line.startsWith('model name')) cpuModel = line.split(':').slice(1).join(':').trim();
    if (line.startsWith('cpu MHz')) {
      const value = Number(line.split(':').slice(1).join(':').trim());
      if (Number.isFinite(value)) freqs.push(value);
    }
  }
  const governorText =
    deps.governor !== undefined
      ? deps.governor
      : readTextIfExists('/sys/devices/system/cpu/cpu0/cpufreq/scaling_governor');
  const governor = governorText === null ? null : String(governorText).trim() || null;
  const avgFreq = freqs.length ? freqs.reduce((sum, value) => sum + value, 0) / freqs.length : null;
  const maxFreq = freqs.length ? Math.max(...freqs) : null;
  let remotionVersion = deps.remotionVersion || null;
  if (remotionVersion === null && repoRoot) {
    const packageText = readTextIfExists(path.join(repoRoot, 'remotion-entry', 'package.json'));
    if (packageText) {
      try {
        const pkg = JSON.parse(packageText);
        remotionVersion = pkg.dependencies ? pkg.dependencies.remotion || null : null;
      } catch (_) {
        remotionVersion = null;
      }
    }
  }
  return {
    host: deps.host || `${process.platform}-${process.arch}`,
    cpu_model: cpuModel,
    cpu_governor: governor,
    cpu_freq_avg_mhz: avgFreq === null ? null : round(avgFreq, 1),
    cpu_freq_max_mhz: maxFreq === null ? null : round(maxFreq, 1),
    node_version: deps.nodeVersion || process.version,
    remotion_version: remotionVersion,
    chromium_version: deps.chromiumVersion || null,
  };
}

function nowMs(startHr) {
  return Number(process.hrtime.bigint() - startHr) / 1e6;
}

module.exports = {
  STAGE_KEYS,
  CONDITION_COMPATIBILITY_FIELDS,
  percentile,
  summarizeNumbers,
  buildCondition,
  conditionKey,
  assertConditionsCompatible,
  normalizeCache,
  normalizeTimingSample,
  aggregateCache,
  summarizePerformanceGroup,
  summarizePerformance,
  comparePerformanceSummaries,
  RenderSessionCache,
  readHostMetadata,
  nowMs,
};
