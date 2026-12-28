"""Single source of truth for the Flexora Queue Management System spec, narration, captions and SFX cues."""

from __future__ import annotations

from typing import Any

W, H, FPS = 1920, 1080, 30
PROJECT_ID = "flexora-queue-management"
TITLE = "FLEXORA"
SUBTITLE = "Queue Management System"

SCENES: list[dict[str, Any]] = [
    {"scene": 1, "id": "s1-different-businesses", "name": "Different Businesses", "frames": 360,
     "headline": "Different businesses. Different operations."},
    {"scene": 2, "id": "s2-queue-problem", "name": "The Queue Problem", "frames": 300,
     "headline": "Your operations shouldn't be limited by your queue system."},
    {"scene": 3, "id": "s3-flexora-reveal", "name": "Introducing Flexora", "frames": 360,
     "headline": "Flexora Queue Management System"},
    {"scene": 4, "id": "s4-any-business-workflows", "name": "Any Business, Your Workflows", "frames": 900,
     "headline": "Any business. Your own Workflows. One system."},
    {"scene": 5, "id": "s5-one-branch-multiple-workflows", "name": "One Branch, Many Workflows", "frames": 420,
     "headline": "One Branch. Multiple Workflows. Independent Queues."},
    {"scene": 6, "id": "s6-duplicate-customize", "name": "Duplicate. Customize. Operate.", "frames": 330,
     "headline": "Duplicate. Customize. Operate independently."},
    {"scene": 7, "id": "s7-scan-join-track", "name": "Scan. Join. Track.", "frames": 450,
     "headline": "Scan. Join. Track your position."},
    {"scene": 8, "id": "s8-staff-control", "name": "Visibility and Control", "frames": 390,
     "headline": "Complete Queue visibility and control."},
    {"scene": 9, "id": "s9-one-customer-journey", "name": "One Customer Journey", "frames": 330,
     "headline": "One customer journey. Multiple Queues."},
    {"scene": 10, "id": "s10-brand", "name": "Flexora Brand", "frames": 420,
     "headline": "Your workflows. Your queues. Your way."},
]

TOTAL_FRAMES = sum(int(s["frames"]) for s in SCENES)
DURATION = TOTAL_FRAMES / FPS
SCENE_BY_N = {int(s["scene"]): s for s in SCENES}


def scene_start_frame(scene: int) -> int:
    return sum(int(s["frames"]) for s in SCENES if int(s["scene"]) < scene)


def scene_start_seconds(scene: int) -> float:
    return scene_start_frame(scene) / FPS


# ---------------------------------------------------------------------------
# Voice-over cues. Each cue has a global window [start, end] in seconds and
# one or more caption parts. Every part is synthesized separately so caption
# timing is exact, then fitted into the window with tempo adjustment.
# Part: {"text": caption/script text, "say": optional TTS spelling override}
# ---------------------------------------------------------------------------
VOICE: list[dict[str, Any]] = [
    # Scene 1 — 0:00–0:12
    {"scene": 1, "start": 0.50, "end": 3.40, "parts": [
        {"text": "Every business serves customers in its own way."}]},
    {"scene": 1, "start": 3.70, "end": 7.20, "parts": [
        {"text": "Restaurants. Salons. Retail stores.", "gap": 0.14},
        {"text": "Clinics. Banks. Service centers."}]},
    {"scene": 1, "start": 7.70, "end": 11.50, "parts": [
        {"text": "Different businesses. Different operations.", "gap": 0.18},
        {"text": "And one shared challenge: managing the queue."}]},
    # Scene 2 — 0:12–0:22
    {"scene": 2, "start": 12.40, "end": 15.20, "parts": [
        {"text": "But your operations shouldn't be limited by your queue system."}]},
    {"scene": 2, "start": 15.50, "end": 18.70, "parts": [
        {"text": "Tangled workflows. Overlapping queues.", "gap": 0.14},
        {"text": "Confused customers. Stressed staff."}]},
    {"scene": 2, "start": 19.00, "end": 21.70, "parts": [
        {"text": "There has to be a better way."}]},
    # Scene 3 — 0:22–0:34
    {"scene": 3, "start": 22.50, "end": 25.20, "parts": [
        {"text": "Meet Flexora Queue Management System."}]},
    {"scene": 3, "start": 25.60, "end": 28.90, "parts": [
        {"text": "One intelligent platform that adapts to the way your business works."}]},
    {"scene": 3, "start": 29.30, "end": 33.00, "parts": [
        {"text": "So every customer moves smoothly, from arrival to completion."}]},
    # Scene 4 — 0:34–1:04
    {"scene": 4, "start": 34.50, "end": 39.40, "parts": [
        {"text": "A restaurant can run in-store, drive-through, and online pickup workflows side by side."}]},
    {"scene": 4, "start": 40.30, "end": 44.60, "parts": [
        {"text": "A salon can guide customers through hair, nails, and other services."}]},
    {"scene": 4, "start": 45.30, "end": 49.60, "parts": [
        {"text": "A retail store can separate customer assistance, returns, and collection."}]},
    {"scene": 4, "start": 50.30, "end": 54.60, "parts": [
        {"text": "A clinic can organize reception, consultation, and laboratory visits."}]},
    {"scene": 4, "start": 55.30, "end": 59.50, "parts": [
        {"text": "A bank, a government office, a pharmacy, a car service center, a school, a telecom shop."}]},
    {"scene": 4, "start": 59.80, "end": 63.60, "parts": [
        {"text": "If you serve customers, Flexora shapes itself to your operations."}]},
    # Scene 5 — 1:04–1:18
    {"scene": 5, "start": 64.50, "end": 67.60, "parts": [
        {"text": "One branch. Multiple workflows. Independent queues."}]},
    {"scene": 5, "start": 68.20, "end": 71.40, "parts": [
        {"text": "In-store queues stay in-store, and drive-through stays in drive-through."}]},
    {"scene": 5, "start": 72.00, "end": 74.20, "parts": [
        {"text": "Online pickup stays separate."}]},
    {"scene": 5, "start": 75.20, "end": 77.70, "parts": [
        {"text": "Each workflow runs independently, under one branch."}]},
    # Scene 6 — 1:18–1:29
    {"scene": 6, "start": 78.50, "end": 81.20, "parts": [
        {"text": "Need a new workflow? Duplicate it."}]},
    {"scene": 6, "start": 81.60, "end": 84.40, "parts": [
        {"text": "Customize the name and its queues."}]},
    {"scene": 6, "start": 84.90, "end": 88.40, "parts": [
        {"text": "Then operate independently, while the original stays untouched."}]},
    # Scene 7 — 1:29–1:44
    {"scene": 7, "start": 89.40, "end": 92.10, "parts": [
        {"text": "Scan the QR code for the queue you need."}]},
    {"scene": 7, "start": 92.40, "end": 95.30, "parts": [
        {"text": "Join in seconds and get your ticket with your position."}]},
    {"scene": 7, "start": 95.60, "end": 99.50, "parts": [
        {"text": "As the queue moves, your position updates in real time."}]},
    {"scene": 7, "start": 100.00, "end": 103.50, "parts": [
        {"text": "So you always know exactly where you stand."}]},
    # Scene 8 — 1:44–1:57
    {"scene": 8, "start": 104.40, "end": 107.20, "parts": [
        {"text": "Staff see every queue at a glance."}]},
    {"scene": 8, "start": 107.50, "end": 110.60, "parts": [
        {"text": "Move tickets up, and update status instantly."}]},
    {"scene": 8, "start": 110.90, "end": 113.80, "parts": [
        {"text": "Track waiting and service time, live."}]},
    {"scene": 8, "start": 114.10, "end": 116.60, "parts": [
        {"text": "And keep the whole branch moving."}]},
    # Scene 9 — 1:57–2:08
    {"scene": 9, "start": 117.40, "end": 120.10, "parts": [
        {"text": "One customer journey. Multiple queues."}]},
    {"scene": 9, "start": 120.40, "end": 123.70, "parts": [
        {"text": "Ticket A-104 finishes payment and moves straight to pickup, same ticket.",
         "say": "Ticket A one oh four finishes payment and moves straight to pickup. Same ticket."}]},
    {"scene": 9, "start": 124.00, "end": 127.50, "parts": [
        {"text": "When the order is ready, they collect it, and the journey is complete."}]},
    # Scene 10 — 2:08–2:22
    {"scene": 10, "start": 128.30, "end": 132.90, "parts": [
        {"text": "One platform for every customer-serving business, from restaurants to clinics, banks to service centers."}]},
    {"scene": 10, "start": 133.80, "end": 136.60, "parts": [
        {"text": "Flexora Queue Management System."}]},
    {"scene": 10, "start": 137.00, "end": 139.50, "parts": [
        {"text": "Your workflows. Your queues. Your way."}]},
    {"scene": 10, "start": 139.80, "end": 141.70, "parts": [
        {"text": "Move every customer forward."}]},
]

# ---------------------------------------------------------------------------
# SFX cues: (sound name, global start seconds, gain dB)
# ---------------------------------------------------------------------------
SFX_FILES: dict[str, float] = {
    "whoosh": 0.85,
    "click": 0.10,
    "pop": 0.30,
    "scan": 0.42,
    "chime": 1.80,
    "swell": 2.60,
    "sparkle": 1.50,
    "tap": 0.20,
    "sweep": 2.20,
}

SFX_EVENTS: list[tuple[str, float, float]] = [
    # Scene 1 — business switches
    ("whoosh", 2.0, -24.0), ("whoosh", 4.0, -24.0), ("whoosh", 6.0, -24.0),
    ("whoosh", 8.0, -24.0), ("whoosh", 10.0, -24.0),
    # Scene 2 — chaos pops, sweep, resolve
    ("pop", 12.35, -19.0), ("pop", 13.05, -20.0), ("pop", 13.75, -19.0),
    ("pop", 14.45, -20.0), ("pop", 15.15, -19.0),
    ("sweep", 18.60, -10.0), ("chime", 20.70, -15.0),
    # Scene 3 — brand reveal + dashboard
    ("swell", 22.05, -9.0), ("sparkle", 22.75, -12.0), ("whoosh", 25.15, -19.0),
    ("pop", 25.70, -19.0), ("pop", 26.10, -19.0), ("pop", 26.50, -19.0),
    ("pop", 26.90, -19.0), ("pop", 27.30, -19.0), ("pop", 27.70, -19.0),
    ("chime", 28.35, -14.0),
    # Scene 4 — segment switches, workflow rows, tiles
    ("whoosh", 40.0, -21.0), ("whoosh", 45.0, -21.0), ("whoosh", 50.0, -21.0),
    ("whoosh", 55.0, -21.0),
    ("pop", 34.90, -21.0), ("pop", 35.25, -21.0), ("pop", 35.60, -21.0),
    ("pop", 40.55, -21.0), ("pop", 40.90, -21.0), ("pop", 41.25, -21.0),
    ("pop", 45.55, -21.0), ("pop", 45.90, -21.0), ("pop", 46.25, -21.0),
    ("pop", 50.55, -21.0), ("pop", 50.90, -21.0), ("pop", 51.25, -21.0),
    ("pop", 55.22, -18.0), ("pop", 55.58, -18.0), ("pop", 55.94, -18.0),
    ("pop", 56.30, -18.0), ("pop", 56.66, -18.0), ("pop", 57.02, -18.0),
    ("chime", 58.40, -15.0),
    # Scene 5 — workflows select
    ("pop", 64.30, -20.0), ("pop", 64.55, -20.0), ("pop", 64.80, -20.0),
    ("click", 65.50, -15.0), ("pop", 65.65, -20.0),
    ("click", 69.00, -15.0), ("pop", 69.15, -20.0),
    ("click", 72.50, -15.0), ("pop", 72.65, -20.0),
    ("chime", 75.80, -15.0),
    # Scene 6 — duplicate, customize, operate
    ("click", 79.75, -13.0), ("whoosh", 80.05, -17.0), ("pop", 81.85, -16.0),
    ("chime", 83.10, -15.0), ("pop", 85.40, -19.0), ("chime", 86.60, -15.0),
    # Scene 7 — scan, join, track, second queue
    ("scan", 93.25, -13.0), ("chime", 94.15, -14.0),
    ("pop", 95.90, -18.0), ("pop", 96.80, -18.0),
    ("whoosh", 100.15, -19.0), ("scan", 100.80, -13.0), ("chime", 101.55, -14.0),
    ("pop", 103.15, -18.0),
    # Scene 8 — drag, drop, status update
    ("click", 105.50, -15.0), ("click", 107.35, -15.0), ("pop", 107.42, -19.0),
    ("click", 109.25, -15.0), ("chime", 109.60, -16.0),
    # Scene 9 — tap, payment, pick-up, complete
    ("tap", 119.15, -13.0), ("chime", 119.50, -14.0), ("whoosh", 120.25, -17.0),
    ("pop", 124.50, -15.0), ("chime", 124.70, -13.0),
    ("pop", 126.90, -16.0), ("chime", 127.15, -12.0),
    # Scene 10 — montage + brand
    ("pop", 128.25, -18.0), ("pop", 128.50, -18.0), ("pop", 128.75, -18.0),
    ("pop", 129.00, -18.0), ("pop", 129.25, -18.0), ("pop", 129.50, -18.0),
    ("swell", 133.10, -9.0), ("sparkle", 133.75, -12.0), ("chime", 134.35, -13.0),
    ("chime", 137.10, -16.0), ("chime", 139.90, -13.0),
]

# Still frames selected for Stage 3 / Stage 4 review (global frames).
SELECTED_REVIEW_FRAMES: list[int] = [
    150,   # S1 retail environment
    470,   # S2 chaos
    640,   # S2 clean sweep result
    730,   # S3 brand reveal
    960,   # S3 dashboard
    1140,  # S4 restaurant workflows
    1540,  # S4 clinic workflows
    1800,  # S4 montage
    2220,  # S5 all workflows
    2620,  # S6 duplicated + customized
    2930,  # S7 clinic tracking
    3090,  # S7 salon second queue
    3420,  # S8 after drag + status
    3790,  # S9 pickup ready/handover
    3930,  # S10 montage
    4230,  # S10 final brand + CTA
]

assert TOTAL_FRAMES == 4260, TOTAL_FRAMES
assert abs(DURATION - 142.0) < 1e-9
for _s in SCENES:
    _start = scene_start_frame(int(_s["scene"]))
    for _f in SELECTED_REVIEW_FRAMES:
        pass
for _f in SELECTED_REVIEW_FRAMES:
    assert 0 <= _f < TOTAL_FRAMES
for _v in VOICE:
    _s0 = scene_start_seconds(int(_v["scene"]))
    _s1 = _s0 + SCENE_BY_N[int(_v["scene"])]["frames"] / FPS
    assert _s0 <= float(_v["start"]) < float(_v["end"]) <= _s1 + 1e-9, _v
