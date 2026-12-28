"""Stage 3 concurrency profiles and thermal protection (mock-only tests)."""

from __future__ import annotations

import json
import threading
from pathlib import Path
from typing import Any

import pytest
from PIL import Image

from stickman_studio.pipeline.manifest import load_manifest
from stickman_studio.pipeline.production.errors import ThermalError
from stickman_studio.pipeline.production.thermal import ThermalSettings
from stickman_studio.pipeline.stills import supervisor as supervisor_module
from stickman_studio.pipeline.stills.models import (
    BatchStillsRequest,
    BrowserIdentity,
    StillDependencyFingerprint,
    StillJob,
    StillsConfig,
    StillSelection,
    StillsPlan,
    ToolchainFingerprint,
)
from stickman_studio.pipeline.stills.renderer import (
    ImageInspection,
    RenderAttemptResult,
)
from stickman_studio.pipeline.stills.supervisor import (
    StillsSupervisor,
    StillsSupervisorError,
)
from stickman_studio.utils.subprocess import CommandResult

ROOT = Path(__file__).resolve().parents[2]
SMALL = ROOT / "tests" / "fixtures" / "stills" / "small-production.json"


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
        "node_binary": "node",
        "max_workers": 1,
        "timeout_seconds": 1.0,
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
    monkeypatch.setattr(supervisor_module, "inspect_toolchain", lambda config: toolchain)


def _save_image(job: StillJob, output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    pillow_format = {"png": "PNG", "jpeg": "JPEG", "webp": "WEBP"}[job.image_format]
    Image.new("RGB", (job.expected_width, job.expected_height), (10, 40, 90)).save(
        output_path, format=pillow_format
    )


def _ok_result(job: StillJob) -> RenderAttemptResult:
    return RenderAttemptResult(
        command=("fake",),
        result=CommandResult(command=["fake"], returncode=0),
        kind="ok",
        error=None,
        inspection=ImageInspection(
            image_format=job.image_format,
            width=job.expected_width,
            height=job.expected_height,
            size_bytes=1,
        ),
    )


def _cancelled_result() -> RenderAttemptResult:
    return RenderAttemptResult(
        command=("fake",),
        result=CommandResult(command=["fake"], returncode=-15, cancelled=True),
        kind="cancelled",
        error="cancelled",
        inspection=None,
    )


def _decision(selected: int, profile: str) -> dict[str, Any]:
    return {
        "schema_version": "1.0",
        "ok": True,
        "action": "render",
        "requested_profile": profile,
        "requested_concurrency": selected if profile == "manual" else None,
        "selected_concurrency": selected,
        "fallback_used": False,
        "fallback_reasons": [],
        "reasons": ["fixture"],
        "selection_overhead_ms": 0.1,
        "thermal": {"decision": "headroom_ok"},
    }


class _FakeThermalWatcher:
    instances: list[_FakeThermalWatcher] = []

    def __init__(
        self,
        settings: ThermalSettings,
        *,
        node_binary: str = "node",
        script_path: Path | None = None,
        on_abort: Any = None,
    ) -> None:
        self.settings = settings
        self.node_binary = node_binary
        self.on_abort = on_abort
        self.aborted = False
        self.abort_payload: dict[str, Any] | None = None
        self.start_calls = 0
        self.stop_calls = 0
        _FakeThermalWatcher.instances.append(self)

    def start(self, timeout: float = 15.0) -> dict[str, Any]:
        self.start_calls += 1
        return {
            "schema_version": "1.0",
            "enabled": True,
            "status": "ok",
            "ok": True,
            "thresholds": {"preflight_max_c": 75.0, "stop_c": 90.0},
            "sample": {"cpu_c": 40.0, "gpu_c": None, "max_c": 40.0},
            "warnings": [],
        }

    def trigger_abort(self, payload: dict[str, Any]) -> None:
        self.aborted = True
        self.abort_payload = payload
        if self.on_abort is not None:
            self.on_abort(payload)

    def stop(self, timeout: float = 5.0) -> dict[str, Any]:
        self.stop_calls += 1
        return {
            "schema_version": "1.0",
            "enabled": True,
            "status": "aborted" if self.aborted else "ok",
            "ok": not self.aborted,
            "abort": self.abort_payload if self.aborted else None,
            "abort_reason": "cpu_temperature" if self.aborted else None,
            "max_temp_c": 91.0 if self.aborted else 40.0,
            "end_temp_c": 91.0 if self.aborted else 40.0,
        }


class _PreflightRejectWatcher(_FakeThermalWatcher):
    def start(self, timeout: float = 15.0) -> dict[str, Any]:
        report = {
            "schema_version": "1.0",
            "enabled": True,
            "status": "failed",
            "ok": False,
            "code": "thermal_preflight_rejected",
            "message": "CPU preflight too hot",
            "max_temp_c": 85.0,
        }
        raise ThermalError(
            "CPU preflight too hot", code="thermal_preflight_rejected", report=report
        )


class _TrackingRunner:
    instances: list[_TrackingRunner] = []

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        self.cancel_calls = 0
        self.cancelled_event = threading.Event()
        _TrackingRunner.instances.append(self)

    def cancel(self) -> None:
        self.cancel_calls += 1
        self.cancelled_event.set()


def _run(
    tmp_path: Path,
    config: StillsConfig,
    *,
    frames: tuple[int, ...],
) -> Any:
    request = BatchStillsRequest(
        production_path=SMALL,
        selection=StillSelection(frames=frames),
        run_dir=tmp_path / "run",
    )
    return StillsSupervisor(config, request, project_root=tmp_path).run()


def test_auto_stage3_requires_thermal_protection(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_preflight(monkeypatch)
    monkeypatch.setattr(
        supervisor_module,
        "select_concurrency",
        lambda **kwargs: (_ for _ in ()).throw(AssertionError("must not select")),
    )
    config = _config(tmp_path, concurrency_profile="auto")
    with pytest.raises(StillsSupervisorError) as excinfo:
        _run(tmp_path, config, frames=(1,))
    assert excinfo.value.code == "thermal_protection_required"
    assert not (tmp_path / "run").exists()


def test_thermal_preflight_rejection_stops_before_workers(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_preflight(monkeypatch)
    _FakeThermalWatcher.instances.clear()
    monkeypatch.setattr(supervisor_module, "ThermalWatcher", _PreflightRejectWatcher)
    calls: list[int] = []

    def fake_execute(self_renderer: Any, job: StillJob, plan: StillsPlan, **kwargs: Any):
        calls.append(job.frame)
        return _ok_result(job)

    monkeypatch.setattr(
        supervisor_module.RemotionStillRenderer, "execute", fake_execute
    )
    monkeypatch.setattr(
        supervisor_module,
        "select_concurrency",
        lambda **kwargs: (_ for _ in ()).throw(AssertionError("must not select")),
    )
    config = _config(
        tmp_path,
        max_workers=2,
        thermal=ThermalSettings(
            enabled=True,
            cpu_sensor_path=tmp_path / "cpu-temp",
            thermald_enabled=False,
        ),
    )
    with pytest.raises(StillsSupervisorError) as excinfo:
        _run(tmp_path, config, frames=(1, 5))
    assert excinfo.value.code == "thermal_preflight_rejected"
    assert excinfo.value.thermal_report is not None
    assert calls == []
    receipts_dir = tmp_path / "run" / "receipts"
    assert not receipts_dir.exists() or not any(receipts_dir.iterdir())


def test_auto_stage3_selection_writes_decision_and_defaults_to_one(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_preflight(monkeypatch)
    _FakeThermalWatcher.instances.clear()
    monkeypatch.setattr(supervisor_module, "ThermalWatcher", _FakeThermalWatcher)
    captured: list[dict[str, Any]] = []

    def fake_select(**kwargs: Any) -> dict[str, Any]:
        captured.append(kwargs)
        decision = _decision(1, "auto")
        decision["fallback_used"] = True
        decision["fallback_reasons"] = ["no_compatible_benchmark"]
        return decision

    monkeypatch.setattr(supervisor_module, "select_concurrency", fake_select)
    active = 0
    max_active = 0
    calls: list[int] = []
    lock = threading.Lock()

    def fake_execute(self_renderer: Any, job: StillJob, plan: StillsPlan, **kwargs: Any):
        nonlocal active, max_active
        with lock:
            calls.append(job.frame)
            active += 1
            max_active = max(max_active, active)
        try:
            _save_image(job, kwargs["output_path"])
            return _ok_result(job)
        finally:
            with lock:
                active -= 1

    monkeypatch.setattr(
        supervisor_module.RemotionStillRenderer, "execute", fake_execute
    )
    config = _config(
        tmp_path,
        max_workers=1,
        concurrency_profile="auto",
        concurrency_history_path=tmp_path / "empty-history.jsonl",
        thermal=ThermalSettings(
            enabled=True,
            cpu_sensor_path=tmp_path / "cpu-temp",
            thermald_enabled=False,
        ),
    )
    report = _run(tmp_path, config, frames=(1, 5, 8))
    assert report.status == "completed"
    assert max_active == 1
    assert len(calls) == 3
    assert len(captured) == 1
    call = captured[0]
    assert call["profile"] == "auto"
    assert call["manual_concurrency"] is None
    assert call["default_concurrency"] == 1
    assert call["render"]["targetId"] == "stage3-stills"
    assert call["render"]["compositionId"] == "StudioPreview"
    assert call["thermal_report"]["status"] == "ok"
    assert call["history_path"] == tmp_path / "empty-history.jsonl"
    concurrency_file = tmp_path / "run" / "reports" / "concurrency.json"
    assert concurrency_file.is_file()
    payload = json.loads(concurrency_file.read_text(encoding="utf-8"))
    assert payload["selected_concurrency"] == 1
    assert payload["fallback_reasons"] == ["no_compatible_benchmark"]
    assert report.concurrency is not None
    assert report.concurrency["selected_concurrency"] == 1
    assert report.thermal is not None
    assert report.thermal["status"] == "ok"
    assert (tmp_path / "run" / "reports" / "thermal.json").is_file()
    assert _FakeThermalWatcher.instances[0].start_calls == 1
    assert _FakeThermalWatcher.instances[0].stop_calls == 1


def test_thermal_abort_cancels_workers_preserves_completed_and_never_retries(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_preflight(monkeypatch)
    _FakeThermalWatcher.instances.clear()
    monkeypatch.setattr(supervisor_module, "ThermalWatcher", _FakeThermalWatcher)
    _TrackingRunner.instances.clear()
    monkeypatch.setattr(supervisor_module, "ProcessRunner", _TrackingRunner)
    monkeypatch.setattr(
        supervisor_module,
        "select_concurrency",
        lambda **kwargs: _decision(3, "manual"),
    )
    frame_one_done = threading.Event()
    calls: list[int] = []
    calls_lock = threading.Lock()

    def fake_execute(self_renderer: Any, job: StillJob, plan: StillsPlan, **kwargs: Any):
        with calls_lock:
            calls.append(job.frame)
        if job.frame == 1:
            _save_image(job, kwargs["output_path"])
            frame_one_done.set()
            return _ok_result(job)
        if job.frame == 5:
            assert frame_one_done.wait(timeout=3.0)
            watcher = _FakeThermalWatcher.instances[-1]
            watcher.trigger_abort(
                {"reason": "cpu_temperature", "message": "CPU temperature exceeded stop threshold"}
            )
            assert kwargs["cancel_event"].wait(timeout=2.0)
            return _cancelled_result()
        if job.frame == 8:
            assert kwargs["cancel_event"].wait(timeout=2.0)
            return _cancelled_result()
        raise AssertionError(f"unexpected job scheduled after thermal abort: {job.frame}")

    monkeypatch.setattr(
        supervisor_module.RemotionStillRenderer, "execute", fake_execute
    )
    config = _config(
        tmp_path,
        max_workers=3,
        max_retries=2,
        thermal=ThermalSettings(
            enabled=True,
            cpu_sensor_path=tmp_path / "cpu-temp",
            thermald_enabled=False,
        ),
    )
    report = _run(tmp_path, config, frames=(1, 5, 8, 9))
    assert report.status == "cancelled"
    assert report.counts == {
        "total": 4,
        "succeeded": 1,
        "cache_hit": 0,
        "adopted_existing": 0,
        "failed": 0,
        "cancelled": 3,
    }
    assert sorted(calls) == [1, 5, 8]
    assert 9 not in calls

    by_frame = {job.job.frame: job for job in report.jobs}
    completed = by_frame[1]
    assert completed.status == "succeeded"
    assert completed.output_path is not None
    assert Path(completed.output_path).is_file()
    receipt = json.loads(
        (
            Path(report.run_dir)
            / "receipts"
            / f"{completed.job.job_id}.json"
        ).read_text(encoding="utf-8")
    )
    assert receipt["status"] == "succeeded"
    assert receipt["output_sha256"] == completed.output_sha256

    for frame in (5, 8, 9):
        result = by_frame[frame]
        assert result.status == "cancelled"
        assert result.output_path is None
        assert not (
            Path(report.run_dir) / "receipts" / f"{result.job.job_id}.json"
        ).exists()

    frame_five = by_frame[5]
    assert len(frame_five.attempts) == 1, "thermal abort must never retry"
    assert frame_five.attempts[0].cancelled is True
    assert "thermal_abort" in (frame_five.error or "")
    assert by_frame[8].attempts[0].cancelled is True
    assert by_frame[9].attempts == ()

    cancelled_runners = [
        runner for runner in _TrackingRunner.instances if runner.cancel_calls >= 1
    ]
    assert len(cancelled_runners) >= 2
    assert report.manifest_path is not None
    manifest = load_manifest(Path(report.manifest_path))
    assert len(manifest.outputs) == 1
    assert report.thermal is not None
    assert report.thermal["status"] == "aborted"
    assert report.concurrency is not None
    assert report.concurrency["selected_concurrency"] == 3
    state = json.loads(
        (Path(report.run_dir) / "state" / "stills-state.json").read_text(
            encoding="utf-8"
        )
    )
    assert state["status"] == "cancelled"
    assert state["counts"]["succeeded"] == 1
    assert state["counts"]["cancelled"] == 3


def test_manual_default_without_thermal_keeps_existing_behavior(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_preflight(monkeypatch)
    _FakeThermalWatcher.instances.clear()
    monkeypatch.setattr(
        supervisor_module,
        "select_concurrency",
        lambda **kwargs: _decision(1, "manual"),
    )

    def fake_execute(self_renderer: Any, job: StillJob, plan: StillsPlan, **kwargs: Any):
        _save_image(job, kwargs["output_path"])
        return _ok_result(job)

    monkeypatch.setattr(
        supervisor_module.RemotionStillRenderer, "execute", fake_execute
    )
    report = _run(tmp_path, _config(tmp_path), frames=(1, 5))
    assert report.status == "completed"
    assert report.counts["succeeded"] == 2
    assert report.thermal is not None
    assert report.thermal["status"] == "disabled"
    assert _FakeThermalWatcher.instances == []
    assert (Path(report.run_dir) / "reports" / "concurrency.json").is_file()
