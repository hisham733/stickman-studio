"""Original 120-second synchronized SFX stems for how_jet_engines_work.

Eleven stereo 48 kHz PCM16 cues, one per shot, synthesized with NumPy only.
No narration, music or sampled material. Cue events follow the animation:
  runway 0-8 s (fan close-up after ~4.1 s), exploded 8-18 s,
  fan 18-32 s, bypass 32-44 s, compressor 44-58 s, combustor 58-72 s,
  turbine 72-86 s, exhaust 86-98 s, full 98-110 s, reassemble 110-115 s,
  climb 115-120 s. Continuous combustion uses steady noise/filtered roar only.
"""

from __future__ import annotations

import json
import time
import wave
from pathlib import Path

import numpy as np

SR = 48000
OUT = Path(__file__).resolve().parent
RNG = np.random.default_rng(20261231)


def ad(n: int, attack: float, decay: float) -> np.ndarray:
    t = np.arange(n, dtype=np.float64) / SR
    return np.clip(t / max(attack, 1e-6), 0.0, 1.0) * np.exp(-t / max(decay, 1e-6))


def smooth_env(t: np.ndarray, attack: float, release: float, dur: float) -> np.ndarray:
    return np.clip(t / max(attack, 1e-6), 0, 1) * np.clip((dur - t) / max(release, 1e-6), 0, 1)


def band(x: np.ndarray, low: int, high: int) -> np.ndarray:
    y = x.copy()
    if high > 1:
        y = y - np.convolve(y, np.ones(high) / high, mode="same")
    if low > 1:
        y = np.convolve(y, np.ones(low) / low, mode="same")
    return y / (np.max(np.abs(y)) + 1e-12)


def noise(n: int, low: int, high: int) -> np.ndarray:
    return band(RNG.standard_normal(n), low, high)


def add_pan(left: np.ndarray, right: np.ndarray, sig: np.ndarray, t0: float, gain: float, pan: float) -> None:
    start = max(0, int(round(t0 * SR)))
    if start >= len(left):
        return
    end = min(len(left), start + len(sig))
    ang = (pan + 1.0) * 0.25 * np.pi
    left[start:end] += gain * sig[: end - start] * np.cos(ang)
    right[start:end] += gain * sig[: end - start] * np.sin(ang)


def fade(x: np.ndarray, t_in: float = 0.05, t_out: float = 0.09) -> np.ndarray:
    n = len(x)
    ni = min(n, int(t_in * SR))
    no = min(n, int(t_out * SR))
    if ni > 0:
        x[:ni] *= np.linspace(0.0, 1.0, ni) ** 0.8
    if no > 0:
        x[-no:] *= np.linspace(1.0, 0.0, no) ** 1.2
    return x


def click(freq: float, dur: float = 0.09, decay: float = 55.0) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    return (
        np.sin(2 * np.pi * freq * t) * np.exp(-t * decay)
        + 0.35 * np.sin(2 * np.pi * freq * 2.07 * t) * np.exp(-t * decay * 1.4)
        + 0.24 * np.diff(RNG.standard_normal(n), prepend=0.0) * np.exp(-t * 180)
    ) * ad(n, 0.0008, 0.02)


def whoosh(dur: float, low: int = 60, high: int = 10, rise: float = 0.6) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** (0.8 + 0.8 * rise)
    return noise(n, low, high) * env


def fan_tone(n: int, f0: float, gain: float = 1.0) -> tuple[np.ndarray, np.ndarray]:
    t = np.arange(n) / SR
    # Blade-pass whine plus broadband air noise.
    wob = 0.55 + 0.15 * np.sin(2 * np.pi * 0.7 * t)
    hum = (
        np.sin(2 * np.pi * f0 * t) * 0.20
        + np.sin(2 * np.pi * f0 * 1.5 * t + 0.6) * 0.10
        + np.sin(2 * np.pi * f0 * 2.02 * t + 1.1) * 0.06
    )
    air = noise(n, 70, 9) * 0.22
    sig = (hum * wob + air) * gain
    left = sig.copy()
    right = sig.copy() * 0.95
    left += 0.10 * sig * np.sin(2 * np.pi * 0.11 * t)
    right -= 0.10 * sig * np.sin(2 * np.pi * 0.11 * t)
    return left, right


def jet_roar(n: int, gain: float = 1.0, warmth: float = 0.5) -> tuple[np.ndarray, np.ndarray]:
    t = np.arange(n) / SR
    low = noise(n, 55, 8) * 0.55
    mid = noise(n, 22, 4) * 0.28
    hiss = noise(n, 12, 3) * 0.10 * warmth
    slow = 0.82 + 0.18 * np.sin(2 * np.pi * 0.23 * t + 0.4)
    sig = (low + mid + hiss) * slow * gain
    left = sig.copy()
    right = sig.copy() * 0.93
    left += 0.14 * sig * np.sin(2 * np.pi * 0.17 * t)
    right -= 0.14 * sig * np.sin(2 * np.pi * 0.17 * t)
    return left, right


def runway() -> tuple[np.ndarray, np.ndarray]:
    dur = 8.0
    n = int(dur * SR)
    t = np.arange(n) / SR
    left, right = jet_roar(n, 0.34)
    # Takeoff roll rumble growing with speed.
    roll = noise(n, 80, 12) * 0.20 * (0.2 + 0.8 * np.clip(t / 4.6, 0, 1))
    left += roll
    right += roll * 0.95
    # Turbofan spool whine rising.
    f = 120 + 70 * np.clip(t / 5.2, 0, 1)
    phase = 2 * np.pi * np.cumsum(f) / SR
    whine = (np.sin(phase) * 0.11 + np.sin(2 * phase + 0.5) * 0.05) * np.clip(t / 0.8, 0, 1)
    left += whine
    right += whine * 0.9
    # Camera push whoosh into the fan close-up at ~4.1 s.
    add_pan(left, right, whoosh(1.8, 55, 9, 1.2), 3.9, 0.34, 0.12)
    for i, t0 in enumerate((0.25, 1.7, 3.3, 4.15)):
        add_pan(left, right, click(360 + 60 * i, 0.08, 65), t0, 0.13, -0.14 + 0.09 * i)
    return fade(left), fade(right)


def exploded() -> tuple[np.ndarray, np.ndarray]:
    dur = 10.0
    n = int(dur * SR)
    t = np.arange(n) / SR
    left, right = fan_tone(n, 92.0, 0.14)
    # Five module separation slides as explode goes 0 -> 1 over ~5 s.
    for i, t0 in enumerate((0.35, 1.1, 2.0, 3.0, 4.0)):
        add_pan(left, right, whoosh(1.1, 80, 11, 0.4), t0, 0.30, -0.2 + 0.1 * i)
        add_pan(left, right, click(420 - 35 * i, 0.11, 42), t0 + 0.35, 0.18, 0.16 - 0.08 * i)
    # Labelled reveal ticks.
    for i, t0 in enumerate((4.7, 5.3, 5.9, 6.5, 7.1, 8.1)):
        add_pan(left, right, click(520 + 25 * (i % 3), 0.07, 75), t0, 0.12, 0.2 * np.sin(i * 1.6))
    hum = np.sin(2 * np.pi * 110 * t) * 0.06 + np.sin(2 * np.pi * 165 * t + 0.4) * 0.035
    hum *= np.clip(t / 1.2, 0, 1)
    left += hum
    right += hum * 0.95
    return fade(left), fade(right)


def fan() -> tuple[np.ndarray, np.ndarray]:
    dur = 14.0
    n = int(dur * SR)
    t = np.arange(n) / SR
    env = smooth_env(t, 0.5, 0.8, dur)
    left, right = fan_tone(n, 138.0, 0.42)
    left *= env
    right *= env
    # Strong air suction into the intake, sweeping wider as camera turns.
    suction = noise(n, 48, 8) * 0.42 * env * (0.55 + 0.45 * np.clip(t / 8.0, 0, 1))
    left += suction * 0.9
    right += suction
    add_pan(left, right, whoosh(2.4, 50, 8, 1.0), 3.6, 0.24, -0.1)
    add_pan(left, right, whoosh(2.0, 60, 10, 0.8), 9.8, 0.20, 0.12)
    return fade(left), fade(right)


def bypass() -> tuple[np.ndarray, np.ndarray]:
    dur = 12.0
    n = int(dur * SR)
    t = np.arange(n) / SR
    env = smooth_env(t, 0.4, 0.7, dur)
    left, right = jet_roar(n, 0.30, 0.3)
    left *= env
    right *= env
    # Wide low bypass wash + tighter core hiss.
    wide = noise(n, 80, 14) * 0.28 * env * (0.8 + 0.2 * np.sin(2 * np.pi * 0.3 * t))
    tight = noise(n, 28, 5) * 0.18 * env
    left += wide + tight * 0.9
    right += wide * 0.94 + tight
    add_pan(left, right, whoosh(1.6, 70, 12, 0.9), 0.25, 0.22, -0.25)
    add_pan(left, right, click(330, 0.1, 55), 0.3, 0.14, 0.1)
    return fade(left), fade(right)


def compressor() -> tuple[np.ndarray, np.ndarray]:
    dur = 14.0
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.clip(t / dur, 0, 1)
    # Pressure rises: tone pitch climbs while broadband hiss tightens.
    f = 105 + 95 * x ** 1.2
    phase = 2 * np.pi * np.cumsum(f) / SR
    env = smooth_env(t, 0.4, 0.7, dur)
    tone = (np.sin(phase) * 0.20 + np.sin(2 * phase + 0.4) * 0.08 + np.sin(3 * phase) * 0.035) * env
    hiss = noise(n, 30, 5) * (0.12 + 0.24 * x ** 1.3) * env
    left = tone + hiss * 0.95
    right = tone * 0.94 + hiss
    # Blade-pass ticks every ~0.9 s.
    for k in range(14):
        t0 = 0.5 + k * 0.9
        if t0 < dur - 0.4:
            add_pan(left, right, click(480 + 12 * k, 0.05, 95), t0, 0.08 + 0.004 * k, 0.16 * (-1) ** k)
    add_pan(left, right, whoosh(2.2, 55, 9, 0.5), 1.0, 0.18, 0.0)
    return fade(left), fade(right)


def combustor() -> tuple[np.ndarray, np.ndarray]:
    dur = 14.0
    n = int(dur * SR)
    t = np.arange(n) / SR
    env = smooth_env(t, 0.9, 0.9, dur)
    # Steady continuous flame roar; no explosions or pulses.
    left, right = jet_roar(n, 0.46, 0.8)
    flick = 0.9 + 0.06 * np.sin(2 * np.pi * 3.1 * t) + 0.04 * np.sin(2 * np.pi * 5.3 * t + 1.1)
    crackle = noise(n, 50, 6) * 0.16 * (0.55 + 0.45 * (0.5 + 0.5 * np.sin(2 * np.pi * 1.7 * t)))
    left = (left + crackle) * env * flick
    right = (right + crackle * 0.94) * env * flick
    # Fuel hiss entering the chamber.
    fuel = noise(n, 18, 3) * 0.10 * env
    left += fuel
    right += fuel * 0.9
    add_pan(left, right, whoosh(1.4, 65, 10, 1.0), 0.1, 0.20, -0.15)
    return fade(left), fade(right)


def turbine() -> tuple[np.ndarray, np.ndarray]:
    dur = 14.0
    n = int(dur * SR)
    t = np.arange(n) / SR
    env = smooth_env(t, 0.5, 0.8, dur)
    left, right = jet_roar(n, 0.36, 0.6)
    left *= env
    right *= env
    # High turbine whine and shaft whirl.
    f1 = 260 + 30 * np.sin(2 * np.pi * 0.18 * t)
    p1 = 2 * np.pi * np.cumsum(f1) / SR
    whine = (np.sin(p1) * 0.12 + np.sin(1.5 * p1 + 0.3) * 0.07 + np.sin(2.5 * p1) * 0.04) * env
    left += whine
    right += whine * 0.92
    shaft = np.sin(2 * np.pi * 74 * t) * 0.10 * env * (0.6 + 0.4 * np.sin(2 * np.pi * 0.5 * t) ** 2)
    left += shaft
    right += shaft * 0.95
    for t0, f in ((0.9, 520), (4.1, 430), (7.0, 360)):
        add_pan(left, right, click(f, 0.12, 40), t0, 0.14, 0.12)
    return fade(left), fade(right)


def exhaust() -> tuple[np.ndarray, np.ndarray]:
    dur = 12.0
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.clip(t / dur, 0, 1)
    env = smooth_env(t, 0.4, 0.8, dur)
    left, right = jet_roar(n, 0.42 * (0.55 + 0.45 * x ** 0.8), 0.9)
    left *= env
    right *= env
    # Accelerating air rush swelling toward the nozzle exit.
    rush = noise(n, 22, 4) * 0.26 * env * (0.35 + 0.65 * x)
    left += rush
    right += rush * 0.9
    add_pan(left, right, whoosh(2.0, 45, 8, 1.0), 0.6, 0.26, 0.2)
    add_pan(left, right, whoosh(2.2, 40, 7, 1.0), 7.0, 0.24, 0.1)
    return fade(left), fade(right)


def full() -> tuple[np.ndarray, np.ndarray]:
    dur = 12.0
    n = int(dur * SR)
    t = np.arange(n) / SR
    env = smooth_env(t, 0.5, 0.8, dur)
    left, right = fan_tone(n, 132.0, 0.24)
    roar_l, roar_r = jet_roar(n, 0.32, 0.7)
    left = (left + roar_l) * env
    right = (right + roar_r) * env
    # Smooth orbital panning of the full engine bed.
    sweep = 0.10 * np.sin(2 * np.pi * 0.12 * t)
    left *= 1.0 + sweep
    right *= 1.0 - sweep
    return fade(left), fade(right)


def reassemble() -> tuple[np.ndarray, np.ndarray]:
    dur = 5.0
    n = int(dur * SR)
    t = np.arange(n) / SR
    left = np.zeros(n)
    right = np.zeros(n)
    # Modules slide back together and lock (0.2-3.3 s).
    for i, t0 in enumerate((0.25, 0.75, 1.25, 1.75, 2.25)):
        add_pan(left, right, whoosh(0.75, 75, 10, 0.4), t0, 0.26, 0.22 - 0.11 * i)
        add_pan(left, right, click(300 + 45 * i, 0.13, 34), t0 + 0.42, 0.20, -0.16 + 0.08 * i)
    # Spool-up and airflow return.
    f = 70 + 90 * np.clip((t - 2.4) / 2.0, 0, 1)
    phase = 2 * np.pi * np.cumsum(f) / SR
    spool = (np.sin(phase) * 0.10 + np.sin(2 * phase + 0.5) * 0.045) * np.clip((t - 2.3) / 0.7, 0, 1)
    air = noise(n, 55, 9) * 0.20 * np.clip((t - 2.3) / 0.8, 0, 1) * np.clip((dur - t) / 0.5, 0, 1)
    left += spool + air
    right += spool * 0.92 + air * 0.96
    return fade(left), fade(right, 0.04, 0.15)


def climb() -> tuple[np.ndarray, np.ndarray]:
    dur = 5.0
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.clip(t / dur, 0, 1)
    env = smooth_env(t, 0.25, 0.35, dur)
    left, right = jet_roar(n, 0.40 * (1.15 - 0.25 * x), 0.9)
    left *= env
    right *= env
    # Rising spool whine resolving into open sky wind.
    f = 120 + 70 * np.clip(t / 2.6, 0, 1)
    phase = 2 * np.pi * np.cumsum(f) / SR
    whine = (np.sin(phase) * 0.12 + np.sin(2 * phase) * 0.05) * env
    wind = noise(n, 90, 16) * 0.22 * np.clip((t - 0.6) / 1.6, 0, 1) * np.clip((dur - t) / 0.5, 0, 1)
    left += whine + wind
    right += whine * 0.92 + wind * 0.96
    tone = (
        np.sin(2 * np.pi * 146 * t) * 0.06
        + np.sin(2 * np.pi * 219 * t + 0.4) * 0.04
        + np.sin(2 * np.pi * 292 * t + 0.8) * 0.025
    ) * np.clip((t - 1.4) / 1.2, 0, 1) * np.clip((dur - t) / 0.5, 0, 1)
    left += tone
    right += tone * 0.94
    return fade(left, 0.04, 0.14), fade(right, 0.04, 0.14)


CUES = [
    ("runway", runway, 8.0, -1.0, "Takeoff roll, rising turbofan spool and push-in whoosh to the fan"),
    ("exploded", exploded, 10.0, -1.5, "Five module separation slides and reveal ticks around the engine hum"),
    ("fan", fan, 14.0, -0.5, "Fan blade whine and strong intake air suction"),
    ("bypass", bypass, 12.0, -1.0, "Wide bypass wash with tighter core hiss at the splitter"),
    ("compressor", compressor, 14.0, -0.5, "Rising compressor whine, tightening hiss and blade-pass ticks"),
    ("combustor", combustor, 14.0, 0.0, "Steady continuous flame roar and fuel hiss (no explosions)"),
    ("turbine", turbine, 14.0, -0.5, "Turbine whine, shaft whirl and warm gas roar"),
    ("exhaust", exhaust, 12.0, 0.0, "Accelerating exhaust rush and jet roar toward the nozzles"),
    ("full", full, 12.0, -0.5, "Synchronized complete-engine bed with slow orbit panning"),
    ("reassemble", reassemble, 5.0, -1.0, "Module slides and lock clicks followed by spool-up and airflow return"),
    ("climb", climb, 5.0, -0.5, "Takeoff spool and roar opening into sky wind"),
]


def write_wav(path: Path, left: np.ndarray, right: np.ndarray) -> None:
    stereo = np.stack([left, right], axis=-1)
    peak = np.max(np.abs(stereo))
    if peak > 0.95:
        stereo = stereo * (0.95 / peak)
    pcm = np.clip(stereo * 32767.0, -32767, 32767).astype("<i2")
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def main() -> None:
    t0 = time.perf_counter()
    cue_meta = []
    start = 0.0
    for cue_id, fn, dur, gain, note in CUES:
        left, right = fn()
        assert abs(len(left) / SR - dur) < 0.01, f"{cue_id} length mismatch: {len(left) / SR} vs {dur}"
        path = OUT / f"{cue_id}.wav"
        write_wav(path, left, right)
        cue_meta.append({
            "cue_id": cue_id,
            "kind": "sfx",
            "path": f"{cue_id}.wav",
            "start_seconds": start,
            "duration_seconds": dur,
            "gain_db": gain,
            "loop": False,
            "note": note,
        })
        start += dur
    assert abs(start - 120.0) < 1e-6, f"total duration {start}"
    plan = {
        "schema_version": "1.0",
        "timeline": {"duration_seconds": 120.0, "fps": 30.0, "frame_count": 3600},
        "cues": cue_meta,
        "allowed_silence_windows": [],
        "voice_overlap_policy": {"mode": "allow", "max_overlap_seconds": 0, "allowed_pairs": []},
        "scene_voice_overlap_policies": {},
    }
    (OUT / "audio_plan.json").write_text(json.dumps(plan, indent=2) + "\n", encoding="utf-8")
    info = {
        "schema_version": "1.0",
        "production_id": "how_jet_engines_work",
        "generator": "generate_audio.py",
        "seed": 20261231,
        "sample_rate": SR,
        "channels": 2,
        "cue_count": len(CUES),
        "total_duration_seconds": start,
        "elapsed_seconds": round(time.perf_counter() - t0, 3),
        "numpy_version": np.__version__,
        "synthesis": "procedural NumPy synthesis; original content; no narration, music or sampled audio",
    }
    (OUT / "generation-info.json").write_text(json.dumps(info, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"written": len(CUES), "duration_seconds": start, "elapsed_seconds": info["elapsed_seconds"]}))


if __name__ == "__main__":
    main()
