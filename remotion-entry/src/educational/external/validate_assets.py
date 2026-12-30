#!/usr/bin/env python3
"""Validate imported educational SVG assets, components, catalog and manifest.

Checks (stdlib only):
  1. MANIFEST.sha256 matches every vendored file and no unexpected files exist.
  2. All 139 SVGs pass a static security scan (no scripts, event handlers,
     foreignObject, doctypes/entities, iframes/objects/embeds/images, non-fragment
     links, remote CSS urls, @font-face/@import, javascript:).
  3. Catalog entries reference existing files, licenses and pinned commits;
     attribution requirements are present.

Exit code 0 = all checks pass; 1 = failures printed.
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path

EXT = Path(__file__).resolve().parent
REPO = EXT.parents[3]
CATALOG = EXT / "catalog.json"
MANIFEST = EXT / "MANIFEST.sha256"

ALLOWED_LICENSES = {"CC-BY-4.0", "CC0-1.0", "MIT"}
COMMIT_RE = re.compile(r"^[0-9a-f]{40}$")
# Security patterns forbidden in sanitized SVGs (case-insensitive).
FORBIDDEN = [
    ("script element", re.compile(r"<\s*script\b", re.I)),
    ("event handler attribute", re.compile(r"\s+on[a-z]+\s*=", re.I)),
    ("foreignObject", re.compile(r"foreignObject", re.I)),
    ("DOCTYPE", re.compile(r"<!DOCTYPE", re.I)),
    ("ENTITY", re.compile(r"<!ENTITY", re.I)),
    ("javascript URL", re.compile(r"javascript\s*:", re.I)),
    ("iframe element", re.compile(r"<\s*iframe\b", re.I)),
    ("object element", re.compile(r"<\s*object\b", re.I)),
    ("embed element", re.compile(r"<\s*embed\b", re.I)),
    ("image element", re.compile(r"<\s*image\b", re.I)),
    ("@import", re.compile(r"@import", re.I)),
    ("@font-face", re.compile(r"@font-face", re.I)),
    ("remote css url", re.compile(r"url\(\s*[\"']?\s*(?:https?:)?//", re.I)),
    ("css expression", re.compile(r"expression\s*\(", re.I)),
    ("css behavior", re.compile(r"behavior\s*:", re.I)),
    ("external href", re.compile(r"\s(?:xlink:)?href\s*=\s*[\"'](?!#)", re.I)),
    ("remote xlink", re.compile(r"xlink:href\s*=\s*[\"'](?!#)", re.I)),
]


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check_manifest(errors: list[str]) -> int:
    if not MANIFEST.exists():
        errors.append("MANIFEST.sha256 is missing")
        return 0
    recorded: dict[str, str] = {}
    for line_no, line in enumerate(MANIFEST.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip():
            continue
        parts = line.split("  ", 1)
        if len(parts) != 2:
            errors.append(f"MANIFEST.sha256:{line_no}: malformed line")
            continue
        digest, rel = parts
        recorded[rel] = digest
    actual = {
        p.relative_to(EXT).as_posix(): p
        for p in EXT.rglob("*")
        if p.is_file() and p.name != "MANIFEST.sha256" and "__pycache__" not in p.parts
    }
    for rel, path in sorted(actual.items()):
        if rel not in recorded:
            errors.append(f"manifest missing entry: {rel}")
        elif sha256(path) != recorded[rel]:
            errors.append(f"checksum mismatch: {rel}")
    for rel in sorted(set(recorded) - set(actual)):
        errors.append(f"manifest entry file absent: {rel}")
    return len(actual)


def check_svg_security(path: Path, errors: list[str]) -> None:
    text = path.read_text(encoding="utf-8")
    if "<svg" not in text[:500] and "<svg" not in text:
        errors.append(f"{path.name}: missing <svg> root")
    if "xmlns=\"http://www.w3.org/2000/svg\"" not in text:
        errors.append(f"{path.name}: missing SVG xmlns")
    for label, pattern in FORBIDDEN:
        if pattern.search(text):
            errors.append(f"{path.name}: forbidden {label}")
    # Non-fragment href/xlink:href values are not allowed (checked more directly).
    for m in re.finditer(r"(?:xlink:)?href\s*=\s*([\"'])(.*?)\1", text, re.I | re.S):
        if not m.group(2).strip().startswith("#"):
            errors.append(f"{path.name}: non-fragment href value")


def check_catalog(errors: list[str]) -> tuple[int, int, int]:
    if not CATALOG.exists():
        errors.append("catalog.json is missing")
        return 0, 0, 0
    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    assets = catalog.get("assets", [])
    components = catalog.get("components", [])
    ids = [e.get("id") for e in assets + components]
    if len(ids) != len(set(ids)):
        errors.append("catalog has duplicate ids")
    required = ["id", "name", "category", "keywords", "path", "source", "license", "license_file", "attribution"]
    for entry in assets + components:
        kind = "component" if entry in components else "asset"
        for field in required:
            if not entry.get(field):
                errors.append(f"catalog {kind} {entry.get('id', '?')}: missing {field}")
        source = entry.get("source", {})
        if not source.get("repository"):
            errors.append(f"catalog {entry.get('id')}: missing repository")
        if not COMMIT_RE.match(source.get("commit", "")):
            errors.append(f"catalog {entry.get('id')}: commit is not a pinned 40-char hash")
        if not source.get("source_path"):
            errors.append(f"catalog {entry.get('id')}: missing source_path")
        if entry.get("license") not in ALLOWED_LICENSES:
            errors.append(f"catalog {entry.get('id')}: disallowed license {entry.get('license')}")
        for field in ("path", "license_file"):
            target = REPO / entry.get(field, "")
            if not target.is_file() or target.stat().st_size == 0:
                errors.append(f"catalog {entry.get('id')}: missing file {entry.get(field)}")
        if kind == "asset":
            target = REPO / entry.get("path", "")
            if not target.is_file():
                errors.append(f"catalog {entry.get('id')}: missing SVG")
            elif target.suffix.lower() != ".svg":
                errors.append(f"catalog {entry.get('id')}: asset is not SVG")
        else:
            if not entry.get("usage") or not entry.get("props"):
                errors.append(f"catalog component {entry.get('id')}: missing props/usage")
    # Every vendored SVG must be catalogued.
    svg_files = {
        p.relative_to(REPO).as_posix()
        for p in EXT.rglob("*.svg")
    }
    catalogued = {entry.get("path") for entry in assets}
    for missing in sorted(svg_files - catalogued):
        errors.append(f"SVG not in catalog: {missing}")
    for extra in sorted(catalogued - svg_files):
        errors.append(f"catalog path is not a vendored SVG: {extra}")
    expected = catalog.get("counts", {})
    if expected.get("assets") != len(assets) or expected.get("components") != len(components):
        errors.append("catalog counts do not match entries")
    if len(assets) != 139 or len(components) != 5:
        errors.append(f"unexpected totals: assets={len(assets)} components={len(components)}")
    reusable = catalog.get("reusable_components", [])
    if not isinstance(reusable, list) or not reusable:
        errors.append("catalog reusable_components missing")
    valid_renderers = {"svg", "webgl2", "hybrid"}
    for entry in reusable:
        for field in (
            "id", "name", "category", "renderer_compatibility", "keywords", "path",
            "dependencies", "description", "usage", "attribution",
        ):
            if field not in entry or entry.get(field) in (None, ""):
                errors.append(f"reusable component {entry.get('id', '?')}: missing {field}")
        path = REPO / str(entry.get("path", ""))
        if not path.is_file() or path.stat().st_size == 0:
            errors.append(
                f"reusable component {entry.get('id')}: missing file {entry.get('path')}"
            )
        compat = entry.get("renderer_compatibility", [])
        if not isinstance(compat, list) or not compat or not set(compat) <= valid_renderers:
            errors.append(
                f"reusable component {entry.get('id')}: invalid renderer_compatibility"
            )
    return len(assets), len(components), len(svg_files)


def main() -> int:
    errors: list[str] = []
    manifest_files = check_manifest(errors)
    assets = sorted((EXT / "assets").rglob("*.svg"))
    for svg in assets:
        check_svg_security(svg, errors)
    asset_count, component_count, svg_count = check_catalog(errors)
    if errors:
        print(f"FAIL: {len(errors)} issue(s)")
        for err in errors[:50]:
            print(f"  - {err}")
        if len(errors) > 50:
            print(f"  ... and {len(errors) - 50} more")
        return 1
    print(
        f"PASS: {manifest_files} manifest files verified; "
        f"{svg_count} SVGs sanitized/clean; "
        f"{asset_count} assets + {component_count} components catalogued"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
