"""Generate Flexora narration (Piper TTS), original music/SFX, AudioPlan and captions."""

from __future__ import annotations

import hashlib
import json
import math
import os
import shutil
import subprocess
import sys
import time
import wave
from pathlib import Path
from typing import Any

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import flexora_script as S  # noqa: E402

ROOT = HERE.parents[1]
SR = 48000
DURATION = float(S.DURATION)
FPS = float(S.FPS)
FRAME_COUNT = int(S.TOTAL_FRAMES)
OUT = HERE / "audio_sources"
RAW = OUT / "raw"
VOICE = OUT / "voice"
CAPTIONS_TS = ROOT / "remotion-entry/src/flexora/captions.ts"
CAPTIONS_SRT = HERE / "captions.srt"

PIPER = Path(os.environ.get("PIPER_BIN", shutil.which("piper") or "/home/hisham/.local/bin/piper"))
MODEL = ROOT / "productions/diy_hydraulic_lift/models/en_US-ryan-high.onnx"
PROBE_CACHE = Path("/tmp/opencode/flexora/tts")
FFMPEG = os.environ.get("FFMPEG_BIN", "ffmpeg")
FFPROBE = os.environ.get("FFPROBE_BIN", "ffprobe")

VOICE_GAP_DEFAULT = 0.18
TEMPO_MIN = 0.92
TEMPO_MAX = 1.40
TEMPO_HARD_MAX = 1.55

for d in (OUT, RAW, VOICE):
    d.mkdir(parents=True, exist_ok=True)


def run(cmd: list[str], **kw) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, check=True, capture_output=True, text=True, **kw)


def wav_duration(path: Path) -> float:
    with wave.open(str(path), "rb") as fh:
        return fh.getnframes() / float(fh.getframerate())


def write_wav(path: Path, data: np.ndarray, *, peak: float | None = None) -> Path:
    arr = np.asarray(data, dtype=np.float64)
    if arr.ndim == 1:
        arr = np.stack([arr, arr], axis=1)
    if peak is not None and np.max(np.abs(arr)) > 0:
        arr = arr / np.max(np.abs(arr)) * peak
    arr = np.clip(arr, -1.0, 1.0)
    pcm = np.round(arr * 32767.0).astype("<i2")
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as fh:
        fh.setnchannels(arr.shape[1])
        fh.setsampwidth(2)
        fh.setframerate(SR)
        fh.writeframes(pcm.reshape(-1).tobytes())
    return path


def add_segment(target: np.ndarray, start: float, signal: np.ndarray, pan: float = 0.0, gain: float = 1.0) -> None:
    idx = max(0, int(round(start * SR)))
    if idx >= len(target):
        return
    sig = np.asarray(signal, dtype=np.float64)
    if sig.ndim == 1:
        left = math.sqrt((1.0 - max(-1.0, min(1.0, pan))) / 2.0)
        right = math.sqrt((1.0 + max(-1.0, min(1.0, pan))) / 2.0)
        sig = np.stack([sig * left, sig * right], axis=1)
    end = min(len(target), idx + len(sig))
    if end <= idx:
        return
    target[idx:end] += sig[: end - idx] * gain


# ---------------------------------------------------------------------------
# TTS synthesis + fitting
# ---------------------------------------------------------------------------
def find_raw(say_text: str) -> Path | None:
    h = hashlib.sha1(say_text.encode("utf-8")).hexdigest()[:10]
    local = RAW / f"say_{h}.wav"
    if local.is_file():
        return local
    if PROBE_CACHE.is_dir():
        for cand in PROBE_CACHE.glob(f"*_{h}.wav"):
            if cand.is_file():
                shutil.copy2(cand, local)
                return local
    return None


def synth_piper(say_text: str) -> Path:
    h = hashlib.sha1(say_text.encode("utf-8")).hexdigest()[:10]
    out = RAW / f"say_{h}.wav"
    if out.is_file():
        return out
    cached = find_raw(say_text)
    if cached is not None:
        return cached
    proc = subprocess.run(
        [str(PIPER), "-m", str(MODEL), "-f", str(out), "--length-scale", "1.0"],
        input=say_text.encode("utf-8"),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"piper failed for {say_text[:40]!r}: {proc.stderr.decode()[-400:]}")
    return out


def trim_voice(raw: Path, trimmed: Path) -> float:
    run([
        FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", str(raw),
        "-af",
        "silenceremove=start_periods=1:start_duration=0.01:start_threshold=-45dB:start_silence=0.03,"
        "areverse,silenceremove=start_periods=1:start_duration=0.013:start_threshold=-45dB:start_silence=0.03,areverse",
        "-ar", str(SR), "-ac", "1", str(trimmed),
    ])
    return wav_duration(trimmed)


def fit_voice(trimmed: Path, fitted: Path, tempo: float) -> float:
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
        FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", str(trimmed),
        "-af", ",".join(chain), "-ar", str(SR), "-ac", "1", str(fitted),
    ])
    return wav_duration(fitted)


def build_voice() -> list[dict[str, Any]]:
    t0 = time.perf_counter()
    flat: list[dict[str, Any]] = []
    for ci, cue in enumerate(S.VOICE):
        for pi, part in enumerate(cue["parts"]):
            say = part.get("say", part["text"])
            raw = synth_piper(say)
            trimmed = RAW / f"c{ci:02d}_p{pi}.trim.wav"
            raw_dur = trim_voice(raw, trimmed)
            flat.append({
                "cue_index": ci,
                "part_index": pi,
                "cue": cue,
                "part": part,
                "say": say,
                "trimmed": trimmed,
                "raw_duration": raw_dur,
                "gap_after": part.get("gap", VOICE_GAP_DEFAULT) if pi < len(cue["parts"]) - 1 else 0.0,
            })
    print(f"TTS raw ready in {time.perf_counter() - t0:.1f}s ({len(flat)} parts)")

    by_cue: dict[int, list[dict[str, Any]]] = {}
    for item in flat:
        by_cue.setdefault(item["cue_index"], []).append(item)

    cue_indices = sorted(by_cue)
    cue_windows = []
    for idx in cue_indices:
        cue = by_cue[idx][0]["cue"]
        start = float(cue["start"])
        end = float(cue["end"])
        next_start = float(by_cue[cue_indices[cue_indices.index(idx) + 1]][0]["cue"]["start"]) if idx != cue_indices[-1] else DURATION - 0.05
        cue_windows.append((start, end, next_start))

    captions: list[dict[str, Any]] = []
    plan_voice: list[dict[str, Any]] = []
    counter = 0
    for (idx, items), (start, end, next_start) in zip(((i, by_cue[i]) for i in cue_indices), cue_windows):
        window = end - start
        gap_total = sum(it["gap_after"] for it in items)
        raw_total = sum(it["raw_duration"] for it in items)
        natural = raw_total + gap_total
        tempo = natural / window
        if tempo <= TEMPO_MIN:
            tempo_used = 1.0
        elif tempo <= TEMPO_MAX:
            tempo_used = tempo
        else:
            tempo_used = TEMPO_MAX
            if start + raw_total / tempo_used + gap_total > next_start - 0.04:
                avail = max(0.2, next_start - 0.04 - start - gap_total)
                tempo_used = min(TEMPO_HARD_MAX, raw_total / avail)
        cursor = start
        for item in items:
            counter += 1
            fitted = VOICE / f"voice_{counter:03d}.wav"
            fitted_dur = fit_voice(item["trimmed"], fitted, tempo_used)
            cue_start = cursor
            cue_end = cue_start + fitted_dur
            if cue_end > DURATION - 0.02:
                raise RuntimeError(f"voice {counter} overruns end: {cue_end:.3f}")
            item["fitted"] = fitted
            item["fitted_duration"] = fitted_dur
            item["start"] = cue_start
            item["end"] = cue_end
            plan_voice.append({
                "cue_id": f"voice-{counter:03d}",
                "kind": "voice",
                "path": f"voice/{fitted.name}",
                "start_seconds": round(cue_start, 4),
                "duration_seconds": round(fitted_dur, 4),
                "gain_db": 0.0,
                "loop": False,
                "scene_id": f"s{item['cue']['scene']}",
            })
            cap_end = min(cue_end + 0.10, next_start - 0.03, DURATION - 0.05)
            captions.append({
                "scene": int(item["cue"]["scene"]),
                "start": round(cue_start, 3),
                "end": round(max(cap_end, cue_end), 3),
                "text": item["part"]["text"],
            })
            cursor = cue_end + item["gap_after"]
        last_end = items[-1]["end"]
        print(
            f"S{items[0]['cue']['scene']} {start:6.2f}-{end:6.2f} parts={len(items)} "
            f"nat={natural:5.2f} tempo={tempo_used:.3f} ends={last_end:6.2f} "
            f"{items[0]['part']['text'][:44]}"
        )
    print(f"Voice fitted in {time.perf_counter() - t0:.1f}s")
    return [{"captions": captions, "voice": plan_voice, "parts": flat}]


# ---------------------------------------------------------------------------
# Music / SFX synthesis
# ---------------------------------------------------------------------------
def _band_noise(duration: float, low: float, high: float, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = max(1, int(duration * SR))
    noise = rng.normal(0.0, 1.0, n)
    spec = np.fft.rfft(noise)
    freqs = np.fft.rfftfreq(n, 1.0 / SR)
    mask = np.ones_like(freqs)
    if low > 0:
        mask *= 1.0 / (1.0 + (low / np.maximum(freqs, 1e-6)) ** 4)
    if high > 0:
        mask *= 1.0 / (1.0 + (freqs / high) ** 4)
    out = np.fft.irfft(spec * mask, n=n)
    return out / max(1e-9, np.max(np.abs(out)))


def _env_ar(t: np.ndarray, dur: float, attack: float, release: float) -> np.ndarray:
    return np.minimum(1.0, t / max(attack, 1e-4)) * np.minimum(1.0, (dur - t) / max(release, 1e-4))


def build_music(voice_intervals: list[tuple[float, float]]) -> Path:
    t0 = time.perf_counter()
    n = int(round(DURATION * SR))
    buf = np.zeros((n, 2), dtype=np.float64)
    beat = 0.6
    bar = 4.0 * beat
    # D minor -> Bb -> F -> C, two variants.
    chords = [
        [146.83, 174.61, 220.00, 261.63, 329.63],
        [116.54, 146.83, 174.61, 220.00, 261.63],
        [130.81, 164.81, 196.00, 246.94, 329.63],
        [130.81, 164.81, 196.00, 293.66, 392.00],
        [146.83, 174.61, 220.00, 261.63, 329.63],
        [116.54, 146.83, 174.61, 220.00, 261.63],
        [146.83, 174.61, 220.00, 261.63, 329.63],
        [130.81, 164.81, 196.00, 293.66, 392.00],
    ]
    roots = [73.42, 58.27, 65.41, 65.41, 73.42, 58.27, 73.42, 65.41]
    arp_pattern = [0, 1, 2, 3, 4, 3, 2, 1]
    rng = np.random.default_rng(1420)
    bars = int(math.ceil(DURATION / bar)) + 1

    for b in range(bars):
        t_start = b * bar
        if t_start >= DURATION:
            break
        chord = chords[b % len(chords)]
        root = roots[b % len(roots)]
        # Pad
        pdur = bar + 0.8
        t = np.arange(int(pdur * SR)) / SR
        env = _env_ar(t, pdur, 0.35, 0.55)
        sig_l = np.zeros_like(t)
        sig_r = np.zeros_like(t)
        for ni, freq in enumerate(chord):
            p1 = 2 * math.pi * freq * t + ni * 0.4
            p2 = 2 * math.pi * freq * 1.0022 * t + ni * 0.4
            for h, hw in ((1, 1.0), (2, 0.32), (3, 0.14)):
                sig_l += hw * np.sin(p1 * h)
                sig_r += hw * np.sin(p2 * h)
        pad = np.stack([sig_l * env, sig_r * env], axis=1) * (0.045 / len(chord))
        add_segment(buf, t_start, pad)
        # Bass
        for bi, pattern_amp in ((0, 1.0), (1, 0.45), (2, 0.8), (3, 0.5)):
            bt = np.arange(int(0.55 * SR)) / SR
            benv = np.minimum(1.0, bt / 0.012) * np.exp(-bt * 5.2)
            bsig = (np.sin(2 * math.pi * root * bt) + 0.28 * np.sin(2 * math.pi * root * 2 * bt)) * benv
            add_segment(buf, t_start + bi * beat, bsig * 0.16 * pattern_amp, 0.0)
        # Kick
        for kb in (0, 2):
            kt = np.arange(int(0.22 * SR)) / SR
            kfreq = 46.0 + 55.0 * np.exp(-kt * 34.0)
            kphase = 2 * math.pi * np.cumsum(kfreq) / SR
            ksig = np.sin(kphase) * np.exp(-kt * 17.0) * np.minimum(1.0, kt / 0.004)
            add_segment(buf, t_start + kb * beat, ksig * 0.14, 0.0)
        # Arpeggio + shaker (8th notes)
        for j in range(8):
            ts = t_start + j * (beat / 2)
            if ts >= DURATION:
                break
            freq = chord[arp_pattern[j]] * 2.0
            at = np.arange(int(0.48 * SR)) / SR
            aenv = np.minimum(1.0, at / 0.006) * np.exp(-at * 7.5)
            asig = (
                np.sin(2 * math.pi * freq * at)
                + 0.35 * np.sin(2 * math.pi * freq * 2.0 * at + 0.5)
                + 0.12 * np.sin(2 * math.pi * freq * 4.0 * at)
            ) * aenv
            add_segment(buf, ts, asig * (0.055 if j % 2 == 0 else 0.042), -0.32 if j % 2 else 0.32)
            if j % 2 == 1:
                nt = np.arange(int(0.08 * SR)) / SR
                nz = rng.normal(0.0, 1.0, len(nt))
                nz = np.diff(nz, prepend=0.0) * np.exp(-nt * 75.0) * np.minimum(1.0, nt / 0.003)
                add_segment(buf, ts, nz * 0.018, 0.42 if j % 4 == 1 else -0.42)

    # Gentle low-pass smoothing
    kernel = np.ones(5) / 5.0
    for ch in range(2):
        buf[:, ch] = np.convolve(buf[:, ch], kernel, mode="same")

    # Duck music under narration (slow piecewise-linear ramps)
    merged: list[list[float]] = []
    for s, e in sorted(voice_intervals):
        if merged and s <= merged[-1][1] + 0.45:
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    points: list[tuple[float, float]] = [(0.0, 1.0)]
    for s, e in merged:
        points.append((max(0.0, s - 0.32), 1.0))
        points.append((max(0.0, s - 0.02), 0.46))
        points.append((min(DURATION, e + 0.02), 0.46))
        points.append((min(DURATION, e + 0.36), 1.0))
    points.append((DURATION, 1.0))
    points.sort(key=lambda p: p[0])
    xp = [p[0] for p in points]
    fp = [p[1] for p in points]
    t_axis = np.arange(n) / SR
    duck = np.interp(t_axis, xp, fp)
    buf *= duck[:, None]

    # Fade-in/out edges
    fade_in = int(0.8 * SR)
    fade_out = int(1.6 * SR)
    buf[:fade_in] *= np.linspace(0.0, 1.0, fade_in)[:, None] ** 1.5
    buf[-fade_out:] *= np.linspace(1.0, 0.0, fade_out)[:, None] ** 1.2

    buf -= np.mean(buf, axis=0, keepdims=True)
    path = OUT / "music.wav"
    write_wav(path, buf, peak=0.62)
    print(f"music.wav {DURATION:.1f}s peak=0.62 built in {time.perf_counter() - t0:.1f}s")
    return path


def make_sfx() -> dict[str, float]:
    durs: dict[str, float] = {}
    rng = np.random.default_rng(20261226)

    # whoosh
    dur = 0.85
    t = np.arange(int(dur * SR)) / SR
    env = np.sin(math.pi * np.minimum(1.0, t / dur)) ** 2
    nz = _band_noise(dur, 280, 3200, 11)
    sweepf = 240.0 + 520.0 * (t / dur) ** 1.2
    tone = np.sin(2 * math.pi * np.cumsum(sweepf) / SR) * 0.25
    sig = (nz * 0.75 + tone) * env
    write_wav(OUT / "whoosh.wav", sig, peak=0.5)
    durs["whoosh"] = dur

    # click
    dur = 0.10
    t = np.arange(int(dur * SR)) / SR
    sig = np.sin(2 * math.pi * 1900.0 * t) * np.exp(-t * 58.0) + 0.5 * np.sin(2 * math.pi * 800.0 * t) * np.exp(-t * 42.0)
    sig *= np.minimum(1.0, t / 0.002)
    write_wav(OUT / "click.wav", sig, peak=0.5)
    durs["click"] = dur

    # pop
    dur = 0.30
    t = np.arange(int(dur * SR)) / SR
    f = 150.0 + 520.0 * np.exp(-t * 26.0)
    ph = 2 * math.pi * np.cumsum(f) / SR
    sig = np.sin(ph) * np.exp(-t * 22.0) * np.minimum(1.0, t / 0.003)
    sig += 0.25 * np.sin(2 * math.pi * 1200.0 * t) * np.exp(-t * 60.0)
    write_wav(OUT / "pop.wav", sig, peak=0.55)
    durs["pop"] = dur

    # scan
    dur = 0.42
    t = np.arange(int(dur * SR)) / SR
    f = 1250.0 + 1150.0 * (t / dur) ** 1.4
    ph = 2 * math.pi * np.cumsum(f) / SR
    sig = (np.sin(ph) + 0.3 * np.sin(ph * 2.0)) * np.sin(math.pi * t / dur) ** 0.7
    sig += 0.12 * _band_noise(dur, 1800, 6500, 21) * np.sin(math.pi * t / dur)
    write_wav(OUT / "scan.wav", sig, peak=0.45)
    durs["scan"] = dur

    # chime
    dur = 1.80
    t = np.arange(int(dur * SR)) / SR
    sig = np.zeros_like(t)
    for freq, amp, decay in [
        (659.25, 0.30, 2.1), (987.77, 0.22, 2.8), (1318.51, 0.14, 3.4),
        (1975.53, 0.08, 4.3), (2637.02, 0.04, 5.2),
    ]:
        sig += np.sin(2 * math.pi * freq * t) * amp * np.exp(-t * decay)
    sig *= np.minimum(1.0, t / 0.008) * np.minimum(1.0, (dur - t) / 0.35)
    write_wav(OUT / "chime.wav", sig, peak=0.5)
    durs["chime"] = dur

    # swell
    dur = 2.60
    t = np.arange(int(dur * SR)) / SR
    rise = np.minimum(1.0, t / 1.9) ** 2.2
    tail = np.clip((dur - t) / 0.65, 0.0, 1.0) ** 1.4
    env = rise * tail
    sig = np.zeros_like(t)
    for freq, amp in [(220.0, 0.28), (329.63, 0.22), (440.0, 0.18), (587.33, 0.13), (880.0, 0.08)]:
        sig += amp * np.sin(2 * math.pi * freq * t + 0.4 * np.sin(2 * math.pi * 4.5 * t))
    sig += 0.55 * _band_noise(dur, 600, 5200, 31)
    sig *= env
    write_wav(OUT / "swell.wav", sig, peak=0.55)
    durs["swell"] = dur

    # sparkle
    dur = 1.50
    t = np.arange(int(dur * SR)) / SR
    sig = np.zeros_like(t)
    for k in range(9):
        ts = 0.02 + k * 0.11 + rng.uniform(-0.03, 0.03)
        freq = float(rng.uniform(2200.0, 5200.0))
        loc = t - ts
        mask = loc >= 0
        seg = np.zeros_like(t)
        seg[mask] = np.sin(2 * math.pi * freq * loc[mask]) * np.exp(-loc[mask] * 12.0) * np.minimum(1.0, loc[mask] / 0.004)
        sig += seg * (0.64 ** (k % 4)) * rng.uniform(0.55, 1.0)
    sig *= np.minimum(1.0, (dur - t) / 0.2)
    write_wav(OUT / "sparkle.wav", sig, peak=0.42)
    durs["sparkle"] = dur

    # tap
    dur = 0.20
    t = np.arange(int(dur * SR)) / SR
    sig = np.sin(2 * math.pi * 320.0 * t) * np.exp(-t * 36.0) + 0.4 * np.sin(2 * math.pi * 1100.0 * t) * np.exp(-t * 75.0)
    sig *= np.minimum(1.0, t / 0.002)
    write_wav(OUT / "tap.wav", sig, peak=0.45)
    durs["tap"] = dur

    # sweep
    dur = 2.20
    t = np.arange(int(dur * SR)) / SR
    env = np.sin(math.pi * np.clip(t / dur, 0.0, 1.0)) ** 1.7
    f = 260.0 + 1100.0 * (t / dur) ** 1.6
    ph = 2 * math.pi * np.cumsum(f) / SR
    sig = (0.5 * np.sin(ph) + 0.25 * np.sin(ph * 1.5)) + 0.65 * _band_noise(dur, 450, 5200, 41)
    sig *= env
    write_wav(OUT / "sweep.wav", sig, peak=0.5)
    durs["sweep"] = dur
    return durs


# ---------------------------------------------------------------------------
# AudioPlan + captions
# ---------------------------------------------------------------------------
def build_plan(voice_cues: list[dict[str, Any]], sfx_durs: dict[str, float]) -> Path:
    cues: list[dict[str, Any]] = []
    cues.append({
        "cue_id": "music-score",
        "kind": "music",
        "path": "music.wav",
        "start_seconds": 0.0,
        "duration_seconds": round(DURATION, 3),
        "gain_db": 0.0,
        "loop": False,
    })
    cues.extend(voice_cues)
    for i, (name, start, gain) in enumerate(S.SFX_EVENTS):
        dur = sfx_durs[name]
        if start >= DURATION:
            continue
        cues.append({
            "cue_id": f"sfx-{i:03d}-{name}",
            "kind": "sfx",
            "path": f"{name}.wav",
            "start_seconds": round(float(start), 3),
            "duration_seconds": round(min(dur, DURATION - float(start)), 3),
            "gain_db": float(gain),
            "loop": False,
        })
    cues.sort(key=lambda c: (c["start_seconds"], c["cue_id"]))
    for c in cues:
        p = OUT / c["path"]
        if not p.is_file():
            raise RuntimeError(f"missing audio source {p}")
        src_dur = wav_duration(p)
        if c["duration_seconds"] > src_dur + 1e-3:
            raise RuntimeError(f"{c['cue_id']} duration {c['duration_seconds']} > source {src_dur}")
        if c["start_seconds"] + c["duration_seconds"] > DURATION + 1e-3:
            raise RuntimeError(f"{c['cue_id']} overruns timeline")
    plan = {
        "schema_version": "1.0",
        "timeline": {"duration_seconds": round(DURATION, 3), "fps": FPS, "frame_count": FRAME_COUNT},
        "cues": cues,
        "allowed_silence_windows": [],
        "voice_overlap_policy": {"mode": "allow", "max_overlap_seconds": 0.0, "allowed_pairs": []},
        "scene_voice_overlap_policies": {},
    }
    path = OUT / "audio_plan.json"
    path.write_text(json.dumps(plan, indent=2) + "\n", encoding="utf-8")
    return path


def _ts(seconds: float) -> str:
    ms = int(round(seconds * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def write_captions(captions: list[dict[str, Any]]) -> None:
    def esc(text: str) -> str:
        return text.replace("\\", "\\\\").replace("'", "\\'")

    lines = [
        "export type CaptionCue = {",
        "  readonly scene: number;",
        "  readonly start: number;",
        "  readonly end: number;",
        "  readonly text: string;",
        "};",
        "",
        "export const CAPTIONS: readonly CaptionCue[] = [",
    ]
    for c in captions:
        lines.append(
            f"  {{ scene: {c['scene']}, start: {c['start']:.3f}, end: {c['end']:.3f}, "
            f"text: '{esc(c['text'])}' }},"
        )
    lines.append("];")
    lines.append("")
    CAPTIONS_TS.write_text("\n".join(lines), encoding="utf-8")

    srt = []
    for i, c in enumerate(captions, 1):
        srt.append(f"{i}\n{_ts(c['start'])} --> {_ts(c['end'])}\n{c['text']}\n")
    CAPTIONS_SRT.write_text("\n".join(srt), encoding="utf-8")


def main() -> None:
    t0 = time.perf_counter()
    voice = build_voice()[0]
    intervals = [(p["start"], p["end"]) for p in voice["parts"]]
    build_music(intervals)
    sfx_durs = make_sfx()
    plan_path = build_plan(voice["voice"], sfx_durs)
    write_captions(voice["captions"])
    print(f"Wrote {plan_path}, {CAPTIONS_TS}, {CAPTIONS_SRT} in {time.perf_counter() - t0:.1f}s")
    print(f"voice cues={len(voice['voice'])} captions={len(voice['captions'])} sfx cues={len(S.SFX_EVENTS)}")


if __name__ == "__main__":
    main()
