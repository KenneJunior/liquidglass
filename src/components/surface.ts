/**
 * Per-element glass surface class
 *
 * Manages all aspects of a glass effects on one DOM element:
 * - Animation state (spring-based physics)
 * - SVG filter attachment and updates
 * - Resize observation and recomputation
 * - 3D tilt transforms based on pointer position
 * - Inner shine layer rendering
 */

import type {
  FilterCacheResult,
  GlassShape,
  LiquidGlassOptions,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync } from "./filters.ts";
import { MathUtils } from "../core/Mathutils.ts";
import { Spring } from "../core/Spring.ts";

/**
 * A single glass surface instance
 *
 * Manages all aspects of a glass effects on one DOM element:
 * - Animation state (spring-based physics)
 * - SVG filter attachment and updates
 * - Resize observation and recomputation
 * - 3D tilt transforms based on pointer position
 * - Inner shine layer rendering
 *
 * Each instance is cached in LiquidGlass.instances for lifecycle management.
 */
export class LiquidGlassSurface {
  protected readonly el: HTMLElement;
  protected jsOptions: LiquidGlassOptions;
  private _af: number | null;
  private lastTime: number;
  protected opts!: ResolvedSurfaceFilterOptions;
  private sp: {
    tiltX: Spring;
    tiltY: Spring;
    lightX: Spring;
    lightY: Spring;
    contentX: Spring;
    contentY: Spring;
    shadowY: Spring;
    shadowBlur: Spring;
    shadowA: Spring;
    refrScale: Spring;
    transX: Spring;
    transY: Spring;
  };
  protected _inner?: HTMLDivElement;
  private _filter?: FilterCacheResult;
  private _resizeObserver?: ResizeObserver;
  private _mutationObserver?: MutationObserver;
  private _internalStyleDepth = 0;
  private _lastFilterW?: number;
  private _lastFilterH?: number;
  private _lastSig = "";
  private _lastAppliedBaseScale?: number;
  private _isRebuilding = false;
  private _pendingRebuild = false;
  private _rebuildQueued = false;
  private _rebuildRaf: number | null = null;
  private _isDestroyed = false;
  private _buildSeq = 0;

  /**
   * Create and initialize a glass surface on an element
   * @param el DOM element to apply effects to
   * @param jsOptions Configuration options (will be merged with CSS variables)
   */
  constructor(
    el: HTMLElement,
    jsOptions: LiquidGlassOptions = {
      backdrop: {
        blur: undefined,
        saturation: undefined,
        brightness: undefined,
        reducedMotion: undefined,
      },
    }
  ) {
    this.el = el;
    this.jsOptions = jsOptions;
    this._af = null;
    this.lastTime = performance.now();

    this._withInternalStyle(() => this.configureElement());
    this.syncCssVariables();

    // Scale animation speeds based on reduced-motion preference
    const motionScale = this.opts.reducedMotion ? 50 : 1;
    this.sp = {
      tiltX: new Spring(0, 280 / motionScale, 22),
      tiltY: new Spring(0, 280 / motionScale, 22),
      transX: new Spring(0, 250 / motionScale, 24),
      transY: new Spring(0, 250 / motionScale, 24),
      lightX: new Spring(50, 300 / motionScale, 26),
      lightY: new Spring(-20, 300 / motionScale, 26),
      contentX: new Spring(0, 10 / motionScale, 24),
      contentY: new Spring(0, 20 / motionScale, 24),
      shadowY: new Spring(4, 380 / motionScale, 26),
      shadowBlur: new Spring(12, 380 / motionScale, 26),
      shadowA: new Spring(0.12, 200 / motionScale, 18),
      refrScale: new Spring(1, 380 / motionScale, 26),
    };

    const initialBox = this._getElementBox();
    this._lastFilterW = initialBox.W;
    this._lastFilterH = initialBox.H;
    this._lastSig = this._computeSignature(initialBox.W, initialBox.H, initialBox.R);

    this._setupObservers();
    this._initAsync();
  }

  /**
   * Protected hook: optical geometry preset for this surface.
   */
  protected getShapeType(): GlassShape {
    return this.jsOptions.shape ?? "auto";
  }

  /**
   * Protected hook: default dome curvature exponent when not overridden by JS/CSS.
   * Returning undefined lets GlassFilterBuilder choose the optimal curvature for the resolved shape.
   */
  protected getDefaultDomeCurvature(): number | undefined {
    return undefined;
  }

  /**
   * Protected hook: default continuous squircle exponent for Card geometry.
   */
  protected getDefaultCornerSmoothing(): number {
    return 2.6;
  }

  /**
   * Protected hook: optional element geometry normalization before reading dimensions/radius.
   */
  protected configureElement(): void {}

  /**
   * Protected hook: refine normalized (-1..1) pointer coordinates per shape geometry.
   */
  protected normalizeAim(nx: number, ny: number): [number, number] {
    return [nx, ny];
  }

  /**
   * Protected hook: format the 3D transform string while keeping transformStyle flat.
   */
  protected computeTransform(
    tx: number,
    ty: number,
    rx: number,
    ry: number
  ): string {
    return `perspective(900px) translate3d(${tx.toFixed(2)}px, ${ty.toFixed(
      2
    )}px, 0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
  }

  /**
   * Sync configuration from CSS variables and options
   *
   * Reads CSS custom properties (--lg-*) first, falling back to JS options,
   * then to built-in defaults. Allows runtime customization via CSS.
   */
  syncCssVariables() {
    const rawCurvature = getComputedStyle(this.el)
      .getPropertyValue("--lg-dome-curvature")
      .trim();
    const parsedCurvature =
      rawCurvature !== "" ? parseFloat(rawCurvature) : undefined;
    const domeCurvature =
      parsedCurvature !== undefined && !Number.isNaN(parsedCurvature)
        ? parsedCurvature
        : this.jsOptions.domeCurvature ?? this.getDefaultDomeCurvature();

    this.opts = {
      shape: this.getShapeType(),
      domeCurvature,
      cornerSmoothing: MathUtils.getCssVar(
        this.el,
        "--lg-corner-smoothing",
        this.jsOptions.cornerSmoothing ?? this.getDefaultCornerSmoothing()
      ),
      refractiveIndex: MathUtils.getCssVar(
        this.el,
        "--lg-refractive-index",
        this.jsOptions.refractiveIndex ?? 1.6
      ),
      glassThickness: MathUtils.getCssVar(
        this.el,
        "--lg-glass-thickness",
        this.jsOptions.glassThickness ?? 120
      ),
      bezelWidth: MathUtils.getCssVar(
        this.el,
        "--lg-bezel-width",
        this.jsOptions.bezelWidth ?? 28
      ),
      refractionScale: MathUtils.getCssVar(
        this.el,
        "--lg-refraction-scale",
        this.jsOptions.refractionScale ?? 1.2
      ),
      specularAlpha: MathUtils.getCssVar(
        this.el,
        "--lg-specular-alpha",
        this.jsOptions.specularAlpha ?? 0.75
      ),
      maxTilt: MathUtils.getCssVar(
        this.el,
        "--lg-max-tilt",
        this.jsOptions.maxTilt ?? 7
      ),
      reducedMotion:
        this.jsOptions.reducedMotion ??
        window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      aberration: MathUtils.getCssVar(
        this.el,
        "--lg-aberration",
        this.jsOptions.aberration ?? 0.05
      ),
      magneticPull: MathUtils.getCssVar(
        this.el,
        "--lg-magnetic-pull",
        this.jsOptions.magneticPull ?? 15
      ),
      backdrop: {
        blur: MathUtils.getCssVar(
          this.el,
          "--lg-blur",
          this.jsOptions.backdrop?.blur ?? 6
        ),
        saturation: MathUtils.getCssVar(
          this.el,
          "--lg-saturation",
          this.jsOptions.backdrop?.saturation ?? 1.35
        ),
        brightness: MathUtils.getCssVar(
          this.el,
          "--lg-brightness",
          this.jsOptions.backdrop?.brightness ?? 1.0
        ),
      },
    };
  }

  /**
   * Update JS options on an existing surface and rebuild its SVG filter.
   */
  updateOptions(options: LiquidGlassOptions): void {
    if (this._isDestroyed) return;
    this.jsOptions = {
      ...this.jsOptions,
      ...options,
      backdrop: {
        ...this.jsOptions.backdrop,
        ...options.backdrop,
      },
    };
    this.rebuild();
  }

  private _getElementBox(): { W: number; H: number; R: number } {
    const rect = this.el.getBoundingClientRect();
    const W = Math.round(this.el.offsetWidth || rect.width) || 100;
    const H = Math.round(this.el.offsetHeight || rect.height) || 100;
    const R = MathUtils.parseRadius(this.el, W, H);
    return { W, H, R };
  }

  private _computeSignature(W: number, H: number, R: number): string {
    const maskUrl = this.el.getAttribute("data-lg-mask") || "";
    return `${W}_${H}_${R}_${this.opts.shape ?? "auto"}_${
      this.opts.domeCurvature ?? ""
    }_${this.opts.cornerSmoothing ?? ""}_${this.opts.refractiveIndex}_${
      this.opts.glassThickness
    }_${this.opts.bezelWidth}_${this.opts.refractionScale}_${
      this.opts.specularAlpha
    }_${this.opts.aberration}_${this.opts.backdrop.blur}_${
      this.opts.backdrop.saturation
    }_${this.opts.backdrop.brightness}_${maskUrl}`;
  }

  /**
   * Run internal inline-style mutations without triggering our own MutationObserver.
   * Any external mutations already queued before this block are flushed first.
   */
  protected _withInternalStyle(fn: () => void): void {
    if (this._internalStyleDepth === 0 && this._mutationObserver) {
      const pending = this._mutationObserver.takeRecords();
      if (pending.length > 0) {
        this._handleMutationRecords(pending);
      }
    }
    this._internalStyleDepth++;
    try {
      fn();
    } finally {
      this._internalStyleDepth--;
      if (this._internalStyleDepth === 0 && this._mutationObserver) {
        this._mutationObserver.takeRecords();
      }
    }
  }

  private _ensureElementSetup(): void {
    if (!this.el.hasAttribute("data-lg-surface")) {
      this.el.setAttribute("data-lg-surface", "");
    }
    if (getComputedStyle(this.el).position === "static") {
      this.el.style.position = "relative";
    }
    if (getComputedStyle(this.el).overflow === "visible") {
      this.el.style.overflow = "hidden";
    }
    this._buildInner();
    this.el.style.transformStyle = "flat";
    this.el.style.willChange = "transform";
  }

  /**
   * Async initialization: build filter and layer
   * Called after constructor to allow async filter building
   */
  async _initAsync() {
    const seq = ++this._buildSeq;
    const { W, H, R } = this._getElementBox();
    this._lastSig = this._computeSignature(W, H, R);

    const filter = await buildGlassFilterAsync(this.el, this.opts);
    if (this._isDestroyed || seq !== this._buildSeq) {
      filter.svg.remove();
      return;
    }

    const liveBox = this._getElementBox();
    if (liveBox.W !== W || liveBox.H !== H) {
      filter.syncBounds(liveBox.W, liveBox.H);
      this._lastFilterW = liveBox.W;
      this._lastFilterH = liveBox.H;
    } else {
      this._lastFilterW = W;
      this._lastFilterH = H;
    }

    const prevFilter = this._filter;
    this._filter = filter;

    this._withInternalStyle(() => {
      this._ensureElementSetup();
      const bf = `url(#${filter.id})`;
      this.el.style.backdropFilter = bf;
      this.el.style.setProperty("-webkit-backdrop-filter", bf);
    });
    this._applyFilterScales(this.sp.refrScale.getValue());

    if (prevFilter && prevFilter !== filter) {
      requestAnimationFrame(() => {
        prevFilter.svg.remove();
      });
    }
  }

  /**
   * Build the inner shine layer (dynamic Fresnel sheen + specular spotlight)
   */
  private _buildInner() {
    const existing = this.el.querySelector<HTMLDivElement>(".liquid-glass-inner");
    if (existing) {
      this._inner = existing;
      return;
    }
    const d = document.createElement("div");
    d.className = "liquid-glass-inner";
    d.setAttribute("aria-hidden", "true");
    Object.assign(d.style, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "2",
      transition: this.opts.reducedMotion
        ? "none"
        : "border-radius 0.38s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s ease",
      background:
        "radial-gradient(circle at var(--lg-spot-x, 50%) var(--lg-spot-y, -20%), rgba(255,255,255,0.24) 0%, rgba(255,255,255,0.06) 24%, transparent 72%), linear-gradient(var(--lg-rim-angle, 135deg), rgba(255,255,255,0.18) 0%, transparent 42%, rgba(255,255,255,0.07) 100%)",
      boxShadow:
        "inset 0 1px 1px rgba(255,255,255,0.45), inset 0 -1px 1px rgba(0,0,0,0.14)",
      mixBlendMode: "screen",
    });
    this.el.appendChild(d);
    this._inner = d;
  }

  private _handleMutationRecords(records: MutationRecord[]) {
    if (this._isDestroyed || this._internalStyleDepth > 0) return;
    for (const rec of records) {
      if (
        rec.type === "attributes" &&
        (rec.attributeName === "class" ||
          rec.attributeName === "style" ||
          rec.attributeName === "data-lg-mask")
      ) {
        this._handleGeometryChange(false);
        return;
      }
    }
  }

  /**
   * Observe both border-box size changes and class/style/mask attribute changes
   * (e.g. border-radius or shape transitions without bounding-box size changes).
   */
  private _setupObservers() {
    this._resizeObserver = new ResizeObserver(() => {
      this._handleGeometryChange(true);
    });
    try {
      this._resizeObserver.observe(this.el, { box: "border-box" });
    } catch {
      this._resizeObserver.observe(this.el);
    }

    this._mutationObserver = new MutationObserver((records) => {
      this._handleMutationRecords(records);
    });
    this._mutationObserver.observe(this.el, {
      attributes: true,
      attributeFilter: ["class", "style", "data-lg-mask"],
    });
  }

  /**
   * Synchronously keep the SVG filter box & displacement scale aligned with live
   * element dimensions, then immediately re-compute SVG displacement maps and
   * refraction matrices without blocking or lagging.
   */
  private _handleGeometryChange(fromResizeObserver = false) {
    if (this._isDestroyed) return;
    this._withInternalStyle(() => this.configureElement());
    this.syncCssVariables();

    const { W, H, R } = this._getElementBox();

    if (
      this._filter &&
      (W !== this._lastFilterW || H !== this._lastFilterH)
    ) {
      this._filter.syncBounds(W, H);
      this._lastFilterW = W;
      this._lastFilterH = H;
      this._applyFilterScales(this.sp.refrScale.getValue());
    }

    const sig = this._computeSignature(W, H, R);
    if (sig === this._lastSig) return;
    this._lastSig = sig;
    this._scheduleRebuild(fromResizeObserver);
  }

  private _scheduleRebuild(immediate = false) {
    if (this._isDestroyed) return;

    if (this._isRebuilding) {
      this._pendingRebuild = true;
      return;
    }

    if (immediate) {
      void this._rebuild();
      return;
    }

    if (!this._rebuildQueued) {
      this._rebuildQueued = true;
      queueMicrotask(() => {
        this._rebuildQueued = false;
        if (!this._isDestroyed) {
          void this._rebuild();
        }
      });
    }
  }

  /**
   * Public rebuild alias — regenerates displacement and specular maps
   */
  async rebuild() {
    return this._rebuild();
  }

  /**
   * Rebuild the filter when element shape/size or options change.
   * Keeps the existing filter live during baking, bridges displacement scale
   * smoothly, and swaps on next paint frame so there is never a blank or broken frame.
   */
  async _rebuild() {
    if (this._isDestroyed) return;
    if (this._rebuildRaf) {
      cancelAnimationFrame(this._rebuildRaf);
      this._rebuildRaf = null;
    }
    if (this._isRebuilding) {
      this._pendingRebuild = true;
      return;
    }

    this._isRebuilding = true;
    this._pendingRebuild = false;

    try {
      this._withInternalStyle(() => this.configureElement());
      this.syncCssVariables();
      const { W, H, R } = this._getElementBox();
      this._lastSig = this._computeSignature(W, H, R);

      if (
        this._filter &&
        (W !== this._lastFilterW || H !== this._lastFilterH)
      ) {
        this._filter.syncBounds(W, H);
        this._lastFilterW = W;
        this._lastFilterH = H;
        this._applyFilterScales(this.sp.refrScale.getValue());
      }

      const seq = ++this._buildSeq;
      const nextFilter = await buildGlassFilterAsync(this.el, this.opts);
      if (this._isDestroyed || seq !== this._buildSeq) {
        nextFilter.svg.remove();
        return;
      }

      const liveBox = this._getElementBox();
      if (liveBox.W !== W || liveBox.H !== H) {
        nextFilter.syncBounds(liveBox.W, liveBox.H);
        this._lastFilterW = liveBox.W;
        this._lastFilterH = liveBox.H;
      } else {
        this._lastFilterW = W;
        this._lastFilterH = H;
      }

      const prevFilter = this._filter;
      const prevScale = this._lastAppliedBaseScale;
      this._filter = nextFilter;

      this._withInternalStyle(() => {
        this._ensureElementSetup();
        const bf = `url(#${nextFilter.id})`;
        this.el.style.backdropFilter = bf;
        this.el.style.setProperty("-webkit-backdrop-filter", bf);
      });

      const nextNominalScale =
        nextFilter.maxSafeScale *
        Math.tanh(
          (nextFilter.maxDisp * this.opts.refractionScale) /
            nextFilter.maxSafeScale
        );

      if (
        prevFilter &&
        prevScale !== undefined &&
        nextNominalScale > 0.01 &&
        Math.abs(prevScale - nextNominalScale) > 0.5 &&
        !this.opts.reducedMotion
      ) {
        const bridgedRatio = MathUtils.clamp(
          prevScale / nextNominalScale,
          0.25,
          2.5
        );
        this.sp.refrScale.setValue(bridgedRatio);
        this._applyFilterScales(bridgedRatio);
        this._kick();
      } else {
        this._applyFilterScales(this.sp.refrScale.getValue());
      }

      if (prevFilter && prevFilter !== nextFilter) {
        requestAnimationFrame(() => {
          prevFilter.svg.remove();
        });
      }
    } finally {
      this._isRebuilding = false;
      if (!this._isDestroyed) {
        const live = this._getElementBox();
        const liveSig = this._computeSignature(live.W, live.H, live.R);
        if (this._pendingRebuild || liveSig !== this._lastSig) {
          this._pendingRebuild = false;
          if (!this._rebuildRaf) {
            this._rebuildRaf = requestAnimationFrame(() => {
              this._rebuildRaf = null;
              void this._rebuild();
            });
          }
        }
      }
    }
  }

  /**
   * Aim the glass effects toward a point
   *
   * Sets spring targets for 3D tilt, shadow, and refraction intensity.
   * Normalized coordinates: (-1, -1) = top-left, (1, 1) = bottom-right
   *
   * @param nx Normalized X position (-1 to 1)
   * @param ny Normalized Y position (-1 to 1)
   */
  aim(nx: number, ny: number) {
    if (this._isDestroyed) return;
    this.syncCssVariables();
    const [ax, ay] = this.normalizeAim(nx, ny);

    // Reduced motion mode: apply changes instantly
    if (this.opts.reducedMotion) {
      this._withInternalStyle(() => {
        this.el.style.transform = this.computeTransform(
          ax * this.opts.magneticPull,
          ay * this.opts.magneticPull,
          ay * -this.opts.maxTilt,
          ax * this.opts.maxTilt
        );
        const sy = 12 + Math.abs(ay) * 14,
          sb = 18 + Math.abs(ay) * 22,
          sa = 0.18 + Math.abs(ay) * 0.14;
        this.el.style.boxShadow = `0 ${sy}px ${sb}px rgba(0,0,0,${sa})`;
      });
      if (this._filter?.mapElG) {
        this._applyFilterScales(1 + Math.sqrt(ax * ax + ay * ay) * 0.22);
      }
      return;
    }

    // Set spring targets for smooth animation
    this.sp.tiltX.setTarget(ay * -this.opts.maxTilt);
    this.sp.tiltY.setTarget(ax * this.opts.maxTilt);
    this.sp.transX.setTarget(ax * this.opts.magneticPull);
    this.sp.transY.setTarget(ay * this.opts.magneticPull);
    this.sp.contentX.setTarget(-ax * 5);
    this.sp.contentY.setTarget(-ay * 5);
    this.sp.lightX.setTarget(50 + ax * 60);
    this.sp.lightY.setTarget(50 + ay * 60);
    this.sp.shadowY.setTarget(12 + Math.abs(ay) * 14);
    this.sp.shadowBlur.setTarget(18 + Math.abs(ay) * 22);
    this.sp.shadowA.setTarget(0.18 + Math.abs(ay) * 0.14);
    this.sp.refrScale.setTarget(1 + Math.sqrt(ax * ax + ay * ay) * 0.22);
    this._kick();
  }

  /**
   * Reset the glass effects to rest position
   * Animate back to neutral tilt, default shadow, and normal refraction
   */
  rest() {
    if (this._isDestroyed) return;
    if (this.opts.reducedMotion) {
      this._withInternalStyle(() => {
        this.el.style.transform = this.computeTransform(0, 0, 0, 0);
        this.el.style.boxShadow = `0 4px 12px rgba(0,0,0,0.12)`;
      });
      if (this._filter?.mapElG) {
        this._applyFilterScales(1);
      }
      return;
    }

    this.sp.tiltX.setTarget(0);
    this.sp.tiltY.setTarget(0);
    this.sp.transX.setTarget(0);
    this.sp.transY.setTarget(0);
    this.sp.lightX.setTarget(50);
    this.sp.lightY.setTarget(-20);
    this.sp.contentX.setTarget(0);
    this.sp.contentY.setTarget(0);
    this.sp.shadowY.setTarget(4);
    this.sp.shadowBlur.setTarget(12);
    this.sp.shadowA.setTarget(0.12);
    this.sp.refrScale.setTarget(1);
    this._kick();
  }

  /**
   * Start animation loop if not already running
   * Uses requestAnimationFrame for smooth 60fps updates
   */
  private _kick() {
    if (!this._af && this._filter && !this._isDestroyed) {
      this.lastTime = performance.now();
      this._af = requestAnimationFrame((ts) => this._loop(ts));
    }
  }

  /**
   * Animation frame loop: update all springs and apply to DOM
   * Implements the main update-and-render cycle
   */
  private _loop(ts?: number) {
    if (this._isDestroyed) {
      this._af = null;
      return;
    }
    const now = ts || performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.032);
    this.lastTime = now;

    // Update all spring animations
    const rx = this.sp.tiltX.update(dt),
      ry = this.sp.tiltY.update(dt);
    const sy = this.sp.shadowY.update(dt),
      sb = this.sp.shadowBlur.update(dt),
      sa = this.sp.shadowA.update(dt);
    const rs = this.sp.refrScale.update(dt);

    const tx = this.sp.transX.update(dt);
    const ty = this.sp.transY.update(dt);

    const lx = this.sp.lightX.update(dt);
    const ly = this.sp.lightY.update(dt);

    // Keep spring settled state clean without detaching the inner layer from el
    this.sp.contentX.update(dt);
    this.sp.contentY.update(dt);

    this._withInternalStyle(() => {
      this.el.style.transform = this.computeTransform(tx, ty, rx, ry);
      this.el.style.boxShadow = `0 ${sy.toFixed(2)}px ${sb.toFixed(
        2
      )}px rgba(0,0,0,${sa.toFixed(3)})`;
    });

    if (this._inner) {
      this._inner.style.setProperty("--lg-spot-x", `${lx}%`);
      this._inner.style.setProperty("--lg-spot-y", `${ly}%`);
      const rimDeg = (Math.atan2(ly - 50, lx - 50) * 180) / Math.PI + 90;
      this._inner.style.setProperty("--lg-rim-angle", `${rimDeg.toFixed(1)}deg`);
    }
    if (this._filter?.mapElG) {
      this._applyFilterScales(rs);
    }
    if (!Object.values(this.sp).every((s) => s.isSettled())) {
      this._af = requestAnimationFrame((ts) => this._loop(ts));
    } else {
      this._af = null;
    }
  }

  /**
   * Apply per-channel prism dispersion scales softly bounded to the element's geometry
   * so refracted rays never overshoot out of the backdrop filter box.
   */
  private _applyFilterScales(rs: number): void {
    if (!this._filter?.mapElG) return;
    const maxSafe = this._filter.maxSafeScale;
    const softClamp = (raw: number) => maxSafe * Math.tanh(raw / maxSafe);

    const baseScale = softClamp(
      this._filter.maxDisp * this.opts.refractionScale * rs
    );
    this._lastAppliedBaseScale = baseScale;
    const dispSpread = Math.min(0.24, this.opts.aberration * 0.12);

    this._filter.mapElR?.setAttribute(
      "scale",
      (baseScale * (1 - dispSpread)).toString()
    );
    this._filter.mapElG?.setAttribute("scale", baseScale.toString());
    this._filter.mapElB?.setAttribute(
      "scale",
      softClamp(baseScale * (1 + dispSpread)).toString()
    );
  }

  /**
   * Detach observers and animation loop without stripping the active backdrop filter
   * or inner sheen layer, returning the current filter so a replacement shape instance
   * can keep the glass rendered continuously until its new filter is ready.
   */
  releaseForReplacement(): FilterCacheResult | undefined {
    this._isDestroyed = true;
    this._buildSeq++;
    if (this._af) {
      cancelAnimationFrame(this._af);
      this._af = null;
    }
    if (this._rebuildRaf) {
      cancelAnimationFrame(this._rebuildRaf);
      this._rebuildRaf = null;
    }
    this._resizeObserver?.disconnect();
    this._mutationObserver?.disconnect();
    const handedOff = this._filter;
    this._filter = undefined;
    return handedOff;
  }

  /**
   * Temporarily reuse a filter handed off from a previous surface instance on the
   * same element until this instance's async filter build completes.
   */
  adoptPlaceholderFilter(filter: FilterCacheResult): void {
    if (this._isDestroyed) {
      filter.svg.remove();
      return;
    }
    if (!this._filter) {
      const { W, H } = this._getElementBox();
      filter.syncBounds(W, H);
      this._filter = filter;
      this._lastFilterW = W;
      this._lastFilterH = H;
      this._withInternalStyle(() => {
        this._ensureElementSetup();
        const bf = `url(#${filter.id})`;
        this.el.style.backdropFilter = bf;
        this.el.style.setProperty("-webkit-backdrop-filter", bf);
      });
      this._applyFilterScales(this.sp.refrScale.getValue());
    } else {
      filter.svg.remove();
    }
  }

  /**
   * Clean up and destroy this glass instance
   * Cancels animations, removes DOM changes, disconnects observers
   */
  destroy() {
    this._isDestroyed = true;
    this._buildSeq++;
    if (this._af) {
      cancelAnimationFrame(this._af);
      this._af = null;
    }
    if (this._rebuildRaf) {
      cancelAnimationFrame(this._rebuildRaf);
      this._rebuildRaf = null;
    }
    this._resizeObserver?.disconnect();
    this._mutationObserver?.disconnect();
    this._filter?.svg.remove();
    this._filter = undefined;
    this._inner?.remove();
    this._inner = undefined;
    this.el.removeAttribute("data-lg-surface");
    this._withInternalStyle(() => {
      this.el.style.backdropFilter = "";
      this.el.style.removeProperty("-webkit-backdrop-filter");
      this.el.style.transform = "";
      this.el.style.boxShadow = "";
    });
  }
}
