import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_BG_MOTION,
  computeBgMotionCssVars,
  normalizeBgMotion,
} from "../src/playground/bgMotion.ts";

describe("bgMotion", () => {
  it("normalizes invalid values safely and clamps speed and intensity", () => {
    assert.deepEqual(normalizeBgMotion(null), DEFAULT_BG_MOTION);
    const norm = normalizeBgMotion({
      paused: true,
      style: "invalid" as any,
      direction: "sideways" as any,
      speed: 99,
      intensity: -3,
      autoPauseIdle: true,
    });
    assert.equal(norm.paused, true);
    assert.equal(norm.style, "drift");
    assert.equal(norm.direction, "normal");
    assert.equal(norm.speed, 4);
    assert.equal(norm.intensity, 0);
    assert.equal(norm.autoPauseIdle, true);
  });

  it("maps style, speed, direction, pause, and intensity into CSS vars", () => {
    const vars = computeBgMotionCssVars({
      paused: false,
      style: "orbit",
      speed: 2,
      intensity: 1.5,
      direction: "reverse",
      autoPauseIdle: false,
    });
    assert.equal(vars["--lg-bg-anim-name"], "lg-bg-orbit");
    assert.equal(vars["--lg-bg-text-anim-name"], "lg-bg-text-orbit");
    assert.equal(vars["--lg-bg-anim-duration"], "11s");
    assert.equal(vars["--lg-bg-anim-dir"], "reverse");
    assert.equal(vars["--lg-bg-play-state"], "running");
    assert.equal(vars["--lg-bg-drift-x"], "8.25%");
    assert.equal(vars["--lg-bg-drift-y"], "6%");
    assert.equal(vars["--lg-bg-text-drift-x"], "3.6%");
    assert.equal(vars["--lg-bg-text-drift-y"], "2.7%");
  });

  it("sets play state to paused when paused is true", () => {
    const vars = computeBgMotionCssVars({ paused: true, speed: 0.5, style: "pan" });
    assert.equal(vars["--lg-bg-play-state"], "paused");
    assert.equal(vars["--lg-bg-anim-name"], "lg-bg-pan");
    assert.equal(vars["--lg-bg-anim-duration"], "40s");
  });
});
