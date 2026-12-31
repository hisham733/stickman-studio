"""Subprocess bridge to the one-browser Stage 3 batch still helper."""

from __future__ import annotations

import json
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

from ...utils.files import atomic_write_json
from ...utils.subprocess import CommandResult, ProcessRunner
from .models import StillJob, StillsConfig, StillsPlan

BATCH_RESULT_PREFIX = "BATCH_STILLS_RESULT="
REPO_ROOT = Path(__file__).resolve().parents[4]
DEFAULT_BATCH_HELPER = REPO_ROOT / "remotion-entry" / "scripts" / "batch-stills.cjs"

BatchOutcomeStatus = Literal["rendered", "failed", "cancelled"]


class BatchRendererPrerequisiteError(RuntimeError):
    """The opt-in batch helper or its prerequisites are missing."""


@dataclass(frozen=True)
class BatchJobOutcome:
    job_id: str
    status: BatchOutcomeStatus
    error: str | None = None
    elapsed_ms: float | None = None


@dataclass(frozen=True)
class BatchRenderOutcome:
    command: tuple[str, ...]
    result: CommandResult | None
    status: Literal["ok", "timeout", "cancelled", "nonzero", "missing", "invalid"]
    error: str | None
    outcomes: dict[str, BatchJobOutcome] = field(default_factory=dict)
    metrics: dict[str, Any] = field(default_factory=dict)


def _empty_metrics() -> dict[str, Any]:
    return {
        "bundle_cache_hit": False,
        "bundle_cache_reason": None,
        "bundle_lookup_ms": 0.0,
        "bundle_verification_ms": 0.0,
        "bundle_build_ms": 0.0,
        "browser_launch_count": 0,
        "gl_renderer": None,
        "browser_startup_ms": 0.0,
        "composition_selection_count": 0,
        "composition_selection_ms": 0.0,
        "composition_selection_reuse_count": 0,
        "total_requested_frames": 0,
        "rendered_frames": 0,
        "reused_frames": 0,
        "failed_frames": 0,
        "cancelled_frames": 0,
        "cleanup_ms": 0.0,
        "cache_bytes_read": 0,
        "cache_bytes_written": 0,
        "total_ms": 0.0,
        "measured": True,
        "estimated_savings_ms": None,
    }


class BatchStillRenderer:
    """Invokes the Node batch helper with one compatible batch at a time."""

    def __init__(self, config: StillsConfig) -> None:
        self.config = config

    @property
    def helper_script(self) -> Path:
        if self.config.batch_helper_script is not None:
            return Path(self.config.batch_helper_script).expanduser().resolve()
        return DEFAULT_BATCH_HELPER.resolve()

    def validate_prerequisites(self) -> None:
        script = self.helper_script
        if not script.is_file():
            raise BatchRendererPrerequisiteError(
                f"Stage 3 batch helper script not found: {script}"
            )
        entry_root = Path(self.config.remotion_entry_root)
        if not entry_root.is_dir():
            raise BatchRendererPrerequisiteError(
                f"Remotion entry root is not a directory: {entry_root}"
            )

    def build_input_payload(
        self,
        jobs: tuple[StillJob, ...],
        plan: StillsPlan,
        *,
        props_path: Path,
        output_paths: dict[str, Path],
        frame_concurrency: int,
    ) -> dict[str, Any]:
        entry_root = Path(self.config.remotion_entry_root).expanduser().resolve()
        payload: dict[str, Any] = {
            "entry_point": str(Path(self.config.remotion_entry).expanduser().resolve()),
            "root_dir": str(entry_root),
            "entry_root": str(entry_root),
            "composition_id": plan.composition,
            "props_path": str(Path(props_path).resolve()),
            "browser_executable": (
                str(Path(self.config.browser_executable).expanduser().resolve())
                if self.config.browser_executable is not None
                else None
            ),
            "frame_concurrency": max(1, int(frame_concurrency)),
            "disable_cache": bool(self.config.disable_bundle_cache),
            "bundle_cache_dir": (
                str(Path(self.config.bundle_cache_dir).expanduser().resolve())
                if self.config.bundle_cache_dir is not None
                else None
            ),
            "jobs": [
                {
                    "job_id": job.job_id,
                    "frame": job.frame,
                    "output_path": str(Path(output_paths[job.job_id]).resolve()),
                    "image_format": job.image_format,
                    "expected_width": job.expected_width,
                    "expected_height": job.expected_height,
                }
                for job in jobs
            ],
        }
        if self.config.graphics_output_policy == "gpu_native":
            payload["chromium_options"] = {"gl": "angle"}
        if "bundle_cache_dir" in payload and payload["bundle_cache_dir"] is None:
            del payload["bundle_cache_dir"]
        return payload

    def execute_batch(
        self,
        jobs: tuple[StillJob, ...],
        plan: StillsPlan,
        *,
        props_path: Path,
        output_paths: dict[str, Path],
        input_path: Path,
        runner: ProcessRunner,
        cancel_event: threading.Event,
        frame_concurrency: int = 1,
        timeout_seconds: float | None = None,
    ) -> BatchRenderOutcome:
        payload = self.build_input_payload(
            jobs,
            plan,
            props_path=props_path,
            output_paths=output_paths,
            frame_concurrency=frame_concurrency,
        )
        atomic_write_json(input_path, payload)
        command = [
            self.config.node_binary,
            str(self.helper_script),
            f"--input={input_path}",
        ]
        if cancel_event.is_set():
            runner.cancel()
        active_timeout = (
            timeout_seconds if timeout_seconds is not None else self.config.timeout_seconds
        )
        result = runner.run(
            command,
            cwd=Path(self.config.remotion_entry_root),
            timeout=active_timeout,
        )
        if result.cancelled or cancel_event.is_set():
            return self._all_outcome(
                jobs,
                command=command,
                result=result,
                status="cancelled",
                error="batch still render was cancelled",
            )
        if result.timed_out:
            return self._all_outcome(
                jobs,
                command=command,
                result=result,
                status="timeout",
                error=f"batch still render timed out after {active_timeout:.3f}s",
            )
        parsed = self._parse_report(result.stdout or "")
        if parsed is None:
            detail = (result.stderr or result.stdout or "").strip()[-500:]
            return self._all_outcome(
                jobs,
                command=command,
                result=result,
                status="invalid" if result.returncode == 0 else "nonzero",
                error=(
                    "batch still helper returned no structured result"
                    + (f": {detail}" if detail else "")
                ),
            )
        raw_metrics = parsed.get("metrics")
        metrics = _empty_metrics()
        if isinstance(raw_metrics, dict):
            allowed_metric_types = (int, float, bool, str, type(None))
            for key in list(metrics.keys()):
                if key in raw_metrics and isinstance(raw_metrics[key], allowed_metric_types):
                    metrics[key] = raw_metrics[key]
        raw_jobs = parsed.get("jobs")
        outcomes: dict[str, BatchJobOutcome] = {}
        by_id: dict[str, dict[str, Any]] = {}
        if isinstance(raw_jobs, list):
            for item in raw_jobs:
                if isinstance(item, dict) and isinstance(item.get("job_id"), str):
                    by_id[item["job_id"]] = item
        for job in jobs:
            item = by_id.get(job.job_id)
            if item is None:
                outcomes[job.job_id] = BatchJobOutcome(
                    job_id=job.job_id,
                    status="failed",
                    error="batch helper did not report a result for this job",
                )
                continue
            raw_status = str(item.get("status") or "failed")
            outcome_status: BatchOutcomeStatus
            if raw_status == "rendered":
                outcome_status = "rendered"
            elif raw_status == "cancelled":
                outcome_status = "cancelled"
            else:
                outcome_status = "failed"
            elapsed = item.get("elapsed_ms")
            outcomes[job.job_id] = BatchJobOutcome(
                job_id=job.job_id,
                status=outcome_status,
                error=str(item.get("error")) if item.get("error") else None,
                elapsed_ms=float(elapsed) if isinstance(elapsed, (int, float)) else None,
            )
        has_failure = any(item.status == "failed" for item in outcomes.values())
        has_cancel = any(item.status == "cancelled" for item in outcomes.values())
        overall_status: Literal[
            "ok", "timeout", "cancelled", "nonzero", "missing", "invalid"
        ]
        if has_cancel and not any(item.status == "rendered" for item in outcomes.values()):
            overall_status = "cancelled"
            error = "batch still render was cancelled"
        elif has_failure or has_cancel:
            overall_status = "nonzero"
            error = "one or more batch still jobs failed"
        else:
            overall_status = "ok"
            error = None
        return BatchRenderOutcome(
            command=tuple(command),
            result=result,
            status=overall_status,
            error=error,
            outcomes=outcomes,
            metrics=metrics,
        )

    def _all_outcome(
        self,
        jobs: tuple[StillJob, ...],
        *,
        command: list[str],
        result: CommandResult,
        status: Literal["timeout", "cancelled", "nonzero", "missing", "invalid"],
        error: str,
    ) -> BatchRenderOutcome:
        job_status: BatchOutcomeStatus = (
            "cancelled" if status == "cancelled" else "failed"
        )
        return BatchRenderOutcome(
            command=tuple(command),
            result=result,
            status=status,
            error=error,
            outcomes={
                job.job_id: BatchJobOutcome(
                    job_id=job.job_id,
                    status=job_status,
                    error=error,
                )
                for job in jobs
            },
            metrics=_empty_metrics(),
        )

    @staticmethod
    def _parse_report(stdout: str) -> dict[str, Any] | None:
        for line in reversed(stdout.splitlines()):
            stripped = line.strip()
            if not stripped.startswith(BATCH_RESULT_PREFIX):
                continue
            try:
                parsed = json.loads(stripped[len(BATCH_RESULT_PREFIX) :])
            except json.JSONDecodeError:
                return None
            return parsed if isinstance(parsed, dict) else None
        return None


def elapsed_seconds(started: float) -> float:
    return round(max(0.0, time.monotonic() - started), 6)
