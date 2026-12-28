"""Content-addressed validation and validated-master caches for Stage 5."""

from __future__ import annotations

import json
import os
import shutil
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, ensure_dir, sha256_file
from ..cache_locks import cache_access_lock
from ..manifest import (
    ExecutionManifest,
    ManifestError,
    canonical_sha256,
    fingerprint_file,
    load_manifest,
    validate_manifest,
    write_manifest,
)
from .errors import AudioCacheError
from .models import (
    AUDIO_CACHE_NAMESPACE,
    AUDIO_MASTER_VERSION,
    AUDIO_SCHEMA_VERSION,
    AudioIssue,
    AudioMetrics,
    AudioProfile,
    AudioTimingBreakdown,
    AudioValidationReport,
    AVSyncMetrics,
    CueValidationResult,
    SilenceInterval,
)
from .workspace import AudioWorkspace


def fingerprint_path(path: Path) -> tuple[str, int]:
    target = Path(path).expanduser().resolve()
    if not target.is_file():
        raise AudioCacheError(f"audio input not found: {target}", code="input_missing")
    try:
        return sha256_file(target), target.stat().st_size
    except OSError as exc:
        raise AudioCacheError(f"unable to fingerprint audio input: {exc}") from exc


def validation_cache_key(
    *,
    artifact_fingerprint: tuple[str, int],
    profile: AudioProfile,
    plan_digest: str | None,
    toolchain_fingerprint: str,
    video_fingerprint: tuple[str, int] | None,
    cue_fingerprints: dict[str, tuple[str, int] | None],
    component: str,
) -> str:
    return canonical_sha256(
        {
            "namespace": AUDIO_CACHE_NAMESPACE,
            "schema_version": AUDIO_SCHEMA_VERSION,
            "kind": "validation",
            "component": component,
            "artifact_sha256": artifact_fingerprint[0],
            "artifact_size_bytes": artifact_fingerprint[1],
            "profile": profile.to_dict(),
            "plan_digest": plan_digest,
            "toolchain_fingerprint": toolchain_fingerprint,
            "video_fingerprint": (
                {"sha256": video_fingerprint[0], "size_bytes": video_fingerprint[1]}
                if video_fingerprint is not None
                else None
            ),
            "cue_fingerprints": {
                key: ({"sha256": value[0], "size_bytes": value[1]} if value is not None else None)
                for key, value in sorted(cue_fingerprints.items())
            },
        }
    )


def master_cache_key(
    *,
    profile: AudioProfile,
    plan_digest: str | None,
    source_fingerprints: tuple[dict[str, Any], ...],
    toolchain_fingerprint: str,
) -> str:
    return canonical_sha256(
        {
            "namespace": AUDIO_CACHE_NAMESPACE,
            "schema_version": AUDIO_SCHEMA_VERSION,
            "master_version": AUDIO_MASTER_VERSION,
            "kind": "master",
            "profile": profile.to_dict(),
            "plan_digest": plan_digest,
            "sources": list(source_fingerprints),
            "toolchain_fingerprint": toolchain_fingerprint,
        }
    )


def _repo_root() -> Path:
    return Path(__file__).resolve().parents[4]


def _manifest_root() -> Path:
    # Paths are stored relative to a virtual artifact root; use an absolute anchor only
    # for project_sha256 semantics. This is not a filesystem root used for writes.
    return _repo_root()


def _validate_entry_manifest(entry_dir: Path, key: str, kind: str) -> None:
    manifest_path = entry_dir / "manifest.json"
    if not manifest_path.is_file():
        raise AudioCacheError("cache manifest.json is missing")
    try:
        manifest = load_manifest(manifest_path)
    except (ManifestError, OSError) as exc:
        raise AudioCacheError(f"cache manifest is unreadable: {exc}") from exc
    validation = validate_manifest(manifest, artifact_root=entry_dir)
    if not validation.ok:
        summary = "; ".join(f"{issue.code}:{issue.path}" for issue in validation.issues)
        raise AudioCacheError(f"cache manifest validation failed: {summary}")
    if (
        manifest.metadata.get("cache_namespace") != AUDIO_CACHE_NAMESPACE
        or manifest.metadata.get("cache_key") != key
        or manifest.metadata.get("kind") != kind
        or manifest.metadata.get("schema_version") != AUDIO_SCHEMA_VERSION
    ):
        raise AudioCacheError("cache manifest metadata does not match request")


def _metrics_from_dict(data: dict[str, Any]) -> AudioMetrics:
    intervals_raw = data.get("silence_intervals", [])
    intervals = tuple(
        SilenceInterval(
            start_seconds=float(item["start_seconds"]),
            end_seconds=float(item["end_seconds"]),
        )
        for item in intervals_raw
        if isinstance(item, dict)
    )
    return AudioMetrics(
        codec=data.get("codec"),
        container=data.get("container"),
        sample_rate=data.get("sample_rate"),
        channels=data.get("channels"),
        channel_layout=data.get("channel_layout"),
        duration_seconds=data.get("duration_seconds"),
        start_time_seconds=data.get("start_time_seconds"),
        bit_rate=data.get("bit_rate"),
        integrated_lufs=data.get("integrated_lufs"),
        loudness_range_lu=data.get("loudness_range_lu"),
        true_peak_dbtp=data.get("true_peak_dbtp"),
        peak_dbfs=data.get("peak_dbfs"),
        clipping_sample_count=data.get("clipping_sample_count"),
        silence_intervals=intervals,
        silence_total_seconds=data.get("silence_total_seconds"),
        silence_ratio=data.get("silence_ratio"),
        analysis_passes=int(data.get("analysis_passes", 0)),
    )


def validation_report_from_payload(payload: dict[str, Any]) -> AudioValidationReport:
    profile_raw = payload.get("profile")
    profile = (
        AudioProfile.from_dict(profile_raw)
        if isinstance(profile_raw, dict)
        else AudioProfile.streaming()
    )
    issues = tuple(
        AudioIssue(
            severity=item.get("severity", "error"),
            code=str(item.get("code", "validation_error")),
            field=str(item.get("field", "")),
            message=str(item.get("message", "")),
            actual=item.get("actual"),
            expected=item.get("expected"),
            cue_id=item.get("cue_id"),
            scene_id=item.get("scene_id"),
        )
        for item in payload.get("issues", [])
        if isinstance(item, dict)
    )
    cue_results = tuple(
        CueValidationResult(
            cue_id=str(item["cue_id"]),
            kind=str(item["kind"]),
            scene_id=item.get("scene_id"),
            start_seconds=float(item["start_seconds"]),
            duration_seconds=float(item["duration_seconds"]),
            end_seconds=float(item["end_seconds"]),
            overlap_policy=item.get("overlap_policy"),
            overlap_seconds=float(item.get("overlap_seconds", 0.0)),
            overlap_with=tuple(str(v) for v in item.get("overlap_with", [])),
            source_duration_seconds=item.get("source_duration_seconds"),
            status=str(item.get("status", "ok")),
        )
        for item in payload.get("cue_results", [])
        if isinstance(item, dict)
    )
    av_raw = payload.get("av_sync", {})
    av_sync = AVSyncMetrics(
        audio_duration_seconds=av_raw.get("audio_duration_seconds"),
        video_duration_seconds=av_raw.get("video_duration_seconds"),
        duration_delta_seconds=av_raw.get("duration_delta_seconds"),
        audio_start_time_seconds=av_raw.get("audio_start_time_seconds"),
        video_start_time_seconds=av_raw.get("video_start_time_seconds"),
        start_offset_seconds=av_raw.get("start_offset_seconds"),
        video_has_audio=av_raw.get("video_has_audio"),
    )
    return AudioValidationReport(
        invocation_id=str(payload.get("invocation_id", "cached")),
        operation=str(payload.get("operation", "validate")),
        component=payload.get("component", "validate_input"),
        status=payload.get("status", "failed"),
        profile=profile,
        plan_digest=payload.get("plan_digest"),
        artifact_path=str(payload.get("artifact_path", "")),
        artifact_sha256=str(payload.get("artifact_sha256", "")),
        artifact_size_bytes=int(payload.get("artifact_size_bytes", 0)),
        cache_hit=bool(payload.get("cache_hit", False)),
        metrics=_metrics_from_dict(payload.get("metrics", {})),
        issues=issues,
        cue_results=cue_results,
        av_sync=av_sync,
        timing=AudioTimingBreakdown(),
        report_json_path=payload.get("report_json_path"),
        report_markdown_path=payload.get("report_markdown_path"),
        timing_json_path=payload.get("timing_json_path"),
        timing_markdown_path=payload.get("timing_markdown_path"),
    )


def _build_manifest(
    *,
    key: str,
    kind: str,
    stage_dir: Path,
    request_path: Path,
    output_paths: list[Path],
    metadata: dict[str, Any],
) -> None:
    manifest = ExecutionManifest(
        run_id=f"audio-{kind}-{key[:24]}",
        project_id="stickman-studio-audio",
        project_sha256=canonical_sha256(
            {"namespace": AUDIO_CACHE_NAMESPACE, "kind": kind, "key": key}
        ),
        inputs=(fingerprint_file(request_path, root=stage_dir),),
        outputs=tuple(fingerprint_file(path, root=stage_dir) for path in output_paths),
        metadata={
            "schema_version": AUDIO_SCHEMA_VERSION,
            "cache_namespace": AUDIO_CACHE_NAMESPACE,
            "cache_key": key,
            "kind": kind,
            **metadata,
        },
    )
    validation = validate_manifest(manifest, artifact_root=stage_dir)
    if not validation.ok:
        summary = "; ".join(f"{issue.code}:{issue.path}" for issue in validation.issues)
        raise AudioCacheError(f"staged cache manifest failed validation: {summary}")
    write_manifest(manifest, stage_dir / "manifest.json")


def lookup_validation(
    workspace: AudioWorkspace, key: str
) -> tuple[AudioValidationReport | None, str | None]:
    with cache_access_lock(workspace.root, shared=True):
        entry_dir = workspace.validation_entry_dir(key)
        if not entry_dir.is_dir():
            return None, None
        try:
            _validate_entry_manifest(entry_dir, key, "validation")
            report_path = entry_dir / "report.json"
            raw = json.loads(report_path.read_text(encoding="utf-8"))
            if not isinstance(raw, dict):
                raise AudioCacheError("cached report is not an object")
            report = validation_report_from_payload(raw)
            if report.component == "validate_input" and not report.ok:
                # A failed validation is still useful cached media evidence, but keep
                # failed results from being reused as a passing cache hit.
                return None, "cached validation result was failed and is not reused as a pass"
            return report, None
        except (OSError, ValueError, KeyError, TypeError, AudioCacheError) as exc:
            return None, f"validation cache entry invalid and left untouched: {exc}"


def store_validation(
    workspace: AudioWorkspace,
    key: str,
    report: AudioValidationReport,
    *,
    request_payload: dict[str, Any] | None = None,
) -> None:
    with cache_access_lock(workspace.root, shared=True):
        entry_dir = workspace.validation_entry_dir(key)
        if entry_dir.exists():
            return
        ensure_dir(workspace.validations_dir)
        stage_dir = workspace.make_temp_dir(f"validation-{key[:12]}")
        try:
            request_path = stage_dir / "request.json"
            atomic_write_json(
                request_path,
                {
                    "schema_version": AUDIO_SCHEMA_VERSION,
                    "cache_namespace": AUDIO_CACHE_NAMESPACE,
                    "cache_key": key,
                    "component": report.component,
                    "profile": report.profile.to_dict(),
                    "plan_digest": report.plan_digest,
                    "artifact_sha256": report.artifact_sha256,
                    "artifact_size_bytes": report.artifact_size_bytes,
                    **(request_payload or {}),
                },
            )
            report_path = stage_dir / "report.json"
            atomic_write_json(report_path, report.to_dict())
            _build_manifest(
                key=key,
                kind="validation",
                stage_dir=stage_dir,
                request_path=request_path,
                output_paths=[report_path],
                metadata={"component": report.component, "status": report.status},
            )
            ensure_dir(entry_dir.parent)
            try:
                os.rename(stage_dir, entry_dir)
            except OSError:
                if entry_dir.exists():
                    return
                raise
        except (OSError, AudioCacheError) as exc:
            raise AudioCacheError(f"unable to store validation cache entry: {exc}") from exc
        finally:
            if stage_dir.exists():
                shutil.rmtree(stage_dir, ignore_errors=True)


@dataclass(frozen=True)
class CachedMaster:
    wav_path: str
    wav_sha256: str
    wav_size_bytes: int
    aac_path: str | None
    aac_sha256: str | None
    aac_size_bytes: int | None
    wav_validation: AudioValidationReport
    aac_validation: AudioValidationReport | None


def lookup_master(workspace: AudioWorkspace, key: str) -> tuple[CachedMaster | None, str | None]:
    with cache_access_lock(workspace.root, shared=True):
        entry_dir = workspace.master_entry_dir(key)
        if not entry_dir.is_dir():
            return None, None
        try:
            _validate_entry_manifest(entry_dir, key, "master")
            request = json.loads((entry_dir / "request.json").read_text(encoding="utf-8"))
            if not isinstance(request, dict):
                raise AudioCacheError("master request is not an object")
            wav_path = entry_dir / "master.wav"
            validation_path = entry_dir / "validation.json"
            wav_raw = json.loads(validation_path.read_text(encoding="utf-8"))
            wav_report = validation_report_from_payload(wav_raw)
            if not wav_report.ok:
                raise AudioCacheError("cached master WAV validation did not pass")
            aac_path: Path | None = None
            aac_report: AudioValidationReport | None = None
            aac_validation_path = entry_dir / "aac-validation.json"
            delivery_path = entry_dir / "delivery.m4a"
            if delivery_path.is_file():
                aac_path = delivery_path
                if not aac_validation_path.is_file():
                    raise AudioCacheError("cached AAC delivery has no validation report")
                aac_raw = json.loads(aac_validation_path.read_text(encoding="utf-8"))
                aac_report = validation_report_from_payload(aac_raw)
                if not aac_report.ok:
                    raise AudioCacheError("cached AAC validation did not pass")
            wav_sha, wav_size = fingerprint_path(wav_path)
            aac_sha: str | None = None
            aac_size: int | None = None
            if aac_path is not None:
                aac_sha, aac_size = fingerprint_path(aac_path)
            return CachedMaster(
                wav_path=str(wav_path.resolve()),
                wav_sha256=wav_sha,
                wav_size_bytes=wav_size,
                aac_path=str(aac_path.resolve()) if aac_path is not None else None,
                aac_sha256=aac_sha,
                aac_size_bytes=aac_size,
                wav_validation=wav_report,
                aac_validation=aac_report,
            ), None
        except (OSError, ValueError, KeyError, TypeError, AudioCacheError) as exc:
            return None, f"master cache entry invalid and left untouched: {exc}"


def store_master(
    workspace: AudioWorkspace,
    key: str,
    *,
    wav_path: Path,
    aac_path: Path | None,
    wav_validation: AudioValidationReport,
    aac_validation: AudioValidationReport | None,
    request_payload: dict[str, Any],
) -> None:
    with cache_access_lock(workspace.root, shared=True):
        entry_dir = workspace.master_entry_dir(key)
        if entry_dir.exists():
            return
        ensure_dir(workspace.masters_dir)
        stage_dir = workspace.make_temp_dir(f"master-{key[:12]}")
        try:
            request_path = stage_dir / "request.json"
            atomic_write_json(
                request_path,
                {
                    "schema_version": AUDIO_SCHEMA_VERSION,
                    "cache_namespace": AUDIO_CACHE_NAMESPACE,
                    "cache_key": key,
                    "profile": request_payload.get("profile"),
                    "plan_digest": request_payload.get("plan_digest"),
                    "sources": request_payload.get("sources", []),
                },
            )
            shutil.copyfile(wav_path, stage_dir / "master.wav")
            final_wav_path = entry_dir / "master.wav"
            wav_sha, wav_size = fingerprint_path(wav_path)
            stored_wav_validation = replace(
                wav_validation,
                artifact_path=str(final_wav_path.resolve()),
                artifact_sha256=wav_sha,
                artifact_size_bytes=wav_size,
            )
            validation_path = stage_dir / "validation.json"
            atomic_write_json(validation_path, stored_wav_validation.to_dict())
            outputs = [stage_dir / "master.wav", validation_path]
            if aac_path is not None and aac_validation is not None:
                shutil.copyfile(aac_path, stage_dir / "delivery.m4a")
                final_aac_path = entry_dir / "delivery.m4a"
                aac_sha, aac_size = fingerprint_path(aac_path)
                stored_aac_validation = replace(
                    aac_validation,
                    artifact_path=str(final_aac_path.resolve()),
                    artifact_sha256=aac_sha,
                    artifact_size_bytes=aac_size,
                )
                aac_validation_path = stage_dir / "aac-validation.json"
                atomic_write_json(aac_validation_path, stored_aac_validation.to_dict())
                outputs.extend([stage_dir / "delivery.m4a", aac_validation_path])
            _build_manifest(
                key=key,
                kind="master",
                stage_dir=stage_dir,
                request_path=request_path,
                output_paths=outputs,
                metadata={
                    "has_aac": aac_path is not None,
                    "wav_validation_status": wav_validation.status,
                    "aac_validation_status": (
                        aac_validation.status if aac_validation is not None else None
                    ),
                },
            )
            ensure_dir(entry_dir.parent)
            try:
                os.rename(stage_dir, entry_dir)
            except OSError:
                if entry_dir.exists():
                    return
                raise
        except (OSError, AudioCacheError) as exc:
            raise AudioCacheError(f"unable to store master cache entry: {exc}") from exc
        finally:
            if stage_dir.exists():
                shutil.rmtree(stage_dir, ignore_errors=True)
