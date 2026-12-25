"""Backend-specific exception types."""


class StudioError(Exception):
    """Base exception for expected studio failures."""


class BackendError(StudioError):
    """A backend operation failed."""


class BackendUnavailableError(BackendError):
    """The backend's dependencies or source are not available."""


class BackendValidationError(BackendError):
    """A scene cannot be rendered by this backend as specified."""

    def __init__(self, message: str, issues: list[str] | None = None) -> None:
        super().__init__(message)
        self.issues = issues or []


class BackendCapabilityError(BackendError):
    """The backend does not support the requested operation."""


class RenderError(BackendError):
    """A backend render command failed or produced invalid output."""


class AssemblyError(StudioError):
    """FFmpeg assembly failed."""


class QAError(StudioError):
    """Media inspection/QA failed."""
