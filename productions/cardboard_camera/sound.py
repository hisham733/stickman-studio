"""Original mallet score and synthetic foley. Times in seconds, synchronized to 30 fps."""
from pathlib import Path
import wave,json
import numpy as np
out=Path(__file__).parent/"audio_sources"
out.mkdir(exist_ok=True)
sr=48000
rng=np.random.default_rng(172)
music,foley,air=[np.zeros((60*sr,2)) for _ in range(3)]
events=[]
def stamp(track,name,start,dur,amp,hz,bend=0,noise=0,pan=0,attack=.004,decay=4):
    i=round(start*sr)
    t=np.arange(min(round(dur*sr),len(track)-i))/sr
    if not len(t):return
    phase=2*np.pi*t*(hz+.5*bend*t/dur)
    note=np.sin(phase)+.26*np.sin(phase*2.006)+.12*np.sin(phase*4.02)*np.exp(-18*t)
    if noise:
        step=max(1,int(sr/hz/2))
        n=np.interp(np.arange(len(t)),np.arange(0,len(t)+step,step),rng.normal(size=(len(t)-1)//step+2))
        note=note*(1-noise)+noise*n
    note*=amp*np.minimum(t/attack,1)*np.minimum((dur-t)/.025,1)*np.exp(-decay*t/dur)
    track[i:i+len(t),0]+=note*(1-pan)
    track[i:i+len(t),1]+=note*(1+pan)
    if track is foley: events.append([name,round(start,4),round(start*30)])
def pluck(t,key,v=.064,d=1.15,pan=.15):
    stamp(music,"felt",t,d,v,440*2**((key-69)/12),pan=pan,attack=.012)
# Alternating marimba and muted thumb piano, five-beat phrases.
for j in range(24):
    root=[50,47,43,45,50,54,55,45,47,43,50,45][j%12]
    chord=[0,7,15 if root in (47,54) else 16,21,26]
    base=j*2.5
    pluck(base,root,.087,2.1,-.1)
    for k in range(1,4):pluck(base+.046*k,root+chord[k],.034,2.1,.24*(-1)**k)
    for k,dt in enumerate([.5,.875,1.5,2,2.25]):
        if j==23 or (k+j)%5==3 or 33<base+dt<47 and k%2: continue
        pluck(base+dt,root+chord[[3,2,4,1,2,3,1][(j+k)%7]],.045+.01*(k%2),.79,(-1)**k*.38)
for t in range(60):
    outside=t<5 or 25<=t<33 or t>=55
    for side in [-.6,.6]:
        stamp(air,"wind",t,2,.018 if outside else .009,380 if outside else 150,noise=1,pan=side,attack=.8,decay=.95)
        stamp(air,"leaves",t,2,.004,3600 if outside else 920,noise=1,pan=side,attack=.94,decay=.9)
for t in [.4,2.9,25.4,27.8,30.5,55.3,58.5]:
    for i in range(3):stamp(air,"finch",t+i*.165,.134,.016,2050+320*i,710-280*i,pan=-.4)
def rustle(name,t,d,v,hz,n):
    for a in sorted(rng.uniform(t,t+d,n)):
        stamp(foley,name,a,.025+rng.random()*.08,v*rng.uniform(.25,1),hz*rng.uniform(.62,1.5),noise=1,pan=rng.uniform(-.5,.5))
for i,f in enumerate([185,211,229,247,267,289,334,396,447,570,623,734,764,778,792,806]):
    t=f/30
    stamp(foley,"foot" if f>750 else "contact",t,.28,.19,[135,302,210,180,1300,510][i] if i<6 else 125,-76,.27)
    rustle("cardboard" if f<750 else "step",t-.08,.16,.043,730,13)
for t in [6.83,13.7,14.75,16.27]:rustle("foil",t,.32,.048,9600,32)
for t in [7.32,19.43,20.53,23.23]:rustle("paper",t,.45,.032,3500,29)
for start,length,n in [(345,51,5),(510,60,8)]:
    for k in range(n):
        t=(start+(k+.5)*length/n)/30
        rustle("shear",t-.086,.091,.072,4700,14)
        stamp(foley,"snip",t,.073,.126,1880,-610,.48)
for k in range(4):
    t=(638+13*k)/30
    rustle("peel",t,.365,.048,6100,51)
    stamp(foley,"tape",t,.36,.036,360,610,.59)
    stamp(foley,"snap",t+.37,.13,.13,970,-700,.78)
stamp(foley,"puncture",490/30,.102,.25,1850,-1500,.4)
for t in [1.3,29.4,36.55,39.6,43.15,52.6,57.17]:
    for k,h in enumerate([587,880,1318]):
        stamp(foley,"glint",t+k*.117,1.23,.083,h,pan=.3*k-.3)
for t in [1052/30,1144/30,41,42,49.8]:
    stamp(foley,"light",t,2,.049,330,655,pan=.23,attack=.54,decay=1.9)
for t in [3.74,31.7,48.31,56.8]:
    stamp(foley,"double take",t,.29,.096,603,-394)
    stamp(foley,"double take",t+.19,.32,.073,335,490)
for t in [30.1,31.3,55.5,56.28,56.76]:rustle("wings",t,.28,.024,4200,12)
cues=[]
for name,track in [("glass_and_wood",music),("foley",foley),("room_and_garden",air)]:
    track[int(sr*59.53):]*=np.linspace(1,0,len(track[int(sr*59.53):]))[:,None]
    assert np.abs(track).max()<1
    with wave.open(str(out/(name+".wav")),"wb") as w:
        w.setparams((2,2,sr,0,"NONE",""))
        w.writeframes((track*32766).astype("<i2").tobytes())
    cues.append(dict(cue_id=name,kind="music" if track is music else "sfx",path=name+".wav",start_seconds=0,duration_seconds=60,gain_db=0,loop=False))
(out/"events.json").write_text(json.dumps(sorted(events,key=lambda v:v[1])))
(out/"audio_plan.json").write_text(json.dumps(dict(schema_version="1.0",timeline=dict(duration_seconds=60,fps=30,frame_count=1800),cues=cues,allowed_silence_windows=[],voice_overlap_policy=dict(mode="allow",max_overlap_seconds=0,allowed_pairs=[]),scene_voice_overlap_policies={}),indent=2))
