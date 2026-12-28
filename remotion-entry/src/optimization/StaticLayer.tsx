import { memo, type FC, type ReactNode } from "react";

export type StaticLayerProps = {
  readonly children: ReactNode;
  readonly transform?: string;
  readonly opacity?: number;
  readonly clipPath?: string;
  readonly mask?: string;
  readonly filter?: string;
  readonly pointerEvents?: "none" | "auto";
};

export function areStaticLayerPropsEqual(
  previous: StaticLayerProps,
  next: StaticLayerProps,
): boolean {
  return (
    Object.is(previous.children, next.children) &&
    Object.is(previous.transform, next.transform) &&
    Object.is(previous.opacity, next.opacity) &&
    Object.is(previous.clipPath, next.clipPath) &&
    Object.is(previous.mask, next.mask) &&
    Object.is(previous.filter, next.filter) &&
    Object.is(previous.pointerEvents, next.pointerEvents)
  );
}

const StaticLayerImpl: FC<StaticLayerProps> = ({
  children,
  transform,
  opacity,
  clipPath,
  mask,
  filter,
  pointerEvents,
}) => {
  const hasGroupProps =
    transform !== undefined ||
    opacity !== undefined ||
    clipPath !== undefined ||
    mask !== undefined ||
    filter !== undefined ||
    pointerEvents !== undefined;
  if (!hasGroupProps) {
    return <>{children}</>;
  }
  return (
    <g
      transform={transform}
      opacity={opacity}
      clipPath={clipPath}
      mask={mask}
      filter={filter}
      pointerEvents={pointerEvents}
    >
      {children}
    </g>
  );
};

StaticLayerImpl.displayName = "StaticLayer";

export const StaticLayer = memo(StaticLayerImpl, areStaticLayerPropsEqual);
StaticLayer.displayName = "StaticLayer";
