import test from "node:test";
import assert from "node:assert/strict";
import {
  computeCausticLayerCss,
  computeCausticProjection,
  DEFAULT_LIGHT_SOURCE,
} from "../src/core/CausticsUtils.ts";

test("computeCausticProjection disables cast cleanly when causticIntensity or light intensity is zero", () => {
  const off = computeCausticProjection({
    elementCenterX: 300,
    elementCenterY: 200,
    width: 240,
    height: 160,
    refractiveIndex: 1.9,
    glassThickness: 120,
    aberration: 0.8,
    causticIntensity: 0,
    tiltXDeg: 0,
    tiltYDeg: 0,
    light: { ...DEFAULT_LIGHT_SOURCE },
  });

  assert.equal(off.enabled, false);
  assert.equal(off.opacity, 0);
  assert.equal(off.castX, 0);
  assert.equal(off.castY, 0);

  const dimLight = computeCausticProjection({
    elementCenterX: 300,
    elementCenterY: 200,
    width: 240,
    height: 160,
    refractiveIndex: 1.9,
    glassThickness: 120,
    aberration: 0.8,
    causticIntensity: 1,
    tiltXDeg: 0,
    tiltYDeg: 0,
    light: { ...DEFAULT_LIGHT_SOURCE, intensity: 0 },
  });

  assert.equal(dimLight.enabled, false);
  assert.equal(dimLight.opacity, 0);
});

test("computeCausticProjection casts caustics opposite directional light vector in position mode", () => {
  // Sun positioned directly to the LEFT of the element center
  const fromLeft = computeCausticProjection({
    elementCenterX: 500,
    elementCenterY: 300,
    width: 220,
    height: 180,
    refractiveIndex: 1.9,
    glassThickness: 120,
    aberration: 0.8,
    causticIntensity: 1.0,
    tiltXDeg: 0,
    tiltYDeg: 0,
    light: {
      mode: "position",
      angleDeg: -60,
      elevationDeg: 45,
      intensity: 1,
      x: 200,
      y: 300,
    },
  });

  assert.equal(fromLeft.enabled, true);
  assert.ok(fromLeft.lx < -0.95, `expected lx pointing left, got ${fromLeft.lx}`);
  assert.ok(fromLeft.castX > 10, `expected caustic cast to the right (+X), got ${fromLeft.castX}`);
  assert.ok(fromLeft.spotX < 15, `expected top specular hot-spot near left rim, got ${fromLeft.spotX}`);
});

test("higher refractive index sharpens focus & increases prismatic dispersion; lower sun elevation extends reach", () => {
  const baseInput = {
    elementCenterX: 400,
    elementCenterY: 300,
    width: 240,
    height: 180,
    refractiveIndex: 1.45,
    glassThickness: 120,
    aberration: 0.9,
    causticIntensity: 0.9,
    tiltXDeg: 0,
    tiltYDeg: 0,
    light: { ...DEFAULT_LIGHT_SOURCE, elevationDeg: 65 },
  };

  const lowIndex = computeCausticProjection(baseInput);
  const highIndex = computeCausticProjection({
    ...baseInput,
    refractiveIndex: 2.42,
  });

  assert.ok(highIndex.focus > lowIndex.focus);
  assert.ok(highIndex.dispersionPx > lowIndex.dispersionPx);
  assert.ok(highIndex.opacity > lowIndex.opacity);

  const lowSun = computeCausticProjection({
    ...baseInput,
    light: { ...DEFAULT_LIGHT_SOURCE, elevationDeg: 20 },
  });

  const highReach = Math.hypot(lowIndex.castX, lowIndex.castY);
  const lowReach = Math.hypot(lowSun.castX, lowSun.castY);
  assert.ok(lowReach > highReach, `expected low elevation reach ${lowReach} > high elevation reach ${highReach}`);
});

test("computeCausticLayerCss outputs clean disabled CSS and softens dispersion/blur in Eco mode", () => {
  const disabled = computeCausticLayerCss(
    computeCausticProjection({
      elementCenterX: 300,
      elementCenterY: 200,
      width: 240,
      height: 160,
      refractiveIndex: 1.8,
      glassThickness: 120,
      aberration: 0.7,
      causticIntensity: 0,
      tiltXDeg: 0,
      tiltYDeg: 0,
      light: { ...DEFAULT_LIGHT_SOURCE },
    })
  );
  assert.equal(disabled.enabled, false);
  assert.equal(disabled.opacity, "0");
  assert.equal(disabled.background, "none");
  assert.equal(disabled.filter, "none");

  const active = computeCausticProjection({
    elementCenterX: 300,
    elementCenterY: 200,
    width: 240,
    height: 160,
    refractiveIndex: 2.1,
    glassThickness: 140,
    aberration: 1.0,
    causticIntensity: 0.9,
    tiltXDeg: 2,
    tiltYDeg: -3,
    light: { ...DEFAULT_LIGHT_SOURCE },
  });

  const ultraCss = computeCausticLayerCss(active, { eco: false });
  const ecoCss = computeCausticLayerCss(active, { eco: true });

  assert.equal(ultraCss.enabled, true);
  assert.equal(ecoCss.enabled, true);
  assert.match(ultraCss.filter, /^blur\(/);
  assert.equal(ecoCss.filter, "none");
  assert.ok(Number(ecoCss.opacity) < Number(ultraCss.opacity));
  assert.ok(ultraCss.background.includes("radial-gradient"));
  assert.ok(ecoCss.background.includes("radial-gradient"));
});
