import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveSpringPreset,
  sampleDampedSpring,
  SPRING_PRESETS,
  toSpringTuple,
  type SpringPresetName,
} from "../src/core/Spring.ts";

test("sampleDampedSpring anchors cleanly at 0 and 1", () => {
  assert.equal(sampleDampedSpring(-0.2), 0);
  assert.equal(sampleDampedSpring(0), 0);
  assert.equal(sampleDampedSpring(1), 1);
  assert.equal(sampleDampedSpring(1.4), 1);
});

test("sampleDampedSpring exhibits controlled overshoot for underdamped ratio and settles monotonically when near critical", () => {
  let peakUnderdamped = 0;
  let peakNearCritical = 0;
  for (let i = 1; i <= 100; i++) {
    const t = i / 100;
    peakUnderdamped = Math.max(peakUnderdamped, sampleDampedSpring(t, 0.68, 12.2));
    peakNearCritical = Math.max(peakNearCritical, sampleDampedSpring(t, 0.96, 10.8));
  }
  assert.ok(peakUnderdamped > 1.02 && peakUnderdamped < 1.12, `Expected gentle overshoot, got ${peakUnderdamped}`);
  assert.ok(peakNearCritical <= 1.005, `Expected near-critical settle, got ${peakNearCritical}`);
});

test("sampleDampedSpring progresses smoothly from start through midpoint", () => {
  const early = sampleDampedSpring(0.15, 0.78, 11.2);
  const mid = sampleDampedSpring(0.4, 0.78, 11.2);
  assert.ok(early > 0 && early < mid, `Expected monotonic rise early (${early}) < mid (${mid})`);
  assert.ok(mid > 0.85, `Expected spring to cover most travel by t=0.4, got ${mid}`);
});

test("SPRING_PRESETS defines valid physics and CSS easing tokens for all five presets", () => {
  const names: SpringPresetName[] = ["snappy", "gentle", "bouncy", "sheet", "crisp"];
  for (const name of names) {
    const spec = SPRING_PRESETS[name];
    assert.ok(spec, `Missing preset ${name}`);
    assert.ok(spec.stiffness > 0);
    assert.ok(spec.damping > 0);
    assert.ok(spec.dampingRatio >= 0.15 && spec.dampingRatio <= 0.99);
    assert.ok(spec.naturalFreq >= 1);
    assert.ok(spec.durationMs > 0);
    assert.match(spec.cssEasing, /^cubic-bezier\(/);
  }
});

test("resolveSpringPreset supports string names, partial clamped overrides, and safe fallback", () => {
  const fromName = resolveSpringPreset("bouncy");
  assert.deepEqual(fromName, SPRING_PRESETS.bouncy);

  const fallback = resolveSpringPreset(undefined, "sheet");
  assert.deepEqual(fallback, SPRING_PRESETS.sheet);

  const clamped = resolveSpringPreset({ stiffness: -10, dampingRatio: 5, durationMs: 280 }, "snappy");
  assert.equal(clamped.stiffness, 1);
  assert.equal(clamped.dampingRatio, 0.99);
  assert.equal(clamped.durationMs, 280);
  assert.equal(clamped.damping, SPRING_PRESETS.snappy.damping);
});

test("toSpringTuple derives scaled [stiffness, damping] pairs from SPRING_PRESETS", () => {
  assert.deepEqual(toSpringTuple("gentle"), [SPRING_PRESETS.gentle.stiffness, SPRING_PRESETS.gentle.damping]);
  const scaled = toSpringTuple("bouncy", 0.5, 0.75);
  assert.equal(scaled[0], Math.round(SPRING_PRESETS.bouncy.stiffness * 0.5));
  assert.equal(scaled[1], Number((SPRING_PRESETS.bouncy.damping * 0.75).toFixed(2)));
  const clamped = toSpringTuple("crisp", -2, 0);
  assert.equal(clamped[0], 1);
  assert.equal(clamped[1], 0.5);
});
