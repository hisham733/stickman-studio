"""Explicit renderer selection and WebGL2/GPU compatibility policy.

The renderer mode is stored on the Studio production (or on an individual
shot) and is propagated through Stage 3-6. Productions without a renderer keep
the historical SVG behavior and output settings unchanged.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

VALID_RENDERER_MODES = ("svg", "webgl2", "hybrid")
SVG_GRAPHICS = ("deterministic", "pixel_locked")
GPU_GRAPHICS = ("fast", "gpu_native")
# Subjects with a registered GPU-native scene implementation.
GPU_NATIVE_SUBJECTS = frozenset(
    {"mechanical-watch", "four-stroke-engine", "turbofan-engine", "elevator"}
)

_RENDERER_SOURCE_FILES = (
    ("engine", "src/studio/webgl/engine.ts"),
    ("renderer_mode", "src/studio/webgl/rendererMode.ts"),
    ("materials", "src/studio/webgl/materials.ts"),
    ("geometry", "src/studio/webgl/geometry.ts"),
    ("camera", "src/studio/webgl/camera.ts"),
    ("gpu_scene", "src/studio/webgl/GpuScene.tsx"),
    ("overlays", "src/studio/webgl/overlays.tsx"),
    ("resources", "src/studio/webgl/resources.ts"),
    ("watch_scene", "src/educational/webgl/watchScene.ts"),
    ("watch_gpu", "src/educational/WatchGPU.tsx"),
    ("engine_scene", "src/educational/webgl/engineScene.ts"),
    ("engine_gpu", "src/educational/EngineGPU.tsx"),
    ("engine_mechanics", "src/educational/engineMechanics.ts"),
    ("turbofan_scene", "src/educational/webgl/turbofanScene.ts"),
    ("turbofan_gpu", "src/educational/TurbofanGPU.tsx"),
    ("turbofan_mechanics", "src/educational/turbofanMechanics.ts"),
)


@dataclass(frozen=True)
class RendererSelection:
    mode: str
    source: str
    explicit: bool
    supported: bool
    errors: tuple[str, ...]
    shot_modes: tuple[dict[str, Any], ...]
    graphics_profile: str
    graphics_output_policy: str
    monitor_gpu: bool
    gpu_stop_c: float | None

    def to_dict(self) -> dict[str, Any]:
        return {
            "mode": self.mode,
            "source": self.source,
            "explicit": self.explicit,
            "supported": self.supported,
            "errors": list(self.errors),
            "shot_modes": [dict(item) for item in self.shot_modes],
            "graphics_profile": self.graphics_profile,
            "graphics_output_policy": self.graphics_output_policy,
            "monitor_gpu": self.monitor_gpu,
            "gpu_stop_c": self.gpu_stop_c,
        }


def parse_renderer_mode(value: Any) -> tuple[str | None, str | None]:
    """Return ``(mode, error)`` for a string or ``{mode: ...}`` value."""
    raw = value
    if isinstance(raw, dict):
        raw = raw.get("mode")
    if raw is None:
        return None, None
    if not isinstance(raw, str):
        return None, f"renderer must be a string or object with mode; got {type(raw).__name__}"
    normalized = raw.strip().lower().replace("_", "-").replace(" ", "-")
    if normalized in ("svg",):
        return "svg", None
    if normalized in ("webgl2", "webgl-2", "webgl"):
        return "webgl2", None
    if normalized in ("hybrid",):
        return "hybrid", None
    return None, f"unsupported renderer mode: {raw!r}"


def recommend_renderer(
    subject: str | None = None,
    *,
    captions: bool = True,
    diagrams: bool = False,
    mechanical: bool | None = None,
    repeated_geometry: bool = False,
    stickman: bool = False,
    lightweight: bool = False,
) -> str:
    """Advisory default for newly authored productions (never rewrites old ones)."""
    if stickman or lightweight:
        return "svg"
    if mechanical is None:
        mechanical = subject in ("mechanical-watch", "four-stroke-engine", "turbofan-engine")
    complex_gpu = bool(mechanical or repeated_geometry or subject in ("mechanical-watch", "four-stroke-engine", "turbofan-engine", "gears"))
    if complex_gpu and (captions or diagrams):
        return "hybrid"
    if complex_gpu:
        return "webgl2"
    return "svg"


def renderer_graphics_settings(mode: str) -> tuple[str, str, bool]:
    """Graphics profile/policy/GPU monitoring for a renderer mode."""
    if mode == "svg":
        return SVG_GRAPHICS[0], SVG_GRAPHICS[1], False
    return GPU_GRAPHICS[0], GPU_GRAPHICS[1], True


def resolve_renderer(studio_payload: dict[str, Any] | None) -> RendererSelection:
    payload = studio_payload if isinstance(studio_payload, dict) else {}
    errors: list[str] = []
    production_mode_raw = payload.get("renderer")
    production_mode, err = parse_renderer_mode(production_mode_raw)
    if err:
        errors.append(err)
    production_explicit = production_mode_raw is not None and not err
    shot_modes: list[dict[str, Any]] = []
    shots = payload.get("shots")
    if isinstance(shots, list):
        for index, shot in enumerate(shots):
            if not isinstance(shot, dict):
                continue
            shot_id = str(shot.get("id") or "")
            params = shot.get("params") if isinstance(shot.get("params"), dict) else {}
            subject = params.get("subject") if isinstance(params, dict) else None
            raw_shot = shot.get("renderer")
            param_raw = params.get("renderer") if isinstance(params, dict) else None
            if raw_shot is not None:
                candidate, source = raw_shot, "shot"
            elif param_raw is not None:
                candidate, source = param_raw, "params"
            elif production_mode is not None:
                candidate, source = production_mode, "production"
            else:
                candidate, source = "svg", "default_svg"
            mode, shot_err = parse_renderer_mode(candidate)
            if shot_err:
                errors.append(f"shot {shot_id}: {shot_err}")
                mode = "svg"
            assert mode is not None
            supported = True
            if mode != "svg":
                supported = isinstance(subject, str) and subject in GPU_NATIVE_SUBJECTS
                if not supported:
                    errors.append(
                        f"shot {shot_id}: renderer {mode!r} is unavailable for subject "
                        f"{subject!r}; refusing silent software/SVG fallback"
                    )
                if production_mode is not None and mode != production_mode:
                    supported = False
                    errors.append(
                        f"shot {shot_id}: renderer {mode!r} conflicts with production renderer "
                        f"{production_mode!r}; use one renderer per production"
                    )
            if params.get("variant") == "cinematic-3d":
                if subject != "turbofan-engine" or mode != "hybrid":
                    supported = False
                    errors.append(f"shot {shot_id}: cinematic-3d requires hybrid turbofan-engine")
                if (
                    len(shots) != 16 or shot.get("durationInFrames") != 225
                    or type(params.get("start")) is not int or params["start"] != index * 225
                    or (payload.get("width"), payload.get("height"), payload.get("fps"))
                    != (1080, 1920, 30)
                    or any(not isinstance(params.get(key), str) or not params[key].strip()
                           for key in ("heading", "first", "second", "label"))
                ):
                    supported = False
                    errors.append(f"shot {shot_id}: invalid cinematic turbofan timing, size or captions")
            if params.get("variant") == "cartoon-3d":
                if subject not in GPU_NATIVE_SUBJECTS or mode != "hybrid":
                    supported = False
                    errors.append(f"shot {shot_id}: cartoon-3d requires hybrid GPU-native subject")
                total_frames = 0
                contiguous = True
                for other in shots:
                    if not isinstance(other, dict):
                        contiguous = False
                        continue
                    other_params = other.get("params") if isinstance(other.get("params"), dict) else {}
                    duration = other.get("durationInFrames")
                    if (
                        type(duration) is not int or duration <= 0
                        or type(other_params.get("start")) is not int
                        or other_params.get("start") != total_frames
                    ):
                        contiguous = False
                    amount = duration if type(duration) is int and duration > 0 else 0
                    total_frames += amount
                if (
                    len(shots) not in (1, 5) or total_frames != 450
                    or (payload.get("width"), payload.get("height"), payload.get("fps"))
                    != (1080, 1920, 30)
                    or any(not isinstance(params.get(key), str) or not params[key].strip()
                           for key in ("heading", "first", "second", "label"))
                    or not contiguous
                ):
                    supported = False
                    errors.append(
                        f"shot {shot_id}: invalid cartoon-3d timing, size or captions"
                    )
            shot_modes.append(
                {
                    "shot_id": shot_id,
                    "subject": subject,
                    "mode": mode,
                    "source": source,
                    "supported": supported,
                }
            )
    explicit_modes = {str(item["mode"]) for item in shot_modes if item["source"] != "default_svg"}
    if production_mode is not None:
        mode = production_mode
        source = "production"
        explicit = production_explicit
        if len(explicit_modes) > 1 or (
            explicit_modes and explicit_modes != {production_mode}
        ):
            errors.append("shot renderer overrides conflict with the production renderer")
    elif explicit_modes:
        if len(explicit_modes) == 1:
            mode = next(iter(explicit_modes))
            source = "shot"
            explicit = True
            if mode != "svg" and any(item["mode"] == "svg" and item["source"] == "default_svg" for item in shot_modes):
                # All shots inherit the production renderer unless explicitly overridden.
                pass
        else:
            mode = "svg"
            source = "shot"
            explicit = True
            errors.append("shots select conflicting renderer modes without a production renderer")
    else:
        mode = "svg"
        source = "default_svg"
        explicit = False
    profile, policy, monitor_gpu = renderer_graphics_settings(mode)
    supported = not errors and all(item["supported"] for item in shot_modes)
    return RendererSelection(
        mode=mode,
        source=source,
        explicit=explicit,
        supported=supported,
        errors=tuple(errors),
        shot_modes=tuple(shot_modes),
        graphics_profile=profile,
        graphics_output_policy=policy,
        monitor_gpu=monitor_gpu,
        gpu_stop_c=88.0 if monitor_gpu else None,
    )

def resolve_renderer_from_file(studio_path: Path | None) -> RendererSelection:
    if studio_path is None:
        return resolve_renderer({})
    try:
        raw = json.loads(Path(studio_path).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return resolve_renderer({})
    return resolve_renderer(raw if isinstance(raw, dict) else {})


def _sha256_file(path: Path) -> str | None:
    try:
        return hashlib.sha256(path.read_bytes()).hexdigest()
    except OSError:
        return None


def renderer_source_identity(
    entry_root: Path,
    *,
    mode: str,
    graphics_profile: str,
    graphics_output_policy: str,
    backend: str | None = None,
) -> dict[str, Any]:
    """Explicit renderer identity components for cache keys and evidence.

    Includes renderer type, shader source (engine.ts contains GLSL), materials,
    geometry, backend policy and relevant settings, while full source-tree
    fingerprints remain coverage for any other dependency.
    """
    root = Path(entry_root).expanduser()
    files: dict[str, str | None] = {}
    for name, relative in _RENDERER_SOURCE_FILES:
        files[name] = _sha256_file(root / relative)
    # Keep older entry roots usable. Both still and video contracts also hash
    # the complete source tree, including newly added cinematic modules.
    cinema = root / "src/studio/cinema"
    if mode == "hybrid" and cinema.is_dir():
        for path in sorted(cinema.glob("*.ts*")):
            files[f"cinema/{path.name}"] = _sha256_file(path)
    cartoon = root / "src/studio/cartoon"
    if mode == "hybrid" and cartoon.is_dir():
        for path in sorted(cartoon.glob("*.ts*")):
            files[f"cartoon/{path.name}"] = _sha256_file(path)
    missing = sorted(name for name, digest in files.items() if digest is None)
    engine_hash = files.get("engine")
    shaders_hash = engine_hash
    materials_hash = files.get("materials")
    geometry_hash = files.get("geometry")
    return {
        "renderer_mode": mode,
        "backend": backend or ("hardware_angle_webgl2" if mode != "svg" else "deterministic_swiftshader"),
        "graphics_profile": graphics_profile,
        "graphics_output_policy": graphics_output_policy,
        "shaders_sha256": shaders_hash,
        "materials_sha256": materials_hash,
        "geometry_sha256": geometry_hash,
        "files": files,
        "missing_files": missing,
        "complete": not missing or mode == "svg",
    }


def renderer_identity_sha256(identity: dict[str, Any]) -> str:
    canonical = json.dumps(identity, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()
