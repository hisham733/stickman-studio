"""Thermal protection settings and Node thermal-guard bridge for Stage 6."""

from __future__ import annotations

import json
import math
import os
import subprocess
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ...utils.process_cleanup import _REGISTRY, terminate_owned_process
from ...utils.subprocess import CommandResult, ProcessRunner
from .errors import ThermalError

REPO_ROOT = Path(__file__).resolve().parents[4]
THERMAL_SCRIPT = REPO_ROOT / "remotion-entry" / "scripts" / "thermal-guard.cjs"

DEFAULT_PREFLIGHT_MAX_C = 75.0
DEFAULT_STOP_C = 90.0
DEFAULT_GPU_STOP_C = 88.0
DEFAULT_POLL_SECONDS = 0.5
DEFAULT_THERMALD_POLL_SECONDS = 2.0
DEFAULT_SENSOR_FAILURE_LIMIT = 2
VALID_MISSING_SENSOR_POLICIES = ("fail", "allow")
EVENT_PREFIX = "THERMAL_EVENT "


def _validate_number(value: Any, name: str, *, minimum: float, maximum: float) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{name} must be a finite number")
    number = float(value)
    if not math.isfinite(number) or number < minimum or number > maximum:
        raise ValueError(f"{name} must be between {minimum} and {maximum}")
    return number


@dataclass(frozen=True)
class ThermalSettings:
    """Application-level thermal protection configuration.

    Defaults are intentionally conservative for the Dell Precision 5520 /
    Xeon E3-1505M host characterized during Stage 7.3 thermal diagnostics:
    preflight below 75 C, stop at 90 C (before the ~90 C active trip point).
    """

    enabled: bool = True
    preflight_max_c: float = DEFAULT_PREFLIGHT_MAX_C
    stop_c: float = DEFAULT_STOP_C
    gpu_stop_c: float = DEFAULT_GPU_STOP_C
    poll_seconds: float = DEFAULT_POLL_SECONDS
    monitor_gpu: bool = False
    cpu_sensor_path: Path | None = None
    gpu_sensor_path: Path | None = None
    missing_sensor_policy: str = "fail"
    sensor_failure_limit: int = DEFAULT_SENSOR_FAILURE_LIMIT
    thermald_enabled: bool = True
    thermald_poll_seconds: float = DEFAULT_THERMALD_POLL_SECONDS

    def __post_init__(self) -> None:
        if not isinstance(self.enabled, bool):
            raise ValueError("thermal enabled must be a boolean")
        if not isinstance(self.monitor_gpu, bool):
            raise ValueError("monitor_gpu must be a boolean")
        if not isinstance(self.thermald_enabled, bool):
            raise ValueError("thermald_enabled must be a boolean")
        preflight = _validate_number(
            self.preflight_max_c, "preflight_max_c", minimum=0.01, maximum=150.0
        )
        stop = _validate_number(self.stop_c, "stop_c", minimum=0.01, maximum=150.0)
        gpu_stop = _validate_number(
            self.gpu_stop_c, "gpu_stop_c", minimum=0.01, maximum=150.0
        )
        if preflight >= stop:
            raise ValueError("preflight_max_c must be lower than stop_c")
        if preflight >= gpu_stop:
            raise ValueError("preflight_max_c must be lower than gpu_stop_c")
        poll = _validate_number(self.poll_seconds, "poll_seconds", minimum=0.01, maximum=60.0)
        thermald_poll = _validate_number(
            self.thermald_poll_seconds, "thermald_poll_seconds", minimum=0.05, maximum=300.0
        )
        if isinstance(self.sensor_failure_limit, bool) or not isinstance(
            self.sensor_failure_limit, int
        ):
            raise ValueError("sensor_failure_limit must be a positive integer")
        if self.sensor_failure_limit < 1:
            raise ValueError("sensor_failure_limit must be a positive integer")
        if self.missing_sensor_policy not in VALID_MISSING_SENSOR_POLICIES:
            raise ValueError(
                "missing_sensor_policy must be one of "
                f"{VALID_MISSING_SENSOR_POLICIES}; got {self.missing_sensor_policy!r}"
            )
        cpu_path = Path(self.cpu_sensor_path).expanduser() if self.cpu_sensor_path else None
        gpu_path = Path(self.gpu_sensor_path).expanduser() if self.gpu_sensor_path else None
        object.__setattr__(self, "preflight_max_c", preflight)
        object.__setattr__(self, "stop_c", stop)
        object.__setattr__(self, "gpu_stop_c", gpu_stop)
        object.__setattr__(self, "poll_seconds", poll)
        object.__setattr__(self, "thermald_poll_seconds", thermald_poll)
        object.__setattr__(self, "cpu_sensor_path", cpu_path)
        object.__setattr__(self, "gpu_sensor_path", gpu_path)

    def to_dict(self) -> dict[str, Any]:
        return {
            "enabled": self.enabled,
            "preflight_max_c": self.preflight_max_c,
            "stop_c": self.stop_c,
            "gpu_stop_c": self.gpu_stop_c,
            "poll_seconds": self.poll_seconds,
            "monitor_gpu": self.monitor_gpu,
            "cpu_sensor_path": str(self.cpu_sensor_path) if self.cpu_sensor_path else None,
            "gpu_sensor_path": str(self.gpu_sensor_path) if self.gpu_sensor_path else None,
            "missing_sensor_policy": self.missing_sensor_policy,
            "sensor_failure_limit": self.sensor_failure_limit,
            "thermald_enabled": self.thermald_enabled,
            "thermald_poll_seconds": self.thermald_poll_seconds,
        }


def disabled_thermal_report(settings: ThermalSettings) -> dict[str, Any]:
    return {
        "schema_version": "1.0",
        "enabled": False,
        "status": "disabled",
        "ok": True,
        "mode": "disabled",
        "code": None,
        "message": "thermal protection is disabled by configuration",
        "thresholds": {
            "preflight_max_c": settings.preflight_max_c,
            "stop_c": settings.stop_c,
            "gpu_stop_c": settings.gpu_stop_c,
        },
        "settings": settings.to_dict(),
        "sensors": None,
        "sample": None,
        "thermald": None,
        "abort_reason": None,
        "abort": None,
        "warnings": [],
        "samples": 0,
        "failed_samples": 0,
        "start_temp_c": None,
        "max_temp_c": None,
        "end_temp_c": None,
        "monitoring_overhead_ms": 0.0,
        "max_sample_ms": 0.0,
        "monitoring_seconds": 0.0,
        "started_at": None,
        "ended_at": None,
    }


def _settings_cli_args(settings: ThermalSettings) -> list[str]:
    args = [
        f"--preflight-max-c={settings.preflight_max_c}",
        f"--stop-c={settings.stop_c}",
        f"--gpu-stop-c={settings.gpu_stop_c}",
        f"--poll-seconds={settings.poll_seconds}",
        f"--monitor-gpu={'true' if settings.monitor_gpu else 'false'}",
        f"--missing-sensor-policy={settings.missing_sensor_policy}",
        f"--sensor-failure-limit={settings.sensor_failure_limit}",
        f"--thermald-poll-seconds={settings.thermald_poll_seconds}",
        f"--thermald={'true' if settings.thermald_enabled else 'false'}",
    ]
    if settings.cpu_sensor_path is not None:
        args.append(f"--cpu-sensor={settings.cpu_sensor_path}")
    if settings.gpu_sensor_path is not None:
        args.append(f"--gpu-sensor={settings.gpu_sensor_path}")
    return args


def thermal_watch_command(
    settings: ThermalSettings,
    *,
    node_binary: str = "node",
    script_path: Path = THERMAL_SCRIPT,
) -> list[str]:
    return [
        node_binary,
        str(script_path),
        "watch",
        *_settings_cli_args(settings),
    ]


def thermal_preflight_command(
    settings: ThermalSettings,
    *,
    node_binary: str = "node",
    script_path: Path = THERMAL_SCRIPT,
) -> list[str]:
    return [
        node_binary,
        str(script_path),
        "preflight",
        *_settings_cli_args(settings),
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


def _error_from_payload(payload: dict[str, Any] | None, fallback: str) -> ThermalError:
    code = "thermal_monitor_failed"
    message = fallback
    report = None
    if payload:
        code = str(payload.get("code") or code)
        message = str(payload.get("error") or payload.get("message") or message)
        if isinstance(payload.get("thermal"), dict):
            report = payload["thermal"]
        elif payload.get("schema_version"):
            report = payload
    return ThermalError(message, code=code, report=report)


def preflight_thermal(
    settings: ThermalSettings,
    *,
    node_binary: str = "node",
    script_path: Path = THERMAL_SCRIPT,
    runner: ProcessRunner | None = None,
    timeout: float = 15.0,
) -> dict[str, Any]:
    if not settings.enabled:
        return disabled_thermal_report(settings)
    command = thermal_preflight_command(settings, node_binary=node_binary, script_path=script_path)
    active_runner = runner or ProcessRunner()
    try:
        result: CommandResult = active_runner.run(command, timeout=timeout)
    except OSError as exc:
        raise ThermalError(
            f"thermal preflight could not start: {exc}", code="thermal_monitor_failed"
        ) from exc
    if result.timed_out:
        raise ThermalError("thermal preflight timed out", code="thermal_monitor_failed")
    if result.cancelled:
        raise ThermalError("thermal preflight was cancelled", code="thermal_monitor_failed")
    report = _last_json_object(result.stdout or "")
    if report is None:
        error_payload = _last_json_object(result.stderr or "")
        raise _error_from_payload(
            error_payload,
            "thermal preflight failed without a report: "
            f"{(result.stderr or result.stdout or '').strip()[-800:]}",
        )
    if result.returncode not in (0, 2) or not report.get("ok"):
        raise _error_from_payload(
            {
                "code": report.get("code") or "thermal_preflight_rejected",
                "error": report.get("message") or "thermal preflight rejected",
                "thermal": report,
            },
            "thermal preflight rejected",
        )
    return report


class ThermalWatcher:
    """Runs the centralized Node thermal guard as a monitored child process."""

    def __init__(
        self,
        settings: ThermalSettings,
        *,
        node_binary: str = "node",
        script_path: Path = THERMAL_SCRIPT,
        on_abort: Any = None,
    ) -> None:
        self.settings = settings
        self.node_binary = node_binary
        self.script_path = script_path
        self.on_abort = on_abort
        self.command = thermal_watch_command(
            settings, node_binary=node_binary, script_path=script_path
        )
        self._proc: subprocess.Popen[str] | None = None
        self._reader: threading.Thread | None = None
        self._stderr_reader: threading.Thread | None = None
        self._lock = threading.Lock()
        self._started_event = threading.Event()
        self._abort_event = threading.Event()
        self._final_event = threading.Event()
        self._stdout_closed = threading.Event()
        self._process_exited = threading.Event()
        self._abort_callback_called = False
        self.started_report: dict[str, Any] | None = None
        self.abort_payload: dict[str, Any] | None = None
        self.final_report: dict[str, Any] | None = None
        self.stderr_text = ""
        self._stopped = False
        self._stop_error: ThermalError | None = None
        self._returncode: int | None = None

    @property
    def aborted(self) -> bool:
        return self._abort_event.is_set() or self._abort_callback_called

    def _handle_event(self, payload: dict[str, Any]) -> None:
        event = payload.get("event")
        if event == "started":
            report = payload.get("report")
            self.started_report = report if isinstance(report, dict) else payload
            self._started_event.set()
            return
        if event == "abort":
            self.abort_payload = payload
            call = False
            with self._lock:
                if not self._abort_callback_called:
                    self._abort_callback_called = True
                    call = True
            self._abort_event.set()
            if call and self.on_abort is not None:
                try:
                    self.on_abort(payload)
                except Exception:
                    pass
            return
        if event == "final":
            report = payload.get("report")
            self.final_report = report if isinstance(report, dict) else payload
            self._final_event.set()

    def _reader_loop(self) -> None:
        proc = self._proc
        if proc is None or proc.stdout is None:
            self._stdout_closed.set()
            return
        try:
            for line in proc.stdout:
                stripped = line.strip()
                if not stripped.startswith(EVENT_PREFIX):
                    continue
                try:
                    payload = json.loads(stripped[len(EVENT_PREFIX) :])
                except json.JSONDecodeError:
                    continue
                if isinstance(payload, dict):
                    self._handle_event(payload)
        finally:
            self._stdout_closed.set()

    def _stderr_loop(self) -> None:
        proc = self._proc
        if proc is None or proc.stderr is None:
            return
        chunks: list[str] = []
        try:
            for line in proc.stderr:
                chunks.append(line)
        finally:
            self.stderr_text = "".join(chunks)[-4000:]

    def start(self, timeout: float = 15.0) -> dict[str, Any]:
        if not self.settings.enabled:
            self.final_report = disabled_thermal_report(self.settings)
            self._final_event.set()
            self._stdout_closed.set()
            self._process_exited.set()
            return self.final_report
        try:
            self._proc = subprocess.Popen(
                self.command,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                bufsize=1,
                shell=False,
                start_new_session=os.name != "nt",
            )
            _REGISTRY.register(self._proc)
        except OSError as exc:
            raise ThermalError(
                f"thermal monitor could not start: {exc}", code="thermal_monitor_failed"
            ) from exc
        self._reader = threading.Thread(target=self._reader_loop, daemon=True)
        self._reader.start()
        self._stderr_reader = threading.Thread(target=self._stderr_loop, daemon=True)
        self._stderr_reader.start()
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if self._started_event.is_set():
                return self.started_report or {}
            if self._final_event.is_set() or self._stdout_closed.is_set():
                break
            time.sleep(0.01)
        if self._started_event.is_set():
            return self.started_report or {}
        if self._final_event.is_set() and self.final_report is not None:
            report = self.final_report
            self._terminate_process()
            self._join_and_close_streams()
            self._stopped = True
            raise ThermalError(
                str(report.get("message") or "thermal preflight rejected"),
                code=str(report.get("code") or "thermal_preflight_rejected"),
                report=report,
            )
        self._terminate_process()
        self._join_and_close_streams()
        detail = self.stderr_text.strip() or (self.final_report or {}).get("message") or ""
        raise ThermalError(
            f"thermal monitor failed during startup: {detail[-800:]}",
            code="thermal_monitor_failed",
        )

    def _terminate_process(self) -> None:
        proc = self._proc
        if proc is None:
            return
        try:
            terminate_owned_process(proc, grace_seconds=2.0)
        except (OSError, subprocess.SubprocessError):
            pass
        finally:
            _REGISTRY.unregister(proc)
            self._returncode = proc.poll()

    @staticmethod
    def _safe_close_stream(stream: Any) -> None:
        """Close one parent-side pipe without leaking a destructor BrokenPipe."""
        if stream is None:
            return
        try:
            stream.close()
        except (BrokenPipeError, OSError, ValueError):
            # Closing a pipe whose child already exited can surface BrokenPipe
            # from TextIOWrapper flush. Retry once so no buffered flush is left
            # for the garbage collector to raise as an unraisable exception.
            try:
                stream.close()
            except Exception:
                pass

    def _join_and_close_streams(self) -> None:
        if self._reader is not None:
            self._reader.join(timeout=2.0)
        if self._stderr_reader is not None:
            self._stderr_reader.join(timeout=1.0)
        proc = self._proc
        if proc is None:
            return
        self._safe_close_stream(proc.stdin)
        self._safe_close_stream(proc.stdout)
        self._safe_close_stream(proc.stderr)

    def _close_stdin_after_stop_request(self, proc: subprocess.Popen[str]) -> None:
        stdin = proc.stdin
        if stdin is None:
            return
        try:
            if proc.poll() is None:
                stdin.write("stop\n")
                stdin.flush()
        except (BrokenPipeError, OSError, ValueError):
            # Child may exit between poll() and write/flush; cleanup below
            # closes the stream explicitly to avoid an unraisable destructor.
            pass
        finally:
            self._safe_close_stream(stdin)

    def stop(self, timeout: float = 5.0) -> dict[str, Any]:
        if self.final_report is not None and self._stopped:
            return self.final_report
        if self._stop_error is not None:
            raise self._stop_error
        proc = self._proc
        if proc is None:
            if self.final_report is not None:
                self._stopped = True
                return self.final_report
            self._stop_error = ThermalError(
                "thermal monitor was not started", code="thermal_monitor_failed"
            )
            raise self._stop_error
        self._close_stdin_after_stop_request(proc)
        try:
            proc.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            self._terminate_process()
        self._returncode = proc.poll()
        self._join_and_close_streams()
        self._stopped = True
        self._process_exited.set()
        if self.final_report is None:
            detail = self.stderr_text.strip()
            self._stop_error = ThermalError(
                "thermal monitor did not produce a final report"
                + (f": {detail[-800:]}" if detail else f" (exit code {self._returncode})"),
                code="thermal_monitor_failed",
            )
            raise self._stop_error
        return self.final_report


def summarize_thermal_report(report: dict[str, Any] | None) -> dict[str, Any] | None:
    if not report:
        return None
    abort_payload = report.get("abort")
    abort: dict[str, Any] = abort_payload if isinstance(abort_payload, dict) else {}
    thermald_payload = report.get("thermald")
    thermald: dict[str, Any] = thermald_payload if isinstance(thermald_payload, dict) else {}
    return {
        "enabled": report.get("enabled"),
        "status": report.get("status"),
        "ok": report.get("ok"),
        "code": report.get("code"),
        "abort_reason": report.get("abort_reason"),
        "abort_message": abort.get("message") if abort else None,
        "start_temp_c": report.get("start_temp_c"),
        "max_temp_c": report.get("max_temp_c"),
        "end_temp_c": report.get("end_temp_c"),
        "samples": report.get("samples"),
        "failed_samples": report.get("failed_samples"),
        "monitoring_overhead_ms": report.get("monitoring_overhead_ms"),
        "monitoring_seconds": report.get("monitoring_seconds"),
        "thermald_new_critical_events": thermald.get("new_critical_events"),
        "warnings": report.get("warnings") or [],
    }
