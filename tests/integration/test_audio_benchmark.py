"""Stage 5 60-second real audio benchmark integration test."""

from __future__ import annotations

import json
import shutil
import time
from pathlib import Path

import pytest

from stickman_studio.pipeline.audio.models import (
    AudioCue,
    AudioMasterRequest,
    AudioProfile,
    AudioRemuxRequest,
    AudioValidationRequest,
)
from stickman_studio.pipeline.audio.service import (
    build_validated_master,
    remux_validated_audio,
    validate_audio,
)
from tests.fixtures.audio.audio_factory import (
    make_color_video,
    make_tone_wav,
    write_plan,
)


def _require_ffmpeg() -> None:
    if shutil.which("ffmpeg") is None or shutil.which("ffprobe") is None:
        pytest.fail("ffmpeg/ffprobe are required for Stage 5 benchmark")


def test_60_second_audio_validation_master_cache_and_remux_benchmark(
    tmp_path: Path,
) -> None:
    _require_ffmpeg()
    source = make_tone_wav(tmp_path / "source-60s.wav", duration=60.0)
    cues = tuple(
        AudioCue(
            cue_id=f"cue-{index:02d}",
            kind="voice",
            path=str(source),
            start_seconds=index * 6.0,
            duration_seconds=4.0,
        )
        for index in range(10)
    )
    plan = write_plan(tmp_path / "plan.json", duration=60.0, cues=cues)
    profile = AudioProfile.streaming()
    validation_request = AudioValidationRequest(
        audio_path=source,
        plan_path=plan,
        profile=profile,
        cache_dir=tmp_path / "audio-cache",
        project_root=tmp_path,
        report_dir=tmp_path / "validation-report",
    )

    started = time.monotonic()
    cold_validation = validate_audio(validation_request)
    cold_validation_seconds = round(time.monotonic() - started, 6)
    assert cold_validation.status == "passed", cold_validation.issues
    assert cold_validation.cache_hit is False

    started = time.monotonic()
    warm_validation = validate_audio(validation_request)
    warm_validation_seconds = round(time.monotonic() - started, 6)
    assert warm_validation.status == "passed"
    assert warm_validation.cache_hit is True
    assert "analysis" not in [stage.stage for stage in warm_validation.timing.validation.stages]

    master_request = AudioMasterRequest(
        input_path=source,
        profile=profile,
        cache_dir=tmp_path / "audio-cache",
        project_root=tmp_path,
        report_dir=tmp_path / "master-report",
    )
    started = time.monotonic()
    cold_master = build_validated_master(master_request)
    cold_master_seconds = round(time.monotonic() - started, 6)
    assert cold_master.status == "passed", cold_master.wav_validation.issues
    assert cold_master.aac_validation is not None
    assert cold_master.aac_validation.status == "passed"
    assert cold_master.aac_validation.metrics.codec == "aac"
    assert cold_master.handoff_path is not None

    started = time.monotonic()
    warm_master = build_validated_master(master_request)
    warm_master_seconds = round(time.monotonic() - started, 6)
    assert warm_master.status == "passed"
    assert warm_master.cache_hit is True
    assert warm_master.timing.master_generation.measured is False
    assert warm_master.timing.post_encode_validation.measured is False

    video = make_color_video(tmp_path / "video-60s.mp4", duration=60.0, fps=30, size="160x240")
    output = tmp_path / "remuxed-60s.mp4"
    started = time.monotonic()
    remux = remux_validated_audio(
        AudioRemuxRequest(
            video_path=video,
            handoff_path=Path(cold_master.handoff_path),
            output_path=output,
            project_root=tmp_path,
            report_dir=tmp_path / "remux-report",
        )
    )
    remux_wall_seconds = round(time.monotonic() - started, 6)
    assert remux.status == "passed", remux.issues
    assert remux.video_fingerprint_after is not None
    assert remux.video_fingerprint_after.fingerprint == remux.video_fingerprint_before.fingerprint
    assert remux.audio_validation is not None
    assert remux.audio_validation.status == "passed"
    assert remux.audio_validation.metrics.codec == "aac"

    result = {
        "corpus_seconds": 60.0,
        "sample_rate": 48000,
        "channels": 2,
        "cue_count": 10,
        "cold_validation_seconds": cold_validation_seconds,
        "warm_validation_cache_hit_seconds": warm_validation_seconds,
        "cold_validation_analysis_passes": cold_validation.metrics.analysis_passes,
        "warm_validation_analysis_stages": [
            stage.stage for stage in warm_validation.timing.validation.stages
        ],
        "cold_master_seconds": cold_master_seconds,
        "cold_master_generation_seconds": cold_master.timing.master_generation.seconds,
        "cold_master_post_encode_validation_seconds": (
            cold_master.timing.post_encode_validation.seconds
        ),
        "warm_master_cache_hit_seconds": warm_master_seconds,
        "warm_master_generation_measured": (warm_master.timing.master_generation.measured),
        "remux_wall_seconds": remux_wall_seconds,
        "remux_block_seconds": remux.timing.remux.seconds,
        "post_remux_validation_seconds": (remux.timing.post_encode_validation.seconds),
        "video_integrity_seconds": remux.timing.video_integrity.seconds,
        "video_frames": remux.video_fingerprint_before.frame_count,
        "video_render_measured": remux.timing.video_render.measured,
        "warm_validation_target_0_25s": warm_validation_seconds <= 0.25,
        "cold_validation_target_5s": cold_validation_seconds <= 5.0,
        "remux_target_5s": remux_wall_seconds <= 5.0,
    }
    print("AUDIO_BENCHMARK_JSON=" + json.dumps(result, sort_keys=True))
    assert result["video_render_measured"] is False
    assert result["video_frames"] > 0
    assert result["warm_validation_cache_hit_seconds"] < 1.0
