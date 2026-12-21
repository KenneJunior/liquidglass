import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCrackLines,
  buildShapeBoundaryPolygon,
  clampImpactPoint,
  computeGlintIntensity,
  computePolygonMetrics,
  computeVoronoiCells,
  generateImpactSeeds,
  generateMicroSplinters,
  initializeShardStates,
  pointInConvexPolygon,
  resolveShatterMode,
  stepMicroSplinters,
  stepShardPhysics,
  toClipPathPolygon,
  type ShardMotionConfig,
} from "../src/core/ShatterUtils.ts";

test("exact Voronoi tessellation is watertight and conserves total area for rectangles", () => {
  const W = 360;
  const H = 100;
  const impact = { x: 110, y: 45 };
  const boundary = buildShapeBoundaryPolygon(W, H, 0);
  const seeds = generateImpactSeeds(W, H, 16, impact, boundary, 42);
  const cells = computeVoronoiCells(seeds, boundary, impact, W, H);

  assert.ok(cells.length >= 12, `Expected at least 12 valid cells, got ${cells.length}`);

  const totalArea = cells.reduce((sum, c) => sum + c.area, 0);
  const expectedArea = W * H;
  assert.ok(
    Math.abs(totalArea - expectedArea) < expectedArea * 0.005,
    `Expected watertight area ~${expectedArea}, got ${totalArea}`
  );

  for (const cell of cells) {
    assert.ok(cell.vertices.length >= 3);
    assert.ok(cell.edgeIsCut.length === cell.vertices.length);
    assert.ok(cell.edgeIsCut.some(Boolean), "Each cell should have at least one interior cut edge");
    assert.ok(pointInConvexPolygon(cell.centroid, cell.vertices), "Centroid should lie inside convex shard");
  }
});

test("exact Voronoi tessellation respects circular silhouettes", () => {
  const size = 220;
  const impact = { x: 90, y: 80 };
  const boundary = buildShapeBoundaryPolygon(size, size, size / 2);
  const boundaryMetrics = computePolygonMetrics(boundary);
  const seeds = generateImpactSeeds(size, size, 18, impact, boundary, 7);
  const cells = computeVoronoiCells(seeds, boundary, impact, size, size);

  const totalArea = cells.reduce((sum, c) => sum + c.area, 0);
  assert.ok(
    Math.abs(totalArea - boundaryMetrics.area) < boundaryMetrics.area * 0.01,
    `Expected circular area ~${boundaryMetrics.area.toFixed(1)}, got ${totalArea.toFixed(1)}`
  );
  assert.ok(
    cells.every((c) => c.vertices.every((v) => Math.hypot(v.x - size / 2, v.y - size / 2) <= size / 2 + 1.5)),
    "All circular shards must stay inside the circle radius"
  );
});

test("buildCrackLines orders interior fracture seams outward from impact point", () => {
  const W = 220;
  const H = 220;
  const impact = { x: 60, y: 60 };
  const boundary = buildShapeBoundaryPolygon(W, H, 24);
  const seeds = generateImpactSeeds(W, H, 14, impact, boundary, 13);
  const cells = computeVoronoiCells(seeds, boundary, impact, W, H);
  const cracks = buildCrackLines(cells, impact, W, H, 13);

  assert.ok(cracks.length >= cells.length);
  for (let i = 1; i < cracks.length; i++) {
    assert.ok(cracks[i].order >= cracks[i - 1].order, "Crack segments should be sorted radially");
  }
  assert.ok(cracks.some((c) => c.kind === "primary"));
  assert.ok(cracks.some((c) => c.kind === "secondary"));
});

test("shard ballistic physics runs tension beat, explodes outward, tumbles in 3D, and dissolves deterministically", () => {
  const W = 320;
  const H = 100;
  const impact = { x: 160, y: 50 };
  const boundary = buildShapeBoundaryPolygon(W, H, 50);
  const seeds = generateImpactSeeds(W, H, 12, impact, boundary, 99);
  const cells = computeVoronoiCells(seeds, boundary, impact, W, H);

  const cfg: ShardMotionConfig = {
    mode: "scattered",
    velocity: 560,
    gravity: 840,
    drag: 2.2,
    spinMax: 72,
    depth3d: 1,
    crackDurationMs: 80,
    fadeDelayMs: 280,
    fadeDurationMs: 420,
    totalDurationMs: 1200,
    viewportW: 1440,
    viewportH: 900,
  };

  const shards = initializeShardStates(cells, impact, cfg, 99);
  assert.equal(shards.length, cells.length);

  // During crack propagation beat, shards stay locked with only micro-tremor
  for (const s of shards) {
    stepShardPhysics(s, 40, 0.016, cfg);
    assert.equal(s.launched, false);
    assert.ok(Math.hypot(s.x, s.y) < 3);
    assert.equal(s.opacity, 1);
  }

  // Advance past crack beat through flight & fade
  let elapsed = 80;
  for (let frame = 0; frame < 60; frame++) {
    elapsed += 16;
    for (const s of shards) {
      stepShardPhysics(s, elapsed, 0.016, cfg);
    }
  }

  assert.ok(shards.every((s) => s.launched));
  const avgDisp = shards.reduce((sum, s) => sum + Math.hypot(s.x, s.y), 0) / shards.length;
  assert.ok(avgDisp > 80, `Expected significant ballistic dispersal, got ${avgDisp.toFixed(1)}px`);
  assert.ok(
    shards.some((s) => Math.abs(s.rx) > 5 || Math.abs(s.ry) > 5),
    "Expected 3D tumble rotation on shards"
  );
  assert.ok(
    shards.every((s) => s.opacity <= 0.05),
    "Expected shards to fade out cleanly by end of lifetime"
  );
});

test("crumble mode separates tightly without blasting off-screen", () => {
  const boundary = buildShapeBoundaryPolygon(220, 220, 24);
  const impact = { x: 110, y: 110 };
  const seeds = generateImpactSeeds(220, 220, 12, impact, boundary, 5);
  const cells = computeVoronoiCells(seeds, boundary, impact, 220, 220);

  const cfg: ShardMotionConfig = {
    mode: "crumble",
    velocity: 500,
    gravity: 800,
    drag: 2.2,
    spinMax: 60,
    depth3d: 1,
    crackDurationMs: 70,
    fadeDelayMs: 320,
    fadeDurationMs: 380,
    totalDurationMs: 1200,
    viewportW: 1440,
    viewportH: 900,
  };

  const shards = initializeShardStates(cells, impact, cfg, 5);
  for (const s of shards) {
    stepShardPhysics(s, 140, 0.016, cfg);
    assert.ok(Math.hypot(s.x, s.y) < 35, "Crumble shards should stay tight initially");
  }
});

test("utility helpers resolve modes, clip-path strings, glint values, and micro-splinters", () => {
  assert.equal(resolveShatterMode(undefined, true), "scattered");
  assert.equal(resolveShatterMode(undefined, false), "crumble");
  assert.equal(resolveShatterMode("explosive", false), "explosive");

  const clamped = clampImpactPoint({ x: -20, y: 500 }, 200, 100);
  assert.ok(clamped.x >= 0 && clamped.x <= 200);
  assert.ok(clamped.y >= 0 && clamped.y <= 100);

  const clip = toClipPathPolygon([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }], 200, 100);
  assert.match(clip, /^polygon\(/);
  assert.ok(clip.includes("50.000% 50.000%"));

  const glintFlat = computeGlintIntensity(0, 0);
  const glintTilted = computeGlintIntensity(28, 18);
  assert.ok(glintFlat >= 0 && glintFlat <= 1);
  assert.ok(glintTilted >= 0 && glintTilted <= 1);
  assert.notEqual(glintFlat, glintTilted);

  const splinters = generateMicroSplinters({ x: 100, y: 50 }, 200, 100, 20, 500, "scattered", 11);
  assert.equal(splinters.length, 20);
  const alive = stepMicroSplinters(splinters, 0.016, 800, 2.2);
  assert.equal(alive, true);
});
