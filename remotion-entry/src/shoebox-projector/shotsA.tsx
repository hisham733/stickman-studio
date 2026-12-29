import React from "react";
import type { ShotProps } from "./shotKit";
import { ItemTag, SceneChip } from "./shotKit";
import {
  C,
  clamp,
  DISPLAY_FONT,
  easeInOut,
  easeOut,
  easeOutBack,
  lerp,
  polar,
  seeded,
  settleBounce,
} from "./theme";
import { OverheadHand, StickHero } from "./rig";
import {
  CaptionBar,
  IdeaBulb,
  LivingRoom,
  PhoneProp,
  PillLabel,
  PopcornBowl,
  TextLabel,
  TitleOverlay,
} from "./room";
import {
  CardboardSheet,
  LooseLens,
  Magnifier,
  Pencil,
  PhoneStand,
  ProjectorExterior,
  Scissors,
  TapeRoll,
  WorkbenchShadow,
  WorkshopBg,
} from "./workshop";
import { arcPath, Cam, ImpactRing, Sparkles } from "./film";

const SoftTitle: React.FC<{
  readonly kicker: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly y?: number;
  readonly titleSize?: number;
}> = ({ kicker, title, subtitle, y = 1730, titleSize = 74 }) => (
  <TitleOverlay kicker={kicker} title={title} subtitle={subtitle} y={y} titleSize={titleSize} />
);

const RocketPhone: React.FC<{ readonly rocketT: number; readonly frame: number }> = ({ rocketT, frame }) => (
  <g>
    <PhoneProp
      x={256}
      y={356}
      width={336}
      height={664}
      rotation={-5}
      rocketT={rocketT}
      frame={frame}
      clipId="sb-ph-s1"
    />
    <rect x="244" y="336" width="360" height="712" rx="56" fill="none" stroke="#FFD27D" strokeWidth="3" opacity="0.28" />
  </g>
);

/* ---------------------------------- SCENE 1 --------------------------------- */

export const Shot01: React.FC<ShotProps> = ({ f, p, g }) => {
  const rocketT = 0.16 + 0.36 * easeOut(clamp(p * 1.1));
  return (
    <Cam scale={1 + 0.025 * easeOut(p)}>
      <LivingRoom curtain={0.05} lampOn={1} dim={0} frame={g} showWhiteWall={false} />
      {/* sofa */}
      <g transform="translate(20 1168) scale(0.92)">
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
          <path d="M -24 -12 Q 0 14 24 -12" stroke="#FFE8CF" strokeWidth="6" fill="none" strokeLinecap="round" />
        </g>
      </g>
      <PopcornBowl x={760} y={1310} scale={0.75} tilt={-4} frame={g} />
      <RocketPhone rocketT={rocketT} frame={g} />
      {/* warm screen light */}
      <ellipse cx="424" cy="760" rx="300" ry="360" fill="#6FDDFF" opacity="0.1" />
      <StickHero
        x={772}
        y={1398}
        scale={1.08}
        torsoAngle={-4}
        headTilt={-5}
        frame={g}
        blinkSeed={2}
        accent={C.teal}
        face={{ expression: "excited", lookX: -0.8, lookY: -0.45, mouthOpen: 0.5, sparkle: 0.8 }}
        rightHand={{ x: 618, y: 1030, bend: 1, grip: 0.35, angle: -20 }}
        leftHand={{ x: 850, y: 1320, bend: -1, grip: 0.3 }}
        rightFoot={{ x: 808, y: 1618 }}
        leftFoot={{ x: 726, y: 1622 }}
      />
      <SceneChip text="SCENE 1 · THE PROBLEM" />
      <SoftTitle kicker="MOVIE NIGHT" title="A tiny screen" subtitle="One phone. One rocket." />
    </Cam>
  );
};

export const Shot02: React.FC<ShotProps> = ({ f, p, g }) => {
  const rocketT = 0.24 + 0.14 * easeInOut(p);
  const squint = clamp(p * 1.4);
  return (
    <Cam scale={1 + 0.035 * easeOut(p)} cx={500} cy={820}>
      <LivingRoom curtain={0.1} lampOn={1} dim={0.22} frame={g} showWhiteWall={false} />
      <ellipse cx="405" cy="680" rx="380" ry="480" fill="#72DDFF" opacity="0.12" />
      <PhoneProp
        x={150}
        y={252}
        width={492}
        height={884}
        rotation={-3}
        rocketT={rocketT}
        frame={g}
        clipId="sb-ph-s2"
        glow={0.5}
      />
      {/* focus reticle */}
      <g opacity={0.75}>
        <circle cx="405" cy="690" r="250" fill="none" stroke={C.cyan} strokeWidth="4" strokeDasharray="12 14" />
        <path d="M 405 410 V 462 M 405 918 V 970 M 125 690 H 177 M 633 690 H 685" stroke={C.cyan} strokeWidth="6" strokeLinecap="round" />
        <path d="M 405 690 L 445 660 M 405 690 L 365 660 M 405 690 L 405 640" stroke={C.gold} strokeWidth="4" />
      </g>
      <StickHero
        x={838}
        y={1420}
        scale={1.12}
        torsoAngle={-9}
        headTilt={-12}
        frame={g}
        blinkSeed={4}
        accent={C.teal}
        face={{ expression: "squint", lookX: -0.9, lookY: -0.25, sweat: 0.35 + 0.3 * squint }}
        leftHand={{ x: 688, y: 760, bend: 1, grip: 0.2, point: 0.6 }}
        rightHand={{ x: 700, y: 1010, bend: 1, grip: 0.55, angle: 150 }}
        rightFoot={{ x: 874, y: 1652 }}
        leftFoot={{ x: 790, y: 1656 }}
      />
      <PillLabel x={540} y={1232} text="TOO SMALL?" sub="screen = 6 inches" accent={C.coral} opacity={clamp(p * 3)} width={360} />
      <SoftTitle kicker="THE PROBLEM" title="Closer. Still tiny." subtitle="Squint... still a tiny screen." y={1740} titleSize={76} />
    </Cam>
  );
};

export const Shot03: React.FC<ShotProps> = ({ f, p, g }) => {
  const bulb = clamp((p - 0.1) / 0.28);
  const sketch = clamp((p - 0.2) / 0.5);
  return (
    <Cam scale={1 + 0.02 * easeOut(p)}>
      <LivingRoom curtain={0.05} lampOn={1} dim={0.08} frame={g} showWhiteWall={false} />
      {/* idea board */}
      <g>
        <rect x="330" y="248" width="664" height="698" rx="24" fill="#060B12" opacity="0.45" transform="translate(10 14)" />
        <rect x="330" y="248" width="664" height="698" rx="24" fill="#F8EFD9" stroke="#C7B08F" strokeWidth="7" />
        <rect x="352" y="270" width="620" height="654" rx="14" fill="none" stroke="#D8C4A4" strokeWidth="3" strokeDasharray="8 10" />
        <TextLabel x={662} y={362} text="Can a phone" size={66} color="#14233A" weight={900} font={DISPLAY_FONT} />
        <TextLabel x={662} y={446} text="become a" size={62} color="#14233A" weight={900} font={DISPLAY_FONT} />
        <TextLabel x={662} y={530} text="projector?" size={68} color="#C0502B" weight={900} font={DISPLAY_FONT} />
        {/* marker sketch: phone -> lens -> wall */}
        <g opacity={0.94}>
          <rect x="398" y="638" width="70" height="128" rx="12" fill="#12233B" stroke="#0B1626" strokeWidth="5" />
          <path d="M 414 668 Q 444 700 432 742" stroke="#5BD8FF" strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M 470 702 H 548" stroke="#1E3450" strokeWidth="5" strokeDasharray={sketch > 0.3 ? "0" : "9 8"} />
          <path d={`M 548 702 l -18 -10 v 20 Z`} fill="#1E3450" />
          <ellipse cx="610" cy="702" rx="24" ry="58" fill="#9FE3F5" stroke="#1E6E93" strokeWidth="5" opacity={clamp(sketch * 2)} />
          <path d="M 640 702 H 792" stroke="#1E3450" strokeWidth="5" strokeDasharray={sketch > 0.55 ? "0" : "9 8"} />
          <path d="M 792 702 l -18 -10 v 20 Z" fill="#1E3450" />
          <rect x="846" y="612" width="44" height="180" rx="8" fill="#E9D8BC" stroke="#3B4658" strokeWidth="5" opacity={clamp((sketch - 0.45) * 2.5)} />
          <path d="M 850 648 Q 868 630 886 648 Q 868 692 850 648 Z" fill="#FF7A3D" opacity={clamp((sketch - 0.62) * 3)} />
          <TextLabel x={433} y={796} text="PHONE" size={22} color="#2E425C" weight={800} letterSpacing={2} />
          <TextLabel x={610} y={796} text="LENS" size={22} color="#1E6E93" weight={800} letterSpacing={2} />
          <TextLabel x={868} y={830} text="WALL" size={22} color="#2E425C" weight={800} letterSpacing={2} />
          {sketch > 0.7 ? (
            <path d="M 640 660 L 780 570 L 640 600 Z" fill="#FFD27D" opacity={0.22} />
          ) : null}
        </g>
        {/* tape corners */}
        <rect x="318" y="238" width="76" height="24" rx="4" fill="#E9B77A" opacity="0.9" transform="rotate(-20 356 250)" />
        <rect x="930" y="238" width="76" height="24" rx="4" fill="#E9B77A" opacity="0.9" transform="rotate(20 968 250)" />
      </g>
      {/* hero + bulb */}
      <IdeaBulb x={196} y={770} scale={0.8 + 0.25 * easeOutBack(bulb)} glow={bulb} rays={clamp((p - 0.23) / 0.2)} />
      <StickHero
        x={208}
        y={1346}
        scale={1.06}
        torsoAngle={5}
        headTilt={10}
        frame={g}
        blinkSeed={1}
        accent={C.teal}
        face={{ expression: p > 0.35 ? "surprised" : "curious", lookX: 0.8, lookY: -0.65, sparkle: bulb }}
        rightHand={{ x: 420, y: 840, bend: -1, grip: 0.2, point: 0.9, angle: -30 }}
        leftHand={{ x: 130, y: 1370, bend: 1, grip: 0.35 }}
        rightFoot={{ x: 250, y: 1582 }}
        leftFoot={{ x: 168, y: 1588 }}
      />
      <CaptionBar text="Can a phone become a projector?" y={1790} accent={C.amber} size={44} />
    </Cam>
  );
};

/* ---------------------------------- SCENE 2 --------------------------------- */

const Shoebox: React.FC<{
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly rotation: number;
  readonly label?: string;
}> = ({ x, y, scale, rotation, label = "SHOEBOX" }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotation}) scale(${scale})`}>
    {/* top face */}
    <path d="M -230 -208 L -196 -250 H 214 L 180 -208 Z" fill="#E2B27A" stroke="#6B4327" strokeWidth="8" strokeLinejoin="round" />
    <path d="M -196 -250 L 214 -250" stroke="#F8D9AB" strokeWidth="4" opacity="0.6" />
    {/* side face */}
    <path d="M 230 -208 L 266 -250 L 266 -22 L 230 16 Z" fill="#9C6536" stroke="#6B4327" strokeWidth="8" strokeLinejoin="round" />
    {/* front face */}
    <rect x="-230" y="-208" width="460" height="224" rx="14" fill="url(#sb-card)" stroke="#6B4327" strokeWidth="10" />
    <rect x="-230" y="-208" width="460" height="224" rx="14" fill="url(#sb-card-grain)" opacity="0.85" />
    <path d="M -208 -186 Q 0 -200 208 -186" stroke="#F8D9AB" strokeWidth="5" fill="none" opacity="0.55" />
    <path d="M -206 6 Q 0 20 206 4" stroke="#6B4327" strokeWidth="5" fill="none" opacity="0.5" />
    {/* printed label */}
    <rect x="-122" y="-140" width="244" height="94" rx="12" fill="#F5E7D0" opacity="0.9" stroke="#8D5D39" strokeWidth="3" />
    <TextLabel x={0} y={-96} text={label} size={42} color="#4F3220" weight={900} letterSpacing={4} font={DISPLAY_FONT} />
    <TextLabel x={0} y={-64} text="THIS SIDE UP" size={18} color="#8A5A36" weight={800} letterSpacing={3} />
    <path d="M 88 -132 v 22 m 0 0 l -10 -10 m 10 10 l 10 -10" stroke="#C0502B" strokeWidth="4" fill="none" strokeLinecap="round" />
    {/* tape strip */}
    <rect x="-6" y="-210" width="42" height="228" fill="#D9B27C" opacity="0.38" />
    <path d="M 114 -164 h 42 M 114 -150 h 36" stroke="#7B4F2C" strokeWidth="4" opacity="0.6" />
  </g>
);

export const Shot04: React.FC<ShotProps> = ({ f, p, g }) => {
  const drop = easeInOut(clamp((p - 0.04) / 0.34));
  const fall = Math.pow(clamp(p / 0.42), 2.1);
  const settled = p > 0.42;
  const bounce = settled ? settleBounce(clamp((p - 0.42) / 0.4), 15, 2) : 0;
  const boxY = lerp(-190, 1108, fall) - bounce;
  const rot = lerp(-12, 0, drop) + Math.sin(clamp((p - 0.42) / 0.4) * Math.PI * 3) * 2.4 * (settled ? 1 - clamp((p - 0.42) / 0.4) : 0);
  const dust = clamp((p - 0.42) / 0.35);
  return (
    <g>
      <WorkshopBg frame={g} />
      <WorkbenchShadow cx={540} cy={1162} rx={270} ry={26} opacity={0.45} />
      {/* motion streaks */}
      {!settled ? (
        <g opacity={0.35}>
          {[-120, 0, 120].map((dx) => (
            <path key={dx} d={`M ${540 + dx} ${boxY - 360} V ${boxY - 250}`} stroke="#FFE8B0" strokeWidth="5" strokeLinecap="round" />
          ))}
        </g>
      ) : null}
      <Shoebox x={540} y={boxY} scale={1} rotation={rot} />
      {/* dust puffs */}
      {settled
        ? Array.from({ length: 10 }, (_, i) => {
            const side = i % 2 === 0 ? -1 : 1;
            const u = clamp(dust * 1.4 - (i % 5) * 0.08);
            if (u <= 0) return null;
            const px = 540 + side * (255 + u * (60 + seeded(i + 5) * 90));
            const py = 1120 - u * (20 + seeded(i + 9) * 40);
            return <circle key={i} cx={px} cy={py} r={(16 + seeded(i + 3) * 16) * (1 - u * 0.5)} fill="#F3DFC2" opacity={0.32 * (1 - u)} />;
          })
        : null}
      <StickHero
        x={236}
        y={1214}
        scale={0.98}
        torsoAngle={-3}
        headTilt={5}
        frame={g}
        blinkSeed={3}
        accent={C.amber}
        showLegs={false}
        shadow={false}
        face={{ expression: settled ? "curious" : "surprised", lookX: 0.85, lookY: 0.25, mouthOpen: settled ? 0.2 : 0.7 }}
        rightHand={{ x: 352, y: settled ? 942 : 980, bend: -1, grip: 0.4 }}
        leftHand={{ x: 150, y: 1110, bend: 1, grip: 0.25 }}
      />
      <SceneChip text="SCENE 2 · THE WORKSHOP" />
      <PillLabel x={540} y={430} text="A cardboard shoebox" sub="lands on the bench" accent={C.amber} opacity={clamp(p * 3)} width={470} />
      <SoftTitle kicker="THE WORKSHOP" title="The shoebox" subtitle="A cardboard shoebox lands on the bench." y={1740} titleSize={80} />
    </g>
  );
};

export const Shot05: React.FC<ShotProps> = ({ f, p, g }) => {
  const item = (i: number) => {
    const k = clamp((p - 0.04 - i * 0.055) / 0.5);
    const dropY = -(1 - easeOut(k)) * 330;
    const bounce = k >= 1 ? settleBounce(clamp((p - 0.6 - i * 0.02) / 0.35), 10, 2) : 0;
    return { y: dropY - bounce, k };
  };
  const items = [0, 1, 2, 3, 4].map(item);
  const allLabels = clamp((p - 0.5) / 0.25);
  return (
    <g>
      <WorkshopBg frame={g} />
      <WorkbenchShadow cx={170} cy={1168} rx={104} ry={16} opacity={0.35} />
      <WorkbenchShadow cx={372} cy={1162} rx={96} ry={16} opacity={0.35} />
      <WorkbenchShadow cx={552} cy={1168} rx={92} ry={16} opacity={0.3} />
      <WorkbenchShadow cx={748} cy={1158} rx={120} ry={14} opacity={0.3} />
      <WorkbenchShadow cx={896} cy={1168} rx={104} ry={16} opacity={0.32} />
      {/* lens in magnifier */}
      <g transform={`translate(0 ${items[0].y})`}>
        <Magnifier cx={166} cy={1004} radius={78} rotation={-24} scale={1.08} />
      </g>
      {/* phone */}
      <g transform={`translate(0 ${items[1].y})`}>
        <PhoneProp x={296} y={852} width={164} height={318} rotation={-9} rocketT={0.4} frame={g} clipId="sb-ph-s5" />
      </g>
      {/* tape */}
      <g transform={`translate(0 ${items[2].y})`}>
        <TapeRoll cx={550} cy={1034} scale={1.05} rotation={-10} />
      </g>
      {/* pencil */}
      <g transform={`translate(0 ${items[3].y})`}>
        <Pencil tipX={650} tipY={1094} angle={-14} length={220} scale={1.05} />
      </g>
      {/* scissors */}
      <g transform={`translate(0 ${items[4].y})`}>
        <Scissors pivotX={808} pivotY={1040} angle={-17} open={0.2} scale={0.92} />
      </g>
      {/* labels */}
      <g opacity={allLabels}>
        <ItemTag cx={166} y={1216} text="convex lens" />
        <ItemTag cx={374} y={1216} text="phone" />
        <ItemTag cx={550} y={1216} text="tape" />
        <ItemTag cx={744} y={1216} text="pencil" />
        <ItemTag cx={898} y={1216} text="scissors" />
      </g>
      <SceneChip text="SCENE 2 · THE MATERIALS" accent={C.teal} />
      <Sparkles cx={540} cy={1000} rx={440} ry={220} appear={clamp((p - 0.58) / 0.25)} count={9} seed={11} frame={g} />
      <SoftTitle kicker="THE MATERIALS" title="Everything you need" subtitle="Lens, phone, tape, pencil and scissors." y={1740} titleSize={72} />
    </g>
  );
};

export const Shot06: React.FC<ShotProps> = ({ f, p, g }) => {
  const hands = easeOut(clamp((p - 0.05) / 0.35));
  const labels = clamp((p - 0.42) / 0.25);
  const press = 1 - 0.04 * Math.sin(clamp((p - 0.5) / 0.3) * Math.PI);
  return (
    <g>
      {/* cutting mat */}
      <rect x="0" y="0" width="1080" height="1920" fill="#143A3C" />
      <rect x="0" y="0" width="1080" height="1920" fill="url(#sb-grid)" opacity="0.4" />
      <rect x="34" y="34" width="1012" height="1852" rx="26" fill="none" stroke="#3B7A78" strokeWidth="4" opacity="0.7" />
      <rect x="64" y="64" width="952" height="1792" rx="18" fill="none" stroke="#FFD27D" strokeWidth="2.5" strokeDasharray="26 14" opacity="0.32" />
      {Array.from({ length: 18 }, (_, i) => (
        <g key={i} opacity="0.35">
          <path d={`M 64 ${160 + i * 100} H 100`} stroke="#FFE8B0" strokeWidth="3" />
          <TextLabel x={54} y={168 + i * 100} text={String(i * 5)} size={18} color="#FFE8B0" weight={700} anchor="end" />
        </g>
      ))}
      {/* ruler */}
      <g transform="translate(80 1780) rotate(-2)">
        <rect x="0" y="0" width="920" height="52" rx="8" fill="#E9C686" stroke="#6F4427" strokeWidth="5" />
        {Array.from({ length: 37 }, (_, i) => (
          <path key={i} d={`M ${16 + i * 24} 0 v ${i % 5 === 0 ? 26 : 14}`} stroke="#5C3A22" strokeWidth="3" />
        ))}
      </g>

      {/* cardboard net (top-down) */}
      <g transform={`translate(540 950) scale(${press}) translate(-540 -950)`} opacity={clamp(p * 4)}>
        {/* shadow under net */}
        <path d="M 380 680 H 700 V 760 H 870 V 1040 H 700 V 1130 H 380 V 1040 H 210 V 760 H 380 Z" fill="#061415" opacity="0.35" transform="translate(12 16)" />
        {/* cardboard panels */}
        <rect x="382" y="760" width="316" height="280" fill="url(#sb-card)" stroke="#6B4327" strokeWidth="7" />
        <rect x="382" y="656" width="316" height="104" fill="#D8A269" stroke="#6B4327" strokeWidth="7" />
        <rect x="382" y="1040" width="316" height="92" fill="#D8A269" stroke="#6B4327" strokeWidth="7" />
        <rect x="232" y="760" width="150" height="280" fill="#D3A066" stroke="#6B4327" strokeWidth="7" />
        <rect x="698" y="760" width="170" height="280" fill="#D3A066" stroke="#6B4327" strokeWidth="7" />
        {/* side tabs */}
        <rect x="232" y="682" width="120" height="78" rx="10" fill="#E0AE74" stroke="#6B4327" strokeWidth="6" />
        <rect x="232" y="1040" width="120" height="64" rx="10" fill="#E0AE74" stroke="#6B4327" strokeWidth="6" />
        <rect x="728" y="682" width="100" height="78" rx="10" fill="#E0AE74" stroke="#6B4327" strokeWidth="6" />
        <rect x="728" y="1040" width="100" height="64" rx="10" fill="#E0AE74" stroke="#6B4327" strokeWidth="6" />
        {/* grain + graphics */}
        <rect x="382" y="760" width="316" height="280" fill="url(#sb-card-grain)" opacity="0.8" />
        <path d="M 382 760 H 698 M 382 1040 H 698 M 382 760 V 1040" fill="none" stroke="#3F2618" strokeWidth="5" strokeDasharray="14 10" />
        <path d="M 232 760 H 382 M 232 1040 H 382 M 698 760 H 868 M 698 1040 H 868 M 382 656 H 698 M 382 1132 H 698" fill="none" stroke="#3F2618" strokeWidth="5" strokeDasharray="14 10" />
        {/* printed labels */}
        <TextLabel x={540} y={880} text="FRONT" size={40} color="#5C3A22" weight={900} letterSpacing={6} font={DISPLAY_FONT} />
        <TextLabel x={540} y={924} text="cut lens hole here" size={24} color="#6E4A2E" weight={700} />
        <circle cx="540" cy="962" r="0" fill="none" />
        <TextLabel x={540} y={720} text="TOP FLAP" size={24} color="#5C3A22" weight={800} letterSpacing={3} />
        <TextLabel x={540} y={1090} text="BOTTOM FLAP" size={24} color="#5C3A22" weight={800} letterSpacing={3} />
        <TextLabel x={307} y={905} text="SIDE" size={26} color="#5C3A22" weight={800} letterSpacing={3} rotate={-90} />
        <TextLabel x={783} y={905} text="SIDE" size={26} color="#5C3A22" weight={800} letterSpacing={3} rotate={90} />
        {/* corner fold arrows */}
        <path d="M 246 790 q -26 18 -8 46" stroke="#FFF2D4" strokeWidth="4" fill="none" opacity="0.7" />
        <path d="M 834 790 q 26 18 8 46" stroke="#FFF2D4" strokeWidth="4" fill="none" opacity="0.7" />
      </g>

      {/* surround props */}
      <g transform="translate(0 0)">
        <PhoneProp x={812} y={260} width={150} height={288} rotation={12} rocketT={0.35} frame={g} clipId="sb-ph-s6" />
        <Magnifier cx={190} cy={470} radius={62} rotation={38} scale={0.92} />
        <TapeRoll cx={880} cy={1330} scale={0.88} rotation={22} />
        <Scissors pivotX={706} pivotY={1420} angle={-34} open={0.2} scale={0.78} />
        <Pencil tipX={206} tipY={1470} angle={-66} length={230} scale={0.95} />
        <CardboardSheet x={300} y={1400} scale={0.72} rotation={-14} w={210} h={140} />
      </g>

      {/* overhead hands guiding the fold */}
      <g transform={`translate(0 ${lerp(-70, 0, hands)})`}>
        <OverheadHand x={330} y={640} angle={58} scale={1.02} grip={0.55} accent={C.teal} forearmFrom="top" />
        <OverheadHand x={752} y={640} angle={122} scale={1.02} grip={0.55} accent={C.teal} forearmFrom="top" />
      </g>

      <g opacity={labels}>
        <PillLabel x={540} y={1520} text="FOLD ALONG THE SCORES" sub="dashed lines = fold · solid = cut" accent={C.gold} width={560} size={34} />
      </g>
      <SceneChip text="SCENE 2 · FLAT LAY" accent={C.gold} />
      <SoftTitle kicker="FLAT LAY" title="Folded cardboard" subtitle="Folded cardboard joins the build." y={1786} titleSize={70} />
    </g>
  );
};

/* ---------------------------------- SCENE 3 --------------------------------- */

const BuildStage: React.FC<{
  readonly g: number;
  readonly boxX: number;
  readonly boxY: number;
  readonly boxScale: number;
  readonly heroX: number;
  readonly heroY?: number;
  readonly heroScale?: number;
  readonly heroFace?: React.ComponentProps<typeof StickHero>["face"];
  readonly heroTorso?: number;
  readonly heroTilt?: number;
  readonly rightHand?: React.ComponentProps<typeof StickHero>["rightHand"];
  readonly leftHand?: React.ComponentProps<typeof StickHero>["leftHand"];
  readonly projector: React.ReactNode;
  readonly chip?: React.ReactNode;
  readonly title?: React.ReactNode;
  readonly children?: React.ReactNode;
}> = ({
  g,
  boxX,
  boxY,
  boxScale,
  heroX,
  heroY = 1214,
  heroScale = 0.98,
  heroFace,
  heroTorso,
  heroTilt,
  rightHand,
  leftHand,
  projector,
  chip,
  title,
  children,
}) => (
  <g>
    <WorkshopBg frame={g} />
    <g transform={`translate(${boxX} ${boxY}) scale(${boxScale})`}>{projector}</g>
    <StickHero
      x={heroX}
      y={heroY}
      scale={heroScale}
      torsoAngle={heroTorso ?? 0}
      headTilt={heroTilt ?? 0}
      frame={g}
      blinkSeed={5}
      accent={C.teal}
      showLegs={false}
      shadow={false}
      face={heroFace}
      rightHand={rightHand}
      leftHand={leftHand}
    />
    {children}
    {chip}
    {title}
  </g>
);

const lensWorld = (boxX: number, boxY: number, scale: number) => ({
  x: boxX + 112 * scale,
  y: boxY + 210 * scale,
  r: 74 * scale,
});

const BuildTitle: React.FC<{ readonly n: number; readonly title: string; readonly subtitle: string }> = ({ n, title, subtitle }) => (
  <TitleOverlay kicker={`STEP ${n} OF 7`} title={title} subtitle={subtitle} y={1732} titleSize={72} />
);

export const Shot07: React.FC<ShotProps> = ({ p, g }) => {
  const boxX = 250;
  const boxY = 790;
  const boxScale = 0.92;
  const lens = lensWorld(boxX, boxY, boxScale);
  const move = easeInOut(clamp((p - 0.04) / 0.42));
  const mx = lerp(770, lens.x, move);
  const my = lerp(650, lens.y, move) - Math.sin(move * Math.PI) * 46;
  const trace = clamp((p - 0.48) / 0.4);
  return (
    <BuildStage
      g={g}
      boxX={boxX}
      boxY={boxY}
      boxScale={boxScale}
      heroX={168}
      heroFace={{ expression: "focused", lookX: 0.8, lookY: 0.2 }}
      heroTorso={4}
      rightHand={{ x: mx - 52, y: my - 34, bend: 1, grip: 0.85 }}
      leftHand={{ x: 290, y: 1120, bend: -1, grip: 0.5 }}
      projector={<ProjectorExterior x={0} y={0} id="s7" traceProgress={trace} cutProgress={0} glow={0.12} />}
      chip={<SceneChip text="SCENE 3 · BUILDING THE PROJECTOR" accent={C.teal} />}
      title={<BuildTitle n={1} title="Position the lens" subtitle="Hold the magnifier against the box." />}
    >
      <ellipse cx={mx} cy={my} rx="150" ry="150" fill="#7FDFFF" opacity={0.1 + 0.08 * move} />
      <Magnifier cx={mx} cy={my} radius={lens.r - 2} rotation={lerp(26, 0, move)} scale={1} />
      {trace > 0.02 ? (
        <circle
          cx={lens.x}
          cy={lens.y}
          r={lens.r}
          fill="none"
          stroke="#2B1B12"
          strokeWidth="5"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={`${trace} 1`}
          transform={`rotate(-90 ${lens.x} ${lens.y})`}
        />
      ) : null}
    </BuildStage>
  );
};

export const Shot08: React.FC<ShotProps> = ({ p, g }) => {
  const boxX = 250;
  const boxY = 790;
  const boxScale = 0.92;
  const lens = lensWorld(boxX, boxY, boxScale);
  const trace = clamp((p - 0.05) / 0.8);
  const ang = -90 + trace * 360;
  const tip = polar(lens.x, lens.y, lens.r, ang);
  const hand = polar(lens.x, lens.y, lens.r + 34, ang);
  return (
    <BuildStage
      g={g}
      boxX={boxX}
      boxY={boxY}
      boxScale={boxScale}
      heroX={172}
      heroFace={{ expression: "focused", lookX: 0.85, lookY: 0.25 }}
      heroTorso={5}
      rightHand={{ x: hand.x, y: hand.y, bend: 1, grip: 0.8 }}
      leftHand={{ x: 280, y: 1104, bend: -1, grip: 0.6 }}
      projector={<ProjectorExterior x={0} y={0} id="s8" showHoleOutline traceProgress={Math.min(1, trace * 1.3)} cutProgress={0} glow={0} />}
      chip={<SceneChip text="SCENE 3 · BUILDING THE PROJECTOR" accent={C.teal} />}
      title={<BuildTitle n={2} title="Trace the circle" subtitle="The pencil follows the circular rim." />}
    >
      <ellipse cx={lens.x} cy={lens.y} rx="150" ry="150" fill="#7FDFFF" opacity="0.08" />
      <Magnifier cx={lens.x} cy={lens.y} radius={lens.r - 2} rotation={0} scale={1} />
      <circle
        cx={lens.x}
        cy={lens.y}
        r={lens.r}
        fill="none"
        stroke="#2A1A12"
        strokeWidth="5.5"
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray={`${Math.max(0.001, trace)} 1`}
        transform={`rotate(-90 ${lens.x} ${lens.y})`}
      />
      <circle cx={tip.x} cy={tip.y} r="11" fill="#FFE6BC" opacity="0.85" />
      <Pencil tipX={tip.x} tipY={tip.y} angle={ang + 72} length={230} scale={1.12} />
    </BuildStage>
  );
};

export const Shot09: React.FC<ShotProps> = ({ f, p, g }) => {
  const boxX = 250;
  const boxY = 790;
  const boxScale = 0.92;
  const lens = lensWorld(boxX, boxY, boxScale);
  const cut = clamp((p - 0.04) / 0.82);
  const ang = -90 + cut * 360;
  const cutPt = polar(lens.x, lens.y, lens.r, ang);
  const handPt = polar(lens.x, lens.y, lens.r + 22, ang + 18);
  const snip = 0.12 + 0.12 * Math.abs(Math.sin(f * 0.62));
  const chipFall = clamp((p - 0.86) / 0.14);
  const holeDisc = polar(lens.x, lens.y, lens.r * 0.8, ang + 50);
  return (
    <BuildStage
      g={g}
      boxX={boxX}
      boxY={boxY}
      boxScale={boxScale}
      heroX={176}
      heroFace={{ expression: "focused", lookX: 0.85, lookY: 0.3, sweat: 0.35 }}
      heroTorso={6}
      rightHand={{ x: handPt.x, y: handPt.y, bend: 1, grip: 0.9 }}
      leftHand={{ x: 284, y: 1128, bend: -1, grip: 0.55 }}
      projector={<ProjectorExterior x={0} y={0} id="s9" showHoleOutline={false} cutProgress={cut} glow={0} />}
      chip={<SceneChip text="SCENE 3 · BUILDING THE PROJECTOR" accent={C.teal} />}
      title={<BuildTitle n={3} title="Cut the opening" subtitle="The opening grows as the scissors travel." />}
    >
      {/* cut progress ring */}
      <circle
        cx={lens.x}
        cy={lens.y}
        r={lens.r + 10}
        fill="none"
        stroke={C.gold}
        strokeWidth="4"
        opacity="0.5"
        pathLength={1}
        strokeDasharray={`${cut} 1`}
        transform={`rotate(-90 ${lens.x} ${lens.y})`}
      />
      {cut > 0.04 && cut < 0.98 ? (
        <g>
          <path
            d={`M ${lens.x} ${lens.y} L ${cutPt.x} ${cutPt.y}`}
            stroke="#FFE8B0"
            strokeWidth="3"
            opacity="0.35"
          />
          <path
            d={`M ${polar(lens.x, lens.y, 22, ang).x} ${polar(lens.x, lens.y, 22, ang).y} L ${cutPt.x} ${cutPt.y}`}
            stroke={C.gold}
            strokeWidth="5"
            strokeDasharray="3 10"
            strokeLinecap="round"
            opacity="0.85"
          />
          <circle cx={cutPt.x} cy={cutPt.y} r="14" fill={C.gold} opacity="0.24" />
        </g>
      ) : null}
      {/* falling cut-out disc */}
      {chipFall > 0 ? (
        <g transform={`translate(${holeDisc.x + chipFall * 60} ${holeDisc.y + chipFall * 170}) rotate(${chipFall * 80})`} opacity={1 - chipFall * 0.2}>
          <circle r={lens.r * 0.82} fill="url(#sb-card)" stroke="#6B4327" strokeWidth="6" />
          <circle r={lens.r * 0.82} fill="url(#sb-card-grain)" opacity="0.7" />
        </g>
      ) : null}
      <Sparkles cx={cutPt.x} cy={cutPt.y} rx={46} ry={46} appear={0.45 + 0.3 * Math.sin(f * 0.4)} count={5} seed={4} frame={f} color={C.gold} />
      <Scissors pivotX={cutPt.x} pivotY={cutPt.y} angle={ang + 58} open={snip} scale={1.04} />
    </BuildStage>
  );
};

export const Shot10: React.FC<ShotProps> = ({ p, g }) => {
  const boxX = 250;
  const boxY = 790;
  const boxScale = 0.92;
  const lens = lensWorld(boxX, boxY, boxScale);
  const move = easeOut(clamp(p / 0.5));
  const mounted = p >= 0.5;
  const curX = lerp(790, lens.x, move);
  const curY = lerp(620, lens.y, move) - Math.sin(move * Math.PI) * 34;
  const ring = clamp((p - 0.5) / 0.3);
  return (
    <BuildStage
      g={g}
      boxX={boxX}
      boxY={boxY}
      boxScale={boxScale}
      heroX={166}
      heroFace={{ expression: mounted ? "happy" : "focused", lookX: 0.85, lookY: 0.2, sparkle: clamp((p - 0.52) * 3) }}
      heroTorso={5}
      rightHand={{ x: curX - 58, y: curY - 26, bend: 1, grip: 0.85 }}
      leftHand={{ x: curX - 26, y: curY + 34, bend: -1, grip: 0.7 }}
      projector={<ProjectorExterior x={0} y={0} id="s10" showHoleOutline={false} cutProgress={1} lensMounted={mounted} glow={mounted ? 0.35 : 0} />}
      chip={<SceneChip text="SCENE 3 · BUILDING THE PROJECTOR" accent={C.teal} />}
      title={<BuildTitle n={4} title="Fit the lens" subtitle="The convex lens seats into the opening." />}
    >
      {/* guide ring */}
      <circle cx={lens.x} cy={lens.y} r={lens.r + 16} fill="none" stroke={C.cyan} strokeWidth="3" strokeDasharray="8 12" opacity={mounted ? 0.35 : 0.7} />
      {!mounted ? (
        <LooseLens cx={curX} cy={curY} radius={lens.r - 2} rotation={lerp(35, 0, move)} />
      ) : (
        <>
          <ImpactRing x={lens.x} y={lens.y} progress={ring} rx={lens.r + 74} ry={lens.r + 70} color={C.gold} />
          <Sparkles cx={lens.x} cy={lens.y} rx={120} ry={120} appear={clamp((p - 0.52) / 0.25)} count={9} seed={8} frame={g} />
        </>
      )}
    </BuildStage>
  );
};

export const Shot11: React.FC<ShotProps> = ({ g, p }) => {
  const boxX = 250;
  const boxY = 790;
  const boxScale = 0.92;
  const lens = lensWorld(boxX, boxY, boxScale);
  const tape = clamp((p - 0.04) / 0.78);
  const angR = lerp(-150, 25, tape);
  const angL = lerp(145, 215, tape);
  const hr = polar(lens.x, lens.y, lens.r + 28, angR);
  const hl = polar(lens.x, lens.y, lens.r + 24, angL);
  return (
    <BuildStage
      g={g}
      boxX={boxX}
      boxY={boxY}
      boxScale={boxScale}
      heroX={160}
      heroFace={{ expression: tape > 0.86 ? "happy" : "focused", lookX: 0.85, lookY: 0.2, sparkle: clamp((p - 0.84) * 4) }}
      heroTorso={4}
      rightHand={{ x: hr.x, y: hr.y, bend: 1, grip: 0.9 }}
      leftHand={{ x: hl.x, y: hl.y, bend: -1, grip: 0.8 }}
      projector={<ProjectorExterior x={0} y={0} id="s11" showHoleOutline={false} cutProgress={1} lensMounted tape={tape} glow={0.3} />}
      chip={<SceneChip text="SCENE 3 · BUILDING THE PROJECTOR" accent={C.teal} />}
      title={<BuildTitle n={5} title="Tape the lens" subtitle="Black tape wraps the lens edge." />}
    >
      <circle cx={lens.x} cy={lens.y} r={lens.r + 22} fill="none" stroke={C.gold} strokeWidth="3" opacity="0.28" />
      <Sparkles cx={lens.x} cy={lens.y} rx={110} ry={110} appear={clamp((p - 0.82) / 0.15)} count={8} seed={12} frame={g} />
    </BuildStage>
  );
};

export const Shot12: React.FC<ShotProps> = ({ g, p }) => {
  const fold = lerp(0.06, 1, easeInOut(clamp((p - 0.05) / 0.68)));
  const baseW = lerp(206, 142, fold);
  const cx = 592;
  const cy = 1152;
  const sc = 2.75;
  const backTopX = cx + (-baseW / 2 + 16) * sc;
  const backTopY = cy + (-10 - 86 * fold) * sc;
  const sweep = clamp((p - 0.1) / 0.5);
  const arrowR = 286;
  const arrowP = polar(cx, 992, arrowR, 190 - sweep * 110);
  return (
    <g>
      <WorkshopBg frame={g} />
      <WorkbenchShadow cx={cx} cy={1182} rx={300} ry={26} opacity={0.36} />
      <ellipse cx={cx - 10} cy={1010} rx="360" ry="260" fill="#FFD58C" opacity="0.06" />
      <PhoneStand x={cx} y={cy} fold={fold} scale={sc} wobble={0} />
      {/* score lines callout */}
      <g opacity={0.85}>
        <path d={`M ${cx - baseW * sc * 0.42} 962 L ${cx - baseW * sc * 0.42} 1170`} stroke={C.gold} strokeWidth="3" strokeDasharray="6 10" />
        <TextLabel x={cx - baseW * sc * 0.42 + 26} y={1010} text="SCORE" size={24} color="#FFE8B0" weight={800} anchor="start" letterSpacing={2} />
        {/* fold sweep arrow */}
        <path d={arcPath(cx, 992, arrowR, 190, -110)} stroke={C.gold} strokeWidth="6" fill="none" strokeLinecap="round" opacity={0.55} />
        <path
          d={`M ${arrowP.x} ${arrowP.y} l 18 -14 m -18 14 l 22 4`}
          stroke={C.gold}
          strokeWidth="6"
          strokeLinecap="round"
          fill="none"
          opacity={0.75}
        />
      </g>
      <StickHero
        x={276}
        y={1218}
        scale={1.03}
        torsoAngle={6}
        headTilt={6}
        frame={g}
        blinkSeed={6}
        accent={C.teal}
        showLegs={false}
        shadow={false}
        face={{ expression: "focused", lookX: 0.85, lookY: 0.35 }}
        rightHand={{ x: backTopX - 6, y: backTopY + 8, bend: -1, grip: 0.85 }}
        leftHand={{ x: cx - baseW * sc * 0.42 - 14, y: 1130, bend: 1, grip: 0.7 }}
      />
      <SceneChip text="SCENE 3 · BUILDING THE PROJECTOR" accent={C.teal} />
      <PillLabel x={540} y={436} text="SCORED CARDBOARD" sub={fold > 0.92 ? "cradle locked" : "fold along the score"} accent={C.gold} width={470} size={34} />
      <BuildTitle n={6} title="Fold the stand" subtitle="Scored cardboard folds into a phone cradle." />
    </g>
  );
};

export const Shot13: React.FC<ShotProps> = ({ p, g }) => {
  const boxX = 78;
  const boxY = 792;
  const boxScale = 0.92;
  const lens = lensWorld(boxX, boxY, boxScale);
  const inside = p >= 0.46;
  const entry = easeInOut(clamp(p / 0.44));
  const phoneY = lerp(430, 878, entry);
  const arrow = clamp((p - 0.02) / 0.35);
  return (
    <g>
      <WorkshopBg frame={g} />
      <g transform={`translate(${boxX} ${boxY}) scale(${boxScale})`}>
        <ProjectorExterior
          x={0}
          y={0}
          id="s13"
          showHoleOutline={false}
          cutProgress={1}
          lensMounted
          tape={1}
          standFold={1}
          phoneIn={inside}
          screenOn
          adjust={0}
          glow={inside ? 0.55 : 0.2}
        />
      </g>
      {!inside ? (
        <g>
          <path d="M 400 520 V 850" stroke={C.gold} strokeWidth="4" strokeDasharray="8 12" opacity={0.55 * arrow} />
          <path d="M 400 870 l -16 -24 h 32 Z" fill={C.gold} opacity={0.7 * arrow} />
          <PhoneProp
            x={382}
            y={phoneY}
            width={40}
            height={222}
            rotation={0}
            rocketT={0.38}
            frame={g}
            clipId="sb-ph-s13"
            glow={0.55}
          />
        </g>
      ) : (
        <Sparkles cx={lens.x} cy={lens.y} rx={120} ry={140} appear={clamp((p - 0.5) / 0.25)} count={10} seed={16} frame={g} color={C.cyan} />
      )}
      {/* lens glow when phone is on */}
      <ellipse cx={lens.x} cy={lens.y} rx="130" ry="130" fill="#7FDFFF" opacity={inside ? 0.14 : 0.04} />
      <StickHero
        x={884}
        y={1216}
        scale={0.98}
        torsoAngle={-4}
        headTilt={-4}
        frame={g}
        blinkSeed={7}
        accent={C.teal}
        showLegs={false}
        shadow={false}
        face={{ expression: inside ? "excited" : "focused", lookX: -0.9, lookY: -0.28, sparkle: inside ? 0.6 : 0 }}
        leftHand={{ x: 778, y: 982, bend: 1, grip: 0.35, point: 0.65, angle: 165 }}
        rightHand={{ x: 902, y: 1188, bend: -1, grip: 0.3 }}
      />
      <SceneChip text="SCENE 3 · BUILDING THE PROJECTOR" accent={C.teal} />
      <PillLabel
        x={330}
        y={408}
        text={inside ? "PHONE SEATED" : "SCREEN FACING THE LENS"}
        sub={inside ? "ready for a test" : "slide into the cradle"}
        accent={inside ? C.teal : C.amber}
        width={470}
        size={32}
      />
      <BuildTitle n={7} title="Phone inside" subtitle="Phone in, screen facing the lens." />
    </g>
  );
};
