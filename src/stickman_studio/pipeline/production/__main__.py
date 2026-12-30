"""Opt-in CLI for Stage 6 final production orchestration."""

from __future__ import annotations

from ...utils.process_cleanup import install_signal_cleanup

import argparse
import json
import sys
from collections.abc import Sequence
from pathlib import Path

from ..audio.models import AudioToolConfig
from .concurrency import (
    DEFAULT_CONCURRENCY_PROFILE,
    VALID_CONCURRENCY_PROFILES,
)
from .errors import ProductionError
from .graphics import (
    DEFAULT_GRAPHICS_OUTPUT_POLICY,
    DEFAULT_GRAPHICS_PROFILE,
    VALID_GRAPHICS_OUTPUT_POLICIES,
    VALID_GRAPHICS_PROFILES,
    GraphicsSettings,
)
from .models import ProductionRequest, RenderSettings
from .service import (
    gate_production,
    plan_production,
    production_status,
    resume_production,
    run_production,
)
from .thermal import (
    DEFAULT_POLL_SECONDS,
    DEFAULT_PREFLIGHT_MAX_C,
    DEFAULT_SENSOR_FAILURE_LIMIT,
    DEFAULT_STOP_C,
    DEFAULT_THERMALD_POLL_SECONDS,
    VALID_MISSING_SENSOR_POLICIES,
    ThermalSettings,
)


def _add_common(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--production", type=Path, default=None)
    parser.add_argument("--spec", type=Path, default=None)
    parser.add_argument(
        "--review-policy", choices=("required_for_selected", "not_required"), required=True
    )
    parser.add_argument("--selected-frame", action="append", type=int, default=[])
    parser.add_argument("--stage3-run", type=Path, default=None)
    parser.add_argument("--review-root", type=Path, default=None)
    parser.add_argument("--handoff", type=Path, default=None)
    parser.add_argument("--output", type=Path, default=None)
    parser.add_argument("--run-dir", type=Path, default=None)
    parser.add_argument("--workspace-root", type=Path, default=None)
    parser.add_argument("--project-root", type=Path, default=None)
    parser.add_argument("--protected-root", action="append", type=Path, default=[])
    parser.add_argument("--reuse-video", type=Path, default=None)
    parser.add_argument("--reuse-video-identity", type=Path, default=None)
    parser.add_argument("--remotion-cli", type=Path, default=None)
    parser.add_argument("--remotion-entry", type=Path, default=None)
    parser.add_argument("--remotion-entry-root", type=Path, default=None)
    parser.add_argument("--node-binary", default="node")
    parser.add_argument("--crf", type=int, default=20)
    parser.add_argument("--concurrency", type=int, default=None)
    parser.add_argument(
        "--concurrency-profile",
        choices=VALID_CONCURRENCY_PROFILES,
        default=DEFAULT_CONCURRENCY_PROFILE,
    )
    parser.add_argument("--concurrency-history", type=Path, default=None)
    parser.add_argument("--renderer", choices=("svg", "webgl2", "hybrid"), default=None)
    parser.add_argument(
        "--graphics-profile",
        choices=VALID_GRAPHICS_PROFILES,
        default=DEFAULT_GRAPHICS_PROFILE,
    )
    parser.add_argument(
        "--graphics-output-policy",
        choices=VALID_GRAPHICS_OUTPUT_POLICIES,
        default=DEFAULT_GRAPHICS_OUTPUT_POLICY,
    )
    parser.add_argument("--timeout-seconds", type=float, default=900.0)
    parser.add_argument("--thermal-disabled", action="store_true")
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
    parser.add_argument("--ffmpeg-binary", default="ffmpeg")
    parser.add_argument("--ffprobe-binary", default="ffprobe")
    parser.add_argument("--prerequisite-timing", action="append", type=Path, default=[])
    parser.add_argument("--authoring-seconds", type=float, default=None)
    parser.add_argument("--review-seconds", type=float, default=None)
    parser.add_argument("--workflow-total-seconds", type=float, default=None)
    parser.add_argument("--no-bundle-cache", action="store_true")
    parser.add_argument("--bundle-cache-dir", type=Path, default=None)
    parser.add_argument("--serve-url", default=None)
    parser.add_argument("--no-capability-cache", action="store_true")
    parser.add_argument("--capability-cache-dir", type=Path, default=None)
    parser.add_argument(
        "--no-video-cache", "--disable-video-cache", dest="no_video_cache", action="store_true"
    )
    parser.add_argument("--video-cache-dir", type=Path, default=None)
    parser.add_argument(
        "--no-final-mux-cache",
        "--disable-final-mux-cache",
        dest="no_final_mux_cache",
        action="store_true",
    )
    parser.add_argument("--final-mux-cache-dir", type=Path, default=None)
    parser.add_argument(
        "--external-composition-source", action="append", type=Path, default=[]
    )
    parser.add_argument("--public-dir", action="append", type=Path, default=[])
    parser.add_argument("--font-path", action="append", type=Path, default=[])
    parser.add_argument("--system-font-dir", action="append", type=Path, default=None)
    parser.add_argument("--json", action="store_true")


def _request(args: argparse.Namespace) -> ProductionRequest:
    from .renderer_policy import resolve_renderer_from_file

    selection = resolve_renderer_from_file(
        Path(args.production).expanduser() if args.production is not None else None
    )
    if args.renderer is not None and args.renderer != selection.mode:
        raise ValueError(
            f"--renderer {args.renderer!r} conflicts with production renderer {selection.mode!r}; "
            "set renderer explicitly in studio_production.json"
        )
    if not selection.supported:
        raise ValueError("; ".join(selection.errors) or "unsupported renderer selection")
    graphics_profile = args.graphics_profile
    graphics_output_policy = args.graphics_output_policy
    if graphics_profile == DEFAULT_GRAPHICS_PROFILE:
        graphics_profile = selection.graphics_profile
    if graphics_output_policy == DEFAULT_GRAPHICS_OUTPUT_POLICY:
        graphics_output_policy = selection.graphics_output_policy
    monitor_gpu = bool(args.thermal_monitor_gpu or selection.monitor_gpu)
    return ProductionRequest(
        production_path=args.production,
        spec_path=args.spec,
        review_policy=args.review_policy,
        review_selected_frames=tuple(args.selected_frame),
        stage3_run_dir=args.stage3_run,
        review_root=args.review_root,
        audio_handoff_path=args.handoff,
        output_path=args.output,
        run_dir=args.run_dir,
        workspace_root=args.workspace_root,
        project_root=args.project_root,
        protected_roots=tuple(item.expanduser().resolve() for item in args.protected_root),
        render=RenderSettings(
            node_binary=args.node_binary,
            remotion_cli=args.remotion_cli,
            remotion_entry=args.remotion_entry,
            remotion_entry_root=args.remotion_entry_root,
            crf=args.crf,
            concurrency=args.concurrency if args.concurrency is not None else 1,
            concurrency_profile=args.concurrency_profile,
            concurrency_history_path=args.concurrency_history,
            concurrency_explicit=args.concurrency is not None,
            timeout_seconds=args.timeout_seconds,
            graphics=GraphicsSettings(
                profile=graphics_profile,
                output_policy=graphics_output_policy,
            ),
            renderer_mode=selection.mode,
            thermal=ThermalSettings(
                enabled=not args.thermal_disabled,
                preflight_max_c=args.thermal_preflight_max_c,
                stop_c=args.thermal_stop_c,
                poll_seconds=args.thermal_poll_seconds,
                monitor_gpu=monitor_gpu,
                cpu_sensor_path=args.thermal_cpu_sensor,
                gpu_sensor_path=args.thermal_gpu_sensor,
                missing_sensor_policy=args.thermal_missing_sensor_policy,
                sensor_failure_limit=args.thermal_sensor_failure_limit,
                thermald_enabled=not args.thermal_no_thermald,
                thermald_poll_seconds=args.thermal_thermald_poll_seconds,
            ),
            bundle_cache_enabled=not args.no_bundle_cache,
            bundle_cache_dir=args.bundle_cache_dir,
            serve_url=args.serve_url,
            video_cache_enabled=not args.no_video_cache,
            video_cache_dir=args.video_cache_dir,
            final_mux_cache_enabled=not args.no_final_mux_cache,
            final_mux_cache_dir=args.final_mux_cache_dir,
            external_composition_sources=tuple(args.external_composition_source),
            public_dirs=tuple(args.public_dir),
            font_paths=tuple(args.font_path),
            system_font_dirs=(
                tuple(args.system_font_dir)
                if args.system_font_dir is not None
                else None
            ),
        ),
        audio_tools=AudioToolConfig(
            ffmpeg_binary=args.ffmpeg_binary, ffprobe_binary=args.ffprobe_binary
        ),
        reuse_video_path=args.reuse_video,
        reuse_video_identity_path=args.reuse_video_identity,
        prerequisite_timing_paths=tuple(args.prerequisite_timing),
        authoring_seconds=args.authoring_seconds,
        review_seconds=args.review_seconds,
        workflow_total_seconds=args.workflow_total_seconds,
        capability_cache_enabled=not args.no_capability_cache,
        capability_cache_dir=args.capability_cache_dir,
    )


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m stickman_studio.pipeline.production")
    sub = parser.add_subparsers(dest="command", required=True)
    for command in ("plan", "gate", "run", "resume"):
        p = sub.add_parser(command)
        _add_common(p)
    status = sub.add_parser("status")
    status.add_argument("run_dir", type=Path)
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    install_signal_cleanup()
    parser = _build_parser()
    args = parser.parse_args(argv)
    try:
        if args.command == "status":
            payload = production_status(args.run_dir)
            print(json.dumps(payload, indent=2, ensure_ascii=False, default=str))
            return 0
        request = _request(args)
        if args.command == "plan":
            payload = plan_production(request).to_dict()
            print(json.dumps(payload, indent=2, ensure_ascii=False, default=str))
            return 0
        if args.command == "gate":
            gate_report = gate_production(request)
            print(json.dumps(gate_report.to_dict(), indent=2, ensure_ascii=False, default=str))
            return 0 if gate_report.status == "passed" else 1
        if args.command == "run":
            production_report = run_production(request)
            print(
                json.dumps(
                    production_report.to_dict(),
                    indent=2,
                    ensure_ascii=False,
                    default=str,
                )
            )
            return 0 if production_report.status == "completed" else 1
        if args.command == "resume":
            resumed_report = resume_production(request)
            print(json.dumps(resumed_report.to_dict(), indent=2, ensure_ascii=False, default=str))
            return 0 if resumed_report.status == "completed" else 1
    except (ProductionError, OSError, ValueError) as exc:
        print(
            json.dumps(
                {
                    "ok": False,
                    "error_type": type(exc).__name__,
                    "code": getattr(exc, "code", type(exc).__name__),
                    "error": str(exc),
                },
                indent=2,
            ),
            file=sys.stderr,
        )
        return 1
    parser.error("unknown command")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
