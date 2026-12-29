import json
from dataclasses import replace
from pathlib import Path

import pytest

from productions.window_gauge_svg.build_spec import spec
from stickman_studio.pipeline.review.planning import plan_motion_review, plan_visual_review
from stickman_studio.pipeline.stills.planner import build_production_timeline
from templates.educational.build_spec import Shot, build_spec, write_spec

ROOT = Path(__file__).resolve().parents[1]
SHOT = Shot("trace", 1800, "Draw outline", "Tip", "Line", "front", "Trace here")


def test_defaults_and_scoped_instructions() -> None:
    production, manifest = build_spec("demo", "Example", "example", [SHOT])
    assert (production["width"], production["height"], production["fps"]) == (1080, 1920, 30)
    assert (manifest["duration_seconds"], manifest["aspect_ratio"]) == (60, "9:16")
    assert production["characters"] == {}
    shot = production["shots"][0]
    assert shot["template"] == "educational-tabletop"
    assert shot["params"]["language"] == "en"
    assert shot["characters"] == []
    for file in ("AGENTS.md", "CLAUDE.md", "prompts/OPENCODE_STYLE_PROMPT.txt",
                 "docs/PRODUCTION_QUICKSTART.md"):
        assert "MASTER_STYLE_GUIDE.md" in (ROOT / file).read_text()


def test_explicit_overrides_and_output_scope(tmp_path: Path) -> None:
    production, manifest = build_spec(
        "demo", "A", "example", [replace(SHOT, frames=48, caption="Un trait à suivre")],
        seconds=2, width=1920, height=1080, fps=24, language="fr",
        caption_words=4, template="insert",
    )
    assert manifest["aspect_ratio"] == "16:9"
    assert manifest["total_frames"] == 48
    assert production["shots"][0]["params"]["language"] == "fr"
    assert production["shots"][0]["template"] == "insert"
    silent, _ = build_spec("demo", "A", "example", [replace(SHOT, caption="")], caption_words=0)
    assert silent["shots"][0]["caption"] == ""
    with pytest.raises(ValueError, match="IDs"):
        write_spec(tmp_path, production, manifest)
    assert not list(tmp_path.iterdir())
    folder = tmp_path / "demo"
    folder.mkdir()
    write_spec(folder, production, manifest)
    assert {file.name for file in folder.iterdir()} == {
        "studio_production.json", "production_spec.json", "shot_manifest.json",
    }


@pytest.mark.parametrize("bad", [
    replace(SHOT, frames=1799), replace(SHOT, contact=""), replace(SHOT, view=""),
    replace(SHOT, result=""), replace(SHOT, operation=""), replace(SHOT, caption=""),
    replace(SHOT, caption="one two three four"), replace(SHOT, review_local=(1800,)),
])
def test_invalid_shot_list_is_rejected(bad: Shot) -> None:
    with pytest.raises(ValueError):
        build_spec("demo", "Example", "example", [bad])


def test_gauge_inputs_and_studio_planners() -> None:
    production, manifest = spec()
    root = ROOT / "productions" / "window_gauge_svg"
    for name in ("production_spec.json", "studio_production.json"):
        assert json.loads((root / name).read_text()) == production
    assert json.loads((root / "shot_manifest.json").read_text()) == manifest
    timeline = build_production_timeline(production)
    assert timeline.duration_in_frames == 180
    assert [(s.start_frame, s.end_frame) for s in timeline.shots] == [
        (0, 44), (45, 74), (75, 104), (105, 179),
    ]
    assert [s["params"]["phase"] for s in production["shots"]] == [
        "cut", "insert", "turn", "fill",
    ]
    plan = plan_visual_review(production)
    assert plan["read_only"] and not plan["automatic_approval"]
    assert set(manifest["selected_review_frames"]) <= set(plan["selected_frames"])
    assert {0, 22, 43, 44, 45, 46, 60, 74, 75, 90, 104, 105, 106, 140, 179} <= set(
        plan["selected_frames"]
    )
    motion = plan_motion_review(production)
    assert not motion["motion_quality_claimed"]
    assert [r["frame_count"] for r in motion["merged_ranges"]] == [180]
    assert "camera_changes" in motion["merged_ranges"][0]["categories"]
