"""Unit tests for Stage 6 reuse identity and finalizer helpers."""

from __future__ import annotations

from stickman_studio.pipeline.production.models import VideoReuseIdentity


def test_video_reuse_identity_records_all_required_fields() -> None:
    identity = VideoReuseIdentity(
        production_sha256="a" * 64,
        production_canonical_sha256="b" * 64,
        stage2_source_tree_sha256="c" * 64,
        toolchain_fingerprint="d" * 64,
        render_settings_sha256="e" * 64,
        timeline_sha256="f" * 64,
        video_sha256="1" * 64,
        video_size_bytes=123,
        decoded_frame_fingerprint="2" * 64,
        frame_count=30,
    )
    payload = identity.to_dict()
    assert payload["production_sha256"] == "a" * 64
    assert payload["production_canonical_sha256"] == "b" * 64
    assert payload["stage2_source_tree_sha256"] == "c" * 64
    assert payload["toolchain_fingerprint"] == "d" * 64
    assert payload["render_settings_sha256"] == "e" * 64
    assert payload["timeline_sha256"] == "f" * 64
    assert payload["decoded_frame_fingerprint"] == "2" * 64
    assert payload["frame_count"] == 30
