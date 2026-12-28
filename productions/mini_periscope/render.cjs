const fs=require('node:fs'),path=require('node:path'),{execFileSync:run}=require('node:child_process');
const {bundle}=require('@remotion/bundler'),{openBrowser,selectComposition,renderStill,renderMedia}=require('@remotion/renderer');
const stage=process.argv[2]||'stills',start=Date.now();
(async()=>{
 const serveUrl=await bundle({entryPoint:path.resolve('index.tsx'),publicDir:path.resolve('public'),rootDir:__dirname});
 const puppeteerInstance=await openBrowser('chrome');
 const cfg={serveUrl,puppeteerInstance,composition:await selectComposition({serveUrl,puppeteerInstance,id:'HowToSeeOverAWall'})};
 if(stage==='master'||stage==='preview'){
  const full=stage==='master';
  const output=`review/${stage}.mp4`;
  await renderMedia({...cfg,codec:'h264',crf:full?15:19,muted:true,imageFormat:'png',scale:full?1:0.35,outputLocation:path.resolve(output),concurrency:4});
  run('ffmpeg',['-v','error','-y','-i',output,'-i','public/mix.wav','-c:v','copy','-c:a','aac','-b:a','256k','-ar','48000','-ac','2','-movflags','+faststart','-metadata','title=How to See Over a Wall',full?'deliverables/mini_periscope.mp4':'review/motion.mp4']);
 }else{
  const frames=[0,20,34,46,60,76,91,104,115,124,137,154,170,178,185,197,210,226,240,250,263,276,288,299];
  const dir=stage==='stills'?'deliverables/keyframes':`review/${stage}`;
  fs.mkdirSync(dir,{recursive:true});
  await Promise.all(Array.from({length:4},async()=>{while(frames.length){const frame=frames.shift();await renderStill({...cfg,frame,output:`${dir}/${String(frame).padStart(3,'0')}.png`,imageFormat:'png'});}}));
  run('python3',['sheet.py',dir]);
 }
 await puppeteerInstance.close({silent:true});
 const timing={stage,start,elapsedSeconds:(Date.now()-start)/1000};
 fs.appendFileSync('review/times.jsonl',JSON.stringify(timing)+'\n');console.log(timing);
})().catch(e=>{console.error(e);process.exit(1)});
