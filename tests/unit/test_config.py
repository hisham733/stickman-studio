"""Unit tests for configuration loading and environment overrides."""

from __future__ import annotations

from pathlib import Path

from stickman_studio.config import load_config

ROOT = Path(__file__).resolve().parents[2]
CONFIG = ROOT / "config" / "studio.example.toml"


def test_example_config_resolves_existing_paths() -> None:
    config = load_config(CONFIG)
    assert config.remotion_project_root.is_dir()
    assert config.remotion_cli.is_file()
    assert config.remotion_entry.is_file()
    assert config.remotion_scene_entry.is_file()
    assert config.remotion_scene_project_root.is_dir()
    assert config.remotion_public_dir.is_dir()
    assert config.comedy_vendor_dir.is_dir()


def test_venv_python_is_not_dereferenced_to_system_python() -> None:
    config = load_config(CONFIG)
    assert config.comedy_python_executable == str(ROOT / ".venv" / "bin" / "python")


def test_env_alias_overrides_remotion_project(monkeypatch, tmp_path: Path) -> None:
    monkeypatch.setenv("STUDIO_REMOTION_PROJECT", str(tmp_path / "project"))
    config = load_config(CONFIG)
    assert config.remotion_project_root == (tmp_path / "project").resolve()


def test_env_generic_override_wins_over_toml(monkeypatch, tmp_path: Path) -> None:
    monkeypatch.setenv("STUDIO_OUT_DIR", str(tmp_path / "renders"))
    config = load_config(CONFIG)
    assert config.out_dir == (tmp_path / "renders").resolve()


def test_registry_contains_both_backends() -> None:
    config = load_config(CONFIG)
    registry = config.build_registry()
    assert {backend.id.value for backend in registry.all()} == {"remotion", "comedy"}
