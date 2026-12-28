#!/usr/bin/env node
'use strict';

const { main } = require('./validation-harness/cli.cjs');

if (require.main === module) {
  main(process.argv.slice(2))
    .then((report) => {
      if (report && report.summary && report.summary.ok === false) process.exitCode = 1;
    })
    .catch((error) => {
      const payload = {
        ok: false,
        error: {
          code: (error && error.code) || 'validation_error',
          message: String((error && error.message) || error),
          details: (error && error.details) || null,
          no_retry: Boolean(error && error.noRetry),
        },
      };
      process.stderr.write(`${JSON.stringify(payload, null, 2)}\n`);
      process.exitCode = 1;
    });
}

module.exports = { main };
