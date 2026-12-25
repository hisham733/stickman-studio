"""Data models for the opt-in Stage 3 batch stills supervisor."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal, cast

StillImageFormat = Literal["png", "jpeg", "webp"]
JobStatus = Literal[
    "pending",
    "succeeded",
    "cache_hit",
    "adopted_existing",
    "failed",
    "cancelled",
]
RunStatus = Literal["completed", "completed_with_failures", "cancelled", "failed"]
BrowserStatus = Literal["version", "binary_sha256", "unknown"]

STILLS_SCHEMA_VERSION = "1.0"
SUPPORTED_STILL_FORMATS: tuple[StillImageFormat, ...] = ("png", "jpeg", "webp")
COMPOSITION_NAMES: tuple[str, ...] = ("StudioPreview", "StudioFilm")


@dataclass(frozen=True)
class StillSelection:
    shot_ids: tuple[str, ...] | None = None
    positions: tuple[float, ...] | None = None
    frames: tuple[int, ...] | None = None


@dataclass(frozen=True)
class StillTarget:
    frame: int
    shot_id: str
    shot_index: int
    template_id: str
    local_frame: int
    expected_width: int
    expected_height: int


@dataclass(frozen=True)
class StillJob:
    job_id: str
    input_digest: str
    frame: int
    shot_id: str
    shot_index: int
    template_id: str
    local_frame: int
    relative_output: str
    expected_width: int
    expected_height: int
    image_format: StillImageFormat


@dataclass(frozen=True)
class StillsPlan:
    production_id: str
    production_title: str
    production_sha256: str
    production_path: str
    source_file_sha256: str
    source_file_size: int
    composition: str
    image_format: StillImageFormat
    fps: int
    width: int
    height: int
    total_frames: int
    targets: tuple[StillTarget, ...]


@dataclass(frozen=True)
class BrowserIdentity:
    status: BrowserStatus
    version: str | None = None
    source: str | None = None
    binary_sha256: str | None = None
    reason: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "status": self.status,
            "version": self.version,
            "source": self.source,
            "binary_sha256": self.binary_sha256,
            "reason": self.reason,
        }


@dataclass(frozen=True)
class ToolchainFingerprint:
    node_version: str
    remotion_version: str
    remotion_cli_version: str
    package_json_sha256: str | None
    package_lock_path: str | None
    package_lock_sha256: str | None
    renderer_source_tree_sha256: str
    browser: BrowserIdentity
    platform_name: str
    machine: str
    cache_eligible: bool
    cache_disabled_reason: str | None
    schema_version: str = STILLS_SCHEMA_VERSION

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema_version": self.schema_version,
            "node_version": self.node_version,
            "remotion_version": self.remotion_version,
            "remotion_cli_version": self.remotion_cli_version,
            "package_json_sha256": self.package_json_sha256,
            "package_lock_path": self.package_lock_path,
            "package_lock_sha256": self.package_lock_sha256,
            "renderer_source_tree_sha256": self.renderer_source_tree_sha256,
            "browser": self.browser.to_dict(),
            "platform_name": self.platform_name,
            "machine": self.machine,
        }


@dataclass(frozen=True)
class StillsConfig:
    remotion_cli: Path
    remotion_entry: Path
    remotion_entry_root: Path
    node_binary: str = "node"
    max_workers: int = 1
    timeout_seconds: float = 120.0
    max_retries: int = 0
    retry_backoff_seconds: float = 0.0
    termination_grace_seconds: float = 1.0
    cache_dir: Path | None = None
    runs_root: Path | None = None
    browser_executable: Path | None = None
    protected_roots: tuple[Path, ...] = ()

    def __post_init__(self) -> None:
        if self.max_workers < 1:
            raise ValueError("max_workers must be >= 1")
        if self.timeout_seconds <= 0:
            raise ValueError("timeout_seconds must be > 0")
        if self.max_retries < 0:
            raise ValueError("max_retries must be >= 0")
        if self.retry_backoff_seconds < 0:
            raise ValueError("retry_backoff_seconds must be >= 0")
        if self.termination_grace_seconds < 0:
            raise ValueError("termination_grace_seconds must be >= 0")


@dataclass(frozen=True)
class BatchStillsRequest:
    production_path: Path
    selection: StillSelection = field(default_factory=StillSelection)
    composition: str = "StudioPreview"
    image_format: StillImageFormat = "png"
    run_dir: Path | None = None


@dataclass(frozen=True)
class AttemptRecord:
    attempt: int
    status: str
    elapsed_seconds: float
    returncode: int | None = None
    timed_out: bool = False
    cancelled: bool = False
    error: str | None = None
    stderr_excerpt: str | None = None
    expected_width: int | None = None
    expected_height: int | None = None
    actual_width: int | None = None
    actual_height: int | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "attempt": self.attempt,
            "status": self.status,
            "elapsed_seconds": self.elapsed_seconds,
            "returncode": self.returncode,
            "timed_out": self.timed_out,
            "cancelled": self.cancelled,
            "error": self.error,
            "stderr_excerpt": self.stderr_excerpt,
            "expected_width": self.expected_width,
            "expected_height": self.expected_height,
            "actual_width": self.actual_width,
            "actual_height": self.actual_height,
        }


@dataclass(frozen=True)
class JobResult:
    job: StillJob
    status: JobStatus
    attempts: tuple[AttemptRecord, ...] = ()
    output_path: str | None = None
    output_sha256: str | None = None
    output_size_bytes: int | None = None
    error: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "job": job_to_dict(self.job),
            "status": self.status,
            "attempts": [attempt.to_dict() for attempt in self.attempts],
            "output_path": self.output_path,
            "output_sha256": self.output_sha256,
            "output_size_bytes": self.output_size_bytes,
            "error": self.error,
        }


@dataclass(frozen=True)
class BatchStillsReport:
    run_id: str
    invocation_id: str
    project_id: str
    production_sha256: str
    composition: str
    toolchain: ToolchainFingerprint
    cache_enabled: bool
    cache_disabled_reason: str | None
    cache_hits: int
    status: RunStatus
    jobs: tuple[JobResult, ...]
    counts: dict[str, int]
    run_dir: str
    manifest_path: str
    report_json_path: str
    report_markdown_path: str
    timing_json_path: str
    timing_markdown_path: str
    warnings: tuple[str, ...] = ()

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema_version": STILLS_SCHEMA_VERSION,
            "run_id": self.run_id,
            "invocation_id": self.invocation_id,
            "project_id": self.project_id,
            "production_sha256": self.production_sha256,
            "composition": self.composition,
            "status": self.status,
            "cache_enabled": self.cache_enabled,
            "cache_disabled_reason": self.cache_disabled_reason,
            "cache_hits": self.cache_hits,
            "counts": self.counts,
            "run_dir": self.run_dir,
            "manifest_path": self.manifest_path,
            "report_json_path": self.report_json_path,
            "report_markdown_path": self.report_markdown_path,
            "timing_json_path": self.timing_json_path,
            "timing_markdown_path": self.timing_markdown_path,
            "warnings": list(self.warnings),
            "toolchain": self.toolchain.to_dict(),
            "jobs": [job.to_dict() for job in self.jobs],
        }


def job_to_dict(job: StillJob) -> dict[str, Any]:
    return {
        "job_id": job.job_id,
        "input_digest": job.input_digest,
        "frame": job.frame,
        "shot_id": job.shot_id,
        "shot_index": job.shot_index,
        "template_id": job.template_id,
        "local_frame": job.local_frame,
        "relative_output": job.relative_output,
        "expected_width": job.expected_width,
        "expected_height": job.expected_height,
        "image_format": job.image_format,
    }


def job_from_dict(data: dict[str, Any]) -> StillJob:
    return StillJob(
        job_id=str(data["job_id"]),
        input_digest=str(data["input_digest"]),
        frame=int(data["frame"]),
        shot_id=str(data["shot_id"]),
        shot_index=int(data["shot_index"]),
        template_id=str(data["template_id"]),
        local_frame=int(data["local_frame"]),
        relative_output=str(data["relative_output"]),
        expected_width=int(data["expected_width"]),
        expected_height=int(data["expected_height"]),
        image_format=cast(StillImageFormat, data["image_format"]),
    )


def target_to_dict(target: StillTarget) -> dict[str, Any]:
    return {
        "frame": target.frame,
        "shot_id": target.shot_id,
        "shot_index": target.shot_index,
        "template_id": target.template_id,
        "local_frame": target.local_frame,
        "expected_width": target.expected_width,
        "expected_height": target.expected_height,
    }


def target_from_dict(data: dict[str, Any]) -> StillTarget:
    return StillTarget(
        frame=int(data["frame"]),
        shot_id=str(data["shot_id"]),
        shot_index=int(data["shot_index"]),
        template_id=str(data["template_id"]),
        local_frame=int(data["local_frame"]),
        expected_width=int(data["expected_width"]),
        expected_height=int(data["expected_height"]),
    )


def selection_to_dict(selection: StillSelection) -> dict[str, Any]:
    return {
        "shot_ids": list(selection.shot_ids) if selection.shot_ids is not None else None,
        "positions": list(selection.positions) if selection.positions is not None else None,
        "frames": list(selection.frames) if selection.frames is not None else None,
    }


def selection_from_dict(data: dict[str, Any]) -> StillSelection:
    shot_ids_raw = data.get("shot_ids")
    positions_raw = data.get("positions")
    frames_raw = data.get("frames")
    return StillSelection(
        shot_ids=tuple(str(item) for item in shot_ids_raw) if shot_ids_raw is not None else None,
        positions=(
            tuple(float(item) for item in positions_raw)
            if positions_raw is not None
            else None
        ),
        frames=tuple(int(item) for item in frames_raw) if frames_raw is not None else None,
    )


def plan_to_dict(plan: StillsPlan) -> dict[str, Any]:
    return {
        "schema_version": STILLS_SCHEMA_VERSION,
        "production_id": plan.production_id,
        "production_title": plan.production_title,
        "production_sha256": plan.production_sha256,
        "production_path": plan.production_path,
        "source_file_sha256": plan.source_file_sha256,
        "source_file_size": plan.source_file_size,
        "composition": plan.composition,
        "image_format": plan.image_format,
        "fps": plan.fps,
        "width": plan.width,
        "height": plan.height,
        "total_frames": plan.total_frames,
        "targets": [target_to_dict(target) for target in plan.targets],
    }


def plan_from_dict(data: dict[str, Any]) -> StillsPlan:
    return StillsPlan(
        production_id=str(data["production_id"]),
        production_title=str(data["production_title"]),
        production_sha256=str(data["production_sha256"]),
        production_path=str(data["production_path"]),
        source_file_sha256=str(data["source_file_sha256"]),
        source_file_size=int(data["source_file_size"]),
        composition=str(data["composition"]),
        image_format=data["image_format"],
        fps=int(data["fps"]),
        width=int(data["width"]),
        height=int(data["height"]),
        total_frames=int(data["total_frames"]),
        targets=tuple(target_from_dict(item) for item in data["targets"]),
    )
