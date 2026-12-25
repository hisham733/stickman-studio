"""Stage 3 batch stills supervisor: planning, bounded concurrency, cache, reports."""

from __future__ import annotations

import shutil
import threading
import time
import uuid
from concurrent.futures import Future, ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from ...utils.files import sha256_file
from ...utils.subprocess import ProcessRunner
from ..journal import RunJournal, redact_text
from ..manifest import (
    ExecutionManifest,
    fingerprint_file,
    validate_manifest,
    write_manifest,
)
from .cache import CacheLookupResult, StillsCache
from .models import (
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

    def cancel(self) -> None:
        self._internal_cancel.set()
        with self._active_lock:
            runners = list(self._active_runners)
        for runner in runners:
            runner.cancel()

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
    ) -> JobResult:
        if self._is_cancelled():
            return JobResult(
                job=job,
                status="cancelled",
                attempts=(),
                error="cancelled before attempt 1",
            )
        lookup = cache.lookup(job, plan)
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
                    error=f"cancelled before attempt {attempt_index}",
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
                        error=last_error,
                    )
                if execution.render is None:
                    return JobResult(
                        job=job,
                        status="failed",
                        attempts=tuple(attempts),
                        error=last_error,
                    )
                if attempt_index < max_attempts:
                    if self._wait_backoff(self.config.retry_backoff_seconds):
                        return JobResult(
                            job=job,
                            status="cancelled",
                            attempts=tuple(attempts),
                            error="cancelled during retry backoff",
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
                workspace, plan, job, journal, renderer, cache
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
        renderer = RemotionStillRenderer(self.config)
        renderer.validate_prerequisites()
        installed_formats = probe_still_image_formats(self.config)
        ensure_image_format_supported(plan.image_format, installed_formats)
        toolchain = inspect_toolchain(self.config)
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

        preexisting: dict[str, JobResult] = {}
        pending: list[StillJob] = []
        for job in jobs:
            existing = self._preexisting_result(workspace, job)
            if existing is not None:
                preexisting[job.job_id] = existing
            else:
                pending.append(job)
        self._initialize_state(workspace, jobs, preexisting)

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

        watcher_stop = threading.Event()
        watcher: threading.Thread | None = None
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

        try:
            with journal:
                if pending:
                    with ThreadPoolExecutor(
                        max_workers=min(self.config.max_workers, len(pending)),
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
                            for job in pending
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
        finally:
            watcher_stop.set()
            if watcher is not None:
                watcher.join(timeout=2.0)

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
