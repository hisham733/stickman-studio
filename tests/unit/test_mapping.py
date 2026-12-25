"""Unit tests for canonical scene -> vendored comedy skit mapping."""

from __future__ import annotations

from pathlib import Path

from stickman_studio.backends.comedy_mapping import (
    effective_cast,
    effective_lines,
    scene_music,
    scene_to_skit,
)
from stickman_studio.models import Project

ROOT = Path(__file__).resolve().parents[2]


def load_example(relative: str) -> Project:
    return Project.model_validate_json((ROOT / relative).read_text(encoding="utf-8"))


def test_scene_to_skit_maps_supported_fields() -> None:
    project = load_example("examples/comedy_project/project.json")
    scene = project.scenes[0]
    skit = scene_to_skit(scene, project)
    assert skit["title"] == "The Raise"
    assert skit["scene"] == "office"
    assert skit["voice"] == "none"
    assert skit["sign"] == "NO RAISES"
    assert skit["handle"] == "@studio"
    assert list(skit["cast"]) == ["sam", "boss"]
    assert skit["cast"]["sam"]["outfit"] == "casual"
    assert skit["lines"][0]["say"] == "Boss, I need a *raise.*"
    assert skit["lines"][3]["after_sfx"] == "drum"


def test_scene_text_falls_back_to_one_comedy_line() -> None:
    data = {
        "id": "p",
        "title": "P",
        "mode": "comedy",
        "characters": {"a": {"id": "a", "name": "A"}},
        "scenes": [
            {
                "id": "s",
                "backend": "comedy",
                "characters": ["a"],
                "text": "Wait, what was *that?*",
                "comedy": {"cast": ["a"]},
            }
        ],
    }
    project = Project.model_validate(data)
    skit = scene_to_skit(project.scenes[0], project)
    assert skit["lines"] == [{"who": "a", "say": "Wait, what was *that?*", "shot": "wide"}]


def test_cast_override_merges_only_set_fields() -> None:
    data = {
        "id": "p",
        "title": "P",
        "mode": "comedy",
        "characters": {
            "a": {
                "id": "a",
                "name": "A",
                "comedy": {"outfit": "doctor", "face": "happy", "shirt": "#112233"},
            }
        },
        "scenes": [
            {
                "id": "s",
                "backend": "comedy",
                "characters": ["a"],
                "comedy": {
                    "cast": ["a"],
                    "cast_overrides": {"a": {"face": "angry"}},
                    "lines": [{"who": "a", "say": "*Wait.*"}],
                },
            }
        ],
    }
    project = Project.model_validate(data)
    skit = scene_to_skit(project.scenes[0], project)
    member = skit["cast"]["a"]
    assert member["outfit"] == "doctor"
    assert member["shirt"] == "#112233"
    assert member["face"] == "angry"


def test_hybrid_project_exposes_two_scenes() -> None:
    project = load_example("examples/hybrid_project/project.json")
    assert effective_cast(project.scenes[0], project) == ["sam", "boss"]
    assert len(effective_lines(project.scenes[0], project)) == 2
    assert scene_music(project.scenes[0]) is None
