"""Generate original THE LAST LIGHT music, sound effects, and Stage 5 AudioPlan."""

from __future__ import annotations

import json
import math
import wave
from pathlib import Path
from typing import Any

import numpy as np

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "audio_sources"
OUT.mkdir(parents=True, exist_ok=True)
SR = 48000
DURATION = 60.0


def write_wav(path: Path, stereo: np.ndarray, *, peak: float | None = None) -> Path:
    data = np.asarray(stereo, dtype=np.float64)
    if data.ndim == 1:
        data = np.repeat(data[:, None], 2, axis=1)
    if peak is not None and np.max(np.abs(data)) > 0:
        data = data / np.max(np.abs(data)) * peak
    data = np.clip(data, -1.0, 1.0)
    pcm = np.round(data * 32767.0).astype("<i2")
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(2)
        handle.setsampwidth(2)
        handle.setframerate(SR)
        handle.writeframes(pcm.reshape(-1).tobytes())
    return path


def add_segment(target: np.ndarray, start: float, signal: np.ndarray, pan: float = 0.0) -> None:
    start_index = max(0, int(round(start * SR)))
    if start_index >= len(target):
        return
    end = min(len(target), start_index + len(signal))
    if end <= start_index:
        return
    left = math.sqrt((1.0 - max(-1.0, min(1.0, pan))) / 2.0)
    right = math.sqrt((1.0 + max(-1.0, min(1.0, pan))) / 2.0)
    target[start_index:end, 0] += signal[: end - start_index] * left
    target[start_index:end, 1] += signal[: end - start_index] * right


def piano_note(freq: float, duration: float, amp: float, *, brightness: float = 1.0) -> np.ndarray:
    t = np.arange(max(1, int(duration * SR))) / SR
    attack = np.minimum(1.0, t / 0.012)
    decay = np.exp(-t * (1.8 + freq / 450.0))
    env = attack * decay * np.minimum(1.0, (duration - t) / 0.35)
    signal = np.zeros_like(t)
    for harmonic in range(1, 7):
        signal += (brightness ** (harmonic - 1)) * np.sin(2 * math.pi * freq * harmonic * t) / (harmonic ** 1.7)
        signal += 0.18 * np.sin(2 * math.pi * freq * harmonic * 1.003 * t) / (harmonic ** 1.6)
    return signal * env * amp


def pad_chord(freqs: list[float], duration: float, amp: float, *, brightness: float = 0.5) -> np.ndarray:
    t = np.arange(max(1, int(duration * SR))) / SR
    attack = np.minimum(1.0, t / 1.4)
    release = np.minimum(1.0, (duration - t) / 1.7)
    env = np.clip(attack * release, 0.0, 1.0)
    signal = np.zeros_like(t)
    for index, freq in enumerate(freqs):
        detune = 0.997 + index * 0.002
        vibrato = 1.0 + 0.0025 * np.sin(2 * math.pi * (4.2 + index * 0.4) * t)
        phase = 2 * math.pi * freq * detune * np.cumsum(vibrato) / SR
        for harmonic in range(1, 9):
            signal += np.sin(phase * harmonic + index * 0.7) * (brightness ** (harmonic - 1)) / (harmonic ** 1.5)
        signal += 0.45 * np.sin(phase * 0.5)
    return signal * env * amp / max(1.0, len(freqs) ** 0.7)


def pluck_sequence(target: np.ndarray, start: float, step: float, notes: list[float], amp: float, *, pan_cycle: bool = True) -> None:
    for index, freq in enumerate(notes):
        pan = -0.25 + 0.5 * ((index % 3) / 2) if pan_cycle else 0.0
        add_segment(target, start + index * step, piano_note(freq, step * 2.4, amp * (0.88 if index else 1.0)), pan)


def build_music() -> Path:
    n = int(DURATION * SR)
    music = np.zeros((n, 2), dtype=np.float64)
    # Long dark-to-hope harmonic pads.
    pads: list[tuple[float, float, list[float], float]] = [
        (0.0, 11.0, [73.42, 110.0, 146.83, 174.61, 220.0], 0.072),
        (10.0, 11.0, [55.0, 110.0, 164.81, 220.0, 261.63], 0.075),
        (20.0, 3.2, [146.83, 174.61, 220.0, 293.66], 0.08),
        (23.0, 3.0, [116.54, 146.83, 174.61, 233.08], 0.085),
        (25.8, 2.8, [87.31, 130.81, 174.61, 220.0], 0.085),
        (28.4, 2.7, [130.81, 164.81, 196.0, 261.63], 0.09),
        (30.8, 2.6, [146.83, 174.61, 220.0, 293.66], 0.105),
        (33.2, 2.6, [116.54, 146.83, 174.61, 233.08], 0.11),
        (35.6, 2.4, [87.31, 130.81, 174.61, 220.0], 0.115),
        (37.8, 2.8, [130.81, 164.81, 196.0, 261.63], 0.115),
        (40.2, 2.2, [87.31, 130.81, 174.61, 220.0], 0.12),
        (42.2, 2.2, [130.81, 164.81, 196.0, 261.63], 0.125),
        (44.2, 2.2, [98.0, 146.83, 196.0, 246.94], 0.125),
        (46.2, 2.2, [116.54, 146.83, 174.61, 233.08], 0.13),
        (48.2, 2.0, [87.31, 130.81, 174.61, 220.0], 0.13),
        (50.0, 2.6, [87.31, 130.81, 174.61, 261.63], 0.12),
        (52.4, 2.4, [130.81, 164.81, 196.0, 261.63], 0.12),
        (54.6, 2.4, [98.0, 123.47, 146.83, 196.0, 246.94], 0.115),
        (56.8, 3.2, [87.31, 130.81, 174.61, 261.63, 349.23, 440.0], 0.115),
    ]
    for start, dur, freqs, amp in pads:
        signal = pad_chord(freqs, dur + 1.5, amp, brightness=0.46 if start < 30 else 0.55)
        add_segment(music, start, signal, 0.0)

    # Sparse, lonely piano in the darkness and signal sections (0–20s).
    dark_notes = [
        (0.8, 293.66), (2.6, 349.23), (4.8, 220.0), (7.0, 261.63), (9.0, 293.66),
        (10.6, 261.63), (12.0, 329.63), (13.8, 246.94), (15.6, 293.66), (17.2, 329.63),
        (18.6, 220.0),
    ]
    for start, freq in dark_notes:
        add_segment(music, start, piano_note(freq, 3.4, 0.22, brightness=0.55), 0.18 if int(start) % 2 else -0.18)

    # Emotional piano arpeggios (20–40s), rising tension and handover swell.
    chords = [
        (20.0, [146.83, 174.61, 220.0, 293.66], 0.8, 0.21),
        (23.0, [116.54, 146.83, 174.61, 233.08], 0.8, 0.22),
        (25.8, [87.31, 130.81, 174.61, 220.0], 0.7, 0.23),
        (28.4, [130.81, 164.81, 196.0, 261.63], 0.7, 0.23),
        (30.8, [146.83, 174.61, 220.0, 293.66, 349.23], 0.65, 0.26),
        (33.2, [116.54, 146.83, 174.61, 233.08, 293.66], 0.65, 0.27),
        (35.6, [87.31, 130.81, 174.61, 220.0, 261.63], 0.6, 0.29),
        (37.8, [130.81, 164.81, 196.0, 261.63, 329.63], 0.7, 0.28),
    ]
    for start, notes, step, amp in chords:
        pluck_sequence(music, start, step, notes, amp)
        add_segment(music, start, piano_note(notes[0] / 2, 2.8 - 2.4, amp * 0.9, brightness=0.45), -0.05)
    # Awakening: bright ascending arpeggios and high shimmer.
    awaken = [
        (40.2, [174.61, 220.0, 261.63, 349.23, 440.0], 0.28, 0.24),
        (42.2, [261.63, 329.63, 392.0, 523.25, 659.25], 0.28, 0.25),
        (44.2, [196.0, 246.94, 293.66, 392.0, 493.88], 0.28, 0.25),
        (46.2, [233.08, 293.66, 349.23, 466.16, 587.33], 0.28, 0.26),
        (48.2, [174.61, 220.0, 261.63, 349.23, 440.0], 0.28, 0.26),
    ]
    for start, notes, step, amp in awaken:
        pluck_sequence(music, start, step, notes, amp)
        add_segment(music, start, piano_note(notes[0] / 2, 2.4, amp * 0.8, brightness=0.45), -0.05)
    # Resolution melody (50–60s).
    melody = [
        (50.4, 440.0), (51.2, 392.0), (52.0, 349.23), (52.8, 392.0), (53.6, 523.25),
        (54.5, 493.88), (55.4, 440.0), (56.2, 392.0), (57.0, 349.23), (57.8, 440.0),
        (58.7, 523.25), (59.4, 698.46),
    ]
    for start, freq in melody:
        add_segment(music, start, piano_note(freq, 2.8, 0.26, brightness=0.62), 0.1 if int(start * 10) % 2 else -0.1)
    # Soft high bell shimmer in awakening/ending.
    for start, freq in [(40.5, 1046.5), (43.0, 1174.66), (45.5, 1318.51), (48.0, 1567.98), (51.0, 1318.51), (54.0, 1567.98), (57.2, 1760.0), (59.0, 2093.0)]:
        t = np.arange(int(2.4 * SR)) / SR
        env = np.minimum(1.0, t / 0.03) * np.exp(-t * 2.2) * np.minimum(1.0, (2.4 - t) / 0.5)
        signal = (np.sin(2 * math.pi * freq * t) + 0.35 * np.sin(2 * math.pi * freq * 2.01 * t)) * env * 0.028
        add_segment(music, start, signal, 0.3 if int(start) % 2 else -0.3)
    music -= np.mean(music, axis=0, keepdims=True)
    path = OUT / "music.wav"
    write_wav(path, music, peak=0.58)
    return path


def filtered_noise(duration: float, *, low: float | None, high: float | None, seed: int, amp: float, modulation: float = 0.0) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(duration * SR)
    channels = []
    for _ in range(2):
        noise = rng.normal(0.0, 1.0, n)
        spec = np.fft.rfft(noise)
        freqs = np.fft.rfftfreq(n, 1.0 / SR)
        mask = np.ones_like(freqs)
        if low is not None:
            mask *= 1.0 / (1.0 + (low / np.maximum(freqs, 1e-6)) ** 4)
        if high is not None:
            mask *= 1.0 / (1.0 + (freqs / high) ** 4)
        filtered = np.fft.irfft(spec * mask, n=n)
        filtered = filtered / max(1e-9, np.max(np.abs(filtered)))
        if modulation > 0:
            t = np.arange(n) / SR
            filtered *= 1.0 - modulation * (0.5 + 0.5 * np.sin(2 * math.pi * 0.11 * t + seed))
        channels.append(filtered * amp)
    return np.stack(channels, axis=1)


def make_wind() -> Path:
    path = OUT / "wind.wav"
    write_wav(path, filtered_noise(DURATION, low=35, high=420, seed=11, amp=0.17, modulation=0.35), peak=0.22)
    return path


def make_rain() -> Path:
    path = OUT / "rain.wav"
    write_wav(path, filtered_noise(30.0, low=900, high=6500, seed=23, amp=0.13, modulation=0.2), peak=0.18)
    return path


def make_footstep() -> Path:
    dur = 0.5
    t = np.arange(int(dur * SR)) / SR
    thud = np.sin(2 * math.pi * 92.0 * t) * np.exp(-t * 24.0)
    scuff = filtered_noise(dur, low=180, high=1800, seed=31, amp=1.0)[:, 0] * np.exp(-t * 16.0)
    signal = (thud * 0.68 + scuff * 0.35) * np.minimum(1.0, t / 0.006) * np.minimum(1.0, (dur - t) / 0.08)
    return write_wav(OUT / "footstep.wav", signal, peak=0.42)


def make_lantern_swing() -> Path:
    dur = 1.4
    t = np.arange(int(dur * SR)) / SR
    env = np.minimum(1.0, t / 0.12) * np.exp(-np.maximum(0, t - 0.15) * 2.0) * np.minimum(1.0, (dur - t) / 0.3)
    sig = np.zeros_like(t)
    for freq, amp in [(392.0, 0.25), (587.33, 0.18), (784.0, 0.11), (1174.66, 0.07)]:
        sig += np.sin(2 * math.pi * freq * t + 0.8 * np.sin(2 * math.pi * 2.2 * t)) * amp
    sig *= env
    return write_wav(OUT / "lantern_swing.wav", sig, peak=0.27)


def make_candle_ignite() -> Path:
    dur = 1.7
    t = np.arange(int(dur * SR)) / SR
    noise = filtered_noise(dur, low=700, high=7000, seed=41, amp=1.0)[:, 0]
    spark = noise * np.exp(-np.maximum(0, t - 0.05) * 6.0) * np.minimum(1.0, t / 0.01)
    whoosh = np.sin(2 * math.pi * (240.0 + 420.0 * np.minimum(1.0, t / 0.4)) * t) * np.exp(-t * 2.4) * 0.24
    sig = spark * 0.4 + whoosh
    return write_wav(OUT / "candle_ignite.wav", sig, peak=0.38)


def make_flame_soft() -> Path:
    dur = 20.0
    base = filtered_noise(dur, low=90, high=1200, seed=53, amp=0.12, modulation=0.3)
    t = np.arange(int(dur * SR)) / SR
    flicker = 1.0 + 0.16 * np.sin(2 * math.pi * 2.1 * t) + 0.09 * np.sin(2 * math.pi * 3.7 * t)
    return write_wav(OUT / "flame_soft.wav", base * flicker[:, None], peak=0.15)


def make_chime() -> Path:
    dur = 2.8
    t = np.arange(int(dur * SR)) / SR
    sig = np.zeros_like(t)
    for freq, amp, decay in [(659.25, 0.28, 2.4), (987.77, 0.18, 3.0), (1318.51, 0.12, 3.7), (1975.53, 0.07, 4.4)]:
        sig += np.sin(2 * math.pi * freq * t) * amp * np.exp(-t * decay)
    sig *= np.minimum(1.0, t / 0.01) * np.minimum(1.0, (dur - t) / 0.4)
    return write_wav(OUT / "chime.wav", sig, peak=0.24)


def make_soft_impact() -> Path:
    dur = 1.8
    t = np.arange(int(dur * SR)) / SR
    sig = np.sin(2 * math.pi * 52.0 * t) * np.exp(-t * 4.2) * 0.75
    sig += np.sin(2 * math.pi * 104.0 * t) * np.exp(-t * 6.5) * 0.18
    sig += filtered_noise(dur, low=40, high=260, seed=61, amp=1.0)[:, 0] * np.exp(-t * 8.0) * 0.35
    sig *= np.minimum(1.0, t / 0.008) * np.minimum(1.0, (dur - t) / 0.25)
    return write_wav(OUT / "soft_impact.wav", sig, peak=0.42)


def build_plan() -> Path:
    cues: list[dict[str, Any]] = []

    def cue(cid: str, kind: str, filename: str, start: float, duration: float, gain: float) -> None:
        cues.append({
            "cue_id": cid,
            "kind": kind,
            "path": filename,
            "start_seconds": round(start, 3),
            "duration_seconds": round(duration, 3),
            "gain_db": gain,
            "loop": False,
        })

    cue("music-score", "music", "music.wav", 0.0, 60.0, 0.0)
    cue("wind-bed", "sfx", "wind.wav", 0.0, 60.0, -8.0)
    cue("rain-bed", "sfx", "rain.wav", 0.0, 28.0, -10.0)
    footstep_times = [1.1, 2.7, 4.3, 5.9, 7.5, 9.1, 12.8, 14.4, 16.0, 17.6, 21.4, 23.0, 25.0, 27.0, 30.9, 32.9, 35.2, 37.2, 41.6, 43.6, 45.6, 47.6, 49.2, 52.2, 54.2, 56.2]
    for index, start in enumerate(footstep_times):
        cue(f"footstep-{index:02d}", "sfx", "footstep.wav", start, 0.5, -11.0)
    for index, start in enumerate([0.4, 8.2, 14.0, 20.0, 30.8, 33.8, 36.0, 52.5]):
        cue(f"lantern-move-{index:02d}", "sfx", "lantern_swing.wav", start, 1.4, -12.0)
    cue("candle-ignite", "sfx", "candle_ignite.wav", 40.5, 1.7, -5.0)
    cue("flame-soft", "sfx", "flame_soft.wav", 41.0, 18.5, -9.0)
    for index, start in enumerate([42.8, 44.8, 46.8, 48.8, 51.2, 53.2, 55.2, 57.2, 58.6]):
        cue(
            f"city-chime-{index:02d}",
            "sfx",
            "chime.wav",
            start,
            min(2.8, 60.0 - start),
            -12.0,
        )
    for index, start in enumerate([30.0, 40.0, 50.0]):
        cue(f"soft-impact-{index:02d}", "sfx", "soft_impact.wav", start, 1.8, -7.0)
    cues.sort(key=lambda item: (item["start_seconds"], item["cue_id"]))
    plan = {
        "schema_version": "1.0",
        "timeline": {"duration_seconds": 60.0, "fps": 30.0, "frame_count": 1800},
        "cues": cues,
        "allowed_silence_windows": [],
        "voice_overlap_policy": {"mode": "allow", "max_overlap_seconds": 0.0, "allowed_pairs": []},
        "scene_voice_overlap_policies": {},
    }
    path = OUT / "audio_plan.json"
    path.write_text(json.dumps(plan, indent=2) + "\n", encoding="utf-8")
    return path


def main() -> None:
    make_wind()
    make_rain()
    make_footstep()
    make_lantern_swing()
    make_candle_ignite()
    make_flame_soft()
    make_chime()
    make_soft_impact()
    build_music()
    plan = build_plan()
    print(f"Generated original music/SFX and {plan}")


if __name__ == "__main__":
    main()
