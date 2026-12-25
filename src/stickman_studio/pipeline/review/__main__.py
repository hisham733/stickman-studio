"""Command-line entry point for Stage 4 contact sheets and visual review."""

from __future__ import annotations

import argparse
import json
import sys
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from ..manifest import ManifestError
from .errors import ReviewError
from .models import ContactSheetOptions, ContactSheetRequest
from .sheets import (
    apply_review_decision,
    build_contact_sheets,
    review_status,
)


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m stickman_studio.pipeline.review",
        description="Stage 4 contact sheets and visual review over Stage 3 runs.",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    sheet = subparsers.add_parser("sheet", help="Generate or reuse contact sheets")
    sheet.add_argument("run_dir", type=Path, help="Stage 3 run directory")
    _add_common(sheet)
    sheet.add_argument("--columns", type=int, default=4)
    sheet.add_argument("--rows", type=int, default=3)
    sheet.add_argument("--tile-width", type=int, default=270)
    sheet.add_argument("--tile-height", type=int, default=480)
    sheet.add_argument("--image-format", choices=("jpeg", "png"), default="jpeg")
    sheet.add_argument("--jpeg-quality", type=int, default=88)
    sheet.add_argument(
        "--no-incomplete",
        action="store_true",
        help="Exclude failed/cancelled placeholder tiles",
    )
    sheet.add_argument("--json", action="store_true")

    review = subparsers.add_parser("review", help="Review stills in a Stage 3 run")
    review_sub = review.add_subparsers(dest="review_action", required=True)
    for action in ("approve", "reject", "clear", "status"):
        action_parser = review_sub.add_parser(action)
        action_parser.add_argument("run_dir", type=Path)
        _add_common(action_parser)
        if action != "status":
            action_parser.add_argument(
                "--job-id",
                action="append",
                dest="job_ids",
                default=[],
                required=True,
            )
        action_parser.add_argument("--note", default=None)
        action_parser.add_argument("--reviewer", default=None)
        action_parser.add_argument(
            "--human-review-seconds",
            type=float,
            default=None,
            help="Explicitly supplied human review duration, if captured",
        )
        action_parser.add_argument("--json", action="store_true")
    return parser


def _add_common(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--review-root", type=Path, default=None)
    parser.add_argument("--project-root", type=Path, default=None)
    parser.add_argument(
        "--protected-root",
        action="append",
        type=Path,
        default=[],
    )


def _protected(args: argparse.Namespace) -> tuple[Path, ...]:
    return tuple(Path(item).expanduser().resolve() for item in args.protected_root)


def _sheet_summary(report: Any) -> dict[str, Any]:
    return {
        "ok": True,
        "run_id": report.run_id,
        "invocation_id": report.invocation_id,
        "status": report.status,
        "reused": report.reused,
        "sheet_digest": report.sheet_digest,
        "page_count": len(report.pages),
        "counts": report.counts,
        "stats": report.stats.to_dict(),
        "elapsed_seconds": report.elapsed_seconds,
        "review_root": report.review_root,
        "report_json_path": report.report_json_path,
        "report_markdown_path": report.report_markdown_path,
        "timing_json_path": report.timing_json_path,
        "timing_markdown_path": report.timing_markdown_path,
        "warnings": list(report.warnings),
    }


def _status_summary(report: Any) -> dict[str, Any]:
    return {
        "ok": True,
        "run_id": report.run_id,
        "invocation_id": report.invocation_id,
        "review_root": report.review_root,
        "action": report.action,
        "action_elapsed_seconds": report.action_elapsed_seconds,
        "counts": report.counts,
        "timing_event": (
            report.timing_event.to_dict() if report.timing_event is not None else None
        ),
    }


def _error_payload(exc: BaseException) -> dict[str, Any]:
    return {
        "ok": False,
        "error_type": type(exc).__name__,
        "code": getattr(exc, "code", type(exc).__name__),
        "error": str(exc),
    }


def main(argv: Sequence[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)
    try:
        if args.command == "sheet":
            options = ContactSheetOptions(
                columns=args.columns,
                rows=args.rows,
                tile_width=args.tile_width,
                tile_height=args.tile_height,
                image_format=args.image_format,
                jpeg_quality=args.jpeg_quality,
            )
            request = ContactSheetRequest(
                run_dir=Path(args.run_dir),
                review_root=args.review_root,
                options=options,
                include_incomplete=not args.no_incomplete,
                protected_roots=_protected(args),
                project_root=args.project_root,
            )
            sheet_report = build_contact_sheets(request)
            if args.json:
                print(json.dumps(sheet_report.to_dict(), indent=2, ensure_ascii=False))
            else:
                print(
                    json.dumps(
                        _sheet_summary(sheet_report), indent=2, ensure_ascii=False
                    )
                )
            return 0
        if args.review_action == "status":
            status_report = review_status(
                Path(args.run_dir),
                review_root=args.review_root,
                protected_roots=_protected(args),
                project_root=args.project_root,
            )
            if args.json:
                print(json.dumps(status_report.to_dict(), indent=2, ensure_ascii=False))
            else:
                print(
                    json.dumps(
                        _status_summary(status_report), indent=2, ensure_ascii=False
                    )
                )
            return 0
        decision_report = apply_review_decision(
            Path(args.run_dir),
            args.job_ids,
            args.review_action,
            note=args.note,
            reviewer=args.reviewer,
            review_root=args.review_root,
            protected_roots=_protected(args),
            project_root=args.project_root,
            human_review_seconds=args.human_review_seconds,
        )
        if args.json:
            print(json.dumps(decision_report.to_dict(), indent=2, ensure_ascii=False))
        else:
            print(
                json.dumps(
                    _status_summary(decision_report), indent=2, ensure_ascii=False
                )
            )
        return 0
    except (ReviewError, ManifestError, OSError, ValueError) as exc:
        print(json.dumps(_error_payload(exc), indent=2, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
