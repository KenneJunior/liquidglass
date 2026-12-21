/**
 * LiquidGlassBottomSheet — Draggable detent-based refractive glass bottom sheet.
 *
 * Features:
 * - Composes LiquidGlassCard with flush bottom edge and rounded top bezel
 * - Supports `fixed` viewport overlay or `contained` preview stage placement
 * - Pointer drag handle with velocity flick detection (`computeSheetSnapTarget`)
 * - Unified spring motion via `SPRING_PRESETS` (`sheet` / `crisp`) and `sampleDampedSpring`
 * - Full ARIA dialog pattern: Escape close, backdrop scrim click, focus return
 * - Element-level `--lg-*` optical overrides so global :root defaults never shadow props
 */

import type { BottomSheetOptions, CardOptions } from "../types/Types.ts";
import { isReducedMotionActive } from "../core/PerformanceUtils.ts";
import { computeSheetSnapTarget, normalizeSnapPoints } from "../core/PrimitivesUtils.ts";
import {
  resolveSpringPreset,
  sampleDampedSpring,
  SPRING_PRESETS,
} from "../core/Spring.ts";
import { LiquidGlassCard } from "./card.ts";

let _sheetSeq = 0;

export class LiquidGlassBottomSheet {
  readonly container: HTMLElement;
  readonly el: HTMLDivElement;
  private readonly scrimEl: HTMLDivElement;
  private readonly sheetEl: HTMLDivElement;
  private readonly handleZoneEl: HTMLDivElement;
  private readonly headerEl: HTMLDivElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly subtitleEl: HTMLParagraphElement;
  private readonly badgeEl: HTMLSpanElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly bodyEl: HTMLDivElement;
  private readonly footerEl: HTMLDivElement;
  private readonly titleId: string;
  private surface: LiquidGlassCard;
  private opts: BottomSheetOptions;
  private snapPoints: number[];
  private _open = false;
  private _snapIndex = 0;
  private _currentRatio = 0;
  private _rafId: number | null = null;
  private _safetyTimer: number | null = null;
  private _dragging = false;
  private _dragPointerId: number | null = null;
  private _dragStartY = 0;
  private _dragStartRatio = 0;
  private _lastDragY = 0;
  private _lastDragTs = 0;
  private _dragVelocity = 0;
  private _previousFocus: HTMLElement | null = null;
  private _destroyed = false;

  constructor(container: HTMLElement, options: BottomSheetOptions = {}) {
    this.container = container;
    this.opts = {
      title: "Glass Sheet",
      open: false,
      snapPoints: [0.46, 0.84],
      initialSnapIndex: 0,
      placement: "fixed",
      scrimOpacity: 0.48,
      closeOnBackdrop: true,
      closeOnEscape: true,
      showCloseButton: true,
      showHandle: true,
      draggable: true,
      springPreset: "sheet",
      accentColor: "#818cf8",
      maxWidth: 560,
      borderRadius: 26,
      glassThickness: 84,
      bezelWidth: 18,
      refractiveIndex: 1.54,
      refractionScale: 1.0,
      specularAlpha: 0.46,
      aberration: 0.14,
      hoverGlow: 0.2,
      caustics: 0.22,
      maxTilt: 0,
      magneticPull: 0,
      backdrop: {
        blur: 18,
        saturation: 1.55,
        brightness: 0.96,
        grain: 0,
      },
      ...options,
    };

    this.snapPoints = normalizeSnapPoints(this.opts.snapPoints);
    this._snapIndex = Math.max(
      0,
      Math.min(this.snapPoints.length - 1, this.opts.initialSnapIndex ?? 0)
    );

    _sheetSeq += 1;
    this.titleId = `lg-sheet-title-${_sheetSeq}`;

    this.el = document.createElement("div");
    this.el.className = `lg-sheet-root is-${this.opts.placement}`;
    this.el.setAttribute("data-lg-sheet", "");
    this.el.setAttribute("data-lg-open", "false");
    this.el.setAttribute("aria-hidden", "true");

    this.scrimEl = document.createElement("div");
    this.scrimEl.className = "lg-sheet-scrim";
    this.scrimEl.style.setProperty("--lg-sheet-scrim", String(this.opts.scrimOpacity ?? 0.48));

    this.sheetEl = document.createElement("div");
    this.sheetEl.className = "lg-sheet-panel liquid-glass";
    this.sheetEl.setAttribute("role", "dialog");
    this.sheetEl.setAttribute("aria-modal", "true");
    this.sheetEl.setAttribute("aria-labelledby", this.titleId);
    if (this.opts.ariaLabel) {
      this.sheetEl.setAttribute("aria-label", this.opts.ariaLabel);
    }

    // Grabber / drag handle zone
    this.handleZoneEl = document.createElement("div");
    this.handleZoneEl.className = "lg-sheet-handle-zone";
    const grabber = document.createElement("span");
    grabber.className = "lg-sheet-handle";
    grabber.setAttribute("aria-hidden", "true");
    this.handleZoneEl.appendChild(grabber);
    this.handleZoneEl.hidden = this.opts.showHandle === false;

    // Header
    this.headerEl = document.createElement("div");
    this.headerEl.className = "lg-sheet-header";

    const headMain = document.createElement("div");
    headMain.className = "lg-sheet-head-main";

    const titleRow = document.createElement("div");
    titleRow.className = "lg-sheet-title-row";

    this.titleEl = document.createElement("h3");
    this.titleEl.id = this.titleId;
    this.titleEl.className = "lg-sheet-title";
    this.titleEl.textContent = this.opts.title ?? "";

    this.badgeEl = document.createElement("span");
    this.badgeEl.className = "lg-sheet-badge";
    if (this.opts.badge) {
      this.badgeEl.textContent = this.opts.badge;
    } else {
      this.badgeEl.hidden = true;
    }

    titleRow.appendChild(this.titleEl);
    titleRow.appendChild(this.badgeEl);

    this.subtitleEl = document.createElement("p");
    this.subtitleEl.className = "lg-sheet-subtitle";
    if (this.opts.subtitle) {
      this.subtitleEl.textContent = this.opts.subtitle;
    } else {
      this.subtitleEl.hidden = true;
    }

    headMain.appendChild(titleRow);
    headMain.appendChild(this.subtitleEl);

    this.closeBtn = document.createElement("button");
    this.closeBtn.type = "button";
    this.closeBtn.className = "lg-sheet-close";
    this.closeBtn.setAttribute("aria-label", "Close sheet");
    this.closeBtn.innerHTML =
      '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    this.closeBtn.hidden = this.opts.showCloseButton === false;

    this.headerEl.appendChild(headMain);
    this.headerEl.appendChild(this.closeBtn);

    // Body
    this.bodyEl = document.createElement("div");
    this.bodyEl.className = "lg-sheet-body";
    this._renderSlot(this.bodyEl, this.opts.content);

    // Footer
    this.footerEl = document.createElement("div");
    this.footerEl.className = "lg-sheet-footer";
    this._renderSlot(this.footerEl, this.opts.footer);
    this.footerEl.hidden = !this.opts.footer;

    this.sheetEl.appendChild(this.handleZoneEl);
    this.sheetEl.appendChild(this.headerEl);
    this.sheetEl.appendChild(this.bodyEl);
    this.sheetEl.appendChild(this.footerEl);

    this.el.appendChild(this.scrimEl);
    this.el.appendChild(this.sheetEl);

    this._applyVisualOptions();
    this.container.appendChild(this.el);

    this.surface = new LiquidGlassCard(this.sheetEl, this._toCardOptions());

    this.scrimEl.addEventListener("click", this._onScrimClick);
    this.closeBtn.addEventListener("click", this._onCloseClick);
    this.handleZoneEl.addEventListener("pointerdown", this._onDragStart);
    this.headerEl.addEventListener("pointerdown", this._onDragStart);
    document.addEventListener("keydown", this._onKeyDown);

    if (this.opts.open) {
      this._open = true;
      this._applyImmediateState(true, this.snapPoints[this._snapIndex]);
    } else {
      this._applyImmediateState(false, 0);
    }
  }

  private _renderSlot(target: HTMLElement, content?: string | HTMLElement): void {
    target.innerHTML = "";
    if (!content) return;
    if (typeof content === "string") {
      target.innerHTML = content;
    } else {
      target.appendChild(content);
    }
  }

  private _toCardOptions(): CardOptions {
    return {
      borderRadius: this.opts.borderRadius ?? 26,
      maxTilt: this.opts.maxTilt ?? 0,
      magneticPull: this.opts.magneticPull ?? 0,
      glassThickness: this.opts.glassThickness ?? 84,
      bezelWidth: this.opts.bezelWidth ?? 18,
      refractiveIndex: this.opts.refractiveIndex ?? 1.54,
      refractionScale: this.opts.refractionScale ?? 1.0,
      specularAlpha: this.opts.specularAlpha ?? 0.46,
      aberration: this.opts.aberration ?? 0.14,
      hoverGlow: this.opts.hoverGlow ?? 0.2,
      caustics: this.opts.caustics ?? 0.22,
      backdrop: {
        blur: this.opts.backdrop?.blur ?? 18,
        saturation: this.opts.backdrop?.saturation ?? 1.55,
        brightness: this.opts.backdrop?.brightness ?? 0.96,
        grain: this.opts.backdrop?.grain ?? 0,
      },
    };
  }

  private _applyVisualOptions(): void {
    const s = this.sheetEl.style;
    const radius = Math.max(8, this.opts.borderRadius ?? 26);
    s.borderTopLeftRadius = `${radius}px`;
    s.borderTopRightRadius = `${radius}px`;
    s.borderBottomLeftRadius = "0px";
    s.borderBottomRightRadius = "0px";
    s.maxWidth = this.opts.maxWidth ? `${this.opts.maxWidth}px` : "560px";
    s.setProperty("--lg-sheet-accent", this.opts.accentColor ?? "#818cf8");
    this.scrimEl.style.setProperty(
      "--lg-sheet-scrim",
      String(Math.max(0, Math.min(0.85, this.opts.scrimOpacity ?? 0.48)))
    );

    if (this.opts.glassThickness !== undefined) {
      s.setProperty("--lg-glass-thickness", String(this.opts.glassThickness));
    }
    if (this.opts.bezelWidth !== undefined) {
      s.setProperty("--lg-bezel-width", String(this.opts.bezelWidth));
    }
    if (this.opts.refractiveIndex !== undefined) {
      s.setProperty("--lg-refractive-index", String(this.opts.refractiveIndex));
    }
    if (this.opts.refractionScale !== undefined) {
      s.setProperty("--lg-refraction-scale", String(this.opts.refractionScale));
    }
    if (this.opts.specularAlpha !== undefined) {
      s.setProperty("--lg-specular-alpha", String(this.opts.specularAlpha));
    }
    if (this.opts.aberration !== undefined) {
      s.setProperty("--lg-aberration", String(this.opts.aberration));
    }
    if (this.opts.hoverGlow !== undefined) {
      s.setProperty("--lg-hover-glow", String(this.opts.hoverGlow));
    }
    if (this.opts.caustics !== undefined) {
      s.setProperty("--lg-caustics", String(this.opts.caustics));
    }
    if (this.opts.backdrop?.blur !== undefined) {
      s.setProperty("--lg-blur", String(this.opts.backdrop.blur));
    }
    if (this.opts.backdrop?.saturation !== undefined) {
      s.setProperty("--lg-saturation", String(this.opts.backdrop.saturation));
    }
    if (this.opts.backdrop?.brightness !== undefined) {
      s.setProperty("--lg-brightness", String(this.opts.backdrop.brightness));
    }
  }

  private _getHostHeight(): number {
    if (this.opts.placement === "contained") {
      const h = this.el.clientHeight || this.container.clientHeight;
      return h > 100 ? h : 460;
    }
    return window.innerHeight || 720;
  }

  private _setRatioFrame(ratio: number, scrimProgress?: number): void {
    this._currentRatio = Math.max(0, Math.min(0.98, ratio));
    const hostH = this._getHostHeight();
    const maxSnap = this.snapPoints[this.snapPoints.length - 1] ?? 0.84;
    const panelH = Math.max(120, Math.round(hostH * maxSnap));
    const visiblePx = Math.round(hostH * this._currentRatio);
    const translateY = Math.max(0, panelH - visiblePx);

    this.sheetEl.style.height = `${panelH}px`;
    this.sheetEl.style.transform = `translate3d(-50%, ${translateY}px, 0)`;

    const baseScrim =
      scrimProgress !== undefined
        ? scrimProgress
        : Math.min(1, this._currentRatio / Math.max(0.2, this.snapPoints[0]));
    this.scrimEl.style.opacity = Math.max(0, Math.min(1, baseScrim)).toFixed(3);
  }

  private _clearPendingAnim(): void {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this._safetyTimer !== null) {
      clearTimeout(this._safetyTimer);
      this._safetyTimer = null;
    }
  }

  private _applyImmediateState(open: boolean, targetRatio: number): void {
    this._clearPendingAnim();
    this.el.classList.toggle("is-open", open);
    this.el.setAttribute("data-lg-open", open ? "true" : "false");
    this.el.setAttribute("aria-hidden", open ? "false" : "true");
    if (open) {
      this._setRatioFrame(targetRatio, 1);
      this.surface.refreshLiveVars();
    } else {
      this._setRatioFrame(0, 0);
    }
  }

  private _animateToRatio(
    targetRatio: number,
    opening: boolean,
    onDone?: () => void
  ): void {
    const startRatio = this._currentRatio;
    const startScrim = parseFloat(this.scrimEl.style.opacity) || (this._open ? 1 : 0);
    const endScrim = targetRatio > 0 ? 1 : 0;

    if (isReducedMotionActive() || Math.abs(targetRatio - startRatio) < 0.002) {
      this._setRatioFrame(targetRatio, endScrim);
      this.surface.refreshLiveVars();
      onDone?.();
      return;
    }

    this._clearPendingAnim();
    const spec = opening
      ? resolveSpringPreset(this.opts.springPreset, "sheet")
      : SPRING_PRESETS.crisp;
    const duration = Math.max(180, opening ? spec.durationMs : Math.round(spec.durationMs * 1.15));
    const startTs = performance.now();
    let done = false;

    const finish = () => {
      if (done || this._destroyed) return;
      done = true;
      this._clearPendingAnim();
      this._setRatioFrame(targetRatio, endScrim);
      this.surface.refreshLiveVars();
      onDone?.();
    };

    const tick = (now: number) => {
      if (done || this._destroyed) return;
      const t = Math.min(1, (now - startTs) / duration);
      const p = sampleDampedSpring(t, spec.dampingRatio, spec.naturalFreq);
      const scrimP = Math.max(0, Math.min(1, sampleDampedSpring(t, 0.94, 11.2)));
      const nextRatio = Math.max(0, Math.min(0.96, startRatio + (targetRatio - startRatio) * p));
      const nextScrim = startScrim + (endScrim - startScrim) * scrimP;
      this._setRatioFrame(nextRatio, nextScrim);
      if (t >= 1) {
        finish();
      } else {
        this._rafId = requestAnimationFrame(tick);
      }
    };

    this._rafId = requestAnimationFrame(tick);
    this._safetyTimer = window.setTimeout(finish, duration + 90);
  }

  private _onScrimClick = (): void => {
    if (this._open && this.opts.closeOnBackdrop !== false) {
      this.close();
    }
  };

  private _onCloseClick = (): void => {
    this.close();
  };

  private _onKeyDown = (e: KeyboardEvent): void => {
    if (
      e.key === "Escape" &&
      this._open &&
      this.opts.closeOnEscape !== false
    ) {
      e.stopPropagation();
      this.close();
    }
  };

  private _onDragStart = (e: PointerEvent): void => {
    if (!this._open || this.opts.draggable === false || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button")) return;

    this._clearPendingAnim();
    this._dragging = true;
    this._dragPointerId = e.pointerId;
    this._dragStartY = e.clientY;
    this._dragStartRatio = this._currentRatio;
    this._lastDragY = e.clientY;
    this._lastDragTs = performance.now();
    this._dragVelocity = 0;
    this.sheetEl.classList.add("is-dragging");

    window.addEventListener("pointermove", this._onDragMove);
    window.addEventListener("pointerup", this._onDragEnd);
    window.addEventListener("pointercancel", this._onDragEnd);
  };

  private _onDragMove = (e: PointerEvent): void => {
    if (!this._dragging || e.pointerId !== this._dragPointerId) return;
    const now = performance.now();
    const dyFromStart = e.clientY - this._dragStartY;
    const hostH = Math.max(200, this._getHostHeight());
    const maxSnap = this.snapPoints[this.snapPoints.length - 1] ?? 0.84;

    // Gentle rubber-band damping when dragging above the tallest snap point
    const rawRatio = this._dragStartRatio - dyFromStart / hostH;
    const nextRatio =
      rawRatio > maxSnap
        ? maxSnap + (rawRatio - maxSnap) * 0.28
        : Math.max(0.02, rawRatio);

    const dt = Math.max(4, now - this._lastDragTs);
    const instantV = (e.clientY - this._lastDragY) / dt;
    this._dragVelocity = this._dragVelocity * 0.45 + instantV * 0.55;
    this._lastDragY = e.clientY;
    this._lastDragTs = now;

    this._setRatioFrame(nextRatio);
  };

  private _onDragEnd = (e: PointerEvent): void => {
    if (!this._dragging || e.pointerId !== this._dragPointerId) return;
    this._dragging = false;
    this._dragPointerId = null;
    this.sheetEl.classList.remove("is-dragging");
    window.removeEventListener("pointermove", this._onDragMove);
    window.removeEventListener("pointerup", this._onDragEnd);
    window.removeEventListener("pointercancel", this._onDragEnd);

    const decision = computeSheetSnapTarget(
      this._currentRatio,
      this._dragVelocity,
      this.snapPoints
    );
    if (decision.action === "dismiss") {
      this.close();
    } else {
      this.setSnapIndex(decision.index);
    }
  };

  open(snapIndex?: number): void {
    if (this._destroyed) return;
    if (snapIndex !== undefined) {
      this._snapIndex = Math.max(0, Math.min(this.snapPoints.length - 1, snapIndex));
    }
    const targetRatio = this.snapPoints[this._snapIndex];
    const wasOpen = this._open;
    if (!wasOpen) {
      this._previousFocus =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    this._open = true;
    this.el.classList.add("is-open");
    this.el.setAttribute("data-lg-open", "true");
    this.el.setAttribute("aria-hidden", "false");
    this._animateToRatio(targetRatio, true, () => {
      if (this._open && this.opts.showCloseButton !== false) {
        // Keep focus moving gently inside dialog when opened as modal overlay
        if (this.opts.placement === "fixed") {
          this.closeBtn.focus({ preventScroll: true });
        }
      }
    });
    if (!wasOpen) {
      this.opts.onOpenChange?.(true);
    }
    this.opts.onSnapChange?.(this._snapIndex, targetRatio);
  }

  close(): void {
    if (this._destroyed || !this._open) return;
    this._open = false;
    this._animateToRatio(0, false, () => {
      if (!this._open) {
        this.el.classList.remove("is-open");
        this.el.setAttribute("data-lg-open", "false");
        this.el.setAttribute("aria-hidden", "true");
        this._previousFocus?.focus?.({ preventScroll: true });
        this._previousFocus = null;
      }
    });
    this.opts.onOpenChange?.(false);
  }

  toggle(): void {
    if (this._open) this.close();
    else this.open();
  }

  isOpen(): boolean {
    return this._open;
  }

  setSnapIndex(index: number): void {
    if (this._destroyed) return;
    const clamped = Math.max(0, Math.min(this.snapPoints.length - 1, index));
    this._snapIndex = clamped;
    const targetRatio = this.snapPoints[clamped];
    if (this._open) {
      this._animateToRatio(targetRatio, true);
    }
    this.opts.onSnapChange?.(clamped, targetRatio);
  }

  getSnapIndex(): number {
    return this._snapIndex;
  }

  setContent(content: string | HTMLElement): void {
    this.opts.content = content;
    this._renderSlot(this.bodyEl, content);
  }

  setFooter(footer?: string | HTMLElement): void {
    this.opts.footer = footer;
    this._renderSlot(this.footerEl, footer);
    this.footerEl.hidden = !footer;
  }

  updateOptions(next: Partial<BottomSheetOptions>): void {
    if (this._destroyed) return;
    const prevOpen = this._open;
    this.opts = {
      ...this.opts,
      ...next,
      backdrop: next.backdrop
        ? { ...this.opts.backdrop, ...next.backdrop }
        : this.optionsBackdrop(),
    };
    if (next.snapPoints) {
      this.snapPoints = normalizeSnapPoints(next.snapPoints);
      this._snapIndex = Math.min(this._snapIndex, this.snapPoints.length - 1);
    }
    if (next.placement) {
      this.el.classList.remove("is-fixed", "is-contained");
      this.el.classList.add(`is-${next.placement}`);
    }
    if (next.title !== undefined) this.titleEl.textContent = next.title;
    if (next.subtitle !== undefined) {
      this.subtitleEl.textContent = next.subtitle;
      this.subtitleEl.hidden = !next.subtitle;
    }
    if (next.badge !== undefined) {
      this.badgeEl.textContent = next.badge;
      this.badgeEl.hidden = !next.badge;
    }
    if (next.showHandle !== undefined) this.handleZoneEl.hidden = !next.showHandle;
    if (next.showCloseButton !== undefined) this.closeBtn.hidden = !next.showCloseButton;
    if (next.content !== undefined) this._renderSlot(this.bodyEl, next.content);
    if (next.footer !== undefined) {
      this._renderSlot(this.footerEl, next.footer);
      this.footerEl.hidden = !next.footer;
    }
    this._applyVisualOptions();
    this.surface.updateOptions(this._toCardOptions());
    if (this._open && next.snapPoints) {
      this._setRatioFrame(this.snapPoints[this._snapIndex], 1);
    }
    if (next.open !== undefined && next.open !== prevOpen) {
      if (next.open) this.open();
      else this.close();
    }
  }

  private optionsBackdrop() {
    return this.opts.backdrop;
  }

  getElement(): HTMLDivElement {
    return this.el;
  }

  getSurface(): LiquidGlassCard {
    return this.surface;
  }

  destroy(): void {
    if (this._destroyed) return;
    this._destroyed = true;
    this._clearPendingAnim();
    this.scrimEl.removeEventListener("click", this._onScrimClick);
    this.closeBtn.removeEventListener("click", this._onCloseClick);
    this.handleZoneEl.removeEventListener("pointerdown", this._onDragStart);
    this.headerEl.removeEventListener("pointerdown", this._onDragStart);
    document.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("pointermove", this._onDragMove);
    window.removeEventListener("pointerup", this._onDragEnd);
    window.removeEventListener("pointercancel", this._onDragEnd);
    this.surface.destroy();
    this.el.remove();
  }
}
