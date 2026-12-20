import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  computeEcoRefractionProfile,
  computeFallbackLensStyle,
  computeScaledBakeDimensions,
  detectBackdropEngine,
  getForceFallbackPreview,
  setForceFallbackPreview,
} from "../src/core/RefractionFallback.ts";

test("computeEcoRefractionProfile keeps image bending active in Eco tier with lighter passes", () => {
  const eco = computeEcoRefractionProfile("eco");
  assert.equal(eco.enabled, true, "Eco tier MUST keep refraction enabled");
  assert.equal(eco.tier, "eco");
  assert.equal(eco.chromaticEnabled, false);
  assert.equal(eco.grainEnabled, false);
  assert.ok(eco.refractionMultiplier > 0.5 && eco.refractionMultiplier < 1.0);
  assert.ok(eco.mapResolutionScale > 0 && eco.mapResolutionScale <= 0.6);

  const ultra = computeEcoRefractionProfile("ultra");
  assert.equal(ultra.enabled, true);
  assert.equal(ultra.chromaticEnabled, true);
  assert.equal(ultra.grainEnabled, true);
  assert.equal(ultra.refractionMultiplier, 1.0);
  assert.equal(ultra.mapResolutionScale, 1.0);
});

test("computeScaledBakeDimensions downscales Eco maps while honoring minimum floor", () => {
  const eco = computeEcoRefractionProfile("eco");
  const big = computeScaledBakeDimensions(400, 240, eco);
  assert.equal(big.bakeW, 200);
  assert.equal(big.bakeH, 120);
  assert.equal(big.scaleX, 0.5);
  assert.equal(big.scaleY, 0.5);

  const small = computeScaledBakeDimensions(60, 40, eco);
  assert.equal(small.bakeW, 48);
  assert.equal(small.bakeH, 40);

  const ultra = computeScaledBakeDimensions(400, 240, computeEcoRefractionProfile("ultra"));
  assert.equal(ultra.bakeW, 400);
  assert.equal(ultra.bakeH, 240);
});

test("detectBackdropEngine classifies Chromium, Safari, Firefox, and SSR cleanly", () => {
  assert.equal(detectBackdropEngine("anything", true), "chromium-svg");
  assert.equal(
    detectBackdropEngine(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
      false
    ),
    "webkit-safari"
  );
  assert.equal(
    detectBackdropEngine(
      "Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0",
      false
    ),
    "gecko-firefox"
  );
  assert.equal(detectBackdropEngine("", false), "css-basic");
});

test("computeFallbackLensStyle produces magnified lens-rim refraction and pointer parallax", () => {
  const style = computeFallbackLensStyle({
    blur: 8,
    saturation: 1.5,
    brightness: 1.0,
    refractiveIndex: 1.9,
    refractionScale: 2.0,
    bezelWidth: 28,
    specularAlpha: 0.85,
    aberration: 0.9,
    aimX: 0.8,
    aimY: -0.5,
  });

  assert.ok(style.rimScale > 1.04 && style.rimScale <= 1.16);
  assert.ok(style.parallaxX > 0);
  assert.ok(style.parallaxY < 0);
  assert.match(style.baseBackdropFilter, /blur\(8\.0px\)/);
  assert.match(style.rimBackdropFilter, /contrast\(1\.06\)/);
  assert.match(style.prismGradient, /radial-gradient/);
  assert.match(style.prismGradient, /conic-gradient/);
  assert.match(style.rimBoxShadow, /rgba\(56,189,248/);
});

test("setForceFallbackPreview toggles cleanly", () => {
  const prev = getForceFallbackPreview();
  try {
    assert.equal(setForceFallbackPreview(true), true);
    assert.equal(getForceFallbackPreview(), true);
    assert.equal(setForceFallbackPreview(false), false);
    assert.equal(getForceFallbackPreview(), false);
  } finally {
    setForceFallbackPreview(prev);
  }
});

test("surface.ts never strips SVG filter solely due to Eco tier", () => {
  const source = fs.readFileSync(
    path.resolve("src/components/surface.ts"),
    "utf8"
  );
  assert.equal(
    source.includes("!LiquidGlassSurface._supportsSvgBackdrop || isEcoTierActive()"),
    false,
    "surface.ts must not drop SVG refraction when Eco tier is active"
  );
  assert.equal(
    source.includes("if (isEcoTierActive()) {\n      this._buildSeq++;"),
    false,
    "setPerformanceTierChanged must not delete _filter in Eco tier"
  );
});
