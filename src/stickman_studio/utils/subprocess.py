"""No-shell subprocess execution with timeout and cancellation support."""

from __future__ import annotations

import os
import signal
import subprocess
import threading
from dataclasses import dataclass, field
from pathlib import Path

from .process_cleanup import (
    DEFAULT_GRACE_SECONDS,
    _REGISTRY,
    terminate_owned_process,
)


@dataclass
class CommandResult:
    command: list[str]
    returncode: int
    stdout: str = ""
    stderr: str = ""
    timed_out: bool = False
    cancelled: bool = False
    cwd: str | None = None
    env_keys: list[str] = field(default_factory=list)


def _creationflags() -> int:
    if os.name == "nt":
        return int(getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0))
    return 0


def _taskkill(process: subprocess.Popen[str], *, force: bool) -> None:
    command = ["taskkill", "/PID", str(process.pid), "/T"]
    if force:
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
        if force:
            process.kill()
        else:
            process.terminate()


def _signal_process_tree(process: subprocess.Popen[str], *, force: bool) -> None:
    if force:
        terminate_owned_process(process, grace_seconds=0.0)
        return
    terminate_owned_process(process, grace_seconds=DEFAULT_GRACE_SECONDS)


class ProcessRunner:
    """Runs commands without a shell and lets the caller cancel the active one."""

    def __init__(self, *, termination_grace_seconds: float = 1.0) -> None:
        if termination_grace_seconds < 0:
            raise ValueError("termination_grace_seconds must be >= 0")
        self._termination_grace_seconds = termination_grace_seconds
        self._lock = threading.Lock()
        self._process: subprocess.Popen[str] | None = None
        self._cancelled = False

    def cancel(self) -> None:
        with self._lock:
            self._cancelled = True
            process = self._process
        if process is not None:
            terminate_owned_process(
                process, grace_seconds=self._termination_grace_seconds
            )

    def reset_cancel(self) -> None:
        with self._lock:
            self._cancelled = False

    def run(
        self,
        command: list[str],
        *,
        cwd: Path | None = None,
        env: dict[str, str] | None = None,
        timeout: float | None = None,
    ) -> CommandResult:
        full_env = os.environ.copy()
        if env:
            full_env.update(env)
        with self._lock:
            if self._cancelled:
                return CommandResult(
                    command=list(command),
                    returncode=-1,
                    cancelled=True,
                    cwd=str(cwd) if cwd else None,
                    env_keys=sorted((env or {}).keys()),
                )
        process = subprocess.Popen(
            command,
            cwd=str(cwd) if cwd else None,
            env=full_env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            shell=False,
            start_new_session=os.name != "nt",
            creationflags=_creationflags(),
        )
        _REGISTRY.register(process)
        with self._lock:
            self._process = process
            cancel_requested = self._cancelled
        if cancel_requested:
            terminate_owned_process(
                process, grace_seconds=self._termination_grace_seconds
            )
        timed_out = False
        try:
            stdout, stderr = process.communicate(timeout=timeout)
        except subprocess.TimeoutExpired:
            timed_out = True
            terminate_owned_process(
                process, grace_seconds=self._termination_grace_seconds
            )
            try:
                stdout, stderr = process.communicate(timeout=1.0)
            except subprocess.TimeoutExpired:
                terminate_owned_process(process, grace_seconds=0.0)
                stdout, stderr = process.communicate()
        except BaseException:
            terminate_owned_process(
                process, grace_seconds=self._termination_grace_seconds
            )
            raise
        finally:
            _REGISTRY.unregister(process)
            with self._lock:
                self._process = None
                cancelled = self._cancelled
        return CommandResult(
            command=list(command),
            returncode=process.returncode,
            stdout=stdout or "",
            stderr=stderr or "",
            timed_out=timed_out,
            cancelled=cancelled,
            cwd=str(cwd) if cwd else None,
            env_keys=sorted((env or {}).keys()),
        )
