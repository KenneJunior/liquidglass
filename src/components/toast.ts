/**
 * LiquidGlassToast
 *
 * Refractive floating notification stack supporting multiple tones
 * ('info' | 'success' | 'warn' | 'error'), underdamped spring slide-in/out,
 * 3D perspective tilt, magnetic pointer pull, fluid press cushion squish,
 * elastic swipe-to-dismiss gestures, dynamic RGB chromatic dispersion,
 * action buttons, hover-pause countdown bar, and automatic stack eviction.
 */

import type {
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
  ToastItemOptions,
  ToastOptions,
  ToastPosition,
  ToastTone,
} from "../types/Types.ts";
import { buildGlassFilterAsync, releaseFilterResult } from "./filters.ts";
import {
  TOAST_LIQUID_SPRINGS,
  computeToastEvictions,
  computeToastStackTransition,
  resolveToastToneStyle,
} from "../core/ComponentUtils.ts";
import {
  computeCardHoverGlow,
  computeChromaticOffsetShift,
  computeChromaticScales,
  computeFluidElasticDeform,
  supportsSvgBackdropFilter,
} from "../core/OpticsMath.ts";
import { isReducedMotionActive } from "../core/PerformanceUtils.ts";
import { Spring } from "../core/Spring.ts";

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
  toneAccent: string;
  spY: Spring;
  spLayoutY: Spring;
  spX: Spring;
  spScale: Spring;
  spOpacity: Spring;
  spRefr: Spring;
  spTiltX: Spring;
  spTiltY: Spring;
  spTransX: Spring;
  spTransY: Spring;
  spHoverGlow: Spring;
  spPressSquish: Spring;
  spStretchX: Spring;
  spStretchY: Spring;
  aimNx: number;
  aimNy: number;
  isDragging: boolean;
  dragStartClientX: number;
  dragStartClientY: number;
  lastDragClientX: number;
  lastDragTs: number;
  dragVelX: number;
  filter?: FilterCacheResult;
  resizeObserver?: ResizeObserver;
  lastW: number;
  lastH: number;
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
  private reducedMotion = false;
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
        will-change: transform, opacity, box-shadow;
        touch-action: pan-y;
        user-select: none;
        cursor: grab;
      }
      .lg-toast-card.is-dragging {
        cursor: grabbing;
      }
      .lg-toast-action,
      .lg-toast-close {
        appearance: none;
        border: none;
        background: rgba(255, 255, 255, 0.14);
        color: #FFFFFF;
        cursor: pointer;
        font-family: inherit;
        transition: background-color 0.15s ease, transform 0.15s ease;
      }
      .lg-toast-action:hover,
      .lg-toast-close:hover {
        background: rgba(255, 255, 255, 0.24);
      }
      .lg-toast-action:focus-visible,
      .lg-toast-close:focus-visible {
        outline: 2px solid rgba(255, 255, 255, 0.85);
        outline-offset: 2px;
      }
      .lg-toast-icon svg {
        width: 15px;
        height: 15px;
        display: block;
      }
      body[data-stage-backdrop="light"] .lg-toast-card {
        background: linear-gradient(180deg, rgba(255, 255, 255, 0.88) 0%, rgba(241, 245, 249, 0.82) 100%) !important;
        box-shadow:
          0 16px 38px rgba(15, 23, 42, 0.14),
          inset 0 1px 1px rgba(255, 255, 255, 0.92),
          inset 0 -1px 0 rgba(15, 23, 42, 0.06) !important;
      }
      body[data-stage-backdrop="light"] .lg-toast-title {
        color: #0F172A !important;
        text-shadow: none !important;
      }
      body[data-stage-backdrop="light"] .lg-toast-detail {
        color: rgba(30, 41, 59, 0.84) !important;
        text-shadow: none !important;
      }
      body[data-stage-backdrop="light"] .lg-toast-badge {
        color: #0F172A !important;
        background: rgba(15, 23, 42, 0.08) !important;
      }
      body[data-stage-backdrop="light"] .lg-toast-action,
      body[data-stage-backdrop="light"] .lg-toast-close {
        background: rgba(15, 23, 42, 0.08);
        color: #0F172A;
      }
      body[data-stage-backdrop="light"] .lg-toast-action:hover,
      body[data-stage-backdrop="light"] .lg-toast-close:hover {
        background: rgba(15, 23, 42, 0.15);
      }
      body[data-stage-backdrop="light"] .lg-toast-action:focus-visible,
      body[data-stage-backdrop="light"] .lg-toast-close:focus-visible {
        outline-color: rgba(79, 70, 229, 0.8);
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
      refractiveIndex: options.refractiveIndex ?? 1.7,
      glassThickness: options.glassThickness ?? 96,
      bezelWidth: options.bezelWidth ?? 26,
      refractionScale: options.refractionScale ?? 1.4,
      specularAlpha: options.specularAlpha ?? 0.65,
      aberration: options.aberration ?? 0.55,
    };

    this.reducedMotion = isReducedMotionActive();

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
        "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(14,16,30,0.28) 100%)",
      boxShadow:
        "0 18px 42px rgba(0, 0, 0, 0.4), inset 0 1px 1.5px rgba(255, 255, 255, 0.56), inset 0 -1px 1px rgba(0, 0, 0, 0.2)",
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
      lensEl.style.backdropFilter = "blur(14px) saturate(175%) brightness(1.08)";
      (lensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        "blur(14px) saturate(175%) brightness(1.08)";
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
        "radial-gradient(circle at 18% 0%, rgba(255,255,255,0.3) 0%, rgba(255,255,255,0.05) 48%, transparent 78%)",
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
      boxShadow: `inset 0 1px 0.5px rgba(255,255,255,0.28), 0 0 12px color-mix(in srgb, ${toneStyle.accent} 26%, transparent)`,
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
    titleEl.className = "lg-toast-title";
    titleEl.textContent = item.title;
    css(titleEl, {
      fontSize: "13px",
      fontWeight: "600",
      lineHeight: "1.25",
      color: "#FFFFFF",
      textShadow: "0 1px 6px rgba(0, 0, 0, 0.35)",
    });
    head.appendChild(titleEl);

    if (item.badge) {
      const badgeEl = document.createElement("span");
      badgeEl.className = "lg-toast-badge";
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
      detailEl.className = "lg-toast-detail";
      detailEl.textContent = item.detail;
      css(detailEl, {
        fontSize: "12px",
        lineHeight: "1.4",
        color: "rgba(255, 255, 255, 0.84)",
        textShadow: "0 1px 4px rgba(0, 0, 0, 0.3)",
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
      actBtn.addEventListener("click", (e) => {
        e.stopPropagation();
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
      closeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.dismiss(id);
      });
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
      boxShadow: `0 0 10px ${toneStyle.accent}`,
      opacity: duration > 0 ? "0.8" : "0",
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

    const isTop = this.cfg.position.startsWith("top");
    const motionDiv = this.reducedMotion ? 40 : 1;
    const enterSpec = computeToastStackTransition("enter", isTop);
    const prevTops = this.reducedMotion ? null : this._captureLayoutTops();

    card.style.opacity = this.reducedMotion ? "1" : "0";
    if (!this.reducedMotion) {
      card.style.transform = `perspective(900px) translate3d(0, ${enterSpec.initialY.toFixed(
        2
      )}px, 0) rotateX(${enterSpec.initialTiltX.toFixed(2)}deg) scale(${enterSpec.initialScale.toFixed(4)})`;
    }

    this.stackEl.appendChild(card);

    const entry: ActiveToastEntry = {
      id,
      el: card,
      lensEl,
      rimEl,
      progressEl,
      toneAccent: toneStyle.accent,
      spY: new Spring(
        this.reducedMotion ? enterSpec.targetY : enterSpec.initialY,
        enterSpec.springY[0] / motionDiv,
        enterSpec.springY[1]
      ),
      spLayoutY: new Spring(
        0,
        enterSpec.springLayoutY[0] / motionDiv,
        enterSpec.springLayoutY[1]
      ),
      spX: new Spring(
        0,
        TOAST_LIQUID_SPRINGS.enterX[0] / motionDiv,
        TOAST_LIQUID_SPRINGS.enterX[1]
      ),
      spScale: new Spring(
        this.reducedMotion ? enterSpec.targetScale : enterSpec.initialScale,
        enterSpec.springScale[0] / motionDiv,
        enterSpec.springScale[1]
      ),
      spOpacity: new Spring(
        this.reducedMotion ? 1 : enterSpec.initialOpacity,
        enterSpec.springOpacity[0] / motionDiv,
        enterSpec.springOpacity[1]
      ),
      spRefr: new Spring(
        enterSpec.initialRefr,
        TOAST_LIQUID_SPRINGS.refr[0] / motionDiv,
        TOAST_LIQUID_SPRINGS.refr[1]
      ),
      spTiltX: new Spring(
        this.reducedMotion ? 0 : enterSpec.initialTiltX,
        TOAST_LIQUID_SPRINGS.tilt[0] / motionDiv,
        TOAST_LIQUID_SPRINGS.tilt[1]
      ),
      spTiltY: new Spring(
        0,
        TOAST_LIQUID_SPRINGS.tilt[0] / motionDiv,
        TOAST_LIQUID_SPRINGS.tilt[1]
      ),
      spTransX: new Spring(
        0,
        TOAST_LIQUID_SPRINGS.trans[0] / motionDiv,
        TOAST_LIQUID_SPRINGS.trans[1]
      ),
      spTransY: new Spring(
        0,
        TOAST_LIQUID_SPRINGS.trans[0] / motionDiv,
        TOAST_LIQUID_SPRINGS.trans[1]
      ),
      spHoverGlow: new Spring(
        0,
        TOAST_LIQUID_SPRINGS.glow[0] / motionDiv,
        TOAST_LIQUID_SPRINGS.glow[1]
      ),
      spPressSquish: new Spring(
        this.reducedMotion ? 0 : enterSpec.initialSquish,
        TOAST_LIQUID_SPRINGS.squish[0] / motionDiv,
        TOAST_LIQUID_SPRINGS.squish[1]
      ),
      spStretchX: new Spring(
        0,
        TOAST_LIQUID_SPRINGS.stretch[0] / motionDiv,
        TOAST_LIQUID_SPRINGS.stretch[1]
      ),
      spStretchY: new Spring(
        this.reducedMotion ? 0 : enterSpec.initialStretchY,
        TOAST_LIQUID_SPRINGS.stretch[0] / motionDiv,
        TOAST_LIQUID_SPRINGS.stretch[1]
      ),
      aimNx: 0,
      aimNy: -0.25,
      isDragging: false,
      dragStartClientX: 0,
      dragStartClientY: 0,
      lastDragClientX: 0,
      lastDragTs: 0,
      dragVelX: 0,
      lastW: 0,
      lastH: 0,
      dismissing: false,
      duration,
      remainingMs: duration,
      lastTickTs: performance.now(),
      hovered: false,
      onDismiss: item.onDismiss,
    };
    entry.spY.setTarget(enterSpec.targetY);
    entry.spScale.setTarget(enterSpec.targetScale);
    entry.spOpacity.setTarget(enterSpec.targetOpacity);
    entry.spRefr.setTarget(enterSpec.targetRefr);
    entry.spPressSquish.setTarget(enterSpec.targetSquish);
    entry.spStretchY.setTarget(enterSpec.targetStretchY);
    entry.spTiltX.setTarget(enterSpec.targetTiltX);

    if (prevTops) {
      this._applyFlipFrom(prevTops);
    }

    this._bindEntryEvents(entry);

    if (typeof ResizeObserver !== "undefined") {
      entry.resizeObserver = new ResizeObserver(() => {
        if (this.isDestroyed || !entry.el.isConnected) return;
        const rw = Math.round(entry.el.offsetWidth);
        const rh = Math.round(entry.el.offsetHeight);
        if (
          rw > 0 &&
          rh > 0 &&
          (Math.abs(rw - entry.lastW) >= 2 || Math.abs(rh - entry.lastH) >= 2)
        ) {
          entry.lastW = rw;
          entry.lastH = rh;
          entry.filter?.syncBounds(rw, rh);
        }
      });
      entry.resizeObserver.observe(card);
    }

    this.entries.push(entry);
    this._buildFilterForEntry(entry);

    // Evict oldest active toasts above maxVisible with fluid eviction physics
    const liveEntries = this.entries.filter((e) => !e.dismissing);
    const toEvict = computeToastEvictions(liveEntries, this.cfg.maxVisible);
    toEvict.forEach((old) => this.dismiss(old.id, "evict"));

    this._kick();
    return id;
  }

  private _bindEntryEvents(entry: ActiveToastEntry): void {
    const { el: card, rimEl } = entry;

    card.addEventListener("pointerenter", () => {
      if (this.isDestroyed || entry.dismissing) return;
      entry.hovered = true;
      if (!this.reducedMotion) {
        entry.spScale.setTarget(1.024);
        entry.spHoverGlow.setTarget(1);
        entry.spRefr.setTarget(1.18);
      }
      this._kick();
    });

    card.addEventListener("pointerleave", () => {
      entry.hovered = false;
      entry.lastTickTs = performance.now();
      if (!entry.dismissing && !entry.isDragging) {
        entry.aimNx = 0;
        entry.aimNy = -0.25;
        entry.spScale.setTarget(1);
        entry.spHoverGlow.setTarget(0);
        entry.spTiltX.setTarget(0);
        entry.spTiltY.setTarget(0);
        entry.spTransX.setTarget(0);
        entry.spTransY.setTarget(0);
        entry.spStretchX.setTarget(0);
        entry.spStretchY.setTarget(0);
        entry.spPressSquish.setTarget(0);
        entry.spRefr.setTarget(0.95);
        entry.filter?.setSpecularLight(0, -0.35);
      }
      this._kick();
    });

    card.addEventListener("pointerdown", (e: PointerEvent) => {
      if (this.isDestroyed || entry.dismissing || e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("button")) return;

      entry.isDragging = true;
      entry.dragStartClientX = e.clientX;
      entry.dragStartClientY = e.clientY;
      entry.lastDragClientX = e.clientX;
      entry.lastDragTs = performance.now();
      entry.dragVelX = 0;
      card.classList.add("is-dragging");
      try {
        card.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic pointer events
      }

      if (!this.reducedMotion) {
        entry.spPressSquish.setTarget(0.85);
        entry.spScale.setTarget(0.985);
        entry.spRefr.setValue(1.36);
        entry.spRefr.setTarget(1.22);
      }
      this._kick();
    });

    card.addEventListener("pointermove", (e: PointerEvent) => {
      if (this.isDestroyed || entry.dismissing) return;
      const rect = card.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2));
      entry.aimNx = nx;
      entry.aimNy = ny;

      entry.filter?.setSpecularLight(nx * 0.9, ny * 0.75 - 0.25);
      rimEl.style.background = `radial-gradient(circle at ${(
        50 +
        nx * 38
      ).toFixed(1)}% ${(50 + ny * 34).toFixed(
        1
      )}%, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.06) 46%, transparent 78%)`;

      if (!this.reducedMotion) {
        entry.spTiltX.setTarget(ny * -5.2);
        entry.spTiltY.setTarget(nx * 4.4);
        entry.spTransX.setTarget(nx * 4.5);
        entry.spTransY.setTarget(ny * 3.5);
      }

      if (entry.isDragging) {
        const now = performance.now();
        const dt = Math.max(0.008, (now - entry.lastDragTs) / 1000);
        entry.dragVelX = (e.clientX - entry.lastDragClientX) / dt;
        entry.lastDragClientX = e.clientX;
        entry.lastDragTs = now;

        const dx = e.clientX - entry.dragStartClientX;
        const dy = (e.clientY - entry.dragStartClientY) * 0.22;
        if (!this.reducedMotion) {
          entry.spX.setTarget(dx);
          entry.spTransY.setTarget(Math.max(-14, Math.min(14, dy)));
          entry.spStretchX.setTarget(Math.max(-1.2, Math.min(1.2, dx / 90 + entry.dragVelX / 900)));
          entry.spStretchY.setTarget(Math.max(-0.5, Math.min(0.5, dy / 45)));
          entry.spOpacity.setTarget(Math.max(0.35, 1 - Math.abs(dx) / 260));
        }
      } else if (!this.reducedMotion) {
        entry.spStretchX.setTarget(nx * 0.28);
        entry.spStretchY.setTarget(ny * 0.24);
      }
      this._kick();
    });

    const endDrag = (e: PointerEvent) => {
      if (!entry.isDragging) return;
      entry.isDragging = false;
      card.classList.remove("is-dragging");
      try {
        if (card.hasPointerCapture(e.pointerId)) {
          card.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }

      const dx = e.clientX - entry.dragStartClientX;
      const shouldDismiss = Math.abs(dx) > 85 || Math.abs(entry.dragVelX) > 480;
      if (shouldDismiss) {
        const dir = (Math.abs(dx) > 10 ? dx : entry.dragVelX) >= 0 ? 1 : -1;
        this._dismissWithDirection(entry, dir);
        return;
      }

      entry.spX.setTarget(0);
      entry.spPressSquish.setTarget(0);
      entry.spStretchX.setTarget(0);
      entry.spStretchY.setTarget(0);
      entry.spOpacity.setTarget(1);
      entry.spScale.setTarget(entry.hovered ? 1.024 : 1);
      entry.spRefr.setTarget(entry.hovered ? 1.18 : 0.95);
      this._kick();
    };

    card.addEventListener("pointerup", endDrag);
    card.addEventListener("pointercancel", endDrag);
  }

  private _dismissWithDirection(entry: ActiveToastEntry, dirX: number): void {
    if (entry.dismissing) return;
    entry.dismissing = true;
    entry.spX.setTarget(dirX * 320);
    entry.spScale.setTarget(0.92);
    entry.spOpacity.setTarget(0);
    entry.spRefr.setTarget(1.35);
    entry.spStretchX.setTarget(dirX * 0.85);
    entry.onDismiss?.();
    this._kick();
  }

  private async _buildFilterForEntry(entry: ActiveToastEntry): Promise<void> {
    const rect = entry.el.getBoundingClientRect();
    const W = Math.max(180, Math.round(entry.el.offsetWidth || rect.width || this.cfg.width));
    const H = Math.max(54, Math.round(entry.el.offsetHeight || rect.height || 72));
    entry.lastW = W;
    entry.lastH = H;

    const opts: ResolvedSurfaceFilterOptions = {
      shape: "card",
      cornerSmoothing: 2.0,
      domeCurvature: 3.2,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: this.cfg.bezelWidth,
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      specularAlpha: this.cfg.specularAlpha,
      backdrop: { blur: 0.75, saturation: 1.9, brightness: 1.06 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration,
      magneticPull: 0,
    };

    const fakeEl = document.createElement("div");
    fakeEl.style.borderRadius = "18px";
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
    if (this.isDestroyed || !entry.el.isConnected) {
      releaseFilterResult(result);
      return;
    }

    releaseFilterResult(entry.filter);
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

  private _captureLayoutTops(): Map<string, number> {
    const map = new Map<string, number>();
    for (const entry of this.entries) {
      if (entry.el.isConnected) {
        map.set(entry.id, entry.el.getBoundingClientRect().top);
      }
    }
    return map;
  }

  private _applyFlipFrom(prevTops: Map<string, number>): void {
    const motionDiv = this.reducedMotion ? 40 : 1;
    for (const entry of this.entries) {
      const oldTop = prevTops.get(entry.id);
      if (oldTop === undefined || !entry.el.isConnected) continue;
      const newTop = entry.el.getBoundingClientRect().top;
      const deltaY = oldTop - newTop;
      if (Math.abs(deltaY) > 0.5 && Math.abs(deltaY) < 420) {
        entry.spLayoutY.setPhysics(
          TOAST_LIQUID_SPRINGS.layoutY[0] / motionDiv,
          TOAST_LIQUID_SPRINGS.layoutY[1]
        );
        entry.spLayoutY.setValue(entry.spLayoutY.getValue() + deltaY);
        entry.spLayoutY.setTarget(0);
        this._renderEntryTransform(entry);
      }
    }
  }

  private _renderEntryTransform(entry: ActiveToastEntry): void {
    const x = entry.spX.getValue();
    const y = entry.spY.getValue() + entry.spLayoutY.getValue();
    const sc = entry.spScale.getValue();
    const rx = entry.spTiltX.getValue();
    const ry = entry.spTiltY.getValue();
    const tx = entry.spTransX.getValue();
    const ty = entry.spTransY.getValue();
    const squish = entry.spPressSquish.getValue();
    const sx = entry.spStretchX.getValue();
    const sy = entry.spStretchY.getValue();

    const deform = computeFluidElasticDeform({
      baseScale: sc,
      pressDepth: squish,
      stretchX: sx + entry.spX.getVelocity() * 0.0018,
      stretchY:
        sy +
        entry.spY.getVelocity() * 0.0018 +
        entry.spLayoutY.getVelocity() * 0.0022,
      elasticity: 1.2,
    });

    const pressScaleStr =
      Math.abs(deform.pressSx - 1) > 0.0004 || Math.abs(deform.pressSy - 1) > 0.0004
        ? ` scale(${deform.pressSx.toFixed(4)}, ${deform.pressSy.toFixed(4)})`
        : "";
    const dragTransform =
      Math.abs(deform.dragMajor - deform.dragMinor) > 0.0005
        ? ` rotateZ(${deform.angleDeg.toFixed(2)}deg) scale(${deform.dragMajor.toFixed(
            4
          )}, ${deform.dragMinor.toFixed(4)}) rotateZ(${(-deform.angleDeg).toFixed(2)}deg)`
        : ` scale(${deform.dragMajor.toFixed(4)})`;

    entry.el.style.transform =
      `perspective(900px) translate3d(${(x + tx).toFixed(2)}px, ${(y + ty).toFixed(
        2
      )}px, 0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)` +
      pressScaleStr +
      dragTransform;
  }

  dismiss(id?: string, reason: "manual" | "evict" = "manual"): void {
    const target = id
      ? this.entries.find((e) => e.id === id)
      : this.entries.find((e) => !e.dismissing);
    if (!target || target.dismissing) return;

    const isTop = this.cfg.position.startsWith("top");
    const motionDiv = this.reducedMotion ? 40 : 1;
    const spec = computeToastStackTransition(
      reason === "evict" ? "evict" : "dismiss",
      isTop
    );

    target.dismissing = true;
    target.el.style.pointerEvents = "none";
    target.spY.setPhysics(spec.springY[0] / motionDiv, spec.springY[1]);
    target.spScale.setPhysics(spec.springScale[0] / motionDiv, spec.springScale[1]);
    target.spOpacity.setPhysics(spec.springOpacity[0] / motionDiv, spec.springOpacity[1]);

    target.spY.setTarget(spec.targetY);
    target.spScale.setTarget(spec.targetScale);
    target.spOpacity.setTarget(spec.targetOpacity);
    target.spRefr.setTarget(spec.targetRefr);
    target.spPressSquish.setTarget(spec.targetSquish);
    target.spStretchY.setTarget(spec.targetStretchY);
    target.spTiltX.setTarget(spec.targetTiltX);
    target.spHoverGlow.setTarget(0);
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
    const prevTops = this.reducedMotion ? null : this._captureLayoutTops();
    entry.resizeObserver?.disconnect();
    releaseFilterResult(entry.filter);
    entry.el.remove();
    this.entries = this.entries.filter((e) => e.id !== entry.id);
    if (prevTops) {
      this._applyFlipFrom(prevTops);
      if (this.entries.length > 0) this._kick();
    }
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
      entry.spY.update(dt);
      entry.spLayoutY.update(dt);
      entry.spX.update(dt);
      entry.spScale.update(dt);
      const op = Math.max(0, Math.min(1, entry.spOpacity.update(dt)));
      const refr = entry.spRefr.update(dt);
      entry.spTiltX.update(dt);
      entry.spTiltY.update(dt);
      entry.spTransX.update(dt);
      const ty = entry.spTransY.update(dt);
      const hg = entry.spHoverGlow.update(dt);
      entry.spPressSquish.update(dt);
      entry.spStretchX.update(dt);
      entry.spStretchY.update(dt);

      this._renderEntryTransform(entry);
      entry.el.style.opacity = op.toFixed(3);

      const glow = computeCardHoverGlow(
        hg,
        12 - ty * 0.5,
        26 + hg * 14,
        0.34,
        this.cfg.specularAlpha,
        1
      );
      entry.el.style.boxShadow = `${glow.boxShadow}, 0 0 24px color-mix(in srgb, ${entry.toneAccent} ${Math.round(
        10 + hg * 22
      )}%, transparent)`;

      if (entry.filter) {
        entry.filter.setSpecularAlpha(glow.specularAlpha);
        const dispSpread = entry.filter.isChromatic
          ? Math.min(0.36, this.cfg.aberration * 0.14)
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
          const { dx, dy } = computeChromaticOffsetShift(
            entry.aimNx + entry.spX.getVelocity() * 0.002,
            entry.aimNy +
              entry.spY.getVelocity() * 0.002 +
              entry.spLayoutY.getVelocity() * 0.0025,
            this.cfg.aberration
          );
          entry.filter.offsetR?.setAttribute("dx", (-dx).toFixed(2));
          entry.filter.offsetR?.setAttribute("dy", (-dy).toFixed(2));
          entry.filter.offsetB?.setAttribute("dx", dx.toFixed(2));
          entry.filter.offsetB?.setAttribute("dy", dy.toFixed(2));
        }
      }

      if (!entry.dismissing && entry.duration > 0) {
        const elapsed = Math.min(100, now - entry.lastTickTs);
        entry.lastTickTs = now;
        if (!(this.cfg.pauseOnHover && (entry.hovered || entry.isDragging))) {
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
        entry.spLayoutY.isSettled() &&
        entry.spX.isSettled() &&
        entry.spScale.isSettled() &&
        entry.spOpacity.isSettled() &&
        entry.spRefr.isSettled() &&
        entry.spTiltX.isSettled() &&
        entry.spTiltY.isSettled() &&
        entry.spTransX.isSettled() &&
        entry.spTransY.isSettled() &&
        entry.spHoverGlow.isSettled() &&
        entry.spPressSquish.isSettled() &&
        entry.spStretchX.isSettled() &&
        entry.spStretchY.isSettled();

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
    this.entries.forEach((e) => {
      e.resizeObserver?.disconnect();
      releaseFilterResult(e.filter);
    });
    this.entries = [];
    this.stackEl.remove();
  }
}
