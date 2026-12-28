# DIY Hydraulic Lift — Production Report

- **Production ID:** `diy_hydraulic_lift`
- **Date:** 2026-12-26
- **Deliverable:** `productions/diy_hydraulic_lift/deliverables/diy_hydraulic_lift.mp4`
- **Title:** DIY Hydraulic Lift — Powered by Water!
- **Format:** MP4 · H.264 High yuv420p · 1080×1920 · 30 fps · 1,545 frames · 51.5 s (container 51.52 s)
- **Size / SHA-256:** 9,223,915 bytes (~8.80 MiB) · `2569db251b950293a9509b5445ec1c02d31505134e56e0ad46fa556d840f04a6`

## What was built

An original nine-scene educational short explaining how to build a water-powered hydraulic scissor lift from cardboard, wooden strips, two syringes, clear tubing, water and a toy car. All artwork is original SVG drawn in Remotion; no reference video or external artwork was used.

| Scene | Frames | Time (s) | Content |
|---|---|---|---|
| S1 | 0–165 | 0.0–5.5 | Gather six materials: cardboard, wooden strips, two syringes, clear tubing, water, toy car |
| S2 | 165–330 | 5.5–11.0 | Mark and cut the strong cardboard base and small platform |
| S3 | 330–510 | 11.0–17.0 | Assemble the X-shaped scissor; open/close and lift-percentage callouts |
| S4 | 510–690 | 17.0–23.0 | Fill both syringes and tube with water; “NO AIR BUBBLES!” rule |
| S5 | 690–870 | 23.0–29.0 | Connect the syringes and tube to the slider; push-water transfer demo |
| S6 | 870–1020 | 29.0–34.0 | Lower the top platform, roll on the toy car, mark “READY TO TEST!” |
| S7 | 1020–1200 | 34.0–40.0 | Press the input syringe; water transfers and the lift rises to 100% |
| S8 | 1200–1380 | 40.0–46.0 | Pascal’s Law blueprint: P = F / A, small/large pistons, equal pressure |
| S9 | 1380–1545 | 46.0–51.5 | Hero title, finished lift with car, “BUILD IT. TEST IT. LIFT IT!” |

- **Narration:** Piper `en_US-ryan-high`, nine sentences, fitted per sentence with tempo 0.746–0.977.
- **Music/SFX:** original 104 BPM procedural marimba/pad/bass/shaker bed plus 64 procedural SFX events, sidechain-ducked under voice.
- **Captions:** 122 word-by-word cues from faster-whisper `base.en` timestamps of the production narration, Fredoka Bold white with dark stroke at y = 1318 px, 0.08 s lead-in, minimum 8 frames, final cue held through frame 1538.
- **Composition:** `HydraulicLift` in `remotion-entry/src/hydraulic_lift/HydraulicLift.tsx`; registered in `remotion-entry/src/Root.tsx`.

## Pipeline and measured timings

| Step | Tool | Measured time |
|---|---|---|
| Voice + music + SFX + mix + master (full) | `tools/build_audio.py` | ~140.79 s |
| Audio rebuild without re-voicing | `tools/build_audio.py --skip-voice` | 21.838 s |
| ASR caption build | `tools/build_captions.py` | ~29.36 s |
| Final Remotion render (1080×1920, CRF 17, concurrency 6) | Remotion CLI | 222.09 s |

- Premaster loudness measured by the build script: **-15.64 LUFS**, **-4.99 dBTP**, LRA 2.1.
- Master audio: `remotion_public/hydraulic_lift/audio/master.mp3` — MP3, 51.5 s, 44.1 kHz stereo.
- Final audio stream: AAC-LC, 48 kHz stereo, measured 189,375 bps (target 192k).

## Final QA (measured on the delivered MP4)

| Check | Result |
|---|---|
| ffprobe | 1080×1920, 30/1 fps, 1,545 frames, H.264 High level 4.0 yuv420p, 51.52 s, 1,432,284 bps container; AAC-LC 48 kHz stereo |
| Full decode (`ffmpeg -f null -`) | exit 0, **0 error bytes** |
| EBU R128 loudness | **-15.9 LUFS** integrated, **-5.2 dBFS** true peak, **LRA 2.6 LU** |
| Contact sheet | 1 fps, 52 sampled frames, 1080×2880, inspected |
| Full-res keyframes | 9 frames, one per scene, 1080×1920, inspected |
| Final-audio ASR | 123 words; all nine narration sentences recognised |
| Caption alignment | 119/122 cues matched (97.54%), mean signed offset +0.077 s, mean absolute offset **0.086 s**, max 0.56 s |
| File integrity | SHA-256 `2569db251b950293a9509b5445ec1c02d31505134e56e0ad46fa556d840f04a6` |

Caption/ASR alignment is measured by matching independent ASR word starts from the final mixed audio against caption cue starts. The three unmatched cues are the documented normalisations: `x-shaped` (ASR: “axe-shaped”), `add` (ASR: “At”), and `you've` (ASR: “you”). The remaining timing difference is dominated by the intended 0.08 s caption lead-in.

## Notes and limits

- Audio was verified by loudness measurement and independent ASR, not auditioned by ear.
- Full video was reviewed with a 1 fps contact sheet plus nine full-resolution keyframes, not real-time playback.
- Narration is synthetic Piper speech, not a human recording.
- The Fredoka font dependency `@remotion/google-fonts/Fredoka` resolves through the existing `remotion-entry/node_modules` symlink; it is not declared directly in `remotion-entry/package.json`.

## Artifacts

- `artifacts/qa_report.json` — complete QA record
- `artifacts/qa_ffprobe.json`, `artifacts/decode.log`, `artifacts/loudness.log`
- `artifacts/contact_sheet.jpg` — 1 fps overview
- `artifacts/keyframes/` — nine full-resolution keyframes
- `artifacts/final_asr_words.json`, `artifacts/final_asr.log`, `artifacts/qa_caption_alignment.json`
- `audio/narration.json`, `audio/caption_manifest.json`, `audio/build_timing.json`
- `tools/build_audio.py`, `tools/build_captions.py`, `tools/qa.py`, `tools/qa_asr.py`
