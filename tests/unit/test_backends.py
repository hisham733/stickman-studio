"""Unit tests for backend adapters, validation and routing."""

from __future__ import annotations

import copy
from pathlib import Path

from stickman_studio.backends.remotion import RemotionBackend
from stickman_studio.config import load_config
from stickman_studio.models import BackendId, Project
from stickman_studio.pipeline.project_manager import load_project
from stickman_studio.pipeline.scene_router import build_plan, route_scene
from stickman_studio.pipeline.validator import validate_project

ROOT = Path(__file__).resolve().parents[2]
CONFIG = ROOT / "config" / "studio.example.toml"


def project(relative: str) -> Project:
    return load_project(ROOT / relative)


def test_both_backends_are_health_available() -> None:
    config = load_config(CONFIG)
    registry = config.build_registry()
    for backend in registry.all():
        health = backend.health()
        assert health.available, health.reason
    comedy = registry.get(BackendId.COMEDY)
    assert comedy.health().providers["none"] is True
    assert comedy.health().providers["files"] is True
    assert len(comedy.capabilities().features) >= 8


def test_all_examples_validate() -> None:
    config = load_config(CONFIG)
    registry = config.build_registry()
    for relative in (
        "examples/comedy_project/project.json",
        "examples/cinematic_project/project.json",
        "examples/hybrid_project/project.json",
    ):
        result = validate_project(project(relative), registry, ROOT / relative)
        assert result.ok, [issue.message for issue in result.errors]


def test_scene_plan_routes_each_scene_to_its_backend() -> None:
    config = load_config(CONFIG)
    registry = config.build_registry()
    hybrid = project("examples/hybrid_project/project.json")
    plan = build_plan(hybrid, registry, ROOT)
    assert [item["backend"] for item in plan] == ["comedy", "remotion"]
    assert [item["scene_id"] for item in plan] == ["cold_open", "title_card"]
    assert all(item["validation_ok"] for item in plan)
    assert route_scene(hybrid.scenes[0], registry).id == BackendId.COMEDY
    assert route_scene(hybrid.scenes[1], registry).id == BackendId.REMOTION


def test_comedy_backend_rejects_non_1080x1920_and_bad_fps() -> None:
    data = copy.deepcopy(project("examples/comedy_project/project.json").model_dump(mode="json"))
    data["width"] = 720
    data["fps"] = 24
    bad = Project.model_validate(data)
    config = load_config(CONFIG)
    result = validate_project(bad, config.build_registry(), ROOT)
    codes = {issue.code for issue in result.issues}
    assert "unsupported_dimensions" in codes
    assert "unsupported_fps" in codes


def test_remotion_scene_requires_text() -> None:
    data = copy.deepcopy(project("examples/cinematic_project/project.json").model_dump(mode="json"))
    data["scenes"][0].pop("text")
    bad = Project.model_validate(data)
    config = load_config(CONFIG)
    result = validate_project(bad, config.build_registry(), ROOT)
    assert any(issue.code == "missing_text" for issue in result.issues)


def test_comedy_free_voice_reports_missing_edge_tts() -> None:
    data = copy.deepcopy(project("examples/comedy_project/project.json").model_dump(mode="json"))
    data["scenes"][0]["comedy"]["voice"] = "free"
    bad = Project.model_validate(data)
    config = load_config(CONFIG)
    result = validate_project(bad, config.build_registry(), ROOT)
    assert any(issue.code == "voice_provider_unavailable" for issue in result.issues)


def test_comedy_files_voice_reports_missing_files(tmp_path: Path) -> None:
    data = copy.deepcopy(project("examples/comedy_project/project.json").model_dump(mode="json"))
    comedy = data["scenes"][0]["comedy"]
    comedy["voice"] = "files"
    comedy["voice_files"] = [str(tmp_path / f"line{i}.mp3") for i in range(4)]
    bad = Project.model_validate(data)
    config = load_config(CONFIG)
    result = validate_project(bad, config.build_registry(), tmp_path)
    assert sum(issue.code == "voice_file_missing" for issue in result.issues) == 4


def test_remotion_project_to_story_maps_project_metadata() -> None:
    config = load_config(CONFIG)
    backend = config.build_registry().get(BackendId.REMOTION)
    assert isinstance(backend, RemotionBackend)
    cinematic = project("examples/cinematic_project/project.json")
    story = backend.project_to_story(cinematic)
    assert story["title"] == "Cinematic Demo"
    assert story["hook"] == "A quiet road holds its breath."
    assert story["scenes"][0]["narrationOrCaption"] == "A quiet road holds its breath."
    assert story["scenes"][0]["durationInSeconds"] == 4
    assert story["audioSrc"] == ""
    assert story["loopAudio"] is False
    assert story["audioVolume"] == 1.0
    assert story["voiceoverSrc"] == ""
    assert story["ctaText"] == ""
    assert story["soundEffects"] is True


def test_remotion_project_to_story_overrides_composition_defaults() -> None:
    config = load_config(CONFIG)
    backend = config.build_registry().get(BackendId.REMOTION)
    assert isinstance(backend, RemotionBackend)
    data = copy.deepcopy(project("examples/cinematic_project/project.json").model_dump(mode="json"))
    data["audio"] = {
        "music": "tiktok-horror/bed.mp3",
        "voiceover": "voice/lines.mp3",
        "volume": 0.4,
    }
    data["metadata"] = {
        "title": "Custom",
        "hook": "Custom hook",
        "ctaText": "Follow",
        "loopAudio": True,
        "voiceoverVolume": 0.7,
        "seed": 21,
    }
    story = backend.project_to_story(Project.model_validate(data))
    assert story["audioSrc"] == "tiktok-horror/bed.mp3"
    assert story["voiceoverSrc"] == "voice/lines.mp3"
    assert story["audioVolume"] == 0.4
    assert story["loopAudio"] is True
    assert story["ctaText"] == "Follow"
    assert story["voiceoverVolume"] == 0.7
    assert story["seed"] == 21
