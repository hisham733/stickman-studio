"""Original 15-second SFX set for how_gears_work.

Synthesizes five stereo 48 kHz PCM16 stems with NumPy only: blue-gear spin,
orange-gear slide and mesh, three-turn ratio run, coaxial drum lift, and the
three-quarter mechanism overview. No narration or music. Each stem is
referenced by audio_plan.json and mixed/normalized by Stage 5.
"""

from __future__ import annotations

import json
import time
import wave
from pathlib import Path

import numpy as np

SR = 48000
OUT = Path(__file__).resolve().parent
RNG = np.random.default_rng(20261229)


def env_ad(n: int, attack: float, decay: float) -> np.ndarray:
    t = np.arange(n, dtype=np.float64) / SR
    return np.clip(t / max(attack, 1e-6), 0.0, 1.0) * np.exp(-t / max(decay, 1e-6))


def band_noise(n: int, low: int, high: int) -> np.ndarray:
    x = RNG.standard_normal(n)
    if high > 1:
        x = x - np.convolve(x, np.ones(high) / high, mode="same")
    if low > 1:
        x = np.convolve(x, np.ones(low) / low, mode="same")
    x = x / (np.max(np.abs(x)) + 1e-12)
    return x


def pan_mono(x: np.ndarray, pan: float) -> tuple[np.ndarray, np.ndarray]:
    ang = (pan + 1.0) * 0.25 * np.pi
    return x * np.cos(ang), x * np.sin(ang)


def add_pan(
    left: np.ndarray, right: np.ndarray, sig: np.ndarray, t0: float, gain: float, pan: float
) -> None:
    start = max(0, int(round(t0 * SR)))
    if start >= len(left):
        return
    end = min(len(left), start + len(sig))
    l, r = pan_mono(sig[: end - start], pan)
    left[start:end] += gain * l
    right[start:end] += gain * r


def edge_fade(x: np.ndarray, fade_in: float = 0.025, fade_out: float = 0.045) -> np.ndarray:
    n = len(x)
    ni = min(n, int(fade_in * SR))
    no = min(n, int(fade_out * SR))
    if ni > 0:
        x[:ni] *= np.linspace(0.0, 1.0, ni) ** 0.8
    if no > 0:
        x[-no:] *= np.linspace(1.0, 0.0, no) ** 1.2
    return x


def tooth_ticks(n: int, rate: float, amp: float, pan_span: float, jitter: float = 0.0) -> tuple[np.ndarray, np.ndarray]:
    """Short metallic tooth-mesh ticks at a fixed tooth-passing rate."""
    left = np.zeros(n)
    right = np.zeros(n)
    period = 1.0 / rate
    count = int(np.floor((n / SR - 0.02) / period))
    tick_rng = np.random.default_rng(20261230)
    for i in range(count):
        t0 = i * period + (tick_rng.uniform(-jitter, jitter) if jitter else 0.0)
        if t0 < 0.01:
            continue
        dur = 0.038
        tn = int(dur * SR)
        tt = np.arange(tn) / SR
        f = 780.0 + 90.0 * ((i % 3) - 1)
        tick = (
            np.sin(2 * np.pi * f * tt) * np.exp(-tt * 120.0)
            + 0.35 * np.sin(2 * np.pi * f * 2.07 * tt) * np.exp(-tt * 170.0)
        ) * env_ad(tn, 0.0012, 0.018)
        pan = pan_span * np.sin(2 * np.pi * i / max(1, count) * 2.0)
        add_pan(left, right, tick, t0, amp * (0.78 + 0.22 * (0.5 + 0.5 * np.sin(i * 1.7))), pan)
    return left, right


def gear_bed(n: int, tooth_rate: float, low_hz: float, warm_hz: float, level: float) -> tuple[np.ndarray, np.ndarray]:
    t = np.arange(n, dtype=np.float64) / SR
    ripple = 0.55 + 0.45 * (0.5 + 0.5 * np.sin(2 * np.pi * tooth_rate * t - 0.6)) ** 1.4
    low = np.sin(2 * np.pi * low_hz * t) * 0.28 + np.sin(2 * np.pi * (low_hz * 2.01) * t + 0.4) * 0.12
    warm = np.sin(2 * np.pi * warm_hz * t + 1.4 * np.sin(2 * np.pi * 0.35 * t)) * 0.20
    mesh = band_noise(n, 70, 12) * 0.34 + band_noise(n, 14, 5) * 0.10
    body = (low + warm + mesh * ripple) * level
    ang_span = 0.55
    left = body * np.cos((0.0 + 1.0) * 0.25 * np.pi) * 0.85
    right = body * np.sin((0.0 + 1.0) * 0.25 * np.pi) * 0.85
    # Small stereo movement keeps the bed alive without panning hard.
    left += body * 0.12 * np.sin(2 * np.pi * 0.19 * t)
    right -= body * 0.12 * np.sin(2 * np.pi * 0.19 * t)
    return left * ang_span * 1.6, right * ang_span * 1.6


def spin_whirr() -> tuple[np.ndarray, np.ndarray]:
    """0.00-3.00 s: blue 12T driver spinning at 0.5 rev/s; tooth rate 6 Hz."""
    dur = 3.0
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    left, right = gear_bed(n, 6.0, 96.0, 48.0, 0.34)
    # Gentle presence swell as the close view settles, then hands off cleanly.
    swell = 0.72 + 0.28 * np.clip(t / 1.2, 0, 1)
    left *= swell
    right *= swell
    tick_l, tick_r = tooth_ticks(n, 6.0, 0.14, 0.18)
    left += tick_l
    right += tick_r
    # Soft marker ping when the white marker crosses the top at ~0.3 s and ~2.3 s.
    for t0 in (0.30, 2.30):
        pn = int(0.18 * SR)
        pt = np.arange(pn) / SR
        ping = np.sin(2 * np.pi * 660.0 * pt) * np.exp(-pt * 24.0) * env_ad(pn, 0.004, 0.08)
        add_pan(left, right, ping, t0, 0.10, 0.05)
    return edge_fade(left), edge_fade(right)


def mesh_engage() -> tuple[np.ndarray, np.ndarray]:
    """0.00-3.00 s local (global 3-6 s): orange slides in 0-1.13 s, seats, meshes."""
    dur = 3.0
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    left = np.zeros(n)
    right = np.zeros(n)
    # Slide-in 0.00-1.13 s: low mechanical trolley sweep from right to centre.
    slide_n = int(1.14 * SR)
    st = np.arange(slide_n) / SR
    slide_env = np.clip(st / 0.08, 0, 1) * np.clip((1.13 - st) / 0.15, 0, 1) ** 0.8
    sweep = band_noise(slide_n, 90, 16) * 0.38 + np.sin(2 * np.pi * (58 + 18 * st / 1.13) * st) * 0.26
    slide = sweep * slide_env
    pan = 0.65 - 0.65 * np.clip(st / 1.13, 0, 1)
    ang = (pan + 1.0) * 0.25 * np.pi
    left[:slide_n] += slide * np.cos(ang) * 0.55
    right[:slide_n] += slide * np.sin(ang) * 0.55
    # Seat clunk when the orange gear reaches mesh at 1.133 s (global 4.133 s).
    cn = int(0.22 * SR)
    ct = np.arange(cn) / SR
    clunk = (
        np.sin(2 * np.pi * (74 - 20 * ct / 0.22) * ct) * np.exp(-ct * 28.0)
        + 0.45 * np.sin(2 * np.pi * 230.0 * ct) * np.exp(-ct * 55.0)
        + 0.28 * np.diff(RNG.standard_normal(cn), prepend=0) * np.exp(-ct * 95.0)
    ) * env_ad(cn, 0.0015, 0.08)
    add_pan(left, right, clunk, 1.133, 0.44, 0.02)
    # Meshed pair from 1.13 s: 6 Hz tooth rate; slightly lower body for the 36T gear.
    mesh_start = int(1.13 * SR)
    mn = n - mesh_start
    ml, mr = gear_bed(mn, 6.0, 72.0, 36.0, 0.34)
    ml *= 0.86
    mr *= 0.86
    left[mesh_start:] += ml
    right[mesh_start:] += mr
    tl, tr = tooth_ticks(mn, 6.0, 0.15, 0.20)
    left[mesh_start:] += tl
    right[mesh_start:] += tr
    # Tiny ring from the orange rim as mesh establishes.
    rn = int(0.42 * SR)
    rt = np.arange(rn) / SR
    ring = (
        np.sin(2 * np.pi * 392.0 * rt) * np.exp(-rt * 11.0)
        + 0.4 * np.sin(2 * np.pi * 588.0 * rt) * np.exp(-rt * 15.0)
    ) * env_ad(rn, 0.004, 0.16)
    add_pan(left, right, ring, 1.16, 0.090, 0.22)
    return edge_fade(left), edge_fade(right)


def ratio_run() -> tuple[np.ndarray, np.ndarray]:
    """0.00-4.00 s local (global 6-10 s): +1080 deg driver, -360 deg driven; 9 Hz mesh."""
    dur = 4.0
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    left, right = gear_bed(n, 9.0, 104.0, 52.0, 0.36)
    left *= 0.92
    right *= 0.92
    # 9 tooth ticks per second; 12 ticks = one driver turn, 36 ticks = one driven turn.
    tl, tr = tooth_ticks(n, 9.0, 0.17, 0.22, jitter=0.004)
    left += tl
    right += tr
    # Accent each complete driver turn (12 ticks, every 1.3333 s).
    for k in range(3):
        t0 = (k + 1) * 12.0 / 9.0 - 1.0 / 9.0
        if t0 > dur - 0.08:
            t0 = dur - 0.08
        an = int(0.18 * SR)
        at = np.arange(an) / SR
        accent = (
            np.sin(2 * np.pi * (190 + 20 * k) * at) * np.exp(-at * 30.0)
            + 0.35 * np.sin(2 * np.pi * 380.0 * at) * np.exp(-at * 46.0)
        ) * env_ad(an, 0.002, 0.075)
        add_pan(left, right, accent, t0, 0.22, -0.08 + 0.07 * k)
    # Soft confirmation tone once the 36th tick completes the single driven turn.
    pn = int(0.32 * SR)
    pt = np.arange(pn) / SR
    confirm = (
        np.sin(2 * np.pi * 523.25 * pt) * np.exp(-pt * 15.0)
        + 0.25 * np.sin(2 * np.pi * 784.0 * pt) * np.exp(-pt * 20.0)
    ) * env_ad(pn, 0.004, 0.14)
    add_pan(left, right, confirm, 3.90, 0.14, 0.0)
    return edge_fade(left), edge_fade(right)


def lift_wind() -> tuple[np.ndarray, np.ndarray]:
    """0.00-3.00 s local (global 10-13 s): coaxial drum winds rope and LOAD rises."""
    dur = 3.0
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    left, right = gear_bed(n, 6.0, 88.0, 44.0, 0.30)
    left *= 0.95
    right *= 0.95
    tl, tr = tooth_ticks(n, 6.0, 0.13, 0.16)
    left += tl
    right += tr
    # Cable tension hum rises gently with the load.
    tension = np.sin(2 * np.pi * (66 + 9 * np.clip(t / dur, 0, 1)) * t) * 0.16
    tension += band_noise(n, 150, 14) * 0.20 * (0.65 + 0.35 * t / dur)
    # Rope winding: soft periodic creaks, slightly panned left toward the drum.
    creak_count = 8
    for i in range(creak_count):
        t0 = 0.16 + i * 0.35
        cn = int(0.24 * SR)
        ct = np.arange(cn) / SR
        creak = (
            np.sin(2 * np.pi * (148 + i * 2.5) * ct + 1.8 * np.sin(2 * np.pi * 7.0 * ct)) * 0.7
            + band_noise(cn, 120, 12) * 0.35
        ) * env_ad(cn, 0.006, 0.11)
        add_pan(left, right, creak, t0, 0.11, -0.22 + 0.04 * i)
    left += tension * 0.36
    right += tension * 0.36
    # Small ascending airy lift tone for the rising LOAD.
    lift_env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.3
    lift_hum = np.sin(2 * np.pi * (110 + 22 * t / dur) * t) * 0.10
    add_pan(left, right, lift_hum * lift_env, 0.04, 0.42, 0.12)
    return edge_fade(left), edge_fade(right)


def overview_run() -> tuple[np.ndarray, np.ndarray]:
    """0.00-2.00 s local (global 13-15 s): complete mechanism turning steadily."""
    dur = 2.0
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    left, right = gear_bed(n, 6.0, 96.0, 48.0, 0.36)
    # Full stereo bed: add the orange 36T warmth mostly to the right side.
    warm = np.sin(2 * np.pi * 48.0 * t + 0.6) * 0.15 * (0.8 + 0.2 * np.sin(2 * np.pi * 6.0 * t))
    left += warm * 0.60
    right += warm * 0.95
    tl, tr = tooth_ticks(n, 6.0, 0.16, 0.26)
    left += tl
    right += tr
    # Soft final settle accent, leaving the weight rising on screen.
    an = int(0.28 * SR)
    at = np.arange(an) / SR
    settle = (
        np.sin(2 * np.pi * 196.0 * at) * np.exp(-at * 18.0)
        + 0.4 * np.sin(2 * np.pi * 294.0 * at) * np.exp(-at * 24.0)
    ) * env_ad(an, 0.006, 0.11)
    add_pan(left, right, settle, 1.55, 0.15, 0.0)
    return edge_fade(left, 0.025, 0.09), edge_fade(right, 0.025, 0.09)


def write_wav(path: Path, left: np.ndarray, right: np.ndarray) -> dict[str, float | int | str]:
    peak = float(max(np.max(np.abs(left)), np.max(np.abs(right)), 1e-12))
    target_peak = 0.38
    scale = target_peak / peak if peak > target_peak else 1.0
    left = left * scale
    right = right * scale
    stereo = np.stack([left, right], axis=1)
    pcm = np.clip(np.round(stereo * 32767.0), -32768, 32767).astype("<i2")
    with wave.open(str(path), "wb") as wav:
        wav.setnchannels(2)
        wav.setsampwidth(2)
        wav.setframerate(SR)
        wav.writeframes(pcm.tobytes())
    rms = float(np.sqrt(np.mean(stereo**2)))
    return {
        "file": path.name,
        "duration_seconds": round(len(left) / SR, 6),
        "peak_dbfs": round(float(20 * np.log10(np.max(np.abs(stereo)) + 1e-12)), 2),
        "rms_dbfs": round(float(20 * np.log10(rms + 1e-12)), 2),
        "scale": round(scale, 4),
    }


def main() -> None:
    started = time.perf_counter()
    stems = {}
    for name, fn in (
        ("spin_whirr", spin_whirr),
        ("mesh_engage", mesh_engage),
        ("ratio_run", ratio_run),
        ("lift_wind", lift_wind),
        ("overview_run", overview_run),
    ):
        left, right = fn()
        stems[name] = write_wav(OUT / f"{name}.wav", left, right)
    info = {
        "sample_rate": SR,
        "channels": 2,
        "sample_format": "pcm_s16le",
        "generator": "audio_sources/generate_audio.py",
        "deterministic_seed": 20261229,
        "stems": stems,
        "generation_seconds": round(time.perf_counter() - started, 4),
    }
    (OUT / "generation-info.json").write_text(json.dumps(info, indent=2) + "\n")
    print(json.dumps(info, indent=2))


if __name__ == "__main__":
    main()
