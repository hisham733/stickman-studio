"""Adapter around the real vendored Stickman Comedy Skit Video Skill."""

from __future__ import annotations

import importlib.util
import os
import shutil
import sys
from dataclasses import dataclass, replace
from pathlib import Path

from PIL import Image

from ..models import (
    BackendCapabilities,
    BackendHealth,
    BackendId,
    ComedySfx,
    Project,
    RenderResult,
    Scene,
    ValidationResult,
    VoiceProvider,
)
from ..utils.ffmpeg import probe_media
from ..utils.files import atomic_write_json, ensure_dir, resolve_path
from ..utils.subprocess import ProcessRunner
from .base import RenderBackend, RenderContext
from .comedy_mapping import (
    effective_cast,
    effective_lines,
    scene_music,
    scene_to_skit,
)
from .errors import BackendUnavailableError, BackendValidationError, RenderError


@dataclass
class ComedyBackendConfig:
    vendor_dir: Path
    python_executable: str = sys.executable
    ffmpeg_binary: str = "ffmpeg"
    ffprobe_binary: str = "ffprobe"
    timeout_seconds: float = 300.0


class PillowComedyBackend(RenderBackend):
    id = BackendId.COMEDY

    def __init__(
        self,
        config: ComedyBackendConfig,
        runner: ProcessRunner | None = None,
    ) -> None:
        super().__init__(runner)
        self.config = config

    @property
    def vendor_dir(self) -> Path:
        return self.config.vendor_dir.resolve()

    @property
    def engine_path(self) -> Path:
        return self.vendor_dir / "engine" / "render.py"

    @property
    def font_path(self) -> Path:
        return self.vendor_dir / "fonts" / "Inter-Black.otf"

    def _missing_files(self) -> list[str]:
        required = [
            self.engine_path,
            self.vendor_dir / "engine" / "draw.py",
            self.vendor_dir / "engine" / "voice.py",
            self.vendor_dir / "engine" / "sfx.py",
            self.font_path,
            self.vendor_dir / "fonts" / "OFL.txt",
        ]
        return [str(path) for path in required if not path.is_file()]

    def _provider_status(self) -> dict[str, bool]:
        return {
            VoiceProvider.NONE.value: True,
            VoiceProvider.FILES.value: True,
            VoiceProvider.FREE.value: importlib.util.find_spec("edge_tts") is not None,
            VoiceProvider.ELEVENLABS.value: bool(os.environ.get("ELEVENLABS_API_KEY")),
            VoiceProvider.OPENROUTER.value: bool(os.environ.get("OPENROUTER_API_KEY")),
        }

    def health(self) -> BackendHealth:
        missing = self._missing_files()
        pillow_ok = importlib.util.find_spec("PIL") is not None
        numpy_ok = importlib.util.find_spec("numpy") is not None
        ffmpeg_path = shutil.which(self.config.ffmpeg_binary)
        available = not missing and pillow_ok and numpy_ok and ffmpeg_path is not None
        reason_parts: list[str] = []
        if missing:
            reason_parts.append(f"missing vendored files: {missing}")
        if not pillow_ok:
            reason_parts.append("Pillow is not importable")
        if not numpy_ok:
            reason_parts.append("numpy is not importable")
        if ffmpeg_path is None:
            reason_parts.append(f"ffmpeg binary not found: {self.config.ffmpeg_binary}")
        return BackendHealth(
            backend=self.id,
            available=available,
            providers=self._provider_status(),
            reason="; ".join(reason_parts) if reason_parts else None,
            details={
                "vendor_dir": str(self.vendor_dir),
                "engine": str(self.engine_path),
                "font": str(self.font_path),
                "python_executable": self.config.python_executable,
                "ffmpeg": ffmpeg_path,
                "pillow": pillow_ok,
                "numpy": numpy_ok,
                "missing": missing,
                "archive_sha256": (
                    "c7396d09964a45189b3468dd2a8c4b03fc69149fc1c1a45b4fd181c771a61440"
                ),
            },
        )

    def capabilities(self) -> BackendCapabilities:
        return BackendCapabilities(
            backend=self.id,
            implementation="stickman-comedy-skit-video-skill (vendored, unmodified)",
            fixed_width=1080,
            fixed_height=1920,
            supported_fps=[30, 15],
            voice_providers=[provider.value for provider in VoiceProvider],
            features=[
                "procedural 1080x1920 Pillow drawing",
                "5 settings: jail, office, home, park, plain",
                "6 outfits, 8 faces, 8 poses, 5 expression marks",
                "word-by-word burned-in captions with *keyword* highlight",
                "RMS voice-envelope mouth animation (faked for voice:none)",
                "procedural SFX: pop, whoosh, boom, boing, ding, drum, tick",
                "automatic cut whoosh, after_sfx, end-card pop",
                "voice providers: none, files, free, elevenlabs, openrouter",
                "optional music via --music (mixed at 0.12)",
                "handle watermark and FOLLOW FOR PART 2 end card",
                "still frames via engine --still",
            ],
            limitations=[
                "fixed 1080x1920; 30 fps normal, 15 fps only with --fast",
                "fixed Inter-Black uppercase caption typography; no SRT export",
                "no phoneme lip-sync (mouth follows RMS amplitude)",
                "no custom backgrounds, props, SFX samples or caption styles",
                "music is CLI-only, not a skit JSON field",
                "duration is derived from voice/word timing",
            ],
        )

    def validate(
        self, scene: Scene, project: Project, base_dir: Path | None = None
    ) -> ValidationResult:
        result = ValidationResult()
        if scene.backend != self.id:
            result.add_error(
                "backend_mismatch",
                f"scene backend is '{scene.backend.value}', not comedy",
                "scene.backend",
            )
            return result
        skit = scene.comedy
        if skit is None:
            result.add_error(
                "missing_comedy", "comedy backend requires scene.comedy", "scene.comedy"
            )
            return result
        missing = self._missing_files()
        if missing:
            result.add_error(
                "vendor_missing",
                f"vendored comedy skill files are missing: {missing}",
                "backend",
            )
        if project.width != 1080 or project.height != 1920:
            result.add_error(
                "unsupported_dimensions",
                f"comedy backend requires 1080x1920, got {project.width}x{project.height}",
                "project",
            )
        if project.fps not in (30, 15):
            result.add_error(
                "unsupported_fps",
                f"comedy backend supports 30 fps (15 with --fast), got {project.fps}",
                "project",
            )
        cast = effective_cast(scene, project)
        lines = effective_lines(scene, project)
        if not cast:
            result.add_error("missing_cast", "comedy scene has no cast", "scene.comedy.cast")
        if not lines:
            result.add_error("missing_lines", "comedy scene has no lines", "scene.comedy.lines")
        for cid in cast:
            if cid not in project.characters:
                result.add_error(
                    "unknown_cast", f"cast character '{cid}' is not defined", "scene.comedy.cast"
                )
        if len(cast) > 3:
            result.add_warning(
                "cast_size",
                f"skill is designed for 2-3 characters; {len(cast)} provided",
                "scene.comedy.cast",
            )
        if lines and not (4 <= len(lines) <= 6):
            result.add_warning(
                "line_count",
                f"skill formula recommends 4-6 lines; {len(lines)} provided",
                "scene.comedy.lines",
            )
        for index, line in enumerate(lines):
            path = f"scene.comedy.lines[{index}]"
            if line.who not in cast:
                result.add_error(
                    "unknown_speaker",
                    f"line speaker '{line.who}' is not in cast {cast}",
                    f"{path}.who",
                )
            if line.focus is not None and line.focus not in cast:
                result.add_error(
                    "unknown_focus",
                    f"line focus '{line.focus}' is not in cast {cast}",
                    f"{path}.focus",
                )
            if isinstance(line.react, dict):
                for target in line.react:
                    if target not in cast:
                        result.add_error(
                            "unknown_react_target",
                            f"react target '{target}' is not in cast {cast}",
                            f"{path}.react",
                        )
            if len(line.say.split()) > 8:
                result.add_warning(
                    "line_length",
                    f"line {index + 1} has more than 8 words; captions may feel fast",
                    f"{path}.say",
                )
            if line.sfx and not all(isinstance(sound, ComedySfx) for sound in line.sfx):
                result.add_error("invalid_sfx", "all SFX names must be supported", f"{path}.sfx")

        provider = skit.voice
        provider_ok = self._provider_status().get(provider.value, False)
        if not provider_ok:
            if provider == VoiceProvider.FREE:
                message = "voice 'free' requires edge-tts (not installed)"
            elif provider == VoiceProvider.ELEVENLABS:
                message = "voice 'elevenlabs' requires ELEVENLABS_API_KEY"
            elif provider == VoiceProvider.OPENROUTER:
                message = "voice 'openrouter' requires OPENROUTER_API_KEY"
            else:
                message = f"voice provider '{provider.value}' is unavailable"
            result.add_error("voice_provider_unavailable", message, "scene.comedy.voice")
        if provider == VoiceProvider.FILES:
            if len(skit.voice_files) != len(lines):
                result.add_error(
                    "voice_files_count",
                    f"voice=files needs one voice_files path per line ({len(lines)} expected, "
                    f"{len(skit.voice_files)} provided)",
                    "scene.comedy.voice_files",
                )
            for index, raw in enumerate(skit.voice_files):
                resolved = resolve_path(raw, base_dir)
                if resolved is None or not resolved.is_file():
                    result.add_error(
                        "voice_file_missing",
                        f"voice file not found: {raw}",
                        f"scene.comedy.voice_files[{index}]",
                    )
        elif skit.voice_files:
            result.add_warning(
                "voice_files_ignored",
                "voice_files is ignored unless voice is 'files'",
                "scene.comedy.voice_files",
            )
        music = scene_music(scene)
        if music:
            resolved_music = resolve_path(music, base_dir)
            if resolved_music is None or not resolved_music.is_file():
                result.add_error(
                    "music_missing", f"music file not found: {music}", "scene.audio.music"
                )
        if scene.audio.voiceover:
            result.add_warning(
                "global_voiceover_ignored",
                "comedy backend uses skit voice providers; scene.audio.voiceover is not applied",
                "scene.audio.voiceover",
            )
        return result

    def _stage_files(
        self, scene: Scene, project: Project, context: RenderContext, work_dir: Path
    ) -> None:
        skit = scene.comedy
        assert skit is not None
        if skit.voice == VoiceProvider.FILES:
            voices_dir = ensure_dir(work_dir / "voices")
            for index, raw in enumerate(skit.voice_files, start=1):
                source = resolve_path(raw, context.project_dir)
                if source is None or not source.is_file():
                    raise BackendValidationError(f"voice file not found: {raw}")
                destination = voices_dir / f"line{index:02d}.mp3"
                if destination.exists() or destination.is_symlink():
                    destination.unlink()
                try:
                    os.symlink(source.resolve(), destination)
                except OSError:
                    shutil.copy2(source, destination)

    def _command(
        self,
        scene: Scene,
        project: Project,
        skit_path: Path,
        output_path: Path,
        context: RenderContext,
    ) -> tuple[list[str], bool]:
        skit = scene.comedy
        assert skit is not None
        command = [
            self.config.python_executable,
            "-B",
            str(self.engine_path),
            str(skit_path),
            "--voice",
            skit.voice.value,
        ]
        music = scene_music(scene)
        if music:
            music_path = resolve_path(music, context.project_dir)
            if music_path is None or not music_path.is_file():
                raise BackendValidationError(f"music file not found: {music}")
            command.extend(["--music", str(music_path)])
        if context.fast or project.fps == 15:
            command.append("--fast")
        is_still = context.still_at is not None
        if is_still:
            command.extend(["--still", str(context.still_at)])
        command.extend(["--out", str(output_path)])
        return command, is_still

    def render(
        self,
        scene: Scene,
        project: Project,
        output_path: Path,
        context: RenderContext,
    ) -> RenderResult:
        self._runner.reset_cancel()
        validation = self.validate(scene, project, context.project_dir)
        if not validation.ok:
            messages = [issue.message for issue in validation.errors]
            raise BackendValidationError(
                f"comedy scene '{scene.id}' is invalid: {'; '.join(messages)}", messages
            )
        health = self.health()
        if not health.available:
            raise BackendUnavailableError(f"comedy backend unavailable: {health.reason}")

        skit = scene.comedy
        assert skit is not None
        work_dir = ensure_dir(context.work_dir / scene.id)
        skit_payload = scene_to_skit(scene, project)
        skit_path = work_dir / "skit.json"
        atomic_write_json(skit_path, skit_payload)
        self._stage_files(scene, project, context, work_dir)

        output_path = Path(output_path)
        ensure_dir(output_path.parent)
        if context.still_at is not None and output_path.suffix.lower() not in {
            ".png",
            ".jpg",
            ".jpeg",
        }:
            output_path = output_path.with_suffix(".png")
        command, is_still = self._command(scene, project, skit_path, output_path, context)
        warnings = [issue.message for issue in validation.warnings]
        if context.dry_run:
            return RenderResult(
                backend=self.id,
                scene_id=scene.id,
                output_path=str(output_path),
                kind="still" if is_still else "video",
                command=command,
                warnings=warnings,
                metadata={"skit_json": str(skit_path), "provider": skit.voice.value},
            )

        result = self._runner.run(
            command,
            cwd=work_dir,
            env=context.env or None,
            timeout=context.timeout_seconds or self.config.timeout_seconds,
        )
        log_path = work_dir / "render.log"
        log_path.write_text(
            f"command={command!r}\nreturncode={result.returncode}\n"
            f"timed_out={result.timed_out}\ncancelled={result.cancelled}\n"
            f"--- stdout ---\n{result.stdout}\n--- stderr ---\n{result.stderr}\n",
            encoding="utf-8",
        )
        if result.timed_out:
            raise RenderError(
                f"comedy render timed out after {context.timeout_seconds}s; see {log_path}"
            )
        if result.cancelled:
            raise RenderError("comedy render was cancelled")
        if result.returncode != 0:
            tail = (result.stderr or result.stdout or "").strip()[-2000:]
            raise RenderError(
                f"comedy render exited with code {result.returncode}; see {log_path}: {tail}"
            )
        if not output_path.is_file() or output_path.stat().st_size == 0:
            raise RenderError(f"comedy render did not produce output: {output_path}")

        if is_still:
            with Image.open(output_path) as image:
                width, height = image.size
            return RenderResult(
                backend=self.id,
                scene_id=scene.id,
                output_path=str(output_path),
                kind="still",
                width=width,
                height=height,
                command=command,
                warnings=warnings,
                metadata={"skit_json": str(skit_path), "provider": skit.voice.value},
            )

        media = probe_media(
            output_path,
            ffprobe_binary=self.config.ffprobe_binary,
            runner=self._runner,
        )
        if media.width is None or media.height is None:
            raise RenderError(f"comedy output has no video stream: {output_path}")
        if media.duration_seconds is None or media.duration_seconds <= 0:
            raise RenderError(f"comedy output has invalid duration: {output_path}")
        return RenderResult(
            backend=self.id,
            scene_id=scene.id,
            output_path=str(output_path),
            kind="video",
            duration_seconds=media.duration_seconds,
            width=media.width,
            height=media.height,
            fps=media.fps,
            has_audio=media.has_audio,
            command=command,
            warnings=warnings,
            metadata={
                "skit_json": str(skit_path),
                "provider": skit.voice.value,
                "video_codec": media.video_codec,
                "audio_codec": media.audio_codec,
            },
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
