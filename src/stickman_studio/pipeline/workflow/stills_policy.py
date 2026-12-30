"""Read-only Stage 3 batch-path eligibility and lightweight preflight checks."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any, Iterable

from ..stills.batch_renderer import DEFAULT_BATCH_HELPER
from ..stills.models import StillSelection
from ..stills.planner import (
    StillsPlanError,
    build_production_timeline,
    resolve_targets,
)

BATCH_EQUIVALENCE_FILENAME = "STAGE3_BATCH_STILLS_EQUIVALENCE.json"
EDUCATIONAL_TEMPLATE_PREFIX = "educational-"
MODULE_EXTENSIONS = frozenset(
    {".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts"}
)
SCAN_PRUNED_DIRS = frozenset(
    {".git", "node_modules", "dist", "build", ".cache", "__pycache__", ".venv", "venv"}
)



# Implementation files whose behaviour determines whether the batch still path
# is equivalent to the per-job path. Changes elsewhere (docs, unrelated
# productions, other subjects' assets) do not invalidate existing evidence.
_BATCH_IMPLEMENTATION_FILES = (
    "remotion-entry/scripts/batch-stills.cjs",
    "remotion-entry/scripts/graphics-backend.cjs",
    "remotion-entry/src/educational/register.tsx",
    "remotion-entry/src/educational/Captions.tsx",
    "remotion-entry/src/educational/contact.ts",
    "remotion-entry/src/educational/gears.ts",
    "remotion-entry/src/educational/state.ts",
    "remotion-entry/src/educational/watchMechanics.ts",
    "remotion-entry/src/educational/MechanicalWatch.tsx",
    "remotion-entry/src/educational/GearsFilm.tsx",
    "remotion-entry/src/educational/WindowGauge.tsx",
    "remotion-entry/src/educational/Workbench.tsx",
    "remotion-entry/src/educational/WatchGPU.tsx",
)
_BATCH_IMPLEMENTATION_TREES = (
    "remotion-entry/src/studio",
    "remotion-entry/src/educational/webgl",
)
_BATCH_EVIDENCE_SCHEMA_VERSION = "2.0"


def batch_implementation_fingerprint(repo_root: Path) -> str:
    """Deterministic fingerprint of the rendering implementation for evidence."""
    root = Path(repo_root).resolve()
    entries: list[tuple[str, str]] = []
    seen: set[str] = set()

    def add_file(path: Path, label: str) -> None:
        if label in seen or not path.is_file():
            return
        seen.add(label)
        entries.append((label, hashlib.sha256(path.read_bytes()).hexdigest()))

    for relative in _BATCH_IMPLEMENTATION_FILES:
        add_file(root / relative, relative)
    for relative in _BATCH_IMPLEMENTATION_TREES:
        tree = root / relative
        if not tree.is_dir():
            continue
        for directory, dirnames, filenames in _walk_files(tree):
            dirnames[:] = sorted(dirnames)
            for filename in sorted(filenames):
                path = directory / filename
                if path.suffix.lower() not in MODULE_EXTENSIONS:
                    continue
                label = path.relative_to(root).as_posix()
                add_file(path, label)
    digest = hashlib.sha256()
    for label, file_hash in sorted(entries):
        digest.update(label.encode("utf-8"))
        digest.update(b"\0")
        digest.update(file_hash.encode("ascii"))
        digest.update(b"\n")
    return digest.hexdigest()

def _read_json(path: Path) -> dict[str, Any] | None:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    return raw if isinstance(raw, dict) else None


def load_verified_batch_entries(repo_root: Path) -> list[dict[str, Any]]:
    path = Path(repo_root) / "docs" / BATCH_EQUIVALENCE_FILENAME
    payload = _read_json(path)
    if payload is None:
        return []
    raw_entries = payload.get("verified")
    if not isinstance(raw_entries, list):
        return []
    entries: list[dict[str, Any]] = []
    for entry in raw_entries:
        if not isinstance(entry, dict):
            continue
        frames_compared = entry.get("frames_compared")
        mismatches = entry.get("sha256_mismatches")
        hashes = entry.get("frame_sha256")
        if (
            entry.get("status") == "verified"
            and isinstance(entry.get("template"), str)
            and entry["template"].startswith(EDUCATIONAL_TEMPLATE_PREFIX)
            and isinstance(entry.get("composition"), str)
            and isinstance(frames_compared, int)
            and not isinstance(frames_compared, bool)
            and frames_compared >= 2
            and mismatches == 0
            and isinstance(hashes, dict)
            and len(hashes) >= frames_compared
        ):
            entries.append(entry)
    return entries


def _batch_equivalence_verified(
    repo_root: Path,
    *,
    templates: set[str],
    composition: str,
    renderer_mode: str = "svg",
) -> bool:
    if not templates:
        return False
    entries = load_verified_batch_entries(repo_root)
    fingerprint = batch_implementation_fingerprint(repo_root)
    verified_templates = {
        entry["template"]
        for entry in entries
        if entry.get("composition") == composition
        and entry.get("renderer") == renderer_mode
        and entry.get("implementation_fingerprint") == fingerprint
    }
    return templates.issubset(verified_templates)


def resolve_batch_stills_decision(
    *,
    args: Any,
    layout: Any,
    selection: dict[str, Any],
) -> dict[str, Any]:
    """Decide whether the workflow should enable the existing batch still path.

    Explicit ``--batch-stills`` keeps its existing opt-in behaviour. Otherwise
    auto-preference is limited to verified, multi-frame educational review runs
    with a verified composition and an available batch helper. It falls back to
    the standard per-job path without raising when those conditions are absent.
    """
    if bool(getattr(args, "batch_stills", False)):
        return {
            "enabled": True,
            "mode": "explicit",
            "reason": "explicit_batch_stills_flag",
        }
    if bool(getattr(args, "no_batch_stills", False)):
        return {
            "enabled": False,
            "mode": "default",
            "reason": "disabled_by_no_batch_stills_flag",
        }
    payload = layout.identity.payload if isinstance(layout.identity.payload, dict) else None
    if not payload and layout.identity.studio_path is not None:
        payload = _read_json(Path(layout.identity.studio_path))
    if not payload:
        return {
            "enabled": False,
            "mode": "default",
            "reason": "production_payload_unavailable",
        }
    try:
        timeline = build_production_timeline(payload)
        targets = resolve_targets(
            timeline,
            StillSelection(
                shot_ids=tuple(selection["shot_ids"]) if selection.get("shot_ids") else None,
                positions=tuple(selection["positions"]) if selection.get("positions") else None,
                frames=tuple(selection["frames"]) if selection.get("frames") else None,
            ),
        )
    except (StillsPlanError, KeyError, TypeError, ValueError):
        return {
            "enabled": False,
            "mode": "default",
            "reason": "selection_not_resolvable",
        }
    if len(targets) <= 1:
        return {
            "enabled": False,
            "mode": "default",
            "reason": "single_frame_selection",
            "resolved_frames": len(targets),
        }
    templates = {target.template_id for target in targets}
    if not all(template.startswith(EDUCATIONAL_TEMPLATE_PREFIX) for template in templates):
        return {
            "enabled": False,
            "mode": "default",
            "reason": "non_educational_selection",
            "resolved_frames": len(targets),
        }
    composition = str(getattr(args, "composition", "StudioPreview") or "StudioPreview")
    from ..production.renderer_policy import resolve_renderer

    renderer = resolve_renderer(payload)
    renderer_mode = renderer.mode
    fingerprint = batch_implementation_fingerprint(Path(layout.repo_root))
    if not _batch_equivalence_verified(
        Path(layout.repo_root),
        templates=templates,
        composition=composition,
        renderer_mode=renderer_mode,
    ):
        return {
            "enabled": False,
            "mode": "default",
            "reason": "batch_equivalence_not_verified",
            "resolved_frames": len(targets),
            "templates": sorted(templates),
            "composition": composition,
            "renderer": renderer_mode,
            "implementation_fingerprint": fingerprint,
        }
    entry_root = Path(
        getattr(args, "remotion_entry_root", None) or (layout.repo_root / "remotion-entry")
    ).expanduser().resolve()
    helper = getattr(args, "batch_helper_script", None)
    helper_path = (
        Path(helper).expanduser().resolve() if helper is not None else DEFAULT_BATCH_HELPER.resolve()
    )
    if not helper_path.is_file() or not entry_root.is_dir():
        return {
            "enabled": False,
            "mode": "default",
            "reason": "batch_helper_unavailable_fallback",
            "resolved_frames": len(targets),
        }
    return {
        "enabled": True,
        "mode": "auto_verified_educational_multi_frame",
        "reason": "verified_educational_multi_frame",
        "resolved_frames": len(targets),
        "templates": sorted(templates),
        "composition": composition,
        "renderer": renderer_mode,
        "implementation_fingerprint": fingerprint,
    }


def validate_output_path(output_path: Path) -> list[dict[str, Any]]:
    """Check a final output path without creating files or directories."""
    issues: list[dict[str, Any]] = []
    path = Path(output_path).expanduser()
    if not str(path).strip() or path.name in {"", ".", ".."}:
        issues.append(
            {
                "code": "invalid_output_path",
                "message": f"output path is invalid: {output_path}",
                "path": str(path),
            }
        )
        return issues
    if path.exists() and path.is_dir():
        issues.append(
            {
                "code": "output_path_is_directory",
                "message": f"output path is a directory, not a file: {path}",
                "path": str(path),
            }
        )
    if not path.parent.exists():
        issues.append(
            {
                "code": "output_parent_missing",
                "message": f"output parent directory does not exist: {path.parent}",
                "path": str(path),
                "parent": str(path.parent),
            }
        )
    elif not path.parent.is_dir():
        issues.append(
            {
                "code": "output_parent_invalid",
                "message": f"output parent is not a directory: {path.parent}",
                "path": str(path),
                "parent": str(path.parent),
            }
        )
    elif not _is_writable_directory(path.parent):
        issues.append(
            {
                "code": "output_parent_not_writable",
                "message": f"output parent directory is not writable: {path.parent}",
                "path": str(path),
                "parent": str(path.parent),
            }
        )
    return issues


def _is_writable_directory(path: Path) -> bool:
    import os

    try:
        return path.is_dir() and os.access(path, os.W_OK | os.X_OK)
    except OSError:
        return False


def find_case_insensitive_stem_collisions(roots: Iterable[Path]) -> list[dict[str, Any]]:
    """Find same-directory module files whose names collide case-insensitively.

    Only actual filesystem entries are checked, and only TypeScript/JavaScript
    module extensions are considered. Identical directory + casefolded stem with
    two distinct filenames can make esbuild resolve the wrong module on a
    case-insensitive or case-folding module resolver.
    """
    collisions: list[dict[str, Any]] = []
    seen_roots: set[Path] = set()
    for raw_root in roots:
        root = Path(raw_root).expanduser()
        try:
            resolved_root = root.resolve()
        except OSError:
            continue
        if resolved_root in seen_roots or not resolved_root.is_dir():
            continue
        seen_roots.add(resolved_root)
        groups: dict[tuple[Path, str], list[Path]] = {}
        for directory, dirnames, filenames in _walk_files(resolved_root):
            for filename in filenames:
                path = directory / filename
                if path.suffix.lower() not in MODULE_EXTENSIONS:
                    continue
                key = (directory, path.stem.casefold())
                groups.setdefault(key, []).append(path)
        for (directory, stem), paths in sorted(groups.items()):
            distinct = sorted(paths, key=lambda item: item.name)
            if len({item.name for item in distinct}) < 2:
                continue
            collisions.append(
                {
                    "code": "case_insensitive_module_stem_collision",
                    "message": "module files collide by case-insensitive stem in one directory: "
                    + ", ".join(item.name for item in distinct),
                    "directory": str(directory),
                    "stem": stem,
                    "paths": [str(item) for item in distinct],
                }
            )
    return collisions


def _walk_files(root: Path) -> Iterable[tuple[Path, list[str], list[str]]]:
    import os

    for directory, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(
            name for name in dirnames if name not in SCAN_PRUNED_DIRS and not name.startswith(".")
        )
        yield Path(directory), list(dirnames), sorted(filenames)
