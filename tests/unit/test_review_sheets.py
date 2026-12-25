"""Unit tests for contact-sheet generation, caching, and Stage 3 isolation."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

import pytest
from PIL import Image

from stickman_studio.pipeline.review.errors import ReviewActionError, ReviewWorkspaceError
from stickman_studio.pipeline.review.models import ContactSheetRequest
from stickman_studio.pipeline.review.sheets import (
    apply_review_decision,
    build_contact_sheets,
)
from tests.fixtures.review.stage3_run_factory import make_stage3_run


def _tree_fingerprint(root: Path) -> dict[str, str]:
    result: dict[str, str] = {}
    for path in sorted(root.rglob("*")):
        if path.is_file():
            result[path.relative_to(root).as_posix()] = hashlib.sha256(
                path.read_bytes()
            ).hexdigest()
    return result


def test_generates_contact_sheet_from_stage3_outputs_without_copying_or_modifying_them(
    tmp_path: Path, monkeypatch: Any
) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=5)
    before = _tree_fingerprint(fixture.run_dir)
    from stickman_studio.pipeline.stills.cache import StillsCache
    from stickman_studio.pipeline.stills.renderer import RemotionStillRenderer
    from stickman_studio.pipeline.stills.supervisor import StillsSupervisor

    def fail(*args: Any, **kwargs: Any) -> Any:
        raise AssertionError("Stage 4 must not render or write the Stage 3 cache")

    monkeypatch.setattr(RemotionStillRenderer, "execute", fail)
    monkeypatch.setattr(StillsSupervisor, "run", fail)
    monkeypatch.setattr(StillsCache, "store", fail)

    report = build_contact_sheets(
        ContactSheetRequest(
            run_dir=fixture.run_dir,
            review_root=tmp_path / "review",
            project_root=tmp_path,
        )
    )
    assert report.status == "completed"
    assert report.reused is False
    assert report.stats.source_images_decoded == 5
    assert report.stats.source_images_composed == 5
    assert report.stats.placeholder_tiles == 0
    assert report.stats.pages_created == 1
    assert len(report.pages) == 1
    page = report.pages[0]
    assert Path(page.path).is_file()
    assert (page.width, page.height) == (1176, 1652)
    assert page.tile_count == 5
    assert report.counts["needs_review"] == 5
    assert report.counts["total"] == 5
    with Image.open(page.path) as image:
        assert image.size == (page.width, page.height)
        assert image.format == "JPEG"
    assert Path(report.report_json_path).is_file()
    assert Path(report.report_markdown_path).is_file()
    assert Path(report.timing_json_path).is_file()
    assert Path(report.timing_markdown_path).is_file()
    payload = json.loads(Path(report.report_json_path).read_text(encoding="utf-8"))
    assert payload["source_manifest_path"] == str(fixture.run_dir / "manifest.json")
    assert len(payload["tiles"]) == 5
    assert _tree_fingerprint(fixture.run_dir) == before


def test_second_run_reuses_page_cache_with_zero_decoded_or_composed_images(
    tmp_path: Path,
) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=4)
    review_root = tmp_path / "review"
    request = ContactSheetRequest(
        run_dir=fixture.run_dir, review_root=review_root, project_root=tmp_path
    )
    first = build_contact_sheets(request)
    first_page = Path(first.pages[0].path)
    first_mtime = first_page.stat().st_mtime_ns
    first_bytes = first_page.read_bytes()
    second = build_contact_sheets(request)
    assert second.reused is True
    assert second.stats.source_images_decoded == 0
    assert second.stats.source_images_composed == 0
    assert second.stats.pages_created == 0
    assert second.pages == first.pages
    assert Path(second.pages[0].path) == first_page
    assert first_page.stat().st_mtime_ns == first_mtime
    assert first_page.read_bytes() == first_bytes
    assert second.report_json_path != first.report_json_path
    timing = json.loads(Path(second.timing_json_path).read_text(encoding="utf-8"))
    lookup = next(stage for stage in timing["stages"] if stage["stage"] == "sheet_cache_lookup")
    assert lookup["metadata"]["reused"] is True
    assert not any(
        stage["stage"] == "compose_contact_sheet_page" for stage in timing["stages"]
    )


def test_approval_change_updates_report_without_recomposing_pages(tmp_path: Path) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=2)
    review_root = tmp_path / "review"
    request = ContactSheetRequest(
        run_dir=fixture.run_dir, review_root=review_root, project_root=tmp_path
    )
    first = build_contact_sheets(request)
    apply_review_decision(
        fixture.run_dir,
        [fixture.job_ids[0]],
        "approve",
        review_root=review_root,
        project_root=tmp_path,
    )
    second = build_contact_sheets(request)
    assert second.reused is True
    assert second.stats.source_images_decoded == 0
    assert second.stats.source_images_composed == 0
    assert second.pages == first.pages
    assert second.counts["approved"] == 1
    approved = next(tile for tile in second.tiles if tile.job_id == fixture.job_ids[0])
    assert approved.approval_state == "approved"
    assert "approved" in Path(second.report_markdown_path).read_text(encoding="utf-8")


def test_invalid_cache_entry_is_left_untouched_and_fallback_pages_are_used(
    tmp_path: Path,
) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=2)
    review_root = tmp_path / "review"
    request = ContactSheetRequest(
        run_dir=fixture.run_dir, review_root=review_root, project_root=tmp_path
    )
    first = build_contact_sheets(request)
    cache_page = Path(first.pages[0].path)
    cache_page.write_bytes(b"corrupted cache page")
    corrupted_bytes = cache_page.read_bytes()
    second = build_contact_sheets(request)
    assert second.reused is False
    assert second.warnings
    assert "invalid" in second.warnings[0]
    assert second.stats.source_images_decoded == 2
    assert Path(second.pages[0].path) != cache_page
    assert Path(second.pages[0].path).is_file()
    assert cache_page.read_bytes() == corrupted_bytes


def test_failed_jobs_render_placeholders_and_can_be_excluded(tmp_path: Path) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=2, failed_count=1)
    review_root = tmp_path / "review"
    report = build_contact_sheets(
        ContactSheetRequest(
            run_dir=fixture.run_dir, review_root=review_root, project_root=tmp_path
        )
    )
    assert report.status == "completed_with_warnings"
    assert report.counts["unavailable"] == 1
    assert report.stats.placeholder_tiles == 1
    assert report.stats.source_images_decoded == 2
    unavailable = next(
        tile for tile in report.tiles if tile.source_status == "failed"
    )
    assert unavailable.approval_state == "unavailable"
    with pytest.raises(ReviewActionError):
        apply_review_decision(
            fixture.run_dir,
            [fixture.failed_job_ids[0]],
            "approve",
            review_root=review_root,
            project_root=tmp_path,
        )
    filtered = build_contact_sheets(
        ContactSheetRequest(
            run_dir=fixture.run_dir,
            review_root=review_root,
            project_root=tmp_path,
            include_incomplete=False,
        )
    )
    assert len(filtered.tiles) == 2
    assert all(tile.source_valid for tile in filtered.tiles)


def test_review_root_inside_run_or_protected_root_is_refused(tmp_path: Path) -> None:
    fixture = make_stage3_run(tmp_path / "runs", still_count=1)
    with pytest.raises(ReviewWorkspaceError, match="outside"):
        build_contact_sheets(
            ContactSheetRequest(
                run_dir=fixture.run_dir,
                review_root=fixture.run_dir / "review",
                project_root=tmp_path,
            )
        )
    protected = tmp_path / "projects"
    protected.mkdir()
    with pytest.raises(ReviewWorkspaceError, match="protected"):
        build_contact_sheets(
            ContactSheetRequest(
                run_dir=fixture.run_dir,
                review_root=protected / "review",
                project_root=tmp_path,
            )
        )
    assert list(protected.iterdir()) == []
