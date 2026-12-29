import { defaultStudioRuntime } from "../studio/runtime";
import {
  ink,
  cream,
  gold,
  rect,
  dot,
  line,
  path,
  tr,
  many,
  sin,
  cos,
  e,
  ramp,
  zoom,
  face,
  hand,
  PI,
  Paint,
  screen,
  garden,
  wings,
  label,
  flight,
} from "./art";
import { workshop } from "./bench";
import { science } from "./science";

function device() {
  return (
    <>
      {path("M-96 -54 L-67 -83 H95 L73 -54Z", "#ffda97", 3, ink)}
      {rect(-94, -55, 168, 114, "url(#board)", 4)}
      {path("M74 -55 L96 -83 V28 L74 59Z", "#9b4b31", 3)}
      {line("M-90 -51 H69", "#ffdf9e", 3)}
      {path("M79 -21 L92 -37 V-4 L79 14Z", "url(#foil)")}
      {dot(86, -11, 2, ink)}
      {path("M-151 -54 L-124 -83 H-54 L-77 -54 V59 H-151Z", ink)}
      {path("M-150 -54 L-124 -83 H-54 L-77 -54Z", "#42516b")}
      {line("M-135 -45 H-86", "#37465e", 5)}
      {rect(-78, -55, 9, 113, "#0a1525")}
      {line("M-48 37 H-19 M-48 27 H-29", "#a84a2e", 3)}
    </>
  );
}
// Solve a two-bar limb from the two constrained endpoints.
function limb(
  x: number,
  y: number,
  a: number,
  b: number,
  l: number,
  d: number,
  w: number,
) {
  const dx = a - x,
    dy = b - y,
    h = Math.hypot(dx, dy) || 1,
    k = (d * Math.sqrt(Math.max(0, l * l - (h * h) / 4))) / h;
  return line(
    `M${x} ${y} L${(x + a) / 2 - k * dy} ${(y + b) / 2 + k * dx} L${a} ${b}`,
    ink,
    w,
  );
}
function kit(f: number) {
  const walk = f >= 750 && f < 810,
    end = f >= 1650,
    look = f < 150,
    steps = ramp(f, 750, 806) * 4;
  const lift = walk
    ? e(f, 794, 810)
    : look
      ? 1 - e(f, 12, 31) + e(f, 84, 103) - e(f, 106, 125)
      : end
        ? 1 - 0.23 * e(f, 1690, 1716)
        : 1;
  const glance = look ? 1 - lift : end ? e(f, 1690, 1719) : 0;
  const bob = walk ? 8 * sin(steps * PI) ** 2 : 3 * sin(f * 0.09);
  const lean = lift * 19 + 4 * sin(0.08 * f),
    x = 139 + lean,
    y = 505 + bob;
  const headX = x + lift * 8,
    headY = y - 77 - 11 * glance;
  const bx = headX + 221 - 15 * (1 - lift),
    by = headY + 127 - 123 * lift + 3 * cos(f * 0.12);
  const smile = end && f >= 1716;
  const turn =
    f >= 927 && f < 990
      ? e(f, 930, 961) * -22
      : glance * -19 + lift * 5 + 2 * sin(0.15 * f);
  const shade = f >= 810 && f < 990 ? e(f, 810, 841) : 0;
  const wristX = bx - 105 + 26 * shade,
    wristY = by + 47 - 111 * shade;
  return (
    <g transform={tr(walk ? (steps - 4) * 52 : 0, 0)}>
      {dot(153, 815, 160, "#1e3e4755", 21)}
      {[-1, 1].map((d) => {
        const phase = (steps + (d === 1 ? 1 : 0)) % 2;
        const fx = walk
          ? 144 +
            52 *
              (phase <= 1
                ? 0.5 - phase
                : phase - 1.5 + sin(2 * PI * (1 - phase)) / (2 * PI))
          : 144 + d * 42;
        const fy = 803 - (walk && phase > 1 ? 39 * sin(PI * (phase - 1)) : 0);
        return (
          <g key={d}>
            {limb(131 + 8 * sin(f * 0.09), 657 + bob, fx, fy, 82, -1, 23)}
            {rect(fx - 18, fy - 12, 58, 25, ink, 12)}
            {rect(fx - 18, fy + 6, 58, 7, cream, 3)}
          </g>
        );
      })}
      {line(
        `M${x} ${y - 17} Q${x - 30} 589 ${131 + 8 * sin(f * 0.09)} ${657 + bob}`,
        ink,
        34,
      )}
      {limb(x, y + 21, bx + 34, by + 52, 141, 1, 18)}
      {face(
        f,
        headX,
        headY,
        turn,
        smile
          ? "happy"
          : glance > 0.5
            ? "huh"
            : (f >= 927 && f < 990) || f < 27
              ? "wow"
              : "focus",
        glance > 0.5 && end ? 0 : 1,
        glance > 0.5 ? -1 : 0,
        0.93,
      )}
      {path(
        `M${x - 39} ${y - 8} q-27 33 ${-80 + 6 * sin(f * 0.14)} 26 l27 16 -9 20 q58 -14 84 -42`,
        "#ef6b31",
        4,
      )}
      {rect(x - 46, y - 10, 89, 31, gold, 12)}
      {line(`M${x - 33} ${y + 12} h59`, "#ed702b", 4)}
      <g transform={tr(bx, by)}>
        {device()}
        {hand(34, 53, 0, 0.84)}
      </g>
      {limb(x - 14, y + 32, wristX, wristY, 110 + 35 * shade, 1, 22)}
      {hand(wristX, wristY, 180 * shade, 0.96)}
      {end &&
        f >= 1695 &&
        wings(
          f,
          headX +
            18 +
            ((1 - e(f, 1695, 1717)) *
              (flight(1695)[0] - 54 - 0.8 * (headX + 18))) /
              0.8,
          headY -
            96 +
            ((1 - e(f, 1695, 1717)) * (479 - 236 - 0.8 * (headY - 96))) / 0.8,
          1.25,
        )}
    </g>
  );
}
function outdoors(f: number) {
  const end = f >= 1650,
    walk = f >= 750 && f < 810,
    pov = (f >= 39 && f < 84) || (f >= 868 && f < 927);
  const confused = f >= 927 && f < 990;
  if (confused)
    return (
      <>
        {rect(0, 0, 540, 960, "url(#night)")}
        <g transform="translate(54 12) scale(.8)">{garden(f)}</g>
        {screen(f, 54, 402, 0.8, 0.9)}
        {face(
          f,
          270,
          857,
          -21 * e(f, 932, 965),
          "huh",
          sin(f * 0.06),
          -1,
          0.82,
        )}
      </>
    );
  if (pov) {
    const reveal = f < 150 ? 1 : e(f, 868, 913);
    return (
      <>
        {rect(0, 0, 540, 960, "url(#night)")}
        <g
          transform={zoom(
            270,
            480,
            0.84 + 0.23 * e(f, f < 150 ? 39 : 868, f < 150 ? 84 : 927),
          )}
        >
          {path("M0 0 L85 305 H455 L540 0Z", "#080f20")}
          {path("M0 960 L85 655 H455 L540 960Z", "#344460")}
          {rect(32, 274, 476, 411, "url(#board)", 12)}
          {screen(f, 54, 304, 0.8, 0.16 + 0.79 * reveal)}
        </g>
      </>
    );
  }
  const scale = walk
    ? 1
    : end
      ? 1
      : f < 39
        ? 1.13 + 0.07 * e(f, 0, 39)
        : f < 150
          ? 1.13
          : 1.08 + 0.105 * e(f, 810, 868);
  return (
    <>
      {rect(0, 0, 540, 960, "url(#sky)")}
      <g transform={zoom(270, walk ? 480 : end ? 480 : 468, scale)}>
        {!end && (
          <g
            transform={tr(
              -259 + (walk ? 72 * (1 - e(f, 750, 810)) : 0),
              83,
              1.95,
            )}
          >
            {garden(f, walk ? 24 * (1 - e(f, 750, 810)) : 0)}
          </g>
        )}
        {rect(-30, 854, 610, 170, "#24796b")}
        {end && (
          <>
            {rect(0, 399, 540, 561, "url(#lawn)")}
            {garden(f, 0, f < 1685)}
            {path(
              "M0 440 Q85 391 170 433 T312 425 T540 428 V738 H0Z",
              "#32866c",
            )}
            {many(21, (i) =>
              dot(
                (i * 127) % 540,
                536 + 210 * sin(i * 4),
                18 + 7 * cos(i),
                "#fffda920",
                4,
              ),
            )}
            {f >= 1685 &&
              f < 1695 &&
              wings(f, ...(flight(f) as [number, number]), 1)}
          </>
        )}
        <g transform={end ? tr(54, 236, 0.8) : undefined}>{kit(f)}</g>
        {many(15, (i) => (
          <g transform={tr(i * 44 - 29, 991, 1, 6 * sin(f * 0.08 + i))}>
            {path(
              `M-24 0 Q-36 ${-94 - 64 * sin(i)} -62 -158 Q-8 -137 0 -50 Q19 -134 48 -120 L12 0`,
              "#175763",
            )}
          </g>
        ))}
      </g>
      {f >= 84 && f < 150 && (
        <>
          {rect(66, 159, 408, 68, ink, 34)}
          {label("How is this possible?", 204, 34)}
        </>
      )}
      {end && (
        <>
          {screen(f, 296, 599, 0.34, 0.95)}
          {f >= 1716 && (
            <g transform={tr(0, 17 * (1 - e(f, 1716, 1729)))}>
              {rect(0, 759, 540, 210, ink)}
              {rect(215, 782, 110, 5, gold, 2)}
              {label("CAMERA OBSCURA", 845, 44, gold)}
              {label("A camera without a lens.", 894, 29)}
            </g>
          )}
        </>
      )}
    </>
  );
}
const base = defaultStudioRuntime.templates.require("insert");
defaultStudioRuntime.templates.replace({
  ...base,
  component: (props) => {
    if (props.production.id !== "cardboard_camera") {
      const Original = base.component;
      return <Original {...props} />;
    }
    const f = Number(props.shot.params?.start) + props.frame;
    return (
      <svg
        width="1080"
        height="1920"
        viewBox="0 0 540 960"
        fontFamily="DejaVu Sans"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Paint />
        {f >= 150 && f < 750
          ? workshop(f)
          : f >= 990 && f < 1650
            ? science(f)
            : outdoors(f)}
      </svg>
    );
  },
});
