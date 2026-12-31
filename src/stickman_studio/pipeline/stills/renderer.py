"""Remotion CLI still invocations and image artifact validation."""

from __future__ import annotations

import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from PIL import Image, UnidentifiedImageError

from ...utils.subprocess import CommandResult, ProcessRunner
from .models import StillImageFormat, StillJob, StillsConfig, StillsPlan


class RendererPrerequisiteError(RuntimeError):
    """A local path required to invoke Remotion is missing or invalid."""


class ImageValidationError(ValueError):
    """A rendered or cached file is not the requested still image."""


_ATTEMPT_ERROR_KIND = Literal[
    "ok", "timeout", "cancelled", "nonzero", "missing", "invalid"
]


@dataclass(frozen=True)
class ImageInspection:
    image_format: StillImageFormat
    width: int
    height: int
    size_bytes: int


@dataclass(frozen=True)
class RenderAttemptResult:
    command: tuple[str, ...]
    result: CommandResult
    kind: _ATTEMPT_ERROR_KIND
    error: str | None
    inspection: ImageInspection | None

    @property
    def ok(self) -> bool:
        return self.kind == "ok" and self.inspection is not None


_FORMAT_NAMES: dict[StillImageFormat, str] = {
    "png": "PNG",
    "jpeg": "JPEG",
    "webp": "WEBP",
}


def validate_still_image(
    path: Path,
    *,
    expected_format: StillImageFormat,
    expected_width: int,
    expected_height: int,
) -> ImageInspection:
    target = Path(path)
    if not target.is_file():
        raise ImageValidationError(f"still image file is missing: {target}")
    size_bytes = target.stat().st_size
    if size_bytes <= 0:
        raise ImageValidationError(f"still image file is empty: {target}")
    try:
        with Image.open(target) as image:
            actual_format = image.format or ""
            width, height = image.size
            image.verify()
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ImageValidationError(f"unable to decode still image {target}: {exc}") from exc
    expected_pillow_format = _FORMAT_NAMES[expected_format]
    if actual_format != expected_pillow_format:
        raise ImageValidationError(
            f"expected {expected_pillow_format} image for {expected_format}, "
            f"got {actual_format or 'unknown'} in {target}"
        )
    if (width, height) != (expected_width, expected_height):
        raise ImageValidationError(
            f"expected {expected_width}x{expected_height}, got {width}x{height} in {target}"
        )
    return ImageInspection(
        image_format=expected_format,
        width=width,
        height=height,
        size_bytes=size_bytes,
    )


class RemotionStillRenderer:
    """Builds and runs one Remotion ``still`` command per attempt."""

    def __init__(self, config: StillsConfig) -> None:
        self.config = config

    def validate_prerequisites(self) -> None:
        cli = Path(self.config.remotion_cli)
        if not cli.is_file():
            raise RendererPrerequisiteError(f"Remotion CLI file not found: {cli}")
        entry = Path(self.config.remotion_entry)
        if not entry.is_file():
            raise RendererPrerequisiteError(f"Remotion entry file not found: {entry}")
        entry_root = Path(self.config.remotion_entry_root)
        if not entry_root.is_dir():
            raise RendererPrerequisiteError(
                f"Remotion entry root is not a directory: {entry_root}"
            )
        if self.config.browser_executable is not None:
            browser = Path(self.config.browser_executable)
            if not browser.is_file():
                raise RendererPrerequisiteError(
                    f"configured browser executable not found: {browser}"
                )

    def build_command(
        self,
        job: StillJob,
        plan: StillsPlan,
        *,
        props_path: Path,
        output_path: Path,
    ) -> list[str]:
        command = [
            self.config.node_binary,
            str(self.config.remotion_cli),
            "still",
            str(self.config.remotion_entry),
            plan.composition,
            str(output_path),
            f"--props={props_path}",
            "--frame",
            str(job.frame),
            "--image-format",
            job.image_format,
            "--log=error",
        ]
        if self.config.graphics_output_policy == "gpu_native":
            command.append("--gl=angle")
        if self.config.browser_executable is not None:
            command.extend(["--browser-executable", str(self.config.browser_executable)])
        return command

    def execute(
        self,
        job: StillJob,
        plan: StillsPlan,
        *,
        props_path: Path,
        output_path: Path,
        runner: ProcessRunner,
        cancel_event: threading.Event,
        timeout_seconds: float | None = None,
    ) -> RenderAttemptResult:
        command = self.build_command(
            job, plan, props_path=props_path, output_path=output_path
        )
        if cancel_event.is_set():
            runner.cancel()
        result = runner.run(
            command,
            cwd=Path(self.config.remotion_entry_root),
            timeout=timeout_seconds if timeout_seconds is not None else self.config.timeout_seconds,
        )
        if result.cancelled or cancel_event.is_set():
            return RenderAttemptResult(
                command=tuple(command),
                result=result,
                kind="cancelled",
                error="render attempt was cancelled",
                inspection=None,
            )
        if result.timed_out:
            return RenderAttemptResult(
                command=tuple(command),
                result=result,
                kind="timeout",
                error=f"render attempt timed out after {self.config.timeout_seconds:.3f}s",
                inspection=None,
            )
        if result.returncode != 0:
            detail = (result.stderr or result.stdout or "").strip()[-500:]
            return RenderAttemptResult(
                command=tuple(command),
                result=result,
                kind="nonzero",
                error=(
                    f"Remotion exited with code {result.returncode}"
                    + (f": {detail}" if detail else "")
                ),
                inspection=None,
            )
        if not output_path.is_file() or output_path.stat().st_size <= 0:
            return RenderAttemptResult(
                command=tuple(command),
                result=result,
                kind="missing",
                error=f"Remotion did not produce a non-empty still: {output_path}",
                inspection=None,
            )
        try:
            inspection = validate_still_image(
                output_path,
                expected_format=job.image_format,
                expected_width=job.expected_width,
                expected_height=job.expected_height,
            )
        except ImageValidationError as exc:
            return RenderAttemptResult(
                command=tuple(command),
                result=result,
                kind="invalid",
                error=str(exc),
                inspection=None,
            )
        return RenderAttemptResult(
            command=tuple(command),
            result=result,
            kind="ok",
            error=None,
            inspection=inspection,
        )
