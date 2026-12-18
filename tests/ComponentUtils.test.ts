import test from "node:test";
import assert from "node:assert/strict";
import {
  BUTTON_SIZE_METRICS,
  MODAL_SIZE_MAP,
  STAGE_BACKDROP_PRESETS,
  computeToastEvictions,
  normalizeStageBackdropMode,
  resolveButtonMetrics,
  resolveButtonVariantStyle,
  resolveModalDimensions,
  resolveToastToneStyle,
} from "../src/core/ComponentUtils.ts";

test("resolveButtonMetrics produces capsule radius for pill and clamped radius for rounded rect", () => {
  const pillMd = resolveButtonMetrics("md", undefined, true);
  assert.equal(pillMd.height, BUTTON_SIZE_METRICS.md.height);
  assert.equal(pillMd.radius, pillMd.height / 2);

  const rectLg = resolveButtonMetrics("lg", undefined, false);
  assert.equal(rectLg.height, BUTTON_SIZE_METRICS.lg.height);
  assert.ok(rectLg.radius < rectLg.height / 2);

  const clampedHigh = resolveButtonMetrics("sm", 999, false);
  assert.equal(clampedHigh.radius, BUTTON_SIZE_METRICS.sm.height / 2);

  const clampedLow = resolveButtonMetrics("sm", 1, false);
  assert.equal(clampedLow.radius, 6);
});

test("resolveButtonVariantStyle maps glass, primary, accent, and danger tokens cleanly", () => {
  const glass = resolveButtonVariantStyle("glass", "#818cf8");
  assert.equal(glass.textColor, "#FFFFFF");
  assert.equal(glass.glowColor, "#818cf8");

  const primary = resolveButtonVariantStyle("primary", "#38bdf8");
  assert.ok(primary.background.includes("#38bdf8"));
  assert.ok(primary.rimBorder.includes("#38bdf8"));

  const danger = resolveButtonVariantStyle("danger", "#818cf8");
  assert.equal(danger.glowColor, "#f87171");
  assert.equal(danger.textColor, "#FEF2F2");
});

test("resolveToastToneStyle resolves semantic colors and respects custom info accent", () => {
  const info = resolveToastToneStyle("info", "#22d3ee");
  assert.equal(info.accent, "#22d3ee");
  assert.ok(info.border.includes("#22d3ee"));

  const success = resolveToastToneStyle("success");
  assert.equal(success.accent, "#34d399");

  const warn = resolveToastToneStyle("warn");
  assert.equal(warn.accent, "#fbbf24");

  const error = resolveToastToneStyle("error");
  assert.equal(error.accent, "#f87171");
});

test("computeToastEvictions evicts oldest active entries beyond maxVisible", () => {
  const items = [{ id: "t1" }, { id: "t2" }, { id: "t3" }, { id: "t4" }];
  assert.deepEqual(computeToastEvictions(items, 5), []);
  assert.deepEqual(
    computeToastEvictions(items, 2).map((x) => x.id),
    ["t1", "t2"]
  );
  assert.deepEqual(
    computeToastEvictions(items, 0).map((x) => x.id),
    ["t1", "t2", "t3"]
  );
});

test("resolveModalDimensions applies size presets and clamps custom width and radius", () => {
  const md = resolveModalDimensions("md");
  assert.deepEqual(md, MODAL_SIZE_MAP.md);

  const customClamped = resolveModalDimensions("sm", 1400, 90);
  assert.equal(customClamped.width, 920);
  assert.equal(customClamped.radius, 44);

  const customMin = resolveModalDimensions("lg", 120, 2);
  assert.equal(customMin.width, 280);
  assert.equal(customMin.radius, 10);
});

test("normalizeStageBackdropMode validates dark, light, text, and image modes", () => {
  assert.equal(normalizeStageBackdropMode("dark"), "dark");
  assert.equal(normalizeStageBackdropMode("light"), "light");
  assert.equal(normalizeStageBackdropMode("text"), "text");
  assert.equal(normalizeStageBackdropMode("image"), "image");
  assert.equal(normalizeStageBackdropMode("invalid"), "dark");
  assert.equal(normalizeStageBackdropMode(undefined), "dark");

  assert.equal(STAGE_BACKDROP_PRESETS.light.surfaceScheme, "light");
  assert.equal(STAGE_BACKDROP_PRESETS.text.surfaceScheme, "dark");
});
