"""Regression tests for direct review module invocation and import order."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "src"


def _env() -> dict[str, str]:
    env = os.environ.copy()
    existing = env.get("PYTHONPATH")
    env["PYTHONPATH"] = str(SRC) + (os.pathsep + existing if existing else "")
    return env


def test_direct_review_cli_help_succeeds() -> None:
    result = subprocess.run(
        [sys.executable, "-m", "stickman_studio.pipeline.review", "--help"],
        cwd=ROOT,
        env=_env(),
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    assert result.returncode == 0, result.stderr
    assert "Stage 4 contact sheets" in result.stdout
    assert "sheet" in result.stdout
    assert "review" in result.stdout


def test_import_orders_do_not_circular_fail() -> None:
    orders = [
        (
            "from stickman_studio.pipeline.review import review_status, "
            "build_contact_sheets, apply_review_decision, load_stage3_run, ReviewLedger; "
            "from stickman_studio.pipeline.production import run_production"
        ),
        (
            "from stickman_studio.pipeline.production import run_production; "
            "from stickman_studio.pipeline.review import review_status, "
            "build_contact_sheets, apply_review_decision, load_stage3_run, ReviewLedger"
        ),
        (
            "from stickman_studio.pipeline.stills import StillsSupervisor; "
            "from stickman_studio.pipeline.review import review_status"
        ),
        (
            "from stickman_studio.pipeline.review.sheets import review_status; "
            "from stickman_studio.pipeline.stills import StillsSupervisor"
        ),
        (
            "from stickman_studio.pipeline.production.service import production_status; "
            "from stickman_studio.pipeline.review import review_status"
        ),
        (
            "from stickman_studio.pipeline.review import __all__ as names; "
            "assert 'review_status' in names and 'build_contact_sheets' in names"
        ),
    ]
    for code in orders:
        result = subprocess.run(
            [sys.executable, "-c", code],
            cwd=ROOT,
            env=_env(),
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        )
        assert result.returncode == 0, f"{code}: {result.stderr}"


def test_existing_public_exports_remain_available() -> None:
    import stickman_studio.pipeline.production as production
    import stickman_studio.pipeline.review as review

    for name in (
        "review_status",
        "build_contact_sheets",
        "apply_review_decision",
        "load_stage3_run",
        "ReviewLedger",
        "approval_subject_sha256",
        "logical_still_key",
    ):
        assert hasattr(review, name), name
    for name in (
        "plan_production",
        "gate_production",
        "run_production",
        "resume_production",
        "production_status",
        "VideoCache",
        "FinalMuxCache",
    ):
        assert hasattr(production, name), name
