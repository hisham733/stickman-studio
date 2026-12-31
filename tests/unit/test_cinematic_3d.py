import json
import wave
from pathlib import Path

import pytest

from stickman_studio.pipeline.production.renderer_policy import resolve_renderer
from stickman_studio.pipeline.production.video_contract import fingerprint_video_dependencies
from stickman_studio.pipeline.review.source import StaleCinemaSource, check_cinema_source
from tests.unit.test_stills_dependencies import _plan_and_key, _tree, _write

PRODUCTION = Path(__file__).resolve().parents[2] / "productions/turbofan_3d"
GPU = dict(renderer_mode="hybrid", graphics_profile="fast", graphics_output_policy="gpu_native")


def test_cinema_policy_and_audio_clock():
    payload = json.loads((PRODUCTION / "studio_production.json").read_text())
    selection = resolve_renderer(payload)
    assert selection.supported and selection.monitor_gpu and selection.gpu_stop_c == 88
    with wave.open(str(PRODUCTION / "mix.wav")) as audio:
        assert audio.getparams()[:4] == (2, 2, 48000, 5760000)
        for i, shot in enumerate(payload["shots"]):
            assert shot["params"]["start"] * 1600 == i * 360000
            assert any(audio.readframes(360000))
        assert audio.tell() == audio.getnframes()
    for wrong in ("svg", "webgl2"):
        assert not resolve_renderer({**payload, "renderer": wrong}).supported
    payload["shots"][3]["params"]["start"] += 1
    assert not resolve_renderer(payload).supported


def test_cinema_source_invalidates_still_video_and_review(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    entry, _ = _tree(tmp_path)
    payload = {"shots": [{"params": {"variant": "cinematic-3d"}}]}
    from stickman_studio.pipeline.production.renderer_policy import _RENDERER_SOURCE_FILES

    for _, relative in _RENDERER_SOURCE_FILES:
        _write(entry / relative, "export const value = 1;\n")
    for filename in ("geometry.ts", "lighting.ts", "stage.ts", "turbofan.ts", "Cinema.tsx", "TurbofanStage.tsx"):
        path = entry / "src/studio/cinema" / filename
        _write(path, "export const value = 1;\n")
        toolchain, _, _, key, _ = _plan_and_key(entry, tmp_path, **GPU)
        video = fingerprint_video_dependencies(entry_root=entry, **GPU)
        check_cinema_source(payload, toolchain.to_dict(), entry)
        _write(path, "export const value = 2;\n")
        assert _plan_and_key(entry, tmp_path, **GPU)[3] != key
        current = fingerprint_video_dependencies(entry_root=entry, **GPU)
        assert current.renderer_identity_sha256 != video.renderer_identity_sha256
        assert current.remotion_source_tree_sha256 != video.remotion_source_tree_sha256
        with pytest.raises(StaleCinemaSource):
            check_cinema_source(payload, toolchain.to_dict(), entry)
        check_cinema_source({"shots": [{"params": {"subject": "turbofan-engine"}}]}, {}, entry)
