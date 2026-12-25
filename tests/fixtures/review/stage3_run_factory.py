"""Build minimal valid Stage 3 runs for Stage 4 unit tests."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

from PIL import Image

from stickman_studio.pipeline.manifest import (
    ExecutionManifest,
    canonical_sha256,
    fingerprint_file,
    write_manifest,
)
from stickman_studio.pipeline.stills.models import STILLS_SCHEMA_VERSION
from stickman_studio.pipeline.stills.workspace import (
    RUN_MARKER_FILENAME,
    RUN_MARKER_OWNER,
)
from stickman_studio.utils.files import sha256_file


@dataclass(frozen=True)
class Stage3RunFixture:
    run_dir: Path
    production_path: Path
    job_ids: tuple[str, ...]
    failed_job_ids: tuple[str, ...] = ()
    still_paths: tuple[Path, ...] = ()
    production_id: str = "review-fixture"
    production_sha256: str = ""
    source_file_sha256: str = ""


def _write_json(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


def _make_image(path: Path, index: int, width: int, height: int) -> None:
    red = (80 + index * 37) % 256
    green = (40 + index * 53) % 256
    blue = (120 + index * 29) % 256
    image = Image.new("RGB", (width, height), (red, green, blue))
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, format="PNG")


def make_stage3_run(
    root: Path,
    *,
    still_count: int = 2,
    width: int = 96,
    height: int = 160,
    failed_count: int = 0,
    production_id: str = "review-fixture",
    run_name: str = "run",
) -> Stage3RunFixture:
    run_dir = (root / run_name).resolve()
    run_dir.mkdir(parents=True, exist_ok=True)
    for subdir in ("inputs", "stills", "receipts", "state", "reports", "tmp"):
        (run_dir / subdir).mkdir(parents=True, exist_ok=True)

    production_payload = {
        "schemaVersion": "1.0",
        "id": production_id,
        "title": "Review Fixture",
        "fps": 30,
        "width": width,
        "height": height,
        "shots": [
            {"id": f"shot-{i:02d}", "durationInFrames": 1}
            for i in range(still_count + failed_count)
        ],
    }
    production_path = (root / f"{production_id}-source.json").resolve()
    _write_json(production_path, production_payload)
    source_bytes = production_path.read_bytes()
    source_sha = sha256_file(production_path)
    production_sha = canonical_sha256(production_payload)

    snapshot_production = run_dir / "inputs" / "production.json"
    snapshot_production.write_bytes(source_bytes)
    toolchain = {
        "schema_version": STILLS_SCHEMA_VERSION,
        "node_version": "v20.20.0",
        "remotion_version": "4.0.534",
        "remotion_cli_version": "4.0.534",
        "package_json_sha256": "a" * 64,
        "package_lock_path": "/tmp/package-lock.json",
        "package_lock_sha256": "b" * 64,
        "renderer_source_tree_sha256": "c" * 64,
        "browser": {
            "status": "version",
            "version": "157.0",
            "source": "managed",
            "binary_sha256": None,
            "reason": None,
        },
        "platform_name": "linux",
        "machine": "x86_64",
        "cache_eligible": True,
        "cache_disabled_reason": None,
    }
    toolchain_path = run_dir / "inputs" / "toolchain.json"
    _write_json(toolchain_path, toolchain)
    props_path = run_dir / "inputs" / "props.json"
    _write_json(props_path, {"production": production_payload})
    request_payload = {
        "schema_version": STILLS_SCHEMA_VERSION,
        "production_path": str(production_path),
        "selection": {"shot_ids": None, "positions": None, "frames": None},
        "composition": "StudioPreview",
        "image_format": "png",
        "run_dir": str(run_dir),
    }
    request_path = run_dir / "request.json"
    _write_json(request_path, request_payload)

    targets = []
    jobs_report = []
    outputs = []
    receipts = []
    successful_ids: list[str] = []
    failed_ids: list[str] = []
    still_paths: list[Path] = []
    total = still_count + failed_count
    for index in range(total):
        is_failed = index >= still_count
        frame = index + 1
        shot_id = f"shot-{index:02d}"
        template = "dialogue" if index % 2 else "establishing"
        local_frame = index
        job_digest = canonical_sha256(
            {
                "schema_version": STILLS_SCHEMA_VERSION,
                "production_sha256": production_sha,
                "composition": "StudioPreview",
                "frame": frame,
                "image_format": "png",
                "expected_width": width,
                "expected_height": height,
                "toolchain": toolchain,
            }
        )
        job_id = job_digest[:16]
        relative = (
            f"stills/shot-{index:02d}-{shot_id}/frame-{frame:06d}-{job_id}.png"
        )
        targets.append(
            {
                "frame": frame,
                "shot_id": shot_id,
                "shot_index": index,
                "template_id": template,
                "local_frame": local_frame,
                "expected_width": width,
                "expected_height": height,
            }
        )
        job = {
            "job_id": job_id,
            "input_digest": job_digest,
            "frame": frame,
            "shot_id": shot_id,
            "shot_index": index,
            "template_id": template,
            "local_frame": local_frame,
            "relative_output": relative,
            "expected_width": width,
            "expected_height": height,
            "image_format": "png",
        }
        if is_failed:
            failed_ids.append(job_id)
            jobs_report.append(
                {
                    "job": dict(job),
                    "status": "failed",
                    "attempts": [],
                    "output_path": None,
                    "output_sha256": None,
                    "output_size_bytes": None,
                    "error": "simulated failure",
                }
            )
            continue
        success_ids = successful_ids
        success_ids.append(job_id)
        still_path = run_dir / relative
        _make_image(still_path, index, width, height)
        still_paths.append(still_path)
        output_sha = sha256_file(still_path)
        output_size = still_path.stat().st_size
        outputs.append(
            {
                "path": relative,
                "sha256": output_sha,
                "size_bytes": output_size,
            }
        )
        jobs_report.append(
            {
                "job": dict(job),
                "status": "succeeded",
                "attempts": [],
                "output_path": str(still_path.resolve()),
                "output_sha256": output_sha,
                "output_size_bytes": output_size,
                "error": None,
            }
        )
        receipt = {
            "schema_version": STILLS_SCHEMA_VERSION,
            "job_id": job_id,
            "input_digest": job_digest,
            "frame": frame,
            "shot_id": shot_id,
            "shot_index": index,
            "template_id": template,
            "local_frame": local_frame,
            "status": "succeeded",
            "output_path": relative,
            "output_sha256": output_sha,
            "output_size_bytes": output_size,
            "image_format": "png",
            "expected_width": width,
            "expected_height": height,
            "completed_at": "2026-01-01T00:00:00.000+00:00",
            "cache_key": "d" * 64,
        }
        receipts.append((job_id, receipt))

    plan_payload = {
        "schema_version": STILLS_SCHEMA_VERSION,
        "production_id": production_id,
        "production_title": "Review Fixture",
        "production_sha256": production_sha,
        "production_path": str(production_path),
        "source_file_sha256": source_sha,
        "source_file_size": len(source_bytes),
        "composition": "StudioPreview",
        "image_format": "png",
        "fps": 30,
        "width": width,
        "height": height,
        "total_frames": total,
        "targets": targets,
    }
    plan_path = run_dir / "plan.json"
    _write_json(plan_path, plan_payload)

    report_payload = {
        "schema_version": STILLS_SCHEMA_VERSION,
        "run_id": run_dir.name,
        "invocation_id": "20260101T000000-aaaaaaaa",
        "project_id": production_id,
        "production_sha256": production_sha,
        "composition": "StudioPreview",
        "image_format": "png",
        "status": "completed_with_failures" if failed_count else "completed",
        "jobs": jobs_report,
    }
    report_path = run_dir / "reports" / "stills-report.json"
    _write_json(report_path, report_payload)

    for job_id, receipt in receipts:
        _write_json(run_dir / "receipts" / f"{job_id}.json", receipt)

    manifest = ExecutionManifest(
        run_id=run_dir.name,
        project_id=production_id,
        project_sha256=production_sha,
        inputs=tuple(
            fingerprint_file(path, root=run_dir)
            for path in (request_path, plan_path, snapshot_production, toolchain_path)
        ),
        outputs=tuple(
            fingerprint_file(run_dir / item["path"], root=run_dir) for item in outputs
        ),
        metadata={
            "schema_version": STILLS_SCHEMA_VERSION,
            "status": "completed_with_failures" if failed_count else "completed",
        },
    )
    write_manifest(manifest, run_dir / "manifest.json")
    marker = {
        "schema_version": STILLS_SCHEMA_VERSION,
        "owner": RUN_MARKER_OWNER,
        "run_id": run_dir.name,
        "production_id": production_id,
        "production_sha256": production_sha,
        "composition": "StudioPreview",
        "image_format": "png",
        "created_at": "2026-01-01T00:00:00.000+00:00",
    }
    _write_json(run_dir / RUN_MARKER_FILENAME, marker)
    return Stage3RunFixture(
        run_dir=run_dir,
        production_path=production_path,
        job_ids=tuple(successful_ids),
        failed_job_ids=tuple(failed_ids),
        still_paths=tuple(still_paths),
        production_id=production_id,
        production_sha256=production_sha,
        source_file_sha256=source_sha,
    )


def write_changed_production(
    fixture: Stage3RunFixture, *, title: str, run_dir: Path | None = None
) -> Path:
    payload = json.loads(fixture.production_path.read_text(encoding="utf-8"))
    payload["title"] = title
    target = (run_dir or fixture.production_path.parent) / "changed-production.json"
    _write_json(target, payload)
    return target
