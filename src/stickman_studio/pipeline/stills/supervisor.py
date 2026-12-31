"""Stage 3 batch stills supervisor: planning, bounded concurrency, cache, reports."""

from __future__ import annotations

import shutil
import threading
import time
import uuid
from concurrent.futures import Future, ThreadPoolExecutor, as_completed
from dataclasses import dataclass, replace
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, sha256_file
from ...utils.subprocess import ProcessRunner
from ..journal import RunJournal, redact_text
from ..manifest import (
    ExecutionManifest,
    fingerprint_file,
    validate_manifest,
    write_manifest,
)
from ..production.concurrency import (
    build_render_descriptor,
    decision_is_render,
    decision_selected_concurrency,
    select_concurrency,
)
from ..production.errors import ThermalError
from ..production.thermal import (
    ThermalSettings,
    ThermalWatcher,
    disabled_thermal_report,
)
from .batch_renderer import (
    BatchRendererPrerequisiteError,
    BatchRenderOutcome,
    BatchStillRenderer,
)
from .cache import CacheLookupResult, CacheStoreResult, StillsCache
from .identity import (
    build_identity_coverage,
    build_still_identity,
    compare_still_identities,
    load_identity_index,
    save_identity_index,
)
from .models import (
    STILLS_IDENTITY_VERSION,
    STILLS_SCHEMA_VERSION,
    AttemptRecord,
    BatchStillsReport,
    BatchStillsRequest,
    JobResult,
    JobStatus,
    RunStatus,
    StillJob,
    StillsConfig,
    StillsPlan,
)
from .planner import (
    PreparedProduction,
    materialize_jobs,
    prepare_production,
)
from .renderer import (
    ImageValidationError,
    RemotionStillRenderer,
    RenderAttemptResult,
    validate_still_image,
)
from .reports import write_stills_report
from .toolchain import (
    ensure_image_format_supported,
    inspect_toolchain,
    probe_still_image_formats,
)
from .workspace import (
    OutputConflictError,
    RunWorkspace,
    StaleInputError,
    WorkspaceError,
    resolve_cache_dir,
)


class StillsSupervisorError(RuntimeError):
    """Fatal preflight, manifest, or supervision error."""

    code = "supervisor_error"

    def __init__(
        self,
        message: str,
        *,
        code: str | None = None,
        thermal_report: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        if code is not None:
            self.code = code
        self.thermal_report = thermal_report


class RenderAttemptError(RuntimeError):
    """Internal marker used to record a failed attempt in the timing journal."""


@dataclass(frozen=True)
class _ExecutionOutcome:
    record: AttemptRecord
    render: RenderAttemptResult | None
    temp_path: Path


_SUCCESS_STATUSES = frozenset({"succeeded", "cache_hit", "adopted_existing"})
_RECEIPT_STATUSES = frozenset(
    {"succeeded", "cache_hit", "adopted_existing", "failed", "cancelled"}
)
_SHA256_CHARS = frozenset("0123456789abcdef")


def _is_sha256_hex(value: object) -> bool:
    return (
        isinstance(value, str)
        and len(value) == 64
        and all(character in _SHA256_CHARS for character in value)
    )


def _utc_now() -> str:
    return datetime.now(UTC).isoformat(timespec="milliseconds")


class StillsSupervisor:
    def __init__(
        self,
        config: StillsConfig,
        request: BatchStillsRequest,
        *,
        project_root: Path | None = None,
        cancel_event: threading.Event | None = None,
    ) -> None:
        self.config = config
        self.request = request
        self.project_root = project_root
        self.external_cancel = cancel_event
        self._internal_cancel = threading.Event()
        self._active_lock = threading.Lock()
        self._active_runners: set[ProcessRunner] = set()
        self._state_lock = threading.Lock()
        self._state_jobs: dict[str, dict[str, Any]] = {}
        self._warnings_lock = threading.Lock()
        self._warnings: list[str] = []
        self._cache_hits_lock = threading.Lock()
        self._cache_hit_job_ids: set[str] = set()
        self._invocation_id = (
            datetime.now(UTC).strftime("%Y%m%dT%H%M%S") + "-" + uuid.uuid4().hex[:8]
        )
        self._workspace: RunWorkspace | None = None
        self._plan: StillsPlan | None = None
        self._toolchain: Any = None
        self._thermal_watcher: ThermalWatcher | None = None
        self._thermal_report: dict[str, Any] | None = None
        self._thermal_aborted = False
        self._thermal_abort_payload: dict[str, Any] | None = None
        self._cache_reason_lock = threading.Lock()
        self._cache_reasons: dict[str, int] = {}
        self._batch_metrics: dict[str, Any] = {}
        self._batch_rounds = 0
        self._batch_path_used = False
        self._metrics_lock = threading.Lock()
        self._lookup_count = 0
        self._lookup_ms = 0.0
        self._verification_ms = 0.0
        self._store_count = 0
        self._store_ms = 0.0
        self._bytes_read = 0
        self._bytes_reused = 0
        self._bytes_written = 0
        self._invalidation_lock = threading.Lock()
        self._job_invalidation_reasons: dict[str, list[str]] = {}
        self._shot_invalidation_reasons: dict[str, set[str]] = {}
        self._previous_stills: dict[str, dict[str, Any]] = {}
        self._identity_payloads: dict[str, dict[str, Any]] = {}
        self._removed_shots: list[str] = []
        self._removed_still_keys: list[str] = []

    def cancel(self) -> None:
        self._internal_cancel.set()
        with self._active_lock:
            runners = list(self._active_runners)
        for runner in runners:
            runner.cancel()

    def _on_thermal_abort(self, payload: dict[str, Any]) -> None:
        self._thermal_aborted = True
        self._thermal_abort_payload = payload if isinstance(payload, dict) else None
        self.cancel()

    def _cancelled_message(self, default: str) -> str:
        if self._thermal_aborted:
            detail = None
            if isinstance(self._thermal_abort_payload, dict):
                detail = self._thermal_abort_payload.get("message")
            return "thermal_abort: " + (
                str(detail) if detail else "thermal protection aborted stills"
            )
        return default

    def _is_cancelled(self) -> bool:
        return self._internal_cancel.is_set() or (
            self.external_cancel is not None and self.external_cancel.is_set()
        )

    def _register_runner(self, runner: ProcessRunner) -> None:
        with self._active_lock:
            self._active_runners.add(runner)
        if self._is_cancelled():
            runner.cancel()

    def _unregister_runner(self, runner: ProcessRunner) -> None:
        with self._active_lock:
            self._active_runners.discard(runner)

    def _add_warning(self, message: str) -> None:
        clean = redact_text(message)
        with self._warnings_lock:
            if clean not in self._warnings:
                self._warnings.append(clean)

    def _warnings_snapshot(self) -> tuple[str, ...]:
        with self._warnings_lock:
            return tuple(self._warnings)

    def _mark_cache_hit(self, job_id: str) -> None:
        with self._cache_hits_lock:
            self._cache_hit_job_ids.add(job_id)

    def _cache_hits_count(self) -> int:
        with self._cache_hits_lock:
            return len(self._cache_hit_job_ids)

    def _record_cache_reason(self, lookup: CacheLookupResult) -> None:
        if lookup.hit:
            category = "hit"
        elif "disabled" in lookup.reason.lower():
            category = "disabled"
        elif "marker" in lookup.reason.lower():
            category = "marker_invalid"
        elif "invalid" in lookup.reason.lower():
            category = "invalid_entry"
        elif "unreadable" in lookup.reason.lower():
            category = "unreadable_entry"
        elif "missing" in lookup.reason.lower():
            category = "missing"
        else:
            category = "miss"
        with self._cache_reason_lock:
            self._cache_reasons[category] = self._cache_reasons.get(category, 0) + 1
        with self._metrics_lock:
            self._lookup_count += 1
            self._lookup_ms += float(lookup.lookup_ms)
            self._verification_ms += float(lookup.verification_ms)
            self._bytes_read += int(lookup.bytes_read)
            self._bytes_reused += int(lookup.bytes_reused)

    def _record_cache_store(self, result: CacheStoreResult) -> None:
        with self._metrics_lock:
            self._store_count += 1
            self._store_ms += float(result.store_ms)
            self._bytes_written += int(result.bytes_written)

    def _identity_key(self, shot_id: str, local_frame: int) -> str:
        return f"{shot_id}@{int(local_frame)}"

    def _record_job_invalidation(
        self,
        job: StillJob,
        lookup: CacheLookupResult,
        cache: StillsCache,
    ) -> None:
        if lookup.hit:
            return
        current = self._identity_payloads.get(job.job_id, {})
        key = self._identity_key(job.shot_id, job.local_frame)
        previous_entry = self._previous_stills.get(key)
        if not cache.enabled:
            reasons = ["cache_disabled"]
        elif any(
            marker in lookup.reason.lower()
            for marker in ("invalid", "marker", "unreadable")
        ):
            reasons = ["corrupt_or_invalid_cache_entry"]
        elif previous_entry is not None:
            reasons = compare_still_identities(
                previous_entry.get("identity"), current
            )
            if not reasons:
                reasons = ["cache_entry_missing"]
        else:
            same_shot = next(
                (
                    item
                    for item_key, item in self._previous_stills.items()
                    if item_key.split("@", 1)[0] == job.shot_id
                ),
                None,
            )
            if same_shot is not None:
                reasons = compare_still_identities(
                    same_shot.get("identity"), current
                )
                if not reasons:
                    reasons = ["frame_or_selection_changed"]
            elif self._previous_stills:
                reasons = ["new_still_or_shot"]
            else:
                reasons = ["cold_cache_or_new_still"]
        reason_list = sorted(set(reasons))
        with self._invalidation_lock:
            self._job_invalidation_reasons[job.job_id] = reason_list
            existing = self._shot_invalidation_reasons.setdefault(job.shot_id, set())
            existing.update(reason_list)

    def _merge_batch_metrics(self, metrics: dict[str, Any]) -> None:
        if not isinstance(metrics, dict):
            return
        if not self._batch_metrics:
            self._batch_metrics = dict(metrics)
            return
        additive = {
            "bundle_lookup_ms",
            "bundle_verification_ms",
            "bundle_build_ms",
            "browser_launch_count",
            "browser_startup_ms",
            "composition_selection_count",
            "composition_selection_ms",
            "composition_selection_reuse_count",
            "total_requested_frames",
            "rendered_frames",
            "failed_frames",
            "cancelled_frames",
            "cleanup_ms",
            "cache_bytes_read",
            "cache_bytes_written",
            "total_ms",
        }
        for key, value in metrics.items():
            if key in additive and isinstance(value, (int, float)) and not isinstance(value, bool):
                previous = self._batch_metrics.get(key, 0)
                self._batch_metrics[key] = (
                    previous + value
                    if isinstance(previous, (int, float)) else value
                )
            elif key not in additive:
                self._batch_metrics[key] = value
        if metrics.get("bundle_cache_hit") and not self._batch_metrics.get(
            "bundle_cache_any_hit"
        ):
            self._batch_metrics["bundle_cache_any_hit"] = True

    def _state_entry(
        self, workspace: RunWorkspace, job: StillJob, result: JobResult | None
    ) -> dict[str, Any]:
        if result is None:
            return {
                "status": "pending",
                "job_id": job.job_id,
                "frame": job.frame,
                "shot_id": job.shot_id,
                "shot_index": job.shot_index,
                "output_path": None,
                "output_sha256": None,
                "error": None,
                "attempt_count": 0,
            }
        output_relative: str | None = None
        if result.output_path is not None:
            try:
                output_relative = (
                    Path(result.output_path).relative_to(workspace.run_dir).as_posix()
                )
            except ValueError:
                output_relative = result.output_path
        return {
            "status": result.status,
            "job_id": job.job_id,
            "frame": job.frame,
            "shot_id": job.shot_id,
            "shot_index": job.shot_index,
            "output_path": output_relative,
            "output_sha256": result.output_sha256,
            "error": redirect_error(result.error),
            "attempt_count": len(result.attempts),
        }

    def _write_state_unlocked(
        self,
        workspace: RunWorkspace,
        *,
        status: RunStatus | str,
        counts: dict[str, int] | None = None,
    ) -> None:
        payload: dict[str, Any] = {
            "schema_version": STILLS_SCHEMA_VERSION,
            "run_id": workspace.run_id,
            "invocation_id": self._invocation_id,
            "production_id": workspace.plan.production_id,
            "production_sha256": workspace.plan.production_sha256,
            "status": status,
            "updated_at": _utc_now(),
            "jobs": self._state_jobs,
        }
        if counts is not None:
            payload["counts"] = counts
        workspace.write_state(payload)

    def _initialize_state(
        self,
        workspace: RunWorkspace,
        jobs: tuple[StillJob, ...],
        preexisting: dict[str, JobResult],
    ) -> None:
        with self._state_lock:
            self._state_jobs = {}
            for job in jobs:
                self._state_jobs[job.job_id] = self._state_entry(
                    workspace, job, preexisting.get(job.job_id)
                )
            self._write_state_unlocked(workspace, status="running")

    def _record_state(self, workspace: RunWorkspace, job: StillJob, result: JobResult) -> None:
        with self._state_lock:
            self._state_jobs[job.job_id] = self._state_entry(workspace, job, result)
            try:
                self._write_state_unlocked(workspace, status="running")
            except OSError as exc:
                self._add_warning(f"could not update state file: {exc}")

    def _finalize_state(
        self,
        workspace: RunWorkspace,
        *,
        status: RunStatus,
        counts: dict[str, int],
    ) -> None:
        with self._state_lock:
            try:
                self._write_state_unlocked(workspace, status=status, counts=counts)
            except OSError as exc:
                self._add_warning(f"could not write final state file: {exc}")

    def _preexisting_result(
        self, workspace: RunWorkspace, job: StillJob
    ) -> JobResult | None:
        receipt_path = workspace.receipt_path(job.job_id)
        if not receipt_path.exists():
            return None
        receipt = workspace.read_receipt(job.job_id)
        if receipt is None:
            raise StaleInputError(
                f"existing receipt is unreadable for job {job.job_id}: {receipt_path}",
                code="stale_input",
            )
        if receipt.get("schema_version") != STILLS_SCHEMA_VERSION:
            raise StaleInputError(
                f"receipt schema mismatch for job {job.job_id}",
                code="stale_input",
            )
        if (
            receipt.get("job_id") != job.job_id
            or receipt.get("input_digest") != job.input_digest
        ):
            raise StaleInputError(
                f"receipt does not match planned job {job.job_id}",
                code="stale_input",
            )
        status = receipt.get("status")
        if not isinstance(status, str) or status not in _RECEIPT_STATUSES:
            raise StaleInputError(
                f"receipt has invalid status for job {job.job_id}: {status!r}",
                code="stale_input",
            )
        if status not in _SUCCESS_STATUSES:
            return None
        expected_relative = workspace.output_relative(job)
        output_sha = receipt.get("output_sha256")
        output_size = receipt.get("output_size_bytes")
        if (
            receipt.get("output_path") != expected_relative
            or not _is_sha256_hex(output_sha)
            or isinstance(output_size, bool)
            or not isinstance(output_size, int)
            or output_size < 0
        ):
            raise StaleInputError(
                f"receipt artifact fields are invalid for job {job.job_id}",
                code="stale_input",
            )
        destination = workspace.output_path(job)
        if not destination.exists():
            return None
        if not destination.is_file() or destination.is_symlink():
            return JobResult(
                job=job,
                status="failed",
                attempts=(),
                error=f"output_conflict: existing output is not a regular file: {destination}",
            )
        try:
            current_sha = sha256_file(destination)
            current_size = destination.stat().st_size
        except OSError as exc:
            return JobResult(
                job=job,
                status="failed",
                attempts=(),
                error=f"output_conflict: unable to read existing output: {exc}",
            )
        if current_sha != output_sha or current_size != output_size:
            return JobResult(
                job=job,
                status="failed",
                attempts=(),
                error=(
                    "output_conflict: existing output differs from its receipt; "
                    f"left untouched: {destination}"
                ),
            )
        try:
            validate_still_image(
                destination,
                expected_format=job.image_format,
                expected_width=job.expected_width,
                expected_height=job.expected_height,
            )
        except ImageValidationError as exc:
            return JobResult(
                job=job,
                status="failed",
                attempts=(),
                error=f"output_conflict: existing output is invalid: {exc}",
            )
        return JobResult(
            job=job,
            status="adopted_existing",
            attempts=(),
            output_path=str(destination),
            output_sha256=current_sha,
            output_size_bytes=current_size,
            error=None,
        )

    def _write_success_receipt(
        self,
        workspace: RunWorkspace,
        job: StillJob,
        result: JobResult,
        *,
        cache_key: str | None = None,
    ) -> None:
        if result.output_path is None or result.output_sha256 is None:
            return
        receipt: dict[str, Any] = {
            "schema_version": STILLS_SCHEMA_VERSION,
            "job_id": job.job_id,
            "input_digest": job.input_digest,
            "frame": job.frame,
            "shot_id": job.shot_id,
            "shot_index": job.shot_index,
            "template_id": job.template_id,
            "local_frame": job.local_frame,
            "status": result.status,
            "output_path": workspace.output_relative(job),
            "output_sha256": result.output_sha256,
            "output_size_bytes": result.output_size_bytes,
            "image_format": job.image_format,
            "expected_width": job.expected_width,
            "expected_height": job.expected_height,
            "identity_version": job.identity_version,
            "identity_mode": job.identity_mode,
            "still_identity_sha256": job.still_identity_sha256,
            "shot_identity_sha256": job.shot_identity_sha256,
            "dependency_identity_sha256": job.dependency_identity_sha256,
            "completed_at": _utc_now(),
        }
        if cache_key is not None:
            receipt["cache_key"] = cache_key
        try:
            workspace.write_receipt(job.job_id, receipt)
        except OSError as exc:
            self._add_warning(f"could not write receipt for job {job.job_id}: {exc}")

    def _execute_attempt(
        self,
        workspace: RunWorkspace,
        plan: StillsPlan,
        job: StillJob,
        journal: RunJournal,
        renderer: RemotionStillRenderer,
        attempt_index: int,
    ) -> _ExecutionOutcome:
        temp_path = workspace.make_temp_path(job)
        runner = ProcessRunner(
            termination_grace_seconds=self.config.termination_grace_seconds
        )
        outcome: RenderAttemptResult | None = None
        unexpected_error: str | None = None
        started = time.monotonic()
        self._register_runner(runner)
        try:
            with journal.stage(
                "render_still",
                attempt=attempt_index,
                metadata={
                    "job_id": job.job_id,
                    "frame": job.frame,
                    "shot_id": job.shot_id,
                    "shot_index": job.shot_index,
                    "image_format": job.image_format,
                    "expected_width": job.expected_width,
                    "expected_height": job.expected_height,
                },
            ) as span:
                if self._is_cancelled():
                    runner.cancel()
                try:
                    outcome = renderer.execute(
                        job,
                        plan,
                        props_path=workspace.props_path,
                        output_path=temp_path,
                        runner=runner,
                        cancel_event=self._internal_cancel,
                    )
                except Exception as exc:
                    unexpected_error = redact_text(f"{type(exc).__name__}: {exc}")
                    span.metadata["unexpected_error"] = True
                    raise RenderAttemptError(unexpected_error) from exc
                if outcome.kind != "ok":
                    span.timed_out = outcome.kind == "timeout"
                    span.cancelled = outcome.kind == "cancelled"
                    span.metadata["outcome"] = outcome.kind
                    raise RenderAttemptError(outcome.error or outcome.kind)
                span.metadata["outcome"] = "ok"
        except RenderAttemptError:
            pass
        finally:
            self._unregister_runner(runner)
        elapsed = round(max(0.0, time.monotonic() - started), 6)
        if outcome is None:
            record = AttemptRecord(
                attempt=attempt_index,
                status="error",
                elapsed_seconds=elapsed,
                returncode=None,
                timed_out=False,
                cancelled=self._is_cancelled(),
                error=unexpected_error or "render attempt failed unexpectedly",
                stderr_excerpt=None,
                expected_width=job.expected_width,
                expected_height=job.expected_height,
                actual_width=None,
                actual_height=None,
            )
            return _ExecutionOutcome(record=record, render=None, temp_path=temp_path)

        result = outcome.result
        raw_excerpt = (result.stderr or result.stdout or "").strip()
        excerpt: str | None = None
        if raw_excerpt:
            redacted = redact_text(raw_excerpt)
            excerpt = redacted[-1000:]
        error_text = redact_text(outcome.error) if outcome.error else None
        record = AttemptRecord(
            attempt=attempt_index,
            status=outcome.kind,
            elapsed_seconds=elapsed,
            returncode=result.returncode,
            timed_out=outcome.kind == "timeout" or result.timed_out,
            cancelled=outcome.kind == "cancelled" or result.cancelled,
            error=error_text,
            stderr_excerpt=excerpt,
            expected_width=job.expected_width,
            expected_height=job.expected_height,
            actual_width=outcome.inspection.width if outcome.inspection else None,
            actual_height=outcome.inspection.height if outcome.inspection else None,
        )
        return _ExecutionOutcome(record=record, render=outcome, temp_path=temp_path)

    def _wait_backoff(self, seconds: float) -> bool:
        """Sleep interruptibly; return True when cancellation was requested."""
        if seconds <= 0:
            return self._is_cancelled()
        deadline = time.monotonic() + seconds
        while True:
            if self._is_cancelled():
                return True
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                return False
            time.sleep(min(0.05, remaining))

    def _complete_cache_hit(
        self,
        workspace: RunWorkspace,
        job: StillJob,
        lookup: CacheLookupResult,
    ) -> JobResult:
        if lookup.artifact_path is None or lookup.sha256 is None:
            return JobResult(
                job=job,
                status="failed",
                error="cache_error: cache hit did not include an artifact path",
            )
        temp_path = workspace.make_temp_path(job)
        try:
            shutil.copyfile(lookup.artifact_path, temp_path)
            copied_sha = sha256_file(temp_path)
            if copied_sha != lookup.sha256:
                return JobResult(
                    job=job,
                    status="failed",
                    error="cache_error: cached artifact changed while being copied",
                )
            publication = workspace.publish(job, temp_path, expected_sha256=copied_sha)
        except OutputConflictError as exc:
            return JobResult(
                job=job,
                status="failed",
                error=f"output_conflict: {redact_text(str(exc))}",
            )
        except (WorkspaceError, OSError) as exc:
            code = getattr(exc, "code", "workspace_error")
            return JobResult(
                job=job,
                status="failed",
                error=f"{code}: {redact_text(str(exc))}",
            )
        finally:
            workspace.discard_temp(temp_path)
        status: JobStatus = "adopted_existing" if publication.adopted_existing else "cache_hit"
        result = JobResult(
            job=job,
            status=status,
            attempts=(),
            output_path=str(publication.path),
            output_sha256=publication.sha256,
            output_size_bytes=publication.size_bytes,
            error=None,
        )
        self._write_success_receipt(workspace, job, result, cache_key=lookup.key)
        return result

    def _run_pending_job(
        self,
        workspace: RunWorkspace,
        plan: StillsPlan,
        job: StillJob,
        journal: RunJournal,
        renderer: RemotionStillRenderer,
        cache: StillsCache,
        *,
        cache_lookup_done: bool = False,
    ) -> JobResult:
        if self._is_cancelled():
            return JobResult(
                job=job,
                status="cancelled",
                attempts=(),
                error=self._cancelled_message("cancelled before attempt 1"),
            )
        if not cache_lookup_done:
            lookup = cache.lookup(job, plan)
            self._record_cache_reason(lookup)
            self._record_job_invalidation(job, lookup, cache)
            if lookup.hit:
                self._mark_cache_hit(job.job_id)
                return self._complete_cache_hit(workspace, job, lookup)
            if cache.enabled and (
                "invalid" in lookup.reason.lower()
                or "marker" in lookup.reason.lower()
                or "unreadable" in lookup.reason.lower()
            ):
                self._add_warning(
                    f"frame {job.frame}: {lookup.reason}; rendering without deleting the entry"
                )

        attempts: list[AttemptRecord] = []
        max_attempts = 1 + self.config.max_retries
        last_error: str | None = None
        for attempt_index in range(1, max_attempts + 1):
            if self._is_cancelled():
                return JobResult(
                    job=job,
                    status="cancelled",
                    attempts=tuple(attempts),
                    error=self._cancelled_message(
                        f"cancelled before attempt {attempt_index}"
                    ),
                )
            execution = self._execute_attempt(
                workspace, plan, job, journal, renderer, attempt_index
            )
            attempts.append(execution.record)
            try:
                render = execution.render
                if render is not None and render.ok:
                    try:
                        publication = workspace.publish(job, execution.temp_path)
                    except OutputConflictError as exc:
                        return JobResult(
                            job=job,
                            status="failed",
                            attempts=tuple(attempts),
                            error=f"output_conflict: {redact_text(str(exc))}",
                        )
                    except (WorkspaceError, OSError) as exc:
                        code = getattr(exc, "code", "workspace_error")
                        return JobResult(
                            job=job,
                            status="failed",
                            attempts=tuple(attempts),
                            error=f"{code}: {redact_text(str(exc))}",
                        )
                    cache_store = cache.store(job, plan, publication.path)
                    self._record_cache_store(cache_store)
                    if cache_store.error:
                        self._add_warning(
                            f"frame {job.frame}: cache store failed: {cache_store.error}"
                        )
                    status: JobStatus = (
                        "adopted_existing" if publication.adopted_existing else "succeeded"
                    )
                    result = JobResult(
                        job=job,
                        status=status,
                        attempts=tuple(attempts),
                        output_path=str(publication.path),
                        output_sha256=publication.sha256,
                        output_size_bytes=publication.size_bytes,
                        error=None,
                    )
                    self._write_success_receipt(workspace, job, result)
                    return result

                last_error = (
                    redact_text(attempts[-1].error)
                    if attempts[-1].error
                    else "render attempt failed"
                )
                if execution.render is not None and execution.render.kind == "cancelled":
                    return JobResult(
                        job=job,
                        status="cancelled",
                        attempts=tuple(attempts),
                        error=self._cancelled_message(last_error),
                    )
                if execution.render is None:
                    return JobResult(
                        job=job,
                        status="failed",
                        attempts=tuple(attempts),
                        error=last_error,
                    )
                if self._thermal_aborted:
                    return JobResult(
                        job=job,
                        status="cancelled",
                        attempts=tuple(attempts),
                        error=self._cancelled_message("cancelled by thermal protection"),
                    )
                if attempt_index < max_attempts:
                    if self._wait_backoff(self.config.retry_backoff_seconds):
                        return JobResult(
                            job=job,
                            status="cancelled",
                            attempts=tuple(attempts),
                            error=self._cancelled_message("cancelled during retry backoff"),
                        )
                    if self._thermal_aborted:
                        return JobResult(
                            job=job,
                            status="cancelled",
                            attempts=tuple(attempts),
                            error=self._cancelled_message("cancelled by thermal protection"),
                        )
                    continue
            finally:
                workspace.discard_temp(execution.temp_path)

        return JobResult(
            job=job,
            status="failed",
            attempts=tuple(attempts),
            error=last_error or "render failed",
        )

    def _run_batch_pending_jobs(
        self,
        workspace: RunWorkspace,
        plan: StillsPlan,
        jobs: tuple[StillJob, ...],
        journal: RunJournal,
        batch_renderer: BatchStillRenderer,
        cache: StillsCache,
        effective_max_workers: int,
    ) -> dict[str, JobResult]:
        results: dict[str, JobResult] = {}
        active = list(jobs)
        attempts_by_job: dict[str, list[AttemptRecord]] = {
            job.job_id: [] for job in jobs
        }
        attempt_numbers: dict[str, int] = {job.job_id: 0 for job in jobs}
        max_attempts = 1 + self.config.max_retries
        round_index = 0

        while active:
            round_index += 1
            if self._is_cancelled():
                for job in active:
                    result = JobResult(
                        job=job,
                        status="cancelled",
                        attempts=tuple(attempts_by_job[job.job_id]),
                        error=self._cancelled_message("cancelled before batch attempt"),
                    )
                    results[job.job_id] = result
                    self._record_state(workspace, job, result)
                break

            jobs_tuple = tuple(active)
            output_paths = {
                job.job_id: workspace.make_temp_path(job) for job in active
            }
            input_path = workspace.tmp_dir / f"batch-{uuid.uuid4().hex}.json"
            runner = ProcessRunner(
                termination_grace_seconds=self.config.termination_grace_seconds
            )
            outcome: BatchRenderOutcome | None = None
            unexpected_error: str | None = None
            started = time.monotonic()
            self._register_runner(runner)
            try:
                with journal.stage(
                    "render_still_batch",
                    attempt=round_index,
                    metadata={
                        "job_ids": [job.job_id for job in active],
                        "frames": [job.frame for job in active],
                        "requested_frames": len(active),
                        "frame_concurrency": effective_max_workers,
                    },
                ) as span:
                    if self._is_cancelled():
                        runner.cancel()
                    try:
                        outcome = batch_renderer.execute_batch(
                            jobs_tuple,
                            plan,
                            props_path=workspace.props_path,
                            output_paths=output_paths,
                            input_path=input_path,
                            runner=runner,
                            cancel_event=self._internal_cancel,
                            frame_concurrency=effective_max_workers,
                        )
                    except Exception as exc:
                        unexpected_error = redact_text(
                            f"{type(exc).__name__}: {exc}"
                        )
                        span.metadata["unexpected_error"] = True
                        raise RenderAttemptError(unexpected_error) from exc
                    span.metadata["outcome"] = outcome.status
                    if outcome.status == "cancelled":
                        span.cancelled = True
                    elif outcome.status == "timeout":
                        span.timed_out = True
                    metrics_payload = outcome.metrics or {}
                    span.metadata["bundle_cache_hit"] = bool(
                        metrics_payload.get("bundle_cache_hit")
                    )
                    span.metadata["bundle_cache_reason"] = metrics_payload.get(
                        "bundle_cache_reason"
                    )
                    span.metadata["browser_launch_count"] = metrics_payload.get(
                        "browser_launch_count"
                    )
                    span.metadata["composition_selection_count"] = metrics_payload.get(
                        "composition_selection_count"
                    )
            except RenderAttemptError:
                pass
            finally:
                self._unregister_runner(runner)
                try:
                    if input_path.exists():
                        input_path.unlink()
                except OSError:
                    pass
            elapsed_batch = round(max(0.0, time.monotonic() - started), 6)
            self._batch_rounds += 1

            if outcome is None:
                error = unexpected_error or "batch still render failed unexpectedly"
                for job in active:
                    attempt_number = attempt_numbers[job.job_id] + 1
                    attempt_numbers[job.job_id] = attempt_number
                    record = AttemptRecord(
                        attempt=attempt_number,
                        status="error",
                        elapsed_seconds=elapsed_batch,
                        returncode=None,
                        timed_out=False,
                        cancelled=self._is_cancelled(),
                        error=error,
                        stderr_excerpt=None,
                        expected_width=job.expected_width,
                        expected_height=job.expected_height,
                    )
                    attempts_by_job[job.job_id].append(record)
                    workspace.discard_temp(output_paths[job.job_id])
                    result = JobResult(
                        job=job,
                        status="failed",
                        attempts=tuple(attempts_by_job[job.job_id]),
                        error=error,
                    )
                    results[job.job_id] = result
                    self._record_state(workspace, job, result)
                break

            self._merge_batch_metrics(outcome.metrics)
            next_round: list[StillJob] = []
            raw_excerpt = (
                (outcome.result.stderr or outcome.result.stdout or "").strip()
                if outcome.result is not None
                else ""
            )
            excerpt = redact_text(raw_excerpt)[-1000:] if raw_excerpt else None
            returncode = (
                outcome.result.returncode if outcome.result is not None else None
            )

            for job in active:
                attempt_number = attempt_numbers[job.job_id] + 1
                attempt_numbers[job.job_id] = attempt_number
                temp_path = output_paths[job.job_id]
                job_outcome = outcome.outcomes.get(job.job_id)
                try:
                    if job_outcome is not None and job_outcome.status == "rendered":
                        try:
                            inspection = validate_still_image(
                                temp_path,
                                expected_format=job.image_format,
                                expected_width=job.expected_width,
                                expected_height=job.expected_height,
                            )
                        except ImageValidationError as exc:
                            error = redact_text(str(exc))
                            record = AttemptRecord(
                                attempt=attempt_number,
                                status="invalid",
                                elapsed_seconds=elapsed_batch,
                                returncode=returncode,
                                timed_out=False,
                                cancelled=False,
                                error=error,
                                stderr_excerpt=excerpt,
                                expected_width=job.expected_width,
                                expected_height=job.expected_height,
                            )
                            attempts_by_job[job.job_id].append(record)
                            if attempt_number < max_attempts and not self._is_cancelled():
                                next_round.append(job)
                            else:
                                result = JobResult(
                                    job=job,
                                    status="failed",
                                    attempts=tuple(attempts_by_job[job.job_id]),
                                    error=error,
                                )
                                results[job.job_id] = result
                                self._record_state(workspace, job, result)
                            continue
                        elapsed = (
                            job_outcome.elapsed_ms / 1000.0
                            if job_outcome.elapsed_ms is not None
                            else elapsed_batch
                        )
                        record = AttemptRecord(
                            attempt=attempt_number,
                            status="ok",
                            elapsed_seconds=round(max(0.0, elapsed), 6),
                            returncode=returncode,
                            timed_out=False,
                            cancelled=False,
                            error=None,
                            stderr_excerpt=excerpt,
                            expected_width=job.expected_width,
                            expected_height=job.expected_height,
                            actual_width=inspection.width,
                            actual_height=inspection.height,
                        )
                        attempts_by_job[job.job_id].append(record)
                        try:
                            publication = workspace.publish(job, temp_path)
                        except OutputConflictError as exc:
                            result = JobResult(
                                job=job,
                                status="failed",
                                attempts=tuple(attempts_by_job[job.job_id]),
                                error=f"output_conflict: {redact_text(str(exc))}",
                            )
                            results[job.job_id] = result
                            self._record_state(workspace, job, result)
                            continue
                        except (WorkspaceError, OSError) as exc:
                            code = getattr(exc, "code", "workspace_error")
                            result = JobResult(
                                job=job,
                                status="failed",
                                attempts=tuple(attempts_by_job[job.job_id]),
                                error=f"{code}: {redact_text(str(exc))}",
                            )
                            results[job.job_id] = result
                            self._record_state(workspace, job, result)
                            continue
                        cache_store = cache.store(job, plan, publication.path)
                        self._record_cache_store(cache_store)
                        if cache_store.error:
                            self._add_warning(
                                f"frame {job.frame}: cache store failed: {cache_store.error}"
                            )
                        status: JobStatus = (
                            "adopted_existing"
                            if publication.adopted_existing
                            else "succeeded"
                        )
                        result = JobResult(
                            job=job,
                            status=status,
                            attempts=tuple(attempts_by_job[job.job_id]),
                            output_path=str(publication.path),
                            output_sha256=publication.sha256,
                            output_size_bytes=publication.size_bytes,
                            error=None,
                        )
                        self._write_success_receipt(workspace, job, result)
                        results[job.job_id] = result
                        self._record_state(workspace, job, result)
                        continue

                    if (
                        (job_outcome is not None and job_outcome.status == "cancelled")
                        or outcome.status == "cancelled"
                        or self._is_cancelled()
                    ):
                        message = (
                            job_outcome.error
                            if job_outcome is not None and job_outcome.error
                            else (outcome.error or "batch still render was cancelled")
                        )
                        record = AttemptRecord(
                            attempt=attempt_number,
                            status="cancelled",
                            elapsed_seconds=elapsed_batch,
                            returncode=returncode,
                            timed_out=False,
                            cancelled=True,
                            error=redact_text(message),
                            stderr_excerpt=excerpt,
                            expected_width=job.expected_width,
                            expected_height=job.expected_height,
                        )
                        attempts_by_job[job.job_id].append(record)
                        result = JobResult(
                            job=job,
                            status="cancelled",
                            attempts=tuple(attempts_by_job[job.job_id]),
                            error=self._cancelled_message(redact_text(message)),
                        )
                        results[job.job_id] = result
                        self._record_state(workspace, job, result)
                        continue

                    message = (
                        job_outcome.error
                        if job_outcome is not None and job_outcome.error
                        else (outcome.error or "batch still render failed")
                    )
                    if unexpected_error:
                        message = unexpected_error
                    error = redact_text(message)
                    elapsed = (
                        job_outcome.elapsed_ms / 1000.0
                        if job_outcome is not None
                        and job_outcome.elapsed_ms is not None
                        else elapsed_batch
                    )
                    record = AttemptRecord(
                        attempt=attempt_number,
                        status="error",
                        elapsed_seconds=round(max(0.0, elapsed), 6),
                        returncode=returncode,
                        timed_out=outcome.status == "timeout",
                        cancelled=False,
                        error=error,
                        stderr_excerpt=excerpt,
                        expected_width=job.expected_width,
                        expected_height=job.expected_height,
                    )
                    attempts_by_job[job.job_id].append(record)
                    if self._thermal_aborted:
                        result = JobResult(
                            job=job,
                            status="cancelled",
                            attempts=tuple(attempts_by_job[job.job_id]),
                            error=self._cancelled_message(
                                "cancelled by thermal protection"
                            ),
                        )
                        results[job.job_id] = result
                        self._record_state(workspace, job, result)
                    elif attempt_number < max_attempts:
                        next_round.append(job)
                    else:
                        result = JobResult(
                            job=job,
                            status="failed",
                            attempts=tuple(attempts_by_job[job.job_id]),
                            error=error,
                        )
                        results[job.job_id] = result
                        self._record_state(workspace, job, result)
                finally:
                    workspace.discard_temp(temp_path)

            if next_round:
                if self._wait_backoff(self.config.retry_backoff_seconds):
                    for job in next_round:
                        result = JobResult(
                            job=job,
                            status="cancelled",
                            attempts=tuple(attempts_by_job[job.job_id]),
                            error=self._cancelled_message(
                                "cancelled during retry backoff"
                            ),
                        )
                        results[job.job_id] = result
                        self._record_state(workspace, job, result)
                    next_round = []
                elif self._thermal_aborted:
                    for job in next_round:
                        result = JobResult(
                            job=job,
                            status="cancelled",
                            attempts=tuple(attempts_by_job[job.job_id]),
                            error=self._cancelled_message(
                                "cancelled by thermal protection"
                            ),
                        )
                        results[job.job_id] = result
                        self._record_state(workspace, job, result)
                    next_round = []
                else:
                    active = next_round
                    continue
            break
        return results

    def _run_job_and_record(
        self,
        workspace: RunWorkspace,
        plan: StillsPlan,
        job: StillJob,
        journal: RunJournal,
        renderer: RemotionStillRenderer,
        cache: StillsCache,
    ) -> JobResult:
        try:
            result = self._run_pending_job(
                workspace, plan, job, journal, renderer, cache, cache_lookup_done=True
            )
        except Exception as exc:
            error = redact_text(f"{type(exc).__name__}: {exc}")
            result = JobResult(job=job, status="failed", attempts=(), error=error)
        self._record_state(workspace, job, result)
        return result

    def _build_manifest(
        self,
        workspace: RunWorkspace,
        results: tuple[JobResult, ...],
        *,
        status: RunStatus,
        counts: dict[str, int],
    ) -> ExecutionManifest:
        inputs: list[Any] = []
        for relative in (
            "request.json",
            "plan.json",
            "inputs/production.json",
            "inputs/toolchain.json",
        ):
            inputs.append(fingerprint_file(workspace.run_dir / relative, root=workspace.run_dir))
        outputs: list[Any] = []
        for result in results:
            if result.status in _SUCCESS_STATUSES and result.output_path is not None:
                outputs.append(
                    fingerprint_file(Path(result.output_path), root=workspace.run_dir)
                )
        job_metadata = [
            {
                "job_id": result.job.job_id,
                "frame": result.job.frame,
                "shot_id": result.job.shot_id,
                "shot_index": result.job.shot_index,
                "local_frame": result.job.local_frame,
                "status": result.status,
                "output_path": (
                    Path(result.output_path).relative_to(workspace.run_dir).as_posix()
                    if result.output_path is not None
                    else None
                ),
                "output_sha256": result.output_sha256,
            }
            for result in results
        ]
        manifest = ExecutionManifest(
            run_id=workspace.run_id,
            project_id=workspace.plan.production_id,
            project_sha256=workspace.plan.production_sha256,
            inputs=tuple(inputs),
            outputs=tuple(outputs),
            metadata={
                "schema_version": STILLS_SCHEMA_VERSION,
                "invocation_id": self._invocation_id,
                "status": status,
                "counts": counts,
                "composition": workspace.plan.composition,
                "image_format": workspace.plan.image_format,
                "jobs": job_metadata,
            },
        )
        validation = validate_manifest(manifest, artifact_root=workspace.run_dir)
        if not validation.ok:
            summary = "; ".join(
                f"{issue.code}:{issue.path}" for issue in validation.issues
            )
            raise StillsSupervisorError(f"final manifest validation failed: {summary}")
        return manifest

    def run(self) -> BatchStillsReport:
        prepared: PreparedProduction = prepare_production(
            self.request.production_path,
            selection=self.request.selection,
            composition=self.request.composition,
            image_format=self.request.image_format,
        )
        plan = prepared.plan
        self._plan = plan
        if self.config.concurrency_profile == "auto" and not (
            self.config.thermal is not None and self.config.thermal.enabled
        ):
            raise StillsSupervisorError(
                "automatic Stage 3 concurrency requires thermal protection "
                "(--thermal-protection)",
                code="thermal_protection_required",
            )
        renderer = RemotionStillRenderer(self.config)
        renderer.validate_prerequisites()
        installed_formats = probe_still_image_formats(self.config)
        ensure_image_format_supported(plan.image_format, installed_formats)
        toolchain = inspect_toolchain(self.config)
        coverage = build_identity_coverage(plan, toolchain)
        plan = replace(
            plan,
            identity_version=STILLS_IDENTITY_VERSION,
            identity_mode=coverage.get("identity_mode"),
            identity_coverage=coverage,
        )
        prepared = replace(prepared, plan=plan)
        self._plan = plan
        batch_renderer: BatchStillRenderer | None = None
        if self.config.batch_stills:
            batch_renderer = BatchStillRenderer(self.config)
            try:
                batch_renderer.validate_prerequisites()
            except BatchRendererPrerequisiteError as exc:
                raise StillsSupervisorError(
                    str(exc), code="batch_helper_unavailable"
                ) from exc
        self._toolchain = toolchain
        if toolchain.cache_eligible:
            resolve_cache_dir(self.config, project_root=self.project_root)
        workspace = RunWorkspace.open(
            self.config,
            self.request,
            prepared,
            toolchain,
            production_source=Path(self.request.production_path),
            project_root=self.project_root,
        )
        self._workspace = workspace
        cache = StillsCache(
            self.config, toolchain, project_root=self.project_root
        )
        jobs = materialize_jobs(plan, toolchain)
        self._identity_payloads = {
            job.job_id: build_still_identity(plan, job, toolchain).payload
            for job in jobs
        }
        previous_index = None
        if cache.enabled and cache.cache_dir is not None:
            previous_index = load_identity_index(cache.cache_dir, plan.production_id)
        if isinstance(previous_index, dict):
            raw_previous = previous_index.get("stills")
            if isinstance(raw_previous, dict):
                self._previous_stills = {
                    str(key): value
                    for key, value in raw_previous.items()
                    if isinstance(value, dict)
                }
        current_keys = {
            self._identity_key(job.shot_id, job.local_frame) for job in jobs
        }
        self._removed_still_keys = sorted(
            key for key in self._previous_stills if key not in current_keys
        )
        self._removed_shots = sorted(
            {
                key.split("@", 1)[0]
                for key in self._removed_still_keys
            }
        )

        preexisting: dict[str, JobResult] = {}
        pending: list[StillJob] = []
        for job in jobs:
            existing = self._preexisting_result(workspace, job)
            if existing is not None:
                preexisting[job.job_id] = existing
            else:
                pending.append(job)

        timing_dir = workspace.reports_dir / self._invocation_id
        journal = RunJournal(
            workspace.run_id,
            project_id=plan.production_id,
            report_dir=timing_dir,
        )
        results_by_id: dict[str, JobResult] = dict(preexisting)
        final_results: tuple[JobResult, ...] = ()
        counts: dict[str, int] = {}
        final_status: RunStatus = "completed"
        thermal_report: dict[str, Any] | None = None
        concurrency_decision: dict[str, Any] | None = None
        effective_max_workers = self.config.max_workers

        watcher_stop = threading.Event()
        watcher: threading.Thread | None = None

        try:
            if self.config.thermal is not None and self.config.thermal.enabled:
                thermal_watcher = ThermalWatcher(
                    self.config.thermal,
                    node_binary=self.config.node_binary,
                    on_abort=self._on_thermal_abort,
                )
                try:
                    thermal_report = thermal_watcher.start()
                except ThermalError as exc:
                    raise StillsSupervisorError(
                        str(exc), code=exc.code, thermal_report=exc.report
                    ) from exc
                self._thermal_watcher = thermal_watcher
            else:
                thermal_report = disabled_thermal_report(
                    self.config.thermal or ThermalSettings(enabled=False)
                )
            self._thermal_report = thermal_report

            render_descriptor = build_render_descriptor(
                target_id="stage3-stills",
                composition_id=plan.composition,
                width=plan.width,
                height=plan.height,
                fps=plan.fps,
                frame_count=plan.total_frames,
                scale=1.0,
                codec="still",
                crf=None,
                preset="still",
                image_format=plan.image_format,
                scene_key=f"stage3-stills:{plan.production_sha256}",
                cache_state="warm",
            )
            try:
                concurrency_decision = select_concurrency(
                    profile=self.config.concurrency_profile,
                    manual_concurrency=(
                        self.config.max_workers
                        if self.config.concurrency_profile == "manual"
                        else None
                    ),
                    default_concurrency=(
                        self.config.max_workers
                        if self.config.concurrency_profile == "manual"
                        else 1
                    ),
                    render=render_descriptor,
                    thermal_report=thermal_report,
                    graphics_report=None,
                    history_path=self.config.concurrency_history_path,
                    node_binary=self.config.node_binary,
                )
            except Exception as exc:
                raise StillsSupervisorError(
                    f"concurrency selection failed: {exc}",
                    code=getattr(exc, "code", "concurrency_selection_failed"),
                    thermal_report=thermal_report,
                ) from exc
            if not decision_is_render(concurrency_decision):
                raise StillsSupervisorError(
                    str(
                        concurrency_decision.get("message")
                        or "concurrency selection aborted stills batch"
                    ),
                    code=str(
                        concurrency_decision.get("error_code")
                        or "concurrency_selection_aborted"
                    ),
                    thermal_report=thermal_report,
                )
            effective_max_workers = decision_selected_concurrency(concurrency_decision)
            atomic_write_json(
                workspace.reports_dir / "concurrency.json",
                concurrency_decision,
            )

            self._initialize_state(workspace, jobs, preexisting)

            if self.external_cancel is not None:
                if self.external_cancel.is_set():
                    self.cancel()

                def _watch_external_cancel() -> None:
                    while not watcher_stop.wait(0.02):
                        if self.external_cancel is not None and self.external_cancel.is_set():
                            self.cancel()
                            return

                watcher = threading.Thread(
                    target=_watch_external_cancel,
                    name="stills-cancel-watcher",
                    daemon=True,
                )
                watcher.start()

            with journal:
                if pending and batch_renderer is not None:
                    self._batch_path_used = True
                missing_after_cache: list[StillJob] = []
                if pending:
                    for job in pending:
                        if self._is_cancelled():
                            result = JobResult(
                                job=job,
                                status="cancelled",
                                attempts=(),
                                error=self._cancelled_message(
                                    "cancelled before cache lookup"
                                ),
                            )
                            results_by_id[job.job_id] = result
                            self._record_state(workspace, job, result)
                            continue
                        lookup = cache.lookup(job, plan)
                        self._record_cache_reason(lookup)
                        self._record_job_invalidation(job, lookup, cache)
                        if lookup.hit:
                            self._mark_cache_hit(job.job_id)
                            result = self._complete_cache_hit(workspace, job, lookup)
                            results_by_id[job.job_id] = result
                            self._record_state(workspace, job, result)
                            continue
                        if cache.enabled and (
                            "invalid" in lookup.reason.lower()
                            or "marker" in lookup.reason.lower()
                            or "unreadable" in lookup.reason.lower()
                        ):
                            self._add_warning(
                                f"frame {job.frame}: {lookup.reason}; "
                                "rendering without deleting the entry"
                            )
                        missing_after_cache.append(job)
                if missing_after_cache and batch_renderer is not None:
                    batch_results = self._run_batch_pending_jobs(
                        workspace,
                        plan,
                        tuple(missing_after_cache),
                        journal,
                        batch_renderer,
                        cache,
                        effective_max_workers,
                    )
                    results_by_id.update(batch_results)
                elif missing_after_cache:
                    with ThreadPoolExecutor(
                        max_workers=min(effective_max_workers, len(missing_after_cache)),
                        thread_name_prefix="stills",
                    ) as executor:
                        futures: dict[Future[JobResult], StillJob] = {
                            executor.submit(
                                self._run_job_and_record,
                                workspace,
                                plan,
                                job,
                                journal,
                                renderer,
                                cache,
                            ): job
                            for job in missing_after_cache
                        }
                        for future in as_completed(futures):
                            job = futures[future]
                            try:
                                result = future.result()
                            except Exception as exc:
                                error = redact_text(f"{type(exc).__name__}: {exc}")
                                result = JobResult(
                                    job=job,
                                    status="failed",
                                    attempts=(),
                                    error=error,
                                )
                                self._record_state(workspace, job, result)
                            results_by_id[job.job_id] = result
                final_results = tuple(results_by_id[job.job_id] for job in jobs)
                counts = {
                    "total": len(final_results),
                    "succeeded": 0,
                    "cache_hit": 0,
                    "adopted_existing": 0,
                    "failed": 0,
                    "cancelled": 0,
                }
                for result in final_results:
                    counts[result.status] = counts.get(result.status, 0) + 1
                if counts["cancelled"] > 0:
                    final_status = "cancelled"
                elif counts["failed"] > 0:
                    final_status = "completed_with_failures"
                else:
                    final_status = "completed"
                self._finalize_state(
                    workspace, status=final_status, counts=counts
                )
                manifest = self._build_manifest(
                    workspace,
                    final_results,
                    status=final_status,
                    counts=counts,
                )
                write_manifest(manifest, workspace.manifest_path)
                if cache.enabled and cache.cache_dir is not None:
                    try:
                        stills_index: dict[str, dict[str, Any]] = {}
                        for job in jobs:
                            identity = build_still_identity(plan, job, toolchain)
                            stills_index[
                                self._identity_key(job.shot_id, job.local_frame)
                            ] = {
                                "job_id": job.job_id,
                                "shot_id": job.shot_id,
                                "local_frame": job.local_frame,
                                "frame": job.frame,
                                "identity_sha256": identity.still_identity_sha256,
                                "identity": identity.payload,
                            }
                        save_identity_index(
                            cache.cache_dir, plan.production_id, stills_index
                        )
                    except OSError as exc:
                        self._add_warning(
                            f"could not write still identity index: {exc}"
                        )
        finally:
            watcher_stop.set()
            if watcher is not None:
                watcher.join(timeout=2.0)
            if self._thermal_watcher is not None:
                try:
                    stopped_report = self._thermal_watcher.stop()
                    if stopped_report is not None:
                        thermal_report = stopped_report
                except Exception as exc:
                    self._add_warning(f"thermal monitor stop failed: {exc}")
                self._thermal_report = thermal_report
                if workspace is not None and thermal_report is not None:
                    try:
                        atomic_write_json(
                            workspace.reports_dir / "thermal.json", thermal_report
                        )
                    except OSError as exc:
                        self._add_warning(f"could not write thermal report: {exc}")

        with self._cache_reason_lock:
            cache_reasons = dict(sorted(self._cache_reasons.items()))
        with self._invalidation_lock:
            job_reasons = {
                key: list(value)
                for key, value in sorted(self._job_invalidation_reasons.items())
            }
            shot_reasons = {
                key: sorted(value)
                for key, value in sorted(self._shot_invalidation_reasons.items())
            }
        with self._metrics_lock:
            lookup_count = self._lookup_count
            lookup_ms = round(self._lookup_ms, 3)
            verification_ms = round(self._verification_ms, 3)
            store_count = self._store_count
            store_ms = round(self._store_ms, 3)
            bytes_read = self._bytes_read
            bytes_reused = self._bytes_reused
            bytes_written = self._bytes_written
        incremental_report: dict[str, Any] = {
            "schema_version": STILLS_IDENTITY_VERSION,
            "identity_version": STILLS_IDENTITY_VERSION,
            "identity_mode": plan.identity_mode,
            "dependency_coverage": plan.identity_coverage
            or build_identity_coverage(plan, toolchain),
            "requested_still_count": len(jobs),
            "reused_still_count": counts.get("cache_hit", 0)
            + counts.get("adopted_existing", 0),
            "cache_reused_still_count": counts.get("cache_hit", 0),
            "adopted_existing_still_count": counts.get("adopted_existing", 0),
            "newly_rendered_still_count": counts.get("succeeded", 0),
            "invalidated_still_count": len(job_reasons),
            "per_shot_invalidation_reasons": shot_reasons,
            "per_job_invalidation_reasons": job_reasons,
            "removed_shots": list(self._removed_shots),
            "removed_stills": list(self._removed_still_keys),
            "removed_still_count": len(self._removed_still_keys),
            "cache_lookup_count": lookup_count,
            "cache_store_count": store_count,
            "cache_lookup_ms": lookup_ms,
            "cache_verification_ms": verification_ms,
            "cache_store_ms": store_ms,
            "bytes_read": bytes_read,
            "bytes_reused": bytes_reused,
            "bytes_written": bytes_written,
            "measured": True,
            "estimated_savings_ms": None,
        }
        batch_metrics = dict(self._batch_metrics)
        cache_metrics: dict[str, Any] = {
            "batch_path": self._batch_path_used,
            "batch_rounds": self._batch_rounds,
            "still_cache_hits": self._cache_hits_count(),
            "still_cache_reasons": cache_reasons,
            "total_requested_frames": len(jobs),
            "reused_frames": counts.get("cache_hit", 0) + counts.get("adopted_existing", 0),
            "still_cache_reuse_frames": counts.get("cache_hit", 0),
            "adopted_existing_frames": counts.get("adopted_existing", 0),
            "newly_rendered_frames": counts.get("succeeded", 0),
            "failed_frames": counts.get("failed", 0),
            "cancelled_frames": counts.get("cancelled", 0),
            "bundle_cache_hit": bool(batch_metrics.get("bundle_cache_hit", False)),
            "bundle_cache_reason": batch_metrics.get("bundle_cache_reason"),
            "bundle_lookup_ms": batch_metrics.get("bundle_lookup_ms", 0.0),
            "bundle_verification_ms": batch_metrics.get(
                "bundle_verification_ms", 0.0
            ),
            "bundle_build_ms": batch_metrics.get("bundle_build_ms", 0.0),
            "browser_launch_count": batch_metrics.get("browser_launch_count", 0),
            "gl_renderer": batch_metrics.get("gl_renderer"),
            "browser_startup_ms": batch_metrics.get("browser_startup_ms", 0.0),
            "composition_selection_count": batch_metrics.get(
                "composition_selection_count", 0
            ),
            "composition_selection_ms": batch_metrics.get(
                "composition_selection_ms", 0.0
            ),
            "composition_selection_reuse_count": batch_metrics.get(
                "composition_selection_reuse_count", 0
            ),
            "cleanup_ms": batch_metrics.get("cleanup_ms", 0.0),
            "cache_bytes_read": batch_metrics.get("cache_bytes_read", 0),
            "cache_bytes_written": batch_metrics.get("cache_bytes_written", 0),
            "still_cache_lookup_count": lookup_count,
            "still_cache_lookup_ms": lookup_ms,
            "still_cache_verification_ms": verification_ms,
            "still_cache_store_ms": store_ms,
            "still_cache_bytes_read": bytes_read,
            "still_cache_bytes_reused": bytes_reused,
            "still_cache_bytes_written": bytes_written,
            "measured": True,
            "estimated_savings_ms": None,
            "estimated_savings_note": (
                "No speedup percentage or saving is estimated without a "
                "measured real-render baseline."
            ),
        }

        report = BatchStillsReport(
            run_id=workspace.run_id,
            invocation_id=self._invocation_id,
            project_id=plan.production_id,
            production_sha256=plan.production_sha256,
            composition=plan.composition,
            toolchain=toolchain,
            cache_enabled=cache.enabled,
            cache_disabled_reason=cache.disabled_reason,
            cache_hits=self._cache_hits_count(),
            status=final_status,
            jobs=final_results,
            counts=counts,
            run_dir=str(workspace.run_dir),
            manifest_path=str(workspace.manifest_path),
            report_json_path=str(workspace.report_json_path),
            report_markdown_path=str(workspace.report_markdown_path),
            timing_json_path=str(timing_dir / "timing.json"),
            timing_markdown_path=str(timing_dir / "timing.md"),
            warnings=self._warnings_snapshot(),
            concurrency=concurrency_decision,
            thermal=thermal_report,
            cache_metrics=cache_metrics,
            incremental=incremental_report,
        )
        write_stills_report(report)
        return report


def redirect_error(error: str | None) -> str | None:
    if error is None:
        return None
    clean = redact_text(error)
    return clean if len(clean) <= 1000 else clean[-1000:]


def supervise_stills(
    config: StillsConfig,
    request: BatchStillsRequest,
    *,
    project_root: Path | None = None,
    cancel_event: threading.Event | None = None,
) -> BatchStillsReport:
    supervisor = StillsSupervisor(
        config,
        request,
        project_root=project_root,
        cancel_event=cancel_event,
    )
    return supervisor.run()
