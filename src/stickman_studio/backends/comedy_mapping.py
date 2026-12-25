"""Pure mapping from canonical scenes to the vendored comedy skill's JSON."""

from __future__ import annotations

from typing import Any

from ..models import (
    Character,
    ComedyCastMember,
    ComedyLine,
    ComedyReactionDetail,
    Project,
    Scene,
)


def effective_cast(scene: Scene, project: Project) -> list[str]:
    skit = scene.comedy
    if skit is None:
        return []
    cast = list(skit.cast) if skit.cast else list(scene.characters)
    return cast


def effective_lines(scene: Scene, project: Project) -> list[ComedyLine]:
    skit = scene.comedy
    if skit is None:
        return []
    if skit.lines:
        return list(skit.lines)
    cast = effective_cast(scene, project)
    if scene.text and cast:
        return [ComedyLine(who=cast[0], say=scene.text)]
    return []


def _cast_member(character: Character, override: ComedyCastMember | None) -> dict[str, Any]:
    member = character.comedy.model_dump(mode="json", exclude_none=True)
    if override is not None:
        member.update(override.model_dump(mode="json", exclude_none=True, exclude_unset=True))
    return member


def _reaction_value(value: str | ComedyReactionDetail) -> Any:
    if isinstance(value, ComedyReactionDetail):
        return value.model_dump(mode="json", exclude_none=True)
    return value


def _line_dict(line: ComedyLine) -> dict[str, Any]:
    data: dict[str, Any] = {
        "who": line.who,
        "say": line.say,
        "shot": line.shot.value,
    }
    if line.face is not None:
        data["face"] = line.face.value
    if line.pose is not None:
        data["pose"] = line.pose.value
    if line.focus is not None:
        data["focus"] = line.focus
    if line.mark is not None:
        data["mark"] = line.mark.value
    if line.react is not None:
        if isinstance(line.react, str):
            data["react"] = line.react
        else:
            data["react"] = {
                target: _reaction_value(value) for target, value in line.react.items()
            }
    if line.sfx:
        data["sfx"] = [sound.value for sound in line.sfx]
    if line.after_sfx is not None:
        data["after_sfx"] = line.after_sfx.value
    if line.shake:
        data["shake"] = True
    if line.flash:
        data["flash"] = True
    if line.pause != 0.2:
        data["pause"] = line.pause
    return data


def scene_to_skit(scene: Scene, project: Project) -> dict[str, Any]:
    """Build the exact skit JSON dictionary expected by engine/render.py.

    ``*keyword*`` markup is deliberately preserved in ``say``. The skill
    handles caption highlighting itself.
    """

    skit = scene.comedy
    if skit is None:
        raise ValueError(f"scene '{scene.id}' has no comedy options")
    cast_ids = effective_cast(scene, project)
    lines = effective_lines(scene, project)
    if not cast_ids:
        raise ValueError(f"scene '{scene.id}' has no comedic cast")
    if not lines:
        raise ValueError(f"scene '{scene.id}' has no comedy lines")

    cast: dict[str, Any] = {}
    for cid in cast_ids:
        if cid not in project.characters:
            raise ValueError(f"scene '{scene.id}' references unknown character '{cid}'")
        cast[cid] = _cast_member(
            project.characters[cid], skit.cast_overrides.get(cid)
        )

    payload: dict[str, Any] = {
        "title": skit.title or scene.title or project.title,
        "scene": skit.setting.value,
        "props": list(skit.props),
        "voice": skit.voice.value,
        "endcard": skit.endcard,
        "lead": skit.lead,
        "tail": skit.tail,
        "caption_y": skit.caption_y,
        "cast": cast,
        "lines": [_line_dict(line) for line in lines],
    }
    if skit.sign is not None:
        payload["sign"] = skit.sign
    if skit.handle is not None:
        payload["handle"] = skit.handle
    if skit.end_shot is not None:
        payload["end_shot"] = skit.end_shot.value
    return payload


def scene_music(scene: Scene) -> str | None:
    if scene.comedy and scene.comedy.music:
        return scene.comedy.music
    return scene.audio.music
