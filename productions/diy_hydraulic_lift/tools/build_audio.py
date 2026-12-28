#!/usr/bin/env python3
"""Narration (Piper TTS), original procedural music + SFX, and final mix.

Production: DIY HYDRAULIC LIFT — POWERED BY WATER!
All paths are derived from this file's location. Required tooling is checked
before synthesis starts. Use --skip-voice to remix existing fitted voice files.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import subprocess
import time
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
PROJ = Path(__file__).resolve().parents[1]
RAW = PROJ / "audio/raw"
VOICE = PROJ / "audio/voice"
WORK = PROJ / "work"
PUB = ROOT / "remotion_public/hydraulic_lift/audio"
MODELS = PROJ / "models"
PIPER = Path(os.environ.get("PIPER_BIN", shutil.which("piper") or "/home/hisham/.local/bin/piper"))
FFMPEG = os.environ.get("FFMPEG_BIN", "ffmpeg")
FFPROBE = os.environ.get("FFPROBE_BIN", "ffprobe")
MODEL_NAME = "en_US-ryan-high.onnx"
SR = 22050
DURATION = 51.5
FPS = 30
TEMPO_MIN = 0.72
TEMPO_MAX = 1.55

SENTENCES = [
    {
        "id": "s1",
        "start": 0.20,
        "end": 5.25,
        "text": "What if you could build a working lift using nothing but cardboard, syringes, and water?",
    },
    {
        "id": "s2",
        "start": 5.65,
        "end": 10.55,
        "text": "First, cut a strong cardboard base and prepare a small platform.",
    },
    {
        "id": "s3",
        "start": 11.40,
        "end": 16.45,
        "text": "Connect wooden strips into an X-shaped mechanism that can open and close.",
    },
    {
        "id": "s4",
        "start": 17.20,
        "end": 22.30,
        "text": "Fill two syringes and a transparent tube with water, removing all the air bubbles.",
    },
    {
        "id": "s5",
        "start": 23.20,
        "end": 28.30,
        "text": "Attach one syringe to the mechanism so its movement can push the lift upward.",
    },
    {
        "id": "s6",
        "start": 29.20,
        "end": 33.70,
        "text": "Add the top platform, and your homemade hydraulic lift is ready for testing.",
    },
    {
        "id": "s7",
        "start": 34.20,
        "end": 39.85,
        "text": "Press the first syringe, and watch the water push the second one, lifting the platform!",
    },
    {
        "id": "s8",
        "start": 40.20,
        "end": 45.80,
        "text": "This works because of Pascal's Law. Pressure applied to a confined liquid is transmitted throughout the liquid.",
    },
    {
        "id": "s9",
        "start": 46.20,
        "end": 50.50,
        "text": "And just like that, you've built your very own hydraulic lift!",
    },
]


def run(cmd: list[str], **kw) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, check=True, capture_output=True, text=True, **kw)


def duration(path: Path) -> float:
    out = run(
        [FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)]
    ).stdout.strip()
    return float(out)


def read_wav(path: Path) -> np.ndarray:
    with wave.open(str(path), "rb") as fh:
        assert fh.getframerate() == SR and fh.getnchannels() == 1 and fh.getsampwidth() == 2
        raw = fh.readframes(fh.getnframes())
    return np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0


def write_wav(path: Path, samples: np.ndarray) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    clipped = np.clip(samples, -1.0, 1.0)
    payload = (clipped * 32767.0).astype("<i2").tobytes()
    with wave.open(str(path), "wb") as fh:
        fh.setnchannels(1)
        fh.setsampwidth(2)
        fh.setframerate(SR)
        fh.writeframes(payload)


def require_tooling() -> None:
    problems: list[str] = []
    if not PIPER.is_file():
        problems.append(f"Piper binary not found: {PIPER} (set PIPER_BIN)")
    if shutil.which(FFMPEG) is None:
        problems.append(f"ffmpeg not found: {FFMPEG} (set FFMPEG_BIN)")
    if shutil.which(FFPROBE) is None:
        problems.append(f"ffprobe not found: {FFPROBE} (set FFPROBE_BIN)")
    for name in (MODEL_NAME, MODEL_NAME + ".json"):
        if not (MODELS / name).is_file():
            problems.append(f"Piper model asset missing: {MODELS / name}")
    if problems:
        raise SystemExit("Missing required audio tooling:\n- " + "\n- ".join(problems))


def synth_voices() -> tuple[list[dict], float]:
    RAW.mkdir(parents=True, exist_ok=True)
    VOICE.mkdir(parents=True, exist_ok=True)
    model = MODELS / MODEL_NAME
    entries: list[dict] = []
    start_time = time.perf_counter()
    for s in SENTENCES:
        wav = RAW / f"{s['id']}.wav"
        proc = subprocess.run(
            [
                str(PIPER),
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
            raise RuntimeError(f"piper failed for {s['id']}: {proc.stderr.decode()[-600:]}")
        trimmed = RAW / f"{s['id']}_trim.wav"
        run(
            [
                FFMPEG,
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-i",
                str(wav),
                "-af",
                "silenceremove=start_periods=1:start_duration=0.01:start_threshold=-45dB:start_silence=0.03,"
                "areverse,silenceremove=start_periods=1:start_duration=0.01:start_threshold=-45dB:start_silence=0.03,areverse",
                "-ar",
                str(SR),
                "-ac",
                "1",
                str(trimmed),
            ]
        )
        raw_dur = duration(trimmed)
        target = s["end"] - s["start"]
        tempo = raw_dur / target
        if tempo > TEMPO_MAX or tempo < TEMPO_MIN:
            raise RuntimeError(
                f"{s['id']} needs extreme tempo {tempo:.3f} (safe range {TEMPO_MIN:.2f}-{TEMPO_MAX:.2f})"
            )
        fitted = VOICE / f"{s['id']}.wav"
        run(
            [
                FFMPEG,
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-i",
                str(trimmed),
                "-af",
                f"atempo={tempo:.4f},highpass=f=90,"
                "equalizer=f=220:t=q:w=1.1:g=1.5,"
                "equalizer=f=3200:t=q:w=1.4:g=1.2,"
                "acompressor=threshold=-18dB:ratio=2.6:attack=10:release=140",
                "-ar",
                str(SR),
                "-ac",
                "1",
                str(fitted),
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
    return entries, time.perf_counter() - start_time


def load_existing_entries() -> list[dict]:
    entries: list[dict] = []
    for s in SENTENCES:
        trimmed = RAW / f"{s['id']}_trim.wav"
        fitted = VOICE / f"{s['id']}.wav"
        if not fitted.is_file():
            raise SystemExit(f"--skip-voice requested but {fitted} is missing")
        raw_dur = duration(trimmed) if trimmed.is_file() else duration(fitted)
        entries.append(
            {
                "id": s["id"],
                "text": s["text"],
                "start": s["start"],
                "end": s["end"],
                "raw_duration": round(raw_dur, 3),
                "tempo": round(raw_dur / (s["end"] - s["start"]), 3),
                "duration": round(duration(fitted), 3),
            }
        )
    return entries


def build_music() -> tuple[np.ndarray, float]:
    """Fresh 104 BPM tutorial bed: marimba plucks, warm pad, soft bass, shaker."""
    start_time = time.perf_counter()
    n = int(DURATION * SR)
    buf = np.zeros(n, dtype=np.float64)
    rng = np.random.default_rng(20261226)
    beat = 60.0 / 104.0
    bar = beat * 4
    chords = [
        (60, [60, 64, 67, 72]),
        (57, [57, 60, 64, 69]),
        (53, [53, 57, 60, 65]),
        (55, [55, 59, 62, 67]),
    ]

    def midi(m: float) -> float:
        return 440.0 * (2 ** ((m - 69) / 12))

    def add(signal: np.ndarray, start: float) -> None:
        i0 = int(start * SR)
        i1 = min(n, i0 + len(signal))
        if i1 > i0:
            buf[i0:i1] += signal[: i1 - i0]

    def pluck(note: float, amp: float, decay: float = 6.2) -> np.ndarray:
        t = np.arange(int(0.85 * SR)) / SR
        f = midi(note)
        env = np.minimum(1.0, t / 0.004) * np.exp(-t * decay)
        return (
            np.sin(2 * np.pi * f * t) * 0.72
            + np.sin(2 * np.pi * f * 2.0 * t) * 0.20 * np.exp(-t * 4.5)
            + np.sin(2 * np.pi * f * 4.0 * t) * 0.06 * np.exp(-t * 9.0)
        ) * amp * env

    def pad(notes: list[int], dur: float, amp: float) -> np.ndarray:
        t = np.arange(int(dur * SR)) / SR
        env = np.minimum(1.0, t / 0.35) * np.minimum(1.0, (dur - t) / 0.5)
        v = np.zeros_like(t)
        for note in notes[:3]:
            f = midi(note - 12)
            v += np.sin(2 * np.pi * f * t + 0.4) * 0.33
            v += np.sin(2 * np.pi * f * 1.005 * t + 1.1) * 0.18
        return v * amp * env

    def bass(note: float, dur: float, amp: float) -> np.ndarray:
        t = np.arange(int(dur * SR)) / SR
        env = np.minimum(1.0, t / 0.01) * np.minimum(1.0, (dur - t) / 0.06) * np.exp(-t * 1.6)
        f = midi(note)
        return (np.sin(2 * np.pi * f * t) + 0.30 * np.sin(2 * np.pi * f * 2 * t)) * amp * env

    def shaker(amp: float) -> np.ndarray:
        t = np.arange(int(0.07 * SR)) / SR
        env = np.minimum(1.0, t / 0.003) * np.exp(-t * 55.0)
        white = rng.uniform(-1, 1, len(t))
        hp = np.diff(white, prepend=0.0)
        return hp * amp * env

    total_bars = int(math.ceil(DURATION / bar))
    for b in range(total_bars):
        t0 = b * bar
        bass_note, notes = chords[b % 4]
        add(pad(notes, bar * 1.02, 0.095), t0)
        add(bass(bass_note - 12, beat * 1.8, 0.25), t0)
        add(bass(bass_note - 12, beat * 1.5, 0.19), t0 + beat * 2)
        pattern = [notes[0], notes[2], notes[1], notes[3], notes[2], notes[1], notes[3], notes[2]]
        for k, note in enumerate(pattern):
            add(pluck(note + 12, 0.115 if k % 2 == 0 else 0.08), t0 + k * beat * 0.5)
        for k in range(8):
            add(shaker(0.028 if k % 2 == 0 else 0.016), t0 + k * beat * 0.5)
        if b % 2 == 0:
            add(pluck(notes[3] + 24, 0.05, decay=3.5), t0)

    fi = int(0.6 * SR)
    fo = int(1.6 * SR)
    buf[:fi] *= np.linspace(0.0, 1.0, fi)
    buf[n - fo:] *= np.linspace(1.0, 0.0, fo)
    peak = float(np.max(np.abs(buf))) or 1.0
    buf *= 0.5 / peak
    return buf, time.perf_counter() - start_time


def build_sfx() -> tuple[np.ndarray, float, list[dict]]:
    """Original synchronized procedural sound effects for the hydraulic lift."""
    start_time = time.perf_counter()
    n = int(DURATION * SR)
    buf = np.zeros(n, dtype=np.float64)
    rng = np.random.default_rng(20261227)
    events: list[dict] = []

    def add(name: str, signal: np.ndarray, at: float, amp: float = 1.0) -> None:
        i0 = int(at * SR)
        i1 = min(n, i0 + len(signal))
        if i1 > i0:
            buf[i0:i1] += signal[: i1 - i0] * amp
            events.append({"name": name, "start": round(at, 3), "amp": amp})

    def click(freq: float = 780.0, dur: float = 0.06, amp: float = 0.4) -> np.ndarray:
        t = np.arange(int(dur * SR)) / SR
        env = np.exp(-t * 70.0)
        return (np.sin(2 * np.pi * freq * t) * 0.7 + rng.uniform(-1, 1, len(t)) * 0.3) * env * amp

    def thump(freq: float = 95.0, dur: float = 0.22, amp: float = 0.5) -> np.ndarray:
        t = np.arange(int(dur * SR)) / SR
        f = freq * (1.0 - 0.35 * t / dur)
        phase = 2 * np.pi * np.cumsum(f) / SR
        env = np.minimum(1.0, t / 0.004) * np.exp(-t * 20.0)
        return (np.sin(phase) * 0.85 + np.sin(2 * np.pi * 2 * freq * t) * 0.15) * env * amp

    def cut(dur: float = 0.28, amp: float = 0.28) -> np.ndarray:
        t = np.arange(int(dur * SR)) / SR
        noise = rng.uniform(-1, 1, len(t))
        hp = np.diff(noise, prepend=0.0)
        swish = np.sin(np.pi * t / dur) ** 1.4
        return hp * swish * amp * 0.75

    def water_flow(dur: float, amp: float = 0.22) -> np.ndarray:
        t = np.arange(int(dur * SR)) / SR
        noise = rng.uniform(-1, 1, len(t))
        kernel = np.ones(28) / 28.0
        soft = np.convolve(noise, kernel, mode="same")
        wobble = 0.55 + 0.25 * np.sin(2 * np.pi * 1.7 * t) + 0.20 * np.sin(2 * np.pi * 0.9 * t + 1.0)
        env = np.minimum(1.0, t / 0.25) * np.minimum(1.0, (dur - t) / 0.35)
        return soft * wobble * env * amp * 2.2

    def bubble(dur: float = 0.12, amp: float = 0.18) -> np.ndarray:
        t = np.arange(int(dur * SR)) / SR
        f0 = 520.0 + rng.uniform(-80, 160)
        f = f0 * (1.0 + 1.8 * t / dur)
        phase = 2 * np.pi * np.cumsum(f) / SR
        env = np.minimum(1.0, t / 0.006) * np.exp(-t * 22.0)
        return np.sin(phase) * env * amp

    def ratchet(dur: float, rate: float = 12.0, amp: float = 0.15) -> np.ndarray:
        t = np.arange(int(dur * SR)) / SR
        out = np.zeros_like(t)
        count = int(dur * rate)
        for i in range(count):
            at = i / rate
            tick = click(360.0 + 60.0 * (i % 3), 0.035, amp)
            j0 = int(at * SR)
            j1 = min(len(out), j0 + len(tick))
            if j1 > j0:
                out[j0:j1] += tick[: j1 - j0]
        env = np.minimum(1.0, t / 0.08) * np.minimum(1.0, (dur - t) / 0.15)
        return out * env

    def chime(notes: list[float], spacing: float = 0.11, amp: float = 0.19, ring: float = 0.9) -> np.ndarray:
        total = ring + spacing * len(notes) + 0.05
        out = np.zeros(int(total * SR))
        for i, midi_note in enumerate(notes):
            t = np.arange(int(ring * SR)) / SR
            f = 440.0 * (2 ** ((midi_note - 69) / 12))
            env = np.minimum(1.0, t / 0.005) * np.exp(-t * 4.8)
            tone = (
                np.sin(2 * np.pi * f * t) * 0.72
                + np.sin(2 * np.pi * 2 * f * t) * 0.20
                + np.sin(2 * np.pi * 3 * f * t) * 0.06
            ) * env * amp
            j0 = int(i * spacing * SR)
            j1 = min(len(out), j0 + len(tone))
            out[j0:j1] += tone[: j1 - j0]
        return out

    # S1 — soft object placement pops.
    for k, at in enumerate([0.62, 0.87, 1.22, 1.66, 2.10, 2.55, 3.02]):
        add(f"material_pop_{k + 1}", click(620 + 45 * k, 0.055, 0.055), at, 1.0)

    # S2 — cardboard marking/cutting and base settle.
    for at in [7.82, 8.18, 8.52, 9.02, 9.32]:
        add("cardboard_cut", cut(0.26, 0.30), at, 1.0)
    add("base_settle", thump(92, 0.22, 0.38), 9.72, 1.0)
    add("platform_tap", click(680, 0.055, 0.18), 9.86, 1.0)

    # S3 — wood assembly, pivot clicks, open/close movement.
    for k, at in enumerate([11.74, 11.98, 12.18, 12.36]):
        add(f"pivot_click_{k + 1}", click(620 + 70 * k, 0.06, 0.24), at, 1.0)
        add(f"pivot_thunk_{k + 1}", thump(120 + 10 * k, 0.12, 0.16), at + 0.015, 1.0)
    add("wood_slide_open", water_flow(1.05, 0.065), 12.55, 1.0)
    add("wood_settle_open", thump(105, 0.16, 0.20), 14.25, 1.0)
    add("wood_slide_close", water_flow(0.85, 0.055), 14.55, 1.0)
    add("wood_settle_final", thump(100, 0.18, 0.20), 16.52, 1.0)

    # S4 — syringe pulls, water fill and bubble purge.
    add("syringe_pull_1", click(700, 0.06, 0.22), 17.35, 1.0)
    add("water_fill", water_flow(3.35, 0.16), 17.60, 1.0)
    add("syringe_pull_2", click(760, 0.06, 0.20), 19.58, 1.0)
    for k, at in enumerate([20.78, 21.05, 21.30, 21.56, 21.82, 22.06]):
        add(f"bubble_pop_{k + 1}", bubble(0.11, 0.16), at, 1.0)
    add("water_ready", chime([72, 76, 79], 0.07, 0.12, 0.55), 22.32, 1.0)

    # S5 — attach actuator and first lift movement.
    add("actuator_slide", water_flow(0.55, 0.07), 23.15, 1.0)
    add("actuator_connect", click(840, 0.065, 0.30), 23.72, 1.0)
    add("hydraulic_pulse", water_flow(1.25, 0.11), 24.85, 1.0)
    add("lift_ratchet_1", ratchet(2.75, 11.0, 0.11), 24.95, 1.0)
    add("lift_settle_1", thump(94, 0.22, 0.34), 27.74, 1.0)

    # S6 — platform placement, car roll-in, ready chime.
    add("platform_lower", water_flow(1.35, 0.06), 29.70, 1.0)
    add("platform_lock", click(780, 0.07, 0.28), 31.86, 1.0)
    add("platform_thunk", thump(88, 0.25, 0.40), 31.90, 1.0)
    add("car_roll_in", ratchet(0.75, 14.0, 0.075), 32.62, 1.0)
    add("car_settle", thump(110, 0.16, 0.26), 33.50, 1.0)
    add("ready_chime", chime([76, 79, 84], 0.09, 0.15, 0.65), 33.64, 1.0)

    # S7 — finger press, water transfer, lift and car rising.
    add("finger_tap", click(560, 0.06, 0.26), 34.94, 1.0)
    add("hydraulic_press", water_flow(2.9, 0.15), 35.00, 1.0)
    add("transfer_flow", ratchet(2.75, 9.0, 0.055), 35.05, 1.0)
    add("lift_ratchet_2", ratchet(2.85, 11.0, 0.10), 35.15, 1.0)
    add("lift_rise_whoosh", water_flow(1.25, 0.065), 36.85, 1.0)
    add("lift_settle_2", thump(96, 0.24, 0.36), 38.05, 1.0)
    add("car_rise_ding", chime([79, 84], 0.10, 0.13, 0.55), 38.30, 1.0)

    # S8 — Pascal's law explanation pulses and formula reveal.
    add("diagram_in", water_flow(0.55, 0.06), 40.30, 1.0)
    add("pressure_press", thump(82, 0.24, 0.34), 41.62, 1.0)
    add("pressure_pulse", water_flow(1.25, 0.10), 41.68, 1.0)
    add("piston_response", click(740, 0.06, 0.22), 42.70, 1.0)
    add("formula_ping", chime([72, 79], 0.10, 0.13, 0.60), 43.55, 1.0)
    add("diagram_resolve", water_flow(0.55, 0.055), 44.85, 1.0)

    # S9 — final hero lift and success accent.
    add("hero_rise", ratchet(1.65, 9.0, 0.075), 46.95, 1.0)
    add("hero_success", chime([72, 76, 79, 84], 0.11, 0.20, 1.15), 46.55, 1.0)
    add("hero_settle", thump(90, 0.26, 0.34), 48.55, 1.0)
    add("final_sparkle", chime([84, 88, 91], 0.09, 0.13, 0.85), 49.48, 1.0)

    peak = float(np.max(np.abs(buf))) or 1.0
    buf *= 0.62 / peak
    return buf, time.perf_counter() - start_time, events


def validate_audio(path: Path, label: str) -> dict:
    probe = run(
        [
            FFPROBE,
            "-v",
            "error",
            "-show_entries",
            "format=duration,size:stream=codec_name,sample_rate,channels",
            "-of",
            "json",
            str(path),
        ]
    )
    info = json.loads(probe.stdout)
    dur = float(info["format"]["duration"])
    stream = info["streams"][0]
    if stream["codec_name"] not in ("mp3", "pcm_s16le", "aac"):
        raise RuntimeError(f"{label}: unexpected codec {stream['codec_name']}")
    if abs(dur - DURATION) > 0.12:
        raise RuntimeError(f"{label}: duration {dur:.3f}s outside tolerance")
    return {"duration": round(dur, 3), "codec": stream["codec_name"], "sample_rate": int(stream["sample_rate"]), "channels": int(stream["channels"])}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--skip-voice", action="store_true", help="Reuse existing fitted voice files")
    args = parser.parse_args()
    require_tooling()
    t0 = time.perf_counter()
    PUB.mkdir(parents=True, exist_ok=True)
    WORK.mkdir(parents=True, exist_ok=True)

    if args.skip_voice and all((VOICE / f"{s['id']}.wav").is_file() for s in SENTENCES):
        entries = load_existing_entries()
        voice_seconds = 0.0
        for e in entries:
            print(f"{e['id']}: fitted {e['duration']:.2f}s (tempo {e['tempo']:.2f}, reused)")
    else:
        entries, voice_seconds = synth_voices()

    n = int(DURATION * SR)
    voice_mix = np.zeros(n, dtype=np.float64)
    for e in entries:
        samples = read_wav(VOICE / f"{e['id']}.wav")
        i0 = int(e["start"] * SR)
        i1 = min(n, i0 + len(samples))
        if i1 <= i0:
            raise RuntimeError(f"{e['id']} starts outside timeline")
        voice_mix[i0:i1] += samples[: i1 - i0]
        if float(np.max(np.abs(voice_mix[i0:i1]))) < 0.01:
            raise RuntimeError(f"{e['id']} narration is silent")
    voice_wav = PROJ / "audio/voice_timeline.wav"
    write_wav(voice_wav, voice_mix)

    music, music_seconds = build_music()
    music_wav = PROJ / "audio/music.wav"
    write_wav(music_wav, music)

    sfx, sfx_seconds, sfx_events = build_sfx()
    sfx_wav = PROJ / "audio/sfx.wav"
    write_wav(sfx_wav, sfx)

    mix_start = time.perf_counter()
    mix_wav = PROJ / "audio/mix_premaster.wav"
    run(
        [
            FFMPEG,
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            str(voice_wav),
            "-i",
            str(music_wav),
            "-i",
            str(sfx_wav),
            "-filter_complex",
            "[0:a]asplit=3[v1][v2][v3];"
            "[1:a]volume=0.34[mus];"
            "[mus][v2]sidechaincompress=threshold=0.02:ratio=4.5:attack=12:release=280[mduck];"
            "[2:a]volume=0.32[sfx];"
            "[sfx][v3]sidechaincompress=threshold=0.025:ratio=4:attack=10:release=260[sduck];"
            "[v1]volume=1.55[vl];"
            "[vl][mduck][sduck]amix=inputs=3:duration=longest:weights=1.0 1.0 1.0:normalize=0,"
            "loudnorm=I=-15:TP=-2.0:LRA=9,aresample=44100[out]",
            "-map",
            "[out]",
            "-ac",
            "2",
            "-ar",
            "44100",
            str(mix_wav),
        ]
    )
    mix_seconds = time.perf_counter() - mix_start

    master_start = time.perf_counter()
    master_mp3 = PUB / "master.mp3"
    run(
        [
            FFMPEG,
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            str(mix_wav),
            "-c:a",
            "libmp3lame",
            "-b:a",
            "192k",
            str(master_mp3),
        ]
    )
    master_seconds = time.perf_counter() - master_start
    master_info = validate_audio(master_mp3, "master.mp3")

    loud = subprocess.run(
        [
            FFMPEG,
            "-hide_banner",
            "-i",
            str(mix_wav),
            "-af",
            "loudnorm=I=-15:TP=-2.0:LRA=9:print_format=json",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
    ).stderr
    import re

    loudness = {
        key: float(value)
        for key, value in re.findall(r'"(input_i|input_tp|input_lra)"\s*:\s*"([^"]+)"', loud)
    }
    if set(loudness) != {"input_i", "input_tp", "input_lra"}:
        raise RuntimeError(f"could not parse loudnorm measurement: {loud[-600:]}")
    # Guard final delivery loudness (EBU R128 / streaming-safe peak).
    if not (-16.5 <= loudness["input_i"] <= -14.0):
        raise RuntimeError(f"master loudness {loudness['input_i']} LUFS outside -16.5..-14.0")
    if loudness["input_tp"] > -1.0:
        raise RuntimeError(f"master true peak {loudness['input_tp']} dBTP too hot")

    narration = {
        "duration": DURATION,
        "fps": FPS,
        "voice": "en_US-ryan-high",
        "sentences": entries,
        "music": {"bpm": 104, "style": "marimba plucks, warm pad, soft bass, shaker", "seed": 20261226},
        "sfx": {"events": len(sfx_events), "seed": 20261227, "cues": sfx_events},
        "mix": {"target_lufs": -15, "target_tp": -2.0, "lra": 9, "master": str(master_mp3)},
        "master_validation": master_info,
    }
    (PROJ / "audio/narration.json").write_text(json.dumps(narration, indent=2) + "\n")

    total_seconds = time.perf_counter() - t0
    timing = {
        "voice_seconds": round(voice_seconds, 3),
        "music_seconds": round(music_seconds, 3),
        "sfx_seconds": round(sfx_seconds, 3),
        "mix_seconds": round(mix_seconds, 3),
        "master_seconds": round(master_seconds, 3),
        "total_seconds": round(total_seconds, 3),
        "skip_voice": bool(args.skip_voice),
        "measured_loudness": loudness,
        "master": master_info,
    }
    (PROJ / "audio/build_timing.json").write_text(json.dumps(timing, indent=2) + "\n")
    print(json.dumps(timing, indent=2))
    print("master:", master_mp3, f"{duration(master_mp3):.2f}s")


if __name__ == "__main__":
    main()
