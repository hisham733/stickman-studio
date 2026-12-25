"""Adapter around the existing Remotion cinematic composition and the new scene entry."""

from __future__ import annotations

import shutil
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any

from PIL import Image

from ..models import (
    BackendCapabilities,
    BackendHealth,
    BackendId,
    Project,
    RemotionSceneOptions,
    RenderResult,
    Scene,
    ValidationResult,
)
from ..utils.ffmpeg import probe_media
from ..utils.files import atomic_write_json, ensure_dir
from ..utils.subprocess import ProcessRunner
from .base import RenderBackend, RenderContext
from .errors import BackendUnavailableError, BackendValidationError, RenderError


@dataclass
class RemotionBackendConfig:
    project_root: Path
    cli_path: Path
    entry_point: Path
    project_composition: str = "TikTokStickmanHorror"
    scene_entry_point: Path | None = None
    scene_composition: str = "StickmanStudioScene"
    scene_project_root: Path | None = None
    node_binary: str = "node"
    public_dir: Path | None = None
    concurrency: int = 1
    render_timeout_ms: int = 120000
    timeout_seconds: float = 600.0


class RemotionBackend(RenderBackend):
    id = BackendId.REMOTION

    def __init__(
        self,
        config: RemotionBackendConfig,
        runner: ProcessRunner | None = None,
    ) -> None:
        super().__init__(runner)
        self.config = config

    def _missing(self) -> list[str]:
        missing: list[str] = []
        for label, path in (
            ("project_root", self.config.project_root),
            ("cli_path", self.config.cli_path),
            ("entry_point", self.config.entry_point),
        ):
            if label in {"project_root"}:
                if not path.exists():
                    missing.append(f"{label}: {path}")
            elif not path.is_file():
                missing.append(f"{label}: {path}")
        return missing

    def health(self) -> BackendHealth:
        node_path = shutil.which(self.config.node_binary)
        missing = self._missing()
        scene_missing = (
            self.config.scene_entry_point is None
            or not self.config.scene_entry_point.is_file()
        )
        available = node_path is not None and not missing
        reason_parts: list[str] = []
        if missing:
            reason_parts.append(f"missing Remotion files: {missing}")
        if node_path is None:
            reason_parts.append(f"node binary not found: {self.config.node_binary}")
        return BackendHealth(
            backend=self.id,
            available=available,
            reason="; ".join(reason_parts) if reason_parts else None,
            providers={},
            details={
                "node": node_path,
                "project_root": str(self.config.project_root),
                "cli_path": str(self.config.cli_path),
                "entry_point": str(self.config.entry_point),
                "project_composition": self.config.project_composition,
                "scene_entry_point": str(self.config.scene_entry_point)
                if self.config.scene_entry_point
                else None,
                "scene_composition": self.config.scene_composition,
                "scene_entry_available": not scene_missing,
                "public_dir": str(self.config.public_dir) if self.config.public_dir else None,
            },
        )

    def capabilities(self) -> BackendCapabilities:
        return BackendCapabilities(
            backend=self.id,
            implementation=(
                "existing remotion-ai-video project + scene-only StickmanStudioScene entry"
            ),
            fixed_width=1080,
            fixed_height=1920,
            supported_fps=[30],
            voice_providers=[],
            features=[
                "props-driven TikTokStickmanHorror composition for whole-project cinematic renders",
                "scene-only StickmanStudioScene entry importing existing SceneView",
                "existing camera/lighting/stickman rig and environment components",
                "explicit scene SFX cues in scene entry; full automatic SFX in whole-project mode",
                "still frame rendering",
            ],
            limitations=[
                "existing composition is fixed 1080x1920 at 30 fps",
                "global TitleTag/HookCard/CtaTag overlays exist only in whole-project mode",
                "per-scene clips intentionally omit global overlays and automatic SFX",
                "Hinterkaifeck composition is not props-driven and is not selected",
            ],
        )

    def validate(
        self, scene: Scene, project: Project, base_dir: Path | None = None
    ) -> ValidationResult:
        result = ValidationResult()
        if scene.backend != self.id:
            result.add_error(
                "backend_mismatch",
                f"scene backend is '{scene.backend.value}', not remotion",
                "scene.backend",
            )
            return result
        if project.width != 1080 or project.height != 1920:
            result.add_error(
                "unsupported_dimensions",
                f"Remotion compositions are 1080x1920, got {project.width}x{project.height}",
                "project",
            )
        if project.fps != 30:
            result.add_error(
                "unsupported_fps", f"Remotion compositions are 30 fps, got {project.fps}", "project"
            )
        if not scene.text or not scene.text.strip():
            result.add_error(
                "missing_text",
                f"remotion scene '{scene.id}' requires text for narration/caption",
                "scene.text",
            )
        if scene.duration_seconds is None:
            result.add_warning(
                "default_duration",
                f"scene '{scene.id}' has no duration_seconds; defaulting to 4.0s",
                "scene.duration_seconds",
            )
        if self.config.scene_entry_point is None or not self.config.scene_entry_point.is_file():
            result.add_error(
                "scene_entry_missing",
                "Remotion scene entry is not configured or does not exist",
                "backend",
            )
        missing = self._missing()
        if missing:
            result.add_error(
                "remotion_files_missing", f"missing Remotion files: {missing}", "backend"
            )
        return result

    def _scene_props(self, scene: Scene, project: Project) -> dict[str, Any]:
        opts: RemotionSceneOptions = scene.remotion or RemotionSceneOptions()
        payload: dict[str, Any] = {
            "durationInSeconds": scene.duration_seconds or 4.0,
            "narrationOrCaption": scene.text or "",
            "stickmanAction": opts.stickman_action.value,
            "setting": opts.setting.value,
            "threat": opts.threat.value,
        }
        if opts.mood_effect is not None:
            payload["moodEffect"] = opts.mood_effect.value
        if opts.camera_motion is not None:
            payload["cameraMotion"] = opts.camera_motion.value
        if opts.camera_preset is not None:
            payload["cameraPreset"] = opts.camera_preset.value
        if opts.camera is not None:
            payload["camera"] = opts.camera.model_dump(mode="json", exclude_none=True)
        if opts.background_src:
            payload["backgroundSrc"] = opts.background_src
        if opts.artwork_src:
            payload["artworkSrc"] = opts.artwork_src
        if opts.text_direction is not None:
            payload["textDirection"] = opts.text_direction.value
        if opts.sfx:
            payload["sfx"] = [
                cue.model_dump(mode="json", exclude_none=True) for cue in opts.sfx
            ]
        voiceover = opts.voiceover_src or scene.audio.voiceover
        if voiceover:
            payload["voiceoverSrc"] = voiceover
        if opts.voiceover_volume is not None:
            payload["voiceoverVolume"] = opts.voiceover_volume
        return payload

    def project_to_story(self, project: Project) -> dict[str, Any]:
        metadata = project.metadata
        story: dict[str, Any] = {
            "title": metadata.get("title") or project.title,
            "hook": metadata.get("hook") or project.title,
            "scenes": [self._scene_props(scene, project) for scene in project.scenes],
            # Remotion shallow-merges input props over the composition's
            # defaultProps. Set every global field explicitly so defaults from
            # DEFAULT_HORROR_STORY (bed audio, loop, CTA) cannot leak into a
            # project that did not request them.
            "audioSrc": project.audio.music or "",
            "loopAudio": bool(metadata.get("loopAudio", False)),
            "audioVolume": project.audio.volume,
            "voiceoverSrc": project.audio.voiceover or "",
            "ctaText": str(metadata.get("ctaText") or ""),
            "seed": metadata.get("seed", 13),
            "soundEffects": bool(metadata.get("soundEffects", True)),
        }
        if "voiceoverVolume" in metadata:
            story["voiceoverVolume"] = metadata["voiceoverVolume"]
        return story

    def _base_command(self, operation: str) -> list[str]:
        return [self.config.node_binary, str(self.config.cli_path), operation]

    def _render_args(
        self,
        *,
        entry: Path,
        composition: str,
        output: Path,
        props_path: Path,
        cwd: Path,
        concurrency: bool = True,
        frame: int | str | None = None,
    ) -> list[str]:
        operation = "still" if frame is not None else "render"
        command = self._base_command(operation)
        command.extend(
            [str(entry), composition, str(output), f"--props={props_path}", "--overwrite"]
        )
        if frame is not None:
            command.extend(["--frame", str(frame)])
        if concurrency and frame is None:
            command.extend(["--concurrency", str(self.config.concurrency)])
        if frame is None:
            command.extend(["--timeout", str(self.config.render_timeout_ms)])
        if self.config.public_dir is not None:
            command.extend(["--public-dir", str(self.config.public_dir)])
        return command

    def _run_command(
        self,
        command: list[str],
        *,
        cwd: Path,
        output_path: Path,
        kind: str,
        scene_id: str | None,
        context: RenderContext,
        warnings: list[str],
        metadata: dict[str, Any],
    ) -> RenderResult:
        if context.dry_run:
            return RenderResult(
                backend=self.id,
                scene_id=scene_id,
                output_path=str(output_path),
                kind=kind,
                command=command,
                warnings=warnings,
                metadata=metadata,
            )
        self._runner.reset_cancel()
        result = self._runner.run(
            command,
            cwd=cwd,
            env=context.env or None,
            timeout=context.timeout_seconds or self.config.timeout_seconds,
        )
        log_path = ensure_dir(output_path.parent) / f"{output_path.stem}.remotion.log"
        log_path.write_text(
            f"command={command!r}\nreturncode={result.returncode}\n"
            f"timed_out={result.timed_out}\ncancelled={result.cancelled}\n"
            f"--- stdout ---\n{result.stdout}\n--- stderr ---\n{result.stderr}\n",
            encoding="utf-8",
        )
        if result.timed_out:
            raise RenderError(f"Remotion command timed out; see {log_path}")
        if result.cancelled:
            raise RenderError("Remotion command was cancelled")
        if result.returncode != 0:
            tail = (result.stderr or result.stdout or "").strip()[-3000:]
            raise RenderError(
                f"Remotion exited with code {result.returncode}; see {log_path}: {tail}"
            )
        if not output_path.is_file() or output_path.stat().st_size == 0:
            raise RenderError(f"Remotion did not produce output: {output_path}")
        if kind == "still":
            with Image.open(output_path) as image:
                width, height = image.size
            return RenderResult(
                backend=self.id,
                scene_id=scene_id,
                output_path=str(output_path),
                kind="still",
                width=width,
                height=height,
                command=command,
                warnings=warnings,
                metadata=metadata,
            )
        media = probe_media(
            output_path,
            ffprobe_binary="ffprobe",
            runner=self._runner,
        )
        if media.width is None or media.height is None:
            raise RenderError(f"Remotion output has no video stream: {output_path}")
        if media.duration_seconds is None or media.duration_seconds <= 0:
            raise RenderError(f"Remotion output has invalid duration: {output_path}")
        return RenderResult(
            backend=self.id,
            scene_id=scene_id,
            output_path=str(output_path),
            kind="video",
            duration_seconds=media.duration_seconds,
            width=media.width,
            height=media.height,
            fps=media.fps,
            has_audio=media.has_audio,
            command=command,
            warnings=warnings,
            metadata=metadata,
        )

    def render(
        self,
        scene: Scene,
        project: Project,
        output_path: Path,
        context: RenderContext,
    ) -> RenderResult:
        if self.config.scene_entry_point is None:
            raise BackendUnavailableError("Remotion scene entry is not configured")
        validation = self.validate(scene, project, context.project_dir)
        if not validation.ok:
            messages = [issue.message for issue in validation.errors]
            raise BackendValidationError(
                f"remotion scene '{scene.id}' is invalid: {'; '.join(messages)}", messages
            )
        health = self.health()
        if not health.available:
            raise BackendUnavailableError(f"Remotion backend unavailable: {health.reason}")
        index = next(
            (i for i, candidate in enumerate(project.scenes) if candidate.id == scene.id), 0
        )
        work_dir = ensure_dir(context.work_dir / scene.id)
        props = {
            "scene": self._scene_props(scene, project),
            "sceneIndex": index,
            "sceneTotal": len(project.scenes),
            "seed": project.metadata.get("seed", 13),
        }
        props_path = work_dir / "props.json"
        atomic_write_json(props_path, props)
        output_path = Path(output_path)
        ensure_dir(output_path.parent)
        if self.config.scene_project_root is not None:
            cwd = self.config.scene_project_root
        else:
            cwd = self.config.project_root
        if context.still_at is not None:
            if output_path.suffix.lower() not in {".png", ".jpg", ".jpeg"}:
                output_path = output_path.with_suffix(".png")
            command = self._render_args(
                entry=self.config.scene_entry_point,
                composition=self.config.scene_composition,
                output=output_path,
                props_path=props_path,
                cwd=cwd,
                frame=int(round(context.still_at * project.fps)),
            )
            kind = "still"
        else:
            command = self._render_args(
                entry=self.config.scene_entry_point,
                composition=self.config.scene_composition,
                output=output_path,
                props_path=props_path,
                cwd=cwd,
            )
            kind = "video"
        self._runner.reset_cancel()
        return self._run_command(
            command,
            cwd=cwd,
            output_path=output_path,
            kind=kind,
            scene_id=scene.id,
            context=context,
            warnings=[issue.message for issue in validation.warnings],
            metadata={"props_json": str(props_path), "composition": self.config.scene_composition},
        )

    def render_still(
        self,
        scene: Scene,
        project: Project,
        output_path: Path,
        at_seconds: float,
        context: RenderContext,
    ) -> RenderResult:
        return self.render(scene, project, output_path, replace(context, still_at=at_seconds))

    def render_project(
        self,
        project: Project,
        output_path: Path,
        context: RenderContext,
    ) -> RenderResult:
        if any(scene.backend != self.id for scene in project.scenes):
            raise BackendValidationError(
                "whole-project Remotion rendering requires every scene to use remotion"
            )
        issues: list[str] = []
        warnings: list[str] = []
        invalid = False
        for scene in project.scenes:
            if scene.backend != self.id:
                issues.append(f"scene '{scene.id}' is not remotion")
                invalid = True
                continue
            if not scene.text or not scene.text.strip():
                issues.append(f"scene '{scene.id}' has no text")
                invalid = True
        if invalid:
            raise BackendValidationError("; ".join(issues), issues)
        health = self.health()
        if not health.available:
            raise BackendUnavailableError(f"Remotion backend unavailable: {health.reason}")
        work_dir = ensure_dir(context.work_dir)
        story = self.project_to_story(project)
        props_path = work_dir / "story-props.json"
        atomic_write_json(props_path, story)
        output_path = Path(output_path)
        ensure_dir(output_path.parent)
        command = self._render_args(
            entry=self.config.entry_point,
            composition=self.config.project_composition,
            output=output_path,
            props_path=props_path,
            cwd=self.config.project_root,
        )
        self._runner.reset_cancel()
        return self._run_command(
            command,
            cwd=self.config.project_root,
            output_path=output_path,
            kind="video",
            scene_id=None,
            context=context,
            warnings=warnings,
            metadata={
                "props_json": str(props_path),
                "composition": self.config.project_composition,
                "render_mode": "whole_project",
            },
        )
