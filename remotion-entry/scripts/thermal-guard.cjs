#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SCHEMA_VERSION = '1.0';
const DEFAULT_PREFLIGHT_MAX_C = 75.0;
const DEFAULT_STOP_C = 90.0;
const DEFAULT_GPU_STOP_C = 88.0;
const DEFAULT_POLL_SECONDS = 0.5;
const DEFAULT_THERMALD_POLL_SECONDS = 2.0;
const DEFAULT_SENSOR_FAILURE_LIMIT = 2;
const DEFAULT_THERMALD_TIMEOUT_MS = 3000;
const MISSING_SENSOR_POLICIES = Object.freeze(['fail', 'allow']);
const MIN_VALID_C = 0;
const MAX_VALID_C = 150;
const EVENT_PREFIX = 'THERMAL_EVENT ';

class ThermalGuardError extends Error {
  constructor(message, code, report) {
    super(message);
    this.name = 'ThermalGuardError';
    this.code = code || 'thermal_error';
    if (report !== undefined) this.thermal = report;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function hrMsSince(start) {
  return Number(process.hrtime.bigint() - start) / 1e6;
}

function round(value, digits = 3) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function parseArgs(argv) {
  const args = {};
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const item = argv[i];
    if (item === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }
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

function toFiniteNumber(value, name) {
  if (value === undefined || value === null || value === '') return undefined;
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new ThermalGuardError(`${name} must be a finite number`, 'thermal_invalid_settings');
  }
  return number;
}

function toBoolean(value, name) {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  const raw = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on', 'enabled', 'enable'].includes(raw)) return true;
  if (['0', 'false', 'no', 'off', 'disabled', 'disable'].includes(raw)) return false;
  throw new ThermalGuardError(`${name} must be a boolean`, 'thermal_invalid_settings');
}

function firstDefined(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

function normalizeThermalSettings(input = {}) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new ThermalGuardError('thermal settings must be an object', 'thermal_invalid_settings');
  }
  const enabled = firstDefined(input.enabled, input.thermal_enabled);
  const preflight = firstDefined(
    input.preflight_max_c,
    input.preflightMaxC,
    input['preflight-max-c']
  );
  const stop = firstDefined(input.stop_c, input.stopC, input['stop-c']);
  const gpuStop = firstDefined(
    input.gpu_stop_c,
    input.gpuStopC,
    input['gpu-stop-c']
  );
  const poll = firstDefined(input.poll_seconds, input.pollSeconds, input['poll-seconds']);
  const thermaldPoll = firstDefined(
    input.thermald_poll_seconds,
    input.thermaldPollSeconds,
    input['thermald-poll-seconds']
  );
  const thermaldEnabled = firstDefined(
    input.thermald_enabled,
    input.thermaldEnabled,
    input['thermald-enabled']
  );
  const monitorGpu = firstDefined(
    input.monitor_gpu,
    input.monitorGpu,
    input['monitor-gpu']
  );
  const failureLimit = firstDefined(
    input.sensor_failure_limit,
    input.sensorFailureLimit,
    input['sensor-failure-limit']
  );
  const policy = firstDefined(
    input.missing_sensor_policy,
    input.missingSensorPolicy,
    input['missing-sensor-policy']
  );
  const cpuSensor = firstDefined(
    input.cpu_sensor_path,
    input.cpuSensorPath,
    input['cpu-sensor-path'],
    input['cpu-sensor']
  );
  const gpuSensor = firstDefined(
    input.gpu_sensor_path,
    input.gpuSensorPath,
    input['gpu-sensor-path'],
    input['gpu-sensor']
  );

  const settings = {
    enabled: enabled === undefined ? true : toBoolean(enabled, 'enabled'),
    preflight_max_c:
      preflight === undefined
        ? DEFAULT_PREFLIGHT_MAX_C
        : toFiniteNumber(preflight, 'preflight_max_c'),
    stop_c: stop === undefined ? DEFAULT_STOP_C : toFiniteNumber(stop, 'stop_c'),
    gpu_stop_c:
      gpuStop === undefined ? DEFAULT_GPU_STOP_C : toFiniteNumber(gpuStop, 'gpu_stop_c'),
    poll_seconds:
      poll === undefined ? DEFAULT_POLL_SECONDS : toFiniteNumber(poll, 'poll_seconds'),
    monitor_gpu:
      monitorGpu === undefined ? false : toBoolean(monitorGpu, 'monitor_gpu'),
    cpu_sensor_path: cpuSensor ? path.resolve(String(cpuSensor)) : null,
    gpu_sensor_path: gpuSensor ? path.resolve(String(gpuSensor)) : null,
    missing_sensor_policy: policy === undefined ? 'fail' : String(policy),
    sensor_failure_limit:
      failureLimit === undefined
        ? DEFAULT_SENSOR_FAILURE_LIMIT
        : toFiniteNumber(failureLimit, 'sensor_failure_limit'),
    thermald_enabled:
      thermaldEnabled === undefined ? true : toBoolean(thermaldEnabled, 'thermald_enabled'),
    thermald_poll_seconds:
      thermaldPoll === undefined
        ? DEFAULT_THERMALD_POLL_SECONDS
        : toFiniteNumber(thermaldPoll, 'thermald_poll_seconds'),
  };

  if (settings.preflight_max_c <= MIN_VALID_C || settings.preflight_max_c > MAX_VALID_C) {
    throw new ThermalGuardError(
      'preflight_max_c must be greater than 0 and at most 150',
      'thermal_invalid_settings'
    );
  }
  if (settings.gpu_stop_c <= MIN_VALID_C || settings.gpu_stop_c > MAX_VALID_C) {
    throw new ThermalGuardError(
      'gpu_stop_c must be greater than 0 and at most 150',
      'thermal_invalid_settings'
    );
  }
  if (settings.stop_c <= MIN_VALID_C || settings.stop_c > MAX_VALID_C) {
    throw new ThermalGuardError(
      'stop_c must be greater than 0 and at most 150',
      'thermal_invalid_settings'
    );
  }
  if (settings.preflight_max_c >= settings.stop_c) {
    throw new ThermalGuardError(
      'preflight_max_c must be lower than stop_c',
      'thermal_invalid_settings'
    );
  }
  if (settings.poll_seconds < 0.01 || settings.poll_seconds > 60) {
    throw new ThermalGuardError(
      'poll_seconds must be between 0.01 and 60',
      'thermal_invalid_settings'
    );
  }
  if (settings.thermald_poll_seconds < 0.05 || settings.thermald_poll_seconds > 300) {
    throw new ThermalGuardError(
      'thermald_poll_seconds must be between 0.05 and 300',
      'thermal_invalid_settings'
    );
  }
  if (!Number.isInteger(settings.sensor_failure_limit) || settings.sensor_failure_limit < 1) {
    throw new ThermalGuardError(
      'sensor_failure_limit must be a positive integer',
      'thermal_invalid_settings'
    );
  }
  if (!MISSING_SENSOR_POLICIES.includes(settings.missing_sensor_policy)) {
    throw new ThermalGuardError(
      'missing_sensor_policy must be fail or allow',
      'thermal_invalid_settings'
    );
  }
  return settings;
}

function publicSettings(settings) {
  return { ...settings };
}

function settingsFromCliArgs(args) {
  return normalizeThermalSettings({
    enabled:
      args.disabled === true || args.enabled === false || args['no-thermal'] === true
        ? false
        : firstDefined(args.enabled, args['thermal-enabled']),
    preflight_max_c: firstDefined(args['preflight-max-c'], args.preflight_max_c),
    stop_c: firstDefined(args['stop-c'], args.stop_c),
    gpu_stop_c: firstDefined(args['gpu-stop-c'], args.gpu_stop_c),
    poll_seconds: firstDefined(args['poll-seconds'], args.poll_seconds),
    monitor_gpu: firstDefined(args['monitor-gpu'], args.monitor_gpu),
    cpu_sensor_path: firstDefined(args['cpu-sensor'], args.cpu_sensor_path),
    gpu_sensor_path: firstDefined(args['gpu-sensor'], args.gpu_sensor_path),
    missing_sensor_policy: firstDefined(
      args['missing-sensor-policy'],
      args.missing_sensor_policy
    ),
    sensor_failure_limit: firstDefined(
      args['sensor-failure-limit'],
      args.sensor_failure_limit
    ),
    thermald_enabled:
      args['no-thermald'] === true
        ? false
        : firstDefined(args.thermald, args['thermald-enabled'], args.thermald_enabled),
    thermald_poll_seconds: firstDefined(
      args['thermald-poll-seconds'],
      args.thermald_poll_seconds
    ),
  });
}

function readText(filePath, deps = {}) {
  try {
    const readFile = deps.readFile || fs.readFileSync;
    return { ok: true, text: String(readFile(filePath, 'utf8')).trim() };
  } catch (error) {
    return { ok: false, error: String((error && error.message) || error) };
  }
}

function fileExists(filePath, deps = {}) {
  try {
    const exists = deps.fileExists || fs.existsSync;
    return Boolean(exists(filePath));
  } catch (_) {
    return false;
  }
}

function listDirectory(dirPath, deps = {}) {
  try {
    const readdir = deps.readdirSync || fs.readdirSync;
    return readdir(dirPath).map(String);
  } catch (error) {
    return [];
  }
}

function readCpuSensorOverride(settings, deps = {}) {
  const sensorPath = settings.cpu_sensor_path;
  if (!sensorPath) return null;
  if (!fileExists(sensorPath, deps)) {
    return {
      available: false,
      kind: 'cpu',
      source: 'override',
      path: sensorPath,
      label: 'override',
      error: 'cpu_sensor_path_not_found',
    };
  }
  return {
    available: true,
    kind: 'cpu',
    source: 'override',
    path: sensorPath,
    label: 'override',
    error: null,
  };
}

function detectCpuSensorHwmon(deps = {}) {
  const hwmonRoot = deps.hwmonRoot || '/sys/class/hwmon';
  const candidates = [];
  for (const entry of listDirectory(hwmonRoot, deps)) {
    if (!entry.startsWith('hwmon')) continue;
    const dir = path.join(hwmonRoot, entry);
    const nameRead = readText(path.join(dir, 'name'), deps);
    const chip = nameRead.ok ? nameRead.text : '';
    const files = listDirectory(dir, deps);
    for (const file of files) {
      const match = /^temp(\d+)_label$/.exec(file);
      if (!match) continue;
      const labelRead = readText(path.join(dir, file), deps);
      const label = labelRead.ok ? labelRead.text : '';
      const inputPath = path.join(dir, `temp${match[1]}_input`);
      if (!fileExists(inputPath, deps)) continue;
      let priority = 100;
      if (chip === 'coretemp' && label === 'Package id 0') priority = 0;
      else if (chip === 'k10temp' && label === 'Tctl') priority = 0;
      else if (chip === 'zenpower' && (label === 'Tdie' || label === 'Tctl')) priority = 0;
      else if (chip === 'coretemp') priority = 20;
      else if (chip === 'k10temp' || chip === 'zenpower') priority = 25;
      if (priority < 100) {
        candidates.push({
          priority,
          available: true,
          kind: 'cpu',
          source: 'hwmon',
          path: inputPath,
          chip,
          label: label || `${chip}:temp${match[1]}`,
          error: null,
        });
      }
    }
    if (chip === 'coretemp' && candidates.every((item) => item.path.indexOf(dir) !== 0)) {
      const fallback = files
        .filter((file) => /^temp\d+_input$/.test(file))
        .sort()[0];
      if (fallback) {
        candidates.push({
          priority: 30,
          available: true,
          kind: 'cpu',
          source: 'hwmon',
          path: path.join(dir, fallback),
          chip,
          label: `coretemp:${fallback.replace('_input', '')}`,
          error: null,
        });
      }
    }
  }
  candidates.sort((a, b) => a.priority - b.priority || a.path.localeCompare(b.path));
  if (candidates.length > 0) {
    const { priority, ...sensor } = candidates[0];
    return sensor;
  }
  return null;
}

function detectCpuSensorThermalZone(deps = {}) {
  const thermalRoot = deps.thermalRoot || '/sys/class/thermal';
  const candidates = [];
  for (const entry of listDirectory(thermalRoot, deps)) {
    if (!entry.startsWith('thermal_zone')) continue;
    const dir = path.join(thermalRoot, entry);
    const typeRead = readText(path.join(dir, 'type'), deps);
    const zoneType = typeRead.ok ? typeRead.text : '';
    if (!['x86_pkg_temp', 'cpu-thermal', 'cpu_thermal'].includes(zoneType)) continue;
    const tempPath = path.join(dir, 'temp');
    if (!fileExists(tempPath, deps)) continue;
    candidates.push({
      priority: zoneType === 'x86_pkg_temp' ? 10 : 40,
      available: true,
      kind: 'cpu',
      source: 'thermal_zone',
      path: tempPath,
      chip: 'thermal_zone',
      label: zoneType,
      error: null,
    });
  }
  candidates.sort((a, b) => a.priority - b.priority || a.path.localeCompare(b.path));
  if (candidates.length === 0) return null;
  const { priority, ...sensor } = candidates[0];
  return sensor;
}

function commandExists(command, deps = {}) {
  if (deps.commandExists && typeof deps.commandExists === 'function') {
    return Boolean(deps.commandExists(command));
  }
  const searchPath = deps.pathEnv !== undefined ? deps.pathEnv : process.env.PATH || '';
  for (const dir of searchPath.split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, command);
    try {
      const access = deps.accessSync || fs.accessSync;
      access(candidate, fs.constants.X_OK);
      return true;
    } catch (_) {
      // continue
    }
  }
  return false;
}

function detectGpuSensorHwmon(deps = {}) {
  const hwmonRoot = deps.hwmonRoot || '/sys/class/hwmon';
  const chips = ['amdgpu', 'radeon', 'nouveau', 'nvidia'];
  for (const chipWanted of chips) {
    for (const entry of listDirectory(hwmonRoot, deps)) {
      if (!entry.startsWith('hwmon')) continue;
      const dir = path.join(hwmonRoot, entry);
      const nameRead = readText(path.join(dir, 'name'), deps);
      if (!nameRead.ok || nameRead.text !== chipWanted) continue;
      const files = listDirectory(dir, deps).filter((file) => /^temp\d+_input$/.test(file)).sort();
      if (files.length === 0) continue;
      return {
        available: true,
        kind: 'gpu',
        source: 'hwmon',
        path: path.join(dir, files[0]),
        chip: chipWanted,
        label: `${chipWanted}:${files[0].replace('_input', '')}`,
        error: null,
      };
    }
  }
  return null;
}

function detectGpuSensor(settings, deps = {}) {
  if (!settings.monitor_gpu) {
    return {
      available: false,
      enabled: false,
      kind: 'gpu',
      source: null,
      path: null,
      label: null,
      error: null,
      reason: 'disabled',
    };
  }
  if (settings.gpu_sensor_path) {
    if (!fileExists(settings.gpu_sensor_path, deps)) {
      return {
        available: false,
        enabled: true,
        kind: 'gpu',
        source: 'override',
        path: settings.gpu_sensor_path,
        label: 'override',
        error: 'gpu_sensor_path_not_found',
        reason: null,
      };
    }
    return {
      available: true,
      enabled: true,
      kind: 'gpu',
      source: 'override',
      path: settings.gpu_sensor_path,
      label: 'override',
      error: null,
      reason: null,
    };
  }
  const hwmon = detectGpuSensorHwmon(deps);
  if (hwmon) return { ...hwmon, enabled: true, reason: null };
  if (commandExists('nvidia-smi', deps)) {
    return {
      available: true,
      enabled: true,
      kind: 'gpu',
      source: 'nvidia-smi',
      path: null,
      label: 'nvidia-smi',
      error: null,
      reason: null,
    };
  }
  return {
    available: false,
    enabled: true,
    kind: 'gpu',
    source: null,
    path: null,
    label: null,
    error: 'gpu_sensor_not_found',
    reason: null,
  };
}

function detectCpuSensor(settings, deps = {}) {
  const override = readCpuSensorOverride(settings, deps);
  if (override) return override;
  const hwmon = detectCpuSensorHwmon(deps);
  if (hwmon) return hwmon;
  const zone = detectCpuSensorThermalZone(deps);
  if (zone) return zone;
  return {
    available: false,
    kind: 'cpu',
    source: null,
    path: null,
    chip: null,
    label: null,
    error: 'cpu_sensor_not_found',
  };
}

function detectSensors(settings, deps = {}) {
  return {
    cpu: detectCpuSensor(settings, deps),
    gpu: detectGpuSensor(settings, deps),
  };
}

function normalizeTemperatureValue(raw) {
  if (raw === null || raw === undefined) {
    return { ok: false, error: 'empty_temperature_reading' };
  }
  const text = String(raw).trim();
  if (!text) return { ok: false, error: 'empty_temperature_reading' };
  const firstLine = text.split(/\r?\n/)[0].trim();
  const token = firstLine.split(',')[0].trim();
  const number = Number(token);
  if (!Number.isFinite(number)) {
    return { ok: false, error: 'invalid_temperature_reading', raw: text.slice(0, 120) };
  }
  let celsius = number;
  if (!text.includes('.') && Math.abs(number) >= 1000 && Math.abs(number) <= 200000) {
    celsius = number / 1000;
  }
  if (!Number.isFinite(celsius) || celsius <= MIN_VALID_C || celsius > MAX_VALID_C) {
    return {
      ok: false,
      error: 'temperature_out_of_range',
      raw: text.slice(0, 120),
      value_c: Number.isFinite(celsius) ? round(celsius, 1) : null,
    };
  }
  return { ok: true, value_c: round(celsius, 1), raw: text.slice(0, 120) };
}

function readNvidiaSmi(deps = {}) {
  const spawn = deps.spawnSync || spawnSync;
  const result = spawn(
    'nvidia-smi',
    ['--query-gpu=temperature.gpu', '--format=csv,noheader,nounits'],
    {
      encoding: 'utf8',
      timeout: deps.nvidiaSmiTimeoutMs || 1500,
    }
  );
  if (result.error) {
    return { ok: false, error: `nvidia_smi_error: ${result.error.message || result.error}` };
  }
  if (result.status !== 0) {
    return {
      ok: false,
      error: `nvidia_smi_failed: ${(result.stderr || '').trim().slice(0, 200)}`,
    };
  }
  return normalizeTemperatureValue(result.stdout || '');
}

function readSensor(sensor, deps = {}) {
  if (!sensor || !sensor.available) {
    return {
      ok: false,
      error: (sensor && sensor.error) || 'sensor_unavailable',
      value_c: null,
    };
  }
  if (sensor.source === 'nvidia-smi') {
    return readNvidiaSmi(deps);
  }
  const read = readText(sensor.path, deps);
  if (!read.ok) {
    return { ok: false, error: `sensor_read_error: ${read.error}`, value_c: null };
  }
  return normalizeTemperatureValue(read.text);
}

function parseThermaldCriticalCount(text) {
  const matches = String(text || '').match(/critical temp(?:erature)? reached/gi);
  return matches ? matches.length : 0;
}

function readThermaldStatus(settings, deps = {}) {
  if (!settings.thermald_enabled) {
    return {
      enabled: false,
      supported: false,
      critical_events: 0,
      source: 'disabled',
      error: null,
    };
  }
  if (typeof deps.thermaldProvider === 'function') {
    try {
      const provided = deps.thermaldProvider();
      if (typeof provided === 'number') {
        return {
          enabled: true,
          supported: true,
          critical_events: Math.max(0, Math.trunc(provided)),
          source: 'injected',
          error: null,
        };
      }
      if (provided && typeof provided === 'object') {
        return {
          enabled: true,
          supported: provided.supported !== false,
          critical_events: Math.max(0, Math.trunc(Number(provided.critical_events || 0))),
          source: provided.source || 'injected',
          error: provided.error ? String(provided.error) : null,
        };
      }
      return {
        enabled: true,
        supported: false,
        critical_events: 0,
        source: 'injected',
        error: 'invalid_thermald_provider_result',
      };
    } catch (error) {
      return {
        enabled: true,
        supported: false,
        critical_events: 0,
        source: 'injected',
        error: String((error && error.message) || error),
      };
    }
  }
  if (typeof deps.thermaldCriticalCount === 'function') {
    try {
      const count = deps.thermaldCriticalCount();
      if (typeof count === 'object' && count !== null) {
        return {
          enabled: true,
          supported: count.supported !== false,
          critical_events: Math.max(0, Math.trunc(Number(count.critical_events || 0))),
          source: count.source || 'injected',
          error: count.error ? String(count.error) : null,
        };
      }
      return {
        enabled: true,
        supported: true,
        critical_events: Math.max(0, Math.trunc(Number(count) || 0)),
        source: 'injected',
        error: null,
      };
    } catch (error) {
      return {
        enabled: true,
        supported: false,
        critical_events: 0,
        source: 'injected',
        error: String((error && error.message) || error),
      };
    }
  }
  if (deps.thermaldLogText !== undefined) {
    return {
      enabled: true,
      supported: true,
      critical_events: parseThermaldCriticalCount(deps.thermaldLogText),
      source: 'fixture',
      error: null,
    };
  }
  const spawn = deps.spawnSync || spawnSync;
  const result = spawn('journalctl', ['-u', 'thermald', '--no-pager', '-o', 'cat'], {
    encoding: 'utf8',
    timeout: deps.thermaldTimeoutMs || DEFAULT_THERMALD_TIMEOUT_MS,
  });
  if (result.error) {
    const code = result.error.code === 'ENOENT' ? 'journalctl_not_found' : String(result.error.message || result.error);
    return {
      enabled: true,
      supported: false,
      critical_events: 0,
      source: 'journalctl',
      error: code,
    };
  }
  if (result.status !== 0) {
    return {
      enabled: true,
      supported: false,
      critical_events: 0,
      source: 'journalctl',
      error: `journalctl_exit_${result.status}: ${(result.stderr || '').trim().slice(0, 200)}`,
    };
  }
  return {
    enabled: true,
    supported: true,
    critical_events: parseThermaldCriticalCount(result.stdout || ''),
    source: 'journalctl',
    error: null,
  };
}

function disabledThermalReport(settings) {
  return {
    schema_version: SCHEMA_VERSION,
    enabled: false,
    status: 'disabled',
    ok: true,
    mode: 'disabled',
    code: null,
    message: 'thermal protection is disabled by configuration',
    thresholds: {
      preflight_max_c: settings.preflight_max_c,
      stop_c: settings.stop_c,
      gpu_stop_c: settings.gpu_stop_c,
    },
    settings: publicSettings(settings),
    sensors: null,
    sample: null,
    thermald: null,
    abort_reason: null,
    abort: null,
    warnings: [],
    samples: 0,
    failed_samples: 0,
    start_temp_c: null,
    max_temp_c: null,
    end_temp_c: null,
    monitoring_overhead_ms: 0,
    max_sample_ms: 0,
    monitoring_seconds: 0,
    started_at: null,
    ended_at: null,
  };
}

function sumThermaldError(snapshot) {
  if (!snapshot || !snapshot.error) return null;
  return `${snapshot.source || 'thermald'}: ${snapshot.error}`;
}

function preflightThermal(settingsInput, deps = {}) {
  const settings = normalizeThermalSettings(settingsInput);
  if (!settings.enabled) return disabledThermalReport(settings);
  const startedHr = process.hrtime.bigint();
  const startedAt = nowIso();
  const sensors = detectSensors(settings, deps);
  const warnings = [];
  const cpuSensor = sensors.cpu;
  const gpuSensor = sensors.gpu;

  if (!cpuSensor.available) {
    const message = `CPU thermal sensor unavailable: ${cpuSensor.error || 'not found'}`;
    if (settings.missing_sensor_policy === 'fail') {
      const report = {
        schema_version: SCHEMA_VERSION,
        enabled: true,
        status: 'failed',
        ok: false,
        mode: 'preflight',
        code: 'thermal_sensor_unavailable',
        message,
        thresholds: {
          preflight_max_c: settings.preflight_max_c,
          stop_c: settings.stop_c,
          gpu_stop_c: settings.gpu_stop_c,
        },
        settings: publicSettings(settings),
        sensors,
        sample: {
          time: startedAt,
          cpu_c: null,
          gpu_c: null,
          max_c: null,
          errors: { cpu: cpuSensor.error || 'cpu_sensor_not_found' },
        },
        thermald: null,
        abort_reason: 'sensor_unavailable',
        abort: null,
        warnings,
        samples: 0,
        failed_samples: 1,
        start_temp_c: null,
        max_temp_c: null,
        end_temp_c: null,
        monitoring_overhead_ms: 0,
        max_sample_ms: 0,
        monitoring_seconds: 0,
        started_at: startedAt,
        ended_at: nowIso(),
      };
      return report;
    }
    warnings.push(message);
  }


  const sampleStart = process.hrtime.bigint();
  const cpuReading = cpuSensor.available ? readSensor(cpuSensor, deps) : null;
  const gpuReading =
    gpuSensor.enabled && gpuSensor.available ? readSensor(gpuSensor, deps) : null;
  const sampleMs = hrMsSince(sampleStart);
  const errors = {};
  let cpuValue = null;
  let gpuValue = null;
  if (cpuSensor.available) {
    if (cpuReading.ok) cpuValue = cpuReading.value_c;
    else errors.cpu = cpuReading.error;
  }
  if (gpuSensor.enabled && gpuSensor.available) {
    if (gpuReading.ok) gpuValue = gpuReading.value_c;
    else {
      errors.gpu = gpuReading.error;
      warnings.push(`optional GPU temperature unavailable: ${gpuReading.error}`);
    }
  }

  const thermaldStatus = readThermaldStatus(settings, deps);
  if (thermaldStatus.enabled && !thermaldStatus.supported) {
    warnings.push(`thermald monitoring unavailable: ${thermaldStatus.error || 'unsupported'}`);
  }
  const overheadMs = round(hrMsSince(startedHr), 3);
  const maxValue =
    cpuValue !== null || gpuValue !== null
      ? Math.max(cpuValue === null ? -Infinity : cpuValue, gpuValue === null ? -Infinity : gpuValue)
      : null;
  const baseReport = {
    schema_version: SCHEMA_VERSION,
    enabled: true,
    status: 'ok',
    ok: true,
    mode: 'preflight',
    code: null,
    message: 'thermal preflight passed',
    thresholds: {
      preflight_max_c: settings.preflight_max_c,
      stop_c: settings.stop_c,
      gpu_stop_c: settings.gpu_stop_c,
    },
    settings: publicSettings(settings),
    sensors,
    sample: {
      time: nowIso(),
      cpu_c: cpuValue,
      gpu_c: gpuValue,
      max_c: maxValue,
      errors,
      sample_ms: round(sampleMs, 3),
    },
    thermald: {
      enabled: thermaldStatus.enabled,
      supported: thermaldStatus.supported,
      baseline_critical_events: thermaldStatus.critical_events,
      critical_events: thermaldStatus.critical_events,
      new_critical_events: 0,
      source: thermaldStatus.source,
      error: thermaldStatus.error,
    },
    abort_reason: null,
    abort: null,
    warnings,
    samples: cpuSensor.available ? 1 : 0,
    failed_samples: cpuReading && !cpuReading.ok ? 1 : 0,
    start_temp_c: cpuValue !== null ? cpuValue : gpuValue,
    max_temp_c: maxValue,
    end_temp_c: cpuValue !== null ? cpuValue : gpuValue,
    monitoring_overhead_ms: overheadMs,
    max_sample_ms: round(sampleMs, 3),
    monitoring_seconds: 0,
    started_at: startedAt,
    ended_at: nowIso(),
  };

  if (gpuSensor.enabled && !gpuSensor.available) {
    const gpuMessage = `GPU thermal sensor unavailable: ${gpuSensor.error || 'not found'}`;
    if (settings.missing_sensor_policy === 'fail') {
      return {
        ...baseReport,
        ok: false,
        status: 'failed',
        code: 'thermal_sensor_unavailable',
        message: gpuMessage,
        abort_reason: 'sensor_unavailable',
        abort: {
          reason: 'sensor_unavailable',
          source: 'gpu',
          temperature_c: null,
          threshold_c: settings.preflight_max_c,
          time: nowIso(),
          message: gpuMessage,
        },
      };
    }
    warnings.push(gpuMessage);
  }
  if (
    gpuSensor.enabled &&
    gpuSensor.available &&
    gpuValue === null &&
    settings.missing_sensor_policy === 'fail'
  ) {
    const gpuMessage = `GPU thermal sensor reading invalid: ${errors.gpu || 'unknown error'}`;
    return {
      ...baseReport,
      ok: false,
      status: 'failed',
      code: 'thermal_sensor_invalid',
      message: gpuMessage,
      abort_reason: 'sensor_invalid',
      abort: {
        reason: 'sensor_invalid',
        source: 'gpu',
        temperature_c: null,
        threshold_c: settings.preflight_max_c,
        time: nowIso(),
        message: gpuMessage,
      },
    };
  }
  if (cpuSensor.available && !cpuReading.ok) {
    if (settings.missing_sensor_policy === 'fail') {
      return {
        ...baseReport,
        ok: false,
        status: 'failed',
        code: 'thermal_sensor_invalid',
        message: `CPU thermal sensor reading invalid: ${cpuReading.error}`,
        abort_reason: 'sensor_invalid',
      };
    }
    warnings.push(`CPU thermal sensor reading invalid: ${cpuReading.error}`);
  }

  const checks = [];
  if (cpuValue !== null) checks.push({ source: 'cpu', label: 'CPU', value_c: cpuValue });
  if (gpuValue !== null) checks.push({ source: 'gpu', label: 'GPU', value_c: gpuValue });
  for (const check of checks) {
    if (check.value_c >= settings.preflight_max_c) {
      return {
        ...baseReport,
        ok: false,
        status: 'failed',
        code: 'thermal_preflight_rejected',
        message: `${check.label} temperature ${check.value_c.toFixed(1)}C is at or above preflight limit ${settings.preflight_max_c.toFixed(1)}C`,
        abort_reason: 'preflight_threshold',
        abort: {
          reason: 'preflight_threshold',
          source: check.source,
          temperature_c: check.value_c,
          threshold_c: settings.preflight_max_c,
          time: nowIso(),
          message: `${check.label} temperature ${check.value_c.toFixed(1)}C >= ${settings.preflight_max_c.toFixed(1)}C`,
        },
      };
    }
  }
  if (cpuValue === null && !cpuSensor.available && settings.missing_sensor_policy === 'fail') {
    return {
      ...baseReport,
      ok: false,
      status: 'failed',
      code: 'thermal_sensor_unavailable',
      message: `CPU thermal sensor unavailable: ${cpuSensor.error || 'not found'}`,
      abort_reason: 'sensor_unavailable',
    };
  }
  if (cpuValue === null && cpuSensor.available && settings.missing_sensor_policy === 'fail') {
    return {
      ...baseReport,
      ok: false,
      status: 'failed',
      code: 'thermal_sensor_invalid',
      message: `CPU thermal sensor reading invalid: ${errors.cpu || 'unknown error'}`,
      abort_reason: 'sensor_invalid',
    };
  }
  if (cpuValue === null && gpuValue === null) {
    baseReport.status = 'degraded';
    baseReport.message = 'thermal preflight passed in degraded mode without CPU sensor';
  }
  return baseReport;
}

function summarizeReportForStarted(report) {
  return {
    schema_version: report.schema_version,
    enabled: report.enabled,
    status: report.status,
    ok: report.ok,
    mode: report.mode,
    thresholds: report.thresholds,
    sensors: report.sensors,
    sample: report.sample,
    thermald: report.thermald,
    warnings: report.warnings,
  };
}

class ThermalMonitor {
  constructor(settingsInput, options = {}) {
    this.settings = normalizeThermalSettings(settingsInput);
    this.options = options;
    this.deps = options.deps || {};
    this.onAbort = typeof options.onAbort === 'function' ? options.onAbort : null;
    this.aborted = false;
    this.abortInfo = null;
    this.started = false;
    this.stopped = false;
    this.sampleTimer = null;
    this.thermaldTimer = null;
    this.preflightReport = null;
    this.finalReport = null;
    this.startedAt = null;
    this.startedHr = null;
    this.endedAt = null;
    this.sensors = null;
    this.samples = 0;
    this.failedSamples = 0;
    this.consecutiveFailures = 0;
    this.startTempC = null;
    this.maxTempC = null;
    this.maxCpuTempC = null;
    this.maxGpuTempC = null;
    this.lastTempC = null;
    this.lastGpuTempC = null;
    this.endTempC = null;
    this.totalOverheadMs = 0;
    this.maxSampleMs = 0;
    this.thermaldBaseline = null;
    this.thermaldLatest = null;
    this.thermaldNewCritical = 0;
    this.errors = [];
    this.warnings = [];
    this.events = [];
  }

  _recordWarning(message) {
    if (!message) return;
    if (!this.warnings.includes(message) && this.warnings.length < 30) this.warnings.push(message);
  }

  _recordError(message) {
    if (!message) return;
    if (this.errors.length >= 50) this.errors.shift();
    this.errors.push({ time: nowIso(), message: String(message) });
  }

  preflight() {
    const report = preflightThermal(this.settings, this.deps || {});
    this.preflightReport = report;
    if (report.warnings) for (const warning of report.warnings) this._recordWarning(warning);
    return report;
  }

  _evaluateThermald(initial = false) {
    if (!this.settings.thermald_enabled) return;
    const startedHr = process.hrtime.bigint();
    const status = readThermaldStatus(this.settings, this.deps || {});
    const elapsedMs = hrMsSince(startedHr);
    this.totalOverheadMs += elapsedMs;
    if (elapsedMs > this.maxSampleMs) this.maxSampleMs = elapsedMs;
    if (!status.supported) {
      if (status.error) this._recordWarning(`thermald monitoring unavailable: ${status.error}`);
      this.thermaldLatest = {
        enabled: status.enabled,
        supported: false,
        source: status.source,
        error: status.error,
        critical_events: null,
      };
      return;
    }
    if (initial || this.thermaldBaseline === null) {
      this.thermaldBaseline = status.critical_events;
    }
    this.thermaldLatest = {
      enabled: true,
      supported: true,
      source: status.source,
      error: status.error,
      critical_events: status.critical_events,
    };
    if (this.thermaldBaseline !== null) {
      this.thermaldNewCritical = Math.max(0, status.critical_events - this.thermaldBaseline);
    }
    if (!initial && !this.stopped && !this.aborted && this.thermaldNewCritical > 0) {
      this._triggerAbort({
        reason: 'thermald_critical',
        source: 'thermald',
        temperature_c: this.lastTempC,
        threshold_c: null,
        message: `thermald reported ${this.thermaldNewCritical} new critical temperature event(s)`,
      });
    }
  }

  _triggerAbort(details) {
    if (this.aborted) return;
    this.aborted = true;
    const abort = {
      time: nowIso(),
      reason: details.reason,
      source: details.source || null,
      temperature_c: details.temperature_c === undefined ? null : details.temperature_c,
      threshold_c: details.threshold_c === undefined ? null : details.threshold_c,
      message: details.message,
      elapsed_seconds: this.startedHr
        ? round(hrMsSince(this.startedHr) / 1000, 3)
        : 0,
    };
    this.abortInfo = abort;
    this.events.push({ event: 'abort', ...abort });
    this._clearTimers();
    if (this.onAbort) {
      try {
        this.onAbort(abort);
      } catch (error) {
        this._recordError(`onAbort callback failed: ${(error && error.message) || error}`);
      }
    }
  }

  _clearTimers() {
    if (this.sampleTimer) {
      clearInterval(this.sampleTimer);
      this.sampleTimer = null;
    }
    if (this.thermaldTimer) {
      clearInterval(this.thermaldTimer);
      this.thermaldTimer = null;
    }
  }

  start() {
    if (!this.settings.enabled) {
      this.finalReport = disabledThermalReport(this.settings);
      this.stopped = true;
      return { started: false, disabled: true, report: this.finalReport };
    }
    const report = this.preflight();
    if (!report.ok) {
      this.finalReport = report;
      this.stopped = true;
      return { started: false, report };
    }
    this.sensors = report.sensors;
    this.startedAt = nowIso();
    this.startedHr = process.hrtime.bigint();
    const initialCpu = report.sample ? report.sample.cpu_c : null;
    const initialGpu = report.sample ? report.sample.gpu_c : null;
    this.startTempC = initialCpu !== null ? initialCpu : initialGpu;
    this.maxTempC = report.sample ? report.sample.max_c : initialCpu;
    this.maxCpuTempC = initialCpu;
    this.maxGpuTempC = initialGpu;
    this.lastTempC = initialCpu;
    this.lastGpuTempC = initialGpu;
    this.endTempC = this.lastTempC;
    this.samples = report.samples || 0;
    this.failedSamples = report.failed_samples || 0;
    this.totalOverheadMs = report.monitoring_overhead_ms || 0;
    this.maxSampleMs = report.max_sample_ms || 0;
    if (report.thermald && report.thermald.supported) {
      this.thermaldBaseline = report.thermald.baseline_critical_events;
      this.thermaldLatest = {
        enabled: report.thermald.enabled,
        supported: true,
        source: report.thermald.source,
        error: report.thermald.error,
        critical_events: report.thermald.critical_events,
      };
    } else if (report.thermald) {
      this.thermaldLatest = {
        enabled: report.thermald.enabled,
        supported: false,
        source: report.thermald.source,
        error: report.thermald.error,
        critical_events: null,
      };
    }
    this.started = true;
    this.sampleTimer = setInterval(() => {
      if (!this.stopped && !this.aborted) this.sampleOnce();
    }, Math.max(10, Math.round(this.settings.poll_seconds * 1000)));
    if (this.settings.thermald_enabled) {
      this.thermaldTimer = setInterval(() => {
        if (!this.stopped && !this.aborted) this._evaluateThermald(false);
      }, Math.max(50, Math.round(this.settings.thermald_poll_seconds * 1000)));
    }
    return { started: true, report: summarizeReportForStarted(report), full_report: report };
  }

  sampleOnce() {
    if (this.stopped || !this.settings.enabled || this.aborted) return null;
    const sampleStartedHr = process.hrtime.bigint();
    const sampleStartedAt = nowIso();
    const cpuSensor = this.sensors ? this.sensors.cpu : detectCpuSensor(this.settings, this.deps || {});
    const gpuSensor = this.sensors ? this.sensors.gpu : detectGpuSensor(this.settings, this.deps || {});
    const cpuReading =
      cpuSensor && cpuSensor.available ? readSensor(cpuSensor, this.deps || {}) : null;
    const gpuReading =
      gpuSensor && gpuSensor.enabled && gpuSensor.available
        ? readSensor(gpuSensor, this.deps || {})
        : null;
    const sampleMs = hrMsSince(sampleStartedHr);
    this.totalOverheadMs += sampleMs;
    if (sampleMs > this.maxSampleMs) this.maxSampleMs = sampleMs;

    const sample = {
      time: sampleStartedAt,
      cpu_c: null,
      gpu_c: null,
      max_c: null,
      errors: {},
      sample_ms: round(sampleMs, 3),
    };
    let cpuOk = false;
    let gpuOk = false;
    if (cpuSensor && cpuSensor.available) {
      if (cpuReading && cpuReading.ok) {
        cpuOk = true;
        sample.cpu_c = cpuReading.value_c;
        this.samples += 1;
        this.consecutiveFailures = 0;
        if (this.startTempC === null) this.startTempC = cpuReading.value_c;
        if (this.maxCpuTempC === null || cpuReading.value_c > this.maxCpuTempC) {
          this.maxCpuTempC = cpuReading.value_c;
        }
      } else {
        const err = (cpuReading && cpuReading.error) || 'sensor_unavailable';
        sample.errors.cpu = err;
        this.failedSamples += 1;
        this.consecutiveFailures += 1;
        this._recordError(`CPU thermal sensor: ${err}`);
      }
    }
    if (gpuSensor && gpuSensor.enabled && gpuSensor.available) {
      if (gpuReading && gpuReading.ok) {
        gpuOk = true;
        this.consecutiveGpuFailures = 0;
        sample.gpu_c = gpuReading.value_c;
        if (this.maxGpuTempC === null || gpuReading.value_c > this.maxGpuTempC) {
          this.maxGpuTempC = gpuReading.value_c;
        }
      } else {
        const err = (gpuReading && gpuReading.error) || 'gpu_sensor_unavailable';
        sample.errors.gpu = err;
        this.consecutiveGpuFailures = (this.consecutiveGpuFailures || 0) + 1;
        this._recordWarning(`GPU temperature unavailable: ${err}`);
      }
    }
    if (cpuOk || gpuOk) {
      sample.max_c = Math.max(
        cpuOk ? sample.cpu_c : -Infinity,
        gpuOk ? sample.gpu_c : -Infinity
      );
    }
    if (gpuOk) this.lastGpuTempC = sample.gpu_c;
    if (sample.cpu_c !== null) this.lastTempC = sample.cpu_c;
    else if (sample.gpu_c !== null) this.lastTempC = sample.gpu_c;
    this.endTempC = this.lastTempC;
    if (sample.max_c !== null) {
      if (this.maxTempC === null || sample.max_c > this.maxTempC) this.maxTempC = sample.max_c;
    }

    if (!this.aborted) {
      const cpuSensorFailed =
        cpuSensor &&
        cpuSensor.available &&
        !cpuOk &&
        this.consecutiveFailures >= this.settings.sensor_failure_limit &&
        this.settings.missing_sensor_policy === 'fail';
      if (cpuSensorFailed) {
        this._triggerAbort({
          reason: 'sensor_unavailable',
          source: 'cpu',
          temperature_c: this.lastTempC,
          threshold_c: null,
          message: `CPU thermal sensor failed ${this.consecutiveFailures} consecutive samples: ${sample.errors.cpu}`,
        });
      } else if (
        gpuSensor &&
        gpuSensor.enabled &&
        gpuSensor.available &&
        !gpuOk &&
        (this.consecutiveGpuFailures || 0) >= this.settings.sensor_failure_limit &&
        this.settings.missing_sensor_policy === 'fail'
      ) {
        this._triggerAbort({
          reason: 'sensor_unavailable',
          source: 'gpu',
          temperature_c: null,
          threshold_c: null,
          message: `GPU thermal sensor failed ${this.consecutiveGpuFailures} consecutive samples: ${sample.errors.gpu}`,
        });
      } else if (cpuOk && sample.cpu_c >= this.settings.stop_c) {
        this._triggerAbort({
          reason: 'cpu_temperature',
          source: 'cpu',
          temperature_c: sample.cpu_c,
          threshold_c: this.settings.stop_c,
          message: `CPU temperature ${sample.cpu_c.toFixed(1)}C reached stop threshold ${this.settings.stop_c.toFixed(1)}C`,
        });
      } else if (gpuOk && sample.gpu_c >= this.settings.gpu_stop_c) {
        this._triggerAbort({
          reason: 'gpu_temperature',
          source: 'gpu',
          temperature_c: sample.gpu_c,
          threshold_c: this.settings.gpu_stop_c,
          message: `GPU temperature ${sample.gpu_c.toFixed(1)}C reached stop threshold ${this.settings.gpu_stop_c.toFixed(1)}C`,
        });
      }
    }
    if (!this.aborted && this.settings.thermald_enabled) {
      const now = Date.now();
      if (!this.lastThermaldCheck || now - this.lastThermaldCheck >= this.settings.thermald_poll_seconds * 1000) {
        this.lastThermaldCheck = now;
        this._evaluateThermald(false);
      }
    }
    return sample;
  }

  stop() {
    if (this.finalReport) return this.finalReport;
    this._clearTimers();
    this.stopped = true;
    if (!this.settings.enabled) {
      this.finalReport = disabledThermalReport(this.settings);
      return this.finalReport;
    }
    if (!this.started) {
      this.finalReport = this.preflightReport || this.preflight();
      return this.finalReport;
    }
    if (this.sensors) {
      const endStart = process.hrtime.bigint();
      const cpuEnd = this.sensors.cpu && this.sensors.cpu.available
        ? readSensor(this.sensors.cpu, this.deps || {})
        : null;
      const gpuEnd =
        this.sensors.gpu && this.sensors.gpu.enabled && this.sensors.gpu.available
          ? readSensor(this.sensors.gpu, this.deps || {})
          : null;
      this.totalOverheadMs += hrMsSince(endStart);
      if (cpuEnd && cpuEnd.ok) {
        this.endTempC = cpuEnd.value_c;
        this.lastTempC = cpuEnd.value_c;
        if (this.maxCpuTempC === null || cpuEnd.value_c > this.maxCpuTempC) {
          this.maxCpuTempC = cpuEnd.value_c;
        }
        if (this.maxTempC === null || cpuEnd.value_c > this.maxTempC) {
          this.maxTempC = cpuEnd.value_c;
        }
      } else if (gpuEnd && gpuEnd.ok) {
        this.endTempC = gpuEnd.value_c;
        this.lastTempC = gpuEnd.value_c;
        if (this.maxGpuTempC === null || gpuEnd.value_c > this.maxGpuTempC) {
          this.maxGpuTempC = gpuEnd.value_c;
        }
        if (this.maxTempC === null || gpuEnd.value_c > this.maxTempC) {
          this.maxTempC = gpuEnd.value_c;
        }
      }
    }
    if (this.settings.thermald_enabled) this._evaluateThermald(false);
    this.endedAt = nowIso();
    const elapsedSeconds = this.startedHr ? hrMsSince(this.startedHr) / 1000 : 0;
    const abort = this.abortInfo;
    const status = abort ? 'aborted' : 'ok';
    const thermaldReport = {
      enabled: this.settings.thermald_enabled,
      supported: this.thermaldLatest ? this.thermaldLatest.supported : false,
      baseline_critical_events: this.thermaldBaseline,
      critical_events:
        this.thermaldLatest && this.thermaldLatest.supported
          ? this.thermaldLatest.critical_events
          : null,
      new_critical_events: this.thermaldNewCritical,
      source: this.thermaldLatest ? this.thermaldLatest.source : null,
      error: this.thermaldLatest ? this.thermaldLatest.error : null,
    };
    this.finalReport = {
      schema_version: SCHEMA_VERSION,
      enabled: true,
      status,
      ok: !abort,
      mode: 'watch',
      code: abort ? 'thermal_abort' : null,
      message: abort
        ? `thermal abort: ${abort.message}`
        : 'thermal monitoring completed without abort',
      thresholds: {
        preflight_max_c: this.settings.preflight_max_c,
        stop_c: this.settings.stop_c,
      },
      settings: publicSettings(this.settings),
      sensors: this.sensors,
      sample: {
        time: this.endedAt,
        cpu_c: this.lastTempC,
        gpu_c: this.lastGpuTempC,
        max_c: this.maxTempC,
        errors: {},
        sample_ms: 0,
      },
      thermald: thermaldReport,
      abort_reason: abort ? abort.reason : null,
      abort,
      warnings: this.warnings,
      errors: this.errors,
      events: this.events,
      samples: this.samples,
      failed_samples: this.failedSamples,
      start_temp_c: this.startTempC,
      max_temp_c: this.maxTempC,
      max_cpu_temp_c: this.maxCpuTempC,
      max_gpu_temp_c: this.maxGpuTempC,
      end_temp_c: this.endTempC,
      monitoring_overhead_ms: round(this.totalOverheadMs, 3),
      max_sample_ms: round(this.maxSampleMs, 3),
      monitoring_seconds: round(elapsedSeconds, 3),
      started_at: this.startedAt,
      ended_at: this.endedAt,
    };
    return this.finalReport;
  }
}

function runPreflightCli(args) {
  const settings = settingsFromCliArgs(args);
  const report = preflightThermal(settings);
  if (args.report) {
    fs.mkdirSync(path.dirname(path.resolve(args.report)), { recursive: true });
    fs.writeFileSync(path.resolve(args.report), JSON.stringify(report, null, 2) + '\n');
  }
  fs.writeSync(1, JSON.stringify(report) + '\n');
  return report.ok ? 0 : 2;
}

function writeWatchReport(reportPath, report) {
  if (!reportPath) return;
  try {
    fs.mkdirSync(path.dirname(path.resolve(reportPath)), { recursive: true });
    fs.writeFileSync(path.resolve(reportPath), JSON.stringify(report, null, 2) + '\n');
  } catch (error) {
    fs.writeSync(2, `${JSON.stringify({ ok: false, code: 'thermal_report_write_failed', error: String((error && error.message) || error) })}\n`);
  }
}

function emitThermalEvent(payload) {
  fs.writeSync(1, `${EVENT_PREFIX}${JSON.stringify(payload)}\n`);
}

function runWatchCli(args) {
  const settings = settingsFromCliArgs(args);
  let finished = false;
  let stopping = false;
  const finish = (exitCode) => {
    if (finished) return;
    finished = true;
    const report = monitor.stop();
    writeWatchReport(args.report, report);
    emitThermalEvent({ event: 'final', report });
    process.exit(exitCode);
  };
  const monitor = new ThermalMonitor(settings, {
    onAbort: (abort) => {
      emitThermalEvent({ event: 'abort', ...abort });
      finish(3);
    },
  });
  const started = monitor.start();
  if (!started.started) {
    const report = started.report;
    writeWatchReport(args.report, report);
    emitThermalEvent({ event: 'final', report });
    process.exit(report.enabled === false ? 0 : 2);
  }
  emitThermalEvent({ event: 'started', report: started.report });
  const stopRequested = () => {
    if (stopping || finished) return;
    stopping = true;
    finish(0);
  };
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    if (String(chunk).split(/\s+/).includes('stop')) stopRequested();
  });
  process.stdin.on('end', stopRequested);
  process.stdin.on('error', stopRequested);
  process.on('SIGTERM', stopRequested);
  process.on('SIGINT', stopRequested);
  process.stdin.resume();
}

function main(argv) {
  const [command, ...rest] = argv;
  const { args } = parseArgs(rest);
  try {
    if (command === 'preflight') {
      process.exitCode = runPreflightCli(args);
      return;
    }
    if (command === 'watch') {
      runWatchCli(args);
      return;
    }
    if (command === 'sample' || command === 'detect') {
      const settings = settingsFromCliArgs(args);
      const report = preflightThermal(settings);
      fs.writeSync(1, JSON.stringify(report) + '\n');
      process.exitCode = report.ok ? 0 : 2;
      return;
    }
    throw new ThermalGuardError(
      'usage: thermal-guard.cjs <preflight|watch|sample|detect> [--preflight-max-c C] [--stop-c C] [--poll-seconds S] [--cpu-sensor PATH] [--gpu-sensor PATH] [--monitor-gpu=true|false] [--missing-sensor-policy fail|allow] [--enabled=true|false] [--report PATH]',
      'thermal_invalid_command'
    );
  } catch (error) {
    const payload = {
      ok: false,
      code: (error && error.code) || 'thermal_error',
      error: String((error && error.message) || error),
    };
    if (error && error.thermal) payload.thermal = error.thermal;
    fs.writeSync(2, JSON.stringify(payload) + '\n');
    process.exitCode = 1;
  }
}

module.exports = {
  SCHEMA_VERSION,
  EVENT_PREFIX,
  DEFAULT_PREFLIGHT_MAX_C,
  DEFAULT_STOP_C,
  DEFAULT_POLL_SECONDS,
  DEFAULT_THERMALD_POLL_SECONDS,
  DEFAULT_SENSOR_FAILURE_LIMIT,
  MISSING_SENSOR_POLICIES,
  ThermalGuardError,
  ThermalMonitor,
  parseArgs,
  parseThermaldCriticalCount,
  normalizeThermalSettings,
  settingsFromCliArgs,
  detectCpuSensor,
  detectGpuSensor,
  detectSensors,
  normalizeTemperatureValue,
  readSensor,
  readThermaldStatus,
  preflightThermal,
  disabledThermalReport,
  runPreflightCli,
  runWatchCli,
};

if (require.main === module) {
  main(process.argv.slice(2));
}
