"""Stage 6 AAC-only handoff validation and copy-only remux adapter."""

from __future__ import annotations

import json
import threading
import time
from pathlib import Path
from typing import Any

from ...utils.subprocess import CommandResult, ProcessRunner
from ..audio.errors import AudioProbeError, AudioRemuxError
from ..audio.handoff import load_handoff, validate_handoff
from ..audio.models import (
    AudioHandoff,
    AudioPlan,
    AudioTimeline,
    AudioToolConfig,
)
from ..audio.probe import (
    analyze_audio,
    decoded_video_frame_fingerprint,
    probe_media_file,
)
from ..audio.remux import run_remux
from ..audio.validators import validate_audio_metrics
from .errors import AudioAdapterError, AudioEncoderForbiddenError
from .models import GateIssue, RemuxStageResult
from .video_integrity import VideoVerificationLedger


def validate_copy_only_command(command: list[str], tools: AudioToolConfig) -> None:
    """Validate the exact command received by the execution runner before launch."""
    if not isinstance(command, list) or not command:
        raise AudioEncoderForbiddenError("remux command is empty", code="aac_encoder_forbidden")
    if command[0] != tools.ffmpeg_binary:
        raise AudioEncoderForbiddenError(
            f"unexpected remux executable {command[0]!r}", code="aac_encoder_forbidden"
        )
    required_audio = False
    required_video = False
    forbidden_options = {
        "-b:a",
        "-ar",
        "-ac",
        "-af",
        "-filter:a",
        "-filter_complex",
        "-aq",
        "-q:a",
        "-sample_fmt",
        "-acodec:a",
        "-codec:a:a",
    }
    encoder_names = {
        "aac",
        "libfdk_aac",
        "aac_at",
        "libopus",
        "libvorbis",
        "libmp3lame",
        "pcm_s16le",
        "pcm_s24le",
        "pcm_f32le",
    }
    i = 0
    while i < len(command):
        token = command[i]
        if token in forbidden_options or token.startswith("-filter:a"):
            raise AudioEncoderForbiddenError(
                f"forbidden audio conversion option in remux command: {token}",
                code="aac_encoder_forbidden",
            )
        is_video_codec = token in {"-c:v", "-vcodec", "-codec:v"} or token.startswith("-c:v:")
        is_audio_codec = (
            token in {"-c:a", "-acodec", "-codec:a"}
            or token.startswith("-c:a:")
            or token.startswith("-codec:a:")
        )
        if is_video_codec or is_audio_codec:
            if i + 1 >= len(command):
                raise AudioEncoderForbiddenError(
                    f"missing value for codec option {token}", code="aac_encoder_forbidden"
                )
            value = command[i + 1]
            if value != "copy":
                raise AudioEncoderForbiddenError(
                    f"codec option {token} must be 'copy', got {value!r}",
                    code="aac_encoder_forbidden",
                )
            if is_video_codec:
                required_video = True
            if is_audio_codec:
                required_audio = True
            i += 2
            continue
        if token in encoder_names:
            raise AudioEncoderForbiddenError(
                f"forbidden encoder token in remux command: {token}",
                code="aac_encoder_forbidden",
            )
        i += 1
    if not required_video or not required_audio:
        raise AudioEncoderForbiddenError(
            "remux command must contain exact '-c:v copy' and '-c:a copy'",
            code="aac_encoder_forbidden",
        )


class ValidatedCopyOnlyRunner(ProcessRunner):
    """Stage 6 runner that validates the exact Stage 5 command before forwarding."""

    def __init__(
        self,
        *,
        tools: AudioToolConfig,
        termination_grace_seconds: float = 1.0,
    ) -> None:
        super().__init__(termination_grace_seconds=termination_grace_seconds)
        self.tools = tools
        self.validated_commands: list[list[str]] = []
        self.blocked_commands: list[list[str]] = []
        self.forwarded_commands: list[list[str]] = []

    def run(
        self,
        command: list[str],
        *,
        cwd: Path | None = None,
        env: dict[str, str] | None = None,
        timeout: float | None = None,
    ) -> CommandResult:
        inspected = list(command)
        try:
            validate_copy_only_command(inspected, self.tools)
        except AudioEncoderForbiddenError:
            self.blocked_commands.append(list(inspected))
            raise
        self.validated_commands.append(list(inspected))
        self.forwarded_commands.append(list(inspected))
        return super().run(inspected, cwd=cwd, env=env, timeout=timeout)


def check_handoff_for_gate(
    handoff_path: Path | None,
    *,
    timeline: dict[str, Any],
    tools: AudioToolConfig,
) -> tuple[AudioHandoff | None, list[GateIssue], dict[str, Any]]:
    issues: list[GateIssue] = []
    metadata: dict[str, Any] = {}
    if handoff_path is None:
        return (
            None,
            [
                GateIssue(
                    "error",
                    "audio_aac_missing",
                    "audio_handoff_path",
                    "audio handoff path is required",
                )
            ],
            metadata,
        )
    try:
        handoff = load_handoff(handoff_path)
    except Exception as exc:
        return (
            None,
            [GateIssue("error", "audio_handoff_invalid", "audio_handoff_path", str(exc))],
            metadata,
        )
    metadata["handoff_path"] = str(Path(handoff_path).expanduser().resolve())
    metadata["handoff_profile"] = handoff.profile.to_dict()
    metadata["handoff_aac_path"] = handoff.aac_path
    metadata["handoff_aac_sha256"] = handoff.aac_sha256
    validation = validate_handoff(handoff, verify_files=True)
    if validation.status != "passed":
        for issue in validation.issues:
            issues.append(
                GateIssue(
                    "error", issue.code, issue.field, issue.message, issue.actual, issue.expected
                )
            )
    if handoff.status != "passed":
        issues.append(
            GateIssue(
                "error",
                "audio_handoff_invalid",
                "status",
                "Stage 5 handoff status is not passed",
                handoff.status,
                "passed",
            )
        )
    if handoff.profile.delivery_codec != "aac":
        issues.append(
            GateIssue(
                "error",
                "audio_profile_not_aac",
                "profile.delivery_codec",
                "Stage 6 requires AudioProfile.delivery_codec == 'aac'",
                handoff.profile.delivery_codec,
                "aac",
            )
        )
    if handoff.wav_validation_status != "passed":
        issues.append(
            GateIssue(
                "error",
                "audio_wav_validation_not_passed",
                "wav_validation_status",
                "Stage 5 handoff WAV validation did not pass",
                handoff.wav_validation_status,
                "passed",
            )
        )
    aac_path = Path(handoff.aac_path).expanduser().resolve() if handoff.aac_path else None
    if aac_path is None:
        issues.append(
            GateIssue("error", "audio_aac_missing", "aac_path", "handoff has no AAC artifact")
        )
    elif not aac_path.is_file():
        issues.append(
            GateIssue(
                "error", "audio_aac_missing", "aac_path", f"AAC artifact is missing: {aac_path}"
            )
        )
    if handoff.aac_validation_status != "passed":
        issues.append(
            GateIssue(
                "error",
                "audio_aac_validation_not_passed",
                "aac_validation_status",
                "Stage 5 AAC post-encode validation did not pass",
                handoff.aac_validation_status,
                "passed",
            )
        )
    if not handoff.aac_validation_path:
        issues.append(
            GateIssue(
                "error",
                "audio_aac_validation_not_passed",
                "aac_validation_path",
                "AAC validation report path is missing",
            )
        )
    else:
        validation_path = Path(handoff.aac_validation_path).expanduser().resolve()
        if not validation_path.is_file():
            issues.append(
                GateIssue(
                    "error",
                    "audio_aac_validation_not_passed",
                    "aac_validation_path",
                    f"AAC validation report is missing: {validation_path}",
                )
            )
        else:
            try:
                raw = json.loads(validation_path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError) as exc:
                raw = None
                issues.append(
                    GateIssue(
                        "error",
                        "audio_aac_validation_not_passed",
                        "aac_validation_path",
                        f"AAC validation report is unreadable: {exc}",
                    )
                )
            if isinstance(raw, dict) and raw.get("status") != "passed":
                issues.append(
                    GateIssue(
                        "error",
                        "audio_aac_validation_not_passed",
                        "aac_validation_path",
                        "AAC validation report status is not passed",
                        raw.get("status"),
                        "passed",
                    )
                )
    if handoff.aac_path and handoff.aac_sha256 and handoff.aac_size_bytes is not None:
        aac_file = Path(handoff.aac_path).expanduser().resolve()
        if aac_file.is_file():
            try:
                probed = probe_media_file(aac_file, tools=tools)
            except AudioProbeError as exc:
                issues.append(GateIssue("error", "audio_aac_invalid", "aac_path", str(exc)))
            else:
                audio = probed.audio
                if audio is None or audio.codec != "aac":
                    issues.append(
                        GateIssue(
                            "error",
                            "audio_aac_invalid",
                            "aac_path",
                            "handoff AAC artifact is not an actual AAC audio stream",
                            audio.codec if audio else None,
                            "aac",
                        )
                    )
                elif (
                    audio.sample_rate != handoff.profile.sample_rate
                    or audio.channels != handoff.profile.channels
                ):
                    issues.append(
                        GateIssue(
                            "error",
                            "audio_aac_invalid",
                            "aac_path",
                            "handoff AAC stream sample rate/channels differ from profile",
                            {"sample_rate": audio.sample_rate, "channels": audio.channels},
                            {
                                "sample_rate": handoff.profile.sample_rate,
                                "channels": handoff.profile.channels,
                            },
                        )
                    )
    duration = timeline.get("duration_seconds")
    if duration is not None and handoff.duration_seconds is not None:
        if abs(float(duration) - handoff.duration_seconds) > handoff.profile.duration_tolerance:
            issues.append(
                GateIssue(
                    "error",
                    "audio_duration_mismatch",
                    "handoff.duration_seconds",
                    "handoff duration differs from Stage 2 production timeline",
                    handoff.duration_seconds,
                    duration,
                )
            )
    return handoff, issues, metadata


def _start_cancel_watcher(
    runners: tuple[ProcessRunner, ...], cancel_event: threading.Event | None
) -> tuple[threading.Event, threading.Thread | None]:
    stop = threading.Event()
    if cancel_event is None:
        return stop, None

    def watch() -> None:
        while not stop.wait(0.02):
            if cancel_event.is_set():
                for runner in runners:
                    runner.cancel()
                return

    thread = threading.Thread(target=watch, daemon=True)
    thread.start()
    return stop, thread


def perform_audio_remux(
    *,
    video_path: Path,
    handoff: AudioHandoff,
    staged_output: Path,
    timeline: dict[str, Any],
    tools: AudioToolConfig,
    cancel_event: threading.Event | None = None,
    verification_ledger: VideoVerificationLedger | None = None,
) -> RemuxStageResult:
    if handoff.aac_path is None:
        raise AudioAdapterError("handoff AAC path is required", code="audio_aac_missing")
    if handoff.profile.delivery_codec != "aac":
        raise AudioAdapterError("profile delivery_codec must be aac", code="audio_profile_not_aac")
    aac_path = Path(handoff.aac_path).expanduser().resolve()
    probe_runner = ProcessRunner()
    remux_runner = ValidatedCopyOnlyRunner(tools=tools)
    stop, watcher = _start_cancel_watcher((probe_runner, remux_runner), cancel_event)
    issues: list[GateIssue] = []
    command: list[str] = []
    status: str = "failed"
    metrics_payload: dict[str, Any] = {}
    before_fp = before_count = after_fp = after_count = None
    remux_elapsed = 0.0
    integrity_elapsed = 0.0
    validation_elapsed = 0.0
    try:
        started = time.monotonic()
        try:
            if verification_ledger is not None:
                before = verification_ledger.verify(
                    video_path,
                    tools=tools,
                    runner=probe_runner,
                    source="audio_remux_before",
                )
            else:
                before = decoded_video_frame_fingerprint(
                    video_path, tools=tools, runner=probe_runner
                )
            before_fp, before_count = before.fingerprint, before.frame_count
        except Exception as exc:
            issues.append(GateIssue("error", "video_integrity_failed", "video", str(exc)))
            raise AudioAdapterError(str(exc), code="video_integrity_failed") from exc
        integrity_elapsed += time.monotonic() - started
        remux_started = time.monotonic()
        try:
            command = run_remux(
                video_path=video_path,
                audio_master_path=aac_path,
                output_path=staged_output,
                profile=handoff.profile,
                tools=tools,
                runner=remux_runner,
            )
        except AudioEncoderForbiddenError as exc:
            issues.append(GateIssue("error", "aac_encoder_forbidden", "remux_command", str(exc)))
            command = (
                list(remux_runner.blocked_commands[-1]) if remux_runner.blocked_commands else []
            )
        except AudioRemuxError as exc:
            code = getattr(exc, "code", "remux_failed")
            mapped = "remux_cancelled" if code == "remux_cancelled" else "remux_failed"
            issues.append(GateIssue("error", mapped, "remux_command", str(exc)))
        except Exception as exc:
            issues.append(GateIssue("error", "remux_failed", "remux_command", str(exc)))
        remux_elapsed = time.monotonic() - remux_started
        if not issues:
            integrity_started = time.monotonic()
            after = decoded_video_frame_fingerprint(staged_output, tools=tools, runner=probe_runner)
            after_fp, after_count = after.fingerprint, after.frame_count
            integrity_elapsed += time.monotonic() - integrity_started
            if before_fp != after_fp or before_count != after_count:
                issues.append(
                    GateIssue(
                        "error",
                        "video_frames_changed",
                        "video_integrity",
                        "decoded video-frame fingerprint changed during remux",
                        {"fingerprint": after_fp, "frame_count": after_count},
                        {"fingerprint": before_fp, "frame_count": before_count},
                    )
                )
            validation_started = time.monotonic()
            probed = probe_media_file(staged_output, tools=tools, runner=probe_runner)
            duration = handoff.duration_seconds or timeline.get("duration_seconds")
            validation_plan = None
            if duration is not None:
                validation_plan = AudioPlan(
                    timeline=AudioTimeline(
                        duration_seconds=float(duration), fps=handoff.profile.fps
                    ),
                    allowed_silence_windows=handoff.allowed_silence_windows,
                )
            analyzed = analyze_audio(
                staged_output,
                profile=handoff.profile,
                tools=tools,
                runner=probe_runner,
                probed=probed,
            )
            audio_issues, _, _ = validate_audio_metrics(
                metrics=analyzed,
                profile=handoff.profile,
                plan=validation_plan,
                probed=probed,
                video_media=probed,
                require_video_audio=True,
                expected_codec="aac",
            )
            metrics_payload = analyzed.to_dict()
            issues.extend(
                GateIssue(
                    "error",
                    issue.code,
                    issue.field,
                    issue.message,
                    issue.actual,
                    issue.expected,
                )
                for issue in audio_issues
            )
            validation_elapsed = time.monotonic() - validation_started
        status = (
            "cancelled"
            if any(issue.code == "remux_cancelled" for issue in issues)
            else ("passed" if not any(issue.severity == "error" for issue in issues) else "failed")
        )
    finally:
        stop.set()
        if watcher is not None:
            watcher.join(timeout=2.0)
    command_ok = bool(
        remux_runner.validated_commands
        and command
        and remux_runner.validated_commands[-1] == command
        and "-c:v" in command
        and "-c:a" in command
        and command[command.index("-c:a") + 1 : command.index("-c:a") + 2] == ["copy"]
    )
    return RemuxStageResult(
        status=status,  # type: ignore[arg-type]
        output_path=str(staged_output.resolve()),
        command=command,
        command_validated_copy_only=command_ok,
        video_fingerprint_before=before_fp,
        video_fingerprint_after=after_fp,
        frame_count_before=before_count,
        frame_count_after=after_count,
        metrics=metrics_payload,
        issues=tuple(issues),
        remux_elapsed_seconds=round(remux_elapsed, 6),
        post_validation_seconds=round(validation_elapsed, 6),
        integrity_seconds=round(integrity_elapsed, 6),
    )
