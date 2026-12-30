"""Deterministic, evidence-backed workflow reporting (read-only).

Every value is read from production-local verified artifacts or the derived
workflow status. Missing evidence is reported as unavailable/null, never
estimated or invented. No credentials, provider data, or session files are read.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from ..review.planning import plan_contact_sheet_workflow, plan_motion_review
from .discovery import ProductionLayout, read_json_object

REPORT_SCHEMA_VERSION = "1.0"
TOKEN_BILLING_NOTE = (
    "Recorded token counts are cumulative usage evidence only; they are not "
    "subscription quota usage or provider billing."
)
AGENT_USAGE_RELATIVE_PATHS = (
    "agent-usage.json",
    "work/agent-usage.json",
    "work/agent_usage.json",
    "artifacts/agent-usage.json",
)


def _number(value: Any) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    number = float(value)
    if not math.isfinite(number) or number < 0:
        return None
    return round(number, 6)


def _integer(value: Any) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        return None
    return value


def metric(
    value: Any,
    *,
    unit: str,
    kind: str,
    source: str | None = None,
    note: str | None = None,
) -> dict[str, Any]:
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        number = _number(value)
        if number is None:
            return {
                "value": None,
                "unit": unit,
                "kind": "unavailable",
                "source": source,
                "note": note or "evidence unavailable",
            }
        numeric: Any = int(value) if isinstance(value, int) else number
    elif value is None:
        return {
            "value": None,
            "unit": unit,
            "kind": "unavailable",
            "source": source,
            "note": note or "evidence unavailable",
        }
    else:
        numeric = value
    return {
        "value": numeric,
        "unit": unit,
        "kind": kind,
        "source": source,
        "note": note,
    }


def _seconds_metric(
    value: Any,
    *,
    source: str,
    kind: str = "measured",
    scale: float = 1.0,
    note: str | None = None,
) -> dict[str, Any]:
    number = _number(value)
    if number is None:
        return metric(None, unit="seconds", kind="unavailable", source=source, note=note)
    return metric(number * scale, unit="seconds", kind=kind, source=source, note=note)


def _count_metric(
    value: Any,
    *,
    unit: str = "count",
    source: str,
    kind: str = "measured",
    note: str | None = None,
) -> dict[str, Any]:
    number = _number(value)
    if number is None:
        return metric(None, unit=unit, kind="unavailable", source=source, note=note)
    if unit in {"count", "tokens", "frames"}:
        if isinstance(value, int) and not isinstance(value, bool):
            return metric(int(value), unit=unit, kind=kind, source=source, note=note)
        return metric(round(number, 6), unit=unit, kind=kind, source=source, note=note)
    return metric(number, unit=unit, kind=kind, source=source, note=note)


def _read_json_file(path: Path | None) -> dict[str, Any] | None:
    if path is None or not path.is_file():
        return None
    payload, _ = read_json_object(path)
    return payload


def _as_dict(value: Any) -> dict[str, Any]:
    return dict(value) if isinstance(value, dict) else {}


def _path_text(value: Any) -> str | None:
    if isinstance(value, str) and value.strip():
        return value
    return None


def _stage6_stage(report: dict[str, Any] | None, name: str) -> dict[str, Any] | None:
    if not isinstance(report, dict):
        return None
    stages = report.get("timing", {}).get("stage6_stages")
    if not isinstance(stages, list):
        return None
    for stage in stages:
        if isinstance(stage, dict) and stage.get("stage") == name:
            return stage
    return None


def _stage_elapsed(report: dict[str, Any] | None, name: str) -> float | None:
    stage = _stage6_stage(report, name)
    if stage is None:
        return None
    return _number(stage.get("elapsed_seconds"))


def _stage3_timing_stages(timing: dict[str, Any] | None) -> list[dict[str, Any]]:
    if not isinstance(timing, dict):
        return []
    raw = timing.get("stages")
    if not isinstance(raw, list):
        return []
    return [dict(item) for item in raw if isinstance(item, dict)]


def _resolve_review_timing_path(review_root: str | None) -> Path | None:
    if not review_root:
        return None
    return Path(review_root) / "review-timing.json"


def _review_timing_totals(path: Path | None) -> dict[str, Any]:
    events_payload = _read_json_file(path)
    if events_payload is None:
        return {
            "events": 0,
            "human_review_seconds": None,
            "action_seconds": None,
            "human_recorded_events": 0,
            "available": False,
        }
    events = events_payload.get("events")
    if not isinstance(events, list):
        return {
            "events": 0,
            "human_review_seconds": None,
            "action_seconds": None,
            "human_recorded_events": 0,
            "available": False,
        }
    human_values: list[float] = []
    action_values: list[float] = []
    for event in events:
        if not isinstance(event, dict):
            continue
        human = _number(event.get("human_review_seconds"))
        if human is not None:
            human_values.append(human)
        action = _number(event.get("action_elapsed_seconds"))
        if action is not None:
            action_values.append(action)
    return {
        "events": len(events),
        "human_review_seconds": round(sum(human_values), 6) if human_values else None,
        "action_seconds": round(sum(action_values), 6) if action_values else None,
        "human_recorded_events": len(human_values),
        "available": True,
    }


def _read_production_shape(
    status: dict[str, Any],
    layout: ProductionLayout,
    shot_manifest: dict[str, Any] | None,
    stage6_report: dict[str, Any] | None,
) -> dict[str, Any]:
    studio = _as_dict(layout.identity.payload)
    if not studio and layout.identity.studio_path is not None:
        studio = _as_dict(_read_json_file(layout.identity.studio_path))
    shots_raw = studio.get("shots")
    shots = (
        [item for item in shots_raw if isinstance(item, dict)]
        if isinstance(shots_raw, list)
        else []
    )
    timeline_payload: dict[str, Any] = _as_dict(
        stage6_report.get("timeline") if isinstance(stage6_report, dict) else None
    )
    try:
        from ..stills.planner import build_production_timeline

        if studio:
            timeline = build_production_timeline(studio)
            fps: int | None = timeline.fps
            width: int | None = timeline.width
            height: int | None = timeline.height
            frames: int | None = timeline.duration_in_frames
            duration_seconds: float | None = round(timeline.duration_in_frames / timeline.fps, 6)
        else:
            raise ValueError("studio payload unavailable")
    except (ValueError, KeyError, TypeError, OSError):
        manifest_dict = _as_dict(shot_manifest)
        fps_raw = timeline_payload.get("fps", manifest_dict.get("fps", studio.get("fps")))
        width_raw = timeline_payload.get("width", studio.get("width"))
        height_raw = timeline_payload.get("height", studio.get("height"))
        frames_raw = timeline_payload.get("durationInFrames", manifest_dict.get("total_frames"))
        fps = int(fps_raw) if isinstance(fps_raw, int) and not isinstance(fps_raw, bool) else None
        width = (
            int(width_raw)
            if isinstance(width_raw, int) and not isinstance(width_raw, bool)
            else None
        )
        height = (
            int(height_raw)
            if isinstance(height_raw, int) and not isinstance(height_raw, bool)
            else None
        )
        if frames_raw is None and shots:
            frame_sum = 0
            for shot in shots:
                raw_duration = shot.get("durationInFrames")
                if (
                    isinstance(raw_duration, int)
                    and not isinstance(raw_duration, bool)
                    and raw_duration > 0
                ):
                    frame_sum += raw_duration
            frames_raw = frame_sum or None
        frames = (
            int(frames_raw)
            if isinstance(frames_raw, int) and not isinstance(frames_raw, bool)
            else None
        )
        manifest_duration = _number(manifest_dict.get("duration_seconds"))
        duration_seconds = manifest_duration
        if duration_seconds is None and frames is not None and fps:
            duration_seconds = round(frames / fps, 6)
    manifest_dict_top = _as_dict(shot_manifest)
    scene_count: int | None
    if isinstance(manifest_dict_top.get("scenes"), list):
        scenes_value = manifest_dict_top.get("scenes")
        scene_count = len(scenes_value) if isinstance(scenes_value, list) else None
    else:
        scene_values = {shot.get("scene") for shot in shots if shot.get("scene") is not None}
        scene_count = len(scene_values) if scene_values else None
    manifest_shots = manifest_dict_top.get("shots")
    shot_count = (
        len(shots) if shots else (len(manifest_shots) if isinstance(manifest_shots, list) else None)
    )
    if frames is None:
        frames = _integer(manifest_dict_top.get("total_frames"))
    if duration_seconds is None:
        duration_seconds = _number(manifest_dict_top.get("duration_seconds"))
    return {
        "duration_seconds": duration_seconds,
        "duration_frames": frames,
        "resolution": (
            {"width": width, "height": height} if width is not None and height is not None else None
        ),
        "fps": fps,
        "shot_count": shot_count,
        "scene_count": scene_count,
    }


def _delivery_artifacts(
    status: dict[str, Any],
    layout: ProductionLayout,
    stage6_report: dict[str, Any] | None,
) -> list[dict[str, Any]]:
    artifacts: list[dict[str, Any]] = []
    video_status = status.get("video_status", {})
    output_path = _path_text(video_status.get("output_path"))
    if output_path:
        path = Path(output_path)
        artifacts.append(
            {
                "kind": "final_mp4",
                "path": output_path,
                "exists": path.is_file(),
                "verified": bool(video_status.get("delivery_verified")),
                "sha256": video_status.get("output_sha256"),
                "size_bytes": video_status.get("output_size_bytes"),
                "source": "workflow_status.video_status",
            }
        )
    report_path = _path_text(video_status.get("production_report_path"))
    if report_path:
        path = Path(report_path)
        artifacts.append(
            {
                "kind": "production_report",
                "path": report_path,
                "exists": path.is_file(),
                "verified": bool(video_status.get("delivery_verified")),
                "source": "workflow_status.video_status",
            }
        )
    manifest_path = _path_text(video_status.get("production_manifest_path"))
    if manifest_path:
        path = Path(manifest_path)
        artifacts.append(
            {
                "kind": "production_manifest",
                "path": manifest_path,
                "exists": path.is_file(),
                "verified": bool(video_status.get("delivery_verified")),
                "source": "workflow_status.video_status",
            }
        )
    handoff_path = _path_text(status.get("audio_status", {}).get("handoff_path"))
    if handoff_path:
        path = Path(handoff_path)
        artifacts.append(
            {
                "kind": "audio_handoff",
                "path": handoff_path,
                "exists": path.is_file(),
                "verified": bool(status.get("audio_status", {}).get("aac_ready")),
                "sha256": status.get("audio_status", {}).get("handoff_sha256"),
                "source": "workflow_status.audio_status",
            }
        )
    review = status.get("review_status", {})
    for kind, key in (
        ("review_ledger", "ledger_path"),
        ("contact_sheet_report", "contact_sheet_report"),
    ):
        value = _path_text(review.get(key))
        if value:
            path = Path(value)
            artifacts.append(
                {
                    "kind": kind,
                    "path": value,
                    "exists": path.is_file(),
                    "verified": bool(status.get("stages", {}).get("review", {}).get("verified")),
                    "source": f"workflow_status.review_status.{key}",
                }
            )
    stills = status.get("stages", {}).get("stills", {})
    for kind, key in (("stage3_run_dir", "run_dir"), ("stage3_report", "report_path")):
        value = _path_text(stills.get(key))
        if value:
            path = Path(value)
            artifacts.append(
                {
                    "kind": kind,
                    "path": value,
                    "exists": path.exists(),
                    "verified": bool(stills.get("verified")),
                    "source": f"workflow_status.stages.stills.{key}",
                }
            )
    # Preserve deterministic order and avoid duplicates by kind/path.
    seen: set[tuple[str, str]] = set()
    unique: list[dict[str, Any]] = []
    for item in artifacts:
        dedupe_key = (str(item["kind"]), str(item["path"]))
        if dedupe_key in seen:
            continue
        seen.add(dedupe_key)
        unique.append(item)
    return unique


def _audio_master_report(root: Path) -> tuple[Path | None, dict[str, Any] | None]:
    for relative in (
        "work/stage5-report/audio-master-report.json",
        "artifacts/audio-master-report.json",
        "artifacts/audio_master_report.json",
    ):
        candidate = root / relative
        if candidate.is_file():
            return candidate, _read_json_file(candidate)
    return None, None


def _audio_processing_metric(root: Path) -> dict[str, Any]:
    report_path, report = _audio_master_report(root)
    if report is None or report_path is None:
        return _seconds_metric(
            None,
            source="stage5.audio-master-report.json",
            kind="unavailable",
            note="Stage 5 audio master report not found",
        )
    timing = report.get("timing")
    if not isinstance(timing, dict):
        return _seconds_metric(
            None,
            source=str(report_path),
            kind="unavailable",
            note="audio timing missing",
        )
    components: list[str] = []
    total = 0.0
    for block_name in (
        "validation",
        "mixing",
        "master_generation",
        "post_encode_validation",
    ):
        block = timing.get(block_name)
        if not isinstance(block, dict) or block.get("measured") is not True:
            continue
        seconds = _number(block.get("seconds"))
        if seconds is None:
            continue
        total += seconds
        components.append(block_name)
    if not components:
        return _seconds_metric(
            None,
            source=str(report_path),
            kind="unavailable",
            note="no measured non-overlapping Stage 5 timing blocks",
        )
    return metric(
        round(total, 6),
        unit="seconds",
        kind="derived",
        source=f"{report_path}:timing.{'+'.join(components)}",
        note="sum of measured, non-overlapping Stage 5 top-level timing blocks",
    )


def _still_processing_metrics(
    stage3_report: dict[str, Any] | None,
    stage3_timing: dict[str, Any] | None,
) -> dict[str, Any]:
    cache_metrics = _as_dict(
        stage3_report.get("cache") if isinstance(stage3_report, dict) else None
    )
    incremental = _as_dict(
        stage3_report.get("incremental") if isinstance(stage3_report, dict) else None
    )
    bundle_ms = _number(cache_metrics.get("bundle_build_ms"))
    browser_ms = _number(cache_metrics.get("browser_startup_ms"))
    stages = _stage3_timing_stages(stage3_timing)
    render_values = [
        _number(stage.get("elapsed_seconds"))
        for stage in stages
        if stage.get("stage") == "render_still"
    ]
    render_values_clean = [value for value in render_values if value is not None]
    jobs = stage3_report.get("jobs") if isinstance(stage3_report, dict) else None
    if not render_values_clean and isinstance(jobs, list):
        for job in jobs:
            if not isinstance(job, dict):
                continue
            attempts = job.get("attempts")
            if not isinstance(attempts, list):
                continue
            for attempt in attempts:
                if isinstance(attempt, dict):
                    value = _number(attempt.get("elapsed_seconds"))
                    if value is not None:
                        render_values_clean.append(value)
    still_render = (
        metric(
            round(sum(render_values_clean), 6),
            unit="seconds",
            kind="derived",
            source="stage3 render_still attempts/stages (sum; may overlap under concurrency)",
            note="measured per-attempt sum; overlapping concurrent attempts are not wall time",
        )
        if render_values_clean
        else _seconds_metric(None, source="stage3 timing", kind="unavailable")
    )
    return {
        "bundling_seconds": _seconds_metric(
            bundle_ms,
            source="stage3 report cache.bundle_build_ms",
            kind="measured",
            scale=1.0 / 1000.0,
            note=(
                "Stage 3 measured bundle build time; Stage 6 bundle timing is not "
                "persisted in its production report"
            ),
        ),
        "browser_startup_seconds": _seconds_metric(
            browser_ms,
            source="stage3 report cache.browser_startup_ms",
            kind="measured",
            scale=1.0 / 1000.0,
            note="measured Stage 3 batch browser startup time when batch path was used",
        ),
        "still_rendering_seconds": still_render,
        "incremental": incremental,
        "cache_metrics": cache_metrics,
    }


def _graphics_backend(
    stage6_report: dict[str, Any] | None,
    reports_dir: Path | None,
) -> dict[str, Any]:
    graphics: dict[str, Any] | None = None
    source: str | None = None
    if reports_dir is not None:
        graphics = _read_json_file(reports_dir / "graphics.json")
        if graphics is not None:
            source = str(reports_dir / "graphics.json")
    if graphics is None:
        stage = _stage6_stage(stage6_report, "video_render")
        metadata = stage.get("metadata") if isinstance(stage, dict) else None
        candidate = metadata.get("graphics") if isinstance(metadata, dict) else None
        if isinstance(candidate, dict):
            graphics = candidate
            source = "stage6 production-report timing.video_render.metadata.graphics"
    if graphics is None:
        return {
            "requested_profile": None,
            "requested_output_policy": None,
            "resolved_profile": None,
            "backend": None,
            "vendor": None,
            "gl_renderer": None,
            "hardware_accelerated": None,
            "fallback_reason": None,
            "source": None,
            "available": False,
        }
    selected = _as_dict(graphics.get("selected"))
    return {
        "requested_profile": (
            _as_dict(graphics.get("requested")).get("profile")
            if isinstance(graphics.get("requested"), dict)
            else graphics.get("requested_profile")
        ),
        "requested_output_policy": (
            _as_dict(graphics.get("requested")).get("outputPolicy")
            if isinstance(graphics.get("requested"), dict)
            else graphics.get("requested_output_policy")
        ),
        "resolved_profile": graphics.get("resolvedProfile") or graphics.get("resolved_profile"),
        "backend": selected.get("backend"),
        "vendor": selected.get("vendor"),
        "gl_renderer": selected.get("glRenderer") or selected.get("gl_renderer"),
        "hardware_accelerated": selected.get("hardwareAccelerated")
        if "hardwareAccelerated" in selected
        else selected.get("hardware_accelerated"),
        "fallback_reason": graphics.get("fallbackReason") or graphics.get("fallback_reason"),
        "source": source,
        "available": True,
    }


def _effective_concurrency(
    stage6_report: dict[str, Any] | None,
    reports_dir: Path | None,
) -> dict[str, Any]:
    if reports_dir is not None:
        payload = _read_json_file(reports_dir / "concurrency.json")
        if isinstance(payload, dict):
            selected = _integer(payload.get("selected_concurrency"))
            if selected is not None:
                return {
                    "value": selected,
                    "unit": "workers",
                    "kind": "measured",
                    "source": str(reports_dir / "concurrency.json"),
                    "note": None,
                }
    if isinstance(stage6_report, dict):
        video = stage6_report.get("video")
        command = video.get("command") if isinstance(video, dict) else None
        if isinstance(command, list):
            for item in command:
                if isinstance(item, str) and item.startswith("--concurrency="):
                    try:
                        value = int(item.split("=", 1)[1])
                    except ValueError:
                        continue
                    if value > 0:
                        return {
                            "value": value,
                            "unit": "workers",
                            "kind": "measured",
                            "source": "stage6 production-report video.command --concurrency",
                            "note": None,
                        }
    return metric(None, unit="workers", kind="unavailable", source="stage6 concurrency evidence")


def _cache_performance(
    root: Path,
    stage3_report: dict[str, Any] | None,
    stage3_metrics: dict[str, Any],
    contact_sheet: dict[str, Any] | None,
    stage6_report: dict[str, Any] | None,
) -> dict[str, Any]:
    cache_metrics = _as_dict(stage3_metrics.get("cache_metrics"))
    incremental = _as_dict(stage3_metrics.get("incremental"))
    components_ms: list[tuple[str, float]] = []
    hits = 0
    misses = 0
    hit_miss_components = False
    hits_sources: list[str] = []
    misses_sources: list[str] = []
    available_sources: list[str] = []

    lookup_ms = _number(incremental.get("cache_lookup_ms"))
    verification_ms = _number(incremental.get("cache_verification_ms"))
    if lookup_ms is not None or verification_ms is not None:
        available_sources.append("stage3 incremental cache lookup/verification")
        if lookup_ms is not None:
            components_ms.append(("stage3_still_cache_lookup", lookup_ms))
        if verification_ms is not None:
            components_ms.append(("stage3_still_cache_verification", verification_ms))
    else:
        lookup_ms = _number(cache_metrics.get("still_cache_lookup_ms"))
        verification_ms = _number(cache_metrics.get("still_cache_verification_ms"))
        if lookup_ms is not None or verification_ms is not None:
            available_sources.append("stage3 cache metrics lookup/verification")
            if lookup_ms is not None:
                components_ms.append(("stage3_still_cache_lookup", lookup_ms))
            if verification_ms is not None:
                components_ms.append(("stage3_still_cache_verification", verification_ms))
    bundle_lookup = _number(cache_metrics.get("bundle_lookup_ms"))
    bundle_verify = _number(cache_metrics.get("bundle_verification_ms"))
    if bundle_lookup is not None:
        components_ms.append(("stage3_bundle_lookup", bundle_lookup))
    if bundle_verify is not None:
        components_ms.append(("stage3_bundle_verification", bundle_verify))

    if isinstance(stage3_report, dict):
        counts = _as_dict(stage3_report.get("counts"))
        requested = _integer(incremental.get("requested_still_count"))
        reused = _integer(incremental.get("reused_still_count"))
        cache_hits_still = _integer(incremental.get("cache_reused_still_count"))
        if cache_hits_still is None:
            cache_hits_still = _integer(stage3_report.get("cache_hits"))
        if cache_hits_still is None:
            cache_hits_still = _integer(counts.get("cache_hit"))
        if reused is not None and requested is not None:
            misses_still = _integer(incremental.get("newly_rendered_still_count"))
            if misses_still is None:
                misses_still = _integer(counts.get("succeeded"))
            if cache_hits_still is not None:
                hits += cache_hits_still
                hits_sources.append("stage3 still cache hits")
            if misses_still is not None:
                # Newly rendered stills are cache misses or first-time renders;
                # adopted existing stills are not cache misses.
                misses += max(0, misses_still)
                misses_sources.append("stage3 newly rendered stills")
            hit_miss_components = True
        else:
            hits_value = _integer(stage3_report.get("cache_hits"))
            if hits_value is None:
                hits_value = _integer(counts.get("cache_hit"))
            newly_value = _integer(counts.get("succeeded"))
            if hits_value is not None:
                hits += hits_value
                hits_sources.append("stage3 report cache_hits")
                hit_miss_components = True
            if newly_value is not None:
                misses += newly_value
                misses_sources.append("stage3 counts.succeeded")
                hit_miss_components = True

    if isinstance(contact_sheet, dict):
        page_cache = _as_dict(contact_sheet.get("page_cache"))
        page_lookup = _number(page_cache.get("lookup_ms"))
        page_verify = _number(page_cache.get("verification_ms"))
        if page_lookup is not None:
            components_ms.append(("stage4_page_cache_lookup", page_lookup))
        if page_verify is not None:
            components_ms.append(("stage4_page_cache_verification", page_verify))
        if page_lookup is not None or page_verify is not None:
            available_sources.append("stage4 page cache lookup/verification")
        reused_pages = _integer(contact_sheet.get("pages_reused"))
        rebuilt_pages = _integer(contact_sheet.get("pages_rebuilt"))
        if reused_pages is None:
            reused_pages = _integer(page_cache.get("pages_reused"))
        if rebuilt_pages is None:
            rebuilt_pages = _integer(page_cache.get("pages_rebuilt"))
        if reused_pages is not None:
            hits += reused_pages
            hits_sources.append("stage4 reuse page cache")
            hit_miss_components = True
        if rebuilt_pages is not None:
            misses += rebuilt_pages
            misses_sources.append("stage4 rebuilt pages")
            hit_miss_components = True

    if isinstance(stage6_report, dict):
        video_cache = _as_dict(stage6_report.get("video_cache"))
        if video_cache:
            video_lookup = _number(video_cache.get("lookup_ms"))
            video_verify = _number(video_cache.get("verification_ms"))
            if video_lookup is not None:
                components_ms.append(("stage6_video_cache_lookup", video_lookup))
            if video_verify is not None:
                components_ms.append(("stage6_video_cache_verification", video_verify))
            if video_lookup is not None or video_verify is not None:
                available_sources.append("stage6 video cache lookup/verification")
            if video_cache.get("cache_hit") is True:
                hits += 1
                hits_sources.append("stage6 video cache hit")
                hit_miss_components = True
            elif video_cache.get("render_executed") is True or video_cache.get("reason") == "miss":
                misses += 1
                misses_sources.append("stage6 video cache miss")
                hit_miss_components = True
        remux_cache = _as_dict(stage6_report.get("remux_cache"))
        if remux_cache:
            remux_lookup = _number(remux_cache.get("lookup_ms"))
            remux_verify = _number(remux_cache.get("verification_ms"))
            if remux_lookup is not None:
                components_ms.append(("stage6_final_mux_cache_lookup", remux_lookup))
            if remux_verify is not None:
                components_ms.append(("stage6_final_mux_cache_verification", remux_verify))
            if remux_lookup is not None or remux_verify is not None:
                available_sources.append("stage6 final mux cache lookup/verification")
            if remux_cache.get("cache_hit") is True or remux_cache.get("remux_reused") is True:
                hits += 1
                hits_sources.append("stage6 final mux cache hit")
                hit_miss_components = True
            elif remux_cache.get("remux_executed") is True or remux_cache.get("reason") == "miss":
                misses += 1
                misses_sources.append("stage6 final mux cache miss")
                hit_miss_components = True

    total_ms = round(sum(value for _, value in components_ms), 3) if components_ms else None
    lookup_verification = (
        metric(
            round(total_ms / 1000.0, 6),
            unit="seconds",
            kind="derived",
            source="; ".join(available_sources or ["cache metrics"]),
            note="sum of non-overlapping cache lookup/verification measurements",
        )
        if total_ms is not None
        else metric(
            None,
            unit="seconds",
            kind="unavailable",
            source="stage3/stage4/stage6 cache reports",
            note="no measured cache lookup/verification timings",
        )
    )
    return {
        "lookup_verification_seconds": lookup_verification,
        "components_ms": {name: round(value, 3) for name, value in components_ms},
        "hits": hits if hit_miss_components else None,
        "misses": misses if hit_miss_components else None,
        "hits_source": "; ".join(hits_sources) if hit_miss_components else None,
        "misses_source": "; ".join(misses_sources) if hit_miss_components else None,
    }


def _thermal_performance(
    stage6_report: dict[str, Any] | None,
    reports_dir: Path | None,
) -> dict[str, Any]:
    thermal: dict[str, Any] | None = None
    source: str | None = None
    if isinstance(stage6_report, dict) and isinstance(stage6_report.get("thermal"), dict):
        thermal = stage6_report["thermal"]
        source = "stage6 production-report thermal"
    if thermal is None and reports_dir is not None:
        thermal = _read_json_file(reports_dir / "thermal.json")
        if thermal is not None:
            source = str(reports_dir / "thermal.json")
    if thermal is None:
        return {
            "status": None,
            "start_temp_c": metric(
                None,
                unit="degrees_c",
                kind="unavailable",
                source="stage6 thermal report",
                note="no thermal report",
            ),
            "max_temp_c": metric(
                None,
                unit="degrees_c",
                kind="unavailable",
                source="stage6 thermal report",
                note="no thermal report",
            ),
            "end_temp_c": metric(
                None,
                unit="degrees_c",
                kind="unavailable",
                source="stage6 thermal report",
                note="no thermal report",
            ),
            "interruptions": _count_metric(
                None, source="stage6 thermal report", kind="unavailable"
            ),
            "aborted": None,
            "source": None,
            "available": False,
        }
    start = _number(thermal.get("start_temp_c"))
    maximum = _number(thermal.get("max_temp_c"))
    end = _number(thermal.get("end_temp_c"))
    status = _path_text(thermal.get("status"))
    aborted = status == "aborted" or thermal.get("code") == "thermal_abort"
    if status == "disabled":
        interruptions: dict[str, Any] = metric(
            0,
            unit="count",
            kind="measured",
            source=source,
            note="thermal protection disabled by configuration",
        )
    elif source is not None and (status is not None or thermal.get("enabled") is not None):
        interruptions = metric(1 if aborted else 0, unit="count", kind="measured", source=source)
    else:
        interruptions = _count_metric(
            None, source=source or "stage6 thermal report", kind="unavailable"
        )
    return {
        "status": status,
        "start_temp_c": metric(
            start,
            unit="degrees_c",
            kind="measured" if start is not None else "unavailable",
            source=source,
        ),
        "max_temp_c": metric(
            maximum,
            unit="degrees_c",
            kind="measured" if maximum is not None else "unavailable",
            source=source,
        ),
        "end_temp_c": metric(
            end,
            unit="degrees_c",
            kind="measured" if end is not None else "unavailable",
            source=source,
        ),
        "interruptions": interruptions,
        "abort_reason": thermal.get("abort_reason"),
        "aborted": bool(aborted),
        "source": source,
        "available": True,
    }


def _evidence_seconds(
    sources: list[tuple[str, dict[str, Any] | None]],
    keys: tuple[str, ...],
) -> tuple[float, str, str] | None:
    """Find an explicitly recorded non-negative seconds value in evidence.

    Only explicit fields are accepted. Values are never inferred from unrelated
    timers such as thermal monitoring overhead.
    """
    for label, payload in sources:
        if not isinstance(payload, dict):
            continue
        containers: list[tuple[str, dict[str, Any]]] = [(label, payload)]
        nested = payload.get("time_categories")
        if isinstance(nested, dict):
            containers.insert(0, (f"{label}:time_categories", nested))
        for container_label, container in containers:
            for key in keys:
                if key not in container:
                    continue
                value = _number(container.get(key))
                if value is not None:
                    return value, f"{container_label}.{key}", "measured"
    return None


def _metric_value_or_none(item: Any) -> float | None:
    if not isinstance(item, dict) or item.get("kind") == "unavailable":
        return None
    return _number(item.get("value"))


def _time_categories(
    *,
    root: Path,
    stage6_report: dict[str, Any] | None,
    stage6_timing: dict[str, Any],
    agent_usage: dict[str, Any],
    review_timing: dict[str, Any],
    review_timing_path: Path | None,
    frame_rendering: dict[str, Any],
    still_rendering: dict[str, Any],
    production_wall: dict[str, Any],
) -> dict[str, Any]:
    agent_evidence = None
    if isinstance(agent_usage, dict) and agent_usage.get("available") is True:
        source = agent_usage.get("source")
        # Re-read the authorized evidence source only to expose explicit
        # time-category fields; summaries above intentionally exclude extras.
        if isinstance(source, str) and Path(source).is_file():
            agent_evidence = _read_json_file(Path(source))
    evidence_sources: list[tuple[str, dict[str, Any] | None]] = [
        ("stage6 production-report timing", stage6_timing),
        ("agent usage evidence", agent_evidence),
    ]

    # Active implementation time: only explicit authoring/implementation duration.
    active = _evidence_seconds(
        [
            ("stage6 production-report timing", stage6_timing),
            ("agent usage evidence", agent_evidence),
        ],
        (
            "active_implementation_seconds",
            "active_implementation",
            "implementation_seconds",
            "human_authoring_seconds",
            "authoring_seconds",
        ),
    )
    if active is not None:
        value, source, kind = active
        active_metric = metric(value, unit="seconds", kind=kind, source=source)
    else:
        active_metric = metric(
            None,
            unit="seconds",
            kind="unavailable",
            source="stage6 timing / authorized agent usage evidence",
            note="no explicit active implementation/authoring duration recorded",
        )

    # Rendering time: measured final video frame render plus measured still renders.
    render_parts: list[tuple[str, float]] = []
    frame_value = _metric_value_or_none(frame_rendering)
    if frame_value is not None:
        render_parts.append(("final video frame render", frame_value))
    still_value = _metric_value_or_none(still_rendering)
    if still_value is not None:
        render_parts.append(("still preview renders", still_value))
    if render_parts:
        rendering_value = round(sum(value for _, value in render_parts), 6)
        rendering_metric = metric(
            rendering_value,
            unit="seconds",
            kind="derived" if len(render_parts) > 1 else "measured",
            source="; ".join(label for label, _ in render_parts),
            note=(
                "sum of measured rendering components; still render attempts may overlap "
                "under concurrency and are not wall time"
                if len(render_parts) > 1
                else None
            ),
        )
    else:
        rendering_metric = metric(
            None,
            unit="seconds",
            kind="unavailable",
            source="stage3/stage6 rendering timing",
            note="no measured rendering duration recorded",
        )

    # Thermal waiting: only explicit waiting/backoff/cooldown bytes, never
    # monitoring duration or inferred gaps.
    thermal_report = (
        _as_dict(stage6_report.get("thermal")) if isinstance(stage6_report, dict) else None
    )
    thermal_wait = _evidence_seconds(
        [
            ("stage6 production-report thermal", thermal_report),
            *evidence_sources,
        ],
        (
            "thermal_waiting_seconds",
            "thermal_wait_seconds",
            "thermal_backoff_seconds",
            "thermal_waiting",
            "thermal_backoff",
            "waiting_seconds",
            "backoff_seconds",
            "wait_seconds",
        ),
    )
    if thermal_wait is not None:
        value, source, kind = thermal_wait
        thermal_wait_metric = metric(value, unit="seconds", kind=kind, source=source)
    else:
        thermal_wait_metric = metric(
            None,
            unit="seconds",
            kind="unavailable",
            source="stage6 thermal/timing evidence",
            note="no explicit thermal waiting/backoff duration recorded; monitoring duration "
            "is not waiting time",
        )

    # Human approval waiting: explicit wait fields, else explicitly supplied
    # human review/approval duration (never inferred from event gaps).
    approval_wait = _evidence_seconds(
        [
            ("stage6 production-report timing", stage6_timing),
            ("agent usage evidence", agent_evidence),
        ],
        (
            "human_approval_waiting_seconds",
            "approval_wait_seconds",
            "human_approval_wait_seconds",
            "approval_waiting_seconds",
            "human_approval_seconds",
        ),
    )
    if approval_wait is None:
        review_events_payload = _read_json_file(review_timing_path)
        wait_values: list[float] = []
        if isinstance(review_events_payload, dict):
            for event in review_events_payload.get("events", []) or []:
                if not isinstance(event, dict):
                    continue
                for key in (
                    "human_approval_waiting_seconds",
                    "approval_wait_seconds",
                    "approval_waiting_seconds",
                ):
                    value = _number(event.get(key))
                    if value is not None:
                        wait_values.append(value)
                        break
        if wait_values:
            approval_wait = (
                round(sum(wait_values), 6),
                f"{review_timing_path}:events approval wait fields",
                "derived",
            )
    if approval_wait is None and _number(stage6_timing.get("human_review_seconds")) is not None:
        approval_wait = (
            float(_number(stage6_timing.get("human_review_seconds")) or 0.0),
            "stage6 production-report timing.human_review_seconds",
            "measured",
        )
    if approval_wait is None and review_timing.get("human_review_seconds") is not None:
        approval_wait = (
            float(review_timing["human_review_seconds"]),
            f"{review_timing_path}:events.human_review_seconds",
            "derived",
        )
    if approval_wait is not None:
        value, source, kind = approval_wait
        approval_wait_metric = metric(
            value,
            unit="seconds",
            kind=kind,
            source=source,
            note="explicitly recorded human approval/review duration"
            if "human_review_seconds" in source
            else "explicitly recorded approval wait duration",
        )
    else:
        approval_wait_metric = metric(
            None,
            unit="seconds",
            kind="unavailable",
            source="review timing / stage6 timing",
            note="no explicit human approval waiting duration recorded",
        )

    # Provider/API waiting: explicit fields only.
    provider_wait = _evidence_seconds(
        [
            ("stage6 production-report timing", stage6_timing),
            ("agent usage evidence", agent_evidence),
        ],
        (
            "provider_api_waiting_seconds",
            "provider_api_wait_seconds",
            "provider_wait_seconds",
            "api_wait_seconds",
            "provider_api_waiting",
            "provider_wait",
            "api_wait",
        ),
    )
    if provider_wait is not None:
        value, source, kind = provider_wait
        provider_wait_metric = metric(value, unit="seconds", kind=kind, source=source)
    else:
        provider_wait_metric = metric(
            None,
            unit="seconds",
            kind="unavailable",
            source="stage6 timing / authorized agent usage evidence",
            note="no explicit provider/API waiting duration recorded",
        )

    # Unknown time: explicit value, else remainder of a reported total only when
    # all five categories above are known; otherwise unavailable.
    unknown_explicit = _evidence_seconds(
        evidence_sources,
        ("unknown_seconds", "unknown_time_seconds", "unknown"),
    )
    if unknown_explicit is not None:
        value, source, kind = unknown_explicit
        unknown_metric = metric(value, unit="seconds", kind=kind, source=source)
    else:
        category_values = [
            _metric_value_or_none(item)
            for item in (
                active_metric,
                rendering_metric,
                thermal_wait_metric,
                approval_wait_metric,
                provider_wait_metric,
            )
        ]
        total_value = _metric_value_or_none(production_wall)
        total_source = str(production_wall.get("source") or "") if isinstance(
            production_wall, dict
        ) else ""
        if (
            total_value is not None
            and "total_production_seconds" in total_source
            and all(value is not None for value in category_values)
        ):
            known = sum(value for value in category_values if value is not None)
            unknown_metric = metric(
                round(max(0.0, total_value - known), 6),
                unit="seconds",
                kind="derived",
                source=f"derived max(0, production wall - five known categories)",
                note="derived remainder only because total and all five categories are recorded",
            )
        else:
            unattributed = _agent_unattributed(agent_usage)
            if unattributed is not None:
                value, kind, source = unattributed
                unknown_metric = metric(
                    value,
                    unit="seconds",
                    kind=kind,
                    source=source,
                    note="explicitly recorded unattributed agent elapsed time used as unknown",
                )
            else:
                unknown_metric = metric(
                    None,
                    unit="seconds",
                    kind="unavailable",
                    source="timing evidence",
                    note="unknown time cannot be derived without a recorded total and all "
                    "five category durations; no estimate is fabricated",
                )

    return {
        "active_implementation_seconds": active_metric,
        "rendering_seconds": rendering_metric,
        "thermal_waiting_seconds": thermal_wait_metric,
        "human_approval_waiting_seconds": approval_wait_metric,
        "provider_api_waiting_seconds": provider_wait_metric,
        "unknown_seconds": unknown_metric,
    }


def _agent_unattributed(agent_usage: dict[str, Any]) -> tuple[float, str, str] | None:
    if not isinstance(agent_usage, dict) or agent_usage.get("available") is not True:
        return None
    item = agent_usage.get("unattributed_elapsed_seconds")
    if not isinstance(item, dict):
        return None
    value = _metric_value_or_none(item)
    if value is None:
        return None
    return value, str(item.get("kind") or "measured"), str(item.get("source") or "agent usage")


def _agent_usage(
    root: Path,
    stage6_report: dict[str, Any] | None,
    stage6_report_path: str | None,
) -> dict[str, Any]:
    evidence: dict[str, Any] | None = None
    source: str | None = None
    if isinstance(stage6_report, dict) and isinstance(stage6_report.get("agent_usage"), dict):
        evidence = dict(stage6_report["agent_usage"])
        source = stage6_report_path
    if evidence is None:
        for relative in AGENT_USAGE_RELATIVE_PATHS:
            candidate = root / relative
            if candidate.is_file():
                payload = _read_json_file(candidate)
                if isinstance(payload, dict):
                    evidence = payload
                    source = str(candidate)
                    break
    if evidence is None:
        unavailable_tokens = {
            "model_identifier": {
                "value": None,
                "kind": "unavailable",
                "source": None,
                "note": "no authorized agent usage evidence file found",
            },
            **{
                key: {
                    "value": None,
                    "kind": "unavailable",
                    "source": None,
                    "note": "no authorized agent usage evidence file found",
                }
                for key in (
                    "request_count",
                    "input_tokens",
                    "cache_read_tokens",
                    "cache_write_tokens",
                    "output_tokens",
                    "reasoning_tokens",
                    "tool_call_count",
                    "unattributed_elapsed_seconds",
                )
            },
        }
        return {
            "available": False,
            "source": None,
            "model_identifier": unavailable_tokens["model_identifier"],
            "request_count": unavailable_tokens["request_count"],
            "input_tokens": unavailable_tokens["input_tokens"],
            "cache_read_tokens": unavailable_tokens["cache_read_tokens"],
            "cache_write_tokens": unavailable_tokens["cache_write_tokens"],
            "output_tokens": unavailable_tokens["output_tokens"],
            "reasoning_tokens": unavailable_tokens["reasoning_tokens"],
            "tool_call_count": unavailable_tokens["tool_call_count"],
            "unattributed_elapsed_seconds": unavailable_tokens["unattributed_elapsed_seconds"],
            "billing_note": TOKEN_BILLING_NOTE,
            "external_access": False,
        }
    model_raw = evidence.get("model_identifier", evidence.get("model_id", evidence.get("model")))
    model_metric = (
        {
            "value": str(model_raw),
            "kind": "measured",
            "source": source,
            "note": "explicitly recorded model identifier",
        }
        if isinstance(model_raw, str) and model_raw.strip()
        else {
            "value": None,
            "kind": "unavailable",
            "source": source,
            "note": "model identifier not explicitly recorded",
        }
    )

    def token_metric(key: str, *aliases: str) -> dict[str, Any]:
        for candidate_key in (key, *aliases):
            if candidate_key in evidence:
                value = _number(evidence.get(candidate_key))
                if value is not None:
                    return metric(value, unit="tokens", kind="measured", source=source)
        return metric(None, unit="tokens", kind="unavailable", source=source)

    request_raw = _number(evidence.get("request_count", evidence.get("requests")))
    tool_raw = _number(evidence.get("tool_call_count", evidence.get("tool_calls")))
    unattributed_raw = _number(evidence.get("unattributed_elapsed_seconds"))
    unattributed: dict[str, Any]
    unattributed_derived = False
    if unattributed_raw is None:
        total_elapsed = _number(evidence.get("total_elapsed_seconds"))
        attributed = _number(evidence.get("attributed_elapsed_seconds"))
        if total_elapsed is not None and attributed is not None:
            unattributed_raw = round(max(0.0, total_elapsed - attributed), 6)
            unattributed_derived = True
    if unattributed_raw is None:
        unattributed = metric(None, unit="seconds", kind="unavailable", source=source)
    else:
        unattributed = metric(
            unattributed_raw,
            unit="seconds",
            kind="derived" if unattributed_derived else "measured",
            source=source,
            note=(
                "derived max(0, total_elapsed_seconds - attributed_elapsed_seconds)"
                if unattributed_derived
                else None
            ),
        )
    return {
        "available": True,
        "source": source,
        "model_identifier": model_metric,
        "request_count": (
            metric(request_raw, unit="count", kind="measured", source=source)
            if request_raw is not None
            else metric(None, unit="count", kind="unavailable", source=source)
        ),
        "input_tokens": token_metric("input_tokens", "input"),
        "cache_read_tokens": token_metric("cache_read_tokens", "cache_read"),
        "cache_write_tokens": token_metric("cache_write_tokens", "cache_write"),
        "output_tokens": token_metric("output_tokens", "output"),
        "reasoning_tokens": token_metric("reasoning_tokens", "reasoning"),
        "tool_call_count": (
            metric(tool_raw, unit="count", kind="measured", source=source)
            if tool_raw is not None
            else metric(None, unit="count", kind="unavailable", source=source)
        ),
        "unattributed_elapsed_seconds": unattributed,
        "billing_note": TOKEN_BILLING_NOTE,
        "external_access": False,
    }


def _review_planning(
    status: dict[str, Any],
    layout: ProductionLayout,
    shot_manifest: dict[str, Any] | None,
    contact_sheet: dict[str, Any] | None,
    *,
    extra_explicit_frames: list[int] | None = None,
) -> dict[str, Any]:
    studio = _as_dict(layout.identity.payload)
    if not studio:
        text = _path_text(status.get("stages", {}).get("spec", {}).get("studio_production_path"))
        if text:
            studio = _as_dict(_read_json_file(Path(text)))
    if not studio:
        return {"available": False, "error": "studio_production.json unavailable"}
    stage3 = _as_dict(status.get("stages", {}).get("stills"))
    review_status_payload = _as_dict(status.get("review_status"))
    selection = _as_dict(stage3.get("selection"))
    explicit_frames = [
        int(frame)
        for frame in (selection.get("frames") or [])
        if isinstance(frame, int) and not isinstance(frame, bool)
    ]
    if extra_explicit_frames:
        explicit_frames.extend(int(frame) for frame in extra_explicit_frames)
    existing_selected: list[int] = []
    if isinstance(shot_manifest, dict):
        raw_selected = shot_manifest.get("selected_review_frames")
        if isinstance(raw_selected, list):
            existing_selected = [
                int(frame)
                for frame in raw_selected
                if isinstance(frame, int) and not isinstance(frame, bool)
            ]
    page_map: dict[int, int] = {}
    tiles_per_page = 12
    if isinstance(contact_sheet, dict):
        options = _as_dict(contact_sheet.get("options"))
        if options:
            columns = _integer(options.get("columns"))
            rows = _integer(options.get("rows"))
            if columns and rows:
                tiles_per_page = columns * rows
        tiles = contact_sheet.get("tiles")
        if isinstance(tiles, list):
            for tile in tiles:
                if not isinstance(tile, dict):
                    continue
                frame = tile.get("frame")
                page_index = tile.get("page_index")
                if isinstance(frame, int) and isinstance(page_index, int):
                    page_map[frame] = page_index
    raw_stage3_frames = stage3.get("frames")
    stage3_frames = raw_stage3_frames if isinstance(raw_stage3_frames, list) else []
    try:
        workflow_plan = plan_contact_sheet_workflow(
            studio,
            explicit_frames=explicit_frames,
            existing_selected_frames=existing_selected,
            stage3_frames=[int(frame) for frame in stage3_frames if isinstance(frame, int)],
            stage3_status=_path_text(stage3.get("status")),
            review_status=_path_text(review_status_payload.get("status")),
            approval_counts=_as_dict(review_status_payload.get("counts")) or None,
            approved_frames=[
                int(frame)
                for frame in (review_status_payload.get("approved_frames") or [])
                if isinstance(frame, int)
            ],
            pending_frames=[
                int(frame)
                for frame in (review_status_payload.get("pending_frames") or [])
                if isinstance(frame, int)
            ],
            stale_frames=[
                int(frame)
                for frame in (review_status_payload.get("stale_frames") or [])
                if isinstance(frame, int)
            ],
            rejected_frames=[
                int(frame)
                for frame in (review_status_payload.get("rejected_frames") or [])
                if isinstance(frame, int)
            ],
            review_root=_path_text(review_status_payload.get("review_root")),
            ledger_path=_path_text(review_status_payload.get("ledger_path")),
            contact_sheet_report_path=_path_text(review_status_payload.get("contact_sheet_report")),
            contact_sheet_report=contact_sheet,
            page_map=page_map or None,
            tiles_per_page=tiles_per_page,
        )
        motion_plan = plan_motion_review(studio)
    except (ValueError, KeyError, TypeError, OSError) as exc:
        return {"available": False, "error": str(exc)}
    return {
        "available": True,
        "contact_sheet_workflow": workflow_plan,
        "motion_review": motion_plan,
        "review_planning_never_auto_approves": True,
    }


def build_review_planning(
    status: dict[str, Any],
    layout: ProductionLayout,
    *,
    extra_explicit_frames: list[int] | None = None,
) -> dict[str, Any]:
    """Public read-only review-planning helper for workflow review --action plan."""
    shot_manifest = _read_json_file(layout.identity.shot_manifest_path)
    review_status_payload = status.get("review_status", {})
    contact_sheet_path = (
        Path(str(review_status_payload["contact_sheet_report"]))
        if review_status_payload.get("contact_sheet_report")
        else None
    )
    contact_sheet = _read_json_file(contact_sheet_path)
    return _review_planning(
        status,
        layout,
        shot_manifest,
        contact_sheet,
        extra_explicit_frames=extra_explicit_frames,
    )


def build_compact_summary(
    status: dict[str, Any],
    *,
    review_planning: dict[str, Any] | None = None,
) -> dict[str, Any]:
    production = status.get("production", {})
    review = status.get("review_status", {})
    blockers = status.get("blockers") or []
    review_blockers = [
        blocker
        for blocker in blockers
        if isinstance(blocker, dict) and blocker.get("stage") == "review"
    ]
    failures = [
        failure
        for failure in status.get("evidence_verification", {}).get("failures", [])
        if isinstance(failure, dict)
    ]
    artifacts: dict[str, str | None] = {}
    video_status = status.get("video_status", {})
    audio_status = status.get("audio_status", {})
    stages = status.get("stages", {})
    stills = stages.get("stills", {})
    production_stage = stages.get("production", {})
    artifacts["final_mp4"] = _path_text(video_status.get("output_path"))
    artifacts["production_report"] = _path_text(video_status.get("production_report_path"))
    artifacts["production_manifest"] = _path_text(video_status.get("production_manifest_path"))
    artifacts["review_ledger"] = _path_text(review.get("ledger_path"))
    artifacts["contact_sheet_report"] = _path_text(review.get("contact_sheet_report"))
    artifacts["stage3_run_dir"] = _path_text(stills.get("run_dir"))
    artifacts["stage3_report"] = _path_text(stills.get("report_path"))
    artifacts["audio_handoff"] = _path_text(audio_status.get("handoff_path"))
    artifacts["production_run_dir"] = _path_text(production_stage.get("run_dir"))
    summary: dict[str, Any] = {
        "schema_version": REPORT_SCHEMA_VERSION,
        "derived_not_authoritative": True,
        "production": {
            "id": production.get("id"),
            "title": production.get("title"),
            "current_stage": status.get("current_stage"),
            "completed_stages": status.get("completed_stages", []),
            "evidence_verification": status.get("evidence_verification", {}).get("state"),
        },
        "remaining_actions": status.get("pending_operations", []),
        "review_blockers": [
            {"code": item.get("code"), "message": item.get("message")} for item in review_blockers
        ],
        "failed_validations": [
            {
                "stage": item.get("stage"),
                "code": item.get("code"),
                "message": item.get("message"),
            }
            for item in failures
        ],
        "next_action": status.get("next_recommended_action"),
        "next_command": status.get("next_valid_command"),
        "artifacts": {key: value for key, value in artifacts.items() if value},
        "review": {
            "status": review.get("status"),
            "counts": review.get("counts"),
            "pending_frames": review.get("pending_frames"),
            "stale_frames": review.get("stale_frames"),
            "rejected_frames": review.get("rejected_frames"),
        },
    }
    if isinstance(review_planning, dict) and review_planning.get("available"):
        workflow = review_planning.get("contact_sheet_workflow", {})
        visual = workflow.get("visual_plan", {}) if isinstance(workflow, dict) else {}
        motion = review_planning.get("motion_review", {})
        summary["review"]["planned_selected_frames"] = (
            len(visual.get("selected_frames", [])) if isinstance(visual, dict) else None
        )
        summary["review"]["motion_ranges"] = (
            len(motion.get("ranges", [])) if isinstance(motion, dict) else None
        )
        summary["review"]["initial_contact_sheet_needed"] = (
            workflow.get("initial_contact_sheets", {}).get("needed")
            if isinstance(workflow, dict)
            else None
        )
        summary["review"]["affected_pages"] = (
            workflow.get("targeted_affected_pages", {}).get("affected_pages")
            if isinstance(workflow, dict)
            else None
        )
        summary["review"]["automatic_approval"] = False
    return summary


def _review_planning_summary(planning: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(planning, dict) or not planning.get("available"):
        return {
            "available": False,
            "error": planning.get("error") if isinstance(planning, dict) else "unavailable",
        }
    workflow = _as_dict(planning.get("contact_sheet_workflow"))
    visual = _as_dict(workflow.get("visual_plan"))
    motion = _as_dict(planning.get("motion_review"))
    category_frames = _as_dict(visual.get("category_frames"))
    return {
        "available": True,
        "selected_frames": list(visual.get("selected_frames") or []),
        "selected_count": visual.get("selected_count"),
        "explicit_frames_preserved": list(visual.get("explicit_frames_preserved") or []),
        "duplicates_eliminated": visual.get("duplicates_eliminated"),
        "category_counts": {
            str(key): len(value) if isinstance(value, list) else None
            for key, value in category_frames.items()
        },
        "initial_contact_sheets": workflow.get("initial_contact_sheets"),
        "missing_or_stale_reviews": workflow.get("missing_or_stale_reviews"),
        "incremental_changed_frame_regeneration": workflow.get(
            "incremental_changed_frame_regeneration"
        ),
        "targeted_affected_pages": workflow.get("targeted_affected_pages"),
        "preserved_approvals": workflow.get("preserved_approvals"),
        "motion_review": {
            "merged_range_count": motion.get("merged_range_count"),
            "ranges": motion.get("ranges"),
            "coverage_fraction": motion.get("coverage_fraction"),
            "targeted_previews": motion.get("targeted_previews"),
            "full_preview": motion.get("full_preview"),
            "suggested_static_check_frames": motion.get("suggested_static_check_frames"),
            "stills_do_not_verify_motion": True,
            "motion_quality_claimed": False,
        },
        "automatic_approval": False,
        "requires_human_decision": True,
    }


def build_report(
    status: dict[str, Any],
    layout: ProductionLayout,
    *,
    detail: bool = False,
) -> dict[str, Any]:
    root = Path(str(status.get("production", {}).get("root") or layout.root))
    shot_manifest_path = layout.identity.shot_manifest_path
    shot_manifest = _read_json_file(shot_manifest_path)
    stage3 = status.get("stages", {}).get("stills", {})
    stage3_report_path = Path(str(stage3["report_path"])) if stage3.get("report_path") else None
    stage3_report = _read_json_file(stage3_report_path)
    stage3_timing_path = (
        Path(str(stage3_report["timing_json_path"]))
        if isinstance(stage3_report, dict)
        and isinstance(stage3_report.get("timing_json_path"), str)
        else None
    )
    stage3_timing = _read_json_file(stage3_timing_path)
    review_status_payload = status.get("review_status", {})
    contact_sheet_path = (
        Path(str(review_status_payload["contact_sheet_report"]))
        if review_status_payload.get("contact_sheet_report")
        else None
    )
    contact_sheet = _read_json_file(contact_sheet_path)
    review_timing_path = _resolve_review_timing_path(
        _path_text(review_status_payload.get("review_root"))
    )
    review_timing = _review_timing_totals(review_timing_path)
    stage6_report_path = _path_text(status.get("video_status", {}).get("production_report_path"))
    stage6_report = _read_json_file(Path(stage6_report_path)) if stage6_report_path else None
    reports_dir: Path | None = None
    if isinstance(stage6_report, dict) and isinstance(stage6_report.get("workspace_dir"), str):
        reports_dir = Path(stage6_report["workspace_dir"]) / "reports"
    elif stage6_report_path:
        reports_dir = Path(stage6_report_path).parent

    shape = _read_production_shape(status, layout, shot_manifest, stage6_report)
    review_planning = _review_planning(status, layout, shot_manifest, contact_sheet)
    delivery_artifacts = _delivery_artifacts(status, layout, stage6_report)

    # Stage 3 review counts.
    stage3_counts = _as_dict(
        stage3_report.get("counts") if isinstance(stage3_report, dict) else None
    )
    incremental = _as_dict(
        stage3_report.get("incremental") if isinstance(stage3_report, dict) else None
    )
    requested_stills = _integer(incremental.get("requested_still_count"))
    newly_rendered = _integer(incremental.get("newly_rendered_still_count"))
    reused_stills = _integer(incremental.get("reused_still_count"))
    stills_source = "stage3 report incremental"
    if requested_stills is None and isinstance(stage3_report, dict):
        requested_stills = _integer(stage3_counts.get("total"))
        newly_rendered = _integer(stage3_counts.get("succeeded"))
        reused_parts = [
            value
            for value in (
                _integer(stage3_counts.get("cache_hit")),
                _integer(stage3_counts.get("adopted_existing")),
            )
            if value is not None
        ]
        reused_stills = sum(reused_parts) if reused_parts else None
        stills_source = "stage3 report counts (derived)"
    review_counts = _as_dict(review_status_payload.get("counts"))
    approved = _integer(review_counts.get("approved"))
    rejected = _integer(review_counts.get("rejected"))
    stale_decisions = _integer(review_counts.get("approval_stale"))
    needs_review = _integer(review_counts.get("needs_review"))
    unavailable = _integer(review_counts.get("unavailable"))
    total_review = _integer(review_counts.get("total"))
    pending_decisions = (
        (needs_review or 0) + (unavailable or 0)
        if needs_review is not None or unavailable is not None
        else None
    )
    pages_reused = None
    pages_rebuilt = None
    if isinstance(contact_sheet, dict):
        pages_reused = _integer(contact_sheet.get("pages_reused"))
        pages_rebuilt = _integer(contact_sheet.get("pages_rebuilt"))
        page_cache = _as_dict(contact_sheet.get("page_cache"))
        if pages_reused is None:
            pages_reused = _integer(page_cache.get("pages_reused"))
        if pages_rebuilt is None:
            pages_rebuilt = _integer(page_cache.get("pages_rebuilt"))
    stage6_timing = _as_dict(
        stage6_report.get("timing") if isinstance(stage6_report, dict) else None
    )
    stage3_processing = _still_processing_metrics(stage3_report, stage3_timing)
    cache_performance = _cache_performance(
        root, stage3_report, stage3_processing, contact_sheet, stage6_report
    )
    stage6_seconds = _number(stage6_timing.get("stage6_seconds"))
    automated_seconds = _number(stage6_timing.get("automated_processing_seconds"))
    human_authoring = _number(stage6_timing.get("human_authoring_seconds"))
    human_review = _number(stage6_timing.get("human_review_seconds"))
    total_production = _number(stage6_timing.get("total_production_seconds"))
    if total_production is not None:
        production_wall = metric(
            total_production,
            unit="seconds",
            kind="derived",
            source="stage6 production-report timing.total_production_seconds",
            note="derived from measured phases and explicitly supplied human phases",
        )
    elif stage6_seconds is not None:
        production_wall = metric(
            stage6_seconds,
            unit="seconds",
            kind="measured",
            source="stage6 production-report timing.stage6_seconds",
            note="total production time unavailable; Stage 6 measured wall used",
        )
    else:
        production_wall = metric(
            None,
            unit="seconds",
            kind="unavailable",
            source="stage6 production-report timing",
            note="no completed or partial Stage 6 timing report",
        )
    if human_review is not None:
        review_seconds_metric = metric(
            human_review,
            unit="seconds",
            kind="measured",
            source="stage6 production-report timing.human_review_seconds",
            note="explicitly supplied human review duration",
        )
    elif review_timing["human_review_seconds"] is not None:
        review_seconds_metric = metric(
            review_timing["human_review_seconds"],
            unit="seconds",
            kind="derived",
            source=f"{review_timing_path}:events.human_review_seconds",
            note="sum of explicitly recorded review event human durations; not inferred",
        )
    else:
        review_seconds_metric = metric(
            None,
            unit="seconds",
            kind="unavailable",
            source="review-timing / stage6 timing",
            note="human review duration was not recorded",
        )
    review_action_metric = (
        metric(
            review_timing["action_seconds"],
            unit="seconds",
            kind="derived",
            source=f"{review_timing_path}:events.action_elapsed_seconds",
            note="sum of recorded review command action durations",
        )
        if review_timing["action_seconds"] is not None
        else metric(
            None,
            unit="seconds",
            kind="unavailable",
            source="review-timing.json",
            note="no recorded review action timing events",
        )
    )
    video_render_stage = _stage_elapsed(stage6_report, "video_render")
    video_elapsed = None
    if isinstance(stage6_report, dict):
        video_payload = _as_dict(stage6_report.get("video"))
        if video_payload:
            video_elapsed = _number(video_payload.get("elapsed_seconds"))
    frame_rendering = (
        metric(
            video_elapsed,
            unit="seconds",
            kind="measured",
            source="stage6 production-report video.elapsed_seconds",
            note="final video frame render command elapsed; excludes still previews",
        )
        if video_elapsed is not None
        else metric(
            video_render_stage,
            unit="seconds",
            kind="measured",
            source="stage6 production-report timing.video_render.elapsed_seconds",
            note="Stage 6 video_render stage elapsed",
        )
        if video_render_stage is not None
        else metric(
            None,
            unit="seconds",
            kind="unavailable",
            source="stage6 production-report video_render",
            note="no measured final video rendering timing",
        )
    )
    stage6_remux = _as_dict(stage6_report.get("remux") if isinstance(stage6_report, dict) else None)
    remux_seconds_raw = _number(stage6_remux.get("remux_elapsed_seconds"))
    remux_source = "stage6 production-report remux.remux_elapsed_seconds"
    if remux_seconds_raw is None:
        stage = _stage6_stage(stage6_report, "audio_remux")
        stage_metadata = _as_dict(stage.get("metadata") if isinstance(stage, dict) else None)
        if stage_metadata:
            remux_seconds_raw = _number(stage_metadata.get("remux_seconds"))
            remux_source = "stage6 audio_remux stage metadata remux_seconds"
    if remux_seconds_raw is None and isinstance(stage6_report, dict):
        remux_cache = _as_dict(stage6_report.get("remux_cache"))
        if remux_cache and remux_cache.get("remux_reused") is True:
            remux_seconds_raw = 0.0
            remux_source = "stage6 remux_cache reused (no remux executed)"
    remux_metric = (
        metric(
            remux_seconds_raw,
            unit="seconds",
            kind="measured",
            source=remux_source,
        )
        if remux_seconds_raw is not None
        else metric(
            None,
            unit="seconds",
            kind="unavailable",
            source="stage6 production-report remux",
            note="no remux timing evidence",
        )
    )
    validation_components: list[str] = []
    validation_total = 0.0
    for stage_name in ("gate", "video_only_qa", "final_qa"):
        value = _stage_elapsed(stage6_report, stage_name)
        if value is not None:
            validation_total += value
            validation_components.append(stage_name)
    if stage6_remux:
        for key, label in (
            ("post_validation_seconds", "remux_post_validation"),
            ("integrity_seconds", "remux_integrity"),
        ):
            value = _number(stage6_remux.get(key))
            if value is not None:
                validation_total += value
                validation_components.append(label)
    validation_metric = (
        metric(
            round(validation_total, 6),
            unit="seconds",
            kind="derived",
            source="stage6 production-report non-overlapping QA components: "
            + ", ".join(validation_components),
            note=(
                "sum of gate/QA/remux validation components; audio remux stage "
                "elapsed excluded to avoid nesting"
            ),
        )
        if validation_components
        else metric(
            None,
            unit="seconds",
            kind="unavailable",
            source="stage6 production-report QA stages",
            note="no measured Stage 6 validation/QA timing",
        )
    )
    audio_processing_metric = _audio_processing_metric(root)
    graphics_backend = _graphics_backend(stage6_report, reports_dir)
    effective_concurrency = _effective_concurrency(stage6_report, reports_dir)
    thermal = _thermal_performance(stage6_report, reports_dir)
    agent_usage = _agent_usage(root, stage6_report, stage6_report_path)
    motion_plan = (
        review_planning.get("motion_review")
        if isinstance(review_planning, dict) and review_planning.get("available")
        else {}
    )
    visual_plan = (
        review_planning.get("contact_sheet_workflow", {}).get("visual_plan", {})
        if isinstance(review_planning, dict) and review_planning.get("available")
        else {}
    )
    preview_ranges = motion_plan.get("ranges", []) if isinstance(motion_plan, dict) else []
    coverage_approved_fraction = (
        round(approved / total_review, 6)
        if approved is not None and total_review not in (None, 0)
        else None
    )
    requested_plan_frames = (
        len(visual_plan.get("selected_frames", []))
        if isinstance(visual_plan, dict) and visual_plan
        else None
    )
    time_categories = _time_categories(
        root=root,
        stage6_report=stage6_report,
        stage6_timing=stage6_timing,
        agent_usage=agent_usage,
        review_timing=review_timing,
        review_timing_path=review_timing_path,
        frame_rendering=frame_rendering,
        still_rendering=stage3_processing["still_rendering_seconds"],
        production_wall=production_wall,
    )

    performance = {
        "production_wall_seconds": production_wall,
        "stage6_wall_seconds": _seconds_metric(
            stage6_seconds,
            source="stage6 production-report timing.stage6_seconds",
            kind="measured",
        ),
        "automated_processing_seconds": _seconds_metric(
            automated_seconds,
            source="stage6 production-report timing.automated_processing_seconds",
            kind="derived",
        ),
        "authoring_seconds": (
            metric(
                human_authoring,
                unit="seconds",
                kind="measured",
                source="stage6 production-report timing.human_authoring_seconds",
                note="explicitly supplied human authoring duration",
            )
            if human_authoring is not None
            else metric(
                None,
                unit="seconds",
                kind="unavailable",
                source="stage6 production-report timing.human_authoring_seconds",
                note="human authoring duration was not recorded",
            )
        ),
        "review_seconds": review_seconds_metric,
        "review_action_seconds": review_action_metric,
        "bundling_seconds": stage3_processing["bundling_seconds"],
        "browser_startup_seconds": stage3_processing["browser_startup_seconds"],
        "frame_rendering_seconds": frame_rendering,
        "video_render_stage_seconds": _seconds_metric(
            video_render_stage,
            source="stage6 production-report timing.video_render.elapsed_seconds",
            kind="measured",
            note="includes bundle preparation/browser startup nested inside Stage 6 render stage",
        ),
        "still_rendering_seconds": stage3_processing["still_rendering_seconds"],
        "audio_processing_seconds": audio_processing_metric,
        "remux_seconds": remux_metric,
        "validation_qa_seconds": validation_metric,
        "cache_lookup_verification_seconds": cache_performance["lookup_verification_seconds"],
        "cache_hits": (
            metric(
                cache_performance["hits"],
                unit="count",
                kind="measured",
                source=cache_performance.get("hits_source"),
            )
            if cache_performance["hits"] is not None
            else metric(
                None,
                unit="count",
                kind="unavailable",
                source="stage3/stage4/stage6 cache reports",
            )
        ),
        "cache_misses": (
            metric(
                cache_performance["misses"],
                unit="count",
                kind="measured",
                source=cache_performance.get("misses_source"),
            )
            if cache_performance["misses"] is not None
            else metric(
                None,
                unit="count",
                kind="unavailable",
                source="stage3/stage4/stage6 cache reports",
            )
        ),
        "cache_components_ms": cache_performance["components_ms"],
        "graphics_backend": graphics_backend,
        "effective_concurrency": effective_concurrency,
        "thermal": thermal,
        "time_categories": time_categories,
        "measurement_notes": [
            "Nested Stage 6 video_render stage time is not added to frame_rendering_seconds.",
            "Still rendering attempt sums may overlap under concurrency and are not wall time.",
            "Audio processing uses Stage 5 non-overlapping top-level measured blocks.",
            "Validation/QA time sums Stage 6 gate, video QA, final QA and remux "
            "validation components without adding the enclosing audio_remux stage.",
            "Missing or unmeasured values are null/unavailable; no estimate is fabricated.",
            "Timing categories separate active implementation, rendering, thermal waiting, "
            "human approval waiting, provider/API waiting and unknown time only when "
            "existing evidence supplies them; thermal monitoring overhead is not waiting time.",
        ],
    }

    review_section: dict[str, Any] = {
        **(review_status_payload if isinstance(review_status_payload, dict) else {}),
        "requested_stills": requested_stills,
        "newly_rendered_stills": newly_rendered,
        "reused_stills": reused_stills,
        "stills_metrics_source": stills_source,
        "rebuilt_review_pages": pages_rebuilt,
        "reused_review_pages": pages_reused,
        "approvals": {
            "approved": approved,
            "rejected": rejected,
            "pending": pending_decisions,
            "stale": stale_decisions,
            "needs_review": needs_review,
            "unavailable": unavailable,
            "total": total_review,
        },
        "preview_ranges": preview_ranges,
        "review_coverage": {
            "approved_fraction": coverage_approved_fraction,
            "selected_frames": total_review,
            "approved_frames": approved,
            "planned_selected_frames": requested_plan_frames,
            "motion_coverage_fraction": motion_plan.get("coverage_fraction")
            if isinstance(motion_plan, dict)
            else None,
            "stills_do_not_verify_motion": True,
        },
        "planning": _review_planning_summary(review_planning),
    }

    from ..production.renderer_policy import resolve_renderer_from_file

    renderer_selection = resolve_renderer_from_file(layout.identity.studio_path).to_dict()
    production_shape = shape
    production_section: dict[str, Any] = {
        **(status.get("production", {}) if isinstance(status.get("production"), dict) else {}),
        **production_shape,
        "renderer": renderer_selection,
        "counts": {
            "scenes": production_shape.get("scene_count"),
            "shots": production_shape.get("shot_count"),
            "frames": production_shape.get("duration_frames"),
            "selected_stills": requested_stills,
        },
        "delivery_artifacts": delivery_artifacts,
    }
    timing_legacy = {
        "stage6_seconds": stage6_seconds,
        "automated_processing_seconds": automated_seconds,
        "human_authoring_seconds": human_authoring,
        "human_review_seconds": human_review,
        "total_production_seconds": total_production,
        "video_render_measured": (
            bool(_stage6_stage(stage6_report, "video_render") is not None)
            if isinstance(stage6_report, dict)
            else None
        ),
    }
    summary = build_compact_summary(status, review_planning=review_planning)
    report: dict[str, Any] = {
        "schema_version": REPORT_SCHEMA_VERSION,
        "generated_at": status.get("generated_at"),
        "ok": True,
        "derived_not_authoritative": True,
        "production": production_section,
        "current_stage": status.get("current_stage"),
        "completed_stages": status.get("completed_stages"),
        "pending_operations": status.get("pending_operations"),
        "blockers": status.get("blockers"),
        "review": review_section,
        "audio": status.get("audio_status"),
        "video": status.get("video_status"),
        "timing": timing_legacy,
        "performance": performance,
        "agent_usage": agent_usage,
        "summary": summary,
        "next_recommended_action": status.get("next_recommended_action"),
        "next_valid_command": status.get("next_valid_command"),
        "evidence_verification": status.get("evidence_verification"),
        "persisted_status": status.get("persisted_status"),
    }
    if detail:
        report["detailed_evidence"] = {
            "stages": status.get("stages"),
            "artifacts": status.get("artifacts"),
            "review_planning": review_planning,
            "performance_metric_provenance": {
                key: value
                for key, value in performance.items()
                if isinstance(value, dict) and "kind" in value
            },
            "sources": {
                "stage3_report": str(stage3_report_path) if stage3_report_path else None,
                "stage3_timing": str(stage3_timing_path) if stage3_timing_path else None,
                "contact_sheet_report": str(contact_sheet_path) if contact_sheet_path else None,
                "review_timing": str(review_timing_path) if review_timing_path else None,
                "stage6_report": stage6_report_path,
                "agent_usage_evidence": agent_usage.get("source"),
            },
        }
    return report


def _fmt_metric(item: Any) -> str:
    if not isinstance(item, dict):
        return "unavailable"
    if item.get("kind") == "unavailable" or item.get("value") is None:
        return "unavailable"
    value = item.get("value")
    unit = item.get("unit")
    if unit == "seconds":
        rendered = f"{value} s"
    elif unit == "degrees_c":
        rendered = f"{value} C"
    elif unit == "count":
        rendered = str(value)
    else:
        rendered = f"{value} {unit}" if unit else str(value)
    return f"{rendered} ({item.get('kind')})"


def render_report_markdown(report: dict[str, Any], *, detail: bool = False) -> str:
    production = report.get("production", {})
    summary = report.get("summary", {})
    performance = report.get("performance", {})
    review = report.get("review", {})
    lines = [
        "# Stickman Studio Production Report",
        "",
        f"- Production: `{production.get('id')}` — {production.get('title')}",
        f"- Current stage: **{report.get('current_stage')}**",
        f"- Completed stages: {', '.join(report.get('completed_stages') or []) or '-'}",
        f"- Evidence verification: **{report.get('evidence_verification', {}).get('state')}**",
    ]
    duration = production.get("duration_seconds")
    resolution = production.get("resolution")
    resolution_text = (
        f"{resolution.get('width')}x{resolution.get('height')}"
        if isinstance(resolution, dict)
        else "unavailable"
    )
    counts = production.get("counts", {}) if isinstance(production.get("counts"), dict) else {}
    fps_value = production.get("fps")
    scenes_value = counts.get("scenes")
    shots_value = counts.get("shots")
    frames_value = counts.get("frames")
    lines.extend(
        [
            f"- Format: {duration if duration is not None else 'unavailable'} s · "
            f"{resolution_text} · "
            f"{fps_value if fps_value is not None else 'unavailable'} FPS",
            "- Counts: "
            f"{scenes_value if scenes_value is not None else 'unavailable'} scenes, "
            f"{shots_value if shots_value is not None else 'unavailable'} shots, "
            f"{frames_value if frames_value is not None else 'unavailable'} frames",
            f"- Next action: {report.get('next_recommended_action')}",
            f"- Next command: `{report.get('next_valid_command')}`",
        ]
    )
    delivery = production.get("delivery_artifacts") or []
    if delivery:
        lines.extend(["", "## Delivery Artifacts", ""])
        for item in delivery:
            if not isinstance(item, dict):
                continue
            flag = (
                "verified"
                if item.get("verified")
                else ("present" if item.get("exists") else "missing")
            )
            lines.append(f"- `{item.get('kind')}` ({flag}): `{item.get('path')}`")
    approvals = review.get("approvals", {})
    approvals = approvals if isinstance(approvals, dict) else {}
    lines.extend(
        [
            "",
            "## Review",
            "",
            f"- Status: **{review.get('status')}** · "
            f"approved {approvals.get('approved')} / rejected {approvals.get('rejected')} / "
            f"pending {approvals.get('pending')} / stale {approvals.get('stale')}",
            f"- Stills: requested {review.get('requested_stills')}, "
            f"newly rendered {review.get('newly_rendered_stills')}, "
            f"reused {review.get('reused_stills')}",
            f"- Review pages: rebuilt {review.get('rebuilt_review_pages')}, "
            f"reused {review.get('reused_review_pages')}",
            f"- Motion/preview ranges: {len(review.get('preview_ranges') or [])} "
            "(motion quality not verified from stills)",
        ]
    )
    planning = review.get("planning", {})
    if isinstance(planning, dict) and planning.get("available"):
        sheets_state = planning.get("initial_contact_sheets", {})
        sheets_state = sheets_state if isinstance(sheets_state, dict) else {}
        affected = planning.get("targeted_affected_pages", {})
        affected = affected if isinstance(affected, dict) else {}
        motion = planning.get("motion_review", {})
        motion = motion if isinstance(motion, dict) else {}
        full_preview = motion.get("full_preview", {})
        full_preview = full_preview if isinstance(full_preview, dict) else {}
        targeted = motion.get("targeted_previews", {})
        targeted = targeted if isinstance(targeted, dict) else {}
        selected_frames = planning.get("selected_frames") or []
        lines.extend(
            [
                f"- Planned representative frames: {len(selected_frames)}",
                f"- Contact sheet needed: {sheets_state.get('needed')} · "
                f"affected pages: {len(affected.get('affected_pages', []))}",
                f"- Motion ranges: {len(motion.get('ranges') or [])} · "
                f"full preview recommended: {full_preview.get('recommended')} · "
                f"preview command supported: {targeted.get('supported')}",
            ]
        )
    lines.extend(["", "## Performance", ""])
    keys = (
        "production_wall_seconds",
        "authoring_seconds",
        "review_seconds",
        "bundling_seconds",
        "browser_startup_seconds",
        "frame_rendering_seconds",
        "audio_processing_seconds",
        "remux_seconds",
        "validation_qa_seconds",
        "cache_lookup_verification_seconds",
        "cache_hits",
        "cache_misses",
        "effective_concurrency",
    )
    for key in keys:
        lines.append(f"- {key}: {_fmt_metric(performance.get(key))}")
    thermal = performance.get("thermal", {})
    lines.append(
        "- thermal: start/max/end "
        f"{_fmt_metric(thermal.get('start_temp_c'))} / "
        f"{_fmt_metric(thermal.get('max_temp_c'))} / "
        f"{_fmt_metric(thermal.get('end_temp_c'))}; "
        f"interruptions {_fmt_metric(thermal.get('interruptions'))}"
    )
    categories = performance.get("time_categories", {})
    if isinstance(categories, dict):
        lines.append(
            "- time categories: active implementation "
            f"{_fmt_metric(categories.get('active_implementation_seconds'))}; "
            f"rendering {_fmt_metric(categories.get('rendering_seconds'))}; "
            f"thermal waiting {_fmt_metric(categories.get('thermal_waiting_seconds'))}; "
            f"human approval waiting "
            f"{_fmt_metric(categories.get('human_approval_waiting_seconds'))}; "
            f"provider/API waiting "
            f"{_fmt_metric(categories.get('provider_api_waiting_seconds'))}; "
            f"unknown {_fmt_metric(categories.get('unknown_seconds'))}"
        )
    graphics = performance.get("graphics_backend", {})
    lines.append(
        "- graphics backend: "
        + (
            f"{graphics.get('backend')} ({graphics.get('resolved_profile')})"
            if graphics.get("available")
            else "unavailable"
        )
    )
    agent = report.get("agent_usage", {})
    lines.extend(["", "## Agent / Model Usage", ""])
    if agent.get("available"):
        lines.append(f"- Source: `{agent.get('source')}`")
        for key in (
            "model_identifier",
            "request_count",
            "input_tokens",
            "cache_read_tokens",
            "cache_write_tokens",
            "output_tokens",
            "reasoning_tokens",
            "tool_call_count",
            "unattributed_elapsed_seconds",
        ):
            value = agent.get(key)
            if isinstance(value, dict) and value.get("value") is not None:
                lines.append(f"- {key}: {value.get('value')} ({value.get('kind')})")
            else:
                lines.append(f"- {key}: unavailable")
    else:
        lines.append("- unavailable (no authorized agent/model usage evidence)")
    lines.append(f"- {agent.get('billing_note')}")
    blockers = report.get("blockers") or []
    if blockers:
        lines.extend(["", "## Blockers", ""])
        for blocker in blockers[:20]:
            if isinstance(blocker, dict):
                lines.append(
                    f"- **{blocker.get('code')}** ({blocker.get('stage')}): "
                    f"{blocker.get('message')}"
                )
    failures = report.get("evidence_verification", {}).get("failures") or []
    if failures:
        lines.extend(["", "## Failed Validations", ""])
        for failure in failures[:20]:
            if isinstance(failure, dict):
                lines.append(
                    f"- **{failure.get('code')}** ({failure.get('stage')}): "
                    f"{failure.get('message')}"
                )
    if detail:
        lines.extend(["", "## Detailed Metrics", ""])
        for key, item in sorted(performance.items()):
            if isinstance(item, dict) and "kind" in item:
                lines.append(
                    f"- {key}: value={item.get('value')} {item.get('unit')} · "
                    f"kind={item.get('kind')} · source={item.get('source')}"
                )
        lines.append("")
        lines.append("### Review Planning")
        lines.append("")
        lines.append("```json")
        lines.append(json.dumps(planning, indent=2, ensure_ascii=False, default=str)[:12000])
        lines.append("```")
        detailed = report.get("detailed_evidence")
        if isinstance(detailed, dict):
            lines.extend(["", "### Sources", "", "```json"])
            lines.append(json.dumps(detailed.get("sources", {}), indent=2, ensure_ascii=False))
            lines.append("```")
    artifacts = summary.get("artifacts") if isinstance(summary, dict) else {}
    if artifacts:
        lines.extend(["", "## Artifacts", ""])
        for key, value in artifacts.items():
            lines.append(f"- {key}: `{value}`")
    return "\n".join(lines).rstrip() + "\n"
