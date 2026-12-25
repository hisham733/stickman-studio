import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { ShotStack, clamp01, easeOut } from "../../../../ai_project/animation/remotion-ai-video/src/viral/engine";
import * as Art from "./art";
import { AUDIO_LINES, CAPTION_CHUNKS, SCENES, SFX_CUES, TOTAL_FRAMES } from "./timeline";
import { allShots } from "./shots";

const RECON_FROM = 2124;
const RECON_TO = 2382;
const TITLE_ONE_FROM = 4935;
const TITLE_ONE_TO = 5055;
const TITLE_TWO_FROM = 5055;
const TITLE_TWO_TO = 5184;
const FINAL_FROM = 5184;

const STRAPS: readonly { readonly from: number; readonly to: number; readonly place: string; readonly time: string }[] = [
  { from: 0, to: 900, place: "PORTLAND, OREGON", time: "NOVEMBER 24, 1971 · DUSK" },
  { from: 900, to: 1623, place: "FLIGHT 305", time: "IN FLIGHT · NOVEMBER 24, 1971" },
  { from: 1623, to: 1911, place: "SEATTLE, WASHINGTON", time: "NOVEMBER 24, 1971 · NIGHT" },
  { from: 1911, to: 2124, place: "AIRBORNE", time: "ORDERED DESTINATION: MEXICO CITY" },
  { from: 2124, to: 2382, place: "SOUTHWEST WASHINGTON", time: "NIGHT · RECONSTRUCTION" },
  { from: 2382, to: 3108, place: "THE SEARCH", time: "FBI INVESTIGATION · NORJAK" },
  { from: 3108, to: 3609, place: "COLUMBIA RIVER, WASHINGTON", time: "1980" },
  { from: 3609, to: 3762, place: "FBI LABORATORY", time: "EVIDENCE EXAMINATION · 1980" },
  { from: 3762, to: 3933, place: "EVIDENCE REVIEW", time: "QUESTIONS REMAIN" },
  { from: 3933, to: 4164, place: "THE CASE FILE", time: "UNSOLVED" },
  { from: 4164, to: 4314, place: "THE ARCHIVE", time: "SEATTLE · 2016" },
  { from: 4314, to: 4455, place: "EVIDENCE REVIEW", time: "THE CASE REMAINS OPEN" },
  { from: 4455, to: 4587, place: "THE SUSPECT", time: "NEVER POSITIVELY IDENTIFIED" },
  { from: 4587, to: 4710, place: "THE RANSOM", time: "EVIDENCE · COLUMBIA RIVER, 1980" },
  { from: 4710, to: 4935, place: "THE RIVER · THE FOREST", time: "NO ANSWERS" },
];

const handleFade = (frame: number): number => {
  if (frame < FINAL_FROM) return 1;
  const local = frame - FINAL_FROM;
  return 1 - clamp01((local - 190) / 22);
};

const StrapForFrame: React.FC<{ readonly frame: number }> = ({ frame }) => {
  const strap = STRAPS.find((s) => frame >= s.from && frame < s.to);
  if (!strap) return null;
  const local = frame - strap.from;
  const dur = strap.to - strap.from;
  const opacity = Math.min(1, clamp01(local / 10), clamp01((dur - local) / 10));
  return (
    <div style={{ opacity }}>
      <Art.Strap place={strap.place} time={strap.time} f={frame} />
    </div>
  );
};

const ReconstructionBadge: React.FC<{ readonly frame: number }> = ({ frame }) => {
  if (frame < RECON_FROM || frame >= RECON_TO) return null;
  const opacity = Math.min(1, clamp01((frame - RECON_FROM) / 10), clamp01((RECON_TO - frame) / 10));
  return (
    <div
      style={{
        position: "absolute",
        right: 54,
        top: 46,
        maxWidth: 380,
        opacity,
        padding: "11px 16px 12px",
        border: "1px solid rgba(244, 198, 109, 0.62)",
        borderRadius: 10,
        background: "rgba(4, 11, 17, 0.78)",
        boxShadow: "0 8px 28px rgba(0, 0, 0, 0.35)",
        textAlign: "right",
        color: Art.C.cream,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10 }}>
        <span style={{ fontSize: 21, fontWeight: 800, letterSpacing: 4, color: Art.C.gold }}>RECONSTRUCTION</span>
        <span style={{ width: 9, height: 9, background: Art.C.amber, transform: "rotate(45deg)", display: "inline-block" }} />
      </div>
      <div style={{ marginTop: 5, fontSize: 16, fontWeight: 600, letterSpacing: 0.5, lineHeight: 1.35, color: "#cfdbe2" }}>
        The jump and disappearance were never witnessed.
      </div>
    </div>
  );
};

const Captions: React.FC<{ readonly frame: number }> = ({ frame }) => {
  const chunk = CAPTION_CHUNKS.find((c) => frame >= c.start && frame < c.end);
  if (!chunk) return null;
  const local = frame - chunk.start;
  const enter = easeOut(clamp01(local / 5));
  const chars = chunk.words.reduce((n, w) => n + w.text.length, 0);
  const fontSize = chars > 23 ? 52 : chars > 17 ? 58 : 64;
  return (
    <div
      style={{
        position: "absolute",
        left: 54,
        right: 54,
        bottom: 126,
        display: "flex",
        justifyContent: "center",
        opacity: 0.35 + 0.65 * enter,
        transform: `translateY(${(1 - enter) * 12}px)`,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          maxWidth: 950,
          padding: "15px 28px 17px",
          borderRadius: 18,
          background: "rgba(3, 9, 14, 0.78)",
          border: "1px solid rgba(244, 198, 109, 0.24)",
          boxShadow: "0 10px 34px rgba(0, 0, 0, 0.42)",
          textAlign: "center",
          fontFamily: Art.SANS,
          fontWeight: 800,
          fontSize,
          lineHeight: 1.14,
          letterSpacing: 0.5,
          textTransform: "uppercase",
          textShadow: "0 3px 12px rgba(0, 0, 0, 0.85)",
        }}
      >
        {chunk.words.map((word, i) => {
          const active = frame >= word.start && frame < word.end;
          const color = active ? "#ffd97c" : word.highlight ? Art.C.gold : Art.C.white;
          return (
            <span key={`${word.start}-${i}`} style={{ color, display: "inline-block", margin: "0 8px" }}>
              {word.text}
            </span>
          );
        })}
      </div>
    </div>
  );
};

const TitleOne: React.FC<{ readonly frame: number }> = ({ frame }) => {
  if (frame < TITLE_ONE_FROM || frame >= TITLE_ONE_TO) return null;
  const local = frame - TITLE_ONE_FROM;
  const dur = TITLE_ONE_TO - TITLE_ONE_FROM;
  const enter = easeOut(clamp01(local / 12));
  const enterBig = easeOut(clamp01((local - 3) / 15));
  const leave = 1 - clamp01((local - (dur - 8)) / 7);
  const opacity = Math.min(enter, leave);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, opacity, pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 300,
          height: 600,
          background: "radial-gradient(ellipse at center, rgba(3, 9, 14, 0.62) 0%, rgba(3, 9, 14, 0.18) 58%, rgba(3, 9, 14, 0) 80%)",
        }}
      />
      <div style={{ position: "absolute", left: 40, right: 40, top: 384, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
        <div
          style={{
            fontFamily: Art.SANS,
            fontWeight: 800,
            fontSize: 40,
            letterSpacing: 13,
            color: Art.C.gold,
            opacity: enter,
            transform: `translateY(${(1 - enter) * 18}px)`,
            textShadow: "0 3px 16px rgba(0, 0, 0, 0.9)",
          }}
        >
          WHO WAS
        </div>
        <div
          style={{
            marginTop: 4,
            fontFamily: Art.DISPLAY,
            fontSize: 156,
            lineHeight: 0.98,
            letterSpacing: 2,
            color: Art.C.white,
            opacity: enterBig,
            transform: `translateY(${(1 - enterBig) * 26}px) scale(${0.94 + 0.06 * enterBig})`,
            textShadow: "0 8px 34px rgba(0, 0, 0, 0.9), 0 0 26px rgba(244, 198, 109, 0.2)",
          }}
        >
          D.B. COOPER?
        </div>
        <div style={{ marginTop: 20, width: 250 * enterBig, height: 4, background: Art.C.amber, opacity: 0.9 }} />
        <div
          style={{
            marginTop: 20,
            fontFamily: Art.SANS,
            fontWeight: 700,
            fontSize: 22,
            letterSpacing: 5,
            color: Art.C.cream,
            opacity: enterBig * 0.88,
          }}
        >
          ONE NIGHT · ONE JUMP · NO ANSWERS
        </div>
      </div>
    </div>
  );
};

const TitleTwo: React.FC<{ readonly frame: number }> = ({ frame }) => {
  if (frame < TITLE_TWO_FROM || frame >= TITLE_TWO_TO) return null;
  const local = frame - TITLE_TWO_FROM;
  const dur = TITLE_TWO_TO - TITLE_TWO_FROM;
  const leave = 1 - clamp01((local - (dur - 8)) / 7);
  const lines = [
    { text: "WHAT REALLY", size: 122, delay: 0, color: Art.C.white },
    { text: "HAPPENED", size: 146, delay: 9, color: Art.C.white },
    { text: "THAT NIGHT?", size: 122, delay: 18, color: Art.C.gold },
  ] as const;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, opacity: leave, pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 340,
          height: 660,
          background: "radial-gradient(ellipse at center, rgba(3, 9, 14, 0.68) 0%, rgba(3, 9, 14, 0.24) 56%, rgba(3, 9, 14, 0) 82%)",
        }}
      />
      <div style={{ position: "absolute", left: 40, right: 40, top: 366, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
        <div
          style={{
            fontFamily: Art.SANS,
            fontWeight: 800,
            fontSize: 22,
            letterSpacing: 8,
            color: Art.C.amber,
            opacity: easeOut(clamp01(local / 10)),
            marginBottom: 24,
          }}
        >
          THE UNANSWERED QUESTION
        </div>
        {lines.map((line) => {
          const p = easeOut(clamp01((local - line.delay) / 14));
          return (
            <div
              key={line.text}
              style={{
                fontFamily: Art.DISPLAY,
                fontSize: line.size,
                lineHeight: 0.96,
                letterSpacing: 3,
                color: line.color,
                opacity: p,
                transform: `translateY(${(1 - p) * 30}px) scale(${0.94 + 0.06 * p})`,
                textShadow: "0 8px 34px rgba(0, 0, 0, 0.92), 0 0 24px rgba(230, 169, 74, 0.16)",
              }}
            >
              {line.text}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const FinalCard: React.FC<{ readonly frame: number }> = ({ frame }) => {
  if (frame < FINAL_FROM) return null;
  const local = frame - FINAL_FROM;
  const leave = 1 - clamp01((local - 190) / 22);
  const mast = easeOut(clamp01((local - 6) / 16));
  const l1 = easeOut(clamp01((local - 10) / 18));
  const l2 = easeOut(clamp01((local - 18) / 18));
  const l3 = easeOut(clamp01((local - 26) / 20));
  const sub = easeOut(clamp01((local - 46) / 22));
  const note = easeOut(clamp01((local - 62) / 24));
  const rule = easeOut(clamp01((local - 36) / 22));
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, opacity: leave, pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
          background: "radial-gradient(ellipse at 50% 56%, rgba(2, 8, 12, 0.56) 0%, rgba(2, 8, 12, 0.22) 48%, rgba(2, 8, 12, 0) 78%)",
        }}
      />
      <div style={{ position: "absolute", left: 44, right: 44, top: 190, textAlign: "center" }}>
        <div style={{ opacity: mast, transform: `translateY(${(1 - mast) * 12}px)` }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 18 }}>
            <span style={{ width: 52, height: 2, background: "rgba(244, 198, 109, 0.7)" }} />
            <span style={{ fontFamily: Art.SANS, fontWeight: 800, fontSize: 21, letterSpacing: 6, color: Art.C.gold }}>
              D.B. COOPER · FLIGHT 305 · NOVEMBER 24, 1971
            </span>
            <span style={{ width: 52, height: 2, background: "rgba(244, 198, 109, 0.7)" }} />
          </div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 40, right: 40, top: 588, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
        {[
          { text: "THE CASE", p: l1, color: Art.C.white },
          { text: "REMAINS", p: l2, color: Art.C.white },
          { text: "UNSOLVED.", p: l3, color: Art.C.gold },
        ].map((line) => (
          <div
            key={line.text}
            style={{
              fontFamily: Art.DISPLAY,
              fontSize: 168,
              lineHeight: 0.94,
              letterSpacing: 5,
              color: line.color,
              opacity: line.p,
              transform: `translateY(${(1 - line.p) * 30}px) scale(${0.95 + 0.05 * line.p})`,
              textShadow: "0 10px 42px rgba(0, 0, 0, 0.95), 0 0 32px rgba(0, 0, 0, 0.7)",
              width: "100%",
            }}
          >
            {line.text}
          </div>
        ))}
        <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 34, opacity: rule, width: 560 * rule + 1 }}>
          <span style={{ flex: 1, height: 2, background: "rgba(244, 198, 109, 0.56)" }} />
          <span style={{ width: 12, height: 12, background: Art.C.amber, transform: "rotate(45deg)" }} />
          <span style={{ flex: 1, height: 2, background: "rgba(244, 198, 109, 0.56)" }} />
        </div>
        <div
          style={{
            marginTop: 28,
            opacity: sub,
            transform: `translateY(${(1 - sub) * 16}px)`,
            fontFamily: Art.SANS,
            fontWeight: 800,
            fontSize: 30,
            letterSpacing: 5,
            color: Art.C.gold,
            textShadow: "0 3px 14px rgba(0, 0, 0, 0.9)",
          }}
        >
          THE MAN WHO VANISHED WITH $200,000
        </div>
        <div
          style={{
            marginTop: 14,
            opacity: sub * 0.9,
            fontFamily: Art.SANS,
            fontWeight: 600,
            fontSize: 21,
            letterSpacing: 4,
            color: "#bccbd3",
          }}
        >
          THE D.B. COOPER MYSTERY · 1971 – PRESENT
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 92,
          right: 92,
          bottom: 74,
          opacity: note,
          transform: `translateY(${(1 - note) * 12}px)`,
          textAlign: "center",
          borderTop: "1px solid rgba(244, 198, 109, 0.28)",
          paddingTop: 16,
        }}
      >
        <div style={{ fontFamily: Art.SANS, fontWeight: 800, fontSize: 15, letterSpacing: 5, color: Art.C.amber, marginBottom: 6 }}>
          DRAMATIZED RECONSTRUCTION
        </div>
        <div style={{ fontFamily: Art.SANS, fontWeight: 500, fontSize: 20, lineHeight: 1.45, color: "#b8c6ce", letterSpacing: 0.4 }}>
          Dialogue is drawn from public accounts and official case summaries. The jump and disappearance were never witnessed.
        </div>
      </div>
    </div>
  );
};

export const CooperDocumentary: React.FC = () => {
  const frame = useCurrentFrame();
  const finalFade = frame >= FINAL_FROM ? 1 - clamp01((frame - (FINAL_FROM + 190)) / 22) : 1;
  return (
    <AbsoluteFill style={{ backgroundColor: Art.C.midnight }}>
      <Art.DocSvgFrame>
        <ShotStack f={frame} shots={allShots()} end={TOTAL_FRAMES} />
        <Art.Vignette />
      </Art.DocSvgFrame>

      <div style={{ position: "absolute", inset: 0, overflow: "hidden", fontFamily: Art.SANS, color: Art.C.white }}>
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(180deg, rgba(3, 8, 14, 0.44) 0%, rgba(3, 8, 14, 0) 17%, rgba(3, 8, 14, 0) 76%, rgba(3, 8, 14, 0.58) 100%)",
            pointerEvents: "none",
          }}
        />
        <div style={{ opacity: handleFade(frame) * finalFade }}>
          <Art.Handle f={frame} opacity={0.94} />
        </div>
        {frame < TITLE_ONE_FROM ? <StrapForFrame frame={frame} /> : null}
        <ReconstructionBadge frame={frame} />
        {frame < TITLE_ONE_FROM ? <Captions frame={frame} /> : null}
        <TitleOne frame={frame} />
        <TitleTwo frame={frame} />
        <FinalCard frame={frame} />
      </div>

      {AUDIO_LINES.filter((line) => !line.marker).map((line) => (
        <Sequence key={`voice-${line.n}`} from={line.start} durationInFrames={Math.max(1, line.frames)} name={`voice ${line.n}`}>
          <Audio src={staticFile(`cooper-documentary/voices/${line.file}`)} volume={1} />
        </Sequence>
      ))}

      {SCENES.map((scene) => {
        const duration = scene.end - scene.start;
        const base = scene.id.startsWith("s6_") ? 0.19 : 0.16;
        return (
          <Sequence key={scene.id} from={scene.start} durationInFrames={duration} name={`music ${scene.id}`}>
            <Audio
              src={staticFile(`cooper-documentary/music/${scene.music}`)}
              volume={(f) => {
                const fadeIn = clamp01(f / 22);
                const fadeOut = clamp01((duration - f) / (scene.id.startsWith("s6_") ? 86 : 28));
                return base * fadeIn * fadeOut;
              }}
            />
          </Sequence>
        );
      })}

      {SFX_CUES.map((cue, i) => (
        <Sequence key={`sfx-${i}`} from={cue.at} durationInFrames={150} name={`sfx ${cue.sound}`}>
          <Audio src={staticFile(`cooper-documentary/sfx/${cue.sound}`)} volume={cue.volume} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
