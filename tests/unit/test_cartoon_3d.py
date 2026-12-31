import json
from pathlib import Path

import pytest

from stickman_studio.pipeline.production.renderer_policy import resolve_renderer
from stickman_studio.pipeline.production.video_contract import fingerprint_video_dependencies
from stickman_studio.pipeline.review.source import (
    StaleCartoonSource,
    StaleCinemaSource,
    check_cinema_source,
)
from tests.unit.test_stills_dependencies import _plan_and_key, _tree, _write

PRODUCTION = Path(__file__).resolve().parents[2] / "productions/elevator"
GPU = dict(renderer_mode="hybrid", graphics_profile="fast", graphics_output_policy="gpu_native")


def test_cartoon_elevator_policy_and_timeline():
    payload = json.loads((PRODUCTION / "studio_production.json").read_text())
    selection = resolve_renderer(payload)
    assert selection.supported and selection.mode == "hybrid"
    assert selection.monitor_gpu and selection.gpu_stop_c == 88
    assert len(payload["shots"]) == 5
    total = 0
    for shot in payload["shots"]:
        params = shot["params"]
        assert params["subject"] == "elevator"
        assert params["variant"] == "cartoon-3d"
        assert params["start"] == total
        assert all(params[key].strip() for key in ("heading", "first", "second", "label"))
        total += shot["durationInFrames"]
    assert total == 450
    for wrong in ("svg", "webgl2"):
        assert not resolve_renderer({**payload, "renderer": wrong}).supported

    gap = json.loads(json.dumps(payload))
    gap["shots"][2]["params"]["start"] += 1
    assert not resolve_renderer(gap).supported

    long = json.loads(json.dumps(payload))
    long["shots"][-1]["durationInFrames"] += 1
    assert not resolve_renderer(long).supported

    blank = json.loads(json.dumps(payload))
    blank["shots"][0]["params"]["second"] = "  "
    assert not resolve_renderer(blank).supported

    for field, value in (("width", 720), ("height", 1280), ("fps", 24)):
        wrong_size = {**payload, field: value}
        assert not resolve_renderer(wrong_size).supported

    # The existing cinematic turbofan contract remains untouched.
    turbofan = json.loads((PRODUCTION.parent / "turbofan_3d/studio_production.json").read_text())
    assert resolve_renderer(turbofan).supported


def test_cartoon_source_invalidates_still_video_and_review(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    entry, _ = _tree(tmp_path)
    payload = {"shots": [{"params": {"variant": "cartoon-3d"}}]}
    from stickman_studio.pipeline.production.renderer_policy import _RENDERER_SOURCE_FILES

    for _, relative in _RENDERER_SOURCE_FILES:
        _write(entry / relative, "export const value = 1;\n")
    cartoon_files = (
        "Cartoon.tsx", "index.ts", "materials.ts", "math.ts",
        "primitives.ts", "scene.ts", "shaders.ts", "stage.ts",
    )
    for filename in cartoon_files:
        _write(entry / "src/studio/cartoon" / filename, "export const value = 1;\n")
    toolchain, _, _, key, _ = _plan_and_key(entry, tmp_path, **GPU)
    video = fingerprint_video_dependencies(entry_root=entry, **GPU)
    check_cinema_source(payload, toolchain.to_dict(), entry)
    for filename in cartoon_files:
        path = entry / "src/studio/cartoon" / filename
        _write(path, "export const value = 2;\n")
        assert _plan_and_key(entry, tmp_path, **GPU)[3] != key
        current = fingerprint_video_dependencies(entry_root=entry, **GPU)
        assert current.renderer_identity_sha256 != video.renderer_identity_sha256
        assert current.remotion_source_tree_sha256 != video.remotion_source_tree_sha256
        with pytest.raises(StaleCartoonSource) as caught:
            check_cinema_source(payload, toolchain.to_dict(), entry)
        assert isinstance(caught.value, StaleCinemaSource)
        assert "Cartoon" in str(caught.value)
        # Restore and verify the payload is accepted again.
        _write(path, "export const value = 1;\n")
        freshly_built = _plan_and_key(entry, tmp_path, **GPU)[0]
        check_cinema_source(payload, freshly_built.to_dict(), entry)


def test_elevator_audio_plan_and_handoff_clock():
    plan = json.loads((PRODUCTION / "audio_sources/audio_plan.json").read_text())
    assert plan["timeline"] == {"duration_seconds": 15.0, "fps": 30.0, "frame_count": 450}
    cues = plan["cues"]
    voice = [c for c in cues if c["kind"] == "voice"]
    sfx = [c for c in cues if c["kind"] == "sfx"]
    assert len(voice) == 5 and len(sfx) == 5
    windows = [(0.0, 3.0), (3.0, 6.0), (6.0, 10.0), (10.0, 13.0), (13.0, 15.0)]
    for i, cue in enumerate(voice):
        assert windows[i][0] <= cue["start_seconds"] < windows[i][1]
        assert cue["start_seconds"] + cue["duration_seconds"] <= windows[i][1] + 0.021
        assert cue["scene_id"] == f"s{i + 1:02d}"
    for cue, (start, end) in zip(sfx, windows):
        assert cue["start_seconds"] == start and cue["duration_seconds"] == end - start
    handoff = json.loads((PRODUCTION / "audio_master/audio-handoff.json").read_text())
    assert handoff["status"] == "passed"
    assert handoff["duration_seconds"] == 15.0
    assert handoff["sample_rate"] == 48000 and handoff["channels"] == 2
    assert handoff["wav_validation_status"] == "passed"
    assert handoff["aac_validation_status"] == "passed"
    assert -17.0 <= handoff["integrated_lufs"] <= -15.0
    assert handoff["true_peak_dbtp"] <= -1.0
    assert Path(handoff["aac_path"]).is_file()
