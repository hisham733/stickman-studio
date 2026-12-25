"""Audio settings that can be shared across backends."""

from pydantic import BaseModel, ConfigDict, Field, field_validator


class AudioConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    voiceover: str | None = None
    music: str | None = None
    sfx: list[str] = Field(default_factory=list)
    volume: float = 1.0

    @field_validator("volume")
    @classmethod
    def _volume_non_negative(cls, value: float) -> float:
        if value < 0:
            raise ValueError("audio.volume must be >= 0")
        return value
