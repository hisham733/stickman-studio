"""Unit tests for Stage 5 validation/master cache behavior."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from stickman_studio.pipeline.audio.cache import (
    master_cache_key,
    validation_cache_key,
)
from stickman_studio.pipeline.audio.models import (
    AudioProfile,
    AudioValidationRequest,
)
from stickman_studio.pipeline.audio.service import validate_audio
from tests.fixtures.audio.audio_factory import make_tone_wav, write_plan


def _request(tmp_path: Path, **overrides: Any) -> AudioValidationRequest:
    wav = make_tone_wav(tmp_path / "tone.wav", duration=3.0)
    plan = write_plan(tmp_path / "plan.json", duration=3.0)
    values: dict[str, Any] = {
        "audio_path": wav,
        "plan_path": plan,
        "profile": AudioProfile.streaming(),
        "cache_dir": tmp_path / "cache",
        "project_root": tmp_path,
        "report_dir": tmp_path / "report",
    }
    values.update(overrides)
    return AudioValidationRequest(**values)


def test_warm_validation_cache_hit_performs_zero_ffmpeg_work(
    tmp_path: Path, monkeypatch: Any
) -> None:
    request = _request(tmp_path)
    first = validate_audio(request)
    assert first.status == "passed"
    assert first.cache_hit is False
    from stickman_studio.pipeline.audio import service as service_module

    def fail(*args: Any, **kwargs: Any) -> Any:
        raise AssertionError("warm validation cache hit must not probe or analyze")

    monkeypatch.setattr(service_module, "probe_media_file", fail)
    monkeypatch.setattr(service_module, "analyze_audio", fail)
    second = validate_audio(request)
    assert second.status == "passed"
    assert second.cache_hit is True
    stages = [stage.stage for stage in second.timing.validation.stages]
    assert "probe" not in stages
    assert "analysis" not in stages
    assert "cache_lookup" in stages
    assert second.metrics.integrated_lufs == first.metrics.integrated_lufs
    assert Path(str(second.report_json_path)).is_file()


def test_validation_cache_key_depends_on_content_profile_plan_and_toolchain() -> None:
    profile = AudioProfile.streaming()
    base = dict(
        artifact_fingerprint=("a" * 64, 100),
        profile=profile,
        plan_digest="b" * 64,
        toolchain_fingerprint="c" * 64,
        video_fingerprint=None,
        cue_fingerprints={"cue": ("d" * 64, 10)},
        component="validate_input",
    )
    key = validation_cache_key(**base)  # type: ignore[arg-type]
    assert key == validation_cache_key(**base)  # type: ignore[arg-type]
    variants = [
        {**base, "artifact_fingerprint": ("e" * 64, 100)},
        {**base, "profile": AudioProfile.broadcast()},
        {**base, "plan_digest": "f" * 64},
        {**base, "toolchain_fingerprint": "1" * 64},
        {**base, "video_fingerprint": ("2" * 64, 5)},
        {**base, "cue_fingerprints": {"cue": ("3" * 64, 10)}},
    ]
    for variant in variants:
        assert validation_cache_key(**variant) != key  # type: ignore[arg-type]


def test_master_cache_key_depends_on_profile_plan_sources_and_toolchain() -> None:
    profile = AudioProfile.streaming()
    base: dict[str, Any] = {
        "profile": profile,
        "plan_digest": "a" * 64,
        "source_fingerprints": ({"role": "input", "sha256": "b" * 64, "size_bytes": 10},),
        "toolchain_fingerprint": "c" * 64,
    }
    key = master_cache_key(**base)  # type: ignore[arg-type]
    assert key == master_cache_key(**base)  # type: ignore[arg-type]
    for variant in (
        {**base, "profile": AudioProfile.broadcast()},
        {**base, "plan_digest": "d" * 64},
        {**base, "source_fingerprints": ({"role": "input", "sha256": "e" * 64, "size_bytes": 10},)},
        {**base, "toolchain_fingerprint": "f" * 64},
    ):
        assert master_cache_key(**variant) != key  # type: ignore[arg-type]


def test_invalid_cache_entry_is_left_untouched(tmp_path: Path) -> None:
    request = _request(tmp_path)
    first = validate_audio(request)
    entry_dir = tmp_path / "cache" / "validations" / "entries"
    manifest_files = list(entry_dir.rglob("report.json"))
    assert manifest_files
    report_file = manifest_files[0]
    report_file.write_text("{corrupt", encoding="utf-8")
    corrupted = report_file.read_bytes()
    second = validate_audio(request)
    assert second.status == "passed"
    assert second.cache_hit is False
    assert report_file.read_bytes() == corrupted
    assert first.status == "passed"
