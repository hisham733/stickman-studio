"""Project file loading and saving."""

from __future__ import annotations

import json
from pathlib import Path

from ..models import Project
from ..utils.files import atomic_write_json


def load_project(path: Path) -> Project:
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    return Project.model_validate(data)


def save_project(project: Project, path: Path) -> None:
    atomic_write_json(Path(path), project.model_dump(mode="json", exclude_none=True))


def project_base_dir(path: Path) -> Path:
    return Path(path).resolve().parent
