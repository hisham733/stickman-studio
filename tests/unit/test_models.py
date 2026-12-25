"""Unit tests for canonical Pydantic schemas."""

from __future__ import annotations

import copy

import pytest
from pydantic import ValidationError

from stickman_studio.models import (
    BackendId,
    ComedySkit,
    Project,
    ProjectMode,
    VoiceProvider,
)


def comedy_data() -> dict:
    return {
        "id": "demo",
        "title": "Demo",
        "mode": "comedy",
        "characters": {
            "a": {"id": "a", "name": "A"},
            "b": {"id": "b", "name": "B"},
        },
        "scenes": [
            {
                "id": "s1",
                "backend": "comedy",
                "characters": ["a", "b"],
                "comedy": {
                    "cast": ["a", "b"],
                    "lines": [
                        {"who": "a", "say": "Hello *world*.", "react": {"b": "shock"}},
                        {"who": "b", "say": "Hi.", "after_sfx": "drum"},
                    ],
                },
            }
        ],
    }


def test_comedy_skit_defaults_voice_to_none() -> None:
    assert ComedySkit().voice == VoiceProvider.NONE


def test_valid_comedy_project() -> None:
    project = Project.model_validate(comedy_data())
    assert project.mode == ProjectMode.COMEDY
    assert project.scenes[0].backend == BackendId.COMEDY
    assert project.scenes[0].comedy is not None
    assert project.scenes[0].comedy.cast == ["a", "b"]


def test_duplicate_cast_is_rejected() -> None:
    data = comedy_data()
    data["scenes"][0]["comedy"]["cast"] = ["a", "a"]
    with pytest.raises(ValidationError, match="duplicate character"):
        Project.model_validate(data)


def test_unknown_speaker_is_rejected() -> None:
    data = comedy_data()
    data["scenes"][0]["comedy"]["lines"][0]["who"] = "ghost"
    with pytest.raises(ValidationError, match="not in cast"):
        Project.model_validate(data)


def test_unknown_react_target_is_rejected() -> None:
    data = comedy_data()
    data["scenes"][0]["comedy"]["lines"][0]["react"] = {"ghost": "sad"}
    with pytest.raises(ValidationError, match="react target"):
        Project.model_validate(data)


def test_comedy_mode_rejects_remotion_scene() -> None:
    data = comedy_data()
    data["scenes"][0] = {
        "id": "s1",
        "backend": "remotion",
        "duration_seconds": 3,
        "text": "hello",
    }
    with pytest.raises(ValidationError, match="comedy mode requires"):
        Project.model_validate(data)


def test_hybrid_requires_both_backends() -> None:
    data = comedy_data()
    data["mode"] = "hybrid"
    with pytest.raises(ValidationError, match="hybrid mode requires"):
        Project.model_validate(data)


def test_unsupported_comedy_prop_rejected() -> None:
    data = copy.deepcopy(comedy_data())
    data["scenes"][0]["comedy"]["props"] = ["desk"]
    with pytest.raises(ValidationError, match="unsupported comedy prop"):
        Project.model_validate(data)


def test_comedy_scene_requires_comedy_options() -> None:
    data = comedy_data()
    del data["scenes"][0]["comedy"]
    with pytest.raises(ValidationError, match="requires scene.comedy"):
        Project.model_validate(data)


def test_voice_files_count_checked_when_declared_in_model() -> None:
    data = comedy_data()
    data["scenes"][0]["comedy"]["voice"] = "files"
    data["scenes"][0]["comedy"]["voice_files"] = ["a.mp3"]
    with pytest.raises(ValidationError, match="voice_files"):
        Project.model_validate(data)
