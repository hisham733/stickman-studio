import React from 'react';
import {u,tr,c,seq,ink,Star,p,ease,pop,out} from './art';
const cocoa='#652f22';
function Board({x,y,w,h}:{x:number,y:number,w:number,h:number}){return <g><rect x={x} y={y} width={w} height={h} rx="4" fill={u('card')} stroke={cocoa} strokeWidth="5"/><rect x={x} y={y} width={w} height={h} fill={u('fiber')}/><path d={`M${x+5} ${y+h-6}v${12-h}h${w-12}`} stroke="#ffe8af" strokeWidth="5" opacity=".85" fill="none"/></g>}
function Band({y}:{y:number}){return <g transform={tr(0,y)}><path d="M-102 2H102L155 -32v34l-53 34h-204Z" fill={u('blue')} stroke={ink} strokeWidth="4"/><path d="M102 3l53 -34V1l-53 34Z" fill="#083f72" opacity=".6"/><path d="M-99 8H99l49 -32" stroke="#83ffff" strokeWidth="4" fill="none"/><path d="M-89 21H89" stroke="#086895" strokeDasharray="11 7" strokeWidth="3"/></g>}
export function Mirror({f,bottom=false,build=false}:{f:number,bottom?:boolean,build?:boolean}){
 const end=bottom?141:127,sign=bottom?-1:1,arrival=build?out(f,end-16,end):1;
 const distance=1-arrival, depth=1+distance*2.7,glint=p(f,end,end+17);
 const x=sign*distance*664,y=bottom?x*.13:-x*.44;
 return <g transform={tr(x,(bottom?680:0)+y)}>
 <g transform={`rotate(-45) scale(.91 ${depth})`}>
 <rect x="-138" y="-4" width="276" height="31" rx="4" fill="#163e61" stroke={ink} strokeWidth="5"/>
 <rect x="-138" y="-6" width="276" height="25" rx="4" fill={u('glass')} stroke="#cffaff" strokeWidth="3"/>
 <path d="M-138 -5H138V4H-138Z" fill={u('silver')}/><path d="M-77 -5l-18 22h28l17 -22M35 -5L17 17H26L44 -5" fill="white" opacity=".77"/>
 {glint>0&&glint<1&&<path d="M0 -5L-11 17H9L22 -5Z" transform={tr(-116+glint*226,0)} fill="white"/>}
 <path d="M-133 -6H133" stroke="white" strokeWidth="3"/></g>
 {glint>0&&glint<1&&<Star x={glint*174-87} y={87-glint*174} r={32*Math.sin(Math.PI*glint)}/>}
 </g>}
// Pinch grip in side elevation. The finger pad follows the same corner until release.
function Pinch({f,bottom}:{f:number,bottom:boolean}){
 const end=bottom?141:127,sign=bottom?-1:1,d=1-out(f,end-16,end),release=ease(f,end,end+10);
 return <g transform={`translate(${sign*(d*664+65+release*500)} ${(bottom?745-d*86.32:-65-d*292.16)+release*(bottom?-64:70)}) scale(${sign} ${sign}) rotate(13)`} stroke="#8f3c27" strokeWidth="4.5" fill={u('skin')}>
 <path d="M187 -44L307 -40L339 113L211 125C169 146 111 155 66 126L18 89Q-1 67 24 53L79 49L40 18L15 13Q-17 10 -13 -16Q-10 -38 13 -41L87 -65Q139 -85 187 -44Z"/>
 <path d="M70 31Q42 15 33 34T56 81L90 96M57 74Q31 62 28 81T76 129"/>
 <path d="M161 68Q112 77 87 48L50 25L7 26C-30 24 -24 -13 -3 -17L66 -24Q98 -23 136 -6"/>
 <path d="M-3 14Q-16 0 -5 -9L18 -12Q32 -5 24 12Z" fill="#ffd8b4" stroke="#dc815a" strokeWidth="2.5"/>
 <path d="M52 2l4 11m91 65q-22 7 -35 4" stroke="#cd683b" strokeWidth="3" fill="none"/>
 <path d="M231 -66Q266 20 252 151L570 158V-69Z" fill={u('coat')} stroke="#913a16"/><path d="M200 -49Q241 29 223 137L266 143Q275 16 243 -63Z" fill="#ffbd19"/>
 </g>}
function Angle({f,bottom}:{f:number,bottom:boolean}){
 const t=pop(f,bottom?142:130,bottom?151:139)*(1-ease(f,161,168));
 const x=bottom?-97:97,y=bottom?777:-97;
 return <g transform={tr(x,y,t)}><g transform={`rotate(${bottom?0:180})`}>
 <path d="M0 0L84 -84A119 119 0 0 1 119 0Z" fill="#ffdf36" opacity=".34"/><path d="M0 0H165M84 -84A119 119 0 0 1 119 0" fill="none" stroke="#ffed56" strokeWidth="7"/></g>
 <text x={bottom?172:-172} y={bottom?-38:75} textAnchor="middle" fill="#ffeb44" stroke={ink} strokeWidth="13" paintOrder="stroke" fontSize="76">45°</text></g>}
export function Device({f,mode}:{f:number,mode:'bench'|'park'|'hero'|'ghost'}){
 const craft=mode==='bench',build=craft&&f>=108,ready=!craft||f>=166;
 const swing=build?1-ease(f,108,117)+ease(f,165,176):1;
 const open=mode==='park'?ease(f,195,205)*(1-ease(f,244,251)):0;
 const window=craft?ease(f,100,112):1;
 if(mode==='ghost')return <path d="M-100 -100H177V92H100V780H-174V590H-100Z" fill={ink} stroke="white" strokeWidth="10"/>;
 return <g strokeLinejoin="round" strokeLinecap="round">
 <path d="M-100 -100L-46 -134H154V746L100 780H-100Z" stroke={cocoa} strokeWidth="6" fill={u('inside')}/>
 <path d="M-100 -100L-46 -134V740L-100 780Z" fill={u('side')}/>
 <path d="M-100 -100L-46 -134H154L100 -100Z" fill={u('edge')} stroke={cocoa} strokeWidth="4"/>
 <path d="M100 -100L154 -134V746L100 780Z" stroke={cocoa} strokeWidth="5" fill={u('side')}/>
 <path d="M100 -100L154 -134V746L100 780Z" fill={u('fiber')}/>
 <g opacity={window}>
 {[-1,1].map(k=><g key={k} transform={k===-1?'translate(-18 680) rotate(180) scale(.82 1)':''}>
 <path d="M93 -81H164L199 -109V51L164 80H93Z" fill={u('flap')} stroke={cocoa} strokeWidth="5"/>
 <path d="M164 -81L199 -109V51L164 80Z" fill={u('trim')} stroke={ink} strokeWidth="6"/>
 <path d="M173 -72L192 -88V43L173 59Z" fill="#0a152c"/><path d="M174 -67L190 -81V-49L174 -35Z" fill="#71d5ff"/>
 <path d="M94 -78H161V78H94Z" fill={u('fiber')}/><path d="M101 -79H161L194 -107" fill="none" stroke="#ffda87" strokeWidth="6"/>
 <path d="M137 -78H161V78H137Z" fill={u('blue')} stroke={ink} strokeWidth="3"/>
 </g>)}
 </g>
 <path d="M-100 -94H100M-100 773H100" stroke="#ffdfa0" strokeWidth="16"/><rect x="-99" y="-100" width="198" height="12" fill={u('wave')}/><rect x="-99" y="767" width="198" height="12" fill={u('wave')}/>
 <path d="M-96 85V592M96 85V592" stroke="#f9be6f" strokeWidth="12"/>
 <path d="M-96 85V592M96 85V592" stroke="#94451e" strokeWidth="7" strokeDasharray="4 7"/>
 {(build||!craft)&&<g opacity={build?1-ease(f,171,175):open}>
 {[0,680].map(y=><g key={y} transform={tr(0,y)}>
 <path d="M-92 92L92 -92" stroke="#321d2e" strokeWidth="22"/><path d="M-92 92L92 -92" stroke="#ffe098" strokeWidth="4" strokeDasharray="10 10"/>
 </g>)}
 <Mirror f={f} build={build}/><Mirror f={f} build={build} bottom/>
 {[0,680].map(y=><g key={y} transform={tr(0,y)}>{[-1,1].map(i=><path key={i} transform={tr(84*i,-84*i,1,-45)} d="M-10 -9h20V24h-20Z" fill={u('silver')} stroke={ink} strokeWidth="3" opacity={build?ease(f,y?140:126,y?144:130):1}/>)}</g>)}
 </g>}
 <g opacity={(1-open*.96)*p(swing,.05,.23)} transform={`translate(-100 0) scale(${.008+.992*swing} 1) skewY(${(1-swing)*-32}) translate(100 0)`}>
 <Board x={-100} y={-100} w={200} h={880}/>
 <path d="M-87 -80V766M86 -80V766" stroke="#aa5f27" strokeDasharray="7 6" strokeWidth="2" opacity=".7"/>
 <path d="M-100 -94H100M-100 774H100" stroke="#ffe0a1" strokeWidth="13"/><rect x="-99" y="-100" width="198" height="11" fill={u('wave')}/><rect x="-99" y="768" width="198" height="11" fill={u('wave')}/>
 {ready&&<g opacity={craft?ease(f,171,176):1}><Band y={100}/><Band y={545}/>
 <g transform={tr(0,340,1,-12)}><circle r="63" fill={ink} stroke="white" strokeWidth="8"/><circle r="51" stroke="#23e3ee" strokeDasharray="3 6" strokeWidth="4"/><path d="M-43 0Q0 -54 43 0Q0 54 -43 0Z" fill="white"/><circle r="20" fill="#0dd1e4"/><circle r="13" fill={ink}/><circle r="6" cy="-7" cx="6" fill="white"/></g></g>}
 {craft&&f<119&&[0,680].map((y,i)=><g key={i} transform={tr(0,y)}><path d="M-96 96L96 -96" stroke={ink} strokeWidth="7" strokeDasharray="16 11" pathLength="272" opacity={p(f,80+i*11,85+i*11)} style={{clipPath:`inset(0 ${100*(1-out(f,80+i*11,90+i*11))}% 0 0) fill-box`}}/></g>)}
 </g>
 {build&&<>{[false,true].map((bottom,i)=><g key={i}><Angle f={f} bottom={bottom}/>{f<138+i*14&&<Pinch f={f} bottom={bottom}/>}</g>)}</>}
 </g>}
