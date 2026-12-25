"""Review workflow timing log, separate from contact-sheet generation timing."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, ensure_dir
from .errors import ReviewLedgerError
from .models import REVIEW_SCHEMA_VERSION, ReviewTimingEvent
from .workspace import ReviewWorkspace


def utc_now() -> str:
    return datetime.now(UTC).isoformat(timespec="milliseconds")


def load_timing_events(workspace: ReviewWorkspace) -> list[dict[str, Any]]:
    path = workspace.timing_path
    if not path.is_file():
        return []
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ReviewLedgerError(
            f"review timing log is unreadable: {path}: {exc}",
            code="timing_invalid",
        ) from exc
    if not isinstance(raw, dict) or raw.get("schema_version") != REVIEW_SCHEMA_VERSION:
        raise ReviewLedgerError(
            f"review timing log has an unexpected schema: {path}",
            code="timing_invalid",
        )
    events = raw.get("events")
    if not isinstance(events, list) or not all(isinstance(item, dict) for item in events):
        raise ReviewLedgerError(
            f"review timing log events are invalid: {path}",
            code="timing_invalid",
        )
    return list(events)


def write_timing_events(
    workspace: ReviewWorkspace, events: list[dict[str, Any]]
) -> None:
    ensure_dir(workspace.root)
    atomic_write_json(
        workspace.timing_path,
        {
            "schema_version": REVIEW_SCHEMA_VERSION,
            "events": events,
        },
    )


def append_timing_event(
    workspace: ReviewWorkspace, event: ReviewTimingEvent
) -> None:
    events = load_timing_events(workspace)
    events.append(event.to_dict())
    write_timing_events(workspace, events)


def timing_path_for(root: Path) -> Path:
    return root / "review-timing.json"
