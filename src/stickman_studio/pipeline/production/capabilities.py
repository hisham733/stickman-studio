"""Read-only Stage 2/Stage 5 capability probing for Stage 6."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from ...utils.subprocess import ProcessRunner
from ..audio.toolchain import inspect_audio_toolchain
from ..manifest import canonical_sha256, fingerprint_tree
from .errors import CapabilityError
from .models import CapabilityReport, ProductionRequest, RenderSettings
from .workspace import ProductionWorkspace

REPO_ROOT = Path(__file__).resolve().parents[4]


def resolved_render_settings(request: ProductionRequest) -> RenderSettings:
    settings = request.render
    entry_root = (
        Path(settings.remotion_entry_root).expanduser().resolve()
        if settings.remotion_entry_root is not None
        else (REPO_ROOT / "remotion-entry").resolve()
    )
    cli = (
        Path(settings.remotion_cli).expanduser().resolve()
        if settings.remotion_cli is not None
        else entry_root / "node_modules" / "@remotion" / "cli" / "remotion-cli.js"
    )
    entry = (
        Path(settings.remotion_entry).expanduser().resolve()
        if settings.remotion_entry is not None
        else entry_root / "src" / "index.ts"
    )
    return RenderSettings(
        node_binary=settings.node_binary,
        remotion_cli=cli,
        remotion_entry=entry,
        remotion_entry_root=entry_root,
        codec=settings.codec,
        crf=settings.crf,
        preset=settings.preset,
        concurrency=settings.concurrency,
        timeout_seconds=settings.timeout_seconds,
    )


def _run(
    runner: ProcessRunner,
    command: list[str],
    *,
    cwd: Path | None = None,
    timeout: float = 120.0,
    label: str,
) -> tuple[int, str, str]:
    try:
        result = runner.run(command, cwd=cwd, timeout=timeout)
    except OSError as exc:
        raise CapabilityError(f"{label} could not start: {exc}", code="capability_error") from exc
    if result.timed_out:
        raise CapabilityError(f"{label} timed out", code="capability_timeout")
    if result.cancelled:
        raise CapabilityError(f"{label} was cancelled", code="capability_cancelled")
    return result.returncode, result.stdout or "", result.stderr or ""


def _last_json_object(text: str) -> dict[str, Any]:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    for line in reversed(lines):
        start = line.find("{")
        if start < 0:
            continue
        try:
            raw = json.loads(line[start:])
        except json.JSONDecodeError:
            continue
        if isinstance(raw, dict):
            return raw
    raise CapabilityError(
        "Stage 2 capability probe did not print a JSON object", code="capability_error"
    )


def _probe_script(studio_entry: Path, production_path: Path) -> str:
    studio = json.dumps(studio_entry.resolve().as_posix())
    production = json.dumps(production_path.resolve().as_posix())
    return f"""
import * as studio from {studio};
import fs from "node:fs";
const production = JSON.parse(fs.readFileSync({production}, "utf8"));
const runtime = studio.defaultStudioRuntime;
const timeline = studio.buildStudioTimeline(production);
const ids = (registry) => registry.list().map((item) => item.id).sort();
const info = {{
  studioPreviewIsStudioFilm: studio.StudioPreview === studio.StudioFilm,
  hasStudioProgram: typeof studio.StudioProgram === "function",
  hasStudioShotRenderer: typeof studio.StudioShotRenderer === "function",
  templates: ids(runtime.templates),
  characters: ids(runtime.characters),
  props: ids(runtime.props),
  backdrops: ids(runtime.backdrops),
  timeline: {{
    durationInFrames: timeline.durationInFrames,
    fps: timeline.fps,
    width: timeline.width,
    height: timeline.height,
    shotCount: timeline.entries.length
  }}
}};
process.stdout.write(JSON.stringify(info) + "\\n");
"""


def _package_version(path: Path) -> str | None:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    return str(raw["version"]) if isinstance(raw, dict) and raw.get("version") else None


def inspect_capabilities(
    request: ProductionRequest,
    workspace: ProductionWorkspace,
    *,
    production_path: Path | None = None,
) -> CapabilityReport:
    render = resolved_render_settings(request)
    assert render.remotion_entry_root is not None
    assert render.remotion_entry is not None
    assert render.remotion_cli is not None
    entry_root = render.remotion_entry_root
    studio_entry = entry_root / "src" / "studio" / "index.ts"
    production = (
        Path(production_path or request.production_path or request.spec_path or "")
        .expanduser()
        .resolve()
    )
    missing: list[str] = []
    for label, path in (
        ("remotion_entry", render.remotion_entry),
        ("remotion_cli", render.remotion_cli),
        ("studio_entry", studio_entry),
        ("production_input", production),
    ):
        if not path.is_file():
            missing.append(f"{label}:{path}")
    node_version = "unknown"
    if not missing:
        try:
            code, out, err = _run(
                ProcessRunner(),
                [render.node_binary, "--version"],
                timeout=30.0,
                label="node --version",
            )
            node_version = (
                (out or err).strip().splitlines()[0]
                if code == 0 and (out or err).strip()
                else "unknown"
            )
        except CapabilityError as exc:
            missing.append(str(exc))
    remotion_version = _package_version(entry_root / "node_modules" / "remotion" / "package.json")
    cli_version = _package_version(
        entry_root / "node_modules" / "@remotion" / "cli" / "package.json"
    )
    if remotion_version is None:
        missing.append("remotion package version")
    if cli_version is None:
        missing.append("@remotion/cli package version")

    runtime_info: dict[str, Any] = {}
    compositions: tuple[str, ...] = ()
    if not missing:
        probe_dir = workspace.make_temp_dir("capability")
        try:
            source_path = probe_dir / "probe.ts"
            bundle_path = probe_dir / "probe.cjs"
            source_path.write_text(_probe_script(studio_entry, production), encoding="utf-8")
            esbuild = entry_root / "node_modules" / ".bin" / "esbuild"
            if not esbuild.is_file():
                missing.append(f"esbuild:{esbuild}")
            else:
                code, out, err = _run(
                    ProcessRunner(),
                    [
                        str(esbuild),
                        str(source_path),
                        "--bundle",
                        "--platform=node",
                        "--format=cjs",
                        f"--outfile={bundle_path}",
                        "--log-level=error",
                    ],
                    cwd=entry_root,
                    timeout=120.0,
                    label="Stage 2 capability bundle",
                )
                if code != 0 or not bundle_path.is_file():
                    missing.append(f"capability bundle failed: {(err or out).strip()[-400:]}")
                else:
                    code, out, err = _run(
                        ProcessRunner(),
                        [render.node_binary, str(bundle_path)],
                        cwd=entry_root,
                        timeout=60.0,
                        label="Stage 2 capability probe",
                    )
                    if code != 0:
                        missing.append(f"capability probe failed: {(err or out).strip()[-400:]}")
                    else:
                        runtime_info = _last_json_object(out)
            if not missing:
                code, out, err = _run(
                    ProcessRunner(),
                    [
                        render.node_binary,
                        str(render.remotion_cli),
                        "compositions",
                        str(render.remotion_entry),
                    ],
                    cwd=entry_root,
                    timeout=180.0,
                    label="remotion compositions",
                )
                if code != 0:
                    missing.append(f"remotion compositions failed: {(err or out).strip()[-400:]}")
                else:
                    names = tuple(
                        sorted(
                            set(
                                re.findall(
                                    r"\b(StudioPreview|StudioFilm|StickmanStudioScene)\b",
                                    out,
                                )
                            )
                        )
                    )
                    compositions = names
                    if "StudioPreview" not in compositions or "StudioFilm" not in compositions:
                        missing.append("StudioPreview/StudioFilm compositions not registered")
        finally:
            workspace.discard_temp(probe_dir)
    if not runtime_info.get("studioPreviewIsStudioFilm"):
        missing.append("StudioPreview and StudioFilm are not the same component")
    if not (runtime_info.get("hasStudioProgram") and runtime_info.get("hasStudioShotRenderer")):
        missing.append("Stage 2 StudioProgram/StudioShotRenderer exports missing")
    program_text = ""
    preview_text = ""
    try:
        program_text = (entry_root / "src" / "studio" / "StudioProgram.tsx").read_text(
            encoding="utf-8"
        )
        preview_text = (entry_root / "src" / "studio" / "StudioPreview.tsx").read_text(
            encoding="utf-8"
        )
    except OSError as exc:
        missing.append(f"Stage 2 renderer source unreadable: {exc}")
    shared_source = (
        "StudioShotRenderer" in program_text
        and "StudioProgram" in preview_text
        and "StudioPreview" in preview_text
        and "StudioFilm" in preview_text
    )
    if not shared_source:
        missing.append("Stage 2 shared StudioShotRenderer source proof failed")
    muted_supported = False
    parsed_cli = entry_root / "node_modules" / "@remotion" / "cli" / "dist" / "parsed-cli.js"
    if parsed_cli.is_file():
        muted_supported = "mutedOption" in parsed_cli.read_text(encoding="utf-8", errors="ignore")
    else:
        missing.append("Remotion CLI parsed-cli.js not found")
    if not muted_supported:
        missing.append("Remotion CLI does not expose --muted")
    try:
        source_tree_sha = fingerprint_tree(entry_root / "src").sha256
    except Exception as exc:
        source_tree_sha = "unknown"
        missing.append(f"Stage 2 source tree fingerprint failed: {exc}")
    audio_toolchain_payload: dict[str, Any] = {}
    try:
        audio_toolchain = inspect_audio_toolchain(
            request.audio_tools,
            cache_path=workspace.root / "inputs" / "audio-toolchain-cache.json",
        )
        audio_toolchain_payload = audio_toolchain.to_dict()
        if audio_toolchain.missing:
            missing.extend(f"audio:{item}" for item in audio_toolchain.missing)
    except Exception as exc:
        audio_toolchain_payload = {"missing": [str(exc)]}
        missing.append(f"audio toolchain inspection failed: {exc}")
    toolchain_fp = canonical_sha256(
        {
            "node_version": node_version,
            "remotion_version": remotion_version,
            "remotion_cli_version": cli_version,
            "stage2_source_tree_sha256": source_tree_sha,
            "audio_toolchain_fingerprint": audio_toolchain_payload.get("fingerprint"),
        }
    )
    return CapabilityReport(
        node_version=node_version,
        remotion_version=remotion_version,
        remotion_cli_version=cli_version,
        compositions=compositions,
        templates=tuple(str(v) for v in runtime_info.get("templates", [])),
        characters=tuple(str(v) for v in runtime_info.get("characters", [])),
        props=tuple(str(v) for v in runtime_info.get("props", [])),
        backdrops=tuple(str(v) for v in runtime_info.get("backdrops", [])),
        studio_preview_is_studio_film=bool(runtime_info.get("studioPreviewIsStudioFilm")),
        shared_shot_renderer_path=shared_source,
        muted_supported=muted_supported,
        stage2_source_tree_sha256=source_tree_sha,
        toolchain_fingerprint=toolchain_fp,
        audio_toolchain=audio_toolchain_payload,
        timeline=dict(runtime_info.get("timeline", {})),
        missing_capabilities=tuple(dict.fromkeys(missing)),
    )
