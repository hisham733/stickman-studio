import React from 'react';
import {u,tr,ink,seq,p,ease,pop,Star} from './art';
const outline='#652838';
function Shoe(){return <g stroke={ink} strokeWidth="7"><path d="M-34 -75L31 -76L39 -38Q96 -41 92 -1H-43Z" fill={u('shoe')}/><path d="M-42 -14Q31 -6 92 -14Q106 7 85 9H-34Q-50 8 -42 -14" fill="white"/><path d="M24 -38l13 -12m7 21l12 -11" stroke="white"/></g>}
function Head({f,hook}:{f:number,hook:boolean}){
 const surprise=pop(f,238,249),blink=Math.sin(p(f,31,37)*Math.PI),look=hook?-10:0;
 return <g transform={`rotate(${hook?-11+14*ease(f,30,39):0} -108 114)`}>
 <path d="M-187 -72C-151 -167 8 -147 14 -67Q28 -34 23 -6Q25 15 42 19Q58 40 29 45Q27 108 -55 110Q-97 109 -100 148L-165 142L-159 78Q-236 33 -187 -72" fill={u('skin')} stroke={outline} strokeWidth="7"/>
 <path d="M-140 64Q-74 111 12 70Q-4 103 -66 107L-123 121Z" fill="#df5f37" opacity=".44"/>
 <ellipse cx="-70" cy="40" rx="33" ry="20" fill="#ff6a55" opacity=".55"/>
 <path d="M-228 27C-280 7 -269 -56 -242 -66Q-267 -129 -211 -150Q-182 -202 -135 -183C-109 -225 -46 -206 -37 -180C8 -200 44 -172 35 -139C88 -71 -6 -47 -43 -90Q-64 -59 -103 -70Q-131 -43 -118 -3Q-105 36 -149 20L-166 60Q-217 91 -228 27Z" fill={u('hair')} stroke={ink} strokeWidth="8"/>
 <path d="M-233 -96Q-227 -148 -184 -136Q-167 -182 -115 -157Q-91 -196 -45 -166M-194 -62Q-186 -87 -167 -85M-81 -127Q-63 -111 -48 -127" stroke="#835175" opacity=".64" strokeWidth="13" fill="none"/>
 <path d="M-229 -34Q-128 -101 32 -118L34 -86Q-106 -70 -220 -4Z" fill={u('blue')} stroke={ink} strokeWidth="6"/>
 <path d="M-131 24C-183 -31 -217 62 -151 66Q-130 67 -121 56" fill={u('skin')} stroke={outline} strokeWidth="7"/><path d="M-160 34Q-146 27 -144 44" stroke="#b44a39" strokeWidth="6" fill="none"/>
 <g transform={`translate(-15 0) scale(${1+surprise*.13} ${(1+surprise*.24)*(1-.94*blink)})`}><ellipse rx="34" ry="43" fill="white" stroke={ink} strokeWidth="7"/><ellipse cx="12" cy={look} rx="21" ry="30" fill={ink}/><circle cx="17" cy={look-13} r="8" fill="white"/><circle cx="6" cy={look+8} r="4" fill="#82e6ff"/></g>
 <path d={`M-54 ${-56-surprise*15}q17 ${-23-surprise*7} 44 ${-10-surprise*10}`} stroke={ink} strokeWidth="11" fill="none"/>
 <g transform={tr(-8,67)}><path d="M-21 8Q-6 -6 11 0" stroke={outline} fill="none" strokeWidth="7" opacity={1-surprise}/>
 <g transform={`scale(${surprise})`}><path d="M-32 -12Q-1 -3 23 -16Q19 12 -6 19Q-26 19 -32 -12" fill={outline}/><path d="M-21 8Q-13 -3 5 8Q-14 24 -21 8" fill="#ff6674"/></g></g>
 <path d="M-86 35l3 1m12 -8h2m-6 17h2" stroke="#9f4835" fill="none" strokeWidth="5"/>
 {surprise>0&&<g opacity={surprise}><Star x={-33} y={-25} r={14}/><path d="M-84 -232L-90 -268M-35 -221L-15 -258M9 -201L46 -226" stroke="#fff047" strokeWidth="15"/></g>}
 </g>}
export function Kid({f,front=false}:{f:number,front?:boolean}){
 const hook=f<54,jump=hook?Math.max(0,1-((f-20)/12)**2):0,squat=hook?Math.sin(p(f,0,10)*Math.PI)+.71*Math.sin(p(f,31,39)*Math.PI):0;
 const lift=ease(f,182,197),stretch=1-.093*squat,dx=hook?-205-27*jump:119,dy=hook?303-226*jump:113+228*(1-lift);
 return <g transform={`translate(237 ${1570-jump*244}) scale(1 ${stretch}) translate(0 -520)`} strokeLinejoin="round" strokeLinecap="round">
 {!front&&<>
 {[1,-1].map((k,i)=><g key={k} transform={`rotate(${k*(-9-jump*21)} -99 313)`}><path d="M-145 306L-68 305L-65 477H-139Z" fill={u('trim')} stroke={ink} strokeWidth="8"/><path d="M-118 360L-117 431" stroke="#6582a4" strokeWidth="10"/><g transform={tr(-96,511,1,k*9)}><Shoe/></g></g>)}
 <path d={hook?`M-42 182Q15 213 62 ${232-182*jump}`:`M-42 180Q64 ${dy+57} 150 ${dy-14}`} fill="none" stroke={ink} strokeWidth="75"/>
 <path d={hook?`M-42 182Q15 213 62 ${232-182*jump}`:`M-42 180Q64 ${dy+57} 150 ${dy-14}`} fill="none" stroke="#ec7413" strokeWidth="61"/>
 {hook&&<path transform={tr(65,231-182*jump,1,-24)} d="M-27 5Q-44 -37 -29 -39Q-20 -40 -12 -22L-8 -58Q1 -72 9 -59L10 -31L17 -63Q34 -72 33 -50L28 -28Q50 -51 46 -29L32 0Q15 34 -27 20Z" fill={u('skin')} stroke={outline} strokeWidth="6"/>}
 <path d="M-161 127Q-71 88 -40 151Q-7 206 -8 329Q-71 361 -187 333Q-208 216 -161 127" fill={u('coat')} stroke={ink} strokeWidth="8"/>
 <path d="M-187 310Q-139 339 -9 309V336Q-87 360 -187 336Z" fill="#fa6710" stroke="#9d411e" strokeWidth="5"/>
 <path d="M-68 146L-51 228M-29 226L-36 156" stroke="white" strokeWidth="7"/>
 <path d="M-192 183Q-253 158 -214 104Q-155 65 -75 124Q-124 165 -192 183" fill={u('coat')} stroke={ink} strokeWidth="7"/>
 <Head f={f} hook={hook}/></>}
 {front&&<><path d={`M-138 193Q${hook?-130:4} ${hook?235:dy+118} ${dx} ${dy}`} fill="none" stroke={ink} strokeWidth="87"/>
 <path d={`M-138 193Q${hook?-130:4} ${hook?235:dy+118} ${dx} ${dy}`} fill="none" stroke={u('coat')} strokeWidth="73"/>
 <g transform={tr(dx,dy,1,hook?130-20*jump:-21)}><rect x="-21" y="-39" width="42" height="78" rx="12" fill="#f98a0a" stroke={ink} strokeWidth="6"/>
 <path d="M17 -28Q27 -64 59 -47L85 -38Q111 -28 87 -11Q113 2 90 16Q97 40 55 39Q30 41 17 25Z" fill={u('skin')} stroke={outline} strokeWidth="6"/><path d="M87 -11H66M90 16H64M24 -36Q39 -60 58 -32L72 -19Q71 -4 56 -9L38 -17" fill={u('skin')} stroke="#a84227" strokeWidth="5"/>
 </g></>}
 </g>}
