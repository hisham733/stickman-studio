"""Read-only toolchain inspection and Remotion still-format preflight."""

from __future__ import annotations

import json
import platform
import sys
from pathlib import Path
from typing import Any

from ...utils.files import sha256_file
from ...utils.subprocess import CommandResult, ProcessRunner
from ..capability_cache import CapabilityCache
from ..manifest import ManifestError, canonical_sha256, fingerprint_file, fingerprint_tree
from .dependencies import fingerprint_still_dependencies
from .models import (
    STILLS_SCHEMA_VERSION,
    SUPPORTED_STILL_FORMATS,
    BrowserIdentity,
    StillImageFormat,
    StillsConfig,
    ToolchainFingerprint,
)
from .timeline_safety import analyze_timeline_safety


class ToolchainError(RuntimeError):
    """A required toolchain capability could not be inspected."""


class ToolchainPreflightError(ToolchainError):
    """The installed toolchain cannot render the requested still format."""


_FORMAT_PROBE_SCRIPT = """
const path = require('node:path');
const entry = process.argv[1];
const pkg = require.resolve('@remotion/renderer/package.json', {paths: [entry]});
const mod = require(path.join(path.dirname(pkg), 'dist', 'image-format.js'));
const client = require(require.resolve('@remotion/renderer/client', {paths: [entry]}));
const options = client.BrowserSafeApis.options;
const accepted = [];
for (const format of mod.validStillImageFormats) {
  try {
    options.stillImageFormatOption.getValue({commandLine: {'image-format': format}});
    options.videoImageFormatOption.getValue({commandLine: {'image-format': format}});
    accepted.push(format);
  } catch (err) {}
}
process.stdout.write('STILL_FORMATS=' + JSON.stringify(accepted) + '\\n');
"""


def _package_version(package_json: Path) -> str | None:
    try:
        raw = json.loads(package_json.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if not isinstance(raw, dict):
        return None
    version = raw.get("version")
    return version if isinstance(version, str) and version.strip() else None


def _run_probe(
    runner: ProcessRunner,
    command: list[str],
    *,
    cwd: Path | None,
    timeout: float = 15.0,
) -> CommandResult:
    return runner.run(command, cwd=cwd, timeout=timeout)


def _node_version(
    runner: ProcessRunner, node_binary: str, reasons: list[str]
) -> str:
    try:
        result = _run_probe(runner, [node_binary, "--version"], cwd=None, timeout=10.0)
    except OSError as exc:
        reasons.append(f"node version unavailable: {exc}")
        return "unknown"
    if result.returncode != 0 or result.timed_out or result.cancelled:
        detail = (result.stderr or result.stdout or "").strip()[:200]
        reasons.append(f"node --version failed: {detail or result.returncode}")
        return "unknown"
    version = (result.stdout or result.stderr).strip().splitlines()
    if not version:
        reasons.append("node --version returned no version")
        return "unknown"
    return version[0].strip()


def _managed_browser_version(
    entry_root: Path, node_modules_root: Path | None
) -> tuple[str, Path] | None:
    candidates: list[Path] = [
        entry_root / ".remotion" / "chrome-headless-shell" / "VERSION",
        Path.cwd() / ".remotion" / "chrome-headless-shell" / "VERSION",
        entry_root.parent / ".remotion" / "chrome-headless-shell" / "VERSION",
    ]
    if node_modules_root is not None:
        candidates.append(
            node_modules_root.parent
            / ".remotion"
            / "chrome-headless-shell"
            / "VERSION"
        )
    seen: set[Path] = set()
    for candidate in candidates:
        resolved = candidate.resolve()
        if resolved in seen:
            continue
        seen.add(resolved)
        if not resolved.is_file():
            continue
        try:
            lines = resolved.read_text(encoding="utf-8").splitlines()
        except OSError:
            continue
        for line in lines:
            if line.strip():
                return line.strip(), resolved
    return None


def _detect_browser(
    config: StillsConfig,
    *,
    entry_root: Path,
    node_modules_root: Path | None,
    runner: ProcessRunner,
) -> BrowserIdentity:
    if config.browser_executable is not None:
        executable = Path(config.browser_executable).expanduser().resolve()
        if not executable.is_file():
            return BrowserIdentity(
                status="unknown",
                source=str(executable),
                reason="configured browser executable does not exist",
            )
        try:
            result = _run_probe(runner, [str(executable), "--version"], cwd=None, timeout=10.0)
        except OSError:
            result = None
        if result is not None and result.returncode == 0 and not result.timed_out:
            version_text = (result.stdout or result.stderr or "").strip().splitlines()
            if version_text and version_text[0].strip():
                return BrowserIdentity(
                    status="version",
                    version=version_text[0].strip(),
                    source=str(executable),
                )
        try:
            digest = sha256_file(executable)
        except OSError as exc:
            return BrowserIdentity(
                status="unknown",
                source=str(executable),
                reason=f"unable to identify configured browser: {exc}",
            )
        return BrowserIdentity(
            status="binary_sha256",
            binary_sha256=digest,
            source=str(executable),
        )

    managed = _managed_browser_version(entry_root, node_modules_root)
    if managed is not None:
        version, path = managed
        return BrowserIdentity(
            status="version",
            version=version,
            source=str(path),
        )
    return BrowserIdentity(
        status="unknown",
        reason="no managed browser VERSION or explicit browser executable was found",
    )


def inspect_toolchain(
    config: StillsConfig,
    *,
    runner: ProcessRunner | None = None,
    node_modules_dir: Path | None = None,
    project_root: Path | None = None,
) -> ToolchainFingerprint:
    """Inspect versions, sources, and browser identity without modifying inputs."""
    active_runner = runner or ProcessRunner(
        termination_grace_seconds=config.termination_grace_seconds
    )
    reasons: list[str] = []
    entry_root = Path(config.remotion_entry_root).resolve()
    if node_modules_dir is not None:
        node_modules_root: Path | None = Path(node_modules_dir).resolve()
    else:
        candidate_modules = entry_root / "node_modules"
        node_modules_root = (
            candidate_modules.resolve() if candidate_modules.exists() else None
        )
    if node_modules_root is None or not node_modules_root.is_dir():
        reasons.append("node_modules directory was not found")
        node_modules_root = None

    node_version = _node_version(active_runner, config.node_binary, reasons)

    if node_modules_root is not None:
        remotion_version = _package_version(
            node_modules_root / "remotion" / "package.json"
        )
        cli_version = _package_version(
            node_modules_root / "@remotion" / "cli" / "package.json"
        )
        renderer_dir: Path | None = (
            node_modules_root / "@remotion" / "renderer"
        ).resolve()
    else:
        remotion_version = None
        cli_version = None
        renderer_dir = None
    if remotion_version is None:
        reasons.append("installed remotion package version was not found")
    if cli_version is None:
        reasons.append("installed @remotion/cli package version was not found")

    package_json = entry_root / "package.json"
    package_json_sha: str | None = None
    if package_json.is_file():
        try:
            package_json_sha = fingerprint_file(package_json).sha256
        except OSError as exc:
            reasons.append(f"unable to hash package.json: {exc}")
    else:
        reasons.append("remotion entry package.json was not found")

    lock_candidates: list[Path] = [entry_root / "package-lock.json"]
    if node_modules_root is not None:
        lock_candidates.append(node_modules_root.parent / "package-lock.json")
    lock_path: Path | None = None
    for candidate in lock_candidates:
        if candidate.is_file():
            lock_path = candidate.resolve()
            break
    lock_sha: str | None = None
    if lock_path is not None:
        try:
            lock_sha = fingerprint_file(lock_path).sha256
        except OSError as exc:
            reasons.append(f"unable to hash package-lock.json: {exc}")
    else:
        reasons.append("package-lock.json was not found beside the entry or node_modules")

    renderer_tree_sha = "unknown"
    if renderer_dir is not None and renderer_dir.is_dir():
        try:
            renderer_tree_sha = fingerprint_tree(renderer_dir).sha256
        except (OSError, ManifestError) as exc:
            reasons.append(f"unable to fingerprint @remotion/renderer: {exc}")
    else:
        reasons.append("@remotion/renderer package directory was not found")

    browser = _detect_browser(
        config,
        entry_root=entry_root,
        node_modules_root=node_modules_root,
        runner=active_runner,
    )
    if browser.status == "unknown":
        reasons.append(browser.reason or "browser identity is unknown")

    dependencies = fingerprint_still_dependencies(
        config,
        project_root=project_root,
        package_json_sha256=package_json_sha,
        package_lock_sha256=lock_sha,
    )
    if not dependencies.dependency_complete:
        reasons.extend(
            f"dependency:{item}" for item in dependencies.missing_dependencies
        )
    extra_sources: list[Path] = []
    for configured in config.external_composition_sources:
        candidate = Path(configured).expanduser()
        if not candidate.is_absolute():
            candidate = entry_root / candidate
        extra_sources.append(candidate)
    timeline_safety = analyze_timeline_safety(
        entry_root, extra_source_paths=tuple(extra_sources)
    )

    cache_eligible = not reasons
    reason_text = "; ".join(reasons) if reasons else None
    return ToolchainFingerprint(
        node_version=node_version,
        remotion_version=remotion_version or "unknown",
        remotion_cli_version=cli_version or "unknown",
        package_json_sha256=package_json_sha,
        package_lock_path=str(lock_path) if lock_path is not None else None,
        package_lock_sha256=lock_sha,
        renderer_source_tree_sha256=renderer_tree_sha,
        browser=browser,
        platform_name=sys.platform,
        machine=platform.machine() or "unknown",
        cache_eligible=cache_eligible,
        cache_disabled_reason=reason_text,
        schema_version=STILLS_SCHEMA_VERSION,
        dependencies=dependencies,
        timeline_safety=timeline_safety,
    )


def _format_probe_identity(config: StillsConfig, entry_root: Path) -> dict[str, Any] | None:
    """Return a complete stable build fingerprint for format-probe reuse.

    Any missing/unreadable dependency returns ``None`` so probing proceeds
    normally and the cache fails closed.
    """
    node_modules = entry_root / "node_modules"
    candidates = [
        entry_root / "package.json",
        entry_root / "remotion.config.ts",
        entry_root / "remotion.config.js",
        node_modules / "remotion" / "package.json",
        node_modules / "@remotion" / "cli" / "package.json",
        node_modules / "@remotion" / "renderer" / "package.json",
        node_modules / "@remotion" / "renderer" / "dist" / "image-format.js",
    ]
    hashes: dict[str, str] = {}
    for index, candidate in enumerate(candidates):
        if not candidate.is_file():
            if candidate.name in {"remotion.config.ts", "remotion.config.js"}:
                hashes[f"optional_{index}:{candidate.name}"] = "absent"
                continue
            return None
        try:
            hashes[f"file_{index}:{candidate.name}"] = sha256_file(candidate)
        except OSError:
            return None
    lock_candidates = [entry_root / "package-lock.json", entry_root / "npm-shrinkwrap.json"]
    try:
        resolved_modules = node_modules.resolve()
        lock_candidates.append(resolved_modules.parent / "package-lock.json")
    except OSError:
        pass
    lock_hash = None
    for candidate in lock_candidates:
        if candidate.is_file():
            try:
                lock_hash = sha256_file(candidate)
            except OSError:
                return None
            break
    if lock_hash is None:
        return None
    try:
        resolved_script_hash = canonical_sha256({"probe_script": _FORMAT_PROBE_SCRIPT})
    except Exception:
        return None
    return {
        "schema_version": "1.0",
        "kind": "stills-image-formats-v2",
        "probe_script_sha256": resolved_script_hash,
        "files": hashes,
        "package_lock_sha256": lock_hash,
        "node_binary": str(config.node_binary),
        "platform": platform.system().lower(),
    }


def probe_still_image_formats(
    config: StillsConfig,
    *,
    runner: ProcessRunner | None = None,
    cache_metrics: dict[str, Any] | None = None,
) -> tuple[str, ...]:
    """Ask the installed Remotion renderer which still image formats it accepts."""
    active_runner = runner or ProcessRunner(
        termination_grace_seconds=config.termination_grace_seconds
    )
    entry_root = Path(config.remotion_entry_root).resolve()
    cache = CapabilityCache(
        config.capability_cache_dir, enabled=config.use_capability_cache
    )
    identity = _format_probe_identity(config, entry_root)
    metrics: dict[str, Any] = {
        "cache_hit": False,
        "reason": "identity_incomplete",
        "lookup_ms": 0.0,
        "verification_ms": 0.0,
        "store_ms": 0.0,
        "bytes_read": 0,
        "bytes_written": 0,
    }
    if identity is not None:
        lookup = cache.lookup("stills-image-formats-v2", identity)
        if lookup.metrics is not None:
            metrics.update(lookup.metrics)
        if lookup.hit and lookup.payload is not None:
            formats = lookup.payload.get("formats")
            if isinstance(formats, list) and formats and all(
                isinstance(item, str) and item.strip() for item in formats
            ):
                if cache_metrics is not None:
                    cache_metrics.update(metrics)
                return tuple(formats)
            metrics["reason"] = "invalid_payload"
        elif lookup.reason:
            metrics["reason"] = lookup.reason
    try:
        result = active_runner.run(
            [
                config.node_binary,
                "-e",
                _FORMAT_PROBE_SCRIPT,
                str(entry_root),
            ],
            cwd=entry_root,
            timeout=20.0,
        )
    except OSError as exc:
        raise ToolchainPreflightError(f"could not probe Remotion still formats: {exc}") from exc
    if result.timed_out:
        raise ToolchainPreflightError("Remotion still-format probe timed out")
    if result.cancelled:
        raise ToolchainPreflightError("Remotion still-format probe was cancelled")
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "").strip()[:500]
        raise ToolchainPreflightError(
            f"Remotion still-format probe failed with code {result.returncode}: {detail}"
        )
    payload: Any = None
    for line in reversed((result.stdout or "").splitlines()):
        if line.startswith("STILL_FORMATS="):
            try:
                payload = json.loads(line[len("STILL_FORMATS=") :])
            except json.JSONDecodeError as exc:
                raise ToolchainPreflightError(
                    "Remotion still-format probe returned invalid JSON"
                ) from exc
            break
    if not isinstance(payload, list) or not payload or not all(
        isinstance(item, str) and item.strip() for item in payload
    ):
        raise ToolchainPreflightError(
            "Remotion still-format probe did not return a non-empty string list"
        )
    formats = tuple(payload)
    if identity is not None:
        stored = cache.store(
            "stills-image-formats-v2", identity, {"formats": list(formats)}
        )
        if stored.metrics is not None:
            metrics["store_ms"] = stored.metrics.get("store_ms", 0.0)
            metrics["bytes_written"] = stored.metrics.get("bytes_written", 0)
            if stored.stored:
                metrics["stored"] = True
    if cache_metrics is not None:
        cache_metrics.update(metrics)
    return formats


def ensure_image_format_supported(
    image_format: str, installed_formats: tuple[str, ...]
) -> StillImageFormat:
    if image_format not in SUPPORTED_STILL_FORMATS:
        raise ToolchainPreflightError(
            f"image format {image_format!r} is not enabled by Stage 3 "
            f"(enabled: {', '.join(SUPPORTED_STILL_FORMATS)})"
        )
    if image_format not in installed_formats:
        raise ToolchainPreflightError(
            f"requested image format {image_format!r} is not supported by the "
            f"installed Remotion renderer (available: {', '.join(installed_formats)})"
        )
    return image_format
