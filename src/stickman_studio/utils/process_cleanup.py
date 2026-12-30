"""Owned-process cleanup with bounded graceful shutdown and signal integration.

Only processes launched by this application (each in its own session/process
group on POSIX) are tracked. Cleanup never scans the system process table and
never signals a process group that this process did not create, so unrelated
Remotion, Chromium, FFmpeg, SSH or agent processes are untouched.
"""

from __future__ import annotations

import os
import signal
import subprocess
import threading
import time
from typing import Any

DEFAULT_GRACE_SECONDS = 1.0


class OwnedProcessRegistry:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._processes: dict[int, subprocess.Popen[Any]] = {}

    def register(self, process: subprocess.Popen[Any]) -> None:
        pid = getattr(process, "pid", None)
        if not isinstance(pid, int):
            return
        with self._lock:
            self._processes[pid] = process

    def unregister(self, process: subprocess.Popen[Any]) -> None:
        pid = getattr(process, "pid", None)
        if not isinstance(pid, int):
            return
        with self._lock:
            self._processes.pop(pid, None)

    def snapshot(self) -> list[subprocess.Popen[Any]]:
        with self._lock:
            return list(self._processes.values())

    def count(self) -> int:
        with self._lock:
            return len(self._processes)

    def shutdown_all(self, grace_seconds: float = DEFAULT_GRACE_SECONDS) -> list[int]:
        killed: list[int] = []
        for process in self.snapshot():
            if process.poll() is None:
                terminate_owned_process(process, grace_seconds=grace_seconds)
                killed.append(int(process.pid))
            self.unregister(process)
        return killed


_REGISTRY = OwnedProcessRegistry()
_signal_lock = threading.Lock()
_signal_installed: set[int] = set()


def owned_registry() -> OwnedProcessRegistry:
    return _REGISTRY


def _send_group_signal(process: subprocess.Popen[Any], sig: int) -> None:
    if os.name == "nt":
        command = ["taskkill", "/PID", str(process.pid), "/T"]
        if sig == signal.SIGKILL:
            command.append("/F")
        try:
            subprocess.run(
                command,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=False,
                timeout=10,
            )
        except (OSError, subprocess.SubprocessError):
            try:
                process.kill() if sig == signal.SIGKILL else process.terminate()
            except OSError:
                pass
        return
    try:
        # Only signal the process group if the child is its own group leader
        # (we launched it with start_new_session=True). Otherwise signal the
        # single owned child, never an inherited group.
        if os.getpgid(process.pid) == process.pid:
            os.killpg(process.pid, sig)
            return
    except (ProcessLookupError, PermissionError, OSError):
        pass
    try:
        if sig == signal.SIGKILL:
            process.kill()
        else:
            process.terminate()
    except OSError:
        pass


def terminate_owned_process(
    process: subprocess.Popen[Any],
    *,
    grace_seconds: float = DEFAULT_GRACE_SECONDS,
) -> None:
    """SIGTERM the owned group, wait up to grace, then SIGKILL if still alive."""
    if not isinstance(getattr(process, "pid", None), int):
        # Minimal test doubles may not expose a pid/process group.
        try:
            if process.poll() is None:
                process.terminate()
                process.wait(timeout=grace_seconds)
        except Exception:
            try:
                process.kill()
            except Exception:
                pass
        return
    if process.poll() is not None:
        # The parent already exited; still clear any surviving owned group members.
        _send_group_signal(process, signal.SIGKILL)
        return
    _send_group_signal(process, signal.SIGTERM)
    deadline = time.monotonic() + max(0.0, float(grace_seconds))
    while time.monotonic() < deadline:
        if process.poll() is not None:
            break
        time.sleep(0.02)
    # Even if the parent exited on SIGTERM, children in our owned process group
    # may ignore SIGTERM or keep pipes open. Escalate to SIGKILL on the group.
    if os.name != "nt":
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except (ProcessLookupError, PermissionError, OSError):
            pass
    elif process.poll() is None:
        _send_group_signal(process, signal.SIGKILL)
    if process.poll() is None:
        try:
            process.wait(timeout=2.0)
        except (subprocess.TimeoutExpired, OSError):
            pass


def install_signal_cleanup(
    *,
    grace_seconds: float = DEFAULT_GRACE_SECONDS,
) -> None:
    """Install SIGINT/SIGTERM handlers that clean owned child process groups.

    Chains the previous handler after cleanup. Safe to call multiple times;
    installation is skipped outside the main thread.
    """
    if threading.current_thread() is not threading.main_thread():
        return
    with _signal_lock:
        for name in ("SIGINT", "SIGTERM"):
            sig = getattr(signal, name, None)
            if sig is None or sig in _signal_installed:
                continue
            previous = signal.getsignal(sig)

            def _handler(signum: int, frame: Any, _previous: Any = previous) -> None:
                _REGISTRY.shutdown_all(grace_seconds)
                if callable(_previous) and _previous not in (
                    signal.SIG_DFL,
                    signal.SIG_IGN,
                    _handler,
                ):
                    try:
                        _previous(signum, frame)
                        return
                    except Exception:
                        pass
                if signum == getattr(signal, "SIGINT", 2):
                    raise KeyboardInterrupt
                raise SystemExit(128 + int(signum))

            try:
                signal.signal(sig, _handler)
                _signal_installed.add(sig)
            except (ValueError, OSError):
                continue


def reset_signal_cleanup_for_tests() -> None:
    with _signal_lock:
        _signal_installed.clear()
