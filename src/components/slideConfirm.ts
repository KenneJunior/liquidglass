/**
 * LiquidGlassSlideConfirm
 *
 * Slide-to-confirm capsule inspired by iOS "Slide to turn off alarm".
 * At rest, the draggable button renders in a crisp solid primary color
 * (white by default, or any chosen `thumbColor`). As soon as the user clicks
 * or drags the button, the crystal-clear Snell-refractive Liquid Glass effect
 * activates on the puck with velocity stretch, rubber-band resistance, and
 * threshold magnetic lock (>= 0.84).
 */

import type {
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
  SlideConfirmOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync, releaseFilterResult } from "./filters.ts";
import {
  SLIDE_CONFIRM_LIQUID_SPRINGS,
  computeSlideConfirmProgress,
  isLightCssColor,
  shouldConfirmSlide,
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

const DEFAULT_ALARM_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/></svg>';

const DEFAULT_CHECK_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>';

interface InternalSlideConfirmConfig {
  label: string;
  alarmTime: string;
  confirmedLabel: string;
  thumbIcon: string;
  confirmedIcon: string;
  width: number;
  height: number;
  threshold: number;
  confirmed: boolean;
  accentColor: string;
  thumbColor: string;
  confirmColor: string;
  refractiveIndex: number;
  glassThickness: number;
  bezelWidth: number;
  refractionScale: number;
  specularAlpha: number;
  aberration: number;
  ariaLabel: string;
  onProgress: (progress: number) => void;
  onConfirm: () => void;
  onReset: () => void;
}

export class LiquidGlassSlideConfirm {
  private readonly cfg: InternalSlideConfirmConfig;
  private confirmed: boolean;
  private dragging = false;
  private pointerId: number | null = null;
  private dragStartX = 0;
  private dragStartProgress = 0;
  private currentProgress = 0;
  private lastSampleX = 0;
  private lastSampleTime = 0;
  private isDestroyed = false;

  private spPos: Spring;
  private spSquish: Spring;
  private spStretch: Spring;
  private spRefr: Spring;
  private spGlow: Spring;
  private spGlass: Spring;

  private wrapperEl!: HTMLElement;
  private headerEl: HTMLElement | null = null;
  private trackEl!: HTMLElement;
  private wakeEl!: HTMLElement;
  private hintTextEl!: HTMLElement;
  private confirmedTextEl!: HTMLElement;
  private thumbEl!: HTMLElement;
  private thumbSolidEl!: HTMLElement;
  private thumbLensEl!: HTMLElement;
  private thumbRimEl!: HTMLElement;
  private thumbIconEl!: HTMLElement;
  private resetBtnEl!: HTMLButtonElement;

  private filter?: FilterCacheResult;
  private filterRef = "";
  private filterBuildToken = 0;
  private rafId: number | null = null;
  private lastFrameTime = 0;

  private static _useBackdrop: boolean | null = null;
  private static get useBackdrop(): boolean {
    if (this._useBackdrop === null) {
      this._useBackdrop = supportsSvgBackdropFilter();
    }
    return this._useBackdrop;
  }

  private static _injectStyles(): void {
    if (document.getElementById("lg-slide-confirm-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-slide-confirm-styles";
    style.textContent = `
      @keyframes lg-slide-shimmer {
        0% { background-position: 120% 0; }
        100% { background-position: -120% 0; }
      }
      .lg-slide-wrap {
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
      }
      .lg-slide-alarm-meta {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 12.5px;
        font-weight: 600;
        color: rgba(255, 255, 255, 0.86);
        font-variant-numeric: tabular-nums;
        letter-spacing: 0.02em;
      }
      .lg-slide-track {
        position: relative;
        display: flex;
        align-items: center;
        touch-action: none;
        cursor: grab;
        box-sizing: border-box;
      }
      .lg-slide-track:active {
        cursor: grabbing;
      }
      .lg-slide-track:focus-visible,
      .lg-slide-reset-btn:focus-visible {
        outline: 2px solid #818cf8;
        outline-offset: 3px;
        box-shadow: 0 0 0 4px rgba(255, 255, 255, 0.72), 0 10px 26px rgba(15, 23, 42, 0.25);
      }
      .lg-slide-shimmer {
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        font-weight: 600;
        font-size: 14px;
        letter-spacing: 0.015em;
        background: linear-gradient(
          90deg,
          rgba(255, 255, 255, 0.42) 0%,
          rgba(255, 255, 255, 0.42) 34%,
          rgba(255, 255, 255, 0.98) 50%,
          rgba(255, 255, 255, 0.42) 66%,
          rgba(255, 255, 255, 0.42) 100%
        );
        background-size: 240% 100%;
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
        animation: lg-slide-shimmer 2.8s linear infinite;
        pointer-events: none;
      }
      .lg-slide-thumb svg,
      .lg-slide-reset-btn svg {
        width: 1em;
        height: 1em;
        display: block;
      }
      .lg-slide-reset-btn {
        appearance: none;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(255, 255, 255, 0.1);
        color: rgba(255, 255, 255, 0.88);
        font: 600 11.5px/1 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        padding: 6px 12px;
        border-radius: 999px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        transition: opacity 0.2s ease, transform 0.22s cubic-bezier(0.22, 1.32, 0.36, 1), background-color 0.16s ease;
      }
      .lg-slide-reset-btn:hover {
        background: rgba(255, 255, 255, 0.2);
        transform: translateY(-1px);
      }
      .lg-slide-reset-btn[hidden] {
        display: none;
      }
      body[data-stage-backdrop="light"] .lg-slide-alarm-meta {
        color: rgba(15, 23, 42, 0.82);
      }
      body[data-stage-backdrop="light"] .lg-slide-track {
        background: linear-gradient(180deg, rgba(15, 23, 42, 0.14) 0%, rgba(15, 23, 42, 0.22) 100%) !important;
        border-color: rgba(15, 23, 42, 0.18) !important;
        box-shadow: inset 0 2px 8px rgba(15, 23, 42, 0.16), 0 12px 28px rgba(15, 23, 42, 0.12) !important;
      }
      body[data-stage-backdrop="light"] .lg-slide-shimmer {
        background: linear-gradient(
          90deg,
          rgba(15, 23, 42, 0.48) 0%,
          rgba(15, 23, 42, 0.48) 34%,
          rgba(15, 23, 42, 0.96) 50%,
          rgba(15, 23, 42, 0.48) 66%,
          rgba(15, 23, 42, 0.48) 100%
        );
        background-size: 240% 100%;
        -webkit-background-clip: text;
        background-clip: text;
      }
      body[data-stage-backdrop="light"] .lg-slide-reset-btn {
        border-color: rgba(15, 23, 42, 0.18);
        background: rgba(15, 23, 42, 0.08);
        color: #0f172a;
      }
      body[data-stage-backdrop="light"] .lg-slide-reset-btn:hover {
        background: rgba(15, 23, 42, 0.15);
      }
      @media (prefers-reduced-motion: reduce) {
        .lg-slide-shimmer {
          animation: none;
          background: none;
          color: rgba(255, 255, 255, 0.88);
        }
        body[data-stage-backdrop="light"] .lg-slide-shimmer {
          color: rgba(15, 23, 42, 0.88);
        }
        .lg-slide-reset-btn {
          transition-duration: 0.01ms !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  constructor(
    private readonly container: HTMLElement,
    options: SlideConfirmOptions = {}
  ) {
    this.cfg = {
      label: options.label ?? "Slide to turn off alarm",
      alarmTime: options.alarmTime ?? "07:00 AM",
      confirmedLabel: options.confirmedLabel ?? "Alarm Turned Off",
      thumbIcon: options.thumbIcon ?? DEFAULT_ALARM_ICON,
      confirmedIcon: options.confirmedIcon ?? DEFAULT_CHECK_ICON,
      width: Math.max(220, Math.min(540, options.width ?? 336)),
      height: Math.max(48, Math.min(88, options.height ?? 64)),
      threshold: Math.max(0.6, Math.min(0.96, options.threshold ?? 0.84)),
      confirmed: options.confirmed ?? false,
      accentColor: options.accentColor ?? "#f97316",
      thumbColor: options.thumbColor ?? "#ffffff",
      confirmColor: options.confirmColor ?? "#34d399",
      refractiveIndex: options.refractiveIndex ?? 1.72,
      glassThickness: options.glassThickness ?? 88,
      bezelWidth: options.bezelWidth ?? 22,
      refractionScale: options.refractionScale ?? 1.45,
      specularAlpha: options.specularAlpha ?? 0.65,
      aberration: options.aberration ?? 0.45,
      ariaLabel: options.ariaLabel ?? options.label ?? "Slide to confirm",
      onProgress: options.onProgress ?? (() => {}),
      onConfirm: options.onConfirm ?? (() => {}),
      onReset: options.onReset ?? (() => {}),
    };

    this.confirmed = this.cfg.confirmed;
    this.currentProgress = this.confirmed ? 1 : 0;

    this.spPos = new Spring(
      this.currentProgress,
      ...SLIDE_CONFIRM_LIQUID_SPRINGS.pos
    );
    this.spSquish = new Spring(0, ...SLIDE_CONFIRM_LIQUID_SPRINGS.squish);
    this.spStretch = new Spring(0, ...SLIDE_CONFIRM_LIQUID_SPRINGS.stretch);
    this.spRefr = new Spring(0.95, ...SLIDE_CONFIRM_LIQUID_SPRINGS.refr);
    this.spGlow = new Spring(
      this.confirmed ? 1 : 0,
      ...SLIDE_CONFIRM_LIQUID_SPRINGS.glow
    );
    // 0 = solid primary color at rest; 1 = active Liquid Glass while clicked/dragged
    this.spGlass = new Spring(0, 380, 24);

    LiquidGlassSlideConfirm._injectStyles();
    this._buildDOM();
    this._bindEvents();
    this._renderState(this.currentProgress, 0, 0, this.confirmed ? 1 : 0, 0);
    this._buildThumbFilter();
  }

  private get _padding(): number {
    return 5;
  }

  private get _thumbSize(): number {
    return this.cfg.height - this._padding * 2;
  }

  private get _usableSpan(): number {
    return Math.max(1, this.cfg.width - this._padding * 2 - this._thumbSize);
  }

  private _buildDOM(): void {
    css(this.container, {
      position: "relative",
      display: "inline-flex",
      flexDirection: "column",
      alignItems: "center",
      maxWidth: "100%",
    });
    this.container.innerHTML = "";

    const wrap = document.createElement("div");
    wrap.className = "lg-slide-wrap";

    if (this.cfg.alarmTime) {
      const meta = document.createElement("div");
      meta.className = "lg-slide-alarm-meta";
      meta.textContent = `${this.cfg.alarmTime} · Morning Alarm`;
      wrap.appendChild(meta);
      this.headerEl = meta;
    }

    const { width, height, accentColor, thumbColor } = this.cfg;
    const track = document.createElement("div");
    track.className = "lg-slide-track";
    track.tabIndex = 0;
    track.setAttribute("role", "slider");
    track.setAttribute("aria-label", this.cfg.ariaLabel);
    track.setAttribute("aria-valuemin", "0");
    track.setAttribute("aria-valuemax", "100");
    track.setAttribute("aria-valuenow", String(this.confirmed ? 100 : 0));
    css(track, {
      width: `${width}px`,
      maxWidth: "100%",
      height: `${height}px`,
      padding: `${this._padding}px`,
      borderRadius: `${height / 2}px`,
      background:
        "linear-gradient(180deg, rgba(16, 18, 32, 0.56) 0%, rgba(10, 12, 24, 0.68) 100%)",
      border: "1px solid rgba(255, 255, 255, 0.16)",
      boxShadow:
        "inset 0 2px 10px rgba(0, 0, 0, 0.42), 0 14px 32px rgba(0, 0, 0, 0.28)",
      overflow: "hidden",
    });

    // Expanding color wake trailing behind puck
    const wake = document.createElement("div");
    wake.setAttribute("aria-hidden", "true");
    css(wake, {
      position: "absolute",
      left: "0",
      top: "0",
      bottom: "0",
      width: "0px",
      borderRadius: `${height / 2}px`,
      background: `linear-gradient(90deg, color-mix(in srgb, ${accentColor} 32%, transparent) 0%, color-mix(in srgb, ${accentColor} 58%, rgba(255,255,255,0.22)) 100%)`,
      pointerEvents: "none",
      zIndex: "0",
    });

    // Hint text with animated shimmer sweep
    const hintText = document.createElement("span");
    hintText.className = "lg-slide-shimmer";
    hintText.textContent = this.cfg.label;
    css(hintText, {
      position: "absolute",
      left: `${this._thumbSize + 14}px`,
      right: "20px",
      textAlign: "center",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
      zIndex: "1",
    });

    // Confirmed text centered cleanly inside locked state
    const confirmedText = document.createElement("span");
    confirmedText.textContent = this.cfg.confirmedLabel;
    css(confirmedText, {
      position: "absolute",
      left: "20px",
      right: `${this._thumbSize + 14}px`,
      textAlign: "center",
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      fontWeight: "600",
      fontSize: "14px",
      color: "#ECFDF5",
      textShadow: "0 1px 6px rgba(0,0,0,0.3)",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
      pointerEvents: "none",
      opacity: "0",
      zIndex: "1",
    });

    // Draggable thumb puck: solid primary fill at rest -> refractive Liquid Glass when clicked/dragged
    const thumbSize = this._thumbSize;
    const thumb = document.createElement("div");
    thumb.className = "lg-slide-thumb";
    css(thumb, {
      position: "relative",
      width: `${thumbSize}px`,
      height: `${thumbSize}px`,
      borderRadius: `${thumbSize / 2}px`,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: "0",
      zIndex: "3",
      overflow: "hidden",
      isolation: "isolate",
      boxShadow:
        "0 8px 22px rgba(0, 0, 0, 0.34), inset 0 1.5px 0 rgba(255, 255, 255, 0.65)",
      willChange: "transform, box-shadow",
    });

    // Layer 1: Solid primary color fill (visible at rest; fades down as glass activates)
    const thumbSolid = document.createElement("div");
    thumbSolid.setAttribute("aria-hidden", "true");
    css(thumbSolid, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "1",
      background: thumbColor,
      opacity: "1",
    });

    // Layer 2: Refractive Liquid Glass lens (activated only when clicked/dragged)
    const thumbLens = document.createElement("div");
    thumbLens.setAttribute("aria-hidden", "true");
    css(thumbLens, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "2",
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.06) 55%, rgba(255,255,255,0.12) 100%)",
      opacity: "0",
    });

    // Layer 3: Specular glass bezel rim (visible when glass is active)
    const thumbRim = document.createElement("div");
    thumbRim.setAttribute("aria-hidden", "true");
    css(thumbRim, {
      position: "absolute",
      inset: "0",
      borderRadius: "inherit",
      pointerEvents: "none",
      zIndex: "3",
      border: "1px solid rgba(255, 255, 255, 0.55)",
      boxShadow:
        "inset 0 1.5px 0 rgba(255, 255, 255, 0.65), inset 0 -1px 0 rgba(255, 255, 255, 0.2)",
      opacity: "0",
    });

    const restIconColor = isLightCssColor(thumbColor) ? "#0F172A" : "#FFFFFF";
    const thumbIcon = document.createElement("span");
    thumbIcon.innerHTML = this.confirmed
      ? this.cfg.confirmedIcon
      : this.cfg.thumbIcon;
    css(thumbIcon, {
      position: "relative",
      zIndex: "4",
      fontSize: "19px",
      color: restIconColor,
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      pointerEvents: "none",
      transition: "color 0.16s ease, filter 0.16s ease",
    });

    thumb.append(thumbSolid, thumbLens, thumbRim, thumbIcon);
    track.append(wake, hintText, confirmedText, thumb);

    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "lg-slide-reset-btn";
    resetBtn.innerHTML =
      '<i class="fa-solid fa-rotate-left"></i><span>Reset Alarm</span>';
    resetBtn.hidden = !this.confirmed;

    wrap.append(track, resetBtn);
    this.container.appendChild(wrap);

    this.wrapperEl = wrap;
    this.trackEl = track;
    this.wakeEl = wake;
    this.hintTextEl = hintText;
    this.confirmedTextEl = confirmedText;
    this.thumbEl = thumb;
    this.thumbSolidEl = thumbSolid;
    this.thumbLensEl = thumbLens;
    this.thumbRimEl = thumbRim;
    this.thumbIconEl = thumbIcon;
    this.resetBtnEl = resetBtn;
  }

  private async _buildThumbFilter(): Promise<void> {
    const token = ++this.filterBuildToken;
    const S = this._thumbSize;

    const opts: ResolvedSurfaceFilterOptions = {
      shape: "circle",
      domeCurvature: 2.25,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: Math.min(this.cfg.bezelWidth, Math.floor(S * 0.45)),
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      specularAlpha: this.cfg.specularAlpha,
      backdrop: { blur: 0.5, saturation: 1.8, brightness: 1.08 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration,
      magneticPull: 0,
    };

    const fakeEl = document.createElement("div");
    fakeEl.style.borderRadius = `${S / 2}px`;
    Object.defineProperty(fakeEl, "getBoundingClientRect", {
      value: () => ({
        width: S,
        height: S,
        top: 0,
        left: 0,
        right: S,
        bottom: S,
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

    const prevSvg = this.thumbEl.querySelector("svg[data-lg-filter]");
    if (prevSvg) prevSvg.replaceWith(result.svg);
    else this.thumbEl.appendChild(result.svg);
    result.svg.setAttribute("data-lg-filter", "1");

    this.filterRef = LiquidGlassSlideConfirm.useBackdrop
      ? `url(#${result.id})`
      : "blur(10px) saturate(175%) brightness(1.08)";

    this._kick();
  }

  private _bindEvents(): void {
    this.trackEl.addEventListener("pointerdown", (e: PointerEvent) => {
      if (e.button !== 0 || this.confirmed) return;
      this.dragging = true;
      this.pointerId = e.pointerId;
      try {
        this.trackEl.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic environments
      }
      const rect = this.trackEl.getBoundingClientRect();
      const clickOffset =
        e.clientX - rect.left - this._padding - this._thumbSize / 2;
      const thumbCurrentX = this.spPos.getValue() * this._usableSpan;
      const grabbedThumb =
        Math.abs(clickOffset - thumbCurrentX) <= this._thumbSize * 0.65;
      this.dragStartX = e.clientX;
      this.dragStartProgress = grabbedThumb
        ? this.spPos.getValue()
        : computeSlideConfirmProgress(clickOffset, this._usableSpan);
      this.lastSampleX = e.clientX;
      this.lastSampleTime = performance.now();

      this.spPos.setTarget(this.dragStartProgress);
      this.spSquish.setTarget(1);
      this.spRefr.setTarget(1.32);
      // Activate Liquid Glass effect on click/drag!
      this.spGlass.setTarget(1);
      this._kick();
    });

    this.trackEl.addEventListener("pointermove", (e: PointerEvent) => {
      if (!this.dragging || e.pointerId !== this.pointerId) return;
      const now = performance.now();
      const dt = Math.max(8, now - this.lastSampleTime);
      const vx = (e.clientX - this.lastSampleX) / dt;
      this.lastSampleX = e.clientX;
      this.lastSampleTime = now;

      const deltaPx = e.clientX - this.dragStartX;
      const basePx = this.dragStartProgress * this._usableSpan;
      const next = computeSlideConfirmProgress(
        basePx + deltaPx,
        this._usableSpan
      );
      this.currentProgress = Math.max(0, Math.min(1, next));

      this.spPos.setTarget(next);
      this.spStretch.setTarget(Math.max(-0.22, Math.min(0.22, vx * 0.14)));
      this.spGlow.setTarget(this.currentProgress * 0.85);
      this.spGlass.setTarget(1);
      this.cfg.onProgress(this.currentProgress);
      this._kick();
    });

    const endDrag = (e: PointerEvent) => {
      if (!this.dragging || e.pointerId !== this.pointerId) return;
      this.dragging = false;
      this.pointerId = null;
      this.spSquish.setTarget(0);
      this.spStretch.setTarget(0);
      // Return to solid primary color button when released
      this.spGlass.setTarget(0);

      if (shouldConfirmSlide(this.currentProgress, this.cfg.threshold)) {
        this._commitConfirm();
      } else {
        this.currentProgress = 0;
        this.spPos.setTarget(0);
        this.spGlow.setTarget(0);
        this.spRefr.setTarget(0.95);
        this.cfg.onProgress(0);
      }
      this._kick();
    };

    this.trackEl.addEventListener("pointerup", endDrag);
    this.trackEl.addEventListener("pointercancel", endDrag);

    this.trackEl.addEventListener("keydown", (e: KeyboardEvent) => {
      if (this.confirmed) {
        if (e.key === "Home" || e.key === "Backspace" || e.key === "Escape") {
          e.preventDefault();
          this.reset();
        }
        return;
      }
      if (e.key === "Enter" || e.key === " " || e.key === "End") {
        e.preventDefault();
        this._commitConfirm();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        const next = Math.min(1, this.currentProgress + 0.18);
        this.currentProgress = next;
        this.spPos.setTarget(next);
        this.spGlow.setTarget(next * 0.85);
        this.spGlass.setValue(0.85);
        this.spGlass.setTarget(0);
        this.cfg.onProgress(next);
        if (shouldConfirmSlide(next, this.cfg.threshold)) {
          this._commitConfirm();
        }
        this._kick();
      } else if (e.key === "ArrowLeft" || e.key === "Home") {
        e.preventDefault();
        this.currentProgress = 0;
        this.spPos.setTarget(0);
        this.spGlow.setTarget(0);
        this.cfg.onProgress(0);
        this._kick();
      }
    });

    this.resetBtnEl.addEventListener("click", () => {
      this.reset();
    });
  }

  private _commitConfirm(notify = true): void {
    const already = this.confirmed;
    this.confirmed = true;
    this.currentProgress = 1;
    this.spPos.setTarget(1);
    this.spGlow.setTarget(1);
    this.spRefr.setTarget(1.38);
    this.spGlass.setTarget(0);
    this.thumbIconEl.innerHTML = this.cfg.confirmedIcon;
    this.resetBtnEl.hidden = false;
    this.trackEl.setAttribute("aria-valuenow", "100");
    this.trackEl.style.cursor = "default";
    if (this.headerEl) {
      this.headerEl.textContent = `${this.cfg.alarmTime} · Alarm Off`;
    }
    this._kick();
    if (notify && !already) {
      this.cfg.onProgress(1);
      this.cfg.onConfirm();
    }
  }

  public reset(notify = true): void {
    const wasConfirmed = this.confirmed;
    this.confirmed = false;
    this.dragging = false;
    this.currentProgress = 0;
    this.spPos.setTarget(0);
    this.spGlow.setTarget(0);
    this.spStretch.setTarget(0);
    this.spRefr.setTarget(0.95);
    this.spGlass.setTarget(0);
    this.thumbIconEl.innerHTML = this.cfg.thumbIcon;
    this.resetBtnEl.hidden = true;
    this.trackEl.setAttribute("aria-valuenow", "0");
    this.trackEl.style.cursor = "grab";
    if (this.headerEl) {
      this.headerEl.textContent = `${this.cfg.alarmTime} · Morning Alarm`;
    }
    this._kick();
    if (notify && wasConfirmed) {
      this.cfg.onReset();
    }
  }

  public isConfirmed(): boolean {
    return this.confirmed;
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

    this.spPos.update(dt);
    this.spSquish.update(dt);
    this.spStretch.update(dt);
    this.spRefr.update(dt);
    this.spGlow.update(dt);
    this.spGlass.update(dt);

    const moving =
      !this.spPos.isSettled() ||
      !this.spSquish.isSettled() ||
      !this.spStretch.isSettled() ||
      !this.spRefr.isSettled() ||
      !this.spGlow.isSettled() ||
      !this.spGlass.isSettled();

    const pos = this.spPos.getValue();
    const squish = this.spSquish.getValue();
    const stretch = this.spStretch.getValue();
    const glow = this.spGlow.getValue();
    const refr = this.spRefr.getValue();
    const glass = this.spGlass.getValue();

    this._renderState(pos, squish, stretch, glow, glass);
    this._applyThumbOptics(refr, stretch);

    if (moving) this._kick();
  }

  private _applyThumbOptics(refr: number, stretch: number): void {
    if (!this.filter) return;
    const effRefr = refr + Math.abs(stretch) * 1.4;
    const { scaleR, scaleG, scaleB } = computeChromaticScales(
      this.filter.maxDisp * this.cfg.refractionScale * effRefr,
      this.filter.maxSafeScale,
      this.cfg.aberration
    );
    if (
      this.filter.isChromatic &&
      this.filter.mapElR &&
      this.filter.mapElG &&
      this.filter.mapElB
    ) {
      this.filter.mapElR.setAttribute("scale", scaleR.toFixed(3));
      this.filter.mapElG.setAttribute("scale", scaleG.toFixed(3));
      this.filter.mapElB.setAttribute("scale", scaleB.toFixed(3));
    } else {
      this.filter.mapElG?.setAttribute("scale", scaleG.toFixed(3));
    }
    this.filter.setSpecularAlpha(
      Math.min(1.15, this.cfg.specularAlpha + Math.abs(stretch) * 0.5)
    );
  }

  private _renderState(
    pos: number,
    squish: number,
    stretch: number,
    glow: number,
    glass: number
  ): void {
    const usable = this._usableSpan;
    const tx = pos * usable;
    const g = Math.max(0, Math.min(1, glass));

    // Slight liquid droplet swell when pressed/dragged
    const pressScale = 1 - squish * 0.045 + g * 0.085;
    const { sx, sy } = computeSquishTransform(pressScale, stretch);

    this.thumbEl.style.transform = `translate3d(${tx.toFixed(
      2
    )}px, 0, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

    // Crossfade solid primary fill -> crystal refractive Liquid Glass on press/drag
    const solidAlpha = 1 - g * 0.88;
    this.thumbSolidEl.style.opacity = solidAlpha.toFixed(3);
    this.thumbLensEl.style.opacity = g.toFixed(3);
    this.thumbRimEl.style.opacity = g.toFixed(3);

    if (this.filterRef) {
      const bf = g > 0.02 ? this.filterRef : "none";
      this.thumbLensEl.style.backdropFilter = bf;
      (this.thumbLensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        bf;
    }

    const restIconColor = isLightCssColor(this.cfg.thumbColor)
      ? "#0F172A"
      : "#FFFFFF";
    this.thumbIconEl.style.color = g > 0.35 ? "#FFFFFF" : restIconColor;
    this.thumbIconEl.style.filter =
      g > 0.35 ? "drop-shadow(0 1px 5px rgba(0, 0, 0, 0.38))" : "none";

    const clamped = Math.max(0, Math.min(1, pos));
    this.trackEl.setAttribute("aria-valuenow", String(Math.round(clamped * 100)));

    // Progress wake expands behind the puck
    const wakeW =
      clamped <= 0.005 ? 0 : this._padding * 2 + this._thumbSize + tx;
    this.wakeEl.style.width = `${Math.min(this.cfg.width, wakeW).toFixed(1)}px`;

    const tint = this.confirmed ? this.cfg.confirmColor : this.cfg.accentColor;
    this.wakeEl.style.background = `linear-gradient(90deg, color-mix(in srgb, ${tint} 26%, transparent) 0%, color-mix(in srgb, ${tint} 54%, rgba(255,255,255,0.2)) 100%)`;

    // Hint label fades gracefully as user slides toward confirmation
    const hintOpacity = this.confirmed ? 0 : Math.max(0, 1 - clamped * 1.45);
    this.hintTextEl.style.opacity = hintOpacity.toFixed(3);
    this.confirmedTextEl.style.opacity = this.confirmed
      ? Math.max(0, (clamped - 0.55) / 0.45).toFixed(3)
      : "0";

    this.thumbEl.style.boxShadow =
      g > 0.2
        ? `0 12px 28px rgba(0, 0, 0, 0.38), 0 0 18px color-mix(in srgb, ${tint} 36%, transparent)`
        : "0 8px 20px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.65)";

    this.trackEl.style.borderColor = this.confirmed
      ? `color-mix(in srgb, ${this.cfg.confirmColor} 65%, rgba(255,255,255,0.24))`
      : `rgba(255, 255, 255, ${(0.16 + glow * 0.16).toFixed(3)})`;
  }

  public updateOptions(partial: Partial<SlideConfirmOptions>): void {
    if (this.isDestroyed) return;

    const prevH = this.cfg.height;
    const prevOptics = `${this.cfg.refractiveIndex}|${this.cfg.glassThickness}|${this.cfg.bezelWidth}|${this.cfg.refractionScale}|${this.cfg.specularAlpha}|${this.cfg.aberration}`;

    if (partial.label !== undefined) this.cfg.label = partial.label;
    if (partial.alarmTime !== undefined) this.cfg.alarmTime = partial.alarmTime;
    if (partial.confirmedLabel !== undefined) {
      this.cfg.confirmedLabel = partial.confirmedLabel;
    }
    if (partial.thumbIcon !== undefined) this.cfg.thumbIcon = partial.thumbIcon;
    if (partial.confirmedIcon !== undefined) {
      this.cfg.confirmedIcon = partial.confirmedIcon;
    }
    if (partial.width !== undefined) {
      this.cfg.width = Math.max(220, Math.min(540, partial.width));
    }
    if (partial.height !== undefined) {
      this.cfg.height = Math.max(48, Math.min(88, partial.height));
    }
    if (partial.threshold !== undefined) {
      this.cfg.threshold = Math.max(0.6, Math.min(0.96, partial.threshold));
    }
    if (partial.accentColor !== undefined) {
      this.cfg.accentColor = partial.accentColor;
    }
    if (partial.thumbColor !== undefined) {
      this.cfg.thumbColor = partial.thumbColor;
    }
    if (partial.confirmColor !== undefined) {
      this.cfg.confirmColor = partial.confirmColor;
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
    if (partial.onProgress !== undefined) {
      this.cfg.onProgress = partial.onProgress;
    }
    if (partial.onConfirm !== undefined) this.cfg.onConfirm = partial.onConfirm;
    if (partial.onReset !== undefined) this.cfg.onReset = partial.onReset;

    if (this.cfg.alarmTime) {
      if (!this.headerEl) {
        const meta = document.createElement("div");
        meta.className = "lg-slide-alarm-meta";
        this.wrapperEl.insertBefore(meta, this.trackEl);
        this.headerEl = meta;
      }
      this.headerEl.textContent = `${this.cfg.alarmTime} · ${this.confirmed ? "Alarm Off" : "Morning Alarm"}`;
    } else if (this.headerEl) {
      this.headerEl.remove();
      this.headerEl = null;
    }

    const { width, height, thumbColor } = this.cfg;
    const thumbSize = this._thumbSize;

    css(this.trackEl, {
      width: `${width}px`,
      height: `${height}px`,
      padding: `${this._padding}px`,
      borderRadius: `${height / 2}px`,
    });
    this.trackEl.setAttribute("aria-label", this.cfg.ariaLabel);
    this.wakeEl.style.borderRadius = `${height / 2}px`;

    this.hintTextEl.textContent = this.cfg.label;
    this.hintTextEl.style.left = `${thumbSize + 14}px`;
    this.confirmedTextEl.textContent = this.cfg.confirmedLabel;
    this.confirmedTextEl.style.right = `${thumbSize + 14}px`;

    css(this.thumbEl, {
      width: `${thumbSize}px`,
      height: `${thumbSize}px`,
      borderRadius: `${thumbSize / 2}px`,
    });
    this.thumbSolidEl.style.background = thumbColor;
    this.thumbIconEl.innerHTML = this.confirmed
      ? this.cfg.confirmedIcon
      : this.cfg.thumbIcon;

    if (partial.confirmed !== undefined && partial.confirmed !== this.confirmed) {
      if (partial.confirmed) this._commitConfirm(false);
      else this.reset(false);
    }

    const nextOptics = `${this.cfg.refractiveIndex}|${this.cfg.glassThickness}|${this.cfg.bezelWidth}|${this.cfg.refractionScale}|${this.cfg.specularAlpha}|${this.cfg.aberration}`;
    if (prevH !== height || prevOptics !== nextOptics) {
      this._buildThumbFilter();
    } else {
      this._applyThumbOptics(this.spRefr.getValue(), this.spStretch.getValue());
    }

    this._renderState(
      this.spPos.getValue(),
      this.spSquish.getValue(),
      this.spStretch.getValue(),
      this.spGlow.getValue(),
      this.spGlass.getValue()
    );
    this._kick();
  }

  public destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    releaseFilterResult(this.filter);
    this.container.innerHTML = "";
  }
}
