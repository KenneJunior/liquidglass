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
  CardOptions,
  CircleOptions,
  DockOptions,
  InputOptions,
  KnobOptions,
  LiquidGlassOptions,
  MenuOptions,
  PillOptions,
  RippleOptions,
  SegmentedOptions,
  ShatterOptions,
  SliderOptions,
  SwitchOptions,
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
import { sharedFilterBuilder } from "../components/filters.ts";
import { ShatterEngine } from "../effects/ShaterEngine.ts";
import { MathUtils } from "../core/Mathutils.ts";
import { buildAmbientOrbBackground } from "../core/PresetUtils.ts";
import { Spring } from "../core/Spring.ts";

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
  static _orbEnabled = true;
  static _orbColor = "#7c8cff";
  static _orbSize = 480;
  static _orbIntensity = 1;

  static isTracking = false;
  static isMobileTracking = false;

  static _lx = -9999;
  static _ly = -9999;
  static _raf: number | null = null;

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
      :where([data-lg-surface]):focus-visible {
        outline: 2px solid rgba(255, 255, 255, 0.78);
        outline-offset: 4px;
      }
      @media (prefers-reduced-motion: reduce) {
        :where([data-lg-surface]),
        :where([data-lg-surface]) > .liquid-glass-inner {
          transition-duration: 0.01ms !important;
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
  static init(selector: string, options?: LiquidGlassOptions): void;
  static init(selectors: string[], options?: LiquidGlassOptions): void;
  static init(
    selectorOrSelectors: string | string[],
    options: LiquidGlassOptions = {}
  ): void {
    this.initSurfaceWithCtor(selectorOrSelectors, options, LiquidGlassSurface);
  }

  /**
   * Initialize precision circular dome-lens glass on matching elements
   */
  static initCircle(selector: string, options?: CircleOptions): void;
  static initCircle(selectors: string[], options?: CircleOptions): void;
  static initCircle(
    selectorOrSelectors: string | string[],
    options: CircleOptions = {}
  ): void {
    this.initSurfaceWithCtor(selectorOrSelectors, options, LiquidGlassCircle);
  }

  /**
   * Initialize precision stadium/capsule pill glass on matching elements
   */
  static initPill(selector: string, options?: PillOptions): void;
  static initPill(selectors: string[], options?: PillOptions): void;
  static initPill(
    selectorOrSelectors: string | string[],
    options: PillOptions = {}
  ): void {
    this.initSurfaceWithCtor(selectorOrSelectors, options, LiquidGlassPill);
  }

  /**
   * Initialize precision architectural rounded-rect / squircle card glass on matching elements
   */
  static initCard(selector: string, options?: CardOptions): void;
  static initCard(selectors: string[], options?: CardOptions): void;
  static initCard(
    selectorOrSelectors: string | string[],
    options: CardOptions = {}
  ): void {
    this.initSurfaceWithCtor(selectorOrSelectors, options, LiquidGlassCard);
  }

  private static initSurfaceWithCtor<
    TOpts extends LiquidGlassOptions,
    TSurface extends LiquidGlassSurface
  >(
    selectorOrSelectors: string | string[],
    options: TOpts,
    SurfaceCtor: new (el: HTMLElement, opts: TOpts) => TSurface
  ): void {
    if (Array.isArray(selectorOrSelectors)) {
      selectorOrSelectors.forEach((sel) =>
        this.initSurfaceWithCtor(sel, options, SurfaceCtor)
      );
      return;
    }

    const selector = selectorOrSelectors;

    this.injectBaseStyles();
    document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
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
        this.instances.set(el, new SurfaceCtor(el, options));
      }
    });

    if (options.enableOrb !== undefined) {
      this._orbEnabled = options.enableOrb;
    }
    if (options.orbColor !== undefined) {
      this._orbColor = options.orbColor;
    }
    if (options.orbSize !== undefined && Number.isFinite(options.orbSize)) {
      this._orbSize = MathUtils.clamp(options.orbSize, 120, 900);
    }
    if (options.orbIntensity !== undefined && Number.isFinite(options.orbIntensity)) {
      this._orbIntensity = MathUtils.clamp(options.orbIntensity, 0.1, 2.5);
    }
    this.syncOrbAppearance();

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
   * Destroy initialized glass surfaces (all instances or matching a selector)
   */
  static destroy(selector?: string): void {
    if (selector) {
      document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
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
        this.instances.get(el)?.refreshLiveVars();
      });
      return;
    }
    this.instances.forEach((surface) => surface.refreshLiveVars());
  }

  /**
   * Clear the shared optical map cache and release object URLs
   */
  static clearFilterCache(): void {
    sharedFilterBuilder.clearCache();
  }

  /**
   * Synchronize the ambient orb DOM node with current enable/style state.
   */
  private static syncOrbAppearance(): void {
    if (!this._orbEnabled) {
      if (this.orb) {
        this.orb.style.opacity = "0";
        this.orb.style.display = "none";
      }
      return;
    }
    if (!this.orb) {
      this.createOrb(this._orbColor);
    } else {
      this.orb.style.display = "";
      this.orb.style.width = `${this._orbSize}px`;
      this.orb.style.height = `${this._orbSize}px`;
      this.orb.style.background = buildAmbientOrbBackground(
        this._orbColor,
        this._orbIntensity
      );
    }
  }

  /**
   * Toggle the cursor-following ambient orb on or off without rebuilding surfaces.
   * When enabled while the pointer hasn't entered the canvas yet, an optional
   * fallback viewport anchor immediately illuminates the orb behind glass surfaces.
   */
  static setOrbEnabled(
    enabled: boolean,
    fallbackAnchor?: { x: number; y: number }
  ): void {
    this._orbEnabled = enabled;
    this.syncOrbAppearance();
    if (enabled && this.orb) {
      if (fallbackAnchor) {
        this.orb.style.left = `${fallbackAnchor.x}px`;
        this.orb.style.top = `${fallbackAnchor.y}px`;
        this.orb.style.opacity = "1";
      } else if (this._lx >= 0 && this._ly >= 0) {
        this.orb.style.left = `${this._lx}px`;
        this.orb.style.top = `${this._ly}px`;
        this.orb.style.opacity = "1";
      }
    }
  }

  /**
   * Update ambient orb color, diameter, or brightness multiplier in place.
   */
  static setOrbOptions(options: {
    color?: string;
    size?: number;
    intensity?: number;
  }): void {
    if (options.color !== undefined) this._orbColor = options.color;
    if (options.size !== undefined && Number.isFinite(options.size)) {
      this._orbSize = MathUtils.clamp(options.size, 120, 900);
    }
    if (options.intensity !== undefined && Number.isFinite(options.intensity)) {
      this._orbIntensity = MathUtils.clamp(options.intensity, 0.1, 2.5);
    }
    if (this.orb) {
      this.orb.style.width = `${this._orbSize}px`;
      this.orb.style.height = `${this._orbSize}px`;
      this.orb.style.background = buildAmbientOrbBackground(
        this._orbColor,
        this._orbIntensity
      );
    }
  }

  /**
   * Create the ambient orb element
   * Follows the mouse cursor with a luminous refractive glow behind glass surfaces
   * @param color CSS color string. Default: '#7c8cff'
   */
  static createOrb(color = this._orbColor) {
    this._orbColor = color;
    const o = document.createElement("div");
    o.setAttribute("aria-hidden", "true");
    o.setAttribute("data-lg-ambient-orb", "true");
    Object.assign(o.style, {
      position: "fixed",
      width: `${this._orbSize}px`,
      height: `${this._orbSize}px`,
      borderRadius: "50%",
      background: buildAmbientOrbBackground(this._orbColor, this._orbIntensity),
      mixBlendMode: "screen",
      pointerEvents: "none",
      zIndex: "0",
      transform: "translate(-50%,-50%)",
      transition: "opacity .35s ease, width .25s ease, height .25s ease",
      opacity: "0",
      display: this._orbEnabled ? "" : "none",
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
        const rect = el.getBoundingClientRect();
        const M = 100; // detection margin in pixels
        const near =
            this._lx > rect.left - M &&
            this._lx < rect.right + M &&
            this._ly > rect.top - M &&
            this._ly < rect.bottom + M;

        if (near) {
          // Normalize coordinates to -1..1 range relative to element center
          const nx = MathUtils.clamp(
              (this._lx - (rect.left + rect.width / 2)) / (rect.width / 2),
              -1,
              1
          );
          const ny = MathUtils.clamp(
              (this._ly - (rect.top + rect.height / 2)) / (rect.height / 2),
              -1,
              1
          );
          surface.aim(nx, ny);
        } else {
          surface.rest();
        }
      });
    };

    const handlePointer = (e: PointerEvent) => {
      this._lx = e.clientX;
      this._ly = e.clientY;

      if (this.orb && this._orbEnabled && e.pointerType !== "touch") {
        this.orb.style.left = this._lx + "px";
        this.orb.style.top = this._ly + "px";
        this.orb.style.opacity = "1";
      }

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
      if (this.orb) this.orb.style.opacity = "0";
      this.instances.forEach((s) => s.rest());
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
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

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
      if (reducedMotion) {
        applyAtPhase(0.25);
        return;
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