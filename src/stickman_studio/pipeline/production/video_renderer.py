"""Video-only existing StudioFilm render wrapper for Stage 6."""

from __future__ import annotations

import json
import threading
import time
from dataclasses import replace
from pathlib import Path
from typing import Any

from ...utils.files import sha256_file
from ...utils.subprocess import CommandResult, ProcessRunner
from .bundle_cache import prepare_stage6_bundle
from .concurrency import (
    decision_is_render,
    decision_selected_concurrency,
    select_concurrency,
)
from .errors import ConcurrencyError, GraphicsBackendError, ThermalError, VideoRenderError
from .graphics import graphics_cli_flags, graphics_env, probe_graphics
from .models import RenderSettings, VideoRenderResult
from .thermal import ThermalWatcher, disabled_thermal_report


def build_video_only_command(
    settings: RenderSettings,
    *,
    props_path: Path,
    output_path: Path,
    graphics: dict[str, Any] | None = None,
    serve_url: str | None = None,
) -> list[str]:
    if settings.remotion_cli is None or settings.remotion_entry is None:
        raise VideoRenderError(
            "Remotion CLI/entry paths are not configured", code="capability_error"
        )
    entry_or_serve_url = serve_url or str(settings.remotion_entry)
    command = [
        settings.node_binary,
        str(settings.remotion_cli),
        "render",
        entry_or_serve_url,
        "StudioFilm",
        str(output_path),
        f"--props={props_path}",
        "--muted",
        "--codec=h264",
        f"--crf={settings.crf}",
        f"--concurrency={settings.concurrency}",
        "--overwrite",
        "--log=error",
    ]
    if graphics is not None:
        command.extend(graphics_cli_flags(graphics))
    return command


def _render_descriptor(settings: RenderSettings, props_path: Path) -> dict[str, Any]:
    production: dict[str, Any] = {}
    try:
        raw = json.loads(props_path.read_text(encoding="utf-8"))
        if isinstance(raw, dict) and isinstance(raw.get("production"), dict):
            production = raw["production"]
    except (OSError, json.JSONDecodeError):
        production = {}
    shots = production.get("shots")
    frame_count = 0
    if isinstance(shots, list):
        for shot in shots:
            if isinstance(shot, dict):
                duration = shot.get("durationInFrames")
                if isinstance(duration, (int, float)) and not isinstance(duration, bool):
                    frame_count += max(0, int(duration))
    production_id = production.get("id")
    scene_key = f"stage6-studio-film:{production_id}" if production_id else "stage6-studio-film"
    return {
        "targetId": "stage6-video",
        "compositionId": "StudioFilm",
        "width": int(production.get("width") or 0),
        "height": int(production.get("height") or 0),
        "fps": int(production.get("fps") or 0),
        "frameCount": frame_count,
        "scale": 1.0,
        "codec": settings.codec,
        "crf": settings.crf,
        "preset": settings.preset,
        "imageFormat": "png",
        "scene_key": scene_key,
        "cache_state": "warm",
    }


def _watch_cancel(
    runner: ProcessRunner, cancel_event: threading.Event | None
) -> tuple[threading.Event, threading.Thread | None]:
    stop = threading.Event()
    if cancel_event is None:
        return stop, None

    def watch() -> None:
        while not stop.wait(0.02):
            if cancel_event.is_set():
                runner.cancel()
                return

    thread = threading.Thread(target=watch, daemon=True)
    thread.start()
    return stop, thread


def _cleanup_output(path: Path) -> None:
    try:
        if path.is_file():
            path.unlink()
    except OSError:
        pass


def _stop_watcher(
    watcher: ThermalWatcher | None,
    current_report: dict[str, Any] | None,
) -> tuple[dict[str, Any] | None, ThermalError | None]:
    if watcher is None:
        return current_report, None
    try:
        report = watcher.stop()
        return report or current_report, None
    except ThermalError as exc:
        return exc.report or current_report, exc
    except Exception as exc:
        error = ThermalError(
            f"thermal monitor failed: {exc}", code="thermal_monitor_failed"
        )
        return current_report, error


def _thermal_abort_message(report: dict[str, Any] | None) -> str:
    if isinstance(report, dict):
        abort = report.get("abort")
        if isinstance(abort, dict) and abort.get("message"):
            return str(abort["message"])
        if report.get("message"):
            return str(report["message"])
    return "thermal protection aborted the render"


def render_video_only(
    settings: RenderSettings,
    *,
    props_path: Path,
    output_path: Path,
    cancel_event: threading.Event | None = None,
    graphics_report: dict[str, Any] | None = None,
) -> VideoRenderResult:
    if not props_path.is_file():
        raise VideoRenderError(f"props file not found: {props_path}", code="props_missing")
    if settings.remotion_entry_root is None:
        raise VideoRenderError(
            "Remotion entry root is not configured", code="capability_error"
        )
    output_path.parent.mkdir(parents=True, exist_ok=True)
    runner = ProcessRunner()
    watcher: ThermalWatcher | None = None
    thermal_report: dict[str, Any] | None = None
    cancel_stop: threading.Event | None = None
    cancel_thread: threading.Thread | None = None
    try:
        if settings.thermal.enabled:
            watcher = ThermalWatcher(
                settings.thermal,
                node_binary=settings.node_binary,
                on_abort=lambda _payload: runner.cancel(),
            )
            try:
                thermal_report = watcher.start()
            except ThermalError as exc:
                thermal_report = exc.report
                raise VideoRenderError(
                    str(exc),
                    code=exc.code,
                    thermal_report=exc.report,
                ) from exc
        else:
            thermal_report = disabled_thermal_report(settings.thermal)

        probe_started = time.monotonic()
        if graphics_report is None:
            try:
                graphics_report = probe_graphics(
                    settings.graphics,
                    entry_root=settings.remotion_entry_root,
                    node_binary=settings.node_binary,
                )
            except GraphicsBackendError as exc:
                raise VideoRenderError(
                    str(exc), code=getattr(exc, "code", "graphics_backend_error")
                ) from exc
        probe_seconds = round(time.monotonic() - probe_started, 6)

        if watcher is not None and watcher.aborted:
            thermal_report, _ = _stop_watcher(watcher, thermal_report)
            _cleanup_output(output_path)
            raise VideoRenderError(
                "video render aborted by thermal protection: "
                f"{_thermal_abort_message(thermal_report)}",
                code="thermal_abort",
                thermal_report=thermal_report,
            )

        selection_started = time.monotonic()
        try:
            concurrency_decision = select_concurrency(
                profile=settings.concurrency_profile,
                manual_concurrency=(
                    settings.concurrency
                    if settings.concurrency_profile == "manual"
                    else None
                ),
                default_concurrency=(
                    1 if settings.concurrency_profile != "manual" else settings.concurrency
                ),
                render=_render_descriptor(settings, props_path),
                thermal_report=thermal_report,
                graphics_report=graphics_report,
                history_path=settings.concurrency_history_path,
                node_binary=settings.node_binary,
            )
        except (ConcurrencyError, ValueError, OSError) as exc:
            _cleanup_output(output_path)
            raise VideoRenderError(
                str(exc),
                code=getattr(exc, "code", "concurrency_selection_failed"),
                thermal_report=thermal_report,
            ) from exc
        selection_seconds = round(time.monotonic() - selection_started, 6)
        if not decision_is_render(concurrency_decision):
            _cleanup_output(output_path)
            raise VideoRenderError(
                str(
                    concurrency_decision.get("message")
                    or "concurrency selection aborted the render"
                ),
                code=str(
                    concurrency_decision.get("error_code")
                    or "concurrency_selection_aborted"
                ),
                thermal_report=thermal_report,
            )
        selected_concurrency = decision_selected_concurrency(concurrency_decision)
        effective_settings = replace(
            settings,
            concurrency=selected_concurrency,
            concurrency_explicit=False,
        )
        concurrency_decision["selection_timings"] = {
            "selector_seconds": selection_seconds,
            "selector_reported_overhead_ms": concurrency_decision.get(
                "selection_overhead_ms"
            ),
        }

        env = graphics_env(graphics_report)
        cancel_stop, cancel_thread = _watch_cancel(runner, cancel_event)
        bundle_metrics: dict[str, Any] = {}
        serve_url: str | None = None
        command: list[str] = []
        started = time.monotonic()
        try:
            try:
                bundle_prep = prepare_stage6_bundle(
                    effective_settings, runner=runner, cancel_event=cancel_event
                )
            except Exception as exc:
                bundle_prep = None
                bundle_metrics = {
                    "cache_hit": False,
                    "reason": f"bundle_prepare_error:{type(exc).__name__}",
                    "source": "fallback_direct",
                }
            if bundle_prep is not None:
                serve_url = bundle_prep.serve_url if bundle_prep.used else None
                bundle_metrics = {**bundle_prep.metrics, "source": bundle_prep.source}
                if bundle_prep.error and bundle_prep.source not in (
                    "explicit_serve_url",
                    "disabled",
                    "fallback_incompatible",
                ):
                    bundle_metrics["fallback_reason"] = bundle_prep.error
            if cancel_event is not None and cancel_event.is_set():
                _cleanup_output(output_path)
                raise VideoRenderError(
                    "video render was cancelled",
                    code="video_render_cancelled",
                    thermal_report=thermal_report,
                )
            if watcher is not None and watcher.aborted:
                thermal_report, _ = _stop_watcher(watcher, thermal_report)
                _cleanup_output(output_path)
                raise VideoRenderError(
                    "video render aborted by thermal protection: "
                    f"{_thermal_abort_message(thermal_report)}",
                    code="thermal_abort",
                    thermal_report=thermal_report,
                )
            command = build_video_only_command(
                effective_settings,
                props_path=props_path,
                output_path=output_path,
                graphics=graphics_report,
                serve_url=serve_url,
            )
            started = time.monotonic()
            try:
                result: CommandResult = runner.run(
                    command,
                    cwd=settings.remotion_entry_root,
                    env=env or None,
                    timeout=settings.timeout_seconds,
                )
            except OSError as exc:
                raise VideoRenderError(
                    f"video render could not start: {exc}", code="video_render_exec_failed"
                ) from exc
        finally:
            if cancel_stop is not None:
                cancel_stop.set()
            if cancel_thread is not None:
                cancel_thread.join(timeout=2.0)
        elapsed = round(time.monotonic() - started, 6)

        thermal_report, stop_error = _stop_watcher(watcher, thermal_report)
        if stop_error is not None:
            _cleanup_output(output_path)
            raise VideoRenderError(
                str(stop_error),
                code=stop_error.code,
                thermal_report=thermal_report,
            ) from stop_error
        if watcher is not None and (
            watcher.aborted
            or (isinstance(thermal_report, dict) and thermal_report.get("status") == "aborted")
        ):
            _cleanup_output(output_path)
            raise VideoRenderError(
                "video render aborted by thermal protection: "
                f"{_thermal_abort_message(thermal_report)}",
                code="thermal_abort",
                thermal_report=thermal_report,
            )
        if cancel_event is not None and cancel_event.is_set():
            raise VideoRenderError(
                "video render was cancelled",
                code="video_render_cancelled",
                thermal_report=thermal_report,
            )
        if result.cancelled:
            raise VideoRenderError(
                "video render was cancelled",
                code="video_render_cancelled",
                thermal_report=thermal_report,
            )
        if result.timed_out:
            raise VideoRenderError(
                "video render timed out",
                code="video_render_timeout",
                thermal_report=thermal_report,
            )
        if result.returncode != 0:
            detail = (result.stderr or result.stdout or "").strip()[-1000:]
            raise VideoRenderError(
                f"video render failed with code {result.returncode}: {detail}",
                code="video_render_failed",
                thermal_report=thermal_report,
            )
        if not output_path.is_file() or output_path.stat().st_size <= 0:
            raise VideoRenderError(
                "video render did not produce output",
                code="video_render_failed",
                thermal_report=thermal_report,
            )
        graphics_record = {
            **graphics_report,
            "stage": "stage6_video_render",
            "command": command,
            "env_keys": sorted(env.keys()),
            "bundle_cache": bundle_metrics,
            "timings": {
                **dict(graphics_report.get("timing") or {}),
                "probe_seconds": probe_seconds,
                "render_seconds": elapsed,
                "total_seconds": round(probe_seconds + elapsed + selection_seconds, 6),
            },
        }
        return VideoRenderResult(
            path=str(output_path.resolve()),
            sha256=sha256_file(output_path),
            size_bytes=output_path.stat().st_size,
            command=command,
            elapsed_seconds=elapsed,
            reused=False,
            graphics=graphics_record,
            thermal=thermal_report,
            concurrency=concurrency_decision,
            bundle_cache=bundle_metrics or None,
        )
    except VideoRenderError as exc:
        final_report, stop_error = _stop_watcher(watcher, thermal_report)
        if final_report is not None:
            thermal_report = final_report
        if watcher is not None and watcher.aborted and exc.code != "thermal_abort":
            _cleanup_output(output_path)
            raise VideoRenderError(
                "video render aborted by thermal protection: "
                f"{_thermal_abort_message(thermal_report)}",
                code="thermal_abort",
                thermal_report=thermal_report,
            ) from exc
        if stop_error is not None and exc.code != "thermal_monitor_failed":
            _cleanup_output(output_path)
            raise VideoRenderError(
                str(stop_error),
                code=stop_error.code,
                thermal_report=thermal_report,
            ) from exc
        if exc.code in ("thermal_abort", "thermal_monitor_failed"):
            _cleanup_output(output_path)
        if exc.thermal_report is None:
            exc.thermal_report = thermal_report
        raise
    except ThermalError as exc:
        final_report, _ = _stop_watcher(watcher, thermal_report)
        report = exc.report or final_report or thermal_report
        raise VideoRenderError(
            str(exc), code=exc.code, thermal_report=report
        ) from exc
