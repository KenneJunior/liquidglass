import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPresetShareUrl,
  collectPresetCategoryCounts,
  collectPresetTagCounts,
  computeIntensityProfile,
  decodePresetSharePayload,
  DEFAULT_PRESET_CATEGORY,
  encodePresetSharePayload,
  extractPresetTokenFromUrl,
  filterCustomPresetEntries,
  normalizePresetCategory,
  parsePresetTags,
  PRESET_SHARE_SCHEMA,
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

  assert.ok(Number(max.vars["--lg-refractive-index"]) > 2.8);
  assert.ok(Number(max.vars["--lg-refraction-scale"]) > 4.0);
  assert.ok(Number(max.vars["--lg-aberration"]) >= 2.9);
  assert.ok(Number(max.vars["--lg-elasticity"]) >= 2.2);
  assert.ok(Number(max.vars["--lg-hover-glow"]) >= 2.2);
  assert.equal(max.featureFlags.aberration, true);
  assert.equal(max.featureFlags.grain, true);
  assert.equal(max.featureFlags.glowPulse, true);
});

test("preset share payload round-trips Unicode names, vars, flags, and strips unsafe CSS colors", () => {
  const original: CustomPresetRecord = {
    label: "Prism Glass ✨",
    category: "Crystal",
    tags: ["prism", "glow"],
    vars: {
      "--lg-refractive-index": "1.82",
      "--lg-blur": "6",
      "--lg-specular-alpha": "0.91",
      "--evil-var": "999",
    },
    featureFlags: {
      refraction: true,
      aberration: true,
      grain: false,
    },
    surfaceBg: "rgba(255, 255, 255, 0.08)",
    surfaceBorder: "url(javascript:alert(1))",
  };

  const token = encodePresetSharePayload(original);
  assert.ok(token.startsWith(`${PRESET_SHARE_SCHEMA}.`));

  const decoded = decodePresetSharePayload(token);
  assert.ok(decoded);
  assert.equal(decoded.label, "Prism Glass ✨");
  assert.equal(decoded.category, "Crystal");
  assert.deepEqual(decoded.tags, ["prism", "glow"]);
  assert.equal(decoded.vars["--lg-refractive-index"], "1.82");
  assert.equal(decoded.vars["--evil-var"], undefined);
  assert.equal(decoded.featureFlags?.refraction, true);
  assert.equal(decoded.surfaceBg, "rgba(255, 255, 255, 0.08)");
  assert.equal(decoded.surfaceBorder, "rgba(255, 255, 255, 0.15)");

  const url = buildPresetShareUrl("https://example.com/playground#old", original);
  assert.ok(url.startsWith("https://example.com/playground#preset=lg-p1."));
  const extracted = extractPresetTokenFromUrl("", new URL(url).hash);
  assert.equal(extracted, token);
  assert.deepEqual(decodePresetSharePayload(url)?.label, "Prism Glass ✨");
});

test("decodePresetSharePayload rejects malformed, empty, or non-v1 tokens", () => {
  assert.equal(decodePresetSharePayload(""), null);
  assert.equal(decodePresetSharePayload("not-base64!!!"), null);
  assert.equal(decodePresetSharePayload("lg-p1." + Buffer.from('{"v":2,"label":"x","vars":{"--lg-blur":"2"}}').toString("base64url")), null);
  assert.equal(decodePresetSharePayload("lg-p1." + Buffer.from('{"v":1,"label":"x","vars":{}}').toString("base64url")), null);
  assert.equal(extractPresetTokenFromUrl("?preset=lg-p1.abc", ""), "lg-p1.abc");
});
