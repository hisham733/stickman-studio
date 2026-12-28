import type { FC } from "react";
import { cachedGeometry } from "../CachedGeometry";
import { hash } from "../../last-signal-subq/lib/anim";

export type SubqTreeLayer = "far" | "mid" | "near";

export type SubqTreeGeometry = {
  readonly x: number;
  readonly height: number;
  readonly width: number;
  readonly lean: number;
};

export type SubqStarGeometry = {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly phase: number;
  readonly baseOpacity: number;
};

export const SUBQ_TREE_GEOMETRY_VERSION = 1;
export const SUBQ_STAR_GEOMETRY_VERSION = 1;

const TREE_LAYER_SPECS: Readonly<
  Record<SubqTreeLayer, { readonly count: number; readonly seed: number; readonly minHeight: number; readonly maxHeight: number }>
> = {
  far: { count: 34, seed: 2, minHeight: 180, maxHeight: 390 },
  mid: { count: 24, seed: 9, minHeight: 260, maxHeight: 520 },
  near: { count: 12, seed: 21, minHeight: 330, maxHeight: 620 },
};

export function getSubqTrees(layer: SubqTreeLayer): readonly SubqTreeGeometry[] {
  const spec = TREE_LAYER_SPECS[layer];
  return cachedGeometry(
    spec.seed,
    {
      count: spec.count,
      kind: `subq-trees-${layer}`,
      maxHeight: spec.maxHeight,
      minHeight: spec.minHeight,
      version: SUBQ_TREE_GEOMETRY_VERSION,
    },
    () => {
      const trees = Array.from({ length: spec.count }, (_, index) => {
        const x = hash(index * 3.1 + spec.seed) * 1300 - 110;
        const height = spec.minHeight + hash(index * 7.7 + spec.seed * 2) * (spec.maxHeight - spec.minHeight);
        const width = height * (0.26 + hash(index * 4.3 + spec.seed) * 0.11);
        const lean = (hash(index * 9.2 + spec.seed) - 0.5) * 18;
        return Object.freeze({ x, height, width, lean });
      });
      return Object.freeze(trees);
    },
  );
}

export function getSubqTreePaths(layer: SubqTreeLayer, horizon: number): readonly string[] {
  const spec = TREE_LAYER_SPECS[layer];
  return cachedGeometry(
    spec.seed,
    {
      horizon,
      kind: `subq-tree-paths-${layer}`,
      version: SUBQ_TREE_GEOMETRY_VERSION,
    },
    () => {
      const paths = getSubqTrees(layer).map((tree) => {
        const top = horizon - tree.height;
        const base = horizon + 12;
        return `M ${tree.x + tree.lean} ${top} L ${tree.x - tree.width * 0.5} ${base} L ${tree.x - tree.width * 0.16} ${base - tree.height * 0.2} L ${tree.x - tree.width * 0.36} ${base} L ${tree.x + tree.width * 0.12} ${base - tree.height * 0.08} L ${tree.x + tree.width * 0.1} ${base} L ${tree.x + tree.width * 0.5} ${base} Z`;
      });
      return Object.freeze(paths);
    },
  );
}

export const SubqTreeLayerCandidate: FC<{
  readonly layer: SubqTreeLayer;
  readonly color: string;
  readonly horizon: number;
  readonly offset: number;
  readonly opacity: number;
}> = ({ layer, color, horizon, offset, opacity }) => {
  const trees = getSubqTrees(layer);
  const paths = getSubqTreePaths(layer, horizon);
  return (
    <g opacity={opacity}>
      {paths.map((path, index) => {
        const tree = trees[index];
        return (
          <path
            key={`${index}-${tree.x.toFixed(1)}`}
            d={path}
            fill={color}
            transform={`translate(${offset} 0)`}
          />
        );
      })}
    </g>
  );
};

export function getSubqStars(count = 70): readonly SubqStarGeometry[] {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError("SubQ star count must be a non-negative integer.");
  }
  return cachedGeometry(
    "subq-backdrop-stars",
    { count, kind: "subq-stars", version: SUBQ_STAR_GEOMETRY_VERSION },
    () => {
      const stars = Array.from({ length: count }, (_, index) => {
        const x = hash(index * 2.7 + 1) * 1080;
        const y = 60 + hash(index * 5.3 + 4) * 760;
        const r = 0.7 + hash(index * 8.1) * 1.7;
        const phase = index * 1.7;
        const baseOpacity = 0.3 + hash(index) * 0.7;
        return Object.freeze({ x, y, r, phase, baseOpacity });
      });
      return Object.freeze(stars);
    },
  );
}

export const SubqStarsCandidate: FC<{ readonly frame: number; readonly count?: number }> = ({
  frame,
  count = 70,
}) => {
  const stars = getSubqStars(count);
  return (
    <>
      {stars.map((star, index) => {
        const twinkle = 0.25 + 0.7 * Math.abs(Math.sin(frame * 0.03 + star.phase));
        return (
          <circle
            key={index}
            cx={star.x}
            cy={star.y}
            r={star.r}
            fill="#d7e4d5"
            opacity={twinkle * star.baseOpacity}
          />
        );
      })}
    </>
  );
};
