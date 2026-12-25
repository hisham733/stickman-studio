"""Structured run timing journals and human-readable reports."""

from __future__ import annotations

import json
import re
import threading
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from types import TracebackType
from typing import Any, Literal

from ..utils.files import atomic_write_json, atomic_write_text, ensure_dir

StageStatus = Literal["ok", "failed", "cancelled"]
RunStatus = Literal["running", "ok", "failed"]

_BEARER_RE = re.compile(r"(?i)\bBearer\s+[A-Za-z0-9._~+/=-]{8,}")
_ASSIGNMENT_RE = re.compile(
    r"(?i)\b(api[_-]?key|secret|token|password|passwd|credential|authorization)"
    r"\b(\s*[:=]\s*)(['\"]?)[^\s,;,'\"]+"
)
_TOKEN_RE = re.compile(
    r"\b(?:sk-[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9]{10,}|"
    r"xox[baprs]-[A-Za-z0-9-]{8,}|AKIA[0-9A-Z]{12,}|AIza[0-9A-Za-z_-]{16,})\b"
)
_SENSITIVE_KEY_RE = re.compile(
    r"(?i)(api[_-]?key|secret|token|password|passwd|credential|authorization|private[_-]?key)"
)


def _utc_now() -> str:
    return datetime.now(UTC).isoformat(timespec="milliseconds")


def redact_text(value: str) -> str:
    redacted = _BEARER_RE.sub("Bearer [REDACTED]", value)
    redacted = _ASSIGNMENT_RE.sub(
        lambda match: f"{match.group(1)}{match.group(2)}{match.group(3)}[REDACTED]",
        redacted,
    )
    redacted = _TOKEN_RE.sub("[REDACTED]", redacted)
    if len(redacted) > 4000:
        return redacted[:4000] + "...[truncated]"
    return redacted


def _sanitize_metadata(value: Any) -> Any:
    if isinstance(value, dict):
        sanitized: dict[str, Any] = {}
        for raw_key, raw_value in value.items():
            key = str(raw_key)
            if _SENSITIVE_KEY_RE.search(key) or key.lower() in {"env", "environment"}:
                sanitized[key] = "[REDACTED]"
            else:
                sanitized[key] = _sanitize_metadata(raw_value)
        return sanitized
    if isinstance(value, (list, tuple)):
        return [_sanitize_metadata(item) for item in value]
    if isinstance(value, str):
        return redact_text(value)
    if value is None or isinstance(value, (bool, int, float)):
        return value
    return redact_text(str(value))


@dataclass
class StageSpan:
    stage: str
    attempt: int | None
    started_at: str
    timed_out: bool = False
    cancelled: bool = False
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class StageRecord:
    stage: str
    attempt: int | None
    status: StageStatus
    started_at: str
    ended_at: str
    elapsed_seconds: float
    timed_out: bool
    cancelled: bool
    error_type: str | None
    error: str | None
    metadata: dict[str, Any]

    def as_dict(self) -> dict[str, Any]:
        return {
            "stage": self.stage,
            "attempt": self.attempt,
            "status": self.status,
            "started_at": self.started_at,
            "ended_at": self.ended_at,
            "elapsed_seconds": self.elapsed_seconds,
            "timed_out": self.timed_out,
            "cancelled": self.cancelled,
            "error_type": self.error_type,
            "error": self.error,
            "metadata": self.metadata,
        }


class RunJournal:
    """Records stage timing and failure details for one production run."""

    def __init__(
        self,
        run_id: str,
        *,
        project_id: str | None = None,
        report_dir: Path | None = None,
        clock: Callable[[], float] = time.monotonic,
        timestamp: Callable[[], str] = _utc_now,
    ) -> None:
        if not run_id.strip():
            raise ValueError("run_id must not be empty")
        self.run_id = run_id
        self.project_id = project_id
        self._report_dir = report_dir
        self._clock = clock
        self._timestamp = timestamp
        self._lock = threading.Lock()
        self._stage_records: list[StageRecord] = []
        self._started_monotonic: float | None = None
        self._started_at: str | None = None
        self._ended_at: str | None = None
        self._elapsed_seconds: float | None = None
        self._status: RunStatus = "running"
        self._error_type: str | None = None
        self._error: str | None = None
        self._finished = False
        self._active_stage_count = 0

    @property
    def stages(self) -> tuple[StageRecord, ...]:
        with self._lock:
            return tuple(self._stage_records)

    def __enter__(self) -> RunJournal:
        with self._lock:
            if self._started_monotonic is not None:
                raise RuntimeError("run journal has already started")
            self._started_at = self._timestamp()
            self._started_monotonic = self._clock()
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> Literal[False]:
        self._finish(exc)
        if self._report_dir is not None:
            self.write_report(self._report_dir)
        return False

    def _finish(self, exc: BaseException | None) -> None:
        with self._lock:
            if self._finished:
                return
            if self._started_monotonic is None:
                raise RuntimeError("run journal has not been started")
            if self._active_stage_count:
                raise RuntimeError("cannot finish a run while stages are active")
            ended_monotonic = self._clock()
            self._ended_at = self._timestamp()
            self._elapsed_seconds = round(
                max(0.0, ended_monotonic - self._started_monotonic), 6
            )
            if exc is not None:
                self._status = "failed"
                self._error_type = type(exc).__name__
                self._error = redact_text(str(exc))
            else:
                self._status = "ok"
            self._finished = True

    @contextmanager
    def stage(
        self,
        name: str,
        *,
        attempt: int | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> Iterator[StageSpan]:
        if not name.strip():
            raise ValueError("stage name must not be empty")
        if attempt is not None and attempt < 1:
            raise ValueError("stage attempt must be >= 1")
        with self._lock:
            if self._started_monotonic is None:
                raise RuntimeError("run journal has not been started")
            if self._finished:
                raise RuntimeError("run journal has already finished")
            self._active_stage_count += 1
        started_monotonic = self._clock()
        started_at = self._timestamp()
        span = StageSpan(
            stage=name,
            attempt=attempt,
            started_at=started_at,
            metadata=dict(metadata or {}),
        )
        error_type: str | None = None
        error: str | None = None
        try:
            yield span
        except BaseException as exc:
            error_type = type(exc).__name__
            error = redact_text(str(exc))
            raise
        finally:
            ended_monotonic = self._clock()
            ended_at = self._timestamp()
            elapsed = round(max(0.0, ended_monotonic - started_monotonic), 6)
            status: StageStatus = "ok"
            if span.cancelled:
                status = "cancelled"
            elif span.timed_out or error_type is not None:
                status = "failed"
            record = StageRecord(
                stage=span.stage,
                attempt=span.attempt,
                status=status,
                started_at=span.started_at,
                ended_at=ended_at,
                elapsed_seconds=elapsed,
                timed_out=span.timed_out,
                cancelled=span.cancelled,
                error_type=error_type,
                error=error,
                metadata=_sanitize_metadata(span.metadata),
            )
            with self._lock:
                self._stage_records.append(record)
                self._active_stage_count -= 1

    def report(self) -> dict[str, Any]:
        if not self._finished:
            raise RuntimeError("run journal has not finished")
        stage_records = [
            record.as_dict()
            for record in sorted(
                self.stages,
                key=lambda item: (item.as_dict()["started_at"], item.as_dict()["stage"]),
            )
        ]
        retries = sum(
            1 for record in self.stages if record.attempt is not None and record.attempt > 1
        )
        return {
            "schema_version": "1.0",
            "run_id": self.run_id,
            "project_id": self.project_id,
            "status": self._status,
            "started_at": self._started_at,
            "ended_at": self._ended_at,
            "elapsed_seconds": self._elapsed_seconds,
            "error_type": self._error_type,
            "error": self._error,
            "summary": {
                "attempt_count": len(stage_records),
                "retry_count": retries,
                "failed_attempt_count": sum(
                    1 for record in self.stages if record.status == "failed"
                ),
                "cancelled_attempt_count": sum(
                    1 for record in self.stages if record.status == "cancelled"
                ),
                "timed_out_attempt_count": sum(
                    1 for record in self.stages if record.timed_out
                ),
                "total_stage_elapsed_seconds": round(
                    sum(record.elapsed_seconds for record in self.stages), 6
                ),
            },
            "stages": stage_records,
        }

    def write_report(self, directory: Path) -> tuple[Path, Path]:
        payload = self.report()
        ensure_dir(directory)
        json_path = directory / "timing.json"
        markdown_path = directory / "timing.md"
        atomic_write_json(json_path, payload)
        atomic_write_text(markdown_path, _render_markdown(payload))
        return json_path, markdown_path


def _md_cell(value: Any) -> str:
    text = str(value).replace("|", "\\|").replace("\r", " ").replace("\n", " ")
    text = text.replace("`", "\\`")
    if len(text) > 300:
        text = text[:300] + "..."
    return text


def _render_markdown(payload: dict[str, Any]) -> str:
    lines = [
        "# Run Timing Report",
        "",
        f"- Run: `{payload['run_id']}`",
        f"- Project: `{payload['project_id'] if payload['project_id'] is not None else '-'}`",
        f"- Status: **{payload['status']}**",
        f"- Elapsed: **{payload['elapsed_seconds']} s**",
    ]
    if payload.get("error"):
        lines.append(
            f"- Error: `{payload.get('error_type', 'Error')}` — {_md_cell(payload['error'])}"
        )
    summary = payload["summary"]
    lines.extend(
        [
            "",
            "## Summary",
            "",
            f"- Attempts: {summary['attempt_count']}",
            f"- Retries: {summary['retry_count']}",
            f"- Failed attempts: {summary['failed_attempt_count']}",
            f"- Cancelled attempts: {summary['cancelled_attempt_count']}",
            f"- Timed-out attempts: {summary['timed_out_attempt_count']}",
            f"- Total stage time: {summary['total_stage_elapsed_seconds']} s",
            "",
            "## Stages",
            "",
        ]
    )
    if not payload["stages"]:
        lines.append("No stages recorded.")
        return "\n".join(lines) + "\n"
    lines.extend(
        [
            "| Stage | Attempt | Status | Elapsed (s) | Timed out | Cancelled | Details |",
            "|---|---:|---|---:|---|---|---|",
        ]
    )
    for record in payload["stages"]:
        details: list[str] = []
        if record["error_type"]:
            details.append(f"{record['error_type']}: {record['error'] or ''}")
        if record["metadata"]:
            details.append(
                json.dumps(record["metadata"], ensure_ascii=False, sort_keys=True)
            )
        lines.append(
            "| "
            + " | ".join(
                [
                    _md_cell(record["stage"]),
                    _md_cell(
                        record["attempt"] if record["attempt"] is not None else "-"
                    ),
                    _md_cell(record["status"]),
                    _md_cell(record["elapsed_seconds"]),
                    "yes" if record["timed_out"] else "no",
                    "yes" if record["cancelled"] else "no",
                    _md_cell("; ".join(details)),
                ]
            )
            + " |"
        )
    return "\n".join(lines) + "\n"
