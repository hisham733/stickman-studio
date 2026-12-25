"""FFmpeg/FFprobe capability detection and toolchain fingerprints for Stage 5."""

from __future__ import annotations

import json
import re
import shutil
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ...utils.files import atomic_write_json
from ...utils.subprocess import ProcessRunner
from ..manifest import canonical_sha256
from .errors import AudioToolchainError
from .models import AudioToolConfig

REQUIRED_FILTERS = ("ebur128", "loudnorm", "astats", "silencedetect")
REQUIRED_ENCODERS = ("aac", "pcm_s16le")
REQUIRED_MUXERS = ("framemd5", "mp4", "ipod")


@dataclass(frozen=True)
class AudioToolchain:
    ffmpeg_version: str
    ffprobe_version: str
    filters: tuple[str, ...]
    encoders: tuple[str, ...]
    muxers: tuple[str, ...]
    fingerprint: str
    missing: tuple[str, ...] = ()

    @property
    def cache_eligible(self) -> bool:
        return not self.missing

    def to_dict(self) -> dict[str, Any]:
        return {
            "ffmpeg_version": self.ffmpeg_version,
            "ffprobe_version": self.ffprobe_version,
            "filters": list(self.filters),
            "encoders": list(self.encoders),
            "muxers": list(self.muxers),
            "fingerprint": self.fingerprint,
            "missing": list(self.missing),
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> AudioToolchain:
        return cls(
            ffmpeg_version=str(data["ffmpeg_version"]),
            ffprobe_version=str(data["ffprobe_version"]),
            filters=tuple(str(v) for v in data["filters"]),
            encoders=tuple(str(v) for v in data["encoders"]),
            muxers=tuple(str(v) for v in data["muxers"]),
            fingerprint=str(data["fingerprint"]),
            missing=tuple(str(v) for v in data.get("missing", [])),
        )


def _binary_signature(binary: str) -> dict[str, Any] | None:
    candidate = Path(binary).expanduser()
    if candidate.is_file():
        resolved = candidate.resolve()
    else:
        found = shutil.which(binary)
        if found is None:
            return None
        resolved = Path(found).resolve()
    try:
        stat = resolved.stat()
    except OSError:
        return None
    return {
        "path": str(resolved),
        "size_bytes": stat.st_size,
        "mtime_ns": stat.st_mtime_ns,
    }


def _cache_signature(tools: AudioToolConfig) -> dict[str, Any] | None:
    ffmpeg = _binary_signature(tools.ffmpeg_binary)
    ffprobe = _binary_signature(tools.ffprobe_binary)
    if ffmpeg is None or ffprobe is None:
        return None
    return {"ffmpeg": ffmpeg, "ffprobe": ffprobe}


def _run_text(runner: ProcessRunner, command: list[str], *, timeout: float, label: str) -> str:
    try:
        result = runner.run(command, timeout=timeout)
    except OSError as exc:
        raise AudioToolchainError(
            f"{label} could not be executed: {exc}", code="toolchain_missing"
        ) from exc
    if result.timed_out:
        raise AudioToolchainError(f"{label} timed out", code="toolchain_timeout")
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "").strip()[:300]
        raise AudioToolchainError(
            f"{label} failed with code {result.returncode}: {detail}",
            code="toolchain_failed",
        )
    return result.stdout or result.stderr or ""


def _version_line(text: str) -> str:
    for line in text.splitlines():
        stripped = line.strip()
        if stripped:
            return stripped
    return "unknown"


def _parse_available(text: str, required: tuple[str, ...]) -> tuple[str, ...]:
    available: list[str] = []
    for line in text.splitlines():
        for name in required:
            if name in available:
                continue
            if re.search(rf"(^|\s){re.escape(name)}(\s|$)", line):
                available.append(name)
    return tuple(name for name in required if name in available)


def inspect_audio_toolchain(
    tools: AudioToolConfig | None = None,
    *,
    runner: ProcessRunner | None = None,
    cache_path: Path | None = None,
) -> AudioToolchain:
    cfg = tools or AudioToolConfig()
    active = runner or ProcessRunner()
    signature = _cache_signature(cfg)
    if cache_path is not None and cache_path.is_file() and signature is not None:
        try:
            raw = json.loads(cache_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            raw = None
        if (
            isinstance(raw, dict)
            and raw.get("schema_version") == "1.0"
            and raw.get("signature") == signature
            and isinstance(raw.get("toolchain"), dict)
        ):
            try:
                cached = AudioToolchain.from_dict(raw["toolchain"])
            except (KeyError, TypeError, ValueError):
                cached = None
            if cached is not None:
                return cached
    ffmpeg_version = _version_line(
        _run_text(
            active,
            [cfg.ffmpeg_binary, "-version"],
            timeout=min(cfg.timeout_seconds, 30.0),
            label="ffmpeg -version",
        )
    )
    ffprobe_version = _version_line(
        _run_text(
            active,
            [cfg.ffprobe_binary, "-version"],
            timeout=min(cfg.timeout_seconds, 30.0),
            label="ffprobe -version",
        )
    )
    filters_text = _run_text(
        active,
        [cfg.ffmpeg_binary, "-hide_banner", "-filters"],
        timeout=min(cfg.timeout_seconds, 30.0),
        label="ffmpeg -filters",
    )
    encoders_text = _run_text(
        active,
        [cfg.ffmpeg_binary, "-hide_banner", "-encoders"],
        timeout=min(cfg.timeout_seconds, 30.0),
        label="ffmpeg -encoders",
    )
    muxers_text = _run_text(
        active,
        [cfg.ffmpeg_binary, "-hide_banner", "-muxers"],
        timeout=min(cfg.timeout_seconds, 30.0),
        label="ffmpeg -muxers",
    )
    filters = _parse_available(filters_text, REQUIRED_FILTERS)
    encoders = _parse_available(encoders_text, REQUIRED_ENCODERS)
    muxers = _parse_available(muxers_text, REQUIRED_MUXERS)
    missing: list[str] = []
    for label, available, required in (
        ("filter", filters, REQUIRED_FILTERS),
        ("encoder", encoders, REQUIRED_ENCODERS),
        ("muxer", muxers, REQUIRED_MUXERS),
    ):
        for name in required:
            if name not in available:
                missing.append(f"{label}:{name}")
    fingerprint = canonical_sha256(
        {
            "ffmpeg_version": ffmpeg_version,
            "ffprobe_version": ffprobe_version,
            "filters": list(REQUIRED_FILTERS),
            "encoders": list(REQUIRED_ENCODERS),
            "muxers": list(REQUIRED_MUXERS),
            "available": {
                "filters": list(filters),
                "encoders": list(encoders),
                "muxers": list(muxers),
            },
        }
    )
    result = AudioToolchain(
        ffmpeg_version=ffmpeg_version,
        ffprobe_version=ffprobe_version,
        filters=filters,
        encoders=encoders,
        muxers=muxers,
        fingerprint=fingerprint,
        missing=tuple(missing),
    )
    if cache_path is not None and signature is not None:
        try:
            atomic_write_json(
                cache_path,
                {
                    "schema_version": "1.0",
                    "signature": signature,
                    "toolchain": result.to_dict(),
                },
            )
        except OSError:
            pass
    return result


def require_toolchain_capabilities(toolchain: AudioToolchain) -> None:
    if toolchain.missing:
        raise AudioToolchainError(
            "required FFmpeg capabilities are missing: " + ", ".join(toolchain.missing),
            code="toolchain_capability_missing",
        )
