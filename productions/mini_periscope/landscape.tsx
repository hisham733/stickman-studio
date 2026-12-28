import React from 'react';
import {seq,u,tr,rand,ink} from './art';
function Cloud(){return <g><path d="M0 0C-48 -6 -26 -70 29 -58C58 -159 189 -150 207 -80C248 -102 294 -75 291 -41C378 -45 376 7 300 7Z" fill="#fff"/><path d="M8 -2Q147 -29 212 -10Q244 -22 343 -8Q342 10 283 10H6" fill="#d9f5ff"/></g>}
export function Sky({f}:{f:number}){return <g>
 <rect x="-600" y="-500" width="2480" height="2090" fill={u('sky')}/>
 <circle cx="165" cy="236" r="326" fill={u('shine')} opacity=".7"/><circle cx="165" cy="236" r="91" fill="#fff9ad" stroke="#ffffea" strokeWidth="9"/>
 {[[33,374,.91],[646,259,1.6],[172,691,.51],[718,703,.62],[-217,920,1.02]].map(([x,y,s],i)=><g transform={tr(x+f*.27*s,y,s)} key={i}><Cloud/></g>)}
 {[0,1,2].map(i=><path key={i} d="M-24 -3Q-6 -4 0 10Q13 -4 30 0" stroke="#2882bb" strokeWidth="6" fill="none" transform={tr(415+i*64,240-(i%2)*43,.83,Math.cos(i+f*.06)*14)}/>)}
 <path d="M-400 1175Q-31 830 365 1152Q900 838 1600 1104V1685H-400" fill="#5fcbba"/>
 <path d="M-400 1122Q280 1028 510 1256Q985 948 1600 1187V1699H-400" fill="#47b796"/>
 {seq(23).map(i=><path key={i} transform={tr(i*80-250,1401,rand(i)*.82+.5)} fill={i%2?'#33aa78':'#249787'} d="M-96 0Q-130 -93 -73 -113Q-95 -217 -27 -200Q0 -284 40 -186Q95 -195 96 -92L133 0"/>)}
 <path d="M-600 1373Q580 1322 1600 1370V2320H-600Z" fill={u('grass')}/>
 {seq(45).map(i=><path key={i} transform={tr(rand(i)*1460-140,1384+rand(i+30)*578,rand(i*2)*1.3+.45)} d="M-29 0Q-15 -7 24 -4L40 1L0 6Z" fill={i%3?'#007974':'#f3fc98'} opacity=".26"/>)}
 </g>}
function Crown({s}:{s:number}){return <g><path d="M-151 68Q-252 5 -180 -90Q-169 -170 -73 -152C-33 -224 80 -185 93 -133Q193 -146 183 -51C273 13 182 104 122 88Q73 157 5 113Q-100 155 -151 68Z" fill={u(s===1?'bush':'leaf')} stroke="#047958" strokeWidth="5"/>
 <path d="M-194 -35Q-166 -121 -100 -98Q-71 -138 -35 -126Q19 -180 99 -123C-6 -237 -58 -144 -83 -145Q-173 -158 -194 -35" fill="#edff73" opacity=".6"/>
 {seq(28).map(i=><path key={i} transform={tr((rand(i+40*s)-.5)*309,rand(i+s)*170-122,rand(i)*.8+.56,rand(i+42)*100-50)} d="M-17 -9Q2 -14 3 9Q3 -15 24 -8Q23 5 4 12Q-12 10 -17 -9" fill={i%3===0?'#e7ff6c':'#016f55'} opacity={i%3===0?.71:.23}/>)}</g>}
export function Tree({f}:{f:number}){return <g>
 <ellipse cy="564" rx="203" ry="42" fill="#087654" opacity=".4"/>
 <g transform={`rotate(${Math.sin(f*.052)*1.5} 0 495)`}><g transform={tr(-27,75,1.37)}><Crown s={1}/></g>
 <path d="M-120 552Q-46 524 -61 291L-75 197Q-198 122 -208 -4Q-146 115 -60 118Q-19 83 -30 -78L-12 -80Q39 58 4 197Q100 186 154 15Q161 207 47 255C34 451 51 509 119 551L58 542L17 564L-13 541Z" fill={u('wood')} stroke="#6f3528" strokeWidth="7"/>
 <path d="M-75 523Q-22 376 -50 196M-42 526Q-5 495 -9 404M4 264Q68 246 114 156M-15 205Q10 56 -12 7" stroke="#ffbe61" strokeWidth="10" fill="none" opacity=".61"/>
 <path d="M-22 327Q-10 263 4 320T-22 327M17 411L30 494" stroke="#793021" strokeWidth="7" fill="none"/>
 {[[143,-70,.95],[-158,-62,.82],[0,-180,1],[-64,-47,.69],[133,18,.6]].map(([x,y,s],i)=><g key={i} transform={tr(x,y,s,Math.sin(f*.048+i)*3)}><Crown s={i+3}/></g>)}
 </g></g>}
export function Balloon({f}:{f:number}){return <g transform={`rotate(${Math.sin(.09*f)*6})`}>
 <path d={`M0 129C-60 255 ${65+Math.sin(f*.08)*36} 265 28 356S-37 473 33 568`} fill="none" stroke="#234375" strokeWidth="6"/><path d="M0 120L-17 148Q0 153 17 148Z" fill="#d30b3a" stroke="#9b1638" strokeWidth="4"/>
 <path d="M0 129C-63 120 -129 24 -111 -54C-87 -163 92 -166 112 -53C129 36 58 125 0 129Z" stroke="#b21636" strokeWidth="5" fill={u('red')}/>
 <path d="M-76 -55Q-66 -89 -28 -95" fill="none" stroke="#fff6eb" strokeWidth="18" strokeLinecap="round"/><ellipse cx="-81" cy="-26" rx="7" ry="10" fill="white"/><path d="M48 88Q103 20 100 -36Q110 42 48 88" fill="#ffbaba"/><path d="M-12 128h24" stroke="#a61035" strokeWidth="7"/>
 </g>}
export function Wall(){return <g transform={tr(558,646)}>
 <path d="M-7 903L261 792L548 812L187 944Z" fill="#17636e" opacity=".43"/>
 <path d="M0 0H174L256 -51V846L174 937H0Z" fill="#ffd6a9" stroke="#893940" strokeWidth="7"/>
 {seq(10).map(i=><g key={i} transform={tr(0,92*i+9)}>
 {(i%2?[0,88]:[0]).map((x,j)=><g key={x} transform={tr(x,0)}><rect width={i%2?82:170} height="84" rx="8" fill={u('brick')} stroke="#be5240" strokeWidth="3"/>
 <path d={`M7 53V15Q7 7 14 7h${i%2?58:145}`} stroke="#ffcd84" fill="none" strokeWidth="6"/><path d="M15 68l16 1m22 -44h15M18 42h8" stroke="#bb4634" strokeWidth="6" opacity=".41"/>
 </g>)}
 <path d="M174 0L254 -62V18L174 84Z" fill={i%2?'#ba4541':'#a63942'} stroke="#883040" strokeWidth="4"/>
 </g>)}<path d="M175 22L256 -50V843L175 929Z" fill="#3e1e4b" opacity=".21"/>
 <path d="M-13 0L75 -69H272L185 0Z" fill="#ffe0a2" stroke="#944941" strokeWidth="6"/><path d="M-13 0H185V64H-13Z" fill="#ffb66a" stroke="#a44b31" strokeWidth="6"/><path d="M185 0L272 -69V-8L185 64Z" fill="#d06749" stroke="#933746" strokeWidth="6"/><path d="M-5 10H179" stroke="#fff6bb" strokeWidth="9"/><path d="M0 66H173V85H0" fill="#803344" opacity=".45"/>
 </g>}
export function Meadow(){return <g>{[[-22,1654,.83],[584,1593,.64],[761,1581,.59],[1035,1585,.95],[66,1950,1.45],[982,1980,1.88]].map(([x,y,s],i)=><g transform={tr(x,y,s)} key={i}>
 {seq(8).map(j=><path key={j} transform={tr(0,0,rand(j)*.55+.59,j*22-75)} d="M0 0Q-55 -132 9 -154Q53 -132 0 0Z" fill={u(j%2?'bush':'leaf')} stroke="#128957" strokeWidth="4"/>)}
 <g transform={tr(36,-108,.86)}>{seq(6).map(j=><ellipse key={j} cy="-25" rx="13" ry="19" fill="white" transform={`rotate(${j*60})`}/>)}<circle r="17" fill="#ffba10"/></g></g>)}</g>}
