import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PERF_CONFIG,
  compositeOverBackdrop,
  createAutoTierState,
  evaluateAutoPerformanceTier,
  evaluateWcagContrast,
  getRuntimePerformanceMode,
  getRuntimeReducedMotionOverride,
  getRuntimeResolvedTier,
  isEcoTierActive,
  isReducedMotionActive,
  normalizePerformanceMode,
  parseRgbaColor,
  setRuntimePerformanceMode,
  setRuntimeReducedMotionOverride,
  setRuntimeResolvedTier,
} from "../src/core/PerformanceUtils.ts";

test("normalizePerformanceMode defaults unknown inputs to auto", () => {
  assert.equal(normalizePerformanceMode("eco"), "eco");
  assert.equal(normalizePerformanceMode("ultra"), "ultra");
  assert.equal(normalizePerformanceMode("auto"), "auto");
  assert.equal(normalizePerformanceMode("fast"), "auto");
  assert.equal(normalizePerformanceMode(null), "auto");
  assert.equal(normalizePerformanceMode(undefined), "auto");
});

test("evaluateAutoPerformanceTier steps down to eco only after sustained low FPS", () => {
  let state = createAutoTierState("ultra");

  // Brief low FPS spike should NOT flip immediately
  let res = evaluateAutoPerformanceTier(state, 24, 1000, DEFAULT_PERF_CONFIG);
  state = res.state;
  assert.equal(res.tierChanged, false);
  assert.equal(res.resolvedTier, "ultra");

  // Still under hold duration
  res = evaluateAutoPerformanceTier(state, 24, 2500, DEFAULT_PERF_CONFIG);
  state = res.state;
  assert.equal(res.tierChanged, false);
  assert.equal(res.resolvedTier, "ultra");

  // Sustained low FPS beyond stepDownHoldMs (2200ms) -> switches to eco
  res = evaluateAutoPerformanceTier(state, 24, 3400, DEFAULT_PERF_CONFIG);
  state = res.state;
  assert.equal(res.tierChanged, true);
  assert.equal(res.resolvedTier, "eco");
});

test("evaluateAutoPerformanceTier respects cooldown and recovers to ultra on sustained high FPS", () => {
  const cfg = {
    stepDownFps: 35,
    stepDownHoldMs: 1000,
    recoverFps: 50,
    recoverHoldMs: 2000,
    cooldownMs: 3000,
    sampleWindowSize: 2,
  };

  let state = createAutoTierState("ultra");
  state = evaluateAutoPerformanceTier(state, 20, 1000, cfg).state;
  const down = evaluateAutoPerformanceTier(state, 20, 2100, cfg);
  state = down.state;
  assert.equal(down.tierChanged, true);
  assert.equal(state.resolvedTier, "eco");

  // First high sample raises rolling avg from 20 -> 40 (still < recoverFps 50)
  const warming = evaluateAutoPerformanceTier(state, 60, 2500, cfg);
  state = warming.state;
  assert.equal(warming.avgFps, 40);
  assert.equal(warming.tierChanged, false);

  // Second high sample brings rolling avg to 60 -> starts hold timer at 3000
  const started = evaluateAutoPerformanceTier(state, 60, 3000, cfg);
  state = started.state;
  assert.equal(started.avgFps, 60);
  assert.equal(started.tierChanged, false);

  // Inside cooldown window (lastSwitchMs=2100, cooldownMs=3000 -> blocked until 5100)
  const tooSoon = evaluateAutoPerformanceTier(state, 60, 4900, cfg);
  state = tooSoon.state;
  assert.equal(tooSoon.tierChanged, false);
  assert.equal(tooSoon.resolvedTier, "eco");

  // After cooldown AND recoverHoldMs pass, recovers cleanly to ultra
  const recover = evaluateAutoPerformanceTier(state, 60, 5200, cfg);
  assert.equal(recover.tierChanged, true);
  assert.equal(recover.resolvedTier, "ultra");
});

test("runtime performance and reduced-motion override helpers stay deterministic", () => {
  setRuntimePerformanceMode("eco");
  setRuntimeResolvedTier("eco");
  assert.equal(getRuntimePerformanceMode(), "eco");
  assert.equal(getRuntimeResolvedTier(), "eco");
  assert.equal(isEcoTierActive(), true);

  setRuntimeReducedMotionOverride(true);
  assert.equal(getRuntimeReducedMotionOverride(), true);
  assert.equal(isReducedMotionActive(), true);

  setRuntimeReducedMotionOverride(false);
  assert.equal(getRuntimeReducedMotionOverride(), false);
  assert.equal(isReducedMotionActive(), false);

  // Restore defaults
  setRuntimeReducedMotionOverride(null);
  setRuntimePerformanceMode("auto");
  setRuntimeResolvedTier("ultra");
  assert.equal(getRuntimeReducedMotionOverride(), null);
  assert.equal(isEcoTierActive(), false);
});

test("parseRgbaColor and compositeOverBackdrop blend translucent glass tints accurately", () => {
  assert.deepEqual(parseRgbaColor("rgba(255, 255, 255, 0.5)"), [255, 255, 255, 0.5]);
  assert.deepEqual(parseRgbaColor("#00000080"), [0, 0, 0, 128 / 255]);

  // 50% white over pure black -> ~rgb(128, 128, 128)
  const mid = compositeOverBackdrop("rgba(255, 255, 255, 0.5)", "#000000");
  assert.equal(mid, "rgb(128, 128, 128)");

  // Light glass card tint over daylight backdrop
  const lightGlass = compositeOverBackdrop("rgba(255, 255, 255, 0.65)", "#e6ecf5");
  assert.equal(lightGlass, "rgb(246, 248, 252)");
});

test("evaluateWcagContrast computes AA, AA Large, AAA grades accurately", () => {
  const high = evaluateWcagContrast("#f8fafc", "#121626");
  assert.ok(high !== null);
  assert.ok(high.ratio > 15);
  assert.equal(high.aaNormal, true);
  assert.equal(high.aaaNormal, true);
  assert.equal(high.grade, "AAA");

  const lightPrimary = evaluateWcagContrast("#0f172a", "#f6f8fc");
  assert.ok(lightPrimary !== null);
  assert.ok(lightPrimary.ratio > 15);
  assert.equal(lightPrimary.grade, "AAA");

  const low = evaluateWcagContrast("#94a3b8", "#cbd5e1");
  assert.ok(low !== null);
  assert.equal(low.aaNormal, false);
  assert.equal(low.grade, "Fail");

  const medium = evaluateWcagContrast("#767676", "#ffffff");
  assert.ok(medium !== null);
  assert.equal(medium.aaNormal, true);
  assert.equal(medium.aaaNormal, false);
  assert.equal(medium.grade, "AA");

  const largeOnly = evaluateWcagContrast("#888888", "#ffffff");
  assert.ok(largeOnly !== null);
  assert.equal(largeOnly.aaNormal, false);
  assert.equal(largeOnly.aaLarge, true);
  assert.equal(largeOnly.grade, "AA Large");
});
