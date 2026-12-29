"""Inspect decoded frame changes and compare the published frames with human-reviewed stills."""
import json,subprocess
from pathlib import Path
import numpy as np
from PIL import Image

root=Path(__file__).parent
video=root/"deliverables/cardboard_camera.mp4"
sheet=json.loads((root/"work/review/reports/stage3-run-2-20261228T162125-7d669a24/contact-sheet.json").read_text())
shots=json.loads((root/"shot_manifest.json").read_text())["shots"]
frames=subprocess.check_output(["ffmpeg","-v","error","-threads","1","-i",video,"-filter_threads","1","-vf","scale=108:192:flags=area","-pix_fmt","rgb24","-f","rawvideo","-"])
images=np.frombuffer(frames,dtype=np.uint8).reshape(-1,192,108,3)
assert len(images)==1800
results=[]
for shot,tile in zip(shots,sheet["tiles"],strict=True):
    a,b=shot["start_frame"],shot["end_frame"]
    f=tile["frame"]
    assert a<=f<=b
    with Image.open(tile["output_path"]) as still:
        ref=np.array(still.convert("RGB").resize((108,192),Image.Resampling.BOX),dtype=np.int16)
    changes=np.abs(np.diff(images[a:b+1].astype(np.int16),axis=0)).mean(axis=(1,2,3))
    results.append(dict(frame=f,start=a,first_frame_mean=float(images[a].mean()),
                        reference_mean_absolute_error=float(np.abs(images[f]-ref).mean()),
                        peak_frame_change=float(changes.max()),mean_frame_change=float(changes.mean())))
(root/"work/motion-inspection.json").write_text(json.dumps(results,indent=2))
for key in list(results[0])[2:]:
    print(key,min(r[key] for r in results),max(r[key] for r in results))
assert len(results)==28
assert all(r["reference_mean_absolute_error"]<10 and r["first_frame_mean"]>15 and r["peak_frame_change"]>0 for r in results)
