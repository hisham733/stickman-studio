import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { TIMELINE } from "./timeline-data";
import type { Caption } from "./types";
import { ShotRenderer } from "./ShotRenderer";

const speakerColor: Record<string, string> = {
  narrator: "#c7d5c8",
  adam: "#e7e3d2",
  phone: "#8ed4d9",
  entity: "#c29dbb",
  tv: "#c8b77a",
};

const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const caption = TIMELINE.captions.find((item: Caption) => frame >= item.start && frame < item.end);
  if (!caption) return null;
  const fadeIn = Math.min(1, (frame - caption.start) / 4);
  const fadeOut = Math.min(1, (caption.end - frame) / 4);
  const opacity = Math.max(0, Math.min(fadeIn, fadeOut));
  const accent = speakerColor[caption.speaker] ?? "#c7d5c8";
  return (
    <div
      style={{
        position: "absolute",
        left: 110,
        right: 110,
        bottom: 112,
        opacity,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 860,
          boxSizing: "border-box",
          padding: "14px 24px 16px",
          background: "rgba(2,4,4,0.78)",
          borderLeft: `4px solid ${accent}`,
          borderRadius: 4,
          boxShadow: "0 10px 38px rgba(0,0,0,0.55)",
        }}
      >
        <div style={{ color: accent, fontSize: 19, letterSpacing: 3, fontFamily: "DejaVu Sans Mono, monospace", marginBottom: 6, opacity: 0.85 }}>
          {caption.speaker.toUpperCase()}
        </div>
        <div style={{ color: "#eeeade", fontSize: 32, lineHeight: 1.32, fontFamily: "DejaVu Sans, sans-serif", textAlign: "center", overflowWrap: "break-word" }}>
          {caption.text}
        </div>
      </div>
    </div>
  );
};

export const TheLastSignalSubQ: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#000000" }}>
      {TIMELINE.shots.map((shot) => (
        <Sequence key={shot.id} from={shot.start} durationInFrames={shot.duration} name={`${shot.id} ${shot.title}`}>
          <ShotRenderer shot={shot} />
        </Sequence>
      ))}
      <Sequence from={TIMELINE.music.start} durationInFrames={TIMELINE.music.duration} name="score">
        <Audio src={staticFile(`last-signal-subq/${TIMELINE.music.file}`)} volume={TIMELINE.music.volume} />
      </Sequence>
      {TIMELINE.sfx.map((event, index) => (
        <Sequence key={`${event.file}-${event.frame}-${index}`} from={event.frame} durationInFrames={90} name={`sfx ${event.label}`}>
          <Audio src={staticFile(`last-signal-subq/${event.file}`)} volume={event.volume} />
        </Sequence>
      ))}
      {TIMELINE.voices.map((voice) => (
        <Sequence key={voice.id} from={voice.start} durationInFrames={voice.duration} name={`voice ${voice.id}`}>
          <Audio src={staticFile(`last-signal-subq/${voice.file}`)} volume={TIMELINE.voiceVolume} />
        </Sequence>
      ))}
      <Captions />
    </AbsoluteFill>
  );
};
