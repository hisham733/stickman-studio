"""Mock-only tests for run-scoped decoded fingerprint reuse and remux integrity."""

from __future__ import annotations

import hashlib
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.audio.models import (
    AudioHandoff,
    AudioMetrics,
    AudioProfile,
    AudioToolConfig,
    VideoFrameFingerprint,
)
from stickman_studio.pipeline.audio.probe import ProbedMedia, ProbedVideoStream
from stickman_studio.pipeline.production import audio_adapter
from stickman_studio.pipeline.production.video_integrity import (
    VideoVerificationError,
    VideoVerificationLedger,
)
from stickman_studio.utils.files import sha256_file


def test_verification_ledger_reuses_only_exact_immutable_artifact(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    video = tmp_path / "video-only.mp4"
    video.write_bytes(b"immutable-video-bytes")
    sha = sha256_file(video)
    size = video.stat().st_size
    calls = {"decode": 0}

    def fake_decode(*args: Any, **kwargs: Any) -> VideoFrameFingerprint:
        calls["decode"] += 1
        return VideoFrameFingerprint(
            fingerprint="a" * 64,
            frame_count=30,
            method="framemd5-decoded-frame-chain",
        )

    from stickman_studio.pipeline.production import video_integrity

    monkeypatch.setattr(video_integrity, "decoded_video_frame_fingerprint", fake_decode)
    ledger = VideoVerificationLedger()
    ledger.record(
        video,
        sha256=sha,
        size_bytes=size,
        fingerprint="a" * 64,
        frame_count=30,
        source="cache_lookup",
    )
    first = ledger.verify(
        video,
        tools=AudioToolConfig(),
        expected_sha256=sha,
        expected_size_bytes=size,
        source="video_only_qa",
    )
    second = ledger.verify(
        video,
        tools=AudioToolConfig(),
        expected_sha256=sha,
        expected_size_bytes=size,
        source="audio_remux_before",
    )
    assert first.fingerprint == second.fingerprint == "a" * 64
    assert calls["decode"] == 0
    snapshot = ledger.snapshot()
    assert snapshot["decoded_fingerprint_executed"] == 0
    assert snapshot["decoded_fingerprint_reused"] == 2
    assert [item["source"] for item in snapshot["operations"]] == [
        "video_only_qa",
        "audio_remux_before",
    ]

    # A changed artifact at the same path is a different binding and must decode.
    video.write_bytes(b"different-video-bytes")
    new_sha = sha256_file(video)
    new_size = video.stat().st_size
    with pytest.raises(VideoVerificationError, match="SHA-256"):
        ledger.verify(
            video,
            tools=AudioToolConfig(),
            expected_sha256=sha,
            expected_size_bytes=size,
        )
    result = ledger.verify(
        video,
        tools=AudioToolConfig(),
        expected_sha256=new_sha,
        expected_size_bytes=new_size,
        source="after_change",
    )
    assert result.fingerprint == "a" * 64
    assert calls["decode"] == 1
    snapshot = ledger.snapshot()
    assert snapshot["decoded_fingerprint_executed"] == 1
    assert snapshot["decoded_fingerprint_reused"] == 2

    # allow_decode=False refuses to decode an unbound artifact.
    video.write_bytes(b"another-unbound-artifact")
    with pytest.raises(VideoVerificationError, match="no verified"):
        ledger.verify(video, tools=AudioToolConfig(), allow_decode=False)


def _handoff(aac_path: Path) -> AudioHandoff:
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
        aac_sha256="c" * 64,
        aac_size_bytes=20,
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


def test_remux_reuses_verified_before_fingerprint_and_always_checks_after(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    video = tmp_path / "video-only.mp4"
    video.write_bytes(b"video-bytes")
    aac = tmp_path / "audio.m4a"
    aac.write_bytes(b"aac-bytes")
    staged = tmp_path / "staged.mp4"
    fp = VideoFrameFingerprint(
        fingerprint="d" * 64,
        frame_count=30,
        method="framemd5-decoded-frame-chain",
    )
    calls: list[Path] = []
    monkeypatch.setattr(
        audio_adapter,
        "decoded_video_frame_fingerprint",
        lambda path, *, tools=None, runner=None: (calls.append(Path(path)), fp)[1],
    )

    def fake_remux(
        *,
        video_path: Path,
        audio_master_path: Path,
        output_path: Path,
        profile: AudioProfile,
        tools: AudioToolConfig,
        runner: Any = None,
    ) -> list[str]:
        command = [
            tools.ffmpeg_binary,
            "-i",
            str(video_path),
            "-i",
            str(audio_master_path),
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
            str(output_path),
        ]
        output_path.write_bytes(b"staged-mp4-bytes")
        if runner is not None:
            runner.validated_commands.append(list(command))
            runner.forwarded_commands.append(list(command))
        return command

    monkeypatch.setattr(audio_adapter, "run_remux", fake_remux)
    monkeypatch.setattr(
        audio_adapter,
        "probe_media_file",
        lambda path, *, tools=None, runner=None: ProbedMedia(
            path=str(path),
            container="mp4",
            duration_seconds=1.0,
            start_time_seconds=0.0,
            audio=None,
            video=ProbedVideoStream(
                codec="h264",
                width=160,
                height=240,
                duration_seconds=1.0,
                start_time_seconds=0.0,
                frame_rate=30.0,
            ),
        ),
    )
    monkeypatch.setattr(audio_adapter, "analyze_audio", lambda *a, **k: AudioMetrics())
    monkeypatch.setattr(audio_adapter, "validate_audio_metrics", lambda **k: ([], None, None))

    ledger = VideoVerificationLedger()
    ledger.record(
        video,
        sha256=sha256_file(video),
        size_bytes=video.stat().st_size,
        fingerprint="d" * 64,
        frame_count=30,
        source="cache_lookup",
    )
    result = audio_adapter.perform_audio_remux(
        video_path=video,
        handoff=_handoff(aac),
        staged_output=staged,
        timeline={"duration_seconds": 1.0},
        tools=AudioToolConfig(),
        verification_ledger=ledger,
    )
    assert result.status == "passed", result.issues
    assert result.video_fingerprint_before == result.video_fingerprint_after == "d" * 64
    assert calls == [staged.resolve()], (
        "before-remux fingerprint must reuse the ledger; post-remux must decode"
    )
    snapshot = ledger.snapshot()
    assert snapshot["decoded_fingerprint_reused"] == 1
    assert snapshot["decoded_fingerprint_executed"] == 0
    assert hashlib.sha256(staged.read_bytes()).hexdigest()
