"""Generate the elevator demo's Arabic narration, original SFX and AudioPlan.

Narration uses the local Piper voice in productions/elevator/models. Every SFX
stem is synthesized from scratch with NumPy only (no samples or music).
"""

from __future__ import annotations

import json
import math
import shutil
import subprocess
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parent
SR = 48000
DURATION = 15.0
VOICE_DIR = HERE / "voice"
RAW_DIR = HERE / "raw"
MODEL = PROJECT / "models" / "ar_JO-kareem-medium.onnx"
PIPER = Path(shutil.which("piper") or "/home/hisham/.local/bin/piper")

# (text, start, end) windows follow the five shots: 0-3, 3-6, 6-10, 10-13, 13-15.
VOICE_LINES = [
    ("كيف يعمل المصعد؟ لنشاهد.", 0.20, 2.95),
    ("نكشف جدار البئر لنرى الداخل.", 3.20, 5.95),
    ("محرك يحرك البكرة، والحبال ترفع الكابينة.", 6.15, 9.94),
    ("ترتفع الكابينة، والثقل ينزل مثلها.", 10.15, 12.93),
    ("هكذا يعمل المصعد.", 13.15, 14.88),
]

SFX_CUES = [
    ("sfx-01-lobby", "sfx_01_lobby.wav", 0.0, 3.0, -11.0, "Room tone, footsteps, call-button click and soft arrival chime"),
    ("sfx-02-cutaway", "sfx_02_cutaway.wav", 3.0, 3.0, -10.0, "Section sweep whoosh with sparkle ticks"),
    ("sfx-03-machine", "sfx_03_machine.wav", 6.0, 4.0, -14.0, "Steady traction motor hum and gearbox whirr"),
    ("sfx-04-travel", "sfx_04_travel.wav", 10.0, 3.0, -10.0, "Rising motor/rope travel swell and arrival ding"),
    ("sfx-05-summary", "sfx_05_summary.wav", 13.0, 2.0, -12.0, "Warm concluding pad and gentle sparkle chimes"),
]


def run(cmd: list[str]) -> subprocess.CompletedProcess:
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"{' '.join(cmd[:3])} failed: {proc.stderr[-500:]}")
    return proc


def wav_duration(path: Path) -> float:
    import wave

    with wave.open(str(path), "rb") as fh:
        return fh.getnframes() / float(fh.getframerate())


def write_wav(path: Path, stereo: np.ndarray, peak: float | None = None) -> None:
    arr = np.asarray(stereo, dtype=np.float64)
    if arr.ndim == 1:
        arr = np.stack([arr, arr], axis=1)
    if peak is not None and np.max(np.abs(arr)) > 0:
        arr = arr / np.max(np.abs(arr)) * peak
    arr = np.clip(arr, -1.0, 1.0)
    pcm = np.round(arr * 32767.0).astype("<i2")
    import wave

    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as fh:
        fh.setnchannels(2)
        fh.setsampwidth(2)
        fh.setframerate(SR)
        fh.writeframes(pcm.reshape(-1).tobytes())


def band_noise(n: int, lo: float, hi: float, rng: np.random.Generator) -> np.ndarray:
    spec = np.fft.rfft(rng.standard_normal(n))
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    mask = 1.0 / (1.0 + (lo / np.maximum(freqs, 1e-6)) ** 4)
    mask *= 1.0 / (1.0 + (freqs / hi) ** 4)
    out = np.fft.irfft(spec * mask, n=n)
    return out / (np.max(np.abs(out)) + 1e-12)


def tone(t: np.ndarray, freq: float, decay: float | None = None, attack: float = 0.005) -> np.ndarray:
    env = np.clip(t / max(attack, 1e-4), 0.0, 1.0)
    if decay is not None:
        env = env * np.exp(-t / decay)
    return np.sin(2 * np.pi * freq * t) * env


def add_stereo(left: np.ndarray, right: np.ndarray, sig: np.ndarray, t0: float, pan: float = 0.0, gain: float = 1.0) -> None:
    start = int(round(t0 * SR))
    if start >= len(left):
        return
    end = min(len(left), start + len(sig))
    ang = (max(-1.0, min(1.0, pan)) + 1.0) * 0.25 * np.pi
    left[start:end] += gain * sig[: end - start] * math.cos(ang) * math.sqrt(2)
    right[start:end] += gain * sig[: end - start] * math.sin(ang) * math.sqrt(2)


def click(freq: float = 1800.0, dur: float = 0.06, decay: float = 80.0, rng: np.random.Generator | None = None) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = tone(t, freq, decay, 0.0008) + 0.45 * tone(t, freq * 1.9, decay * 0.7, 0.0006)
    if rng is not None:
        sig += 0.2 * band_noise(n, 2500, 9000, rng) * np.exp(-t / 0.008)
    return sig


def footstep(rng: np.random.Generator, weight: float = 1.0) -> np.ndarray:
    n = int(0.16 * SR)
    t = np.arange(n) / SR
    thump = np.sin(2 * np.pi * (72 - 20 * t / 0.16) * t) * np.exp(-t / 0.035)
    scuff = band_noise(n, 300, 2200, rng) * np.exp(-t / 0.018) * 0.35
    return (thump + scuff) * weight


def chime(freqs: list[float], dur: float = 0.5, decay: float = 0.22, gap: float = 0.06) -> np.ndarray:
    n = int(dur * SR)
    out = np.zeros(n)
    for k, f in enumerate(freqs):
        start = int(k * gap * SR)
        t = np.arange(n - start) / SR
        out[start:] += np.sin(2 * np.pi * f * t) * np.exp(-t / decay) * np.clip(t / 0.004, 0, 1)
        out[start:] += 0.25 * np.sin(2 * np.pi * f * 2.01 * t) * np.exp(-t / (decay * 0.6))
    return out


# --------------------------------------------------------------------- SFX
def sfx_lobby() -> np.ndarray:
    n = int(3.0 * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(1501)
    left = np.zeros(n)
    right = np.zeros(n)
    # Soft interior room tone.
    room = band_noise(n, 90, 700, rng) * 0.04
    fade = np.clip(t / 0.15, 0, 1) * np.clip((3.0 - t) / 0.2, 0, 1)
    left[:] += room * fade
    right[:] += np.roll(room, 37) * fade
    # Footsteps approaching the door (walker moves 0.15-2.15 s).
    for i, t0 in enumerate((0.32, 0.74, 1.16, 1.58, 2.02)):
        add_stereo(left, right, footstep(rng, 0.85 if i % 2 else 1.0), t0, -0.18 + 0.08 * i, 0.5)
    # Button click and soft two-note confirmation chime.
    add_stereo(left, right, click(1500, 0.07, 95, rng), 2.5, -0.1, 0.42)
    add_stereo(left, right, chime([659.3, 880.0], 0.5, 0.18, 0.07), 2.58, 0.0, 0.2)
    return np.stack([left, right], axis=1)


def sfx_cutaway() -> np.ndarray:
    n = int(3.0 * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(1502)
    left = np.zeros(n)
    right = np.zeros(n)
    # Sweep runs local 0.15-2.25 s, mirroring the clip plane wipe.
    sweep_t = np.clip((t - 0.15) / 2.1, 0, 1)
    env = np.sin(np.pi * sweep_t) ** 1.3
    low = band_noise(n, 70, 520, rng) * env * 0.5
    high = band_noise(n, 1800, 6500, rng) * env ** 1.6 * (0.35 + 0.35 * sweep_t) * 0.32
    left += low * (0.85 + 0.15 * np.sin(2 * np.pi * 0.4 * t)) + high
    right += low * 0.92 + np.roll(high, 61) * 0.9
    # Holographic section-scan shimmer and sparkle ticks.
    shimmer = np.sin(2 * np.pi * (220 + 130 * sweep_t) * t) * env * 0.06
    left += shimmer
    right += shimmer * 0.9
    for i in range(34):
        t0 = 0.22 + 1.95 * (i / 34) + float(rng.uniform(-0.03, 0.03))
        if not (0.18 < t0 < 2.3):
            continue
        f = float(rng.uniform(1500, 4200))
        sig = click(f, 0.07, float(rng.uniform(45, 95)), rng)
        add_stereo(left, right, sig, t0, float(rng.uniform(-0.55, 0.55)), float(rng.uniform(0.07, 0.15)))
    fade = np.clip(t / 0.06, 0, 1) * np.clip((3.0 - t) / 0.15, 0, 1)
    return np.stack([left * fade, right * fade], axis=1)


def sfx_machine() -> np.ndarray:
    n = int(4.0 * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(1503)
    env = np.clip(t / 0.45, 0, 1) * np.clip((4.0 - t) / 0.25, 0, 1)
    vib = 1.0 + 0.004 * np.sin(2 * np.pi * 4.6 * t)
    phase = 2 * np.pi * np.cumsum(91.0 * vib) / SR
    hum = (
        0.42 * np.sin(phase)
        + 0.2 * np.sin(2 * phase + 0.4)
        + 0.12 * np.sin(3 * phase + 1.1)
        + 0.06 * np.sin(5 * phase + 0.2)
    )
    whirr = band_noise(n, 140, 1400, rng) * (0.14 + 0.04 * np.sin(2 * np.pi * 0.8 * t))
    left = (hum + whirr) * env
    right = (hum * 0.93 + np.roll(whirr, 53) * 0.95) * env
    # Mechanical settle ticks as the close-up settles on the traction sheave.
    add_stereo(left, right, click(900, 0.07, 70, rng), 0.2, 0.15, 0.16)
    add_stereo(left, right, click(1250, 0.06, 85, rng), 1.95, -0.2, 0.12)
    return np.stack([left, right], axis=1)


def sfx_travel() -> np.ndarray:
    n = int(3.0 * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(1504)
    x = np.clip((t - 0.15) / 2.7, 0, 1)
    env = np.clip(t / 0.12, 0, 1) * (0.55 + 0.45 * np.sin(np.pi * x) ** 0.8)
    # Motor pitch rises with the cabin, then settles.
    freq = 91.0 + 24.0 * np.sin(np.pi * x) ** 1.4
    phase = 2 * np.pi * np.cumsum(freq) / SR
    hum = 0.44 * np.sin(phase) + 0.2 * np.sin(2 * phase + 0.5) + 0.09 * np.sin(3 * phase)
    whirr = band_noise(n, 160, 1800, rng) * (0.12 + 0.14 * np.sin(np.pi * x) ** 1.1)
    rope = band_noise(n, 550, 2600, rng) * 0.07 * np.sin(np.pi * x) ** 1.5
    left = (hum + whirr + rope) * env
    right = (hum * 0.94 + np.roll(whirr, 47) + np.roll(rope, 29) * 0.9) * env
    # Subtle travel air swell.
    air = band_noise(n, 80, 700, rng) * 0.2 * np.sin(np.pi * x) ** 1.6
    left += air
    right += np.roll(air, 71) * 0.95
    # Arrival: soft mechanical thunk and ding as the car levels at 12.85 s.
    thunk_n = int(0.22 * SR)
    tt = np.arange(thunk_n) / SR
    thunk = np.sin(2 * np.pi * (64 - 18 * tt / 0.22) * tt) * np.exp(-tt / 0.05) * 0.45
    add_stereo(left, right, thunk, 2.84, -0.1, 1.0)
    add_stereo(left, right, chime([784.0, 1046.5], 0.5, 0.2, 0.08), 2.86, 0.05, 0.24)
    # Fade the final tail inside the 3 s stem, after the ding.
    tail = np.clip((3.0 - t) / 0.08, 0, 1)
    return np.stack([left * tail, right * tail], axis=1)


def sfx_summary() -> np.ndarray:
    n = int(2.0 * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(1505)
    env = np.clip(t / 0.35, 0, 1) * np.clip((2.0 - t) / 0.4, 0, 1)
    # Warm resolving pad (C major with soft upper fifth).
    pad = (
        0.3 * np.sin(2 * np.pi * 261.63 * t)
        + 0.24 * np.sin(2 * np.pi * 329.63 * t + 0.4)
        + 0.22 * np.sin(2 * np.pi * 392.0 * t + 0.9)
        + 0.12 * np.sin(2 * np.pi * 523.25 * t + 0.2)
    ) * env
    shimmer = band_noise(n, 2400, 7000, rng) * env * 0.018
    left = pad + shimmer
    right = pad * 0.96 + np.roll(shimmer, 43)
    # Gentle rising chime arpeggio confirming the balanced system.
    for i, (t0, f) in enumerate(((0.18, 783.99), (0.50, 1046.5), (0.82, 1318.5), (1.14, 1568.0))):
        add_stereo(left, right, click(f, 0.5, 0.2, None), t0, -0.25 + 0.17 * i, 0.14)
    return np.stack([left, right], axis=1)


SFX_BUILDERS = {
    "sfx_01_lobby.wav": sfx_lobby,
    "sfx_02_cutaway.wav": sfx_cutaway,
    "sfx_03_machine.wav": sfx_machine,
    "sfx_04_travel.wav": sfx_travel,
    "sfx_05_summary.wav": sfx_summary,
}


# ------------------------------------------------------------------- voice
def build_voice() -> list[dict]:
    RAW_DIR.mkdir(exist_ok=True)
    VOICE_DIR.mkdir(exist_ok=True)
    cues = []
    for i, (text, start, end) in enumerate(VOICE_LINES, 1):
        raw = RAW_DIR / f"line_{i:02d}.wav"
        proc = subprocess.run(
            [str(PIPER), "-m", str(MODEL), "-f", str(raw), "--length-scale", "0.95"],
            input=text.encode("utf-8"), capture_output=True,
        )
        if proc.returncode != 0:
            raise RuntimeError(f"Piper failed for line {i}: {proc.stderr.decode()[-500:]}")
        trimmed = RAW_DIR / f"line_{i:02d}_trim.wav"
        run([
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(raw), "-af",
            "silenceremove=start_periods=1:start_duration=0.01:start_threshold=-45dB:start_silence=0.03,"
            "areverse,silenceremove=start_periods=1:start_duration=0.01:start_threshold=-45dB:start_silence=0.03,areverse",
            "-ar", str(SR), "-ac", "1", str(trimmed),
        ])
        raw_dur = wav_duration(trimmed)
        window = end - start
        tempo = max(1.0, raw_dur / window)
        if tempo > 1.45:
            raise RuntimeError(f"line {i} needs extreme tempo {tempo:.2f}")
        fitted = VOICE_DIR / f"voice_{i:02d}.wav"
        chain = []
        if tempo > 1.001:
            chain.append(f"atempo={tempo:.4f}")
        chain.extend([
            "highpass=f=90",
            "equalizer=f=220:t=q:w=1.1:g=1.5",
            "equalizer=f=3200:t=q:w=1.4:g=1.2",
            "acompressor=threshold=-18dB:ratio=2.6:attack=10:release=140",
        ])
        run([
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(trimmed),
            "-af", ",".join(chain), "-ar", str(SR), "-ac", "1", str(fitted),
        ])
        dur = wav_duration(fitted)
        if start + dur > end + 0.02:
            raise RuntimeError(f"line {i} overruns its window: {start + dur:.3f} > {end:.3f}")
        print(f"voice {i}: raw {raw_dur:.2f}s -> fitted {dur:.2f}s (tempo {tempo:.2f}) {text}")
        cues.append({
            "cue_id": f"voice-{i:02d}",
            "kind": "voice",
            "path": f"voice/{fitted.name}",
            "start_seconds": round(start, 4),
            "duration_seconds": round(dur, 4),
            "gain_db": 0.0,
            "loop": False,
            "scene_id": f"s{i:02d}",
            "note": text,
        })
    return cues


def main() -> None:
    cues = build_voice()
    for cue_id, filename, start, dur, gain_db, note in SFX_CUES:
        path = HERE / filename
        write_wav(path, SFX_BUILDERS[filename](), peak=0.62)
        cues.append({
            "cue_id": cue_id,
            "kind": "sfx",
            "path": filename,
            "start_seconds": start,
            "duration_seconds": dur,
            "gain_db": gain_db,
            "loop": False,
            "note": note,
        })
    plan = {
        "schema_version": "1.0",
        "timeline": {"duration_seconds": DURATION, "fps": 30.0, "frame_count": 450},
        "cues": cues,
        "allowed_silence_windows": [],
        "voice_overlap_policy": {"mode": "reject", "max_overlap_seconds": 0.0, "allowed_pairs": []},
        "scene_voice_overlap_policies": {},
    }
    (HERE / "audio_plan.json").write_text(json.dumps(plan, indent=2, ensure_ascii=False) + "\n", "utf-8")
    print(f"wrote {HERE / 'audio_plan.json'} with {len(cues)} cues")


if __name__ == "__main__":
    main()
