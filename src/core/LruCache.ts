/**
 * Tiny, zero-dependency bounded LRU cache with hit/miss/eviction tracking.
 * Used by GlassFilterBuilder to cap retained SVG displacement/specular object URLs.
 */

export interface LruCacheStats {
  size: number;
  maxEntries: number;
  hits: number;
  misses: number;
  evictions: number;
}

export class LruCache<K, V> {
  private readonly entries = new Map<K, V>();
  private _maxEntries: number;
  private readonly _onEvict?: (key: K, value: V) => void;
  private _hits = 0;
  private _misses = 0;
  private _evictions = 0;

  constructor(maxEntries = 48, onEvict?: (key: K, value: V) => void) {
    this._maxEntries = Math.max(1, Math.floor(maxEntries));
    this._onEvict = onEvict;
  }

  get maxEntries(): number {
    return this._maxEntries;
  }

  get size(): number {
    return this.entries.size;
  }

  has(key: K): boolean {
    return this.entries.has(key);
  }

  /**
   * Look up a key and promote it to most-recently-used position.
   */
  get(key: K): V | undefined {
    if (!this.entries.has(key)) {
      this._misses += 1;
      return undefined;
    }
    const value = this.entries.get(key) as V;
    this.entries.delete(key);
    this.entries.set(key, value);
    this._hits += 1;
    return value;
  }

  /**
   * Read without affecting LRU order (useful for stats or inspection).
   */
  peek(key: K): V | undefined {
    return this.entries.get(key);
  }

  /**
   * Insert or update an entry, marking it most-recently-used and evicting
   * least-recently-used entries if size exceeds maxEntries.
   */
  set(key: K, value: V): void {
    if (this.entries.has(key)) {
      this.entries.delete(key);
    }
    this.entries.set(key, value);
    this._evictOverflow();
  }

  /**
   * Remove a specific key without counting it as a capacity eviction.
   */
  delete(key: K): boolean {
    return this.entries.delete(key);
  }

  /**
   * Update the maximum retained entry count and immediately evict oldest overflow.
   */
  setMaxEntries(nextMax: number): number {
    const safeMax = Number.isFinite(nextMax)
      ? Math.max(1, Math.floor(nextMax))
      : this._maxEntries;
    this._maxEntries = safeMax;
    this._evictOverflow();
    return this._maxEntries;
  }

  /**
   * Clear all entries and invoke eviction callback for each removed item.
   */
  clear(): void {
    const snapshot = Array.from(this.entries.entries());
    this.entries.clear();
    if (this._onEvict) {
      for (const [k, v] of snapshot) {
        this._onEvict(k, v);
      }
    }
  }

  getStats(): LruCacheStats {
    return {
      size: this.entries.size,
      maxEntries: this._maxEntries,
      hits: this._hits,
      misses: this._misses,
      evictions: this._evictions,
    };
  }

  resetStats(): void {
    this._hits = 0;
    this._misses = 0;
    this._evictions = 0;
  }

  private _evictOverflow(): void {
    while (this.entries.size > this._maxEntries) {
      const oldest = this.entries.entries().next();
      if (oldest.done) break;
      const [evictedKey, evictedVal] = oldest.value;
      this.entries.delete(evictedKey);
      this._evictions += 1;
      this._onEvict?.(evictedKey, evictedVal);
    }
  }
}

export type OpticalShapeKind = "circle" | "pill" | "card";
export type OpticalTierKind = "eco" | "ultra";

export interface OpticalMapKeyInput {
  tier: OpticalTierKind;
  bakeW: number;
  bakeH: number;
  radius?: number;
  shape: OpticalShapeKind;
  curvature?: number;
  cornerSmoothing?: number;
  refractiveIndex?: number;
  glassThickness?: number;
  bezelWidth?: number;
  maskUrl?: string | null;
}

export interface OpticalMapCacheStats extends LruCacheStats {
  inFlight: number;
  activeRefs: number;
  pendingRevokes: number;
  dedupHits: number;
}

export interface OpticalMapLease<V> {
  key: string;
  value: V;
  release: () => void;
}

export interface OpticalMapCacheOptions<V> {
  maxEntries?: number;
  revokeDelayMs?: number;
  onDispose?: (key: string, value: V) => void;
}

/**
 * Guard verifying a value is a `blob:` object URL before calling `URL.revokeObjectURL`.
 */
export function isBlobObjectUrl(url: unknown): url is string {
  return typeof url === "string" && url.startsWith("blob:");
}

/**
 * Safely revoke a `blob:` object URL, ignoring non-blob strings (`data:`, `https:`, etc.)
 * and environments without `URL.revokeObjectURL`.
 */
export function safeRevokeObjectUrl(url: unknown): boolean {
  if (!isBlobObjectUrl(url)) return false;
  if (typeof URL === "undefined" || typeof URL.revokeObjectURL !== "function") {
    return false;
  }
  URL.revokeObjectURL(url);
  return true;
}

function quantizeNumber(value: number | undefined, step: number, fallback: number): number {
  const safe = value !== undefined && Number.isFinite(value) ? value : fallback;
  if (step <= 0) return safe === 0 ? 0 : safe;
  const inv = Math.round(1 / step);
  const snapped = inv >= 1 && Math.abs(inv * step - 1) < 1e-6
    ? Math.round(safe * inv) / inv
    : Math.round(safe / step) * step;
  return Object.is(snapped, -0) ? 0 : snapped;
}

function defaultCurvatureForShape(shape: OpticalShapeKind): number {
  switch (shape) {
    case "circle":
      return 2.2;
    case "pill":
      return 2.5;
    case "card":
      return 4.0;
  }
}

/**
 * Canonical, collision-free serialization for map-affecting optical parameters only.
 * Excludes CSS-only / live SVG props (blur, saturation, brightness, grain, specularAlpha,
 * refractionScale, aberration, tilt, glow, caustics, reducedMotion).
 */
export function serializeOpticalMapKey(input: OpticalMapKeyInput): string {
  const tier: OpticalTierKind = input.tier === "eco" ? "eco" : "ultra";
  const shape: OpticalShapeKind =
    input.shape === "circle" || input.shape === "pill" ? input.shape : "card";
  const bakeW = Math.max(1, quantizeNumber(input.bakeW, 1, 100));
  const bakeH = Math.max(1, quantizeNumber(input.bakeH, 1, 100));
  const radius = Math.max(0, quantizeNumber(input.radius, 0.5, 0));
  const curvature = Math.max(
    0.1,
    quantizeNumber(input.curvature, 0.05, defaultCurvatureForShape(shape))
  );
  const cornerSmoothing =
    shape === "card"
      ? Math.max(0.5, quantizeNumber(input.cornerSmoothing, 0.1, 2.6))
      : 0;
  const refractiveIndex = Math.max(
    1,
    quantizeNumber(input.refractiveIndex, 0.01, 1.6)
  );
  const glassThickness = Math.max(1, quantizeNumber(input.glassThickness, 1, 120));
  const bezelWidth = Math.max(1, quantizeNumber(input.bezelWidth, 1, 28));
  const maskKey =
    typeof input.maskUrl === "string" && input.maskUrl.trim().length > 0
      ? input.maskUrl.trim()
      : "sdf";

  return JSON.stringify([
    "lg-map-v1",
    tier,
    bakeW,
    bakeH,
    radius,
    shape,
    curvature,
    cornerSmoothing,
    refractiveIndex,
    glassThickness,
    bezelWidth,
    maskKey,
  ]);
}

interface OpticalCacheEntry<V> {
  key: string;
  promise: Promise<V>;
  value?: V;
  hasValue: boolean;
  refCount: number;
  inWarm: boolean;
  retired: boolean;
  disposed: boolean;
  revokeTimer: ReturnType<typeof setTimeout> | null;
}

/**
 * Bounded LRU cache with:
 * - True MRU hit promotion on warm reads
 * - In-flight promise deduplication (and automatic rejection cleanup)
 * - Active lease reference counting separated from the bounded warm pool
 * - Optional deferred revocation timer to protect StrictMode remounts & frame swaps
 * - Idempotent disposal callback so object URLs are never double-revoked or revoked while mounted
 */
export class OpticalMapCache<V> {
  private readonly lru: LruCache<string, OpticalCacheEntry<V>>;
  private readonly inFlight = new Map<string, OpticalCacheEntry<V>>();
  private readonly active = new Map<string, OpticalCacheEntry<V>>();
  private readonly pendingDispose = new Map<string, OpticalCacheEntry<V>>();
  private readonly onDispose?: (key: string, value: V) => void;
  private readonly revokeDelayMs: number;
  private _dedupHits = 0;
  private _manualHits = 0;

  constructor(options: OpticalMapCacheOptions<V> = {}) {
    this.onDispose = options.onDispose;
    this.revokeDelayMs = Math.max(0, options.revokeDelayMs ?? 0);
    this.lru = new LruCache<string, OpticalCacheEntry<V>>(
      options.maxEntries ?? 48,
      (evictedKey, entry) => {
        entry.inWarm = false;
        entry.retired = true;
        if (entry.refCount > 0) {
          return;
        }
        if (this.inFlight.has(evictedKey)) {
          return;
        }
        if (entry.hasValue) {
          this.scheduleDispose(entry);
        }
      }
    );
  }

  get maxEntries(): number {
    return this.lru.maxEntries;
  }

  get size(): number {
    return this.lru.size;
  }

  has(key: string): boolean {
    return this.lru.has(key) || this.active.has(key) || this.pendingDispose.has(key);
  }

  async acquire(key: string, factory: () => Promise<V> | V): Promise<OpticalMapLease<V>> {
    // 1. Warm LRU hit (promotes key to MRU inside LruCache)
    let entry = this.lru.get(key);

    // 2. Active leased entry evicted from warm LRU, or pending deferred revoke
    if (!entry) {
      const pending = this.pendingDispose.get(key);
      if (pending && !pending.disposed) {
        this.cancelPendingDispose(pending);
        entry = pending;
        this._manualHits += 1;
      } else {
        const mounted = this.active.get(key);
        if (mounted && !mounted.disposed) {
          entry = mounted;
          this._manualHits += 1;
        } else {
          const flight = this.inFlight.get(key);
          if (flight && !flight.disposed) {
            entry = flight;
            this._manualHits += 1;
          }
        }
      }
    }

    if (entry) {
      if (this.inFlight.has(key)) {
        this._dedupHits += 1;
      }
      entry.refCount += 1;
      entry.retired = false;
      this.active.set(key, entry);
      if (!entry.inWarm && !entry.disposed) {
        entry.inWarm = true;
        this.lru.set(key, entry);
      }
    } else {
      const created: OpticalCacheEntry<V> = {
        key,
        promise: undefined as unknown as Promise<V>,
        hasValue: false,
        refCount: 1,
        inWarm: true,
        retired: false,
        disposed: false,
        revokeTimer: null,
      };
      entry = created;
      this.inFlight.set(key, created);
      this.active.set(key, created);
      this.lru.set(key, created);

      let rawPromise: Promise<V>;
      try {
        rawPromise = Promise.resolve(factory());
      } catch (err) {
        rawPromise = Promise.reject(err);
      }

      created.promise = rawPromise.then(
        (value) => {
          created.value = value;
          created.hasValue = true;
          if (this.inFlight.get(key) === created) {
            this.inFlight.delete(key);
          }
          if (created.retired && created.refCount === 0 && !created.disposed) {
            this.scheduleDispose(created);
          }
          return value;
        },
        (err) => {
          if (this.inFlight.get(key) === created) {
            this.inFlight.delete(key);
          }
          if (this.active.get(key) === created) {
            this.active.delete(key);
          }
          if (this.lru.peek(key) === created) {
            created.inWarm = false;
            created.retired = true;
            this.lru.delete(key);
          }
          this.cancelPendingDispose(created);
          created.disposed = true;
          created.refCount = 0;
          throw err;
        }
      );
    }

    const leaseEntry = entry;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      if (leaseEntry.refCount > 0) {
        leaseEntry.refCount -= 1;
      }
      if (leaseEntry.refCount === 0) {
        if (this.active.get(key) === leaseEntry) {
          this.active.delete(key);
        }
        if (
          leaseEntry.retired &&
          !leaseEntry.inWarm &&
          !this.inFlight.has(key) &&
          leaseEntry.hasValue &&
          !leaseEntry.disposed
        ) {
          this.scheduleDispose(leaseEntry);
        }
      }
    };

    try {
      const value = await leaseEntry.promise;
      return { key, value, release };
    } catch (err) {
      release();
      throw err;
    }
  }

  /**
   * Release a key without holding a lease handle (mainly for legacy compatibility).
   * Safe no-op if unknown.
   */
  setMaxEntries(nextMax: number): number {
    return this.lru.setMaxEntries(nextMax);
  }

  /**
   * Clear the warm pool. Unreferenced entries are disposed immediately;
   * entries still leased by mounted surfaces stay alive and are disposed when
   * their final lease is released.
   */
  clear(): void {
    this.lru.clear();
    const pendingSnapshot = Array.from(this.pendingDispose.values());
    for (const entry of pendingSnapshot) {
      this.disposeEntry(entry);
    }
  }

  getStats(): LruCacheStats {
    const base = this.lru.getStats();
    return {
      size: base.size,
      maxEntries: base.maxEntries,
      hits: base.hits + this._manualHits,
      misses: base.misses,
      evictions: base.evictions,
    };
  }

  getDetailedStats(): OpticalMapCacheStats {
    const base = this.getStats();
    return {
      ...base,
      inFlight: this.inFlight.size,
      activeRefs: this.active.size,
      pendingRevokes: this.pendingDispose.size,
      dedupHits: this._dedupHits,
    };
  }

  resetStats(): void {
    this.lru.resetStats();
    this._dedupHits = 0;
    this._manualHits = 0;
  }

  private cancelPendingDispose(entry: OpticalCacheEntry<V>): void {
    if (entry.revokeTimer !== null) {
      clearTimeout(entry.revokeTimer);
      entry.revokeTimer = null;
    }
    if (this.pendingDispose.get(entry.key) === entry) {
      this.pendingDispose.delete(entry.key);
    }
  }

  private scheduleDispose(entry: OpticalCacheEntry<V>): void {
    if (entry.disposed || entry.refCount > 0 || !entry.hasValue) return;
    if (this.revokeDelayMs <= 0) {
      this.disposeEntry(entry);
      return;
    }
    this.cancelPendingDispose(entry);
    this.pendingDispose.set(entry.key, entry);
    entry.revokeTimer = setTimeout(() => {
      entry.revokeTimer = null;
      this.disposeEntry(entry);
    }, this.revokeDelayMs);
  }

  private disposeEntry(entry: OpticalCacheEntry<V>): void {
    this.cancelPendingDispose(entry);
    if (entry.disposed || entry.refCount > 0 || !entry.hasValue) return;
    entry.disposed = true;
    this.onDispose?.(entry.key, entry.value as V);
  }
}

