# Stage 5 Audio Handoff

Stage 5 validates audio before final production and provides reusable validated audio
masters plus safe audio-only remuxing. It does not modify or invoke the previous-stage
video renderer.

## Operations are separate

1. **`validate`** — inspection only. Reads audio/plan/optional video, runs FFprobe and
   FFmpeg analysis, and writes a validation report. It never creates masters, mixes,
   encodes, remuxes, or modifies audio artifacts.
2. **`master`** — explicit audio generation. Mixes cue sources when a plan is supplied,
   normalizes to a canonical PCM WAV master, optionally encodes an AAC delivery file,
   validates both the WAV and actual AAC stream, and writes `audio-handoff.json`.
3. **`remux`** — explicit audio replacement in an existing valid video. Uses the
   handoff/master, copies the video stream (`-c:v copy`), validates the new AAC stream
   and decoded video-frame integrity, and writes a new output file only after all
   checks pass. It never mixes or normalizes audio.

No command implicitly runs another operation.

## Handoff contract

`audio-handoff.json` contains:

- `status` — only `passed` can be consumed by production;
- `profile`, `plan_digest`, `toolchain_fingerprint`, `master_key`;
- validated WAV master path, SHA-256, and size;
- validated AAC delivery path, SHA-256, and size (when `delivery_codec=aac`);
- pre-encode and post-encode validation report paths and statuses;
- final duration, sample rate, channels, loudness, and true-peak summary.

The production workflow must:

1. Run `validate` before starting final video rendering and abort if the gate fails.
2. Run `master` once if audio must be generated/mixed/normalized/encoded. Unchanged
   content/profile/plan/toolchain inputs reuse the cached validated master and do not
   repeat mixing, normalization, or encoding.
3. Consume the validated master/handoff through the production's audio handoff. If an
   existing video already exists and only audio changed, run `remux` instead of a full
   video re-render.
4. Treat `remux` failures (unsafe container, duration mismatch, invalid handoff,
   changed video frames, or failed post-remux AAC validation) as blocking; do not
   silently fall back to video rendering.

Stage 5 never edits renderer code. Stage 6 now consumes this handoff through its
G5 gate: it requires an AAC delivery profile and validated actual AAC stream
(WAV-only handoffs fail closed), and validated copy-only remux/integrity checks.
Unified workflow usage is documented in `docs/PRODUCTION_QUICKSTART.md`
(`python -m stickman_studio.pipeline.workflow audio ...`).

## CLI examples

```text
python -m stickman_studio.pipeline.audio validate RUN_AUDIO.wav \
  --plan audio-plan.json --profile streaming --json

# unified workflow equivalent (dry-run by default; add --execute):
python -m stickman_studio.pipeline.workflow audio productions/<id> \
  --action master --plan productions/<id>/audio_sources/audio_plan.json \
  --handoff productions/<id>/audio_master/audio-handoff.json --json

python -m stickman_studio.pipeline.audio master \
  --input source.wav --profile streaming --handoff handoff.json --json

python -m stickman_studio.pipeline.audio master \
  --plan audio-plan.json --profile streaming --handoff handoff.json --json

python -m stickman_studio.pipeline.audio remux \
  --video existing.mp4 --handoff handoff.json --output remuxed.mp4 --json

python -m stickman_studio.pipeline.audio status --handoff handoff.json --json
```

## Timing meanings

Reports keep distinct timing blocks with `measured` flags:

- `validation`: probe/analysis/rules/cache-lookup duration;
- `master_generation`: explicit normalize + AAC encode duration;
- `mixing`: explicit cue mix duration when a plan is mixed;
- `post_encode_validation`: actual AAC analysis after encode or remux;
- `remux`: audio replacement/mux duration;
- `video_integrity`: decoded video-frame fingerprint checks during remux;
- `video_render`: always `measured=false`, `seconds=null` — owned by the
  previous-stage renderer and never invoked or measured by Stage 5.

## Defaults

- Streaming profile: `48000 Hz`, stereo, `-16 LUFS ± 1 LU`, true peak `≤ -1 dBTP`,
  frame-based duration/AV tolerance at 30 fps, clipping threshold `-0.1 dBFS`.
- Broadcast profile: `-23 LUFS ± 0.5 LU` with the same true-peak/sample/channel rules.
- Voice overlap is configurable via profile, plan, scene, or cue policy and defaults
  to `allow`; `warn` and `reject` are opt-in.
- Cache root defaults to `.cache/stickman-studio/audio/`; protected project/output
  paths are refused.
