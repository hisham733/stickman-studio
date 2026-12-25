"""No-shell subprocess execution with timeout and cancellation support."""

from __future__ import annotations

import os
import subprocess
import threading
from dataclasses import dataclass, field
from pathlib import Path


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


class ProcessRunner:
    """Runs commands without a shell and lets the caller cancel the active one."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._process: subprocess.Popen[str] | None = None
        self._cancelled = False

    def cancel(self) -> None:
        with self._lock:
            self._cancelled = True
            process = self._process
        if process is not None and process.poll() is None:
            process.kill()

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
        )
        with self._lock:
            self._process = process
        timed_out = False
        try:
            stdout, stderr = process.communicate(timeout=timeout)
        except subprocess.TimeoutExpired:
            timed_out = True
            process.kill()
            stdout, stderr = process.communicate()
        finally:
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
