import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeActiveFilterStages } from "../src/components/filters.ts";
import type { ResolvedSurfaceFilterOptions } from "../src/types/Types.ts";

function makeOffOptions(): ResolvedSurfaceFilterOptions {
  return {
    refractiveIndex: 1.5,
    glassThickness: 120,
    bezelWidth: 24,
    refractionScale: 0,
    specularAlpha: 0,
    aberration: 0,
    maxTilt: 0,
    magneticPull: 0,
    elasticity: 0,
    hoverGlow: 0,
    caustics: 0,
    tiltStiffness: 180,
    tiltDamping: 25,
    reducedMotion: false,
    backdrop: {
      blur: 0,
      saturation: 1,
      brightness: 1,
      grain: 0,
    },
  };
}

describe("computeActiveFilterStages", () => {
  it("reports no active stages when all effects and backdrop values are off/neutral", () => {
    const stages = computeActiveFilterStages(makeOffOptions(), "ultra");
    assert.deepEqual(stages, {
      hasBlur: false,
      hasSaturation: false,
      hasBrightness: false,
      hasGrain: false,
      hasRefraction: false,
      hasSpecular: false,
      isChromatic: false,
      hasAny: false,
    });
  });

  it("activates only blur when only backdrop.blur is enabled", () => {
    const opts = makeOffOptions();
    opts.backdrop.blur = 8;
    const stages = computeActiveFilterStages(opts, "ultra");
    assert.equal(stages.hasBlur, true);
    assert.equal(stages.hasSaturation, false);
    assert.equal(stages.hasBrightness, false);
    assert.equal(stages.hasGrain, false);
    assert.equal(stages.hasRefraction, false);
    assert.equal(stages.hasSpecular, false);
    assert.equal(stages.isChromatic, false);
    assert.equal(stages.hasAny, true);
  });

  it("activates only saturation when backdrop.saturation deviates from 1", () => {
    const opts = makeOffOptions();
    opts.backdrop.saturation = 1.4;
    const stages = computeActiveFilterStages(opts, "ultra");
    assert.equal(stages.hasSaturation, true);
    assert.equal(stages.hasBlur, false);
    assert.equal(stages.hasBrightness, false);
    assert.equal(stages.hasAny, true);
  });

  it("activates only brightness when backdrop.brightness deviates from 1", () => {
    const opts = makeOffOptions();
    opts.backdrop.brightness = 1.15;
    const stages = computeActiveFilterStages(opts, "ultra");
    assert.equal(stages.hasBrightness, true);
    assert.equal(stages.hasBlur, false);
    assert.equal(stages.hasSaturation, false);
    assert.equal(stages.hasAny, true);
  });

  it("does not enable chromatic dispersion when refraction is off", () => {
    const opts = makeOffOptions();
    opts.aberration = 0.8;
    const stages = computeActiveFilterStages(opts, "ultra", true);
    assert.equal(stages.hasRefraction, false);
    assert.equal(stages.isChromatic, false);
    assert.equal(stages.hasAny, false);
  });

  it("enables chromatic dispersion in ultra only when refraction, aberration, and active flag are all on", () => {
    const opts = makeOffOptions();
    opts.refractionScale = 1.0;
    opts.aberration = 0.5;
    assert.equal(computeActiveFilterStages(opts, "ultra", true).isChromatic, true);
    assert.equal(computeActiveFilterStages(opts, "ultra", false).isChromatic, false);
  });

  it("keeps refraction enabled in eco tier while disabling chromatic split and grain", () => {
    const opts = makeOffOptions();
    opts.refractionScale = 1.0;
    opts.aberration = 0.6;
    opts.backdrop.grain = 0.4;

    const eco = computeActiveFilterStages(opts, "eco", true);
    assert.equal(eco.hasRefraction, true);
    assert.equal(eco.isChromatic, false);
    assert.equal(eco.hasGrain, false);
    assert.equal(eco.hasAny, true);

    const ultra = computeActiveFilterStages(opts, "ultra", true);
    assert.equal(ultra.hasRefraction, true);
    assert.equal(ultra.isChromatic, true);
    assert.equal(ultra.hasGrain, true);
  });

  it("activates only specular when only specularAlpha is enabled", () => {
    const opts = makeOffOptions();
    opts.specularAlpha = 0.5;
    const stages = computeActiveFilterStages(opts, "ultra");
    assert.equal(stages.hasSpecular, true);
    assert.equal(stages.hasRefraction, false);
    assert.equal(stages.hasBlur, false);
    assert.equal(stages.hasAny, true);
  });
});
