#!/usr/bin/env python3
"""Narration (Piper), procedural music and final mix for the projector tutorial."""
from __future__ import annotations

import math
import random
import re
import subprocess
import wave
from array import array
from pathlib import Path

ROOT = Path("/home/hisham/Desktop/new_div/stickman-studio")
PROJ = ROOT / "productions/bottle_lens_projector"
RAW = PROJ / "audio/raw"
VOICE = PROJ / "audio/voice"
PUB = ROOT / "remotion_public/projector/audio"
PIPER = "/home/hisham/.local/bin/piper"
MODELS = Path("/tmp/opencode/piper_subq")
FFMPEG, FFPROBE = "ffmpeg", "ffprobe"
SR = 22050
DURATION = 51.5
FPS = 30

SENTENCES = [
    {
        "id": "s1",
        "start": 0.20,
        "end": 5.05,
        "text": "Draw two circles on the curved surface of a transparent water bottle, and carefully cut them out.",
    },
    {
        "id": "s2",
        "start": 5.30,
        "end": 11.55,
        "text": "Hold the two pieces together, with their curved sides facing outward, and glue them along the edges, leaving a tiny gap.",
    },
    {
        "id": "s3",
        "start": 11.70,
        "end": 16.10,
        "text": "Using a syringe, fill the space between them with clear water, and seal the opening.",
    },
    {
        "id": "s4",
        "start": 16.35,
        "end": 19.35,
        "text": "And just like that, you've made your own convex lens.",
    },
    {
        "id": "s5",
        "start": 19.60,
        "end": 23.35,
        "text": "Now take a cardboard box, and cut a circular hole at one end.",
    },
    {
        "id": "s6",
        "start": 23.55,
        "end": 29.10,
        "text": "Glue the lens over the hole, and paint the inside of the box black, to reduce unwanted light reflections.",
    },
    {
        "id": "s7",
        "start": 29.35,
        "end": 37.55,
        "text": "Next, turn your phone's brightness all the way up, lock the screen rotation, and place the phone upside down inside the box, with the screen facing the lens.",
    },
    {
        "id": "s8",
        "start": 37.80,
        "end": 44.60,
        "text": "Turn off the lights, point the box towards a white wall, and slowly move your phone back and forth, until the image comes into focus.",
    },
    {
        "id": "s9",
        "start": 44.85,
        "end": 51.30,
        "text": "Congratulations! You've just turned an empty plastic bottle and a cardboard box into your very own homemade projector.",
    },
]


def run(cmd: list[str], **kw) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, check=True, capture_output=True, text=True, **kw)


def duration(path: Path) -> float:
    out = run(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)]
    ).stdout.strip()
    return float(out)


def read_wav(path: Path) -> array:
    with wave.open(str(path), "rb") as fh:
        assert fh.getframerate() == SR and fh.getnchannels() == 1 and fh.getsampwidth() == 2
        raw = fh.readframes(fh.getnframes())
    vals = array("h")
    vals.frombytes(raw)
    return array("f", (v / 32768.0 for v in vals))


def write_wav(path: Path, samples: array) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = bytearray()
    for value in samples:
        payload += int(max(-1.0, min(1.0, value)) * 32767).to_bytes(2, "little", signed=True)
    with wave.open(str(path), "wb") as fh:
        fh.setnchannels(1)
        fh.setsampwidth(2)
        fh.setframerate(SR)
        fh.writeframes(payload)


def synth_voices() -> list[dict]:
    RAW.mkdir(parents=True, exist_ok=True)
    VOICE.mkdir(parents=True, exist_ok=True)
    model = MODELS / "en_US-ryan-high.onnx"
    entries = []
    for s in SENTENCES:
        wav = RAW / f"{s['id']}.wav"
        proc = subprocess.run(
            [
                PIPER,
                "-m",
                str(model),
                "-c",
                str(model) + ".json",
                "-f",
                str(wav),
                "--length-scale",
                "1.0",
                "--sentence-silence",
                "0.12",
            ],
            input=s["text"].encode(),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        if proc.returncode != 0:
            raise RuntimeError(f"piper failed: {proc.stderr.decode()[-500:]}")
        # Trim leading/trailing silence.
        trimmed = RAW / f"{s['id']}_trim.wav"
        run(
            [
                FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", str(wav), "-af",
                "silenceremove=start_periods=1:start_duration=0.01:start_threshold=-45dB:start_silence=0.03,"
                "areverse,silenceremove=start_periods=1:start_duration=0.01:start_threshold=-45dB:start_silence=0.03,areverse",
                "-ar", str(SR), "-ac", "1", str(trimmed),
            ]
        )
        raw_dur = duration(trimmed)
        target = s["end"] - s["start"]
        # Fit narration to its window with a mild, natural tempo change.
        tempo = raw_dur / target
        if tempo > 1.55 or tempo < 0.72:
            raise RuntimeError(f"{s['id']} needs extreme tempo {tempo:.2f}")
        fitted = VOICE / f"{s['id']}.wav"
        run(
            [
                FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", str(trimmed), "-af",
                f"atempo={tempo:.4f},"
                "highpass=f=90,equalizer=f=220:t=q:w=1.1:g=1.5,"
                "equalizer=f=3200:t=q:w=1.4:g=1.2,"
                "acompressor=threshold=-18dB:ratio=2.6:attack=10:release=140",
                "-ar", str(SR), "-ac", "1", str(fitted),
            ]
        )
        entries.append(
            {
                "id": s["id"],
                "text": s["text"],
                "start": s["start"],
                "end": s["end"],
                "raw_duration": round(raw_dur, 3),
                "tempo": round(tempo, 3),
                "duration": round(duration(fitted), 3),
            }
        )
        print(f"{s['id']}: raw {raw_dur:.2f}s -> fitted {duration(fitted):.2f}s (tempo {tempo:.2f})")
    return entries


def build_music() -> array:
    """Light, friendly tutorial bed: marimba plucks, warm pad, bass, shaker."""
    import numpy as np

    n = int(DURATION * SR)
    buf = np.zeros(n, dtype=np.float64)
    rng = np.random.default_rng(2026)
    beat = 60.0 / 104.0
    bar = beat * 4
    chords = [
        (60, [60, 64, 67, 72]),
        (55, [59, 62, 67, 71]),
        (57, [57, 60, 64, 69]),
        (53, [53, 57, 60, 65]),
    ]

    def midi(m: float) -> float:
        return 440.0 * (2 ** ((m - 69) / 12))

    def add(signal, start: float) -> None:
        i0 = int(start * SR)
        i1 = min(n, i0 + len(signal))
        if i1 > i0:
            buf[i0:i1] += signal[: i1 - i0]

    def pluck(note: float, amp: float, decay: float = 6.0):
        t = np.arange(int(0.9 * SR)) / SR
        f = midi(note)
        env = np.minimum(1.0, t / 0.004) * np.exp(-t * decay)
        return (
            np.sin(2 * np.pi * f * t) * 0.72
            + np.sin(2 * np.pi * f * 2.0 * t) * 0.20 * np.exp(-t * 4.5)
            + np.sin(2 * np.pi * f * 4.0 * t) * 0.06 * np.exp(-t * 9.0)
        ) * amp * env

    def pad(notes: list[int], dur: float, amp: float):
        t = np.arange(int(dur * SR)) / SR
        env = np.minimum(1.0, t / 0.35) * np.minimum(1.0, (dur - t) / 0.5)
        v = np.zeros_like(t)
        for note in notes[:3]:
            f = midi(note - 12)
            v += np.sin(2 * np.pi * f * t + 0.4) * 0.33
            v += np.sin(2 * np.pi * f * 1.005 * t + 1.1) * 0.18
        return v * amp * env

    def bass(note: float, dur: float, amp: float):
        t = np.arange(int(dur * SR)) / SR
        env = np.minimum(1.0, t / 0.01) * np.minimum(1.0, (dur - t) / 0.06) * np.exp(-t * 1.6)
        f = midi(note)
        return (np.sin(2 * np.pi * f * t) + 0.30 * np.sin(2 * np.pi * f * 2 * t)) * amp * env

    def shaker(amp: float):
        t = np.arange(int(0.07 * SR)) / SR
        env = np.minimum(1.0, t / 0.003) * np.exp(-t * 55.0)
        white = rng.uniform(-1, 1, len(t))
        hp = np.diff(white, prepend=0.0)
        return hp * amp * env

    total_bars = int(math.ceil(DURATION / bar))
    for b in range(total_bars):
        t0 = b * bar
        bass_note, notes = chords[b % 4]
        add(pad(notes, bar * 1.02, 0.10), t0)
        add(bass(bass_note - 12, beat * 1.8, 0.26), t0)
        add(bass(bass_note - 12, beat * 1.5, 0.20), t0 + beat * 2)
        pattern = [notes[0], notes[2], notes[1], notes[3], notes[2], notes[1], notes[3], notes[2]]
        for k, note in enumerate(pattern):
            add(pluck(note + 12, 0.12 if k % 2 == 0 else 0.085), t0 + k * beat * 0.5)
        for k in range(8):
            add(shaker(0.030 if k % 2 == 0 else 0.018), t0 + k * beat * 0.5)
        if b % 2 == 0:
            add(pluck(notes[3] + 24, 0.055, decay=3.5), t0)

    fi = int(0.6 * SR)
    fo = int(1.6 * SR)
    buf[:fi] *= np.linspace(0.0, 1.0, fi)
    buf[n - fo:] *= np.linspace(1.0, 0.0, fo)
    peak = float(np.max(np.abs(buf))) or 1.0
    buf = buf * (0.5 / peak)
    return array("f", buf.tolist())


def main() -> None:
    import sys

    PUB.mkdir(parents=True, exist_ok=True)
    if "--skip-voice" in sys.argv and all((VOICE / f"{s['id']}.wav").exists() for s in SENTENCES):
        entries = []
        for s in SENTENCES:
            entries.append(
                {
                    "id": s["id"],
                    "text": s["text"],
                    "start": s["start"],
                    "end": s["end"],
                    "raw_duration": round(duration(RAW / f"{s['id']}_trim.wav"), 3),
                    "tempo": round(duration(RAW / f"{s['id']}_trim.wav") / (s["end"] - s["start"]), 3),
                    "duration": round(duration(VOICE / f"{s['id']}.wav"), 3),
                }
            )
        for e in entries:
            print(f"{e['id']}: raw {e['raw_duration']:.2f}s -> fitted {e['duration']:.2f}s (tempo {e['tempo']:.2f})")
    else:
        entries = synth_voices()

    n = int(DURATION * SR)
    voice_mix = array("f", [0.0]) * n
    for e in entries:
        samples = read_wav(VOICE / f"{e['id']}.wav")
        i0 = int(e["start"] * SR)
        for j, v in enumerate(samples):
            if i0 + j < n:
                voice_mix[i0 + j] += v
    voice_wav = VOICE / "voice_timeline.wav"
    write_wav(voice_wav, voice_mix)

    music = build_music()
    music_wav = PROJ / "audio/music.wav"
    write_wav(music_wav, music)

    # Mix: duck music gently under narration using sidechain compression.
    mix_wav = PROJ / "audio/mix_premaster.wav"
    run(
        [
            FFMPEG, "-hide_banner", "-loglevel", "error", "-y",
            "-i", str(voice_wav), "-i", str(music_wav),
            "-filter_complex",
            "[0:a]asplit=2[v1][v2];"
            "[1:a]volume=0.38[mus];"
            "[mus][v2]sidechaincompress=threshold=0.02:ratio=5:attack=12:release=260[mduck];"
            "[v1]volume=1.6[vl];"
            "[vl][mduck]amix=inputs=2:duration=longest:weights=1.0 1.0:normalize=0,"
            "loudnorm=I=-15:TP=-1.5:LRA=9,aresample=44100[out]",
            "-map", "[out]", "-ac", "2", "-ar", "44100", str(mix_wav),
        ]
    )
    master_mp3 = PUB / "master.mp3"
    run(
        [
            FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", str(mix_wav),
            "-c:a", "libmp3lame", "-b:a", "192k", str(master_mp3),
        ]
    )
    # Loudness report.
    loud = subprocess.run(
        [
            FFMPEG, "-hide_banner", "-i", str(mix_wav), "-af",
            "loudnorm=I=-15:TP=-1.5:LRA=9:print_format=json", "-f", "null", "-",
        ],
        capture_output=True,
        text=True,
    ).stderr
    for line in loud.splitlines():
        if any(k in line for k in ('"input_i"', '"input_tp"', '"input_lra"')):
            print(line.strip())

    import json

    (PROJ / "audio/narration.json").write_text(
        json.dumps({"duration": DURATION, "fps": FPS, "sentences": entries}, indent=2) + "\n"
    )
    print("master:", master_mp3, f"{duration(master_mp3):.2f}s")


if __name__ == "__main__":
    main()
