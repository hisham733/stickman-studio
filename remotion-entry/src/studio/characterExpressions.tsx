import type { FC } from "react";
import type { ExpressionDefinition, ExpressionRenderProps } from "./characterTypes";
import type { ExpressionRegistry } from "./characterRegistries";

const EyePair: FC<{ readonly lineColor: string }> = ({ lineColor }) => (
  <>
    <circle cx={-7} cy={-4} r={2.8} fill={lineColor} />
    <circle cx={8} cy={-4} r={2.8} fill={lineColor} />
  </>
);

const WideEyes: FC<{ readonly lineColor: string; readonly radius?: number }> = ({
  lineColor,
  radius = 5.5,
}) => (
  <>
    <circle cx={-7} cy={-4} r={radius} fill="#f8f4e6" stroke={lineColor} strokeWidth={1.6} />
    <circle cx={8} cy={-4} r={radius} fill="#f8f4e6" stroke={lineColor} strokeWidth={1.6} />
    <circle cx={-6} cy={-3} r={1.7} fill={lineColor} />
    <circle cx={9} cy={-3} r={1.7} fill={lineColor} />
  </>
);

const Neutral: FC<ExpressionRenderProps> = ({ lineColor }) => (
  <g>
    <EyePair lineColor={lineColor} />
    <path d="M-7 11 Q0 13 8 11" fill="none" stroke={lineColor} strokeWidth={2.8} strokeLinecap="round" />
  </g>
);

const Happy: FC<ExpressionRenderProps> = ({ lineColor }) => (
  <g>
    <path d="M-12 -5 Q-7 -11 -2 -5" fill="none" stroke={lineColor} strokeWidth={3} strokeLinecap="round" />
    <path d="M4 -5 Q9 -11 13 -5" fill="none" stroke={lineColor} strokeWidth={3} strokeLinecap="round" />
    <path d="M-9 6 Q0 19 10 6" fill="none" stroke={lineColor} strokeWidth={3} strokeLinecap="round" />
  </g>
);

const Angry: FC<ExpressionRenderProps> = ({ lineColor }) => (
  <g>
    <EyePair lineColor={lineColor} />
    <path d="M-13 -13 L-3 -9" fill="none" stroke={lineColor} strokeWidth={3} strokeLinecap="round" />
    <path d="M4 -9 L14 -13" fill="none" stroke={lineColor} strokeWidth={3} strokeLinecap="round" />
    <path d="M-8 14 Q0 8 9 14" fill="none" stroke={lineColor} strokeWidth={3} strokeLinecap="round" />
  </g>
);

const Afraid: FC<ExpressionRenderProps> = ({ lineColor }) => (
  <g>
    <WideEyes lineColor={lineColor} radius={5} />
    <path d="M-12 -13 Q-7 -16 -2 -13" fill="none" stroke={lineColor} strokeWidth={2.4} strokeLinecap="round" />
    <path d="M3 -13 Q8 -16 13 -13" fill="none" stroke={lineColor} strokeWidth={2.4} strokeLinecap="round" />
    <ellipse cx={0} cy={12} rx={4.2} ry={5.5} fill="none" stroke={lineColor} strokeWidth={2.8} />
  </g>
);

const Shock: FC<ExpressionRenderProps> = ({ lineColor }) => (
  <g>
    <WideEyes lineColor={lineColor} radius={6} />
    <ellipse cx={0} cy={13} rx={5.5} ry={7} fill="none" stroke={lineColor} strokeWidth={3} />
  </g>
);

const Sad: FC<ExpressionRenderProps> = ({ lineColor }) => (
  <g>
    <EyePair lineColor={lineColor} />
    <path d="M-13 -8 L-3 -11" fill="none" stroke={lineColor} strokeWidth={2.6} strokeLinecap="round" />
    <path d="M4 -11 L14 -8" fill="none" stroke={lineColor} strokeWidth={2.6} strokeLinecap="round" />
    <path d="M-8 14 Q0 7 9 14" fill="none" stroke={lineColor} strokeWidth={3} strokeLinecap="round" />
  </g>
);

const Determined: FC<ExpressionRenderProps> = ({ lineColor }) => (
  <g>
    <EyePair lineColor={lineColor} />
    <path d="M-13 -11 L-3 -7" fill="none" stroke={lineColor} strokeWidth={3.2} strokeLinecap="round" />
    <path d="M4 -7 L14 -11" fill="none" stroke={lineColor} strokeWidth={3.2} strokeLinecap="round" />
    <path d="M-7 11 L8 11" fill="none" stroke={lineColor} strokeWidth={3} strokeLinecap="round" />
  </g>
);

const Smug: FC<ExpressionRenderProps> = ({ lineColor }) => (
  <g>
    <circle cx={-7} cy={-4} r={2.8} fill={lineColor} />
    <path d="M4 -4 Q8 -8 12 -4" fill="none" stroke={lineColor} strokeWidth={2.8} strokeLinecap="round" />
    <path d="M-7 11 Q3 15 11 8" fill="none" stroke={lineColor} strokeWidth={3} strokeLinecap="round" />
  </g>
);

const Thinking: FC<ExpressionRenderProps> = ({ lineColor }) => (
  <g>
    <circle cx={-6} cy={-6} r={2.8} fill={lineColor} />
    <circle cx={9} cy={-6} r={2.8} fill={lineColor} />
    <path d="M-13 -14 L-3 -11" fill="none" stroke={lineColor} strokeWidth={2.6} strokeLinecap="round" />
    <path d="M-4 11 L9 9" fill="none" stroke={lineColor} strokeWidth={3} strokeLinecap="round" />
  </g>
);

export const BUILTIN_EXPRESSIONS: readonly ExpressionDefinition[] = [
  { id: "neutral", label: "Neutral", render: Neutral },
  { id: "happy", label: "Happy", render: Happy },
  { id: "angry", label: "Angry", render: Angry },
  { id: "afraid", label: "Afraid", render: Afraid },
  { id: "shock", label: "Shock", render: Shock },
  { id: "sad", label: "Sad", render: Sad },
  { id: "determined", label: "Determined", render: Determined },
  { id: "smug", label: "Smug", render: Smug },
  { id: "thinking", label: "Thinking", render: Thinking },
];

export const registerBuiltInExpressions = (registry: ExpressionRegistry): void => {
  for (const expression of BUILTIN_EXPRESSIONS) {
    if (!registry.has(expression.id)) {
      registry.register(expression);
    }
  }
};
