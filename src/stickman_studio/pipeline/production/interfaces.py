"""Read-only Stage 1–5 interface helpers for Stage 6."""

from __future__ import annotations

import json
from pathlib import Path
from typing import TYPE_CHECKING, Any

from ...utils.files import sha256_file
from .errors import ProductionError
from .models import GateIssue, ProductionRequest

if TYPE_CHECKING:
    from ..review.models import ReviewStatusReport, Stage3RunSnapshot


def fingerprint_abs(path: Path) -> tuple[str, int]:
    p = Path(path).expanduser().resolve()
    if not p.is_file():
        raise ProductionError(f"input file not found: {p}", code="input_missing")
    return sha256_file(p), p.stat().st_size


def read_stage3_snapshot(run_dir: Path, *, entry_root: Path | None = None) -> tuple[Stage3RunSnapshot | None, GateIssue | None]:
    # Imported lazily: production is imported while stills (and therefore the
    # review source adapter) may still be initializing. Eager review imports
    # here create a review -> stills -> production -> review import cycle.
    from ..review.errors import ReviewError
    from ..review.source import load_stage3_run

    try:
        return load_stage3_run(Path(run_dir), include_incomplete=True, entry_root=entry_root), None
    except ReviewError as exc:
        return None, GateIssue("error", "stage3_invalid_or_stale", "stage3_run_dir", str(exc))


def read_review_status(
    run_dir: Path,
    review_root: Path,
    request: ProductionRequest,
) -> tuple[ReviewStatusReport | None, GateIssue | None]:
    from ..review.sheets import review_status

    try:
        report = review_status(
            Path(run_dir),
            review_root=Path(review_root),
            protected_roots=request.protected_roots,
            project_root=request.project_root,
        )
        return report, None
    except Exception as exc:
        return None, GateIssue("error", "review_required_missing", "review_root", str(exc))


def read_json_object(path: Path) -> dict[str, Any]:
    try:
        raw = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ProductionError(f"unable to read JSON {path}: {exc}", code="input_invalid") from exc
    if not isinstance(raw, dict):
        raise ProductionError(f"JSON object required: {path}", code="input_invalid")
    return raw
