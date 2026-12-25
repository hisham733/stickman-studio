"""Canonical fingerprints, execution manifests, and stale-artifact validation."""

from __future__ import annotations

import hashlib
import json
import os
import re
from collections.abc import Collection, Iterable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from ..models import Project
from ..utils.files import atomic_write_json, sha256_file

MANIFEST_SCHEMA_VERSION = "1.0"
DEFAULT_EXCLUDED_TREE_DIRS: frozenset[str] = frozenset(
    {
        ".git",
        ".mypy_cache",
        ".pytest_cache",
        ".remotion",
        ".ruff_cache",
        ".venv",
        "__pycache__",
        "node_modules",
    }
)
_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")


class ManifestError(ValueError):
    """Base error for manifest creation, parsing, and validation."""


class ManifestFormatError(ManifestError):
    """Raised when manifest JSON does not match the expected schema."""


class ManifestStaleError(ManifestError):
    """Raised when recorded run inputs or outputs no longer match the manifest."""

    def __init__(self, issues: tuple[ManifestIssue, ...]) -> None:
        self.issues = issues
        summary = "; ".join(f"{issue.code}: {issue.path or '<run>'}" for issue in issues)
        super().__init__(f"manifest validation failed: {summary}")


@dataclass(frozen=True)
class FileFingerprint:
    path: str
    sha256: str
    size_bytes: int

    def __post_init__(self) -> None:
        if not self.path.strip() or "\x00" in self.path:
            raise ManifestFormatError("file fingerprint path must not be empty")
        if not _SHA256_RE.fullmatch(self.sha256):
            raise ManifestFormatError(f"invalid sha256 for {self.path!r}")
        if isinstance(self.size_bytes, bool) or self.size_bytes < 0:
            raise ManifestFormatError(f"invalid size_bytes for {self.path!r}")

    def to_dict(self) -> dict[str, Any]:
        return {
            "path": self.path,
            "sha256": self.sha256,
            "size_bytes": self.size_bytes,
        }

    @classmethod
    def from_dict(cls, payload: Any) -> FileFingerprint:
        data = _expect_mapping(payload, "file fingerprint")
        return cls(
            path=_expect_str(data, "path"),
            sha256=_expect_str(data, "sha256"),
            size_bytes=_expect_int(data, "size_bytes"),
        )

    def matches(self, other: FileFingerprint) -> bool:
        return (
            self.path == other.path
            and self.sha256 == other.sha256
            and self.size_bytes == other.size_bytes
        )


@dataclass(frozen=True)
class SymlinkFingerprint:
    path: str
    target: str

    def __post_init__(self) -> None:
        if not self.path.strip() or "\x00" in self.path:
            raise ManifestFormatError("symlink fingerprint path must not be empty")
        if not self.target or "\x00" in self.target:
            raise ManifestFormatError(f"invalid symlink target for {self.path!r}")

    def to_dict(self) -> dict[str, str]:
        return {"path": self.path, "target": self.target}

    @classmethod
    def from_dict(cls, payload: Any) -> SymlinkFingerprint:
        data = _expect_mapping(payload, "symlink fingerprint")
        return cls(
            path=_expect_str(data, "path"),
            target=_expect_str(data, "target"),
        )


@dataclass(frozen=True)
class TreeFingerprint:
    files: tuple[FileFingerprint, ...] = ()
    symlinks: tuple[SymlinkFingerprint, ...] = ()
    excluded_dirs: tuple[str, ...] = field(
        default_factory=lambda: tuple(sorted(DEFAULT_EXCLUDED_TREE_DIRS))
    )

    def __post_init__(self) -> None:
        files = tuple(sorted(self.files, key=lambda item: item.path))
        symlinks = tuple(sorted(self.symlinks, key=lambda item: item.path))
        excluded = tuple(sorted(set(self.excluded_dirs)))
        file_paths = [item.path for item in files]
        link_paths = [item.path for item in symlinks]
        if len(file_paths) != len(set(file_paths)):
            raise ManifestFormatError("duplicate path in tree fingerprint files")
        if len(link_paths) != len(set(link_paths)):
            raise ManifestFormatError("duplicate path in tree fingerprint symlinks")
        overlap = set(file_paths) & set(link_paths)
        if overlap:
            raise ManifestFormatError(
                f"path present as both file and symlink: {sorted(overlap)[0]}"
            )
        object.__setattr__(self, "files", files)
        object.__setattr__(self, "symlinks", symlinks)
        object.__setattr__(self, "excluded_dirs", excluded)

    @property
    def sha256(self) -> str:
        return canonical_sha256(
            {
                "files": [item.to_dict() for item in self.files],
                "symlinks": [item.to_dict() for item in self.symlinks],
            }
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "sha256": self.sha256,
            "files": [item.to_dict() for item in self.files],
            "symlinks": [item.to_dict() for item in self.symlinks],
            "excluded_dirs": list(self.excluded_dirs),
        }

    @classmethod
    def from_dict(cls, payload: Any) -> TreeFingerprint:
        data = _expect_mapping(payload, "tree fingerprint")
        raw_files = data.get("files")
        raw_symlinks = data.get("symlinks", [])
        raw_excluded = data.get("excluded_dirs")
        if not isinstance(raw_files, list):
            raise ManifestFormatError("tree fingerprint 'files' must be a list")
        if not isinstance(raw_symlinks, list):
            raise ManifestFormatError("tree fingerprint 'symlinks' must be a list")
        if not isinstance(raw_excluded, list) or not all(
            isinstance(item, str) for item in raw_excluded
        ):
            raise ManifestFormatError("tree fingerprint 'excluded_dirs' must be a string list")
        tree = cls(
            files=tuple(FileFingerprint.from_dict(item) for item in raw_files),
            symlinks=tuple(SymlinkFingerprint.from_dict(item) for item in raw_symlinks),
            excluded_dirs=tuple(raw_excluded),
        )
        recorded_digest = _expect_str(data, "sha256")
        if recorded_digest != tree.sha256:
            raise ManifestFormatError("tree fingerprint digest does not match its contents")
        return tree


@dataclass(frozen=True)
class ManifestIssue:
    code: str
    path: str
    message: str


@dataclass(frozen=True)
class ManifestValidation:
    issues: tuple[ManifestIssue, ...]

    @property
    def ok(self) -> bool:
        return not self.issues

    def raise_for_issues(self) -> None:
        if self.issues:
            raise ManifestStaleError(self.issues)


@dataclass(frozen=True)
class ExecutionManifest:
    run_id: str
    project_id: str
    project_sha256: str
    inputs: tuple[FileFingerprint, ...]
    outputs: tuple[FileFingerprint, ...]
    source_tree: TreeFingerprint | None = None
    created_at: str = field(
        default_factory=lambda: datetime.now(UTC).isoformat(timespec="milliseconds")
    )
    schema_version: str = MANIFEST_SCHEMA_VERSION
    metadata: dict[str, Any] = field(default_factory=dict)

    def __post_init__(self) -> None:
        if not self.run_id.strip():
            raise ManifestFormatError("manifest run_id must not be empty")
        if not self.project_id.strip():
            raise ManifestFormatError("manifest project_id must not be empty")
        if not _SHA256_RE.fullmatch(self.project_sha256):
            raise ManifestFormatError("invalid project_sha256")
        if self.schema_version != MANIFEST_SCHEMA_VERSION:
            raise ManifestFormatError(
                f"unsupported manifest schema_version {self.schema_version!r}"
            )
        inputs = tuple(sorted(self.inputs, key=lambda item: item.path))
        outputs = tuple(sorted(self.outputs, key=lambda item: item.path))
        for label, fingerprints in (("inputs", inputs), ("outputs", outputs)):
            paths = [item.path for item in fingerprints]
            if len(paths) != len(set(paths)):
                raise ManifestFormatError(f"duplicate path in manifest {label}")
        object.__setattr__(self, "inputs", inputs)
        object.__setattr__(self, "outputs", outputs)
        object.__setattr__(self, "metadata", dict(self.metadata))

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema_version": self.schema_version,
            "run_id": self.run_id,
            "project_id": self.project_id,
            "project_sha256": self.project_sha256,
            "created_at": self.created_at,
            "inputs": [item.to_dict() for item in self.inputs],
            "outputs": [item.to_dict() for item in self.outputs],
            "source_tree": self.source_tree.to_dict() if self.source_tree else None,
            "metadata": self.metadata,
        }

    @classmethod
    def from_dict(cls, payload: Any) -> ExecutionManifest:
        data = _expect_mapping(payload, "execution manifest")
        raw_inputs = data.get("inputs")
        raw_outputs = data.get("outputs")
        raw_source_tree = data.get("source_tree")
        raw_metadata = data.get("metadata", {})
        if not isinstance(raw_inputs, list):
            raise ManifestFormatError("manifest 'inputs' must be a list")
        if not isinstance(raw_outputs, list):
            raise ManifestFormatError("manifest 'outputs' must be a list")
        if raw_source_tree is not None and not isinstance(raw_source_tree, dict):
            raise ManifestFormatError("manifest 'source_tree' must be an object or null")
        if not isinstance(raw_metadata, dict):
            raise ManifestFormatError("manifest 'metadata' must be an object")
        return cls(
            run_id=_expect_str(data, "run_id"),
            project_id=_expect_str(data, "project_id"),
            project_sha256=_expect_str(data, "project_sha256"),
            inputs=tuple(FileFingerprint.from_dict(item) for item in raw_inputs),
            outputs=tuple(FileFingerprint.from_dict(item) for item in raw_outputs),
            source_tree=(
                TreeFingerprint.from_dict(raw_source_tree)
                if raw_source_tree is not None
                else None
            ),
            created_at=_expect_str(data, "created_at"),
            schema_version=_expect_str(data, "schema_version"),
            metadata=dict(raw_metadata),
        )

    def validate(
        self,
        *,
        artifact_root: Path,
        source_tree_root: Path | None = None,
        current_project: Project | Mapping[str, Any] | Path | None = None,
    ) -> ManifestValidation:
        return validate_manifest(
            self,
            artifact_root=artifact_root,
            source_tree_root=source_tree_root,
            current_project=current_project,
        )


def canonical_json_bytes(payload: Any) -> bytes:
    try:
        text = json.dumps(
            payload,
            sort_keys=True,
            separators=(",", ":"),
            ensure_ascii=False,
            allow_nan=False,
        )
    except (TypeError, ValueError) as exc:
        raise ManifestError(f"payload is not canonical JSON: {exc}") from exc
    return text.encode("utf-8")


def canonical_sha256(payload: Any) -> str:
    return hashlib.sha256(canonical_json_bytes(payload)).hexdigest()


def _stored_path(target: Path, root: Path | None) -> str:
    relative = target.relative_to(root).as_posix() if root is not None else None
    return relative if relative is not None else target.as_posix()


def fingerprint_file(path: Path, *, root: Path | None = None) -> FileFingerprint:
    target = Path(path)
    if not target.is_file():
        raise FileNotFoundError(f"cannot fingerprint missing file: {target}")
    resolved = target.resolve(strict=True)
    root_resolved = Path(root).resolve() if root is not None else None
    return FileFingerprint(
        path=_stored_path(resolved, root_resolved),
        sha256=sha256_file(resolved),
        size_bytes=target.stat().st_size,
    )


def _raise_walk_error(error: OSError) -> None:
    raise error


def fingerprint_tree(
    root: Path,
    *,
    exclude_dir_names: Collection[str] = DEFAULT_EXCLUDED_TREE_DIRS,
) -> TreeFingerprint:
    root_path = Path(root)
    if not root_path.is_dir():
        raise FileNotFoundError(f"cannot fingerprint missing directory: {root_path}")
    root_resolved = root_path.resolve()
    excluded = tuple(sorted(set(exclude_dir_names)))
    files: list[FileFingerprint] = []
    symlinks: list[SymlinkFingerprint] = []
    for current, dirnames, filenames in os.walk(
        root_resolved,
        topdown=True,
        onerror=_raise_walk_error,
        followlinks=False,
    ):
        current_path = Path(current)
        kept_dirs: list[str] = []
        for dirname in sorted(dirnames):
            candidate = current_path / dirname
            if dirname in excluded:
                continue
            if candidate.is_symlink():
                symlinks.append(
                    SymlinkFingerprint(
                        path=candidate.relative_to(root_resolved).as_posix(),
                        target=os.readlink(candidate),
                    )
                )
                continue
            kept_dirs.append(dirname)
        dirnames[:] = kept_dirs
        for filename in sorted(filenames):
            candidate = current_path / filename
            relative = candidate.relative_to(root_resolved).as_posix()
            if candidate.is_symlink():
                symlinks.append(
                    SymlinkFingerprint(path=relative, target=os.readlink(candidate))
                )
            elif candidate.is_file():
                files.append(
                    FileFingerprint(
                        path=relative,
                        sha256=sha256_file(candidate),
                        size_bytes=candidate.stat().st_size,
                    )
                )
            else:
                raise ManifestError(f"unsupported filesystem entry in tree: {candidate}")
    return TreeFingerprint(
        files=tuple(files),
        symlinks=tuple(symlinks),
        excluded_dirs=excluded,
    )


def _coerce_project(project: Project | Mapping[str, Any] | Path) -> Project:
    if isinstance(project, Project):
        return project
    if isinstance(project, Path):
        try:
            raw = json.loads(project.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise ManifestFormatError(f"invalid project JSON: {project}") from exc
        return Project.model_validate(raw)
    if isinstance(project, Mapping):
        return Project.model_validate(dict(project))
    raise TypeError("project must be a Project, mapping, or path")


def project_fingerprint(project: Project | Mapping[str, Any] | Path) -> str:
    model = _coerce_project(project)
    return canonical_sha256(model.model_dump(mode="json", exclude_none=True))


def build_manifest(
    *,
    run_id: str,
    project: Project | Mapping[str, Any] | Path,
    artifact_root: Path,
    input_paths: Iterable[Path] = (),
    output_paths: Iterable[Path] = (),
    source_tree_root: Path | None = None,
    source_tree_exclude_dir_names: Collection[str] = DEFAULT_EXCLUDED_TREE_DIRS,
    metadata: dict[str, Any] | None = None,
) -> ExecutionManifest:
    model = _coerce_project(project)
    root = Path(artifact_root)
    inputs = tuple(
        fingerprint_file(_resolve_artifact(root, str(item)), root=root)
        for item in input_paths
    )
    outputs = tuple(
        fingerprint_file(_resolve_artifact(root, str(item)), root=root)
        for item in output_paths
    )
    source_tree = (
        fingerprint_tree(
            source_tree_root,
            exclude_dir_names=source_tree_exclude_dir_names,
        )
        if source_tree_root is not None
        else None
    )
    return ExecutionManifest(
        run_id=run_id,
        project_id=model.id,
        project_sha256=project_fingerprint(model),
        inputs=inputs,
        outputs=outputs,
        source_tree=source_tree,
        metadata=dict(metadata or {}),
    )


def write_manifest(manifest: ExecutionManifest, path: Path) -> None:
    atomic_write_json(Path(path), manifest.to_dict())


def load_manifest(path: Path) -> ExecutionManifest:
    try:
        raw = json.loads(Path(path).read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise ManifestFormatError(f"invalid manifest JSON: {path}") from exc
    return ExecutionManifest.from_dict(raw)


def _resolve_artifact(root: Path, stored_path: str) -> Path:
    candidate = Path(stored_path)
    return candidate if candidate.is_absolute() else root / candidate


def _check_file(
    recorded: FileFingerprint,
    *,
    root: Path,
    kind: str,
) -> ManifestIssue | None:
    code_missing = f"missing_{kind}"
    code_changed = f"changed_{kind}"
    target = _resolve_artifact(root, recorded.path)
    try:
        current = fingerprint_file(target, root=root)
    except (FileNotFoundError, IsADirectoryError, OSError) as exc:
        return ManifestIssue(
            code=code_missing,
            path=recorded.path,
            message=f"{kind} file is missing or unreadable: {exc}",
        )
    if not recorded.matches(current):
        return ManifestIssue(
            code=code_changed,
            path=recorded.path,
            message=(
                f"{kind} changed since manifest creation "
                f"(expected sha256 {recorded.sha256[:12]}, "
                f"got {current.sha256[:12]})"
            ),
        )
    return None


def _changed_tree_paths(before: TreeFingerprint, after: TreeFingerprint) -> list[str]:
    old_files = {item.path: item.sha256 for item in before.files}
    new_files = {item.path: item.sha256 for item in after.files}
    old_links = {item.path: item.target for item in before.symlinks}
    new_links = {item.path: item.target for item in after.symlinks}
    changed: set[str] = set()
    for path in set(old_files) | set(new_files):
        if old_files.get(path) != new_files.get(path):
            changed.add(path)
    for path in set(old_links) | set(new_links):
        if old_links.get(path) != new_links.get(path):
            changed.add(path)
    return sorted(changed)


def validate_manifest(
    manifest: ExecutionManifest,
    *,
    artifact_root: Path,
    source_tree_root: Path | None = None,
    current_project: Project | Mapping[str, Any] | Path | None = None,
) -> ManifestValidation:
    root = Path(artifact_root)
    issues: list[ManifestIssue] = []
    for fingerprint in manifest.inputs:
        issue = _check_file(fingerprint, root=root, kind="input")
        if issue is not None:
            issues.append(issue)
    for fingerprint in manifest.outputs:
        issue = _check_file(fingerprint, root=root, kind="output")
        if issue is not None:
            issues.append(issue)
    if current_project is not None:
        current_sha = project_fingerprint(current_project)
        if current_sha != manifest.project_sha256:
            issues.append(
                ManifestIssue(
                    code="project_changed",
                    path="project",
                    message=(
                        "project content changed since manifest creation "
                        f"(expected {manifest.project_sha256[:12]}, got {current_sha[:12]})"
                    ),
                )
            )
    if manifest.source_tree is not None:
        if source_tree_root is None:
            issues.append(
                ManifestIssue(
                    code="source_tree_not_checked",
                    path="source_tree",
                    message="manifest records a source tree but no source_tree_root was supplied",
                )
            )
        else:
            source_root = Path(source_tree_root)
            try:
                current_tree = fingerprint_tree(
                    source_root,
                    exclude_dir_names=manifest.source_tree.excluded_dirs,
                )
            except (FileNotFoundError, OSError) as exc:
                issues.append(
                    ManifestIssue(
                        code="missing_source_tree",
                        path=str(source_root),
                        message=f"source tree is missing or unreadable: {exc}",
                    )
                )
            else:
                if current_tree.sha256 != manifest.source_tree.sha256:
                    changed = _changed_tree_paths(manifest.source_tree, current_tree)
                    preview = ", ".join(changed[:5])
                    if len(changed) > 5:
                        preview += f", ... ({len(changed)} total)"
                    issues.append(
                        ManifestIssue(
                            code="source_tree_changed",
                            path=preview or "source_tree",
                            message=(
                                "source tree changed since manifest creation "
                                f"(expected {manifest.source_tree.sha256[:12]}, "
                                f"got {current_tree.sha256[:12]})"
                            ),
                        )
                    )
    issues.sort(key=lambda item: (item.code, item.path, item.message))
    return ManifestValidation(issues=tuple(issues))


def _expect_mapping(value: Any, label: str) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise ManifestFormatError(f"{label} must be a JSON object")
    if not all(isinstance(key, str) for key in value):
        raise ManifestFormatError(f"{label} keys must be strings")
    return value


def _expect_str(data: Mapping[str, Any], key: str) -> str:
    value = data.get(key)
    if not isinstance(value, str):
        raise ManifestFormatError(f"manifest field {key!r} must be a string")
    return value


def _expect_int(data: Mapping[str, Any], key: str) -> int:
    value = data.get(key)
    if isinstance(value, bool) or not isinstance(value, int):
        raise ManifestFormatError(f"manifest field {key!r} must be an integer")
    return value
