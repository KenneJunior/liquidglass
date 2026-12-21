/**
 * LiquidGlassSplitAction
 *
 * Dual-key refractive Liquid Glass control: a capsule pill primary button sits
 * beside a separate circular arrow key. Clicking either key engages an
 * underdamped liquid spring that glides both keys together and seamlessly fuses
 * them into a single unified refractive Liquid Glass pill with zero seam.
 * Clicking the merged pill (or calling toggle / setMerged(false)) springs
 * both keys cleanly apart again.
 */

import type {
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
  SplitActionOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync, releaseFilterResult } from "./filters.ts";
import {
  SPLIT_ACTION_LIQUID_SPRINGS,
  computeSplitMergeGeometry,
  resolveButtonVariantStyle,
} from "../core/ComponentUtils.ts";
import {
  computeChromaticScales,
  computeSquishTransform,
  supportsSvgBackdropFilter,
} from "../core/OpticsMath.ts";
import { Spring } from "../core/Spring.ts";

function css(el: HTMLElement, props: Partial<CSSStyleDeclaration>): void {
  Object.assign(el.style, props);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-4, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const DEFAULT_ARROW_SVG =
  '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 10h10"/><path d="M10.5 5.5 15 10l-4.5 4.5"/></svg>';

const DEFAULT_CHECK_SVG =
  '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 10.5l3.8 3.8L15.8 6.5"/></svg>';

interface InternalSplitActionConfig {
  label: string;
  icon: string;
  arrowIcon: string;
  mergedLabel: string;
  merged: boolean;
  gap: number;
  height: number;
  pillWidth?: number;
  variant: "glass" | "primary" | "accent" | "danger";
  accentColor: string;
  autoResetMs: number;
  refractiveIndex: number;
  glassThickness: number;
  bezelWidth: number;
  refractionScale: number;
  specularAlpha: number;
  aberration: number;
  ariaLabel: string;
  onAction: (source: "pill" | "arrow", merged: boolean) => void;
  onMergeChange: (merged: boolean) => void;
}

export class LiquidGlassSplitAction {
  private readonly cfg: InternalSplitActionConfig;
  private merged: boolean;
  private isHoveredPill = false;
  private isHoveredArrow = false;
  private isPressed = false;
  private isDestroyed = false;
  private autoResetTimer: number | null = null;

  private spMerge: Spring;
  private spSquish: Spring;
  private spRefr: Spring;
  private spGlow: Spring;

  private rootEl!: HTMLElement;
  private mergedShellEl!: HTMLElement;
  private mergedLensEl!: HTMLElement;
  private mergedRimEl!: HTMLElement;

  private pillBtn!: HTMLButtonElement;
  private pillLensEl!: HTMLElement;
  private pillRimEl!: HTMLElement;
  private pillContentEl!: HTMLElement;
  private pillLabelEl!: HTMLElement;
  private pillIconEl: HTMLElement | null = null;

  private arrowBtn!: HTMLButtonElement;
  private arrowLensEl!: HTMLElement;
  private arrowRimEl!: HTMLElement;
  private arrowInnerEl!: HTMLElement;

  private pillFilter?: FilterCacheResult;
  private arrowFilter?: FilterCacheResult;
  private mergedFilter?: FilterCacheResult;
  private filterBuildToken = 0;
  private lastPillW = 0;
  private lastPillH = 0;
  private lastArrowW = 0;
  private lastMergedW = 0;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private resizeObserver?: ResizeObserver;
  private readonly onWinPointerUpBound: () => void;

  private static _useBackdrop: boolean | null = null;
  private static get useBackdrop(): boolean {
    if (this._useBackdrop === null) {
      this._useBackdrop = supportsSvgBackdropFilter();
    }
    return this._useBackdrop;
  }

  private static _injectStyles(): void {
    if (document.getElementById("lg-split-action-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-split-action-styles";
    style.textContent = `
      .lg-split-root {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
      }
      .lg-split-key {
        appearance: none;
        margin: 0;
        border: none;
        background: transparent;
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        isolation: isolate;
        cursor: pointer;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        font-weight: 600;
        font-size: 14px;
        letter-spacing: 0.01em;
        color: #FFFFFF;
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.35);
        white-space: nowrap;
        flex-shrink: 0;
        will-change: transform, border-radius, box-shadow;
      }
      .lg-split-key:focus-visible {
        outline: 2px solid #818cf8;
        outline-offset: 3px;
        box-shadow: 0 0 0 4px rgba(255, 255, 255, 0.72), 0 8px 22px rgba(15, 23, 42, 0.22);
      }
      body[data-stage-backdrop="light"] .lg-split-key {
        color: #0f172a;
        text-shadow: 0 1px 0 rgba(255, 255, 255, 0.55);
      }
      .lg-split-key svg {
        width: 1em;
        height: 1em;
        display: block;
      }
      .lg-split-arrow-inner {
        position: relative;
        z-index: 4;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        transition: transform 0.34s cubic-bezier(0.22, 1.32, 0.36, 1);
      }
    `;
    document.head.appendChild(style);
  }

  constructor(
    private readonly container: HTMLElement,
    options: SplitActionOptions = {}
  ) {
    const label = options.label ?? "Merge Action";
    this.cfg = {
      label,
      icon: options.icon ?? '<i class="fa-solid fa-sparkles"></i>',
      arrowIcon: options.arrowIcon ?? DEFAULT_ARROW_SVG,
      mergedLabel: options.mergedLabel ?? label,
      merged: options.merged ?? false,
      gap: Math.max(4, Math.min(36, options.gap ?? 14)),
      height: Math.max(40, Math.min(72, options.height ?? 50)),
      pillWidth: options.pillWidth,
      variant: options.variant ?? "glass",
      accentColor: options.accentColor ?? "#818cf8",
      autoResetMs: Math.max(0, options.autoResetMs ?? 0),
      refractiveIndex: options.refractiveIndex ?? 1.72,
      glassThickness: options.glassThickness ?? 90,
      bezelWidth: options.bezelWidth ?? 22,
      refractionScale: options.refractionScale ?? 1.45,
      specularAlpha: options.specularAlpha ?? 0.68,
      aberration: options.aberration ?? 0.45,
      ariaLabel: options.ariaLabel ?? label,
      onAction: options.onAction ?? (() => {}),
      onMergeChange: options.onMergeChange ?? (() => {}),
    };

    this.merged = this.cfg.merged;
    this.spMerge = new Spring(
      this.merged ? 1 : 0,
      ...SPLIT_ACTION_LIQUID_SPRINGS.merge
    );
    this.spSquish = new Spring(0, ...SPLIT_ACTION_LIQUID_SPRINGS.squish);
    this.spRefr = new Spring(0.95, ...SPLIT_ACTION_LIQUID_SPRINGS.refr);
    this.spGlow = new Spring(
      this.merged ? 0.55 : 0,
      ...SPLIT_ACTION_LIQUID_SPRINGS.glow
    );

    this.onWinPointerUpBound = () => {
      if (!this.isPressed || this.isDestroyed) return;
      this.isPressed = false;
      this.spSquish.setTarget(0);
      this.spRefr.setTarget(
        this.isHoveredPill || this.isHoveredArrow ? 1.15 : 0.95
      );
      this._kick();
    };

    LiquidGlassSplitAction._injectStyles();
    this._buildDOM();
    this._bindEvents();
    this._applyGeometry(this.spMerge.getValue(), 0, 0, 0);
    this._buildFilters();
  }

  private _createGlassLayers(
    variantBg: string,
    rimBorder: string
  ): { lensEl: HTMLElement; rimEl: HTMLElement } {
    const lensEl = document.createElement("div");
    lensEl.setAttribute("aria-hidden", "true");
    css(lensEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "1",
      background: variantBg,
    });
    if (!LiquidGlassSplitAction.useBackdrop) {
      lensEl.style.backdropFilter = "blur(12px) saturate(165%) brightness(1.06)";
      (lensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        "blur(12px) saturate(165%) brightness(1.06)";
    }

    const rimEl = document.createElement("div");
    rimEl.setAttribute("aria-hidden", "true");
    css(rimEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "2",
      border: `1px solid ${rimBorder}`,
      background:
        "radial-gradient(circle at 50% 6%, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.05) 48%, transparent 80%)",
      boxShadow:
        "inset 0 1.5px 0 rgba(255, 255, 255, 0.44), inset 0 -1px 0 rgba(255, 255, 255, 0.14)",
    });

    return { lensEl, rimEl };
  }

  private _buildDOM(): void {
    css(this.container, {
      position: "relative",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      maxWidth: "100%",
    });
    this.container.innerHTML = "";

    const { height, gap, variant, accentColor } = this.cfg;
    const styleTokens = resolveButtonVariantStyle(variant, accentColor);
    const pillBg =
      variant === "glass"
        ? "linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(14,16,28,0.28) 100%)"
        : styleTokens.background;

    const root = document.createElement("div");
    root.className = "lg-split-root";
    css(root, {
      gap: `${gap}px`,
      height: `${height}px`,
    });

    // Unified single-pill shell that takes over seamlessly once keys merge (zero seam line)
    const mergedShell = document.createElement("div");
    mergedShell.className = "lg-split-merged-shell";
    mergedShell.setAttribute("aria-hidden", "true");
    css(mergedShell, {
      position: "absolute",
      top: "0",
      left: "50%",
      height: `${height}px`,
      width: `${(this.cfg.pillWidth ?? 154) + height - 6}px`,
      borderRadius: `${height / 2}px`,
      overflow: "hidden",
      isolation: "isolate",
      pointerEvents: "none",
      zIndex: "1",
      opacity: this.merged ? "1" : "0",
      transform: "translate3d(-50%, 0, 0)",
      willChange: "transform, opacity, width, box-shadow",
    });
    const mergedLayers = this._createGlassLayers(pillBg, styleTokens.rimBorder);
    mergedShell.append(mergedLayers.lensEl, mergedLayers.rimEl);

    // Primary pill button
    const pillBtn = document.createElement("button");
    pillBtn.type = "button";
    pillBtn.className = "lg-split-key lg-split-pill";
    pillBtn.setAttribute("aria-label", this.cfg.ariaLabel);
    pillBtn.setAttribute("aria-pressed", String(this.merged));
    css(pillBtn, {
      height: `${height}px`,
      padding: `0 ${Math.round(height * 0.44)}px`,
      minWidth: this.cfg.pillWidth ? `${this.cfg.pillWidth}px` : "154px",
      borderRadius: `${height / 2}px`,
      zIndex: "3",
    });
    const pillLayers = this._createGlassLayers(pillBg, styleTokens.rimBorder);

    const pillContent = document.createElement("span");
    css(pillContent, {
      position: "relative",
      zIndex: "4",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "9px",
      pointerEvents: "none",
    });

    if (this.cfg.icon) {
      const ico = document.createElement("span");
      ico.setAttribute("aria-hidden", "true");
      ico.innerHTML = this.cfg.icon;
      css(ico, {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: "15px",
        pointerEvents: "none",
      });
      pillContent.appendChild(ico);
      this.pillIconEl = ico;
    }

    const labelEl = document.createElement("span");
    labelEl.textContent = this.merged ? this.cfg.mergedLabel : this.cfg.label;
    css(labelEl, {
      pointerEvents: "none",
      lineHeight: "1",
    });
    pillContent.appendChild(labelEl);
    pillBtn.append(pillLayers.lensEl, pillLayers.rimEl, pillContent);

    // Adjacent circular arrow button
    const arrowBtn = document.createElement("button");
    arrowBtn.type = "button";
    arrowBtn.className = "lg-split-key lg-split-arrow";
    arrowBtn.setAttribute("aria-label", `${this.cfg.ariaLabel} trigger`);
    arrowBtn.setAttribute("aria-pressed", String(this.merged));
    css(arrowBtn, {
      width: `${height}px`,
      height: `${height}px`,
      borderRadius: `${height / 2}px`,
      zIndex: "3",
    });
    const arrowLayers = this._createGlassLayers(pillBg, styleTokens.rimBorder);

    const arrowInner = document.createElement("span");
    arrowInner.className = "lg-split-arrow-inner";
    arrowInner.innerHTML = this.merged
      ? DEFAULT_CHECK_SVG
      : this.cfg.arrowIcon;
    css(arrowInner, {
      fontSize: "16px",
    });
    arrowBtn.append(arrowLayers.lensEl, arrowLayers.rimEl, arrowInner);

    root.append(mergedShell, pillBtn, arrowBtn);
    this.container.appendChild(root);

    this.rootEl = root;
    this.mergedShellEl = mergedShell;
    this.mergedLensEl = mergedLayers.lensEl;
    this.mergedRimEl = mergedLayers.rimEl;

    this.pillBtn = pillBtn;
    this.pillLensEl = pillLayers.lensEl;
    this.pillRimEl = pillLayers.rimEl;
    this.pillContentEl = pillContent;
    this.pillLabelEl = labelEl;

    this.arrowBtn = arrowBtn;
    this.arrowLensEl = arrowLayers.lensEl;
    this.arrowRimEl = arrowLayers.rimEl;
    this.arrowInnerEl = arrowInner;
  }

  private _measureWidths(): { pillW: number; arrowW: number; mergedW: number } {
    const rectP = this.pillBtn.getBoundingClientRect();
    const rectA = this.arrowBtn.getBoundingClientRect();
    const pillW =
      rectP.width > 8
        ? Math.round(rectP.width)
        : this.cfg.pillWidth ?? Math.max(154, Math.round(this.cfg.height * 3.1));
    const arrowW =
      rectA.width > 8 ? Math.round(rectA.width) : this.cfg.height;
    const mergedW = Math.max(
      this.cfg.height * 2,
      pillW + arrowW - 6
    );
    return { pillW, arrowW, mergedW };
  }

  private async _buildSingleKeyFilter(
    hostEl: HTMLElement,
    lensEl: HTMLElement,
    W: number,
    H: number,
    shape: "pill" | "circle",
    token: number,
    assign: (res: FilterCacheResult) => void
  ): Promise<void> {
    const R = Math.min(H / 2, W / 2);

    const opts: ResolvedSurfaceFilterOptions = {
      shape,
      domeCurvature: shape === "circle" ? 2.25 : 2.5,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: Math.min(this.cfg.bezelWidth, Math.floor(Math.min(W, H) * 0.44)),
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      specularAlpha: this.cfg.specularAlpha,
      backdrop: { blur: 1.4, saturation: 1.7, brightness: 1.06 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration,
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

    assign(result);
    const placeholder = hostEl.querySelector("svg[data-lg-filter]");
    if (placeholder) placeholder.replaceWith(result.svg);
    else hostEl.appendChild(result.svg);
    result.svg.setAttribute("data-lg-filter", "1");

    if (LiquidGlassSplitAction.useBackdrop) {
      const ref = `url(#${result.id})`;
      lensEl.style.backdropFilter = ref;
      (lensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        ref;
    } else {
      const fallback = "blur(12px) saturate(165%) brightness(1.06)";
      lensEl.style.backdropFilter = fallback;
      (lensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        fallback;
    }
    this._kick();
  }

  private _buildFilters(): void {
    const token = ++this.filterBuildToken;
    const H = this.cfg.height;
    const { pillW, arrowW, mergedW } = this._measureWidths();
    this.lastPillW = pillW;
    this.lastPillH = H;
    this.lastArrowW = arrowW;
    this.lastMergedW = mergedW;

    this._buildSingleKeyFilter(
      this.pillBtn,
      this.pillLensEl,
      pillW,
      H,
      "pill",
      token,
      (res) => {
        releaseFilterResult(this.pillFilter);
        this.pillFilter = res;
      }
    );
    this._buildSingleKeyFilter(
      this.arrowBtn,
      this.arrowLensEl,
      arrowW,
      H,
      "circle",
      token,
      (res) => {
        releaseFilterResult(this.arrowFilter);
        this.arrowFilter = res;
      }
    );
    this._buildSingleKeyFilter(
      this.mergedShellEl,
      this.mergedLensEl,
      mergedW,
      H,
      "pill",
      token,
      (res) => {
        releaseFilterResult(this.mergedFilter);
        this.mergedFilter = res;
      }
    );
  }

  private _bindEvents(): void {
    const handleHoverIn = (which: "pill" | "arrow") => {
      if (which === "pill") this.isHoveredPill = true;
      else this.isHoveredArrow = true;
      this.spGlow.setTarget(this.merged ? 0.85 : 0.65);
      this.spRefr.setTarget(1.18);
      this._kick();
    };

    const handleHoverOut = (which: "pill" | "arrow") => {
      if (which === "pill") this.isHoveredPill = false;
      else this.isHoveredArrow = false;
      if (!this.isHoveredPill && !this.isHoveredArrow) {
        this.spGlow.setTarget(this.merged ? 0.45 : 0);
        this.spRefr.setTarget(0.95);
        this._kick();
      }
    };

    const handlePressDown = () => {
      this.isPressed = true;
      this.spSquish.setTarget(1);
      this.spRefr.setTarget(1.3);
      this._kick();
    };

    const handleTriggerClick = (source: "pill" | "arrow") => {
      this.toggle(source);
    };

    this.pillBtn.addEventListener("pointerenter", () => handleHoverIn("pill"));
    this.pillBtn.addEventListener("pointerleave", () => handleHoverOut("pill"));
    this.pillBtn.addEventListener("pointerdown", handlePressDown);
    this.pillBtn.addEventListener("click", () => handleTriggerClick("pill"));

    this.arrowBtn.addEventListener("pointerenter", () => handleHoverIn("arrow"));
    this.arrowBtn.addEventListener("pointerleave", () => handleHoverOut("arrow"));
    this.arrowBtn.addEventListener("pointerdown", handlePressDown);
    this.arrowBtn.addEventListener("click", () => handleTriggerClick("arrow"));

    window.addEventListener("pointerup", this.onWinPointerUpBound);
    window.addEventListener("pointercancel", this.onWinPointerUpBound);

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.isDestroyed) return;
        const rectP = this.pillBtn.getBoundingClientRect();
        const rectA = this.arrowBtn.getBoundingClientRect();
        if (rectP.width <= 8 || rectA.width <= 8) return;
        const { pillW, arrowW, mergedW } = this._measureWidths();
        if (
          Math.abs(pillW - this.lastPillW) > 2 ||
          Math.abs(arrowW - this.lastArrowW) > 2 ||
          Math.abs(mergedW - this.lastMergedW) > 2
        ) {
          this._buildFilters();
          this._applyGeometry(
            this.spMerge.getValue(),
            this.spMerge.getVelocity(),
            this.spSquish.getValue(),
            this.spGlow.getValue()
          );
        }
      });
      this.resizeObserver.observe(this.pillBtn);
      this.resizeObserver.observe(this.arrowBtn);
    }
  }

  private _kick(): void {
    if (this.rafId === null && !this.isDestroyed) {
      this.lastFrameTime = performance.now();
      this.rafId = requestAnimationFrame((now) => this._loop(now));
    }
  }

  private _loop(now = performance.now()): void {
    if (this.isDestroyed) return;
    this.rafId = null;

    const dt = Math.min((now - this.lastFrameTime) / 1000, 0.04) || 0.016;
    this.lastFrameTime = now;

    this.spMerge.update(dt);
    this.spSquish.update(dt);
    this.spRefr.update(dt);
    this.spGlow.update(dt);

    const moving =
      !this.spMerge.isSettled() ||
      !this.spSquish.isSettled() ||
      !this.spRefr.isSettled() ||
      !this.spGlow.isSettled();

    const p = this.spMerge.getValue();
    const vel = this.spMerge.getVelocity();
    const squish = this.spSquish.getValue();
    const glow = this.spGlow.getValue();
    const refr = this.spRefr.getValue();

    this._applyGeometry(p, vel, squish, glow);
    this._applyOptics(refr, vel);

    if (moving) this._kick();
  }

  private _applyOptics(refr: number, vel: number): void {
    const velBoost = Math.min(0.4, Math.abs(vel) * 0.05);
    const applyTo = (res?: FilterCacheResult) => {
      if (!res) return;
      const effRefr = refr + velBoost;
      const { scaleR, scaleG, scaleB } = computeChromaticScales(
        res.maxDisp * this.cfg.refractionScale * effRefr,
        res.maxSafeScale,
        this.cfg.aberration
      );
      if (res.isChromatic && res.mapElR && res.mapElG && res.mapElB) {
        res.mapElR.setAttribute("scale", scaleR.toFixed(3));
        res.mapElG.setAttribute("scale", scaleG.toFixed(3));
        res.mapElB.setAttribute("scale", scaleB.toFixed(3));
      } else {
        res.mapElG?.setAttribute("scale", scaleG.toFixed(3));
      }
      res.setSpecularAlpha(
        Math.min(1.15, this.cfg.specularAlpha + velBoost * 0.35)
      );
    };
    applyTo(this.pillFilter);
    applyTo(this.arrowFilter);
    applyTo(this.mergedFilter);
  }

  private _applyGeometry(
    mergeProgress: number,
    mergeVelocity: number,
    squish: number,
    glow: number
  ): void {
    const geo = computeSplitMergeGeometry({
      mergeProgress,
      mergeVelocity,
      gap: this.cfg.gap,
      height: this.cfg.height,
    });

    const pressScale = 1 - squish * 0.055;
    const { sx, sy } = computeSquishTransform(pressScale, geo.stretchX);
    const syAdjusted = sy + geo.stretchY;
    const clampedP = Math.max(0, Math.min(1, mergeProgress));

    // Seamless crossfade from two individual glass keys -> ONE unified single pill
    const mergeBlend = smoothstep(0.42, 0.84, clampedP);
    const keyShellAlpha = 1 - mergeBlend;

    // Position separated keys smoothly inward toward center
    const shiftFactor = 1 - mergeBlend * 0.14;
    this.pillBtn.style.transform = `translate3d(${(geo.pillShiftX * shiftFactor).toFixed(
      2
    )}px, 0, 0) scale(${sx.toFixed(4)}, ${syAdjusted.toFixed(4)})`;
    this.arrowBtn.style.transform = `translate3d(${(geo.arrowShiftX * shiftFactor).toFixed(
      2
    )}px, 0, 0) scale(${sx.toFixed(4)}, ${syAdjusted.toFixed(4)})`;

    // Soften inner radii slightly during approach without pinching into a sharp box seam
    const outer = `${geo.outerRadius.toFixed(2)}px`;
    const innerSoft = Math.max(
      geo.outerRadius * 0.35,
      geo.outerRadius - (geo.outerRadius - geo.innerRadius) * 0.65
    );
    const inner = `${innerSoft.toFixed(2)}px`;
    this.pillBtn.style.borderRadius = `${outer} ${inner} ${inner} ${outer}`;
    this.arrowBtn.style.borderRadius = `${inner} ${outer} ${outer} ${inner}`;

    // Individual key glass shells fade out cleanly as unified pill takes over
    this.pillLensEl.style.opacity = keyShellAlpha.toFixed(3);
    this.pillRimEl.style.opacity = keyShellAlpha.toFixed(3);
    this.arrowLensEl.style.opacity = keyShellAlpha.toFixed(3);
    this.arrowRimEl.style.opacity = keyShellAlpha.toFixed(3);

    const shadowGlow =
      glow > 0.02
        ? `, 0 0 ${Math.round(18 + glow * 16)}px color-mix(in srgb, ${
            this.cfg.accentColor
          } ${Math.round(glow * 42)}%, transparent)`
        : "";
    const activeShadow = `0 12px 30px rgba(0, 0, 0, 0.28)${shadowGlow}`;

    this.pillBtn.style.boxShadow =
      keyShellAlpha > 0.04 ? activeShadow : "none";
    this.arrowBtn.style.boxShadow =
      keyShellAlpha > 0.04 ? activeShadow : "none";

    // Unified single pill shell
    const { mergedW } = this._measureWidths();
    this.mergedShellEl.style.width = `${mergedW}px`;
    this.mergedShellEl.style.opacity = mergeBlend.toFixed(3);
    this.mergedShellEl.style.transform = `translate3d(-50%, 0, 0) scale(${sx.toFixed(
      4
    )}, ${syAdjusted.toFixed(4)})`;
    this.mergedShellEl.style.boxShadow =
      mergeBlend > 0.04 ? activeShadow : "none";

    this.arrowInnerEl.style.transform =
      clampedP > 0.55
        ? "rotate(0deg) scale(1.06)"
        : `rotate(${(clampedP * 14).toFixed(1)}deg) scale(1)`;
  }

  public toggle(source: "pill" | "arrow" = "pill"): void {
    this.setMerged(!this.merged, true, source);
  }

  public setMerged(
    nextMerged: boolean,
    notify = true,
    source: "pill" | "arrow" = "pill"
  ): void {
    if (this.autoResetTimer !== null) {
      clearTimeout(this.autoResetTimer);
      this.autoResetTimer = null;
    }

    const changed = this.merged !== nextMerged;
    this.merged = nextMerged;
    this.spMerge.setTarget(nextMerged ? 1 : 0);
    this.spGlow.setTarget(nextMerged ? 0.85 : 0.15);
    this.spRefr.setTarget(1.36);

    this.pillBtn.setAttribute("aria-pressed", String(nextMerged));
    this.arrowBtn.setAttribute("aria-pressed", String(nextMerged));
    this.pillLabelEl.textContent = nextMerged
      ? this.cfg.mergedLabel
      : this.cfg.label;
    this.arrowInnerEl.innerHTML = nextMerged
      ? DEFAULT_CHECK_SVG
      : this.cfg.arrowIcon;

    this._kick();

    if (notify) {
      this.cfg.onAction(source, nextMerged);
      if (changed) this.cfg.onMergeChange(nextMerged);
    }

    if (nextMerged && this.cfg.autoResetMs > 0) {
      this.autoResetTimer = window.setTimeout(() => {
        if (!this.isDestroyed) this.setMerged(false, true, source);
      }, this.cfg.autoResetMs);
    }
  }

  public isMerged(): boolean {
    return this.merged;
  }

  public updateOptions(partial: Partial<SplitActionOptions>): void {
    if (this.isDestroyed) return;

    const prevH = this.cfg.height;
    const prevPillW = this.cfg.pillWidth;
    const prevOptics = `${this.cfg.refractiveIndex}|${this.cfg.glassThickness}|${this.cfg.bezelWidth}|${this.cfg.refractionScale}|${this.cfg.specularAlpha}|${this.cfg.aberration}`;

    if (partial.label !== undefined) this.cfg.label = partial.label;
    if (partial.mergedLabel !== undefined) this.cfg.mergedLabel = partial.mergedLabel;
    if (partial.icon !== undefined) this.cfg.icon = partial.icon;
    if (partial.arrowIcon !== undefined) this.cfg.arrowIcon = partial.arrowIcon;
    if (partial.gap !== undefined) {
      this.cfg.gap = Math.max(4, Math.min(36, partial.gap));
    }
    if (partial.height !== undefined) {
      this.cfg.height = Math.max(40, Math.min(72, partial.height));
    }
    if ("pillWidth" in partial) {
      this.cfg.pillWidth = partial.pillWidth;
    }
    if (partial.variant !== undefined) this.cfg.variant = partial.variant;
    if (partial.accentColor !== undefined) this.cfg.accentColor = partial.accentColor;
    if (partial.autoResetMs !== undefined) {
      this.cfg.autoResetMs = Math.max(0, partial.autoResetMs);
    }
    if (partial.refractiveIndex !== undefined) {
      this.cfg.refractiveIndex = partial.refractiveIndex;
    }
    if (partial.glassThickness !== undefined) {
      this.cfg.glassThickness = partial.glassThickness;
    }
    if (partial.bezelWidth !== undefined) {
      this.cfg.bezelWidth = partial.bezelWidth;
    }
    if (partial.refractionScale !== undefined) {
      this.cfg.refractionScale = partial.refractionScale;
    }
    if (partial.specularAlpha !== undefined) {
      this.cfg.specularAlpha = partial.specularAlpha;
    }
    if (partial.aberration !== undefined) {
      this.cfg.aberration = partial.aberration;
    }
    if (partial.ariaLabel !== undefined) this.cfg.ariaLabel = partial.ariaLabel;
    if (partial.onAction !== undefined) this.cfg.onAction = partial.onAction;
    if (partial.onMergeChange !== undefined) {
      this.cfg.onMergeChange = partial.onMergeChange;
    }

    const { height, gap, variant, accentColor } = this.cfg;
    const styleTokens = resolveButtonVariantStyle(variant, accentColor);
    const pillBg =
      variant === "glass"
        ? "linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(14,16,28,0.28) 100%)"
        : styleTokens.background;

    css(this.rootEl, { gap: `${gap}px`, height: `${height}px` });
    css(this.mergedShellEl, { height: `${height}px`, borderRadius: `${height / 2}px` });
    css(this.pillBtn, {
      height: `${height}px`,
      padding: `0 ${Math.round(height * 0.44)}px`,
      minWidth: this.cfg.pillWidth ? `${this.cfg.pillWidth}px` : "154px",
      borderRadius: `${height / 2}px`,
    });
    css(this.arrowBtn, {
      width: `${height}px`,
      height: `${height}px`,
      borderRadius: `${height / 2}px`,
    });

    this.pillLensEl.style.background = pillBg;
    this.arrowLensEl.style.background = pillBg;
    this.mergedLensEl.style.background = pillBg;
    this.pillRimEl.style.border = `1px solid ${styleTokens.rimBorder}`;
    this.arrowRimEl.style.border = `1px solid ${styleTokens.rimBorder}`;
    this.mergedRimEl.style.border = `1px solid ${styleTokens.rimBorder}`;

    this.pillBtn.setAttribute("aria-label", this.cfg.ariaLabel);
    this.arrowBtn.setAttribute("aria-label", `${this.cfg.ariaLabel} trigger`);

    if (this.cfg.icon) {
      if (!this.pillIconEl) {
        const ico = document.createElement("span");
        ico.setAttribute("aria-hidden", "true");
        css(ico, {
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "15px",
          pointerEvents: "none",
        });
        this.pillContentEl.insertBefore(ico, this.pillLabelEl);
        this.pillIconEl = ico;
      }
      this.pillIconEl.innerHTML = this.cfg.icon;
    } else if (this.pillIconEl) {
      this.pillIconEl.remove();
      this.pillIconEl = null;
    }

    this.pillLabelEl.textContent = this.merged
      ? this.cfg.mergedLabel
      : this.cfg.label;
    this.arrowInnerEl.innerHTML = this.merged
      ? DEFAULT_CHECK_SVG
      : this.cfg.arrowIcon;

    if (partial.autoResetMs !== undefined && this.cfg.autoResetMs === 0 && this.autoResetTimer !== null) {
      clearTimeout(this.autoResetTimer);
      this.autoResetTimer = null;
    }

    if (partial.merged !== undefined && partial.merged !== this.merged) {
      this.setMerged(partial.merged, false);
    }

    const nextOptics = `${this.cfg.refractiveIndex}|${this.cfg.glassThickness}|${this.cfg.bezelWidth}|${this.cfg.refractionScale}|${this.cfg.specularAlpha}|${this.cfg.aberration}`;
    if (
      prevH !== height ||
      prevPillW !== this.cfg.pillWidth ||
      prevOptics !== nextOptics
    ) {
      this._buildFilters();
    } else {
      this._applyOptics(this.spRefr.getValue(), this.spMerge.getVelocity());
    }

    this._applyGeometry(
      this.spMerge.getValue(),
      this.spMerge.getVelocity(),
      this.spSquish.getValue(),
      this.spGlow.getValue()
    );
    this._kick();
  }

  public destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    if (this.autoResetTimer !== null) clearTimeout(this.autoResetTimer);
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    window.removeEventListener("pointerup", this.onWinPointerUpBound);
    window.removeEventListener("pointercancel", this.onWinPointerUpBound);
    releaseFilterResult(this.pillFilter);
    releaseFilterResult(this.arrowFilter);
    releaseFilterResult(this.mergedFilter);
    this.container.innerHTML = "";
  }
}
