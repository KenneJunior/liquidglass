import test from "node:test";
import assert from "node:assert/strict";
import { LruCache } from "../src/core/LruCache.ts";

test("LruCache promotes accessed entries and evicts the least-recently-used key", () => {
  const evicted: Array<[string, number]> = [];
  const cache = new LruCache<string, number>(3, (k, v) => {
    evicted.push([k, v]);
  });

  cache.set("a", 1);
  cache.set("b", 2);
  cache.set("c", 3);

  // Access "a" so "b" becomes the oldest entry
  assert.equal(cache.get("a"), 1);
  assert.equal(cache.get("missing"), undefined);

  // Peek must not promote "b"
  assert.equal(cache.peek("b"), 2);

  cache.set("d", 4);
  assert.equal(cache.size, 3);
  assert.equal(cache.has("b"), false);
  assert.equal(cache.has("a"), true);
  assert.equal(cache.has("c"), true);
  assert.equal(cache.has("d"), true);
  assert.deepEqual(evicted, [["b", 2]]);

  assert.deepEqual(cache.getStats(), {
    size: 3,
    maxEntries: 3,
    hits: 1,
    misses: 1,
    evictions: 1,
  });
});

test("LruCache shrinks on setMaxEntries and invokes eviction callback on clear", () => {
  const evicted: string[] = [];
  const cache = new LruCache<string, string>(5, (k) => evicted.push(k));

  cache.set("k1", "v1");
  cache.set("k2", "v2");
  cache.set("k3", "v3");
  cache.set("k4", "v4");

  assert.equal(cache.setMaxEntries(2), 2);
  assert.equal(cache.size, 2);
  assert.deepEqual(evicted, ["k1", "k2"]);
  assert.equal(cache.getStats().evictions, 2);

  // Updating an existing key refreshes its position without evicting
  cache.set("k3", "v3-updated");
  assert.equal(cache.size, 2);
  assert.equal(cache.get("k3"), "v3-updated");
  assert.equal(cache.getStats().evictions, 2);

  cache.clear();
  assert.equal(cache.size, 0);
  assert.deepEqual(evicted, ["k1", "k2", "k4", "k3"]);

  cache.resetStats();
  assert.deepEqual(cache.getStats(), {
    size: 0,
    maxEntries: 2,
    hits: 0,
    misses: 0,
    evictions: 0,
  });
});
