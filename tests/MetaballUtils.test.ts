import test from "node:test";
import assert from "node:assert/strict";
import {
  bakeMetaballOpticalBuffers,
  countConnectedDropletGroups,
  evaluateMetaballField,
  stepDropletPhysics,
  type MetaballDroplet,
} from "../src/core/MetaballUtils.ts";

test("evaluateMetaballField matches exact Euclidean SDF for a lone droplet and forms meniscus bridge for pairs", () => {
  const lone = [{ x: 100, y: 100, r: 40 }];
  const inside = evaluateMetaballField(100, 100, lone, 32);
  assert.ok(inside.sd < -39, `expected center sd near -40, got ${inside.sd}`);

  const rim = evaluateMetaballField(140, 100, lone, 32);
  assert.ok(Math.abs(rim.sd) < 1e-6, `expected exact zero on rim, got ${rim.sd}`);
  assert.ok(Math.abs(rim.nx - 1) < 1e-6);
  assert.ok(Math.abs(rim.ny) < 1e-6);

  // Two droplets slightly separated cleanly form a negative smooth-min meniscus bridge at midpoint
  const pair = [
    { x: 100, y: 100, r: 36 },
    { x: 178, y: 100, r: 36 },
  ];
  const midpoint = evaluateMetaballField(139, 100, pair, 36);
  const singleDist = Math.hypot(139 - 100, 0) - 36; // +3px outside each individual circle
  assert.ok(midpoint.sd < singleDist, "smooth-min bridge should pull SDF negative/smaller than individual SDF");
  assert.ok(midpoint.sd < 0, `expected merged bridge sd < 0 at midpoint, got ${midpoint.sd}`);
});

test("bakeMetaballOpticalBuffers produces clean alpha mask, neutral exterior disp, and rim specular", () => {
  const profile = new Float32Array(128);
  for (let i = 0; i < 128; i++) {
    profile[i] = Math.sin((i / 127) * Math.PI * 0.5) * 18;
  }

  const W = 120;
  const H = 80;
  const { disp, spec, mask } = bakeMetaballOpticalBuffers(
    W,
    H,
    240,
    160,
    [{ x: 120, y: 80, r: 44 }],
    {
      bezelWidth: 22,
      maxDisp: 20,
      profile,
      smoothK: 28,
    }
  );

  assert.equal(disp.length, W * H * 4);
  assert.equal(spec.length, W * H * 4);
  assert.equal(mask.length, W * H * 4);

  // Far exterior pixel (0, 0) should be fully transparent in mask and neutral 128 in disp
  assert.equal(mask[3], 0);
  assert.equal(disp[0], 128);
  assert.equal(disp[1], 128);

  // Center pixel should be opaque inside the liquid silhouette
  const centerIdx = (Math.floor(H / 2) * W + Math.floor(W / 2)) * 4;
  assert.equal(mask[centerIdx + 3], 255);

  // Rim pixels should have non-zero specular alpha and displaced R/G channels
  let foundRimSpecular = false;
  let foundDispersion = false;
  for (let i = 0; i < disp.length; i += 4) {
    if (spec[i + 2] > 20 && spec[i + 3] > 0) foundRimSpecular = true;
    if (disp[i] !== 128 || disp[i + 1] !== 128) foundDispersion = true;
  }
  assert.equal(foundRimSpecular, true);
  assert.equal(foundDispersion, true);
});

test("countConnectedDropletGroups detects separate puddles vs merged cluster via smoothK bridge threshold", () => {
  const droplets = [
    { x: 60, y: 100, r: 30 },
    { x: 125, y: 100, r: 30 }, // gap = 5px (merged when smoothK >= 10)
    { x: 300, y: 100, r: 30 }, // far away
  ];

  assert.equal(countConnectedDropletGroups(droplets, 28), 2);
  assert.equal(countConnectedDropletGroups(droplets, 2), 3);
  assert.equal(countConnectedDropletGroups([], 28), 0);
});

test("stepDropletPhysics handles cohesion, coalesce, scatter, draggedId lock, and bounds clamping", () => {
  const makeDroplets = (): MetaballDroplet[] => [
    { id: "a", x: 140, y: 110, vx: 0, vy: 0, tx: 140, ty: 110, r: 36, phase: 0 },
    { id: "b", x: 224, y: 110, vx: 0, vy: 0, tx: 224, ty: 110, r: 36, phase: 2 },
  ];

  // Cohesion pulls nearby free droplets slightly closer together
  const freeDrops = makeDroplets();
  const initialGap = freeDrops[1].x - freeDrops[0].x;
  for (let s = 0; s < 12; s++) {
    stepDropletPhysics(freeDrops, 0.016, {
      boundsWidth: 420,
      boundsHeight: 220,
      mode: "free",
      timeSec: s * 0.016,
      smoothK: 36,
      cohesion: 0.9,
    });
  }
  assert.ok(freeDrops[1].x - freeDrops[0].x < initialGap, "cohesion should pull nearby droplets closer");

  // Coalesce pulls droplets toward arena center; dragged droplet stays locked
  const coalesceDrops = makeDroplets();
  for (let s = 0; s < 25; s++) {
    stepDropletPhysics(coalesceDrops, 0.016, {
      boundsWidth: 420,
      boundsHeight: 220,
      mode: "coalesce",
      timeSec: s * 0.016,
      smoothK: 34,
      cohesion: 0.5,
      draggedId: "a",
    });
  }
  assert.equal(coalesceDrops[0].x, 140, "dragged droplet must stay pinned");
  assert.equal(coalesceDrops[0].y, 110);
  assert.ok(coalesceDrops[1].x < 224, "free droplet should coalesce toward center");

  // Scatter pushes droplets outward and stays strictly within bounds
  const scatterDrops: MetaballDroplet[] = [
    { id: "a", x: 210, y: 110, vx: 0, vy: 0, tx: 210, ty: 110, r: 32, phase: 0 },
    { id: "b", x: 212, y: 112, vx: 0, vy: 0, tx: 212, ty: 112, r: 32, phase: 3.14 },
  ];
  for (let s = 0; s < 40; s++) {
    stepDropletPhysics(scatterDrops, 0.016, {
      boundsWidth: 420,
      boundsHeight: 220,
      mode: "scatter",
      timeSec: s * 0.016,
      smoothK: 34,
      cohesion: 0.2,
    });
  }
  for (const d of scatterDrops) {
    const pad = d.r + 14;
    assert.ok(d.x >= pad && d.x <= 420 - pad);
    assert.ok(d.y >= pad && d.y <= 220 - pad);
  }
});
