import test from "node:test";
import assert from "node:assert/strict";
import {
  OPTICAL_PRESETS,
  PRESET_DWELL_MS_DESKTOP,
  PRESET_DWELL_MS_TOUCH,
  createPresetPreviewState,
  openPresetPreview,
  applyPresetHotSwap,
  commitPresetPreview,
  closePresetPreview,
} from "../src/playground/presetCatalog.ts";

test("OPTICAL_PRESETS contains 24 distinct curated presets with valid vars and swatches", () => {
  const entries = Object.entries(OPTICAL_PRESETS);
  assert.equal(entries.length, 24);
  for (const key of ["default", "diamond", "ocean", "amber", "mercury", "emerald", "rose", "aurora", "obsidian", "glacier", "ruby"]) {
    assert.ok(OPTICAL_PRESETS[key], `Missing original preset: ${key}`);
  }
  const labels = new Set<string>();
  for (const [key, preset] of entries) {
    assert.ok(preset.label.length > 0, `Preset ${key} missing label`);
    assert.ok(!labels.has(preset.label), `Duplicate preset label: ${preset.label}`);
    labels.add(preset.label);
    assert.ok(preset.swatch.includes("gradient"), `Preset ${key} missing swatch gradient`);
    assert.ok(preset.vars["--lg-refractive-index"], `Preset ${key} missing IOR`);
    assert.ok(preset.surfaceBg && preset.surfaceBorder, `Preset ${key} missing surface tint`);
  }
  assert.ok(PRESET_DWELL_MS_DESKTOP >= 2000 && PRESET_DWELL_MS_DESKTOP <= 3000);
  assert.ok(PRESET_DWELL_MS_TOUCH >= 800 && PRESET_DWELL_MS_TOUCH <= 1600);
});

test("preset preview state machine reverts when closed after hovering multiple presets without clicking", () => {
  let state = createPresetPreviewState();
  state = openPresetPreview(state, "default");
  assert.equal(state.isOpen, true);
  assert.equal(state.baselineKey, "default");

  const s1 = applyPresetHotSwap(state, "diamond");
  assert.equal(s1.shouldApply, true);
  state = s1.state;

  // Hovering the same already-previewed preset shouldn't re-apply redundantly
  const dup = applyPresetHotSwap(state, "diamond");
  assert.equal(dup.shouldApply, false);

  const s2 = applyPresetHotSwap(state, "nebula");
  assert.equal(s2.shouldApply, true);
  state = s2.state;

  const closed = closePresetPreview(state);
  assert.equal(closed.shouldRevert, true);
  assert.equal(closed.revertKey, "default");
  assert.equal(closed.state.isOpen, false);
});

test("preset preview state machine commits cleanly without reverting when an option is clicked", () => {
  let state = openPresetPreview(createPresetPreviewState(), "ocean");
  state = applyPresetHotSwap(state, "opal").state;

  const committed = commitPresetPreview(state, "opal");
  assert.equal(committed.commitKey, "opal");
  assert.equal(committed.state.isOpen, false);

  // Subsequent close after commit does not revert
  const afterClose = closePresetPreview(committed.state);
  assert.equal(afterClose.shouldRevert, false);
  assert.equal(afterClose.revertKey, null);
});

test("closing after hovering back to the baseline preset skips unnecessary revert", () => {
  let state = openPresetPreview(createPresetPreviewState(), "ruby");
  state = applyPresetHotSwap(state, "pearl").state;
  state = applyPresetHotSwap(state, "ruby").state;

  const closed = closePresetPreview(state);
  assert.equal(closed.shouldRevert, false);
  assert.equal(closed.revertKey, null);
});
