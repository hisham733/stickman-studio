#!/usr/bin/env python3
"""Deterministic fake Remotion still executable used for Stage 3 fault tests.

The real renderer invokes:
    node <remotion-cli.js> still <entry> <composition> <output> --props=<path>
         --frame <n> --image-format <fmt> --log=error

Tests point ``node_binary`` at a small launcher that execs this file, so the
argument positions stay identical to the real CLI.
"""

from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path

from PIL import Image


def _arg_value(args: list[str], flag: str) -> str | None:
    for index, item in enumerate(args):
        if item == flag and index + 1 < len(args):
            return args[index + 1]
        if item.startswith(flag + "="):
            return item[len(flag) + 1 :]
    return None


def _increment_state(path: Path) -> int:
    with path.open("a+", encoding="utf-8") as handle:
        handle.seek(0)
        raw = handle.read().strip()
        count = int(raw) if raw.isdigit() else 0
        count += 1
        handle.seek(0)
        handle.truncate()
        handle.write(str(count))
        handle.flush()
        os.fsync(handle.fileno())
        return count


def _format_name(image_format: str) -> str:
    if image_format == "jpeg":
        return "JPEG"
    if image_format == "webp":
        return "WEBP"
    return "PNG"


def main() -> int:
    args = sys.argv[1:]
    try:
        still_index = args.index("still")
    except ValueError:
        print("fake still renderer: missing 'still' command", file=sys.stderr)
        return 2
    if len(args) <= still_index + 3:
        print("fake still renderer: missing positional arguments", file=sys.stderr)
        return 2
    output_path = Path(args[still_index + 3])
    props_value = _arg_value(args, "--props")
    assert props_value is not None, "missing --props"
    props = json.loads(Path(props_value).read_text(encoding="utf-8"))
    production = props["production"]
    width = int(production.get("width", 1080))
    height = int(production.get("height", 1920))
    image_format = _arg_value(args, "--image-format") or "png"
    frame_text = _arg_value(args, "--frame") or "0"
    frame = int(frame_text)
    mode = os.environ.get("STILLS_FAKE_MODE", "success")
    pid_log = os.environ.get("STILLS_FAKE_PID_LOG")
    if pid_log:
        with Path(pid_log).open("a", encoding="utf-8") as handle:
            handle.write(f"{os.getpid()}\n")

    if mode == "timeout":
        time.sleep(30)
        return 0
    if mode == "cancel-sleep":
        time.sleep(30)
        return 0
    if mode == "nonzero":
        print("simulated failure", file=sys.stderr)
        return 3
    if mode == "missing":
        return 0
    if mode == "corrupt":
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_bytes(b"not an image")
        return 0
    if mode == "invalid-dims":
        width += 7
        height += 5
    if mode == "fail-first":
        state_path = Path(os.environ["STILLS_FAKE_STATE"])
        fail_count = int(os.environ.get("STILLS_FAKE_FAIL_COUNT", "1"))
        count = _increment_state(state_path)
        if count <= fail_count:
            print(f"simulated transient failure {count}", file=sys.stderr)
            return 4

    output_path.parent.mkdir(parents=True, exist_ok=True)
    color_value = (frame * 37) % 256
    image = Image.new("RGB", (width, height), (color_value, 40, 90))
    image.save(output_path, format=_format_name(image_format))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
