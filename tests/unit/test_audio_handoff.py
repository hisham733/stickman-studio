"""Unit tests for validated audio handoff manifests."""

from __future__ import annotations

import json
from pathlib import Path

from stickman_studio.pipeline.audio.handoff import load_handoff, validate_handoff, write_handoff
from stickman_studio.pipeline.audio.models import (
    AUDIO_SCHEMA_VERSION,
    AudioHandoff,
    AudioProfile,
    AudioSilenceWindow,
)
from stickman_studio.utils.files import sha256_file


def _validation_file(path: Path, *, status: str = "passed", component: str = "wav_master") -> Path:
    path.write_text(
        json.dumps(
            {
                "schema_version": AUDIO_SCHEMA_VERSION,
                "status": status,
                "component": component,
            }
        ),
        encoding="utf-8",
    )
    return path


def _handoff(tmp_path: Path, *, profile: AudioProfile | None = None) -> AudioHandoff:
    prof = profile or AudioProfile.streaming()
    wav = tmp_path / "master.wav"
    wav.write_bytes(b"wav-bytes")
    wav_val = _validation_file(tmp_path / "wav-validation.json", component="wav_master")
    aac_val = _validation_file(tmp_path / "aac-validation.json", component="aac_delivery")
    aac = tmp_path / "delivery.m4a"
    if prof.delivery_codec == "aac":
        aac.write_bytes(b"aac-bytes")
        aac_path: str | None = str(aac)
        aac_sha: str | None = sha256_file(aac)
        aac_size: int | None = aac.stat().st_size
        aac_val_path: str | None = str(aac_val)
    else:
        aac_path = None
        aac_sha = None
        aac_size = None
        aac_val_path = None
    return AudioHandoff(
        handoff_id="handoff-1",
        status="passed",
        plan_digest="a" * 64,
        profile=prof,
        toolchain_fingerprint="b" * 64,
        master_key="c" * 64,
        wav_path=str(wav),
        wav_sha256=sha256_file(wav),
        wav_size_bytes=wav.stat().st_size,
        aac_path=aac_path,
        aac_sha256=aac_sha,
        aac_size_bytes=aac_size,
        wav_validation_path=str(wav_val),
        aac_validation_path=aac_val_path,
        wav_validation_status="passed",
        aac_validation_status="passed" if aac_path else None,
        duration_seconds=3.0,
        sample_rate=48000,
        channels=2,
        integrated_lufs=-16.0,
        true_peak_dbtp=-1.5,
    )


def test_handoff_roundtrip_and_validation(tmp_path: Path) -> None:
    handoff = _handoff(tmp_path)
    path = write_handoff(tmp_path / "handoff.json", handoff)
    loaded = load_handoff(path)
    assert loaded.to_dict() == handoff.to_dict()
    result = validate_handoff(loaded)
    assert result.status == "passed", result.issues


def test_handoff_roundtrip_preserves_allowed_silence_windows(tmp_path: Path) -> None:
    base = _handoff(tmp_path).to_dict()
    base["allowed_silence_windows"] = [
        {"start_seconds": 1.0, "end_seconds": 1.75, "reason": "Planned pause"}
    ]
    handoff = AudioHandoff.from_dict(base)
    assert handoff.allowed_silence_windows == (
        AudioSilenceWindow(start_seconds=1.0, end_seconds=1.75, reason="Planned pause"),
    )
    path = write_handoff(tmp_path / "handoff-windows.json", handoff)
    loaded = load_handoff(path)
    assert loaded.allowed_silence_windows == handoff.allowed_silence_windows

    legacy = dict(base)
    legacy.pop("allowed_silence_windows")
    assert AudioHandoff.from_dict(legacy).allowed_silence_windows == ()


def test_handoff_detects_changed_files_and_missing_aac(tmp_path: Path) -> None:
    handoff = _handoff(tmp_path)
    (tmp_path / "master.wav").write_bytes(b"tampered")
    result = validate_handoff(handoff)
    assert result.status == "failed"
    assert any(issue.code == "handoff_hash_mismatch" for issue in result.issues)

    no_aac = AudioHandoff.from_dict(
        {**_handoff(tmp_path).to_dict(), "aac_path": None, "aac_sha256": None}
    )
    result_no_aac = validate_handoff(no_aac, verify_files=False)
    assert result_no_aac.status == "failed"
    assert any(
        issue.code in {"aac_delivery_missing", "aac_validation_not_passed"}
        for issue in result_no_aac.issues
    )


def test_non_aac_profile_does_not_require_aac_artifact(tmp_path: Path) -> None:
    profile = AudioProfile(name="wav-only", delivery_codec="none")
    handoff = _handoff(tmp_path, profile=profile)
    result = validate_handoff(handoff)
    assert result.status == "passed", result.issues
    assert (
        validate_handoff(
            AudioHandoff.from_dict({**handoff.to_dict(), "status": "failed"}), verify_files=False
        ).status
        == "failed"
    )
