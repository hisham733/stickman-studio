"""Stage 6 video-only and final MP4 technical QA."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from ...utils.subprocess import ProcessRunner
from ..audio.models import AudioProfile, AudioToolConfig
from ..audio.probe import decoded_video_frame_fingerprint, probe_media_file
from .models import GateIssue, RemuxStageResult
from .video_integrity import VideoVerificationLedger


def timeline_seconds(timeline: dict[str, Any]) -> float:
    return float(
        timeline.get("duration_seconds")
        or (float(timeline["durationInFrames"]) / float(timeline["fps"]))
    )


def video_only_qa(
    path: Path,
    *,
    timeline: dict[str, Any],
    tools: AudioToolConfig,
    runner: ProcessRunner | None = None,
    verification_ledger: VideoVerificationLedger | None = None,
    verification_source: str = "video_only_qa",
) -> dict[str, Any]:
    active = runner or ProcessRunner()
    checks: list[dict[str, Any]] = []
    issues: list[GateIssue] = []

    def add(name: str, ok: bool, detail: Any) -> None:
        checks.append({"name": name, "ok": bool(ok), "detail": detail})
        if not ok:
            issues.append(GateIssue("error", f"video_qa_{name}", name, str(detail)))

    p = Path(path).expanduser().resolve()
    add("exists", p.is_file() and p.stat().st_size > 0, str(p))
    if not p.is_file():
        return {"ok": False, "checks": checks, "issues": [i.to_dict() for i in issues]}
    probed = probe_media_file(p, tools=tools, runner=active)
    add("video_stream", probed.video is not None, probed.video.codec if probed.video else None)
    add(
        "dimensions",
        probed.video is not None
        and probed.video.width == timeline.get("width")
        and probed.video.height == timeline.get("height"),
        {
            "actual": (probed.video.width, probed.video.height) if probed.video else None,
            "expected": (timeline.get("width"), timeline.get("height")),
        },
    )
    add(
        "fps",
        probed.video is not None
        and probed.video.frame_rate is not None
        and abs(probed.video.frame_rate - float(timeline["fps"])) <= 0.05,
        {
            "actual": probed.video.frame_rate if probed.video else None,
            "expected": timeline.get("fps"),
        },
    )
    expected_duration = timeline_seconds(timeline)
    tolerance = 1.0 / float(timeline["fps"])
    add(
        "duration",
        probed.duration_seconds is not None
        and abs(probed.duration_seconds - expected_duration) <= tolerance,
        {"actual": probed.duration_seconds, "expected": expected_duration, "tolerance": tolerance},
    )
    if verification_ledger is not None:
        fp = verification_ledger.verify(
            p,
            tools=tools,
            runner=active,
            source=verification_source,
        )
    else:
        fp = decoded_video_frame_fingerprint(p, tools=tools, runner=active)
    add(
        "frame_count",
        fp.frame_count == int(timeline["durationInFrames"]),
        {"actual": fp.frame_count, "expected": timeline["durationInFrames"]},
    )
    return {
        "ok": not issues,
        "checks": checks,
        "issues": [issue.to_dict() for issue in issues],
        "media": {
            "container": probed.container,
            "duration_seconds": probed.duration_seconds,
            "video": probed.video.__dict__ if probed.video else None,
            "audio": probed.audio.__dict__ if probed.audio else None,
        },
        "decoded_frame_fingerprint": fp.fingerprint,
        "frame_count": fp.frame_count,
    }


def final_mp4_qa(
    path: Path,
    *,
    timeline: dict[str, Any],
    profile: AudioProfile,
    tools: AudioToolConfig,
    remux: RemuxStageResult,
    runner: ProcessRunner | None = None,
) -> dict[str, Any]:
    active = runner or ProcessRunner()
    checks: list[dict[str, Any]] = []
    issues: list[GateIssue] = []

    def add(name: str, ok: bool, detail: Any) -> None:
        checks.append({"name": name, "ok": bool(ok), "detail": detail})
        if not ok:
            issues.append(GateIssue("error", f"final_qa_{name}", name, str(detail)))

    p = Path(path).expanduser().resolve()
    add("exists", p.is_file() and p.stat().st_size > 0, str(p))
    if not p.is_file():
        return {"ok": False, "checks": checks, "issues": [i.to_dict() for i in issues]}
    probed = probe_media_file(p, tools=tools, runner=active)
    add("video_stream", probed.video is not None, probed.video.codec if probed.video else None)
    add("audio_stream", probed.audio is not None, probed.audio.codec if probed.audio else None)
    add(
        "audio_codec_aac",
        probed.audio is not None and probed.audio.codec == "aac",
        probed.audio.codec if probed.audio else None,
    )
    add(
        "audio_format",
        probed.audio is not None
        and probed.audio.sample_rate == profile.sample_rate
        and probed.audio.channels == profile.channels,
        {
            "actual": (probed.audio.sample_rate, probed.audio.channels) if probed.audio else None,
            "expected": (profile.sample_rate, profile.channels),
        },
    )
    add(
        "dimensions",
        probed.video is not None
        and probed.video.width == timeline.get("width")
        and probed.video.height == timeline.get("height"),
        {
            "actual": (probed.video.width, probed.video.height) if probed.video else None,
            "expected": (timeline.get("width"), timeline.get("height")),
        },
    )
    add(
        "fps",
        probed.video is not None
        and probed.video.frame_rate is not None
        and abs(probed.video.frame_rate - float(timeline["fps"])) <= 0.05,
        {
            "actual": probed.video.frame_rate if probed.video else None,
            "expected": timeline.get("fps"),
        },
    )
    expected_duration = timeline_seconds(timeline)
    tolerance = 1.0 / float(timeline["fps"])
    add(
        "duration",
        probed.duration_seconds is not None
        and abs(probed.duration_seconds - expected_duration) <= tolerance,
        {"actual": probed.duration_seconds, "expected": expected_duration, "tolerance": tolerance},
    )
    add("remux_passed", remux.status == "passed", remux.status)
    add(
        "video_integrity",
        remux.video_fingerprint_before is not None
        and remux.video_fingerprint_before == remux.video_fingerprint_after
        and remux.frame_count_before == remux.frame_count_after,
        {"before": remux.video_fingerprint_before, "after": remux.video_fingerprint_after},
    )
    add(
        "frame_count",
        remux.frame_count_after == int(timeline["durationInFrames"]),
        {"actual": remux.frame_count_after, "expected": timeline["durationInFrames"]},
    )
    from ..qa import build_qa_report

    try:
        stage1_qa = build_qa_report(
            p,
            expected_width=int(timeline["width"]),
            expected_height=int(timeline["height"]),
            expected_fps=float(timeline["fps"]),
            ffprobe_binary=tools.ffprobe_binary,
        )
        add("stage1_qa", bool(stage1_qa.get("ok")), stage1_qa)
    except Exception as exc:
        add("stage1_qa", False, str(exc))
        stage1_qa = {"ok": False, "error": str(exc)}
    return {
        "ok": not issues,
        "checks": checks,
        "issues": [issue.to_dict() for issue in issues],
        "media": {
            "container": probed.container,
            "duration_seconds": probed.duration_seconds,
            "video": probed.video.__dict__ if probed.video else None,
            "audio": probed.audio.__dict__ if probed.audio else None,
        },
        "stage1_qa": stage1_qa,
    }
