"""Mock-only Stage 6 integration tests for Stage 7.6.4A video/remux reuse."""

from __future__ import annotations

import copy
import hashlib
import json
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.audio.models import (
    AudioHandoff,
    AudioProfile,
    AudioToolConfig,
    VideoFrameFingerprint,
)
from stickman_studio.pipeline.audio.probe import (
    ProbedAudioStream,
    ProbedMedia,
    ProbedVideoStream,
)
from stickman_studio.pipeline.production import final_mux_cache as final_mux_module
from stickman_studio.pipeline.production import gates as gates_module
from stickman_studio.pipeline.production import service as service_module
from stickman_studio.pipeline.production import video_cache as video_cache_module
from stickman_studio.pipeline.production import video_integrity as integrity_module
from stickman_studio.pipeline.production.errors import VideoRenderError
from stickman_studio.pipeline.production.models import (
    CapabilityReport,
    ProductionRequest,
    RemuxStageResult,
    RenderSettings,
    VideoRenderResult,
)
from stickman_studio.pipeline.production.planner import build_plan
from stickman_studio.pipeline.production.video_cache import (
    VideoArtifactEvidence,
    build_artifact_identity_payload,
)
from stickman_studio.pipeline.production.video_contract import (
    VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION,
)
from stickman_studio.pipeline.production.workspace import ProductionWorkspace
from stickman_studio.utils.files import sha256_file
from tests.fixtures.production.video_fixture import (
    graphics_report,
    make_contract,
    make_production_fixture,
)


def _fp_for(path: Path, frame_count: int) -> VideoFrameFingerprint:
    digest = hashlib.sha256(Path(path).read_bytes()).hexdigest()
    return VideoFrameFingerprint(
        fingerprint=digest,
        frame_count=frame_count,
        method="framemd5-decoded-frame-chain",
    )


def _make_handoff(aac_path: Path, *, audio_label: bytes) -> AudioHandoff:
    aac_path.parent.mkdir(parents=True, exist_ok=True)
    aac_path.write_bytes(audio_label)
    return AudioHandoff(
        handoff_id="handoff-test",
        status="passed",
        plan_digest="p" * 64,
        profile=AudioProfile.streaming(),
        toolchain_fingerprint="f" * 64,
        master_key="m" * 64,
        wav_path=str(aac_path.parent / "master.wav"),
        wav_sha256="b" * 64,
        wav_size_bytes=10,
        aac_path=str(aac_path),
        aac_sha256=hashlib.sha256(audio_label).hexdigest(),
        aac_size_bytes=len(audio_label),
        wav_validation_path=str(aac_path.parent / "wav-validation.json"),
        aac_validation_path=str(aac_path.parent / "aac-validation.json"),
        wav_validation_status="passed",
        aac_validation_status="passed",
        duration_seconds=1.0,
        sample_rate=48000,
        channels=2,
        integrated_lufs=-16.0,
        true_peak_dbtp=-2.0,
    )


class ServiceHarness:
    def __init__(self, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
        self.tmp_path = tmp_path
        self.monkeypatch = monkeypatch
        self.fixture = make_production_fixture(tmp_path)
        self.caps: CapabilityReport = self.fixture["caps"]
        self.base_request: ProductionRequest = self.fixture["request"]
        self.graphics = graphics_report()
        self.timeline = dict(self.fixture["plan"].timeline)
        self.handoff = _make_handoff(
            tmp_path / "audio-v1" / "audio.m4a", audio_label=b"aac-v1"
        )
        self.calls = {
            "render": 0,
            "video_qa": 0,
            "remux": 0,
            "final_qa": 0,
            "graphics_probe": 0,
        }
        self.render_error: Exception | None = None
        self.probe_graphics_error: Exception | None = None
        self._run_counter = 0
        self._install()

    def _graphics_probe(self, *args: Any, **kwargs: Any) -> dict[str, Any]:
        self.calls["graphics_probe"] += 1
        if self.probe_graphics_error is not None:
            raise self.probe_graphics_error
        return copy.deepcopy(self.graphics)

    def _fake_probe_media(
        self, path: Path, *, tools: Any = None, runner: Any = None
    ) -> ProbedMedia:
        profile = self.handoff.profile
        timeline = self.timeline
        return ProbedMedia(
            path=str(path),
            container="mp4",
            duration_seconds=float(timeline.get("duration_seconds", 1.0)),
            start_time_seconds=0.0,
            audio=ProbedAudioStream(
                codec="aac",
                sample_rate=profile.sample_rate,
                channels=profile.channels,
                channel_layout="stereo",
                duration_seconds=float(timeline.get("duration_seconds", 1.0)),
                start_time_seconds=0.0,
                bit_rate=160000,
            ),
            video=ProbedVideoStream(
                codec="h264",
                width=int(timeline["width"]),
                height=int(timeline["height"]),
                duration_seconds=float(timeline.get("duration_seconds", 1.0)),
                start_time_seconds=0.0,
                frame_rate=float(timeline["fps"]),
            ),
        )

    def _fake_decode(
        self, path: Path, *, tools: Any = None, runner: Any = None
    ) -> VideoFrameFingerprint:
        return _fp_for(path, int(self.timeline["durationInFrames"]))

    def _fake_render(
        self,
        settings: RenderSettings,
        *,
        props_path: Path,
        output_path: Path,
        cancel_event: Any = None,
        graphics_report_arg: Any = None,
        **kwargs: Any,
    ) -> VideoRenderResult:
        # Service passes graphics_report keyword; accept both names defensively.
        provided_graphics = kwargs.get("graphics_report", graphics_report_arg)
        self.calls["render"] += 1
        if self.render_error is not None:
            raise self.render_error
        output_path.parent.mkdir(parents=True, exist_ok=True)
        props_bytes = Path(props_path).read_bytes()
        payload = (
            b"VIDEO:"
            + props_bytes
            + repr(
                (
                    settings.codec,
                    settings.crf,
                    settings.preset,
                    settings.graphics.profile,
                    settings.graphics.output_policy,
                    provided_graphics.get("selected", {}).get("backend")
                    if isinstance(provided_graphics, dict)
                    else None,
                )
            ).encode("utf-8")
        )
        output_path.write_bytes(payload)
        graphics = (
            copy.deepcopy(provided_graphics)
            if isinstance(provided_graphics, dict)
            else copy.deepcopy(self.graphics)
        )
        return VideoRenderResult(
            path=str(output_path.resolve()),
            sha256=sha256_file(output_path),
            size_bytes=output_path.stat().st_size,
            command=["fake-remotion", "render", str(output_path)],
            elapsed_seconds=0.01,
            reused=False,
            graphics=graphics,
            thermal={"status": "disabled", "enabled": False, "ok": True},
            concurrency={
                "selected_concurrency": settings.concurrency,
                "requested_profile": settings.concurrency_profile,
            },
        )

    def _fake_vqa(
        self,
        path: Path,
        *,
        timeline: dict[str, Any],
        tools: AudioToolConfig,
        runner: Any = None,
        verification_ledger: Any = None,
        verification_source: str = "video_only_qa",
    ) -> dict[str, Any]:
        self.calls["video_qa"] += 1
        if verification_ledger is not None:
            fp = verification_ledger.verify(
                path, tools=tools, source=verification_source
            )
        else:
            fp = _fp_for(path, int(timeline["durationInFrames"]))
        return {
            "ok": True,
            "checks": [{"name": "fake_qa", "ok": True, "detail": "ok"}],
            "issues": [],
            "decoded_frame_fingerprint": fp.fingerprint,
            "frame_count": fp.frame_count,
        }

    def _fake_remux(
        self,
        *,
        video_path: Path,
        handoff: AudioHandoff,
        staged_output: Path,
        timeline: dict[str, Any],
        tools: AudioToolConfig,
        cancel_event: Any = None,
        verification_ledger: Any = None,
    ) -> RemuxStageResult:
        self.calls["remux"] += 1
        if verification_ledger is not None:
            before = verification_ledger.verify(
                video_path, tools=tools, source="audio_remux_before"
            )
        else:
            before = _fp_for(video_path, int(timeline["durationInFrames"]))
        staged_output.parent.mkdir(parents=True, exist_ok=True)
        # Copying the exact video bytes models copy-only stream preservation.
        staged_output.write_bytes(Path(video_path).read_bytes())
        frame_count = int(timeline["durationInFrames"])
        after = _fp_for(staged_output, frame_count)
        command = [
            tools.ffmpeg_binary,
            "-y",
            "-i",
            str(video_path),
            "-i",
            str(handoff.aac_path),
            "-map",
            "0:v:0",
            "-map",
            "1:a:0",
            "-c:v",
            "copy",
            "-c:a",
            "copy",
            "-movflags",
            "+faststart",
            "-f",
            "mp4",
            str(staged_output),
        ]
        return RemuxStageResult(
            status="passed",
            output_path=str(staged_output.resolve()),
            command=command,
            command_validated_copy_only=True,
            video_fingerprint_before=before.fingerprint,
            video_fingerprint_after=after.fingerprint,
            frame_count_before=before.frame_count,
            frame_count_after=after.frame_count,
            metrics={"codec": "aac", "integrated_lufs": -16.0},
            issues=(),
            remux_elapsed_seconds=0.001,
            post_validation_seconds=0.001,
            integrity_seconds=0.001,
            reused=False,
        )

    def _fake_final_qa(
        self,
        path: Path,
        *,
        timeline: dict[str, Any],
        profile: AudioProfile,
        tools: AudioToolConfig,
        remux: RemuxStageResult,
        runner: Any = None,
    ) -> dict[str, Any]:
        self.calls["final_qa"] += 1
        exists = Path(path).is_file()
        return {
            "ok": bool(exists and remux.status == "passed"),
            "checks": [{"name": "fake_final_qa", "ok": exists}],
            "issues": [],
            "media": {},
        }

    def _install(self) -> None:
        m = self.monkeypatch
        m.setattr(service_module, "probe_graphics", self._graphics_probe)
        m.setattr(gates_module, "probe_graphics", self._graphics_probe)
        m.setattr(
            gates_module,
            "check_handoff_for_gate",
            lambda *a, **k: (
                self.handoff,
                [],
                {
                    "handoff_path": self.handoff.aac_path,
                    "handoff_profile": self.handoff.profile.to_dict(),
                    "handoff_aac_sha256": self.handoff.aac_sha256,
                },
            ),
        )
        m.setattr(service_module, "render_video_only", self._fake_render)
        m.setattr(service_module, "video_only_qa", self._fake_vqa)
        m.setattr(service_module, "perform_audio_remux", self._fake_remux)
        m.setattr(service_module, "final_mp4_qa", self._fake_final_qa)
        m.setattr(video_cache_module, "probe_media_file", self._fake_probe_media)
        m.setattr(video_cache_module, "decoded_video_frame_fingerprint", self._fake_decode)
        m.setattr(final_mux_module, "probe_media_file", self._fake_probe_media)
        m.setattr(final_mux_module, "decoded_video_frame_fingerprint", self._fake_decode)
        m.setattr(integrity_module, "decoded_video_frame_fingerprint", self._fake_decode)

    def request(
        self,
        *,
        render_overrides: dict[str, Any] | None = None,
        production_path: Path | None = None,
        request_overrides: dict[str, Any] | None = None,
    ) -> ProductionRequest:
        self._run_counter += 1
        n = self._run_counter
        renders = self.base_request.render
        if render_overrides:
            renders = replace(renders, **render_overrides)
        out_root = self.tmp_path / "outputs"
        out_root.mkdir(exist_ok=True)
        ws_root = self.tmp_path / "run-workspaces"
        values: dict[str, Any] = {
            "production_path": production_path or self.base_request.production_path,
            "review_policy": "not_required",
            "workspace_root": ws_root,
            "run_dir": ws_root / f"run-{n}",
            "output_path": out_root / f"out-{n}.mp4",
            "project_root": self.base_request.project_root,
            "render": renders,
            "audio_tools": self.base_request.audio_tools,
        }
        if request_overrides:
            values.update(request_overrides)
        return ProductionRequest(**values)

    def run(
        self,
        *,
        request: ProductionRequest | None = None,
        caps: CapabilityReport | None = None,
        production_payload: dict[str, Any] | None = None,
    ) -> Any:
        active_caps = caps or self.caps
        active_request = request or self.request()
        if production_payload is not None:
            production_path = self.tmp_path / f"production-{self._run_counter}.json"
            production_path.write_text(
                json.dumps(production_payload, indent=2) + "\n", encoding="utf-8"
            )
            active_request = replace(active_request, production_path=production_path)
        # Keep fake media/probe timeline aligned with the active capabilities.
        self.timeline = dict(active_caps.timeline)
        return service_module.run_production(active_request, capabilities=active_caps)


@pytest.fixture
def harness(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> ServiceHarness:
    return ServiceHarness(tmp_path, monkeypatch)


def _production_payload(harness: ServiceHarness) -> dict[str, Any]:
    assert harness.base_request.production_path is not None
    return json.loads(Path(harness.base_request.production_path).read_text("utf-8"))


def test_first_miss_store_repeat_hit_and_no_renderer_invocation(
    tmp_path: Path, harness: ServiceHarness
) -> None:
    first = harness.run()
    assert first.status == "completed", first.issues
    assert first.video_reused is False
    assert harness.calls["render"] == 1
    assert first.video_cache is not None
    assert first.video_cache["cache_hit"] is False
    assert first.video_cache["render_executed"] is True
    assert first.video_cache["render_skipped"] is False
    assert first.video_cache["stored"] is True
    assert first.video_cache["bytes_stored"] > 0
    assert first.video_cache["schema_version"] == VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION
    assert first.video_cache["key"]
    assert first.remux_cache is not None
    assert first.remux_cache["remux_executed"] is True
    assert first.remux_cache["stored"] is True
    assert first.remux_cache["key"]
    assert first.remux_cache["schema_version"] == "1.0"
    first_key = first.video_cache["key"]

    second = harness.run()
    assert second.status == "completed", second.issues
    assert second.video_reused is True
    assert harness.calls["render"] == 1, "valid video cache hit must not render"
    assert second.video_cache is not None
    assert second.video_cache["cache_hit"] is True
    assert second.video_cache["reason"] == "hit"
    assert second.video_cache["video_reuse_source"] == "persistent_video_cache"
    assert second.video_cache["key"] == first_key
    assert second.video_cache["render_skipped"] is True
    assert second.video_cache["render_executed"] is False
    assert second.video_cache["bytes_reused"] > 0
    assert second.video_cache["lookup_ms"] >= 0
    assert second.video_cache["verification_ms"] >= 0
    assert second.remux_cache is not None
    assert second.remux_cache["cache_hit"] is True
    assert second.remux_cache["remux_reused"] is True
    assert second.remux_cache["remux_executed"] is False
    assert harness.calls["remux"] == 1, "valid final-mux cache hit must not remux"
    assert first.verification is not None
    assert first.verification["decoded_fingerprint_executed"] >= 1
    assert first.verification["decoded_fingerprint_reused"] >= 1
    assert second.verification is not None
    assert second.verification["decoded_fingerprint_reused"] >= 1
    assert second.verification["decoded_fingerprint_executed"] == 0
    assert second.verification["operations"]
    # Final output is published for the second run from the cached final mux.
    assert second.output_path is not None and Path(second.output_path).is_file()


def test_cross_session_cross_workspace_and_cache_disable(
    tmp_path: Path, harness: ServiceHarness
) -> None:
    first = harness.run()
    assert first.status == "completed"
    assert harness.calls["render"] == 1

    # Cross-session/cross-workspace: another run directory/workspace root and
    # output path reuses the same persistent cache entry.
    other_ws = tmp_path / "agent-session-2-workspaces"
    other_out = tmp_path / "agent-session-2-outputs"
    other_out.mkdir()
    cross = harness.run(
        request=harness.request(
            request_overrides={
                "workspace_root": other_ws,
                "run_dir": other_ws / "run",
                "output_path": other_out / "out.mp4",
            }
        )
    )
    assert cross.status == "completed", cross.issues
    assert cross.video_reused is True
    assert cross.video_cache is not None and cross.video_cache["cache_hit"] is True
    assert harness.calls["render"] == 1

    # Cache disabled: ignore the valid entry, render fresh, write nothing new.
    video_root = (
        Path(harness.fixture["project"]) / ".cache" / "stickman-studio" / "video" / "entries"
    )
    entries_before = list(video_root.rglob("manifest.json"))
    disabled = harness.run(
        request=harness.request(render_overrides={"video_cache_enabled": False})
    )
    assert disabled.status == "completed", disabled.issues
    assert disabled.video_reused is False
    assert disabled.video_cache is not None
    assert disabled.video_cache["reason"] == "disabled"
    assert disabled.video_cache["cache_hit"] is False
    assert disabled.video_cache["render_executed"] is True
    assert harness.calls["render"] == 2
    entries_after = list(video_root.rglob("manifest.json"))
    assert entries_after == entries_before


def test_audio_only_change_reuses_video_and_remuxes_new_audio(
    tmp_path: Path, harness: ServiceHarness
) -> None:
    baseline = harness.run()
    assert baseline.status == "completed"
    assert harness.calls["render"] == 1
    assert harness.calls["remux"] == 1

    # Change only the Stage 5 AAC audio artifact.
    harness.handoff = _make_handoff(
        tmp_path / "audio-v2" / "audio.m4a", audio_label=b"aac-v2"
    )
    rendered_before = harness.calls["render"]
    updated = harness.run()
    assert updated.status == "completed", updated.issues
    assert updated.video_reused is True
    assert updated.video_cache is not None and updated.video_cache["cache_hit"] is True
    assert harness.calls["render"] == rendered_before, (
        "audio-only change must never invoke Remotion/video rendering"
    )
    assert harness.calls["remux"] == 2, "changed audio must execute copy-only remux"
    assert updated.remux_cache is not None
    assert updated.remux_cache["cache_hit"] is False
    assert updated.remux_cache["remux_executed"] is True
    assert updated.remux_cache["remux_reused"] is False
    assert updated.remux_cache["key"] != baseline.remux_cache["key"]
    assert updated.remux is not None
    assert updated.remux["status"] == "passed"
    assert updated.remux["command_validated_copy_only"] is True
    command = updated.remux["command"]
    assert command[command.index("-c:v") + 1] == "copy"
    assert command[command.index("-c:a") + 1] == "copy"
    assert updated.output_path is not None and Path(updated.output_path).is_file()


def test_visual_caption_character_camera_and_asset_changes_invalidate(
    tmp_path: Path, harness: ServiceHarness
) -> None:
    baseline = harness.run()
    assert baseline.status == "completed"
    base_key = baseline.video_cache["key"]
    render_calls = harness.calls["render"]

    base_payload = _production_payload(harness)
    mutations = [
        lambda p: p["shots"][1]["dialogue"][0].__setitem__("text", "Changed caption"),
        lambda p: p["characters"]["hero"].__setitem__("name", "Changed Mara"),
        lambda p: p["shots"][0].__setitem__("camera", {"zoom": 1.4, "pan": 0.2}),
    ]
    for mutate in mutations:
        payload = copy.deepcopy(base_payload)
        mutate(payload)
        report = harness.run(production_payload=payload)
        assert report.status == "completed", report.issues
        assert report.video_reused is False
        assert report.video_cache["key"] != base_key
        assert report.video_cache["cache_hit"] is False
        assert report.video_cache["render_executed"] is True
        render_calls += 1
        assert harness.calls["render"] == render_calls

    # Restore visual production, then mutate renderer source/public/font files.
    entry = harness.fixture["entry"]
    system_fonts = harness.fixture["system_fonts"]
    files = [
        (
            entry / "src" / "index.ts",
            "export const entry = 1;\n",
            "export const entry = 9;\n",
        ),
        (
            entry / "public" / "assets" / "texture.png",
            "texture-v1",
            "texture-v2",
        ),
        (
            entry / "public" / "fonts" / "demo.woff2",
            "font-v1",
            "font-v2",
        ),
        (
            system_fonts / "host.ttf",
            "system-font-v1",
            "system-font-v2",
        ),
    ]
    for path, original, changed in files:
        path.write_text(changed, encoding="utf-8")
        report = harness.run(production_payload=base_payload)
        assert report.status == "completed", report.issues
        assert report.video_cache["key"] != base_key
        assert report.video_cache["cache_hit"] is False
        assert harness.calls["render"] == render_calls + 1
        render_calls += 1
        path.write_text(original, encoding="utf-8")

    restored = harness.run(production_payload=base_payload)
    assert restored.status == "completed"
    assert restored.video_cache["key"] == base_key
    assert restored.video_reused is True
    assert harness.calls["render"] == render_calls


def test_fps_resolution_and_incomplete_dependencies(
    tmp_path: Path, harness: ServiceHarness
) -> None:
    baseline = harness.run()
    assert baseline.status == "completed"
    base_key = baseline.video_cache["key"]

    changed_caps = replace(
        harness.caps,
        timeline={
            **harness.caps.timeline,
            "width": 320,
            "height": 480,
            "fps": 24,
            "duration_seconds": 30 / 24.0,
        },
    )
    changed_request = harness.request()
    changed_payload = _production_payload(harness)
    changed_payload["width"] = 320
    changed_payload["height"] = 480
    changed_payload["fps"] = 24
    changed = harness.run(
        request=changed_request, caps=changed_caps, production_payload=changed_payload
    )
    assert changed.status == "completed", changed.issues
    assert changed.video_cache["key"] != base_key
    assert changed.video_cache["cache_hit"] is False
    assert harness.calls["render"] == 2

    # Missing dependency coverage disables lookup/store (fail closed) rather
    # than reusing stale output.
    missing_dependency = harness.tmp_path / "missing-external.tsx"
    incomplete_one = harness.run(
        request=harness.request(
            render_overrides={"external_composition_sources": (missing_dependency,)}
        )
    )
    assert incomplete_one.status == "completed", incomplete_one.issues
    assert incomplete_one.video_reused is False
    assert incomplete_one.video_cache["reason"] == "dependency_incomplete"
    assert incomplete_one.video_cache["render_executed"] is True
    renders_before = harness.calls["render"]
    incomplete_two = harness.run(
        request=harness.request(
            render_overrides={"external_composition_sources": (missing_dependency,)}
        )
    )
    assert incomplete_two.status == "completed"
    assert incomplete_two.video_reused is False
    assert harness.calls["render"] == renders_before + 1
    assert incomplete_two.video_cache["reason"] == "dependency_incomplete"


def test_concurrency_profiles_reuse_and_graphics_mismatch_refusal(
    tmp_path: Path, harness: ServiceHarness
) -> None:
    baseline = harness.run()
    assert baseline.status == "completed"
    assert harness.calls["render"] == 1
    base_key = baseline.video_cache["key"]

    # Non-manual concurrency profile no longer bypasses compatible video reuse:
    # concurrency is execution-only and excluded from the output contract.
    auto = harness.run(
        request=harness.request(
            render_overrides={
                "concurrency_profile": "auto",
                "concurrency": 1,
                "concurrency_explicit": False,
            }
        )
    )
    assert auto.status == "completed", auto.issues
    assert auto.video_reused is True
    assert auto.video_cache["key"] == base_key
    assert auto.video_cache["cache_hit"] is True
    assert harness.calls["render"] == 1
    conservative = harness.run(
        request=harness.request(
            render_overrides={
                "concurrency_profile": "conservative",
                "concurrency": 1,
                "concurrency_explicit": False,
            }
        )
    )
    assert conservative.video_reused is True
    assert harness.calls["render"] == 1

    # Different resolved graphics backend/draft policy is a miss and renders with
    # the new contract; the pixel-locked entry cannot satisfy draft or vice versa.
    harness.graphics = graphics_report(
        profile="fast",
        output_policy="draft",
        kind="hardware",
        gl="angle",
        rendered="ANGLE (NVIDIA, Vulkan)",
    )
    draft = harness.run(
        request=harness.request(
            render_overrides={
                "graphics": replace(
                    harness.base_request.render.graphics,
                    profile="fast",
                    output_policy="draft",
                )
            }
        )
    )
    assert draft.status == "completed", draft.issues
    assert draft.video_reused is False
    assert draft.video_cache["key"] != base_key
    assert draft.video_cache["cache_hit"] is False
    assert draft.video_cache["render_executed"] is True
    assert harness.calls["render"] == 2

    # Requesting pixel-locked with the same hardware report would violate
    # determinism and must not reuse the draft entry; even if probe returns
    # mismatched hardware, the contract key differs and rendering is attempted.
    harness.graphics = graphics_report(
        profile="deterministic",
        output_policy="pixel_locked",
        kind="hardware",
        gl="angle",
        rendered="ANGLE (NVIDIA, Vulkan)",
    )
    locked = harness.run(
        request=harness.request(
            render_overrides={
                "graphics": replace(
                    harness.base_request.render.graphics,
                    profile="deterministic",
                    output_policy="pixel_locked",
                )
            }
        )
    )
    assert locked.status == "completed", locked.issues
    assert locked.video_cache["key"] != draft.video_cache["key"]
    assert harness.calls["render"] == 3
    assert locked.video_cache["cache_hit"] is False


def test_legacy_manual_identity_and_explicit_reuse_failure_behavior(
    tmp_path: Path, harness: ServiceHarness
) -> None:
    baseline = harness.run()
    assert baseline.status == "completed"
    render_calls = harness.calls["render"]

    # Build a legacy manual identity sidecar for an explicit reuse artifact.
    video_path = tmp_path / "explicit-video.mp4"
    video_path.write_bytes(b"explicit-legacy-video-bytes")
    seed_request = harness.request()
    seed_ws = ProductionWorkspace.open(seed_request)
    seed_plan, _ = build_plan(seed_request, seed_ws, harness.caps)
    fp = _fp_for(video_path, int(harness.timeline["durationInFrames"]))
    identity = service_module._identity_for(
        seed_plan, seed_request, video_path, fp.fingerprint, fp.frame_count
    )
    identity_path = tmp_path / "legacy-identity.json"
    identity_path.write_text(json.dumps(identity.to_dict()), encoding="utf-8")

    legacy = harness.run(
        request=harness.request(
            request_overrides={
                "reuse_video_path": video_path,
                "reuse_video_identity_path": identity_path,
            }
        )
    )
    assert legacy.status == "completed", legacy.issues
    assert legacy.video_reused is True
    assert harness.calls["render"] == render_calls
    assert {g.gate: g for g in legacy.gate_results}["G7-video-reuse"].status == "passed"

    # Non-manual profile cannot use a legacy manual identity (new contract required).
    non_manual_legacy = harness.run(
        request=harness.request(
            render_overrides={
                "concurrency_profile": "auto",
                "concurrency": 1,
                "concurrency_explicit": False,
            },
            request_overrides={
                "reuse_video_path": video_path,
                "reuse_video_identity_path": identity_path,
            },
        )
    )
    assert non_manual_legacy.status == "failed"
    assert non_manual_legacy.video_reused is False
    assert harness.calls["render"] == render_calls
    assert any(issue.code == "video_identity_mismatch" for issue in non_manual_legacy.issues)

    # Explicit reuse failure must fail closed and never fall back to automatic
    # cache reuse or fresh rendering, even though a valid persistent entry exists.
    bad_identity_path = tmp_path / "bad-legacy-identity.json"
    bad_payload = identity.to_dict()
    bad_payload["video_sha256"] = "0" * 64
    bad_identity_path.write_text(json.dumps(bad_payload), encoding="utf-8")
    bad_output = tmp_path / "explicit-failure-output.mp4"
    bad_output.parent.mkdir(exist_ok=True)
    explicit_failure = harness.run(
        request=harness.request(
            request_overrides={
                "output_path": bad_output,
                "reuse_video_path": video_path,
                "reuse_video_identity_path": bad_identity_path,
            }
        )
    )
    assert explicit_failure.status == "failed"
    assert explicit_failure.video_reused is False
    assert harness.calls["render"] == render_calls
    assert explicit_failure.video_cache is not None
    assert explicit_failure.video_cache["reason"] == "explicit_reuse_failed"
    assert not bad_output.exists()
    gates = {g.gate: g for g in explicit_failure.gate_results}
    assert gates["G7-video-reuse"].status == "failed"
    assert any(
        issue.code == "video_identity_mismatch" for issue in gates["G7-video-reuse"].issues
    )


def test_explicit_contract_reuse_non_manual_and_missing_fingerprint_fails(
    tmp_path: Path, harness: ServiceHarness
) -> None:
    baseline = harness.run()
    assert baseline.status == "completed"
    render_calls = harness.calls["render"]

    video_path = tmp_path / "explicit-contract-video.mp4"
    video_path.write_bytes(b"explicit-contract-video-bytes")
    fp = _fp_for(video_path, int(harness.timeline["durationInFrames"]))
    contract = make_contract(harness.fixture, graphics=harness.graphics)
    evidence = VideoArtifactEvidence(
        video_sha256=sha256_file(video_path),
        video_size_bytes=video_path.stat().st_size,
        decoded_frame_fingerprint=fp.fingerprint,
        frame_count=fp.frame_count,
        duration_seconds=contract.duration_seconds,
        width=contract.width,
        height=contract.height,
        fps=float(contract.fps),
        graphics_backend=contract.graphics,
        toolchain={
            "toolchain_fingerprint": contract.toolchain_fingerprint,
            "stage2_source_tree_sha256": contract.stage2_source_tree_sha256,
        },
        validation={
            "ok": True,
            "video_only_qa_ok": True,
            "render_status": "completed",
            "thermal_status": "disabled",
        },
        provenance={"source": "explicit-test"},
    )
    identity_payload = build_artifact_identity_payload(contract, evidence)
    identity_path = tmp_path / "contract-identity.json"
    identity_path.write_text(json.dumps(identity_payload), encoding="utf-8")

    non_manual_overrides = {
        "concurrency_profile": "auto",
        "concurrency": 1,
        "concurrency_explicit": False,
    }
    explicit_request = harness.request(
        render_overrides=non_manual_overrides,
        request_overrides={
            "reuse_video_path": video_path,
            "reuse_video_identity_path": identity_path,
        },
    )
    explicit = harness.run(request=explicit_request)
    assert explicit.status == "completed", explicit.issues
    assert explicit.video_reused is True
    assert harness.calls["render"] == render_calls
    assert {g.gate: g for g in explicit.gate_results}["G7-video-reuse"].status == "passed"
    assert explicit.video_cache["video_reuse_source"] == "explicit_contract"

    # Compatible non-manual workspace contract identity is also reusable.
    workspace_request = harness.request(render_overrides=non_manual_overrides)
    workspace = ProductionWorkspace.open(workspace_request)
    (workspace.media_dir / "video-only.mp4").write_bytes(video_path.read_bytes())
    (workspace.state_dir / "video-output-identity.json").write_text(
        json.dumps(identity_payload), encoding="utf-8"
    )
    workspace_report = harness.run(request=workspace_request)
    assert workspace_report.status == "completed", workspace_report.issues
    assert workspace_report.video_reused is True
    assert harness.calls["render"] == render_calls
    assert workspace_report.video_cache["video_reuse_source"] == "workspace_contract"

    # A contract identity missing mandatory decoded fingerprint fails closed.
    bad_payload = copy.deepcopy(identity_payload)
    bad_payload.pop("decoded_frame_fingerprint")
    bad_identity_path = tmp_path / "bad-contract-identity.json"
    bad_identity_path.write_text(json.dumps(bad_payload), encoding="utf-8")
    bad_out = tmp_path / "bad-contract-output.mp4"
    bad_request = harness.request(
        render_overrides=non_manual_overrides,
        request_overrides={
            "output_path": bad_out,
            "reuse_video_path": video_path,
            "reuse_video_identity_path": bad_identity_path,
        },
    )
    failed = harness.run(request=bad_request)
    assert failed.status == "failed"
    assert failed.video_reused is False
    assert harness.calls["render"] == render_calls
    assert failed.video_cache["reason"] == "explicit_reuse_failed"
    assert not bad_out.exists()


def test_corrupt_video_cache_is_ordinary_miss(
    tmp_path: Path, harness: ServiceHarness
) -> None:
    baseline = harness.run()
    assert baseline.status == "completed"
    video_key = baseline.video_cache["key"]
    video_entry_dir = (
        Path(harness.fixture["project"])
        / ".cache"
        / "stickman-studio"
        / "video"
        / "entries"
        / video_key[:2]
        / video_key
    )
    video_manifest = video_entry_dir / "manifest.json"
    video_manifest.write_text("{corrupt", encoding="utf-8")
    before = video_manifest.read_bytes()
    corrupted = harness.run()
    assert corrupted.status == "completed", corrupted.issues
    assert corrupted.video_reused is False
    assert corrupted.video_cache["cache_hit"] is False
    assert corrupted.video_cache["reason"] == "corrupt_manifest"
    assert corrupted.video_cache["render_executed"] is True
    assert harness.calls["render"] == 2
    assert video_manifest.read_bytes() == before


def test_corrupt_final_mux_cache_is_ordinary_miss(
    tmp_path: Path, harness: ServiceHarness
) -> None:
    baseline = harness.run()
    assert baseline.status == "completed"
    final_key = baseline.remux_cache["key"]
    final_dir = (
        Path(harness.fixture["project"])
        / ".cache"
        / "stickman-studio"
        / "video"
        / "final-mux"
        / "entries"
        / final_key[:2]
        / final_key
    )
    final_manifest = final_dir / "manifest.json"
    final_manifest.write_text("{corrupt", encoding="utf-8")
    final_before = final_manifest.read_bytes()
    remux_calls = harness.calls["remux"]
    render_calls = harness.calls["render"]
    second = harness.run()
    assert second.status == "completed", second.issues
    assert second.video_reused is True, "video cache entry stays valid"
    assert second.remux_cache["cache_hit"] is False
    assert second.remux_cache["reason"] == "corrupt_manifest"
    assert second.remux_cache["remux_executed"] is True
    assert harness.calls["remux"] == remux_calls + 1
    assert harness.calls["render"] == render_calls
    assert final_manifest.read_bytes() == final_before


def test_thermal_aborted_render_not_cached_and_reporting_measured(
    tmp_path: Path, harness: ServiceHarness
) -> None:
    harness.render_error = VideoRenderError(
        "video render aborted by thermal protection",
        code="thermal_abort",
        thermal_report={
            "schema_version": "1.0",
            "enabled": True,
            "status": "aborted",
            "ok": False,
            "code": "thermal_abort",
            "abort_reason": "cpu_temperature",
            "abort": {"reason": "cpu_temperature", "message": "too hot"},
            "start_temp_c": 40.0,
            "max_temp_c": 95.0,
            "end_temp_c": 95.0,
            "monitoring_overhead_ms": 1.0,
            "samples": 2,
            "failed_samples": 0,
            "warnings": [],
        },
    )
    failed = harness.run()
    assert failed.status == "failed"
    assert failed.video is None
    cache_root = Path(harness.fixture["project"]) / ".cache" / "stickman-studio" / "video"
    assert not list(cache_root.rglob("video-only.mp4"))
    assert not list(cache_root.rglob("manifest.json"))
    assert failed.video_cache is not None
    assert failed.video_cache["measured"] is True
    assert "estimated_savings_ms" not in failed.video_cache
    assert failed.verification is not None
    assert failed.remux_cache is not None
    assert failed.remux_cache["measured"] is True
