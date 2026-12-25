import type { FC, ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { StageBackdrop } from "./backdrops";
import { CastLayer } from "./CharacterActor";
import { PropLayer } from "./props";
import {
  clamp,
  easeInOutCubic,
  easeOutCubic,
  hashString,
  lerp,
  seededValue,
  smoothPulse,
} from "./math";
import { STUDIO_STAGE_HEIGHT, STUDIO_STAGE_WIDTH } from "./types";
import type { CharacterPlacement, StudioProduction } from "./types";
import type { ShotTemplateDefinition, ShotTemplateProps } from "./templateTypes";
import type { ShotTemplateRegistry } from "./templateRegistry";

const DEFAULT_ACCENT = "#f0ae4a";
const FONT_SANS = '"DejaVu Sans", Arial, sans-serif';
const FONT_MONO = '"DejaVu Sans Mono", monospace';

type CameraSpec = {
  readonly zoom?: number;
  readonly x?: number;
  readonly y?: number;
  readonly rotation?: number;
};

type ShotStageProps = {
  readonly template: ShotTemplateProps;
  readonly children: ReactNode;
  readonly foreground?: ReactNode;
  readonly overlays?: ReactNode;
  readonly camera?: CameraSpec;
  readonly accent?: string;
};

const ShotStage: FC<ShotStageProps> = ({
  template,
  children,
  foreground,
  overlays,
  camera,
  accent: accentOverride,
}) => {
  const { runtime, production, shot, frame, fps, durationInFrames, progress } = template;
  const accent = accentOverride ?? shot.accent ?? DEFAULT_ACCENT;
  const seed = hashString(`${production.id}:${shot.id}`);
  const zoom = camera?.zoom ?? 1;
  const cameraX = camera?.x ?? 0;
  const cameraY = camera?.y ?? 0;
  const cameraRotation = camera?.rotation ?? 0;
  const cameraTransform =
    camera === undefined
      ? undefined
      : `translate(${540 + cameraX} ${960 + cameraY}) rotate(${cameraRotation}) scale(${zoom}) translate(-540 -960)`;
  return (
    <AbsoluteFill
      style={{
        backgroundColor: production.backgroundColor ?? "#05070c",
        overflow: "hidden",
      }}
    >
      <svg
        viewBox={`0 0 ${STUDIO_STAGE_WIDTH} ${STUDIO_STAGE_HEIGHT}`}
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid slice"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      >
        <StageBackdrop
          runtime={runtime}
          shot={shot}
          frame={frame}
          fps={fps}
          durationInFrames={durationInFrames}
          progress={progress}
          accent={accent}
          seed={seed}
        />
        <g transform={cameraTransform}>{children}</g>
        {foreground}
        <defs>
          <radialGradient id="studio-stage-vignette" cx="50%" cy="48%" r="72%">
            <stop offset="55%" stopColor="#000000" stopOpacity={0} />
            <stop offset="100%" stopColor="#000000" stopOpacity={0.58} />
          </radialGradient>
        </defs>
        <rect
          x={0}
          y={0}
          width={STUDIO_STAGE_WIDTH}
          height={STUDIO_STAGE_HEIGHT}
          fill="url(#studio-stage-vignette)"
          pointerEvents="none"
        />
      </svg>
      {overlays}
    </AbsoluteFill>
  );
};

type TitleStackProps = {
  readonly eyebrow?: string;
  readonly title?: string;
  readonly subtitle?: string;
  readonly accent: string;
  readonly opacity?: number;
  readonly align?: "left" | "center";
};

const TitleStack: FC<TitleStackProps> = ({
  eyebrow,
  title,
  subtitle,
  accent,
  opacity = 1,
  align = "left",
}) => {
  if (!eyebrow && !title && !subtitle) {
    return null;
  }
  const centered = align === "center";
  return (
    <div
      style={{
        position: "absolute",
        top: 156,
        left: centered ? 70 : 82,
        right: centered ? 70 : 82,
        opacity,
        textAlign: centered ? "center" : "left",
        pointerEvents: "none",
      }}
    >
      {eyebrow ? (
        <div
          style={{
            color: accent,
            fontFamily: FONT_MONO,
            fontSize: 23,
            fontWeight: 700,
            letterSpacing: 5,
            marginBottom: 16,
            textTransform: "uppercase",
          }}
        >
          {eyebrow}
        </div>
      ) : null}
      {title ? (
        <div
          style={{
            color: "#f8f2e4",
            fontFamily: FONT_SANS,
            fontSize: 74,
            fontWeight: 800,
            lineHeight: 1.04,
            letterSpacing: -1.5,
            textShadow: "0 8px 32px rgba(0,0,0,0.62)",
          }}
        >
          {title}
        </div>
      ) : null}
      {subtitle ? (
        <div
          style={{
            color: "rgba(236,232,219,0.8)",
            fontFamily: FONT_SANS,
            fontSize: 30,
            lineHeight: 1.35,
            marginTop: 16,
            maxWidth: 760,
            marginLeft: centered ? "auto" : undefined,
            marginRight: centered ? "auto" : undefined,
          }}
        >
          {subtitle}
        </div>
      ) : null}
    </div>
  );
};

type CaptionCardProps = {
  readonly text?: string;
  readonly accent: string;
  readonly label?: string;
  readonly opacity?: number;
};

const CaptionCard: FC<CaptionCardProps> = ({ text, accent, label, opacity = 1 }) => {
  if (!text) {
    return null;
  }
  return (
    <div
      style={{
        position: "absolute",
        left: 74,
        right: 74,
        bottom: 112,
        opacity,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          backgroundColor: "rgba(5,9,15,0.84)",
          borderLeft: `5px solid ${accent}`,
          borderRadius: 8,
          padding: "22px 30px 24px",
          boxShadow: "0 18px 45px rgba(0,0,0,0.4)",
        }}
      >
        {label ? (
          <div
            style={{
              color: accent,
              fontFamily: FONT_MONO,
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: 3.5,
              marginBottom: 8,
              textTransform: "uppercase",
            }}
          >
            {label}
          </div>
        ) : null}
        <div
          style={{
            color: "#f2eee1",
            fontFamily: FONT_SANS,
            fontSize: 34,
            lineHeight: 1.34,
            overflowWrap: "break-word",
          }}
        >
          {text}
        </div>
      </div>
    </div>
  );
};

const speakerName = (
  production: StudioProduction,
  template: ShotTemplateProps,
  characterId: string,
): string => {
  const casting = production.characters[characterId];
  if (casting === undefined) {
    return characterId;
  }
  const base = template.runtime.characters.get(casting.libraryId);
  return casting.name ?? base?.name ?? characterId;
};

const establishingFade = (progress: number): number =>
  Math.min(clamp(progress / 0.2), clamp((1 - progress) / 0.3));

const EstablishingTemplate: FC<ShotTemplateProps> = (template) => {
  const { shot, production, progress } = template;
  const accent = shot.accent ?? DEFAULT_ACCENT;
  const zoom = 1 + progress * 0.065;
  const cameraY = lerp(18, -10, progress);
  const seed = hashString(`${production.id}:${shot.id}:env`);
  return (
    <ShotStage
      template={template}
      accent={accent}
      camera={{ zoom, y: cameraY }}
      overlays={
        <>
          <TitleStack
            eyebrow={shot.subtitle ?? production.title}
            title={shot.title}
            accent={accent}
            opacity={0.25 + establishingFade(progress) * 0.75}
          />
          <CaptionCard
            text={shot.caption}
            label="Location"
            accent={accent}
            opacity={clamp((progress - 0.12) / 0.2)}
          />
        </>
      }
    >
      <PropLayer
        placements={shot.props ?? []}
        registry={template.runtime.props}
        accent={accent}
        layer="back"
        seed={seed}
      />
      <CastLayer
        runtime={template.runtime}
        production={production}
        shot={shot}
        frame={template.frame}
        fps={template.fps}
        durationInFrames={template.durationInFrames}
      />
      <PropLayer
        placements={shot.props ?? []}
        registry={template.runtime.props}
        accent={accent}
        layer="front"
        seed={seed + 11}
      />
    </ShotStage>
  );
};

const DialogueTemplate: FC<ShotTemplateProps> = (template) => {
  const { shot, production, frame, fps, durationInFrames, progress, runtime } = template;
  const accent = shot.accent ?? DEFAULT_ACCENT;
  const fallbackSpeaker = shot.focusCharacterId ?? shot.characters?.[0]?.characterId ?? "speaker";
  const cues =
    shot.dialogue && shot.dialogue.length > 0
      ? shot.dialogue
      : shot.caption
        ? [{ speakerId: fallbackSpeaker, text: shot.caption }]
        : [];
  const activeCue =
    cues.find((cue) => {
      const start = cue.startFrame ?? 0;
      const end = cue.endFrame ?? durationInFrames;
      return frame >= start && frame < end;
    }) ??
    cues[cues.length - 1];
  const activeSpeaker = activeCue?.speakerId ?? fallbackSpeaker;
  const placement = (shot.characters ?? []).find(
    (candidate) => candidate.characterId === activeSpeaker,
  );
  const groundY = placement?.y ?? 1500;
  const placementScale = placement?.scale ?? 1;
  const bubbleLeft = clamp(((placement?.x ?? 540) / STUDIO_STAGE_WIDTH) * 100, 30, 70);
  const bubbleTop = clamp(((groundY - 305 * placementScale) / STUDIO_STAGE_HEIGHT) * 100, 24, 72);
  const cueStart = activeCue?.startFrame ?? 0;
  const cueEnd = activeCue?.endFrame ?? durationInFrames;
  const cueProgress = clamp((frame - cueStart) / Math.max(1, cueEnd - cueStart));
  const bubbleOpacity = Math.min(clamp(cueProgress / 0.12), easeOutCubic((1 - cueProgress) / 0.12));
  const zoom = 1.02 + progress * 0.035;
  const seed = hashString(`${production.id}:${shot.id}:dialogue`);
  return (
    <ShotStage
      template={template}
      accent={accent}
      camera={{ zoom }}
      overlays={
        <>
          <TitleStack
            eyebrow={shot.subtitle}
            title={shot.title}
            accent={accent}
            opacity={0.9}
          />
          {activeCue ? (
            <div
              style={{
                position: "absolute",
                left: `${bubbleLeft}%`,
                top: `${bubbleTop}%`,
                transform: "translate(-50%, -100%)",
                width: 590,
                boxSizing: "border-box",
                backgroundColor: "rgba(8,13,21,0.93)",
                border: `2px solid ${accent}`,
                borderRadius: "28px 28px 28px 8px",
                padding: "24px 30px 28px",
                opacity: bubbleOpacity,
                boxShadow: "0 18px 50px rgba(0,0,0,0.52)",
              }}
            >
              <div
                style={{
                  color: accent,
                  fontFamily: FONT_MONO,
                  fontSize: 21,
                  fontWeight: 700,
                  letterSpacing: 3,
                  marginBottom: 8,
                  textTransform: "uppercase",
                }}
              >
                {speakerName(production, template, activeSpeaker)}
              </div>
              <div
                style={{
                  color: "#f6f1e5",
                  fontFamily: FONT_SANS,
                  fontSize: 39,
                  fontWeight: 600,
                  lineHeight: 1.28,
                  overflowWrap: "break-word",
                }}
              >
                {activeCue.text}
              </div>
              <div
                style={{
                  position: "absolute",
                  left: 46,
                  bottom: -25,
                  width: 0,
                  height: 0,
                  borderLeft: "22px solid transparent",
                  borderRight: "12px solid transparent",
                  borderTop: `25px solid ${accent}`,
                }}
              />
            </div>
          ) : null}
          {shot.caption && cues.length > 0 && cues[0]?.text !== shot.caption ? (
            <CaptionCard
              text={shot.caption}
              accent={accent}
              opacity={clamp((progress - 0.05) / 0.15) * 0.9}
            />
          ) : null}
        </>
      }
    >
      <PropLayer
        placements={shot.props ?? []}
        registry={runtime.props}
        accent={accent}
        layer="back"
        seed={seed}
      />
      <CastLayer
        runtime={runtime}
        production={production}
        shot={shot}
        frame={frame}
        fps={fps}
        durationInFrames={durationInFrames}
        highlightCharacterId={activeSpeaker}
        dimOthers
      />
      <PropLayer
        placements={shot.props ?? []}
        registry={runtime.props}
        accent={accent}
        layer="front"
        seed={seed + 13}
      />
    </ShotStage>
  );
};

const ActionTemplate: FC<ShotTemplateProps> = (template) => {
  const { shot, production, frame, fps, durationInFrames, progress, runtime } = template;
  const accent = shot.accent ?? DEFAULT_ACCENT;
  const beat = progress * Math.PI * 5;
  const shakeX = Math.sin(beat) * 6 * smoothPulse(progress);
  const shakeY = Math.cos(beat * 1.3) * 5 * smoothPulse(progress);
  const zoom = 1.035 + smoothPulse(progress) * 0.045;
  const seed = hashString(`${production.id}:${shot.id}:action`);
  const streakColor = accent;
  return (
    <ShotStage
      template={template}
      accent={accent}
      camera={{ zoom, x: shakeX, y: shakeY, rotation: Math.sin(beat) * 0.5 }}
      foreground={
        <g opacity={0.55}>
          {Array.from({ length: 10 }, (_, index) => {
            const y = 620 + seededValue(seed, index) * 760;
            const x = -320 + ((progress * 1900 + index * 183) % 1600);
            const length = 120 + seededValue(seed, index + 10) * 210;
            return (
              <line
                key={`streak-${index}`}
                x1={x}
                y1={y}
                x2={x + length}
                y2={y - 26}
                stroke={streakColor}
                strokeWidth={3 + (index % 3)}
                strokeLinecap="round"
                opacity={0.22 + seededValue(seed, index + 21) * 0.36}
              />
            );
          })}
        </g>
      }
      overlays={
        <>
          <TitleStack
            eyebrow="Action"
            title={shot.title}
            subtitle={shot.subtitle}
            accent={accent}
            opacity={clamp(progress / 0.12)}
          />
          <CaptionCard
            text={shot.caption}
            label="Movement"
            accent={accent}
            opacity={Math.min(clamp(progress / 0.12), clamp((1 - progress) / 0.14))}
          />
        </>
      }
    >
      <PropLayer
        placements={shot.props ?? []}
        registry={runtime.props}
        accent={accent}
        layer="back"
        seed={seed}
      />
      <CastLayer
        runtime={runtime}
        production={production}
        shot={shot}
        frame={frame}
        fps={fps}
        durationInFrames={durationInFrames}
      />
      <PropLayer
        placements={shot.props ?? []}
        registry={runtime.props}
        accent={accent}
        layer="front"
        seed={seed + 9}
      />
    </ShotStage>
  );
};

const ReactionTemplate: FC<ShotTemplateProps> = (template) => {
  const { shot, production, frame, fps, durationInFrames, progress, runtime } = template;
  const accent = shot.accent ?? DEFAULT_ACCENT;
  const focusId = shot.focusCharacterId ?? shot.characters?.[0]?.characterId;
  const basePlacements = shot.characters ?? [];
  const placements: readonly CharacterPlacement[] = basePlacements.map((placement) => {
    if (placement.characterId !== focusId) {
      return placement;
    }
    return {
      ...placement,
      scale: (placement.scale ?? 1) * 1.42,
      y: placement.y ?? 1540,
    };
  });
  const focusPlacement = placements.find((placement) => placement.characterId === focusId);
  const focusX = focusPlacement?.x ?? 540;
  const focusGroundY = focusPlacement?.y ?? 1540;
  const focusScale = focusPlacement?.scale ?? 1.42;
  const burstCenterY = focusGroundY - 178 * focusScale;
  const burst = 0.36 + smoothPulse(progress) * 0.5;
  const zoom = 1.015 + progress * 0.055;
  const seed = hashString(`${production.id}:${shot.id}:reaction`);
  const derivedShot = { ...shot, characters: placements };
  return (
    <ShotStage
      template={template}
      accent={accent}
      camera={{ zoom, y: -12 }}
      foreground={
        <g opacity={burst} transform={`translate(${focusX} ${burstCenterY})`}>
          {Array.from({ length: 18 }, (_, index) => {
            const angle = (index / 18) * Math.PI * 2 + progress * 0.35;
            const inner = 210 * focusScale;
            const outer = inner + 64 + seededValue(seed, index) * 90;
            return (
              <line
                key={`burst-${index}`}
                x1={Math.cos(angle) * inner}
                y1={Math.sin(angle) * inner}
                x2={Math.cos(angle) * outer}
                y2={Math.sin(angle) * outer}
                stroke={index % 3 === 0 ? "#f6eed7" : accent}
                strokeWidth={index % 3 === 0 ? 7 : 4}
                strokeLinecap="round"
                opacity={0.28 + seededValue(seed, index + 30) * 0.48}
              />
            );
          })}
        </g>
      }
      overlays={
        <>
          <TitleStack
            eyebrow={shot.subtitle ?? "Reaction"}
            title={shot.title}
            accent={accent}
            opacity={0.88}
          />
          <CaptionCard
            text={shot.caption}
            label="Reaction"
            accent={accent}
            opacity={Math.min(clamp(progress / 0.14), clamp((1 - progress) / 0.16))}
          />
        </>
      }
    >
      <PropLayer
        placements={shot.props ?? []}
        registry={runtime.props}
        accent={accent}
        layer="back"
        seed={seed}
      />
      <CastLayer
        runtime={runtime}
        production={production}
        shot={derivedShot}
        frame={frame}
        fps={fps}
        durationInFrames={durationInFrames}
        highlightCharacterId={focusId}
        dimOthers
      />
      <PropLayer
        placements={shot.props ?? []}
        registry={runtime.props}
        accent={accent}
        layer="front"
        seed={seed + 7}
      />
    </ShotStage>
  );
};

const InsertTemplate: FC<ShotTemplateProps> = (template) => {
  const { shot, production, progress, runtime } = template;
  const accent = shot.accent ?? DEFAULT_ACCENT;
  const zoom = 1.04 + easeOutCubic(progress) * 0.085;
  const scanY = 520 + ((progress * 760) % 760);
  const seed = hashString(`${production.id}:${shot.id}:insert`);
  return (
    <ShotStage
      template={template}
      accent={accent}
      camera={{ zoom, y: 25 }}
      foreground={
        <g pointerEvents="none">
          <rect x={0} y={0} width={STUDIO_STAGE_WIDTH} height={STUDIO_STAGE_HEIGHT} fill={accent} opacity={0.05} />
          <rect x={92} y={430} width={896} height={900} rx={28} fill="none" stroke={accent} strokeWidth={5} opacity={0.5} />
          <path d="M92 510 L92 430 L172 430 M908 430 L988 430 L988 510 M92 1250 L92 1330 L172 1330 M908 1330 L988 1330 L988 1250" fill="none" stroke={accent} strokeWidth={12} strokeLinecap="round" />
          <line x1={140} y1={scanY} x2={940} y2={scanY} stroke={accent} strokeWidth={2} opacity={0.35} />
          {Array.from({ length: 7 }, (_, index) => (
            <circle key={`insert-mark-${index}`} cx={950} cy={575 + index * 98} r={5} fill={accent} opacity={index === Math.floor(progress * 7) % 7 ? 0.9 : 0.25} />
          ))}
        </g>
      }
      overlays={
        <>
          <TitleStack eyebrow={shot.subtitle ?? "Insert"} title={shot.title} accent={accent} opacity={0.94} />
          <CaptionCard text={shot.caption} label="Detail" accent={accent} opacity={clamp(progress / 0.18)} />
        </>
      }
    >
      <PropLayer
        placements={shot.props ?? []}
        registry={runtime.props}
        accent={accent}
        layer="back"
        seed={seed}
      />
      <CastLayer
        runtime={runtime}
        production={production}
        shot={shot}
        frame={template.frame}
        fps={template.fps}
        durationInFrames={template.durationInFrames}
      />
      <PropLayer
        placements={shot.props ?? []}
        registry={runtime.props}
        accent={accent}
        layer="front"
        seed={seed + 19}
      />
    </ShotStage>
  );
};

const RevealTemplate: FC<ShotTemplateProps> = (template) => {
  const { shot, production, frame, fps, durationInFrames, progress, runtime } = template;
  const accent = shot.accent ?? DEFAULT_ACCENT;
  const reveal = easeInOutCubic(clamp(progress / 0.7));
  const zoom = 1.14 - reveal * 0.12;
  const titleOpacity = clamp((progress - 0.26) / 0.24);
  const curtainX = reveal * STUDIO_STAGE_WIDTH;
  const seed = hashString(`${production.id}:${shot.id}:reveal`);
  return (
    <ShotStage
      template={template}
      accent={accent}
      camera={{ zoom }}
      foreground={
        <g>
          {curtainX < STUDIO_STAGE_WIDTH - 1 ? (
            <>
              <rect x={curtainX} y={0} width={STUDIO_STAGE_WIDTH - curtainX} height={STUDIO_STAGE_HEIGHT} fill="#04060b" />
              <line x1={curtainX} y1={0} x2={curtainX} y2={STUDIO_STAGE_HEIGHT} stroke={accent} strokeWidth={12} opacity={0.92} />
              <line x1={curtainX + 22} y1={0} x2={curtainX + 22} y2={STUDIO_STAGE_HEIGHT} stroke="#fff4d5" strokeWidth={3} opacity={0.5} />
            </>
          ) : null}
        </g>
      }
      overlays={
        <>
          <TitleStack
            eyebrow={shot.subtitle ?? "Reveal"}
            title={shot.title}
            subtitle={shot.caption}
            accent={accent}
            opacity={titleOpacity}
          />
        </>
      }
    >
      <PropLayer
        placements={shot.props ?? []}
        registry={runtime.props}
        accent={accent}
        layer="back"
        seed={seed}
      />
      <CastLayer
        runtime={runtime}
        production={production}
        shot={shot}
        frame={frame}
        fps={fps}
        durationInFrames={durationInFrames}
      />
      <PropLayer
        placements={shot.props ?? []}
        registry={runtime.props}
        accent={accent}
        layer="front"
        seed={seed + 23}
      />
    </ShotStage>
  );
};

const TransitionTemplate: FC<ShotTemplateProps> = (template) => {
  const { shot, production, progress } = template;
  const accent = shot.accent ?? DEFAULT_ACCENT;
  const destination =
    typeof shot.params?.toColor === "string"
      ? shot.params.toColor
      : shot.backdrop === "void"
        ? "#e9a93f"
        : "#101827";
  const sweep = easeInOutCubic(progress);
  const lead = -760 + sweep * 2500;
  const titleOpacity = Math.min(clamp(progress / 0.16), clamp((1 - progress) / 0.18));
  const seed = hashString(`${production.id}:${shot.id}:transition`);
  return (
    <ShotStage
      template={template}
      accent={accent}
      foreground={
        <g>
          <polygon
            points={`${lead},0 ${lead + 430},0 ${lead + 110},1920 ${lead - 320},1920`}
            fill={destination}
            opacity={0.96}
          />
          <polygon
            points={`${lead + 470},0 ${lead + 640},0 ${lead + 320},1920 ${lead + 150},1920`}
            fill={accent}
            opacity={0.87}
          />
          <polygon
            points={`${lead + 700},0 ${lead + 790},0 ${lead + 470},1920 ${lead + 380},1920`}
            fill="#f8efd8"
            opacity={0.58}
          />
          {Array.from({ length: 9 }, (_, index) => {
            const y = 230 + index * 185;
            const x = -120 + ((progress * 1300 + seededValue(seed, index) * 400) % 1400);
            return (
              <line
                key={`transition-line-${index}`}
                x1={x}
                y1={y}
                x2={x + 230}
                y2={y}
                stroke={index % 2 === 0 ? accent : "#f5ead0"}
                strokeWidth={4}
                opacity={0.24}
              />
            );
          })}
        </g>
      }
      overlays={
        <div
          style={{
            position: "absolute",
            left: 70,
            right: 70,
            top: 690,
            textAlign: "center",
            opacity: titleOpacity,
          }}
        >
          <div
            style={{
              color: accent,
              fontFamily: FONT_MONO,
              fontSize: 24,
              fontWeight: 700,
              letterSpacing: 7,
              marginBottom: 18,
              textTransform: "uppercase",
            }}
          >
            {shot.subtitle ?? "Transition"}
          </div>
          <div
            style={{
              color: "#f8f1e2",
              fontFamily: FONT_SANS,
              fontSize: shot.title && shot.title.length > 18 ? 78 : 96,
              fontWeight: 800,
              lineHeight: 1.04,
              textShadow: "0 12px 38px rgba(0,0,0,0.65)",
            }}
          >
            {shot.title}
          </div>
          {shot.caption ? (
            <div
              style={{
                color: "rgba(242,236,220,0.78)",
                fontFamily: FONT_SANS,
                fontSize: 32,
                marginTop: 22,
              }}
            >
              {shot.caption}
            </div>
          ) : null}
        </div>
      }
    >
      <PropLayer
        placements={shot.props ?? []}
        registry={template.runtime.props}
        accent={accent}
        layer="back"
        seed={seed}
      />
      <CastLayer
        runtime={template.runtime}
        production={production}
        shot={shot}
        frame={template.frame}
        fps={template.fps}
        durationInFrames={template.durationInFrames}
      />
      <PropLayer
        placements={shot.props ?? []}
        registry={template.runtime.props}
        accent={accent}
        layer="front"
        seed={seed + 29}
      />
    </ShotStage>
  );
};

export const BUILTIN_SHOT_TEMPLATES: readonly ShotTemplateDefinition[] = [
  {
    id: "establishing",
    label: "Establishing",
    description: "Wide location reveal with slow push-in and title card.",
    component: EstablishingTemplate,
  },
  {
    id: "dialogue",
    label: "Dialogue",
    description: "Speaker-focused staging with a timed speech bubble.",
    component: DialogueTemplate,
  },
  {
    id: "action",
    label: "Action",
    description: "Movement shot with camera shake, speed streaks, and action caption.",
    component: ActionTemplate,
  },
  {
    id: "reaction",
    label: "Reaction",
    description: "Close reaction coverage with burst lines and focused cast.",
    component: ReactionTemplate,
  },
  {
    id: "insert",
    label: "Insert",
    description: "Graphic detail insert with scanline and framed prop focus.",
    component: InsertTemplate,
  },
  {
    id: "reveal",
    label: "Reveal",
    description: "Animated curtain reveal with pull-out camera move.",
    component: RevealTemplate,
  },
  {
    id: "transition",
    label: "Transition",
    description: "Color-sweep transition card between shots.",
    component: TransitionTemplate,
  },
];

export const registerBuiltInShotTemplates = (registry: ShotTemplateRegistry): void => {
  for (const template of BUILTIN_SHOT_TEMPLATES) {
    if (!registry.has(template.id)) {
      registry.register(template);
    }
  }
};
