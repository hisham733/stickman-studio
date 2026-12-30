"""Command-line entry point for the unified production workflow."""

from __future__ import annotations

from ...utils.process_cleanup import install_signal_cleanup

import argparse
import sys
from collections.abc import Sequence
from pathlib import Path

from .commands import (
    command_audio,
    command_finalize,
    command_next,
    command_preflight,
    command_report,
    command_resume,
    command_review,
    command_status,
    command_stills,
    dumps_json,
    render_human_generic,
    render_human_status,
)
from .errors import WorkflowError


def _add_production(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "production", nargs="?", type=Path, help="Production directory or spec path"
    )
    parser.add_argument("--production-dir", dest="production_dir", type=Path, default=None)
    parser.add_argument("--production", dest="production_option", type=Path, default=None)
    parser.add_argument("--json", action="store_true")


def _add_path_overrides(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--stage3-run", type=Path, default=None)
    parser.add_argument("--review-root", type=Path, default=None)
    parser.add_argument("--handoff", type=Path, default=None)
    parser.add_argument("--run-dir", type=Path, default=None)
    parser.add_argument("--output", type=Path, default=None)
    parser.add_argument("--plan", type=Path, default=None, help="Audio plan JSON path")
    parser.add_argument("--status-file", type=Path, default=None)
    parser.add_argument("--workspace-root", type=Path, default=None)


def _add_execution(parser: argparse.ArgumentParser) -> None:
    group = parser.add_mutually_exclusive_group()
    group.add_argument(
        "--execute",
        action="store_true",
        help="Explicitly execute the expensive stage operation",
    )
    group.add_argument(
        "--dry-run",
        action="store_true",
        help="Plan only; never execute expensive operations (default)",
    )
    parser.add_argument(
        "--new-run",
        action="store_true",
        help="Start a new immutable run instead of resuming a stale run",
    )
    parser.add_argument(
        "--authorize-thermal-retry",
        action="store_true",
        help="Explicit human authorization to render again after a thermal-aborted run "
        "(wait for cooldown and use a new run)",
    )


def _add_review_common(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--protected-root", action="append", dest="protected_roots", default=[])


def _add_stills_options(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--composition", default="StudioPreview")
    parser.add_argument("--image-format", default="png")
    parser.add_argument("--frame", action="append", dest="frames", type=int, default=None)
    parser.add_argument("--shot-id", action="append", dest="shot_ids", default=None)
    parser.add_argument("--position", action="append", dest="positions", type=float, default=None)
    parser.add_argument("--cache-dir", type=Path, default=None)
    parser.add_argument("--runs-root", type=Path, default=None)
    parser.add_argument("--max-workers", type=int, default=None)
    parser.add_argument("--concurrency-profile", default="manual")
    parser.add_argument("--concurrency-history", type=Path, default=None)
    parser.add_argument("--thermal-protection", action="store_true")
    batch_group = parser.add_mutually_exclusive_group()
    batch_group.add_argument("--batch-stills", action="store_true")
    batch_group.add_argument(
        "--no-batch-stills",
        action="store_true",
        help="Disable automatic batch preference and use the per-job still path",
    )
    parser.add_argument("--batch-helper-script", type=Path, default=None)
    parser.add_argument("--bundle-cache-dir", type=Path, default=None)
    parser.add_argument("--no-bundle-cache", dest="disable_bundle_cache", action="store_true")
    parser.add_argument("--capability-cache-dir", type=Path, default=None)
    parser.add_argument("--no-capability-cache", action="store_true")
    parser.add_argument("--timeout-seconds", type=float, default=120.0)
    parser.add_argument("--max-retries", type=int, default=0)
    parser.add_argument("--retry-backoff-seconds", type=float, default=0.25)
    parser.add_argument("--termination-grace-seconds", type=float, default=1.0)
    parser.add_argument("--node-binary", default="node")
    parser.add_argument("--remotion-cli", type=Path, default=None)
    parser.add_argument("--remotion-entry", type=Path, default=None)
    parser.add_argument("--remotion-entry-root", type=Path, default=None)
    parser.add_argument("--browser-executable", type=Path, default=None)
    parser.add_argument("--protected-root", action="append", dest="protected_roots", default=[])
    parser.add_argument(
        "--external-composition-source",
        action="append",
        dest="external_composition_sources",
        type=Path,
        default=[],
    )
    parser.add_argument("--public-dir", action="append", dest="public_dirs", type=Path, default=[])
    parser.add_argument("--font-path", action="append", dest="font_paths", type=Path, default=[])
    parser.add_argument(
        "--system-font-dir", action="append", dest="system_font_dirs", type=Path, default=None
    )
    parser.add_argument("--graphics-profile", default="deterministic")
    parser.add_argument("--graphics-output-policy", default="pixel_locked")


def _add_review_options(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "--action",
        choices=("sheet", "approve", "reject", "clear", "status", "plan"),
        default="status",
    )
    parser.add_argument("--frame", action="append", dest="frames", type=int, default=None)
    parser.add_argument("--job-id", action="append", dest="job_ids", default=[])
    parser.add_argument("--note", default=None)
    parser.add_argument("--reviewer", default=None)
    parser.add_argument("--human-review-seconds", type=float, default=None)


def _add_audio_options(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "--action",
        choices=("auto", "validate", "master", "remux", "status"),
        default="auto",
    )
    parser.add_argument("--audio", dest="audio_file", type=Path, default=None)
    parser.add_argument("--input", type=Path, default=None)
    parser.add_argument("--video", type=Path, default=None)
    parser.add_argument("--profile", default="streaming")
    parser.add_argument("--cache-dir", type=Path, default=None)
    parser.add_argument("--report-dir", type=Path, default=None)
    parser.add_argument("--ffmpeg-binary", default="ffmpeg")
    parser.add_argument("--ffprobe-binary", default="ffprobe")
    parser.add_argument("--timeout-seconds", type=float, default=180.0)
    parser.add_argument("--no-cache", action="store_true")
    parser.add_argument("--project-root", type=Path, default=None)
    parser.add_argument("--protected-root", action="append", dest="protected_roots", default=[])


def _add_finalize_options(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "--review-policy",
        choices=("required_for_selected", "not_required"),
        default="required_for_selected",
    )
    parser.add_argument(
        "--selected-frame", action="append", dest="selected_frames", type=int, default=[]
    )
    parser.add_argument("--project-root", type=Path, default=None)
    parser.add_argument("--protected-root", action="append", dest="protected_roots", default=[])
    parser.add_argument("--reuse-video", type=Path, default=None)
    parser.add_argument("--reuse-video-identity", type=Path, default=None)
    parser.add_argument("--remotion-cli", type=Path, default=None)
    parser.add_argument("--remotion-entry", type=Path, default=None)
    parser.add_argument("--remotion-entry-root", type=Path, default=None)
    parser.add_argument("--node-binary", default="node")
    parser.add_argument("--crf", type=int, default=20)
    parser.add_argument("--concurrency", type=int, default=None)
    parser.add_argument("--concurrency-profile", default="manual")
    parser.add_argument("--concurrency-history", type=Path, default=None)
    parser.add_argument("--graphics-profile", default="deterministic")
    parser.add_argument("--graphics-output-policy", default="pixel_locked")
    parser.add_argument("--timeout-seconds", type=float, default=900.0)
    parser.add_argument("--thermal-disabled", action="store_true")
    parser.add_argument("--authoring-seconds", type=float, default=None)
    parser.add_argument("--review-seconds", type=float, default=None)
    parser.add_argument("--workflow-total-seconds", type=float, default=None)
    parser.add_argument("--no-bundle-cache", action="store_true")
    parser.add_argument("--bundle-cache-dir", type=Path, default=None)
    parser.add_argument("--no-capability-cache", action="store_true")
    parser.add_argument("--capability-cache-dir", type=Path, default=None)
    parser.add_argument("--no-video-cache", action="store_true")
    parser.add_argument("--video-cache-dir", type=Path, default=None)
    parser.add_argument("--no-final-mux-cache", action="store_true")
    parser.add_argument("--final-mux-cache-dir", type=Path, default=None)
    parser.add_argument(
        "--external-composition-source",
        action="append",
        dest="external_composition_sources",
        type=Path,
        default=[],
    )
    parser.add_argument("--public-dir", action="append", dest="public_dirs", type=Path, default=[])
    parser.add_argument("--font-path", action="append", dest="font_paths", type=Path, default=[])
    parser.add_argument(
        "--system-font-dir", action="append", dest="system_font_dirs", type=Path, default=None
    )


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m stickman_studio.pipeline.workflow",
        description=(
            "Unified, read-only-by-default production workflow over existing "
            "Stage 3-6 tools. Expensive operations require explicit --execute."
        ),
    )
    sub = parser.add_subparsers(dest="command", required=True)

    status = sub.add_parser("status", help="Derive compact workflow status (read-only)")
    _add_production(status)
    _add_path_overrides(status)
    status.add_argument(
        "--write", action="store_true", help="Atomically persist workflow-status.json"
    )

    nxt = sub.add_parser("next", help="Show next recommended action and command")
    _add_production(nxt)
    _add_path_overrides(nxt)

    preflight = sub.add_parser("preflight", help="Static environment and readiness checks")
    _add_production(preflight)
    _add_path_overrides(preflight)
    preflight.add_argument("--node-binary", default="node")
    preflight.add_argument("--remotion-cli", type=Path, default=None)
    preflight.add_argument("--remotion-entry", type=Path, default=None)
    preflight.add_argument("--remotion-entry-root", type=Path, default=None)
    preflight.add_argument("--ffmpeg-binary", default="ffmpeg")
    preflight.add_argument("--ffprobe-binary", default="ffprobe")
    preflight.add_argument("--execute", action="store_true", help=argparse.SUPPRESS)

    stills = sub.add_parser("stills", help="Plan or execute Stage 3 representative stills")
    _add_production(stills)
    _add_path_overrides(stills)
    _add_execution(stills)
    _add_stills_options(stills)

    review = sub.add_parser("review", help="Contact sheets and explicit visual review decisions")
    _add_production(review)
    _add_path_overrides(review)
    _add_execution(review)
    _add_review_options(review)
    _add_review_common(review)

    audio = sub.add_parser("audio", help="Validate, master or remux Stage 5 audio")
    _add_production(audio)
    _add_path_overrides(audio)
    _add_execution(audio)
    _add_audio_options(audio)

    finalize = sub.add_parser("finalize", help="Plan or execute Stage 6 final production")
    _add_production(finalize)
    _add_path_overrides(finalize)
    _add_execution(finalize)
    _add_finalize_options(finalize)

    resume = sub.add_parser("resume", help="Validate evidence and continue interrupted work")
    _add_production(resume)
    _add_path_overrides(resume)
    _add_execution(resume)
    _add_finalize_options(resume)
    resume.add_argument("--frame", action="append", dest="frames", type=int, default=None)
    resume.add_argument("--shot-id", action="append", dest="shot_ids", default=None)
    resume.add_argument("--position", action="append", dest="positions", type=float, default=None)
    resume.add_argument("--input", type=Path, default=None)
    resume.add_argument("--profile", default="streaming")
    resume.add_argument("--audio", dest="audio_file", type=Path, default=None)

    report = sub.add_parser("report", help="Generate a concise deterministic workflow report")
    _add_production(report)
    _add_path_overrides(report)
    report.add_argument("--detail", action="store_true", help="Include detailed stage evidence")
    report.add_argument("--write", action="store_true", help="Write workflow-report.json/.md")

    return parser


def _resolve_production(args: argparse.Namespace) -> Path:
    value = (
        getattr(args, "production", None)
        or getattr(args, "production_dir", None)
        or getattr(args, "production_option", None)
    )
    if value is None:
        raise WorkflowError(
            "production directory or spec path is required",
            code="production_argument_required",
        )
    return Path(value)


def main(argv: Sequence[str] | None = None) -> int:
    install_signal_cleanup()
    parser = _build_parser()
    args = parser.parse_args(argv)
    command = str(args.command)
    try:
        production_path = _resolve_production(args)
        if command == "status":
            payload = command_status(production_path, args)
        elif command == "next":
            payload = command_next(production_path, args)
        elif command == "preflight":
            payload = command_preflight(production_path, args)
        elif command == "stills":
            payload = command_stills(production_path, args)
        elif command == "review":
            payload = command_review(production_path, args)
        elif command == "audio":
            payload = command_audio(production_path, args)
        elif command == "finalize":
            payload = command_finalize(production_path, args)
        elif command == "resume":
            payload = command_resume(production_path, args)
        elif command == "report":
            payload = command_report(production_path, args)
        else:
            raise WorkflowError(f"unknown workflow command: {command}", code="unknown_command")
    except WorkflowError as exc:
        print(dumps_json(exc.to_dict()), file=sys.stderr)
        return 1
    except (OSError, ValueError) as exc:
        print(
            dumps_json(
                {
                    "ok": False,
                    "command": command,
                    "error_type": type(exc).__name__,
                    "code": getattr(exc, "code", type(exc).__name__),
                    "error": str(exc),
                }
            ),
            file=sys.stderr,
        )
        return 1

    if getattr(args, "json", False):
        print(dumps_json(payload))
    else:
        if command == "status":
            print(render_human_status(payload), end="")
        else:
            print(render_human_generic(payload), end="")
    return 0 if payload.get("ok") is not False else 1


if __name__ == "__main__":
    raise SystemExit(main())
