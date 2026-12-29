"""Original 60 s stereo 48 kHz premaster for shoebox_projector.

Synthesizes an original warm lo-fi music bed plus synchronized foley/SFX with
numpy only (no samples, no external assets). Output is a PCM16 WAV consumed
by Stage 5 (`workflow audio --action master --input ...`).
"""

from __future__ import annotations

import json
import wave
from pathlib import Path

import numpy as np

SR = 48000
DURATION = 60.0
N = int(SR * DURATION)
OUT_DIR = Path(__file__).resolve().parent
RNG = np.random.default_rng(20261228)

mix_l = np.zeros(N, dtype=np.float64)
mix_r = np.zeros(N, dtype=np.float64)


def add(sig: np.ndarray, t0: float, gain: float = 1.0, pan: float = 0.0) -> None:
    start = int(round(t0 * SR))
    if start >= N:
        return
    end = min(N, start + len(sig))
    seg = sig[: end - start] * gain
    # constant-power pan, pan in [-1, 1]
    ang = (pan + 1.0) * 0.25 * np.pi
    mix_l[start:end] += seg * np.cos(ang)
    mix_r[start:end] += seg * np.sin(ang)


def env_ad(n: int, attack: float, decay: float) -> np.ndarray:
    t = np.arange(n) / SR
    a = np.clip(t / max(attack, 1e-5), 0.0, 1.0)
    return a * np.exp(-np.maximum(0.0, t - attack) / max(decay, 1e-4))


def tone(freq: float, dur: float, wave_kind: str = "sine") -> np.ndarray:
    n = max(1, int(dur * SR))
    t = np.arange(n) / SR
    ph = 2.0 * np.pi * freq * t
    if wave_kind == "sine":
        return np.sin(ph)
    if wave_kind == "soft_saw":
        return 0.6 * np.sin(ph) + 0.28 * np.sin(2 * ph) + 0.14 * np.sin(3 * ph) + 0.07 * np.sin(4 * ph)
    if wave_kind == "tri":
        return (2 / np.pi) * np.arcsin(np.sin(ph))
    return np.sin(ph)


def midi_hz(midi: float) -> float:
    return 440.0 * 2.0 ** ((midi - 69.0) / 12.0)


def pluck(freq: float, dur: float, bright: float = 1.0) -> np.ndarray:
    n = max(1, int(dur * SR))
    t = np.arange(n) / SR
    sig = (
        np.sin(2 * np.pi * freq * t)
        + 0.42 * bright * np.sin(2 * np.pi * 2.0 * freq * t) * np.exp(-t * 10)
        + 0.22 * bright * np.sin(2 * np.pi * 3.01 * freq * t) * np.exp(-t * 16)
        + 0.12 * bright * np.sin(2 * np.pi * 4.02 * freq * t) * np.exp(-t * 24)
    )
    att = np.clip(t / 0.006, 0.0, 1.0)
    dec = np.exp(-t * (3.2 / max(0.2, dur)))
    return sig * att * dec


def noise_burst(dur: float, decay: float = 0.08, hp: bool = False) -> np.ndarray:
    n = max(1, int(dur * SR))
    nz = RNG.standard_normal(n)
    if hp:
        nz = np.diff(nz, prepend=0.0)
    return nz * env_ad(n, 0.002, decay)


def whoosh(dur: float, f0: float, f1: float, noise_amt: float = 0.35) -> np.ndarray:
    n = max(1, int(dur * SR))
    t = np.arange(n) / SR
    u = t / dur
    freq = f0 * (f1 / f0) ** u
    phase = 2 * np.pi * np.cumsum(freq) / SR
    env = np.sin(np.pi * np.clip(u, 0, 1)) ** 1.6
    nz = RNG.standard_normal(n)
    # gentle smoothing
    nz = np.convolve(nz, np.ones(24) / 24, mode="same")
    return (0.55 * np.sin(phase) + noise_amt * nz * 2.2) * env


def play_ding(t0: float, freq: float, dur: float = 0.9, gain: float = 0.3, pan: float = 0.0) -> None:
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = (
        np.sin(2 * np.pi * freq * t) * np.exp(-t * 3.6)
        + 0.42 * np.sin(2 * np.pi * freq * 2.76 * t) * np.exp(-t * 6.5)
        + 0.22 * np.sin(2 * np.pi * freq * 5.4 * t) * np.exp(-t * 11.0)
    )
    att = np.clip(t / 0.004, 0, 1)
    add(sig * att, t0, gain, pan)


def thud(t0: float, gain: float = 0.8, pan: float = 0.0, low: float = 58.0) -> None:
    n = int(0.34 * SR)
    t = np.arange(n) / SR
    f = low + 55 * np.exp(-t * 32)
    phase = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(phase) * np.exp(-t * 11)
    click = np.diff(RNG.standard_normal(n), prepend=0) * np.exp(-t * 90) * 0.22
    add(body + click, t0, gain, pan)


def pop(t0: float, f0: float = 520.0, gain: float = 0.35, pan: float = 0.0) -> None:
    n = int(0.12 * SR)
    t = np.arange(n) / SR
    f = f0 + 380 * np.exp(-t * 60)
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = np.sin(phase) * np.exp(-t * 34) * np.clip(t / 0.003, 0, 1)
    add(sig, t0, gain, pan)


def click_at(t0: float, gain: float = 0.3, pan: float = 0.0, bright: float = 1.0) -> None:
    n = int(0.035 * SR)
    t = np.arange(n) / SR
    sig = np.sin(2 * np.pi * 1900 * bright * t) * np.exp(-t * 150) + 0.4 * np.diff(RNG.standard_normal(n), prepend=0) * np.exp(-t * 120)
    add(sig, t0, gain, pan)


def scribble(t0: float, dur: float, gain: float = 0.16, pan: float = -0.1) -> None:
    n = int(dur * SR)
    t = np.arange(n) / SR
    nz = RNG.standard_normal(n)
    nz = np.convolve(nz, np.ones(18) / 18, mode="same") - np.convolve(nz, np.ones(64) / 64, mode="same")
    mod = 0.55 + 0.45 * np.sin(2 * np.pi * 6.5 * t + 0.3)
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.6
    add(nz * mod * env, t0, gain * 2.2, pan)


def snip(t0: float, gain: float = 0.28, pan: float = -0.15, pitch: float = 1.0) -> None:
    n = int(0.08 * SR)
    t = np.arange(n) / SR
    blade = np.sin(2 * np.pi * 2600 * pitch * t) * np.exp(-t * 70) + 0.5 * np.sin(2 * np.pi * 3700 * pitch * t) * np.exp(-t * 95)
    card = np.diff(RNG.standard_normal(n), prepend=0) * np.exp(-t * 65)
    add(0.65 * blade + 0.6 * card, t0, gain, pan)


def ratchet(t0: float, dur: float, count: int, gain: float = 0.12, pan: float = 0.0) -> None:
    for i in range(count):
        k = i / max(1, count - 1)
        click_at(t0 + k * dur, gain * (0.65 + 0.35 * k), pan + 0.2 * (k - 0.5), 0.8 + 0.6 * k)


def fm_blip(t0: float, f0: float, f1: float, dur: float = 0.5, gain: float = 0.25, pan: float = 0.0) -> None:
    n = int(dur * SR)
    t = np.arange(n) / SR
    u = t / dur
    f = f0 * (f1 / f0) ** u
    phase = 2 * np.pi * np.cumsum(f) / SR
    env = np.sin(np.pi * np.clip(u, 0, 1)) ** 0.7
    add(np.sin(phase) * env, t0, gain, pan)


# ---------------------------------------------------------------------------
# 1) Original music bed: 96 BPM, 24 bars (60 s), warm F major progression
# ---------------------------------------------------------------------------
BPM = 96.0
BEAT = 60.0 / BPM  # 0.625 s
BAR = BEAT * 4     # 2.5 s
PROGRESSION = [
    (41, [65, 69, 72, 76]),  # Fmaj7
    (45, [64, 67, 72, 76]),  # Am7 (E G C E -> A C E G re-voiced: 57+7=64 E, 67 G, 72 C, 76 E)
    (50, [62, 65, 69, 72]),  # Dm7 (D F A C)
    (46, [65, 69, 70, 74]),  # Bbmaj7 (F A Bb D voiced)
]

# soft pad + bass + arpeggio + light percussion
for bar in range(24):
    bar_t = bar * BAR
    root, notes = PROGRESSION[bar % 4]
    section = "intro" if bar < 4 else "build" if bar < 12 else "science" if bar < 18 else "finale"
    pad_gain = {"intro": 0.10, "build": 0.13, "science": 0.11, "finale": 0.15}[section]
    # pad: slow attack sustained chord
    pad_len = BAR + 0.7
    n = int(pad_len * SR)
    t = np.arange(n) / SR
    pad = np.zeros(n)
    for k, m in enumerate(notes):
        f = midi_hz(m)
        det = 1.0 + (k - 1.5) * 0.0016
        pad += np.sin(2 * np.pi * f * det * t + k * 0.7) * 0.5
        pad += 0.2 * np.sin(2 * np.pi * f * 2 * det * t + 0.2 * k)
    env = np.clip(t / 0.55, 0, 1) * np.clip((pad_len - t) / 0.8, 0, 1)
    # stereo spread via slight detune L/R
    pad_l = np.concatenate([np.zeros(int(0.0 * SR)), pad[: n]])
    add(pad_l * env, bar_t, pad_gain * 0.5, -0.35)
    # delayed detuned copy right
    pad_r = np.roll(pad_l, int(0.013 * SR)) * env
    add(pad_r, bar_t, pad_gain * 0.48, 0.35)

    # bass: root on beats 1 & 3 (+ pickup 4-and later)
    bass_f = midi_hz(root - 12) if root - 12 >= 28 else midi_hz(root)
    for b in ([0, 2] if section != "science" else [0, 1.5, 2.5]):
        bn = int(0.55 * SR)
        bt = np.arange(bn) / SR
        bsig = np.sin(2 * np.pi * bass_f * bt) + 0.25 * np.sin(2 * np.pi * 2 * bass_f * bt)
        benv = np.clip(bt / 0.015, 0, 1) * np.exp(-bt * 3.8)
        add(bsig * benv, bar_t + b * BEAT, 0.19 if section != "intro" else 0.12, 0.0)

    # arpeggio: eighth notes, pattern of chord tones
    if section == "intro":
        arp_steps = [0, 2, 3, 1] if bar >= 2 else []
        step_gain = 0.11
    elif section == "science":
        arp_steps = [0, 1, 2, 3, 2, 1, 2, 3]
        step_gain = 0.13
    else:
        arp_steps = [0, 2, 1, 3, 2, 1, 3, 2]
        step_gain = 0.14 if section == "build" else 0.17
    for i, idx in enumerate(arp_steps):
        note = notes[idx % len(notes)] + (12 if (i % 4 == 3 and bar % 2 == 1) else 0)
        t0 = bar_t + i * BEAT * 0.5
        p1 = pluck(midi_hz(note), 0.62, 0.9)
        p2 = pluck(midi_hz(note + 12), 0.62, 0.5)
        sig = p1 + 0.35 * p2
        add(sig, t0, step_gain * 0.55, 0.55 * (1 if i % 2 == 0 else -1))

    # sparse bell motif every 2 bars
    if bar % 2 == 1 and bar >= 2:
        motif = [notes[3] + 12, notes[2] + 12, notes[1] + 12]
        for j, m in enumerate(motif):
            play_ding(bar_t + (j * 1.15 + 0.6) * BEAT, midi_hz(m), 1.2, 0.055, (-1) ** j * 0.25)

    # light percussion
    if section in ("build", "finale") or (section == "science" and bar % 2 == 0):
        for b in range(4):
            if b in (0, 2):
                # soft kick
                kn = int(0.25 * SR)
                kt = np.arange(kn) / SR
                kf = 44 + 85 * np.exp(-kt * 34)
                kp = 2 * np.pi * np.cumsum(kf) / SR
                ksig = np.sin(kp) * np.exp(-kt * 16) * np.clip(kt / 0.002, 0, 1)
                add(ksig, bar_t + b * BEAT, 0.18 if section != "science" else 0.11, 0.0)
            if b in (1, 3):
                # soft rim
                add(noise_burst(0.09, 0.035, hp=True), bar_t + b * BEAT, 0.055 if section != "science" else 0.03, 0.18)
            # shaker
            sh = noise_burst(0.06, 0.018, hp=True)
            add(sh, bar_t + b * BEAT + BEAT * 0.5, 0.035 if section != "science" else 0.028, -0.2)
    if section == "finale":
        # gentle tambourine 16ths lift
        for i in range(16):
            add(noise_burst(0.04, 0.012, hp=True), bar_t + i * BEAT * 0.25, 0.018, 0.3 * (1 if i % 2 else -1))

# Ambient room tone throughout (very quiet) for glue
room_n = N
room_l = RNG.standard_normal(room_n)
room_l = np.convolve(room_l, np.ones(180) / 180, mode="same")
room_r = np.convolve(RNG.standard_normal(room_n), np.ones(180) / 180, mode="same")
fade = np.ones(room_n)
fade[: int(0.8 * SR)] = np.linspace(0, 1, int(0.8 * SR))
fade[-int(1.0 * SR):] = np.linspace(1, 0, int(1.0 * SR))
mix_l += room_l * 0.035 * fade
mix_r += room_r * 0.035 * fade

# ---------------------------------------------------------------------------
# 2) Synchronized foley / SFX (timings aligned to 28 shots @ 30 fps)
# ---------------------------------------------------------------------------
# Shot 1 (0.00-1.67): phone rocket launch tiny whoosh
add(whoosh(0.95, 180, 720, 0.5), 0.35, 0.16, -0.2)
play_ding(1.2, midi_hz(84), 0.6, 0.08, 0.3)

# Shot 2 (1.67-3.33): squint blip
fm_blip(2.05, 520, 300, 0.26, 0.12, 0.1)
pop(2.72, 440, 0.14, 0.15)

# Shot 3 (3.33-5.00): idea bulb chime
play_ding(3.68, midi_hz(77), 1.0, 0.2, -0.2)
play_ding(3.86, midi_hz(81), 1.0, 0.17, 0.1)
play_ding(4.04, midi_hz(84), 1.2, 0.2, 0.3)

# Shot 4 (5.00-6.67): shoebox lands on bench at ~5.70
pop(5.16, 300, 0.1, 0.0)
thud(5.69, 0.72, 0.0, 62.0)
add(noise_burst(0.16, 0.05), 5.69, 0.12, 0.15)

# Shot 5 (6.67-8.33): five items drop into place
for i, (tt, f) in enumerate([(6.82, 420), (6.94, 520), (7.06, 360), (7.18, 600), (7.30, 470)]):
    pop(tt, f, 0.13, -0.45 + i * 0.22)
    add(noise_burst(0.05, 0.02), tt, 0.045, -0.45 + i * 0.22)
play_ding(7.66, midi_hz(79), 0.7, 0.1, 0.2)

# Shot 6 (8.33-10.00): cardboard lay + overhead hands
add(whoosh(0.5, 240, 420, 0.7), 8.55, 0.11, 0.0)
click_at(9.16, 0.14, -0.25, 0.8)
click_at(9.34, 0.14, 0.25, 0.9)
add(noise_burst(0.22, 0.09), 9.5, 0.08, 0.0)

# Shot 7 (10.00-12.00): magnifier placed + start trace
click_at(10.36, 0.16, -0.1, 1.2)
add(noise_burst(0.28, 0.09), 10.86, 0.09, -0.15)
scribble(11.16, 25 / 30, 0.16, -0.1)

# Shot 8 (12.00-14.13): pencil traces circle
scribble(12.12, 1.6, 0.17, -0.05)
pop(13.95, 560, 0.12, 0.05)

# Shot 9 (14.13-16.40): scissors cut opening
for k in range(6):
    snip(14.42 + k * 0.25, 0.2, -0.15, 0.92 + 0.06 * (k % 3))
add(whoosh(0.35, 600, 260, 0.3), 15.82, 0.08, 0.1)
thud(16.08, 0.2, 0.25, 95.0)

# Shot 10 (16.40-18.53): lens seats with soft clink
add(whoosh(0.32, 900, 420, 0.2), 16.55, 0.08, 0.1)
play_ding(17.43, midi_hz(88), 0.75, 0.2, -0.1)
click_at(17.43, 0.2, -0.05, 1.4)

# Shot 11 (18.53-20.73): tape wrap strips
for k in range(4):
    add(noise_burst(0.2, 0.07, hp=True), 18.8 + k * 0.42, 0.075, 0.1 - 0.1 * k)
    click_at(18.98 + k * 0.42, 0.1, -0.1 + 0.08 * k, 0.9)
play_ding(20.34, midi_hz(81), 0.7, 0.12, 0.15)

# Shot 12 (20.73-22.87): fold stand creases
for k, tt in enumerate([21.12, 21.56, 21.96, 22.3]):
    add(noise_burst(0.16, 0.07), tt, 0.11, -0.1 + 0.07 * k)
    click_at(tt, 0.1, 0.0, 0.8 + 0.1 * k)
pop(22.54, 420, 0.16, 0.1)

# Shot 13 (22.87-25.00): phone slides in, screen-on chime
add(whoosh(0.45, 320, 880, 0.25), 23.1, 0.11, 0.1)
click_at(24.06, 0.2, 0.0, 1.1)
play_ding(24.2, midi_hz(72), 0.8, 0.14, 0.0)
play_ding(24.36, midi_hz(79), 0.9, 0.13, 0.15)

# Shot 14 (25.00-27.17): curtain swish + room dim
add(whoosh(1.2, 150, 420, 0.85), 25.18, 0.14, 0.35)
add(noise_burst(0.3, 0.11), 26.62, 0.08, 0.3)

# Shot 15 (27.17-29.50): lamp click off, projector hum/blurry test
click_at(27.45, 0.3, -0.3, 0.7)
thud(27.46, 0.2, -0.3, 90.0)
fm_blip(28.02, 220, 440, 0.33, 0.13, 0.0)
play_ding(28.42, midi_hz(74), 0.9, 0.08, 0.1)
# projector fan hum fade-in under test shots (to ~34s)
hum_n = int(6.6 * SR)
ht = np.arange(hum_n) / SR
hum = (np.sin(2 * np.pi * 60 * ht) + 0.35 * np.sin(2 * np.pi * 120 * ht) + 0.16 * np.sin(2 * np.pi * 180 * ht))
hum_env = np.clip(ht / 0.5, 0, 1) * np.clip((6.6 - ht) / 0.8, 0, 1)
add(hum * hum_env, 27.4, 0.045, 0.0)

# Shot 16 (29.50-31.83): slider ratchet + rising sharp ding
ratchet(29.78, 1.2, 14, 0.1, 0.1)
fm_blip(30.2, 330, 660, 1.05, 0.09, 0.0)
play_ding(31.32, midi_hz(84), 1.0, 0.17, 0.0)
play_ding(31.46, midi_hz(88), 0.8, 0.12, 0.2)

# Shot 17 (31.83-34.00): upside-down reveal sting
fm_blip(32.1, 520, 240, 0.42, 0.17, -0.1)
play_ding(32.62, midi_hz(70), 0.8, 0.12, -0.2)
play_ding(32.76, midi_hz(65), 0.9, 0.13, 0.2)
pop(33.12, 380, 0.12, 0.0)

# Shot 18 (34.00-36.33): optics lab arrival
add(whoosh(0.55, 180, 520, 0.6), 34.08, 0.12, 0.0)
play_ding(34.36, midi_hz(76), 1.0, 0.12, -0.2)
play_ding(34.54, midi_hz(83), 1.0, 0.11, 0.2)

# Shot 19 (36.33-38.67): two top rays
fm_blip(36.52, 260, 760, 0.55, 0.12, -0.15)
fm_blip(37.12, 320, 920, 0.55, 0.12, 0.2)
play_ding(37.74, midi_hz(81), 0.75, 0.15, 0.08)

# Shot 20 (38.67-41.00): bottom rays + image reveal
fm_blip(38.78, 300, 880, 0.45, 0.11, -0.2)
fm_blip(39.08, 360, 1040, 0.45, 0.11, 0.2)
play_ding(39.5, midi_hz(77), 1.1, 0.16, -0.1)
play_ding(39.66, midi_hz(84), 1.1, 0.17, 0.15)
play_ding(39.82, midi_hz(89), 1.2, 0.14, 0.0)

# Shot 21 (41.00-43.33): focus sweep ratchet + sharp lock
ratchet(41.12, 1.42, 18, 0.085, 0.0)
fm_blip(41.45, 620, 300, 0.95, 0.07, 0.0)
play_ding(42.56, midi_hz(86), 1.0, 0.18, 0.05)
play_ding(42.72, midi_hz(81), 0.9, 0.12, -0.15)

# Shot 22 (43.33-45.67): lens closeup shimmer + focal ping
add(whoosh(1.1, 420, 880, 0.5), 43.5, 0.09, 0.0)
play_ding(44.56, midi_hz(88), 1.1, 0.18, 0.0)
play_ding(44.74, midi_hz(95), 0.9, 0.1, 0.2)

# Shot 23 (45.67-48.00): recap reveal chord
for i, m in enumerate([72, 76, 79, 84]):
    play_ding(46.02 + i * 0.09, midi_hz(m), 1.3, 0.12, -0.3 + i * 0.2)
pop(46.72, 560, 0.1, 0.1)

# Shot 24 (48.00-50.33): rotation lock
fm_blip(48.42, 300, 320, 0.25, 0.08, -0.1)
click_at(49.02, 0.28, 0.05, 1.25)
play_ding(49.06, midi_hz(83), 0.75, 0.15, 0.1)

# Shot 25 (50.33-52.67): phone rotate 180 + upright ding
add(whoosh(1.1, 520, 260, 0.45), 50.5, 0.14, -0.1)
ratchet(50.62, 0.95, 8, 0.06, 0.0)
play_ding(52.06, midi_hz(79), 1.0, 0.15, 0.0)
play_ding(52.2, midi_hz(86), 1.1, 0.17, 0.15)

# Shot 26 (52.67-55.00): focus ratchet + success chord
ratchet(52.92, 0.85, 10, 0.075, 0.0)
for i, m in enumerate([72, 79, 84, 88]):
    play_ding(54.14 + i * 0.055, midi_hz(m), 1.4, 0.15, -0.25 + i * 0.17)

# Shot 27 (55.00-57.50): popcorn pops + rocket launch
for k, tt in enumerate([55.18, 55.36, 55.5, 55.66, 55.84, 56.0, 56.16, 56.34, 56.5, 56.68, 56.86, 57.02]):
    pop(tt, 620 + 180 * ((k * 7) % 5) / 4, 0.14, 0.35 + 0.25 * ((k % 3) - 1))
    add(noise_burst(0.05, 0.018), tt + 0.01, 0.05, 0.4)
add(whoosh(1.3, 180, 900, 0.55), 55.9, 0.14, 0.0)

# Shot 28 (57.50-60.00): final logo resolve
for i, m in enumerate([65, 72, 77, 81, 84]):
    play_ding(57.62 + i * 0.1, midi_hz(m), 1.8, 0.14, -0.3 + i * 0.15)
add(whoosh(0.9, 600, 220, 0.35), 58.2, 0.07, 0.0)
play_ding(59.05, midi_hz(89), 1.2, 0.09, 0.2)

# gentle fade-out at very end (last 0.35 s) to avoid clicks
fade_n = int(0.35 * SR)
tail = np.linspace(1.0, 0.0, fade_n)
mix_l[-fade_n:] *= tail
mix_r[-fade_n:] *= tail
# avoid any DC
mix_l -= np.mean(mix_l)
mix_r -= np.mean(mix_r)

# soft saturation + safety normalization (Stage 5 masters to -16 LUFS / -1 dBTP)
stereo = np.stack([mix_l, mix_r], axis=1)
# normalize to modest headroom (-3 dBFS peak) before Stage 5 loudnorm
peak = float(np.max(np.abs(stereo)))
if peak > 0:
    stereo = stereo / peak * 0.70
# gentle soft-knee tanh to keep transients polite
stereo = np.tanh(stereo * 1.15) / np.tanh(1.15) * 0.70
peak2 = float(np.max(np.abs(stereo)))
stereo = stereo / max(peak2, 1e-9) * 0.70

rms = float(np.sqrt(np.mean(stereo ** 2)))
pcm = np.clip(stereo * 32767.0, -32768, 32767).astype(np.int16)
out_path = OUT_DIR / "premaster.wav"
with wave.open(str(out_path), "wb") as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    wf.writeframes(pcm.tobytes())

cues = {
    "sample_rate": SR,
    "channels": 2,
    "duration_seconds": DURATION,
    "premaster_peak_dbfs": round(20 * np.log10(max(np.max(np.abs(pcm.astype(np.float64) / 32767.0)), 1e-9)), 2),
    "premaster_rms_dbfs": round(20 * np.log10(max(rms, 1e-9)), 2),
    "notes": "Original synthesized lo-fi music bed (96 BPM, F major) + foley aligned to the 28 shots.",
}
(OUT_DIR / "premaster-info.json").write_text(json.dumps(cues, indent=2) + "\n", encoding="utf-8")
print(f"Wrote {out_path} ({len(pcm)} samples, {len(pcm)/SR:.2f}s), peak {cues['premaster_peak_dbfs']} dBFS, rms {cues['premaster_rms_dbfs']} dBFS")
