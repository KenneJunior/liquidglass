import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  computeEcoRefractionProfile,
  computeFallbackLensStyle,
  computeScaledBakeDimensions,
  detectBackdropEngine,
  getFallbackEngineProfile,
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

test("getFallbackEngineProfile calibrates Safari and Firefox differently for visual parity", () => {
  const safari = getFallbackEngineProfile("webkit-safari");
  const firefox = getFallbackEngineProfile("gecko-firefox");
  const chromium = getFallbackEngineProfile("chromium-svg");

  assert.equal(safari.prefersWebkitMask, true);
  assert.equal(firefox.prefersWebkitMask, false);
  assert.ok(safari.blurFactor > chromium.blurFactor);
  assert.ok(firefox.blurFactor < chromium.blurFactor);
  assert.ok(firefox.rimContrast >= safari.rimContrast);
  assert.ok(firefox.rimScaleFactor > chromium.rimScaleFactor);
});

test("computeFallbackLensStyle adapts bevel, meniscus, grain, and bezel size for small pills and light theme", () => {
  const baseInput = {
    blur: 10,
    saturation: 1.4,
    brightness: 1.0,
    refractiveIndex: 1.65,
    refractionScale: 1.5,
    bezelWidth: 32,
    glassThickness: 180,
    specularAlpha: 0.72,
    aberration: 0.6,
    grain: 0.5,
    aimX: 0.25,
    aimY: -0.4,
  };

  const safariDark = computeFallbackLensStyle({
    ...baseInput,
    engine: "webkit-safari",
    theme: "dark",
  });
  const firefoxLight = computeFallbackLensStyle({
    ...baseInput,
    engine: "gecko-firefox",
    theme: "light",
    elementMinDim: 36,
  });

  assert.equal(safariDark.engine, "webkit-safari");
  assert.equal(safariDark.prefersWebkitMask, true);
  assert.match(safariDark.bevelGradient, /conic-gradient/);
  assert.match(safariDark.innerMeniscusFilter, /blur\(/);
  assert.match(safariDark.meniscusShadow, /rgba\(2,6,23/);
  assert.ok(safariDark.grainOpacity > 0 && safariDark.grainOpacity <= 0.22);

  assert.equal(firefoxLight.engine, "gecko-firefox");
  assert.equal(firefoxLight.prefersWebkitMask, false);
  assert.match(firefoxLight.meniscusShadow, /rgba\(15,23,42/);
  assert.ok(firefoxLight.bezelPx <= 12, `Expected small-pill bezel cap <= 12, got ${firefoxLight.bezelPx}`);
});

test("setSimulatedBackdropEngine overrides engine detection and fallback flag cleanly", async () => {
  const {
    describeSimulatedEngine,
    getSimulatedBackdropEngine,
    resolveEffectiveBackdropEngine,
    setSimulatedBackdropEngine,
    shouldUseFallbackBackdrop,
  } = await import("../src/core/RefractionFallback.ts");

  const prev = getSimulatedBackdropEngine();
  try {
    setSimulatedBackdropEngine("webkit-safari");
    assert.equal(getSimulatedBackdropEngine(), "webkit-safari");
    assert.equal(getForceFallbackPreview(), true);
    assert.equal(shouldUseFallbackBackdrop(true), true);
    assert.equal(resolveEffectiveBackdropEngine("chromium-svg"), "webkit-safari");
    assert.match(describeSimulatedEngine("webkit-safari", "chromium-svg").label, /Safari/);

    setSimulatedBackdropEngine("gecko-firefox");
    assert.equal(getSimulatedBackdropEngine(), "gecko-firefox");
    assert.equal(shouldUseFallbackBackdrop(true), true);
    assert.equal(resolveEffectiveBackdropEngine("chromium-svg"), "gecko-firefox");
    assert.match(describeSimulatedEngine("gecko-firefox", "chromium-svg").hint, /Gecko/);

    setSimulatedBackdropEngine("css-basic");
    assert.equal(getSimulatedBackdropEngine(), "css-basic");
    assert.equal(shouldUseFallbackBackdrop(true), true);
    assert.equal(resolveEffectiveBackdropEngine("chromium-svg"), "css-basic");
    assert.match(describeSimulatedEngine("css-basic", "chromium-svg").label, /CSS/);

    setSimulatedBackdropEngine("chromium-svg");
    assert.equal(getForceFallbackPreview(), false);
    assert.equal(shouldUseFallbackBackdrop(true), false);
    assert.equal(shouldUseFallbackBackdrop(false), true);
    assert.equal(resolveEffectiveBackdropEngine("gecko-firefox"), "chromium-svg");

    setSimulatedBackdropEngine(null);
    assert.equal(getSimulatedBackdropEngine(), null);
    assert.equal(getForceFallbackPreview(), false);
    assert.equal(shouldUseFallbackBackdrop(true), false);
    assert.equal(resolveEffectiveBackdropEngine("chromium-svg"), "chromium-svg");
  } finally {
    setSimulatedBackdropEngine(prev);
  }
});

test("legacy setForceFallbackPreview(false) clears any simulated fallback engine", async () => {
  const {
    getSimulatedBackdropEngine,
    setSimulatedBackdropEngine,
  } = await import("../src/core/RefractionFallback.ts");
  try {
    setSimulatedBackdropEngine("gecko-firefox");
    assert.equal(getForceFallbackPreview(), true);
    setForceFallbackPreview(false);
    assert.equal(getForceFallbackPreview(), false);
    assert.equal(getSimulatedBackdropEngine(), null);
  } finally {
    setSimulatedBackdropEngine(null);
  }
});

test("library components and ShatterEngine honor isReducedMotionActive instead of bypassing via matchMedia", () => {
  const files = [
    "src/components/selectMenu.ts",
    "src/components/button.ts",
    "src/components/dropdownMenu.ts",
    "src/components/menu.ts",
    "src/components/toast.ts",
    "src/components/modal.ts",
    "src/components/dock.ts",
    "src/components/popoverMenu.ts",
    "src/effects/ShatterEngine.ts",
  ];
  for (const rel of files) {
    const content = fs.readFileSync(path.resolve(rel), "utf8");
    assert.equal(
      /matchMedia\??\(["']\(prefers-reduced-motion:\s*reduce\)["']\)\.matches/.test(content),
      false,
      `${rel} must use isReducedMotionActive() instead of reading matchMedia directly`
    );
    assert.equal(
      content.includes("isReducedMotionActive()"),
      true,
      `${rel} should call isReducedMotionActive()`
    );
  }
});

test("computeFallbackLensStyle emits intermediate meniscusScale and opposite-edge causticGradient", () => {
  const input = {
    blur: 9,
    saturation: 1.45,
    brightness: 1.0,
    refractiveIndex: 1.85,
    refractionScale: 1.65,
    bezelWidth: 30,
    glassThickness: 140,
    specularAlpha: 0.78,
    aberration: 0.65,
    aimX: 0.6,
    aimY: -0.5,
  };

  const safariDark = computeFallbackLensStyle({
    ...input,
    engine: "webkit-safari",
    theme: "dark",
  });
  const firefoxLight = computeFallbackLensStyle({
    ...input,
    engine: "gecko-firefox",
    theme: "light",
  });

  assert.ok(
    safariDark.meniscusScale > 1.0 && safariDark.meniscusScale < safariDark.rimScale,
    `Expected meniscusScale (${safariDark.meniscusScale}) between 1.0 and rimScale (${safariDark.rimScale})`
  );
  assert.match(safariDark.causticGradient, /radial-gradient/);
  assert.ok(
    firefoxLight.meniscusScale > 1.0 && firefoxLight.meniscusScale < firefoxLight.rimScale
  );
  assert.match(firefoxLight.causticGradient, /radial-gradient/);

  const fallbackHelper = fs.readFileSync(
    path.resolve("src/components/surfaceFallback.ts"),
    "utf8"
  );
  assert.ok(fallbackHelper.includes("lg-fallback-meniscus"));
  assert.ok(fallbackHelper.includes("lg-fallback-caustic"));
});
