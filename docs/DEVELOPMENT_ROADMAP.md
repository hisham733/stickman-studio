# Development roadmap

## Completed foundation

- Canonical Pydantic project/scene/comedy/remotion models.
- Project-local virtualenv and configuration loading.
- Vendored comedy skill extraction with checksum manifest.
- Real Pillow comedy adapter with validation, staging, logs and FFprobe checks.
- Remotion adapter for whole-project cinematic and per-scene hybrid clips.
- Scene-only Remotion entry (`StickmanStudioScene`) verified by composition
  listing, TypeScript check, and one still frame.
- Per-scene backend routing and project validator.
- FFmpeg normalization/concatenation assembler.
- FFprobe QA report writer.
- Typer CLI (`validate`, `inspect`, `render`, `qa`, `init`).
- Unit tests and real offline comedy smoke test.

## Next priorities

1. **Full Remotion adapter verification** — render a short cinematic project and
   a short hybrid project to validate `--props=<file>` video rendering,
   assembly, and QA against real Remotion output.
2. **Voice files workflow test** — exercise `voice: files` staging with small
   generated audio files and verify line timing.
3. **Optional network voice providers** — add explicit opt-in handling/tests for
   `free`/`elevenlabs`/`openrouter` once credentials and `edge-tts` are
   available; never enable by default.
4. **Audio mixing polish** — map project-level audio/SFX fields to both backends
   where supported and document unsupported combinations.
5. **Still/contact-sheet CLI** — expose scene stills and thumbnails through the
   CLI and QA reports.
6. **Strict cancellation/timeout integration tests** — cover long-running and
   cancelled subprocess behavior.
7. **Schema evolution** — decide how future skill versions and additional
   backends fit the `BackendId` enum and registry without breaking version 1.0
   projects.
