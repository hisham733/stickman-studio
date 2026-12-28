"""Lightweight mocked lifecycle tests for the thermal watcher pipe cleanup."""

from __future__ import annotations

import gc
from pathlib import Path

import pytest

from stickman_studio.pipeline.production import thermal as thermal_module
from stickman_studio.pipeline.production.errors import ThermalError
from stickman_studio.pipeline.production.thermal import ThermalSettings, ThermalWatcher


class _FakeStream:
    def __init__(self, lines: list[str] | None = None, *, close_broken: bool = False) -> None:
        self._lines = iter(lines or [])
        self.closed = False
        self.close_calls = 0
        self.close_broken = close_broken
        self._close_raised = False

    def __iter__(self) -> _FakeStream:
        return self

    def __next__(self) -> str:
        return next(self._lines)

    def write(self, text: str) -> int:
        if self.close_broken:
            raise BrokenPipeError("child closed stdin")
        return len(text)

    def flush(self) -> None:
        if self.close_broken:
            raise BrokenPipeError("child closed stdin")

    def close(self) -> None:
        self.close_calls += 1
        if self.close_broken and not self._close_raised:
            self._close_raised = True
            raise BrokenPipeError("child closed stdin")
        self.closed = True


class _FakeProc:
    def __init__(self, *, lines: list[str], close_broken: bool, never_exits: bool = False) -> None:
        self.stdin = _FakeStream(close_broken=close_broken)
        self.stdout = _FakeStream(lines)
        self.stderr = _FakeStream([])
        self.returncode: int | None = None
        self.never_exits = never_exits
        self.wait_calls = 0
        self.terminated = False
        self.killed = False

    def poll(self) -> int | None:
        return None if self.never_exits else self.returncode

    def wait(self, timeout: float | None = None) -> int:
        self.wait_calls += 1
        if self.never_exits:
            raise TimeoutError
        self.returncode = 7
        return 7

    def terminate(self) -> None:
        self.terminated = True
        self.returncode = 7

    def kill(self) -> None:
        self.killed = True
        self.returncode = 9


def _started_line() -> str:
    return (
        'THERMAL_EVENT {"event":"started","report":{"status":"ok",'
        '"sensors":{"cpu":{"available":true}},"sample":{"cpu_c":40}}}\n'
    )


@pytest.mark.filterwarnings("error::pytest.PytestUnraisableExceptionWarning")
def test_thermal_watcher_closes_pipes_on_broken_stdin_without_unraisable(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    close_broken = True
    proc = _FakeProc(lines=[_started_line()], close_broken=close_broken)
    monkeypatch.setattr(thermal_module.subprocess, "Popen", lambda *a, **k: proc)
    settings = ThermalSettings(
        cpu_sensor_path=tmp_path / "unused-sensor",
        thermald_enabled=False,
        poll_seconds=0.05,
    )
    watcher = ThermalWatcher(settings)
    started = watcher.start(timeout=1.0)
    assert started["status"] == "ok"
    with pytest.raises(ThermalError) as excinfo:
        watcher.stop(timeout=0.5)
    assert excinfo.value.code == "thermal_monitor_failed"
    # stdin is explicitly closed even after BrokenPipe from write/flush/close;
    # stdout/stderr are closed after reader-thread join.
    assert proc.stdin.close_calls >= 1
    assert proc.stdout.closed is True
    assert proc.stderr.closed is True
    del watcher
    gc.collect()


@pytest.mark.filterwarnings("error::pytest.PytestUnraisableExceptionWarning")
def test_thermal_watcher_cleans_up_pipes_after_startup_timeout(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    proc = _FakeProc(lines=[], close_broken=True, never_exits=True)
    monkeypatch.setattr(thermal_module.subprocess, "Popen", lambda *a, **k: proc)
    settings = ThermalSettings(thermald_enabled=False, poll_seconds=0.05)
    watcher = ThermalWatcher(settings)
    with pytest.raises(ThermalError) as excinfo:
        watcher.start(timeout=0.05)
    assert excinfo.value.code == "thermal_monitor_failed"
    assert proc.terminated is True
    assert proc.stdin.close_calls >= 1
    assert proc.stdout.closed is True
    assert proc.stderr.closed is True
    del watcher
    gc.collect()
