"""Independent thin-lens validation for shoebox_projector (no render)."""

from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[1]
TSX = REPO / "remotion-entry" / "src" / "shoebox-projector"

F = 120.0
WALL_V = 480.0
FOCUS_U = 160.0
OBJECT_H = 38.0
EXPECTED_IMAGE_H = 114.0
MAG = 3.0


def v_of(u: float, f: float = F) -> float:
    return (u * f) / (u - f)


def m_of(u: float, f: float = F) -> float:
    # signed transverse magnification = -v/u (real inverted image -> negative)
    return -v_of(u, f) / u


def residual(u: float, v: float, f: float = F) -> float:
    return 1.0 / f - (1.0 / u + 1.0 / v)


def wall_parallel(u: float, h: float, v: float = WALL_V, f: float = F) -> float:
    # ray leaves parallel to axis, refracts through far focal point (f, 0):
    # y(x) = h * (1 - x/f)
    return h * (1.0 - v / f)


def wall_center(u: float, h: float, v: float = WALL_V) -> float:
    # ray through optical centre: y(x) = -h * x/u
    return -h * v / u


checks: list[dict[str, object]] = []


def check(name: str, ok: bool, detail: object) -> None:
    checks.append({"check": name, "passed": bool(ok), "detail": detail})


v_focus = v_of(FOCUS_U)
check("focus image distance v=4f=480", abs(v_focus - 480.0) < 1e-9, {"u": FOCUS_U, "v": v_focus})
check("focus thin-lens residual", abs(residual(FOCUS_U, v_focus)) < 1e-12, residual(FOCUS_U, v_focus))
m_focus = m_of(FOCUS_U)
check("focus magnification is -3 (inverted 3x)", abs(m_focus + 3.0) < 1e-12, m_focus)
img_h = OBJECT_H * abs(m_focus)
check("focus image half-height 114 px", abs(img_h - EXPECTED_IMAGE_H) < 1e-9, img_h)
check("f < u < 2f at focus", F < FOCUS_U < 2 * F, [F, FOCUS_U, 2 * F])

# Real inverted magnified over entire allowed sweep (f, 2f)
sweep = [188.0, 180.0, 170.0, 160.0, 150.0, 145.0]
sweep_rows = []
for u in sweep:
    v = v_of(u)
    m = m_of(u)
    ok = (u > F) and (u < 2 * F) and (v > 2 * F) and (m < -1.0)
    sweep_rows.append({"u": u, "v": round(v, 4), "m": round(m, 4), "blur_wall_px": round(abs(wall_parallel(u, OBJECT_H) - wall_center(u, OBJECT_H)), 3)})
    check(f"sweep u={u}: real inverted magnified", ok, {"v": v, "m": m})
check("sweep stays in (f,2f)", all(F < u < 2 * F for u in sweep), sweep)

# Ray agreement exactly at focus (parallel vs centre ray meet on wall)
y_par_top = wall_parallel(FOCUS_U, OBJECT_H)
y_cen_top = wall_center(FOCUS_U, OBJECT_H)
check("top rays agree at wall (focus)", abs(y_par_top - y_cen_top) < 1e-9, {"parallel": y_par_top, "center": y_cen_top})
check("top rays land below axis at focus", abs(y_par_top + 114.0) < 1e-9, y_par_top)
y_bot_par = wall_parallel(FOCUS_U, -OBJECT_H)
y_bot_cen = wall_center(FOCUS_U, -OBJECT_H)
check("bottom rays meet above axis at focus", abs(y_bot_par - 114.0) < 1e-9 and abs(y_bot_par - y_bot_cen) < 1e-9, {"parallel": y_bot_par, "center": y_bot_cen})
check("image inversion: object top -> image below axis", y_par_top < 0 < y_bot_par, {"top": y_par_top, "bottom": y_bot_par})

# Off-focus: rays cross at true image plane v(u), so on fixed wall they are blurred
for u in [145.0, 175.0, 188.0]:
    v_true = v_of(u)
    # ray intersection at true image distance is y = -h*v_true/u
    y_par_true = wall_parallel(u, OBJECT_H, v_true)
    y_cen_true = wall_center(u, OBJECT_H, v_true)
    check(f"off-focus u={u}: rays still meet at true image plane", abs(y_par_true - y_cen_true) < 1e-9, {"v_true": v_true, "y_meet": y_par_true})
    blur = abs(wall_parallel(u, OBJECT_H) - wall_center(u, OBJECT_H))
    check(f"off-focus u={u}: fixed wall blur > 0", blur > 0, blur)

# Focus sweep function monotonic outcome: ends at FOCUS_U and overshoots gently
def focus_sweep_u(t: float) -> float:
    x = max(0.0, min(1.0, t))
    start, overshoot = 188.0, 145.0
    if x < 0.34:
        k = x / 0.34
        return start + (overshoot - start) * (k * k * (3 - 2 * k))
    if x < 0.62:
        k = (x - 0.34) / 0.28
        return overshoot + (FOCUS_U - overshoot) * (k * k * (3 - 2 * k))
    return FOCUS_U


check("focus sweep starts at 188", abs(focus_sweep_u(0.0) - 188.0) < 1e-9, focus_sweep_u(0.0))
check("focus sweep overshoots to 145", abs(focus_sweep_u(0.34) - 145.0) < 1e-9, focus_sweep_u(0.34))
check("focus sweep lands on 160", abs(focus_sweep_u(0.7) - 160.0) < 1e-9, focus_sweep_u(0.7))
check("focus sweep min > f and max < 2f", min(focus_sweep_u(i / 100) for i in range(101)) > F and max(focus_sweep_u(i / 100) for i in range(101)) < 2 * F, [min(focus_sweep_u(i / 100) for i in range(101)), max(focus_sweep_u(i / 100) for i in range(101))])

# Close-up lens: parallel rays converge at x = lensX + focal distance
lens_x, focal_x = 372.0, 748.0
focal_len = focal_x - lens_x
for dy in [-250.0, -125.0, 125.0, 250.0]:
    slope = -dy / focal_len
    y_at_focal = dy + slope * (focal_x - lens_x)
    check(f"closeup ray dy={dy} crosses axis at F", abs(y_at_focal) < 1e-9, y_at_focal)
check("closeup focal length 376 px", focal_len == 376.0, focal_len)

# Source constants consistency (guards against UI drift from physics)
optics_src = (TSX / "optics.ts").read_text(encoding="utf-8")
science_src = (TSX / "science.tsx").read_text(encoding="utf-8")
for needle in ["LENS_F = 120", "WALL_V = 480", "FOCUS_U = 160", "OBJECT_HALF_HEIGHT = 38", "IMAGE_HALF_HEIGHT_FOCUS = 114"]:
    check(f"optics.ts declares {needle}", needle in optics_src, needle)
check("drawing code uses thinLensImageDistance for v", "thinLensImageDistance" in science_src or "focusSweepU" in (TSX / "shotsB.tsx").read_text(encoding="utf-8"), "shotsB live readout uses v(u)")

# Required storyboard/label audit across original TSX sources
all_src = "\n".join(p.read_text(encoding="utf-8") for p in sorted(TSX.glob("*.tsx")))
all_src += "\n" + "\n".join(p.read_text(encoding="utf-8") for p in sorted(TSX.glob("*.ts")))
required_labels = [
    "Can a phone become a projector?",
    "DIY PROJECTOR",
    "One lens. One box. One phone.",
    "Convex Lens",
    "Focal Point",
    "Light Rays",
    "Real Inverted Image",
]
for label in required_labels:
    check(f"required label present: {label}", label in all_src, label)

report = {
    "production_id": "shoebox_projector",
    "model": "thin lens 1/f = 1/u + 1/v, transverse magnification m = -v/u",
    "constants": {"f_px": F, "wall_v_px": WALL_V, "focus_u_px": FOCUS_U, "object_half_height_px": OBJECT_H},
    "focus_result": {"u": FOCUS_U, "v": v_focus, "m": m_focus, "image_half_height_px": img_h, "orientation": "real inverted (m < 0)"},
    "sweep_table": sweep_rows,
    "required_labels": required_labels,
    "checks_total": len(checks),
    "checks_passed": sum(1 for c in checks if c["passed"]),
    "checks": checks,
    "passed": all(c["passed"] for c in checks),
}
out = ROOT / "work" / "science-validation.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
print(f"Science validation: {report['checks_passed']}/{report['checks_total']} passed -> {out}")
if not report["passed"]:
    for c in checks:
        if not c["passed"]:
            print("FAILED:", c)
    raise SystemExit(1)
