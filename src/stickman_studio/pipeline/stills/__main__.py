"""CLI entry point for the opt-in Stage 3 batch stills supervisor."""

from __future__ import annotations

import argparse
import json
import signal
import sys
from collections.abc import Sequence
from pathlib import Path
from typing import Any, cast

from ..manifest import ManifestError
from ..production.concurrency import (
    DEFAULT_CONCURRENCY_PROFILE,
    VALID_CONCURRENCY_PROFILES,
)
from ..production.thermal import (
    DEFAULT_POLL_SECONDS,
    DEFAULT_PREFLIGHT_MAX_C,
    DEFAULT_SENSOR_FAILURE_LIMIT,
    DEFAULT_STOP_C,
    DEFAULT_THERMALD_POLL_SECONDS,
    VALID_MISSING_SENSOR_POLICIES,
    ThermalSettings,
)
from .models import (
    COMPOSITION_NAMES,
    SUPPORTED_STILL_FORMATS,
    BatchStillsRequest,
    StillImageFormat,
    StillsConfig,
    StillSelection,
)
from .planner import StillsPlanError
from .renderer import RendererPrerequisiteError
from .supervisor import StillsSupervisor, StillsSupervisorError
from .toolchain import ToolchainError
from .workspace import WorkspaceError


def _repo_root() -> Path:
    return Path(__file__).resolve().parents[4]


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m stickman_studio.pipeline.stills",
        description="Supervise opt-in Stage 3 batch still renders through Stage 2 compositions.",
    )
    parser.add_argument("production", type=Path, help="Studio production JSON path")
    parser.add_argument(
        "--composition",
        choices=COMPOSITION_NAMES,
        default="StudioPreview",
        help="Stage 2 studio composition to render",
    )
    parser.add_argument(
        "--image-format",
        choices=SUPPORTED_STILL_FORMATS,
        default="png",
        help="Still image format (also preflighted against installed Remotion)",
    )
    parser.add_argument("--shot-id", action="append", dest="shot_ids")
    parser.add_argument("--position", action="append", type=float, dest="positions")
    parser.add_argument("--frame", action="append", type=int, dest="frames")
    parser.add_argument("--run-dir", type=Path, help="Owned run directory (reuse to resume)")
    parser.add_argument("--runs-root", type=Path)
    parser.add_argument("--cache-dir", type=Path)
    parser.add_argument("--max-workers", type=int, default=None)
    parser.add_argument(
        "--concurrency-profile",
        choices=VALID_CONCURRENCY_PROFILES,
        default=DEFAULT_CONCURRENCY_PROFILE,
    )
    parser.add_argument("--concurrency-history", type=Path)
    parser.add_argument(
        "--thermal-protection",
        action="store_true",
        help="Enable the shared Stage 7.3.1 thermal guard for batch still workers",
    )
    parser.add_argument(
        "--thermal-preflight-max-c", type=float, default=DEFAULT_PREFLIGHT_MAX_C
    )
    parser.add_argument("--thermal-stop-c", type=float, default=DEFAULT_STOP_C)
    parser.add_argument("--thermal-poll-seconds", type=float, default=DEFAULT_POLL_SECONDS)
    parser.add_argument("--thermal-monitor-gpu", action="store_true")
    parser.add_argument("--thermal-cpu-sensor", type=Path, default=None)
    parser.add_argument("--thermal-gpu-sensor", type=Path, default=None)
    parser.add_argument(
        "--thermal-missing-sensor-policy",
        choices=VALID_MISSING_SENSOR_POLICIES,
        default="fail",
    )
    parser.add_argument(
        "--thermal-sensor-failure-limit",
        type=int,
        default=DEFAULT_SENSOR_FAILURE_LIMIT,
    )
    parser.add_argument("--thermal-no-thermald", action="store_true")
    parser.add_argument(
        "--thermal-thermald-poll-seconds",
        type=float,
        default=DEFAULT_THERMALD_POLL_SECONDS,
    )
    parser.add_argument("--timeout-seconds", type=float, default=120.0)
    parser.add_argument("--max-retries", type=int, default=0)
    parser.add_argument("--retry-backoff-seconds", type=float, default=0.25)
    parser.add_argument("--termination-grace-seconds", type=float, default=1.0)
    parser.add_argument("--node-binary", default="node")
    parser.add_argument("--remotion-cli", type=Path)
    parser.add_argument("--remotion-entry", type=Path)
    parser.add_argument("--remotion-entry-root", type=Path)
    parser.add_argument("--browser-executable", type=Path)
    parser.add_argument(
        "--batch-stills",
        action="store_true",
        help=(
            "Opt-in one-browser batch still path "
            "(requires real visual equivalence verification before default)"
        ),
    )
    parser.add_argument("--batch-helper-script", type=Path)
    parser.add_argument("--bundle-cache-dir", type=Path)
    parser.add_argument("--no-bundle-cache", action="store_true")
    parser.add_argument(
        "--external-composition-source", action="append", type=Path, default=[]
    )
    parser.add_argument("--public-dir", action="append", type=Path, default=[])
    parser.add_argument("--font-path", action="append", type=Path, default=[])
    parser.add_argument("--system-font-dir", action="append", type=Path, default=None)
    parser.add_argument(
        "--graphics-profile",
        choices=("deterministic", "fast", "auto"),
        default="deterministic",
    )
    parser.add_argument(
        "--graphics-output-policy",
        choices=("draft", "pixel_locked", "gpu_native"),
        default="pixel_locked",
    )
    parser.add_argument("--capability-cache-dir", type=Path)
    parser.add_argument("--no-capability-cache", action="store_true")
    parser.add_argument(
        "--protected-root",
        action="append",
        type=Path,
        default=[],
        help="Additional root that run/cache directories may not overlap",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Print the complete report JSON to stdout",
    )
    return parser


def _config_from_args(args: argparse.Namespace) -> StillsConfig:
    repo_root = _repo_root()
    entry_root = (
        args.remotion_entry_root
        if args.remotion_entry_root is not None
        else repo_root / "remotion-entry"
    ).expanduser().resolve()
    remotion_entry = (
        args.remotion_entry
        if args.remotion_entry is not None
        else entry_root / "src" / "index.ts"
    ).expanduser().resolve()
    remotion_cli = (
        args.remotion_cli
        if args.remotion_cli is not None
        else entry_root / "node_modules" / "@remotion" / "cli" / "remotion-cli.js"
    ).expanduser().resolve()
    browser_executable = (
        args.browser_executable.expanduser().resolve()
        if args.browser_executable is not None
        else None
    )
    protected = tuple(Path(item).expanduser().resolve() for item in args.protected_root)
    from ..production.renderer_policy import resolve_renderer_from_file

    selection = resolve_renderer_from_file(
        Path(args.production).expanduser().resolve()
        if getattr(args, "production", None) is not None
        else None
    )
    if not selection.supported:
        raise ValueError(
            "; ".join(selection.errors) or "unsupported renderer selection"
        )
    graphics_profile = args.graphics_profile
    graphics_output_policy = args.graphics_output_policy
    if graphics_profile == "deterministic":
        graphics_profile = selection.graphics_profile
    if graphics_output_policy == "pixel_locked":
        graphics_output_policy = selection.graphics_output_policy
    monitor_gpu = bool(args.thermal_monitor_gpu or selection.monitor_gpu)
    gpu_stop_c = selection.gpu_stop_c
    thermal: ThermalSettings | None = None
    if args.thermal_protection:
        thermal_kwargs: dict[str, Any] = {
            "enabled": True,
            "preflight_max_c": args.thermal_preflight_max_c,
            "stop_c": args.thermal_stop_c,
            "poll_seconds": args.thermal_poll_seconds,
            "monitor_gpu": monitor_gpu,
            "cpu_sensor_path": args.thermal_cpu_sensor,
            "gpu_sensor_path": args.thermal_gpu_sensor,
            "missing_sensor_policy": args.thermal_missing_sensor_policy,
            "sensor_failure_limit": args.thermal_sensor_failure_limit,
            "thermald_enabled": not args.thermal_no_thermald,
            "thermald_poll_seconds": args.thermal_thermald_poll_seconds,
        }
        if gpu_stop_c is not None and args.thermal_stop_c == DEFAULT_STOP_C:
            thermal_kwargs["gpu_stop_c"] = gpu_stop_c
        thermal = ThermalSettings(**thermal_kwargs)
    return StillsConfig(
        remotion_cli=remotion_cli,
        remotion_entry=remotion_entry,
        remotion_entry_root=entry_root,
        node_binary=args.node_binary,
        max_workers=args.max_workers if args.max_workers is not None else 1,
        max_workers_explicit=args.max_workers is not None,
        concurrency_profile=args.concurrency_profile,
        concurrency_history_path=args.concurrency_history,
        thermal=thermal,
        timeout_seconds=args.timeout_seconds,
        max_retries=args.max_retries,
        retry_backoff_seconds=args.retry_backoff_seconds,
        termination_grace_seconds=args.termination_grace_seconds,
        cache_dir=args.cache_dir,
        runs_root=args.runs_root,
        browser_executable=browser_executable,
        protected_roots=protected,
        external_composition_sources=tuple(args.external_composition_source),
        public_dirs=tuple(args.public_dir),
        font_paths=tuple(args.font_path),
        system_font_dirs=(
            tuple(args.system_font_dir) if args.system_font_dir is not None else None
        ),
        graphics_profile=graphics_profile,
        graphics_output_policy=graphics_output_policy,
        renderer_mode=selection.mode,
        batch_stills=args.batch_stills,
        batch_helper_script=args.batch_helper_script,
        bundle_cache_dir=args.bundle_cache_dir,
        disable_bundle_cache=args.no_bundle_cache,
        capability_cache_dir=args.capability_cache_dir,
        use_capability_cache=not args.no_capability_cache,
    )


def _selection_from_args(args: argparse.Namespace) -> StillSelection:
    shot_ids = tuple(args.shot_ids) if args.shot_ids is not None else None
    positions = tuple(args.positions) if args.positions is not None else None
    frames = tuple(args.frames) if args.frames is not None else None
    return StillSelection(shot_ids=shot_ids, positions=positions, frames=frames)


def _summary_payload(report: Any) -> dict[str, Any]:
    return {
        "ok": report.status == "completed",
        "run_id": report.run_id,
        "invocation_id": report.invocation_id,
        "status": report.status,
        "counts": report.counts,
        "cache_hits": report.cache_hits,
        "run_dir": report.run_dir,
        "manifest_path": report.manifest_path,
        "report_json_path": report.report_json_path,
        "report_markdown_path": report.report_markdown_path,
        "timing_json_path": report.timing_json_path,
        "timing_markdown_path": report.timing_markdown_path,
    }


def main(argv: Sequence[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)
    try:
        config = _config_from_args(args)
        request = BatchStillsRequest(
            production_path=args.production,
            selection=_selection_from_args(args),
            composition=args.composition,
            image_format=cast(StillImageFormat, args.image_format),
            run_dir=args.run_dir,
        )
    except ValueError as exc:
        parser.error(str(exc))
    supervisor = StillsSupervisor(
        config,
        request,
        project_root=_repo_root(),
    )
    signals_installed: list[int] = []
    cancellation_count = 0

    def _signal_handler(signum: int, _frame: Any) -> None:
        nonlocal cancellation_count
        cancellation_count += 1
        if cancellation_count == 1:
            print(
                f"Received signal {signum}; cancelling active stills...",
                file=sys.stderr,
            )
            supervisor.cancel()
        else:
            raise KeyboardInterrupt

    for signal_name in ("SIGINT", "SIGTERM"):
        sig = getattr(signal, signal_name, None)
        if sig is None:
            continue
        try:
            signal.signal(sig, _signal_handler)
            signals_installed.append(sig)
        except (ValueError, OSError):
            continue

    try:
        report = supervisor.run()
    except (
        StillsPlanError,
        ToolchainError,
        RendererPrerequisiteError,
        WorkspaceError,
        StillsSupervisorError,
        ManifestError,
        OSError,
    ) as exc:
        code = getattr(exc, "code", type(exc).__name__)
        print(
            json.dumps(
                {
                    "ok": False,
                    "error_type": type(exc).__name__,
                    "code": code,
                    "error": str(exc),
                },
                indent=2,
            ),
            file=sys.stderr,
        )
        return 1
    finally:
        for sig in signals_installed:
            try:
                signal.signal(sig, signal.SIG_DFL)
            except (ValueError, OSError):
                continue

    if args.json:
        print(json.dumps(report.to_dict(), indent=2, ensure_ascii=False))
    else:
        print(json.dumps(_summary_payload(report), indent=2, ensure_ascii=False))
    return 0 if report.status == "completed" else 1


if __name__ == "__main__":
    raise SystemExit(main())
