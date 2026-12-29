import {
  cream,
  cyan,
  dot,
  e,
  face,
  gold,
  ink,
  label,
  line,
  many,
  orange,
  ramp,
  rect,
  screen,
  sin,
  tr,
  tree,
  zoom,
} from "./art";
// Object plane 100, aperture 244, screen 424; magnification = -180/144.
export function ray(
  y: number,
  h: number,
  p: number,
  f: number,
  c: string,
  w: number,
) {
  const dy = ((h - y) * 324) / 144,
    d = `M100 ${y} l${324 * p} ${dy * p}`;
  return (
    <g opacity={p ? 1 : 0}>
      <g opacity=".13">{line(d, c, w * 4)}</g>
      {line(d, c, w)}
      {many(3, (i) => {
        const t = (f / 80 + i / 3) % 1;
        return t < p && dot(100 + 324 * t, y + dy * t, 2.3, "white");
      })}
      {dot(100, y, 5, c)}
      {dot(100 + 324 * p, y + dy * p, 5, c)}
    </g>
  );
}
function diagram(f: number, wide = 0) {
  const a = ramp(f, 1052, 1120),
    b = ramp(f, 1144, 1210),
    more = e(f, 1230, 1320),
    gap = 4 + wide * 17;
  return (
    <>
      {rect(244, 318, 180, 364, "#060e21")}
      {rect(424, 318, 58, 364, "#0b1324")}
      {line(
        `M244 ${500 - gap} V318 H424 M244 ${500 + gap} V682 H424`,
        "#e4a35d",
        10,
      )}
      {line("M424 318 V682", "#ebfff4", 7)}
      {line("M425 318 H488 M425 682 H488", "#475e76", 10)}
      {line(`M244 ${500 - gap} v-43 M244 ${500 + gap} v43`, "url(#foil)", 12)}
      {dot(100, 624, 95, "#0a1a2e", 11)}
      <g transform="translate(100 620)">{tree(f)}</g>
      <g
        opacity={more * (1 - wide * 0.5)}
        transform="translate(424 350) scale(-.65 -1.25)"
      >
        {tree(f)}
      </g>
      {more > 0 &&
        !wide &&
        many(11, (i) => (
          <g opacity=".64">
            {ray(
              400 + i * 20,
              500,
              ramp(f, 1230 + 4 * i, 1286 + 4 * i),
              f + i * 5,
              i % 2 ? "#f8df89" : "#99dcef",
              1.3,
            )}
          </g>
        ))}
      {wide > 0 &&
        many(6, (i) =>
          [380, 620].map((y) => (
            <g key={y} opacity=".72">
              {ray(
                y,
                500 + (i - 2.5) * wide * 6.8,
                1,
                f + i * 7,
                y === 380 ? orange : cyan,
                1.8,
              )}
            </g>
          )),
        )}
      {ray(380, 500, a, f, orange, 3.4)}
      {ray(620, 500, b, f, cyan, 3.4)}
      {dot(244, 500, 25, "url(#glow)")}
      {f < 1050 && (
        <g opacity={1 - e(f, 990, 1048)}>
          {rect(239, 313, 191, 374, "url(#board)", 4)}
          {rect(239, 461, 18, 78, "url(#foil)")}
          {dot(245, 500, 4, ink)}
        </g>
      )}
    </>
  );
}
export function science(f: number) {
  const compare = f >= 1440,
    wide = e(f, 1494, 1540),
    split = f >= 1578;
  return (
    <>
      {rect(0, 0, 540, 960, "url(#night)")}
      {many(46, (i) =>
        dot(
          (i * 131) % 541,
          25 + ((i * 179) % 902) + 5 * sin(i + f * 0.03),
          i % 3 ? 1 : 2,
          "#adffff35",
        ),
      )}
      {!compare && (
        <>
          {label("Light travels in", 144, 40)}
          {label("straight lines", 195, 44, gold)}
          <g transform={zoom(263, 491, 0.93 + 0.066 * e(f, 990, 1050))}>
            {diagram(f)}
          </g>
          {f >= 1030 && f < 1335 && (
            <>
              {line("M246 524 L206 703 L240 733", cream, 2)}
              {label("Tiny hole", 785, 35)}
            </>
          )}
          {f >= 1335 && (
            <>
              {line("M424 696 V727 L380 748", cyan, 2)}
              {label("Inverted image", 797, 38, cyan)}
            </>
          )}
        </>
      )}
      {compare && !split && (
        <>
          {label("A bigger hole?", 121, 41, gold)}
          {face(
            f,
            270,
            228,
            13 * sin(0.05 * f),
            f < 1500 ? "huh" : "wow",
            0,
            1,
            0.7,
          )}
          {diagram(f, wide)}
          <g transform={tr(270, 809)}>
            {dot(0, 0, 82, ink)}
            {dot(0, 0, 76, "url(#foil)")}
            {dot(0, 0, 4 + 21 * wide, "#0c172a")}
          </g>
        </>
      )}
      {split && (
        <>
          {[0, 1].map((i) => (
            <g key={i} transform={tr(0, 65 + 348 * i)}>
              {dot(82, 128, 47, "url(#foil)")}
              {dot(82, 128, i ? 16 : 3, ink)}
              {screen(f, 163, 0, 0.6, i ? 1 : 0.57, !!i)}
              {label(
                i ? "Brighter · blurrier" : "Dimmer · sharper",
                312,
                31,
                i ? gold : cyan,
              )}
            </g>
          ))}
          {face(
            f,
            267,
            854,
            10 * sin(f * 0.09),
            f > 1613 ? "happy" : "wow",
            0.6,
            -1,
            0.84,
          )}
          {many(3, (i) => (
            <g transform={tr(267, 854, 1, -57 + i * 15)}>
              {line("M0 -94 V-115", gold, 5)}
            </g>
          ))}
        </>
      )}
    </>
  );
}
