"""Original six-second SFX set for window_gauge_svg.

Synthesizes four stereo 48 kHz PCM16 stems with NumPy only: cardboard cutting,
plug release, card insertion and water filling. No narration or music.
Each stem is referenced by audio_plan.json and mixed/normalized by Stage 5.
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
    """Cheap band-limited noise using two moving-average filters."""
    x = RNG.standard_normal(n)
    if high > 1:
        x = x - np.convolve(x, np.ones(high) / high, mode="same")
    if low > 1:
        x = np.convolve(x, np.ones(low) / low, mode="same")
    return x


def pan_mono(x: np.ndarray, pan: float) -> tuple[np.ndarray, np.ndarray]:
    # Constant-power pan, pan in [-1, 1], 0 is centre.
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


def write_wav(path: Path, left: np.ndarray, right: np.ndarray) -> dict[str, float | int | str]:
    peak = float(max(np.max(np.abs(left)), np.max(np.abs(right)), 1e-12))
    # Keep each stem at a useful level and preserve clear headroom for the mix.
    target_peak = 0.42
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


def cutting() -> tuple[np.ndarray, np.ndarray]:
    """0.00–1.50 s: blade slices the rounded slot; final closure snip at ~1.45 s."""
    dur = 1.50
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    left = np.zeros(n)
    right = np.zeros(n)
    # Cardboard fibre tear, with gentle uneven hand pressure.
    tear = band_noise(n, 58, 7)
    tear /= np.max(np.abs(tear)) + 1e-12
    flutter = 0.68 + 0.32 * np.sin(2 * np.pi * 17.5 * t + 0.4) ** 2
    pressure = 0.75 + 0.25 * np.sin(np.pi * t / dur) ** 0.7
    body = np.sin(2 * np.pi * (165 * t + 23 * np.sin(2 * np.pi * 2.2 * t))) * 0.22
    blade = np.sin(2 * np.pi * 2300 * t) * 0.08 + np.sin(2 * np.pi * 3400 * t) * 0.04
    env = np.clip(t / 0.035, 0, 1) * np.clip((1.455 - t) / 0.07, 0, 1)
    cutting = (tear * flutter * pressure + body * 0.65 + blade) * env
    # Slight pan sweep as the blade traces the card.
    pan = -0.22 + 0.44 * np.clip(t / 1.45, 0, 1)
    ang = (pan + 1.0) * 0.25 * np.pi
    left += cutting * np.cos(ang) * 0.80
    right += cutting * np.sin(ang) * 0.80
    # Final closure snip / tiny card click at 1.45 s.
    click_n = int(0.05 * SR)
    ct = np.arange(click_n) / SR
    snip = (
        np.sin(2 * np.pi * 2750 * ct) * np.exp(-ct * 95)
        + 0.45 * np.sin(2 * np.pi * 4100 * ct) * np.exp(-ct * 130)
        + 0.4 * np.diff(RNG.standard_normal(click_n), prepend=0) * np.exp(-ct * 160)
    )
    e2 = env_ad(click_n, 0.002, 0.05)
    add_pan(left, right, snip * e2, 1.435, 0.45, 0.12)
    return left, right


def plug_release() -> tuple[np.ndarray, np.ndarray]:
    """0.00–0.55 s: card plug pops free, falls 0.07–0.40 s, lands at 0.40 s."""
    dur = 0.55
    n = int(round(dur * SR))
    left = np.zeros(n)
    right = np.zeros(n)
    # Papery pop as the plug clears the thickness.
    pn = int(0.12 * SR)
    pt = np.arange(pn) / SR
    pop = (
        np.sin(2 * np.pi * (430 - 170 * pt / 0.12) * pt) * np.exp(-pt * 44)
        + 0.35 * band_noise(pn, 10, 4) / 0.2 * np.exp(-pt * 65)
    ) * env_ad(pn, 0.002, 0.06)
    add_pan(left, right, pop, 0.005, 0.40, -0.10)
    # Brief fall through the air.
    fn = int(0.34 * SR)
    ft = np.arange(fn) / SR
    fall = band_noise(fn, 110, 12)
    fall /= np.max(np.abs(fall)) + 1e-12
    fall_env = np.sin(np.pi * np.clip(ft / 0.34, 0, 1)) ** 1.5
    add_pan(left, right, fall * fall_env, 0.06, 0.20, 0.18)
    # Soft cardboard landing thud at 0.40 s.
    tn = int(0.15 * SR)
    tt = np.arange(tn) / SR
    thud = (
        np.sin(2 * np.pi * (118 - 38 * tt / 0.15) * tt) * np.exp(-tt * 36)
        + 0.32 * band_noise(tn, 22, 5) * 0.1 * np.exp(-tt * 55)
    ) * env_ad(tn, 0.0015, 0.09)
    add_pan(left, right, thud, 0.395, 0.55, -0.18)
    return left, right


def insertion() -> tuple[np.ndarray, np.ndarray]:
    """0.00–0.72 s: card slides into guides from 0.00 to 0.65 s; seats at 0.65 s."""
    dur = 0.72
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    left = np.zeros(n)
    right = np.zeros(n)
    # Fine card-on-card friction, slowing as the card approaches its stop.
    slide = band_noise(n, 96, 14)
    slide /= np.max(np.abs(slide)) + 1e-12
    friction_mod = 0.72 + 0.28 * np.sin(2 * np.pi * 12.0 * t + 0.8) ** 2
    guide_tone = np.sin(2 * np.pi * (145 + 28 * np.sin(2 * np.pi * 1.6 * t)) * t) * 0.16
    slide_env = np.clip(t / 0.06, 0, 1) * np.clip((0.665 - t) / 0.12, 0, 1) ** 0.65
    # Motion decelerates into the stop.
    slide_sig = (slide * friction_mod + guide_tone) * slide_env
    pan = -0.16 + 0.12 * np.clip(t / 0.65, 0, 1)
    ang = (pan + 1.0) * 0.25 * np.pi
    left += slide_sig * np.cos(ang) * 0.65
    right += slide_sig * np.sin(ang) * 0.65
    # Positive seat click against the guide stop at 0.65 s.
    sn = int(0.06 * SR)
    st = np.arange(sn) / SR
    seat = (
        np.sin(2 * np.pi * 185 * st) * np.exp(-st * 75)
        + 0.50 * np.sin(2 * np.pi * 520 * st) * np.exp(-st * 110)
        + 0.30 * np.diff(RNG.standard_normal(sn), prepend=0) * np.exp(-st * 140)
    ) * env_ad(sn, 0.0015, 0.035)
    add_pan(left, right, seat, 0.648, 0.58, 0.02)
    return left, right


def water_fill() -> tuple[np.ndarray, np.ndarray]:
    """0.00–2.80 s: spout enters 0.00–0.27, pour 0.30–2.40, target ping at 2.40."""
    dur = 2.80
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    left = np.zeros(n)
    right = np.zeros(n)
    # Soft spout slide-in and stop at the end of the camera turn.
    whoosh_n = int(0.28 * SR)
    wt = np.arange(whoosh_n) / SR
    whoosh = band_noise(whoosh_n, 120, 10) / 0.22
    whoosh *= np.sin(np.pi * np.clip(wt / 0.27, 0, 1)) ** 1.8
    add_pan(left, right, whoosh, 0.0, 0.16, -0.34)
    tap = np.sin(2 * np.pi * 310 * wt) * np.exp(-wt * 85) * env_ad(whoosh_n, 0.001, 0.02)
    add_pan(left, right, tap, 0.25, 0.16, -0.28)
    # Pouring stream starts at 0.30 s (frame 105) and stops at 2.40 s (frame 168).
    stream_mask = np.clip((t - 0.30) / 0.07, 0, 1) * np.clip((2.40 - t) / 0.10, 0, 1)
    stream_mask = np.maximum(stream_mask, 0.0)
    water = band_noise(n, 54, 4)
    water /= np.max(np.abs(water)) + 1e-12
    shimmer = 0.70 + 0.30 * np.sin(2 * np.pi * 7.5 * t + 0.5) ** 2
    stream_low = np.sin(2 * np.pi * 225 * t + 2.5 * np.sin(2 * np.pi * 1.3 * t)) * 0.18
    stream = (water * 0.78 + stream_low) * shimmer * stream_mask * 0.42
    # Water fills from 3.5–5.6 s, subtly opening and brightening.
    openness = 0.55 + 0.45 * np.clip((t - 0.30) / 2.1, 0, 1)
    pan = -0.30 + 0.58 * np.clip((t - 0.30) / 2.1, 0, 1)
    ang = (pan + 1.0) * 0.25 * np.pi
    left += stream * openness * np.cos(ang)
    right += stream * openness * np.sin(ang)
    # Deterministic bubbles, scattered in time; denser during the rising fill.
    bubble_rng = np.random.default_rng(20261230)
    for i in range(46):
        frac = i / 45
        t0 = 0.30 + 2.08 * frac + bubble_rng.uniform(-0.025, 0.025)
        if not (0.34 < t0 < 2.33):
            continue
        bdur = bubble_rng.uniform(0.035, 0.075)
        bn = int(bdur * SR)
        bt = np.arange(bn) / SR
        f0 = bubble_rng.uniform(520, 1150) * (1 + 0.35 * frac)
        chirp = f0 * (1 + 0.45 * bt / bdur)
        phase = 2 * np.pi * np.cumsum(chirp) / SR
        bubble = np.sin(phase) * np.exp(-bt * bubble_rng.uniform(55, 85)) * env_ad(bn, 0.002, 0.03)
        add_pan(
            left,
            right,
            bubble,
            t0,
            bubble_rng.uniform(0.09, 0.20) * (0.65 + 0.35 * frac),
            bubble_rng.uniform(-0.45, 0.45),
        )
    # Gentle settling water tail and a small target-level ping at 2.40 s.
    settle_mask = np.clip((t - 2.36) / 0.12, 0, 1) * np.clip((2.79 - t) / 0.16, 0, 1)
    settle = band_noise(n, 48, 5) / 0.22 * settle_mask * 0.16
    left += settle * 0.70
    right += settle * 0.70
    pn = int(0.38 * SR)
    pt = np.arange(pn) / SR
    ping = (
        np.sin(2 * np.pi * 880 * pt) * np.exp(-pt * 9.0)
        + 0.30 * np.sin(2 * np.pi * 1320 * pt) * np.exp(-pt * 13.0)
    ) * env_ad(pn, 0.004, 0.20)
    add_pan(left, right, ping, 2.40, 0.20, 0.0)
    return left, right


def main() -> None:
    started = time.perf_counter()
    stems = {}
    for name, fn in (
        ("cut", cutting),
        ("plug_release", plug_release),
        ("insertion", insertion),
        ("water_fill", water_fill),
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
