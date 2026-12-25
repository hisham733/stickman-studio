"""Unit tests for canonical hashing, manifests, and stale-input validation."""

from __future__ import annotations

import copy
import hashlib
import json
import os
from pathlib import Path

import pytest

from stickman_studio.models import Project
from stickman_studio.pipeline.manifest import (
    ExecutionManifest,
    ManifestFormatError,
    ManifestStaleError,
    build_manifest,
    canonical_json_bytes,
    canonical_sha256,
    fingerprint_file,
    fingerprint_tree,
    load_manifest,
    project_fingerprint,
    validate_manifest,
    write_manifest,
)


def project_data() -> dict:
    return {
        "id": "demo",
        "title": "Demo Production",
        "mode": "comedy",
        "characters": {
            "a": {"id": "a", "name": "A"},
            "b": {"id": "b", "name": "B"},
        },
        "scenes": [
            {
                "id": "s1",
                "backend": "comedy",
                "characters": ["a", "b"],
                "comedy": {
                    "cast": ["a", "b"],
                    "lines": [{"who": "a", "say": "Hello."}],
                },
            }
        ],
    }


def make_artifact(tmp_path: Path) -> dict[str, Path]:
    project_path = tmp_path / "project.json"
    project_path.write_text(json.dumps(project_data()), encoding="utf-8")
    source_root = tmp_path / "source"
    (source_root / "nested").mkdir(parents=True)
    (source_root / "Scene.tsx").write_text("export const Scene = 1;\n", encoding="utf-8")
    (source_root / "nested" / "util.ts").write_text("export const x = 1;\n", encoding="utf-8")
    (source_root / "node_modules").mkdir()
    (source_root / "node_modules" / "ignored.js").write_text("ignored", encoding="utf-8")
    output = tmp_path / "out" / "final.mp4"
    output.parent.mkdir()
    output.write_bytes(b"video-v1")
    return {
        "project": project_path,
        "source": source_root,
        "output": output,
    }


def test_canonical_hash_is_order_independent_and_value_sensitive() -> None:
    first = {"b": [1, 2], "a": {"y": 2, "x": 1}}
    second = {"a": {"x": 1, "y": 2}, "b": [1, 2]}
    assert canonical_json_bytes(first) == canonical_json_bytes(second)
    assert canonical_sha256(first) == canonical_sha256(second)
    assert canonical_sha256(first) != canonical_sha256({"a": 1})


def test_fingerprint_file_hashes_content_and_relativizes_path(tmp_path: Path) -> None:
    path = tmp_path / "assets" / "line.txt"
    path.parent.mkdir()
    path.write_text("hello", encoding="utf-8")
    fp = fingerprint_file(path, root=tmp_path)
    assert fp.path == "assets/line.txt"
    assert fp.size_bytes == 5
    assert fp.sha256 == hashlib.sha256(b"hello").hexdigest()
    assert fingerprint_file(path, root=tmp_path) == fp
    path.write_text("hello!", encoding="utf-8")
    changed = fingerprint_file(path, root=tmp_path)
    assert not fp.matches(changed)


def test_fingerprint_tree_is_stable_excludes_generated_dirs_and_tracks_symlinks(
    tmp_path: Path,
) -> None:
    root = tmp_path / "tree"
    (root / "sub").mkdir(parents=True)
    (root / "a.tsx").write_text("a", encoding="utf-8")
    (root / "sub" / "b.tsx").write_text("b", encoding="utf-8")
    (root / "node_modules").mkdir()
    (root / "node_modules" / "pkg.js").write_text("ignored", encoding="utf-8")
    tree = fingerprint_tree(root)
    assert [item.path for item in tree.files] == ["a.tsx", "sub/b.tsx"]
    assert tree.sha256 == fingerprint_tree(root).sha256
    (root / "sub" / "b.tsx").write_text("changed", encoding="utf-8")
    assert fingerprint_tree(root).sha256 != tree.sha256

    link = root / "link.tsx"
    os.symlink("a.tsx", link)
    with_link = fingerprint_tree(root)
    assert with_link.symlinks[0].path == "link.tsx"
    assert with_link.symlinks[0].target == "a.tsx"
    assert with_link.sha256 != tree.sha256
    link.unlink()
    os.symlink("sub/b.tsx", link)
    assert fingerprint_tree(root).sha256 != with_link.sha256


def test_project_fingerprint_uses_validated_canonical_model(tmp_path: Path) -> None:
    model = Project.model_validate(project_data())
    from_model = project_fingerprint(model)
    from_dict = project_fingerprint(project_data())
    project_path = tmp_path / "project.json"
    project_path.write_text(json.dumps(project_data()), encoding="utf-8")
    from_path = project_fingerprint(project_path)
    assert from_model == from_dict == from_path
    modified = project_data()
    modified["title"] = "Demo Production v2"
    assert project_fingerprint(modified) != from_model


def test_build_write_load_and_validate_fresh_manifest(tmp_path: Path) -> None:
    artifact = make_artifact(tmp_path)
    manifest = build_manifest(
        run_id="run-1",
        project=artifact["project"],
        artifact_root=tmp_path,
        input_paths=[Path("project.json")],
        output_paths=[Path("out/final.mp4")],
        source_tree_root=artifact["source"],
        metadata={"backend": "remotion"},
    )
    assert manifest.project_id == "demo"
    assert manifest.inputs[0].path == "project.json"
    assert manifest.outputs[0].path == "out/final.mp4"
    assert manifest.source_tree is not None
    manifest_path = tmp_path / "manifest.json"
    write_manifest(manifest, manifest_path)
    loaded = load_manifest(manifest_path)
    assert loaded == manifest
    result = validate_manifest(
        loaded,
        artifact_root=tmp_path,
        source_tree_root=artifact["source"],
        current_project=artifact["project"],
    )
    assert result.ok
    assert result.issues == ()
    result.raise_for_issues()


def test_validation_detects_changed_and_missing_inputs_outputs_and_project(
    tmp_path: Path,
) -> None:
    artifact = make_artifact(tmp_path)
    manifest = build_manifest(
        run_id="run-2",
        project=artifact["project"],
        artifact_root=tmp_path,
        input_paths=[artifact["project"]],
        output_paths=[artifact["output"]],
    )
    artifact["project"].write_text(
        json.dumps(project_data()).replace("Demo Production", "Changed"),
        encoding="utf-8",
    )
    artifact["output"].write_bytes(b"video-v2")
    result = validate_manifest(
        manifest,
        artifact_root=tmp_path,
        current_project=artifact["project"],
    )
    codes = {issue.code for issue in result.issues}
    assert codes == {"changed_input", "changed_output", "project_changed"}
    assert not result.ok
    with pytest.raises(ManifestStaleError) as exc_info:
        result.raise_for_issues()
    assert {issue.code for issue in exc_info.value.issues} == codes

    artifact["project"].unlink()
    artifact["output"].unlink()
    missing = validate_manifest(manifest, artifact_root=tmp_path)
    assert {issue.code for issue in missing.issues} == {
        "missing_input",
        "missing_output",
    }


def test_validation_detects_source_tree_changes_and_missing_root(tmp_path: Path) -> None:
    artifact = make_artifact(tmp_path)
    manifest = build_manifest(
        run_id="run-3",
        project=artifact["project"],
        artifact_root=tmp_path,
        input_paths=[artifact["project"]],
        output_paths=[artifact["output"]],
        source_tree_root=artifact["source"],
    )
    assert manifest.source_tree is not None
    changed_source = Path(artifact["source"]) / "nested" / "util.ts"
    changed_source.write_text("export const x = 2;\n", encoding="utf-8")
    result = validate_manifest(
        manifest,
        artifact_root=tmp_path,
        source_tree_root=artifact["source"],
    )
    assert not result.ok
    assert [issue.code for issue in result.issues] == ["source_tree_changed"]
    assert result.issues[0].path == "nested/util.ts"

    no_root = validate_manifest(manifest, artifact_root=tmp_path)
    assert [issue.code for issue in no_root.issues] == ["source_tree_not_checked"]

    missing = validate_manifest(
        manifest,
        artifact_root=tmp_path,
        source_tree_root=tmp_path / "does-not-exist",
    )
    assert [issue.code for issue in missing.issues] == ["missing_source_tree"]


def test_manifest_parsing_rejects_tampered_tree_digest(tmp_path: Path) -> None:
    artifact = make_artifact(tmp_path)
    manifest = build_manifest(
        run_id="run-4",
        project=artifact["project"],
        artifact_root=tmp_path,
        input_paths=[artifact["project"]],
        output_paths=[artifact["output"]],
        source_tree_root=artifact["source"],
    )
    payload = copy.deepcopy(manifest.to_dict())
    assert payload["source_tree"] is not None
    payload["source_tree"]["sha256"] = "0" * 64
    with pytest.raises(ManifestFormatError, match="digest"):
        ExecutionManifest.from_dict(payload)


def test_manifest_rejects_invalid_payloads(tmp_path: Path) -> None:
    artifact = make_artifact(tmp_path)
    manifest = build_manifest(
        run_id="run-5",
        project=artifact["project"],
        artifact_root=tmp_path,
        input_paths=[artifact["project"]],
        output_paths=[artifact["output"]],
    )
    payload = manifest.to_dict()
    payload["schema_version"] = "999"
    with pytest.raises(ManifestFormatError, match="schema_version"):
        ExecutionManifest.from_dict(payload)
    bad_path = tmp_path / "bad-manifest.json"
    bad_path.write_text("{not json", encoding="utf-8")
    with pytest.raises(ManifestFormatError, match="invalid manifest JSON"):
        load_manifest(bad_path)
