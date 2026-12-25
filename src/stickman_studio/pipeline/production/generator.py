"""Deterministic capability-aware StudioProduction generation and snapshotting."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ...utils.files import sha256_file
from ..manifest import canonical_sha256
from .errors import ProductionValidationError
from .models import CapabilityReport, ProductionRequest, StudioProductionSnapshot
from .workspace import ProductionWorkspace


def _write_bytes(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_bytes(data)
    tmp.replace(path)


def _require_capabilities(payload: dict[str, Any], caps: CapabilityReport) -> None:
    for field in ("id", "title"):
        if not isinstance(payload.get(field), str) or not str(payload[field]).strip():
            raise ProductionValidationError(
                f"production requires non-empty {field}", code="production_invalid"
            )
    characters = payload.get("characters")
    shots = payload.get("shots")
    if not isinstance(characters, dict) or not characters:
        raise ProductionValidationError(
            "production requires characters object", code="production_invalid"
        )
    if not isinstance(shots, list) or not shots:
        raise ProductionValidationError(
            "production requires non-empty shots list", code="production_invalid"
        )
    for key, value in characters.items():
        if not isinstance(value, dict):
            raise ProductionValidationError(
                f"character {key!r} must be an object", code="production_invalid"
            )
        library_id = value.get("libraryId")
        if not isinstance(library_id, str) or library_id not in caps.characters:
            raise ProductionValidationError(
                f"unsupported character libraryId {library_id!r} for {key!r}",
                code="unsupported_capability",
            )
    for index, shot in enumerate(shots):
        if not isinstance(shot, dict):
            raise ProductionValidationError(
                f"shot {index} must be an object", code="production_invalid"
            )
        shot_id = shot.get("id")
        template = shot.get("template")
        duration = shot.get("durationInFrames")
        if not isinstance(shot_id, str) or not shot_id.strip():
            raise ProductionValidationError(f"shot {index} requires id", code="production_invalid")
        if not isinstance(template, str) or template not in caps.templates:
            raise ProductionValidationError(
                f"unsupported template {template!r} in shot {shot_id}",
                code="unsupported_capability",
            )
        if isinstance(duration, bool) or not isinstance(duration, int) or duration <= 0:
            raise ProductionValidationError(
                f"shot {shot_id} durationInFrames must be positive integer",
                code="production_invalid",
            )
        backdrop = shot.get("backdrop")
        if backdrop is not None and backdrop not in caps.backdrops:
            raise ProductionValidationError(
                f"unsupported backdrop {backdrop!r} in shot {shot_id}",
                code="unsupported_capability",
            )
        for prop in shot.get("props", []) if isinstance(shot.get("props", []), list) else []:
            prop_id = prop.get("propId") if isinstance(prop, dict) else None
            if prop_id not in caps.props:
                raise ProductionValidationError(
                    f"unsupported prop {prop_id!r} in shot {shot_id}", code="unsupported_capability"
                )
        for placement in (
            shot.get("characters", []) if isinstance(shot.get("characters", []), list) else []
        ):
            character_id = placement.get("characterId") if isinstance(placement, dict) else None
            if character_id not in characters:
                raise ProductionValidationError(
                    f"shot {shot_id} references undeclared character {character_id!r}",
                    code="production_invalid",
                )
        dialogue = shot.get("dialogue", []) if isinstance(shot.get("dialogue", []), list) else []
        for line in dialogue:
            speaker = line.get("speakerId") if isinstance(line, dict) else None
            if speaker not in characters:
                raise ProductionValidationError(
                    f"shot {shot_id} dialogue references unknown speaker {speaker!r}",
                    code="production_invalid",
                )


def load_or_generate_production(
    request: ProductionRequest,
    caps: CapabilityReport,
    workspace: ProductionWorkspace,
) -> StudioProductionSnapshot:
    if request.production_path is not None:
        source = Path(request.production_path).expanduser().resolve()
        raw_bytes = source.read_bytes()
        try:
            payload = json.loads(raw_bytes.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ProductionValidationError(
                f"invalid production JSON: {exc}", code="production_invalid"
            ) from exc
        if not isinstance(payload, dict):
            raise ProductionValidationError(
                "production JSON must be an object", code="production_invalid"
            )
        _require_capabilities(payload, caps)
        snapshot_path = workspace.inputs_dir / "production.json"
        snapshot_path.parent.mkdir(parents=True, exist_ok=True)
        _write_bytes(snapshot_path, raw_bytes)
        return StudioProductionSnapshot(
            path=str(snapshot_path.resolve()),
            payload=payload,
            sha256=sha256_file(snapshot_path),
            size_bytes=snapshot_path.stat().st_size,
            canonical_sha256=canonical_sha256(payload),
            generated=False,
            source_path=str(source),
        )
    if request.spec_path is None:
        raise ProductionValidationError(
            "request requires production_path or spec_path", code="production_input_missing"
        )
    source = Path(request.spec_path).expanduser().resolve()
    try:
        spec = json.loads(source.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ProductionValidationError(
            f"unable to read ProductionSpec: {exc}", code="production_invalid"
        ) from exc
    if not isinstance(spec, dict) or spec.get("schema_version") != "1.0":
        raise ProductionValidationError(
            "ProductionSpec schema_version must be '1.0'", code="production_invalid"
        )
    generated_payload: dict[str, Any] = {
        "schemaVersion": "1.0",
        "id": spec.get("id"),
        "title": spec.get("title"),
        "characters": spec.get("characters"),
        "shots": spec.get("shots"),
    }
    for key in ("subtitle", "fps", "width", "height", "backgroundColor"):
        if spec.get(key) is not None:
            generated_payload[key] = spec[key]
    _require_capabilities(generated_payload, caps)
    rendered = json.dumps(generated_payload, sort_keys=True, indent=2, ensure_ascii=False) + "\n"
    snapshot_path = workspace.inputs_dir / "production.json"
    _write_bytes(snapshot_path, rendered.encode("utf-8"))
    return StudioProductionSnapshot(
        path=str(snapshot_path.resolve()),
        payload=generated_payload,
        sha256=sha256_file(snapshot_path),
        size_bytes=snapshot_path.stat().st_size,
        canonical_sha256=canonical_sha256(generated_payload),
        generated=True,
        source_path=str(source),
    )
