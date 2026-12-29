"""Run from repository root. Independent readings supplement the studio thermal guard."""
from pathlib import Path
import subprocess,os,json,time,sys
root=Path("productions/cardboard_camera")
logs=root/"work"/"measurements"
logs.mkdir(exist_ok=True,parents=True)
sensor=next(p.parent for p in Path("/sys/class/hwmon").glob("*/name") if p.read_text().strip()=="coretemp")
def temperature():
    return max(int(p.read_text()) for p in sensor.glob("temp*_input"))/1000
stage=sys.argv[1]
workflow=[".venv/bin/python","-m","stickman_studio.pipeline.workflow"]
frames=json.loads((root/"shot_manifest.json").read_text())["selected_review_frames"]
commands={
"stills":workflow+["stills",root,"--thermal-protection","--max-workers","1","--batch-stills","--max-retries","0","--graphics-profile","deterministic","--graphics-output-policy","pixel_locked",*[v for f in frames for v in ["--frame",str(f)]],"--execute","--json"],
"sheet":workflow+["review",root,"--action","sheet","--execute","--json"],
"audio":workflow+["audio",root,"--action","master","--plan",root/"audio_sources/audio_plan.json","--handoff",root/"audio_master/audio-handoff.json","--execute","--json"],
"compose":[".venv/bin/python",root/"sound.py"],
"geometry":["node",root/"check.cjs"],
"types":["remotion-entry/node_modules/.bin/tsc","--noEmit","--strict","--skipLibCheck","--esModuleInterop","--target","ES2020","--module","Preserve","--moduleResolution","Bundler","--jsx","react-jsx","remotion-entry/src/cardboard-camera/register.tsx"],
"check":["remotion-entry/node_modules/.bin/tsc","-p","remotion-entry"],
"preflight":workflow+["preflight",root,"--json"],
"final":workflow+["finalize",root,"--output",root/"deliverables/cardboard_camera.mp4","--concurrency","1","--graphics-profile","deterministic","--graphics-output-policy","pixel_locked","--execute","--json"]}
cmd=["powerprofilesctl","launch","--profile","power-saver","--",*commands[stage],*sys.argv[2:]]
t=time.time()
out=logs/f"{stage}-{int(t)}.log"
temps=[temperature()]
with out.open("w") as fp:
    proc=subprocess.Popen(cmd,stdout=fp,stderr=subprocess.STDOUT,env=dict(os.environ,PYTHONPATH="src"))
    while proc.poll() is None:
        try: proc.wait(.5)
        except subprocess.TimeoutExpired: pass
        temps.append(temperature())
stats=dict(start=t,seconds=round(time.time()-t,3),stage=stage,code=proc.returncode,log=str(out),C=[temps[0],max(temps),temps[-1]])
with (logs/"times.jsonl").open("a") as fp: print(json.dumps(stats),file=fp)
print(stats)
if proc.returncode: print(out.read_text()[-1250:])
sys.exit(proc.returncode)
