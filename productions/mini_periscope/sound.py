"""Run in the production folder with numpy, ffmpeg and Piper on PATH."""
import numpy as np, subprocess as sp, wave, json, os
from pathlib import Path
S=48000
T=np.arange(S*10)/S
vo=np.zeros_like(T)
music,fx=[np.zeros((len(T),2)) for _ in range(2)]
def save(name,x):
    with wave.open('public/'+name+'.wav','wb') as w:
        w.setparams((1 if x.ndim==1 else 2,2,S,0,'NONE','NONE'))
        w.writeframes((np.clip(x,-1,1)*32766).astype('<i2').tobytes())
def convert(file,filters):
    return np.frombuffer(sp.check_output(['ffmpeg','-loglevel','error','-i',str(file),'-af',filters,'-ar',str(S),'-ac','1','-f','f32le','-']),'<f4')
lines=[("Can't see over a wall?",.08,1.42),('Grab some cardboard and two mirrors.',1.81,1.74),('Place both mirrors at forty-five degrees.',3.65,2.25),('Light bounces twice...',6.19,1.71),('and now you can!',8.31,1.35)]
for i,(line,at,dur) in enumerate(lines):
    src=Path('review')/('clarity.wav' if i==2 else f'take{i}.wav')
    if not src.exists():
        sp.run(['piper','-m',os.environ['PIPER_MODEL'],'--noise-scale','.5' if i==2 else '.61','--noise-w-scale','.45' if i==2 else '.5','--length-scale','1.03' if i==2 else '.95','-f',str(src)],input=line.replace('forty-five','forty five').encode(),check=True)
    chain='asetrate=23160,aresample=48000,highpass=f=92,equalizer=f=3500:t=q:w=1:g=2'
    x=convert(src,chain)
    a,b=np.flatnonzero(abs(x)>.008)[[0,-1]]
    ratio=max(.82,(b-a)/S/dur)
    y=convert(src,chain+f',atrim=start_sample={max(0,a-800)}:end_sample={b+1400},atempo={ratio}')
    y=np.tanh(y*.119/np.sqrt(np.mean(y*y)))
    y[-600:]*=np.linspace(1,0,600)
    start=round(at*S)
    vo[start:start+len(y)]=y
    print(line,ratio,at,round(at+len(y)/S,3))
save('narration',vo)
rng=np.random.default_rng(1862)
def add(track,at,x,pan=0):
    i=round(S*at); n=min(len(T)-i,len(x))
    track[i:i+n]+=x[:n,None]*np.sqrt([1-pan,1+pan])
def osc(hz,t): return np.sin(2*np.pi*hz*t)
def pluck(at,m,d,g,p=0,bell=False,track=music):
    t=T[:round(S*d)]; hz=440*2**((m-69)/12)
    x=osc(hz,t)+.4*osc(hz*2.002,t)*np.exp(-13*t)+(.28 if bell else .12)*osc((4.011 if bell else 3)*hz,t)*np.exp(-21*t)
    add(track,at,x*g*np.exp(-5*t/d)*np.minimum(t*280,1),p)
def hiss(track,at,d,g,width,decay=True,p=0):
    t=T[:round(S*d)]; z=rng.normal(size=len(t))
    z=np.convolve(z,np.ones(width)/np.sqrt(width),'same')
    env=np.exp(-6*t/d) if decay else np.sin(np.pi*t/d)**2
    add(track,at,z*g*env,p)
def slide(track,at,d,start,end,g):
    t=T[:round(S*d)]; add(track,at,g*osc(start+(end-start)*t/d/2,t)*np.sin(np.pi*t/d)**1.6)
# 144 bpm: six bars of syncopated mallet, bass, muted chord stabs and brush kit
q=10/24
for bar,(bass,chord,mel) in enumerate([(38,[62,66,69,76],[78,81,88,85]),(35,[59,62,69,73],[83,78,76,81]),(31,[59,62,66,69],[74,78,81,83]),(33,[57,64,67,73],[81,76,85,88]),(40,[59,64,67,74],[79,83,90,86]),(38,[62,66,69,76],[81,85,86,93])]):
    a=bar*4*q
    for beat in [0,1.75,2.5]:
        pluck(a+q*beat,bass+(7 if beat==1.75 else 0),.65,.072)
    for beat in [.5,1.5,3.25]:
        for j,m in enumerate(chord):pluck(a+beat*q+.008*j,m,.32,.018,(j-2)*.28)
    for j,m in enumerate(mel):pluck(a+[0,.75,2,2.5][j]*q,m,.64,.027,(-1)**j*.4,True)
    for k in range(8):
        b=a+k*q/2
        hiss(music,b,.095,.008 if k%2 else .004,1,p=.32)
        if k in (0,5):
            t=T[:9600];add(music,b,.074*osc(57+88*np.exp(-26*t),t)*np.exp(-19*t))
        if k in (2,6):
            hiss(music,b,.14,.023,5,p=-.2);pluck(b,58,.091,.046)
slide(fx,.28,.37,250,972,.064);slide(fx,.65,.26,900,230,.031)
for f in [31,65,70,76,127,141,176]:
    hiss(fx,f/30,.18,.07,19);pluck(f/30,49,.24,.099,track=fx)
for f,d in [(46,.37),(54,.39),(80,.25),(93,.26),(106,.33),(116,.36),(130,.36),(165,.36),(181,.47),(248,.42),(273,.27)]:
    hiss(fx,f/30,d,.019,44,False);hiss(fx,f/30,d,.007,5,False)
for f,n in [(41,85),(76,90),(127,86),(141,90),(156,93),(216,90),(233,97),(255,86),(258,90),(261,93),(280,90),(284,98)]:
    pluck(f/30,n,.56,.058,.27,True,fx);pluck(f/30+.043,n+12,.46,.023,-.31,True,fx)
slide(fx,6.78,1.23,414,1200,.022)
for track,name in [(music,'music'),(fx,'sfx')]:
    track*=np.minimum((10-T)*5,1)[:,None]; save(name,track)
master=np.tanh((vo[:,None]+music*.78+fx)*1.22)*.89
save('mix',master)
