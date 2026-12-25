"""Mandatory real Remotion integration for Stage 3 multi-shot batch stills."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from stickman_studio.pipeline.manifest import load_manifest, validate_manifest
from stickman_studio.pipeline.stills.__main__ import main
from stickman_studio.pipeline.stills.models import (
    BatchStillsRequest,
    StillsConfig,
    StillSelection,
)
from stickman_studio.pipeline.stills.renderer import validate_still_image
from stickman_studio.pipeline.stills.supervisor import supervise_stills
from stickman_studio.pipeline.stills.toolchain import probe_still_image_formats

ROOT = Path(__file__).resolve().parents[2]
ENTRY_ROOT = ROOT / "remotion-entry"
REMOTION_CLI = ENTRY_ROOT / "node_modules" / "@remotion" / "cli" / "remotion-cli.js"
REMOTION_ENTRY = ENTRY_ROOT / "src" / "index.ts"
PRODUCTION = ROOT / "tests" / "fixtures" / "stills" / "two-shot-production.json"


@pytest.mark.integration
def test_real_multi_shot_stills_and_real_cache_hit(tmp_path: Path) -> None:
    if not REMOTION_CLI.is_file() or not REMOTION_ENTRY.is_file():
        pytest.fail(
            "real Remotion integration prerequisites are missing; this test must not skip: "
            f"cli={REMOTION_CLI} entry={REMOTION_ENTRY}"
        )
    config = StillsConfig(
        remotion_cli=REMOTION_CLI,
        remotion_entry=REMOTION_ENTRY,
        remotion_entry_root=ENTRY_ROOT,
        node_binary="node",
        max_workers=1,
        timeout_seconds=240.0,
        max_retries=0,
        retry_backoff_seconds=0.0,
        termination_grace_seconds=1.0,
        cache_dir=tmp_path / "cache",
        protected_roots=(),
    )
    assert probe_still_image_formats(config) == ("png", "jpeg")
    request = BatchStillsRequest(
        production_path=PRODUCTION,
        selection=StillSelection(frames=(5, 12)),
        composition="StudioPreview",
        image_format="png",
        run_dir=tmp_path / "run-first",
    )
    first = supervise_stills(config, request, project_root=ROOT)
    assert first.status == "completed", first.jobs
    assert first.counts["succeeded"] == 2
    assert first.cache_enabled is True, first.cache_disabled_reason
    assert [result.job.frame for result in first.jobs] == [5, 12]
    assert [result.job.shot_id for result in first.jobs] == [
        "open-shot",
        "second-shot",
    ]
    assert [result.job.local_frame for result in first.jobs] == [5, 2]
    assert all(result.status == "succeeded" for result in first.jobs)
    assert all(len(result.attempts) == 1 for result in first.jobs)
    assert all(result.attempts[0].status == "ok" for result in first.jobs)
    assert all(
        attempt.actual_width == 1080 and attempt.actual_height == 1920
        for result in first.jobs
        for attempt in result.attempts
    )
    first_hashes: dict[int, str | None] = {}
    for result in first.jobs:
        assert result.output_path is not None
        output = Path(result.output_path)
        assert output.is_file()
        inspection = validate_still_image(
            output,
            expected_format="png",
            expected_width=1080,
            expected_height=1920,
        )
        assert (inspection.width, inspection.height) == (1080, 1920)
        first_hashes[result.job.frame] = result.output_sha256
    assert len(set(first_hashes.values())) == 2
    manifest = load_manifest(Path(first.manifest_path))
    validation = validate_manifest(
        manifest, artifact_root=Path(first.run_dir)
    )
    assert validation.ok, validation.issues
    assert len(manifest.inputs) == 4
    assert len(manifest.outputs) == 2
    for artifact in (
        first.report_json_path,
        first.report_markdown_path,
        first.timing_json_path,
        first.timing_markdown_path,
    ):
        assert Path(artifact).is_file(), artifact

    cached_request = BatchStillsRequest(
        production_path=PRODUCTION,
        selection=StillSelection(frames=(5, 12)),
        composition="StudioPreview",
        image_format="png",
        run_dir=tmp_path / "run-second",
    )
    second = supervise_stills(config, cached_request, project_root=ROOT)
    assert second.status == "completed", second.jobs
    assert second.cache_enabled is True
    assert second.cache_hits == 2
    assert second.counts["cache_hit"] == 2
    assert all(result.status == "cache_hit" for result in second.jobs)
    assert all(result.attempts == () for result in second.jobs)
    for result in second.jobs:
        assert result.output_path is not None
        output = Path(result.output_path)
        validate_still_image(
            output,
            expected_format="png",
            expected_width=1080,
            expected_height=1920,
        )
        assert result.output_sha256 == first_hashes[result.job.frame]
        assert output.read_bytes() == (
            Path(first.run_dir)
            / next(
                item.output_path
                for item in first.jobs
                if item.job.frame == result.job.frame
            )
        ).read_bytes()
    second_manifest = load_manifest(Path(second.manifest_path))
    assert validate_manifest(
        second_manifest, artifact_root=Path(second.run_dir)
    ).ok


@pytest.mark.integration
def test_cli_rejects_unavailable_webp_before_creating_workspace(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    run_dir = tmp_path / "run"
    code = main(
        [
            str(PRODUCTION),
            "--frame",
            "5",
            "--image-format",
            "webp",
            "--run-dir",
            str(run_dir),
            "--cache-dir",
            str(tmp_path / "cache"),
            "--json",
        ]
    )
    captured = capsys.readouterr()
    assert code == 1
    assert "not supported by the installed Remotion renderer" in captured.err
    assert "webp" in captured.err
    assert not run_dir.exists()


@pytest.mark.integration
def test_cli_renders_real_jpeg_and_prints_report_json(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    run_dir = tmp_path / "run"
    code = main(
        [
            str(ROOT / "tests" / "fixtures" / "stills" / "small-production.json"),
            "--frame",
            "1",
            "--image-format",
            "jpeg",
            "--run-dir",
            str(run_dir),
            "--cache-dir",
            str(tmp_path / "cache"),
            "--timeout-seconds",
            "120",
            "--json",
        ]
    )
    captured = capsys.readouterr()
    assert code == 0, captured.err
    payload = json.loads(captured.out)
    assert payload["status"] == "completed"
    assert payload["counts"]["succeeded"] == 1
    job = payload["jobs"][0]
    output = Path(job["output_path"])
    inspection = validate_still_image(
        output,
        expected_format="jpeg",
        expected_width=64,
        expected_height=96,
    )
    assert inspection.image_format == "jpeg"
    assert Path(payload["manifest_path"]).is_file()
