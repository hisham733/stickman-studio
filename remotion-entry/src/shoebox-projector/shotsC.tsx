import React from "react";
import type { ShotProps } from "./shotKit";
import { SceneChip, TestRoom } from "./shotKit";
import { C, clamp, DISPLAY_FONT, easeInOut, easeOut, easeOutBack, lerp, polar } from "./theme";
import { StickHero } from "./rig";
import {
  LivingRoom,
  PhoneProp,
  PillLabel,
  PopcornBowl,
  PopcornBurst,
  TextLabel,
  TitleOverlay,
  WallProjection,
} from "./room";
import {
  arcPath,
  Cam,
  OrientationLockBadge,
  PanelCard,
  Sparkles,
} from "./film";

const WallProj: React.FC<{
  readonly id: string;
  readonly rocketT: number;
  readonly frame: number;
  readonly inverted?: boolean;
  readonly rotationDeg?: number;
  readonly blur?: number;
  readonly opacity?: number;
  readonly brightness?: number;
  readonly halo?: number;
}> = ({ id, rocketT, frame, inverted = false, rotationDeg, blur = 0, opacity = 0.96, brightness = 0.95, halo = 1.1 }) => (
  <WallProjection
    cx={430}
    cy={440}
    width={360}
    height={640}
    rocketT={rocketT}
    frame={frame}
    inverted={inverted}
    rotationDeg={rotationDeg}
    blur={blur}
    opacity={opacity}
    brightness={brightness}
    halo={halo}
    filterId={id}
  />
);

export const Shot24: React.FC<ShotProps> = ({ p, g }) => {
  const lock = smoothstep01(clamp((p - 0.28) / 0.34));
  const locked = p > 0.62;
  const wobble = (1 - lock) * Math.sin(g * 0.168) * 14;
  return (
    <TestRoom
      frame={g}
      curtain={1}
      lampOn={0.28}
      dim={0.58}
      showBeam
      beamOpacity={0.46}
      showSofa={false}
      projection={<WallProj id="s24" rocketT={0.4 + 0.08 * p} frame={g} inverted rotationDeg={180 + wobble} blur={4.5} brightness={0.86} opacity={0.92} halo={0.9} />}
    >
      {/* rotation-lock UI card */}
      <PanelCard x={196} y={1018} w={566} h={556} fill="#081625" stroke={locked ? C.teal : C.coral} />
      <TextLabel x={236} y={1074} text="ROTATION LOCK" size={30} color={C.cream} weight={850} anchor="start" letterSpacing={3} />
      <TextLabel x={236} y={1114} text="Keep the screen fixed in one orientation" size={22} color="#A9BDD2" weight={600} anchor="start" />
      {/* mini rotating phone */}
      <rect x={252} y={1160} width={180} height={286} rx="20" fill="#050B15" stroke="#31465E" strokeWidth="4" />
      <clipPath id="sb-s24-phone">
        <rect x="264" y="1172" width="156" height="262" rx="12" />
      </clipPath>
      <g clipPath="url(#sb-s24-phone)">
        <g transform={`rotate(${wobble * (locked ? 0.1 : 1.4)} 342 1303)`}>
          <svg x="264" y="1172" width="156" height="262" viewBox="0 0 300 560" preserveAspectRatio="xMidYMid slice">
            <rect width="300" height="560" fill="#122B60" />
            <path d="M 150 470 Q 150 250 150 150" stroke="#FFF3DE" strokeWidth="34" strokeLinecap="round" transform="rotate(24 150 300)" />
            <path d="M 150 430 L 104 490 L 196 490 Z" fill="#FF8A3D" transform="rotate(24 150 300)" />
            <path d="M 124 260 L 74 326 L 124 310 Z M 176 260 L 226 326 L 176 310 Z" fill="#FF6257" transform="rotate(24 150 300)" />
          </svg>
        </g>
      </g>
      <TextLabel x={342} y={1486} text={locked ? "UPRIGHT FIXED" : "ROTATING"} size={24} color={locked ? C.teal : C.coral} weight={800} letterSpacing={3} />
      {/* lock badge */}
      <OrientationLockBadge cx={640} cy={1276} locked={locked} frame={g} scale={1.55} />
      {/* toggle */}
      <rect x={486} y={1474} width={304} height={58} rx={29} fill={locked ? "#0E3B3A" : "#301A20"} stroke={locked ? C.teal : C.coral} strokeWidth="3" />
      <circle cx={lerp(516, 760, lock)} cy={1503} r="22" fill={locked ? C.teal : C.coral} />
      <TextLabel x={566} y={1462} text={locked ? "LOCKED" : "UNLOCKED"} size={22} color={locked ? C.teal : C.coral} weight={850} letterSpacing={4} />
      <StickHero
        x={872}
        y={1364}
        scale={1.02}
        torsoAngle={-5}
        headTilt={-3}
        frame={g}
        blinkSeed={8}
        accent={C.teal}
        face={{ expression: locked ? "happy" : "focused", lookX: -0.8, lookY: -0.25, sparkle: locked ? 0.7 : 0 }}
        leftHand={{ x: 668, y: 1248, bend: 1, grip: 0.45, point: 0.6 }}
        rightHand={{ x: 900, y: 1190, bend: -1, grip: 0.3 }}
        leftFoot={{ x: 906, y: 1596 }}
        rightFoot={{ x: 832, y: 1600 }}
      />
      <SceneChip text="SCENE 6 · SOLVING IT" accent={C.teal} />
      <TitleOverlay kicker="FIX ONE · ROTATION" title="Lock rotation" subtitle="Lock the phone's screen orientation." y={1770} titleSize={82} />
    </TestRoom>
  );
};

const smoothstep01 = (t: number): number => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};

export const Shot25: React.FC<ShotProps> = ({ p, g }) => {
  const rot = easeInOut(clamp((p - 0.06) / 0.62));
  const deg = 180 * rot;
  const projDeg = 180 - 180 * rot;
  const done = rot > 0.98;
  const arcR = 124;
  const phoneCx = 388;
  const phoneCy = 1284;
  const knob = polar(phoneCx, phoneCy, arcR, 150 - rot * 300);
  return (
    <TestRoom
      frame={g}
      curtain={1}
      lampOn={0.25}
      dim={0.58}
      showBeam
      beamOpacity={0.48}
      showSofa={false}
      projection={
        <WallProj
          id="s25"
          rocketT={0.46 + 0.1 * p}
          frame={g}
          rotationDeg={projDeg}
          blur={lerp(4, 0, rot)}
          brightness={lerp(0.82, 0.97, rot)}
          opacity={0.96}
          halo={1.1}
        />
      }
    >
      <PanelCard x={150} y={984} w={494} h={596} fill="#081625" stroke={done ? C.teal : C.amber} />
      <TextLabel x={182} y={1036} text="SCREEN ORIENTATION" size={24} color={C.cyan} weight={800} anchor="start" letterSpacing={2} />
      <OrientationLockBadge cx={606} cy={1036} locked frame={g} scale={0.62} />
      {/* big rotating phone */}
      <circle cx={phoneCx} cy={phoneCy} r={arcR + 64} fill="none" stroke="#22405A" strokeWidth="3" strokeDasharray="10 12" />
      <PhoneProp
        x={phoneCx - 94}
        y={phoneCy - 190}
        width={188}
        height={380}
        rotation={deg}
        rocketT={0.46 + 0.1 * p}
        frame={g}
        clipId="sb-ph-s25"
        glow={0.35}
      />
      {/* rotation arc + arrow */}
      <path d={arcPath(phoneCx, phoneCy, arcR, 150, -300 * Math.max(0.04, rot))} stroke={C.amber} strokeWidth="8" fill="none" strokeLinecap="round" />
      <g transform={`translate(${knob.x} ${knob.y})`}>
        <circle r="18" fill={C.amber} stroke="#06111C" strokeWidth="4" />
        <path d="M -7 0 l 12 0 m -6 -6 l 6 6 l -6 6" stroke="#06111C" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" transform={`rotate(${150 - rot * 300 + 90})`} />
      </g>
      <TextLabel x={phoneCx} y={1542} text={`${Math.round(deg)}°`} size={44} color={C.cream} weight={900} font={DISPLAY_FONT} />
      <StickHero
        x={862}
        y={1372}
        scale={1.02}
        torsoAngle={-6}
        headTilt={-2}
        frame={g}
        blinkSeed={9}
        accent={C.teal}
        face={{ expression: "focused", lookX: -0.85, lookY: -0.15, sparkle: done ? 0.6 : 0 }}
        leftHand={{ x: 606, y: 1270, bend: 1, grip: 0.55, angle: 170 }}
        rightHand={{ x: 640, y: 1360, bend: -1, grip: 0.45, angle: 190 }}
        leftFoot={{ x: 898, y: 1604 }}
        rightFoot={{ x: 824, y: 1608 }}
      />
      <SceneChip text="SCENE 6 · SOLVING IT" accent={C.teal} />
      <PillLabel x={850} y={848} text={done ? "UPRIGHT!" : "ROTATING…"} accent={done ? C.teal : C.amber} width={280} size={34} />
      <Sparkles cx={430} cy={440} rx={210} ry={360} appear={clamp((rot - 0.86) / 0.14)} count={10} seed={25} frame={g} />
      <TitleOverlay kicker="FIX TWO · ROTATE 180°" title="Rotate the phone" subtitle="Turn the phone; the projection flips upright." y={1770} titleSize={74} />
    </TestRoom>
  );
};

export const Shot26: React.FC<ShotProps> = ({ p, g }) => {
  const focus = smoothstep01(clamp((p - 0.08) / 0.48));
  const knob = 0.1 + 0.9 * focus;
  const done = focus > 0.95;
  return (
    <TestRoom
      frame={g}
      curtain={1}
      lampOn={0.32}
      dim={0.56}
      showBeam
      beamOpacity={0.52}
      showSofa={false}
      projection={<WallProj id="s26" rocketT={0.6 + 0.12 * p} frame={g} rotationDeg={0} blur={lerp(6, 0, focus)} brightness={lerp(0.84, 1, focus)} opacity={0.98} halo={1.25} />}
    >
      {/* focus slider HUD */}
      <PanelCard x={528} y={806} w={486} h={214} fill="#071322" stroke={done ? C.teal : "#3B6180"} />
      <TextLabel x={562} y={860} text="FOCUS ADJUST" size={26} color={C.cyan} weight={800} anchor="start" letterSpacing={3} />
      <rect x="578" y="936" width="388" height="16" rx="8" fill="#12253A" stroke="#2B4A66" strokeWidth="2" />
      <rect x="578" y="936" width={Math.max(8, 388 * knob)} height="16" rx="8" fill={done ? C.teal : C.amber} opacity="0.75" />
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <path key={t} d={`M ${578 + 388 * t} 926 V 962`} stroke="#5D86A6" strokeWidth="3" opacity="0.7" />
      ))}
      <circle cx={578 + 388 * knob} cy="944" r="23" fill={done ? C.teal : C.amber} stroke="#06111C" strokeWidth="5" />
      <g opacity={clamp((focus - 0.7) / 0.2)}>
        <circle cx="966" cy="858" r="22" fill={C.teal} stroke="#06111C" strokeWidth="4" />
        <path d="M 956 858 l 7 8 l 13 -16" stroke="#06111C" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <PillLabel x={320} y={880} text={done ? "SHARP & UPRIGHT" : "FOCUSING…"} accent={done ? C.teal : C.amber} width={340} size={32} opacity={0.96} />
      <StickHero
        x={822}
        y={1372}
        scale={1.02}
        torsoAngle={-2}
        headTilt={4}
        frame={g}
        blinkSeed={10}
        accent={C.teal}
        face={{ expression: done ? "proud" : "focused", lookX: -0.45, lookY: -0.55, sparkle: done ? 0.9 : 0.2 }}
        leftHand={{ x: 664, y: 1208, bend: 1, grip: 0.35, point: 0.8, angle: 172 }}
        rightHand={{ x: 906, y: 1272, bend: -1, grip: 0.6, angle: -30 }}
        leftFoot={{ x: 862, y: 1604 }}
        rightFoot={{ x: 788, y: 1608 }}
      />
      <SceneChip text="SCENE 6 · SOLVING IT" accent={C.teal} />
      <Sparkles cx={430} cy={440} rx={220} ry={360} appear={clamp((focus - 0.8) / 0.2)} count={12} seed={26} frame={g} />
      <TitleOverlay kicker="FIX THREE · FOCUS" title="Sharp and upright" subtitle="Adjust the holder until crisp." y={1770} titleSize={78} />
    </TestRoom>
  );
};

/* ---------------------------------- SCENE 7 --------------------------------- */

export const Shot27: React.FC<ShotProps> = ({ f, p, g }) => {
  const rocketT = 0.32 + 0.62 * easeInOut(p);
  const hop = Math.abs(Math.sin(f * 0.22)) * 10 * (0.4 + 0.6 * p);
  return (
    <Cam scale={1 + 0.02 * easeOut(p)}>
      <LivingRoom curtain={1} lampOn={0.85} dim={0.14} frame={g} showWhiteWall />
      <WallProjection
        cx={430}
        cy={436}
        width={372}
        height={662}
        rocketT={rocketT}
        frame={g}
        inverted={false}
        rotationDeg={0}
        blur={0}
        opacity={0.99}
        brightness={1}
        halo={1.3}
        filterId="s27-wall"
      />
      <polygon points="252,948 254,120 606,120 606,752 252,752" fill="url(#sb-beam)" opacity="0.5" />
      {/* sofa */}
      <g transform="translate(382 1128) scale(0.8)">
        <ellipse cx="444" cy="570" rx="440" ry="42" fill="url(#sb-floor-shadow)" />
        <path d="M 82 500 L 68 556 M 792 500 L 810 556" stroke="#2A1B19" strokeWidth="18" strokeLinecap="round" />
        <rect x="36" y="0" width="816" height="320" rx="72" fill="url(#sb-sofa)" stroke="#12333B" strokeWidth="8" />
        <path d="M 408 24 V 300" stroke="#12333B" strokeWidth="6" opacity="0.55" />
        <rect x="74" y="28" width="332" height="256" rx="56" fill="url(#sb-cushion)" />
        <rect x="482" y="28" width="332" height="256" rx="56" fill="url(#sb-cushion)" />
        <rect x="6" y="244" width="136" height="286" rx="62" fill="#236069" stroke="#12333B" strokeWidth="8" />
        <rect x="746" y="244" width="136" height="286" rx="62" fill="#236069" stroke="#12333B" strokeWidth="8" />
        <rect x="98" y="332" width="654" height="210" rx="48" fill="url(#sb-sofa-seat)" stroke="#12333B" strokeWidth="8" />
        <path d="M 425 352 V 522" stroke="#12333B" strokeWidth="6" opacity="0.5" />
        <rect x="126" y="350" width="280" height="166" rx="36" fill="url(#sb-cushion)" />
        <rect x="446" y="350" width="280" height="166" rx="36" fill="url(#sb-cushion)" />
        <g transform="translate(648 256) rotate(13)">
          <rect x="-48" y="-46" width="96" height="92" rx="22" fill={C.coral} stroke="#5F2228" strokeWidth="6" />
        </g>
      </g>
      {/* projector on a small foreground table */}
      <g opacity={0.98}>
        <ellipse cx="150" cy="1658" rx="118" ry="20" fill="#050810" opacity="0.4" />
        <rect x="58" y="1510" width="196" height="20" rx="8" fill="#9A5F3A" stroke="#3A2118" strokeWidth="5" />
        <path d="M 78 1530 V 1648 M 232 1530 V 1648" stroke="#2B1A16" strokeWidth="14" strokeLinecap="round" />
        <ProjectorSmall />
      </g>
      <PopcornBowl x={824} y={1312} scale={0.84} tilt={4} frame={g} />
      {/* popcorn bursts loop */}
      {[10, 17, 24, 31, 38, 45].map((start, i) => (
        <PopcornBurst
          key={start}
          x={808 + (i % 2) * 26}
          y={1266}
          frame={f}
          startFrame={start}
          count={16 + (i % 3) * 4}
          power={0.62 + (i % 3) * 0.07}
          seed={7 + i * 3}
        />
      ))}
      {/* hero jumping with excitement */}
      <StickHero
        x={236}
        y={1368 - hop}
        scale={1.04}
        torsoAngle={smoothstep01(clamp(p * 1.5)) * 4}
        headTilt={-6}
        frame={g}
        blinkSeed={11}
        accent={C.teal}
        face={{ expression: "excited", lookX: 0.45, lookY: -0.7, mouthOpen: 0.75, sparkle: 1 }}
        leftHand={{ x: 152, y: 1012 - hop, bend: 1, grip: 0.2, angle: -110 }}
        rightHand={{ x: 322, y: 1006 - hop, bend: -1, grip: 0.2, angle: -70 }}
        leftFoot={{ x: 196, y: 1564 - hop }}
        rightFoot={{ x: 282, y: 1558 - hop }}
      />
      <SceneChip text="SCENE 7 · LAUNCH NIGHT" accent={C.gold} />
      <TitleOverlay kicker="LAUNCH NIGHT" title="Popcorn flies!" subtitle="Popcorn flies as the rocket lifts off." y={1748} titleSize={82} />
    </Cam>
  );
};

const ProjectorSmall: React.FC = () => (
  <g transform="translate(156 1512) scale(0.5)">
    <path d="M -122 -150 L -98 -178 H 142 L 120 -150 Z" fill="#D9A369" stroke="#6F4427" strokeWidth="6" strokeLinejoin="round" />
    <path d="M 120 -150 L 142 -178 L 142 -28 L 120 0 Z" fill="#9A653D" stroke="#6F4427" strokeWidth="6" strokeLinejoin="round" />
    <rect x="-122" y="-150" width="242" height="150" rx="10" fill="url(#sb-card)" stroke="#6F4427" strokeWidth="7" />
    <rect x="-122" y="-150" width="242" height="150" rx="10" fill="url(#sb-card-grain)" opacity="0.7" />
    <circle cx="-66" cy="-84" r="38" fill="#161A21" stroke="#080B10" strokeWidth="6" />
    <circle cx="-66" cy="-84" r="30" fill="url(#sb-lens)" stroke="#CFF7FF" strokeWidth="3" />
    <circle cx="-66" cy="-84" r="52" fill="#7FDFFF" opacity="0.2" />
  </g>
);

export const Shot28: React.FC<ShotProps> = ({ p, g }) => {
  const settle = easeOutBack(clamp((p - 0.05) / 0.35));
  const rocketT = 0.6 + 0.16 * easeInOut(p);
  return (
    <Cam scale={1 + 0.025 * easeOut(p)}>
      <LivingRoom curtain={1} lampOn={0.9} dim={0.08} frame={g} showWhiteWall />
      <WallProjection
        cx={430}
        cy={430}
        width={392}
        height={698}
        rocketT={rocketT}
        frame={g}
        inverted={false}
        rotationDeg={0}
        blur={0}
        opacity={1}
        brightness={1}
        halo={1.35}
        filterId="s28-wall"
      />
      <polygon points="706,1640 770,1640 610,120 250,120 250,756" fill="url(#sb-beam)" opacity={0.32} />
      {/* sofa right */}
      <g transform="translate(584 1244) scale(0.66)">
        <ellipse cx="444" cy="570" rx="440" ry="42" fill="url(#sb-floor-shadow)" />
        <path d="M 82 500 L 68 556 M 792 500 L 810 556" stroke="#2A1B19" strokeWidth="18" strokeLinecap="round" />
        <rect x="36" y="0" width="816" height="320" rx="72" fill="url(#sb-sofa)" stroke="#12333B" strokeWidth="8" />
        <path d="M 408 24 V 300" stroke="#12333B" strokeWidth="6" opacity="0.55" />
        <rect x="74" y="28" width="332" height="256" rx="56" fill="url(#sb-cushion)" />
        <rect x="482" y="28" width="332" height="256" rx="56" fill="url(#sb-cushion)" />
        <rect x="6" y="244" width="136" height="286" rx="62" fill="#236069" stroke="#12333B" strokeWidth="8" />
        <rect x="746" y="244" width="136" height="286" rx="62" fill="#236069" stroke="#12333B" strokeWidth="8" />
        <rect x="98" y="332" width="654" height="210" rx="48" fill="url(#sb-sofa-seat)" stroke="#12333B" strokeWidth="8" />
        <path d="M 425 352 V 522" stroke="#12333B" strokeWidth="6" opacity="0.5" />
        <rect x="126" y="350" width="280" height="166" rx="36" fill="url(#sb-cushion)" />
        <rect x="446" y="350" width="280" height="166" rx="36" fill="url(#sb-cushion)" />
        <g transform="translate(648 256) rotate(13)">
          <rect x="-48" y="-46" width="96" height="92" rx="22" fill={C.coral} stroke="#5F2228" strokeWidth="6" />
        </g>
      </g>
      {/* projector on table left */}
      <g>
        <ellipse cx="148" cy="1648" rx="126" ry="22" fill="#050810" opacity="0.42" />
        <rect x="48" y="1496" width="212" height="22" rx="8" fill="#9A5F3A" stroke="#3A2118" strokeWidth="5" />
        <path d="M 70 1518 V 1642 M 238 1518 V 1642" stroke="#2B1A16" strokeWidth="15" strokeLinecap="round" />
        <ProjectorSmall />
      </g>
      <StickHero
        x={238 + (1 - settle) * 18}
        y={1384}
        scale={1.1}
        torsoAngle={-3}
        headTilt={-5}
        frame={g}
        blinkSeed={12}
        accent={C.teal}
        face={{ expression: "proud", lookX: 0.55, lookY: -0.6, sparkle: 0.9, blush: 0.4 }}
        rightHand={{ x: 424, y: 916 - 12 * settle, bend: -1, grip: 0.25, point: 0.9, angle: -52 }}
        leftHand={{ x: 140, y: 1338, bend: 1, grip: 0.55, angle: 30 }}
        leftFoot={{ x: 200, y: 1652 }}
        rightFoot={{ x: 286, y: 1648 }}
      />
      <Sparkles cx={470} cy={1330} rx={230} ry={70} appear={clamp((p - 0.18) / 0.3)} count={12} seed={28} frame={g} />
      {/* final title lockup */}
      <rect x="0" y="1438" width="1080" height="482" fill="url(#sb-bottom-scrim)" opacity="0.96" />
      <rect x="0" y="1474" width="1080" height="446" fill="#050A12" opacity="0.76" />
      <TextLabel x={540} y={1500} text="TURN YOUR PHONE INTO A PROJECTOR" size={27} color={C.amber} weight={800} letterSpacing={5} />
      <path d="M 300 1524 H 780" stroke={C.amber} strokeWidth="3" opacity="0.55" />
      <TextLabel
        x={540}
        y={1618}
        text="DIY PROJECTOR"
        size={104}
        color={C.gold}
        weight={900}
        font={DISPLAY_FONT}
        letterSpacing={4}
        stroke="#050A12"
        strokeWidth={10}
      />
      <TextLabel x={540} y={1694} text="One lens. One box. One phone." size={44} color={C.cream} weight={700} />
      <g opacity={0.95}>
        <PillLabel x={540} y={1802} text="BUILD IT TONIGHT" accent={C.teal} width={420} size={32} />
      </g>
    </Cam>
  );
};
