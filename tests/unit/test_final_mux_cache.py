"""Mock-only tests for the narrowly scoped Stage 7.6.4A final-mux cache."""

from __future__ import annotations

from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.audio.models import AudioProfile, AudioToolConfig
from stickman_studio.pipeline.audio.probe import (
    ProbedAudioStream,
    ProbedMedia,
    ProbedVideoStream,
)
from stickman_studio.pipeline.production import final_mux_cache as final_mux_module
from stickman_studio.pipeline.production.final_mux_cache import (
    FINAL_MUX_VALIDATION_POLICY,
    FinalMuxCache,
    FinalMuxIdentity,
    build_final_mux_identity,
    remux_command_configuration,
)

VIDEO_SHA = "1" * 64
DECODED_FP = "2" * 64
AUDIO_SHA = "3" * 64
TOOLCHAIN = {
    "ffmpeg_version": "ffmpeg fixture",
    "ffprobe_version": "ffprobe fixture",
    "filters": [],
    "encoders": [],
    "muxers": [],
    "fingerprint": "f" * 64,
    "missing": [],
}


def _identity(**overrides: Any) -> FinalMuxIdentity:
    profile = overrides.pop("profile", AudioProfile.streaming())
    command = overrides.pop(
        "command_configuration",
        {
            "executable_identity": "ffmpeg",
            "arguments": [
                "<ffmpeg>",
                "-y",
                "-i",
                "<video>",
                "-i",
                "<audio>",
                "-map",
                "0:v:0",
                "-map",
                "1:a:0",
                "-c:v",
                "copy",
                "-c:a",
                "copy",
                "<output>",
            ],
            "audio_source_is_aac": True,
            "delivery_codec": "aac",
            "container": "mp4",
        },
    )
    values: dict[str, Any] = {
        "video_sha256": VIDEO_SHA,
        "video_size_bytes": 100,
        "decoded_frame_fingerprint": DECODED_FP,
        "frame_count": 30,
        "audio_sha256": AUDIO_SHA,
        "audio_size_bytes": 50,
        "profile": profile,
        "command_configuration": command,
        "audio_toolchain": TOOLCHAIN,
    }
    values.update(overrides)
    return build_final_mux_identity(**values)


def _install_media_mocks(monkeypatch: pytest.MonkeyPatch, identity: FinalMuxIdentity) -> None:
    profile = AudioProfile.from_dict(identity.audio_profile)

    def fake_probe(path: Path, *, tools: Any = None, runner: Any = None) -> ProbedMedia:
        return ProbedMedia(
            path=str(path),
            container="mp4",
            duration_seconds=30 / 30.0,
            start_time_seconds=0.0,
            audio=ProbedAudioStream(
                codec="aac",
                sample_rate=profile.sample_rate,
                channels=profile.channels,
                channel_layout="stereo",
                duration_seconds=30 / 30.0,
                start_time_seconds=0.0,
                bit_rate=160000,
            ),
            video=ProbedVideoStream(
                codec="h264",
                width=160,
                height=240,
                duration_seconds=30 / 30.0,
                start_time_seconds=0.0,
                frame_rate=30.0,
            ),
        )

    class FakeFingerprint:
        fingerprint = identity.decoded_frame_fingerprint
        frame_count = identity.frame_count
        method = "framemd5-decoded-frame-chain"

    monkeypatch.setattr(final_mux_module, "probe_media_file", fake_probe)
    monkeypatch.setattr(
        final_mux_module,
        "decoded_video_frame_fingerprint",
        lambda path, *, tools=None, runner=None: FakeFingerprint(),
    )


def _validation(**overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "ok": True,
        "remux_status": "passed",
        "final_qa_ok": True,
        "copy_only_command": True,
        "cancelled": False,
        "thermal_aborted": False,
        "metrics": {"codec": "aac", "integrated_lufs": -16.0},
    }
    payload.update(overrides)
    return payload


def test_final_mux_identity_covers_every_validation_input(tmp_path: Path) -> None:
    base = _identity()
    variants = [
        _identity(video_sha256="4" * 64),
        _identity(video_size_bytes=101),
        _identity(decoded_frame_fingerprint="5" * 64),
        _identity(frame_count=31),
        _identity(audio_sha256="6" * 64),
        _identity(audio_size_bytes=51),
        _identity(profile=AudioProfile.broadcast()),
        _identity(
            profile=replace(AudioProfile.streaming(), delivery_aac_bitrate="192k"),
        ),
        _identity(
            command_configuration={
                **_identity().remux_command_configuration,
                "arguments": ["<ffmpeg>", "-c:v", "copy", "-c:a", "copy"],
            }
        ),
        _identity(audio_toolchain={**TOOLCHAIN, "fingerprint": "e" * 64}),
        FinalMuxIdentity(
            **{
                **_identity().__dict__,
                "validation_policy": {**FINAL_MUX_VALIDATION_POLICY, "final_qa": "other"},
            }
        ),
    ]
    for variant in variants:
        assert variant.key != base.key
    assert FINAL_MUX_VALIDATION_POLICY["copy_only_command_required"] is True
    assert FINAL_MUX_VALIDATION_POLICY["post_remux_decoded_video_integrity_required"] is True

    profile = AudioProfile.streaming()
    tools = AudioToolConfig()
    config = remux_command_configuration(
        video_path=tmp_path / "video-only.mp4",
        audio_master_path=tmp_path / "audio.m4a",
        output_path=tmp_path / "final.mp4",
        profile=profile,
        tools=tools,
    )
    args = config["arguments"]
    assert args[0] == "<ffmpeg>"
    assert "<video>" in args and "<audio>" in args and "<output>" in args
    assert args[args.index("-c:v") + 1] == "copy"
    assert args[args.index("-c:a") + 1] == "copy"
    assert config["audio_source_is_aac"] is True


def test_final_mux_store_lookup_corrupt_and_validation_gate(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    identity = _identity()
    _install_media_mocks(monkeypatch, identity)
    cache = FinalMuxCache(tmp_path / "final-mux")
    source = tmp_path / "source-final.mp4"
    source.write_bytes(b"synthetic-final-mux")
    lookup = cache.lookup(identity, tools=AudioToolConfig())
    assert lookup.hit is False
    assert lookup.metrics is not None and lookup.metrics["reason"] == "marker_missing"

    stored = cache.store(identity, source, validation=_validation(), provenance={"run": "1"})
    assert stored.stored is True, stored
    assert stored.metrics is not None and stored.metrics["bytes_written"] > 0

    hit = FinalMuxCache(tmp_path / "final-mux").lookup(identity, tools=AudioToolConfig())
    assert hit.hit is True, hit.reason
    assert hit.entry is not None
    assert hit.entry.validation["remux_status"] == "passed"
    assert hit.metrics is not None and hit.metrics["bytes_reused"] > 0

    # Changing audio exact fingerprint forces a miss (audio-only change remuxes).
    changed_audio = _identity(audio_sha256="9" * 64)
    assert cache.lookup(changed_audio, tools=AudioToolConfig()).hit is False
    # Changing video decoded fingerprint forces a miss.
    changed_video = _identity(decoded_frame_fingerprint="8" * 64)
    assert cache.lookup(changed_video, tools=AudioToolConfig()).hit is False

    entry_dir = cache.cache_dir / "entries" / identity.key[:2] / identity.key
    manifest_path = entry_dir / "manifest.json"
    final_path = entry_dir / "final.mp4"
    original_manifest = manifest_path.read_bytes()
    final_path.write_bytes(b"tampered-final")
    corrupt = cache.lookup(identity, tools=AudioToolConfig())
    assert corrupt.hit is False
    assert corrupt.metrics is not None and corrupt.metrics["reason"] == "corrupt_artifact"
    manifest_path.write_bytes(original_manifest)
    final_path.write_bytes(b"synthetic-final-mux")
    # Corrupt manifest itself is rejected untouched.
    manifest_path.write_text("{bad", encoding="utf-8")
    before = manifest_path.read_bytes()
    corrupt_manifest = cache.lookup(identity, tools=AudioToolConfig())
    assert corrupt_manifest.hit is False
    assert corrupt_manifest.metrics is not None
    assert corrupt_manifest.metrics["reason"] == "corrupt_manifest"
    assert manifest_path.read_bytes() == before

    # Invalid/aborted/failed final artifacts never enter the cache.
    fresh_cache = FinalMuxCache(tmp_path / "final-mux-invalid")
    for validation, expected in (
        (_validation(ok=False), "validation_not_passed"),
        (_validation(remux_status="failed"), "remux_not_passed"),
        (_validation(final_qa_ok=False), "final_qa_not_passed"),
        (_validation(copy_only_command=False), "copy_only_not_validated"),
        (_validation(cancelled=True), "cancelled_remux_not_cached"),
        (_validation(thermal_aborted=True), "thermal_aborted_remux_not_cached"),
    ):
        result = fresh_cache.store(identity, source, validation=validation)
        assert result.stored is False
        assert result.reason == expected
    assert not fresh_cache.cache_dir.exists()

    disabled_dir = tmp_path / "final-mux-disabled"
    disabled = FinalMuxCache(disabled_dir, enabled=False)
    assert disabled.lookup(identity, tools=AudioToolConfig()).hit is False
    assert disabled.store(identity, source, validation=_validation()).stored is False
    assert not disabled_dir.exists()
