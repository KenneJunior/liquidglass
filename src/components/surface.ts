/**
 * Per-element glass surface class
 *
 * Manages all aspects of a glass effects on one DOM element:
 * - Animation state (spring-based physics including press depth)
 * - SVG filter attachment and zero-flicker live updates
 * - Resize & attribute observation and recomputation
 * - 3D tilt transforms based on pointer position
 * - Inner shine layer rendering
 */

import type {
  FilterCacheResult,
  GlassShape,
  LiquidGlassOptions,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import {
  buildGlassFilterAsync,
  computeActiveFilterStages,
  releaseFilterResult,
} from "./filters.ts";
import { serializeOpticalMapKey } from "../core/LruCache.ts";
import { MathUtils } from "../core/Mathutils.ts";
import {
  computeCardHoverGlow,
  computeChromaticScales,
  computeFluidElasticDeform,
  computeSafeChromaticSpread,
  computeTiltSpringProfile,
  type FluidElasticDeform,
  supportsSvgBackdropFilter,
} from "../core/OpticsMath.ts";
import {
  getRuntimeResolvedTier,
  isEcoTierActive,
  isReducedMotionActive,
} from "../core/PerformanceUtils.ts";
import {
  computeEcoRefractionProfile,
  computeFallbackLensStyle,
  computeScaledBakeDimensions,
  detectBackdropEngine,
  getSimulatedBackdropEngine,
  resolveEffectiveBackdropEngine,
  shouldUseFallbackBackdrop,
} from "../core/RefractionFallback.ts";
import {
  computeCausticLayerCss,
  computeCausticProjection,
  DEFAULT_LIGHT_SOURCE,
} from "../core/CausticsUtils.ts";
import { Spring } from "../core/Spring.ts";
import {
  getSharedGrainTextureUrl,
  sharedRafTicker,
  sharedResizeObserver,
  shouldUseChromaticFilter,
} from "../core/RuntimeScheduler.ts";

export class LiquidGlassSurface {
  protected readonly el: HTMLElement;
  protected jsOptions: LiquidGlassOptions;
  private _unsubscribeRaf: (() => void) | null = null;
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
    scale: Spring;
    hoverGlow: Spring;
    pressSquish: Spring;
    stretchX: Spring;
    stretchY: Spring;
  };
  protected _inner?: HTMLDivElement;
  private _causticLayer?: HTMLDivElement;
  private _fallbackLens?: HTMLDivElement;
  private _fallbackPrism?: HTMLDivElement;
  private _fallbackBevel?: HTMLDivElement;
  private _fallbackGrain?: HTMLDivElement;
  private _filter?: FilterCacheResult;
  private _unobserveResize?: () => void;
  private _mutationObserver?: MutationObserver;
  private _intersectionObserver?: IntersectionObserver;
  private _isVisible = true;
  private _dirtyWhileHidden = false;
  private _internalStyleDepth = 0;
  private _lastFilterW?: number;
  private _lastFilterH?: number;
  private _lastSig = "";
  private _lastAppliedBaseScale?: number;
  private _isRebuilding = false;
  private _pendingRebuild = false;
  private _rebuildQueued = false;
  private _rebuildRaf: number | null = null;
  private _resizeRebuildTimer: number | null = null;
  private _isDestroyed = false;
  private static readonly _supportsSvgBackdrop: boolean =
    supportsSvgBackdropFilter();

  private static _shouldUseFallback(): boolean {
    return shouldUseFallbackBackdrop(LiquidGlassSurface._supportsSvgBackdrop);
  }

  private _isPressed = false;
  private _isHovered = false;
  private _pressOriginNx = 0;
  private _pressOriginNy = 0;
  private _lastAimNx = 0;
  private _lastAimNy = 0;
  private _lastAimTime = 0;
  private _pressTimer: number | null = null;
  private _buildSeq = 0;
  private _orbitGlow: {
    lx: number;
    ly: number;
    alpha: number;
    rimDeg: number;
    spotX: number;
    spotY: number;
    pulseGlow: number;
  } | null = null;

  private readonly _onPointerDownBound: (e: PointerEvent) => void;
  private readonly _onPointerUpBound: () => void;
  private readonly _onPointerEnterBound: () => void;
  private readonly _onPointerLeaveBound: () => void;
  private readonly _onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly _onVisibilityChangeBound: () => void;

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
    this._unsubscribeRaf = null;
    this.lastTime = performance.now();

    this._withInternalStyle(() => this.configureElement());
    this.syncCssVariables();

    const motionScale = this.opts.reducedMotion ? 50 : 1;
    const tiltProfile = computeTiltSpringProfile(
      this.opts.tiltStiffness,
      this.opts.tiltDamping,
      this.opts.reducedMotion
    );
    this.sp = {
      tiltX: new Spring(0, tiltProfile.activeStiffness, tiltProfile.activeDamping),
      tiltY: new Spring(0, tiltProfile.activeStiffness, tiltProfile.activeDamping),
      transX: new Spring(
        0,
        Math.max(110 / motionScale, tiltProfile.activeStiffness * 1.15),
        Math.max(16, tiltProfile.activeDamping)
      ),
      transY: new Spring(
        0,
        Math.max(110 / motionScale, tiltProfile.activeStiffness * 1.15),
        Math.max(16, tiltProfile.activeDamping)
      ),
      lightX: new Spring(50, 300 / motionScale, 26),
      lightY: new Spring(-20, 300 / motionScale, 26),
      contentX: new Spring(0, 10 / motionScale, 24),
      contentY: new Spring(0, 20 / motionScale, 24),
      shadowY: new Spring(4, 380 / motionScale, 26),
      shadowBlur: new Spring(12, 380 / motionScale, 26),
      shadowA: new Spring(0.12, 200 / motionScale, 18),
      refrScale: new Spring(1, 380 / motionScale, 26),
      scale: new Spring(1, 420 / motionScale, 16),
      hoverGlow: new Spring(0, 320 / motionScale, 15),
      pressSquish: new Spring(0, 480 / motionScale, 15),
      stretchX: new Spring(0, 340 / motionScale, 16),
      stretchY: new Spring(0, 340 / motionScale, 16),
    };

    this._onPointerDownBound = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (
        !this._hasHoverMotion() &&
        !this._wantsRefraction() &&
        (this.opts.hoverGlow ?? 0) <= 0.005
      ) {
        return;
      }
      const rect = this.el.getBoundingClientRect();
      const nx =
        rect.width > 0
          ? MathUtils.clamp(
              (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2),
              -1,
              1
            )
          : 0;
      const ny =
        rect.height > 0
          ? MathUtils.clamp(
              (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2),
              -1,
              1
            )
          : 0;
      this.press(nx, ny);
    };
    this._onPointerUpBound = () => {
      if (this._isPressed) this.release();
    };
    this._onPointerEnterBound = () => {
      this._setHovered(true);
    };
    this._onPointerLeaveBound = () => {
      this._setHovered(false);
    };
    this._onKeyDownBound = (e: KeyboardEvent) => {
      if (this._isDestroyed) return;
      if (e.key === "Enter" || e.key === " ") {
        if (e.key === " ") e.preventDefault();
        this.press();
        if (this._pressTimer !== null) {
          window.clearTimeout(this._pressTimer);
        }
        this._pressTimer = window.setTimeout(() => {
          this._pressTimer = null;
          this.release();
        }, 130);
        if (
          e.key === " " &&
          this.el.tagName !== "BUTTON" &&
          this.el.tagName !== "A"
        ) {
          this.el.click();
        }
      }
    };
    this._onVisibilityChangeBound = () => {
      if (this._isDestroyed) return;
      if (typeof document !== "undefined" && document.hidden) {
        this._stopLoop();
        return;
      }
      if (this._isVisible) {
        this._flushIfDirty();
        if (!Object.values(this.sp).every((s) => s.isSettled())) {
          this._kick();
        }
      }
    };

    const initialBox = this._getElementBox();
    this._lastFilterW = initialBox.W;
    this._lastFilterH = initialBox.H;
    this._lastSig = this._computeSignature(initialBox.W, initialBox.H, initialBox.R);

    this._setupObservers();
    this._bindInteractionEvents();
    this._initAsync();
  }

  protected getShapeType(): GlassShape {
    return this.jsOptions.shape ?? "auto";
  }

  protected getDefaultDomeCurvature(): number | undefined {
    return undefined;
  }

  protected getDefaultCornerSmoothing(): number {
    return 2.6;
  }

  protected getDefaultTiltStiffness(): number {
    return 180;
  }

  protected getDefaultTiltDamping(): number {
    return 25;
  }

  protected configureElement(): void {}

  protected normalizeAim(nx: number, ny: number): [number, number] {
    return [nx, ny];
  }

  protected getPerspectivePx(): number {
    return 900;
  }

  protected computeTransform(
    tx: number,
    ty: number,
    rx: number,
    ry: number,
    scale = 1,
    deform?: FluidElasticDeform
  ): string {
    const base = `perspective(${this.getPerspectivePx()}px) translate3d(${tx.toFixed(
      2
    )}px, ${ty.toFixed(2)}px, 0) rotateX(${rx.toFixed(
      2
    )}deg) rotateY(${ry.toFixed(2)}deg)`;

    if (!deform) {
      return `${base} scale(${scale.toFixed(4)})`;
    }

    const pressScale =
      Math.abs(deform.pressSx - 1) > 0.0004 || Math.abs(deform.pressSy - 1) > 0.0004
        ? ` scale(${deform.pressSx.toFixed(4)}, ${deform.pressSy.toFixed(4)})`
        : "";

    if (Math.abs(deform.dragMajor - deform.dragMinor) > 0.0005) {
      const ang = deform.angleDeg.toFixed(2);
      return `${base}${pressScale} rotateZ(${ang}deg) scale(${deform.dragMajor.toFixed(
        4
      )}, ${deform.dragMinor.toFixed(4)}) rotateZ(${(-deform.angleDeg).toFixed(2)}deg)`;
    }

    return `${base}${pressScale} scale(${deform.dragMajor.toFixed(4)})`;
  }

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
        this.jsOptions.maxTilt ?? 0
      ),
      tiltStiffness: MathUtils.getCssVar(
        this.el,
        "--lg-tilt-stiffness",
        this.jsOptions.tiltStiffness ?? this.getDefaultTiltStiffness()
      ),
      tiltDamping: MathUtils.getCssVar(
        this.el,
        "--lg-tilt-damping",
        this.jsOptions.tiltDamping ?? this.getDefaultTiltDamping()
      ),
      reducedMotion:
        this.jsOptions.reducedMotion ?? isReducedMotionActive(),
      aberration: MathUtils.getCssVar(
        this.el,
        "--lg-aberration",
        this.jsOptions.aberration ?? 0
      ),
      magneticPull: MathUtils.getCssVar(
        this.el,
        "--lg-magnetic-pull",
        this.jsOptions.magneticPull ?? 0
      ),
      elasticity: MathUtils.getCssVar(
        this.el,
        "--lg-elasticity",
        this.jsOptions.elasticity ?? 0
      ),
      hoverGlow: MathUtils.getCssVar(
        this.el,
        "--lg-hover-glow",
        this.jsOptions.hoverGlow ?? 0
      ),
      caustics: MathUtils.getCssVar(
        this.el,
        "--lg-caustics",
        this.jsOptions.caustics ?? 0
      ),
      backdrop: {
        blur: MathUtils.getCssVar(
          this.el,
          "--lg-blur",
          this.jsOptions.backdrop?.blur ?? 0
        ),
        saturation: MathUtils.getCssVar(
          this.el,
          "--lg-saturation",
          this.jsOptions.backdrop?.saturation ?? 1
        ),
        brightness: MathUtils.getCssVar(
          this.el,
          "--lg-brightness",
          this.jsOptions.backdrop?.brightness ?? 1.0
        ),
        grain: MathUtils.getCssVar(
          this.el,
          "--lg-grain",
          this.jsOptions.backdrop?.grain ?? 0
        ),
      },
    };
    const hgLevel = this.opts.hoverGlow ?? 0;
    if (hgLevel <= 0.005) {
      this.el.setAttribute("data-lg-hover-glow", "off");
    } else if (hgLevel >= 1.35) {
      this.el.setAttribute("data-lg-hover-glow", "intense");
    } else {
      this.el.removeAttribute("data-lg-hover-glow");
    }
  }

  private _applyTiltPhysicsMode(mode: "active" | "rest"): void {
    if (!this.sp) return;
    const motionScale = this.opts.reducedMotion ? 50 : 1;
    const profile = computeTiltSpringProfile(
      this.opts.tiltStiffness,
      this.opts.tiltDamping,
      this.opts.reducedMotion
    );
    const k = mode === "active" ? profile.activeStiffness : profile.restStiffness;
    const d = mode === "active" ? profile.activeDamping : profile.restDamping;
    this.sp.tiltX.setPhysics(k, d);
    this.sp.tiltY.setPhysics(k, d);
    this.sp.transX.setPhysics(
      Math.max(100 / motionScale, k * 1.15),
      Math.max(16, d)
    );
    this.sp.transY.setPhysics(
      Math.max(100 / motionScale, k * 1.15),
      Math.max(16, d)
    );
  }

  /**
   * Apply dynamic optical parameters (blur, saturation, brightness, grain,
   * specularAlpha, refractionScale, aberration) directly to the active SVG
   * filter and sheen layer in place, avoiding expensive displacement-map re-baking.
   */
  private _isRenderable(): boolean {
    if (!this._isVisible) return false;
    if (typeof document !== "undefined" && document.hidden) return false;
    return true;
  }

  private _wantsChromatic(tier: "eco" | "ultra"): boolean {
    return shouldUseChromaticFilter({
      tier,
      aberration: this.opts.aberration,
      isHovered: this._isHovered,
      isPressed: this._isPressed,
    });
  }

  private _wantsRefraction(): boolean {
    return Math.abs(this.opts.refractionScale ?? 0) > 0.001;
  }

  private _wantsElasticity(): boolean {
    return (this.opts.elasticity ?? 0) > 0.005;
  }

  private _wantsHoverGlow(): boolean {
    return (this.opts.hoverGlow ?? 0) > 0.005;
  }

  private _wantsCaustics(): boolean {
    return (this.opts.caustics ?? 0) > 0.01;
  }

  private _wantsInnerLayer(): boolean {
    return (
      (this.opts.specularAlpha ?? 0) > 0.005 ||
      this._wantsHoverGlow() ||
      Boolean(this._orbitGlow)
    );
  }

  private _hasHoverMotion(): boolean {
    return (
      this.opts.maxTilt > 0.001 ||
      this.opts.magneticPull > 0.001 ||
      this._wantsElasticity()
    );
  }

  /**
   * Returns true only when at least one pointer-reactive optical or physics
   * effect is enabled. When false, global pointer tracking skips this surface
   * completely (no getBoundingClientRect, no aim/rest, no rAF).
   */
  public wantsPointerTracking(): boolean {
    return (
      this._hasHoverMotion() ||
      this._wantsHoverGlow() ||
      this._wantsCaustics() ||
      (this.opts.specularAlpha ?? 0) > 0.005 ||
      this._wantsRefraction() ||
      Boolean(this._orbitGlow)
    );
  }

  private _activeStages(tier: "eco" | "ultra" = getRuntimeResolvedTier()) {
    return computeActiveFilterStages(
      this.opts,
      tier,
      this._wantsChromatic(tier)
    );
  }

  private _syncChromaticTopologyIfNeeded(): void {
    if (this._isDestroyed || LiquidGlassSurface._shouldUseFallback()) return;
    if (!this._filter || !this._filter.hasRefraction) return;
    const activeTier = getRuntimeResolvedTier();
    if (activeTier !== "ultra" || this.opts.aberration <= 0.001) return;
    const wantsChromatic = this._wantsChromatic(activeTier);
    if (this._filter.isChromatic !== wantsChromatic) {
      this._scheduleRebuild(false);
    }
  }

  private _flushIfDirty(): void {
    if (!this._dirtyWhileHidden || this._isDestroyed || !this._isRenderable()) {
      return;
    }
    this._dirtyWhileHidden = false;
    this.refreshLiveVars();
  }

  private _stopLoop(): void {
    if (this._unsubscribeRaf) {
      this._unsubscribeRaf();
      this._unsubscribeRaf = null;
    }
  }

  refreshLiveVars(): void {
    if (this._isDestroyed) return;
    if (!this._isRenderable()) {
      this._dirtyWhileHidden = true;
      return;
    }
    this.syncCssVariables();
    if (this._hasHoverMotion()) {
      this._applyTiltPhysicsMode(this._isHovered ? "active" : "rest");
    }
    if (this.opts.reducedMotion && this.sp && !this._isHovered) {
      this.sp.tiltX.setValue(0);
      this.sp.tiltY.setValue(0);
      this.sp.transX.setValue(0);
      this.sp.transY.setValue(0);
      this.sp.hoverGlow.setValue(0);
      this._withInternalStyle(() => {
        if (this.el.style.transform) {
          this.el.style.transform = this.computeTransform(0, 0, 0, 0, 1);
        }
      });
    }
    this._withInternalStyle(() => {
      this._syncOptionalLayersAndStyles();
    });
    this._applyLiveFilterParams();

    if (LiquidGlassSurface._shouldUseFallback()) {
      this._applyBackdropCss();
      return;
    }

    const activeTier = getRuntimeResolvedTier();
    const stages = this._activeStages(activeTier);
    const { W, H, R } = this._getElementBox();
    const sig = this._computeSignature(W, H, R);

    if (!stages.hasAny) {
      this._lastSig = sig;
      if (this._filter) {
        this._buildSeq++;
        releaseFilterResult(this._filter);
        this._filter = undefined;
        this._lastFilterW = undefined;
        this._lastFilterH = undefined;
      }
      this._applyBackdropCss();
      return;
    }

    const topologyChanged =
      this._filter === undefined ||
      this._filter.tier !== activeTier ||
      this._filter.isChromatic !== stages.isChromatic ||
      this._filter.isFrosted !== stages.hasGrain ||
      Boolean(this._filter.hasBlur) !== stages.hasBlur ||
      Boolean(this._filter.hasSaturation) !== stages.hasSaturation ||
      Boolean(this._filter.hasBrightness) !== stages.hasBrightness ||
      Boolean(this._filter.hasRefraction) !== stages.hasRefraction ||
      Boolean(this._filter.hasSpecular) !== stages.hasSpecular;

    if (sig !== this._lastSig || topologyChanged) {
      this._lastSig = sig;
      this._scheduleRebuild(false);
    }
  }

  /**
   * Update JS options on an existing surface.
   * Dynamic optics & interaction parameters apply in-place with zero flicker;
   * refractive/shape geometry changes trigger an async filter rebuild.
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
    this.refreshLiveVars();
  }

  private _resolveFallbackTheme(): "dark" | "light" {
    const themed = this.el.closest(".lg-light, .lg-dark, [data-lg-theme]");
    if (themed) {
      if (
        themed.classList.contains("lg-light") ||
        themed.getAttribute("data-lg-theme") === "light"
      ) {
        return "light";
      }
      if (
        themed.classList.contains("lg-dark") ||
        themed.getAttribute("data-lg-theme") === "dark"
      ) {
        return "dark";
      }
      if (
        themed.getAttribute("data-lg-theme") === "auto" &&
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-color-scheme: light)").matches
      ) {
        return "light";
      }
    }
    return "dark";
  }

  private _removeFallbackLayers(): void {
    if (this._fallbackLens) {
      this._fallbackLens.remove();
      this._fallbackLens = undefined;
    }
    if (this._fallbackPrism) {
      this._fallbackPrism.remove();
      this._fallbackPrism = undefined;
    }
    if (this._fallbackBevel) {
      this._fallbackBevel.remove();
      this._fallbackBevel = undefined;
    }
    if (this._fallbackGrain) {
      this._fallbackGrain.remove();
      this._fallbackGrain = undefined;
    }
    this.el.removeAttribute("data-lg-fallback-mode");
    this.el.removeAttribute("data-lg-fallback-engine");
    this.el.removeAttribute("data-lg-fallback-simulated");
  }

  private _ensureFallbackLayers(): void {
    if (!this._fallbackLens || !this._fallbackLens.isConnected) {
      const lens = document.createElement("div");
      lens.className = "lg-fallback-lens";
      lens.setAttribute("aria-hidden", "true");
      lens.style.cssText = [
        "position:absolute",
        "inset:-2px",
        "border-radius:inherit",
        "pointer-events:none",
        "z-index:0",
        "box-sizing:border-box",
        "border-style:solid",
        "border-color:transparent",
        "will-change:transform",
        "-webkit-mask:linear-gradient(#000 0 0) border-box,linear-gradient(#000 0 0) padding-box",
        "-webkit-mask-composite:xor",
        "mask:linear-gradient(#000 0 0) border-box,linear-gradient(#000 0 0) padding-box",
        "mask-composite:exclude",
      ].join(";");
      this.el.insertBefore(lens, this.el.firstChild);
      this._fallbackLens = lens;
    }
    if (!this._fallbackPrism || !this._fallbackPrism.isConnected) {
      const prism = document.createElement("div");
      prism.className = "lg-fallback-prism";
      prism.setAttribute("aria-hidden", "true");
      prism.style.cssText = [
        "position:absolute",
        "inset:0",
        "border-radius:inherit",
        "pointer-events:none",
        "z-index:1",
        "mix-blend-mode:screen",
      ].join(";");
      this.el.insertBefore(prism, this._fallbackLens.nextSibling);
      this._fallbackPrism = prism;
    }
    if (!this._fallbackBevel || !this._fallbackBevel.isConnected) {
      const bevel = document.createElement("div");
      bevel.className = "lg-fallback-bevel";
      bevel.setAttribute("aria-hidden", "true");
      bevel.style.cssText = [
        "position:absolute",
        "inset:0",
        "border-radius:inherit",
        "padding:1.5px",
        "box-sizing:border-box",
        "pointer-events:none",
        "z-index:2",
        "transform:translateZ(0)",
        "-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0)",
        "-webkit-mask-composite:xor",
        "mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0)",
        "mask-composite:exclude",
      ].join(";");
      this.el.insertBefore(bevel, this._fallbackPrism.nextSibling);
      this._fallbackBevel = bevel;
    }
    if (!this._fallbackGrain || !this._fallbackGrain.isConnected) {
      const grain = document.createElement("div");
      grain.className = "lg-fallback-grain";
      grain.setAttribute("aria-hidden", "true");
      const grainUrl = getSharedGrainTextureUrl();
      grain.style.cssText = [
        "position:absolute",
        "inset:0",
        "border-radius:inherit",
        "pointer-events:none",
        "z-index:1",
        "opacity:0",
        "mix-blend-mode:overlay",
        ...(grainUrl ? [`background-image:url("${grainUrl}")`] : []),
        "background-size:96px 96px",
      ].join(";");
      this.el.insertBefore(grain, this._fallbackBevel.nextSibling);
      this._fallbackGrain = grain;
    }
  }

  private _updateFallbackLensVisuals(aimX = 0, aimY = -0.35): void {
    const stages = this._activeStages(getRuntimeResolvedTier());
    if (!stages.hasAny) {
      this._removeFallbackLayers();
      this.el.style.backdropFilter = "";
      this.el.style.removeProperty("-webkit-backdrop-filter");
      this.el.removeAttribute("data-lg-refraction");
      this.el.removeAttribute("data-lg-tier");
      return;
    }
    this._ensureFallbackLayers();
    const { W, H } = this._getElementBox();
    const minDim = W > 0 && H > 0 ? Math.min(W, H) : undefined;
    const theme = this._resolveFallbackTheme();
    const engine = resolveEffectiveBackdropEngine(detectBackdropEngine());
    const ecoActive = isEcoTierActive();
    const lensStyle = computeFallbackLensStyle({
      blur: Math.max(0, this.opts.backdrop.blur ?? 0),
      saturation: Math.max(0, this.opts.backdrop.saturation ?? 1),
      brightness: Math.max(0, this.opts.backdrop.brightness ?? 1.0),
      refractiveIndex: this.opts.refractiveIndex ?? 1.5,
      refractionScale: this.opts.refractionScale ?? 1.2,
      bezelWidth: this.opts.bezelWidth ?? 20,
      glassThickness: this.opts.glassThickness ?? 110,
      specularAlpha: this.opts.specularAlpha ?? 0.65,
      aberration: ecoActive ? 0 : this.opts.aberration ?? 0,
      grain: ecoActive ? 0 : this.opts.backdrop.grain ?? 0,
      elementMinDim: minDim,
      theme,
      aimX,
      aimY,
      engine,
    });

    if (this._fallbackLens) {
      this._fallbackLens.style.borderWidth = `${lensStyle.ringBorderWidthPx}px`;
      this._fallbackLens.style.backdropFilter = lensStyle.rimBackdropFilter;
      this._fallbackLens.style.setProperty(
        "-webkit-backdrop-filter",
        lensStyle.rimBackdropFilter
      );
      this._fallbackLens.style.boxShadow = lensStyle.meniscusShadow;
      this._fallbackLens.style.transform = `translate3d(${lensStyle.parallaxX}px, ${lensStyle.parallaxY}px, 0) scale(${lensStyle.rimScale})`;
    }
    if (this._fallbackPrism) {
      this._fallbackPrism.style.background = lensStyle.prismGradient;
      this._fallbackPrism.style.boxShadow = lensStyle.rimBoxShadow;
      this._fallbackPrism.style.mixBlendMode = theme === "light" ? "soft-light" : "screen";
    }
    if (this._fallbackBevel) {
      this._fallbackBevel.style.background = lensStyle.bevelGradient;
    }
    if (this._fallbackGrain) {
      this._fallbackGrain.style.opacity = String(lensStyle.grainOpacity);
    }
    this.el.style.backdropFilter = lensStyle.baseBackdropFilter;
    this.el.style.setProperty(
      "-webkit-backdrop-filter",
      lensStyle.baseBackdropFilter
    );
  }

  private _applyBackdropCss(): void {
    this._withInternalStyle(() => {
      const maskUrl = this.el.getAttribute("data-lg-mask");
      const s = this.el.style as CSSStyleDeclaration & {
        webkitMaskImage?: string;
        webkitMaskSize?: string;
        webkitMaskPosition?: string;
        webkitMaskRepeat?: string;
      };
      const useFallback = LiquidGlassSurface._shouldUseFallback();
      const applyMask = () => {
        if (maskUrl) {
          const nextMask = `url("${maskUrl}")`;
          if (s.maskImage !== nextMask) s.maskImage = nextMask;
          if (s.webkitMaskImage !== nextMask) s.webkitMaskImage = nextMask;
          if (s.maskSize !== "contain") s.maskSize = "contain";
          if (s.webkitMaskSize !== "contain") s.webkitMaskSize = "contain";
          if (s.maskPosition !== "center") s.maskPosition = "center";
          if (s.webkitMaskPosition !== "center") s.webkitMaskPosition = "center";
          if (s.maskRepeat !== "no-repeat") s.maskRepeat = "no-repeat";
          if (s.webkitMaskRepeat !== "no-repeat") s.webkitMaskRepeat = "no-repeat";
        } else if (s.maskImage || s.webkitMaskImage) {
          s.maskImage = "";
          s.webkitMaskImage = "";
          s.maskSize = "";
          s.webkitMaskSize = "";
          s.maskPosition = "";
          s.webkitMaskPosition = "";
          s.maskRepeat = "";
          s.webkitMaskRepeat = "";
        }
      };

      if (!useFallback && this._filter) {
        this._removeFallbackLayers();
        this.el.removeAttribute("data-lg-fallback-mode");
        this.el.removeAttribute("data-lg-fallback-engine");
        this.el.removeAttribute("data-lg-fallback-simulated");
        const bf = `url(#${this._filter.id})`;
        this.el.style.backdropFilter = bf;
        this.el.style.setProperty("-webkit-backdrop-filter", bf);
        const ecoActive = isEcoTierActive();
        this.el.setAttribute("data-lg-tier", ecoActive ? "eco" : "ultra");
        this.el.setAttribute(
          "data-lg-refraction",
          this._filter.hasRefraction
            ? ecoActive
              ? "svg-eco"
              : "svg-ultra"
            : ecoActive
              ? "svg-eco-no-disp"
              : "svg-ultra-no-disp"
        );
      } else if (!useFallback) {
        this._removeFallbackLayers();
        this.el.style.backdropFilter = "";
        this.el.style.removeProperty("-webkit-backdrop-filter");
        this.el.removeAttribute("data-lg-refraction");
        this.el.removeAttribute("data-lg-tier");
        this.el.removeAttribute("data-lg-fallback-mode");
        this.el.removeAttribute("data-lg-fallback-engine");
        this.el.removeAttribute("data-lg-fallback-simulated");
        applyMask();
      } else {
        const stages = this._activeStages(getRuntimeResolvedTier());
        if (!stages.hasAny) {
          this._removeFallbackLayers();
          this.el.style.backdropFilter = "";
          this.el.style.removeProperty("-webkit-backdrop-filter");
          this.el.removeAttribute("data-lg-refraction");
          this.el.removeAttribute("data-lg-tier");
          this.el.removeAttribute("data-lg-fallback-mode");
          this.el.removeAttribute("data-lg-fallback-engine");
          this.el.removeAttribute("data-lg-fallback-simulated");
          applyMask();
          return;
        }
        const simulated = getSimulatedBackdropEngine();
        const engine = resolveEffectiveBackdropEngine(detectBackdropEngine());
        this.el.setAttribute("data-lg-tier", "fallback");
        this.el.setAttribute("data-lg-fallback-mode", "lens-rim");
        this.el.setAttribute("data-lg-fallback-engine", engine);
        if (simulated !== null && simulated !== "chromium-svg") {
          this.el.setAttribute("data-lg-fallback-simulated", "true");
        } else {
          this.el.removeAttribute("data-lg-fallback-simulated");
        }
        this.el.setAttribute("data-lg-refraction", "lens-rim");
        this._updateFallbackLensVisuals(this._lastAimNx, this._lastAimNy);
        applyMask();
      }
    });
  }

  private _applyLiveFilterParams(): void {
    const wantsInner = this._wantsInnerLayer();
    const wantsGlow = this._wantsHoverGlow();
    const useOrbit = Boolean(this._orbitGlow) && !this._isHovered;
    const needsGlowMath =
      useOrbit || wantsGlow || (this.opts.specularAlpha ?? 0) > 0.005;
    const glow = needsGlowMath
      ? computeCardHoverGlow(
          this.sp ? this.sp.hoverGlow.getValue() : 0,
          this.sp ? this.sp.shadowY.getValue() : 4,
          this.sp ? this.sp.shadowBlur.getValue() : 12,
          this.sp ? this.sp.shadowA.getValue() : 0.12,
          this.opts.specularAlpha,
          this.opts.hoverGlow ?? 0
        )
      : null;

    if (wantsInner && this._inner && glow) {
      const innerOpacity = MathUtils.clamp(
        0.38 + this.opts.specularAlpha * 0.62 + glow.innerOpacityBoost,
        0.2,
        1
      );
      this._inner.style.opacity = innerOpacity.toFixed(3);
    }

    if (this._wantsCaustics()) {
      this._updateCausticLayer(
        this._lastAimNx,
        this._lastAimNy,
        this.sp ? this.sp.tiltX.getValue() : 0,
        this.sp ? this.sp.tiltY.getValue() : 0
      );
    } else if (this._causticLayer) {
      this._causticLayer.remove();
      this._causticLayer = undefined;
      this.el.removeAttribute("data-lg-caustics");
    }

    if (LiquidGlassSurface._shouldUseFallback()) {
      this._withInternalStyle(() => {
        this._updateFallbackLensVisuals(this._lastAimNx, this._lastAimNy);
      });
      return;
    }
    if (!this._filter) return;

    const svg = this._filter.svg;
    if (this._filter.hasBlur) {
      const blurEl = svg.querySelector("feGaussianBlur");
      blurEl?.setAttribute("stdDeviation", String(this.opts.backdrop.blur));
    }

    if (this._filter.hasSaturation) {
      const satEl = svg.querySelector('feColorMatrix[type="saturate"]');
      satEl?.setAttribute("values", String(this.opts.backdrop.saturation));
    }

    if (this._filter.hasBrightness) {
      const brightFuncs = svg.querySelectorAll(
        'feComponentTransfer[result="brightened"] > feFuncR, feComponentTransfer[result="brightened"] > feFuncG, feComponentTransfer[result="brightened"] > feFuncB'
      );
      brightFuncs.forEach((fn) =>
        fn.setAttribute("slope", String(this.opts.backdrop.brightness))
      );
    }

    if (this._filter.isFrosted) {
      this._filter.setFrostedGrain(
        this.opts.backdrop.grain ?? 0,
        this.opts.backdrop.blur ?? 0
      );
    }
    if (this._filter.hasSpecular) {
      if (useOrbit) {
        this._applyOrbitVisuals();
      } else if (glow) {
        this._filter.setSpecularAlpha(glow.specularAlpha);
      }
    } else if (useOrbit) {
      this._applyOrbitVisuals();
    }
    if (this._filter.hasRefraction) {
      this._applyFilterScales(this.sp.refrScale.getValue());
    }
  }

  /**
   * Used by LiquidGlass.addGlowPulse() to drive an orbiting rim specular highlight
   * without fighting pointer hover/rest physics.
   */
  setOrbitGlow(
    state: {
      lx: number;
      ly: number;
      alpha: number;
      rimDeg: number;
      spotX: number;
      spotY: number;
      pulseGlow: number;
    } | null
  ): void {
    if (this._isDestroyed) return;
    this._orbitGlow = state;
    if (!state) {
      if (!this._unsubscribeRaf) {
        this._filter?.setSpecularLight(0, -1);
        this._applyLiveFilterParams();
        if (!this._isHovered) {
          this._withInternalStyle(() => {
            this.el.style.boxShadow = computeCardHoverGlow(
              0,
              this.sp.shadowY.getValue(),
              this.sp.shadowBlur.getValue(),
              this.sp.shadowA.getValue(),
              this.opts.specularAlpha,
              this.opts.hoverGlow ?? 0
            ).boxShadow;
          });
          if (this._inner) {
            this._inner.style.setProperty("--lg-spot-x", "50%");
            this._inner.style.setProperty("--lg-spot-y", "-20%");
            this._inner.style.setProperty("--lg-rim-angle", "135deg");
            this._inner.style.setProperty("--lg-glow-strength", "0");
          }
        }
      }
      return;
    }
    if (!this._unsubscribeRaf && !this._isHovered) {
      this._applyOrbitVisuals();
    }
  }

  private _applyOrbitVisuals(): void {
    if (!this._orbitGlow) return;
    const o = this._orbitGlow;
    const sy = this.sp ? this.sp.shadowY.getValue() : 4;
    const sb = this.sp ? this.sp.shadowBlur.getValue() : 12;
    const sa = this.sp ? this.sp.shadowA.getValue() : 0.12;
    const orbitGlow = computeCardHoverGlow(
      o.pulseGlow,
      sy,
      sb,
      sa,
      o.alpha
    );
    this._withInternalStyle(() => {
      this.el.style.boxShadow = orbitGlow.boxShadow;
    });
    if (this._inner) {
      this._inner.style.setProperty("--lg-spot-x", `${o.spotX.toFixed(1)}%`);
      this._inner.style.setProperty("--lg-spot-y", `${o.spotY.toFixed(1)}%`);
      this._inner.style.setProperty("--lg-rim-angle", `${o.rimDeg.toFixed(1)}deg`);
      this._inner.style.setProperty(
        "--lg-glow-strength",
        orbitGlow.clampedGlow.toFixed(3)
      );
      this._inner.style.opacity = MathUtils.clamp(
        0.38 + o.alpha * 0.56 + orbitGlow.innerOpacityBoost * 0.75,
        0.2,
        1
      ).toFixed(3);
    }
    if (this._filter) {
      this._filter.setSpecularLight(o.lx, o.ly);
      this._filter.setSpecularAlpha(o.alpha);
    }
  }

  private _getElementBox(): { W: number; H: number; R: number } {
    const rect = this.el.getBoundingClientRect();
    const W = Math.round(this.el.offsetWidth || rect.width) || 100;
    const H = Math.round(this.el.offsetHeight || rect.height) || 100;
    const R = MathUtils.parseRadius(this.el, W, H);
    return { W, H, R };
  }

  /**
   * Signature of parameters that require re-baking the 2D displacement/specular maps.
   * Purely dynamic parameters (refractionScale, aberration, specularAlpha, blur,
   * saturation, brightness, maxTilt, magneticPull) are excluded so they update live in place.
   */
  private _computeSignature(W: number, H: number, R: number): string {
    const maskUrl = this.el.getAttribute("data-lg-mask");
    const requested = this.opts.shape;
    let shape: "circle" | "pill" | "card" = "card";
    if (requested === "circle" || requested === "pill" || requested === "card") {
      shape = requested;
    } else {
      const minHalf = Math.min(W, H) * 0.5;
      if (R >= minHalf - 1.5) {
        shape = Math.abs(W - H) <= 2 ? "circle" : "pill";
      }
    }
    const profile = computeEcoRefractionProfile(getRuntimeResolvedTier());
    const { bakeW, bakeH, scaleX, scaleY } = computeScaledBakeDimensions(
      W,
      H,
      profile
    );
    const avgScale = (scaleX + scaleY) * 0.5;
    const glassThickness =
      avgScale < 0.999
        ? Math.max(8, this.opts.glassThickness * avgScale)
        : this.opts.glassThickness;
    const bezelWidth =
      avgScale < 0.999
        ? Math.max(4, this.opts.bezelWidth * avgScale)
        : this.opts.bezelWidth;

    return serializeOpticalMapKey({
      tier: profile.tier,
      bakeW,
      bakeH,
      radius: R * avgScale,
      shape,
      curvature: this.opts.domeCurvature,
      cornerSmoothing: this.opts.cornerSmoothing,
      refractiveIndex: this.opts.refractiveIndex,
      glassThickness,
      bezelWidth,
      maskUrl,
    });
  }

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

  private _syncOptionalLayersAndStyles(): void {
    if (this._wantsInnerLayer()) {
      this._buildInner();
    } else if (this._inner) {
      this._inner.remove();
      this._inner = undefined;
    }

    if (this._wantsCaustics()) {
      this._buildCausticLayer();
    } else if (this._causticLayer) {
      this._causticLayer.remove();
      this._causticLayer = undefined;
      this.el.removeAttribute("data-lg-caustics");
    }

    if (this._hasHoverMotion()) {
      this.el.style.transformStyle = "flat";
      this.el.style.willChange = "transform";
    } else {
      if (this.el.style.willChange === "transform") {
        this.el.style.willChange = "";
      }
      if (this.el.style.transform) {
        this.el.style.transform = "";
      }
    }

    if (!this._wantsHoverGlow() && !this._orbitGlow && this.el.style.boxShadow) {
      this.el.style.boxShadow = "";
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
    this._syncOptionalLayersAndStyles();
  }

  private _setupVisibilityObserver(): void {
    if (
      this._intersectionObserver ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }
    this._intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        const visible = entry.isIntersecting;
        this._isVisible = visible;
        if (!visible) {
          this._stopLoop();
        } else if (this._isRenderable()) {
          this._flushIfDirty();
          if (!Object.values(this.sp).every((s) => s.isSettled())) {
            this._kick();
          }
        }
      },
      { rootMargin: "120px" }
    );
    this._intersectionObserver.observe(this.el);
  }

  async _initAsync() {
    const seq = ++this._buildSeq;
    const { W, H, R } = this._getElementBox();
    this._lastSig = this._computeSignature(W, H, R);
    this._setupVisibilityObserver();

    if (LiquidGlassSurface._shouldUseFallback()) {
      this._lastFilterW = W;
      this._lastFilterH = H;
      this._withInternalStyle(() => {
        this._ensureElementSetup();
      });
      this._applyBackdropCss();
      this._applyLiveFilterParams();
      return;
    }

    const activeTier = getRuntimeResolvedTier();
    const stages = this._activeStages(activeTier);
    if (!stages.hasAny) {
      this._withInternalStyle(() => {
        this._ensureElementSetup();
      });
      this._applyBackdropCss();
      this._applyLiveFilterParams();
      return;
    }

    const filter = await buildGlassFilterAsync(this.el, this.opts, {
      chromaticActive: stages.isChromatic,
    });
    if (this._isDestroyed || seq !== this._buildSeq) {
      releaseFilterResult(filter);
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
    });
    this._applyBackdropCss();
    this._applyLiveFilterParams();

    if (prevFilter && prevFilter !== filter) {
      requestAnimationFrame(() => {
        releaseFilterResult(prevFilter);
      });
    }
  }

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
      background:
        "radial-gradient(circle at var(--lg-spot-x, 50%) var(--lg-spot-y, -20%), rgba(255,255,255,var(--lg-spot-a, 0.28)) 0%, rgba(190,205,255,var(--lg-spot-mid-a, 0.08)) 28%, transparent 74%), linear-gradient(var(--lg-rim-angle, 135deg), rgba(255,255,255,var(--lg-rim-a, 0.20)) 0%, transparent 44%, rgba(190,205,255,var(--lg-rim-b, 0.09)) 100%)",
      mixBlendMode: "screen",
    });
    this.el.appendChild(d);
    this._inner = d;
  }

  private _buildCausticLayer(): void {
    const existing = this.el.querySelector<HTMLDivElement>(".lg-caustic-layer");
    if (existing) {
      this._causticLayer = existing;
      return;
    }
    const c = document.createElement("div");
    c.className = "lg-caustic-layer";
    c.setAttribute("aria-hidden", "true");
    c.style.cssText = [
      "position:absolute",
      "inset:-6%",
      "border-radius:inherit",
      "pointer-events:none",
      "z-index:1",
      "mix-blend-mode:screen",
      "opacity:0",
      "will-change:transform,opacity",
    ].join(";");
    if (this._inner && this._inner.parentElement === this.el) {
      this.el.insertBefore(c, this._inner);
    } else {
      this.el.appendChild(c);
    }
    this._causticLayer = c;
  }

  private _updateCausticLayer(
    aimX = 0,
    aimY = -0.35,
    tiltXDeg = 0,
    tiltYDeg = 0
  ): void {
    const intensity = this.opts.caustics ?? 0;
    if (intensity <= 0.01) {
      if (this._causticLayer) {
        this._causticLayer.style.opacity = "0";
      }
      this.el.removeAttribute("data-lg-caustics");
      return;
    }
    if (!this._causticLayer || !this._causticLayer.isConnected) {
      this._buildCausticLayer();
    }
    const layer = this._causticLayer;
    if (!layer) return;
    const rect = this.el.getBoundingClientRect();
    const w = this.el.offsetWidth || rect.width || 160;
    const h = this.el.offsetHeight || rect.height || 100;
    const rawAngle =
      this._orbitGlow && !this._isHovered
        ? (Math.atan2(this._orbitGlow.ly, this._orbitGlow.lx) * 180) / Math.PI
        : Math.hypot(aimX, aimY) > 0.08
          ? (Math.atan2(aimY, aimX) * 180) / Math.PI
          : DEFAULT_LIGHT_SOURCE.angleDeg;
    const projection = computeCausticProjection({
      elementCenterX: rect.left + rect.width * 0.5,
      elementCenterY: rect.top + rect.height * 0.5,
      width: w,
      height: h,
      refractiveIndex: this.opts.refractiveIndex ?? 1.52,
      glassThickness: this.opts.glassThickness ?? 120,
      aberration: this.opts.aberration ?? 0,
      causticIntensity: intensity,
      tiltXDeg,
      tiltYDeg,
      light: {
        ...DEFAULT_LIGHT_SOURCE,
        angleDeg: rawAngle,
      },
    });
    const css = computeCausticLayerCss(projection, {
      eco: isEcoTierActive() || LiquidGlassSurface._shouldUseFallback(),
    });
    layer.style.opacity = css.opacity;
    layer.style.transform = css.transform;
    layer.style.background = css.background;
    layer.style.filter = css.filter;
    this.el.setAttribute("data-lg-caustics", css.enabled ? "active" : "off");
  }

  private _setHovered(hovered: boolean): void {
    if (this._isDestroyed) return;
    this._isHovered = hovered;
    if (hovered) {
      this.el.setAttribute("data-lg-hovered", "true");
    } else {
      this.el.removeAttribute("data-lg-hovered");
    }
    this._syncChromaticTopologyIfNeeded();

    const hasMotion = this._hasHoverMotion();
    const hasGlow = this._wantsHoverGlow();
    if (!hasMotion && !hasGlow) {
      return;
    }

    if (this.opts.reducedMotion) {
      if (hasGlow) {
        const glow = computeCardHoverGlow(
          hovered ? 1 : 0,
          hovered ? 12 : 4,
          hovered ? 20 : 12,
          hovered ? 0.2 : 0.12,
          this.opts.specularAlpha,
          this.opts.hoverGlow ?? 0
        );
        this._withInternalStyle(() => {
          this.el.style.boxShadow = glow.boxShadow;
        });
        if (this._filter?.hasSpecular) {
          this._filter.setSpecularAlpha(glow.specularAlpha);
        }
        if (this._inner) {
          this._inner.style.opacity = MathUtils.clamp(
            0.38 + this.opts.specularAlpha * 0.62 + glow.innerOpacityBoost,
            0.2,
            1
          ).toFixed(3);
        }
      }
      return;
    }

    const isTouchOnly =
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(hover: none) and (pointer: coarse)").matches);
    if (hasGlow) {
      this.sp.hoverGlow.setTarget(hovered ? (isTouchOnly ? 0.4 : 1) : 0);
    }
    if (hasMotion && !this._isPressed) {
      this.sp.scale.setTarget(hovered && !isTouchOnly ? 1.028 : 1);
    }
    this._kick();
  }

  private _bindInteractionEvents(): void {
    this.el.addEventListener("pointerdown", this._onPointerDownBound);
    this.el.addEventListener("pointerenter", this._onPointerEnterBound);
    this.el.addEventListener("pointerleave", this._onPointerLeaveBound);
    window.addEventListener("pointerup", this._onPointerUpBound);
    window.addEventListener("pointercancel", this._onPointerUpBound);
    this.el.addEventListener("keydown", this._onKeyDownBound);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this._onVisibilityChangeBound);
    }
  }

  private _unbindInteractionEvents(): void {
    this.el.removeEventListener("pointerdown", this._onPointerDownBound);
    this.el.removeEventListener("pointerenter", this._onPointerEnterBound);
    this.el.removeEventListener("pointerleave", this._onPointerLeaveBound);
    window.removeEventListener("pointerup", this._onPointerUpBound);
    window.removeEventListener("pointercancel", this._onPointerUpBound);
    this.el.removeEventListener("keydown", this._onKeyDownBound);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this._onVisibilityChangeBound);
    }
    if (this._pressTimer !== null) {
      window.clearTimeout(this._pressTimer);
      this._pressTimer = null;
    }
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

  private _setupObservers() {
    this._unobserveResize = sharedResizeObserver.observe(
      this.el,
      () => {
        this._handleGeometryChange(true);
      },
      { box: "border-box" }
    );

    this._mutationObserver = new MutationObserver((records) => {
      this._handleMutationRecords(records);
    });
    this._mutationObserver.observe(this.el, {
      attributes: true,
      attributeFilter: ["class", "style", "data-lg-mask"],
    });
  }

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
    if (!this._activeStages().hasAny) return;
    if (fromResizeObserver && this._filter && (this._lastFilterW ?? 0) > 0 && (this._lastFilterH ?? 0) > 0) {
      if (this._resizeRebuildTimer !== null) {
        clearTimeout(this._resizeRebuildTimer);
      }
      this._resizeRebuildTimer = window.setTimeout(() => {
        this._resizeRebuildTimer = null;
        if (!this._isDestroyed) {
          this._scheduleRebuild(false);
        }
      }, 80);
      return;
    }
    this._scheduleRebuild(fromResizeObserver);
  }

  private _scheduleRebuild(immediate = false) {
    if (this._isDestroyed) return;
    if (!immediate && !this._isRenderable()) {
      this._dirtyWhileHidden = true;
      return;
    }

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

  async rebuild() {
    return this._rebuild();
  }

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

      if (LiquidGlassSurface._shouldUseFallback()) {
        if (this._filter) {
          releaseFilterResult(this._filter);
          this._filter = undefined;
          this._lastFilterW = undefined;
          this._lastFilterH = undefined;
        }
        this._applyBackdropCss();
        return;
      }

      const activeTier = getRuntimeResolvedTier();
      const stages = this._activeStages(activeTier);
      if (!stages.hasAny) {
        this._buildSeq++;
        if (this._filter) {
          releaseFilterResult(this._filter);
          this._filter = undefined;
          this._lastFilterW = undefined;
          this._lastFilterH = undefined;
        }
        this._withInternalStyle(() => {
          this._ensureElementSetup();
        });
        this._applyBackdropCss();
        this._applyLiveFilterParams();
        return;
      }

      const seq = ++this._buildSeq;
      const nextFilter = await buildGlassFilterAsync(this.el, this.opts, {
        chromaticActive: stages.isChromatic,
      });
      if (this._isDestroyed || seq !== this._buildSeq) {
        releaseFilterResult(nextFilter);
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
      });
      this._applyBackdropCss();

      this._applyLiveFilterParams();

      const nextNominalScale =
        nextFilter.maxSafeScale *
        Math.tanh(
          (nextFilter.maxDisp *
            this.opts.refractionScale *
            nextFilter.refractionMultiplier) /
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
          releaseFilterResult(prevFilter);
        });
      }
    } finally {
      this._isRebuilding = false;
      if (!this._isDestroyed) {
        if (!this._isRenderable()) {
          if (this._pendingRebuild) {
            this._dirtyWhileHidden = true;
            this._pendingRebuild = false;
          }
        } else {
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
  }

  /**
   * Tactile fluid press-down response (droplet cushion squish + refraction pulse)
   */
  press(localNx = 0, localNy = 0): void {
    if (this._isDestroyed) return;
    const hasElastic = this._wantsElasticity();
    const hasMotion = this._hasHoverMotion();
    const hasRefr = this._wantsRefraction();
    const hasGlow = this._wantsHoverGlow();
    if (!hasMotion && !hasRefr && !hasGlow) return;

    this._isPressed = true;
    this._pressOriginNx = MathUtils.clamp(localNx, -1, 1);
    this._pressOriginNy = MathUtils.clamp(localNy, -1, 1);
    this._syncChromaticTopologyIfNeeded();

    if (this.opts.reducedMotion) {
      if (hasMotion) {
        const deform = hasElastic
          ? computeFluidElasticDeform({
              baseScale: 0.985,
              pressDepth: 0.65,
              stretchX: 0,
              stretchY: 0,
              elasticity: this.opts.elasticity ?? 0,
            })
          : undefined;
        this._withInternalStyle(() => {
          this.el.style.transform = this.computeTransform(0, 0, 0, 0, 1, deform);
        });
      }
      return;
    }

    if (hasElastic) {
      this.sp.pressSquish.setTarget(1);
    }
    if (hasMotion) {
      this.sp.scale.setTarget(0.992);
    }
    if (hasMotion || hasGlow) {
      this.sp.shadowY.setTarget(2);
      this.sp.shadowBlur.setTarget(8);
      this.sp.shadowA.setTarget(0.24);
    }
    if (hasRefr) {
      this.sp.refrScale.setValue(1.32);
      this.sp.refrScale.setTarget(1.12);
    }
    this._kick();
  }

  /**
   * Release press-down compression with elastic droplet rebound
   */
  release(): void {
    if (this._isDestroyed) return;
    if (!this._isPressed) return;
    this._isPressed = false;
    this._pressOriginNx = 0;
    this._pressOriginNy = 0;
    this._syncChromaticTopologyIfNeeded();

    const hasMotion = this._hasHoverMotion();
    const hasElastic = this._wantsElasticity();
    const hasRefr = this._wantsRefraction();
    const hasGlow = this._wantsHoverGlow();

    if (this.opts.reducedMotion) {
      if (hasMotion) {
        this._withInternalStyle(() => {
          this.el.style.transform = this.computeTransform(0, 0, 0, 0, 1);
        });
      }
      return;
    }

    if (hasElastic) {
      this.sp.pressSquish.setTarget(0);
      if (!this._isHovered) {
        this.sp.stretchX.setTarget(0);
        this.sp.stretchY.setTarget(0);
      }
    }
    if (hasMotion) {
      this.sp.scale.setTarget(this._isHovered ? 1.028 : 1);
    }
    if (hasMotion || hasGlow) {
      this.sp.shadowY.setTarget(this._isHovered ? 12 : 4);
      this.sp.shadowBlur.setTarget(this._isHovered ? 20 : 12);
      this.sp.shadowA.setTarget(this._isHovered ? 0.2 : 0.12);
    }
    if (hasRefr) {
      this.sp.refrScale.setTarget(1);
    }
    this._kick();
  }

  aim(nx: number, ny: number) {
    if (this._isDestroyed || !this.wantsPointerTracking()) return;
    const [ax, ay] = this.normalizeAim(nx, ny);
    const hoveringDirect = this._isHovered || this.el.matches(":hover");
    if (hoveringDirect && !this._isHovered) {
      this._setHovered(true);
    }

    const hasTilt = this.opts.maxTilt > 0.001;
    const hasPull = this.opts.magneticPull > 0.001;
    const hasElastic = this._wantsElasticity();
    const hasMotion = hasTilt || hasPull || hasElastic;
    const hasGlow = this._wantsHoverGlow();
    const hasSpec = (this.opts.specularAlpha ?? 0) > 0.005;
    const hasCaustics = this._wantsCaustics();
    const hasLight = hasSpec || hasGlow || hasCaustics;
    const hasRefr = this._wantsRefraction();

    let targetStretchX = 0;
    let targetStretchY = 0;
    if (hasElastic) {
      const now = performance.now();
      const dt =
        this._lastAimTime > 0
          ? Math.max(0.008, Math.min(0.08, (now - this._lastAimTime) / 1000))
          : 0.016;
      const velX = (ax - this._lastAimNx) / dt;
      const velY = (ay - this._lastAimNy) / dt;
      this._lastAimTime = now;
      const dragDeltaX = this._isPressed ? (ax - this._pressOriginNx) * 1.15 : 0;
      const dragDeltaY = this._isPressed ? (ay - this._pressOriginNy) * 1.15 : 0;
      const pullFactor = hasPull ? 0.36 : 0.2;
      targetStretchX = MathUtils.clamp(
        ax * pullFactor + dragDeltaX + velX * 0.06,
        -1.4,
        1.4
      );
      targetStretchY = MathUtils.clamp(
        ay * pullFactor + dragDeltaY + velY * 0.06,
        -1.4,
        1.4
      );
    }
    this._lastAimNx = ax;
    this._lastAimNy = ay;

    if (this.opts.reducedMotion) {
      const sy = 12 + Math.abs(ay) * 14,
        sb = 18 + Math.abs(ay) * 22,
        sa = 0.18 + Math.abs(ay) * 0.14;
      const glow =
        hasGlow || hasSpec
          ? computeCardHoverGlow(
              hoveringDirect ? 1 : 0,
              sy,
              sb,
              sa,
              this.opts.specularAlpha,
              this.opts.hoverGlow ?? 0
            )
          : null;
      this._withInternalStyle(() => {
        if (hasMotion) {
          const deform = hasElastic
            ? computeFluidElasticDeform({
                baseScale: this._isPressed ? 0.985 : hoveringDirect ? 1.02 : 1,
                pressDepth: this._isPressed ? 0.65 : 0,
                stretchX: targetStretchX * 0.4,
                stretchY: targetStretchY * 0.4,
                elasticity: this.opts.elasticity ?? 0,
              })
            : undefined;
          this.el.style.transform = this.computeTransform(
            ax * this.opts.magneticPull,
            ay * this.opts.magneticPull,
            ay * -this.opts.maxTilt,
            ax * this.opts.maxTilt,
            1,
            deform
          );
        }
        if (hasGlow && glow) {
          this.el.style.boxShadow = glow.boxShadow;
        }
      });
      if (this._filter) {
        if (this._filter.hasSpecular && (hoveringDirect || !this._orbitGlow) && glow) {
          this._filter.setSpecularLight(ax * 60, ay * 60);
          this._filter.setSpecularAlpha(glow.specularAlpha);
        }
        if (this._filter.hasRefraction && this._filter.mapElG) {
          this._applyFilterScales(1 + Math.sqrt(ax * ax + ay * ay) * 0.22, ax, ay);
        }
      }
      if (hasCaustics) {
        this._updateCausticLayer(ax, ay, ay * -this.opts.maxTilt, ax * this.opts.maxTilt);
      }
      return;
    }

    let kicked = false;
    if (hasTilt || hasPull) {
      this._applyTiltPhysicsMode("active");
    }
    if (hasTilt) {
      this.sp.tiltX.setTarget(ay * -this.opts.maxTilt);
      this.sp.tiltY.setTarget(ax * this.opts.maxTilt);
      kicked = true;
    }
    if (hasPull) {
      this.sp.transX.setTarget(ax * this.opts.magneticPull);
      this.sp.transY.setTarget(ay * this.opts.magneticPull);
      kicked = true;
    }
    if (hasElastic) {
      this.sp.stretchX.setTarget(targetStretchX);
      this.sp.stretchY.setTarget(targetStretchY);
      kicked = true;
    }
    if (hasLight) {
      this.sp.lightX.setTarget(50 + ax * 60);
      this.sp.lightY.setTarget(50 + ay * 60);
      kicked = true;
    }
    if (!this._isPressed) {
      if (hasMotion || hasGlow) {
        this.sp.shadowY.setTarget(12 + Math.abs(ay) * 14);
        this.sp.shadowBlur.setTarget(18 + Math.abs(ay) * 22);
        this.sp.shadowA.setTarget(0.18 + Math.abs(ay) * 0.14);
        kicked = true;
      }
      if (hasRefr) {
        this.sp.refrScale.setTarget(
          1 + Math.sqrt(ax * ax + ay * ay) * 0.22 + (hoveringDirect ? 0.08 : 0)
        );
        kicked = true;
      }
    }
    if (kicked) {
      this._kick();
    }
  }

  rest() {
    if (this._isDestroyed) return;
    if (this._isHovered && !this.el.matches(":hover")) {
      this._isHovered = false;
      this.el.removeAttribute("data-lg-hovered");
    }
    this._lastAimTime = 0;

    if (
      !this.wantsPointerTracking() &&
      !this._unsubscribeRaf &&
      Object.values(this.sp).every((s) => s.isSettled())
    ) {
      return;
    }

    const hasMotion = this._hasHoverMotion();
    const hasGlow = this._wantsHoverGlow();
    const hasSpec = (this.opts.specularAlpha ?? 0) > 0.005;
    const hasRefr = this._wantsRefraction();

    if (this.opts.reducedMotion) {
      const glow =
        hasGlow || hasSpec
          ? computeCardHoverGlow(
              this._isHovered ? 1 : 0,
              4,
              12,
              0.12,
              this.opts.specularAlpha,
              this.opts.hoverGlow ?? 0
            )
          : null;
      this._withInternalStyle(() => {
        if (hasMotion) {
          this.el.style.transform = this.computeTransform(
            0,
            0,
            0,
            0,
            this._isPressed ? 0.97 : 1
          );
        }
        if (hasGlow && glow) {
          this.el.style.boxShadow = glow.boxShadow;
        }
      });
      if (this._orbitGlow && !this._isHovered) {
        this._applyOrbitVisuals();
      } else if (this._filter?.hasSpecular && glow) {
        this._filter.setSpecularLight(0, -1);
        this._filter.setSpecularAlpha(glow.specularAlpha);
      }
      if (this._filter?.hasRefraction && this._filter.mapElG) {
        this._applyFilterScales(1, 0, 0);
      }
      return;
    }

    if (this.opts.maxTilt > 0.001 || this.opts.magneticPull > 0.001) {
      this._applyTiltPhysicsMode("rest");
    }
    this.sp.tiltX.setTarget(0);
    this.sp.tiltY.setTarget(0);
    this.sp.transX.setTarget(0);
    this.sp.transY.setTarget(0);
    this.sp.stretchX.setTarget(0);
    this.sp.stretchY.setTarget(0);
    this.sp.lightX.setTarget(50);
    this.sp.lightY.setTarget(-20);
    this.sp.contentX.setTarget(0);
    this.sp.contentY.setTarget(0);
    if (!this._isHovered) {
      this.sp.hoverGlow.setTarget(0);
      if (!this._isPressed) {
        this.sp.scale.setTarget(1);
        this.sp.pressSquish.setTarget(0);
      }
    }
    if (!this._isPressed) {
      this.sp.shadowY.setTarget(4);
      this.sp.shadowBlur.setTarget(12);
      this.sp.shadowA.setTarget(0.12);
      this.sp.refrScale.setTarget(1);
    }
    if (!Object.values(this.sp).every((s) => s.isSettled())) {
      this._kick();
    }
  }

  private _kick() {
    if (
      !this._unsubscribeRaf &&
      this._isRenderable() &&
      (this._filter ||
        LiquidGlassSurface._shouldUseFallback() ||
        this._hasHoverMotion() ||
        this._wantsInnerLayer() ||
        this._wantsCaustics()) &&
      !this._isDestroyed
    ) {
      this.lastTime = performance.now();
      this._unsubscribeRaf = sharedRafTicker.subscribe((ts) => this._loop(ts));
    }
  }

  private _loop(ts?: number) {
    if (this._isDestroyed || !this._isRenderable()) {
      this._stopLoop();
      return;
    }
    const now = ts || performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.032);
    this.lastTime = now;

    const hasTilt = this.opts.maxTilt > 0.001;
    const hasPull = this.opts.magneticPull > 0.001;
    const hasElastic = this._wantsElasticity();
    const hasMotion = hasTilt || hasPull || hasElastic;
    const hasGlow = this._wantsHoverGlow();
    const hasSpec = (this.opts.specularAlpha ?? 0) > 0.005;
    const hasRefr = this._wantsRefraction();
    const hasCaustics = this._wantsCaustics();
    const hasInner = this._wantsInnerLayer();

    const rx = hasTilt || !this.sp.tiltX.isSettled() ? this.sp.tiltX.update(dt) : 0;
    const ry = hasTilt || !this.sp.tiltY.isSettled() ? this.sp.tiltY.update(dt) : 0;
    const sy = hasGlow || hasMotion || !this.sp.shadowY.isSettled() ? this.sp.shadowY.update(dt) : 4;
    const sb = hasGlow || hasMotion || !this.sp.shadowBlur.isSettled() ? this.sp.shadowBlur.update(dt) : 12;
    const sa = hasGlow || hasMotion || !this.sp.shadowA.isSettled() ? this.sp.shadowA.update(dt) : 0.12;
    const rs = hasRefr || !this.sp.refrScale.isSettled() ? this.sp.refrScale.update(dt) : 1;
    const sc = hasMotion || !this.sp.scale.isSettled() ? this.sp.scale.update(dt) : 1;
    const hg = hasGlow || !this.sp.hoverGlow.isSettled() ? this.sp.hoverGlow.update(dt) : 0;
    const ps = hasElastic || !this.sp.pressSquish.isSettled() ? this.sp.pressSquish.update(dt) : 0;
    const sx = hasElastic || !this.sp.stretchX.isSettled() ? this.sp.stretchX.update(dt) : 0;
    const syVec = hasElastic || !this.sp.stretchY.isSettled() ? this.sp.stretchY.update(dt) : 0;
    const tx = hasPull || !this.sp.transX.isSettled() ? this.sp.transX.update(dt) : 0;
    const ty = hasPull || !this.sp.transY.isSettled() ? this.sp.transY.update(dt) : 0;
    const lx = hasInner || hasCaustics || hasSpec || !this.sp.lightX.isSettled() ? this.sp.lightX.update(dt) : 50;
    const ly = hasInner || hasCaustics || hasSpec || !this.sp.lightY.isSettled() ? this.sp.lightY.update(dt) : -20;

    if (!this.sp.contentX.isSettled()) this.sp.contentX.update(dt);
    if (!this.sp.contentY.isSettled()) this.sp.contentY.update(dt);

    const deform =
      hasElastic || Math.abs(sc - 1) > 0.0005 || Math.abs(ps) > 0.0005
        ? computeFluidElasticDeform({
            baseScale: sc,
            pressDepth: ps,
            stretchX: sx + this.sp.transX.getVelocity() * 0.008,
            stretchY: syVec + this.sp.transY.getVelocity() * 0.008,
            elasticity: this.opts.elasticity ?? 0,
          })
        : undefined;

    const useOrbit = Boolean(this._orbitGlow) && !this._isHovered && hg < 0.05;
    const glow =
      useOrbit || hasGlow || hasSpec
        ? computeCardHoverGlow(
            useOrbit ? this._orbitGlow!.pulseGlow : hg,
            sy,
            sb,
            sa,
            useOrbit ? this._orbitGlow!.alpha : this.opts.specularAlpha,
            useOrbit ? 1 : this.opts.hoverGlow ?? 0
          )
        : null;

    this._withInternalStyle(() => {
      if (hasMotion) {
        this.el.style.transform = this.computeTransform(tx, ty, rx, ry, sc, deform);
      }
      if ((useOrbit || hasGlow) && glow) {
        this.el.style.boxShadow = glow.boxShadow;
      }
    });

    const dirX = useOrbit ? this._orbitGlow!.lx : lx - 50;
    const dirY = useOrbit ? this._orbitGlow!.ly : ly - 50;

    if (this._inner && (useOrbit || hasInner) && glow) {
      if (useOrbit) {
        this._inner.style.setProperty("--lg-spot-x", `${this._orbitGlow!.spotX.toFixed(1)}%`);
        this._inner.style.setProperty("--lg-spot-y", `${this._orbitGlow!.spotY.toFixed(1)}%`);
        this._inner.style.setProperty("--lg-rim-angle", `${this._orbitGlow!.rimDeg.toFixed(1)}deg`);
        this._inner.style.setProperty(
          "--lg-glow-strength",
          glow.clampedGlow.toFixed(3)
        );
        this._inner.style.opacity = MathUtils.clamp(
          0.38 + this._orbitGlow!.alpha * 0.56 + glow.innerOpacityBoost * 0.75,
          0.2,
          1
        ).toFixed(3);
      } else {
        this._inner.style.setProperty("--lg-spot-x", `${lx.toFixed(1)}%`);
        this._inner.style.setProperty("--lg-spot-y", `${ly.toFixed(1)}%`);
        const rimDeg = (Math.atan2(dirY, dirX) * 180) / Math.PI + 90;
        this._inner.style.setProperty("--lg-rim-angle", `${rimDeg.toFixed(1)}deg`);
        this._inner.style.setProperty(
          "--lg-glow-strength",
          glow.clampedGlow.toFixed(3)
        );
        this._inner.style.opacity = MathUtils.clamp(
          0.38 + this.opts.specularAlpha * 0.62 + glow.innerOpacityBoost,
          0.2,
          1
        ).toFixed(3);
      }
    }
    if (hasCaustics) {
      this._updateCausticLayer(dirX / 50, dirY / 50, rx, ry);
    }
    if (this._filter) {
      if (this._filter.hasSpecular && (useOrbit || glow)) {
        this._filter.setSpecularLight(dirX, dirY);
        this._filter.setSpecularAlpha(
          useOrbit ? this._orbitGlow!.alpha : glow!.specularAlpha
        );
      }
      if (this._filter.hasRefraction && this._filter.mapElG) {
        this._applyFilterScales(rs, dirX / 60, dirY / 60);
      }
    } else if (
      LiquidGlassSurface._shouldUseFallback() &&
      this._activeStages(getRuntimeResolvedTier()).hasAny
    ) {
      this._withInternalStyle(() => {
        this._updateFallbackLensVisuals(dirX / 50, dirY / 50);
      });
    }
    if (Object.values(this.sp).every((s) => s.isSettled())) {
      this._stopLoop();
    }
  }

  private _lastScaleFilterRef: FilterCacheResult | undefined;
  private _lastScaleRStr = "";
  private _lastScaleGStr = "";
  private _lastScaleBStr = "";
  private _lastOffsetDxStr = "";
  private _lastOffsetDyStr = "";

  private _applyFilterScales(rs: number, aimX = 0, aimY = 0): void {
    if (!this._filter?.mapElG) return;
    if (this._lastScaleFilterRef !== this._filter) {
      this._lastScaleFilterRef = this._filter;
      this._lastScaleRStr = "";
      this._lastScaleGStr = "";
      this._lastScaleBStr = "";
      this._lastOffsetDxStr = "";
      this._lastOffsetDyStr = "";
    }
    const maxSafe = this._filter.maxSafeScale;
    const rawBase =
      this._filter.maxDisp *
      this.opts.refractionScale *
      this._filter.refractionMultiplier *
      rs;

    if (!this._filter.isChromatic) {
      const { scaleG } = computeChromaticScales(rawBase, maxSafe, 0);
      this._lastAppliedBaseScale = scaleG;
      const gStr = scaleG.toFixed(2);
      if (gStr !== this._lastScaleGStr) {
        this._lastScaleGStr = gStr;
        this._filter.mapElG.setAttribute("scale", gStr);
      }
      return;
    }

    const dispSpread = computeSafeChromaticSpread(this.opts.aberration);
    const { scaleR, scaleG, scaleB } = computeChromaticScales(
      rawBase,
      maxSafe,
      dispSpread
    );
    this._lastAppliedBaseScale = scaleG;

    const rStr = scaleR.toFixed(2);
    const gStr = scaleG.toFixed(2);
    const bStr = scaleB.toFixed(2);
    if (rStr !== this._lastScaleRStr) {
      this._lastScaleRStr = rStr;
      this._filter.mapElR?.setAttribute("scale", rStr);
    }
    if (gStr !== this._lastScaleGStr) {
      this._lastScaleGStr = gStr;
      this._filter.mapElG.setAttribute("scale", gStr);
    }
    if (bStr !== this._lastScaleBStr) {
      this._lastScaleBStr = bStr;
      this._filter.mapElB?.setAttribute("scale", bStr);
    }

    if (this._filter.offsetR || this._filter.offsetB) {
      const shift = Math.min(1.4, this.opts.aberration * 0.48);
      const dx = aimX * shift;
      const dy = aimY * shift;
      const dxStr = dx.toFixed(2);
      const dyStr = dy.toFixed(2);
      if (dxStr !== this._lastOffsetDxStr || dyStr !== this._lastOffsetDyStr) {
        this._lastOffsetDxStr = dxStr;
        this._lastOffsetDyStr = dyStr;
        const negDxStr = (-dx).toFixed(2);
        const negDyStr = (-dy).toFixed(2);
        this._filter.offsetR?.setAttribute("dx", negDxStr);
        this._filter.offsetR?.setAttribute("dy", negDyStr);
        this._filter.offsetB?.setAttribute("dx", dxStr);
        this._filter.offsetB?.setAttribute("dy", dyStr);
      }
    }
  }

  releaseForReplacement(): FilterCacheResult | undefined {
    this._isDestroyed = true;
    this._buildSeq++;
    this._stopLoop();
    if (this._rebuildRaf) {
      cancelAnimationFrame(this._rebuildRaf);
      this._rebuildRaf = null;
    }
    if (this._resizeRebuildTimer !== null) {
      clearTimeout(this._resizeRebuildTimer);
      this._resizeRebuildTimer = null;
    }
    this._unbindInteractionEvents();
    this._unobserveResize?.();
    this._unobserveResize = undefined;
    this._mutationObserver?.disconnect();
    this._intersectionObserver?.disconnect();
    const handedOff = this._filter;
    this._filter = undefined;
    return handedOff;
  }

  adoptPlaceholderFilter(filter: FilterCacheResult): void {
    if (this._isDestroyed) {
      releaseFilterResult(filter);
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
      this._applyLiveFilterParams();
    } else {
      releaseFilterResult(filter);
    }
  }

  /**
   * Called by LiquidGlass when the resolved Eco/Ultra tier or fallback preview changes.
   * Eco ALWAYS preserves genuine SVG displacement image bending using a lightweight
   * single-pass topology and reduced-resolution baked maps.
   */
  setPerformanceTierChanged(): void {
    if (this._isDestroyed) return;
    this.syncCssVariables();
    if (this._hasHoverMotion()) {
      this._applyTiltPhysicsMode(this._isHovered ? "active" : "rest");
    }

    if (LiquidGlassSurface._shouldUseFallback()) {
      this._buildSeq++;
      if (this._filter) {
        releaseFilterResult(this._filter);
        this._filter = undefined;
        this._lastFilterW = undefined;
        this._lastFilterH = undefined;
      }
      this._applyBackdropCss();
      return;
    }

    this._removeFallbackLayers();
    if (!this._activeStages().hasAny) {
      this._buildSeq++;
      if (this._filter) {
        releaseFilterResult(this._filter);
        this._filter = undefined;
        this._lastFilterW = undefined;
        this._lastFilterH = undefined;
      }
      this._applyBackdropCss();
      return;
    }
    if (LiquidGlassSurface._supportsSvgBackdrop) {
      this._scheduleRebuild(false);
    }
  }

  destroy() {
    this._isDestroyed = true;
    this._buildSeq++;
    this._stopLoop();
    if (this._rebuildRaf) {
      cancelAnimationFrame(this._rebuildRaf);
      this._rebuildRaf = null;
    }
    if (this._resizeRebuildTimer !== null) {
      clearTimeout(this._resizeRebuildTimer);
      this._resizeRebuildTimer = null;
    }
    this._unbindInteractionEvents();
    this._unobserveResize?.();
    this._unobserveResize = undefined;
    this._mutationObserver?.disconnect();
    this._intersectionObserver?.disconnect();
    releaseFilterResult(this._filter);
    this._filter = undefined;
    this._removeFallbackLayers();
    this._causticLayer?.remove();
    this._causticLayer = undefined;
    this._inner?.remove();
    this._inner = undefined;
    this.el.removeAttribute("data-lg-surface");
    this.el.removeAttribute("data-lg-hovered");
    this.el.removeAttribute("data-lg-refraction");
    this.el.removeAttribute("data-lg-tier");
    this.el.removeAttribute("data-lg-caustics");
    this._withInternalStyle(() => {
      const s = this.el.style as CSSStyleDeclaration & {
        webkitMaskImage?: string;
        webkitMaskSize?: string;
        webkitMaskPosition?: string;
        webkitMaskRepeat?: string;
      };
      this.el.style.backdropFilter = "";
      this.el.style.removeProperty("-webkit-backdrop-filter");
      this.el.style.transform = "";
      this.el.style.boxShadow = "";
      if (s.maskImage || s.webkitMaskImage) {
        s.maskImage = "";
        s.webkitMaskImage = "";
        s.maskSize = "";
        s.webkitMaskSize = "";
        s.maskPosition = "";
        s.webkitMaskPosition = "";
        s.maskRepeat = "";
        s.webkitMaskRepeat = "";
      }
    });
  }
}
