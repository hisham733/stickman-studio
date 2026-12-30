"""Configurable hybrid graphics backend selection for Remotion renders."""

from __future__ import annotations

import json
import threading
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ...utils.subprocess import CommandResult, ProcessRunner
from .errors import GraphicsBackendError

REPO_ROOT = Path(__file__).resolve().parents[4]
GRAPHICS_SCRIPT = REPO_ROOT / "remotion-entry" / "scripts" / "graphics-backend.cjs"

VALID_GRAPHICS_PROFILES = ("deterministic", "fast", "auto")
VALID_GRAPHICS_OUTPUT_POLICIES = ("draft", "pixel_locked", "gpu_native")
DEFAULT_GRAPHICS_PROFILE = "deterministic"
DEFAULT_GRAPHICS_OUTPUT_POLICY = "pixel_locked"

_PROBE_CACHE: dict[tuple[str, str, str, str], dict[str, Any]] = {}
_PROBE_LOCK = threading.Lock()


@dataclass(frozen=True)
class GraphicsSettings:
    """Requested graphics profile and output policy.

    Defaults preserve the historical SwiftShader (no ``--gl``) behavior used by
    approved pixel-locked productions.
    """

    profile: str = DEFAULT_GRAPHICS_PROFILE
    output_policy: str = DEFAULT_GRAPHICS_OUTPUT_POLICY

    def __post_init__(self) -> None:
        if self.profile not in VALID_GRAPHICS_PROFILES:
            raise ValueError(
                f"graphics profile must be one of {VALID_GRAPHICS_PROFILES}; got {self.profile!r}"
            )
        if self.output_policy not in VALID_GRAPHICS_OUTPUT_POLICIES:
            raise ValueError(
                "graphics output policy must be one of "
                f"{VALID_GRAPHICS_OUTPUT_POLICIES}; got {self.output_policy!r}"
            )
        if self.profile == "fast" and self.output_policy == "pixel_locked":
            raise ValueError(
                "graphics profile 'fast' conflicts with output policy 'pixel_locked'; "
                "use output policy 'draft' for hardware previews"
            )

    @property
    def is_default(self) -> bool:
        return (
            self.profile == DEFAULT_GRAPHICS_PROFILE
            and self.output_policy == DEFAULT_GRAPHICS_OUTPUT_POLICY
        )

    def to_dict(self) -> dict[str, str]:
        return {"profile": self.profile, "output_policy": self.output_policy}


def probe_graphics_command(
    settings: GraphicsSettings,
    *,
    entry_root: Path,
    node_binary: str = "node",
) -> list[str]:
    return [
        node_binary,
        str(GRAPHICS_SCRIPT),
        "probe",
        f"--profile={settings.profile}",
        f"--output-policy={settings.output_policy}",
        f"--entry-root={Path(entry_root).expanduser().resolve()}",
    ]


def _parse_probe_stdout(stdout: str, stderr: str) -> dict[str, Any]:
    for line in reversed([item.strip() for item in stdout.splitlines() if item.strip()]):
        if line.startswith("GRAPHICS_RESULT "):
            line = line[len("GRAPHICS_RESULT ") :]
        if not line.startswith("{"):
            continue
        try:
            payload = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(payload, dict) and isinstance(payload.get("selected"), dict):
            return payload
    detail = (stderr or stdout or "").strip()[-1200:]
    error_code = "graphics_probe_failed"
    try:
        raw = json.loads(detail.splitlines()[-1])
        if isinstance(raw, dict) and raw.get("code"):
            error_code = str(raw["code"])
    except (IndexError, json.JSONDecodeError):
        pass
    raise GraphicsBackendError(
        f"graphics backend probe did not return a valid report: {detail}",
        code=error_code,
    )


def probe_graphics(
    settings: GraphicsSettings,
    *,
    entry_root: Path,
    node_binary: str = "node",
    timeout: float = 120.0,
    runner: ProcessRunner | None = None,
    use_cache: bool = False,
) -> dict[str, Any]:
    """Detect and validate the actual graphics backend for the requested profile.

    Graphics hardware availability, driver compatibility and runtime fallback
    are dynamic conditions and are never persistently cached. ``use_cache`` is
    retained only as an explicit in-process opt-in for callers that prove a
    single-run reuse is safe; production rendering calls probe freshly.
    """
    resolved_root = Path(entry_root).expanduser().resolve()
    cache_key = (node_binary, str(resolved_root), settings.profile, settings.output_policy)
    if runner is None and use_cache:
        with _PROBE_LOCK:
            cached = _PROBE_CACHE.get(cache_key)
        if cached is not None:
            return cached
    command = probe_graphics_command(
        settings, entry_root=resolved_root, node_binary=node_binary
    )
    active_runner = runner or ProcessRunner()
    try:
        result: CommandResult = active_runner.run(
            command,
            cwd=resolved_root if resolved_root.is_dir() else None,
            timeout=timeout,
        )
    except OSError as exc:
        raise GraphicsBackendError(
            f"graphics backend probe could not start: {exc}", code="graphics_probe_exec_failed"
        ) from exc
    if result.cancelled:
        raise GraphicsBackendError(
            "graphics backend probe was cancelled", code="graphics_probe_cancelled"
        )
    if result.timed_out:
        raise GraphicsBackendError(
            "graphics backend probe timed out", code="graphics_probe_timeout"
        )
    if result.returncode != 0:
        _parse_probe_stdout("", result.stderr or result.stdout or "")
    report = _parse_probe_stdout(result.stdout or "", result.stderr or "")
    selected = report["selected"]
    if selected.get("hardwareEncoding") is not False:
        raise GraphicsBackendError(
            "graphics backend report has hardware encoding enabled; hardware encoding is "
            "disabled in this phase",
            code="hardware_encoding_not_disabled",
        )
    if settings.profile == "deterministic" and selected.get("kind") != "software":
        raise GraphicsBackendError(
            "deterministic profile resolved to a non-software backend",
            code="graphics_determinism_violation",
        )
    if settings.output_policy == "gpu_native":
        webgl = selected.get("webgl") if isinstance(selected.get("webgl"), dict) else {}
        if selected.get("kind") != "hardware" or not webgl.get("isWebGL2"):
            raise GraphicsBackendError(
                "gpu_native output policy requires hardware-accelerated WebGL2; "
                "software fallback is refused",
                code="gpu_native_unavailable",
            )
    if runner is None and use_cache:
        with _PROBE_LOCK:
            _PROBE_CACHE[cache_key] = report
    return report


def clear_probe_cache() -> None:
    with _PROBE_LOCK:
        _PROBE_CACHE.clear()


def graphics_cli_flags(report: dict[str, Any]) -> list[str]:
    """Return Remotion CLI flags for a resolved graphics report.

    Deterministic/no-hardware selections add no flag, preserving the historical
    command line exactly. Hardware encoding flags are never emitted.
    """
    selected = report.get("selected") or {}
    gl = selected.get("gl")
    if not gl:
        return []
    if gl not in ("angle", "swangle"):
        raise GraphicsBackendError(
            f"unsupported resolved graphics renderer: {gl!r}", code="graphics_invalid_selection"
        )
    return [f"--gl={gl}"]


def graphics_env(report: dict[str, Any]) -> dict[str, str]:
    """Per-process environment for the resolved backend (e.g. Intel Vulkan ICD)."""
    selected = report.get("selected") or {}
    raw = selected.get("env") or {}
    if not isinstance(raw, dict):
        return {}
    return {str(key): str(value) for key, value in raw.items()}


# Test hook: allow replacing the subprocess runner factory.
RunnerFactory = Callable[[], ProcessRunner]
