"""Persistent approval ledger for Stage 4 visual review."""

from __future__ import annotations

import fcntl
import json
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, ensure_dir
from ..manifest import canonical_sha256
from .errors import ReviewLedgerError
from .models import (
    REVIEW_SCHEMA_VERSION,
    ApprovalState,
    ReviewDecision,
    ReviewLedgerEntry,
    Stage3RunSnapshot,
    Stage3StillRecord,
)
from .workspace import ReviewWorkspace


def _utc_now() -> str:
    return datetime.now(UTC).isoformat(timespec="milliseconds")


def logical_still_key(snapshot: Stage3RunSnapshot, record: Stage3StillRecord) -> str:
    return canonical_sha256(
        {
            "schema_version": REVIEW_SCHEMA_VERSION,
            "production_id": snapshot.project_id,
            "composition": snapshot.composition,
            "image_format": snapshot.image_format,
            "shot_id": record.shot_id,
            "shot_index": record.shot_index,
            "frame": record.frame,
        }
    )


def approval_subject_sha256(
    snapshot: Stage3RunSnapshot, record: Stage3StillRecord
) -> str:
    return canonical_sha256(
        {
            "schema_version": REVIEW_SCHEMA_VERSION,
            "production_id": snapshot.project_id,
            "production_sha256": snapshot.production_sha256,
            "source_file_sha256": snapshot.source_file_sha256,
            "composition": snapshot.composition,
            "image_format": snapshot.image_format,
            "job_id": record.job_id,
            "input_digest": record.input_digest,
            "frame": record.frame,
            "shot_id": record.shot_id,
            "shot_index": record.shot_index,
            "template_id": record.template_id,
            "local_frame": record.local_frame,
            "expected_width": record.expected_width,
            "expected_height": record.expected_height,
            "output_sha256": record.output_sha256,
        }
    )


@dataclass(frozen=True)
class ResolvedApproval:
    state: ApprovalState
    approval_key: str
    logical_key: str
    entry: ReviewLedgerEntry | None = None


class ReviewLedger:
    def __init__(
        self,
        *,
        entries: dict[str, ReviewLedgerEntry] | None = None,
        history: list[dict[str, Any]] | None = None,
    ) -> None:
        self.entries: dict[str, ReviewLedgerEntry] = dict(entries or {})
        self.history: list[dict[str, Any]] = list(history or [])

    @classmethod
    def load(cls, workspace: ReviewWorkspace) -> ReviewLedger:
        path = workspace.ledger_path
        if not path.is_file():
            return cls()
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise ReviewLedgerError(
                f"review ledger is unreadable: {path}: {exc}", code="ledger_invalid"
            ) from exc
        if not isinstance(raw, dict):
            raise ReviewLedgerError(
                f"review ledger must be a JSON object: {path}", code="ledger_invalid"
            )
        if raw.get("schema_version") != REVIEW_SCHEMA_VERSION:
            raise ReviewLedgerError(
                f"review ledger schema version is not supported: {path}",
                code="ledger_invalid",
            )
        raw_entries = raw.get("entries")
        raw_history = raw.get("history", [])
        if not isinstance(raw_entries, dict):
            raise ReviewLedgerError(
                f"review ledger entries must be an object: {path}", code="ledger_invalid"
            )
        if not isinstance(raw_history, list):
            raise ReviewLedgerError(
                f"review ledger history must be a list: {path}", code="ledger_invalid"
            )
        entries: dict[str, ReviewLedgerEntry] = {}
        for key, value in raw_entries.items():
            if not isinstance(key, str) or not isinstance(value, dict):
                raise ReviewLedgerError(
                    f"review ledger entry is invalid: {key!r}", code="ledger_invalid"
                )
            try:
                entry = ReviewLedgerEntry.from_dict(value)
            except (KeyError, TypeError, ValueError) as exc:
                raise ReviewLedgerError(
                    f"review ledger entry is invalid: {key!r}: {exc}",
                    code="ledger_invalid",
                ) from exc
            if entry.approval_key != key:
                raise ReviewLedgerError(
                    f"review ledger entry key mismatch: {key!r}", code="ledger_invalid"
                )
            entries[key] = entry
        history = [item for item in raw_history if isinstance(item, dict)]
        if len(history) != len(raw_history):
            raise ReviewLedgerError(
                f"review ledger history contains a non-object item: {path}",
                code="ledger_invalid",
            )
        return cls(entries=entries, history=history)

    def save(self, workspace: ReviewWorkspace) -> None:
        ensure_dir(workspace.root)
        atomic_write_json(
            workspace.ledger_path,
            {
                "schema_version": REVIEW_SCHEMA_VERSION,
                "entries": {
                    key: entry.to_dict() for key, entry in sorted(self.entries.items())
                },
                "history": self.history,
            },
        )

    def resolve(
        self, snapshot: Stage3RunSnapshot, record: Stage3StillRecord
    ) -> ResolvedApproval:
        approval_key = approval_subject_sha256(snapshot, record)
        logical_key = logical_still_key(snapshot, record)
        if not record.source_valid:
            return ResolvedApproval(
                state="unavailable",
                approval_key=approval_key,
                logical_key=logical_key,
            )
        exact = self.entries.get(approval_key)
        if exact is not None:
            state: ApprovalState = (
                "approved" if exact.decision == "approved" else "rejected"
            )
            return ResolvedApproval(
                state=state,
                approval_key=approval_key,
                logical_key=logical_key,
                entry=exact,
            )
        has_old_decision = any(
            entry.logical_key == logical_key for entry in self.entries.values()
        )
        return ResolvedApproval(
            state="approval_stale" if has_old_decision else "needs_review",
            approval_key=approval_key,
            logical_key=logical_key,
        )

    def add_decision(
        self,
        snapshot: Stage3RunSnapshot,
        record: Stage3StillRecord,
        decision: ReviewDecision,
        *,
        note: str | None,
        reviewer: str | None,
        elapsed_seconds: float,
    ) -> ReviewLedgerEntry:
        approval_key = approval_subject_sha256(snapshot, record)
        logical_key = logical_still_key(snapshot, record)
        entry = ReviewLedgerEntry(
            approval_key=approval_key,
            logical_key=logical_key,
            decision=decision,
            job_id=record.job_id,
            production_id=snapshot.project_id,
            production_sha256=snapshot.production_sha256,
            source_file_sha256=snapshot.source_file_sha256,
            composition=snapshot.composition,
            image_format=snapshot.image_format,
            frame=record.frame,
            shot_id=record.shot_id,
            shot_index=record.shot_index,
            template_id=record.template_id,
            local_frame=record.local_frame,
            expected_width=record.expected_width,
            expected_height=record.expected_height,
            input_digest=record.input_digest,
            output_sha256=record.output_sha256 or "",
            note=note,
            reviewer=reviewer,
            run_id=snapshot.run_id,
            reviewed_at=_utc_now(),
            review_elapsed_seconds=round(max(0.0, elapsed_seconds), 6),
        )
        self.entries[approval_key] = entry
        self.history.append(
            {
                "action": "approve" if decision == "approved" else "reject",
                "decision": decision,
                "approval_key": approval_key,
                "logical_key": logical_key,
                "job_id": record.job_id,
                "run_id": snapshot.run_id,
                "note": note,
                "reviewer": reviewer,
                "recorded_at": entry.reviewed_at,
                "action_elapsed_seconds": entry.review_elapsed_seconds,
            }
        )
        return entry

    def clear_decision(
        self,
        snapshot: Stage3RunSnapshot,
        record: Stage3StillRecord,
        *,
        note: str | None,
        reviewer: str | None,
        elapsed_seconds: float,
    ) -> bool:
        approval_key = approval_subject_sha256(snapshot, record)
        logical_key = logical_still_key(snapshot, record)
        removed = self.entries.pop(approval_key, None) is not None
        self.history.append(
            {
                "action": "clear",
                "decision": None,
                "approval_key": approval_key,
                "logical_key": logical_key,
                "job_id": record.job_id,
                "run_id": snapshot.run_id,
                "note": note,
                "reviewer": reviewer,
                "recorded_at": _utc_now(),
                "action_elapsed_seconds": round(max(0.0, elapsed_seconds), 6),
            }
        )
        return removed


@contextmanager
def ledger_lock(workspace: ReviewWorkspace) -> Iterator[None]:
    ensure_dir(workspace.root)
    with workspace.ledger_lock_path.open("a+", encoding="utf-8") as handle:
        fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(handle.fileno(), fcntl.LOCK_UN)


def load_ledger(workspace: ReviewWorkspace) -> ReviewLedger:
    return ReviewLedger.load(workspace)


def ledger_path_for(root: Path) -> Path:
    return root / "review-ledger.json"
