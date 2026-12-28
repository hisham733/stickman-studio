import React from 'react';
import {u,tr,ink,Star,seq,c,p,ease,pop,out} from './art';
import {Sky,Balloon,Wall,Tree,Meadow} from './landscape';
import {Device} from './device';
import {Kid} from './kid';
const x=433,y=404,by=1050,bx=890,eye=237;
export function Beam({f}:{f:number}){
 const first=bx-x,second=first+by-y,len=second+x-eye,progress=p(f,204,239)*len;
 const d=`M${bx} ${y}H${x}V${by}H${eye}`;
 return <g opacity={1-ease(f,241,247)}>
 {[51,23,15,6].map((w,i)=><path key={i} d={d} stroke={['#ffcc19','#ea6012','#ffcb07','#fffde8'][i]} strokeWidth={w} strokeDasharray={`${progress} 1500`} filter={i?undefined:u('soft')} fill="none" strokeLinecap="round" strokeLinejoin="round"/>) }
 {[[x,y,first],[x,by,second],[eye,by,len]].map(([xx,yy,t])=>{const a=c((progress-t+10)/280);return <g key={t} transform={tr(xx,yy)}><circle r={a*79} fill="none" stroke="#fff251" strokeWidth="7" opacity={a>0?1-a:0}/><Star x={0} y={0} r={57*Math.sin(a*Math.PI)}/></g>})}
 {[195,637,911,1218].map(t=>{const pos=t+Math.sin(f*.27+t)*11;return <path key={t} transform={tr(pos<first?bx-pos:pos<second?x:x-pos+second,pos<first?y:pos<second?y+pos-first:by,pop(progress,t,t+83),pos>first&&pos<second?90:180)} d="M-20 -23L21 0L-20 23L-10 0Z" fill="#fff259" stroke="#f0880e" strokeWidth="5"/>})}
 <Star x={progress<first?bx-progress:progress<second?x:x-progress+second} y={progress<first?y:progress<second?y+progress-first:by} r={31}/>
 </g>}
export function Park({f}:{f:number}){
 const hook=f<54,lift=ease(f,182,197),zoom=ease(f,241,255),ghost=pop(f,37,47),s=hook?.911+.119*out(f,0,28):.942+.061*out(f,180,220)+1.68*zoom;
 const px=540+(540-eye)*out(f,241,255)*s,py=960+(960-by)*zoom*s-zoom*105;
 const portal=out(f,251,264);
 return <><g transform={`translate(${px} ${py}) scale(${s}) translate(-540 -960)`}>
 <g transform={tr(0,0)}><Sky f={f}/></g>
 <g transform={tr(993,960,1.02)}><Tree f={f}/></g>
 <g transform={tr(bx,hook?y-24+16*Math.sin(f*.09):y,1.06)}><Balloon f={f}/></g>
 <g transform="translate(52 0)"><Wall/></g><ellipse cx={hook?216:144} cy="1570" rx="184" ry="28" fill="#166e63" opacity=".56"/>
 <g transform={tr(hook?72:0,0)}><Kid f={f}/></g>
 {!hook&&<g transform={tr(x,y+228*(1-lift),.95)}><Device f={f} mode="park"/></g>}
 <g transform={tr(hook?72:0,0)}><Kid f={f} front/></g><Meadow/>
 {hook&&f>=37&&<g transform={tr(455,336,ghost*.67,-5)} filter={u('drop')}><Device mode="ghost" f={f}/><text y="416" textAnchor="middle" fill="#ffed3c" fontSize="193">?</text></g>}
 {f>=204&&f<247&&<Beam f={f}/>}
 </g>
 {portal>0&&<g><defs><clipPath id="lens"><circle cx="540" cy="837" r={portal*491}/></clipPath></defs>
 <rect width="1080" height="1920" fill={u('trim')} opacity={portal}/>
 <g clipPath={u('lens')}><Sky f={f}/><g transform={tr(774,1088,1.28-.23*portal)}><Tree f={f}/></g><g transform={tr(404,680+18*Math.sin(f*.23),2.33-.51*portal)}><Balloon f={f}/></g><path d="M131 705Q194 455 487 397" stroke="white" strokeWidth="41" strokeLinecap="round" opacity=".4" fill="none"/></g>
 <g transform={tr(540,837,portal)}><circle r="491" fill="none" stroke={u('blue')} strokeWidth="28"/><circle r="468" fill="none" stroke="#fff" strokeWidth="5"/>{seq(40).map(i=><path key={i} d={`M0 -465v${i%5?15:35}`} stroke="white" strokeWidth="5" transform={`rotate(${i*9})`}/>)}<Star x={288} y={-393} r={45}/></g></g>}
 </>}
