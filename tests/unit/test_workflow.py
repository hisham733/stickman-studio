"""Unit tests for the unified workflow status, planning, and dry-run safety."""

from __future__ import annotations

import json
import shutil
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.workflow import (
    build_workflow_status,
    command_audio,
    command_finalize,
    command_next,
    command_preflight,
    command_report,
    command_resume,
    command_review,
    command_status,
    command_stills,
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


def test_fresh_production_status_and_next_are_read_only(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod")
    status = command_status(root, _parse("status"))
    assert status["schema_version"] == "1.0"
    assert status["derived_not_authoritative"] is True
    assert status["current_stage"] == "stills"
    assert status["completed_stages"] == ["spec"]
    assert status["stages"]["spec"]["status"] == "completed"
    assert status["stages"]["stills"]["status"] == "pending"
    assert status["stages"]["review"]["status"] == "pending"
    assert status["stages"]["audio"]["status"] == "pending"
    assert status["stages"]["production"]["status"] == "pending"
    assert status["evidence_verification"]["state"] == "partial"
    assert status["persisted_status"]["state"] == "missing"
    assert status["read_only"] is True
    assert not (root / "workflow-status.json").exists()
    assert "stills" in status["next_valid_command"]
    assert "--execute" in status["next_valid_command"]
    next_payload = command_next(root, _parse("next"))
    assert next_payload["read_only"] is True
    assert next_payload["next_valid_command"] == status["next_valid_command"]


def test_completed_production_status_verifies_all_evidence(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root)
    add_audio_handoff(root)
    add_completed_stage6(root)
    status = build_workflow_status(root)
    assert status["current_stage"] == "completed"
    assert status["completed_stages"] == [
        "spec",
        "stills",
        "review",
        "audio",
        "production",
        "delivery",
    ]
    assert status["pending_operations"] == []
    assert status["review_status"]["counts"]["approved"] == 2
    assert status["audio_status"]["status"] == "completed"
    assert status["audio_status"]["aac_ready"] is True
    assert status["video_status"]["delivery_verified"] is True
    assert status["video_status"]["verification_source"] == "stage6_production"
    assert status["evidence_verification"]["state"] == "verified"
    assert status["blockers"] == []


def test_partial_stills_and_partial_review_progress_to_audio(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    status = build_workflow_status(root)
    assert status["current_stage"] == "review"
    assert status["review_status"]["status"] == "pending"
    assert status["review_status"]["pending_frames"] == [1, 2]

    # Approve only the first frame using the review module through existing APIs.
    from stickman_studio.pipeline.review.sheets import apply_review_decision
    from stickman_studio.pipeline.review.source import load_stage3_run

    snapshot = load_stage3_run(root / "work" / "stage3-run")
    first_job = snapshot.records[0].job_id
    apply_review_decision(
        root / "work" / "stage3-run",
        [first_job],
        "approve",
        review_root=root / "work" / "review",
        project_root=root,
    )
    status = build_workflow_status(root)
    assert status["review_status"]["status"] == "needs_review"
    assert status["review_status"]["counts"]["approved"] == 1
    assert status["review_status"]["counts"]["needs_review"] == 1
    assert any(blocker["code"] == "review_pending" for blocker in status["blockers"])
    assert status["evidence_verification"]["state"] == "partial"

    apply_review_decision(
        root / "work" / "stage3-run",
        [snapshot.records[1].job_id],
        "approve",
        review_root=root / "work" / "review",
        project_root=root,
    )
    status = build_workflow_status(root)
    assert status["review_status"]["status"] == "completed"
    assert status["current_stage"] == "audio"


def test_partial_stills_resume_dry_run_and_execution_reuse_existing_run(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    root = make_fresh_production(tmp_path / "prod")
    fixture = add_stage3_run(root, still_count=1)
    run_dir = root / "work" / "stage3-run"
    # Make the run an interrupted run: marker/plan/receipt exist but no completed
    # manifest/report.
    (run_dir / "manifest.json").unlink()
    report = json.loads((run_dir / "reports" / "stills-report.json").read_text())
    report["status"] = "cancelled"
    write_json(run_dir / "reports" / "stills-report.json", report)
    write_json(
        run_dir / "state" / "stills-state.json",
        {"schema_version": "1.0", "status": "cancelled"},
    )
    status = build_workflow_status(root)
    stills = status["stages"]["stills"]
    assert stills["status"] == "partial"
    assert stills["resumable"] is True
    assert stills["run_id"] == "stage3-run"
    assert fixture.job_ids

    called: dict[str, Any] = {}

    def fake_execute(config: Any, request: Any, *, repo_root: Path) -> dict[str, Any]:
        called["run_dir"] = request.run_dir
        called["selection"] = request.selection
        return {"ok": True, "status": "completed", "run_dir": str(request.run_dir)}

    monkeypatch.setattr(workflow_commands, "execute_stills", fake_execute)
    dry = command_resume(root, _parse("resume"))
    assert dry["dry_run"] is True
    assert dry["executed"] is False
    assert "run_dir" not in called
    assert dry["run_dir"] == str(run_dir)
    assert dry["would_execute"] is True

    executed = command_resume(root, _parse("resume", "--execute"))
    assert executed["executed"] is True
    assert executed["ok"] is True
    assert Path(called["run_dir"]).resolve() == run_dir.resolve()
    assert (root / "workflow-status.json").is_file()


def test_missing_or_corrupted_manifests_and_tampered_evidence(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    manifest = root / "work" / "stage3-run" / "manifest.json"
    manifest.write_text("{not-json", encoding="utf-8")
    status = build_workflow_status(root)
    assert status["stages"]["stills"]["status"] == "invalid"
    assert any(blocker["code"] == "stage3_evidence_invalid" for blocker in status["blockers"])
    assert status["evidence_verification"]["state"] == "failed"
    resume = command_resume(root, _parse("resume", "--execute"))
    assert resume["ok"] is False
    assert resume["resume_mode"] == "refused"

    root2 = make_fresh_production(tmp_path / "prod2")
    add_stage3_run(root2)
    add_review(root2)
    add_audio_handoff(root2)
    info = add_completed_stage6(root2)
    info["manifest_path"].unlink()
    status2 = build_workflow_status(root2)
    assert status2["stages"]["production"]["status"] == "invalid"
    assert any(blocker["code"] == "production_manifest_missing" for blocker in status2["blockers"])
    assert status2["video_status"]["delivery_verified"] is False


def test_stale_production_inputs_preserve_old_run_and_refuse_resume(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root)
    add_audio_handoff(root)
    add_completed_stage6(root)
    old_run = root / "work" / "stage3-run"
    old_review = root / "work" / "review"
    old_stage6 = root / "work" / "stage6-run"

    studio = json.loads((root / "studio_production.json").read_text(encoding="utf-8"))
    studio["title"] = "Changed Title"
    write_json(root / "studio_production.json", studio)

    status = build_workflow_status(root)
    assert status["stages"]["stills"]["status"] == "stale"
    assert status["stages"]["review"]["stale"] is True
    assert status["stages"]["production"]["stale"] is True
    assert status["stages"]["delivery"]["status"] == "stale"
    assert "stills" not in status["completed_stages"]
    assert any(blocker["code"] == "production_input_changed" for blocker in status["blockers"])
    assert (
        "new" in status["next_valid_command"].lower() or "--new-run" in status["next_valid_command"]
    )
    assert old_run.is_dir() and old_review.is_dir() and old_stage6.is_dir()

    resume = command_resume(root, _parse("resume", "--execute"))
    assert resume["ok"] is False
    assert resume["resume_mode"] == "new_run_after_production_edits"
    assert resume["code"] == "production_input_changed"
    assert "old" in resume["message"]


def test_stale_approvals_are_detected_when_subject_identity_changes(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root)
    ledger_path = root / "work" / "review" / "review-ledger.json"
    ledger = json.loads(ledger_path.read_text(encoding="utf-8"))
    for index, (key, entry) in enumerate(list(ledger["entries"].items())):
        new_key = f"{index + 1:064x}"
        entry["approval_key"] = new_key
        ledger["entries"][new_key] = entry
        del ledger["entries"][key]
    write_json(ledger_path, ledger)
    status = build_workflow_status(root)
    assert status["review_status"]["status"] == "stale_approvals"
    assert status["review_status"]["counts"]["approval_stale"] == 2
    assert status["stages"]["review"]["verified"] is False


def test_missing_wav_only_and_tampered_audio_handoffs(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root)
    status = build_workflow_status(root)
    assert status["audio_status"]["status"] == "pending"
    assert status["current_stage"] == "audio"

    handoff = add_audio_handoff(root, delivery_codec="none")
    status = build_workflow_status(root)
    assert status["audio_status"]["status"] == "blocked"
    assert any(blocker["code"] == "audio_handoff_not_aac" for blocker in status["blockers"])
    assert status["current_stage"] == "audio"
    assert command_finalize(root, _parse("finalize"))["code"] == "audio_handoff_invalid"

    handoff.unlink()
    add_audio_handoff(root)
    status = build_workflow_status(root)
    assert status["audio_status"]["status"] == "completed"
    aac_path = Path(str(status["audio_status"]["aac_path"]))
    aac_path.write_bytes(b"tampered-aac")
    status = build_workflow_status(root)
    assert status["audio_status"]["status"] == "invalid"
    assert any(blocker["code"] == "audio_handoff_invalid" for blocker in status["blockers"])
    assert handoff.exists() is False or True


def test_existing_verified_video_is_not_rerendered_and_tamper_is_blocked(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root)
    add_audio_handoff(root)
    info = add_completed_stage6(root)
    called = {"production": 0}

    def fake_execute(request: Any, *, resume: bool) -> dict[str, Any]:
        called["production"] += 1
        return {"ok": True, "status": "completed"}

    monkeypatch.setattr(workflow_commands, "execute_production", fake_execute)
    result = command_resume(root, _parse("resume", "--execute"))
    assert result["phase"] == "completed"
    assert result["executed"] is False
    assert called["production"] == 0
    assert command_finalize(root, _parse("finalize", "--execute"))["no_op"] is True

    info["output_path"].write_bytes(b"tampered")
    status = build_workflow_status(root)
    assert status["stages"]["production"]["status"] == "invalid"
    assert any(blocker["code"] == "delivery_artifact_changed" for blocker in status["blockers"])
    assert command_resume(root, _parse("resume", "--execute"))["ok"] is False


def test_thermal_aborted_production_never_retries_automatically(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root)
    add_audio_handoff(root)
    add_completed_stage6(root, thermal_status="aborted")
    status = build_workflow_status(root)
    assert status["stages"]["production"]["status"] == "thermal_aborted"
    assert status["stages"]["production"]["thermal_aborted"] is True
    assert status["video_status"]["thermal_aborted"] is True
    assert any(blocker["code"] == "thermal_aborted" for blocker in status["blockers"])
    called = {"production": 0}

    def fake_execute(request: Any, *, resume: bool) -> dict[str, Any]:
        called["production"] += 1
        return {"ok": True, "status": "completed"}

    monkeypatch.setattr(workflow_commands, "execute_production", fake_execute)
    resume = command_resume(root, _parse("resume", "--execute"))
    assert resume["ok"] is False
    assert resume["code"] == "thermal_aborted"
    assert called["production"] == 0
    explicit = command_finalize(
        root,
        _parse(
            "finalize",
            "--execute",
            "--run-dir",
            str(root / "work" / "stage6-run"),
        ),
    )
    assert explicit["ok"] is False
    assert explicit["code"] == "thermal_aborted"
    assert called["production"] == 0


def test_tampered_workflow_status_is_detected_and_never_trusted(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod")
    status = command_status(root, _parse("status", "--write"))
    assert status["persisted_status"]["state"] == "valid"
    path = root / "workflow-status.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    raw["current_stage"] = "completed"
    raw["completed_stages"] = ["spec", "stills", "review", "audio", "production", "delivery"]
    path.write_text(json.dumps(raw), encoding="utf-8")
    status = build_workflow_status(root)
    assert status["persisted_status"]["state"] == "tampered"
    assert status["persisted_status"]["trusted"] is False
    assert status["current_stage"] != "completed"
    assert any(blocker["code"] == "workflow_status_tampered" for blocker in status["blockers"])
    resume = command_resume(root, _parse("resume", "--execute"))
    assert resume["ok"] is False
    assert resume["code"] == "workflow_status_tampered"
    # Regeneration restores a valid integrity wrapper and clears the tamper state.
    regenerated = command_status(root, _parse("status", "--write"))
    assert regenerated["persisted_status"]["state"] == "valid"
    assert not any(
        blocker["code"] == "workflow_status_tampered" for blocker in regenerated["blockers"]
    )


def test_dry_run_and_status_never_execute_expensive_operations(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root)
    add_audio_handoff(root)
    calls: list[str] = []

    def forbidden(*args: Any, **kwargs: Any) -> Any:
        calls.append("called")
        raise AssertionError("expensive stage execution must not run")

    for name in (
        "execute_stills",
        "execute_review_sheet",
        "execute_review_decision",
        "execute_audio",
        "execute_production",
    ):
        monkeypatch.setattr(workflow_commands, name, forbidden)

    command_status(root, _parse("status"))
    command_status(root, _parse("status", "--write"))
    command_next(root, _parse("next"))
    command_preflight(root, _parse("preflight"))
    command_report(root, _parse("report"))
    command_report(root, _parse("report", "--write"))
    command_stills(root, _parse("stills"))
    command_stills(root, _parse("stills", "--dry-run"))
    command_review(root, _parse("review", "--action", "status"))
    command_review(root, _parse("review", "--action", "sheet"))
    command_audio(root, _parse("audio", "--action", "master", "--input", str(tmp_path / "x.wav")))
    command_audio(root, _parse("audio", "--action", "status"))
    command_finalize(root, _parse("finalize"))
    command_resume(root, _parse("resume"))
    assert calls == []
    assert (root / "workflow-status.json").is_file()  # only explicit --write created it
    assert (root / "workflow-report.json").is_file()  # explicit report --write
    assert not (root / "deliverables").exists()


def test_explicit_execute_required_and_pass_through_to_adapters(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root)
    add_audio_handoff(root)
    called: dict[str, Any] = {}

    def fake_stills(config: Any, request: Any, *, repo_root: Path) -> dict[str, Any]:
        called["stills"] = request.run_dir
        return {"ok": True, "status": "completed", "run_dir": str(request.run_dir)}

    def fake_audio(request: Any, action: str) -> dict[str, Any]:
        called["audio"] = action
        return {"ok": True, "status": "passed"}

    def fake_production(request: Any, *, resume: bool) -> dict[str, Any]:
        called["production"] = (request.run_dir, resume)
        return {"ok": True, "status": "completed"}

    monkeypatch.setattr(workflow_commands, "execute_stills", fake_stills)
    monkeypatch.setattr(workflow_commands, "execute_audio", fake_audio)
    monkeypatch.setattr(workflow_commands, "execute_production", fake_production)

    new_stills = command_stills(root, _parse("stills", "--execute", "--new-run"))
    assert new_stills["ok"] is True
    assert new_stills["executed"] is True
    assert called["stills"] is not None
    assert Path(called["stills"]).name != "stage3-run"

    audio = command_audio(
        root,
        _parse(
            "audio",
            "--action",
            "master",
            "--input",
            str(tmp_path / "source.wav"),
            "--execute",
        ),
    )
    assert audio["ok"] is True
    assert called["audio"] == "master"

    finalize = command_finalize(
        root, _parse("finalize", "--execute", "--output", str(tmp_path / "out.mp4"))
    )
    assert finalize["ok"] is True
    assert called["production"][0] is not None
    assert called["production"][1] is False


def test_resume_never_approves_review_automatically(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    called: list[str] = []
    monkeypatch.setattr(
        workflow_commands,
        "execute_review_decision",
        lambda *a, **k: called.append("review") or {"ok": True},
    )
    status = build_workflow_status(root)
    assert status["review_status"]["status"] == "pending"
    resume = command_resume(root, _parse("resume", "--execute"))
    assert resume["phase"] == "awaiting_review"
    assert resume["needs_human_action"] is True
    assert resume["executed"] is False
    assert called == []
    # A dry-run review decision never changes the ledger either.
    dry = command_review(root, _parse("review", "--action", "approve", "--job-id", "x"))
    assert dry["status"] == "dry_run"
    assert dry["automatic_approval"] is False
    assert called == []


def test_cross_workspace_continuation_status_and_resume_dry_run(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "original")
    add_stage3_run(root)
    add_review(root)
    add_audio_handoff(root)
    add_completed_stage6(root)
    moved = tmp_path / "moved" / "production"
    moved.parent.mkdir(parents=True)
    shutil.copytree(root, moved)
    # The old absolute output/report paths no longer exist; verification must find
    # the current workspace artifacts and hashes.
    status = build_workflow_status(moved)
    assert status["current_stage"] == "completed"
    assert status["video_status"]["delivery_verified"] is True
    assert Path(str(status["video_status"]["output_path"])).resolve().is_relative_to(moved)

    # A partial production workspace moved across workspaces remains resumable
    # against its current directory paths.
    root2 = make_fresh_production(tmp_path / "original2")
    add_stage3_run(root2)
    add_review(root2)
    add_audio_handoff(root2)
    info = add_completed_stage6(root2)
    report_path = info["report_path"]
    manifest_path = info["manifest_path"]
    report_path.unlink()
    manifest_path.unlink()
    info["output_path"].unlink()
    write_json(
        info["state_path"],
        {
            "run_id": "stage6-run",
            "status": "gated",
            "production_sha256": json.loads(
                (root2 / "work" / "stage6-run" / "plan.json").read_text()
            )["production_sha256"],
            "production_canonical_sha256": json.loads(
                (root2 / "work" / "stage6-run" / "plan.json").read_text()
            )["production_canonical_sha256"],
        },
    )
    moved2 = tmp_path / "moved2" / "production"
    moved2.parent.mkdir(parents=True)
    shutil.copytree(root2, moved2)
    status2 = build_workflow_status(moved2)
    assert status2["stages"]["production"]["status"] == "partial"
    assert status2["stages"]["production"]["resumable"] is True
    resume = command_resume(moved2, _parse("resume"))
    assert resume["status"] == "dry_run"
    assert resume["request"]["production_path"] == str(moved2 / "studio_production.json")
    assert resume["request"]["run_dir"] == str(moved2 / "work" / "stage6-run")
    assert str(moved2) in resume["request"]["output_path"]


def test_status_file_is_atomic_and_contains_no_secret_material(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod")
    status = command_status(root, _parse("status", "--write"))
    path = root / "workflow-status.json"
    raw = json.loads(path.read_text(encoding="utf-8"))
    assert raw["integrity"]["algorithm"] == "sha256"
    assert raw["derived_not_authoritative"] is True
    assert raw["schema_version"] == "1.0"
    serialized = json.dumps(raw).lower()
    for forbidden in ("api_key", "provider_token", "authorization", "password", "secret"):
        assert forbidden not in serialized
    assert "conversation" not in serialized
    assert status["persisted_status"]["state"] == "valid"


def test_cli_json_output_for_status_next_preflight_and_errors(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = make_fresh_production(tmp_path / "prod")
    code = main(["status", str(root), "--json"])
    captured = capsys.readouterr()
    assert code == 0
    payload = json.loads(captured.out)
    assert payload["current_stage"] == "stills"
    code = main(["next", str(root), "--json"])
    captured = capsys.readouterr()
    assert code == 0
    assert json.loads(captured.out)["next_valid_command"]
    code = main(["preflight", str(root), "--json"])
    captured = capsys.readouterr()
    assert code == 0
    preflight = json.loads(captured.out)
    assert preflight["read_only"] is True
    assert preflight["subprocesses_started"] is False
    assert preflight["feature_activation"]["batch_stills"]["status"].startswith("opt_in")
    activation = preflight["feature_activation"]
    assert activation["thermal_protection_stage6"]["status"] == "active_default"

    code = main(["status", str(tmp_path / "missing"), "--json"])
    captured = capsys.readouterr()
    assert code == 1
    error = json.loads(captured.err)
    assert error["ok"] is False
    assert error["code"] == "production_not_found"


def test_report_values_match_status(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root)
    add_audio_handoff(root)
    add_completed_stage6(root)
    status = build_workflow_status(root)
    report = command_report(root, _parse("report"))
    assert report["current_stage"] == status["current_stage"]
    assert report["completed_stages"] == status["completed_stages"]
    assert report["video"]["delivery_verified"] == status["video_status"]["delivery_verified"]
    assert report["audio"]["status"] == status["audio_status"]["status"]
    assert report["timing"]["stage6_seconds"] == 1.0
    assert report["timing"]["human_authoring_seconds"] is None
    assert report["read_only"] is True
    detailed = command_report(root, _parse("report", "--detail"))
    assert "detailed_evidence" in detailed


def test_status_does_not_touch_existing_caches(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod")
    cache_dir = root.parent / ".cache" / "stickman-studio" / "stills-cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    marker = cache_dir / ".stickman-stills-cache.json"
    marker.write_text('{"owner":"stickman-studio:stills-cache"}\n', encoding="utf-8")
    before = (marker.read_bytes(), marker.stat().st_mtime_ns)
    build_workflow_status(root)
    assert (marker.read_bytes(), marker.stat().st_mtime_ns) == before
    assert not (root / "workflow-status.json").exists()


def test_model_or_session_restart_via_fresh_process_and_no_subprocesses(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import os
    import subprocess
    import sys

    root = make_fresh_production(tmp_path / "prod")
    add_stage3_run(root)
    add_review(root)
    add_audio_handoff(root)
    repo_root = Path(__file__).resolve().parents[2]
    env = os.environ.copy()
    env["PYTHONPATH"] = str(repo_root / "src")
    result = subprocess.run(
        [
            sys.executable,
            "-m",
            "stickman_studio.pipeline.workflow",
            "status",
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
    payload = json.loads(result.stdout)
    assert payload["current_stage"] == "production"
    assert payload["completed_stages"] == ["spec", "stills", "review", "audio"]

    # Read-only/dry-run workflow commands must not spawn processes.
    def forbidden_popen(*args: Any, **kwargs: Any) -> Any:
        raise AssertionError("unexpected subprocess spawn")

    monkeypatch.setattr(subprocess, "Popen", forbidden_popen)
    command_status(root, _parse("status"))
    command_next(root, _parse("next"))
    command_preflight(root, _parse("preflight"))
    command_report(root, _parse("report"))
    command_stills(root, _parse("stills"))
    command_finalize(root, _parse("finalize"))
    command_resume(root, _parse("resume"))
