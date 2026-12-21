import test from "node:test";
import assert from "node:assert/strict";
import {
  BACKDROP_CATALOG,
  DEFAULT_BACKDROP_ID,
  getBackdropMeta,
  getNextBackdropId,
  isLightBackdrop,
  normalizePlaygroundBackdropId,
  toCoreBackdropMode,
} from "../src/playground/backdropCatalog.ts";

test("backdrop catalog defaults to studio while preserving classic dark", () => {
  assert.equal(DEFAULT_BACKDROP_ID, "studio");
  const ids = BACKDROP_CATALOG.map((b) => b.id);
  assert.ok(ids.includes("studio"));
  assert.ok(ids.includes("dark"));
  assert.ok(ids.includes("light"));
  assert.ok(ids.includes("text"));
  assert.ok(ids.includes("image"));
  assert.ok(BACKDROP_CATALOG.length >= 10);
  assert.equal(new Set(ids).size, ids.length);
});

test("normalizePlaygroundBackdropId falls back to studio for invalid values", () => {
  assert.equal(normalizePlaygroundBackdropId("dark"), "dark");
  assert.equal(normalizePlaygroundBackdropId("neon"), "neon");
  assert.equal(normalizePlaygroundBackdropId("aurora"), "aurora");
  assert.equal(normalizePlaygroundBackdropId("chrome"), "chrome");
  assert.equal(normalizePlaygroundBackdropId("botanical"), "botanical");
  assert.equal(normalizePlaygroundBackdropId("dune"), "dune");
  assert.equal(normalizePlaygroundBackdropId("nope"), "studio");
  assert.equal(normalizePlaygroundBackdropId(undefined), "studio");
});

test("light scheme and core mode mappings work for a11y & library integration", () => {
  assert.equal(isLightBackdrop("light"), true);
  assert.equal(isLightBackdrop("studio"), false);
  assert.equal(isLightBackdrop("dark"), false);
  assert.equal(isLightBackdrop("dune"), false);
  assert.equal(toCoreBackdropMode("studio"), "dark");
  assert.equal(toCoreBackdropMode("dark"), "dark");
  assert.equal(toCoreBackdropMode("light"), "light");
  assert.equal(toCoreBackdropMode("text"), "text");
  assert.equal(toCoreBackdropMode("neon"), "image");
  assert.equal(getBackdropMeta("studio").label, "Studio");
});

test("getNextBackdropId cycles cleanly through the full catalog", () => {
  let id = DEFAULT_BACKDROP_ID;
  const visited = new Set<string>([id]);
  for (let i = 0; i < BACKDROP_CATALOG.length - 1; i++) {
    id = getNextBackdropId(id);
    visited.add(id);
  }
  assert.equal(visited.size, BACKDROP_CATALOG.length);
  assert.equal(getNextBackdropId(id), DEFAULT_BACKDROP_ID);
});
