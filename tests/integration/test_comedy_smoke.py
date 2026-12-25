"""Real, offline smoke test of the vendored Pillow comedy backend."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

from stickman_studio.backends.base import RenderContext
from stickman_studio.backends.comedy import ComedyBackendConfig, PillowComedyBackend
from stickman_studio.models import Project

ROOT = Path(__file__).resolve().parents[2]
VENDOR = ROOT / "third_party" / "stickman-comedy-skit-video-skill"


def _project() -> Project:
    return Project.model_validate(
        {
            "id": "smoke",
            "title": "Smoke",
            "mode": "comedy",
            "characters": {
                "a": {"id": "a", "name": "A"},
                "b": {"id": "b", "name": "B", "comedy": {"outfit": "suit"}},
            },
            "scenes": [
                {
                    "id": "skit",
                    "backend": "comedy",
                    "characters": ["a", "b"],
                    "comedy": {
                        "setting": "office",
                        "voice": "none",
                        "cast": ["a", "b"],
                        "lines": [
                            {"who": "a", "say": "Is this *thing* on?", "shot": "wide"},
                            {"who": "b", "say": "I hope *not.*", "shot": "close"},
                        ],
                    },
                }
            ],
        }
    )


@pytest.mark.integration
def test_real_comedy_render_offline(tmp_path: Path) -> None:
    project = _project()
    backend = PillowComedyBackend(
        ComedyBackendConfig(
            vendor_dir=VENDOR,
            python_executable=sys.executable,
            timeout_seconds=120,
        )
    )
    health = backend.health()
    assert health.available, health.reason
    output = tmp_path / "clips" / "skit.mp4"
    result = backend.render(
        project.scenes[0],
        project,
        output,
        RenderContext(work_dir=tmp_path / "work", project_dir=tmp_path, timeout_seconds=120),
    )
    assert result.backend.value == "comedy"
    assert result.kind == "video"
    assert result.width == 1080
    assert result.height == 1920
    assert result.fps == pytest.approx(30.0, abs=0.1)
    assert result.duration_seconds and result.duration_seconds > 0
    assert result.has_audio is True
    assert output.is_file() and output.stat().st_size > 0
    assert (tmp_path / "work" / "skit" / "skit.json").is_file()
