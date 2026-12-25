"""Explicit audio mixing, normalization, and AAC encoding for Stage 5 masters."""

from __future__ import annotations

import json
import re
import shutil
from pathlib import Path

from ...utils.files import ensure_dir
from ...utils.subprocess import ProcessRunner
from .errors import AudioMasterError
from .models import AudioPlan, AudioProfile, AudioToolConfig
from .plans import resolve_cue_path


def _run(
    runner: ProcessRunner,
    command: list[str],
    *,
    timeout: float,
    label: str,
) -> tuple[int, str, str]:
    try:
        result = runner.run(command, timeout=timeout)
    except OSError as exc:
        raise AudioMasterError(
            f"{label} could not start: {exc}", code="master_exec_failed"
        ) from exc
    if result.timed_out:
        raise AudioMasterError(f"{label} timed out", code="master_timeout")
    if result.cancelled:
        raise AudioMasterError(f"{label} was cancelled", code="master_cancelled")
    return result.returncode, result.stdout or "", result.stderr or ""


def build_mix_command(
    *,
    plan: AudioPlan,
    plan_path: Path | None,
    output_wav: Path,
    profile: AudioProfile,
    ffmpeg_binary: str = "ffmpeg",
) -> list[str]:
    if not plan.cues:
        raise AudioMasterError("audio plan has no cues to mix", code="no_cues")
    duration = plan.timeline.duration_seconds
    sr = profile.sample_rate
    command: list[str] = [
        ffmpeg_binary,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        f"anullsrc=channel_layout=stereo:sample_rate={sr}",
    ]
    filters: list[str] = [f"[0:a]atrim=0:{duration:.9f},asetpts=PTS-STARTPTS[base]"]
    for index, cue in enumerate(plan.cues, start=1):
        path = resolve_cue_path(plan_path, cue)
        if path is None:
            raise AudioMasterError(f"cue {cue.cue_id} has no source path", code="cue_missing")
        if not path.is_file():
            raise AudioMasterError(f"cue {cue.cue_id} source not found: {path}", code="cue_missing")
        if cue.loop:
            command.extend(["-stream_loop", "-1"])
        command.extend(["-i", str(path)])
        delay_ms = int(round(cue.start_seconds * 1000))
        filters.append(
            f"[{index}:a]aresample={sr},"
            f"aformat=sample_rates={sr}:channel_layouts=stereo,"
            f"volume={cue.gain_db:g}dB,"
            f"atrim=0:{cue.duration_seconds:.9f},"
            "asetpts=PTS-STARTPTS,"
            f"adelay={delay_ms}|{delay_ms}[c{index}]"
        )
    labels = "".join(f"[c{index}]" for index in range(1, len(plan.cues) + 1))
    filters.append(
        f"[base]{labels}amix=inputs={len(plan.cues) + 1}:duration=first:"
        "dropout_transition=0:normalize=0[mix]"
    )
    command.extend(
        [
            "-filter_complex",
            ";".join(filters),
            "-map",
            "[mix]",
            "-ar",
            str(profile.sample_rate),
            "-ac",
            str(profile.channels),
            "-c:a",
            profile.master_wav_codec,
            str(output_wav),
        ]
    )
    return command


def _parse_loudnorm_json(stderr: str) -> dict[str, str]:
    matches = list(re.finditer(r"\{\s*\"input_i\".*?\}", stderr, re.DOTALL))
    if not matches:
        raise AudioMasterError(
            "ffmpeg loudnorm did not return measurement JSON",
            code="normalize_measure_failed",
        )
    try:
        raw = json.loads(matches[-1].group(0))
    except json.JSONDecodeError as exc:
        raise AudioMasterError(
            f"ffmpeg loudnorm measurement JSON is invalid: {exc}",
            code="normalize_measure_failed",
        ) from exc
    if not isinstance(raw, dict):
        raise AudioMasterError(
            "ffmpeg loudnorm measurement is not an object",
            code="normalize_measure_failed",
        )
    return {str(key): str(value) for key, value in raw.items()}


def _measure_loudnorm(
    input_audio: Path,
    profile: AudioProfile,
    *,
    tools: AudioToolConfig,
    runner: ProcessRunner,
) -> dict[str, str]:
    target_tp = profile.true_peak_max_dbtp - profile.encode_headroom_db
    command = [
        tools.ffmpeg_binary,
        "-hide_banner",
        "-nostats",
        "-i",
        str(input_audio),
        "-af",
        (
            f"loudnorm=I={profile.loudness_target_lufs:g}:"
            f"TP={target_tp:g}:LRA={profile.lra_max_lu:g}:print_format=json"
        ),
        "-f",
        "null",
        "-",
    ]
    returncode, _stdout, stderr = _run(
        runner, command, timeout=tools.timeout_seconds, label="loudnorm measurement"
    )
    if returncode != 0:
        raise AudioMasterError(
            f"loudnorm measurement failed with code {returncode}: {stderr.strip()[-600:]}",
            code="normalize_measure_failed",
        )
    return _parse_loudnorm_json(stderr)


def normalize_to_wav(
    input_audio: Path,
    output_wav: Path,
    profile: AudioProfile,
    *,
    tools: AudioToolConfig,
    runner: ProcessRunner | None = None,
) -> None:
    active = runner or ProcessRunner()
    measured = _measure_loudnorm(input_audio, profile, tools=tools, runner=active)
    target_tp = profile.true_peak_max_dbtp - profile.encode_headroom_db
    required = ("input_i", "input_tp", "input_lra", "input_thresh", "target_offset")
    missing = [key for key in required if key not in measured]
    if missing:
        raise AudioMasterError(
            f"loudnorm measurement is missing fields: {', '.join(missing)}",
            code="normalize_measure_failed",
        )
    apply_filter = (
        f"loudnorm=I={profile.loudness_target_lufs:g}:"
        f"TP={target_tp:g}:LRA={profile.lra_max_lu:g}:"
        f"measured_I={measured['input_i']}:"
        f"measured_TP={measured['input_tp']}:"
        f"measured_LRA={measured['input_lra']}:"
        f"measured_thresh={measured['input_thresh']}:"
        f"offset={measured['target_offset']}:"
        "linear=true:print_format=summary"
    )
    ensure_dir(output_wav.parent)
    command = [
        tools.ffmpeg_binary,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(input_audio),
        "-af",
        apply_filter,
        "-ar",
        str(profile.sample_rate),
        "-ac",
        str(profile.channels),
        "-c:a",
        profile.master_wav_codec,
        str(output_wav),
    ]
    returncode, _stdout, stderr = _run(
        active, command, timeout=tools.timeout_seconds, label="loudnorm apply"
    )
    if returncode != 0:
        raise AudioMasterError(
            f"loudnorm apply failed with code {returncode}: {stderr.strip()[-600:]}",
            code="normalize_failed",
        )
    if not output_wav.is_file() or output_wav.stat().st_size == 0:
        raise AudioMasterError("normalized WAV master was not produced", code="normalize_failed")


def encode_aac(
    wav_path: Path,
    output_path: Path,
    profile: AudioProfile,
    *,
    tools: AudioToolConfig,
    runner: ProcessRunner | None = None,
) -> None:
    if profile.delivery_codec != "aac":
        raise AudioMasterError(
            f"unsupported delivery codec: {profile.delivery_codec}", code="unsupported_codec"
        )
    active = runner or ProcessRunner()
    ensure_dir(output_path.parent)
    command = [
        tools.ffmpeg_binary,
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(wav_path),
        "-c:a",
        "aac",
        "-b:a",
        profile.delivery_aac_bitrate,
        "-ar",
        str(profile.sample_rate),
        "-ac",
        str(profile.channels),
        "-movflags",
        "+faststart",
        "-f",
        "ipod",
        str(output_path),
    ]
    returncode, _stdout, stderr = _run(
        active, command, timeout=tools.timeout_seconds, label="AAC encode"
    )
    if returncode != 0:
        raise AudioMasterError(
            f"AAC encode failed with code {returncode}: {stderr.strip()[-600:]}",
            code="encode_failed",
        )
    if not output_path.is_file() or output_path.stat().st_size == 0:
        raise AudioMasterError("AAC delivery artifact was not produced", code="encode_failed")


def copy_or_reencode_pcm(input_audio: Path, output_wav: Path, tools: AudioToolConfig) -> None:
    """Normalize a single input to canonical PCM if no loudnorm stage is needed."""
    ensure_dir(output_wav.parent)
    shutil.copyfile(input_audio, output_wav)
