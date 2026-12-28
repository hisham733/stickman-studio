'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SCHEMA_VERSION = '1.0';
const EVIDENCE_CLASS = 'validation-harness';
const EXECUTION_MODES = Object.freeze(['plan', 'dry-run', 'validate', 'compare', 'report']);
const DEFAULT_WORK_DIR =
  fs.existsSync('/tmp/opencode')
    ? '/tmp/opencode/stage7_4_3'
    : path.join(os.tmpdir(), 'stickman-stage7_4_3');
const DEFAULT_PERFORMANCE_WARM_RUNS = 3;
const DEFAULT_PERFORMANCE_COLD_RUNS = 0;

module.exports = {
  SCHEMA_VERSION,
  EVIDENCE_CLASS,
  EXECUTION_MODES,
  DEFAULT_WORK_DIR,
  DEFAULT_PERFORMANCE_WARM_RUNS,
  DEFAULT_PERFORMANCE_COLD_RUNS,
};
