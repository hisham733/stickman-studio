"""Owned process-tree cleanup, graceful escalation and signal-handler tests."""

from __future__ import annotations

import os
import signal
import subprocess
import sys
import time
from pathlib import Path

import pytest

from stickman_studio.utils.process_cleanup import (
    OwnedProcessRegistry,
    install_signal_cleanup,
    owned_registry,
    reset_signal_cleanup_for_tests,
    terminate_owned_process,
)

pytestmark = pytest.mark.skipif(os.name == "nt", reason="POSIX process-group test")


def _alive(pid: int) -> bool:
    stat = Path(f"/proc/{pid}/stat")
    try:
        raw = stat.read_text(encoding="utf-8")
    except (FileNotFoundError, ProcessLookupError):
        return False
    try:
        return raw.rsplit(")", 1)[1].split()[0] != "Z"
    except IndexError:
        return False


def _wait_dead(pid: int, timeout: float = 3.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if not _alive(pid):
            return True
        time.sleep(0.03)
    return not _alive(pid)


def _spawn_tree(tmp_path: Path) -> tuple[subprocess.Popen[str], int]:
    pid_file = tmp_path / "child.pid"
    child_code = (
        "import os, signal, time\n"
        "signal.signal(signal.SIGTERM, signal.SIG_IGN)\n"
        f"open({str(pid_file)!r}, 'w').write(str(os.getpid()))\n"
        "time.sleep(60)\n"
    )
    parent_code = (
        "import subprocess, sys, time\n"
        f"subprocess.Popen([sys.executable, '-c', {child_code!r}])\n"
        "time.sleep(60)\n"
    )
    process = subprocess.Popen(
        [sys.executable, "-c", parent_code],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        text=True,
        start_new_session=True,
    )
    deadline = time.monotonic() + 5.0
    while time.monotonic() < deadline:
        if pid_file.is_file() and pid_file.read_text().strip().isdigit():
            return process, int(pid_file.read_text().strip())
        time.sleep(0.02)
    process.kill()
    raise AssertionError("dummy child tree did not start")


def test_terminate_owned_process_escalates_to_kill_after_grace(tmp_path: Path) -> None:
    process, child_pid = _spawn_tree(tmp_path)
    try:
        started = time.monotonic()
        terminate_owned_process(process, grace_seconds=0.2)
        elapsed = time.monotonic() - started
        assert elapsed < 3.0
        assert _wait_dead(child_pid)
        assert process.poll() is not None
    finally:
        if process.poll() is None:
            process.kill()


def test_registry_shutdown_only_touches_owned_process_groups(tmp_path: Path) -> None:
    unrelated = subprocess.Popen(
        [sys.executable, "-c", "import time; time.sleep(30)"],
        start_new_session=True,
    )
    process, child_pid = _spawn_tree(tmp_path)
    registry = OwnedProcessRegistry()
    registry.register(process)
    try:
        killed = registry.shutdown_all(grace_seconds=0.15)
        assert process.pid in killed
        assert _wait_dead(child_pid)
        assert registry.count() == 0
        # Unrelated process in its own session must remain alive.
        assert unrelated.poll() is None
        assert _alive(unrelated.pid)
    finally:
        if unrelated.poll() is None:
            terminate_owned_process(unrelated, grace_seconds=0.1)
        if process.poll() is None:
            process.kill()


def test_signal_handler_cleans_up_owned_children(tmp_path: Path) -> None:
    previous_sigterm = signal.getsignal(signal.SIGTERM)
    previous_sigint = signal.getsignal(signal.SIGINT)
    reset_signal_cleanup_for_tests()
    install_signal_cleanup(grace_seconds=0.15)
    process, child_pid = _spawn_tree(tmp_path)
    owned_registry().register(process)
    handler = signal.getsignal(signal.SIGTERM)
    assert callable(handler)
    try:
        with pytest.raises(SystemExit) as excinfo:
            handler(signal.SIGTERM, None)  # type: ignore[misc]
        assert excinfo.value.code == 128 + int(signal.SIGTERM)
        assert _wait_dead(child_pid)
    finally:
        if process.poll() is None:
            process.kill()
        signal.signal(signal.SIGTERM, previous_sigterm)
        signal.signal(signal.SIGINT, previous_sigint)
        reset_signal_cleanup_for_tests()
