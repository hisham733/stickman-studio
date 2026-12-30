"""Tests for automatic batch still preference on verified educational reviews."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from stickman_studio.pipeline.workflow import commands as workflow_commands
from stickman_studio.pipeline.workflow.__main__ import _build_parser
from stickman_studio.pipeline.workflow import command_stills
from stickman_studio.pipeline.workflow import stills_policy
from tests.fixtures.workflow.workflow_factory import make_fresh_production, write_json


def _parse(*extra: str) -> Any:
    return _build_parser().parse_args(["stills", *extra])


def _make_educational(root: Path, *, template: str = "educational-tabletop") -> Path:
    make_fresh_production(root, still_count=4)
    payload = {
        "schemaVersion": "1.0",
        "id": root.name,
        "title": "Educational Fixture",
        "fps": 30,
        "width": 96,
        "height": 160,
        "backgroundColor": "#AFD2DF",
        "characters": {},
        "shots": [
            {
                "id": f"s{i:02d}-phase",
                "template": template,
                "title": f"Operation {i}",
                "durationInFrames": 10,
                "caption": "caption",
                "characters": [],
                "props": [],
            }
            for i in range(1, 5)
        ],
        "reviewPolicy": {"frames": [0, 5, 10, 15, 20, 25, 30, 35, 39]},
    }
    write_json(root / "studio_production.json", payload)
    write_json(
        root / "production_spec.json",
        {
            "schema_version": "1.0",
            "id": payload["id"],
            "title": payload["title"],
            "shots": payload["shots"],
        },
    )
    write_json(
        root / "shot_manifest.json",
        {
            "schema_version": "1.0",
            "production_id": root.name,
            "title": "Educational Fixture",
            "shots": 4,
            "selected_review_frames": [0, 5, 10, 15, 20, 25, 30, 35, 39],
        },
    )
    return root


def test_verified_educational_multi_frame_auto_prefers_batch(tmp_path: Path) -> None:
    root = _make_educational(tmp_path / "edu")
    result = command_stills(root, _parse("--frame", "0", "--frame", "20", "--frame", "39"))
    assert result["ok"] is True
    assert result["cache_policy"]["batch_stills"] is True
    assert result["batch_stills_decision"]["mode"] == "auto_verified_educational_multi_frame"
    assert result["batch_stills_decision"]["reason"] == "verified_educational_multi_frame"
    assert "--batch-stills" in result["stage_cli_preview"]


def test_educational_default_review_selection_is_multi_frame_batch(
    tmp_path: Path,
) -> None:
    root = _make_educational(tmp_path / "edu-default")
    result = command_stills(root, _parse())
    assert result["cache_policy"]["batch_stills"] is True
    assert result["batch_stills_decision"]["resolved_frames"] == 4


def test_single_frame_educational_selection_stays_per_job(tmp_path: Path) -> None:
    root = _make_educational(tmp_path / "edu-single")
    result = command_stills(root, _parse("--frame", "20"))
    assert result["cache_policy"]["batch_stills"] is False
    assert result["batch_stills_decision"]["reason"] == "single_frame_selection"


def test_non_educational_multi_frame_stays_per_job(tmp_path: Path) -> None:
    root = _make_educational(tmp_path / "plain", template="dialogue")
    result = command_stills(root, _parse("--frame", "5", "--frame", "20"))
    assert result["cache_policy"]["batch_stills"] is False
    assert result["batch_stills_decision"]["reason"] == "non_educational_selection"


def test_unverified_equivalence_prevents_auto_batch(tmp_path: Path) -> None:
    root = _make_educational(tmp_path / "edu-unverified")
    temp_repo = tmp_path / "repo-no-evidence"
    (temp_repo / "remotion-entry").mkdir(parents=True)
    result = command_stills(
        root,
        _parse("--frame", "0", "--frame", "20"),
        repo_root=temp_repo,
    )
    assert result["ok"] is True
    assert result["cache_policy"]["batch_stills"] is False
    assert result["batch_stills_decision"]["reason"] == "batch_equivalence_not_verified"


def test_mismatched_or_failed_evidence_prevents_auto_batch(tmp_path: Path) -> None:
    root = _make_educational(tmp_path / "edu-bad-evidence")
    temp_repo = tmp_path / "repo-bad-evidence"
    (temp_repo / "docs").mkdir(parents=True)
    (temp_repo / "remotion-entry").mkdir(parents=True)
    write_json(
        temp_repo / "docs" / "STAGE3_BATCH_STILLS_EQUIVALENCE.json",
        {
            "schema_version": "1.0",
            "verified": [
                {
                    "template": "educational-tabletop",
                    "composition": "StudioPreview",
                    "status": "verified",
                    "frames_compared": 20,
                    "sha256_mismatches": 1,
                    "frame_sha256": {"0": "a" * 64},
                }
            ],
        },
    )
    result = command_stills(
        root,
        _parse("--frame", "0", "--frame", "20"),
        repo_root=temp_repo,
    )
    assert result["cache_policy"]["batch_stills"] is False
    assert result["batch_stills_decision"]["reason"] == "batch_equivalence_not_verified"


def test_missing_batch_helper_falls_back_without_error(
    tmp_path: Path, monkeypatch: Any
) -> None:
    root = _make_educational(tmp_path / "edu-fallback")
    monkeypatch.setattr(stills_policy, "DEFAULT_BATCH_HELPER", tmp_path / "missing.cjs")
    result = command_stills(root, _parse("--frame", "0", "--frame", "20"))
    assert result["ok"] is True
    assert result["cache_policy"]["batch_stills"] is False
    assert result["batch_stills_decision"]["reason"] == "batch_helper_unavailable_fallback"


def test_explicit_and_disable_flags_preserve_control(tmp_path: Path) -> None:
    root = _make_educational(tmp_path / "edu-flags")
    explicit = command_stills(
        root,
        _parse("--frame", "0", "--frame", "20", "--batch-stills"),
    )
    assert explicit["cache_policy"]["batch_stills"] is True
    assert explicit["batch_stills_decision"]["mode"] == "explicit"
    disabled = command_stills(
        root,
        _parse("--frame", "0", "--frame", "20", "--no-batch-stills"),
    )
    assert disabled["cache_policy"]["batch_stills"] is False
    assert disabled["batch_stills_decision"]["reason"] == "disabled_by_no_batch_stills_flag"


def test_execute_passes_auto_batch_config_without_priming_run(
    tmp_path: Path, monkeypatch: Any
) -> None:
    root = _make_educational(tmp_path / "edu-execute")
    calls: list[dict[str, Any]] = []

    def fake_execute(config: Any, request: Any, *, repo_root: Path) -> dict[str, Any]:
        calls.append(
            {
                "batch_stills": config.batch_stills,
                "frames": list(request.selection.frames or ()),
                "run_dir": str(request.run_dir),
            }
        )
        return {"ok": True, "status": "completed", "run_dir": str(request.run_dir)}

    monkeypatch.setattr(workflow_commands, "execute_stills", fake_execute)
    result = command_stills(
        root,
        _parse("--frame", "0", "--frame", "20", "--frame", "39", "--execute", "--new-run"),
    )
    assert result["ok"] is True
    assert len(calls) == 1
    assert calls[0]["batch_stills"] is True
    assert calls[0]["frames"] == [0, 20, 39]
    assert Path(calls[0]["run_dir"]).name.startswith("stage3-run")


def test_stale_fingerprint_and_wrong_renderer_are_rejected(tmp_path: Path) -> None:
    root = _make_educational(tmp_path / "edu-stale")
    repo = tmp_path / "repo-stale"
    (repo / "docs").mkdir(parents=True)
    (repo / "remotion-entry").mkdir(parents=True)
    write_json(
        repo / "docs" / "STAGE3_BATCH_STILLS_EQUIVALENCE.json",
        {
            "schema_version": "2.0",
            "verified": [
                {
                    "template": "educational-tabletop",
                    "composition": "StudioPreview",
                    "status": "verified",
                    "renderer": "svg",
                    "implementation_fingerprint": "0" * 64,
                    "frames_compared": 20,
                    "sha256_mismatches": 0,
                    "frame_sha256": {"0": "a" * 64},
                }
            ],
        },
    )
    result = command_stills(root, _parse("--frame", "0", "--frame", "20"), repo_root=repo)
    assert result["cache_policy"]["batch_stills"] is False
    assert result["batch_stills_decision"]["reason"] == "batch_equivalence_not_verified"

    # Valid fingerprint but evidence recorded for a different renderer.
    from stickman_studio.pipeline.workflow.stills_policy import (
        batch_implementation_fingerprint,
    )

    payload = json.loads(
        (repo / "docs" / "STAGE3_BATCH_STILLS_EQUIVALENCE.json").read_text()
    )
    entry = payload["verified"][0]
    entry["implementation_fingerprint"] = batch_implementation_fingerprint(repo)
    entry["renderer"] = "hybrid"
    write_json(repo / "docs" / "STAGE3_BATCH_STILLS_EQUIVALENCE.json", payload)
    result = command_stills(root, _parse("--frame", "0", "--frame", "20"), repo_root=repo)
    assert result["cache_policy"]["batch_stills"] is False


def test_unrelated_docs_edit_keeps_equivalence_fingerprint(tmp_path: Path) -> None:
    from stickman_studio.pipeline.workflow.stills_policy import (
        batch_implementation_fingerprint,
    )

    repo = tmp_path / "repo-fp"
    (repo / "docs").mkdir(parents=True)
    (repo / "remotion-entry" / "src" / "studio").mkdir(parents=True)
    (repo / "remotion-entry" / "src" / "studio" / "StudioPreview.tsx").write_text("a\n")
    before = batch_implementation_fingerprint(repo)
    (repo / "docs" / "MASTER_STYLE_GUIDE.md").write_text("unrelated docs edit\n")
    (repo / "productions" / "unrelated").mkdir(parents=True)
    (repo / "productions" / "unrelated" / "scene.ts").write_text("export {}\n")
    assert batch_implementation_fingerprint(repo) == before
    (repo / "remotion-entry" / "src" / "studio" / "StudioPreview.tsx").write_text("b\n")
    assert batch_implementation_fingerprint(repo) != before
