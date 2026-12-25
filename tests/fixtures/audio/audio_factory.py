"""Deterministic FFmpeg/Python audio and synthetic-video fixtures for Stage 5 tests."""

from __future__ import annotations

import json
import math
import subprocess
import wave
from pathlib import Path
from typing import Any

import numpy as np

from stickman_studio.pipeline.audio.models import (
    AudioCue,
    AudioPlan,
    AudioSilenceWindow,
    AudioTimeline,
    VoiceOverlapPolicy,
)


def _write_pcm_wav(
    path: Path,
    samples: np.ndarray,
    *,
    sample_rate: int = 48000,
    channels: int = 2,
) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    clipped = np.clip(samples, -1.0, 1.0)
    pcm = np.round(clipped * 32767.0).astype("<i2")
    if channels == 1:
        interleaved = pcm
    else:
        interleaved = np.repeat(pcm[:, None], channels, axis=1).reshape(-1)
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(channels)
        handle.setsampwidth(2)
        handle.setframerate(sample_rate)
        handle.writeframes(interleaved.tobytes())


def make_tone_wav(
    path: Path,
    *,
    duration: float = 3.0,
    sample_rate: int = 48000,
    channels: int = 2,
    frequency: float = 1000.0,
    amplitude: float = 0.159,
    clipped: bool = False,
) -> Path:
    samples_count = max(1, int(round(duration * sample_rate)))
    t = np.arange(samples_count, dtype=np.float64) / sample_rate
    signal = np.sin(2.0 * math.pi * frequency * t)
    if clipped:
        signal = signal * 2.0
        signal = np.sign(signal) * np.minimum(1.0, np.abs(signal) * 4.0)
    else:
        signal = signal * amplitude
    _write_pcm_wav(path, signal, sample_rate=sample_rate, channels=channels)
    return path


def make_silence_wav(
    path: Path, *, duration: float = 3.0, sample_rate: int = 48000, channels: int = 2
) -> Path:
    samples = int(round(duration * sample_rate))
    _write_pcm_wav(
        path,
        np.zeros(samples, dtype=np.float64),
        sample_rate=sample_rate,
        channels=channels,
    )
    return path


def make_silence_with_tone_wav(
    path: Path,
    *,
    duration: float = 5.0,
    silence_start: float = 1.0,
    silence_end: float = 3.0,
    sample_rate: int = 48000,
    channels: int = 2,
    amplitude: float = 0.159,
) -> Path:
    count = int(round(duration * sample_rate))
    t = np.arange(count, dtype=np.float64) / sample_rate
    signal = np.sin(2.0 * math.pi * 1000.0 * t) * amplitude
    start = int(round(silence_start * sample_rate))
    end = int(round(silence_end * sample_rate))
    signal[start:end] = 0.0
    _write_pcm_wav(path, signal, sample_rate=sample_rate, channels=channels)
    return path


def make_aac(wav_path: Path, path: Path, *, bitrate: str = "160k") -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    command = [
        "ffmpeg",
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(wav_path),
        "-c:a",
        "aac",
        "-b:a",
        bitrate,
        "-ar",
        "48000",
        "-ac",
        "2",
        "-f",
        "ipod",
        str(path),
    ]
    subprocess.run(command, check=True, capture_output=True, text=True)
    return path


def make_synthetic_video(
    path: Path,
    *,
    duration: float = 2.0,
    fps: int = 30,
    size: str = "160x240",
    with_audio: bool = False,
) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    command = [
        "ffmpeg",
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        f"testsrc2=size={size}:rate={fps}:duration={duration}",
    ]
    if with_audio:
        command.extend(
            [
                "-f",
                "lavfi",
                "-i",
                f"sine=frequency=500:sample_rate=48000:duration={duration}",
                "-map",
                "0:v:0",
                "-map",
                "1:a:0",
                "-c:a",
                "aac",
                "-b:a",
                "128k",
                "-shortest",
            ]
        )
    command.extend(
        [
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            str(path),
        ]
    )
    subprocess.run(command, check=True, capture_output=True, text=True)
    return path


def write_plan(
    path: Path,
    *,
    duration: float = 3.0,
    fps: float = 30.0,
    cues: tuple[AudioCue, ...] = (),
    allowed_silence: tuple[AudioSilenceWindow, ...] = (),
    voice_overlap_policy: VoiceOverlapPolicy | None = None,
    scene_policies: dict[str, VoiceOverlapPolicy] | None = None,
) -> Path:
    plan = AudioPlan(
        timeline=AudioTimeline(duration_seconds=duration, fps=fps),
        cues=cues,
        allowed_silence_windows=allowed_silence,
        voice_overlap_policy=voice_overlap_policy,
        scene_voice_overlap_policies=scene_policies or {},
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(plan.to_dict(), indent=2) + "\n", encoding="utf-8")
    return path


def write_profile(path: Path, profile: Any) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(profile.to_dict(), indent=2) + "\n", encoding="utf-8")
    return path


def make_color_video(
    path: Path,
    *,
    duration: float = 60.0,
    fps: int = 30,
    size: str = "160x240",
) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    command = [
        "ffmpeg",
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-f",
        "lavfi",
        "-i",
        f"color=c=0x223344:size={size}:rate={fps}:duration={duration}",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-pix_fmt",
        "yuv420p",
        str(path),
    ]
    subprocess.run(command, check=True, capture_output=True, text=True)
    return path
