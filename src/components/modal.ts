/**
 * LiquidGlassModal
 *
 * Refractive glass dialog with vignette scrim (preserving crisp backdrop detail
 * for Snell refraction), underdamped spring entrance/exit with fluid droplet
 * settle, subtle 3D tilt, magnetic pointer pull, shell press cushion & locked
 * bounce feedback, dynamic RGB chromatic dispersion, Escape & outside-click
 * closing, focus restoration, and ResizeObserver filter bound syncing.
 */

import type {
  FilterCacheResult,
  ModalOptions,
  ModalSize,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync, releaseFilterResult } from "./filters.ts";
import {
  MODAL_LIQUID_SPRINGS,
  computeModalLockedBounce,
  resolveModalDimensions,
} from "../core/ComponentUtils.ts";
import {
  computeCardHoverGlow,
  computeChromaticOffsetShift,
  computeChromaticScales,
  computeFluidElasticDeform,
  supportsSvgBackdropFilter,
} from "../core/OpticsMath.ts";
import { Spring } from "../core/Spring.ts";

function css(el: HTMLElement, props: Partial<CSSStyleDeclaration>): void {
  Object.assign(el.style, props);
}

interface InternalModalConfig {
  title: string;
  badge: string;
  content: string | HTMLElement;
  open: boolean;
  size: ModalSize;
  width?: number;
  borderRadius?: number;
  placement: "fixed" | "contained";
  scrimOpacity: number;
  closeOnBackdrop: boolean;
  closeOnEscape: boolean;
  showCloseButton: boolean;
  confirmLabel: string;
  cancelLabel: string;
  accentColor: string;
  refractiveIndex: number;
  glassThickness: number;
  bezelWidth: number;
  refractionScale: number;
  specularAlpha: number;
  aberration: number;
  ariaLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  onOpenChange: (open: boolean) => void;
}

export class LiquidGlassModal {
  private readonly cfg: InternalModalConfig;
  private opened = false;
  private isHovered = false;
  private isPressed = false;
  private isDestroyed = false;
  private reducedMotion = false;
  private aimNx = 0;
  private aimNy = 0;

  private spOpen: Spring;
  private spOpacity: Spring;
  private spRefr: Spring;
  private spTiltX: Spring;
  private spTiltY: Spring;
  private spTransX: Spring;
  private spTransY: Spring;
  private spHoverGlow: Spring;
  private spPressSquish: Spring;
  private spStretchX: Spring;
  private spStretchY: Spring;

  private overlayEl!: HTMLElement;
  private dialogEl!: HTMLElement;
  private lensEl!: HTMLElement;
  private rimEl!: HTMLElement;
  private titleEl!: HTMLElement;
  private badgeEl!: HTMLElement;
  private bodyEl!: HTMLElement;
  private closeBtn!: HTMLButtonElement;
  private cancelBtn!: HTMLButtonElement;
  private confirmBtn!: HTMLButtonElement;

  private filter?: FilterCacheResult;
  private filterBuildToken = 0;
  private rafId: number | null = null;
  private resizeObserver?: ResizeObserver;
  private lastW = 0;
  private lastH = 0;
  private previousFocus: HTMLElement | null = null;
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onWinPointerUpBound: () => void;

  private static _useBackdrop: boolean | null = null;
  private static get useBackdrop(): boolean {
    if (this._useBackdrop === null) {
      this._useBackdrop = supportsSvgBackdropFilter();
    }
    return this._useBackdrop;
  }

  private static _injectStyles(): void {
    if (document.getElementById("lg-modal-base-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-modal-base-styles";
    style.textContent = `
      .lg-modal-btn {
        appearance: none;
        border: 1px solid rgba(255, 255, 255, 0.22);
        border-radius: 12px;
        padding: 10px 18px;
        font: 600 13px/1 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        cursor: pointer;
        transition: transform 0.22s cubic-bezier(0.22, 1.32, 0.36, 1), background-color 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
      }
      .lg-modal-btn:hover {
        transform: translateY(-1.5px);
      }
      .lg-modal-btn:active {
        transform: translateY(0) scale(0.95);
      }
      .lg-modal-btn:focus-visible,
      .lg-modal-close:focus-visible {
        outline: 2px solid rgba(255, 255, 255, 0.86);
        outline-offset: 2px;
      }
      .lg-modal-close {
        appearance: none;
        border: 1px solid rgba(255, 255, 255, 0.18);
        background: rgba(255, 255, 255, 0.1);
        color: rgba(255, 255, 255, 0.88);
        width: 32px;
        height: 32px;
        border-radius: 10px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        flex-shrink: 0;
        transition: background-color 0.15s ease, color 0.15s ease, transform 0.2s cubic-bezier(0.22, 1.32, 0.36, 1);
      }
      .lg-modal-close:hover {
        background: rgba(255, 255, 255, 0.2);
        color: #FFFFFF;
        transform: scale(1.06);
      }
      .lg-modal-close:active {
        transform: scale(0.92);
      }
    `;
    document.head.appendChild(style);
  }

  constructor(
    private readonly container: HTMLElement = document.body,
    options: ModalOptions = {}
  ) {
    this.cfg = {
      title: options.title ?? "Optical Calibration",
      badge: options.badge ?? "Liquid Glass",
      content:
        options.content ??
        "Real-time Snell refraction bends typography, gradients, and motion layers beneath the modal shell.",
      open: options.open ?? false,
      size: options.size ?? "md",
      width: options.width,
      borderRadius: options.borderRadius,
      placement: options.placement ?? "fixed",
      scrimOpacity: options.scrimOpacity ?? 0.42,
      closeOnBackdrop: options.closeOnBackdrop ?? true,
      closeOnEscape: options.closeOnEscape ?? true,
      showCloseButton: options.showCloseButton ?? true,
      confirmLabel: options.confirmLabel ?? "Apply Optics",
      cancelLabel: options.cancelLabel ?? "Cancel",
      accentColor: options.accentColor ?? "#818cf8",
      refractiveIndex: options.refractiveIndex ?? 1.75,
      glassThickness: options.glassThickness ?? 110,
      bezelWidth: options.bezelWidth ?? 28,
      refractionScale: options.refractionScale ?? 1.45,
      specularAlpha: options.specularAlpha ?? 0.7,
      aberration: options.aberration ?? 0.55,
      ariaLabel: options.ariaLabel ?? options.title ?? "Glass dialog",
      onConfirm: options.onConfirm ?? (() => {}),
      onCancel: options.onCancel ?? (() => {}),
      onOpenChange: options.onOpenChange ?? (() => {}),
    };

    this.reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const motionDiv = this.reducedMotion ? 40 : 1;

    this.opened = this.cfg.open;
    const initial = this.opened ? 1 : 0;
    this.spOpen = new Spring(initial, MODAL_LIQUID_SPRINGS.openEnter[0] / motionDiv, MODAL_LIQUID_SPRINGS.openEnter[1]);
    this.spOpacity = new Spring(initial, MODAL_LIQUID_SPRINGS.opacityEnter[0] / motionDiv, MODAL_LIQUID_SPRINGS.opacityEnter[1]);
    this.spRefr = new Spring(0.95, MODAL_LIQUID_SPRINGS.refr[0] / motionDiv, MODAL_LIQUID_SPRINGS.refr[1]);
    this.spTiltX = new Spring(0, MODAL_LIQUID_SPRINGS.tilt[0] / motionDiv, MODAL_LIQUID_SPRINGS.tilt[1]);
    this.spTiltY = new Spring(0, MODAL_LIQUID_SPRINGS.tilt[0] / motionDiv, MODAL_LIQUID_SPRINGS.tilt[1]);
    this.spTransX = new Spring(0, MODAL_LIQUID_SPRINGS.trans[0] / motionDiv, MODAL_LIQUID_SPRINGS.trans[1]);
    this.spTransY = new Spring(0, MODAL_LIQUID_SPRINGS.trans[0] / motionDiv, MODAL_LIQUID_SPRINGS.trans[1]);
    this.spHoverGlow = new Spring(0, MODAL_LIQUID_SPRINGS.glow[0] / motionDiv, MODAL_LIQUID_SPRINGS.glow[1]);
    this.spPressSquish = new Spring(0, MODAL_LIQUID_SPRINGS.squish[0] / motionDiv, MODAL_LIQUID_SPRINGS.squish[1]);
    this.spStretchX = new Spring(0, MODAL_LIQUID_SPRINGS.stretch[0] / motionDiv, MODAL_LIQUID_SPRINGS.stretch[1]);
    this.spStretchY = new Spring(0, MODAL_LIQUID_SPRINGS.stretch[0] / motionDiv, MODAL_LIQUID_SPRINGS.stretch[1]);

    this.onKeyDownBound = (e: KeyboardEvent) => {
      if (this.isDestroyed || !this.opened) return;
      if (e.key === "Escape" && this.cfg.closeOnEscape) {
        e.preventDefault();
        this.cfg.onCancel();
        this.close();
        return;
      }
      if (e.key === "Tab") {
        const focusables = Array.from(
          this.dialogEl.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) {
          e.preventDefault();
          this.dialogEl.focus({ preventScroll: true });
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey) {
          if (active === first || !this.dialogEl.contains(active)) {
            e.preventDefault();
            last.focus({ preventScroll: true });
          }
        } else if (active === last || !this.dialogEl.contains(active)) {
          e.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
    };

    this.onWinPointerUpBound = () => {
      if (!this.isPressed || this.isDestroyed) return;
      this.isPressed = false;
      this.spPressSquish.setTarget(0);
      this.spRefr.setTarget(this.isHovered ? 1.08 : 0.95);
      this._kick();
    };

    LiquidGlassModal._injectStyles();
    this._buildDOM();
    this._applyDimensionsAndCopy();
    this._applyTransformAndVisuals(initial, initial, 0, 0, 0, 0, 0, 0, 0, 0);
    this._buildFilter();
    this._bindEvents();
  }

  private _buildDOM(): void {
    const overlay = document.createElement("div");
    overlay.className = "lg-modal-overlay";
    // Note: intentionally no backdrop-filter on overlayEl so the underlying stage
    // remains razor-sharp for the dialog's Snell displacement lens to refract.
    css(overlay, {
      inset: "0",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "20px",
      boxSizing: "border-box",
      zIndex: this.cfg.placement === "fixed" ? "450" : "35",
      position: this.cfg.placement === "fixed" ? "fixed" : "absolute",
      willChange: "opacity",
    });

    const dialog = document.createElement("div");
    dialog.className = "lg-modal-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.tabIndex = -1;
    css(dialog, {
      position: "relative",
      maxWidth: "100%",
      maxHeight: "min(86vh, 640px)",
      overflow: "hidden",
      display: "flex",
      flexDirection: "column",
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(14,16,30,0.22) 100%)",
      boxShadow:
        "0 28px 66px rgba(0, 0, 0, 0.48), inset 0 1px 1.5px rgba(255, 255, 255, 0.58), inset 0 -1px 1px rgba(0, 0, 0, 0.22)",
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      transformStyle: "flat",
      willChange: "transform, opacity, box-shadow",
    });

    if (!LiquidGlassModal.useBackdrop) {
      dialog.style.backdropFilter = "blur(12px) saturate(180%) brightness(1.06)";
      (dialog.style as unknown as Record<string, string>).webkitBackdropFilter =
        "blur(12px) saturate(180%) brightness(1.06)";
    }

    const lensEl = document.createElement("div");
    lensEl.setAttribute("aria-hidden", "true");
    css(lensEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "1",
    });

    const rimEl = document.createElement("div");
    rimEl.setAttribute("aria-hidden", "true");
    css(rimEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "2",
      border: "1px solid rgba(255, 255, 255, 0.3)",
      background:
        "radial-gradient(circle at 50% 0%, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.04) 48%, transparent 78%)",
    });

    const inner = document.createElement("div");
    css(inner, {
      position: "relative",
      zIndex: "3",
      display: "flex",
      flexDirection: "column",
      gap: "16px",
      overflowY: "auto",
    });

    const header = document.createElement("div");
    css(header, {
      display: "flex",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: "12px",
    });

    const titleGroup = document.createElement("div");
    css(titleGroup, {
      display: "flex",
      flexDirection: "column",
      gap: "6px",
      minWidth: "0",
    });

    const badgeEl = document.createElement("span");
    css(badgeEl, {
      alignSelf: "flex-start",
      font: "600 10px/1 'JetBrains Mono', ui-monospace, monospace",
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      padding: "4px 8px",
      borderRadius: "999px",
    });

    const titleEl = document.createElement("h2");
    css(titleEl, {
      margin: "0",
      fontSize: "19px",
      fontWeight: "650",
      letterSpacing: "-0.01em",
      lineHeight: "1.25",
      color: "#FFFFFF",
      textShadow: "0 1px 10px rgba(0, 0, 0, 0.45)",
    });

    titleGroup.append(badgeEl, titleEl);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "lg-modal-close";
    closeBtn.setAttribute("aria-label", "Close dialog");
    closeBtn.innerHTML =
      '<svg width="13" height="13" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="2.5" y1="2.5" x2="9.5" y2="9.5"/><line x1="9.5" y1="2.5" x2="2.5" y2="9.5"/></svg>';

    header.append(titleGroup, closeBtn);

    const bodyEl = document.createElement("div");
    css(bodyEl, {
      fontSize: "13.5px",
      lineHeight: "1.6",
      color: "rgba(255, 255, 255, 0.9)",
      textShadow: "0 1px 6px rgba(0, 0, 0, 0.42)",
    });

    const footer = document.createElement("div");
    css(footer, {
      display: "flex",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: "10px",
      paddingTop: "4px",
      flexWrap: "wrap",
    });

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "lg-modal-btn";
    css(cancelBtn, {
      background: "rgba(255, 255, 255, 0.1)",
      color: "rgba(255, 255, 255, 0.9)",
    });

    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "lg-modal-btn";
    css(confirmBtn, {
      color: "#FFFFFF",
    });

    footer.append(cancelBtn, confirmBtn);
    inner.append(header, bodyEl, footer);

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

    dialog.append(lensEl, rimEl, inner, placeholderSvg);
    overlay.appendChild(dialog);
    this.container.appendChild(overlay);

    this.overlayEl = overlay;
    this.dialogEl = dialog;
    this.lensEl = lensEl;
    this.rimEl = rimEl;
    this.titleEl = titleEl;
    this.badgeEl = badgeEl;
    this.bodyEl = bodyEl;
    this.closeBtn = closeBtn;
    this.cancelBtn = cancelBtn;
    this.confirmBtn = confirmBtn;
  }

  private _applyDimensionsAndCopy(): void {
    const dims = resolveModalDimensions(
      this.cfg.size,
      this.cfg.width,
      this.cfg.borderRadius
    );
    css(this.overlayEl, {
      position: this.cfg.placement === "fixed" ? "fixed" : "absolute",
      zIndex: this.cfg.placement === "fixed" ? "450" : "35",
    });
    css(this.dialogEl, {
      width: `${dims.width}px`,
      borderRadius: `${dims.radius}px`,
      padding: `${dims.padding}px`,
      boxSizing: "border-box",
    });
    this.dialogEl.setAttribute(
      "aria-label",
      this.cfg.ariaLabel || this.cfg.title
    );

    this.titleEl.textContent = this.cfg.title;
    if (this.cfg.badge) {
      this.badgeEl.style.display = "inline-block";
      this.badgeEl.textContent = this.cfg.badge;
      css(this.badgeEl, {
        color: "#e0e7ff",
        background: `color-mix(in srgb, ${this.cfg.accentColor} 28%, rgba(255,255,255,0.06))`,
        border: `1px solid color-mix(in srgb, ${this.cfg.accentColor} 54%, rgba(255,255,255,0.22))`,
      });
    } else {
      this.badgeEl.style.display = "none";
    }

    this.closeBtn.style.display = this.cfg.showCloseButton ? "inline-flex" : "none";

    if (typeof this.cfg.content === "string") {
      this.bodyEl.textContent = this.cfg.content;
    } else {
      this.bodyEl.innerHTML = "";
      this.bodyEl.appendChild(this.cfg.content);
    }

    if (this.cfg.cancelLabel) {
      this.cancelBtn.style.display = "inline-flex";
      this.cancelBtn.textContent = this.cfg.cancelLabel;
    } else {
      this.cancelBtn.style.display = "none";
    }

    if (this.cfg.confirmLabel) {
      this.confirmBtn.style.display = "inline-flex";
      this.confirmBtn.textContent = this.cfg.confirmLabel;
      css(this.confirmBtn, {
        background: `linear-gradient(180deg, color-mix(in srgb, ${this.cfg.accentColor} 52%, rgba(255,255,255,0.18)) 0%, color-mix(in srgb, ${this.cfg.accentColor} 36%, rgba(16,18,32,0.42)) 100%)`,
        borderColor: `color-mix(in srgb, ${this.cfg.accentColor} 70%, rgba(255,255,255,0.34))`,
        boxShadow: `0 6px 20px color-mix(in srgb, ${this.cfg.accentColor} 34%, transparent)`,
      });
    } else {
      this.confirmBtn.style.display = "none";
    }
  }

  private async _buildFilter(): Promise<void> {
    const token = ++this.filterBuildToken;
    const dims = resolveModalDimensions(
      this.cfg.size,
      this.cfg.width,
      this.cfg.borderRadius
    );
    const W = Math.max(200, Math.round(this.dialogEl.offsetWidth || dims.width));
    const H = Math.max(200, Math.round(this.dialogEl.offsetHeight || 280));
    this.lastW = W;
    this.lastH = H;

    const opts: ResolvedSurfaceFilterOptions = {
      shape: "card",
      cornerSmoothing: 2.0,
      domeCurvature: 3.3,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: this.cfg.bezelWidth,
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      specularAlpha: this.cfg.specularAlpha,
      backdrop: { blur: 1.4, saturation: 1.85, brightness: 1.06 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration,
      magneticPull: 0,
    };

    const fakeEl = document.createElement("div");
    fakeEl.style.borderRadius = `${dims.radius}px`;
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

    const placeholder = this.dialogEl.querySelector("svg:last-child");
    if (placeholder) placeholder.replaceWith(result.svg);
    else this.dialogEl.appendChild(result.svg);

    if (LiquidGlassModal.useBackdrop) {
      const ref = `url(#${result.id})`;
      this.dialogEl.style.backdropFilter = ref;
      (this.dialogEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        ref;
    }
    this._kick();
  }

  private _applyTransformAndVisuals(
    openP: number,
    visOpacity: number,
    tiltX: number,
    tiltY: number,
    tx: number,
    ty: number,
    hoverGlow: number,
    pressSquish: number,
    stretchX: number,
    stretchY: number
  ): void {
    const clampedOpen = Math.max(0, Math.min(1.12, openP));
    const visAlpha = Math.max(0, Math.min(1, visOpacity));
    const baseScale = 0.91 + 0.09 * clampedOpen;
    const enterY = (1 - clampedOpen) * 20;

    const { pressSx, pressSy, dragMajor, dragMinor, angleDeg } =
      computeFluidElasticDeform({
        baseScale,
        pressDepth: pressSquish,
        stretchX,
        stretchY,
        elasticity: 1,
      });

    const scrimEase = visAlpha * visAlpha * (3 - 2 * visAlpha);
    const scrimCenter = Math.min(0.62, this.cfg.scrimOpacity * 0.42 * scrimEase).toFixed(3);
    const scrimMid = Math.min(0.8, this.cfg.scrimOpacity * 0.8 * scrimEase).toFixed(3);
    const scrimOuter = Math.min(0.88, this.cfg.scrimOpacity * 1.12 * scrimEase).toFixed(3);
    const accentMix = Math.round(14 * scrimEase);
    this.overlayEl.style.pointerEvents =
      this.opened || visAlpha > 0.04 ? "auto" : "none";
    this.overlayEl.style.visibility =
      this.opened || visAlpha > 0.01 ? "visible" : "hidden";
    this.overlayEl.style.background =
      `radial-gradient(ellipse 76% 68% at 50% 44%, color-mix(in srgb, ${this.cfg.accentColor} ${accentMix}%, rgba(8, 10, 24, ${scrimCenter})) 0%, rgba(6, 8, 18, ${scrimMid}) 54%, rgba(3, 4, 10, ${scrimOuter}) 100%)`;
    this.overlayEl.setAttribute("aria-hidden", String(!this.opened));

    const elasticTransform =
      Math.abs(dragMajor - dragMinor) > 0.0005 && Math.abs(angleDeg) > 0.01
        ? `rotate(${angleDeg.toFixed(2)}deg) scale(${dragMajor.toFixed(4)}, ${dragMinor.toFixed(
            4
          )}) rotate(${(-angleDeg).toFixed(2)}deg)`
        : `scale(${dragMajor.toFixed(4)}, ${dragMinor.toFixed(4)})`;

    this.dialogEl.style.opacity = visAlpha.toFixed(3);
    this.dialogEl.style.transform = `perspective(1200px) translate3d(${tx.toFixed(
      2
    )}px, ${(enterY + ty).toFixed(2)}px, 0) rotateX(${tiltX.toFixed(
      2
    )}deg) rotateY(${tiltY.toFixed(2)}deg) ${elasticTransform} scale(${pressSx.toFixed(
      4
    )}, ${pressSy.toFixed(4)})`;

    const glow = computeCardHoverGlow(
      hoverGlow,
      26 - Math.min(4, ty * 0.4),
      56 + hoverGlow * 14,
      0.42 + hoverGlow * 0.06,
      this.cfg.specularAlpha,
      1
    );
    const prismAlpha = Math.min(0.32, Math.max(0, this.cfg.aberration) * 0.18);
    this.dialogEl.style.boxShadow =
      prismAlpha > 0.005
        ? `${glow.boxShadow}, inset 1.5px 0 8px rgba(56, 189, 248, ${prismAlpha.toFixed(
            3
          )}), inset -1.5px 0 8px rgba(192, 132, 252, ${prismAlpha.toFixed(3)})`
        : glow.boxShadow;

    const rimOpacity = (0.28 + glow.innerOpacityBoost * 0.18).toFixed(3);
    const spotX = (50 + this.aimNx * 34).toFixed(1);
    const spotY = (14 + (this.aimNy + 0.5) * 32).toFixed(1);
    this.rimEl.style.background = `radial-gradient(circle at ${spotX}% ${spotY}%, rgba(255,255,255,${rimOpacity}) 0%, rgba(255,255,255,0.05) 48%, transparent 78%)`;

    if (this.filter) {
      this.filter.setSpecularLight(this.aimNx * 0.85, this.aimNy * 0.7 - 0.3);
      this.filter.setSpecularAlpha(glow.specularAlpha);
    }
  }

  private _kick(): void {
    if (!this.rafId && !this.isDestroyed) {
      this.rafId = requestAnimationFrame(() => this._loop());
    }
  }

  private _loop(): void {
    const dt = Math.min(0.032, 1 / 60);
    const openP = this.spOpen.update(dt);
    const visOpacity = this.spOpacity.update(dt);
    const refr = this.spRefr.update(dt);
    const tiltX = this.spTiltX.update(dt);
    const tiltY = this.spTiltY.update(dt);
    const tx = this.spTransX.update(dt);
    const ty = this.spTransY.update(dt);
    const hoverGlow = this.spHoverGlow.update(dt);
    const pressSquish = this.spPressSquish.update(dt);
    const stretchX = this.spStretchX.update(dt);
    const stretchY = this.spStretchY.update(dt);

    const openVel = this.spOpen.getVelocity();
    this.spStretchX.setTarget(Math.max(-0.5, Math.min(0.5, openVel * 0.04)));
    this.spStretchY.setTarget(Math.max(-0.8, Math.min(0.8, -openVel * 0.08)));

    this._applyTransformAndVisuals(
      openP,
      visOpacity,
      tiltX,
      tiltY,
      tx,
      ty,
      hoverGlow,
      pressSquish,
      stretchX,
      stretchY
    );

    if (this.filter) {
      const dispSpread = this.filter.isChromatic
        ? Math.min(0.38, this.cfg.aberration * 0.14)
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
        const { dx, dy } = computeChromaticOffsetShift(
          this.aimNx * 0.85,
          this.aimNy * 0.75 + openVel * 0.08,
          this.cfg.aberration
        );
        this.filter.offsetR?.setAttribute("dx", (-dx).toFixed(2));
        this.filter.offsetR?.setAttribute("dy", (-dy).toFixed(2));
        this.filter.offsetB?.setAttribute("dx", dx.toFixed(2));
        this.filter.offsetB?.setAttribute("dy", dy.toFixed(2));
      }
    }

    const settled =
      this.spOpen.isSettled() &&
      this.spOpacity.isSettled() &&
      this.spRefr.isSettled() &&
      this.spTiltX.isSettled() &&
      this.spTiltY.isSettled() &&
      this.spTransX.isSettled() &&
      this.spTransY.isSettled() &&
      this.spHoverGlow.isSettled() &&
      this.spPressSquish.isSettled() &&
      this.spStretchX.isSettled() &&
      this.spStretchY.isSettled();

    this.rafId =
      settled || this.isDestroyed
        ? null
        : requestAnimationFrame(() => this._loop());
  }

  private _bindEvents(): void {
    this.overlayEl.addEventListener("pointerdown", (e) => {
      if (this.isDestroyed || !this.opened) return;
      if (e.target === this.overlayEl) {
        if (this.cfg.closeOnBackdrop) {
          this.cfg.onCancel();
          this.close();
        } else {
          // Tactile directional "locked glass" bounce feedback away from click point
          const rect = this.dialogEl.getBoundingClientRect();
          const bounce = computeModalLockedBounce(
            e.clientX,
            e.clientY,
            rect.left + rect.width * 0.5,
            rect.top + rect.height * 0.5,
            rect.width * 0.5,
            rect.height * 0.5
          );
          this.spPressSquish.setValue(0.46);
          this.spPressSquish.setTarget(0);
          this.spTiltX.setValue(bounce.tiltX);
          this.spTiltX.setTarget(0);
          this.spTiltY.setValue(bounce.tiltY);
          this.spTiltY.setTarget(0);
          this.spTransX.setValue(bounce.nudgeX);
          this.spTransX.setTarget(0);
          this.spTransY.setValue(bounce.nudgeY);
          this.spTransY.setTarget(0);
          this.spRefr.setValue(1.42);
          this.spRefr.setTarget(this.isHovered ? 1.08 : 0.95);
          this._kick();
        }
      }
    });

    this.dialogEl.addEventListener("pointerenter", () => {
      if (this.isDestroyed || !this.opened) return;
      this.isHovered = true;
      this.spHoverGlow.setTarget(1);
      if (!this.isPressed) this.spRefr.setTarget(1.08);
      this._kick();
    });

    this.dialogEl.addEventListener("pointermove", (e: PointerEvent) => {
      if (this.isDestroyed || !this.opened) return;
      const rect = this.dialogEl.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      this.aimNx = Math.max(-1, Math.min(1, nx));
      this.aimNy = Math.max(-1, Math.min(1, ny));
      this.spTiltX.setTarget(this.aimNy * -3.2);
      this.spTiltY.setTarget(this.aimNx * 3.2);
      this.spTransX.setTarget(this.aimNx * 6);
      this.spTransY.setTarget(this.aimNy * 4.5);
      this._kick();
    });

    this.dialogEl.addEventListener("pointerleave", () => {
      if (this.isDestroyed) return;
      this.isHovered = false;
      this.aimNx = 0;
      this.aimNy = 0;
      this.spTiltX.setTarget(0);
      this.spTiltY.setTarget(0);
      this.spTransX.setTarget(0);
      this.spTransY.setTarget(0);
      this.spHoverGlow.setTarget(0);
      if (!this.isPressed) this.spRefr.setTarget(0.95);
      this._kick();
    });

    this.dialogEl.addEventListener("pointerdown", (e: PointerEvent) => {
      if (this.isDestroyed || !this.opened || e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("button, a, input, select, textarea")) return;
      this.isPressed = true;
      this.spPressSquish.setTarget(0.55);
      this.spRefr.setTarget(1.3);
      this._kick();
    });

    window.addEventListener("pointerup", this.onWinPointerUpBound);
    window.addEventListener("pointercancel", this.onWinPointerUpBound);

    this.closeBtn.addEventListener("click", () => {
      this.cfg.onCancel();
      this.close();
    });
    this.cancelBtn.addEventListener("click", () => {
      this.cfg.onCancel();
      this.close();
    });
    this.confirmBtn.addEventListener("click", () => {
      this.cfg.onConfirm();
      this.close();
    });

    document.addEventListener("keydown", this.onKeyDownBound);

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.isDestroyed) return;
        const rw = Math.round(this.dialogEl.offsetWidth);
        const rh = Math.round(this.dialogEl.offsetHeight);
        if (
          rw > 0 &&
          rh > 0 &&
          (Math.abs(rw - this.lastW) >= 2 || Math.abs(rh - this.lastH) >= 2)
        ) {
          this.lastW = rw;
          this.lastH = rh;
          this.filter?.syncBounds(rw, rh);
        }
      });
      this.resizeObserver.observe(this.dialogEl);
    }
  }

  open(): void {
    if (this.isDestroyed || this.opened) return;
    this.previousFocus = document.activeElement as HTMLElement | null;
    this.opened = true;
    this.cfg.open = true;
    const motionDiv = this.reducedMotion ? 40 : 1;
    this.spOpen.setPhysics(
      MODAL_LIQUID_SPRINGS.openEnter[0] / motionDiv,
      MODAL_LIQUID_SPRINGS.openEnter[1]
    );
    this.spOpacity.setPhysics(
      MODAL_LIQUID_SPRINGS.opacityEnter[0] / motionDiv,
      MODAL_LIQUID_SPRINGS.opacityEnter[1]
    );
    this.spOpen.setTarget(1);
    this.spOpacity.setTarget(1);
    this.spRefr.setValue(1.48);
    this.spRefr.setTarget(this.isHovered ? 1.08 : 0.95);
    this.spPressSquish.setValue(-0.22);
    this.spPressSquish.setTarget(0);
    this.cfg.onOpenChange(true);
    this._kick();
    requestAnimationFrame(() => {
      if (this.opened && !this.isDestroyed) {
        const rw = Math.round(this.dialogEl.offsetWidth);
        const rh = Math.round(this.dialogEl.offsetHeight);
        if (rw > 0 && rh > 0) {
          const sizeChanged =
            Math.abs(rw - this.lastW) > 12 || Math.abs(rh - this.lastH) > 12;
          this.lastW = rw;
          this.lastH = rh;
          if (sizeChanged || !this.filter) {
            this._buildFilter();
          } else {
            this.filter.syncBounds(rw, rh);
          }
        }
        this.dialogEl.focus({ preventScroll: true });
      }
    });
  }

  close(): void {
    if (this.isDestroyed || !this.opened) return;
    this.opened = false;
    this.isHovered = false;
    this.isPressed = false;
    this.cfg.open = false;
    const motionDiv = this.reducedMotion ? 40 : 1;
    this.spOpen.setPhysics(
      MODAL_LIQUID_SPRINGS.openExit[0] / motionDiv,
      MODAL_LIQUID_SPRINGS.openExit[1]
    );
    this.spOpacity.setPhysics(
      MODAL_LIQUID_SPRINGS.opacityExit[0] / motionDiv,
      MODAL_LIQUID_SPRINGS.opacityExit[1]
    );
    this.spOpen.setTarget(0);
    this.spOpacity.setTarget(0);
    this.spTiltX.setTarget(0);
    this.spTiltY.setTarget(0);
    this.spTransX.setTarget(0);
    this.spTransY.setTarget(0);
    this.spHoverGlow.setTarget(0);
    this.spPressSquish.setValue(0.18);
    this.spPressSquish.setTarget(0);
    this.spRefr.setValue(1.24);
    this.spRefr.setTarget(0.95);
    this.cfg.onOpenChange(false);
    this._kick();
    if (this.previousFocus && this.previousFocus.isConnected) {
      this.previousFocus.focus({ preventScroll: true });
      this.previousFocus = null;
    }
  }

  toggle(): void {
    if (this.opened) this.close();
    else this.open();
  }

  isOpen(): boolean {
    return this.opened;
  }

  setContent(content: string | HTMLElement): void {
    if (this.isDestroyed) return;
    this.cfg.content = content;
    this._applyDimensionsAndCopy();
    const rw = Math.round(this.dialogEl.offsetWidth);
    const rh = Math.round(this.dialogEl.offsetHeight);
    if (rw > 0 && rh > 0) {
      this.lastW = rw;
      this.lastH = rh;
      this.filter?.syncBounds(rw, rh);
    }
  }

  updateOptions(partial: Partial<ModalOptions>): void {
    if (this.isDestroyed) return;
    let rebuildFilter = false;

    if (partial.title !== undefined) this.cfg.title = partial.title;
    if (partial.badge !== undefined) this.cfg.badge = partial.badge;
    if (partial.content !== undefined) this.cfg.content = partial.content;
    if (partial.size !== undefined && partial.size !== this.cfg.size) {
      this.cfg.size = partial.size;
      rebuildFilter = true;
    }
    if (partial.width !== undefined && partial.width !== this.cfg.width) {
      this.cfg.width = partial.width;
      rebuildFilter = true;
    }
    if (
      partial.borderRadius !== undefined &&
      partial.borderRadius !== this.cfg.borderRadius
    ) {
      this.cfg.borderRadius = partial.borderRadius;
      rebuildFilter = true;
    }
    if (partial.placement !== undefined) this.cfg.placement = partial.placement;
    if (partial.scrimOpacity !== undefined)
      this.cfg.scrimOpacity = partial.scrimOpacity;
    if (partial.closeOnBackdrop !== undefined)
      this.cfg.closeOnBackdrop = partial.closeOnBackdrop;
    if (partial.closeOnEscape !== undefined)
      this.cfg.closeOnEscape = partial.closeOnEscape;
    if (partial.showCloseButton !== undefined)
      this.cfg.showCloseButton = partial.showCloseButton;
    if (partial.confirmLabel !== undefined)
      this.cfg.confirmLabel = partial.confirmLabel;
    if (partial.cancelLabel !== undefined)
      this.cfg.cancelLabel = partial.cancelLabel;
    if (partial.accentColor !== undefined)
      this.cfg.accentColor = partial.accentColor;
    if (partial.ariaLabel !== undefined) this.cfg.ariaLabel = partial.ariaLabel;
    if (partial.onConfirm !== undefined) this.cfg.onConfirm = partial.onConfirm;
    if (partial.onCancel !== undefined) this.cfg.onCancel = partial.onCancel;
    if (partial.onOpenChange !== undefined)
      this.cfg.onOpenChange = partial.onOpenChange;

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

    this._applyDimensionsAndCopy();
    this._applyTransformAndVisuals(
      this.spOpen.getValue(),
      this.spOpacity.getValue(),
      this.spTiltX.getValue(),
      this.spTiltY.getValue(),
      this.spTransX.getValue(),
      this.spTransY.getValue(),
      this.spHoverGlow.getValue(),
      this.spPressSquish.getValue(),
      this.spStretchX.getValue(),
      this.spStretchY.getValue()
    );

    if (partial.open !== undefined) {
      if (partial.open) this.open();
      else this.close();
    }
    if (rebuildFilter) this._buildFilter();
    this._kick();
  }

  destroy(): void {
    this.isDestroyed = true;
    document.removeEventListener("keydown", this.onKeyDownBound);
    window.removeEventListener("pointerup", this.onWinPointerUpBound);
    window.removeEventListener("pointercancel", this.onWinPointerUpBound);
    this.resizeObserver?.disconnect();
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    releaseFilterResult(this.filter);
    this.overlayEl.remove();
  }
}
