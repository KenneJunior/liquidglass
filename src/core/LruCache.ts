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
