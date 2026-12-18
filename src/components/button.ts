/**
 * LiquidGlassButton
 *
 * Interactive refractive glass button with spring press depth, elastic squish,
 * pointer-tracking specular rim highlight, optical ripple wave on click,
 * variant tinting ('glass' | 'primary' | 'accent' | 'danger'), sizes,
 * loading spinner state, and disabled state.
 */

import type {
  ButtonOptions,
  ButtonSize,
  ButtonVariant,
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync } from "./filters.ts";
import {
  resolveButtonMetrics,
  resolveButtonVariantStyle,
} from "../core/ComponentUtils.ts";
import {
  computeChromaticScales,
  computeSquishTransform,
  supportsSvgBackdropFilter,
} from "../core/OpticsMath.ts";
import { Spring } from "../core/Spring.ts";

const SP_SCALE = [760, 44] as const;
const SP_SQUISH = [460, 22] as const;
const SP_REFR = [200, 14] as const;
const SP_GLOW = [340, 28] as const;

function css(el: HTMLElement, props: Partial<CSSStyleDeclaration>): void {
  Object.assign(el.style, props);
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

  private spScale: Spring;
  private spSquish: Spring;
  private spRefr: Spring;
  private spGlow: Spring;

  private btnEl!: HTMLButtonElement;
  private lensEl!: HTMLElement;
  private rimEl!: HTMLElement;
  private contentEl!: HTMLElement;
  private iconEl: HTMLElement | null = null;
  private spinnerEl!: HTMLElement;
  private labelEl!: HTMLElement;

  private filter?: FilterCacheResult;
  private filterBuildToken = 0;
  private rafId: number | null = null;
  private resizeObserver?: ResizeObserver;
  private lastW = 0;
  private lastH = 0;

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
        border: none;
        margin: 0;
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        font-weight: 600;
        letter-spacing: 0.01em;
        isolation: isolate;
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
    this.spRefr = new Spring(0.85, ...SP_REFR);
    this.spGlow = new Spring(0, ...SP_GLOW);

    LiquidGlassButton._injectStyles();
    this._buildDOM();
    this._applyStaticAppearance();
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

    const lensEl = document.createElement("div");
    lensEl.setAttribute("aria-hidden", "true");
    css(lensEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "1",
    });
    if (!LiquidGlassButton.useBackdrop) {
      lensEl.style.backdropFilter = "blur(12px) saturate(165%) brightness(1.08)";
      (lensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        "blur(12px) saturate(165%) brightness(1.08)";
    }

    const rimEl = document.createElement("div");
    rimEl.setAttribute("aria-hidden", "true");
    css(rimEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "2",
      background:
        "radial-gradient(circle at 50% 8%, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.05) 44%, transparent 78%)",
    });

    const contentEl = document.createElement("span");
    contentEl.className = "lg-btn-content";
    css(contentEl, {
      position: "relative",
      zIndex: "3",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      pointerEvents: "none",
      whiteSpace: "nowrap",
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

    btn.append(lensEl, rimEl, contentEl, placeholderSvg);
    this.container.appendChild(btn);

    this.btnEl = btn;
    this.lensEl = lensEl;
    this.rimEl = rimEl;
    this.contentEl = contentEl;
    this.spinnerEl = spinnerEl;
    this.labelEl = labelEl;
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
      background: tone.background,
      cursor: this.cfg.disabled
        ? "not-allowed"
        : this.cfg.loading
          ? "wait"
          : "pointer",
      opacity: this.cfg.disabled ? "0.52" : "1",
    });

    css(this.contentEl, {
      gap: `${metrics.gap}px`,
    });

    if (this.iconEl) {
      this.iconEl.style.fontSize = `${metrics.iconSize}px`;
      this.iconEl.style.display = this.cfg.loading ? "none" : "inline-flex";
    }
    this.spinnerEl.style.display = this.cfg.loading ? "inline-block" : "none";
    this.rimEl.style.border = `1px solid ${tone.rimBorder}`;
    this.labelEl.textContent = this.cfg.label;
  }

  private async _buildFilter(): Promise<void> {
    const token = ++this.filterBuildToken;
    const rect = this.btnEl.getBoundingClientRect();
    const metrics = resolveButtonMetrics(
      this.cfg.size,
      this.cfg.borderRadius,
      this.cfg.pill
    );
    const W = Math.max(96, Math.round(rect.width || this.cfg.width || 160));
    const H = Math.max(32, Math.round(rect.height || metrics.height));
    this.lastW = W;
    this.lastH = H;

    const opts: ResolvedSurfaceFilterOptions = {
      shape: this.cfg.pill ? "pill" : "card",
      domeCurvature: this.cfg.pill ? 2.4 : 3.2,
      cornerSmoothing: 2.8,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: this.cfg.bezelWidth,
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      specularAlpha: this.cfg.specularAlpha,
      backdrop: { blur: 1.8, saturation: 1.7, brightness: 1.05 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration,
      magneticPull: 0,
    };

    const fakeEl = Object.assign(document.createElement("div"), {
      style: { borderRadius: `${metrics.radius}px` },
      getBoundingClientRect: () => ({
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
      getAttribute: () => null,
    }) as unknown as HTMLElement;

    const result = await buildGlassFilterAsync(fakeEl, opts);
    if (this.isDestroyed || token !== this.filterBuildToken) {
      result.svg.remove();
      return;
    }

    this.filter?.svg.remove();
    this.filter = result;

    const placeholder = this.btnEl.querySelector("svg");
    if (placeholder) placeholder.replaceWith(result.svg);
    else this.btnEl.appendChild(result.svg);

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
    const size = Math.max(60, maxR * 2.4);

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
      zIndex: "2",
      mixBlendMode: "screen",
      background:
        "radial-gradient(circle, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.18) 38%, rgba(255,255,255,0.68) 54%, transparent 66%)",
    });
    this.btnEl.appendChild(wave);
    const anim = wave.animate(
      [
        { transform: "scale(0)", opacity: 0.95 },
        { transform: "scale(1)", opacity: 0 },
      ],
      {
        duration: 620,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards",
      }
    );
    anim.onfinish = () => wave.remove();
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
    const glow = Math.max(0, Math.min(1.2, this.spGlow.update(dt)));

    const { sx, sy } = computeSquishTransform(sc, squish);
    this.btnEl.style.transform = `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

    const tone = resolveButtonVariantStyle(
      this.cfg.variant,
      this.cfg.accentColor
    );
    const glowAlpha = Math.round(glow * 36);
    this.btnEl.style.boxShadow =
      `0 12px 28px rgba(0, 0, 0, 0.38), ` +
      `0 0 ${Math.round(28 * glow)}px color-mix(in srgb, ${tone.glowColor} ${glowAlpha}%, transparent), ` +
      `inset 0 1px 1.5px rgba(255, 255, 255, ${(0.45 + 0.32 * glow).toFixed(2)}), ` +
      `inset 0 -1px 1px rgba(0, 0, 0, 0.24)`;

    if (this.filter) {
      const dispSpread = this.filter.isChromatic
        ? Math.min(0.06, this.cfg.aberration * 0.03)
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

    const settled =
      this.spScale.isSettled() &&
      this.spSquish.isSettled() &&
      this.spRefr.isSettled() &&
      this.spGlow.isSettled();

    this.rafId =
      settled || this.isDestroyed
        ? null
        : requestAnimationFrame(() => this._loop());
  }

  private _bindEvents(): void {
    this.btnEl.addEventListener("pointerenter", () => {
      if (this.isDestroyed || this.cfg.disabled) return;
      this.isHovered = true;
      if (!this.isPressed) {
        this.spScale.setTarget(this.cfg.hoverScale);
        this.spRefr.setTarget(1.1);
        this.spGlow.setTarget(1);
      }
      this._kick();
    });

    this.btnEl.addEventListener("pointerleave", () => {
      if (this.isDestroyed) return;
      this.isHovered = false;
      this.isPressed = false;
      this.spScale.setTarget(1);
      this.spSquish.setTarget(0);
      this.spRefr.setTarget(0.85);
      this.spGlow.setTarget(0);
      this.filter?.setSpecularLight(0.35, -0.75);
      this._kick();
    });

    this.btnEl.addEventListener("pointermove", (e: PointerEvent) => {
      if (this.isDestroyed || this.cfg.disabled) return;
      const rect = this.btnEl.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      this.filter?.setSpecularLight(nx * 0.85, ny * 0.7 - 0.25);
      this.rimEl.style.background = `radial-gradient(circle at ${(
        50 +
        nx * 36
      ).toFixed(1)}% ${(50 + ny * 32).toFixed(
        1
      )}%, rgba(255,255,255,0.38) 0%, rgba(255,255,255,0.06) 44%, transparent 78%)`;
    });

    this.btnEl.addEventListener("pointerdown", (e: PointerEvent) => {
      if (
        this.isDestroyed ||
        this.cfg.disabled ||
        this.cfg.loading ||
        e.button !== 0
      )
        return;
      this.isPressed = true;
      this.spScale.setTarget(this.cfg.pressScale);
      this.spSquish.setTarget(0.18);
      this.spRefr.setTarget(1.32);
      this.spGlow.setTarget(1.15);
      this._kick();
    });

    const releasePress = () => {
      if (!this.isPressed || this.isDestroyed) return;
      this.isPressed = false;
      this.spScale.setTarget(this.isHovered ? this.cfg.hoverScale : 1);
      this.spSquish.setTarget(0);
      this.spRefr.setTarget(this.isHovered ? 1.1 : 0.85);
      this.spGlow.setTarget(this.isHovered ? 1 : 0);
      this._kick();
    };
    this.btnEl.addEventListener("pointerup", releasePress);
    this.btnEl.addEventListener("pointercancel", releasePress);

    this.btnEl.addEventListener("click", (e: MouseEvent) => {
      if (this.isDestroyed || this.cfg.disabled || this.cfg.loading) return;
      this.spRefr.setValue(1.42);
      this.spRefr.setTarget(this.isHovered ? 1.1 : 0.85);
      if (this.cfg.ripple) {
        this._emitRipple(
          e.clientX || undefined,
          e.clientY || undefined
        );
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
        if (rw > 0 && rh > 0 && (Math.abs(rw - this.lastW) >= 4 || Math.abs(rh - this.lastH) >= 4)) {
          this.lastW = rw;
          this.lastH = rh;
          this.filter?.syncBounds(rw, rh);
        }
      });
      this.resizeObserver.observe(this.btnEl);
    }
  }

  triggerRipple(): void {
    if (!this.isDestroyed) this._emitRipple();
  }

  setLoading(loading: boolean): void {
    if (this.isDestroyed) return;
    this.cfg.loading = loading;
    this._applyStaticAppearance();
  }

  setDisabled(disabled: boolean): void {
    if (this.isDestroyed) return;
    this.cfg.disabled = disabled;
    this._applyStaticAppearance();
  }

  setLabel(label: string): void {
    if (this.isDestroyed) return;
    this.cfg.label = label;
    this.labelEl.textContent = label;
    if (!this.cfg.ariaLabel) {
      this.btnEl.setAttribute("aria-label", label);
    }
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
    if (partial.label !== undefined) this.cfg.label = partial.label;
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
    if (partial.loading !== undefined) this.cfg.loading = partial.loading;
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
      this.filter?.setSpecularAlpha(partial.specularAlpha);
    }
    if (partial.aberration !== undefined) this.cfg.aberration = partial.aberration;
    if (opticsChanged) rebuildFilter = true;

    if (rebuildDom) {
      this.resizeObserver?.disconnect();
      this._buildDOM();
      this._applyStaticAppearance();
      this._bindEvents();
      rebuildFilter = true;
    } else {
      this._applyStaticAppearance();
    }

    if (rebuildFilter) this._buildFilter();
    this._kick();
  }

  destroy(): void {
    this.isDestroyed = true;
    this.resizeObserver?.disconnect();
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.filter?.svg.remove();
    this.container.innerHTML = "";
  }
}
