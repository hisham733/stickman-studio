import React from "react";
import type { ShotProps } from "./shotKit";
import { SceneChip, TestRoom } from "./shotKit";
import {
  C,
  clamp,
  easeInOut,
  easeOut,
  lerp,
  smoothstep,
} from "./theme";
import { FOCUS_U, focusSweepU, thinLensImageDistance } from "./optics";
import { StickHero } from "./rig";
import {
  CaptionBar,
  PillLabel,
  TextLabel,
  TitleOverlay,
  WallProjection,
} from "./room";
import { LensCloseup, ScienceBackground, ScienceDiagram, FormulaBadge } from "./science";
import { MiniCheck, PanelCard, Sparkles } from "./film";

const ShotTitle: React.FC<{
  readonly kicker: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly y?: number;
  readonly titleSize?: number;
}> = ({ kicker, title, subtitle, y = 1738, titleSize = 72 }) => (
  <TitleOverlay kicker={kicker} title={title} subtitle={subtitle} y={y} titleSize={titleSize} />
);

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
}> = ({ id, rocketT, frame, inverted = true, rotationDeg, blur = 0, opacity = 0.95, brightness = 0.92, halo = 1 }) => (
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

export const Shot14: React.FC<ShotProps> = ({ p, g }) => {
  const curtain = lerp(0.12, 1, easeInOut(clamp(p / 0.78)));
  const settle = smoothstep(clamp((p - 0.7) / 0.3));
  return (
    <TestRoom frame={g} curtain={curtain} lampOn={1} dim={0} showSofa showBeam={false}>
      {/* projection wall target guides */}
      <g opacity={0.6}>
        <rect x="250" y="120" width="360" height="640" rx="10" fill="none" stroke="#CBB496" strokeWidth="3" strokeDasharray="10 12" />
        <path d="M 190 150 V 110 H 230 M 670 150 V 110 H 630 M 190 730 V 770 H 230 M 670 730 V 770 H 630" stroke="#BBA182" strokeWidth="5" fill="none" strokeLinecap="round" />
        <circle cx="430" cy="440" r="44" fill="none" stroke="#CBB496" strokeWidth="3" />
        <path d="M 430 380 V 500 M 370 440 H 490" stroke="#CBB496" strokeWidth="2.5" strokeDasharray="5 9" />
        <TextLabel x={430} y={560} text="PROJECTION WALL" size={24} color="#A88F70" weight={800} letterSpacing={5} />
      </g>
      <StickHero
        x={862}
        y={1318}
        scale={1.0}
        torsoAngle={-6}
        headTilt={-4}
        frame={g}
        blinkSeed={2}
        accent={C.teal}
        face={{ expression: "focused", lookX: -0.55, lookY: -0.8 }}
        leftHand={{ x: 800, y: 958 + settle * 14, bend: 1, grip: 0.3, point: 0.8, angle: -105 }}
        rightHand={{ x: 876, y: 1180, bend: -1, grip: 0.35 }}
        leftFoot={{ x: 898, y: 1548 }}
        rightFoot={{ x: 824, y: 1552 }}
      />
      <SceneChip text="SCENE 4 · THE FIRST TEST" accent={C.amber} />
      {curtain > 0.9 ? (
        <PillLabel x={862} y={700} text="DARK ROOM" sub="curtains closed" accent={C.teal} width={300} size={30} opacity={clamp((curtain - 0.86) / 0.1)} />
      ) : null}
      <ShotTitle kicker="SET THE SCENE" title="Curtains closed" subtitle="The room is prepared for a test." titleSize={78} />
    </TestRoom>
  );
};

export const Shot15: React.FC<ShotProps> = ({ p, g }) => {
  const off = smoothstep(clamp((p - 0.12) / 0.46));
  const lampOn = 1 - off;
  const dim = 0.58 * off;
  const show = easeOut(clamp((p - 0.18) / 0.32));
  const rocketT = 0.26 + 0.12 * p;
  return (
    <TestRoom
      frame={g}
      curtain={1}
      lampOn={lampOn}
      dim={dim}
      showBeam={p > 0.18}
      beamOpacity={0.42 * show}
      showSofa
      projection={
        show > 0.01 ? (
          <g opacity={show}>
            <WallProj id="s15" rocketT={rocketT} frame={g} inverted blur={7.5} brightness={0.76} opacity={0.9} halo={0.65} />
          </g>
        ) : null
      }
    >
      <StickHero
        x={658}
        y={1318}
        scale={1.0}
        torsoAngle={-5}
        headTilt={-5}
        frame={g}
        blinkSeed={3}
        accent={C.teal}
        face={{ expression: p > 0.48 ? "surprised" : "curious", lookX: -0.5, lookY: -0.7, mouthOpen: 0.5 * off, sparkle: 0.3 * off }}
        leftHand={{ x: 540, y: 1110, bend: 1, grip: 0.3, point: 0.7 }}
        rightHand={{ x: 706, y: 1180, bend: -1, grip: 0.3 }}
        leftFoot={{ x: 692, y: 1548 }}
        rightFoot={{ x: 620, y: 1552 }}
      />
      <SceneChip text="SCENE 4 · THE FIRST TEST" accent={C.amber} />
      <ShotTitle kicker="THE FIRST TEST" title="Lights off" subtitle="Lamp off, projector on: dim and blurry." titleSize={80} />
    </TestRoom>
  );
};

export const Shot16: React.FC<ShotProps> = ({ p, g }) => {
  const focus = smoothstep(clamp((p - 0.12) / 0.66));
  const blur = lerp(8.5, 0, focus);
  const knob = clamp(0.08 + 0.92 * focus);
  const sliderX = lerp(640, 930, knob);
  const sharp = clamp((p - 0.72) / 0.14);
  return (
    <g>
      <TestRoom
        frame={g}
        curtain={1}
        lampOn={0.28}
        dim={0.56}
        showBeam
        beamOpacity={0.48}
        showSofa={false}
        projection={<WallProj id="s16" rocketT={0.34 + 0.1 * p} frame={g} inverted blur={blur} brightness={0.86} opacity={0.94} />}
      >
        {/* focus slider HUD */}
        <PanelCard x={512} y={836} w={506} h={214} fill="#071322" stroke="#3B6180" />
        <TextLabel x={548} y={892} text="SLIDE PHONE TO FOCUS" size={26} color={C.cyan} weight={800} anchor="start" letterSpacing={3} />
        <rect x="566" y="974" width="392" height="16" rx="8" fill="#12253A" stroke="#2B4A66" strokeWidth="2" />
        <rect x="566" y="974" width={Math.max(8, 392 * knob)} height="16" rx="8" fill="url(#sb-beam)" />
        <rect x="566" y="974" width={Math.max(8, 392 * knob)} height="16" rx="8" fill={C.cyan} opacity="0.55" />
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <path key={t} d={`M ${566 + 392 * t} 964 V 1000`} stroke="#5D86A6" strokeWidth="3" opacity="0.7" />
        ))}
        <line x1={sliderX} y1={944} x2={sliderX} y2={1016} stroke={C.cream} strokeWidth="3" opacity="0.5" />
        <circle cx={sliderX} cy={982} r="24" fill={focus > 0.9 ? C.teal : C.gold} stroke="#06111C" strokeWidth="5" />
        <path d={`M ${sliderX - 8} 982 h 16 M ${sliderX - 8} 974 v 16 M ${sliderX - 8} 990 v 0`} stroke="#06111C" strokeWidth="3" opacity="0.8" />
        <TextLabel x={562} y={1030} text="BLURRY" size={20} color="#8FA6BE" weight={750} anchor="start" />
        <TextLabel x={960} y={1030} text="SHARP" size={20} color={C.teal} weight={800} anchor="end" />
        <g opacity={sharp}>
          <MiniCheck cx={990} cy={862} r={22} opacity={sharp} />
        </g>
        <StickHero
          x={862}
          y={1348}
          scale={0.98}
          torsoAngle={-3}
          headTilt={-4}
          frame={g}
          blinkSeed={4}
          accent={C.teal}
          face={{ expression: "focused", lookX: -0.6, lookY: -0.45 }}
          leftHand={{ x: sliderX - 40, y: 1170 + (sliderX - 640) * 0.08, bend: 1, grip: 0.55 }}
          rightHand={{ x: 900, y: 1220, bend: -1, grip: 0.35 }}
          leftFoot={{ x: 898, y: 1580 }}
          rightFoot={{ x: 824, y: 1584 }}
        />
        <SceneChip text="SCENE 4 · THE FIRST TEST" accent={C.amber} />
        <ShotTitle kicker="FOCUS TEST" title="First focus" subtitle="Sliding the phone holder sharpens the image." titleSize={76} />
      </TestRoom>
    </g>
  );
};

export const Shot17: React.FC<ShotProps> = ({ p, g }) => {
  const zoom = 1 + 0.03 * easeOut(p);
  const pop = easeOut(clamp((p - 0.08) / 0.3));
  return (
    <TestRoom
      frame={g}
      curtain={1}
      lampOn={0.18}
      dim={0.6}
      showBeam
      beamOpacity={0.5}
      showSofa={false}
      projection={
        <g transform={`translate(430 440) scale(${zoom}) translate(-430 -440)`}>
          <WallProj id="s17" rocketT={0.52} frame={g} inverted blur={0} brightness={0.98} opacity={1} halo={1.25} />
        </g>
      }
    >
      {/* 180 badge near the projection */}
      <g opacity={pop} transform={`translate(0 ${(1 - pop) * -24})`}>
        <circle cx="742" cy="230" r="58" fill="#081421" stroke={C.coral} strokeWidth="5" />
        <path d="M 712 230 A 30 30 0 1 1 752 252" stroke={C.coral} strokeWidth="7" fill="none" strokeLinecap="round" />
        <path d="M 752 252 l 16 -4 l -8 -15" stroke={C.coral} strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <TextLabel x={742} y={244} text="180°" size={30} color={C.cream} weight={900} />
      </g>
      <g opacity={pop} transform={`translate(0 ${(1 - pop) * 18})`}>
        <PillLabel x={850} y={862} text="UPSIDE DOWN" sub="phone upright · wall flipped" accent={C.coral} width={370} size={32} />
      </g>
      <StickHero
        x={806}
        y={1344}
        scale={1.0}
        torsoAngle={-4}
        headTilt={-6}
        frame={g}
        blinkSeed={5}
        accent={C.teal}
        face={{ expression: "surprised", lookX: -0.55, lookY: -0.75, mouthOpen: 0.65 * pop }}
        leftHand={{ x: 760, y: 1090, bend: 1, grip: 0.25 }}
        rightHand={{ x: 846, y: 1088, bend: -1, grip: 0.25 }}
        leftFoot={{ x: 838, y: 1576 }}
        rightFoot={{ x: 766, y: 1580 }}
      />
      <SceneChip text="SCENE 4 · THE FIRST TEST" accent={C.coral} />
      <ShotTitle kicker="UH-OH" title="Upside down!" subtitle="The rocket is inverted!" titleSize={82} />
    </TestRoom>
  );
};

/* ---------------------------------- SCENE 5 --------------------------------- */

export const Shot18: React.FC<ShotProps> = ({ p, g }) => {
  const reveal = clamp(p * 3);
  return (
    <g>
      <ScienceBackground
        kicker="OPTICS LAB · INSIDE THE BOX"
        title="Inside the box"
        subtitle="A convex lens sits between phone and wall."
        frame={g}
      />
      <ScienceDiagram
        id="s18"
        frame={g}
        u={FOCUS_U}
        rocketT={0.4}
        showObject
        showAxis
        showFocalLabels
        showDistances
        showLensLabel={reveal > 0.45}
        showImage={0}
        labelsOpacity={reveal}
      />
      {/* callout row */}
      <g opacity={reveal}>
        <PillLabel x={200} y={360} text="PHONE" sub="object" accent={C.orange} width={230} size={30} />
        <PillLabel x={492} y={392} text="LENS" sub="convex" accent={C.cyan} width={220} size={30} />
        <PillLabel x={860} y={360} text="WALL" sub="screen" accent={C.amber} width={230} size={30} />
        <path d="M 200 412 V 460" stroke={C.orange} strokeWidth="3" strokeDasharray="5 8" opacity="0.45" />
        <path d="M 492 444 V 500" stroke={C.cyan} strokeWidth="3" strokeDasharray="5 8" opacity="0.45" />
        <path d="M 860 412 V 460" stroke={C.amber} strokeWidth="3" strokeDasharray="5 8" opacity="0.45" />
      </g>
      <CaptionBar text="Phone → convex lens → wall" y={1790} accent={C.cyan} size={38} />
    </g>
  );
};

export const Shot19: React.FC<ShotProps> = ({ p, g }) => {
  const topP = clamp((p - 0.04) / 0.4);
  const topC = clamp((p - 0.24) / 0.48);
  const done = topC > 0.96;
  return (
    <g>
      <ScienceBackground kicker="OPTICS LAB · RAY TRACING" title="Two rays from the top" subtitle="They meet below the optical axis." frame={g} />
      <ScienceDiagram
        id="s19"
        frame={g}
        u={FOCUS_U}
        rocketT={0.42}
        showObject
        showAxis
        showFocalLabels
        showLensLabel={false}
        showDistances={false}
        showTopParallel={topP}
        showTopCenter={topC}
        showImage={0}
      />
      <g opacity={done ? 1 : 0}>
        <circle cx="960" cy="1154" r="26" fill="none" stroke={C.orange} strokeWidth="3" strokeDasharray="4 7" />
        <path d="M 960 1180 V 1244 L 860 1280" stroke={C.orange} strokeWidth="3.5" fill="none" />
        <PillLabel x={760} y={1296} text="TOP RAYS MEET" sub="below the axis" accent={C.orange} width={340} size={28} />
      </g>
      <PillLabel x={540} y={1680} text="top of object → below axis" accent={C.orange} width={560} size={34} />
      <CaptionBar text="Light Rays: parallel → F′ · centre → straight" y={1792} accent={C.cyan} size={30} />
    </g>
  );
};

export const Shot20: React.FC<ShotProps> = ({ p, g }) => {
  const bottomP = clamp((p - 0.02) / 0.36);
  const bottomC = clamp((p - 0.18) / 0.42);
  const img = clamp((p - 0.42) / 0.26);
  return (
    <g>
      <ScienceBackground kicker="OPTICS LAB · REAL IMAGE" title="A real inverted image" subtitle="Bottom rays complete the picture." frame={g} />
      <ScienceDiagram
        id="s20"
        frame={g}
        u={FOCUS_U}
        rocketT={0.45}
        showObject
        showAxis
        showFocalLabels
        showLensLabel={false}
        showDistances
        showTopParallel={1}
        showTopCenter={1}
        showBottomParallel={bottomP}
        showBottomCenter={bottomC}
        showImage={img}
        showImageLabel={img > 0.5}
        showRayLegend
      />
      <CaptionBar text="Real · Inverted · Magnified 3×" y={1840} accent={C.gold} size={38} />
    </g>
  );
};

export const Shot21: React.FC<ShotProps> = ({ p, g }) => {
  const sweep = clamp(p / 0.84);
  const u = focusSweepU(sweep);
  const v = thinLensImageDistance(u);
  const sharp = Math.abs(u - FOCUS_U) < 1.6 && sweep > 0.3;
  const locked = clamp((p - 0.72) / 0.08);
  return (
    <g>
      <ScienceBackground kicker="OPTICS LAB · FOCUS" title="Move the phone, fix the wall" subtitle="Only u changes; the wall stays at v = 480 px." frame={g} titleSize={58} />
      <ScienceDiagram
        id="s21"
        frame={g}
        u={u}
        rocketT={0.48}
        showObject
        showAxis
        showFocalLabels
        showLensLabel={false}
        showDistances
        showTopParallel={1}
        showTopCenter={1}
        showBottomParallel={1}
        showBottomCenter={1}
        showImage={1}
        showImageLabel={false}
        showRayLegend={false}
      />
      <g opacity={sharp ? 1 : 0.35}>
        <PillLabel x={842} y={344} text={sharp ? "SHARP" : "BLURRY"} sub={sharp ? "u = 160 px" : "rays miss focus"} accent={sharp ? C.teal : C.coral} width={300} size={36} />
      </g>
      <FormulaBadge
        x={164}
        y={1546}
        w={752}
        h={168}
        kicker="LIVE MEASUREMENT"
        formula={`u = ${Math.round(u)} px   →   v = ${v.toFixed(0)} px`}
        detail={`f = 120 px · fixed wall = 480 px · blur ${Math.abs(u - FOCUS_U) < 1.6 ? "0" : (((Math.abs(u - 160) * 4) / 3) * 0.1).toFixed(1)}`}
        accent={sharp ? C.teal : C.amber}
      />
      <Sparkles cx={875} cy={1040} rx={120} ry={150} appear={locked} count={8} seed={21} frame={g} color={C.teal} />
      <CaptionBar text="f < u < 2f → real · inverted · magnified" y={1840} accent={C.cyan} size={32} />
    </g>
  );
};

export const Shot22: React.FC<ShotProps> = ({ p, g }) => {
  const ray = clamp((p - 0.04) / 0.72);
  const focal = clamp((p - 0.48) / 0.22);
  const label = clamp(p / 0.16);
  return (
    <g>
      <ScienceBackground kicker="OPTICS LAB · THE LENS" title="Why convex?" subtitle="A convex lens converges parallel rays." frame={g} />
      <LensCloseup frame={g} rayProgress={ray} focalReveal={focal} labelReveal={label} />
      <PillLabel x={540} y={1700} text="CONVEX = CURVED OUTWARD" sub="thicker in the middle · bends light inward" accent={C.cyan} width={650} size={32} />
      <CaptionBar text="Parallel rays cross at the focal point F" y={1810} accent={C.gold} size={36} />
    </g>
  );
};

export const Shot23: React.FC<ShotProps> = ({ p, g }) => {
  const reveal = clamp((p - 0.05) / 0.35);
  return (
    <g>
      <ScienceBackground kicker="OPTICS LAB · RECAP" title="The optics recap" subtitle="Real, inverted and magnified 3×." frame={g} />
      <ScienceDiagram
        id="s23"
        frame={g}
        u={FOCUS_U}
        rocketT={0.58}
        showObject
        showAxis
        showFocalLabels
        showLensLabel={false}
        showDistances={false}
        showTopParallel={1}
        showTopCenter={1}
        showBottomParallel={1}
        showBottomCenter={1}
        showImage={1}
        showImageLabel
        showRayLegend={false}
        showFormula={reveal > 0.4}
        labelsOpacity={0.4 + 0.6 * reveal}
      />
      <g opacity={reveal}>
        <PillLabel x={540} y={1786} text="REAL · INVERTED · MAGNIFIED" accent={C.gold} width={700} size={36} />
      </g>
    </g>
  );
};
