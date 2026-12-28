'use strict';

const { DEFAULT_WORK_DIR, EXECUTION_MODES, SCHEMA_VERSION } = require('./constants.cjs');
const { ValidationError } = require('./errors.cjs');
const { parseMetricsList } = require('./pixel.cjs');
const { toJsonSafe } = require('./report.cjs');
const { renderMarkdownReport } = require('./report.cjs');
const {
  executePlan,
  executeDryRun,
  executeValidate,
  executeCompare,
  executeReport,
  toList,
} = require('./runner.cjs');

const FORBIDDEN_THERMAL_FLAGS = [
  'no-thermal',
  'thermal',
  'thermal-disabled',
  'thermal-enabled',
  'thermal-preflight-max-c',
  'thermal-stop-c',
  'thermal-poll-seconds',
  'thermal-cpu-sensor',
  'thermal-gpu-sensor',
  'thermal-missing-sensor-policy',
  'thermal-sensor-failure-limit',
  'thermal-no-thermald',
  'thermal-thermald',
  'thermal-thermald-poll-seconds',
  'thermal-monitor-gpu',
];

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

function usageText() {
  return [
    'Usage:',
    '  node remotion-entry/scripts/visual-validation-harness.cjs <mode> [options]',
    '',
    `Modes: ${EXECUTION_MODES.join(', ')}`,
    '',
    'Options:',
    '  --candidate <id[,id]>          Candidate(s): studio-static-backdrop, studio-seeded-stars,',
    '                                 studio-action-streaks, subq-tree-geometry, subq-star-geometry',
    '  --target <id[,id]>             Target(s): studio, subq, mini_periscope, projector, last_signal',
    '  --frame-set <name>             representative | quick | tier1 | tier2 | default per target',
    '  --frames <n,n,...>             Explicit frame indices (0-based, 30 fps)',
    '  --ranges <a-b,c-d>             Explicit inclusive frame ranges',
    '  --metrics <list>               Optional metrics: ssim,psnr,mae',
    '  --perf-runs <n>                Warm performance runs per side (default 3)',
    '  --perf-cold-runs <n>           Cold performance runs per side (default 0)',
    '  --no-performance               Disable performance measurement planning/execution',
    '  --work-dir <path>              Isolated experimental workspace (default /tmp/opencode/stage7_4_3)',
    '  --run-id <id>                  Run subdirectory name',
    '  --candidate-workspace <path>   Wired isolated candidate workspace for validate mode',
    '  --baseline-dir <path>          Raw RGBA frame set manifest/dir for compare mode',
    '  --candidate-dir <path>         Raw RGBA frame set manifest/dir for compare mode',
    '  --baseline-repeat-dir <path>   Optional baseline repeat manifest/dir for compare mode',
    '  --input <path[,path]>          Saved JSON report(s) for report mode',
    '  --out-json <path>              Write JSON report',
    '  --out-md <path>                Write Markdown report',
    '  --format <json|human>          Stdout format (default json)',
    '  --help                         Show this help',
    '',
    'Thermal thresholds and protection are fixed to Stage 7.3.1 defaults; thermal bypass flags are rejected.',
    'Dry-run never invokes Remotion, Chromium, ffmpeg, any renderer, or thermal sensors.',
    '',
  ].join('\n');
}

function buildOptions(args) {
  for (const flag of FORBIDDEN_THERMAL_FLAGS) {
    if (args[flag] !== undefined) {
      throw new ValidationError(
        `thermal flag --${flag} is not allowed: Stage 7.4.3 preserves Stage 7.3.1 thermal defaults`,
        'thermal_policy_violation',
      );
    }
  }
  const metricsRaw = args.metrics;
  const metrics = metricsRaw === undefined ? undefined : parseMetricsList(metricsRaw);
  const frames =
    args.frames === undefined
      ? undefined
      : String(args.frames)
          .split(',')
          .map((item) => Number(item.trim()));
  return {
    candidateIds: toList(args.candidate || args.candidates),
    targetIds: toList(args.target || args.targets),
    frameSet: args['frame-set'],
    frames,
    ranges: args.ranges,
    metrics,
    performance: args['no-performance'] ? false : true,
    performanceWarmRuns: args['perf-runs'] === undefined ? undefined : Number(args['perf-runs']),
    performanceColdRuns: args['perf-cold-runs'] === undefined ? undefined : Number(args['perf-cold-runs']),
    workDir: args['work-dir'] ? String(args['work-dir']) : DEFAULT_WORK_DIR,
    runId: args['run-id'] ? String(args['run-id']) : undefined,
    candidateWorkspace: args['candidate-workspace'] ? String(args['candidate-workspace']) : undefined,
    baselineDir: args['baseline-dir'] ? String(args['baseline-dir']) : undefined,
    candidateDir: args['candidate-dir'] ? String(args['candidate-dir']) : undefined,
    baselineRepeatDir: args['baseline-repeat-dir'] ? String(args['baseline-repeat-dir']) : undefined,
    input: toList(args.input),
    outJson: args['out-json'] ? String(args['out-json']) : undefined,
    outMd: args['out-md'] ? String(args['out-md']) : undefined,
    requireExact: !args['allow-differences'],
    format: args.format ? String(args.format) : 'json',
  };
}

async function main(argv, deps = {}) {
  const { args, positional } = parseArgs(argv);
  if (args.help === true || args.h === true || positional.length === 0) {
    process.stdout.write(usageText());
    return { ok: true, help: true };
  }
  const mode = positional[0];
  if (!EXECUTION_MODES.includes(mode)) {
    throw new ValidationError(`unknown mode: ${mode}; expected one of ${EXECUTION_MODES.join(', ')}`, 'unknown_mode');
  }
  const repoRoot = args['repo-root']
    ? String(args['repo-root'])
    : require('node:path').resolve(__dirname, '..', '..', '..');
  const options = buildOptions(args);
  let report;
  if (mode === 'plan') report = executePlan(repoRoot, options);
  else if (mode === 'dry-run') report = executeDryRun(repoRoot, options, deps);
  else if (mode === 'validate') report = await executeValidate(repoRoot, options, deps);
  else if (mode === 'compare') report = executeCompare(repoRoot, options, deps);
  else report = executeReport(repoRoot, options);
  if (!args['out-json'] && !args['out-md']) {
    if (options.format === 'human') process.stdout.write(renderMarkdownReport(report));
    else process.stdout.write(`${JSON.stringify(toJsonSafe(report), null, 2)}\n`);
  } else if (options.outJson && options.format === 'human') {
    process.stdout.write(renderMarkdownReport(report));
  }
  return report;
}

module.exports = {
  FORBIDDEN_THERMAL_FLAGS,
  parseArgs,
  usageText,
  buildOptions,
  main,
};
