"""Export orchestration for comedy, cinematic and hybrid projects."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from ..backends.base import RenderContext
from ..backends.registry import BackendRegistry
from ..models import BackendId, Project, ProjectMode
from ..utils.files import ensure_dir
from .assembler import AssemblyConfig, FFmpegAssembler
from .qa import build_qa_report, write_qa_report


def export_project(
    project: Project,
    registry: BackendRegistry,
    *,
    base_dir: Path,
    output_path: Path,
    work_root: Path,
    reports_dir: Path,
    assembly_config: AssemblyConfig | None = None,
    fast: bool = False,
    dry_run: bool = False,
) -> dict[str, Any]:
    ensure_dir(work_root)
    ensure_dir(reports_dir)
    ensure_dir(output_path.parent)
    result_meta: dict[str, Any] = {"mode": project.mode.value, "output": str(output_path)}

    if project.mode == ProjectMode.CINEMATIC:
        backend = registry.get(BackendId.REMOTION)
        context = RenderContext(
            work_dir=work_root / "cinematic",
            project_dir=base_dir,
            reports_dir=reports_dir,
            fast=fast,
            dry_run=dry_run,
        )
        render_result = backend.render_project(project, output_path, context)
        result_meta["render"] = render_result.model_dump(mode="json")
        if dry_run:
            return result_meta
        qa = build_qa_report(
            output_path,
            expected_width=project.width,
            expected_height=project.height,
            expected_fps=float(project.fps),
        )
        write_qa_report(qa, reports_dir / f"{project.id}_qa.json")
        result_meta["qa"] = qa
        return result_meta

    clips: list[Path] = []
    scene_results: list[dict[str, Any]] = []
    for index, scene in enumerate(project.scenes):
        backend = registry.get(scene.backend)
        clip_path = work_root / "clips" / f"{index:03d}_{scene.id}.mp4"
        ensure_dir(clip_path.parent)
        context = RenderContext(
            work_dir=work_root,
            project_dir=base_dir,
            reports_dir=reports_dir,
            fast=fast,
            dry_run=dry_run,
        )
        render_result = backend.render(scene, project, clip_path, context)
        scene_results.append(render_result.model_dump(mode="json"))
        clips.append(Path(render_result.output_path))
    result_meta["scenes"] = scene_results
    if dry_run:
        return result_meta

    assembler = FFmpegAssembler(assembly_config)
    assembler.assemble(
        clips,
        output_path,
        width=project.width,
        height=project.height,
        fps=project.fps,
        work_dir=work_root / "assembly",
        dry_run=False,
    )
    qa = build_qa_report(
        output_path,
        expected_width=project.width,
        expected_height=project.height,
        expected_fps=float(project.fps),
    )
    write_qa_report(qa, reports_dir / f"{project.id}_qa.json")
    result_meta["qa"] = qa
    return result_meta
