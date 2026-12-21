import test from "node:test";
import assert from "node:assert/strict";
import {
  buildTransformCssClasses,
  clampScale,
  clampStudioPopoverPos,
  computeAngleDeltaDeg,
  computeHoldProgress,
  computePointerAngleDeg,
  computeStaticTransformCss,
  createDefaultCardTransform,
  isDefaultCardTransform,
  normalizeAngleDeg,
  sanitizeCardTransform,
  sanitizeSavedTransforms,
} from "../src/playground/shapeStudio.ts";

test("angle normalization and shortest-arc delta handle seam wrap cleanly", () => {
  assert.equal(normalizeAngleDeg(0), 0);
  assert.equal(normalizeAngleDeg(190), -170);
  assert.equal(normalizeAngleDeg(-190), 170);
  assert.equal(normalizeAngleDeg(540), 180);
  assert.equal(computeAngleDeltaDeg(170, -170), 20);
  assert.equal(computeAngleDeltaDeg(-170, 170), -20);
  assert.equal(computePointerAngleDeg(100, 100, 200, 100), 0);
  assert.equal(computePointerAngleDeg(100, 100, 100, 200), 90);
});

test("hold progress respects grace delay and clamps to [0, 1]", () => {
  assert.equal(computeHoldProgress(0), 0);
  assert.equal(computeHoldProgress(120), 0);
  assert.equal(computeHoldProgress(320), 0.5);
  assert.equal(computeHoldProgress(520), 1);
  assert.equal(computeHoldProgress(900), 1);
});

test("sanitization clamps scale, strips defaults, and builds css classes", () => {
  const def = createDefaultCardTransform();
  assert.equal(isDefaultCardTransform(def), true);
  assert.equal(clampScale(3), 1.65);
  assert.equal(clampScale(0.1), 0.55);

  const custom = sanitizeCardTransform({
    rotateDeg: 405,
    scale: 2.2,
    flipY: true,
    spin: true,
    prism: 1,
    jelly: false,
  });
  assert.equal(custom.rotateDeg, 45);
  assert.equal(custom.scale, 1.65);
  assert.equal(custom.flipY, true);
  assert.equal(custom.spin, true);
  assert.equal(custom.prism, true);
  assert.equal(custom.jelly, false);
  assert.equal(isDefaultCardTransform(custom), false);

  assert.deepEqual(buildTransformCssClasses(custom), [
    "lg-fx-flip",
    "lg-fx-spin",
    "lg-fx-prism",
  ]);
  assert.deepEqual(computeStaticTransformCss(custom), {
    rotate: "45deg",
    scale: "1.65",
  });

  const saved = sanitizeSavedTransforms({
    "card-rect": { rotateDeg: 30, scale: 1.2 },
    "card-circle": {},
    "": { spin: true },
  });
  assert.deepEqual(Object.keys(saved), ["card-rect"]);
  assert.equal(saved["card-rect"].rotateDeg, 30);
});

test("studio popover positioning stays clamped within viewport bounds", () => {
  const below = clampStudioPopoverPos(
    { left: 200, top: 200, right: 400, bottom: 300, width: 200, height: 100 },
    260,
    220,
    1200,
    800
  );
  assert.equal(below.top, 314);
  assert.equal(below.left, 170);

  const flippedAbove = clampStudioPopoverPos(
    { left: 10, top: 520, right: 150, bottom: 720, width: 140, height: 200 },
    280,
    240,
    390,
    780
  );
  assert.equal(flippedAbove.left, 12);
  assert.equal(flippedAbove.top, 266);
});
