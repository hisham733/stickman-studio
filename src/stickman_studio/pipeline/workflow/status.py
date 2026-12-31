"""Deterministic, read-only derivation of production workflow status."""

from __future__ import annotations

import shlex
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, sha256_file
from ..audio.errors import AudioError
from ..audio.handoff import load_handoff, validate_handoff
from ..manifest import (
    ManifestError,
    canonical_sha256,
    load_manifest,
    validate_manifest,
)
from ..production.workspace import (
    PRODUCTION_MARKER_FILENAME,
    PRODUCTION_MARKER_OWNER,
)
from ..review.errors import ReviewError
from ..review.workspace import (
    REVIEW_MARKER_FILENAME,
    REVIEW_MARKER_OWNER,
)
from ..stills.workspace import RUN_MARKER_FILENAME, RUN_MARKER_OWNER
from .discovery import (
    Candidate,
    ProductionLayout,
    ProductionOverrides,
    discover_production_layout,
    find_file_by_hash_size,
    fingerprint_path,
    old_production_root_from_run,
    read_json_object,
    resolve_rebased_path,
    utc_now_iso,
)

WORKFLOW_STATUS_SCHEMA_VERSION = "1.0"
STAGE_ORDER = ("spec", "stills", "review", "audio", "production", "delivery")
CRITICAL_STAGE_STATUSES = frozenset({"invalid", "blocked"})
_STILLS_SUCCESS_STATUSES = frozenset({"succeeded", "cache_hit", "adopted_existing"})
_STILLS_SUCCESS_RECEIPT_STATUSES = frozenset({"succeeded", "cache_hit", "adopted_existing"})
_STAGE6_GATE_PASS_STATUSES = frozenset({"passed", "not_applicable"})


def _command(*parts: object) -> str:
    return " ".join(shlex.quote(str(part)) for part in parts)


def _workflow_command(*parts: object) -> str:
    return _command(
        "python",
        "-m",
        "stickman_studio.pipeline.workflow",
        *parts,
    )


def _get_dict(value: Any) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


def _get_list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _text(value: Any) -> str | None:
    if isinstance(value, str) and value:
        return value
    if value is None:
        return None
    return str(value)


def _int(value: Any, default: int = 0) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        return default
    return value


def _is_outer_thermal_payload(value: Any) -> bool:
    if not isinstance(value, dict):
        return False
    status = str(value.get("status") or "")
    code = str(value.get("code") or "")
    abort_reason = value.get("abort_reason")
    if status == "aborted" or code == "thermal_abort":
        return True
    return status == "failed" and bool(abort_reason)


def _thermal_abort_reason(report: Any, state: Any, thermal_file: Any) -> str | None:
    sources: list[Any] = [report, state, thermal_file]
    for source in sources:
        if not isinstance(source, dict):
            continue
        for key in ("thermal", "thermal_report"):
            candidate = source.get(key)
            if _is_outer_thermal_payload(candidate):
                reason = _get_dict(candidate).get("abort_reason")
                return str(reason) if reason else "thermal_abort"
            if isinstance(candidate, dict):
                summary = _get_dict(candidate)
                if summary.get("status") == "aborted":
                    reason = summary.get("abort_reason")
                    return str(reason) if reason else "thermal_abort"
        if _is_outer_thermal_payload(source):
            reason = source.get("abort_reason")
            return str(reason) if reason else "thermal_abort"
        for issue in _get_list(source.get("issues")):
            if isinstance(issue, dict) and issue.get("code") in (
                "thermal_abort",
                "thermal_preflight_rejected",
                "thermal_monitor_failed",
            ):
                return str(issue.get("code"))
        if source.get("thermal_aborted") is True:
            return "thermal_abort"
        if str(source.get("thermal_status") or "") in {"aborted", "failed"}:
            return str(source.get("thermal_status"))
    return None


def _persisted_status_check(path: Path) -> dict[str, Any]:
    if not path.is_file():
        return {
            "path": str(path),
            "present": False,
            "state": "missing",
            "trusted": False,
            "derived_not_authoritative": True,
        }
    raw, error = read_json_object(path)
    if raw is None:
        return {
            "path": str(path),
            "present": True,
            "state": "corrupt",
            "trusted": False,
            "error": error,
            "derived_not_authoritative": True,
        }
    integrity = raw.get("integrity")
    if not isinstance(integrity, dict) or integrity.get("algorithm") != "sha256":
        return {
            "path": str(path),
            "present": True,
            "state": "tampered",
            "trusted": False,
            "error": "missing integrity metadata",
            "derived_not_authoritative": True,
        }
    recorded = integrity.get("canonical_sha256")
    payload = {key: value for key, value in raw.items() if key != "integrity"}
    try:
        computed = canonical_sha256(payload)
    except (TypeError, ValueError) as exc:
        return {
            "path": str(path),
            "present": True,
            "state": "corrupt",
            "trusted": False,
            "error": f"status content is not canonical JSON: {exc}",
            "derived_not_authoritative": True,
        }
    if not isinstance(recorded, str) or computed != recorded:
        return {
            "path": str(path),
            "present": True,
            "state": "tampered",
            "trusted": False,
            "error": "integrity checksum mismatch",
            "derived_not_authoritative": True,
        }
    return {
        "path": str(path),
        "present": True,
        "state": "valid",
        "trusted": True,
        "generated_at": raw.get("generated_at"),
        "derived_not_authoritative": True,
    }


class StatusBuilder:
    def __init__(self, layout: ProductionLayout, *, check_persisted: bool) -> None:
        self.layout = layout
        self.check_persisted = check_persisted
        self.blockers: list[dict[str, Any]] = []
        self.failures: list[dict[str, Any]] = []
        self.artifacts: list[dict[str, Any]] = []
        self._artifact_keys: set[tuple[str, str]] = set()
        self._hash_cache: dict[Path, dict[str, Any]] = {}

    # ------------------------------------------------------------------ helpers
    def fingerprint(self, path: Path | None, *, role: str | None = None) -> dict[str, Any] | None:
        if path is None:
            return None
        resolved = Path(path).expanduser()
        if resolved not in self._hash_cache:
            self._hash_cache[resolved] = fingerprint_path(resolved) or {
                "path": str(resolved),
                "exists": False,
            }
        cached = dict(self._hash_cache[resolved])
        if role is not None:
            cached["role"] = role
        return cached

    def add_artifact(
        self,
        path: Path | None,
        *,
        stage: str,
        role: str,
        verified: bool = True,
    ) -> None:
        fp = self.fingerprint(path, role=role)
        if fp is None or not fp.get("exists"):
            return
        key = (str(fp.get("path")), role)
        if key in self._artifact_keys:
            return
        self._artifact_keys.add(key)
        self.artifacts.append({"stage": stage, **fp, "verified": verified})

    def add_blocker(
        self,
        *,
        stage: str,
        code: str,
        message: str,
        path: str | None = None,
        severity: str = "error",
    ) -> None:
        entry: dict[str, Any] = {
            "stage": stage,
            "code": code,
            "message": message,
            "severity": severity,
        }
        if path is not None:
            entry["path"] = path
        if not any(
            item.get("stage") == stage and item.get("code") == code for item in self.blockers
        ):
            self.blockers.append(entry)

    def add_failure(
        self,
        *,
        stage: str,
        code: str,
        message: str,
        path: str | None = None,
    ) -> None:
        entry: dict[str, Any] = {
            "stage": stage,
            "code": code,
            "message": message,
        }
        if path is not None:
            entry["path"] = path
        self.failures.append(entry)

    # --------------------------------------------------------------------- spec
    def build_spec(self) -> dict[str, Any]:
        identity = self.layout.identity
        spec_errors = list(identity.errors)
        missing_studio = any(
            error.get("code") == "studio_production_missing" for error in spec_errors
        )
        hard_errors = [
            error
            for error in spec_errors
            if error.get("code") not in {"studio_production_missing", "production_spec_missing"}
        ]
        if hard_errors:
            status = "invalid"
        elif missing_studio or identity.studio_path is None:
            status = "pending"
        else:
            status = "completed"

        for error in spec_errors:
            code = str(error.get("code") or "production_invalid")
            message = str(error.get("message") or code)
            path = error.get("path")
            self.add_blocker(
                stage="spec",
                code=code,
                message=message,
                path=str(path) if path is not None else None,
            )
            if code not in {"studio_production_missing"}:
                self.add_failure(
                    stage="spec",
                    code=code,
                    message=message,
                    path=str(path) if path is not None else None,
                )
        self.add_artifact(identity.studio_path, stage="spec", role="studio_production")
        self.add_artifact(identity.spec_path, stage="spec", role="production_spec")
        self.add_artifact(identity.shot_manifest_path, stage="spec", role="shot_manifest")
        stage1_evidence: list[dict[str, Any]] = []
        for relative, role in (
            ("manifest.json", "stage1_manifest"),
            ("journal.json", "stage1_journal"),
            ("work/manifest.json", "stage1_manifest"),
            ("work/journal.json", "stage1_journal"),
        ):
            candidate = self.layout.root / relative
            if not candidate.is_file():
                continue
            stage1_payload, stage1_error = read_json_object(candidate)
            if stage1_payload is None:
                message = f"Stage 1 evidence is unreadable: {candidate}: {stage1_error}"
                self.add_blocker(
                    stage="spec",
                    code="stage1_evidence_invalid",
                    message=message,
                    path=str(candidate),
                )
                self.add_failure(
                    stage="spec",
                    code="stage1_evidence_invalid",
                    message=message,
                    path=str(candidate),
                )
                continue
            self.add_artifact(candidate, stage="spec", role=role)
            stage1_evidence.append({"role": role, "path": str(candidate)})
        return {
            "status": status,
            "verified": status == "completed",
            "production_id": identity.production_id,
            "title": identity.title,
            "production_spec_path": str(identity.spec_path) if identity.spec_path else None,
            "studio_production_path": (str(identity.studio_path) if identity.studio_path else None),
            "shot_manifest_path": (
                str(identity.shot_manifest_path) if identity.shot_manifest_path else None
            ),
            "canonical_sha256": identity.canonical_sha256,
            "raw_sha256": identity.raw_sha256,
            "source_format": identity.source_format,
            "stage1_evidence": stage1_evidence,
            "issues": spec_errors,
        }

    # ------------------------------------------------------------------- stills
    def _evaluate_stage3(self, candidate: Candidate) -> dict[str, Any]:
        run_dir = candidate.path
        identity = self.layout.identity
        marker_path = run_dir / RUN_MARKER_FILENAME
        result: dict[str, Any] = {
            "stage": "stills",
            "status": "invalid",
            "verified": False,
            "stale": False,
            "resumable": False,
            "thermal_aborted": False,
            "run_dir": str(run_dir),
            "run_id": run_dir.name,
            "marker_path": str(marker_path),
            "manifest_path": None,
            "report_path": None,
            "plan_path": None,
            "request_path": None,
            "state_path": None,
            "counts": {},
            "selection": None,
            "composition": None,
            "image_format": None,
            "production_sha256": None,
            "source_file_sha256": None,
            "frames": [],
            "reasons": [],
            "issues": [],
        }
        blockers: list[dict[str, Any]] = []
        failures: list[dict[str, Any]] = []

        def fail(code: str, message: str, *, stage: str = "stills") -> None:
            blockers.append({"stage": stage, "code": code, "message": message})
            failures.append({"stage": stage, "code": code, "message": message})

        if not run_dir.is_dir():
            fail("stage3_run_missing", f"Stage 3 run directory not found: {run_dir}")
            return {**result, "blockers": blockers, "failures": failures}

        marker, marker_error = read_json_object(marker_path)
        if marker is None:
            fail(
                "stage3_manifest_or_marker_invalid",
                f"Stage 3 run marker is missing or unreadable: {marker_error}",
            )
            return {**result, "blockers": blockers, "failures": failures}
        if (
            marker.get("owner") != RUN_MARKER_OWNER
            or marker.get("schema_version") != "1.0"
            or marker.get("run_id") != run_dir.name
        ):
            fail(
                "stage3_marker_invalid",
                f"Stage 3 run marker does not identify this run: {marker_path}",
            )
            return {**result, "blockers": blockers, "failures": failures}
        if str(marker.get("production_id") or "") != identity.production_id and marker.get(
            "production_id"
        ):
            fail(
                "stage3_foreign_run",
                "Stage 3 run belongs to a different production: "
                f"{marker.get('production_id')!r} != {identity.production_id!r}",
            )
            return {**result, "blockers": blockers, "failures": failures}

        plan_path = run_dir / "plan.json"
        request_path = run_dir / "request.json"
        report_path = run_dir / "reports" / "stills-report.json"
        manifest_path = run_dir / "manifest.json"
        state_path = run_dir / "state" / "stills-state.json"
        thermal_path = run_dir / "reports" / "thermal.json"
        result.update(
            {
                "manifest_path": str(manifest_path) if manifest_path.is_file() else None,
                "report_path": str(report_path) if report_path.is_file() else None,
                "plan_path": str(plan_path) if plan_path.is_file() else None,
                "request_path": str(request_path) if request_path.is_file() else None,
                "state_path": str(state_path) if state_path.is_file() else None,
            }
        )

        plan, plan_error = read_json_object(plan_path)
        if plan is None:
            fail(
                "stage3_plan_missing",
                f"Stage 3 plan is missing or unreadable: {plan_error}",
            )
            return {**result, "blockers": blockers, "failures": failures}
        if str(plan.get("production_id") or "") != identity.production_id:
            fail(
                "stage3_foreign_run",
                "Stage 3 plan belongs to a different production: "
                f"{plan.get('production_id')!r} != {identity.production_id!r}",
            )
            return {**result, "blockers": blockers, "failures": failures}
        result["production_sha256"] = plan.get("production_sha256")
        result["source_file_sha256"] = plan.get("source_file_sha256")
        result["composition"] = plan.get("composition")
        result["image_format"] = plan.get("image_format")
        result["frames"] = sorted(
            {
                target.get("frame")
                for target in _get_list(plan.get("targets"))
                if isinstance(target, dict) and isinstance(target.get("frame"), int)
            }
        )
        request, _ = read_json_object(request_path)
        if request is not None:
            result["selection"] = request.get("selection")

        stale_reasons: list[str] = []
        current_canonical = identity.canonical_sha256
        current_raw = identity.raw_sha256
        if current_canonical is not None and plan.get("production_sha256") != current_canonical:
            stale_reasons.append("production_input_changed")
        if (
            current_raw is not None
            and isinstance(plan.get("source_file_sha256"), str)
            and plan.get("source_file_sha256") != current_raw
            and "production_input_changed" not in stale_reasons
        ):
            stale_reasons.append("production_file_changed")
        result["stale"] = bool(stale_reasons)
        result["reasons"] = list(stale_reasons)

        state, _ = read_json_object(state_path) if state_path.is_file() else (None, None)
        report, report_error = (
            read_json_object(report_path) if report_path.is_file() else (None, "missing")
        )
        report_status = _text(report.get("status")) if report is not None else None
        thermal_file, _ = read_json_object(thermal_path) if thermal_path.is_file() else (None, None)
        thermal_reason = _thermal_abort_reason(report, state, thermal_file)
        if thermal_reason is not None:
            result["thermal_aborted"] = True
            result["reasons"].append("thermal_aborted")
            blockers.append(
                {
                    "stage": "stills",
                    "code": "thermal_aborted",
                    "message": "Stage 3 stills run was aborted by thermal protection; "
                    "it is never retried automatically",
                }
            )
            failures.append(
                {
                    "stage": "stills",
                    "code": "thermal_aborted",
                    "message": "Stage 3 stills run was aborted by thermal protection",
                }
            )

        if report_path.is_file():
            if report is None:
                fail(
                    "stage3_report_invalid",
                    f"Stage 3 report is unreadable: {report_error}",
                )
                return {**result, "blockers": blockers, "failures": failures}
            counts = _get_dict(report.get("counts"))
            result["counts"] = counts
            report_status = _text(report.get("status"))

        if manifest_path.is_file():
            from ..review.source import StaleCinemaSource, load_stage3_run

            try:
                snapshot = load_stage3_run(run_dir, include_incomplete=True)
            except StaleCinemaSource as exc:
                result["status"] = "stale"
                result["stale"] = True
                result["verified"] = False
                result["reasons"] = list(
                    dict.fromkeys(list(result.get("reasons") or []) + ["cinematic_source_changed"])
                )
                blockers.append(
                    {"stage": "stills", "code": "stage3_stale", "message": str(exc)}
                )
                return {**result, "blockers": blockers, "failures": failures}
            except (ReviewError, ManifestError, OSError, ValueError) as exc:
                fail(
                    "stage3_evidence_invalid",
                    f"Stage 3 run artifacts failed validation: {exc}",
                )
                return {**result, "blockers": blockers, "failures": failures}

            total = _int(result["counts"].get("total"), len(snapshot.records))
            succeeded = _int(result["counts"].get("succeeded"), 0)
            cache_hit = _int(result["counts"].get("cache_hit"), 0)
            adopted_existing = _int(result["counts"].get("adopted_existing"), 0)
            failed = _int(result["counts"].get("failed"), 0)
            cancelled = _int(result["counts"].get("cancelled"), 0)
            if not result["counts"]:
                succeeded = sum(
                    1 for record in snapshot.records if record.source_status == "succeeded"
                )
                cache_hit = sum(
                    1 for record in snapshot.records if record.source_status == "cache_hit"
                )
                adopted_existing = sum(
                    1 for record in snapshot.records if record.source_status == "adopted_existing"
                )
                failed = sum(1 for record in snapshot.records if record.source_status == "failed")
                cancelled = sum(
                    1 for record in snapshot.records if record.source_status == "cancelled"
                )
                total = len(snapshot.records)
                result["counts"] = {
                    "total": total,
                    "succeeded": succeeded,
                    "cache_hit": cache_hit,
                    "adopted_existing": adopted_existing,
                    "failed": failed,
                    "cancelled": cancelled,
                }
            if report is not None and report.get("schema_version") not in ("1.0", None):
                fail(
                    "stage3_report_invalid",
                    "Stage 3 report schema version is not supported",
                )
                return {**result, "blockers": blockers, "failures": failures}
            successful_jobs = succeeded + cache_hit + adopted_existing
            if report_status == "completed" and (
                failed or cancelled or successful_jobs < total
            ):
                fail(
                    "stage3_inconsistent",
                    "Stage 3 report is marked completed but jobs are incomplete",
                )
                return {**result, "blockers": blockers, "failures": failures}
            if failed or cancelled or (report_status is not None and report_status != "completed"):
                internal_status = "partial"
            else:
                internal_status = "completed"
            if result["thermal_aborted"]:
                status = "thermal_aborted"
            elif stale_reasons:
                status = "stale"
            else:
                status = internal_status
            result["status"] = status
            result["verified"] = status == "completed"
            result["resumable"] = status == "partial"
            if stale_reasons:
                result["reasons"] = list(dict.fromkeys(result["reasons"] + stale_reasons))
                blockers.append(
                    {
                        "stage": "stills",
                        "code": "production_input_changed",
                        "message": "Stage 3 stills evidence is stale for the current "
                        "production inputs; preserve the old run and start a new run",
                    }
                )
            if internal_status == "partial" and not result["thermal_aborted"] and not stale_reasons:
                result["reasons"].append("stage3_incomplete")
            return {**result, "blockers": blockers, "failures": failures}

        # Missing manifest: only an interrupted run may be resumed. A run that
        # claims completion without its manifest is corrupt and must not be trusted.
        if report_status == "completed" or (
            state is not None and state.get("status") == "completed"
        ):
            fail(
                "stage3_manifest_missing",
                "Stage 3 run claims completion but manifest.json is missing",
            )
            return {**result, "blockers": blockers, "failures": failures}

        receipts_dir = run_dir / "receipts"
        if receipts_dir.is_dir():
            for receipt_path in sorted(receipts_dir.glob("*.json")):
                receipt, receipt_error = read_json_object(receipt_path)
                if receipt is None:
                    fail(
                        "stage3_receipt_invalid",
                        f"Stage 3 receipt is unreadable: {receipt_path}: {receipt_error}",
                    )
                    return {**result, "blockers": blockers, "failures": failures}
                receipt_status = receipt.get("status")
                if receipt_status not in _STILLS_SUCCESS_RECEIPT_STATUSES:
                    continue
                relative = receipt.get("output_path")
                sha = receipt.get("output_sha256")
                size = receipt.get("output_size_bytes")
                if not isinstance(relative, str) or not isinstance(sha, str):
                    fail(
                        "stage3_receipt_invalid",
                        f"Stage 3 receipt has invalid output fields: {receipt_path}",
                    )
                    return {**result, "blockers": blockers, "failures": failures}
                candidate_output = (run_dir / relative).resolve()
                if not candidate_output.is_relative_to(run_dir) or not candidate_output.is_file():
                    fail(
                        "stage3_output_missing",
                        f"Stage 3 receipt output is missing: {candidate_output}",
                    )
                    return {**result, "blockers": blockers, "failures": failures}
                try:
                    actual_size = candidate_output.stat().st_size
                    actual_sha = sha256_file(candidate_output)
                except OSError as exc:
                    fail(
                        "stage3_output_unreadable",
                        f"Stage 3 receipt output is unreadable: {candidate_output}: {exc}",
                    )
                    return {**result, "blockers": blockers, "failures": failures}
                if actual_sha != sha or (isinstance(size, int) and actual_size != size):
                    fail(
                        "stage3_output_changed",
                        f"Stage 3 receipt output differs from its fingerprint: {candidate_output}",
                    )
                    return {**result, "blockers": blockers, "failures": failures}

        if result["thermal_aborted"]:
            result["status"] = "thermal_aborted"
        elif stale_reasons:
            result["status"] = "stale"
            blockers.append(
                {
                    "stage": "stills",
                    "code": "production_input_changed",
                    "message": "Stage 3 stills evidence is stale for the current "
                    "production inputs; preserve the old run and start a new run",
                }
            )
        else:
            result["status"] = "partial"
            result["resumable"] = True
            result["reasons"].append("stage3_incomplete")
        return {**result, "blockers": blockers, "failures": failures}

    def build_stills(self, spec: dict[str, Any]) -> dict[str, Any]:
        evaluated = [
            self._evaluate_stage3(candidate) for candidate in self.layout.stage3_candidates
        ]
        if not evaluated:
            result: dict[str, Any] = {
                "status": "pending" if spec.get("status") != "invalid" else "blocked",
                "verified": False,
                "stale": False,
                "resumable": False,
                "thermal_aborted": False,
                "run_dir": None,
                "run_id": None,
                "counts": {},
                "reasons": ["no_stage3_run"],
                "issues": [],
            }
            if spec.get("status") != "completed":
                result["reasons"] = ["waiting_for_production_spec"]
            return result
        current = [
            item
            for item in evaluated
            if not item.get("stale") and item.get("status") in {"completed", "partial"}
        ]
        selected = current[0] if current else None
        if selected is None:
            selected = next(
                (item for item in evaluated if item.get("status") == "stale"),
                evaluated[0],
            )
        for blocker in selected.get("blockers", []):
            self.add_blocker(**blocker)
        for failure in selected.get("failures", []):
            self.add_failure(**failure)
        for role, key in (
            ("stage3_manifest", "manifest_path"),
            ("stage3_report", "report_path"),
            ("stage3_plan", "plan_path"),
            ("stage3_request", "request_path"),
        ):
            value = selected.get(key)
            if isinstance(value, str):
                self.add_artifact(
                    Path(value),
                    stage="stills",
                    role=role,
                    verified=bool(selected.get("verified")),
                )
        return {
            "status": selected["status"],
            "verified": bool(selected.get("verified")),
            "stale": bool(selected.get("stale")),
            "resumable": bool(selected.get("resumable")),
            "thermal_aborted": bool(selected.get("thermal_aborted")),
            "run_dir": selected.get("run_dir"),
            "run_id": selected.get("run_id"),
            "manifest_path": selected.get("manifest_path"),
            "report_path": selected.get("report_path"),
            "plan_path": selected.get("plan_path"),
            "request_path": selected.get("request_path"),
            "counts": selected.get("counts") or {},
            "selection": selected.get("selection"),
            "composition": selected.get("composition"),
            "image_format": selected.get("image_format"),
            "production_sha256": selected.get("production_sha256"),
            "source_file_sha256": selected.get("source_file_sha256"),
            "frames": selected.get("frames") or [],
            "reasons": selected.get("reasons") or [],
            "evidence_verified": bool(selected.get("verified")),
            "issues": selected.get("failures") or [],
            "candidate_count": len(evaluated),
        }

    # ------------------------------------------------------------------- review
    def _latest_contact_sheet_report(self, review_root: Path) -> Path | None:
        reports_dir = review_root / "reports"
        if not reports_dir.is_dir():
            return None
        candidates = list(reports_dir.glob("*/contact-sheet.json"))
        if not candidates:
            return None
        return max(candidates, key=lambda item: item.stat().st_mtime).resolve()

    def _evaluate_review(
        self,
        candidate: Candidate,
        stage3: dict[str, Any],
    ) -> dict[str, Any]:
        review_root = candidate.path
        identity = self.layout.identity
        result: dict[str, Any] = {
            "stage": "review",
            "status": "pending",
            "verified": False,
            "stale": False,
            "review_root": str(review_root),
            "ledger_path": str(review_root / "review-ledger.json"),
            "contact_sheet_report": None,
            "counts": {
                "approved": 0,
                "rejected": 0,
                "needs_review": 0,
                "approval_stale": 0,
                "unavailable": 0,
                "total": 0,
            },
            "approved_frames": [],
            "pending_frames": [],
            "stale_frames": [],
            "rejected_frames": [],
            "issues": [],
        }
        blockers: list[dict[str, Any]] = []
        failures: list[dict[str, Any]] = []

        marker_path = review_root / REVIEW_MARKER_FILENAME
        if review_root.exists():
            marker, marker_error = read_json_object(marker_path)
            if marker is None:
                failures.append(
                    {
                        "stage": "review",
                        "code": "review_marker_invalid",
                        "message": f"review marker is missing or unreadable: {marker_error}",
                    }
                )
                blockers.append(
                    {
                        "stage": "review",
                        "code": "review_workspace_invalid",
                        "message": f"review workspace is unmarked or invalid: {review_root}",
                    }
                )
                result["status"] = "invalid"
                result["issues"] = failures
                return {**result, "blockers": blockers, "failures": failures}
            if (
                marker.get("owner") != REVIEW_MARKER_OWNER
                or marker.get("schema_version") != "1.0"
                or (
                    marker.get("production_id")
                    and marker.get("production_id") != identity.production_id
                )
            ):
                failures.append(
                    {
                        "stage": "review",
                        "code": "review_marker_invalid",
                        "message": "review marker does not belong to this production: "
                        f"{marker_path}",
                    }
                )
                blockers.append(
                    {
                        "stage": "review",
                        "code": "review_workspace_invalid",
                        "message": "review workspace marker is invalid or belongs to "
                        "another production",
                    }
                )
                result["status"] = "invalid"
                result["issues"] = failures
                return {**result, "blockers": blockers, "failures": failures}
            sheet_report = self._latest_contact_sheet_report(review_root)
            if sheet_report is not None:
                result["contact_sheet_report"] = str(sheet_report)

        stage3_status = str(stage3.get("status") or "pending")
        stage3_run = stage3.get("run_dir")
        if not isinstance(stage3_run, str) or not Path(stage3_run).is_dir():
            result["status"] = "pending" if stage3_status in {"pending", "partial"} else "blocked"
            result["issues"] = [
                {
                    "code": "stage3_not_ready",
                    "message": "visual review requires a completed Stage 3 run",
                }
            ]
            if stage3.get("thermal_aborted"):
                result["status"] = "blocked"
            return {**result, "blockers": blockers, "failures": failures}

        if review_root.exists():
            from ..review.sheets import review_status

            try:
                report = review_status(
                    Path(stage3_run),
                    review_root=review_root,
                    project_root=self.layout.repo_root,
                )
            except (ReviewError, ManifestError, OSError, ValueError) as exc:
                failures.append(
                    {
                        "stage": "review",
                        "code": "review_evidence_invalid",
                        "message": f"review evidence failed validation: {exc}",
                    }
                )
                blockers.append(
                    {
                        "stage": "review",
                        "code": "review_evidence_invalid",
                        "message": f"review evidence failed validation: {exc}",
                    }
                )
                result["status"] = "invalid"
                result["issues"] = failures
                return {**result, "blockers": blockers, "failures": failures}

            counts = {key: int(report.counts.get(key, 0)) for key in result["counts"]}
            result["counts"] = counts
            approved_frames: list[int] = []
            pending_frames: list[int] = []
            stale_frames: list[int] = []
            rejected_frames: list[int] = []
            for item in report.items:
                state = str(item.approval_state)
                if state == "approved":
                    approved_frames.append(item.frame)
                elif state == "approval_stale":
                    stale_frames.append(item.frame)
                    pending_frames.append(item.frame)
                elif state == "rejected":
                    rejected_frames.append(item.frame)
                    pending_frames.append(item.frame)
                else:
                    pending_frames.append(item.frame)
            result["approved_frames"] = sorted(approved_frames)
            result["pending_frames"] = sorted(set(pending_frames))
            result["stale_frames"] = sorted(set(stale_frames))
            result["rejected_frames"] = sorted(set(rejected_frames))
        else:
            total = _int(_get_dict(stage3.get("counts")).get("total"), 0)
            counts = {
                "approved": 0,
                "rejected": 0,
                "needs_review": total,
                "approval_stale": 0,
                "unavailable": 0,
                "total": total,
            }
            result["counts"] = counts
            frames = [
                int(frame)
                for frame in _get_list(stage3.get("frames"))
                if isinstance(frame, int) and not isinstance(frame, bool)
            ]
            result["pending_frames"] = sorted(frames)
            stage3_report = stage3.get("report_path")
            if isinstance(stage3_report, str) and Path(stage3_report).is_file():
                self.add_artifact(Path(stage3_report), stage="review", role="stage3_report")

        total = _int(result["counts"].get("total"), 0)
        approved = _int(result["counts"].get("approved"), 0)
        rejected = _int(result["counts"].get("rejected"), 0)
        stale_approvals = _int(result["counts"].get("approval_stale"), 0)
        needs_review = _int(result["counts"].get("needs_review"), 0)
        unavailable = _int(result["counts"].get("unavailable"), 0)

        stale_stage3 = bool(stage3.get("stale")) or stage3_status == "stale"
        if stale_stage3:
            result["stale"] = True
            result["status"] = "stale" if review_root.exists() else "pending"
            blockers.append(
                {
                    "stage": "review",
                    "code": "production_input_changed",
                    "message": "Review evidence is stale for the current production inputs; "
                    "old approvals are preserved but not reused for the new run",
                }
            )
            if review_root.exists():
                result["issues"] = [
                    {
                        "code": "production_input_changed",
                        "message": "review approvals belong to stale Stage 3 stills",
                    }
                ]
            self.add_artifact(
                review_root / "review-ledger.json",
                stage="review",
                role="review_ledger",
                verified=False,
            )
            sheet_report = result.get("contact_sheet_report")
            if isinstance(sheet_report, str):
                self.add_artifact(
                    Path(sheet_report),
                    stage="review",
                    role="contact_sheet_report",
                    verified=False,
                )
            return {**result, "blockers": blockers, "failures": failures}

        if stage3_status != "completed":
            result["status"] = (
                "waiting_for_stills" if stage3_status in {"pending", "partial"} else "blocked"
            )
            result["issues"] = [
                {
                    "code": "stage3_not_ready",
                    "message": "visual review requires a completed Stage 3 run",
                }
            ]
            return {**result, "blockers": blockers, "failures": failures}

        if not review_root.exists():
            result["status"] = "pending"
            result["reasons"] = ["review_workspace_missing"]
            return {**result, "blockers": blockers, "failures": failures}

        if total == 0:
            result["status"] = "pending"
        elif approved == total and not (rejected or stale_approvals or needs_review or unavailable):
            result["status"] = "completed"
            result["verified"] = True
        elif rejected > 0:
            result["status"] = "rejected"
            blockers.append(
                {
                    "stage": "review",
                    "code": "review_rejected",
                    "message": f"{rejected} reviewed frame(s) are rejected and require correction",
                }
            )
        elif stale_approvals > 0:
            result["status"] = "stale_approvals"
            blockers.append(
                {
                    "stage": "review",
                    "code": "review_approvals_stale",
                    "message": f"{stale_approvals} approval(s) are stale and require review",
                }
            )
        else:
            result["status"] = "needs_review"
            blockers.append(
                {
                    "stage": "review",
                    "code": "review_pending",
                    "message": f"{max(needs_review, unavailable, total - approved)} frame(s) "
                    "still require visual review and approval",
                }
            )
        if result["status"] != "completed":
            result["issues"] = [
                {
                    "code": "review_pending_approval",
                    "message": f"{approved}/{total} selected frame(s) approved",
                }
            ]
        self.add_artifact(
            review_root / "review-ledger.json",
            stage="review",
            role="review_ledger",
            verified=bool(result.get("verified")),
        )
        sheet_report = result.get("contact_sheet_report")
        if isinstance(sheet_report, str):
            self.add_artifact(
                Path(sheet_report),
                stage="review",
                role="contact_sheet_report",
                verified=bool(result.get("verified")),
            )
        return {**result, "blockers": blockers, "failures": failures}

    def build_review(self, spec: dict[str, Any], stage3: dict[str, Any]) -> dict[str, Any]:
        evaluated = [
            self._evaluate_review(candidate, stage3) for candidate in self.layout.review_candidates
        ]
        if not evaluated:
            status = "pending"
            total = _int(_get_dict(stage3.get("counts")).get("total"), 0)
            frames = sorted(
                {
                    int(frame)
                    for frame in _get_list(stage3.get("frames"))
                    if isinstance(frame, int) and not isinstance(frame, bool)
                }
            )
            result: dict[str, Any] = {
                "status": status,
                "verified": False,
                "stale": False,
                "review_root": None,
                "ledger_path": None,
                "contact_sheet_report": None,
                "counts": {
                    "approved": 0,
                    "rejected": 0,
                    "needs_review": total,
                    "approval_stale": 0,
                    "unavailable": 0,
                    "total": total,
                },
                "approved_frames": [],
                "pending_frames": frames,
                "stale_frames": [],
                "rejected_frames": [],
                "issues": [],
                "reasons": ["review_workspace_missing"],
            }
            if spec.get("status") != "completed":
                result["status"] = "pending"
            return result
        current = [
            item for item in evaluated if not item.get("stale") and item.get("status") != "invalid"
        ]
        selected = current[0] if current else evaluated[0]
        for blocker in selected.get("blockers", []):
            self.add_blocker(**blocker)
        for failure in selected.get("failures", []):
            self.add_failure(**failure)
        if (
            selected.get("status") != "completed"
            and selected.get("status") not in {"stale", "invalid"}
            and stage3.get("status") == "completed"
            and not stage3.get("stale")
        ):
            # Pending approvals are normal workflow state; keep them discoverable
            # as blockers without marking evidence verification failed.
            pass
        return {
            key: value for key, value in selected.items() if key not in {"blockers", "failures"}
        }

    # -------------------------------------------------------------------- audio
    def _select_audio_candidate(self) -> Candidate | None:
        if not self.layout.audio_candidates:
            return None
        override = self.layout.overrides.handoff
        if override is not None:
            resolved = override.expanduser().resolve()
            for candidate in self.layout.audio_candidates:
                if candidate.path == resolved:
                    return candidate
            return Candidate(path=resolved, marker={}, sort_key=("", float("inf")))

        def key(candidate: Candidate) -> tuple[str, float]:
            payload, _ = read_json_object(candidate.path)
            created = ""
            if payload is not None and isinstance(payload.get("created_at"), str):
                created = str(payload.get("created_at"))
            try:
                mtime = candidate.path.stat().st_mtime
            except OSError:
                mtime = 0.0
            return created, mtime

        return max(self.layout.audio_candidates, key=key)

    def build_audio(self) -> dict[str, Any]:
        candidate = self._select_audio_candidate()
        result: dict[str, Any] = {
            "status": "pending",
            "verified": False,
            "handoff_path": None,
            "handoff_sha256": None,
            "wav_path": None,
            "wav_sha256": None,
            "aac_path": None,
            "aac_sha256": None,
            "validation_status": None,
            "delivery_codec": None,
            "aac_ready": False,
            "profile": None,
            "plan_path": str(self.layout.audio_plan_path) if self.layout.audio_plan_path else None,
            "issues": [],
            "reasons": [],
        }
        if candidate is None:
            result["reasons"] = ["audio_handoff_missing"]
            return result
        handoff_path = candidate.path
        result["handoff_path"] = str(handoff_path)
        if not handoff_path.is_file():
            result["status"] = "pending"
            result["reasons"] = ["audio_handoff_missing"]
            self.add_blocker(
                stage="audio",
                code="audio_handoff_missing",
                message=f"audio handoff not found: {handoff_path}",
                path=str(handoff_path),
            )
            return result
        fp = self.fingerprint(handoff_path)
        if fp is not None:
            result["handoff_sha256"] = fp.get("sha256")
        try:
            handoff = load_handoff(handoff_path)
            validation = validate_handoff(handoff, verify_files=True)
        except (AudioError, OSError, ValueError) as exc:
            result["status"] = "invalid"
            result["issues"] = [{"code": "audio_handoff_invalid", "message": str(exc)}]
            result["reasons"] = ["audio_handoff_invalid"]
            self.add_blocker(
                stage="audio",
                code="audio_handoff_invalid",
                message=f"audio handoff is invalid: {exc}",
                path=str(handoff_path),
            )
            self.add_failure(
                stage="audio",
                code="audio_handoff_invalid",
                message=f"audio handoff is invalid: {exc}",
                path=str(handoff_path),
            )
            self.add_artifact(
                handoff_path,
                stage="audio",
                role="audio_handoff",
                verified=False,
            )
            return result

        issues = [issue.to_dict() for issue in validation.issues]
        result["validation_status"] = validation.status
        result["delivery_codec"] = handoff.profile.delivery_codec
        result["profile"] = handoff.profile.name
        result["wav_path"] = handoff.wav_path
        result["wav_sha256"] = handoff.wav_sha256
        result["aac_path"] = handoff.aac_path
        result["aac_sha256"] = handoff.aac_sha256
        result["issues"] = issues
        aac_ready = (
            validation.status == "passed"
            and handoff.status == "passed"
            and handoff.profile.delivery_codec == "aac"
            and bool(handoff.aac_path)
            and bool(handoff.aac_sha256)
            and handoff.aac_validation_status == "passed"
        )
        result["aac_ready"] = aac_ready
        if validation.status == "passed" and aac_ready:
            result["status"] = "completed"
            result["verified"] = True
        elif validation.status == "passed" and handoff.profile.delivery_codec != "aac":
            result["status"] = "blocked"
            result["reasons"] = ["audio_handoff_not_aac"]
            self.add_blocker(
                stage="audio",
                code="audio_handoff_not_aac",
                message="Stage 6 requires an AAC audio handoff; WAV-only profiles are refused",
                path=str(handoff_path),
            )
        else:
            result["status"] = "invalid"
            result["reasons"] = [str(issue.get("code")) for issue in issues] or [
                "audio_handoff_invalid"
            ]
            self.add_blocker(
                stage="audio",
                code="audio_handoff_invalid",
                message="audio handoff validation failed: "
                + "; ".join(str(issue.get("code")) for issue in issues[:5]),
                path=str(handoff_path),
            )
            self.add_failure(
                stage="audio",
                code="audio_handoff_invalid",
                message="audio handoff validation failed",
                path=str(handoff_path),
            )
        verified = bool(result.get("verified"))
        self.add_artifact(
            handoff_path,
            stage="audio",
            role="audio_handoff",
            verified=verified,
        )
        for value, role in ((handoff.wav_path, "audio_wav"), (handoff.aac_path, "audio_aac")):
            if isinstance(value, str):
                self.add_artifact(
                    Path(value),
                    stage="audio",
                    role=role,
                    verified=verified,
                )
        if self.layout.audio_plan_path is not None:
            self.add_artifact(
                self.layout.audio_plan_path,
                stage="audio",
                role="audio_plan",
                verified=verified,
            )
        return result

    # --------------------------------------------------------------- production
    def _evaluate_production_run(
        self,
        candidate: Candidate,
        identity: Any,
        audio: dict[str, Any],
    ) -> dict[str, Any]:
        run_dir = candidate.path
        marker_path = run_dir / PRODUCTION_MARKER_FILENAME
        result: dict[str, Any] = {
            "stage": "production",
            "status": "pending",
            "verified": False,
            "stale": False,
            "resumable": False,
            "thermal_aborted": False,
            "run_dir": str(run_dir),
            "run_id": run_dir.name,
            "workspace_root": str(run_dir.parent),
            "marker_path": str(marker_path),
            "plan_path": None,
            "request_path": None,
            "state_path": None,
            "report_path": None,
            "manifest_path": None,
            "gate_report_path": None,
            "thermal_report_path": None,
            "output_path": None,
            "output_sha256": None,
            "output_size_bytes": None,
            "video_path": None,
            "video_reused": None,
            "gate_ok": None,
            "final_qa_ok": None,
            "video_cache": None,
            "remux_cache": None,
            "failures": [],
            "reasons": [],
            "blockers": [],
        }
        failures: list[dict[str, Any]] = []
        blockers: list[dict[str, Any]] = []

        def fail(code: str, message: str, *, block: bool = True) -> None:
            failures.append({"stage": "production", "code": code, "message": message})
            if block:
                blockers.append({"stage": "production", "code": code, "message": message})

        if not run_dir.is_dir():
            fail("production_run_missing", f"production run directory not found: {run_dir}")
            return {**result, "failures": failures, "blockers": blockers}

        marker, marker_error = read_json_object(marker_path)
        if marker is None:
            fail(
                "production_marker_invalid",
                f"production run marker is missing or unreadable: {marker_error}",
            )
            return {**result, "failures": failures, "blockers": blockers}
        if (
            marker.get("owner") != PRODUCTION_MARKER_OWNER
            or marker.get("schema_version") != "1.0"
            or marker.get("run_id") != run_dir.name
        ):
            fail(
                "production_marker_invalid",
                f"production run marker does not identify this run: {marker_path}",
            )
            return {**result, "failures": failures, "blockers": blockers}

        plan_path = run_dir / "plan.json"
        request_path = run_dir / "request.json"
        state_path = run_dir / "state" / "production-state.json"
        report_path = run_dir / "reports" / "production-report.json"
        manifest_path = run_dir / "manifest.json"
        gate_path = run_dir / "reports" / "gate-report.json"
        thermal_path = run_dir / "reports" / "thermal.json"
        result.update(
            {
                "plan_path": str(plan_path) if plan_path.is_file() else None,
                "request_path": str(request_path) if request_path.is_file() else None,
                "state_path": str(state_path) if state_path.is_file() else None,
                "report_path": str(report_path) if report_path.is_file() else None,
                "manifest_path": str(manifest_path) if manifest_path.is_file() else None,
                "gate_report_path": str(gate_path) if gate_path.is_file() else None,
                "thermal_report_path": str(thermal_path) if thermal_path.is_file() else None,
            }
        )

        old_root = old_production_root_from_run(run_dir)
        request, _ = read_json_object(request_path) if request_path.is_file() else (None, None)
        plan, plan_error = read_json_object(plan_path) if plan_path.is_file() else (None, "missing")
        state, _ = read_json_object(state_path) if state_path.is_file() else (None, None)
        report, report_error = (
            read_json_object(report_path) if report_path.is_file() else (None, "missing")
        )
        gate_report, _ = read_json_object(gate_path) if gate_path.is_file() else (None, None)
        thermal_file, _ = read_json_object(thermal_path) if thermal_path.is_file() else (None, None)

        identity_payload = _get_dict(plan)
        if plan is None and state is not None:
            identity_payload = state
        plan_canonical = identity_payload.get("production_canonical_sha256")
        plan_raw = identity_payload.get("production_sha256")
        stale_reasons: list[str] = []
        if (
            identity.canonical_sha256 is not None
            and isinstance(plan_canonical, str)
            and plan_canonical != identity.canonical_sha256
        ):
            stale_reasons.append("production_input_changed")
        if (
            identity.raw_sha256 is not None
            and isinstance(plan_raw, str)
            and plan_raw != identity.raw_sha256
            and "production_input_changed" not in stale_reasons
        ):
            stale_reasons.append("production_file_changed")
        if plan is None and state is not None and identity.canonical_sha256 is not None:
            state_canonical = state.get("production_canonical_sha256")
            if isinstance(state_canonical, str) and state_canonical != identity.canonical_sha256:
                if "production_input_changed" not in stale_reasons:
                    stale_reasons.append("production_input_changed")

        thermal_reason = _thermal_abort_reason(report, state, thermal_file)
        if thermal_reason is not None:
            result["thermal_aborted"] = True
            result["reasons"].append("thermal_aborted")
            blockers.append(
                {
                    "stage": "production",
                    "code": "thermal_aborted",
                    "message": "Production render was aborted by thermal protection; "
                    "it is never retried automatically",
                }
            )
            failures.append(
                {
                    "stage": "production",
                    "code": "thermal_aborted",
                    "message": f"Production render aborted: {thermal_reason}",
                }
            )

        result["stale"] = bool(stale_reasons)
        result["reasons"] = list(dict.fromkeys(result["reasons"] + stale_reasons))

        if request_path.is_file() and request is None:
            fail("production_request_invalid", "production request.json is unreadable")
            return {**result, "failures": failures, "blockers": blockers}

        if report_path.is_file() and report is None:
            fail(
                "production_report_invalid",
                f"production report is unreadable: {report_error}",
            )
            return {**result, "failures": failures, "blockers": blockers}

        if report is not None and report.get("status") == "completed":
            output_value = report.get("output_path")
            output_path: Path | None = None
            if isinstance(output_value, str) and output_value:
                rebased = resolve_rebased_path(
                    output_value, root=self.layout.root, old_root=old_root
                )
                if rebased.is_file():
                    output_path = rebased
            output_sha = report.get("output_sha256")
            output_size = report.get("output_size_bytes")
            if output_path is None and isinstance(output_sha, str):
                output_path = find_file_by_hash_size(
                    self.layout.root,
                    sha256=output_sha,
                    size_bytes=output_size if isinstance(output_size, int) else None,
                )
            result["output_path"] = (
                str(output_path)
                if output_path
                else (str(output_value) if isinstance(output_value, str) else None)
            )
            result["output_sha256"] = output_sha if isinstance(output_sha, str) else None
            result["output_size_bytes"] = output_size if isinstance(output_size, int) else None
            if output_path is None or not isinstance(output_sha, str):
                fail(
                    "delivery_artifact_missing",
                    "production report marks completion but the delivered MP4 is missing",
                )
            else:
                try:
                    actual_sha = sha256_file(output_path)
                    actual_size = output_path.stat().st_size
                except OSError as exc:
                    fail("delivery_artifact_unreadable", f"delivery artifact cannot be read: {exc}")
                else:
                    if actual_sha != output_sha or (
                        isinstance(output_size, int) and actual_size != output_size
                    ):
                        fail(
                            "delivery_artifact_changed",
                            "delivered MP4 differs from the recorded SHA-256/size",
                        )
            if not manifest_path.is_file():
                fail(
                    "production_manifest_missing",
                    "production claims completion but manifest.json is missing",
                )
            else:
                try:
                    manifest = load_manifest(manifest_path)
                    validation = validate_manifest(manifest, artifact_root=run_dir)
                except (ManifestError, OSError, ValueError) as exc:
                    fail("production_manifest_invalid", f"production manifest is invalid: {exc}")
                else:
                    if not validation.ok:
                        details = "; ".join(
                            f"{issue.code}:{issue.path}" for issue in validation.issues[:5]
                        )
                        fail(
                            "production_manifest_invalid",
                            f"production manifest validation failed: {details}",
                        )
                    elif manifest.run_id != run_dir.name:
                        fail(
                            "production_manifest_invalid",
                            "production manifest run_id does not match its directory",
                        )
                    elif (
                        identity.canonical_sha256 is not None
                        and manifest.project_sha256 != identity.canonical_sha256
                    ):
                        fail(
                            "production_manifest_stale",
                            "production manifest project hash differs from current inputs",
                        )
                    metadata = _get_dict(manifest.metadata)
                    final_output = _get_dict(metadata.get("final_output"))
                    if isinstance(output_sha, str) and final_output.get("sha256") != output_sha:
                        fail(
                            "delivery_artifact_changed",
                            "production manifest output hash differs from production report",
                        )
                    meta_handoff = metadata.get("audio_handoff_sha256")
                    current_handoff = audio.get("handoff_sha256")
                    if (
                        isinstance(meta_handoff, str)
                        and isinstance(current_handoff, str)
                        and meta_handoff != current_handoff
                        and "audio_handoff_changed" not in result["reasons"]
                    ):
                        result["reasons"].append("audio_handoff_changed")
                        result["stale"] = True
            if report.get("gate_ok") is not True:
                fail("production_gate_failed", "production report records failed gates")
            gate_results = _get_list(report.get("gate_results"))
            failed_gates = [
                str(_get_dict(gate).get("gate") or "gate")
                for gate in gate_results
                if _get_dict(gate).get("status") not in _STAGE6_GATE_PASS_STATUSES
            ]
            if failed_gates:
                fail(
                    "production_gate_failed",
                    "production gates not passed: " + ", ".join(failed_gates),
                )
            final_qa = _get_dict(report.get("final_qa"))
            result["final_qa_ok"] = bool(final_qa.get("ok")) if final_qa else False
            if not final_qa or final_qa.get("ok") is not True:
                fail("production_qa_failed", "production final QA did not pass")
            result["gate_ok"] = report.get("gate_ok") is True
            result["video_reused"] = report.get("video_reused")
            result["video_cache"] = report.get("video_cache")
            result["remux_cache"] = report.get("remux_cache")
            if isinstance(report.get("output_path"), str) and result["output_path"]:
                pass
            video_report = report.get("video")
            if isinstance(video_report, dict) and isinstance(video_report.get("path"), str):
                result["video_path"] = video_report.get("path")

            verified_internal = not blockers and not failures and not result["thermal_aborted"]
            if verified_internal:
                result["verified"] = True
                if result["stale"] or result["reasons"]:
                    result["status"] = "stale"
                    if not result["reasons"]:
                        result["reasons"].append("production_input_changed")
                    blockers.append(
                        {
                            "stage": "production",
                            "code": "production_input_changed",
                            "message": "Production evidence is stale for the current "
                            "production inputs; preserve the old run and start a new run",
                        }
                    )
                else:
                    result["status"] = "completed"
            else:
                result["status"] = "thermal_aborted" if result["thermal_aborted"] else "invalid"
            result["failures"] = failures
            result["blockers"] = blockers
            return result

        # Not a completed report. Handle declared terminal states and partial runs.
        report_status = _text(report.get("status")) if report is not None else None
        state_status = _text(state.get("status")) if state is not None else None
        if report_status == "completed" or state_status == "published":
            fail(
                "production_report_missing",
                "production state claims publication but no completed production report exists",
            )
            result["status"] = "invalid"
        elif result["thermal_aborted"]:
            result["status"] = "thermal_aborted"
        elif report_status in {"failed", "cancelled"}:
            result["status"] = "failed" if report_status == "failed" else "cancelled"
            issues = _get_list(report.get("issues")) if report is not None else []
            for issue in issues[:10]:
                entry = _get_dict(issue)
                code = str(entry.get("code") or "production_failed")
                if code == "thermal_abort":
                    continue
                failures.append(
                    {
                        "stage": "production",
                        "code": code,
                        "message": str(entry.get("message") or code),
                    }
                )
                blockers.append(
                    {
                        "stage": "production",
                        "code": code,
                        "message": str(entry.get("message") or code),
                    }
                )
            if report_status == "failed" and not issues:
                fail("production_failed", "production run failed")
        elif state_status == "gate_failed" or report_status == "gate_failed":
            fail("production_gate_failed", "production gates failed before rendering")
            if gate_report is not None:
                for gate in _get_list(gate_report.get("gate_results")):
                    gate_entry = _get_dict(gate)
                    if gate_entry.get("status") not in _STAGE6_GATE_PASS_STATUSES:
                        for issue in _get_list(gate_entry.get("issues"))[:5]:
                            entry = _get_dict(issue)
                            code = str(entry.get("code") or "gate_failed")
                            failures.append(
                                {
                                    "stage": "production",
                                    "code": code,
                                    "message": str(entry.get("message") or code),
                                }
                            )
            result["status"] = "failed"
        elif result["stale"]:
            result["status"] = "stale"
            blockers.append(
                {
                    "stage": "production",
                    "code": "production_input_changed",
                    "message": "Production workspace is stale for the current production "
                    "inputs; preserve the old run and start a new run",
                }
            )
        else:
            result["status"] = "partial"
            result["resumable"] = True
            if not result["reasons"]:
                result["reasons"].append("production_interrupted")
        if result["stale"] and result["status"] not in {"stale"}:
            if not any(item.get("code") == "production_input_changed" for item in blockers):
                blockers.append(
                    {
                        "stage": "production",
                        "code": "production_input_changed",
                        "message": "Production workspace is stale for the current inputs",
                    }
                )
        result["failures"] = failures
        result["blockers"] = blockers
        return result

    def _verify_legacy_delivery(self) -> dict[str, Any] | None:
        manifest_path = self.layout.legacy_deliverables_manifest
        if manifest_path is None:
            legacy = self.layout.legacy_production_manifest
            if legacy is None:
                return None
            payload, _ = read_json_object(legacy)
            if payload is None:
                return {
                    "verified": False,
                    "reason": "legacy_production_manifest_unreadable",
                    "manifest_path": str(legacy),
                }
            deliverable = payload.get("deliverable") or payload.get("output")
            video = _get_dict(payload.get("video"))
            sha = video.get("sha256")
            size = video.get("size_bytes")
            if not isinstance(deliverable, str) or not isinstance(sha, str):
                return None
            path = resolve_rebased_path(deliverable, root=self.layout.root, old_root=None)
            if not path.is_file():
                path = self.layout.root / "deliverables" / Path(deliverable).name
            if not path.is_file():
                return {
                    "verified": False,
                    "reason": "legacy_delivery_missing",
                    "manifest_path": str(legacy),
                    "output_path": str(path),
                }
            try:
                ok = sha256_file(path) == sha and (
                    not isinstance(size, int) or path.stat().st_size == size
                )
            except OSError:
                ok = False
            return {
                "verified": ok,
                "reason": None if ok else "legacy_delivery_hash_mismatch",
                "manifest_path": str(legacy),
                "output_path": str(path),
                "output_sha256": sha,
                "output_size_bytes": size if isinstance(size, int) else path.stat().st_size,
                "source": "production.json",
            }
        payload, error = read_json_object(manifest_path)
        if payload is None:
            return {
                "verified": False,
                "reason": "deliverables_manifest_invalid",
                "error": error,
                "manifest_path": str(manifest_path),
            }
        final_mp4 = _get_dict(payload.get("final_mp4"))
        raw_path = final_mp4.get("path")
        sha = final_mp4.get("sha256")
        size = final_mp4.get("size_bytes")
        if not isinstance(raw_path, str) or not isinstance(sha, str):
            return {
                "verified": False,
                "reason": "deliverables_manifest_invalid",
                "manifest_path": str(manifest_path),
            }
        path = resolve_rebased_path(raw_path, root=self.layout.root, old_root=None)
        if not path.is_file():
            path = self.layout.root / "deliverables" / Path(raw_path).name
        if not path.is_file():
            return {
                "verified": False,
                "reason": "delivery_artifact_missing",
                "manifest_path": str(manifest_path),
                "output_path": str(path),
            }
        try:
            actual_sha = sha256_file(path)
            actual_size = path.stat().st_size
        except OSError as exc:
            return {
                "verified": False,
                "reason": f"delivery_artifact_unreadable: {exc}",
                "manifest_path": str(manifest_path),
                "output_path": str(path),
            }
        if actual_sha != sha or (isinstance(size, int) and actual_size != size):
            return {
                "verified": False,
                "reason": "delivery_artifact_changed",
                "manifest_path": str(manifest_path),
                "output_path": str(path),
            }
        return {
            "verified": True,
            "reason": None,
            "manifest_path": str(manifest_path),
            "output_path": str(path),
            "output_sha256": sha,
            "output_size_bytes": size if isinstance(size, int) else actual_size,
            "source": "deliverables_manifest",
        }

    def build_production(
        self,
        spec: dict[str, Any],
        stage3: dict[str, Any],
        audio: dict[str, Any],
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        identity = self.layout.identity
        evaluated = [
            self._evaluate_production_run(candidate, identity, audio)
            for candidate in self.layout.production_candidates
        ]
        legacy = self._verify_legacy_delivery()
        if not evaluated:
            status = "pending"
            if spec.get("status") != "completed" and not (
                legacy is not None and legacy.get("verified")
            ):
                status = "blocked"
            production: dict[str, Any] = {
                "status": status,
                "verified": False,
                "stale": False,
                "resumable": False,
                "thermal_aborted": False,
                "run_dir": None,
                "run_id": None,
                "workspace_root": None,
                "output_path": None,
                "output_sha256": None,
                "output_size_bytes": None,
                "reasons": ["production_run_missing"],
                "failures": [],
            }
            if (
                legacy is not None
                and legacy.get("verified")
                and spec.get("status") in {"completed", "pending"}
            ):
                production.update(
                    {
                        "status": "completed_legacy",
                        "verified": True,
                        "output_path": legacy.get("output_path"),
                        "output_sha256": legacy.get("output_sha256"),
                        "output_size_bytes": legacy.get("output_size_bytes"),
                        "reasons": ["legacy_delivery_manifest"],
                    }
                )
                if isinstance(legacy.get("manifest_path"), str):
                    self.add_artifact(
                        Path(legacy["manifest_path"]),
                        stage="production",
                        role="legacy_deliverables_manifest",
                    )
                if isinstance(legacy.get("output_path"), str):
                    self.add_artifact(
                        Path(legacy["output_path"]),
                        stage="delivery",
                        role="final_mp4",
                    )
            elif legacy is not None and not legacy.get("verified"):
                failures = [
                    {
                        "stage": "delivery",
                        "code": str(legacy.get("reason") or "legacy_delivery_invalid"),
                        "message": "existing delivery manifest failed verification",
                    }
                ]
                self.add_failure(**failures[0])
                self.add_blocker(
                    stage="delivery",
                    code=str(legacy.get("reason") or "legacy_delivery_invalid"),
                    message="existing delivery artifact failed verification",
                    path=str(legacy.get("manifest_path")) if legacy.get("manifest_path") else None,
                )
            delivery = self._delivery_result(production, legacy)
            return production, delivery

        current = [
            item
            for item in evaluated
            if not item.get("stale") and item.get("status") in {"completed", "partial"}
        ]
        completed_current = [item for item in current if item.get("status") == "completed"]
        if completed_current:
            selected = completed_current[0]
        elif current:
            selected = current[0]
        else:
            selected = next(
                (item for item in evaluated if item.get("status") == "stale"),
                evaluated[0],
            )
        for blocker in selected.get("blockers", []):
            self.add_blocker(**blocker)
        for failure in selected.get("failures", []):
            self.add_failure(**failure)
        for role, key in (
            ("production_plan", "plan_path"),
            ("production_request", "request_path"),
            ("production_state", "state_path"),
            ("production_report", "report_path"),
            ("production_manifest", "manifest_path"),
            ("production_gate_report", "gate_report_path"),
            ("production_thermal_report", "thermal_report_path"),
        ):
            value = selected.get(key)
            if isinstance(value, str):
                self.add_artifact(
                    Path(value),
                    stage="production",
                    role=role,
                    verified=bool(selected.get("verified")),
                )
        if isinstance(selected.get("output_path"), str):
            self.add_artifact(
                Path(selected["output_path"]),
                stage="delivery",
                role="final_mp4",
                verified=bool(selected.get("verified")),
            )
        production = {
            "status": selected.get("status"),
            "verified": bool(selected.get("verified")),
            "stale": bool(selected.get("stale")),
            "resumable": bool(selected.get("resumable")),
            "thermal_aborted": bool(selected.get("thermal_aborted")),
            "run_dir": selected.get("run_dir"),
            "run_id": selected.get("run_id"),
            "workspace_root": selected.get("workspace_root"),
            "plan_path": selected.get("plan_path"),
            "request_path": selected.get("request_path"),
            "report_path": selected.get("report_path"),
            "manifest_path": selected.get("manifest_path"),
            "gate_report_path": selected.get("gate_report_path"),
            "thermal_report_path": selected.get("thermal_report_path"),
            "output_path": selected.get("output_path"),
            "output_sha256": selected.get("output_sha256"),
            "output_size_bytes": selected.get("output_size_bytes"),
            "video_path": selected.get("video_path"),
            "video_reused": selected.get("video_reused"),
            "gate_ok": selected.get("gate_ok"),
            "final_qa_ok": selected.get("final_qa_ok"),
            "video_cache": selected.get("video_cache"),
            "remux_cache": selected.get("remux_cache"),
            "reasons": selected.get("reasons") or [],
            "failures": selected.get("failures") or [],
            "candidate_count": len(evaluated),
        }
        if (
            production["status"] == "failed"
            and production.get("verified") is False
            and not production.get("failures")
        ):
            production["failures"] = []
        delivery = self._delivery_result(production, legacy)
        return production, delivery

    def _delivery_result(
        self,
        production: dict[str, Any],
        legacy: dict[str, Any] | None,
    ) -> dict[str, Any]:
        production_status = str(production.get("status") or "pending")
        if production_status == "completed" and production.get("verified"):
            result = {
                "status": "completed",
                "verified": True,
                "output_path": production.get("output_path"),
                "output_sha256": production.get("output_sha256"),
                "output_size_bytes": production.get("output_size_bytes"),
                "verification_source": "stage6_production",
                "reasons": ["production_delivery_verified"],
            }
            if isinstance(result["output_path"], str):
                self.add_artifact(
                    Path(result["output_path"]),
                    stage="delivery",
                    role="final_mp4",
                    verified=True,
                )
            if isinstance(production.get("manifest_path"), str):
                self.add_artifact(
                    Path(production["manifest_path"]),
                    stage="delivery",
                    role="production_manifest",
                    verified=True,
                )
            return result
        if production_status == "completed_legacy" and production.get("verified"):
            return {
                "status": "completed",
                "verified": True,
                "output_path": production.get("output_path"),
                "output_sha256": production.get("output_sha256"),
                "output_size_bytes": production.get("output_size_bytes"),
                "verification_source": "legacy_delivery_manifest",
                "reasons": ["legacy_delivery_verified"],
            }
        if production.get("thermal_aborted"):
            return {
                "status": "blocked",
                "verified": False,
                "output_path": None,
                "output_sha256": None,
                "output_size_bytes": None,
                "verification_source": None,
                "reasons": ["thermal_aborted"],
            }
        if production.get("stale") or production_status == "stale":
            if legacy is not None and not legacy.get("verified"):
                failures = [
                    {
                        "stage": "delivery",
                        "code": str(legacy.get("reason") or "delivery_evidence_invalid"),
                        "message": "existing delivery artifact failed verification",
                    }
                ]
                for failure in failures:
                    self.add_failure(**failure)
            return {
                "status": "stale",
                "verified": False,
                "output_path": None,
                "output_sha256": None,
                "output_size_bytes": None,
                "verification_source": None,
                "reasons": ["production_input_changed"],
            }
        if production.get("failures"):
            return {
                "status": "blocked",
                "verified": False,
                "output_path": None,
                "output_sha256": None,
                "output_size_bytes": None,
                "verification_source": None,
                "reasons": [str(item.get("code")) for item in production["failures"][:5]],
            }
        if legacy is not None and production_status == "pending" and legacy.get("verified"):
            return {
                "status": "completed",
                "verified": True,
                "output_path": legacy.get("output_path"),
                "output_sha256": legacy.get("output_sha256"),
                "output_size_bytes": legacy.get("output_size_bytes"),
                "verification_source": "legacy_delivery_manifest",
                "reasons": ["legacy_delivery_verified"],
            }
        return {
            "status": "pending",
            "verified": False,
            "output_path": None,
            "output_sha256": None,
            "output_size_bytes": None,
            "verification_source": None,
            "reasons": ["delivery_pending"],
        }

    # ------------------------------------------------------------------- overall
    def _next_action(
        self,
        *,
        spec: dict[str, Any],
        stills: dict[str, Any],
        review: dict[str, Any],
        audio: dict[str, Any],
        production: dict[str, Any],
        delivery: dict[str, Any],
        current_stage: str,
    ) -> tuple[str, str]:
        root = str(self.layout.root)
        if current_stage == "completed":
            return (
                "Production delivery is verified; no further render is required.",
                _workflow_command("report", root, "--json"),
            )
        if current_stage == "spec":
            return (
                "Create or repair production_spec.json and studio_production.json "
                "before starting stills.",
                _workflow_command("preflight", root, "--json"),
            )
        if current_stage == "stills":
            if stills.get("thermal_aborted"):
                return (
                    "Wait for host cooldown, review the Stage 3 thermal report, then "
                    "explicitly start a NEW stills run; thermal-aborted work is not retried.",
                    _workflow_command("status", root, "--json"),
                )
            if stills.get("stale"):
                return (
                    "Production inputs changed: preserve the old run and start a new "
                    "stills run (incremental still cache remains active).",
                    _workflow_command("stills", root, "--new-run", "--execute", "--json"),
                )
            if stills.get("status") == "partial" and stills.get("run_dir"):
                return (
                    "Resume the incomplete Stage 3 stills run; verified receipts are "
                    "reused and only missing frames are rendered.",
                    _workflow_command("resume", root, "--execute", "--json"),
                )
            return (
                "Render representative stills for one initial selected set.",
                _workflow_command("stills", root, "--execute", "--json"),
            )
        if current_stage == "review":
            review_root = review.get("review_root") or str(self.layout.default_review_root)
            if review.get("contact_sheet_report"):
                return (
                    "Inspect contact sheets and approve or reject selected frames; "
                    "approval is a human decision and is never automatic.",
                    _workflow_command("review", root, "--action", "status", "--json"),
                )
            return (
                "Build contact sheets for visual review, then approve selected frames.",
                _workflow_command(
                    "review",
                    root,
                    "--action",
                    "sheet",
                    "--review-root",
                    review_root,
                    "--execute",
                    "--json",
                ),
            )
        if current_stage == "audio":
            handoff = audio.get("handoff_path") or str(self.layout.default_audio_handoff_path)
            plan = audio.get("plan_path") or (
                str(self.layout.audio_plan_path) if self.layout.audio_plan_path else None
            )
            if audio.get("status") == "invalid" or audio.get("status") == "blocked":
                return (
                    "Repair or regenerate a validated AAC audio handoff before final production.",
                    _workflow_command(
                        "audio",
                        root,
                        "--action",
                        "validate",
                        "--handoff",
                        handoff,
                        "--execute",
                        "--json",
                    ),
                )
            if plan:
                return (
                    "Prepare the validated AAC audio master/handoff using the audio plan.",
                    _workflow_command(
                        "audio",
                        root,
                        "--action",
                        "master",
                        "--plan",
                        plan,
                        "--handoff",
                        handoff,
                        "--execute",
                        "--json",
                    ),
                )
            return (
                "Validate and prepare the audio handoff before final production.",
                _workflow_command(
                    "audio",
                    root,
                    "--action",
                    "master",
                    "--handoff",
                    handoff,
                    "--execute",
                    "--json",
                ),
            )
        if current_stage == "production":
            if production.get("thermal_aborted"):
                return (
                    "Wait for host cooldown, inspect thermal reports, and explicitly "
                    "start a new final production run; thermal-aborted runs are not retried.",
                    _workflow_command("status", root, "--json"),
                )
            output = production.get("output_path") or str(self.layout.default_output_path)
            if production.get("stale"):
                return (
                    "Production inputs changed: preserve the old run and start a new "
                    "final production run (video/final-mux caches remain active).",
                    _workflow_command(
                        "finalize",
                        root,
                        "--new-run",
                        "--output",
                        output,
                        "--execute",
                        "--json",
                    ),
                )
            if production.get("status") == "partial" and production.get("run_dir"):
                return (
                    "Resume the incomplete Stage 6 production run with verified workspace reuse.",
                    _workflow_command("resume", root, "--execute", "--json"),
                )
            return (
                "Run final production with gates, thermal protection, AAC remux and QA.",
                _workflow_command(
                    "finalize",
                    root,
                    "--output",
                    output,
                    "--execute",
                    "--json",
                ),
            )
        return (
            "Verify the delivery artifact and production manifest before handoff.",
            _workflow_command("status", root, "--json"),
        )

    def build(self) -> dict[str, Any]:
        spec = self.build_spec()
        stills = self.build_stills(spec)
        review = self.build_review(spec, stills)
        audio = self.build_audio()
        production, delivery = self.build_production(spec, stills, audio)

        if (
            production.get("status") == "completed_legacy"
            and production.get("verified")
            and spec.get("status") != "completed"
            and self.layout.identity.source_format is None
            and self.layout.legacy_production_manifest is not None
        ):
            spec["status"] = "completed_legacy"
            spec["verified"] = True
            spec["legacy_standalone"] = True
            self.blockers = [
                item
                for item in self.blockers
                if not (
                    item.get("stage") == "spec" and item.get("code") in {"production_spec_missing"}
                )
            ]
            self.failures = [
                item
                for item in self.failures
                if not (
                    item.get("stage") == "spec" and item.get("code") in {"production_spec_missing"}
                )
            ]
            if spec.get("issues"):
                spec["issues"] = [
                    item
                    for item in spec["issues"]
                    if isinstance(item, dict) and item.get("code") != "production_spec_missing"
                ]
        stages = {
            "spec": spec,
            "stills": stills,
            "review": review,
            "audio": audio,
            "production": production,
            "delivery": delivery,
        }
        completed_stages = [
            name
            for name in STAGE_ORDER
            if stages[name].get("status") in {"completed", "completed_legacy"}
            and stages[name].get("verified")
        ]
        # Legacy delivery with a valid standalone manifest is an explicit verified
        # completion path when no Stage 6 run exists.
        if (
            production.get("status") == "completed_legacy"
            and production.get("verified")
            and "production" not in completed_stages
        ):
            completed_stages.append("production")
            completed_stages.append("delivery")
        if (
            delivery.get("status") == "completed"
            and delivery.get("verified")
            and "delivery" not in completed_stages
        ):
            completed_stages.append("delivery")
        completed_set = set(completed_stages)
        completed_stages = [name for name in STAGE_ORDER if name in completed_set]

        current_stage = "completed"
        legacy_standalone_done = (
            bool(spec.get("legacy_standalone"))
            and delivery.get("status") == "completed"
            and bool(delivery.get("verified"))
        )
        if not legacy_standalone_done:
            for name in STAGE_ORDER:
                if name not in completed_stages:
                    current_stage = name
                    break
        pending_operations: list[str] = []
        if "spec" not in completed_stages:
            pending_operations.append("prepare_production")
        if "stills" not in completed_stages:
            pending_operations.append("stills")
        if "review" not in completed_stages:
            if review.get("status") in {"needs_review", "stale_approvals", "rejected"}:
                pending_operations.append("review_approvals")
            else:
                pending_operations.append("review")
        if "audio" not in completed_stages:
            pending_operations.append("audio")
        if "production" not in completed_stages:
            pending_operations.append("finalize")
        if "delivery" not in completed_stages:
            pending_operations.append("verify_delivery")
        if current_stage == "completed":
            pending_operations = []

        if self.check_persisted:
            persisted = _persisted_status_check(self.layout.status_file_path)
        else:
            persisted = {
                "path": str(self.layout.status_file_path),
                "present": self.layout.status_file_path.is_file(),
                "state": "not_checked",
                "trusted": False,
                "derived_not_authoritative": True,
            }
        if persisted.get("state") in {"tampered", "corrupt"}:
            self.add_blocker(
                stage="workflow_status",
                code="workflow_status_tampered"
                if persisted.get("state") == "tampered"
                else "workflow_status_corrupt",
                message=(
                    "persisted workflow-status.json failed integrity verification; "
                    "it is ignored and must not be treated as completion proof"
                ),
                path=str(self.layout.status_file_path),
            )
            self.add_failure(
                stage="workflow_status",
                code="workflow_status_tampered"
                if persisted.get("state") == "tampered"
                else "workflow_status_corrupt",
                message="persisted workflow-status.json failed integrity verification",
                path=str(self.layout.status_file_path),
            )

        next_action, next_command = self._next_action(
            spec=spec,
            stills=stills,
            review=review,
            audio=audio,
            production=production,
            delivery=delivery,
            current_stage=current_stage,
        )
        if review.get("status") in {"pending", "needs_review", "stale_approvals", "rejected"} and (
            review.get("pending_frames")
        ):
            next_action = f"{next_action} Pending review frames: " + ", ".join(
                str(frame) for frame in review["pending_frames"][:20]
            )

        invalid_present = any(
            stages[name].get("status") in CRITICAL_STAGE_STATUSES for name in STAGE_ORDER
        )
        if self.failures or invalid_present or persisted.get("state") in {"tampered", "corrupt"}:
            verification_state = "failed"
        elif current_stage == "completed":
            verification_state = "verified"
        else:
            verification_state = "partial"

        video_status = {
            "status": production.get("status"),
            "delivery_verified": bool(delivery.get("verified")),
            "delivery_status": delivery.get("status"),
            "output_path": delivery.get("output_path") or production.get("output_path"),
            "output_sha256": delivery.get("output_sha256") or production.get("output_sha256"),
            "output_size_bytes": delivery.get("output_size_bytes")
            or production.get("output_size_bytes"),
            "verification_source": delivery.get("verification_source"),
            "production_run_dir": production.get("run_dir"),
            "production_report_path": production.get("report_path"),
            "production_manifest_path": production.get("manifest_path"),
            "video_reused": production.get("video_reused"),
            "thermal_aborted": bool(production.get("thermal_aborted")),
            "stale": bool(production.get("stale")),
            "video_cache": production.get("video_cache"),
            "remux_cache": production.get("remux_cache"),
        }
        from ..production.renderer_policy import resolve_renderer_from_file

        renderer_selection = resolve_renderer_from_file(self.layout.identity.studio_path)
        renderer_payload = renderer_selection.to_dict()
        if not renderer_selection.supported:
            if not any(
                isinstance(item, dict) and item.get("code") == "renderer_unsupported"
                for item in self.blockers
            ):
                self.blockers.append(
                    {
                        "stage": "spec",
                        "code": "renderer_unsupported",
                        "message": "; ".join(renderer_selection.errors)
                        or "unsupported renderer selection",
                        "renderer": renderer_payload,
                    }
                )
        status: dict[str, Any] = {
            "schema_version": WORKFLOW_STATUS_SCHEMA_VERSION,
            "generated_at": utc_now_iso(),
            "derived_not_authoritative": True,
            "production": {
                "id": self.layout.identity.production_id,
                "title": self.layout.identity.title,
                "root": str(self.layout.root),
                "canonical_sha256": self.layout.identity.canonical_sha256,
                "raw_sha256": self.layout.identity.raw_sha256,
                "production_spec_path": spec.get("production_spec_path"),
                "studio_production_path": spec.get("studio_production_path"),
                "shot_manifest_path": spec.get("shot_manifest_path"),
                "renderer": renderer_payload,
            },
            "current_stage": current_stage,
            "completed_stages": completed_stages,
            "pending_operations": pending_operations,
            "blockers": self.blockers,
            "stages": stages,
            "artifacts": self.artifacts,
            "review_status": {
                "status": review.get("status"),
                "counts": review.get("counts"),
                "approved_frames": review.get("approved_frames"),
                "pending_frames": review.get("pending_frames"),
                "stale_frames": review.get("stale_frames"),
                "rejected_frames": review.get("rejected_frames"),
                "review_root": review.get("review_root"),
                "ledger_path": review.get("ledger_path"),
                "contact_sheet_report": review.get("contact_sheet_report"),
                "stale": bool(review.get("stale")),
            },
            "audio_status": {
                "status": audio.get("status"),
                "handoff_path": audio.get("handoff_path"),
                "handoff_sha256": audio.get("handoff_sha256"),
                "validation_status": audio.get("validation_status"),
                "delivery_codec": audio.get("delivery_codec"),
                "aac_ready": audio.get("aac_ready"),
                "aac_path": audio.get("aac_path"),
                "aac_sha256": audio.get("aac_sha256"),
                "plan_path": audio.get("plan_path"),
                "issues": audio.get("issues"),
            },
            "video_status": video_status,
            "next_recommended_action": next_action,
            "next_valid_command": next_command,
            "evidence_verification": {
                "state": verification_state,
                "verified_at": utc_now_iso(),
                "failures": self.failures,
                "checks": {
                    name: {
                        "status": stages[name].get("status"),
                        "verified": bool(stages[name].get("verified")),
                    }
                    for name in STAGE_ORDER
                },
            },
            "persisted_status": persisted,
        }
        return status


def derive_workflow_status(
    production_path: Path,
    *,
    overrides: ProductionOverrides | None = None,
    repo_root: Path | None = None,
    check_persisted: bool = True,
) -> tuple[dict[str, Any], ProductionLayout]:
    layout = discover_production_layout(
        production_path,
        overrides=overrides,
        repo_root=repo_root,
    )
    builder = StatusBuilder(layout, check_persisted=check_persisted)
    return builder.build(), layout


def build_workflow_status(
    production_path: Path,
    *,
    overrides: ProductionOverrides | None = None,
    repo_root: Path | None = None,
    check_persisted: bool = True,
) -> dict[str, Any]:
    status, _ = derive_workflow_status(
        production_path,
        overrides=overrides,
        repo_root=repo_root,
        check_persisted=check_persisted,
    )
    return status


def sanitize_status_for_persistence(status: dict[str, Any]) -> dict[str, Any]:
    payload: dict[str, Any] = {}
    for key, value in status.items():
        if key in {"integrity", "persisted_status"}:
            continue
        payload[key] = value
    payload["blockers"] = [
        item
        for item in _get_list(payload.get("blockers"))
        if not (isinstance(item, dict) and item.get("stage") == "workflow_status")
    ]
    evidence = _get_dict(payload.get("evidence_verification"))
    failures = [
        item
        for item in _get_list(evidence.get("failures"))
        if not (isinstance(item, dict) and item.get("stage") == "workflow_status")
    ]
    evidence = dict(evidence)
    evidence["failures"] = failures
    payload["evidence_verification"] = evidence
    return payload


def write_workflow_status(status: dict[str, Any], path: Path) -> dict[str, Any]:
    payload = sanitize_status_for_persistence(status)
    failures = _get_list(_get_dict(payload.get("evidence_verification")).get("failures"))
    evidence = _get_dict(payload.get("evidence_verification"))
    stages = _get_dict(payload.get("stages"))
    invalid = any(
        _get_dict(stages.get(name)).get("status") in CRITICAL_STAGE_STATUSES for name in STAGE_ORDER
    )
    if failures or invalid:
        evidence["state"] = "failed"
    elif payload.get("current_stage") == "completed":
        evidence["state"] = "verified"
    else:
        evidence["state"] = "partial"
    payload["evidence_verification"] = evidence
    digest = canonical_sha256(payload)
    payload["integrity"] = {
        "schema_version": WORKFLOW_STATUS_SCHEMA_VERSION,
        "algorithm": "sha256",
        "canonical_sha256": digest,
    }
    target = Path(path).expanduser().resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    atomic_write_json(target, payload)
    return payload


def persisted_artifact_checksum(payload: dict[str, Any]) -> str:
    return canonical_sha256(payload)
