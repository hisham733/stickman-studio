"""Original music and mining sound design for THE LAST INCH reimagined."""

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


def write_wav(path: Path, data: np.ndarray, *, peak: float | None = None) -> Path:
    arr = np.asarray(data, dtype=np.float64)
    if arr.ndim == 1:
        arr = np.repeat(arr[:, None], 2, axis=1)
    if peak is not None and np.max(np.abs(arr)) > 0:
        arr = arr / np.max(np.abs(arr)) * peak
    arr = np.clip(arr, -1.0, 1.0)
    pcm = np.round(arr * 32767.0).astype("<i2")
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(2)
        handle.setsampwidth(2)
        handle.setframerate(SR)
        handle.writeframes(pcm.reshape(-1).tobytes())
    return path


def add(target: np.ndarray, start: float, signal: np.ndarray, pan: float = 0.0) -> None:
    index = int(round(start * SR))
    if index >= len(target) or index < 0:
        return
    end = min(len(target), index + len(signal))
    if end <= index:
        return
    p = max(-1.0, min(1.0, pan))
    target[index:end, 0] += signal[: end - index] * math.sqrt((1.0 - p) / 2.0)
    target[index:end, 1] += signal[: end - index] * math.sqrt((1.0 + p) / 2.0)


def piano(freq: float, dur: float, amp: float, bright: float = 0.6) -> np.ndarray:
    t = np.arange(max(1, int(dur * SR))) / SR
    attack = np.minimum(1.0, t / 0.01)
    decay = np.exp(-t * (1.5 + freq / 520.0))
    rel = np.minimum(1.0, (dur - t) / 0.25)
    env = attack * decay * rel
    sig = np.zeros_like(t)
    for h in range(1, 7):
        sig += bright ** (h - 1) * np.sin(2 * math.pi * freq * h * t) / h ** 1.65
        sig += 0.15 * np.sin(2 * math.pi * freq * 1.004 * h * t) / h ** 1.6
    return sig * env * amp


def strings(freqs: list[float], dur: float, amp: float, bright: float = 0.42) -> np.ndarray:
    t = np.arange(max(1, int(dur * SR))) / SR
    env = np.clip(np.minimum(1.0, t / 1.2) * np.minimum(1.0, (dur - t) / 1.4), 0, 1)
    sig = np.zeros_like(t)
    for i, f in enumerate(freqs):
        vib = 1.0 + 0.0028 * np.sin(2 * math.pi * (4.5 + i * 0.35) * t)
        phase = 2 * math.pi * f * (0.998 + i * 0.0015) * np.cumsum(vib) / SR
        for h in range(1, 7):
            sig += np.sin(phase * h + i * 0.6) * bright ** (h - 1) / h ** 1.45
    return sig * env * amp / max(1.0, len(freqs) ** 0.7)


def thump(dur: float, freq: float, amp: float, decay: float = 14.0) -> np.ndarray:
    t = np.arange(int(dur * SR)) / SR
    env = np.minimum(1.0, t / 0.005) * np.exp(-t * decay) * np.minimum(1.0, (dur - t) / 0.08)
    return np.sin(2 * math.pi * freq * t) * env * amp


def noise_burst(dur: float, *, low: float | None, high: float | None, seed: int, amp: float) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    out = []
    for _ in range(2):
        raw = rng.normal(0, 1, n)
        spec = np.fft.rfft(raw)
        f = np.fft.rfftfreq(n, 1 / SR)
        mask = np.ones_like(f)
        if low is not None:
            mask /= 1.0 + (low / np.maximum(f, 1e-6)) ** 4
        if high is not None:
            mask /= 1.0 + (f / high) ** 4
        sig = np.fft.irfft(spec * mask, n=n)
        sig = sig / max(1e-9, np.max(np.abs(sig))) * amp
        out.append(sig)
    return np.stack(out, axis=1)


def build_music() -> Path:
    n = int(DURATION * SR)
    mus = np.zeros((n, 2), dtype=np.float64)
    # Section pads: mysterious E minor -> rhythmic search -> lonely -> discovery -> regret -> hope.
    pads = [
        (0.0, 11.5, [82.41, 123.47, 164.81, 246.94], 0.075),
        (10.0, 10.5, [98.0, 146.83, 196.0, 293.66], 0.08),
        (20.0, 10.5, [82.41, 123.47, 164.81, 196.0], 0.065),
        (30.0, 2.8, [82.41, 123.47, 164.81, 246.94], 0.10),
        (32.6, 2.6, [130.81, 164.81, 196.0, 261.63], 0.11),
        (35.0, 2.6, [98.0, 146.83, 196.0, 246.94], 0.115),
        (37.4, 2.6, [146.83, 185.0, 220.0, 293.66], 0.12),
        (39.8, 2.6, [82.41, 123.47, 164.81, 246.94, 329.63], 0.12),
        (42.2, 2.6, [65.41, 98.0, 130.81, 196.0], 0.09),
        (44.6, 2.4, [73.42, 110.0, 146.83, 220.0], 0.085),
        (46.8, 2.4, [82.41, 123.47, 164.81, 196.0], 0.085),
        (49.0, 2.6, [98.0, 146.83, 196.0, 246.94], 0.095),
        (51.4, 2.4, [130.81, 164.81, 196.0, 261.63], 0.10),
        (53.6, 2.4, [146.83, 185.0, 220.0, 293.66], 0.105),
        (55.8, 2.2, [98.0, 146.83, 196.0, 246.94], 0.11),
        (57.8, 2.8, [130.81, 164.81, 196.0, 261.63, 329.63, 392.0], 0.115),
    ]
    for start, dur, freqs, amp in pads:
        add(mus, start, strings(freqs, dur + 1.2, amp, bright=0.4 if start < 30 else 0.52), 0.0)

    # Opening sparse motif 0–10s (mysterious/adventurous).
    for start, freq in [(0.8, 329.63), (2.4, 392.0), (4.0, 493.88), (5.8, 440.0), (7.4, 392.0), (9.0, 293.66)]:
        add(mus, start, piano(freq, 3.0, 0.22, 0.55), -0.18 if int(start) % 2 else 0.18)

    # 10–30s rhythmic mining ostinato with 104 BPM pulse.
    beat = 60.0 / 104.0
    arp = [164.81, 196.0, 246.94, 293.66, 246.94, 196.0]
    t = 10.0
    idx = 0
    while t < 29.6:
        add(mus, t, piano(arp[idx % len(arp)], 0.75, 0.18, 0.68), -0.15 + 0.15 * (idx % 3))
        if idx % 4 == 0:
            add(mus, t, thump(0.35, 73.42, 0.22, 16.0), 0.0)
        t += beat / 2
        idx += 1
    # 20–30s separation becomes quieter/sparser.
    for start, freq in [(20.5, 329.63), (23.0, 293.66), (25.6, 246.94), (28.0, 220.0)]:
        add(mus, start, piano(freq, 3.2, 0.18, 0.48), 0.15 if int(start) % 2 else -0.15)

    # 30–42s discovery build: rising arpeggio and fuller strings.
    for cycle_start, chord in [
        (30.0, [82.41, 123.47, 164.81, 246.94, 329.63]),
        (32.6, [130.81, 164.81, 196.0, 261.63, 329.63]),
        (35.0, [98.0, 146.83, 196.0, 246.94, 293.66]),
        (37.4, [146.83, 185.0, 220.0, 293.66, 369.99]),
        (39.8, [82.41, 123.47, 164.81, 246.94, 329.63, 493.88]),
    ]:
        for j, freq in enumerate(chord):
            add(mus, cycle_start + j * 0.18, piano(freq, 1.8, 0.23, 0.64), -0.25 + j * 0.1)
    # 42–52s restrained melancholic realization.
    for start, freq in [(42.5, 196.0), (44.0, 164.81), (45.6, 146.83), (47.4, 196.0), (49.0, 246.94), (50.8, 164.81)]:
        add(mus, start, piano(freq, 3.5, 0.19, 0.48), 0.12 if int(start) % 2 else -0.12)
    # 52–60s hopeful resolution melody.
    for start, freq in [(52.4, 261.63), (53.4, 329.63), (54.4, 392.0), (55.4, 329.63), (56.4, 293.66), (57.4, 392.0), (58.4, 523.25), (59.2, 659.25)]:
        add(mus, start, piano(freq, 2.8, 0.22, 0.62), 0.15 if int(start) % 2 else -0.15)
    for start, freq in [(42.8, 1046.5), (44.8, 987.77), (47.0, 880.0), (50.0, 783.99), (52.5, 1046.5), (55.5, 1318.51), (58.5, 1567.98)]:
        t = np.arange(int(2.4 * SR)) / SR
        env = np.minimum(1.0, t / 0.03) * np.exp(-t * 2.5) * np.minimum(1.0, (2.4 - t) / 0.5)
        sig = (np.sin(2 * math.pi * freq * t) + 0.25 * np.sin(2 * math.pi * freq * 2.01 * t)) * env * 0.025
        add(mus, start, sig, 0.25 if int(start) % 2 else -0.25)
    mus -= np.mean(mus, axis=0, keepdims=True)
    return write_wav(OUT / "music.wav", mus, peak=0.56)


def make_environment() -> list[Path]:
    paths = []
    # Underground ambience / low rumble.
    amb = noise_burst(DURATION, low=28, high=180, seed=7, amp=0.13)
    t = np.arange(int(DURATION * SR)) / SR
    amb *= (0.82 + 0.18 * np.sin(2 * math.pi * 0.08 * t))[:, None]
    paths.append(write_wav(OUT / "mine_ambience.wav", amb, peak=0.16))
    # Pickaxe clank + thud.
    dur = 0.65
    t = np.arange(int(dur * SR)) / SR
    clank = np.zeros_like(t)
    for f, a, d in [(1180.0, 0.22, 16.0), (1670.0, 0.15, 22.0), (2310.0, 0.09, 28.0)]:
        clank += np.sin(2 * math.pi * f * t) * a * np.exp(-t * d)
    thud = np.sin(2 * math.pi * 88.0 * t) * np.exp(-t * 17.0) * 0.55
    grit = noise_burst(dur, low=250, high=3000, seed=19, amp=0.28)[:, 0] * np.exp(-t * 12.0)
    sig = (clank + thud + grit) * np.minimum(1.0, t / 0.004) * np.minimum(1.0, (dur - t) / 0.08)
    paths.append(write_wav(OUT / "pick_impact.wav", sig, peak=0.46))
    # Rock fall / rubble.
    dur = 2.6
    t = np.arange(int(dur * SR)) / SR
    rng = np.random.default_rng(23)
    rubble = noise_burst(dur, low=120, high=1600, seed=29, amp=0.32)[:, 0]
    hits = np.zeros_like(t)
    for k in range(6):
        delay = 0.08 + 0.31 * k
        idx = int(delay * SR)
        if idx < len(t):
            seg_t = t[: len(t) - idx]
            hits[idx:] += np.sin(2 * math.pi * (170 + 45 * k) * seg_t) * np.exp(-seg_t * (22 + 3 * k)) * (0.4 / (1 + 0.25 * k))
    sig = (rubble * (0.35 + 0.65 * np.exp(-t * 1.8)) + hits) * np.minimum(1.0, t / 0.01)
    paths.append(write_wav(OUT / "rock_fall.wav", sig, peak=0.37))
    # Soil scrape.
    dur = 1.35
    t = np.arange(int(dur * SR)) / SR
    soil = noise_burst(dur, low=180, high=2400, seed=37, amp=0.3)[:, 0]
    env = np.minimum(1.0, t / 0.12) * np.sin(math.pi * np.minimum(1.0, t / dur)) ** 0.7
    paths.append(write_wav(OUT / "soil.wav", soil * env, peak=0.23))
    # Footsteps.
    dur = 0.45
    t = np.arange(int(dur * SR)) / SR
    step = np.sin(2 * math.pi * 76.0 * t) * np.exp(-t * 27.0) * 0.7 + noise_burst(dur, low=100, high=1300, seed=41, amp=0.22)[:, 0] * np.exp(-t * 18.0)
    step *= np.minimum(1.0, t / 0.006) * np.minimum(1.0, (dur - t) / 0.08)
    paths.append(write_wav(OUT / "footstep.wav", step, peak=0.34))
    # Gold discovery impact.
    dur = 3.8
    t = np.arange(int(dur * SR)) / SR
    boom = (np.sin(2 * math.pi * 44.0 * t) * np.exp(-t * 2.3) * 0.8 + np.sin(2 * math.pi * 66.0 * t) * np.exp(-t * 3.3) * 0.35)
    shimmer = np.zeros_like(t)
    for f in (659.25, 987.77, 1318.51, 1975.53, 2637.02):
        shimmer += np.sin(2 * math.pi * f * t) * np.exp(-t * 2.0) * 0.12
    noise = noise_burst(dur, low=100, high=4000, seed=47, amp=0.25)[:, 0] * np.exp(-t * 3.0)
    sig = ((boom + shimmer + noise) * np.minimum(1.0, t / 0.012) * np.minimum(1.0, (dur - t) / 0.4))
    paths.append(write_wav(OUT / "gold_impact.wav", sig, peak=0.44))
    # Small gold glint.
    dur = 2.2
    t = np.arange(int(dur * SR)) / SR
    glint = np.zeros_like(t)
    for f, a, d in [(880.0, 0.3, 2.4), (1320.0, 0.2, 3.1), (1760.0, 0.12, 3.8), (2640.0, 0.07, 4.8)]:
        glint += np.sin(2 * math.pi * f * t) * a * np.exp(-t * d)
    glint *= np.minimum(1.0, t / 0.008) * np.minimum(1.0, (dur - t) / 0.35)
    paths.append(write_wav(OUT / "gold_glint.wav", glint, peak=0.23))
    # Transition sweep.
    dur = 1.4
    t = np.arange(int(dur * SR)) / SR
    sweep = noise_burst(dur, low=300, high=3000, seed=53, amp=0.3)[:, 0] * np.sin(math.pi * np.minimum(1.0, t / dur)) ** 1.3
    paths.append(write_wav(OUT / "transition.wav", sweep, peak=0.22))
    return paths


def build_plan() -> Path:
    cues: list[dict[str, Any]] = []

    def cue(cid: str, kind: str, file: str, start: float, dur: float, gain: float) -> None:
        cues.append({
            "cue_id": cid,
            "kind": kind,
            "path": file,
            "start_seconds": round(start, 3),
            "duration_seconds": round(dur, 3),
            "gain_db": gain,
            "loop": False,
        })

    cue("score", "music", "music.wav", 0.0, 60.0, 0.0)
    cue("mine-ambience", "sfx", "mine_ambience.wav", 0.0, 60.0, -9.0)
    picks = [1.1, 2.0, 2.9, 4.1, 4.8, 6.0, 7.1, 8.2, 10.8, 11.6, 12.4, 13.8, 14.6, 15.4, 16.8, 17.6, 18.4, 23.8, 24.7, 25.6, 26.5, 27.4, 28.3, 30.8, 31.7, 32.6, 33.5, 34.4, 35.3]
    for i, start in enumerate(picks):
        cue(f"pick-{i:02d}", "sfx", "pick_impact.wav", start, 0.65, -12.0 if i < 18 else -10.0)
    for i, start in enumerate([6.4, 16.4, 28.9, 35.8, 39.0]):
        cue(f"rockfall-{i:02d}", "sfx", "rock_fall.wav", start, 2.6, -13.0)
    for i, start in enumerate([3.6, 9.4, 14.0, 21.8, 26.8, 32.0]):
        cue(f"soil-{i:02d}", "sfx", "soil.wav", start, 1.35, -15.0)
    for i, start in enumerate([0.4, 0.9, 1.4, 1.9, 5.4, 5.9, 6.4, 7.9, 8.4, 9.9, 18.9, 19.4, 20.0, 37.2, 38.0, 38.8, 46.0, 46.8, 47.6, 52.2, 53.0, 54.6, 55.4]):
        cue(f"step-{i:02d}", "sfx", "footstep.wav", start, 0.45, -15.0)
    cue("gold-impact", "sfx", "gold_impact.wav", 36.5, 3.8, -3.0)
    cue("gold-impact-2", "sfx", "gold_impact.wav", 49.5, 3.8, -9.0)
    for i, start in enumerate([36.9, 38.2, 40.5, 45.8, 49.0, 53.0, 55.8, 58.0]):
        cue(
            f"gold-glint-{i:02d}",
            "sfx",
            "gold_glint.wav",
            start,
            min(2.2, 60.0 - start),
            -12.0,
        )
    for i, start in enumerate([10.0, 20.0, 30.0, 42.0, 52.0]):
        cue(f"transition-{i:02d}", "sfx", "transition.wav", start, 1.4, -14.0)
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
    make_environment()
    build_music()
    print(build_plan())


if __name__ == "__main__":
    main()
