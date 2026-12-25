import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { ShotStack, clamp01, easeOut } from "../../../../ai_project/animation/remotion-ai-video/src/viral/engine";
import * as Art from "./art";
import { AUDIO_LINES, CAPTION_CHUNKS, SCENES, SFX_CUES, TOTAL_FRAMES } from "./timeline";
import { allShots } from "./shots";

const SHOTS = allShots();
const OPENING_TO = 82;
const FINAL_FROM = 5180;
const T1_FROM = 5238;
const T1_TO = 5298;
const T2_FROM = 5288;

const STRAPS: readonly { readonly from: number; readonly to: number; readonly place: string; readonly time: string }[] = [
  { from: 70, to: 840, place: "FOREST ROAD", time: "2:17 AM · NO SIGNAL" },
  { from: 840, to: 1590, place: "THE MAN IN THE ROAD", time: "2:17 AM · HE DOESN'T MOVE" },
  { from: 1590, to: 2550, place: "ABANDONED GAS STATION", time: "NO POWER · NO SIGNAL" },
  { from: 2550, to: 3360, place: "SECURITY ROOM", time: "RECORDING · 02:17 AM" },
  { from: 3360, to: 4200, place: "THE PHONE ROOM", time: "EVERY CALL · A DIFFERENT DATE" },
  { from: 4200, to: 5180, place: "THE FINAL CALL", time: "27 YEARS FROM NOW" },
];

const StrapForFrame: React.FC<{ readonly frame: number }> = ({ frame }) => {
  const strap = STRAPS.find((s) => frame >= s.from && frame < s.to);
  if (!strap) return null;
  const local = frame - strap.from;
  const dur = strap.to - strap.from;
  const opacity = Math.min(1, clamp01(local / 12), clamp01((dur - local) / 12));
  return (
    <div style={{ opacity }}>
      <Art.Strap place={strap.place} time={strap.time} f={frame} />
    </div>
  );
};

const RecCorner: React.FC<{ readonly frame: number }> = ({ frame }) => {
  if (frame < OPENING_TO || frame >= FINAL_FROM) return null;
  const blink = 0.35 + 0.65 * Math.abs(Math.sin(frame * 0.14));
  return (
    <div style={{ position: "absolute", right: 54, top: 46, display: "flex", alignItems: "center", gap: 10, fontFamily: Art.MONO, fontSize: 18, color: Art.C.bone, letterSpacing: 2.5, textShadow: "0 2px 10px #000", opacity: 0.84 }}>
      <span style={{ width: 10, height: 10, borderRadius: 10, background: Art.C.red, opacity: blink, boxShadow: "0 0 10px rgba(204,65,59,.8)" }} />
      <span>REC</span>
      <span style={{ color: "#91a6a9" }}>·</span>
      <span style={{ color: "#b8c8c8" }}>02:17 AM</span>
    </div>
  );
};

const Captions: React.FC<{ readonly frame: number }> = ({ frame }) => {
  const chunk = CAPTION_CHUNKS.find((c) => frame >= c.start && frame < c.end);
  if (!chunk) return null;
  const local = frame - chunk.start;
  const enter = easeOut(clamp01(local / 5));
  const chars = chunk.words.reduce((n, w) => n + w.text.length, 0);
  const fontSize = chars > 25 ? 46 : chars > 22 ? 49 : chars > 19 ? 53 : chars > 16 ? 57 : chars > 12 ? 62 : 67;
  return (
    <div
      style={{
        position: "absolute",
        left: 54,
        right: 54,
        bottom: 128,
        display: "flex",
        justifyContent: "center",
        opacity: 0.35 + 0.65 * enter,
        transform: `translateY(${(1 - enter) * 12}px)`,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          maxWidth: 976,
          padding: "15px 22px 18px",
          borderRadius: 16,
          background: "rgba(2, 7, 10, 0.82)",
          border: "1px solid rgba(233, 170, 69, 0.26)",
          borderTop: "3px solid rgba(204, 65, 59, 0.62)",
          boxShadow: "0 12px 38px rgba(0, 0, 0, 0.52)",
          textAlign: "center",
          fontFamily: Art.SANS,
          fontWeight: 800,
          fontSize,
          lineHeight: 1.13,
          letterSpacing: 0.6,
          textTransform: "uppercase",
          textShadow: "0 3px 12px rgba(0, 0, 0, 0.9)",
        }}
      >
        {chunk.words.map((word, i) => {
          const active = frame >= word.start && frame < word.end;
          const color = active ? "#ffd27a" : word.highlight ? Art.C.amber : Art.C.bone;
          return (
            <span key={`${word.start}-${i}`} style={{ color, display: "inline-block", margin: "0 7px" }}>
              {word.text}
            </span>
          );
        })}
      </div>
    </div>
  );
};

const OpeningTitle: React.FC<{ readonly frame: number }> = ({ frame }) => {
  if (frame >= OPENING_TO) return null;
  const enter = easeOut(clamp01(frame / 14));
  const enter2 = easeOut(clamp01((frame - 4) / 16));
  const leave = 1 - clamp01((frame - 56) / 22);
  const opacity = Math.min(enter, leave);
  return (
    <div style={{ position: "absolute", inset: 0, opacity, pointerEvents: "none" }}>
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 42%, rgba(2,7,10,.88) 0%, rgba(2,7,10,.56) 46%, rgba(2,7,10,.08) 78%)" }} />
      <div style={{ position: "absolute", left: 40, right: 40, top: 488, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
        <div style={{ fontFamily: Art.SANS, fontWeight: 700, fontSize: 20, letterSpacing: 9, color: Art.C.amber, opacity: enter, textShadow: "0 2px 12px #000", marginBottom: 28 }}>
          STICKMAN STUDIO PRESENTS
        </div>
        <div style={{ fontFamily: Art.DISPLAY, fontSize: 133, lineHeight: 0.9, letterSpacing: 5, color: Art.C.bone, opacity: enter2, transform: `translateY(${(1 - enter2) * 24}px)`, textShadow: "0 10px 36px rgba(0,0,0,.95)" }}>
          THE LAST
        </div>
        <div style={{ fontFamily: Art.DISPLAY, fontSize: 198, lineHeight: 0.9, letterSpacing: 6, color: Art.C.red, opacity: enter2, transform: `translateY(${(1 - enter2) * 28}px) scale(${0.96 + 0.04 * enter2})`, textShadow: "0 0 46px rgba(204,65,59,.38), 0 10px 42px rgba(0,0,0,.95)" }}>
          SIGNAL
        </div>
        <div style={{ marginTop: 28, display: "flex", alignItems: "center", gap: 18, opacity: enter2 }}>
          <span style={{ width: 92, height: 2, background: Art.C.amber, opacity: 0.7 }} />
          <span style={{ width: 10, height: 10, background: Art.C.amber, transform: "rotate(45deg)" }} />
          <span style={{ width: 92, height: 2, background: Art.C.amber, opacity: 0.7 }} />
        </div>
        <div style={{ marginTop: 24, fontFamily: Art.SANS, fontWeight: 800, fontSize: 28, letterSpacing: 5, color: Art.C.bone, opacity: enter2 * 0.94, textShadow: "0 3px 14px #000" }}>
          PART 1 · <span style={{ color: Art.C.gold }}>DON'T ANSWER THE PHONE</span>
        </div>
      </div>
    </div>
  );
};

const TitleOne: React.FC<{ readonly frame: number }> = ({ frame }) => {
  if (frame < T1_FROM || frame >= T1_TO) return null;
  const local = frame - T1_FROM;
  const dur = T1_TO - T1_FROM;
  const enter = easeOut(clamp01(local / 12));
  const big = easeOut(clamp01((local - 3) / 15));
  const leave = 1 - clamp01((local - (dur - 9)) / 9);
  const opacity = Math.min(enter, leave);
  return (
    <div style={{ position: "absolute", inset: 0, opacity, pointerEvents: "none" }}>
      <div style={{ position: "absolute", left: 40, right: 40, top: 700, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
        <div style={{ fontFamily: Art.SANS, fontWeight: 800, fontSize: 26, letterSpacing: 11, color: Art.C.amber, opacity: enter, textShadow: "0 2px 12px #000" }}>
          THE SIGNAL IS NOT FINISHED
        </div>
        <div style={{ marginTop: 28, fontFamily: Art.DISPLAY, fontSize: 112, lineHeight: 0.94, letterSpacing: 6, color: Art.C.bone, opacity: big, transform: `translateY(${(1 - big) * 18}px)`, textShadow: "0 8px 34px rgba(0,0,0,.95)" }}>
          TO BE
        </div>
        <div style={{ fontFamily: Art.DISPLAY, fontSize: 158, lineHeight: 0.94, letterSpacing: 5, color: Art.C.red, opacity: big, transform: `translateY(${(1 - big) * 24}px) scale(${0.95 + 0.05 * big})`, textShadow: "0 0 40px rgba(204,65,59,.3), 0 10px 38px rgba(0,0,0,.95)" }}>
          CONTINUED...
        </div>
      </div>
    </div>
  );
};

const TitleTwo: React.FC<{ readonly frame: number }> = ({ frame }) => {
  if (frame < T2_FROM) return null;
  const local = frame - T2_FROM;
  const a = easeOut(clamp01(local / 16));
  const b = easeOut(clamp01((local - 7) / 18));
  const c = easeOut(clamp01((local - 14) / 18));
  const d = easeOut(clamp01((local - 24) / 20));
  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <div style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse at 50% 48%, rgba(12,24,29,.62) 0%, rgba(2,7,10,.85) 55%, rgba(1,2,3,.98) 100%)" }} />
      <div style={{ position: "absolute", left: 40, right: 40, top: 560, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
        <div style={{ fontFamily: Art.SANS, fontWeight: 800, fontSize: 34, letterSpacing: 10, color: Art.C.amber, opacity: a, transform: `translateY(${(1 - a) * 14}px)`, textShadow: "0 3px 16px #000" }}>
          THE CALL CAME FROM
        </div>
        <div style={{ marginTop: 22, fontFamily: Art.DISPLAY, fontSize: 186, lineHeight: 0.92, letterSpacing: 5, color: Art.C.bone, opacity: b, transform: `translateY(${(1 - b) * 26}px) scale(${0.95 + 0.05 * b})`, textShadow: "0 10px 42px rgba(0,0,0,.98), 0 0 38px rgba(204,65,59,.19)" }}>
          27 YEARS
        </div>
        <div style={{ marginTop: 4, fontFamily: Art.DISPLAY, fontSize: 104, lineHeight: 0.96, letterSpacing: 5, color: Art.C.red, opacity: c, transform: `translateY(${(1 - c) * 22}px)`, textShadow: "0 0 38px rgba(204,65,59,.34), 0 8px 30px rgba(0,0,0,.96)" }}>
          IN THE FUTURE.
        </div>
        <div style={{ marginTop: 48, display: "flex", alignItems: "center", gap: 18, opacity: d, width: 520 * d + 1 }}>
          <span style={{ flex: 1, height: 2, background: "rgba(233,170,69,.6)" }} />
          <span style={{ width: 12, height: 12, background: Art.C.red, transform: "rotate(45deg)" }} />
          <span style={{ flex: 1, height: 2, background: "rgba(233,170,69,.6)" }} />
        </div>
        <div style={{ marginTop: 30, fontFamily: Art.SANS, fontWeight: 700, fontSize: 22, letterSpacing: 7, color: "#a9bdbe", opacity: d }}>
          THE LAST SIGNAL · PART 1
        </div>
        <div style={{ marginTop: 14, fontFamily: Art.SANS, fontWeight: 800, fontSize: 25, letterSpacing: 5, color: Art.C.amber, opacity: d * 0.92 }}>
          DON'T ANSWER THE PHONE.
        </div>
      </div>
    </div>
  );
};

export const TheLastSignal: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ backgroundColor: Art.C.ink }}>
      <Art.DocSvgFrame>
        <ShotStack f={frame} shots={SHOTS} end={TOTAL_FRAMES} />
        <Art.Vignette />
      </Art.DocSvgFrame>

      <div style={{ position: "absolute", inset: 0, overflow: "hidden", fontFamily: Art.SANS, color: Art.C.bone }}>
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(1,5,8,.46) 0%, rgba(1,5,8,0) 16%, rgba(1,5,8,0) 76%, rgba(1,5,8,.62) 100%)", pointerEvents: "none" }} />
        {frame >= OPENING_TO && frame < FINAL_FROM ? <Art.Handle f={frame} opacity={0.94} /> : null}
        <RecCorner frame={frame} />
        <StrapForFrame frame={frame} />
        <Captions frame={frame} />
        <OpeningTitle frame={frame} />
        <TitleOne frame={frame} />
        <TitleTwo frame={frame} />
      </div>

      {/* Voice performances */}
      {AUDIO_LINES.map((line) => (
        <Sequence key={`v-${line.n}`} from={line.start} durationInFrames={Math.max(1, line.frames)} name={`voice ${line.n} · ${line.speaker}`}>
          <Audio src={staticFile(`last-signal-part1/voices/${line.file}`)} volume={1} />
        </Sequence>
      ))}

      {/* Scene music beds with final-title swell */}
      {SCENES.map((scene) => {
        const duration = scene.end - scene.start;
        const base = scene.id.startsWith("s6_") ? 0.38 : 0.36;
        return (
          <Sequence key={scene.id} from={scene.start} durationInFrames={duration} name={`music ${scene.id}`}>
            <Audio
              src={staticFile(`last-signal-part1/music/${scene.music}`)}
              volume={(f) => {
                const fadeIn = clamp01(f / 24);
                const fadeOut = clamp01((duration - f) / (scene.id.startsWith("s6_") ? 16 : 28));
                let g = base;
                if (scene.id.startsWith("s6_")) {
                  const into = clamp01((f - 972) / 24);
                  g = base + (0.62 - base) * into;
                }
                return g * fadeIn * fadeOut;
              }}
            />
          </Sequence>
        );
      })}

      {/* Forest ambience under the whole episode */}
      <Sequence from={0} durationInFrames={TOTAL_FRAMES} name="forest ambience">
        <Audio
          src={staticFile("last-signal-part1/sfx/forest_ambience.mp3")}
          volume={(f) => {
            const zone = f < 1590 ? 0.10 : f < 4200 ? 0.062 : f < 5180 ? 0.075 : 0.045;
            const edge = clamp01(f / 30) * clamp01((TOTAL_FRAMES - f) / 70);
            return zone * edge;
          }}
        />
      </Sequence>

      {/* Car engine for the road + braking sequence */}
      <Sequence from={0} durationInFrames={922} name="car engine">
        <Audio
          src={staticFile("last-signal-part1/sfx/car_engine.mp3")}
          volume={(f) => 0.15 * clamp01(f / 22) * clamp01((922 - f) / 42)}
        />
      </Sequence>

      {/* Sound effects */}
      {SFX_CUES.map((cue, i) => (
        <Sequence key={`fx-${i}-${cue.at}`} from={cue.at} durationInFrames={150} name={`sfx ${cue.sound}`}>
          <Audio src={staticFile(`last-signal-part1/sfx/${cue.sound}`)} volume={cue.volume} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
