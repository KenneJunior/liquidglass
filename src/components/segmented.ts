/**
 * LiquidGlassSegmented
 *
 * Multi-option pill bar with a spring-driven refractive glass thumb that glides
 * between segments, subtly stretches mid-flight, and refracts/magnifies the
 * labels underneath as it travels across them.
 */

import type {
  SegmentedItem,
  SegmentedOptions,
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync, releaseFilterResult } from "./filters.ts";
import {
  SEGMENTED_LIQUID_SPRINGS,
  computeSegmentedDragTarget,
  parseRgbColor,
  resolveContrastForeground,
} from "../core/ComponentUtils.ts";
import {
  computeChromaticScales,
  computeGelVelocitySkew,
  computeSegmentedOpticsBounds,
  computeSquishTransform,
  supportsSvgBackdropFilter,
} from "../core/OpticsMath.ts";
import { Spring } from "../core/Spring.ts";

function css(el: HTMLElement, props: Partial<CSSStyleDeclaration>): void {
  Object.assign(el.style, props);
}

interface InternalSegmentedConfig {
  items: SegmentedItem[];
  value: string;
  height: number;
  padding: number;
  gap: number;
  thumbStretch: number;
  accentColor: string;
  thumbColor?: string;
  trackBackground: string;
  refractiveIndex: number;
  glassThickness: number;
  bezelWidth: number;
  refractionScale: number;
  specularAlpha: number;
  aberration: number;
  ariaLabel: string;
  onChange: (value: string, index: number) => void;
}

export class LiquidGlassSegmented {
  private readonly cfg: InternalSegmentedConfig;
  private activeIndex = 0;
  private isDestroyed = false;
  private isPressed = false;
  private isHovered = false;
  private pointerDown = false;
  private hoverRatio = 0.5;
  private dragOffsetFromCenter = 0;

  private spX: Spring;
  private spW: Spring;
  private spStretch: Spring;
  private spRefr: Spring;
  private spPress: Spring;
  private spDragBias: Spring;
  private spSkew: Spring;
  private spGlass: Spring;

  private root!: HTMLElement;
  private thumb!: HTMLElement;
  private thumbLens!: HTMLElement;
  private thumbRim!: HTMLElement;
  private buttons: HTMLButtonElement[] = [];
  private segmentMetrics: Array<{ left: number; width: number }> = [];

  private filter?: FilterCacheResult;
  private filterBuildToken = 0;
  private lastFilterW = 0;
  private lastFilterH = 0;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private resizeObserver?: ResizeObserver;
  private readonly onResizeBound: () => void;

  private static _useBackdrop: boolean | null = null;
  private static get useBackdrop(): boolean {
    if (this._useBackdrop === null) {
      this._useBackdrop = supportsSvgBackdropFilter();
    }
    return this._useBackdrop;
  }

  private static _injectStyles(): void {
    if (document.getElementById("lg-segmented-base-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-segmented-base-styles";
    style.textContent = `
      .lg-seg-root:focus-visible,
      .lg-seg-btn:focus-visible {
        outline: 2px solid #818cf8;
        outline-offset: 3px;
        box-shadow: 0 0 0 5px rgba(15, 23, 42, 0.16);
      }
      .lg-seg-btn {
        appearance: none;
        background: transparent;
        border: none;
        margin: 0;
        font: 600 13.5px/1 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        letter-spacing: 0.01em;
        cursor: pointer;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        white-space: nowrap;
        position: relative;
        z-index: 1;
        transition: color 0.22s ease, transform 0.22s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .lg-seg-btn svg {
        width: 1em;
        height: 1em;
        display: block;
      }
      body[data-stage-backdrop="light"] .lg-seg-root {
        background: rgba(255, 255, 255, 0.56) !important;
        border-color: rgba(15, 23, 42, 0.16) !important;
        box-shadow: inset 0 1px 4px rgba(15, 23, 42, 0.12), 0 10px 26px rgba(15, 23, 42, 0.12) !important;
      }
      body[data-stage-backdrop="light"] .lg-seg-btn {
        text-shadow: none !important;
      }
      body[data-stage-backdrop="light"] .lg-seg-btn[aria-selected="false"] {
        color: rgba(15, 23, 42, 0.72) !important;
      }
      @media (prefers-reduced-motion: reduce) {
        .lg-seg-btn {
          transition-duration: 0.01ms !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  constructor(
    private readonly container: HTMLElement,
    options: SegmentedOptions
  ) {
    const items = options.items?.length
      ? options.items
      : [
          { id: "overview", label: "Overview" },
          { id: "optics", label: "Optics" },
          { id: "physics", label: "Physics" },
        ];
    const initialIdx = Math.max(
      0,
      items.findIndex((it) => it.id === options.value)
    );

    this.cfg = {
      items,
      value: items[initialIdx].id,
      height: options.height ?? 54,
      padding: options.padding ?? 5,
      gap: options.gap ?? 4,
      thumbStretch: options.thumbStretch ?? 0.22,
      accentColor: options.accentColor ?? "#818cf8",
      thumbColor: options.thumbColor,
      trackBackground: options.trackBackground ?? "rgba(12, 14, 24, 0.48)",
      refractiveIndex: options.refractiveIndex ?? 1.55,
      glassThickness: options.glassThickness ?? 68,
      bezelWidth: options.bezelWidth ?? 18,
      refractionScale: options.refractionScale ?? 1.35,
      specularAlpha: options.specularAlpha ?? 0.55,
      aberration: options.aberration ?? 0.45,
      ariaLabel: options.ariaLabel ?? "Segmented control",
      onChange: options.onChange ?? (() => {}),
    };

    this.activeIndex = initialIdx;
    this.spX = new Spring(0, ...SEGMENTED_LIQUID_SPRINGS.x);
    this.spW = new Spring(90, ...SEGMENTED_LIQUID_SPRINGS.w);
    this.spStretch = new Spring(0, ...SEGMENTED_LIQUID_SPRINGS.stretch);
    this.spRefr = new Spring(0, ...SEGMENTED_LIQUID_SPRINGS.refr);
    this.spPress = new Spring(1, ...SEGMENTED_LIQUID_SPRINGS.press);
    this.spDragBias = new Spring(0, ...SEGMENTED_LIQUID_SPRINGS.bias);
    this.spSkew = new Spring(0, ...SEGMENTED_LIQUID_SPRINGS.skew);
    this.spGlass = new Spring(0, ...SEGMENTED_LIQUID_SPRINGS.glass);

    this.onResizeBound = () => {
      if (!this.isDestroyed) this._measureAndSnap(false);
    };

    LiquidGlassSegmented._injectStyles();
    this._buildDOM();
    this._measureAndSnap(false);
    this._buildFilter();
    this._bindEvents();
  }

  private _buildDOM(): void {
    const { height, padding, gap, trackBackground, ariaLabel, items } = this.cfg;
    const radius = height / 2;

    css(this.container, {
      position: "relative",
      display: "inline-block",
      boxSizing: "content-box",
    });

    this.container.innerHTML = "";
    this.buttons = [];

    const root = document.createElement("div");
    root.className = "lg-seg-root";
    root.setAttribute("role", "tablist");
    root.setAttribute("aria-label", ariaLabel);
    css(root, {
      position: "relative",
      display: "inline-flex",
      alignItems: "stretch",
      height: `${height}px`,
      padding: `${padding}px`,
      gap: `${gap}px`,
      borderRadius: `${radius}px`,
      background: trackBackground,
      border: "1px solid rgba(255, 255, 255, 0.11)",
      boxShadow:
        "inset 0 2px 10px rgba(0, 0, 0, 0.45), inset 0 -1px 1px rgba(255, 255, 255, 0.06), 0 12px 32px rgba(0, 0, 0, 0.28)",
      backdropFilter: "blur(14px) saturate(140%)",
      boxSizing: "border-box",
      touchAction: "none",
      userSelect: "none",
      overflow: "visible",
    });
    (root.style as any).webkitBackdropFilter = "blur(14px) saturate(140%)";

    items.forEach((item, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lg-seg-btn";
      btn.setAttribute("role", "tab");
      btn.dataset.id = item.id;
      btn.dataset.index = String(idx);
      const isSelected = idx === this.activeIndex;
      btn.setAttribute("aria-selected", String(isSelected));
      btn.tabIndex = isSelected ? 0 : -1;

      const activeTextColor = this.cfg.thumbColor
        ? resolveContrastForeground("#FFFFFF", this.cfg.thumbColor, 4.5)
        : "#FFFFFF";
      css(btn, {
        height: "100%",
        padding: `0 ${Math.max(16, Math.round(height * 0.36))}px`,
        borderRadius: `${Math.max(8, radius - padding)}px`,
        color: isSelected ? activeTextColor : "rgba(255, 255, 255, 0.68)",
        textShadow:
          isSelected && !this.cfg.thumbColor
            ? "0 1px 8px rgba(255, 255, 255, 0.22)"
            : "none",
      });

      if (item.icon) {
        const iconSpan = document.createElement("span");
        iconSpan.setAttribute("aria-hidden", "true");
        iconSpan.style.display = "inline-flex";
        iconSpan.style.alignItems = "center";
        iconSpan.innerHTML = item.icon;
        btn.appendChild(iconSpan);
      }
      const labelSpan = document.createElement("span");
      labelSpan.textContent = item.label;
      btn.appendChild(labelSpan);

      root.appendChild(btn);
      this.buttons.push(btn);
    });

    // At rest, thumb sits behind active label as a dark bordered pill/circle with liquid glass OFF.
    // On hover, glide, or drag, it activates crystal-clear refraction & rises over the labels to magnify them.
    const thumbH = Math.max(16, height - padding * 2);
    const thumb = document.createElement("div");
    thumb.className = "lg-seg-thumb";
    thumb.setAttribute("aria-hidden", "true");
    css(thumb, {
      position: "absolute",
      top: `${padding}px`,
      left: `${padding}px`,
      width: "96px",
      height: `${thumbH}px`,
      borderRadius: `${thumbH / 2}px`,
      pointerEvents: "none",
      zIndex: "0",
      transformOrigin: "center center",
      overflow: "hidden",
      background:
        this.cfg.thumbColor ??
        "linear-gradient(180deg, rgba(18, 20, 32, 0.88) 0%, rgba(11, 13, 24, 0.92) 100%)",
      boxShadow:
        "0 4px 12px rgba(0, 0, 0, 0.36), inset 0 1px 0.5px rgba(255, 255, 255, 0.14)",
      willChange: "transform, width",
    });

    const thumbLens = document.createElement("div");
    thumbLens.className = "lg-seg-thumb-lens";
    css(thumbLens, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "1",
    });

    const thumbRim = document.createElement("div");
    thumbRim.className = "lg-seg-thumb-rim";
    css(thumbRim, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "2",
      background: "none",
      border: "1px solid rgba(255, 255, 255, 0.2)",
    });

    const placeholderSvg = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg"
    );
    placeholderSvg.setAttribute("aria-hidden", "true");
    css(placeholderSvg as unknown as HTMLElement, {
      position: "absolute",
      width: "0",
      height: "0",
      overflow: "hidden",
    });

    thumb.append(thumbLens, thumbRim, placeholderSvg);
    root.appendChild(thumb);
    this.container.appendChild(root);

    this.root = root;
    this.thumb = thumb;
    this.thumbLens = thumbLens;
    this.thumbRim = thumbRim;
  }

  private _measureAndSnap(animate: boolean): void {
    this.segmentMetrics = this.buttons.map((btn) => ({
      left: btn.offsetLeft,
      width: btn.offsetWidth || 84,
    }));
    const m = this.segmentMetrics[this.activeIndex] ?? {
      left: this.cfg.padding,
      width: 84,
    };

    if (animate) {
      this.spX.setTarget(m.left);
      this.spW.setTarget(m.width);
      this._kick();
    } else {
      this.spX.setValue(m.left);
      this.spX.setTarget(m.left);
      this.spW.setValue(m.width);
      this.spW.setTarget(m.width);
      this._applyThumbTransform(m.left, m.width, 0, 1);
    }
  }

  private async _buildFilter(): Promise<void> {
    const token = ++this.filterBuildToken;
    const m = this.segmentMetrics[this.activeIndex] ?? {
      left: this.cfg.padding,
      width: 100,
    };
    const W = Math.max(40, Math.round(m.width));
    const H = Math.max(20, Math.round(this.cfg.height - this.cfg.padding * 2));
    const R = H / 2;

    const { effectiveBezel, maxSafeScale } = computeSegmentedOpticsBounds(
      H,
      this.cfg.bezelWidth
    );

    const opts: ResolvedSurfaceFilterOptions = {
      shape: "pill",
      domeCurvature: 2.4,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: effectiveBezel,
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      specularAlpha: this.cfg.specularAlpha,
      backdrop: { blur: 0, saturation: 1.55, brightness: 1.14 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: 0,
      magneticPull: 0,
    };

    const fakeEl = document.createElement("div");
    fakeEl.style.borderRadius = `${R}px`;
    Object.defineProperty(fakeEl, "getBoundingClientRect", {
      value: () => ({
        width: W,
        height: H,
        top: 0,
        left: 0,
        right: W,
        bottom: H,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }),
    });

    const result = await buildGlassFilterAsync(fakeEl, opts);
    if (this.isDestroyed || token !== this.filterBuildToken) {
      releaseFilterResult(result);
      return;
    }

    releaseFilterResult(this.filter);
    this.filter = result;
    this.lastFilterW = W;
    this.lastFilterH = H;

    const glassLevel = Math.max(0, Math.min(1, this.spGlass.getValue()));
    const initialScale =
      computeChromaticScales(
        result.maxDisp * this.cfg.refractionScale * this.spRefr.getValue(),
        maxSafeScale,
        0
      ).scaleG * glassLevel;
    result.mapElG?.setAttribute("scale", initialScale.toFixed(3));
    result.setSpecularAlpha(this.cfg.specularAlpha * glassLevel);

    const placeholder = this.thumb.querySelector("svg");
    if (placeholder) placeholder.replaceWith(result.svg);
    else this.thumb.appendChild(result.svg);

    this._syncThumbBackdropFilter(glassLevel);
    this._kick();
  }

  private _syncThumbBackdropFilter(glassLevel: number): void {
    if (glassLevel <= 0.02) {
      if (this.thumb.style.backdropFilter !== "none") {
        this.thumb.style.backdropFilter = "none";
        (this.thumb.style as any).webkitBackdropFilter = "none";
      }
      return;
    }

    if (LiquidGlassSegmented.useBackdrop && this.filter) {
      const ref = `url(#${this.filter.id})`;
      if (this.thumb.style.backdropFilter !== ref) {
        this.thumb.style.backdropFilter = ref;
        (this.thumb.style as any).webkitBackdropFilter = ref;
      }
    } else {
      const fallback = `blur(${(6 * glassLevel).toFixed(1)}px) saturate(${(100 + 65 * glassLevel).toFixed(0)}%) brightness(${(100 + 12 * glassLevel).toFixed(0)}%)`;
      this.thumb.style.backdropFilter = fallback;
      (this.thumb.style as any).webkitBackdropFilter = fallback;
    }
  }

  private _applyThumbTransform(
    x: number,
    w: number,
    stretch: number,
    pressScale: number,
    dragBias = 0,
    skewDeg = 0,
    glassLevel = 0
  ): void {
    const g = Math.max(0, Math.min(1, glassLevel));
    const { sx, sy } = computeSquishTransform(pressScale, stretch);
    this.thumb.style.width = `${w.toFixed(2)}px`;
    this.thumb.style.transform = `translate3d(${(
      x +
      dragBias -
      this.cfg.padding
    ).toFixed(2)}px, 0, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(
      4
    )}) skewX(${skewDeg.toFixed(2)}deg)`;

    // Smoothly morph between crisp dark bordered rest pill (behind text) and crystal-clear
    // refractive glass droplet (above text) when hovered, gliding, or dragged.
    this._syncThumbBackdropFilter(g);
    this.thumb.style.zIndex = g >= 0.45 ? "2" : "0";

    const restPhase = Math.max(0, 1 - g * 1.85);
    const glassPhase = 1 - restPhase;
    const solidRgb = this.cfg.thumbColor ? parseRgbColor(this.cfg.thumbColor) : null;
    const baseR = solidRgb ? solidRgb[0] : 18;
    const baseG = solidRgb ? solidRgb[1] : 20;
    const baseB = solidRgb ? solidRgb[2] : 32;
    const fillR = Math.round(baseR + (255 - baseR) * glassPhase);
    const fillG = Math.round(baseG + (255 - baseG) * glassPhase);
    const fillB = Math.round(baseB + (255 - baseB) * glassPhase);
    const topAlpha = ((solidRgb ? 1 : 0.88) * restPhase + 0.055 * glassPhase).toFixed(3);
    const botAlpha = ((solidRgb ? 1 : 0.92) * restPhase + 0.015 * glassPhase).toFixed(3);
    this.thumb.style.background = `linear-gradient(180deg, rgba(${fillR},${fillG},${fillB},${topAlpha}) 0%, rgba(${fillR},${fillG},${fillB},${botAlpha}) 100%)`;

    // Keep active label text high-contrast when solid rest fades into glass and back
    const activeBtn = this.buttons[this.activeIndex];
    if (activeBtn) {
      const restTextColor = this.cfg.thumbColor
        ? resolveContrastForeground("#FFFFFF", this.cfg.thumbColor, 4.5)
        : "#FFFFFF";
      const isLightStage =
        document.body.getAttribute("data-stage-backdrop") === "light";
      const glassTextColor = isLightStage ? "#0F172A" : "#FFFFFF";
      activeBtn.style.color = g > 0.42 ? glassTextColor : restTextColor;
    }

    const shadowBlur = (12 + 12 * g).toFixed(1);
    const topInsetAlpha = (0.14 + 0.46 * g).toFixed(3);
    this.thumb.style.boxShadow = `0 ${(4 + 4 * g).toFixed(1)}px ${shadowBlur}px rgba(0, 0, 0, ${(
      0.36 -
      0.08 * g
    ).toFixed(3)}), inset 0 1px 1px rgba(255, 255, 255, ${topInsetAlpha}), inset 0 -1px 1px rgba(0, 0, 0, ${(
      0.24 -
      0.1 * g
    ).toFixed(3)})`;

    // Gliding rim highlight + crisp rest border
    const rootW = Math.max(1, this.root.offsetWidth);
    const thumbPct = Math.max(
      12,
      Math.min(88, ((x + dragBias + w / 2) / rootW) * 100)
    );
    const pct = this.isHovered && !this.pointerDown
      ? thumbPct * 0.45 + (12 + this.hoverRatio * 76) * 0.55
      : thumbPct;

    const borderAlpha = (0.2 + 0.14 * g).toFixed(3);
    this.thumbRim.style.border = `1px solid rgba(255, 255, 255, ${borderAlpha})`;

    if (g > 0.02) {
      const sheenPeak = (0.38 * g).toFixed(3);
      const sheenMid = (0.06 * g).toFixed(3);
      this.thumbRim.style.background = `radial-gradient(circle at ${pct.toFixed(
        1
      )}% 14%, rgba(255,255,255,${sheenPeak}) 0%, rgba(255,255,255,${sheenMid}) 46%, transparent 76%)`;

      const prismAlpha = Math.min(0.28, Math.max(0, this.cfg.aberration) * 0.16) * g;
      const accentPct = Math.round(16 * g);
      this.thumbRim.style.boxShadow =
        prismAlpha > 0.005
          ? `inset 0 0 16px color-mix(in srgb, ${
              this.cfg.accentColor
            } ${accentPct}%, transparent), inset 1.5px 0 6px rgba(56, 189, 248, ${prismAlpha.toFixed(
              3
            )}), inset -1.5px 0 6px rgba(192, 132, 252, ${prismAlpha.toFixed(3)})`
          : `inset 0 0 16px color-mix(in srgb, ${this.cfg.accentColor} ${accentPct}%, transparent)`;
    } else {
      this.thumbRim.style.background = "none";
      this.thumbRim.style.boxShadow = "none";
    }

    if (this.filter) {
      const roundW = Math.round(w);
      const roundH = Math.max(20, Math.round(this.cfg.height - this.cfg.padding * 2));
      if (
        Math.abs(roundW - this.lastFilterW) >= 1 ||
        Math.abs(roundH - this.lastFilterH) >= 1
      ) {
        this.filter.syncBounds(roundW, roundH);
        this.lastFilterW = roundW;
        this.lastFilterH = roundH;
      }
      const lx = (pct - 50) / 50;
      this.filter.setSpecularLight(lx * 0.85, -0.68);
      this.filter.setSpecularAlpha(this.cfg.specularAlpha * g);
    }
  }

  private _kick(): void {
    if (!this.rafId && !this.isDestroyed) {
      this.lastFrameTime = performance.now();
      this.rafId = requestAnimationFrame((now) => this._loop(now));
    }
  }

  private _loop(now = performance.now()): void {
    if (this.isDestroyed) return;
    const rawDt = Math.min(
      0.08,
      Math.max(0.001, (now - this.lastFrameTime) / 1000)
    );
    this.lastFrameTime = now;

    let remaining = rawDt;
    let x = this.spX.getValue();
    let w = this.spW.getValue();
    let vx = 0;
    let stretch = this.spStretch.getValue();
    let refrBoost = this.spRefr.getValue();
    let pressScale = this.spPress.getValue();
    let dragBias = this.spDragBias.getValue();
    let glassLevel = this.spGlass.getValue();
    let skewDeg = this.spSkew.getValue();

    while (remaining > 0.0005) {
      const step = Math.min(remaining, 1 / 60);
      const prevX = this.spX.getValue();
      x = this.spX.update(step);
      w = this.spW.update(step);
      vx = (x - prevX) / step;
      const speed = Math.abs(vx);
      const targetStretch = Math.min(this.cfg.thumbStretch * 1.5, speed / 540);
      this.spStretch.setTarget(targetStretch);
      const isGliding =
        speed > 6 || !this.spX.isSettled() || !this.spW.isSettled();
      const activateGlass = this.isHovered || this.pointerDown || isGliding;
      this.spGlass.setTarget(activateGlass ? 1 : 0);

      stretch = this.spStretch.update(step);
      refrBoost = this.spRefr.update(step);
      pressScale = this.spPress.update(step);
      dragBias = this.spDragBias.update(step);
      glassLevel = this.spGlass.update(step);
      this.spSkew.setTarget(computeGelVelocitySkew(vx, dragBias));
      skewDeg = this.spSkew.update(step);
      remaining -= step;
    }

    this._applyThumbTransform(x, w, stretch, pressScale, dragBias, skewDeg, glassLevel);

    if (this.filter) {
      const thumbH = Math.max(20, Math.round(this.cfg.height - this.cfg.padding * 2));
      const { maxSafeScale } = computeSegmentedOpticsBounds(
        thumbH,
        this.cfg.bezelWidth
      );
      const effectiveRefr = Math.max(0, refrBoost) * Math.max(0, glassLevel);
      const { scaleG } = computeChromaticScales(
        this.filter.maxDisp * this.cfg.refractionScale * effectiveRefr,
        maxSafeScale,
        0
      );
      this.filter.mapElG?.setAttribute("scale", scaleG.toFixed(3));
    }

    const settled =
      this.spX.isSettled() &&
      this.spW.isSettled() &&
      this.spStretch.isSettled() &&
      this.spRefr.isSettled() &&
      this.spPress.isSettled() &&
      this.spDragBias.isSettled() &&
      this.spSkew.isSettled() &&
      this.spGlass.isSettled();

    this.rafId =
      settled || this.isDestroyed
        ? null
        : requestAnimationFrame((nextNow) => this._loop(nextNow));
  }

  private _updateActiveButtons(idx: number): boolean {
    if (idx < 0 || idx >= this.cfg.items.length) return false;
    const changed = idx !== this.activeIndex;
    this.activeIndex = idx;
    this.cfg.value = this.cfg.items[idx].id;

    const restActiveColor = this.cfg.thumbColor
      ? resolveContrastForeground("#FFFFFF", this.cfg.thumbColor, 4.5)
      : "#FFFFFF";
    const isLightStage =
      document.body.getAttribute("data-stage-backdrop") === "light";

    this.buttons.forEach((btn, i) => {
      const active = i === idx;
      btn.setAttribute("aria-selected", String(active));
      btn.tabIndex = active ? 0 : -1;
      btn.style.color = active
        ? this.spGlass.getValue() > 0.42
          ? isLightStage
            ? "#0F172A"
            : "#FFFFFF"
          : restActiveColor
        : isLightStage
          ? "rgba(15, 23, 42, 0.72)"
          : "rgba(255, 255, 255, 0.68)";
      btn.style.textShadow =
        active && !this.cfg.thumbColor && !isLightStage
          ? "0 1px 8px rgba(255, 255, 255, 0.24)"
          : "none";
    });
    return changed;
  }

  private _selectIndex(idx: number, emit = true): void {
    if (idx < 0 || idx >= this.cfg.items.length) return;
    if (this.root.offsetWidth > 0) {
      this.segmentMetrics = this.buttons.map((btn) => ({
        left: btn.offsetLeft,
        width: btn.offsetWidth || 84,
      }));
    }
    const changed = this._updateActiveButtons(idx);

    const m = this.segmentMetrics[idx];
    if (m) {
      this.spX.setTarget(m.left);
      this.spW.setTarget(m.width);
    }
    if (changed) {
      this.spGlass.setTarget(1);
      this.spPress.setValue(Math.min(this.spPress.getValue(), 0.82));
      this.spStretch.setValue(Math.max(this.spStretch.getValue(), 0.08));
      this.spRefr.setValue(1.36);
      this.spRefr.setTarget(this.isPressed ? 1.2 : this.isHovered ? 0.95 : 0.82);
      if (emit) this.cfg.onChange(this.cfg.value, idx);
    }
    this._kick();
  }

  private _indexAtClientX(clientX: number): number {
    const rootRect = this.root.getBoundingClientRect();
    const localX = clientX - rootRect.left;
    let bestIdx = this.activeIndex;
    let bestDist = Infinity;
    this.segmentMetrics.forEach((m, i) => {
      const center = m.left + m.width / 2;
      const dist = Math.abs(localX - center);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    });
    return bestIdx;
  }

  private _bindEvents(): void {
    this.root.addEventListener("pointerdown", (e: PointerEvent) => {
      if (this.isDestroyed || e.button !== 0) return;
      this.pointerDown = true;
      this.isPressed = true;
      if (this.root.offsetWidth > 0) {
        this.segmentMetrics = this.buttons.map((btn) => ({
          left: btn.offsetLeft,
          width: btn.offsetWidth || 84,
        }));
      }
      try {
        this.root.setPointerCapture(e.pointerId);
      } catch {
        // ignore unsupported pointer capture in synthetic environments
      }
      this.spX.setPhysics(...SEGMENTED_LIQUID_SPRINGS.dragX);
      this.spGlass.setTarget(1);
      this.spPress.setTarget(0.82);
      this.spStretch.setValue(Math.max(this.spStretch.getValue(), 0.04));
      this.spRefr.setTarget(1.22);

      const rootRect = this.root.getBoundingClientRect();
      const localX = e.clientX - rootRect.left;
      this.hoverRatio = Math.max(0, Math.min(1, localX / Math.max(1, rootRect.width)));

      const activeMetric = this.segmentMetrics[this.activeIndex];
      const grabbedThumbCenter = this.spX.getValue() + this.spW.getValue() / 2;
      const onThumb =
        activeMetric && Math.abs(localX - grabbedThumbCenter) <= this.spW.getValue() * 0.55;
      this.dragOffsetFromCenter = onThumb ? grabbedThumbCenter - localX : 0;

      const dragTarget = computeSegmentedDragTarget(
        localX + this.dragOffsetFromCenter,
        this.segmentMetrics
      );
      if (onThumb) {
        this.spX.setTarget(dragTarget.x);
        this.spW.setTarget(dragTarget.w);
        this.spDragBias.setTarget(dragTarget.overscrollBias);
        if (this._updateActiveButtons(dragTarget.nearestIndex)) {
          this.cfg.onChange(this.cfg.value, this.activeIndex);
        }
      } else {
        const idx = this._indexAtClientX(e.clientX);
        this._selectIndex(idx, true);
      }
      this._kick();
    });

    this.root.addEventListener("pointermove", (e: PointerEvent) => {
      if (this.isDestroyed) return;
      const rootRect = this.root.getBoundingClientRect();
      const localX = e.clientX - rootRect.left;
      this.hoverRatio = Math.max(0, Math.min(1, localX / Math.max(1, rootRect.width)));

      if (!this.pointerDown) {
        if (this.isHovered) this._kick();
        return;
      }

      const dragTarget = computeSegmentedDragTarget(
        localX + this.dragOffsetFromCenter,
        this.segmentMetrics
      );
      this.spX.setTarget(dragTarget.x);
      this.spW.setTarget(dragTarget.w);
      this.spDragBias.setTarget(dragTarget.overscrollBias);
      if (Math.abs(dragTarget.overscrollBias) > 0.5) {
        this.spStretch.setTarget(
          Math.min(0.24, Math.abs(dragTarget.overscrollBias) / 56)
        );
      }
      this.spGlass.setTarget(1);

      if (dragTarget.nearestIndex !== this.activeIndex) {
        if (this._updateActiveButtons(dragTarget.nearestIndex)) {
          this.cfg.onChange(this.cfg.value, this.activeIndex);
        }
      }
      this._kick();
    });

    const endPointer = () => {
      if (!this.pointerDown) return;
      this.pointerDown = false;
      this.isPressed = false;
      this.dragOffsetFromCenter = 0;
      this.spX.setPhysics(...SEGMENTED_LIQUID_SPRINGS.x);

      const m = this.segmentMetrics[this.activeIndex];
      if (m) {
        this.spX.setTarget(m.left);
        this.spW.setTarget(m.width);
      }
      this.spDragBias.setTarget(0);
      this.spPress.setTarget(this.isHovered ? 0.95 : 1);
      this.spRefr.setTarget(this.isHovered ? 0.95 : 0);
      this._kick();
    };

    this.root.addEventListener("pointerup", endPointer);
    this.root.addEventListener("pointercancel", endPointer);

    this.root.addEventListener("pointerenter", (e: PointerEvent) => {
      if (this.isDestroyed) return;
      this.isHovered = true;
      const rootRect = this.root.getBoundingClientRect();
      this.hoverRatio = Math.max(
        0,
        Math.min(1, (e.clientX - rootRect.left) / Math.max(1, rootRect.width))
      );
      this.spGlass.setTarget(1);
      if (!this.isPressed) {
        this.spPress.setTarget(0.95);
        this.spRefr.setTarget(0.95);
      }
      this._kick();
    });
    this.root.addEventListener("pointerleave", () => {
      if (this.isDestroyed) return;
      this.isHovered = false;
      if (!this.isPressed) {
        this.spPress.setTarget(1);
        this.spRefr.setTarget(0);
      }
      this._kick();
    });

    this.root.addEventListener("keydown", (e: KeyboardEvent) => {
      if (this.isDestroyed) return;
      const len = this.cfg.items.length;
      if (!len) return;
      let nextIdx: number | null = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        nextIdx = (this.activeIndex + 1) % len;
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        nextIdx = (this.activeIndex - 1 + len) % len;
      } else if (e.key === "Home") {
        nextIdx = 0;
      } else if (e.key === "End") {
        nextIdx = len - 1;
      } else if (e.key === "Enter" || e.key === " ") {
        const focusedIdx = this.buttons.indexOf(
          document.activeElement as HTMLButtonElement
        );
        if (focusedIdx >= 0) {
          e.preventDefault();
          this._selectIndex(focusedIdx, true);
        }
        return;
      }

      if (nextIdx !== null) {
        e.preventDefault();
        this._selectIndex(nextIdx, true);
        this.buttons[nextIdx]?.focus({ preventScroll: true });
      }
    });

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        if (!this.isDestroyed) this._measureAndSnap(false);
      });
      this.resizeObserver.observe(this.root);
    }
    window.addEventListener("resize", this.onResizeBound);
  }

  /** Programmatically select a segment by id. */
  setValue(id: string, animate = true): void {
    if (this.isDestroyed) return;
    const idx = this.cfg.items.findIndex((it) => it.id === id);
    if (idx === -1) return;
    if (animate) {
      this._selectIndex(idx, true);
    } else {
      this.activeIndex = idx;
      this.cfg.value = id;
      this._measureAndSnap(false);
    }
  }

  /** Read the active segment id. */
  getValue(): string {
    return this.cfg.value;
  }

  /** Update options in place cleanly. */
  updateOptions(partial: Partial<SegmentedOptions>): void {
    if (this.isDestroyed) return;
    let rebuildDom = false;
    let rebuildFilter = false;

    if (partial.items) {
      this.cfg.items = partial.items;
      rebuildDom = true;
      rebuildFilter = true;
    }
    if (partial.height !== undefined && partial.height !== this.cfg.height) {
      this.cfg.height = partial.height;
      rebuildDom = true;
      rebuildFilter = true;
    }
    if (partial.padding !== undefined && partial.padding !== this.cfg.padding) {
      this.cfg.padding = partial.padding;
      rebuildDom = true;
      rebuildFilter = true;
    }
    if (partial.gap !== undefined && partial.gap !== this.cfg.gap) {
      this.cfg.gap = partial.gap;
      this.root.style.gap = `${partial.gap}px`;
      requestAnimationFrame(() => this._measureAndSnap(true));
    }
    if (partial.thumbStretch !== undefined) {
      this.cfg.thumbStretch = partial.thumbStretch;
    }
    if (partial.accentColor !== undefined) {
      this.cfg.accentColor = partial.accentColor;
    }
    if ("thumbColor" in partial) {
      this.cfg.thumbColor = partial.thumbColor || undefined;
      this._updateActiveButtons(this.activeIndex);
      this._applyThumbTransform(
        this.spX.getValue(),
        this.spW.getValue(),
        this.spStretch.getValue(),
        this.spPress.getValue(),
        this.spDragBias.getValue(),
        this.spSkew.getValue(),
        this.spGlass.getValue()
      );
    }
    if (partial.trackBackground !== undefined) {
      this.cfg.trackBackground = partial.trackBackground;
      this.root.style.background = partial.trackBackground;
    }
    if (partial.ariaLabel !== undefined) {
      this.cfg.ariaLabel = partial.ariaLabel;
      this.root.setAttribute("aria-label", partial.ariaLabel);
    }
    if (partial.onChange !== undefined) {
      this.cfg.onChange = partial.onChange;
    }

    const optChanged =
      (partial.refractiveIndex !== undefined &&
        partial.refractiveIndex !== this.cfg.refractiveIndex) ||
      (partial.glassThickness !== undefined &&
        partial.glassThickness !== this.cfg.glassThickness) ||
      (partial.bezelWidth !== undefined &&
        partial.bezelWidth !== this.cfg.bezelWidth);

    if (partial.refractiveIndex !== undefined)
      this.cfg.refractiveIndex = partial.refractiveIndex;
    if (partial.glassThickness !== undefined)
      this.cfg.glassThickness = partial.glassThickness;
    if (partial.bezelWidth !== undefined) this.cfg.bezelWidth = partial.bezelWidth;
    if (partial.refractionScale !== undefined)
      this.cfg.refractionScale = partial.refractionScale;
    if (partial.specularAlpha !== undefined) {
      this.cfg.specularAlpha = partial.specularAlpha;
      this.filter?.setSpecularAlpha(partial.specularAlpha);
    }
    if (partial.aberration !== undefined) this.cfg.aberration = partial.aberration;
    if (optChanged) rebuildFilter = true;

    if (rebuildDom) {
      const idx = Math.max(
        0,
        this.cfg.items.findIndex((it) => it.id === (partial.value ?? this.cfg.value))
      );
      this.activeIndex = idx;
      this.cfg.value = this.cfg.items[idx]?.id ?? "";
      this.resizeObserver?.disconnect();
      this._buildDOM();
      this._measureAndSnap(false);
      this._bindEvents();
    } else if (partial.value !== undefined) {
      this.setValue(partial.value, true);
    }

    if (rebuildFilter) {
      this._buildFilter();
    }
    this._kick();
  }

  destroy(): void {
    this.isDestroyed = true;
    window.removeEventListener("resize", this.onResizeBound);
    this.resizeObserver?.disconnect();
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    releaseFilterResult(this.filter);
    this.container.innerHTML = "";
  }
}
