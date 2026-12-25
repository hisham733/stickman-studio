"""Stickman Studio command-line interface."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Annotated

import typer
from pydantic import ValidationError

from .config import load_config
from .pipeline.assembler import AssemblyConfig
from .pipeline.exporter import export_project
from .pipeline.project_manager import load_project, project_base_dir, save_project
from .pipeline.qa import build_qa_report, write_qa_report
from .pipeline.scene_router import build_plan
from .pipeline.validator import validate_project

app = typer.Typer(add_completion=False, help="Stickman Studio control plane")


def _load_project_or_exit(path: Path):  # type: ignore[no-untyped-def]
    try:
        return load_project(path)
    except ValidationError as exc:
        typer.echo(f"Schema validation failed:\n{exc}", err=True)
        raise typer.Exit(code=1) from exc
    except FileNotFoundError as exc:
        typer.echo(f"Project file not found: {path}", err=True)
        raise typer.Exit(code=1) from exc


@app.command()
def validate(
    project_path: Annotated[Path, typer.Argument(help="Project JSON path")],
    config_path: Annotated[Path | None, typer.Option("--config")] = None,
) -> None:
    """Validate a project against schema and backend requirements."""
    project = _load_project_or_exit(project_path)
    config = load_config(config_path)
    registry = config.build_registry()
    result = validate_project(project, registry, project_base_dir(project_path))
    payload = {
        "project": project.id,
        "ok": result.ok,
        "errors": [issue.model_dump(mode="json") for issue in result.errors],
        "warnings": [issue.model_dump(mode="json") for issue in result.warnings],
    }
    typer.echo(json.dumps(payload, indent=2))
    if not result.ok:
        raise typer.Exit(code=1)


@app.command()
def inspect(
    project_path: Annotated[Path, typer.Argument(help="Project JSON path")],
    config_path: Annotated[Path | None, typer.Option("--config")] = None,
) -> None:
    """Print the resolved per-scene backend plan without rendering."""
    project = _load_project_or_exit(project_path)
    config = load_config(config_path)
    registry = config.build_registry()
    plan = build_plan(project, registry, project_base_dir(project_path))
    typer.echo(
        json.dumps(
            {
                "project": project.id,
                "mode": project.mode.value,
                "backend_health": {
                    backend.id.value: backend.health().model_dump(mode="json")
                    for backend in registry.all()
                },
                "plan": plan,
            },
            indent=2,
        )
    )


@app.command()
def render(
    project_path: Annotated[Path, typer.Argument(help="Project JSON path")],
    output: Annotated[Path | None, typer.Option("--out", help="Output video path")] = None,
    config_path: Annotated[Path | None, typer.Option("--config")] = None,
    fast: Annotated[bool, typer.Option("--fast", help="Use 15 fps draft where supported")] = False,
    dry_run: Annotated[bool, typer.Option("--dry-run", help="Print render commands only")] = False,
) -> None:
    """Render a project or dry-run its scene commands."""
    project = _load_project_or_exit(project_path)
    config = load_config(config_path)
    registry = config.build_registry()
    base_dir = project_base_dir(project_path)
    result = validate_project(project, registry, base_dir)
    if not result.ok:
        typer.echo(
            json.dumps(
                {"ok": False, "errors": [issue.model_dump(mode="json") for issue in result.errors]},
                indent=2,
            ),
            err=True,
        )
        raise typer.Exit(code=1)
    out_path = output or (config.out_dir / f"{project.id}.mp4")
    work_root = config.out_dir / "work" / project.id
    assembly = AssemblyConfig(
        ffmpeg_binary=config.assembly_ffmpeg_binary,
        ffprobe_binary=config.assembly_ffprobe_binary,
        crf=config.assembly_crf,
        preset=config.assembly_preset,
        audio_bitrate=config.assembly_audio_bitrate,
    )
    report = export_project(
        project,
        registry,
        base_dir=base_dir,
        output_path=out_path,
        work_root=work_root,
        reports_dir=config.reports_dir,
        assembly_config=assembly,
        fast=fast,
        dry_run=dry_run,
    )
    typer.echo(json.dumps(report, indent=2))


@app.command()
def qa(
    video_path: Annotated[Path, typer.Argument(help="Rendered MP4 path")],
    width: Annotated[int | None, typer.Option("--width")] = None,
    height: Annotated[int | None, typer.Option("--height")] = None,
    fps: Annotated[float | None, typer.Option("--fps")] = None,
    report: Annotated[Path | None, typer.Option("--report")] = None,
) -> None:
    """Run ffprobe-based technical QA on a rendered MP4."""
    payload = build_qa_report(
        video_path, expected_width=width, expected_height=height, expected_fps=fps
    )
    if report:
        write_qa_report(payload, report)
    typer.echo(json.dumps(payload, indent=2))
    if not payload["ok"]:
        raise typer.Exit(code=1)


@app.command("init")
def init_project(
    name: Annotated[str, typer.Argument(help="Project id")],
    output: Annotated[Path, typer.Option("--out")] = Path("projects/project.json"),
) -> None:
    """Create a minimal valid hybrid project template."""
    template = {
        "schema_version": "1.0",
        "id": name,
        "title": name,
        "mode": "hybrid",
        "characters": {
            "host": {"id": "host", "name": "Host", "comedy": {"outfit": "casual"}}
        },
        "scenes": [
            {
                "id": "intro",
                "title": "Intro",
                "backend": "comedy",
                "characters": ["host"],
                "comedy": {
                    "title": name,
                    "setting": "office",
                    "voice": "none",
                    "cast": ["host"],
                    "lines": [{"who": "host", "say": "Hello from *Stickman Studio!*"}],
                },
            },
            {
                "id": "outro",
                "title": "Outro",
                "backend": "remotion",
                "duration_seconds": 3,
                "text": "Thanks for watching.",
                "remotion": {"setting": "road", "threat": "none"},
            },
        ],
    }
    if output.exists():
        typer.echo(f"Refusing to overwrite {output}", err=True)
        raise typer.Exit(code=1)
    try:
        from .models import Project

        save_project(Project.model_validate(template), output)
    except ValidationError as exc:
        typer.echo(f"Template validation failed: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    typer.echo(str(output))


if __name__ == "__main__":
    app()
