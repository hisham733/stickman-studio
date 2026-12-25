# Existing project audit summary

This document records the read-only findings that shaped Stickman Studio. No
existing project was modified.

## Existing Remotion project

Location: `../ai_project/animation/remotion-ai-video`

- Stack: Remotion `4.0.534` with React/TypeScript and Node 20.19.6.
- Primary composition: `TikTokStickmanHorror`, fixed 1080×1920 at 30 fps.
  It is props-driven (story/title/hook/scenes/audio) and includes global
  overlays (`TitleTag`, `HookCard`, `CtaTag`) and automatic SFX behavior.
- Scene component: `src/pro/tiktokStickmanHorror/SceneView.tsx`, exported with
  props `scene`, `index`, `total`, `durationInFrames`, and `seed`.
- Assets: `src/pro/tiktokStickmanHorror/assets.ts` exposes `assetSrc` for
  `staticFile`-based lookups; public assets live under the project's `public/`.
- `Hinterkaifeck` exists but is not props-driven and is not selected by the new
  studio.
- Remotion CLI entry:
  `node_modules/@remotion/cli/remotion-cli.js`.
- Verified CLI capabilities: `render` supports `--props`, `--public-dir`,
  `--concurrency`, `--timeout`, `--overwrite`; `still` supports `--props`,
  `--public-dir`, `--frame`, `--overwrite`; `compositions` lists compositions.

### Integration decision

Do not alter the existing project. Add a new scene-only entry in the new studio
repo that imports `SceneView`/`assetSrc` for hybrid per-scene clips, while
`cinematic` mode invokes the existing `TikTokStickmanHorror` composition
unchanged. This was verified by bundling/listing `StickmanStudioScene` and
rendering one still frame.

## Existing Python projects

The following were inspected read-only and left untouched:

- `../ai_project` (existing explainer-style Python pipeline)
- `/home/hisham/stickman_1518` (standalone Pillow stickman renderer)
- `~/.youtube-ai-agent`
- `~/horror-shorts-project`

They informed the control-plane/backends separation, but none are imported by
Stickman Studio.

## External comedy archive

Archive: `../ai_project/animation/remotion-ai-video/stickman-comedy-skit-video-skill.zip`
(left in place, untouched).

- SHA-256:
  `c7396d09964a45189b3468dd2a8c4b03fc69149fc1c1a45b4fd181c771a61440`
- Size: 269,949 bytes; `unzip -t` passed; 16 entries (12 files).
- Extracted unchanged to `third_party/stickman-comedy-skit-video-skill/`.
- Contents: `SKILL.md`, `engine/` (`render.py`, `draw.py`, `voice.py`,
  `sfx.py`), `examples/`, `reference/` (`skit-format.md`,
  `script-formula.md`), `fonts/` (`Inter-Black.otf`, `OFL.txt`).
- It is a set of scripts, not an installable Python package, so the adapter
  runs `engine/render.py` directly as a subprocess.
- Dependencies: Pillow, numpy, FFmpeg; optional `edge-tts` (free voice) and
  `imageio-ffmpeg` fallback.
- Only `fonts/OFL.txt` (SIL OFL 1.1) is present; no source-code license file
  was included in the archive.

## Environment verified at audit time

- Python 3.14.4; Node 20.19.6; FFmpeg/FFprobe 8.0.1.
- Project-local `.venv` installed: pydantic 2.14.4, typer 0.29.4, pillow 13.0.0,
  numpy 2.5.5, pytest 9.2.0, ruff 0.17.8, mypy 2.5.0.
- `edge-tts` and `imageio-ffmpeg` were not installed; offline paths do not
  require them.
