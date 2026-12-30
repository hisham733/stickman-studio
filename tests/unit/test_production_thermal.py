"""Unit tests for Stage 7.3.1 production thermal protection."""

from __future__ import annotations

import json
import os
import shutil
import threading
import time
from pathlib import Path

import pytest

from stickman_studio.pipeline.production import service, video_renderer
from stickman_studio.pipeline.production.__main__ import _build_parser, _request
from stickman_studio.pipeline.production.capabilities import resolved_render_settings
from stickman_studio.pipeline.production.errors import ThermalError, VideoRenderError
from stickman_studio.pipeline.production.gates import GateEvaluation
from stickman_studio.pipeline.production.graphics import GraphicsSettings
from stickman_studio.pipeline.production.models import (
    CapabilityReport,
    GateResult,
    ProductionRequest,
    RenderSettings,
)
from stickman_studio.pipeline.production.thermal import (
    THERMAL_SCRIPT,
    ThermalSettings,
    ThermalWatcher,
    disabled_thermal_report,
    preflight_thermal,
    summarize_thermal_report,
)
from stickman_studio.pipeline.production.video_renderer import render_video_only
from tests.fixtures.production.production_factory import make_small_production


def _require_node() -> None:
    if shutil.which("node") is None:
        pytest.skip("node is required for thermal guard tests")


def _write_temp(path: Path, value: str) -> Path:
    path.write_text(value + "\n", encoding="utf-8")
    return path


def _fake_graphics_report() -> dict[str, object]:
    return {
        "schemaVersion": "1.0",
        "requested": {"profile": "deterministic", "outputPolicy": "pixel_locked"},
        "resolvedProfile": "deterministic",
        "selected": {
            "backend": "swiftshader",
            "kind": "software",
            "hardwareAccelerated": False,
            "hardwareEncoding": False,
            "hardwareAcceleration": "disable",
            "gl": None,
            "env": {},
            "vendor": "SwiftShader",
            "glRenderer": "ANGLE (Google, Vulkan SwiftShader)",
            "displayType": "ANGLE_SWIFTSHADER",
            "glImplementationParts": "(gl=egl-angle,angle=swiftshader)",
        },
        "fallbackReason": None,
        "attempts": [],
        "timing": {"probeMs": 1},
    }


def _write_fake_remotion_cli(tmp_path: Path) -> Path:
    script = tmp_path / "fake-remotion-cli.cjs"
    script.write_text(
        """'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const output = process.argv[5];
if (process.env.FAKE_RENDER_MARKER) {
  fs.writeFileSync(process.env.FAKE_RENDER_MARKER, String(process.pid));
}
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, 'partial-video');
const mode = process.env.FAKE_RENDER_MODE || 'write';
if (mode === 'write') {
  process.exit(0);
}
if (process.env.FAKE_PID_FILE) {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
    stdio: 'ignore',
  });
  fs.writeFileSync(
    process.env.FAKE_PID_FILE,
    JSON.stringify({ parent: process.pid, child: child.pid })
  );
}
setInterval(() => {}, 1000);
""",
        encoding="utf-8",
    )
    return script


def _pid_alive(pid: int) -> bool:
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    try:
        stat = Path(f"/proc/{pid}/stat").read_text(encoding="utf-8")
        if ") Z " in stat:
            return False
    except OSError:
        return False
    return True


def _wait_for(predicate, *, timeout: float = 5.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return True
        time.sleep(0.02)
    return bool(predicate())


def test_thermal_settings_validation_and_defaults() -> None:
    default = ThermalSettings()
    assert default.enabled is True
    assert default.preflight_max_c == 75.0
    assert default.stop_c == 90.0
    assert default.poll_seconds == 0.5
    assert default.missing_sensor_policy == "fail"
    assert default.sensor_failure_limit == 2
    assert default.thermald_enabled is True
    with pytest.raises(ValueError, match="lower than stop_c"):
        ThermalSettings(preflight_max_c=90.0, stop_c=90.0)
    with pytest.raises(ValueError, match="preflight_max_c"):
        ThermalSettings(preflight_max_c=0.0)
    with pytest.raises(ValueError, match="poll_seconds"):
        ThermalSettings(poll_seconds=0.0)
    with pytest.raises(ValueError, match="missing_sensor_policy"):
        ThermalSettings(missing_sensor_policy="ignore")
    with pytest.raises(ValueError, match="sensor_failure_limit"):
        ThermalSettings(sensor_failure_limit=0)


def test_thermal_settings_never_change_render_settings_hash(tmp_path: Path) -> None:
    base = RenderSettings()
    assert "thermal" not in base.to_dict()
    custom = RenderSettings(
        node_binary="node",
        remotion_cli=tmp_path / "cli.js",
        remotion_entry=tmp_path / "index.ts",
        remotion_entry_root=tmp_path,
        graphics=GraphicsSettings(profile="deterministic"),
        thermal=ThermalSettings(preflight_max_c=65.0, stop_c=85.0, monitor_gpu=True),
    )
    assert "thermal" not in custom.to_dict()
    assert base.to_dict() == RenderSettings(
        thermal=ThermalSettings(preflight_max_c=65.0, stop_c=85.0)
    ).to_dict()

    request = ProductionRequest(
        render=RenderSettings(
            remotion_entry_root=tmp_path,
            thermal=ThermalSettings(preflight_max_c=68.0, stop_c=88.0),
        )
    )
    resolved = resolved_render_settings(request)
    assert resolved.thermal.preflight_max_c == 68.0
    assert resolved.thermal.stop_c == 88.0
    assert "thermal" not in resolved.to_dict()


def test_cli_exposes_thermal_configuration() -> None:
    parser = _build_parser()
    args = parser.parse_args(
        [
            "run",
            "--review-policy",
            "not_required",
            "--thermal-preflight-max-c",
            "70",
            "--thermal-stop-c",
            "88",
            "--thermal-poll-seconds",
            "0.25",
            "--thermal-monitor-gpu",
            "--thermal-cpu-sensor",
            "/tmp/cpu-temp",
            "--thermal-gpu-sensor",
            "/tmp/gpu-temp",
            "--thermal-missing-sensor-policy",
            "allow",
            "--thermal-sensor-failure-limit",
            "3",
            "--thermal-no-thermald",
            "--thermal-thermald-poll-seconds",
            "4",
        ]
    )
    request = _request(args)
    thermal = request.render.thermal
    assert thermal.enabled is True
    assert thermal.preflight_max_c == 70.0
    assert thermal.stop_c == 88.0
    assert thermal.poll_seconds == 0.25
    assert thermal.monitor_gpu is True
    assert thermal.cpu_sensor_path == Path("/tmp/cpu-temp")
    assert thermal.gpu_sensor_path == Path("/tmp/gpu-temp")
    assert thermal.missing_sensor_policy == "allow"
    assert thermal.sensor_failure_limit == 3
    assert thermal.thermald_enabled is False
    assert thermal.thermald_poll_seconds == 4.0

    disabled_args = parser.parse_args(
        ["run", "--review-policy", "not_required", "--thermal-disabled"]
    )
    assert _request(disabled_args).render.thermal.enabled is False


def test_disabled_thermal_report_and_summary() -> None:
    settings = ThermalSettings(enabled=False)
    report = disabled_thermal_report(settings)
    assert report["status"] == "disabled"
    assert report["enabled"] is False
    assert report["ok"] is True
    summary = summarize_thermal_report(report)
    assert summary is not None
    assert summary["status"] == "disabled"
    assert summarize_thermal_report(None) is None


def test_preflight_thermal_node_guard_with_mock_sensor(tmp_path: Path) -> None:
    _require_node()
    sensor = _write_temp(tmp_path / "cpu-temp", "40.0")
    settings = ThermalSettings(
        cpu_sensor_path=sensor,
        preflight_max_c=75.0,
        stop_c=90.0,
        thermald_enabled=False,
    )
    report = preflight_thermal(settings)
    assert report["ok"] is True
    assert report["status"] == "ok"
    assert report["sample"]["cpu_c"] == 40.0
    assert report["start_temp_c"] == 40.0
    assert report["max_temp_c"] == 40.0
    assert report["end_temp_c"] == 40.0
    assert report["sensors"]["cpu"]["source"] == "override"
    assert report["monitoring_overhead_ms"] >= 0

    _write_temp(sensor, "80.0")
    with pytest.raises(ThermalError) as excinfo:
        preflight_thermal(settings)
    assert excinfo.value.code == "thermal_preflight_rejected"
    assert excinfo.value.report is not None
    assert excinfo.value.report["abort_reason"] == "preflight_threshold"
    assert excinfo.value.report["abort"]["temperature_c"] == 80.0

    missing = ThermalSettings(
        cpu_sensor_path=tmp_path / "missing-sensor",
        thermald_enabled=False,
    )
    with pytest.raises(ThermalError) as missing_info:
        preflight_thermal(missing)
    assert missing_info.value.code == "thermal_sensor_unavailable"
    allowed = ThermalSettings(
        cpu_sensor_path=tmp_path / "missing-sensor",
        thermald_enabled=False,
        missing_sensor_policy="allow",
    )
    allowed_report = preflight_thermal(allowed)
    assert allowed_report["ok"] is True
    assert allowed_report["status"] == "degraded"

    invalid_sensor = _write_temp(tmp_path / "invalid-temp", "not-a-number")
    invalid = ThermalSettings(cpu_sensor_path=invalid_sensor, thermald_enabled=False)
    with pytest.raises(ThermalError) as invalid_info:
        preflight_thermal(invalid)
    assert invalid_info.value.code == "thermal_sensor_invalid"

    disabled = preflight_thermal(ThermalSettings(enabled=False))
    assert disabled["status"] == "disabled"


def test_thermal_watcher_normal_and_rapid_abort(tmp_path: Path) -> None:
    _require_node()
    assert THERMAL_SCRIPT.is_file()
    sensor = _write_temp(tmp_path / "cpu-watch", "40.0")
    settings = ThermalSettings(
        cpu_sensor_path=sensor,
        poll_seconds=0.02,
        preflight_max_c=75.0,
        stop_c=90.0,
        thermald_enabled=False,
    )
    watcher = ThermalWatcher(settings)
    started = watcher.start()
    assert started["status"] == "ok"
    assert started["sensors"]["cpu"]["available"] is True
    report = watcher.stop()
    assert report["status"] == "ok"
    assert report["start_temp_c"] == 40.0
    assert report["max_temp_c"] == 40.0
    assert report["end_temp_c"] == 40.0
    assert report["monitoring_overhead_ms"] >= 0

    aborts: list[dict[str, object]] = []
    abort_watcher = ThermalWatcher(settings, on_abort=lambda payload: aborts.append(payload))
    abort_watcher.start()
    _write_temp(sensor, "95.0")
    assert _wait_for(lambda: abort_watcher.aborted, timeout=5.0)
    final = abort_watcher.stop()
    assert final["status"] == "aborted"
    assert final["abort_reason"] == "cpu_temperature"
    assert final["start_temp_c"] == 40.0
    assert final["max_temp_c"] >= 95.0
    assert final["end_temp_c"] >= 95.0
    assert final["monitoring_overhead_ms"] >= 0
    assert len(aborts) == 1
    assert aborts[0]["reason"] == "cpu_temperature"


def test_thermal_watcher_fails_closed_without_final_report(tmp_path: Path) -> None:
    _require_node()
    script = tmp_path / "broken-thermal-guard.cjs"
    script.write_text(
        """'use strict';
process.stdout.write('THERMAL_EVENT ' + JSON.stringify({
  event: 'started',
  report: { status: 'ok', sensors: { cpu: { available: true } }, sample: { cpu_c: 40 } }
}) + '\\n');
setTimeout(() => process.exit(7), 20);
""",
        encoding="utf-8",
    )
    settings = ThermalSettings(thermald_enabled=False, poll_seconds=0.05)
    watcher = ThermalWatcher(settings, script_path=script)
    watcher.start()
    with pytest.raises(ThermalError) as excinfo:
        watcher.stop()
    assert excinfo.value.code == "thermal_monitor_failed"


def _render_settings_for_fixture(
    tmp_path: Path,
    *,
    remotion_cli: Path,
    thermal: ThermalSettings,
) -> RenderSettings:
    entry = tmp_path / "index.ts"
    entry.write_text("// fixture\n", encoding="utf-8")
    return RenderSettings(
        node_binary="node",
        remotion_cli=remotion_cli,
        remotion_entry=entry,
        remotion_entry_root=tmp_path,
        timeout_seconds=10.0,
        thermal=thermal,
    )


def test_render_video_only_preflight_rejects_before_starting_renderer(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _require_node()
    fake_cli = _write_fake_remotion_cli(tmp_path)
    marker = tmp_path / "renderer-invoked"
    monkeypatch.setenv("FAKE_RENDER_MARKER", str(marker))
    monkeypatch.setattr(video_renderer, "probe_graphics", lambda *a, **k: _fake_graphics_report())
    sensor = _write_temp(tmp_path / "cpu-hot", "85.0")
    settings = _render_settings_for_fixture(
        tmp_path,
        remotion_cli=fake_cli,
        thermal=ThermalSettings(
            cpu_sensor_path=sensor,
            preflight_max_c=75.0,
            stop_c=90.0,
            thermald_enabled=False,
        ),
    )
    props = tmp_path / "props.json"
    props.write_text("{}\n", encoding="utf-8")
    output = tmp_path / "out.mp4"
    with pytest.raises(VideoRenderError) as excinfo:
        render_video_only(settings, props_path=props, output_path=output)
    assert excinfo.value.code == "thermal_preflight_rejected"
    assert excinfo.value.thermal_report is not None
    assert excinfo.value.thermal_report["code"] == "thermal_preflight_rejected"
    assert not marker.exists()
    assert not output.exists()

    _write_temp(sensor, "40.0")
    missing_settings = _render_settings_for_fixture(
        tmp_path,
        remotion_cli=fake_cli,
        thermal=ThermalSettings(
            cpu_sensor_path=tmp_path / "missing-cpu",
            thermald_enabled=False,
        ),
    )
    with pytest.raises(VideoRenderError) as missing_info:
        render_video_only(missing_settings, props_path=props, output_path=output)
    assert missing_info.value.code == "thermal_sensor_unavailable"
    assert not marker.exists()
    assert not output.exists()


def test_render_video_only_records_thermal_report_on_success(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _require_node()
    fake_cli = _write_fake_remotion_cli(tmp_path)
    marker = tmp_path / "renderer-invoked"
    monkeypatch.setenv("FAKE_RENDER_MARKER", str(marker))
    monkeypatch.setenv("FAKE_RENDER_MODE", "write")
    monkeypatch.setattr(video_renderer, "probe_graphics", lambda *a, **k: _fake_graphics_report())
    sensor = _write_temp(tmp_path / "cpu-good", "41.5")
    settings = _render_settings_for_fixture(
        tmp_path,
        remotion_cli=fake_cli,
        thermal=ThermalSettings(
            cpu_sensor_path=sensor,
            poll_seconds=0.02,
            thermald_enabled=False,
        ),
    )
    props = tmp_path / "props.json"
    props.write_text("{}\n", encoding="utf-8")
    output = tmp_path / "out.mp4"
    result = render_video_only(settings, props_path=props, output_path=output)
    assert marker.exists()
    assert output.is_file()
    assert result.thermal is not None
    assert result.thermal["status"] == "ok"
    assert result.thermal["start_temp_c"] == 41.5
    assert result.thermal["max_temp_c"] == 41.5
    assert result.thermal["end_temp_c"] == 41.5
    assert result.to_dict()["thermal"]["status"] == "ok"
    assert result.graphics is not None
    assert result.graphics["selected"]["backend"] == "swiftshader"


def test_render_video_only_thermal_abort_kills_process_tree_and_removes_partial(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _require_node()
    fake_cli = _write_fake_remotion_cli(tmp_path)
    marker = tmp_path / "renderer-invoked"
    pid_file = tmp_path / "renderer-pids.json"
    monkeypatch.setenv("FAKE_RENDER_MARKER", str(marker))
    monkeypatch.setenv("FAKE_RENDER_MODE", "hang")
    monkeypatch.setenv("FAKE_PID_FILE", str(pid_file))
    monkeypatch.setattr(video_renderer, "probe_graphics", lambda *a, **k: _fake_graphics_report())
    sensor = _write_temp(tmp_path / "cpu-abort", "40.0")
    settings = _render_settings_for_fixture(
        tmp_path,
        remotion_cli=fake_cli,
        thermal=ThermalSettings(
            cpu_sensor_path=sensor,
            poll_seconds=0.02,
            preflight_max_c=75.0,
            stop_c=90.0,
            thermald_enabled=False,
        ),
    )
    props = tmp_path / "props.json"
    props.write_text("{}\n", encoding="utf-8")
    output = tmp_path / "out.mp4"

    def heat_when_running() -> None:
        if not _wait_for(marker.exists, timeout=5.0):
            return
        _write_temp(sensor, "96.0")

    thread = threading.Thread(target=heat_when_running, daemon=True)
    thread.start()
    with pytest.raises(VideoRenderError) as excinfo:
        render_video_only(settings, props_path=props, output_path=output)
    thread.join(timeout=2.0)
    assert excinfo.value.code == "thermal_abort"
    report = excinfo.value.thermal_report
    assert report is not None
    assert report["status"] == "aborted"
    assert report["abort_reason"] == "cpu_temperature"
    assert report["start_temp_c"] == 40.0
    assert report["max_temp_c"] >= 96.0
    assert report["monitoring_overhead_ms"] >= 0
    assert not output.exists()
    assert pid_file.is_file()
    pids = json.loads(pid_file.read_text(encoding="utf-8"))
    assert _wait_for(
        lambda: not _pid_alive(int(pids["parent"])) and not _pid_alive(int(pids["child"])),
        timeout=5.0,
    )


def test_render_video_only_aborts_when_sensor_disappears(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _require_node()
    fake_cli = _write_fake_remotion_cli(tmp_path)
    marker = tmp_path / "renderer-invoked"
    monkeypatch.setenv("FAKE_RENDER_MARKER", str(marker))
    monkeypatch.setenv("FAKE_RENDER_MODE", "hang")
    monkeypatch.setattr(video_renderer, "probe_graphics", lambda *a, **k: _fake_graphics_report())
    sensor = _write_temp(tmp_path / "cpu-lost", "40.0")
    settings = _render_settings_for_fixture(
        tmp_path,
        remotion_cli=fake_cli,
        thermal=ThermalSettings(
            cpu_sensor_path=sensor,
            poll_seconds=0.02,
            sensor_failure_limit=2,
            thermald_enabled=False,
        ),
    )
    props = tmp_path / "props.json"
    props.write_text("{}\n", encoding="utf-8")
    output = tmp_path / "out.mp4"

    def remove_when_running() -> None:
        if _wait_for(marker.exists, timeout=5.0):
            sensor.unlink(missing_ok=True)

    thread = threading.Thread(target=remove_when_running, daemon=True)
    thread.start()
    with pytest.raises(VideoRenderError) as excinfo:
        render_video_only(settings, props_path=props, output_path=output)
    thread.join(timeout=2.0)
    assert excinfo.value.code == "thermal_abort"
    assert excinfo.value.thermal_report is not None
    assert excinfo.value.thermal_report["abort_reason"] == "sensor_unavailable"
    assert not output.exists()


def test_render_video_only_disabled_thermal_records_disabled_report(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _require_node()
    fake_cli = _write_fake_remotion_cli(tmp_path)
    monkeypatch.setenv("FAKE_RENDER_MODE", "write")
    monkeypatch.setattr(video_renderer, "probe_graphics", lambda *a, **k: _fake_graphics_report())
    settings = _render_settings_for_fixture(
        tmp_path,
        remotion_cli=fake_cli,
        thermal=ThermalSettings(enabled=False),
    )
    props = tmp_path / "props.json"
    props.write_text("{}\n", encoding="utf-8")
    output = tmp_path / "out.mp4"
    result = render_video_only(settings, props_path=props, output_path=output)
    assert result.thermal is not None
    assert result.thermal["status"] == "disabled"
    assert result.thermal["enabled"] is False
    assert output.is_file()


def test_service_persists_thermal_report_and_marks_issue(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    production = make_small_production(tmp_path / "source-production.json")
    caps = CapabilityReport(
        node_version="v20",
        remotion_version="4",
        remotion_cli_version="4",
        compositions=("StudioPreview", "StudioFilm"),
        templates=("establishing", "dialogue"),
        characters=("hero",),
        props=(),
        backdrops=("desert", "warehouse"),
        studio_preview_is_studio_film=True,
        shared_shot_renderer_path=True,
        muted_supported=True,
        stage2_source_tree_sha256="a" * 64,
        toolchain_fingerprint="b" * 64,
        audio_toolchain={},
        timeline={
            "durationInFrames": 30,
            "fps": 30,
            "width": 160,
            "height": 240,
            "duration_seconds": 1.0,
        },
    )
    monkeypatch.setattr(
        service,
        "evaluate_gates",
        lambda *args, **kwargs: GateEvaluation(
            gate_results=(GateResult("G1-capabilities", "passed"),),
            issues=(),
        ),
    )
    thermal_report = {
        "schema_version": "1.0",
        "enabled": True,
        "status": "aborted",
        "ok": False,
        "code": "thermal_abort",
        "abort_reason": "cpu_temperature",
        "abort": {
            "reason": "cpu_temperature",
            "message": "CPU temperature exceeded stop threshold",
        },
        "start_temp_c": 40.0,
        "max_temp_c": 91.0,
        "end_temp_c": 91.0,
        "monitoring_overhead_ms": 12.5,
        "samples": 5,
        "failed_samples": 0,
        "warnings": [],
    }

    def fail_render(*args, **kwargs):
        raise VideoRenderError(
            "video render aborted by thermal protection",
            code="thermal_abort",
            thermal_report=thermal_report,
        )

    monkeypatch.setattr(service, "render_video_only", fail_render)
    request = ProductionRequest(
        production_path=production,
        review_policy="not_required",
        output_path=tmp_path / "final.mp4",
        run_dir=tmp_path / "run",
        workspace_root=tmp_path / "ws",
        project_root=tmp_path,
    )
    report = service.run_production(request, capabilities=caps)
    assert report.status == "failed"
    assert report.thermal == thermal_report
    thermal_path = Path(report.workspace_dir) / "reports" / "thermal.json"
    assert thermal_path.is_file()
    assert json.loads(thermal_path.read_text(encoding="utf-8")) == thermal_report
    assert report.issues
    issue = report.issues[0]
    assert issue.code == "thermal_abort"
    assert issue.artifact == str(thermal_path.resolve())
    production_json = Path(report.report_json_path or "").read_text(encoding="utf-8")
    assert json.loads(production_json)["thermal"]["abort_reason"] == "cpu_temperature"
    markdown = Path(report.report_markdown_path or "").read_text(encoding="utf-8")
    assert "## Thermal Protection" in markdown
    assert "cpu_temperature" in markdown


def test_gpu_stop_threshold_is_88c_for_gpu_rendering() -> None:
    from stickman_studio.pipeline.production.thermal import _settings_cli_args

    settings = ThermalSettings(monitor_gpu=True)
    assert settings.gpu_stop_c == 88.0
    assert "--gpu-stop-c=88.0" in _settings_cli_args(settings)
    assert settings.to_dict()["gpu_stop_c"] == 88.0
    with pytest.raises(ValueError, match="gpu_stop_c"):
        ThermalSettings(preflight_max_c=80.0, gpu_stop_c=75.0)
