"""Canonical project, scene, character and backend-option models."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .audio import AudioConfig
from .enums import (
    BackendId,
    ComedyFace,
    ComedyMark,
    ComedyOutfit,
    ComedyPose,
    ComedySetting,
    ComedySfx,
    ComedyShot,
    ProjectMode,
    RemotionAction,
    RemotionCameraPreset,
    RemotionMood,
    RemotionSetting,
    RemotionSfxName,
    RemotionTextDirection,
    RemotionThreat,
    VoiceProvider,
)


class ComedyVoiceSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    free: str | None = None
    elevenlabs: str | None = None
    openrouter: str | None = None
    model: str | None = None
    rate: str | None = None
    pitch: str | None = None
    cartoon: float = 1.0
    speed: float = 1.0

    @field_validator("cartoon", "speed")
    @classmethod
    def _positive(cls, value: float) -> float:
        if value <= 0:
            raise ValueError("voice cartoon and speed must be > 0")
        return value


class ComedyCastMember(BaseModel):
    model_config = ConfigDict(extra="forbid")

    outfit: ComedyOutfit = ComedyOutfit.CASUAL
    shirt: str | None = None
    pants: str | None = None
    head: str | None = None
    x: float | None = None
    facing: Literal[-1, 1] | None = None
    scale: float = 1.3
    face: ComedyFace = ComedyFace.NORMAL
    pose: ComedyPose = ComedyPose.IDLE
    voice: ComedyVoiceSettings = Field(default_factory=ComedyVoiceSettings)

    @field_validator("scale")
    @classmethod
    def _scale_positive(cls, value: float) -> float:
        if value <= 0:
            raise ValueError("cast scale must be > 0")
        return value

    @field_validator("x")
    @classmethod
    def _x_in_range(cls, value: float | None) -> float | None:
        if value is not None and not (0 <= value <= 1080):
            raise ValueError("cast x must be between 0 and 1080")
        return value


class Character(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str | None = None
    comedy: ComedyCastMember = Field(default_factory=ComedyCastMember)

    @field_validator("id")
    @classmethod
    def _id_non_empty(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("character id must not be empty")
        return value


class ComedyReactionDetail(BaseModel):
    model_config = ConfigDict(extra="forbid")

    face: ComedyFace | None = None
    pose: ComedyPose | None = None
    mark: ComedyMark | None = None


ComedyReaction = str | ComedyReactionDetail


class ComedyLine(BaseModel):
    model_config = ConfigDict(extra="forbid")

    who: str
    say: str
    face: ComedyFace | None = None
    pose: ComedyPose | None = None
    shot: ComedyShot = ComedyShot.WIDE
    focus: str | None = None
    mark: ComedyMark | None = None
    react: dict[str, ComedyReaction] | str | None = None
    sfx: list[ComedySfx] = Field(default_factory=list)
    after_sfx: ComedySfx | None = None
    shake: bool = False
    flash: bool = False
    pause: float = 0.2

    @field_validator("say")
    @classmethod
    def _say_non_empty(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("line say must not be empty")
        return value

    @field_validator("pause")
    @classmethod
    def _pause_non_negative(cls, value: float) -> float:
        if value < 0:
            raise ValueError("line pause must be >= 0")
        return value


class ComedySkit(BaseModel):
    """Canonical representation of one complete Stickman Comedy skit.

    The vendored skill renders a skit-level JSON document; one studio comedy
    scene maps to one complete skit.
    """

    model_config = ConfigDict(extra="forbid")

    title: str | None = None
    setting: ComedySetting = ComedySetting.JAIL
    props: list[str] = Field(default_factory=list)
    sign: str | None = None
    # The skill defaults to "free". The studio defaults to "none" so an
    # offline render never silently attempts a network voice provider.
    voice: VoiceProvider = VoiceProvider.NONE
    handle: str | None = None
    endcard: bool = True
    end_shot: ComedyShot | None = None
    lead: float = 0.25
    tail: float = 1.1
    caption_y: float = 0.70
    cast: list[str] = Field(default_factory=list)
    cast_overrides: dict[str, ComedyCastMember] = Field(default_factory=dict)
    lines: list[ComedyLine] = Field(default_factory=list)
    voice_files: list[str] = Field(default_factory=list)
    music: str | None = None

    @field_validator("props")
    @classmethod
    def _only_supported_prop(cls, value: list[str]) -> list[str]:
        unsupported = [item for item in value if item != "hole"]
        if unsupported:
            raise ValueError(f"unsupported comedy prop(s): {unsupported}; only 'hole' is supported")
        return value

    @field_validator("lead", "tail")
    @classmethod
    def _non_negative(cls, value: float) -> float:
        if value < 0:
            raise ValueError("lead and tail must be >= 0")
        return value

    @field_validator("caption_y")
    @classmethod
    def _caption_y_range(cls, value: float) -> float:
        if not (0 <= value <= 1):
            raise ValueError("caption_y must be between 0 and 1")
        return value

    @field_validator("cast")
    @classmethod
    def _unique_cast(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("comedy.cast must not contain duplicate character ids")
        return value


class RemotionCameraRig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    preset: RemotionCameraPreset | None = None
    fromScale: float | None = None
    toScale: float | None = None
    panX: float | None = None
    panY: float | None = None
    rotation: float | None = None
    handheld: float | None = None
    tracking: float | None = None
    easing: Literal["linear", "in", "out", "inOut", "cubicInOut"] | None = None


class RemotionSfxCue(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: RemotionSfxName | None = None
    src: str | None = None
    atSeconds: float | None = None
    at: float | None = None
    volume: float | None = None
    loop: bool | None = None
    durationInSeconds: float | None = None


class RemotionSceneOptions(BaseModel):
    model_config = ConfigDict(extra="forbid")

    stickman_action: RemotionAction = RemotionAction.IDLE
    mood_effect: RemotionMood | None = None
    camera_motion: RemotionCameraPreset | None = None
    camera_preset: RemotionCameraPreset | None = None
    camera: RemotionCameraRig | None = None
    setting: RemotionSetting = RemotionSetting.ROAD
    threat: RemotionThreat = RemotionThreat.NONE
    background_src: str | None = None
    artwork_src: str | None = None
    text_direction: RemotionTextDirection | None = None
    sfx: list[RemotionSfxCue] = Field(default_factory=list)
    voiceover_src: str | None = None
    voiceover_volume: float | None = None

    @field_validator("voiceover_volume")
    @classmethod
    def _voiceover_volume(cls, value: float | None) -> float | None:
        if value is not None and value < 0:
            raise ValueError("remotion.voiceover_volume must be >= 0")
        return value


class Scene(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    title: str | None = None
    backend: BackendId
    duration_seconds: float | None = None
    text: str | None = None
    characters: list[str] = Field(default_factory=list)
    audio: AudioConfig = Field(default_factory=AudioConfig)
    comedy: ComedySkit | None = None
    remotion: RemotionSceneOptions | None = None

    @field_validator("id")
    @classmethod
    def _id_non_empty(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("scene id must not be empty")
        return value

    @field_validator("duration_seconds")
    @classmethod
    def _duration_positive(cls, value: float | None) -> float | None:
        if value is not None and value <= 0:
            raise ValueError("scene duration_seconds must be > 0")
        return value

    @model_validator(mode="after")
    def _backend_options(self) -> Scene:
        if self.backend == BackendId.COMEDY and self.comedy is None:
            raise ValueError("comedy backend requires scene.comedy")
        if self.backend == BackendId.REMOTION and self.remotion is None:
            # remotion options are optional; defaults exist. Keep explicit
            # validation only for unsupported option blocks on comedy.
            pass
        if self.backend == BackendId.COMEDY and self.remotion is not None:
            raise ValueError("scene.remotion is not allowed when backend is comedy")
        return self


class Project(BaseModel):
    model_config = ConfigDict(extra="forbid")

    schema_version: Literal["1.0"] = "1.0"
    id: str
    title: str
    mode: ProjectMode
    width: int = 1080
    height: int = 1920
    fps: int = 30
    characters: dict[str, Character] = Field(default_factory=dict)
    scenes: list[Scene]
    audio: AudioConfig = Field(default_factory=AudioConfig)
    output: str = "out/final.mp4"
    metadata: dict[str, Any] = Field(default_factory=dict)

    @field_validator("id", "title")
    @classmethod
    def _non_empty(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("must not be empty")
        return value

    @field_validator("width", "height", "fps")
    @classmethod
    def _positive(cls, value: int) -> int:
        if value <= 0:
            raise ValueError("must be > 0")
        return value

    @model_validator(mode="after")
    def _cross_field(self) -> Project:
        if not self.scenes:
            raise ValueError("project must contain at least one scene")
        scene_ids = [scene.id for scene in self.scenes]
        if len(set(scene_ids)) != len(scene_ids):
            raise ValueError("scene ids must be unique")
        for key, character in self.characters.items():
            if key != character.id:
                raise ValueError(f"character key '{key}' must match character.id '{character.id}'")

        for scene in self.scenes:
            for cid in scene.characters:
                if cid not in self.characters:
                    raise ValueError(f"scene '{scene.id}' references unknown character '{cid}'")
            if scene.backend == BackendId.COMEDY and scene.comedy is not None:
                self._validate_comedy_scene(scene)

        if self.mode == ProjectMode.COMEDY:
            if any(scene.backend != BackendId.COMEDY for scene in self.scenes):
                raise ValueError("comedy mode requires every scene to use the comedy backend")
        elif self.mode == ProjectMode.CINEMATIC:
            if any(scene.backend != BackendId.REMOTION for scene in self.scenes):
                raise ValueError("cinematic mode requires every scene to use the remotion backend")
        else:
            backends = {scene.backend for scene in self.scenes}
            if BackendId.COMEDY not in backends or BackendId.REMOTION not in backends:
                raise ValueError(
                    "hybrid mode requires at least one comedy scene and one remotion scene"
                )
        return self

    def _validate_comedy_scene(self, scene: Scene) -> None:
        skit = scene.comedy
        assert skit is not None
        cast = skit.cast or scene.characters
        if not cast:
            raise ValueError(f"comedy scene '{scene.id}' needs cast or scene.characters")
        for cid in cast:
            if cid not in self.characters:
                raise ValueError(
                    f"comedy scene '{scene.id}' cast references unknown character '{cid}'"
                )
        for cid in skit.cast_overrides:
            if cid not in cast:
                raise ValueError(
                    f"comedy scene '{scene.id}' cast_overrides references '{cid}' not in cast"
                )
        lines = skit.lines
        if not lines and scene.text:
            lines = [ComedyLine(who=cast[0], say=scene.text)]
        if not lines:
            raise ValueError(f"comedy scene '{scene.id}' needs comedy.lines or scene.text")
        for line in lines:
            if line.who not in cast:
                raise ValueError(
                    f"comedy scene '{scene.id}' line speaker '{line.who}' is not in cast {cast}"
                )
            if line.focus is not None and line.focus not in cast:
                raise ValueError(
                    f"comedy scene '{scene.id}' focus '{line.focus}' is not in cast {cast}"
                )
            if isinstance(line.react, dict):
                for target in line.react:
                    if target not in cast:
                        raise ValueError(
                            f"comedy scene '{scene.id}' react target '{target}' "
                            f"is not in cast {cast}"
                        )
        if skit.voice == VoiceProvider.FILES and len(skit.voice_files) != len(lines):
            raise ValueError(
                f"comedy scene '{scene.id}' voice=files requires one voice_files path per line "
                f"({len(lines)} expected, {len(skit.voice_files)} provided)"
            )
