from PIL import Image,ImageDraw
import sys
from pathlib import Path
folder=Path(sys.argv[1]);pics=sorted(folder.glob('*.png'))
sheet=Image.new('RGB',(6*260,4*466),'#112549');d=ImageDraw.Draw(sheet)
for i,path in enumerate(pics):
    im=Image.open(path);assert im.size==(1080,1920)
    x,y=i%6*260,i//6*466
    sheet.paste(im.resize((252,448),Image.Resampling.LANCZOS),(x,y));d.text((x+6,y+449),path.stem)
sheet.save(folder.parent/('contact.jpg' if folder.name=='keyframes' else folder.name+'.jpg'),quality=94)
