import React,{useState,useEffect} from 'react';
import {AbsoluteFill,Composition,registerRoot,useCurrentFrame,useVideoConfig,staticFile,delayRender,continueRender,cancelRender,Audio} from 'remotion';
import {Paint,ink,p,ease,tr,pop} from './art';
import {Bench,Hero} from './workshop';
import {Park} from './park';
import groups from './captions.json';
function Captions(){
 const {fps}=useVideoConfig(),f=useCurrentFrame(),t=f/fps;
 const g=groups.findLastIndex(words=>t>=Number(words[0][1]));
 if(g<0||t>Number(groups[g].at(-1)![2])+.155)return null;
 return <div style={{position:'absolute',top:1326,height:145,width:1080,display:'flex',alignItems:'center',justifyContent:'center',gap:22,fontSize:[130,122,89,102,95,85,87,104][g],color:'white',whiteSpace:'nowrap',fontWeight:700,fontFamily:'Bubble',WebkitTextStroke:`18px ${ink}`,paintOrder:'stroke fill',filter:'drop-shadow(0 8px 0 #0b2347a8)',transform:`scale(${.93+.07*pop(t,+groups[g][0][1],+groups[g][0][1]+.14)})`}}>
 {groups[g].map(([word,a,b])=>{const active=t>=+a&&t<+b;return <span key={word} style={{color:active?'#ffeb32':'white',transform:`scale(${active?1+.098*Math.sin(p(t,+a,+a+.18)*Math.PI):1})`}}>{word}</span>})}</div>
}
export function Film(){const f=useCurrentFrame();const [font]=useState(()=>delayRender('Fredoka'));
 useEffect(()=>{const face=new FontFace('Bubble',`url(${staticFile('Fredoka.ttf')})`,{weight:'300 700'});face.load().then(()=>{document.fonts.add(face);continueRender(font)}).catch(cancelRender)},[]);
 const end=ease(f,271,279);
 return <AbsoluteFill><Audio src={staticFile('mix.wav')}/><svg viewBox="0 0 1080 1920" width="1080" height="1920" fontFamily="Bubble" fontWeight="700" strokeLinecap="round" strokeLinejoin="round"><Paint/>
 {f>=54&&f<180?<Bench f={f}/>:end<1&&<Park f={f}/>}
 {end>0&&<><clipPath id="wipe"><circle cx="540" cy="837" r={end*1260}/></clipPath><g clipPath="url(#wipe)"><Hero f={f}/></g></>}
 </svg><Captions/></AbsoluteFill>}
export const Root=()=> <Composition id="HowToSeeOverAWall" component={Film} width={1080} height={1920} fps={30} durationInFrames={300}/>;
registerRoot(Root);
