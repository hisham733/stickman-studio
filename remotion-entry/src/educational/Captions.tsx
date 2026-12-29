import { ink } from "./Workbench";

export function Captions({ text, frame, y }: { text: string; frame: number; y: number }) {
  const words = text.trim().split(/\s+/);
  const visible = words.slice(0, 1 + Math.floor(frame / 4)).join(" ");
  const lift = Math.max(0, 4 - frame) * 2;
  return (
    <g transform={`translate(540 ${y + lift})`} textAnchor="middle"
      fontFamily="'Fredoka', 'Arial Rounded MT Bold', 'Nunito', 'Ubuntu Sans', 'DejaVu Sans', sans-serif"
      fontWeight="900" fontSize="56" strokeLinejoin="round" strokeWidth="10" paintOrder="stroke">
      <text y="5" fill={ink} stroke={ink} opacity=".28">{visible}</text>
      <text fill="white" stroke={ink}>{visible}</text>
    </g>
  );
}
