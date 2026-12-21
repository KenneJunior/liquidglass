import test from "node:test";
import assert from "node:assert/strict";
import {
  makeSectionJumpLabel,
  matchesInspectorQuery,
  normalizeInspectorQuery,
  slugifySectionId,
} from "../src/playground/inspectorSearch.ts";
import {
  GLASS_PROP_DEFINITIONS,
  buildSandboxCardCss,
  clampNumericProp,
  filterGlassProps,
  formatSandboxConfigJson,
  parseSandboxConfigJson,
} from "../src/playground/propTableSchema.ts";

test("normalizeInspectorQuery trims, lowercases, and collapses whitespace", () => {
  assert.equal(normalizeInspectorQuery("  Refractive   Index "), "refractive index");
  assert.equal(normalizeInspectorQuery(""), "");
  assert.equal(normalizeInspectorQuery(null), "");
});

test("matchesInspectorQuery uses multi-token AND matching", () => {
  assert.equal(matchesInspectorQuery("RGB Split Intensity chromatic", "rgb split"), true);
  assert.equal(matchesInspectorQuery("RGB Split Intensity", "split prism"), false);
  assert.equal(matchesInspectorQuery("Anything", ""), true);
});

test("makeSectionJumpLabel strips parenthetical suffixes and shortens known sections", () => {
  assert.equal(makeSectionJumpLabel("Alpha Mask (2D EDT)"), "Mask");
  assert.equal(makeSectionJumpLabel("Glass Optics"), "Optics");
  assert.equal(makeSectionJumpLabel("Interaction & Physics"), "Physics");
  assert.equal(makeSectionJumpLabel("Effects"), "Effects");
});

test("slugifySectionId creates stable DOM-safe anchor ids", () => {
  assert.equal(slugifySectionId("surface", "Glass Optics", 2), "ijump-surface-glass-optics");
  assert.equal(slugifySectionId("button", "Alpha Mask (2D EDT)", 1), "ijump-button-alpha-mask-2d-edt");
});

test("clampNumericProp enforces bounds and step precision", () => {
  const ri = GLASS_PROP_DEFINITIONS.find((d) => d.key === "refractiveIndex")!;
  assert.equal(clampNumericProp(ri, 5), 3);
  assert.equal(clampNumericProp(ri, 0.2), 1);
  assert.equal(clampNumericProp(ri, 1.546), 1.55);
  assert.equal(clampNumericProp(ri, "not-a-number"), 1.9);
});

test("filterGlassProps filters by category and search tokens", () => {
  const optics = filterGlassProps("optics", "");
  assert.ok(optics.length >= 6);
  assert.ok(optics.every((p) => p.category === "optics"));

  const blurHits = filterGlassProps("all", "frosted blur");
  assert.equal(blurHits.length, 1);
  assert.equal(blurHits[0].key, "blur");
});

test("parseSandboxConfigJson validates, clamps, and reports ignored keys", () => {
  const parsed = parseSandboxConfigJson(
    JSON.stringify({ refractiveIndex: 9, blur: 12.5, unknownFoo: 1 })
  );
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.values.refractiveIndex, 3);
    assert.equal(parsed.values.blur, 12.5);
    assert.deepEqual(parsed.ignoredKeys, ["unknownFoo"]);
  }

  const badJson = parseSandboxConfigJson("{ broken");
  assert.equal(badJson.ok, false);

  const nonObject = parseSandboxConfigJson("[1,2,3]");
  assert.equal(nonObject.ok, false);

  const badType = parseSandboxConfigJson('{"blur":"lots"}');
  assert.equal(badType.ok, false);
});

test("formatSandboxConfigJson and buildSandboxCardCss produce clean output", () => {
  const json = formatSandboxConfigJson({ refractiveIndex: 2.1, blur: 8, ignored: 99 });
  assert.equal(json.includes("refractiveIndex"), true);
  assert.equal(json.includes("ignored"), false);

  const css = buildSandboxCardCss({
    blur: 10,
    saturation: 1.8,
    brightness: 1.05,
    specularAlpha: 0.9,
    aberration: 1.2,
    cornerSmoothing: 2.8,
    hoverGlow: 1.1,
    grain: 0.25,
  });
  assert.equal(css.backdropFilter, "blur(10.0px) saturate(1.80) brightness(1.05)");
  assert.equal(css.grainOpacity, "0.25");
  assert.ok(css.boxShadow.includes("rgba(248, 113, 113"));
});
