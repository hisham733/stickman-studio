import React from "react";
export const ink = "#19263d",
  cream = "#fff6db",
  gold = "#ffbb39",
  cyan = "#63f7ff",
  orange = "#ff9936";
export const { sin, cos, PI } = Math;
export const many = (n: number, fn: (i: number) => React.ReactNode) =>
  Array.from({ length: n }, (_, i) => (
    <React.Fragment key={i}>{fn(i)}</React.Fragment>
  ));
export const ramp = (f: number, a: number, b: number) =>
  Math.max(0, Math.min(1, (f - a) / (b - a)));
export function e(f: number, a: number, b: number) {
  const x = ramp(f, a, b);
  return x * x * (3 - 2 * x);
}
export const tr = (x: number, y: number, s = 1, r = 0) =>
  `translate(${x} ${y}) rotate(${r}) scale(${s})`;
export const zoom = (x: number, y: number, s: number) =>
  `translate(270 480) scale(${s}) translate(${-x} ${-y})`;
export const rect = (
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  r = 0,
) => <rect x={x} y={y} width={w} height={h} fill={color} rx={r} />;
export const dot = (x: number, y: number, r: number, color: string, ry = r) => (
  <ellipse cx={x} cy={y} rx={r} ry={ry} fill={color} />
);
export const path = (d: string, color: string, w = 0, line = ink) => (
  <path d={d} fill={color} stroke={line} strokeWidth={w} />
);
export const line = (d: string, c = ink, w = 6) => path(d, "none", w, c);
export const label = (
  text: string,
  y: number,
  size = 32,
  c = cream,
  x = 270,
) => (
  <text
    x={x}
    y={y}
    textAnchor="middle"
    fill={c}
    fontWeight="bold"
    fontSize={size}
    letterSpacing={-0.6}
  >
    {text}
  </text>
);
export function Paint() {
  return (
    <defs>
      {Object.entries({
        sky: ["#409ee0", "#9febe9", "#fff6ce"],
        lawn: ["#beda60", "#6abe66", "#20786c"],
        wood: ["#efb572", "#c57a47", "#824033"],
        board: ["#ffd586", "#e69850", "#bc6134"],
        foil: ["#7394ad", "#fff", "#94adc3", "#eafaff", "#73869e"],
        night: ["#102039", "#203e58", "#0e1830"],
        wall: ["#663d3c", "#c37a45", "#ffcf75"],
        face: ["#fffef1", "#fffae6", "#ffd195"],
        leaf: ["#fff063", "#ffab24", "#ed5530", "#ae3040"],
      }).map(([id, colors]) => (
        <linearGradient
          key={id}
          id={id}
          x2={id === "foil" || id === "wood" ? 0.65 : 0.15}
          y2="1"
        >
          {colors.map((color, i) => (
            <stop key={i} offset={i / (colors.length - 1)} stopColor={color} />
          ))}
        </linearGradient>
      ))}
      <radialGradient id="glow">
        <stop stopColor="#fff6b2" stopOpacity=".8" />
        <stop offset="1" stopColor="#ffeaa2" stopOpacity="0" />
      </radialGradient>
      <clipPath id="view">
        <rect width="540" height="440" rx="6" />
      </clipPath>
      <filter id="blur" x="-10%" y="-10%" width="120%" height="120%">
        <feGaussianBlur stdDeviation="7" />
      </filter>
    </defs>
  );
}
// Local origin at trunk foot. Same silhouette in the garden and the optical section.
export function tree(f: number) {
  return (
    <>
      {path(
        "M-26 0 Q-4 -8 -10 -83 L-63 -145 L-13 -107 L-20 -184 L5 -131 L47 -172 L13 -105 Q4 -22 26 0Z",
        "#67303e",
      )}
      {line("M-12 -7 Q0 -29 -4 -81", "#ba6342", 4)}
      <g transform={`rotate(${1.4 * sin(f * 0.058)} 0 -90)`}>
        {dot(0, -140, 89, "#bb3e36", 49)}
        {[
          [-56, -138, 46],
          [53, -147, 49],
          [1, -180, 60],
          [-19, -139, 45],
          [73, -129, 27],
          [-69, -163, 27],
          [25, -190, 33],
        ].map(([x, y, r], i) => (
          <g key={i}>
            {dot(x, y, r, "url(#leaf)")}
            {many(5, (j) =>
              dot(
                x + r * (j - 2) * 0.28,
                y - r * 0.52 + 6 * sin(i + j * 4),
                r * 0.104,
                "#fff79d99",
                r * 0.07,
              ),
            )}
          </g>
        ))}
        {many(14, (i) => (
          <g transform={tr(87 * sin(i * 4), -146 + 32 * cos(i * 7), 1, i * 34)}>
            {dot(0, 0, 6, "#b7373599", 2.6)}
          </g>
        ))}
      </g>
    </>
  );
}
export function wings(f: number, x: number, y: number, s = 1) {
  return (
    <g transform={tr(x, y, s, 14 * sin(f * 0.09))}>
      {[-1, 1].map((d) => (
        <g
          key={d}
          transform={`scale(${d * (f > 1714 ? 0.9 + 0.08 * sin(f * 0.22) : 0.68 + 0.31 * sin(f * 0.62))} 1)`}
        >
          {path(
            "M0 1 Q13 -32 26 -22 Q34 -10 17 2 Q29 19 14 18 Q4 17 0 1",
            "#eb4096",
            3,
          )}
          {dot(18, -12, 5, "#ffbfc5")}
          {dot(13, 9, 4, gold)}
        </g>
      ))}
      {line("M0 9 V-7 M-5 -13 L0 -7 L5 -13", ink, 3)}
    </g>
  );
}
export function flight(f: number) {
  return f >= 1650
    ? [
        409 - 140 * e(f, 1650, 1695) + 19 * sin((f - 1650) * 0.19),
        139 + 340 * e(f, 1650, 1695),
      ]
    : [268 + 140 * sin((f - 890) * 0.034), 139 + 49 * sin((f - 900) * 0.064)];
}
export function garden(f: number, parallax = 0, showWings = true) {
  const [x, y] = flight(f);
  return (
    <g clipPath="url(#view)">
      {rect(0, 0, 540, 440, "url(#sky)")}
      {dot(84, 76, 159, "url(#glow)")}
      {many(5, (i) => (
        <g
          transform={tr(
            ((i * 167 + f * 0.18) % 770) - 121 + parallax,
            40 + ((i * 73) % 115),
            0.54 + i * 0.12,
          )}
        >
          {path(
            "M-79 0 Q-82 -18 -56 -18 Q-41 -50 -18 -31 Q16 -89 44 -24 Q82 -29 85 0Z",
            "#fffdf0dc",
          )}
        </g>
      ))}
      {path(
        `M-40 257 Q${115 + parallax} 76 290 237 Q451 129 585 223 V370 H-40Z`,
        "#79b9af",
      )}
      {many(23, (i) =>
        dot(
          i * 26 - 10,
          270 + 17 * sin(i * 3),
          33,
          "#428d83",
          39 + 15 * cos(i),
        ),
      )}
      {path("M0 284 Q155 239 540 269 V440 H0Z", "url(#lawn)")}
      {path(
        "M390 290 Q299 320 358 354 Q404 382 228 440 H401 Q463 381 385 348 Q327 320 406 290",
        "#f5d483",
      )}
      {dot(398, 300, 104, "#39684966", 13)}
      <g transform="translate(394 292)">
        {rect(-72, -76, 137, 78, "#f19650")}
        {rect(27, -120, 19, 47, "#b7523c")}
        {path("M-88 -67 L-47 -124 H36 L83 -67Z", "#92324a")}
        {path("M-79 1 V-70 L-30 -121 L19 -71 V1Z", "#fff1b5")}
        {line("M-90 -68 L-31 -128 L26 -69", "#e74d3c", 10)}
        {rect(-50, -43, 34, 44, "#33727b", 7)}
        {dot(-24, -20, 3, gold)}
        {dot(-32, -72, 12, "#3d7e96")}
        {rect(30, -48, 24, 26, cream)}
        {rect(33, -44, 18, 18, "#30617a")}
        {line("M42 -45 V-24 M32 -35 H53", cream, 2)}
      </g>
      {many(14, (i) => (
        <g transform={tr(469 + i * 13, 308 + i)}>
          {rect(0, -39, 9, 40, cream, 3)}
          {rect(-2, -24, 16, 5, cream)}
        </g>
      ))}
      {dot(147, 316, 99, "#326d5066", 14)}
      <g transform="translate(143 315)">{tree(f)}</g>
      {many(54, (i) => {
        const a = (i * 113) % 544,
          b = 319 + i * 2.4;
        return (
          <g transform={tr(a, b, 0.45 + i * 0.015, 10 * sin(f * 0.1 + i))}>
            {path(
              "M0 0 Q-3 -14 -15 -21 L-3 -12 L2 -30 L5 -10 L14 -17 L6 0",
              i % 2 ? "#297b53" : "#c5df56",
            )}
            {i % 3 === 0 && (
              <>
                {many(5, (j) =>
                  dot(
                    6 * cos(j * 1.257),
                    -24 + 6 * sin(j * 1.257),
                    5,
                    i % 2 ? cream : "#ff7061",
                  ),
                )}
                {dot(0, -24, 4, gold)}
              </>
            )}
          </g>
        );
      })}
      {showWings && wings(f, x, y, 0.96)}
    </g>
  );
}
export function screen(
  f: number,
  x: number,
  y: number,
  s: number,
  light = 0.88,
  blur = false,
) {
  return (
    <g transform={tr(x, y, s)}>
      {rect(-18, -18, 576, 476, "#080f22", 16)}
      {rect(-7, -7, 554, 454, "#aab9ba", 9)}
      <g clipPath="url(#view)">
        {rect(0, 0, 540, 440, "#10162a")}
        <g
          transform="translate(540 440) rotate(180)"
          opacity={light}
          filter={blur ? "url(#blur)" : undefined}
        >
          {garden(f)}
        </g>
        {many(22, (i) => rect(0, 20 * i, 540, 1, "#fff5d513"))}
      </g>
    </g>
  );
}
export function hand(x: number, y: number, r = 0, s = 1, close = 1) {
  return (
    <g transform={tr(x, y, s, r)}>
      {rect(-18, -19, 44, 41, "url(#face)", 16)}
      {many(3, (i) => (
        <g transform={tr(-12 + i * 12, -9, 1, (i - 1) * (1 - close) * 22)}>
          {rect(-7, -20 - (1 - close) * 9, 14, 28 + (1 - close) * 9, ink, 7)}
          {rect(-5, -18 - (1 - close) * 9, 10, 24 + (1 - close) * 9, cream, 6)}
        </g>
      ))}
      {path("M18 14 Q36 -11 15 -16 Q0 -20 1 -9 Q3 -3 13 -3", "url(#face)", 3)}
    </g>
  );
}
export function face(
  f: number,
  x: number,
  y: number,
  r: number,
  mood: string,
  gx: number,
  gy: number,
  s = 1,
) {
  const blink = 1 - 0.95 * Math.max(0, 1 - Math.abs(((f + 32) % 101) - 50) / 3),
    fun = mood === "happy",
    wow = mood === "wow",
    huh = mood === "huh",
    focus = mood === "focus";
  return (
    <g transform={tr(x, y, s, r)}>
      {dot(0, 0, 95, ink)}
      {dot(0, 0, 89, "url(#face)")}
      {path("M-84 -28 Q-57 -97 11 -82 Q-60 -66 -84 -28", "#fff")}
      {line("M-32 -87 Q-43 -115 -62 -105 M-28 -86 Q-29 -114 -11 -117", ink, 7)}
      <g transform={tr(gx * 12, gy * 8)}>
        {[-1, 1].map((i) => (
          <g key={i} transform={tr(i * 36, 0)}>
            {dot(i * 15, 25, 15, "#ff987f88", 7)}
            {line(
              `M-14 ${-33 + (focus ? i * 8 : huh ? i * 11 : 0)} q14 ${wow ? -17 : -8} 28 ${focus ? -i * 16 : 0}`,
              ink,
              5,
            )}
            {fun ? (
              line("M-10 4 Q0 -13 10 4", ink, 6)
            ) : (
              <g transform={tr(gx * 6, gy * 6)}>
                {dot(0, 0, wow ? 13 : 10, ink, (focus ? 11 : 18) * blink)}
                {blink > 0.5 && dot(3, -6, 3, "white")}
              </g>
            )}
          </g>
        ))}
        {wow
          ? dot(0, 42, 10, ink, 14)
          : fun
            ? path("M-24 33 Q0 41 25 30 Q5 80 -24 33", ink)
            : line(
                huh
                  ? "M-13 45 Q-5 34 12 42"
                  : focus
                    ? "M-10 41 l17 -3"
                    : "M-16 35 Q-1 51 17 34",
                ink,
                5,
              )}
      </g>
    </g>
  );
}
