import { path } from "./contact";
import { benchY, card, cavity, floatCenter, mark, projector, slot, type GaugeState } from "./state";
import { ink, polygon } from "./Workbench";

type Project = ReturnType<typeof projector>;

// Project all faces from the same corners. The camera sees the top and right.
function block(p: Project, left: number, top: number, back: number,
  right: number, bottom: number, front: number) {
  const a = p(left, top, front), b = p(right, top, front);
  const c = p(right, bottom, front), d = p(left, bottom, front);
  const e = p(left, top, back), f = p(right, top, back), g = p(right, bottom, back);
  return {
    face: polygon(a, b, c, d), top: polygon(a, e, f, b), side: polygon(b, f, g, c),
    outline: polygon(a, e, f, g, c, d),
  };
}

function Reservoir({ state, p }: { state: GaugeState; p: Project }) {
  const { left, top, back, right, bottom, front } = cavity;
  const { surfaceY, floatY } = state;
  const glass = block(p, -342, -408, -228, 342, 410, 0);
  const inside = block(p, left, top, back, right, bottom, front);
  const water = block(p, left, surfaceY, back, right, bottom, front);
  const base = block(p, -360, 410, -244, 360, benchY, 56);
  const ground = (x: number, z: number) => p(x, benchY, z);
  const float = p(floatCenter.x, floatY, floatCenter.z);
  const ruler = (x: number, y: number) => p(x, y, floatCenter.z);
  const jet = (y: number) => p(-190, y, -148);
  const start = jet(-580), end = jet(state.jetY);
  return (
    <g stroke="#235363" strokeWidth="3" strokeLinejoin="round">
      <defs>
        <clipPath id="gauge-cavity"><path d={inside.outline}/></clipPath>
        <linearGradient id="gauge-water" x2="0" y2="1">
          <stop stopColor="#49D4F7"/><stop offset="1" stopColor="#1684D2"/>
        </linearGradient>
      </defs>
      <g fill="#092839" stroke="none">
        <path d={polygon(ground(-360, 56), ground(-360, -244), ground(-186, -385),
          ground(535, -385), ground(535, -85), ground(360, 56))}
          opacity=".40" filter="url(#edu-cast)"/>
        <path d={polygon(ground(-360, 69), ground(-360, -245), ground(372, -245), ground(372, 69))}
          opacity=".52" filter="url(#edu-soft)"/>
      </g>
      <path d={base.top} fill="#CEE6E1"/>
      <path d={base.side} fill="#193F52"/>
      <path d={base.face} fill="#306073"/>
      <path d={glass.outline} fill="#CAFAFF" fillOpacity=".32"/>
      <path d={polygon(p(left, top, back), p(right, top, back), p(right, bottom, back),
        p(left, bottom, back))} fill="#E8FCFF" fillOpacity=".18" strokeOpacity=".5"/>
      <g clipPath="url(#gauge-cavity)" stroke="#067FAE">
        <path data-part="water" d={water.face} fill="url(#gauge-water)" fillOpacity=".85"/>
        <path d={water.side} fill="#1477BE" fillOpacity=".82"/>
        <path d={water.top} fill="#74E2FA" stroke="#D9FFFF" strokeWidth="5"/>
        {state.stream && state.fill > 0 && <g stroke="#EBFFFF" strokeWidth="2.5" fill="none">
          {[21, 42].map(r => <path key={r} d={path(Array.from({ length: 41 }, (_, i) => {
            const angle = i * Math.PI / 20;
            const radius = r + 4 * Math.sin(52 * state.fill);
            return p(-190 + radius * Math.cos(angle), surfaceY, -148 + radius * Math.sin(angle));
          }))}/>)}
          {[0, 1, 2].map(i => {
            const depth = 16 + (1 - (state.fill * 3 + i / 3) % 1) * Math.min(135, bottom - surfaceY - 32);
            const bubble = p(-161 + i * 21, surfaceY + depth, -80);
            return <circle key={i} cx={bubble.x} cy={bubble.y} r={5 + i * 2}/>;
          })}
        </g>}
        <path d={polygon(ruler(20, -247), ruler(65, -247), ruler(65, bottom), ruler(20, bottom))}
          fill="#E4F5EE" stroke="#396276" strokeWidth="2"/>
        {Array.from({ length: 11 }, (_, i) => {
          const y = mark + i * 50;
          return <path key={i} d={path([ruler(20, y), ruler(i % 5 ? 41 : 59, y)])}
            stroke={i === 0 ? "#AF2616" : ink} strokeWidth={i === 0 ? 10 : 4}/>;
        })}
        <g data-part="float" transform={`translate(${float.x} ${float.y})`} stroke="#812D21">
          <ellipse cy="16" rx="66" ry="12" fill="#12576C" opacity=".25" stroke="none"/>
          <rect x="-50" y="-20" width="100" height="39" rx="18" fill="#E74326"/>
          <ellipse cy="-12" rx="47" ry="12" fill="#FF7952"/>
          <path d="M-31 -13 Q-20 -20 6 -18" stroke="white" strokeLinecap="round" fill="none" strokeWidth="5"/>
        </g>
        <path d={polygon(ruler(-12, surfaceY - 21), ruler(20, surfaceY), ruler(-12, surfaceY + 5))}
          fill="#D63019" stroke="#812D21" strokeWidth="2"/>
      </g>
      {state.spout > 0 && <g transform={`translate(${-470 * (1 - state.spout)} 0)`}>
        {state.stream && <path d={path([start, end])} stroke="#149BDD" strokeWidth="22" strokeLinecap="round"/>}
        {state.stream && <path d={path([start, end])} stroke="#B2F6FF" strokeWidth="7" fill="none"/>}
        <path d={`M-90 ${start.y - 62} H${start.x} V${start.y}`} stroke={ink} strokeWidth="54" fill="none"/>
        <path d={`M-90 ${start.y - 62} H${start.x} V${start.y}`} stroke="#F3FBF7" strokeWidth="47" fill="none"/>
        <path d={`M-90 ${start.y - 48} H${start.x - 15} V${start.y}`} stroke="#B1D2DE" strokeWidth="13" fill="none"/>
        <rect x={start.x - 31} y={start.y - 19} width="62" height="23" rx="6" fill="#19789A"/>
        <path d={`M${start.x - 21} ${start.y - 14}h14`} stroke="white" strokeLinecap="round"/>
      </g>}
      <path d={glass.side} fill="#67C2DA" fillOpacity=".27"/>
      <path d={polygon(p(342, -315, -209), p(342, -230, -209), p(342, 70, -20),
        p(342, -15, -20))} stroke="none" fill="white" opacity=".23"/>
      <path data-part="glass" d={glass.face} fill="#C7F7FF" fillOpacity=".14"/>
      <path d={glass.top + polygon(p(left, -408, front), p(left, -408, back),
        p(right, -408, back), p(right, -408, front))} fillRule="evenodd" fill="#D9FBFF"/>
      <path d={path([p(-309, -408, -6), p(233, -408, -6)])} stroke="white" strokeWidth="4"/>
      <path d={path([p(342, -350, -193), p(342, 85, -193)]) +
        path([p(-329, -356, 0), p(-329, 300, 0)])}
        stroke="white" strokeWidth="8" opacity=".86" strokeLinecap="round"/>
      <path d={path([p(-90, -259, 0), p(-53, -317, 0)]) +
        path([p(-71, -252, 0), p(-54, -279, 0)])} stroke="white" strokeWidth="7" strokeLinecap="round"/>
    </g>
  );
}

function Card({ state, p }: { state: GaugeState; p: Project }) {
  const { halfWidth: w, halfHeight: h, back, face } = card;
  const { cardY, opening, detached } = state;
  const board = block(p, -w, cardY - h, back, w, cardY + h, face);
  const hole = polygon(...opening);
  const innerHole = polygon(...slot.map(({ x, y }) => p(x, y + cardY, back)));
  const panel = board.face + (detached ? hole : "");
  // Sparse short fibres stay in material space during insertion and the camera turn.
  const fibres = Array.from({ length: 940 }, (_, i) => {
    const x = w * (2 * ((i * 0.618034) % 1) - 1);
    const y = cardY + h * Math.sin(i * 71.142);
    return path([p(x, y, face), p(x + 2 + i % 5, y + i % 3 - 1, face)]);
  }).join("");
  return (
    <g stroke={ink} strokeWidth="3.2" strokeLinejoin="round">
      <defs>
        <linearGradient id="gauge-kraft" x2=".85" y2="1">
          <stop stopColor="#EDBD80"/><stop offset=".65" stopColor="#D79958"/><stop offset="1" stopColor="#CE884B"/>
        </linearGradient>
        <clipPath id="gauge-window"><path d={hole}/></clipPath>
        <clipPath id="gauge-panel"><path d={panel} clipRule="evenodd"/></clipPath>
      </defs>
      <path d={board.side} fill="#9C5D37"/>
      <path d={board.top} fill="#F5CD98"/>
      <path data-part="card" d={panel} fillRule="evenodd" fill="url(#gauge-kraft)"/>
      <g clipPath="url(#gauge-panel)">
        <path d={fibres} stroke="#8F552D" opacity=".17" strokeWidth="1.6" fill="none"/>
        {detached && state.release < 1 &&
          <path d={polygon(...state.plug)} transform="translate(20 32)" filter="url(#edu-soft)"
            fill="#6C391D" stroke="none" opacity=".3"/>}
        {state.bladeVisible && <path d="M0 0 L94 -28 H354 Q380 -28 380 0 V37 H80Z"
          transform={`translate(${state.tip.x + 12} ${state.tip.y + 24}) rotate(-32)`}
          fill="#673717" stroke="none" opacity=".32" filter="url(#edu-soft)"/>}
        <path d={path([p(-276, -393, face), p(-276, 396, face)])}
          stroke="#724329" strokeWidth="20" opacity=".37" filter="url(#edu-soft)"/>
      </g>
      {detached && <g clipPath="url(#gauge-window)">
        <path d={hole + innerHole} fillRule="evenodd" fill="#A65F35" stroke="#834120"/>
        <path d={innerHole} stroke="#F0BA7A" strokeWidth="3" strokeDasharray="3 6" fill="none"/>
      </g>}
      <path data-part="cut" d={path(state.seam)} fill="none" stroke="#60341D" strokeWidth="6" strokeLinecap="round"/>
      {[-1, 1].map(side => <path key={side} d={path([
        p(side * 254, cardY - h + 9, face), p(side * 254, cardY + h - 9, face),
      ])} stroke="#AE6C3D" strokeWidth="2" opacity=".55"/>)}
    </g>
  );
}

export function WindowGauge({ state }: { state: GaugeState }) {
  const p = projector(state.camera);
  const guide = (sign: number, lip: boolean) => {
    const inner = lip ? 278 : card.halfWidth;
    const rail = block(p, sign < 0 ? -322 : inner, -399, lip ? card.face : 0,
      sign < 0 ? -inner : 322, 410, lip ? 52 : card.face);
    return <g key={sign} stroke={ink} strokeWidth="3" strokeLinejoin="round">
      <path d={rail.side} fill="#124557"/>
      <path d={rail.top} fill="#A4EBEA"/>
      <path data-part={lip ? "lip" : "guide"} d={rail.face} fill="#2C8395"/>
    </g>;
  };
  const stop = block(p, -322, card.halfHeight, 0, 322, 410, 52);
  return (
    <>
      <Reservoir state={state} p={p}/>
      {[-1, 1].map(sign => guide(sign, false))}
      <Card state={state} p={p}/>
      {[-1, 1].map(sign => guide(sign, true))}
      <path data-part="stop" d={stop.top + stop.face} fill="#337789" stroke={ink} strokeWidth="3"/>
      {state.detached && state.release < 1 && <g>
        <path d={polygon(...state.plug)} transform="translate(4 6)" fill="#8D4B29"/>
        <path data-part="plug" d={polygon(...state.plug)} stroke="#724329" strokeWidth="4" fill="url(#gauge-kraft)"/>
      </g>}
      {state.bladeVisible && (
        <g data-part="blade" transform={`translate(${state.tip.x} ${state.tip.y}) rotate(-32)`} stroke={ink}
          strokeWidth="3.5" strokeLinejoin="round">
          <path d="M0 0 L48 -26 H118 V26 H50Z" fill="#EDF6FA"/>
          <path d="M0 0 L50 26 H118 V16 H51Z" fill="#A3B7BF" stroke="none"/>
          <rect x="82" y="-37" width="297" height="74" rx="16" fill="#FFAE29"/>
          <path d="M97 -24 H354" stroke="#FFDE76" strokeWidth="7" strokeLinecap="round"/>
          <rect x="130" y="-10" width="166" height="20" rx="9" fill="#925022"/>
          <rect x="139" y="-15" width="59" height="30" rx="7" fill="#304458"/>
        </g>
      )}
    </>
  );
}
