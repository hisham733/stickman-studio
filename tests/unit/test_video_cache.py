"""Mock-only tests for the persistent Stage 7.6.4A video-only cache."""

from __future__ import annotations

import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.audio.models import AudioToolConfig
from stickman_studio.pipeline.audio.probe import ProbedMedia, ProbedVideoStream
from stickman_studio.pipeline.manifest import load_manifest, write_manifest
from stickman_studio.pipeline.production import video_cache as video_cache_module
from stickman_studio.pipeline.production.video_cache import (
    VIDEO_CACHE_MARKER_FILENAME,
    VideoArtifactEvidence,
    VideoCache,
    build_artifact_identity_payload,
)
from stickman_studio.pipeline.production.video_contract import (
    VIDEO_CACHE_NAMESPACE,
    build_video_output_contract,
)
from stickman_studio.utils.files import sha256_file
from tests.fixtures.production.video_fixture import (
    graphics_report,
    make_contract,
    make_production_fixture,
)

FAKE_FP = "a" * 64


def _video_bytes() -> bytes:
    return b"synthetic-video-only-bytes"


def _evidence(
    contract: Any,
    *,
    video_bytes: bytes = _video_bytes(),
    decoded_fp: str = FAKE_FP,
    validation: dict[str, Any] | None = None,
) -> VideoArtifactEvidence:
    return VideoArtifactEvidence(
        video_sha256=hashlib.sha256(video_bytes).hexdigest(),
        video_size_bytes=len(video_bytes),
        decoded_frame_fingerprint=decoded_fp,
        frame_count=contract.frame_count,
        duration_seconds=contract.duration_seconds,
        width=contract.width,
        height=contract.height,
        fps=float(contract.fps),
        graphics_backend=contract.graphics,
        toolchain={
            "toolchain_fingerprint": contract.toolchain_fingerprint,
            "stage2_source_tree_sha256": contract.stage2_source_tree_sha256,
        },
        validation=validation
        or {
            "ok": True,
            "video_only_qa_ok": True,
            "render_status": "completed",
            "thermal_status": "disabled",
        },
        provenance={"source": "unit-test", "run_id": "run-1"},
    )


def _install_media_mocks(monkeypatch: pytest.MonkeyPatch, contract: Any) -> None:
    def fake_probe(path: Path, *, tools: Any = None, runner: Any = None) -> ProbedMedia:
        return ProbedMedia(
            path=str(path),
            container="mp4",
            duration_seconds=contract.duration_seconds,
            start_time_seconds=0.0,
            audio=None,
            video=ProbedVideoStream(
                codec="h264",
                width=contract.width,
                height=contract.height,
                duration_seconds=contract.duration_seconds,
                start_time_seconds=0.0,
                frame_rate=float(contract.fps),
            ),
        )

    class FakeFrameFingerprint:
        def __init__(self, path: Path) -> None:
            self._path = Path(path)

        @property
        def fingerprint(self) -> str:
            if self._path.name == "video-only.mp4":
                raw = self._path.read_bytes()
                if raw == _video_bytes():
                    return FAKE_FP
                return hashlib.sha256(raw).hexdigest()
            return FAKE_FP

        @property
        def frame_count(self) -> int:
            return contract.frame_count

        method = "framemd5-decoded-frame-chain"

    monkeypatch.setattr(video_cache_module, "probe_media_file", fake_probe)
    monkeypatch.setattr(
        video_cache_module,
        "decoded_video_frame_fingerprint",
        lambda path, *, tools=None, runner=None: FakeFrameFingerprint(path),
    )


def _source_video(tmp_path: Path, data: bytes = _video_bytes()) -> Path:
    tmp_path.mkdir(parents=True, exist_ok=True)
    path = tmp_path / "source-video.mp4"
    path.write_bytes(data)
    return path


def test_video_cache_miss_store_and_persistent_hit_across_sessions(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    fixture = make_production_fixture(tmp_path)
    contract = make_contract(fixture)
    _install_media_mocks(monkeypatch, contract)
    cache_dir = tmp_path / "video-cache"
    cache = VideoCache(cache_dir, enabled=True)
    first = cache.lookup(contract, tools=AudioToolConfig())
    assert first.hit is False
    assert first.metrics is not None
    assert first.metrics["reason"] == "marker_missing"
    assert not cache_dir.exists(), "lookup must not create cache directories"

    source = _source_video(tmp_path)
    evidence = _evidence(contract)
    stored = cache.store(contract, source, evidence)
    assert stored.stored is True, stored
    assert stored.metrics is not None
    assert stored.metrics["bytes_written"] > 0
    assert stored.metrics["store_ms"] >= 0
    entry_dir = cache_dir / "entries" / contract.key[:2] / contract.key
    assert (entry_dir / "manifest.json").is_file()
    assert (entry_dir / "contract.json").is_file()
    assert (entry_dir / "identity.json").is_file()
    assert (entry_dir / "video-only.mp4").is_file()
    marker = json.loads((cache_dir / VIDEO_CACHE_MARKER_FILENAME).read_text("utf-8"))
    assert marker["namespace"] == VIDEO_CACHE_NAMESPACE
    assert marker["owner"] == "stickman-studio:video-cache"

    # Cross-session reuse: a fresh cache instance in a later session hits.
    second_session = VideoCache(cache_dir, enabled=True)
    hit = second_session.lookup(contract, tools=AudioToolConfig())
    assert hit.hit is True, hit.reason
    assert hit.entry is not None
    assert hit.entry.video_path == entry_dir / "video-only.mp4"
    assert hit.entry.artifact.video_sha256 == evidence.video_sha256
    assert hit.entry.artifact.decoded_frame_fingerprint == FAKE_FP
    assert hit.metrics is not None
    assert hit.metrics["cache_hit"] is True
    assert hit.metrics["bytes_reused"] == evidence.video_size_bytes
    assert hit.metrics["decoded_fingerprint_verified"] is True
    assert hit.metrics["lookup_ms"] >= 0
    assert hit.metrics["verification_ms"] >= 0

    # Cross-workspace reuse: another production workspace with identical visual
    # dependencies produces the same portable contract key.
    other_workspace_request = replace(
        fixture["request"],
        workspace_root=tmp_path / "other-workspaces",
        run_dir=tmp_path / "other-workspaces" / "run",
        output_path=tmp_path / "other-outputs" / "final.mp4",
    )
    other_contract = build_video_output_contract(
        plan=fixture["plan"],
        caps=fixture["caps"],
        request=other_workspace_request,
        render_settings=fixture["render_settings"],
        graphics_report=graphics_report(),
    )
    assert other_contract.key == contract.key
    workspace_hit = VideoCache(cache_dir).lookup(other_contract, tools=AudioToolConfig())
    assert workspace_hit.hit is True
    assert workspace_hit.key == contract.key

    # A second store is a no-op that leaves the entry untouched.
    before_manifest = (entry_dir / "manifest.json").read_bytes()
    again = cache.store(contract, source, evidence)
    assert again.stored is False
    assert again.reason in {"cache entry already exists and was left untouched"}
    assert (entry_dir / "manifest.json").read_bytes() == before_manifest


def test_video_cache_corrupt_manifest_video_and_missing_fingerprint_rejected(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    fixture = make_production_fixture(tmp_path)
    contract = make_contract(fixture)
    _install_media_mocks(monkeypatch, contract)
    cache = VideoCache(tmp_path / "video-cache")
    stored = cache.store(contract, _source_video(tmp_path), _evidence(contract))
    assert stored.stored is True
    entry_dir = cache.cache_dir / "entries" / contract.key[:2] / contract.key
    video_path = entry_dir / "video-only.mp4"
    manifest_path = entry_dir / "manifest.json"
    identity_path = entry_dir / "identity.json"
    original_video = video_path.read_bytes()
    original_manifest = manifest_path.read_bytes()
    original_identity = identity_path.read_bytes()

    # Corrupt manifest (unreadable JSON) is rejected untouched.
    manifest_path.write_text("{corrupt", encoding="utf-8")
    before = manifest_path.read_bytes()
    lookup = cache.lookup(contract, tools=AudioToolConfig())
    assert lookup.hit is False
    assert lookup.metrics is not None
    assert lookup.metrics["reason"] == "corrupt_manifest"
    assert manifest_path.read_bytes() == before

    # Restore manifest; corrupt video bytes are rejected.
    manifest_path.write_bytes(original_manifest)
    video_path.write_bytes(b"tampered-video")
    lookup = cache.lookup(contract, tools=AudioToolConfig())
    assert lookup.hit is False
    assert lookup.metrics is not None
    assert lookup.metrics["reason"] == "corrupt_artifact"

    # Restore video, then recreate a valid manifest but drop decoded fingerprint
    # from both identity.json and manifest metadata.
    video_path.write_bytes(original_video)
    identity = json.loads(original_identity.decode("utf-8"))
    identity.pop("decoded_frame_fingerprint")
    identity_path.write_text(json.dumps(identity), encoding="utf-8")
    manifest = load_manifest(manifest_path)
    from stickman_studio.pipeline.manifest import fingerprint_file

    manifest = replace(
        manifest,
        outputs=tuple(
            fingerprint_file(entry_dir / item.path, root=entry_dir)
            for item in manifest.outputs
        ),
        metadata={**manifest.metadata, "identity": identity},
    )
    write_manifest(manifest, manifest_path)
    lookup = cache.lookup(contract, tools=AudioToolConfig())
    assert lookup.hit is False
    assert lookup.metrics is not None
    assert lookup.metrics["reason"] == "missing_decoded_fingerprint"
    assert identity_path.is_file(), "invalid cache entry must be left untouched"

    # Wrong contract key/contract content is rejected without touching files.
    other_contract = make_contract(
        fixture,
        render_settings=replace(fixture["render_settings"], crf=18),
    )
    assert other_contract.key != contract.key
    assert cache.lookup(other_contract, tools=AudioToolConfig()).hit is False


def test_video_cache_rejects_invalid_validation_and_incomplete_dependencies(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    fixture = make_production_fixture(tmp_path)
    contract = make_contract(fixture)
    _install_media_mocks(monkeypatch, contract)
    cache = VideoCache(tmp_path / "video-cache")
    source = _source_video(tmp_path)

    for validation, expected in (
        (
            {"ok": False, "video_only_qa_ok": True, "render_status": "completed"},
            "validation_not_passed",
        ),
        (
            {"ok": True, "video_only_qa_ok": False, "render_status": "completed"},
            "video_only_qa_not_passed",
        ),
        (
            {"ok": True, "video_only_qa_ok": True, "render_status": "failed"},
            "render_not_completed",
        ),
        (
            {
                "ok": True,
                "video_only_qa_ok": True,
                "render_status": "completed",
                "cancelled": True,
            },
            "cancelled_render_not_cached",
        ),
        (
            {
                "ok": True,
                "video_only_qa_ok": True,
                "render_status": "completed",
                "thermal_status": "aborted",
            },
            "thermal_aborted_render_not_cached",
        ),
    ):
        evidence = _evidence(contract, validation=validation)
        result = cache.store(contract, source, evidence)
        assert result.stored is False
        assert result.reason == expected
        assert not (cache.cache_dir / "entries").exists()

    evidence = _evidence(contract, decoded_fp="")
    result = cache.store(contract, source, evidence)
    assert result.stored is False
    assert "decoded_frame_fingerprint" in result.reason

    # Incomplete dependency coverage disables both lookup and store.
    incomplete_render = replace(
        fixture["render_settings"],
        external_composition_sources=(tmp_path / "missing.tsx",),
    )
    incomplete = make_contract(
        fixture,
        request=replace(fixture["request"], render=incomplete_render),
        render_settings=incomplete_render,
    )
    assert incomplete.dependency_complete is False
    lookup = cache.lookup(incomplete, tools=AudioToolConfig())
    assert lookup.hit is False
    assert lookup.metrics is not None and lookup.metrics["reason"] == "dependency_incomplete"
    stored = cache.store(incomplete, source, _evidence(incomplete))
    assert stored.stored is False
    assert stored.reason == "dependencies incomplete"


def test_video_cache_disabled_and_interrupted_concurrent_publication(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    fixture = make_production_fixture(tmp_path)
    contract = make_contract(fixture)
    _install_media_mocks(monkeypatch, contract)
    disabled_dir = tmp_path / "disabled-cache"
    disabled = VideoCache(disabled_dir, enabled=False)
    lookup = disabled.lookup(contract, tools=AudioToolConfig())
    assert lookup.hit is False
    assert lookup.metrics is not None and lookup.metrics["reason"] == "disabled"
    stored = disabled.store(contract, _source_video(tmp_path), _evidence(contract))
    assert stored.stored is False
    assert stored.reason == "cache disabled"
    assert not disabled_dir.exists()

    # Interrupted publication leaves only an ignored private staging directory.
    cache_dir = tmp_path / "cache"
    cache = VideoCache(cache_dir)
    # Initialize marker through a valid store for another key first.
    other_fixture = make_production_fixture(tmp_path / "other")
    other_contract = make_contract(
        other_fixture,
        render_settings=replace(other_fixture["render_settings"], crf=18),
    )
    assert other_contract.key != contract.key
    _install_media_mocks(monkeypatch, other_contract)
    assert cache.store(
        other_contract,
        _source_video(tmp_path / "o", b"other"),
        _evidence(other_contract, video_bytes=b"other"),
    ).stored is True
    orphan = cache_dir / "tmp" / "interrupted-stage"
    orphan.mkdir(parents=True)
    (orphan / "video-only.mp4").write_bytes(b"partial")
    orphan_before = (orphan / "video-only.mp4").read_bytes()
    miss = cache.lookup(contract, tools=AudioToolConfig())
    assert miss.hit is False
    assert miss.metrics is not None and miss.metrics["reason"] == "entry_missing"
    assert (orphan / "video-only.mp4").read_bytes() == orphan_before
    assert not (cache_dir / "entries" / contract.key[:2] / contract.key).exists()

    # Concurrent publication of the same key produces exactly one entry.
    source = _source_video(tmp_path / "c", _video_bytes())
    evidence = _evidence(contract)

    def publish() -> Any:
        return VideoCache(cache_dir).store(contract, source, evidence)

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: publish(), range(2)))
    assert sum(1 for item in results if item.stored) == 1
    assert len(list((cache_dir / "entries" / contract.key[:2]).iterdir())) == 1
    assert cache.lookup(contract, tools=AudioToolConfig()).hit is True


def test_video_cache_identity_payload_roundtrip_and_symlink_rejection(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    fixture = make_production_fixture(tmp_path)
    contract = make_contract(fixture)
    _install_media_mocks(monkeypatch, contract)
    evidence = _evidence(contract)
    payload = build_artifact_identity_payload(contract, evidence)
    assert payload["video_output_contract"] == contract.to_dict()
    assert payload["video_sha256"] == evidence.video_sha256

    cache = VideoCache(tmp_path / "video-cache")
    stored = cache.store(contract, _source_video(tmp_path), evidence)
    assert stored.stored is True
    entry_dir = cache.cache_dir / "entries" / contract.key[:2] / contract.key
    # Replacing the artifact with a symlink must be rejected.
    video_path = entry_dir / "video-only.mp4"
    real = tmp_path / "real-video.mp4"
    real.write_bytes(video_path.read_bytes())
    video_path.unlink()
    video_path.symlink_to(real)
    lookup = cache.lookup(contract, tools=AudioToolConfig())
    assert lookup.hit is False
    assert lookup.metrics is not None and lookup.metrics["reason"] == "corrupt_artifact"
    assert sha256_file(real) == evidence.video_sha256
