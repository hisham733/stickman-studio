import type { FC } from "react";
import type { CharacterConfig } from "./types";
import type { Skeleton } from "./characterTypes";
import type { ExpressionRegistry } from "./characterRegistries";

export type StickCharacterProps = {
  readonly config: CharacterConfig;
  readonly skeleton: Skeleton;
  readonly expression: string;
  readonly expressions: ExpressionRegistry;
  readonly tool?: "shovel" | "none";
};

type AccessoryLayerProps = {
  readonly config: CharacterConfig;
  readonly skeleton: Skeleton;
  readonly layer: "back" | "front";
};

const AccessoryLayer: FC<AccessoryLayerProps> = ({ config, skeleton, layer }) => {
  const { accessory, palette } = config;
  const { shoulder, hip, head } = skeleton;
  const outline = palette.outline;
  const accent = palette.accent;
  if (accessory === "backpack") {
    const mid = { x: (shoulder.x + hip.x) / 2, y: (shoulder.y + hip.y) / 2 };
    const torsoAngle = (Math.atan2(hip.x - shoulder.x, hip.y - shoulder.y) * 180) / Math.PI;
    if (layer === "back") {
      return (
        <g transform={`translate(${mid.x} ${mid.y}) rotate(${torsoAngle})`}>
          <rect
            x={-43}
            y={-26}
            width={33}
            height={58}
            rx={10}
            fill={accent}
            stroke={outline}
            strokeWidth={4}
          />
          <path d="M-38 -5 L-15 -5" fill="none" stroke={outline} strokeWidth={3} strokeLinecap="round" />
          <rect x={-35} y={11} width={17} height={12} rx={4} fill={outline} opacity={0.35} />
        </g>
      );
    }
    return (
      <path
        d={`M${shoulder.x - 12} ${shoulder.y + 10} L${mid.x - 14} ${mid.y + 9}`}
        fill="none"
        stroke={outline}
        strokeWidth={4}
        strokeLinecap="round"
        opacity={0.75}
      />
    );
  }
  if (accessory === "hood") {
    if (layer === "back") {
      return (
        <path
          d={`M${head.x - 38} ${head.y + 10} Q${head.x - 44} ${head.y - 32} ${head.x} ${head.y - 38} Q${head.x + 44} ${head.y - 32} ${head.x + 38} ${head.y + 10} L${head.x + 27} ${head.y + 27} L${head.x - 27} ${head.y + 27} Z`}
          fill={accent}
          stroke={outline}
          strokeWidth={4}
        />
      );
    }
    return null;
  }
  if (accessory === "scarf") {
    if (layer === "back") {
      return (
        <path
          d={`M${shoulder.x - 18} ${shoulder.y + 2} L${shoulder.x - 37} ${shoulder.y + 33} L${shoulder.x - 19} ${shoulder.y + 27} Z`}
          fill={accent}
          stroke={outline}
          strokeWidth={3.5}
        />
      );
    }
    return (
      <path
        d={`M${shoulder.x - 27} ${shoulder.y + 1} Q${shoulder.x} ${shoulder.y + 11} ${shoulder.x + 26} ${shoulder.y + 2} L${shoulder.x + 22} ${shoulder.y + 13} Q${shoulder.x} ${shoulder.y + 23} ${shoulder.x - 23} ${shoulder.y + 12} Z`}
        fill={accent}
        stroke={outline}
        strokeWidth={3.5}
      />
    );
  }
  if (layer !== "front") {
    return null;
  }
  if (accessory === "cap") {
    return (
      <g transform={`translate(${head.x} ${head.y})`}>
        <path
          d="M-31 -7 Q-25 -42 0 -43 Q25 -42 31 -7 Z"
          fill={accent}
          stroke={outline}
          strokeWidth={4}
        />
        <path
          d="M15 -8 L45 -4 Q48 1 43 5 L15 3 Z"
          fill={accent}
          stroke={outline}
          strokeWidth={4}
        />
        <path d="M-4 -38 Q0 -23 2 -8" fill="none" stroke={outline} strokeWidth={2.2} opacity={0.45} />
      </g>
    );
  }
  if (accessory === "helmet") {
    return (
      <g transform={`translate(${head.x} ${head.y})`}>
        <path
          d="M-34 -7 Q-28 -41 0 -41 Q28 -41 34 -7 Z"
          fill={accent}
          stroke={outline}
          strokeWidth={4}
        />
        <rect x={-40} y={-10} width={80} height={8} rx={4} fill={accent} stroke={outline} strokeWidth={3.5} />
        <circle cx={25} cy={-21} r={6} fill="#fff1a8" stroke={outline} strokeWidth={3} />
      </g>
    );
  }
  return null;
};

export const StickCharacter: FC<StickCharacterProps> = ({
  config,
  skeleton,
  expression,
  expressions,
  tool = "none",
}) => {
  const { palette, headShape = "round" } = config;
  const outline = palette.outline;
  const expressionDefinition = expressions.require(expression);
  const ExpressionRenderer = expressionDefinition.render;
  const torsoMid = {
    x: (skeleton.shoulder.x + skeleton.hip.x) / 2,
    y: (skeleton.shoulder.y + skeleton.hip.y) / 2,
  };
  const handMid = {
    x: (skeleton.leftHand.x + skeleton.rightHand.x) / 2,
    y: (skeleton.leftHand.y + skeleton.rightHand.y) / 2,
  };
  const shovelTip = { x: handMid.x + 25, y: 286 };
  return (
    <g>
      <AccessoryLayer config={config} skeleton={skeleton} layer="back" />

      <polyline
        points={`${skeleton.hip.x},${skeleton.hip.y} ${skeleton.leftKnee.x},${skeleton.leftKnee.y} ${skeleton.leftFoot.x},${skeleton.leftFoot.y}`}
        fill="none"
        stroke={palette.body}
        strokeWidth={15}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points={`${skeleton.hip.x},${skeleton.hip.y} ${skeleton.rightKnee.x},${skeleton.rightKnee.y} ${skeleton.rightFoot.x},${skeleton.rightFoot.y}`}
        fill="none"
        stroke={palette.body}
        strokeWidth={15}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={skeleton.leftFoot.x} cy={skeleton.leftFoot.y} r={8} fill={outline} />
      <circle cx={skeleton.rightFoot.x} cy={skeleton.rightFoot.y} r={8} fill={outline} />

      <line
        x1={skeleton.shoulder.x}
        y1={skeleton.shoulder.y}
        x2={skeleton.hip.x}
        y2={skeleton.hip.y}
        stroke={palette.accent}
        strokeWidth={32}
        strokeLinecap="round"
      />
      <line
        x1={skeleton.shoulder.x}
        y1={skeleton.shoulder.y + 6}
        x2={torsoMid.x}
        y2={torsoMid.y}
        stroke={palette.body}
        strokeWidth={8}
        strokeLinecap="round"
        opacity={0.55}
      />

      {tool === "shovel" ? (
        <g>
          <line
            x1={handMid.x}
            y1={handMid.y}
            x2={shovelTip.x}
            y2={shovelTip.y}
            stroke={outline}
            strokeWidth={11}
            strokeLinecap="round"
          />
          <line
            x1={handMid.x}
            y1={handMid.y}
            x2={shovelTip.x}
            y2={shovelTip.y}
            stroke="#c58b46"
            strokeWidth={6}
            strokeLinecap="round"
          />
          <path
            d={`M${shovelTip.x - 15} ${shovelTip.y - 3} L${shovelTip.x + 15} ${shovelTip.y - 3} L${shovelTip.x + 13} ${shovelTip.y + 18} L${shovelTip.x} ${shovelTip.y + 29} L${shovelTip.x - 13} ${shovelTip.y + 18} Z`}
            fill="#bfc7ce"
            stroke={outline}
            strokeWidth={4}
            strokeLinejoin="round"
          />
        </g>
      ) : null}

      <polyline
        points={`${skeleton.shoulder.x},${skeleton.shoulder.y} ${skeleton.leftElbow.x},${skeleton.leftElbow.y} ${skeleton.leftHand.x},${skeleton.leftHand.y}`}
        fill="none"
        stroke={palette.body}
        strokeWidth={12}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points={`${skeleton.shoulder.x},${skeleton.shoulder.y} ${skeleton.rightElbow.x},${skeleton.rightElbow.y} ${skeleton.rightHand.x},${skeleton.rightHand.y}`}
        fill="none"
        stroke={palette.body}
        strokeWidth={12}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={skeleton.leftHand.x}
        cy={skeleton.leftHand.y}
        r={6.5}
        fill={palette.skin}
        stroke={outline}
        strokeWidth={3}
      />
      <circle
        cx={skeleton.rightHand.x}
        cy={skeleton.rightHand.y}
        r={6.5}
        fill={palette.skin}
        stroke={outline}
        strokeWidth={3}
      />

      <line
        x1={skeleton.shoulder.x}
        y1={skeleton.shoulder.y - 2}
        x2={skeleton.head.x}
        y2={skeleton.head.y + 18}
        stroke={palette.body}
        strokeWidth={13}
        strokeLinecap="round"
      />
      {headShape === "square" ? (
        <rect
          x={skeleton.head.x - 27}
          y={skeleton.head.y - 27}
          width={54}
          height={54}
          rx={13}
          fill={palette.skin}
          stroke={outline}
          strokeWidth={5}
        />
      ) : (
        <circle
          cx={skeleton.head.x}
          cy={skeleton.head.y}
          r={28}
          fill={palette.skin}
          stroke={outline}
          strokeWidth={5}
        />
      )}
      <g transform={`translate(${skeleton.head.x} ${skeleton.head.y})`}>
        <ExpressionRenderer lineColor={outline} accent={palette.accent} />
      </g>
      <AccessoryLayer config={config} skeleton={skeleton} layer="front" />
    </g>
  );
};
