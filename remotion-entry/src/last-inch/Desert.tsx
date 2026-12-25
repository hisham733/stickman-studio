import React from "react";
import { clamp, rand, wobble } from "./lib";
import { Motes, WindStreaks, glowPulse } from "./Atmosphere";

export type DesertVariant = "warm" | "dusk" | "night" | "ember";

const PALETTES: Record<
  DesertVariant,
  { sky: string; far: string; mid: string; near: string; ground: string; rim: string; haze: string; duneLight: string; mesa: string }
> = {
  warm: {
    sky: "url(#liSkyWarm)",
    far: "#98564b",
    mid: "#6f3f3c",
    near: "#4b2b2d",
    ground: "url(#liGround)",
    rim: "#f1ad72",
    haze: "#ffd49a",
    duneLight: "#d88b60",
    mesa: "url(#liMesaGrad)",
  },
  dusk: {
    sky: "url(#liSkyDusk)",
    far: "#69455e",
    mid: "#46304c",
    near: "#2e2039",
    ground: "url(#liGround)",
    rim: "#c98773",
    haze: "#f3a177",
    duneLight: "#a86a74",
    mesa: "#31233f",
  },
  night: {
    sky: "url(#liSkyNight)",
    far: "#25335f",
    mid: "#19234a",
    near: "#111832",
    ground: "url(#liGroundCool)",
    rim: "#7f91c3",
    haze: "#91a5d8",
    duneLight: "#55679c",
    mesa: "#111832",
  },
  ember: {
    sky: "url(#liSkyEmber)",
    far: "#8a4640",
    mid: "#5c2c33",
    near: "#371b27",
    ground: "url(#liGround)",
    rim: "#e48c5e",
    haze: "#ffb078",
    duneLight: "#c47356",
    mesa: "#3b1f31",
  },
};

const mesaFar = (baseY: number): string => {
  const pts: Array<[number, number]> = [];
  const heights = [120, 92, 150, 70, 108, 182, 84, 142, 112, 64, 160, 96];
  let x = -80;
  pts.push([x, baseY + 80]);
  heights.forEach((h, i) => {
    const w = 78 + rand(i * 3.7 + 2) * 52;
    const top = baseY - h;
    pts.push([x + w * 0.12, top + 24]);
    pts.push([x + w * 0.2, top]);
    pts.push([x + w * 0.78, top - 4 + rand(i + 4) * 8]);
    pts.push([x + w * 0.9, top + 26]);
    x += w;
  });
  pts.push([x + 160, baseY + 80]);
  return `M ${pts.map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`).join(" L ")} Z`;
};

const mesaNear = (baseY: number): string => {
  const pts: Array<[number, number]> = [];
  const heights = [60, 108, 68, 120, 88, 64];
  let x = 40;
  pts.push([x, baseY + 60]);
  heights.forEach((h, i) => {
    const w = 148 + rand(i * 5.3 + 11) * 88;
    const top = baseY - h;
    pts.push([x + w * 0.18, top + 16]);
    pts.push([x + w * 0.28, top]);
    pts.push([x + w * 0.72, top - 4]);
    pts.push([x + w * 0.84, top + 22]);
    x += w;
  });
  pts.push([x + 140, baseY + 60]);
  return `M ${pts.map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`).join(" L ")} Z`;
};

export const DesertBackdrop: React.FC<{
  frame: number;
  variant?: DesertVariant;
  groundY?: number;
  horizon?: number;
  sunX?: number;
  sunY?: number;
  sunScale?: number;
  showSun?: boolean;
  sunOpacity?: number;
  stars?: number;
  moon?: boolean;
  motes?: number;
  motesColor?: string;
  streaks?: boolean;
  shiftX?: number;
  goldGlow?: { x: number; y: number; r: number; opacity?: number };
  embers?: boolean;
  paleSky?: number;
}> = ({
  frame,
  variant = "warm",
  groundY = 1310,
  horizon = 850,
  sunX = 760,
  sunY = 735,
  sunScale = 1,
  showSun = true,
  sunOpacity = 1,
  stars,
  moon = false,
  motes = 42,
  motesColor = "#ffd8a4",
  streaks = true,
  shiftX = 0,
  goldGlow,
  embers = false,
  paleSky = 0,
}) => {
  const p = PALETTES[variant];
  const starCount = stars ?? (variant === "night" ? 74 : variant === "dusk" ? 28 : 0);
  const shift = shiftX * 0.35;
  const foregroundTop = 1500;

  return (
    <g>
      <rect x={-100} y={-100} width={1280} height={2120} fill={p.sky} />
      {paleSky > 0 && <rect x={-100} y={-100} width={1280} height={horizon + 140} fill="#ffe6bd" opacity={paleSky} />}

      {/* stars */}
      {Array.from({ length: starCount }, (_, i) => {
        const sx = rand(i * 5.1 + 1) * 1160 - 40;
        const sy = 20 + Math.pow(rand(i * 7.3 + 2), 1.4) * (horizon - 160);
        const r = 0.7 + Math.pow(rand(i * 3.9 + 3), 3) * 2.1;
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(frame * 0.025 + i * 2.17));
        return <circle key={i} cx={sx} cy={sy} r={r} fill="#f2f0e8" opacity={(0.28 + 0.55 * rand(i + 9)) * tw} />;
      })}

      {/* moon */}
      {moon && (
        <g transform="translate(805 300)" opacity={0.92}>
          <circle r={180} fill="url(#liMoonGlow)" />
          <circle r={49} fill="#e8e4d5" />
          <circle cx={-18} cy={-8} r={44} fill={variant === "night" ? "#0a1230" : "#171a3a"} />
          <circle cx={18} cy={12} r={48} fill="url(#liMoonGlow)" opacity={0.1} />
        </g>
      )}

      {/* sun */}
      {showSun && (
        <g transform={`translate(${sunX + shift} ${sunY})`} opacity={sunOpacity}>
          <circle r={520 * sunScale} fill="url(#liSunHalo)" opacity={0.82} />
          <circle r={178 * sunScale} fill="url(#liSunHalo)" opacity={0.5} />
          <circle r={108 * sunScale} fill="url(#liSunDisc)" />
          <ellipse cx={0} cy={46 * sunScale} rx={190 * sunScale} ry={13 * sunScale} fill="#e69762" opacity={0.42} />
          <ellipse cx={0} cy={78 * sunScale} rx={260 * sunScale} ry={10 * sunScale} fill="#d78960" opacity={0.3} />
        </g>
      )}

      {/* high clouds */}
      <g opacity={variant === "night" ? 0.38 : 0.55}>
        <ellipse cx={180 + shift * 0.4} cy={horizon - 290} rx={310} ry={22} fill={variant === "night" ? "#27315a" : "#4d2e45"} filter="url(#liBlur8)" />
        <ellipse cx={760 + shift * 0.5} cy={horizon - 360} rx={250} ry={16} fill={variant === "night" ? "#222c54" : "#5e3447"} opacity={0.8} filter="url(#liBlur8)" />
        <ellipse cx={420 + shift * 0.6} cy={horizon - 180} rx={370} ry={18} fill={variant === "night" ? "#35446f" : "#d18569"} opacity={0.55} filter="url(#liBlur8)" />
      </g>

      {/* mesas */}
      <g transform={`translate(${shift * 0.5} 0)`} opacity={0.9}>
        <path d={mesaFar(horizon + 34)} fill={p.far} opacity={0.78} />
        <path d={mesaNear(horizon + 96)} fill={p.mesa} opacity={0.92} />
      </g>
      {/* horizon haze */}
      <rect x={-80} y={horizon - 160} width={1240} height={300} fill="url(#liHaze)" opacity={variant === "night" ? 0.34 : 0.88} />

      {/* far dunes */}
      <g transform={`translate(${shift * 0.3} 0)`}>
        <path
          d={`M -100 ${horizon + 104} C 80 ${horizon + 30}, 250 ${horizon + 70}, 460 ${horizon + 122} S 760 ${horizon + 52}, 900 ${horizon + 92} S 1120 ${horizon + 60}, 1200 ${horizon + 116} L 1200 1940 L -100 1940 Z`}
          fill={p.far}
        />
        <path
          d={`M -100 ${horizon + 104} C 80 ${horizon + 30}, 250 ${horizon + 70}, 460 ${horizon + 122}`}
          fill="none"
          stroke={p.rim}
          strokeWidth={4}
          opacity={0.34}
        />
      </g>
      <g transform={`translate(${shift * 0.55} 0)`}>
        <path
          d={`M -100 ${horizon + 230} C 120 ${horizon + 150}, 310 ${horizon + 260}, 520 ${horizon + 226} S 820 ${horizon + 140}, 1040 ${horizon + 214} S 1180 ${horizon + 190}, 1220 ${horizon + 190} L 1220 1940 L -100 1940 Z`}
          fill={p.mid}
        />
        <path
          d={`M -100 ${horizon + 230} C 120 ${horizon + 150}, 310 ${horizon + 260}, 520 ${horizon + 226}`}
          fill="none"
          stroke={p.duneLight}
          strokeWidth={5}
          opacity={0.28}
        />
        <path d={`M 640 ${horizon + 214} C 760 ${horizon + 174}, 900 ${horizon + 188}, 1040 ${horizon + 214}`} fill="none" stroke={p.rim} strokeWidth={3} opacity={0.22} />
      </g>
      <path
        d={`M -100 ${groundY - 80} C 100 ${groundY - 170}, 300 ${groundY - 82}, 520 ${groundY - 118} S 800 ${groundY - 182}, 1000 ${groundY - 108} S 1160 ${groundY - 70}, 1220 ${groundY - 94} L 1220 1940 L -100 1940 Z`}
        fill={p.near}
      />

      {/* main ground plateau */}
      <g>
        <path
          d={`M -100 ${groundY + 46} C 40 ${groundY + 12}, 150 ${groundY - 2}, 300 ${groundY} L 820 ${groundY + 2} C 960 ${groundY + 6}, 1050 ${groundY + 22}, 1180 ${groundY + 40} L 1180 1960 L -100 1960 Z`}
          fill={p.ground}
        />
        <path
          d={`M -100 ${groundY + 46} C 40 ${groundY + 12}, 150 ${groundY - 2}, 300 ${groundY}`}
          fill="none"
          stroke={p.rim}
          strokeWidth={5}
          opacity={0.42}
        />
        <path d={`M 820 ${groundY + 2} C 960 ${groundY + 6}, 1050 ${groundY + 22}, 1180 ${groundY + 40}`} fill="none" stroke={p.rim} strokeWidth={4} opacity={0.3} />
        {/* sand ripples and texture */}
        {Array.from({ length: 16 }, (_, i) => {
          const y = groundY + 62 + i * 30 + i * i * 1.9;
          const x = 40 + rand(i * 4.7 + 1) * 760;
          const len = 120 + rand(i * 2.3) * 260;
          return (
            <path
              key={i}
              d={`M ${x} ${y} q ${len * 0.5} ${-10 - rand(i + 2) * 8} ${len} ${rand(i + 4) * 12 - 5}`}
              fill="none"
              stroke={variant === "night" ? "#6d7fb1" : "#d28b63"}
              strokeWidth={2 + rand(i + 8) * 2.2}
              strokeLinecap="round"
              opacity={0.11 + rand(i + 5) * 0.1}
            />
          );
        })}
        {/* pebbles */}
        {Array.from({ length: 26 }, (_, i) => {
          const px = rand(i * 8.9 + 4) * 1120 - 20;
          const py = groundY + 24 + Math.pow(rand(i * 5.3 + 7), 1.6) * 520;
          const r = 1.5 + rand(i * 2.1 + 9) * 4.5;
          return <ellipse key={i} cx={px} cy={py} rx={r * 1.8} ry={r} fill="#0a0709" opacity={0.3} />;
        })}
      </g>

      {/* wind-blown sand */}
      <WindStreaks frame={frame} count={4} y0={groundY - 240} y1={groundY + 10} opacity={0.3} speed={5.2} seed={4} />
      {motes > 0 && (
        <Motes frame={frame} count={motes} color={motesColor} y0={horizon - 240} y1={groundY + 120} speed={1.5} opacity={0.62} seed={9} rise={0.08} />
      )}

      {embers && (
        <g>
          {Array.from({ length: 20 }, (_, i) => {
            const s = i * 6.7 + 4;
            const px = 60 + rand(s) * 960 + Math.sin(frame * 0.02 + i) * 40;
            const py = 500 + rand(s + 1) * 700 - ((frame * (0.5 + rand(s + 2)) + i * 6) % 380);
            const op = clamp(py / 600) * (0.25 + 0.5 * Math.abs(Math.sin(frame * 0.06 + i)));
            return <circle key={i} cx={px} cy={py} r={1.5 + rand(s + 3) * 2.4} fill="#ffb05a" opacity={clamp(op)} />;
          })}
        </g>
      )}

      {/* optional golden spill from A's find */}
      {goldGlow && (
        <g>
          <circle cx={goldGlow.x} cy={goldGlow.y} r={goldGlow.r} fill="url(#liGoldGlow)" opacity={(goldGlow.opacity ?? 0.8) * glowPulse(frame, 0.06, 0.82, 2)} />
          <circle cx={goldGlow.x} cy={goldGlow.y + 60} r={goldGlow.r * 0.46} fill="url(#liGoldCore)" opacity={0.22 * (goldGlow.opacity ?? 0.8)} filter="url(#liBlur24)" />
        </g>
      )}
      <rect x={-100} y={foregroundTop} width={1280} height={520} fill="url(#liFadeBottom)" opacity={0.5} />
    </g>
  );
};

/** Foreground rocks, agave silhouettes and dry grasses; draw after characters. */
export const DesertForeground: React.FC<{ frame: number; groundY?: number; variant?: DesertVariant; flip?: boolean; opacity?: number; scale?: number }> = ({
  frame,
  groundY = 1310,
  variant = "warm",
  flip = false,
  opacity = 1,
  scale = 1,
}) => {
  const night = variant === "night";
  const dark = night ? "#060a18" : "#100a10";
  const mid = night ? "#0c1226" : "#1b1014";
  const rim = night ? "#5b6fa2" : "#b46c54";
  const sway = Math.sin(frame * 0.035) * 5 + wobble(frame * 0.018, 3) * 4;
  return (
    <g transform={`translate(${flip ? 1080 : 0} ${groundY + 80}) scale(${flip ? -scale : scale} ${scale})`} opacity={opacity}>
      {/* rock outcrop */}
      <g transform="translate(20 40)">
        <path d="M -70 420 L -40 250 L 18 205 L 86 250 L 120 330 L 164 420 Z" fill={dark} />
        <path d="M -40 250 L 18 205 L 38 290 L -10 330 Z" fill={mid} />
        <path d="M -40 250 L 18 205 L 86 250" fill="none" stroke={rim} strokeWidth={5} opacity={0.45} />
        <path d="M -10 330 L 38 290 L 74 420 L 20 420 Z" fill="#000" opacity={0.24} />
        <path d="M 86 250 L 120 330 L 164 420 L 108 420 L 74 330 Z" fill={mid} opacity={0.8} />
      </g>
      {/* dry grass tufts */}
      {Array.from({ length: 11 }, (_, i) => {
        const bx = 120 + i * 13 + rand(i * 4.3) * 10;
        const h = 70 + rand(i * 2.7 + 1) * 95;
        const lean = (rand(i + 6) - 0.5) * 70 + sway * (0.5 + rand(i + 2));
        return (
          <path
            key={i}
            d={`M ${bx} 160 Q ${bx + lean * 0.3} ${160 - h * 0.55} ${bx + lean} ${160 - h}`}
            fill="none"
            stroke={dark}
            strokeWidth={5 - i * 0.15}
            strokeLinecap="round"
          />
        );
      })}
      {Array.from({ length: 6 }, (_, i) => (
        <path
          key={`w${i}`}
          d={`M ${132 + i * 17} 160 Q ${150 + i * 17 + sway * 0.6} ${108 - i * 3} ${165 + i * 17 + sway * 0.2} ${78 + i * 5}`}
          fill="none"
          stroke={rim}
          strokeWidth={2.2}
          strokeLinecap="round"
          opacity={0.3}
        />
      ))}
      {/* small stones */}
      <ellipse cx={210} cy={148} rx={34} ry={12} fill={dark} />
      <ellipse cx={256} cy={168} rx={18} ry={7} fill={mid} />
    </g>
  );
};

/** Thin distant birds for scale. */
export const Birds: React.FC<{ frame: number; x?: number; y?: number; count?: number; color?: string; opacity?: number }> = ({
  frame,
  x = 250,
  y = 410,
  count = 3,
  color = "#1a1320",
  opacity = 0.6,
}) => (
  <g opacity={opacity}>
    {Array.from({ length: count }, (_, i) => {
      const bx = x + i * 64 + frame * (0.7 + i * 0.14) + Math.sin(frame * 0.02 + i) * 12;
      const by = y + Math.sin(frame * 0.06 + i * 1.8) * 9 - i * 24;
      const flap = Math.sin(frame * 0.24 + i * 1.9) * 9;
      const sz = 15 - i * 2.2;
      return (
        <path
          key={i}
          d={`M ${bx - sz} ${by + flap} Q ${bx - sz * 0.4} ${by - 5} ${bx} ${by} Q ${bx + sz * 0.4} ${by - 5} ${bx + sz} ${by + flap}`}
          fill="none"
          stroke={color}
          strokeWidth={3}
          strokeLinecap="round"
        />
      );
    })}
  </g>
);
