from pathlib import Path
import json
root=Path(__file__).parent
title="How Can a Tiny Hole Create an Image?"
scenes=[
("The impossible image",[(39,"Into the hood"),(84,"A world reversed"),(150,"Double take")]),
("The materials",[(198,"At the bench"),(254,"Foil paper tape"),(300,"Pin and shears")]),
("Building the camera",[(345,"Square the box"),(408,"Cut a small window"),(461,"Lay foil"),(510,"Pierce once"),(582,"Cut the back"),(638,"Stretch tracing paper"),(693,"Seal seams"),(750,"Fit the hood")]),
("First experiment",[(810,"Garden steps"),(868,"Shade and aim"),(927,"Developing view"),(990,"Follow the wings")]),
("Straight lines",[(1050,"Open the side"),(1140,"Crown to bottom"),(1230,"Roots to top"),(1335,"Every point"),(1440,"The whole image")]),
("A wider hole",[(1494,"What changes"),(1578,"Bundles overlap"),(1650,"Brightness and detail")]),
("Camera obscura",[(1716,"A visitor"),(1800,"A camera without a lens")])]
spec=dict(schema_version="1.0",id="cardboard_camera",title=title,fps=30,width=1080,height=1920,backgroundColor="#12243b",characters=dict(kit=dict(libraryId="hero",name="Kit",headShape="round",scale=1,defaultPose="stand",defaultExpression="happy",defaultMotion="idle")),shots=[])
manifest=dict(schema_version="1.0",production_id=spec["id"],title=title,duration_seconds=60,resolution="1080x1920",aspect_ratio="9:16",fps=30,total_frames=1800,shots=[],scenes=[])
frames=[19,65,130,185,245,291,329,385,442,495,564,619,675,736,789,850,914,967,1038,1127,1216,1316,1410,1480,1563,1626,1694,1770]
start=0
for scene,(name,items) in enumerate(scenes,1):
    group=dict(scene=scene,name=name,start_seconds=start/30,end_seconds=items[-1][0]/30,shots=[])
    manifest["scenes"].append(group)
    for end,label in items:
        n=len(spec["shots"])+1
        assert start<=frames[n-1]<end
        shot=dict(id=f"camera-{n:02}",title=label,template="insert",backdrop="street",accent="#ffad37",characters=[],props=[],params=dict(scene=scene,start=start),durationInFrames=end-start)
        spec["shots"].append(shot)
        manifest["shots"].append(dict(**shot,shot_number=n,scene=scene,name=label,start_frame=start,end_frame=end-1,duration_frames=end-start,start_seconds=start/30,end_seconds=end/30,duration_seconds=(end-start)/30))
        group["shots"].append(n)
        start=end
assert start==1800 and n==len(frames)
manifest.update(selected_review_frames=frames,reviewPolicy=dict(frames=frames))
for file,data in [("production_spec",spec),("studio_production",spec),("shot_manifest",manifest)]:
    (root/(file+".json")).write_text(json.dumps(data,indent=2)+"\n")
