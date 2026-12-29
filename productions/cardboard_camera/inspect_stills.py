"""Read only Stage 3 images. Write a compact mobile-scale inspection copy."""
from pathlib import Path
import json,sys
from PIL import Image,ImageStat,ImageDraw
base=Path(__file__).parent
run=Path(sys.argv[1])
frames=json.loads((base/"shot_manifest.json").read_text())["selected_review_frames"]
files=sorted(p for p in (run/"stills").rglob("*") if p.suffix.lower() in (".png",".jpeg",".jpg"))
assert len(files)==len(frames),(len(files),files[:1])
im=Image.new("RGB",(4*225,7*427),"#142031")
draw=ImageDraw.Draw(im)
stats=[]
for i,p in enumerate(files):
    with Image.open(p) as raw:
        assert raw.size==(1080,1920)
        thumb=raw.convert("RGB").resize((225,400))
    mean=ImageStat.Stat(thumb.convert("L")).mean[0]
    assert mean>15,p
    x=i%4*225
    y=i//4*427
    im.paste(thumb,(x,y))
    draw.text((x+7,y+406),p.stem[:32],fill="white")
    stats.append((str(p),round(mean,2)))
out=base/"work"/"measurements"
im.save(out/(run.name+"-overview.jpg"),quality=93)
(out/(run.name+"-luma.json")).write_text(json.dumps(stats,indent=2))
print(len(stats),min(v for _,v in stats),max(v for _,v in stats))
