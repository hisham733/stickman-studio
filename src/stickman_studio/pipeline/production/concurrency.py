"""Lightweight Python bridge to the central Node concurrency selector."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

from ...utils.subprocess import ProcessRunner
from ..concurrency_profiles import (
    DEFAULT_CONCURRENCY_PROFILE,
    VALID_CONCURRENCY_PROFILES,
)
from .errors import ConcurrencyError

REPO_ROOT = Path(__file__).resolve().parents[4]
SELECTOR_SCRIPT = REPO_ROOT / "remotion-entry" / "scripts" / "concurrency-selector.cjs"
DEFAULT_CONCURRENCY_HISTORY_PATH = REPO_ROOT / "reports" / "concurrency" / "benchmarks.jsonl"

__all__ = [
    "DEFAULT_CONCURRENCY_HISTORY_PATH",
    "DEFAULT_CONCURRENCY_PROFILE",
    "SELECTOR_SCRIPT",
    "VALID_CONCURRENCY_PROFILES",
    "build_render_descriptor",
    "decision_is_render",
    "decision_selected_concurrency",
    "select_concurrency",
]


def _last_json_object(text: str) -> dict[str, Any] | None:
    for line in reversed([item.strip() for item in text.splitlines() if item.strip()]):
        start = line.find("{")
        if start < 0:
            continue
        try:
            payload = json.loads(line[start:])
        except json.JSONDecodeError:
            continue
        if isinstance(payload, dict):
            return payload
    return None


def _selector_node_binary(node_binary: str) -> str:
    name = Path(node_binary).name
    if name == "node" or name == "nodejs" or name.startswith("node"):
        return node_binary
    return "node"


def select_concurrency(
    *,
    profile: str,
    manual_concurrency: int | None = None,
    default_concurrency: int = 1,
    render: dict[str, Any] | None = None,
    thermal_report: dict[str, Any] | None = None,
    graphics_report: dict[str, Any] | None = None,
    history_path: Path | None = None,
    node_binary: str = "node",
    script_path: Path = SELECTOR_SCRIPT,
    runner: ProcessRunner | None = None,
    timeout: float = 30.0,
) -> dict[str, Any]:
    """Resolve concurrency once via the dependency-free Node selector.

    No renderer, browser, or benchmark is started here; the selector only reads
    local resource metadata and the validated JSONL history.
    """
    if profile not in VALID_CONCURRENCY_PROFILES:
        raise ValueError(
            "concurrency profile must be one of "
            f"{VALID_CONCURRENCY_PROFILES}; got {profile!r}"
        )
    request: dict[str, Any] = {
        "profile": profile,
        "defaultConcurrency": int(default_concurrency),
        "render": render or {},
    }
    if manual_concurrency is not None:
        request["manualConcurrency"] = int(manual_concurrency)
    if thermal_report is not None:
        request["thermalReport"] = thermal_report
    if graphics_report is not None:
        request["graphicsReport"] = graphics_report
    resolved_history = Path(history_path) if history_path is not None else (
        DEFAULT_CONCURRENCY_HISTORY_PATH
    )
    request["historyPath"] = str(Path(resolved_history).expanduser().resolve())
    command = [
        _selector_node_binary(node_binary),
        str(script_path),
        "select",
        "--request-json",
        json.dumps(request, separators=(",", ":")),
    ]
    active_runner = runner or ProcessRunner()
    started = time.monotonic()
    try:
        result = active_runner.run(command, timeout=timeout)
    except OSError as exc:
        raise ConcurrencyError(
            f"concurrency selector could not start: {exc}",
            code="concurrency_selector_unavailable",
        ) from exc
    elapsed_ms = round((time.monotonic() - started) * 1000.0, 3)
    if result.cancelled:
        raise ConcurrencyError(
            "concurrency selector was cancelled", code="concurrency_selector_cancelled"
        )
    if result.timed_out:
        raise ConcurrencyError(
            "concurrency selector timed out", code="concurrency_selector_timeout"
        )
    if result.returncode not in (0, 2):
        detail = (result.stderr or result.stdout or "").strip()[-1000:]
        raise ConcurrencyError(
            f"concurrency selector failed with code {result.returncode}: {detail}",
            code="concurrency_selector_failed",
        )
    payload = _last_json_object(result.stdout or "")
    if payload is None:
        detail = (result.stderr or result.stdout or "").strip()[-1000:]
        raise ConcurrencyError(
            f"concurrency selector returned no JSON decision: {detail}",
            code="concurrency_selector_invalid_output",
        )
    payload.setdefault("bridge_elapsed_ms", elapsed_ms)
    return payload


def decision_is_render(decision: dict[str, Any]) -> bool:
    return decision.get("action") == "render" and isinstance(
        decision.get("selected_concurrency"), int
    )


def decision_selected_concurrency(decision: dict[str, Any]) -> int:
    value = decision.get("selected_concurrency")
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise ConcurrencyError(
            f"concurrency selector returned invalid selected concurrency: {value!r}",
            code="concurrency_selector_invalid_output",
        )
    return value


def build_render_descriptor(
    *,
    target_id: str,
    composition_id: str,
    width: int,
    height: int,
    fps: int,
    frame_count: int,
    scale: float = 1.0,
    codec: str = "h264",
    crf: int | None = None,
    preset: str = "medium",
    image_format: str = "png",
    scene_key: str,
    cache_state: str = "warm",
) -> dict[str, Any]:
    return {
        "targetId": target_id,
        "compositionId": composition_id,
        "width": width,
        "height": height,
        "fps": fps,
        "frameCount": frame_count,
        "scale": scale,
        "codec": codec,
        "crf": crf,
        "preset": preset,
        "imageFormat": image_format,
        "scene_key": scene_key,
        "cache_state": cache_state,
    }
