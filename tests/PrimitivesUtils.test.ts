import test from "node:test";
import assert from "node:assert/strict";
import {
  boundaryTabIndex,
  computeSheetSnapTarget,
  computeTooltipPosition,
  normalizeSnapPoints,
  stepTabIndex,
} from "../src/core/PrimitivesUtils.ts";

test("normalizeSnapPoints filters invalid values, clamps bounds, sorts ascending, and deduplicates", () => {
  assert.deepEqual(normalizeSnapPoints([]), [0.44, 0.82]);
  assert.deepEqual(normalizeSnapPoints([0.99, 0.1, Number.NaN, 0.45, 0.46]), [0.18, 0.45, 0.96]);
});

test("computeSheetSnapTarget handles low drag dismiss, flick dismiss, upward flick advance, and nearest detent", () => {
  const snaps = [0.45, 0.82];

  // Low drag dismisses below lowest * 0.55
  assert.deepEqual(computeSheetSnapTarget(0.18, 0, snaps), {
    action: "dismiss",
    index: -1,
    ratio: 0,
  });

  // Fast downward flick dismisses from lowest detent
  assert.deepEqual(computeSheetSnapTarget(0.5, 0.85, snaps), {
    action: "dismiss",
    index: -1,
    ratio: 0,
  });

  // Extreme downward flick dismisses from anywhere
  assert.deepEqual(computeSheetSnapTarget(0.8, 1.5, snaps), {
    action: "dismiss",
    index: -1,
    ratio: 0,
  });

  // Fast upward flick advances from lowest detent to highest detent
  assert.deepEqual(computeSheetSnapTarget(0.46, -0.9, snaps), {
    action: "snap",
    index: 1,
    ratio: 0.82,
  });

  // Resting near middle chooses nearest detent
  assert.deepEqual(computeSheetSnapTarget(0.7, 0.05, snaps), {
    action: "snap",
    index: 1,
    ratio: 0.82,
  });
  assert.deepEqual(computeSheetSnapTarget(0.5, -0.1, snaps), {
    action: "snap",
    index: 0,
    ratio: 0.45,
  });
});

test("computeTooltipPosition honors preferred side, flips on edge overflow, and clamps arrow offset", () => {
  const bounds = { left: 0, top: 0, width: 400, height: 300 };
  const tip = { width: 140, height: 44 };

  // Plenty of space above -> stays top and centered
  const topRes = computeTooltipPosition({ left: 160, top: 140, width: 80, height: 32 }, tip, bounds, "top", 10);
  assert.equal(topRes.placement, "top");
  assert.equal(topRes.y, 86);
  assert.equal(topRes.x, 130);
  assert.ok(topRes.arrowOffset >= 12 && topRes.arrowOffset <= tip.width - 12);

  // Near top ceiling -> flips to bottom
  const flipRes = computeTooltipPosition({ left: 160, top: 12, width: 80, height: 32 }, tip, bounds, "top", 10);
  assert.equal(flipRes.placement, "bottom");
  assert.equal(flipRes.y, 54);

  // Near left edge -> clamps x to >= padding and keeps arrow inside tooltip bounds
  const clampRes = computeTooltipPosition({ left: 2, top: 140, width: 32, height: 32 }, tip, bounds, "top", 10, 8);
  assert.equal(clampRes.x, 8);
  assert.ok(clampRes.arrowOffset >= 12 && clampRes.arrowOffset <= tip.width - 12);

  // Right overflow flips to left
  const sideFlip = computeTooltipPosition({ left: 340, top: 140, width: 52, height: 32 }, tip, bounds, "right", 10, 8);
  assert.equal(sideFlip.placement, "left");
});

test("stepTabIndex and boundaryTabIndex wrap seamlessly, skip disabled tabs, and handle all-disabled", () => {
  const flags = [false, true, false, false, true];
  assert.equal(stepTabIndex(0, 1, flags), 2);
  assert.equal(stepTabIndex(2, 1, flags), 3);
  assert.equal(stepTabIndex(3, 1, flags), 0);
  assert.equal(stepTabIndex(0, -1, flags), 3);
  assert.equal(boundaryTabIndex("first", flags), 0);
  assert.equal(boundaryTabIndex("last", flags), 3);

  assert.equal(stepTabIndex(0, 1, [true, true]), -1);
  assert.equal(boundaryTabIndex("first", [true, true]), -1);
  assert.equal(boundaryTabIndex("last", []), -1);
});
