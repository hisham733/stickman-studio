"""Stage 7.7.4 non-render tests: review planning, motion plan, reporting."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.review.planning import (
    plan_contact_sheet_workflow,
    plan_motion_review,
    plan_visual_review,
)
from stickman_studio.pipeline.workflow import (
    build_workflow_status,
    command_report,
    command_review,
    command_status,
)
from stickman_studio.pipeline.workflow import commands as workflow_commands
from stickman_studio.pipeline.workflow.__main__ import _build_parser, main
from tests.fixtures.workflow.workflow_factory import (
    add_audio_handoff,
    add_completed_stage6,
    add_review,
    add_stage3_run,
    make_fresh_production,
    write_json,
)


def _parse(command: str, *extra: str) -> Any:
    return _build_parser().parse_args([command, *extra])


def _planning_payload() -> dict[str, Any]:
    return {
        "schemaVersion": "1.0",
        "id": "planning-fixture",
        "title": "Planning Fixture",
        "fps": 30,
        "width": 1080,
        "height": 1920,
        "characters": {
            "hero": {"defaultPose": "stand", "defaultMotion": "idle"},
            "partner": {"defaultPose": "stand", "defaultMotion": "idle"},
        },
        "shots": [
            {
                "id": "s1-establishing",
                "template": "establishing",
                "backdrop": "street",
                "durationInFrames": 100,
                "caption": "Opening caption",
                "characters": [{"characterId": "hero", "pose": "stand"}],
            },
            {
                "id": "s2-action",
                "template": "action",
                "backdrop": "street",
                "durationInFrames": 80,
                "caption": "Action caption",
                "cameraMotion": "pan",
                "characters": [
                    {
                        "characterId": "hero",
                        "pose": "jump",
                        "motion": "run",
                    }
                ],
                "props": [{"propId": "lantern", "manipulated": True}],
            },
            {
                "id": "s3-transition",
                "template": "transition",
                "backdrop": "warehouse",
                "durationInFrames": 40,
                "caption": "Transition caption",
                "scene": 2,
            },
            {
                "id": "s4-reveal",
                "template": "reveal",
                "backdrop": "warehouse",
                "durationInFrames": 60,
                "scene": 2,
                "caption": "Reveal caption",
                "dialogue": [{"speakerId": "partner", "text": "Look"}],
                "timingSensitive": True,
            },
        ],
    }


def test_visual_review_planning_categories_dedupe_and_explicit_preservation() -> None:
    plan = plan_visual_review(
        _planning_payload(),
        explicit_frames=[10],
        existing_selected_frames=[10, 150],
    )
    selected = plan["selected_frames"]
    assert selected == sorted(set(selected))
    assert 10 in selected and 150 in selected
    assert 0 in selected and 279 in selected
    assert len(selected) == len(set(selected))
    assert plan["duplicates_eliminated"] > 0
    assert plan["policy"]["arbitrary_frame_limit"] is None
    assert plan["automatic_approval"] is False
    assert plan["read_only"] is True
    assert set(plan["categories_supported"]) == {
        "establishing_shots",
        "character_introductions",
        "important_actions",
        "key_poses",
        "camera_movement",
        "scene_transitions",
        "caption_readability",
        "reveal_moments",
        "high_complexity_scenes",
        "first_and_final_states",
    }
    for category in plan["categories_supported"]:
        assert plan["category_frames"][category], category
    explicit_items = [item for item in plan["recommendations"] if item["explicit"]]
    assert [item["frame"] for item in explicit_items] == [10, 150]
    # Frame 150 is both explicit and a category midpoint: represented exactly once.
    assert sum(1 for item in plan["recommendations"] if item["frame"] == 150) == 1


def test_visual_review_planning_respects_production_policy_without_capping() -> None:
    payload = _planning_payload()
    payload["reviewPolicy"] = {
        "frames": [5],
        "categories": ["reveal_moments"],
        "include_first_final": False,
        "complexity_threshold": 999,
    }
    plan = plan_visual_review(payload, explicit_frames=[3])
    assert plan["explicit_frames_preserved"] == [3, 5]
    assert 3 in plan["selected_frames"] and 5 in plan["selected_frames"]
    assert 0 not in plan["selected_frames"]
    assert 279 not in plan["selected_frames"]
    # Only reveal_moments (plus explicit frames) are selected when policy narrows categories.
    assert plan["category_frames"]["reveal_moments"]
    assert not plan["category_frames"]["establishing_shots"]
    assert plan["policy"]["policy_present"] is True

    larger = _planning_payload()
    larger["shots"] = [
        {
            "id": f"shot-{index:02d}",
            "template": "action" if index % 2 == 0 else "dialogue",
            "durationInFrames": 30,
            "caption": "caption",
            "characters": [{"characterId": "hero", "pose": "stand"}],
        }
        for index in range(30)
    ]
    unlimited = plan_visual_review(larger)
    assert len(unlimited["selected_frames"]) > 30
    assert len(unlimited["selected_frames"]) > len(larger["shots"])


def test_motion_review_planning_merges_ranges_and_never_claims_motion_quality() -> None:
    plan = plan_motion_review(
        _planning_payload(),
        explicit_ranges=[(10, 20), (15, 30), (40, 50), (51, 60)],
    )
    assert plan["motion_quality_claimed"] is False
    assert plan["stills_do_not_verify_motion"] is True
    assert plan["automatic_approval"] is False
    assert plan["targeted_previews"]["supported"] is False
    assert plan["targeted_previews"]["commands"] == []
    assert plan["full_preview"]["supported"] is False
    assert plan["full_preview"]["command"] is None
    assert plan["merged_range_count"] < plan["raw_range_count"]
    # Explicit ranges overlap/abut and are merged.
    starts = [item["start_frame"] for item in plan["ranges"]]
    assert 10 in starts and 40 in starts
    merged_10 = next(item for item in plan["ranges"] if item["start_frame"] == 10)
    assert merged_10["end_frame"] >= 30
    merged_40 = next(item for item in plan["ranges"] if item["start_frame"] == 40)
    assert merged_40["end_frame"] >= 60
    categories = {cat for item in plan["ranges"] for cat in item["categories"]}
    for expected in (
        "fast_movement",
        "camera_changes",
        "transitions",
        "object_manipulation",
        "timing_sensitive_actions",
        "audio_synchronization",
        "explicit_requested",
    ):
        assert expected in categories, expected
    assert plan["suggested_static_check_frames"]
    assert plan["full_preview"]["recommended"] is True

    short = _planning_payload()
    short["shots"] = [{"id": "only", "template": "dialogue", "durationInFrames": 60}]
    policy = {"require_full_preview": True}
    forced = plan_motion_review(short, policy=policy)
    assert forced["full_preview"]["recommended"] is True
    assert "production review policy requires full preview" in forced["full_preview"]["reasons"]


def test_contact_sheet_workflow_plan_reuses_approvals_and_plans_incremental_pages() -> None:
    plan = plan_contact_sheet_workflow(
        _planning_payload(),
        explicit_frames=[10],
        stage3_frames=[0, 100, 150],
        stage3_status="completed",
        review_status="needs_review",
        approval_counts={"approved": 1, "rejected": 0, "needs_review": 2, "approval_stale": 1},
        approved_frames=[100],
        pending_frames=[150],
        stale_frames=[180],
        rejected_frames=[],
        review_root="review",
        ledger_path="review/review-ledger.json",
        contact_sheet_report_path="review/contact-sheet.json",
        contact_sheet_report={
            "reused": False,
            "pages": [{"page_index": 1}],
            "options": {"columns": 4, "rows": 3},
        },
        page_map={0: 1, 100: 1, 150: 1, 180: 1},
        tiles_per_page=12,
    )
    assert plan["automatic_approval"] is False
    assert plan["requires_human_decision"] is True
    assert plan["preserved_approvals"]["approved_frames"] == [100]
    assert plan["preserved_approvals"]["approved_count"] == 1
    assert plan["preserved_approvals"]["preserve_valid_approvals"] is True
    assert plan["missing_or_stale_reviews"]["stale_frames"] == [180]
    assert plan["targeted_affected_pages"]["affected_pages"][0]["page_index"] == 1
    assert 150 in plan["targeted_affected_pages"]["affected_pages"][0]["frames"]
    assert 180 in plan["targeted_affected_pages"]["affected_pages"][0]["frames"]
    assert plan["incremental_changed_frame_regeneration"]["reuse_incremental_still_cache"] is True
    assert plan["incremental_changed_frame_regeneration"]["reuse_review_page_cache"] is True
    assert 10 in plan["incremental_changed_frame_regeneration"]["frames_requiring_stills"]
    assert plan["read_only"] is True


def test_review_plan_action_read_only_and_never_approves(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root, approve=False)
    ledger = root / "work" / "review" / "review-ledger.json"
    before = ledger.read_bytes() if ledger.exists() else None
    called: list[str] = []
    for name in (
        "execute_stills",
        "execute_review_sheet",
        "execute_review_decision",
        "execute_production",
    ):
        monkeypatch.setattr(
            workflow_commands,
            name,
            lambda *a, _name=name, **k: called.append(_name) or {"ok": True},
        )

    plan = command_review(root, _parse("review", "--action", "plan", "--frame", "1"))
    assert plan["ok"] is True
    assert plan["read_only"] is True
    assert plan["executed"] is False
    assert plan["automatic_approval"] is False
    assert plan["requires_human_decision"] is True
    assert plan["visual_plan"]["selected_frames"]
    assert 1 in plan["visual_plan"]["explicit_frames_preserved"]
    assert plan["commands"]["contact_sheet_command"]
    assert plan["motion_review"]["motion_quality_claimed"] is False
    assert called == []
    assert (ledger.read_bytes() if ledger.exists() else None) == before
    assert not (root / "workflow-status.json").exists()


def _enrich_completed_fixture(root: Path) -> dict[str, Any]:
    info = add_completed_stage6(root)
    # Stage 3 report: incremental metrics and cache build/browser metrics.
    stage3_report_path = root / "work" / "stage3-run" / "reports" / "stills-report.json"
    stage3_report = json.loads(stage3_report_path.read_text(encoding="utf-8"))
    stage3_report["cache_hits"] = 1
    stage3_report["counts"] = {
        "total": 2,
        "succeeded": 2,
        "cache_hit": 1,
        "adopted_existing": 0,
        "failed": 0,
        "cancelled": 0,
    }
    stage3_report["cache"] = {
        "bundle_build_ms": 200.0,
        "browser_startup_ms": 300.0,
        "bundle_lookup_ms": 1000.0,
        "still_cache_lookup_ms": 999.0,
        "still_cache_verification_ms": 999.0,
    }
    stage3_report["incremental"] = {
        "requested_still_count": 2,
        "reused_still_count": 1,
        "newly_rendered_still_count": 1,
        "cache_reused_still_count": 1,
        "adopted_existing_still_count": 0,
        "cache_lookup_ms": 10.0,
        "cache_verification_ms": 5.0,
    }
    timing_path = root / "work" / "stage3-run" / "reports" / "synthetic-timing.json"
    stage3_report["timing_json_path"] = str(timing_path)
    write_json(stage3_report_path, stage3_report)
    write_json(
        timing_path,
        {
            "schema_version": "1.0",
            "elapsed_seconds": 30.0,
            "stages": [
                {"stage": "render_still", "elapsed_seconds": 7.0},
                {"stage": "render_still", "elapsed_seconds": 8.0},
            ],
        },
    )

    # Synthetic contact-sheet report with deterministic page cache metrics.
    report_root = root / "work" / "review" / "reports" / "synthetic"
    write_json(
        report_root / "contact-sheet.json",
        {
            "schema_version": "1.0",
            "reused": False,
            "pages_reused": 1,
            "pages_rebuilt": 1,
            "options": {"columns": 4, "rows": 3},
            "pages": [{"page_index": 1}],
            "tiles": [],
            "page_cache": {"lookup_ms": 20.0, "verification_ms": 10.0},
        },
    )

    # Stage 5 master report timing blocks (non-overlapping top-level blocks).
    write_json(
        root / "work" / "stage5-report" / "audio-master-report.json",
        {
            "schema_version": "1.0",
            "status": "passed",
            "timing": {
                "validation": {"measured": True, "seconds": 2.0},
                "mixing": {"measured": True, "seconds": 3.0},
                "master_generation": {"measured": True, "seconds": 4.0},
                "post_encode_validation": {"measured": True, "seconds": 5.0},
                "remux": {"measured": False, "seconds": None},
                "video_render": {"measured": False, "seconds": None},
            },
        },
    )

    # Enriched Stage 6 report with nested timing and cache/graphics/thermal evidence.
    report_path = info["report_path"]
    stage6 = json.loads(report_path.read_text(encoding="utf-8"))
    stage6["timing"] = {
        "stage6_seconds": 100.0,
        "automated_processing_seconds": 100.0,
        "human_authoring_seconds": 20.0,
        "human_review_seconds": 30.0,
        "total_production_seconds": 150.0,
        "video_render_measured": True,
        "stage6_stages": [
            {"stage": "plan", "elapsed_seconds": 0.5},
            {"stage": "gate", "elapsed_seconds": 1.0},
            {"stage": "video_render", "elapsed_seconds": 60.0},
            {"stage": "video_only_qa", "elapsed_seconds": 5.0},
            {"stage": "audio_remux", "elapsed_seconds": 90.0},
            {"stage": "final_qa", "elapsed_seconds": 2.0},
        ],
    }
    stage6["video"]["elapsed_seconds"] = 50.0
    stage6["video"]["command"] = ["node", "remotion-cli.js", "render", "--concurrency=3"]
    stage6["remux"] = {
        "status": "passed",
        "remux_elapsed_seconds": 4.0,
        "post_validation_seconds": 3.0,
        "integrity_seconds": 6.0,
    }
    stage6["video_cache"] = {
        "cache_hit": False,
        "reason": "miss",
        "render_executed": True,
        "lookup_ms": 8.0,
        "verification_ms": 4.0,
    }
    stage6["remux_cache"] = {
        "cache_hit": True,
        "remux_reused": True,
        "remux_executed": False,
        "lookup_ms": 6.0,
        "verification_ms": 2.0,
    }
    stage6["thermal"] = {
        "enabled": True,
        "status": "ok",
        "start_temp_c": 40.0,
        "max_temp_c": 55.5,
        "end_temp_c": 42.0,
    }
    write_json(report_path, stage6)
    from dataclasses import replace

    from stickman_studio.pipeline.manifest import (
        fingerprint_file,
        load_manifest,
        write_manifest,
    )

    manifest_path = info["manifest_path"]
    manifest = load_manifest(manifest_path)
    run_dir = info["run_dir"]
    refreshed_outputs = tuple(
        fingerprint_file(run_dir / item.path, root=run_dir) for item in manifest.outputs
    )
    write_manifest(replace(manifest, outputs=refreshed_outputs), manifest_path)
    workspace = Path(stage6["workspace_dir"])
    write_json(
        workspace / "reports" / "graphics.json",
        {
            "requested": {"profile": "deterministic", "outputPolicy": "pixel_locked"},
            "resolvedProfile": "deterministic",
            "selected": {"backend": "swiftshader", "vendor": "SwiftShader"},
            "fallbackReason": None,
        },
    )
    write_json(
        workspace / "reports" / "concurrency.json",
        {"selected_concurrency": 4, "requested_concurrency": 1},
    )
    return info


def test_completed_report_values_are_deterministic_and_nested_accounting_is_correct(
    tmp_path: Path,
) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root)
    add_audio_handoff(root)
    _enrich_completed_fixture(root)
    report = command_report(root, _parse("report"))
    assert report["current_stage"] == "completed"
    assert report["production"]["id"] == "workflow-fixture"
    assert report["production"]["counts"]["shots"] == 2
    assert report["production"]["fps"] == 30
    assert report["production"]["resolution"] == {"width": 96, "height": 160}
    assert report["production"]["delivery_artifacts"]
    review = report["review"]
    assert review["requested_stills"] == 2
    assert review["newly_rendered_stills"] == 1
    assert review["reused_stills"] == 1
    assert review["rebuilt_review_pages"] == 1
    assert review["reused_review_pages"] == 1
    assert review["approvals"] == {
        "approved": 2,
        "rejected": 0,
        "pending": 0,
        "stale": 0,
        "needs_review": 0,
        "unavailable": 0,
        "total": 2,
    }
    perf = report["performance"]
    assert perf["production_wall_seconds"]["value"] == 150.0
    assert perf["production_wall_seconds"]["kind"] == "derived"
    assert perf["stage6_wall_seconds"]["value"] == 100.0
    assert perf["authoring_seconds"]["value"] == 20.0
    assert perf["review_seconds"]["value"] == 30.0
    assert perf["bundling_seconds"]["value"] == 0.2
    assert perf["browser_startup_seconds"]["value"] == 0.3
    assert perf["frame_rendering_seconds"]["value"] == 50.0
    assert perf["video_render_stage_seconds"]["value"] == 60.0
    assert perf["still_rendering_seconds"]["value"] == 15.0
    assert perf["audio_processing_seconds"]["value"] == 14.0
    assert perf["remux_seconds"]["value"] == 4.0
    # gate 1 + video_only_qa 5 + final_qa 2 + post 3 + integrity 6 = 17;
    # audio_remux stage elapsed 90 is NOT added to avoid double counting nested work.
    assert perf["validation_qa_seconds"]["value"] == 17.0
    # Still incremental (10+5) + bundle lookup 1000 + page (20+10)
    # + video (8+4) + remux (6+2) = 1065 ms = 1.065 s. The duplicate
    # still_cache_lookup_ms/verification_ms fields (999 each) are not added.
    assert perf["cache_lookup_verification_seconds"]["value"] == 1.065
    assert perf["cache_hits"]["value"] == 3
    assert perf["cache_misses"]["value"] == 3
    assert perf["effective_concurrency"]["value"] == 4
    assert perf["graphics_backend"]["backend"] == "swiftshader"
    assert perf["thermal"]["start_temp_c"]["value"] == 40.0
    assert perf["thermal"]["max_temp_c"]["value"] == 55.5
    assert perf["thermal"]["end_temp_c"]["value"] == 42.0
    assert perf["thermal"]["interruptions"]["value"] == 0
    # Unknown agent usage is unavailable, never invented.
    agent = report["agent_usage"]
    assert agent["available"] is False
    assert agent["model_identifier"]["value"] is None
    assert agent["model_identifier"]["kind"] == "unavailable"
    assert agent["input_tokens"]["value"] is None
    assert agent["request_count"]["value"] is None
    assert "not subscription quota" in agent["billing_note"]

    # Deterministic values across repeated calls (timestamps ignored).
    report2 = command_report(root, _parse("report"))
    assert report2["performance"] == report["performance"]
    assert report2["agent_usage"] == report["agent_usage"]
    assert report2["review"]["planning"] == report["review"]["planning"]
    assert report2["production"]["counts"] == report["production"]["counts"]


def test_agent_usage_evidence_and_unknown_metrics(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root)
    add_audio_handoff(root)
    _enrich_completed_fixture(root)
    write_json(
        root / "agent-usage.json",
        {
            "model": "explicit-test-model",
            "request_count": 7,
            "input_tokens": 1000,
            "cache_read_tokens": 5000,
            "cache_write_tokens": 0,
            "output_tokens": 200,
            "reasoning_tokens": 50,
            "tool_call_count": 9,
            "total_elapsed_seconds": 120.0,
            "attributed_elapsed_seconds": 90.0,
        },
    )
    report = command_report(root, _parse("report"))
    agent = report["agent_usage"]
    assert agent["available"] is True
    assert agent["model_identifier"]["value"] == "explicit-test-model"
    assert agent["request_count"]["value"] == 7
    assert agent["input_tokens"]["value"] == 1000
    assert agent["cache_read_tokens"]["value"] == 5000
    assert agent["cache_write_tokens"]["value"] == 0
    assert agent["output_tokens"]["value"] == 200
    assert agent["reasoning_tokens"]["value"] == 50
    assert agent["tool_call_count"]["value"] == 9
    assert agent["unattributed_elapsed_seconds"]["value"] == 30.0
    assert agent["unattributed_elapsed_seconds"]["kind"] == "derived"
    assert (
        "recorded" in agent["billing_note"].lower() or "cumulative" in agent["billing_note"].lower()
    )


def test_fresh_partial_thermal_aborted_and_missing_evidence_reports(tmp_path: Path) -> None:
    fresh = make_fresh_production(tmp_path / "fresh")
    fresh_report = command_report(fresh, _parse("report"))
    assert fresh_report["current_stage"] == "stills"
    assert fresh_report["review"]["requested_stills"] is None
    assert fresh_report["performance"]["production_wall_seconds"]["kind"] == "unavailable"
    assert fresh_report["performance"]["frame_rendering_seconds"]["value"] is None
    assert fresh_report["performance"]["thermal"]["available"] is False
    assert fresh_report["evidence_verification"]["state"] == "partial"
    assert fresh_report["summary"]["remaining_actions"]

    partial = make_fresh_production(tmp_path / "partial")
    add_stage3_run(partial)
    add_review(partial)
    add_audio_handoff(partial)
    info = add_completed_stage6(partial)
    info["report_path"].unlink()
    info["manifest_path"].unlink()
    info["output_path"].unlink()
    write_json(
        info["state_path"],
        {
            "run_id": "stage6-run",
            "status": "gated",
            "production_sha256": json.loads(
                (partial / "work" / "stage6-run" / "plan.json").read_text()
            )["production_sha256"],
            "production_canonical_sha256": json.loads(
                (partial / "work" / "stage6-run" / "plan.json").read_text()
            )["production_canonical_sha256"],
        },
    )
    partial_report = command_report(partial, _parse("report"))
    assert partial_report["current_stage"] == "production"
    assert partial_report["video"]["status"] == "partial"
    assert partial_report["performance"]["production_wall_seconds"]["kind"] == "unavailable"
    assert partial_report["summary"]["remaining_actions"]

    thermal = make_fresh_production(tmp_path / "thermal")
    add_stage3_run(thermal)
    add_review(thermal)
    add_audio_handoff(thermal)
    add_completed_stage6(thermal, thermal_status="aborted")
    thermal_report = command_report(thermal, _parse("report"))
    assert thermal_report["current_stage"] == "production"
    assert thermal_report["video"]["thermal_aborted"] is True
    assert thermal_report["performance"]["thermal"]["status"] == "aborted"
    assert thermal_report["performance"]["thermal"]["interruptions"]["value"] == 1
    assert thermal_report["performance"]["thermal"]["start_temp_c"]["value"] is None
    assert any(blocker["code"] == "thermal_aborted" for blocker in thermal_report["blockers"])

    corrupt = make_fresh_production(tmp_path / "corrupt")
    add_stage3_run(corrupt)
    (corrupt / "work" / "stage3-run" / "manifest.json").write_text("{bad", encoding="utf-8")
    corrupt_report = command_report(corrupt, _parse("report"))
    assert corrupt_report["evidence_verification"]["state"] == "failed"
    assert corrupt_report["production"]["counts"]["frames"] is not None
    assert corrupt_report["summary"]["failed_validations"]


def test_compact_vs_detailed_report_and_human_cli_output(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root)
    add_audio_handoff(root)
    _enrich_completed_fixture(root)
    compact = command_report(root, _parse("report"))
    detailed = command_report(root, _parse("report", "--detail"))
    assert "detailed_evidence" not in compact
    assert "detailed_evidence" in detailed
    assert compact["summary"]["next_command"]
    assert compact["summary"]["artifacts"]
    assert len(json.dumps(compact)) < len(json.dumps(detailed))
    assert detailed["detailed_evidence"]["review_planning"]["available"] is True
    assert (
        "recommendations"
        in detailed["detailed_evidence"]["review_planning"]["contact_sheet_workflow"]["visual_plan"]
    )
    assert "recommendations" not in json.dumps(compact["review"]["planning"])
    assert main(["report", str(root)]) == 0
    human = capsys.readouterr().out
    assert "Stickman Studio Production Report" in human
    assert "## Performance" in human
    assert "## Agent / Model Usage" in human
    assert "billing" in human.lower()
    assert len(human) < 12000


def test_reports_and_planning_are_read_only_and_cross_session_consistent(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root)
    add_audio_handoff(root)
    _enrich_completed_fixture(root)
    before = {
        path.relative_to(root): (path.stat().st_size, path.stat().st_mtime_ns)
        for path in root.rglob("*")
        if path.is_file()
    }
    called: list[str] = []
    for name in (
        "execute_stills",
        "execute_review_sheet",
        "execute_review_decision",
        "execute_audio",
        "execute_production",
    ):
        monkeypatch.setattr(
            workflow_commands,
            name,
            lambda *a, _name=name, **k: called.append(_name) or {"ok": True},
        )

    def forbidden_popen(*args: Any, **kwargs: Any) -> Any:
        raise AssertionError("unexpected subprocess/browser/renderer spawn")

    monkeypatch.setattr("subprocess.Popen", forbidden_popen)
    status = command_status(root, _parse("status"))
    report = command_report(root, _parse("report"))
    plan = command_review(root, _parse("review", "--action", "plan"))
    assert called == []
    after = {
        path.relative_to(root): (path.stat().st_size, path.stat().st_mtime_ns)
        for path in root.rglob("*")
        if path.is_file()
    }
    assert after == before
    assert not (root / "workflow-status.json").exists()
    assert not (root / "workflow-report.json").exists()
    assert report["current_stage"] == status["current_stage"]
    assert report["completed_stages"] == status["completed_stages"]
    assert report["pending_operations"] == status["pending_operations"]
    assert report["next_valid_command"] == status["next_valid_command"]
    assert report["next_recommended_action"] == status["next_recommended_action"]
    assert report["evidence_verification"]["state"] == status["evidence_verification"]["state"]
    assert report["summary"]["production"] == status["summary"]["production"]
    assert plan["ok"] is True
    # Explicit --write is the only report/status output path.
    command_report(root, _parse("report", "--write"))
    assert (root / "workflow-report.json").is_file()
    assert (root / "workflow-report.md").is_file()
    written = json.loads((root / "workflow-report.json").read_text(encoding="utf-8"))
    assert written["schema_version"] == "1.0"
    assert command_report(root, _parse("report"))["read_only"] is True

    # Fresh CLI process sees the same derived report values.
    code = main(["report", str(root), "--json"])
    assert code == 0


def test_incremental_review_stale_decisions_and_preserved_approvals(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root, approve=False)
    from stickman_studio.pipeline.review.sheets import apply_review_decision
    from stickman_studio.pipeline.review.source import load_stage3_run

    snapshot = load_stage3_run(root / "work" / "stage3-run")
    first_job = snapshot.records[0].job_id
    apply_review_decision(
        root / "work" / "stage3-run",
        [first_job],
        "approve",
        reviewer="test",
        note="approved first",
        review_root=root / "work" / "review",
        project_root=root,
    )
    status = build_workflow_status(root)
    assert status["review_status"]["counts"]["approved"] == 1
    assert status["review_status"]["counts"]["needs_review"] == 1
    plan = command_review(root, _parse("review", "--action", "plan"))
    workflow_plan = plan["contact_sheet_workflow"]
    assert workflow_plan["preserved_approvals"]["approved_frames"] == [1]
    assert status["review_status"]["pending_frames"] == [2]
    assert 1 in workflow_plan["preserved_approvals"]["approved_frames"]

    # Mark the ledger entry stale by rotating its approval key.
    ledger_path = root / "work" / "review" / "review-ledger.json"
    ledger = json.loads(ledger_path.read_text(encoding="utf-8"))
    for index, (key, entry) in enumerate(list(ledger["entries"].items())):
        new_key = f"{index + 5:064x}"
        entry["approval_key"] = new_key
        ledger["entries"][new_key] = entry
        del ledger["entries"][key]
    write_json(ledger_path, ledger)
    stale_status = build_workflow_status(root)
    assert stale_status["review_status"]["counts"]["approval_stale"] == 1
    stale_plan = command_review(root, _parse("review", "--action", "plan"))
    stale_workflow = stale_plan["contact_sheet_workflow"]
    assert stale_workflow["missing_or_stale_reviews"]["stale_frames"] == [1]
    assert stale_workflow["preserved_approvals"]["approved_count"] == 0
    assert stale_plan["automatic_approval"] is False


def test_fresh_process_report_and_status_consistency(tmp_path: Path) -> None:
    import os
    import subprocess
    import sys

    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root)
    add_audio_handoff(root)
    _enrich_completed_fixture(root)
    repo_root = Path(__file__).resolve().parents[2]
    env = os.environ.copy()
    env["PYTHONPATH"] = str(repo_root / "src")
    outputs: dict[str, dict[str, Any]] = {}
    for command in ("status", "report"):
        result = subprocess.run(
            [
                sys.executable,
                "-m",
                "stickman_studio.pipeline.workflow",
                command,
                str(root),
                "--json",
            ],
            cwd=tmp_path,
            env=env,
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        )
        assert result.returncode == 0, result.stderr
        outputs[command] = json.loads(result.stdout)
    status = outputs["status"]
    report = outputs["report"]
    assert report["current_stage"] == status["current_stage"]
    assert report["completed_stages"] == status["completed_stages"]
    assert report["pending_operations"] == status["pending_operations"]
    assert report["next_valid_command"] == status["next_valid_command"]
    assert report["summary"]["production"] == status["summary"]["production"]
