"""Mock/non-render tests for the versioned Stage 7.6.4A video output contract."""

from __future__ import annotations

import copy
import shutil
from dataclasses import replace
from pathlib import Path

from stickman_studio.pipeline.manifest import canonical_sha256
from stickman_studio.pipeline.production.thermal import ThermalSettings
from stickman_studio.pipeline.production.video_contract import (
    VIDEO_CACHE_NAMESPACE,
    VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION,
    build_video_output_contract,
    validate_video_contract_compatibility,
    video_output_contract_key,
)
from tests.fixtures.production.video_fixture import (
    graphics_report,
    make_contract,
    make_production_fixture,
    write_file,
)


def test_contract_covers_output_affecting_fields_and_is_portable(tmp_path: Path) -> None:
    fixture = make_production_fixture(tmp_path)
    contract = make_contract(fixture)
    assert contract.dependency_complete is True
    assert contract.namespace == VIDEO_CACHE_NAMESPACE
    assert contract.schema_version == VIDEO_OUTPUT_CONTRACT_SCHEMA_VERSION
    assert contract.composition == "StudioFilm"
    assert contract.scale == 1.0
    assert contract.frame_count == 30
    assert contract.width == 160 and contract.height == 240 and contract.fps == 30
    payload = contract.to_dict()
    assert payload["timeline_sha256"] == canonical_sha256(fixture["plan"].timeline)
    assert payload["production_canonical_sha256"] == (
        fixture["plan"].production_canonical_sha256
    )
    assert payload["stage2_source_tree_sha256"] == (
        fixture["plan"].stage2_source_tree_sha256
    )
    assert payload["toolchain_fingerprint"] == fixture["plan"].toolchain_fingerprint
    assert payload["renderer"]["remotion_version"] == "4.0.534"
    deps = payload["dependencies"]
    assert deps["dependency_complete"] is True
    assert deps["system_font_file_count"] == 1
    assert deps["font_file_count"] >= 1
    assert deps["public_asset_file_count"] >= 2
    assert deps["external_composition_source_count"] == 1
    assert deps["package_json_sha256"]
    assert deps["package_lock_sha256"]
    render_config = payload["render_configuration"]
    assert render_config["command_codec"] == "h264"
    assert render_config["crf"] == 20
    assert render_config["preset"] == "medium"
    assert render_config["image_format"] == "png"
    assert render_config["color_settings"] == {
        "pixel_format": "remotion-default",
        "color_space": "remotion-default",
    }
    assert payload["graphics"]["selected"]["backend"] == "swiftshader"
    assert payload["graphics"]["requested"]["output_policy"] == "pixel_locked"
    assert video_output_contract_key(contract) == contract.key

    # Different workspace/run paths and probe timing must not change identity.
    other_request = replace(
        fixture["request"],
        run_dir=tmp_path / "other-workspace" / "other-run",
        output_path=tmp_path / "other-output" / "out.mp4",
    )
    report_variant = graphics_report()
    report_variant["timing"] = {"probeMs": 999.0}
    report_variant["attempts"] = [{"label": "volatile", "durationMs": 42}]
    other = build_video_output_contract(
        plan=fixture["plan"],
        caps=fixture["caps"],
        request=other_request,
        render_settings=fixture["render_settings"],
        graphics_report=report_variant,
    )
    assert other.key == contract.key


def test_execution_only_settings_are_excluded_from_contract(tmp_path: Path) -> None:
    fixture = make_production_fixture(tmp_path)
    base = make_contract(fixture)
    render = fixture["render_settings"]
    for changed in (
        replace(render, concurrency=4),
        replace(render, concurrency=2, concurrency_profile="auto"),
        replace(render, timeout_seconds=1234.0),
        replace(
            render,
            thermal=ThermalSettings(enabled=True, preflight_max_c=60.0),
        ),
        replace(render, bundle_cache_enabled=False, bundle_cache_dir=tmp_path / "b"),
        replace(render, video_cache_enabled=False, video_cache_dir=tmp_path / "v"),
        replace(render, final_mux_cache_enabled=False, final_mux_cache_dir=tmp_path / "m"),
    ):
        assert make_contract(fixture, render_settings=changed).key == base.key


def test_visual_content_timeline_encoder_and_toolchain_change_contract(tmp_path: Path) -> None:
    fixture = make_production_fixture(tmp_path)
    base = make_contract(fixture)
    plan = fixture["plan"]

    changed_visual = build_video_output_contract(
        plan=replace(
            plan,
            production_canonical_sha256=canonical_sha256({"caption": "changed"}),
        ),
        caps=fixture["caps"],
        request=fixture["request"],
        render_settings=fixture["render_settings"],
        graphics_report=graphics_report(),
    )
    assert changed_visual.key != base.key

    changed_timeline = build_video_output_contract(
        plan=replace(
            plan,
            timeline={
                **plan.timeline,
                "durationInFrames": 60,
                "duration_seconds": 2.0,
            },
        ),
        caps=fixture["caps"],
        request=fixture["request"],
        render_settings=fixture["render_settings"],
        graphics_report=graphics_report(),
    )
    assert changed_timeline.key != base.key

    changed_resolution = build_video_output_contract(
        plan=replace(
            plan,
            timeline={**plan.timeline, "width": 1920, "height": 1080, "fps": 24},
        ),
        caps=fixture["caps"],
        request=fixture["request"],
        render_settings=fixture["render_settings"],
        graphics_report=graphics_report(),
    )
    assert changed_resolution.key != base.key

    for changed_render in (
        replace(fixture["render_settings"], crf=18),
        replace(fixture["render_settings"], preset="slow"),
        replace(fixture["render_settings"], codec="vp9"),
    ):
        changed = make_contract(fixture, render_settings=changed_render)
        assert changed.key != base.key
        assert changed.render_configuration["crf"] == changed_render.crf
        assert changed.render_configuration["preset"] == changed_render.preset
        assert changed.render_configuration["requested_codec"] == changed_render.codec

    changed_caps = replace(
        fixture["caps"],
        toolchain_fingerprint="e" * 64,
        stage2_source_tree_sha256="d" * 64,
    )
    changed_toolchain = build_video_output_contract(
        plan=plan,
        caps=changed_caps,
        request=fixture["request"],
        render_settings=fixture["render_settings"],
        graphics_report=graphics_report(),
    )
    assert changed_toolchain.key != base.key


def test_dependency_changes_and_missing_dependencies_fail_closed(tmp_path: Path) -> None:
    fixture = make_production_fixture(tmp_path)
    base = make_contract(fixture)
    entry = fixture["entry"]
    project = fixture["project"]
    tree = fixture["tree"]

    # Remotion source tree
    write_file(entry / "src" / "index.ts", "export const entry = 2;\n")
    assert make_contract(fixture).key != base.key
    write_file(entry / "src" / "index.ts", "export const entry = 1;\n")
    assert make_contract(fixture).key == base.key

    # remotion configuration
    write_file(entry / "remotion.config.ts", "Config.setRspack(false);\n")
    assert make_contract(fixture).key != base.key
    write_file(entry / "remotion.config.ts", "Config.setRspack(true);\n")

    # public entry asset and project public asset
    write_file(entry / "public" / "assets" / "texture.png", "texture-v2")
    assert make_contract(fixture).key != base.key
    write_file(entry / "public" / "assets" / "texture.png", "texture-v1")
    write_file(project / "remotion_public" / "logo.svg", "<svg>v2</svg>")
    assert make_contract(fixture).key != base.key
    write_file(project / "remotion_public" / "logo.svg", "<svg>v1</svg>")

    # bundled font and explicit system font
    write_file(entry / "public" / "fonts" / "demo.woff2", "font-v2")
    assert make_contract(fixture).key != base.key
    write_file(entry / "public" / "fonts" / "demo.woff2", "font-v1")
    write_file(fixture["system_fonts"] / "host.ttf", "system-font-v2")
    assert make_contract(fixture).key != base.key
    write_file(fixture["system_fonts"] / "host.ttf", "system-font-v1")

    # external composition source
    write_file(tree["external_source"], "export const External = 2;\n")
    assert make_contract(fixture).key != base.key
    write_file(tree["external_source"], "export const External = 1;\n")
    assert make_contract(fixture).key == base.key

    # package lock
    write_file(entry / "package-lock.json", '{"lockfileVersion": 4}')
    assert make_contract(fixture).key != base.key
    write_file(entry / "package-lock.json", '{"lockfileVersion": 3}')
    assert make_contract(fixture).key == base.key

    # Missing required dependency disables reuse (fail closed).
    missing_external = tmp_path / "missing-external.tsx"
    request_missing = replace(
        fixture["request"],
        render=replace(
            fixture["render_settings"],
            external_composition_sources=(missing_external,),
        ),
    )
    missing_contract = build_video_output_contract(
        plan=fixture["plan"],
        caps=fixture["caps"],
        request=request_missing,
        render_settings=request_missing.render,
        graphics_report=graphics_report(),
    )
    assert missing_contract.dependency_complete is False
    assert any("external_0" in item for item in missing_contract.missing_dependencies)

    missing_font_dir = tmp_path / "missing-system-fonts"
    request_missing_font = replace(
        fixture["request"],
        render=replace(
            fixture["render_settings"],
            system_font_dirs=(missing_font_dir,),
        ),
    )
    missing_font_contract = build_video_output_contract(
        plan=fixture["plan"],
        caps=fixture["caps"],
        request=request_missing_font,
        render_settings=request_missing_font.render,
        graphics_report=graphics_report(),
    )
    assert missing_font_contract.dependency_complete is False
    assert any(
        "system_font_root_0" in item
        for item in missing_font_contract.missing_dependencies
    )

    # Explicit serve URL cannot be verified against content dependencies.
    serve_request = replace(
        fixture["request"],
        render=replace(fixture["render_settings"], serve_url="http://custom.bundle"),
    )
    serve_contract = build_video_output_contract(
        plan=fixture["plan"],
        caps=fixture["caps"],
        request=serve_request,
        render_settings=serve_request.render,
        graphics_report=graphics_report(),
    )
    assert serve_contract.dependency_complete is False
    assert "explicit_serve_url_unverified" in serve_contract.missing_dependencies

    # Source tree deletion is incomplete too.
    source = entry / "src"
    original = {
        path.relative_to(source): path.read_bytes()
        for path in source.rglob("*")
        if path.is_file()
    }
    shutil.rmtree(source)
    missing_source_contract = make_contract(fixture)
    assert missing_source_contract.dependency_complete is False
    assert any(
        "remotion_source_tree" in item
        for item in missing_source_contract.missing_dependencies
    )
    for relative, data in original.items():
        target = source / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)


def test_graphics_backend_and_pixel_lock_compatibility(tmp_path: Path) -> None:
    fixture = make_production_fixture(tmp_path)
    software = make_contract(fixture, graphics=graphics_report())
    hardware = make_contract(
        fixture,
        graphics=graphics_report(
            profile="fast",
            output_policy="draft",
            kind="hardware",
            gl="angle",
            rendered="ANGLE (NVIDIA, Vulkan)",
        ),
    )
    assert hardware.key != software.key

    # Draft artifact cannot satisfy pixel-locked production.
    draft = make_contract(
        fixture,
        graphics=graphics_report(
            profile="auto",
            output_policy="draft",
            kind="software",
            rendered="ANGLE (Google, SwiftShader)",
        ),
    )
    reasons = validate_video_contract_compatibility(draft, software)
    assert "draft_output_cannot_satisfy_pixel_locked" in reasons
    assert "graphics_output_policy_mismatch" in reasons

    # Even a forged/misreported hardware graphic under pixel-lock terms is refused.
    forged = copy.deepcopy(software.to_dict())
    forged["graphics"]["selected"]["kind"] = "hardware"
    forged["graphics"]["selected"]["hardware_accelerated"] = True
    reasons = validate_video_contract_compatibility(forged, software)
    assert "non_software_backend_cannot_satisfy_pixel_locked" in reasons
    assert "hardware_output_cannot_satisfy_pixel_locked" in reasons

    # Invalid dependency coverage is never compatible.
    incomplete = copy.deepcopy(software.to_dict())
    incomplete["dependency_complete"] = False
    reasons = validate_video_contract_compatibility(incomplete, software)
    assert "stored_dependency_incomplete" in reasons

    # Same resolved backend with different requested profile remains conservative.
    auto_locked = make_contract(
        fixture,
        graphics=graphics_report(profile="auto", output_policy="pixel_locked"),
    )
    assert auto_locked.key != software.key
    reasons = validate_video_contract_compatibility(auto_locked, software)
    assert "graphics_profile_mismatch" in reasons
