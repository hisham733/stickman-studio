import React from "react";
import { POSE, clamp01, easeOut, lerp, type Shot } from "../../../../ai_project/animation/remotion-ai-video/src/viral/engine";
import * as Art from "./art";
import { SHOT_SPECS } from "./timeline";
import { PhoneRoom } from "./scene5";

const at = (n: number): number => SHOT_SPECS[n - 1].start;

const BasementWall: React.FC<{ readonly f: number; readonly flick?: number; readonly light?: number }> = ({ f, flick = 0, light = 1 }) => (
  <g>
    <rect x={-100} y={-80} width={1280} height={2080} fill="#071115" />
    <path d="M-100 1500 H1180 V1980 H-100 Z" fill="#0b171a" />
    <path d="M-100 1500 H1180" stroke="#2a3e42" strokeWidth={8} />
    {Array.from({ length: 9 }, (_, i) => (
      <path key={i} d={`M-100 ${1570 + i * 50} H1180`} stroke="#16262a" strokeWidth={3} opacity={0.55} />
    ))}
    {Array.from({ length: 8 }, (_, i) => (
      <rect key={i} x={-80 + i * 170} y={160} width={74} height={1340} fill="#0c1b1f" opacity={0.55} />
    ))}
    {/* pipes and hanging lamp */}
    <path d="M-100 300 H1180 M-100 360 H1180" stroke="#2e4448" strokeWidth={18} opacity={0.8} />
    <path d="M-100 384 H1180" stroke="#1a2d31" strokeWidth={9} opacity={0.8} />
    <g>
      <path d="M542 20 V120" stroke="#263b40" strokeWidth={8} />
      <path d="M480 120 H604 L632 168 H452 Z" fill="#1b2c30" stroke="#04090b" strokeWidth={7} />
      <ellipse cx={542} cy={174} rx={92} ry={20} fill="#ffdd9f" opacity={0.4 * light * (1 - flick * 0.7)} />
      <path d="M500 180 L250 1500 H840 L580 180 Z" fill="url(#ls-beamv)" opacity={0.42 * light * (1 - flick)} />
      <ellipse cx={542} cy={870} rx={340} ry={720} fill={Art.C.amber} opacity={0.08 * light * (1 - flick)} filter="url(#ls-glow)" />
    </g>
    {/* wall stains */}
    <path d="M80 470 Q140 640 96 790 M920 460 Q862 660 912 820 M680 520 Q720 650 690 750" stroke="#16292d" strokeWidth={22} fill="none" opacity={0.55} strokeLinecap="round" />
    <rect x={-100} y={-80} width={1280} height={2080} fill="#020609" opacity={0.15 + 0.35 * flick} />
    <Art.FogBand y={1320} h={280} opacity={0.22} drift={Math.sin(f * 0.02) * 18} />
    <Art.Ash f={f} opacity={0.26} count={28} />
  </g>
);

const PhoneSlab: React.FC<{ readonly x: number; readonly y: number; readonly rot?: number; readonly s?: number; readonly glow?: number }> = ({ x, y, rot = 10, s = 1, glow = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <ellipse cx={0} cy={0} rx={75} ry={140} fill={Art.C.gold} opacity={0.15 * glow} filter="url(#ls-glow)" />
    <rect x={-42} y={-106} width={84} height={204} rx={22} fill="#050b0f" stroke="#6a7e84" strokeWidth={7} />
    <rect x={-30} y={-88} width={60} height={154} rx={12} fill="#153640" opacity={0.82} />
    <circle cx={0} cy={82} r={5} fill="#8e9ea0" />
  </g>
);

export const scene6Shots = (): Shot[] => [
  // 41 — The photograph on the wall
  {
    at: at(41), bg: "#040b0f", pat: "none",
    cam: { z0: 1.02, z1: 1.15, px0: 12, px1: -8, py0: 6, py1: -8, shake: 1.4 },
    view: (t, f) => {
      const turn = easeOut(clamp01((t - 20) / 44));
      const spot = clamp01((t - 42) / 34);
      const flick = t > 68 && t < 92 && Math.sin(f * 0.8) > 0.3 ? 0.3 : 0;
      return (
        <g>
          <BasementWall f={f} flick={flick} light={0.9} />
          {/* locked heavy door far left */}
          <g transform="translate(-24 0)">
            <Art.DoorHeavy x={242} y={590} w={356} h={900} f={f} locks={1} handle={0} />
          </g>
          {/* dusty framed photograph on wall */}
          <g opacity={0.35 + 0.55 * spot}>
            <Art.PhotoFrame x={748} y={742} s={0.62} rot={4} f={f} glow={spot} />
          </g>
          <ellipse cx={748} cy={742} rx={150 + 40 * spot} ry={190 + 40 * spot} fill={Art.C.amber} opacity={0.12 * spot} filter="url(#ls-glow)" />
          {/* flashlight beam finds the photo */}
          <g transform={`translate(${lerp(450, 520, turn)} ${lerp(1210, 1160, turn)}) rotate(${lerp(4, -24, turn)})`} opacity={0.44 * spot}>
            <path d="M0 -14 L520 -190 L540 184 L0 14 Z" fill="url(#ls-headbeam)" />
          </g>
          {/* Adam turns from door toward photo */}
          <g transform={`translate(${lerp(280, 442, turn)} ${lerp(1650, 1580, turn)})`}>
            <ellipse cx={0} cy={14} rx={84} ry={18} fill="#000000" opacity={0.35} />
            <Art.Adam x={0} y={0} s={1.64} flip={turn > 0.45 ? -1 : 1} f={f} pose={{
              face: turn > 0.55 ? "shock" : "calm", lean: lerp(4, -3, turn), tilt: lerp(2, -6, turn),
              la: [14, 28], ra: [lerp(18, 72, turn), lerp(24, 16, turn)], ll: [8, 2], rl: [-6, 4], talk: 0,
            }} />
            <rect x={lerp(58, -64, turn)} y={lerp(-322, -356, turn)} width={22} height={56} rx={6} fill="#d9d2b9" stroke="#050b0d" strokeWidth={5} />
          </g>
          <Art.FogBand y={1360} h={260} opacity={0.24} drift={Math.sin(f * 0.02) * 18} />
          <Art.Ash f={f} opacity={0.32} count={32} />
        </g>
      );
    },
  },
  // 42 — 1998
  {
    at: at(42), bg: "#050b0d", pat: "none",
    cam: { z0: 1.02, z1: 1.14, px0: -8, px1: 8, py0: 4, py1: -8, shake: 1.0 },
    view: (t, f) => {
      const drift = Math.sin(f * 0.024) * 1.8;
      const phoneRise = clamp01((t - 112) / 28);
      return (
        <g>
          <rect x={-100} y={-80} width={1280} height={2080} fill="#060c0f" />
          {/* out-of-focus LED dates behind */}
          {["1998", "2004", "2016", "TODAY", "?"].map((d, i) => (
            <text key={d} x={90 + i * 240} y={188 + (i % 2) * 44} fontFamily={Art.MONO} fontSize={72} fill={Art.C.amber} opacity={0.07 + 0.04 * Math.sin(f * 0.05 + i)}>{d}</text>
          ))}
          <ellipse cx={540} cy={880} rx={600} ry={760} fill={Art.C.amber} opacity={0.1} filter="url(#ls-glow)" />
          <g transform={`translate(${drift} 0)`}>
            <Art.PhotoFrame x={540} y={860} s={1.62} rot={-2} f={f} glow={0.9} />
            <path d="M82 484 L378 484 L196 1596 L82 1630 Z" fill="#e9f2ef" opacity={0.06} />
            <rect x={194} y={464} width={692} height={920} fill="#061014" opacity={0.06} />
            <circle cx={782} cy={620} r={140} fill="#eef4ef" opacity={0.045} filter="url(#ls-soft)" />
          </g>
          {/* phone light begins in lower right */}
          {phoneRise > 0 ? (
            <g transform="translate(846 1660)" opacity={phoneRise}>
              <ellipse cx={0} cy={0} rx={130} ry={170} fill={Art.C.gold} opacity={0.22 * phoneRise} filter="url(#ls-glow)" />
              <PhoneSlab x={0} y={0} rot={-16} s={0.62} glow={phoneRise} />
            </g>
          ) : null}
          <Art.FogBand y={1500} h={240} opacity={0.18} drift={Math.sin(f * 0.015) * 20} />
          <Art.Ash f={f} opacity={0.36} count={34} />
          <rect x={0} y={0} width={1080} height={1920} fill="url(#ls-vignette)" />
        </g>
      );
    },
  },
  // 43 — His phone rings / he raises it
  {
    at: at(43), bg: "#050b0d", pat: "none",
    cam: { z0: 1.03, z1: 1.15, px0: 12, px1: -10, py0: 0, py1: -8, shake: 1.8 },
    view: (t, f) => {
      const lift = easeOut(clamp01((t - 24) / 38));
      const answered = t >= 44;
      const px = lerp(724, 604, lift);
      const py = lerp(1376, 1098, lift);
      const ring = answered ? 0 : 0.6 + 0.4 * Math.abs(Math.sin(f * 0.4));
      return (
        <g>
          <PhoneRoom f={f} dim={0.7} pulse={0.55} shift={30} />
          <g transform="translate(452 1820)">
            <Art.Adam x={0} y={0} s={2.08} f={f} pose={{
              face: "shock", lean: 2, tilt: 2, la: [18, 30], ra: [lerp(42, 128, lift), lerp(52, 148, lift)], ll: [4, 0], rl: [-4, 2], talk: 0,
            }} />
          </g>
          {/* phone rising from pocket to ear */}
          <g transform={`translate(${px} ${py}) rotate(${lerp(-18, 12, lift)})`}>
            <Art.PhoneDevice x={0} y={0} s={lerp(0.48, 0.4, lift)} state={answered ? "active" : "incoming"} f={f} glow={1} />
          </g>
          {!answered ? (
            <g opacity={0.5 * ring}>
              {[0, 1, 2].map((i) => (
                <circle key={i} cx={px} cy={py} r={160 + i * 70 + ((f * 2.2) % 34)} fill="none" stroke={Art.C.gold} strokeWidth={5} opacity={0.42 - i * 0.1} />
              ))}
            </g>
          ) : null}
          {/* sleeve reaching phone */}
          <path d={`M${lerp(556, 566, lift)} ${lerp(1370, 1124, lift)} Q${lerp(700, 666, lift)} ${lerp(1320, 1100, lift)} ${px - 22} ${py + 42}`} stroke="#435254" strokeWidth={38} fill="none" strokeLinecap="round" />
          <path d={`M${px - 12} ${py + 30} Q${px + 12} ${py + 12} ${px + 32} ${py + 28}`} stroke="#d0ad8b" strokeWidth={25} fill="none" strokeLinecap="round" />
          <ellipse cx={px} cy={py} rx={140} ry={180} fill={Art.C.amber} opacity={0.12} filter="url(#ls-glow)" />
          <rect x={0} y={0} width={1080} height={1920} fill="#020609" opacity={0.2 + 0.12 * lift} />
          <Art.Ash f={f} opacity={0.22} count={24} />
        </g>
      );
    },
  },
  // 44 — "Yes. Who are you?" / "I'm your son."
  {
    at: at(44), bg: "#040b0e", pat: "none",
    cam: { z0: 1.04, z1: 1.17, px0: -10, px1: 8, py0: 4, py1: -8, shake: 1.4 },
    view: (t, f) => {
      const talkP = t < 18 ? Art.talk(f, true) : 0;
      const freeze = clamp01((t - 70) / 12);
      const jitter = freeze > 0.5 ? 0 : Math.sin(f * 0.32) * 1.7;
      const lineColor = t > 30 && t < 62 ? 1 : 0;
      return (
        <g>
          <rect x={-100} y={-80} width={1280} height={2080} fill="#061013" />
          {/* bokeh of phone date LEDs behind */}
          {Array.from({ length: 14 }, (_, i) => (
            <g key={i} opacity={0.22 + 0.14 * Math.sin(f * 0.04 + i * 1.1)}>
              <rect x={-40 + (i * 143) % 1180} y={210 + ((i * 197) % 980)} width={78} height={18} rx={5} fill={i % 3 === 0 ? Art.C.red : Art.C.amber} opacity={0.32} filter="url(#ls-soft)" />
              <circle cx={-10 + (i * 143) % 1180} cy={260 + ((i * 197) % 980)} r={64 + (i % 3) * 22} fill={i % 3 === 0 ? Art.C.red : Art.C.amber} opacity={0.06} filter="url(#ls-glow)" />
            </g>
          ))}
          <ellipse cx={492} cy={1020} rx={480} ry={620} fill={Art.C.amber} opacity={0.11 + 0.05 * lineColor} filter="url(#ls-glow)" />
          <g transform={`translate(${jitter} 0)`}>
            <Art.Adam x={432} y={1900} s={2.56} f={f} pose={{
              face: "shock", lean: 2, tilt: 2 + (freeze > 0.5 ? 0 : Math.sin(f * 0.07) * 1.6),
              la: [20, 34], ra: [126, 148], ll: [36, 10], rl: [26, 20], talk: talkP,
            }} />
            <PhoneSlab x={584} y={1068} rot={12} s={0.72} glow={1} />
            <path d="M580 1048 Q612 1056 628 1120" stroke="#d0ad8b" strokeWidth={23} fill="none" strokeLinecap="round" />
          </g>
          {/* freeze beat: light narrows and world goes still */}
          <g opacity={freeze}>
            <rect x={0} y={0} width={1080} height={1920} fill="#010406" opacity={0.24} />
            <ellipse cx={500} cy={1000} rx={330} ry={420} fill="none" stroke={Art.C.gold} strokeWidth={3} opacity={0.26} />
          </g>
          <rect x={0} y={0} width={1080} height={1920} fill="url(#ls-vignette)" />
          <Art.Ash f={f} opacity={0.2} count={22} />
        </g>
      );
    },
  },
  // 45 — I'm your son / close-up freeze
  {
    at: at(45), bg: "#020709", pat: "none",
    cam: { z0: 1.02, z1: 1.18, px0: 0, px1: -4, py0: 0, py1: -6, shake: 0.8 },
    view: (t, f) => {
      const tremble = t < 38 ? Math.sin(f * 0.52) * 2.2 : Math.sin(f * 0.08) * 0.35;
      const breath = t < 38 ? Math.sin(f * 0.19) : 0;
      return (
        <g>
          <rect x={-100} y={-80} width={1280} height={2080} fill="#030a0c" />
          <ellipse cx={486} cy={1020} rx={510} ry={650} fill={Art.C.amber} opacity={0.12} filter="url(#ls-glow)" />
          <g transform={`translate(${tremble} 0)`}>
            <Art.Adam x={438} y={2100} s={3.62} f={f} pose={{
              face: "shock", lean: 0, tilt: 1 + Math.sin(f * 0.05) * 0.8,
              la: [20, 34], ra: [126, 148], ll: [34, 8], rl: [24, 18], talk: 0,
            }} />
            <PhoneSlab x={642} y={970} rot={10} s={0.95} glow={1} />
            <path d="M632 938 Q676 950 694 1044" stroke="#d0ad8b" strokeWidth={31} fill="none" strokeLinecap="round" />
            {/* breath fog */}
            <ellipse cx={512} cy={1192 + breath * 4} rx={46 + breath * 8} ry={24 + breath * 5} fill="#d5e2dd" opacity={0.1 + 0.06 * Math.abs(breath)} filter="url(#ls-soft)" />
          </g>
          {/* phone dialogue pulses around the phone */}
          {t < 42 ? (
            <g transform="translate(756 970)" opacity={0.58}>
              {Array.from({ length: 5 }, (_, i) => {
                const h = 20 + 54 * Math.abs(Math.sin(f * 0.42 + i * 1.4));
                return <rect key={i} x={i * 19} y={-h / 2} width={8} height={h} rx={4} fill={Art.C.red} opacity={0.78 - i * 0.1} />;
              })}
            </g>
          ) : null}
          {t > 38 ? (
            <g opacity={clamp01((t - 38) / 8) * (0.6 + 0.4 * Math.abs(Math.sin(f * 0.12)))}>
              <rect x={96} y={250} width={888} height={1120} rx={24} fill="none" stroke={Art.C.gold} strokeWidth={2} opacity={0.16} />
            </g>
          ) : null}
          <rect x={0} y={0} width={1080} height={1920} fill="url(#ls-vignette)" />
          <rect x={0} y={0} width={1080} height={1920} fill={Art.C.red} opacity={0.025 * Math.abs(Math.sin(f * 0.14))} />
          <Art.Ash f={f} opacity={0.18} count={20} />
        </g>
      );
    },
  },
  // 46 — Three knocks at the steel door
  {
    at: at(46), bg: "#020608", pat: "none",
    cam: { z0: 1.03, z1: 1.12, px0: 0, px1: 0, py0: 0, py1: -8, shake: 2.4 },
    view: (t, f) => {
      const impact = (t >= 12 ? Math.exp(-(t - 12) * 0.34) : 0) + (t >= 30 ? Math.exp(-(t - 30) * 0.34) : 0) + (t >= 48 ? Math.exp(-(t - 48) * 0.34) : 0);
      const dx = Math.sin(f * 2.7) * 16 * impact;
      const dy = Math.cos(f * 3.13) * 9 * impact;
      const knockPhase = t >= 12 && t < 86 ? Math.max(0, ...[12, 30, 48].filter((k) => t >= k).map((k) => 1 - clamp01((t - k) / 14))) : 0;
      return (
        <g>
          <BasementWall f={f} light={0.5} />
          <g transform={`translate(${dx} ${dy})`}>
            {/* emergency lamp above the door */}
            <g transform="translate(540 352)">
              <rect x={-148} y={-22} width={296} height={45} rx={10} fill="#1a2b2e" stroke="#04090b" strokeWidth={7} />
              <rect x={-128} y={-12} width={256} height={24} rx={8} fill="#d49a4b" opacity={0.5 + 0.5 * Math.abs(Math.sin(f * 0.13))} />
              <ellipse cx={0} cy={10} rx={180} ry={58} fill={Art.C.amber} opacity={0.18} filter="url(#ls-glow)" />
            </g>
            <Art.DoorHeavy x={540} y={414} w={596} h={1100} f={f} slam={impact * 0.45} handle={0.15 * impact} locks={1} glow={0.15 + 0.15 * impact} knocks={impact} />
            {/* impact ripples */}
            {knockPhase > 0.02 ? (
              <g opacity={knockPhase}>
                {[0, 1, 2].map((i) => (
                  <ellipse key={i} cx={540} cy={878} rx={120 + i * 150} ry={140 + i * 170} fill="none" stroke={Art.C.bone} strokeWidth={5} opacity={0.3 - i * 0.08} />
                ))}
                <path d="M420 856 Q460 842 472 870 M640 830 Q612 838 604 868" stroke={Art.C.bone} strokeWidth={5} fill="none" opacity={0.35} />
              </g>
            ) : null}
            {/* dust sifting from the frame */}
            {Array.from({ length: 18 }, (_, i) => {
              const fall = ((i * 61 + t * (2.5 + (i % 4))) % 1100) + 380;
              return <circle key={i} cx={250 + (i * 97) % 580} cy={fall} r={1.5 + (i % 3)} fill="#d4ddda" opacity={0.12 + 0.22 * impact} />;
            })}
          </g>
          <Art.FogBand y={1420} h={280} opacity={0.22} drift={Math.sin(f * 0.02) * 18} />
          <Art.Ash f={f} opacity={0.28} count={24} />
          <rect x={0} y={0} width={1080} height={1920} fill="#010305" opacity={0.16 + 0.14 * impact} />
        </g>
      );
    },
  },
  // 47 — The handle
  {
    at: at(47), bg: "#020609", pat: "none",
    cam: { z0: 1.02, z1: 1.14, px0: 10, px1: -6, py0: 0, py1: -8, shake: 1.8 },
    view: (t, f) => {
      const walk = easeOut(clamp01(t / 72));
      const iris = clamp01((t - 54) / 12);
      const closeView = clamp01((t - 62) / 12);
      const reach = easeOut(clamp01((t - 66) / 42));
      const grip = easeOut(clamp01((t - 110) / 18));
      const turn = easeOut(clamp01((t - 128) / 26));
      const handX = lerp(240, 590, reach) + grip * 8;
      const handY = lerp(1560, 986, reach) + grip * 14;
      const lever = lerp(-18, 26, turn);
      const pulse = 0.55 + 0.45 * Math.abs(Math.sin(f * 0.19));
      const cut = clamp01((t - 154) / 6);
      return (
        <g>
          <rect x={-100} y={-80} width={1280} height={2080} fill="#03090b" />
          {/* Phase A: corridor approach to the door */}
          <g opacity={1 - closeView}>
            <BasementWall f={f} light={0.42} />
            <Art.DoorHeavy x={724} y={556} w={430} h={880} f={f} locks={1} handle={lerp(-18, 26, turn)} glow={0.16} />
            <g transform={`translate(${lerp(200, 566, walk)} ${lerp(1670, 1580, walk)})`}>
              <ellipse cx={0} cy={14} rx={84} ry={18} fill="#000000" opacity={0.35} />
              <Art.Adam x={0} y={0} s={lerp(1.66, 1.52, walk)} f={f} pose={{
                ...POSE.walk(t + 8, 18, 0.22), face: "calm", lean: 6, tilt: 2 + Math.sin(f * 0.07) * 2,
                ra: [lerp(20, 88, walk), lerp(24, 12, walk)], la: [16, 26], talk: 0,
              }} />
            </g>
            <rect x={0} y={0} width={1080} height={1920} fill="#020608" opacity={0.08 * iris} />
          </g>
          {/* Phase B: close-up hand and handle */}
          <g opacity={closeView}>
            <rect x={-100} y={-80} width={1280} height={2080} fill="#0b1a1e" />
            {/* door panels close-up */}
            <rect x={40} y={190} width={1000} height={1700} rx={14} fill="#1d3035" stroke="#04090b" strokeWidth={14} />
            <rect x={104} y={270} width={872} height={620} rx={10} fill="#15272c" stroke="#3e5559" strokeWidth={7} />
            <rect x={104} y={980} width={872} height={640} rx={10} fill="#14252a" stroke="#3e5559" strokeWidth={7} />
            {Array.from({ length: 8 }, (_, i) => (
              <circle key={i} cx={178 + i * 102} cy={356 + (i % 2) * 22} r={8} fill="#6f8688" opacity={0.55} />
            ))}
            {/* shadow and emergency rim light */}
            <ellipse cx={540} cy={600} rx={500} ry={500} fill={Art.C.amber} opacity={0.07} filter="url(#ls-glow)" />
            {/* handle backplate */}
            <rect x={566} y={826} width={182} height={384} rx={26} fill="#273b3f" stroke="#050b0d" strokeWidth={10} />
            <rect x={586} y={846} width={142} height={344} rx={18} fill="#334b50" stroke="#6c8384" strokeWidth={4} opacity={0.75} />
            {/* lever */}
            <g transform={`rotate(${lever} 676 992)`}>
              <rect x={520} y={966} width={230} height={54} rx={27} fill="#958866" stroke="#050b0d" strokeWidth={10} />
              <circle cx={676} cy={992} r={42} fill="#3c4e50" stroke="#050b0d" strokeWidth={9} />
              <circle cx={676} cy={992} r={17} fill="#b8a47a" />
              <rect x={528} y={978} width={128} height={18} rx={9} fill="#d3c49c" opacity={0.35} />
            </g>
            {/* hand + sleeve reaching and gripping lever */}
            <g transform={`translate(${handX} ${handY}) rotate(${lerp(-38, -10, reach) + turn * 24})`}>
              <path d="M0 0 Q-180 130 -470 660 L-580 610 Q-310 150 -120 -90 Z" fill="#435254" stroke="#03080a" strokeWidth={10} />
              <path d="M-70 70 Q-206 246 -420 600" stroke="#7d9090" strokeWidth={5} fill="none" opacity={0.32} />
              <ellipse cx={0} cy={0} rx={84} ry={60} fill="#d0ad8b" stroke="#03080a" strokeWidth={8} />
              <path d="M-28 -42 Q6 -58 42 -34 M-44 2 Q0 -18 48 2 M-40 36 Q4 22 50 36" stroke="#6c5a48" strokeWidth={6} fill="none" />
              <path d="M20 -40 Q62 -26 72 20 Q56 48 28 46" fill="#d0ad8b" stroke="#03080a" strokeWidth={6} />
            </g>
            {/* heartbeat rings */}
            <g opacity={0.22 * pulse}>
              <circle cx={640} cy={996} r={190 + 28 * pulse} fill="none" stroke={Art.C.gold} strokeWidth={3} />
              <circle cx={640} cy={996} r={270 + 42 * pulse} fill="none" stroke={Art.C.gold} strokeWidth={2} opacity={0.6} />
            </g>
            <rect x={0} y={0} width={1080} height={1920} fill="#020608" opacity={0.1 + 0.16 * turn} />
            <Art.Ash f={f} opacity={0.24} count={26} />
          </g>
          {cut > 0 ? <rect x={0} y={0} width={1080} height={1920} fill="#010203" opacity={cut} /> : null}
        </g>
      );
    },
  },
  // 48 — Cut to black / final title stage
  {
    at: at(48), bg: "#010203", pat: "none",
    cam: { z0: 1.0, z1: 1.015, px0: 0, px1: 0, py0: 0, py1: 0, shake: 0 },
    view: (_t, f) => (
      <g>
        <rect x={0} y={0} width={1080} height={1920} fill="#010203" />
        <rect x={-120} y={-120} width={1320} height={2160} fill="url(#ls-grain)" opacity={0.55} />
        <ellipse cx={540} cy={1520} rx={500} ry={300} fill={Art.C.red} opacity={0.035 + 0.02 * Math.sin(f * 0.05)} filter="url(#ls-glow)" />
        <ellipse cx={540} cy={520} rx={500} ry={280} fill={Art.C.amber} opacity={0.025} filter="url(#ls-glow)" />
        {Array.from({ length: 9 }, (_, i) => (
          <circle key={i} cx={(i * 137 + f * 0.23) % 1080} cy={(i * 227 + f * 0.51) % 1920} r={1.2 + (i % 2)} fill="#cfdad7" opacity={0.07} />
        ))}
      </g>
    ),
  },
];
