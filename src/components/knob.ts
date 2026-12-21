/**
 * LiquidGlassKnob
 *
 * Circular dome lens (radial circle SDF refraction) that users drag radially
 * to adjust a value, refracting radial tick marks beneath the glass rim while
 * the specular highlight dynamically tracks the rotation angle.
 */

import type {
  KnobOptions,
  FilterCacheResult,
  ResolvedSurfaceFilterOptions,
} from "../types/Types.ts";
import { buildGlassFilterAsync, releaseFilterResult } from "./filters.ts";
import {
  isLightCssColor,
  resolveContrastForeground,
} from "../core/ComponentUtils.ts";
import {
  computeChromaticScales,
  supportsSvgBackdropFilter,
} from "../core/OpticsMath.ts";
import { Spring } from "../core/Spring.ts";

const SP_ANGLE = [540, 40] as const;
const SP_PRESS = [1200, 64] as const;
const SP_REFR = [180, 14] as const;
const SP_GLASS = [380, 24] as const;

function css(el: HTMLElement, props: Partial<CSSStyleDeclaration>): void {
  Object.assign(el.style, props);
}

interface InternalKnobConfig {
  value: number;
  min: number;
  max: number;
  step: number;
  size: number;
  startAngle: number;
  endAngle: number;
  tickCount: number;
  showTicks: boolean;
  showValue: boolean;
  unit: string;
  label: string;
  accentColor: string;
  thumbColor?: string;
  refractiveIndex: number;
  glassThickness: number;
  bezelWidth: number;
  refractionScale: number;
  specularAlpha: number;
  aberration: number;
  ariaLabel: string;
  onChange: (value: number) => void;
  onCommit: (value: number) => void;
}

export class LiquidGlassKnob {
  private readonly cfg: InternalKnobConfig;
  private value: number;
  private isDragging = false;
  private isHovered = false;
  private isDestroyed = false;
  private dragStartY = 0;
  private dragStartRatio = 0;
  private prevRatio = 0;
  private wheelCommitTimer: number | null = null;

  private spAngle: Spring;
  private spPress: Spring;
  private spRefr: Spring;
  private spGlass: Spring;

  private stageEl!: HTMLElement;
  private ticksSvg!: SVGSVGElement;
  private tickLines: SVGLineElement[] = [];
  private arcActiveEl?: SVGPathElement;
  private domeEl!: HTMLElement;
  private domeSolidEl!: HTMLElement;
  private lensEl!: HTMLElement;
  private rimEl!: HTMLElement;
  private dialHandEl!: HTMLElement;
  private pipEl!: HTMLElement;
  private readoutEl!: HTMLElement;
  private labelEl!: HTMLElement;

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
    if (document.getElementById("lg-knob-base-styles")) return;
    const style = document.createElement("style");
    style.id = "lg-knob-base-styles";
    style.textContent = `
      .lg-knob-stage:focus-visible {
        outline: 2px solid #818cf8;
        outline-offset: 8px;
        border-radius: 50%;
        box-shadow: 0 0 0 10px rgba(15, 23, 42, 0.14);
      }
      body[data-stage-backdrop="light"] .lg-knob-label {
        color: rgba(15, 23, 42, 0.78) !important;
      }
      body[data-stage-backdrop="light"] .lg-knob-recess {
        fill: rgba(255, 255, 255, 0.62) !important;
        stroke: rgba(15, 23, 42, 0.18) !important;
      }
      body[data-stage-backdrop="light"] .lg-knob-arc-track {
        stroke: rgba(15, 23, 42, 0.16) !important;
      }
      body[data-stage-backdrop="light"] .lg-knob-scale-ring {
        stroke: rgba(15, 23, 42, 0.2) !important;
      }
      @media (prefers-reduced-motion: reduce) {
        .lg-knob-stage * {
          transition-duration: 0.01ms !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  constructor(
    private readonly container: HTMLElement,
    options: KnobOptions = {}
  ) {
    const min = options.min ?? 0;
    const max = Math.max(min + 1e-4, options.max ?? 100);
    this.cfg = {
      value: options.value ?? 50,
      min,
      max,
      step: options.step ?? 1,
      size: options.size ?? 132,
      startAngle: options.startAngle ?? -135,
      endAngle: options.endAngle ?? 135,
      tickCount: Math.max(3, Math.round(options.tickCount ?? 25)),
      showTicks: options.showTicks ?? true,
      showValue: options.showValue ?? true,
      unit: options.unit ?? "%",
      label: options.label ?? "Gain",
      accentColor: options.accentColor ?? "#818cf8",
      thumbColor: options.thumbColor,
      refractiveIndex: options.refractiveIndex ?? 1.75,
      glassThickness: options.glassThickness ?? 95,
      bezelWidth: options.bezelWidth ?? 26,
      refractionScale: options.refractionScale ?? 1.45,
      specularAlpha: options.specularAlpha ?? 0.7,
      aberration: options.aberration ?? 0.45,
      ariaLabel: options.ariaLabel ?? options.label ?? "Rotary dial",
      onChange: options.onChange ?? (() => {}),
      onCommit: options.onCommit ?? (() => {}),
    };

    this.value = this._snapValue(this.cfg.value);
    const ratio = this._valueToRatio(this.value);
    this.prevRatio = ratio;
    const initialAngle = this._ratioToAngle(ratio);

    this.spAngle = new Spring(initialAngle, ...SP_ANGLE);
    this.spPress = new Spring(1, ...SP_PRESS);
    this.spRefr = new Spring(0.88, ...SP_REFR);
    this.spGlass = new Spring(this.cfg.thumbColor ? 0 : 1, ...SP_GLASS);

    LiquidGlassKnob._injectStyles();
    this._buildDOM();
    this._applyVisualAngle(initialAngle, 1, this.spGlass.getValue());
    this._syncAria();
    this._buildFilter();
    this._bindEvents();
  }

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

  private _ratioToAngle(r: number): number {
    return this.cfg.startAngle + r * (this.cfg.endAngle - this.cfg.startAngle);
  }

  private _formatReadout(val: number): string {
    const step = this.cfg.step;
    const decimals =
      step > 0 && String(step).includes(".")
        ? Math.min(3, String(step).split(".")[1].length)
        : 0;
    const text =
      decimals > 0 ? val.toFixed(decimals) : String(Math.round(val * 10) / 10);
    return `${text}${this.cfg.unit}`;
  }

  private _syncAria(): void {
    if (!this.stageEl) return;
    this.stageEl.setAttribute("aria-valuemin", String(this.cfg.min));
    this.stageEl.setAttribute("aria-valuemax", String(this.cfg.max));
    this.stageEl.setAttribute("aria-valuenow", String(this.value));
    this.stageEl.setAttribute("aria-valuetext", this._formatReadout(this.value));
  }

  private _buildDOM(): void {
    const { size, tickCount, showTicks, showValue, label, ariaLabel } = this.cfg;
    const stagePad = 32;
    const stageSize = size + stagePad * 2;
    const cx = stageSize / 2;
    const cy = stageSize / 2;

    css(this.container, {
      position: "relative",
      display: "inline-flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "10px",
      boxSizing: "content-box",
      userSelect: "none",
    });

    this.container.innerHTML = "";
    this.tickLines = [];

    const stageEl = document.createElement("div");
    stageEl.className = "lg-knob-stage";
    stageEl.setAttribute("role", "slider");
    stageEl.tabIndex = 0;
    stageEl.setAttribute("aria-label", ariaLabel);
    css(stageEl, {
      position: "relative",
      width: `${stageSize}px`,
      height: `${stageSize}px`,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      cursor: "grab",
      touchAction: "none",
      userSelect: "none",
    });

    // Underlay dial recess + radial ticks sitting partially beneath the dome rim
    // so the circular glass bezel visibly refracts & magnifies them.
    const ticksSvg = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg"
    );
    ticksSvg.setAttribute("viewBox", `0 0 ${stageSize} ${stageSize}`);
    ticksSvg.setAttribute("width", String(stageSize));
    ticksSvg.setAttribute("height", String(stageSize));
    ticksSvg.setAttribute("aria-hidden", "true");
    css(ticksSvg as unknown as HTMLElement, {
      position: "absolute",
      inset: "0",
      pointerEvents: "none",
      zIndex: "1",
      overflow: "visible",
    });

    const recessRing = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "circle"
    );
    recessRing.setAttribute("cx", String(cx));
    recessRing.setAttribute("cy", String(cy));
    recessRing.setAttribute("r", String(size / 2 + 12));
    recessRing.setAttribute("class", "lg-knob-recess");
    recessRing.setAttribute("fill", "rgba(10, 12, 22, 0.42)");
    recessRing.setAttribute("stroke", "rgba(255, 255, 255, 0.1)");
    recessRing.setAttribute("stroke-width", "1");
    ticksSvg.appendChild(recessRing);

    const innerScaleRing = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "circle"
    );
    innerScaleRing.setAttribute("class", "lg-knob-scale-ring");
    innerScaleRing.setAttribute("cx", String(cx));
    innerScaleRing.setAttribute("cy", String(cy));
    innerScaleRing.setAttribute("r", String(Math.max(18, size / 2 - 14)));
    innerScaleRing.setAttribute("fill", "none");
    innerScaleRing.setAttribute("stroke", "rgba(255, 255, 255, 0.14)");
    innerScaleRing.setAttribute("stroke-width", "1.2");
    innerScaleRing.setAttribute("stroke-dasharray", "3 5");
    ticksSvg.appendChild(innerScaleRing);

    const arcRadius = size / 2 - 4;
    const arcTrack = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "path"
    );
    arcTrack.setAttribute("class", "lg-knob-arc-track");
    arcTrack.setAttribute(
      "d",
      this._describeArc(cx, cy, arcRadius, this.cfg.startAngle, this.cfg.endAngle)
    );
    arcTrack.setAttribute("fill", "none");
    arcTrack.setAttribute("stroke", "rgba(255, 255, 255, 0.12)");
    arcTrack.setAttribute("stroke-width", "4");
    arcTrack.setAttribute("stroke-linecap", "round");
    ticksSvg.appendChild(arcTrack);

    const arcActive = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "path"
    );
    arcActive.setAttribute("fill", "none");
    arcActive.setAttribute("stroke", this.cfg.accentColor);
    arcActive.setAttribute("stroke-width", "4.5");
    arcActive.setAttribute("stroke-linecap", "round");
    arcActive.style.filter = `drop-shadow(0 0 6px ${this.cfg.accentColor})`;
    ticksSvg.appendChild(arcActive);
    this.arcActiveEl = arcActive;

    // Radial tick marks spanning across the glass bezel boundary (inner r inside rim, outer r just outside)
    const rInner = Math.max(14, size / 2 - 16);
    const rOuterMajor = size / 2 + 17;
    const rOuterMinor = size / 2 + 11;

    for (let i = 0; i < tickCount; i++) {
      const t = tickCount > 1 ? i / (tickCount - 1) : 0;
      const deg = this._ratioToAngle(t);
      const rad = ((deg - 90) * Math.PI) / 180;
      const isMajor = i === 0 || i === tickCount - 1 || i % 4 === 0;
      const r2 = isMajor ? rOuterMajor : rOuterMinor;

      const line = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "line"
      );
      line.setAttribute("x1", (cx + rInner * Math.cos(rad)).toFixed(2));
      line.setAttribute("y1", (cy + rInner * Math.sin(rad)).toFixed(2));
      line.setAttribute("x2", (cx + r2 * Math.cos(rad)).toFixed(2));
      line.setAttribute("y2", (cy + r2 * Math.sin(rad)).toFixed(2));
      line.setAttribute("stroke-width", isMajor ? "2.4" : "1.5");
      line.setAttribute("stroke-linecap", "round");
      line.setAttribute("stroke", "rgba(255, 255, 255, 0.28)");
      line.style.display = showTicks ? "" : "none";
      ticksSvg.appendChild(line);
      this.tickLines.push(line);
    }

    // Circular dome glass lens (LiquidGlassCircle radial refraction)
    // backdrop-filter is applied directly onto domeEl (no isolation: isolate) so the
    // lens samples and refracts elements behind the dome instead of its own fill.
    const domeEl = document.createElement("div");
    domeEl.className = "lg-knob-dome";
    css(domeEl, {
      position: "relative",
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: "50%",
      zIndex: "2",
      overflow: "hidden",
      background:
        "radial-gradient(circle at 50% 35%, rgba(255,255,255,0.085) 0%, rgba(255,255,255,0.015) 66%, rgba(255,255,255,0.06) 100%)",
      boxShadow:
        "0 14px 36px rgba(0, 0, 0, 0.36), inset 0 1px 1.5px rgba(255, 255, 255, 0.55), inset 0 -2px 4px rgba(0, 0, 0, 0.14)",
      willChange: "transform",
    });

    const hasSolidRest = Boolean(this.cfg.thumbColor);
    const domeSolidEl = document.createElement("div");
    domeSolidEl.setAttribute("aria-hidden", "true");
    css(domeSolidEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "50%",
      pointerEvents: "none",
      zIndex: "1",
      background: this.cfg.thumbColor ?? "transparent",
      opacity: hasSolidRest ? "1" : "0",
    });

    const lensEl = document.createElement("div");
    lensEl.setAttribute("aria-hidden", "true");
    css(lensEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "50%",
      pointerEvents: "none",
      zIndex: "1",
    });
    if (!LiquidGlassKnob.useBackdrop && !hasSolidRest) {
      domeEl.style.backdropFilter = "blur(8px) saturate(155%) brightness(1.12)";
      (domeEl.style as any).webkitBackdropFilter =
        "blur(8px) saturate(155%) brightness(1.12)";
    }

    const rimEl = document.createElement("div");
    rimEl.setAttribute("aria-hidden", "true");
    css(rimEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "50%",
      pointerEvents: "none",
      zIndex: "2",
      border: "1px solid rgba(255, 255, 255, 0.34)",
      background:
        "radial-gradient(circle at 50% 14%, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.07) 44%, transparent 72%)",
      opacity: hasSolidRest ? "0" : "1",
    });

    // Rotating dial hand + indicator pip inside the dome
    const dialHandEl = document.createElement("div");
    dialHandEl.setAttribute("aria-hidden", "true");
    css(dialHandEl, {
      position: "absolute",
      inset: "0",
      borderRadius: "50%",
      pointerEvents: "none",
      zIndex: "3",
    });

    const pipEl = document.createElement("div");
    const pipSize = Math.max(8, Math.round(size * 0.075));
    css(pipEl, {
      position: "absolute",
      top: `${Math.max(10, Math.round(size * 0.11))}px`,
      left: "50%",
      width: `${pipSize}px`,
      height: `${pipSize * 2.1}px`,
      transform: "translateX(-50%)",
      borderRadius: "999px",
      background:
        hasSolidRest && isLightCssColor(this.cfg.thumbColor!)
          ? this.cfg.accentColor
          : `linear-gradient(180deg, #FFFFFF 0%, ${this.cfg.accentColor} 100%)`,
      boxShadow: `0 0 12px ${this.cfg.accentColor}, 0 1px 2px rgba(0, 0, 0, 0.45)`,
    });
    dialHandEl.appendChild(pipEl);

    const restReadoutColor = this.cfg.thumbColor
      ? resolveContrastForeground("#FFFFFF", this.cfg.thumbColor, 4.5)
      : "rgba(255, 255, 255, 0.94)";

    // Subtle concentric readout badge at the center of the dome
    const readoutEl = document.createElement("div");
    readoutEl.textContent = this._formatReadout(this.value);
    css(readoutEl, {
      position: "absolute",
      inset: "0",
      display: showValue ? "flex" : "none",
      alignItems: "center",
      justifyContent: "center",
      pointerEvents: "none",
      zIndex: "4",
      font: `700 ${Math.max(13, Math.round(size * 0.155))}px/1 'JetBrains Mono', ui-monospace, monospace`,
      letterSpacing: "-0.02em",
      color: restReadoutColor,
      textShadow: hasSolidRest ? "none" : "0 2px 10px rgba(0, 0, 0, 0.48)",
      fontVariantNumeric: "tabular-nums",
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

    domeEl.append(domeSolidEl, lensEl, rimEl, dialHandEl, readoutEl, placeholderSvg);
    stageEl.append(ticksSvg, domeEl);

    const labelEl = document.createElement("div");
    labelEl.className = "lg-knob-label";
    labelEl.textContent = label;
    css(labelEl, {
      display: label ? "block" : "none",
      font: "600 12px/1.2 'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      letterSpacing: "0.08em",
      textTransform: "uppercase",
      color: "rgba(255, 255, 255, 0.65)",
      textAlign: "center",
    });

    this.container.append(stageEl, labelEl);

    this.stageEl = stageEl;
    this.ticksSvg = ticksSvg;
    this.domeEl = domeEl;
    this.domeSolidEl = domeSolidEl;
    this.lensEl = lensEl;
    this.rimEl = rimEl;
    this.dialHandEl = dialHandEl;
    this.pipEl = pipEl;
    this.readoutEl = readoutEl;
    this.labelEl = labelEl;
  }

  private _describeArc(
    cx: number,
    cy: number,
    r: number,
    startDeg: number,
    endDeg: number
  ): string {
    const span = endDeg - startDeg;
    if (Math.abs(span) < 0.01) return "";
    const startRad = ((startDeg - 90) * Math.PI) / 180;
    const endRad = ((endDeg - 90) * Math.PI) / 180;
    const x1 = cx + r * Math.cos(startRad);
    const y1 = cy + r * Math.sin(startRad);
    const x2 = cx + r * Math.cos(endRad);
    const y2 = cy + r * Math.sin(endRad);
    const largeArc = Math.abs(span) > 180 ? 1 : 0;
    const sweep = span >= 0 ? 1 : 0;
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} ${sweep} ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }

  private async _buildFilter(): Promise<void> {
    const token = ++this.filterBuildToken;
    const size = Math.max(48, Math.round(this.cfg.size));
    const opts: ResolvedSurfaceFilterOptions = {
      shape: "circle",
      domeCurvature: 2.2,
      glassThickness: this.cfg.glassThickness,
      bezelWidth: this.cfg.bezelWidth,
      refractiveIndex: this.cfg.refractiveIndex,
      refractionScale: this.cfg.refractionScale,
      specularAlpha: this.cfg.specularAlpha,
      backdrop: { blur: 0.65, saturation: 1.5, brightness: 1.12 },
      maxTilt: 0,
      reducedMotion: false,
      aberration: this.cfg.aberration,
      magneticPull: 0,
    };

    const fakeEl = document.createElement("div");
    fakeEl.style.borderRadius = "50%";
    Object.defineProperty(fakeEl, "getBoundingClientRect", {
      value: () => ({
        width: size,
        height: size,
        top: 0,
        left: 0,
        right: size,
        bottom: size,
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

    const placeholder = this.domeEl.querySelector("svg");
    if (placeholder) placeholder.replaceWith(result.svg);
    else this.domeEl.appendChild(result.svg);

    if (LiquidGlassKnob.useBackdrop) {
      this.filterRef = `url(#${result.id})`;
    } else {
      this.filterRef = "blur(8px) saturate(155%) brightness(1.12)";
    }
    this._applyVisualAngle(
      this.spAngle.getValue(),
      this.spPress.getValue(),
      this.spGlass.getValue()
    );
    this._kick();
  }

  private _applyVisualAngle(
    angleDeg: number,
    pressScale: number,
    glassLevel = 1
  ): void {
    const span = this.cfg.endAngle - this.cfg.startAngle;
    const liveRatio =
      Math.abs(span) > 1e-4
        ? Math.max(0, Math.min(1, (angleDeg - this.cfg.startAngle) / span))
        : 0;
    const hasSolidRest = Boolean(this.cfg.thumbColor);
    const g = hasSolidRest ? Math.max(0, Math.min(1, glassLevel)) : 1;

    this.dialHandEl.style.transform = `rotate(${angleDeg.toFixed(2)}deg)`;
    this.domeEl.style.transform = `scale(${pressScale.toFixed(4)})`;

    this.domeSolidEl.style.opacity = hasSolidRest
      ? (1 - g * 0.92).toFixed(3)
      : "0";
    this.rimEl.style.opacity = g.toFixed(3);

    if (this.filterRef) {
      const bf = g > 0.02 ? this.filterRef : "none";
      if (this.domeEl.style.backdropFilter !== bf) {
        this.domeEl.style.backdropFilter = bf;
        (this.domeEl.style as unknown as Record<string, string>).webkitBackdropFilter =
          bf;
      }
    }

    const isLightStage =
      document.body.getAttribute("data-stage-backdrop") === "light";
    if (hasSolidRest) {
      const restText = resolveContrastForeground(
        "#FFFFFF",
        this.cfg.thumbColor!,
        4.5
      );
      const glassText = isLightStage ? "#0F172A" : "rgba(255, 255, 255, 0.95)";
      this.readoutEl.style.color = g > 0.4 ? glassText : restText;
      this.readoutEl.style.textShadow =
        g > 0.4 && !isLightStage ? "0 2px 10px rgba(0, 0, 0, 0.48)" : "none";
      this.pipEl.style.background =
        g < 0.4 && isLightCssColor(this.cfg.thumbColor!)
          ? this.cfg.accentColor
          : `linear-gradient(180deg, #FFFFFF 0%, ${this.cfg.accentColor} 100%)`;
    } else {
      this.readoutEl.style.color = isLightStage
        ? "#0F172A"
        : "rgba(255, 255, 255, 0.94)";
      this.readoutEl.style.textShadow = isLightStage
        ? "none"
        : "0 2px 10px rgba(0, 0, 0, 0.48)";
    }

    // Specular highlight tracks the rotation angle continuously around the circular rim
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    const lx = Math.cos(rad);
    const ly = Math.sin(rad);
    const spotX = 50 + lx * 36;
    const spotY = 50 + ly * 36;

    this.rimEl.style.background = `radial-gradient(circle at ${spotX.toFixed(
      1
    )}% ${spotY.toFixed(
      1
    )}%, rgba(255,255,255,0.46) 0%, rgba(255,255,255,0.08) 42%, transparent 74%)`;
    this.rimEl.style.boxShadow = `inset 0 0 22px color-mix(in srgb, ${
      this.cfg.accentColor
    } ${Math.round(12 + liveRatio * 22)}%, transparent)`;

    this.filter?.setSpecularLight(lx * 0.95, ly * 0.95);

    // Illuminate active arc & radial tick marks under the rim
    if (this.arcActiveEl) {
      const stageSize = this.cfg.size + 64;
      const cx = stageSize / 2;
      const cy = stageSize / 2;
      const arcRadius = this.cfg.size / 2 - 4;
      this.arcActiveEl.setAttribute(
        "d",
        this._describeArc(cx, cy, arcRadius, this.cfg.startAngle, angleDeg)
      );
      this.arcActiveEl.style.opacity = liveRatio > 0.005 ? "0.9" : "0";
    }

    const inactiveTickColor = isLightStage
      ? "rgba(15, 23, 42, 0.25)"
      : "rgba(255, 255, 255, 0.28)";
    const totalTicks = this.tickLines.length;
    for (let i = 0; i < totalTicks; i++) {
      const t = totalTicks > 1 ? i / (totalTicks - 1) : 0;
      const lit = t <= liveRatio + 0.005;
      const line = this.tickLines[i];
      if (lit) {
        line.setAttribute("stroke", this.cfg.accentColor);
        line.setAttribute("stroke-opacity", "0.95");
      } else {
        line.setAttribute("stroke", inactiveTickColor);
        line.setAttribute("stroke-opacity", "1");
      }
    }
  }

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

    let remaining = rawDt;
    let angle = this.spAngle.getValue();
    let pressScale = this.spPress.getValue();
    let refr = this.spRefr.getValue();
    let glass = this.spGlass.getValue();

    while (remaining > 0.0005) {
      const step = Math.min(remaining, 1 / 60);
      angle = this.spAngle.update(step);
      pressScale = this.spPress.update(step);
      refr = this.spRefr.update(step);
      glass = this.spGlass.update(step);
      remaining -= step;
    }

    this._applyVisualAngle(angle, pressScale, glass);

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
      this.spAngle.isSettled() &&
      this.spPress.isSettled() &&
      this.spRefr.isSettled() &&
      this.spGlass.isSettled();

    this.rafId =
      settled || this.isDestroyed
        ? null
        : requestAnimationFrame((nextNow) => this._loop(nextNow));
  }

  private _commitValue(nextVal: number, emitChange: boolean): void {
    const snapped = this._snapValue(nextVal);
    const ratio = this._valueToRatio(snapped);
    this.prevRatio = ratio;
    const changed = Math.abs(snapped - this.value) > 1e-6;
    this.value = snapped;
    this.cfg.value = snapped;
    this.spAngle.setTarget(this._ratioToAngle(ratio));
    this.readoutEl.textContent = this._formatReadout(snapped);
    this._syncAria();
    if (changed && emitChange) {
      this.cfg.onChange(snapped);
    }
    this._kick();
  }

  private _ratioFromPointer(clientX: number, clientY: number): number {
    const rect = this.stageEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    // Near dead-center, fall back cleanly to vertical drag delta
    if (dist < 10) {
      const deltaRatio = (this.dragStartY - clientY) / 150;
      return Math.max(0, Math.min(1, this.dragStartRatio + deltaRatio));
    }

    // Angle in [-180, 180] where 0 = 12 o'clock, +90 = 3 o'clock, -90 = 9 o'clock
    let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    const { startAngle, endAngle } = this.cfg;
    const span = endAngle - startAngle;
    if (Math.abs(span) < 1e-4) return this.prevRatio;

    // Normalize relative to sweep midpoint so dead-zone wrap never snaps backwards
    const mid = (startAngle + endAngle) / 2;
    while (deg - mid > 180) deg -= 360;
    while (deg - mid < -180) deg += 360;

    let ratio = (deg - startAngle) / span;
    if (this.prevRatio > 0.85 && ratio < 0.15) ratio = 1;
    else if (this.prevRatio < 0.15 && ratio > 0.85) ratio = 0;

    return Math.max(0, Math.min(1, ratio));
  }

  private _bindEvents(): void {
    this.stageEl.addEventListener("pointerdown", (e: PointerEvent) => {
      if (this.isDestroyed || e.button !== 0) return;
      this.isDragging = true;
      this.dragStartY = e.clientY;
      this.dragStartRatio = this._valueToRatio(this.value);
      this.stageEl.style.cursor = "grabbing";
      try {
        this.stageEl.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic environments
      }
      this.stageEl.focus({ preventScroll: true });

      this.spPress.setTarget(0.955);
      this.spRefr.setTarget(1.25);
      this.spGlass.setTarget(1);

      const ratio = this._ratioFromPointer(e.clientX, e.clientY);
      this._commitValue(this._ratioToValue(ratio), true);
      this._kick();
    });

    this.stageEl.addEventListener("pointermove", (e: PointerEvent) => {
      if (this.isDestroyed) return;
      if (this.isDragging) {
        const ratio = this._ratioFromPointer(e.clientX, e.clientY);
        this._commitValue(this._ratioToValue(ratio), true);
      }
    });

    const finishDrag = (e?: PointerEvent) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      if (e?.pointerType === "touch") this.isHovered = false;
      this.stageEl.style.cursor = "grab";
      this.spPress.setTarget(1);
      this.spRefr.setTarget(this.isHovered ? 1.05 : 0.88);
      this.spGlass.setTarget(
        this.cfg.thumbColor ? (this.isHovered ? 1 : 0) : 1
      );
      this.cfg.onCommit(this.value);
      this._kick();
    };

    this.stageEl.addEventListener("pointerup", finishDrag);
    this.stageEl.addEventListener("pointercancel", finishDrag);

    this.stageEl.addEventListener("pointerenter", (e: PointerEvent) => {
      if (this.isDestroyed || this.isDragging || e.pointerType === "touch") return;
      this.isHovered = true;
      this.spRefr.setTarget(1.06);
      this.spGlass.setTarget(1);
      this._kick();
    });

    this.stageEl.addEventListener("pointerleave", () => {
      if (this.isDestroyed || this.isDragging) return;
      this.isHovered = false;
      this.spRefr.setTarget(0.88);
      if (this.cfg.thumbColor) this.spGlass.setTarget(0);
      this._kick();
    });

    this.stageEl.addEventListener(
      "wheel",
      (e: WheelEvent) => {
        if (this.isDestroyed) return;
        e.preventDefault();
        const span = this.cfg.max - this.cfg.min;
        const deltaUnit =
          this.cfg.step > 0 ? this.cfg.step : Math.max(span / 100, 0.5);
        const dir = e.deltaY < 0 || e.deltaX > 0 ? 1 : -1;
        this._commitValue(this.value + dir * deltaUnit, true);
        this.spRefr.setValue(1.22);
        this.spRefr.setTarget(this.isHovered ? 1.05 : 0.88);
        if (this.cfg.thumbColor && !this.isHovered) {
          this.spGlass.setValue(0.95);
          this.spGlass.setTarget(0);
        }
        if (this.wheelCommitTimer !== null) {
          window.clearTimeout(this.wheelCommitTimer);
        }
        this.wheelCommitTimer = window.setTimeout(() => {
          this.wheelCommitTimer = null;
          if (!this.isDestroyed) this.cfg.onCommit(this.value);
        }, 220);
      },
      { passive: false }
    );

    this.stageEl.addEventListener("keydown", (e: KeyboardEvent) => {
      if (this.isDestroyed) return;
      const span = this.cfg.max - this.cfg.min;
      const baseStep =
        this.cfg.step > 0 ? this.cfg.step : Math.max(span / 100, 0.5);
      const mult = e.shiftKey ? 10 : 1;
      let next: number | null = null;

      if (e.key === "ArrowUp" || e.key === "ArrowRight") {
        next = this.value + baseStep * mult;
      } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
        next = this.value - baseStep * mult;
      } else if (e.key === "PageUp") {
        next = this.value + baseStep * 10;
      } else if (e.key === "PageDown") {
        next = this.value - baseStep * 10;
      } else if (e.key === "Home") {
        next = this.cfg.min;
      } else if (e.key === "End") {
        next = this.cfg.max;
      }

      if (next !== null) {
        e.preventDefault();
        if (this.cfg.thumbColor && !this.isHovered && !this.isDragging) {
          this.spGlass.setValue(0.95);
          this.spGlass.setTarget(0);
        }
        this._commitValue(next, true);
        this.cfg.onCommit(this.value);
      }
    });
  }

  getValue(): number {
    return this.value;
  }

  setValue(next: number, emit = false): void {
    if (this.isDestroyed) return;
    this._commitValue(next, emit);
  }

  updateOptions(partial: Partial<KnobOptions>): void {
    if (this.isDestroyed) return;
    let rebuildDom = false;
    let rebuildFilter = false;

    if (partial.min !== undefined) {
      this.cfg.min = partial.min;
      if (this.cfg.max <= this.cfg.min) this.cfg.max = this.cfg.min + 1;
    }
    if (partial.max !== undefined) {
      this.cfg.max = Math.max(this.cfg.min + 1e-4, partial.max);
    }
    if (partial.step !== undefined) this.cfg.step = partial.step;
    if (partial.size !== undefined && partial.size !== this.cfg.size) {
      this.cfg.size = partial.size;
      rebuildDom = true;
      rebuildFilter = true;
    }
    if (
      partial.startAngle !== undefined &&
      partial.startAngle !== this.cfg.startAngle
    ) {
      this.cfg.startAngle = partial.startAngle;
      rebuildDom = true;
    }
    if (
      partial.endAngle !== undefined &&
      partial.endAngle !== this.cfg.endAngle
    ) {
      this.cfg.endAngle = partial.endAngle;
      rebuildDom = true;
    }
    if (partial.tickCount !== undefined) {
      const nextCount = Math.max(3, Math.round(partial.tickCount));
      if (nextCount !== this.cfg.tickCount) {
        this.cfg.tickCount = nextCount;
        rebuildDom = true;
      }
    }
    if (partial.showTicks !== undefined) {
      this.cfg.showTicks = partial.showTicks;
      this.tickLines.forEach((line) => {
        line.style.display = partial.showTicks ? "" : "none";
      });
    }
    if (partial.showValue !== undefined) {
      this.cfg.showValue = partial.showValue;
      this.readoutEl.style.display = partial.showValue ? "flex" : "none";
    }
    if (partial.unit !== undefined) {
      this.cfg.unit = partial.unit;
      this.readoutEl.textContent = this._formatReadout(this.value);
    }
    if (partial.label !== undefined) {
      this.cfg.label = partial.label;
      this.labelEl.textContent = partial.label;
      this.labelEl.style.display = partial.label ? "block" : "none";
    }
    if (partial.accentColor !== undefined) {
      this.cfg.accentColor = partial.accentColor;
      if (this.arcActiveEl) {
        this.arcActiveEl.setAttribute("stroke", partial.accentColor);
        this.arcActiveEl.style.filter = `drop-shadow(0 0 6px ${partial.accentColor})`;
      }
      this.pipEl.style.background = `linear-gradient(180deg, #FFFFFF 0%, ${partial.accentColor} 100%)`;
      this.pipEl.style.boxShadow = `0 0 12px ${partial.accentColor}, 0 1px 2px rgba(0, 0, 0, 0.45)`;
    }
    if ("thumbColor" in partial) {
      this.cfg.thumbColor = partial.thumbColor || undefined;
      this.domeSolidEl.style.background = this.cfg.thumbColor ?? "transparent";
      this.spGlass.setTarget(
        this.cfg.thumbColor ? (this.isHovered || this.isDragging ? 1 : 0) : 1
      );
    }
    if (partial.ariaLabel !== undefined) {
      this.cfg.ariaLabel = partial.ariaLabel;
      this.stageEl.setAttribute("aria-label", partial.ariaLabel);
    }
    if (partial.onChange !== undefined) this.cfg.onChange = partial.onChange;
    if (partial.onCommit !== undefined) this.cfg.onCommit = partial.onCommit;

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

    const targetVal = partial.value !== undefined ? partial.value : this.value;
    this.value = this._snapValue(targetVal);
    this.cfg.value = this.value;
    const ratio = this._valueToRatio(this.value);
    this.prevRatio = ratio;
    const angle = this._ratioToAngle(ratio);
    this.spAngle.setTarget(angle);

    if (rebuildDom) {
      this._buildDOM();
      this._bindEvents();
      this._applyVisualAngle(
        angle,
        this.spPress.getValue(),
        this.spGlass.getValue()
      );
      this._syncAria();
    } else {
      this.readoutEl.textContent = this._formatReadout(this.value);
      this._syncAria();
      this._applyVisualAngle(
        this.spAngle.getValue(),
        this.spPress.getValue(),
        this.spGlass.getValue()
      );
    }

    if (rebuildFilter) this._buildFilter();
    this._kick();
  }

  destroy(): void {
    this.isDestroyed = true;
    if (this.wheelCommitTimer !== null) {
      window.clearTimeout(this.wheelCommitTimer);
      this.wheelCommitTimer = null;
    }
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    releaseFilterResult(this.filter);
    this.container.innerHTML = "";
  }
}
