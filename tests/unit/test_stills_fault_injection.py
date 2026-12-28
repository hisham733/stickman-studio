"""Process-level fault injection through the real RemotionStillRenderer path."""

from __future__ import annotations

import json
import shlex
import sys
import threading
import time
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.stills import supervisor as supervisor_module
from stickman_studio.pipeline.stills.models import (
    BatchStillsReport,
    BatchStillsRequest,
    BrowserIdentity,
    StillDependencyFingerprint,
    StillsConfig,
    StillSelection,
    ToolchainFingerprint,
)
from stickman_studio.pipeline.stills.renderer import validate_still_image
from stickman_studio.pipeline.stills.supervisor import StillsSupervisor

ROOT = Path(__file__).resolve().parents[2]
SMALL = ROOT / "tests" / "fixtures" / "stills" / "small-production.json"
FAKE_RENDERER = ROOT / "tests" / "fixtures" / "stills" / "fake_still_renderer.py"


def _toolchain() -> ToolchainFingerprint:
    return ToolchainFingerprint(
        node_version="v20.19.6",
        remotion_version="4.0.534",
        remotion_cli_version="4.0.534",
        package_json_sha256="a" * 64,
        package_lock_path="/tmp/package-lock.json",
        package_lock_sha256="b" * 64,
        renderer_source_tree_sha256="c" * 64,
        browser=BrowserIdentity(status="version", version="157.0", source="managed"),
        platform_name="linux",
        machine="x86_64",
        cache_eligible=True,
        cache_disabled_reason=None,
        dependencies=StillDependencyFingerprint(
            remotion_source_tree_sha256="d" * 64,
            remotion_config_sha256="e" * 64,
            public_asset_tree_sha256="f" * 64,
            public_asset_file_count=0,
            external_composition_sources_sha256="1" * 64,
            external_composition_source_count=0,
            fonts_sha256="2" * 64,
            font_file_count=0,
            package_json_sha256="a" * 64,
            package_lock_sha256="b" * 64,
            graphics_profile="deterministic",
            graphics_output_policy="pixel_locked",
            dependency_complete=True,
        ),
    )


def _launcher(tmp_path: Path) -> Path:
    launcher = tmp_path / "fake-node"
    launcher.write_text(
        "#!/bin/sh\n"
        f"exec {shlex.quote(sys.executable)} {shlex.quote(str(FAKE_RENDERER))} \"$@\"\n",
        encoding="utf-8",
    )
    launcher.chmod(0o755)
    return launcher


def _config(tmp_path: Path, **overrides: object) -> StillsConfig:
    cli = tmp_path / "fake-cli.js"
    entry = tmp_path / "entry" / "src" / "index.ts"
    entry.parent.mkdir(parents=True, exist_ok=True)
    cli.write_text("// fake cli\n", encoding="utf-8")
    entry.write_text("// fake entry\n", encoding="utf-8")
    values: dict[str, object] = {
        "remotion_cli": cli,
        "remotion_entry": entry,
        "remotion_entry_root": tmp_path / "entry",
        "node_binary": str(_launcher(tmp_path)),
        "max_workers": 1,
        "timeout_seconds": 3.0,
        "max_retries": 0,
        "retry_backoff_seconds": 0.0,
        "termination_grace_seconds": 0.2,
        "cache_dir": tmp_path / "cache",
        "protected_roots": (),
    }
    values.update(overrides)
    return StillsConfig(**values)  # type: ignore[arg-type]


def _patch_preflight(monkeypatch: Any) -> None:
    toolchain = _toolchain()
    monkeypatch.setattr(
        supervisor_module,
        "probe_still_image_formats",
        lambda config: ("png", "jpeg", "webp", "pdf"),
    )
    monkeypatch.setattr(
        supervisor_module,
        "inspect_toolchain",
        lambda config: toolchain,
    )


def _run(
    tmp_path: Path,
    *,
    frames: tuple[int, ...] = (1, 5),
    config: StillsConfig | None = None,
    run_name: str = "run",
    cancel_event: threading.Event | None = None,
) -> BatchStillsReport:
    request = BatchStillsRequest(
        production_path=SMALL,
        selection=StillSelection(frames=frames),
        run_dir=tmp_path / run_name,
    )
    return StillsSupervisor(
        config or _config(tmp_path),
        request,
        project_root=tmp_path,
        cancel_event=cancel_event,
    ).run()


def test_real_renderer_process_success_creates_validated_stills(
    tmp_path: Path, monkeypatch: Any
) -> None:
    monkeypatch.setenv("STILLS_FAKE_MODE", "success")
    _patch_preflight(monkeypatch)
    report = _run(tmp_path)
    assert report.status == "completed"
    assert report.counts["succeeded"] == 2
    for result in report.jobs:
        assert result.status == "succeeded"
        assert len(result.attempts) == 1
        assert result.attempts[0].status == "ok"
        assert result.attempts[0].timed_out is False
        assert result.attempts[0].cancelled is False
        output = Path(result.output_path)  # type: ignore[arg-type]
        inspection = validate_still_image(
            output, expected_format="png", expected_width=64, expected_height=96
        )
        assert inspection.size_bytes == output.stat().st_size


def test_process_retries_fail_first_until_success(
    tmp_path: Path, monkeypatch: Any
) -> None:
    state = tmp_path / "attempt-count.txt"
    monkeypatch.setenv("STILLS_FAKE_MODE", "fail-first")
    monkeypatch.setenv("STILLS_FAKE_STATE", str(state))
    monkeypatch.setenv("STILLS_FAKE_FAIL_COUNT", "2")
    _patch_preflight(monkeypatch)
    report = _run(
        tmp_path,
        frames=(1,),
        config=_config(
            tmp_path, max_retries=2, retry_backoff_seconds=0.01
        ),
    )
    assert report.status == "completed"
    result = report.jobs[0]
    assert result.status == "succeeded"
    assert [attempt.status for attempt in result.attempts] == [
        "nonzero",
        "nonzero",
        "ok",
    ]
    assert [attempt.returncode for attempt in result.attempts] == [4, 4, 0]
    assert state.read_text(encoding="utf-8") == "3"
    timing = json.loads(Path(report.timing_json_path).read_text(encoding="utf-8"))
    assert timing["summary"]["retry_count"] == 2


@pytest.mark.parametrize(
    ("mode", "expected_status"),
    [
        ("nonzero", "nonzero"),
        ("missing", "missing"),
        ("corrupt", "invalid"),
    ],
)
def test_process_failure_modes_fail_job_without_publishing_output(
    tmp_path: Path,
    monkeypatch: Any,
    mode: str,
    expected_status: str,
) -> None:
    monkeypatch.setenv("STILLS_FAKE_MODE", mode)
    _patch_preflight(monkeypatch)
    report = _run(tmp_path, frames=(1,))
    assert report.status == "completed_with_failures"
    result = report.jobs[0]
    assert result.status == "failed"
    assert result.output_path is None
    assert result.output_sha256 is None
    assert [attempt.status for attempt in result.attempts] == [expected_status]
    assert result.error is not None
    assert list((Path(report.run_dir) / "stills").rglob("*")) == []


def test_wrong_dimensions_are_retried_and_never_cached_or_published(
    tmp_path: Path, monkeypatch: Any
) -> None:
    monkeypatch.setenv("STILLS_FAKE_MODE", "invalid-dims")
    _patch_preflight(monkeypatch)
    report = _run(
        tmp_path,
        frames=(1,),
        config=_config(tmp_path, max_retries=1, retry_backoff_seconds=0.01),
    )
    assert report.status == "completed_with_failures"
    result = report.jobs[0]
    assert result.status == "failed"
    assert [attempt.status for attempt in result.attempts] == ["invalid", "invalid"]
    assert result.error is not None and "64x96" in result.error
    assert result.output_path is None
    cache_entries = tmp_path / "cache" / "entries"
    assert not cache_entries.exists() or list(cache_entries.rglob("manifest.json")) == []


def test_process_timeout_is_classified_and_cleaned_up(
    tmp_path: Path, monkeypatch: Any
) -> None:
    monkeypatch.setenv("STILLS_FAKE_MODE", "timeout")
    _patch_preflight(monkeypatch)
    started = time.monotonic()
    report = _run(
        tmp_path,
        frames=(1,),
        config=_config(
            tmp_path,
            timeout_seconds=0.25,
            termination_grace_seconds=0.15,
            max_retries=0,
        ),
    )
    elapsed = time.monotonic() - started
    assert elapsed < 4.0
    assert report.status == "completed_with_failures"
    result = report.jobs[0]
    assert result.status == "failed"
    assert result.attempts[0].status == "timeout"
    assert result.attempts[0].timed_out is True
    assert result.attempts[0].cancelled is False
    assert result.output_path is None
    assert list((Path(report.run_dir) / "tmp").iterdir()) == []


def test_real_process_cancellation_stops_active_renderer_and_queued_jobs(
    tmp_path: Path, monkeypatch: Any
) -> None:
    pid_log = tmp_path / "pids.log"
    monkeypatch.setenv("STILLS_FAKE_MODE", "cancel-sleep")
    monkeypatch.setenv("STILLS_FAKE_PID_LOG", str(pid_log))
    _patch_preflight(monkeypatch)
    external_cancel = threading.Event()

    def trigger_when_running() -> None:
        deadline = time.monotonic() + 5.0
        while time.monotonic() < deadline:
            if pid_log.is_file() and pid_log.read_text(encoding="utf-8").strip():
                external_cancel.set()
                return
            time.sleep(0.01)
        external_cancel.set()

    trigger = threading.Thread(target=trigger_when_running, daemon=True)
    trigger.start()
    started = time.monotonic()
    report = _run(
        tmp_path,
        frames=(1, 5),
        config=_config(tmp_path, timeout_seconds=20.0, max_retries=2),
        cancel_event=external_cancel,
    )
    elapsed = time.monotonic() - started
    trigger.join(timeout=2.0)
    assert elapsed < 5.0
    assert report.status == "cancelled"
    assert report.jobs[0].status == "cancelled"
    assert report.jobs[1].status == "cancelled"
    assert report.jobs[0].attempts[0].status == "cancelled"
    assert report.jobs[0].attempts[0].cancelled is True
    assert report.jobs[1].attempts == ()
    assert pid_log.read_text(encoding="utf-8").strip().isdigit()
    assert list((Path(report.run_dir) / "tmp").iterdir()) == []
