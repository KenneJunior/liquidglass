import test from "node:test";
import assert from "node:assert/strict";
import {
  MIN_COMPARE_PRESETS,
  MAX_COMPARE_PRESETS,
  addComparePreset,
  buildDefaultCompareKeys,
  buildPresetCssVarsMap,
  buildPresetSurfaceOptions,
  computeCompareGridColumns,
  createPresetCompareState,
  formatOpticalSpecSummary,
  normalizeCompareShape,
  removeComparePresetAt,
  setComparePresetAt,
  setCompareShape,
} from "../src/playground/presetCompare.ts";
import { OPTICAL_PRESETS } from "../src/playground/presetCatalog.ts";

const BUILT_IN_KEYS = Object.keys(OPTICAL_PRESETS);

test("createPresetCompareState seeds 3 unique contrasting presets by default", () => {
  const state = createPresetCompareState([], BUILT_IN_KEYS);
  assert.equal(state.isOpen, false);
  assert.equal(state.shape, "card");
  assert.equal(state.keys.length, 3);
  assert.equal(new Set(state.keys).size, 3);
});

test("createPresetCompareState preserves valid unique seed keys up to max", () => {
  const state = createPresetCompareState(
    ["ruby", "ruby", "custom", "ocean", "diamond", "glacier", "obsidian"],
    BUILT_IN_KEYS
  );
  assert.deepEqual(state.keys, ["ruby", "ocean", "diamond", "glacier"]);
  assert.equal(state.keys.length, MAX_COMPARE_PRESETS);
});

test("buildDefaultCompareKeys anchors on current preset and chooses contrasting styles", () => {
  const keys = buildDefaultCompareKeys("diamond", BUILT_IN_KEYS);
  assert.equal(keys[0], "diamond");
  assert.equal(keys.length, 3);
  assert.equal(new Set(keys).size, 3);
});

test("addComparePreset adds unique preset until MAX_COMPARE_PRESETS", () => {
  let state = createPresetCompareState(["default", "diamond"], BUILT_IN_KEYS);
  assert.equal(state.keys.length, 3);

  const added = addComparePreset(state, BUILT_IN_KEYS, "ruby");
  assert.equal(added.changed, true);
  assert.equal(added.addedKey, "ruby");
  assert.equal(added.state.keys.length, MAX_COMPARE_PRESETS);

  const blocked = addComparePreset(added.state, BUILT_IN_KEYS, "amber");
  assert.equal(blocked.changed, false);
  assert.equal(blocked.addedKey, null);
  assert.equal(blocked.state.keys.length, MAX_COMPARE_PRESETS);
});

test("removeComparePresetAt removes slot but enforces MIN_COMPARE_PRESETS", () => {
  let state = createPresetCompareState(["default", "diamond", "glacier"], BUILT_IN_KEYS);
  const removed = removeComparePresetAt(state, 1);
  assert.equal(removed.changed, true);
  assert.deepEqual(removed.state.keys, ["default", "glacier"]);
  assert.equal(removed.state.keys.length, MIN_COMPARE_PRESETS);

  const blocked = removeComparePresetAt(removed.state, 0);
  assert.equal(blocked.changed, false);
  assert.deepEqual(blocked.state.keys, ["default", "glacier"]);

  const invalid = removeComparePresetAt(state, 99);
  assert.equal(invalid.changed, false);
});

test("setComparePresetAt swaps target slot and ignores no-op updates", () => {
  const state = createPresetCompareState(["default", "diamond", "glacier"], BUILT_IN_KEYS);
  const swapped = setComparePresetAt(state, 1, "ocean");
  assert.equal(swapped.changed, true);
  assert.deepEqual(swapped.state.keys, ["default", "ocean", "glacier"]);

  const noop = setComparePresetAt(swapped.state, 1, "ocean");
  assert.equal(noop.changed, false);
});

test("setCompareShape and normalizeCompareShape validate lens shapes", () => {
  assert.equal(normalizeCompareShape("pill"), "pill");
  assert.equal(normalizeCompareShape("circle"), "circle");
  assert.equal(normalizeCompareShape("triangle"), "card");

  const state = createPresetCompareState(["default", "diamond"], BUILT_IN_KEYS);
  const updated = setCompareShape(state, "circle");
  assert.equal(updated.changed, true);
  assert.equal(updated.state.shape, "circle");

  const noop = setCompareShape(updated.state, "circle");
  assert.equal(noop.changed, false);
});

test("computeCompareGridColumns clamps column count between 2 and 4", () => {
  assert.equal(computeCompareGridColumns(1), 2);
  assert.equal(computeCompareGridColumns(2), 2);
  assert.equal(computeCompareGridColumns(3), 3);
  assert.equal(computeCompareGridColumns(4), 4);
  assert.equal(computeCompareGridColumns(7), 4);
});

test("buildPresetCssVarsMap, buildPresetSurfaceOptions, and formatOpticalSpecSummary isolate preset optics", () => {
  const vars = buildPresetCssVarsMap(OPTICAL_PRESETS.diamond);
  assert.equal(vars["--lg-refractive-index"], "2.42");
  assert.equal(vars["--lg-dome-curvature"], "2.5");
  assert.equal(vars["--lg-surface-bg"], OPTICAL_PRESETS.diamond.surfaceBg);

  const opts = buildPresetSurfaceOptions(OPTICAL_PRESETS.glacier);
  assert.equal(opts.refractiveIndex, 1.42);
  assert.equal(opts.backdrop.blur, 18);
  assert.equal(opts.enableOrb, false);
  assert.equal(opts.magneticPull, 0);

  assert.equal(formatOpticalSpecSummary(OPTICAL_PRESETS.diamond), "IOR 2.42 · Blur 0 · Disp 1.45");
  assert.equal(formatOpticalSpecSummary(OPTICAL_PRESETS.glacier), "IOR 1.42 · Blur 18 · Disp 0.20");
});
