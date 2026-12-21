import test from "node:test";
import assert from "node:assert/strict";
import {
  BUTTON_SIZE_METRICS,
  MODAL_SIZE_MAP,
  STAGE_BACKDROP_PRESETS,
  TOAST_LIQUID_SPRINGS,
  DOCK_LIQUID_SPRINGS,
  MENU_LIQUID_SPRINGS,
  MODAL_LIQUID_SPRINGS,
  SEGMENTED_LIQUID_SPRINGS,
  SPLIT_ACTION_LIQUID_SPRINGS,
  SLIDE_CONFIRM_LIQUID_SPRINGS,
  POPOVER_LIQUID_SPRINGS,
  computeToastEvictions,
  computeToastStackTransition,
  computeDockPressImpulse,
  computeMenuMorphGeometry,
  computeMenuHighlightStretch,
  computeModalLockedBounce,
  computeSegmentedDragTarget,
  computeSplitMergeGeometry,
  computeSlideConfirmProgress,
  shouldConfirmSlide,
  computeFloatingMenuPlacement,
  normalizeStageBackdropMode,
  resolveButtonMetrics,
  resolveButtonVariantStyle,
  resolveModalDimensions,
  resolveToastToneStyle,
  parseRgbColor,
  relativeLuminance,
  contrastRatio,
  isLightCssColor,
  resolveContrastForeground,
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

test("computeToastStackTransition computes underdamped liquid spring entrance and eviction kinematics", () => {
  const enterTop = computeToastStackTransition("enter", true);
  assert.ok(enterTop.initialY < 0);
  assert.equal(enterTop.targetY, 0);
  assert.ok(enterTop.initialScale < 1);
  assert.equal(enterTop.targetScale, 1);
  assert.equal(enterTop.springY, TOAST_LIQUID_SPRINGS.enterY);
  assert.equal(enterTop.springLayoutY, TOAST_LIQUID_SPRINGS.layoutY);

  const evictBottom = computeToastStackTransition("evict", false);
  assert.ok(evictBottom.targetY > 0);
  assert.ok(evictBottom.targetScale < 0.9);
  assert.equal(evictBottom.targetOpacity, 0);
  assert.ok(evictBottom.targetRefr > 1.4);
  assert.ok(evictBottom.targetSquish > 0.2);
  assert.equal(evictBottom.springY, TOAST_LIQUID_SPRINGS.evictY);

  const dismissBottom = computeToastStackTransition("dismiss", false);
  assert.ok(dismissBottom.targetY > 0);
  assert.equal(dismissBottom.targetOpacity, 0);
  assert.ok(dismissBottom.targetScale > evictBottom.targetScale);
});

test("computeMenuMorphGeometry interpolates bounds, clamps overshoot, and couples velocity stretch", () => {
  const openRatio =
    MENU_LIQUID_SPRINGS.morphOpen[1] / (2 * Math.sqrt(MENU_LIQUID_SPRINGS.morphOpen[0]));
  const closeRatio =
    MENU_LIQUID_SPRINGS.morphClose[1] / (2 * Math.sqrt(MENU_LIQUID_SPRINGS.morphClose[0]));
  assert.ok(openRatio < closeRatio);

  const closed = computeMenuMorphGeometry({
    morphProgress: 0,
    morphVelocity: 0,
    triggerWidth: 152,
    triggerHeight: 46,
    menuWidth: 252,
    expandedHeight: 240,
    triggerRadius: 23,
    menuRadius: 20,
  });
  assert.equal(closed.width, 152);
  assert.equal(closed.height, 46);
  assert.equal(closed.borderRadius, 23);
  assert.equal(closed.dividerOpacity, 0);

  const midExpanding = computeMenuMorphGeometry({
    morphProgress: 0.5,
    morphVelocity: 4,
    triggerWidth: 152,
    triggerHeight: 46,
    menuWidth: 252,
    expandedHeight: 246,
    triggerRadius: 23,
    menuRadius: 20,
  });
  assert.equal(midExpanding.width, 202);
  assert.equal(midExpanding.height, 146);
  assert.equal(midExpanding.borderRadius, 21.5);
  assert.ok(midExpanding.morphStretchY > 0);
  assert.ok(midExpanding.morphStretchX < 0);
  assert.ok(midExpanding.dividerOpacity > 0);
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

test("normalizeStageBackdropMode validates studio default, dark, light, text, image, and extra backdrops", () => {
  assert.equal(normalizeStageBackdropMode("studio"), "studio");
  assert.equal(normalizeStageBackdropMode("dark"), "dark");
  assert.equal(normalizeStageBackdropMode("light"), "light");
  assert.equal(normalizeStageBackdropMode("text"), "text");
  assert.equal(normalizeStageBackdropMode("image"), "image");
  assert.equal(normalizeStageBackdropMode("aurora"), "aurora");
  assert.equal(normalizeStageBackdropMode("neon"), "neon");
  assert.equal(normalizeStageBackdropMode("marble"), "marble");
  assert.equal(normalizeStageBackdropMode("botanical"), "botanical");
  assert.equal(normalizeStageBackdropMode("horizon"), "horizon");
  assert.equal(normalizeStageBackdropMode("invalid"), "studio");
  assert.equal(normalizeStageBackdropMode(undefined), "studio");

  assert.equal(STAGE_BACKDROP_PRESETS.studio.label, "Studio");
  assert.equal(STAGE_BACKDROP_PRESETS.dark.surfaceScheme, "dark");
  assert.equal(STAGE_BACKDROP_PRESETS.light.surfaceScheme, "light");
  assert.equal(STAGE_BACKDROP_PRESETS.text.surfaceScheme, "dark");
  assert.equal(STAGE_BACKDROP_PRESETS.aurora.surfaceScheme, "dark");
  assert.equal(STAGE_BACKDROP_PRESETS.horizon.surfaceScheme, "dark");
});

test("computeDockPressImpulse depresses tray and tilts directionally toward pressed side", () => {
  assert.ok(DOCK_LIQUID_SPRINGS.lensPress[0] > 0);
  const rightPress = computeDockPressImpulse(120, 320);
  const leftPress = computeDockPressImpulse(-120, 320);
  assert.ok(rightPress.trayLiftTarget > 0);
  assert.ok(rightPress.iconScaleTarget < 1);
  assert.ok(rightPress.iconLiftTarget > 0);
  assert.ok(rightPress.trayTiltY > 0);
  assert.ok(leftPress.trayTiltY < 0);
});

test("computeMenuHighlightStretch elongates vertically with glide velocity and clamps peak", () => {
  const rest = computeMenuHighlightStretch(0);
  assert.equal(rest.scaleX, 1);
  assert.equal(rest.scaleY, 1);

  const fast = computeMenuHighlightStretch(-600);
  assert.ok(fast.scaleY > 1);
  assert.ok(fast.scaleX < 1);

  const extreme = computeMenuHighlightStretch(99999);
  assert.ok(extreme.scaleY <= 1.18);
});

test("computeModalLockedBounce recoils modal away from outside click vector", () => {
  assert.ok(MODAL_LIQUID_SPRINGS.openEnter[0] > MODAL_LIQUID_SPRINGS.openExit[0]);
  const topRightClick = computeModalLockedBounce(740, 200, 500, 400, 240, 160);
  assert.ok(topRightClick.nudgeX < 0);
  assert.ok(topRightClick.nudgeY > 0);
  assert.ok(topRightClick.tiltY > 0);
  assert.ok(topRightClick.tiltX > 0);
});

test("computeSegmentedDragTarget interpolates thumb width & center linearly and clamps overscroll", () => {
  assert.ok(SEGMENTED_LIQUID_SPRINGS.dragX[0] > SEGMENTED_LIQUID_SPRINGS.x[0]);
  assert.ok(SEGMENTED_LIQUID_SPRINGS.glass[0] > 0);

  const metrics = [
    { left: 5, width: 80 },   // center 45
    { left: 89, width: 120 }, // center 149
    { left: 213, width: 100 }, // center 263
  ];

  // Midpoint between segment 0 (center 45, w 80) and segment 1 (center 149, w 120) -> center 97, w 100, x 47
  const mid = computeSegmentedDragTarget(97, metrics);
  assert.equal(mid.w, 100);
  assert.equal(mid.x, 47);
  assert.equal(mid.overscrollBias, 0);

  // Near segment 1 center
  const onSecond = computeSegmentedDragTarget(155, metrics);
  assert.equal(onSecond.nearestIndex, 1);
  assert.ok(onSecond.x > mid.x);

  // Left and right edge overscroll clamping to +/-14
  const farLeft = computeSegmentedDragTarget(-100, metrics);
  assert.equal(farLeft.nearestIndex, 0);
  assert.equal(farLeft.x, 5);
  assert.equal(farLeft.overscrollBias, -14);

  const farRight = computeSegmentedDragTarget(500, metrics);
  assert.equal(farRight.nearestIndex, 2);
  assert.equal(farRight.x, 213);
  assert.equal(farRight.overscrollBias, 14);

  // Single segment fallback
  const single = computeSegmentedDragTarget(200, [{ left: 10, width: 90 }]);
  assert.equal(single.x, 10);
  assert.equal(single.w, 90);
  assert.equal(single.overscrollBias, 14);
});

test("computeSplitMergeGeometry pulls keys symmetrically inward, fuses inner corners, and peaks meniscus bridge mid-flight", () => {
  assert.ok(SPLIT_ACTION_LIQUID_SPRINGS.merge[0] > 0);
  const rest = computeSplitMergeGeometry({
    mergeProgress: 0,
    mergeVelocity: 0,
    gap: 14,
    height: 50,
  });
  assert.equal(rest.pillShiftX, 0);
  assert.equal(rest.arrowShiftX, 0);
  assert.equal(rest.outerRadius, 25);
  assert.equal(rest.innerRadius, 25);
  assert.equal(rest.bridgeOpacity, 0);

  const mid = computeSplitMergeGeometry({
    mergeProgress: 0.5,
    mergeVelocity: 3.5,
    gap: 14,
    height: 50,
  });
  assert.ok(mid.pillShiftX > 0);
  assert.equal(mid.pillShiftX, -mid.arrowShiftX);
  assert.ok(mid.bridgeOpacity > 0.8);
  assert.ok(mid.stretchX > 0);
  assert.ok(mid.innerRadius < 25);

  const fused = computeSplitMergeGeometry({
    mergeProgress: 1,
    mergeVelocity: 0,
    gap: 14,
    height: 50,
  });
  assert.ok(fused.innerRadius <= 4);
  assert.ok(fused.pillShiftX > mid.pillShiftX);
});

test("computeSlideConfirmProgress and shouldConfirmSlide enforce rubber-band clamping and alarm lock thresholds", () => {
  assert.ok(SLIDE_CONFIRM_LIQUID_SPRINGS.pos[0] > 0);
  assert.equal(computeSlideConfirmProgress(0, 240), 0);
  assert.equal(computeSlideConfirmProgress(120, 240), 0.5);
  assert.equal(computeSlideConfirmProgress(240, 240), 1);

  const under = computeSlideConfirmProgress(-100, 240);
  assert.ok(under < 0 && under >= -0.04);

  const over = computeSlideConfirmProgress(500, 240);
  assert.ok(over > 1 && over <= 1.04);

  assert.equal(shouldConfirmSlide(0.7, 0.84), false);
  assert.equal(shouldConfirmSlide(0.84, 0.84), true);
  assert.equal(shouldConfirmSlide(0.99, 0.84), true);
});

test("computeFloatingMenuPlacement flips when cramped and aligns caret center accurately", () => {
  assert.ok(POPOVER_LIQUID_SPRINGS.openEnter[0] > POPOVER_LIQUID_SPRINGS.openExit[0]);
  const bottomCenter = computeFloatingMenuPlacement({
    triggerWidth: 140,
    menuWidth: 260,
    align: "center",
    preferredSide: "bottom",
    spaceBelow: 340,
    spaceAbove: 200,
    menuHeight: 200,
    gap: 12,
  });
  assert.equal(bottomCenter.side, "bottom");
  assert.equal(bottomCenter.offsetX, -60);
  assert.equal(bottomCenter.caretX, 130);

  const flippedTop = computeFloatingMenuPlacement({
    triggerWidth: 140,
    menuWidth: 240,
    align: "right",
    preferredSide: "bottom",
    spaceBelow: 90,
    spaceAbove: 260,
    menuHeight: 200,
    gap: 14,
  });
  assert.equal(flippedTop.side, "top");
  assert.equal(flippedTop.offsetX, -100);
  assert.equal(flippedTop.caretX, 170);
});

test("shared color parsing, luminance, and WCAG contrast helpers pick readable foregrounds", () => {
  assert.deepEqual(parseRgbColor("#fff"), [255, 255, 255]);
  assert.deepEqual(parseRgbColor("#0f172a"), [15, 23, 42]);
  assert.deepEqual(parseRgbColor("rgb(129, 140, 248)"), [129, 140, 248]);
  assert.equal(parseRgbColor("not-a-color"), null);

  const whiteLum = relativeLuminance([255, 255, 255]);
  const blackLum = relativeLuminance([0, 0, 0]);
  assert.ok(whiteLum > 0.99);
  assert.ok(blackLum < 0.01);

  const bwRatio = contrastRatio("#ffffff", "#000000");
  assert.ok(bwRatio !== null && bwRatio >= 20.9 && bwRatio <= 21.1);
  assert.equal(contrastRatio("bad", "#000"), null);

  assert.equal(isLightCssColor("#ffffff"), true);
  assert.equal(isLightCssColor("white"), true);
  assert.equal(isLightCssColor("#0f172a"), false);
  assert.equal(isLightCssColor("#f8fafc"), true);

  assert.equal(resolveContrastForeground("#ffffff", "#ffffff"), "#0F172A");
  assert.equal(resolveContrastForeground("#0f172a", "#0f172a"), "#FFFFFF");
  assert.equal(resolveContrastForeground("#f8fafc", "#0f172a"), "#f8fafc");
});
