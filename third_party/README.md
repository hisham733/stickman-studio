# Vendored Stickman Comedy Skit Video Skill

The original archive remains untouched at:

`../ai_project/animation/remotion-ai-video/stickman-comedy-skit-video-skill.zip`

- SHA-256:
  `c7396d09964a45189b3468dd2a8c4b03fc69149fc1c1a45b4fd181c771a61440`
- `unzip -t` verified integrity before extraction.
- Extracted unchanged into `third_party/stickman-comedy-skit-video-skill/`.
- Checksums for all vendored files are in `third_party/MANIFEST.sha256`.

## Contents

- `SKILL.md`
- `engine/`: `render.py`, `draw.py`, `voice.py`, `sfx.py`
- `examples/`: `diet-plan.json`, `raise-day.json`, `tunnel-wifi.json`
- `reference/`: `skit-format.md`, `script-formula.md`
- `fonts/`: `Inter-Black.otf`, `OFL.txt`

## Runtime

The skill is plain Python scripts (not a package). Stickman Studio invokes
`engine/render.py` as a no-shell subprocess with
`third_party/stickman-comedy-skit-video-skill` as the vendor root.

Required runtime dependencies: Pillow, numpy, FFmpeg. `edge-tts` and
`imageio-ffmpeg` are optional and not installed by default.

## License notice

The archive contains only `fonts/OFL.txt` (SIL Open Font License 1.1, governing
the bundled `Inter-Black.otf` font). No separate source-code license file was
present in the archive. The vendored files are preserved unmodified; consult the
original archive source before redistribution.

## Integrity check

```bash
cd /home/hisham/Desktop/new_div/stickman-studio/third_party/stickman-comedy-skit-video-skill
sha256sum -c ../MANIFEST.sha256
```
