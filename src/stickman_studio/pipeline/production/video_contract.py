"""Versioned Stage 7.6.4A video output contract and dependency fingerprint.

The contract is additive: the historical Stage 6 ``VideoReuseIdentity`` and
``RenderSettings.to_dict()`` hash are preserved unchanged. This identity covers
every output-affecting dependency while excluding execution-only settings
(concurrency selection, thermal policy, timeouts, cache locations and paths).
"""

from __future__ import annotations

import os
import platform
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ..manifest import (
    DEFAULT_EXCLUDED_TREE_DIRS,
    ManifestError,
    canonical_sha256,
    fingerprint_file,
    fingerprint_tree,
)
from ..stills.dependencies import (
    fingerprint_tree_descriptor,
    remotion_config_fingerprint,
    scan_fonts,
)
from .models import CapabilityReport, ProductionPlan, ProductionRequest, RenderSettings

VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION = "1.0"
VIDEO_CACHE_NAMESPACE = "stickman-video-v1"
VIDEO_CACHE_IDENTITY_VERSION = "1.0"
VIDEO_DEPENDENCY_SCHEMA_VERSION = "1.0"

_SYSTEM_FONT_CACHE: dict[tuple[str, str], tuple[str, dict[str, Any]]] = {}


@dataclass(frozen=True)
class VideoDependencyFingerprint:
    """Conservative dependency coverage for the versioned video contract."""

    remotion_source_tree_sha256: str
    remotion_config_sha256: str | None
    public_asset_tree_sha256: str
    public_asset_file_count: int
    external_composition_sources_sha256: str
    external_composition_source_count: int
    fonts_sha256: str
    font_file_count: int
    system_fonts_sha256: str
    system_font_file_count: int
    system_font_roots: tuple[dict[str, Any], ...]
    package_json_sha256: str | None
    package_lock_sha256: str | None
    graphics_profile: str
    graphics_output_policy: str
    dependency_complete: bool
    missing_dependencies: tuple[str, ...] = ()
    schema_version: str = VIDEO_DEPENDENCY_SCHEMA_VERSION
    renderer_mode: str = "svg"
    renderer_identity: dict[str, Any] | None = None
    renderer_identity_sha256: str | None = None

    def to_dict(self) -> dict[str, Any]:
        payload = {
            "schema_version": self.schema_version,
            "remotion_source_tree_sha256": self.remotion_source_tree_sha256,
            "remotion_config_sha256": self.remotion_config_sha256,
            "public_asset_tree_sha256": self.public_asset_tree_sha256,
            "public_asset_file_count": self.public_asset_file_count,
            "external_composition_sources_sha256": self.external_composition_sources_sha256,
            "external_composition_source_count": self.external_composition_source_count,
            "fonts_sha256": self.fonts_sha256,
            "font_file_count": self.font_file_count,
            "system_fonts_sha256": self.system_fonts_sha256,
            "system_font_file_count": self.system_font_file_count,
            "system_font_roots": [dict(item) for item in self.system_font_roots],
            "package_json_sha256": self.package_json_sha256,
            "package_lock_sha256": self.package_lock_sha256,
            "graphics_profile": self.graphics_profile,
            "graphics_output_policy": self.graphics_output_policy,
            "dependency_complete": self.dependency_complete,
            "missing_dependencies": list(self.missing_dependencies),
        }
        if self.renderer_identity is not None or self.renderer_mode != "svg":
            payload["renderer_mode"] = self.renderer_mode
            payload["renderer_identity"] = (
                dict(self.renderer_identity) if self.renderer_identity is not None else None
            )
            payload["renderer_identity_sha256"] = self.renderer_identity_sha256
        return payload


@dataclass(frozen=True)
class VideoOutputContract:
    """Output-affecting identity for one video-only StudioFilm render."""

    schema_version: str
    namespace: str
    contract_version: str
    composition: str
    production_id: str
    production_canonical_sha256: str
    timeline_sha256: str
    timeline: dict[str, Any]
    frame_count: int
    fps: int
    width: int
    height: int
    duration_seconds: float
    scale: float
    stage2_source_tree_sha256: str
    toolchain_fingerprint: str
    renderer: dict[str, Any]
    dependencies: dict[str, Any]
    render_configuration: dict[str, Any]
    graphics: dict[str, Any]
    dependency_complete: bool
    missing_dependencies: tuple[str, ...] = ()

    @property
    def key(self) -> str:
        return canonical_sha256(
            {
                "namespace": self.namespace,
                "cache_identity_version": self.contract_version,
                "schema_version": self.schema_version,
                "contract": self.to_dict(),
            }
        )

    @property
    def output_policy(self) -> str:
        requested = self.graphics.get("requested")
        if isinstance(requested, dict):
            return str(requested.get("output_policy") or "")
        return ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema_version": self.schema_version,
            "namespace": self.namespace,
            "contract_version": self.contract_version,
            "composition": self.composition,
            "production_id": self.production_id,
            "production_canonical_sha256": self.production_canonical_sha256,
            "timeline_sha256": self.timeline_sha256,
            "timeline": dict(self.timeline),
            "frame_count": self.frame_count,
            "fps": self.fps,
            "width": self.width,
            "height": self.height,
            "duration_seconds": self.duration_seconds,
            "scale": self.scale,
            "stage2_source_tree_sha256": self.stage2_source_tree_sha256,
            "toolchain_fingerprint": self.toolchain_fingerprint,
            "renderer": dict(self.renderer),
            "dependencies": dict(self.dependencies),
            "render_configuration": dict(self.render_configuration),
            "graphics": dict(self.graphics),
            "dependency_complete": self.dependency_complete,
            "missing_dependencies": list(self.missing_dependencies),
        }


def _default_system_font_roots() -> tuple[Path, ...]:
    home = Path.home()
    if sys.platform == "darwin":
        return (
            Path("/System/Library/Fonts"),
            Path("/Library/Fonts"),
            home / "Library" / "Fonts",
        )
    if os.name == "nt":
        windir = os.environ.get("WINDIR", "C:/Windows")
        return (
            Path(windir) / "Fonts",
            home / "AppData" / "Local" / "Microsoft" / "Windows" / "Fonts",
        )
    return (
        Path("/usr/share/fonts"),
        Path("/usr/local/share/fonts"),
        home / ".local" / "share" / "fonts",
        home / ".fonts",
    )


def _tree_metadata_signature(root: Path) -> str:
    entries: list[list[Any]] = []
    for current, dirnames, filenames in os.walk(root, topdown=True, followlinks=False):
        dirnames[:] = sorted(item for item in dirnames if item not in DEFAULT_EXCLUDED_TREE_DIRS)
        current_path = Path(current)
        for filename in sorted(filenames):
            candidate = current_path / filename
            relative = candidate.relative_to(root).as_posix()
            try:
                stat = candidate.lstat()
                if candidate.is_symlink():
                    entries.append([relative, "link", os.readlink(candidate)])
                else:
                    entries.append([relative, "file", stat.st_size, stat.st_mtime_ns])
            except OSError:
                entries.append([relative, "unreadable"])
    return canonical_sha256(entries)


def _system_font_tree_descriptor(
    root: Path, *, cache_enabled: bool = True
) -> tuple[dict[str, Any] | None, str | None]:
    try:
        if not root.exists():
            return {"kind": "absent", "sha256": None, "file_count": 0, "size_bytes": 0}, None
        if root.is_symlink() or not root.is_dir():
            return None, "system_font_root_unsupported"
        cache_key = (str(root), platform.node())
        metadata_sig = _tree_metadata_signature(root)
        if cache_enabled:
            cached = _SYSTEM_FONT_CACHE.get(cache_key)
            if cached is not None and cached[0] == metadata_sig:
                return dict(cached[1]), None
        tree = fingerprint_tree(root)
        descriptor = {
            "kind": "directory",
            "sha256": tree.sha256,
            "file_count": len(tree.files),
            "size_bytes": sum(item.size_bytes for item in tree.files),
        }
        if cache_enabled:
            _SYSTEM_FONT_CACHE[cache_key] = (metadata_sig, dict(descriptor))
        return descriptor, None
    except (OSError, ManifestError, ValueError) as exc:
        return None, f"system_font_root_unreadable:{type(exc).__name__}"


def fingerprint_system_fonts(
    system_font_dirs: tuple[Path, ...] | None,
) -> tuple[str, int, tuple[dict[str, Any], ...], list[str]]:
    """Fingerprint explicit host system-font roots or platform defaults.

    Explicit roots are required: a missing/unreadable root makes dependency
    coverage incomplete. Default platform roots record absence explicitly so a
    later font installation changes the identity.
    """
    missing: list[str] = []
    descriptors: list[dict[str, Any]] = []
    if system_font_dirs is None:
        candidates = _default_system_font_roots()
        required = False
    else:
        candidates = tuple(Path(item).expanduser() for item in system_font_dirs)
        required = True
    for index, root in enumerate(candidates):
        descriptor, error = _system_font_tree_descriptor(
            root, cache_enabled=not required
        )
        if error is not None:
            if required:
                missing.append(f"system_font_root_{index}:{error}")
            else:
                missing.append(f"system_font_root_{index}:{error}")
            continue
        if descriptor is not None:
            if descriptor.get("kind") == "absent" and required:
                missing.append(f"system_font_root_{index}:missing")
            descriptors.append({"label": f"system_fonts_{index}", **descriptor})
    descriptors.sort(key=lambda item: str(item["label"]))
    sha = canonical_sha256(descriptors)
    count = sum(int(item.get("file_count", 0)) for item in descriptors)
    return sha, count, tuple(descriptors), missing


def fingerprint_video_dependencies(
    *,
    entry_root: Path,
    project_root: Path | None = None,
    public_dirs: tuple[Path, ...] = (),
    external_composition_sources: tuple[Path, ...] = (),
    font_paths: tuple[Path, ...] = (),
    system_font_dirs: tuple[Path, ...] | None = None,
    package_json_sha256: str | None = None,
    package_lock_sha256: str | None = None,
    graphics_profile: str = "deterministic",
    graphics_output_policy: str = "pixel_locked",
    renderer_mode: str = "svg",
) -> VideoDependencyFingerprint:
    """Fingerprint all renderer, asset, font and package dependencies.

    Reuses the Stage 7.6.2 dependency machinery; any missing or unreadable
    required dependency keeps ``dependency_complete`` false (fail closed).
    """
    entry = Path(entry_root).expanduser().resolve()
    project = (
        Path(project_root).expanduser().resolve() if project_root is not None else entry.parent
    )
    missing: list[str] = []

    source_descriptor, source_error = fingerprint_tree_descriptor(
        entry / "src", "remotion_source_tree"
    )
    source_sha = source_descriptor["sha256"] if source_descriptor else "unknown"
    if source_error is not None:
        missing.append(source_error)

    config_sha, config_error = remotion_config_fingerprint(entry)
    if config_error is not None:
        missing.append(config_error)

    public_candidates: list[tuple[str, Path]] = []
    entry_public = entry / "public"
    if entry_public.exists():
        public_candidates.append(("entry_public", entry_public))
    project_public = project / "remotion_public"
    if project_public.exists():
        public_candidates.append(("project_remotion_public", project_public))
    for index, configured in enumerate(public_dirs):
        path = Path(configured).expanduser()
        if not path.is_absolute():
            path = entry / path
        public_candidates.append((f"configured_public_{index}", path))
    public_descriptors: list[dict[str, Any]] = []
    for label, path in public_candidates:
        descriptor, error = fingerprint_tree_descriptor(path, label)
        if error is not None:
            missing.append(error)
        elif descriptor is not None:
            public_descriptors.append(descriptor)
    public_descriptors.sort(key=lambda item: str(item["label"]))
    public_sha = canonical_sha256(public_descriptors)
    public_count = sum(int(item.get("file_count", 0)) for item in public_descriptors)

    external_descriptors: list[dict[str, Any]] = []
    for index, configured in enumerate(external_composition_sources):
        path = Path(configured).expanduser()
        if not path.is_absolute():
            path = entry / path
        label = f"external_{index}:{path.name}"
        descriptor, error = fingerprint_tree_descriptor(path, label)
        if error is not None:
            missing.append(error)
        elif descriptor is not None:
            external_descriptors.append(descriptor)
    external_descriptors.sort(key=lambda item: str(item["label"]))
    external_sha = canonical_sha256(external_descriptors)
    external_count = sum(int(item.get("file_count", 0)) for item in external_descriptors)

    explicit_fonts: list[Path] = []
    for configured in font_paths:
        path = Path(configured).expanduser()
        if not path.is_absolute():
            path = entry / path
        explicit_fonts.append(path)
    font_roots: list[tuple[str, Path]] = [("source", entry / "src")]
    for label, path in public_candidates:
        if path.exists() and path.is_dir():
            font_roots.append((label, path))
    fonts, font_count, font_missing = scan_fonts(tuple(font_roots), tuple(explicit_fonts))
    missing.extend(font_missing)
    fonts_sha = canonical_sha256(list(fonts))

    resolved_system_fonts: tuple[Path, ...] | None = None
    if system_font_dirs is not None:
        resolved_list: list[Path] = []
        for configured in system_font_dirs:
            candidate = Path(configured).expanduser()
            if not candidate.is_absolute():
                candidate = entry / candidate
            resolved_list.append(candidate.resolve())
        resolved_system_fonts = tuple(resolved_list)
    system_sha, system_count, system_roots, system_missing = fingerprint_system_fonts(
        resolved_system_fonts
    )
    missing.extend(system_missing)

    if package_json_sha256 is None:
        package_json = entry / "package.json"
        if package_json.is_file():
            try:
                package_json_sha256 = fingerprint_file(package_json).sha256
            except (OSError, ValueError):
                missing.append("package_json_unreadable")
        else:
            missing.append("package_json_missing")
    if package_lock_sha256 is None:
        lock_candidates = [
            entry / "package-lock.json",
            entry / "npm-shrinkwrap.json",
        ]
        node_modules = entry / "node_modules"
        try:
            if node_modules.exists():
                lock_candidates.append(node_modules.resolve().parent / "package-lock.json")
        except OSError:
            missing.append("package_lock_unreadable")
        for candidate in lock_candidates:
            if candidate.is_file():
                try:
                    package_lock_sha256 = fingerprint_file(candidate).sha256
                except (OSError, ValueError):
                    missing.append("package_lock_unreadable")
                break
        if package_lock_sha256 is None:
            missing.append("package_lock_missing")

    from .renderer_policy import renderer_identity_sha256, renderer_source_identity

    renderer_identity = renderer_source_identity(
        entry,
        mode=renderer_mode,
        graphics_profile=graphics_profile,
        graphics_output_policy=graphics_output_policy,
    )
    if renderer_mode != "svg" and not renderer_identity.get("complete"):
        missing.append("renderer_source_incomplete")
    renderer_sha = renderer_identity_sha256(renderer_identity)
    missing_unique = tuple(sorted(set(missing)))
    return VideoDependencyFingerprint(
        remotion_source_tree_sha256=source_sha,
        remotion_config_sha256=config_sha,
        public_asset_tree_sha256=public_sha,
        public_asset_file_count=public_count,
        external_composition_sources_sha256=external_sha,
        external_composition_source_count=external_count,
        fonts_sha256=fonts_sha,
        font_file_count=font_count,
        system_fonts_sha256=system_sha,
        system_font_file_count=system_count,
        system_font_roots=system_roots,
        package_json_sha256=package_json_sha256,
        package_lock_sha256=package_lock_sha256,
        graphics_profile=graphics_profile,
        graphics_output_policy=graphics_output_policy,
        dependency_complete=not missing_unique,
        missing_dependencies=missing_unique,
        schema_version=VIDEO_DEPENDENCY_SCHEMA_VERSION,
        renderer_mode=renderer_mode,
        renderer_identity=renderer_identity,
        renderer_identity_sha256=renderer_sha,
    )


def normalize_graphics_contract(report: dict[str, Any]) -> dict[str, Any]:
    """Extract stable, output-relevant graphics evidence from a probe report."""
    requested_raw = report.get("requested")
    requested = requested_raw if isinstance(requested_raw, dict) else {}
    selected_raw = report.get("selected")
    selected = selected_raw if isinstance(selected_raw, dict) else {}
    webgl_raw = selected.get("webgl")
    webgl = webgl_raw if isinstance(webgl_raw, dict) else {}
    env_raw = selected.get("env")
    env = (
        {str(key): str(value) for key, value in sorted(env_raw.items())}
        if isinstance(env_raw, dict)
        else {}
    )
    flags_raw = selected.get("glFlagTokens")
    flags = sorted(str(item) for item in flags_raw) if isinstance(flags_raw, list) else []
    hardware_probe_raw = report.get("hardwareProbe")
    hardware_probe = (
        hardware_probe_raw if isinstance(hardware_probe_raw, dict) else {}
    )
    return {
        "schema_version": str(report.get("schemaVersion") or "1.0"),
        "requested": {
            "profile": str(requested.get("profile") or ""),
            "output_policy": str(requested.get("outputPolicy") or ""),
        },
        "resolved_profile": str(report.get("resolvedProfile") or ""),
        "selected": {
            "backend": str(selected.get("backend") or ""),
            "kind": str(selected.get("kind") or ""),
            "hardware_accelerated": bool(selected.get("hardwareAccelerated")),
            "hardware_encoding": bool(selected.get("hardwareEncoding")),
            "hardware_acceleration": str(selected.get("hardwareAcceleration") or ""),
            "gl": selected.get("gl"),
            "env": env,
            "candidate": selected.get("candidate"),
            "vendor": selected.get("vendor"),
            "gl_renderer": selected.get("glRenderer"),
            "display_type": selected.get("displayType"),
            "gl_implementation_parts": selected.get("glImplementationParts"),
            "gl_flag_tokens": flags,
            "webgl": {
                "webgl": bool(webgl.get("webgl")),
                "is_webgl2": bool(webgl.get("isWebGL2")),
                "renderer": webgl.get("renderer"),
                "unmasked_vendor": webgl.get("unmaskedVendor"),
                "unmasked_renderer": webgl.get("unmaskedRenderer"),
            },
        },
        "fallback_reason": report.get("fallbackReason"),
        "hardware_probe": {
            "available": bool(hardware_probe.get("available")),
            "selected_candidate": hardware_probe.get("selectedCandidate"),
            "vendor": hardware_probe.get("vendor"),
            "gl_renderer": hardware_probe.get("glRenderer"),
        },
    }


def video_render_configuration(settings: RenderSettings) -> dict[str, Any]:
    """Output-affecting render configuration derived from the active command."""
    payload: dict[str, Any] = {
        "composition_id": "StudioFilm",
        "requested_codec": settings.codec,
        "command_codec": "h264",
        "crf": int(settings.crf),
        "preset": settings.preset,
        "image_format": "png",
        "color_settings": {
            "pixel_format": "remotion-default",
            "color_space": "remotion-default",
        },
        "muted": True,
        "scale": 1.0,
        "overwrite": True,
        "hardware_acceleration": "disable",
    }
    if settings.renderer_mode != "svg":
        payload["renderer_mode"] = settings.renderer_mode
    return payload


def build_video_output_contract(
    *,
    plan: ProductionPlan,
    caps: CapabilityReport,
    request: ProductionRequest,
    render_settings: RenderSettings,
    graphics_report: dict[str, Any],
    dependencies: VideoDependencyFingerprint | None = None,
) -> VideoOutputContract:
    """Build the additive versioned video output contract for a render."""
    entry_root = (
        Path(render_settings.remotion_entry_root).expanduser().resolve()
        if render_settings.remotion_entry_root is not None
        else None
    )
    project_root = (
        Path(request.project_root).expanduser().resolve()
        if request.project_root is not None
        else None
    )
    missing: list[str] = []
    if entry_root is None or not entry_root.is_dir():
        missing.append("remotion_entry_root_missing")
        deps = dependencies or VideoDependencyFingerprint(
            remotion_source_tree_sha256="unknown",
            remotion_config_sha256=None,
            public_asset_tree_sha256=canonical_sha256([]),
            public_asset_file_count=0,
            external_composition_sources_sha256=canonical_sha256([]),
            external_composition_source_count=0,
            fonts_sha256=canonical_sha256([]),
            font_file_count=0,
            system_fonts_sha256=canonical_sha256([]),
            system_font_file_count=0,
            system_font_roots=(),
            package_json_sha256=None,
            package_lock_sha256=None,
            graphics_profile=render_settings.graphics.profile,
            graphics_output_policy=render_settings.graphics.output_policy,
            dependency_complete=False,
            missing_dependencies=tuple(missing),
        )
    else:
        deps = dependencies or fingerprint_video_dependencies(
            entry_root=entry_root,
            project_root=project_root,
            public_dirs=render_settings.public_dirs,
            external_composition_sources=render_settings.external_composition_sources,
            font_paths=render_settings.font_paths,
            system_font_dirs=render_settings.system_font_dirs,
            package_json_sha256=None,
            package_lock_sha256=None,
            graphics_profile=render_settings.graphics.profile,
            graphics_output_policy=render_settings.graphics.output_policy,
            renderer_mode=render_settings.renderer_mode,
        )
    if not deps.dependency_complete:
        missing.extend(deps.missing_dependencies)
    if render_settings.serve_url:
        missing.append("explicit_serve_url_unverified")
    if not isinstance(graphics_report.get("selected"), dict):
        missing.append("graphics_backend_evidence_missing")

    # Dependencies must also match the active graphics settings.
    deps_dict = deps.to_dict()
    if (
        deps_dict.get("graphics_profile") != render_settings.graphics.profile
        or deps_dict.get("graphics_output_policy") != render_settings.graphics.output_policy
    ):
        missing.append("dependency_graphics_settings_mismatch")
        deps_dict["graphics_profile"] = render_settings.graphics.profile
        deps_dict["graphics_output_policy"] = render_settings.graphics.output_policy
    if render_settings.renderer_mode != "svg":
        deps_dict["renderer_mode"] = render_settings.renderer_mode
    if (
        deps_dict.get("renderer_mode", "svg") != render_settings.renderer_mode
    ):
        missing.append("dependency_renderer_mode_mismatch")
        deps_dict["renderer_mode"] = render_settings.renderer_mode

    missing_unique = tuple(sorted(set(missing)))
    if missing_unique:
        deps_dict["dependency_complete"] = False
        deps_dict["missing_dependencies"] = sorted(
            set(list(deps_dict.get("missing_dependencies", [])) + list(missing_unique))
        )

    timeline = dict(plan.timeline)
    timeline_sha = canonical_sha256(timeline)
    frame_count = int(timeline.get("durationInFrames") or 0)
    fps = int(timeline.get("fps") or 0)
    width = int(timeline.get("width") or 0)
    height = int(timeline.get("height") or 0)
    duration_seconds = float(
        timeline.get("duration_seconds")
        or (float(frame_count) / float(fps) if fps else 0.0)
    )
    render_config = video_render_configuration(render_settings)
    graphics = normalize_graphics_contract(graphics_report)

    return VideoOutputContract(
        schema_version=VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION,
        namespace=VIDEO_CACHE_NAMESPACE,
        contract_version=VIDEO_CACHE_IDENTITY_VERSION,
        composition="StudioFilm",
        production_id=plan.project_id,
        production_canonical_sha256=plan.production_canonical_sha256,
        timeline_sha256=timeline_sha,
        timeline=timeline,
        frame_count=frame_count,
        fps=fps,
        width=width,
        height=height,
        duration_seconds=duration_seconds,
        scale=float(render_config["scale"]),
        stage2_source_tree_sha256=plan.stage2_source_tree_sha256,
        toolchain_fingerprint=plan.toolchain_fingerprint,
        renderer={
            "node_version": caps.node_version,
            "remotion_version": caps.remotion_version,
            "remotion_cli_version": caps.remotion_cli_version,
            "toolchain_fingerprint": caps.toolchain_fingerprint,
            "audio_validation_toolchain": (
                caps.audio_toolchain.get("fingerprint")
                if isinstance(caps.audio_toolchain, dict)
                else None
            ),
        },
        dependencies=deps_dict,
        render_configuration=render_config,
        graphics=graphics,
        dependency_complete=not missing_unique,
        missing_dependencies=missing_unique,
    )


def video_output_contract_key(contract: VideoOutputContract | dict[str, Any]) -> str:
    payload = contract.to_dict() if isinstance(contract, VideoOutputContract) else contract
    return canonical_sha256(
        {
            "namespace": VIDEO_CACHE_NAMESPACE,
            "cache_identity_version": VIDEO_CACHE_IDENTITY_VERSION,
            "schema_version": VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION,
            "contract": payload,
        }
    )


def _diff_reasons(stored: dict[str, Any], expected: dict[str, Any]) -> list[str]:
    reasons: list[str] = []
    detail_map = [
        ("production_canonical_sha256", "visual_content_changed"),
        ("timeline_sha256", "timeline_changed"),
        ("frame_count", "timeline_changed"),
        ("fps", "timeline_changed"),
        ("width", "resolution_changed"),
        ("height", "resolution_changed"),
        ("duration_seconds", "timeline_changed"),
        ("scale", "scale_changed"),
        ("stage2_source_tree_sha256", "source_changed"),
        ("toolchain_fingerprint", "toolchain_changed"),
        ("renderer", "toolchain_changed"),
        ("render_configuration", "encoder_or_render_configuration_changed"),
        ("graphics", "graphics_backend_mismatch"),
        ("composition", "composition_changed"),
        ("production_id", "visual_content_changed"),
    ]
    for key, label in detail_map:
        if stored.get(key) != expected.get(key):
            if key == "graphics":
                stored_graphics = stored.get(key)
                expected_graphics = expected.get(key)
                if isinstance(stored_graphics, dict) and isinstance(expected_graphics, dict):
                    stored_requested = stored_graphics.get("requested") or {}
                    expected_requested = expected_graphics.get("requested") or {}
                    if isinstance(stored_requested, dict) and isinstance(
                        expected_requested, dict
                    ):
                        sp = stored_requested.get("output_policy")
                        ep = expected_requested.get("output_policy")
                        if sp != ep:
                            if ep == "pixel_locked" and sp == "draft":
                                label = "draft_output_cannot_satisfy_pixel_locked"
                            else:
                                label = "graphics_output_policy_mismatch"
                            reasons.append(label)
                            continue
                    stored_selected = stored_graphics.get("selected") or {}
                    expected_selected = expected_graphics.get("selected") or {}
                    if (
                        isinstance(stored_selected, dict)
                        and isinstance(expected_selected, dict)
                        and stored_selected != expected_selected
                    ):
                        reasons.append("graphics_backend_mismatch")
                        continue
                    if stored_graphics.get("requested") != expected_graphics.get("requested"):
                        reasons.append("graphics_profile_mismatch")
                        continue
            reasons.append(label)
    stored_deps = stored.get("dependencies")
    expected_deps = expected.get("dependencies")
    if isinstance(stored_deps, dict) and isinstance(expected_deps, dict):
        for dep_key, label in (
            ("remotion_source_tree_sha256", "source_changed"),
            ("remotion_config_sha256", "config_changed"),
            ("public_asset_tree_sha256", "public_asset_changed"),
            ("external_composition_sources_sha256", "external_source_changed"),
            ("fonts_sha256", "font_changed"),
            ("system_fonts_sha256", "system_font_changed"),
            ("package_json_sha256", "package_changed"),
            ("package_lock_sha256", "package_changed"),
            ("dependency_complete", "dependency_incomplete"),
            ("renderer_mode", "renderer_mode_changed"),
            ("renderer_identity_sha256", "renderer_source_changed"),
        ):
            if stored_deps.get(dep_key, "svg" if dep_key == "renderer_mode" else None) != expected_deps.get(dep_key, "svg" if dep_key == "renderer_mode" else None):
                if dep_key == "renderer_mode" and stored_deps.get("renderer_mode") is None and expected_deps.get("renderer_mode") is None:
                    continue
                reasons.append(label)
        if stored_deps.get("missing_dependencies") != expected_deps.get(
            "missing_dependencies"
        ):
            reasons.append("dependency_incomplete")
    return sorted(set(reasons))


def validate_video_contract_compatibility(
    stored: VideoOutputContract | dict[str, Any],
    expected: VideoOutputContract | dict[str, Any],
) -> list[str]:
    """Return human-readable invalidation reasons; empty means compatible."""
    stored_dict = stored.to_dict() if isinstance(stored, VideoOutputContract) else stored
    expected_dict = expected.to_dict() if isinstance(expected, VideoOutputContract) else expected
    reasons: list[str] = []
    if stored_dict.get("namespace") != VIDEO_CACHE_NAMESPACE:
        reasons.append("contract_namespace_mismatch")
    if stored_dict.get("schema_version") != VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION:
        reasons.append("contract_schema_mismatch")
    if stored_dict.get("contract_version") != VIDEO_CACHE_IDENTITY_VERSION:
        reasons.append("contract_version_mismatch")
    if not expected_dict.get("dependency_complete", False):
        reasons.append("dependency_incomplete")
        for item in expected_dict.get("missing_dependencies", []) or []:
            reasons.append(f"missing_dependency:{item}")
    if not stored_dict.get("dependency_complete", False):
        reasons.append("stored_dependency_incomplete")
    reasons.extend(_diff_reasons(stored_dict, expected_dict))

    # Explicit pixel-lock guarantees independent of key equality.
    expected_graphics = expected_dict.get("graphics")
    stored_graphics = stored_dict.get("graphics")
    if isinstance(expected_graphics, dict) and isinstance(stored_graphics, dict):
        expected_requested = expected_graphics.get("requested") or {}
        stored_requested = stored_graphics.get("requested") or {}
        expected_policy = (
            expected_requested.get("output_policy")
            if isinstance(expected_requested, dict)
            else None
        )
        stored_policy = (
            stored_requested.get("output_policy")
            if isinstance(stored_requested, dict)
            else None
        )
        selected = stored_graphics.get("selected") or {}
        if not isinstance(selected, dict):
            selected = {}
        if expected_policy == "pixel_locked":
            if stored_policy == "draft":
                reasons.append("draft_output_cannot_satisfy_pixel_locked")
            if selected.get("kind") != "software":
                reasons.append("non_software_backend_cannot_satisfy_pixel_locked")
            if bool(selected.get("hardware_accelerated")):
                reasons.append("hardware_output_cannot_satisfy_pixel_locked")
            if bool(selected.get("hardware_encoding")):
                reasons.append("hardware_encoding_cannot_satisfy_pixel_locked")
        if stored_policy != expected_policy:
            reasons.append("graphics_output_policy_mismatch")
    return sorted(set(reasons))
