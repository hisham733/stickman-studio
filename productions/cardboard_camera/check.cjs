// Numerical checks on the real template's element tree. No browser or raster output.
const { createRequire } = require("node:module"),
  assert = require("node:assert/strict");
const req = createRequire(
  require("node:path").resolve("remotion-entry/package.json"),
);
const ts = req("typescript"),
  fs = require("node:fs");
for (const ext of [".ts", ".tsx"])
  require.extensions[ext] = (m, file) => {
    const source = fs.readFileSync(file, "utf8");
    m._compile(
      ts.transpileModule(source, {
        fileName: file,
        compilerOptions: {
          esModuleInterop: true,
          module: ts.ModuleKind.CommonJS,
          jsx: ts.JsxEmit.ReactJSX,
          target: ts.ScriptTarget.ES2020,
        },
      }).outputText,
      file,
    );
  };
req("./src/cardboard-camera/register");
const { ray } = req("./src/cardboard-camera/science"),
  { screen, flight } = req("./src/cardboard-camera/art");
const template = req(
  "./src/studio/runtime",
).defaultStudioRuntime.templates.require("insert").component;
const production = require("./studio_production.json");
let count = 0;
for (const [shotIndex, shot] of production.shots.entries()) {
  assert.equal(shot.params.start, count);
  for (let frame = 0; frame < shot.durationInFrames; frame++, count++) {
    const svg = template({ shot, production, shotIndex, frame });
    assert.equal(svg.type, "svg");
    assert.ok(svg.props.children[1]);
    const data = JSON.stringify(svg, (k, v) => {
      if (typeof v === "number") assert.ok(Number.isFinite(v));
      return v;
    });
    assert.ok(
      !data.includes("NaN") && !data.includes("Infinity"),
      "bad geometry at " + count,
    );
    if (data.includes("translate(540 440) rotate(180)") && count < 1650) {
      const [x, y] = flight(count);
      assert.ok(x > 0 && x < 540 && y > 0 && y < 440);
      assert.ok(
        JSON.stringify(screen(count, 0, 0, 1)).includes(
          "translate(540 440) rotate(180)",
        ),
      );
    }
  }
}
assert.equal(count, 1800);
for (let y = 380; y <= 620; y += 20)
  for (const h of [483, 500, 517]) {
    const d = ray(y, h, 1, 0, "white", 2).props.children[1].props.d;
    const [x0, y0, dx, dy] = d.match(/-?[\d.]+/g).map(Number);
    assert.equal(x0 + dx, 424);
    assert.equal(y0 + ((244 - x0) * dy) / dx, h);
    assert.equal(y0 + dy, 500 - 1.25 * (y - 500) + 2.25 * (h - 500));
  }
console.log(
  "1800 element trees, 28 contiguous shots, screen inversion and 39 ray cases passed",
);
