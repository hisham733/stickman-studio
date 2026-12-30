import json
from pathlib import Path

from productions.how_gears_work.build_spec import spec
from stickman_studio.pipeline.review.planning import plan_motion_review, plan_visual_review
from stickman_studio.pipeline.stills.planner import build_production_timeline

ROOT = Path(__file__).resolve().parents[1]


def test_gears_spec_matches_brief() -> None:
    production, manifest = spec()
    root = ROOT / "productions" / "how_gears_work"
    for name in ("production_spec.json", "studio_production.json"):
        assert json.loads((root / name).read_text()) == production
    assert json.loads((root / "shot_manifest.json").read_text()) == manifest
    assert production["id"] == "how_gears_work"
    assert (production["width"], production["height"], production["fps"]) == (1080, 1920, 30)
    assert (manifest["total_frames"], manifest["duration_seconds"]) == (450, 15.0)
    assert manifest["resolution"] == "1080x1920"
    assert manifest["aspect_ratio"] == "9:16"
    assert manifest["total_shots"] == 5
    assert [shot["durationInFrames"] for shot in production["shots"]] == [90, 90, 120, 90, 60]
    assert [s["params"]["phase"] for s in production["shots"]] == [
        "spin", "mesh", "ratio", "lift", "overview",
    ]
    assert [s["caption"] for s in production["shots"]] == [
        "How gears work", "Opposite directions", "3 turns become 1",
        "More torque", "Less speed. More torque.",
    ]
    assert all(s["template"] == "educational-tabletop" for s in production["shots"])
    assert all(s["params"]["subject"] == "gears" for s in production["shots"])
    assert all(s["params"]["language"] == "en" for s in production["shots"])
    assert manifest["selected_review_frames"] == [
        0, 45, 89, 90, 106, 124, 179, 180, 220, 260, 299,
        300, 325, 350, 375, 389, 390, 410, 430, 449,
    ]


def test_gears_timeline_and_review_plans() -> None:
    production, manifest = spec()
    timeline = build_production_timeline(production)
    assert timeline.duration_in_frames == 450
    assert [(s.start_frame, s.end_frame) for s in timeline.shots] == [
        (0, 89), (90, 179), (180, 299), (300, 389), (390, 449),
    ]
    visual = plan_visual_review(production)
    assert visual["read_only"] and not visual["automatic_approval"]
    assert set(manifest["selected_review_frames"]) <= set(visual["selected_frames"])
    motion = plan_motion_review(production)
    assert not motion["motion_quality_claimed"]
    assert sum(r["frame_count"] for r in motion["merged_ranges"]) == 450
