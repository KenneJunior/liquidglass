/**
 * LiquidGlassModal
 *
 * Refractive glass dialog with blurred backdrop scrim, spring entrance/exit scale
 * & refraction burst, pointer-tracking specular highlights, Escape and outside-click
 * closing, focus restoration, and configurable header/body/footer actions.
 */

import type {
  FilterCacheResult,
  ModalOptions,
  ModalSize,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync } from "./filters.ts";
import { resolveModalDimensions } from "../core/ComponentUtils.ts";
import {
  computeChromaticScales,
  supportsSvgBackdropFilter,
} from "../core/OpticsMath.ts";
import { Spring } from "../core/Spring.ts";

const SP_OPEN = [440, 32] as const;
const SP_REFR = [180, 14] as const;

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
  private isDestroyed = false;

  private spOpen: Spring;
  private spRefr: Spring;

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
  private previousFocus: HTMLElement | null = null;
  private readonly onKeyDownBound: (e: KeyboardEvent) => void;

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
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 12px;
        padding: 10px 18px;
        font: 600 13px/1 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        cursor: pointer;
        transition: transform 0.18s ease, background-color 0.18s ease, border-color 0.18s ease;
      }
      .lg-modal-btn:hover {
        transform: translateY(-1px);
      }
      .lg-modal-btn:active {
        transform: translateY(0) scale(0.97);
      }
      .lg-modal-btn:focus-visible,
      .lg-modal-close:focus-visible {
        outline: 2px solid rgba(255, 255, 255, 0.86);
        outline-offset: 2px;
      }
      .lg-modal-close {
        appearance: none;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(255, 255, 255, 0.08);
        color: rgba(255, 255, 255, 0.84);
        width: 32px;
        height: 32px;
        border-radius: 10px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        flex-shrink: 0;
        transition: background-color 0.15s ease, color 0.15s ease;
      }
      .lg-modal-close:hover {
        background: rgba(255, 255, 255, 0.18);
        color: #FFFFFF;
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
      scrimOpacity: options.scrimOpacity ?? 0.52,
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

    this.opened = this.cfg.open;
    const initial = this.opened ? 1 : 0;
    this.spOpen = new Spring(initial, ...SP_OPEN);
    this.spRefr = new Spring(0.9, ...SP_REFR);

    this.onKeyDownBound = (e: KeyboardEvent) => {
      if (this.isDestroyed || !this.opened) return;
      if (e.key === "Escape" && this.cfg.closeOnEscape) {
        e.preventDefault();
        this.cfg.onCancel();
        this.close();
      }
    };

    LiquidGlassModal._injectStyles();
    this._buildDOM();
    this._applyDimensionsAndCopy();
    this._applyOpenProgress(initial);
    this._buildFilter();
    this._bindEvents();
  }

  private _buildDOM(): void {
    const overlay = document.createElement("div");
    overlay.className = "lg-modal-overlay";
    css(overlay, {
      inset: "0",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "20px",
      boxSizing: "border-box",
      zIndex: this.cfg.placement === "fixed" ? "450" : "35",
      position: this.cfg.placement === "fixed" ? "fixed" : "absolute",
      backdropFilter: "blur(8px)",
    });
    (overlay.style as unknown as Record<string, string>).webkitBackdropFilter =
      "blur(8px)";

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
      isolation: "isolate",
      display: "flex",
      flexDirection: "column",
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(12,14,26,0.5) 100%)",
      boxShadow:
        "0 30px 70px rgba(0, 0, 0, 0.58), inset 0 1px 1.5px rgba(255, 255, 255, 0.58), inset 0 -1px 1px rgba(0, 0, 0, 0.25)",
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      willChange: "transform, opacity",
    });

    const lensEl = document.createElement("div");
    lensEl.setAttribute("aria-hidden", "true");
    css(lensEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "1",
    });
    if (!LiquidGlassModal.useBackdrop) {
      lensEl.style.backdropFilter = "blur(16px) saturate(170%) brightness(1.06)";
      (lensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        "blur(16px) saturate(170%) brightness(1.06)";
    }

    const rimEl = document.createElement("div");
    rimEl.setAttribute("aria-hidden", "true");
    css(rimEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "2",
      border: "1px solid rgba(255, 255, 255, 0.28)",
      background:
        "radial-gradient(circle at 50% 0%, rgba(255,255,255,0.26) 0%, rgba(255,255,255,0.04) 48%, transparent 78%)",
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
      color: "rgba(255, 255, 255, 0.82)",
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
      background: "rgba(255, 255, 255, 0.08)",
      color: "rgba(255, 255, 255, 0.86)",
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
        background: `color-mix(in srgb, ${this.cfg.accentColor} 24%, transparent)`,
        border: `1px solid color-mix(in srgb, ${this.cfg.accentColor} 48%, rgba(255,255,255,0.18))`,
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
        background: `linear-gradient(180deg, color-mix(in srgb, ${this.cfg.accentColor} 48%, rgba(255,255,255,0.16)) 0%, color-mix(in srgb, ${this.cfg.accentColor} 32%, rgba(16,18,32,0.45)) 100%)`,
        borderColor: `color-mix(in srgb, ${this.cfg.accentColor} 65%, rgba(255,255,255,0.32))`,
        boxShadow: `0 6px 20px color-mix(in srgb, ${this.cfg.accentColor} 32%, transparent)`,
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
    const W = dims.width;
    const H = Math.max(220, Math.round(this.dialogEl.offsetHeight || 280));

    const opts: ResolvedSurfaceFilterOptions = {
      shape: "card",
      cornerSmoothing: 3.0,
      domeCurvature: 3.6,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: this.cfg.bezelWidth,
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      specularAlpha: this.cfg.specularAlpha,
      backdrop: { blur: 2.5, saturation: 1.8, brightness: 1.02 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration,
      magneticPull: 0,
    };

    const fakeEl = Object.assign(document.createElement("div"), {
      style: { borderRadius: `${dims.radius}px` },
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

    const placeholder = this.dialogEl.querySelector("svg:last-child");
    if (placeholder) placeholder.replaceWith(result.svg);
    else this.dialogEl.appendChild(result.svg);

    if (LiquidGlassModal.useBackdrop) {
      const ref = `url(#${result.id})`;
      this.lensEl.style.backdropFilter = ref;
      (this.lensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        ref;
    }
    this._kick();
  }

  private _applyOpenProgress(p: number): void {
    const clamped = Math.max(0, Math.min(1.08, p));
    const visAlpha = Math.max(0, Math.min(1, p));
    const scale = 0.9 + 0.1 * clamped;
    const translateY = (1 - clamped) * 18;

    this.overlayEl.style.pointerEvents =
      this.opened || visAlpha > 0.04 ? "auto" : "none";
    this.overlayEl.style.visibility =
      this.opened || visAlpha > 0.01 ? "visible" : "hidden";
    this.overlayEl.style.background = `rgba(4, 5, 12, ${(
      this.cfg.scrimOpacity * visAlpha
    ).toFixed(3)})`;
    this.overlayEl.setAttribute("aria-hidden", String(!this.opened));

    this.dialogEl.style.opacity = visAlpha.toFixed(3);
    this.dialogEl.style.transform = `translate3d(0, ${translateY.toFixed(
      2
    )}px, 0) scale(${scale.toFixed(4)})`;
  }

  private _kick(): void {
    if (!this.rafId && !this.isDestroyed) {
      this.rafId = requestAnimationFrame(() => this._loop());
    }
  }

  private _loop(): void {
    const dt = Math.min(0.032, 1 / 60);
    const p = this.spOpen.update(dt);
    const refr = this.spRefr.update(dt);

    this._applyOpenProgress(p);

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

    const settled = this.spOpen.isSettled() && this.spRefr.isSettled();
    this.rafId =
      settled || this.isDestroyed
        ? null
        : requestAnimationFrame(() => this._loop());
  }

  private _bindEvents(): void {
    this.overlayEl.addEventListener("pointerdown", (e) => {
      if (this.isDestroyed || !this.opened || !this.cfg.closeOnBackdrop) return;
      if (e.target === this.overlayEl) {
        this.cfg.onCancel();
        this.close();
      }
    });

    this.dialogEl.addEventListener("pointermove", (e: PointerEvent) => {
      if (!this.filter || this.isDestroyed) return;
      const rect = this.dialogEl.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      this.filter.setSpecularLight(nx * 0.85, ny * 0.7 - 0.25);
      this.rimEl.style.background = `radial-gradient(circle at ${(
        50 +
        nx * 36
      ).toFixed(1)}% ${(50 + ny * 32).toFixed(
        1
      )}%, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.05) 48%, transparent 78%)`;
    });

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
  }

  open(): void {
    if (this.isDestroyed || this.opened) return;
    this.previousFocus = document.activeElement as HTMLElement | null;
    this.opened = true;
    this.cfg.open = true;
    this.spOpen.setTarget(1);
    this.spRefr.setValue(1.36);
    this.spRefr.setTarget(0.9);
    this.cfg.onOpenChange(true);
    this._kick();
    requestAnimationFrame(() => {
      if (this.opened && !this.isDestroyed) {
        this.dialogEl.focus({ preventScroll: true });
      }
    });
  }

  close(): void {
    if (this.isDestroyed || !this.opened) return;
    this.opened = false;
    this.cfg.open = false;
    this.spOpen.setTarget(0);
    this.spRefr.setValue(1.22);
    this.spRefr.setTarget(0.9);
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
    this._applyOpenProgress(this.spOpen.getValue());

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
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.filter?.svg.remove();
    this.overlayEl.remove();
  }
}
