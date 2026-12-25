"""Validated audio handoff manifest creation and verification."""

from __future__ import annotations

import json
from pathlib import Path

from ...utils.files import atomic_write_json, sha256_file
from .errors import AudioHandoffError
from .models import (
    AUDIO_SCHEMA_VERSION,
    AudioHandoff,
    AudioHandoffValidation,
    AudioIssue,
)


def load_handoff(path: Path) -> AudioHandoff:
    handoff_path = Path(path).expanduser().resolve()
    try:
        raw = json.loads(handoff_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise AudioHandoffError(f"unable to read audio handoff {handoff_path}: {exc}") from exc
    if not isinstance(raw, dict):
        raise AudioHandoffError("audio handoff must be a JSON object")
    try:
        return AudioHandoff.from_dict(raw)
    except (KeyError, TypeError, ValueError) as exc:
        raise AudioHandoffError(f"invalid audio handoff {handoff_path}: {exc}") from exc


def write_handoff(path: Path, handoff: AudioHandoff) -> Path:
    target = Path(path).expanduser().resolve()
    atomic_write_json(target, handoff.to_dict())
    return target


def _check_file(
    path_text: str,
    expected_sha: str | None,
    expected_size: int | None,
    field: str,
) -> AudioIssue | None:
    path = Path(path_text).expanduser().resolve()
    if not path.is_file():
        return AudioIssue(
            severity="error",
            code="handoff_file_missing",
            field=field,
            message=f"handoff file is missing: {path}",
        )
    try:
        current_sha = sha256_file(path)
        current_size = path.stat().st_size
    except OSError as exc:
        return AudioIssue(
            severity="error",
            code="handoff_file_unreadable",
            field=field,
            message=f"handoff file is unreadable: {exc}",
        )
    if expected_sha is not None and current_sha != expected_sha:
        return AudioIssue(
            severity="error",
            code="handoff_hash_mismatch",
            field=field,
            message=f"handoff file hash differs from recorded fingerprint: {path}",
            actual=current_sha,
            expected=expected_sha,
        )
    if expected_size is not None and current_size != expected_size:
        return AudioIssue(
            severity="error",
            code="handoff_size_mismatch",
            field=field,
            message=f"handoff file size differs from recorded fingerprint: {path}",
            actual=current_size,
            expected=expected_size,
        )
    return None


def validate_handoff(handoff: AudioHandoff, *, verify_files: bool = True) -> AudioHandoffValidation:
    issues: list[AudioIssue] = []
    if handoff.status != "passed":
        issues.append(
            AudioIssue(
                severity="error",
                code="handoff_not_passed",
                field="status",
                message=f"audio handoff status is {handoff.status}",
                actual=handoff.status,
                expected="passed",
            )
        )
    if handoff.wav_validation_status != "passed":
        issues.append(
            AudioIssue(
                severity="error",
                code="wav_validation_not_passed",
                field="wav_validation_status",
                message="handoff WAV validation did not pass",
                actual=handoff.wav_validation_status,
                expected="passed",
            )
        )
    if handoff.profile.delivery_codec == "aac":
        if handoff.aac_validation_status != "passed":
            issues.append(
                AudioIssue(
                    severity="error",
                    code="aac_validation_not_passed",
                    field="aac_validation_status",
                    message="handoff AAC post-encode validation did not pass",
                    actual=handoff.aac_validation_status,
                    expected="passed",
                )
            )
        if handoff.aac_path is None or handoff.aac_sha256 is None:
            issues.append(
                AudioIssue(
                    severity="error",
                    code="aac_delivery_missing",
                    field="aac_path",
                    message="AAC delivery profile requires a validated AAC handoff artifact",
                )
            )
    validation_files = [
        (handoff.wav_validation_path, "wav_validation_path"),
    ]
    if handoff.aac_validation_path is not None:
        validation_files.append((handoff.aac_validation_path, "aac_validation_path"))
    for path_text, field in validation_files:
        path = Path(path_text).expanduser().resolve()
        if not path.is_file():
            issues.append(
                AudioIssue(
                    severity="error",
                    code="validation_report_missing",
                    field=field,
                    message=f"handoff validation report is missing: {path}",
                )
            )
        else:
            try:
                raw = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError) as exc:
                issues.append(
                    AudioIssue(
                        severity="error",
                        code="validation_report_unreadable",
                        field=field,
                        message=f"handoff validation report is unreadable: {exc}",
                    )
                )
            else:
                if not isinstance(raw, dict) or raw.get("schema_version") != AUDIO_SCHEMA_VERSION:
                    issues.append(
                        AudioIssue(
                            severity="error",
                            code="validation_report_invalid",
                            field=field,
                            message="handoff validation report schema is invalid",
                        )
                    )
                elif raw.get("status") != "passed":
                    issues.append(
                        AudioIssue(
                            severity="error",
                            code="validation_report_failed",
                            field=field,
                            message="handoff validation report status is not passed",
                            actual=raw.get("status"),
                            expected="passed",
                        )
                    )
    if verify_files:
        file_checks: tuple[tuple[str | None, str | None, int | None, str], ...] = (
            (
                handoff.wav_path,
                handoff.wav_sha256,
                handoff.wav_size_bytes,
                "wav_path",
            ),
            (
                handoff.aac_path,
                handoff.aac_sha256,
                handoff.aac_size_bytes,
                "aac_path",
            ),
        )
        for file_path, sha, size, field in file_checks:
            if file_path is None:
                continue
            issue = _check_file(file_path, sha, size, field)
            if issue is not None:
                issues.append(issue)
    return AudioHandoffValidation(
        status="failed" if any(issue.severity == "error" for issue in issues) else "passed",
        handoff=handoff,
        issues=tuple(issues),
    )
