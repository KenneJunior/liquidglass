import test from "node:test";
import assert from "node:assert/strict";
import {
  computeNavbarScrollState,
  resolveToolbarPlacement,
  stepToolbarFocusIndex,
} from "../src/core/ChromeUtils.ts";

test("computeNavbarScrollState smoothly tightens height, blur, tint, and specular on scroll", () => {
  const top = computeNavbarScrollState({ scrollY: 0, collapseDistance: 120 });
  const mid = computeNavbarScrollState({ scrollY: 60, collapseDistance: 120 });
  const deep = computeNavbarScrollState({ scrollY: 400, collapseDistance: 120 });

  assert.equal(top.progress, 0);
  assert.equal(top.isScrolled, false);
  assert.equal(top.heightPx, 68);

  assert.equal(mid.isScrolled, true);
  assert.ok(mid.heightPx < top.heightPx && mid.heightPx > deep.heightPx);
  assert.ok(mid.blur > top.blur && mid.blur < deep.blur);
  assert.ok(mid.tintAlpha > top.tintAlpha && mid.tintAlpha < deep.tintAlpha);
  assert.ok(mid.specularAlpha > top.specularAlpha && mid.specularAlpha < deep.specularAlpha);

  assert.equal(deep.progress, 1);
  assert.equal(deep.isScrolled, true);
  assert.equal(deep.heightPx, 52);

  // Negative or non-finite scroll values clamp cleanly to top
  assert.equal(computeNavbarScrollState({ scrollY: -25 }).progress, 0);
  assert.equal(computeNavbarScrollState({ scrollY: Number.NaN }).progress, 0);
});

test("resolveToolbarPlacement returns valid layout hints for top, bottom, and floating", () => {
  assert.match(resolveToolbarPlacement("top").positionCss, /top:/);
  assert.match(resolveToolbarPlacement("bottom").positionCss, /bottom:/);
  assert.match(resolveToolbarPlacement("floating").positionCss, /relative/);
});

test("stepToolbarFocusIndex wraps cleanly forward and backward", () => {
  assert.equal(stepToolbarFocusIndex(0, 1, 4), 1);
  assert.equal(stepToolbarFocusIndex(3, 1, 4), 0);
  assert.equal(stepToolbarFocusIndex(0, -1, 4), 3);
  assert.equal(stepToolbarFocusIndex(-1, 1, 4), 0);
  assert.equal(stepToolbarFocusIndex(-1, -1, 4), 3);
  assert.equal(stepToolbarFocusIndex(0, 1, 0), -1);
});
