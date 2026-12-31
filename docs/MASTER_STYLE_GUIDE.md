# Stickman Studio | Master style guide for educational shorts

This is the single visual style authority for **all new educational productions**. Explicit instructions in the current brief take precedence. Preserve earlier films and other genres. Default to **60 seconds, vertical 9:16, 1080 × 1920, 30 fps and short English captions**. The uploaded 51.48-second bottle-lens projector reference is vertical 576 × 1024 at 30 fps. Create original subjects, artwork, staging, words and sound.

## The directing rule

Let the object tell the story. Start on the first physical operation. Show exactly where the tool touches, what changes during contact and what remains afterward. Keep that change visible in every subsequent view. End with the device doing something the viewer can verify. Default to a tabletop demonstration without a presenter, hands, character acting, intro cards or a separate workshop tour. Tools can enter the shot on their own.

For demonstrations beyond DIY, choose the object, model or diagram that makes the change visible. Show a working result or test of the idea. Omit characters and hands unless requested. Prepare the [shot list](../templates/educational/shot-list.md) before implementation.

## Reuse audited assets first

Before creating new artwork or animation components, search the machine-readable catalog in `remotion-entry/src/educational/external/catalog.json` with `python3 remotion-entry/src/educational/external/search_assets.py <query>` (add `--type components`). It indexes 139 audited, sanitized SVGs (91 lab-equipment pieces, 9 CC0 lab apparatus icons, 39 MIT Bioicons scientific/physiology/molecular icons), 5 external Remotion components (meshing gears, textbook energy lab, pourover drip fill gauge, pencil draw, line chart) and reusable GPU/SVG/Hybrid studio components (WebGL2 engine, gear geometry, shafts/hubs, extruded shapes, metallic materials, gradients, camera projection, contact anchors, liquid levels, overlays, captions, arrows/labels). Search reusable components with `--type reusable` or `--type components`. Reuse a suitable asset or component when it fits the brief, include the required attribution from `ATTRIBUTION.md`/`LICENSES/`, and adapt only where the visual result needs it; never sacrifice visual quality just to reuse an asset.

## Reference observations and how to use them

| Time | Visual evidence | Direction for new topics |
|---|---|---|
| 0–2.4 s | A marker traces two outlines on a curved transparent bottle. The first outline stays in place. | Open close enough to read the tip. Drive the tip and line from the same path and progress value. |
| 4.68–9.36 s | A cut piece separates. The view isolates its curved edge and the applicator. | Preserve the cut boundary. Give the removed part the same contour and pivot it to show thickness. |
| 14.04–18.72 s | A transparent piece fills with blue liquid. Highlights follow the curved rim. | Clip the fill to the cavity. Keep the free surface horizontal in world space. Reserve a brief sparkle for completion. |
| 23.4–28.08 s | A close view of the opening gives way to a high angle into the box. | Switch angles when an interior becomes relevant. Match dimensions and orientation across cuts. |
| 32.76–37.44 s | A large phone control becomes a physical phone inside the box. | Show only the relevant setting, then its effect in context. |
| 38.5–44.5 s | The room darkens. The open box, sliding phone and blurry projection share the frame. Focus improves and the lid returns. | Keep cause and effect visible together. Move text out of that relationship. |
| 47.5–51.4 s | Starting material and finished box share a view. The lit projection closes the film. | Connect the result to the starting object, then finish on a working demonstration. |

## Look and camera

The values below are implementation starting points, not measurements. Aim for stylized three-dimensional depth with clean vector surfaces. SVG, Canvas and 3D are all viable when perspective and occlusion hold up in motion.

- Default set for tabletop builds — pale blue wall #AFD2DF, warm wood #F0B574, teal cutting mat #247C89 with a subtle perspective grid, kraft cardboard #D79958, navy ink #152338. For other settings, retain a quiet cool field, warm work surface and one saturated moving accent.
- Use narrow silhouette outlines, lighter internal seams, broad flat colors, a second value on side faces and a soft anchored shadow. Transparent parts need a visible rim, partial transmission and a few white reflections. Let the grid show through clear material.
- Fill roughly 60–85% of frame width with the working subject when practical. Keep the point of contact visible. Frame one action at a time. Show the front for alignment, a three-quarter angle for depth, overhead for placement and a cutaway only for hidden mechanisms.
- Lock the view during precise contact. Reframe or orbit to reveal information. Keep the grid, shadows and hidden faces consistent with the angle. Use direct cuts and continuous moves. Check the first and last frame of each shot for accidental dark flashes.
- Use a restrained dusk palette for projection or light experiments when darkness helps the demonstration. Keep silhouettes legible.

## Timing, words and sound

- For a 60-second film, try 0–3 s first operation, 3–20 s part fabrication, 20–36 s assembly, 36–48 s test and adjustment, 48–56 s explanation through a visible change, 56–60 s result. Adjust to the task. Let physical operations determine shot count.
- Reveal short English captions in sync with actions by default. Use a bold rounded white sans with dark outline and light shadow. Start at 48–56 px on a 1080-wide canvas. Prefer 1–3 words, retaining a small group as the next word arrives. Default near 70% height. Move into clear space near mid-frame for a lower mechanism. Keep captions away from platform controls. For Arabic use connected RTL text, revealing whole words.
- Audio direction is a recommendation. The uploaded audio was not assessed by ear. Follow each brief's voice and language choices. When narration is requested, use one clear original instructional voice and align captions with actual speech. Otherwise sync to the physical action. Use sparse original contact sounds. Keep any original music low enough to leave each cue clear.
- Reuse geometry for every view of a part. Keep a single time-based state for each manipulation. Use that state for geometry, effects and cue times. For a sliding focus control, derive sharpness from distance to focus, so overshooting also blurs the image.
- Build progressively. Anchor the actual tool tip to the growing edge (at most 2 px apart at 1080 design width). Release a matching plug only after the cut closes. Keep attached parts aligned and preserve the depth order of clear walls, liquid, inserts and rims. Anchor soft contact shadows to the supporting surface.

## Example adaptation — tabletop periscope

Open on a ruler and pencil marking the first diagonal on a cardboard tube. Follow the pencil line through the cut. Turn the tube to reveal the slot. Slide in the first mirror, then the parallel second mirror. Show the two 45-degree mirrors in side view. Raise a small obstacle between a patterned flag and the lower opening. Trace the path from flag to upper mirror to lower mirror to viewer. Finish with the same flag moving in the eyepiece while the obstacle still blocks direct sight. Use the same flag animation for both views. Suggested caption beats include “Mark 45°”, “Slide it in”, “Keep them parallel” and “Over the wall”.

## Acceptance checklist

1. Can a muted viewer identify the operation in the first second and explain the result at the end?
2. At contact, does the tip meet the growing edge? Does material stay removed, attached or filled after each cut?
3. Do camera changes preserve scale, alignment, depth, shadows and object identity?
4. Does the physical explanation work for this specific design? Check geometry numerically where useful.
5. Review a short moving sample of the most difficult action when preview rendering is authorized. Stills alone cannot establish timing, contact throughout motion or lack of flicker.
6. Inspect the final file for accidental black frames, caption obstruction, audio sync, runtime and frame count. Report unverified checks honestly.

## Renderer choice (SVG, WebGL2, Hybrid)

Choose the renderer explicitly in `studio_production.json` (top-level
`"renderer"` or per-shot override). Existing productions without the field keep
their original SVG renderer and output.

- `webgl2`: complex mechanical objects, repeated geometry, GPU-suitable motion.
- `hybrid`: GPU geometry plus React/SVG captions, callouts and diagrams — the
  default for new educational mechanical films.
- `svg`: simple illustrations, stickman characters and lightweight diagrams.
- **Native cinematic 3D (opt-in hybrid variant):** use when a technical
  explainer benefits from continuous 3D camera moves, cutaway machinery,
  metallic reflections, airflow tracers, combustion effects and large
  Arabic/RTL caption cards. It is selected with
  `shot.params.variant = "cinematic-3d"` on the `turbofan-engine` subject, not
  by adding a new renderer mode. Reuse the catalogued `studio-cinema:*`
  components (`geometry.ts`, `lighting.ts`, `stage.ts`, `Cinema.tsx`) and keep
  scene-specific models/timelines separate. Keep the existing SVG, WebGL2 and
  Hybrid paths unchanged for productions that do not opt in.

WebGL2 and Hybrid require hardware ANGLE WebGL2 (NVIDIA baseline) and never
fall back silently to software. For GPU productions use power-saver,
concurrency 1, native CPU resources (no CPUQuota/affinity), H.264 libx264 CRF
20, bundle cache on, no forced GPU rasterization and no NVENC for masters. CPU
thermal limits stay 75 °C preflight / 90 °C stop and GPU stop is 88 °C with
fail-closed required sensors. Do not automatically retry a thermal abort.

Default new educational productions: 60 seconds unless overridden, 1080x1920,
30 fps, short English captions, original synchronized sound effects and the
existing human visual approval gates.
