"""Run-scoped reuse of verified pre-remux decoded video fingerprints.

Entries are bound to the exact immutable artifact via (resolved path, file
SHA-256, size bytes). Post-remux verification always decodes the new artifact
and never reads from this ledger.
"""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ...utils.files import sha256_file
from ..audio.models import AudioToolConfig, VideoFrameFingerprint
from ..audio.probe import decoded_video_frame_fingerprint


class VideoVerificationError(RuntimeError):
    code = "video_integrity_failed"


@dataclass(frozen=True)
class VerifiedVideoFingerprint:
    path: str
    sha256: str
    size_bytes: int
    fingerprint: str
    frame_count: int
    source: str


class VideoVerificationLedger:
    """In-run verification ledger; never persisted across runs."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._entries: dict[tuple[str, str, int], VerifiedVideoFingerprint] = {}
        self._operations: list[dict[str, Any]] = []
        self.decode_executed = 0
        self.decode_reused = 0
        self.hash_ms = 0.0
        self.decode_ms = 0.0

    def record(
        self,
        path: Path,
        *,
        sha256: str,
        size_bytes: int,
        fingerprint: str,
        frame_count: int,
        source: str,
    ) -> None:
        resolved = str(Path(path).expanduser().resolve())
        entry = VerifiedVideoFingerprint(
            path=resolved,
            sha256=sha256,
            size_bytes=size_bytes,
            fingerprint=fingerprint,
            frame_count=frame_count,
            source=source,
        )
        with self._lock:
            self._entries[(resolved, sha256, size_bytes)] = entry

    def verify(
        self,
        path: Path,
        *,
        tools: AudioToolConfig | None = None,
        runner: Any = None,
        expected_sha256: str | None = None,
        expected_size_bytes: int | None = None,
        source: str = "verification",
        allow_decode: bool = True,
    ) -> VideoFrameFingerprint:
        resolved = Path(path).expanduser().resolve()
        if not resolved.is_file():
            raise VideoVerificationError(f"video file not found: {resolved}")
        hash_started = time.monotonic()
        current_sha = sha256_file(resolved)
        current_size = resolved.stat().st_size
        hash_elapsed = round((time.monotonic() - hash_started) * 1000.0, 3)
        if expected_sha256 is not None and expected_sha256 != current_sha:
            raise VideoVerificationError(
                "video artifact SHA-256 does not match the bound expected fingerprint"
            )
        if expected_size_bytes is not None and expected_size_bytes != current_size:
            raise VideoVerificationError(
                "video artifact size does not match the bound expected fingerprint"
            )
        key = (str(resolved), current_sha, current_size)
        with self._lock:
            self.hash_ms += hash_elapsed
            existing = self._entries.get(key)
            if existing is not None:
                self.decode_reused += 1
                self._operations.append(
                    {
                        "operation": "decoded_video_fingerprint",
                        "source": source,
                        "outcome": "reused",
                        "bound_sha256": current_sha,
                        "bound_size_bytes": current_size,
                        "recorded_source": existing.source,
                    }
                )
                return VideoFrameFingerprint(
                    fingerprint=existing.fingerprint,
                    frame_count=existing.frame_count,
                    method="framemd5-decoded-frame-chain",
                )
        if not allow_decode:
            raise VideoVerificationError(
                "no verified decoded fingerprint is bound to this exact artifact"
            )
        decode_started = time.monotonic()
        fp = decoded_video_frame_fingerprint(resolved, tools=tools, runner=runner)
        decode_elapsed = round((time.monotonic() - decode_started) * 1000.0, 3)
        self.record(
            resolved,
            sha256=current_sha,
            size_bytes=current_size,
            fingerprint=fp.fingerprint,
            frame_count=fp.frame_count,
            source=source,
        )
        with self._lock:
            self.decode_executed += 1
            self.decode_ms += decode_elapsed
            self._operations.append(
                {
                    "operation": "decoded_video_fingerprint",
                    "source": source,
                    "outcome": "executed",
                    "bound_sha256": current_sha,
                    "bound_size_bytes": current_size,
                    "elapsed_ms": decode_elapsed,
                }
            )
        return fp

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            return {
                "decoded_fingerprint_executed": self.decode_executed,
                "decoded_fingerprint_reused": self.decode_reused,
                "hash_ms": round(self.hash_ms, 3),
                "decode_ms": round(self.decode_ms, 6),
                "operations": [dict(item) for item in self._operations],
            }
