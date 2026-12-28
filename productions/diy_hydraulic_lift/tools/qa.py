#!/usr/bin/env python3
"""Technical QA for the final DIY Hydraulic Lift deliverable.

Measures the final MP4 (not intermediate files): ffprobe metadata, full decode,
EBU R128 loudness/true peak, 1 fps contact sheet, full-resolution keyframes,
SHA-256, final-audio ASR, and caption/ASR timing offset.
"""
from __future__ import annotations

import argparse
import difflib
import hashlib
import json
import os
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
PROJ = Path(__file__).resolve().parents[1]
DEFAULT_FILE = PROJ / "deliverables/diy_hydraulic_lift.mp4"
ARTIFACTS = PROJ / "artifacts"
KEYFRAMES = ARTIFACTS / "keyframes"
WORK = PROJ / "work"
FFMPEG = os.environ.get("FFMPEG_BIN", "ffmpeg")
FFPROBE = os.environ.get("FFPROBE_BIN", "ffprobe")
ASR_PYTHON = os.environ.get("ASR_PYTHON", "/tmp/opencode/asr_venv/bin/python")

KEYFRAME_TIMES = [
    ("s1_2.50s", 2.5),
    ("s2_6.60s", 6.6),
    ("s3_14.33s", 430 / 30),
    ("s4_21.17s", 635 / 30),
    ("s5_28.33s", 850 / 30),
    ("s6_33.67s", 1010 / 30),
    ("s7_38.50s", 38.5),
    ("s8_45.00s", 45.0),
    ("s9_50.50s", 50.5),
]


def run(cmd: list[str], *, check: bool = True, text: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, check=check, capture_output=True, text=text)


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def parse_fraction(value: str) -> float:
    if "/" in value:
        a, b = value.split("/", 1)
        return float(a) / float(b)
    return float(value)


def measure_ffprobe(final: Path) -> dict:
    proc = run([FFPROBE, "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(final)])
    data = json.loads(proc.stdout)
    (ARTIFACTS / "qa_ffprobe.json").write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    video = next(s for s in data["streams"] if s["codec_type"] == "video")
    audio = next(s for s in data["streams"] if s["codec_type"] == "audio")
    fmt = data["format"]
    return {
        "width": int(video["width"]),
        "height": int(video["height"]),
        "fps": parse_fraction(video["r_frame_rate"]),
        "video_codec": video["codec_name"],
        "pix_fmt": video.get("pix_fmt"),
        "audio_codec": audio["codec_name"],
        "sample_rate": int(audio["sample_rate"]),
        "channels": int(audio["channels"]),
        "duration_seconds": float(fmt["duration"]),
        "size_bytes": int(fmt["size"]),
        "bit_rate": int(fmt["bit_rate"]),
        "video_bit_rate": int(video.get("bit_rate", 0)),
        "audio_bit_rate": int(audio.get("bit_rate", 0)),
    }


def measure_decode(final: Path) -> dict:
    cmd = [FFMPEG, "-hide_banner", "-nostats", "-v", "error", "-i", str(final), "-f", "null", "-"]
    proc = run(cmd, check=False)
    log = (
        "command: " + " ".join(cmd) + "\n"
        f"returncode: {proc.returncode}\n"
        f"error_bytes: {len(proc.stderr.encode('utf-8', 'replace'))}\n"
        "stderr:\n" + proc.stderr
    )
    (ARTIFACTS / "decode.log").write_text(log, encoding="utf-8")
    return {
        "returncode": proc.returncode,
        "error_bytes": len(proc.stderr.encode("utf-8", "replace")),
        "stderr": proc.stderr.strip(),
    }


def measure_loudness(final: Path) -> dict:
    cmd = [
        FFMPEG,
        "-hide_banner",
        "-nostats",
        "-i",
        str(final),
        "-map",
        "0:a:0",
        "-af",
        "ebur128=peak=true",
        "-f",
        "null",
        "-",
    ]
    proc = run(cmd, check=False)
    err = proc.stderr
    (ARTIFACTS / "loudness.log").write_text(err, encoding="utf-8")
    if proc.returncode != 0:
        raise RuntimeError(f"Loudness measurement failed: {err[-2000:]}")
    integrated = [float(x) for x in re.findall(r"I:\s+(-?\d+(?:\.\d+)?)\s+LUFS", err)]
    lra = [float(x) for x in re.findall(r"LRA:\s+(-?\d+(?:\.\d+)?)\s+LU", err)]
    peaks = [float(x) for x in re.findall(r"Peak:\s+(-?\d+(?:\.\d+)?)\s+dBFS", err)]
    if not integrated or not lra or not peaks:
        raise RuntimeError("Could not parse ebur128 summary")
    result = {
        "integrated_lufs": integrated[-1],
        "true_peak_dbfs": peaks[-1],
        "lra_lu": lra[-1],
    }
    (ARTIFACTS / "qa_loudness.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    return result


def build_contact_sheet(final: Path) -> str:
    sheet = ARTIFACTS / "contact_sheet.jpg"
    cmd = [
        FFMPEG,
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        str(final),
        "-vf",
        "fps=1,scale=180:320:flags=lanczos,tile=6x9",
        "-frames:v",
        "1",
        "-q:v",
        "2",
        str(sheet),
    ]
    proc = run(cmd, check=False)
    if proc.returncode != 0 or not sheet.is_file():
        raise RuntimeError(f"Contact sheet failed: {proc.stderr}")
    return str(sheet)


def extract_keyframes(final: Path) -> list[str]:
    KEYFRAMES.mkdir(parents=True, exist_ok=True)
    written: list[str] = []
    for name, sec in KEYFRAME_TIMES:
        out = KEYFRAMES / f"{name}.png"
        cmd = [
            FFMPEG,
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-ss",
            f"{sec:.3f}",
            "-i",
            str(final),
            "-frames:v",
            "1",
            "-an",
            "-update",
            "1",
            str(out),
        ]
        proc = run(cmd, check=False)
        if proc.returncode != 0 or not out.is_file():
            raise RuntimeError(f"Keyframe {sec}s failed: {proc.stderr}")
        written.append(str(out))
    return written


def extract_final_audio(final: Path) -> Path:
    WORK.mkdir(parents=True, exist_ok=True)
    wav = WORK / "final_audio_16k.wav"
    proc = run(
        [
            FFMPEG,
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            str(final),
            "-vn",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-c:a",
            "pcm_s16le",
            str(wav),
        ],
        check=False,
    )
    if proc.returncode != 0 or not wav.is_file():
        raise RuntimeError(f"Final audio extraction failed: {proc.stderr}")
    return wav


def run_final_asr(wav: Path) -> dict:
    if not Path(ASR_PYTHON).is_file():
        raise RuntimeError(f"ASR python not found: {ASR_PYTHON}")
    out = ARTIFACTS / "final_asr_words.json"
    cmd = [ASR_PYTHON, str(PROJ / "tools/qa_asr.py"), "--wav", str(wav), "--out", str(out)]
    proc = run(cmd, check=False)
    (ARTIFACTS / "final_asr.log").write_text(proc.stdout + "\n" + proc.stderr, encoding="utf-8")
    if proc.returncode != 0 or not out.is_file():
        raise RuntimeError(f"Final ASR failed:\n{proc.stdout}\n{proc.stderr}")
    return json.loads(out.read_text(encoding="utf-8"))


def load_captions() -> list[dict]:
    text = (ROOT / "remotion-entry/src/hydraulic_lift/captions.ts").read_text(encoding="utf-8")
    match = re.search(r"=\s*(\[.*\]);", text, re.S)
    if not match:
        raise RuntimeError("Could not parse captions.ts")
    return json.loads(match.group(1))


def norm_token(token: str) -> str:
    token = token.replace("\u2019", "'").lower()
    token = re.sub(r"[^a-z0-9']+", "", token)
    return token.replace("'", "")


def compare_captions_and_asr(asr: dict) -> dict:
    cues = load_captions()
    final_words = [norm_token(w["w"]) for w in asr["words"]]
    cue_words = [norm_token(c["t"]) for c in cues]
    matcher = difflib.SequenceMatcher(a=final_words, b=cue_words, autojunk=False)
    offsets: list[float] = []
    matched_pairs: list[dict] = []
    for block in matcher.get_matching_blocks():
        for k in range(block.size):
            wi = block.a + k
            ci = block.b + k
            word = asr["words"][wi]
            cue = cues[ci]
            dt = float(word["start"]) - float(cue["s"]) / 30.0
            offsets.append(dt)
            matched_pairs.append({"word": word["w"], "asr_start": word["start"], "cue": cue["t"], "cue_start_s": round(cue["s"] / 30, 3), "offset_s": round(dt, 3)})
    if not offsets:
        raise RuntimeError("No caption/ASR words aligned")
    result = {
        "caption_count": len(cues),
        "final_asr_word_count": len(asr["words"]),
        "matched_captions": len(offsets),
        "matched_ratio": round(len(offsets) / len(cues), 4),
        "caption_asr_mean_abs_offset_s": round(sum(abs(x) for x in offsets) / len(offsets), 3),
        "caption_asr_mean_signed_offset_s": round(sum(offsets) / len(offsets), 3),
        "caption_asr_max_abs_offset_s": round(max(abs(x) for x in offsets), 3),
        "sample_pairs": matched_pairs[:5] + matched_pairs[-5:],
    }
    (ARTIFACTS / "qa_caption_alignment.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    return result


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--file", default=str(DEFAULT_FILE))
    parser.add_argument("--skip-asr", action="store_true")
    args = parser.parse_args()

    final = Path(args.file).resolve()
    if not final.is_file():
        raise SystemExit(f"Final deliverable not found: {final}")
    ARTIFACTS.mkdir(parents=True, exist_ok=True)

    print(f"QA file: {final}")
    probe = measure_ffprobe(final)
    print("ffprobe:", json.dumps(probe))
    decode = measure_decode(final)
    print("decode:", json.dumps(decode))
    loudness = measure_loudness(final)
    print("loudness:", json.dumps(loudness))
    sheet = build_contact_sheet(final)
    print("contact_sheet:", sheet)
    keyframes = extract_keyframes(final)
    print("keyframes:", len(keyframes))

    asr = None
    captions = None
    if not args.skip_asr:
        wav = extract_final_audio(final)
        asr = run_final_asr(wav)
        captions = compare_captions_and_asr(asr)
        print("caption alignment:", json.dumps(captions))

    report = {
        "file": str(final),
        "sha256": sha256_file(final),
        "size_bytes": final.stat().st_size,
        "probe": probe,
        "decode": decode,
        "loudness": loudness,
        "contact_sheet": sheet,
        "keyframes": keyframes,
        "final_asr": asr,
        "caption_alignment": captions,
    }
    report_path = ARTIFACTS / "qa_report.json"
    report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print("wrote:", report_path)
    print("sha256:", report["sha256"])


if __name__ == "__main__":
    main()
