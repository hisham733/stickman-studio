"""Models for Stage 6 final production orchestration."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Literal

from ..audio.models import AudioToolConfig
from .concurrency import DEFAULT_CONCURRENCY_PROFILE, VALID_CONCURRENCY_PROFILES
from .graphics import GraphicsSettings
from .thermal import ThermalSettings

PRODUCTION_SCHEMA_VERSION = "1.0"
ReviewPolicy = Literal["required_for_selected", "not_required"]
GateStatus = Literal["passed", "failed", "not_applicable"]
ProductionStatus = Literal["completed", "failed", "cancelled"]


def utc_now() -> str:
    return datetime.now(UTC).isoformat(timespec="milliseconds")


@dataclass(frozen=True)
class RenderSettings:
    node_binary: str = "node"
    remotion_cli: Path | None = None
    remotion_entry: Path | None = None
    remotion_entry_root: Path | None = None
    codec: str = "h264"
    crf: int = 20
    preset: str = "medium"
    concurrency: int = 1
    concurrency_profile: str = DEFAULT_CONCURRENCY_PROFILE
    concurrency_history_path: Path | None = None
    concurrency_explicit: bool = False
    timeout_seconds: float = 900.0
    graphics: GraphicsSettings = field(default_factory=GraphicsSettings)
    renderer_mode: str = "svg"
    thermal: ThermalSettings = field(default_factory=ThermalSettings)
    # Stage 7.6.2 execution-only bundle reuse settings (excluded from legacy hash).
    bundle_cache_enabled: bool = True
    bundle_cache_dir: Path | None = None
    serve_url: str | None = None
    # Stage 7.6.4A execution/cache policy and conservative dependency inputs.
    # These are excluded from the historical render-settings hash; the versioned
    # video output contract captures output-affecting dependency configuration.
    video_cache_enabled: bool = True
    video_cache_dir: Path | None = None
    final_mux_cache_enabled: bool = True
    final_mux_cache_dir: Path | None = None
    external_composition_sources: tuple[Path, ...] = ()
    public_dirs: tuple[Path, ...] = ()
    font_paths: tuple[Path, ...] = ()
    system_font_dirs: tuple[Path, ...] | None = None

    def __post_init__(self) -> None:
        if self.concurrency_profile not in VALID_CONCURRENCY_PROFILES:
            raise ValueError(
                "concurrency_profile must be one of "
                f"{VALID_CONCURRENCY_PROFILES}; got {self.concurrency_profile!r}"
            )
        if (
            isinstance(self.concurrency, bool)
            or not isinstance(self.concurrency, int)
            or self.concurrency < 1
        ):
            raise ValueError("concurrency must be a positive integer")
        if self.concurrency_explicit and self.concurrency_profile != "manual":
            raise ValueError(
                "explicit concurrency conflicts with concurrency_profile "
                f"{self.concurrency_profile!r}; omit concurrency or use profile 'manual'"
            )
        if self.renderer_mode not in ("svg", "webgl2", "hybrid"):
            raise ValueError(
                f"renderer_mode must be svg, webgl2 or hybrid; got {self.renderer_mode!r}"
            )

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "node_binary": self.node_binary,
            "remotion_cli": str(self.remotion_cli) if self.remotion_cli else None,
            "remotion_entry": str(self.remotion_entry) if self.remotion_entry else None,
            "remotion_entry_root": (
                str(self.remotion_entry_root) if self.remotion_entry_root else None
            ),
            "codec": self.codec,
            "crf": self.crf,
            "preset": self.preset,
            "concurrency": self.concurrency,
            "timeout_seconds": self.timeout_seconds,
        }
        # Preserve the historical render-settings hash for the default backend so
        # approved pixel-locked Stage 6 reuse identities stay valid. Non-default
        # graphics settings are part of the hash and force a new render. Thermal
        # protection settings do not affect rendered pixels and are never part of
        # the render identity/hash.
        if not self.graphics.is_default:
            payload["graphics"] = self.graphics.to_dict()
        if self.renderer_mode != "svg":
            payload["renderer_mode"] = self.renderer_mode
        if self.concurrency_profile != DEFAULT_CONCURRENCY_PROFILE:
            payload["concurrency_profile"] = self.concurrency_profile
        if self.serve_url is not None:
            payload["serve_url"] = self.serve_url
        return payload


@dataclass(frozen=True)
class ProductionRequest:
    production_path: Path | None = None
    spec_path: Path | None = None
    review_policy: str | None = None
    review_selected_frames: tuple[int, ...] = ()
    stage3_run_dir: Path | None = None
    review_root: Path | None = None
    audio_handoff_path: Path | None = None
    output_path: Path | None = None
    run_dir: Path | None = None
    workspace_root: Path | None = None
    project_root: Path | None = None
    protected_roots: tuple[Path, ...] = ()
    render: RenderSettings = field(default_factory=RenderSettings)
    audio_tools: AudioToolConfig = field(default_factory=AudioToolConfig)
    reuse_video_path: Path | None = None
    reuse_video_identity_path: Path | None = None
    stage4_sheet_report_path: Path | None = None
    stage4_review_timing_path: Path | None = None
    stage5_master_report_path: Path | None = None
    prerequisite_timing_paths: tuple[Path, ...] = ()
    authoring_seconds: float | None = None
    review_seconds: float | None = None
    workflow_total_seconds: float | None = None
    capability_cache_enabled: bool = True
    capability_cache_dir: Path | None = None


@dataclass(frozen=True)
class CapabilityReport:
    node_version: str
    remotion_version: str | None
    remotion_cli_version: str | None
    compositions: tuple[str, ...]
    templates: tuple[str, ...]
    characters: tuple[str, ...]
    props: tuple[str, ...]
    backdrops: tuple[str, ...]
    studio_preview_is_studio_film: bool
    shared_shot_renderer_path: bool
    muted_supported: bool
    stage2_source_tree_sha256: str
    toolchain_fingerprint: str
    audio_toolchain: dict[str, Any]
    timeline: dict[str, Any] = field(default_factory=dict)
    missing_capabilities: tuple[str, ...] = ()
    fake: bool = False
    cache: dict[str, Any] | None = None

    @property
    def ok(self) -> bool:
        return (
            not self.missing_capabilities
            and self.studio_preview_is_studio_film
            and self.shared_shot_renderer_path
            and self.muted_supported
        )

    def to_dict(self) -> dict[str, Any]:
        payload = {
            "node_version": self.node_version,
            "remotion_version": self.remotion_version,
            "remotion_cli_version": self.remotion_cli_version,
            "compositions": list(self.compositions),
            "templates": list(self.templates),
            "characters": list(self.characters),
            "props": list(self.props),
            "backdrops": list(self.backdrops),
            "studio_preview_is_studio_film": self.studio_preview_is_studio_film,
            "shared_shot_renderer_path": self.shared_shot_renderer_path,
            "muted_supported": self.muted_supported,
            "stage2_source_tree_sha256": self.stage2_source_tree_sha256,
            "toolchain_fingerprint": self.toolchain_fingerprint,
            "audio_toolchain": self.audio_toolchain,
            "timeline": self.timeline,
            "missing_capabilities": list(self.missing_capabilities),
            "ok": self.ok,
        }
        if self.cache is not None:
            payload["cache"] = self.cache
        return payload


@dataclass(frozen=True)
class StudioProductionSnapshot:
    path: str
    payload: dict[str, Any]
    sha256: str
    size_bytes: int
    canonical_sha256: str
    generated: bool
    source_path: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "path": self.path,
            "payload": self.payload,
            "sha256": self.sha256,
            "size_bytes": self.size_bytes,
            "canonical_sha256": self.canonical_sha256,
            "generated": self.generated,
            "source_path": self.source_path,
        }


@dataclass(frozen=True)
class GateIssue:
    severity: Literal["error", "warning"]
    code: str
    field: str
    message: str
    actual: Any = None
    expected: Any = None
    artifact: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "severity": self.severity,
            "code": self.code,
            "field": self.field,
            "message": self.message,
            "actual": self.actual,
            "expected": self.expected,
            "artifact": self.artifact,
        }


@dataclass(frozen=True)
class GateResult:
    gate: str
    status: GateStatus
    issues: tuple[GateIssue, ...] = ()
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "gate": self.gate,
            "status": self.status,
            "issues": [issue.to_dict() for issue in self.issues],
            "metadata": self.metadata,
        }


@dataclass(frozen=True)
class ProductionPlan:
    schema_version: str
    invocation_id: str
    run_id: str
    project_id: str
    production_snapshot_path: str
    production_sha256: str
    production_canonical_sha256: str
    production_generated: bool
    timeline: dict[str, Any]
    review_policy: str
    selected_review_frames: tuple[int, ...]
    stage3_run_dir: str | None
    review_root: str | None
    audio_handoff_path: str | None
    output_path: str | None
    reuse_video_path: str | None
    workspace_root: str
    run_dir: str
    render_settings: dict[str, Any]
    audio_tools: dict[str, Any]
    stage2_source_tree_sha256: str
    toolchain_fingerprint: str
    capability_report: dict[str, Any]
    audio_handoff_fingerprint: str | None
    gate_expectations: dict[str, Any]

    def to_dict(self) -> dict[str, Any]:
        return {name: getattr(self, name) for name in self.__dataclass_fields__}

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ProductionPlan:
        return cls(
            schema_version=str(data["schema_version"]),
            invocation_id=str(data["invocation_id"]),
            run_id=str(data["run_id"]),
            project_id=str(data["project_id"]),
            production_snapshot_path=str(data["production_snapshot_path"]),
            production_sha256=str(data["production_sha256"]),
            production_canonical_sha256=str(data["production_canonical_sha256"]),
            production_generated=bool(data["production_generated"]),
            timeline=dict(data["timeline"]),
            review_policy=str(data["review_policy"]),
            selected_review_frames=tuple(int(v) for v in data.get("selected_review_frames", [])),
            stage3_run_dir=data.get("stage3_run_dir"),
            review_root=data.get("review_root"),
            audio_handoff_path=data.get("audio_handoff_path"),
            output_path=data.get("output_path"),
            reuse_video_path=data.get("reuse_video_path"),
            workspace_root=str(data["workspace_root"]),
            run_dir=str(data["run_dir"]),
            render_settings=dict(data["render_settings"]),
            audio_tools=dict(data["audio_tools"]),
            stage2_source_tree_sha256=str(data["stage2_source_tree_sha256"]),
            toolchain_fingerprint=str(data["toolchain_fingerprint"]),
            capability_report=dict(data["capability_report"]),
            audio_handoff_fingerprint=data.get("audio_handoff_fingerprint"),
            gate_expectations=dict(data.get("gate_expectations", {})),
        )


@dataclass(frozen=True)
class VideoReuseIdentity:
    production_sha256: str
    production_canonical_sha256: str
    stage2_source_tree_sha256: str
    toolchain_fingerprint: str
    render_settings_sha256: str
    timeline_sha256: str
    video_sha256: str
    video_size_bytes: int
    decoded_frame_fingerprint: str
    frame_count: int

    def to_dict(self) -> dict[str, Any]:
        return {
            "production_sha256": self.production_sha256,
            "production_canonical_sha256": self.production_canonical_sha256,
            "stage2_source_tree_sha256": self.stage2_source_tree_sha256,
            "toolchain_fingerprint": self.toolchain_fingerprint,
            "render_settings_sha256": self.render_settings_sha256,
            "timeline_sha256": self.timeline_sha256,
            "video_sha256": self.video_sha256,
            "video_size_bytes": self.video_size_bytes,
            "decoded_frame_fingerprint": self.decoded_frame_fingerprint,
            "frame_count": self.frame_count,
        }


@dataclass(frozen=True)
class VideoRenderResult:
    path: str
    sha256: str
    size_bytes: int
    command: list[str]
    elapsed_seconds: float
    reused: bool
    decoded_frame_fingerprint: str | None = None
    frame_count: int | None = None
    graphics: dict[str, Any] | None = None
    thermal: dict[str, Any] | None = None
    concurrency: dict[str, Any] | None = None
    bundle_cache: dict[str, Any] | None = None

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "path": self.path,
            "sha256": self.sha256,
            "size_bytes": self.size_bytes,
            "command": list(self.command),
            "elapsed_seconds": self.elapsed_seconds,
            "reused": self.reused,
            "decoded_frame_fingerprint": self.decoded_frame_fingerprint,
            "frame_count": self.frame_count,
        }
        if self.graphics is not None:
            payload["graphics"] = self.graphics
        if self.thermal is not None:
            payload["thermal"] = self.thermal
        if self.concurrency is not None:
            payload["concurrency"] = self.concurrency
        if self.bundle_cache is not None:
            payload["bundle_cache"] = self.bundle_cache
        return payload


@dataclass(frozen=True)
class RemuxStageResult:
    status: Literal["passed", "failed", "cancelled"]
    output_path: str
    command: list[str]
    command_validated_copy_only: bool
    video_fingerprint_before: str | None
    video_fingerprint_after: str | None
    frame_count_before: int | None
    frame_count_after: int | None
    metrics: dict[str, Any]
    issues: tuple[GateIssue, ...]
    remux_elapsed_seconds: float
    post_validation_seconds: float
    integrity_seconds: float
    reused: bool = False
    cache_metrics: dict[str, Any] | None = None

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "status": self.status,
            "output_path": self.output_path,
            "command": list(self.command),
            "command_validated_copy_only": self.command_validated_copy_only,
            "video_fingerprint_before": self.video_fingerprint_before,
            "video_fingerprint_after": self.video_fingerprint_after,
            "frame_count_before": self.frame_count_before,
            "frame_count_after": self.frame_count_after,
            "metrics": self.metrics,
            "issues": [issue.to_dict() for issue in self.issues],
            "remux_elapsed_seconds": self.remux_elapsed_seconds,
            "post_validation_seconds": self.post_validation_seconds,
            "integrity_seconds": self.integrity_seconds,
            "reused": self.reused,
        }
        if self.cache_metrics is not None:
            payload["cache_metrics"] = self.cache_metrics
        return payload


@dataclass(frozen=True)
class ProductionTimingReport:
    stage6_seconds: float
    stage6_stages: tuple[dict[str, Any], ...]
    prerequisite_references: tuple[dict[str, Any], ...]
    human_authoring_seconds: float | None
    human_review_seconds: float | None
    human_measured: bool
    automated_processing_seconds: float | None
    total_production_seconds: float | None
    notes: tuple[str, ...] = ()

    def to_dict(self) -> dict[str, Any]:
        return {
            "stage6_seconds": self.stage6_seconds,
            "stage6_stages": list(self.stage6_stages),
            "prerequisite_references": list(self.prerequisite_references),
            "human_authoring_seconds": self.human_authoring_seconds,
            "human_review_seconds": self.human_review_seconds,
            "human_measured": self.human_measured,
            "automated_processing_seconds": self.automated_processing_seconds,
            "total_production_seconds": self.total_production_seconds,
            "notes": list(self.notes),
            "video_render_measured": any(
                stage.get("stage") == "video_render" for stage in self.stage6_stages
            ),
        }


@dataclass(frozen=True)
class GateReport:
    invocation_id: str
    project_id: str
    status: Literal["passed", "failed"]
    plan_path: str | None
    gate_results: tuple[GateResult, ...]
    issues: tuple[GateIssue, ...]
    report_json_path: str | None = None
    report_markdown_path: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema_version": PRODUCTION_SCHEMA_VERSION,
            "invocation_id": self.invocation_id,
            "project_id": self.project_id,
            "status": self.status,
            "plan_path": self.plan_path,
            "gate_results": [result.to_dict() for result in self.gate_results],
            "issues": [issue.to_dict() for issue in self.issues],
            "report_json_path": self.report_json_path,
            "report_markdown_path": self.report_markdown_path,
        }


@dataclass(frozen=True)
class ProductionReport:
    invocation_id: str
    run_id: str
    project_id: str
    status: ProductionStatus
    review_policy: str
    production_sha256: str
    production_canonical_sha256: str
    timeline: dict[str, Any]
    gate_results: tuple[GateResult, ...]
    gate_ok: bool
    output_path: str | None
    output_sha256: str | None
    output_size_bytes: int | None
    video: dict[str, Any] | None
    video_reused: bool
    audio_handoff_path: str | None
    audio_aac_path: str | None
    remux: dict[str, Any] | None
    final_qa: dict[str, Any] | None
    issues: tuple[GateIssue, ...]
    timing: ProductionTimingReport
    manifest_path: str | None
    report_json_path: str | None
    report_markdown_path: str | None
    workspace_dir: str
    warnings: tuple[str, ...] = ()
    thermal: dict[str, Any] | None = None
    capability_cache: dict[str, Any] | None = None
    video_cache: dict[str, Any] | None = None
    remux_cache: dict[str, Any] | None = None
    verification: dict[str, Any] | None = None

    def to_dict(self) -> dict[str, Any]:
        payload = {
            "schema_version": PRODUCTION_SCHEMA_VERSION,
            "invocation_id": self.invocation_id,
            "run_id": self.run_id,
            "project_id": self.project_id,
            "status": self.status,
            "review_policy": self.review_policy,
            "production_sha256": self.production_sha256,
            "production_canonical_sha256": self.production_canonical_sha256,
            "timeline": self.timeline,
            "gate_results": [result.to_dict() for result in self.gate_results],
            "gate_ok": self.gate_ok,
            "output_path": self.output_path,
            "output_sha256": self.output_sha256,
            "output_size_bytes": self.output_size_bytes,
            "video": self.video,
            "video_reused": self.video_reused,
            "audio_handoff_path": self.audio_handoff_path,
            "audio_aac_path": self.audio_aac_path,
            "remux": self.remux,
            "final_qa": self.final_qa,
            "issues": [issue.to_dict() for issue in self.issues],
            "timing": self.timing.to_dict(),
            "manifest_path": self.manifest_path,
            "report_json_path": self.report_json_path,
            "report_markdown_path": self.report_markdown_path,
            "workspace_dir": self.workspace_dir,
            "warnings": list(self.warnings),
            "thermal": self.thermal,
        }
        if self.capability_cache is not None:
            payload["capability_cache"] = self.capability_cache
        if self.video_cache is not None:
            payload["video_cache"] = self.video_cache
        if self.remux_cache is not None:
            payload["remux_cache"] = self.remux_cache
        if self.verification is not None:
            payload["verification"] = self.verification
        return payload
