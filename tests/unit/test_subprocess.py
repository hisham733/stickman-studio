"""Unit tests for process execution, timeouts, cancellation, and process trees."""

from __future__ import annotations

import sys
import threading
import time
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.utils.subprocess import ProcessRunner

requires_linux_proc = pytest.mark.skipif(
    not Path("/proc").is_dir(),
    reason="process-tree assertions inspect Linux /proc",
)


def _process_is_live(pid: int) -> bool:
    stat_path = Path(f"/proc/{pid}/stat")
    try:
        raw = stat_path.read_text(encoding="utf-8")
    except (FileNotFoundError, ProcessLookupError):
        return False
    try:
        state = raw.rsplit(")", 1)[1].split()[0]
    except IndexError:
        return False
    return state != "Z"


def _wait_for_pid(pid_file: Path, timeout: float = 5.0) -> int:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            text = pid_file.read_text(encoding="utf-8").strip()
        except FileNotFoundError:
            text = ""
        if text.isdigit():
            return int(text)
        time.sleep(0.02)
    raise AssertionError(f"child pid file was not written: {pid_file}")


def _wait_dead(pid: int, timeout: float = 3.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if not _process_is_live(pid):
            return True
        time.sleep(0.05)
    return not _process_is_live(pid)


def _tree_command(pid_file: Path) -> list[str]:
    child_code = (
        "import os, signal, time\n"
        "signal.signal(signal.SIGTERM, signal.SIG_IGN)\n"
        f"with open({str(pid_file)!r}, 'w', encoding='utf-8') as handle:\n"
        "    handle.write(str(os.getpid()))\n"
        "time.sleep(60)\n"
    )
    parent_code = (
        "import subprocess, sys, time\n"
        f"subprocess.Popen([sys.executable, '-c', {child_code!r}])\n"
        "time.sleep(60)\n"
    )
    return [sys.executable, "-c", parent_code]


def test_run_captures_output_exit_code_env_and_cwd(tmp_path: Path) -> None:
    runner = ProcessRunner()
    result = runner.run(
        [
            sys.executable,
            "-c",
            "import os, sys; print(os.environ['STUDIO_TEST']); "
            "print('warning', file=sys.stderr); sys.exit(7)",
        ],
        cwd=tmp_path,
        env={"STUDIO_TEST": "custom-value"},
    )
    assert result.returncode == 7
    assert result.stdout == "custom-value\n"
    assert result.stderr == "warning\n"
    assert result.timed_out is False
    assert result.cancelled is False
    assert result.cwd == str(tmp_path)
    assert result.env_keys == ["STUDIO_TEST"]


def test_pre_cancelled_runner_does_not_spawn_and_reset_restores_it() -> None:
    runner = ProcessRunner()
    runner.cancel()
    blocked = runner.run([sys.executable, "-c", "print('must not run')"])
    assert blocked.returncode == -1
    assert blocked.cancelled is True
    assert blocked.timed_out is False
    assert blocked.stdout == ""
    runner.reset_cancel()
    allowed = runner.run([sys.executable, "-c", "print('ran')"])
    assert allowed.returncode == 0
    assert allowed.cancelled is False
    assert allowed.stdout == "ran\n"


def test_negative_termination_grace_is_rejected() -> None:
    with pytest.raises(ValueError, match="termination_grace_seconds"):
        ProcessRunner(termination_grace_seconds=-0.1)


@requires_linux_proc
def test_timeout_kills_process_group_including_term_ignoring_child(tmp_path: Path) -> None:
    pid_file = tmp_path / "child.pid"
    runner = ProcessRunner(termination_grace_seconds=0.2)
    started = time.monotonic()
    result = runner.run(_tree_command(pid_file), timeout=1.5)
    elapsed = time.monotonic() - started
    assert result.timed_out is True
    assert result.cancelled is False
    assert elapsed < 8.0
    child_pid = _wait_for_pid(pid_file)
    assert _wait_dead(child_pid), f"TERM-ignoring child {child_pid} survived timeout"


@requires_linux_proc
def test_cancel_kills_active_process_tree(tmp_path: Path) -> None:
    pid_file = tmp_path / "child.pid"
    runner = ProcessRunner(termination_grace_seconds=0.2)
    outcome: dict[str, Any] = {}
    errors: list[BaseException] = []

    def run_process() -> None:
        try:
            outcome["result"] = runner.run(_tree_command(pid_file), timeout=30)
        except BaseException as exc:
            errors.append(exc)

    thread = threading.Thread(target=run_process)
    thread.start()
    child_pid = _wait_for_pid(pid_file)
    time.sleep(0.1)
    started = time.monotonic()
    runner.cancel()
    thread.join(timeout=5)
    elapsed = time.monotonic() - started
    assert not thread.is_alive(), "runner did not return after cancel"
    assert not errors, f"runner raised: {errors!r}"
    result = outcome["result"]
    assert result.cancelled is True
    assert result.returncode != 0
    assert elapsed < 3.0
    assert _wait_dead(child_pid), f"child process {child_pid} survived cancellation"
    runner.reset_cancel()
    after = runner.run([sys.executable, "-c", "print('ok')"])
    assert after.cancelled is False
    assert after.returncode == 0
    assert after.stdout == "ok\n"
