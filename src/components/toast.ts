/**
 * LiquidGlassToast
 *
 * Refractive floating notification stack supporting multiple tones
 * ('info' | 'success' | 'warn' | 'error'), spring slide-in/out entrance,
 * chromatic rim highlights, action buttons, hover-pause countdown bar,
 * and automatic stack eviction.
 */

import type {
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
  ToastItemOptions,
  ToastOptions,
  ToastPosition,
  ToastTone,
} from "../types/Types.ts";
import { buildGlassFilterAsync } from "./filters.ts";
import {
  computeToastEvictions,
  resolveToastToneStyle,
} from "../core/ComponentUtils.ts";
import {
  computeChromaticScales,
  supportsSvgBackdropFilter,
} from "../core/OpticsMath.ts";
import { Spring } from "../core/Spring.ts";

const SP_ENTER = [460, 34] as const;
const SP_REFR = [190, 14] as const;

function css(el: HTMLElement, props: Partial<CSSStyleDeclaration>): void {
  Object.assign(el.style, props);
}

const TONE_ICONS: Record<ToastTone, string> = {
  success:
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 8.5 6.5 12 13 4.5"/></svg>',
  info:
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><line x1="8" y1="7" x2="8" y2="11"/><circle cx="8" cy="4.7" r="0.65" fill="currentColor" stroke="none"/></svg>',
  warn:
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2L14.2 13H1.8L8 2.2Z"/><line x1="8" y1="6.4" x2="8" y2="9.4"/><circle cx="8" cy="11.4" r="0.6" fill="currentColor" stroke="none"/></svg>',
  error:
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><line x1="5.6" y1="5.6" x2="10.4" y2="10.4"/><line x1="10.4" y1="5.6" x2="5.6" y2="10.4"/></svg>',
};

interface InternalToastConfig {
  position: ToastPosition;
  placement: "contained" | "fixed";
  maxVisible: number;
  duration: number;
  width: number;
  pauseOnHover: boolean;
  accentColor: string;
  refractiveIndex: number;
  glassThickness: number;
  bezelWidth: number;
  refractionScale: number;
  specularAlpha: number;
  aberration: number;
}

interface ActiveToastEntry {
  id: string;
  el: HTMLElement;
  lensEl: HTMLElement;
  rimEl: HTMLElement;
  progressEl: HTMLElement;
  spY: Spring;
  spScale: Spring;
  spOpacity: Spring;
  spRefr: Spring;
  filter?: FilterCacheResult;
  dismissing: boolean;
  duration: number;
  remainingMs: number;
  lastTickTs: number;
  hovered: boolean;
  onDismiss?: () => void;
}

export class LiquidGlassToast {
  private readonly cfg: InternalToastConfig;
  private stackEl!: HTMLElement;
  private entries: ActiveToastEntry[] = [];
  private isDestroyed = false;
  private seq = 0;
  private rafId: number | null = null;
  private static _useBackdrop: boolean | null = null;

  private static get useBackdrop(): boolean {
    if (this._useBackdrop === null) {
      this._useBackdrop = supportsSvgBackdropFilter();
    }
    return this._useBackdrop;
  }

  private static _injectStyles(): void {
    if (document.getElementById("lg-toast-base-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-toast-base-styles";
    style.textContent = `
      .lg-toast-card {
        position: relative;
        overflow: hidden;
        border-radius: 18px;
        isolation: isolate;
        pointer-events: auto;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        will-change: transform, opacity;
      }
      .lg-toast-action,
      .lg-toast-close {
        appearance: none;
        border: none;
        background: rgba(255, 255, 255, 0.12);
        color: #FFFFFF;
        cursor: pointer;
        font-family: inherit;
        transition: background-color 0.15s ease, transform 0.15s ease;
      }
      .lg-toast-action:hover,
      .lg-toast-close:hover {
        background: rgba(255, 255, 255, 0.22);
      }
      .lg-toast-action:focus-visible,
      .lg-toast-close:focus-visible {
        outline: 2px solid rgba(255, 255, 255, 0.82);
        outline-offset: 2px;
      }
      .lg-toast-icon svg {
        width: 15px;
        height: 15px;
        display: block;
      }
    `;
    document.head.appendChild(style);
  }

  constructor(
    private readonly container: HTMLElement = document.body,
    options: ToastOptions = {}
  ) {
    this.cfg = {
      position: options.position ?? "bottom-right",
      placement: options.placement ?? "contained",
      maxVisible: options.maxVisible ?? 3,
      duration: options.duration ?? 3800,
      width: options.width ?? 340,
      pauseOnHover: options.pauseOnHover ?? true,
      accentColor: options.accentColor ?? "#818cf8",
      refractiveIndex: options.refractiveIndex ?? 1.65,
      glassThickness: options.glassThickness ?? 88,
      bezelWidth: options.bezelWidth ?? 24,
      refractionScale: options.refractionScale ?? 1.3,
      specularAlpha: options.specularAlpha ?? 0.6,
      aberration: options.aberration ?? 0.45,
    };

    LiquidGlassToast._injectStyles();
    this._buildStackContainer();
  }

  private _buildStackContainer(): void {
    const stack = document.createElement("div");
    stack.className = "lg-toast-stack";
    stack.setAttribute("aria-live", "polite");
    stack.setAttribute("aria-atomic", "false");
    this.stackEl = stack;
    this._applyStackPosition();
    this.container.appendChild(stack);
  }

  private _applyStackPosition(): void {
    const { position, placement, width } = this.cfg;
    const isTop = position.startsWith("top");
    const isCenter = position.endsWith("center");

    if (placement === "fixed") {
      css(this.stackEl, {
        position: "fixed",
        top: isTop ? "24px" : "auto",
        bottom: isTop ? "auto" : "24px",
        left: isCenter ? "50%" : "auto",
        right: isCenter ? "auto" : "24px",
        transform: isCenter ? "translateX(-50%)" : "none",
        zIndex: "420",
      });
    } else {
      css(this.stackEl, {
        position: "relative",
        top: "auto",
        bottom: "auto",
        left: "auto",
        right: "auto",
        transform: "none",
        margin: isCenter ? "0 auto" : "0 0 0 auto",
        zIndex: "20",
      });
    }

    css(this.stackEl, {
      display: "flex",
      flexDirection: isTop ? "column" : "column-reverse",
      gap: "12px",
      width: `min(${width}px, calc(100vw - 32px))`,
      maxWidth: "100%",
      pointerEvents: "none",
    });
  }

  show(item: ToastItemOptions): string {
    if (this.isDestroyed) return "";
    const id = item.id ?? `lg-toast-${++this.seq}`;

    // Replace existing toast with same id cleanly
    const dupIdx = this.entries.findIndex((e) => e.id === id);
    if (dupIdx !== -1) {
      this._removeImmediate(this.entries[dupIdx]);
    }

    const tone: ToastTone = item.tone ?? "info";
    const toneStyle = resolveToastToneStyle(tone, this.cfg.accentColor);
    const duration = item.duration ?? this.cfg.duration;
    const dismissible = item.dismissible ?? true;

    const card = document.createElement("div");
    card.className = "lg-toast-card";
    card.setAttribute("role", "status");
    card.dataset.toastId = id;
    css(card, {
      width: "100%",
      padding: "13px 15px",
      boxSizing: "border-box",
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.13) 0%, rgba(12,14,24,0.46) 100%)",
      boxShadow:
        "0 18px 42px rgba(0, 0, 0, 0.44), inset 0 1px 1px rgba(255, 255, 255, 0.52), inset 0 -1px 1px rgba(0, 0, 0, 0.24)",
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
    if (!LiquidGlassToast.useBackdrop) {
      lensEl.style.backdropFilter = "blur(14px) saturate(165%) brightness(1.06)";
      (lensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        "blur(14px) saturate(165%) brightness(1.06)";
    }

    const rimEl = document.createElement("div");
    rimEl.setAttribute("aria-hidden", "true");
    css(rimEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "2",
      border: `1px solid ${toneStyle.border}`,
      background:
        "radial-gradient(circle at 18% 0%, rgba(255,255,255,0.24) 0%, rgba(255,255,255,0.04) 48%, transparent 78%)",
    });

    const row = document.createElement("div");
    css(row, {
      position: "relative",
      zIndex: "3",
      display: "flex",
      alignItems: "flex-start",
      gap: "11px",
    });

    const iconWrap = document.createElement("span");
    iconWrap.className = "lg-toast-icon";
    iconWrap.setAttribute("aria-hidden", "true");
    iconWrap.innerHTML = TONE_ICONS[tone] || TONE_ICONS.info;
    css(iconWrap, {
      width: "28px",
      height: "28px",
      borderRadius: "9px",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: "0",
      background: toneStyle.iconBg,
      color: toneStyle.accent,
      marginTop: "1px",
    });

    const body = document.createElement("div");
    css(body, {
      flex: "1",
      minWidth: "0",
      display: "flex",
      flexDirection: "column",
      gap: "3px",
    });

    const head = document.createElement("div");
    css(head, {
      display: "flex",
      alignItems: "center",
      gap: "7px",
      flexWrap: "wrap",
    });

    const titleEl = document.createElement("div");
    titleEl.textContent = item.title;
    css(titleEl, {
      fontSize: "13px",
      fontWeight: "600",
      lineHeight: "1.25",
      color: "#FFFFFF",
    });
    head.appendChild(titleEl);

    if (item.badge) {
      const badgeEl = document.createElement("span");
      badgeEl.textContent = item.badge;
      css(badgeEl, {
        font: "600 10px/1 'JetBrains Mono', ui-monospace, monospace",
        padding: "3px 6px",
        borderRadius: "6px",
        background: toneStyle.badgeBg,
        color: toneStyle.badgeText,
        border: `1px solid ${toneStyle.border}`,
      });
      head.appendChild(badgeEl);
    }

    body.appendChild(head);

    if (item.detail) {
      const detailEl = document.createElement("div");
      detailEl.textContent = item.detail;
      css(detailEl, {
        fontSize: "12px",
        lineHeight: "1.4",
        color: "rgba(255, 255, 255, 0.74)",
        wordBreak: "break-word",
      });
      body.appendChild(detailEl);
    }

    if (item.actionLabel) {
      const actWrap = document.createElement("div");
      css(actWrap, { marginTop: "6px" });
      const actBtn = document.createElement("button");
      actBtn.type = "button";
      actBtn.className = "lg-toast-action";
      actBtn.textContent = item.actionLabel;
      css(actBtn, {
        fontSize: "11.5px",
        fontWeight: "600",
        padding: "5px 10px",
        borderRadius: "8px",
        border: `1px solid ${toneStyle.border}`,
      });
      actBtn.addEventListener("click", () => {
        item.onAction?.();
        this.dismiss(id);
      });
      actWrap.appendChild(actBtn);
      body.appendChild(actWrap);
    }

    row.append(iconWrap, body);

    if (dismissible) {
      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "lg-toast-close";
      closeBtn.setAttribute("aria-label", "Dismiss notification");
      closeBtn.innerHTML =
        '<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><line x1="2.5" y1="2.5" x2="9.5" y2="9.5"/><line x1="9.5" y1="2.5" x2="2.5" y2="9.5"/></svg>';
      css(closeBtn, {
        width: "24px",
        height: "24px",
        borderRadius: "7px",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: "0",
      });
      closeBtn.addEventListener("click", () => this.dismiss(id));
      row.appendChild(closeBtn);
    }

    const progressEl = document.createElement("div");
    progressEl.setAttribute("aria-hidden", "true");
    css(progressEl, {
      position: "absolute",
      left: "0",
      right: "0",
      bottom: "0",
      height: "2px",
      background: toneStyle.accent,
      opacity: duration > 0 ? "0.75" : "0",
      transformOrigin: "left center",
      transform: "scaleX(1)",
      zIndex: "3",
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

    card.append(lensEl, rimEl, row, progressEl, placeholderSvg);
    this.stackEl.appendChild(card);

    const isTop = this.cfg.position.startsWith("top");
    const entry: ActiveToastEntry = {
      id,
      el: card,
      lensEl,
      rimEl,
      progressEl,
      spY: new Spring(isTop ? -22 : 22, ...SP_ENTER),
      spScale: new Spring(0.92, ...SP_ENTER),
      spOpacity: new Spring(0, ...SP_ENTER),
      spRefr: new Spring(1.28, ...SP_REFR),
      dismissing: false,
      duration,
      remainingMs: duration,
      lastTickTs: performance.now(),
      hovered: false,
      onDismiss: item.onDismiss,
    };
    entry.spY.setTarget(0);
    entry.spScale.setTarget(1);
    entry.spOpacity.setTarget(1);
    entry.spRefr.setTarget(0.85);

    card.addEventListener("pointerenter", () => {
      entry.hovered = true;
      entry.spScale.setTarget(1.015);
      entry.spRefr.setTarget(1.08);
      this._kick();
    });
    card.addEventListener("pointerleave", () => {
      entry.hovered = false;
      entry.lastTickTs = performance.now();
      if (!entry.dismissing) {
        entry.spScale.setTarget(1);
        entry.spRefr.setTarget(0.85);
      }
      this._kick();
    });
    card.addEventListener("pointermove", (e: PointerEvent) => {
      const rect = card.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      entry.filter?.setSpecularLight(nx * 0.85, ny * 0.7 - 0.25);
      rimEl.style.background = `radial-gradient(circle at ${(
        50 +
        nx * 36
      ).toFixed(1)}% ${(50 + ny * 32).toFixed(
        1
      )}%, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.05) 48%, transparent 78%)`;
    });

    this.entries.push(entry);
    this._buildFilterForEntry(entry);

    // Evict oldest active toasts above maxVisible
    const liveEntries = this.entries.filter((e) => !e.dismissing);
    const toEvict = computeToastEvictions(liveEntries, this.cfg.maxVisible);
    toEvict.forEach((old) => this.dismiss(old.id));

    this._kick();
    return id;
  }

  private async _buildFilterForEntry(entry: ActiveToastEntry): Promise<void> {
    const rect = entry.el.getBoundingClientRect();
    const W = Math.max(180, Math.round(rect.width || this.cfg.width));
    const H = Math.max(54, Math.round(rect.height || 72));

    const opts: ResolvedSurfaceFilterOptions = {
      shape: "card",
      cornerSmoothing: 2.8,
      domeCurvature: 3.4,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: this.cfg.bezelWidth,
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      specularAlpha: this.cfg.specularAlpha,
      backdrop: { blur: 2.2, saturation: 1.8, brightness: 1.02 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration,
      magneticPull: 0,
    };

    const fakeEl = Object.assign(document.createElement("div"), {
      style: { borderRadius: "18px" },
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
    if (this.isDestroyed || !entry.el.isConnected) {
      result.svg.remove();
      return;
    }

    entry.filter?.svg.remove();
    entry.filter = result;

    const placeholder = entry.el.querySelector("svg:last-child");
    if (placeholder) placeholder.replaceWith(result.svg);
    else entry.el.appendChild(result.svg);

    if (LiquidGlassToast.useBackdrop) {
      const ref = `url(#${result.id})`;
      entry.lensEl.style.backdropFilter = ref;
      (entry.lensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        ref;
    }
    this._kick();
  }

  dismiss(id?: string): void {
    const target = id
      ? this.entries.find((e) => e.id === id)
      : this.entries.find((e) => !e.dismissing);
    if (!target || target.dismissing) return;

    const isTop = this.cfg.position.startsWith("top");
    target.dismissing = true;
    target.spY.setTarget(isTop ? -18 : 18);
    target.spScale.setTarget(0.92);
    target.spOpacity.setTarget(0);
    target.spRefr.setTarget(1.22);
    target.onDismiss?.();
    this._kick();
  }

  clear(): void {
    [...this.entries].forEach((e) => this.dismiss(e.id));
  }

  getCount(): number {
    return this.entries.filter((e) => !e.dismissing).length;
  }

  private _removeImmediate(entry: ActiveToastEntry): void {
    entry.filter?.svg.remove();
    entry.el.remove();
    this.entries = this.entries.filter((e) => e.id !== entry.id);
  }

  private _kick(): void {
    if (!this.rafId && !this.isDestroyed) {
      this.rafId = requestAnimationFrame(() => this._loop());
    }
  }

  private _loop(): void {
    const now = performance.now();
    const dt = Math.min(0.032, 1 / 60);
    let needsMoreFrames = false;

    const toRemove: ActiveToastEntry[] = [];

    for (const entry of this.entries) {
      const y = entry.spY.update(dt);
      const sc = entry.spScale.update(dt);
      const op = Math.max(0, Math.min(1, entry.spOpacity.update(dt)));
      const refr = entry.spRefr.update(dt);

      entry.el.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale(${sc.toFixed(4)})`;
      entry.el.style.opacity = op.toFixed(3);

      if (entry.filter) {
        const dispSpread = entry.filter.isChromatic
          ? Math.min(0.06, this.cfg.aberration * 0.03)
          : 0;
        const { scaleR, scaleG, scaleB } = computeChromaticScales(
          entry.filter.maxDisp * this.cfg.refractionScale * refr,
          entry.filter.maxSafeScale,
          dispSpread
        );
        entry.filter.mapElG?.setAttribute("scale", scaleG.toFixed(3));
        if (entry.filter.isChromatic) {
          entry.filter.mapElR?.setAttribute("scale", scaleR.toFixed(3));
          entry.filter.mapElB?.setAttribute("scale", scaleB.toFixed(3));
        }
      }

      if (!entry.dismissing && entry.duration > 0) {
        const elapsed = Math.min(100, now - entry.lastTickTs);
        entry.lastTickTs = now;
        if (!(this.cfg.pauseOnHover && entry.hovered)) {
          entry.remainingMs = Math.max(0, entry.remainingMs - elapsed);
          const pct = entry.remainingMs / entry.duration;
          entry.progressEl.style.transform = `scaleX(${pct.toFixed(4)})`;
          if (entry.remainingMs <= 0) {
            this.dismiss(entry.id);
          }
        }
        needsMoreFrames = true;
      }

      const settled =
        entry.spY.isSettled() &&
        entry.spScale.isSettled() &&
        entry.spOpacity.isSettled() &&
        entry.spRefr.isSettled();

      if (entry.dismissing && (settled || op <= 0.015)) {
        toRemove.push(entry);
      } else if (!settled) {
        needsMoreFrames = true;
      }
    }

    toRemove.forEach((e) => this._removeImmediate(e));

    this.rafId =
      needsMoreFrames && !this.isDestroyed && this.entries.length > 0
        ? requestAnimationFrame(() => this._loop())
        : null;
  }

  updateOptions(partial: Partial<ToastOptions>): void {
    if (this.isDestroyed) return;
    let layoutChanged = false;
    let rebuildFilters = false;

    if (partial.position !== undefined && partial.position !== this.cfg.position) {
      this.cfg.position = partial.position;
      layoutChanged = true;
    }
    if (partial.placement !== undefined && partial.placement !== this.cfg.placement) {
      this.cfg.placement = partial.placement;
      layoutChanged = true;
    }
    if (partial.width !== undefined && partial.width !== this.cfg.width) {
      this.cfg.width = partial.width;
      layoutChanged = true;
      rebuildFilters = true;
    }
    if (partial.maxVisible !== undefined) this.cfg.maxVisible = partial.maxVisible;
    if (partial.duration !== undefined) this.cfg.duration = partial.duration;
    if (partial.pauseOnHover !== undefined)
      this.cfg.pauseOnHover = partial.pauseOnHover;
    if (partial.accentColor !== undefined) this.cfg.accentColor = partial.accentColor;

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
      this.entries.forEach((e) => e.filter?.setSpecularAlpha(partial.specularAlpha!));
    }
    if (partial.aberration !== undefined) this.cfg.aberration = partial.aberration;
    if (opticsChanged) rebuildFilters = true;

    if (layoutChanged) this._applyStackPosition();
    if (rebuildFilters) {
      this.entries.forEach((e) => this._buildFilterForEntry(e));
    }
    this._kick();
  }

  destroy(): void {
    this.isDestroyed = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.entries.forEach((e) => e.filter?.svg.remove());
    this.entries = [];
    this.stackEl.remove();
  }
}
