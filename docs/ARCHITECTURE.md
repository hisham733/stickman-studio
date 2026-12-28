# Architecture

## Current Studio production pipeline (Stage 1–7)

```mermaid
flowchart LR
    S[ProductionSpec / StudioProduction / shot manifest] --> P[Stage 6 plan + gates]
    S --> T[Stage 3 selected stills + cache v3]
    T --> R[Stage 4 contact sheets + approval ledger v2]
    A[Audio plan / sources] --> V[Stage 5 validate + AAC master handoff]
    R --> P
    V --> P
    P --> G[Thermal guard + deterministic SwiftShader video]
    P --> C[Video / final-mux / bundle caches]
    P --> Q[Video QA + copy-only AAC remux + final QA]
    Q --> D[Exclusive publish + manifest + delivery]
    W[workflow CLI / status / resume] -.-> T
    W -.-> R
    W -.-> V
    W -.-> P
```

- **Entrypoint:** `python -m stickman_studio.pipeline.workflow`
  (`status`, `next`, `preflight`, `stills`, `review`, `audio`, `finalize`,
  `resume`, `report`) is a thin read-only-by-default wrapper over the existing
  Stage 3–6 APIs and CLIs. Expensive operations require `--execute`.
- **Stage boundaries:** Stage 3 `pipeline/stills` owns still identity/cache,
  receipts, runs and reports; Stage 4 `pipeline/review` owns contact sheets,
  page cache and the v2 additive approval ledger; Stage 5 `pipeline/audio`
  owns validation, validated masters/handoffs, remux and timing; Stage 6
  `pipeline/production` owns gates G1–G8, immutable run workspace, capabilities,
  graphics/thermal policy, concurrency selection, bundle/video/final-mux caches,
  QA, publishing and manifest. Stage 6 never modifies Stage 3–5 state or
  renderer code.
- **Derived status and resume:** `pipeline/workflow` discovers per-production
  artifacts, validates markers/manifests/receipts/ledger/handoffs/reports and
  derives `workflow-status.json` in memory. Persisted status is integrity-wrapped
  and always treated as summary only. Resume refuses corrupt/stale evidence,
  never auto-approves review, never retries thermal-aborted renders, and starts
  new runs after production edits while preserving old runs and caches.
- **Evidence locations:** `productions/<id>/work/` (Stage 3–6 workspaces,
  reports, caches), `audio_master/audio-handoff.json`, and
  `productions/<id>/deliverables/`.
- **Extensibility:** template/registry discovery lives in
  `remotion-entry/src/studio/` (`runtime.ts`, `templateRegistry.ts`,
  `shotTemplates.tsx`); production-local custom templates can extend
  `defaultStudioRuntime` (see `remotion-entry/src/flexora/register.tsx`).
  Standalone compositions remain an explicit documented escape hatch.
- **Detail docs:** `docs/PRODUCTION_QUICKSTART.md`,
  `docs/STAGE6_ORCHESTRATION.md`, `docs/AUDIO_HANDOFF.md`,
  `docs/OPTIMIZATION_LIBRARY.md`.

## Legacy Stage 1–2 control plane

```mermaid
flowchart LR
    P[Project JSON] --> M[Pydantic models]
    M --> V[Validator]
    V --> R[Scene router]
    R --> C[Pillow comedy backend]
    R --> N[Remotion backend]
    C --> F[FFmpeg normalize + concat]
    N --> F
    F --> Q[QA report]
```

The following describes the original comedy/cinematic/hybrid project control
plane; it remains supported and unchanged.

## Layers

### Canonical models (`src/stickman_studio/models/`)

Pydantic v2 models with `extra="forbid"`:

- `Project` and `Scene`: shared project structure, mode rules, fixed output
  dimensions/fps checks performed by backends.
- `ComedySkit`, `ComedyLine`, `ComedyCastMember`: canonical representation of one
  complete comedy skit. `ComedySkit.voice` defaults to `none` so offline renders
  never silently attempt a network provider (the wrapped skill itself defaults
  to `free`).
- `RemotionSceneOptions`: canonical subset mapped to the existing Remotion
  composition props.
- Enums use Python `StrEnum` values matching the backend data formats.

### Backends (`src/stickman_studio/backends/`)

All backends implement `RenderBackend` in `base.py`: `health()`,
`capabilities()`, `validate()`, `render()`, optional `render_still()` and
`render_project()`.

- `PillowComedyBackend` invokes the vendored
  `third_party/stickman-comedy-skit-video-skill/engine/render.py` as a no-shell
  subprocess. It writes a `skit.json` per scene, stages `voice: files`
  recordings as `voices/lineNN.mp3` next to it (as required by the skill), and
  validates the produced media with FFprobe.
- `RemotionBackend` invokes the existing Remotion CLI through Node. Whole-project
  `cinematic` mode uses the existing project's `TikTokStickmanHorror`
  composition. Per-scene `hybrid` mode uses the new scene-only entry
  `remotion-entry/src/index.ts` with composition `StickmanStudioScene`, which
  imports the existing `SceneView` and deliberately omits global overlays
  (`TitleTag`, `HookCard`, `CtaTag`).

`BackendRegistry` is the only route from pipeline code to a backend.
`scene_router.route_scene()` raises `BackendUnavailableError` for an unknown id;
there is no fallback to the other backend.

### Pipeline (`src/stickman_studio/pipeline/`)

1. `project_manager` loads/saves project JSON.
2. `validator.validate_project()` asks the routed backend to validate each scene
   and prefixes issues with the scene id.
3. `scene_router.build_plan()` produces a non-mutating plan with backend health,
   capabilities, validation results, and warnings.
4. `exporter.export_project()` orchestrates:
   - cinematic: `RemotionBackend.render_project()` → QA;
   - comedy/hybrid: render each scene to `clips/`, normalize and concatenate
     with `FFmpegAssembler`, then QA.
5. `assembler` normalizes every clip to the project's 1080×1920/fps with
   aspect-preserving scale + pad, adds silent audio when a clip has no audio
   stream, and concatenates via the FFmpeg concat demuxer.
6. `qa` runs FFprobe checks (video stream, dimensions, fps, duration, audio) and
   writes `reports/<project>_qa.json`.

`export_project(dry_run=True)` runs validation and command construction without
starting renderers, allowing command inspection and safe testing.

### Utilities (`src/stickman_studio/utils/`)

- `subprocess.ProcessRunner`: shell-free `subprocess.Popen`, timeout and
  cancellation support.
- `ffmpeg.probe_media()`: JSON ffprobe parser.
- `files`: atomic JSON writes and path helpers.

### Remotion scene entry (`remotion-entry/`)

- `src/StudioScene.tsx`: wraps `SceneView`, forwards `sceneIndex`,
  `sceneTotal`, computed `durationInFrames`, and `seed`; plays explicit
  `voiceoverSrc` and `sfx` cues only. `calculateStudioSceneMetadata` derives
  duration from `durationInFrames` or `durationInSeconds` at 30 fps.
- `src/Root.tsx`: registers `StickmanStudioScene` at 1080×1920, 30 fps.
- `src/index.ts`: `registerRoot`.
- `remotion.config.ts`: Rspack, JPEG frames, overwrite output.

## Source boundary

The existing `remotion-ai-video` project and the vendored comedy skill are
read-only dependencies. The new repo owns only its own adapters, models, new
Remotion entry and tests.
