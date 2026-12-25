"""Unit tests for Stage 3 selection resolution, timeline parity, and job naming."""

from __future__ import annotations

import json
import math
from pathlib import Path

import pytest

from stickman_studio.pipeline.stills.models import (
    BrowserIdentity,
    StillSelection,
    ToolchainFingerprint,
)
from stickman_studio.pipeline.stills.planner import (
    StillsPlanError,
    build_production_timeline,
    materialize_jobs,
    plan_stills,
    positive_integer,
    prepare_production,
    resolve_targets,
)

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = ROOT / "tests" / "fixtures" / "stills" / "two-shot-production.json"


def _timeline_and_selection(selection: StillSelection):
    payload = json.loads(FIXTURE.read_text(encoding="utf-8"))
    timeline = build_production_timeline(payload)
    return timeline, resolve_targets(timeline, selection)


def _toolchain(**overrides: object) -> ToolchainFingerprint:
    defaults: dict[str, object] = {
        "node_version": "v20.0.0",
        "remotion_version": "4.0.534",
        "remotion_cli_version": "4.0.534",
        "package_json_sha256": "a" * 64,
        "package_lock_path": "/tmp/package-lock.json",
        "package_lock_sha256": "b" * 64,
        "renderer_source_tree_sha256": "c" * 64,
        "browser": BrowserIdentity(
            status="version", version="157.0", source="managed"
        ),
        "platform_name": "linux",
        "machine": "x86_64",
        "cache_eligible": True,
        "cache_disabled_reason": None,
    }
    defaults.update(overrides)
    return ToolchainFingerprint(**defaults)  # type: ignore[arg-type]


def test_default_selection_uses_one_midpoint_per_shot() -> None:
    timeline, targets = _timeline_and_selection(StillSelection())
    assert timeline.fps == 30
    assert (timeline.width, timeline.height) == (1080, 1920)
    assert timeline.duration_in_frames == 30
    assert [(s.shot_id, s.start_frame, s.end_frame) for s in timeline.shots] == [
        ("open-shot", 0, 9),
        ("second-shot", 10, 29),
    ]
    assert [(t.frame, t.shot_id, t.shot_index, t.local_frame) for t in targets] == [
        (5, "open-shot", 0, 5),
        (20, "second-shot", 1, 10),
    ]
    assert all(t.expected_width == 1080 and t.expected_height == 1920 for t in targets)


def test_frames_alone_are_exact_union_without_midpoints_and_inclusive_at_boundaries() -> None:
    _, targets = _timeline_and_selection(StillSelection(frames=(0, 9, 10, 29)))
    assert [(t.frame, t.shot_id, t.local_frame) for t in targets] == [
        (0, "open-shot", 0),
        (9, "open-shot", 9),
        (10, "second-shot", 0),
        (29, "second-shot", 19),
    ]
    _, only = _timeline_and_selection(StillSelection(frames=(12,)))
    assert [(t.frame, t.shot_id, t.local_frame) for t in only] == [
        (12, "second-shot", 2)
    ]


def test_shot_ids_expand_to_midpoint_and_union_explicit_frames() -> None:
    _, targets = _timeline_and_selection(
        StillSelection(shot_ids=("second-shot",), frames=(0, 20))
    )
    assert [(t.frame, t.shot_id, t.local_frame) for t in targets] == [
        (0, "open-shot", 0),
        (20, "second-shot", 10),
    ]


def test_positions_apply_to_all_shots_and_union_frames() -> None:
    _, targets = _timeline_and_selection(
        StillSelection(positions=(0.0, 0.5, 1.0), frames=(9,))
    )
    frames = [t.frame for t in targets]
    assert frames == [0, 5, 9, 10, 20, 29]
    mapping = {t.frame: (t.shot_id, t.local_frame) for t in targets}
    assert mapping[0] == ("open-shot", 0)
    assert mapping[5] == ("open-shot", 5)
    assert mapping[9] == ("open-shot", 9)
    assert mapping[10] == ("second-shot", 0)
    assert mapping[20] == ("second-shot", 10)
    assert mapping[29] == ("second-shot", 19)


def test_shot_ids_and_positions_select_only_requested_shots_and_union_frames() -> None:
    _, targets = _timeline_and_selection(
        StillSelection(
            shot_ids=("second-shot",),
            positions=(0.0, 0.5, 1.0),
            frames=(1, 15),
        )
    )
    assert [(t.frame, t.shot_id, t.local_frame) for t in targets] == [
        (1, "open-shot", 1),
        (10, "second-shot", 0),
        (15, "second-shot", 5),
        (20, "second-shot", 10),
        (29, "second-shot", 19),
    ]


def test_position_rounding_clamps_and_deduplicates() -> None:
    payload = {
        "id": "rounding",
        "width": 64,
        "height": 64,
        "fps": 30,
        "shots": [{"id": "s", "template": "establishing", "durationInFrames": 4}],
    }
    timeline = build_production_timeline(payload)
    for position in (0.0, 0.4, 0.5, 0.9, 1.0):
        targets = resolve_targets(timeline, StillSelection(positions=(position,)))
        expected = min(3, math.floor(position * 3 + 0.5))
        assert targets[0].local_frame == expected
        assert targets[0].frame == expected
    deduped = resolve_targets(timeline, StillSelection(positions=(0.0, 0.0, 1.0, 1.0)))
    assert [t.frame for t in deduped] == [0, 3]


def test_positive_integer_matches_stage2_javascript_semantics() -> None:
    assert positive_integer(12.5, 30) == 13
    assert positive_integer(2.5, 30) == 3
    assert positive_integer(12.4, 30) == 12
    assert positive_integer(0.5, 30) == 1
    assert positive_integer(0, 30) == 30
    assert positive_integer(-5, 30) == 30
    assert positive_integer(float("nan"), 30) == 30
    assert positive_integer(float("inf"), 30) == 30
    assert positive_integer(True, 30) == 30
    payload = {
        "id": "fallback",
        "fps": 0,
        "width": 0,
        "height": -1,
        "shots": [
            {"id": "a", "template": "establishing", "durationInFrames": 0},
            {"id": "b", "template": "dialogue", "durationInFrames": 2},
        ],
    }
    timeline = build_production_timeline(payload)
    assert (timeline.fps, timeline.width, timeline.height) == (30, 1080, 1920)
    assert timeline.shots[0].duration_in_frames == 30
    assert timeline.shots[1].duration_in_frames == 2


@pytest.mark.parametrize(
    ("selection", "message"),
    [
        (StillSelection(shot_ids=()), "shot_ids"),
        (StillSelection(frames=()), "frames"),
        (StillSelection(positions=()), "positions"),
        (StillSelection(shot_ids=("missing",)), "unknown shot_ids"),
        (StillSelection(frames=(-1,)), "outside"),
        (StillSelection(frames=(30,)), "outside"),
        (StillSelection(frames=(True,)), "integers"),
        (StillSelection(positions=(1.1,)), "between"),
        (StillSelection(positions=(-0.1,)), "between"),
        (StillSelection(positions=(float("nan"),)), "between"),
        (StillSelection(positions=(float("inf"),)), "between"),
    ],
)
def test_invalid_selections_are_rejected(
    selection: StillSelection, message: str
) -> None:
    with pytest.raises(StillsPlanError, match=message):
        _timeline_and_selection(selection)


def test_production_validation_rejects_bad_schema(tmp_path: Path) -> None:
    production = tmp_path / "bad.json"
    production.write_text("{not-json", encoding="utf-8")
    with pytest.raises(StillsPlanError, match="cannot read production JSON"):
        plan_stills(production)
    production.write_text(json.dumps({"id": "x", "shots": []}), encoding="utf-8")
    with pytest.raises(StillsPlanError, match="non-empty 'shots'"):
        plan_stills(production)
    production.write_text(
        json.dumps(
            {
                "id": "x",
                "shots": [
                    {"id": "s", "template": "establishing", "durationInFrames": 1},
                    {"id": "s", "template": "dialogue", "durationInFrames": 1},
                ],
            }
        ),
        encoding="utf-8",
    )
    with pytest.raises(StillsPlanError, match="duplicate shot id"):
        plan_stills(production)
    production.write_text(
        json.dumps(
            {
                "id": "x",
                "shots": [{"id": "s", "durationInFrames": 1}],
            }
        ),
        encoding="utf-8",
    )
    with pytest.raises(StillsPlanError, match="'template'"):
        plan_stills(production)
    with pytest.raises(StillsPlanError, match="composition"):
        plan_stills(FIXTURE, composition="NotAComposition")
    with pytest.raises(StillsPlanError, match="image format"):
        plan_stills(FIXTURE, image_format="gif")


def test_prepare_production_fingerprints_and_materialized_jobs_are_deterministic() -> None:
    prepared = prepare_production(FIXTURE, selection=StillSelection(frames=(5, 12)))
    assert prepared.plan.production_id == "two-shot-fixture"
    assert prepared.plan.total_frames == 30
    assert len(prepared.source_fingerprint.sha256) == 64
    toolchain = _toolchain()
    first = materialize_jobs(prepared.plan, toolchain)
    second = materialize_jobs(prepared.plan, toolchain)
    assert first == second
    assert [job.frame for job in first] == [5, 12]
    assert [job.shot_id for job in first] == ["open-shot", "second-shot"]
    assert first[0].relative_output.startswith("stills/shot-00-open-shot/frame-000005-")
    assert first[0].relative_output.endswith(".png")
    assert all(len(job.job_id) == 16 for job in first)
    assert len({job.job_id for job in first}) == 2

    jpeg = prepare_production(
        FIXTURE, selection=StillSelection(frames=(5, 12)), image_format="jpeg"
    ).plan
    webp = prepare_production(
        FIXTURE, selection=StillSelection(frames=(5, 12)), image_format="webp"
    ).plan
    jpeg_jobs = materialize_jobs(jpeg, toolchain)
    webp_jobs = materialize_jobs(webp, toolchain)
    assert jpeg_jobs[0].relative_output.endswith(".jpg")
    assert webp_jobs[0].relative_output.endswith(".webp")
    assert jpeg_jobs[0].job_id != webp_jobs[0].job_id
    changed_tool = _toolchain(node_version="v21")
    assert materialize_jobs(prepared.plan, changed_tool)[0].job_id != first[0].job_id


def test_composition_changes_plan_identity_but_not_frame_mapping() -> None:
    preview = plan_stills(FIXTURE, selection=StillSelection(frames=(5, 12)))
    film = plan_stills(
        FIXTURE,
        selection=StillSelection(frames=(5, 12)),
        composition="StudioFilm",
    )
    assert [(t.frame, t.shot_id, t.local_frame) for t in preview.targets] == [
        (t.frame, t.shot_id, t.local_frame) for t in film.targets
    ]
    assert preview.composition == "StudioPreview"
    assert film.composition == "StudioFilm"
