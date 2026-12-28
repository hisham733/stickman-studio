"""Unit tests for Stage 7.5.2 production concurrency selection (mock-only)."""

from __future__ import annotations

from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.manifest import canonical_sha256
from stickman_studio.pipeline.production import video_renderer
from stickman_studio.pipeline.production.__main__ import _build_parser, _request
from stickman_studio.pipeline.production.capabilities import resolved_render_settings
from stickman_studio.pipeline.production.concurrency import (
    decision_selected_concurrency,
    select_concurrency,
)
from stickman_studio.pipeline.production.errors import ConcurrencyError, VideoRenderError
from stickman_studio.pipeline.production.models import (
    ProductionPlan,
    ProductionRequest,
    RenderSettings,
)
from stickman_studio.pipeline.production.service import _identity_for
from stickman_studio.pipeline.production.thermal import ThermalSettings
from stickman_studio.utils.subprocess import CommandResult


class _FakeRunner:
    def __init__(self, result: CommandResult) -> None:
        self.result = result
        self.calls: list[tuple[list[str], float | None]] = []

    def run(
        self,
        command: list[str],
        *,
        cwd: Path | None = None,
        env: dict[str, str] | None = None,
        timeout: float | None = None,
    ) -> CommandResult:
        self.calls.append((command, timeout))
        return self.result


def _decision(selected: int, *, profile: str = "auto") -> dict[str, Any]:
    return {
        "schema_version": "1.0",
        "ok": True,
        "action": "render",
        "requested_profile": profile,
        "requested_concurrency": None,
        "selected_concurrency": selected,
        "fallback_used": False,
        "fallback_reasons": [],
        "reasons": ["fixture"],
        "selection_overhead_ms": 0.1,
    }


def _graphics_report() -> dict[str, Any]:
    return {
        "schemaVersion": "1.0",
        "requested": {"profile": "deterministic", "outputPolicy": "pixel_locked"},
        "resolvedProfile": "deterministic",
        "selected": {
            "backend": "swiftshader",
            "kind": "software",
            "vendor": "SwiftShader",
            "gl": None,
            "glRenderer": "ANGLE (Google, SwiftShader)",
            "hardwareAccelerated": False,
            "hardwareEncoding": False,
        },
        "fallbackReason": None,
        "attempts": [],
        "timing": {"probeMs": 1},
    }


class _FakeProcessRunner:
    instances: list[_FakeProcessRunner] = []

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        self.calls: list[list[str]] = []
        self.cancelled = False
        _FakeProcessRunner.instances.append(self)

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
        self.calls.append(command)
        output = Path(command[5])
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_bytes(b"fake-video")
        return CommandResult(command=command, returncode=0)


def test_render_settings_preserve_manual_hash_and_profile_hash() -> None:
    legacy = RenderSettings(concurrency=2)
    payload = legacy.to_dict()
    assert payload["concurrency"] == 2
    assert "concurrency_profile" not in payload
    assert "thermal" not in payload
    assert "graphics" not in payload

    default_manual = RenderSettings()
    assert default_manual.to_dict() == RenderSettings(concurrency=1).to_dict()

    effective_auto = RenderSettings(
        concurrency=2,
        concurrency_profile="auto",
        concurrency_explicit=False,
    )
    auto_payload = effective_auto.to_dict()
    assert auto_payload["concurrency"] == 2
    assert auto_payload["concurrency_profile"] == "auto"
    assert canonical_sha256(effective_auto.to_dict()) != canonical_sha256(legacy.to_dict())

    effective_conservative = RenderSettings(concurrency=1, concurrency_profile="conservative")
    assert effective_conservative.to_dict()["concurrency_profile"] == "conservative"
    assert canonical_sha256(effective_conservative.to_dict()) != canonical_sha256(
        default_manual.to_dict()
    )


def test_render_settings_reject_invalid_profile_and_conflicts() -> None:
    with pytest.raises(ValueError, match="concurrency_profile"):
        RenderSettings(concurrency_profile="turbo")
    with pytest.raises(ValueError, match="positive integer"):
        RenderSettings(concurrency=0)
    with pytest.raises(ValueError, match="positive integer"):
        RenderSettings(concurrency=True)  # type: ignore[arg-type]
    with pytest.raises(ValueError, match="explicit concurrency conflicts"):
        RenderSettings(concurrency=2, concurrency_profile="auto", concurrency_explicit=True)
    with pytest.raises(ValueError, match="explicit concurrency conflicts"):
        RenderSettings(
            concurrency=1, concurrency_profile="conservative", concurrency_explicit=True
        )


def test_cli_concurrency_profile_flags_and_conflict() -> None:
    parser = _build_parser()
    defaults = _request(parser.parse_args(["run", "--review-policy", "not_required"]))
    assert defaults.render.concurrency == 1
    assert defaults.render.concurrency_profile == "manual"
    assert defaults.render.concurrency_explicit is False

    explicit = _request(
        parser.parse_args(
            ["run", "--review-policy", "not_required", "--concurrency", "2"]
        )
    )
    assert explicit.render.concurrency == 2
    assert explicit.render.concurrency_explicit is True
    assert "concurrency_profile" not in explicit.render.to_dict()

    auto = _request(
        parser.parse_args(
            [
                "run",
                "--review-policy",
                "not_required",
                "--concurrency-profile",
                "auto",
                "--concurrency-history",
                "/tmp/history.jsonl",
            ]
        )
    )
    assert auto.render.concurrency == 1
    assert auto.render.concurrency_profile == "auto"
    assert auto.render.concurrency_explicit is False
    assert auto.render.concurrency_history_path == Path("/tmp/history.jsonl")
    assert resolved_render_settings(auto).concurrency_profile == "auto"
    assert resolved_render_settings(auto).concurrency_history_path == Path(
        "/tmp/history.jsonl"
    )

    with pytest.raises(ValueError, match="explicit concurrency conflicts"):
        _request(
            parser.parse_args(
                [
                    "run",
                    "--review-policy",
                    "not_required",
                    "--concurrency",
                    "2",
                    "--concurrency-profile",
                    "auto",
                ]
            )
        )


def test_selector_bridge_invokes_node_once_with_structured_request(tmp_path: Path) -> None:
    decision = _decision(2)
    import json

    runner = _FakeRunner(CommandResult(command=[], returncode=0, stdout=json.dumps(decision)))
    result = select_concurrency(
        profile="auto",
        default_concurrency=1,
        render={"targetId": "t", "compositionId": "c"},
        thermal_report={"status": "disabled", "enabled": False, "ok": True},
        graphics_report={"selected": {"backend": "swiftshader"}},
        history_path=tmp_path / "benchmarks.jsonl",
        runner=runner,  # type: ignore[arg-type]
    )
    assert result["selected_concurrency"] == 2
    assert len(runner.calls) == 1
    command, _timeout = runner.calls[0]
    assert command[0] == "node"
    assert command[1].endswith("remotion-entry/scripts/concurrency-selector.cjs")
    assert command[2] == "select"
    assert command[3] == "--request-json"
    request = json.loads(command[4])
    assert request["profile"] == "auto"
    assert request["defaultConcurrency"] == 1
    assert request["historyPath"] == str(tmp_path / "benchmarks.jsonl")
    assert request["thermalReport"]["status"] == "disabled"
    assert request["graphicsReport"]["selected"]["backend"] == "swiftshader"
    assert "manualConcurrency" not in request

    with pytest.raises(ValueError, match="concurrency profile"):
        select_concurrency(profile="turbo", runner=runner)  # type: ignore[arg-type]

    failing = _FakeRunner(CommandResult(command=[], returncode=1, stderr="boom"))
    with pytest.raises(ConcurrencyError) as excinfo:
        select_concurrency(profile="auto", runner=failing)  # type: ignore[arg-type]
    assert excinfo.value.code == "concurrency_selector_failed"

    bad = _FakeRunner(CommandResult(command=[], returncode=0, stdout="not json"))
    with pytest.raises(ConcurrencyError) as bad_info:
        select_concurrency(profile="auto", runner=bad)  # type: ignore[arg-type]
    assert bad_info.value.code == "concurrency_selector_invalid_output"

    with pytest.raises(ConcurrencyError):
        decision_selected_concurrency({"selected_concurrency": 0})


def _render_settings_for(tmp_path: Path, **overrides: Any) -> RenderSettings:
    values: dict[str, Any] = {
        "node_binary": "node",
        "remotion_cli": tmp_path / "cli.js",
        "remotion_entry": tmp_path / "index.ts",
        "remotion_entry_root": tmp_path,
        "thermal": ThermalSettings(enabled=False),
    }
    values.update(overrides)
    (tmp_path / "cli.js").write_text("// fake\n", encoding="utf-8")
    (tmp_path / "index.ts").write_text("// fake\n", encoding="utf-8")
    return RenderSettings(**values)


def test_render_video_only_uses_selected_concurrency_and_reports_decision(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    props = tmp_path / "props.json"
    props.write_text(
        '{"production":{"id":"demo","width":160,"height":240,"fps":30,'
        '"shots":[{"durationInFrames":30},{"durationInFrames":30}]}}',
        encoding="utf-8",
    )
    output = tmp_path / "out.mp4"
    monkeypatch.setattr(video_renderer, "probe_graphics", lambda *a, **k: _graphics_report())
    monkeypatch.setattr(video_renderer, "ProcessRunner", _FakeProcessRunner)
    captured: list[dict[str, Any]] = []

    def fake_select(**kwargs: Any) -> dict[str, Any]:
        captured.append(kwargs)
        return _decision(2)

    monkeypatch.setattr(video_renderer, "select_concurrency", fake_select)
    settings = _render_settings_for(
        tmp_path, concurrency=1, concurrency_profile="auto"
    )
    result = video_renderer.render_video_only(
        settings, props_path=props, output_path=output
    )
    assert len(captured) == 1
    call = captured[0]
    assert call["profile"] == "auto"
    assert call["manual_concurrency"] is None
    assert call["default_concurrency"] == 1
    assert call["render"]["targetId"] == "stage6-video"
    assert call["render"]["frameCount"] == 60
    assert call["render"]["scene_key"] == "stage6-studio-film:demo"
    assert call["thermal_report"]["status"] == "disabled"
    assert call["graphics_report"]["selected"]["backend"] == "swiftshader"
    assert "--concurrency=2" in result.command
    assert result.concurrency is not None
    assert result.concurrency["selected_concurrency"] == 2


def test_render_video_only_manual_explicit_preserves_value(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    props = tmp_path / "props.json"
    props.write_text('{"production":{"id":"demo","shots":[]}}', encoding="utf-8")
    output = tmp_path / "out.mp4"
    monkeypatch.setattr(video_renderer, "probe_graphics", lambda *a, **k: _graphics_report())
    monkeypatch.setattr(video_renderer, "ProcessRunner", _FakeProcessRunner)
    captured: list[dict[str, Any]] = []

    def fake_select(**kwargs: Any) -> dict[str, Any]:
        captured.append(kwargs)
        return _decision(3, profile="manual")

    monkeypatch.setattr(video_renderer, "select_concurrency", fake_select)
    settings = _render_settings_for(tmp_path, concurrency=3, concurrency_profile="manual")
    result = video_renderer.render_video_only(
        settings, props_path=props, output_path=output
    )
    assert captured[0]["manual_concurrency"] == 3
    assert "--concurrency=3" in result.command


def test_render_video_only_selector_abort_prevents_renderer_start(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    props = tmp_path / "props.json"
    props.write_text('{"production":{}}', encoding="utf-8")
    output = tmp_path / "out.mp4"
    monkeypatch.setattr(video_renderer, "probe_graphics", lambda *a, **k: _graphics_report())
    _FakeProcessRunner.instances.clear()
    monkeypatch.setattr(video_renderer, "ProcessRunner", _FakeProcessRunner)
    monkeypatch.setattr(
        video_renderer,
        "select_concurrency",
        lambda **kwargs: {
            "action": "abort",
            "error_code": "thermal_preflight_failed",
            "message": "too hot",
        },
    )
    settings = _render_settings_for(tmp_path, concurrency_profile="auto")
    with pytest.raises(VideoRenderError) as excinfo:
        video_renderer.render_video_only(settings, props_path=props, output_path=output)
    assert excinfo.value.code == "thermal_preflight_failed"
    assert all(not runner.calls for runner in _FakeProcessRunner.instances)
    assert not output.exists()


def test_stage6_identity_hashes_effective_concurrency(tmp_path: Path) -> None:
    video = tmp_path / "video.mp4"
    video.write_bytes(b"video-bytes")
    plan = ProductionPlan(
        schema_version="1.0",
        invocation_id="inv",
        run_id="run",
        project_id="project",
        production_snapshot_path=str(tmp_path / "prod.json"),
        production_sha256="a" * 64,
        production_canonical_sha256="b" * 64,
        production_generated=False,
        timeline={"fps": 30, "width": 160, "height": 240},
        review_policy="not_required",
        selected_review_frames=(),
        stage3_run_dir=None,
        review_root=None,
        audio_handoff_path=None,
        output_path=None,
        reuse_video_path=None,
        workspace_root=str(tmp_path),
        run_dir=str(tmp_path),
        render_settings={},
        audio_tools={},
        stage2_source_tree_sha256="c" * 64,
        toolchain_fingerprint="d" * 64,
        capability_report={},
        audio_handoff_fingerprint=None,
        gate_expectations={},
    )
    request = ProductionRequest(
        review_policy="not_required",
        render=RenderSettings(
            remotion_cli=tmp_path / "cli.js",
            remotion_entry=tmp_path / "index.ts",
            remotion_entry_root=tmp_path,
            concurrency=1,
            concurrency_profile="auto",
        ),
    )
    requested = resolved_render_settings(request)
    effective = replace(requested, concurrency=2, concurrency_explicit=False)
    identity = _identity_for(
        plan,
        request,
        video,
        "decoded-fingerprint",
        90,
        render_settings=effective,
    )
    assert identity.render_settings_sha256 == canonical_sha256(effective.to_dict())
    assert identity.render_settings_sha256 != canonical_sha256(requested.to_dict())
    assert identity.render_settings_sha256 == canonical_sha256(
        {**effective.to_dict(), "concurrency": 2}
    )

    manual_request = ProductionRequest(
        review_policy="not_required",
        render=RenderSettings(
            remotion_cli=tmp_path / "cli.js",
            remotion_entry=tmp_path / "index.ts",
            remotion_entry_root=tmp_path,
            concurrency=2,
        ),
    )
    manual_identity = _identity_for(
        plan, manual_request, video, "decoded-fingerprint", 90
    )
    assert manual_identity.render_settings_sha256 == canonical_sha256(
        resolved_render_settings(manual_request).to_dict()
    )
