"""Video-only existing StudioFilm render wrapper for Stage 6."""

from __future__ import annotations

import threading
import time
from pathlib import Path

from ...utils.files import sha256_file
from ...utils.subprocess import CommandResult, ProcessRunner
from .errors import VideoRenderError
from .models import RenderSettings, VideoRenderResult


def build_video_only_command(
    settings: RenderSettings,
    *,
    props_path: Path,
    output_path: Path,
) -> list[str]:
    if settings.remotion_cli is None or settings.remotion_entry is None:
        raise VideoRenderError(
            "Remotion CLI/entry paths are not configured", code="capability_error"
        )
    return [
        settings.node_binary,
        str(settings.remotion_cli),
        "render",
        str(settings.remotion_entry),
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


def render_video_only(
    settings: RenderSettings,
    *,
    props_path: Path,
    output_path: Path,
    cancel_event: threading.Event | None = None,
) -> VideoRenderResult:
    if not props_path.is_file():
        raise VideoRenderError(f"props file not found: {props_path}", code="props_missing")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    command = build_video_only_command(settings, props_path=props_path, output_path=output_path)
    runner = ProcessRunner()
    stop, watcher = _watch_cancel(runner, cancel_event)
    started = time.monotonic()
    try:
        try:
            result: CommandResult = runner.run(
                command,
                cwd=settings.remotion_entry_root,
                timeout=settings.timeout_seconds,
            )
        except OSError as exc:
            raise VideoRenderError(
                f"video render could not start: {exc}", code="video_render_exec_failed"
            ) from exc
    finally:
        stop.set()
        if watcher is not None:
            watcher.join(timeout=2.0)
    elapsed = round(time.monotonic() - started, 6)
    if result.cancelled or (cancel_event is not None and cancel_event.is_set()):
        raise VideoRenderError("video render was cancelled", code="video_render_cancelled")
    if result.timed_out:
        raise VideoRenderError("video render timed out", code="video_render_timeout")
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "").strip()[-1000:]
        raise VideoRenderError(
            f"video render failed with code {result.returncode}: {detail}",
            code="video_render_failed",
        )
    if not output_path.is_file() or output_path.stat().st_size <= 0:
        raise VideoRenderError("video render did not produce output", code="video_render_failed")
    return VideoRenderResult(
        path=str(output_path.resolve()),
        sha256=sha256_file(output_path),
        size_bytes=output_path.stat().st_size,
        command=command,
        elapsed_seconds=elapsed,
        reused=False,
    )
