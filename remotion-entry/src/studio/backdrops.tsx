import type { FC } from "react";
import { seededValue } from "./math";
import { StudioRegistry } from "./registry";
import type { StudioShot } from "./types";
import type { StudioRuntime } from "./runtime";

export type BackdropRenderProps = {
  readonly shot: StudioShot;
  readonly frame: number;
  readonly fps: number;
  readonly durationInFrames: number;
  readonly progress: number;
  readonly accent: string;
  readonly seed: number;
};

export type BackdropDefinition = {
  readonly id: string;
  readonly label: string;
  readonly render: FC<BackdropRenderProps>;
};

export class BackdropRegistry extends StudioRegistry<BackdropDefinition> {
  constructor() {
    super("backdrop");
  }
}

const Stars: FC<{ readonly seed: number; readonly count: number }> = ({ seed, count }) => (
  <g>
    {Array.from({ length: count }, (_, index) => {
      const x = seededValue(seed, index * 3) * 1080;
      const y = 80 + seededValue(seed, index * 3 + 1) * 760;
      const radius = 1.4 + seededValue(seed, index * 3 + 2) * 2.4;
      return (
        <circle
          key={`star-${index}`}
          cx={x}
          cy={y}
          r={radius}
          fill="#f8eed6"
          opacity={0.28 + seededValue(seed, index + 99) * 0.58}
        />
      );
    })}
  </g>
);

const DesertBackdrop: FC<BackdropRenderProps> = ({ seed, accent, progress }) => (
  <g>
    <defs>
      <linearGradient id="studio-backdrop-desert-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#0d1326" />
        <stop offset="56%" stopColor="#352642" />
        <stop offset="100%" stopColor="#87545b" />
      </linearGradient>
      <linearGradient id="studio-backdrop-desert-ground" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#2c2b3b" />
        <stop offset="100%" stopColor="#0e1119" />
      </linearGradient>
    </defs>
    <rect width={1080} height={1920} fill="url(#studio-backdrop-desert-sky)" />
    <Stars seed={seed} count={34} />
    <circle cx={790} cy={380} r={190} fill="#f6dbab" opacity={0.11} />
    <circle cx={790} cy={380} r={116} fill="#f4d8a4" opacity={0.93} />
    <circle cx={752} cy={354} r={21} fill="#d7b789" opacity={0.35} />
    <circle cx={823} cy={415} r={13} fill="#d7b789" opacity={0.28} />
    <path
      d={`M0 ${1290 - progress * 8} Q210 1200 420 1280 T820 1246 T1080 1296 L1080 1920 L0 1920 Z`}
      fill="#24263a"
    />
    <path
      d={`M0 ${1410 + progress * 5} Q250 1320 510 1400 T1080 1380 L1080 1920 L0 1920 Z`}
      fill="url(#studio-backdrop-desert-ground)"
    />
    <path
      d={`M0 ${1545 - progress * 4} Q310 1490 620 1550 T1080 1515 L1080 1920 L0 1920 Z`}
      fill="#090d14"
    />
    <path
      d="M0 1325 Q260 1240 520 1312 T1080 1306"
      fill="none"
      stroke={accent}
      strokeWidth={4}
      opacity={0.18}
    />
    <g opacity={0.5}>
      <path d="M176 1470 L164 1338 L198 1328 L202 1472 Z" fill="#161e27" />
      <path d="M176 1388 L154 1358 L166 1356 L183 1378 L198 1348 L210 1356 L188 1390 Z" fill="#161e27" />
    </g>
  </g>
);

const StreetBackdrop: FC<BackdropRenderProps> = ({ seed, accent }) => (
  <g>
    <defs>
      <linearGradient id="studio-backdrop-street-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#061019" />
        <stop offset="70%" stopColor="#153544" />
        <stop offset="100%" stopColor="#3d5a62" />
      </linearGradient>
      <linearGradient id="studio-backdrop-street-road" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#111c22" />
        <stop offset="100%" stopColor="#06090d" />
      </linearGradient>
    </defs>
    <rect width={1080} height={1920} fill="url(#studio-backdrop-street-sky)" />
    <Stars seed={seed} count={14} />
    {Array.from({ length: 9 }, (_, index) => {
      const width = 110 + seededValue(seed, index + 4) * 45;
      const height = 360 + seededValue(seed, index + 40) * 430;
      const x = -20 + index * 125;
      const y = 1240 - height;
      return (
        <g key={`building-${index}`}>
          <rect x={x} y={y} width={width} height={height} fill={index % 2 === 0 ? "#0b151f" : "#101c27"} />
          {Array.from({ length: 5 }, (_, row) => {
            const lit = seededValue(seed, index * 17 + row) > 0.55;
            return (
              <rect
                key={`window-${row}`}
                x={x + width * 0.24}
                y={y + 48 + row * 74}
                width={width * 0.22}
                height={30}
                fill={lit ? "#efc778" : "#172531"}
                opacity={lit ? 0.65 : 0.8}
              />
            );
          })}
        </g>
      );
    })}
    <rect x={0} y={1240} width={1080} height={130} fill="#17242c" />
    <rect x={0} y={1360} width={1080} height={560} fill="url(#studio-backdrop-street-road)" />
    <path d="M532 1400 L548 1400 L560 1920 L520 1920 Z" fill={accent} opacity={0.24} />
    <path d="M40 1400 L1040 1400" stroke="#7b9aa1" strokeWidth={4} opacity={0.26} />
    <g>
      <line x1={176} y1={1460} x2={176} y2={770} stroke="#13202a" strokeWidth={13} />
      <path d="M176 770 Q260 722 330 774" fill="none" stroke="#13202a" strokeWidth={11} strokeLinecap="round" />
      <ellipse cx={330} cy={778} rx={34} ry={15} fill="#f0d08a" opacity={0.86} />
      <polygon points="300,790 360,790 490,1510 150,1510" fill="#f0d08a" opacity={0.07} />
    </g>
    <g opacity={0.25}>
      <rect x={850} y={1180} width={40} height={230} fill="#0a1218" />
      <circle cx={870} cy={1140} r={44} fill="#d75d55" />
      <circle cx={856} cy={1124} r={12} fill="#f0a08d" />
    </g>
  </g>
);

const WarehouseBackdrop: FC<BackdropRenderProps> = ({ seed, accent }) => (
  <g>
    <defs>
      <linearGradient id="studio-backdrop-warehouse-bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#10161b" />
        <stop offset="68%" stopColor="#263039" />
        <stop offset="100%" stopColor="#0a0e12" />
      </linearGradient>
    </defs>
    <rect width={1080} height={1920} fill="url(#studio-backdrop-warehouse-bg)" />
    <polygon points="0,0 1080,0 900,530 180,530" fill="#070b0f" />
    <rect x={0} y={152} width={1080} height={28} fill="#2f3b43" />
    <rect x={0} y={532} width={1080} height={24} fill="#37444c" />
    {Array.from({ length: 5 }, (_, index) => (
      <rect key={`beam-${index}`} x={index * 240 + 20} y={0} width={26} height={540} fill="#1b242b" />
    ))}
    <polygon points="735,0 1080,0 930,1260 620,1260" fill={accent} opacity={0.08} />
    <polygon points="1460,250 1940,650 1700,1460 1280,1220" fill="#ffe7a6" opacity={0.04} />
    {Array.from({ length: 4 }, (_, index) => (
      <rect
        key={`window-${index}`}
        x={160 + index * 205}
        y={210}
        width={112}
        height={74}
        fill="#8aa0a8"
        opacity={0.18}
      />
    ))}
    {Array.from({ length: 6 }, (_, index) => {
      const x = 80 + index * 170 + seededValue(seed, index + 10) * 30;
      const height = 90 + seededValue(seed, index + 21) * 120;
      return (
        <rect
          key={`crate-${index}`}
          x={x}
          y={1320 - height}
          width={120}
          height={height}
          fill={index % 2 === 0 ? "#1e2a30" : "#253239"}
          stroke="#0a0f13"
          strokeWidth={5}
        />
      );
    })}
    <rect x={0} y={1320} width={1080} height={600} fill="#0a0f14" />
    <path d="M0 1430 L1080 1430" stroke="#51626b" strokeWidth={4} opacity={0.5} />
    <path d="M0 1510 L1080 1510" stroke="#3b4a52" strokeWidth={3} opacity={0.38} />
    <path d="M80 1320 L-80 1920 M1000 1320 L1180 1920" stroke="#2a363e" strokeWidth={4} opacity={0.5} />
  </g>
);

const ForestBackdrop: FC<BackdropRenderProps> = ({ seed, accent }) => (
  <g>
    <defs>
      <linearGradient id="studio-backdrop-forest-bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#071114" />
        <stop offset="55%" stopColor="#15332d" />
        <stop offset="100%" stopColor="#081010" />
      </linearGradient>
    </defs>
    <rect width={1080} height={1920} fill="url(#studio-backdrop-forest-bg)" />
    <circle cx={820} cy={310} r={150} fill="#d7edd1" opacity={0.08} />
    <circle cx={820} cy={310} r={78} fill="#dcecd4" opacity={0.7} />
    <Stars seed={seed} count={24} />
    {Array.from({ length: 11 }, (_, index) => {
      const x = 30 + index * 102 + seededValue(seed, index + 3) * 38;
      const width = 30 + seededValue(seed, index + 30) * 28;
      return (
        <g key={`tree-${index}`}>
          <path
            d={`M${x - width / 2} 1380 L${x - width * 0.3} 140 L${x + width * 0.3} 140 L${x + width / 2} 1380 Z`}
            fill={index % 2 === 0 ? "#0b1b19" : "#102521"}
          />
          <path
            d={`M${x - width * 0.2} 1120 L${x - 90} 1030 M${x + width * 0.18} 930 L${x + 95} 840 M${x - 30} 770 L${x - 110} 690`}
            stroke={index % 2 === 0 ? "#0b1b19" : "#102521"}
            strokeWidth={width * 0.36}
            strokeLinecap="round"
          />
        </g>
      );
    })}
    <rect x={0} y={1210} width={1080} height={130} fill="#9bb9a5" opacity={0.07} />
    <rect x={0} y={980} width={1080} height={90} fill="#b8d4c2" opacity={0.05} />
    <path d="M0 1400 Q260 1340 520 1392 T1080 1380 L1080 1920 L0 1920 Z" fill="#0a1312" />
    <rect x={0} y={1480} width={1080} height={440} fill="#060b0c" />
    <path d="M0 1390 Q270 1350 540 1390" fill="none" stroke={accent} strokeWidth={4} opacity={0.18} />
  </g>
);

const StudioBackdrop: FC<BackdropRenderProps> = ({ accent }) => (
  <g>
    <defs>
      <linearGradient id="studio-backdrop-stage-bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#070b14" />
        <stop offset="65%" stopColor="#151d31" />
        <stop offset="100%" stopColor="#070a11" />
      </linearGradient>
      <radialGradient id="studio-backdrop-stage-glow" cx="50%" cy="55%" r="55%">
        <stop offset="0%" stopColor={accent} stopOpacity={0.26} />
        <stop offset="100%" stopColor={accent} stopOpacity={0} />
      </radialGradient>
    </defs>
    <rect width={1080} height={1920} fill="url(#studio-backdrop-stage-bg)" />
    <rect width={1080} height={1920} fill="url(#studio-backdrop-stage-glow)" />
    <polygon points="125,0 365,0 565,1370 265,1370" fill={accent} opacity={0.09} />
    <polygon points="955,0 715,0 515,1370 815,1370" fill="#b5d8ff" opacity={0.075} />
    <g stroke="#4d5f80" opacity={0.3} strokeWidth={2}>
      <path d="M0 1370 L1080 1370" />
      <path d="M0 1440 L1080 1440" />
      <path d="M0 1545 L1080 1545" />
      <path d="M0 1690 L1080 1690" />
      <path d="M310 1370 L120 1920" />
      <path d="M770 1370 L960 1920" />
      <path d="M540 1370 L540 1920" />
    </g>
    <path d="M0 1368 L1080 1368" stroke={accent} strokeWidth={4} opacity={0.4} />
  </g>
);

const VoidBackdrop: FC<BackdropRenderProps> = ({ seed, accent, progress }) => (
  <g>
    <defs>
      <radialGradient id="studio-backdrop-void-bg" cx="50%" cy="46%" r="70%">
        <stop offset="0%" stopColor="#2a2147" />
        <stop offset="55%" stopColor="#110c20" />
        <stop offset="100%" stopColor="#040409" />
      </radialGradient>
    </defs>
    <rect width={1080} height={1920} fill="url(#studio-backdrop-void-bg)" />
    <Stars seed={seed} count={52} />
    <ellipse cx={540} cy={1080} rx={430 + progress * 26} ry={120} fill="none" stroke={accent} strokeWidth={5} opacity={0.24} />
    <ellipse cx={540} cy={1080} rx={300 - progress * 20} ry={82} fill="none" stroke={accent} strokeWidth={2} opacity={0.18} />
    <ellipse cx={540} cy={1610} rx={650} ry={210} fill="#040409" />
    <path d="M0 1610 Q270 1560 540 1610 T1080 1600" fill="none" stroke={accent} strokeWidth={3} opacity={0.22} />
  </g>
);

export const BUILTIN_BACKDROPS: readonly BackdropDefinition[] = [
  { id: "desert", label: "Desert night", render: DesertBackdrop },
  { id: "street", label: "City street", render: StreetBackdrop },
  { id: "warehouse", label: "Warehouse", render: WarehouseBackdrop },
  { id: "forest", label: "Forest", render: ForestBackdrop },
  { id: "studio", label: "Studio stage", render: StudioBackdrop },
  { id: "void", label: "Void", render: VoidBackdrop },
];

export const registerBuiltInBackdrops = (registry: BackdropRegistry): void => {
  for (const backdrop of BUILTIN_BACKDROPS) {
    if (!registry.has(backdrop.id)) {
      registry.register(backdrop);
    }
  }
};

export type StageBackdropProps = {
  readonly runtime: StudioRuntime;
  readonly shot: StudioShot;
  readonly frame: number;
  readonly fps: number;
  readonly durationInFrames: number;
  readonly progress: number;
  readonly accent: string;
  readonly seed: number;
};

export const StageBackdrop: FC<StageBackdropProps> = ({
  runtime,
  shot,
  frame,
  fps,
  durationInFrames,
  progress,
  accent,
  seed,
}) => {
  const definition = runtime.backdrops.require(shot.backdrop ?? "studio");
  const Renderer = definition.render;
  return (
    <Renderer
      shot={shot}
      frame={frame}
      fps={fps}
      durationInFrames={durationInFrames}
      progress={progress}
      accent={accent}
      seed={seed}
    />
  );
};
