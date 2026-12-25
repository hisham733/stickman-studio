"""Non-overlapping Stage 6 timing aggregation and prerequisite references."""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Any

from ...utils.files import sha256_file
from .models import ProductionRequest, ProductionTimingReport


def _parse_iso(value: Any) -> datetime | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        return datetime.fromisoformat(value)
    except ValueError:
        return None


def _seconds_from_payload(payload: dict[str, Any]) -> float | None:
    for key in ("elapsed_seconds", "seconds", "total_seconds", "duration_seconds"):
        value = payload.get(key)
        if isinstance(value, (int, float)) and not isinstance(value, bool) and value >= 0:
            return round(float(value), 6)
    return None


def build_timing_report(
    journal_payload: dict[str, Any],
    request: ProductionRequest,
    *,
    prerequisite_timing_paths: tuple[Path, ...] = (),
) -> ProductionTimingReport:
    stage6_seconds = float(journal_payload.get("elapsed_seconds") or 0.0)
    stage6_start = _parse_iso(journal_payload.get("started_at"))
    stage6_end = _parse_iso(journal_payload.get("ended_at"))
    stages = tuple(
        {
            "stage": item.get("stage"),
            "status": item.get("status"),
            "elapsed_seconds": item.get("elapsed_seconds"),
            "started_at": item.get("started_at"),
            "ended_at": item.get("ended_at"),
            "metadata": item.get("metadata", {}),
        }
        for item in journal_payload.get("stages", [])
        if isinstance(item, dict)
    )
    refs: list[dict[str, Any]] = []
    included_prereq_seconds = 0.0
    for supplied in prerequisite_timing_paths:
        path = Path(supplied).expanduser().resolve()
        if not path.is_file():
            refs.append(
                {
                    "source_path": str(path),
                    "measured": False,
                    "seconds": None,
                    "included_in_total": False,
                    "reason": "file missing",
                }
            )
            continue
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            refs.append(
                {
                    "source_path": str(path),
                    "measured": False,
                    "seconds": None,
                    "included_in_total": False,
                    "reason": f"unreadable: {exc}",
                }
            )
            continue
        payload = raw if isinstance(raw, dict) else {}
        seconds = _seconds_from_payload(payload)
        start = _parse_iso(payload.get("started_at"))
        end = _parse_iso(payload.get("ended_at"))
        overlap_flag = False
        if stage6_start and stage6_end and start and end:
            overlap_flag = start < stage6_end and stage6_start < end
        measured = seconds is not None
        include = measured and not overlap_flag
        if include:
            included_prereq_seconds += seconds or 0.0
        refs.append(
            {
                "source_path": str(path),
                "sha256": sha256_file(path),
                "scope": payload.get("scope") or payload.get("run_id"),
                "started_at": payload.get("started_at"),
                "ended_at": payload.get("ended_at"),
                "seconds": seconds,
                "measured": measured,
                "overlap_with_stage6": overlap_flag,
                "included_in_total": include,
                "reason": None
                if include
                else ("overlap with Stage 6" if overlap_flag else "no measured seconds"),
            }
        )
    human_authoring = request.authoring_seconds
    human_review = request.review_seconds
    human_measured = human_authoring is not None or human_review is not None
    automated = round(stage6_seconds + included_prereq_seconds, 6)
    notes: list[str] = []
    overlapping_refs = [ref for ref in refs if ref.get("overlap_with_stage6")]
    if overlapping_refs:
        notes.append(
            f"excluded {len(overlapping_refs)} prerequisite timing reference(s) overlapping Stage 6"
        )
    total = request.workflow_total_seconds
    if total is None and human_measured:
        total = automated + (human_authoring or 0.0) + (human_review or 0.0)
    if total is not None:
        notes.append("total is sum of measured automated + explicitly supplied human phases")
    else:
        notes.append(
            "total production time not reported: explicit human authoring/review timing absent"
        )
    return ProductionTimingReport(
        stage6_seconds=round(stage6_seconds, 6),
        stage6_stages=stages,
        prerequisite_references=tuple(refs),
        human_authoring_seconds=human_authoring,
        human_review_seconds=human_review,
        human_measured=human_measured,
        automated_processing_seconds=automated,
        total_production_seconds=total,
        notes=tuple(notes),
    )
