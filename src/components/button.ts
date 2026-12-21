/**
 * LiquidGlassButton
 *
 * Interactive single-piece refractive glass button with unified optical bezel
 * (zero separated outer frame), exact-dimension SVG Snell lens baking,
 * magnetic pointer buoyancy, subtle 3D tilt, parallax content depth,
 * spring-lagged specular catchlight, volume-preserving tactile press depth,
 * meniscus pressure ripple wave on click, variant tinting, sizes, loading,
 * and disabled states.
 */

import type {
  ButtonOptions,
  ButtonSize,
  ButtonVariant,
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync, releaseFilterResult } from "./filters.ts";
import {
  resolveButtonMetrics,
  resolveButtonVariantStyle,
} from "../core/ComponentUtils.ts";
import {
  computeChromaticScales,
  computeSegmentedOpticsBounds,
  supportsSvgBackdropFilter,
} from "../core/OpticsMath.ts";
import { isReducedMotionActive } from "../core/PerformanceUtils.ts";
import { Spring } from "../core/Spring.ts";

// Tuned liquid-droplet spring profiles (stiffness, damping)
const SP_SCALE = [420, 22] as const;      // Elastic rebound (~0.54 damping ratio)
const SP_SQUISH = [380, 17] as const;     // Tactile jelly cushion
const SP_REFR = [185, 13] as const;       // Optical pulse wave
const SP_GLOW = [260, 21] as const;       // Specular & aura bloom
const SP_MAG = [240, 18] as const;        // Buoyant pointer pull
const SP_TILT = [230, 19] as const;       // Subtle 3D glass tilt
const SP_LIGHT = [180, 19] as const;      // Silky gliding specular highlight

function css(el: HTMLElement, props: Partial<CSSStyleDeclaration>): void {
  Object.assign(el.style, props);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function prefersReducedMotion(): boolean {
  return isReducedMotionActive();
}

interface InternalButtonConfig {
  label: string;
  icon: string;
  iconPosition: "left" | "right";
  variant: ButtonVariant;
  size: ButtonSize;
  pill: boolean;
  borderRadius?: number;
  width?: number;
  loading: boolean;
  disabled: boolean;
  ripple: boolean;
  accentColor: string;
  pressScale: number;
  hoverScale: number;
  refractiveIndex: number;
  glassThickness: number;
  bezelWidth: number;
  refractionScale: number;
  specularAlpha: number;
  aberration: number;
  ariaLabel: string;
  onClick: (event: MouseEvent) => void;
}

export class LiquidGlassButton {
  private readonly cfg: InternalButtonConfig;
  private isHovered = false;
  private isPressed = false;
  private isDestroyed = false;

  // Pointer coordinates normalized to [-1, 1] inside the button bounds
  private ptrNX = 0;
  private ptrNY = 0;
  private lastPtrX = 0;
  private lastPtrY = 0;

  private spScale: Spring;
  private spSquish: Spring;
  private spRefr: Spring;
  private spGlow: Spring;
  private spTX: Spring;
  private spTY: Spring;
  private spTiltX: Spring;
  private spTiltY: Spring;
  private spLightX: Spring;
  private spLightY: Spring;

  private btnEl!: HTMLButtonElement;
  private lensEl!: HTMLElement;
  private tintEl!: HTMLElement;
  private rimEl!: HTMLElement;
  private contentEl!: HTMLElement;
  private iconEl: HTMLElement | null = null;
  private spinnerEl!: HTMLElement;
  private labelEl!: HTMLElement;
  private filterSvg: SVGSVGElement | null = null;

  private filter?: FilterCacheResult;
  private filterBuildToken = 0;
  private rafId: number | null = null;
  private rebuildRafId: number | null = null;
  private resizeObserver?: ResizeObserver;
  private bakedW = 0;
  private bakedH = 0;
  private bakedRadius = -1;
  private readonly onWinPointerUpBound: () => void;

  private static _useBackdrop: boolean | null = null;
  private static get useBackdrop(): boolean {
    if (this._useBackdrop === null) {
      this._useBackdrop = supportsSvgBackdropFilter();
    }
    return this._useBackdrop;
  }

  private static _injectStyles(): void {
    if (document.getElementById("lg-button-base-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-button-base-styles";
    style.textContent = `
      @keyframes lg-btn-spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      .lg-btn-shell {
        appearance: none;
        border: 0;
        margin: 0;
        box-sizing: border-box;
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        background: transparent;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        font-weight: 600;
        letter-spacing: 0.01em;
        isolation: isolate;
        transform-style: flat;
        will-change: transform, box-shadow;
      }
      .lg-btn-shell:focus-visible {
        outline: 2px solid rgba(255, 255, 255, 0.85);
        outline-offset: 4px;
      }
      .lg-btn-content svg {
        width: 1em;
        height: 1em;
        display: block;
      }
      .lg-btn-spinner {
        width: 1em;
        height: 1em;
        border-radius: 50%;
        border: 2px solid rgba(255, 255, 255, 0.28);
        border-top-color: #FFFFFF;
        animation: lg-btn-spin 0.72s linear infinite;
        flex-shrink: 0;
      }
      body[data-stage-backdrop="light"] .lg-btn-shell.lg-btn-variant-glass {
        color: #0F172A !important;
      }
      body[data-stage-backdrop="light"] .lg-btn-shell.lg-btn-variant-glass .lg-btn-content {
        text-shadow: 0 1px 2px rgba(255, 255, 255, 0.65) !important;
      }
      body[data-stage-backdrop="light"] .lg-btn-shell.lg-btn-variant-glass .lg-btn-spinner {
        border-color: rgba(15, 23, 42, 0.22);
        border-top-color: #0F172A;
      }
      body[data-stage-backdrop="light"] .lg-btn-shell.lg-btn-variant-glass .lg-btn-rim {
        box-shadow: inset 0 0 0 0.75px rgba(15, 23, 42, 0.16), inset 0 1px 0.75px rgba(255, 255, 255, 0.72) !important;
      }
      body[data-stage-backdrop="light"] .lg-btn-shell.lg-btn-variant-primary {
        background: linear-gradient(180deg, rgba(79, 70, 229, 0.88) 0%, rgba(67, 56, 202, 0.94) 100%) !important;
        color: #FFFFFF !important;
        box-shadow: 0 10px 26px rgba(67, 56, 202, 0.34), inset 0 1px 0.75px rgba(255, 255, 255, 0.42) !important;
      }
      body[data-stage-backdrop="light"] .lg-btn-shell.lg-btn-variant-primary .lg-btn-content {
        color: #FFFFFF !important;
        text-shadow: 0 1px 2px rgba(15, 23, 42, 0.25) !important;
      }
    `;
    document.head.appendChild(style);
  }

  constructor(
    private readonly container: HTMLElement,
    options: ButtonOptions = {}
  ) {
    this.cfg = {
      label: options.label ?? "Refract",
      icon: options.icon ?? "",
      iconPosition: options.iconPosition ?? "left",
      variant: options.variant ?? "glass",
      size: options.size ?? "md",
      pill: options.pill ?? true,
      borderRadius: options.borderRadius,
      width: options.width,
      loading: options.loading ?? false,
      disabled: options.disabled ?? false,
      ripple: options.ripple ?? true,
      accentColor: options.accentColor ?? "#818cf8",
      pressScale: options.pressScale ?? 0.94,
      hoverScale: options.hoverScale ?? 1.03,
      refractiveIndex: options.refractiveIndex ?? 1.7,
      glassThickness: options.glassThickness ?? 90,
      bezelWidth: options.bezelWidth ?? 22,
      refractionScale: options.refractionScale ?? 1.4,
      specularAlpha: options.specularAlpha ?? 0.65,
      aberration: options.aberration ?? 0.45,
      ariaLabel: options.ariaLabel ?? options.label ?? "Glass button",
      onClick: options.onClick ?? (() => {}),
    };

    this.spScale = new Spring(1, ...SP_SCALE);
    this.spSquish = new Spring(0, ...SP_SQUISH);
    this.spRefr = new Spring(0.82, ...SP_REFR);
    this.spGlow = new Spring(0, ...SP_GLOW);
    this.spTX = new Spring(0, ...SP_MAG);
    this.spTY = new Spring(0, ...SP_MAG);
    this.spTiltX = new Spring(0, ...SP_TILT);
    this.spTiltY = new Spring(0, ...SP_TILT);
    this.spLightX = new Spring(0.28, ...SP_LIGHT);
    this.spLightY = new Spring(-0.72, ...SP_LIGHT);

    this.onWinPointerUpBound = () => {
      if (!this.isPressed || this.isDestroyed) return;
      this._releasePress();
    };

    LiquidGlassButton._injectStyles();
    this._buildDOM();
    this._applyStaticAppearance();
    this._applyDynamicVisuals(1, 0, 0.82, 0, 0, 0, 0, 0, 0.28, -0.72);
    this._buildFilter();
    this._bindEvents();
  }

  private _buildDOM(): void {
    css(this.container, {
      position: "relative",
      display: "inline-block",
      maxWidth: "100%",
    });
    this.container.innerHTML = "";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "lg-btn-shell";

    // Layer 1: Pure optical backdrop refraction (edge-to-edge, never refracting own tint)
    const lensEl = document.createElement("div");
    lensEl.setAttribute("aria-hidden", "true");
    css(lensEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "1",
      backdropFilter: "blur(10px) saturate(165%) brightness(1.06)",
    });
    (lensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
      "blur(10px) saturate(165%) brightness(1.06)";

    // Layer 2: Unified glass body tint sitting ABOVE the refracted backdrop so
    // the SVG lens refracts the clean world behind instead of a dark self-border
    const tintEl = document.createElement("div");
    tintEl.setAttribute("aria-hidden", "true");
    css(tintEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "2",
    });

    // Layer 3: Single seamless caustic sheen + feathered hair-edge rim
    // (no thick CSS border fighting the baked SVG specular meniscus!)
    const rimEl = document.createElement("div");
    rimEl.className = "lg-btn-rim";
    rimEl.setAttribute("aria-hidden", "true");
    css(rimEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "3",
    });

    // Layer 4: Foreground label & icon with subtle depth parallax
    const contentEl = document.createElement("span");
    contentEl.className = "lg-btn-content";
    css(contentEl, {
      position: "relative",
      zIndex: "4",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      pointerEvents: "none",
      whiteSpace: "nowrap",
      willChange: "transform",
      textShadow: "0 1px 6px rgba(0, 0, 0, 0.28)",
    });

    const spinnerEl = document.createElement("span");
    spinnerEl.className = "lg-btn-spinner";
    spinnerEl.setAttribute("aria-hidden", "true");
    spinnerEl.style.display = "none";

    const labelEl = document.createElement("span");
    labelEl.textContent = this.cfg.label;

    contentEl.append(spinnerEl, labelEl);

    if (this.cfg.icon) {
      const iconEl = document.createElement("span");
      iconEl.setAttribute("aria-hidden", "true");
      css(iconEl, {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: "0",
      });
      iconEl.innerHTML = this.cfg.icon;
      this.iconEl = iconEl;
      if (this.cfg.iconPosition === "right") {
        contentEl.appendChild(iconEl);
      } else {
        contentEl.insertBefore(iconEl, labelEl);
      }
    } else {
      this.iconEl = null;
    }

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

    btn.append(lensEl, tintEl, rimEl, contentEl, placeholderSvg);
    this.container.appendChild(btn);

    this.btnEl = btn;
    this.lensEl = lensEl;
    this.tintEl = tintEl;
    this.rimEl = rimEl;
    this.contentEl = contentEl;
    this.spinnerEl = spinnerEl;
    this.labelEl = labelEl;
    this.filterSvg = placeholderSvg;
  }

  private _applyStaticAppearance(): void {
    const metrics = resolveButtonMetrics(
      this.cfg.size,
      this.cfg.borderRadius,
      this.cfg.pill
    );
    const tone = resolveButtonVariantStyle(
      this.cfg.variant,
      this.cfg.accentColor
    );

    const inactive = this.cfg.disabled || this.cfg.loading;
    this.btnEl.className = `lg-btn-shell lg-btn-variant-${this.cfg.variant}`;
    this.btnEl.disabled = inactive;
    this.btnEl.setAttribute("aria-label", this.cfg.ariaLabel || this.cfg.label);
    this.btnEl.setAttribute("aria-busy", String(this.cfg.loading));

    css(this.btnEl, {
      height: `${metrics.height}px`,
      width: this.cfg.width ? `${this.cfg.width}px` : "auto",
      maxWidth: "100%",
      padding: `0 ${metrics.paddingX}px`,
      borderRadius: `${metrics.radius}px`,
      fontSize: `${metrics.fontSize}px`,
      color: tone.textColor,
      // Transparent outer shell so backdrop-filter refracts the real background
      // and never doubles up with a dark outer card frame.
      background: "transparent",
      cursor: this.cfg.disabled
        ? "not-allowed"
        : this.cfg.loading
          ? "wait"
          : "pointer",
      opacity: this.cfg.disabled ? "0.52" : "1",
    });

    // Apply subtle glass body tint right above the refracted backdrop
    this.tintEl.style.background =
      this.cfg.variant === "glass"
        ? "linear-gradient(180deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.03) 50%, rgba(12,16,30,0.18) 100%)"
        : tone.background;

    css(this.contentEl, {
      gap: `${metrics.gap}px`,
    });

    if (this.iconEl) {
      this.iconEl.style.fontSize = `${metrics.iconSize}px`;
      this.iconEl.style.display = this.cfg.loading ? "none" : "inline-flex";
    }
    this.spinnerEl.style.display = this.cfg.loading ? "inline-block" : "none";
    this.labelEl.textContent = this.cfg.label;
  }

  private _scheduleFilterRebuild(): void {
    if (this.rebuildRafId !== null || this.isDestroyed) return;
    this.rebuildRafId = requestAnimationFrame(() => {
      this.rebuildRafId = null;
      if (!this.isDestroyed) this._buildFilter();
    });
  }

  private async _buildFilter(): Promise<void> {
    const token = ++this.filterBuildToken;
    const rect = this.btnEl.getBoundingClientRect();
    const metrics = resolveButtonMetrics(
      this.cfg.size,
      this.cfg.borderRadius,
      this.cfg.pill
    );

    const measuredW = Math.round(rect.width || this.cfg.width || 0);
    const measuredH = Math.round(rect.height || 0);

    // Wait for ResizeObserver when mounted inside a hidden tab (display: none)
    // so we NEVER bake a stretched 160px pill map onto a wider button.
    if (measuredW <= 0 || measuredH <= 0) {
      this.bakedW = 0;
      this.bakedH = 0;
      return;
    }

    const W = Math.max(40, measuredW);
    const H = Math.max(28, measuredH);
    const R = Math.min(metrics.radius, H / 2);

    this.bakedW = W;
    this.bakedH = H;
    this.bakedRadius = R;

    // Keep bezel optical slope matched to the capsule radius so the meniscus
    // hugs the outer silhouette smoothly instead of folding inward into a ring.
    const { effectiveBezel, maxSafeScale } = computeSegmentedOpticsBounds(
      H,
      this.cfg.bezelWidth
    );
    const bezelForButton = this.cfg.pill
      ? Math.max(5, Math.min(Math.round(H * 0.29), effectiveBezel + 1))
      : Math.max(5, Math.min(Math.round(H * 0.30), effectiveBezel + 1));

    const opts: ResolvedSurfaceFilterOptions = {
      shape: this.cfg.pill ? "pill" : "card",
      domeCurvature: this.cfg.pill ? 2.15 : 2.6,
      cornerSmoothing: 2.0,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: bezelForButton,
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      // Keep resting specular seamless with the outer pill edge (boosted on hover/press)
      specularAlpha: this.cfg.specularAlpha * 0.56,
      backdrop: { blur: 1.5, saturation: 1.62, brightness: 1.07 },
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

    // Clamp displacement safely so refracted pixels stay cleanly inside the lens
    result.maxSafeScale = Math.max(6, Math.min(maxSafeScale + 2, H * 0.31));

    releaseFilterResult(this.filter);
    this.filter = result;

    if (this.filterSvg && this.filterSvg.parentNode) {
      this.filterSvg.replaceWith(result.svg);
    } else {
      this.btnEl.appendChild(result.svg);
    }
    this.filterSvg = result.svg;

    if (LiquidGlassButton.useBackdrop) {
      const ref = `url(#${result.id})`;
      this.lensEl.style.backdropFilter = ref;
      (this.lensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        ref;
    }
    this._kick();
  }

  private _emitRipple(clientX?: number, clientY?: number): void {
    const rect = this.btnEl.getBoundingClientRect();
    const ox =
      typeof clientX === "number" ? clientX - rect.left : rect.width / 2;
    const oy =
      typeof clientY === "number" ? clientY - rect.top : rect.height / 2;
    const maxR = Math.max(
      Math.hypot(ox, oy),
      Math.hypot(rect.width - ox, oy),
      Math.hypot(ox, rect.height - oy),
      Math.hypot(rect.width - ox, rect.height - oy)
    );
    const size = Math.max(72, maxR * 2.25);

    const tone = resolveButtonVariantStyle(
      this.cfg.variant,
      this.cfg.accentColor
    );

    const wave = document.createElement("div");
    wave.setAttribute("aria-hidden", "true");
    css(wave, {
      position: "absolute",
      width: `${size}px`,
      height: `${size}px`,
      left: `${ox - size / 2}px`,
      top: `${oy - size / 2}px`,
      borderRadius: "50%",
      pointerEvents: "none",
      zIndex: "3",
      mixBlendMode: "screen",
      background: `radial-gradient(circle, transparent 0%, color-mix(in srgb, ${tone.glowColor} 22%, rgba(255,255,255,0.22)) 36%, rgba(255,255,255,0.62) 50%, color-mix(in srgb, ${tone.glowColor} 35%, transparent) 58%, transparent 70%)`,
    });
    this.btnEl.appendChild(wave);
    const anim = wave.animate(
      [
        { transform: "scale(0.08)", opacity: 0.92 },
        { transform: "scale(0.62)", opacity: 0.42, offset: 0.48 },
        { transform: "scale(1)", opacity: 0 },
      ],
      {
        duration: 640,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "forwards",
      }
    );
    anim.onfinish = () => wave.remove();
  }

  private _applyDynamicVisuals(
    sc: number,
    squish: number,
    refr: number,
    glow: number,
    tx: number,
    ty: number,
    tiltX: number,
    tiltY: number,
    lx: number,
    ly: number
  ): void {
    const tone = resolveButtonVariantStyle(
      this.cfg.variant,
      this.cfg.accentColor
    );

    // Restrained volume-preserving droplet scale:
    // pressScale (0.94) depresses inward smoothly (~0.95 x 0.925) instead of
    // stretching wildly outward into warped pill caps.
    const sqX = 1 + clamp(squish, -0.09, 0.09);
    const sqY = 1 / Math.max(0.86, 1 + clamp(squish, -0.09, 0.09) * 0.85);
    const sx = clamp(sc * sqX, 0.82, 1.18);
    const sy = clamp(sc * sqY, 0.8, 1.16);

    const reduced = prefersReducedMotion();
    if (reduced) {
      this.btnEl.style.transform = `scale(${clamp(sc, 0.9, 1.06).toFixed(4)})`;
      this.contentEl.style.transform = "";
    } else {
      this.btnEl.style.transform =
        `perspective(620px) translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) ` +
        `rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg) ` +
        `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
      // Subtle foreground parallax conveys real curved glass thickness
      this.contentEl.style.transform = `translate3d(${(tx * 0.34).toFixed(2)}px, ${(ty * 0.34).toFixed(2)}px, 0)`;
    }

    // Outer ambient shadow & hover glow ONLY — no competing hard inset white bar
    // that detaches from the SVG specular edge.
    const glowAmt = clamp(glow, 0, 1.25);
    const glowAlpha = Math.round(glowAmt * 34);
    const shadowY = 8 + (1 - clamp(sc, 0.9, 1.06)) * -32 + glowAmt * 4;
    const shadowBlur = 20 + glowAmt * 12;
    this.btnEl.style.boxShadow =
      `0 ${Math.max(4, shadowY).toFixed(1)}px ${shadowBlur.toFixed(1)}px rgba(0, 0, 0, ${(0.34 - (1 - Math.min(1, sc)) * 0.25).toFixed(2)}), ` +
      `0 0 ${Math.round(26 * glowAmt)}px color-mix(in srgb, ${tone.glowColor} ${glowAlpha}%, transparent)`;

    // Unified single-piece translucent sheen + ultra-fine feathered rim
    const gx = 50 + clamp(lx, -1, 1) * 38;
    const gy = 50 + clamp(ly, -1, 1) * 34;
    const rimAlpha = 0.14 + glowAmt * 0.16;
    const edgeHair = this.cfg.variant === "glass"
      ? `rgba(255, 255, 255, ${rimAlpha.toFixed(3)})`
      : `color-mix(in srgb, ${tone.rimBorder} ${Math.round((0.46 + glowAmt * 0.28) * 100)}%, transparent)`;

    this.rimEl.style.background =
      `radial-gradient(ellipse 85% 95% at ${gx.toFixed(1)}% ${gy.toFixed(1)}%, rgba(255,255,255,${(0.24 + glowAmt * 0.14).toFixed(3)}) 0%, rgba(255,255,255,0.04) 46%, transparent 76%), ` +
      `linear-gradient(180deg, rgba(255,255,255,${(0.14 + glowAmt * 0.08).toFixed(3)}) 0%, transparent 40%, rgba(255,255,255,${(0.05 + glowAmt * 0.04).toFixed(3)}) 100%)`;
    this.rimEl.style.boxShadow =
      `inset 0 0 0 0.75px ${edgeHair}, inset 0 1px 0.75px rgba(255, 255, 255, ${(0.28 + glowAmt * 0.22).toFixed(2)})`;

    if (this.filter) {
      // Smoothly glide directional specular reflection on the curved bevel
      this.filter.setSpecularLight(lx * 0.85, ly * 0.78);
      // Scale SVG specular smoothly from delicate rest to lively hover/press shimmer
      const specMul = 0.56 + glowAmt * 0.36;
      this.filter.setSpecularAlpha(
        Math.min(1.25, this.cfg.specularAlpha * specMul)
      );

      const dispSpread = this.filter.isChromatic
        ? Math.min(0.045, this.cfg.aberration * 0.025)
        : 0;
      const { scaleR, scaleG, scaleB } = computeChromaticScales(
        this.filter.maxDisp * this.cfg.refractionScale * refr,
        this.filter.maxSafeScale,
        dispSpread
      );
      this.filter.mapElG?.setAttribute("scale", scaleG.toFixed(3));
      if (this.filter.isChromatic) {
        this.filter.mapElR?.setAttribute("scale", scaleR.toFixed(3));
        this.filter.mapElB?.setAttribute("scale", scaleB.toFixed(3));
      }
    }
  }

  private _kick(): void {
    if (!this.rafId && !this.isDestroyed) {
      this.rafId = requestAnimationFrame(() => this._loop());
    }
  }

  private _loop(): void {
    const dt = Math.min(0.032, 1 / 60);
    const sc = this.spScale.update(dt);
    const squish = this.spSquish.update(dt);
    const refr = this.spRefr.update(dt);
    const glow = this.spGlow.update(dt);
    const tx = this.spTX.update(dt);
    const ty = this.spTY.update(dt);
    const tiltX = this.spTiltX.update(dt);
    const tiltY = this.spTiltY.update(dt);
    const lx = this.spLightX.update(dt);
    const ly = this.spLightY.update(dt);

    this._applyDynamicVisuals(sc, squish, refr, glow, tx, ty, tiltX, tiltY, lx, ly);

    const settled =
      this.spScale.isSettled() &&
      this.spSquish.isSettled() &&
      this.spRefr.isSettled() &&
      this.spGlow.isSettled() &&
      this.spTX.isSettled() &&
      this.spTY.isSettled() &&
      this.spTiltX.isSettled() &&
      this.spTiltY.isSettled() &&
      this.spLightX.isSettled() &&
      this.spLightY.isSettled();

    this.rafId =
      settled || this.isDestroyed
        ? null
        : requestAnimationFrame(() => this._loop());
  }

  private _releasePress(): void {
    this.isPressed = false;
    this.spScale.setTarget(this.isHovered ? this.cfg.hoverScale : 1);
    // Juicy tiny vertical rebound impulse on release
    this.spSquish.setValue(-0.042);
    this.spSquish.setTarget(0);
    this.spRefr.setTarget(this.isHovered ? 1.06 : 0.82);
    this.spGlow.setTarget(this.isHovered ? 1 : 0);
    if (this.isHovered) {
      this.spTiltX.setTarget(-this.ptrNY * 5.2);
      this.spTiltY.setTarget(this.ptrNX * 5.8);
    } else {
      this.spTiltX.setTarget(0);
      this.spTiltY.setTarget(0);
      this.spTX.setTarget(0);
      this.spTY.setTarget(0);
    }
    this._kick();
  }

  private _bindEvents(): void {
    this.btnEl.addEventListener("pointerenter", (e: PointerEvent) => {
      if (this.isDestroyed || this.cfg.disabled) return;
      this.isHovered = true;
      this.lastPtrX = e.clientX;
      this.lastPtrY = e.clientY;
      if (!this.isPressed) {
        this.spScale.setTarget(this.cfg.hoverScale);
        this.spRefr.setTarget(1.06);
        this.spGlow.setTarget(1);
      }
      this._kick();
    });

    this.btnEl.addEventListener("pointerleave", () => {
      if (this.isDestroyed) return;
      this.isHovered = false;
      this.ptrNX = 0;
      this.ptrNY = 0;
      if (!this.isPressed) {
        this.spScale.setTarget(1);
        this.spSquish.setTarget(0);
        this.spRefr.setTarget(0.82);
        this.spGlow.setTarget(0);
      }
      this.spTX.setTarget(0);
      this.spTY.setTarget(0);
      this.spTiltX.setTarget(0);
      this.spTiltY.setTarget(0);
      this.spLightX.setTarget(0.28);
      this.spLightY.setTarget(-0.72);
      this._kick();
    });

    this.btnEl.addEventListener("pointermove", (e: PointerEvent) => {
      if (this.isDestroyed || this.cfg.disabled) return;
      const rect = this.btnEl.getBoundingClientRect();
      const nx = clamp(
        ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2,
        -1,
        1
      );
      const ny = clamp(
        ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2,
        -1,
        1
      );
      const vx = Math.hypot(e.clientX - this.lastPtrX, e.clientY - this.lastPtrY);
      this.lastPtrX = e.clientX;
      this.lastPtrY = e.clientY;
      this.ptrNX = nx;
      this.ptrNY = ny;

      this.spTX.setTarget(nx * 5.0);
      this.spTY.setTarget(ny * 3.6);
      this.spTiltX.setTarget(-ny * (this.isPressed ? 7.4 : 5.2));
      this.spTiltY.setTarget(nx * (this.isPressed ? 8.2 : 5.8));
      this.spLightX.setTarget(nx * 0.92);
      this.spLightY.setTarget(ny * 0.85 - 0.14);

      if (vx > 2 && !this.isPressed) {
        const boost = clamp(vx / 48, 0, 0.22);
        this.spRefr.setTarget(1.06 + boost);
      }
      this._kick();
    });

    this.btnEl.addEventListener("pointerdown", (e: PointerEvent) => {
      if (
        this.isDestroyed ||
        this.cfg.disabled ||
        this.cfg.loading ||
        e.button !== 0
      )
        return;
      const rect = this.btnEl.getBoundingClientRect();
      const nx = clamp(
        ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2,
        -1,
        1
      );
      const ny = clamp(
        ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2,
        -1,
        1
      );
      this.ptrNX = nx;
      this.ptrNY = ny;
      this.isPressed = true;
      this.spScale.setTarget(this.cfg.pressScale);
      // Gentle physical horizontal spread on thumb press (never balloons the pill!)
      this.spSquish.setTarget(0.032);
      this.spTiltX.setTarget(-ny * 7.6);
      this.spTiltY.setTarget(nx * 8.4);
      this.spRefr.setTarget(1.26);
      this.spGlow.setTarget(1.18);
      this.spLightX.setTarget(nx * 0.95);
      this.spLightY.setTarget(ny * 0.85);
      this._kick();
    });

    this.btnEl.addEventListener("pointerup", () => {
      if (this.isPressed && !this.isDestroyed) this._releasePress();
    });
    this.btnEl.addEventListener("pointercancel", () => {
      if (this.isPressed && !this.isDestroyed) this._releasePress();
    });
    window.addEventListener("pointerup", this.onWinPointerUpBound);
    window.addEventListener("pointercancel", this.onWinPointerUpBound);

    this.btnEl.addEventListener("click", (e: MouseEvent) => {
      if (this.isDestroyed || this.cfg.disabled || this.cfg.loading) return;
      this.spRefr.setValue(1.36);
      this.spRefr.setTarget(this.isHovered ? 1.06 : 0.82);
      if (this.cfg.ripple) {
        this._emitRipple(e.clientX || undefined, e.clientY || undefined);
      }
      this.cfg.onClick(e);
      this._kick();
    });

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.isDestroyed) return;
        const rect = this.btnEl.getBoundingClientRect();
        const rw = Math.round(rect.width);
        const rh = Math.round(rect.height);
        if (rw <= 0 || rh <= 0) return;
        // Rebake exact-aspect optical maps whenever size changes (including
        // first appearance from display: none) so pill caps never stretch!
        if (
          Math.abs(rw - this.bakedW) >= 2 ||
          Math.abs(rh - this.bakedH) >= 2
        ) {
          this._scheduleFilterRebuild();
        }
      });
      this.resizeObserver.observe(this.btnEl);
    }
  }

  triggerRipple(): void {
    if (!this.isDestroyed) {
      this.spRefr.setValue(1.34);
      this.spRefr.setTarget(this.isHovered ? 1.06 : 0.82);
      this._emitRipple();
      this._kick();
    }
  }

  setLoading(loading: boolean): void {
    if (this.isDestroyed) return;
    this.cfg.loading = loading;
    this._applyStaticAppearance();
    this._scheduleFilterRebuild();
  }

  setDisabled(disabled: boolean): void {
    if (this.isDestroyed) return;
    this.cfg.disabled = disabled;
    if (disabled) {
      this.isHovered = false;
      this.isPressed = false;
      this.spScale.setTarget(1);
      this.spGlow.setTarget(0);
      this.spTX.setTarget(0);
      this.spTY.setTarget(0);
      this.spTiltX.setTarget(0);
      this.spTiltY.setTarget(0);
    }
    this._applyStaticAppearance();
    this._kick();
  }

  setLabel(label: string): void {
    if (this.isDestroyed) return;
    this.cfg.label = label;
    this.labelEl.textContent = label;
    if (!this.cfg.ariaLabel) {
      this.btnEl.setAttribute("aria-label", label);
    }
    this._scheduleFilterRebuild();
  }

  updateOptions(partial: Partial<ButtonOptions>): void {
    if (this.isDestroyed) return;
    let rebuildDom = false;
    let rebuildFilter = false;

    if (partial.icon !== undefined && partial.icon !== this.cfg.icon) {
      this.cfg.icon = partial.icon;
      rebuildDom = true;
    }
    if (
      partial.iconPosition !== undefined &&
      partial.iconPosition !== this.cfg.iconPosition
    ) {
      this.cfg.iconPosition = partial.iconPosition;
      rebuildDom = true;
    }
    if (partial.label !== undefined && partial.label !== this.cfg.label) {
      this.cfg.label = partial.label;
      rebuildFilter = true;
    }
    if (partial.variant !== undefined) this.cfg.variant = partial.variant;
    if (partial.size !== undefined && partial.size !== this.cfg.size) {
      this.cfg.size = partial.size;
      rebuildFilter = true;
    }
    if (partial.pill !== undefined && partial.pill !== this.cfg.pill) {
      this.cfg.pill = partial.pill;
      rebuildFilter = true;
    }
    if (
      partial.borderRadius !== undefined &&
      partial.borderRadius !== this.cfg.borderRadius
    ) {
      this.cfg.borderRadius = partial.borderRadius;
      rebuildFilter = true;
    }
    if (partial.width !== undefined && partial.width !== this.cfg.width) {
      this.cfg.width = partial.width;
      rebuildFilter = true;
    }
    if (partial.loading !== undefined && partial.loading !== this.cfg.loading) {
      this.cfg.loading = partial.loading;
      rebuildFilter = true;
    }
    if (partial.disabled !== undefined) this.cfg.disabled = partial.disabled;
    if (partial.ripple !== undefined) this.cfg.ripple = partial.ripple;
    if (partial.accentColor !== undefined)
      this.cfg.accentColor = partial.accentColor;
    if (partial.pressScale !== undefined)
      this.cfg.pressScale = partial.pressScale;
    if (partial.hoverScale !== undefined)
      this.cfg.hoverScale = partial.hoverScale;
    if (partial.ariaLabel !== undefined) this.cfg.ariaLabel = partial.ariaLabel;
    if (partial.onClick !== undefined) this.cfg.onClick = partial.onClick;

    const opticsChanged =
      (partial.refractiveIndex !== undefined &&
        partial.refractiveIndex !== this.cfg.refractiveIndex) ||
      (partial.glassThickness !== undefined &&
        partial.glassThickness !== this.cfg.glassThickness) ||
      (partial.bezelWidth !== undefined &&
        partial.bezelWidth !== this.cfg.bezelWidth) ||
      (partial.aberration !== undefined &&
        partial.aberration !== this.cfg.aberration);

    if (partial.refractiveIndex !== undefined)
      this.cfg.refractiveIndex = partial.refractiveIndex;
    if (partial.glassThickness !== undefined)
      this.cfg.glassThickness = partial.glassThickness;
    if (partial.bezelWidth !== undefined) this.cfg.bezelWidth = partial.bezelWidth;
    if (partial.refractionScale !== undefined)
      this.cfg.refractionScale = partial.refractionScale;
    if (partial.specularAlpha !== undefined) {
      this.cfg.specularAlpha = partial.specularAlpha;
      this.filter?.setSpecularAlpha(partial.specularAlpha * 0.56);
    }
    if (partial.aberration !== undefined) this.cfg.aberration = partial.aberration;
    if (opticsChanged) rebuildFilter = true;

    if (rebuildDom) {
      this.resizeObserver?.disconnect();
      window.removeEventListener("pointerup", this.onWinPointerUpBound);
      window.removeEventListener("pointercancel", this.onWinPointerUpBound);
      this._buildDOM();
      this._applyStaticAppearance();
      this._bindEvents();
      rebuildFilter = true;
    } else {
      this._applyStaticAppearance();
    }

    if (rebuildFilter) this._scheduleFilterRebuild();
    this._kick();
  }

  destroy(): void {
    this.isDestroyed = true;
    this.resizeObserver?.disconnect();
    window.removeEventListener("pointerup", this.onWinPointerUpBound);
    window.removeEventListener("pointercancel", this.onWinPointerUpBound);
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.rebuildRafId !== null) {
      cancelAnimationFrame(this.rebuildRafId);
      this.rebuildRafId = null;
    }
    releaseFilterResult(this.filter);
    this.container.innerHTML = "";
  }
}
