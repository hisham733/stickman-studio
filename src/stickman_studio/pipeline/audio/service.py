"""Stage 5 orchestration: validation gate, validated masters, remux, and handoff."""

from __future__ import annotations

import errno
import os
import shutil
import time
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import replace
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json, ensure_dir
from ...utils.subprocess import ProcessRunner
from .cache import (
    CachedMaster,
    fingerprint_path,
    lookup_master,
    lookup_validation,
    master_cache_key,
    store_master,
    store_validation,
    validation_cache_key,
)
from .errors import (
    AudioCacheError,
    AudioMasterError,
    AudioPlanError,
    AudioProbeError,
    AudioRemuxError,
)
from .handoff import load_handoff, validate_handoff, write_handoff
from .master import (
    build_mix_command,
    encode_aac,
    normalize_to_wav,
)
from .models import (
    AudioHandoff,
    AudioIssue,
    AudioMasterReport,
    AudioMasterRequest,
    AudioMetrics,
    AudioPlan,
    AudioProfile,
    AudioRemuxReport,
    AudioRemuxRequest,
    AudioSilenceWindow,
    AudioTimeline,
    AudioTimingBreakdown,
    AudioToolConfig,
    AudioValidationReport,
    AudioValidationRequest,
    AVSyncMetrics,
    Severity,
    TimingBlock,
    TimingStage,
    ValidationStatus,
    VideoFrameFingerprint,
)
from .plans import audio_plan_digest, load_audio_plan, resolve_cue_path
from .probe import (
    ProbedMedia,
    analyze_audio,
    decoded_video_frame_fingerprint,
    probe_media_file,
)
from .remux import run_remux
from .reports import (
    write_master_outputs,
    write_remux_outputs,
    write_validation_outputs,
)
from .toolchain import (
    AudioToolchain,
    inspect_audio_toolchain,
    require_toolchain_capabilities,
)
from .validators import validate_audio_metrics, validation_status
from .workspace import (
    AudioWorkspace,
    ensure_report_dir_not_protected,
)


def _new_invocation_id() -> str:
    timestamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%S")
    return f"{timestamp}-{uuid.uuid4().hex[:8]}"


class _Timer:
    def __init__(self) -> None:
        self.started = time.monotonic()
        self.stages: list[TimingStage] = []

    @contextmanager
    def stage(self, name: str, metadata: dict[str, Any] | None = None) -> Iterator[dict[str, Any]]:
        started = time.monotonic()
        meta = dict(metadata or {})
        status = "ok"
        try:
            yield meta
        except BaseException:
            status = "failed"
            raise
        finally:
            self.stages.append(
                TimingStage(
                    stage=name,
                    status=status,
                    elapsed_seconds=round(max(0.0, time.monotonic() - started), 6),
                    metadata=meta,
                )
            )

    def elapsed(self) -> float:
        return round(max(0.0, time.monotonic() - self.started), 6)

    def block(
        self,
        *,
        source: str | None = None,
        note: str | None = None,
        measured: bool = True,
    ) -> TimingBlock:
        stage_seconds = round(
            sum(stage.elapsed_seconds for stage in self.stages), 6
        )
        return TimingBlock(
            measured=measured,
            seconds=stage_seconds if measured else None,
            stages=tuple(self.stages),
            source=source,
            note=note,
        )


def _report_dir(
    request: AudioValidationRequest | AudioMasterRequest | AudioRemuxRequest,
    workspace: AudioWorkspace,
    invocation_id: str,
) -> Path:
    if request.report_dir is not None:
        directory = ensure_report_dir_not_protected(
            request.report_dir,
            project_root=request.project_root,
            protected_roots=request.protected_roots,
        )
    else:
        directory = workspace.reports_dir / invocation_id
    ensure_dir(directory)
    return directory


def _cue_fingerprints(
    plan: AudioPlan | None, plan_path: Path | None
) -> dict[str, tuple[str, int] | None]:
    result: dict[str, tuple[str, int] | None] = {}
    cache: dict[Path, tuple[str, int] | None] = {}
    if plan is None:
        return result
    for cue in plan.cues:
        path = resolve_cue_path(plan_path, cue)
        if path is None or not path.is_file():
            result[cue.cue_id] = None
            continue
        if path not in cache:
            cache[path] = fingerprint_path(path)
        result[cue.cue_id] = cache[path]
    return result


def _cue_durations_and_issues(
    plan: AudioPlan | None,
    plan_path: Path | None,
    *,
    tools: AudioToolConfig,
    runner: ProcessRunner,
    timer: _Timer,
) -> tuple[dict[str, float | None], list[AudioIssue]]:
    durations: dict[str, float | None] = {}
    issues: list[AudioIssue] = []
    probed_paths: dict[Path, float | None] = {}
    if plan is None:
        return durations, issues
    for cue in plan.cues:
        path = resolve_cue_path(plan_path, cue)
        if path is None:
            if cue.required:
                issues.append(
                    AudioIssue(
                        severity="error",
                        code="cue_source_missing",
                        field="cue.path",
                        message=f"cue {cue.cue_id} has no source path",
                        cue_id=cue.cue_id,
                        scene_id=cue.scene_id,
                    )
                )
            durations[cue.cue_id] = None
            continue
        if not path.is_file():
            severity: Severity = "error" if cue.required else "warning"
            issues.append(
                AudioIssue(
                    severity=severity,
                    code="cue_source_missing",
                    field="cue.path",
                    message=f"cue {cue.cue_id} source file is missing: {path}",
                    cue_id=cue.cue_id,
                    scene_id=cue.scene_id,
                )
            )
            durations[cue.cue_id] = None
            continue
        if path in probed_paths:
            durations[cue.cue_id] = probed_paths[path]
            continue
        try:
            with timer.stage("cue_source_probe", metadata={"cue_id": cue.cue_id}):
                probed = probe_media_file(path, tools=tools, runner=runner)
        except AudioProbeError as exc:
            issues.append(
                AudioIssue(
                    severity="error" if cue.required else "warning",
                    code="cue_source_probe_failed",
                    field="cue.path",
                    message=f"cue {cue.cue_id} source could not be probed: {exc}",
                    cue_id=cue.cue_id,
                    scene_id=cue.scene_id,
                )
            )
            probed_paths[path] = None
            durations[cue.cue_id] = None
            continue
        if probed.audio is None:
            issues.append(
                AudioIssue(
                    severity="error" if cue.required else "warning",
                    code="cue_source_no_audio",
                    field="cue.path",
                    message=f"cue {cue.cue_id} source has no audio stream: {path}",
                    cue_id=cue.cue_id,
                    scene_id=cue.scene_id,
                )
            )
            probed_paths[path] = None
            durations[cue.cue_id] = None
        else:
            duration = probed.audio.duration_seconds or probed.duration_seconds
            probed_paths[path] = duration
            durations[cue.cue_id] = duration
    return durations, issues


def _validate_path(
    artifact_path: Path,
    *,
    component: str,
    operation: str,
    profile: AudioProfile,
    plan: AudioPlan | None,
    plan_digest: str | None,
    tools: AudioToolConfig,
    runner: ProcessRunner,
    timer: _Timer | None = None,
    probed: ProbedMedia | None = None,
    video_media: ProbedMedia | None = None,
    require_video_audio: bool = False,
    cue_source_durations: dict[str, float | None] | None = None,
    pre_issues: list[AudioIssue] | None = None,
    expected_codec: str | None = None,
    use_cache: bool = False,
) -> tuple[AudioValidationReport, AudioToolchain | None]:
    active_timer = timer or _Timer()
    sha, size = fingerprint_path(artifact_path)
    media = probed
    analysis_metrics: AudioMetrics | None = None
    if video_media is None:
        with active_timer.stage("probe"):
            media = probe_media_file(artifact_path, tools=tools, runner=runner)
        media_for_av = media
    else:
        media_for_av = video_media
        if media is None:
            with active_timer.stage("probe"):
                media = probe_media_file(artifact_path, tools=tools, runner=runner)
    if media.audio is None:
        with active_timer.stage("rules"):
            issues, cue_results, av_sync = validate_audio_metrics(
                metrics=AudioMetrics(
                    container=media.container,
                    duration_seconds=media.duration_seconds,
                    start_time_seconds=media.start_time_seconds,
                    analysis_passes=0,
                ),
                profile=profile,
                plan=plan,
                probed=media,
                video_media=media_for_av,
                require_video_audio=require_video_audio,
                cue_source_durations=cue_source_durations,
                expected_codec=expected_codec,
            )
        all_issues = list(pre_issues or []) + issues
    else:
        with active_timer.stage("analysis"):
            analysis_metrics = analyze_audio(
                artifact_path,
                profile=profile,
                tools=tools,
                runner=runner,
                probed=media,
            )
        assert analysis_metrics is not None
        with active_timer.stage("rules"):
            issues, cue_results, av_sync = validate_audio_metrics(
                metrics=analysis_metrics,
                profile=profile,
                plan=plan,
                probed=media,
                video_media=media_for_av,
                require_video_audio=require_video_audio,
                cue_source_durations=cue_source_durations,
                expected_codec=expected_codec,
            )
        all_issues = list(pre_issues or []) + issues
    status = validation_status(all_issues)
    report = AudioValidationReport(
        invocation_id="",
        operation=operation,
        component=component,  # type: ignore[arg-type]
        status=status,
        profile=profile,
        plan_digest=plan_digest,
        artifact_path=str(Path(artifact_path).expanduser().resolve()),
        artifact_sha256=sha,
        artifact_size_bytes=size,
        cache_hit=False,
        metrics=media_metrics(media, analysis_metrics),
        issues=tuple(all_issues),
        cue_results=tuple(cue_results),
        av_sync=av_sync,
        timing=AudioTimingBreakdown(validation=active_timer.block()),
    )
    return report, None


def media_metrics(media: ProbedMedia, metrics: AudioMetrics | None) -> AudioMetrics:
    if metrics is not None:
        return metrics
    if media.audio is None:
        return AudioMetrics(
            container=media.container,
            duration_seconds=media.duration_seconds,
            start_time_seconds=media.start_time_seconds,
            analysis_passes=0,
        )
    return AudioMetrics(
        codec=media.audio.codec,
        container=media.container,
        sample_rate=media.audio.sample_rate,
        channels=media.audio.channels,
        channel_layout=media.audio.channel_layout,
        duration_seconds=media.audio.duration_seconds or media.duration_seconds,
        start_time_seconds=media.audio.start_time_seconds,
        bit_rate=media.audio.bit_rate,
        analysis_passes=0,
    )


def validate_audio(request: AudioValidationRequest) -> AudioValidationReport:
    invocation_id = _new_invocation_id()
    timer = _Timer()
    profile = request.profile
    tools = request.tools
    runner = ProcessRunner()
    workspace = AudioWorkspace.open(
        request.cache_dir,
        project_root=request.project_root,
        protected_roots=request.protected_roots,
        create=True,
    )
    report_dir = _report_dir(request, workspace, invocation_id)
    try:
        with timer.stage("toolchain"):
            toolchain = inspect_audio_toolchain(
                tools, runner=runner, cache_path=workspace.toolchain_path
            )
            require_toolchain_capabilities(toolchain)
        plan: AudioPlan | None = None
        if request.plan_path is not None:
            with timer.stage("plan_load"):
                plan = load_audio_plan(request.plan_path)
        plan_digest = audio_plan_digest(plan)
        with timer.stage("fingerprint"):
            artifact_fp = fingerprint_path(request.audio_path)
            cue_fps = _cue_fingerprints(plan, request.plan_path)
            video_fp: tuple[str, int] | None = None
            if request.video_path is not None:
                video_fp = fingerprint_path(request.video_path)
        cache_key = validation_cache_key(
            artifact_fingerprint=artifact_fp,
            profile=profile,
            plan_digest=plan_digest,
            toolchain_fingerprint=toolchain.fingerprint,
            video_fingerprint=video_fp,
            cue_fingerprints=cue_fps,
            component="validate_input",
        )
        cached: AudioValidationReport | None = None
        cache_error: str | None = None
        if request.use_cache:
            with timer.stage("cache_lookup"):
                cached, cache_error = lookup_validation(workspace, cache_key)
        if cached is not None:
            timing = AudioTimingBreakdown(validation=timer.block(source="validation_cache_hit"))
            report = replace(
                cached,
                invocation_id=invocation_id,
                operation="validate",
                component="validate_input",
                artifact_path=str(Path(request.audio_path).expanduser().resolve()),
                cache_hit=True,
                metrics=replace(cached.metrics, analysis_passes=0),
                timing=timing,
            )
            return write_validation_outputs(report, report_dir, invocation_id)
        pre_issues: list[AudioIssue] = []
        cue_durations, cue_issues = _cue_durations_and_issues(
            plan,
            request.plan_path,
            tools=tools,
            runner=runner,
            timer=timer,
        )
        pre_issues.extend(cue_issues)
        video_media: ProbedMedia | None = None
        if request.video_path is not None:
            with timer.stage("video_probe"):
                video_media = probe_media_file(request.video_path, tools=tools, runner=runner)
        report, _ = _validate_path(
            request.audio_path,
            component="validate_input",
            operation="validate",
            profile=profile,
            plan=plan,
            plan_digest=plan_digest,
            tools=tools,
            runner=runner,
            timer=timer,
            video_media=video_media,
            cue_source_durations=cue_durations,
            pre_issues=pre_issues,
            expected_codec=None,
        )
        report = replace(report, cache_hit=False)
        if request.use_cache and report.ok:
            try:
                store_validation(
                    workspace,
                    cache_key,
                    report,
                    request_payload={
                        "video_fingerprint": video_fp,
                        "cue_fingerprints": cue_fps,
                    },
                )
            except AudioCacheError:
                pass
        result = write_validation_outputs(report, report_dir, invocation_id)
        # Record report writing only in timing file? Validation timing remains the
        # analysis gate time; the report is the output of this operation.
        return result
    except AudioProbeError as exc:
        issues = [
            AudioIssue(
                severity="error",
                code=exc.code,
                field="artifact",
                message=str(exc),
            )
        ]
        metrics = AudioMetrics(analysis_passes=0)
        report = AudioValidationReport(
            invocation_id=invocation_id,
            operation="validate",
            component="validate_input",
            status="failed",
            profile=profile,
            plan_digest=audio_plan_digest(plan) if "plan" in locals() else None,
            artifact_path=str(Path(request.audio_path).expanduser().resolve()),
            artifact_sha256="0" * 64,
            artifact_size_bytes=0,
            cache_hit=False,
            metrics=metrics,
            issues=tuple(issues),
            cue_results=(),
            av_sync=AVSyncMetrics(),
            timing=AudioTimingBreakdown(validation=timer.block()),
        )
        return write_validation_outputs(report, report_dir, invocation_id)


def _write_nested_validation(report: AudioValidationReport, path: Path) -> AudioValidationReport:
    ensure_dir(path.parent)
    updated = replace(report, report_json_path=str(path.resolve()))
    atomic_write_json(path, updated.to_dict())
    return updated


def _publish_master_outputs(
    *,
    workspace: AudioWorkspace,
    key: str,
    invocation_id: str,
    wav_path: Path,
    aac_path: Path | None,
    wav_validation: AudioValidationReport,
    aac_validation: AudioValidationReport | None,
    request_payload: dict[str, Any],
    profile: AudioProfile,
    use_cache: bool,
    cache_error: str | None,
) -> tuple[str, str, int, str | None, str | None, int | None, bool]:
    if use_cache and cache_error is None:
        try:
            store_master(
                workspace,
                key,
                wav_path=wav_path,
                aac_path=aac_path,
                wav_validation=wav_validation,
                aac_validation=aac_validation,
                request_payload=request_payload,
            )
            cached, lookup_error = lookup_master(workspace, key)
            if cached is not None:
                return (
                    cached.wav_path,
                    cached.wav_sha256,
                    cached.wav_size_bytes,
                    cached.aac_path,
                    cached.aac_sha256,
                    cached.aac_size_bytes,
                    True,
                )
            cache_error = lookup_error or "master cache publish did not produce a valid entry"
        except AudioCacheError as exc:
            cache_error = str(exc)
    fallback_dir = workspace.root / "masters" / "fallback" / invocation_id
    ensure_dir(fallback_dir)
    final_wav = fallback_dir / "master.wav"
    shutil.copyfile(wav_path, final_wav)
    final_aac: Path | None = None
    if aac_path is not None:
        final_aac = fallback_dir / "delivery.m4a"
        shutil.copyfile(aac_path, final_aac)
    wav_sha, wav_size = fingerprint_path(final_wav)
    aac_sha: str | None = None
    aac_size: int | None = None
    if final_aac is not None:
        aac_sha, aac_size = fingerprint_path(final_aac)
    return (
        str(final_wav.resolve()),
        wav_sha,
        wav_size,
        str(final_aac.resolve()) if final_aac is not None else None,
        aac_sha,
        aac_size,
        False,
    )


def build_validated_master(request: AudioMasterRequest) -> AudioMasterReport:
    invocation_id = _new_invocation_id()
    timer = _Timer()
    profile = request.profile
    tools = request.tools
    runner = ProcessRunner()
    workspace = AudioWorkspace.open(
        request.cache_dir,
        project_root=request.project_root,
        protected_roots=request.protected_roots,
        create=True,
    )
    report_dir = _report_dir(request, workspace, invocation_id)
    with timer.stage("toolchain"):
        toolchain = inspect_audio_toolchain(
            tools, runner=runner, cache_path=workspace.toolchain_path
        )
        require_toolchain_capabilities(toolchain)
    plan: AudioPlan | None = None
    if request.plan_path is not None:
        with timer.stage("plan_load"):
            plan = load_audio_plan(request.plan_path)
    if request.input_path is not None and plan is not None and plan.cues:
        raise AudioMasterError(
            "master accepts either an input audio file or a cue plan, not both",
            code="ambiguous_master_source",
        )
    if request.input_path is None and (plan is None or not plan.cues):
        raise AudioPlanError(
            "master requires --input AUDIO or a plan with cues", code="missing_master_source"
        )
    plan_digest = audio_plan_digest(plan)
    with timer.stage("fingerprint_sources"):
        source_fingerprints: list[dict[str, Any]] = []
        cue_fps: dict[str, tuple[str, int] | None] = {}
        if request.input_path is not None:
            sha, size = fingerprint_path(request.input_path)
            source_fingerprints.append(
                {
                    "role": "input",
                    "path": str(Path(request.input_path).expanduser().resolve()),
                    "sha256": sha,
                    "size_bytes": size,
                }
            )
        else:
            assert plan is not None
            for cue in plan.cues:
                path = resolve_cue_path(request.plan_path, cue)
                if path is None or not path.is_file():
                    raise AudioMasterError(
                        f"cue {cue.cue_id} source is missing", code="cue_missing"
                    )
                sha, size = fingerprint_path(path)
                cue_fps[cue.cue_id] = (sha, size)
                source_fingerprints.append(
                    {
                        "role": "cue",
                        "cue_id": cue.cue_id,
                        "kind": cue.kind,
                        "path": str(path),
                        "sha256": sha,
                        "size_bytes": size,
                    }
                )
    cache_key = master_cache_key(
        profile=profile,
        plan_digest=plan_digest,
        source_fingerprints=tuple(source_fingerprints),
        toolchain_fingerprint=toolchain.fingerprint,
    )
    cached: CachedMaster | None = None
    cache_error: str | None = None
    if request.use_cache:
        with timer.stage("master_cache_lookup"):
            cached, cache_error = lookup_master(workspace, cache_key)
    if cached is not None:
        wav_validation = replace(cached.wav_validation, cache_hit=True)
        aac_validation = (
            replace(cached.aac_validation, cache_hit=True)
            if cached.aac_validation is not None
            else None
        )
        warm_wav_validation = _write_nested_validation(
            wav_validation, report_dir / "wav-validation.json"
        )
        warm_aac_validation = (
            _write_nested_validation(aac_validation, report_dir / "aac-validation.json")
            if aac_validation is not None
            else None
        )
        warm_timing = AudioTimingBreakdown(
            validation=TimingBlock(
                measured=False,
                seconds=None,
                source="master_cache_hit",
                note="WAV validation reused from validated master cache",
            ),
            master_generation=TimingBlock(
                measured=False,
                seconds=None,
                source="master_cache_hit",
                note="mix/normalize/AAC encode skipped; cached validated master reused",
            ),
            mixing=TimingBlock(
                measured=False,
                seconds=None,
                source="master_cache_hit",
                note="mixing skipped; cached validated master reused",
            ),
            post_encode_validation=(
                TimingBlock(
                    measured=False,
                    seconds=None,
                    source="master_cache_hit",
                    note="AAC post-encode validation reused from cache",
                )
                if warm_aac_validation is not None
                else TimingBlock(
                    measured=False,
                    seconds=None,
                    source="not_applicable",
                    note="delivery_codec is not aac",
                )
            ),
            video_render=TimingBlock(
                measured=False,
                seconds=None,
                note="owned by previous-stage renderer; never invoked/measured by Stage 5",
            ),
        )
        handoff = _build_handoff(
            handoff_path=request.handoff_path,
            report_dir=report_dir,
            status="passed",
            plan_digest=plan_digest,
            profile=profile,
            toolchain_fingerprint=toolchain.fingerprint,
            master_key=cache_key,
            wav_path=cached.wav_path,
            wav_sha256=cached.wav_sha256,
            wav_size_bytes=cached.wav_size_bytes,
            aac_path=cached.aac_path,
            aac_sha256=cached.aac_sha256,
            aac_size_bytes=cached.aac_size_bytes,
            wav_validation=warm_wav_validation,
            aac_validation=warm_aac_validation,
            allowed_silence_windows=(
                plan.allowed_silence_windows if plan is not None else ()
            ),
        )
        handoff_path = _write_handoff_checked(request, report_dir, handoff)
        report = AudioMasterReport(
            invocation_id=invocation_id,
            operation="master",
            status="passed",
            profile=profile,
            plan_digest=plan_digest,
            master_key=cache_key,
            cache_hit=True,
            wav_path=cached.wav_path,
            wav_sha256=cached.wav_sha256,
            wav_size_bytes=cached.wav_size_bytes,
            aac_path=cached.aac_path,
            aac_sha256=cached.aac_sha256,
            aac_size_bytes=cached.aac_size_bytes,
            wav_validation=warm_wav_validation,
            aac_validation=warm_aac_validation,
            timing=warm_timing,
            handoff_path=str(handoff_path),
        )
        return write_master_outputs(report, report_dir, invocation_id)

    work_dir = workspace.make_temp_dir(f"master-{cache_key[:12]}")
    cue_durations: dict[str, float | None] = {}
    pre_issues: list[AudioIssue] = []
    cleanup_work = False
    cue_timer = _Timer()
    if plan is not None and plan.cues:
        cue_durations, cue_issues = _cue_durations_and_issues(
            plan, request.plan_path, tools=tools, runner=runner, timer=cue_timer
        )
        pre_issues.extend(cue_issues)

    try:
        mix_timer = _Timer()
        source_for_normalize: Path
        if request.input_path is not None:
            source_for_normalize = Path(request.input_path).expanduser().resolve()
            if not source_for_normalize.is_file():
                raise AudioMasterError(
                    f"master input file not found: {source_for_normalize}",
                    code="input_missing",
                )
            mix_block = TimingBlock(
                measured=False,
                seconds=None,
                source="not_applicable",
                note="single input; no cue mixing performed",
            )
        else:
            assert plan is not None
            mix_path = work_dir / "mix.wav"
            command = build_mix_command(
                plan=plan,
                plan_path=request.plan_path,
                output_wav=mix_path,
                profile=profile,
                ffmpeg_binary=tools.ffmpeg_binary,
            )
            with mix_timer.stage("mix_cues"):
                try:
                    result = runner.run(command, timeout=tools.timeout_seconds)
                except OSError as exc:
                    raise AudioMasterError(
                        f"mix could not start: {exc}", code="mix_failed"
                    ) from exc
                if result.timed_out:
                    raise AudioMasterError("mix timed out", code="mix_timeout")
                if result.returncode != 0:
                    detail = (result.stderr or result.stdout)[-700:]
                    raise AudioMasterError(
                        f"mix failed with code {result.returncode}: {detail}",
                        code="mix_failed",
                    )
            if not mix_path.is_file() or mix_path.stat().st_size == 0:
                raise AudioMasterError("cue mix did not produce audio", code="mix_failed")
            source_for_normalize = mix_path
            mix_block = mix_timer.block(source="stage5_mix")

        wav_path = work_dir / "master.wav"
        gen_timer = _Timer()
        with gen_timer.stage("normalize_wav"):
            normalize_to_wav(
                source_for_normalize,
                wav_path,
                profile,
                tools=tools,
                runner=runner,
            )
        aac_path: Path | None = None
        if profile.delivery_codec == "aac":
            aac_path = work_dir / "delivery.m4a"
            with gen_timer.stage("encode_aac"):
                encode_aac(wav_path, aac_path, profile, tools=tools, runner=runner)

        wav_plan_digest = plan_digest
        validation_plan = plan
        if validation_plan is None:
            probed_source = probe_media_file(request.input_path, tools=tools, runner=runner)  # type: ignore[arg-type]
            duration = (
                probed_source.audio.duration_seconds
                if probed_source.audio
                else probed_source.duration_seconds
            )
            if duration is None:
                duration = 0.1
            validation_plan = AudioPlan(
                timeline=AudioTimeline(
                    duration_seconds=max(duration, 0.1),
                    fps=profile.fps,
                )
            )
        wav_validation_timer = _Timer()
        wav_validation, _ = _validate_path(
            wav_path,
            component="wav_master",
            operation="master",
            profile=profile,
            plan=validation_plan,
            plan_digest=wav_plan_digest,
            tools=tools,
            runner=runner,
            timer=wav_validation_timer,
            cue_source_durations=cue_durations,
            pre_issues=pre_issues,
            expected_codec=profile.master_wav_codec,
        )
        aac_validation = None
        aac_timer = _Timer()
        if aac_path is not None:
            aac_validation, _ = _validate_path(
                aac_path,
                component="aac_delivery",
                operation="master",
                profile=profile,
                plan=validation_plan,
                plan_digest=wav_plan_digest,
                tools=tools,
                runner=runner,
                timer=aac_timer,
                cue_source_durations=cue_durations,
                pre_issues=pre_issues,
                expected_codec="aac",
            )
        master_status: ValidationStatus = (
            "passed"
            if wav_validation.ok and (aac_validation is None or aac_validation.ok)
            else "failed"
        )
        if master_status == "passed":
            published = _publish_master_outputs(
                workspace=workspace,
                key=cache_key,
                invocation_id=invocation_id,
                wav_path=wav_path,
                aac_path=aac_path,
                wav_validation=wav_validation,
                aac_validation=aac_validation,
                request_payload={
                    "profile": profile.to_dict(),
                    "plan_digest": plan_digest,
                    "sources": source_fingerprints,
                },
                profile=profile,
                use_cache=request.use_cache,
                cache_error=cache_error,
            )
            (
                final_wav,
                final_wav_sha,
                final_wav_size,
                final_aac,
                final_aac_sha,
                final_aac_size,
                _published_cache,
            ) = published
        else:
            final_wav = str(wav_path.resolve())
            final_wav_sha, final_wav_size = fingerprint_path(wav_path)
            if aac_path is not None:
                final_aac = str(aac_path.resolve())
                final_aac_sha, final_aac_size = fingerprint_path(aac_path)
            else:
                final_aac = None
                final_aac_sha = None
                final_aac_size = None
        wav_validation = _write_nested_validation(
            replace(
                wav_validation,
                artifact_path=final_wav,
                artifact_sha256=final_wav_sha,
                artifact_size_bytes=final_wav_size,
            ),
            report_dir / "wav-validation.json",
        )
        if aac_validation is not None and final_aac is not None:
            aac_validation = _write_nested_validation(
                replace(
                    aac_validation,
                    artifact_path=final_aac,
                    artifact_sha256=final_aac_sha or "",
                    artifact_size_bytes=final_aac_size or 0,
                ),
                report_dir / "aac-validation.json",
            )
        timing = AudioTimingBreakdown(
            validation=wav_validation.timing.validation,
            master_generation=gen_timer.block(source="stage5_master"),
            mixing=mix_block,
            post_encode_validation=(
                aac_validation.timing.validation
                if aac_validation is not None
                else TimingBlock(
                    measured=False,
                    seconds=None,
                    source="not_applicable",
                    note="delivery_codec is not aac",
                )
            ),
            video_render=TimingBlock(
                measured=False,
                seconds=None,
                note="owned by previous-stage renderer; never invoked/measured by Stage 5",
            ),
        )
        final_handoff_path: str | None = None
        if master_status == "passed":
            handoff = _build_handoff(
                handoff_path=request.handoff_path,
                report_dir=report_dir,
                status="passed",
                plan_digest=plan_digest,
                profile=profile,
                toolchain_fingerprint=toolchain.fingerprint,
                master_key=cache_key,
                wav_path=final_wav,
                wav_sha256=final_wav_sha,
                wav_size_bytes=final_wav_size,
                aac_path=final_aac,
                aac_sha256=final_aac_sha,
                aac_size_bytes=final_aac_size,
                wav_validation=wav_validation,
                aac_validation=aac_validation,
                allowed_silence_windows=(
                    plan.allowed_silence_windows if plan is not None else ()
                ),
            )
            final_handoff_path = str(_write_handoff_checked(request, report_dir, handoff))
        report = AudioMasterReport(
            invocation_id=invocation_id,
            operation="master",
            status=master_status,
            profile=profile,
            plan_digest=plan_digest,
            master_key=cache_key,
            cache_hit=False,
            wav_path=final_wav,
            wav_sha256=final_wav_sha,
            wav_size_bytes=final_wav_size,
            aac_path=final_aac,
            aac_sha256=final_aac_sha,
            aac_size_bytes=final_aac_size,
            wav_validation=wav_validation,
            aac_validation=aac_validation,
            timing=timing,
            handoff_path=final_handoff_path,
        )
        cleanup_work = master_status == "passed"
        return write_master_outputs(report, report_dir, invocation_id)
    finally:
        if cleanup_work:
            workspace.discard_temp_dir(work_dir)


def _build_handoff(
    *,
    handoff_path: Path | None,
    report_dir: Path,
    status: ValidationStatus,
    plan_digest: str | None,
    profile: AudioProfile,
    toolchain_fingerprint: str,
    master_key: str,
    wav_path: str,
    wav_sha256: str,
    wav_size_bytes: int,
    aac_path: str | None,
    aac_sha256: str | None,
    aac_size_bytes: int | None,
    wav_validation: AudioValidationReport,
    aac_validation: AudioValidationReport | None,
    allowed_silence_windows: tuple[AudioSilenceWindow, ...] = (),
) -> AudioHandoff:
    final_metrics = aac_validation.metrics if aac_validation is not None else wav_validation.metrics
    return AudioHandoff(
        handoff_id=master_key[:24],
        status=status,
        plan_digest=plan_digest,
        allowed_silence_windows=allowed_silence_windows,
        profile=profile,
        toolchain_fingerprint=toolchain_fingerprint,
        master_key=master_key,
        wav_path=wav_path,
        wav_sha256=wav_sha256,
        wav_size_bytes=wav_size_bytes,
        aac_path=aac_path,
        aac_sha256=aac_sha256,
        aac_size_bytes=aac_size_bytes,
        wav_validation_path=str((report_dir / "wav-validation.json").resolve()),
        aac_validation_path=(
            str((report_dir / "aac-validation.json").resolve())
            if aac_validation is not None
            else None
        ),
        wav_validation_status=wav_validation.status,
        aac_validation_status=(aac_validation.status if aac_validation is not None else None),
        duration_seconds=final_metrics.duration_seconds,
        sample_rate=final_metrics.sample_rate,
        channels=final_metrics.channels,
        integrated_lufs=final_metrics.integrated_lufs,
        true_peak_dbtp=final_metrics.true_peak_dbtp,
    )


def _write_handoff_checked(
    request: AudioMasterRequest, report_dir: Path, handoff: AudioHandoff
) -> Path:
    if request.handoff_path is not None:
        target = (
            ensure_report_dir_not_protected(
                request.handoff_path.parent,
                project_root=request.project_root,
                protected_roots=request.protected_roots,
            )
            / request.handoff_path.name
        )
    else:
        target = report_dir / "audio-handoff.json"
    ensure_dir(target.parent)
    write_handoff(target, handoff)
    return target


def _publish_file_exclusive(source: Path, destination: Path) -> None:
    ensure_dir(destination.parent)
    if destination.exists() or destination.is_symlink():
        raise AudioRemuxError(
            f"output already exists and is left untouched: {destination}",
            code="output_conflict",
        )
    try:
        os.link(source, destination)
        return
    except FileExistsError as exc:
        raise AudioRemuxError(
            f"output already exists and is left untouched: {destination}",
            code="output_conflict",
        ) from exc
    except OSError as exc:
        if exc.errno not in {errno.EXDEV, errno.EPERM, errno.EACCES, errno.ENOTSUP}:
            raise AudioRemuxError(
                f"unable to publish remux output: {exc}", code="output_publish_failed"
            ) from exc
    fd: int | None = None
    try:
        fd = os.open(destination, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
        with os.fdopen(fd, "wb") as out_handle:
            fd = None
            with source.open("rb") as in_handle:
                shutil.copyfileobj(in_handle, out_handle)
    except FileExistsError as exc:
        raise AudioRemuxError(
            f"output already exists and is left untouched: {destination}",
            code="output_conflict",
        ) from exc
    except OSError as exc:
        if fd is not None:
            os.close(fd)
        try:
            destination.unlink()
        except OSError:
            pass
        raise AudioRemuxError(
            f"unable to publish remux output: {exc}", code="output_publish_failed"
        ) from exc


def remux_validated_audio(request: AudioRemuxRequest) -> AudioRemuxReport:
    invocation_id = _new_invocation_id()
    tools = request.tools
    runner = ProcessRunner()
    workspace = AudioWorkspace.open(
        None,
        project_root=request.project_root,
        protected_roots=request.protected_roots,
        create=True,
    )
    report_dir = _report_dir(request, workspace, invocation_id)
    output_path = ensure_report_dir_not_protected(
        request.output_path,
        project_root=request.project_root,
        protected_roots=request.protected_roots,
    )
    if output_path == Path(request.video_path).expanduser().resolve():
        raise AudioRemuxError(
            "output path must differ from the input video path", code="output_conflict"
        )
    if output_path.exists() or output_path.is_symlink():
        raise AudioRemuxError(
            f"output already exists and is left untouched: {output_path}",
            code="output_conflict",
        )
    pre_timer = _Timer()
    with pre_timer.stage("toolchain"):
        toolchain = inspect_audio_toolchain(
            tools, runner=runner, cache_path=workspace.toolchain_path
        )
        require_toolchain_capabilities(toolchain)
    with pre_timer.stage("handoff_validation"):
        handoff = load_handoff(request.handoff_path)
        handoff_validation = validate_handoff(handoff, verify_files=True)
        if handoff_validation.status != "passed":
            details = "; ".join(issue.message for issue in handoff_validation.issues)
            raise AudioRemuxError(
                f"audio handoff is not valid for remux: {details}",
                code="handoff_invalid",
            )
    audio_master_path = (
        Path(handoff.aac_path) if handoff.aac_path is not None else Path(handoff.wav_path)
    )
    with pre_timer.stage("video_probe"):
        video_media = probe_media_file(request.video_path, tools=tools, runner=runner)
        if video_media.video is None:
            raise AudioRemuxError(
                f"input has no video stream: {request.video_path}", code="remux_unsafe"
            )
        if video_media.duration_seconds is None:
            raise AudioRemuxError(
                "input video duration is unavailable; unsafe to remux", code="remux_unsafe"
            )
        if handoff.duration_seconds is None:
            raise AudioRemuxError(
                "audio handoff duration is unavailable; unsafe to remux", code="remux_unsafe"
            )
        if (
            abs(video_media.duration_seconds - handoff.duration_seconds)
            > handoff.profile.duration_tolerance
        ):
            raise AudioRemuxError(
                "input video and validated audio durations differ beyond tolerance",
                code="remux_unsafe",
            )
    ensure_dir(output_path.parent)
    stage_output = output_path.parent / f".{output_path.name}.{invocation_id}.tmp"
    if stage_output.exists():
        stage_output.unlink()

    integrity_timer = _Timer()
    video_before: VideoFrameFingerprint | None = None
    video_after: VideoFrameFingerprint | None = None
    remux_timer = _Timer()
    post_timer = _Timer()
    audio_validation: AudioValidationReport | None = None
    issues: list[AudioIssue] = []
    status: ValidationStatus = "failed"
    try:
        with integrity_timer.stage("video_fingerprint_before"):
            video_before = decoded_video_frame_fingerprint(
                request.video_path, tools=tools, runner=runner
            )
        with remux_timer.stage("remux_audio"):
            run_remux(
                video_path=request.video_path,
                audio_master_path=audio_master_path,
                output_path=stage_output,
                profile=handoff.profile,
                tools=tools,
                runner=runner,
            )
        with integrity_timer.stage("video_fingerprint_after"):
            video_after = decoded_video_frame_fingerprint(stage_output, tools=tools, runner=runner)
        with post_timer.stage("probe_output"):
            output_media = probe_media_file(stage_output, tools=tools, runner=runner)
        validation_plan: AudioPlan | None = None
        if handoff.duration_seconds is not None:
            validation_plan = AudioPlan(
                timeline=AudioTimeline(
                    duration_seconds=handoff.duration_seconds,
                    fps=handoff.profile.fps,
                )
            )
        audio_validation, _ = _validate_path(
            stage_output,
            component="remux_output",
            operation="remux",
            profile=handoff.profile,
            plan=validation_plan,
            plan_digest=handoff.plan_digest,
            tools=tools,
            runner=runner,
            timer=post_timer,
            probed=output_media,
            video_media=output_media,
            require_video_audio=True,
            expected_codec="aac",
        )
        if (
            video_before is None
            or video_after is None
            or video_before.fingerprint != video_after.fingerprint
            or video_before.frame_count != video_after.frame_count
        ):
            issues.append(
                AudioIssue(
                    severity="error",
                    code="video_frames_changed",
                    field="video_integrity",
                    message="decoded video-frame fingerprint changed during remux",
                    actual=video_after.to_dict() if video_after is not None else None,
                    expected=video_before.to_dict() if video_before is not None else None,
                )
            )
        issues.extend(audio_validation.issues)
        status = validation_status(issues)
        timing = AudioTimingBreakdown(
            validation=pre_timer.block(source="remux_preflight"),
            remux=remux_timer.block(source="stage5_remux"),
            post_encode_validation=post_timer.block(source="post_remux_validation"),
            video_integrity=integrity_timer.block(source="decoded_frame_sha256"),
            video_render=TimingBlock(
                measured=False,
                seconds=None,
                note="owned by previous-stage renderer; never invoked/measured by Stage 5",
            ),
        )
        if status == "passed":
            _publish_file_exclusive(stage_output, output_path)
            output_sha, output_size = fingerprint_path(output_path)
        else:
            output_sha = None
            output_size = None
        assert video_before is not None
        report = AudioRemuxReport(
            invocation_id=invocation_id,
            operation="remux",
            status=status,
            video_path=str(Path(request.video_path).expanduser().resolve()),
            output_path=str(output_path),
            handoff_path=str(Path(request.handoff_path).expanduser().resolve()),
            output_sha256=output_sha,
            output_size_bytes=output_size,
            video_fingerprint_before=video_before,
            video_fingerprint_after=video_after,
            audio_validation=audio_validation,
            timing=timing,
            issues=tuple(issues),
        )
        return write_remux_outputs(report, report_dir, invocation_id)
    finally:
        if stage_output.exists():
            try:
                stage_output.unlink()
            except OSError:
                pass
