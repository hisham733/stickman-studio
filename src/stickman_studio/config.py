"""TOML configuration loading for the studio CLI and tests."""

from __future__ import annotations

import os
import sys
import tomllib
from dataclasses import dataclass
from pathlib import Path

from .backends.comedy import ComedyBackendConfig, PillowComedyBackend
from .backends.registry import BackendRegistry
from .backends.remotion import RemotionBackend, RemotionBackendConfig


@dataclass(frozen=True)
class StudioConfig:
    repo_root: Path
    config_path: Path
    remotion_project_root: Path
    remotion_cli: Path
    remotion_entry: Path
    remotion_scene_entry: Path
    remotion_scene_project_root: Path
    remotion_public_dir: Path
    comedy_vendor_dir: Path
    out_dir: Path
    reports_dir: Path
    project_composition: str = "TikTokStickmanHorror"
    scene_composition: str = "StickmanStudioScene"
    node_binary: str = "node"
    concurrency: int = 1
    render_timeout_ms: int = 120000
    comedy_python_executable: str = ""
    comedy_ffmpeg_binary: str = "ffmpeg"
    comedy_ffprobe_binary: str = "ffprobe"
    comedy_timeout_seconds: float = 300.0
    assembly_ffmpeg_binary: str = "ffmpeg"
    assembly_ffprobe_binary: str = "ffprobe"
    assembly_crf: int = 20
    assembly_preset: str = "medium"
    assembly_audio_bitrate: str = "160k"

    def build_registry(self) -> BackendRegistry:
        registry = BackendRegistry()
        registry.register(
            RemotionBackend(
                RemotionBackendConfig(
                    project_root=self.remotion_project_root,
                    cli_path=self.remotion_cli,
                    entry_point=self.remotion_entry,
                    project_composition=self.project_composition,
                    scene_entry_point=self.remotion_scene_entry,
                    scene_composition=self.scene_composition,
                    scene_project_root=self.remotion_scene_project_root,
                    node_binary=self.node_binary,
                    public_dir=self.remotion_public_dir,
                    concurrency=self.concurrency,
                    render_timeout_ms=self.render_timeout_ms,
                )
            )
        )
        registry.register(
            PillowComedyBackend(
                ComedyBackendConfig(
                    vendor_dir=self.comedy_vendor_dir,
                    python_executable=self.comedy_python_executable or sys.executable,
                    ffmpeg_binary=self.comedy_ffmpeg_binary,
                    ffprobe_binary=self.comedy_ffprobe_binary,
                    timeout_seconds=self.comedy_timeout_seconds,
                )
            )
        )
        return registry


def default_config_path(repo_root: Path | None = None) -> Path:
    root = (repo_root or Path(__file__).resolve().parents[2]).resolve()
    env_path = os.environ.get("STUDIO_CONFIG")
    if env_path:
        return _resolve_path(env_path, root)
    local = root / "config" / "studio.toml"
    if local.is_file():
        return local
    return root / "config" / "studio.example.toml"


def _resolve_path(value: str, root: Path) -> Path:
    expanded = os.path.expandvars(os.path.expanduser(value))
    candidate = Path(expanded)
    if not candidate.is_absolute():
        candidate = root / candidate
    return candidate.resolve()


def _resolve_executable(value: str, root: Path) -> Path:
    """Resolve relative executable paths without dereferencing the final symlink.

    A virtualenv's ``bin/python`` is a symlink to the system interpreter; calling
    ``Path.resolve()`` on it would bypass the virtualenv and lose its packages.
    """
    expanded = os.path.expandvars(os.path.expanduser(value))
    candidate = Path(expanded)
    if not candidate.is_absolute():
        candidate = root / candidate
    if candidate.parent.exists():
        return candidate.parent.resolve() / candidate.name
    return candidate.absolute()


def _env_path(
    mapping: dict[str, object],
    key: str,
    default: str,
    root: Path,
    *,
    alias: str | None = None,
) -> Path:
    raw = str(mapping.get(key, default))
    env_raw = os.environ.get(f"STUDIO_{key.upper()}")
    if env_raw is None and alias:
        env_raw = os.environ.get(alias)
    if env_raw:
        raw = env_raw
    return _resolve_path(raw, root)


def load_config(path: Path | None = None) -> StudioConfig:
    repo_root = Path(__file__).resolve().parents[2]
    config_path = path.resolve() if path else default_config_path(repo_root)
    with config_path.open("rb") as handle:
        data = tomllib.load(handle)
    paths = data.get("paths", {})
    remotion = data.get("remotion", {})
    comedy = data.get("comedy", {})
    assembly = data.get("assembly", {})
    root = repo_root

    def p(mapping: dict[str, object], key: str, default: str) -> Path:
        return _env_path(mapping, key, default, root)

    python_raw = str(comedy.get("python_executable", ".venv/bin/python"))
    env_python = os.environ.get("STUDIO_PYTHON_EXECUTABLE")
    if env_python:
        python_raw = env_python
    python_exec = (
        str(_resolve_executable(python_raw, root)) if "/" in python_raw else python_raw
    )

    return StudioConfig(
        repo_root=root,
        config_path=config_path,
        remotion_project_root=_env_path(
            paths, "remotion_project_root", "../ai_project/animation/remotion-ai-video", root,
            alias="STUDIO_REMOTION_PROJECT",
        ),
        remotion_cli=p(
            paths,
            "remotion_cli",
            "../ai_project/animation/remotion-ai-video/node_modules/@remotion/cli/remotion-cli.js",
        ),
        remotion_entry=p(
            paths,
            "remotion_entry",
            "../ai_project/animation/remotion-ai-video/src/index.ts",
        ),
        remotion_scene_entry=p(paths, "remotion_scene_entry", "remotion-entry/src/index.ts"),
        remotion_scene_project_root=p(paths, "remotion_scene_project_root", "remotion-entry"),
        remotion_public_dir=p(paths, "remotion_public_dir", "remotion_public"),
        comedy_vendor_dir=p(
            paths, "comedy_vendor_dir", "third_party/stickman-comedy-skit-video-skill"
        ),
        out_dir=p(paths, "out_dir", "out"),
        reports_dir=p(paths, "reports_dir", "reports"),
        project_composition=str(remotion.get("project_composition", "TikTokStickmanHorror")),
        scene_composition=str(remotion.get("scene_composition", "StickmanStudioScene")),
        node_binary=str(remotion.get("node_binary", "node")),
        concurrency=int(remotion.get("concurrency", 1)),
        render_timeout_ms=int(remotion.get("render_timeout_ms", 120000)),
        comedy_python_executable=python_exec,
        comedy_ffmpeg_binary=str(comedy.get("ffmpeg_binary", "ffmpeg")),
        comedy_ffprobe_binary=str(comedy.get("ffprobe_binary", "ffprobe")),
        comedy_timeout_seconds=float(comedy.get("timeout_seconds", 300)),
        assembly_ffmpeg_binary=str(assembly.get("ffmpeg_binary", "ffmpeg")),
        assembly_ffprobe_binary=str(assembly.get("ffprobe_binary", "ffprobe")),
        assembly_crf=int(assembly.get("crf", 20)),
        assembly_preset=str(assembly.get("preset", "medium")),
        assembly_audio_bitrate=str(assembly.get("audio_bitrate", "160k")),
    )
