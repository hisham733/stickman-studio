"""Python bridge to the persistent Remotion bundle cache for Stage 6 renders."""

from __future__ import annotations

import json
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from ...utils.subprocess import ProcessRunner
from ..journal import redact_text
from .models import RenderSettings

REPO_ROOT = Path(__file__).resolve().parents[4]
BUNDLE_CACHE_SCRIPT = REPO_ROOT / "remotion-entry" / "scripts" / "bundle-cache.cjs"
BUNDLE_RESULT_PREFIX = "BUNDLE_RESULT="


@dataclass(frozen=True)
class BundlePreparation:
    serve_url: str | None = None
    used: bool = False
    source: str = "fallback_direct"
    metrics: dict[str, Any] = field(default_factory=dict)
    error: str | None = None


def _bundle_cache_compatible(settings: RenderSettings) -> bool:
    if settings.remotion_entry_root is None or settings.remotion_entry is None:
        return False
    entry_root = Path(settings.remotion_entry_root).expanduser().resolve()
    if not BUNDLE_CACHE_SCRIPT.is_file():
        return False
    if not (entry_root / "node_modules" / "@remotion" / "bundler").exists():
        return False
    if not Path(settings.remotion_entry).expanduser().is_file():
        return False
    return True


def _parse_bundle_result(stdout: str) -> dict[str, Any] | None:
    for line in reversed(stdout.splitlines()):
        stripped = line.strip()
        if not stripped.startswith(BUNDLE_RESULT_PREFIX):
            continue
        try:
            parsed = json.loads(stripped[len(BUNDLE_RESULT_PREFIX) :])
        except json.JSONDecodeError:
            return None
        return parsed if isinstance(parsed, dict) else None
    return None


def prepare_stage6_bundle(
    settings: RenderSettings,
    *,
    runner: ProcessRunner,
    cancel_event: threading.Event | None = None,
) -> BundlePreparation:
    """Resolve an explicitly supplied serve URL or prepare/reuse a bundle."""
    if settings.serve_url:
        return BundlePreparation(
            serve_url=settings.serve_url,
            used=True,
            source="explicit_serve_url",
            metrics={"cache_hit": None, "reason": "explicit_serve_url"},
        )
    if not settings.bundle_cache_enabled:
        return BundlePreparation(
            source="disabled",
            metrics={"cache_hit": False, "reason": "cache_disabled"},
        )
    if not _bundle_cache_compatible(settings):
        return BundlePreparation(
            source="fallback_incompatible",
            metrics={"cache_hit": False, "reason": "bundle_cache_incompatible"},
        )
    assert settings.remotion_entry_root is not None
    assert settings.remotion_entry is not None
    entry_root = Path(settings.remotion_entry_root).expanduser().resolve()
    command = [
        settings.node_binary,
        str(BUNDLE_CACHE_SCRIPT),
        "prepare",
        "--entry",
        str(Path(settings.remotion_entry).expanduser().resolve()),
        "--root-dir",
        str(entry_root),
        "--node-modules-root",
        str(entry_root / "node_modules"),
    ]
    if settings.bundle_cache_dir is not None:
        command.extend(
            ["--cache-dir", str(Path(settings.bundle_cache_dir).expanduser().resolve())]
        )
    if cancel_event is not None and cancel_event.is_set():
        runner.cancel()
    result = runner.run(
        command,
        cwd=entry_root,
        timeout=settings.timeout_seconds,
    )
    parsed = _parse_bundle_result(result.stdout or "")
    metrics: dict[str, Any] = {}
    if parsed is not None and isinstance(parsed.get("metrics"), dict):
        metrics = dict(parsed["metrics"])
    if result.cancelled:
        return BundlePreparation(
            source="cancelled",
            metrics=metrics,
            error="bundle cache preparation was cancelled",
        )
    if result.timed_out:
        return BundlePreparation(
            source="fallback_direct",
            metrics=metrics,
            error="bundle cache preparation timed out",
        )
    if (
        result.returncode == 0
        and parsed is not None
        and parsed.get("available") is True
        and isinstance(parsed.get("serve_url"), str)
        and parsed["serve_url"]
    ):
        metrics["cache_hit"] = bool(parsed.get("cache_hit"))
        metrics["reason"] = parsed.get("reason")
        metrics["source"] = "bundle_cache"
        return BundlePreparation(
            serve_url=parsed["serve_url"],
            used=True,
            source="bundle_cache",
            metrics=metrics,
        )
    reason = (
        str(parsed.get("reason"))
        if parsed is not None and parsed.get("reason")
        else (
            redact_text((result.stderr or result.stdout or "").strip()[-500:])
            or f"bundle cache exited with code {result.returncode}"
        )
    )
    metrics["cache_hit"] = False
    metrics["reason"] = reason
    metrics["source"] = "fallback_direct"
    return BundlePreparation(
        source="fallback_direct",
        metrics=metrics,
        error=reason,
    )
