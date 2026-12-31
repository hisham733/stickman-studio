"""Read-only adapter for Stage 3 batch stills runs."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ...utils.files import sha256_file
from ..manifest import ExecutionManifest, ManifestError, fingerprint_tree, load_manifest
from ..stills.models import (
    STILLS_SCHEMA_VERSION,
    job_from_dict,
    plan_from_dict,
)
from ..stills.workspace import RUN_MARKER_FILENAME, RUN_MARKER_OWNER
from .errors import ReviewSourceError
from .models import STAGE3_SUCCESS_STATUSES, Stage3RunSnapshot, Stage3StillRecord

_REQUIRED_RECEIPT_FIELDS = (
    "schema_version",
    "job_id",
    "input_digest",
    "status",
    "output_path",
    "output_sha256",
    "output_size_bytes",
    "image_format",
    "expected_width",
    "expected_height",
)


def _read_json_object(path: Path, *, label: str) -> dict[str, Any]:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ReviewSourceError(f"{label} is unreadable: {path}: {exc}") from exc
    if not isinstance(raw, dict):
        raise ReviewSourceError(f"{label} must be a JSON object: {path}")
    return raw


def _require_str(data: dict[str, Any], key: str, *, label: str) -> str:
    value = data.get(key)
    if not isinstance(value, str) or not value:
        raise ReviewSourceError(f"{label} requires non-empty string {key!r}")
    return value


def _require_int(data: dict[str, Any], key: str, *, label: str) -> int:
    value = data.get(key)
    if isinstance(value, bool) or not isinstance(value, int):
        raise ReviewSourceError(f"{label} requires integer {key!r}")
    return value


def _require_sha(data: dict[str, Any], key: str, *, label: str) -> str:
    value = _require_str(data, key, label=label)
    if len(value) != 64 or any(c not in "0123456789abcdef" for c in value):
        raise ReviewSourceError(f"{label} has invalid {key!r} SHA-256")
    return value


def _validate_run_marker(run_dir: Path) -> None:
    marker_path = run_dir / RUN_MARKER_FILENAME
    if not marker_path.is_file():
        raise ReviewSourceError(
            f"not an owned Stage 3 run (missing {RUN_MARKER_FILENAME}): {run_dir}"
        )
    marker = _read_json_object(marker_path, label="Stage 3 run marker")
    if (
        marker.get("owner") != RUN_MARKER_OWNER
        or marker.get("schema_version") != STILLS_SCHEMA_VERSION
        or marker.get("run_id") != run_dir.name
    ):
        raise ReviewSourceError(
            f"Stage 3 run marker does not identify this run: {marker_path}"
        )


def _validate_receipt(
    run_dir: Path,
    *,
    job_id: str,
    input_digest: str,
    relative_output: str,
    output_sha256: str,
    output_size_bytes: int,
    image_format: str,
    expected_width: int,
    expected_height: int,
) -> dict[str, Any]:
    receipt_path = run_dir / "receipts" / f"{job_id}.json"
    if not receipt_path.is_file():
        raise ReviewSourceError(
            f"successful Stage 3 job {job_id} has no receipt: {receipt_path}"
        )
    receipt = _read_json_object(receipt_path, label=f"receipt {job_id}")
    for field in _REQUIRED_RECEIPT_FIELDS:
        if field not in receipt:
            raise ReviewSourceError(
                f"receipt {job_id} is missing field {field!r}: {receipt_path}"
            )
    if receipt.get("schema_version") != STILLS_SCHEMA_VERSION:
        raise ReviewSourceError(f"receipt {job_id} has a different schema version")
    if receipt.get("job_id") != job_id or receipt.get("input_digest") != input_digest:
        raise ReviewSourceError(f"receipt {job_id} does not match the planned job")
    if receipt.get("status") not in STAGE3_SUCCESS_STATUSES:
        raise ReviewSourceError(
            f"receipt {job_id} has non-success status {receipt.get('status')!r}"
        )
    if receipt.get("output_path") != relative_output:
        raise ReviewSourceError(
            f"receipt {job_id} output_path does not match the run report"
        )
    if receipt.get("output_sha256") != output_sha256:
        raise ReviewSourceError(f"receipt {job_id} output_sha256 differs from manifest")
    if receipt.get("output_size_bytes") != output_size_bytes:
        raise ReviewSourceError(f"receipt {job_id} output_size_bytes differs from manifest")
    if (
        receipt.get("image_format") != image_format
        or receipt.get("expected_width") != expected_width
        or receipt.get("expected_height") != expected_height
    ):
        raise ReviewSourceError(f"receipt {job_id} image metadata differs from planned job")
    return receipt


def _verify_manifest_files(
    manifest: ExecutionManifest, source_dir: Path, manifest_path: Path
) -> None:
    """Check manifest files and hash only files changed after manifest creation."""
    try:
        manifest_mtime_ns = manifest_path.stat().st_mtime_ns
    except OSError as exc:
        raise ReviewSourceError(f"unable to stat Stage 3 manifest: {exc}") from exc
    entries = list(manifest.inputs) + list(manifest.outputs)
    for fingerprint in entries:
        path = (source_dir / fingerprint.path).resolve()
        if not path.is_relative_to(source_dir):
            raise ReviewSourceError(
                f"Stage 3 manifest path escapes the run directory: {fingerprint.path}"
            )
        if not path.is_file():
            raise ReviewSourceError(
                f"Stage 3 manifest file is missing: {fingerprint.path}"
            )
        try:
            stat = path.stat()
        except OSError as exc:
            raise ReviewSourceError(
                f"unable to stat Stage 3 manifest file {fingerprint.path}: {exc}"
            ) from exc
        if stat.st_size != fingerprint.size_bytes:
            raise ReviewSourceError(
                f"Stage 3 manifest file size changed: {fingerprint.path}"
            )
        if stat.st_mtime_ns > manifest_mtime_ns:
            try:
                current_sha = sha256_file(path)
            except OSError as exc:
                raise ReviewSourceError(
                    f"unable to read Stage 3 manifest file {fingerprint.path}: {exc}"
                ) from exc
            if current_sha != fingerprint.sha256:
                raise ReviewSourceError(
                    f"Stage 3 manifest file content changed: {fingerprint.path}"
                )


class StaleCinemaSource(ReviewSourceError):
    """An intact historical run no longer represents the live composition."""


class StaleCartoonSource(StaleCinemaSource):
    """A Cartoon 3D run no longer matches the current cartoon engine/preview."""


_NATIVE_VARIANTS = {"cinematic-3d", "cartoon-3d"}


def check_cinema_source(production: dict[str, Any], toolchain: dict[str, Any], root: Path) -> None:
    variants = {
        shot["params"].get("variant")
        for shot in production.get("shots", [])
        if isinstance(shot, dict) and isinstance(shot.get("params"), dict)
    }
    if not variants & _NATIVE_VARIANTS:
        return
    deps = toolchain.get("dependencies") or {}
    if (
        not deps.get("dependency_complete")
        or deps.get("graphics_output_policy") != "gpu_native"
        or deps.get("graphics_profile") != "fast"
        or deps.get("remotion_source_tree_sha256") != fingerprint_tree(root / "src").sha256
    ):
        error = (
            StaleCartoonSource
            if "cartoon-3d" in variants and "cinematic-3d" not in variants
            else StaleCinemaSource
        )
        label = "Cartoon" if error is StaleCartoonSource else "Cinematic"
        raise error(f"{label} sources or graphics evidence changed; rebuild review stills")


def load_stage3_run(
    run_dir: Path,
    *,
    include_incomplete: bool = True,
    entry_root: Path | None = None,
) -> Stage3RunSnapshot:
    """Load and cross-validate Stage 3 artifacts without writing or rendering."""
    source_dir = Path(run_dir).expanduser().resolve()
    if not source_dir.is_dir():
        raise ReviewSourceError(f"Stage 3 run directory not found: {source_dir}")
    _validate_run_marker(source_dir)

    manifest_path = source_dir / "manifest.json"
    plan_path = source_dir / "plan.json"
    report_path = source_dir / "reports" / "stills-report.json"
    for path, label in (
        (manifest_path, "Stage 3 manifest"),
        (plan_path, "Stage 3 plan"),
        (report_path, "Stage 3 report"),
    ):
        if not path.is_file():
            raise ReviewSourceError(f"{label} not found: {path}")

    try:
        manifest = load_manifest(manifest_path)
    except (ManifestError, OSError) as exc:
        raise ReviewSourceError(f"Stage 3 manifest is invalid: {exc}") from exc
    _verify_manifest_files(manifest, source_dir, manifest_path)

    plan_json = _read_json_object(plan_path, label="Stage 3 plan")
    report = _read_json_object(report_path, label="Stage 3 report")
    if plan_json.get("schema_version") != STILLS_SCHEMA_VERSION:
        raise ReviewSourceError("Stage 3 plan schema version is not supported")
    if report.get("schema_version") != STILLS_SCHEMA_VERSION:
        raise ReviewSourceError("Stage 3 report schema version is not supported")
    try:
        plan = plan_from_dict(plan_json)
    except (KeyError, TypeError, ValueError) as exc:
        raise ReviewSourceError(f"Stage 3 plan is invalid: {exc}") from exc

    if (
        report.get("run_id") != source_dir.name
        or manifest.run_id != source_dir.name
    ):
        raise ReviewSourceError("Stage 3 manifest/report run_id does not match run directory")
    if (
        report.get("project_id") != plan.production_id
        or manifest.project_id != plan.production_id
    ):
        raise ReviewSourceError("Stage 3 manifest/report production_id differs from plan")
    if (
        report.get("production_sha256") != plan.production_sha256
        or manifest.project_sha256 != plan.production_sha256
    ):
        raise ReviewSourceError("Stage 3 manifest/report production hash differs from plan")
    if report.get("composition") != plan.composition:
        raise ReviewSourceError("Stage 3 report composition differs from plan")

    snapshot_path = source_dir / "inputs" / "production.json"
    snapshot_inputs = {
        item.path: item for item in manifest.inputs
    }
    snapshot_fp = snapshot_inputs.get("inputs/production.json")
    if snapshot_fp is None:
        raise ReviewSourceError("Stage 3 manifest has no production snapshot input")
    if (
        snapshot_fp.sha256 != plan.source_file_sha256
        or snapshot_fp.size_bytes != plan.source_file_size
    ):
        raise ReviewSourceError(
            "Stage 3 production snapshot does not match the plan source fingerprint"
        )
    if not snapshot_path.is_file():
        raise ReviewSourceError(f"Stage 3 production snapshot is missing: {snapshot_path}")
    check_cinema_source(
        _read_json_object(snapshot_path, label="Stage 3 production"),
        report.get("toolchain") or {},
        entry_root or Path(__file__).resolve().parents[4] / "remotion-entry",
    )

    targets = {
        (target.frame, target.shot_index, target.shot_id): target
        for target in plan.targets
    }
    raw_jobs = report.get("jobs")
    if not isinstance(raw_jobs, list):
        raise ReviewSourceError("Stage 3 report jobs must be a list")
    manifest_outputs = {
        output.path: output for output in manifest.outputs
    }

    records: list[Stage3StillRecord] = []
    warnings: list[str] = []
    seen_jobs: set[str] = set()
    for raw_result in raw_jobs:
        if not isinstance(raw_result, dict):
            raise ReviewSourceError("Stage 3 report job entry must be an object")
        raw_job = raw_result.get("job")
        if not isinstance(raw_job, dict):
            raise ReviewSourceError("Stage 3 report job entry has no job object")
        try:
            job = job_from_dict(raw_job)
        except (KeyError, TypeError, ValueError) as exc:
            raise ReviewSourceError(f"Stage 3 report job is invalid: {exc}") from exc
        if job.job_id in seen_jobs:
            raise ReviewSourceError(f"duplicate Stage 3 job_id: {job.job_id}")
        seen_jobs.add(job.job_id)
        target = targets.get((job.frame, job.shot_index, job.shot_id))
        if target is None:
            raise ReviewSourceError(
                f"Stage 3 job {job.job_id} is not present in the recorded plan"
            )
        if (
            job.template_id != target.template_id
            or job.local_frame != target.local_frame
            or job.expected_width != target.expected_width
            or job.expected_height != target.expected_height
            or job.image_format != plan.image_format
        ):
            raise ReviewSourceError(
                f"Stage 3 job {job.job_id} does not match the recorded plan target"
            )
        status = raw_result.get("status")
        if not isinstance(status, str):
            raise ReviewSourceError(f"Stage 3 job {job.job_id} has no status")
        if status not in STAGE3_SUCCESS_STATUSES:
            if not include_incomplete:
                continue
            warnings.append(f"job {job.job_id} ({job.shot_id} frame {job.frame}) is {status}")
            records.append(
                Stage3StillRecord(
                    job_id=job.job_id,
                    input_digest=job.input_digest,
                    frame=job.frame,
                    shot_id=job.shot_id,
                    shot_index=job.shot_index,
                    template_id=job.template_id,
                    local_frame=job.local_frame,
                    expected_width=job.expected_width,
                    expected_height=job.expected_height,
                    image_format=job.image_format,
                    source_status=status,
                    source_valid=False,
                    relative_output=job.relative_output,
                    identity_version=job.identity_version,
                    identity_mode=job.identity_mode,
                    still_identity_sha256=job.still_identity_sha256,
                    shot_identity_sha256=job.shot_identity_sha256,
                    dependency_identity_sha256=job.dependency_identity_sha256,
                )
            )
            continue

        raw_output_path = raw_result.get("output_path")
        raw_output_sha = raw_result.get("output_sha256")
        raw_output_size = raw_result.get("output_size_bytes")
        if not isinstance(raw_output_path, str) or not raw_output_path:
            raise ReviewSourceError(f"successful job {job.job_id} has no output_path")
        if not isinstance(raw_output_sha, str) or len(raw_output_sha) != 64:
            raise ReviewSourceError(f"successful job {job.job_id} has invalid output_sha256")
        if isinstance(raw_output_size, bool) or not isinstance(raw_output_size, int):
            raise ReviewSourceError(f"successful job {job.job_id} has invalid output size")
        try:
            output_path = Path(raw_output_path).expanduser().resolve()
            relative = output_path.relative_to(source_dir).as_posix()
        except (OSError, ValueError) as exc:
            # A copied/moved immutable run keeps absolute paths recorded when it
            # was created. Accept only an exact suffix match with the planned
            # relative output and only when the file exists in this run.
            planned_parts = Path(job.relative_output).parts
            raw_path = Path(raw_output_path).expanduser()
            if raw_path.parts[-len(planned_parts) :] == planned_parts:
                candidate = (source_dir / job.relative_output).resolve()
                if candidate.is_file():
                    output_path = candidate
                    relative = job.relative_output
                else:
                    raise ReviewSourceError(
                        f"job {job.job_id} output path is outside the Stage 3 run: "
                        f"{raw_output_path}"
                    ) from exc
            else:
                raise ReviewSourceError(
                    f"job {job.job_id} output path is outside the Stage 3 run: {raw_output_path}"
                ) from exc
        if relative != job.relative_output:
            raise ReviewSourceError(
                f"job {job.job_id} output path {relative!r} does not match planned "
                f"path {job.relative_output!r}"
            )
        if relative not in manifest_outputs:
            raise ReviewSourceError(
                f"job {job.job_id} output is absent from the Stage 3 manifest: {relative}"
            )
        fingerprint = manifest_outputs[relative]
        if fingerprint.sha256 != raw_output_sha or fingerprint.size_bytes != raw_output_size:
            raise ReviewSourceError(
                f"job {job.job_id} report output fingerprint differs from manifest"
            )
        receipt = _validate_receipt(
            source_dir,
            job_id=job.job_id,
            input_digest=job.input_digest,
            relative_output=relative,
            output_sha256=fingerprint.sha256,
            output_size_bytes=fingerprint.size_bytes,
            image_format=job.image_format,
            expected_width=job.expected_width,
            expected_height=job.expected_height,
        )
        cache_key_value = receipt.get("cache_key")
        cache_key = cache_key_value if isinstance(cache_key_value, str) else None
        records.append(
            Stage3StillRecord(
                job_id=job.job_id,
                input_digest=job.input_digest,
                frame=job.frame,
                shot_id=job.shot_id,
                shot_index=job.shot_index,
                template_id=job.template_id,
                local_frame=job.local_frame,
                expected_width=job.expected_width,
                expected_height=job.expected_height,
                image_format=job.image_format,
                source_status=status,
                source_valid=True,
                output_path=str(output_path),
                output_sha256=fingerprint.sha256,
                output_size_bytes=fingerprint.size_bytes,
                relative_output=relative,
                cache_key=cache_key,
                receipt_status=str(receipt.get("status")),
                identity_version=job.identity_version,
                identity_mode=job.identity_mode,
                still_identity_sha256=job.still_identity_sha256,
                shot_identity_sha256=job.shot_identity_sha256,
                dependency_identity_sha256=job.dependency_identity_sha256,
            )
        )

    if not records:
        raise ReviewSourceError("Stage 3 run contains no reviewable still records")

    records.sort(key=lambda item: (item.frame, item.shot_index, item.job_id))
    return Stage3RunSnapshot(
        run_id=source_dir.name,
        run_dir=str(source_dir),
        project_id=plan.production_id,
        production_sha256=plan.production_sha256,
        production_title=plan.production_title,
        source_file_sha256=plan.source_file_sha256,
        source_file_size=plan.source_file_size,
        composition=plan.composition,
        image_format=plan.image_format,
        manifest_path=str(manifest_path),
        report_path=str(report_path),
        plan_path=str(plan_path),
        records=tuple(records),
        warnings=tuple(warnings),
        identity_version=plan.identity_version,
        identity_mode=plan.identity_mode,
        dependency_coverage=plan.identity_coverage,
    )

