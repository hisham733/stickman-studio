"""Supplement Studio QA after publication. Decode once for black frames and frame count."""
from pathlib import Path
import json,subprocess
from fractions import Fraction
root=Path(__file__).parent
video=root/"deliverables/cardboard_camera.mp4"
if not video.is_file():raise SystemExit("No published video")
info=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-show_format","-of","json",video]))
v,a=[next(s for s in info["streams"] if s["codec_type"]==kind) for kind in ("video","audio")]
assert (v["codec_name"],v["width"],v["height"],Fraction(v["avg_frame_rate"]))==("h264",1080,1920,30)
assert (a["codec_name"],a["sample_rate"],a["channels"])==("aac","48000",2)
assert float(v["duration"])==float(info["format"]["duration"])==60
assert abs(float(a["duration"])-60)<.022
log=subprocess.run(["ffmpeg","-hide_banner","-nostats","-threads","1","-i",video,"-an","-vf","blackframe=amount=97:threshold=32","-progress","pipe:1","-f","null","-"],capture_output=True,text=True,check=True)
frames=int([line.split("=")[1] for line in log.stdout.splitlines() if line.startswith("frame=")][-1])
black=[line for line in log.stderr.splitlines() if "pblack:" in line]
(root/"work/delivery-inspection.json").write_text(json.dumps(dict(probe=info,decoded_frames=frames,black_frames=black),indent=2))
assert frames==1800 and not black,(frames,black)
print("Passed: 1,800 frames, 60 s, no black frames detected")
