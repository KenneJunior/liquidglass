import test from "node:test";
import assert from "node:assert/strict";
import {
  clampShapeScale,
  computeHoldProgress,
  computePointerAngleDeg,
  computeRotatedAngleDeg,
  computeScaledRatio,
  createDefaultShapeTransform,
  cycleShapeMorph,
  cycleShapePrism,
  formatAngleReadout,
  formatScaleReadout,
  isShapeTransformModified,
  LONG_PRESS_DURATION_MS,
  MAX_SHAPE_SCALE,
  MIN_SHAPE_SCALE,
  normalizeAngleDeg,
  shouldCancelLongPress,
} from "../src/playground/shapeTransform.ts";

test("angle math wraps cleanly to (-180, 180] and tracks pointer vector rotation", () => {
  assert.equal(normalizeAngleDeg(0), 0);
  assert.equal(normalizeAngleDeg(360), 0);
  assert.equal(normalizeAngleDeg(270), -90);
  assert.equal(normalizeAngleDeg(-190), 170);

  const right = computePointerAngleDeg(100, 100, 200, 100);
  const down = computePointerAngleDeg(100, 100, 100, 200);
  assert.equal(right, 0);
  assert.equal(down, 90);
  assert.equal(computeRotatedAngleDeg(15, right, down), 105);
  assert.equal(computeRotatedAngleDeg(12, right, down, 15), 105);
});

test("scale math clamps cleanly to safe visual range and computes radial drag ratios", () => {
  assert.equal(clampShapeScale(0.1), MIN_SHAPE_SCALE);
  assert.equal(clampShapeScale(4.0), MAX_SHAPE_SCALE);
  assert.equal(computeScaledRatio(1, 100, 150), 1.5);
  assert.equal(computeScaledRatio(1.2, 100, 50), 0.6);
  assert.equal(computeScaledRatio(1, 2, 10), 0.63);
  assert.equal(formatScaleReadout(1), "1×");
  assert.equal(formatScaleReadout(1.25), "1.25×");
  assert.equal(formatAngleReadout(-45.2), "-45°");
});

test("morph and prism cycles wrap cleanly and detect modified state", () => {
  const base = createDefaultShapeTransform();
  assert.equal(isShapeTransformModified(base), false);

  let morph = base.morph;
  const seenMorphs = new Set([morph]);
  for (let i = 0; i < 5; i++) {
    morph = cycleShapeMorph(morph);
    seenMorphs.add(morph);
  }
  assert.equal(seenMorphs.size, 5);
  assert.equal(morph, "none");

  assert.equal(cycleShapePrism("off"), "chromatic");
  assert.equal(cycleShapePrism("chromatic"), "hyper");
  assert.equal(cycleShapePrism("hyper"), "off");

  assert.equal(isShapeTransformModified({ ...base, angleDeg: 18 }), true);
  assert.equal(isShapeTransformModified({ ...base, scale: 1.2 }), true);
  assert.equal(isShapeTransformModified({ ...base, spinning: true }), true);
  assert.equal(isShapeTransformModified({ ...base, morph: "liquid" }), true);
  assert.equal(isShapeTransformModified({ ...base, prism: "hyper" }), true);
});

test("long press hold progress and drag-cancel threshold behave accurately", () => {
  assert.equal(shouldCancelLongPress(3, 4), false);
  assert.equal(shouldCancelLongPress(6, 6), true);
  assert.equal(computeHoldProgress(0), 0);
  assert.equal(computeHoldProgress(LONG_PRESS_DURATION_MS / 2), 0.5);
  assert.equal(computeHoldProgress(LONG_PRESS_DURATION_MS * 2), 1);
});
