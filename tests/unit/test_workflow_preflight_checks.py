"""Dry-run/preflight early checks for output paths and module filename collisions."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from stickman_studio.pipeline.workflow import (
    command_finalize,
    command_preflight,
    command_stills,
)
from stickman_studio.pipeline.workflow.__main__ import _build_parser
from tests.fixtures.workflow.workflow_factory import (
    add_audio_handoff,
    add_review,
    add_stage3_run,
    make_fresh_production,
)


def _parse(command: str, *extra: str) -> Any:
    return _build_parser().parse_args([command, *extra])


def _ready_production(root: Path) -> Path:
    make_fresh_production(root, still_count=4)
    add_stage3_run(root, still_count=4)
    add_review(root)
    add_audio_handoff(root)
    (root / "deliverables").mkdir(exist_ok=True)
    return root


def _add_collision(repo: Path) -> None:
    directory = repo / "remotion-entry" / "src" / "educational"
    directory.mkdir(parents=True, exist_ok=True)
    (directory / "gears.ts").write_text("export const x = 1;\n", encoding="utf-8")
    (directory / "Gears.tsx").write_text("export const y = 2;\n", encoding="utf-8")


def test_preflight_detects_missing_output_parent_without_creating_it(tmp_path: Path) -> None:
    root = make_fresh_production(tmp_path / "prod", still_count=4)
    result = command_preflight(root, _parse("preflight"))
    check = next(item for item in result["checks"] if item["name"] == "output_path")
    assert check["ok"] is False
    codes = {issue["code"] for issue in check["detail"]["issues"]}
    assert "output_parent_missing" in codes
    assert any(
        issue["code"] == "output_parent_missing"
        for issue in result["preflight_blockers"]
    )
    assert result["ok"] is True  # status blockers are unchanged; dry-runs block execution
    assert not (root / "deliverables").exists()
    assert not (root / "workflow-status.json").exists()


def test_preflight_detects_case_insensitive_module_stem_collision(tmp_path: Path) -> None:
    root = _ready_production(tmp_path / "prod")
    repo = tmp_path / "repo"
    _add_collision(repo)
    result = command_preflight(root, _parse("preflight"), repo_root=repo)
    check = next(
        item for item in result["checks"] if item["name"] == "module_filename_collisions"
    )
    assert check["ok"] is False
    collisions = check["detail"]["collisions"]
    assert len(collisions) == 1
    assert collisions[0]["code"] == "case_insensitive_module_stem_collision"
    assert {Path(path).name for path in collisions[0]["paths"]} == {"gears.ts", "Gears.tsx"}


def test_preflight_avoids_false_positive_for_different_directories_and_non_modules(
    tmp_path: Path,
) -> None:
    root = _ready_production(tmp_path / "prod")
    repo = tmp_path / "repo"
    one = repo / "remotion-entry" / "src" / "a"
    two = repo / "remotion-entry" / "src" / "b"
    one.mkdir(parents=True, exist_ok=True)
    two.mkdir(parents=True, exist_ok=True)
    (one / "gears.ts").write_text("export const a = 1;\n", encoding="utf-8")
    (two / "Gears.tsx").write_text("export const b = 2;\n", encoding="utf-8")
    (one / "notes.md").write_text("a\n", encoding="utf-8")
    (one / "NOTES.md").write_text("b\n", encoding="utf-8")
    result = command_preflight(root, _parse("preflight"), repo_root=repo)
    check = next(
        item for item in result["checks"] if item["name"] == "module_filename_collisions"
    )
    assert check["ok"] is True
    assert check["detail"]["collisions"] == []


def test_finalize_dry_run_rejects_missing_output_parent_without_executing(
    tmp_path: Path, monkeypatch: Any
) -> None:
    root = make_fresh_production(tmp_path / "prod", still_count=4)
    add_stage3_run(root, still_count=4)
    add_review(root)
    add_audio_handoff(root)
    called = {"production": 0}

    def forbidden(*args: Any, **kwargs: Any) -> Any:
        called["production"] += 1
        raise AssertionError("production must not execute for invalid output path")

    monkeypatch.setattr("stickman_studio.pipeline.workflow.commands.execute_production", forbidden)
    missing_parent = root / "deliverables" / "nested" / "out.mp4"
    result = command_finalize(
        root,
        _parse("finalize", "--output", str(missing_parent), "--execute"),
    )
    assert result["ok"] is False
    assert result["code"] == "output_path_invalid"
    assert any(
        issue["code"] == "output_parent_missing" for issue in result["details"]["issues"]
    )
    assert called["production"] == 0
    assert not missing_parent.parent.exists()


def test_finalize_and_stills_dry_run_reject_module_filename_collision(
    tmp_path: Path, monkeypatch: Any
) -> None:
    root = _ready_production(tmp_path / "prod")
    repo = tmp_path / "repo"
    _add_collision(repo)
    finalize = command_finalize(
        root,
        _parse(
            "finalize",
            "--output",
            str(root / "deliverables" / "out.mp4"),
        ),
        repo_root=repo,
    )
    assert finalize["ok"] is False
    assert finalize["code"] == "module_filename_collision"
    stills = command_stills(
        root,
        _parse(
            "stills",
            "--frame",
            "0",
            "--frame",
            "1",
            "--remotion-entry-root",
            str(repo / "remotion-entry"),
        ),
        repo_root=repo,
    )
    assert stills["ok"] is False
    assert stills["code"] == "module_filename_collision"
    assert json.dumps(finalize["details"]) .find("Gears.tsx") >= 0
