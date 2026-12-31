'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const guard = require(path.join(__dirname, '..', 'scripts', 'thermal-guard.cjs'));

function tempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeTemp(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${value}\n`);
  return filePath;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(predicate, timeoutMs = 5000, label = 'condition') {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await sleep(15);
  }
  throw new Error(`timed out waiting for ${label}`);
}

async function testSettingsAndParsing() {
  const defaults = guard.normalizeThermalSettings();
  assert.equal(defaults.enabled, true);
  assert.equal(defaults.preflight_max_c, guard.DEFAULT_PREFLIGHT_MAX_C);
  assert.equal(defaults.stop_c, guard.DEFAULT_STOP_C);
  assert.equal(defaults.poll_seconds, guard.DEFAULT_POLL_SECONDS);
  assert.equal(defaults.monitor_gpu, false);
  assert.equal(defaults.missing_sensor_policy, 'fail');
  assert.equal(guard.normalizeThermalSettings({ preflight_max_c: '70', stop_c: '85' }).stop_c, 85);
  assert.throws(
    () => guard.normalizeThermalSettings({ preflight_max_c: 90, stop_c: 90 }),
    (error) => error.code === 'thermal_invalid_settings'
  );
  assert.throws(
    () => guard.normalizeThermalSettings({ missing_sensor_policy: 'ignore' }),
    (error) => error.code === 'thermal_invalid_settings'
  );
  assert.throws(
    () => guard.normalizeThermalSettings({ poll_seconds: 0 }),
    (error) => error.code === 'thermal_invalid_settings'
  );
  const parsed = guard.parseArgs([
    'watch',
    '--stop-c=91',
    '--poll-seconds',
    '0.2',
    '--no-thermal',
    '--',
    'tail',
  ]);
  assert.equal(parsed.positional[0], 'watch');
  assert.equal(parsed.positional[1], 'tail');
  assert.equal(parsed.args['stop-c'], '91');

  assert.deepEqual(guard.normalizeTemperatureValue('42500'), { ok: true, value_c: 42.5, raw: '42500' });
  assert.deepEqual(guard.normalizeTemperatureValue('42.5'), { ok: true, value_c: 42.5, raw: '42.5' });
  assert.equal(guard.normalizeTemperatureValue('not-a-number').ok, false);
  assert.equal(guard.normalizeTemperatureValue('').error, 'empty_temperature_reading');
  assert.equal(guard.normalizeTemperatureValue('999').error, 'temperature_out_of_range');
  assert.equal(guard.normalizeTemperatureValue('-5').error, 'temperature_out_of_range');
  assert.equal(guard.parseThermaldCriticalCount('ok\ncritical temp reached\nother\n'), 1);
}

async function testDetection(tmpRoot) {
  const hwmonRoot = path.join(tmpRoot, 'hwmon');
  writeTemp(path.join(hwmonRoot, 'hwmon0', 'name'), 'coretemp');
  writeTemp(path.join(hwmonRoot, 'hwmon0', 'temp1_label'), 'Core 0');
  writeTemp(path.join(hwmonRoot, 'hwmon0', 'temp1_input'), '51000');
  writeTemp(path.join(hwmonRoot, 'hwmon0', 'temp2_label'), 'Package id 0');
  writeTemp(path.join(hwmonRoot, 'hwmon0', 'temp2_input'), '59500');
  writeTemp(path.join(hwmonRoot, 'hwmon1', 'name'), 'acpitz');
  writeTemp(path.join(hwmonRoot, 'hwmon1', 'temp1_label'), 'temp1');
  writeTemp(path.join(hwmonRoot, 'hwmon1', 'temp1_input'), '25000');
  const cpu = guard.detectCpuSensor({ cpu_sensor_path: null }, { hwmonRoot });
  assert.equal(cpu.available, true);
  assert.equal(cpu.source, 'hwmon');
  assert.equal(cpu.chip, 'coretemp');
  assert.equal(cpu.label, 'Package id 0');
  assert.match(cpu.path, /temp2_input$/);

  const thermalRoot = path.join(tmpRoot, 'thermal');
  writeTemp(path.join(thermalRoot, 'thermal_zone0', 'type'), 'acpitz');
  writeTemp(path.join(thermalRoot, 'thermal_zone0', 'temp'), '25000');
  writeTemp(path.join(thermalRoot, 'thermal_zone1', 'type'), 'x86_pkg_temp');
  writeTemp(path.join(thermalRoot, 'thermal_zone1', 'temp'), '64000');
  const zone = guard.detectCpuSensor(
    { cpu_sensor_path: null },
    { hwmonRoot: path.join(tmpRoot, 'empty-hwmon'), thermalRoot }
  );
  assert.equal(zone.available, true);
  assert.equal(zone.source, 'thermal_zone');
  assert.equal(zone.label, 'x86_pkg_temp');

  const override = guard.detectCpuSensor({ cpu_sensor_path: path.join(tmpRoot, 'missing') }, {});
  assert.equal(override.available, false);
  assert.equal(override.error, 'cpu_sensor_path_not_found');

  const missingGpuDisabled = guard.detectGpuSensor({ monitor_gpu: false }, {});
  assert.equal(missingGpuDisabled.available, false);
  assert.equal(missingGpuDisabled.reason, 'disabled');

  const gpuPath = writeTemp(path.join(tmpRoot, 'gpu-temp'), '52.0');
  const gpuOverride = guard.detectGpuSensor(
    { monitor_gpu: true, gpu_sensor_path: gpuPath },
    {}
  );
  assert.equal(gpuOverride.available, true);
  assert.equal(gpuOverride.source, 'override');

  const missingGpu = guard.detectGpuSensor(
    { monitor_gpu: true, gpu_sensor_path: null },
    { hwmonRoot: path.join(tmpRoot, 'empty-hwmon'), pathEnv: '' }
  );
  assert.equal(missingGpu.available, false);
  assert.equal(missingGpu.enabled, true);
  assert.equal(missingGpu.error, 'gpu_sensor_not_found');
}

async function testPreflight(tmpRoot) {
  const sensor = writeTemp(path.join(tmpRoot, 'cpu-preflight'), '42.5');
  const report = guard.preflightThermal(
    {
      preflight_max_c: 75,
      stop_c: 90,
      cpu_sensor_path: sensor,
      thermald_poll_seconds: 2,
    },
    { thermaldLogText: 'critical temp reached\ncritical temp reached\n' }
  );
  assert.equal(report.ok, true);
  assert.equal(report.status, 'ok');
  assert.equal(report.sample.cpu_c, 42.5);
  assert.equal(report.start_temp_c, 42.5);
  assert.equal(report.max_temp_c, 42.5);
  assert.equal(report.end_temp_c, 42.5);
  assert.equal(report.thermald.baseline_critical_events, 2);
  assert.equal(report.thermald.new_critical_events, 0);
  assert.equal(report.sensors.cpu.source, 'override');
  assert.ok(report.monitoring_overhead_ms >= 0);

  writeTemp(sensor, '76.0');
  const rejected = guard.preflightThermal(
    { preflight_max_c: 75, stop_c: 90, cpu_sensor_path: sensor, thermald_enabled: false },
    {}
  );
  assert.equal(rejected.ok, false);
  assert.equal(rejected.code, 'thermal_preflight_rejected');
  assert.equal(rejected.abort_reason, 'preflight_threshold');
  assert.equal(rejected.abort.temperature_c, 76);
  assert.equal(rejected.abort.threshold_c, 75);

  const missing = guard.preflightThermal(
    {
      preflight_max_c: 75,
      stop_c: 90,
      cpu_sensor_path: path.join(tmpRoot, 'missing-sensor'),
      thermald_enabled: false,
    },
    {}
  );
  assert.equal(missing.ok, false);
  assert.equal(missing.code, 'thermal_sensor_unavailable');
  assert.equal(missing.abort_reason, 'sensor_unavailable');

  const allowedMissing = guard.preflightThermal(
    {
      preflight_max_c: 75,
      stop_c: 90,
      cpu_sensor_path: path.join(tmpRoot, 'missing-sensor'),
      missing_sensor_policy: 'allow',
      thermald_enabled: false,
    },
    {}
  );
  assert.equal(allowedMissing.ok, true);
  assert.equal(allowedMissing.status, 'degraded');
  assert.match(allowedMissing.warnings.join(' '), /unavailable/);

  const invalidPath = writeTemp(path.join(tmpRoot, 'invalid-sensor'), 'garbage');
  const invalid = guard.preflightThermal(
    {
      preflight_max_c: 75,
      stop_c: 90,
      cpu_sensor_path: invalidPath,
      thermald_enabled: false,
    },
    {}
  );
  assert.equal(invalid.ok, false);
  assert.equal(invalid.code, 'thermal_sensor_invalid');
  assert.equal(invalid.abort_reason, 'sensor_invalid');

  const allowedInvalid = guard.preflightThermal(
    {
      preflight_max_c: 75,
      stop_c: 90,
      cpu_sensor_path: invalidPath,
      missing_sensor_policy: 'allow',
      thermald_enabled: false,
    },
    {}
  );
  assert.equal(allowedInvalid.ok, true);
  assert.equal(allowedInvalid.status, 'degraded');

  const gpuSensor = writeTemp(path.join(tmpRoot, 'gpu-preflight'), '95.0');
  const gpuRejected = guard.preflightThermal(
    {
      preflight_max_c: 80,
      stop_c: 95,
      monitor_gpu: true,
      cpu_sensor_path: sensor,
      gpu_sensor_path: gpuSensor,
      thermald_enabled: false,
    },
    {}
  );
  assert.equal(gpuRejected.ok, false);
  assert.equal(gpuRejected.code, 'thermal_preflight_rejected');
  assert.equal(gpuRejected.abort.source, 'gpu');

  const gpuMissing = guard.preflightThermal(
    {
      preflight_max_c: 80,
      stop_c: 95,
      monitor_gpu: true,
      cpu_sensor_path: writeTemp(path.join(tmpRoot, 'cpu-ok'), '40'),
      gpu_sensor_path: path.join(tmpRoot, 'missing-gpu'),
      thermald_enabled: false,
    },
    {}
  );
  assert.equal(gpuMissing.ok, false);
  assert.equal(gpuMissing.code, 'thermal_sensor_unavailable');
  assert.equal(gpuMissing.abort.source, 'gpu');

  const disabled = guard.preflightThermal({ enabled: false }, {});
  assert.equal(disabled.enabled, false);
  assert.equal(disabled.status, 'disabled');
  assert.equal(disabled.ok, true);
}

async function testMonitorAbortAndSensorFailure(tmpRoot) {
  const sensor = writeTemp(path.join(tmpRoot, 'cpu-monitor'), '40.0');
  const aborts = [];
  const monitor = new guard.ThermalMonitor(
    {
      preflight_max_c: 75,
      stop_c: 90,
      poll_seconds: 10,
      cpu_sensor_path: sensor,
      thermald_enabled: false,
    },
    { onAbort: (abort) => aborts.push(abort) }
  );
  const started = monitor.start();
  assert.equal(started.started, true);
  assert.equal(started.report.status, 'ok');
  writeTemp(sensor, '82.0');
  const rising = monitor.sampleOnce();
  assert.equal(rising.cpu_c, 82);
  assert.equal(monitor.aborted, false);
  writeTemp(sensor, '95.0');
  const breached = monitor.sampleOnce();
  assert.equal(breached.cpu_c, 95);
  assert.equal(monitor.aborted, true);
  assert.equal(aborts.length, 1);
  assert.equal(aborts[0].reason, 'cpu_temperature');
  assert.equal(aborts[0].temperature_c, 95);
  assert.equal(aborts[0].threshold_c, 90);
  assert.equal(monitor.sampleOnce(), null);
  const report = monitor.stop();
  assert.equal(report.status, 'aborted');
  assert.equal(report.abort_reason, 'cpu_temperature');
  assert.equal(report.start_temp_c, 40);
  assert.equal(report.max_temp_c, 95);
  assert.equal(report.end_temp_c, 95);
  assert.equal(report.samples, 3);
  assert.ok(report.monitoring_overhead_ms >= 0);
  assert.equal(aborts.length, 1);

  const failureSensor = writeTemp(path.join(tmpRoot, 'cpu-failure'), '41.0');
  const failureAborts = [];
  const failureMonitor = new guard.ThermalMonitor(
    {
      preflight_max_c: 75,
      stop_c: 90,
      poll_seconds: 10,
      cpu_sensor_path: failureSensor,
      sensor_failure_limit: 2,
      thermald_enabled: false,
    },
    { onAbort: (abort) => failureAborts.push(abort) }
  );
  assert.equal(failureMonitor.start().started, true);
  fs.unlinkSync(failureSensor);
  assert.equal(failureMonitor.sampleOnce().errors.cpu !== undefined, true);
  assert.equal(failureMonitor.aborted, false);
  assert.equal(failureMonitor.sampleOnce().errors.cpu !== undefined, true);
  assert.equal(failureMonitor.aborted, true);
  assert.equal(failureAborts.length, 1);
  assert.equal(failureAborts[0].reason, 'sensor_unavailable');
  const failureReport = failureMonitor.stop();
  assert.equal(failureReport.abort_reason, 'sensor_unavailable');
  assert.equal(failureReport.failed_samples, 2);

  const allowedSensor = writeTemp(path.join(tmpRoot, 'cpu-allowed'), '41.0');
  const allowedMonitor = new guard.ThermalMonitor(
    {
      preflight_max_c: 75,
      stop_c: 90,
      poll_seconds: 10,
      cpu_sensor_path: allowedSensor,
      missing_sensor_policy: 'allow',
      sensor_failure_limit: 1,
      thermald_enabled: false,
    },
    {}
  );
  assert.equal(allowedMonitor.start().started, true);
  fs.unlinkSync(allowedSensor);
  allowedMonitor.sampleOnce();
  allowedMonitor.sampleOnce();
  assert.equal(allowedMonitor.aborted, false);
  assert.equal(allowedMonitor.stop().status, 'ok');
}

async function testMonitorThermald(tmpRoot) {
  const sensor = writeTemp(path.join(tmpRoot, 'cpu-thermald'), '44.0');
  let criticalCount = 3;
  const aborts = [];
  const monitor = new guard.ThermalMonitor(
    {
      preflight_max_c: 75,
      stop_c: 90,
      poll_seconds: 10,
      cpu_sensor_path: sensor,
      thermald_enabled: true,
    },
    {
      deps: { thermaldProvider: () => criticalCount },
      onAbort: (abort) => aborts.push(abort),
    }
  );
  const started = monitor.start();
  assert.equal(started.started, true);
  criticalCount = 4;
  monitor.sampleOnce();
  assert.equal(monitor.aborted, true);
  assert.equal(aborts.length, 1);
  assert.equal(aborts[0].reason, 'thermald_critical');
  const report = monitor.stop();
  assert.equal(report.abort_reason, 'thermald_critical');
  assert.equal(report.thermald.baseline_critical_events, 3);
  assert.equal(report.thermald.critical_events, 4);
  assert.equal(report.thermald.new_critical_events, 1);
}

function spawnWatcher(args) {
  const child = spawn(
    process.execPath,
    [path.join(__dirname, '..', 'scripts', 'thermal-guard.cjs'), 'watch', ...args],
    { stdio: ['pipe', 'pipe', 'pipe'], text: true }
  );
  const events = [];
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => {
    stdout += chunk;
    for (const line of stdout.split('\n')) {
      if (!line.startsWith(guard.EVENT_PREFIX)) continue;
      const raw = line.slice(guard.EVENT_PREFIX.length);
      if (stdout.includes(`${line}\n`)) {
        if (events.some((item) => item.raw === raw)) continue;
        try {
          const parsed = JSON.parse(raw);
          events.push({ raw, ...parsed });
        } catch (_) {
          // wait for more data
        }
      }
    }
  });
  child.stderr.on('data', (chunk) => {
    stderr += chunk;
  });
  return {
    child,
    events,
    get stderr() {
      return stderr;
    },
  };
}

async function testCliWatch(tmpRoot) {
  const sensor = writeTemp(path.join(tmpRoot, 'cli-sensor'), '40.0');
  const reportPath = path.join(tmpRoot, 'cli-report.json');
  const watcher = spawnWatcher([
    '--preflight-max-c=75',
    '--stop-c=90',
    '--poll-seconds=0.02',
    `--cpu-sensor=${sensor}`,
    '--thermald=false',
    `--report=${reportPath}`,
  ]);
  let exitCode = null;
  watcher.child.on('exit', (code) => {
    exitCode = code;
  });
  await waitFor(() => watcher.events.some((event) => event.event === 'started'), 5000, 'started event');
  writeTemp(sensor, '94.0');
  await waitFor(() => watcher.events.some((event) => event.event === 'final'), 5000, 'final event');
  await waitFor(() => exitCode !== null, 5000, 'watcher exit');
  assert.equal(exitCode, 3);
  const abortEvent = watcher.events.find((event) => event.event === 'abort');
  assert.ok(abortEvent);
  assert.equal(abortEvent.reason, 'cpu_temperature');
  const finalEvent = watcher.events.find((event) => event.event === 'final');
  assert.equal(finalEvent.report.status, 'aborted');
  assert.equal(finalEvent.report.start_temp_c, 40);
  assert.equal(finalEvent.report.max_temp_c, 94);
  assert.equal(finalEvent.report.end_temp_c, 94);
  assert.ok(finalEvent.report.monitoring_overhead_ms >= 0);
  const stored = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  assert.equal(stored.status, 'aborted');

  const normalSensor = writeTemp(path.join(tmpRoot, 'cli-normal'), '41.0');
  const normal = spawnWatcher([
    '--preflight-max-c=75',
    '--stop-c=90',
    '--poll-seconds=0.02',
    `--cpu-sensor=${normalSensor}`,
    '--thermald=false',
  ]);
  let normalExit = null;
  normal.child.on('exit', (code) => {
    normalExit = code;
  });
  await waitFor(() => normal.events.some((event) => event.event === 'started'), 5000, 'normal started');
  normal.child.stdin.write('stop\n');
  await waitFor(() => normalExit !== null, 5000, 'normal exit');
  assert.equal(normalExit, 0);
  const normalFinal = normal.events.find((event) => event.event === 'final');
  assert.equal(normalFinal.report.status, 'ok');
  assert.equal(normalFinal.report.end_temp_c, 41);

  const missing = spawnWatcher([
    '--preflight-max-c=75',
    '--stop-c=90',
    `--cpu-sensor=${path.join(tmpRoot, 'no-such-sensor')}`,
    '--thermald=false',
  ]);
  let missingExit = null;
  missing.child.on('exit', (code) => {
    missingExit = code;
  });
  await waitFor(() => missingExit !== null, 5000, 'missing exit');
  assert.equal(missingExit, 2);
  const missingFinal = missing.events.find((event) => event.event === 'final');
  assert.equal(missingFinal.report.code, 'thermal_sensor_unavailable');
}


async function testStandaloneRenderIntegration(tmpRoot) {
  const graphics = require(path.join(__dirname, '..', 'scripts', 'graphics-backend.cjs'));

  function makeDeps(behavior) {
    const state = {
      resolveCalls: 0,
      renderCalls: 0,
      cancelCalls: 0,
      browserCloseCalls: 0,
    };
    const deps = {
      state,
      resolveGraphics: async () => {
        state.resolveCalls += 1;
        return {
          report: {
            schemaVersion: '1.0',
            requested: { profile: 'deterministic', outputPolicy: 'pixel_locked' },
            resolvedProfile: 'deterministic',
            selected: {
              backend: 'swiftshader',
              kind: 'software',
              hardwareAccelerated: false,
              hardwareEncoding: false,
              hardwareAcceleration: 'disable',
              gl: null,
              vendor: 'SwiftShader',
            },
            fallbackReason: null,
          },
          browser: {
            close: async () => {
              state.browserCloseCalls += 1;
            },
          },
          gl: null,
          env: {},
        };
      },
      loadRemotion: () => ({
        bundler: { bundle: async () => 'http://fake.bundle' },
        renderer: {
          makeCancelSignal: () => {
            const callbacks = [];
            let cancelled = false;
            return {
              cancelSignal: (callback) => {
                callbacks.push(callback);
                if (cancelled) callback();
              },
              cancel: () => {
                state.cancelCalls += 1;
                if (cancelled) return;
                cancelled = true;
                for (const callback of callbacks) callback();
              },
            };
          },
          selectComposition: async () => ({
            id: 'StudioFilm',
            durationInFrames: 30,
            fps: 30,
            width: 160,
            height: 240,
          }),
          renderMedia: async (options) => {
            state.renderCalls += 1;
            fs.writeFileSync(options.outputLocation, 'partial-or-final');
            if (behavior === 'slow') {
              return await new Promise((resolve, reject) => {
                options.cancelSignal(() => reject(new Error('renderMedia() got cancelled')));
                setTimeout(() => resolve({ slowestFrames: [] }), 30);
              });
            }
            if (behavior === 'hang') {
              return await new Promise((resolve, reject) => {
                options.cancelSignal(() => reject(new Error('renderMedia() got cancelled')));
                const timer = setTimeout(() => resolve({ slowestFrames: [] }), 5000);
                if (timer.unref) timer.unref();
              });
            }
            return { slowestFrames: [] };
          },
        },
      }),
    };
    return deps;
  }

  function baseArgs(name, extra = []) {
    const output = path.join(tmpRoot, `${name}.mp4`);
    const report = path.join(tmpRoot, `${name}-report.json`);
    const thermalReport = path.join(tmpRoot, `${name}-thermal.json`);
    return {
      output,
      report,
      thermalReport,
      args: [
        '--entry=/tmp/fake-entry.ts',
        '--composition=StudioFilm',
        `--output=${output}`,
        '--serve-url=http://fake.bundle',
        `--report=${report}`,
        `--thermal-report=${thermalReport}`,
        '--thermal-poll-seconds=0.02',
        '--thermal-thermald-poll-seconds=0.1',
        '--thermal-no-thermald',
        ...extra,
      ],
    };
  }

  const goodSensor = writeTemp(path.join(tmpRoot, 'standalone-good'), '40.0');
  const normal = baseArgs('normal', [`--thermal-cpu-sensor=${goodSensor}`]);
  const depsNormal = makeDeps('normal');
  const { args: parsedNormal } = graphics.parseArgs(normal.args);
  const report = await graphics.renderMain(parsedNormal, depsNormal);
  assert.equal(depsNormal.state.renderCalls, 1);
  assert.equal(depsNormal.state.cancelCalls, 0);
  assert.equal(report.thermal.enabled, true);
  assert.equal(report.thermal.status, 'ok');
  assert.equal(report.thermal.start_temp_c, 40);
  assert.equal(report.thermal.max_temp_c, 40);
  assert.equal(report.thermal.end_temp_c, 40);
  assert.ok(report.thermal.monitoring_overhead_ms >= 0);
  assert.equal(fs.existsSync(normal.output), true);
  const normalStored = JSON.parse(fs.readFileSync(normal.report, 'utf8'));
  assert.equal(normalStored.thermal.status, 'ok');
  const normalThermalStored = JSON.parse(fs.readFileSync(normal.thermalReport, 'utf8'));
  assert.equal(normalThermalStored.status, 'ok');

  const preflightSensor = writeTemp(path.join(tmpRoot, 'standalone-hot'), '85.0');
  const rejected = baseArgs('rejected', [`--thermal-cpu-sensor=${preflightSensor}`]);
  const depsRejected = makeDeps('normal');
  const { args: parsedRejected } = graphics.parseArgs(rejected.args);
  await assert.rejects(
    graphics.renderMain(parsedRejected, depsRejected),
    (error) => {
      assert.equal(error.code, 'thermal_preflight_rejected');
      assert.equal(error.thermal.status, 'failed');
      assert.equal(error.thermal.code, 'thermal_preflight_rejected');
      return true;
    }
  );
  assert.equal(depsRejected.state.resolveCalls, 0);
  assert.equal(depsRejected.state.renderCalls, 0);
  assert.equal(fs.existsSync(rejected.output), false);
  const rejectedReport = JSON.parse(fs.readFileSync(rejected.report, 'utf8'));
  assert.equal(rejectedReport.ok, false);
  assert.equal(rejectedReport.thermal.code, 'thermal_preflight_rejected');

  const missing = baseArgs('missing', [
    `--thermal-cpu-sensor=${path.join(tmpRoot, 'standalone-missing')}`,
  ]);
  const depsMissing = makeDeps('normal');
  const { args: parsedMissing } = graphics.parseArgs(missing.args);
  await assert.rejects(
    graphics.renderMain(parsedMissing, depsMissing),
    (error) => error.code === 'thermal_sensor_unavailable'
  );
  assert.equal(depsMissing.state.renderCalls, 0);

  const abortSensor = writeTemp(path.join(tmpRoot, 'standalone-abort'), '40.0');
  const aborted = baseArgs('aborted', [`--thermal-cpu-sensor=${abortSensor}`]);
  const depsAborted = makeDeps('hang');
  const { args: parsedAborted } = graphics.parseArgs(aborted.args);
  const abortPromise = graphics.renderMain(parsedAborted, depsAborted);
  setTimeout(() => writeTemp(abortSensor, '95.0'), 50);
  await assert.rejects(abortPromise, (error) => {
    assert.equal(error.code, 'thermal_abort');
    assert.equal(error.thermal.status, 'aborted');
    assert.equal(error.thermal.abort_reason, 'cpu_temperature');
    assert.equal(error.thermal.start_temp_c, 40);
    assert.ok(error.thermal.max_temp_c >= 95);
    assert.ok(error.thermal.monitoring_overhead_ms >= 0);
    return true;
  });
  assert.equal(depsAborted.state.renderCalls, 1);
  assert.ok(depsAborted.state.cancelCalls >= 1);
  assert.equal(fs.existsSync(aborted.output), false);
  const abortedStored = JSON.parse(fs.readFileSync(aborted.report, 'utf8'));
  assert.equal(abortedStored.ok, false);
  assert.equal(abortedStored.code, 'thermal_abort');
  assert.equal(abortedStored.thermal.abort_reason, 'cpu_temperature');

  const disabledSensor = writeTemp(path.join(tmpRoot, 'standalone-disabled'), '99.0');
  const disabled = baseArgs('disabled', [
    '--thermal=off',
    `--thermal-cpu-sensor=${disabledSensor}`,
  ]);
  const depsDisabled = makeDeps('normal');
  const { args: parsedDisabled } = graphics.parseArgs(disabled.args);
  const disabledReport = await graphics.renderMain(parsedDisabled, depsDisabled);
  assert.equal(depsDisabled.state.renderCalls, 1);
  assert.equal(disabledReport.thermal.enabled, false);
  assert.equal(disabledReport.thermal.status, 'disabled');
  assert.equal(fs.existsSync(disabled.output), true);
}

async function main() {
  const tmpRoot = tempDir('stickman-thermal-');
  try {
    await testSettingsAndParsing();
    await testDetection(tmpRoot);
    await testPreflight(tmpRoot);
    await testMonitorAbortAndSensorFailure(tmpRoot);
    await testMonitorThermald(tmpRoot);
    await testCliWatch(tmpRoot);
    await testStandaloneRenderIntegration(tmpRoot);
    process.stdout.write('thermal-guard tests passed\n');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
