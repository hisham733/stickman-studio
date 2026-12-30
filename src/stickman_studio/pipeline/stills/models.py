"""Data models for the opt-in Stage 3 batch stills supervisor."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import TYPE_CHECKING, Any, Literal, cast

from ..concurrency_profiles import (
    DEFAULT_CONCURRENCY_PROFILE,
    VALID_CONCURRENCY_PROFILES,
)

if TYPE_CHECKING:
    from ..production.thermal import ThermalSettings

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
    identity_version: str | None = None
    identity_mode: str | None = None
    still_identity_sha256: str | None = None
    shot_identity_sha256: str | None = None
    dependency_identity_sha256: str | None = None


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
    production_payload: dict[str, Any] = field(default_factory=dict)
    identity_version: str | None = None
    identity_mode: str | None = None
    identity_coverage: dict[str, Any] | None = None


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


STILL_DEPENDENCY_SCHEMA_VERSION = "3.0"
STILLS_IDENTITY_VERSION = "3.0"


@dataclass(frozen=True)
class StillDependencyFingerprint:
    """Conservative dependency coverage for the versioned still-cache identity."""

    remotion_source_tree_sha256: str
    remotion_config_sha256: str | None
    public_asset_tree_sha256: str
    public_asset_file_count: int
    external_composition_sources_sha256: str
    external_composition_source_count: int
    fonts_sha256: str
    font_file_count: int
    package_json_sha256: str | None
    package_lock_sha256: str | None
    graphics_profile: str
    graphics_output_policy: str
    dependency_complete: bool
    missing_dependencies: tuple[str, ...] = ()
    schema_version: str = STILL_DEPENDENCY_SCHEMA_VERSION
    system_fonts_sha256: str | None = None
    system_font_file_count: int = 0
    system_font_roots: tuple[dict[str, Any], ...] = ()
    renderer_mode: str = "svg"
    renderer_identity: dict[str, Any] | None = None
    renderer_identity_sha256: str | None = None

    def to_dict(self) -> dict[str, Any]:
        payload = {
            "schema_version": self.schema_version,
            "remotion_source_tree_sha256": self.remotion_source_tree_sha256,
            "remotion_config_sha256": self.remotion_config_sha256,
            "public_asset_tree_sha256": self.public_asset_tree_sha256,
            "public_asset_file_count": self.public_asset_file_count,
            "external_composition_sources_sha256": self.external_composition_sources_sha256,
            "external_composition_source_count": self.external_composition_source_count,
            "fonts_sha256": self.fonts_sha256,
            "font_file_count": self.font_file_count,
            "package_json_sha256": self.package_json_sha256,
            "package_lock_sha256": self.package_lock_sha256,
            "graphics_profile": self.graphics_profile,
            "graphics_output_policy": self.graphics_output_policy,
            "dependency_complete": self.dependency_complete,
            "missing_dependencies": list(self.missing_dependencies),
            "system_fonts_sha256": self.system_fonts_sha256,
            "system_font_file_count": self.system_font_file_count,
            "system_font_roots": [dict(item) for item in self.system_font_roots],
        }
        if self.renderer_identity is not None or self.renderer_mode != "svg":
            payload["renderer_mode"] = self.renderer_mode
            payload["renderer_identity"] = (
                dict(self.renderer_identity) if self.renderer_identity is not None else None
            )
            payload["renderer_identity_sha256"] = self.renderer_identity_sha256
        return payload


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
    dependencies: StillDependencyFingerprint | None = None
    timeline_safety: dict[str, Any] | None = None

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
            "dependencies": self.dependencies.to_dict() if self.dependencies is not None else None,
            "timeline_safety": self.timeline_safety,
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
    concurrency_profile: str = DEFAULT_CONCURRENCY_PROFILE
    concurrency_history_path: Path | None = None
    max_workers_explicit: bool = False
    thermal: ThermalSettings | None = None
    # Stage 7.6.2 conservative dependency coverage and opt-in batch path.
    external_composition_sources: tuple[Path, ...] = ()
    public_dirs: tuple[Path, ...] = ()
    font_paths: tuple[Path, ...] = ()
    system_font_dirs: tuple[Path, ...] | None = None
    graphics_profile: str = "deterministic"
    graphics_output_policy: str = "pixel_locked"
    renderer_mode: str = "svg"
    batch_stills: bool = False
    batch_helper_script: Path | None = None
    bundle_cache_dir: Path | None = None
    disable_bundle_cache: bool = False
    capability_cache_dir: Path | None = None
    use_capability_cache: bool = True

    def __post_init__(self) -> None:
        if self.max_workers < 1:
            raise ValueError("max_workers must be >= 1")
        if self.concurrency_profile not in VALID_CONCURRENCY_PROFILES:
            raise ValueError(
                "concurrency_profile must be one of "
                f"{VALID_CONCURRENCY_PROFILES}; got {self.concurrency_profile!r}"
            )
        if self.concurrency_profile != "manual" and (
            self.max_workers_explicit or self.max_workers != 1
        ):
            raise ValueError(
                "explicit max_workers conflicts with concurrency_profile "
                f"{self.concurrency_profile!r}; omit max_workers or use profile 'manual'"
            )
        if self.timeout_seconds <= 0:
            raise ValueError("timeout_seconds must be > 0")
        if self.max_retries < 0:
            raise ValueError("max_retries must be >= 0")
        if self.retry_backoff_seconds < 0:
            raise ValueError("retry_backoff_seconds must be >= 0")
        if self.termination_grace_seconds < 0:
            raise ValueError("termination_grace_seconds must be >= 0")
        if self.graphics_profile not in ("deterministic", "fast", "auto"):
            raise ValueError(
                "graphics_profile must be deterministic, fast or auto; "
                f"got {self.graphics_profile!r}"
            )
        if self.graphics_output_policy not in ("draft", "pixel_locked", "gpu_native"):
            raise ValueError(
                "graphics_output_policy must be draft, pixel_locked or gpu_native; "
                f"got {self.graphics_output_policy!r}"
            )
        if self.renderer_mode not in ("svg", "webgl2", "hybrid"):
            raise ValueError(
                f"renderer_mode must be svg, webgl2 or hybrid; got {self.renderer_mode!r}"
            )
        if self.graphics_profile == "fast" and self.graphics_output_policy == "pixel_locked":
            raise ValueError(
                "graphics_profile 'fast' conflicts with graphics_output_policy 'pixel_locked'"
            )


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
    concurrency: dict[str, Any] | None = None
    thermal: dict[str, Any] | None = None
    cache_metrics: dict[str, Any] | None = None
    incremental: dict[str, Any] | None = None

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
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
        if self.concurrency is not None:
            payload["concurrency"] = self.concurrency
        if self.thermal is not None:
            payload["thermal"] = self.thermal
        if self.cache_metrics is not None:
            payload["cache"] = self.cache_metrics
        if self.incremental is not None:
            payload["incremental"] = self.incremental
        return payload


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
        "identity_version": job.identity_version,
        "identity_mode": job.identity_mode,
        "still_identity_sha256": job.still_identity_sha256,
        "shot_identity_sha256": job.shot_identity_sha256,
        "dependency_identity_sha256": job.dependency_identity_sha256,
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
        identity_version=(
            str(data["identity_version"]) if data.get("identity_version") is not None else None
        ),
        identity_mode=(
            str(data["identity_mode"]) if data.get("identity_mode") is not None else None
        ),
        still_identity_sha256=(
            str(data["still_identity_sha256"])
            if data.get("still_identity_sha256") is not None
            else None
        ),
        shot_identity_sha256=(
            str(data["shot_identity_sha256"])
            if data.get("shot_identity_sha256") is not None
            else None
        ),
        dependency_identity_sha256=(
            str(data["dependency_identity_sha256"])
            if data.get("dependency_identity_sha256") is not None
            else None
        ),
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
        "production_payload": dict(plan.production_payload),
        "identity_version": plan.identity_version,
        "identity_mode": plan.identity_mode,
        "identity_coverage": (
            dict(plan.identity_coverage) if plan.identity_coverage is not None else None
        ),
    }


def plan_from_dict(data: dict[str, Any]) -> StillsPlan:
    raw_payload = data.get("production_payload")
    raw_coverage = data.get("identity_coverage")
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
        production_payload=dict(raw_payload) if isinstance(raw_payload, dict) else {},
        identity_version=(
            str(data["identity_version"])
            if data.get("identity_version") is not None
            else None
        ),
        identity_mode=(
            str(data["identity_mode"]) if data.get("identity_mode") is not None else None
        ),
        identity_coverage=(
            dict(raw_coverage) if isinstance(raw_coverage, dict) else None
        ),
    )
