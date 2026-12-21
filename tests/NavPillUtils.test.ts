import test from "node:test";
import assert from "node:assert/strict";
import {
  boundaryNavPillFocusIndex,
  computeNavPillMorphFrame,
  createNavPillScrollState,
  resolveCollapsedIcon,
  stepNavPillFocusIndex,
  stepNavPillScrollState,
} from "../src/core/NavPillUtils.ts";

const SAMPLE_ITEMS = [
  { id: "home", label: "Home", icon: "<svg>home</svg>" },
  { id: "explore", label: "Explore", icon: "<svg>explore</svg>" },
  { id: "saved", label: "Saved", icon: "<svg>saved</svg>", disabled: true },
  { id: "profile", label: "Profile", icon: "<svg>profile</svg>" },
];

test("scrolling down past threshold collapses the nav pill with hysteresis", () => {
  let state = createNavPillScrollState(0, false);

  // Near top stays expanded
  let res = stepNavPillScrollState(state, 20, { downThreshold: 40, topRevealOffset: 24 });
  assert.equal(res.action, "none");
  assert.equal(res.nextState.collapsed, false);
  state = res.nextState;

  // Small scroll down does not collapse yet
  res = stepNavPillScrollState(state, 42, { downThreshold: 40, topRevealOffset: 24 });
  assert.equal(res.action, "none");
  assert.equal(res.nextState.collapsed, false);
  state = res.nextState;

  // Crossing threshold triggers collapse
  res = stepNavPillScrollState(state, 70, { downThreshold: 40, topRevealOffset: 24 });
  assert.equal(res.action, "collapse");
  assert.equal(res.nextState.collapsed, true);
  state = res.nextState;

  // Continued downward scroll emits no redundant collapse
  res = stepNavPillScrollState(state, 200, { downThreshold: 40, topRevealOffset: 24 });
  assert.equal(res.action, "none");
  assert.equal(res.nextState.collapsed, true);
});

test("scrolling back up expands the collapsed pill and resets jitter on reversal", () => {
  let state = createNavPillScrollState(300, true);

  // Tiny upward nudge below threshold stays collapsed
  let res = stepNavPillScrollState(state, 290, { upThreshold: 24, topRevealOffset: 24 });
  assert.equal(res.action, "none");
  assert.equal(res.nextState.collapsed, true);
  state = res.nextState;

  // Reversing down resets upward accumulator
  res = stepNavPillScrollState(state, 310, { upThreshold: 24, topRevealOffset: 24 });
  assert.equal(res.action, "none");
  assert.equal(res.nextState.accumulatedUp, 0);
  state = res.nextState;

  // Sustained upward scroll expands
  res = stepNavPillScrollState(state, 280, { upThreshold: 24, topRevealOffset: 24 });
  assert.equal(res.action, "expand");
  assert.equal(res.nextState.collapsed, false);
});

test("scrolling near top always expands and autoCollapse=false suppresses scroll actions", () => {
  const collapsed = createNavPillScrollState(180, true);
  const nearTop = stepNavPillScrollState(collapsed, 10, { topRevealOffset: 28 });
  assert.equal(nearTop.action, "expand");
  assert.equal(nearTop.nextState.collapsed, false);

  const disabled = stepNavPillScrollState(createNavPillScrollState(0, false), 400, {
    autoCollapse: false,
  });
  assert.equal(disabled.action, "none");
  assert.equal(disabled.nextState.collapsed, false);
});

test("computeNavPillMorphFrame interpolates width, opacities, and capsule radius cleanly", () => {
  const closed = computeNavPillMorphFrame(316, 56, 56, 0);
  assert.equal(closed.widthPx, 56);
  assert.equal(closed.itemsOpacity, 0);
  assert.equal(closed.collapsedIconOpacity, 1);
  assert.equal(closed.borderRadiusPx, 28);

  const mid = computeNavPillMorphFrame(316, 56, 56, 0.5);
  assert.equal(mid.widthPx, 186);
  assert.ok(mid.itemsOpacity > 0 && mid.itemsOpacity < 1);
  assert.equal(mid.collapsedIconOpacity, 0);

  const open = computeNavPillMorphFrame(316, 56, 56, 1);
  assert.equal(open.widthPx, 316);
  assert.equal(open.itemsOpacity, 1);
  assert.equal(open.collapsedIconOpacity, 0);

  // Spring overshoot never yields out-of-range opacities
  const overshoot = computeNavPillMorphFrame(316, 56, 56, 1.05);
  assert.ok(overshoot.widthPx > 316);
  assert.equal(overshoot.itemsOpacity, 1);
  assert.equal(overshoot.collapsedIconOpacity, 0);
});

test("resolveCollapsedIcon respects custom icon, explicit item id, __active__, and home default", () => {
  // Custom SVG icon wins
  const custom = resolveCollapsedIcon(SAMPLE_ITEMS, {
    collapsedItemId: "profile",
    customIcon: "<svg>star</svg>",
    customLabel: "Open menu",
  });
  assert.equal(custom.id, null);
  assert.equal(custom.icon, "<svg>star</svg>");
  assert.equal(custom.label, "Open menu");

  // Explicit item id
  const explicit = resolveCollapsedIcon(SAMPLE_ITEMS, {
    collapsedItemId: "explore",
    activeId: "home",
  });
  assert.equal(explicit.id, "explore");
  assert.equal(explicit.icon, "<svg>explore</svg>");

  // Follow active item mode
  const followActive = resolveCollapsedIcon(SAMPLE_ITEMS, {
    collapsedItemId: "__active__",
    activeId: "profile",
  });
  assert.equal(followActive.id, "profile");

  // Defaults to home if present
  const homeDefault = resolveCollapsedIcon(SAMPLE_ITEMS, {
    activeId: "profile",
  });
  assert.equal(homeDefault.id, "home");

  // Falls back to active item when home is absent
  const noHome = resolveCollapsedIcon(SAMPLE_ITEMS.slice(1), {
    activeId: "profile",
  });
  assert.equal(noHome.id, "profile");
});

test("keyboard focus stepping skips disabled nav items and wraps cleanly", () => {
  assert.equal(stepNavPillFocusIndex(SAMPLE_ITEMS, 1, 1), 3); // skips disabled 'saved'
  assert.equal(stepNavPillFocusIndex(SAMPLE_ITEMS, 3, 1), 0); // wraps to 'home'
  assert.equal(stepNavPillFocusIndex(SAMPLE_ITEMS, 0, -1), 3); // wraps backward
  assert.equal(boundaryNavPillFocusIndex(SAMPLE_ITEMS, "first"), 0);
  assert.equal(boundaryNavPillFocusIndex(SAMPLE_ITEMS, "last"), 3);
});

import {
  NAVPILL_LIQUID_SPRINGS,
  computeNavPillExpandedWidth,
  computeNavPillLengthStretch,
  computeNavPillProgressFromWidth,
  computeNavPillWidthSpringParams,
} from "../src/core/NavPillUtils.ts";

test("computeNavPillWidthSpringParams scales speed cleanly while preserving damping stability", () => {
  const baselineExpand = computeNavPillWidthSpringParams(420, "expand");
  assert.deepEqual(baselineExpand, NAVPILL_LIQUID_SPRINGS.widthExpand);

  const fastExpand = computeNavPillWidthSpringParams(220, "expand");
  assert.ok(fastExpand[0] > baselineExpand[0]);
  assert.ok(fastExpand[1] > baselineExpand[1]);

  const slowCollapse = computeNavPillWidthSpringParams(800, "collapse");
  const baseCollapse = computeNavPillWidthSpringParams(420, "collapse");
  assert.ok(slowCollapse[0] < baseCollapse[0]);
  assert.ok(slowCollapse[1] < baseCollapse[1]);
});

test("computeNavPillLengthStretch applies clamped volume-preserving capsule elasticity", () => {
  const rest = computeNavPillLengthStretch(0);
  assert.equal(rest.scaleX, 1);
  assert.equal(rest.scaleY, 1);

  const moving = computeNavPillLengthStretch(900);
  assert.ok(moving.scaleX > 1 && moving.scaleX <= 1.036);
  assert.ok(moving.scaleY < 1 && moving.scaleY >= 0.98);
  assert.ok(Math.abs(moving.scaleX * moving.scaleY * moving.scaleY - 1) < 0.01);

  const extreme = computeNavPillLengthStretch(99999, 0.036);
  assert.equal(extreme.scaleX, 1.036);
});

test("computeNavPillProgressFromWidth tracks live width safely across reversals and overshoots", () => {
  assert.equal(computeNavPillProgressFromWidth(58, 58, 300), 0);
  assert.equal(computeNavPillProgressFromWidth(300, 58, 300), 1);
  assert.equal(computeNavPillProgressFromWidth(179, 58, 300), 0.5);
  assert.ok(computeNavPillProgressFromWidth(340, 58, 300) <= 1.08);
  assert.ok(computeNavPillProgressFromWidth(40, 58, 300) >= -0.06);
});

test("computeNavPillExpandedWidth sums items, gaps, and padding with minimum circle clamp", () => {
  assert.equal(computeNavPillExpandedWidth([46, 46, 46, 46, 46], 4, 7, 58), 260);
  assert.equal(computeNavPillExpandedWidth([30], 4, 7, 58), 58);
});

test("computeNavPillWidthSpringParams honors explicit stiffness and damping overrides with safe clamps", () => {
  const custom = computeNavPillWidthSpringParams(420, "expand", { stiffness: 520, damping: 18.5 });
  assert.deepEqual(custom, [520, 18.5]);

  const clampedHigh = computeNavPillWidthSpringParams(420, "expand", { stiffness: 9999, damping: 999 });
  assert.deepEqual(clampedHigh, [1200, 80]);

  const clampedLow = computeNavPillWidthSpringParams(420, "collapse", { stiffness: 10, damping: 1 });
  assert.deepEqual(clampedLow, [80, 8]);
});

import {
  computeNavPillItemMorphState,
  computeNavPillSlideOffsetX,
  resolveNavPillCollapseAlign,
} from "../src/core/NavPillUtils.ts";

test("resolveNavPillCollapseAlign honors explicit left/right/center or inherits expanded align", () => {
  assert.equal(resolveNavPillCollapseAlign("center", undefined), "center");
  assert.equal(resolveNavPillCollapseAlign("center", "same"), "center");
  assert.equal(resolveNavPillCollapseAlign("right", "same"), "right");
  assert.equal(resolveNavPillCollapseAlign("center", "left"), "left");
  assert.equal(resolveNavPillCollapseAlign("center", "right"), "right");
  assert.equal(resolveNavPillCollapseAlign("left", "right"), "right");
});

test("computeNavPillSlideOffsetX smoothly glides from expanded alignment to left or right edge", () => {
  // Track = 600, expanded = 260 (center -> 170), collapsed = 58
  assert.equal(computeNavPillSlideOffsetX(600, 260, 58, "center", "left", 1), 170);
  assert.equal(computeNavPillSlideOffsetX(600, 260, 58, "center", "left", 0.5), 85);
  assert.equal(computeNavPillSlideOffsetX(600, 260, 58, "center", "left", 0), 0);

  // Center -> Right: 170 -> 542
  assert.equal(computeNavPillSlideOffsetX(600, 260, 58, "center", "right", 1), 170);
  assert.equal(computeNavPillSlideOffsetX(600, 260, 58, "center", "right", 0.5), 356);
  assert.equal(computeNavPillSlideOffsetX(600, 260, 58, "center", "right", 0), 542);

  // Same alignment stays symmetrically centered: 170 -> 271
  assert.equal(computeNavPillSlideOffsetX(600, 260, 58, "center", "same", 0), 271);
});

test("computeNavPillItemMorphState keeps the surviving anchor icon opaque and glides it to center", () => {
  for (const p of [0, 0.15, 0.35, 0.5, 0.75, 1]) {
    const anchor = computeNavPillItemMorphState({
      isAnchorItem: true,
      itemCenterOffsetPx: -96,
      expandProgress: p,
      hasSharedAnchor: true,
    });
    assert.equal(anchor.opacity, 1);
    assert.equal(anchor.blurPx, 0);
  }

  const collapsedAnchor = computeNavPillItemMorphState({
    isAnchorItem: true,
    itemCenterOffsetPx: -96,
    expandProgress: 0,
    hasSharedAnchor: true,
  });
  assert.equal(collapsedAnchor.translateXPx, 96); // shifted straight to pill center

  const collapsedSibling = computeNavPillItemMorphState({
    isAnchorItem: false,
    itemCenterOffsetPx: 96,
    expandProgress: 0,
    hasSharedAnchor: true,
  });
  assert.equal(collapsedSibling.opacity, 0);
  assert.ok(collapsedSibling.scale < 0.7);
  assert.ok(collapsedSibling.blurPx > 0);
  assert.equal(collapsedSibling.labelOpacity, 0);

  const openSibling = computeNavPillItemMorphState({
    isAnchorItem: false,
    itemCenterOffsetPx: 96,
    expandProgress: 1,
    hasSharedAnchor: true,
  });
  assert.equal(openSibling.opacity, 1);
  assert.equal(openSibling.blurPx, 0);
  assert.equal(openSibling.translateXPx, 0);
});

