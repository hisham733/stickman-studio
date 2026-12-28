import React from 'react';
import {Easing,interpolate} from 'remotion';
export const ink='#122547',u=(s:string)=>`url(#${s})`,tr=(x:number,y:number,s=1,r=0)=>`translate(${x} ${y}) rotate(${r}) scale(${s})`;
export const seq=(n:number)=>Array.from({length:n},(_,i)=>i), c=(x:number)=>Math.max(0,Math.min(1,x)),p=(f:number,a:number,b:number)=>c((f-a)/(b-a)),ease=(f:number,a:number,b:number)=>Easing.inOut(Easing.cubic)(p(f,a,b)),out=(f:number,a:number,b:number)=>1-(1-p(f,a,b))**3;
export const pop=(f:number,a:number,b:number)=>interpolate(p(f,a,b),[0,1],[0,1],{easing:Easing.out(Easing.back(1.5))});
export const rand=(i:number)=>Math.abs(Math.sin(i*91.74+558.42)*71821)%1;
const gradients:Record<string,string[]>={
 sky:['#259ef1','#53d4ff','#bcf4ff','#fffbd9'],grass:['#caef61','#79d446','#2aaf71','#168c83'],leaf:['#c2f34d','#79da30','#24b75d','#068467'],bush:['#64d832','#00985a','#006464'],wood:['#ed9751','#ad4b28','#653034'],
 card:['#ffd486','#f9b258','#e39843','#c37735'],flap:['#ffdf9e','#eeb063','#c87a39'],side:['#bc6728','#904322','#6a331e'],inside:['#351d29','#854124','#ab5a29','#51242a'],edge:['#ffe8b9','#f8c777','#df8f40'],
 silver:['#6c98bf','#ecfdff','#96c8ee','#fff','#6ea5d5','#faffff','#86aed0'],glass:['#efffff','#aff3ff','#4ca6e0','#216bc2'],blue:['#36f6f1','#00c5d8','#0085b4','#134980'],trim:['#416383','#203853','#101832'],
 skin:['#ffe2a5','#ffb769','#ed7545'],hair:['#513650','#2c213c','#181b34'],coat:['#ffec54','#ffae0d','#f45b13'],shoe:['#ff8042','#ff3938','#af2147'],brick:['#ffaf72','#f47a51','#ce4841'],mat:['#83dcf6','#52b6eb','#3588d3'],
 };
export function Paint(){return <defs>
 {Object.entries(gradients).map(([id,colors])=><linearGradient key={id} id={id} x2={['sky','grass','mat'].includes(id)?0:1} y2={['card','side','wood'].includes(id)?.25:1}>{colors.map((x,i)=><stop key={i} offset={i/(colors.length-1)} stopColor={x}/>)}</linearGradient>)}
 <radialGradient id="red" cx="32%" cy="26%" r="78%"><stop stopColor="#ff8072"/><stop offset=".45" stopColor="#ff3039"/><stop offset=".84" stopColor="#d70435"/><stop offset="1" stopColor="#ff4a52"/></radialGradient>
 <radialGradient id="shine"><stop stopColor="white"/><stop offset="1" stopColor="white" stopOpacity="0"/></radialGradient>
 <pattern id="fiber" width="104" height="118" patternUnits="userSpaceOnUse">{seq(106).map(i=><path key={i} d={`M${rand(i)*104} ${rand(i+320)*118}l${rand(i*4)*4} ${rand(i*7)*5-2}`} stroke={i%3?'#924821':'white'} opacity={.08+rand(i)*.21} strokeWidth={.5+rand(i*5)*1.6}/>)}<path d="M10 0v118m6 0V0m42 0v118" stroke="#703108" opacity=".06" strokeWidth="3"/></pattern>
 <pattern id="wave" width="14" height="12" patternUnits="userSpaceOnUse"><rect width="14" height="12" fill="#803c1a"/><path d="M-1 9Q3 -6 7 6T15 3" stroke="#ffd488" strokeWidth="2.6" fill="none"/></pattern>
 <pattern id="grid" width="200" height="200" patternUnits="userSpaceOnUse"><path d="M0 200V0H200" stroke="white" opacity=".65" strokeWidth="5" fill="none"/><path d={seq(4).map(i=>`M${40+i*40} 0v200M0 ${40+i*40}h200`).join('')} stroke="#edfeff" opacity=".32" strokeWidth="1.6"/><path d="M93 100h14m-7 -7v14" stroke="white" strokeWidth="2" opacity=".75"/></pattern>
 <filter id="drop" x="-60%" y="-70%" width="240%" height="260%"><feDropShadow dx="10" dy="17" stdDeviation="12" floodColor="#0b2352" floodOpacity=".32"/><feDropShadow dx="2" dy="5" stdDeviation="3" floodColor="#302137" floodOpacity=".22"/></filter>
 <filter id="soft" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="12"/></filter>
 </defs>}
export function Star({x,y,r=24}:{x:number,y:number,r?:number}){return <path transform={tr(x,y,Math.max(0,r)/30)} d="M0 -38Q3 -4 28 0Q3 4 0 38Q-4 4 -28 0Q-3 -4 0 -38" fill="white"/>}
export function Mat({f}:{f:number}){return <g><rect width="1080" height="1920" fill={u('mat')}/><g transform={`rotate(-7 540 960) translate(${(54-f)*.43},${(54-f)*.14})`}><rect x="-400" y="-400" width="2000" height="2800" fill={u('grid')}/><path d="M-300 0L1500 1800M-200 1700L1500 0M0 1400L1400 0" stroke="white" strokeWidth="2" opacity=".45" strokeDasharray="14 8"/>{[320,350,415].map(r=><circle key={r} cx="1000" cy="1800" r={r} fill="none" stroke="white" opacity=".45" strokeWidth="3"/>)}</g><ellipse cx="410" cy="835" rx="830" ry="1250" fill={u('shine')} opacity=".52"/></g>}
