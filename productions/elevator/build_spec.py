"""Cartoon 3D elevator demo: 5 contiguous shots rebuilding one 450-frame clock."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1]))
from templates.educational.build_spec import Shot, build_spec, write_spec

CARDS = [
    ("LOBBY", 90, "كيف يعمل المصعد؟", "في اللوبي يقترب شخص ويضغط الزر", "لنفتح الجدار ونرى الداخل", (20, 56, 80)),
    ("CUTAWAY", 90, "داخل بئر المصعد", "نكشف الجدار لنرى الأجزاء الداخلية", "البكرة والمحرك والحبال والكابينة", (12, 36, 60, 84)),
    ("MACHINE", 120, "المحرك والبكرة", "محرك يحرّك بكرة الاحتكاك", "وحبال ترفع الكابينة وتوازن الثقل", (15, 40, 70, 105)),
    ("TRAVEL", 90, "الكابينة والثقل", "الكابينة ترتفع إلى الأعلى", "والثقل ينزل المسافة نفسها", (10, 35, 60, 80)),
    ("SUMMARY", 60, "توازن بسيط", "هكذا يعمل المصعد", "حركة متعاكسة بدقة", (15, 40)),
]


def make():
    shots = [
        Shot(label.lower(), frames, heading, first, second, label, "",
             review_local, "Continuous camera or cutaway view")
        for label, frames, heading, first, second, review_local in CARDS
    ]
    production, manifest = build_spec(
        HERE.name, "كيف يعمل المصعد", "elevator", shots,
        seconds=15, language="ar", caption_words=0, renderer="hybrid",
    )
    production["characters"] = {
        "guide": {
            "libraryId": "hero",
            "name": "Guide",
            "headShape": "round",
            "scale": 1,
            "defaultPose": "stand",
            "defaultExpression": "curious",
            "defaultMotion": "idle",
        }
    }
    production["backgroundColor"] = "#0A1528"
    start = 0
    for i, (shot, (label, frames, heading, first, second, _)) in enumerate(zip(production["shots"], CARDS)):
        shot["params"].update(
            variant="cartoon-3d", start=start, heading=heading,
            first=first, second=second, label=f"{i + 1:02d}  /  {label}",
        )
        start += frames
    return production, manifest


if __name__ == "__main__":
    write_spec(HERE, *make())
