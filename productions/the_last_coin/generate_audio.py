"""Generate original THE LAST COIN sound effects and Stage 5 AudioPlan.

No external samples, no copyrighted music, no network calls. Every effect is
synthesized locally with numpy and synchronized to the 300-frame timeline.
"""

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
DURATION = 10.0


def write_wav(path: Path, signal: np.ndarray, *, peak: float | None = None) -> Path:
    data = np.asarray(signal, dtype=np.float64)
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


def tvec(duration: float) -> np.ndarray:
    return np.arange(max(1, int(duration * SR))) / SR


def filtered_noise(
    duration: float,
    *,
    low: float | None,
    high: float | None,
    seed: int,
    amp: float = 1.0,
    modulation: float = 0.0,
) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = max(1, int(duration * SR))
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
            filtered *= 1.0 - modulation * (0.5 + 0.5 * np.sin(2 * math.pi * 0.23 * t + seed))
        channels.append(filtered * amp)
    return np.stack(channels, axis=1)


def make_ambience() -> None:
    dur = DURATION
    n = int(dur * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(101)
    base = filtered_noise(dur, low=40, high=520, seed=103, amp=0.45, modulation=0.22)
    air = filtered_noise(dur, low=900, high=4800, seed=109, amp=0.14, modulation=0.15)
    # distant traffic swell (very soft, slow)
    swell = 0.55 + 0.35 * np.sin(2 * math.pi * 0.09 * t + 0.4)
    distant = filtered_noise(dur, low=120, high=900, seed=113, amp=0.14, modulation=0.0) * swell[:, None]
    # subtle faraway electrical hum from the street
    hum = (np.sin(2 * math.pi * 50.0 * t) * 0.02 + np.sin(2 * math.pi * 100.0 * t) * 0.012)[:, None]
    mix = base + air + distant + hum
    write_wav(OUT / "night_ambience.wav", mix, peak=0.24)


def make_machine_hum() -> None:
    dur = DURATION
    t = tvec(dur)
    hum = np.sin(2 * math.pi * 120.0 * t) * 0.35 + np.sin(2 * math.pi * 240.0 * t) * 0.12
    hum += np.sin(2 * math.pi * 60.0 * t) * 0.22
    buzz = filtered_noise(dur, low=300, high=1400, seed=127, amp=0.09, modulation=0.2)[:, 0]
    flick = 1.0 + 0.05 * np.sin(2 * math.pi * 3.1 * t)
    sig = (hum * 0.35 + buzz) * flick
    sig *= np.minimum(1.0, t / 0.35) * np.minimum(1.0, (dur - t) / 0.4)
    write_wav(OUT / "machine_hum.wav", sig, peak=0.1)


def make_coin_move() -> None:
    dur = 0.42
    t = tvec(dur)
    cloth = filtered_noise(dur, low=300, high=2600, seed=131, amp=0.6, modulation=0.4)[:, 0]
    cloth *= np.minimum(1.0, t / 0.03) * np.exp(-t * 11.0)
    ping = (
        np.sin(2 * math.pi * 3150.0 * t) * 0.4
        + np.sin(2 * math.pi * 4780.0 * t) * 0.22
        + np.sin(2 * math.pi * 6920.0 * t) * 0.1
    ) * np.exp(-t * 26.0) * np.minimum(1.0, t / 0.004)
    sig = cloth * 0.55 + ping * 0.6
    write_wav(OUT / "coin_move.wav", sig, peak=0.32)


def make_coin_clink() -> None:
    dur = 0.55
    t = tvec(dur)
    sig = np.zeros_like(t)
    for freq, amp, decay in [(2860.0, 0.5, 14.0), (4310.0, 0.3, 18.0), (6210.0, 0.16, 22.0)]:
        sig += np.sin(2 * math.pi * freq * t) * amp * np.exp(-t * decay)
    sig += filtered_noise(dur, low=1800, high=9000, seed=137, amp=0.25)[:, 0] * np.exp(-t * 45.0)
    sig *= np.minimum(1.0, t / 0.003)
    write_wav(OUT / "coin_clink.wav", sig, peak=0.36)


def make_coin_insert() -> None:
    dur = 0.9
    t = tvec(dur)
    slide = filtered_noise(dur, low=1400, high=7000, seed=139, amp=0.3)[:, 0]
    slide *= np.minimum(1.0, t / 0.04) * np.exp(-t * 8.0)
    clunk_t = np.maximum(0.0, t - 0.22)
    clunk = (
        np.sin(2 * math.pi * 185.0 * clunk_t) * 0.65
        + np.sin(2 * math.pi * 370.0 * clunk_t) * 0.22
        + np.sin(2 * math.pi * 920.0 * clunk_t) * 0.12
    ) * np.exp(-clunk_t * 18.0) * (t >= 0.22)
    metal = (
        np.sin(2 * math.pi * 2400.0 * clunk_t) * 0.22
        + np.sin(2 * math.pi * 3800.0 * clunk_t) * 0.12
    ) * np.exp(-clunk_t * 30.0) * (t >= 0.22)
    sig = slide * 0.5 + clunk + metal
    write_wav(OUT / "coin_insert.wav", sig, peak=0.42)


def make_button_click() -> None:
    dur = 0.26
    t = tvec(dur)
    click = (
        np.sin(2 * math.pi * 640.0 * t) * 0.55
        + np.sin(2 * math.pi * 1280.0 * t) * 0.25
    ) * np.exp(-t * 70.0)
    snap = filtered_noise(dur, low=1200, high=7000, seed=149, amp=0.6)[:, 0] * np.exp(-t * 95.0)
    thock = np.sin(2 * math.pi * 165.0 * t) * 0.45 * np.exp(-t * 32.0)
    sig = click + snap * 0.55 + thock
    write_wav(OUT / "button_click.wav", sig, peak=0.44)


def make_button_beep() -> None:
    dur = 0.32
    t = tvec(dur)
    env = np.minimum(1.0, t / 0.015) * np.minimum(1.0, (dur - t) / 0.05)
    env *= np.exp(-np.maximum(0.0, t - 0.08) * 5.0)
    sig = (np.sin(2 * math.pi * 880.0 * t) * 0.4 + np.sin(2 * math.pi * 1320.0 * t) * 0.18) * env
    write_wav(OUT / "button_beep.wav", sig, peak=0.22)


def make_dispenser_motor() -> None:
    dur = 1.05
    t = tvec(dur)
    # motor whirr with ratchet ticks
    whirr_freq = 88.0 + 22.0 * np.minimum(1.0, t / 0.5)
    whirr = np.sin(2 * math.pi * np.cumsum(whirr_freq) / SR) * 0.35
    whirr += np.sin(2 * math.pi * np.cumsum(whirr_freq * 2.0) / SR) * 0.12
    whirr += filtered_noise(dur, low=200, high=1800, seed=157, amp=0.35)[:, 0]
    env = np.minimum(1.0, t / 0.08) * np.minimum(1.0, (dur - t) / 0.18)
    ratchet = np.zeros_like(t)
    for start in np.arange(0.04, 0.92, 0.085):
        idx = int(start * SR)
        seg = np.arange(len(t) - idx) / SR
        ratchet[idx:] += (
            np.sin(2 * math.pi * 1900.0 * seg) * 0.35 + np.sin(2 * math.pi * 3300.0 * seg) * 0.12
        ) * np.exp(-seg * 95.0)
    sig = whirr * env * 0.75 + ratchet * 0.55
    write_wav(OUT / "dispenser_motor.wav", sig, peak=0.36)


def make_can_stuck() -> None:
    dur = 0.5
    t = tvec(dur)
    sig = (
        np.sin(2 * math.pi * 310.0 * t) * 0.4
        + np.sin(2 * math.pi * 1480.0 * t) * 0.26
        + np.sin(2 * math.pi * 2650.0 * t) * 0.14
    ) * np.exp(-t * 24.0)
    sig += filtered_noise(dur, low=700, high=5000, seed=163, amp=0.25)[:, 0] * np.exp(-t * 40.0)
    sig *= np.minimum(1.0, t / 0.004)
    write_wav(OUT / "can_stuck.wav", sig, peak=0.38)


def make_shake_thump() -> None:
    dur = 0.42
    t = tvec(dur)
    thump = np.sin(2 * math.pi * 72.0 * t) * np.exp(-t * 16.0)
    body = (
        np.sin(2 * math.pi * 420.0 * t) * 0.25
        + np.sin(2 * math.pi * 760.0 * t) * 0.14
        + np.sin(2 * math.pi * 1290.0 * t) * 0.08
    ) * np.exp(-t * 22.0)
    rattle = filtered_noise(dur, low=800, high=6000, seed=167, amp=0.4)[:, 0] * np.exp(-t * 28.0)
    sig = thump * 0.8 + body + rattle * 0.4
    sig *= np.minimum(1.0, t / 0.005)
    write_wav(OUT / "shake_thump.wav", sig, peak=0.46)


def make_machine_rattle() -> None:
    dur = 1.35
    t = tvec(dur)
    rattle = np.zeros_like(t)
    rng = np.random.default_rng(173)
    for index in range(18):
        start = 0.02 + index * 0.071 + rng.uniform(-0.01, 0.01)
        idx = max(0, int(start * SR))
        seg = np.arange(len(t) - idx) / SR
        amp = 0.22 + rng.uniform(0.0, 0.16)
        f1 = 900.0 + rng.uniform(0.0, 900.0)
        rattle[idx:] += (
            np.sin(2 * math.pi * f1 * seg) * 0.5 + np.sin(2 * math.pi * f1 * 1.73 * seg) * 0.22
        ) * np.exp(-seg * 46.0) * amp
    env = np.minimum(1.0, t / 0.05) * np.minimum(1.0, (dur - t) / 0.12)
    noise = filtered_noise(dur, low=500, high=4500, seed=179, amp=0.15, modulation=0.5)[:, 0]
    sig = (rattle + noise) * env
    write_wav(OUT / "machine_rattle.wav", sig, peak=0.32)


def make_footstep() -> None:
    dur = 0.36
    t = tvec(dur)
    thud = np.sin(2 * math.pi * 85.0 * t) * np.exp(-t * 28.0)
    scuff = filtered_noise(dur, low=180, high=1800, seed=181, amp=0.5)[:, 0] * np.exp(-t * 18.0)
    sig = (thud * 0.7 + scuff * 0.35) * np.minimum(1.0, t / 0.006) * np.minimum(1.0, (dur - t) / 0.06)
    write_wav(OUT / "footstep.wav", sig, peak=0.32)


def make_sigh() -> None:
    dur = 0.72
    t = tvec(dur)
    air = filtered_noise(dur, low=450, high=2400, seed=191, amp=0.6, modulation=0.3)[:, 0]
    env = np.minimum(1.0, t / 0.15) * np.exp(-np.maximum(0.0, t - 0.12) * 4.5) * np.minimum(1.0, (dur - t) / 0.15)
    # soft descending breathy tone
    tone = np.sin(2 * math.pi * (260.0 - 70.0 * np.minimum(1.0, t / 0.6)) * t) * 0.16
    sig = (air * 0.55 + tone) * env
    write_wav(OUT / "sigh.wav", sig, peak=0.2)


def make_can_tray_drop() -> None:
    dur = 1.15
    t = tvec(dur)
    sig = np.zeros_like(t)

    def hit(at: float, amp: float, decay: float = 18.0) -> None:
        seg_t = np.maximum(0.0, t - at)
        gate = (t >= at).astype(np.float64)
        body = (
            np.sin(2 * math.pi * 148.0 * seg_t) * 0.5
            + np.sin(2 * math.pi * 296.0 * seg_t) * 0.25
            + np.sin(2 * math.pi * 640.0 * seg_t) * 0.16
            + np.sin(2 * math.pi * 1850.0 * seg_t) * 0.11
        ) * np.exp(-seg_t * decay) * gate
        sig[:] += body * amp

    hit(0.0, 1.0, 14.0)
    hit(0.17, 0.42, 22.0)
    hit(0.30, 0.2, 28.0)
    scrape = filtered_noise(dur, low=1000, high=6000, seed=193, amp=0.25)[:, 0]
    scrape *= np.minimum(1.0, t / 0.02) * np.exp(-t * 9.0)
    sig += scrape * 0.35
    write_wav(OUT / "can_tray_drop.wav", sig, peak=0.46)


def make_can_grab() -> None:
    dur = 0.38
    t = tvec(dur)
    scrape = filtered_noise(dur, low=1200, high=6500, seed=197, amp=0.5)[:, 0]
    scrape *= np.minimum(1.0, t / 0.02) * np.exp(-t * 16.0)
    ping = (np.sin(2 * math.pi * 1720.0 * t) * 0.28 + np.sin(2 * math.pi * 2910.0 * t) * 0.14) * np.exp(-t * 30.0)
    sig = scrape * 0.5 + ping
    write_wav(OUT / "can_grab.wav", sig, peak=0.3)


def make_can_fall_pavement() -> None:
    dur = 0.68
    t = tvec(dur)
    sig = np.zeros_like(t)

    def hit(at: float, amp: float, decay: float, freq: float) -> None:
        seg_t = np.maximum(0.0, t - at)
        gate = (t >= at).astype(np.float64)
        body = (
            np.sin(2 * math.pi * freq * seg_t) * 0.45
            + np.sin(2 * math.pi * freq * 2.07 * seg_t) * 0.24
            + np.sin(2 * math.pi * freq * 4.6 * seg_t) * 0.15
        ) * np.exp(-seg_t * decay) * gate
        sig[:] += body * amp

    # hard pavement impact with two smaller bounces
    hit(0.0, 1.0, 22.0, 165.0)
    hit(0.13, 0.42, 28.0, 190.0)
    hit(0.25, 0.2, 34.0, 220.0)
    scrape = filtered_noise(dur, low=900, high=6500, seed=211, amp=0.3)[:, 0]
    scrape *= np.minimum(1.0, t / 0.01) * np.exp(-t * 9.0)
    sig += scrape * 0.35
    write_wav(OUT / "can_fall_pavement.wav", sig, peak=0.48)


def make_can_roll() -> None:
    dur = 0.72
    t = tvec(dur)
    # metallic rolling: pulsed rumble + high metallic shimmer, decelerating slightly
    pulse_rate = 18.0 - 4.0 * (t / dur)
    phase = 2 * math.pi * np.cumsum(pulse_rate) / SR
    rumble = (0.5 + 0.5 * np.sin(phase)) * filtered_noise(dur, low=180, high=1800, seed=223, amp=0.4, modulation=0.0)[:, 0]
    shimmer = (np.sin(2 * math.pi * 1460.0 * t) * 0.16 + np.sin(2 * math.pi * 2430.0 * t) * 0.1) * (0.5 + 0.5 * np.sin(phase * 1.5))
    env = np.minimum(1.0, t / 0.04) * np.minimum(1.0, (dur - t) / 0.08)
    sig = (rumble * 0.5 + shimmer) * env
    write_wav(OUT / "can_roll.wav", sig, peak=0.28)


def make_drain_swallow() -> None:
    dur = 0.35
    t = tvec(dur)
    # hollow metallic drop + short water gulp/echo
    ping = (
        np.sin(2 * math.pi * 620.0 * t) * 0.35
        + np.sin(2 * math.pi * 980.0 * t) * 0.25
        + np.sin(2 * math.pi * 1870.0 * t) * 0.12
    ) * np.exp(-t * 13.0)
    gulp = filtered_noise(dur, low=120, high=900, seed=227, amp=0.5)[:, 0]
    gulp_env = np.minimum(1.0, np.maximum(0.0, t - 0.06) / 0.05) * np.exp(-np.maximum(0.0, t - 0.1) * 8.0) * (t >= 0.06)
    glug = np.sin(2 * math.pi * (170.0 - 80.0 * np.minimum(1.0, t / 0.3)) * t) * 0.28 * (t >= 0.06)
    echo = np.sin(2 * math.pi * 310.0 * np.maximum(0.0, t - 0.13)) * 0.15 * np.exp(-np.maximum(0.0, t - 0.13) * 12.0) * (t >= 0.13)
    sig = ping * 0.7 + (gulp * 0.35 + glug) * gulp_env + echo
    write_wav(OUT / "drain_swallow.wav", sig, peak=0.4)


def make_comedic_sting() -> None:
    dur = 0.27
    t = tvec(dur)
    # original tiny descending two-note "welp" bass cue
    freq = 196.0 * np.power(0.72, np.minimum(1.0, t / 0.2))
    phase = 2 * math.pi * np.cumsum(freq) / SR
    tone = np.sin(phase) * 0.6 + np.sin(2 * phase) * 0.2 + np.sin(3 * phase) * 0.08
    env = np.minimum(1.0, t / 0.02) * np.exp(-np.maximum(0.0, t - 0.08) * 6.0) * np.minimum(1.0, (dur - t) / 0.04)
    write_wav(OUT / "comedic_sting.wav", tone * env, peak=0.22)


def build_plan() -> Path:
    cues: list[dict[str, Any]] = []

    def cue(cid: str, kind: str, filename: str, start: float, duration: float, gain: float) -> None:
        cues.append(
            {
                "cue_id": cid,
                "kind": kind,
                "path": filename,
                "start_seconds": round(start, 3),
                "duration_seconds": round(duration, 3),
                "gain_db": gain,
                "loop": False,
            }
        )

    cue("night-ambience", "sfx", "night_ambience.wav", 0.0, 10.0, -9.0)
    cue("machine-hum", "sfx", "machine_hum.wav", 0.0, 10.0, -15.0)

    # Shot 2: pocket, coin discovery
    cue("coin-pocket-00", "sfx", "coin_move.wav", 1.86, 0.42, -8.0)
    cue("coin-clink-00", "sfx", "coin_clink.wav", 1.98, 0.55, -8.0)
    cue("coin-clink-01", "sfx", "coin_clink.wav", 2.20, 0.40, -12.0)

    # Shot 3: coin insertion at 3.17s, button click at 3.733s
    cue("coin-insert", "sfx", "coin_insert.wav", 3.15, 0.9, -5.0)
    cue("coin-slot-clink", "sfx", "coin_clink.wav", 3.14, 0.35, -12.0)
    cue("button-click", "sfx", "button_click.wav", 3.73, 0.26, -4.0)
    cue("button-beep", "sfx", "button_beep.wav", 3.76, 0.32, -11.0)

    # Shot 4: dispenser rotates 4.07-4.9s, can jams at 4.78s
    cue("dispenser-motor", "sfx", "dispenser_motor.wav", 4.05, 1.05, -6.0)
    cue("can-stuck", "sfx", "can_stuck.wav", 4.78, 0.5, -5.0)

    # Shot 5: shake the machine 5.5-7.0s, thumps aligned to rock peaks
    cue("machine-rattle", "sfx", "machine_rattle.wav", 5.66, 1.35, -7.0)
    for index, start in enumerate([5.72, 5.88, 6.32, 6.48, 6.84]):
        cue(f"shake-thump-{index:02d}", "sfx", "shake_thump.wav", start, 0.42, -6.0)

    # Shot 6: step back, sigh, comedic pause
    cue("footstep-00", "sfx", "footstep.wav", 7.18, 0.36, -10.0)
    cue("footstep-01", "sfx", "footstep.wav", 7.42, 0.36, -11.0)
    cue("sigh", "sfx", "sigh.wav", 7.58, 0.72, -13.0)

    # Shot 7: can drops into tray at 8.2s, grabbed at 8.62s
    cue("can-tray-drop", "sfx", "can_tray_drop.wav", 8.16, 1.15, -4.0)
    cue("can-grab", "sfx", "can_grab.wav", 8.60, 0.38, -9.0)

    # Shot 8: slips at 9.07s, pavement impact at 9.33s, rolls, drain at 9.67s
    cue("can-slip", "sfx", "coin_clink.wav", 9.07, 0.55, -16.0)
    cue("can-pavement", "sfx", "can_fall_pavement.wav", 9.31, 0.68, -4.0)
    cue("can-roll", "sfx", "can_roll.wav", 9.43, 0.28, -7.0)
    cue("drain-swallow", "sfx", "drain_swallow.wav", 9.65, 0.35, -4.0)
    cue("comedic-sting", "sfx", "comedic_sting.wav", 9.73, 0.27, -10.0)

    cues.sort(key=lambda item: (item["start_seconds"], item["cue_id"]))
    for item in cues:
        if item["start_seconds"] + item["duration_seconds"] > DURATION + 1e-6:
            raise ValueError(f"cue {item['cue_id']} extends beyond {DURATION}s")
    plan = {
        "schema_version": "1.0",
        "timeline": {"duration_seconds": DURATION, "fps": 30.0, "frame_count": 300},
        "cues": cues,
        "allowed_silence_windows": [],
        "voice_overlap_policy": {"mode": "allow", "max_overlap_seconds": 0.0, "allowed_pairs": []},
        "scene_voice_overlap_policies": {},
    }
    path = OUT / "audio_plan.json"
    path.write_text(json.dumps(plan, indent=2) + "\n", encoding="utf-8")
    return path


def main() -> None:
    make_ambience()
    make_machine_hum()
    make_coin_move()
    make_coin_clink()
    make_coin_insert()
    make_button_click()
    make_button_beep()
    make_dispenser_motor()
    make_can_stuck()
    make_shake_thump()
    make_machine_rattle()
    make_footstep()
    make_sigh()
    make_can_tray_drop()
    make_can_grab()
    make_can_fall_pavement()
    make_can_roll()
    make_drain_swallow()
    make_comedic_sting()
    plan = build_plan()
    print(f"Generated original SFX and {plan}")


if __name__ == "__main__":
    main()
