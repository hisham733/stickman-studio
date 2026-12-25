"""Canonical enums shared by the studio control plane and backend adapters."""

from enum import StrEnum


class BackendId(StrEnum):
    REMOTION = "remotion"
    COMEDY = "comedy"


class ProjectMode(StrEnum):
    COMEDY = "comedy"
    CINEMATIC = "cinematic"
    HYBRID = "hybrid"


class ComedySetting(StrEnum):
    JAIL = "jail"
    OFFICE = "office"
    HOME = "home"
    PARK = "park"
    PLAIN = "plain"


class ComedyOutfit(StrEnum):
    PRISONER = "prisoner"
    POLICE = "police"
    SUIT = "suit"
    CASUAL = "casual"
    DOCTOR = "doctor"
    CHEF = "chef"


class ComedyFace(StrEnum):
    NORMAL = "normal"
    HAPPY = "happy"
    ANGRY = "angry"
    SHOCK = "shock"
    SMUG = "smug"
    SAD = "sad"
    SCARED = "scared"
    THINK = "think"


class ComedyPose(StrEnum):
    IDLE = "idle"
    POINT = "point"
    SHRUG = "shrug"
    UP = "up"
    HIPS = "hips"
    FACEPALM = "facepalm"
    THINK = "think"
    WAVE = "wave"


class ComedyShot(StrEnum):
    WIDE = "wide"
    MEDIUM = "medium"
    CLOSE = "close"


class ComedyMark(StrEnum):
    QUESTION = "?"
    EXCLAMATION = "!"
    SWEAT = "sweat"
    ANGER = "anger"
    SPARKLE = "sparkle"


class ComedySfx(StrEnum):
    POP = "pop"
    WHOOSH = "whoosh"
    BOOM = "boom"
    BOING = "boing"
    DING = "ding"
    DRUM = "drum"
    TICK = "tick"


class VoiceProvider(StrEnum):
    NONE = "none"
    FILES = "files"
    FREE = "free"
    ELEVENLABS = "elevenlabs"
    OPENROUTER = "openrouter"


class RemotionAction(StrEnum):
    IDLE = "idle"
    WALK = "walk"
    CREEP = "creep"
    RUN = "run"
    LOOK_BACK = "lookBack"
    CROUCH = "crouch"
    FREEZE = "freeze"


class RemotionMood(StrEnum):
    FOG = "fog"
    FLICKER = "flicker"
    SHAKE = "shake"
    VIGNETTE_PULSE = "vignettePulse"
    FLASHLIGHT = "flashlight"


class RemotionCameraPreset(StrEnum):
    SLOW_ZOOM_IN = "slowZoomIn"
    SLOW_ZOOM_OUT = "slowZoomOut"
    PAN_LEFT = "panLeft"
    PAN_RIGHT = "panRight"
    SNAP_ZOOM = "snapZoom"
    PUSH_IN = "pushIn"
    PULL_BACK = "pullBack"
    HANDHELD = "handheld"
    TRACKING = "tracking"
    DRIFT = "drift"


class RemotionSetting(StrEnum):
    FOREST = "forest"
    HALLWAY = "hallway"
    ROOM = "room"
    ROAD = "road"
    BASEMENT = "basement"
    VOID = "void"


class RemotionThreat(StrEnum):
    NONE = "none"
    EYES = "eyes"
    LURKER = "lurker"


class RemotionTextDirection(StrEnum):
    AUTO = "auto"
    LTR = "ltr"
    RTL = "rtl"


class RemotionSfxName(StrEnum):
    HEARTBEAT = "heartbeat"
    RISER = "riser"
    WHOOSH = "whoosh"


class IssueSeverity(StrEnum):
    ERROR = "error"
    WARNING = "warning"
