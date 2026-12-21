/**
 * Liquid Glass Switch widget
 *
 * A physics-driven glass toggle switch with spring-based animations.
 * At rest, the thumb button renders in a crisp solid color (`thumbColor`,
 * '#ffffff' by default). When the user hovers over or clicks/drags the switch,
 * the crystal-clear Snell-refractive Liquid Glass lens smoothly activates.
 */

import type {
  SwitchOptions,
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync, releaseFilterResult } from "./filters.ts";
import { MathUtils } from "../core/Mathutils.ts";
import {
  isLightCssColor,
  resolveContrastForeground,
} from "../core/ComponentUtils.ts";
import {
  computeChromaticScales,
  supportsSvgBackdropFilter,
} from "../core/OpticsMath.ts";
import { Spring } from "../core/Spring.ts";

// ─────────────────────────────────────────────────────────────────────────────
// SPRING PRESETS  (stiffness, damping)
// ─────────────────────────────────────────────────────────────────────────────
const SP_POS = [1000, 80] as const; // xr  — thumb position
const SP_SCALE = [2000, 80] as const; // sc  — scale squish
const SP_GLASS = [380, 24] as const; // glass — solid rest -> refractive glass
const SP_COLOR = [1000, 80] as const; // tc  — track colour
const SP_REFR = [140, 12] as const; // sr  — refraction pulse
const SP_STRETCH = [700, 32] as const; // velocity squash & stretch

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

function css(el: HTMLElement, props: Partial<CSSStyleDeclaration>): void {
  Object.assign(el.style, props);
}

/** Normalise a colour input to a 4-element RGBA tuple. */
function toRGBA(
  raw: unknown,
  fallback: [number, number, number, number]
): [number, number, number, number] {
  if (Array.isArray(raw) && raw.length >= 3) {
    return [
      Number(raw[0]) || 0,
      Number(raw[1]) || 0,
      Number(raw[2]) || 0,
      raw.length >= 4 ? Number(raw[3]) : fallback[3],
    ];
  }
  return fallback;
}

function resolveRestIconColor(preferred: string, thumbColor: string): string {
  return resolveContrastForeground(preferred, thumbColor, 2.4);
}

// ─────────────────────────────────────────────────────────────────────────────
// SWITCH CLASS
// ─────────────────────────────────────────────────────────────────────────────

export class LiquidGlassSwitch {
  // ── Config ────────────────────────────────────────────────────────────────
  private readonly cfg: SwitchOptions & { thumbColor: string };

  // ── State ─────────────────────────────────────────────────────────────────
  private checked: boolean;
  private isPressed = false;
  private isHovered = false;
  private isDestroyed = false;
  private dragStartX = 0;
  private lastPointerX = 0;
  private lastPointerTs = 0;
  private lastDetentSide: boolean;
  /** 0 = fully OFF, 1 = fully ON — updated continuously during drag */
  private thumbRatio: number;

  // ── Springs ───────────────────────────────────────────────────────────────
  private spXr: Spring; // thumb X position ratio 0–1
  private spSc: Spring; // scale squish
  private spGlass: Spring; // 0 = solid color rest, 1 = refractive liquid glass
  private spTc: Spring; // track colour interpolation 0–1
  private spSr: Spring; // refraction displacement scale
  private spStretch: Spring; // velocity-driven horizontal stretch

  // ── DOM refs ──────────────────────────────────────────────────────────────
  private track!: HTMLElement;
  private thumb!: HTMLElement;
  private thumbSolidEl!: HTMLElement;
  private thumbClone!: HTMLElement; // cached — no querySelector in loop
  private thumbLensEl!: HTMLElement;
  private thumbInner!: HTMLElement;
  private cloneInner!: HTMLElement;
  private iconsEl!: HTMLElement;
  private iconOffEl!: HTMLElement;
  private iconOnEl!: HTMLElement;
  private trackLabelOnEl!: HTMLElement;
  private trackLabelOffEl!: HTMLElement;
  private readonly onResizeBound: () => void;

  // ── Filter ────────────────────────────────────────────────────────────────
  private filter?: FilterCacheResult;
  private filterId?: string;
  private filterRef = "";
  private specAlphaEl: SVGFEFuncAElement | null = null;
  private maxDisp = 0;
  private rafId: number | null = null;
  private lastFrameTime = 0;

  // ── Geometry ──────────────────────────────────────────────────────────────
  private geo!: { thumbTravel: number; restOffset: number };

  // ── Feature detection — computed once, never re-evaluated ─────────────────
  private static _useBackdrop: boolean | null = null;
  private static get useBackdrop(): boolean {
    if (this._useBackdrop === null) {
      this._useBackdrop = supportsSvgBackdropFilter();
    }
    return this._useBackdrop;
  }

  private static _injectStyles(): void {
    if (document.getElementById("lg-switch-base-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-switch-base-styles";
    style.textContent = `
      .lg-switch-track:focus-visible {
        outline: 2px solid #818cf8;
        outline-offset: 4px;
        box-shadow: 0 0 0 6px rgba(15, 23, 42, 0.22);
      }
      body[data-stage-backdrop="light"] .lg-switch-track {
        border-color: rgba(15, 23, 42, 0.22) !important;
      }
      body[data-stage-backdrop="light"] .lg-track-label-off {
        color: rgba(15, 23, 42, 0.72) !important;
      }
      body[data-stage-backdrop="light"] .lg-track-label-on {
        color: #FFFFFF !important;
      }
      @media (prefers-reduced-motion: reduce) {
        .lg-switch-track * {
          transition-duration: 0.01ms !important;
        }
      }
      .lg-switch-icons svg {
        width: 1em;
        height: 1em;
        display: block;
      }
    `;
    document.head.appendChild(style);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // CONSTRUCTOR
  // ─────────────────────────────────────────────────────────────────────────

  constructor(private readonly container: HTMLElement, options: SwitchOptions) {
    const thumbColor = options.thumbColor ?? "#ffffff";
    const lightThumb = isLightCssColor(thumbColor);

    this.cfg = {
      refractiveIndex: options.refractiveIndex ?? 1.5,
      glassThickness: options.glassThickness ?? 47,
      bezelWidth: options.bezelWidth ?? 19,
      refractionScale: options.refractionScale ?? 1.2,
      specularAlpha: options.specularAlpha ?? 0.5,
      trackWidth: options.trackWidth ?? 160,
      trackHeight: options.trackHeight ?? 67,
      thumbWidth: options.thumbWidth ?? 146,
      thumbHeight: options.thumbHeight ?? 92,
      thumbRadius: options.thumbRadius ?? 46,
      colorOff: toRGBA(options.colorOff, [255, 255, 255, 0.05]),
      colorOn: toRGBA(options.colorOn, [139, 92, 246, 0.5]),
      thumbColor,
      checked: options.checked ?? true,
      iconOff: options.iconOff ?? "",
      iconOn: options.iconOn ?? "",
      iconColorOff:
        options.iconColorOff ?? (lightThumb ? "#475569" : "#CBD5E1"),
      iconColorOn: options.iconColorOn ?? (lightThumb ? "#0F172A" : "#ffffff"),
      iconSize: options.iconSize ?? 20,
      trackLabelOff: options.trackLabelOff ?? "",
      trackLabelOn: options.trackLabelOn ?? "",
      ariaLabel: options.ariaLabel ?? "Toggle switch",
      onChange: options.onChange ?? (() => {}),
    };

    this.checked = this.cfg.checked;
    this.thumbRatio = this.checked ? 1 : 0;
    this.lastDetentSide = this.checked;

    const restScale = this.cfg.thumbHeight / this.cfg.thumbWidth;

    // Start at rest: solid primary color thumb (spGlass = 0).
    // Liquid Glass activates smoothly on hover or click/drag.
    this.spXr = new Spring(this.thumbRatio, ...SP_POS);
    this.spSc = new Spring(restScale, ...SP_SCALE);
    this.spGlass = new Spring(0, ...SP_GLASS);
    this.spTc = new Spring(this.thumbRatio, ...SP_COLOR);
    this.spSr = new Spring(0.65, ...SP_REFR);
    this.spStretch = new Spring(0, ...SP_STRETCH);

    this.spXr.setTarget(this.thumbRatio);
    this.spTc.setTarget(this.thumbRatio);
    this.spGlass.setTarget(0);

    this.onResizeBound = () => {
      if (!this.isDestroyed) {
        this._computeGeo();
        this._kick();
      }
    };

    LiquidGlassSwitch._injectStyles();
    this._buildDOM();
    this._computeGeo();
    this._buildFilter(); // async — ready for hover/click activation
    this._bindEvents();
    this._kick();
  }

  // ─────────────────────────────────────────────────────────────────────────
  // § 1  DOM CONSTRUCTION
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * Injects the switch DOM into this.container.
   *
   * Layer order inside .lg-switch-thumb (bottom → top):
   *   1. .lg-switch-thumb-solid      — solid button colour at rest (fades out on hover/press)
   *   2. .lg-switch-thumb-clone      — clone-world background (non-Backdrop browsers)
   *   3. .lg-switch-thumb-lens       — receives backdrop-filter url() when active
   *   4. .lg-switch-thumb-inner      — specular dome & glass bezel rim when active
   *   5. .lg-switch-icons            — OFF + ON icon pair, cross-faded by tc spring
   *   6. <svg>                       — placeholder; replaced by _buildFilter()
   */
  private _buildDOM(): void {
    const {
      trackWidth,
      trackHeight,
      thumbWidth,
      thumbHeight,
      thumbRadius,
      thumbColor,
      iconOff,
      iconOn,
      iconColorOff,
      iconColorOn,
      iconSize,
      trackLabelOff,
      trackLabelOn,
      ariaLabel,
    } = this.cfg;

    const iconOffOpacity = this.checked ? "0" : "1";
    const iconOnOpacity = this.checked ? "1" : "0";
    const iconOffScale = this.checked ? "0.8" : "1";
    const iconOnScale = this.checked ? "1" : "0.8";
    const labelFontSize = Math.max(
      9,
      Math.min(12, Math.round(trackHeight * 0.18))
    );
    const labelPad = Math.max(10, Math.round(trackHeight * 0.22));
    const restOffColor = resolveRestIconColor(iconColorOff, thumbColor);
    const restOnColor = resolveRestIconColor(iconColorOn, thumbColor);

    css(this.container, {
      position: "relative",
      display: "inline-block",
      boxSizing: "content-box",
    });

    this.container.innerHTML = `
          <div class="lg-switch-track"
            role="switch"
            tabindex="0"
            aria-checked="${this.checked ? "true" : "false"}"
            aria-label="${(ariaLabel || "Toggle switch").replace(/"/g, "&quot;")}"
            style="
            display:inline-block; position:relative; box-sizing:border-box;
            width:${trackWidth}px; height:${trackHeight}px;
            border-radius:${trackHeight / 2}px;
            cursor:pointer; overflow:visible;
            box-shadow:inset 0 2px 10px rgba(0,0,0,0.5);
            border:1px solid rgba(255,255,255,0.08);
            will-change:background-color,box-shadow,border-color;
            user-select:none; -webkit-tap-highlight-color:transparent;
          ">
            <div class="lg-switch-track-indicators" aria-hidden="true" style="
              position:absolute; inset:0; box-sizing:border-box;
              display:flex; align-items:center; justify-content:space-between;
              padding:0 ${labelPad}px;
              border-radius:inherit; overflow:hidden; pointer-events:none;
              z-index:2;
              font:700 ${labelFontSize}px/1 Inter, -apple-system, sans-serif;
              letter-spacing:0.08em; text-transform:uppercase;
            ">
              <span class="lg-track-label-on" style="
                color:rgba(255,255,255,0.86);
                text-shadow:0 1px 2px rgba(0,0,0,0.35);
                opacity:${this.checked ? "0.9" : "0"};
                transition:none;
              "></span>
              <span class="lg-track-label-off" style="
                color:rgba(255,255,255,0.48);
                opacity:${this.checked ? "0" : "0.75"};
                transition:none;
              "></span>
            </div>

            <div class="lg-switch-thumb" style="
              position:absolute; box-sizing:border-box;
              width:${thumbWidth}px; height:${thumbHeight}px;
              border-radius:${thumbRadius}px;
              top:${trackHeight / 2}px;
              transform:translateY(-50%) scale(${
                this.cfg.thumbHeight / this.cfg.thumbWidth
              });
              transform-origin:center center;
              cursor:grab; touch-action:none; user-select:none;
              background-color:transparent;
              box-shadow:
                0 6px 18px rgba(0,0,0,0.36),
                inset 0 1px 0 rgba(255,255,255,0.65);
              overflow:hidden;
              isolation:isolate;
              will-change:transform,left,box-shadow;
              z-index:10;
            ">
              <div class="lg-switch-thumb-solid" aria-hidden="true" style="
                position:absolute; inset:0; box-sizing:border-box;
                border-radius:inherit; pointer-events:none;
                z-index:1; background:${thumbColor}; opacity:1;
              "></div>

              <div class="lg-switch-thumb-clone" style="
                position:absolute; inset:0; box-sizing:border-box;
                overflow:hidden; border-radius:inherit;
                z-index:1; opacity:0; will-change:opacity;
                ${LiquidGlassSwitch.useBackdrop ? "display:none;" : ""}
              ">
                <div class="lg-switch-thumb-clone-inner" style="
                  position:absolute; top:0; left:0;
                  pointer-events:none; box-sizing:border-box;
                "></div>
              </div>

              <div class="lg-switch-thumb-lens" aria-hidden="true" style="
                position:absolute; inset:0; box-sizing:border-box;
                border-radius:inherit; z-index:2; pointer-events:none;
                background:linear-gradient(180deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.04) 55%, rgba(255,255,255,0.1) 100%);
                opacity:0;
              "></div>

              <div class="lg-switch-thumb-inner" aria-hidden="true" style="
                position:absolute; inset:0; box-sizing:border-box;
                border-radius:inherit; z-index:3; pointer-events:none;
                border:1px solid rgba(255,255,255,0.52);
                background:radial-gradient(circle at 50% 18%, rgba(255,255,255,0.32) 0%, rgba(255,255,255,0.06) 36%, transparent 72%);
                box-shadow:inset 0 1px 1px rgba(255,255,255,0.62), inset 0 -1px 1px rgba(0,0,0,0.16);
                opacity:0;
              "></div>

              <div class="lg-switch-icons" aria-hidden="true" style="
                position:absolute; inset:0; box-sizing:border-box;
                display:flex; align-items:center; justify-content:center;
                z-index:20; pointer-events:none;
                font-size:${iconSize}px; line-height:1; white-space:nowrap;
                transform-origin:center center;
              ">
                <div class="lg-icon-off" style="
                  position:absolute;
                  display:flex; align-items:center; justify-content:center; gap:5px;
                  color:${restOffColor};
                  opacity:${iconOffOpacity};
                  transform:scale(${iconOffScale});
                  transition:none;
                  will-change:opacity,transform;
                ">${iconOff}</div>

                <div class="lg-icon-on" style="
                  position:absolute;
                  display:flex; align-items:center; justify-content:center; gap:5px;
                  color:${restOnColor};
                  opacity:${iconOnOpacity};
                  transform:scale(${iconOnScale});
                  transition:none;
                  will-change:opacity,transform;
                ">${iconOn}</div>
              </div>

              <svg style="position:absolute;width:0;height:0;overflow:hidden;"
                   aria-hidden="true">
                <defs></defs>
              </svg>
            </div>
          </div>`;

    this.track = this.container.querySelector(".lg-switch-track")!;
    this.thumb = this.container.querySelector(".lg-switch-thumb")!;
    this.thumbSolidEl = this.container.querySelector(".lg-switch-thumb-solid")!;
    this.thumbClone = this.container.querySelector(".lg-switch-thumb-clone")!;
    this.thumbLensEl = this.container.querySelector(".lg-switch-thumb-lens")!;
    this.thumbInner = this.container.querySelector(".lg-switch-thumb-inner")!;
    this.cloneInner = this.container.querySelector(
      ".lg-switch-thumb-clone-inner"
    )!;
    this.iconsEl = this.container.querySelector(".lg-switch-icons")!;
    this.iconOffEl = this.container.querySelector(".lg-icon-off")!;
    this.iconOnEl = this.container.querySelector(".lg-icon-on")!;
    this.trackLabelOnEl = this.container.querySelector(".lg-track-label-on")!;
    this.trackLabelOffEl = this.container.querySelector(".lg-track-label-off")!;
    this.trackLabelOnEl.textContent = trackLabelOn ?? "";
    this.trackLabelOffEl.textContent = trackLabelOff ?? "";
  }

  // ─────────────────────────────────────────────────────────────────────────
  // § 2  GEOMETRY
  // ─────────────────────────────────────────────────────────────────────────

  private _computeGeo(): void {
    const { trackWidth, trackHeight, thumbWidth, thumbHeight } = this.cfg;
    const restScale = thumbHeight / thumbWidth;
    const ro = ((1 - restScale) * thumbWidth) / 2;
    const tr =
      trackWidth - trackHeight - (thumbWidth - thumbHeight) * restScale;
    this.geo = { thumbTravel: tr, restOffset: ro };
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
      backdrop: { blur: 0.4, saturation: 4.5, brightness: 1.08 },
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

    if (LiquidGlassSwitch.useBackdrop) {
      this.filterRef = `url(#${this.filterId})`;
    } else {
      this.cloneInner.style.filter = `url(#${this.filterId})`;
      this.cloneInner.style.background = MathUtils.resolveBackdropBackground(
        this.container
      );
      this.filterRef = "blur(8px) saturate(160%)";
    }

    this._kick();
  }

  // ─────────────────────────────────────────────────────────────────────────
  // § 4  SPRING LOOP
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

    const { trackWidth, trackHeight, thumbWidth, thumbHeight } = this.cfg;
    const { thumbTravel, restOffset } = this.geo;

    // ── Spring targets ────────────────────────────────────────────────────
    if (!this.isPressed) {
      this.spXr.setTarget(this.checked ? 1 : 0);
    }
    if (!this.isPressed || performance.now() - this.lastPointerTs > 36) {
      this.spStretch.setTarget(0);
    }
    this.spTc.setTarget(
      this.isPressed ? (this.thumbRatio > 0.5 ? 1 : 0) : this.checked ? 1 : 0
    );

    // ── Sub-step springs safely at <= 1/60s ───────────────────────────────
    let remaining = rawDt;
    let xr = this.spXr.getValue();
    let sc = this.spSc.getValue();
    let glass = this.spGlass.getValue();
    let tc = this.spTc.getValue();
    let sr = this.spSr.getValue();
    let stretch = this.spStretch.getValue();

    while (remaining > 0.0005) {
      const step = Math.min(remaining, 1 / 60);
      xr = this.spXr.update(step);
      sc = this.spSc.update(step);
      glass = this.spGlass.update(step);
      tc = this.spTc.update(step);
      sr = this.spSr.update(step);
      stretch = this.spStretch.update(step);
      remaining -= step;
    }

    const g = Math.max(0, Math.min(1, glass));

    // ── Thumb position & squash/stretch ───────────────────────────────────
    const restScale = thumbHeight / thumbWidth;
    const tx =
      -restOffset +
      (trackHeight - thumbHeight * restScale) / 2 +
      xr * thumbTravel;
    const sx = sc * (1 + stretch);
    const sy = sc * (1 - stretch * 0.45);

    this.thumb.style.left = `${tx}px`;
    this.thumb.style.transform = `translateY(-50%) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

    // Crossfade solid rest button <-> crystal refractive Liquid Glass
    const solidAlpha = 1 - g * 0.92;
    this.thumbSolidEl.style.opacity = solidAlpha.toFixed(3);
    this.thumbLensEl.style.opacity = g.toFixed(3);
    this.thumbInner.style.opacity = g.toFixed(3);

    if (this.filterRef) {
      const bf = g > 0.02 ? this.filterRef : "none";
      this.thumbLensEl.style.backdropFilter = bf;
      (this.thumbLensEl.style as unknown as Record<string, string>).webkitBackdropFilter =
        bf;
    }

    this.thumb.style.boxShadow = this.isPressed
      ? "0 4px 22px rgba(0,0,0,0.18)," +
        "inset 2px 7px 24px rgba(0,0,0,0.09)," +
        "inset -2px -7px 24px rgba(255,255,255,0.18)"
      : g > 0.25
        ? "0 10px 30px rgba(0,0,0,0.34)," +
          "inset 0 1px 1px rgba(255,255,255,0.65)"
        : "0 6px 18px rgba(0,0,0,0.36)," +
          "inset 0 1px 0 rgba(255,255,255,0.65)";

    // Counter-scale thumb icon layer so icons stay crisp during squish/stretch
    const invSx = 1 / Math.max(0.42, sx);
    const invSy = 1 / Math.max(0.42, sy);
    this.iconsEl.style.transform = `scale(${invSx.toFixed(4)}, ${invSy.toFixed(4)})`;
    this.iconsEl.style.filter =
      g > 0.35 ? "drop-shadow(0 1px 4px rgba(0,0,0,0.38))" : "none";

    const offRestColor = resolveRestIconColor(
      this.cfg.iconColorOff,
      this.cfg.thumbColor
    );
    const onRestColor = resolveRestIconColor(
      this.cfg.iconColorOn,
      this.cfg.thumbColor
    );
    this.iconOffEl.style.color =
      g > 0.35
        ? `color-mix(in srgb, ${this.cfg.iconColorOff} 25%, #ffffff)`
        : offRestColor;
    this.iconOnEl.style.color =
      g > 0.35
        ? `color-mix(in srgb, ${this.cfg.iconColorOn} 20%, #ffffff)`
        : onRestColor;

    // Gliding specular highlight across the thumb rim when glass is active
    const spotX = 22 + xr * 56;
    this.thumbInner.style.background = `radial-gradient(circle at ${spotX.toFixed(
      1
    )}% 18%, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.07) 36%, transparent 72%)`;

    // ── Clone opacity — active only during glass hover/press ──────────────
    this.thumbClone.style.opacity = (g * (1 - solidAlpha)).toFixed(3);

    // ── Track colour, border tint & ambient glow ──────────────────────────
    const [offR, offG, offB, offA] = this.cfg.colorOff;
    const [onR, onG, onB, onA] = this.cfg.colorOn;
    const r = Math.round(offR + (onR - offR) * tc);
    const gCol = Math.round(offG + (onG - offG) * tc);
    const b = Math.round(offB + (onB - offB) * tc);
    const a = (offA + (onA - offA) * tc).toFixed(3);
    this.track.style.backgroundColor = `rgba(${r},${gCol},${b},${a})`;

    const borderR = Math.round(255 + (onR - 255) * tc);
    const borderG = Math.round(255 + (onG - 255) * tc);
    const borderB = Math.round(255 + (onB - 255) * tc);
    const borderA = (0.09 + 0.34 * tc).toFixed(3);
    this.track.style.borderColor = `rgba(${borderR},${borderG},${borderB},${borderA})`;

    const glowBlur = (24 * tc).toFixed(1);
    const glowAlpha = (0.28 * tc).toFixed(3);
    this.track.style.boxShadow =
      `inset 0 2px 10px rgba(0,0,0,0.48), inset 0 -1px 1px rgba(255,255,255,${(
        0.08 +
        0.12 * tc
      ).toFixed(3)}), 0 0 ${glowBlur}px rgba(${onR},${onG},${onB},${glowAlpha})`;

    // ── Track state labels ────────────────────────────────────────────────
    this.trackLabelOnEl.style.opacity = Math.max(
      0,
      ((tc - 0.35) / 0.65) * 0.92
    ).toFixed(3);
    this.trackLabelOffEl.style.opacity = Math.max(
      0,
      ((0.65 - tc) / 0.65) * 0.78
    ).toFixed(3);

    // ── Icon cross-fade ───────────────────────────────────────────────────
    this.iconOffEl.style.opacity = (1 - tc).toFixed(3);
    this.iconOffEl.style.transform = `scale(${(0.8 + 0.2 * (1 - tc)).toFixed(
      3
    )})`;
    this.iconOnEl.style.opacity = tc.toFixed(3);
    this.iconOnEl.style.transform = `scale(${(0.8 + 0.2 * tc).toFixed(3)})`;

    // ── Refraction scale + per-channel dispersion ─────────────────────────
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

    // ── Clone-world offset ────────────────────────────────────────────────
    if (!LiquidGlassSwitch.useBackdrop) {
      const aR = this.container.getBoundingClientRect();
      const cl = (aR.width - trackWidth) / 2;
      const ct = (aR.height - trackHeight) / 2;
      css(this.cloneInner, {
        width: `${aR.width}px`,
        height: `${aR.height}px`,
        transform: `translate(${-(cl + tx)}px,${-(
          ct +
          (trackHeight / 2 - thumbHeight / 2)
        )}px)`,
      });
      this.cloneInner.style.setProperty(
        "--lg-switch-track-color",
        `rgba(${r},${gCol},${b},${a})`
      );
      this.cloneInner.style.setProperty("--lg-track-left", `${cl}px`);
      this.cloneInner.style.setProperty("--lg-track-top", `${ct}px`);
    }

    // ── Loop control ──────────────────────────────────────────────────────
    const settled =
      this.spXr.isSettled() &&
      this.spSc.isSettled() &&
      this.spGlass.isSettled() &&
      this.spTc.isSettled() &&
      this.spSr.isSettled() &&
      this.spStretch.isSettled();

    this.rafId =
      settled || this.isDestroyed
        ? null
        : requestAnimationFrame((nextNow) => this._loop(nextNow));
  }

  // ─────────────────────────────────────────────────────────────────────────
  // § 5  POINTER & KEYBOARD EVENTS
  // ─────────────────────────────────────────────────────────────────────────

  private _bindEvents(): void {
    const restScale = this.cfg.thumbHeight / this.cfg.thumbWidth;
    const hoverScale = Math.min(0.9, restScale + (0.9 - restScale) * 0.34);

    const applyInteractiveTargets = () => {
      if (this.isPressed) {
        this.spSc.setTarget(0.9);
        this.spGlass.setTarget(1);
        this.spSr.setTarget(1.22);
      } else if (this.isHovered) {
        this.spSc.setTarget(hoverScale);
        this.spGlass.setTarget(1);
        this.spSr.setTarget(0.98);
        this.spStretch.setTarget(0);
      } else {
        this.spSc.setTarget(restScale);
        this.spGlass.setTarget(0);
        this.spSr.setTarget(0.65);
        this.spStretch.setTarget(0);
      }
    };

    const commitToggle = (nextChecked: boolean, withBounce = false) => {
      if (this.checked === nextChecked) return;
      this.checked = nextChecked;
      this.track.setAttribute("aria-checked", String(this.checked));
      if (withBounce) {
        this.spSc.setValue(restScale * 0.9);
        this.spSr.setValue(1.32);
        if (!this.isHovered && !this.isPressed) {
          this.spGlass.setValue(1);
          this.spGlass.setTarget(0);
        }
      }
      this.cfg.onChange(this.checked);
      this._kick();
    };

    // ── Down ─────────────────────────────────────────────────────────────
    const onDown = (clientX: number) => {
      if (this.isDestroyed) return;
      this.isPressed = true;
      this.dragStartX = clientX;
      this.lastPointerX = clientX;
      this.lastPointerTs = performance.now();
      this.thumbRatio = this.checked ? 1 : 0;
      this.lastDetentSide = this.checked;
      this.thumb.style.cursor = "grabbing";
      applyInteractiveTargets();
      this._kick();
    };

    // ── Move ─────────────────────────────────────────────────────────────
    const onMove = (clientX: number) => {
      if (!this.isPressed || this.isDestroyed) return;
      const now = performance.now();
      const dtMs = Math.max(4, now - this.lastPointerTs);
      const vx = Math.abs(clientX - this.lastPointerX) / dtMs;
      this.lastPointerX = clientX;
      this.lastPointerTs = now;
      this.spStretch.setTarget(Math.min(0.16, vx * 0.08));

      const base = this.checked ? 1 : 0;
      const raw = base + (clientX - this.dragStartX) / this.geo.thumbTravel;
      const clamped = Math.min(1, Math.max(0, raw));
      const overshoot = raw < 0 ? -raw : raw > 1 ? raw - 1 : 0;
      this.thumbRatio = clamped + ((raw < 0 ? 1 : -1) * overshoot) / 22;

      const side = this.thumbRatio > 0.5;
      if (side !== this.lastDetentSide) {
        this.lastDetentSide = side;
        this.spSc.setValue(this.spSc.getValue() * 0.93);
        this.spSr.setValue(1.45);
        this.track.setAttribute("aria-checked", String(side));
      }

      this.spXr.setTarget(this.thumbRatio);
      this._kick();
    };

    // ── Up ───────────────────────────────────────────────────────────────
    const onUp = (clientX: number, pointerType?: string) => {
      if (!this.isPressed || this.isDestroyed) return;
      this.isPressed = false;
      if (pointerType === "touch") {
        this.isHovered = false;
      }
      this.thumb.style.cursor = "grab";
      const wasDrag = Math.abs(clientX - this.dragStartX) >= 4;
      this.checked = wasDrag ? this.thumbRatio > 0.5 : !this.checked;
      this.track.setAttribute("aria-checked", String(this.checked));
      applyInteractiveTargets();
      this.cfg.onChange(this.checked);
      this._kick();
    };

    // Hover optics across the switch control (thumb sits inside track)
    this.track.addEventListener("pointerenter", (e) => {
      if (this.isDestroyed || e.pointerType === "touch") return;
      this.isHovered = true;
      if (!this.isPressed) {
        applyInteractiveTargets();
        this._kick();
      }
    });
    this.track.addEventListener("pointerleave", () => {
      if (this.isDestroyed) return;
      this.isHovered = false;
      if (!this.isPressed) {
        applyInteractiveTargets();
        this._kick();
      }
    });

    // ── Pointer events with capture ───────────────────────────────────────
    this.thumb.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.track.focus({ preventScroll: true });
      try {
        this.thumb.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic environments
      }
      onDown(e.clientX);
    });
    this.thumb.addEventListener("pointermove", (e) => onMove(e.clientX));
    this.thumb.addEventListener("pointerup", (e) =>
      onUp(e.clientX, e.pointerType)
    );
    this.thumb.addEventListener("pointercancel", (e) =>
      onUp(e.clientX, e.pointerType)
    );

    // ── Track tap — toggle when clicking outside the thumb ────────────────
    this.track.addEventListener("click", (e) => {
      if (this.isDestroyed || this.isPressed) return;
      const path = e.composedPath() as EventTarget[];
      if (!path.includes(this.thumb)) {
        commitToggle(!this.checked, true);
      }
    });

    // ── Keyboard accessibility (Space, Enter, Arrow keys) ─────────────────
    this.track.addEventListener("keydown", (e) => {
      if (this.isDestroyed) return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        commitToggle(!this.checked, true);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        e.preventDefault();
        commitToggle(false, true);
      } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        e.preventDefault();
        commitToggle(true, true);
      }
    });

    window.addEventListener("resize", this.onResizeBound);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // § 6  PUBLIC API
  // ─────────────────────────────────────────────────────────────────────────

  /** Animate to a new checked state programmatically. */
  setChecked(v: boolean): void {
    if (this.isDestroyed) return;
    this.checked = v;
    this.track.setAttribute("aria-checked", String(this.checked));
    this._kick();
  }

  /** Read the current checked state. */
  isChecked(): boolean {
    return this.checked;
  }

  /**
   * Swap the icon markup at runtime without rebuilding the whole switch.
   */
  setIcons(iconOff: string, iconOn: string): void {
    if (this.isDestroyed) return;
    this.cfg.iconOff = iconOff;
    this.cfg.iconOn = iconOn;
    this.iconOffEl.innerHTML = iconOff;
    this.iconOnEl.innerHTML = iconOn;
  }

  /**
   * Update visual & optical options in place without tearing down the DOM or
   * interrupting active spring animations.
   */
  updateOptions(partial: Partial<SwitchOptions>): void {
    if (this.isDestroyed) return;
    if (partial.colorOff !== undefined) {
      this.cfg.colorOff = toRGBA(partial.colorOff, this.cfg.colorOff);
    }
    if (partial.colorOn !== undefined) {
      this.cfg.colorOn = toRGBA(partial.colorOn, this.cfg.colorOn);
    }
    if (partial.thumbColor !== undefined) {
      this.cfg.thumbColor = partial.thumbColor;
      this.thumbSolidEl.style.background = partial.thumbColor;
    }
    if (partial.iconOff !== undefined) {
      this.cfg.iconOff = partial.iconOff;
      this.iconOffEl.innerHTML = partial.iconOff;
    }
    if (partial.iconOn !== undefined) {
      this.cfg.iconOn = partial.iconOn;
      this.iconOnEl.innerHTML = partial.iconOn;
    }
    if (partial.iconColorOff !== undefined) {
      this.cfg.iconColorOff = partial.iconColorOff;
    }
    if (partial.iconColorOn !== undefined) {
      this.cfg.iconColorOn = partial.iconColorOn;
    }
    if (partial.iconSize !== undefined) {
      this.cfg.iconSize = partial.iconSize;
      this.iconsEl.style.fontSize = `${partial.iconSize}px`;
    }
    if (partial.trackLabelOff !== undefined) {
      this.cfg.trackLabelOff = partial.trackLabelOff;
      this.trackLabelOffEl.textContent = partial.trackLabelOff;
    }
    if (partial.trackLabelOn !== undefined) {
      this.cfg.trackLabelOn = partial.trackLabelOn;
      this.trackLabelOnEl.textContent = partial.trackLabelOn;
    }
    if (partial.ariaLabel !== undefined) {
      this.cfg.ariaLabel = partial.ariaLabel;
      this.track.setAttribute("aria-label", partial.ariaLabel);
    }
    if (partial.refractionScale !== undefined) {
      this.cfg.refractionScale = partial.refractionScale;
    }
    if (partial.specularAlpha !== undefined) {
      this.cfg.specularAlpha = partial.specularAlpha;
      this.specAlphaEl?.setAttribute("slope", String(partial.specularAlpha));
    }
    if (partial.checked !== undefined && partial.checked !== this.checked) {
      this.checked = partial.checked;
      this.track.setAttribute("aria-checked", String(this.checked));
    }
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
