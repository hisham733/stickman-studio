"""Common backend contract for the studio control plane."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from pathlib import Path

from ..models import (
    BackendCapabilities,
    BackendHealth,
    BackendId,
    Project,
    RenderResult,
    Scene,
    ValidationResult,
)
from ..utils.subprocess import ProcessRunner
from .errors import BackendCapabilityError


@dataclass
class RenderContext:
    """Per-call execution settings passed to backend adapters."""

    work_dir: Path
    project_dir: Path | None = None
    reports_dir: Path | None = None
    timeout_seconds: float = 300.0
    fast: bool = False
    still_at: float | None = None
    dry_run: bool = False
    env: dict[str, str] = field(default_factory=dict)


class RenderBackend(ABC):
    id: BackendId

    def __init__(self, runner: ProcessRunner | None = None) -> None:
        self._runner = runner or ProcessRunner()

    @abstractmethod
    def health(self) -> BackendHealth:
        """Report whether required source files and runtime tools exist."""

    @abstractmethod
    def capabilities(self) -> BackendCapabilities:
        """Describe supported output and feature constraints."""

    @abstractmethod
    def validate(
        self, scene: Scene, project: Project, base_dir: Path | None = None
    ) -> ValidationResult:
        """Validate one scene without mutating project state."""

    @abstractmethod
    def render(
        self,
        scene: Scene,
        project: Project,
        output_path: Path,
        context: RenderContext,
    ) -> RenderResult:
        """Render one scene to an output video (or still when context requests it)."""

    def render_still(
        self,
        scene: Scene,
        project: Project,
        output_path: Path,
        at_seconds: float,
        context: RenderContext,
    ) -> RenderResult:
        raise BackendCapabilityError(f"backend '{self.id.value}' does not support stills")

    def render_project(
        self,
        project: Project,
        output_path: Path,
        context: RenderContext,
    ) -> RenderResult:
        raise BackendCapabilityError(
            f"backend '{self.id.value}' does not support whole-project renders"
        )

    def cancel(self) -> None:
        self._runner.cancel()
