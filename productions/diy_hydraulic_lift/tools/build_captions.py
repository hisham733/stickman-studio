#!/usr/bin/env python3
"""Generate word-by-word captions from the production narration using faster-whisper.

Requires faster-whisper (see tools/requirements-captions.txt). Run with a Python
interpreter that can import faster_whisper, e.g. the local ASR environment.

Pipeline:
  1. Decode audio/voice_timeline.wav to 16 kHz mono PCM WAV with FFmpeg.
  2. Transcribe with faster-whisper base.en and word timestamps.
  3. Save raw word timings to audio/voice_words_raw.json.
  4. Normalize text, apply documented corrections, convert times to 30 fps frames
     with a tested 0.08 s lead, minimum 8-frame duration, and extended final cue.
  5. Write remotion-entry/src/hydraulic_lift/captions.ts.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
PROJ = Path(__file__).resolve().parents[1]
AUDIO = PROJ / "audio"
WORK = PROJ / "work"
OUT_TS = ROOT / "remotion-entry/src/hydraulic_lift/captions.ts"
FFMPEG = os.environ.get("FFMPEG_BIN", "ffmpeg")
FPS = 30
TOTAL_FRAMES = 1545
LEAD_SECONDS = 0.08
MIN_CUE_FRAMES = 8
FINAL_CUE_END = TOTAL_FRAMES - 7

# Documented ASR spelling corrections (normalized lowercase token -> display token).
CORRECTIONS: dict[str, str] = {
    "pascals": "pascal's",
    "axe": "x-shaped",
    "at": "add",
}
# ASR artefacts / duplicated fragments dropped from the displayed caption stream.
DROP_TOKENS = {"shaped", "left"}


def run(cmd: list[str]) -> None:
    subprocess.run(cmd, check=True)


def decode_for_asr(src: Path, dst: Path) -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    run(
        [
            FFMPEG,
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            str(src),
            "-ac",
            "1",
            "-ar",
            "16000",
            "-c:a",
            "pcm_s16le",
            str(dst),
        ]
    )


def transcribe(wav: Path) -> list[dict]:
    try:
        from faster_whisper import WhisperModel
    except ImportError as exc:  # pragma: no cover - actionable environment error
        raise SystemExit(
            "faster-whisper is required. Install tools/requirements-captions.txt into a "
            "Python environment and run this script with that interpreter."
        ) from exc

    import numpy as np
    import wave

    model_name = os.environ.get("WHISPER_MODEL", "base.en")
    model = WhisperModel(model_name, device="cpu", compute_type="int8")
    # Pass decoded float32 audio directly: avoids faster-whisper's PyAV decoder
    # incompatibility in this environment (the WAV was decoded by FFmpeg above).
    with wave.open(str(wav), "rb") as fh:
        assert fh.getframerate() == 16000 and fh.getnchannels() == 1 and fh.getsampwidth() == 2
        audio = np.frombuffer(fh.readframes(fh.getnframes()), dtype="<i2").astype(np.float32) / 32768.0
    segments, info = model.transcribe(
        audio,
        language="en",
        beam_size=5,
        word_timestamps=True,
        vad_filter=False,
        condition_on_previous_text=False,
    )
    words: list[dict] = []
    for segment in segments:
        for word in segment.words or []:
            text = word.word.strip()
            if not text:
                continue
            words.append(
                {
                    "w": text,
                    "start": round(float(word.start), 3),
                    "end": round(float(word.end), 3),
                }
            )
    print(f"model={model_name} language={info.language} words={len(words)} duration={info.duration:.2f}s")
    return words


def normalize_word(raw: str) -> str:
    cleaned = raw.strip().lower()
    cleaned = cleaned.replace("\u2019", "'")
    cleaned = re.sub(r"^[^a-z0-9']+", "", cleaned)
    cleaned = re.sub(r"[^a-z0-9']+$", "", cleaned)
    cleaned = re.sub(r"'s$", "'s", cleaned)
    if cleaned in CORRECTIONS:
        cleaned = CORRECTIONS[cleaned]
    return cleaned


def build_cues(words: list[dict]) -> list[dict]:
    cues: list[dict] = []
    normalized = [normalize_word(item["w"]) for item in words]
    for i, item in enumerate(words):
        text = normalized[i]
        if not text or text in DROP_TOKENS:
            continue
        # Contextual ASR correction: contraction missing from the transcript.
        if text == "you" and i + 1 < len(normalized) and normalized[i + 1] == "built":
            text = "you've"
        start_s = max(0.0, float(item["start"]) - LEAD_SECONDS)
        s = max(0, round(start_s * FPS))
        e = max(s + MIN_CUE_FRAMES, round(float(item["end"]) * FPS))
        cues.append({"t": text, "s": s, "e": e})
    if not cues:
        raise RuntimeError("No caption cues generated from ASR output")
    # Captions never run past the composition; extend the final cue for a clean hold.
    cues[-1]["e"] = min(TOTAL_FRAMES, max(cues[-1]["e"], FINAL_CUE_END))
    return cues


def write_ts(cues: list[dict]) -> None:
    OUT_TS.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(cues, ensure_ascii=False, separators=(",", ":"))
    content = (
        "// Generated by productions/diy_hydraulic_lift/tools/build_captions.py\n"
        "// Source: faster-whisper base.en word timestamps of audio/voice_timeline.wav\n"
        f"// Timing: 0.08s lead, min {MIN_CUE_FRAMES} frames, final cue extended\n"
        f"export const CAPTIONS: {{t: string; s: number; e: number}}[] = {body};\n"
    )
    OUT_TS.write_text(content, encoding="utf-8")


def main() -> None:
    narration = AUDIO / "voice_timeline.wav"
    if not narration.is_file():
        raise SystemExit(f"Narration timeline missing: {narration}")
    wav16 = WORK / "narration_16k.wav"
    decode_for_asr(narration, wav16)
    words = transcribe(wav16)
    raw_path = AUDIO / "voice_words_raw.json"
    raw_path.write_text(json.dumps(words, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    cues = build_cues(words)
    write_ts(cues)
    manifest = {
        "source_audio": str(narration.relative_to(PROJ)),
        "asr_model": os.environ.get("WHISPER_MODEL", "base.en"),
        "lead_seconds": LEAD_SECONDS,
        "min_cue_frames": MIN_CUE_FRAMES,
        "final_cue_end_frame": cues[-1]["e"],
        "corrections": CORRECTIONS,
        "drop_tokens": sorted(DROP_TOKENS),
        "context_correction": "you + built -> you've built",
        "raw_word_count": len(words),
        "cue_count": len(cues),
        "captions_ts": str(OUT_TS.relative_to(ROOT)),
    }
    (AUDIO / "caption_manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"wrote {len(cues)} cues -> {OUT_TS}")
    print("first:", cues[:5])
    print("last:", cues[-5:])


if __name__ == "__main__":
    main()
