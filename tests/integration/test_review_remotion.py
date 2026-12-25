"""Mandatory real Remotion integration for Stage 4 contact sheets and review."""

from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest
from PIL import Image

from stickman_studio.pipeline.review.ledger import ReviewLedger
from stickman_studio.pipeline.review.models import (
    ContactSheetOptions,
    ContactSheetRequest,
)
from stickman_studio.pipeline.review.sheets import (
    apply_review_decision,
    build_contact_sheets,
)
from stickman_studio.pipeline.review.source import load_stage3_run
from stickman_studio.pipeline.review.workspace import ReviewWorkspace
from stickman_studio.pipeline.stills.models import (
    BatchStillsRequest,
    StillsConfig,
    StillSelection,
)
from stickman_studio.pipeline.stills.supervisor import supervise_stills

ROOT = Path(__file__).resolve().parents[2]
ENTRY_ROOT = ROOT / "remotion-entry"
REMOTION_CLI = ENTRY_ROOT / "node_modules" / "@remotion" / "cli" / "remotion-cli.js"
REMOTION_ENTRY = ENTRY_ROOT / "src" / "index.ts"
PRODUCTION = ROOT / "tests" / "fixtures" / "stills" / "two-shot-production.json"


@pytest.mark.integration
def test_real_remotion_stills_contact_sheet_cache_reuse_and_approval(
    tmp_path: Path, monkeypatch: Any
) -> None:
    if not REMOTION_CLI.is_file() or not REMOTION_ENTRY.is_file():
        pytest.fail(
            "real Remotion integration prerequisites are missing; this test must not skip: "
            f"cli={REMOTION_CLI} entry={REMOTION_ENTRY}"
        )
    stills_config = StillsConfig(
        remotion_cli=REMOTION_CLI,
        remotion_entry=REMOTION_ENTRY,
        remotion_entry_root=ENTRY_ROOT,
        node_binary="node",
        max_workers=1,
        timeout_seconds=240.0,
        max_retries=0,
        retry_backoff_seconds=0.0,
        termination_grace_seconds=1.0,
        cache_dir=tmp_path / "stills-cache",
        protected_roots=(),
    )
    stills_request = BatchStillsRequest(
        production_path=PRODUCTION,
        selection=StillSelection(frames=(5, 12)),
        composition="StudioPreview",
        image_format="png",
        run_dir=tmp_path / "stills-run",
    )
    stills_report = supervise_stills(stills_config, stills_request, project_root=ROOT)
    assert stills_report.status == "completed", stills_report.jobs
    assert stills_report.counts["succeeded"] == 2
    source_paths = [Path(str(job.output_path)) for job in stills_report.jobs]
    for source_path in source_paths:
        with Image.open(source_path) as source_image:
            assert source_image.size == (1080, 1920)
            assert source_image.format == "PNG"

    options = ContactSheetOptions(
        columns=2,
        rows=1,
        tile_width=270,
        tile_height=480,
        margin=16,
        gap=12,
        caption_height=40,
    )
    review_root = tmp_path / "review"
    request = ContactSheetRequest(
        run_dir=tmp_path / "stills-run",
        review_root=review_root,
        options=options,
        project_root=tmp_path,
    )
    first = build_contact_sheets(request)
    assert first.status == "completed"
    assert first.reused is False
    assert first.stats.source_images_decoded == 2
    assert first.stats.source_images_composed == 2
    assert first.stats.pages_created == 1
    assert [tile.frame for tile in first.tiles] == [5, 12]
    page_path = Path(first.pages[0].path)
    assert page_path.is_file()
    with Image.open(page_path) as sheet_image:
        assert sheet_image.size == (
            options.page_width,
            options.page_height,
        )
        assert sheet_image.format == "JPEG"
        colors = sheet_image.convert("RGB").getcolors(maxcolors=200000)
        assert colors is not None and len(colors) > 20
    timing = json.loads(Path(first.timing_json_path).read_text(encoding="utf-8"))
    assert any(stage["stage"] == "compose_contact_sheet_page" for stage in timing["stages"])
    assert any(stage["stage"] == "load_stage3_run" for stage in timing["stages"])

    import stickman_studio.pipeline.review.sheets as sheets_module

    def fail_compose(*args: Any, **kwargs: Any) -> Any:
        raise AssertionError("cached contact sheet must not decode or compose source images")

    monkeypatch.setattr(sheets_module, "compose_contact_sheets", fail_compose)
    second = build_contact_sheets(request)
    assert second.reused is True
    assert second.stats.source_images_decoded == 0
    assert second.stats.source_images_composed == 0
    assert second.pages == first.pages

    approved = apply_review_decision(
        tmp_path / "stills-run",
        [first.tiles[0].job_id],
        "approve",
        reviewer="integration",
        review_root=review_root,
        project_root=tmp_path,
    )
    assert approved.counts["approved"] == 1
    third = build_contact_sheets(request)
    assert third.reused is True
    assert third.stats.source_images_decoded == 0
    assert third.counts["approved"] == 1
    assert third.pages == first.pages

    snapshot = load_stage3_run(tmp_path / "stills-run")
    workspace = ReviewWorkspace.open(request, snapshot, create=False)
    ledger = ReviewLedger.load(workspace)
    stale_snapshot = replace(snapshot, source_file_sha256="0" * 64)
    resolved = ledger.resolve(stale_snapshot, stale_snapshot.records[0])
    assert resolved.state == "approval_stale"
