'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { SCHEMA_VERSION, EVIDENCE_CLASS } = require('./constants.cjs');

function toJsonSafe(value, seen = new WeakSet()) {
  if (value === null || value === undefined) return value === undefined ? null : value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    return value;
  }
  if (typeof value === 'bigint') return Number(value);
  if (typeof value !== 'object') return value;
  if (seen.has(value)) return '[circular]';
  seen.add(value);
  if (Array.isArray(value)) return value.map((item) => toJsonSafe(item, seen));
  const result = {};
  for (const key of Object.keys(value).sort()) {
    const item = value[key];
    if (item === undefined) continue;
    result[key] = toJsonSafe(item, seen);
  }
  return result;
}

function formatNumber(value, digits = 3) {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'n/a';
  return Number(value).toFixed(digits).replace(/\.?0+$/, '') || '0';
}

function buildReportDocument(result) {
  const report = {
    schema_version: SCHEMA_VERSION,
    kind: 'validation-report',
    evidence_class: EVIDENCE_CLASS,
    generated_at: new Date().toISOString(),
    ...result,
  };
  return toJsonSafe(report);
}

function renderMarkdownReport(input) {
  const report = toJsonSafe(input);
  const lines = [];
  lines.push('# Stage 7.4.3 — Automated Visual & Performance Validation Report');
  lines.push('');
  lines.push(`- Mode: **${report.mode || 'unknown'}**`);
  lines.push(`- Status: **${(report.summary && report.summary.status) || 'unknown'}**`);
  lines.push(`- Evidence class: \`${report.evidence_class || EVIDENCE_CLASS}\``);
  lines.push(`- Generated: ${report.generated_at || 'unknown'}`);
  lines.push('');

  if (report.plan) {
    lines.push('## Validation plan');
    lines.push('');
    const totals = report.plan.totals || {};
    lines.push(
      `- Candidates: ${totals.scheduled_candidates ?? 0}/${totals.candidates ?? 0}; ` +
        `targets scheduled: ${totals.scheduled_targets ?? 0}; excluded targets: ${totals.excluded_targets ?? 0}`,
    );
    lines.push(
      `- Estimated real frame renders: **${totals.total_real_frame_renders ?? 0}** ` +
        `(pixel ${totals.pixel_frame_renders ?? 0}, performance ${totals.performance_frame_renders ?? 0})`,
    );
    lines.push('');
    lines.push('| Candidate | Status | Affected compositions | Target | Frame set | Frames | Pixel frames | Performance frames | Total |');
    lines.push('|---|---|---|---|---|---:|---:|---:|---:|');
    for (const candidate of report.plan.candidates || []) {
      const affected = (candidate.affected_compositions || []).map((item) => item.composition_id).join(', ') || '—';
      if ((candidate.scheduled_targets || []).length === 0) {
        lines.push(`| ${candidate.candidate_id} | ${candidate.status} | ${affected} | — | — | 0 | 0 | 0 | 0 |`);
      }
      for (const target of candidate.scheduled_targets || []) {
        lines.push(
          `| ${candidate.candidate_id} | ${candidate.status} | ${affected} | ${target.target_id} (${target.composition_id}) | ` +
            `${target.frame_set.name} | ${target.frame_set.frame_count} | ${target.pixel_validation.frame_renders} | ` +
            `${target.performance_validation.total_frame_renders} | ${target.estimated_real_frame_renders} |`,
        );
      }
    }
    const excluded = (report.plan.candidates || []).flatMap((candidate) =>
      (candidate.excluded_targets || []).map((item) => `${candidate.candidate_id} → ${item.target_id} (${item.reason})`),
    );
    if (excluded.length > 0) {
      lines.push('');
      lines.push(`Excluded targets: ${excluded.join('; ')}`);
    }
    lines.push('');
  }

  if (report.dry_run) {
    lines.push('## Dry-run');
    lines.push('');
    lines.push(
      `- Real rendering invoked: **${Boolean(report.dry_run.real_render_invoked)}**; ` +
        `planned frame render tasks: ${report.dry_run.planned_frame_render_tasks ?? 0}`,
    );
    lines.push(`- Thermal guard: ${report.dry_run.thermal_guard || 'not started (dry-run)'}`);
    lines.push('');
  }

  const entries = report.results || [];
  if (entries.length > 0) {
    lines.push('## Pixel validation');
    lines.push('');
    lines.push('| Candidate | Target | Baseline repeatability | Candidate comparison | Identical frames | Differing pixels | Max diff | Status |');
    lines.push('|---|---|---|---|---:|---:|---:|---|');
    for (const entry of entries) {
      const repeat = entry.baseline_repeatability || {};
      const pixel = entry.pixel || {};
      const comparison = pixel.candidate_comparison || pixel;
      lines.push(
        `| ${entry.candidate_id} | ${entry.target_id} | ${repeat.status || 'not_run'} | ` +
          `${comparison.status || 'not_run'} | ${comparison.identical_frames ?? 0}/${comparison.total_frames ?? 0} | ` +
          `${comparison.differing_pixels_total ?? 0} | ${comparison.max_channel_difference ?? 0} | ${entry.status || 'unknown'} |`,
      );
    }
    lines.push('');
    for (const entry of entries) {
      if (entry.error) {
        lines.push(`- ${entry.candidate_id}/${entry.target_id}: error \`${entry.error}\` — ${entry.message || ''}`);
      }
    }
    lines.push('');
  }

  const performanceEntries = entries.filter((entry) => entry.performance);
  if (performanceEntries.length > 0) {
    lines.push('## Performance validation');
    lines.push('');
    lines.push('| Candidate | Target | Condition key | Baseline median ms | Candidate median ms | Delta % | Baseline p95 ms | Candidate p95 ms | Cache hits/misses |');
    lines.push('|---|---|---|---:|---:|---:|---:|---:|---|');
    for (const entry of performanceEntries) {
      const perf = entry.performance;
      const summary = perf.summary || {};
      const baseline = summary.baseline || {};
      const candidate = summary.candidate || {};
      const delta = summary.delta || {};
      const cache = candidate.cache || {};
      lines.push(
        `| ${entry.candidate_id} | ${entry.target_id} | ${(baseline.condition_key || 'n/a').slice(0, 32)}… | ` +
          `${formatNumber(baseline.median_latency_ms, 2)} | ${formatNumber(candidate.median_latency_ms, 2)} | ` +
          `${formatNumber(delta.median_delta_percent, 2)} | ${formatNumber(baseline.tail_latency_ms && baseline.tail_latency_ms.p95, 2)} | ` +
          `${formatNumber(candidate.tail_latency_ms && candidate.tail_latency_ms.p95, 2)} | ` +
          `${cache.hits ?? 0}/${cache.misses ?? 0} |`,
      );
    }
    lines.push('');
  }

  if (report.thermal || entries.some((entry) => entry.thermal_report)) {
    lines.push('## Thermal protection');
    lines.push('');
    const policy = report.thermal_policy || (report.plan && report.plan.thermal_policy) || {};
    lines.push(
      `- Policy: preflight ${policy.preflight_max_c ?? 'n/a'} °C, stop ${policy.stop_c ?? 'n/a'} °C, poll ${policy.poll_seconds ?? 'n/a'} s, missing-sensor policy \`${policy.missing_sensor_policy ?? 'n/a'}\``,
    );
    if (report.thermal) {
      lines.push(`- Result: ${JSON.stringify(report.thermal)}`);
    }
    for (const entry of entries) {
      if (entry.thermal_report) {
        const thermal = entry.thermal_report;
        lines.push(
          `- ${entry.candidate_id}/${entry.target_id}: status ${thermal.status || 'n/a'}, start ${thermal.start_temp_c ?? 'n/a'} °C, ` +
            `max ${thermal.max_temp_c ?? 'n/a'} °C, end ${thermal.end_temp_c ?? 'n/a'} °C, abort ${thermal.abort_reason || 'none'}`,
        );
      }
    }
    lines.push('');
  }

  if (report.isolation) {
    lines.push('## Isolation and preservation');
    lines.push('');
    lines.push(`- Workspaces: ${(report.isolation.workspaces || []).join(', ') || 'n/a'}`);
    lines.push(`- Approved deliverables unchanged: ${report.isolation.approved_deliverables_unchanged === false ? 'NO' : 'yes'}`);
    if (report.isolation.checked_deliverable_files !== undefined) {
      lines.push(`- Deliverable files checked: ${report.isolation.checked_deliverable_files}`);
    }
    lines.push('');
  }

  if (report.compare) {
    lines.push('## Offline comparison');
    lines.push('');
    lines.push(`- Baseline: ${report.compare.baseline_manifest || 'n/a'}`);
    lines.push(`- Candidate: ${report.compare.candidate_manifest || 'n/a'}`);
    lines.push(`- Status: ${report.compare.status || 'unknown'}; differing pixels: ${report.compare.differing_pixels_total ?? 0}`);
    lines.push('');
  }

  lines.push('## Limitations');
  lines.push('');
  const limitations = report.limitations || [
    'Real rendering is not executed by plan, dry-run, compare, or report modes.',
    'SSIM is a global luma SSIM over the selected frame, not a tiled per-window SSIM.',
    'Stage timings that Remotion does not expose separately are recorded as null rather than estimated.',
    'Performance summaries refuse to combine different CPU frequency, thermal, graphics backend, concurrency, or cache condition groups.',
  ];
  for (const item of limitations) lines.push(`- ${item}`);
  lines.push('');
  return `${lines.join('\n')}\n`;
}

function writeReportFiles(options) {
  const { report } = options;
  const safe = toJsonSafe(report);
  if (options.outJson) {
    const jsonPath = path.resolve(options.outJson);
    fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
    fs.writeFileSync(jsonPath, `${JSON.stringify(safe, null, 2)}\n`);
  }
  if (options.outMd) {
    const mdPath = path.resolve(options.outMd);
    fs.mkdirSync(path.dirname(mdPath), { recursive: true });
    fs.writeFileSync(mdPath, renderMarkdownReport(report));
  }
  return safe;
}

module.exports = {
  toJsonSafe,
  buildReportDocument,
  renderMarkdownReport,
  writeReportFiles,
};
