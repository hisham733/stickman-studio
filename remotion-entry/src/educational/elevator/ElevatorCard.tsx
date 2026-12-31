import {AbsoluteFill} from "remotion";

type Props = {
  frame: number;
  duration: number;
  label: string;
  heading: string;
  first: string;
  second: string;
  language?: string;
};

// Same studio visual identity as CinemaCard, with a compact lower third so the
// tall elevator cutaway stays visible above the narration lines.
export function ElevatorCard({frame, duration, label, heading, first, second, language = "ar"}: Props) {
  return (
    <AbsoluteFill
      style={{
        textAlign: "center", fontFamily: "'Noto Sans Arabic', sans-serif", fontWeight: 700,
        color: "white", textShadow: "0 2px 10px #00101f, 0 0 24px #00101f",
        opacity: Math.min(1, (frame + 1) / 8),
        background: "linear-gradient(#030912d6, transparent 19%, transparent 79%, #030912c4 89%, #030912f0)",
      }}
    >
      <div dir="ltr" lang="en" style={{marginTop: 118, color: "#71ddff", fontSize: 37}}>{label}</div>
      <div style={{margin: "20px auto", width: 105, height: 5, background: "#ffa34a"}}/>
      <div lang={language} dir="rtl" style={{fontSize: 62}}>{heading}</div>
      <div
        lang={language}
        dir="rtl"
        style={{position: "absolute", top: 1632, left: "4%", width: "92%", fontSize: 41, lineHeight: 1.55}}
      >
        <div>{first}</div>
        <div style={{color: "#92e5ff"}}>{second}</div>
      </div>
    </AbsoluteFill>
  );
}
