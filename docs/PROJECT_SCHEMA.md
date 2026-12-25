# Project JSON schema

The canonical schema is implemented by the Pydantic models in
`src/stickman_studio/models/`. Unknown fields are rejected
(`extra="forbid"`).

## Project

```json
{
  "schema_version": "1.0",
  "id": "comedy_demo",
  "title": "Comedy Demo",
  "mode": "comedy",
  "width": 1080,
  "height": 1920,
  "fps": 30,
  "characters": {},
  "scenes": [],
  "audio": {"voiceover": null, "music": null, "sfx": [], "volume": 1.0},
  "output": "out/final.mp4",
  "metadata": {}
}
```

- `mode`: `comedy | cinematic | hybrid`.
- `scenes`: non-empty list with unique scene ids.
- `characters`: map whose key must match each character's `id`.
- Mode rules:
  - `comedy`: every scene backend must be `comedy`.
  - `cinematic`: every scene backend must be `remotion`.
  - `hybrid`: must include at least one `comedy` and one `remotion` scene.
- Both backends currently require 1080×1920; Remotion requires 30 fps and the
  comedy skill supports 30 fps (15 with `--fast`).

## Character

```json
{
  "id": "sam",
  "name": "Sam",
  "comedy": {
    "outfit": "casual",
    "shirt": "#e8413c",
    "pants": "#2b2d36",
    "head": "#ffffff",
    "x": 300,
    "facing": 1,
    "scale": 1.3,
    "face": "normal",
    "pose": "idle",
    "voice": {}
  }
}
```

Comedy outfit values: `prisoner`, `police`, `suit`, `casual`, `doctor`, `chef`.
Faces: `normal`, `happy`, `angry`, `shock`, `smug`, `sad`, `scared`, `think`.
Poses: `idle`, `point`, `shrug`, `up`, `hips`, `facepalm`, `think`, `wave`.

Comedy voice settings: `free`, `elevenlabs`, `openrouter`, `model`, `rate`,
`pitch`, `cartoon` (>0), `speed` (>0).

## Scene

```json
{
  "id": "skit_01",
  "title": "The Raise",
  "backend": "comedy",
  "duration_seconds": null,
  "text": null,
  "characters": ["sam", "boss"],
  "audio": {"voiceover": null, "music": null, "sfx": [], "volume": 1.0},
  "comedy": {},
  "remotion": {}
}
```

- `backend`: `comedy | remotion`.
- `characters`: ids that must exist in `project.characters`.
- A comedy scene must provide `comedy` and must not provide `remotion`.
- A remotion scene requires non-empty `text`; `remotion` options are optional
  defaults. `duration_seconds` defaults to 4.0 with a warning if omitted.

## Comedy options

`comedy` maps to one complete skit for the vendored skill.

Top-level fields:

| Field | Default | Notes |
|---|---|---|
| `title` | scene title / project title | Skill log title |
| `setting` | `jail` | `jail`, `office`, `home`, `park`, `plain` |
| `props` | `[]` | Only `"hole"` is supported |
| `sign` | none | Short wall sign text |
| `voice` | `none` | `none`, `files`, `free`, `elevenlabs`, `openrouter` |
| `handle` | none | Watermark and end card handle |
| `endcard` | `true` | End card if `handle` is set |
| `end_shot` | none | `wide`, `medium`, `close` |
| `lead` / `tail` | `0.25` / `1.1` | Seconds, non-negative |
| `caption_y` | `0.70` | 0 (top) to 1 (bottom) |
| `cast` | `scene.characters` | Ordered cast list; unique |
| `cast_overrides` | `{}` | Per-cast member overrides, keys must be in cast |
| `lines` | from `scene.text` if omitted | List of `ComedyLine` |
| `voice_files` | `[]` | One path per line when `voice: files` |
| `music` | none | Optional music path (also maps to `--music`) |

`ComedyLine`:

```json
{
  "who": "sam",
  "say": "Boss, I need a *raise.*",
  "face": "happy",
  "pose": "point",
  "shot": "wide",
  "focus": "boss",
  "mark": "!",
  "react": {"boss": {"face": "shock", "pose": "up", "mark": "!"}},
  "sfx": ["pop"],
  "after_sfx": "drum",
  "shake": false,
  "flash": false,
  "pause": 0.2
}
```

- `shot`: `wide`, `medium`, `close`.
- `mark`: `?`, `!`, `sweat`, `anger`, `sparkle`.
- `sfx` / `after_sfx`: `pop`, `whoosh`, `boom`, `boing`, `ding`, `drum`, `tick`.
- `react`: one face string for all listeners, or a map of cast id to a
  reaction string/detail.
- `say` preserves `*keyword*` markup for burned-in caption highlighting.
- `voice: files` expects recordings in order; the adapter symlinks/copies them
  into `voices/lineNN.mp3` next to the generated `skit.json`.

## Remotion options

`remotion` maps to the existing scene props (and to `StickmanStudioScene` in
hybrid mode):

```json
{
  "stickman_action": "idle",
  "mood_effect": "fog",
  "camera_motion": "slowZoomIn",
  "camera_preset": "pushIn",
  "camera": {
    "preset": "pushIn",
    "fromScale": 1.0,
    "toScale": 1.2,
    "panX": 0,
    "panY": 0,
    "rotation": 0,
    "handheld": 0,
    "tracking": 0,
    "easing": "inOut"
  },
  "setting": "road",
  "threat": "none",
  "background_src": null,
  "artwork_src": null,
  "text_direction": "ltr",
  "sfx": [
    {"name": "heartbeat", "atSeconds": 0.5, "volume": 0.7, "loop": true}
  ],
  "voiceover_src": null,
  "voiceover_volume": 1.0
}
```

Supported enum values match the existing Remotion project:
`stickman_action`: `idle`, `walk`, `creep`, `run`, `lookBack`, `crouch`,
`freeze`; `mood_effect`: `fog`, `flicker`, `shake`, `vignettePulse`,
`flashlight`; `camera_motion`/camera preset: `slowZoomIn`, `slowZoomOut`,
`panLeft`, `panRight`, `snapZoom`, `pushIn`, `pullBack`, `handheld`,
`tracking`, `drift`; `setting`: `forest`, `hallway`, `room`, `road`,
`basement`, `void`; `threat`: `none`, `eyes`, `lurker`; `text_direction`:
`auto`, `ltr`, `rtl`; SFX names: `heartbeat`, `riser`, `whoosh` (custom `src`
also supported by the new scene entry).

For `cinematic` projects, `project.metadata` may provide story-level values
used by the whole-project composition: `title`, `hook`, `loopAudio`,
`ctaText`, `seed`, `soundEffects`, `voiceoverVolume`.

## Examples

- `examples/comedy_project/project.json`
- `examples/cinematic_project/project.json`
- `examples/hybrid_project/project.json`
