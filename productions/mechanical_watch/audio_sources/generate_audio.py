"""Original 30-second SFX stems for mechanical_watch.

Seven stereo 48 kHz PCM16 cues, one per shot, synthesized with NumPy only.
No narration or music. Stage 5 validation/mastering mixes and normalizes them.
"""

from __future__ import annotations

import json
import time
import wave
from pathlib import Path

import numpy as np

SR = 48000
OUT = Path(__file__).resolve().parent
RNG = np.random.default_rng(20261230)


def env_ad(n: int, attack: float, decay: float) -> np.ndarray:
    t = np.arange(n, dtype=np.float64) / SR
    return np.clip(t / max(attack, 1e-6), 0.0, 1.0) * np.exp(-t / max(decay, 1e-6))


def band_noise(n: int, low: int, high: int) -> np.ndarray:
    x = RNG.standard_normal(n)
    if high > 1:
        x = x - np.convolve(x, np.ones(high) / high, mode="same")
    if low > 1:
        x = np.convolve(x, np.ones(low) / low, mode="same")
    return x / (np.max(np.abs(x)) + 1e-12)


def add_pan(left: np.ndarray, right: np.ndarray, sig: np.ndarray, t0: float, gain: float, pan: float) -> None:
    start = max(0, int(round(t0 * SR)))
    if start >= len(left):
        return
    end = min(len(left), start + len(sig))
    ang = (pan + 1.0) * 0.25 * np.pi
    l, r = sig[: end - start] * np.cos(ang), sig[: end - start] * np.sin(ang)
    left[start:end] += gain * l
    right[start:end] += gain * r


def edge_fade(x: np.ndarray, fade_in: float = 0.025, fade_out: float = 0.05) -> np.ndarray:
    n = len(x)
    ni = min(n, int(fade_in * SR))
    no = min(n, int(fade_out * SR))
    if ni > 0:
        x[:ni] *= np.linspace(0.0, 1.0, ni) ** 0.8
    if no > 0:
        x[-no:] *= np.linspace(1.0, 0.0, no) ** 1.2
    return x


def tick(freq: float, dur: float = 0.05, decay: float = 80.0) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR
    sig = (
        np.sin(2 * np.pi * freq * t) * np.exp(-t * decay)
        + 0.35 * np.sin(2 * np.pi * freq * 2.08 * t) * np.exp(-t * decay * 1.45)
        + 0.25 * np.diff(RNG.standard_normal(n), prepend=0.0) * np.exp(-t * 150.0)
    ) * env_ad(n, 0.0009, 0.016)
    return sig


def chime(freq: float, dur: float = 0.55, decay: float = 8.0) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR
    sig = (
        np.sin(2 * np.pi * freq * t) * np.exp(-t * decay)
        + 0.38 * np.sin(2 * np.pi * freq * 1.5 * t) * np.exp(-t * decay * 1.3)
        + 0.18 * np.sin(2 * np.pi * freq * 2.01 * t) * np.exp(-t * decay * 1.7)
    ) * env_ad(n, 0.003, 0.16)
    return sig


def gear_bed(n: int, tooth_rate: float, low_hz: float, warm_hz: float, level: float) -> tuple[np.ndarray, np.ndarray]:
    t = np.arange(n, dtype=np.float64) / SR
    ripple = 0.58 + 0.42 * (0.5 + 0.5 * np.sin(2 * np.pi * tooth_rate * t - 0.5)) ** 1.5
    low = np.sin(2 * np.pi * low_hz * t) * 0.27 + np.sin(2 * np.pi * low_hz * 2.01 * t + 0.4) * 0.10
    warm = np.sin(2 * np.pi * warm_hz * t + 1.2 * np.sin(2 * np.pi * 0.3 * t)) * 0.18
    mesh = band_noise(n, 70, 12) * 0.30 * ripple
    body = (low + warm + mesh) * level
    left = body.copy()
    right = body.copy()
    left += body * 0.14 * np.sin(2 * np.pi * 0.21 * t)
    right -= body * 0.14 * np.sin(2 * np.pi * 0.21 * t)
    return left, right


def pulse_ticks(n: int, rate: float, freq: float, amp: float, pan_span: float = 0.15) -> tuple[np.ndarray, np.ndarray]:
    left = np.zeros(n)
    right = np.zeros(n)
    count = int(np.floor((n / SR - 0.04) * rate))
    for i in range(count):
        t0 = i / rate
        sig = tick(freq + 45.0 * ((i % 3) - 1), 0.045, 95.0)
        pan = pan_span * np.sin(2 * np.pi * i / max(1, count) * 1.6)
        add_pan(left, right, sig, t0, amp * (0.78 + 0.22 * (0.5 + 0.5 * np.sin(i * 1.9))), pan)
    return left, right


def open_cover() -> tuple[np.ndarray, np.ndarray]:
    """0-3 s: crystal/dial lifts, glassy reveal, movement wakes."""
    dur = 3.0
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    left = np.zeros(n)
    right = np.zeros(n)
    # Lift whoosh 0.15-1.55 s.
    wn = int(1.4 * SR)
    wt = np.arange(wn) / SR
    whoosh = band_noise(wn, 95, 10) * np.sin(np.pi * wt / 1.4) ** 1.3 * 0.32
    slide = np.sin(2 * np.pi * (150 + 80 * wt / 1.4) * wt) * 0.12 * np.sin(np.pi * wt / 1.4)
    swell = (whoosh + slide) * np.clip(wt / 0.12, 0, 1)
    pan = -0.25 + 0.5 * wt / 1.4
    ang = (pan + 1.0) * 0.25 * np.pi
    left[int(0.12 * SR): int(0.12 * SR) + wn] += swell * np.cos(ang) * 0.9
    right[int(0.12 * SR): int(0.12 * SR) + wn] += swell * np.sin(ang) * 0.9
    # Glass chime as crystal clears the case; warm confirmation as dial lifts away.
    add_pan(left, right, chime(880.0, 0.65, 7.5), 0.28, 0.13, -0.18)
    add_pan(left, right, chime(660.0, 0.75, 6.5), 1.45, 0.11, 0.15)
    # Movement presence from 1.25 s: gentle 6 Hz tooth pre-roll.
    start = int(1.25 * SR)
    m = n - start
    ml, mr = gear_bed(m, 6.0, 68.0, 34.0, 0.22)
    left[start:] += ml * 0.65
    right[start:] += mr * 0.65
    tl, tr = pulse_ticks(m, 6.0, 720.0, 0.07, 0.12)
    left[start:] += tl
    right[start:] += tr
    return edge_fade(left), edge_fade(right)


def wind_crown() -> tuple[np.ndarray, np.ndarray]:
    """3-7 s: crown ratchet winding, increasing spring tension."""
    dur = 4.0
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    left, right = gear_bed(n, 5.0, 64.0, 32.0, 0.24)
    left *= 0.85
    right *= 0.85
    # Ratchet clicks with a slight acceleration as winding settles.
    click_times = np.cumsum([0.12, 0.31, 0.29, 0.28, 0.27, 0.26, 0.25, 0.24, 0.23, 0.23, 0.22, 0.22, 0.21, 0.32])
    for i, t0 in enumerate(click_times):
        if t0 > dur - 0.1:
            break
        add_pan(left, right, tick(1150.0 + 85.0 * (i % 2), 0.055, 110.0), float(t0), 0.21, 0.12 * (1 if i % 2 else -1))
    # Spring tension rises 72 -> 128 Hz with a soft creak texture.
    tension_f = 72.0 + 56.0 * np.clip(t / dur, 0, 1) ** 1.2
    tension = np.sin(2 * np.pi * tension_f * t) * 0.11 + band_noise(n, 150, 12) * 0.10
    tension *= np.clip(t / 0.35, 0, 1) * np.clip((dur - t) / 0.25, 0, 1)
    left += tension * 0.8
    right += tension * 0.8
    # Seat click at full wind.
    add_pan(left, right, tick(520.0, 0.12, 34.0), 3.58, 0.24, 0.0)
    add_pan(left, right, chime(440.0, 0.45, 10.0), 3.62, 0.06, 0.05)
    return edge_fade(left), edge_fade(right)


def release_train() -> tuple[np.ndarray, np.ndarray]:
    """7-12 s: mainspring unwinds through the going train."""
    dur = 5.0
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    left, right = gear_bed(n, 12.0, 86.0, 43.0, 0.34)
    tl, tr = pulse_ticks(n, 12.0, 660.0, 0.13, 0.20)
    left += tl
    right += tr
    # Turbine-like release sweep settles as tension drops.
    sweep_f = 255.0 - 70.0 * np.clip(t / dur, 0, 1)
    sweep = np.sin(2 * np.pi * sweep_f * t) * 0.10 * np.clip(t / 0.25, 0, 1) * np.clip((dur - t) / 0.45, 0, 1)
    left += sweep
    right += sweep * 0.94
    # Release click at start and gentle tooth accent on each barrel turn.
    add_pan(left, right, tick(430.0, 0.10, 50.0), 0.02, 0.20, 0.0)
    for i, t0 in enumerate((1.20, 2.55, 3.90)):
        add_pan(left, right, chime(330.0 + 30.0 * i, 0.35, 12.0), t0, 0.07, -0.1 + 0.1 * i)
    return edge_fade(left), edge_fade(right)


def transfer_pair() -> tuple[np.ndarray, np.ndarray]:
    """12-17 s: first 30T/12T pair, then the next pair after a soft cue."""
    dur = 5.0
    n = int(round(dur * SR))
    left, right = gear_bed(n, 9.0, 82.0, 41.0, 0.28)
    # Pair 1: brighter tooth ticks; pair 2: lower body after 2.4 s.
    cut = int(2.4 * SR)
    l1, r1 = pulse_ticks(cut, 9.0, 690.0, 0.15, 0.16)
    l2, r2 = pulse_ticks(n - cut, 9.0, 560.0, 0.15, 0.16)
    left[:cut] += l1
    right[:cut] += r1
    left[cut:] += l2
    right[cut:] += r2
    # Soft stage-crossing chime marks the switch to the second pair.
    add_pan(left, right, chime(587.33, 0.6, 8.0), 2.25, 0.11, 0.0)
    add_pan(left, right, tick(820.0, 0.07, 65.0), 0.05, 0.14, -0.1)
    add_pan(left, right, tick(820.0, 0.07, 65.0), 2.46, 0.14, 0.1)
    return edge_fade(left), edge_fade(right)


def escapement() -> tuple[np.ndarray, np.ndarray]:
    """17-22 s: slow-motion lock/release, 8 beats of 0.6 s."""
    dur = 5.0
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    left, right = gear_bed(n, 3.0, 58.0, 29.0, 0.15)
    left *= 0.8
    right *= 0.8
    # Each beat releases at +0.1667 s (local frame 5 / 30 fps).
    for b in range(8):
        t0 = b * 0.6 + 0.1667
        if t0 >= dur - 0.05:
            continue
        freq = 1750.0 if b % 2 == 0 else 1280.0
        add_pan(left, right, tick(freq, 0.06, 95.0), t0, 0.25, -0.12 if b % 2 == 0 else 0.12)
        add_pan(left, right, tick(freq * 0.5, 0.08, 55.0), t0 + 0.015, 0.12, 0.04)
    # Balance breathing following the 36-frame oscillation.
    breath = np.sin(2 * np.pi * (1.0 / 1.2) * t) * 0.05 + band_noise(n, 180, 16) * 0.05
    left += breath * 0.65
    right += breath * 0.65
    return edge_fade(left), edge_fade(right)


def hands_sweep() -> tuple[np.ndarray, np.ndarray]:
    """22-26 s: hands sweep at 60:1 and 12:1 with a light passing train."""
    dur = 4.0
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    left, right = gear_bed(n, 10.0, 76.0, 38.0, 0.22)
    tl, tr = pulse_ticks(n, 10.0, 780.0, 0.09, 0.18)
    left += tl * 0.8
    right += tr * 0.8
    # Delicate hand-sweep ticks, soft and quick.
    for i in range(8):
        add_pan(left, right, tick(1350.0 if i % 2 == 0 else 1500.0, 0.035, 140.0), 0.12 + i * 0.47, 0.065, 0.15 if i % 2 else -0.15)
    # Small final confirmation when the hour span completes.
    add_pan(left, right, chime(523.25, 0.55, 9.0), 3.35, 0.10, 0.0)
    return edge_fade(left), edge_fade(right)


def close_precision() -> tuple[np.ndarray, np.ndarray]:
    """26-30 s: layers reassemble, crystal seats, closed watch holds."""
    dur = 4.0
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float64) / SR
    left = np.zeros(n)
    right = np.zeros(n)
    # Collapse air + soft clunks of seating layers.
    air = band_noise(n, 120, 14) * 0.12 * np.sin(np.pi * np.clip(t / 2.2, 0, 1)) ** 1.2
    left += air * 0.75
    right += air * 0.75
    for i, (t0, freq) in enumerate(((0.18, 360.0), (0.52, 330.0), (0.86, 300.0), (1.20, 270.0), (1.52, 240.0))):
        add_pan(left, right, tick(freq, 0.12, 40.0), t0, 0.15 - 0.015 * i, -0.08 + 0.04 * i)
    # Continuous fine mechanical air/whirr while the dial descends and seats,
    # so there is no silent hole between the layer clunks and the glass seat.
    bed_env = np.clip((t - 1.35) / 0.35, 0, 1) * np.clip((3.25 - t) / 0.35, 0, 1)
    bed = (
        np.sin(2 * np.pi * (132.0 + 16.0 * np.clip(t / dur, 0, 1)) * t) * 0.05
        + band_noise(n, 220, 14) * 0.08
        + np.sin(2 * np.pi * 440.0 * t) * 0.025
    ) * bed_env
    left += bed * 0.9
    right += bed * 0.9
    # Crystal seats with a clear glassy chime at ~2.6 s.
    add_pan(left, right, chime(880.0, 0.8, 6.5), 2.58, 0.17, 0.0)
    add_pan(left, right, chime(1318.5, 0.7, 8.0), 2.66, 0.08, 0.08)
    # Closed watch steady tick/tock from 3.05 s to end.
    add_pan(left, right, tick(1450.0, 0.05, 120.0), 3.12, 0.13, -0.12)
    add_pan(left, right, tick(1080.0, 0.05, 110.0), 3.62, 0.12, 0.12)
    # Warm final resolution bed.
    final = (
        np.sin(2 * np.pi * 220.0 * np.maximum(t - 2.7, 0.0)) * 0.07
        + np.sin(2 * np.pi * 330.0 * np.maximum(t - 2.7, 0.0)) * 0.045
    ) * np.clip((t - 2.7) / 0.2, 0, 1) * np.clip((dur - t) / 0.35, 0, 1)
    left += final
    right += final
    return edge_fade(left), edge_fade(right)


def write_wav(path: Path, left: np.ndarray, right: np.ndarray) -> dict:
    peak = max(float(np.max(np.abs(left))), float(np.max(np.abs(right))), 1e-9)
    scale = 0.9 / peak
    data = np.empty(2 * len(left), dtype=np.int16)
    data[0::2] = np.clip(left * scale, -1.0, 1.0).astype(np.float64).__mul__(32767.0).astype(np.int16)
    data[1::2] = np.clip(right * scale, -1.0, 1.0).astype(np.float64).__mul__(32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())
    return {"path": path.name, "duration_seconds": len(left) / SR, "peak_scale": round(scale, 6)}


def main() -> None:
    started = time.time()
    cues = [
        ("open_cover", 3.0, open_cover, -1.5),
        ("wind_crown", 4.0, wind_crown, 0.5),
        ("release_train", 5.0, release_train, 0.0),
        ("transfer_pair", 5.0, transfer_pair, 0.0),
        ("escapement", 5.0, escapement, 0.0),
        ("hands_sweep", 4.0, hands_sweep, -1.5),
        ("close_precision", 4.0, close_precision, -0.5),
    ]
    stems = []
    plan_cues = []
    t0 = 0.0
    for name, dur, fn, gain_db in cues:
        left, right = fn()
        if abs(len(left) / SR - dur) > 1e-6:
            raise RuntimeError(f"{name} duration mismatch: {len(left) / SR} vs {dur}")
        stem_path = OUT / f"{name}.wav"
        info = write_wav(stem_path, left, right)
        stems.append(info)
        plan_cues.append({
            "cue_id": name, "kind": "sfx", "path": f"{name}.wav",
            "start_seconds": round(t0, 6), "duration_seconds": dur,
            "gain_db": gain_db, "loop": False,
        })
        t0 += dur
    plan = {
        "schema_version": "1.0",
        "timeline": {"duration_seconds": 30.0, "fps": 30.0, "frame_count": 900},
        "cues": plan_cues,
        "allowed_silence_windows": [],
        "voice_overlap_policy": {"mode": "allow", "max_overlap_seconds": 0, "allowed_pairs": []},
        "scene_voice_overlap_policies": {},
    }
    (OUT / "audio_plan.json").write_text(json.dumps(plan, indent=2) + "\n")
    (OUT / "generation-info.json").write_text(json.dumps({
        "schema_version": "1.0", "production_id": "mechanical_watch",
        "sample_rate": SR, "channels": 2, "duration_seconds": 30.0,
        "generator": "generate_audio.py", "numpy_only": True,
        "stems": stems, "generated_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "elapsed_seconds": round(time.time() - started, 3),
    }, indent=2) + "\n")
    print(f"generated {len(stems)} stems in {time.time() - started:.2f}s")


if __name__ == "__main__":
    main()
