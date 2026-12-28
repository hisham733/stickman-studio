"""Unit tests for Stage 3 supervision, retries, cache, resume, and cancellation."""

from __future__ import annotations

import json
import threading
import time
from pathlib import Path
from typing import Any

from PIL import Image

from stickman_studio.pipeline.manifest import load_manifest, validate_manifest
from stickman_studio.pipeline.stills import supervisor as supervisor_module
from stickman_studio.pipeline.stills.models import (
    BatchStillsReport,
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
    validate_still_image,
)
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


def _toolchain(**overrides: object) -> ToolchainFingerprint:
    values: dict[str, object] = {
        "node_version": "v20.19.6",
        "remotion_version": "4.0.534",
        "remotion_cli_version": "4.0.534",
        "package_json_sha256": "a" * 64,
        "package_lock_path": "/tmp/package-lock.json",
        "package_lock_sha256": "b" * 64,
        "renderer_source_tree_sha256": "c" * 64,
        "browser": BrowserIdentity(status="version", version="157.0", source="managed"),
        "platform_name": "linux",
        "machine": "x86_64",
        "cache_eligible": True,
        "cache_disabled_reason": None,
        "dependencies": _dependencies(),
    }
    values.update(overrides)
    return ToolchainFingerprint(**values)  # type: ignore[arg-type]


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


def _request(
    tmp_path: Path,
    *,
    run_name: str = "run",
    frames: tuple[int, ...] = (1, 5),
) -> BatchStillsRequest:
    return BatchStillsRequest(
        production_path=SMALL,
        selection=StillSelection(frames=frames),
        run_dir=tmp_path / run_name,
    )


def _patch_preflight(
    monkeypatch: Any,
    toolchain: ToolchainFingerprint,
) -> None:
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


def _save_image(
    job: StillJob,
    output_path: Path,
    *,
    color_shift: int = 0,
) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    pillow_format = {"png": "PNG", "jpeg": "JPEG", "webp": "WEBP"}[job.image_format]
    color = ((job.frame * 17 + color_shift) % 256, 40, 90)
    Image.new(
        "RGB", (job.expected_width, job.expected_height), color
    ).save(output_path, format=pillow_format)


class FakeRenderController:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.calls: list[int] = []
        self.active = 0
        self.max_active = 0
        self.fail_counts: dict[int, int] = {}
        self.seen: dict[int, int] = {}
        self.delay = 0.0
        self.cancel_wait = False
        self.started = threading.Event()
        self.first_attempt_only_failures: dict[int, int] = {}

    def install(self, monkeypatch: Any) -> None:
        controller = self

        def fake_execute(
            self_renderer: Any,
            job: StillJob,
            plan: StillsPlan,
            *,
            props_path: Path,
            output_path: Path,
            runner: ProcessRunner,
            cancel_event: threading.Event,
            timeout_seconds: float | None = None,
        ) -> RenderAttemptResult:
            assert props_path.is_file()
            props = json.loads(props_path.read_text(encoding="utf-8"))
            assert props["production"]["id"] == plan.production_id
            with controller.lock:
                controller.calls.append(job.frame)
                controller.active += 1
                controller.max_active = max(controller.max_active, controller.active)
                controller.seen[job.frame] = controller.seen.get(job.frame, 0) + 1
                seen_count = controller.seen[job.frame]
            controller.started.set()
            try:
                if controller.delay > 0:
                    time.sleep(controller.delay)
                if controller.cancel_wait:
                    deadline = time.monotonic() + 5.0
                    while not cancel_event.is_set() and time.monotonic() < deadline:
                        time.sleep(0.005)
                    if cancel_event.is_set():
                        return RenderAttemptResult(
                            command=("fake",),
                            result=CommandResult(
                                command=["fake"],
                                returncode=-15,
                                cancelled=True,
                            ),
                            kind="cancelled",
                            error="cancelled",
                            inspection=None,
                        )
                fail_budget = controller.fail_counts.get(job.frame, 0)
                if seen_count <= fail_budget:
                    return RenderAttemptResult(
                        command=("fake",),
                        result=CommandResult(
                            command=["fake"],
                            returncode=7,
                            stderr="injected failure\nsecret token=abc123\n",
                        ),
                        kind="nonzero",
                        error="injected failure",
                        inspection=None,
                    )
                _save_image(job, output_path)
                return RenderAttemptResult(
                    command=("fake",),
                    result=CommandResult(command=["fake"], returncode=0),
                    kind="ok",
                    error=None,
                    inspection=ImageInspection(
                        image_format=job.image_format,
                        width=job.expected_width,
                        height=job.expected_height,
                        size_bytes=output_path.stat().st_size,
                    ),
                )
            finally:
                with controller.lock:
                    controller.active -= 1

        monkeypatch.setattr(
            supervisor_module.RemotionStillRenderer,
            "execute",
            fake_execute,
        )


def _run(
    tmp_path: Path,
    *,
    config: StillsConfig | None = None,
    run_name: str = "run",
    frames: tuple[int, ...] = (1, 5),
    cancel_event: threading.Event | None = None,
) -> BatchStillsReport:
    request = _request(tmp_path, run_name=run_name, frames=frames)
    return StillsSupervisor(
        config or _config(tmp_path),
        request,
        project_root=tmp_path,
        cancel_event=cancel_event,
    ).run()


def _assert_report_files(report: BatchStillsReport) -> None:
    for path in (
        report.report_json_path,
        report.report_markdown_path,
        report.timing_json_path,
        report.timing_markdown_path,
        report.manifest_path,
    ):
        assert Path(path).is_file(), path
    payload = json.loads(Path(report.report_json_path).read_text(encoding="utf-8"))
    assert payload["run_id"] == report.run_id
    assert payload["counts"] == report.counts
    timing = json.loads(Path(report.timing_json_path).read_text(encoding="utf-8"))
    assert timing["run_id"] == report.run_id
    manifest = load_manifest(Path(report.manifest_path))
    validation = validate_manifest(manifest, artifact_root=Path(report.run_dir))
    assert validation.ok, validation.issues


def test_successful_batch_writes_outputs_receipts_state_reports_and_manifest(
    tmp_path: Path, monkeypatch: Any
) -> None:
    toolchain = _toolchain()
    _patch_preflight(monkeypatch, toolchain)
    controller = FakeRenderController()
    controller.install(monkeypatch)
    report = _run(tmp_path)
    assert report.status == "completed"
    assert report.counts == {
        "total": 2,
        "succeeded": 2,
        "cache_hit": 0,
        "adopted_existing": 0,
        "failed": 0,
        "cancelled": 0,
    }
    assert report.cache_enabled is True
    assert report.cache_disabled_reason is None
    assert report.cache_hits == 0
    assert [result.status for result in report.jobs] == ["succeeded", "succeeded"]
    assert [result.job.frame for result in report.jobs] == [1, 5]
    for result in report.jobs:
        assert len(result.attempts) == 1
        attempt = result.attempts[0]
        assert attempt.status == "ok"
        assert attempt.returncode == 0
        assert (attempt.actual_width, attempt.actual_height) == (64, 96)
        assert result.output_path is not None
        output = Path(result.output_path)
        assert output.is_file()
        assert output.is_relative_to(Path(report.run_dir) / "stills")
        inspection = validate_still_image(
            output,
            expected_format="png",
            expected_width=64,
            expected_height=96,
        )
        assert inspection.width == 64
        assert result.output_sha256 is not None
        receipt = json.loads(
            (
                Path(report.run_dir)
                / "receipts"
                / f"{result.job.job_id}.json"
            ).read_text(encoding="utf-8")
        )
        assert receipt["status"] == "succeeded"
        assert receipt["output_sha256"] == result.output_sha256
    _assert_report_files(report)
    state = json.loads(
        (Path(report.run_dir) / "state" / "stills-state.json").read_text(
            encoding="utf-8"
        )
    )
    assert state["status"] == "completed"
    assert state["counts"]["succeeded"] == 2
    assert all(job["status"] == "succeeded" for job in state["jobs"].values())
    timing = json.loads(Path(report.timing_json_path).read_text(encoding="utf-8"))
    assert timing["summary"]["attempt_count"] == 2
    assert all(stage["status"] == "ok" for stage in timing["stages"])
    assert "secret" not in json.dumps(report.to_dict())


def test_second_run_uses_cache_without_invoking_renderer(
    tmp_path: Path, monkeypatch: Any
) -> None:
    toolchain = _toolchain()
    _patch_preflight(monkeypatch, toolchain)
    controller = FakeRenderController()
    controller.install(monkeypatch)
    first = _run(tmp_path, run_name="first")
    assert first.status == "completed"
    calls_after_first = list(controller.calls)
    assert calls_after_first == [1, 5]
    first_bytes = {
        result.job.frame: Path(result.output_path).read_bytes()  # type: ignore[arg-type]
        for result in first.jobs
    }
    first_hashes = {result.job.frame: result.output_sha256 for result in first.jobs}
    second = _run(tmp_path, run_name="second")
    assert second.status == "completed"
    assert controller.calls == calls_after_first
    assert second.cache_hits == 2
    assert second.counts["cache_hit"] == 2
    assert all(result.status == "cache_hit" for result in second.jobs)
    assert all(result.attempts == () for result in second.jobs)
    for result in second.jobs:
        assert result.output_sha256 == first_hashes[result.job.frame]
        assert Path(result.output_path).read_bytes() == first_bytes[result.job.frame]
    _assert_report_files(second)


def test_retries_transient_failures_then_succeeds(
    tmp_path: Path, monkeypatch: Any
) -> None:
    toolchain = _toolchain()
    _patch_preflight(monkeypatch, toolchain)
    controller = FakeRenderController()
    controller.fail_counts = {1: 2}
    controller.install(monkeypatch)
    report = _run(
        tmp_path,
        config=_config(tmp_path, max_retries=2, retry_backoff_seconds=0.001),
    )
    assert report.status == "completed"
    frame_one = report.jobs[0]
    assert frame_one.job.frame == 1
    assert [attempt.status for attempt in frame_one.attempts] == [
        "nonzero",
        "nonzero",
        "ok",
    ]
    assert [attempt.attempt for attempt in frame_one.attempts] == [1, 2, 3]
    assert frame_one.attempts[0].returncode == 7
    assert "REDACTED" in (frame_one.attempts[0].stderr_excerpt or "")
    frame_five = report.jobs[1]
    assert [attempt.status for attempt in frame_five.attempts] == ["ok"]
    timing = json.loads(Path(report.timing_json_path).read_text(encoding="utf-8"))
    render_stages = [
        stage for stage in timing["stages"] if stage["stage"] == "render_still"
    ]
    assert len(render_stages) == 4
    assert [stage["attempt"] for stage in render_stages] == [1, 2, 3, 1]
    assert timing["summary"]["retry_count"] == 2
    assert timing["summary"]["failed_attempt_count"] == 2


def test_partial_failure_is_reported_and_resume_only_reruns_failed_jobs(
    tmp_path: Path, monkeypatch: Any
) -> None:
    toolchain = _toolchain()
    _patch_preflight(monkeypatch, toolchain)
    controller = FakeRenderController()
    controller.fail_counts = {5: 99}
    controller.install(monkeypatch)
    first = _run(tmp_path, config=_config(tmp_path, max_retries=1))
    assert first.status == "completed_with_failures"
    assert first.counts["succeeded"] == 1
    assert first.counts["failed"] == 1
    assert first.jobs[0].status == "succeeded"
    assert [attempt.status for attempt in first.jobs[1].attempts] == [
        "nonzero",
        "nonzero",
    ]
    assert first.jobs[1].status == "failed"
    assert first.jobs[1].output_path is None
    first_output = Path(first.jobs[0].output_path)  # type: ignore[arg-type]
    first_output_bytes = first_output.read_bytes()
    first_manifest = load_manifest(Path(first.manifest_path))
    assert len(first_manifest.outputs) == 1
    _assert_report_files(first)

    controller.fail_counts = {}
    controller.calls.clear()
    second = _run(tmp_path, config=_config(tmp_path, max_retries=1))
    assert second.status == "completed"
    assert controller.calls == [5]
    assert second.jobs[0].status == "adopted_existing"
    assert second.jobs[0].attempts == ()
    assert second.jobs[1].status == "succeeded"
    assert second.jobs[0].output_sha256 == first.jobs[0].output_sha256
    assert first_output.read_bytes() == first_output_bytes
    assert second.counts["adopted_existing"] == 1
    assert second.counts["succeeded"] == 1
    second_manifest = load_manifest(Path(second.manifest_path))
    assert len(second_manifest.outputs) == 2
    _assert_report_files(second)


def test_cache_disabled_is_reported_without_creating_cache_dir(
    tmp_path: Path, monkeypatch: Any
) -> None:
    toolchain = _toolchain(
        cache_eligible=False, cache_disabled_reason="browser identity is unknown"
    )
    _patch_preflight(monkeypatch, toolchain)
    controller = FakeRenderController()
    controller.install(monkeypatch)
    report = _run(tmp_path)
    assert report.status == "completed"
    assert report.cache_enabled is False
    assert report.cache_disabled_reason == "browser identity is unknown"
    assert report.cache_hits == 0
    assert not (tmp_path / "cache").exists()


def test_concurrency_is_bounded_by_max_workers(
    tmp_path: Path, monkeypatch: Any
) -> None:
    toolchain = _toolchain()
    _patch_preflight(monkeypatch, toolchain)
    controller = FakeRenderController()
    controller.delay = 0.05
    controller.install(monkeypatch)
    report = _run(
        tmp_path,
        config=_config(tmp_path, max_workers=2),
        frames=(1, 5, 8),
    )
    assert report.status == "completed"
    assert len(controller.calls) == 3
    assert controller.max_active == 2
    assert report.counts["succeeded"] == 3
    _assert_report_files(report)


def test_external_cancellation_cancels_all_jobs_and_still_writes_final_manifest(
    tmp_path: Path, monkeypatch: Any
) -> None:
    toolchain = _toolchain()
    _patch_preflight(monkeypatch, toolchain)
    controller = FakeRenderController()
    controller.cancel_wait = True
    controller.install(monkeypatch)
    external_cancel = threading.Event()

    def trigger_cancel() -> None:
        assert controller.started.wait(2.0)
        external_cancel.set()

    trigger = threading.Thread(target=trigger_cancel, daemon=True)
    trigger.start()
    report = _run(
        tmp_path,
        config=_config(tmp_path, max_workers=1),
        cancel_event=external_cancel,
    )
    trigger.join(timeout=3.0)
    assert report.status == "cancelled"
    assert report.counts["cancelled"] == 2
    assert report.counts["succeeded"] == 0
    assert all(result.status == "cancelled" for result in report.jobs)
    assert report.jobs[0].attempts[0].status == "cancelled"
    assert report.jobs[0].attempts[0].cancelled is True
    assert report.jobs[1].attempts == ()
    assert controller.calls == [1]
    manifest = load_manifest(Path(report.manifest_path))
    assert manifest.outputs == ()
    _assert_report_files(report)
    state = json.loads(
        (Path(report.run_dir) / "state" / "stills-state.json").read_text(
            encoding="utf-8"
        )
    )
    assert state["status"] == "cancelled"


def test_invalid_selection_never_creates_workspace_or_cache(
    tmp_path: Path, monkeypatch: Any
) -> None:
    toolchain = _toolchain()
    _patch_preflight(monkeypatch, toolchain)
    controller = FakeRenderController()
    controller.install(monkeypatch)
    request = BatchStillsRequest(
        production_path=SMALL,
        selection=StillSelection(frames=(999,)),
        run_dir=tmp_path / "run",
    )
    try:
        StillsSupervisor(
            _config(tmp_path), request, project_root=tmp_path
        ).run()
    except ValueError as exc:
        assert "outside" in str(exc)
    else:
        raise AssertionError("invalid selection should fail before workspace creation")
    assert not (tmp_path / "run").exists()
    assert not (tmp_path / "cache").exists()
    assert controller.calls == []
