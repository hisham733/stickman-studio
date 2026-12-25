# Backend integration

## Pillow comedy backend

The backend wraps the unmodified vendored skill at
`third_party/stickman-comedy-skit-video-skill/`. Its entry point is
`engine/render.py` (argparse CLI).

### Render flow

1. `validate()` checks:
   - required vendored files, Pillow, numpy and FFmpeg availability;
   - project is 1080×1920 and fps is 30 or 15 (15 selects `--fast`);
   - cast and lines exist, speakers/focus/react targets belong to the cast;
   - provider availability (`none` and `files` are offline; `free` needs
     `edge-tts`; `elevenlabs`/`openrouter` need their API keys);
   - `voice: files` has one existing file per line;
   - optional music path exists.
2. `scene_to_skit()` maps the canonical scene into the skill's JSON format.
3. The adapter writes `skit.json` into the scene work directory and stages
   `voice: files` recordings as `voices/lineNN.mp3`.
4. It runs:
   ```text
   <python> -B engine/render.py skit.json --voice none [--fast] [--music ...] [--still T] --out <path>
   ```
   as a shell-free subprocess with timeout/cancellation support. The stdout,
   stderr, return code and command are saved to `render.log`.
5. For video outputs it probes the result with FFprobe; for stills it opens the
   PNG with Pillow to verify dimensions.

### Supported skill capabilities

- 5 procedural settings: `jail`, `office`, `home`, `park`, `plain`.
- 6 outfits, 8 faces, 8 poses, 5 expression marks.
- Word-by-word burned-in captions with `*keyword*` highlighting.
- RMS voice-envelope mouth animation (faked for `voice: none`).
- Procedural SFX (`pop whoosh boom boing ding drum tick`), automatic cut whoosh,
  `after_sfx`, end-card pop.
- Optional music via `--music` (mixed quietly).
- Handle watermark and `FOLLOW FOR PART 2` end card with optional `end_shot`.
- Still frames via `--still`.

### Known limitations

- Fixed 1080×1920; 30 fps normal, 15 fps draft only via `--fast`.
- Fixed uppercase Inter-Black caption typography; no SRT export.
- No phoneme lip-sync; mouth follows RMS amplitude.
- No custom backgrounds, artwork, props, SFX samples or caption styles.
- `music` is a CLI option only in the skill; the canonical scene maps it into
  `--music`.
- `voice: free` requires network + `edge-tts`; the studio defaults to
  `voice: none` and never invokes network providers during offline tests.
- Duration is derived by the skill from voice/word timing.

### License/provenance

Only `fonts/OFL.txt` (SIL Open Font License 1.1, for `fonts/Inter-Black.otf`)
exists in the archive; no separate source-code license file was present. The
extracted files are kept unchanged and hashed in `third_party/MANIFEST.sha256`.

## Remotion cinematic backend

The backend drives the existing `remotion-ai-video` project without modifying
it. `remotion-entry/node_modules` is a symlink to the existing node_modules;
`remotion_public/tiktok-horror` and `remotion_public/hinterkaifeck` are symlinks
to the existing public assets.

### Whole-project cinematic mode

`render_project()` writes a story props JSON and runs the existing CLI:

```text
node <remotion_cli> render <existing entry point> TikTokStickmanHorror <output> \
  --props=<story.json> --overwrite --concurrency 1 --timeout 120000 \
  --public-dir=<staged public dir>
```

Story fields are derived from project metadata and scenes:
`title`, `hook`, `scenes[]` (each with duration, caption text, action, setting,
threat, optional mood/camera/artwork/SFX/voiceover), optional `audioSrc`,
`audioVolume`, `voiceoverSrc`, `loopAudio`, `ctaText`, `seed`,
`soundEffects`, `voiceoverVolume`.

This path uses the existing composition's global `TitleTag`, `HookCard`,
`CtaTag`, and automatic SFX behavior.

### Per-scene hybrid mode

`render()` on a remotion scene uses the new scene-only entry
`remotion-entry/src/index.ts` and composition `StickmanStudioScene`:

```text
node <remotion_cli> render remotion-entry/src/index.ts StickmanStudioScene <output> \
  --props=<scene-props.json> --overwrite --concurrency 1 --timeout 120000 \
  --public-dir=<staged public dir>
```

`StickmanStudioScene` imports the existing `SceneView` (and its `assetSrc`),
passes `sceneIndex`, `sceneTotal`, `durationInFrames`, and `seed`, and plays
only the scene's explicit voiceover/SFX cues. Global overlays (`TitleTag`,
`HookCard`, `CtaTag`) are intentionally omitted for hybrid clips.

Stills use the `still` operation with `--frame` computed from `still_at × fps`.

### Verified setup checks

- `remotion compositions src/index.ts --public-dir=...` lists
  `StickmanStudioScene` at 1080×1920, 30 fps.
- One still frame was rendered via the CLI and verified as a 1080×1920 PNG.
- `tsc --noEmit` passes in `remotion-entry/`.
- Whole-project and per-scene adapter commands were verified with
  `render --dry-run`; full Remotion video renders were not run.

### Known limitations

- Fixed 1080×1920 at 30 fps.
- Whole-project mode is only for projects where every scene is remotion.
- Per-scene mode intentionally omits global overlays/automatic SFX; only
  explicit scene SFX cues play.
- `Hinterkaifeck` is not props-driven and is not selected.
- `--props=<path>` was verified through Remotion CLI help and the composition
  listing; full adapter video rendering remains untested by design.

## Assembly and QA

FFmpeg normalization scales/pads each clip to project dimensions, enforces the
project fps, encodes H.264/yuv420p, and ensures stereo AAC audio (adding
`anullsrc` when a clip has no audio). Clips are joined with the concat demuxer
and stream copy. QA uses FFprobe to record duration, dimensions, fps, codecs,
and audio presence in `reports/<project>_qa.json`; QA failures raise an error
rather than claiming success.
