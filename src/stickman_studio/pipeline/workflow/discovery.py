"""Read-only discovery of production files and existing stage artifacts."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from ...utils.files import sha256_file
from ..manifest import canonical_sha256
from ..production.workspace import PRODUCTION_MARKER_FILENAME, PRODUCTION_MARKER_OWNER
from ..review.workspace import REVIEW_MARKER_FILENAME, REVIEW_MARKER_OWNER
from ..stills.workspace import RUN_MARKER_FILENAME, RUN_MARKER_OWNER
from .errors import WorkflowError

SPEC_FILENAME = "production_spec.json"
STUDIO_PRODUCTION_FILENAME = "studio_production.json"
SHOT_MANIFEST_FILENAME = "shot_manifest.json"
WORKFLOW_STATUS_FILENAME = "workflow-status.json"
WORKFLOW_REPORT_FILENAME = "workflow-report.json"
AUDIO_HANDOFF_FILENAME = "audio-handoff.json"

_SCAN_PRUNED_DIRS = frozenset(
    {
        ".git",
        "node_modules",
        "__pycache__",
        "entries",
        "sheet-cache",
        "page-cache",
        "stills",
        "receipts",
        "media",
        "reports",
        "inputs",
        "state",
        "tmp",
        "stills-cache",
        "audio-cache",
        "audio_cache",
    }
)

_AUDIO_SCAN_PRUNED_DIRS = _SCAN_PRUNED_DIRS | frozenset({"masters", "validations"})
_WALK_MAX_DEPTH = 5


@dataclass(frozen=True)
class ProductionOverrides:
    """Explicit paths supplied by a caller or the workflow CLI."""

    stage3_run: Path | None = None
    review_root: Path | None = None
    handoff: Path | None = None
    run_dir: Path | None = None
    output: Path | None = None
    audio_plan: Path | None = None
    status_file: Path | None = None
    workspace_root: Path | None = None


@dataclass(frozen=True)
class Candidate:
    path: Path
    marker: dict[str, Any]
    sort_key: tuple[str, float]


@dataclass
class ProductionIdentity:
    production_id: str
    title: str
    studio_path: Path | None
    spec_path: Path | None
    shot_manifest_path: Path | None
    payload: dict[str, Any] | None
    raw_sha256: str | None
    canonical_sha256: str | None
    source_format: str | None
    errors: list[dict[str, Any]] = field(default_factory=list)


@dataclass
class ProductionLayout:
    root: Path
    repo_root: Path
    overrides: ProductionOverrides
    identity: ProductionIdentity
    stage3_candidates: list[Candidate] = field(default_factory=list)
    review_candidates: list[Candidate] = field(default_factory=list)
    audio_candidates: list[Candidate] = field(default_factory=list)
    production_candidates: list[Candidate] = field(default_factory=list)
    audio_plan_path: Path | None = None
    legacy_deliverables_manifest: Path | None = None
    legacy_production_manifest: Path | None = None
    status_file_path: Path = field(default_factory=Path)
    default_output_path: Path = field(default_factory=Path)
    default_audio_handoff_path: Path = field(default_factory=Path)
    default_stage3_run_dir: Path = field(default_factory=Path)
    default_review_root: Path = field(default_factory=Path)
    default_stage6_run_dir: Path = field(default_factory=Path)


def utc_now_iso() -> str:
    from datetime import UTC, datetime

    return datetime.now(UTC).isoformat(timespec="milliseconds")


def read_json_object(path: Path) -> tuple[dict[str, Any] | None, str | None]:
    try:
        raw = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return None, f"unreadable JSON: {exc}"
    if not isinstance(raw, dict):
        return None, "JSON must be an object"
    return raw, None


def fingerprint_path(path: Path | None, *, role: str | None = None) -> dict[str, Any] | None:
    if path is None:
        return None
    candidate = Path(path).expanduser()
    if not candidate.exists():
        return None
    try:
        resolved = candidate.resolve()
        is_file = resolved.is_file()
        size = resolved.stat().st_size
        sha = sha256_file(resolved) if is_file else None
    except OSError:
        return None
    payload: dict[str, Any] = {
        "path": str(resolved),
        "exists": True,
        "is_file": is_file,
        "size_bytes": size,
        "sha256": sha,
    }
    if role is not None:
        payload["role"] = role
    return payload


def _marker_sort_key(marker: dict[str, Any], marker_path: Path) -> tuple[str, float]:
    created = marker.get("created_at")
    created_text = created if isinstance(created, str) else ""
    try:
        mtime = marker_path.stat().st_mtime
    except OSError:
        mtime = 0.0
    return created_text, mtime


def _scan_marker_dirs(
    root: Path,
    *,
    filename: str,
    expected_owner: str,
    pruned: frozenset[str] = _SCAN_PRUNED_DIRS,
) -> list[Candidate]:
    candidates: list[Candidate] = []
    if not root.is_dir():
        return candidates
    root_resolved = root.resolve()
    for current, dirnames, filenames in os.walk(
        root_resolved,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)
        try:
            depth = len(current_path.relative_to(root_resolved).parts)
        except ValueError:
            dirnames[:] = []
            continue
        if depth >= _WALK_MAX_DEPTH:
            dirnames[:] = []
        else:
            dirnames[:] = sorted(
                name for name in dirnames if name not in pruned and not name.startswith(".")
            )
        if filename not in filenames:
            continue
        marker_path = current_path / filename
        marker, error = read_json_object(marker_path)
        if marker is None or error is not None:
            marker = {"_unreadable": error or "invalid marker"}
        if marker.get("owner") != expected_owner:
            # Leave invalid marker detection to status when the directory was
            # explicitly requested; do not surface foreign-owned directories.
            continue
        if "run_id" in marker and marker.get("run_id") != current_path.name:
            # Still include so status can report the conflict explicitly.
            pass
        candidates.append(
            Candidate(
                path=current_path.resolve(),
                marker=marker,
                sort_key=_marker_sort_key(marker, marker_path),
            )
        )
    candidates.sort(key=lambda item: item.sort_key, reverse=True)
    return candidates


def _scan_named_files(
    root: Path,
    *,
    filename: str,
    pruned: frozenset[str] = _AUDIO_SCAN_PRUNED_DIRS,
) -> list[Path]:
    found: list[tuple[tuple[str, float], Path]] = []
    if not root.is_dir():
        return []
    root_resolved = root.resolve()
    for current, dirnames, filenames in os.walk(
        root_resolved,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)
        try:
            depth = len(current_path.relative_to(root_resolved).parts)
        except ValueError:
            dirnames[:] = []
            continue
        if depth >= 4:
            dirnames[:] = []
        else:
            dirnames[:] = sorted(
                name for name in dirnames if name not in pruned and not name.startswith(".")
            )
        if filename in filenames:
            path = (current_path / filename).resolve()
            payload, error = read_json_object(path)
            created = ""
            if payload is not None and error is None:
                raw_created = payload.get("created_at")
                if isinstance(raw_created, str):
                    created = raw_created
            try:
                mtime = path.stat().st_mtime
            except OSError:
                mtime = 0.0
            found.append(((created, mtime), path))
    found.sort(key=lambda item: item[0], reverse=True)
    return [path for _, path in found]


def _load_identity(root: Path) -> ProductionIdentity:
    spec_path = root / SPEC_FILENAME
    studio_path = root / STUDIO_PRODUCTION_FILENAME
    shot_path = root / SHOT_MANIFEST_FILENAME
    errors: list[dict[str, Any]] = []
    payload: dict[str, Any] | None = None
    raw_sha: str | None = None
    canonical: str | None = None
    source_format: str | None = None
    production_id = root.name
    title = root.name

    if studio_path.is_file():
        studio_payload, studio_error = read_json_object(studio_path)
        if studio_payload is None:
            errors.append(
                {
                    "stage": "spec",
                    "code": "studio_production_invalid",
                    "message": f"studio production is invalid: {studio_error}",
                    "path": str(studio_path),
                }
            )
        else:
            payload = studio_payload
            source_format = "studio_production"
            try:
                raw_sha = sha256_file(studio_path)
                canonical = canonical_sha256(studio_payload)
            except (OSError, ValueError) as exc:
                errors.append(
                    {
                        "stage": "spec",
                        "code": "studio_production_unreadable",
                        "message": f"studio production cannot be fingerprinted: {exc}",
                        "path": str(studio_path),
                    }
                )
            raw_id = studio_payload.get("id")
            if isinstance(raw_id, str) and raw_id.strip():
                production_id = raw_id
            else:
                errors.append(
                    {
                        "stage": "spec",
                        "code": "production_id_invalid",
                        "message": "studio production requires a non-empty string id",
                        "path": str(studio_path),
                    }
                )
            raw_title = studio_payload.get("title")
            if isinstance(raw_title, str) and raw_title.strip():
                title = raw_title
            shots = studio_payload.get("shots")
            if not isinstance(shots, list) or not shots:
                errors.append(
                    {
                        "stage": "spec",
                        "code": "studio_production_invalid",
                        "message": "studio production requires a non-empty shots list",
                        "path": str(studio_path),
                    }
                )
    elif spec_path.is_file():
        spec_payload, spec_error = read_json_object(spec_path)
        if spec_payload is None:
            errors.append(
                {
                    "stage": "spec",
                    "code": "production_spec_invalid",
                    "message": f"production spec is invalid: {spec_error}",
                    "path": str(spec_path),
                }
            )
        else:
            if spec_payload.get("schema_version") != "1.0":
                errors.append(
                    {
                        "stage": "spec",
                        "code": "production_spec_invalid",
                        "message": "production spec schema_version must be '1.0'",
                        "path": str(spec_path),
                    }
                )
            raw_id = spec_payload.get("id")
            if isinstance(raw_id, str) and raw_id.strip():
                production_id = raw_id
            raw_title = spec_payload.get("title")
            if isinstance(raw_title, str) and raw_title.strip():
                title = raw_title
            errors.append(
                {
                    "stage": "spec",
                    "code": "studio_production_missing",
                    "message": (
                        "studio_production.json is required before Stage 3 stills "
                        "or Stage 6 production"
                    ),
                    "path": str(studio_path),
                }
            )
    else:
        errors.append(
            {
                "stage": "spec",
                "code": "production_spec_missing",
                "message": (f"production requires {STUDIO_PRODUCTION_FILENAME} or {SPEC_FILENAME}"),
                "path": str(root),
            }
        )

    if spec_path.is_file() and studio_path.is_file():
        existing_spec, spec_error = read_json_object(spec_path)
        if existing_spec is None:
            errors.append(
                {
                    "stage": "spec",
                    "code": "production_spec_invalid",
                    "message": f"production spec is invalid: {spec_error}",
                    "path": str(spec_path),
                }
            )
        elif existing_spec.get("schema_version") != "1.0":
            errors.append(
                {
                    "stage": "spec",
                    "code": "production_spec_invalid",
                    "message": "production spec schema_version must be '1.0'",
                    "path": str(spec_path),
                }
            )
        else:
            spec_id = existing_spec.get("id")
            if isinstance(spec_id, str) and spec_id and production_id and spec_id != production_id:
                errors.append(
                    {
                        "stage": "spec",
                        "code": "production_spec_mismatch",
                        "message": (
                            "production spec id differs from studio production id "
                            f"({spec_id!r} != {production_id!r})"
                        ),
                        "path": str(spec_path),
                    }
                )

    if shot_path.is_file():
        shot_payload, shot_error = read_json_object(shot_path)
        if shot_payload is None:
            errors.append(
                {
                    "stage": "spec",
                    "code": "shot_manifest_invalid",
                    "message": f"shot manifest is invalid: {shot_error}",
                    "path": str(shot_path),
                }
            )
        else:
            manifest_id = shot_payload.get("production_id")
            if isinstance(manifest_id, str) and manifest_id and manifest_id != production_id:
                errors.append(
                    {
                        "stage": "spec",
                        "code": "shot_manifest_mismatch",
                        "message": (
                            "shot manifest production_id differs from production id "
                            f"({manifest_id!r} != {production_id!r})"
                        ),
                        "path": str(shot_path),
                    }
                )

    return ProductionIdentity(
        production_id=production_id,
        title=title,
        studio_path=studio_path if studio_path.is_file() else None,
        spec_path=spec_path if spec_path.is_file() else None,
        shot_manifest_path=shot_path if shot_path.is_file() else None,
        payload=payload,
        raw_sha256=raw_sha,
        canonical_sha256=canonical,
        source_format=source_format,
        errors=errors,
    )


def _resolve_production_root(path: Path) -> Path:
    candidate = Path(path).expanduser()
    if not candidate.exists():
        raise WorkflowError(
            f"production path not found: {candidate}",
            code="production_not_found",
        )
    resolved = candidate.resolve()
    if resolved.is_file():
        return resolved.parent
    return resolved


def _rebase_from_run_request(run_dir: Path, root: Path) -> dict[str, Path]:
    request, error = read_json_object(run_dir / "request.json")
    if request is None or error is not None:
        return {}
    old_root: Path | None = None
    for key in ("production_path", "spec_path"):
        raw = request.get(key)
        if isinstance(raw, str) and raw:
            p = Path(raw).expanduser()
            if p.is_absolute():
                old_root = p.parent if p.suffix else p
                break
    if old_root is None:
        return {}
    rebased: dict[str, Path] = {}
    for key in (
        "stage3_run_dir",
        "review_root",
        "audio_handoff_path",
        "output_path",
        "run_dir",
        "workspace_root",
    ):
        raw = request.get(key)
        if not isinstance(raw, str) or not raw:
            continue
        stored = Path(raw).expanduser()
        try:
            relative = stored.relative_to(old_root)
        except ValueError:
            if not stored.is_absolute():
                relative = stored
            else:
                continue
        candidate = (root / relative).resolve()
        if key == "output_path" or candidate.exists():
            rebased[key] = candidate
    return rebased


def _append_candidate(
    candidates: list[Candidate],
    path: Path,
    *,
    marker_filename: str,
    expected_owner: str,
) -> None:
    resolved = path.expanduser().resolve()
    if any(item.path == resolved for item in candidates):
        return
    marker_path = resolved / marker_filename
    if not marker_path.is_file():
        return
    marker, error = read_json_object(marker_path)
    if marker is None or error is not None:
        marker = {"_unreadable": error or "invalid marker"}
    if marker.get("owner") != expected_owner:
        return
    candidates.append(
        Candidate(
            path=resolved,
            marker=marker,
            sort_key=_marker_sort_key(marker, marker_path),
        )
    )
    candidates.sort(key=lambda item: item.sort_key, reverse=True)


def discover_production_layout(
    production_path: Path,
    *,
    overrides: ProductionOverrides | None = None,
    repo_root: Path | None = None,
) -> ProductionLayout:
    root = _resolve_production_root(production_path)
    overrides = overrides or ProductionOverrides()
    repo = (
        Path(repo_root).expanduser().resolve()
        if repo_root is not None
        else Path(__file__).resolve().parents[4]
    )
    identity = _load_identity(root)
    layout = ProductionLayout(
        root=root,
        repo_root=repo,
        overrides=overrides,
        identity=identity,
    )
    layout.stage3_candidates = _scan_marker_dirs(
        root,
        filename=RUN_MARKER_FILENAME,
        expected_owner=RUN_MARKER_OWNER,
    )
    layout.review_candidates = _scan_marker_dirs(
        root,
        filename=REVIEW_MARKER_FILENAME,
        expected_owner=REVIEW_MARKER_OWNER,
    )
    layout.production_candidates = _scan_marker_dirs(
        root,
        filename=PRODUCTION_MARKER_FILENAME,
        expected_owner=PRODUCTION_MARKER_OWNER,
    )
    layout.audio_candidates = [
        Candidate(
            path=path,
            marker={},
            sort_key=("", 0.0),
        )
        for path in _scan_named_files(root, filename=AUDIO_HANDOFF_FILENAME)
    ]
    # Some productions keep the stage 6 workspace outside the production
    # directory (the Stage 6 default .cache workspace). Support explicit
    # --run-dir/--workspace-root as well as production-local discovery.
    for run_candidate in layout.production_candidates:
        referenced = _rebase_from_run_request(run_candidate.path, root)
        if "stage3_run_dir" in referenced:
            _append_candidate(
                layout.stage3_candidates,
                referenced["stage3_run_dir"],
                marker_filename=RUN_MARKER_FILENAME,
                expected_owner=RUN_MARKER_OWNER,
            )
        if "review_root" in referenced:
            _append_candidate(
                layout.review_candidates,
                referenced["review_root"],
                marker_filename=REVIEW_MARKER_FILENAME,
                expected_owner=REVIEW_MARKER_OWNER,
            )
        handoff = referenced.get("audio_handoff_path")
        if handoff is not None and handoff.is_file():
            layout.audio_candidates.append(
                Candidate(path=handoff, marker={}, sort_key=("", handoff.stat().st_mtime))
            )
    if overrides.stage3_run is not None:
        _append_candidate(
            layout.stage3_candidates,
            overrides.stage3_run,
            marker_filename=RUN_MARKER_FILENAME,
            expected_owner=RUN_MARKER_OWNER,
        )
        explicit = overrides.stage3_run.expanduser().resolve()
        if not any(item.path == explicit for item in layout.stage3_candidates):
            layout.stage3_candidates.insert(
                0,
                Candidate(path=explicit, marker={}, sort_key=("", float("inf"))),
            )
    if overrides.review_root is not None:
        _append_candidate(
            layout.review_candidates,
            overrides.review_root,
            marker_filename=REVIEW_MARKER_FILENAME,
            expected_owner=REVIEW_MARKER_OWNER,
        )
        explicit_review = overrides.review_root.expanduser().resolve()
        if not any(item.path == explicit_review for item in layout.review_candidates):
            layout.review_candidates.insert(
                0,
                Candidate(
                    path=explicit_review,
                    marker={},
                    sort_key=("", float("inf")),
                ),
            )
    if overrides.handoff is not None:
        layout.audio_candidates.insert(
            0,
            Candidate(
                path=overrides.handoff.expanduser().resolve(),
                marker={},
                sort_key=("", float("inf")),
            ),
        )
    if overrides.run_dir is not None:
        explicit_run = overrides.run_dir.expanduser().resolve()
        _append_candidate(
            layout.production_candidates,
            explicit_run,
            marker_filename=PRODUCTION_MARKER_FILENAME,
            expected_owner=PRODUCTION_MARKER_OWNER,
        )
        if not any(item.path == explicit_run for item in layout.production_candidates):
            layout.production_candidates.insert(
                0,
                Candidate(
                    path=explicit_run,
                    marker={},
                    sort_key=("", float("inf")),
                ),
            )
    layout.status_file_path = (
        overrides.status_file.expanduser().resolve()
        if overrides.status_file is not None
        else root / WORKFLOW_STATUS_FILENAME
    )
    layout.default_output_path = (
        overrides.output.expanduser().resolve()
        if overrides.output is not None
        else root / "deliverables" / f"{root.name}.mp4"
    )
    layout.default_audio_handoff_path = root / "audio_master" / AUDIO_HANDOFF_FILENAME
    layout.default_stage3_run_dir = root / "work" / "stage3-run"
    layout.default_review_root = root / "work" / "review"
    layout.default_stage6_run_dir = root / "work" / "stage6-run"
    layout.audio_plan_path = (
        overrides.audio_plan.expanduser().resolve() if overrides.audio_plan else None
    )
    if layout.audio_plan_path is None:
        for candidate in (
            root / "audio_sources" / "audio_plan.json",
            root / "audio_plan.json",
            root / "artifacts" / "audio_plan.json",
        ):
            if candidate.is_file():
                layout.audio_plan_path = candidate.resolve()
                break
    for candidate in (
        root / "artifacts" / "deliverables_manifest.json",
        root / "deliverables_manifest.json",
        root / "deliverables" / "deliverables_manifest.json",
    ):
        if candidate.is_file():
            layout.legacy_deliverables_manifest = candidate.resolve()
            break
    legacy_production = root / "production.json"
    if legacy_production.is_file():
        layout.legacy_production_manifest = legacy_production.resolve()
    return layout


def resolve_rebased_path(value: str | Path, *, root: Path, old_root: Path | None) -> Path:
    path = Path(value).expanduser()
    if path.is_absolute():
        if old_root is not None:
            try:
                relative = path.relative_to(old_root)
            except ValueError:
                relative = None
            if relative is not None:
                candidate = (root / relative).resolve()
                if candidate.exists() or not path.exists():
                    return candidate
        if path.exists():
            return path.resolve()
        return path
    return (root / path).resolve()


def old_production_root_from_run(run_dir: Path) -> Path | None:
    request, error = read_json_object(run_dir / "request.json")
    if request is None or error is not None:
        return None
    for key in ("production_path", "spec_path"):
        raw = request.get(key)
        if isinstance(raw, str) and raw:
            path = Path(raw).expanduser()
            if path.is_absolute():
                return path.parent
    return None


def find_file_by_hash_size(
    root: Path,
    *,
    sha256: str,
    size_bytes: int | None = None,
    prefer_dirs: tuple[str, ...] = ("deliverables", "artifacts", "media"),
) -> Path | None:
    if not root.is_dir():
        return None
    search_roots: list[Path] = []
    for name in prefer_dirs:
        candidate = root / name
        if candidate.is_dir():
            search_roots.append(candidate)
    search_roots.append(root)
    seen: set[Path] = set()
    for base in search_roots:
        for current, dirnames, filenames in os.walk(base, topdown=True, followlinks=False):
            current_path = Path(current)
            try:
                depth = len(current_path.relative_to(base).parts)
            except ValueError:
                dirnames[:] = []
                continue
            if depth >= 3:
                dirnames[:] = []
            else:
                dirnames[:] = sorted(
                    name
                    for name in dirnames
                    if name not in {".git", "node_modules", "entries", "__pycache__"}
                )
            for filename in sorted(filenames):
                path = (current_path / filename).resolve()
                if path in seen:
                    continue
                seen.add(path)
                try:
                    if size_bytes is not None and path.stat().st_size != size_bytes:
                        continue
                    if sha256_file(path) == sha256:
                        return path
                except OSError:
                    continue
    return None
