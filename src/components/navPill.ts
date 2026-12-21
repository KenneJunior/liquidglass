/**
 * LiquidGlassNavPill — Scroll-reactive width-morphing bottom navigation pill.
 *
 * Composes LiquidGlassPill (exact capsule/stadium SDF refraction) with:
 * - Unified continuous Hooke's-law spring physics inspired by LiquidGlassDock
 *   (interruptible mid-flight with preserved momentum, zero stop-start hitches)
 * - Magnetic gliding glass droplet indicator with velocity stretch, skew & press squish
 * - Subtle volume-preserving capsule elasticity during length changes
 * - Live pointer-tracking specular Fresnel rim & chromatic edge glow
 * - Passive scroll listener with hysteresis (scroll down shrinks width, scroll up expands)
 * - Configurable collapsed icon (any item id, '__active__', or custom Lucide/FA/SVG icon)
 * - Label modes ('none' | 'active' | 'always') and alignment ('left' | 'center' | 'right')
 * - Full keyboard navigation (ArrowLeft/Right, Home/End, Escape to collapse) and ARIA semantics
 */

import type {
  NavPillAlign,
  NavPillCollapseAlign,
  NavPillItem,
  NavPillLabelMode,
  NavPillOptions,
  PillOptions,
} from "../types/Types.ts";
import {
  NAVPILL_LIQUID_SPRINGS,
  boundaryNavPillFocusIndex,
  computeNavPillExpandedWidth,
  computeNavPillItemMorphState,
  computeNavPillLengthStretch,
  computeNavPillMorphFrame,
  computeNavPillProgressFromWidth,
  computeNavPillSlideOffsetX,
  computeNavPillWidthSpringParams,
  createNavPillScrollState,
  resolveCollapsedIcon,
  stepNavPillFocusIndex,
  stepNavPillScrollState,
  type NavPillScrollTrackerState,
  type NavPillWidthSpringMode,
} from "../core/NavPillUtils.ts";
import {
  computeGelVelocitySkew,
  computeSquishTransform,
} from "../core/OpticsMath.ts";
import { isReducedMotionActive } from "../core/PerformanceUtils.ts";
import { Spring } from "../core/Spring.ts";
import { LiquidGlassPill } from "./pill.ts";

let _navPillSeq = 0;

export class LiquidGlassNavPill {
  readonly el: HTMLElement;
  private readonly rimEl: HTMLDivElement;
  private readonly itemsWrapEl: HTMLDivElement;
  private readonly indicatorEl: HTMLDivElement;
  private readonly collapsedBtnEl: HTMLButtonElement;
  private readonly collapsedIconEl: HTMLSpanElement;
  private readonly itemButtons: HTMLButtonElement[] = [];
  private readonly itemsTrackId: string;
  private readonly hostContainer: HTMLElement;
  private surface: LiquidGlassPill;
  private opts: NavPillOptions;
  private _items: NavPillItem[] = [];
  private _activeId = "";
  private _collapsed = false;
  private _collapsedResolvedId: string | null = null;
  private _expandedWidth = 280;
  private _lastTrackWidth = 0;
  private _lastFrameTime = 0;
  private _rafId: number | null = null;
  private _scrollTarget: HTMLElement | Window | null = null;
  private _scrollState: NavPillScrollTrackerState;
  private _resizeObserver: ResizeObserver | null = null;
  private _resizeRafId: number | null = null;
  private _isHovered = false;
  private _isPressed = false;
  private _pointerPx = 0.5; // normalized [0..1] across pill width
  private _pointerPy = 0.25; // normalized [0..1] across pill height
  private _didFireCompleteForTarget = true;
  private _isDestroyed = false;

  // Unified continuous spring oscillators (shared physics language with LiquidGlassDock)
  private spWidth: Spring;
  private spSlideX: Spring;
  private spIndX: Spring;
  private spIndW: Spring;
  private spIndStretch: Spring;
  private spIndSkew: Spring;
  private spIndPress: Spring;
  private spHoverGlow: Spring;
  private spLift: Spring;

  constructor(container: HTMLElement, options: NavPillOptions) {
    this.hostContainer = container;
    this.opts = {
      align: "center",
      collapseAlign: "same",
      labelMode: "none",
      height: 58,
      paddingX: 7,
      itemGap: 4,
      minItemWidth: 46,
      duration: 420,
      autoCollapse: true,
      scrollDownThreshold: 36,
      scrollUpThreshold: 22,
      topRevealOffset: 28,
      closeOnEscape: true,
      collapsed: false,
      accentColor: "#818cf8",
      tintOpacity: 0.14,
      maxTilt: 0,
      magneticPull: 0,
      glassThickness: 86,
      bezelWidth: 18,
      refractiveIndex: 1.56,
      refractionScale: 1.12,
      specularAlpha: 0.52,
      aberration: 0.24,
      hoverGlow: 0.36,
      caustics: 0.26,
      ariaLabel: "Bottom navigation",
      ...options,
      backdrop: {
        blur: 14,
        saturation: 1.62,
        brightness: 1.04,
        grain: 0,
        ...options.backdrop,
      },
    };

    _navPillSeq += 1;
    this.itemsTrackId = `lg-navpill-items-${_navPillSeq}`;
    this._items = [...(this.opts.items ?? [])];
    this._activeId = this._resolveInitialActiveId(this.opts.activeId);
    this._collapsed = Boolean(this.opts.collapsed);
    this._scrollState = createNavPillScrollState(0, this._collapsed);

    const [initWStiff, initWDamp] = computeNavPillWidthSpringParams(
      this.opts.duration ?? 420,
      this._collapsed ? "collapse" : "expand",
      {
        stiffness: this.opts.springStiffness,
        damping: this.opts.springDamping,
      }
    );
    this.spWidth = new Spring(this._getCollapsedSize(), initWStiff, initWDamp);
    this.spSlideX = new Spring(0, initWStiff, initWDamp);
    this.spIndX = new Spring(0, NAVPILL_LIQUID_SPRINGS.indicatorX[0], NAVPILL_LIQUID_SPRINGS.indicatorX[1]);
    this.spIndW = new Spring(46, NAVPILL_LIQUID_SPRINGS.indicatorW[0], NAVPILL_LIQUID_SPRINGS.indicatorW[1]);
    this.spIndStretch = new Spring(0, NAVPILL_LIQUID_SPRINGS.indicatorStretch[0], NAVPILL_LIQUID_SPRINGS.indicatorStretch[1]);
    this.spIndSkew = new Spring(0, NAVPILL_LIQUID_SPRINGS.indicatorSkew[0], NAVPILL_LIQUID_SPRINGS.indicatorSkew[1]);
    this.spIndPress = new Spring(1, NAVPILL_LIQUID_SPRINGS.indicatorPress[0], NAVPILL_LIQUID_SPRINGS.indicatorPress[1]);
    this.spHoverGlow = new Spring(0, NAVPILL_LIQUID_SPRINGS.hoverGlow[0], NAVPILL_LIQUID_SPRINGS.hoverGlow[1]);
    this.spLift = new Spring(0, NAVPILL_LIQUID_SPRINGS.pillLift[0], NAVPILL_LIQUID_SPRINGS.pillLift[1]);

    // Ensure the host container forms a full-width positioning track for smooth side sliding
    if (getComputedStyle(container).position === "static") {
      container.style.position = "relative";
    }
    container.style.width = "100%";

    // Outer morphing glass pill (<nav> landmark)
    this.el = document.createElement("nav");
    this.el.className = "lg-navpill liquid-glass";
    this.el.setAttribute("aria-label", this.opts.ariaLabel ?? "Bottom navigation");
    this.el.setAttribute("data-lg-collapsed", this._collapsed ? "true" : "false");
    this.el.setAttribute("data-lg-align", this.opts.align ?? "center");
    this.el.setAttribute("data-lg-collapse-align", this.opts.collapseAlign ?? "same");
    this.el.setAttribute("data-lg-labels", this.opts.labelMode ?? "none");

    // Live pointer-tracked specular rim overlay (matches dock trayRim + prism fringe)
    this.rimEl = document.createElement("div");
    this.rimEl.className = "lg-navpill-rim";
    this.rimEl.setAttribute("aria-hidden", "true");

    // Gliding liquid glass active droplet indicator
    this.indicatorEl = document.createElement("div");
    this.indicatorEl.className = "lg-navpill-indicator";
    this.indicatorEl.setAttribute("aria-hidden", "true");

    // Expanded navigation items strip
    this.itemsWrapEl = document.createElement("div");
    this.itemsWrapEl.id = this.itemsTrackId;
    this.itemsWrapEl.className = "lg-navpill-items";
    this.itemsWrapEl.setAttribute("role", "list");
    this.itemsWrapEl.appendChild(this.indicatorEl);

    // Collapsed single-icon expand trigger
    this.collapsedBtnEl = document.createElement("button");
    this.collapsedBtnEl.type = "button";
    this.collapsedBtnEl.className = "lg-navpill-collapsed-btn";
    this.collapsedBtnEl.setAttribute("aria-controls", this.itemsTrackId);
    this.collapsedBtnEl.setAttribute("aria-expanded", this._collapsed ? "false" : "true");
    this.collapsedIconEl = document.createElement("span");
    this.collapsedIconEl.className = "lg-navpill-collapsed-icon";
    this.collapsedIconEl.setAttribute("aria-hidden", "true");
    this.collapsedBtnEl.appendChild(this.collapsedIconEl);

    this.el.appendChild(this.rimEl);
    this.el.appendChild(this.itemsWrapEl);
    this.el.appendChild(this.collapsedBtnEl);

    this._renderItems();
    this._syncCollapsedIcon();
    this._applyVisualOptions();

    container.appendChild(this.el);

    this.surface = new LiquidGlassPill(this.el, this._toPillOptions());

    // Measure natural expanded width once mounted, then snap initial springs cleanly
    this._expandedWidth = this._measureExpandedWidth();
    this._lastTrackWidth = this._getTrackWidth();
    const initWidth = this._collapsed ? this._getCollapsedSize() : this._expandedWidth;
    const initSlideX = this._computeTargetSlideX(this._collapsed);
    this.spWidth.setValue(initWidth);
    this.spWidth.setTarget(initWidth);
    this.spSlideX.setValue(initSlideX);
    this.spSlideX.setTarget(initSlideX);
    this._snapIndicatorToActive();
    this._syncAccessibilityState(this._collapsed);
    this._applyLiveFrame(0, 0, 1, 0, 0);

    // Bind interaction listeners
    this.collapsedBtnEl.addEventListener("click", this._onCollapsedClick);
    this.el.addEventListener("keydown", this._onKeyDown);
    this.el.addEventListener("pointerenter", this._onPointerEnter);
    this.el.addEventListener("pointermove", this._onPointerMove);
    this.el.addEventListener("pointerleave", this._onPointerLeave);
    this.el.addEventListener("pointerdown", this._onPointerDown);
    window.addEventListener("pointerup", this._onWindowPointerUp, { passive: true });

    this._bindScrollTarget(this.opts.scrollTarget ?? null);

    if (typeof ResizeObserver !== "undefined") {
      // Observe the non-self-sized anchor parent so pill width morphs never
      // feed back into ResizeObserver notifications.
      const resizeTarget = container.parentElement ?? container;
      this._resizeObserver = new ResizeObserver(() => {
        if (this._isDestroyed || this._resizeRafId !== null) return;
        this._resizeRafId = requestAnimationFrame(() => {
          this._resizeRafId = null;
          if (this._isDestroyed) return;
          const nextW = this._measureExpandedWidth();
          const nextTrackW = this._getTrackWidth();
          const widthChanged = Math.abs(nextW - this._expandedWidth) >= 1;
          const trackChanged = Math.abs(nextTrackW - this._lastTrackWidth) >= 1;
          if (!widthChanged && !trackChanged) return;
          this._expandedWidth = nextW;
          this._lastTrackWidth = nextTrackW;
          if (!this._collapsed) {
            this._retargetWidth(nextW, "resize");
          } else if (trackChanged) {
            this._retargetSlideX(this._computeTargetSlideX(true), "resize");
          }
          this._targetIndicatorToActive(true);
        });
      });
      this._resizeObserver.observe(resizeTarget);
    }
  }

  private _resolveInitialActiveId(candidate?: string): string {
    if (candidate && this._items.some((item) => item.id === candidate)) {
      return candidate;
    }
    const firstEnabled = this._items.find((item) => !item.disabled);
    return firstEnabled?.id ?? this._items[0]?.id ?? "";
  }

  private _getHeight(): number {
    return Math.max(44, Math.round(this.opts.height ?? 58));
  }

  private _getCollapsedSize(): number {
    return this._getHeight();
  }

  private _toPillOptions(): PillOptions {
    return {
      maxTilt: this.opts.maxTilt ?? 0,
      magneticPull: this.opts.magneticPull ?? 0,
      glassThickness: this.opts.glassThickness ?? 86,
      bezelWidth: this.opts.bezelWidth ?? 18,
      refractiveIndex: this.opts.refractiveIndex ?? 1.56,
      refractionScale: this.opts.refractionScale ?? 1.12,
      specularAlpha: this.opts.specularAlpha ?? 0.52,
      aberration: this.opts.aberration ?? 0.24,
      hoverGlow: this.opts.hoverGlow ?? 0.36,
      caustics: this.opts.caustics ?? 0.26,
      enableOrb: this.opts.enableOrb ?? true,
      backdrop: {
        blur: this.opts.backdrop?.blur ?? 14,
        saturation: this.opts.backdrop?.saturation ?? 1.62,
        brightness: this.opts.backdrop?.brightness ?? 1.04,
        grain: this.opts.backdrop?.grain ?? 0,
      },
    };
  }

  private _applyVisualOptions(): void {
    const s = this.el.style;
    const h = this._getHeight();
    const padX = Math.max(4, Math.round(this.opts.paddingX ?? 7));
    const gap = Math.max(0, Math.round(this.opts.itemGap ?? 4));
    const minItemW = Math.max(40, Math.round(this.opts.minItemWidth ?? 46));
    const accent = this.opts.accentColor ?? "#818cf8";
    const tint = Math.max(0, Math.min(0.45, this.opts.tintOpacity ?? 0.14));

    s.height = `${h}px`;
    s.borderRadius = `${h / 2}px`;
    this.hostContainer.style.height = `${h}px`;
    s.setProperty("--lg-navpill-h", `${h}px`);
    s.setProperty("--lg-navpill-pad-x", `${padX}px`);
    s.setProperty("--lg-navpill-gap", `${gap}px`);
    s.setProperty("--lg-navpill-item-min-w", `${minItemW}px`);
    s.setProperty("--lg-navpill-accent", accent);
    s.setProperty("--lg-navpill-tint", tint.toFixed(3));
    const prismAlpha = Math.min(0.28, Math.max(0, this.opts.aberration ?? 0.24) * 0.45);
    s.setProperty("--lg-navpill-prism", prismAlpha.toFixed(3));
    this.el.setAttribute("data-lg-align", this.opts.align ?? "center");
    this.el.setAttribute("data-lg-collapse-align", this.opts.collapseAlign ?? "same");
    this.el.setAttribute("data-lg-labels", this.opts.labelMode ?? "none");

    if (this.opts.maxTilt !== undefined) s.setProperty("--lg-max-tilt", String(this.opts.maxTilt));
    if (this.opts.magneticPull !== undefined) s.setProperty("--lg-magnetic-pull", String(this.opts.magneticPull));
    if (this.opts.glassThickness !== undefined) s.setProperty("--lg-glass-thickness", String(this.opts.glassThickness));
    if (this.opts.bezelWidth !== undefined) s.setProperty("--lg-bezel-width", String(this.opts.bezelWidth));
    if (this.opts.refractiveIndex !== undefined) s.setProperty("--lg-refractive-index", String(this.opts.refractiveIndex));
    if (this.opts.refractionScale !== undefined) s.setProperty("--lg-refraction-scale", String(this.opts.refractionScale));
    if (this.opts.specularAlpha !== undefined) s.setProperty("--lg-specular-alpha", String(this.opts.specularAlpha));
    if (this.opts.aberration !== undefined) s.setProperty("--lg-aberration", String(this.opts.aberration));
    if (this.opts.hoverGlow !== undefined) s.setProperty("--lg-hover-glow", String(this.opts.hoverGlow));
    if (this.opts.caustics !== undefined) s.setProperty("--lg-caustics", String(this.opts.caustics));
    if (this.opts.backdrop?.blur !== undefined) s.setProperty("--lg-blur", String(this.opts.backdrop.blur));
    if (this.opts.backdrop?.saturation !== undefined) s.setProperty("--lg-saturation", String(this.opts.backdrop.saturation));
    if (this.opts.backdrop?.brightness !== undefined) s.setProperty("--lg-brightness", String(this.opts.backdrop.brightness));
    if (this.opts.backdrop?.grain !== undefined) s.setProperty("--lg-grain", String(this.opts.backdrop.grain));
  }

  private _renderItems(): void {
    for (const btn of this.itemButtons) {
      btn.remove();
    }
    this.itemButtons.length = 0;

    const labelMode = this.opts.labelMode ?? "none";

    this._items.forEach((item, index) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lg-navpill-item";
      btn.setAttribute("data-navpill-id", item.id);
      btn.setAttribute("role", "listitem");
      btn.setAttribute("aria-label", item.label);
      btn.setAttribute("title", item.label);
      if (item.disabled) {
        btn.disabled = true;
      }

      const isActive = item.id === this._activeId;
      btn.classList.toggle("is-active", isActive);
      if (isActive) {
        btn.setAttribute("aria-current", "page");
      }

      const iconSpan = document.createElement("span");
      iconSpan.className = "lg-navpill-icon";
      iconSpan.setAttribute("aria-hidden", "true");
      iconSpan.innerHTML = item.icon;
      btn.appendChild(iconSpan);

      const showLabel =
        labelMode === "always" || (labelMode === "active" && isActive);
      if (showLabel) {
        const labelSpan = document.createElement("span");
        labelSpan.className = "lg-navpill-label";
        labelSpan.textContent = item.label;
        btn.appendChild(labelSpan);
      }

      btn.addEventListener("click", () => {
        if (item.disabled || this._isDestroyed) return;
        this.setActive(item.id, true);
        this.opts.onSelect?.(item.id, item, index);
      });

      this.itemsWrapEl.appendChild(btn);
      this.itemButtons.push(btn);
    });
  }

  private _syncCollapsedIcon(): void {
    const resolved = resolveCollapsedIcon(this._items, {
      collapsedItemId: this.opts.collapsedItemId,
      activeId: this._activeId,
      customIcon: this.opts.collapsedIcon,
      customLabel: this.opts.collapsedAriaLabel,
    });
    this._collapsedResolvedId = resolved.id;
    this.collapsedIconEl.innerHTML = resolved.icon;
    this.collapsedBtnEl.setAttribute("aria-label", resolved.label);
    this.collapsedBtnEl.setAttribute("title", resolved.label);
    this.el.setAttribute("data-lg-collapsed-icon-id", resolved.id ?? "custom");
  }

  private _getAnchorButton(): HTMLButtonElement | null {
    if (!this._collapsedResolvedId) return null;
    return (
      this.itemButtons.find(
        (btn) => btn.getAttribute("data-navpill-id") === this._collapsedResolvedId
      ) ?? null
    );
  }

  private _getTrackWidth(): number {
    return (
      this.hostContainer.clientWidth ||
      this.hostContainer.parentElement?.clientWidth ||
      this._expandedWidth
    );
  }

  private _computeTargetSlideX(collapsed: boolean): number {
    return computeNavPillSlideOffsetX(
      this._getTrackWidth(),
      this._expandedWidth,
      this._getCollapsedSize(),
      this.opts.align ?? "center",
      this.opts.collapseAlign ?? "same",
      collapsed ? 0 : 1
    );
  }

  private _retargetSlideX(
    targetX: number,
    mode: NavPillWidthSpringMode,
    immediate = false
  ): void {
    const [stiff, damp] = computeNavPillWidthSpringParams(
      this.opts.duration ?? 420,
      mode,
      {
        stiffness: this.opts.springStiffness,
        damping: this.opts.springDamping,
      }
    );
    this.spSlideX.setPhysics(stiff, damp);
    this.spSlideX.setTarget(targetX);
    if (immediate || isReducedMotionActive()) {
      this.spSlideX.setValue(targetX);
      this._applyLiveFrame(0, 0, 1, 0, 0);
      return;
    }
    this._kick();
  }

  private _measureExpandedWidth(): number {
    // Non-destructive measurement directly from button widths (no style toggling / layout thrash)
    const padX = Math.max(4, Math.round(this.opts.paddingX ?? 7));
    const gap = Math.max(0, Math.round(this.opts.itemGap ?? 4));
    const widths = this.itemButtons.map((btn) => btn.offsetWidth || this.opts.minItemWidth || 46);
    const computed = computeNavPillExpandedWidth(widths, gap, padX, this._getCollapsedSize());
    const parentMax = this.hostContainer.parentElement?.clientWidth || this.hostContainer.clientWidth || 0;
    return parentMax > this._getCollapsedSize() + 8
      ? Math.min(computed, parentMax)
      : computed;
  }

  private _measureActiveIndicatorRect(): { left: number; width: number } | null {
    const activeBtn = this.itemButtons.find(
      (btn) => btn.getAttribute("data-navpill-id") === this._activeId
    );
    if (!activeBtn) return null;
    const width = activeBtn.offsetWidth;
    if (width <= 0) return null;
    return { left: activeBtn.offsetLeft, width };
  }

  private _snapIndicatorToActive(): void {
    const rect = this._measureActiveIndicatorRect();
    if (!rect) {
      this.indicatorEl.style.opacity = "0";
      return;
    }
    this.spIndX.setValue(rect.left);
    this.spIndX.setTarget(rect.left);
    this.spIndW.setValue(rect.width);
    this.spIndW.setTarget(rect.width);
    this.indicatorEl.style.opacity = "1";
  }

  private _targetIndicatorToActive(immediate = false): void {
    const rect = this._measureActiveIndicatorRect();
    if (!rect) {
      this.indicatorEl.style.opacity = "0";
      return;
    }
    this.indicatorEl.style.opacity = "1";
    if (immediate || isReducedMotionActive()) {
      this.spIndX.setValue(rect.left);
      this.spIndX.setTarget(rect.left);
      this.spIndW.setValue(rect.width);
      this.spIndW.setTarget(rect.width);
      this._applyLiveFrame(0, 0, 1, 0, 0);
      return;
    }
    this.spIndX.setTarget(rect.left);
    this.spIndW.setTarget(rect.width);
    this._kick();
  }

  private _syncAccessibilityState(collapsed: boolean): void {
    const hasSharedAnchor = this._getAnchorButton() !== null;
    this.el.classList.toggle("is-collapsed", collapsed);
    this.el.setAttribute("data-lg-collapsed", collapsed ? "true" : "false");
    this.collapsedBtnEl.setAttribute("aria-expanded", collapsed ? "false" : "true");

    // In seamless shared-anchor mode, keep itemsWrap visible so the real surviving
    // icon never blinks or swaps out when collapsed.
    this.itemsWrapEl.style.visibility = collapsed && !hasSharedAnchor ? "hidden" : "visible";
    this.itemsWrapEl.style.pointerEvents = collapsed ? "none" : "auto";
    this.itemsWrapEl.setAttribute("aria-hidden", collapsed ? "true" : "false");

    // Collapsed button stays active as the accessible expand hit target overlay.
    this.collapsedBtnEl.style.visibility = collapsed ? "visible" : "hidden";
    this.collapsedBtnEl.style.pointerEvents = collapsed ? "auto" : "none";
    this.collapsedBtnEl.tabIndex = collapsed ? 0 : -1;

    for (const btn of this.itemButtons) {
      btn.tabIndex = collapsed ? -1 : 0;
    }
  }

  private _retargetWidth(targetW: number, mode: NavPillWidthSpringMode, immediate = false): void {
    const [stiff, damp] = computeNavPillWidthSpringParams(
      this.opts.duration ?? 420,
      mode,
      {
        stiffness: this.opts.springStiffness,
        damping: this.opts.springDamping,
      }
    );
    const targetSlideX = this._computeTargetSlideX(this._collapsed);
    this.spWidth.setPhysics(stiff, damp);
    this.spWidth.setTarget(targetW);
    this.spSlideX.setPhysics(stiff, damp);
    this.spSlideX.setTarget(targetSlideX);
    this._didFireCompleteForTarget = false;

    if (immediate || isReducedMotionActive()) {
      this.spWidth.setValue(targetW);
      this.spSlideX.setValue(targetSlideX);
      this._syncAccessibilityState(this._collapsed);
      this._applyLiveFrame(0, 0, 1, 0, 0);
      this.surface.refreshLiveVars();
      this._didFireCompleteForTarget = true;
      this.opts.onComplete?.(this._collapsed);
      return;
    }

    // Keep layers visible during seamless continuous morph
    this.itemsWrapEl.style.visibility = "visible";
    this.collapsedBtnEl.style.visibility = this._getAnchorButton() ? "visible" : "visible";
    this._kick();
  }

  private _applyLiveFrame(
    indStretch: number,
    indSkewDeg: number,
    indPress: number,
    widthVelocity: number,
    liftY: number
  ): void {
    const h = this._getHeight();
    const collapsedSize = this._getCollapsedSize();
    const curW = Math.max(collapsedSize * 0.94, this.spWidth.getValue());
    const curSlideX = this.spSlideX.getValue();
    const progress = computeNavPillProgressFromWidth(curW, collapsedSize, this._expandedWidth);
    const clampedP = Math.max(0, Math.min(1, progress));
    const frame = computeNavPillMorphFrame(this._expandedWidth, collapsedSize, h, progress);
    const elasticityCap = Math.max(0, Math.min(0.08, this.opts.elasticity ?? 0.032));
    const stretch = isReducedMotionActive()
      ? { scaleX: 1, scaleY: 1 }
      : computeNavPillLengthStretch(widthVelocity, elasticityCap);

    this.el.style.width = `${curW.toFixed(2)}px`;
    this.el.style.borderRadius = `${frame.borderRadiusPx}px`;
    this.el.style.transform = `translate3d(${curSlideX.toFixed(2)}px, ${liftY.toFixed(2)}px, 0) scale(${stretch.scaleX}, ${stretch.scaleY})`;

    const anchorBtn = this._getAnchorButton();
    const hasSharedAnchor = anchorBtn !== null;
    const wrapCenterX = this.itemsWrapEl.offsetWidth / 2;

    if (hasSharedAnchor) {
      // Seamless Apple iOS morph: keep itemsWrap alive at full opacity while the
      // surviving anchor icon glides to the exact dead center of the shrinking pill
      // and siblings softly tuck inward, blur slightly, and dissolve away.
      this.itemsWrapEl.style.opacity = "1";
      this.itemsWrapEl.style.transform = "translate3d(-50%, -50%, 0)";

      // Hide duplicate standalone icon so the real surviving icon never blinks or doubles
      this.collapsedIconEl.style.opacity = "0";
      this.collapsedBtnEl.style.opacity = "1";
      this.collapsedBtnEl.style.transform = "translate3d(-50%, -50%, 0)";

      let anchorTranslateX = 0;
      const isLabelVisible = (this.opts.labelMode ?? "none") !== "none";

      for (const btn of this.itemButtons) {
        const isAnchor = btn === anchorBtn;
        let centerOffsetPx = btn.offsetLeft + btn.offsetWidth / 2 - wrapCenterX;
        if (isAnchor && isLabelVisible) {
          const iconEl = btn.querySelector(".lg-navpill-icon") as HTMLElement | null;
          if (iconEl) {
            centerOffsetPx = btn.offsetLeft + iconEl.offsetLeft + iconEl.offsetWidth / 2 - wrapCenterX;
          }
        }
        const m = computeNavPillItemMorphState({
          isAnchorItem: isAnchor,
          itemCenterOffsetPx: centerOffsetPx,
          expandProgress: clampedP,
          hasSharedAnchor: true,
        });
        if (isAnchor) anchorTranslateX = m.translateXPx;

        btn.style.opacity = String(m.opacity);
        btn.style.transform =
          m.translateXPx === 0 && m.scale === 1
            ? ""
            : `translate3d(${m.translateXPx}px, 0, 0) scale(${m.scale})`;
        btn.style.filter = m.blurPx > 0.05 ? `blur(${m.blurPx}px)` : "";
        btn.style.zIndex = isAnchor ? "3" : "1";
        btn.style.pointerEvents = this._collapsed ? "none" : m.opacity > 0.35 ? "auto" : "none";

        const labelEl = btn.querySelector(".lg-navpill-label") as HTMLElement | null;
        if (labelEl) {
          labelEl.style.opacity = String(m.labelOpacity);
        }
      }

      // Active glass droplet glides with the surviving anchor icon if active, or fades out smoothly
      const indX = this.spIndX.getValue();
      const indW = Math.max(24, this.spIndW.getValue());
      const { sx, sy } = computeSquishTransform(indPress, indStretch);
      const isAnchorActive = this._activeId === this._collapsedResolvedId;
      const indSlideOffset = isAnchorActive ? anchorTranslateX : 0;
      const indFade = isAnchorActive
        ? Math.max(0, Math.min(1, (clampedP - 0.08) / 0.44))
        : Math.max(0, Math.min(1, (clampedP - 0.32) / 0.44));
      this.indicatorEl.style.opacity = String(Number(indFade.toFixed(3)));
      this.indicatorEl.style.width = `${indW.toFixed(2)}px`;
      this.indicatorEl.style.transform = `translate3d(${(indX + indSlideOffset).toFixed(2)}px, -50%, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)}) skewX(${indSkewDeg.toFixed(2)}deg)`;
    } else {
      // Custom standalone collapsed icon fallback: dissolve siblings cleanly into custom icon
      this.itemsWrapEl.style.opacity = String(frame.itemsOpacity);
      this.itemsWrapEl.style.transform = `translate3d(-50%, -50%, 0) scale(${frame.itemsScale})`;
      for (const btn of this.itemButtons) {
        btn.style.opacity = "1";
        btn.style.transform = "";
        btn.style.filter = "";
        btn.style.zIndex = "1";
      }

      this.collapsedIconEl.style.opacity = "1";
      this.collapsedBtnEl.style.opacity = String(frame.collapsedIconOpacity);
      this.collapsedBtnEl.style.transform = `translate3d(-50%, -50%, 0) scale(${frame.collapsedIconScale})`;

      const indX = this.spIndX.getValue();
      const indW = Math.max(24, this.spIndW.getValue());
      const { sx, sy } = computeSquishTransform(indPress, indStretch);
      this.indicatorEl.style.opacity = "1";
      this.indicatorEl.style.width = `${indW.toFixed(2)}px`;
      this.indicatorEl.style.transform = `translate3d(${indX.toFixed(2)}px, -50%, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)}) skewX(${indSkewDeg.toFixed(2)}deg)`;
    }

    // Live pointer-tracking specular rim + subtle chromatic prism fringe driven by CSS vars
    // so Dark & Light themes style the exact same GPU-composited highlight cleanly.
    const hg = this.spHoverGlow.getValue();
    this.el.style.setProperty("--lg-navpill-px", `${(this._pointerPx * 100).toFixed(1)}%`);
    this.el.style.setProperty("--lg-navpill-py", `${(this._pointerPy * 100).toFixed(1)}%`);
    this.el.style.setProperty("--lg-navpill-hg", hg.toFixed(3));
  }

  private _kick(): void {
    if (this._rafId !== null || this._isDestroyed) return;
    this._lastFrameTime = performance.now();
    this._rafId = requestAnimationFrame(this._loop);
  }

  private _loop = (now: number): void => {
    this._rafId = null;
    if (this._isDestroyed) return;

    const rawDt = (now - this._lastFrameTime) / 1000;
    this._lastFrameTime = now;
    const dt = Math.max(0.004, Math.min(0.032, rawDt || 1 / 60));

    const prevW = this.spWidth.getValue();
    const curW = this.spWidth.update(dt);
    const widthVel = (curW - prevW) / dt;

    this.spSlideX.update(dt);

    const prevIndX = this.spIndX.getValue();
    const curIndX = this.spIndX.update(dt);
    const indVel = (curIndX - prevIndX) / dt;
    this.spIndW.update(dt);

    const speed = Math.abs(indVel);
    this.spIndStretch.setTarget(Math.min(0.28, speed / 780));
    const indStretch = this.spIndStretch.update(dt);
    this.spIndSkew.setTarget(computeGelVelocitySkew(indVel, 0) * 0.72);
    const indSkewDeg = this.spIndSkew.update(dt);
    const indPress = this.spIndPress.update(dt);
    this.spHoverGlow.update(dt);
    const liftY = this.spLift.update(dt);

    this._applyLiveFrame(indStretch, indSkewDeg, indPress, widthVel, liftY);

    const settled =
      this.spWidth.isSettled() &&
      this.spSlideX.isSettled() &&
      Math.abs(widthVel) < 4 &&
      this.spIndX.isSettled() &&
      this.spIndW.isSettled() &&
      this.spIndStretch.isSettled() &&
      this.spIndSkew.isSettled() &&
      this.spIndPress.isSettled() &&
      this.spHoverGlow.isSettled() &&
      this.spLift.isSettled();

    if (settled) {
      this.spWidth.setValue(this.spWidth.getTarget());
      this.spSlideX.setValue(this.spSlideX.getTarget());
      this.spIndX.setValue(this.spIndX.getTarget());
      this.spIndW.setValue(this.spIndW.getTarget());
      this._syncAccessibilityState(this._collapsed);
      this._applyLiveFrame(0, 0, 1, 0, liftY);
      this.surface.refreshLiveVars();
      if (!this._didFireCompleteForTarget) {
        this._didFireCompleteForTarget = true;
        this.opts.onComplete?.(this._collapsed);
      }
      return;
    }

    this._rafId = requestAnimationFrame(this._loop);
  };

  // ── Pointer hover/press handlers (tactile dock sibling feel) ─────────────

  private _onPointerEnter = (): void => {
    if (this._isDestroyed) return;
    this._isHovered = true;
    this.spHoverGlow.setTarget(1);
    this.spLift.setTarget(-1.5);
    this._kick();
  };

  private _onPointerMove = (e: PointerEvent): void => {
    if (this._isDestroyed) return;
    const rect = this.el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this._pointerPx = Math.max(0.04, Math.min(0.96, (e.clientX - rect.left) / rect.width));
    this._pointerPy = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
    this._kick();
  };

  private _onPointerLeave = (): void => {
    if (this._isDestroyed) return;
    this._isHovered = false;
    this.spHoverGlow.setTarget(0);
    this.spLift.setTarget(0);
    this._kick();
  };

  private _onPointerDown = (): void => {
    if (this._isDestroyed) return;
    this._isPressed = true;
    this.spIndPress.setTarget(0.92);
    this.spLift.setTarget(0.8);
    this._kick();
  };

  private _onWindowPointerUp = (): void => {
    if (!this._isPressed || this._isDestroyed) return;
    this._isPressed = false;
    this.spIndPress.setTarget(1);
    this.spLift.setTarget(this._isHovered ? -1.5 : 0);
    this._kick();
  };

  // ── Scroll tracking ─────────────────────────────────────────────────────

  private _getScrollPosition(): number {
    const target = this._scrollTarget;
    if (!target) return 0;
    if (typeof Window !== "undefined" && target instanceof Window) {
      return window.scrollY || window.pageYOffset || 0;
    }
    return (target as HTMLElement).scrollTop || 0;
  }

  private _onScroll = (): void => {
    if (this._isDestroyed) return;
    const y = this._getScrollPosition();
    const res = stepNavPillScrollState(this._scrollState, y, {
      autoCollapse: this.opts.autoCollapse !== false,
      downThreshold: this.opts.scrollDownThreshold ?? 36,
      upThreshold: this.opts.scrollUpThreshold ?? 22,
      topRevealOffset: this.opts.topRevealOffset ?? 28,
    });
    this._scrollState = res.nextState;

    if (res.action === "collapse") {
      this.setCollapsed(true, false, "scroll");
    } else if (res.action === "expand") {
      this.setCollapsed(false, false, "scroll");
    }
  };

  private _bindScrollTarget(target: HTMLElement | Window | null): void {
    if (this._scrollTarget) {
      this._scrollTarget.removeEventListener("scroll", this._onScroll);
    }
    this._scrollTarget = target;
    if (this._scrollTarget) {
      this._scrollState = createNavPillScrollState(
        this._getScrollPosition(),
        this._collapsed
      );
      this._scrollTarget.addEventListener("scroll", this._onScroll, {
        passive: true,
      });
    }
  }

  private _onCollapsedClick = (): void => {
    if (this._isDestroyed) return;
    if (this._collapsed) {
      this.setCollapsed(false, false, "click");
      const targetBtn =
        this.itemButtons.find(
          (b) => b.getAttribute("data-navpill-id") === this._activeId
        ) ?? this.itemButtons[0];
      if (targetBtn) {
        window.setTimeout(() => {
          if (!this._isDestroyed && !this._collapsed) targetBtn.focus();
        }, 60);
      }
    }
  };

  private _onKeyDown = (e: KeyboardEvent): void => {
    if (this._isDestroyed) return;

    if (this._collapsed) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        this._onCollapsedClick();
      }
      return;
    }

    if (e.key === "Escape" && this.opts.closeOnEscape !== false) {
      e.stopPropagation();
      this.setCollapsed(true, false, "keyboard");
      window.setTimeout(() => {
        if (!this._isDestroyed && this._collapsed) this.collapsedBtnEl.focus();
      }, 40);
      return;
    }

    const activeEl = document.activeElement as HTMLElement | null;
    const currentIdx = this.itemButtons.indexOf(activeEl as HTMLButtonElement);
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = stepNavPillFocusIndex(this._items, currentIdx, 1);
      if (next >= 0) this.itemButtons[next]?.focus();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const next = stepNavPillFocusIndex(this._items, currentIdx, -1);
      if (next >= 0) this.itemButtons[next]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      const next = boundaryNavPillFocusIndex(this._items, "first");
      if (next >= 0) this.itemButtons[next]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      const next = boundaryNavPillFocusIndex(this._items, "last");
      if (next >= 0) this.itemButtons[next]?.focus();
    }
  };

  // ── Public API ──────────────────────────────────────────────────────────

  collapse(immediate = false): void {
    this.setCollapsed(true, immediate, "api");
  }

  expand(immediate = false): void {
    this.setCollapsed(false, immediate, "api");
  }

  toggle(immediate = false): void {
    this.setCollapsed(!this._collapsed, immediate, "api");
  }

  isCollapsed(): boolean {
    return this._collapsed;
  }

  setCollapsed(
    collapsed: boolean,
    immediate = false,
    reason: "scroll" | "click" | "keyboard" | "api" = "api"
  ): void {
    if (this._isDestroyed) return;
    const next = Boolean(collapsed);
    if (next === this._collapsed) return;

    this._collapsed = next;
    this._scrollState = {
      ...this._scrollState,
      collapsed: next,
      accumulatedDown: 0,
      accumulatedUp: 0,
    };

    this.el.setAttribute("data-lg-collapsed", next ? "true" : "false");
    this.el.classList.toggle("is-collapsed", next);
    this.collapsedBtnEl.setAttribute("aria-expanded", next ? "false" : "true");

    if (!next) {
      this._expandedWidth = this._measureExpandedWidth();
      this._targetIndicatorToActive(true);
    }

    this.opts.onStateChange?.(next, reason);

    const targetW = next ? this._getCollapsedSize() : this._expandedWidth;
    this._retargetWidth(targetW, next ? "collapse" : "expand", immediate);
  }

  getActiveId(): string {
    return this._activeId;
  }

  setActive(id: string, animateWidth = true): void {
    if (this._isDestroyed) return;
    if (!this._items.some((item) => item.id === id)) return;
    if (id === this._activeId) return;

    this._activeId = id;
    const labelMode = this.opts.labelMode ?? "none";

    if (labelMode === "active") {
      this._renderItems();
      this._syncAccessibilityState(this._collapsed);
      const nextW = this._measureExpandedWidth();
      this._expandedWidth = nextW;
      if (!this._collapsed) {
        this._retargetWidth(nextW, "resize", !animateWidth);
      }
      this._targetIndicatorToActive(false);
    } else {
      for (const btn of this.itemButtons) {
        const isAct = btn.getAttribute("data-navpill-id") === id;
        btn.classList.toggle("is-active", isAct);
        if (isAct) {
          btn.setAttribute("aria-current", "page");
        } else {
          btn.removeAttribute("aria-current");
        }
      }
      this._targetIndicatorToActive(false);
    }

    if (this.opts.collapsedItemId === "__active__") {
      this._syncCollapsedIcon();
    }
  }

  setCollapsedItemId(itemId: string): void {
    this.opts.collapsedItemId = itemId;
    this.opts.collapsedIcon = undefined;
    this._syncCollapsedIcon();
    this._syncAccessibilityState(this._collapsed);
    this._applyLiveFrame(0, 0, 1, 0, 0);
  }

  setCollapsedIcon(iconSvgOrHtml: string, ariaLabel?: string): void {
    this.opts.collapsedIcon = iconSvgOrHtml;
    if (ariaLabel !== undefined) this.opts.collapsedAriaLabel = ariaLabel;
    this._syncCollapsedIcon();
    this._syncAccessibilityState(this._collapsed);
    this._applyLiveFrame(0, 0, 1, 0, 0);
  }

  setAlign(align: NavPillAlign): void {
    this.opts.align = align;
    this.el.setAttribute("data-lg-align", align);
    this._retargetSlideX(this._computeTargetSlideX(this._collapsed), "resize");
  }

  setCollapseAlign(collapseAlign: NavPillCollapseAlign): void {
    this.opts.collapseAlign = collapseAlign;
    this.el.setAttribute("data-lg-collapse-align", collapseAlign);
    this._retargetSlideX(this._computeTargetSlideX(this._collapsed), "resize");
  }

  setLabelMode(mode: NavPillLabelMode): void {
    this.opts.labelMode = mode;
    this.el.setAttribute("data-lg-labels", mode);
    this._renderItems();
    this._syncAccessibilityState(this._collapsed);
    const nextW = this._measureExpandedWidth();
    this._expandedWidth = nextW;
    if (!this._collapsed) {
      this._retargetWidth(nextW, "resize");
    }
    this._targetIndicatorToActive(false);
  }

  updateOptions(next: Partial<NavPillOptions>): void {
    if (this._isDestroyed) return;
    const prevCollapsed = this._collapsed;
    const prevScrollTarget = this._scrollTarget;

    this.opts = {
      ...this.opts,
      ...next,
      backdrop: next.backdrop
        ? { ...this.opts.backdrop, ...next.backdrop }
        : this.opts.backdrop,
    };

    const needsRerender =
      next.items !== undefined ||
      next.labelMode !== undefined ||
      next.activeId !== undefined;

    if (next.items !== undefined) {
      this._items = [...next.items];
      this._activeId = this._resolveInitialActiveId(
        next.activeId ?? this._activeId
      );
    } else if (next.activeId !== undefined) {
      this._activeId = this._resolveInitialActiveId(next.activeId);
    }

    if (next.ariaLabel !== undefined) {
      this.el.setAttribute("aria-label", next.ariaLabel);
    }

    this._applyVisualOptions();
    if (needsRerender) {
      this._renderItems();
      this._syncAccessibilityState(this._collapsed);
    }
    this._syncCollapsedIcon();
    this.surface.updateOptions(this._toPillOptions());

    if (
      next.springStiffness !== undefined ||
      next.springDamping !== undefined ||
      next.duration !== undefined
    ) {
      const [stiff, damp] = computeNavPillWidthSpringParams(
        this.opts.duration ?? 420,
        this._collapsed ? "collapse" : "expand",
        {
          stiffness: this.opts.springStiffness,
          damping: this.opts.springDamping,
        }
      );
      this.spWidth.setPhysics(stiff, damp);
      this.spSlideX.setPhysics(stiff, damp);
    }

    if (next.align !== undefined || next.collapseAlign !== undefined) {
      this._retargetSlideX(this._computeTargetSlideX(this._collapsed), "resize");
    }

    if (
      next.height !== undefined ||
      next.paddingX !== undefined ||
      next.itemGap !== undefined ||
      next.minItemWidth !== undefined ||
      needsRerender
    ) {
      const nextW = this._measureExpandedWidth();
      this._expandedWidth = nextW;
      if (this._collapsed) {
        this._retargetWidth(this._getCollapsedSize(), "resize");
      } else {
        this._retargetWidth(nextW, "resize");
      }
      this._targetIndicatorToActive(true);
    }

    if (next.scrollTarget !== undefined && next.scrollTarget !== prevScrollTarget) {
      this._bindScrollTarget(next.scrollTarget);
    }

    if (next.collapsed !== undefined && next.collapsed !== prevCollapsed) {
      this.setCollapsed(Boolean(next.collapsed), false, "api");
    }
  }

  getElement(): HTMLElement {
    return this.el;
  }

  getSurface(): LiquidGlassPill {
    return this.surface;
  }

  destroy(): void {
    if (this._isDestroyed) return;
    this._isDestroyed = true;
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this._resizeRafId !== null) {
      cancelAnimationFrame(this._resizeRafId);
      this._resizeRafId = null;
    }
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
    if (this._scrollTarget) {
      this._scrollTarget.removeEventListener("scroll", this._onScroll);
      this._scrollTarget = null;
    }
    this.collapsedBtnEl.removeEventListener("click", this._onCollapsedClick);
    this.el.removeEventListener("keydown", this._onKeyDown);
    this.el.removeEventListener("pointerenter", this._onPointerEnter);
    this.el.removeEventListener("pointermove", this._onPointerMove);
    this.el.removeEventListener("pointerleave", this._onPointerLeave);
    this.el.removeEventListener("pointerdown", this._onPointerDown);
    window.removeEventListener("pointerup", this._onWindowPointerUp);
    this.surface.destroy();
    this.el.remove();
  }
}
