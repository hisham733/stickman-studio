"""Human-readable and JSON stills batch reports."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, atomic_write_text, ensure_dir
from .models import BatchStillsReport, JobResult


def _md_cell(value: Any, *, limit: int = 300) -> str:
    text = str(value).replace("|", "\\|").replace("\r", " ").replace("\n", " ")
    if len(text) > limit:
        text = text[: limit - 3] + "..."
    return text


def _relative_output(report: BatchStillsReport, result: JobResult) -> str:
    if result.output_path is None:
        return ""
    try:
        return Path(result.output_path).relative_to(report.run_dir).as_posix()
    except ValueError:
        return result.output_path


def render_stills_markdown(report: BatchStillsReport) -> str:
    lines = [
        "# Stills Batch Report",
        "",
        f"- Run: `{report.run_id}`",
        f"- Invocation: `{report.invocation_id}`",
        f"- Production: `{report.project_id}` `{report.production_sha256[:12]}`",
        f"- Composition: `{report.composition}`",
        f"- Status: **{report.status}**",
        f"- Run directory: `{report.run_dir}`",
        f"- Cache enabled: **{'yes' if report.cache_enabled else 'no'}**",
        f"- Cache disabled reason: {_md_cell(report.cache_disabled_reason or '-')}",
        f"- Cache hits: {report.cache_hits}",
        f"- Manifest: `{report.manifest_path}`",
        f"- Timing: `{report.timing_json_path}`, `{report.timing_markdown_path}`",
        "",
        "## Counts",
        "",
        "| Status | Count |",
        "|---|---:|",
    ]
    for key in sorted(report.counts):
        lines.append(f"| {_md_cell(key)} | {report.counts[key]} |")

    if report.concurrency is not None or report.thermal is not None:
        lines.extend(["", "## Concurrency & Thermal", ""])
        if report.concurrency is not None:
            concurrency = report.concurrency
            lines.extend(
                [
                    f"- Requested concurrency profile: `{concurrency.get('requested_profile')}`",
                    f"- Requested concurrency: `{concurrency.get('requested_concurrency')}`",
                    f"- Selected concurrency: `{concurrency.get('selected_concurrency')}`",
                    f"- Fallback used: **{'yes' if concurrency.get('fallback_used') else 'no'}**",
                    "- Fallback reasons: "
                    + ", ".join(concurrency.get("fallback_reasons") or [])
                    if concurrency.get("fallback_reasons")
                    else "- Fallback reasons: -",
                    "- Reasons: "
                    + ", ".join(concurrency.get("reasons") or [])
                    if concurrency.get("reasons")
                    else "- Reasons: -",
                ]
            )
        if report.thermal is not None:
            thermal = report.thermal
            lines.append(f"- Thermal status: **{thermal.get('status')}**")
            lines.append(
                f"- Thermal max / end: **{thermal.get('max_temp_c')} / "
                f"{thermal.get('end_temp_c')}** C"
            )

    if report.incremental is not None:
        inc = report.incremental
        raw_coverage = inc.get("dependency_coverage")
        coverage: dict[str, Any] = raw_coverage if isinstance(raw_coverage, dict) else {}
        lines.extend(
            [
                "",
                "## Incremental Reuse",
                "",
                f"- Identity version: `{inc.get('identity_version')}`",
                f"- Identity mode: `{inc.get('identity_mode')}`",
                f"- Dependency coverage complete: "
                f"**{coverage.get('dependency_complete')}**",
                f"- Missing dependencies: "
                f"`{', '.join(coverage.get('missing_dependencies') or []) or '-'}`",
                f"- Requested still count: **{inc.get('requested_still_count')}**",
                f"- Reused still count: **{inc.get('reused_still_count')}**",
                f"- Newly rendered still count: **{inc.get('newly_rendered_still_count')}**",
                f"- Invalidated still count: **{inc.get('invalidated_still_count')}**",
                f"- Cache lookup / verification ms: **{inc.get('cache_lookup_ms')} / "
                f"{inc.get('cache_verification_ms')}**",
                f"- Bytes read / reused / written: **{inc.get('bytes_read')} / "
                f"{inc.get('bytes_reused')} / {inc.get('bytes_written')}**",
                f"- Removed shots: "
                f"`{', '.join(inc.get('removed_shots') or []) or '-'}`",
            ]
        )
        if inc.get("per_shot_invalidation_reasons"):
            lines.extend(["", "### Per-Shot Invalidation Reasons", ""])
            for shot_id, reasons in sorted(
                inc["per_shot_invalidation_reasons"].items()
            ):
                lines.append(f"- `{_md_cell(shot_id)}`: {', '.join(reasons)}")

    if report.cache_metrics is not None:
        cache = report.cache_metrics
        lines.extend(["", "## Cache & Resource Reuse", ""])
        for key in (
            "batch_path",
            "batch_rounds",
            "still_cache_hits",
            "total_requested_frames",
            "reused_frames",
            "newly_rendered_frames",
            "failed_frames",
            "cancelled_frames",
            "bundle_cache_hit",
            "bundle_cache_reason",
            "bundle_lookup_ms",
            "bundle_verification_ms",
            "bundle_build_ms",
            "browser_launch_count",
            "browser_startup_ms",
            "composition_selection_count",
            "composition_selection_ms",
            "cleanup_ms",
            "cache_bytes_read",
            "cache_bytes_written",
            "still_cache_lookup_count",
            "still_cache_lookup_ms",
            "still_cache_verification_ms",
            "still_cache_store_ms",
            "still_cache_bytes_read",
            "still_cache_bytes_reused",
            "still_cache_bytes_written",
            "estimated_savings_ms",
        ):
            lines.append(f"- {key}: `{_md_cell(cache.get(key))}`")

    toolchain = report.toolchain
    lines.extend(
        [
            "",
            "## Toolchain",
            "",
            f"- Node: `{_md_cell(toolchain.node_version)}`",
            f"- Remotion: `{_md_cell(toolchain.remotion_version)}`",
            f"- Remotion CLI: `{_md_cell(toolchain.remotion_cli_version)}`",
            f"- package.json SHA-256: `{toolchain.package_json_sha256 or '-'}`",
            f"- package-lock path: `{_md_cell(toolchain.package_lock_path or '-')}`",
            f"- package-lock SHA-256: `{toolchain.package_lock_sha256 or '-'}`",
            f"- Renderer tree SHA-256: `{toolchain.renderer_source_tree_sha256}`",
            f"- Browser: `{toolchain.browser.status}` "
            f"`{_md_cell(toolchain.browser.version or toolchain.browser.binary_sha256 or '-')}`",
            f"- Browser source: `{_md_cell(toolchain.browser.source or '-')}`",
            f"- Platform: `{toolchain.platform_name}` / `{toolchain.machine}`",
            "",
            "## Jobs",
            "",
            "| Frame | Shot | Local | Template | Status | Attempts | "
            "Output SHA-256 | Output | Error |",
            "|---:|---|---:|---|---|---:|---|---|---|",
        ]
    )
    for result in report.jobs:
        job = result.job
        lines.append(
            "| "
            + " | ".join(
                [
                    str(job.frame),
                    _md_cell(f"{job.shot_index}:{job.shot_id}"),
                    str(job.local_frame),
                    _md_cell(job.template_id),
                    _md_cell(result.status),
                    str(len(result.attempts)),
                    f"`{result.output_sha256 or '-'}`",
                    f"`{_md_cell(_relative_output(report, result) or '-')}`",
                    _md_cell(result.error or "-"),
                ]
            )
            + " |"
        )

    lines.extend(["", "## Attempts", ""])
    any_attempt = False
    for result in report.jobs:
        if not result.attempts:
            continue
        any_attempt = True
        lines.append(
            f"### Frame {result.job.frame} — shot {result.job.shot_index}:{result.job.shot_id}"
        )
        lines.append("")
        lines.append(
            "| Attempt | Status | Elapsed (s) | Exit | Timed out | Cancelled | Details |"
        )
        lines.append("|---:|---|---:|---:|---|---|---|")
        for attempt in result.attempts:
            details = attempt.error or ""
            if attempt.actual_width is not None and attempt.actual_height is not None:
                details = (
                    f"{details + '; ' if details else ''}"
                    f"actual {attempt.actual_width}x{attempt.actual_height}"
                )
            lines.append(
                "| "
                + " | ".join(
                    [
                        str(attempt.attempt),
                        _md_cell(attempt.status),
                        f"{attempt.elapsed_seconds:.3f}",
                        str(attempt.returncode if attempt.returncode is not None else "-"),
                        "yes" if attempt.timed_out else "no",
                        "yes" if attempt.cancelled else "no",
                        _md_cell(details or "-"),
                    ]
                )
                + " |"
            )
        lines.append("")
    if not any_attempt:
        lines.append("No render attempts were made in this invocation.")
        lines.append("")

    if report.warnings:
        lines.extend(["## Warnings", ""])
        for warning in report.warnings:
            lines.append(f"- {_md_cell(warning, limit=1000)}")
        lines.append("")

    return "\n".join(lines).rstrip() + "\n"


def write_stills_report(report: BatchStillsReport) -> None:
    json_path = Path(report.report_json_path)
    markdown_path = Path(report.report_markdown_path)
    ensure_dir(json_path.parent)
    atomic_write_json(json_path, report.to_dict())
    atomic_write_text(markdown_path, render_stills_markdown(report))


def write_stills_json_summary(report: BatchStillsReport) -> str:
    return json.dumps(report.to_dict(), indent=2, ensure_ascii=False)
