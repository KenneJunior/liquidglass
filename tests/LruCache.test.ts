import test from "node:test";
import assert from "node:assert/strict";
import {
  LruCache,
  OpticalMapCache,
  isBlobObjectUrl,
  safeRevokeObjectUrl,
  serializeOpticalMapKey,
} from "../src/core/LruCache.ts";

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

test("serializeOpticalMapKey quantizes jitter, scopes tiers, and avoids delimiter collisions", () => {
  const base = serializeOpticalMapKey({
    tier: "ultra",
    bakeW: 200.2,
    bakeH: 120.4,
    radius: 16.05,
    shape: "card",
    curvature: 4.01,
    cornerSmoothing: 2.61,
    refractiveIndex: 1.50000000002,
    glassThickness: 120.4,
    bezelWidth: 27.6,
    maskUrl: null,
  });
  const jittered = serializeOpticalMapKey({
    tier: "ultra",
    bakeW: 200,
    bakeH: 120,
    radius: 16.0,
    shape: "card",
    // Defaults match 4.0 / 2.6
    refractiveIndex: 1.5,
    glassThickness: 120,
    bezelWidth: 28,
    maskUrl: "",
  });
  assert.equal(base, jittered);

  // Tier scoping separates Eco and Ultra maps
  const ecoKey = serializeOpticalMapKey({
    tier: "eco",
    bakeW: 200,
    bakeH: 120,
    radius: 16,
    shape: "card",
  });
  assert.notEqual(base, ecoKey);

  // Non-card shapes normalize cornerSmoothing to 0
  const pillA = serializeOpticalMapKey({
    tier: "ultra",
    bakeW: 160,
    bakeH: 48,
    radius: 24,
    shape: "pill",
    cornerSmoothing: 2.0,
  });
  const pillB = serializeOpticalMapKey({
    tier: "ultra",
    bakeW: 160,
    bakeH: 48,
    radius: 24,
    shape: "pill",
    cornerSmoothing: 4.0,
  });
  assert.equal(pillA, pillB);

  // Delimiter collision resistance for masks containing underscores or quotes
  const maskA = serializeOpticalMapKey({
    tier: "ultra",
    bakeW: 100,
    bakeH: 100,
    shape: "card",
    maskUrl: "data:image/svg+xml;utf8,<svg id=\"a_b\"/>",
  });
  const maskB = serializeOpticalMapKey({
    tier: "ultra",
    bakeW: 100,
    bakeH: 100,
    shape: "card",
    maskUrl: "data:image/svg+xml;utf8,<svg id=\"a__b\"/>",
  });
  assert.notEqual(maskA, maskB);
});

test("OpticalMapCache enforces 48-entry cap, hit promotion, and ref-counted safe eviction", async () => {
  const disposed: string[] = [];
  const cache = new OpticalMapCache<string>({
    maxEntries: 48,
    revokeDelayMs: 0,
    onDispose: (key) => {
      disposed.push(key);
    },
  });

  // Mount 48 distinct surfaces
  const leases = [];
  for (let i = 0; i < 48; i++) {
    const key = `k-${i}`;
    leases.push(await cache.acquire(key, async () => `blob:map-${i}`));
  }
  assert.equal(cache.size, 48);

  // Access k-0 so k-1 becomes the least-recently-used key
  const promoted = await cache.acquire("k-0", async () => "should-not-run");
  assert.equal(promoted.value, "blob:map-0");

  // Insert k-48 -> k-1 must be evicted from warm pool, NOT k-0,
  // and NOT disposed yet because leases[1] is still mounted.
  const lease48 = await cache.acquire("k-48", async () => "blob:map-48");
  assert.equal(cache.size, 48);
  assert.equal(cache.getStats().evictions, 1);
  assert.deepEqual(disposed, []);

  // Releasing k-1 twice is idempotent and disposes exactly once
  leases[1].release();
  leases[1].release();
  assert.deepEqual(disposed, ["k-1"]);

  // Release remaining active leases cleanly
  promoted.release();
  lease48.release();
  for (let i = 0; i < leases.length; i++) {
    if (i !== 1) leases[i].release();
  }
  assert.equal(cache.getDetailedStats().activeRefs, 0);
});

test("OpticalMapCache deduplicates concurrent identical requests and recovers from rejections", async () => {
  let calls = 0;
  let releaseBake!: () => void;
  const gate = new Promise<void>((resolve) => {
    releaseBake = resolve;
  });

  const cache = new OpticalMapCache<string>({ maxEntries: 48, revokeDelayMs: 0 });
  const factory = async () => {
    calls += 1;
    await gate;
    return `blob:shared-${calls}`;
  };

  const pending = [
    cache.acquire("same-key", factory),
    cache.acquire("same-key", factory),
    cache.acquire("same-key", factory),
    cache.acquire("same-key", factory),
  ];

  // Factory must execute only once while all 4 requests are in flight
  assert.equal(calls, 1);
  assert.equal(cache.getDetailedStats().inFlight, 1);
  assert.equal(cache.getDetailedStats().dedupHits, 3);

  releaseBake();
  const resolved = await Promise.all(pending);
  assert.equal(new Set(resolved.map((r) => r.value)).size, 1);
  assert.equal(cache.getDetailedStats().inFlight, 0);
  resolved.forEach((r) => r.release());

  // Failed bake must not poison the cache
  let flakyCalls = 0;
  await assert.rejects(() =>
    cache.acquire("flaky", async () => {
      flakyCalls += 1;
      throw new Error("boom");
    })
  );
  assert.equal(cache.has("flaky"), false);

  const recovered = await cache.acquire("flaky", async () => {
    flakyCalls += 1;
    return "blob:recovered";
  });
  assert.equal(flakyCalls, 2);
  assert.equal(recovered.value, "blob:recovered");
  recovered.release();
});

test("OpticalMapCache defers revocation for StrictMode remounts and protects active refs on clear", async () => {
  const disposed: string[] = [];
  const cache = new OpticalMapCache<string>({
    maxEntries: 2,
    revokeDelayMs: 40,
    onDispose: (key) => disposed.push(key),
  });

  const l1 = await cache.acquire("a", async () => "blob:a");
  const l2 = await cache.acquire("b", async () => "blob:b");
  // Evict "a" from warm pool while unmounted after releasing l1
  l1.release();
  const l3 = await cache.acquire("c", async () => "blob:c");
  // Within grace window, "a" has NOT been revoked yet
  assert.deepEqual(disposed, []);
  assert.equal(cache.getDetailedStats().pendingRevokes, 1);

  // Remounting "a" during grace window cancels pending revocation (no re-bake)
  let rebaked = false;
  const l1Remount = await cache.acquire("a", async () => {
    rebaked = true;
    return "blob:a-new";
  });
  assert.equal(rebaked, false);
  assert.equal(l1Remount.value, "blob:a");
  assert.equal(cache.getDetailedStats().pendingRevokes, 0);

  // Wait past grace window to confirm nothing was revoked prematurely
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(disposed, []);

  // clear() must NOT revoke actively leased entries ("a", "c"), only unreferenced ones
  l2.release();
  cache.clear();
  assert.deepEqual(disposed, ["b"]);

  l1Remount.release();
  l3.release();
  await new Promise((r) => setTimeout(r, 65));
  assert.ok(disposed.includes("a"));
  assert.ok(disposed.includes("c"));
});

test("safeRevokeObjectUrl guards non-blob URLs", () => {
  assert.equal(isBlobObjectUrl("blob:https://example.com/123"), true);
  assert.equal(isBlobObjectUrl("data:image/png;base64,abc"), false);
  assert.equal(isBlobObjectUrl("https://example.com/map.png"), false);
  assert.equal(isBlobObjectUrl(""), false);
  assert.equal(isBlobObjectUrl(null), false);

  const revoked: string[] = [];
  const origRevoke = URL.revokeObjectURL;
  URL.revokeObjectURL = (url: string) => {
    revoked.push(url);
  };
  try {
    assert.equal(safeRevokeObjectUrl("data:image/svg+xml;utf8,<svg/>"), false);
    assert.equal(safeRevokeObjectUrl("https://example.com/a.png"), false);
    assert.equal(safeRevokeObjectUrl(""), false);
    assert.equal(safeRevokeObjectUrl(undefined), false);
    assert.equal(safeRevokeObjectUrl("blob:https://example.com/ok"), true);
    assert.deepEqual(revoked, ["blob:https://example.com/ok"]);
  } finally {
    URL.revokeObjectURL = origRevoke;
  }
});
