"""Complete Stage 3 -> Stage 4 -> Stage 5 -> Stage 6 real workflow benchmark harness."""

from __future__ import annotations

import argparse
import json
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from stickman_studio.pipeline.audio.models import AudioProfile
from stickman_studio.pipeline.production.models import ProductionRequest
from stickman_studio.pipeline.production.service import run_production
from stickman_studio.pipeline.review.models import ContactSheetOptions, ContactSheetRequest
from stickman_studio.pipeline.review.sheets import (
    apply_review_decision,
    build_contact_sheets,
)
from stickman_studio.pipeline.stills.models import (
    BatchStillsRequest,
    StillsConfig,
    StillSelection,
)
from stickman_studio.pipeline.stills.supervisor import supervise_stills
from tests.fixtures.production.production_factory import (
    make_small_production,
    make_stage5_handoff,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
ENTRY_ROOT = REPO_ROOT / "remotion-entry"


def _iso() -> str:
    return datetime.now(UTC).isoformat(timespec="milliseconds")


def _timing_payload(scope: str, started: str, ended: str, seconds: float) -> dict[str, Any]:
    return {
        "scope": scope,
        "started_at": started,
        "ended_at": ended,
        "elapsed_seconds": round(seconds, 6),
    }


def run_benchmark(
    work_dir: Path,
    *,
    duration_seconds: float = 60.0,
    width: int = 1080,
    height: int = 1920,
    fps: int = 30,
    review_policy: str = "required_for_selected",
    authoring_seconds: float | None = None,
    review_seconds: float | None = None,
) -> dict[str, Any]:
    work_dir = work_dir.expanduser().resolve()
    work_dir.mkdir(parents=True, exist_ok=True)
    frames = int(round(duration_seconds * fps))
    production = make_small_production(
        work_dir / "production.json",
        production_id="stage6-benchmark",
        frames=frames,
        fps=fps,
        width=width,
        height=height,
        shots=2,
    )
    workflow_started = time.monotonic()
    prerequisite_timings: list[Path] = []

    stage3_run: Path | None = None
    review_root: Path | None = None
    if review_policy == "required_for_selected":
        started_at = _iso()
        started = time.monotonic()
        config = StillsConfig(
            remotion_cli=ENTRY_ROOT / "node_modules" / "@remotion" / "cli" / "remotion-cli.js",
            remotion_entry=ENTRY_ROOT / "src" / "index.ts",
            remotion_entry_root=ENTRY_ROOT,
            node_binary="node",
            max_workers=1,
            timeout_seconds=240.0,
            max_retries=0,
            termination_grace_seconds=1.0,
            cache_dir=work_dir / "stills-cache",
            protected_roots=(),
        )
        selected = (min(30, frames - 1), min(frames // 2 + 30, frames - 1))
        stills = supervise_stills(
            config,
            BatchStillsRequest(
                production_path=production,
                selection=StillSelection(frames=selected),
                composition="StudioPreview",
                image_format="png",
                run_dir=work_dir / "stage3-run",
            ),
            project_root=work_dir,
        )
        stage3_run = Path(stills.run_dir)
        stage3_elapsed = time.monotonic() - started
        ended_at = _iso()
        if stills.status != "completed":
            raise RuntimeError(f"Stage 3 prerequisite failed: {stills.jobs}")
        timing_path = work_dir / "stage3-timing.json"
        timing_path.write_text(
            json.dumps(_timing_payload("stage3", started_at, ended_at, stage3_elapsed)),
            encoding="utf-8",
        )
        prerequisite_timings.append(timing_path)

        started_at = _iso()
        started = time.monotonic()
        review_root = work_dir / "review"
        build_contact_sheets(
            ContactSheetRequest(
                run_dir=stage3_run,
                review_root=review_root,
                options=ContactSheetOptions(columns=2, rows=1),
                project_root=work_dir,
            )
        )
        job_ids = [job.job.job_id for job in stills.jobs]
        outcome = apply_review_decision(
            stage3_run,
            job_ids,
            "approve",
            reviewer="benchmark-external",
            review_root=review_root,
            project_root=work_dir,
        )
        if outcome.counts.get("approved") != len(job_ids):
            raise RuntimeError("Stage 4 prerequisite approvals did not pass")
        stage4_elapsed = time.monotonic() - started
        ended_at = _iso()
        timing_path = work_dir / "stage4-timing.json"
        timing_path.write_text(
            json.dumps(_timing_payload("stage4", started_at, ended_at, stage4_elapsed)),
            encoding="utf-8",
        )
        prerequisite_timings.append(timing_path)

    started_at = _iso()
    started = time.monotonic()
    handoff, _ = make_stage5_handoff(
        work_dir / "stage5-audio",
        duration=duration_seconds,
        profile=AudioProfile.streaming(),
    )
    stage5_elapsed = time.monotonic() - started
    ended_at = _iso()
    timing_path = work_dir / "stage5-timing.json"
    timing_path.write_text(
        json.dumps(_timing_payload("stage5", started_at, ended_at, stage5_elapsed)),
        encoding="utf-8",
    )
    prerequisite_timings.append(timing_path)

    request = ProductionRequest(
        production_path=production,
        review_policy=review_policy,
        review_selected_frames=(min(30, frames - 1), min(frames // 2 + 30, frames - 1))
        if review_policy == "required_for_selected"
        else (),
        stage3_run_dir=stage3_run,
        review_root=review_root,
        audio_handoff_path=handoff,
        output_path=work_dir / "final.mp4",
        run_dir=work_dir / "production-run",
        workspace_root=work_dir / "production-workspace",
        project_root=work_dir,
        prerequisite_timing_paths=tuple(prerequisite_timings),
        authoring_seconds=authoring_seconds,
        review_seconds=review_seconds,
    )
    stage6_started = time.monotonic()
    report = run_production(request)
    stage6_elapsed = time.monotonic() - stage6_started
    workflow_elapsed = time.monotonic() - workflow_started
    return {
        "workflow_seconds": round(workflow_elapsed, 6),
        "stage6_wall_seconds": round(stage6_elapsed, 6),
        "review_policy": review_policy,
        "frames": frames,
        "fps": fps,
        "width": width,
        "height": height,
        "duration_seconds": duration_seconds,
        "prerequisite_timings": [str(path) for path in prerequisite_timings],
        "authoring_seconds_supplied": authoring_seconds,
        "review_seconds_supplied": review_seconds,
        "stage6_report": report.to_dict(),
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--work-dir", type=Path, required=True)
    parser.add_argument("--duration-seconds", type=float, default=60.0)
    parser.add_argument("--width", type=int, default=1080)
    parser.add_argument("--height", type=int, default=1920)
    parser.add_argument("--fps", type=int, default=30)
    parser.add_argument(
        "--review-policy",
        choices=("required_for_selected", "not_required"),
        default="required_for_selected",
    )
    parser.add_argument("--authoring-seconds", type=float, default=None)
    parser.add_argument("--review-seconds", type=float, default=None)
    args = parser.parse_args()
    result = run_benchmark(
        args.work_dir,
        duration_seconds=args.duration_seconds,
        width=args.width,
        height=args.height,
        fps=args.fps,
        review_policy=args.review_policy,
        authoring_seconds=args.authoring_seconds,
        review_seconds=args.review_seconds,
    )
    print(json.dumps(result, indent=2, default=str))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
