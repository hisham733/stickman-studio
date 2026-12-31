# Stickman Studio

Read [AGENTS.md](AGENTS.md) for this repository's shared instructions and workflow.
For new educational productions, use [the master style guide](docs/MASTER_STYLE_GUIDE.md)
as the sole visual authority and follow [the shared prompt](prompts/OPENCODE_STYLE_PROMPT.txt).
Explicit user instructions override defaults.

Renderer is selected explicitly per production (`svg`, `webgl2`, `hybrid`).
The opt-in native cinematic 3D capability is a hybrid variant
(`shot.params.variant = "cinematic-3d"`) implemented in
`remotion-entry/src/studio/cinema/`; it is not a fourth renderer mode.
Search the component catalog before writing new artwork, reuse existing
components/functions (including `studio-cinema:*` reusable entries), use
focused tests and keep final quality gates. Full rules, renderer defaults and
the end-to-end production path live in AGENTS.md and
docs/PRODUCTION_QUICKSTART.md. Do not begin a new development project for an
ordinary video task; stop when acceptance criteria pass.
