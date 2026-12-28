"""Mock-only tests for the opt-in Stage 3 one-browser batch still path."""

from __future__ import annotations

import json
import threading
import time
from pathlib import Path
from typing import Any

from PIL import Image

from stickman_studio.pipeline.production.thermal import ThermalSettings
from stickman_studio.pipeline.stills import supervisor as supervisor_module
from stickman_studio.pipeline.stills.batch_renderer import (
    BatchJobOutcome,
    BatchRenderOutcome,
    BatchStillRenderer,
)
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
from stickman_studio.pipeline.stills.planner import materialize_jobs, prepare_production
from stickman_studio.pipeline.stills.supervisor import StillsSupervisor
from stickman_studio.utils.subprocess import CommandResult, ProcessRunner

ROOT = Path(__file__).resolve().parents[2]
SMALL = ROOT / "tests" / "fixtures" / "stills" / "small-production.json"


def _dependencies() -> StillDependencyFingerprint:
    return StillDependencyFingerprint(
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
    )


def _toolchain(*, cache_eligible: bool = True) -> ToolchainFingerprint:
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
        cache_eligible=cache_eligible,
        cache_disabled_reason=(
            None if cache_eligible else "browser identity is unknown"
        ),
        dependencies=_dependencies(),
    )


def _config(tmp_path: Path, **overrides: Any) -> StillsConfig:
    cli = tmp_path / "fake-cli.js"
    entry = tmp_path / "entry" / "src" / "index.ts"
    entry.parent.mkdir(parents=True, exist_ok=True)
    cli.write_text("// fake cli\n", encoding="utf-8")
    entry.write_text("// fake entry\n", encoding="utf-8")
    values: dict[str, Any] = {
        "remotion_cli": cli,
        "remotion_entry": entry,
        "remotion_entry_root": tmp_path / "entry",
        "node_binary": "node",
        "max_workers": 1,
        "timeout_seconds": 2.0,
        "max_retries": 0,
        "retry_backoff_seconds": 0.0,
        "termination_grace_seconds": 0.2,
        "cache_dir": tmp_path / "cache",
        "protected_roots": (),
        "batch_stills": True,
    }
    values.update(overrides)
    return StillsConfig(**values)


def _patch_preflight(monkeypatch: Any, toolchain: ToolchainFingerprint) -> None:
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


def _save_image(job: StillJob, output_path: Path) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    pillow_format = {"png": "PNG", "jpeg": "JPEG", "webp": "WEBP"}[job.image_format]
    color = ((job.frame * 31) % 256, 40, 90)
    Image.new("RGB", (job.expected_width, job.expected_height), color).save(
        output_path, format=pillow_format
    )


class FakeBatchController:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.calls: list[dict[str, Any]] = []
        self.fail_counts: dict[int, int] = {}
        self.seen: dict[int, int] = {}
        self.cancel_wait = False
        self.started = threading.Event()
        self.invalid_frames: set[int] = set()
        self.thermal_abort_on_frame: int | None = None
        self.thermal_watcher: Any = None

    def install(self, monkeypatch: Any) -> None:
        controller = self

        def fake_execute_batch(
            self_renderer: BatchStillRenderer,
            jobs: tuple[StillJob, ...],
            plan: StillsPlan,
            *,
            props_path: Path,
            output_paths: dict[str, Path],
            input_path: Path,
            runner: Any,
            cancel_event: threading.Event,
            frame_concurrency: int = 1,
            timeout_seconds: float | None = None,
        ) -> BatchRenderOutcome:
            assert props_path.is_file()
            payload = self_renderer.build_input_payload(
                jobs,
                plan,
                props_path=props_path,
                output_paths=output_paths,
                frame_concurrency=frame_concurrency,
            )
            input_path.parent.mkdir(parents=True, exist_ok=True)
            input_path.write_text(json.dumps(payload), encoding="utf-8")
            with controller.lock:
                controller.calls.append(
                    {
                        "frames": [job.frame for job in jobs],
                        "job_ids": [job.job_id for job in jobs],
                        "frame_concurrency": frame_concurrency,
                        "payload": payload,
                    }
                )
                for job in jobs:
                    controller.seen[job.frame] = controller.seen.get(job.frame, 0) + 1
            controller.started.set()
            if controller.thermal_abort_on_frame is not None:
                target = jobs[0].frame if jobs else None
                if target == controller.thermal_abort_on_frame and controller.thermal_watcher:
                    controller.thermal_watcher.trigger_abort(
                        {
                            "reason": "cpu_temperature",
                            "message": "CPU temperature exceeded stop threshold",
                        }
                    )
            if controller.cancel_wait:
                deadline = time.monotonic() + 3.0
                while not cancel_event.is_set() and time.monotonic() < deadline:
                    time.sleep(0.005)
            outcomes: dict[str, BatchJobOutcome] = {}
            any_failed = False
            any_cancelled = False
            for job in jobs:
                if cancel_event.is_set():
                    outcomes[job.job_id] = BatchJobOutcome(
                        job_id=job.job_id,
                        status="cancelled",
                        error="cancelled",
                    )
                    any_cancelled = True
                    continue
                seen_count = controller.seen.get(job.frame, 0)
                if seen_count <= controller.fail_counts.get(job.frame, 0):
                    outcomes[job.job_id] = BatchJobOutcome(
                        job_id=job.job_id,
                        status="failed",
                        error=f"injected batch failure for frame {job.frame}",
                    )
                    any_failed = True
                    continue
                output = output_paths[job.job_id]
                if job.frame in controller.invalid_frames:
                    output.parent.mkdir(parents=True, exist_ok=True)
                    output.write_bytes(b"not-an-image")
                else:
                    _save_image(job, output)
                outcomes[job.job_id] = BatchJobOutcome(
                    job_id=job.job_id,
                    status="rendered",
                    elapsed_ms=5.0,
                )
            status = "ok"
            if any_cancelled:
                status = "cancelled"
            elif any_failed:
                status = "nonzero"
            return BatchRenderOutcome(
                command=("fake-batch",),
                result=CommandResult(
                    command=["fake-batch"],
                    returncode=0 if status == "ok" else 1,
                    cancelled=any_cancelled,
                ),
                status=status,  # type: ignore[arg-type]
                error="one or more jobs failed" if any_failed else None,
                outcomes=outcomes,
                metrics={
                    "bundle_cache_hit": False,
                    "bundle_cache_reason": "miss",
                    "bundle_lookup_ms": 0.5,
                    "bundle_verification_ms": 0.25,
                    "bundle_build_ms": 3.0,
                    "browser_launch_count": 1,
                    "browser_startup_ms": 2.0,
                    "composition_selection_count": 1,
                    "composition_selection_ms": 1.0,
                    "composition_selection_reuse_count": max(0, len(jobs) - 1),
                    "total_requested_frames": len(jobs),
                    "rendered_frames": sum(
                        1 for item in outcomes.values() if item.status == "rendered"
                    ),
                    "failed_frames": sum(
                        1 for item in outcomes.values() if item.status == "failed"
                    ),
                    "cancelled_frames": sum(
                        1 for item in outcomes.values() if item.status == "cancelled"
                    ),
                    "cleanup_ms": 0.1,
                    "cache_bytes_read": 10,
                    "cache_bytes_written": 20,
                    "total_ms": 5.0,
                    "measured": True,
                    "estimated_savings_ms": None,
                },
            )

        monkeypatch.setattr(
            BatchStillRenderer,
            "execute_batch",
            fake_execute_batch,
        )


class _FakeThermalWatcher:
    instances: list[_FakeThermalWatcher] = []

    def __init__(self, settings: ThermalSettings, *, on_abort: Any = None, **_: Any) -> None:
        self.on_abort = on_abort
        self.aborted = False
        self.abort_payload: dict[str, Any] | None = None
        _FakeThermalWatcher.instances.append(self)

    def start(self, timeout: float = 15.0) -> dict[str, Any]:
        return {
            "schema_version": "1.0",
            "enabled": True,
            "status": "ok",
            "ok": True,
            "max_temp_c": 40.0,
        }

    def trigger_abort(self, payload: dict[str, Any]) -> None:
        self.aborted = True
        self.abort_payload = payload
        if self.on_abort is not None:
            self.on_abort(payload)

    def stop(self, timeout: float = 5.0) -> dict[str, Any]:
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


def _run(
    tmp_path: Path,
    *,
    config: StillsConfig,
    frames: tuple[int, ...] = (1, 5),
    run_name: str = "run",
    cancel_event: threading.Event | None = None,
) -> Any:
    request = BatchStillsRequest(
        production_path=SMALL,
        selection=StillSelection(frames=frames),
        run_dir=tmp_path / run_name,
    )
    return StillsSupervisor(
        config,
        request,
        project_root=tmp_path,
        cancel_event=cancel_event,
    ).run()


def test_all_stills_cached_uses_zero_bundle_browser_and_batch_calls(
    tmp_path: Path, monkeypatch: Any
) -> None:
    toolchain = _toolchain()
    _patch_preflight(monkeypatch, toolchain)
    controller = FakeBatchController()
    controller.install(monkeypatch)
    first = _run(tmp_path, config=_config(tmp_path), run_name="first")
    assert first.status == "completed"
    assert len(controller.calls) == 1
    assert controller.calls[0]["frames"] == [1, 5]
    calls_before = len(controller.calls)

    second = _run(tmp_path, config=_config(tmp_path), run_name="second")
    assert second.status == "completed"
    assert second.cache_hits == 2
    assert len(controller.calls) == calls_before, "all-cached run must not invoke batch helper"
    assert second.cache_metrics is not None
    metrics = second.cache_metrics
    assert metrics["batch_path"] is True
    assert metrics["still_cache_hits"] == 2
    assert metrics["reused_frames"] == 2
    assert metrics["newly_rendered_frames"] == 0
    assert metrics["bundle_cache_hit"] is False
    assert metrics["bundle_lookup_ms"] == 0.0
    assert metrics["bundle_build_ms"] == 0.0
    assert metrics["browser_launch_count"] == 0
    assert metrics["browser_startup_ms"] == 0.0
    assert metrics["composition_selection_count"] == 0
    assert metrics["estimated_savings_ms"] is None


def test_partial_cache_hit_schedules_only_missing_frames(
    tmp_path: Path, monkeypatch: Any
) -> None:
    toolchain = _toolchain()
    _patch_preflight(monkeypatch, toolchain)
    controller = FakeBatchController()
    controller.install(monkeypatch)
    first = _run(tmp_path, config=_config(tmp_path), run_name="first", frames=(1,))
    assert first.status == "completed"
    controller.calls.clear()
    second = _run(tmp_path, config=_config(tmp_path), run_name="second", frames=(1, 5))
    assert second.status == "completed"
    assert len(controller.calls) == 1
    assert controller.calls[0]["frames"] == [5]
    assert second.counts["cache_hit"] == 1
    assert second.counts["succeeded"] == 1
    assert second.cache_metrics is not None
    assert second.cache_metrics["reused_frames"] == 1
    assert second.cache_metrics["newly_rendered_frames"] == 1


def test_multiple_missing_frames_share_one_batch_call(
    tmp_path: Path, monkeypatch: Any
) -> None:
    toolchain = _toolchain()
    _patch_preflight(monkeypatch, toolchain)
    controller = FakeBatchController()
    controller.install(monkeypatch)
    report = _run(
        tmp_path,
        config=_config(tmp_path, max_workers=2),
        frames=(1, 5, 8),
    )
    assert report.status == "completed"
    assert len(controller.calls) == 1
    assert controller.calls[0]["frames"] == [1, 5, 8]
    assert controller.calls[0]["frame_concurrency"] == 2
    assert controller.calls[0]["payload"]["disable_cache"] is False
    assert report.cache_metrics is not None
    assert report.cache_metrics["browser_launch_count"] == 1
    assert report.cache_metrics["composition_selection_count"] == 1
    assert report.cache_metrics["newly_rendered_frames"] == 3


def test_individual_failure_retry_isolation_and_completed_preservation(
    tmp_path: Path, monkeypatch: Any
) -> None:
    toolchain = _toolchain()
    _patch_preflight(monkeypatch, toolchain)
    controller = FakeBatchController()
    controller.fail_counts = {5: 1}
    controller.install(monkeypatch)
    report = _run(
        tmp_path,
        config=_config(tmp_path, max_retries=1, retry_backoff_seconds=0.001),
        frames=(1, 5),
    )
    assert report.status == "completed"
    assert len(controller.calls) == 2
    assert controller.calls[0]["frames"] == [1, 5]
    assert controller.calls[1]["frames"] == [5], "completed frame must not be rerendered"
    by_frame = {result.job.frame: result for result in report.jobs}
    assert [attempt.status for attempt in by_frame[1].attempts] == ["ok"]
    assert [attempt.status for attempt in by_frame[5].attempts] == ["error", "ok"]
    assert by_frame[5].status == "succeeded"
    assert by_frame[1].output_path is not None
    receipt = json.loads(
        (Path(report.run_dir) / "receipts" / f"{by_frame[1].job.job_id}.json").read_text(
            encoding="utf-8"
        )
    )
    assert receipt["status"] == "succeeded"


def test_invalid_batch_output_is_not_published_or_cached(
    tmp_path: Path, monkeypatch: Any
) -> None:
    toolchain = _toolchain()
    _patch_preflight(monkeypatch, toolchain)
    controller = FakeBatchController()
    controller.invalid_frames = {5}
    controller.install(monkeypatch)
    report = _run(tmp_path, config=_config(tmp_path, max_retries=0), frames=(1, 5))
    assert report.status == "completed_with_failures"
    by_frame = {result.job.frame: result for result in report.jobs}
    assert by_frame[1].status == "succeeded"
    assert by_frame[5].status == "failed"
    assert by_frame[5].output_path is None
    assert [attempt.status for attempt in by_frame[5].attempts] == ["invalid"]
    assert list((Path(report.run_dir) / "tmp").iterdir()) == []
    cache_entries = tmp_path / "cache" / "entries"
    stored_manifests = list(cache_entries.rglob("manifest.json")) if cache_entries.exists() else []
    assert len(stored_manifests) == 1, "only valid frame may be cached"


def test_thermal_cancel_never_retries_and_preserves_completed(
    tmp_path: Path, monkeypatch: Any
) -> None:
    toolchain = _toolchain()
    _patch_preflight(monkeypatch, toolchain)
    _FakeThermalWatcher.instances.clear()
    monkeypatch.setattr(supervisor_module, "ThermalWatcher", _FakeThermalWatcher)
    controller = FakeBatchController()
    controller.cancel_wait = True
    controller.install(monkeypatch)
    # Frame 1 completes in round 1 only if not aborted; we abort during the first
    # call before any outcomes so no stall occurs, then verify no automatic retry.
    config = _config(
        tmp_path,
        max_retries=2,
        thermal=ThermalSettings(
            enabled=True,
            cpu_sensor_path=tmp_path / "cpu-temp",
            thermald_enabled=False,
        ),
    )

    original_fake = BatchStillRenderer.execute_batch
    completed_once = {"done": False}

    def aborting_execute(
        self_renderer: BatchStillRenderer,
        jobs: tuple[StillJob, ...],
        plan: StillsPlan,
        *,
        props_path: Path,
        output_paths: dict[str, Path],
        input_path: Path,
        runner: Any,
        cancel_event: threading.Event,
        frame_concurrency: int = 1,
        timeout_seconds: float | None = None,
    ) -> BatchRenderOutcome:
        if not completed_once["done"]:
            completed_once["done"] = True
            first_job = jobs[0]
            _save_image(first_job, output_paths[first_job.job_id])
            outcomes = {
                first_job.job_id: BatchJobOutcome(
                    job_id=first_job.job_id, status="rendered", elapsed_ms=1.0
                )
            }
            for job in jobs[1:]:
                outcomes[job.job_id] = BatchJobOutcome(
                    job_id=job.job_id,
                    status="cancelled",
                    error="cancelled by thermal protection",
                )
            watcher = _FakeThermalWatcher.instances[-1]
            watcher.trigger_abort(
                {"reason": "cpu_temperature", "message": "CPU temperature exceeded"}
            )
            with controller.lock:
                controller.calls.append({"frames": [job.frame for job in jobs]})
            return BatchRenderOutcome(
                command=("fake-batch",),
                result=CommandResult(command=["fake-batch"], returncode=1, cancelled=True),
                status="cancelled",
                error="cancelled by thermal protection",
                outcomes=outcomes,
                metrics={},
            )
        return original_fake(
            self_renderer,
            jobs,
            plan,
            props_path=props_path,
            output_paths=output_paths,
            input_path=input_path,
            runner=runner,
            cancel_event=cancel_event,
            frame_concurrency=frame_concurrency,
            timeout_seconds=timeout_seconds,
        )

    monkeypatch.setattr(BatchStillRenderer, "execute_batch", aborting_execute)
    report = _run(tmp_path, config=config, frames=(1, 5, 8))
    assert report.status == "cancelled"
    assert len(controller.calls) == 1, "thermal abort must not start a retry round"
    by_frame = {result.job.frame: result for result in report.jobs}
    assert by_frame[1].status == "succeeded"
    assert Path(by_frame[1].output_path).is_file()  # type: ignore[arg-type]
    assert by_frame[5].status == "cancelled"
    assert len(by_frame[5].attempts) == 1
    assert by_frame[8].status == "cancelled"


def test_batch_resume_only_runs_missing_failed_job(
    tmp_path: Path, monkeypatch: Any
) -> None:
    toolchain = _toolchain()
    _patch_preflight(monkeypatch, toolchain)
    controller = FakeBatchController()
    controller.fail_counts = {5: 99}
    controller.install(monkeypatch)
    first = _run(
        tmp_path,
        config=_config(tmp_path, max_retries=0),
        frames=(1, 5),
        run_name="run",
    )
    assert first.status == "completed_with_failures"
    controller.calls.clear()
    controller.fail_counts = {}
    second = _run(
        tmp_path,
        config=_config(tmp_path, max_retries=0),
        frames=(1, 5),
        run_name="run",
    )
    assert second.status == "completed"
    assert len(controller.calls) == 1
    assert controller.calls[0]["frames"] == [5]
    by_frame = {result.job.frame: result for result in second.jobs}
    assert by_frame[1].status == "adopted_existing"
    assert by_frame[5].status == "succeeded"


class _StubBatchRunner(ProcessRunner):
    def __init__(self, result: CommandResult) -> None:
        super().__init__()
        self.result = result
        self.calls: list[list[str]] = []
        self.cancelled = False

    def cancel(self) -> None:
        self.cancelled = True

    def run(
        self,
        command: list[str],
        *,
        cwd: Path | None = None,
        env: dict[str, str] | None = None,
        timeout: float | None = None,
    ) -> CommandResult:
        self.calls.append(list(command))
        return self.result


def test_batch_renderer_writes_payload_and_parses_mock_helper_report(
    tmp_path: Path,
) -> None:
    toolchain = _toolchain()
    plan = prepare_production(SMALL, selection=StillSelection(frames=(1, 5))).plan
    jobs = materialize_jobs(plan, toolchain)
    config = _config(tmp_path, bundle_cache_dir=tmp_path / "bundles")
    renderer = BatchStillRenderer(config)
    props_path = tmp_path / "props.json"
    props_path.write_text('{"production": {}}\n', encoding="utf-8")
    output_paths = {job.job_id: tmp_path / "out" / f"{job.job_id}.png" for job in jobs}
    report = {
        "ok": False,
        "metrics": {
            "bundle_cache_hit": True,
            "bundle_cache_reason": "hit",
            "browser_launch_count": 1,
            "composition_selection_count": 1,
            "total_requested_frames": 2,
            "rendered_frames": 1,
            "failed_frames": 1,
        },
        "jobs": [
            {"job_id": jobs[0].job_id, "status": "rendered", "elapsed_ms": 5},
            {
                "job_id": jobs[1].job_id,
                "status": "failed",
                "error": "injected",
                "elapsed_ms": 6,
            },
        ],
    }
    runner = _StubBatchRunner(
        CommandResult(
            command=["node"],
            returncode=1,
            stdout="noise\nBATCH_STILLS_RESULT=" + json.dumps(report) + "\n",
        )
    )
    input_path = tmp_path / "batch-input.json"
    outcome = renderer.execute_batch(
        jobs,
        plan,
        props_path=props_path,
        output_paths=output_paths,
        input_path=input_path,
        runner=runner,
        cancel_event=threading.Event(),
        frame_concurrency=2,
    )
    assert outcome.status == "nonzero"
    assert outcome.outcomes[jobs[0].job_id].status == "rendered"
    assert outcome.outcomes[jobs[1].job_id].status == "failed"
    assert outcome.outcomes[jobs[1].job_id].error == "injected"
    assert outcome.metrics["bundle_cache_hit"] is True
    assert outcome.metrics["browser_launch_count"] == 1
    assert outcome.metrics["composition_selection_count"] == 1
    assert len(runner.calls) == 1
    assert runner.calls[0][1].endswith("batch-stills.cjs")
    payload = json.loads(input_path.read_text(encoding="utf-8"))
    assert payload["composition_id"] == plan.composition
    assert payload["frame_concurrency"] == 2
    assert payload["disable_cache"] is False
    assert payload["bundle_cache_dir"] == str((tmp_path / "bundles").resolve())
    assert len(payload["jobs"]) == 2
    assert payload["jobs"][0]["frame"] == 1

    cancelled_runner = _StubBatchRunner(
        CommandResult(command=["node"], returncode=-15, cancelled=True)
    )
    cancelled = renderer.execute_batch(
        jobs,
        plan,
        props_path=props_path,
        output_paths=output_paths,
        input_path=input_path,
        runner=cancelled_runner,
        cancel_event=threading.Event(),
    )
    assert cancelled.status == "cancelled"
    assert all(item.status == "cancelled" for item in cancelled.outcomes.values())


def test_batch_path_respects_cache_disabled_and_concurrency_selection(
    tmp_path: Path, monkeypatch: Any
) -> None:
    toolchain = _toolchain(cache_eligible=False)
    _patch_preflight(monkeypatch, toolchain)
    _FakeThermalWatcher.instances.clear()
    monkeypatch.setattr(supervisor_module, "ThermalWatcher", _FakeThermalWatcher)
    controller = FakeBatchController()
    controller.install(monkeypatch)

    def fake_select(**kwargs: Any) -> dict[str, Any]:
        assert kwargs["profile"] == "auto"
        return {
            "schema_version": "1.0",
            "ok": True,
            "action": "render",
            "requested_profile": "auto",
            "requested_concurrency": None,
            "selected_concurrency": 2,
            "fallback_used": False,
            "fallback_reasons": [],
            "reasons": ["fixture"],
            "selection_overhead_ms": 0.1,
            "thermal": {"decision": "headroom_ok"},
        }

    monkeypatch.setattr(supervisor_module, "select_concurrency", fake_select)
    report = _run(
        tmp_path,
        config=_config(
            tmp_path,
            disable_bundle_cache=True,
            concurrency_profile="auto",
            concurrency_history_path=tmp_path / "empty-history.jsonl",
            thermal=ThermalSettings(
                enabled=True,
                cpu_sensor_path=tmp_path / "cpu-temp",
                thermald_enabled=False,
            ),
        ),
        frames=(1, 5),
    )
    assert report.status == "completed"
    assert report.cache_enabled is False
    assert report.cache_metrics is not None
    assert report.cache_metrics["still_cache_hits"] == 0
    assert report.cache_metrics["newly_rendered_frames"] == 2
    payload = controller.calls[0]["payload"]
    assert payload["disable_cache"] is True
    assert controller.calls[0]["frame_concurrency"] == 2
    assert len(controller.calls) == 1
