"""JSON/Markdown reports for Stage 5 audio validation, masters, and remuxes."""

from __future__ import annotations

from dataclasses import replace
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, atomic_write_text, ensure_dir
from .models import (
    AudioMasterReport,
    AudioRemuxReport,
    AudioTimingBreakdown,
    AudioValidationReport,
)


def _md_cell(value: Any, *, limit: int = 300) -> str:
    text = str(value).replace("|", "\\|").replace("\r", " ").replace("\n", " ")
    if len(text) > limit:
        text = text[: limit - 3] + "..."
    return text


def _render_timing_markdown(timing: AudioTimingBreakdown) -> str:
    lines = [
        "# Audio Timing Report",
        "",
        "| Block | Measured | Seconds | Source | Note |",
        "|---|---|---:|---|---|",
    ]
    for name in (
        "validation",
        "master_generation",
        "mixing",
        "post_encode_validation",
        "remux",
        "video_integrity",
        "video_render",
    ):
        block = getattr(timing, name)
        lines.append(
            "| "
            + " | ".join(
                [
                    name,
                    "yes" if block.measured else "no",
                    (f"{block.seconds:.6f}" if block.seconds is not None else "-"),
                    _md_cell(block.source or "-"),
                    _md_cell(block.note or "-"),
                ]
            )
            + " |"
        )
    return "\n".join(lines) + "\n"


def _write_timing_files(report_dir: Path, timing: AudioTimingBreakdown) -> tuple[Path, Path]:
    ensure_dir(report_dir)
    json_path = report_dir / "timing.json"
    md_path = report_dir / "timing.md"
    atomic_write_json(json_path, timing.to_dict())
    atomic_write_text(md_path, _render_timing_markdown(timing))
    return json_path, md_path


def render_validation_markdown(report: AudioValidationReport) -> str:
    metrics = report.metrics
    lines = [
        "# Stage 5 Audio Validation Report",
        "",
        f"- Operation: `{report.operation}`",
        f"- Component: `{report.component}`",
        f"- Status: **{report.status}**",
        f"- Profile: `{report.profile.name}`",
        f"- Artifact: `{report.artifact_path}`",
        f"- Artifact SHA-256: `{report.artifact_sha256}`",
        f"- Size: {report.artifact_size_bytes} bytes",
        f"- Plan digest: `{report.plan_digest or '-'}`",
        f"- Cache hit: **{'yes' if report.cache_hit else 'no'}**",
        "",
        "## Metrics",
        "",
        "| Metric | Value |",
        "|---|---|",
        f"| Codec | {_md_cell(metrics.codec or '-')} |",
        f"| Container | {_md_cell(metrics.container or '-')} |",
        f"| Sample rate | {metrics.sample_rate if metrics.sample_rate is not None else '-'} |",
        f"| Channels | {metrics.channels if metrics.channels is not None else '-'} |",
        (
            f"| Duration | "
            f"{metrics.duration_seconds if metrics.duration_seconds is not None else '-'} s |"
        ),
        (
            f"| Integrated loudness | "
            f"{metrics.integrated_lufs if metrics.integrated_lufs is not None else '-'} LUFS |"
        ),
        (
            f"| Loudness range | "
            f"{metrics.loudness_range_lu if metrics.loudness_range_lu is not None else '-'} LU |"
        ),
        (
            f"| True peak | "
            f"{metrics.true_peak_dbtp if metrics.true_peak_dbtp is not None else '-'} dBTP |"
        ),
        f"| Sample peak | {metrics.peak_dbfs if metrics.peak_dbfs is not None else '-'} dBFS |",
        (
            f"| Clipping samples | "
            f"{metrics.clipping_sample_count if metrics.clipping_sample_count is not None else '-'}"
            " |"
        ),
        (
            f"| Silence total | "
            f"{metrics.silence_total_seconds if metrics.silence_total_seconds is not None else '-'}"
            " s |"
        ),
        f"| Analysis passes | {metrics.analysis_passes} |",
        "",
        "## Issues",
        "",
    ]
    if not report.issues:
        lines.append("No issues.")
    else:
        lines.extend(
            [
                "| Severity | Code | Field | Actual | Expected | Message |",
                "|---|---|---|---|---|---|",
            ]
        )
        for issue in report.issues:
            lines.append(
                "| "
                + " | ".join(
                    [
                        issue.severity,
                        _md_cell(issue.code),
                        _md_cell(issue.field),
                        _md_cell(issue.actual),
                        _md_cell(issue.expected),
                        _md_cell(issue.message),
                    ]
                )
                + " |"
            )
    if report.cue_results:
        lines.extend(
            [
                "",
                "## Cues",
                "",
                "| Cue | Kind | Scene | Start | Duration | Overlap | Policy | Status |",
                "|---|---|---|---:|---:|---:|---|---|",
            ]
        )
        for cue in report.cue_results:
            lines.append(
                "| "
                + " | ".join(
                    [
                        _md_cell(cue.cue_id),
                        cue.kind,
                        _md_cell(cue.scene_id or "-"),
                        f"{cue.start_seconds:.3f}",
                        f"{cue.duration_seconds:.3f}",
                        f"{cue.overlap_seconds:.3f}",
                        _md_cell(cue.overlap_policy or "-"),
                        cue.status,
                    ]
                )
                + " |"
            )
    lines.extend(
        [
            "",
            "## A/V Synchronization",
            "",
            f"- Audio duration: {report.av_sync.audio_duration_seconds}",
            f"- Video duration: {report.av_sync.video_duration_seconds}",
            f"- Duration delta: {report.av_sync.duration_delta_seconds}",
            f"- Start offset: {report.av_sync.start_offset_seconds}",
            f"- Video has audio: {report.av_sync.video_has_audio}",
            "",
            "## Timing Separation",
            "",
            _render_timing_markdown(report.timing),
        ]
    )
    return "\n".join(lines).rstrip() + "\n"


def write_validation_outputs(
    report: AudioValidationReport,
    report_dir: Path,
    invocation_id: str,
    *,
    filename_prefix: str = "audio-report",
) -> AudioValidationReport:
    ensure_dir(report_dir)
    json_path = report_dir / f"{filename_prefix}.json"
    md_path = report_dir / f"{filename_prefix}.md"
    timing_json, timing_md = _write_timing_files(report_dir, report.timing)
    updated = replace(
        report,
        invocation_id=invocation_id,
        report_json_path=str(json_path.resolve()),
        report_markdown_path=str(md_path.resolve()),
        timing_json_path=str(timing_json.resolve()),
        timing_markdown_path=str(timing_md.resolve()),
    )
    atomic_write_json(json_path, updated.to_dict())
    atomic_write_text(md_path, render_validation_markdown(updated))
    return updated


def render_master_markdown(report: AudioMasterReport) -> str:
    lines = [
        "# Stage 5 Validated Audio Master Report",
        "",
        f"- Status: **{report.status}**",
        f"- Master key: `{report.master_key}`",
        f"- Cache hit: **{'yes' if report.cache_hit else 'no'}**",
        f"- Plan digest: `{report.plan_digest or '-'}`",
        f"- WAV master: `{report.wav_path}` (`{report.wav_sha256}`)",
        f"- AAC delivery: "
        f"{f'`{report.aac_path}` (`{report.aac_sha256}`)' if report.aac_path else '-'}",
        f"- Handoff: `{report.handoff_path or '-'}`",
        "",
        "## WAV Validation",
        "",
        f"- Status: **{report.wav_validation.status}**",
        f"- Artifact: `{report.wav_validation.artifact_path}`",
        "",
        "## AAC Post-Encode Validation",
        "",
        (
            f"- Status: **{report.aac_validation.status}**\n"
            f"- Artifact: `{report.aac_validation.artifact_path}`"
            if report.aac_validation is not None
            else "No AAC delivery validation was performed."
        ),
        "",
        "## Timing Separation",
        "",
        _render_timing_markdown(report.timing),
    ]
    return "\n".join(lines).rstrip() + "\n"


def write_master_outputs(
    report: AudioMasterReport, report_dir: Path, invocation_id: str
) -> AudioMasterReport:
    ensure_dir(report_dir)
    json_path = report_dir / "audio-master-report.json"
    md_path = report_dir / "audio-master-report.md"
    _timing_json, _timing_md = _write_timing_files(report_dir, report.timing)
    updated = replace(
        report,
        invocation_id=invocation_id,
        report_json_path=str(json_path.resolve()),
        report_markdown_path=str(md_path.resolve()),
    )
    atomic_write_json(json_path, updated.to_dict())
    atomic_write_text(md_path, render_master_markdown(updated))
    return updated


def render_remux_markdown(report: AudioRemuxReport) -> str:
    lines = [
        "# Stage 5 Safe Audio Remux Report",
        "",
        f"- Status: **{report.status}**",
        f"- Input video: `{report.video_path}`",
        f"- Output video: `{report.output_path}`",
        f"- Handoff: `{report.handoff_path}`",
        f"- Video fingerprint before: `{report.video_fingerprint_before.fingerprint}` "
        f"({report.video_fingerprint_before.frame_count} frames)",
        (
            f"- Video fingerprint after: `{report.video_fingerprint_after.fingerprint}` "
            f"({report.video_fingerprint_after.frame_count} frames)"
            if report.video_fingerprint_after is not None
            else "- Video fingerprint after: not computed"
        ),
        (
            f"- Post-remux AAC validation: **{report.audio_validation.status}**"
            if report.audio_validation is not None
            else "- Post-remux AAC validation: not performed"
        ),
        "",
        "## Issues",
        "",
    ]
    if not report.issues:
        lines.append("No issues.")
    else:
        for issue in report.issues:
            lines.append(f"- **{issue.severity}** `{issue.code}` ({issue.field}): {issue.message}")
    lines.extend(
        [
            "",
            "## Timing Separation",
            "",
            _render_timing_markdown(report.timing),
        ]
    )
    return "\n".join(lines).rstrip() + "\n"


def write_remux_outputs(
    report: AudioRemuxReport, report_dir: Path, invocation_id: str
) -> AudioRemuxReport:
    ensure_dir(report_dir)
    json_path = report_dir / "audio-remux-report.json"
    md_path = report_dir / "audio-remux-report.md"
    _timing_json, _timing_md = _write_timing_files(report_dir, report.timing)
    updated = replace(
        report,
        invocation_id=invocation_id,
        report_json_path=str(json_path.resolve()),
        report_markdown_path=str(md_path.resolve()),
    )
    atomic_write_json(json_path, updated.to_dict())
    atomic_write_text(md_path, render_remux_markdown(updated))
    return updated
