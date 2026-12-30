import { strict as assert } from "node:assert";
import {
  MeshBuilder,
  ResourceCache,
  addGearMesh,
  gearProfile,
  liquidLevel,
  meshedGearAngle,
  normalizeRendererMode,
  parseColor,
  projectorMatrix,
  recommendRenderer,
  resolveRendererMode,
  roundedRectPoints,
  withAlpha,
  GOLD_PALETTE,
} from "../src/studio/webgl";

function testRendererSelection() {
  assert.equal(normalizeRendererMode("WebGL2"), "webgl2");
  assert.equal(normalizeRendererMode("hybrid"), "hybrid");
  assert.equal(normalizeRendererMode("unknown"), null);
  const legacy = resolveRendererMode({});
  assert.equal(legacy.mode, "svg");
  assert.equal(legacy.explicit, false);
  const explicit = resolveRendererMode({ production: { renderer: "hybrid" } });
  assert.equal(explicit.mode, "hybrid");
  assert.equal(explicit.source, "production");
  const shot = resolveRendererMode({
    production: { renderer: "hybrid" },
    shot: { renderer: "webgl2" },
  });
  assert.equal(shot.mode, "webgl2");
  assert.equal(shot.source, "shot");
  assert.equal(recommendRenderer({ mechanical: true, captions: true }), "hybrid");
  assert.equal(recommendRenderer({ mechanical: true, captions: false }), "webgl2");
  assert.equal(recommendRenderer({ stickman: true }), "svg");
}

function testGeometryAndMaterials() {
  const profile = gearProfile(30, 5, 12, 0, 0);
  assert.equal(profile.length, 30 * 12);
  assert.ok(profile.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
  const builder = new MeshBuilder();
  addGearMesh(builder, { teeth: 12, module: 5, color: GOLD_PALETTE.main, sideColor: GOLD_PALETTE.side });
  assert.ok(builder.vertices.length > 0 && builder.indices.length > 0);
  const rect = roundedRectPoints(0, 0, 100, 50, 8);
  assert.ok(rect.length >= 12);
  assert.ok(Math.abs(meshedGearAngle({ driverAngleDeg: 10, driverTeeth: 30, drivenTeeth: 12 }) + 25) < 1e-9);
  assert.equal(liquidLevel({ bottom: 100, top: 0, fill: 0.25 }), 75);
  const color = parseColor("#336699");
  assert.ok(Math.abs(color[0] - 0x33 / 255) < 1e-9);
  assert.equal(withAlpha(color, 0.5)[3], 0.5);
  const matrix = projectorMatrix({ yaw: 0, pitch: 0.2, targetY: 0, zoom: 1 });
  assert.equal(matrix.length, 16);
}

function testResourceCache() {
  let created = 0;
  let disposed = 0;
  const cache = new ResourceCache<string, { id: number }>(
    (key) => ({ id: ++created + key.length }),
    () => {
      disposed += 1;
    },
  );
  const a = cache.get("mesh-a");
  const b = cache.get("mesh-a");
  assert.equal(a, b);
  assert.equal(created, 1);
  assert.equal(cache.size, 1);
  cache.clear();
  assert.equal(disposed, 1);
}

testRendererSelection();
testGeometryAndMaterials();
testResourceCache();
console.log("studio-webgl.test.tsx: all checks passed");
