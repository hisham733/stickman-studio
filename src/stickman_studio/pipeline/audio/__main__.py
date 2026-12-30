"""Opt-in command-line interface for Stage 5 audio validation."""

from __future__ import annotations

from ...utils.process_cleanup import install_signal_cleanup

import argparse
import json
import sys
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from ..manifest import ManifestError
from .errors import AudioError
from .handoff import load_handoff, validate_handoff
from .models import (
    AudioMasterRequest,
    AudioProfile,
    AudioRemuxRequest,
    AudioToolConfig,
    AudioValidationRequest,
)
from .service import (
    build_validated_master,
    remux_validated_audio,
    validate_audio,
)


def _profile(value: str) -> AudioProfile:
    lowered = value.lower()
    if lowered == "streaming":
        return AudioProfile.streaming()
    if lowered == "broadcast":
        return AudioProfile.broadcast()
    path = Path(value).expanduser().resolve()
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"unable to load audio profile {path}: {exc}") from exc
    if not isinstance(raw, dict):
        raise ValueError("audio profile JSON must be an object")
    return AudioProfile.from_dict(raw)


def _add_common(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--profile", default="streaming", help="streaming, broadcast, or JSON file")
    parser.add_argument("--ffmpeg-binary", default="ffmpeg")
    parser.add_argument("--ffprobe-binary", default="ffprobe")
    parser.add_argument("--timeout-seconds", type=float, default=180.0)
    parser.add_argument("--cache-dir", type=Path, default=None)
    parser.add_argument("--report-dir", type=Path, default=None)
    parser.add_argument("--project-root", type=Path, default=None)
    parser.add_argument("--protected-root", action="append", type=Path, default=[])
    parser.add_argument("--json", action="store_true")


def _add_profile_overrides(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--sample-rate", type=int, default=None)
    parser.add_argument("--channels", type=int, default=None)
    parser.add_argument("--fps", type=float, default=None)
    parser.add_argument("--loudness-target", type=float, default=None)
    parser.add_argument("--max-true-peak", type=float, default=None)


def _build_profile(args: argparse.Namespace) -> AudioProfile:
    from dataclasses import replace

    profile = _profile(args.profile)
    changes: dict[str, Any] = {}
    if getattr(args, "sample_rate", None) is not None:
        changes["sample_rate"] = args.sample_rate
    if getattr(args, "channels", None) is not None:
        changes["channels"] = args.channels
    if getattr(args, "fps", None) is not None:
        changes["fps"] = args.fps
    if getattr(args, "loudness_target", None) is not None:
        changes["loudness_target_lufs"] = args.loudness_target
    if getattr(args, "max_true_peak", None) is not None:
        changes["true_peak_max_dbtp"] = args.max_true_peak
    return replace(profile, **changes) if changes else profile


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m stickman_studio.pipeline.audio",
        description="Stage 5 audio validation, validated masters, and safe audio remux.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    validate = sub.add_parser("validate", help="Inspect audio and validate delivery rules")
    validate.add_argument("audio", type=Path)
    validate.add_argument("--plan", type=Path, default=None)
    validate.add_argument("--video", type=Path, default=None)
    validate.add_argument("--no-cache", action="store_true")
    _add_common(validate)
    _add_profile_overrides(validate)

    master = sub.add_parser("master", help="Explicitly mix/normalize/encode validated masters")
    master.add_argument("--input", type=Path, default=None)
    master.add_argument("--plan", type=Path, default=None)
    master.add_argument("--handoff", type=Path, default=None)
    master.add_argument("--no-cache", action="store_true")
    _add_common(master)
    _add_profile_overrides(master)

    remux = sub.add_parser("remux", help="Replace audio in an existing video safely")
    remux.add_argument("--video", type=Path, required=True)
    remux.add_argument("--handoff", type=Path, required=True)
    remux.add_argument("--output", type=Path, required=True)
    _add_common(remux)

    status = sub.add_parser("status", help="Inspect an audio handoff manifest")
    status.add_argument("--handoff", type=Path, required=True)
    status.add_argument("--json", action="store_true")
    return parser


def _tools(args: argparse.Namespace) -> AudioToolConfig:
    return AudioToolConfig(
        ffmpeg_binary=args.ffmpeg_binary,
        ffprobe_binary=args.ffprobe_binary,
        timeout_seconds=args.timeout_seconds,
    )


def _protected(args: argparse.Namespace) -> tuple[Path, ...]:
    return tuple(Path(item).expanduser().resolve() for item in args.protected_root)


def _error(exc: BaseException) -> dict[str, Any]:
    return {
        "ok": False,
        "error_type": type(exc).__name__,
        "code": getattr(exc, "code", type(exc).__name__),
        "error": str(exc),
    }


def main(argv: Sequence[str] | None = None) -> int:
    install_signal_cleanup()
    parser = _build_parser()
    args = parser.parse_args(argv)
    try:
        if args.command == "status":
            handoff = load_handoff(args.handoff)
            validation = validate_handoff(handoff, verify_files=True)
            payload = validation.to_dict()
            print(json.dumps(payload, indent=2, ensure_ascii=False))
            return 0 if validation.status == "passed" else 1
        profile = _build_profile(args)
        tools = _tools(args)
        if args.command == "validate":
            validation_report = validate_audio(
                AudioValidationRequest(
                    audio_path=args.audio,
                    plan_path=args.plan,
                    video_path=args.video,
                    profile=profile,
                    tools=tools,
                    cache_dir=args.cache_dir,
                    report_dir=args.report_dir,
                    protected_roots=_protected(args),
                    project_root=args.project_root,
                    use_cache=not args.no_cache,
                )
            )
            print(json.dumps(validation_report.to_dict(), indent=2, ensure_ascii=False))
            return 0 if validation_report.ok else 1
        if args.command == "master":
            master_report = build_validated_master(
                AudioMasterRequest(
                    profile=profile,
                    plan_path=args.plan,
                    input_path=args.input,
                    tools=tools,
                    cache_dir=args.cache_dir,
                    report_dir=args.report_dir,
                    handoff_path=args.handoff,
                    protected_roots=_protected(args),
                    project_root=args.project_root,
                    use_cache=not args.no_cache,
                )
            )
            print(json.dumps(master_report.to_dict(), indent=2, ensure_ascii=False))
            return 0 if master_report.ok else 1
        if args.command == "remux":
            remux_report = remux_validated_audio(
                AudioRemuxRequest(
                    video_path=args.video,
                    handoff_path=args.handoff,
                    output_path=args.output,
                    tools=tools,
                    report_dir=args.report_dir,
                    protected_roots=_protected(args),
                    project_root=args.project_root,
                )
            )
            print(json.dumps(remux_report.to_dict(), indent=2, ensure_ascii=False))
            return 0 if remux_report.ok else 1
    except (AudioError, ManifestError, OSError, ValueError) as exc:
        print(json.dumps(_error(exc), indent=2, ensure_ascii=False), file=sys.stderr)
        return 1
    parser.error("unknown command")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
