"""Unit tests for required_for_selected and not_required Stage 3/4 policies."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.manifest import canonical_sha256
from stickman_studio.pipeline.production import gates as gates_module
from stickman_studio.pipeline.production.gates import evaluate_gates
from stickman_studio.pipeline.production.models import (
    CapabilityReport,
    GateResult,
    ProductionPlan,
    ProductionRequest,
)
from stickman_studio.pipeline.production.workspace import ProductionWorkspace
from stickman_studio.pipeline.review.models import (
    ReviewStatusItem,
    ReviewStatusReport,
    Stage3RunSnapshot,
    Stage3StillRecord,
)
from stickman_studio.utils.files import sha256_file


def _workspace_and_plan(
    tmp_path: Path, *, policy: str, selected: tuple[int, ...] = (5,)
) -> tuple[ProductionRequest, ProductionWorkspace, ProductionPlan, CapabilityReport]:
    project = tmp_path
    run_dir = tmp_path / "run"
    request = ProductionRequest(
        production_path=tmp_path / "source-production.json",
        review_policy=policy,
        review_selected_frames=selected,
        stage3_run_dir=None,
        review_root=None,
        audio_handoff_path=tmp_path / "handoff.json",
        output_path=tmp_path / "out.mp4",
        run_dir=run_dir,
        workspace_root=tmp_path / "production-workspace",
        project_root=project,
    )
    workspace = ProductionWorkspace.open(request)
    payload = {"schemaVersion": "1.0", "id": "p", "title": "P", "characters": {}, "shots": []}
    snapshot = workspace.inputs_dir / "production.json"
    snapshot.write_text('{"id":"p"}', encoding="utf-8")
    caps = CapabilityReport(
        node_version="v20",
        remotion_version="4",
        remotion_cli_version="4",
        compositions=("StudioPreview", "StudioFilm"),
        templates=("dialogue",),
        characters=("hero",),
        props=(),
        backdrops=("desert",),
        studio_preview_is_studio_film=True,
        shared_shot_renderer_path=True,
        muted_supported=True,
        stage2_source_tree_sha256="a" * 64,
        toolchain_fingerprint="b" * 64,
        audio_toolchain={},
        timeline={
            "durationInFrames": 30,
            "fps": 30,
            "width": 160,
            "height": 240,
            "duration_seconds": 1.0,
        },
    )
    plan = ProductionPlan(
        schema_version="1.0",
        invocation_id=workspace.invocation_id,
        run_id=workspace.run_id,
        project_id="p",
        production_snapshot_path=str(snapshot.resolve()),
        production_sha256=sha256_file(snapshot),
        production_canonical_sha256=canonical_sha256(payload),
        production_generated=False,
        timeline=caps.timeline,
        review_policy=policy,
        selected_review_frames=selected if policy == "required_for_selected" else (),
        stage3_run_dir=None,
        review_root=None,
        audio_handoff_path=str((tmp_path / "handoff.json").resolve()),
        output_path=str((tmp_path / "out.mp4").resolve()),
        reuse_video_path=None,
        workspace_root=str(workspace.workspace_root),
        run_dir=str(workspace.root),
        render_settings={},
        audio_tools={},
        stage2_source_tree_sha256=caps.stage2_source_tree_sha256,
        toolchain_fingerprint=caps.toolchain_fingerprint,
        capability_report=caps.to_dict(),
        audio_handoff_fingerprint=None,
        gate_expectations={},
    )
    return request, workspace, plan, caps


def _snapshot(plan: ProductionPlan, job_id: str = "0123456789abcdef") -> Stage3RunSnapshot:
    record = Stage3StillRecord(
        job_id=job_id,
        input_digest="c" * 64,
        frame=5,
        shot_id="shot-00",
        shot_index=0,
        template_id="dialogue",
        local_frame=5,
        expected_width=160,
        expected_height=240,
        image_format="png",
        source_status="succeeded",
        source_valid=True,
        output_path="/tmp/still.png",
        output_sha256="d" * 64,
        output_size_bytes=10,
        relative_output="stills/still.png",
    )
    return Stage3RunSnapshot(
        run_id="run",
        run_dir="/tmp/run",
        project_id=plan.project_id,
        production_sha256=plan.production_canonical_sha256,
        production_title="P",
        source_file_sha256=plan.production_sha256,
        source_file_size=10,
        composition="StudioPreview",
        image_format="png",
        manifest_path="/tmp/manifest.json",
        report_path="/tmp/report.json",
        plan_path="/tmp/plan.json",
        records=(record,),
    )


def _review_status(job_id: str, state: str) -> ReviewStatusReport:
    item = ReviewStatusItem(
        job_id=job_id,
        frame=5,
        shot_id="shot-00",
        shot_index=0,
        template_id="dialogue",
        local_frame=5,
        source_status="succeeded",
        source_valid=True,
        approval_state=state,  # type: ignore[arg-type]
        approval_key="k",
        logical_key="l",
        output_sha256="d" * 64,
    )
    return ReviewStatusReport(
        invocation_id="inv",
        run_id="run",
        run_dir="/tmp/run",
        project_id="p",
        production_sha256="x",
        source_file_sha256="y",
        composition="StudioPreview",
        image_format="png",
        review_root="/tmp/review",
        items=(item,),
        counts={state: 1, "total": 1},
    )


def _gate_by_name(results: tuple[GateResult, ...], name: str) -> GateResult:
    return next(result for result in results if result.gate == name)


def test_required_for_selected_requires_stage3_stage4_and_approved_frames(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(gates_module, "check_handoff_for_gate", lambda *a, **k: (None, [], {}))

    request, workspace, plan, caps = _workspace_and_plan(tmp_path, policy="required_for_selected")
    request = request.__class__(
        **{
            **request.__dict__,
            "stage3_run_dir": tmp_path / "stage3",
            "review_root": tmp_path / "review",
        }
    )
    plan = plan.__class__(
        **{
            **plan.__dict__,
            "stage3_run_dir": str((tmp_path / "stage3").resolve()),
            "review_root": str((tmp_path / "review").resolve()),
        }
    )
    job_id = "0123456789abcdef"
    snapshot = _snapshot(plan, job_id)
    monkeypatch.setattr(
        gates_module, "read_stage3_snapshot", lambda run_dir, **kwargs: (snapshot, None)
    )
    monkeypatch.setattr(
        gates_module,
        "read_review_status",
        lambda run_dir, review_root, req: (_review_status(job_id, "approved"), None),
    )
    evaluation = evaluate_gates(plan, request, caps, workspace)
    assert evaluation.ok
    assert _gate_by_name(evaluation.gate_results, "G3-stage3").status == "passed"
    assert _gate_by_name(evaluation.gate_results, "G4-review").status == "passed"

    # Unapproved selected frame fails G4.
    monkeypatch.setattr(
        gates_module,
        "read_review_status",
        lambda run_dir, review_root, req: (_review_status(job_id, "needs_review"), None),
    )
    unapproved = evaluate_gates(plan, request, caps, workspace)
    assert not unapproved.ok
    assert _gate_by_name(unapproved.gate_results, "G4-review").status == "failed"
    assert any(
        issue.code == "review_not_approved"
        for issue in _gate_by_name(unapproved.gate_results, "G4-review").issues
    )

    # Missing Stage 3 run fails G3.
    missing_request = request.__class__(**{**request.__dict__, "stage3_run_dir": None})
    missing = evaluate_gates(plan, missing_request, caps, workspace)
    assert _gate_by_name(missing.gate_results, "G3-stage3").status == "failed"
    assert any(
        issue.code == "stage3_required_missing"
        for issue in _gate_by_name(missing.gate_results, "G3-stage3").issues
    )


def test_not_required_marks_g3_g4_not_applicable_and_never_reads_stage3_stage4(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(gates_module, "check_handoff_for_gate", lambda *a, **k: (None, [], {}))

    def fail_read(*args: Any, **kwargs: Any) -> Any:
        raise AssertionError("not_required must not read Stage 3/4 artifacts")

    monkeypatch.setattr(gates_module, "read_stage3_snapshot", fail_read)
    monkeypatch.setattr(gates_module, "read_review_status", fail_read)
    request, workspace, plan, caps = _workspace_and_plan(
        tmp_path, policy="not_required", selected=(5,)
    )
    # Supplied Stage 3/4 paths are ignored for not_required, even if absent.
    request = request.__class__(
        **{
            **request.__dict__,
            "stage3_run_dir": tmp_path / "missing-stage3",
            "review_root": tmp_path / "missing-review",
        }
    )
    evaluation = evaluate_gates(plan, request, caps, workspace)
    assert evaluation.ok
    g3 = _gate_by_name(evaluation.gate_results, "G3-stage3")
    g4 = _gate_by_name(evaluation.gate_results, "G4-review")
    assert g3.status == "not_applicable"
    assert g4.status == "not_applicable"
    assert g3.metadata["reason"] == "review_policy=not_required"
    assert g4.metadata["reason"] == "review_policy=not_required"
    assert not g3.issues and not g4.issues
    assert any(result.status == "not_applicable" for result in evaluation.gate_results)
