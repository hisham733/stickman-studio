"""Unified, thin workflow adapters over existing Stage 3-6 APIs and CLIs."""

from __future__ import annotations

import json
import shlex
import shutil
from pathlib import Path
from typing import Any

from ..audio.models import (
    AudioMasterRequest,
    AudioProfile,
    AudioRemuxRequest,
    AudioToolConfig,
    AudioValidationRequest,
)
from ..production.thermal import (
    DEFAULT_POLL_SECONDS,
    DEFAULT_PREFLIGHT_MAX_C,
    DEFAULT_SENSOR_FAILURE_LIMIT,
    DEFAULT_STOP_C,
    ThermalSettings,
)
from .discovery import (
    ProductionLayout,
    ProductionOverrides,
    read_json_object,
    utc_now_iso,
)
from .errors import WorkflowError
from .reporting import (
    build_compact_summary,
    build_report,
    build_review_planning,
    render_report_markdown,
)
from .stills_policy import (
    find_case_insensitive_stem_collisions,
    resolve_batch_stills_decision,
    validate_output_path,
)
from .status import (
    WORKFLOW_STATUS_SCHEMA_VERSION,
    build_workflow_status,
    derive_workflow_status,
    write_workflow_status,
)

ACTIVE_OPT_IN_FEATURES: dict[str, dict[str, str]] = {
    "deterministic_swiftshader_pixel_locked": {
        "status": "active_default",
        "detail": "default Stage 6 graphics path; hardware acceleration is disabled for masters",
    },
    "thermal_protection_stage6": {
        "status": "active_default",
        "detail": "fail-closed 75 C preflight / 90 C stop with missing CPU sensor failure",
    },
    "incremental_stills_cache_v3": {
        "status": "active_default_when_dependencies_complete",
        "detail": "Stage 3 still identity/cache; legacy cache markers remain readable",
    },
    "review_page_cache": {
        "status": "active_default",
        "detail": "Stage 4 contact-sheet page cache and additive v2 approval ledger",
    },
    "video_output_cache": {
        "status": "active_default_when_contract_complete",
        "detail": "content-addressed video-only cache; fails closed without complete dependencies",
    },
    "final_mux_cache": {
        "status": "active_default_when_contract_complete",
        "detail": "narrow copy-only final mux cache after validated QA",
    },
    "prepared_bundle_cache": {
        "status": "active_default_when_compatible",
        "detail": "execution-only bundle reuse with entry fallback",
    },
    "webgl2_renderer_package": {
        "status": "active_opt_in_explicit",
        "detail": "explicit renderer selection svg|webgl2|hybrid; svg remains legacy default",
    },
    "batch_stills": {
        "status": "opt_in_verified_educational_auto",
        "detail": "auto-preferred for verified multi-frame educational StudioPreview reviews; "
        "all other runs keep the per-job default or require explicit --batch-stills",
    },
    "hardware_graphics_fast": {
        "status": "opt_in_draft_only",
        "detail": "fast ANGLE requires draft output policy; pixel_locked conflict is refused",
    },
    "adaptive_concurrency_auto": {
        "status": "opt_in_unavailable_without_measurements",
        "detail": "auto falls back to 1 when benchmark history is absent",
    },
    "svg_optimization_candidates": {
        "status": "not_wired_awaiting_real_validation",
        "detail": "isolated library components are not wired into approved compositions",
    },
    "cache_maintenance_cleanup": {
        "status": "opt_in_explicit_apply",
        "detail": "read-only by default; cleanup requires explicit --apply and policy",
    },
}


def _path_arg(args: Any, name: str) -> Path | None:
    value = getattr(args, name, None)
    if value is None:
        return None
    return Path(value).expanduser().resolve()


def _cmd(*parts: object) -> str:
    return " ".join(shlex.quote(str(part)) for part in parts)


def _overrides_from_args(args: Any) -> ProductionOverrides:
    return ProductionOverrides(
        stage3_run=getattr(args, "stage3_run", None),
        review_root=getattr(args, "review_root", None),
        handoff=getattr(args, "handoff", None),
        run_dir=getattr(args, "run_dir", None),
        output=getattr(args, "output", None),
        audio_plan=getattr(args, "plan", None),
        status_file=getattr(args, "status_file", None),
        workspace_root=getattr(args, "workspace_root", None),
    )


def _resolve_production_renderer(layout: ProductionLayout) -> Any:
    from ..production.renderer_policy import resolve_renderer_from_file

    return resolve_renderer_from_file(layout.identity.studio_path)


def _effective_graphics_and_thermal(
    args: Any,
    selection: Any,
    *,
    thermal_enabled: bool | None = None,
) -> tuple[str, str, bool, float | None]:
    """Resolve graphics profile/policy and GPU monitoring from production renderer.

    Explicit non-default CLI values override the production renderer defaults.
    """
    profile = selection.graphics_profile
    policy = selection.graphics_output_policy
    arg_profile = str(getattr(args, "graphics_profile", "deterministic") or "deterministic")
    arg_policy = str(
        getattr(args, "graphics_output_policy", "pixel_locked") or "pixel_locked"
    )
    if arg_profile != "deterministic":
        profile = arg_profile
    if arg_policy != "pixel_locked":
        policy = arg_policy
    monitor_gpu = bool(selection.monitor_gpu)
    gpu_stop = selection.gpu_stop_c
    return profile, policy, monitor_gpu, gpu_stop


def _critical_blocker_codes(status: dict[str, Any]) -> list[str]:
    result: list[str] = []
    for blocker in status.get("blockers", []):
        if not isinstance(blocker, dict):
            continue
        code = str(blocker.get("code") or "")
        if code in {
            "production_spec_missing",
            "studio_production_missing",
            "studio_production_invalid",
            "production_spec_invalid",
            "production_spec_mismatch",
            "shot_manifest_invalid",
            "shot_manifest_mismatch",
            "stage1_evidence_invalid",
            "stage3_evidence_invalid",
            "stage3_marker_invalid",
            "stage3_manifest_missing",
            "stage3_foreign_run",
            "review_evidence_invalid",
            "review_workspace_invalid",
            "audio_handoff_invalid",
            "audio_handoff_not_aac",
            "production_manifest_invalid",
            "production_manifest_missing",
            "production_report_invalid",
            "production_report_missing",
            "delivery_artifact_missing",
            "delivery_artifact_changed",
            "delivery_evidence_invalid",
            "production_evidence_invalid",
            "workflow_status_tampered",
            "workflow_status_corrupt",
        }:
            result.append(code)
    return result


def _next_directory(base: Path) -> Path:
    if not base.exists():
        return base
    try:
        if base.is_dir() and not any(base.iterdir()):
            return base
    except OSError:
        pass
    index = 2
    while True:
        candidate = base.with_name(f"{base.name}-{index}")
        if not candidate.exists():
            return candidate
        index += 1


def _error_result(
    *,
    command: str,
    code: str,
    message: str,
    details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    return {
        "ok": False,
        "command": command,
        "status": "blocked",
        "code": code,
        "error": message,
        "details": details or {},
        "executed": False,
        "dry_run": True,
    }


def _status_summary(status: dict[str, Any]) -> dict[str, Any]:
    return {
        "production_id": status.get("production", {}).get("id"),
        "current_stage": status.get("current_stage"),
        "completed_stages": status.get("completed_stages", []),
        "pending_operations": status.get("pending_operations", []),
        "next_valid_command": status.get("next_valid_command"),
        "evidence_verification": status.get("evidence_verification", {}).get("state"),
    }


def _module_scan_roots(layout: ProductionLayout, args: Any) -> list[Path]:
    entry_root = (
        Path(getattr(args, "remotion_entry_root", None) or (layout.repo_root / "remotion-entry"))
        .expanduser()
        .resolve()
    )
    candidates = [
        entry_root / "src",
        entry_root / "scripts",
        layout.root / "src",
        layout.root,
    ]
    roots: list[Path] = []
    seen: set[Path] = set()
    for candidate in candidates:
        resolved = candidate.expanduser().resolve()
        if resolved in seen or not resolved.exists():
            continue
        # Production root scans stop before generated run/review/delivery dirs.
        seen.add(resolved)
        roots.append(resolved)
    return roots


def _module_collision_issues(layout: ProductionLayout, args: Any) -> list[dict[str, Any]]:
    import os

    entry_root = (
        Path(getattr(args, "remotion_entry_root", None) or (layout.repo_root / "remotion-entry"))
        .expanduser()
        .resolve()
    )
    code_roots = [entry_root / "src", entry_root / "scripts"]
    if (layout.root / "src").is_dir():
        code_roots.append(layout.root / "src")
    direct = layout.root
    if direct.is_dir():
        # Scan production-local module files at the root without walking
        # generated work/review/deliverables trees.
        collisions = _direct_root_collisions(direct)
    else:
        collisions = []
    collisions.extend(find_case_insensitive_stem_collisions(code_roots))
    return collisions


def _direct_root_collisions(root: Path) -> list[dict[str, Any]]:
    from .stills_policy import MODULE_EXTENSIONS

    groups: dict[str, list[Path]] = {}
    try:
        entries = sorted(root.iterdir(), key=lambda item: item.name)
    except OSError:
        return []
    for path in entries:
        if not path.is_file() or path.suffix.lower() not in MODULE_EXTENSIONS:
            continue
        groups.setdefault(path.stem.casefold(), []).append(path)
    issues: list[dict[str, Any]] = []
    for stem, paths in sorted(groups.items()):
        if len({item.name for item in paths}) < 2:
            continue
        issues.append(
            {
                "code": "case_insensitive_module_stem_collision",
                "message": "module files collide by case-insensitive stem in one directory: "
                + ", ".join(item.name for item in paths),
                "directory": str(root),
                "stem": stem,
                "paths": [str(item) for item in paths],
            }
        )
    return issues


def _preflight_quality_checks(
    layout: ProductionLayout, args: Any
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    output_path = _path_arg(args, "output") or layout.default_output_path
    output_issues = validate_output_path(output_path)
    collision_issues = _module_collision_issues(layout, args)
    return output_issues, collision_issues


def _thermal_retry_authorized(args: Any) -> bool:
    return bool(getattr(args, "authorize_thermal_retry", False))


# --------------------------------------------------------------------- read-only


def command_status(
    production_path: Path,
    args: Any,
    *,
    repo_root: Path | None = None,
) -> dict[str, Any]:
    overrides = _overrides_from_args(args)
    status, layout = derive_workflow_status(
        production_path,
        overrides=overrides,
        repo_root=repo_root,
        check_persisted=True,
    )
    if getattr(args, "write", False):
        clean_status, _ = derive_workflow_status(
            production_path,
            overrides=overrides,
            repo_root=repo_root,
            check_persisted=False,
        )
        write_workflow_status(clean_status, layout.status_file_path)
        status, layout = derive_workflow_status(
            production_path,
            overrides=overrides,
            repo_root=repo_root,
            check_persisted=True,
        )
    status.setdefault("ok", True)
    status["renderer"] = _resolve_production_renderer(layout).to_dict()
    status["read_only"] = not bool(getattr(args, "write", False))
    status["expensive_operations_skipped"] = True
    status["summary"] = build_compact_summary(status)
    return status


def command_next(
    production_path: Path,
    args: Any,
    *,
    repo_root: Path | None = None,
) -> dict[str, Any]:
    status = build_workflow_status(
        production_path,
        overrides=_overrides_from_args(args),
        repo_root=repo_root,
    )
    review_plan_command = None
    if status.get("current_stage") == "review":
        review_plan_command = _cmd(
            "python",
            "-m",
            "stickman_studio.pipeline.workflow",
            "review",
            status.get("production", {}).get("root"),
            "--action",
            "plan",
            "--json",
        )
    return {
        "schema_version": WORKFLOW_STATUS_SCHEMA_VERSION,
        "generated_at": utc_now_iso(),
        "ok": True,
        "production_id": status.get("production", {}).get("id"),
        "current_stage": status.get("current_stage"),
        "completed_stages": status.get("completed_stages", []),
        "pending_operations": status.get("pending_operations", []),
        "blockers": status.get("blockers", []),
        "next_recommended_action": status.get("next_recommended_action"),
        "next_valid_command": status.get("next_valid_command"),
        "review_plan_command": review_plan_command,
        "summary": build_compact_summary(status),
        "evidence_verification": status.get("evidence_verification", {}),
        "read_only": True,
        "executed": False,
        "expensive_operations_skipped": True,
    }


def command_preflight(
    production_path: Path,
    args: Any,
    *,
    repo_root: Path | None = None,
) -> dict[str, Any]:
    status, layout = derive_workflow_status(
        production_path,
        overrides=_overrides_from_args(args),
        repo_root=repo_root,
        check_persisted=False,
    )
    entry_root = (
        Path(getattr(args, "remotion_entry_root", None) or (layout.repo_root / "remotion-entry"))
        .expanduser()
        .resolve()
    )
    remotion_cli = Path(
        getattr(args, "remotion_cli", None)
        or (entry_root / "node_modules" / "@remotion" / "cli" / "remotion-cli.js")
    ).expanduser()
    remotion_entry = Path(
        getattr(args, "remotion_entry", None) or (entry_root / "src" / "index.ts")
    ).expanduser()
    studio_entry = entry_root / "src" / "studio" / "index.ts"
    node_binary = str(getattr(args, "node_binary", "node") or "node")
    ffmpeg_binary = str(getattr(args, "ffmpeg_binary", "ffmpeg") or "ffmpeg")
    ffprobe_binary = str(getattr(args, "ffprobe_binary", "ffprobe") or "ffprobe")

    checks: list[dict[str, Any]] = []

    def add_check(name: str, ok: bool, detail: Any) -> None:
        checks.append({"name": name, "ok": bool(ok), "detail": detail})

    add_check(
        "production_spec",
        status["stages"]["spec"]["status"] == "completed",
        status["stages"]["spec"],
    )
    add_check("node_binary", shutil.which(node_binary) is not None, node_binary)
    add_check("remotion_cli", remotion_cli.is_file(), str(remotion_cli))
    add_check("remotion_entry", remotion_entry.is_file(), str(remotion_entry))
    add_check("studio_entry", studio_entry.is_file(), str(studio_entry))
    add_check("ffmpeg_binary", shutil.which(ffmpeg_binary) is not None, ffmpeg_binary)
    add_check("ffprobe_binary", shutil.which(ffprobe_binary) is not None, ffprobe_binary)

    cache_root = layout.repo_root / ".cache" / "stickman-studio"
    cache_markers = {
        "stills": cache_root / "stills-cache" / ".stickman-stills-cache.json",
        "audio": cache_root / "audio" / ".stickman-stills-audio.json",
        "video": cache_root / "video" / ".stickman-video-cache.json",
        "final_mux": cache_root / "video" / "final-mux" / ".stickman-final-mux-cache.json",
    }
    cache_presence: dict[str, Any] = {}
    for name, path in cache_markers.items():
        payload, error = read_json_object(path) if path.is_file() else (None, None)
        cache_presence[name] = {
            "path": str(path),
            "present": path.is_file(),
            "owner": payload.get("owner") if isinstance(payload, dict) else None,
            "readable": path.is_file() and payload is not None and error is None,
        }

    thermal_defaults = ThermalSettings()
    critical = _critical_blocker_codes(status)
    output_path = _path_arg(args, "output") or layout.default_output_path
    output_issues = validate_output_path(output_path)
    collision_issues = _module_collision_issues(layout, args)
    renderer_selection = _resolve_production_renderer(layout)
    renderer_issues = [
        {
            "code": "renderer_unsupported",
            "message": message,
            "renderer": renderer_selection.mode,
        }
        for message in renderer_selection.errors
    ]
    add_check(
        "output_path",
        not output_issues,
        {"path": str(output_path), "issues": output_issues},
    )
    add_check(
        "module_filename_collisions",
        not collision_issues,
        {
            "roots": [str(path) for path in _module_scan_roots(layout, args)],
            "collisions": collision_issues,
        },
    )
    add_check(
        "renderer_policy",
        renderer_selection.supported and not renderer_issues,
        renderer_selection.to_dict(),
    )
    preflight_issues = [*output_issues, *collision_issues, *renderer_issues]
    blocking_findings = [*critical, *preflight_issues]
    ready = not blocking_findings
    ok = not critical
    return {
        "schema_version": WORKFLOW_STATUS_SCHEMA_VERSION,
        "generated_at": utc_now_iso(),
        "ok": ok,
        "ready": ready,
        "readiness": {
            "ready": ready,
            "blocking_findings": blocking_findings,
            "critical_blockers": critical,
            "preflight_blockers": preflight_issues,
        },
        "renderer": renderer_selection.to_dict(),
        "command": "preflight",
        "production_id": status.get("production", {}).get("id"),
        "current_stage": status.get("current_stage"),
        "checks": checks,
        "blockers": status.get("blockers", []),
        "critical_blockers": critical,
        "preflight_blockers": preflight_issues,
        "caches": cache_presence,
        "cache_policy": {
            "read_only": True,
            "modified": False,
            "reuse_guidelines": "Reuse verified stage outputs and existing Stage 3-6 caches; "
            "never delete or mutate caches from workflow status or preflight.",
        },
        "thermal": {
            "enabled": thermal_defaults.enabled,
            "preflight_max_c": thermal_defaults.preflight_max_c,
            "stop_c": thermal_defaults.stop_c,
            "gpu_stop_c": renderer_selection.gpu_stop_c or thermal_defaults.gpu_stop_c,
            "poll_seconds": thermal_defaults.poll_seconds,
            "missing_sensor_policy": thermal_defaults.missing_sensor_policy,
            "sensor_failure_limit": thermal_defaults.sensor_failure_limit,
            "defaults": {
                "preflight_max_c": DEFAULT_PREFLIGHT_MAX_C,
                "stop_c": DEFAULT_STOP_C,
                "poll_seconds": DEFAULT_POLL_SECONDS,
                "sensor_failure_limit": DEFAULT_SENSOR_FAILURE_LIMIT,
            },
        },
        "graphics": {
            "default_profile": "deterministic",
            "default_output_policy": "pixel_locked",
            "hardware_acceleration_policy": "opt_in_draft_only",
            "renderer_graphics": {
                "svg": {"profile": "deterministic", "output_policy": "pixel_locked"},
                "webgl2": {"profile": "fast", "output_policy": "gpu_native"},
                "hybrid": {"profile": "fast", "output_policy": "gpu_native"},
            },
            "renderer": renderer_selection.to_dict(),
        },
        "feature_activation": ACTIVE_OPT_IN_FEATURES,
        "read_only": True,
        "executed": False,
        "expensive_operations_skipped": True,
        "subprocesses_started": False,
    }


def command_report(
    production_path: Path,
    args: Any,
    *,
    repo_root: Path | None = None,
) -> dict[str, Any]:
    status, layout = derive_workflow_status(
        production_path,
        overrides=_overrides_from_args(args),
        repo_root=repo_root,
        check_persisted=True,
    )
    detail = bool(getattr(args, "detail", False))
    report = build_report(status, layout, detail=detail)
    if getattr(args, "write", False):
        root = layout.root
        json_path = root / "workflow-report.json"
        md_path = root / "workflow-report.md"
        from ...utils.files import atomic_write_json, atomic_write_text

        atomic_write_json(json_path, report)
        atomic_write_text(md_path, render_report_markdown(report, detail=detail))
        report["written"] = {"json": str(json_path), "markdown": str(md_path)}
    report["read_only"] = not bool(getattr(args, "write", False))
    report["executed"] = False
    report["expensive_operations_skipped"] = True
    return report


# ---------------------------------------------------------------- stage adapters


def execute_stills(
    config: Any,
    request: Any,
    *,
    repo_root: Path,
) -> dict[str, Any]:
    from ..stills.supervisor import StillsSupervisor

    try:
        report = StillsSupervisor(config, request, project_root=repo_root).run()
    except Exception as exc:  # noqa: BLE001 - convert stage errors to workflow error
        raise WorkflowError(
            str(exc),
            code=str(getattr(exc, "code", type(exc).__name__)),
        ) from exc
    return {
        "ok": report.status == "completed",
        "status": report.status,
        "run_id": report.run_id,
        "invocation_id": report.invocation_id,
        "run_dir": report.run_dir,
        "counts": report.counts,
        "cache_hits": report.cache_hits,
        "manifest_path": report.manifest_path,
        "report_json_path": report.report_json_path,
        "report_markdown_path": report.report_markdown_path,
    }


def execute_review_sheet(request: Any) -> dict[str, Any]:
    from ..review.errors import ReviewError
    from ..review.sheets import build_contact_sheets

    try:
        report = build_contact_sheets(request)
    except (ReviewError, OSError, ValueError) as exc:
        raise WorkflowError(
            str(exc),
            code=str(getattr(exc, "code", type(exc).__name__)),
        ) from exc
    return {
        "ok": report.status == "completed",
        "status": report.status,
        "run_id": report.run_id,
        "invocation_id": report.invocation_id,
        "reused": report.reused,
        "sheet_digest": report.sheet_digest,
        "pages": [page.to_dict() for page in report.pages],
        "counts": report.counts,
        "review_root": report.review_root,
        "report_json_path": report.report_json_path,
        "report_markdown_path": report.report_markdown_path,
    }


def execute_review_decision(
    run_dir: Path,
    job_ids: list[str],
    action: str,
    *,
    review_root: Path | None,
    note: str | None,
    reviewer: str | None,
    human_review_seconds: float | None,
    repo_root: Path,
) -> dict[str, Any]:
    from ..review.errors import ReviewError
    from ..review.sheets import apply_review_decision

    try:
        report = apply_review_decision(
            run_dir,
            job_ids,
            action,
            note=note,
            reviewer=reviewer,
            review_root=review_root,
            project_root=repo_root,
            human_review_seconds=human_review_seconds,
        )
    except (ReviewError, OSError, ValueError) as exc:
        raise WorkflowError(
            str(exc),
            code=str(getattr(exc, "code", type(exc).__name__)),
        ) from exc
    return {
        "ok": True,
        "action": report.action,
        "run_id": report.run_id,
        "review_root": report.review_root,
        "counts": report.counts,
        "timing_event": (
            report.timing_event.to_dict() if report.timing_event is not None else None
        ),
    }


def execute_audio(request: Any, action: str) -> dict[str, Any]:
    from ..audio.errors import AudioError
    from ..audio.service import (
        build_validated_master,
        remux_validated_audio,
        validate_audio,
    )

    try:
        if action == "validate":
            report: Any = validate_audio(request)
        elif action == "master":
            report = build_validated_master(request)
        elif action == "remux":
            report = remux_validated_audio(request)
        else:
            raise WorkflowError(f"unsupported audio action: {action}", code="invalid_action")
    except AudioError as exc:
        raise WorkflowError(
            str(exc),
            code=str(getattr(exc, "code", type(exc).__name__)),
        ) from exc
    if isinstance(report, dict):
        return {
            "ok": report.get("status") == "passed",
            "status": report.get("status"),
            "operation": report.get("operation"),
            "report_json_path": report.get("report_json_path"),
            "report_markdown_path": report.get("report_markdown_path"),
            "handoff_path": report.get("handoff_path"),
            "cache_hit": report.get("cache_hit"),
            "output_path": report.get("output_path"),
        }
    payload = report.to_dict()
    summary = {
        "ok": bool(getattr(report, "ok", False)),
        "status": getattr(report, "status", None),
        "operation": payload.get("operation"),
        "report_json_path": payload.get("report_json_path"),
        "report_markdown_path": payload.get("report_markdown_path"),
        "handoff_path": payload.get("handoff_path"),
        "cache_hit": payload.get("cache_hit"),
        "output_path": payload.get("output_path"),
    }
    return summary


def execute_production(request: Any, *, resume: bool) -> dict[str, Any]:
    from ..production import service as production_service

    try:
        if resume:
            report = production_service.resume_production(request)
        else:
            report = production_service.run_production(request)
    except Exception as exc:  # noqa: BLE001 - preserve existing error codes
        raise WorkflowError(
            str(exc),
            code=str(getattr(exc, "code", type(exc).__name__)),
        ) from exc
    if isinstance(report, dict):
        return _summarize_production_report_dict(report)
    return {
        "ok": report.status == "completed",
        "status": report.status,
        "run_id": report.run_id,
        "invocation_id": report.invocation_id,
        "project_id": report.project_id,
        "output_path": report.output_path,
        "output_sha256": report.output_sha256,
        "output_size_bytes": report.output_size_bytes,
        "report_json_path": report.report_json_path,
        "report_markdown_path": report.report_markdown_path,
        "manifest_path": report.manifest_path,
        "video_reused": report.video_reused,
        "gate_ok": report.gate_ok,
        "thermal": report.thermal.get("status") if isinstance(report.thermal, dict) else None,
        "issues": [issue.to_dict() for issue in report.issues],
    }


def _summarize_production_report_dict(report: dict[str, Any]) -> dict[str, Any]:
    thermal = report.get("thermal")
    return {
        "ok": report.get("status") == "completed",
        "status": report.get("status"),
        "run_id": report.get("run_id"),
        "invocation_id": report.get("invocation_id"),
        "project_id": report.get("project_id"),
        "output_path": report.get("output_path"),
        "output_sha256": report.get("output_sha256"),
        "output_size_bytes": report.get("output_size_bytes"),
        "report_json_path": report.get("report_json_path"),
        "report_markdown_path": report.get("report_markdown_path"),
        "manifest_path": report.get("manifest_path"),
        "video_reused": report.get("video_reused"),
        "gate_ok": report.get("gate_ok"),
        "thermal": thermal.get("status") if isinstance(thermal, dict) else None,
        "issues": report.get("issues") or [],
    }


# ------------------------------------------------------------------ stills plan


def _selection_from_args(args: Any, status: dict[str, Any]) -> dict[str, Any]:
    frames = getattr(args, "frames", None)
    shot_ids = getattr(args, "shot_ids", None)
    positions = getattr(args, "positions", None)
    if frames is not None or shot_ids is not None or positions is not None:
        return {
            "shot_ids": list(shot_ids) if shot_ids is not None else None,
            "positions": list(positions) if positions is not None else None,
            "frames": list(frames) if frames is not None else None,
        }
    selection = status.get("stages", {}).get("stills", {}).get("selection")
    if isinstance(selection, dict):
        return {
            "shot_ids": selection.get("shot_ids"),
            "positions": selection.get("positions"),
            "frames": selection.get("frames"),
        }
    return {"shot_ids": None, "positions": None, "frames": None}


def _build_stills_request_and_config(
    args: Any,
    layout: ProductionLayout,
    run_dir: Path,
    selection: dict[str, Any],
    *,
    batch_decision: dict[str, Any] | None = None,
) -> tuple[Any, Any]:
    from ..stills.models import (
        BatchStillsRequest,
        StillsConfig,
        StillSelection,
    )

    studio_path = layout.identity.studio_path
    if studio_path is None:
        raise WorkflowError(
            "studio_production.json is required for Stage 3 stills",
            code="studio_production_missing",
        )
    entry_root = (
        Path(getattr(args, "remotion_entry_root", None) or (layout.repo_root / "remotion-entry"))
        .expanduser()
        .resolve()
    )
    remotion_entry = (
        Path(getattr(args, "remotion_entry", None) or (entry_root / "src" / "index.ts"))
        .expanduser()
        .resolve()
    )
    remotion_cli = (
        Path(
            getattr(args, "remotion_cli", None)
            or (entry_root / "node_modules" / "@remotion" / "cli" / "remotion-cli.js")
        )
        .expanduser()
        .resolve()
    )
    renderer_selection = _resolve_production_renderer(layout)
    graphics_profile, graphics_output_policy, monitor_gpu, gpu_stop_c = (
        _effective_graphics_and_thermal(args, renderer_selection)
    )
    thermal: ThermalSettings | None = None
    if getattr(args, "thermal_protection", False):
        thermal_kwargs: dict[str, Any] = {
            "enabled": True,
            "monitor_gpu": monitor_gpu,
        }
        if gpu_stop_c is not None:
            thermal_kwargs["gpu_stop_c"] = gpu_stop_c
        thermal = ThermalSettings(**thermal_kwargs)
    max_workers = getattr(args, "max_workers", None)
    if batch_decision is None:
        batch_decision = {
            "enabled": bool(getattr(args, "batch_stills", False)),
            "mode": "explicit" if getattr(args, "batch_stills", False) else "default",
            "reason": "explicit_batch_stills_flag"
            if getattr(args, "batch_stills", False)
            else "default",
        }
    config = StillsConfig(
        remotion_cli=remotion_cli,
        remotion_entry=remotion_entry,
        remotion_entry_root=entry_root,
        node_binary=str(getattr(args, "node_binary", "node") or "node"),
        max_workers=int(max_workers) if max_workers is not None else 1,
        max_workers_explicit=max_workers is not None,
        concurrency_profile=str(getattr(args, "concurrency_profile", "manual") or "manual"),
        concurrency_history_path=getattr(args, "concurrency_history", None),
        thermal=thermal,
        timeout_seconds=float(getattr(args, "timeout_seconds", 120.0) or 120.0),
        max_retries=int(getattr(args, "max_retries", 0) or 0),
        retry_backoff_seconds=float(getattr(args, "retry_backoff_seconds", 0.25) or 0.25),
        termination_grace_seconds=float(getattr(args, "termination_grace_seconds", 1.0) or 1.0),
        cache_dir=getattr(args, "cache_dir", None),
        runs_root=getattr(args, "runs_root", None),
        browser_executable=getattr(args, "browser_executable", None),
        protected_roots=tuple(
            Path(item).expanduser().resolve()
            for item in (getattr(args, "protected_roots", None) or [])
        ),
        external_composition_sources=tuple(
            Path(item).expanduser().resolve()
            for item in (getattr(args, "external_composition_sources", None) or [])
        ),
        public_dirs=tuple(
            Path(item).expanduser().resolve() for item in (getattr(args, "public_dirs", None) or [])
        ),
        font_paths=tuple(
            Path(item).expanduser().resolve() for item in (getattr(args, "font_paths", None) or [])
        ),
        system_font_dirs=(
            tuple(
                Path(item).expanduser().resolve()
                for item in (getattr(args, "system_font_dirs", None) or [])
            )
            if getattr(args, "system_font_dirs", None) is not None
            else None
        ),
        graphics_profile=graphics_profile,
        graphics_output_policy=graphics_output_policy,
        renderer_mode=renderer_selection.mode,
        batch_stills=bool(batch_decision.get("enabled", False)),
        batch_helper_script=getattr(args, "batch_helper_script", None),
        bundle_cache_dir=getattr(args, "bundle_cache_dir", None),
        disable_bundle_cache=bool(getattr(args, "disable_bundle_cache", False)),
        capability_cache_dir=getattr(args, "capability_cache_dir", None),
        use_capability_cache=not bool(getattr(args, "no_capability_cache", False)),
    )
    request = BatchStillsRequest(
        production_path=studio_path,
        selection=StillSelection(
            shot_ids=tuple(selection["shot_ids"]) if selection.get("shot_ids") else None,
            positions=tuple(selection["positions"]) if selection.get("positions") else None,
            frames=tuple(selection["frames"]) if selection.get("frames") else None,
        ),
        composition=str(getattr(args, "composition", "StudioPreview") or "StudioPreview"),
        image_format=str(getattr(args, "image_format", "png") or "png"),  # type: ignore[arg-type]
        run_dir=run_dir,
    )
    return request, config


def command_stills(
    production_path: Path,
    args: Any,
    *,
    repo_root: Path | None = None,
) -> dict[str, Any]:
    status, layout = derive_workflow_status(
        production_path,
        overrides=_overrides_from_args(args),
        repo_root=repo_root,
        check_persisted=True,
    )
    execute = bool(getattr(args, "execute", False))
    dry_run = not execute
    stills = status["stages"]["stills"]
    if getattr(args, "dry_run", False) and execute:
        raise WorkflowError("--execute and --dry-run are mutually exclusive", code="cli_conflict")
    if status["stages"]["spec"]["status"] != "completed":
        return _error_result(
            command="stills",
            code="production_not_ready",
            message="production_spec.json/studio_production.json are missing or invalid",
            details={"blockers": status.get("blockers", [])},
        )
    stills_renderer = _resolve_production_renderer(layout)
    if not stills_renderer.supported:
        return _error_result(
            command="stills",
            code="renderer_unsupported",
            message="production renderer selection is unsupported or conflicts; "
            "no silent software/SVG fallback is allowed",
            details={"renderer": stills_renderer.to_dict()},
        )
    if stills.get("thermal_aborted"):
        explicit_run = getattr(args, "run_dir", None)
        if (
            explicit_run is not None
            and stills.get("run_dir") is not None
            and Path(explicit_run).expanduser().resolve() == Path(stills["run_dir"]).resolve()
        ):
            return _error_result(
                command="stills",
                code="thermal_aborted",
                message="refusing to resume a thermal-aborted stills run; use a new run directory",
            )
        if not _thermal_retry_authorized(args):
            return _error_result(
                command="stills",
                code="thermal_retry_not_authorized",
                message="previous Stage 3 run thermally aborted; wait for cooldown and pass "
                "--authorize-thermal-retry with a new run to render again",
                details={"thermal_aborted_run_dir": stills.get("run_dir")},
            )
    collision_issues = _module_collision_issues(layout, args)
    if collision_issues:
        return _error_result(
            command="stills",
            code="module_filename_collision",
            message="TypeScript/JavaScript module filenames collide case-insensitively; "
            "rename one file before rendering",
            details={"collisions": collision_issues},
        )
    if stills.get("status") == "invalid" and getattr(args, "run_dir", None) is not None:
        return _error_result(
            command="stills",
            code="stage3_evidence_invalid",
            message="existing Stage 3 run evidence is invalid; preserve it and use a new run",
            details={"issues": stills.get("issues", [])},
        )
    selection = _selection_from_args(args, status)
    new_run = bool(getattr(args, "new_run", False))
    silent_repeat = False
    explicit_run_dir = getattr(args, "run_dir", None)
    if explicit_run_dir is not None:
        target_run_dir = Path(explicit_run_dir).expanduser().resolve()
    elif new_run:
        target_run_dir = _next_directory(layout.default_stage3_run_dir)
    elif stills.get("status") == "partial" and stills.get("run_dir"):
        target_run_dir = Path(str(stills["run_dir"])).resolve()
    elif stills.get("status") == "completed" and not (
        selection.get("frames") or selection.get("shot_ids") or selection.get("positions")
    ):
        silent_repeat = True
        target_run_dir = Path(str(stills["run_dir"])).resolve()
    else:
        default = layout.default_stage3_run_dir
        target_run_dir = _next_directory(default)

    batch_decision = resolve_batch_stills_decision(
        args=args, layout=layout, selection=selection
    )
    request, config = _build_stills_request_and_config(
        args,
        layout,
        target_run_dir,
        selection,
        batch_decision=batch_decision,
    )
    command_preview = _cmd(
        "python",
        "-m",
        "stickman_studio.pipeline.stills",
        layout.identity.studio_path,
        "--run-dir",
        target_run_dir,
        *("--batch-stills",) if config.batch_stills else (),
        "--json",
    )
    result: dict[str, Any] = {
        "schema_version": WORKFLOW_STATUS_SCHEMA_VERSION,
        "generated_at": utc_now_iso(),
        "ok": True,
        "command": "stills",
        "status": "dry_run" if dry_run else "pending",
        "dry_run": dry_run,
        "requires_execution": True,
        "executed": False,
        "would_execute": not dry_run and not silent_repeat,
        "resume_mode": (
            "continue_existing_run"
            if stills.get("status") == "partial" and not new_run
            else ("new_run" if not silent_repeat else "no_action_needed")
        ),
        "run_dir": str(target_run_dir),
        "selection": selection,
        "production_path": str(layout.identity.studio_path),
        "stage_cli_preview": command_preview,
        "cache_policy": {
            "incremental_stills_cache": "preserved_default",
            "batch_stills": bool(config.batch_stills),
        },
        "batch_stills_decision": batch_decision,
        "renderer": stills_renderer.to_dict(),
    }
    if silent_repeat:
        result.update(
            {
                "ok": True,
                "status": "already_completed",
                "no_op": True,
                "would_execute": False,
                "reason": "verified Stage 3 stills already exist; use --new-run or a "
                "selection to start incremental work",
                "next_valid_command": status.get("next_valid_command"),
            }
        )
        return result
    if dry_run:
        result["next_valid_command"] = _cmd(
            "python",
            "-m",
            "stickman_studio.pipeline.workflow",
            "stills",
            production_path,
            "--run-dir",
            target_run_dir,
            "--execute",
            "--json",
        )
        return result
    executed = execute_stills(config, request, repo_root=layout.repo_root)
    result.update(
        {
            "ok": bool(executed.get("ok", False)),
            "status": executed.get("status", "completed"),
            "executed": True,
            "would_execute": False,
            "result": executed,
        }
    )
    return result


# ------------------------------------------------------------------ review plan


def _review_run_dir(status: dict[str, Any], layout: ProductionLayout) -> Path | None:
    run_dir = status["stages"]["stills"].get("run_dir")
    if isinstance(run_dir, str) and Path(run_dir).is_dir():
        return Path(run_dir).resolve()
    if layout.overrides.stage3_run is not None:
        return layout.overrides.stage3_run.expanduser().resolve()
    return None


def command_review(
    production_path: Path,
    args: Any,
    *,
    repo_root: Path | None = None,
) -> dict[str, Any]:
    status, layout = derive_workflow_status(
        production_path,
        overrides=_overrides_from_args(args),
        repo_root=repo_root,
        check_persisted=True,
    )
    action = str(getattr(args, "action", "status") or "status")
    if action not in {"sheet", "approve", "reject", "clear", "status", "plan"}:
        raise WorkflowError(f"unsupported review action: {action}", code="invalid_action")
    if action == "plan":
        explicit_frames = [
            int(frame)
            for frame in (getattr(args, "frames", None) or [])
            if isinstance(frame, int) and not isinstance(frame, bool)
        ]
        planning = build_review_planning(
            status,
            layout,
            extra_explicit_frames=explicit_frames,
        )
        if not planning.get("available"):
            return _error_result(
                command="review",
                code="review_planning_unavailable",
                message="visual review planning requires readable studio_production.json",
                details={"error": planning.get("error"), "review_status": status["review_status"]},
            )
        workflow_plan = planning.get("contact_sheet_workflow", {})
        visual_plan = (
            workflow_plan.get("visual_plan", {}) if isinstance(workflow_plan, dict) else {}
        )
        motion_plan = planning.get("motion_review", {})
        root = layout.root
        selected_frames = [
            int(frame)
            for frame in (visual_plan.get("selected_frames") or [])
            if isinstance(frame, int)
        ]
        stills_command = None
        if selected_frames:
            frame_parts: list[object] = []
            for frame in selected_frames:
                frame_parts.extend(["--frame", frame])
            stills_command = _cmd(
                "python",
                "-m",
                "stickman_studio.pipeline.workflow",
                "stills",
                root,
                "--new-run",
                *frame_parts,
                "--execute",
                "--json",
            )
        sheet_command = _cmd(
            "python",
            "-m",
            "stickman_studio.pipeline.workflow",
            "review",
            root,
            "--action",
            "sheet",
            "--execute",
            "--json",
        )
        status_command = _cmd(
            "python",
            "-m",
            "stickman_studio.pipeline.workflow",
            "review",
            root,
            "--action",
            "status",
            "--json",
        )
        static_frames = [
            int(frame)
            for frame in (motion_plan.get("suggested_static_check_frames") or [])
            if isinstance(frame, int)
        ]
        static_stills_command = None
        if static_frames:
            static_parts: list[object] = []
            for frame in static_frames:
                static_parts.extend(["--frame", frame])
            static_stills_command = _cmd(
                "python",
                "-m",
                "stickman_studio.pipeline.workflow",
                "stills",
                root,
                "--new-run",
                *static_parts,
                "--execute",
                "--json",
            )
        return {
            "schema_version": WORKFLOW_STATUS_SCHEMA_VERSION,
            "generated_at": utc_now_iso(),
            "ok": True,
            "command": "review",
            "action": "plan",
            "status": "planned",
            "production_id": status.get("production", {}).get("id"),
            "read_only": True,
            "dry_run": True,
            "executed": False,
            "requires_execution": False,
            "expensive_operations_skipped": True,
            "automatic_approval": False,
            "requires_human_decision": True,
            "review_status": status["review_status"],
            "visual_plan": visual_plan,
            "motion_review": motion_plan,
            "contact_sheet_workflow": workflow_plan,
            "review_planning": planning,
            "commands": {
                "plan_stills_command": stills_command,
                "contact_sheet_command": sheet_command,
                "review_status_command": status_command,
                "motion_boundary_stills_command": static_stills_command,
                "motion_boundary_stills_note": (
                    "Executable Stage 3 stills command only; stills do not verify motion. "
                    "No partial-range or separate full preview command is wired in the "
                    "existing renderer."
                ),
                "human_approval_command_requires_explicit_job_ids": True,
            },
        }
    if action == "status":
        return {
            "schema_version": WORKFLOW_STATUS_SCHEMA_VERSION,
            "generated_at": utc_now_iso(),
            "ok": True,
            "command": "review",
            "action": "status",
            "status": status["review_status"].get("status"),
            "review_status": status["review_status"],
            "read_only": True,
            "dry_run": True,
            "executed": False,
            "requires_execution": False,
            "expensive_operations_skipped": True,
            "next_valid_command": status.get("next_valid_command"),
        }
    execute = bool(getattr(args, "execute", False))
    dry_run = not execute
    if getattr(args, "dry_run", False) and execute:
        raise WorkflowError("--execute and --dry-run are mutually exclusive", code="cli_conflict")
    run_dir = _review_run_dir(status, layout)
    if run_dir is None:
        return _error_result(
            command="review",
            code="stage3_not_ready",
            message="visual review requires a completed Stage 3 run",
            details={"blockers": status.get("blockers", [])},
        )
    stills_status = status["stages"]["stills"].get("status")
    if action != "status" and stills_status != "completed":
        return _error_result(
            command="review",
            code="stage3_not_ready" if stills_status != "stale" else "production_input_changed",
            message="Stage 3 run is not complete/current for visual review",
            details={"stills_status": stills_status},
        )
    review_root_value = getattr(args, "review_root", None)
    review_root = (
        Path(review_root_value).expanduser().resolve()
        if review_root_value is not None
        else (
            Path(str(status["review_status"]["review_root"])).resolve()
            if status["review_status"].get("review_root")
            else layout.default_review_root
        )
    )
    job_ids = list(getattr(args, "job_ids", None) or [])
    command_preview = _cmd(
        "python",
        "-m",
        "stickman_studio.pipeline.review",
        action if action != "sheet" else "sheet",
        run_dir,
        "--review-root",
        review_root,
        "--json",
    )
    result: dict[str, Any] = {
        "schema_version": WORKFLOW_STATUS_SCHEMA_VERSION,
        "generated_at": utc_now_iso(),
        "ok": True,
        "command": "review",
        "action": action,
        "run_dir": str(run_dir),
        "review_root": str(review_root),
        "job_ids": job_ids,
        "dry_run": dry_run,
        "requires_execution": True,
        "executed": False,
        "would_execute": not dry_run,
        "stage_cli_preview": command_preview,
        "human_approval_action": action in {"approve", "reject", "clear"},
        "automatic_approval": False,
    }
    if action in {"approve", "reject", "clear"} and not job_ids:
        return _error_result(
            command="review",
            code="job_ids_required",
            message=f"review action {action!r} requires at least one --job-id",
            details={"run_dir": str(run_dir)},
        )
    if dry_run:
        result["status"] = "dry_run"
        result["next_valid_command"] = _cmd(
            "python",
            "-m",
            "stickman_studio.pipeline.workflow",
            "review",
            production_path,
            "--action",
            action,
            "--execute",
            "--json",
        )
        if job_ids:
            job_parts: list[object] = []
            for job_id in job_ids:
                job_parts.extend(["--job-id", job_id])
            result["next_valid_command"] = _cmd(
                "python",
                "-m",
                "stickman_studio.pipeline.workflow",
                "review",
                production_path,
                "--action",
                action,
                *job_parts,
                "--execute",
                "--json",
            )
        return result
    if action == "sheet":
        from ..review.models import ContactSheetRequest

        request = ContactSheetRequest(
            run_dir=run_dir,
            review_root=review_root,
            project_root=layout.repo_root,
            protected_roots=tuple(
                Path(item).expanduser().resolve()
                for item in (getattr(args, "protected_roots", None) or [])
            ),
        )
        executed = execute_review_sheet(request)
    else:
        executed = execute_review_decision(
            run_dir,
            job_ids,
            action,
            review_root=review_root,
            note=getattr(args, "note", None),
            reviewer=getattr(args, "reviewer", None),
            human_review_seconds=getattr(args, "human_review_seconds", None),
            repo_root=layout.repo_root,
        )
    result.update(
        {
            "ok": bool(executed.get("ok", False)),
            "status": executed.get(
                "status", "completed" if action in {"approve", "reject", "clear"} else "failed"
            ),
            "executed": True,
            "would_execute": False,
            "result": executed,
        }
    )
    return result


# ------------------------------------------------------------------- audio plan


def _audio_profile(value: str) -> AudioProfile:
    lowered = value.strip().lower()
    if lowered in {"streaming", ""}:
        return AudioProfile.streaming()
    if lowered == "broadcast":
        return AudioProfile.broadcast()
    path = Path(value).expanduser().resolve()
    payload, error = read_json_object(path)
    if payload is None:
        raise WorkflowError(
            f"unable to load audio profile {path}: {error}",
            code="audio_profile_invalid",
        )
    try:
        return AudioProfile.from_dict(payload)
    except (KeyError, TypeError, ValueError) as exc:
        raise WorkflowError(
            f"invalid audio profile {path}: {exc}",
            code="audio_profile_invalid",
        ) from exc


def command_audio(
    production_path: Path,
    args: Any,
    *,
    repo_root: Path | None = None,
) -> dict[str, Any]:
    status, layout = derive_workflow_status(
        production_path,
        overrides=_overrides_from_args(args),
        repo_root=repo_root,
        check_persisted=True,
    )
    audio_status = status["audio_status"]
    action = str(getattr(args, "action", "auto") or "auto")
    if action == "status":
        return {
            "schema_version": WORKFLOW_STATUS_SCHEMA_VERSION,
            "generated_at": utc_now_iso(),
            "ok": True,
            "command": "audio",
            "action": "status",
            "audio_status": audio_status,
            "read_only": True,
            "dry_run": True,
            "executed": False,
            "requires_execution": False,
            "expensive_operations_skipped": True,
        }
    if action == "auto":
        if audio_status.get("status") == "completed":
            action = "status"
            return {
                "schema_version": WORKFLOW_STATUS_SCHEMA_VERSION,
                "generated_at": utc_now_iso(),
                "ok": True,
                "command": "audio",
                "action": "status",
                "status": "already_completed",
                "no_op": True,
                "audio_status": audio_status,
                "read_only": True,
                "dry_run": True,
                "executed": False,
                "requires_execution": False,
                "reason": "verified AAC audio handoff already exists; no action needed",
            }
        if getattr(args, "input", None) is not None or layout.audio_plan_path is not None:
            action = "master"
        elif getattr(args, "audio_file", None) is not None:
            action = "validate"
        elif getattr(args, "video", None) is not None:
            action = "remux"
        else:
            action = "master"
    if action not in {"validate", "master", "remux"}:
        raise WorkflowError(f"unsupported audio action: {action}", code="invalid_action")
    execute = bool(getattr(args, "execute", False))
    dry_run = not execute
    if getattr(args, "dry_run", False) and execute:
        raise WorkflowError("--execute and --dry-run are mutually exclusive", code="cli_conflict")
    handoff_arg = _path_arg(args, "handoff")
    handoff_path = (
        handoff_arg
        if handoff_arg is not None
        else (
            Path(str(audio_status["handoff_path"])).resolve()
            if audio_status.get("handoff_path")
            else layout.default_audio_handoff_path
        )
    )
    plan_arg = _path_arg(args, "plan")
    plan_path = plan_arg if plan_arg is not None else layout.audio_plan_path
    profile = _audio_profile(str(getattr(args, "profile", "streaming") or "streaming"))
    tools = AudioToolConfig(
        ffmpeg_binary=str(getattr(args, "ffmpeg_binary", "ffmpeg") or "ffmpeg"),
        ffprobe_binary=str(getattr(args, "ffprobe_binary", "ffprobe") or "ffprobe"),
        timeout_seconds=float(getattr(args, "timeout_seconds", 180.0) or 180.0),
    )
    project_root = _path_arg(args, "project_root") or layout.repo_root
    protected = tuple(
        Path(item).expanduser().resolve() for item in (getattr(args, "protected_roots", None) or [])
    )
    cache_dir = _path_arg(args, "cache_dir") or (layout.root / "work" / "audio-cache")
    report_dir = _path_arg(args, "report_dir") or (layout.root / "work" / "stage5-report")
    request: Any
    if action == "validate":
        audio_file = getattr(args, "audio_file", None)
        if audio_file is None and audio_status.get("wav_path"):
            audio_file = audio_status["wav_path"]
        if audio_file is None:
            return _error_result(
                command="audio",
                code="audio_input_required",
                message="audio validate requires --audio PATH (or an existing handoff WAV)",
            )
        request = AudioValidationRequest(
            audio_path=Path(audio_file).expanduser().resolve(),
            plan_path=plan_path,
            video_path=(
                Path(args.video).expanduser().resolve()
                if getattr(args, "video", None) is not None
                else None
            ),
            profile=profile,
            tools=tools,
            cache_dir=cache_dir,
            report_dir=report_dir,
            protected_roots=protected,
            project_root=project_root,
            use_cache=not bool(getattr(args, "no_cache", False)),
        )
        command_preview = _cmd(
            "python",
            "-m",
            "stickman_studio.pipeline.audio",
            "validate",
            request.audio_path,
            "--profile",
            getattr(args, "profile", "streaming"),
            "--json",
        )
    elif action == "master":
        input_path = getattr(args, "input", None)
        if input_path is None and plan_path is None and layout.audio_plan_path is not None:
            plan_path = layout.audio_plan_path
        if input_path is None and plan_path is None:
            return _error_result(
                command="audio",
                code="audio_input_required",
                message="audio master requires --input WAV or --plan audio-plan.json",
            )
        request = AudioMasterRequest(
            profile=profile,
            plan_path=plan_path,
            input_path=(
                Path(input_path).expanduser().resolve() if input_path is not None else None
            ),
            tools=tools,
            cache_dir=cache_dir,
            report_dir=report_dir,
            handoff_path=handoff_path,
            protected_roots=protected,
            project_root=project_root,
            use_cache=not bool(getattr(args, "no_cache", False)),
        )
        command_preview = _cmd(
            "python",
            "-m",
            "stickman_studio.pipeline.audio",
            "master",
            *(("--input", request.input_path) if request.input_path else ()),
            *(("--plan", request.plan_path) if request.plan_path else ()),
            "--handoff",
            handoff_path,
            "--json",
        )
    else:
        if getattr(args, "video", None) is None or getattr(args, "output", None) is None:
            return _error_result(
                command="audio",
                code="audio_remux_inputs_required",
                message="audio remux requires --video PATH and --output PATH",
            )
        request = AudioRemuxRequest(
            video_path=Path(str(args.video)).expanduser().resolve(),
            handoff_path=handoff_path,
            output_path=Path(str(args.output)).expanduser().resolve(),
            tools=tools,
            report_dir=report_dir,
            protected_roots=protected,
            project_root=project_root,
        )
        command_preview = _cmd(
            "python",
            "-m",
            "stickman_studio.pipeline.audio",
            "remux",
            "--video",
            request.video_path,
            "--handoff",
            handoff_path,
            "--output",
            request.output_path,
            "--json",
        )
    result: dict[str, Any] = {
        "schema_version": WORKFLOW_STATUS_SCHEMA_VERSION,
        "generated_at": utc_now_iso(),
        "ok": True,
        "command": "audio",
        "action": action,
        "status": "dry_run" if dry_run else "pending",
        "dry_run": dry_run,
        "requires_execution": True,
        "executed": False,
        "would_execute": not dry_run,
        "handoff_path": str(handoff_path),
        "plan_path": str(plan_path) if plan_path is not None else None,
        "profile": profile.name,
        "stage_cli_preview": command_preview,
    }
    if dry_run:
        result["next_valid_command"] = _cmd(
            "python",
            "-m",
            "stickman_studio.pipeline.workflow",
            "audio",
            production_path,
            "--action",
            action,
            "--handoff",
            handoff_path,
            *(("--plan", plan_path) if plan_path is not None else ()),
            "--execute",
            "--json",
        )
        return result
    executed = execute_audio(request, action)
    result.update(
        {
            "ok": bool(executed.get("ok", False)),
            "status": executed.get("status", "failed"),
            "executed": True,
            "would_execute": False,
            "result": executed,
        }
    )
    return result


# ----------------------------------------------------------------- finalize plan


def _build_production_request(
    args: Any,
    layout: ProductionLayout,
    status: dict[str, Any],
    *,
    run_dir: Path,
    workspace_root: Path,
    review_policy: str,
) -> tuple[Any, dict[str, Any]]:
    from ..production.graphics import GraphicsSettings
    from ..production.models import ProductionRequest, RenderSettings
    from ..production.thermal import ThermalSettings

    selected_frames = list(getattr(args, "selected_frames", None) or [])
    if not selected_frames:
        review_frames = status.get("review_status", {}).get("approved_frames") or []
        if not review_frames:
            review_frames = status["stages"]["stills"].get("frames") or []
        selected_frames = [int(frame) for frame in review_frames]
    stage3_run = (
        Path(str(status["stages"]["stills"]["run_dir"]))
        if status["stages"]["stills"].get("run_dir")
        else None
    )
    review_root = (
        Path(str(status["review_status"]["review_root"]))
        if status["review_status"].get("review_root")
        else None
    )
    handoff = (
        Path(str(status["audio_status"]["handoff_path"]))
        if status["audio_status"].get("handoff_path")
        else layout.default_audio_handoff_path
    )
    output = _path_arg(args, "output") or layout.default_output_path
    project_root = _path_arg(args, "project_root") or layout.repo_root
    protected = tuple(
        Path(item).expanduser().resolve() for item in (getattr(args, "protected_roots", None) or [])
    )
    renderer_selection = _resolve_production_renderer(layout)
    graphics_profile, graphics_output_policy, monitor_gpu, gpu_stop_c = (
        _effective_graphics_and_thermal(args, renderer_selection)
    )
    graphic_settings = GraphicsSettings(
        profile=graphics_profile,
        output_policy=graphics_output_policy,
    )
    thermal_kwargs: dict[str, Any] = {
        "enabled": not bool(getattr(args, "thermal_disabled", False)),
        "monitor_gpu": monitor_gpu,
    }
    if gpu_stop_c is not None:
        thermal_kwargs["gpu_stop_c"] = gpu_stop_c
    thermal = ThermalSettings(**thermal_kwargs)
    explicit_concurrency = getattr(args, "concurrency", None)
    render = RenderSettings(
        node_binary=str(getattr(args, "node_binary", "node") or "node"),
        remotion_cli=getattr(args, "remotion_cli", None),
        remotion_entry=getattr(args, "remotion_entry", None),
        remotion_entry_root=getattr(args, "remotion_entry_root", None),
        crf=int(getattr(args, "crf", 20) if getattr(args, "crf", 20) is not None else 20),
        concurrency=int(explicit_concurrency) if explicit_concurrency is not None else 1,
        concurrency_profile=str(getattr(args, "concurrency_profile", "manual") or "manual"),
        concurrency_history_path=getattr(args, "concurrency_history", None),
        concurrency_explicit=explicit_concurrency is not None,
        timeout_seconds=float(getattr(args, "timeout_seconds", 900.0) or 900.0),
        graphics=graphic_settings,
        renderer_mode=renderer_selection.mode,
        thermal=thermal,
        bundle_cache_enabled=not bool(getattr(args, "no_bundle_cache", False)),
        bundle_cache_dir=getattr(args, "bundle_cache_dir", None),
        video_cache_enabled=not bool(getattr(args, "no_video_cache", False)),
        video_cache_dir=getattr(args, "video_cache_dir", None),
        final_mux_cache_enabled=not bool(getattr(args, "no_final_mux_cache", False)),
        final_mux_cache_dir=getattr(args, "final_mux_cache_dir", None),
        external_composition_sources=tuple(
            Path(item).expanduser().resolve()
            for item in (getattr(args, "external_composition_sources", None) or [])
        ),
        public_dirs=tuple(
            Path(item).expanduser().resolve() for item in (getattr(args, "public_dirs", None) or [])
        ),
        font_paths=tuple(
            Path(item).expanduser().resolve() for item in (getattr(args, "font_paths", None) or [])
        ),
        system_font_dirs=(
            tuple(
                Path(item).expanduser().resolve()
                for item in (getattr(args, "system_font_dirs", None) or [])
            )
            if getattr(args, "system_font_dirs", None) is not None
            else None
        ),
    )
    request = ProductionRequest(
        production_path=layout.identity.studio_path,
        spec_path=None,
        review_policy=review_policy,
        review_selected_frames=tuple(selected_frames),
        stage3_run_dir=stage3_run,
        review_root=review_root,
        audio_handoff_path=handoff,
        output_path=output,
        run_dir=run_dir,
        workspace_root=workspace_root,
        project_root=project_root,
        protected_roots=protected,
        render=render,
        reuse_video_path=(
            Path(args.reuse_video).expanduser().resolve()
            if getattr(args, "reuse_video", None) is not None
            else None
        ),
        reuse_video_identity_path=(
            Path(args.reuse_video_identity).expanduser().resolve()
            if getattr(args, "reuse_video_identity", None) is not None
            else None
        ),
        authoring_seconds=getattr(args, "authoring_seconds", None),
        review_seconds=getattr(args, "review_seconds", None),
        workflow_total_seconds=getattr(args, "workflow_total_seconds", None),
        capability_cache_enabled=not bool(getattr(args, "no_capability_cache", False)),
        capability_cache_dir=getattr(args, "capability_cache_dir", None),
    )
    summary = {
        "production_path": str(request.production_path),
        "review_policy": review_policy,
        "review_selected_frames": selected_frames,
        "stage3_run_dir": str(stage3_run) if stage3_run else None,
        "review_root": str(review_root) if review_root else None,
        "audio_handoff_path": str(handoff),
        "output_path": str(output),
        "run_dir": str(run_dir),
        "workspace_root": str(workspace_root),
        "renderer": renderer_selection.to_dict(),
        "renderer_mode": render.renderer_mode,
        "graphics_profile": render.graphics.profile,
        "graphics_output_policy": render.graphics.output_policy,
        "thermal_enabled": render.thermal.enabled,
        "video_cache_enabled": render.video_cache_enabled,
        "final_mux_cache_enabled": render.final_mux_cache_enabled,
        "bundle_cache_enabled": render.bundle_cache_enabled,
    }
    return request, summary


def command_finalize(
    production_path: Path,
    args: Any,
    *,
    repo_root: Path | None = None,
) -> dict[str, Any]:
    status, layout = derive_workflow_status(
        production_path,
        overrides=_overrides_from_args(args),
        repo_root=repo_root,
        check_persisted=True,
    )
    execute = bool(getattr(args, "execute", False))
    dry_run = not execute
    if getattr(args, "dry_run", False) and execute:
        raise WorkflowError("--execute and --dry-run are mutually exclusive", code="cli_conflict")
    review_policy = str(
        getattr(args, "review_policy", "required_for_selected") or "required_for_selected"
    )
    if review_policy not in {"required_for_selected", "not_required"}:
        raise WorkflowError(
            f"unsupported review_policy: {review_policy}", code="invalid_review_policy"
        )
    spec_status = status["stages"]["spec"]["status"]
    if spec_status != "completed":
        return _error_result(
            command="finalize",
            code="production_not_ready",
            message="production_spec.json/studio_production.json are missing or invalid",
            details={"blockers": status.get("blockers", [])},
        )
    finalize_renderer = _resolve_production_renderer(layout)
    if not finalize_renderer.supported:
        return _error_result(
            command="finalize",
            code="renderer_unsupported",
            message="production renderer selection is unsupported or conflicts; "
            "no silent software/SVG fallback is allowed",
            details={"renderer": finalize_renderer.to_dict()},
        )
    stills_status = status["stages"]["stills"]
    if stills_status.get("thermal_aborted") and not _thermal_retry_authorized(args):
        return _error_result(
            command="finalize",
            code="thermal_retry_not_authorized",
            message="previous Stage 3 run thermally aborted; wait for cooldown and pass "
            "--authorize-thermal-retry with a new run to render again",
            details={"thermal_aborted_run_dir": stills_status.get("run_dir")},
        )
    if review_policy == "required_for_selected":
        if stills_status["status"] != "completed" or stills_status.get("stale"):
            return _error_result(
                command="finalize",
                code="stage3_not_ready",
                message="required review policy needs a completed, current Stage 3 run",
                details={"stills": status["stages"]["stills"]},
            )
        if status["stages"]["review"]["status"] != "completed":
            return _error_result(
                command="finalize",
                code="review_not_approved",
                message="required review policy needs all selected frames approved; "
                "approval is never automatic",
                details={"review_status": status["review_status"]},
            )
    if status["audio_status"]["status"] != "completed":
        return _error_result(
            command="finalize",
            code="audio_handoff_invalid"
            if status["audio_status"]["status"] in {"invalid", "blocked"}
            else "audio_handoff_missing",
            message="final production requires a validated AAC audio handoff",
            details={"audio_status": status["audio_status"]},
        )
    output_candidate = _path_arg(args, "output") or layout.default_output_path
    output_issues = validate_output_path(output_candidate)
    if output_issues:
        return _error_result(
            command="finalize",
            code="output_path_invalid",
            message="final output path is not usable for publishing; fix the path or create "
            "the missing parent directory before finalize",
            details={"output_path": str(output_candidate), "issues": output_issues},
        )
    collision_issues = _module_collision_issues(layout, args)
    if collision_issues:
        return _error_result(
            command="finalize",
            code="module_filename_collision",
            message="TypeScript/JavaScript module filenames collide case-insensitively; "
            "rename one file before rendering",
            details={"collisions": collision_issues},
        )
    production_status = status["stages"]["production"]
    if production_status.get("thermal_aborted"):
        explicit_run = getattr(args, "run_dir", None)
        if (
            explicit_run is not None
            and production_status.get("run_dir")
            and Path(explicit_run).expanduser().resolve()
            == Path(str(production_status["run_dir"])).resolve()
        ):
            return _error_result(
                command="finalize",
                code="thermal_aborted",
                message="refusing to retry a thermal-aborted production run; "
                "wait for cooldown and use a new run directory",
            )
        if not _thermal_retry_authorized(args):
            return _error_result(
                command="finalize",
                code="thermal_retry_not_authorized",
                message="previous Stage 6 run thermally aborted; wait for cooldown and pass "
                "--authorize-thermal-retry with a new run to render again",
                details={"thermal_aborted_run_dir": production_status.get("run_dir")},
            )
    new_run = bool(getattr(args, "new_run", False))
    explicit_run = getattr(args, "run_dir", None)
    workspace_root = _path_arg(args, "workspace_root") or (layout.root / "work")
    no_op = False
    resume_existing = False
    if explicit_run is not None:
        run_dir = Path(explicit_run).expanduser().resolve()
        existing_run_here = (
            production_status.get("run_dir") is not None
            and Path(str(production_status["run_dir"])).resolve() == run_dir
        )
        if existing_run_here and production_status.get("stale"):
            return _error_result(
                command="finalize",
                code="production_input_changed",
                message="cannot reuse a stale production run; preserve it and use --new-run",
                details={"existing_run_dir": str(run_dir)},
            )
        if existing_run_here and production_status.get("status") == "completed":
            no_op = True
        elif existing_run_here and production_status.get("status") in {
            "partial",
            "failed",
            "cancelled",
            "thermal_aborted",
        }:
            if production_status.get("thermal_aborted"):
                return _error_result(
                    command="finalize",
                    code="thermal_aborted",
                    message="refusing to retry a thermal-aborted production run",
                )
            resume_existing = True
    elif new_run:
        workspace_root = _path_arg(args, "workspace_root") or (layout.root / "work")
        run_dir = _next_directory(layout.default_stage6_run_dir)
    elif (
        production_status.get("status") == "completed"
        and production_status.get("verified")
        and not production_status.get("stale")
    ):
        no_op = True
        run_dir = Path(str(production_status["run_dir"])).resolve()
    elif production_status.get("stale"):
        return _error_result(
            command="finalize",
            code="production_input_changed",
            message="production inputs changed; preserve the old run and start a new run "
            "with --new-run",
            details={"existing_run_dir": production_status.get("run_dir")},
        )
    elif production_status.get("status") in {
        "partial",
        "failed",
        "cancelled",
    } and production_status.get("run_dir"):
        run_dir = Path(str(production_status["run_dir"])).resolve()
        workspace_root = Path(
            str(production_status.get("workspace_root") or workspace_root)
        ).resolve()
        resume_existing = True
    else:
        run_dir = _next_directory(layout.default_stage6_run_dir)
    request, request_summary = _build_production_request(
        args,
        layout,
        status,
        run_dir=run_dir,
        workspace_root=workspace_root,
        review_policy=review_policy,
    )
    command_preview = _cmd(
        "python",
        "-m",
        "stickman_studio.pipeline.production",
        "resume" if resume_existing else "run",
        "--production",
        layout.identity.studio_path,
        "--review-policy",
        review_policy,
        "--output",
        request.output_path,
        "--run-dir",
        run_dir,
        "--json",
    )
    result: dict[str, Any] = {
        "schema_version": WORKFLOW_STATUS_SCHEMA_VERSION,
        "generated_at": utc_now_iso(),
        "ok": True,
        "command": "finalize",
        "status": "already_completed" if no_op else ("dry_run" if dry_run else "pending"),
        "dry_run": dry_run,
        "requires_execution": True,
        "executed": False,
        "would_execute": not dry_run and not no_op,
        "resume_mode": "no_action_needed"
        if no_op
        else (
            "continue_existing_run"
            if resume_existing
            else ("new_run" if new_run else "start_new_run")
        ),
        "resume_existing_run": resume_existing,
        "new_run": new_run and not resume_existing,
        "run_dir": str(run_dir),
        "output_path": str(request.output_path),
        "review_policy": review_policy,
        "renderer": finalize_renderer.to_dict(),
        "request": request_summary,
        "stage_cli_preview": command_preview,
        "thermal_protection": "enabled_fail_closed"
        if request.render.thermal.enabled
        else "disabled_explicit",
        "cache_policy": {
            "video_cache": "enabled" if request.render.video_cache_enabled else "disabled",
            "final_mux_cache": "enabled" if request.render.final_mux_cache_enabled else "disabled",
            "bundle_cache": "enabled" if request.render.bundle_cache_enabled else "disabled",
        },
    }
    if no_op:
        result.update(
            {
                "no_op": True,
                "reason": "verified production delivery already exists; use --new-run to "
                "create a new run after edits",
                "next_valid_command": status.get("next_valid_command"),
            }
        )
        return result
    if dry_run:
        result["next_valid_command"] = _cmd(
            "python",
            "-m",
            "stickman_studio.pipeline.workflow",
            "finalize",
            production_path,
            *(("--new-run",) if new_run else ()),
            "--output",
            request.output_path,
            "--execute",
            "--json",
        )
        return result
    executed = execute_production(request, resume=resume_existing)
    result.update(
        {
            "ok": bool(executed.get("ok", False)),
            "status": executed.get("status", "failed"),
            "executed": True,
            "would_execute": False,
            "result": executed,
        }
    )
    return result


# ----------------------------------------------------------------- resume flow


def _stale_present(status: dict[str, Any]) -> bool:
    return any(
        bool(status.get("stages", {}).get(name, {}).get("stale"))
        for name in ("stills", "review", "production", "delivery")
    )


def command_resume(
    production_path: Path,
    args: Any,
    *,
    repo_root: Path | None = None,
) -> dict[str, Any]:
    execute = bool(getattr(args, "execute", False))
    dry_run = not execute
    if getattr(args, "dry_run", False) and execute:
        raise WorkflowError("--execute and --dry-run are mutually exclusive", code="cli_conflict")
    overrides = _overrides_from_args(args)
    status, layout = derive_workflow_status(
        production_path,
        overrides=overrides,
        repo_root=repo_root,
        check_persisted=True,
    )
    persisted_state = status.get("persisted_status", {}).get("state")
    if persisted_state in {"tampered", "corrupt"}:
        return {
            **_error_result(
                command="resume",
                code="workflow_status_tampered"
                if persisted_state == "tampered"
                else "workflow_status_corrupt",
                message="persisted workflow-status.json failed integrity verification; "
                "regenerate it with workflow status --write before resuming",
                details={"persisted_status": status.get("persisted_status")},
            ),
            "resume_mode": "refused",
            "requires_execution": True,
        }
    stage3 = status["stages"]["stills"]
    review = status["stages"]["review"]
    production = status["stages"]["production"]
    delivery = status["stages"]["delivery"]
    new_run = bool(getattr(args, "new_run", False))

    def respond(
        *,
        ok: bool = True,
        phase: str,
        resume_mode: str,
        next_command: str | None,
        executed: bool = False,
        result: dict[str, Any] | None = None,
        code: str | None = None,
        message: str | None = None,
        needs_human_action: bool = False,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "schema_version": WORKFLOW_STATUS_SCHEMA_VERSION,
            "generated_at": utc_now_iso(),
            "ok": ok,
            "command": "resume",
            "phase": phase,
            "status": phase,
            "resume_mode": resume_mode,
            "dry_run": dry_run and not executed,
            "requires_execution": True,
            "executed": executed,
            "would_execute": (not dry_run) and not executed and code is None,
            "current_stage": status.get("current_stage"),
            "completed_stages": status.get("completed_stages", []),
            "pending_operations": status.get("pending_operations", []),
            "needs_human_action": needs_human_action,
            "next_valid_command": next_command,
            "production_id": status.get("production", {}).get("id"),
        }
        if code is not None:
            payload["code"] = code
        if message is not None:
            payload["message"] = message
        if result is not None:
            payload["result"] = result
        return payload

    if delivery.get("status") == "completed" and delivery.get("verified"):
        return respond(
            phase="completed",
            resume_mode="no_action_needed",
            next_command=status.get("next_valid_command"),
            message="verified delivery already exists; no work repeated",
        )
    critical = _critical_blocker_codes(status)
    thermal_aborted = bool(production.get("thermal_aborted")) or bool(stage3.get("thermal_aborted"))
    if thermal_aborted:
        return respond(
            ok=False,
            phase="blocked",
            resume_mode="refused",
            code="thermal_aborted",
            message="thermal-aborted render is never retried automatically; wait for "
            "cooldown, inspect the thermal report, and explicitly start a new run",
            next_command=status.get("next_valid_command"),
        )
    if critical:
        # Audio handoff missing/invalid is routed to the explicit audio command,
        # not silently bypassed.
        non_audio = [code for code in critical if not code.startswith("audio_handoff")]
        if non_audio:
            return respond(
                ok=False,
                phase="blocked",
                resume_mode="refused",
                code=non_audio[0],
                message="existing evidence failed validation; refusing to skip a failed "
                "or missing gate",
                next_command=status.get("next_valid_command"),
            )
        return respond(
            ok=False,
            phase="blocked",
            resume_mode="refused",
            code=critical[0],
            message="audio handoff is missing or invalid; prepare it explicitly with "
            "workflow audio before final production",
            next_command=status.get("next_valid_command"),
        )
    stale = _stale_present(status)
    if stale and not new_run:
        return respond(
            ok=False,
            phase="blocked",
            resume_mode="new_run_after_production_edits",
            code="production_input_changed",
            message="production inputs changed and existing evidence is stale; preserve "
            "the old run and continue with an explicit new run (--new-run) using "
            "incremental cache reuse",
            next_command=_cmd(
                "python",
                "-m",
                "stickman_studio.pipeline.workflow",
                "resume",
                layout.root,
                "--new-run",
                "--execute",
                "--json",
            ),
        )
    current_stage = status.get("current_stage")
    if current_stage == "review" or review.get("status") in {
        "needs_review",
        "stale_approvals",
        "rejected",
    }:
        response = respond(
            ok=True,
            phase="awaiting_review",
            resume_mode="continue_existing_run",
            needs_human_action=True,
            message="visual review is incomplete; approval is a human decision and is "
            "never performed automatically",
            next_command=status.get("next_valid_command"),
        )
        response["review_plan_command"] = _cmd(
            "python",
            "-m",
            "stickman_studio.pipeline.workflow",
            "review",
            layout.root,
            "--action",
            "plan",
            "--json",
        )
        return response
    if current_stage == "spec":
        return respond(
            ok=False,
            phase="blocked",
            resume_mode="new_production",
            code="production_not_ready",
            message="production specification is incomplete",
            next_command=status.get("next_valid_command"),
        )
    if current_stage == "stills":
        # Build a lightweight namespace for the stills command.
        effective = _stills_args_from_resume(args, status, new_run=new_run)
        if dry_run:
            plan = command_stills(production_path, effective, repo_root=repo_root)
            plan["command"] = "resume"
            plan["phase"] = "stills"
            plan["current_stage"] = status.get("current_stage")
            plan["completed_stages"] = status.get("completed_stages", [])
            plan["pending_operations"] = status.get("pending_operations", [])
            if new_run and _stale_present(status):
                plan["resume_mode"] = "new_run_after_production_edits"
            else:
                plan["resume_mode"] = plan.get("resume_mode", "continue_existing_run")
            if plan.get("ok") is not False and not plan.get("no_op"):
                plan["would_execute"] = True
            plan["next_valid_command"] = _cmd(
                "python",
                "-m",
                "stickman_studio.pipeline.workflow",
                "resume",
                layout.root,
                "--execute",
                "--json",
            )
            return plan
        result = command_stills(production_path, effective, repo_root=repo_root)
        if result.get("ok") and result.get("executed"):
            _persist_after_action(production_path, overrides, repo_root=repo_root)
        result["command"] = "resume"
        result["resume_mode"] = "continue_existing_run"
        result["executed"] = bool(result.get("executed"))
        return result
    if current_stage == "audio":
        effective = _audio_args_from_resume(args, status)
        if dry_run:
            plan = _plan_audio_from_status(production_path, effective, status, layout)
            plan["command"] = "resume"
            plan["phase"] = "audio"
            plan["resume_mode"] = "continue_existing_run"
            if plan.get("ok") is not False and not plan.get("no_op"):
                plan["would_execute"] = True
            plan["next_valid_command"] = _cmd(
                "python",
                "-m",
                "stickman_studio.pipeline.workflow",
                "resume",
                layout.root,
                "--execute",
                "--json",
            )
            return plan
        if effective is None:
            return respond(
                ok=False,
                phase="blocked",
                resume_mode="continue_existing_run",
                code="audio_input_required",
                message="audio handoff is missing and no audio plan/input is configured; "
                "run workflow audio explicitly",
                next_command=status.get("next_valid_command"),
            )
        result = command_audio(production_path, effective, repo_root=repo_root)
        if result.get("ok") and result.get("executed"):
            _persist_after_action(production_path, overrides, repo_root=repo_root)
        result["command"] = "resume"
        result["resume_mode"] = "continue_existing_run"
        return result
    if current_stage in {"production", "delivery"}:
        effective = _finalize_args_from_resume(args, status, layout, new_run=new_run)
        if dry_run:
            plan = command_finalize(production_path, effective, repo_root=repo_root)
            plan["command"] = "resume"
            plan["phase"] = "finalize"
            plan["current_stage"] = status.get("current_stage")
            plan["completed_stages"] = status.get("completed_stages", [])
            plan["pending_operations"] = status.get("pending_operations", [])
            plan["resume_mode"] = (
                "new_run_after_production_edits"
                if new_run and stale
                else (
                    "continue_existing_run" if plan.get("resume_existing_run") else "start_new_run"
                )
            )
            if plan.get("ok") is not False and not plan.get("no_op"):
                plan["would_execute"] = True
            plan["next_valid_command"] = _cmd(
                "python",
                "-m",
                "stickman_studio.pipeline.workflow",
                "resume",
                layout.root,
                "--execute",
                "--json",
            )
            return plan
        result = command_finalize(production_path, effective, repo_root=repo_root)
        if result.get("ok") and result.get("executed"):
            _persist_after_action(production_path, overrides, repo_root=repo_root)
        result["command"] = "resume"
        result["resume_mode"] = (
            "new_run_after_production_edits"
            if new_run and stale
            else ("continue_existing_run" if result.get("resume_existing_run") else "start_new_run")
        )
        return result
    return respond(
        phase="completed",
        resume_mode="no_action_needed",
        next_command=status.get("next_valid_command"),
    )


def _namespace_from(original: Any, **updates: Any) -> Any:
    from types import SimpleNamespace

    values = dict(vars(original))
    values.update(updates)
    return SimpleNamespace(**values)


def _stills_args_from_resume(args: Any, status: dict[str, Any], *, new_run: bool) -> Any:
    stills = status["stages"]["stills"]
    execute = bool(getattr(args, "execute", False))
    selection = stills.get("selection") if isinstance(stills.get("selection"), dict) else {}
    frames = selection.get("frames") if isinstance(selection, dict) else None
    shot_ids = selection.get("shot_ids") if isinstance(selection, dict) else None
    positions = selection.get("positions") if isinstance(selection, dict) else None
    resume_same = (
        stills.get("status") == "partial"
        and stills.get("run_dir")
        and not new_run
        and not stills.get("thermal_aborted")
    )
    return _namespace_from(
        args,
        execute=execute,
        dry_run=False,
        run_dir=Path(str(stills["run_dir"])) if resume_same else None,
        new_run=new_run or not resume_same,
        frames=list(frames) if frames else None,
        shot_ids=list(shot_ids) if shot_ids else None,
        positions=list(positions) if positions else None,
    )


def _plan_audio_from_status(
    production_path: Path,
    args: Any,
    status: dict[str, Any],
    layout: ProductionLayout,
) -> dict[str, Any]:
    if layout.audio_plan_path is None and getattr(args, "input", None) is None:
        return _error_result(
            command="resume",
            code="audio_input_required",
            message="audio handoff is missing and no audio plan/input is configured",
            details={"audio_status": status.get("audio_status")},
        )
    effective = _namespace_from(
        args,
        action="master",
        execute=False,
        dry_run=True,
        handoff=layout.default_audio_handoff_path,
        plan=layout.audio_plan_path,
    )
    return command_audio(production_path, effective, repo_root=layout.repo_root)


def _audio_args_from_resume(args: Any, status: dict[str, Any]) -> Any | None:
    audio = status["stages"]["audio"]
    if audio.get("status") == "completed":
        return _namespace_from(args, action="status", execute=False, dry_run=True)
    return args


def _finalize_args_from_resume(
    args: Any,
    status: dict[str, Any],
    layout: ProductionLayout,
    *,
    new_run: bool,
) -> Any:
    production = status["stages"]["production"]
    execute = bool(getattr(args, "execute", False))
    resume_existing = (
        production.get("status") in {"partial", "failed", "cancelled"}
        and production.get("run_dir")
        and not production.get("stale")
        and not production.get("thermal_aborted")
        and not new_run
    )
    return _namespace_from(
        args,
        execute=execute,
        dry_run=False,
        run_dir=Path(str(production["run_dir"])) if resume_existing else None,
        new_run=new_run or not resume_existing,
        review_policy=getattr(args, "review_policy", None) or "required_for_selected",
        output=getattr(args, "output", None) or layout.default_output_path,
        workspace_root=getattr(args, "workspace_root", None)
        or (
            Path(str(production.get("workspace_root"))).resolve()
            if resume_existing and production.get("workspace_root")
            else None
        ),
    )


def _persist_after_action(
    production_path: Path,
    overrides: ProductionOverrides,
    *,
    repo_root: Path | None,
) -> None:
    status, layout = derive_workflow_status(
        production_path,
        overrides=overrides,
        repo_root=repo_root,
        check_persisted=False,
    )
    write_workflow_status(status, layout.status_file_path)


# ------------------------------------------------------------------ formatting


def render_human_status(status: dict[str, Any]) -> str:
    production = status.get("production", {})
    lines = [
        f"Production: {production.get('id')} — {production.get('title')}",
        f"Current stage: {status.get('current_stage')}",
        f"Completed stages: {', '.join(status.get('completed_stages') or []) or '-'}",
        f"Pending operations: {', '.join(status.get('pending_operations') or []) or '-'}",
        f"Evidence verification: {status.get('evidence_verification', {}).get('state')}",
        f"Review: {status.get('review_status', {}).get('status')} "
        f"({status.get('review_status', {}).get('counts')})",
        f"Audio: {status.get('audio_status', {}).get('status')}",
        f"Video: {status.get('video_status', {}).get('status')} "
        f"(delivery verified={status.get('video_status', {}).get('delivery_verified')})",
        f"Next action: {status.get('next_recommended_action')}",
        f"Next command: {status.get('next_valid_command')}",
    ]
    if status.get("blockers"):
        lines.append("Blockers:")
        for blocker in status["blockers"][:10]:
            lines.append(
                f"  - [{blocker.get('stage')}] {blocker.get('code')}: {blocker.get('message')}"
            )
    if status.get("persisted_status", {}).get("state") not in {
        None,
        "missing",
        "valid",
        "not_checked",
    }:
        lines.append(
            f"Persisted status note: {status['persisted_status'].get('state')} "
            "(derived status above is authoritative only as a summary)"
        )
    return "\n".join(lines) + "\n"


def render_human_report(report: dict[str, Any], *, command: str = "report") -> str:
    detail = "detailed_evidence" in report
    if isinstance(report.get("performance"), dict):
        return render_report_markdown(report, detail=detail)
    production = report.get("production", {})
    lines = [
        f"# Stickman Studio workflow {command}",
        "",
        f"- Production: `{production.get('id')}` — {production.get('title')}",
        f"- Current stage: **{report.get('current_stage')}**",
        f"- Completed stages: {', '.join(report.get('completed_stages') or []) or '-'}",
        f"- Pending operations: {', '.join(report.get('pending_operations') or []) or '-'}",
        f"- Evidence verification: **{report.get('evidence_verification', {}).get('state')}**",
        f"- Next action: {report.get('next_recommended_action')}",
        f"- Next command: `{report.get('next_valid_command')}`",
    ]
    return "\n".join(lines) + "\n"


def render_human_generic(payload: dict[str, Any]) -> str:
    command = payload.get("command")
    if command == "report" or isinstance(payload.get("performance"), dict):
        return render_human_report(payload)
    if "current_stage" in payload and "production" in payload:
        return render_human_status(payload)
    lines = [f"{command}: ok={payload.get('ok')} status={payload.get('status')}"]
    for key in (
        "action",
        "dry_run",
        "requires_execution",
        "executed",
        "would_execute",
        "resume_mode",
        "current_stage",
        "run_dir",
        "handoff_path",
        "output_path",
        "next_valid_command",
    ):
        if key in payload and payload.get(key) is not None:
            lines.append(f"{key}: {payload.get(key)}")
    if payload.get("code"):
        lines.append(f"code: {payload.get('code')}")
    if payload.get("message"):
        lines.append(f"message: {payload.get('message')}")
    if payload.get("error"):
        lines.append(f"error: {payload.get('error')}")
    checks = payload.get("checks")
    if isinstance(checks, list):
        failed = [item for item in checks if isinstance(item, dict) and not item.get("ok")]
        lines.append(f"checks: {len(checks)} total, {len(failed)} failed")
        for item in failed[:10]:
            lines.append(f"  - {item.get('name')}: {item.get('detail')}")
    blockers = payload.get("blockers")
    if isinstance(blockers, list) and blockers:
        lines.append("blockers:")
        for blocker in blockers[:10]:
            if isinstance(blocker, dict):
                lines.append(
                    f"  - [{blocker.get('stage')}] {blocker.get('code')}: {blocker.get('message')}"
                )
    return "\n".join(lines) + "\n"


def dumps_json(payload: dict[str, Any]) -> str:
    return json.dumps(payload, indent=2, ensure_ascii=False, default=str)
