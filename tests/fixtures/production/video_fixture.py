"""Synthetic fixtures for Stage 7.6.4A video contract and cache tests."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from stickman_studio.pipeline.audio.models import AudioToolConfig
from stickman_studio.pipeline.manifest import canonical_sha256, fingerprint_tree
from stickman_studio.pipeline.production.graphics import GraphicsSettings
from stickman_studio.pipeline.production.models import (
    CapabilityReport,
    ProductionPlan,
    ProductionRequest,
    RenderSettings,
)
from stickman_studio.pipeline.production.planner import build_plan
from stickman_studio.pipeline.production.thermal import ThermalSettings
from stickman_studio.pipeline.production.video_contract import (
    VideoOutputContract,
    build_video_output_contract,
)
from stickman_studio.pipeline.production.workspace import ProductionWorkspace
from tests.fixtures.production.production_factory import make_small_production


def write_file(path: Path, text: str) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    return path


def make_entry_tree(tmp_path: Path) -> dict[str, Path]:
    entry = tmp_path / "entry"
    write_file(entry / "package.json", json.dumps({"name": "entry", "version": "0.1.0"}))
    write_file(entry / "package-lock.json", json.dumps({"lockfileVersion": 3}))
    write_file(entry / "remotion.config.ts", "Config.setRspack(true);\n")
    write_file(entry / "src" / "index.ts", "export const entry = 1;\n")
    write_file(
        entry / "src" / "studio" / "StudioPreview.tsx",
        "export const StudioPreview = 1;\nexport const StudioFilm = StudioPreview;\n",
    )
    write_file(entry / "public" / "assets" / "texture.png", "texture-v1")
    write_file(entry / "public" / "fonts" / "demo.woff2", "font-v1")
    write_file(entry / "node_modules" / "@remotion" / "cli" / "remotion-cli.js", "// cli\n")
    project = tmp_path / "project"
    write_file(project / "remotion_public" / "logo.svg", "<svg>v1</svg>")
    system_fonts = tmp_path / "system-fonts"
    write_file(system_fonts / "host.ttf", "system-font-v1")
    external_source = tmp_path / "external-composition.tsx"
    write_file(external_source, "export const External = 1;\n")
    return {
        "entry": entry,
        "project": project,
        "system_fonts": system_fonts,
        "external_source": external_source,
        "production": make_small_production(tmp_path / "prod.json", production_id="video-contract"),
    }


def graphics_report(
    *,
    profile: str = "deterministic",
    output_policy: str = "pixel_locked",
    kind: str = "software",
    gl: str | None = None,
    rendered: str = "ANGLE (Google, SwiftShader)",
) -> dict[str, Any]:
    return {
        "schemaVersion": "1.0",
        "requested": {"profile": profile, "outputPolicy": output_policy},
        "resolvedProfile": "deterministic" if kind == "software" else "fast",
        "selected": {
            "backend": "swiftshader" if kind == "software" else "hardware-angle",
            "kind": kind,
            "hardwareAccelerated": kind == "hardware",
            "hardwareEncoding": False,
            "hardwareAcceleration": "disable",
            "gl": gl,
            "env": {},
            "candidate": "fixture",
            "vendor": "SwiftShader" if kind == "software" else "NVIDIA",
            "glRenderer": rendered,
            "displayType": "ANGLE_SWIFTSHADER" if kind == "software" else "ANGLE_VULKAN",
            "glImplementationParts": "(gl=egl-angle,angle=swiftshader)"
            if kind == "software"
            else "(gl=egl-angle,angle=vulkan)",
            "gpuDevices": [],
            "glFlagTokens": [],
            "webgl": {"webgl": True},
        },
        "fallbackReason": None,
        "attempts": [],
        "timing": {"probeMs": 1.0},
    }


def make_production_fixture(
    tmp_path: Path,
    *,
    graphics: GraphicsSettings | None = None,
    entry_tree: dict[str, Path] | None = None,
    frames: int = 30,
) -> dict[str, Any]:
    tree = entry_tree or make_entry_tree(tmp_path)
    entry = tree["entry"]
    project = tree["project"]
    system_fonts = tree["system_fonts"]
    production = tree["production"]
    if frames != 30:
        production = make_small_production(
            tmp_path / f"prod-{frames}.json",
            production_id="video-contract",
            frames=frames,
        )
    caps = CapabilityReport(
        node_version="v20.19.6",
        remotion_version="4.0.534",
        remotion_cli_version="4.0.534",
        compositions=("StudioPreview", "StudioFilm"),
        templates=("establishing", "dialogue"),
        characters=("hero",),
        props=(),
        backdrops=("desert", "warehouse"),
        studio_preview_is_studio_film=True,
        shared_shot_renderer_path=True,
        muted_supported=True,
        stage2_source_tree_sha256=fingerprint_tree(entry / "src").sha256,
        toolchain_fingerprint=canonical_sha256({"toolchain": "fixture"}),
        audio_toolchain={
            "ffmpeg_version": "ffmpeg fixture",
            "ffprobe_version": "ffprobe fixture",
            "filters": [],
            "encoders": [],
            "muxers": [],
            "fingerprint": "f" * 64,
            "missing": [],
        },
        timeline={
            "durationInFrames": frames,
            "fps": 30,
            "width": 160,
            "height": 240,
            "duration_seconds": frames / 30.0,
        },
    )
    render_settings = RenderSettings(
        node_binary="node",
        remotion_cli=entry / "node_modules" / "@remotion" / "cli" / "remotion-cli.js",
        remotion_entry=entry / "src" / "index.ts",
        remotion_entry_root=entry,
        thermal=ThermalSettings(enabled=False),
        graphics=graphics or GraphicsSettings(),
        system_font_dirs=(system_fonts,),
        external_composition_sources=(tree["external_source"],),
    )
    request = ProductionRequest(
        production_path=production,
        review_policy="not_required",
        workspace_root=tmp_path / "workspaces",
        run_dir=tmp_path / "workspaces" / "run",
        project_root=project,
        render=render_settings,
        audio_tools=AudioToolConfig(ffmpeg_binary="ffmpeg", ffprobe_binary="ffprobe"),
    )
    workspace = ProductionWorkspace.open(request)
    plan: ProductionPlan
    plan, snapshot = build_plan(request, workspace, caps)
    return {
        "tree": tree,
        "entry": entry,
        "project": project,
        "system_fonts": system_fonts,
        "caps": caps,
        "request": request,
        "workspace": workspace,
        "plan": plan,
        "snapshot": snapshot,
        "render_settings": render_settings,
    }


def make_contract(
    fixture: dict[str, Any],
    *,
    graphics: dict[str, Any] | None = None,
    render_settings: RenderSettings | None = None,
    request: ProductionRequest | None = None,
) -> VideoOutputContract:
    return build_video_output_contract(
        plan=fixture["plan"],
        caps=fixture["caps"],
        request=request or fixture["request"],
        render_settings=render_settings or fixture["render_settings"],
        graphics_report=graphics or graphics_report(),
    )
