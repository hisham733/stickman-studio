"""Errors for the opt-in Stage 6 production orchestration."""

from __future__ import annotations


class ProductionError(RuntimeError):
    code = "production_error"

    def __init__(self, message: str, *, code: str | None = None) -> None:
        super().__init__(message)
        if code is not None:
            self.code = code


class ProductionWorkspaceError(ProductionError):
    code = "production_workspace_error"


class CapabilityError(ProductionError):
    code = "capability_error"


class ProductionValidationError(ProductionError):
    code = "production_invalid"


class GateError(ProductionError):
    code = "gate_error"


class VideoRenderError(ProductionError):
    code = "video_render_error"

    def __init__(
        self,
        message: str,
        *,
        code: str | None = None,
        thermal_report: dict[str, object] | None = None,
    ) -> None:
        super().__init__(message, code=code)
        self.thermal_report = thermal_report


class ThermalError(ProductionError):
    code = "thermal_error"

    def __init__(
        self,
        message: str,
        *,
        code: str | None = None,
        report: dict[str, object] | None = None,
    ) -> None:
        super().__init__(message, code=code)
        self.report = report


class GraphicsBackendError(ProductionError):
    code = "graphics_backend_error"


class ConcurrencyError(ProductionError):
    code = "concurrency_error"


class AudioEncoderForbiddenError(ProductionError):
    code = "aac_encoder_forbidden"


class AudioAdapterError(ProductionError):
    code = "audio_adapter_error"


class ProductionQAError(ProductionError):
    code = "production_qa_error"


class PublishError(ProductionError):
    code = "publish_error"
