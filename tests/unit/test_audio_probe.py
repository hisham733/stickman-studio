"""Unit tests for probe parsers and real audio metric extraction."""

from __future__ import annotations

from pathlib import Path

from stickman_studio.pipeline.audio.models import AudioProfile
from stickman_studio.pipeline.audio.probe import (
    _parse_ebur128,
    _parse_silence,
    analyze_audio,
    probe_media_file,
)
from tests.fixtures.audio.audio_factory import (
    make_silence_wav,
    make_silence_with_tone_wav,
    make_tone_wav,
)


def test_parse_ebur128_summary_and_silence_intervals() -> None:
    stderr = """
    [Parsed_ebur128_0] Summary:

      Integrated loudness:
        I:         -16.2 LUFS
        Threshold: -26.2 LUFS

      Loudness range:
        LRA:         3.5 LU
        Threshold: -36.2 LUFS

      True peak:
        Peak:      -1.1 dBFS
    """
    integrated, lra, peak = _parse_ebur128(stderr)
    assert integrated == -16.2
    assert lra == 3.5
    assert peak == -1.1
    assert _parse_ebur128("Integrated loudness:\n  I: -inf LUFS")[0] is None
    intervals = _parse_silence(
        "silence_start: 0.5\nsilence_end: 2.0 | silence_duration: 1.5\n", 3.0
    )
    assert len(intervals) == 1
    assert intervals[0].start_seconds == 0.5
    assert intervals[0].end_seconds == 2.0


def test_probe_and_analysis_extract_format_loudness_and_clipping(tmp_path: Path) -> None:
    tone = make_tone_wav(tmp_path / "tone.wav", duration=1.5)
    probed = probe_media_file(tone)
    assert probed.audio is not None
    assert probed.audio.codec == "pcm_s16le"
    assert probed.audio.sample_rate == 48000
    assert probed.audio.channels == 2
    assert probed.duration_seconds is not None
    assert abs(probed.duration_seconds - 1.5) < 0.01
    metrics = analyze_audio(tone, profile=AudioProfile.streaming(), probed=probed)
    assert metrics.analysis_passes == 2
    assert metrics.integrated_lufs is not None
    assert metrics.true_peak_dbtp is not None
    assert metrics.clipping_sample_count == 0
    assert metrics.peak_dbfs is not None and metrics.peak_dbfs < 0

    clipped = make_tone_wav(tmp_path / "clipped.wav", duration=1.0, clipped=True)
    clipped_metrics = analyze_audio(clipped, profile=AudioProfile.streaming())
    assert clipped_metrics.clipping_sample_count is not None
    assert clipped_metrics.clipping_sample_count > 0
    assert clipped_metrics.peak_dbfs == 0.0 or (clipped_metrics.peak_dbfs or 0) > -0.1

    silence = make_silence_wav(tmp_path / "silence.wav", duration=1.0)
    silent_metrics = analyze_audio(silence, profile=AudioProfile.streaming())
    assert silent_metrics.integrated_lufs is not None
    assert silent_metrics.integrated_lufs < -60.0
    assert silent_metrics.silence_intervals

    gap = make_silence_with_tone_wav(
        tmp_path / "gap.wav",
        duration=4.0,
        silence_start=1.0,
        silence_end=2.5,
    )
    gap_metrics = analyze_audio(gap, profile=AudioProfile.streaming())
    assert any(
        abs(interval.start_seconds - 1.0) < 0.2 and abs(interval.end_seconds - 2.5) < 0.2
        for interval in gap_metrics.silence_intervals
    )
