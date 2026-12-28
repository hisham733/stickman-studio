"""Unit tests for read-only toolchain fingerprints and format preflight."""

from __future__ import annotations

import json
import os
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest

from stickman_studio.pipeline.stills.models import StillsConfig
from stickman_studio.pipeline.stills.toolchain import (
    ToolchainPreflightError,
    ensure_image_format_supported,
    inspect_toolchain,
    probe_still_image_formats,
)
from stickman_studio.utils.subprocess import CommandResult, ProcessRunner


class StubRunner(ProcessRunner):
    def __init__(self, handler: Callable[[list[str]], CommandResult]) -> None:
        super().__init__()
        self.handler = handler
        self.calls: list[list[str]] = []

    def run(
        self,
        command: list[str],
        *,
        cwd: Path | None = None,
        env: dict[str, str] | None = None,
        timeout: float | None = None,
    ) -> CommandResult:
        self.calls.append(list(command))
        return self.handler(list(command))


def _ok(command: list[str], stdout: str = "") -> CommandResult:
    return CommandResult(
        command=command, returncode=0, stdout=stdout, stderr=""
    )


def _node_runner(node_version: str = "v20.19.6", browser_version: str | None = None) -> StubRunner:
    def handler(command: list[str]) -> CommandResult:
        if command[0] == "node" and command[1:] == ["--version"]:
            return _ok(command, node_version + "\n")
        if browser_version is not None and len(command) >= 2 and command[1] == "--version":
            return _ok(command, browser_version + "\n")
        return CommandResult(command=command, returncode=1, stderr="unexpected command")

    return StubRunner(handler)


def _write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def _toolchain_tree(tmp_path: Path, *, lock: bool = True, browser: bool = True):
    entry = tmp_path / "entry"
    external = tmp_path / "external"
    modules = external / "node_modules"
    _write(entry / "package.json", json.dumps({"name": "entry", "version": "0.1.0"}))
    _write(
        modules / "remotion" / "package.json",
        json.dumps({"name": "remotion", "version": "4.0.534"}),
    )
    _write(
        modules / "@remotion" / "cli" / "package.json",
        json.dumps({"name": "@remotion/cli", "version": "4.0.534"}),
    )
    _write(
        modules / "@remotion" / "renderer" / "dist" / "image-format.js",
        "exports.validStillImageFormats = ['png', 'jpeg', 'pdf', 'webp'];\n",
    )
    _write(
        modules / "@remotion" / "renderer" / "package.json",
        json.dumps({"name": "@remotion/renderer", "version": "4.0.534"}),
    )
    _write(entry / "src" / "index.ts", "// entry\n")
    _write(entry / "remotion.config.ts", "// config\n")
    _write(entry / "public" / "font.woff2", "fake-font")
    if lock:
        _write(external / "package-lock.json", json.dumps({"lockfileVersion": 3}))
    os.symlink(modules, entry / "node_modules")
    if browser:
        _write(
            entry / ".remotion" / "chrome-headless-shell" / "VERSION",
            "157.0.8080.0-remotion-v3\n",
        )
    return entry, external, modules


def _config(entry: Path, **overrides: Any) -> StillsConfig:
    values: dict[str, Any] = {
        "remotion_cli": entry / "cli.js",
        "remotion_entry": entry / "src" / "index.ts",
        "remotion_entry_root": entry,
    }
    values.update(overrides)
    return StillsConfig(**values)


def test_inspect_toolchain_resolves_symlinked_modules_and_external_lock(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    entry, external, modules = _toolchain_tree(tmp_path)
    runner = _node_runner()
    fingerprint = inspect_toolchain(_config(entry), runner=runner)
    assert fingerprint.node_version == "v20.19.6"
    assert fingerprint.remotion_version == "4.0.534"
    assert fingerprint.remotion_cli_version == "4.0.534"
    assert fingerprint.package_json_sha256 is not None
    assert fingerprint.package_lock_path == str((external / "package-lock.json").resolve())
    assert fingerprint.package_lock_sha256 is not None
    assert fingerprint.renderer_source_tree_sha256 != "unknown"
    assert fingerprint.browser.status == "version"
    assert fingerprint.browser.version == "157.0.8080.0-remotion-v3"
    assert fingerprint.platform_name
    assert fingerprint.machine
    assert fingerprint.cache_eligible is True
    assert fingerprint.cache_disabled_reason is None
    assert fingerprint.schema_version == "1.0"

    before = fingerprint.renderer_source_tree_sha256
    _write(
        modules / "@remotion" / "renderer" / "dist" / "image-format.js",
        "exports.validStillImageFormats = ['png'];\n",
    )
    changed = inspect_toolchain(_config(entry), runner=runner)
    assert changed.renderer_source_tree_sha256 != before
    assert changed.cache_eligible is True


def test_missing_lock_disables_cache_and_is_explicit(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    entry, _, _ = _toolchain_tree(tmp_path, lock=False)
    fingerprint = inspect_toolchain(_config(entry), runner=_node_runner())
    assert fingerprint.cache_eligible is False
    assert fingerprint.cache_disabled_reason is not None
    assert "package-lock.json" in fingerprint.cache_disabled_reason
    assert fingerprint.package_lock_sha256 is None


def test_missing_browser_disables_cache_and_is_explicit(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    entry, _, _ = _toolchain_tree(tmp_path, browser=False)
    fingerprint = inspect_toolchain(_config(entry), runner=_node_runner())
    assert fingerprint.browser.status == "unknown"
    assert fingerprint.cache_eligible is False
    assert fingerprint.cache_disabled_reason is not None
    assert "browser" in fingerprint.cache_disabled_reason


def test_configured_browser_uses_version_then_binary_hash(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    entry, _, _ = _toolchain_tree(tmp_path, browser=False)
    chrome = tmp_path / "chrome"
    _write(chrome, "fake-browser-binary")
    config = _config(entry, browser_executable=chrome)

    versioned = inspect_toolchain(
        config, runner=_node_runner(browser_version="Chrome 157.0")
    )
    assert versioned.browser.status == "version"
    assert versioned.browser.version == "Chrome 157.0"
    assert versioned.browser.source == str(chrome.resolve())
    assert versioned.cache_eligible is True

    def failing_version(command: list[str]) -> CommandResult:
        if command == ["node", "--version"]:
            return _ok(command, "v20.19.6\n")
        return CommandResult(command=command, returncode=1, stderr="unsupported")

    hashed = inspect_toolchain(config, runner=StubRunner(failing_version))
    assert hashed.browser.status == "binary_sha256"
    assert hashed.browser.binary_sha256 is not None
    assert hashed.cache_eligible is True


def test_failed_node_version_disables_cache_without_modifying_files(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    entry, _, _ = _toolchain_tree(tmp_path)
    package_before = (entry / "package.json").read_bytes()

    def failing_node(command: list[str]) -> CommandResult:
        return CommandResult(command=command, returncode=1, stderr="node missing")

    fingerprint = inspect_toolchain(_config(entry), runner=StubRunner(failing_node))
    assert fingerprint.node_version == "unknown"
    assert fingerprint.cache_eligible is False
    assert "node --version failed" in (fingerprint.cache_disabled_reason or "")
    assert (entry / "package.json").read_bytes() == package_before


def test_probe_still_formats_uses_installed_renderer_json(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    entry, _, _ = _toolchain_tree(tmp_path)
    runner = StubRunner(
        lambda command: _ok(
            command, 'noise\nSTILL_FORMATS=["png","jpeg","pdf","webp"]\n'
        )
    )
    formats = probe_still_image_formats(_config(entry), runner=runner)
    assert formats == ("png", "jpeg", "pdf", "webp")
    assert len(runner.calls) == 1
    assert runner.calls[0][1] == "-e"
    assert runner.calls[0][-1] == str(entry.resolve())
    assert ensure_image_format_supported("png", formats) == "png"
    assert ensure_image_format_supported("jpeg", formats) == "jpeg"
    assert ensure_image_format_supported("webp", formats) == "webp"


@pytest.mark.parametrize(
    ("command_result", "message"),
    [
        (CommandResult(command=[], returncode=2, stderr="probe failed"), "failed"),
        (CommandResult(command=[], returncode=0, stdout="STILL_FORMATS=[broken]"), "invalid JSON"),
        (CommandResult(command=[], returncode=0, stdout="no marker"), "non-empty string list"),
        (
            CommandResult(command=[], returncode=0, stdout='STILL_FORMATS=["png",""]'),
            "non-empty string list",
        ),
    ],
)
def test_probe_failures_are_explicit(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    command_result: CommandResult,
    message: str,
) -> None:
    monkeypatch.chdir(tmp_path)
    entry, _, _ = _toolchain_tree(tmp_path)
    runner = StubRunner(lambda command: command_result)
    with pytest.raises(ToolchainPreflightError, match=message):
        probe_still_image_formats(_config(entry), runner=runner)


def test_unenabled_and_unavailable_formats_are_rejected() -> None:
    installed = ("png", "jpeg", "pdf", "webp")
    with pytest.raises(ToolchainPreflightError, match="not enabled by Stage 3"):
        ensure_image_format_supported("pdf", installed)
    with pytest.raises(ToolchainPreflightError, match="not enabled by Stage 3"):
        ensure_image_format_supported("gif", installed)
    with pytest.raises(ToolchainPreflightError, match="installed Remotion renderer"):
        ensure_image_format_supported("webp", ("png", "jpeg"))
