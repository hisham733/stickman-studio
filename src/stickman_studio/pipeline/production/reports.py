"""Stage 6 reports and timing file writers."""

from __future__ import annotations

from dataclasses import replace
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, atomic_write_text, ensure_dir
from .models import GateReport, ProductionReport
from .timing import build_timing_report  # noqa: F401  (re-export convenience)


def _md(value: Any) -> str:
    return str(value).replace("|", "\\|").replace("\n", " ")


def render_gate_markdown(report: GateReport) -> str:
    lines = [
        "# Stage 6 Final Render Gate Report",
        "",
        f"- Invocation: `{report.invocation_id}`",
        f"- Production: `{report.project_id}`",
        f"- Status: **{report.status}**",
        f"- Plan: `{report.plan_path or '-'}`",
        "",
        "| Gate | Status | Issues |",
        "|---|---|---|",
    ]
    for result in report.gate_results:
        details = "; ".join(f"{i.code}: {i.message}" for i in result.issues) or "-"
        lines.append(f"| {result.gate} | **{result.status}** | {_md(details)} |")
    if report.issues:
        lines.extend(["", "## Issues", ""])
        for issue in report.issues:
            lines.append(f"- **{issue.code}** (`{issue.field}`): {issue.message}")
    return "\n".join(lines) + "\n"


def write_gate_report(report: GateReport, report_dir: Path) -> GateReport:
    ensure_dir(report_dir)
    json_path = report_dir / "gate-report.json"
    md_path = report_dir / "gate-report.md"
    updated = replace(
        report,
        report_json_path=str(json_path.resolve()),
        report_markdown_path=str(md_path.resolve()),
    )
    atomic_write_json(json_path, updated.to_dict())
    atomic_write_text(md_path, render_gate_markdown(updated))
    return updated


def render_production_markdown(report: ProductionReport) -> str:
    lines = [
        "# Stage 6 Production Report",
        "",
        f"- Run: `{report.run_id}`",
        f"- Invocation: `{report.invocation_id}`",
        f"- Production: `{report.project_id}` (`{report.production_sha256[:12]}`)",
        f"- Status: **{report.status}**",
        f"- Review policy: **{report.review_policy}**",
        f"- Gate ok: **{report.gate_ok}**",
        f"- Output: `{report.output_path or '-'}`",
        f"- Output SHA-256: `{report.output_sha256 or '-'}`",
        f"- Video reused: **{report.video_reused}**",
        f"- Audio handoff: `{report.audio_handoff_path or '-'}`",
        f"- AAC artifact: `{report.audio_aac_path or '-'}`",
        f"- Workspace: `{report.workspace_dir}`",
        "",
        "## Gates",
        "",
        "| Gate | Status | Issues |",
        "|---|---|---|",
    ]
    for result in report.gate_results:
        details = "; ".join(f"{i.code}: {i.message}" for i in result.issues) or "-"
        lines.append(f"| {result.gate} | **{result.status}** | {_md(details)} |")
    lines.extend(
        [
            "",
            "## Timing",
            "",
            f"- Stage 6 elapsed: **{report.timing.stage6_seconds:.6f} s**",
            f"- Automated measured total: **{report.timing.automated_processing_seconds}**",
            (
                "- Human authoring/review: "
                f"**{report.timing.human_authoring_seconds} / "
                f"{report.timing.human_review_seconds}**"
            ),
            f"- Total production: **{report.timing.total_production_seconds}**",
            "- Video render measured: **false** (never invoked/measured by Stage 6 for reuse)",
        ]
    )
    if report.issues:
        lines.extend(["", "## Issues", ""])
        for issue in report.issues:
            lines.append(f"- **{issue.code}** (`{issue.field}`): {issue.message}")
    return "\n".join(lines) + "\n"


def write_production_report(report: ProductionReport, report_dir: Path) -> ProductionReport:
    ensure_dir(report_dir)
    json_path = report_dir / "production-report.json"
    md_path = report_dir / "production-report.md"
    timing_path = report_dir / "timing.json"
    timing_md = report_dir / "timing.md"
    updated = replace(
        report,
        report_json_path=str(json_path.resolve()),
        report_markdown_path=str(md_path.resolve()),
    )
    atomic_write_json(json_path, updated.to_dict())
    atomic_write_json(timing_path, updated.timing.to_dict())
    atomic_write_text(md_path, render_production_markdown(updated))
    atomic_write_text(
        timing_md,
        "# Stage 6 Timing\n\n"
        f"- Stage 6 seconds: {updated.timing.stage6_seconds}\n"
        f"- Automated measured total: {updated.timing.automated_processing_seconds}\n"
        f"- Human measured: {updated.timing.human_measured}\n"
        f"- Total production: {updated.timing.total_production_seconds}\n"
        f"- video_render_measured: false\n",
    )
    return updated
