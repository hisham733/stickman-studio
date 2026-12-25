"""Project-wide validation across registered backends."""

from __future__ import annotations

from pathlib import Path

from ..backends.registry import BackendRegistry
from ..models import Project, ValidationIssue, ValidationResult


def validate_project(
    project: Project,
    registry: BackendRegistry,
    base_dir: Path | None = None,
) -> ValidationResult:
    result = ValidationResult()
    for scene_index, scene in enumerate(project.scenes):
        try:
            backend = registry.get(scene.backend)
        except Exception as exc:  # backend unavailable
            result.add_error(
                "backend_unavailable",
                str(exc),
                f"scenes[{scene_index}]",
            )
            continue
        scene_result = backend.validate(scene, project, base_dir)
        for issue in scene_result.issues:
            result.issues.append(
                ValidationIssue(
                    severity=issue.severity,
                    code=issue.code,
                    message=f"scene '{scene.id}': {issue.message}",
                    path=issue.path,
                )
            )
    return result
