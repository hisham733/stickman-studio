"""Planning and deterministic still job materialization for Stage 3."""

from __future__ import annotations

import json
import math
import re
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any, cast

from ..manifest import FileFingerprint, canonical_sha256, fingerprint_file
from .identity import build_still_identity, still_cache_key_for_identity
from .models import (
    COMPOSITION_NAMES,
    STILLS_IDENTITY_VERSION,
    SUPPORTED_STILL_FORMATS,
    StillImageFormat,
    StillJob,
    StillSelection,
    StillsPlan,
    StillTarget,
    ToolchainFingerprint,
)


class StillsPlanError(ValueError):
    """Invalid still selection, production input, or composition request."""


@dataclass(frozen=True)
class PlannedShot:
    shot_id: str
    shot_index: int
    template_id: str
    start_frame: int
    end_frame: int
    duration_in_frames: int


@dataclass(frozen=True)
class ProductionTimeline:
    fps: int
    width: int
    height: int
    duration_in_frames: int
    shots: tuple[PlannedShot, ...]

    def locate(self, frame: int) -> tuple[PlannedShot, int]:
        for shot in self.shots:
            if shot.start_frame <= frame <= shot.end_frame:
                return shot, frame - shot.start_frame
        raise StillsPlanError(f"frame {frame} is outside the production timeline")


@dataclass(frozen=True)
class PreparedProduction:
    payload: dict[str, Any]
    source_fingerprint: FileFingerprint
    plan: StillsPlan


def positive_integer(value: object, fallback: int) -> int:
    """Match Stage 2's positiveInteger (Math.round for positive finite values)."""
    if (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(float(value))
        and float(value) > 0
    ):
        return max(1, math.floor(float(value) + 0.5))
    return fallback


def build_production_timeline(payload: Mapping[str, Any]) -> ProductionTimeline:
    raw_shots = payload.get("shots")
    if not isinstance(raw_shots, list) or not raw_shots:
        raise StillsPlanError("production must contain a non-empty 'shots' list")
    fps = positive_integer(payload.get("fps"), 30)
    width = positive_integer(payload.get("width"), 1080)
    height = positive_integer(payload.get("height"), 1920)
    cursor = 0
    planned: list[PlannedShot] = []
    seen_ids: set[str] = set()
    for index, raw_shot in enumerate(raw_shots):
        if not isinstance(raw_shot, Mapping):
            raise StillsPlanError(f"shot at index {index} must be an object")
        shot = cast(Mapping[str, Any], raw_shot)
        shot_id = shot.get("id")
        template_id = shot.get("template")
        if not isinstance(shot_id, str) or not shot_id.strip():
            raise StillsPlanError(f"shot at index {index} requires a non-empty string 'id'")
        if shot_id in seen_ids:
            raise StillsPlanError(f"duplicate shot id {shot_id!r}")
        if not isinstance(template_id, str) or not template_id.strip():
            raise StillsPlanError(f"shot {shot_id!r} requires a non-empty string 'template'")
        seen_ids.add(shot_id)
        duration = positive_integer(shot.get("durationInFrames"), fps)
        planned.append(
            PlannedShot(
                shot_id=shot_id,
                shot_index=index,
                template_id=template_id,
                start_frame=cursor,
                end_frame=cursor + duration - 1,
                duration_in_frames=duration,
            )
        )
        cursor += duration
    return ProductionTimeline(
        fps=fps,
        width=width,
        height=height,
        duration_in_frames=cursor,
        shots=tuple(planned),
    )


def _validated_selection(selection: StillSelection) -> StillSelection:
    if selection.shot_ids is not None:
        if len(selection.shot_ids) == 0:
            raise StillsPlanError("shot_ids must not be empty when supplied")
        if any(not isinstance(item, str) or not item for item in selection.shot_ids):
            raise StillsPlanError("shot_ids must contain non-empty strings")
    if selection.positions is not None:
        if len(selection.positions) == 0:
            raise StillsPlanError("positions must not be empty when supplied")
        for position in selection.positions:
            if (
                isinstance(position, bool)
                or not isinstance(position, (int, float))
                or not math.isfinite(float(position))
                or float(position) < 0.0
                or float(position) > 1.0
            ):
                raise StillsPlanError(
                    f"positions must be finite numbers between 0.0 and 1.0; got {position!r}"
                )
    if selection.frames is not None:
        if len(selection.frames) == 0:
            raise StillsPlanError("frames must not be empty when supplied")
        for frame in selection.frames:
            if isinstance(frame, bool) or not isinstance(frame, int):
                raise StillsPlanError(f"frames must be integers; got {frame!r}")
    return selection


def resolve_targets(
    timeline: ProductionTimeline, selection: StillSelection
) -> tuple[StillTarget, ...]:
    if selection.shot_ids is None and selection.positions is None and selection.frames is None:
        selection = StillSelection(positions=(0.5,))

    selection = _validated_selection(selection)
    all_shots = list(timeline.shots)
    if selection.shot_ids is not None:
        requested_ids = set(selection.shot_ids)
        known_ids = {shot.shot_id for shot in all_shots}
        unknown = sorted(requested_ids - known_ids)
        if unknown:
            raise StillsPlanError(f"unknown shot_ids: {', '.join(unknown)}")
        selected_shots = [shot for shot in all_shots if shot.shot_id in requested_ids]
    else:
        selected_shots = all_shots

    if selection.frames is not None:
        for frame in selection.frames:
            if frame < 0 or frame >= timeline.duration_in_frames:
                raise StillsPlanError(
                    f"frame {frame} is outside [0, {timeline.duration_in_frames - 1}]"
                )

    explicit_positions: tuple[float, ...] | None
    if selection.positions is not None:
        explicit_positions = tuple(float(item) for item in selection.positions)
    elif selection.shot_ids is not None:
        explicit_positions = (0.5,)
    else:
        explicit_positions = None

    targets_by_frame: dict[int, StillTarget] = {}

    if explicit_positions is not None:
        for shot in selected_shots:
            for position in explicit_positions:
                local = min(
                    shot.duration_in_frames - 1,
                    math.floor(position * (shot.duration_in_frames - 1) + 0.5),
                )
                absolute = shot.start_frame + local
                targets_by_frame.setdefault(
                    absolute,
                    StillTarget(
                        frame=absolute,
                        shot_id=shot.shot_id,
                        shot_index=shot.shot_index,
                        template_id=shot.template_id,
                        local_frame=local,
                        expected_width=timeline.width,
                        expected_height=timeline.height,
                    ),
                )

    if selection.frames is not None:
        for frame in selection.frames:
            if frame in targets_by_frame:
                continue
            shot, local = timeline.locate(frame)
            targets_by_frame[frame] = StillTarget(
                frame=frame,
                shot_id=shot.shot_id,
                shot_index=shot.shot_index,
                template_id=shot.template_id,
                local_frame=local,
                expected_width=timeline.width,
                expected_height=timeline.height,
            )

    ordered = tuple(
        sorted(
            targets_by_frame.values(),
            key=lambda target: (target.frame, target.shot_index),
        )
    )
    if not ordered:
        raise StillsPlanError("selection resolved to zero still jobs")
    return ordered


def _validate_request_fields(composition: str, image_format: str) -> StillImageFormat:
    if composition not in COMPOSITION_NAMES:
        raise StillsPlanError(
            f"unsupported composition {composition!r}; expected one of {COMPOSITION_NAMES}"
        )
    if image_format not in SUPPORTED_STILL_FORMATS:
        raise StillsPlanError(
            f"unsupported image format {image_format!r}; expected one of {SUPPORTED_STILL_FORMATS}"
        )
    return image_format


def prepare_production(
    production_path: Path,
    *,
    selection: StillSelection | None = None,
    composition: str = "StudioPreview",
    image_format: str = "png",
) -> PreparedProduction:
    path = Path(production_path).resolve()
    if not path.is_file():
        raise StillsPlanError(f"production file not found: {path}")
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise StillsPlanError(f"cannot read production JSON {path}: {exc}") from exc
    if not isinstance(raw, dict):
        raise StillsPlanError("production JSON must be an object")
    payload = cast(dict[str, Any], raw)
    production_id = payload.get("id")
    if not isinstance(production_id, str) or not production_id.strip():
        raise StillsPlanError("production requires a non-empty string 'id'")
    production_title = payload.get("title")
    if not isinstance(production_title, str):
        production_title = production_id

    fmt = _validate_request_fields(composition, image_format)
    timeline = build_production_timeline(payload)
    targets = resolve_targets(timeline, selection or StillSelection())
    source_fp = fingerprint_file(path)
    plan = StillsPlan(
        production_id=production_id,
        production_title=production_title,
        production_sha256=canonical_sha256(payload),
        production_path=str(path),
        source_file_sha256=source_fp.sha256,
        source_file_size=source_fp.size_bytes,
        composition=composition,
        image_format=fmt,
        fps=timeline.fps,
        width=timeline.width,
        height=timeline.height,
        total_frames=timeline.duration_in_frames,
        targets=targets,
        production_payload=payload,
        identity_version=STILLS_IDENTITY_VERSION,
    )
    return PreparedProduction(payload=payload, source_fingerprint=source_fp, plan=plan)


def plan_stills(
    production_path: Path,
    *,
    selection: StillSelection | None = None,
    composition: str = "StudioPreview",
    image_format: str = "png",
) -> StillsPlan:
    return prepare_production(
        production_path,
        selection=selection,
        composition=composition,
        image_format=image_format,
    ).plan


def safe_slug(value: str, fallback: str) -> str:
    slug = re.sub(r"[^a-z0-9_-]+", "-", value.lower()).strip("-_")
    return slug or fallback


def output_extension(image_format: StillImageFormat) -> str:
    if image_format == "jpeg":
        return "jpg"
    return image_format


def materialize_jobs(
    plan: StillsPlan, toolchain: ToolchainFingerprint
) -> tuple[StillJob, ...]:
    jobs: list[StillJob] = []
    extension = output_extension(plan.image_format)
    for target in plan.targets:
        identity = build_still_identity(plan, target, toolchain)
        digest = still_cache_key_for_identity(identity)
        job_id = digest[:16]
        slug = safe_slug(target.shot_id, f"shot-{target.shot_index:02d}")
        relative = (
            f"stills/shot-{target.shot_index:02d}-{slug}/"
            f"frame-{target.frame:06d}-{job_id}.{extension}"
        )
        jobs.append(
            StillJob(
                job_id=job_id,
                input_digest=digest,
                frame=target.frame,
                shot_id=target.shot_id,
                shot_index=target.shot_index,
                template_id=target.template_id,
                local_frame=target.local_frame,
                relative_output=relative,
                expected_width=target.expected_width,
                expected_height=target.expected_height,
                image_format=plan.image_format,
                identity_version=STILLS_IDENTITY_VERSION,
                identity_mode=identity.mode,
                still_identity_sha256=identity.still_identity_sha256,
                shot_identity_sha256=identity.shot_identity_sha256,
                dependency_identity_sha256=identity.dependency_identity_sha256,
            )
        )
    return tuple(
        sorted(
            jobs,
            key=lambda job: (job.frame, job.shot_index, job.job_id),
        )
    )
