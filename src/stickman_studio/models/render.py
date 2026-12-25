"""Render/validation result and capability models."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from .enums import BackendId, IssueSeverity


class ValidationIssue(BaseModel):
    model_config = ConfigDict(extra="forbid")

    severity: IssueSeverity
    code: str
    message: str
    path: str | None = None


class ValidationResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    issues: list[ValidationIssue] = Field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not any(issue.severity == IssueSeverity.ERROR for issue in self.issues)

    @property
    def errors(self) -> list[ValidationIssue]:
        return [issue for issue in self.issues if issue.severity == IssueSeverity.ERROR]

    @property
    def warnings(self) -> list[ValidationIssue]:
        return [issue for issue in self.issues if issue.severity == IssueSeverity.WARNING]

    def add_error(self, code: str, message: str, path: str | None = None) -> None:
        self.issues.append(
            ValidationIssue(
                severity=IssueSeverity.ERROR, code=code, message=message, path=path
            )
        )

    def add_warning(self, code: str, message: str, path: str | None = None) -> None:
        self.issues.append(
            ValidationIssue(
                severity=IssueSeverity.WARNING, code=code, message=message, path=path
            )
        )

    def merge(self, other: ValidationResult) -> ValidationResult:
        self.issues.extend(other.issues)
        return self


class BackendCapabilities(BaseModel):
    model_config = ConfigDict(extra="forbid")

    backend: BackendId
    implementation: str
    fixed_width: int | None = None
    fixed_height: int | None = None
    supported_fps: list[int] = Field(default_factory=list)
    voice_providers: list[str] = Field(default_factory=list)
    features: list[str] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)


class BackendHealth(BaseModel):
    model_config = ConfigDict(extra="forbid")

    backend: BackendId
    available: bool
    details: dict[str, Any] = Field(default_factory=dict)
    providers: dict[str, bool] = Field(default_factory=dict)
    reason: str | None = None


class RenderResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    backend: BackendId
    scene_id: str | None
    output_path: str
    kind: str = "video"
    duration_seconds: float | None = None
    width: int | None = None
    height: int | None = None
    fps: float | None = None
    has_audio: bool = False
    command: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)
