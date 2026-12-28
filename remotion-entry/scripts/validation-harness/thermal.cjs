'use strict';

const guard = require('../thermal-guard.cjs');
const { ValidationError, ThermalAbortError } = require('./errors.cjs');

const REAL_THERMAL_POLICY = Object.freeze({
  enabled: true,
  preflight_max_c: guard.DEFAULT_PREFLIGHT_MAX_C,
  stop_c: guard.DEFAULT_STOP_C,
  poll_seconds: guard.DEFAULT_POLL_SECONDS,
  monitor_gpu: false,
  missing_sensor_policy: 'fail',
  sensor_failure_limit: guard.DEFAULT_SENSOR_FAILURE_LIMIT,
  thermald_enabled: true,
  thermald_poll_seconds: guard.DEFAULT_THERMALD_POLL_SECONDS,
  cpu_sensor_path: null,
  gpu_sensor_path: null,
});

function realThermalSettings() {
  return guard.normalizeThermalSettings({});
}

function policyFields(settings) {
  return {
    enabled: settings.enabled,
    preflight_max_c: settings.preflight_max_c,
    stop_c: settings.stop_c,
    poll_seconds: settings.poll_seconds,
    monitor_gpu: settings.monitor_gpu,
    missing_sensor_policy: settings.missing_sensor_policy,
    sensor_failure_limit: settings.sensor_failure_limit,
    thermald_enabled: settings.thermald_enabled,
    thermald_poll_seconds: settings.thermald_poll_seconds,
    cpu_sensor_path: settings.cpu_sensor_path,
    gpu_sensor_path: settings.gpu_sensor_path,
  };
}

function assertThermalPolicy(settingsInput) {
  const settings = guard.normalizeThermalSettings(settingsInput || {});
  const actual = policyFields(settings);
  const violations = [];
  for (const key of Object.keys(REAL_THERMAL_POLICY)) {
    if (actual[key] !== REAL_THERMAL_POLICY[key]) {
      violations.push({ field: key, actual: actual[key], expected: REAL_THERMAL_POLICY[key] });
    }
  }
  if (violations.length > 0) {
    throw new ValidationError(
      'thermal policy violation: real validation runs must preserve Stage 7.3.1 defaults and cannot use disabled protection or fake sensors',
      'thermal_policy_violation',
      { violations, policy: { ...REAL_THERMAL_POLICY } },
    );
  }
  return { settings, policy: { ...REAL_THERMAL_POLICY } };
}

function createThermalGuard(options = {}) {
  const { settings, policy } = assertThermalPolicy(options.settings || {});
  let abortHandler = typeof options.onAbort === 'function' ? options.onAbort : null;
  const handleAbort = (abort) => {
    if (abortHandler) abortHandler(abort);
  };
  const monitor =
    typeof options.monitorFactory === 'function'
      ? options.monitorFactory({ settings, policy, onAbort: handleAbort })
      : new guard.ThermalMonitor(settings, { onAbort: handleAbort });
  if (!monitor || typeof monitor.start !== 'function' || typeof monitor.stop !== 'function') {
    throw new ValidationError('thermal monitor factory returned an invalid monitor', 'thermal_monitor_invalid');
  }
  return {
    monitor,
    settings,
    policy,
    setAbortHandler(handler) {
      abortHandler = handler;
    },
  };
}

function isAborted(monitor, signal) {
  return Boolean((monitor && monitor.aborted) || (signal && signal.aborted));
}

function reportFromError(error) {
  if (error && error.thermal) return error.thermal;
  if (error && error.report) return error.report;
  return null;
}

function stopMonitor(monitor, fallback) {
  if (!monitor) return fallback || null;
  try {
    const report = monitor.stop();
    return report || fallback || null;
  } catch (_) {
    return (monitor && monitor.finalReport) || fallback || null;
  }
}

async function runThermalGuarded(options = {}) {
  const {
    render,
    cleanup,
    onAbort,
    monitorFactory,
    settings,
  } = options;
  if (typeof render !== 'function') {
    throw new ValidationError('runThermalGuarded requires a render function', 'invalid_runner');
  }
  const controller = new AbortController();
  let abortedCallback = null;
  const handler = (abort) => {
    abortedCallback = abort;
    if (!controller.signal.aborted) controller.abort();
    if (typeof onAbort === 'function') {
      try {
        onAbort(abort);
      } catch (_) {
        // abort notification failure must not hide thermal abort
      }
    }
  };
  const guardInstance = createThermalGuard({ monitorFactory, settings, onAbort: handler });
  const monitor = guardInstance.monitor;
  const runCleanup = () => {
    if (typeof cleanup === 'function') {
      try {
        cleanup();
      } catch (_) {
        // cleanup is best effort
      }
    }
  };

  let startResult;
  try {
    startResult = monitor.start();
  } catch (error) {
    const report = reportFromError(error);
    runCleanup();
    throw new ThermalAbortError(
      `thermal guard failed to start: ${(error && error.message) || error}`,
      (error && error.code) || 'thermal_start_failed',
      report,
    );
  }
  if (!startResult || startResult.started === false) {
    const report = stopMonitor(monitor, (startResult && startResult.report) || null);
    runCleanup();
    const code = (report && report.code) || 'thermal_preflight_rejected';
    const message =
      (report && report.message) || 'thermal preflight rejected the validation run';
    throw new ThermalAbortError(message, code, report);
  }
  if (isAborted(monitor, controller.signal)) {
    const report = stopMonitor(monitor, (startResult && startResult.report) || null);
    runCleanup();
    throw new ThermalAbortError('thermal abort before frame rendering', 'thermal_abort', report);
  }

  try {
    const renderPromise = Promise.resolve().then(() =>
      render({
        signal: controller.signal,
        isAborted: () => isAborted(monitor, controller.signal),
        abortInfo: () => (monitor && monitor.abortInfo) || abortedCallback || null,
      }),
    );
    const abortPromise = new Promise((_, reject) => {
      const rejectAbort = () => {
        const abortError = new Error('thermal abort interrupted the run');
        abortError.code = 'thermal_abort';
        reject(abortError);
      };
      if (controller.signal.aborted) rejectAbort();
      else controller.signal.addEventListener('abort', rejectAbort, { once: true });
    });
    const result = await Promise.race([renderPromise, abortPromise]);
    if (isAborted(monitor, controller.signal)) {
      const report = stopMonitor(monitor, (startResult && startResult.report) || null);
      runCleanup();
      throw new ThermalAbortError(
        'thermal abort stopped the validation run',
        'thermal_abort',
        report,
      );
    }
    const report = stopMonitor(monitor, null);
    return { result, thermal_report: report, thermal_policy: guardInstance.policy };
  } catch (error) {
    if (error instanceof ThermalAbortError) {
      const report = error.thermal || stopMonitor(monitor, null);
      runCleanup();
      throw new ThermalAbortError(error.message, error.code || 'thermal_abort', report);
    }
    const report = stopMonitor(monitor, reportFromError(error));
    if (isAborted(monitor, controller.signal) || (monitor && monitor.aborted)) {
      runCleanup();
      const abort = (monitor && monitor.abortInfo) || abortedCallback || null;
      const message = abort && abort.message ? `thermal abort: ${abort.message}` : 'thermal abort stopped the validation run';
      throw new ThermalAbortError(message, 'thermal_abort', report);
    }
    runCleanup();
    if (error && typeof error === 'object') {
      if (!error.thermal) error.thermal = report;
      throw error;
    }
    throw error;
  }
}

module.exports = {
  REAL_THERMAL_POLICY,
  guard,
  realThermalSettings,
  assertThermalPolicy,
  createThermalGuard,
  runThermalGuarded,
};
