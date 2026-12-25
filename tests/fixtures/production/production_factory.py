"""Fixtures for Stage 6 production orchestration tests."""

from __future__ import annotations

import json
import math
import wave
from pathlib import Path
from typing import Any

import numpy as np

from stickman_studio.pipeline.audio.models import AudioMasterRequest, AudioProfile
from stickman_studio.pipeline.audio.service import build_validated_master


def make_small_production(
    path: Path,
    *,
    production_id: str = "stage6-small",
    frames: int = 30,
    fps: int = 30,
    width: int = 160,
    height: int = 240,
    shots: int = 2,
) -> Path:
    per_shot = max(1, frames // shots)
    remaining = frames - per_shot * (shots - 1)
    shot_list: list[dict[str, Any]] = []
    templates = ("establishing", "dialogue")
    backdrops = ("desert", "warehouse")
    for index in range(shots):
        duration = remaining if index == shots - 1 else per_shot
        template = templates[index % len(templates)]
        shot: dict[str, Any] = {
            "id": f"shot-{index:02d}",
            "template": template,
            "title": f"Shot {index}",
            "durationInFrames": duration,
            "backdrop": backdrops[index % len(backdrops)],
            "characters": [
                {
                    "characterId": "hero",
                    "x": width // 2,
                    "pose": "stand" if template == "establishing" else "look",
                    "expression": "determined" if template == "establishing" else "neutral",
                    "facing": "right" if index % 2 == 0 else "left",
                }
            ],
            "props": [],
        }
        if template == "dialogue":
            shot["dialogue"] = [
                {
                    "speakerId": "hero",
                    "startFrame": 0,
                    "endFrame": max(0, duration - 1),
                    "text": "Stage six test line.",
                }
            ]
        shot_list.append(shot)
    payload = {
        "schemaVersion": "1.0",
        "id": production_id,
        "title": "Stage 6 Small Production",
        "subtitle": "Test fixture",
        "fps": fps,
        "width": width,
        "height": height,
        "backgroundColor": "#05070c",
        "characters": {"hero": {"libraryId": "hero", "name": "Mara"}},
        "shots": shot_list,
    }
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    return path


def make_production_spec(
    path: Path,
    *,
    production_id: str = "stage6-generated",
    frames: int = 30,
) -> Path:
    production_path = make_small_production(
        path.with_suffix(".production.json"),
        production_id=production_id,
        frames=frames,
    )
    raw = json.loads(production_path.read_text(encoding="utf-8"))
    spec = {
        "schema_version": "1.0",
        "id": raw["id"],
        "title": raw["title"],
        "subtitle": raw["subtitle"],
        "fps": raw["fps"],
        "width": raw["width"],
        "height": raw["height"],
        "backgroundColor": raw["backgroundColor"],
        "characters": raw["characters"],
        "shots": raw["shots"],
    }
    path.write_text(json.dumps(spec, indent=2) + "\n", encoding="utf-8")
    return path


def make_tone_wav(
    path: Path,
    *,
    duration: float = 1.0,
    frequency: float = 1000.0,
    amplitude: float = 0.159,
    sample_rate: int = 48000,
) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    count = max(1, int(round(duration * sample_rate)))
    t = np.arange(count, dtype=np.float64) / sample_rate
    signal = np.sin(2.0 * math.pi * frequency * t) * amplitude
    pcm = np.round(np.clip(signal, -1.0, 1.0) * 32767.0).astype("<i2")
    interleaved = np.repeat(pcm[:, None], 2, axis=1).reshape(-1)
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(2)
        handle.setsampwidth(2)
        handle.setframerate(sample_rate)
        handle.writeframes(interleaved.tobytes())
    return path


def make_stage5_handoff(
    work_dir: Path,
    *,
    duration: float = 1.0,
    frequency: float = 1000.0,
    profile: AudioProfile | None = None,
) -> tuple[Path, Path]:
    work_dir.mkdir(parents=True, exist_ok=True)
    tone = make_tone_wav(work_dir / f"tone-{frequency}.wav", duration=duration, frequency=frequency)
    report = build_validated_master(
        AudioMasterRequest(
            input_path=tone,
            profile=profile or AudioProfile.streaming(),
            cache_dir=work_dir / "audio-cache",
            project_root=work_dir,
            report_dir=work_dir / "audio-report",
            handoff_path=work_dir / "audio-handoff.json",
        )
    )
    if report.status != "passed" or report.handoff_path is None:
        raise AssertionError(f"Stage 5 handoff fixture failed: {report.wav_validation.issues}")
    return Path(report.handoff_path), tone


def make_synthetic_video(path: Path, *, duration: float = 1.0, fps: int = 30) -> Path:
    import subprocess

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
        f"testsrc2=size=160x240:rate={fps}:duration={duration}",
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
