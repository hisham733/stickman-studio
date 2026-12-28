#!/usr/bin/env python3
"""Transcribe a WAV with faster-whisper for final-audio QA.

Run with a Python interpreter that can import faster_whisper. Uses FFmpeg for
final-audio extraction in qa.py, so this script only reads 16 kHz mono PCM.
"""
from __future__ import annotations

import argparse
import json
import os
import wave
from pathlib import Path


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--wav", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    import numpy as np
    from faster_whisper import WhisperModel

    wav = Path(args.wav)
    if not wav.is_file():
        raise SystemExit(f"WAV not found: {wav}")

    model_name = os.environ.get("WHISPER_MODEL", "base.en")
    model = WhisperModel(model_name, device="cpu", compute_type="int8")
    with wave.open(str(wav), "rb") as fh:
        if (fh.getframerate(), fh.getnchannels(), fh.getsampwidth()) != (16000, 1, 2):
            raise SystemExit("Expected 16 kHz mono 16-bit PCM WAV")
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
    lines: list[str] = []
    for segment in segments:
        lines.append(segment.text.strip())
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

    result = {
        "model": model_name,
        "language": info.language,
        "duration": round(float(info.duration), 3),
        "word_count": len(words),
        "text": " ".join(lines),
        "words": words,
    }
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"model={model_name} language={info.language} words={len(words)} duration={info.duration:.2f}s")
    print(result["text"])


if __name__ == "__main__":
    main()
