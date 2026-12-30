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

APPROVAL_SUBJECT_VERSION = "2.0"
APPROVAL_POLICY_VERSION = "stage4-review-approval-v2"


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


def logical_still_key_v2(snapshot: Stage3RunSnapshot, record: Stage3StillRecord) -> str:
    return canonical_sha256(
        {
            "subject_version": APPROVAL_SUBJECT_VERSION,
            "logical_subject": "shot_local",
            "production_id": snapshot.project_id,
            "composition": snapshot.composition,
            "image_format": snapshot.image_format,
            "shot_id": record.shot_id,
            "local_frame": record.local_frame,
        }
    )


def supports_v2_subject(record: Stage3StillRecord) -> bool:
    return bool(
        record.identity_version
        and record.still_identity_sha256
        and record.shot_identity_sha256
        and record.dependency_identity_sha256
        and record.output_sha256
    )


def approval_subject_identity(
    snapshot: Stage3RunSnapshot, record: Stage3StillRecord
) -> dict[str, Any]:
    return {
        "subject_version": APPROVAL_SUBJECT_VERSION,
        "approval_policy_version": APPROVAL_POLICY_VERSION,
        "production_id": snapshot.project_id,
        "composition": snapshot.composition,
        "image_format": snapshot.image_format,
        "shot_id": record.shot_id,
        "local_frame": record.local_frame,
        "template_id": record.template_id,
        "expected_width": record.expected_width,
        "expected_height": record.expected_height,
        "output_sha256": record.output_sha256,
        "identity_version": record.identity_version,
        "still_identity_sha256": record.still_identity_sha256,
        "shot_identity_sha256": record.shot_identity_sha256,
        "dependency_identity_sha256": record.dependency_identity_sha256,
        "review_scope": "stage4_still_review",
    }


def approval_subject_v2_sha256(
    snapshot: Stage3RunSnapshot, record: Stage3StillRecord
) -> str:
    return canonical_sha256(
        {
            "subject_version": APPROVAL_SUBJECT_VERSION,
            "subject": approval_subject_identity(snapshot, record),
        }
    )


@dataclass(frozen=True)
class _Subject:
    version: str
    key: str
    logical_key: str
    identity: dict[str, Any] | None = None


def _subject_for(snapshot: Stage3RunSnapshot, record: Stage3StillRecord) -> _Subject:
    if supports_v2_subject(record):
        return _Subject(
            version=APPROVAL_SUBJECT_VERSION,
            key=approval_subject_v2_sha256(snapshot, record),
            logical_key=logical_still_key_v2(snapshot, record),
            identity=approval_subject_identity(snapshot, record),
        )
    return _Subject(
        version="1.0",
        key=approval_subject_sha256(snapshot, record),
        logical_key=logical_still_key(snapshot, record),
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
        subject = _subject_for(snapshot, record)
        approval_key = subject.key
        logical_key = subject.logical_key
        if not record.source_valid:
            return ResolvedApproval(
                state="unavailable",
                approval_key=approval_key,
                logical_key=logical_key,
            )
        exact = self.entries.get(approval_key)
        if exact is not None:
            identity_ok = True
            if subject.version == APPROVAL_SUBJECT_VERSION:
                identity_ok = (
                    exact.subject_version == APPROVAL_SUBJECT_VERSION
                    and exact.subject_identity == subject.identity
                )
            else:
                identity_ok = entry_is_legacy_identity(exact, snapshot, record)
            if (
                identity_ok
                and exact.production_sha256 == snapshot.production_sha256
                and exact.source_file_sha256
                and exact.source_file_sha256 != snapshot.source_file_sha256
            ):
                # Same canonical production but a different source-file hash is
                # an inconsistent artefact; never treat it as fresh approval.
                identity_ok = False
            if identity_ok:
                state: ApprovalState = (
                    "approved" if exact.decision == "approved" else "rejected"
                )
                return ResolvedApproval(
                    state=state,
                    approval_key=approval_key,
                    logical_key=logical_key,
                    entry=exact,
                )
        if subject.version == APPROVAL_SUBJECT_VERSION:
            legacy_logical = logical_still_key(snapshot, record)
            has_old_decision = False
            for entry in self.entries.values():
                if entry.subject_version == APPROVAL_SUBJECT_VERSION:
                    if entry.logical_key == logical_key:
                        has_old_decision = True
                        break
                    if (
                        entry.production_id == snapshot.project_id
                        and entry.composition == snapshot.composition
                        and entry.image_format == snapshot.image_format
                        and entry.shot_id == record.shot_id
                    ):
                        has_old_decision = True
                        break
                else:
                    if entry.logical_key == legacy_logical:
                        has_old_decision = True
                        break
                    if (
                        entry.production_id == snapshot.project_id
                        and entry.composition == snapshot.composition
                        and entry.image_format == snapshot.image_format
                        and entry.shot_id == record.shot_id
                    ):
                        has_old_decision = True
                        break
            return ResolvedApproval(
                state="approval_stale" if has_old_decision else "needs_review",
                approval_key=approval_key,
                logical_key=logical_key,
            )
        legacy_logical = logical_still_key(snapshot, record)
        has_old_decision = any(
            entry.logical_key == logical_key or entry.logical_key == legacy_logical
            for entry in self.entries.values()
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
        subject = _subject_for(snapshot, record)
        approval_key = subject.key
        logical_key = subject.logical_key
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
            subject_version=(
                APPROVAL_SUBJECT_VERSION
                if subject.version == APPROVAL_SUBJECT_VERSION
                else None
            ),
            approval_policy_version=(
                APPROVAL_POLICY_VERSION
                if subject.version == APPROVAL_SUBJECT_VERSION
                else None
            ),
            subject_identity=(
                dict(subject.identity) if subject.identity is not None else None
            ),
            shot_identity_sha256=(
                record.shot_identity_sha256
                if subject.version == APPROVAL_SUBJECT_VERSION
                else None
            ),
            dependency_identity_sha256=(
                record.dependency_identity_sha256
                if subject.version == APPROVAL_SUBJECT_VERSION
                else None
            ),
            still_identity_sha256=(
                record.still_identity_sha256
                if subject.version == APPROVAL_SUBJECT_VERSION
                else None
            ),
        )
        self.entries[approval_key] = entry
        history_entry: dict[str, Any] = {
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
        if subject.version == APPROVAL_SUBJECT_VERSION:
            history_entry["subject_version"] = APPROVAL_SUBJECT_VERSION
            history_entry["approval_policy_version"] = APPROVAL_POLICY_VERSION
        self.history.append(history_entry)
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
        subject = _subject_for(snapshot, record)
        approval_key = subject.key
        logical_key = subject.logical_key
        removed = self.entries.pop(approval_key, None) is not None
        history_entry: dict[str, Any] = {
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
        if subject.version == APPROVAL_SUBJECT_VERSION:
            history_entry["subject_version"] = APPROVAL_SUBJECT_VERSION
            history_entry["approval_policy_version"] = APPROVAL_POLICY_VERSION
        self.history.append(history_entry)
        return removed


def entry_is_legacy_identity(
    entry: ReviewLedgerEntry,
    snapshot: Stage3RunSnapshot,
    record: Stage3StillRecord,
) -> bool:
    return (
        entry.subject_version is None
        and entry.production_id == snapshot.project_id
        and entry.production_sha256 == snapshot.production_sha256
        and entry.source_file_sha256 == snapshot.source_file_sha256
        and entry.composition == snapshot.composition
        and entry.image_format == snapshot.image_format
        and entry.job_id == record.job_id
        and entry.input_digest == record.input_digest
        and entry.frame == record.frame
        and entry.shot_id == record.shot_id
        and entry.shot_index == record.shot_index
        and entry.template_id == record.template_id
        and entry.local_frame == record.local_frame
        and entry.expected_width == record.expected_width
        and entry.expected_height == record.expected_height
        and entry.output_sha256 == (record.output_sha256 or "")
    )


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
