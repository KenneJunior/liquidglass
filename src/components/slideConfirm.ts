/**
 * LiquidGlassSlideConfirm
 *
 * Slide-to-confirm refractive glass capsule inspired by iOS/visionOS "Slide to
 * turn off alarm". Drag the crystal-clear Snell-refractive glass puck across the
 * shimmering hint label with continuous velocity stretch, rubber-band resistance,
 * threshold magnetic lock (>= 0.84), semantic confirmed state, and reset support.
 */

import type {
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
  SlideConfirmOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync } from "./filters.ts";
import {
  SLIDE_CONFIRM_LIQUID_SPRINGS,
  computeSlideConfirmProgress,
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

  private wrapperEl!: HTMLElement;
  private headerEl: HTMLElement | null = null;
  private trackEl!: HTMLElement;
  private wakeEl!: HTMLElement;
  private hintTextEl!: HTMLElement;
  private confirmedTextEl!: HTMLElement;
  private thumbEl!: HTMLElement;
  private thumbIconEl!: HTMLElement;
  private resetBtnEl!: HTMLButtonElement;

  private filter?: FilterCacheResult;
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
      .lg-slide-track:focus-visible {
        outline: 2px solid rgba(255, 255, 255, 0.82);
        outline-offset: 4px;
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

    LiquidGlassSlideConfirm._injectStyles();
    this._buildDOM();
    this._bindEvents();
    this._renderState(this.currentProgress, 0, 0, this.confirmed ? 1 : 0);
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

    const { width, height, accentColor } = this.cfg;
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

    // Draggable crystal-clear glass thumb puck (backdropFilter applied directly here — zero Backdrop Root trap)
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
      background:
        "linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.06) 55%, rgba(255,255,255,0.12) 100%)",
      border: "1px solid rgba(255, 255, 255, 0.42)",
      boxShadow:
        "0 8px 22px rgba(0, 0, 0, 0.34), inset 0 1.5px 0 rgba(255, 255, 255, 0.55), inset 0 -1px 0 rgba(255, 255, 255, 0.16)",
      color: "#FFFFFF",
      willChange: "transform",
    });

    const thumbIcon = document.createElement("span");
    thumbIcon.innerHTML = this.confirmed
      ? this.cfg.confirmedIcon
      : this.cfg.thumbIcon;
    css(thumbIcon, {
      fontSize: "19px",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      pointerEvents: "none",
      filter: "drop-shadow(0 1px 4px rgba(0, 0, 0, 0.32))",
    });
    thumb.appendChild(thumbIcon);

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
    this.thumbIconEl = thumbIcon;
    this.resetBtnEl = resetBtn;
  }

  private async _buildThumbFilter(): Promise<void> {
    const token = ++this.filterBuildToken;
    const S = this._thumbSize;

    const opts: ResolvedSurfaceFilterOptions = {
      shape: "circle",
      domeCurvature: 2.35,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: Math.min(this.cfg.bezelWidth, Math.floor(S * 0.46)),
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      specularAlpha: this.cfg.specularAlpha,
      backdrop: { blur: 0.5, saturation: 1.75, brightness: 1.08 },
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
      result.svg.remove();
      return;
    }

    this.filter?.svg.remove();
    this.filter = result;

    const prevSvg = this.thumbEl.querySelector("svg[data-lg-filter]");
    if (prevSvg) prevSvg.replaceWith(result.svg);
    else this.thumbEl.appendChild(result.svg);
    result.svg.setAttribute("data-lg-filter", "1");

    if (LiquidGlassSlideConfirm.useBackdrop) {
      const ref = `url(#${result.id})`;
      this.thumbEl.style.backdropFilter = ref;
      (this.thumbEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        ref;
    } else {
      const fallback = "blur(10px) saturate(175%) brightness(1.08)";
      this.thumbEl.style.backdropFilter = fallback;
      (this.thumbEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        fallback;
    }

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
      const clickOffset = e.clientX - rect.left - this._padding - this._thumbSize / 2;
      const thumbCurrentX = this.spPos.getValue() * this._usableSpan;
      // If user grabs near current puck position, preserve offset; if clicking farther, pull puck smoothly toward pointer
      const grabbedThumb = Math.abs(clickOffset - thumbCurrentX) <= this._thumbSize * 0.65;
      this.dragStartX = e.clientX;
      this.dragStartProgress = grabbedThumb
        ? this.spPos.getValue()
        : computeSlideConfirmProgress(clickOffset, this._usableSpan);
      this.lastSampleX = e.clientX;
      this.lastSampleTime = performance.now();

      this.spPos.setTarget(this.dragStartProgress);
      this.spSquish.setTarget(1);
      this.spRefr.setTarget(1.28);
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
      const next = computeSlideConfirmProgress(basePx + deltaPx, this._usableSpan);
      this.currentProgress = Math.max(0, Math.min(1, next));

      this.spPos.setTarget(next);
      this.spStretch.setTarget(Math.max(-0.22, Math.min(0.22, vx * 0.14)));
      this.spGlow.setTarget(this.currentProgress * 0.85);
      this.cfg.onProgress(this.currentProgress);
      this._kick();
    });

    const endDrag = (e: PointerEvent) => {
      if (!this.dragging || e.pointerId !== this.pointerId) return;
      this.dragging = false;
      this.pointerId = null;
      this.spSquish.setTarget(0);
      this.spStretch.setTarget(0);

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

  private _commitConfirm(): void {
    const already = this.confirmed;
    this.confirmed = true;
    this.currentProgress = 1;
    this.spPos.setTarget(1);
    this.spGlow.setTarget(1);
    this.spRefr.setTarget(1.38);
    this.thumbIconEl.innerHTML = this.cfg.confirmedIcon;
    this.resetBtnEl.hidden = false;
    this.trackEl.setAttribute("aria-valuenow", "100");
    this.trackEl.style.cursor = "default";
    if (this.headerEl) {
      this.headerEl.textContent = `${this.cfg.alarmTime} · Alarm Off`;
    }
    this._kick();
    if (!already) {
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

    const moving =
      !this.spPos.isSettled() ||
      !this.spSquish.isSettled() ||
      !this.spStretch.isSettled() ||
      !this.spRefr.isSettled() ||
      !this.spGlow.isSettled();

    const pos = this.spPos.getValue();
    const squish = this.spSquish.getValue();
    const stretch = this.spStretch.getValue();
    const glow = this.spGlow.getValue();
    const refr = this.spRefr.getValue();

    this._renderState(pos, squish, stretch, glow);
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
    glow: number
  ): void {
    const usable = this._usableSpan;
    const tx = pos * usable;
    const pressScale = 1 - squish * 0.065;
    const { sx, sy } = computeSquishTransform(pressScale, stretch);

    this.thumbEl.style.transform = `translate3d(${tx.toFixed(
      2
    )}px, 0, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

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

    this.thumbEl.style.borderColor = this.confirmed
      ? `color-mix(in srgb, ${this.cfg.confirmColor} 78%, rgba(255,255,255,0.5))`
      : `rgba(255, 255, 255, ${(0.42 + glow * 0.28).toFixed(3)})`;
    this.trackEl.style.borderColor = this.confirmed
      ? `color-mix(in srgb, ${this.cfg.confirmColor} 65%, rgba(255,255,255,0.24))`
      : `rgba(255, 255, 255, ${(0.16 + glow * 0.16).toFixed(3)})`;
  }

  public destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.filter?.svg.remove();
    this.container.innerHTML = "";
  }
}
