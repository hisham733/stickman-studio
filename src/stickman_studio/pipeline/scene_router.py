"""Per-scene backend routing without silent fallbacks."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from ..backends.base import RenderBackend
from ..backends.registry import BackendRegistry
from ..models import Project, Scene


def route_scene(scene: Scene, registry: BackendRegistry) -> RenderBackend:
    return registry.get(scene.backend)


def build_plan(project: Project, registry: BackendRegistry, base_dir: Path) -> list[dict[str, Any]]:
    plan: list[dict[str, Any]] = []
    for index, scene in enumerate(project.scenes):
        backend = route_scene(scene, registry)
        health = backend.health()
        validation = backend.validate(scene, project, base_dir)
        plan.append(
            {
                "index": index,
                "scene_id": scene.id,
                "backend": scene.backend.value,
                "implementation": backend.capabilities().implementation,
                "duration_seconds": scene.duration_seconds,
                "health_available": health.available,
                "health_reason": health.reason,
                "validation_ok": validation.ok,
                "errors": [issue.message for issue in validation.errors],
                "warnings": [issue.message for issue in validation.warnings],
                "text": scene.text,
            }
        )
    return plan
