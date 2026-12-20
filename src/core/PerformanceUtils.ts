/**
 * PerformanceUtils — Pure, DOM-free performance tier evaluation,
 * reduced-motion override state, and WCAG contrast computation helpers.
 */

import { contrastRatio, parseRgbColor } from "./ComponentUtils.ts";

export type PerformanceMode = "auto" | "eco" | "ultra";
export type ResolvedPerformanceTier = "eco" | "ultra";

export interface PerformanceEvaluatorConfig {
  /** Moving-average FPS below which Auto steps down from ultra -> eco */
  stepDownFps: number;
  /** Sustained duration (ms) below stepDownFps before stepping down */
  stepDownHoldMs: number;
  /** Moving-average FPS above which Auto recovers from eco -> ultra */
  recoverFps: number;
  /** Sustained duration (ms) above recoverFps before recovering */
  recoverHoldMs: number;
  /** Minimum cooldown (ms) between automatic tier transitions */
  cooldownMs: number;
  /** Number of FPS samples retained in the rolling window */
  sampleWindowSize: number;
}

export interface AutoTierEvaluatorState {
  resolvedTier: ResolvedPerformanceTier;
  samples: number[];
  lowSinceMs: number | null;
  highSinceMs: number | null;
  lastSwitchMs: number;
}

export interface PerformanceSnapshot {
  mode: PerformanceMode;
  resolvedTier: ResolvedPerformanceTier;
  fps: number | null;
  reducedMotionOverride: boolean | null;
  reducedMotionActive: boolean;
}

export interface WcagEvaluation {
  /** Numeric contrast ratio rounded to 2 decimal places (1.00 - 21.00) */
  ratio: number;
  /** Passes WCAG 2.1 AA for normal body text (>= 4.5:1) */
  aaNormal: boolean;
  /** Passes WCAG 2.1 AA for large text / bold UI (>= 3.0:1) */
  aaLarge: boolean;
  /** Passes WCAG 2.1 AAA for normal body text (>= 7.0:1) */
  aaaNormal: boolean;
  /** Passes WCAG 2.1 AAA for large text (>= 4.5:1) */
  aaaLarge: boolean;
  /** Highest grade badge: 'AAA' | 'AA' | 'AA Large' | 'Fail' */
  grade: "AAA" | "AA" | "AA Large" | "Fail";
}

export const DEFAULT_PERF_CONFIG: PerformanceEvaluatorConfig = {
  stepDownFps: 34,
  stepDownHoldMs: 2200,
  recoverFps: 52,
  recoverHoldMs: 4000,
  cooldownMs: 3500,
  sampleWindowSize: 12,
};

/**
 * Normalizes persisted or user-supplied performance mode strings.
 */
export function normalizePerformanceMode(raw: unknown): PerformanceMode {
  if (raw === "eco" || raw === "ultra" || raw === "auto") {
    return raw;
  }
  return "auto";
}

/**
 * Initializes hysteresis state for the Auto FPS tier evaluator.
 */
export function createAutoTierState(
  initialTier: ResolvedPerformanceTier = "ultra"
): AutoTierEvaluatorState {
  return {
    resolvedTier: initialTier,
    samples: [],
    lowSinceMs: null,
    highSinceMs: null,
    lastSwitchMs: 0,
  };
}

/**
 * Evaluates a single FPS sample with rolling-window averaging, hold timers,
 * and anti-flapping cooldown to determine if Auto mode should switch tiers.
 */
export function evaluateAutoPerformanceTier(
  state: AutoTierEvaluatorState,
  sampleFps: number,
  nowMs: number,
  config: PerformanceEvaluatorConfig = DEFAULT_PERF_CONFIG
): {
  state: AutoTierEvaluatorState;
  tierChanged: boolean;
  resolvedTier: ResolvedPerformanceTier;
  avgFps: number;
} {
  const clamped = Number.isFinite(sampleFps)
    ? Math.max(1, Math.min(240, sampleFps))
    : 60;
  const maxWin = Math.max(1, config.sampleWindowSize);
  const nextSamples =
    state.samples.length >= maxWin
      ? [...state.samples.slice(state.samples.length - maxWin + 1), clamped]
      : [...state.samples, clamped];

  const sum = nextSamples.reduce((acc, v) => acc + v, 0);
  const avgFps = sum / nextSamples.length;

  let resolvedTier = state.resolvedTier;
  let lowSinceMs = state.lowSinceMs;
  let highSinceMs = state.highSinceMs;
  let lastSwitchMs = state.lastSwitchMs;
  let tierChanged = false;

  const canSwitch =
    lastSwitchMs === 0 || nowMs - lastSwitchMs >= config.cooldownMs;

  if (resolvedTier === "ultra") {
    highSinceMs = null;
    if (avgFps < config.stepDownFps) {
      if (lowSinceMs === null) {
        lowSinceMs = nowMs;
      } else if (canSwitch && nowMs - lowSinceMs >= config.stepDownHoldMs) {
        resolvedTier = "eco";
        tierChanged = true;
        lowSinceMs = null;
        lastSwitchMs = nowMs;
      }
    } else {
      lowSinceMs = null;
    }
  } else {
    lowSinceMs = null;
    if (avgFps >= config.recoverFps) {
      if (highSinceMs === null) {
        highSinceMs = nowMs;
      } else if (canSwitch && nowMs - highSinceMs >= config.recoverHoldMs) {
        resolvedTier = "ultra";
        tierChanged = true;
        highSinceMs = null;
        lastSwitchMs = nowMs;
      }
    } else {
      highSinceMs = null;
    }
  }

  return {
    state: {
      resolvedTier,
      samples: nextSamples,
      lowSinceMs,
      highSinceMs,
      lastSwitchMs,
    },
    tierChanged,
    resolvedTier,
    avgFps,
  };
}

/**
 * Parses a hex, rgb(), or rgba() color string into [r, g, b, a] channels.
 */
export function parseRgbaColor(
  color: string
): [number, number, number, number] | null {
  const s = color.trim();
  const hex8 = s.match(/^#([0-9a-fA-F]{8})$/);
  if (hex8) {
    const v = parseInt(hex8[1], 16);
    return [
      (v >> 24) & 255,
      (v >> 16) & 255,
      (v >> 8) & 255,
      (v & 255) / 255,
    ];
  }
  const rgbaMatch = s.match(
    /^rgba\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$/i
  );
  if (rgbaMatch) {
    return [
      Math.max(0, Math.min(255, Number(rgbaMatch[1]))),
      Math.max(0, Math.min(255, Number(rgbaMatch[2]))),
      Math.max(0, Math.min(255, Number(rgbaMatch[3]))),
      Math.max(0, Math.min(1, Number(rgbaMatch[4]))),
    ];
  }
  const rgb = parseRgbColor(s);
  if (!rgb) return null;
  return [rgb[0], rgb[1], rgb[2], 1];
}

/**
 * Alpha-composites a translucent glass surface tint over an opaque backdrop color.
 * Returns an `rgb(r, g, b)` string ready for WCAG contrast evaluation.
 */
export function compositeOverBackdrop(
  overlayColor: string,
  backdropColor: string,
  overrideAlpha?: number
): string {
  const over = parseRgbaColor(overlayColor) ?? [255, 255, 255, 0.14];
  const base = parseRgbColor(backdropColor) ?? [18, 22, 34];
  const alpha =
    typeof overrideAlpha === "number" && Number.isFinite(overrideAlpha)
      ? Math.max(0, Math.min(1, overrideAlpha))
      : over[3];
  const r = Math.round(over[0] * alpha + base[0] * (1 - alpha));
  const g = Math.round(over[1] * alpha + base[1] * (1 - alpha));
  const b = Math.round(over[2] * alpha + base[2] * (1 - alpha));
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Evaluates WCAG 2.1 contrast thresholds for a foreground/background color pair.
 */
export function evaluateWcagContrast(
  foreground: string,
  background: string
): WcagEvaluation | null {
  const rawRatio = contrastRatio(foreground, background);
  if (rawRatio === null) return null;
  const ratio = Math.round(rawRatio * 100) / 100;
  const aaNormal = rawRatio >= 4.5;
  const aaLarge = rawRatio >= 3.0;
  const aaaNormal = rawRatio >= 7.0;
  const aaaLarge = rawRatio >= 4.5;
  const grade: WcagEvaluation["grade"] = aaaNormal
    ? "AAA"
    : aaNormal
      ? "AA"
      : aaLarge
        ? "AA Large"
        : "Fail";
  return {
    ratio,
    aaNormal,
    aaLarge,
    aaaNormal,
    aaaLarge,
    grade,
  };
}

// ---------------------------------------------------------------------------
// Shared runtime state (safe in Node/SSR and avoids circular imports)
// ---------------------------------------------------------------------------

let _runtimeMode: PerformanceMode = "auto";
let _runtimeResolvedTier: ResolvedPerformanceTier = "ultra";
let _runtimeReducedMotionOverride: boolean | null = null;

export function getRuntimePerformanceMode(): PerformanceMode {
  return _runtimeMode;
}

export function setRuntimePerformanceMode(mode: PerformanceMode): void {
  _runtimeMode = normalizePerformanceMode(mode);
}

export function getRuntimeResolvedTier(): ResolvedPerformanceTier {
  return _runtimeResolvedTier;
}

export function setRuntimeResolvedTier(tier: ResolvedPerformanceTier): void {
  _runtimeResolvedTier = tier === "eco" ? "eco" : "ultra";
}

export function isEcoTierActive(): boolean {
  return _runtimeResolvedTier === "eco";
}

export function getRuntimeReducedMotionOverride(): boolean | null {
  return _runtimeReducedMotionOverride;
}

export function setRuntimeReducedMotionOverride(
  override: boolean | null
): void {
  _runtimeReducedMotionOverride =
    typeof override === "boolean" ? override : null;
}

export function isReducedMotionActive(): boolean {
  if (_runtimeReducedMotionOverride !== null) {
    return _runtimeReducedMotionOverride;
  }
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function"
  ) {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  return false;
}
