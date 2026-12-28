"""Conservative static analysis of shot-local timeline safety for Stage 3 reuse."""

from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Any

TIMELINE_SAFETY_SCHEMA_VERSION = "1.0"
TIMELINE_SAFETY_PROFILE_VERSION = "studio-local-frame-v1"
_SOURCE_SUFFIXES = frozenset({".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"})
_SAFE_CONTEXT_EXCLUDES = frozenset(
    {
        "timeline.ts",
        "StudioProgram.tsx",
        "StudioShotRenderer.tsx",
        "StudioPreview.tsx",
        "index.ts",
        "types.ts",
        "templateTypes.ts",
        "studio/StudioProgram.tsx",
    }
)
_CROSS_SHOT_RE = re.compile(r"\b(previousShot|nextShot|adjacentShot|neighborShot)\b")
_GLOBAL_TIMELINE_RE = re.compile(r"\b(timeline\.|buildStudioTimeline)\b")
_PRODUCTION_SHOTS_RE = re.compile(r"\bproduction\.shots\b")
_SHOT_CONTEXT_RE = re.compile(r"\b(shotIndex|shotCount)\b")
_NONDETERMINISTIC_RE = re.compile(r"\b(Math\.random|Date\.now|performance\.now)\b")
_AUDIO_REACTIVE_RE = re.compile(
    r"\b(useAudioData|useWindowedAudioData|Audio|staticFile\([^)]*audio)", re.IGNORECASE
)


def _source_files(root: Path, extra_paths: tuple[Path, ...]) -> list[Path]:
    files: list[Path] = []
    seen: set[Path] = set()
    if root.is_dir():
        for current, dirnames, filenames in os.walk(root, followlinks=False):
            dirnames[:] = sorted(
                item
                for item in dirnames
                if item not in {"node_modules", ".git", "dist", "build"}
            )
            for filename in sorted(filenames):
                candidate = Path(current) / filename
                if candidate.suffix.lower() in _SOURCE_SUFFIXES and candidate.is_file():
                    resolved = candidate.resolve()
                    if resolved not in seen:
                        seen.add(resolved)
                        files.append(resolved)
    for configured in extra_paths:
        path = Path(configured).expanduser()
        if path.is_dir():
            for current, dirnames, filenames in os.walk(path, followlinks=False):
                dirnames[:] = sorted(
                    item
                    for item in dirnames
                    if item not in {"node_modules", ".git", "dist", "build"}
                )
                for filename in sorted(filenames):
                    candidate = Path(current) / filename
                    if candidate.suffix.lower() in _SOURCE_SUFFIXES and candidate.is_file():
                        resolved = candidate.resolve()
                        if resolved not in seen:
                            seen.add(resolved)
                            files.append(resolved)
        elif path.is_file() and path.suffix.lower() in _SOURCE_SUFFIXES:
            resolved = path.resolve()
            if resolved not in seen:
                seen.add(resolved)
                files.append(resolved)
    return files


def analyze_timeline_safety(
    entry_root: Path,
    *,
    extra_source_paths: tuple[Path, ...] = (),
) -> dict[str, Any]:
    """Return a versioned static timeline-safety profile.

    The profile assumes shot rendering reads only shot-local frame/timing and
    covered inputs. Any absolute-frame, global-timeline, cross-shot, audio or
    nondeterministic source marker forces conservative whole-production reuse.
    """
    root = Path(entry_root).expanduser().resolve()
    studio_root = root / "src" / "studio"
    files = _source_files(studio_root, extra_source_paths)
    reasons: set[str] = set()
    for path in files:
        try:
            text = path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            reasons.add("source_unreadable")
            continue
        try:
            relative = path.relative_to(root).as_posix()
        except ValueError:
            relative = path.name
        name = path.name
        if name != "StudioProgram.tsx" and "useCurrentFrame" in text:
            reasons.add("absolute_frame_dependency")
        if "useVideoConfig" in text:
            reasons.add("global_video_config_dependency")
        if _NONDETERMINISTIC_RE.search(text):
            reasons.add("nondeterministic_dependency")
        if _AUDIO_REACTIVE_RE.search(text):
            reasons.add("audio_reactive_dependency")
        if _CROSS_SHOT_RE.search(text):
            reasons.add("cross_shot_dependency")
        if name not in _SAFE_CONTEXT_EXCLUDES and relative not in _SAFE_CONTEXT_EXCLUDES:
            if _PRODUCTION_SHOTS_RE.search(text):
                reasons.add("cross_shot_dependency")
            if _GLOBAL_TIMELINE_RE.search(text):
                reasons.add("global_timeline_dependency")
            if _SHOT_CONTEXT_RE.search(text):
                reasons.add("shot_index_or_count_dependency")
        if name == "StudioProgram.tsx":
            if "active.localFrame" not in text or not re.search(
                r"frame=\{active\.localFrame\}", text
            ):
                reasons.add("absolute_frame_not_localized")
    return {
        "schema_version": TIMELINE_SAFETY_SCHEMA_VERSION,
        "profile_version": TIMELINE_SAFETY_PROFILE_VERSION,
        "safe": not reasons,
        "reasons": sorted(reasons),
        "checked_file_count": len(files),
    }
