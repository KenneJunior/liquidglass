/**
 * Shared runtime scheduling & asset utilities for Liquid Glass.
 *
 * Centralizes:
 * - Single shared `requestAnimationFrame` ticker (zero idle wakeups)
 * - Single shared `ResizeObserver` routing callbacks via WeakMap
 * - Single pre-rendered seamless monochrome noise grain texture (replacing per-surface feTurbulence)
 * - Pure DOM-free performance helpers (worker pool sizing, chromatic gating, ambient motion pause logic)
 */

import { isEcoTierActive, isReducedMotionActive } from "./PerformanceUtils.ts";

// ── Pure, DOM-free helpers ──────────────────────────────────────────────────

/**
 * Determine optimal bounded OpticalWorker pool size based on logical CPU cores.
 * Caps at 3 workers to avoid memory churn on high-core desktops while parallelizing
 * simultaneous optical map bakes on laptops and phones.
 */
export function computeOptimalWorkerCount(hardwareConcurrency?: number): number {
  const cores =
    typeof hardwareConcurrency === "number" && Number.isFinite(hardwareConcurrency)
      ? Math.floor(hardwareConcurrency)
      : 2;
  if (cores <= 2) return 1;
  if (cores <= 4) return 2;
  return 3;
}

/**
 * Decide whether a glass surface should run the heavy 3-pass R/G/B `feDisplacementMap`
 * chromatic pipeline. Reserves true 3-pass chromatic splitting for active/hovered/pressed
 * surfaces in Ultra tier so resting cards run a fast 1-pass refraction shader.
 */
export function shouldUseChromaticFilter(params: {
  tier: "eco" | "ultra";
  aberration: number;
  isHovered: boolean;
  isPressed: boolean;
  forceChromatic?: boolean;
}): boolean {
  if (params.tier !== "ultra") return false;
  if (params.aberration <= 0.001) return false;
  return Boolean(params.forceChromatic || params.isHovered || params.isPressed);
}

/**
 * Decide whether continuous ambient wallpaper drift should be paused to save GPU/battery.
 */
export function shouldPauseAmbientMotion(params: {
  isIdle: boolean;
  isDocumentHidden: boolean;
  isEco: boolean;
  reducedMotion: boolean;
}): boolean {
  return (
    params.isIdle ||
    params.isDocumentHidden ||
    params.isEco ||
    params.reducedMotion
  );
}

/**
 * Decide whether ShatterEngine should disable per-shard live `backdrop-filter` readbacks
 * to keep frame rates locked on Eco tier, mobile devices, or high shard counts.
 */
export function shouldDisableShardBackdropFilter(params: {
  isEco: boolean;
  shardCount: number;
  isCoarsePointer?: boolean;
}): boolean {
  if (params.isEco) return true;
  if (params.isCoarsePointer && params.shardCount > 14) return true;
  return params.shardCount > 24;
}

// ── Shared requestAnimationFrame Ticker ─────────────────────────────────────

export type TickerCallback = (now: number) => void;

class SharedRafTicker {
  private callbacks = new Set<TickerCallback>();
  private rafId: number | null = null;

  subscribe(cb: TickerCallback): () => void {
    this.callbacks.add(cb);
    this._ensureRunning();
    return () => {
      this.callbacks.delete(cb);
      if (this.callbacks.size === 0 && this.rafId !== null) {
        if (typeof cancelAnimationFrame === "function") {
          cancelAnimationFrame(this.rafId);
        }
        this.rafId = null;
      }
    };
  }

  get subscriberCount(): number {
    return this.callbacks.size;
  }

  private _ensureRunning(): void {
    if (this.rafId !== null || typeof requestAnimationFrame !== "function") return;
    this.rafId = requestAnimationFrame(this._tick);
  }

  private _tick = (now: number): void => {
    this.rafId = null;
    if (this.callbacks.size === 0) return;

    // Copy snapshot so callbacks can safely unsubscribe mid-frame
    const snapshot = Array.from(this.callbacks);
    for (let i = 0; i < snapshot.length; i++) {
      snapshot[i](now);
    }

    if (this.callbacks.size > 0) {
      this.rafId = requestAnimationFrame(this._tick);
    }
  };
}

export const sharedRafTicker = new SharedRafTicker();

// ── Shared ResizeObserver Router ────────────────────────────────────────────

class SharedResizeObserver {
  private observer: ResizeObserver | null = null;
  private listeners = new WeakMap<Element, Set<() => void>>();
  private pendingTargets = new Set<Element>();
  private flushRafId: number | null = null;

  observe(el: Element, cb: () => void, options?: ResizeObserverOptions): () => void {
    if (typeof ResizeObserver === "undefined") {
      return () => {};
    }
    this._ensureObserver();
    let set = this.listeners.get(el);
    const isNew = !set;
    if (!set) {
      set = new Set();
      this.listeners.set(el, set);
    }
    set.add(cb);

    if (isNew && this.observer) {
      try {
        this.observer.observe(el, options);
      } catch {
        this.observer.observe(el);
      }
    }

    return () => {
      const current = this.listeners.get(el);
      if (!current) return;
      current.delete(cb);
      if (current.size === 0) {
        this.listeners.delete(el);
        this.pendingTargets.delete(el);
        this.observer?.unobserve(el);
      }
    };
  }

  private _flushPending(): void {
    this.flushRafId = null;
    if (this.pendingTargets.size === 0) return;
    const targets = Array.from(this.pendingTargets);
    this.pendingTargets.clear();
    for (let i = 0; i < targets.length; i++) {
      const set = this.listeners.get(targets[i]);
      if (!set) continue;
      set.forEach((cb) => cb());
    }
  }

  private _ensureObserver(): void {
    if (this.observer) return;
    this.observer = new ResizeObserver((entries) => {
      for (let i = 0; i < entries.length; i++) {
        this.pendingTargets.add(entries[i].target);
      }
      if (this.flushRafId === null) {
        if (typeof requestAnimationFrame === "function") {
          this.flushRafId = requestAnimationFrame(() => this._flushPending());
        } else {
          this._flushPending();
        }
      }
    });
  }
}

export const sharedResizeObserver = new SharedResizeObserver();

// ── Shared Seamless Frosted Grain Texture ───────────────────────────────────

let _cachedGrainUrl: string | null = null;

/**
 * Generate (once) and reuse a single seamless 96×96 monochrome noise bitmap URL.
 * Replaces expensive per-surface inline SVG `<feTurbulence numOctaves="2">` backgrounds.
 */
export function getSharedGrainTextureUrl(): string {
  if (_cachedGrainUrl !== null) return _cachedGrainUrl;

  if (typeof document === "undefined") {
    return "";
  }

  try {
    const size = 96;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";

    const img = ctx.createImageData(size, size);
    const data = img.data;
    // Fast deterministic xorshift32 noise for crisp uniform grain
    let seed = 0x6d2b79f5;
    for (let i = 0; i < data.length; i += 4) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      const v = (seed >>> 24) & 0xff;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    _cachedGrainUrl = canvas.toDataURL("image/png");
    return _cachedGrainUrl;
  } catch {
    return "";
  }
}

/**
 * Convenience runtime helper checking whether ambient background drift should pause right now.
 */
export function isAmbientMotionPaused(isIdle: boolean): boolean {
  const isHidden =
    typeof document !== "undefined" ? Boolean(document.hidden) : false;
  return shouldPauseAmbientMotion({
    isIdle,
    isDocumentHidden: isHidden,
    isEco: isEcoTierActive(),
    reducedMotion: isReducedMotionActive(),
  });
}
