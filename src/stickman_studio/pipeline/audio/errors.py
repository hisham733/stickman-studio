"""Errors for the opt-in Stage 5 audio validation package."""

from __future__ import annotations


class AudioError(RuntimeError):
    code = "audio_error"

    def __init__(self, message: str, *, code: str | None = None) -> None:
        super().__init__(message)
        if code is not None:
            self.code = code


class AudioValidationError(AudioError):
    code = "audio_validation_error"


class AudioProbeError(AudioValidationError):
    code = "audio_probe_error"


class AudioToolchainError(AudioError):
    code = "audio_toolchain_error"


class AudioPlanError(AudioError):
    code = "audio_plan_error"


class AudioWorkspaceError(AudioError):
    code = "audio_workspace_error"


class AudioCacheError(AudioError):
    code = "audio_cache_error"


class AudioMasterError(AudioError):
    code = "audio_master_error"


class AudioRemuxError(AudioError):
    code = "audio_remux_error"


class AudioHandoffError(AudioError):
    code = "audio_handoff_error"
