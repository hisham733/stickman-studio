"""Errors for the unified production workflow."""

from __future__ import annotations

from typing import Any


class WorkflowError(RuntimeError):
    """Base workflow error with a stable machine-readable code."""

    code = "workflow_error"

    def __init__(
        self,
        message: str,
        *,
        code: str | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        if code is not None:
            self.code = code
        self.details = details or {}

    def to_dict(self) -> dict[str, Any]:
        return {
            "ok": False,
            "error_type": type(self).__name__,
            "code": self.code,
            "error": str(self),
            "details": self.details,
        }
