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
} from "./art";
const board = "url(#board)",
  foil = "url(#foil)",
  coffee = "#773c30";
function bench(f: number) {
  return (
    <>
      {rect(-600, -500, 1800, 1900, "url(#wall)")}
      {many(9, (i) => rect(i * 86 - 66, -60, 4, 500, "#4a213636"))}
      {many(2, (j) => (
        <g transform={tr(-10, 109 + j * 122)}>
          {rect(0, 0, 569, 22, "#422437", 4)}
          {rect(0, -6, 569, 11, "#df9055", 3)}
          {many(9, (i) => (
            <g transform={tr(20 + i * 63, 0, 0.7 + 0.3 * sin(i * 3 + j))}>
              {i % 3 === 1 ? (
                <>
                  {many(4, (k) =>
                    rect(
                      12 * k,
                      -78 + 7 * k,
                      11,
                      78 - k * 7,
                      [ink, gold, "#397777", "#dd5e39"][k],
                      2,
                    ),
                  )}
                </>
              ) : (
                <>
                  {many(4, (k) =>
                    line(
                      `M27 -20 l${10 * k - 17} ${-70 + 17 * sin(i + k)}`,
                      k % 2 ? gold : ink,
                      6,
                    ),
                  )}
                  {rect(0, -51, 50, 51, i % 2 ? "#4b9991" : "#ec9e4f", 7)}
                  {rect(4, -40, 41, 19, cream, 2)}
                </>
              )}
            </g>
          ))}
        </g>
      ))}
      {many(8, (i) => (
        <g transform={tr(35 + i * 68, 273, 1, 8 * cos(i))}>
          {dot(0, 0, 5, ink)}
          {rect(-5, 0, 10, 87, "#542f32", 4)}
          {rect(-10, 37, 20, 58, i % 2 ? "#e46334" : "#3c7774", 6)}
          {i % 2 === 0 && rect(-24, -6, 48, 17, foil, 4)}
        </g>
      ))}
      {path("M0 0 H139 L364 700 H0Z", "#ffed9938")}
      {dot(117, 239, 311, "url(#glow)")}
      {f < 198 && (
        <>
          <g
            transform={tr(
              269 + 10 * sin(f * 0.11),
              341 + 7 * cos(f * 0.13),
              0.85,
            )}
          >
            {line("M0 82 V229", ink, 45)}
            {face(f, 0, 0, 7 * sin(f * 0.09), "focus", 0, 1)}
            {path("M-49 84 Q0 102 49 84 L38 112 H-39Z", gold, 5)}
          </g>
        </>
      )}
      {many(10, (i) => (
        <g transform={tr(-300, 465 + 107 * i)}>
          {rect(0, 0, 1200, 108, "url(#wood)")}
          {line("M0 0 H1200", coffee, 4)}
          {line("M0 4 H1200", "#ffdb94", 2)}
          {many(6, (k) =>
            line(
              `M0 ${15 + k * 15} q180 ${-19 + 6 * k} 329 0 t316 ${8 * sin(i + k)} t466 0`,
              "#75342940",
              1.6,
            ),
          )}
          {dot(340 + ((i * 181) % 470), 63, 41, "#84383040", 9)}
          {dot(340 + ((i * 181) % 470), 63, 23, "#642e2744", 4)}
        </g>
      ))}
    </>
  );
}
function shears(open: number, grip: boolean) {
  return (
    <>
      {[-1, 1].map((i) => (
        <g key={i} transform={`rotate(${i * (3 + open * 17)})`}>
          {path(`M-5 ${-77} L${i * 12} -5 L${i * 13} 42 H0Z`, foil, 2)}
          {dot(12 * i, 54, 18, ink, 26)}
          {dot(12 * i, 54, 14, "#fb6541", 22)}
          {dot(12 * i, 54, 8, grip ? cream : coffee, 14)}
        </g>
      ))}
      {dot(0, 0, 8, ink)}
      {dot(-1, -1, 5, gold)}
      {grip && (
        <>
          {rect(-18, 65, 42, 31, cream, 13)}
          {dot(21, 63, 10, cream, 18)}
        </>
      )}
    </>
  );
}
function roll() {
  return (
    <>
      {dot(0, 9, 46, "#101324")}
      {dot(0, 0, 46, "#30374a")}
      {dot(0, 0, 28, "#e6d1ab")}
      {dot(0, 0, 21, "#693c35")}
      {line("M-36 -14 Q-27 -36 -5 -38", "#667085", 4)}
    </>
  );
}
function carton() {
  return (
    <>
      {path("M-98 -56 L-42 -99 H100 L51 -56Z", "#ffe1a1", 3, coffee)}
      {path("M51 -56 L100 -99 V26 L51 74Z", "#a54f2f", 3, coffee)}
      {rect(-98, -56, 149, 130, board, 3)}
      {path("M-53 -56 L2 -99 H30 L-25 -56 V-12 L-53 -16Z", "#ffca7a")}
      {line("M-80 52 H-40 M-80 43 H-60", coffee, 4)}
    </>
  );
}
function materials(f: number) {
  const places = [
    [177, 627, 185],
    [402, 595, 211],
    [352, 760, 229],
    [104, 798, 247],
    [224, 780, 267],
    [460, 790, 289],
  ];
  return (
    <g
      transform={
        f < 198
          ? zoom(246, 493, 1 + 0.13 * e(f, 150, 197))
          : f < 254
            ? zoom(270, 675, 1.16)
            : zoom(316, 744, 1.19)
      }
    >
      {bench(f)}
      {places.map(([x, y, t], i) => {
        const p = ramp(f, t - (i ? 16 : 34), t),
          release = e(f, t + 1, t + 10),
          d = x < 270 ? -1 : 1;
        if (!p) return null;
        const a = x + (i ? d * 323 : 0) * (1 - p) ** 2,
          b =
            y - (i ? 130 : 180) * (1 - p * p) - 5 * sin(PI * ramp(f, t, t + 6));
        return (
          <g key={i}>
            {dot(
              a,
              y + (i === 0 ? 71 : 38),
              i === 0 ? 116 : 55,
              `rgba(54,18,30,${0.3 * p})`,
              16,
            )}
            <g
              transform={tr(
                a,
                b,
                1 + 0.13 * (1 - p),
                d * (23 * (1 - p) + 4 * sin(PI * ramp(f, t, t + 7))),
              )}
            >
              {i === 0 ? (
                carton()
              ) : i === 1 ? (
                <>
                  {rect(-52, -56, 112, 117, foil, 2)}
                  {rect(-66, -65, 27, 138, foil, 12)}
                  {dot(-52, -58, 10, ink, 5)}
                </>
              ) : i === 2 ? (
                <g transform="rotate(-8)">
                  {rect(-71, -71, 142, 140, "#fffeeac9", 2)}
                  {path("M38 69 L71 33 L71 69Z", "#fff")}
                </g>
              ) : i === 3 ? (
                roll()
              ) : i === 4 ? (
                <>
                  {line("M0 -47 L-19 49", ink, 5)}
                  {line("M0 -47 L-19 49", cream, 2)}
                  {dot(0, -43, 13, "#f53a49")}
                </>
              ) : (
                shears(0.35, false)
              )}
              {release < 1 &&
                (i === 0 ? [-1, 1] : [d]).map((side) => {
                  const hx =
                      side * ([90, 48, 64, 38, 0, 14][i] + 240 * release),
                    hy = [15, 0, 8, 0, -42, 56][i] - 152 * release;
                  return (
                    <g key={side}>
                      {line(
                        i
                          ? `M${side * 540} 228 Q${side * 210} 70 ${hx} ${hy}`
                          : `M${269 - a} ${417 - b} L${side * 157 + 42} ${521 - b} L${hx} ${hy}`,
                        ink,
                        19,
                      )}
                      {hand(
                        hx,
                        hy,
                        -side * 76,
                        i === 4 ? 0.66 : 1,
                        1 - release,
                      )}
                    </g>
                  );
                })}
            </g>
          </g>
        );
      })}
    </g>
  );
}
// Rounded rectangular cut; sample the tool tip and the cut from one perimeter.
function cut(f: number, start: number, end: number, w: number, h: number) {
  const p = ramp(f, start, end),
    drop = e(f, end, end + 11),
    n = start === 345 ? 5 : 8;
  function point(t: number) {
    const a = 2 * PI * t,
      corner = (v: number) => Math.sign(v) * Math.abs(v) ** 0.37;
    return [270 + w * corner(sin(a)), 697 - h * corner(cos(a))];
  }
  const samples = Array.from({ length: 401 }, (_, i) => point(i / 400));
  const length = [0];
  samples
    .slice(1)
    .forEach(([x, y], i) =>
      length.push(length[i] + Math.hypot(x - samples[i][0], y - samples[i][1])),
    );
  const at = (u: number) =>
    samples[length.findIndex((v) => v >= u * length[400])];
  const [x, y] = at(p),
    [a, b] = at((p + 0.016) % 1),
    r = (Math.atan2(b - y, a - x) * 180) / PI + 90;
  const s = w < 80 ? 0.67 : 0.78,
    angle = (r * PI) / 180;
  const hx = x - 141 * s * sin(angle),
    hy = y + 141 * s * cos(angle);
  const shape = "M" + samples.join(" L") + " Z";
  return (
    <>
      {p === 1 && path(shape, "#10172b")}
      <g transform={tr(drop * 125, drop * 390, 1, 0)}>
        {p === 1 && path(shape, board, 3, coffee)}
        {line(
          "M" +
            samples
              .slice(0, length.findIndex((v) => v >= p * length[400]) + 1)
              .join(" L"),
          ink,
          4,
        )}
      </g>
      <g transform={tr(380 * drop, 0)}>
        {line(`M310 1180 Q${hx + 34} ${hy + 150} ${hx} ${hy}`, ink, 23)}
        <g transform={tr(x, y, s, r)}>
          <g transform="translate(0 73)">
            {shears(0.5 + 0.5 * cos(2 * PI * n * p), true)}
          </g>
        </g>
      </g>
    </>
  );
}
export function workshop(f: number) {
  if (f < 300) return materials(f);
  const p = e(f, 300, 334),
    back = f >= 510,
    macro = f >= 461 && f < 510;
  const scale = macro
    ? 2.65 + 0.65 * e(f, 461, 510)
    : f < 345
      ? 1.09
      : f < 408
        ? 1.63
        : f < 461
          ? 1.27
          : f < 582
            ? 0.96
            : 1.1;
  const press = e(f, 408, 447),
    pin = e(f, 462, 491) - e(f, 494, 508),
    paper = e(f, 582, 623),
    hood = e(f, 693, 734);
  const hx = 82 - 323 * (1 - p),
    hy = 709 - 59 * (1 - p);
  return (
    <g transform={zoom(270, macro ? 690 : f < 345 ? 553 : 668, scale)}>
      {bench(f)}
      <g transform={tr(-323 * (1 - p), -59 * (1 - p))}>
        {dot(262, 897, 238, "#491e3266", 43)}
        {path("M65 529 L138 469 H541 L475 529Z", "#ffcd7f", 4, coffee)}
        {path("M475 529 L541 469 V801 L475 865Z", "#984327", 4, coffee)}
        {rect(65, 529, 410, 336, board, 5)}
        {line("M71 535 H469", "#ffe395", 5)}
        {line("M70 857 H470", coffee, 4)}
        {many(30, (i) =>
          rect(
            80 + ((i * 173) % 355),
            555 + ((i * 131) % 290),
            6 + (i % 11),
            2,
            "#8f35232b",
          ),
        )}
        {f >= 408 && !back && rect(226, 661, 88, 72, ink, 11)}
        {f >= 582 && rect(103, 561, 334, 272, "#10172b", 13)}
        {f >= 408 && !back && (
          <g
            transform={tr(
              270 + 318 * (1 - press),
              697 - 139 * (1 - press),
              1,
              -16 * (1 - press),
            )}
          >
            {path(
              `M-82 -70 Q0 ${-70 + 43 * (1 - press)} 82 -70 V70 Q0 ${70 - 43 * (1 - press)} -82 70Z`,
              foil,
              2,
              "#768096",
            )}
            {many(12, (i) =>
              line(
                `M${-72 + i * 12} -61 l${12 * cos(i)} ${8 + 12 * sin(i * 8) ** 2} l12 8`,
                "#ffffff66",
                2,
              ),
            )}
            {f >= 490 && dot(0, 0, 3, ink)}
            {f < 461 && (
              <g transform={tr(250 * e(f, 447, 461), 0)}>
                {line("M70 1 L344 139", ink, 20)}
                {hand(70, 1, -70)}
              </g>
            )}
          </g>
        )}
        {f >= 582 && (
          <g transform={tr(456 * (1 - paper), -100 * (1 - paper))}>
            {rect(92, 551, 356, 292, "#f8ffeedb", 4)}
            {path("M95 554 H440 L95 828Z", "#ffffff38")}
            {f < 638 && (
              <g transform={tr(250 * e(f, 624, 638), 0)}>
                {line("M434 680 L650 918", ink, 23)}
                {hand(434, 680, -54)}
              </g>
            )}
          </g>
        )}
        {f >= 638 &&
          many(4, (i) => {
            const a = 638 + i * 13,
              u = e(f, a, a + 12),
              len = i % 2 ? 304 : 366;
            if (f < a) return null;
            return (
              <g
                transform={tr(
                  [87, 453, 453, 87][i],
                  [545, 545, 849, 849][i],
                  1,
                  90 * i,
                )}
              >
                {rect(0, -13, len * u, 26, ink, 1)}
                {rect(0, -10, len * u, 3, "#465067")}
                {f < a + 13 && (
                  <g transform={tr(len * u, -29, 0.69)}>
                    {line("M0 0 Q98 -95 52 -482", ink, 35)}
                    {roll()}
                    {hand(27, -14, -95)}
                  </g>
                )}
              </g>
            );
          })}
        {f >= 693 && (
          <g transform={tr(410 * (1 - hood), -215 * (1 - hood))}>
            {path("M75 534 H465 V860 H75Z M111 569 V825 H429 V569Z", ink)}
            {path("M111 569 L149 609 H391 L429 569Z", "#0c1426")}
            {path("M111 825 L149 785 H391 L429 825Z", "#43506a")}
            {path(
              "M111 569 L149 609 V785 L111 825Z M429 569 L391 609 V785 L429 825Z",
              "#293654",
            )}
            {line("M465 704 L645 820", ink, 23)}
            {hand(458, 704, -68)}
          </g>
        )}
      </g>
      {line(`M-70 990 Q-12 752 ${hx} ${hy}`, ink, 26)}
      {hand(hx, hy, 61, 1.18)}
      {f < 345 && (
        <>
          {line(`M610 876 Q559 797 ${hx + 376} ${hy}`, ink, 24)}
          {hand(hx + 376, hy, -65)}
        </>
      )}
      {f >= 345 && f < 408 && cut(f, 345, 396, 44, 36)}
      {f >= 510 && f < 582 && cut(f, 510, 570, 167, 136)}
      {macro && (
        <g transform={tr(270 + 73 * (1 - pin), 697 - 91 * (1 - pin), 0.58, 39)}>
          {path("M0 6 L-4 -136 H4Z", foil, 1)}
          {dot(0, -139, 14, "#ef4043")}
          {dot(-4, -145, 4, cream)}
          {line("M6 -108 L87 -267", ink, 29)}
          {hand(3, -109, 155, 1.15)}
        </g>
      )}
    </g>
  );
}
