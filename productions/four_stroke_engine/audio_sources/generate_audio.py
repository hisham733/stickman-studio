"""Original 60-second synchronized SFX stems for four_stroke_engine.

Nine stereo 48 kHz PCM16 cues, one per shot, synthesized with NumPy only.
No narration or sampled material. Stage 5 validation/mastering mixes them.
Cue events follow the same crank-angle timing as the animation:
  cutaway: spark at 3.05 s; intake: suction 6-13 s; compression: 13-20 s;
  spark: arc at 20.5 s (local frame 15); power: 25-32 s; exhaust: 32-39 s;
  cycle: combustion booms at 41.54 s and 48.54 s (local 2.54/7.54 s);
  transfer: gearbox/driveshaft/wheels 49-57 s; finale: settled 57-60 s.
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


def ad(n: int, attack: float, decay: float) -> np.ndarray:
    t = np.arange(n, dtype=np.float64) / SR
    return np.clip(t / max(attack, 1e-6), 0.0, 1.0) * np.exp(-t / max(decay, 1e-6))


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


def fade(x: np.ndarray, t_in: float = 0.03, t_out: float = 0.06) -> np.ndarray:
    n = len(x)
    ni = min(n, int(t_in * SR))
    no = min(n, int(t_out * SR))
    if ni > 0:
        x[:ni] *= np.linspace(0.0, 1.0, ni) ** 0.8
    if no > 0:
        x[-no:] *= np.linspace(1.0, 0.0, no) ** 1.2
    return x


def click(freq: float, dur: float = 0.06, decay: float = 95.0) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    return (
        np.sin(2 * np.pi * freq * t) * np.exp(-t * decay)
        + 0.35 * np.sin(2 * np.pi * freq * 2.07 * t) * np.exp(-t * decay * 1.4)
        + 0.22 * np.diff(RNG.standard_normal(n), prepend=0.0) * np.exp(-t * 160)
    ) * ad(n, 0.0008, 0.016)


def thump(freq: float, dur: float = 0.7, decay: float = 7.0) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    sweep = freq * (1.0 + 0.85 * np.exp(-t * 28.0))
    phase = 2 * np.pi * np.cumsum(sweep) / SR
    body = np.sin(phase) * 0.72 + np.sin(2 * phase + 0.2) * 0.18
    air = noise(n, 60, 9) * np.exp(-t * 16.0) * 0.2
    return (body + air) * ad(n, 0.0015, decay)


def spark_zap(dur: float = 0.38) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    crackle = np.sign(np.sin(2 * np.pi * 115 * t + 3.5 * np.sin(2 * np.pi * 31 * t)))
    buzz = 0.42 * noise(n, 2, 40) * (0.35 + 0.65 * np.abs(crackle))
    ping = 0.22 * np.sin(2 * np.pi * 2400 * t) * np.exp(-t * 34)
    return (buzz + ping) * np.exp(-t * 12.5) * ad(n, 0.0005, 0.02)


def engine_bed(n: int, firing_rate: float, base_hz: float, gain: float = 1.0) -> tuple[np.ndarray, np.ndarray]:
    t = np.arange(n) / SR
    pulse = 0.62 + 0.38 * (0.5 + 0.5 * np.sin(2 * np.pi * firing_rate * t - 0.4)) ** 2
    low = np.sin(2 * np.pi * base_hz * t) * 0.35 + np.sin(2 * np.pi * base_hz * 2 * t + 0.3) * 0.14
    texture = noise(n, 85, 14) * 0.2 + noise(n, 20, 4) * 0.08
    sig = (low * 0.7 + texture + 0.22 * np.sin(2 * np.pi * base_hz * 0.5 * t)) * pulse * gain
    left = sig.copy()
    right = sig.copy() * 0.94
    left += 0.12 * sig * np.sin(2 * np.pi * 0.17 * t)
    right -= 0.12 * sig * np.sin(2 * np.pi * 0.17 * t)
    return left, right


def cutaway() -> tuple[np.ndarray, np.ndarray]:
    dur = 6.0
    n = int(round(dur * SR))
    left, right = engine_bed(n, 0.9, 56.0, 0.36)
    t = np.arange(n) / SR
    # Cutaway reveal sweep.
    rev = noise(n, 120, 10) * np.sin(np.pi * np.clip(t / 1.15, 0, 1)) ** 1.2 * 0.18
    left += rev * 0.8
    right += rev
    for i, t0 in enumerate((0.28, 1.75, 4.45)):
        add_pan(left, right, click(520 + 70 * i, 0.08, 75), t0, 0.16, -0.12 + 0.12 * i)
    # Spark at crank 366 deg -> 3.05 s, then power thump and exhaust sigh.
    add_pan(left, right, spark_zap(0.32), 3.03, 0.22, -0.08)
    add_pan(left, right, thump(86, 0.65, 7.0), 3.05, 0.34, 0.0)
    add_pan(left, right, noise(int(1.25 * SR), 55, 8) * np.sin(np.pi * np.arange(int(1.25 * SR)) / (1.25 * SR)) * 0.17, 4.45, 1.0, 0.12)
    return fade(left), fade(right)


def intake() -> tuple[np.ndarray, np.ndarray]:
    dur = 7.0
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    env = np.clip(t / 0.35, 0, 1) * np.clip((dur - t) / 0.55, 0, 1)
    suction = noise(n, 55, 10) * env * (0.22 + 0.11 * np.sin(2 * np.pi * 0.42 * t - 0.6))
    airflow = np.sin(2 * np.pi * (150 + 55 * np.clip(t / dur, 0, 1)) * t) * 0.075 * env
    left = suction * 0.85 + airflow
    right = suction * 1.0 + airflow * 0.92
    # Valve opens and seats.
    add_pan(left, right, click(420, 0.1, 55), 0.12, 0.2, -0.26)
    add_pan(left, right, click(290, 0.12, 42), 6.55, 0.2, -0.18)
    # Fluid gulp around mid-stroke.
    for i, t0 in enumerate((2.1, 3.45, 4.75)):
        gulp = np.sin(2 * np.pi * (96 + 24 * i) * np.arange(int(0.24 * SR)) / SR) * ad(int(0.24 * SR), 0.02, 0.07)
        add_pan(left, right, gulp, t0, 0.17, -0.28 + 0.06 * i)
    return fade(left), fade(right)


def compression() -> tuple[np.ndarray, np.ndarray]:
    dur = 7.0
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    x = np.clip(t / dur, 0, 1)
    freq = 62.0 + 105.0 * x ** 1.35
    phase = 2 * np.pi * np.cumsum(freq) / SR
    tone = np.sin(phase) * 0.26 + np.sin(2 * phase + 0.5) * 0.1
    hiss = noise(n, 35, 5) * (0.12 + 0.24 * x ** 1.6)
    swell = (tone + hiss) * np.clip(t / 0.45, 0, 1) * (0.45 + 0.55 * x)
    left = swell * 0.95
    right = swell.copy()
    left += 0.04 * np.sin(2 * np.pi * 0.9 * t)
    right -= 0.04 * np.sin(2 * np.pi * 0.9 * t)
    for t0, f in ((0.1, 270), (6.62, 430)):
        add_pan(left, right, click(f, 0.12, 38), t0, 0.24, 0.0)
    # Sealed chamber resonance near the top of the stroke.
    res = np.sin(2 * np.pi * 174 * t) * np.clip((t - 4.2) / 0.6, 0, 1) * np.clip((dur - t) / 0.5, 0, 1) * 0.07
    left += res
    right += res
    return fade(left), fade(right)


def spark() -> tuple[np.ndarray, np.ndarray]:
    dur = 5.0
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    left = np.zeros(n)
    right = np.zeros(n)
    # Arc at local frame 15 / 30 fps = 0.5 s, with secondary crackle.
    for t0, g in ((0.48, 0.58), (0.62, 0.3), (0.78, 0.2), (0.95, 0.12)):
        add_pan(left, right, spark_zap(0.3), t0, g, -0.12 + 0.08 * t0)
    # Flame kernel grows into a soft combustion roar.
    grow = np.clip((t - 0.55) / 0.5, 0, 1) * np.clip((dur - t) / 0.55, 0, 1)
    roar = noise(n, 70, 8) * grow * 0.28
    low = np.sin(2 * np.pi * 69 * t) * grow * 0.2 + np.sin(2 * np.pi * 103 * t + 0.4) * grow * 0.1
    left += roar * 0.92 + low
    right += roar + low * 0.9
    return fade(left), fade(right)


def power() -> tuple[np.ndarray, np.ndarray]:
    dur = 7.0
    n = int(round(dur * SR))
    left, right = engine_bed(n, 1.35, 58.0, 0.28)
    t = np.arange(n) / SR
    # Combustion boom right as the piston is driven down.
    add_pan(left, right, thump(72, 0.95, 5.2), 0.04, 0.6, 0.0)
    roar_env = np.clip((t - 0.05) / 0.2, 0, 1) * np.exp(-t / 2.7)
    roar = (noise(n, 55, 9) * 0.34 + np.sin(2 * np.pi * (55 + 14 * np.exp(-t * 1.8)) * t) * 0.22) * roar_env
    left += roar * 0.9
    right += roar
    # Piston / connecting-rod stroke whirr falls in pitch as the crank turns.
    f = 230 - 68 * np.clip(t / dur, 0, 1)
    whirr = np.sin(2 * np.pi * f * t) * 0.055 * np.clip(t / 0.1, 0, 1) * np.clip((dur - t) / 0.45, 0, 1)
    left += whirr
    right += whirr * 0.88
    for i, t0 in enumerate((1.1, 2.5, 3.85, 5.2, 6.35)):
        add_pan(left, right, click(450 - 25 * i, 0.07, 80), t0, 0.15, -0.15 + 0.07 * i)
    return fade(left), fade(right)


def exhaust() -> tuple[np.ndarray, np.ndarray]:
    dur = 7.0
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    left = np.zeros(n)
    right = np.zeros(n)
    # Pressure release then rhythmic exhaust pulses.
    for i, t0 in enumerate((0.18, 1.15, 2.35, 3.6, 4.9, 6.1)):
        length = 0.52 if i == 0 else 0.42
        m = int(length * SR)
        tt = np.arange(m) / SR
        puff = noise(m, 70, 12) * np.exp(-tt * (7.5 if i else 5.0)) * (1 - np.exp(-tt * 70))
        low = np.sin(2 * np.pi * (92 - 8 * i) * tt) * np.exp(-tt * 13) * 0.2
        sig = puff * 0.7 + low
        add_pan(left, right, sig, t0, 0.56 if i == 0 else 0.4, 0.22 + 0.05 * np.sin(i))
    # Continuous warm airflow under the pulses so the shot never gaps.
    air = noise(n, 35, 5) * (0.12 + 0.05 * np.sin(2 * np.pi * 0.55 * t)) * np.clip(t / 0.25, 0, 1) * np.clip((dur - t) / 0.5, 0, 1)
    left += air * 0.9
    right += air
    add_pan(left, right, click(360, 0.1, 55), 0.1, 0.2, 0.28)
    add_pan(left, right, click(255, 0.12, 42), 6.55, 0.2, 0.2)
    return fade(left), fade(right)


def cycle() -> tuple[np.ndarray, np.ndarray]:
    dur = 10.0
    n = int(round(dur * SR))
    left, right = engine_bed(n, 0.8, 54.0, 0.34)
    t = np.arange(n) / SR
    # Two complete cycles: sparks/booms at 2.54 s and 7.54 s, valve ticks at stroke joins.
    for t0 in (2.52, 7.52):
        add_pan(left, right, spark_zap(0.26), t0 - 0.02, 0.26, -0.05)
        add_pan(left, right, thump(78, 0.8, 6.2), t0, 0.48, 0.0)
    for k in range(8):
        t0 = 0.25 + k * 1.25
        if t0 > dur - 0.3:
            break
        freq = 500 if k % 2 == 0 else 370
        add_pan(left, right, click(freq, 0.07, 80), t0, 0.12, -0.18 if k % 2 == 0 else 0.18)
    # Smooth compression/expansion swell repeated twice.
    swell = 0.07 * np.sin(2 * np.pi * 0.2 * t) ** 2
    left += swell
    right += swell
    return fade(left), fade(right)


def transfer() -> tuple[np.ndarray, np.ndarray]:
    dur = 8.0
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    # Gearbox 2:1 mesh, final drive 3:1, shaft and road bed.
    x = np.clip(t / dur, 0, 1)
    speed = 0.72 + 0.28 * np.sin(np.pi * x)
    g_fast = np.sin(2 * np.pi * 186 * t) * 0.1 + np.sin(2 * np.pi * 372 * t) * 0.045
    g_mid = np.sin(2 * np.pi * 93 * t + 0.5) * 0.12 + np.sin(2 * np.pi * 279 * t) * 0.05
    mesh = noise(n, 120, 12) * 0.16 * (0.7 + 0.3 * np.sin(2 * np.pi * 14 * t) ** 2)
    road = noise(n, 45, 7) * 0.17
    engine = engine_bed(n, 0.95, 51.0, 0.18)[0]
    sig = (g_fast * 0.6 + g_mid + mesh * speed + road * x) * (0.45 + 0.55 * x)
    left = sig + engine
    right = sig * 0.93 + engine * 0.92
    # Gear engagement clunk and shaft whine.
    add_pan(left, right, click(190, 0.18, 28), 0.18, 0.32, 0.1)
    add_pan(left, right, thump(64, 0.5, 10), 0.18, 0.3, 0.08)
    whine_f = 140 + 90 * x
    whine = np.sin(2 * np.pi * np.cumsum(whine_f) / SR) * 0.045 * np.clip(t / 0.8, 0, 1) * np.clip((dur - t) / 0.6, 0, 1)
    left += whine
    right += whine * 0.9
    # Wheel rotation pulse, 6:1 reduction: one slow pulse every 1.5 s.
    for t0 in (1.0, 2.5, 4.0, 5.5, 7.0):
        add_pan(left, right, thump(48, 0.3, 14), t0, 0.09, 0.0)
    return fade(left), fade(right)


def finale() -> tuple[np.ndarray, np.ndarray]:
    dur = 3.0
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    left, right = engine_bed(n, 0.9, 52.0, 0.28)
    road = noise(n, 45, 8) * 0.13
    whirr = np.sin(2 * np.pi * 158 * t) * 0.05 + np.sin(2 * np.pi * 316 * t) * 0.025
    left += road + whirr
    right += road * 0.94 + whirr * 0.9
    # Warm resolving tone and final mechanical click.
    chord = (np.sin(2 * np.pi * 220 * t) * 0.07 + np.sin(2 * np.pi * 330 * t) * 0.055 + np.sin(2 * np.pi * 440 * t) * 0.03)
    chord *= np.clip((t - 0.2) / 0.5, 0, 1) * np.clip((dur - t) / 0.6, 0, 1)
    left += chord
    right += chord * 0.95
    add_pan(left, right, click(330, 0.12, 45), 2.35, 0.24, 0.0)
    return fade(left, 0.04, 0.3), fade(right, 0.04, 0.3)


CUES = [
    ("cutaway", cutaway, 6.0, -1.5, "Cutaway engine runs one cycle; spark at 3.05 s and exhaust sigh"),
    ("intake", intake, 7.0, -1.0, "Intake valve opens; air and fuel draw into the cylinder"),
    ("compression", compression, 7.0, -1.5, "Both valves seat; rising pressure tone as piston climbs"),
    ("spark", spark, 5.0, 0.0, "Spark arc at 0.5 s and growing flame roar"),
    ("power", power, 7.0, 0.5, "Combustion thump, piston/rod stroke and crank whirr"),
    ("exhaust", exhaust, 7.0, -0.5, "Exhaust valve opens; rhythmic hot gas pulses"),
    ("cycle", cycle, 10.0, 0.0, "Two complete cycles with booms at 2.54 s and 7.54 s"),
    ("transfer", transfer, 8.0, 0.0, "Gearbox 2:1, final drive 3:1, driveshaft and wheel bed"),
    ("finale", finale, 3.0, -1.0, "Settled engine and wheel hum with warm resolving tone"),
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
    plan = {
        "schema_version": "1.0",
        "timeline": {"duration_seconds": 60.0, "fps": 30.0, "frame_count": 1800},
        "cues": cue_meta,
        "allowed_silence_windows": [],
        "voice_overlap_policy": {"mode": "allow", "max_overlap_seconds": 0, "allowed_pairs": []},
        "scene_voice_overlap_policies": {},
    }
    (OUT / "audio_plan.json").write_text(json.dumps(plan, indent=2) + "\n", encoding="utf-8")
    info = {
        "schema_version": "1.0",
        "production_id": "four_stroke_engine",
        "generator": "generate_audio.py",
        "seed": 20261230,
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
