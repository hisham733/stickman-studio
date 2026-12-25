"""Real integration tests for both Stage 6 Stage 3/4 review policies."""

from __future__ import annotations

import json
import shutil
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.audio.models import AudioToolConfig
from stickman_studio.pipeline.audio.probe import decoded_video_frame_fingerprint
from stickman_studio.pipeline.production import gates as gates_module
from stickman_studio.pipeline.production import service as service_module
from stickman_studio.pipeline.production.capabilities import inspect_capabilities
from stickman_studio.pipeline.production.models import ProductionRequest
from stickman_studio.pipeline.production.planner import build_plan
from stickman_studio.pipeline.production.service import run_production
from stickman_studio.pipeline.production.workspace import ProductionWorkspace
from stickman_studio.pipeline.review.sheets import apply_review_decision
from stickman_studio.pipeline.stills.models import (
    BatchStillsRequest,
    StillsConfig,
    StillSelection,
)
from stickman_studio.pipeline.stills.supervisor import supervise_stills
from tests.fixtures.production.production_factory import (
    make_small_production,
    make_stage5_handoff,
    make_synthetic_video,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
ENTRY_ROOT = REPO_ROOT / "remotion-entry"


def _require_ffmpeg() -> None:
    if shutil.which("ffmpeg") is None or shutil.which("ffprobe") is None:
        pytest.fail("ffmpeg/ffprobe required for Stage 6 policy integration")


def _make_stage3_review(root: Path, production: Path) -> tuple[Path, Path, str]:
    stills_config = StillsConfig(
        remotion_cli=ENTRY_ROOT / "node_modules" / "@remotion" / "cli" / "remotion-cli.js",
        remotion_entry=ENTRY_ROOT / "src" / "index.ts",
        remotion_entry_root=ENTRY_ROOT,
        node_binary="node",
        timeout_seconds=120.0,
        max_retries=0,
        termination_grace_seconds=1.0,
        cache_dir=root / "stills-cache",
        protected_roots=(),
    )
    stills_request = BatchStillsRequest(
        production_path=production,
        selection=StillSelection(frames=(5,)),
        composition="StudioPreview",
        image_format="png",
        run_dir=root / "stage3-run",
    )
    stills = supervise_stills(stills_config, stills_request, project_root=root)
    assert stills.status == "completed", stills.jobs
    job_id = stills.jobs[0].job.job_id
    review_root = root / "review"
    outcome = apply_review_decision(
        stills.run_dir,
        [job_id],
        "approve",
        reviewer="stage6-test",
        review_root=review_root,
        project_root=root,
    )
    assert outcome.counts["approved"] == 1
    return stills.run_dir, review_root, job_id


def _identity(tmp_path: Path, production: Path, handoff: Path, video: Path, caps: Any) -> Path:
    seed_request = ProductionRequest(
        production_path=production,
        review_policy="not_required",
        audio_handoff_path=handoff,
        output_path=tmp_path / "seed-out.mp4",
        run_dir=tmp_path / "seed-run",
        workspace_root=tmp_path / "seed-ws",
        project_root=tmp_path,
    )
    ws = ProductionWorkspace.open(seed_request)
    plan, _ = build_plan(seed_request, ws, caps)
    fp = decoded_video_frame_fingerprint(video, tools=AudioToolConfig())
    identity = service_module._identity_for(
        plan, seed_request, video, fp.fingerprint, fp.frame_count
    )
    path = tmp_path / "video-identity.json"
    path.write_text(json.dumps(identity.to_dict()), encoding="utf-8")
    return path


def test_real_required_policy_and_not_required_policy(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _require_ffmpeg()
    production = make_small_production(tmp_path / "prod.json")
    handoff, _ = make_stage5_handoff(tmp_path / "audio", duration=1.0)
    video = make_synthetic_video(tmp_path / "video.mp4", duration=1.0)
    probe_request = ProductionRequest(
        production_path=production,
        review_policy="not_required",
        audio_handoff_path=handoff,
        output_path=tmp_path / "probe-out.mp4",
        run_dir=tmp_path / "probe-run",
        workspace_root=tmp_path / "probe-ws",
        project_root=tmp_path,
    )
    caps = inspect_capabilities(
        probe_request,
        ProductionWorkspace.open(probe_request),
        production_path=production,
    )
    assert caps.ok, caps.missing_capabilities
    identity = _identity(tmp_path, production, handoff, video, caps)

    stage3_dir, review_root, _job_id = _make_stage3_review(tmp_path / "prereq", production)

    def fail_render(*args: Any, **kwargs: Any) -> Any:
        raise AssertionError("valid reuse identity must avoid video rendering")

    monkeypatch.setattr(service_module, "render_video_only", fail_render)

    # required_for_selected: real Stage 3 + approved Stage 4 frame -> passes.
    required_request = ProductionRequest(
        production_path=production,
        review_policy="required_for_selected",
        review_selected_frames=(5,),
        stage3_run_dir=stage3_dir,
        review_root=review_root,
        audio_handoff_path=handoff,
        output_path=tmp_path / "required-out.mp4",
        run_dir=tmp_path / "required-run",
        workspace_root=tmp_path / "required-ws",
        project_root=tmp_path,
        reuse_video_path=video,
        reuse_video_identity_path=identity,
    )
    required = run_production(required_request, capabilities=caps)
    assert required.status == "completed", required.issues
    gates = {g.gate: g for g in required.gate_results}
    assert gates["G3-stage3"].status == "passed"
    assert gates["G4-review"].status == "passed"
    assert required.video_reused is True
    assert Path(str(required.output_path)).is_file()

    # required_for_selected with missing Stage 4 approval path fails, no output.
    bad_required = ProductionRequest(
        production_path=production,
        review_policy="required_for_selected",
        review_selected_frames=(5,),
        stage3_run_dir=stage3_dir,
        review_root=tmp_path / "missing-review-root",
        audio_handoff_path=handoff,
        output_path=tmp_path / "bad-required-out.mp4",
        run_dir=tmp_path / "bad-required-run",
        workspace_root=tmp_path / "bad-required-ws",
        project_root=tmp_path,
        reuse_video_path=video,
        reuse_video_identity_path=identity,
    )
    bad = run_production(bad_required, capabilities=caps)
    assert bad.status == "failed"
    assert {g.gate: g.status for g in bad.gate_results}["G4-review"] == "failed"
    assert not Path(str(bad_required.output_path)).exists()

    # not_required: missing Stage 3/4 artifacts are not read and G3/G4 not_applicable.
    def fail_read(*args: Any, **kwargs: Any) -> Any:
        raise AssertionError("not_required must never read Stage 3/4 artifacts")

    monkeypatch.setattr(gates_module, "read_stage3_snapshot", fail_read)
    monkeypatch.setattr(gates_module, "read_review_status", fail_read)
    not_required_request = ProductionRequest(
        production_path=production,
        review_policy="not_required",
        stage3_run_dir=tmp_path / "missing-stage3",
        review_root=tmp_path / "missing-review",
        audio_handoff_path=handoff,
        output_path=tmp_path / "not-required-out.mp4",
        run_dir=tmp_path / "not-required-run",
        workspace_root=tmp_path / "not-required-ws",
        project_root=tmp_path,
        reuse_video_path=video,
        reuse_video_identity_path=identity,
    )
    not_required = run_production(not_required_request, capabilities=caps)
    assert not_required.status == "completed", not_required.issues
    gates2 = {g.gate: g for g in not_required.gate_results}
    assert gates2["G3-stage3"].status == "not_applicable"
    assert gates2["G4-review"].status == "not_applicable"
    assert gates2["G5-audio"].status == "passed"
    assert not_required.video_reused is True
    assert Path(str(not_required.output_path)).is_file()
