import React from 'react';
import {u,tr,seq,ink,Mat,Star,ease,pop,out,p} from './art';
import {Device} from './device';
function Ruler(){return <g transform="rotate(4)">
 <rect x="-59" y="-536" width="118" height="1078" rx="12" fill="#ae4610" stroke="#762c19" strokeWidth="5"/>
 <rect x="-59" y="-548" width="118" height="1078" rx="10" fill={u('coat')} stroke="#89351c" strokeWidth="4"/>
 <path d="M-51 516V-538H47" stroke="#ffffa6" strokeWidth="7" fill="none"/>
 <circle cy="-505" r="16" fill="#8fddfc" stroke="#b7621b" strokeWidth="7"/>
 {seq(121).map(i=><g key={i} transform={tr(55,-465+i*8)}><path d={`M0 0h${i%10===0?-48:i%5===0?-32:-19}`} stroke={ink} strokeWidth="3"/>{i%10===0&&<text transform="translate(-64 0) rotate(-90)" fontSize="27" textAnchor="middle" fill={ink}>{i/10}</text>}</g>)}
 </g>}
function Pencil(){return <g transform="rotate(6)" strokeLinejoin="round">
 <path d="M-26 255L0 369L26 255Z" fill="#ffdfa0" stroke="#a65e33" strokeWidth="4"/><path d="M26 255L0 368L9 257" fill="#db8d43"/><path d="M-10 332L0 372L10 332Z" fill={ink}/>
 <rect x="-26" y="-349" rx="13" width="52" height="85" fill="#ff697d" stroke="#a6294c" strokeWidth="4"/>
 <path d="M-26 -258H26V260Q15 236 9 260Q0 244 -9 260Q-18 237 -26 260Z" stroke={ink} strokeWidth="4" fill={u('blue')}/><path d="M8 -269V255L25 260V-269" fill="#18418f"/><path d="M-22 -258V245H-14V-258" fill="#b5ffff"/>
 <rect x="-28" y="-305" width="56" height="62" fill={u('silver')} stroke={ink} strokeWidth="4" rx="5"/>{[-297,-289,-259,-251].map(y=><path key={y} d={`M-26 ${y}h52`} stroke="#425381" strokeWidth="3"/>)}<text transform="translate(7 -200) rotate(90)" fill="#fffeaa" fontSize="21">HB</text></g>}
function Tile({f}:{f:number}){return <g><rect x="-141" y="-90" width="282" height="198" rx="8" fill={u('silver')} stroke={ink} strokeWidth="5"/><rect x="-141" y="-100" width="282" height="198" rx="6" fill={u('silver')} stroke="#41628c" strokeWidth="4"/><rect x="-133" y="-92" width="266" height="182" fill={u('glass')} stroke="white" strokeWidth="4"/>
 <path d="M-131 18L-28 -89H20L-131 71ZM-119 88L43 -89H60L-99 88ZM16 87L132 -39V-6L45 87Z" fill="white" opacity=".74"/>
 <Star x={84} y={-58} r={37*Math.sin(p(f,71,88)*Math.PI)}/></g>}
export function Bench({f}:{f:number}){
 const focus=ease(f,99,115),leave=ease(f,174,182),x=428+95*focus-530*(1-pop(f,53,67)),s=1.12+.077*focus+.2*leave;
 return <><Mat f={f}/><g filter={u('drop')}><g transform={tr(104-(1-out(f,54,66)+focus)*424,822,1,-2)}><Ruler/></g>
 <g transform={tr(216-(1-out(f,56,72)+focus)*414,973,.98)}><Pencil/></g>
 {[0,1].map(i=><g key={i} transform={tr(854+(1-pop(f,58+6*i,74+6*i)+focus)*422,570+i*310,1.03,i?6:-7)}><Tile f={f-i*5}/></g>)}
 </g><g transform={tr(x,794-12*focus,s,-4*(1-focus)-9*leave)} filter={u('drop')}><g transform="translate(0 -340)"><Device mode="bench" f={f}/></g></g></>}
export function Hero({f}:{f:number}){
 const t=pop(f,272,286);
 return <><Mat f={f}/><g transform={tr(540,858,1,f*.23)}>{seq(18).map(i=><path key={i} d="M0 0L-110 -1500H110Z" transform={`rotate(${i*20})`} fill="white" opacity=".16"/>)}</g>
 <circle cx="540" cy="854" r="690" fill={u('shine')}/>
 <g transform={tr(528,833+(1-t)*680,t*1.28,12+(1-t)*42+Math.sin(f*.16)*2)} filter={u('drop')}><g transform="translate(0 -340)"><Device f={f} mode="hero"/></g></g>
 {seq(9).map(i=><Star x={540+384*Math.sin(i*2.36)} y={848+606*Math.cos(i*2.36)} key={i} r={44*Math.sin(p(f,274+i,294+i)*Math.PI)}/>)}
 <text x="540" y="1586" fill="#ffec51" stroke={ink} strokeWidth="22" paintOrder="stroke" textAnchor="middle" fontSize="118" transform={`translate(0 ${(1-pop(f,278,289))*500})`}>Periscope!</text></>}
