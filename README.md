# Stickman Studio

A Python-controlled hybrid animation studio with two real rendering backends:

- **Pillow comedy backend** — wraps the vendored
  `stickman-comedy-skit-video-skill` generator (procedural 1080×1920 skit videos).
- **Remotion cinematic backend** — drives the existing `remotion-ai-video`
  project for whole-project cinematic renders, and a scene-only
  `StickmanStudioScene` entry for per-scene hybrid clips.

The control plane validates canonical JSON projects, routes each scene to its
declared backend without silent fallbacks, renders clips, assembles them with
FFmpeg, and produces FFprobe-based technical QA reports. No cloud services are
required for the default offline workflows.

## Quick start

```bash
cd /home/hisham/Desktop/new_div/stickman-studio
.venv/bin/python -m stickman_studio.cli validate examples/comedy_project/project.json
.venv/bin/python -m stickman_studio.cli inspect examples/hybrid_project/project.json
.venv/bin/python -m stickman_studio.cli render examples/comedy_project/project.json --dry-run
.venv/bin/python -m stickman_studio.cli render examples/comedy_project/project.json
```

`render --dry-run` prints the exact per-scene commands without rendering.
The `comedy_demo` example uses `voice: none`, so it is deterministic and
offline. Network voice providers (`free`, `elevenlabs`, `openrouter`) are
available in the schema but require their optional dependencies/API keys and
are never invoked by the offline smoke test.

## Test and quality commands

```bash
PYTHONPATH=src .venv/bin/python -m pytest -q
.venv/bin/ruff check src tests
.venv/bin/mypy src
cd remotion-entry && ./node_modules/.bin/tsc --noEmit
```

The integration test `tests/integration/test_comedy_smoke.py` renders a real
short `voice: none` comedy clip with FFmpeg and Pillow.

## Configuration

Copy `config/studio.example.toml` to `config/studio.toml` to override paths.
Paths are resolved relative to the studio repository root. `STUDIO_CONFIG`
selects an alternate config file; individual path keys can be overridden with
`STUDIO_<KEY>` environment variables (for example `STUDIO_OUT_DIR`).
`STUDIO_REMOTION_PROJECT` is accepted as an alias for
`STUDIO_REMOTION_PROJECT_ROOT`.

The default config expects:

- the existing Remotion project at `../ai_project/animation/remotion-ai-video`
- the scene entry at `remotion-entry/src/index.ts`
- vendored comedy skill files at `third_party/stickman-comedy-skit-video-skill`
- the project-local virtualenv at `.venv/bin/python`

`remotion-entry/node_modules` and the `remotion_public/*` asset folders are
symlinks to existing read-only resources in the Remotion project. Nothing in
the original Remotion project is modified.

## Project modes

| Mode | Scene backends | Render path |
|---|---|---|
| `comedy` | every scene `comedy` | each scene via Pillow skill, then FFmpeg normalization/assembly |
| `cinematic` | every scene `remotion` | one whole-project `TikTokStickmanHorror` Remotion render |
| `hybrid` | at least one `comedy` and one `remotion` | per-scene clips (comedy + `StickmanStudioScene`), then FFmpeg assembly |

## Safety and limits

- The vendored skill is kept byte-for-byte unchanged; see
  `third_party/MANIFEST.sha256`.
- No backend silently substitutes for the requested backend. Missing vendor
  files, unavailable providers, unsupported dimensions/fps, or invalid scenes
  fail validation with explicit messages.
- Both renderers are fixed at 1080×1920; Remotion is fixed at 30 fps, and the
  comedy skill supports 30 fps (15 fps via `--fast`).
- QA reports verify technical media properties only (dimensions, fps, duration,
  audio stream), not visual quality.
- Full renders and benchmarks were not run as part of the initial setup; only
  one Remotion still frame and short offline smoke renders were verified.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Project schema](docs/PROJECT_SCHEMA.md)
- [Backend integration](docs/BACKEND_INTEGRATION.md)
- [Existing project audit](docs/EXISTING_PROJECT_AUDIT.md)
- [Development roadmap](docs/DEVELOPMENT_ROADMAP.md)
- [Vendored skill provenance](third_party/README.md)
