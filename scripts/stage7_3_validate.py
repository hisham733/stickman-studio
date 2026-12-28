#!/usr/bin/env python3
"""Stage 7.3 single-command validation, benchmark and thermal guard script.

Usage:
    .venv/bin/python scripts/stage7_3_validate.py [--cooldown-timeout 240]

All candidate artifacts go under /tmp/opencode/stage7_3_graphics; approved
deliverables are only hashed before and after.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import signal
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any

import numpy as np

REPO = Path(__file__).resolve().parents[1]
ENTRY_ROOT = REPO / "remotion-entry"
NODE_MODULES = ENTRY_ROOT / "node_modules"
PROD_ROOT = REPO / "productions" / "mini_periscope"
OUT_ROOT = Path("/tmp/opencode/stage7_3_graphics")
RESULTS = OUT_ROOT / "results"
GRAPHICS_SCRIPT = ENTRY_ROOT / "scripts" / "graphics-backend.cjs"
BENCH_SCRIPT = REPO / "scripts" / "stage7_3_benchmark.cjs"
WARM_URL_FILE = Path("/tmp/opencode/mini_perf_bench/results/warm3.timing.json")
EXISTING_DET_BASELINE = Path("/tmp/opencode/phase7_diag/results/full_default.mp4")
EXISTING_DET_SILENT = Path("/tmp/opencode/phase7_diag/results/full_default.silent.mp4")
SAMPLE_36 = [[18, 23], [88, 93], [132, 137], [232, 237], [262, 267], [285, 290]]
SAMPLE_36_FRAMES = [f for start, end in SAMPLE_36 for f in range(start, end + 1)]
KEYFRAME_CHECKS = [20, 91, 137, 263, 288]
TEMP_START_LIMIT = 80.0
TEMP_STOP_LIMIT = 95.0
ACTIVE_BENCH_LIMIT_SECONDS = 600.0


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def run(
    command: list[str],
    *,
    cwd: Path | None = None,
    timeout: float = 300.0,
) -> dict[str, Any]:
    started = time.monotonic()
    proc = subprocess.run(
        command,
        cwd=str(cwd) if cwd else None,
        capture_output=True,
        text=True,
        timeout=timeout,
    )
    return {
        "command": command,
        "returncode": proc.returncode,
        "stdout": proc.stdout,
        "stderr": proc.stderr,
        "seconds": round(time.monotonic() - started, 3),
    }


def find_package_temp_path() -> Path | None:
    for hwmon in sorted(Path("/sys/class/hwmon").glob("hwmon*")):
        for label_path in sorted(hwmon.glob("temp*_label")):
            try:
                label = label_path.read_text(encoding="utf-8").strip()
            except OSError:
                continue
            if label == "Package id 0":
                return label_path.with_name(label_path.name.replace("_label", "_input"))
    for zone in sorted(Path("/sys/class/thermal").glob("thermal_zone*")):
        try:
            zone_type = (zone / "type").read_text(encoding="utf-8").strip()
        except OSError:
            continue
        if zone_type == "x86_pkg_temp":
            return zone / "temp"
    return None


TEMP_PATH = find_package_temp_path()


def read_temp_c() -> float | None:
    if TEMP_PATH is None:
        return None
    try:
        raw = int(TEMP_PATH.read_text(encoding="utf-8").strip())
    except (OSError, ValueError):
        return None
    return round(raw / 1000.0, 1) if raw > 1000 else float(raw)


def read_cpu_freq_mhz() -> tuple[float, float]:
    freqs: list[float] = []
    try:
        for line in Path("/proc/cpuinfo").read_text(encoding="utf-8").splitlines():
            if line.startswith("cpu MHz"):
                try:
                    freqs.append(float(line.split(":", 1)[1]))
                except ValueError:
                    pass
    except OSError:
        pass
    if not freqs:
        return 0.0, 0.0
    return round(sum(freqs) / len(freqs), 1), round(max(freqs), 1)


def thermald_critical_count() -> int:
    try:
        result = subprocess.run(
            ["journalctl", "-u", "thermald", "--no-pager", "-o", "cat"],
            capture_output=True,
            text=True,
            timeout=10,
        )
    except (OSError, subprocess.SubprocessError):
        return 0
    return sum(1 for line in result.stdout.splitlines() if "critical temp reached" in line.lower())


def wait_for_cooldown(max_wait: float) -> tuple[bool, float, float | None]:
    started = time.monotonic()
    temp = read_temp_c()
    if temp is None:
        return True, 0.0, None
    if temp < TEMP_START_LIMIT:
        return True, 0.0, temp
    deadline = started + max_wait
    while time.monotonic() < deadline:
        time.sleep(2.0)
        temp = read_temp_c()
        if temp is not None and temp < TEMP_START_LIMIT:
            return True, round(time.monotonic() - started, 3), temp
    return False, round(time.monotonic() - started, 3), read_temp_c()


class Monitor:
    def __init__(self, cooldown_timeout: float) -> None:
        self.cooldown_timeout = cooldown_timeout
        self.active_seconds = 0.0
        self.records: list[dict[str, Any]] = []
        self.thermal_stop_reason: str | None = None

    def cooldown(self, label: str) -> dict[str, Any]:
        cooled, waited, temp = wait_for_cooldown(self.cooldown_timeout)
        return {
            "label": label,
            "cooled_below_80c": cooled,
            "cooldown_wait_seconds": waited,
            "temperature_c": temp,
        }

    def run_monitored(
        self,
        label: str,
        command: list[str],
        *,
        cwd: Path | None = None,
        timeout: float = 600.0,
        check_benchmark_budget: bool = True,
    ) -> dict[str, Any]:
        record: dict[str, Any] = {
            "label": label,
            "command": command,
            "cwd": str(cwd) if cwd else None,
        }
        if check_benchmark_budget and self.active_seconds >= ACTIVE_BENCH_LIMIT_SECONDS:
            record["status"] = "skipped_budget"
            self.records.append(record)
            return record
        cooled, waited, temp = wait_for_cooldown(self.cooldown_timeout)
        record["cooldown_wait_seconds"] = waited
        record["start_temp_c"] = temp
        if not cooled:
            record["status"] = "skipped_thermal_start"
            record["thermal_reason"] = (
                f"could not cool below {TEMP_START_LIMIT}C within {self.cooldown_timeout}s"
            )
            self.records.append(record)
            return record
        base_critical = thermald_critical_count()
        start_epoch = time.time()
        started = time.monotonic()
        proc = subprocess.Popen(
            command,
            cwd=str(cwd) if cwd else None,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            start_new_session=True,
        )
        max_temp = temp if temp is not None else 0.0
        freq_samples: list[float] = []
        max_freq = 0.0
        last_journal = started
        critical_events = 0
        abort_reason: str | None = None
        while proc.poll() is None:
            now = time.monotonic()
            current = read_temp_c()
            if current is not None:
                max_temp = max(max_temp, current)
                if current >= TEMP_STOP_LIMIT and abort_reason is None:
                    abort_reason = f"temperature {current:.1f}C >= {TEMP_STOP_LIMIT:.1f}C"
            avg_freq, max_cpu_freq = read_cpu_freq_mhz()
            if avg_freq:
                freq_samples.append(avg_freq)
                max_freq = max(max_freq, max_cpu_freq)
            if now - last_journal >= 1.0:
                last_journal = now
                current_critical = thermald_critical_count()
                critical_events = max(0, current_critical - base_critical)
                if critical_events > 0 and abort_reason is None:
                    abort_reason = "thermald critical temperature event"
            if abort_reason and proc.poll() is None:
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                break
            if now - started > timeout:
                abort_reason = f"timeout after {timeout}s"
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                break
            time.sleep(0.25)
        try:
            stdout, stderr = proc.communicate(timeout=15)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            stdout, stderr = proc.communicate()
        duration = round(time.monotonic() - started, 3)
        self.active_seconds += duration
        final_temp = read_temp_c()
        final_critical = thermald_critical_count()
        critical_events = max(critical_events, final_critical - base_critical)
        if critical_events > 0 and abort_reason is None and proc.returncode != 0:
            abort_reason = "thermald critical temperature event"
        if abort_reason and ("temperature" in abort_reason or "thermald" in abort_reason):
            status = "aborted_thermal"
        elif abort_reason:
            status = "aborted_timeout"
        else:
            status = "ok" if proc.returncode == 0 else "failed"
        record.update(
            {
                "status": status,
                "returncode": proc.returncode,
                "duration_seconds": duration,
                "start_epoch": start_epoch,
                "stdout": (stdout or "")[-4000:],
                "stderr": (stderr or "")[-4000:],
                "thermal": {
                    "start_temp_c": temp,
                    "max_temp_c": max_temp,
                    "end_temp_c": final_temp,
                    "start_limit_c": TEMP_START_LIMIT,
                    "stop_limit_c": TEMP_STOP_LIMIT,
                    "thermald_critical_events_during_run": critical_events,
                    "median_freq_mhz": round(float(np.median(freq_samples)), 1)
                    if freq_samples
                    else None,
                    "max_freq_mhz": max_freq or None,
                    "abort_reason": abort_reason,
                },
            }
        )
        if status == "aborted_thermal":
            self.thermal_stop_reason = f"{label}: {abort_reason}"
        self.records.append(record)
        return record


def json_last_line(text: str) -> dict[str, Any]:
    for line in reversed([item.strip() for item in text.splitlines() if item.strip()]):
        if line.startswith("{"):
            try:
                value = json.loads(line)
            except json.JSONDecodeError:
                continue
            if isinstance(value, dict):
                return value
    raise ValueError(f"no JSON object in output: {text[-1000:]}")


def probe_graphics(profile: str, output_policy: str) -> dict[str, Any]:
    result = run(
        [
            "node",
            str(GRAPHICS_SCRIPT),
            "probe",
            f"--profile={profile}",
            f"--output-policy={output_policy}",
            f"--entry-root={ENTRY_ROOT}",
        ],
        cwd=REPO,
        timeout=120.0,
    )
    result["json"] = json_last_line(result["stdout"]) if result["returncode"] == 0 else None
    return result


def ffprobe_json(path: Path) -> dict[str, Any]:
    result = run(
        [
            "ffprobe",
            "-v",
            "error",
            "-print_format",
            "json",
            "-show_streams",
            "-show_format",
            str(path),
        ],
        timeout=120,
    )
    if result["returncode"] != 0:
        raise RuntimeError(result["stderr"])
    return json.loads(result["stdout"])


def count_video_frames(path: Path) -> int:
    result = run(
        [
            "ffprobe",
            "-v",
            "error",
            "-count_frames",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=nb_read_frames",
            "-of",
            "default=nokey=1:noprint_wrappers=1",
            str(path),
        ],
        timeout=180,
    )
    if result["returncode"] != 0:
        return -1
    text = result["stdout"].strip().splitlines()[0] if result["stdout"].strip() else "-1"
    return int(text) if text.isdigit() else -1


def validate_media(
    path: Path, expected_frames: int, *, expect_audio: bool = True
) -> dict[str, Any]:
    info = ffprobe_json(path)
    streams = info.get("streams", [])
    video = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio = next((s for s in streams if s.get("codec_type") == "audio"), None)
    decode = run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "null", "-"], timeout=300)
    frames = count_video_frames(path)
    checks: dict[str, Any] = {
        "exists": path.is_file() and path.stat().st_size > 0,
        "video_codec": video.get("codec_name") if video else None,
        "width": video.get("width") if video else None,
        "height": video.get("height") if video else None,
        "fps": video.get("r_frame_rate") if video else None,
        "video_start_time": video.get("start_time") if video else None,
        "video_duration": video.get("duration") if video else None,
        "expected_frames": expected_frames,
        "decoded_frame_count": frames,
        "audio_codec": audio.get("codec_name") if audio else None,
        "audio_sample_rate": audio.get("sample_rate") if audio else None,
        "audio_channels": audio.get("channels") if audio else None,
        "audio_start_time": audio.get("start_time") if audio else None,
        "audio_duration": audio.get("duration") if audio else None,
        "format_duration": info.get("format", {}).get("duration"),
        "decode_returncode": decode["returncode"],
        "decode_stderr": decode["stderr"].strip()[:1000],
        "sha256": sha256_file(path) if path.is_file() else None,
        "size_bytes": path.stat().st_size if path.is_file() else None,
    }
    audio_ok = True
    if expect_audio:
        audio_ok = bool(
            checks["audio_codec"] == "aac"
            and checks["audio_sample_rate"] == "48000"
            and checks["audio_channels"] == 2
            and checks["audio_start_time"] in ("0.000000", "0")
        )
    checks["ok"] = bool(
        checks["exists"]
        and checks["video_codec"] == "h264"
        and checks["width"] == 1080
        and checks["height"] == 1920
        and checks["fps"] == "30/1"
        and frames == expected_frames
        and audio_ok
        and checks["video_start_time"] in ("0.000000", "0")
        and checks["decode_returncode"] == 0
        and checks["decode_stderr"] == ""
    )
    return checks


def ffmpeg_quality(
    ref: Path, cand: Path, *, crop: tuple[int, int, int, int] | None = None
) -> dict[str, Any]:
    def filter_chain(name: str) -> str:
        if crop:
            x, y, w, h = crop
            return f"[0:v]crop={w}:{h}:{x}:{y}[a];[1:v]crop={w}:{h}:{x}:{y}[b];[a][b]{name}"
        return f"[0:v][1:v]{name}"

    result: dict[str, Any] = {}
    for metric, pattern in (
        ("psnr", r"average:(\S+)"),
        ("ssim", r"All:(\S+)"),
    ):
        proc = run(
            [
                "ffmpeg",
                "-v",
                "info",
                "-i",
                str(ref),
                "-i",
                str(cand),
                "-lavfi",
                filter_chain(metric),
                "-f",
                "null",
                "-",
            ],
            timeout=300,
        )
        text = proc["stderr"]
        match = re.search(pattern, text)
        result[metric] = match.group(1) if match else None
        result[f"{metric}_raw"] = text[-500:]
    return result


def pixel_diff_stats(
    ref: Path,
    cand: Path,
    *,
    width: int = 1080,
    height: int = 1920,
    crop: tuple[int, int, int, int] | None = None,
) -> dict[str, Any]:
    def spawn(path: Path) -> subprocess.Popen[bytes]:
        return subprocess.Popen(
            [
                "ffmpeg",
                "-v",
                "error",
                "-i",
                str(path),
                "-f",
                "rawvideo",
                "-pix_fmt",
                "rgb24",
                "-",
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
        )

    proc_a = spawn(ref)
    proc_b = spawn(cand)
    assert proc_a.stdout is not None and proc_b.stdout is not None
    frame_size = width * height * 3
    total_abs = 0
    total_values = 0
    max_diff = 0
    differing_pixels = 0
    total_pixels = 0
    huge_pixels = 0
    frames = 0
    sq_error = 0.0
    while True:
        buf_a = proc_a.stdout.read(frame_size)
        buf_b = proc_b.stdout.read(frame_size)
        if not buf_a or not buf_b:
            break
        if len(buf_a) != frame_size or len(buf_b) != frame_size:
            break
        arr_a = np.frombuffer(buf_a, dtype=np.uint8).reshape(height, width, 3)
        arr_b = np.frombuffer(buf_b, dtype=np.uint8).reshape(height, width, 3)
        if crop:
            x, y, w, h = crop
            arr_a = arr_a[y : y + h, x : x + w, :]
            arr_b = arr_b[y : y + h, x : x + w, :]
        diff = np.abs(arr_a.astype(np.int16) - arr_b.astype(np.int16))
        total_abs += int(diff.sum())
        total_values += diff.size
        max_diff = max(max_diff, int(diff.max()))
        pixel_max = diff.max(axis=2)
        differing_pixels += int((pixel_max > 0).sum())
        huge_pixels += int((pixel_max > 16).sum())
        total_pixels += pixel_max.size
        sq_error += float((diff.astype(np.float64) ** 2).sum())
        frames += 1
    proc_a.stdout.close()
    proc_b.stdout.close()
    proc_a.wait()
    proc_b.wait()
    mae = total_abs / total_values if total_values else 0.0
    mse = sq_error / total_values if total_values else 0.0
    psnr = float("inf") if mse == 0 else round(10 * np.log10((255.0**2) / mse), 3)
    return {
        "frames_compared": frames,
        "mae": round(mae, 4),
        "max_pixel_diff": max_diff,
        "psnr_from_raw_db": psnr,
        "percent_pixels_differ": round(100.0 * differing_pixels / total_pixels, 3)
        if total_pixels
        else 0.0,
        "percent_pixels_diff_over_16": round(100.0 * huge_pixels / total_pixels, 4)
        if total_pixels
        else 0.0,
    }


def extract_frame(video: Path, index: int, output: Path) -> bool:
    result = run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-i",
            str(video),
            "-vf",
            f"select=eq(n\\,{index})",
            "-frames:v",
            "1",
            str(output),
        ],
        timeout=180,
    )
    return result["returncode"] == 0 and output.is_file()


def png_psnr(
    path_a: Path, path_b: Path, *, crop: tuple[int, int, int, int] | None = None
) -> dict[str, Any]:
    from PIL import Image

    a = np.asarray(Image.open(path_a).convert("RGB")).astype(np.int16)
    b = np.asarray(Image.open(path_b).convert("RGB")).astype(np.int16)
    if a.shape != b.shape:
        return {"error": f"shape mismatch {a.shape} vs {b.shape}"}
    if crop:
        x, y, w, h = crop
        a = a[y : y + h, x : x + w]
        b = b[y : y + h, x : x + w]
    diff = np.abs(a - b)
    mae = float(diff.mean())
    mse = float((diff.astype(np.float64) ** 2).mean())
    psnr = float("inf") if mse == 0 else round(float(10 * np.log10((255.0**2) / mse)), 3)
    return {"mae": round(mae, 4), "max_pixel_diff": int(diff.max()), "psnr_db": psnr}


def audio_pcm_sha(path: Path) -> str:
    result = subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            str(path),
            "-vn",
            "-f",
            "s16le",
            "-acodec",
            "pcm_s16le",
            "-",
        ],
        capture_output=True,
        timeout=300,
    )
    return hashlib.sha256(result.stdout).hexdigest()


def approved_hashes() -> dict[str, str]:
    hashes: dict[str, str] = {}
    for path in sorted((REPO / "productions").glob("*/deliverables/*.mp4")):
        hashes[str(path.relative_to(REPO))] = sha256_file(path)
    for rel in (
        "productions/mini_periscope/render.cjs",
        "productions/mini_periscope/index.tsx",
        "productions/mini_periscope/public/mix.wav",
        "productions/mini_periscope/captions.json",
        "remotion-entry/src/Root.tsx",
    ):
        path = REPO / rel
        if path.is_file():
            hashes[rel] = sha256_file(path)
    return hashes


def git_status() -> str:
    result = run(["git", "status", "--short"], cwd=REPO, timeout=30)
    return result["stdout"].strip()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--cooldown-timeout", type=float, default=240.0)
    parser.add_argument("--skip-tests", action="store_true")
    args = parser.parse_args()
    OUT_ROOT.mkdir(parents=True, exist_ok=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    script_start = time.time()
    summary: dict[str, Any] = {
        "schema_version": "1.0",
        "script_started_at": datetime.now().isoformat(timespec="seconds"),
        "script_start_epoch": script_start,
        "paths": {
            "output_root": str(OUT_ROOT),
            "results": str(RESULTS),
            "package_temp_sensor": str(TEMP_PATH) if TEMP_PATH else None,
        },
        "guardrails": {
            "start_below_c": TEMP_START_LIMIT,
            "stop_at_or_above_c": TEMP_STOP_LIMIT,
            "thermald_critical_abort": True,
            "active_benchmark_limit_seconds": ACTIVE_BENCH_LIMIT_SECONDS,
            "diagnostic_session_active_benchmark_seconds": 82.014,
            "cooldown_timeout_seconds": args.cooldown_timeout,
        },
        "preservation_before": approved_hashes(),
        "git_status_before": git_status(),
    }
    monitor = Monitor(args.cooldown_timeout)

    # 1. Node graphics unit tests + Python unit/integration tests
    summary["tests"] = {}
    if not args.skip_tests:
        node_test = run(
            ["node", str(ENTRY_ROOT / "tests" / "graphics-backend.test.cjs")],
            cwd=REPO,
            timeout=120,
        )
        summary["tests"]["node_graphics_unit"] = node_test
        py_test = run(
            [
                sys.executable,
                "-m",
                "pytest",
                "tests/unit/test_production_graphics.py",
                "tests/unit/test_production_video_renderer.py",
                "tests/unit/test_production_cli.py",
                "tests/unit/test_production_capabilities.py",
                "tests/unit/test_production_finalizer.py",
                "tests/unit/test_production_timing.py",
                "tests/integration/test_production_graphics_integration.py",
                "-q",
            ],
            cwd=REPO,
            timeout=600,
        )
        summary["tests"]["python_graphics_and_integration"] = py_test

    # 2. Real hardware detection / profile / policy / error tests
    probes: dict[str, Any] = {}
    for label, profile, policy in (
        ("deterministic_pixel_locked", "deterministic", "pixel_locked"),
        ("fast_draft", "fast", "draft"),
        ("auto_draft", "auto", "draft"),
        ("auto_pixel_locked", "auto", "pixel_locked"),
    ):
        probes[label] = probe_graphics(profile, policy)
    probes["fast_pixel_locked_conflict"] = probe_graphics("fast", "pixel_locked")
    det = probes["deterministic_pixel_locked"]
    fast = probes["fast_draft"]
    auto_draft = probes["auto_draft"]
    auto_locked = probes["auto_pixel_locked"]
    conflict = probes["fast_pixel_locked_conflict"]
    probe_checks = {
        "deterministic_is_software_swiftshader": bool(
            det["json"]
            and det["json"]["selected"]["backend"] == "swiftshader"
            and det["json"]["selected"]["kind"] == "software"
            and det["json"]["selected"]["gl"] is None
            and det["json"]["selected"]["hardwareEncoding"] is False
        ),
        "fast_uses_hardware_angle": bool(
            fast["json"]
            and fast["json"]["selected"]["hardwareAccelerated"] is True
            and fast["json"]["selected"]["backend"] == "hardware-angle"
            and fast["json"]["selected"]["gl"] == "angle"
            and fast["json"]["selected"]["hardwareEncoding"] is False
        ),
        "fast_prefers_nvidia": bool(
            fast["json"]
            and fast["json"]["selected"]["vendor"] == "NVIDIA"
            and "NVIDIA" in str(fast["json"]["selected"]["glRenderer"])
        ),
        "auto_draft_resolves_hardware": bool(
            auto_draft["json"] and auto_draft["json"]["selected"]["hardwareAccelerated"] is True
        ),
        "auto_pixel_locked_stays_deterministic": bool(
            auto_locked["json"]
            and auto_locked["json"]["selected"]["kind"] == "software"
            and auto_locked["json"]["fallbackReason"] == "output_policy_pixel_locked"
            and auto_locked["json"].get("hardwareProbe", {}).get("available") is True
        ),
        "fast_pixel_locked_rejected": bool(
            conflict["returncode"] != 0
            and '"code":"graphics_policy_conflict"' in conflict["stderr"].replace(" ", "")
        ),
    }
    summary["probes"] = {
        "results": probes,
        "checks": probe_checks,
        "all_ok": all(probe_checks.values()),
    }
    hardware_available = probe_checks["fast_uses_hardware_angle"]

    # Warm serve URL for standalone/benchmark reuse
    serve_url: str | None = None
    try:
        warm = json.loads(WARM_URL_FILE.read_text(encoding="utf-8"))
        event = next(
            (item for item in warm.get("events", []) if item.get("event") == "bundle_done"),
            None,
        )
        if event and Path(str(event.get("serveUrl"))).exists():
            serve_url = str(event["serveUrl"])
    except (OSError, json.JSONDecodeError):
        serve_url = None
    summary["serve_url"] = serve_url

    # 3. Standalone composition render (1 frame, deterministic and hardware fast)
    standalone: dict[str, Any] = {}
    if serve_url:
        for label, profile, policy in (
            ("standalone_deterministic_frame132", "deterministic", "pixel_locked"),
            ("standalone_fast_frame132", "fast", "draft"),
        ):
            output = RESULTS / f"{label}.mp4"
            report = RESULTS / f"{label}.report.json"
            if report.exists():
                report.unlink()
            command = [
                "node",
                str(GRAPHICS_SCRIPT),
                "render",
                "--entry",
                str(PROD_ROOT / "index.tsx"),
                "--root-dir",
                str(PROD_ROOT),
                "--composition",
                "HowToSeeOverAWall",
                "--output",
                str(output),
                "--serve-url",
                serve_url,
                "--profile",
                profile,
                "--output-policy",
                policy,
                "--frames=132-132",
                "--crf=15",
                "--concurrency=4",
                "--image-format=png",
                "--scale=1",
                "--muted",
                "--report",
                str(report),
            ]
            record = monitor.run_monitored(label, command, cwd=REPO)
            record["report_exists"] = report.is_file()
            record["report"] = json.loads(report.read_text()) if report.is_file() else None
            record["media"] = (
                validate_media(output, 1, expect_audio=False)
                if output.is_file() and record["status"] == "ok"
                else None
            )
            standalone[label] = record
            if monitor.thermal_stop_reason:
                break
    summary["standalone"] = standalone
    if (
        all(
            standalone.get(k, {}).get("status") == "ok"
            for k in ("standalone_deterministic_frame132",)
        )
        and standalone.get("standalone_fast_frame132", {}).get("status") == "ok"
    ):
        det_out = RESULTS / "standalone_deterministic_frame132.mp4"
        fast_out = RESULTS / "standalone_fast_frame132.mp4"
        det_png = RESULTS / "standalone_deterministic_frame132.png"
        fast_png = RESULTS / "standalone_fast_frame132.png"
        extract_frame(det_out, 0, det_png)
        extract_frame(fast_out, 0, fast_png)
        if det_png.is_file() and fast_png.is_file():
            summary["standalone"]["quality_fast_vs_deterministic"] = {
                **ffmpeg_quality(det_out, fast_out),
                "pixel": pixel_diff_stats(det_out, fast_out),
            }

    # 4. 36-frame benchmark and progressively larger hardware samples
    benchmarks: dict[str, Any] = {}
    baseline_reference: dict[str, Any] = {
        "deterministic_final_path": str(EXISTING_DET_BASELINE),
        "deterministic_silent_path": str(EXISTING_DET_SILENT),
        "exists": EXISTING_DET_BASELINE.is_file() and EXISTING_DET_SILENT.is_file(),
    }
    if summary["preservation_before"].get(
        "productions/mini_periscope/deliverables/mini_periscope.mp4"
    ):
        baseline_reference["approved_deliverable_sha256"] = summary["preservation_before"][
            "productions/mini_periscope/deliverables/mini_periscope.mp4"
        ]
    baseline_reference["final_sha256"] = (
        sha256_file(EXISTING_DET_BASELINE) if EXISTING_DET_BASELINE.is_file() else None
    )
    baseline_reference["silent_sha256"] = (
        sha256_file(EXISTING_DET_SILENT) if EXISTING_DET_SILENT.is_file() else None
    )
    summary["deterministic_36_reference"] = baseline_reference
    thermal_violation = monitor.thermal_stop_reason is not None

    def run_benchmark(
        label: str, profile: str, policy: str, frames: str, count: int
    ) -> dict[str, Any]:
        command = [
            "node",
            str(BENCH_SCRIPT),
            "--label",
            label,
            "--profile",
            profile,
            "--output-policy",
            policy,
            "--frames",
            frames,
            "--result-dir",
            str(RESULTS),
        ]
        if serve_url:
            command.extend(["--serve-url", serve_url])
        record = monitor.run_monitored(
            f"bench_{label}", command, cwd=REPO, check_benchmark_budget=True
        )
        timing_path = RESULTS / f"{label}.timing.json"
        final_path = RESULTS / f"{label}.mp4"
        silent_path = RESULTS / f"{label}.silent.mp4"
        record["timing_json_exists"] = timing_path.is_file()
        record["timing"] = json.loads(timing_path.read_text()) if timing_path.is_file() else None
        if record["status"] == "ok" and final_path.is_file():
            record["media"] = validate_media(final_path, count)
            record["silent_media"] = (
                validate_media(silent_path, count) if silent_path.is_file() else None
            )
        benchmarks[label] = record
        return record

    if hardware_available and not thermal_violation and serve_url:
        run_benchmark("fast_36", "fast", "draft", "36", 36)
        if monitor.thermal_stop_reason is None:
            # 36-frame quality compare against verified deterministic reference
            fast_silent = RESULTS / "fast_36.silent.mp4"
            fast_final = RESULTS / "fast_36.mp4"
            if fast_silent.is_file() and EXISTING_DET_SILENT.is_file():
                caption_crop = (0, 1300, 1080, 200)
                summary["quality_fast36_vs_deterministic36"] = {
                    "source_note": (
                        "deterministic 36-frame baseline reused from Phase 7 "
                        "verified hash 44fa565c..."
                    ),
                    "silent_sha256_match_deterministic": sha256_file(fast_silent)
                    == sha256_file(EXISTING_DET_SILENT),
                    "quality_full": ffmpeg_quality(EXISTING_DET_SILENT, fast_silent),
                    "quality_caption_band": ffmpeg_quality(
                        EXISTING_DET_SILENT, fast_silent, crop=caption_crop
                    ),
                    "pixel_full": pixel_diff_stats(EXISTING_DET_SILENT, fast_silent),
                    "pixel_caption_band": pixel_diff_stats(
                        EXISTING_DET_SILENT, fast_silent, crop=caption_crop
                    ),
                }
            # verify approved keyframes/captions match the deterministic baseline
            keyframe_checks = []
            for frame_number in KEYFRAME_CHECKS:
                if frame_number not in SAMPLE_36_FRAMES:
                    continue
                keyframe = PROD_ROOT / "deliverables" / "keyframes" / f"{frame_number:03d}.png"
                if not keyframe.is_file():
                    continue
                index = SAMPLE_36_FRAMES.index(frame_number)
                extracted = RESULTS / f"det_baseline_frame_{index:02d}_{frame_number}.png"
                extract_frame(EXISTING_DET_SILENT, index, extracted)
                fast_extracted = RESULTS / f"fast36_frame_{index:02d}_{frame_number}.png"
                extract_frame(fast_silent, index, fast_extracted)
                if extracted.is_file():
                    keyframe_checks.append(
                        {
                            "source_frame": frame_number,
                            "candidate_output_index": index,
                            "approved_keyframe": str(keyframe.relative_to(REPO)),
                            "deterministic_vs_approved_full": png_psnr(extracted, keyframe),
                            "deterministic_vs_approved_caption_band": png_psnr(
                                extracted, keyframe, crop=caption_crop
                            ),
                            "fast_vs_approved_full": png_psnr(fast_extracted, keyframe)
                            if fast_extracted.is_file()
                            else None,
                            "fast_vs_approved_caption_band": png_psnr(
                                fast_extracted, keyframe, crop=caption_crop
                            )
                            if fast_extracted.is_file()
                            else None,
                        }
                    )
            summary["keyframe_caption_checks"] = keyframe_checks
            # audio/mux verification on 36-frame sample
            if fast_final.is_file():
                summary["audio_36"] = {
                    "media": validate_media(fast_final, 36),
                    "audio_pcm_sha256_vs_deterministic_reference": {
                        "deterministic": audio_pcm_sha(EXISTING_DET_BASELINE),
                        "fast": audio_pcm_sha(fast_final),
                    },
                }
        # progressive samples only if 36 passed without thermal stop
        for label, frames, count in (
            ("fast_72", "72", 72),
            ("fast_120", "120", 120),
            ("fast_300", "300", 300),
        ):
            if monitor.thermal_stop_reason is not None:
                benchmarks[label] = {
                    "label": label,
                    "status": "skipped_after_thermal_stop",
                    "reason": monitor.thermal_stop_reason,
                }
                continue
            record = run_benchmark(label, "fast", "draft", frames, count)
            if record["status"] != "ok":
                # Do not retry unsafe/aborted runs; skip larger samples.
                for later_label, later_frames, _later_count in (
                    ("fast_72", "72", 72),
                    ("fast_120", "120", 120),
                    ("fast_300", "300", 300),
                ):
                    if later_label in benchmarks or later_label == label:
                        continue
                    if int(later_frames) > count:
                        benchmarks[later_label] = {
                            "label": later_label,
                            "status": "skipped_after_shorter_failure",
                            "reason": record.get("thermal", {}).get("abort_reason")
                            or record["status"],
                        }
                break
        # Fresh deterministic 36-frame run last, only if no thermal guard abort.
        if monitor.thermal_stop_reason is None:
            det_record = run_benchmark(
                "deterministic_36", "deterministic", "pixel_locked", "36", 36
            )
            if det_record["status"] == "ok" and baseline_reference["silent_sha256"]:
                det_final = RESULTS / "deterministic_36.mp4"
                det_silent = RESULTS / "deterministic_36.silent.mp4"
                summary["deterministic_36_fresh"] = {
                    "silent_hash_matches_reference": sha256_file(det_silent)
                    == baseline_reference["silent_sha256"]
                    if det_silent.is_file()
                    else False,
                    "final_hash_matches_reference": sha256_file(det_final)
                    == baseline_reference["final_sha256"]
                    if det_final.is_file()
                    else False,
                    "final_sha256": sha256_file(det_final) if det_final.is_file() else None,
                    "silent_sha256": sha256_file(det_silent) if det_silent.is_file() else None,
                }
    else:
        summary["benchmark_skipped_reason"] = (
            "hardware unavailable"
            if not hardware_available
            else monitor.thermal_stop_reason or "no serve url"
        )

    # 5. Full-film (300-frame) audio/mux sync verification if candidate exists
    full_candidate = RESULTS / "fast_300.mp4"
    if full_candidate.is_file() and benchmarks.get("fast_300", {}).get("status") == "ok":
        mix_info = ffprobe_json(PROD_ROOT / "public" / "mix.wav")
        mix_duration = float(mix_info.get("format", {}).get("duration", 0.0))
        media = benchmarks["fast_300"]["media"]
        summary["full_300_audio_sync"] = {
            "mix_wav_duration": mix_duration,
            "video_duration": media["video_duration"],
            "audio_duration": media["audio_duration"],
            "video_start_time": media["video_start_time"],
            "audio_start_time": media["audio_start_time"],
            "av_duration_delta_seconds": round(
                abs(float(media["video_duration"]) - float(media["audio_duration"])), 4
            ),
            "audio_pcm_sha256": audio_pcm_sha(full_candidate),
            "deterministic_reference_audio_pcm_sha256": audio_pcm_sha(EXISTING_DET_BASELINE),
            "ok": bool(
                abs(float(media["video_duration"]) - mix_duration) <= 0.05
                and abs(float(media["audio_duration"]) - mix_duration) <= 0.05
                and media["audio_start_time"] in ("0.000000", "0")
                and media["video_start_time"] in ("0.000000", "0")
            ),
        }

    summary["benchmarks"] = benchmarks
    summary["thermal"] = {
        "monitored_runs": monitor.records,
        "any_thermal_abort": any(
            item.get("status") == "aborted_thermal" for item in monitor.records
        ),
        "thermal_stop_reason": monitor.thermal_stop_reason,
        "active_monitored_seconds": round(monitor.active_seconds, 3),
        "active_benchmark_budget_seconds": ACTIVE_BENCH_LIMIT_SECONDS,
        "active_within_budget": monitor.active_seconds <= ACTIVE_BENCH_LIMIT_SECONDS,
    }
    summary["preservation_after"] = approved_hashes()
    summary["preservation_ok"] = summary["preservation_before"] == summary["preservation_after"]
    summary["git_status_after"] = git_status()
    summary["script_ended_at"] = datetime.now().isoformat(timespec="seconds")
    summary["script_elapsed_seconds"] = round(time.time() - script_start, 3)
    summary_path = OUT_ROOT / "summary.json"
    summary_path.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(
        json.dumps(
            {"summary": str(summary_path), "elapsed": summary["script_elapsed_seconds"]}, indent=2
        )
    )
    print(
        json.dumps(
            {
                "probe_checks": probe_checks,
                "benchmarks": {
                    k: {
                        "status": v.get("status"),
                        "duration_seconds": v.get("duration_seconds"),
                        "max_temp_c": v.get("thermal", {}).get("max_temp_c"),
                        "abort_reason": v.get("thermal", {}).get("abort_reason"),
                        "media_ok": (v.get("media") or {}).get("ok"),
                    }
                    for k, v in benchmarks.items()
                },
                "active_monitored_seconds": summary["thermal"]["active_monitored_seconds"],
                "thermal_stop_reason": monitor.thermal_stop_reason,
                "preservation_ok": summary["preservation_ok"],
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
