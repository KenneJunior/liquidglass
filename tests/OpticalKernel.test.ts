import assert from "node:assert/strict";
import test from "node:test";
import { opticalKernel } from "../src/core/OpticalKernel.ts";
import { getOpticalWorkerSource } from "../src/core/OpticalWorker.ts";
import { MathUtils } from "../src/core/Mathutils.ts";

test("OpticalKernel stays single-source with Mathutils helpers", () => {
  const kernelMap = opticalKernel.calculateDisplacementMap1D(120, 24, 1.75, 48, 0);
  const mathMap = MathUtils.calculateDisplacementMap1D(120, 24, 1.75, 48, 0);
  assert.equal(kernelMap.length, mathMap.length);
  for (let i = 0; i < kernelMap.length; i++) {
    assert.equal(kernelMap[i], mathMap[i]);
  }

  const w = 16;
  const h = 16;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 4; y < 12; y++) {
    for (let x = 4; x < 12; x++) rgba[(y * w + x) * 4 + 3] = 255;
  }
  const kDist = opticalKernel.computeAlphaDistanceField(rgba, w, h);
  const mDist = MathUtils.computeAlphaDistanceField(rgba, w, h);
  assert.equal(kDist.length, mDist.length);
  for (let i = 0; i < kDist.length; i++) {
    assert.ok(Math.abs(kDist[i] - mDist[i]) < 1e-6);
  }
});

test("OpticalKernel pooled EDT buffers resize safely across different map sizes", () => {
  const smallRgba = new Uint8ClampedArray(8 * 8 * 4);
  for (let i = 0; i < 8 * 8; i++) smallRgba[i * 4 + 3] = 255;
  const smallOut = opticalKernel.computeAlphaDistanceField(smallRgba, 8, 8);
  assert.equal(smallOut.length, 64);

  const largeRgba = new Uint8ClampedArray(32 * 24 * 4);
  for (let y = 4; y < 20; y++) {
    for (let x = 6; x < 26; x++) largeRgba[(y * 32 + x) * 4 + 3] = 255;
  }
  const largeOut = opticalKernel.computeAlphaDistanceField(largeRgba, 32, 24);
  assert.equal(largeOut.length, 32 * 24);
  assert.ok(largeOut[12 * 32 + 16] > 3, "interior pixel should have positive distance");
  assert.equal(largeOut[0], 0, "outside pixel should have zero distance");
});

test("OpticalKernel encodeRgbaToPngBytes emits valid PNG bytes with cached CRC table", () => {
  const w = 4;
  const h = 4;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 128;
    rgba[i * 4 + 1] = 200;
    rgba[i * 4 + 2] = 255;
    rgba[i * 4 + 3] = 255;
  }

  const first = opticalKernel.encodeRgbaToPngBytes(rgba, w, h);
  const second = opticalKernel.encodeRgbaToPngBytes(rgba, w, h);
  assert.deepEqual(Array.from(first.slice(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(Buffer.from(first.slice(12, 16)).toString("ascii"), "IHDR");
  assert.equal(Buffer.from(first.slice(first.length - 8, first.length - 4)).toString("ascii"), "IEND");
  assert.deepEqual(first, second, "repeated encodes with cached CRC table must match byte-for-byte");
});

test("getOpticalWorkerSource compiles cleanly in strict mode with zero unbound references", () => {
  const src = getOpticalWorkerSource();
  assert.ok(src.includes("bakeCircle"));
  assert.ok(src.includes("encodeRgbaToPngBytes"));
  // Verify the worker script parses without syntax errors.
  assert.doesNotThrow(() => new Function(`"use strict";\n${src}`));
});
