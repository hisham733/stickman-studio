"""Mock/fixture-only tests for Stage 7.6.4B cache maintenance."""

from __future__ import annotations

import fcntl
import json
import os
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
from PIL import Image

from stickman_studio.pipeline import cache_maintenance as cm
from stickman_studio.pipeline.cache_locks import access_lock_path, cache_access_lock
from stickman_studio.pipeline.cache_maintenance import (
    CANONICAL_NAMESPACES,
    CacheMaintenance,
    CachePolicy,
    MaintenanceError,
)
from stickman_studio.pipeline.cache_maintenance import main as maintenance_main
from stickman_studio.pipeline.manifest import (
    ExecutionManifest,
    canonical_sha256,
    fingerprint_file,
    write_manifest,
)


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, UTC).isoformat(timespec="milliseconds")


def _write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def _marker(root: Path, filename: str, owner: str, namespace: str | None = None) -> None:
    payload: dict[str, Any] = {
        "schema_version": "1.0",
        "owner": owner,
    }
    if namespace is not None:
        payload["namespace"] = namespace
    root.mkdir(parents=True, exist_ok=True)
    _write_json(root / filename, payload)


def _entry_manifest(
    entry_dir: Path,
    *,
    inputs: list[str],
    outputs: list[str],
    metadata: dict[str, Any],
    created_at: float | None = None,
) -> None:
    manifest = ExecutionManifest(
        run_id=f"run-{entry_dir.name[:8]}",
        project_id="synthetic",
        project_sha256="a" * 64,
        inputs=tuple(fingerprint_file(entry_dir / name, root=entry_dir) for name in inputs),
        outputs=tuple(fingerprint_file(entry_dir / name, root=entry_dir) for name in outputs),
        metadata=metadata,
        **({"created_at": _iso(created_at)} if created_at is not None else {}),
    )
    write_manifest(manifest, entry_dir / "manifest.json")


class Fixture:
    def __init__(self, root: Path) -> None:
        self.root = root
        self.project_root = root / "project"
        self.cache_root = self.project_root / ".cache" / "stickman-studio"
        self.cache_root.mkdir(parents=True, exist_ok=True)
        self.stills_root = self.cache_root / "stills-cache"
        _marker(
            self.stills_root,
            ".stickman-stills-cache.json",
            "stickman-studio:stills-cache",
            "stickman-stills-v3",
        )

    def maintenance(self, **kwargs: Any) -> CacheMaintenance:
        return CacheMaintenance(
            project_root=self.project_root,
            cache_root=self.cache_root,
            **kwargs,
        )

    def add_stills(
        self,
        key: str,
        *,
        version: str = "stickman-stills-v3",
        created_at: float | None = None,
        payload: bytes | None = None,
        job_id: str | None = None,
        last_used_at: float | None = None,
        with_artifact: bool = True,
    ) -> Path:
        entry = self.stills_root / "entries" / key[:2] / key
        entry.mkdir(parents=True, exist_ok=True)
        write_json_payload = {
            "schema_version": "1.0",
            "cache_key": key,
            "job": {"job_id": job_id or f"job-{key[:6]}", "input_digest": "i" * 64},
        }
        _write_json(entry / "request.json", write_json_payload)
        if with_artifact:
            Image.new("RGB", (4, 4), (10, 20, 30)).save(entry / "artifact.png", format="PNG")
        metadata: dict[str, Any] = {
            "cache_namespace": version,
            "cache_identity_version": {
                "stickman-stills-v1": "1.0",
                "stickman-stills-v2": "2.0",
                "stickman-stills-v3": "3.0",
            }[version],
            "cache_key": key,
            "job_id": job_id or f"job-{key[:6]}",
            "image_format": "png",
            "expected_width": 4,
            "expected_height": 4,
            "artifact_filename": "artifact.png",
            "still_identity_sha256": key,
            "shot_identity_sha256": key,
        }
        if last_used_at is not None:
            metadata["last_used_at"] = _iso(last_used_at)
        outputs = ["artifact.png"] if with_artifact else ["artifact.png"]
        _entry_manifest(
            entry,
            inputs=["request.json"],
            outputs=outputs,
            metadata=metadata,
            created_at=created_at,
        )
        return entry

    def add_page(self, key: str, *, created_at: float | None = None) -> Path:
        review = self.cache_root / "reviews" / "review-a"
        _marker(review, ".stickman-stills-review.json", "stickman-studio:review")
        page_root = review / "page-cache"
        _marker(
            page_root,
            ".stickman-review-page-cache.json",
            "stickman-studio:review-page-cache",
            "stickman-review-pages-v1",
        )
        entry = page_root / "entries" / key[:2] / key
        entry.mkdir(parents=True, exist_ok=True)
        options = {
            "columns": 1,
            "rows": 1,
            "tile_width": 32,
            "tile_height": 32,
            "margin": 0,
            "gap": 0,
            "caption_height": 0,
            "image_format": "png",
            "jpeg_quality": 88,
            "background": "#111827",
            "caption_background": "#0b1220",
            "caption_foreground": "#f3f4f6",
            "placeholder_foreground": "#fca5a5",
        }
        _write_json(
            entry / "identity.json",
            {
                "page_identity_version": "1.0",
                "options": options,
            },
        )
        Image.new("RGB", (32, 32), (1, 2, 3)).save(
            entry / "page-0000.png", format="PNG"
        )
        _entry_manifest(
            entry,
            inputs=["identity.json"],
            outputs=["page-0000.png"],
            metadata={
                "schema_version": "1.0",
                "cache_namespace": "stickman-review-pages-v1",
                "page_identity_version": "1.0",
                "page_key": key,
            },
            created_at=created_at,
        )
        return entry

    def add_legacy_sheet(self, key: str, *, created_at: float | None = None) -> Path:
        review = self.cache_root / "reviews" / "review-a"
        _marker(review, ".stickman-stills-review.json", "stickman-studio:review")
        entry = review / "sheet-cache" / "entries" / key[:2] / key
        entry.mkdir(parents=True, exist_ok=True)
        _write_json(entry / "request.json", {"sheet_digest": key})
        _write_json(
            entry / "index.json",
            {
                "schema_version": "1.0",
                "renderer_version": "1.0",
                "sheet_digest": key,
                "pages": [],
            },
        )
        (entry / "page-0000.jpg").write_bytes(b"jpeg-synthetic")
        _entry_manifest(
            entry,
            inputs=["request.json"],
            outputs=["index.json", "page-0000.jpg"],
            metadata={
                "schema_version": "1.0",
                "renderer_version": "1.0",
                "sheet_digest": key,
                "page_count": 1,
            },
            created_at=created_at,
        )
        return entry

    def add_audio(self, key: str, *, kind: str, created_at: float | None = None) -> Path:
        audio_root = self.cache_root / "audio"
        _marker(audio_root, ".stickman-stills-audio.json", "stickman-studio:audio")
        folder = "validations" if kind == "validation" else "masters"
        entry = audio_root / folder / "entries" / key[:2] / key
        entry.mkdir(parents=True, exist_ok=True)
        _write_json(entry / "request.json", {"cache_key": key})
        if kind == "validation":
            _write_json(entry / "report.json", {"status": "passed"})
            outputs = ["report.json"]
        else:
            (entry / "master.wav").write_bytes(b"RIFFsynthetic")
            outputs = ["master.wav"]
        _entry_manifest(
            entry,
            inputs=["request.json"],
            outputs=outputs,
            metadata={
                "schema_version": "1.0",
                "cache_namespace": "stickman-audio-v1",
                "cache_key": key,
                "kind": kind,
            },
            created_at=created_at,
        )
        return entry

    def add_video(
        self, key: str, *, final_mux: bool = False, created_at: float | None = None
    ) -> Path:
        video_root = self.cache_root / "video"
        _marker(
            video_root,
            ".stickman-video-cache.json",
            "stickman-studio:video-cache",
            "stickman-video-v1",
        )
        if final_mux:
            mux_root = video_root / "final-mux"
            _marker(
                mux_root,
                ".stickman-final-mux-cache.json",
                "stickman-studio:final-mux-cache",
                "stickman-final-mux-v1",
            )
            entry = mux_root / "entries" / key[:2] / key
            filename = "final.mp4"
            namespace = "stickman-final-mux-v1"
        else:
            entry = video_root / "entries" / key[:2] / key
            filename = "video-only.mp4"
            namespace = "stickman-video-v1"
        entry.mkdir(parents=True, exist_ok=True)
        (entry / filename).write_bytes(b"synthetic-video-" + key[:4].encode())
        _write_json(
            entry / "identity.json",
            {"key": key, "namespace": namespace, "video_contract_key": key},
        )
        _entry_manifest(
            entry,
            inputs=["identity.json"],
            outputs=[filename],
            metadata={
                "schema_version": "1.0",
                "cache_namespace": namespace,
                "cache_key": key,
            },
            created_at=created_at,
        )
        return entry

    def add_capability(
        self,
        key: str,
        *,
        kind: str = "inspect",
        created_at: float | None = None,
        last_used_at: float | None = None,
    ) -> Path:
        cap_root = self.cache_root / "capabilities"
        _marker(
            cap_root,
            ".stickman-capabilities-cache.json",
            "stickman-studio:capabilities-cache",
            "stickman-capabilities-v1",
        )
        path = cap_root / "entries" / kind / key[:2] / f"{key}.json"
        identity = {"kind": kind, "key": key}
        payload: dict[str, Any] = {
            "schema_version": "1.0",
            "namespace": "stickman-capabilities-v1",
            "kind": kind,
            "key": key,
            "identity_sha256": canonical_sha256(identity),
            "identity": identity,
            "payload": {"ok": True},
        }
        if last_used_at is not None:
            payload["last_used_at"] = _iso(last_used_at)
        _write_json(path, payload)
        if created_at is not None:
            os.utime(path, (created_at, created_at))
        return path

    def add_bundle(self, key: str, *, created_at: float | None = None) -> Path:
        bundles_root = self.cache_root / "bundles"
        _marker(
            bundles_root,
            ".stickman-bundles-cache.json",
            "stickman-studio:bundles-cache",
            "stickman-bundles-v1",
        )
        entry = bundles_root / "entries" / key[:2] / key
        bundle = entry / "bundle"
        bundle.mkdir(parents=True, exist_ok=True)
        (bundle / "index.html").write_text("<html>synthetic</html>", encoding="utf-8")
        outputs = [
            {
                "path": item.name,
                "sha256": fingerprint_file(item, root=bundle).sha256,
                "size_bytes": item.stat().st_size,
            }
            for item in sorted(bundle.iterdir())
        ]
        _write_json(
            entry / "manifest.json",
            {
                "schema_version": "1.0",
                "cache_namespace": "stickman-bundles-v1",
                "cache_key": key,
                "identity_sha256": "b" * 64,
                "identity": {"key": key},
                "bundle_dir": "bundle",
                "outputs": outputs,
                "bundle_sha256": canonical_sha256(outputs),
                "total_bytes": sum(item["size_bytes"] for item in outputs),
                "created_at": _iso(created_at if created_at is not None else time.time()),
            },
        )
        return entry


def test_empty_cache_read_only_commands_and_no_constraints(tmp_path: Path) -> None:
    fixture = Fixture(tmp_path)
    maintenance = fixture.maintenance()
    inspect_data = maintenance.inspect()
    stats = maintenance.stats()
    verify = maintenance.verify()
    plan = maintenance.plan()
    clean = maintenance.clean(apply=False)
    assert set(inspect_data["namespaces"]) == set(CANONICAL_NAMESPACES)
    assert stats["totals"]["entry_count"] == 0
    assert stats["totals"]["logical_bytes"] == 0
    assert verify["ok"] is True
    assert plan["actions"] == []
    assert plan["policy_constraints_present"] is False
    assert clean["mode"] == "dry-run"
    assert clean["applied"] is False
    assert not (fixture.cache_root / "maintenance").exists()


def test_mixed_namespaces_stats_reporting_and_no_nested_double_count(tmp_path: Path) -> None:
    fixture = Fixture(tmp_path)
    now = time.time()
    old = now - 40 * 86400
    fixture.add_stills("a1" * 32, created_at=old)
    fixture.add_stills("b2" * 32, version="stickman-stills-v1", created_at=old - 5)
    fixture.add_page("c3" * 32, created_at=old)
    fixture.add_legacy_sheet("d4" * 32, created_at=old)
    fixture.add_audio("e5" * 32, kind="validation", created_at=old)
    fixture.add_audio("f6" * 32, kind="master", created_at=old)
    video_entry = fixture.add_video("1a" * 32, created_at=old)
    mux_entry = fixture.add_video("2b" * 32, final_mux=True, created_at=old)
    fixture.add_capability("3c" * 32, created_at=old)
    fixture.add_bundle("4d" * 32, created_at=old)

    stats = fixture.maintenance().stats()
    namespaces = stats["namespaces"]
    assert namespaces["stills-v3"]["entry_count"] == 1
    assert namespaces["stills-v1"]["entry_count"] == 1
    assert namespaces["stills-v1"]["legacy_entries"] == 1
    assert namespaces["review-pages"]["entry_count"] == 1
    assert namespaces["review-sheets-legacy"]["legacy_entries"] == 1
    assert namespaces["audio-validation"]["entry_count"] == 1
    assert namespaces["audio-master"]["entry_count"] == 1
    assert namespaces["video-only"]["entry_count"] == 1
    assert namespaces["final-mux"]["entry_count"] == 1
    assert namespaces["capabilities"]["entry_count"] == 1
    assert namespaces["bundles"]["entry_count"] == 1
    assert namespaces["bundles"]["cleanup_mode"] == "report_only"

    video_bytes = namespaces["video-only"]["logical_bytes"]
    mux_bytes = namespaces["final-mux"]["logical_bytes"]
    assert video_bytes == sum(p.stat().st_size for p in video_entry.rglob("*") if p.is_file())
    assert mux_bytes == sum(p.stat().st_size for p in mux_entry.rglob("*") if p.is_file())
    assert stats["totals"]["logical_bytes"] == sum(
        int(item["logical_bytes"]) for item in namespaces.values()
    )
    assert stats["totals"]["logical_bytes"] == sum(
        item["logical_bytes"]
        for name, item in namespaces.items()
        if name not in {"video-only", "final-mux"}
    ) + video_bytes + mux_bytes
    assert namespaces["bundles"]["cleanup_mode"] == "report_only"
    assert namespaces["stills-v3"]["last_use_available"] is False
    assert namespaces["stills-v3"]["usage_evidence"]["cache_hits"] is None


def test_invalid_legacy_temp_orphan_symlink_and_verify_modes(tmp_path: Path) -> None:
    fixture = Fixture(tmp_path)
    now = time.time()
    good = fixture.add_stills("aa" * 32, created_at=now - 100)
    bad_manifest = fixture.add_stills("bb" * 32, created_at=now - 100)
    (bad_manifest / "manifest.json").write_text("{not json", encoding="utf-8")
    missing_artifact = fixture.add_stills("cc" * 32, created_at=now - 100)
    (missing_artifact / "artifact.png").unlink()
    symlink_entry = fixture.add_stills("dd" * 32, created_at=now - 100)
    outside = tmp_path / "outside-secret.txt"
    outside.write_text("keep", encoding="utf-8")
    (symlink_entry / "escape.png").symlink_to(outside)
    temp_entry = fixture.stills_root / "tmp" / "stage-leftover"
    temp_entry.mkdir(parents=True)
    (temp_entry / "x").write_text("x", encoding="utf-8")
    orphan = fixture.stills_root / "entries" / "zz" / "orphan-file"
    orphan.parent.mkdir(parents=True, exist_ok=True)
    orphan.write_text("orphan", encoding="utf-8")

    maintenance = fixture.maintenance()
    stats = maintenance.stats()
    ns = stats["namespaces"]["stills-v3"]
    assert ns["entry_count"] == 4
    assert ns["invalid_entries"] == 3
    assert ns["temporary_entries"] == 1
    assert ns["orphaned_entries"] == 1
    assert ns["protected_entries"] == 0
    light = maintenance.verify(deep=False)
    assert light["ok"] is False
    assert light["namespaces"]["stills-v3"]["invalid_entries"] == 3
    deep = maintenance.verify(deep=True)
    assert deep["mode"] == "deep"
    assert deep["namespaces"]["stills-v3"]["valid_entries"] == 1
    assert deep["namespaces"]["stills-v3"]["invalid_entries"] == 3

    policy = CachePolicy(max_entry_age_days=1)
    plan = maintenance.plan(policy)
    assert plan["actions"] == []
    reasons = {item["reason"] for item in plan["skipped"]}
    assert any("symlink" in reason for reason in reasons)
    assert any("invalid_entry_not_auto_deleted" in reason for reason in reasons)
    result = maintenance.clean(policy, apply=True)
    assert result["deleted"] == []
    assert outside.read_text(encoding="utf-8") == "keep"
    assert good.exists()
    assert (symlink_entry).exists()


def test_deep_verify_detects_tampered_artifact_and_media_validation(tmp_path: Path) -> None:
    fixture = Fixture(tmp_path)
    entry = fixture.add_stills("ef" * 32, created_at=time.time())
    assert fixture.maintenance().verify(deep=True, media=True)["ok"] is True
    (entry / "artifact.png").write_bytes(b"tampered-content")
    maintenance = fixture.maintenance()
    light = maintenance.verify(deep=False)
    assert light["ok"] is True  # lightweight does not rehash artifact content
    deep = maintenance.verify(deep=True)
    assert deep["ok"] is False
    reason = deep["namespaces"]["stills-v3"]["issues"][0]["reason"]
    assert "manifest_validation_failed" in reason


def test_active_locks_per_entry_and_namespace_and_runtime_lock_compatibility(
    tmp_path: Path,
) -> None:
    fixture = Fixture(tmp_path)
    now = time.time()
    old = now - 20 * 86400
    first = fixture.add_stills("11" * 32, created_at=old)
    second = fixture.add_stills("22" * 32, created_at=old)
    lock_dir = fixture.stills_root / "locks"
    lock_dir.mkdir(exist_ok=True)
    lock_path = lock_dir / f"{'11' * 32}.lock"
    lock_path.write_text("", encoding="utf-8")
    handle = lock_path.open("a+")
    try:
        fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
        maintenance = fixture.maintenance()
        stats = maintenance.stats()
        assert stats["namespaces"]["stills-v3"]["active_locked_entries"] == 1
        plan = maintenance.plan(CachePolicy(max_entry_age_days=1))
        assert [item["key"] for item in plan["actions"]] == ["22" * 32]
        assert any(
            item["reason"].startswith("active_lock") and item["key"] == "11" * 32
            for item in plan["skipped"]
        )
    finally:
        handle.close()

    with cache_access_lock(fixture.stills_root, shared=True):
        maintenance = fixture.maintenance()
        stats = maintenance.stats()
        assert stats["namespaces"]["stills-v3"]["active_locked_entries"] == 2
        plan = maintenance.plan(CachePolicy(max_entry_age_days=1))
        assert plan["actions"] == []
        assert all(
            item["reason"] == "namespace_access_lock_active" for item in plan["skipped"]
        )
        result = maintenance.clean(CachePolicy(max_entry_age_days=1), apply=True)
        assert result["deleted"] == []
    assert first.exists() and second.exists()


def test_pins_and_approved_references_protect_entries_from_cleanup(tmp_path: Path) -> None:
    fixture = Fixture(tmp_path)
    old = time.time() - 30 * 86400
    pinned = fixture.add_stills("31" * 32, created_at=old, job_id="approved-job")
    pinned_path = fixture.add_stills("32" * 32, created_at=old)
    ordinary = fixture.add_stills("33" * 32, created_at=old)
    review = fixture.cache_root / "reviews" / "review-a"
    _marker(review, ".stickman-stills-review.json", "stickman-studio:review")
    _write_json(
        review / "review-ledger.json",
        {
            "schema_version": "1.0",
            "entries": {
                "k": {
                    "job_id": "approved-job",
                    "input_digest": "i" * 64,
                    "output_sha256": "o" * 64,
                }
            },
            "history": [],
        },
    )
    policy = CachePolicy(
        max_entry_age_days=1,
        pins=[
            {"namespace": "stills-v3", "key": "32" * 32},
            {"path": str(ordinary)},
        ],
    )
    maintenance = fixture.maintenance()
    stats = maintenance.stats(policy)
    assert stats["namespaces"]["stills-v3"]["protected_entries"] == 3
    plan = maintenance.plan(policy)
    assert plan["actions"] == []
    reasons = {item["reason"] for item in plan["skipped"]}
    assert any(reason.startswith("protected:") for reason in reasons)
    assert pinned.exists() and pinned_path.exists() and ordinary.exists()


def test_policy_age_min_retention_and_stale_staging_apply(tmp_path: Path) -> None:
    fixture = Fixture(tmp_path)
    now = time.time()
    old = now - 20 * 86400
    recent = now - 2 * 86400
    old_entry = fixture.add_stills("41" * 32, created_at=old)
    recent_entry = fixture.add_stills("42" * 32, created_at=recent)
    stale_stage = fixture.stills_root / "tmp" / "stale-stage"
    stale_stage.mkdir(parents=True)
    (stale_stage / "data.bin").write_bytes(b"x" * 128)
    fresh_stage = fixture.stills_root / "tmp" / "fresh-stage"
    fresh_stage.mkdir(parents=True)
    (fresh_stage / "data.bin").write_bytes(b"y" * 64)
    old_mtime = now - 10 * 3600
    os.utime(stale_stage, (old_mtime, old_mtime))
    stale_trash = fixture.stills_root / "trash" / "crashed-leftover"
    stale_trash.mkdir(parents=True)
    (stale_trash / "part").write_bytes(b"z" * 32)
    os.utime(stale_trash, (old_mtime, old_mtime))

    maintenance = fixture.maintenance()
    dry = maintenance.clean(CachePolicy(max_entry_age_days=10), apply=False)
    assert dry["applied"] is False
    assert {item["key"] for item in dry["plan"]["actions"]} == {"41" * 32}
    assert old_entry.exists() and recent_entry.exists()

    policy = CachePolicy(
        max_entry_age_days=10,
        min_retention_days=5,
        stale_staging_age_hours=2,
    )
    plan = maintenance.plan(policy)
    action_keys = {item["key"] for item in plan["actions"]}
    assert "41" * 32 in action_keys
    assert "42" * 32 not in action_keys
    assert any(
        item["key"] == "42" * 32 and item["reason"] == "min_retention_period"
        for item in plan["skipped"]
    )
    assert "stale-stage" in action_keys
    assert "crashed-leftover" in action_keys
    assert "fresh-stage" not in action_keys

    result = maintenance.clean(policy, apply=True)
    assert result["applied"] is True
    assert result["reclaimed_bytes"] > 0
    assert not old_entry.exists()
    assert recent_entry.exists()
    assert not stale_stage.exists()
    assert not stale_trash.exists()
    assert fresh_stage.exists()
    assert fixture.maintenance().stats()["namespaces"]["stills-v3"]["actual_reclaimed_bytes"] > 0


def test_policy_per_namespace_bytes_entries_total_and_lru(tmp_path: Path) -> None:
    fixture = Fixture(tmp_path)
    now = time.time()
    e1 = fixture.add_stills("51" * 32, created_at=now - 300)
    e2 = fixture.add_stills("52" * 32, created_at=now - 200)
    e3 = fixture.add_stills("53" * 32, created_at=now - 100)
    size = sum(p.stat().st_size for p in e1.rglob("*") if p.is_file())

    plan = fixture.maintenance().plan(
        CachePolicy(max_namespace_entries={"stills-v3": 2})
    )
    assert [item["key"] for item in plan["actions"]] == ["51" * 32]

    plan = fixture.maintenance().plan(
        CachePolicy(max_namespace_bytes={"stills": size * 2})
    )
    assert {item["key"] for item in plan["actions"]} == {"51" * 32}

    plan = fixture.maintenance().plan(CachePolicy(max_total_bytes=size * 2))
    assert {item["key"] for item in plan["actions"]} == {"51" * 32}

    # LRU requires reliable metadata; entries without it are skipped.
    cap_old_use = fixture.add_capability(
        "61" * 32, created_at=now - 300, last_used_at=now - 200
    )
    cap_recent_use = fixture.add_capability(
        "62" * 32, created_at=now - 250, last_used_at=now - 10
    )
    lru_policy = CachePolicy(max_namespace_entries={"capabilities": 1}, eviction_order="lru")
    plan = fixture.maintenance().plan(lru_policy)
    assert [item["key"] for item in plan["actions"]] == ["61" * 32]
    # Stills have no last-use metadata and are skipped under LRU.
    assert any(
        item["reason"] == "lru_metadata_unavailable" and item["namespace"] == "stills-v3"
        for item in plan["skipped"]
    )
    result = fixture.maintenance().clean(lru_policy, apply=True)
    assert result["reclaimed_bytes"] > 0
    assert not cap_old_use.exists()
    assert cap_recent_use.exists()
    assert e2.exists() and e3.exists()


def test_symlink_traversal_and_missing_or_corrupt_marker_never_authorize_deletion(
    tmp_path: Path,
) -> None:
    fixture = Fixture(tmp_path)
    old = time.time() - 50 * 86400
    outside_dir = tmp_path / "outside-dir"
    outside_dir.mkdir()
    outside_file = outside_dir / "keep.txt"
    outside_file.write_text("do not delete", encoding="utf-8")

    # Traversal in manifest output path.
    entry = fixture.stills_root / "entries" / "71" / ("71" * 32)
    entry.mkdir(parents=True)
    _write_json(entry / "request.json", {})
    Image.new("RGB", (4, 4)).save(entry / "artifact.png", format="PNG")
    _entry_manifest(
        entry,
        inputs=["request.json"],
        outputs=["artifact.png"],
        metadata={
            "cache_namespace": "stickman-stills-v3",
            "cache_key": "71" * 32,
            "artifact_filename": "artifact.png",
        },
        created_at=old,
    )
    marker = fixture.stills_root / ".stickman-stills-cache.json"
    marker_data = json.loads(marker.read_text(encoding="utf-8"))
    marker.write_text("{bad", encoding="utf-8")
    maintenance = fixture.maintenance()
    stats = maintenance.stats()
    assert stats["namespaces"]["stills-v3"]["managed"] is False
    result = maintenance.clean(CachePolicy(max_entry_age_days=1), apply=True)
    assert result["deleted"] == []
    assert entry.exists()
    _write_json(marker, marker_data)

    # Traversal path in output list is rejected.
    bad_entry = fixture.stills_root / "entries" / "72" / ("72" * 32)
    bad_entry.mkdir(parents=True)
    _write_json(bad_entry / "request.json", {})
    _write_json(
        bad_entry / "manifest.json",
        {
            "schema_version": "1.0",
            "run_id": "x",
            "project_id": "p",
            "project_sha256": "a" * 64,
            "created_at": _iso(old),
            "inputs": [],
            "outputs": [
                {
                    "path": "../" * 3 + str(outside_file),
                    "sha256": "0" * 64,
                    "size_bytes": 1,
                }
            ],
            "metadata": {
                "cache_namespace": "stickman-stills-v3",
                "cache_key": "72" * 32,
            },
        },
    )
    # Symlinked namespace root is rejected completely.
    alternate_root = tmp_path / "symlink-project"
    cache_root = alternate_root / ".cache" / "stickman-studio"
    cache_root.mkdir(parents=True)
    (cache_root / "stills-cache").symlink_to(outside_dir)
    alt = CacheMaintenance(project_root=alternate_root, cache_root=cache_root)
    assert alt.inspect()["namespaces"]["stills-v3"]["present"] is False
    result = alt.clean(CachePolicy(max_entry_age_days=0), apply=True)
    assert result["deleted"] == []
    assert outside_file.exists()
    assert outside_dir.exists()


def test_modified_or_new_entries_after_plan_and_concurrent_publish(tmp_path: Path) -> None:
    fixture = Fixture(tmp_path)
    old = time.time() - 30 * 86400
    planned = fixture.add_stills("81" * 32, created_at=old)
    maintenance = fixture.maintenance()
    policy = CachePolicy(max_entry_age_days=1)
    plan = maintenance.plan(policy)
    assert [item["key"] for item in plan["actions"]] == ["81" * 32]

    # Modify planned entry after plan.
    time.sleep(0.01)
    (planned / "request.json").write_text('{"changed": true}\n', encoding="utf-8")
    result = maintenance.clean(policy, apply=True, plan_data=plan)
    assert result["deleted"] == []
    assert any(item["reason"] == "entry_changed_after_plan" for item in result["skipped"])
    assert planned.exists()

    # Fresh plan then concurrent new entry publish must remain untouched.
    plan = maintenance.plan(policy)
    new_entry = fixture.add_stills("82" * 32, created_at=time.time())
    result = maintenance.clean(policy, apply=True, plan_data=plan)
    assert [item["key"] for item in result["deleted"]] == ["81" * 32]
    assert new_entry.exists()


def test_apply_failure_permissions_and_outside_artifacts_preserved(tmp_path: Path) -> None:
    fixture = Fixture(tmp_path)
    old = time.time() - 30 * 86400
    entry = fixture.add_stills("91" * 32, created_at=old)
    outside_dir = tmp_path / "external"
    outside_dir.mkdir()
    outside = outside_dir / "approved-deliverable.txt"
    outside.write_text("approved", encoding="utf-8")
    maintenance = fixture.maintenance()
    policy = CachePolicy(max_entry_age_days=1)
    plan = maintenance.plan(policy)
    original_rename = cm.os.rename

    def deny_rename(src: Any, dst: Any) -> None:
        raise PermissionError("synthetic denied")

    cm.os.rename = deny_rename  # type: ignore[assignment]
    try:
        result = maintenance.clean(policy, apply=True, plan_data=plan)
    finally:
        cm.os.rename = original_rename  # type: ignore[assignment]
    assert result["deleted"] == []
    assert any(item["reason"] == "insufficient_permissions" for item in result["failed"])
    assert entry.exists()
    assert outside.read_text(encoding="utf-8") == "approved"

    # Now real apply removes only the synthetic cache entry and keeps outside files.
    result = maintenance.clean(policy, apply=True)
    assert result["deleted"] and result["reclaimed_bytes"] > 0
    assert not entry.exists()
    assert fixture.stills_root.exists()
    assert outside.exists()


def test_unmanaged_external_caches_user_files_and_report_only_bundles(tmp_path: Path) -> None:
    fixture = Fixture(tmp_path)
    old = time.time() - 40 * 86400
    bundle = fixture.add_bundle("a1" * 32, created_at=old)
    (fixture.project_root / ".cache" / "webpack").mkdir(parents=True)
    webpack_file = fixture.project_root / ".cache" / "webpack" / "pack.gz"
    webpack_file.write_bytes(b"w" * 100)
    (fixture.project_root / ".remotion").mkdir(parents=True)
    remotion_file = fixture.project_root / ".remotion" / "chrome"
    remotion_file.write_bytes(b"r" * 100)
    production_file = fixture.cache_root / "production" / "run-a" / "state.json"
    _write_json(production_file, {"ok": True})
    user_file = fixture.project_root / "out" / "approved.mp4"
    user_file.parent.mkdir(parents=True)
    user_file.write_bytes(b"video")

    maintenance = fixture.maintenance()
    stats = maintenance.stats()
    unmanaged_paths = {item["path"] for item in stats["unmanaged"]}
    assert str(webpack_file.parent) in unmanaged_paths
    assert str(remotion_file.parent) in unmanaged_paths
    assert str(production_file.parents[1]) in unmanaged_paths
    assert str(user_file.parent) in unmanaged_paths

    result = maintenance.clean(CachePolicy(max_entry_age_days=1), apply=True)
    assert result["deleted"] == []
    assert bundle.exists()
    assert any("report_only_namespace" in item["reason"] for item in result["skipped"])
    assert webpack_file.exists()
    assert remotion_file.exists()
    assert production_file.exists()
    assert user_file.exists()


def test_read_only_commands_leave_cache_tree_and_lock_files_untouched(tmp_path: Path) -> None:
    fixture = Fixture(tmp_path)
    fixture.add_stills("b1" * 32, created_at=time.time() - 40 * 86400)
    fixture.add_capability("b2" * 32, created_at=time.time() - 40 * 86400)
    before = sorted(
        (str(path.relative_to(fixture.cache_root)), path.stat().st_mtime_ns)
        for path in fixture.cache_root.rglob("*")
        if path.exists()
    )
    maintenance = fixture.maintenance()
    maintenance.inspect()
    maintenance.stats(CachePolicy(max_entry_age_days=1))
    maintenance.verify(deep=False)
    maintenance.plan(CachePolicy(max_entry_age_days=1))
    maintenance.report(policy=CachePolicy(max_entry_age_days=1))
    after = sorted(
        (str(path.relative_to(fixture.cache_root)), path.stat().st_mtime_ns)
        for path in fixture.cache_root.rglob("*")
        if path.exists()
    )
    assert before == after
    assert not access_lock_path(fixture.stills_root).exists()


def test_cli_json_plan_file_dry_run_apply_and_errors(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    fixture = Fixture(tmp_path)
    old = time.time() - 20 * 86400
    entry = fixture.add_stills("c1" * 32, created_at=old)
    common = [
        "--project-root",
        str(fixture.project_root),
        "--cache-root",
        str(fixture.cache_root),
    ]
    assert maintenance_main(["inspect", *common, "--json"]) == 0
    payload = json.loads(capsys.readouterr().out)
    assert payload["namespaces"]["stills-v3"]["entry_count"] == 1

    assert maintenance_main(["stats", *common]) == 0
    assert "Cache Storage" in capsys.readouterr().out
    assert maintenance_main(["verify", *common, "--deep", "--json"]) == 0
    assert json.loads(capsys.readouterr().out)["ok"] is True

    plan_path = tmp_path / "plan.json"
    assert maintenance_main(
        [
            "plan",
            *common,
            "--max-entry-age-days",
            "1",
            "--output",
            str(plan_path),
        ]
    ) == 0
    capsys.readouterr()
    assert json.loads(plan_path.read_text(encoding="utf-8"))["totals"]["action_count"] == 1

    # Dry-run default must not delete.
    assert maintenance_main(["clean", *common, "--max-entry-age-days", "1", "--json"]) == 0
    dry = json.loads(capsys.readouterr().out)
    assert dry["mode"] == "dry-run" and dry["applied"] is False
    assert entry.exists()

    # Apply without explicit policy does nothing.
    assert maintenance_main(["clean", *common, "--apply", "--json"]) == 0
    no_policy = json.loads(capsys.readouterr().out)
    assert no_policy["deleted"] == []
    assert entry.exists()

    assert maintenance_main(
        [
            "clean",
            *common,
            "--apply",
            "--max-entry-age-days",
            "1",
            "--plan-file",
            str(plan_path),
            "--json",
        ]
    ) == 0
    applied = json.loads(capsys.readouterr().out)
    assert applied["deleted"] and not entry.exists()

    report_path = tmp_path / "report.json"
    assert maintenance_main(
        ["report", *common, "--max-entry-age-days", "1", "--output", str(report_path)]
    ) == 0
    capsys.readouterr()
    report = json.loads(report_path.read_text(encoding="utf-8"))
    assert report["stats"]["totals"]["namespace_count"] == len(CANONICAL_NAMESPACES)

    assert maintenance_main(["inspect", *common, "--json"]) == 0
    capsys.readouterr()
    assert (
        maintenance_main(
            ["clean", "--plan-file", str(tmp_path / "missing.json"), "--json"]
        )
        == 1
    )
    err = json.loads(capsys.readouterr().err)
    assert err["ok"] is False


def test_policy_file_and_invalid_policy_validation(tmp_path: Path) -> None:
    policy_path = tmp_path / "policy.json"
    _write_json(
        policy_path,
        {
            "max_total_bytes": 1000,
            "max_namespace_bytes": {"stills-v3": 500},
            "max_entry_age_days": 5,
            "min_retention_days": 2,
            "max_namespace_entries": {"stills-v3": 3},
            "stale_staging_age_hours": 4,
            "eviction_order": "oldest-first",
            "pins": [{"namespace": "stills-v3", "key": "d1" * 32}],
        },
    )
    args = type("Args", (), {})()
    for name in (
        "max_total_bytes",
        "max_entry_age_days",
        "min_retention_days",
        "stale_staging_age_hours",
        "eviction_order",
        "max_namespace_bytes",
        "max_namespace_entries",
        "pin_file",
        "reference_file",
    ):
        list_fields = {
            "max_namespace_bytes",
            "max_namespace_entries",
            "pin_file",
            "reference_file",
        }
        default: Any = [] if name in list_fields else None
        setattr(args, name, default)
    args.policy_file = policy_path
    policy = cm._policy_from_args(args)  # noqa: SLF001
    assert policy.max_total_bytes == 1000
    assert policy.max_namespace_entries == {"stills-v3": 3}
    assert policy.pin_files == []
    assert policy.pins and policy.pins[0]["key"] == "d1" * 32
    with pytest.raises(MaintenanceError):
        CachePolicy(eviction_order="random")
    with pytest.raises(MaintenanceError):
        CachePolicy(max_total_bytes=-1)
    with pytest.raises(MaintenanceError):
        CachePolicy.from_dict({"max_total_bytes": 1, "eviction_order": "bogus"})
