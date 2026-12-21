import assert from "node:assert/strict";
import test from "node:test";
import {
  cloneOpticalSnapshot,
  createTuningHistory,
  getHistoryStats,
  opticalSnapshotsEqual,
  pushHistorySnapshot,
  redoHistory,
  undoHistory,
  type OpticalSnapshot,
} from "../src/playground/tuningHistory.ts";
import {
  buildEnhancedCssTokens,
  countCodeLines,
  getExportFileMeta,
  validateCustomBackdropFile,
} from "../src/playground/exportHelpers.ts";

function makeSnap(ri: string, blur: string, tint = "rgba(255,255,255,0.03)"): OpticalSnapshot {
  return {
    vars: { "--lg-refractive-index": ri, "--lg-blur": blur },
    featureFlags: { refraction: true, blur: Number(blur) > 0 },
    surfaceBg: tint,
    surfaceBorder: "rgba(255,255,255,0.15)",
  };
}

test("tuning history supports push, undo, redo, branching, and dedup", () => {
  const s0 = makeSnap("1.50", "0");
  const s1 = makeSnap("1.75", "6");
  const s2 = makeSnap("2.10", "12");
  const s3 = makeSnap("1.90", "8");

  let h = createTuningHistory(s0, 5);
  assert.deepEqual(getHistoryStats(h), {
    canUndo: false,
    canRedo: false,
    undoCount: 0,
    redoCount: 0,
  });

  // Pushing duplicate snapshot is a no-op
  h = pushHistorySnapshot(h, cloneOpticalSnapshot(s0), opticalSnapshotsEqual);
  assert.equal(getHistoryStats(h).undoCount, 0);

  h = pushHistorySnapshot(h, s1, opticalSnapshotsEqual);
  h = pushHistorySnapshot(h, s2, opticalSnapshotsEqual);
  assert.equal(getHistoryStats(h).undoCount, 2);
  assert.equal(getHistoryStats(h).canRedo, false);

  const u1 = undoHistory(h);
  h = u1.state;
  assert.deepEqual(u1.snapshot, s1);
  assert.equal(getHistoryStats(h).canRedo, true);
  assert.equal(getHistoryStats(h).redoCount, 1);

  const r1 = redoHistory(h);
  h = r1.state;
  assert.deepEqual(r1.snapshot, s2);
  assert.equal(getHistoryStats(h).canRedo, false);

  // Branching clears redo stack
  h = undoHistory(h).state;
  h = pushHistorySnapshot(h, s3, opticalSnapshotsEqual);
  assert.equal(getHistoryStats(h).canRedo, false);
  assert.equal(h.present?.vars["--lg-refractive-index"], "1.90");
});

test("tuning history trims oldest entries when exceeding maxSize", () => {
  let h = createTuningHistory(makeSnap("1.00", "0"), 3);
  h = pushHistorySnapshot(h, makeSnap("1.10", "1"), opticalSnapshotsEqual);
  h = pushHistorySnapshot(h, makeSnap("1.20", "2"), opticalSnapshotsEqual);
  h = pushHistorySnapshot(h, makeSnap("1.30", "3"), opticalSnapshotsEqual);
  h = pushHistorySnapshot(h, makeSnap("1.40", "4"), opticalSnapshotsEqual);

  assert.equal(getHistoryStats(h).undoCount, 3);
  h = undoHistory(h).state;
  h = undoHistory(h).state;
  const oldest = undoHistory(h);
  assert.equal(oldest.snapshot?.vars["--lg-refractive-index"], "1.10");
  assert.equal(undoHistory(oldest.state).snapshot, null);
});

test("exportHelpers generates valid filenames, line counts, and enhanced CSS tokens", () => {
  assert.equal(getExportFileMeta("react", "Control Center").filename, "liquid-glass-control-center.tsx");
  assert.equal(getExportFileMeta("css", "surface").filename, "liquid-glass-surface.css");
  assert.equal(getExportFileMeta("tailwind", "knob").filename, "liquid-glass-knob-tailwind.css");
  assert.equal(countCodeLines("a\nb\nc"), 3);
  assert.equal(countCodeLines(""), 0);

  const css = buildEnhancedCssTokens({
    tabName: "surface",
    refractiveIndex: "1.85",
    glassThickness: "120",
    bezelWidth: "32",
    refractionScale: "1.5",
    specularAlpha: "0.75",
    aberration: "0.6",
    blur: "8",
    saturation: "1.6",
    brightness: "1.05",
    grain: "0.1",
    cornerSmoothing: "2.8",
    accentColor: "#818CF8",
    radius: "24px",
  });

  assert.match(css, /--lg-refractive-index:\s*1\.85/);
  assert.match(css, /@supports not \(backdrop-filter: url\(#lg-refract\)\)/);
  assert.match(css, /@media \(prefers-reduced-transparency: reduce\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

test("validateCustomBackdropFile accepts images and rejects non-images or oversized files", () => {
  assert.deepEqual(
    validateCustomBackdropFile({ type: "image/png", name: "shot.png", size: 2048 }),
    { ok: true }
  );
  assert.deepEqual(
    validateCustomBackdropFile({ type: "", name: "wallpaper.webp", size: 4096 }),
    { ok: true }
  );
  const badType = validateCustomBackdropFile({ type: "application/pdf", name: "doc.pdf", size: 500 });
  assert.equal(badType.ok, false);
  const tooBig = validateCustomBackdropFile({
    type: "image/png",
    name: "huge.png",
    size: 20 * 1024 * 1024,
  });
  assert.equal(tooBig.ok, false);
});
