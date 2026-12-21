import test from "node:test";
import assert from "node:assert/strict";
import {
  computeOptimalWorkerCount,
  shouldDisableShardBackdropFilter,
  shouldPauseAmbientMotion,
  shouldUseChromaticFilter,
} from "../src/core/RuntimeScheduler.ts";

test("computeOptimalWorkerCount scales safely between 1 and 3 workers", () => {
  assert.equal(computeOptimalWorkerCount(undefined), 1);
  assert.equal(computeOptimalWorkerCount(1), 1);
  assert.equal(computeOptimalWorkerCount(2), 1);
  assert.equal(computeOptimalWorkerCount(4), 2);
  assert.equal(computeOptimalWorkerCount(8), 3);
  assert.equal(computeOptimalWorkerCount(32), 3);
});

test("shouldUseChromaticFilter reserves 3-pass R/G/B displacement for active/hovered Ultra surfaces", () => {
  // Resting Ultra surface uses fast 1-pass displacement
  assert.equal(
    shouldUseChromaticFilter({ tier: "ultra", aberration: 0.8, isHovered: false, isPressed: false }),
    false
  );
  // Hovered or pressed Ultra surface upgrades to full 3-pass chromatic
  assert.equal(
    shouldUseChromaticFilter({ tier: "ultra", aberration: 0.8, isHovered: true, isPressed: false }),
    true
  );
  assert.equal(
    shouldUseChromaticFilter({ tier: "ultra", aberration: 0.8, isHovered: false, isPressed: true }),
    true
  );
  // Eco tier never runs 3-pass chromatic even when hovered
  assert.equal(
    shouldUseChromaticFilter({ tier: "eco", aberration: 0.8, isHovered: true, isPressed: true }),
    false
  );
  // Zero aberration disables 3-pass chromatic
  assert.equal(
    shouldUseChromaticFilter({ tier: "ultra", aberration: 0, isHovered: true, isPressed: true }),
    false
  );
  // Explicit forceChromatic override works in Ultra tier
  assert.equal(
    shouldUseChromaticFilter({ tier: "ultra", aberration: 0.5, isHovered: false, isPressed: false, forceChromatic: true }),
    true
  );
});

test("shouldPauseAmbientMotion pauses on idle, hidden tab, Eco tier, or reduced motion", () => {
  assert.equal(
    shouldPauseAmbientMotion({ isIdle: false, isDocumentHidden: false, isEco: false, reducedMotion: false }),
    false
  );
  assert.equal(
    shouldPauseAmbientMotion({ isIdle: true, isDocumentHidden: false, isEco: false, reducedMotion: false }),
    true
  );
  assert.equal(
    shouldPauseAmbientMotion({ isIdle: false, isDocumentHidden: true, isEco: false, reducedMotion: false }),
    true
  );
  assert.equal(
    shouldPauseAmbientMotion({ isIdle: false, isDocumentHidden: false, isEco: true, reducedMotion: false }),
    true
  );
  assert.equal(
    shouldPauseAmbientMotion({ isIdle: false, isDocumentHidden: false, isEco: false, reducedMotion: true }),
    true
  );
});

test("shouldDisableShardBackdropFilter protects Eco tier, coarse-pointer devices, and high shard bursts", () => {
  assert.equal(
    shouldDisableShardBackdropFilter({ isEco: true, shardCount: 8 }),
    true
  );
  assert.equal(
    shouldDisableShardBackdropFilter({ isEco: false, shardCount: 16, isCoarsePointer: false }),
    false
  );
  assert.equal(
    shouldDisableShardBackdropFilter({ isEco: false, shardCount: 18, isCoarsePointer: true }),
    true
  );
  assert.equal(
    shouldDisableShardBackdropFilter({ isEco: false, shardCount: 28, isCoarsePointer: false }),
    true
  );
});
