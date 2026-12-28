"""Mock-only Stage 7.6.3 incremental still/review reuse tests (scenarios A-T)."""

from __future__ import annotations

import copy
import json
import math
import threading
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest
from PIL import Image

from stickman_studio.pipeline.manifest import load_manifest, validate_manifest
from stickman_studio.pipeline.production.thermal import ThermalSettings
from stickman_studio.pipeline.review.layout import paginate
from stickman_studio.pipeline.review.models import ContactSheetOptions, ContactSheetRequest
from stickman_studio.pipeline.review.page_cache import page_identity_key
from stickman_studio.pipeline.review.sheets import (
    apply_review_decision,
    build_contact_sheets,
    review_status,
)
from stickman_studio.pipeline.review.source import load_stage3_run
from stickman_studio.pipeline.stills import supervisor as supervisor_module
from stickman_studio.pipeline.stills.batch_renderer import (
    BatchJobOutcome,
    BatchRenderOutcome,
    BatchStillRenderer,
)
from stickman_studio.pipeline.stills.cache import compute_cache_key
from stickman_studio.pipeline.stills.models import (
    BatchStillsReport,
    BatchStillsRequest,
    StillsConfig,
    StillSelection,
)
from stickman_studio.pipeline.stills.planner import materialize_jobs, prepare_production
from stickman_studio.pipeline.stills.supervisor import StillsSupervisor
from stickman_studio.pipeline.stills.toolchain import inspect_toolchain
from stickman_studio.utils.subprocess import CommandResult, ProcessRunner
from tests.fixtures.review.stage3_run_factory import make_stage3_run

EXTRA_SHOT_IDS = tuple(f"shot-{index:02d}" for index in range(16))


class StubNodeRunner(ProcessRunner):
    def __init__(self) -> None:
        super().__init__()
        self.calls: list[list[str]] = []

    def run(
        self,
        command: list[str],
        *,
        cwd: Path | None = None,
        env: dict[str, str] | None = None,
        timeout: float | None = None,
    ) -> CommandResult:
        self.calls.append(list(command))
        if command[:2] == ["node", "--version"]:
            return CommandResult(command=command, returncode=0, stdout="v20.19.6\n")
        return CommandResult(command=command, returncode=1, stderr="unexpected command")


class FakeThermalWatcher:
    instances: list[FakeThermalWatcher] = []

    def __init__(
        self,
        settings: ThermalSettings,
        *,
        node_binary: str = "node",
        on_abort: Any = None,
        **kwargs: Any,
    ) -> None:
        self.settings = settings
        self.on_abort = on_abort
        self.aborted = False
        self.abort_payload: dict[str, Any] | None = None
        FakeThermalWatcher.instances.append(self)

    def start(self, timeout: float = 15.0) -> dict[str, Any]:
        return {
            "schema_version": "1.0",
            "enabled": True,
            "status": "ok",
            "ok": True,
            "max_temp_c": 40.0,
        }

    def trigger_abort(self, payload: dict[str, Any]) -> None:
        self.aborted = True
        self.abort_payload = payload
        if self.on_abort is not None:
            self.on_abort(payload)

    def stop(self, timeout: float = 5.0) -> dict[str, Any]:
        return {
            "schema_version": "1.0",
            "enabled": True,
            "status": "aborted" if self.aborted else "ok",
            "ok": not self.aborted,
            "abort": self.abort_payload if self.aborted else None,
            "abort_reason": "cpu_temperature" if self.aborted else None,
            "max_temp_c": 91.0 if self.aborted else 40.0,
            "end_temp_c": 91.0 if self.aborted else 40.0,
        }


def write_file(path: Path, text: str | bytes) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(text, bytes):
        path.write_bytes(text)
    else:
        path.write_text(text, encoding="utf-8")
    return path


def make_production_payload() -> dict[str, Any]:
    templates = ("establishing", "dialogue", "action", "reaction", "insert", "reveal")
    backdrops = ("desert", "warehouse", "street", "forest")
    shots: list[dict[str, Any]] = []
    for index in range(24):
        shot_id = f"shot-{index:02d}"
        template = templates[index % len(templates)]
        character_id = "hero" if index >= 16 else "sidekick"
        shot: dict[str, Any] = {
            "id": shot_id,
            "template": template,
            "title": f"Shot {index:02d}",
            "subtitle": f"Subtitle {index:02d}",
            "caption": f"Caption {index:02d}",
            "durationInFrames": 30,
            "backdrop": backdrops[index % len(backdrops)],
            "accent": "#f0ae4a" if index % 2 == 0 else "#3fb5a6",
            "focusCharacterId": character_id,
            "characters": [
                {
                    "characterId": character_id,
                    "x": 320 + (index % 5) * 90,
                    "pose": "stand",
                    "expression": "neutral",
                    "facing": "right" if index % 2 == 0 else "left",
                }
            ],
            "props": [],
            "params": {"cameraZoom": 1.0},
        }
        if template == "dialogue":
            shot["dialogue"] = [
                {
                    "speakerId": character_id,
                    "startFrame": 0,
                    "endFrame": 29,
                    "text": f"Dialogue line {index}",
                }
            ]
        shots.append(shot)
    return {
        "schemaVersion": "1.0",
        "id": "incremental-fixture",
        "title": "Incremental Fixture",
        "subtitle": "24 shots / 40 stills / 4 pages",
        "fps": 30,
        "width": 160,
        "height": 240,
        "backgroundColor": "#05070c",
        "characters": {
            "hero": {"libraryId": "hero", "name": "Hero", "palette": {"accent": "#ff0000"}},
            "sidekick": {
                "libraryId": "sidekick",
                "name": "Sidekick",
                "palette": {"accent": "#00ff00"},
            },
            "unused": {"libraryId": "hero", "name": "Unused", "palette": {"accent": "#0000ff"}},
        },
        "shots": shots,
    }


def selection_for_payload(payload: dict[str, Any]) -> StillSelection:
    frames: list[int] = []
    cursor = 0
    for shot in payload["shots"]:
        duration = max(1, int(shot["durationInFrames"]))
        local_mid = min(duration - 1, math.floor(0.5 * (duration - 1) + 0.5))
        frames.append(cursor + local_mid)
        if shot["id"] in EXTRA_SHOT_IDS and duration > 1:
            extra = 1 if local_mid != 1 else 0
            frames.append(cursor + extra)
        cursor += duration
    return StillSelection(frames=tuple(sorted(set(frames))))


def make_entry_tree(root: Path) -> tuple[Path, Path, Path]:
    entry = root / "entry"
    package = {"name": "entry", "version": "0.1.0"}
    write_file(entry / "package.json", json.dumps(package))
    write_file(entry / "package-lock.json", json.dumps({"lockfileVersion": 3}))
    write_file(entry / "remotion.config.ts", "Config.setRspack(true);\n")
    write_file(entry / "src" / "index.ts", "export const entry = 1;\n")
    write_file(
        entry / "src" / "studio" / "StudioProgram.tsx",
        "import { useCurrentFrame } from 'remotion';\n"
        "export const StudioProgram = () => { const frame = useCurrentFrame();\n"
        "const active = { localFrame: frame };\n"
        "return <StudioShotRenderer frame={active.localFrame} />; };\n",
    )
    write_file(
        entry / "src" / "studio" / "StudioShotRenderer.tsx",
        "export const StudioShotRenderer = (props) => null;\n",
    )
    write_file(
        entry / "src" / "studio" / "shotTemplates.tsx",
        "export const safeTemplate = true;\n",
    )
    write_file(
        entry / "src" / "studio" / "timeline.ts",
        "export const buildStudioTimeline = (production) => "
        "production.shots.map((shot) => shot);\n",
    )
    write_file(
        entry / "src" / "studio" / "types.ts",
        "export type Shot = { shotIndex: number; shotCount: number };\n",
    )
    write_file(entry / "src" / "studio" / "StudioPreview.tsx", "export const A = 1;\n")
    write_file(entry / "public" / "assets" / "texture.png", b"texture-v1")
    write_file(entry / "public" / "fonts" / "demo.woff2", b"font-v1")
    write_file(
        entry / "node_modules" / "remotion" / "package.json",
        json.dumps({"version": "4.0.534"}),
    )
    write_file(
        entry / "node_modules" / "@remotion" / "cli" / "package.json",
        json.dumps({"version": "4.0.534"}),
    )
    write_file(
        entry / "node_modules" / "@remotion" / "cli" / "remotion-cli.js",
        "// cli\n",
    )
    write_file(
        entry / "node_modules" / "@remotion" / "renderer" / "package.json",
        json.dumps({"version": "4.0.534"}),
    )
    write_file(
        entry / "node_modules" / "@remotion" / "renderer" / "dist" / "image-format.js",
        "export const x = 1;\n",
    )
    write_file(
        entry / ".remotion" / "chrome-headless-shell" / "VERSION",
        "157.0.8080.0-remotion-v3\n",
    )
    write_file(root / "project" / "remotion_public" / "logo.svg", "<svg>v1</svg>")
    system_fonts = root / "system-fonts"
    write_file(system_fonts / "host.ttf", b"system-font-v1")
    return entry, root / "project", system_fonts


class Stage763Harness:
    def __init__(self, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
        self.tmp_path = tmp_path
        self.monkeypatch = monkeypatch
        self.entry, self.project, self.system_fonts = make_entry_tree(tmp_path)
        self.cache_dir = tmp_path / "stills-cache"
        self.runs_root = tmp_path / "runs"
        self.review_root = tmp_path / "review"
        self.batch_calls: list[list[str]] = []
        self.rendered_frames: list[int] = []
        self.thermal_abort_after: int | None = None
        self.max_retries = 0
        self._counter = 0
        self._install()
        self.base_payload = make_production_payload()

    def _install(self) -> None:
        m = self.monkeypatch
        m.setattr(
            supervisor_module,
            "probe_still_image_formats",
            lambda config: ("png", "jpeg", "webp", "pdf"),
        )
        m.setattr(
            supervisor_module,
            "inspect_toolchain",
            lambda config: inspect_toolchain(config, runner=StubNodeRunner()),
        )
        m.setattr(
            supervisor_module,
            "select_concurrency",
            lambda **kwargs: {
                "schema_version": "1.0",
                "ok": True,
                "action": "render",
                "requested_profile": kwargs.get("profile"),
                "requested_concurrency": kwargs.get("manual_concurrency"),
                "selected_concurrency": 1,
                "fallback_used": False,
                "fallback_reasons": [],
                "reasons": ["mock"],
                "selection_overhead_ms": 0.0,
                "thermal": {"decision": "headroom_ok"},
            },
        )
        m.setattr(BatchStillRenderer, "validate_prerequisites", lambda self: None)
        m.setattr(supervisor_module, "ThermalWatcher", FakeThermalWatcher)
        harness = self

        def fake_execute_batch(
            renderer_self: BatchStillRenderer,
            jobs: tuple[Any, ...],
            plan: Any,
            *,
            props_path: Path,
            output_paths: dict[str, Path],
            input_path: Path,
            runner: Any,
            cancel_event: threading.Event,
            frame_concurrency: int = 1,
            timeout_seconds: float | None = None,
        ) -> BatchRenderOutcome:
            del renderer_self, plan, props_path, input_path, runner
            del cancel_event, frame_concurrency, timeout_seconds
            harness.batch_calls.append([job.job_id for job in jobs])
            outcomes: dict[str, BatchJobOutcome] = {}
            rendered_here = 0
            for job in jobs:
                if (
                    harness.thermal_abort_after is not None
                    and rendered_here >= harness.thermal_abort_after
                ):
                    watcher = (
                        FakeThermalWatcher.instances[-1]
                        if FakeThermalWatcher.instances
                        else None
                    )
                    if watcher is not None and not watcher.aborted:
                        watcher.trigger_abort(
                            {
                                "reason": "cpu_temperature",
                                "message": "CPU temperature exceeded stop threshold",
                            }
                        )
                    outcomes[job.job_id] = BatchJobOutcome(
                        job_id=job.job_id,
                        status="cancelled",
                        error="thermal_abort: CPU temperature exceeded stop threshold",
                    )
                    continue
                output = output_paths[job.job_id]
                output.parent.mkdir(parents=True, exist_ok=True)
                seed = job.still_identity_sha256 or job.input_digest
                color = (int(seed[0:2], 16), int(seed[2:4], 16), int(seed[4:6], 16))
                fmt = {"png": "PNG", "jpeg": "JPEG", "webp": "WEBP"}[job.image_format]
                Image.new("RGB", (job.expected_width, job.expected_height), color).save(
                    output, format=fmt
                )
                outcomes[job.job_id] = BatchJobOutcome(
                    job_id=job.job_id,
                    status="rendered",
                    elapsed_ms=0.1,
                )
                rendered_here += 1
                harness.rendered_frames.append(job.frame)
            has_cancelled = any(item.status == "cancelled" for item in outcomes.values())
            return BatchRenderOutcome(
                command=("mock-batch",),
                result=CommandResult(command=["mock-batch"], returncode=0),
                status="cancelled" if has_cancelled else "ok",
                error="thermal cancellation" if has_cancelled else None,
                outcomes=outcomes,
                metrics={},
            )

        m.setattr(BatchStillRenderer, "execute_batch", fake_execute_batch)

    def config(
        self,
        *,
        runs_root: Path | None = None,
        cache_dir: Path | None = None,
        thermal: ThermalSettings | None = None,
        max_retries: int | None = None,
    ) -> StillsConfig:
        return StillsConfig(
            remotion_cli=self.entry / "node_modules" / "@remotion" / "cli" / "remotion-cli.js",
            remotion_entry=self.entry / "src" / "index.ts",
            remotion_entry_root=self.entry,
            node_binary="node",
            max_workers=1,
            timeout_seconds=5.0,
            max_retries=self.max_retries if max_retries is None else max_retries,
            retry_backoff_seconds=0.0,
            termination_grace_seconds=0.2,
            cache_dir=cache_dir or self.cache_dir,
            runs_root=runs_root or self.runs_root,
            system_font_dirs=(self.system_fonts,),
            protected_roots=(),
            batch_stills=True,
            thermal=thermal,
        )

    def write_production(
        self, payload: dict[str, Any], name: str | None = None
    ) -> Path:
        self._counter += 1
        target = self.tmp_path / "productions" / f"{name or f'prod-{self._counter}'}.json"
        write_file(target, json.dumps(payload, indent=2) + "\n")
        return target

    def run(
        self,
        payload: dict[str, Any],
        *,
        run_name: str,
        config: StillsConfig | None = None,
        production_path: Path | None = None,
        selection: StillSelection | None = None,
        composition: str = "StudioPreview",
        image_format: str = "png",
    ) -> BatchStillsReport:
        path = production_path or self.write_production(payload, run_name)
        request = BatchStillsRequest(
            production_path=path,
            selection=selection or selection_for_payload(payload),
            composition=composition,
            image_format=image_format,
            run_dir=(self.runs_root / run_name),
        )
        before_calls = len(self.batch_calls)
        report = StillsSupervisor(
            config or self.config(),
            request,
            project_root=self.tmp_path,
        ).run()
        self.last_batch_calls = self.batch_calls[before_calls:]
        return report

    def sheet(
        self,
        run_dir: str | Path,
        *,
        options: ContactSheetOptions | None = None,
        review_root: Path | None = None,
    ) -> Any:
        return build_contact_sheets(
            ContactSheetRequest(
                run_dir=Path(run_dir),
                review_root=review_root or self.review_root,
                options=options or ContactSheetOptions(),
                project_root=self.tmp_path,
            )
        )

    def approve_all(self, run_dir: str | Path, *, review_root: Path | None = None) -> None:
        snapshot = load_stage3_run(Path(run_dir))
        apply_review_decision(
            Path(run_dir),
            [record.job_id for record in snapshot.records],
            "approve",
            reviewer="tester",
            note="approved baseline",
            review_root=review_root or self.review_root,
            project_root=self.tmp_path,
        )


@pytest.fixture
def harness(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Stage763Harness:
    return Stage763Harness(tmp_path, monkeypatch)


def _expect(
    report: BatchStillsReport,
    *,
    rendered: int,
    reused: int,
    invalidated: int,
) -> None:
    assert report.status == "completed", report.issues if hasattr(report, "issues") else report.jobs
    assert report.cache_metrics is not None
    assert report.incremental is not None
    inc = report.incremental
    assert inc["requested_still_count"] == rendered + reused
    assert inc["newly_rendered_still_count"] == rendered
    assert inc["reused_still_count"] == reused
    assert inc["invalidated_still_count"] == invalidated
    assert inc["dependency_coverage"]["dependency_complete"] is True


def _page_keys(run_dir: str | Path, options: ContactSheetOptions | None = None) -> dict[int, str]:
    opts = options or ContactSheetOptions()
    snapshot = load_stage3_run(Path(run_dir))
    return {
        plan.page_index: page_identity_key(plan, opts)
        for plan in paginate(snapshot.records, opts)
    }


def _sheet_expect(
    report: Any,
    *,
    pages_reused: int,
    pages_rebuilt: int,
    preserved: int,
    stale: int,
) -> None:
    assert report.pages_reused == pages_reused
    assert report.pages_rebuilt == pages_rebuilt
    assert report.approvals is not None
    assert report.approvals["preserved_approvals"] == preserved
    assert report.approvals["stale_approvals"] == stale


def test_scenarios_a_through_g_and_clean_rebuild_equivalence(
    harness: Stage763Harness,
) -> None:
    base = harness.base_payload
    baseline = harness.run(base, run_name="baseline")
    _expect(baseline, rendered=40, reused=0, invalidated=40)
    assert len(harness.last_batch_calls) == 1
    assert len(harness.last_batch_calls[0]) == 40
    baseline_sheet = harness.sheet(baseline.run_dir)
    assert baseline_sheet.pages_rebuilt == 4
    assert baseline_sheet.pages_reused == 0
    assert baseline_sheet.stats.pages_created == 4
    assert baseline_sheet.stats.source_images_decoded == 40
    harness.approve_all(baseline.run_dir)

    # A. Identical production repeated (cross-session/cross-workspace run dir).
    identical = harness.run(base, run_name="scenario_a")
    _expect(identical, rendered=0, reused=40, invalidated=0)
    assert harness.last_batch_calls == []
    sheet_a = harness.sheet(identical.run_dir)
    _sheet_expect(sheet_a, pages_reused=4, pages_rebuilt=0, preserved=40, stale=0)
    assert sheet_a.reused is True

    # B. One shot content change (shot-20 has one selected still -> one page).
    payload_b = copy.deepcopy(base)
    payload_b["shots"][20]["title"] = "Changed Shot 20"
    run_b = harness.run(payload_b, run_name="scenario_b")
    _expect(run_b, rendered=1, reused=39, invalidated=1)
    assert harness.last_batch_calls and len(harness.last_batch_calls[0]) == 1
    assert any(
        "shot_content_changed" in reasons or "caption_or_dialogue_changed" in reasons
        for reasons in run_b.incremental["per_shot_invalidation_reasons"].values()  # type: ignore[index]
    )
    sheet_b = harness.sheet(run_b.run_dir)
    _sheet_expect(sheet_b, pages_reused=3, pages_rebuilt=1, preserved=39, stale=1)

    # Clean mocked rebuild produces identical artifacts for every current subject.
    clean_config = harness.config(
        runs_root=harness.tmp_path / "clean-runs",
        cache_dir=harness.tmp_path / "clean-cache",
    )
    clean = harness.run(payload_b, run_name="clean", config=clean_config)
    _expect(clean, rendered=40, reused=0, invalidated=40)
    incremental_info = load_stage3_run(run_b.run_dir)
    clean_info = load_stage3_run(clean.run_dir)
    incremental_bytes = {
        (r.shot_id, r.local_frame, r.frame): (
            r.output_sha256,
            Path(r.output_path or "").read_bytes(),
        )
        for r in incremental_info.records
    }
    clean_bytes = {
        (r.shot_id, r.local_frame, r.frame): (
            r.output_sha256,
            Path(r.output_path or "").read_bytes(),
        )
        for r in clean_info.records
    }
    assert incremental_bytes == clean_bytes

    # C. Individual character placement change.
    payload_c = copy.deepcopy(base)
    payload_c["shots"][20]["characters"][0]["x"] = 777
    run_c = harness.run(payload_c, run_name="scenario_c")
    _expect(run_c, rendered=1, reused=39, invalidated=1)
    assert any(
        "character_placement_changed" in reasons
        for reasons in run_c.incremental["per_shot_invalidation_reasons"].values()  # type: ignore[index]
    )
    sheet_c = harness.sheet(run_c.run_dir)
    _sheet_expect(sheet_c, pages_reused=3, pages_rebuilt=1, preserved=39, stale=1)

    # D. Shared character definition change (hero referenced by shots 16-23).
    payload_d = copy.deepcopy(base)
    payload_d["characters"]["hero"]["name"] = "Changed Hero"
    payload_d["characters"]["hero"]["palette"]["accent"] = "#abcdef"
    run_d = harness.run(payload_d, run_name="scenario_d")
    _expect(run_d, rendered=8, reused=32, invalidated=8)
    assert len(harness.last_batch_calls[0]) == 8
    for shot_id in (f"shot-{i:02d}" for i in range(16, 24)):
        reasons = run_d.incremental["per_shot_invalidation_reasons"][shot_id]  # type: ignore[index]
        assert "shared_character_changed" in reasons
    sheet_d = harness.sheet(run_d.run_dir)
    _sheet_expect(sheet_d, pages_reused=2, pages_rebuilt=2, preserved=32, stale=8)

    # E. Unused character definition change restores base shot subjects.
    payload_e = copy.deepcopy(base)
    payload_e["characters"]["unused"]["name"] = "Changed Unused"
    run_e = harness.run(payload_e, run_name="scenario_e")
    _expect(run_e, rendered=0, reused=40, invalidated=0)
    assert harness.last_batch_calls == []
    sheet_e = harness.sheet(run_e.run_dir)
    _sheet_expect(sheet_e, pages_reused=4, pages_rebuilt=0, preserved=40, stale=0)

    # F. Visible caption change on one shot.
    payload_f = copy.deepcopy(base)
    payload_f["shots"][20]["caption"] = "New caption for shot 20"
    run_f = harness.run(payload_f, run_name="scenario_f")
    _expect(run_f, rendered=1, reused=39, invalidated=1)
    assert any(
        "caption_or_dialogue_changed" in reasons
        for reasons in run_f.incremental["per_shot_invalidation_reasons"].values()  # type: ignore[index]
    )
    sheet_f = harness.sheet(run_f.run_dir)
    _sheet_expect(sheet_f, pages_reused=3, pages_rebuilt=1, preserved=39, stale=1)

    # G. One camera movement/settings change.
    payload_g = copy.deepcopy(base)
    payload_g["shots"][20]["params"]["cameraZoom"] = 1.6
    run_g = harness.run(payload_g, run_name="scenario_g")
    _expect(run_g, rendered=1, reused=39, invalidated=1)
    assert any(
        "camera_or_backdrop_changed" in reasons
        for reasons in run_g.incremental["per_shot_invalidation_reasons"].values()  # type: ignore[index]
    )
    sheet_g = harness.sheet(run_g.run_dir)
    _sheet_expect(sheet_g, pages_reused=3, pages_rebuilt=1, preserved=39, stale=1)


def test_scenarios_h_insert_remove_and_i_duration(
    harness: Stage763Harness,
) -> None:
    base = harness.base_payload
    baseline = harness.run(base, run_name="baseline")
    _expect(baseline, rendered=40, reused=0, invalidated=40)
    baseline_sheet = harness.sheet(baseline.run_dir)
    assert baseline_sheet.pages_rebuilt == 4
    harness.approve_all(baseline.run_dir)

    # H1. Append a new shot -> only new still rendered, page 4 rebuilt.
    payload_insert = copy.deepcopy(base)
    payload_insert["shots"].append(
        {
            "id": "shot-24",
            "template": "establishing",
            "title": "Inserted",
            "caption": "Inserted caption",
            "durationInFrames": 30,
            "backdrop": "desert",
            "characters": [
                {
                    "characterId": "hero",
                    "x": 500,
                    "pose": "stand",
                    "expression": "neutral",
                    "facing": "right",
                }
            ],
            "props": [],
            "params": {"cameraZoom": 1.0},
        }
    )
    inserted = harness.run(payload_insert, run_name="scenario_h_insert")
    _expect(inserted, rendered=1, reused=40, invalidated=1)
    assert len(harness.last_batch_calls[0]) == 1
    sheet_insert = harness.sheet(inserted.run_dir)
    _sheet_expect(sheet_insert, pages_reused=3, pages_rebuilt=1, preserved=40, stale=0)
    assert sheet_insert.approvals is not None
    assert sheet_insert.approvals["needs_review"] == 1

    # H2. Remove the last shot -> no renders, only final page rebuilt.
    payload_remove = copy.deepcopy(base)
    payload_remove["shots"] = [
        shot for shot in payload_remove["shots"] if shot["id"] != "shot-23"
    ]
    removed = harness.run(payload_remove, run_name="scenario_h_remove")
    _expect(removed, rendered=0, reused=39, invalidated=0)
    assert harness.last_batch_calls == []
    assert "shot-23" in removed.incremental["removed_shots"]  # type: ignore[index]
    sheet_remove = harness.sheet(removed.run_dir)
    _sheet_expect(sheet_remove, pages_reused=3, pages_rebuilt=1, preserved=39, stale=0)

    # I. Shot duration change on shot-20 -> one rewritten still, page 4 labels shift.
    payload_duration = copy.deepcopy(base)
    payload_duration["shots"][20]["durationInFrames"] = 45
    duration = harness.run(payload_duration, run_name="scenario_i")
    _expect(duration, rendered=1, reused=39, invalidated=1)
    assert len(harness.last_batch_calls[0]) == 1
    shot20_reasons = duration.incremental["per_shot_invalidation_reasons"]["shot-20"]  # type: ignore[index]
    assert "shot_duration_changed" in shot20_reasons or "frame_timing_changed" in shot20_reasons
    sheet_duration = harness.sheet(duration.run_dir)
    _sheet_expect(
        sheet_duration, pages_reused=3, pages_rebuilt=1, preserved=39, stale=1
    )


def test_scenario_j_absolute_frame_dependency_falls_back_conservative(
    harness: Stage763Harness,
) -> None:
    template_path = harness.entry / "src" / "studio" / "shotTemplates.tsx"
    original = template_path.read_text(encoding="utf-8")
    write_file(
        template_path,
        "import { useCurrentFrame } from 'remotion';\n"
        "export const absoluteFrame = () => useCurrentFrame();\n",
    )
    try:
        base = harness.base_payload
        baseline = harness.run(base, run_name="unsafe_baseline")
        _expect(baseline, rendered=40, reused=0, invalidated=40)
        coverage = baseline.incremental["dependency_coverage"]  # type: ignore[index]
        assert coverage["identity_mode"] == "whole-production-conservative"
        assert "absolute_frame_dependency" in coverage["mode_reasons"]
        baseline_sheet = harness.sheet(baseline.run_dir)
        assert baseline_sheet.pages_rebuilt == 4
        harness.approve_all(baseline.run_dir)

        payload = copy.deepcopy(base)
        payload["shots"][20]["title"] = "Unsafe Mode Edited"
        edited = harness.run(payload, run_name="unsafe_edit")
        _expect(edited, rendered=40, reused=0, invalidated=40)
        assert len(harness.last_batch_calls[0]) == 40
        sheet = harness.sheet(edited.run_dir)
        _sheet_expect(sheet, pages_reused=0, pages_rebuilt=4, preserved=0, stale=40)
    finally:
        write_file(template_path, original)


def test_scenarios_k_l_m_n_source_public_system_font_geometry(
    harness: Stage763Harness,
) -> None:
    base = harness.base_payload
    baseline = harness.run(base, run_name="baseline")
    baseline_sheet = harness.sheet(baseline.run_dir)
    assert baseline_sheet.pages_rebuilt == 4
    harness.approve_all(baseline.run_dir)

    def next_run(payload: dict[str, Any], name: str) -> Any:
        report = harness.run(payload, run_name=name)
        _expect(report, rendered=40, reused=0, invalidated=40)
        assert len(harness.last_batch_calls[0]) == 40
        return report

    def restore_baseline(name: str) -> None:
        restored = harness.run(base, run_name=name)
        _expect(restored, rendered=0, reused=40, invalidated=0)
        assert harness.last_batch_calls == []

    # K. Shared template source change invalidates all stills/pages/approvals.
    template_path = harness.entry / "src" / "studio" / "shotTemplates.tsx"
    template_original = template_path.read_text(encoding="utf-8")
    write_file(template_path, template_original + "\n// shared template source change\n")
    try:
        k_run = next_run(base, "scenario_k")
        assert any(
            "remotion_source_changed" in reasons
            for reasons in k_run.incremental["per_shot_invalidation_reasons"].values()  # type: ignore[index]
        )
        sheet_k = harness.sheet(k_run.run_dir)
        _sheet_expect(sheet_k, pages_reused=0, pages_rebuilt=4, preserved=0, stale=40)
    finally:
        write_file(template_path, template_original)
    restore_baseline("restore_k")

    # L. Public asset change invalidates all stills/pages/approvals.
    public_asset = harness.entry / "public" / "assets" / "texture.png"
    public_original = public_asset.read_bytes()
    public_asset.write_bytes(b"texture-v2")
    try:
        l_run = next_run(base, "scenario_l")
        assert any(
            "public_asset_changed" in reasons
            for reasons in l_run.incremental["per_shot_invalidation_reasons"].values()  # type: ignore[index]
        )
        sheet_l = harness.sheet(l_run.run_dir)
        _sheet_expect(sheet_l, pages_reused=0, pages_rebuilt=4, preserved=0, stale=40)
    finally:
        public_asset.write_bytes(public_original)
    restore_baseline("restore_l")

    # M. System font change invalidates all stills/pages/approvals.
    system_font = harness.system_fonts / "host.ttf"
    font_original = system_font.read_bytes()
    system_font.write_bytes(b"system-font-v2")
    try:
        m_run = next_run(base, "scenario_m")
        assert any(
            "system_font_changed" in reasons
            for reasons in m_run.incremental["per_shot_invalidation_reasons"].values()  # type: ignore[index]
        )
        sheet_m = harness.sheet(m_run.run_dir)
        _sheet_expect(sheet_m, pages_reused=0, pages_rebuilt=4, preserved=0, stale=40)
    finally:
        system_font.write_bytes(font_original)
    restore_baseline("restore_m")

    # N. Resolution/FPS change invalidates all stills/pages/approvals.
    payload_n = copy.deepcopy(base)
    payload_n["width"] = 320
    payload_n["height"] = 480
    payload_n["fps"] = 24
    n_run = next_run(payload_n, "scenario_n")
    assert any(
        "resolution_changed" in reasons or "fps_changed" in reasons
        for reasons in n_run.incremental["per_shot_invalidation_reasons"].values()  # type: ignore[index]
    )
    sheet_n = harness.sheet(n_run.run_dir)
    _sheet_expect(sheet_n, pages_reused=0, pages_rebuilt=4, preserved=0, stale=40)


def test_scenario_o_corrupt_still_and_page_cache_entries(
    harness: Stage763Harness,
) -> None:
    base = harness.base_payload
    baseline = harness.run(base, run_name="baseline")
    baseline_sheet = harness.sheet(baseline.run_dir)
    assert baseline_sheet.pages_rebuilt == 4
    harness.approve_all(baseline.run_dir)

    # Corrupt one cached still artifact; rejected/left untouched, re-rendered once.
    path = harness.write_production(base, "baseline-corrupt")
    prepared = prepare_production(
        path, selection=selection_for_payload(base), composition="StudioPreview"
    )
    toolchain = inspect_toolchain(harness.config(), runner=StubNodeRunner())
    jobs = materialize_jobs(prepared.plan, toolchain)
    target_job = jobs[0]
    cache_key = compute_cache_key(target_job, prepared.plan, toolchain)
    artifact = harness.cache_dir / "entries" / cache_key[:2] / cache_key / "artifact.png"
    original_artifact = bytearray(artifact.read_bytes())
    original_artifact[0] ^= 0xFF
    artifact.write_bytes(bytes(original_artifact))
    corrupted_bytes = artifact.read_bytes()

    corrupted_still_run = harness.run(base, run_name="scenario_o_still")
    _expect(corrupted_still_run, rendered=1, reused=39, invalidated=1)
    assert harness.last_batch_calls and len(harness.last_batch_calls[0]) == 1
    assert any("invalid" in warning.lower() for warning in corrupted_still_run.warnings)
    assert artifact.read_bytes() == corrupted_bytes, "invalid cache entry must be left untouched"
    sheet_still = harness.sheet(corrupted_still_run.run_dir)
    _sheet_expect(sheet_still, pages_reused=4, pages_rebuilt=0, preserved=40, stale=0)

    # Corrupt one contact-sheet page cache entry; recomposes only that page.
    page_to_corrupt = Path(baseline_sheet.pages[-1].path)
    page_original = page_to_corrupt.read_bytes()
    page_to_corrupt.write_bytes(b"corrupted page bytes")
    corrupted_page_bytes = page_to_corrupt.read_bytes()
    corrupted_sheet = harness.sheet(baseline.run_dir)
    assert corrupted_sheet.pages_reused == 3
    assert corrupted_sheet.pages_rebuilt == 1
    assert corrupted_sheet.stats.pages_created == 1
    assert corrupted_sheet.stats.source_images_decoded == baseline_sheet.pages[-1].tile_count
    assert corrupted_sheet.stats.source_images_composed == baseline_sheet.pages[-1].tile_count
    assert any("invalid" in warning.lower() for warning in corrupted_sheet.warnings)
    assert Path(corrupted_sheet.pages[-1].path) != page_to_corrupt
    assert Path(corrupted_sheet.pages[-1].path).is_file()
    assert page_to_corrupt.read_bytes() == corrupted_page_bytes
    _sheet_expect(corrupted_sheet, pages_reused=3, pages_rebuilt=1, preserved=40, stale=0)
    assert page_to_corrupt.read_bytes() != page_original


def test_scenario_p_missing_dependency_q_legacy_r_cross_workspace(
    harness: Stage763Harness,
) -> None:
    base = harness.base_payload
    baseline = harness.run(base, run_name="baseline")
    baseline_sheet = harness.sheet(baseline.run_dir)
    assert baseline_sheet.pages_rebuilt == 4
    harness.approve_all(baseline.run_dir)

    # P. Missing dependency information disables still cache reuse fail-closed.
    lock = harness.entry / "package-lock.json"
    lock_original = lock.read_bytes()
    lock.unlink()
    try:
        missing = harness.run(base, run_name="scenario_p")
        assert missing.status == "completed"
        assert missing.cache_enabled is False
        assert missing.incremental is not None
        coverage = missing.incremental["dependency_coverage"]
        assert coverage["dependency_complete"] is False
        assert any("package_lock" in item for item in coverage["missing_dependencies"])
        assert missing.incremental["newly_rendered_still_count"] == 40
        assert missing.incremental["reused_still_count"] == 0
        assert len(harness.last_batch_calls[0]) == 40
        sheet_p = harness.sheet(missing.run_dir)
        _sheet_expect(sheet_p, pages_reused=0, pages_rebuilt=4, preserved=0, stale=40)
    finally:
        lock.write_bytes(lock_original)

    # Restore baseline index.
    restored = harness.run(base, run_name="restore_p")
    _expect(restored, rendered=0, reused=40, invalidated=0)

    # Q. Legacy ledger entries remain readable but are not reinterpreted as v2.
    legacy = make_stage3_run(harness.tmp_path / "legacy-runs", still_count=2)
    legacy_review = harness.tmp_path / "legacy-review"
    apply_review_decision(
        legacy.run_dir,
        [legacy.job_ids[0]],
        "approve",
        reviewer="legacy-reviewer",
        note="legacy note",
        review_root=legacy_review,
        project_root=harness.tmp_path,
    )
    legacy_status = review_status(
        legacy.run_dir, review_root=legacy_review, project_root=harness.tmp_path
    )
    assert legacy_status.counts["approved"] == 1
    raw_ledger = json.loads((legacy_review / "review-ledger.json").read_text("utf-8"))
    legacy_entry = next(iter(raw_ledger["entries"].values()))
    assert "subject_version" not in legacy_entry
    legacy_snapshot = load_stage3_run(legacy.run_dir)
    legacy_record = legacy_snapshot.records[0]
    from stickman_studio.pipeline.review.ledger import ReviewLedger
    from stickman_studio.pipeline.review.workspace import ReviewWorkspace

    workspace = ReviewWorkspace.open(
        ContactSheetRequest(
            run_dir=legacy.run_dir, review_root=legacy_review, project_root=harness.tmp_path
        ),
        legacy_snapshot,
        create=False,
    )
    loaded_ledger = ReviewLedger.load(workspace)
    v2_record = replace(
        legacy_record,
        identity_version="3.0",
        identity_mode="shot-local",
        still_identity_sha256="a" * 64,
        shot_identity_sha256="b" * 64,
        dependency_identity_sha256="c" * 64,
    )
    resolved = loaded_ledger.resolve(legacy_snapshot, v2_record)
    assert resolved.state == "approval_stale", "legacy approval must not become a v3 approval"
    assert resolved.entry is None
    # Old whole-sheet cache entries are preserved and ignored by the page cache.
    old_cache_dir = legacy_review / "sheet-cache" / "entries" / "aa" / "legacy"
    old_cache_dir.mkdir(parents=True, exist_ok=True)
    old_marker = old_cache_dir / "legacy-page.bin"
    old_marker.write_bytes(b"legacy sheet cache")
    legacy_sheet = harness.sheet(legacy.run_dir, review_root=legacy_review)
    assert legacy_sheet.status == "completed"
    assert old_marker.read_bytes() == b"legacy sheet cache"

    # R. Cross-workspace reuse after a new supervisor/cache instance and new
    # production path, same persistent cache and review root.
    cross_payload_path = harness.tmp_path / "cross-workspace" / "production.json"
    write_file(cross_payload_path, json.dumps(base, indent=2) + "\n")
    cross_config = harness.config(runs_root=harness.tmp_path / "cross-runs")
    cross = harness.run(
        base,
        run_name="scenario_r",
        config=cross_config,
        production_path=cross_payload_path,
    )
    _expect(cross, rendered=0, reused=40, invalidated=0)
    assert harness.last_batch_calls == []
    sheet_r = harness.sheet(cross.run_dir)
    _sheet_expect(sheet_r, pages_reused=4, pages_rebuilt=0, preserved=40, stale=0)
    assert sheet_r.reused is True


def test_scenario_s_thermal_cancel_partial_and_t_all_hit_zero_renderer(
    harness: Stage763Harness,
) -> None:
    base = harness.base_payload
    baseline = harness.run(base, run_name="baseline")
    _expect(baseline, rendered=40, reused=0, invalidated=40)
    baseline_sheet = harness.sheet(baseline.run_dir)
    assert baseline_sheet.pages_rebuilt == 4
    harness.approve_all(baseline.run_dir)

    # S. Thermal cancellation during partial batch rendering: rendered frames
    # preserved and cached, cancelled frames never retried, partial temps cleaned.
    thermal_config = harness.config(
        max_retries=2,
        thermal=ThermalSettings(enabled=True, cpu_sensor_path=harness.tmp_path / "cpu-temp"),
    )
    write_file(harness.tmp_path / "cpu-temp", "40.0\n")
    harness.thermal_abort_after = 8
    harness.rendered_frames.clear()
    payload_s = copy.deepcopy(base)
    payload_s["title"] = "Thermal Partial Fixture"
    cancelled = harness.run(
        payload_s, run_name="scenario_s_partial", config=thermal_config
    )
    assert cancelled.status == "cancelled"
    assert cancelled.counts["succeeded"] == 8
    assert cancelled.counts["cancelled"] == 32
    assert len(harness.last_batch_calls) == 1, "cancelled jobs must not be retried"
    assert len(harness.rendered_frames) == 8
    assert list(Path(cancelled.run_dir, "tmp").iterdir()) == []

    harness.thermal_abort_after = None
    resumed = harness.run(
        payload_s,
        run_name="scenario_s_resume",
        config=harness.config(runs_root=harness.tmp_path / "resume-runs"),
    )
    assert resumed.status == "completed"
    assert resumed.cache_hits == 8
    assert resumed.counts["succeeded"] == 32
    assert len(harness.last_batch_calls) == 1
    assert len(harness.last_batch_calls[0]) == 32

    # T. All-cache-hit execution invokes zero batch/renderer calls.
    all_hit_config = harness.config(runs_root=harness.tmp_path / "all-hit-runs")
    all_hit = harness.run(base, run_name="scenario_t", config=all_hit_config)
    _expect(all_hit, rendered=0, reused=40, invalidated=0)
    assert harness.last_batch_calls == []
    assert all_hit.cache_hits == 40
    sheet_t = harness.sheet(all_hit.run_dir)
    _sheet_expect(sheet_t, pages_reused=4, pages_rebuilt=0, preserved=40, stale=0)
    assert sheet_t.stats.source_images_decoded == 0
    assert sheet_t.stats.source_images_composed == 0
    assert sheet_t.stats.pages_created == 0


def test_approval_review_scope_incompatibility_requires_review(
    harness: Stage763Harness,
) -> None:
    base = harness.base_payload
    baseline = harness.run(base, run_name="baseline")
    harness.sheet(baseline.run_dir)
    harness.approve_all(baseline.run_dir)

    # Scope change (image format) invalidates the subject and requires review.
    jpeg_run = harness.run(base, run_name="jpeg-scope", image_format="jpeg")
    assert jpeg_run.status == "completed"
    assert jpeg_run.incremental is not None
    assert jpeg_run.incremental["newly_rendered_still_count"] == 40
    jpeg_sheet = harness.sheet(
        jpeg_run.run_dir,
        options=ContactSheetOptions(image_format="png"),
    )
    assert jpeg_sheet.approvals is not None
    assert jpeg_sheet.approvals["preserved_approvals"] == 0
    assert jpeg_sheet.approvals["needs_review"] == 40


def test_manifest_validation_for_incremental_runs(harness: Stage763Harness) -> None:
    report = harness.run(harness.base_payload, run_name="manifest-check")
    manifest = load_manifest(Path(report.manifest_path))
    validation = validate_manifest(manifest, artifact_root=Path(report.run_dir))
    assert validation.ok
