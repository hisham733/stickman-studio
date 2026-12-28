import sys,json
from faster_whisper import WhisperModel
w=WhisperModel(sys.argv[1],device='cpu',compute_type='int8',cpu_threads=4)
import subprocess,numpy as np
audio=np.frombuffer(subprocess.check_output(['ffmpeg','-loglevel','error','-i',sys.argv[2],'-ar','16000','-ac','1','-f','f32le','-']),'<f4')
segments,_=w.transcribe(audio,language='en',word_timestamps=True,beam_size=5)
for s in segments:
    for x in s.words:print(x.word,x.start,x.end)
