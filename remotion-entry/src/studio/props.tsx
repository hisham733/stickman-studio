import type { FC } from "react";
import { StudioRegistry } from "./registry";
import type { PropPlacement } from "./types";

export type PropRenderProps = {
  readonly accent: string;
  readonly outline: string;
  readonly label?: string;
  readonly seed: number;
};

export type PropDefinition = {
  readonly id: string;
  readonly label: string;
  readonly render: FC<PropRenderProps>;
};

export class PropRegistry extends StudioRegistry<PropDefinition> {
  constructor() {
    super("prop");
  }
}

const Crate: FC<PropRenderProps> = ({ accent, outline }) => (
  <g>
    <rect x={-52} y={-92} width={104} height={92} rx={6} fill="#7b5938" stroke={outline} strokeWidth={5} />
    <path d="M-43 -76 L43 -76 M-43 -16 L43 -16" stroke={outline} strokeWidth={4} opacity={0.55} />
    <path d="M-43 -80 L43 -12 M43 -80 L-43 -12" stroke={outline} strokeWidth={4} opacity={0.4} />
    <rect x={-12} y={-58} width={24} height={22} rx={4} fill={accent} stroke={outline} strokeWidth={3} />
  </g>
);

const Rock: FC<PropRenderProps> = ({ accent, outline }) => (
  <g>
    <path
      d="M-62 0 L-48 -44 L-16 -72 L25 -58 L53 -24 L64 0 Z"
      fill="#4d5961"
      stroke={outline}
      strokeWidth={5}
      strokeLinejoin="round"
    />
    <path d="M-30 -47 L-10 -62 L22 -50" fill="none" stroke="#8a9aa3" strokeWidth={6} strokeLinecap="round" opacity={0.48} />
    <path d="M-40 -12 L34 -16" stroke={accent} strokeWidth={5} strokeLinecap="round" opacity={0.25} />
  </g>
);

const Sign: FC<PropRenderProps> = ({ accent, outline, label }) => (
  <g>
    <rect x={-8} y={-172} width={16} height={172} rx={4} fill="#5f4833" stroke={outline} strokeWidth={4} />
    <rect x={-78} y={-258} width={156} height={96} rx={10} fill={accent} stroke={outline} strokeWidth={5} />
    <rect x={-64} y={-244} width={128} height={68} rx={4} fill="#f4e6be" opacity={0.9} />
    <text
      x={0}
      y={-198}
      textAnchor="middle"
      fontFamily="DejaVu Sans, Arial, sans-serif"
      fontSize={30}
      fontWeight={800}
      fill={outline}
    >
      {(label ?? "WATCH").toUpperCase()}
    </text>
  </g>
);

const Lantern: FC<PropRenderProps> = ({ accent, outline }) => (
  <g>
    <circle cx={0} cy={-214} r={106} fill="#ffd587" opacity={0.09} />
    <circle cx={0} cy={-214} r={60} fill="#ffd587" opacity={0.14} />
    <rect x={-7} y={-190} width={14} height={190} rx={4} fill="#2d3942" stroke={outline} strokeWidth={4} />
    <path d="M0 -188 Q42 -232 82 -190" fill="none" stroke="#2d3942" strokeWidth={10} strokeLinecap="round" />
    <path d="M61 -181 L103 -181 L94 -131 L70 -131 Z" fill="#ffe1a1" stroke={outline} strokeWidth={5} strokeLinejoin="round" />
    <rect x={72} y={-196} width={20} height={16} rx={4} fill="#2d3942" stroke={outline} strokeWidth={3} />
    <path d="M82 -160 L82 -132" stroke={accent} strokeWidth={4} opacity={0.5} />
  </g>
);

const DirtPile: FC<PropRenderProps> = ({ accent, outline }) => (
  <g>
    <path
      d="M-108 0 Q-72 -60 -20 -66 Q28 -78 70 -38 Q100 -20 116 0 Z"
      fill="#6c4d35"
      stroke={outline}
      strokeWidth={5}
      strokeLinejoin="round"
    />
    <path d="M-54 -34 Q-12 -56 32 -38" fill="none" stroke="#a07854" strokeWidth={7} strokeLinecap="round" opacity={0.6} />
    <circle cx={-30} cy={-21} r={7} fill={accent} opacity={0.35} />
    <circle cx={36} cy={-18} r={6} fill={accent} opacity={0.3} />
    <circle cx={8} cy={-46} r={5} fill={accent} opacity={0.25} />
  </g>
);

const Door: FC<PropRenderProps> = ({ accent, outline }) => (
  <g>
    <rect x={-83} y={-264} width={166} height={264} rx={8} fill="#161f28" stroke={outline} strokeWidth={6} />
    <rect x={-66} y={-246} width={132} height={230} rx={4} fill="#273641" stroke={outline} strokeWidth={4} />
    <rect x={-50} y={-220} width={100} height={78} rx={4} fill="#1d2a33" stroke={outline} strokeWidth={3} />
    <rect x={-50} y={-122} width={100} height={86} rx={4} fill="#1d2a33" stroke={outline} strokeWidth={3} />
    <circle cx={43} cy={-124} r={8} fill={accent} stroke={outline} strokeWidth={3} />
    <path d="M-3 -247 L-3 0" stroke="#f7d993" strokeWidth={4} opacity={0.38} />
  </g>
);

export const BUILTIN_PROPS: readonly PropDefinition[] = [
  { id: "crate", label: "Crate", render: Crate },
  { id: "rock", label: "Rock", render: Rock },
  { id: "sign", label: "Sign", render: Sign },
  { id: "lantern", label: "Lantern", render: Lantern },
  { id: "dirt-pile", label: "Dirt pile", render: DirtPile },
  { id: "door", label: "Door", render: Door },
];

export const registerBuiltInProps = (registry: PropRegistry): void => {
  for (const prop of BUILTIN_PROPS) {
    if (!registry.has(prop.id)) {
      registry.register(prop);
    }
  }
};

export type PropLayerProps = {
  readonly placements: readonly PropPlacement[];
  readonly registry: PropRegistry;
  readonly accent: string;
  readonly layer?: "back" | "front";
  readonly outline?: string;
  readonly seed?: number;
  readonly opacityMultiplier?: number;
};

export const PropLayer: FC<PropLayerProps> = ({
  placements,
  registry,
  accent,
  layer = "front",
  outline = "#0b1016",
  seed = 1,
  opacityMultiplier = 1,
}) => {
  const selected = placements.filter((placement) => (placement.layer ?? "front") === layer);
  return (
    <>
      {selected.map((placement, index) => {
        const definition = registry.require(placement.propId);
        const Renderer = definition.render;
        const rotation = placement.rotation ?? 0;
        const scale = placement.scale ?? 1;
        return (
          <g
            key={`${placement.propId}-${index}`}
            transform={`translate(${placement.x} ${placement.y}) rotate(${rotation}) scale(${scale})`}
            opacity={(placement.opacity ?? 1) * opacityMultiplier}
          >
            <Renderer
              accent={accent}
              outline={outline}
              label={placement.label}
              seed={seed + index * 17}
            />
          </g>
        );
      })}
    </>
  );
};
