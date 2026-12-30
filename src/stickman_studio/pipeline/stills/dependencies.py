"""Conservative dependency fingerprinting for the versioned Stage 3 still cache."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from ..manifest import (
    DEFAULT_EXCLUDED_TREE_DIRS,
    ManifestError,
    canonical_sha256,
    fingerprint_file,
    fingerprint_tree,
)
from .models import STILL_DEPENDENCY_SCHEMA_VERSION, StillDependencyFingerprint, StillsConfig

FONT_EXTENSIONS = frozenset({".ttf", ".otf", ".woff", ".woff2", ".eot", ".ttc"})
_DEFAULT_PUBLIC_ROOT_NAMES = ("public",)


def _safe_label(root: Path, path: Path) -> str:
    try:
        return path.resolve().relative_to(root.resolve()).as_posix()
    except ValueError:
        return path.name


def _fingerprint_tree_descriptor(
    path: Path, label: str
) -> tuple[dict[str, Any] | None, str | None]:
    try:
        if not path.exists():
            return None, f"{label}_missing"
        if path.is_file():
            fingerprint = fingerprint_file(path)
            return {
                "label": label,
                "kind": "file",
                "sha256": fingerprint.sha256,
                "size_bytes": fingerprint.size_bytes,
                "file_count": 1,
            }, None
        if not path.is_dir():
            return None, f"{label}_unsupported"
        tree = fingerprint_tree(path)
        return {
            "label": label,
            "kind": "directory",
            "sha256": tree.sha256,
            "size_bytes": sum(item.size_bytes for item in tree.files),
            "file_count": len(tree.files) + len(tree.symlinks),
        }, None
    except (OSError, ManifestError, ValueError) as exc:
        return None, f"{label}_unreadable:{type(exc).__name__}"


def _scan_fonts(
    roots: tuple[tuple[str, Path], ...], explicit_font_paths: tuple[Path, ...]
) -> tuple[tuple[dict[str, Any], ...], int, list[str]]:
    missing: list[str] = []
    entries: list[dict[str, Any]] = []
    seen: set[str] = set()
    for label, root in roots:
        if not root.exists() or not root.is_dir():
            continue
        try:
            for current, dirnames, filenames in os.walk(
                root, topdown=True, followlinks=False
            ):
                current_path = Path(current)
                dirnames[:] = sorted(
                    name
                    for name in dirnames
                    if name not in DEFAULT_EXCLUDED_TREE_DIRS
                )
                for filename in sorted(filenames):
                    candidate = current_path / filename
                    if candidate.suffix.lower() not in FONT_EXTENSIONS:
                        continue
                    if candidate.is_symlink() or not candidate.is_file():
                        missing.append(f"font_entry_unsupported:{label}")
                        continue
                    try:
                        fingerprint = fingerprint_file(candidate)
                    except (OSError, ValueError):
                        missing.append(f"font_unreadable:{label}")
                        continue
                    key = f"{label}:{_safe_label(root, candidate)}"
                    if key in seen:
                        continue
                    seen.add(key)
                    entries.append(
                        {
                            "label": key,
                            "sha256": fingerprint.sha256,
                            "size_bytes": fingerprint.size_bytes,
                        }
                    )
        except OSError:
            missing.append(f"font_scan_failed:{label}")
    for index, font_path in enumerate(explicit_font_paths):
        path = Path(font_path).expanduser()
        if not path.is_absolute():
            # Caller-provided relative paths are resolved against the entry root by config.
            pass
        if not path.exists():
            missing.append(f"font_path_missing:{index}")
            continue
        try:
            if path.is_dir():
                tree = fingerprint_tree(path)
                for item in tree.files:
                    if Path(item.path).suffix.lower() in FONT_EXTENSIONS:
                        entries.append(
                            {
                                "label": f"explicit:{index}:{item.path}",
                                "sha256": item.sha256,
                                "size_bytes": item.size_bytes,
                            }
                        )
            elif path.is_file():
                fingerprint = fingerprint_file(path)
                entries.append(
                    {
                        "label": f"explicit:{index}:{path.name}",
                        "sha256": fingerprint.sha256,
                        "size_bytes": fingerprint.size_bytes,
                    }
                )
            else:
                missing.append(f"font_path_unsupported:{index}")
        except (OSError, ManifestError, ValueError):
            missing.append(f"font_path_unreadable:{index}")
        # Explicit font files are already covered by tree fingerprints below.
    entries.sort(key=lambda item: (str(item["label"]), str(item["sha256"])))
    return tuple(entries), len(entries), missing


def _remotion_config_fingerprint(entry_root: Path) -> tuple[str | None, str | None]:
    for name in ("remotion.config.ts", "remotion.config.js"):
        candidate = entry_root / name
        if candidate.is_file():
            try:
                return fingerprint_file(candidate).sha256, None
            except (OSError, ValueError):
                return None, f"remotion_config_unreadable:{name}"
    return None, None


def fingerprint_still_dependencies(
    config: StillsConfig,
    *,
    project_root: Path | None = None,
    package_json_sha256: str | None = None,
    package_lock_sha256: str | None = None,
) -> StillDependencyFingerprint:
    """Fingerprint every dependency that can affect a rendered still.

    Any missing/unreadable required dependency keeps ``dependency_complete``
    false so the caller fails closed and disables cache reuse for the request.
    """
    entry_root = Path(config.remotion_entry_root).expanduser().resolve()
    root = (
        Path(project_root).expanduser().resolve()
        if project_root is not None
        else entry_root.parent
    )
    missing: list[str] = []

    source_root = entry_root / "src"
    source_descriptor, source_error = _fingerprint_tree_descriptor(
        source_root, "remotion_source_tree"
    )
    source_sha = source_descriptor["sha256"] if source_descriptor else "unknown"
    if source_error is not None:
        missing.append(source_error)

    config_sha, config_error = _remotion_config_fingerprint(entry_root)
    if config_error is not None:
        missing.append(config_error)

    public_candidates: list[tuple[str, Path]] = []
    for name in _DEFAULT_PUBLIC_ROOT_NAMES:
        candidate = entry_root / name
        if candidate.exists():
            public_candidates.append((f"entry_{name}", candidate))
    project_public = root / "remotion_public"
    if project_public.exists():
        public_candidates.append(("project_remotion_public", project_public))
    for index, configured in enumerate(config.public_dirs):
        path = Path(configured).expanduser()
        if not path.is_absolute():
            path = entry_root / path
        public_candidates.append((f"configured_public_{index}", path))
    public_descriptors: list[dict[str, Any]] = []
    for label, path in public_candidates:
        descriptor, error = _fingerprint_tree_descriptor(path, label)
        if error is not None:
            missing.append(error)
        elif descriptor is not None:
            public_descriptors.append(descriptor)
    public_descriptors.sort(key=lambda item: str(item["label"]))
    public_sha = canonical_sha256(public_descriptors)
    public_count = sum(int(item.get("file_count", 0)) for item in public_descriptors)

    external_descriptors: list[dict[str, Any]] = []
    for index, configured in enumerate(config.external_composition_sources):
        path = Path(configured).expanduser()
        if not path.is_absolute():
            path = entry_root / path
        label = f"external_{index}:{path.name}"
        descriptor, error = _fingerprint_tree_descriptor(path, label)
        if error is not None:
            missing.append(error)
        elif descriptor is not None:
            external_descriptors.append(descriptor)
    external_descriptors.sort(key=lambda item: str(item["label"]))
    external_sha = canonical_sha256(external_descriptors)
    external_count = sum(int(item.get("file_count", 0)) for item in external_descriptors)

    explicit_fonts: list[Path] = []
    for configured in config.font_paths:
        path = Path(configured).expanduser()
        if not path.is_absolute():
            path = entry_root / path
        explicit_fonts.append(path)
    font_roots: list[tuple[str, Path]] = [("source", source_root)]
    for label, path in public_candidates:
        if path.exists() and path.is_dir():
            font_roots.append((label, path))
    fonts, font_count, font_missing = _scan_fonts(
        tuple(font_roots), tuple(explicit_fonts)
    )
    missing.extend(font_missing)
    fonts_sha = canonical_sha256(list(fonts))

    if package_json_sha256 is None:
        missing.append("package_json_sha256_missing")
    if package_lock_sha256 is None:
        missing.append("package_lock_sha256_missing")

    # Reuse the Stage 7.6.4A explicit system-font coverage.
    from ..production.video_contract import fingerprint_system_fonts

    resolved_system_fonts: tuple[Path, ...] | None = None
    if config.system_font_dirs is not None:
        resolved_list: list[Path] = []
        for configured in config.system_font_dirs:
            candidate = Path(configured).expanduser()
            if not candidate.is_absolute():
                candidate = entry_root / candidate
            resolved_list.append(candidate.resolve())
        resolved_system_fonts = tuple(resolved_list)
    system_sha, system_count, system_roots, system_missing = fingerprint_system_fonts(
        resolved_system_fonts
    )
    missing.extend(system_missing)

    from ..production.renderer_policy import renderer_identity_sha256, renderer_source_identity

    renderer_identity = renderer_source_identity(
        entry_root,
        mode=config.renderer_mode,
        graphics_profile=config.graphics_profile,
        graphics_output_policy=config.graphics_output_policy,
    )
    if config.renderer_mode != "svg" and not renderer_identity.get("complete"):
        missing.append("renderer_source_incomplete")
    renderer_sha = renderer_identity_sha256(renderer_identity)
    missing_unique = tuple(sorted(set(missing)))
    complete = not missing_unique
    return StillDependencyFingerprint(
        remotion_source_tree_sha256=source_sha,
        remotion_config_sha256=config_sha,
        public_asset_tree_sha256=public_sha,
        public_asset_file_count=public_count,
        external_composition_sources_sha256=external_sha,
        external_composition_source_count=external_count,
        fonts_sha256=fonts_sha,
        font_file_count=font_count,
        package_json_sha256=package_json_sha256,
        package_lock_sha256=package_lock_sha256,
        graphics_profile=config.graphics_profile,
        graphics_output_policy=config.graphics_output_policy,
        dependency_complete=complete,
        missing_dependencies=missing_unique,
        schema_version=STILL_DEPENDENCY_SCHEMA_VERSION,
        system_fonts_sha256=system_sha,
        system_font_file_count=system_count,
        system_font_roots=system_roots,
        renderer_mode=config.renderer_mode,
        renderer_identity=renderer_identity,
        renderer_identity_sha256=renderer_sha,
    )


# Public aliases shared with the Stage 7.6.4A video output contract so both
# cache identities reuse the exact same conservative dependency machinery.
fingerprint_tree_descriptor = _fingerprint_tree_descriptor
remotion_config_fingerprint = _remotion_config_fingerprint
scan_fonts = _scan_fonts
