import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { encodeRgbaToPng } from "../src/core/OpticalWorker.ts";
import {
  computeCardHoverGlow,
  computeChromaticOffsetShift,
  computeChromaticScales,
  computeDockWaveTargets,
  computeFluidElasticDeform,
  computeFrostedGrainFilterParams,
  computeGelVelocitySkew,
  computeHoverProximityWeight,
  computeSafeChromaticSpread,
  computeSegmentedOpticsBounds,
  computeSquishTransform,
  computeTiltSpringProfile,
} from "../src/core/OpticsMath.ts";
import { Spring } from "../src/core/Spring.ts";

test("computeChromaticScales preserves monotonic R <= G <= B ordering even near saturation", () => {
  const low = computeChromaticScales(12, 38.72, 0.03);
  assert.ok(low.scaleR < low.scaleG);
  assert.ok(low.scaleG < low.scaleB);

  // High raw scale near maxSafeScale where double-softClamp previously inverted scaleB < scaleG
  const nearSat = computeChromaticScales(48, 38.72, 0.054);
  assert.ok(nearSat.scaleR <= nearSat.scaleG);
  assert.ok(nearSat.scaleG <= nearSat.scaleB);
  assert.ok(nearSat.scaleB <= 38.72);

  // Zero spread produces identical scales
  const mono = computeChromaticScales(30, 38.72, 0);
  assert.equal(mono.scaleR, mono.scaleG);
  assert.equal(mono.scaleG, mono.scaleB);
});

test("computeSquishTransform produces volume-preserving press squish and flight stretch", () => {
  const rest = computeSquishTransform(1, 0);
  assert.equal(rest.sx, 1);
  assert.equal(rest.sy, 1);

  // Pressing down compresses Y and bulges X
  const pressed = computeSquishTransform(0.86, 0);
  assert.ok(pressed.sx > 1.05, `expected sx > 1.05, got ${pressed.sx}`);
  assert.ok(pressed.sy < 0.9, `expected sy < 0.9, got ${pressed.sy}`);

  // Deep squishy press
  const deepPress = computeSquishTransform(0.78, 0);
  assert.ok(deepPress.sx > 1.15, `expected sx > 1.15, got ${deepPress.sx}`);
  assert.ok(deepPress.sy < 0.8);

  // Mid-flight stretch elongates X and slims Y
  const flying = computeSquishTransform(1, 0.25);
  assert.ok(flying.sx > 1.2);
  assert.ok(flying.sy < 0.9);

  // Negative stretch rebound compresses X and plumps Y
  const rebound = computeSquishTransform(1.05, -0.08);
  assert.ok(rebound.sx < 1);
  assert.ok(rebound.sy > 1.05);
});

test("computeSegmentedOpticsBounds keeps bezel and displacement safe for crisp labels", () => {
  const bounds = computeSegmentedOpticsBounds(44, 18);
  assert.ok(bounds.effectiveBezel <= 12);
  assert.ok(bounds.maxSafeScale <= 13.5);
  assert.ok(bounds.maxSafeScale < 44 * 0.5);

  const smallBezel = computeSegmentedOpticsBounds(44, 6);
  assert.equal(smallBezel.effectiveBezel, 6);
});

test("computeGelVelocitySkew stays smoothly clamped during rapid travel", () => {
  assert.equal(computeGelVelocitySkew(0, 0), 0);
  const movingRight = computeGelVelocitySkew(700, 0);
  assert.ok(movingRight < 0 && movingRight >= -5.5);
  const extreme = computeGelVelocitySkew(-10000, -50);
  assert.equal(extreme, 5.5);
});

test("computeCardHoverGlow emits clean shadow at rest and layered outer halo + specular boost on hover", () => {
  const atRest = computeCardHoverGlow(0, 4, 12, 0.12, 0.75);
  assert.equal(atRest.clampedGlow, 0);
  assert.equal(atRest.innerOpacityBoost, 0);
  assert.equal(atRest.specularAlpha, 0.75);
  assert.ok(!atRest.boxShadow.includes("165, 180, 252"));

  const hovered = computeCardHoverGlow(1, 14, 24, 0.22, 0.75);
  assert.equal(hovered.clampedGlow, 1);
  assert.ok(hovered.specularAlpha > 1.0);
  assert.ok(hovered.innerOpacityBoost > 0.2);
  assert.ok(hovered.boxShadow.includes("rgba(165, 180, 252"));
  assert.ok(hovered.boxShadow.includes("inset 0 1px"));

  const overshoot = computeCardHoverGlow(2, 14, 24, 0.22, 1.0);
  assert.equal(overshoot.clampedGlow, 1.25);
  assert.equal(overshoot.specularAlpha, 1.35);
});

test("computeFrostedGrainFilterParams disables at zero and scales micro-noise with grain and blur", () => {
  const off = computeFrostedGrainFilterParams(0, 14);
  assert.equal(off.enabled, false);
  assert.equal(off.grainAlpha, 0);

  const subtle = computeFrostedGrainFilterParams(0.2, 0);
  assert.equal(subtle.enabled, true);
  assert.ok(subtle.grainAlpha > 0.05 && subtle.grainAlpha < 0.2);
  assert.equal(subtle.numOctaves, 2);

  const heavyBlurred = computeFrostedGrainFilterParams(0.8, 16);
  assert.equal(heavyBlurred.enabled, true);
  assert.equal(heavyBlurred.numOctaves, 3);
  assert.ok(heavyBlurred.grainAlpha > subtle.grainAlpha);
  assert.ok(heavyBlurred.baseFrequency >= 0.72 && heavyBlurred.baseFrequency <= 0.85);
});

test("computeFluidElasticDeform computes press cushion squish and directional drag elongation", () => {
  const rest = computeFluidElasticDeform({
    baseScale: 1,
    pressDepth: 0,
    stretchX: 0,
    stretchY: 0,
  });
  assert.equal(rest.pressSx, 1);
  assert.equal(rest.pressSy, 1);
  assert.equal(rest.dragMajor, 1);
  assert.equal(rest.dragMinor, 1);
  assert.equal(rest.angleDeg, 0);

  // Pressing cushions laterally and compresses vertically
  const pressed = computeFluidElasticDeform({
    baseScale: 1,
    pressDepth: 1,
    stretchX: 0,
    stretchY: 0,
  });
  assert.ok(pressed.pressSx > 1.03);
  assert.ok(pressed.pressSy < 0.96);

  // Diagonal drag elongates along 45 deg and thins orthogonally
  const dragged = computeFluidElasticDeform({
    baseScale: 1.028,
    pressDepth: 0,
    stretchX: 0.7,
    stretchY: 0.7,
  });
  assert.ok(Math.abs(dragged.angleDeg - 45) < 0.1);
  assert.ok(dragged.dragMajor > 1.05);
  assert.ok(dragged.dragMinor < 1.028);

  // Zero elasticity keeps element completely rigid
  const rigid = computeFluidElasticDeform({
    baseScale: 1.02,
    pressDepth: 1,
    stretchX: 1,
    stretchY: 1,
    elasticity: 0,
  });
  assert.equal(rigid.pressSx, 1);
  assert.equal(rigid.pressSy, 1);
  assert.equal(rigid.dragMajor, 1.02);
  assert.equal(rigid.dragMinor, 1.02);

  // Extreme elasticity amplifies press squish cleanly
  const extreme = computeFluidElasticDeform({
    baseScale: 1,
    pressDepth: 1,
    stretchX: 0,
    stretchY: 0,
    elasticity: 2.2,
  });
  assert.ok(extreme.pressSx > pressed.pressSx);
  assert.ok(extreme.pressSy < pressed.pressSy);
});

test("computeCardHoverGlow respects glowIntensity=0 (off) and intense > 1 multipliers", () => {
  const disabled = computeCardHoverGlow(1, 12, 20, 0.2, 0.75, 0);
  assert.equal(disabled.clampedGlow, 0);
  assert.equal(disabled.innerOpacityBoost, 0);
  assert.equal(disabled.specularAlpha, 0.75);

  const standard = computeCardHoverGlow(1, 12, 20, 0.2, 0.75, 1);
  const intense = computeCardHoverGlow(1, 12, 20, 0.2, 0.75, 2.2);
  assert.ok(intense.clampedGlow > standard.clampedGlow);
  assert.ok(intense.specularAlpha > standard.specularAlpha);
  assert.ok(intense.innerOpacityBoost > standard.innerOpacityBoost);
});

test("encodeRgbaToPng produces valid single and multi-block PNGs inflatable by zlib", () => {
  const w = 220;
  const h = 100; // raw scanlines = 100 * 881 = 88,100 bytes (> 65535 -> 2 DEFLATE blocks)
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = (i * 7) & 0xff;
    rgba[i + 1] = 128;
    rgba[i + 2] = 200;
    rgba[i + 3] = 255;
  }

  const png = encodeRgbaToPng(rgba, w, h);
  assert.deepEqual(Array.from(png.slice(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);

  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  // IHDR
  assert.equal(view.getUint32(8), 13);
  assert.equal(String.fromCharCode(...png.slice(12, 16)), "IHDR");
  assert.equal(view.getUint32(16), w);
  assert.equal(view.getUint32(20), h);

  // IDAT
  const idatLen = view.getUint32(33);
  assert.equal(String.fromCharCode(...png.slice(37, 41)), "IDAT");
  const idatPayload = png.slice(41, 41 + idatLen);
  const inflated = zlib.inflateSync(idatPayload);
  assert.equal(inflated.length, h * (1 + w * 4));
  // Spot check first and last scanline filter bytes and pixel values
  assert.equal(inflated[0], 0);
  assert.equal(inflated[1], rgba[0]);
  assert.equal(inflated[2], 128);
  const lastRowOffset = (h - 1) * (1 + w * 4);
  assert.equal(inflated[lastRowOffset], 0);
  assert.equal(inflated[lastRowOffset + 1], rgba[(h - 1) * w * 4]);

  // IEND
  const iendPos = 41 + idatLen + 4;
  assert.equal(view.getUint32(iendPos), 0);
  assert.equal(String.fromCharCode(...png.slice(iendPos + 4, iendPos + 8)), "IEND");
});

test("computeTiltSpringProfile provides critically damped hover transition and softer rest return", () => {
  const cardProfile = computeTiltSpringProfile(150, 25, false);
  assert.equal(cardProfile.activeStiffness, 150);
  assert.equal(cardProfile.activeDamping, 25);
  // Critical damping ratio >= 1 prevents oscillatory bounce on card hover
  assert.ok(cardProfile.dampingRatio >= 1.0);
  // Rest return uses gentler stiffness & slightly higher damping for cushioned settle
  assert.ok(cardProfile.restStiffness < cardProfile.activeStiffness);
  assert.ok(cardProfile.restDamping > cardProfile.activeDamping);

  const reduced = computeTiltSpringProfile(150, 25, true);
  assert.ok(reduced.activeStiffness < 10);
});

test("computeHoverProximityWeight smoothly ramps from 0 at margin boundary to 1 inside element", () => {
  assert.equal(computeHoverProximityWeight(0, 0, 100), 1);
  assert.equal(computeHoverProximityWeight(100, 0, 100), 0);
  assert.equal(computeHoverProximityWeight(150, 0, 100), 0);
  const mid = computeHoverProximityWeight(50, 0, 100);
  const near = computeHoverProximityWeight(20, 0, 100);
  assert.ok(mid > 0.45 && mid < 0.55);
  assert.ok(near > mid && near < 1);
});

test("Spring setPhysics smoothly switches damping without overshoot spike", () => {
  const sp = new Spring(0, 150, 25);
  sp.setTarget(8);
  let maxVal = 0;
  for (let i = 0; i < 90; i++) {
    maxVal = Math.max(maxVal, sp.update(0.016));
  }
  assert.ok(maxVal <= 8.05, `expected critically damped tilt with minimal overshoot, got ${maxVal}`);

  // Switch to cushioned return-to-rest damping
  const profile = computeTiltSpringProfile(150, 25, false);
  sp.setPhysics(profile.restStiffness, profile.restDamping);
  sp.setTarget(0);
  let minVal = 8;
  for (let i = 0; i < 90; i++) {
    minVal = Math.min(minVal, sp.update(0.016));
  }
  assert.ok(minVal >= -0.05, `expected smooth cushioned return to 0 without negative bounce, got ${minVal}`);
});

test("computeDockWaveTargets magnifies nearest icon, lifts upward, and parts neighbors laterally", () => {
  const centers = [36, 98, 160, 222, 284];
  const wave = computeDockWaveTargets(160, centers, 52, 1.38, 110);

  assert.equal(wave.nearestIdx, 2);
  assert.ok(Math.abs(wave.slots[2].scale - 1.38) < 1e-4);
  assert.ok(wave.slots[2].liftY < -5);
  assert.ok(Math.abs(wave.slots[2].shiftX) < 1e-4);

  // Symmetric neighbor falloff and lateral parting away from center icon
  assert.ok(wave.slots[1].scale > 1 && wave.slots[1].scale < wave.slots[2].scale);
  assert.ok(Math.abs(wave.slots[1].scale - wave.slots[3].scale) < 1e-4);
  assert.ok(wave.slots[1].shiftX < 0);
  assert.ok(wave.slots[3].shiftX > 0);
  assert.ok(Math.abs(wave.slots[1].shiftX + wave.slots[3].shiftX) < 1e-4);

  // Edge icons fall back toward rest scale
  assert.equal(wave.slots[0].scale, 1);
  assert.equal(wave.slots[4].scale, 1);
});

test("computeChromaticOffsetShift scales with aberration and clamps extreme aim vectors", () => {
  const off = computeChromaticOffsetShift(1, -1, 0);
  assert.equal(off.dx, 0);
  assert.equal(off.dy, 0);

  const normal = computeChromaticOffsetShift(0.8, -0.5, 0.8);
  assert.ok(normal.dx > 0);
  assert.ok(normal.dy < 0);

  const extreme = computeChromaticOffsetShift(10, -10, 5, 2.4);
  assert.ok(Math.abs(extreme.dx - 3.6) < 1e-12);
  assert.ok(Math.abs(extreme.dy + 3.6) < 1e-12);
});

test("computeSafeChromaticSpread returns zero at rest, stays monotonically bounded, and caps <= 0.18", () => {
  assert.equal(computeSafeChromaticSpread(0), 0);
  assert.equal(computeSafeChromaticSpread(-1), 0);
  assert.equal(computeSafeChromaticSpread(0.0005), 0);

  const s1 = computeSafeChromaticSpread(0.5);
  const s2 = computeSafeChromaticSpread(1.5);
  const s3 = computeSafeChromaticSpread(4.0);
  const sExtreme = computeSafeChromaticSpread(50);

  assert.ok(s1 > 0);
  assert.ok(s2 > s1);
  assert.ok(s3 >= s2);
  assert.ok(sExtreme <= 0.18, `expected <= 0.18, got ${sExtreme}`);
});

test("filters.ts uses screen blending (not arithmetic alpha-sum) and userSpaceOnUse primitiveUnits", async () => {
  const { readFile } = await import("node:fs/promises");
  const filterSrc = await readFile(new URL("../src/components/filters.ts", import.meta.url), "utf8");
  assert.match(filterSrc, /primitiveUnits="userSpaceOnUse"/);
  assert.match(filterSrc, /mode="screen"/);
  assert.doesNotMatch(filterSrc, /operator="arithmetic"[^>]*k2="1"[^>]*k3="1"/);
  assert.match(filterSrc, /computeSafeChromaticSpread\(/);
});

