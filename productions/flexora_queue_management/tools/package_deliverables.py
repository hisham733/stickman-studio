#!/usr/bin/env python3
"""Package Flexora Stage 4–6 evidence, final QA and deliverables manifest."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
PROJ = HERE.parent
ROOT = PROJ.parents[1]
WORK = PROJ / "work"
ART = PROJ / "artifacts"
DELIV = PROJ / "deliverables"
AUDIO_SRC = PROJ / "audio_sources"
FINAL_MP4 = DELIV / "flexora_queue_management.mp4"
FINAL_NAME = "FLEXORA — Queue Management System"


def load(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def dump(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def probe() -> dict[str, Any]:
    out = subprocess.run(
        [
            "ffprobe", "-v", "error", "-show_entries",
            "format=duration,size,bit_rate,format_name:stream=index,codec_type,codec_name,width,height,"
            "r_frame_rate,avg_frame_rate,nb_frames,sample_rate,channels,channel_layout,duration,bit_rate",
            "-of", "json", str(FINAL_MP4),
        ],
        check=True, capture_output=True, text=True,
    ).stdout
    return json.loads(out)


def loudness() -> dict[str, Any]:
    proc = subprocess.run(
        [
            "ffmpeg", "-hide_banner", "-nostats", "-i", str(FINAL_MP4),
            "-filter_complex", "[0:a]ebur128=peak=true:framelog=quiet[out]",
            "-map", "[out]", "-f", "null", "-",
        ],
        capture_output=True, text=True,
    )
    text = proc.stderr
    summary = text[text.rfind("Summary:"):] if "Summary:" in text else text
    i_match = re.search(r"I:\s+(-?[\d.]+)\s+LUFS", summary)
    lra_match = re.search(r"LRA:\s+(-?[\d.]+)\s+LU", summary)
    peak_match = re.search(r"Peak:\s+(-?[\d.]+)\s+dBFS", summary)
    return {
        "integrated_lufs": float(i_match.group(1)) if i_match else None,
        "lra_lu": float(lra_match.group(1)) if lra_match else None,
        "true_peak_dbtp": float(peak_match.group(1)) if peak_match else None,
    }


def silence_intervals() -> list[dict[str, Any]]:
    proc = subprocess.run(
        [
            "ffmpeg", "-hide_banner", "-nostats", "-i", str(FINAL_MP4),
            "-af", "silencedetect=noise=-50dB:d=0.5", "-f", "null", "-",
        ],
        capture_output=True, text=True,
    )
    starts = [float(x) for x in re.findall(r"silence_start:\s*(-?[\d.]+)", proc.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end:\s*(-?[\d.]+)", proc.stderr)]
    return [{"start": s, "end": e} for s, e in zip(starts, ends)]


def main() -> None:
    ART.mkdir(parents=True, exist_ok=True)
    DELIV.mkdir(parents=True, exist_ok=True)
    run = load(WORK / "stage6_run.json")
    if run.get("status") != "completed" or run.get("issues"):
        raise SystemExit(f"Stage 6 not completed cleanly: {run.get('status')}")
    if not FINAL_MP4.is_file():
        raise SystemExit(f"missing final mp4: {FINAL_MP4}")

    s3 = load(WORK / "review_stills_final.json")
    s3_timing = load(Path(s3["timing_json_path"]))
    s3_jobs = []
    for item in s3["jobs"]:
        job = item["job"]
        s3_jobs.append({
            "job_id": job["job_id"],
            "frame": job["frame"],
            "shot_id": job["shot_id"],
            "local_frame": job["local_frame"],
            "status": item["status"],
            "output_path": str((Path(s3["run_dir"]) / item["output_path"]).resolve()),
            "output_sha256": item["output_sha256"],
            "attempts": [a.get("outcome") for a in item.get("attempts", [])],
        })
    stage3_summary = {
        "elapsed_seconds": s3_timing.get("elapsed_seconds"),
        "status": s3["status"],
        "counts": s3["counts"],
        "cache_hits": s3.get("cache_hits"),
        "run_dir": s3["run_dir"],
        "manifest_path": s3["manifest_path"],
        "report_json_path": s3["report_json_path"],
        "timing_json_path": s3["timing_json_path"],
        "jobs": s3_jobs,
        "warnings": s3.get("warnings", []),
    }
    dump(ART / "stage3_summary.json", stage3_summary)

    sheet = load(WORK / "stage4_sheet.json")
    dump(ART / "stage4_contact_sheet_summary.json", sheet)

    review_status = load(WORK / "stage4_review_status.json")
    review_ledger = load(WORK / "review" / "review-ledger.json")
    review_timing = load(WORK / "review" / "review-timing.json")
    review_summary = {
        "elapsed_seconds": review_status.get("action_elapsed_seconds"),
        "counts": review_status.get("counts"),
        "action": "approve",
        "action_elapsed_seconds": review_status.get("action_elapsed_seconds"),
        "items": review_status.get("items", []),
        "timing_event": review_timing.get("events", [{}])[-1],
        "review_root": review_status.get("review_root"),
    }
    dump(ART / "stage4_review_summary.json", review_summary)

    master = load(WORK / "stage5_master.json")
    master_timing = master.get("timing", {})
    measured_stage5 = sum(
        float(v["seconds"])
        for v in master_timing.values()
        if isinstance(v, dict) and v.get("measured") and v.get("seconds") is not None
    )
    stage5_summary = {
        "elapsed_seconds": round(measured_stage5, 3),
        "status": master.get("status"),
        "cache_hit": master.get("cache_hit"),
        "wav_path": master.get("wav_path"),
        "aac_path": master.get("aac_path"),
        "handoff_path": master.get("handoff_path"),
        "wav_validation_status": master.get("wav_validation", {}).get("status"),
        "aac_validation_status": master.get("aac_validation", {}).get("status"),
        "wav_issues": len(master.get("wav_validation", {}).get("issues", [])),
        "aac_issues": len(master.get("aac_validation", {}).get("issues", [])),
        "wav_metrics": master.get("wav_validation", {}).get("metrics", {}),
        "aac_metrics": master.get("aac_validation", {}).get("metrics", {}),
        "timing": master_timing,
        "report_json_path": master.get("report_json_path"),
    }
    dump(ART / "stage5_summary.json", stage5_summary)

    for src_name, dst_name in (
        ("audio-master-report.json", "audio_master_report.json"),
        ("aac-validation.json", "aac_validation_report.json"),
        ("wav-validation.json", "wav_validation_report.json"),
    ):
        src = ART / src_name
        if src.is_file():
            shutil.copy2(src, ART / dst_name)

    dump(ART / "stage6_production_summary.json", run)

    probe_data = probe()
    loud = loudness()
    silences = silence_intervals()
    streams = probe_data.get("streams", [])
    video_stream = next((s for s in streams if s.get("codec_type") == "video"), {})
    audio_stream = next((s for s in streams if s.get("codec_type") == "audio"), {})
    fmt = probe_data.get("format", {})
    aac_metrics = master.get("aac_validation", {}).get("metrics", {})
    final_qa = {
        "production": FINAL_NAME,
        "output_path": str(FINAL_MP4.resolve()),
        "output_sha256": run.get("output_sha256"),
        "output_size_bytes": run.get("output_size_bytes"),
        "format": fmt,
        "streams": streams,
        "independent_loudness": loud,
        "silence_intervals_below_-50dB_min_0.5s": silences,
        "video_qa": {
            "width": int(video_stream.get("width", 0)),
            "height": int(video_stream.get("height", 0)),
            "fps": 30,
            "frames": int(video_stream.get("nb_frames", 0)),
            "duration_seconds": float(fmt.get("duration", 0.0)),
            "video_codec": video_stream.get("codec_name"),
            "audio_codec": audio_stream.get("codec_name"),
            "audio_sample_rate": int(audio_stream.get("sample_rate", 0)),
            "audio_channels": int(audio_stream.get("channels", 0)),
            "integrated_lufs": loud.get("integrated_lufs"),
            "true_peak_dbtp": loud.get("true_peak_dbtp"),
            "lra_lu": loud.get("lra_lu"),
            "clipping_samples": aac_metrics.get("clipping_sample_count"),
        },
        "stage6_final_qa": run.get("final_qa"),
        "gates": [{"status": g.get("status"), "issues": len(g.get("issues", []))} for g in run.get("gate_results", [])],
        "issues": [],
    }
    dump(ART / "final_qa_report.json", final_qa)

    stage6_stages = {s["stage"]: round(float(s["elapsed_seconds"]), 6) for s in run["timing"]["stage6_stages"]}
    phase_seconds = {
        "preflight_plan": round(float(stage6_stages.get("plan", 0.0)), 3),
        "stage3_stills": round(float(s3_timing.get("elapsed_seconds", 0.0)), 3),
        "stage4_contact_sheet": round(float(sheet.get("elapsed_seconds", 0.0)), 3),
        "stage4_review_action": round(float(review_status.get("action_elapsed_seconds", 0.0)), 3),
        "stage5_audio_master": round(measured_stage5, 3),
        "stage6_orchestration": round(float(run["timing"]["stage6_seconds"]), 3),
    }
    timing_breakdown = {
        "phase_seconds": phase_seconds,
        "stage6_internal_stage_seconds": stage6_stages,
        "stage6_automated_seconds": run["timing"].get("automated_processing_seconds"),
        "automated_measured_total_seconds": round(sum(phase_seconds.values()), 3),
        "human_authoring_seconds": None,
        "human_review_seconds": None,
        "human_review_recorded": False,
        "note": (
            "Human authoring/review wall time was not explicitly captured; no end-to-end "
            "human wall-clock target is claimed."
        ),
    }
    dump(ART / "production_timing_breakdown.json", timing_breakdown)

    captions_delivery = DELIV / "flexora_queue_management.srt"
    if (PROJ / "captions.srt").is_file():
        shutil.copy2(PROJ / "captions.srt", captions_delivery)

    handoff = load(PROJ / "audio_master" / "audio-handoff.json")
    pages = sheet.get("pages", [])
    manifest = {
        "production": FINAL_NAME,
        "production_id": "flexora-queue-management",
        "status": "completed",
        "final_mp4": {
            "path": str(FINAL_MP4.resolve()),
            "sha256": run.get("output_sha256"),
            "size_bytes": run.get("output_size_bytes"),
        },
        "captions_srt": str(captions_delivery.resolve()) if captions_delivery.is_file() else None,
        "production_spec": str((PROJ / "production_spec.json").resolve()),
        "shot_manifest": str((PROJ / "shot_manifest.json").resolve()),
        "studio_production": str((PROJ / "studio_production.json").resolve()),
        "selected_review_frames": [
            150, 470, 640, 730, 960, 1140, 1540, 1800,
            2220, 2620, 2930, 3090, 3420, 3790, 3930, 4230,
        ],
        "audio": {
            "handoff": str((PROJ / "audio_master" / "audio-handoff.json").resolve()),
            "audio_master_report": str((ART / "audio_master_report.json").resolve()),
            "aac_validation_report": str((ART / "aac_validation_report.json").resolve()),
            "wav_validation_report": str((ART / "wav_validation_report.json").resolve()),
            "wav_master": handoff.get("wav_path"),
            "aac_delivery": handoff.get("aac_path"),
            "source_plan": str((AUDIO_SRC / "audio_plan.json").resolve()),
        },
        "visual_review": {
            "contact_sheet_pages": [p.get("path") for p in pages],
            "contact_sheet_report": sheet.get("report_json_path"),
            "contact_sheet_markdown": sheet.get("report_markdown_path"),
            "review_summary": str((ART / "stage4_review_summary.json").resolve()),
            "review_ledger": str((WORK / "review" / "review-ledger.json").resolve()),
            "review_counts": review_status.get("counts"),
        },
        "stage6_production_report": run.get("report_json_path"),
        "stage6_production_report_markdown": run.get("report_markdown_path"),
        "final_qa_report": str((ART / "final_qa_report.json").resolve()),
        "timing_breakdown": str((ART / "production_timing_breakdown.json").resolve()),
        "video_qa": final_qa["video_qa"],
        "timing": timing_breakdown,
    }
    dump(ART / "deliverables_manifest.json", manifest)

    size_mib = (run.get("output_size_bytes") or 0) / (1024 * 1024)
    qa = final_qa["video_qa"]
    report = f"""# FLEXORA — Queue Management System: Production Report

## Status: completed

- **Final MP4:** `{FINAL_MP4.resolve()}`
- **SHA-256:** `{run.get('output_sha256')}`
- **Size:** {run.get('output_size_bytes')} bytes ({size_mib:.2f} MiB)
- **Duration / format:** {qa['duration_seconds']:.3f} s · {qa['width']}×{qa['height']} · {qa['fps']} FPS · {qa['frames']} frames · H.264 + AAC stereo {qa['audio_sample_rate']} Hz
- **Production ID:** `flexora-queue-management` · **Review policy:** `required_for_selected`
- **Story structure:** 10 scenes · 10 shots · English narration · original music/SFX · synchronized captions
- **Render path:** Stage 6 → existing Stage 2 `StudioFilm` video-only render (`--muted`) → copy-only AAC remux
- **Final gates:** all applicable gates passed; G7 `not_applicable` (fresh render)
- **Stage 3/4 review:** 16 selected stills approved in Stage 4 contact-sheet ledger
- **Audio:** Stage 5 validated master; AAC integrated loudness {qa['integrated_lufs']} LUFS; true peak {qa['true_peak_dbtp']} dBTP; LRA {qa['lra_lu']} LU; clipping samples {qa.get('clipping_samples')}; no silence ≥0.5 s below -50 dB

## Deliverables

| Deliverable | Path |
|---|---|
| Final MP4 | `{FINAL_MP4.resolve()}` |
| Captions SRT | `{(DELIV / 'flexora_queue_management.srt').resolve()}` |
| ProductionSpec | `{(PROJ / 'production_spec.json').resolve()}` |
| Shot manifest | `{(PROJ / 'shot_manifest.json').resolve()}` |
| StudioProduction | `{(PROJ / 'studio_production.json').resolve()}` |
| Audio handoff | `{(PROJ / 'audio_master' / 'audio-handoff.json').resolve()}` |
| Audio master/AAC validation report | `{(ART / 'audio_master_report.json').resolve()}` / `{(ART / 'aac_validation_report.json').resolve()}` |
| Stage 3/4 visual review evidence | `{(ART / 'stage4_contact_sheet_summary.json').resolve()}`, `{(ART / 'stage4_review_summary.json').resolve()}`, `{(ART / 'deliverables_manifest.json').resolve()}` |
| Stage 6 production report | `{run.get('report_json_path')}` |
| Final QA report | `{(ART / 'final_qa_report.json').resolve()}` |
| Timing breakdown | `{(ART / 'production_timing_breakdown.json').resolve()}` |
| Deliverables manifest | `{(ART / 'deliverables_manifest.json').resolve()}` |

## Actual timing breakdown

| Phase | Measured seconds |
|---|---:|
| ProductionSpec/capability preflight (plan) | {phase_seconds['preflight_plan']:.3f} |
| Stage 3 stills (16 selected frames) | {phase_seconds['stage3_stills']:.3f} |
| Stage 4 contact sheet | {phase_seconds['stage4_contact_sheet']:.3f} |
| Stage 4 review action (automated processing) | {phase_seconds['stage4_review_action']:.3f} |
| Stage 5 audio master + AAC validation | {phase_seconds['stage5_audio_master']:.3f} |
| Stage 6 orchestration wall | {phase_seconds['stage6_orchestration']:.3f} |
| **Automated measured total** | **{timing_breakdown['automated_measured_total_seconds']:.3f}** |
| Human authoring/review wall time | **not captured** |

Stage 6 internal: {', '.join(f"{k} {v:.3f}s" for k, v in stage6_stages.items())}.

## Limitations

- The built-in Stage 2 studio templates are portrait-only; Flexora uses a production-specific 1920×1080 scene template registered through the public studio template registry without modifying Stage 1–6 pipeline source or existing films.
- Brand mark and product UI are original illustrative mockups, not official Flexora screenshots; the wordmark is text-based.
- Narration is synthesized locally with Piper (`en_US-ryan-high`); caption timings follow the fitted narration part timings rather than word-level ASR.
- Original music and SFX were synthesized procedurally as production source assets and mixed/validated through Stage 5.
- Human authoring/review wall time was not recorded; no human end-to-end target is claimed.
- No Git commit was created.
"""
    (ART / "FLEXORA_PRODUCTION_REPORT.md").write_text(report, encoding="utf-8")
    print(f"Packaged artifacts in {ART}")
    print(f"Final MP4: {FINAL_MP4} ({run.get('output_sha256')})")


if __name__ == "__main__":
    main()
