"""Unit tests for Stage 6 status/resume preconditions."""

from __future__ import annotations

from pathlib import Path

import pytest

from stickman_studio.pipeline.production.errors import ProductionError
from stickman_studio.pipeline.production.models import ProductionRequest
from stickman_studio.pipeline.production.service import production_status, resume_production


def test_resume_requires_explicit_run_dir(tmp_path: Path) -> None:
    request = ProductionRequest(
        production_path=tmp_path / "prod.json",
        review_policy="not_required",
        project_root=tmp_path,
        workspace_root=tmp_path / "ws",
    )
    with pytest.raises(ProductionError, match="run_dir"):
        resume_production(request)


def test_production_status_missing_run_is_explicit(tmp_path: Path) -> None:
    with pytest.raises(ProductionError, match="not found"):
        production_status(tmp_path / "missing")
