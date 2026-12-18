import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAmbientOrbBackground,
  collectPresetCategoryCounts,
  collectPresetTagCounts,
  computeIntensityProfile,
  DEFAULT_PRESET_CATEGORY,
  filterCustomPresetEntries,
  normalizePresetCategory,
  parsePresetTags,
  type CustomPresetRecord,
} from "../src/core/PresetUtils.ts";

test("parsePresetTags normalizes delimiters, hashtags, duplicates, and case", () => {
  assert.deepEqual(
    parsePresetTags(" #Prism,  GLOW ; frosted_glass, prism, !!Extreme!! "),
    ["prism", "glow", "frosted-glass", "extreme"]
  );
  assert.deepEqual(parsePresetTags(["Blur", "BLUR", "neon glow"]), [
    "blur",
    "neon-glow",
  ]);
  assert.deepEqual(parsePresetTags(""), []);
});

test("normalizePresetCategory falls back cleanly to General", () => {
  assert.equal(normalizePresetCategory("  Frosted  "), "Frosted");
  assert.equal(normalizePresetCategory("   "), DEFAULT_PRESET_CATEGORY);
  assert.equal(normalizePresetCategory(null), DEFAULT_PRESET_CATEGORY);
});

test("collectPresetCategoryCounts and collectPresetTagCounts aggregate accurately", () => {
  const entries: Array<[string, CustomPresetRecord]> = [
    ["prism-neon", { label: "Prism Neon", category: "Neon", tags: ["prism", "glow"], vars: {} }],
    ["soft-frost", { label: "Soft Frost", category: "Frosted", tags: ["matte", "glow"], vars: {} }],
    ["clear-ice", { label: "Clear Ice", category: "Crystal", tags: ["sharp"], vars: {} }],
  ];

  assert.deepEqual(collectPresetCategoryCounts(entries), [
    ["Crystal", 1],
    ["Frosted", 1],
    ["Neon", 1],
  ]);

  const tagCounts = collectPresetTagCounts(entries);
  assert.equal(tagCounts[0][0], "glow");
  assert.equal(tagCounts[0][1], 2);
});

test("filterCustomPresetEntries supports category + multi-tag + search filtering together", () => {
  const entries: Array<[string, CustomPresetRecord]> = [
    [
      "prism-neon",
      { label: "Prism Neon", category: "Neon", tags: ["prism", "glow", "intense"], vars: {} },
    ],
    [
      "soft-frost",
      { label: "Soft Frost", category: "Frosted", tags: ["matte", "frost", "subtle"], vars: {} },
    ],
    [
      "frost-prism",
      { label: "Frost Prism", category: "Frosted", tags: ["prism", "frost"], vars: {} },
    ],
  ];

  // Category filter alone
  assert.deepEqual(
    filterCustomPresetEntries(entries, { category: "Frosted" }).map(([k]) => k),
    ["soft-frost", "frost-prism"]
  );

  // Tag filter alone
  assert.deepEqual(
    filterCustomPresetEntries(entries, { tags: ["prism"] }).map(([k]) => k),
    ["prism-neon", "frost-prism"]
  );

  // Combined Category + Tag filter
  assert.deepEqual(
    filterCustomPresetEntries(entries, { category: "Frosted", tags: ["prism"] }).map(([k]) => k),
    ["frost-prism"]
  );

  // Search query matches tag text as well as label
  assert.deepEqual(
    filterCustomPresetEntries(entries, { query: "matte" }).map(([k]) => k),
    ["soft-frost"]
  );
});

test("computeIntensityProfile scales cleanly from subtle normal glass to extreme intensity", () => {
  const normal = computeIntensityProfile(0);
  const max = computeIntensityProfile(100);

  assert.equal(normal.vars["--lg-aberration"], "0");
  assert.equal(normal.vars["--lg-grain"], "0");
  assert.equal(normal.featureFlags.glowPulse, false);
  assert.equal(normal.featureFlags.orb, false);

  assert.ok(Number(max.vars["--lg-refractive-index"]) > 2.8);
  assert.ok(Number(max.vars["--lg-refraction-scale"]) > 4.0);
  assert.ok(Number(max.vars["--lg-aberration"]) >= 2.9);
  assert.ok(Number(max.vars["--lg-elasticity"]) >= 2.2);
  assert.ok(Number(max.vars["--lg-hover-glow"]) >= 2.2);
  assert.ok(max.orbIntensity > normal.orbIntensity);
  assert.equal(max.featureFlags.aberration, true);
  assert.equal(max.featureFlags.grain, true);
  assert.equal(max.featureFlags.glowPulse, true);
  assert.equal(max.featureFlags.orb, true);
});

test("buildAmbientOrbBackground parses hex and rgba colors and scales luminance by intensity", () => {
  const hexGrad = buildAmbientOrbBackground("#ff6600", 1);
  assert.match(hexGrad, /^radial-gradient\(circle closest-side,/);
  assert.ok(hexGrad.includes("255, 102, 0"));
  assert.ok(hexGrad.includes("0.68"));
  assert.ok(hexGrad.endsWith("transparent 100%)"));

  const rgbaGrad = buildAmbientOrbBackground("rgba(120, 130, 255, 0.13)", 2.0);
  assert.ok(rgbaGrad.includes("120, 130, 255"));
  assert.ok(rgbaGrad.includes("0.96"));

  const dimGrad = buildAmbientOrbBackground("#7c8cff", 0.25);
  assert.ok(dimGrad.includes("0.17"));
});
