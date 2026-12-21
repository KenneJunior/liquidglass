/**
 * LiquidGlassSlider  — Refined
 *
 * Physics-driven glass slider thumb with spring animations,
 * odometer digit roll, track click-to-glide, keyboard accessibility,
 * configurable min/max/step/ticks, and dual render path (backdrop-filter / clone-world).
 */

import type {
  SliderOptions,
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync, releaseFilterResult } from "./filters.ts";
import { MathUtils } from "../core/Mathutils.ts";
import {
  computeChromaticScales,
  supportsSvgBackdropFilter,
} from "../core/OpticsMath.ts";
import { Spring } from "../core/Spring.ts";

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────

const SP_POS = [1100, 82] as const;
const SP_SCALE = [2000, 80] as const;
const SP_BRIGHTNESS = [1400, 70] as const;
const SP_GLASS = [380, 24] as const;
const SP_REFR = [140, 12] as const;
const SP_STRETCH = [700, 32] as const;

/** Digit roll animation — 240ms spring ease matches the library's motion language */
const DRUM_DUR = 240;
const DRUM_EASE = "cubic-bezier(0.16,1,0.3,1)";

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

function css(el: HTMLElement, props: Partial<CSSStyleDeclaration>): void {
  Object.assign(el.style, props);
}

function charDirection(
  newChar: string,
  oldChar: string,
  globalDir: number
): number {
  const n = parseInt(newChar, 10);
  const o = parseInt(oldChar, 10);
  if (!isNaN(n) && !isNaN(o)) {
    if (n === o) return 0;
    if (globalDir > 0 && o === 9 && n === 0) return 1;
    if (globalDir < 0 && o === 0 && n === 9) return -1;
    return n > o ? 1 : -1;
  }
  return globalDir;
}

/** Extract a soft glow RGBA color from a CSS gradient/color string. */
function inferGlowColor(trackFill: string, explicit?: string): string {
  if (explicit) return explicit;
  const rgbaMatch = trackFill.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbaMatch) {
    return `rgba(${rgbaMatch[1]},${rgbaMatch[2]},${rgbaMatch[3]},0.52)`;
  }
  const hexMatch = trackFill.match(/#([0-9a-f]{3,8})\b/i);
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3 || hex.length === 4) {
      hex = hex
        .slice(0, 3)
        .split("")
        .map((c) => c + c)
        .join("");
    }
    if (hex.length >= 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return `rgba(${r},${g},${b},0.52)`;
    }
  }
  return "rgba(59,130,246,0.52)";
}

interface InternalSliderConfig {
  refractiveIndex: number;
  glassThickness: number;
  bezelWidth: number;
  refractionScale: number;
  specularAlpha: number;
  trackWidth: number;
  trackHeight: number;
  trackFill: string;
  trackGlowColor?: string;
  trackBackground: string;
  showTicks: boolean;
  thumbWidth: number;
  thumbHeight: number;
  thumbRadius: number;
  thumbColor?: string;
  pressScale: number;
  min: number;
  max: number;
  step: number;
  value: number;
  ariaLabel: string;
  labelPosition?: "top" | "bottom" | "left" | "right";
  labelSticky: boolean;
  labelDecimals: number;
  labelFont: string;
  labelColor: string;
  labelGap: number;
  labelFormatter?: (value: number) => string;
  onChange: (value: number) => void;
  onCommit: (value: number) => void;
}

// ─────────────────────────────────────────────────────────────────────────────
// SLIDER CLASS
// ─────────────────────────────────────────────────────────────────────────────

export class LiquidGlassSlider {
  // ── Config ───────────────────────────────────────────────────────────────
  private readonly cfg: InternalSliderConfig;

  // ── State ─────────────────────────────────────────────────────────────────
  private value: number;
  private isPressed = false;
  private isHovered = false;
  private isDestroyed = false;
  private lastPointerX = 0;
  private lastPointerTs = 0;
  private lastQuartile = 0;
  private lastSteppedVal = 0;
  private trackDragStartX = 0;
  private trackDragMoved = false;

  // ── Springs ───────────────────────────────────────────────────────────────
  private spPos: Spring;
  private spScale: Spring;
  private spBrightness: Spring;
  private spGlass: Spring;
  private spRefr: Spring;
  private spStretch: Spring;

  // ── DOM refs ──────────────────────────────────────────────────────────────
  private track!: HTMLElement;
  private fill!: HTMLElement;
  private ticksEl!: HTMLElement;
  private tickEls: HTMLElement[] = [];
  private tickRatios: number[] = [];
  private thumb!: HTMLElement;
  private thumbSolidEl!: HTMLElement;
  private thumbClone!: HTMLElement;
  private thumbInner!: HTMLElement;
  private cloneInner!: HTMLElement;
  private labelEl: HTMLElement | null = null;
  private digitsEl: HTMLElement | null = null;
  private readonly onResizeBound: () => void;

  // ── Filter ────────────────────────────────────────────────────────────────
  private filter?: FilterCacheResult;
  private filterId?: string;
  private filterRef = "";
  private specAlphaEl: SVGFEFuncAElement | null = null;
  private maxDisp = 0;
  private rafId: number | null = null;
  private lastFrameTime = 0;

  // ── Digit roll state ──────────────────────────────────────────────────────
  private prevDisplayText = "";

  // ── Feature detection ─────────────────────────────────────────────────────
  private static _useBackdrop: boolean | null = null;
  private static get useBackdrop(): boolean {
    if (this._useBackdrop === null) {
      this._useBackdrop = supportsSvgBackdropFilter();
    }
    return this._useBackdrop;
  }

  private static _injectStyles(): void {
    if (document.getElementById("lg-slider-base-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-slider-base-styles";
    style.textContent = `
      .lg-slider-track:focus-visible {
        outline: 2px solid #818cf8;
        outline-offset: 6px;
        box-shadow: 0 0 0 8px rgba(15, 23, 42, 0.16);
      }
      .lg-slider-track {
        transition: box-shadow 0.2s ease, border-color 0.2s ease;
      }
      body[data-stage-backdrop="light"] .lg-slider-track {
        border-color: rgba(15, 23, 42, 0.2) !important;
        background: rgba(15, 23, 42, 0.12) !important;
      }
      body[data-stage-backdrop="light"] .lg-slider-label {
        color: rgba(15, 23, 42, 0.9) !important;
      }
      body[data-stage-backdrop="light"] .lg-slider-label--pill {
        background: rgba(255, 255, 255, 0.88) !important;
        color: #0F172A !important;
        border-color: rgba(15, 23, 42, 0.16) !important;
        box-shadow: 0 6px 16px rgba(15, 23, 42, 0.14) !important;
      }
      @media (prefers-reduced-motion: reduce) {
        .lg-slider-track *,
        .lg-slider-label {
          transition-duration: 0.01ms !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // CONSTRUCTOR
  // ─────────────────────────────────────────────────────────────────────────

  constructor(
    private readonly container: HTMLElement,
    options: SliderOptions = {}
  ) {
    const min = options.min ?? 0;
    const max = options.max ?? 100;
    this.cfg = {
      refractiveIndex: options.refractiveIndex ?? 1.45,
      glassThickness: options.glassThickness ?? 80,
      bezelWidth: options.bezelWidth ?? 16,
      refractionScale: options.refractionScale ?? 1.2,
      specularAlpha: options.specularAlpha ?? 0.4,
      trackWidth: options.trackWidth ?? 330,
      trackHeight: options.trackHeight ?? 18,
      trackFill: options.trackFill ?? "linear-gradient(90deg,#3b82f6,#60a5fa)",
      trackGlowColor: options.trackGlowColor,
      trackBackground: options.trackBackground ?? "rgba(255,255,255,0.06)",
      showTicks: options.showTicks ?? false,
      thumbWidth: options.thumbWidth ?? 90,
      thumbHeight: options.thumbHeight ?? 60,
      thumbRadius: options.thumbRadius ?? 30,
      thumbColor: options.thumbColor,
      pressScale: options.pressScale ?? 1,
      min: Math.min(min, max),
      max: Math.max(min, max),
      step: Math.max(0, options.step ?? 0),
      value: options.value ?? 10,
      ariaLabel: options.ariaLabel ?? "Slider",
      labelPosition: options.labelPosition,
      labelSticky: options.labelSticky ?? false,
      labelDecimals: options.labelDecimals ?? 0,
      labelFont: options.labelFont ?? "600 13px/1 Inter,sans-serif",
      labelColor: options.labelColor ?? "rgba(255,255,255,0.88)",
      labelGap: options.labelGap ?? 10,
      labelFormatter: options.labelFormatter,
      onChange: options.onChange ?? (() => {}),
      onCommit: options.onCommit ?? (() => {}),
    };

    this.value = this._snapValue(this.cfg.value);
    const initialRatio = this._valueToRatio(this.value);
    this.lastQuartile = Math.round(initialRatio * 4);
    this.lastSteppedVal = this.value;

    const restScale = this.cfg.thumbHeight / this.cfg.thumbWidth;
    const hasSolidRest = Boolean(this.cfg.thumbColor);
    this.spPos = new Spring(initialRatio, ...SP_POS);
    this.spScale = new Spring(restScale, ...SP_SCALE);
    this.spBrightness = new Spring(0.22, ...SP_BRIGHTNESS);
    this.spGlass = new Spring(hasSolidRest ? 0 : 1, ...SP_GLASS);
    this.spRefr = new Spring(0.65, ...SP_REFR);
    this.spStretch = new Spring(0, ...SP_STRETCH);
    this.onResizeBound = () => {
      if (!this.isDestroyed) this._renderPosition(this.spPos.getValue());
    };

    LiquidGlassSlider._injectStyles();
    this._buildDOM();
    this._buildFilter();
    this._bindEvents();
    this._renderPosition(initialRatio);
    this._syncAria();
  }

  // ─────────────────────────────────────────────────────────────────────────
  // § 1  VALUE / RATIO HELPERS
  // ─────────────────────────────────────────────────────────────────────────

  private _snapValue(raw: number): number {
    const { min, max, step } = this.cfg;
    let v = Math.max(min, Math.min(max, raw));
    if (step > 0) {
      v = min + Math.round((v - min) / step) * step;
      v = Math.max(min, Math.min(max, Number(v.toFixed(6))));
    }
    return v;
  }

  private _valueToRatio(v: number): number {
    const span = this.cfg.max - this.cfg.min;
    if (span <= 0) return 0;
    return Math.max(0, Math.min(1, (v - this.cfg.min) / span));
  }

  private _ratioToValue(r: number): number {
    const clamped = Math.max(0, Math.min(1, r));
    return this._snapValue(this.cfg.min + clamped * (this.cfg.max - this.cfg.min));
  }

  private _clientXToRatio(clientX: number): number {
    const { trackWidth, thumbWidth, thumbHeight } = this.cfg;
    const restScale = thumbHeight / thumbWidth;
    const scaledW = thumbWidth * restScale;
    const usableW = Math.max(1, trackWidth - scaledW);
    const trackRect = this.track.getBoundingClientRect();
    const x0 = trackRect.left + scaledW / 2;
    const clamped = Math.max(x0, Math.min(x0 + usableW, clientX));
    return (clamped - x0) / usableW;
  }

  private _syncAria(): void {
    this.track.setAttribute("aria-valuemin", String(this.cfg.min));
    this.track.setAttribute("aria-valuemax", String(this.cfg.max));
    this.track.setAttribute("aria-valuenow", String(this.value));
    this.track.setAttribute("aria-valuetext", this._formatValue(this.value));
  }

  // ─────────────────────────────────────────────────────────────────────────
  // § 2  DOM CONSTRUCTION
  // ─────────────────────────────────────────────────────────────────────────

  private _buildDOM(): void {
    const {
      trackWidth,
      trackHeight,
      thumbWidth,
      thumbHeight,
      thumbRadius,
      trackFill,
      trackGlowColor,
      trackBackground,
      ariaLabel,
    } = this.cfg;

    const containerW = Math.max(trackWidth, thumbWidth);
    const containerH = thumbHeight;
    const glow = inferGlowColor(trackFill, trackGlowColor);
    const restScale = thumbHeight / thumbWidth;

    css(this.container, {
      position: "relative",
      width: `${containerW}px`,
      height: `${containerH}px`,
      boxSizing: "content-box",
    });

    const trackTop = (containerH - trackHeight) / 2;
    const pct = this._valueToRatio(this.value) * 100;

    const hasSolidRest = Boolean(this.cfg.thumbColor);
    this.container.innerHTML = `
          <div class="lg-slider-track"
            role="slider"
            tabindex="0"
            aria-orientation="horizontal"
            aria-label="${ariaLabel.replace(/"/g, "&quot;")}"
            aria-valuemin="${this.cfg.min}"
            aria-valuemax="${this.cfg.max}"
            aria-valuenow="${this.value}"
            style="
            position:absolute; box-sizing:border-box;
            width:${trackWidth}px; height:${trackHeight}px;
            left:0; top:${trackTop}px;
            background:${trackBackground};
            border-radius:${trackHeight / 2}px;
            border:1px solid rgba(255,255,255,0.08);
            box-shadow:inset 0 2px 5px rgba(0,0,0,0.5), inset 0 -1px 1px rgba(255,255,255,0.06);
            cursor:pointer;
            pointer-events:auto;
            touch-action:none;
            user-select:none;
            -webkit-tap-highlight-color:transparent;
          ">
            <div class="lg-slider-track-inner" style="
              position:relative;
              width:100%; height:100%;
              overflow:hidden; border-radius:inherit; box-sizing:border-box;
              pointer-events:none;
            ">
              <div class="lg-slider-fill" style="
                height:100%; width:${pct}%;
                background:${trackFill};
                border-radius:inherit;
                box-shadow:0 0 12px ${glow};
                will-change:width;
              "></div>
              <div class="lg-slider-ticks" style="
                position:absolute; inset:0;
                pointer-events:none;
                z-index:2;
              "></div>
            </div>
          </div>

          <div class="lg-slider-thumb" style="
            position:absolute; box-sizing:border-box;
            width:${thumbWidth}px; height:${thumbHeight}px;
            top:0; left:0;
            border-radius:${thumbRadius}px;
            transform:scale(${restScale});
            transform-origin:center center;
            cursor:grab;
            touch-action:none; user-select:none;
            background-color:${hasSolidRest ? "transparent" : "rgba(255,255,255,0.22)"};
            box-shadow:
              0 8px 24px rgba(0,0,0,0.36),
              0 1px 3px  rgba(0,0,0,0.22),
              inset 0 1px 1px rgba(255,255,255,0.65);
            overflow:hidden;
            will-change:transform,background-color,left,box-shadow;
            z-index:10;
            isolation:isolate;
          ">
            <div class="lg-slider-thumb-solid" aria-hidden="true" style="
              position:absolute; inset:0; box-sizing:border-box;
              border-radius:inherit; pointer-events:none;
              z-index:1;
              background:${this.cfg.thumbColor ?? "transparent"};
              opacity:${hasSolidRest ? "1" : "0"};
            "></div>

            <div class="lg-slider-thumb-clone" style="
              position:absolute; inset:0; box-sizing:border-box;
              overflow:hidden; border-radius:inherit;
              z-index:1; opacity:${hasSolidRest ? "0" : "0.78"}; will-change:opacity;
              ${LiquidGlassSlider.useBackdrop ? "display:none;" : ""}
            ">
              <div class="lg-slider-thumb-clone-inner" style="
                position:absolute; top:0; left:0;
                pointer-events:none; box-sizing:border-box;
              "></div>
            </div>

            <div class="lg-slider-thumb-inner" style="
              position:absolute; inset:0; box-sizing:border-box;
              border-radius:inherit; z-index:3; pointer-events:none;
              background:radial-gradient(circle at 50% 18%, rgba(255,255,255,0.32) 0%, rgba(255,255,255,0.06) 36%, transparent 72%);
              box-shadow:inset 0 1px 1px rgba(255,255,255,0.48), inset 0 -1px 1px rgba(0,0,0,0.14);
              opacity:${hasSolidRest ? "0" : "1"};
            "></div>

            <svg style="position:absolute;width:0;height:0;overflow:hidden;"
                 aria-hidden="true">
              <defs></defs>
            </svg>
          </div>`;

    this.track = this.container.querySelector(".lg-slider-track")!;
    this.fill = this.container.querySelector(".lg-slider-fill")!;
    this.ticksEl = this.container.querySelector(".lg-slider-ticks")!;
    this.thumb = this.container.querySelector(".lg-slider-thumb")!;
    this.thumbSolidEl = this.container.querySelector(".lg-slider-thumb-solid")!;
    this.thumbClone = this.container.querySelector(".lg-slider-thumb-clone")!;
    this.thumbInner = this.container.querySelector(".lg-slider-thumb-inner")!;
    this.cloneInner = this.container.querySelector(
      ".lg-slider-thumb-clone-inner"
    )!;

    this._buildTicks();
    this._buildLabel();
  }

  private _buildTicks(): void {
    this.ticksEl.innerHTML = "";
    this.tickEls = [];
    this.tickRatios = [];
    if (!this.cfg.showTicks) return;

    const { min, max, step, trackWidth, thumbWidth, thumbHeight } = this.cfg;
    const span = max - min;
    if (span <= 0) return;

    const restScale = thumbHeight / thumbWidth;
    const scaledW = thumbWidth * restScale;
    const usableW = Math.max(1, trackWidth - scaledW);

    let count = 4; // 0%, 25%, 50%, 75%, 100%
    if (step > 0) {
      const steps = Math.round(span / step);
      if (steps >= 1 && steps <= 20) {
        count = steps;
      } else if (steps > 20) {
        count = 10;
      }
    }

    for (let i = 0; i <= count; i++) {
      const r = i / count;
      const xPx = scaledW / 2 + r * usableW;
      const tick = document.createElement("span");
      css(tick, {
        position: "absolute",
        left: `${xPx}px`,
        top: "50%",
        width: "2px",
        height: i === 0 || i === count || Math.abs(r - 0.5) < 0.01 ? "48%" : "34%",
        transform: "translate(-50%, -50%)",
        borderRadius: "1px",
        background: "rgba(255,255,255,0.22)",
        transition: "background-color 0.16s ease",
      });
      this.ticksEl.appendChild(tick);
      this.tickEls.push(tick);
      this.tickRatios.push(r);
    }
  }

  private _buildLabel(): void {
    if (this.labelEl) {
      this.labelEl.remove();
      this.labelEl = null;
      this.digitsEl = null;
    }

    const { labelPosition, labelGap, labelFont, labelColor, labelSticky } = this.cfg;
    if (!labelPosition) return;

    const label = document.createElement("div");
    label.className = "lg-slider-label";
    label.setAttribute("aria-live", "polite");
    label.setAttribute("aria-atomic", "true");

    const isVerticalPill =
      labelSticky && (labelPosition === "top" || labelPosition === "bottom");

    const baseStyle: Partial<CSSStyleDeclaration> = {
      position: "absolute",
      pointerEvents: "none",
      font: labelFont,
      color: labelColor,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      userSelect: "none",
      whiteSpace: "nowrap",
      zIndex: "20",
      transition: "transform 0.2s cubic-bezier(0.16,1,0.3,1), opacity 0.18s ease",
    };

    if (isVerticalPill) {
      label.classList.add("lg-slider-label--pill");
      Object.assign(baseStyle, {
        padding: "4px 9px",
        borderRadius: "999px",
        background: "rgba(10, 12, 24, 0.56)",
        backdropFilter: "blur(10px)",
        border: "1px solid rgba(255, 255, 255, 0.15)",
        boxShadow: "0 4px 14px rgba(0, 0, 0, 0.3)",
      });
    }

    if (labelPosition === "top") {
      Object.assign(baseStyle, {
        bottom: `calc(100% + ${labelGap}px)`,
        left: "0",
        width: isVerticalPill ? "auto" : "100%",
      });
    } else if (labelPosition === "bottom") {
      Object.assign(baseStyle, {
        top: `calc(100% + ${labelGap}px)`,
        left: "0",
        width: isVerticalPill ? "auto" : "100%",
      });
    } else if (labelPosition === "left") {
      Object.assign(baseStyle, {
        right: `calc(100% + ${labelGap}px)`,
        top: "50%",
        transform: "translateY(-50%)",
      });
    } else if (labelPosition === "right") {
      Object.assign(baseStyle, {
        left: `calc(100% + ${labelGap}px)`,
        top: "50%",
        transform: "translateY(-50%)",
      });
    }
    css(label, baseStyle);

    const digits = document.createElement("div");
    digits.className = "lg-slider-digits";
    css(digits, {
      display: "flex",
      alignItems: "center",
      overflow: "hidden",
      lineHeight: "1",
      fontVariantNumeric: "tabular-nums",
    });

    label.appendChild(digits);
    this.container.appendChild(label);

    this.labelEl = label;
    this.digitsEl = digits;

    const initial = this._formatValue(this.value);
    this._rebuildDigitDrums(initial);
    this.prevDisplayText = initial;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // § 3  SVG FILTER
  // ─────────────────────────────────────────────────────────────────────────

  private async _buildFilter(): Promise<void> {
    const {
      thumbWidth: W,
      thumbHeight: H,
      thumbRadius: R,
      glassThickness,
      bezelWidth,
      refractiveIndex,
      refractionScale,
      specularAlpha,
    } = this.cfg;

    const opts: ResolvedSurfaceFilterOptions = {
      shape: "pill",
      domeCurvature: 2.5,
      glassThickness,
      bezelWidth,
      refractiveIndex,
      refractionScale,
      specularAlpha,
      backdrop: { blur: 0.4, saturation: 4.5, brightness: 1.02 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: 0.35,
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

    if (this.isDestroyed) {
      releaseFilterResult(result);
      return;
    }

    this.filter = result;
    this.maxDisp = result.maxDisp;
    this.filterId = result.id;
    this.specAlphaEl = result.svg.querySelector<SVGFEFuncAElement>(
      'feComponentTransfer[result="spec_faded"] feFuncA'
    );

    const placeholder = this.thumb.querySelector("svg");
    if (placeholder) placeholder.replaceWith(result.svg);
    else this.thumb.appendChild(result.svg);

    if (LiquidGlassSlider.useBackdrop) {
      this.filterRef = `url(#${this.filterId})`;
    } else {
      this.cloneInner.style.filter = `url(#${this.filterId})`;
      this.cloneInner.style.background = MathUtils.resolveBackdropBackground(
        this.container
      );
      this.filterRef = "blur(8px) saturate(160%)";
    }
    if (!this.cfg.thumbColor) {
      this.thumbInner.style.backdropFilter = this.filterRef;
      (this.thumbInner.style as unknown as Record<string, string>).webkitBackdropFilter =
        this.filterRef;
    }

    this._kick();
  }

  // ─────────────────────────────────────────────────────────────────────────
  // § 4  DIGIT DRUM ENGINE
  // ─────────────────────────────────────────────────────────────────────────

  private _formatValue(v: number): string {
    return this.cfg.labelFormatter
      ? this.cfg.labelFormatter(v)
      : v.toFixed(this.cfg.labelDecimals);
  }

  private _rebuildDigitDrums(text: string): void {
    if (!this.digitsEl) return;
    this.digitsEl.innerHTML = "";

    for (const char of text) {
      const drum = document.createElement("div");
      drum.className = "lg-digit-drum";
      drum.dataset.active = "a";

      css(drum, {
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        lineHeight: "1.2",
      });

      const ghost = document.createElement("span");
      ghost.className = "lg-ghost";
      ghost.textContent = char;
      css(ghost, {
        visibility: "hidden",
        pointerEvents: "none",
        userSelect: "none",
        display: "block",
      });

      const spanA = document.createElement("span");
      spanA.className = "lg-a";
      spanA.textContent = char;
      css(spanA, {
        position: "absolute",
        width: "100%",
        textAlign: "center",
        top: "0",
        left: "0",
      });

      const spanB = document.createElement("span");
      spanB.className = "lg-b";
      css(spanB, {
        position: "absolute",
        width: "100%",
        textAlign: "center",
        top: "0",
        left: "0",
        opacity: "0",
        transform: "translateY(100%)",
      });

      drum.appendChild(ghost);
      drum.appendChild(spanA);
      drum.appendChild(spanB);
      this.digitsEl.appendChild(drum);
    }
  }

  private _updateDigits(
    newText: string,
    oldText: string,
    globalDir: number
  ): void {
    if (!this.digitsEl) return;

    if (newText.length !== oldText.length) {
      this._rebuildDigitDrums(newText);
      return;
    }

    const drums = this.digitsEl.querySelectorAll<HTMLElement>(".lg-digit-drum");

    for (let i = 0; i < newText.length; i++) {
      const nc = newText[i];
      const oc = oldText[i];
      if (nc === oc) continue;
      this._animateDrum(drums[i], nc, oc, globalDir);
    }
  }

  private _animateDrum(
    drum: HTMLElement,
    newChar: string,
    oldChar: string,
    globalDir: number
  ): void {
    const dir = charDirection(newChar, oldChar, globalDir);
    const ghost = drum.querySelector<HTMLElement>(".lg-ghost")!;
    const spanA = drum.querySelector<HTMLElement>(".lg-a")!;
    const spanB = drum.querySelector<HTMLElement>(".lg-b")!;
    const isALive = (drum.dataset.active ?? "a") === "a";
    const incoming = isALive ? spanB : spanA;
    const outgoing = isALive ? spanA : spanB;

    ghost.textContent = newChar;

    const inStart = dir >= 0 ? "100%" : "-100%";
    const outEnd = dir >= 0 ? "-100%" : "100%";

    incoming.style.transition = "none";
    incoming.style.transform = `translateY(${inStart})`;
    incoming.style.opacity = "0";
    incoming.textContent = newChar;

    void incoming.offsetWidth;

    const transition = `transform ${DRUM_DUR}ms ${DRUM_EASE}, opacity ${
      DRUM_DUR * 0.5
    }ms ease`;
    incoming.style.transition = transition;
    incoming.style.transform = "translateY(0)";
    incoming.style.opacity = "1";

    outgoing.style.transition = transition;
    outgoing.style.transform = `translateY(${outEnd})`;
    outgoing.style.opacity = "0";

    drum.dataset.active = isALive ? "b" : "a";
  }

  // ─────────────────────────────────────────────────────────────────────────
  // § 5  POSITION + LABEL UPDATE
  // ─────────────────────────────────────────────────────────────────────────

  private _updateLabelDisplay(): void {
    if (!this.labelEl || !this.digitsEl) return;
    const newText = this._formatValue(this.value);
    const prevNum = parseFloat(this.prevDisplayText || "0");
    const globalDir = isNaN(prevNum) ? 1 : this.value - prevNum;
    if (newText !== this.prevDisplayText) {
      this._updateDigits(newText, this.prevDisplayText, globalDir);
      this.prevDisplayText = newText;
    }
  }

  private _renderPosition(ratio: number): void {
    const {
      trackWidth,
      thumbWidth,
      thumbHeight,
      trackHeight,
      labelPosition,
      labelSticky,
    } = this.cfg;

    const clampedRatio = Math.max(0, Math.min(1, ratio));
    const restScale = thumbHeight / thumbWidth;
    const scaledW = thumbWidth * restScale;
    const usableW = Math.max(0, trackWidth - scaledW);
    const tx = scaledW / 2 + clampedRatio * usableW - thumbWidth / 2;

    this.thumb.style.left = `${tx}px`;
    this.fill.style.width = `${(clampedRatio * 100).toFixed(3)}%`;

    // Sync tick active states
    for (let i = 0; i < this.tickEls.length; i++) {
      this.tickEls[i].style.backgroundColor =
        this.tickRatios[i] <= clampedRatio + 0.005
          ? "rgba(255,255,255,0.48)"
          : "rgba(255,255,255,0.18)";
    }

    // Gliding specular highlight across thumb rim
    const spotX = 18 + clampedRatio * 64;
    this.thumbInner.style.background = `radial-gradient(circle at ${spotX.toFixed(
      1
    )}% 18%, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.07) 36%, transparent 72%)`;

    // Sticky label tracking & edge-clamping
    if (
      this.labelEl &&
      labelSticky &&
      (labelPosition === "top" || labelPosition === "bottom")
    ) {
      const thumbCentreX = tx + thumbWidth / 2;
      const halfLabelW = Math.max(18, (this.labelEl.offsetWidth || 36) / 2);
      const minX = Math.min(trackWidth / 2, halfLabelW);
      const maxX = Math.max(trackWidth / 2, trackWidth - halfLabelW);
      const clampedX = Math.max(minX, Math.min(maxX, thumbCentreX));
      const liftY = this.isPressed ? (labelPosition === "top" ? -3 : 3) : 0;
      const liftScale = this.isPressed ? 1.07 : 1;

      this.labelEl.style.width = "auto";
      this.labelEl.style.left = `${clampedX}px`;
      this.labelEl.style.transform = `translateX(-50%) translateY(${liftY}px) scale(${liftScale})`;
    }

    // Clone-world offset
    if (!LiquidGlassSlider.useBackdrop) {
      const aR = this.container.getBoundingClientRect();
      const cl = (aR.width - trackWidth) / 2;
      const ct = (aR.height - thumbHeight) / 2;
      css(this.cloneInner, {
        width: `${aR.width}px`,
        height: `${aR.height}px`,
        transform: `translate(${-(cl + tx)}px, ${-ct}px)`,
      });
      this.cloneInner.style.setProperty("--lg-track-left", `${cl}px`);
      this.cloneInner.style.setProperty(
        "--lg-track-top",
        `${ct + (thumbHeight - trackHeight) / 2}px`
      );
      this.cloneInner.style.setProperty(
        "--lg-fill-pct",
        `${clampedRatio * 100}`
      );
    }
  }

  private _commitValue(nextVal: number, emitCommit = false, pulse = false): void {
    const snapped = this._snapValue(nextVal);
    const ratio = this._valueToRatio(snapped);
    const changed = snapped !== this.value;

    this.value = snapped;

    if (changed) {
      if (this.cfg.step > 0 && snapped !== this.lastSteppedVal) {
        this.lastSteppedVal = snapped;
        if (pulse) {
          this.spScale.setValue(this.spScale.getValue() * 0.96);
          this.spRefr.setValue(1.24);
        }
      } else {
        const quartile = Math.round(ratio * 4);
        if (quartile !== this.lastQuartile) {
          this.lastQuartile = quartile;
          if (pulse && quartile > 0 && quartile < 4) {
            this.spRefr.setValue(1.28);
          }
        }
      }
      this._updateLabelDisplay();
      this._syncAria();
      this.cfg.onChange(this.value);
    }

    if (emitCommit) {
      this.cfg.onCommit(this.value);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // § 6  SPRING LOOP
  // ─────────────────────────────────────────────────────────────────────────

  private _kick(): void {
    if (!this.rafId && !this.isDestroyed) {
      this.lastFrameTime = performance.now();
      this.rafId = requestAnimationFrame((now) => this._loop(now));
    }
  }

  private _loop(now = performance.now()): void {
    if (this.isDestroyed) return;
    const rawDt = Math.min(
      0.08,
      Math.max(0.001, (now - this.lastFrameTime) / 1000)
    );
    this.lastFrameTime = now;

    if (!this.isPressed || performance.now() - this.lastPointerTs > 36) {
      this.spStretch.setTarget(0);
    }

    let remaining = rawDt;
    let posRatio = this.spPos.getValue();
    let sc = this.spScale.getValue();
    let bo = this.spBrightness.getValue();
    let glass = this.spGlass.getValue();
    let sr = this.spRefr.getValue();
    let stretch = this.spStretch.getValue();

    while (remaining > 0.0005) {
      const step = Math.min(remaining, 1 / 60);
      posRatio = this.spPos.update(step);
      sc = this.spScale.update(step);
      bo = this.spBrightness.update(step);
      glass = this.spGlass.update(step);
      sr = this.spRefr.update(step);
      stretch = this.spStretch.update(step);
      remaining -= step;
    }

    const sx = sc * (1 + stretch);
    const sy = sc * (1 - stretch * 0.45);
    const hasSolidRest = Boolean(this.cfg.thumbColor);
    const g = Math.max(0, Math.min(1, glass));

    this.thumb.style.transform = `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

    if (hasSolidRest) {
      const solidAlpha = 1 - g * 0.92;
      this.thumb.style.backgroundColor = "transparent";
      this.thumbSolidEl.style.opacity = solidAlpha.toFixed(3);
      this.thumbInner.style.opacity = g.toFixed(3);
      this.thumbClone.style.opacity = (g * (1 - solidAlpha)).toFixed(3);
      if (this.filterRef) {
        const bf = g > 0.02 ? this.filterRef : "none";
        this.thumbInner.style.backdropFilter = bf;
        (this.thumbInner.style as unknown as Record<string, string>).webkitBackdropFilter =
          bf;
      }
    } else {
      this.thumbSolidEl.style.opacity = "0";
      this.thumbInner.style.opacity = "1";
      this.thumb.style.backgroundColor = `rgba(255,255,255,${bo.toFixed(3)})`;
      this.thumbClone.style.opacity = (1 - bo).toFixed(3);
      if (this.filterRef && this.thumbInner.style.backdropFilter !== this.filterRef) {
        this.thumbInner.style.backdropFilter = this.filterRef;
        (this.thumbInner.style as unknown as Record<string, string>).webkitBackdropFilter =
          this.filterRef;
      }
    }

    this.thumb.style.boxShadow = this.isPressed
      ? "0 4px 18px rgba(0,0,0,0.20), inset 2px 6px 20px rgba(0,0,0,0.09), inset -2px -6px 20px rgba(255,255,255,0.16)"
      : "0 8px 24px rgba(0,0,0,0.36), 0 1px 3px rgba(0,0,0,0.22), inset 0 1px 1px rgba(255,255,255,0.65)";

    this._renderPosition(posRatio);

    if (this.filter) {
      const { scaleR, scaleG, scaleB } = computeChromaticScales(
        this.maxDisp * this.cfg.refractionScale * sr,
        this.filter.maxSafeScale,
        0.06
      );
      this.filter.mapElR?.setAttribute("scale", scaleR.toFixed(3));
      this.filter.mapElG?.setAttribute("scale", scaleG.toFixed(3));
      this.filter.mapElB?.setAttribute("scale", scaleB.toFixed(3));
    }

    const settled =
      this.spPos.isSettled() &&
      this.spScale.isSettled() &&
      this.spBrightness.isSettled() &&
      this.spGlass.isSettled() &&
      this.spRefr.isSettled() &&
      this.spStretch.isSettled();

    this.rafId =
      settled || this.isDestroyed
        ? null
        : requestAnimationFrame((nextNow) => this._loop(nextNow));
  }

  // ─────────────────────────────────────────────────────────────────────────
  // § 7  POINTER & KEYBOARD EVENTS
  // ─────────────────────────────────────────────────────────────────────────

  private _bindEvents(): void {
    const restScale = this.cfg.thumbHeight / this.cfg.thumbWidth;

    const applyRestTargets = () => {
      const hasSolidRest = Boolean(this.cfg.thumbColor);
      this.spScale.setTarget(restScale);
      this.spBrightness.setTarget(this.isHovered ? 0.14 : 0.22);
      this.spGlass.setTarget(hasSolidRest ? (this.isHovered ? 1 : 0) : 1);
      this.spRefr.setTarget(this.isHovered ? 0.88 : 0.65);
      this.spStretch.setTarget(0);
    };

    const beginPress = (clientX: number) => {
      if (this.isDestroyed) return;
      this.isPressed = true;
      this.lastPointerX = clientX;
      this.lastPointerTs = performance.now();
      this.thumb.style.cursor = "grabbing";
      this.spScale.setTarget(this.cfg.pressScale);
      this.spBrightness.setTarget(0.06);
      this.spGlass.setTarget(1);
      this.spRefr.setTarget(1.1);
      this._kick();
    };

    const dragTo = (clientX: number, glideSpring: boolean) => {
      if (!this.isPressed || this.isDestroyed) return;
      const now = performance.now();
      const dtMs = Math.max(4, now - this.lastPointerTs);
      const vx = Math.abs(clientX - this.lastPointerX) / dtMs;
      this.lastPointerX = clientX;
      this.lastPointerTs = now;
      this.spStretch.setTarget(Math.min(0.16, vx * 0.08));

      const rawRatio = this._clientXToRatio(clientX);
      const snappedVal = this._ratioToValue(rawRatio);
      const targetRatio = this._valueToRatio(snappedVal);

      if (glideSpring) {
        this.spPos.setTarget(targetRatio);
      } else {
        this.spPos.setValue(targetRatio);
        this.spPos.setTarget(targetRatio);
      }

      this._commitValue(snappedVal, false, true);
      this._kick();
    };

    const endPress = (pointerType?: string) => {
      if (!this.isPressed || this.isDestroyed) return;
      this.isPressed = false;
      if (pointerType === "touch") {
        this.isHovered = false;
      }
      this.thumb.style.cursor = "grab";
      applyRestTargets();
      this.cfg.onCommit(this.value);
      this._kick();
    };

    // Hover optics across thumb and track
    const onEnter = (e: PointerEvent) => {
      if (this.isDestroyed || e.pointerType === "touch") return;
      this.isHovered = true;
      if (!this.isPressed) {
        applyRestTargets();
        this._kick();
      }
    };
    const onLeave = () => {
      if (this.isDestroyed) return;
      this.isHovered = false;
      if (!this.isPressed) {
        applyRestTargets();
        this._kick();
      }
    };
    this.container.addEventListener("pointerenter", onEnter);
    this.container.addEventListener("pointerleave", onLeave);

    // Thumb pointer capture
    this.thumb.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.track.focus({ preventScroll: true });
      try {
        this.thumb.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic environments
      }
      beginPress(e.clientX);
    });
    this.thumb.addEventListener("pointermove", (e) => dragTo(e.clientX, false));
    this.thumb.addEventListener("pointerup", (e) => endPress(e.pointerType));
    this.thumb.addEventListener("pointercancel", (e) => endPress(e.pointerType));

    // Track click-anywhere & scrub
    this.track.addEventListener("pointerdown", (e) => {
      if (this.isDestroyed) return;
      e.preventDefault();
      this.track.focus({ preventScroll: true });
      try {
        this.track.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic environments
      }
      this.trackDragStartX = e.clientX;
      this.trackDragMoved = false;
      beginPress(e.clientX);

      const targetVal = this._ratioToValue(this._clientXToRatio(e.clientX));
      const targetRatio = this._valueToRatio(targetVal);
      this.spPos.setTarget(targetRatio);
      this._commitValue(targetVal, false, true);
      this._kick();
    });
    this.track.addEventListener("pointermove", (e) => {
      if (!this.isPressed) return;
      if (Math.abs(e.clientX - this.trackDragStartX) >= 4) {
        this.trackDragMoved = true;
      }
      dragTo(e.clientX, !this.trackDragMoved);
    });
    this.track.addEventListener("pointerup", (e) => endPress(e.pointerType));
    this.track.addEventListener("pointercancel", (e) => endPress(e.pointerType));

    // Keyboard navigation
    this.track.addEventListener("keydown", (e) => {
      if (this.isDestroyed) return;
      const span = this.cfg.max - this.cfg.min;
      const baseStep = this.cfg.step > 0 ? this.cfg.step : span / 100;
      const mult = e.shiftKey ? 10 : 1;
      let next: number | null = null;

      if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        next = this.value + baseStep * mult;
      } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        next = this.value - baseStep * mult;
      } else if (e.key === "PageUp") {
        next = this.value + span / 10;
      } else if (e.key === "PageDown") {
        next = this.value - span / 10;
      } else if (e.key === "Home") {
        next = this.cfg.min;
      } else if (e.key === "End") {
        next = this.cfg.max;
      }

      if (next !== null) {
        e.preventDefault();
        const snapped = this._snapValue(next);
        this.spPos.setTarget(this._valueToRatio(snapped));
        this.spRefr.setValue(1.24);
        if (this.cfg.thumbColor && !this.isHovered && !this.isPressed) {
          this.spGlass.setValue(0.95);
          this.spGlass.setTarget(0);
        }
        this._commitValue(snapped, true, false);
        this._kick();
      }
    });

    window.addEventListener("resize", this.onResizeBound);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // § 8  PUBLIC API
  // ─────────────────────────────────────────────────────────────────────────

  /** Set value programmatically within [min, max]. Does not trigger onCommit. */
  setValue(v: number, animate = true): void {
    if (this.isDestroyed) return;
    const snapped = this._snapValue(v);
    const ratio = this._valueToRatio(snapped);
    if (animate) {
      this.spPos.setTarget(ratio);
    } else {
      this.spPos.setValue(ratio);
      this.spPos.setTarget(ratio);
    }
    this._commitValue(snapped, false, false);
    this._kick();
  }

  /** Read the current value. */
  getValue(): number {
    return this.value;
  }

  /**
   * Update visual, range, label, and optical options in place without tearing
   * down the DOM or rebuilding the displacement map.
   */
  updateOptions(partial: Partial<SliderOptions>): void {
    if (this.isDestroyed) return;
    let rebuildLabel = false;
    let rebuildTicks = false;

    if (partial.trackFill !== undefined) {
      this.cfg.trackFill = partial.trackFill;
      this.fill.style.background = partial.trackFill;
      const glow = inferGlowColor(partial.trackFill, this.cfg.trackGlowColor);
      this.fill.style.boxShadow = `0 0 12px ${glow}`;
    }
    if (partial.trackGlowColor !== undefined) {
      this.cfg.trackGlowColor = partial.trackGlowColor;
      const glow = inferGlowColor(this.cfg.trackFill, partial.trackGlowColor);
      this.fill.style.boxShadow = `0 0 12px ${glow}`;
    }
    if (partial.trackBackground !== undefined) {
      this.cfg.trackBackground = partial.trackBackground;
      this.track.style.background = partial.trackBackground;
    }
    if ("thumbColor" in partial) {
      this.cfg.thumbColor = partial.thumbColor || undefined;
      this.thumbSolidEl.style.background = this.cfg.thumbColor ?? "transparent";
      this.spGlass.setTarget(
        this.cfg.thumbColor ? (this.isHovered || this.isPressed ? 1 : 0) : 1
      );
    }
    if (partial.pressScale !== undefined) {
      this.cfg.pressScale = partial.pressScale;
      if (this.isPressed) this.spScale.setTarget(partial.pressScale);
    }
    if (partial.refractionScale !== undefined) {
      this.cfg.refractionScale = partial.refractionScale;
    }
    if (partial.specularAlpha !== undefined) {
      this.cfg.specularAlpha = partial.specularAlpha;
      this.specAlphaEl?.setAttribute("slope", String(partial.specularAlpha));
    }
    if (partial.ariaLabel !== undefined) {
      this.cfg.ariaLabel = partial.ariaLabel;
      this.track.setAttribute("aria-label", partial.ariaLabel);
    }
    if (partial.min !== undefined || partial.max !== undefined) {
      const nextMin = partial.min ?? this.cfg.min;
      const nextMax = partial.max ?? this.cfg.max;
      this.cfg.min = Math.min(nextMin, nextMax);
      this.cfg.max = Math.max(nextMin, nextMax);
      rebuildTicks = true;
    }
    if (partial.step !== undefined) {
      this.cfg.step = Math.max(0, partial.step);
      rebuildTicks = true;
    }
    if (partial.showTicks !== undefined && partial.showTicks !== this.cfg.showTicks) {
      this.cfg.showTicks = partial.showTicks;
      rebuildTicks = true;
    }
    if ("labelPosition" in partial) {
      this.cfg.labelPosition = partial.labelPosition;
      rebuildLabel = true;
    }
    if (partial.labelSticky !== undefined) {
      this.cfg.labelSticky = partial.labelSticky;
      rebuildLabel = true;
    }
    if (partial.labelDecimals !== undefined) {
      this.cfg.labelDecimals = partial.labelDecimals;
      rebuildLabel = true;
    }
    if (partial.labelFont !== undefined) {
      this.cfg.labelFont = partial.labelFont;
      if (this.labelEl) this.labelEl.style.font = partial.labelFont;
    }
    if (partial.labelColor !== undefined) {
      this.cfg.labelColor = partial.labelColor;
      if (this.labelEl) this.labelEl.style.color = partial.labelColor;
    }
    if (partial.labelGap !== undefined) {
      this.cfg.labelGap = partial.labelGap;
      rebuildLabel = true;
    }
    if (partial.labelFormatter !== undefined) {
      this.cfg.labelFormatter = partial.labelFormatter;
      rebuildLabel = true;
    }

    if (rebuildTicks) this._buildTicks();
    if (rebuildLabel) this._buildLabel();

    const targetVal = partial.value !== undefined ? partial.value : this.value;
    const snapped = this._snapValue(targetVal);
    const ratio = this._valueToRatio(snapped);
    this.value = snapped;
    this.spPos.setTarget(ratio);
    this._updateLabelDisplay();
    this._syncAria();
    this._renderPosition(this.spPos.getValue());
    this._kick();
  }

  /** Tear down: cancel rAF, remove SVG filter, clear DOM. */
  destroy(): void {
    this.isDestroyed = true;
    window.removeEventListener("resize", this.onResizeBound);
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    releaseFilterResult(this.filter);
    this.container.innerHTML = "";
  }
}
