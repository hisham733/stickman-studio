"""JSON and Markdown reports for Stage 4 contact sheets and review status."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, atomic_write_text, ensure_dir
from .models import ContactSheetReport, ReviewStatusReport


def _md_cell(value: Any, *, limit: int = 300) -> str:
    text = str(value).replace("|", "\\|").replace("\r", " ").replace("\n", " ")
    if len(text) > limit:
        text = text[: limit - 3] + "..."
    return text


def _relative_to(path: str, base: Path) -> str:
    try:
        return Path(os.path.relpath(path, base)).as_posix()
    except ValueError:
        return path


def render_contact_sheet_markdown(report: ContactSheetReport) -> str:
    report_dir = Path(report.report_markdown_path).parent
    lines = [
        "# Stage 4 Contact Sheet Report",
        "",
        f"- Run: `{report.run_id}`",
        f"- Invocation: `{report.invocation_id}`",
        f"- Production: `{report.project_id}` `{report.production_sha256[:12]}`",
        f"- Source file SHA-256: `{report.source_file_sha256[:12]}`",
        f"- Composition: `{report.composition}`",
        f"- Image format: `{report.image_format}`",
        f"- Status: **{report.status}**",
        f"- Sheet cache reused: **{'yes' if report.reused else 'no'}**",
        f"- Sheet digest: `{report.sheet_digest}`",
        f"- Review root: `{report.review_root}`",
        f"- Source manifest: `{report.source_manifest_path}`",
        f"- Source report: `{report.source_report_path}`",
        f"- Timing: `{report.timing_json_path}`, `{report.timing_markdown_path}`",
        f"- Pages reused / rebuilt: **{report.pages_reused} / {report.pages_rebuilt}**",
        "",
        "## Pages",
        "",
    ]
    if report.page_cache:
        pc = report.page_cache
        lines.extend(
            [
                "## Page Cache",
                "",
                f"- Namespace / identity version: `{pc.get('namespace')}` / "
                f"`{pc.get('identity_version')}`",
                f"- Pages reused / rebuilt: **{pc.get('pages_reused')} / "
                f"{pc.get('pages_rebuilt')}**",
                f"- Lookup / verification / store ms: **{pc.get('lookup_ms')} / "
                f"{pc.get('verification_ms')} / {pc.get('store_ms')}**",
                f"- Bytes read / reused / written: **{pc.get('bytes_read')} / "
                f"{pc.get('bytes_reused')} / {pc.get('bytes_written')}**",
                "",
            ]
        )
    if report.approvals:
        ap = report.approvals
        lines.extend(
            [
                "## Approvals",
                "",
                f"- Preserved approvals: **{ap.get('preserved_approvals')}**",
                f"- Preserved rejections: **{ap.get('preserved_rejections')}**",
                f"- Stale approvals: **{ap.get('stale_approvals')}**",
                f"- Needs review: **{ap.get('needs_review')}**",
                "",
            ]
        )
    if report.dependency_coverage:
        dc = report.dependency_coverage
        lines.extend(
            [
                "## Dependency Coverage",
                "",
                f"- Identity version / mode: `{dc.get('identity_version')}` / "
                f"`{dc.get('identity_mode') or dc.get('status')}`",
                f"- Complete: **{dc.get('dependency_complete')}**",
                f"- Missing: `{', '.join(dc.get('missing_dependencies') or []) or '-'}`",
                "",
            ]
        )
    if not report.pages:
        lines.append("No pages were generated.")
    for page in report.pages:
        rel = _relative_to(page.path, report_dir)
        lines.append(f"### Page {page.page_index}")
        lines.append("")
        lines.append(
            f"![Contact sheet page {page.page_index}]({rel})"
        )
        lines.append("")
        lines.append(
            f"- File: `{rel}` · {page.width}×{page.height} · "
            f"{page.tile_count} tiles · SHA-256 `{page.sha256}`"
        )
        lines.append("")

    lines.extend(
        [
            "## Counts",
            "",
            "| State | Count |",
            "|---|---:|",
        ]
    )
    for key in sorted(report.counts):
        lines.append(f"| {_md_cell(key)} | {report.counts[key]} |")
    stats = report.stats
    lines.extend(
        [
            "",
            "## Composition Stats",
            "",
            f"- Source images decoded: **{stats.source_images_decoded}**",
            f"- Source images composed: **{stats.source_images_composed}**",
            f"- Placeholder tiles: **{stats.placeholder_tiles}**",
            f"- Pages created: **{stats.pages_created}**",
            f"- Generation elapsed: **{report.elapsed_seconds:.3f} s**",
            "",
            "## Tiles",
            "",
            "| Page | Row | Col | Frame | Shot | Template | Status | Approval | Output SHA-256 |",
            "|---:|---:|---:|---:|---|---|---|---|---|",
        ]
    )
    for tile in report.tiles:
        lines.append(
            "| "
            + " | ".join(
                [
                    str(tile.page_index),
                    str(tile.row),
                    str(tile.column),
                    str(tile.frame),
                    _md_cell(f"{tile.shot_index}:{tile.shot_id}"),
                    _md_cell(tile.template_id),
                    _md_cell(tile.source_status),
                    _md_cell(tile.approval_state),
                    f"`{tile.output_sha256 or '-'}`",
                ]
            )
            + " |"
        )
    if report.warnings:
        lines.extend(["", "## Warnings", ""])
        for warning in report.warnings:
            lines.append(f"- {_md_cell(warning, limit=1000)}")
    lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def write_contact_sheet_report(report: ContactSheetReport) -> None:
    json_path = Path(report.report_json_path)
    markdown_path = Path(report.report_markdown_path)
    ensure_dir(json_path.parent)
    atomic_write_json(json_path, report.to_dict())
    atomic_write_text(markdown_path, render_contact_sheet_markdown(report))


def render_review_status_markdown(report: ReviewStatusReport) -> str:
    lines = [
        "# Stage 4 Review Status",
        "",
        f"- Run: `{report.run_id}`",
        f"- Production: `{report.project_id}` `{report.production_sha256[:12]}`",
        f"- Review root: `{report.review_root}`",
        "",
        "## Counts",
        "",
        "| State | Count |",
        "|---|---:|",
    ]
    for key in sorted(report.counts):
        lines.append(f"| {_md_cell(key)} | {report.counts[key]} |")
    if report.approval_summary:
        ap = report.approval_summary
        lines.extend(
            [
                "",
                "## Approvals",
                "",
                f"- Preserved approvals: **{ap.get('preserved_approvals')}**",
                f"- Stale approvals: **{ap.get('stale_approvals')}**",
                f"- Needs review: **{ap.get('needs_review')}**",
            ]
        )
    lines.extend(
        [
            "",
            "## Stills",
            "",
            "| Job | Frame | Shot | Source | Approval | Note | Reviewer |",
            "|---|---:|---|---|---|---|---|",
        ]
    )
    for item in report.items:
        lines.append(
            "| "
            + " | ".join(
                [
                    f"`{item.job_id}`",
                    str(item.frame),
                    _md_cell(f"{item.shot_index}:{item.shot_id}"),
                    _md_cell(item.source_status),
                    _md_cell(item.approval_state),
                    _md_cell(item.note or "-"),
                    _md_cell(item.reviewer or "-"),
                ]
            )
            + " |"
        )
    return "\n".join(lines).rstrip() + "\n"
