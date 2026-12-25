"""Unit tests for video-only Stage 6 Remotion command construction."""

from __future__ import annotations

from pathlib import Path

import pytest

from stickman_studio.pipeline.production.errors import VideoRenderError
from stickman_studio.pipeline.production.models import RenderSettings
from stickman_studio.pipeline.production.video_renderer import (
    build_video_only_command,
    render_video_only,
)


def test_video_only_command_uses_existing_studio_film_and_muted(tmp_path: Path) -> None:
    settings = RenderSettings(
        node_binary="node",
        remotion_cli=tmp_path / "cli.js",
        remotion_entry=tmp_path / "src" / "index.ts",
        remotion_entry_root=tmp_path,
        crf=18,
        concurrency=2,
    )
    command = build_video_only_command(
        settings,
        props_path=tmp_path / "props.json",
        output_path=tmp_path / "video-only.mp4",
    )
    assert command[:6] == [
        "node",
        str(tmp_path / "cli.js"),
        "render",
        str(tmp_path / "src" / "index.ts"),
        "StudioFilm",
        str(tmp_path / "video-only.mp4"),
    ]
    assert "--muted" in command
    assert "--props=" + str(tmp_path / "props.json") in command
    assert "--crf=18" in command
    assert "--concurrency=2" in command


def test_video_render_requires_props_file(tmp_path: Path) -> None:
    with pytest.raises(VideoRenderError, match="props"):
        render_video_only(
            RenderSettings(
                remotion_cli=tmp_path / "cli.js",
                remotion_entry=tmp_path / "index.ts",
                remotion_entry_root=tmp_path,
            ),
            props_path=tmp_path / "missing-props.json",
            output_path=tmp_path / "out.mp4",
        )
