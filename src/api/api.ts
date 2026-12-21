/**
 * Liquid Glass public API and instance manager
 *
 * Handles:
 * - Global instance management
 * - Pointer event tracking (mouse/stylus follow)
 * - Device orientation tracking (mobile gyroscope)
 * - Ambient orb rendering
 * - Ripple effects creation
 * - Factory methods for creating surfaces, sliders, and switches
 */

import type {
  BottomSheetOptions,
  ButtonOptions,
  CardOptions,
  CircleOptions,
  DockOptions,
  DropdownMenuOptions,
  ExpandableCardOptions,
  InputOptions,
  KnobOptions,
  LiquidGlassOptions,
  MenuOptions,
  MetaballClusterOptions,
  ModalOptions,
  NavbarOptions,
  NavPillOptions,
  PerformanceMode,
  PerformanceSnapshot,
  PillOptions,
  PopoverMenuOptions,
  ResolvedPerformanceTier,
  RippleOptions,
  SegmentedOptions,
  SelectMenuOptions,
  ShatterOptions,
  SlideConfirmOptions,
  SliderOptions,
  SplitActionOptions,
  SwitchOptions,
  TabsOptions,
  ToastOptions,
  ToolbarOptions,
  TooltipOptions,
} from "../types/Types.ts";
import { LiquidGlassSurface } from "../components/surface.ts";
import { LiquidGlassCircle } from "../components/circle.ts";
import { LiquidGlassPill } from "../components/pill.ts";
import { LiquidGlassCard } from "../components/card.ts";
import { LiquidGlassSlider } from "../components/slider.ts";
import { LiquidGlassSwitch } from "../components/switch.ts";
import { LiquidGlassSegmented } from "../components/segmented.ts";
import { LiquidGlassDock } from "../components/dock.ts";
import { LiquidGlassMenu } from "../components/menu.ts";
import { LiquidGlassInput } from "../components/input.ts";
import { LiquidGlassKnob } from "../components/knob.ts";
import { LiquidGlassButton } from "../components/button.ts";
import { LiquidGlassToast } from "../components/toast.ts";
import { LiquidGlassModal } from "../components/modal.ts";
import { LiquidGlassSplitAction } from "../components/splitAction.ts";
import { LiquidGlassSlideConfirm } from "../components/slideConfirm.ts";
import { LiquidGlassSelectMenu } from "../components/selectMenu.ts";
import { LiquidGlassDropdownMenu } from "../components/dropdownMenu.ts";
import { LiquidGlassPopoverMenu } from "../components/popoverMenu.ts";
import { LiquidGlassExpandableCard } from "../components/expandableCard.ts";
import { LiquidGlassNavPill } from "../components/navPill.ts";
import { LiquidGlassNavbar } from "../components/navbar.ts";
import { LiquidGlassToolbar } from "../components/toolbar.ts";
import { LiquidGlassBottomSheet } from "../components/bottomSheet.ts";
import { LiquidGlassTooltip } from "../components/tooltip.ts";
import { LiquidGlassTabs } from "../components/tabs.ts";
import { sharedFilterBuilder } from "../components/filters.ts";
import type { LruCacheStats } from "../core/LruCache.ts";
import { ShatterEngine } from "../effects/ShatterEngine.ts";
import { LiquidGlassMetaballCluster } from "../effects/MetaballCluster.ts";
import { computeHoverProximityWeight } from "../core/OpticsMath.ts";
import { MathUtils } from "../core/Mathutils.ts";
import {
  detectBackdropEngine,
  getForceFallbackPreview,
  getSimulatedBackdropEngine,
  resolveEffectiveBackdropEngine,
  setForceFallbackPreview as setRuntimeForceFallbackPreview,
  setSimulatedBackdropEngine as setRuntimeSimulatedBackdropEngine,
  type BackdropEngine,
  type SimulatedBackdropEngine,
} from "../core/RefractionFallback.ts";
import {
  createAutoTierState,
  evaluateAutoPerformanceTier,
  getRuntimePerformanceMode,
  getRuntimeReducedMotionOverride,
  getRuntimeResolvedTier,
  isReducedMotionActive as checkReducedMotionActive,
  normalizePerformanceMode,
  setRuntimePerformanceMode,
  setRuntimeReducedMotionOverride,
  setRuntimeResolvedTier,
  type AutoTierEvaluatorState,
} from "../core/PerformanceUtils.ts";
import { Spring } from "../core/Spring.ts";
import {
  createPresetMaskUrl,
  createTypographyMaskUrl,
  type AlphaMaskShapeId,
  type TypographyMaskOptions,
} from "../core/AlphaMaskUtils.ts";

// ─────────────────────────────────────────────────────────────────────────────
// FEATURE OPTION TYPES
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Options for LiquidGlass.addMagneticSnap()
 */
export interface MagneticSnapOptions {
  /**
   * Pixel radius around each snap target within which the element
   * is attracted. Default: 80
   */
  threshold?: number;
  /**
   * Spring stiffness controlling how fast the element snaps.
   * Higher = snappier. Default: 600
   */
  stiffness?: number;
  /**
   * Spring damping. Higher = less overshoot. Default: 28
   */
  damping?: number;
  /**
   * How strongly the element is pulled toward a snap point.
   * 1.0 = full snap to centre, 0.5 = halfway. Default: 1.0
   */
  strength?: number;
  /**
   * Called when the element snaps onto a target, receives the
   * target element it snapped to.
   */
  onSnap?: (target: HTMLElement) => void;
  /**
   * Called when the element releases from a snap target.
   */
  onRelease?: (target: HTMLElement) => void;
}

/** Handle returned by addMagneticSnap() */
export interface MagneticSnapInstance {
  /** Stop all springs and remove event listeners. The element's position resets. */
  destroy(): void;
}

/**
 * Options for LiquidGlass.addGlowPulse()
 */
export interface GlowPulseOptions {
  /**
   * How many seconds for the light source to complete one full orbit
   * of the glass rim. Default: 4
   */
  period?: number;
  /**
   * How far the light source travels from its rest position (60°)
   * in degrees. Default: 60 (so the light sweeps 60°→120°→60°)
   */
  radius?: number;
  /**
   * Peak brightness of the specular highlight at the top of the pulse.
   * 0–1, mapped to feComponentTransfer slope. Default: 0.95
   */
  intensity?: number;
  /**
   * Tint colour applied to the specular highlight as a CSS rgba string.
   * Default: 'rgba(255,255,255,1)' (white)
   */
  color?: string;
  /**
   * If true, the pulse starts paused. Call instance.resume() to begin.
   * Default: false
   */
  paused?: boolean;
}

/** Handle returned by addGlowPulse() */
export interface GlowPulseInstance {
  /** Pause the animation — light source freezes at current angle. */
  pause(): void;
  /** Resume the animation from where it was paused. */
  resume(): void;
  /** Stop animation and restore the original static specular highlight. */
  destroy(): void;
}


/**
 * Main API for the Liquid Glass effects
 *
 * Static factory and event manager for initializing and controlling glass effects.
 * Handles:
 * - Global instance management
 * - Pointer event tracking (mouse/stylus follow)
 * - Device orientation tracking (mobile gyroscope)
 * - Ambient orb rendering
 * - Ripple effects creation
 * - Magnetic snap-to-zone interactions
 * - Animated specular glow pulse
 * - Physics-based glass shatter destruction
 *
 * Usage:
 * ```js
 * LiquidGlass.init('.glass');               // Enable on all .glass elements
 * LiquidGlass.addRipple(el, event);         // Ripple on click
 * LiquidGlass.addMagneticSnap(el, zones);   // Snap to docking zones
 * LiquidGlass.addGlowPulse(el);             // Orbiting specular light
 * LiquidGlass.addShatter(el);              // Shatter into physics shards
 * ```
 */
export class LiquidGlass {
  static instances = new Map<HTMLElement, LiquidGlassSurface>();
  static _glowPulses = new WeakMap<HTMLElement, GlowPulseInstance>();
  static orb: HTMLElement | null = null;
  private static _orbEnabled = false;

  static isTracking = false;
  static isMobileTracking = false;

  static _lx = -9999;
  static _ly = -9999;
  static _raf: number | null = null;

  private static _perfAutoState: AutoTierEvaluatorState = createAutoTierState("ultra");
  private static _perfRaf: number | null = null;
  private static _perfLastSampleTs = 0;
  private static _perfFrameCount = 0;
  private static _perfLastFps: number | null = null;
  private static _perfListeners = new Set<(snap: PerformanceSnapshot) => void>();

  /** Current user-selected performance mode ('auto' | 'eco' | 'ultra'). */
  static getPerformanceMode(): PerformanceMode {
    return getRuntimePerformanceMode();
  }

  /** Current resolved rendering tier ('eco' | 'ultra'). */
  static getResolvedPerformanceTier(): ResolvedPerformanceTier {
    return getRuntimeResolvedTier();
  }

  /** Snapshot of mode, resolved tier, rolling FPS, and reduced-motion status. */
  static getPerformanceSnapshot(): PerformanceSnapshot {
    return {
      mode: getRuntimePerformanceMode(),
      resolvedTier: getRuntimeResolvedTier(),
      fps: this._perfLastFps,
      reducedMotionOverride: getRuntimeReducedMotionOverride(),
      reducedMotionActive: checkReducedMotionActive(),
    };
  }

  /** Subscribe to performance tier / FPS / reduced-motion updates. */
  static subscribePerformance(
    listener: (snapshot: PerformanceSnapshot) => void
  ): () => void {
    this._perfListeners.add(listener);
    listener(this.getPerformanceSnapshot());
    return () => {
      this._perfListeners.delete(listener);
    };
  }

  private static _emitPerformanceChange(): void {
    const snap = this.getPerformanceSnapshot();
    this._perfListeners.forEach((cb) => cb(snap));
  }

  private static _applyTierToAllSurfaces(): void {
    const tier = getRuntimeResolvedTier();
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-lg-tier", tier);
    }
    this.instances.forEach((surface) => {
      surface.setPerformanceTierChanged();
    });
  }

  private static _stopAutoPerfLoop(): void {
    if (this._perfRaf !== null) {
      cancelAnimationFrame(this._perfRaf);
      this._perfRaf = null;
    }
    this._perfLastSampleTs = 0;
    this._perfFrameCount = 0;
  }

  private static _startAutoPerfLoop(): void {
    if (typeof window === "undefined" || this._perfRaf !== null) return;
    this._perfAutoState = createAutoTierState(getRuntimeResolvedTier());
    this._perfLastSampleTs = performance.now();
    this._perfFrameCount = 0;

    const tick = (now: number) => {
      if (getRuntimePerformanceMode() !== "auto") {
        this._perfRaf = null;
        return;
      }
      this._perfFrameCount += 1;
      const dt = now - this._perfLastSampleTs;
      if (dt >= 500) {
        const fps = Math.round((this._perfFrameCount * 1000) / Math.max(dt, 1));
        this._perfLastFps = fps;
        this._perfLastSampleTs = now;
        this._perfFrameCount = 0;

        const res = evaluateAutoPerformanceTier(this._perfAutoState, fps, now);
        this._perfAutoState = res.state;
        if (res.tierChanged) {
          setRuntimeResolvedTier(res.resolvedTier);
          this._applyTierToAllSurfaces();
        }
        this._emitPerformanceChange();
      }
      this._perfRaf = requestAnimationFrame(tick);
    };

    this._perfRaf = requestAnimationFrame(tick);
  }

  /**
   * Switch rendering quality mode between 'auto' (hysteresis FPS detection),
   * 'eco' (GPU-friendly CSS backdrop-filter), and 'ultra' (full SVG refraction).
   */
  static setPerformanceMode(mode: PerformanceMode): PerformanceSnapshot {
    const normalized = normalizePerformanceMode(mode);
    setRuntimePerformanceMode(normalized);

    const prevTier = getRuntimeResolvedTier();
    let nextTier: ResolvedPerformanceTier = prevTier;

    if (normalized === "eco") {
      this._stopAutoPerfLoop();
      nextTier = "eco";
    } else if (normalized === "ultra") {
      this._stopAutoPerfLoop();
      nextTier = "ultra";
    } else {
      // Auto starts optimistic in ultra unless currently stepping from a low sample
      nextTier = "ultra";
      this._perfAutoState = createAutoTierState(nextTier);
      this._startAutoPerfLoop();
    }

    setRuntimeResolvedTier(nextTier);
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-lg-tier", nextTier);
    }
    if (nextTier !== prevTier) {
      this._applyTierToAllSurfaces();
    }
    this._emitPerformanceChange();
    return this.getPerformanceSnapshot();
  }

  /** Returns the runtime reduced-motion simulator override (null = follow OS). */
  static getReducedMotionOverride(): boolean | null {
    return getRuntimeReducedMotionOverride();
  }

  /** Returns true if reduced motion is active via override or OS preference. */
  static isReducedMotionActive(): boolean {
    return checkReducedMotionActive();
  }

  /**
   * Force reduced motion on/off for accessibility testing, or pass `null` to
   * return to the operating system's `prefers-reduced-motion` setting.
   */
  static setReducedMotionOverride(override: boolean | null): boolean {
    setRuntimeReducedMotionOverride(override);
    const active = checkReducedMotionActive();
    if (typeof document !== "undefined") {
      if (override === true) {
        document.documentElement.setAttribute("data-lg-reduced-motion", "true");
      } else if (override === false) {
        document.documentElement.setAttribute("data-lg-reduced-motion", "false");
      } else {
        document.documentElement.removeAttribute("data-lg-reduced-motion");
      }
      document.body?.classList.toggle("lg-reduced-motion", active);
    }
    this.instances.forEach((surface) => {
      surface.refreshLiveVars();
    });
    this._emitPerformanceChange();
    return active;
  }

  /** Detect the active browser backdrop engine ('chromium-svg' | 'webkit-safari' | 'gecko-firefox' | 'css-basic'). */
  static getBackdropEngine(): BackdropEngine {
    return detectBackdropEngine();
  }

  /** Returns the active simulated backdrop engine override (null = auto-detect). */
  static getSimulatedBackdropEngine(): SimulatedBackdropEngine {
    return getSimulatedBackdropEngine();
  }

  /** Returns the effective backdrop engine (simulated override if active, otherwise detected). */
  static getEffectiveBackdropEngine(): BackdropEngine {
    return resolveEffectiveBackdropEngine(detectBackdropEngine());
  }

  /** Simulate a specific browser backdrop engine ('webkit-safari' | 'gecko-firefox' | 'css-basic' | 'chromium-svg' | null). */
  static setSimulatedBackdropEngine(
    engine: SimulatedBackdropEngine
  ): SimulatedBackdropEngine {
    const active = setRuntimeSimulatedBackdropEngine(engine);
    if (typeof document !== "undefined") {
      if (active !== null) {
        document.documentElement.setAttribute("data-lg-simulated-engine", active);
      } else {
        document.documentElement.removeAttribute("data-lg-simulated-engine");
      }
      if (active !== null && active !== "chromium-svg") {
        document.documentElement.setAttribute("data-lg-fallback-preview", "true");
      } else {
        document.documentElement.removeAttribute("data-lg-fallback-preview");
      }
    }
    this.instances.forEach((surface) => {
      surface.setPerformanceTierChanged();
    });
    this._emitPerformanceChange();
    return active;
  }

  /** Returns true when the Firefox/Safari lens-rim refraction fallback preview is forced on. */
  static getForceFallbackPreview(): boolean {
    return getForceFallbackPreview();
  }

  /** Toggle forcing the Firefox/Safari optical lens-rim fallback on Chromium for visual testing. */
  static setForceFallbackPreview(enabled: boolean): boolean {
    const active = setRuntimeForceFallbackPreview(enabled);
    if (typeof document !== "undefined") {
      if (active) {
        document.documentElement.setAttribute("data-lg-fallback-preview", "true");
      } else {
        document.documentElement.removeAttribute("data-lg-fallback-preview");
        document.documentElement.removeAttribute("data-lg-simulated-engine");
      }
    }
    this.instances.forEach((surface) => {
      surface.setPerformanceTierChanged();
    });
    this._emitPerformanceChange();
    return active;
  }

  /**
   * Inject base CSS (animations, etc.) if not already present
   * Called automatically by init()
   */
  static injectBaseStyles() {
    if (document.getElementById("liquid-glass-base-styles")) return;
    const style = document.createElement("style");
    style.id = "liquid-glass-base-styles";
    style.textContent = `
      @keyframes liquid-glass-ripple-anim {
        from { transform: scale(0); opacity: 1; }
        /* slightly overscale so the ripple feels bigger */
        to { transform: scale(1.2); opacity: 0; }
      }
      @property --lg-spot-a {
        syntax: '<number>';
        inherits: false;
        initial-value: 0.28;
      }
      @property --lg-spot-mid-a {
        syntax: '<number>';
        inherits: false;
        initial-value: 0.08;
      }
      @property --lg-rim-a {
        syntax: '<number>';
        inherits: false;
        initial-value: 0.20;
      }
      @property --lg-rim-b {
        syntax: '<number>';
        inherits: false;
        initial-value: 0.09;
      }
      :root {
        --lg-ease-spring: cubic-bezier(0.22, 1.32, 0.36, 1);
      }
      @supports (transition-timing-function: linear(0, 1)) {
        :root {
          --lg-ease-spring: linear(
            0, 0.009, 0.035 2.1%, 0.141 4.4%, 0.723 12.9%, 0.938 16.7%,
            1.017 19%, 1.077 21.8%, 1.096 24.4%, 1.088 27%, 1.031 33.4%,
            0.999 38.6%, 0.985 44%, 0.988 51%, 1.001 64%, 1
          );
        }
      }
      :where([data-lg-surface]) {
        transition:
          width 0.56s var(--lg-ease-spring),
          height 0.56s var(--lg-ease-spring),
          min-width 0.56s var(--lg-ease-spring),
          min-height 0.56s var(--lg-ease-spring),
          max-width 0.56s var(--lg-ease-spring),
          max-height 0.56s var(--lg-ease-spring),
          padding 0.56s var(--lg-ease-spring),
          margin 0.56s var(--lg-ease-spring),
          border-radius 0.56s var(--lg-ease-spring),
          inset 0.56s var(--lg-ease-spring),
          border-color 0.44s var(--lg-ease-spring),
          background-color 0.44s var(--lg-ease-spring),
          filter 0.52s var(--lg-ease-spring);
      }
      :where([data-lg-surface]:not([data-lg-hover-glow="off"]):is(:hover, [data-lg-hovered="true"])) {
        filter: brightness(1.1) saturate(1.14) drop-shadow(0 0 22px rgba(145, 162, 255, 0.44));
      }
      :where([data-lg-surface][data-lg-hover-glow="intense"]:is(:hover, [data-lg-hovered="true"])) {
        filter: brightness(1.18) saturate(1.24) drop-shadow(0 0 38px rgba(145, 162, 255, 0.72));
      }
      :where([data-lg-surface]) > .liquid-glass-inner {
        box-shadow:
          inset 0 1px 1.5px rgba(255, 255, 255, 0.48),
          inset 0 0 0px rgba(165, 180, 252, 0),
          inset 0 -1px 1px rgba(0, 0, 0, 0.14);
        transition:
          border-radius 0.56s var(--lg-ease-spring),
          opacity 0.42s var(--lg-ease-spring),
          box-shadow 0.54s var(--lg-ease-spring),
          filter 0.5s var(--lg-ease-spring),
          transform 0.54s var(--lg-ease-spring),
          --lg-spot-a 0.52s var(--lg-ease-spring),
          --lg-spot-mid-a 0.52s var(--lg-ease-spring),
          --lg-rim-a 0.52s var(--lg-ease-spring),
          --lg-rim-b 0.52s var(--lg-ease-spring);
      }
      :where([data-lg-surface]:not([data-lg-hover-glow="off"]):is(:hover, [data-lg-hovered="true"])) > .liquid-glass-inner {
        --lg-spot-a: 0.6;
        --lg-spot-mid-a: 0.22;
        --lg-rim-a: 0.44;
        --lg-rim-b: 0.22;
        box-shadow:
          inset 0 1px 3px rgba(255, 255, 255, 0.92),
          inset 0 0 32px rgba(165, 180, 252, 0.42),
          inset 0 -1px 2px rgba(255, 255, 255, 0.24);
        filter: brightness(1.26);
      }
      :where([data-lg-surface][data-lg-hover-glow="intense"]:is(:hover, [data-lg-hovered="true"])) > .liquid-glass-inner {
        --lg-spot-a: 0.85;
        --lg-spot-mid-a: 0.36;
        --lg-rim-a: 0.68;
        --lg-rim-b: 0.34;
        box-shadow:
          inset 0 1px 4px rgba(255, 255, 255, 1),
          inset 0 0 46px rgba(165, 180, 252, 0.64),
          inset 0 -1px 3px rgba(255, 255, 255, 0.4);
        filter: brightness(1.42);
      }
      :where([data-lg-surface][data-lg-tier="eco"]) {
        transition:
          border-color 0.28s ease,
          background-color 0.28s ease,
          box-shadow 0.28s ease;
      }
      :where([data-lg-surface][data-lg-tier="eco"]:not([data-lg-hover-glow="off"]):is(:hover, [data-lg-hovered="true"])) {
        filter: brightness(1.06);
      }
      :where([data-lg-surface][data-lg-tier="eco"]) > .liquid-glass-inner {
        box-shadow:
          inset 0 1px 1px rgba(255, 255, 255, 0.36),
          inset 0 -1px 1px rgba(0, 0, 0, 0.12);
      }
      :where([data-lg-surface]):focus-visible {
        outline: 2px solid rgba(255, 255, 255, 0.78);
        outline-offset: 4px;
      }
      html[data-lg-reduced-motion="true"] :where([data-lg-surface]),
      html[data-lg-reduced-motion="true"] :where([data-lg-surface]) > .liquid-glass-inner,
      html[data-lg-reduced-motion="true"] .lg-expandable-card *,
      html[data-lg-reduced-motion="true"] .lg-navpill *,
      html[data-lg-reduced-motion="true"] .lg-navbar-root * {
        transition: none !important;
        animation-duration: 0.01ms !important;
      }
      @media (prefers-reduced-motion: reduce) {
        :where([data-lg-surface]),
        :where([data-lg-surface]) > .liquid-glass-inner,
        .lg-expandable-card *,
        .lg-navpill *,
        .lg-navbar-root * {
          transition-duration: 0.01ms !important;
          animation-duration: 0.01ms !important;
        }
      }
      .lg-expandable-card {
        position: relative;
        overflow: hidden;
        background: rgba(10, 14, 26, calc(0.14 + var(--lg-exp-tint, 0.14) * 1.15));
        border: 1px solid rgba(255, 255, 255, 0.22);
        box-shadow:
          0 20px 44px rgba(0, 0, 0, 0.30),
          inset 0 1px 0 rgba(255, 255, 255, 0.30),
          inset 0 -1px 0 rgba(255, 255, 255, 0.08);
        color: #f8fafc;
        box-sizing: border-box;
        transition: border-color 0.24s ease, box-shadow 0.24s ease;
      }
      .lg-expandable-card:hover {
        border-color: rgba(255, 255, 255, 0.32);
      }
      .lg-expandable-card.is-expanded {
        border-color: color-mix(in srgb, var(--lg-exp-accent, #818cf8) 38%, rgba(255, 255, 255, 0.28));
      }
      .lg-exp-trigger {
        position: relative;
        z-index: 4;
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 18px;
        padding: 20px 22px;
        border: 0;
        background: transparent;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
        border-radius: inherit;
        transition: background-color 0.18s ease;
      }
      .lg-exp-trigger:hover {
        background: rgba(255, 255, 255, 0.04);
      }
      .lg-exp-trigger:focus-visible {
        outline: 2px solid var(--lg-exp-accent, #818cf8);
        outline-offset: -3px;
      }
      .lg-exp-head-main {
        display: flex;
        flex-direction: column;
        gap: 5px;
        min-width: 0;
      }
      .lg-exp-title-row {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      .lg-exp-title {
        font-size: 15.5px;
        font-weight: 600;
        letter-spacing: -0.02em;
        line-height: 1.25;
        text-shadow: 0 1px 2px rgba(0, 0, 0, 0.24);
      }
      .lg-exp-badge {
        font-size: 10px;
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        padding: 2.5px 7px;
        border-radius: 999px;
        background: color-mix(in srgb, var(--lg-exp-accent, #818cf8) 22%, rgba(255, 255, 255, 0.06));
        border: 1px solid color-mix(in srgb, var(--lg-exp-accent, #818cf8) 44%, transparent);
        color: #eef2ff;
        line-height: 1.2;
      }
      .lg-exp-subtitle {
        font-size: 12.5px;
        color: rgba(226, 232, 240, 0.78);
        line-height: 1.4;
      }
      .lg-exp-head-right {
        display: flex;
        align-items: center;
        gap: 14px;
        flex-shrink: 0;
      }
      .lg-exp-summary {
        font-size: 13.5px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.01em;
        text-align: right;
        white-space: nowrap;
        color: rgba(248, 250, 252, 0.94);
      }
      .lg-exp-chevron-wrap {
        width: 30px;
        height: 30px;
        border-radius: 999px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: rgba(255, 255, 255, 0.09);
        border: 1px solid rgba(255, 255, 255, 0.18);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22);
        transition: background-color 0.2s ease, border-color 0.2s ease, transform 0.36s cubic-bezier(0.22, 1.28, 0.36, 1);
      }
      .lg-exp-trigger:hover .lg-exp-chevron-wrap {
        background: rgba(255, 255, 255, 0.15);
        border-color: rgba(255, 255, 255, 0.28);
      }
      .lg-expandable-card.is-expanded .lg-exp-chevron-wrap {
        background: color-mix(in srgb, var(--lg-exp-accent, #818cf8) 28%, rgba(255, 255, 255, 0.08));
        border-color: color-mix(in srgb, var(--lg-exp-accent, #818cf8) 56%, transparent);
      }
      .lg-exp-chevron {
        transition: transform 0.42s cubic-bezier(0.22, 1.28, 0.36, 1);
      }
      .lg-expandable-card.is-expanded .lg-exp-chevron {
        transform: rotate(180deg);
      }
      .lg-exp-pane {
        position: relative;
        z-index: 4;
        overflow: hidden;
        height: 0;
        opacity: 0;
        visibility: hidden;
      }
      .lg-exp-pane-inner {
        padding: 0 22px 22px;
      }
      .lg-exp-body {
        padding-top: 18px;
        border-top: 1px solid rgba(255, 255, 255, 0.14);
        font-size: 13px;
        line-height: 1.5;
      }
      .lg-exp-stagger-item {
        transform-origin: center top;
      }

      /* ── Scroll-Reactive Width-Morphing Bottom Nav Pill ───── */
      .lg-navpill {
        position: absolute;
        left: 0;
        bottom: 0;
        overflow: hidden;
        height: var(--lg-navpill-h, 58px);
        border-radius: 9999px;
        background:
          linear-gradient(180deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.04) 44%, rgba(8, 12, 24, 0.18) 100%),
          rgba(12, 16, 30, calc(0.28 + var(--lg-navpill-tint, 0.14) * 1.15));
        backdrop-filter: blur(18px) saturate(165%) brightness(1.04);
        -webkit-backdrop-filter: blur(18px) saturate(165%) brightness(1.04);
        border: 1px solid rgba(255, 255, 255, 0.30);
        box-shadow:
          0 22px 48px rgba(0, 0, 0, 0.44),
          0 6px 16px rgba(0, 0, 0, 0.24),
          inset 0 1px 0.5px rgba(255, 255, 255, 0.50),
          inset 0 -1px 0 rgba(255, 255, 255, 0.12);
        color: #f8fafc;
        box-sizing: border-box;
        user-select: none;
        -webkit-user-select: none;
        transform-origin: center center;
        will-change: width, transform;
        transition: border-color 0.22s ease, box-shadow 0.22s ease;
      }
      .lg-navpill-rim {
        position: absolute;
        inset: 0;
        border-radius: inherit;
        pointer-events: none;
        z-index: 2;
        background: radial-gradient(
          ellipse 68% 95% at var(--lg-navpill-px, 50%) var(--lg-navpill-py, 22%),
          rgba(255, 255, 255, calc(0.24 + var(--lg-navpill-hg, 0) * 0.22)) 0%,
          rgba(255, 255, 255, 0.05) 48%,
          transparent 78%
        );
        box-shadow:
          inset 1.5px 0 5px rgba(56, 189, 248, var(--lg-navpill-prism, 0.11)),
          inset -1.5px 0 5px rgba(192, 132, 252, var(--lg-navpill-prism, 0.11)),
          inset 0 1px 1px rgba(255, 255, 255, calc(0.34 + var(--lg-navpill-hg, 0) * 0.20));
      }
      .lg-navpill .liquid-glass-inner,
      .lg-navpill .lg-caustic-layer {
        border-radius: inherit;
      }
      .lg-navpill:hover {
        border-color: rgba(255, 255, 255, 0.46);
      }
      .lg-navpill.is-collapsed {
        cursor: pointer;
        border-color: color-mix(in srgb, var(--lg-navpill-accent, #818cf8) 52%, rgba(255, 255, 255, 0.44));
        box-shadow:
          0 20px 42px rgba(0, 0, 0, 0.46),
          0 6px 14px rgba(0, 0, 0, 0.24),
          inset 0 1px 1px rgba(255, 255, 255, 0.56),
          inset 0 -1px 0 rgba(255, 255, 255, 0.14);
      }
      .lg-navpill-items {
        position: absolute;
        left: 50%;
        top: 50%;
        z-index: 4;
        display: flex;
        align-items: center;
        gap: var(--lg-navpill-gap, 4px);
        width: max-content;
        height: calc(100% - 10px);
        transform: translate3d(-50%, -50%, 0);
        transform-origin: center center;
        will-change: transform, opacity;
      }
      .lg-navpill-indicator {
        position: absolute;
        top: 50%;
        left: 0;
        height: 100%;
        border-radius: 9999px;
        pointer-events: none;
        z-index: 0;
        background:
          radial-gradient(ellipse 90% 70% at 50% 8%, rgba(255, 255, 255, 0.36) 0%, transparent 62%),
          color-mix(in srgb, var(--lg-navpill-accent, #818cf8) 38%, rgba(255, 255, 255, 0.18));
        border: 1px solid color-mix(in srgb, var(--lg-navpill-accent, #818cf8) 62%, rgba(255, 255, 255, 0.46));
        box-shadow:
          inset 0 1px 0.5px rgba(255, 255, 255, 0.56),
          inset 0 -1px 0 rgba(255, 255, 255, 0.12),
          0 6px 16px color-mix(in srgb, var(--lg-navpill-accent, #818cf8) 36%, transparent);
        transform-origin: center center;
        will-change: transform, width, opacity;
      }
      .lg-navpill-item {
        position: relative;
        z-index: 1;
        min-width: var(--lg-navpill-item-min-w, 46px);
        height: 100%;
        padding: 0 11px;
        border: 0;
        border-radius: 9999px;
        background: transparent;
        color: rgba(241, 245, 249, 0.78);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        font: 600 12.5px/1 Inter, -apple-system, BlinkMacSystemFont, sans-serif;
        letter-spacing: -0.01em;
        white-space: nowrap;
        cursor: pointer;
        will-change: transform, opacity;
        transition: color 0.18s ease;
      }
      .lg-navpill-item:hover:not(:disabled) {
        color: #ffffff;
      }
      .lg-navpill-item.is-active {
        color: #ffffff;
      }
      .lg-navpill-item:disabled {
        opacity: 0.38;
        cursor: not-allowed;
      }
      .lg-navpill-item:focus-visible,
      .lg-navpill-collapsed-btn:focus-visible {
        outline: 2px solid var(--lg-navpill-accent, #818cf8);
        outline-offset: -2px;
      }
      .lg-navpill-icon,
      .lg-navpill-collapsed-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 20px;
        height: 20px;
        flex-shrink: 0;
        font-size: 16px;
        line-height: 1;
      }
      .lg-navpill-icon svg,
      .lg-navpill-collapsed-icon svg {
        width: 20px;
        height: 20px;
        display: block;
      }
      .lg-navpill-icon i,
      .lg-navpill-collapsed-icon i {
        line-height: 1;
        display: block;
      }
      .lg-navpill-label {
        line-height: 1;
        white-space: nowrap;
      }
      .lg-navpill-collapsed-btn {
        position: absolute;
        left: 50%;
        top: 50%;
        z-index: 5;
        width: var(--lg-navpill-h, 58px);
        height: var(--lg-navpill-h, 58px);
        border: 0;
        border-radius: 9999px;
        background: transparent;
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transform: translate3d(-50%, -50%, 0);
        transform-origin: center center;
        will-change: transform, opacity;
      }
      .lg-navpill-collapsed-btn:active {
        transform: translate3d(-50%, -50%, 0) scale(0.92);
      }

      /* ── Responsive Navbar & Drawer ───────────────────────── */
      .lg-navbar-root {
        position: relative;
        width: 100%;
        box-sizing: border-box;
      }
      .lg-navbar {
        max-width: 100%;
        min-width: 0;
      }
      .lg-navbar-brand {
        min-width: 0;
      }
      .lg-navbar-brand > span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .lg-navbar-actions {
        position: relative;
        z-index: 5;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .lg-navbar-menu-btn {
        display: none;
        align-items: center;
        justify-content: center;
        width: 34px;
        height: 34px;
        padding: 0;
        border-radius: 9999px;
        border: 1px solid rgba(255, 255, 255, 0.24);
        background: rgba(255, 255, 255, 0.12);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28);
        color: #ffffff;
        cursor: pointer;
        flex-shrink: 0;
        transition: background-color 160ms ease, border-color 160ms ease, transform 200ms cubic-bezier(0.22, 1.24, 0.36, 1);
      }
      .lg-navbar-menu-btn:hover {
        background: rgba(255, 255, 255, 0.2);
        border-color: rgba(255, 255, 255, 0.38);
      }
      .lg-navbar-menu-btn:focus-visible {
        outline: 2px solid #818cf8;
        outline-offset: 2px;
      }
      .lg-navbar-root[data-lg-compact="true"] .lg-navbar {
        gap: 8px !important;
        padding: 0 8px 0 13px !important;
      }
      .lg-navbar-root[data-lg-compact="true"] .lg-navbar-links {
        display: none !important;
      }
      .lg-navbar-root[data-lg-compact="true"] .lg-navbar-menu-btn {
        display: inline-flex;
      }
      .lg-navbar-root[data-lg-compact="true"] .lg-navbar-cta {
        padding: 7px 11px !important;
        font-size: 11.5px !important;
      }
      .lg-navbar-root[data-lg-xs="true"] .lg-navbar {
        padding: 0 7px 0 11px !important;
      }
      .lg-navbar-root[data-lg-xs="true"] .lg-navbar-brand {
        font-size: 12.5px !important;
        gap: 7px !important;
      }
      .lg-navbar-drawer {
        position: absolute;
        top: calc(100% + 8px);
        left: 0;
        right: 0;
        z-index: 40;
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 8px;
        border-radius: 18px;
        background: rgba(10, 15, 28, 0.86);
        border: 1px solid rgba(255, 255, 255, 0.2);
        box-shadow:
          0 20px 44px rgba(0, 0, 0, 0.48),
          inset 0 1px 0 rgba(255, 255, 255, 0.22);
        backdrop-filter: blur(22px) saturate(1.65);
        -webkit-backdrop-filter: blur(22px) saturate(1.65);
        transform-origin: top center;
        animation: lgNavDrawerIn 240ms cubic-bezier(0.22, 1.24, 0.36, 1);
      }
      .lg-navbar-drawer[hidden] {
        display: none;
      }
      .lg-navbar-drawer-link {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
        padding: 11px 14px;
        border-radius: 12px;
        border: 1px solid transparent;
        background: transparent;
        color: rgba(226, 232, 240, 0.86);
        font: 500 13px/1.2 'Inter', system-ui, sans-serif;
        text-align: left;
        cursor: pointer;
        transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease;
      }
      .lg-navbar-drawer-link:hover {
        background: rgba(255, 255, 255, 0.08);
        color: #ffffff;
      }
      .lg-navbar-drawer-link.is-active {
        background: rgba(255, 255, 255, 0.16);
        border-color: rgba(255, 255, 255, 0.22);
        color: #ffffff;
        font-weight: 600;
      }
      .lg-navbar-drawer-link.is-active::after {
        content: "";
        width: 6px;
        height: 6px;
        border-radius: 999px;
        background: #a5b4fc;
        box-shadow: 0 0 8px rgba(165, 180, 252, 0.8);
      }
      @keyframes lgNavDrawerIn {
        from {
          opacity: 0;
          transform: translateY(-6px) scale(0.97);
        }
        to {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
      }

      /* ── Responsive Floating Toolbar ──────────────────────── */
      .lg-toolbar {
        max-width: 100%;
        box-sizing: border-box;
      }
      .lg-toolbar-items {
        max-width: 100%;
        overflow-x: auto;
        scrollbar-width: none;
        -ms-overflow-style: none;
        -webkit-overflow-scrolling: touch;
      }
      .lg-toolbar-items::-webkit-scrollbar {
        display: none;
      }
      .lg-toolbar[data-lg-compact="true"] {
        padding: 5px 7px !important;
      }
      .lg-toolbar[data-lg-compact="true"] .lg-toolbar-btn {
        padding: 9px 12px !important;
      }
      .lg-toolbar[data-lg-compact="true"] .lg-toolbar-btn[data-has-icon="true"] .lg-toolbar-label {
        display: none;
      }

      /* ── Bottom Sheet ─────────────────────────────────────── */
      .lg-sheet-root {
        inset: 0;
        z-index: 950;
        pointer-events: none;
        overflow: hidden;
      }
      .lg-sheet-root.is-fixed {
        position: fixed;
      }
      .lg-sheet-root.is-contained {
        position: absolute;
        z-index: 40;
        border-radius: inherit;
      }
      .lg-sheet-root.is-open {
        pointer-events: auto;
      }
      .lg-sheet-scrim {
        position: absolute;
        inset: 0;
        background: rgba(5, 8, 18, var(--lg-sheet-scrim, 0.48));
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        opacity: 0;
        pointer-events: none;
        transition: opacity 120ms linear;
      }
      .lg-sheet-root.is-open .lg-sheet-scrim {
        pointer-events: auto;
      }
      .lg-sheet-panel {
        position: absolute;
        left: 50%;
        bottom: 0;
        width: calc(100% - 16px);
        max-width: 560px;
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
        background: var(--lg-sheet-bg, linear-gradient(
          180deg,
          rgba(255, 255, 255, 0.14) 0%,
          rgba(12, 16, 30, 0.78) 100%
        ));
        border: 1px solid var(--lg-surface-border, rgba(255, 255, 255, 0.22));
        border-bottom: 0;
        box-shadow:
          0 -18px 50px var(--lg-shadow-color, rgba(0, 0, 0, 0.45)),
          inset 0 1px 0 var(--lg-rim-highlight, rgba(255, 255, 255, 0.36));
        color: var(--lg-surface-fg, #f8fafc);
        overflow: hidden;
        will-change: transform;
      }
      .lg-sheet-panel.is-dragging {
        cursor: grabbing;
      }
      .lg-sheet-handle-zone {
        position: relative;
        z-index: 6;
        display: flex;
        justify-content: center;
        padding: 10px 0 4px;
        cursor: grab;
        touch-action: none;
      }
      .lg-sheet-handle {
        width: 40px;
        height: 4px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.36);
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
      }
      .lg-sheet-header {
        position: relative;
        z-index: 6;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        padding: 8px 20px 12px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        touch-action: none;
      }
      .lg-sheet-head-main {
        min-width: 0;
        flex: 1;
      }
      .lg-sheet-title-row {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .lg-sheet-title {
        margin: 0;
        font: 650 15.5px/1.25 'Inter', system-ui, sans-serif;
        color: var(--lg-surface-fg, #f8fafc);
        letter-spacing: -0.015em;
      }
      .lg-sheet-badge {
        padding: 2px 8px;
        border-radius: 999px;
        background: color-mix(in srgb, var(--lg-sheet-accent, #818cf8) 26%, rgba(255, 255, 255, 0.08));
        border: 1px solid color-mix(in srgb, var(--lg-sheet-accent, #818cf8) 44%, transparent);
        color: #e0e7ff;
        font: 600 10px/1.2 'JetBrains Mono', monospace;
        letter-spacing: 0.02em;
      }
      .lg-sheet-subtitle {
        margin: 4px 0 0;
        font: 400 12.5px/1.4 'Inter', system-ui, sans-serif;
        color: var(--lg-surface-muted, rgba(226, 232, 240, 0.72));
      }
      .lg-sheet-close {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.18);
        background: rgba(255, 255, 255, 0.08);
        color: rgba(248, 250, 252, 0.86);
        cursor: pointer;
        flex-shrink: 0;
        touch-action: manipulation;
        -webkit-tap-highlight-color: transparent;
        transition: background-color 150ms ease, transform 160ms ease;
      }
      .lg-sheet-close:hover {
        background: rgba(255, 255, 255, 0.18);
      }
      .lg-sheet-close:focus-visible {
        outline: 2px solid var(--lg-sheet-accent, #818cf8);
        outline-offset: 2px;
      }
      .lg-sheet-body {
        position: relative;
        z-index: 6;
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 16px 20px;
        font: 400 13px/1.55 'Inter', system-ui, sans-serif;
        color: rgba(226, 232, 240, 0.88);
      }
      .lg-sheet-footer {
        position: relative;
        z-index: 6;
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        padding: 12px 20px max(16px, env(safe-area-inset-bottom, 0px));
        border-top: 1px solid var(--lg-surface-border, rgba(255, 255, 255, 0.1));
        background: color-mix(in srgb, var(--lg-sheet-bg, rgba(8, 12, 24, 0.24)) 72%, transparent);
      }
      .lg-sheet-footer[hidden] {
        display: none;
      }

      /* ── Tooltip ──────────────────────────────────────────── */
      .lg-tooltip-trigger {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 8px 14px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.2);
        background: rgba(255, 255, 255, 0.08);
        color: #f8fafc;
        font: 550 12.5px/1.2 'Inter', system-ui, sans-serif;
        cursor: pointer;
        touch-action: manipulation;
        -webkit-tap-highlight-color: transparent;
        transition: background-color 150ms ease, border-color 150ms ease, transform 180ms ease;
      }
      .lg-tooltip-trigger:hover {
        background: rgba(255, 255, 255, 0.14);
        border-color: rgba(255, 255, 255, 0.34);
      }
      .lg-tooltip-trigger:focus-visible {
        outline: 2px solid #818cf8;
        outline-offset: 2px;
      }
      .lg-tooltip {
        z-index: 1050;
        box-sizing: border-box;
        overflow: visible;
        pointer-events: none;
        opacity: 0;
        visibility: hidden;
        transform-origin: center;
        transform: translate3d(0, 4px, 0) scale(0.95);
        transition:
          opacity var(--lg-tip-duration, 220ms) ease,
          transform var(--lg-tip-duration, 220ms) var(--lg-tip-ease, cubic-bezier(0.22, 1.12, 0.36, 1)),
          visibility 0ms linear var(--lg-tip-duration, 220ms);
      }
      .lg-tooltip-surface {
        position: relative;
        box-sizing: border-box;
        padding: 8px 11px;
        border-radius: 12px;
        background: var(--lg-tooltip-bg, rgba(10, 15, 28, 0.84));
        border: 1px solid var(--lg-surface-border, rgba(255, 255, 255, 0.22));
        box-shadow:
          0 16px 38px var(--lg-shadow-color, rgba(0, 0, 0, 0.45)),
          inset 0 1px 0 var(--lg-rim-highlight, rgba(255, 255, 255, 0.28));
        color: var(--lg-surface-fg, #f8fafc);
        overflow: hidden;
      }
      .lg-tooltip.is-fixed {
        position: fixed;
      }
      .lg-tooltip.is-contained {
        position: absolute;
        z-index: 60;
      }
      .lg-tooltip[data-placement="bottom"] {
        transform: translate3d(0, -4px, 0) scale(0.95);
      }
      .lg-tooltip[data-placement="left"] {
        transform: translate3d(4px, 0, 0) scale(0.95);
      }
      .lg-tooltip[data-placement="right"] {
        transform: translate3d(-4px, 0, 0) scale(0.95);
      }
      .lg-tooltip.is-visible {
        opacity: 1;
        visibility: visible;
        pointer-events: auto;
        transform: translate3d(0, 0, 0) scale(1);
        transition:
          opacity var(--lg-tip-duration, 220ms) ease,
          transform var(--lg-tip-duration, 220ms) var(--lg-tip-ease, cubic-bezier(0.22, 1.12, 0.36, 1)),
          visibility 0ms linear 0ms;
      }
      .lg-tooltip-inner {
        position: relative;
        z-index: 6;
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .lg-tooltip-copy {
        min-width: 0;
      }
      .lg-tooltip-title {
        font: 650 11.5px/1.25 'Inter', system-ui, sans-serif;
        color: var(--lg-surface-fg, #ffffff);
        margin-bottom: 2px;
      }
      .lg-tooltip-body {
        font: 450 11.5px/1.38 'Inter', system-ui, sans-serif;
        color: var(--lg-surface-muted, rgba(226, 232, 240, 0.86));
      }
      .lg-tooltip-shortcut {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 2px 6px;
        border-radius: 6px;
        background: rgba(255, 255, 255, 0.12);
        border: 1px solid var(--lg-surface-border, rgba(255, 255, 255, 0.18));
        font: 600 10px/1.2 'JetBrains Mono', monospace;
        color: var(--lg-surface-fg, #e0e7ff);
        white-space: nowrap;
        flex-shrink: 0;
      }
      .lg-tooltip-arrow {
        position: absolute;
        width: 9px;
        height: 9px;
        background: var(--lg-tooltip-bg, rgba(12, 18, 34, 0.96));
        border: 1px solid var(--lg-surface-border, rgba(255, 255, 255, 0.24));
        transform: rotate(45deg);
        z-index: 0;
      }
      .lg-tooltip[data-placement="top"] .lg-tooltip-arrow {
        left: calc(var(--lg-tip-arrow, 50%) - 4.5px);
        bottom: -4px;
        border-top: 0;
        border-left: 0;
      }
      .lg-tooltip[data-placement="bottom"] .lg-tooltip-arrow {
        left: calc(var(--lg-tip-arrow, 50%) - 4.5px);
        top: -4px;
        border-bottom: 0;
        border-right: 0;
      }
      .lg-tooltip[data-placement="left"] .lg-tooltip-arrow {
        top: calc(var(--lg-tip-arrow, 50%) - 4.5px);
        right: -4px;
        border-bottom: 0;
        border-left: 0;
      }
      .lg-tooltip[data-placement="right"] .lg-tooltip-arrow {
        top: calc(var(--lg-tip-arrow, 50%) - 4.5px);
        left: -4px;
        border-top: 0;
        border-right: 0;
      }

      /* ── Tabs ─────────────────────────────────────────────── */
      .lg-tabs {
        display: flex;
        flex-direction: column;
        gap: 14px;
        width: 100%;
        min-width: 0;
      }
      .lg-tabs-bar {
        position: relative;
        display: inline-flex;
        align-self: flex-start;
        max-width: 100%;
        box-sizing: border-box;
        padding: 4px;
        border-radius: 999px;
        background: var(--lg-shell-bg, rgba(10, 15, 28, 0.5));
        border: 1px solid var(--lg-surface-border, rgba(255, 255, 255, 0.18));
        box-shadow:
          0 12px 30px var(--lg-shadow-color, rgba(0, 0, 0, 0.3)),
          inset 0 1px 0 var(--lg-rim-highlight, rgba(255, 255, 255, 0.24));
        overflow: hidden;
      }
      .lg-tabs.is-fitted .lg-tabs-bar {
        display: flex;
        align-self: stretch;
        width: 100%;
      }
      .lg-tabs.is-underline .lg-tabs-bar {
        border-radius: 14px;
        padding: 4px 6px 0;
        background: color-mix(in srgb, var(--lg-shell-bg, rgba(10, 15, 28, 0.34)) 82%, transparent);
        border-bottom: 1px solid var(--lg-surface-border, rgba(255, 255, 255, 0.14));
      }
      .lg-tabs-list {
        position: relative;
        z-index: 6;
        display: inline-flex;
        align-items: center;
        gap: 3px;
        max-width: 100%;
        overflow-x: auto;
        -webkit-overflow-scrolling: touch;
        scrollbar-width: none;
        -ms-overflow-style: none;
      }
      .lg-tabs-list::-webkit-scrollbar {
        display: none;
      }
      .lg-tabs.is-fitted .lg-tabs-list {
        display: flex;
        width: 100%;
      }
      .lg-tabs-indicator {
        position: absolute;
        left: 0;
        pointer-events: none;
        z-index: 1;
        will-change: transform, width;
      }
      .lg-tabs.is-pill .lg-tabs-indicator {
        top: 0;
        bottom: 0;
        border-radius: 999px;
        background: color-mix(in srgb, var(--lg-tabs-accent, #818cf8) 38%, rgba(255, 255, 255, 0.16));
        border: 1px solid var(--lg-surface-border, rgba(255, 255, 255, 0.28));
        box-shadow:
          inset 0 1px 0 var(--lg-rim-highlight, rgba(255, 255, 255, 0.38)),
          0 4px 14px var(--lg-shadow-color, rgba(0, 0, 0, 0.24));
      }
      .lg-tabs.is-underline .lg-tabs-indicator {
        bottom: 0;
        height: 2.5px;
        border-radius: 999px;
        background: var(--lg-tabs-accent, #818cf8);
        box-shadow: 0 0 12px color-mix(in srgb, var(--lg-tabs-accent, #818cf8) 72%, transparent);
      }
      .lg-tab-btn {
        position: relative;
        z-index: 2;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        padding: 8px 15px;
        border: 0;
        border-radius: 999px;
        background: transparent;
        color: var(--lg-surface-muted, rgba(226, 232, 240, 0.72));
        font: 600 12.5px/1.15 'Inter', system-ui, sans-serif;
        white-space: nowrap;
        flex-shrink: 0;
        cursor: pointer;
        touch-action: manipulation;
        -webkit-tap-highlight-color: transparent;
        transition: color 160ms ease, opacity 160ms ease;
      }
      .lg-tabs.is-fitted .lg-tab-btn {
        flex: 1 1 0;
      }
      .lg-tabs.is-underline .lg-tab-btn {
        border-radius: 10px 10px 0 0;
        padding: 9px 14px 11px;
      }
      .lg-tab-btn:hover:not(:disabled) {
        color: rgba(248, 250, 252, 0.94);
      }
      .lg-tab-btn.is-active {
        color: #ffffff;
      }
      .lg-tab-btn:disabled {
        opacity: 0.38;
        cursor: not-allowed;
      }
      .lg-tab-btn:focus-visible {
        outline: 2px solid var(--lg-tabs-accent, #818cf8);
        outline-offset: 2px;
      }
      .lg-tab-icon {
        display: inline-flex;
        align-items: center;
        font-size: 12px;
      }
      .lg-tab-badge {
        padding: 1.5px 6px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.12);
        font: 600 10px/1.15 'JetBrains Mono', monospace;
        color: #e0e7ff;
      }
      .lg-tab-btn.is-active .lg-tab-badge {
        background: color-mix(in srgb, var(--lg-tabs-accent, #818cf8) 38%, rgba(255, 255, 255, 0.18));
      }
      .lg-tabs-panels {
        width: 100%;
        min-width: 0;
      }
      .lg-tab-panel {
        padding: 16px 18px;
        border-radius: 16px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(12, 16, 28, 0.38);
        color: rgba(226, 232, 240, 0.9);
        font: 400 13px/1.55 'Inter', system-ui, sans-serif;
      }
      .lg-tab-panel[hidden] {
        display: none;
      }
      .lg-tab-panel.is-entering {
        animation: lgTabPanelIn var(--lg-tabs-duration, 240ms) var(--lg-tabs-ease, cubic-bezier(0.22, 1.12, 0.36, 1));
      }
      @keyframes lgTabPanelIn {
        from {
          opacity: 0;
          transform: translate3d(var(--lg-tab-shift, 14px), 0, 0);
        }
        to {
          opacity: 1;
          transform: translate3d(0, 0, 0);
        }
      }
      html[data-lg-reduced-motion="true"] .lg-tooltip,
      html[data-lg-reduced-motion="true"] .lg-tooltip.is-visible,
      html[data-lg-reduced-motion="true"] .lg-tab-panel.is-entering,
      html[data-lg-reduced-motion="true"] .lg-slider-track *,
      html[data-lg-reduced-motion="true"] .lg-slider-label,
      html[data-lg-reduced-motion="true"] .lg-switch-track *,
      html[data-lg-reduced-motion="true"] .lg-knob-stage *,
      html[data-lg-reduced-motion="true"] .lg-seg-btn,
      html[data-lg-reduced-motion="true"] .lg-pop-close,
      html[data-lg-reduced-motion="true"] .lg-pop-row,
      html[data-lg-reduced-motion="true"] .lg-pop-switch {
        transition: none !important;
        animation: none !important;
      }
      html[data-lg-reduced-motion="true"] .lg-slide-shimmer {
        animation: none !important;
        background: none !important;
      }
      @media (prefers-reduced-motion: reduce) {
        .lg-tooltip,
        .lg-tooltip.is-visible,
        .lg-tab-panel.is-entering {
          transition: none;
          animation: none;
        }
      }
    `;
    document.head.appendChild(style);
  }

  /**
   * Initialize glass effects on matching elements
   *
   * @param selector CSS selector for elements to enhance
   * @param options Configuration options (merged with CSS variables)
   *
   * @example
   * LiquidGlass.init('.glass-button', {
   *   refractiveIndex: 1.8,
   *   maxTilt: 12,
   *   enableOrb: true
   * });
   *
   */
  static init(selector: string | HTMLElement, options?: LiquidGlassOptions): void;
  static init(selectors: Array<string | HTMLElement>, options?: LiquidGlassOptions): void;
  static init(
    selectorOrSelectors: string | HTMLElement | Array<string | HTMLElement>,
    options: LiquidGlassOptions = {}
  ): void {
    this.initSurfaceWithCtor(selectorOrSelectors, options, LiquidGlassSurface);
  }

  /**
   * Initialize precision circular dome-lens glass on matching elements
   */
  static initCircle(selector: string | HTMLElement, options?: CircleOptions): void;
  static initCircle(selectors: Array<string | HTMLElement>, options?: CircleOptions): void;
  static initCircle(
    selectorOrSelectors: string | HTMLElement | Array<string | HTMLElement>,
    options: CircleOptions = {}
  ): void {
    this.initSurfaceWithCtor(selectorOrSelectors, options, LiquidGlassCircle);
  }

  /**
   * Initialize precision stadium/capsule pill glass on matching elements
   */
  static initPill(selector: string | HTMLElement, options?: PillOptions): void;
  static initPill(selectors: Array<string | HTMLElement>, options?: PillOptions): void;
  static initPill(
    selectorOrSelectors: string | HTMLElement | Array<string | HTMLElement>,
    options: PillOptions = {}
  ): void {
    this.initSurfaceWithCtor(selectorOrSelectors, options, LiquidGlassPill);
  }

  /**
   * Initialize precision architectural rounded-rect / squircle card glass on matching elements
   */
  static initCard(selector: string | HTMLElement, options?: CardOptions): void;
  static initCard(selectors: Array<string | HTMLElement>, options?: CardOptions): void;
  static initCard(
    selectorOrSelectors: string | HTMLElement | Array<string | HTMLElement>,
    options: CardOptions = {}
  ): void {
    this.initSurfaceWithCtor(selectorOrSelectors, options, LiquidGlassCard);
  }

  private static initSurfaceWithCtor<
    TOpts extends LiquidGlassOptions,
    TSurface extends LiquidGlassSurface
  >(
    selectorOrSelectors: string | HTMLElement | Array<string | HTMLElement>,
    options: TOpts,
    SurfaceCtor: new (el: HTMLElement, opts: TOpts) => TSurface
  ): void {
    if (Array.isArray(selectorOrSelectors)) {
      selectorOrSelectors.forEach((sel) =>
        this.initSurfaceWithCtor(sel, options, SurfaceCtor)
      );
      return;
    }

    const targets: HTMLElement[] =
      typeof selectorOrSelectors === "string"
        ? Array.from(document.querySelectorAll<HTMLElement>(selectorOrSelectors))
        : selectorOrSelectors
          ? [selectorOrSelectors]
          : [];

    this.injectBaseStyles();
    targets.forEach((el) => {
      const existing = this.instances.get(el);
      if (existing) {
        if (existing.constructor === SurfaceCtor) {
          existing.updateOptions(options);
        } else {
          const placeholder = existing.releaseForReplacement();
          const next = new SurfaceCtor(el, options);
          if (placeholder) next.adoptPlaceholderFilter(placeholder);
          this.instances.set(el, next);
        }
      } else {
        const next = new SurfaceCtor(el, options);
        this.instances.set(el, next);
      }
    });

    this.setOrbEnabled(options.enableOrb === true, options.orbColor);

    // Set up pointer tracking only once globally
    if (!this.isTracking) {
      this.bindEvents();
      this.isTracking = true;
    }

    // Set up mobile device orientation tracking (only once)
    if (options.enableMobileSupport !== false && !this.isMobileTracking) {
      this.enableMobileSupport();
      this.isMobileTracking = true;
    }
  }

  /**
   * Destroy initialized glass surfaces (all instances, a selector, or an HTMLElement)
   */
  static destroy(target?: string | HTMLElement): void {
    if (target) {
      const els =
        typeof target === "string"
          ? Array.from(document.querySelectorAll<HTMLElement>(target))
          : [target];
      els.forEach((el) => {
        const surface = this.instances.get(el);
        if (surface) {
          surface.destroy();
          this.instances.delete(el);
        }
      });
      return;
    }

    this.instances.forEach((surface) => surface.destroy());
    this.instances.clear();
    if (this.orb) {
      this.orb.remove();
      this.orb = null;
    }
  }

  /**
   * Refresh dynamic CSS variable and optical parameters across active surfaces
   * in place without destroying or re-baking unchanged displacement maps.
   */
  static refreshLive(selector?: string): void {
    if (selector) {
      document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
        if (!el.isConnected) return;
        this.instances.get(el)?.refreshLiveVars();
      });
      return;
    }
    this.instances.forEach((surface, el) => {
      if (!el.isConnected) return;
      surface.refreshLiveVars();
    });
  }

  /**
   * Clear the shared optical map cache and release object URLs
   */
  static clearFilterCache(): void {
    sharedFilterBuilder.clearCache();
  }

  /**
   * Configure the bounded LRU optical map cache limit (default: 48).
   */
  static setFilterCacheLimit(maxEntries: number): number {
    return sharedFilterBuilder.setMaxCacheEntries(maxEntries);
  }

  /**
   * Inspect live bounded LRU optical map cache occupancy, hits, misses, and evictions.
   */
  static getFilterCacheStats(): LruCacheStats {
    return sharedFilterBuilder.getCacheStats();
  }

  /**
   * Enable or disable the ambient pointer orb globally without re-initializing surfaces.
   */
  static setOrbEnabled(enabled: boolean, orbColor?: string): void {
    this._orbEnabled = enabled;
    if (!enabled) {
      if (this.orb) {
        this.orb.remove();
        this.orb = null;
      }
      return;
    }

    if (!this.orb) {
      this.createOrb(orbColor);
    } else {
      this.orb.style.display = "";
      if (orbColor) {
        this.orb.style.background = `radial-gradient(circle, ${orbColor} 0%, transparent 70%)`;
      }
    }

    if (this.orb && this._lx >= 0 && this._ly >= 0) {
      this.orb.style.left = this._lx + "px";
      this.orb.style.top = this._ly + "px";
      this.orb.style.opacity = "1";
    }
  }

  /**
   * Create the ambient orb element
   * Follows the mouse cursor with a soft luminous radial glow
   * @param color Optional CSS color string. Uses a soft indigo glow when omitted.
   */
  static createOrb(color?: string) {
    const o = document.createElement("div");
    o.setAttribute("aria-hidden", "true");
    const background = color
      ? `radial-gradient(circle, ${color} 0%, transparent 70%)`
      : "radial-gradient(circle, rgba(165, 180, 252, 0.42) 0%, rgba(129, 140, 248, 0.2) 36%, transparent 72%)";
    Object.assign(o.style, {
      position: "fixed",
      width: "420px",
      height: "420px",
      borderRadius: "50%",
      background,
      mixBlendMode: "screen",
      pointerEvents: "none",
      zIndex: "0",
      transform: "translate(-50%,-50%)",
      transition: "opacity .35s ease",
      opacity: "0",
      willChange: "left,top,opacity",
    });
    document.body.appendChild(o);
    this.orb = o;
  }

  /**
   * Bind global pointer move and leave events
   * Updates all glass surfaces based on pointer position (mouse, pen, and touch)
   */
  static bindEvents() {
    const updateSurfaces = () => {
      this.instances.forEach((surface, el) => {
        if (!el.isConnected) {
          surface.destroy();
          this.instances.delete(el);
          return;
        }
        if (!surface.wantsPointerTracking()) {
          return;
        }
        const rect = el.getBoundingClientRect();
        const M = 100; // detection margin in pixels
        const dxOutside = Math.max(rect.left - this._lx, this._lx - rect.right, 0);
        const dyOutside = Math.max(rect.top - this._ly, this._ly - rect.bottom, 0);
        const proximity = computeHoverProximityWeight(dxOutside, dyOutside, M);

        if (proximity > 0.001) {
          // Normalize coordinates to -1..1 range relative to element center,
          // eased smoothly across the outer proximity halo so entry never snaps
          const nx =
            MathUtils.clamp(
              (this._lx - (rect.left + rect.width / 2)) / (rect.width / 2),
              -1,
              1
            ) * proximity;
          const ny =
            MathUtils.clamp(
              (this._ly - (rect.top + rect.height / 2)) / (rect.height / 2),
              -1,
              1
            ) * proximity;
          surface.aim(nx, ny);
        } else {
          surface.rest();
        }
      });
    };

    const handlePointer = (e: PointerEvent) => {
      this._lx = e.clientX;
      this._ly = e.clientY;

      if (this._orbEnabled && this.orb && e.pointerType !== "touch") {
        this.orb.style.left = this._lx + "px";
        this.orb.style.top = this._ly + "px";
        this.orb.style.opacity = "1";
      }

      let anyTracking = false;
      this.instances.forEach((surface, el) => {
        if (el.isConnected && surface.wantsPointerTracking()) {
          anyTracking = true;
        }
      });
      if (!anyTracking) return;

      // Throttle updates with requestAnimationFrame
      if (!this._raf) {
        this._raf = requestAnimationFrame(() => {
          this._raf = null;
          updateSurfaces();
        });
      }
    };

    document.addEventListener("pointerdown", (e: PointerEvent) => {
      if (e.pointerType === "touch") handlePointer(e);
    });
    document.addEventListener("pointermove", handlePointer);

    const restAll = () => {
      if (this._orbEnabled && this.orb) this.orb.style.opacity = "0";
      this.instances.forEach((s) => {
        if (s.wantsPointerTracking()) s.rest();
      });
    };

    document.addEventListener("pointerup", (e: PointerEvent) => {
      if (e.pointerType === "touch") restAll();
    });
    document.addEventListener("pointercancel", (e: PointerEvent) => {
      if (e.pointerType === "touch") restAll();
    });
    document.addEventListener("pointerleave", restAll);
  }

  /**
   * Enable mobile device orientation support (gyroscope)
   * Supports both standard browsers and iOS 13+ permission prompts.
   */
  static enableMobileSupport() {
    const attachListener = () => {
      window.addEventListener(
        "deviceorientation",
        (e: DeviceOrientationEvent) => {
          if (e.gamma === null || e.beta === null) return;
          const nx = MathUtils.clamp(e.gamma / 45, -1, 1);
          const ny = MathUtils.clamp(e.beta / 45, -1, 1);

          if (!this._raf) {
            this._raf = requestAnimationFrame(() => {
              this._raf = null;
              this.instances.forEach((surface) => surface.aim(nx, ny));
            });
          }
        }
      );
    };

    const devOrient = DeviceOrientationEvent as typeof DeviceOrientationEvent & {
      requestPermission?: () => Promise<"granted" | "denied">;
    };

    if (typeof devOrient?.requestPermission === "function") {
      const requestOnGesture = () => {
        devOrient
          .requestPermission!()
          .then((state) => {
            if (state === "granted") attachListener();
          })
          .catch(() => {});
      };
      window.addEventListener("pointerdown", requestOnGesture, { once: true });
    } else {
      attachListener();
    }
  }

  /**
   * Create a LiquidGlassSlider inside `container`.
   *
   * The slider shares the global filter cache so if multiple sliders
   * happen to have identical dimensions and optics they reuse the same
   * baked displacement map.
   *
   * @example
   * const slider = LiquidGlass.createSlider('#my-container', {
   *   value: 30,
   *   onChange:  v => console.log('live:', v),
   *   onCommit:  v => console.log('committed:', v),
   * });
   */
  static createSlider(
      container: string | HTMLElement,
      options: SliderOptions = {}
  ): LiquidGlassSlider {
    const el =
        typeof container === "string"
            ? document.querySelector<HTMLElement>(container)!
            : container;
    return new LiquidGlassSlider(el, options);
  }

  /**
   * Create a LiquidGlassSwitch inside `container`.
   *
   * @example
   * const toggle = LiquidGlass.createSwitch('#my-toggle', {
   *   checked:  false,
   *   colorOn:  [99, 102, 241],
   *   onChange: v => console.log('switched:', v),
   * });
   */
  static createSwitch(
      container: string | HTMLElement,
      options: SwitchOptions
  ): LiquidGlassSwitch {
    const el =
        typeof container === "string"
            ? document.querySelector<HTMLElement>(container)!
            : container;
    return new LiquidGlassSwitch(el, options);
  }

  /** Create a LiquidGlassSegmented sliding tab bar inside `container`. */
  static createSegmented(
      container: string | HTMLElement,
      options: SegmentedOptions
  ): LiquidGlassSegmented {
    const el =
        typeof container === "string"
            ? document.querySelector<HTMLElement>(container)!
            : container;
    return new LiquidGlassSegmented(el, options);
  }

  /** Create a LiquidGlassDock magnifying glass dock inside `container`. */
  static createDock(
      container: string | HTMLElement,
      options: DockOptions
  ): LiquidGlassDock {
    const el =
        typeof container === "string"
            ? document.querySelector<HTMLElement>(container)!
            : container;
    return new LiquidGlassDock(el, options);
  }

  /** Create a LiquidGlassMenu morphing glass menu inside `container`. */
  static createMenu(
      container: string | HTMLElement,
      options: MenuOptions
  ): LiquidGlassMenu {
    const el =
        typeof container === "string"
            ? document.querySelector<HTMLElement>(container)!
            : container;
    return new LiquidGlassMenu(el, options);
  }

  /** Create a LiquidGlassInput refractive search pill inside `container`. */
  static createInput(
      container: string | HTMLElement,
      options: InputOptions = {}
  ): LiquidGlassInput {
    const el =
        typeof container === "string"
            ? document.querySelector<HTMLElement>(container)!
            : container;
    return new LiquidGlassInput(el, options);
  }

  /** Create a LiquidGlassKnob circular dome rotary dial inside `container`. */
  static createKnob(
      container: string | HTMLElement,
      options: KnobOptions = {}
  ): LiquidGlassKnob {
    const el =
        typeof container === "string"
            ? document.querySelector<HTMLElement>(container)!
            : container;
    return new LiquidGlassKnob(el, options);
  }

  /** Create a LiquidGlassButton refractive glass button inside `container`. */
  static createButton(
      container: string | HTMLElement,
      options: ButtonOptions = {}
  ): LiquidGlassButton {
    const el =
        typeof container === "string"
            ? document.querySelector<HTMLElement>(container)!
            : container;
    return new LiquidGlassButton(el, options);
  }

  /** Create a LiquidGlassToast refractive notification stack inside `container` (or document.body). */
  static createToast(
      container: string | HTMLElement = document.body,
      options: ToastOptions = {}
  ): LiquidGlassToast {
    const el =
        typeof container === "string"
            ? document.querySelector<HTMLElement>(container) ?? document.body
            : container;
    return new LiquidGlassToast(el, options);
  }

  /** Create a LiquidGlassModal refractive dialog overlay inside `container` (or document.body). */
  static createModal(
      container: string | HTMLElement = document.body,
      options: ModalOptions = {}
  ): LiquidGlassModal {
    const el =
        typeof container === "string"
            ? document.querySelector<HTMLElement>(container) ?? document.body
            : container;
    return new LiquidGlassModal(el, options);
  }

  /** Create a mergeable dual-key pill + arrow LiquidGlassSplitAction inside `container`. */
  static createSplitAction(
      container: string | HTMLElement,
      options: SplitActionOptions = {}
  ): LiquidGlassSplitAction {
    const el =
        typeof container === "string"
            ? document.querySelector<HTMLElement>(container)!
            : container;
    return new LiquidGlassSplitAction(el, options);
  }

  /** Create a slide-to-confirm (alarm turn-off) LiquidGlassSlideConfirm inside `container`. */
  static createSlideConfirm(
      container: string | HTMLElement,
      options: SlideConfirmOptions = {}
  ): LiquidGlassSlideConfirm {
    const el =
        typeof container === "string"
            ? document.querySelector<HTMLElement>(container)!
            : container;
    return new LiquidGlassSlideConfirm(el, options);
  }

  /** Create a single-value LiquidGlassSelectMenu inside `container`. */
  static createSelectMenu(
      container: string | HTMLElement,
      options: SelectMenuOptions
  ): LiquidGlassSelectMenu {
    const el =
        typeof container === "string"
            ? document.querySelector<HTMLElement>(container)!
            : container;
    return new LiquidGlassSelectMenu(el, options);
  }

  /** Create a detached LiquidGlassDropdownMenu inside `container`. */
  static createDropdownMenu(
      container: string | HTMLElement,
      options: DropdownMenuOptions
  ): LiquidGlassDropdownMenu {
    const el =
        typeof container === "string"
            ? document.querySelector<HTMLElement>(container)!
            : container;
    return new LiquidGlassDropdownMenu(el, options);
  }

  /** Create an anchored LiquidGlassPopoverMenu with directional glass caret inside `container`. */
  static createPopoverMenu(
      container: string | HTMLElement,
      options: PopoverMenuOptions = {}
  ): LiquidGlassPopoverMenu {
    const el =
        typeof container === "string"
            ? document.querySelector<HTMLElement>(container)!
            : container;
    return new LiquidGlassPopoverMenu(el, options);
  }

  /** Create an accessible collapsible LiquidGlassExpandableCard inside `container`. */
  static createExpandableCard(
      container: string | HTMLElement,
      options: ExpandableCardOptions = {}
  ): LiquidGlassExpandableCard {
    this.injectBaseStyles();
    const el =
        typeof container === "string"
            ? document.querySelector<HTMLElement>(container)!
            : container;
    return new LiquidGlassExpandableCard(el, options);
  }

  /** Create a scroll-reactive width-morphing LiquidGlassNavPill inside `container`. */
  static createNavPill(
    container: string | HTMLElement,
    options: NavPillOptions
  ): LiquidGlassNavPill {
    this.injectBaseStyles();
    const el =
      typeof container === "string"
        ? document.querySelector<HTMLElement>(container)!
        : container;
    return new LiquidGlassNavPill(el, options);
  }

  /** Create a sticky scroll-reactive LiquidGlassNavbar inside `container`. */
  static createNavbar(
    container: string | HTMLElement,
    options: NavbarOptions = {}
  ): LiquidGlassNavbar {
    this.injectBaseStyles();
    const el =
      typeof container === "string"
        ? document.querySelector<HTMLElement>(container)!
        : container;
    return new LiquidGlassNavbar(el, options);
  }

  /** Create a floating refractive LiquidGlassToolbar inside `container`. */
  static createToolbar(
    container: string | HTMLElement,
    options: ToolbarOptions
  ): LiquidGlassToolbar {
    this.injectBaseStyles();
    const el =
      typeof container === "string"
        ? document.querySelector<HTMLElement>(container)!
        : container;
    return new LiquidGlassToolbar(el, options);
  }

  /** Create a draggable detent-based LiquidGlassBottomSheet inside `container`. */
  static createBottomSheet(
    container: string | HTMLElement,
    options: BottomSheetOptions = {}
  ): LiquidGlassBottomSheet {
    this.injectBaseStyles();
    const el =
      typeof container === "string"
        ? document.querySelector<HTMLElement>(container)!
        : container;
    return new LiquidGlassBottomSheet(el, options);
  }

  /** Create an accessible refractive LiquidGlassTooltip attached to `target` or auto-trigger inside `container`. */
  static createTooltip(
    container: string | HTMLElement,
    options: TooltipOptions
  ): LiquidGlassTooltip {
    this.injectBaseStyles();
    const el =
      typeof container === "string"
        ? document.querySelector<HTMLElement>(container)!
        : container;
    return new LiquidGlassTooltip(el, options);
  }

  /** Create an accessible spring-animated LiquidGlassTabs container inside `container`. */
  static createTabs(
    container: string | HTMLElement,
    options: TabsOptions
  ): LiquidGlassTabs {
    this.injectBaseStyles();
    const el =
      typeof container === "string"
        ? document.querySelector<HTMLElement>(container)!
        : container;
    return new LiquidGlassTabs(el, options);
  }

  /**
   * Generate a `data:image/svg+xml` URL for a built-in icon or badge alpha mask
   * suitable for the `data-lg-mask` attribute.
   */
  static createPresetMask(presetId: AlphaMaskShapeId, size = 240): string {
    return createPresetMaskUrl(presetId, size);
  }

  /**
   * Generate a `data:image/svg+xml` URL for bold typography or monogram alpha masks
   * suitable for the `data-lg-mask` attribute.
   */
  static createTextMask(text: string, options: TypographyMaskOptions = {}): string {
    return createTypographyMaskUrl(text, options);
  }

  /**
   * Create an interactive LiquidGlassMetaballCluster inside `container` with
   * real-time fusing meniscus refraction and draggable liquid droplets.
   */
  static createMetaballCluster(
    container: string | HTMLElement,
    options: MetaballClusterOptions = {}
  ): LiquidGlassMetaballCluster {
    const el =
      typeof container === "string"
        ? document.querySelector<HTMLElement>(container)!
        : container;
    return new LiquidGlassMetaballCluster(el, options);
  }

  /**
   * Emits a physically layered ripple from a click/tap point.
   *
   * Three simultaneous layers produce the glass-quality feel:
   *
   *  1. **Origin flash** — a tight, bright circle at the exact impact point
   *     that peaks at t=0 and vanishes in ~180ms. Simulates the moment of
   *     impact before energy has propagated outward.
   *
   *  2. **Refraction ring** — a thin, high-opacity annulus that races ahead
   *     of the fill wave. Models the leading edge of the pressure front where
   *     the refractive index discontinuity is sharpest — the same physics that
   *     produces the bright ring you see when a droplet hits still water.
   *     Implemented as a `radial-gradient` with a sharp transparent centre so
   *     the ring thins and fades as it expands.
   *
   *  3. **Fill wave** — the main expanding disc. Uses a two-stop gradient
   *     (opaque centre → transparent edge) so energy density appears to
   *     concentrate at the origin and dissipate outward — correct for a
   *     pressure wave in a 2D medium where intensity ∝ 1/r.
   *
   *  4. **Chromatic aberration halo** (optional) — a fourth layer: two
   *     concentric rings offset by ±1px in opposite colours (red/blue),
   *     matching the per-channel displacement used in the glass filter.
   *     Visible only at the wave front; negligible performance cost.
   *
   * All layers use `mix-blend-mode: screen` so they add light rather than
   * painting over the glass surface content.
   *
   * Returns a Promise that resolves when all DOM nodes have been cleaned up,
   * allowing callers to chain actions after the animation.
   *
   * @param element  Element to emit the ripple from
   * @param event    Pointer or mouse event that triggered the ripple.
   *                 Used for the origin position; the ripple always starts
   *                 at the exact (clientX, clientY) of the event.
   * @param options  Visual and timing parameters
   * @returns        Promise resolving when the animation is complete
   *
   * @example
   * element.addEventListener('click', async e => {
   *   await LiquidGlass.addRipple(element, e, {
   *     color:       'rgba(120, 160, 255, 0.35)',
   *     ringColor:   'rgba(200, 220, 255, 0.75)',
   *     aberration:  true,
   *     durationMs:  900,
   *   });
   *   console.log('ripple done');
   * });
   */
  static addRipple(
      element:  HTMLElement,
      event:    MouseEvent | PointerEvent,
      options:  RippleOptions = {}
  ): Promise<void> {
    return new Promise<void>(resolve => {

      // ── Resolve options ─────────────────────────────────────────────────
      const color            = options.color            ?? "rgba(255, 255, 255, 0.28)";
      const ringColor        = options.ringColor        ?? "rgba(255, 255, 255, 0.70)";
      const originFlash      = options.originFlash      ?? true;
      const originFlashColor = options.originFlashColor ?? "rgba(255, 255, 255, 0.92)";
      const sizeMultiplier   = options.sizeMultiplier   ?? 2.8;
      const durationMs       = options.durationMs       ?? 900;
      const blendMode        = options.blendMode        ?? "screen";
      const aberration       = options.aberration       ?? true;
      const easing           = options.easing           ?? "cubic-bezier(0.16, 1, 0.3, 1)";
      const startOp          = options.startOpacity     ?? 1;
      const endOp            = options.endOpacity       ?? 0;

      // ── Geometry ─────────────────────────────────────────────────────────
      const rect  = element.getBoundingClientRect();
      const ox    = event.clientX - rect.left;   // origin X, element-local
      const oy    = event.clientY - rect.top;    // origin Y, element-local
      // Max radius needed to reach the farthest corner from the click point
      const toCornerDist = Math.max(
          Math.hypot(ox,          oy),
          Math.hypot(rect.width - ox, oy),
          Math.hypot(ox,          rect.height - oy),
          Math.hypot(rect.width - ox, rect.height - oy)
      );
      const size  = toCornerDist * 2 * sizeMultiplier;

      // ── Shared layer styles ───────────────────────────────────────────────
      // All layers are absolute, centred on the click point, circular,
      // and use screen blend mode. Pointer-events disabled throughout.
      const baseStyle = (diameter: number): Partial<CSSStyleDeclaration> => ({
        position:      "absolute",
        width:         `${diameter}px`,
        height:        `${diameter}px`,
        borderRadius:  "50%",
        left:          `${ox - diameter / 2}px`,
        top:           `${oy - diameter / 2}px`,
        pointerEvents: "none",
        mixBlendMode:  blendMode as any,
        willChange:    "transform, opacity",
      });

      // ── Helper: create a layer, append it, and schedule cleanup ──────────
      // Each layer manages its own lifetime via animation.onfinish.
      // The shared `done` counter resolves the outer Promise once all
      // layers have cleaned up.
      const layerCount = 2 + (originFlash ? 1 : 0) + (aberration ? 1 : 0);
      let   doneCount  = 0;

      function finish() {
        doneCount++;
        if (doneCount >= layerCount) {
          options.onComplete?.();
          resolve();
        }
      }

      function spawnLayer(
          el:       HTMLElement,
          keyframes: Keyframe[],
          timing:   KeyframeAnimationOptions
      ): void {
        element.appendChild(el);
        const anim = el.animate(keyframes, timing);
        anim.onfinish = () => { el.remove(); finish(); };
      }

      // ── Layer 1 — Origin flash ────────────────────────────────────────────
      // Tight, bright burst at the exact click point. Peaks instantly (t=0),
      // vanishes fast so it doesn't compete with the expanding wave.
      if (originFlash) {
        const flashSize = Math.max(28, Math.min(rect.width, rect.height) * 0.18);
        const flash     = document.createElement("div");
        Object.assign(flash.style, {
          ...baseStyle(flashSize),
          background: `radial-gradient(circle,
            ${originFlashColor}  0%,
            rgba(255,255,255,0.28) 45%,
            transparent 70%
          )`,
          zIndex: "4",
        });
        spawnLayer(flash, [
          { transform: "scale(0)",   opacity: 1    },
          { transform: "scale(1.8)", opacity: 0.65, offset: 0.25 },
          { transform: "scale(3.2)", opacity: 0    },
        ], {
          duration: durationMs * 0.28,
          easing:   "cubic-bezier(0.0, 0.0, 0.2, 1)",
          fill:     "forwards",
        });
      }

      // ── Layer 2 — Refraction ring (leading edge) ──────────────────────────
      // A thin annulus that sprints ahead of the fill wave. The gradient has
      // a transparent centre and transparent exterior so only the ring itself
      // is visible — it thins and dims as it expands, correctly modelling
      // a spreading pressure wave losing intensity with 1/r.
      //
      // The ring's inner radius is 55% and outer is 72% of the total disc.
      // As scale increases the ring itself gets thinner in screen pixels,
      // which is physically correct — the wave front is thin relative to the
      // total expanded area at large radii.
      const ring = document.createElement("div");
      Object.assign(ring.style, {
        ...baseStyle(size),
        background: `radial-gradient(circle,
          transparent           0%,
          transparent           48%,
          rgba(255,255,255,0.04) 52%,
          ${ringColor}           60%,
          rgba(255,255,255,0.12) 66%,
          transparent           72%,
          transparent           100%
        )`,
        zIndex: "3",
      });
      spawnLayer(ring, [
        { transform: `scale(0)`,    opacity: startOp  },
        { transform: `scale(0.55)`, opacity: 1,        offset: 0.12 },
        { transform: `scale(1)`,    opacity: endOp    },
      ], {
        duration: durationMs,
        easing,
        fill: "forwards",
      });

      // ── Layer 3 — Fill wave ───────────────────────────────────────────────
      // The main expanding disc. Gradient is denser at centre (0%) and fully
      // transparent at 65% — this concentrates energy at the origin and
      // produces a natural falloff matching 1/r² intensity decay.
      // The animation uses two phases: fast initial expand (0→60%) then
      // deceleration to full size, matching how pressure waves slow as they
      // spread into a larger area.
      const fill = document.createElement("div");
      Object.assign(fill.style, {
        ...baseStyle(size),
        background: `radial-gradient(circle,
          ${color}              0%,
          rgba(255,255,255,0.06) 35%,
          rgba(255,255,255,0.02) 55%,
          transparent           65%
        )`,
        zIndex: "2",
      });
      spawnLayer(fill, [
        { transform: `scale(0)`,   opacity: startOp },
        // Fast burst to 60% — energy is highest near the origin
        { transform: `scale(0.6)`, opacity: startOp * 0.85, offset: 0.22 },
        // Decelerate — matches wave front losing energy as area grows
        { transform: `scale(1)`,   opacity: endOp           },
      ], {
        duration: durationMs * 1.1,   // slightly longer than ring so fill lingers
        easing:   "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "forwards",
      });

      // ── Layer 4 — Chromatic aberration halo ──────────────────────────────
      // Two offset rings in complementary colours (red leads, blue trails)
      // matching the per-channel R/B offset in the SVG glass filter.
      // The scale values are intentionally close to 1 so the rings appear
      // only at the very edge of the expanded wave — they're a finishing
      // detail, not a dominant feature.
      if (aberration) {
        const aber = document.createElement("div");
        Object.assign(aber.style, {
          ...baseStyle(size),
          background: `radial-gradient(circle,
            transparent                    0%,
            transparent                    60%,
            rgba(255, 60,  60,  0.14)      67%,
            transparent                    71%,
            transparent                    73%,
            rgba(60,  80,  255, 0.12)      78%,
            transparent                    83%
          )`,
          zIndex: "1",
        });
        spawnLayer(aber, [
          { transform: `scale(0)`,    opacity: 0 },
          { transform: `scale(0.55)`, opacity: 0,              offset: 0.18 },
          { transform: `scale(0.82)`, opacity: startOp * 0.6,  offset: 0.55 },
          { transform: `scale(1)`,    opacity: 0 },
        ], {
          duration: durationMs,
          easing:   "cubic-bezier(0.2, 1, 0.4, 1)",
          fill: "forwards",
        });
      }

    });
  }

  /**
   * Shatters a glass element into physics-driven shards.
   *
   * The fracture pattern is generated via a seeded Voronoi tessellation:
   * seed points are scattered over the element, then each point's cell
   * boundary is found by ray-casting in 24 directions and recording where
   * the ray crosses into a neighbour's territory. The resulting polygons
   * are applied as `clip-path` values so each shard shows the correct
   * slice of the element's visual.
   *
   * Each shard is animated by two `Spring` instances (X and Y translation)
   * and one rotation spring. Gravity accumulates on the Y velocity each
   * frame. When all springs settle the shards fade staggered and are removed.
   *
   * When `scattered: false` the shards stay near their origin — they tilt
   * and scale down slightly before fading, producing a "crumble" effects.
   *
   * @param element  Element to shatter, or a CSS selector string
   * @param event    The pointer/mouse event that triggered the shatter
   *                 (used to derive the impact origin when `options.origin`
   *                 is not set). Pass `null` to use the element centre.
   * @param options  Tuning parameters — see {@link ShatterOptions}
   * @returns        Promise that resolves when all shards have been removed
   *
   * @example
   * // Scattered shatter on click
   * btn.addEventListener('click', async e => {
   *   await LiquidGlass.addShatter(btn, e, { shardCount: 14, velocity: 520 });
   *   btn.remove();
   * });
   *
   * @example
   * // In-place crumble, no scatter
   * LiquidGlass.addShatter('#card', null, { scattered: false, shardCount: 18 });
   */
  static async addShatter(
      element: string | HTMLElement,
      event: MouseEvent | PointerEvent | null = null,
      options: ShatterOptions = {}
  ): Promise<void> {
    const el = typeof element === 'string' ? document.querySelector<HTMLElement>(element) : element;
    if (!el) return;

    return ShatterEngine.shatter(el, event, options);
  }

  /**
   * Animates a slow, breathing specular light sweep around an element's glass bezel.
   * Integrates cleanly with initialized LiquidGlassSurface instances (yielding to direct
   * pointer hover and resuming seamlessly on pointer leave) as well as standalone glass nodes.
   */
  static addGlowPulse(
      element: string | HTMLElement,
      options: GlowPulseOptions = {}
  ): GlowPulseInstance {
    const el =
      typeof element === "string"
        ? document.querySelector<HTMLElement>(element)
        : element;
    if (!el) {
      return {
        pause() {},
        resume() {},
        destroy() {},
      };
    }

    this._glowPulses.get(el)?.destroy();

    const period = Math.max(0.5, options.period ?? 4);
    const radius = Math.max(0, options.radius ?? 60);
    const intensity = MathUtils.clamp(options.intensity ?? 0.95, 0.1, 1.35);
    const color = options.color ?? "rgba(255,255,255,1)";
    const reducedMotion = checkReducedMotionActive();

    let isPaused = Boolean(options.paused);
    let isDestroyed = false;
    let rafId: number | null = null;
    let elapsedSec = 0;
    let lastTs = 0;

    const applyAtPhase = (phase: number) => {
      const angleDeg =
        radius >= 180
          ? -90 + phase * 360
          : 60 + Math.sin(phase * Math.PI * 2) * radius;
      const rad = (angleDeg * Math.PI) / 180;
      const lx = Math.cos(rad) * 60;
      const ly = Math.sin(rad) * 60;
      const breath = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);
      const alpha = MathUtils.clamp(
        intensity * (0.62 + 0.38 * breath),
        0.15,
        1.35
      );
      const pulseGlow = 0.18 + 0.36 * breath;
      const spotX = 50 + Math.cos(rad) * 44;
      const spotY = 50 + Math.sin(rad) * 44;
      const rimDeg = angleDeg + 90;

      const surface = this.instances.get(el);
      if (surface) {
        surface.setOrbitGlow({
          lx,
          ly,
          alpha,
          rimDeg,
          spotX,
          spotY,
          pulseGlow,
        });
      } else {
        const inner = el.querySelector<HTMLElement>(".liquid-glass-inner");
        if (inner) {
          inner.style.setProperty("--lg-spot-x", `${spotX.toFixed(1)}%`);
          inner.style.setProperty("--lg-spot-y", `${spotY.toFixed(1)}%`);
          inner.style.setProperty("--lg-rim-angle", `${rimDeg.toFixed(1)}deg`);
          inner.style.setProperty("--lg-glow-strength", pulseGlow.toFixed(3));
          inner.style.opacity = MathUtils.clamp(0.4 + alpha * 0.55, 0.2, 1).toFixed(3);
        }
        el.style.boxShadow = `0 8px 20px rgba(0,0,0,0.22), 0 0 22px ${color}`;
      }
    };

    const tick = (ts: number) => {
      if (isDestroyed || isPaused) {
        rafId = null;
        return;
      }
      if (!el.isConnected) {
        instance.destroy();
        return;
      }
      if (checkReducedMotionActive()) {
        applyAtPhase(0.25);
        lastTs = ts;
        rafId = requestAnimationFrame(tick);
        return;
      }
      if (lastTs > 0) {
        elapsedSec += Math.min((ts - lastTs) / 1000, 0.05);
      }
      lastTs = ts;
      const phase = (elapsedSec % period) / period;
      applyAtPhase(phase);
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (isDestroyed || isPaused) return;
      el.setAttribute("data-lg-glow-pulse", "active");
      if (reducedMotion || checkReducedMotionActive()) {
        applyAtPhase(0.25);
      }
      if (rafId === null) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const instance: GlowPulseInstance = {
      pause: () => {
        if (isDestroyed || isPaused) return;
        isPaused = true;
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        el.setAttribute("data-lg-glow-pulse", "paused");
      },
      resume: () => {
        if (isDestroyed || !isPaused) return;
        isPaused = false;
        startLoop();
      },
      destroy: () => {
        if (isDestroyed) return;
        isDestroyed = true;
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        this.instances.get(el)?.setOrbitGlow(null);
        el.removeAttribute("data-lg-glow-pulse");
        if (this._glowPulses.get(el) === instance) {
          this._glowPulses.delete(el);
        }
      },
    };

    this._glowPulses.set(el, instance);
    if (!isPaused) {
      startLoop();
    } else {
      el.setAttribute("data-lg-glow-pulse", "paused");
    }

    return instance;
  }
}