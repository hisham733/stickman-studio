"""Temporary synthetic production fixtures for workflow tests (no rendering)."""

from __future__ import annotations

import json
import shutil
from pathlib import Path
from typing import Any

from stickman_studio.pipeline.audio.handoff import write_handoff
from stickman_studio.pipeline.audio.models import AudioHandoff, AudioProfile
from stickman_studio.pipeline.manifest import (
    ExecutionManifest,
    canonical_sha256,
    fingerprint_file,
    write_manifest,
)
from stickman_studio.pipeline.production.workspace import (
    PRODUCTION_MARKER_FILENAME,
    PRODUCTION_MARKER_OWNER,
)
from stickman_studio.pipeline.review.sheets import apply_review_decision
from stickman_studio.utils.files import sha256_file
from tests.fixtures.review.stage3_run_factory import make_stage3_run


def write_json(path: Path, payload: object) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    return path


def make_fresh_production(
    root: Path,
    *,
    production_id: str = "workflow-fixture",
    still_count: int = 2,
) -> Path:
    root.mkdir(parents=True, exist_ok=True)
    seed_root = root.parent / f"{root.name}-seed"
    fixture = make_stage3_run(
        seed_root,
        still_count=still_count,
        production_id=production_id,
        run_name="stage3-run",
    )
    production_payload = json.loads(fixture.production_path.read_text(encoding="utf-8"))
    shutil.rmtree(seed_root, ignore_errors=True)
    write_json(root / "studio_production.json", production_payload)
    spec = {
        "schema_version": "1.0",
        "id": production_payload["id"],
        "title": production_payload["title"],
        "shots": production_payload["shots"],
    }
    write_json(root / "production_spec.json", spec)
    write_json(
        root / "shot_manifest.json",
        {
            "schema_version": "1.0",
            "production_id": production_id,
            "title": production_payload["title"],
            "shots": len(production_payload["shots"]),
        },
    )
    return root


def add_stage3_run(
    production_dir: Path,
    *,
    production_id: str = "workflow-fixture",
    still_count: int = 2,
    failed_count: int = 0,
    run_name: str = "stage3-run",
) -> Any:
    work_dir = production_dir / "work"
    fixture = make_stage3_run(
        work_dir,
        still_count=still_count,
        failed_count=failed_count,
        production_id=production_id,
        run_name=run_name,
    )
    # Keep the studio production byte-identical to the source snapshot so the
    # Stage 3 fixture's recorded raw/canonical hashes match this production.
    source_bytes = fixture.production_path.read_bytes()
    (production_dir / "studio_production.json").write_bytes(source_bytes)
    payload = json.loads(fixture.production_path.read_text(encoding="utf-8"))
    write_json(
        production_dir / "production_spec.json",
        {
            "schema_version": "1.0",
            "id": payload["id"],
            "title": payload["title"],
            "shots": payload["shots"],
        },
    )
    write_json(
        production_dir / "shot_manifest.json",
        {
            "schema_version": "1.0",
            "production_id": production_id,
            "title": payload["title"],
            "shots": len(payload["shots"]),
        },
    )
    return fixture


def add_review(
    production_dir: Path,
    *,
    approve: bool = True,
    job_ids: list[str] | None = None,
) -> Path:
    run_dir = production_dir / "work" / "stage3-run"
    if job_ids is None:
        from stickman_studio.pipeline.review.source import load_stage3_run

        snapshot = load_stage3_run(run_dir)
        job_ids = [record.job_id for record in snapshot.records]
    review_root = production_dir / "work" / "review"
    if approve:
        apply_review_decision(
            run_dir,
            job_ids,
            "approve",
            note="synthetic fixture approval",
            reviewer="test",
            review_root=review_root,
            project_root=production_dir,
        )
    return review_root


def add_audio_handoff(
    production_dir: Path,
    *,
    delivery_codec: str = "aac",
    status: str = "passed",
) -> Path:
    audio_dir = production_dir / "audio_master"
    audio_dir.mkdir(parents=True, exist_ok=True)
    wav = audio_dir / "master.wav"
    aac = audio_dir / "delivery.m4a"
    wav.write_bytes(b"RIFF-synthetic-wav")
    aac.write_bytes(b"synthetic-aac")
    wav_validation = write_json(
        audio_dir / "wav-validation.json",
        {"schema_version": "1.0", "status": "passed"},
    )
    aac_validation = write_json(
        audio_dir / "aac-validation.json",
        {"schema_version": "1.0", "status": "passed"},
    )
    profile = AudioProfile.streaming()
    if delivery_codec != "aac":
        from dataclasses import replace

        profile = replace(profile, delivery_codec="none")
    handoff = AudioHandoff(
        handoff_id="a" * 24,
        status=status,  # type: ignore[arg-type]
        plan_digest=None,
        profile=profile,
        toolchain_fingerprint="b" * 64,
        master_key="c" * 64,
        wav_path=str(wav.resolve()),
        wav_sha256=sha256_file(wav),
        wav_size_bytes=wav.stat().st_size,
        aac_path=str(aac.resolve()) if delivery_codec == "aac" else None,
        aac_sha256=sha256_file(aac) if delivery_codec == "aac" else None,
        aac_size_bytes=aac.stat().st_size if delivery_codec == "aac" else None,
        wav_validation_path=str(wav_validation.resolve()),
        aac_validation_path=str(aac_validation.resolve()) if delivery_codec == "aac" else None,
        wav_validation_status="passed",
        aac_validation_status="passed" if delivery_codec == "aac" else None,
        duration_seconds=1.0,
        sample_rate=48000,
        channels=2,
        integrated_lufs=-16.0,
        true_peak_dbtp=-2.0,
    )
    handoff_path = audio_dir / "audio-handoff.json"
    write_handoff(handoff_path, handoff)
    return handoff_path


def add_completed_stage6(
    production_dir: Path,
    *,
    production_id: str = "workflow-fixture",
    run_name: str = "stage6-run",
    output_name: str = "final.mp4",
    include_manifest: bool = True,
    tamper_output: bool = False,
    thermal_status: str | None = None,
    reviewed: bool = True,
) -> dict[str, Any]:
    run_dir = production_dir / "work" / run_name
    for sub in ("inputs", "state", "reports", "media"):
        (run_dir / sub).mkdir(parents=True, exist_ok=True)
    studio = production_dir / "studio_production.json"
    snapshot = run_dir / "inputs" / "production.json"
    snapshot.write_bytes(studio.read_bytes())
    payload = json.loads(studio.read_text(encoding="utf-8"))
    effective_id = str(payload.get("id") or production_id)
    canonical = canonical_sha256(payload)
    raw_sha = sha256_file(studio)
    handoff = production_dir / "audio_master" / "audio-handoff.json"
    handoff_sha = sha256_file(handoff) if handoff.is_file() else None
    stage3 = production_dir / "work" / "stage3-run"
    review = production_dir / "work" / "review"
    output = production_dir / "deliverables" / output_name
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(b"synthetic-final-video")
    output_sha = sha256_file(output)
    output_size = output.stat().st_size
    if tamper_output:
        output.write_bytes(b"tampered-final-video")
    write_json(
        run_dir / PRODUCTION_MARKER_FILENAME,
        {
            "schema_version": "1.0",
            "owner": PRODUCTION_MARKER_OWNER,
            "run_id": run_dir.name,
            "created_at": "2026-01-01T00:00:00.000+00:00",
        },
    )
    write_json(
        run_dir / "request.json",
        {
            "production_path": str(studio.resolve()),
            "spec_path": None,
            "review_policy": "required_for_selected" if reviewed else "not_required",
            "review_selected_frames": [1, 2],
            "stage3_run_dir": str(stage3.resolve()) if reviewed else None,
            "review_root": str(review.resolve()) if reviewed else None,
            "audio_handoff_path": str(handoff.resolve()) if handoff.is_file() else None,
            "output_path": str(output.resolve()),
            "workspace_root": str(run_dir.parent.resolve()),
            "run_dir": str(run_dir.resolve()),
        },
    )
    plan = {
        "schema_version": "1.0",
        "invocation_id": "20260101T000000-aaaaaaaa",
        "run_id": run_dir.name,
        "project_id": effective_id,
        "production_snapshot_path": str(snapshot.resolve()),
        "production_sha256": raw_sha,
        "production_canonical_sha256": canonical,
        "timeline": {"durationInFrames": 2, "fps": 30, "width": 96, "height": 160},
        "review_policy": "required_for_selected" if reviewed else "not_required",
        "selected_review_frames": [1, 2] if reviewed else [],
        "stage3_run_dir": str(stage3.resolve()) if reviewed else None,
        "review_root": str(review.resolve()) if reviewed else None,
        "audio_handoff_path": str(handoff.resolve()) if handoff.is_file() else None,
        "output_path": str(output.resolve()),
        "workspace_root": str(run_dir.parent.resolve()),
        "run_dir": str(run_dir.resolve()),
        "render_settings": {},
        "audio_tools": {},
        "stage2_source_tree_sha256": "d" * 64,
        "toolchain_fingerprint": "e" * 64,
        "capability_report": {},
        "audio_handoff_fingerprint": handoff_sha,
        "gate_expectations": {},
    }
    write_json(run_dir / "plan.json", plan)
    video_only = run_dir / "media" / "video-only.mp4"
    video_only.write_bytes(b"synthetic-video-only")
    thermal = None
    if thermal_status is not None:
        thermal = {
            "status": thermal_status,
            "code": "thermal_abort" if thermal_status == "aborted" else None,
            "abort_reason": "stop_threshold" if thermal_status == "aborted" else None,
            "issues": [],
        }
    report = {
        "schema_version": "1.0",
        "invocation_id": plan["invocation_id"],
        "run_id": run_dir.name,
        "project_id": effective_id,
        "status": "completed",
        "review_policy": plan["review_policy"],
        "production_sha256": raw_sha,
        "production_canonical_sha256": canonical,
        "timeline": plan["timeline"],
        "gate_results": [
            {"gate": "G1-capabilities", "status": "passed", "issues": [], "metadata": {}},
            {"gate": "G5-audio", "status": "passed", "issues": [], "metadata": {}},
        ],
        "gate_ok": True,
        "output_path": str(output.resolve()),
        "output_sha256": output_sha,
        "output_size_bytes": output_size,
        "video": {"path": str(video_only.resolve())},
        "video_reused": False,
        "audio_handoff_path": str(handoff.resolve()) if handoff.is_file() else None,
        "audio_aac_path": None,
        "remux": None,
        "final_qa": {"ok": True, "checks": []},
        "issues": [],
        "timing": {
            "stage6_seconds": 1.0,
            "automated_processing_seconds": 1.0,
            "human_authoring_seconds": None,
            "human_review_seconds": None,
            "total_production_seconds": 1.0,
            "video_render_measured": True,
        },
        "manifest_path": str((run_dir / "manifest.json").resolve()) if include_manifest else None,
        "report_json_path": str((run_dir / "reports" / "production-report.json").resolve()),
        "report_markdown_path": None,
        "workspace_dir": str(run_dir.resolve()),
        "warnings": [],
        "thermal": thermal,
        "video_cache": {
            "cache_hit": False,
            "reason": "miss",
            "render_skipped": False,
            "render_executed": True,
            "bytes_reused": 0,
            "bytes_stored": 0,
        },
        "remux_cache": {
            "cache_hit": False,
            "reason": "miss",
            "remux_reused": False,
            "remux_executed": True,
        },
    }
    if thermal_status == "aborted":
        report["status"] = "failed"
        report["gate_ok"] = False
        report["issues"] = [
            {
                "severity": "error",
                "code": "thermal_abort",
                "field": "video_render",
                "message": "thermal abort",
            }
        ]
    report_path = write_json(run_dir / "reports" / "production-report.json", report)
    state = {
        "run_id": run_dir.name,
        "status": "published" if thermal_status != "aborted" else "failed",
        "production_sha256": raw_sha,
        "production_canonical_sha256": canonical,
        "review_policy": plan["review_policy"],
        "output_path": str(output.resolve()),
        "output_sha256": output_sha,
        "output_size_bytes": output_size,
    }
    if thermal_status == "aborted":
        state["issues"] = report["issues"]
        write_json(
            run_dir / "reports" / "thermal.json",
            {
                "status": "aborted",
                "code": "thermal_abort",
                "abort_reason": "stop_threshold",
                "issues": [],
            },
        )
    write_json(run_dir / "state" / "production-state.json", state)
    if include_manifest and thermal_status != "aborted":
        manifest = ExecutionManifest(
            run_id=run_dir.name,
            project_id=effective_id,
            project_sha256=canonical,
            inputs=(fingerprint_file(snapshot, root=run_dir),),
            outputs=(
                fingerprint_file(report_path, root=run_dir),
                fingerprint_file(video_only, root=run_dir),
            ),
            metadata={
                "schema_version": "1.0",
                "production_sha256": raw_sha,
                "audio_handoff_sha256": handoff_sha,
                "final_output": {
                    "path": str(output.resolve()),
                    "sha256": output_sha,
                    "size_bytes": output_size,
                },
                "final_qa": {"ok": True},
            },
        )
        write_manifest(manifest, run_dir / "manifest.json")
    return {
        "run_dir": run_dir,
        "report_path": report_path,
        "output_path": output,
        "manifest_path": run_dir / "manifest.json",
        "plan_path": run_dir / "plan.json",
        "state_path": run_dir / "state" / "production-state.json",
    }
